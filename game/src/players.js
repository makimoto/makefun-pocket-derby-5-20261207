// Players: identities, formation, team shape, movement and the on-pitch
// figure drawing. One entry per role in the 5-outfield-plus-keeper lineup;
// "depth" is how far up the pitch (from the player's own goal) the role
// lives, "lane" its share of the pitch height.
import { clamp, distance, FIELD, mix, project, SIDES } from './config.js';
import { drawStamina, speedFactor, updateStamina } from './stamina.js';

const LINEUP = [
  { role: 'keeper', number: 1, depth: 0.035, lane: 0.50, speed: 116, fatigue: 0.005 },
  { role: 'back', number: 4, depth: 0.27, lane: 0.49, speed: 108, fatigue: 0.012 },
  { role: 'left', number: 7, depth: 0.46, lane: 0.17, speed: 119, fatigue: 0.017 },
  { role: 'pivot', number: 8, depth: 0.44, lane: 0.53, speed: 111, fatigue: 0.015 },
  { role: 'right', number: 11, depth: 0.49, lane: 0.83, speed: 119, fatigue: 0.018 },
  { role: 'forward', number: 9, depth: 0.67, lane: 0.46, speed: 119, fatigue: 0.016 },
];

const SQUAD_NAMES = [
  ['SOL', 'JULES', 'LUX', 'KAI', 'BO', 'RIN'],
  ['NOOR', 'INES', 'ARI', 'SATO', 'MILO', 'VALE'],
];
const SKIN_TONES = ['#f0bb8b', '#9e6145', '#eab280', '#c68858', '#814b38', '#efbd91'];

const WIDE_ROLES = new Set(['left', 'right']);

// Which way a team attacks flips at half time; team 0 attacks right in the
// second half, team 1 always attacks the opposite end from team 0.
export function attackDirection(state, team) {
  const secondHalfFlip = state.half === 1 ? -1 : 1;
  return secondHalfFlip * (team === 0 ? 1 : -1);
}

// Distance of an x position from the given team's own goal line.
export function fromOwnGoal(state, team, x) {
  return attackDirection(state, team) === 1 ? x : FIELD.width - x;
}

export function createPlayers() {
  const players = [];
  for (let team = 0; team < SIDES.length; team++) {
    LINEUP.forEach((spec, index) => {
      players.push({
        ...spec,
        team,
        name: SQUAD_NAMES[team][index],
        skin: SKIN_TONES[(index + 2 * team) % SKIN_TONES.length],
        x: 0, y: 0, vx: 0, vy: 0,
        face: 1, gait: index * 0.7,
        stamina: 1, reserve: 1,
        trap: 0, shield: 0, tackle: 0,
      });
    });
  }
  return players;
}

// Lay both teams out for a kickoff and return the taker (the kicking team's
// forward, waiting on the centre spot).
export function setFormation(state, kickoffTeam) {
  let taker = null;
  for (const player of state.players) {
    const attackDir = attackDirection(state, player.team);
    const ownGoalX = attackDir === 1 ? 0 : FIELD.width;
    const depth = player.role === 'forward' ? 0.44 : player.depth;
    player.x = ownGoalX + attackDir * FIELD.width * depth;
    player.y = FIELD.height * player.lane;
    if (player.role === 'pivot') player.x -= attackDir * 42;
    if (player.role === 'back') player.y += attackDir * 35;
    if (WIDE_ROLES.has(player.role)) player.x -= attackDir * (player.team === kickoffTeam ? 12 : 29);
    if (player.role === 'forward') {
      if (player.team === kickoffTeam) {
        player.x = FIELD.width / 2 - attackDir * 10;
        player.y = FIELD.height / 2;
        taker = player;
      } else {
        player.x -= attackDir * 35;
        player.y = FIELD.height * 0.59;
      }
    }
    player.face = attackDir;
    player.vx = 0;
    player.vy = 0;
    player.trap = 0;
    player.shield = 0;
    player.tackle = 0;
  }
  return taker;
}

export function closestPlayer(players, point, team, includeKeeper = false) {
  let best = null;
  let bestGap = Infinity;
  for (const player of players) {
    if (player.team !== team) continue;
    if (player.role === 'keeper' && !includeKeeper) continue;
    const gap = distance(player, point);
    if (gap < bestGap) {
      best = player;
      bestGap = gap;
    }
  }
  return best;
}

// Where a player drifts when they neither have the ball nor chase it: the
// whole shape slides with the ball's progress up the pitch, forwards and
// wide players pushing highest when their team is attacking.
export function shapeTarget(state, player, attacking) {
  if (player.role === 'keeper') return keeperTarget(state, player);
  const attackDir = attackDirection(state, player.team);
  const isForward = player.role === 'forward';
  const isWide = WIDE_ROLES.has(player.role);
  const ballProgress = fromOwnGoal(state, player.team, state.ball.x);
  const slide = (ballProgress - FIELD.width / 2) * (isForward ? 0.31 : 0.53);
  const lineFromOwnGoal = player.depth * FIELD.width + slide + (attacking ? (isForward ? 106 : 60) : -32);
  const laneY = player.lane * FIELD.height
    + (state.ball.y - FIELD.height / 2) * (isWide ? 0.13 : 0.25);
  return {
    x: clamp(attackDir === 1 ? lineFromOwnGoal : FIELD.width - lineFromOwnGoal, 24, FIELD.width - 24),
    y: clamp(laneY, 29, FIELD.height - 29),
    pace: attacking && (isForward || isWide) ? 0.98 : 0.82,
    sprint: false,
  };
}

// The keeper hugs the goal line, shades toward the ball, reads a shot's
// flight when one is coming, and comes out for a loose ball close to goal.
function keeperTarget(state, player) {
  const attackDir = attackDirection(state, player.team);
  const middle = FIELD.height / 2;
  const goalX = attackDir === 1 ? 0 : FIELD.width;
  const ballDepth = fromOwnGoal(state, player.team, state.ball.x);
  const incoming = state.ball.action?.kind === 'shot' && state.ball.action.player.team !== player.team;
  const looseClose = !state.ball.owner && !incoming
    && ballDepth < 111 && Math.abs(state.ball.y - middle) < 109;
  const standX = goalX + attackDir * (incoming ? 14 : clamp(10 + (270 - ballDepth) * 0.10, 12, 36));
  let flightTime = 0;
  if (incoming && state.ball.action.elapsed > 0.15 && state.ball.vx) {
    flightTime = clamp((standX - state.ball.x) / state.ball.vx, 0, 1.15);
  }
  const readY = incoming && flightTime
    ? state.ball.y + flightTime * state.ball.vy
    : mix(middle, state.ball.y, 0.49);
  if (looseClose) {
    return { x: state.ball.x, y: state.ball.y, pace: 1, sprint: true };
  }
  return {
    x: standX,
    y: clamp(readY, middle - 60, middle + 60),
    pace: 1,
    sprint: Boolean(flightTime),
  };
}

// Acceleration-limited movement toward a target, with a short "trap" state
// (just received the ball / just been tackled past) slowing the player.
export function movePlayer(player, target, dt) {
  const dx = target.x - player.x;
  const dy = target.y - player.y;
  const separation = Math.hypot(dx, dy);
  const urgency = Math.min(target.pace ?? 1, separation / 28);
  const sprinting = Boolean(target.sprint) && separation > 12;
  const trapDrag = player.trap > 0 ? 0.34 : 1;
  const topSpeed = player.speed * speedFactor(player, sprinting) * urgency * trapDrag;
  const blend = 1 - Math.exp(-dt * (player.trap > 0 ? 28 : 13));
  player.vx = mix(player.vx, separation > 0 ? (dx / separation) * topSpeed : 0, blend);
  player.vy = mix(player.vy, separation > 0 ? (dy / separation) * topSpeed : 0, blend);
  player.x = clamp(player.x + player.vx * dt, 9, FIELD.width - 9);
  player.y = clamp(player.y + player.vy * dt, 8, FIELD.height - 8);
  if (Math.abs(player.vx) > 14) player.face = Math.sign(player.vx);
  player.gait += Math.hypot(player.vx, player.vy) * dt * 0.081;
  player.trap = Math.max(0, player.trap - dt);
  player.shield = Math.max(0, player.shield - dt);
  player.tackle = Math.max(0, player.tackle - dt);
  updateStamina(player, sprinting, urgency, dt);
}

// Soft body separation: nobody may stand inside a neighbour's space, which
// keeps kits and numbers readable even in a goalmouth scramble. Opponents
// are kept a little further apart than team-mates.
export function separatePlayers(players) {
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const a = players[i];
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const separation = Math.hypot(dx, dy);
      const wanted = a.team === b.team ? 31 : 29;
      if (separation >= wanted) continue;
      const push = (wanted - separation) * 0.35;
      const ux = separation > 0 ? dx / separation : 1;
      const uy = separation > 0 ? dy / separation : 0;
      a.x = clamp(a.x - ux * push, 9, FIELD.width - 9);
      a.y = clamp(a.y - uy * push, 8, FIELD.height - 8);
      b.x = clamp(b.x + ux * push, 9, FIELD.width - 9);
      b.y = clamp(b.y + uy * push, 8, FIELD.height - 8);
    }
  }
}

function ellipseStroke(ctx, rx, ry) {
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.stroke();
}

function drawLegs(ctx, player, stride, lift, keeperColour) {
  ctx.lineCap = 'round';
  for (const sideSign of [-1, 1]) {
    const footX = sideSign * 5 + stride * sideSign * 6;
    const footY = -Math.max(0, stride * sideSign * 3);
    ctx.lineWidth = 5.5;
    ctx.strokeStyle = '#131f28';
    ctx.beginPath();
    ctx.moveTo(sideSign * 5, -11 - lift);
    ctx.lineTo(footX, footY);
    ctx.stroke();
    ctx.lineWidth = 3.2;
    ctx.strokeStyle = keeperColour;
    ctx.beginPath();
    ctx.moveTo(footX - player.face * 2, footY - 2.5);
    ctx.lineTo(footX, footY - 1);
    ctx.stroke();
  }
}

export function drawPlayer(ctx, player, selected, time) {
  const side = SIDES[player.team];
  const isKeeper = player.role === 'keeper';
  const playerAnchor = project(player.x, player.y);
  const playerScale = mix(0.92, 1.14, player.y / FIELD.height);
  const speedNow = Math.hypot(player.vx, player.vy);
  const strideSwing = Math.sin(player.gait) * Math.min(1, speedNow / 94);
  const strideLift = Math.abs(strideSwing) * 2;

  ctx.save();
  ctx.translate(playerAnchor.x, playerAnchor.y);
  ctx.scale(playerScale, playerScale);

  // Ground shadow.
  ctx.fillStyle = '#061e2180';
  ctx.beginPath();
  ctx.ellipse(4, 0, 19, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Selection ring under the player the human currently drives.
  if (selected) {
    ctx.strokeStyle = '#1a2a24';
    ctx.lineWidth = 6;
    ellipseStroke(ctx, 19, 9);
    ctx.strokeStyle = side.light;
    ctx.lineWidth = 2.6;
    ellipseStroke(ctx, 19, 9);
  }

  drawLegs(ctx, player, strideSwing, strideLift, isKeeper ? side.keeper : side.light);

  // Torso: a simple shirt silhouette with shaded sleeves.
  ctx.translate(0, -strideLift);
  ctx.beginPath();
  ctx.moveTo(-9, -31);
  ctx.lineTo(-17, -26);
  ctx.lineTo(-16, -19);
  ctx.lineTo(-11, -17);
  ctx.lineTo(-11, -9);
  ctx.quadraticCurveTo(0, -4, 11, -9);
  ctx.lineTo(11, -17);
  ctx.lineTo(16, -19);
  ctx.lineTo(17, -26);
  ctx.lineTo(9, -31);
  ctx.closePath();
  ctx.fillStyle = isKeeper ? side.keeper : side.shirt;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#102b28';
  ctx.stroke();
  ctx.fillStyle = isKeeper ? side.shade : side.shade + 'bd';
  ctx.fillRect(-10, -28, 3, 16);
  ctx.fillRect(7, -28, 3, 16);
  ctx.strokeStyle = side.light;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-14, -24);
  ctx.lineTo(-10, -27);
  ctx.moveTo(10, -27);
  ctx.lineTo(14, -24);
  ctx.stroke();

  // Head, turned toward the facing direction, hair on top.
  ctx.fillStyle = '#121d25';
  ctx.beginPath();
  ctx.ellipse(player.face * 1.4, -33, 7.3, 8.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = player.skin;
  ctx.beginPath();
  ctx.ellipse(player.face * 2.3, -32.3, 5.7, 6.3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#372929';
  ctx.beginPath();
  ctx.ellipse(-player.face * 0.4, -36.6, 4.9, 3, 0, 0, Math.PI * 2);
  ctx.fill();

  // Kit number on the chest.
  ctx.fillStyle = side.ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 ${player.number > 9 ? 14 : 16}px "DejaVu Sans", sans-serif`;
  ctx.fillText(player.number, 0, -18);
  ctx.translate(0, lift);
  drawStamina(ctx, player);

  // Bobbing marker above the human's current player.
  if (selected) {
    const markerY = -49 - Math.sin(time * 5) * 1.3;
    ctx.fillStyle = side.light;
    ctx.beginPath();
    ctx.moveTo(-5, markerY - 4);
    ctx.lineTo(5, markerY - 4);
    ctx.lineTo(0, markerY + 3);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}
