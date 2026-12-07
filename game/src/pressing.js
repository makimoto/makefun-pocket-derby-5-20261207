import { clamp, distance, FIELD, project } from './config.js';
import { attackDirection } from './players.js';

export function updatePress(state) {
  const owner = state.ball.owner;
  if (!owner) return;
  if (owner.role === 'keeper') {
    state.press = null;
    return;
  }
  const nearby = state.players
    .filter(player => player.team !== owner.team && player.role !== 'keeper')
    .map(player => ({ player, gap: distance(player, owner) }))
    .sort((a, b) => a.gap - b.gap);
  const second = nearby[1].gap < 230 ? nearby[1] : null;
  state.press = {
    owner, players: second ? [nearby[0].player, second.player] : [nearby[0].player],
    x: owner.x, y: owner.y, time: state.time,
  };
}

export function pressTarget(state, player) {
  const press = state.press;
  if (!press || state.ball.owner !== press.owner) return null;
  const rank = press.players.indexOf(player);
  if (rank < 0) return null;
  const owner = press.owner;
  const side = Math.sign(player.y - owner.y) || (rank ? 1 : -1);
  const direction = attackDirection(state, owner.team);
  return {
    x: owner.x + owner.vx * 0.15 + direction * (rank ? 15 : 1),
    y: owner.y + owner.vy * 0.13 + side * (rank ? 18 : 2),
    pace: rank ? 0.94 : 1,
    sprint: distance(player, owner) > (rank ? 71 : 34) && player.stamina > 0.27,
  };
}

export function pressureOn(state, carrier, radius = 100) {
  return state.players.filter(player => player.team !== carrier.team && player.role !== 'keeper' && distance(player, carrier) < radius).length;
}

export function dribbleTarget(state, owner) {
  const direction = attackDirection(state, owner.team);
  const middle = FIELD.height / 2;
  if (owner.role === 'keeper') {
    return { x: owner.x + direction * 30, y: middle, pace: 0.34 };
  }
  const range = Math.abs((direction === 1 ? FIELD.width : 0) - owner.x);
  const nearest = state.press?.players[0];
  const blocked = nearest && distance(nearest, owner) < 96 && (nearest.x - owner.x) * direction > -8;
  const openSide = Math.sign(owner.y - (nearest?.y ?? middle)) || (owner.y > middle ? 1 : -1);
  const rush = range > 170 && blocked;
  const y = rush ? owner.y + openSide * 88 : owner.y + (middle - owner.y) * (range < 300 ? 0.83 : 0.38);
  return { x: owner.x + direction * 112, y: clamp(y, 25, FIELD.height - 25), pace: 0.86, sprint: rush && owner.stamina > 0.40 };
}

export function findTackler(state) {
  const owner = state.ball.owner;
  if (!owner || owner.shield > 0 || owner.role === 'keeper') return null;
  for (const defender of state.press?.players ?? []) {
    if (defender.team === owner.team || defender.tackle > 0) continue;
    const gap = distance(owner, defender);
    if (gap > 25.2) continue;
    const facing = (owner.x - defender.x) * defender.face;
    const canStrip = gap < 22.8 || Math.abs(owner.vx) < 87 || facing > 7;
    if (canStrip) return defender;
  }
  return null;
}

export function drawPressure(ctx, state) {
  const press = state.press;
  if (!press || state.phase !== 'play') return;
  const fade = clamp(1 - (state.time - press.time) / 0.72, 0, 1);
  if (fade === 0) return;
  const carrier = project(press.x, press.y);
  ctx.save();
  ctx.globalAlpha = fade;
  for (const player of press.players) {
    const gap = distance(player, press);
    if (gap > 109) continue;
    const point = project(player.x, player.y);
    ctx.strokeStyle = '#522c2a';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(point.x, point.y, 23, 12, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#ffb02e';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(point.x, point.y, 23, 12, 0, 0, Math.PI * 2);
    ctx.stroke();
    const dx = carrier.x - point.x;
    const dy = carrier.y - point.y;
    const length = Math.hypot(dx, dy);
    if (length < 33) continue;
    const ux = dx / length;
    const uy = dy / length;
    const endX = carrier.x - ux * 12;
    const endY = carrier.y - uy * 12;
    ctx.beginPath();
    ctx.moveTo(point.x + ux * 19, point.y + uy * 13);
    ctx.lineTo(endX, endY);
    ctx.moveTo(endX - ux * 7 - uy * 4, endY - uy * 7 + ux * 4);
    ctx.lineTo(endX, endY);
    ctx.lineTo(endX - ux * 7 + uy * 4, endY - uy * 7 - ux * 4);
    ctx.stroke();
  }
  ctx.restore();
}
