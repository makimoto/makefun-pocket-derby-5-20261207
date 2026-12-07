// Match orchestration: the phase machine (title -> play <-> restart /
// goal -> kickoff, halftime, fulltime), possession decisions for both the
// human-driven player and the autopilot, tackles, boundaries and goals.
// The simulation advances in fixed STEP ticks; the match clock counts only
// ticks spent in open play.
import { advanceBall, carryBall, claimBall, createBall, findCollector, settleInNet } from './ball.js';
import { clamp, createRandom, distance, EMPTY_INPUT, FIELD, HALF_TICKS, MATCH_TICKS, SIDES, STEP, TICKS_PER_GAME_SECOND } from './config.js';
import { choosePass, playPass, runTarget } from './passing.js';
import { attackDirection, closestPlayer, createPlayers, fromOwnGoal, movePlayer, separatePlayers, setFormation, shapeTarget } from './players.js';
import { dribbleTarget, findTackler, pressureOn, pressTarget, updatePress } from './pressing.js';
import { chargePower, shootBall, startCharge } from './shooting.js';

export function createMatch(seed) {
  const state = {
    seed,
    random: createRandom(seed),
    time: 0,
    playTicks: 0,
    half: 1,
    phase: 'title',
    score: [0, 0],
    scorers: [],
    players: createPlayers(),
    ball: createBall(),
    selected: null,
    manualUntil: -1,
    press: null,
    charge: null,
    lastPass: null,
    lastShot: null,
    goal: null,
    alert: null,
    nextKickoff: 0,
    breakUntil: 0,
    events: [],
  };
  setFormation(state, 0);
  state.selected = state.players.find(p => p.team === 0 && p.role === 'forward');
  return state;
}

export function clockSeconds(state) {
  const cappedTicks = Math.min(MATCH_TICKS, state.playTicks);
  return Math.floor(cappedTicks / TICKS_PER_GAME_SECOND);
}

export function matchClock(state) {
  const totalSeconds = clockSeconds(state);
  const minutePart = String(Math.floor(totalSeconds / 60)).padStart(2, '0');
  const secondPart = String(totalSeconds % 60).padStart(2, '0');
  return `${minutePart}:${secondPart}`;
}

// The banner line for a goal: minute, shirt number, scorer — with (OG)
// when the last touch belonged to the other side.
export function goalTelop(goalRecord) {
  const ownGoalSuffix = goalRecord.own ? ' (OG)' : '';
  return `GOAL — ${goalRecord.minute}' No.${goalRecord.number} ${goalRecord.name}${ownGoalSuffix}`;
}

export function startMatch(state) {
  kickoff(state, 0, 0.85, 'KICKOFF');
}

// Pause play briefly with the ball at a player's feet (throw-in, corner,
// goal kick, kickoff), showing why on the telop.
function restart(state, taker, delay, bannerText) {
  state.phase = 'restart';
  state.press = null;
  state.charge = null;
  state.breakUntil = state.time + delay;
  state.alert = { text: bannerText, time: state.time };
  claimBall(state, taker);
  state.ball.x = taker.x;
  state.ball.y = taker.y;
  state.events.push({ type: 'whistle', text: bannerText });
}

function kickoff(state, team, delay, bannerText) {
  const taker = setFormation(state, team);
  state.ball = createBall();
  state.lastPass = null;
  state.lastShot = null;
  state.goal = null;
  state.selected = team === 0 ? taker : closestPlayer(state.players, state.ball, 0);
  restart(state, taker, delay, bannerText);
  state.ball.x = FIELD.width / 2;
  state.ball.y = FIELD.height / 2;
  taker.shield = 1.07;
}

// The human drives: whoever has the ball for team 0, else the closest
// outfielder — switched only when someone is clearly nearer the ball.
function selectPlayer(state) {
  const ball = state.ball;
  if (ball.owner && ball.owner.team === 0 && ball.owner.role !== 'keeper') {
    state.selected = ball.owner;
    return;
  }
  if (ball.action && ball.action.receiver && ball.action.receiver.team === 0) return;
  const nearest = closestPlayer(state.players, ball, 0);
  const current = state.selected;
  if (!current || distance(nearest, ball) + 32 < distance(current, ball)) {
    state.selected = nearest;
  }
}

function playerTarget(state, player, input, manual, chasers) {
  if (manual && player === state.selected) {
    return {
      x: player.x + input.x * 110,
      y: player.y + input.y * 110,
      pace: 1,
      sprint: input.sprint,
    };
  }
  if (state.ball.owner === player) {
    const target = dribbleTarget(state, player);
    if (state.charge && state.charge.player === player) {
      // Charging a shot roots the shooter to the spot.
      target.pace *= 0.56;
      target.sprint = false;
    }
    return target;
  }
  if (chasers.includes(player)) {
    return {
      x: state.ball.x, y: state.ball.y,
      pace: 1,
      sprint: distance(player, state.ball) > 54 && player.stamina > 0.29,
    };
  }
  const myTeamHasIt = (state.ball.owner && state.ball.owner.team === player.team)
    || (state.ball.action && state.ball.action.player.team === player.team);
  return runTarget(state, player)
    ?? pressTarget(state, player)
    ?? shapeTarget(state, player, Boolean(myTeamHasIt));
}

function announcePass(state, pass) {
  if (!pass) return;
  state.events.push({ type: 'kick', power: 0.31 });
  const deservesTelop = pass.player.team === 0 || pass.through || pass.cross;
  if (!deservesTelop) return;
  const headline = pass.through ? 'THROUGH BALL' : pass.cross ? 'LOW CROSS' : 'PASS INTO SPACE';
  state.alert = { time: state.time, text: `${headline} — No.${pass.receiver.number} ${pass.receiver.name}` };
}

function fireShot(state, aimY) {
  const shot = shootBall(state, aimY);
  state.events.push({ type: 'kick', power: shot.power });
  state.alert = { time: state.time, text: `SHOT — No.${shot.player.number} ${shot.player.name}` };
}

// The human's possession: pass on demand, charge while shoot is held,
// release to fire. A charge the autopilot started is dropped the moment
// the human steers without holding shoot — never left pinned at 100%.
function manualPossession(state, owner, input) {
  if (input.pass && owner.trap < 0.07) {
    const option = choosePass(state, owner, input);
    if (option) {
      state.charge = null;
      announcePass(state, playPass(state, option));
      return;
    }
  }
  if (state.charge && state.charge.player === owner && state.charge.automatic && !input.shoot) {
    state.charge = null;
  }
  if (input.shoot && !state.charge) startCharge(state, owner);
  const myCharge = state.charge && state.charge.player === owner;
  if (myCharge && ((!input.shoot && !state.charge.automatic) || input.release)) {
    fireShot(state, input.y);
  }
}

// Autopilot possession: shoot when in range and roughly central (charging
// first), otherwise keep the ball moving — sooner under pressure, out of
// the keeper's hands, and when a genuinely open lane appears.
function autoPossession(state, owner) {
  const heldFor = state.time - state.ball.heldSince;
  const rangeToGoal = FIELD.width - fromOwnGoal(state, owner.team, owner.x);
  const offCentre = Math.abs(owner.y - FIELD.height / 2);
  const pressers = pressureOn(state, owner, 90);

  if (state.charge && state.charge.player === owner) {
    const power = chargePower(state);
    if (power > 0.59 || (power > 0.23 && pressureOn(state, owner, 32) > 0)) fireShot(state, 0);
    return;
  }
  const shootRange = owner.role === 'forward' ? 239 : 213;
  if (heldFor > 0.24 && rangeToGoal < shootRange && offCentre < 91 && owner.role !== 'keeper') {
    startCharge(state, owner, true);
    return;
  }
  if (heldFor < 0.42 || owner.trap > 0) return;
  const mustMove = pressers > 0 || owner.role === 'keeper' || heldFor > 2.4
    || (offCentre > 94 && rangeToGoal < 340);
  if (!mustMove) return;
  const option = choosePass(state, owner);
  if (!option) return;
  const laneOpen = option.clearance;
  const playIt = owner.role === 'keeper'
    || (option.cross && laneOpen > 23)
    || (option.through && laneOpen > 34)
    || (heldFor > 0.66 && option.gain > 8 && laneOpen > 37)
    || (heldFor > 0.54 && pressers > 1 && laneOpen > 26)
    || (heldFor > 3.5 && laneOpen > 32);
  if (playIt) announcePass(state, playPass(state, option));
}

function scoreGoal(state, side) {
  const scoringTeam = attackDirection(state, 0) === side ? 0 : 1;
  const lastTouch = state.ball.lastTouch;
  const goalRecord = {
    team: scoringTeam,
    number: lastTouch.number,
    name: lastTouch.name,
    minute: Math.max(1, Math.floor(clockSeconds(state) / 60)),
    time: state.time,
    side,
    x: state.ball.x,
    y: state.ball.y,
    own: lastTouch.team !== scoringTeam,
  };
  state.score[scoringTeam] += 1;
  state.scorers.push(goalRecord);
  state.goal = goalRecord;
  state.phase = 'goal';
  state.nextKickoff = 1 - scoringTeam;
  state.breakUntil = state.time + 2.14;
  state.alert = { time: state.time, text: goalTelop(goalRecord) };
  if (state.ball.action) state.ball.action.ended = state.time;
  state.events.push({ type: 'goal', text: goalTelop(goalRecord) });
}

function inGoalMouth(ball) {
  return Math.abs(ball.y - FIELD.height / 2) < FIELD.mouth / 2 - 3 && ball.z < FIELD.bar - 3;
}

// Ball out of play: goal (inside the mouth, under the bar), corner or
// goal kick behind the line, throw-in over the side. Returns true when
// the ball left play and a restart was arranged.
function resolveBoundary(state) {
  const ball = state.ball;
  const endSide = ball.x > FIELD.width ? 1 : ball.x < 0 ? -1 : 0;
  const overSide = ball.y < 0 || ball.y > FIELD.height;
  if (!endSide && !overSide) return false;
  if (endSide && inGoalMouth(ball)) {
    scoreGoal(state, endSide);
    return true;
  }
  if (ball.action) ball.action.ended = state.time;
  if (endSide) {
    const defendingTeam = attackDirection(state, 0) === -endSide ? 0 : 1;
    if (ball.lastTouch.team === defendingTeam) {
      // Defenders put it behind: corner to the attackers.
      const cornerSpot = { x: endSide > 0 ? FIELD.width - 12 : 12, y: ball.y < FIELD.height / 2 ? 12 : FIELD.height - 12 };
      const taker = closestPlayer(state.players, cornerSpot, 1 - defendingTeam);
      Object.assign(taker, cornerSpot);
      restart(state, taker, 0.73, `CORNER — ${SIDES[taker.team].label}`);
    } else {
      const keeper = state.players.find(p => p.team === defendingTeam && p.role === 'keeper');
      keeper.x = endSide > 0 ? FIELD.width - 48 : 48;
      keeper.y = FIELD.height / 2;
      restart(state, keeper, 0.76, `GOAL KICK — ${SIDES[defendingTeam].label}`);
    }
  } else {
    const throwSpot = { x: clamp(ball.x, 21, FIELD.width - 21), y: ball.y < 0 ? 11 : FIELD.height - 11 };
    const taker = closestPlayer(state.players, throwSpot, 1 - ball.lastTouch.team);
    Object.assign(taker, throwSpot);
    restart(state, taker, 0.68, `THROW IN — ${SIDES[taker.team].label}`);
  }
  return true;
}

function collectLooseBall(state, player) {
  const action = state.ball.action;
  if (action) {
    action.ended = state.time;
    action.collectedBy = player;
    const isSave = action.kind === 'shot' && player.role === 'keeper' && player.team !== action.player.team;
    if (isSave) {
      state.alert = { time: state.time, text: `SAVE — No.1 ${player.name}` };
    }
  }
  claimBall(state, player, true);
}

function advancePlay(state, input) {
  const humanActive = input.x || input.y || input.pass || input.shoot || input.release;
  if (humanActive) state.manualUntil = state.time + 4;
  const manual = state.time < state.manualUntil;
  selectPlayer(state);
  updatePress(state);

  const ball = state.ball;
  // With the ball loose (and not a shot), each side's nearest player —
  // except the side about to receive a pass — goes to fetch it.
  let chasers = [];
  if (!ball.owner && (!ball.action || ball.action.kind !== 'shot')) {
    const receivingTeam = ball.action && ball.action.receiver ? ball.action.receiver.team : null;
    chasers = [0, 1]
      .filter(team => team !== receivingTeam)
      .map(team => closestPlayer(state.players, ball, team));
  }
  for (const player of state.players) {
    movePlayer(player, playerTarget(state, player, input, manual, chasers), STEP);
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
    // A carried ball can still cross the line: walking it into the mouth
    // scores; anywhere else the carrier is held inside the pitch.
    const side = ball.x > FIELD.width ? 1 : ball.x < 0 ? -1 : 0;
    if (side && inGoalMouth(ball)) {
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

  switch (state.phase) {
    case 'goal':
      settleInNet(state, STEP);
      if (state.time >= state.breakUntil) kickoff(state, state.nextKickoff, 0.70, 'KICKOFF');
      break;
    case 'halftime':
      if (state.time >= state.breakUntil) {
        state.half = 2;
        kickoff(state, 1, 0.85, 'SECOND HALF KICKOFF');
      }
      break;
    case 'restart':
      if (state.time >= state.breakUntil) state.phase = 'play';
      break;
    default:
      state.playTicks += 1;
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
