import { advanceBall, carryBall, claimBall, createBall, findCollector, settleInNet } from './ball.js';
import { clamp, createRandom, distance, EMPTY_INPUT, FIELD, HALF_TICKS, MATCH_TICKS, SIDES, STEP, TICKS_PER_GAME_SECOND } from './config.js';
import { choosePass, playPass, runTarget } from './passing.js';
import { attackDirection, closestPlayer, createPlayers, fromOwnGoal, movePlayer, separatePlayers, setFormation, shapeTarget } from './players.js';
import { dribbleTarget, findTackler, pressureOn, pressTarget, updatePress } from './pressing.js';
import { chargePower, shootBall, startCharge } from './shooting.js';

export function createMatch(seed) {
  const state = {
    seed, random: createRandom(seed), time: 0, playTicks: 0, half: 1, phase: 'title',
    score: [0, 0], scorers: [], players: createPlayers(), ball: createBall(),
    selected: null, manualUntil: -1, press: null, charge: null,
    lastPass: null, lastShot: null, goal: null, alert: null,
    nextKickoff: 0, breakUntil: 0, events: [],
  };
  setFormation(state, 0);
  state.selected = state.players.find(player => player.team === 0 && player.role === 'forward');
  return state;
}

export function clockSeconds(state) {
  return Math.floor(Math.min(MATCH_TICKS, state.playTicks) / TICKS_PER_GAME_SECOND);
}

export function matchClock(state) {
  const seconds = clockSeconds(state);
  const pad = value => String(value).padStart(2, '0');
  return `${pad(Math.floor(seconds / 60))}:${pad(seconds % 60)}`;
}

export function goalTelop(goal) {
  return `GOAL — ${goal.minute}' No.${goal.number} ${goal.name}${goal.own ? ' (OG)' : ''}`;
}

export function startMatch(state) {
  kickoff(state, 0, 0.85, 'KICKOFF');
}

function restart(state, player, delay, text) {
  state.phase = 'restart';
  state.press = state.charge = null;
  state.breakUntil = state.time + delay;
  state.alert = { text, time: state.time };
  claimBall(state, player);
  state.ball.x = player.x;
  state.ball.y = player.y;
  state.events.push({ type: 'whistle', text });
}

function kickoff(state, team, delay, text) {
  const player = setFormation(state, team);
  state.ball = createBall();
  state.lastPass = state.lastShot = state.goal = null;
  state.selected = team === 0 ? player : closestPlayer(state.players, state.ball, 0);
  restart(state, player, delay, text);
  state.ball.x = FIELD.width / 2;
  state.ball.y = FIELD.height / 2;
  player.shield = 1.07;
}

function selectPlayer(state) {
  const { ball, selected } = state;
  if (ball.owner?.team === 0 && ball.owner.role !== 'keeper') {
    state.selected = ball.owner;
    return;
  }
  if (ball.action?.receiver?.team === 0) return;
  const closest = closestPlayer(state.players, ball, 0);
  if (!selected || distance(closest, ball) + 32 < distance(selected, ball)) state.selected = closest;
}

function playerTarget(state, player, input, manual, chase) {
  if (player === state.selected && manual) {
    return { x: player.x + input.x * 110, y: player.y + input.y * 110, pace: 1, sprint: input.sprint };
  }
  if (state.ball.owner === player) {
    const target = dribbleTarget(state, player);
    if (state.charge?.player === player) {
      target.pace *= 0.56;
      target.sprint = false;
    }
    return target;
  }
  if (chase.includes(player)) {
    return { x: state.ball.x, y: state.ball.y, pace: 1, sprint: distance(player, state.ball) > 54 && player.stamina > 0.29 };
  }
  const attacking = state.ball.owner?.team === player.team || state.ball.action?.player.team === player.team;
  return runTarget(state, player) ?? pressTarget(state, player) ?? shapeTarget(state, player, attacking);
}

function announcePass(state, pass) {
  if (!pass) return;
  state.events.push({ type: 'kick', power: 0.31 });
  if (pass.player.team === 0 || pass.through || pass.cross) {
    const label = pass.through ? 'THROUGH BALL' : pass.cross ? 'LOW CROSS' : 'PASS INTO SPACE';
    state.alert = { time: state.time, text: `${label} — No.${pass.receiver.number} ${pass.receiver.name}` };
  }
}

function fireShot(state, aimY) {
  const shot = shootBall(state, aimY);
  state.events.push({ type: 'kick', power: shot.power });
  state.alert = { time: state.time, text: `SHOT — No.${shot.player.number} ${shot.player.name}` };
}

function manualPossession(state, owner, input) {
  if (input.pass && owner.trap < 0.07) {
    const option = choosePass(state, owner, input);
    if (option) {
      state.charge = null;
      announcePass(state, playPass(state, option));
      return;
    }
  }
  // A charge the autopilot started must never strand under manual control:
  // if the human is steering without holding shoot, drop it instead of
  // leaving POWER pinned at 100% with no way to release it.
  if (state.charge?.player === owner && state.charge.automatic && !input.shoot) state.charge = null;
  if (input.shoot && !state.charge) startCharge(state, owner);
  if (state.charge?.player === owner && ((!input.shoot && !state.charge.automatic) || input.release)) fireShot(state, input.y);
}

function autoPossession(state, owner) {
  const held = state.time - state.ball.heldSince;
  const range = FIELD.width - fromOwnGoal(state, owner.team, owner.x);
  const centered = Math.abs(owner.y - FIELD.height / 2);
  const closeEnough = owner.role === 'forward' ? 239 : 213;
  const pressured = pressureOn(state, owner, 90);
  if (state.charge?.player === owner) {
    if (chargePower(state) > 0.59 || (chargePower(state) > 0.23 && pressureOn(state, owner, 32))) fireShot(state, 0);
    return;
  }
  if (held > 0.24 && range < closeEnough && centered < 91 && owner.role !== 'keeper') {
    startCharge(state, owner, true);
    return;
  }
  if (held < 0.42 || owner.trap > 0) return;
  const needsPass = pressured > 0 || owner.role === 'keeper' || held > 2.4 || centered > 94 && range < 340;
  if (!needsPass) return;
  const pass = choosePass(state, owner);
  if (!pass) return;
  if (owner.role === 'keeper' || pass.cross && pass.clearance > 23 ||
    pass.through && pass.clearance > 34 || held > 0.66 && pass.gain > 8 && pass.clearance > 37 ||
    held > 0.54 && pressured > 1 && pass.clearance > 26 || held > 3.5 && pass.clearance > 32) {
    announcePass(state, playPass(state, pass));
  }
}

function scoreGoal(state, side) {
  const team = attackDirection(state, 0) === side ? 0 : 1;
  const player = state.ball.lastTouch;
  const goal = {
    team, number: player.number, name: player.name, minute: Math.max(1, Math.floor(clockSeconds(state) / 60)),
    time: state.time, side, x: state.ball.x, y: state.ball.y, own: player.team !== team,
  };
  state.score[team]++;
  state.scorers.push(goal);
  state.goal = goal;
  state.phase = 'goal';
  state.nextKickoff = 1 - team;
  state.breakUntil = state.time + 2.14;
  state.alert = { time: state.time, text: goalTelop(goal) };
  if (state.ball.action) state.ball.action.ended = state.time;
  state.events.push({ type: 'goal', text: goalTelop(goal) });
}

function resolveBoundary(state) {
  const { ball } = state;
  const side = ball.x > FIELD.width ? 1 : ball.x < 0 ? -1 : 0;
  if (!side && ball.y >= 0 && ball.y <= FIELD.height) return false;
  if (side && Math.abs(ball.y - FIELD.height / 2) < FIELD.mouth / 2 - 3 && ball.z < FIELD.bar - 3) {
    scoreGoal(state, side);
    return true;
  }
  if (ball.action) ball.action.ended = state.time;
  if (side) {
    const defending = attackDirection(state, 0) === -side ? 0 : 1;
    if (ball.lastTouch.team === defending) {
      const corner = { x: side > 0 ? FIELD.width - 12 : 12, y: ball.y < FIELD.height / 2 ? 12 : FIELD.height - 12 };
      const taker = closestPlayer(state.players, corner, 1 - defending);
      Object.assign(taker, corner);
      restart(state, taker, 0.73, `CORNER — ${SIDES[taker.team].label}`);
    } else {
      const keeper = state.players.find(player => player.team === defending && player.role === 'keeper');
      keeper.x = side > 0 ? FIELD.width - 48 : 48;
      keeper.y = FIELD.height / 2;
      restart(state, keeper, 0.76, `GOAL KICK — ${SIDES[defending].label}`);
    }
  } else {
    const spot = { x: clamp(ball.x, 21, FIELD.width - 21), y: ball.y < 0 ? 11 : FIELD.height - 11 };
    const taker = closestPlayer(state.players, spot, 1 - ball.lastTouch.team);
    Object.assign(taker, spot);
    restart(state, taker, 0.68, `THROW IN — ${SIDES[taker.team].label}`);
  }
  return true;
}

function collectLooseBall(state, player) {
  const { ball } = state;
  const action = ball.action;
  if (action) {
    action.ended = state.time;
    action.collectedBy = player;
  }
  if (action?.kind === 'shot' && player.role === 'keeper' && player.team !== action.player.team) {
    state.alert = { time: state.time, text: `SAVE — No.1 ${player.name}` };
  }
  claimBall(state, player, true);
}

function advancePlay(state, input) {
  if (input.x || input.y || input.pass || input.shoot || input.release) state.manualUntil = state.time + 4;
  const manual = state.time < state.manualUntil;
  selectPlayer(state);
  updatePress(state);

  const { ball } = state;
  const chase = !ball.owner && ball.action?.kind !== 'shot'
    ? [0, 1].filter(team => team !== ball.action?.receiver?.team).map(team => closestPlayer(state.players, ball, team))
    : [];
  for (const player of state.players) {
    movePlayer(player, playerTarget(state, player, input, manual, chase), STEP);
  }
  separatePlayers(state.players);
  if (ball.owner) {
    const owner = ball.owner;
    carryBall(ball);
    if (manual && owner === state.selected) manualPossession(state, owner, input);
    else autoPossession(state, owner);
    const tackler = findTackler(state);
    if (tackler) {
      owner.tackle = 1.05;
      claimBall(state, tackler, true);
      tackler.shield = 0.68;
    }
  }
  advanceBall(state, STEP);
  if (ball.owner) {
    // A carried ball can still cross the goal line: walking it into the
    // mouth scores, anywhere else the carrier is held inside the pitch.
    const side = ball.x > FIELD.width ? 1 : ball.x < 0 ? -1 : 0;
    if (side && Math.abs(ball.y - FIELD.height / 2) < FIELD.mouth / 2 - 3 && ball.z < FIELD.bar - 3) {
      scoreGoal(state, side);
    } else {
      ball.x = clamp(ball.x, 2, FIELD.width - 2);
      ball.y = clamp(ball.y, 2, FIELD.height - 2);
    }
    return;
  }
  if (resolveBoundary(state)) return;
  const collector = findCollector(state);
  if (collector) collectLooseBall(state, collector);
}

export function stepMatch(state, input = EMPTY_INPUT) {
  state.events.length = 0;
  if (state.phase === 'title' || state.phase === 'fulltime') return state.events;
  state.time += STEP;

  if (state.phase === 'goal') {
    settleInNet(state, STEP);
    if (state.time >= state.breakUntil) kickoff(state, state.nextKickoff, 0.70, 'KICKOFF');
  } else if (state.phase === 'halftime') {
    if (state.time >= state.breakUntil) {
      state.half = 2;
      kickoff(state, 1, 0.85, 'SECOND HALF KICKOFF');
    }
  } else if (state.phase === 'restart') {
    if (state.time >= state.breakUntil) state.phase = 'play';
  } else {
    state.playTicks++;
    if (state.playTicks === HALF_TICKS) {
      state.phase = 'halftime';
      state.breakUntil = state.time + 1.65;
      state.events.push({ type: 'whistle', text: 'Half time' });
    } else if (state.playTicks >= MATCH_TICKS) {
      state.phase = 'fulltime';
      state.events.push({ type: 'whistle', text: 'Full time' });
    } else {
      advancePlay(state, input);
    }
  }
  return state.events;
}
