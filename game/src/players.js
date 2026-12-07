import { clamp, distance, FIELD, mix, project, SIDES } from './config.js';
import { drawStamina, speedFactor, updateStamina } from './stamina.js';

const ROLES = [
  { role: 'keeper', number: 1, depth: 0.035, lane: 0.50, speed: 116, fatigue: 0.005 },
  { role: 'back', number: 4, depth: 0.27, lane: 0.49, speed: 108, fatigue: 0.012 },
  { role: 'left', number: 7, depth: 0.46, lane: 0.17, speed: 119, fatigue: 0.017 },
  { role: 'pivot', number: 8, depth: 0.44, lane: 0.53, speed: 111, fatigue: 0.015 },
  { role: 'right', number: 11, depth: 0.49, lane: 0.83, speed: 119, fatigue: 0.018 },
  { role: 'forward', number: 9, depth: 0.67, lane: 0.46, speed: 119, fatigue: 0.016 },
];

const NAMES = [
  ['SOL', 'JULES', 'LUX', 'KAI', 'BO', 'RIN'],
  ['NOOR', 'INES', 'ARI', 'SATO', 'MILO', 'VALE'],
];
const SKIN = ['#f0bb8b', '#9e6145', '#eab280', '#c68858', '#814b38', '#efbd91'];

export function attackDirection(state, team) {
  return (state.half === 1 ? -1 : 1) * (team === 0 ? 1 : -1);
}

export function fromOwnGoal(state, team, x) {
  return attackDirection(state, team) === 1 ? x : FIELD.width - x;
}

export function createPlayers() {
  return SIDES.flatMap((_, team) => ROLES.map((role, index) => ({
    ...role, team, name: NAMES[team][index], skin: SKIN[(index + 2 * team) % SKIN.length],
    x: 0, y: 0, vx: 0, vy: 0, face: 1, gait: index * 0.7,
    stamina: 1, reserve: 1, trap: 0, shield: 0, tackle: 0,
  })));
}

export function setFormation(state, kickoffTeam) {
  for (const player of state.players) {
    const direction = attackDirection(state, player.team);
    const ownGoal = direction === 1 ? 0 : FIELD.width;
    const depth = player.role === 'forward' ? 0.44 : player.depth;
    player.x = ownGoal + direction * FIELD.width * depth;
    player.y = FIELD.height * player.lane;
    if (player.role === 'pivot') player.x -= direction * 42;
    if (player.role === 'back') player.y += direction * 35;
    if (player.role === 'left' || player.role === 'right') player.x -= direction * (player.team === kickoffTeam ? 12 : 29);
    if (player.role === 'forward' && player.team === kickoffTeam) {
      player.x = FIELD.width / 2 - direction * 10;
      player.y = FIELD.height / 2;
    } else if (player.role === 'forward') {
      player.x -= direction * 35;
      player.y = FIELD.height * 0.59;
    }
    player.face = direction;
    player.vx = player.vy = player.trap = player.shield = player.tackle = 0;
  }
  return state.players.find(player => player.team === kickoffTeam && player.role === 'forward');
}

export function closestPlayer(players, point, team, includeKeeper = false) {
  let closest = null;
  let range = Infinity;
  for (const player of players) {
    if (player.team !== team || (!includeKeeper && player.role === 'keeper')) continue;
    const gap = distance(player, point);
    if (gap < range) {
      closest = player;
      range = gap;
    }
  }
  return closest;
}

export function shapeTarget(state, player, attacking) {
  if (player.role === 'keeper') return keeperTarget(state, player);
  const progress = fromOwnGoal(state, player.team, state.ball.x);
  const direction = attackDirection(state, player.team);
  const forward = player.role === 'forward';
  const wide = player.role === 'left' || player.role === 'right';
  const shift = (progress - FIELD.width / 2) * (forward ? 0.31 : 0.53);
  const line = player.depth * FIELD.width + shift + (attacking ? (forward ? 106 : 60) : -32);
  const lane = player.lane * FIELD.height + (state.ball.y - FIELD.height / 2) * (wide ? 0.13 : 0.25);
  return {
    x: clamp(direction === 1 ? line : FIELD.width - line, 24, FIELD.width - 24),
    y: clamp(lane, 29, FIELD.height - 29),
    pace: attacking && (forward || wide) ? 0.98 : 0.82,
    sprint: false,
  };
}

function keeperTarget(state, player) {
  const direction = attackDirection(state, player.team);
  const depth = fromOwnGoal(state, player.team, state.ball.x);
  const goalX = direction === 1 ? 0 : FIELD.width;
  const middle = FIELD.height / 2;
  const shot = state.ball.action?.kind === 'shot' && state.ball.action.player.team !== player.team;
  const chase = !state.ball.owner && !shot && depth < 111 && Math.abs(state.ball.y - middle) < 109;
  const keeperX = goalX + direction * (shot ? 14 : clamp(10 + (270 - depth) * 0.10, 12, 36));
  const flight = shot && state.ball.action.elapsed > 0.15 && state.ball.vx
    ? clamp((keeperX - state.ball.x) / state.ball.vx, 0, 1.15) : 0;
  const read = shot && flight ? state.ball.y + flight * state.ball.vy : mix(middle, state.ball.y, 0.49);
  return {
    x: chase ? state.ball.x : keeperX,
    y: chase ? state.ball.y : clamp(read, middle - 60, middle + 60),
    pace: 1, sprint: chase || Boolean(flight),
  };
}

export function movePlayer(player, target, dt) {
  const dx = target.x - player.x;
  const dy = target.y - player.y;
  const gap = Math.hypot(dx, dy);
  const pace = Math.min(target.pace ?? 1, gap / 28);
  const sprint = target.sprint && gap > 12;
  const speed = player.speed * speedFactor(player, sprint) * pace * (player.trap > 0 ? 0.34 : 1);
  const blend = 1 - Math.exp(-dt * (player.trap > 0 ? 28 : 13));
  player.vx = mix(player.vx, gap ? dx / gap * speed : 0, blend);
  player.vy = mix(player.vy, gap ? dy / gap * speed : 0, blend);
  player.x = clamp(player.x + player.vx * dt, 9, FIELD.width - 9);
  player.y = clamp(player.y + player.vy * dt, 8, FIELD.height - 8);
  if (Math.abs(player.vx) > 14) player.face = Math.sign(player.vx);
  player.gait += Math.hypot(player.vx, player.vy) * dt * 0.081;
  player.trap = Math.max(0, player.trap - dt);
  player.shield = Math.max(0, player.shield - dt);
  player.tackle = Math.max(0, player.tackle - dt);
  updateStamina(player, sprint, pace, dt);
}

export function separatePlayers(players) {
  for (let i = 0; i < players.length; i++) {
    const a = players[i];
    for (let j = i + 1; j < players.length; j++) {
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const gap = Math.hypot(dx, dy);
      const spacing = a.team === b.team ? 31 : 29;
      if (gap >= spacing) continue;
      const shift = (spacing - gap) * 0.35;
      const x = gap ? dx / gap * shift : shift;
      const y = gap ? dy / gap * shift : 0;
      a.x = clamp(a.x - x, 9, FIELD.width - 9);
      a.y = clamp(a.y - y, 8, FIELD.height - 8);
      b.x = clamp(b.x + x, 9, FIELD.width - 9);
      b.y = clamp(b.y + y, 8, FIELD.height - 8);
    }
  }
}

export function drawPlayer(ctx, player, selected, time) {
  const point = project(player.x, player.y);
  const scale = mix(0.92, 1.14, player.y / FIELD.height);
  const side = SIDES[player.team];
  const keeper = player.role === 'keeper';
  const stride = Math.sin(player.gait) * Math.min(1, Math.hypot(player.vx, player.vy) / 94);
  const lift = Math.abs(stride) * 2;
  ctx.save();
  ctx.translate(point.x, point.y);
  ctx.scale(scale, scale);

  ctx.fillStyle = '#061e2180';
  ctx.beginPath();
  ctx.ellipse(4, 0, 19, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();

  if (selected) {
    ctx.strokeStyle = '#1a2a24';
    ctx.lineWidth = 6;
    ring(ctx, 19, 9);
    ctx.strokeStyle = side.light;
    ctx.lineWidth = 2.6;
    ring(ctx, 19, 9);
  }

  ctx.lineCap = 'round';
  ctx.lineWidth = 5.5;
  ctx.strokeStyle = '#131f28';
  for (const direction of [-1, 1]) {
    const footX = direction * 5 + stride * direction * 6;
    const footY = -Math.max(0, stride * direction * 3);
    ctx.beginPath();
    ctx.moveTo(direction * 5, -11 - lift);
    ctx.lineTo(footX, footY);
    ctx.stroke();
    ctx.lineWidth = 3.2;
    ctx.strokeStyle = keeper ? side.keeper : side.light;
    ctx.beginPath();
    ctx.moveTo(footX - player.face * 2, footY - 2.5);
    ctx.lineTo(footX, footY - 1);
    ctx.stroke();
    ctx.lineWidth = 5.5;
    ctx.strokeStyle = '#131f28';
  }

  ctx.translate(0, -lift);
  ctx.fillStyle = '#061d20';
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
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#102b28';
  ctx.stroke();
  ctx.fillStyle = keeper ? side.keeper : side.shirt;
  ctx.fill();

  ctx.fillStyle = keeper ? side.shade : side.shade + 'bd';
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

  ctx.fillStyle = side.ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `900 ${player.number > 9 ? 14 : 16}px "DejaVu Sans", sans-serif`;
  ctx.fillText(player.number, 0, -18);
  ctx.translate(0, lift);
  drawStamina(ctx, player);

  if (selected) {
    const top = -49 - Math.sin(time * 5) * 1.3;
    ctx.fillStyle = side.light;
    ctx.beginPath();
    ctx.moveTo(-5, top - 4);
    ctx.lineTo(5, top - 4);
    ctx.lineTo(0, top + 3);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function ring(ctx, x, y) {
  ctx.beginPath();
  ctx.ellipse(0, 0, x, y, 0, 0, Math.PI * 2);
  ctx.stroke();
}
