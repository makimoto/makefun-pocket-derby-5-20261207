// Pressing: the defending side sends its nearest one or two outfielders to
// close the carrier down. The press is recomputed every tick and drawn as
// amber rings with arrows converging on the ball — the visual that sells
// "PRESSURE x2" in a still. A presser close enough, with the carrier
// unshielded, may attempt the tackle (see findTackler).
import { clamp, distance, FIELD, project } from './config.js';
import { attackDirection } from './players.js';

export function updatePress(state) {
  const carrier = state.ball.owner;
  if (!carrier || carrier.role === 'keeper') {
    state.press = null;
    return;
  }
  const pursuers = [];
  for (const player of state.players) {
    if (player.team === carrier.team || player.role === 'keeper') continue;
    pursuers.push({ player, gap: distance(player, carrier) });
  }
  pursuers.sort((a, b) => a.gap - b.gap);
  const pressSquad = [pursuers[0].player];
  if (pursuers[1] && pursuers[1].gap < 230) pressSquad.push(pursuers[1].player);
  state.press = { owner: carrier, players: pressSquad, x: carrier.x, y: carrier.y, time: state.time };
}

// Where a presser runs: the lead presser steps onto the carrier's toe, the
// second one cuts the passing lane on the other side.
export function pressTarget(state, player) {
  const activePress = state.press;
  if (!activePress || state.ball.owner !== activePress.owner) return null;
  const pressRank = activePress.players.indexOf(player);
  if (pressRank < 0) return null;
  const carrier = activePress.owner;
  const goalwardDir = attackDirection(state, carrier.team);
  const laneSign = Math.sign(player.y - carrier.y) || (pressRank ? 1 : -1);
  return {
    x: carrier.x + carrier.vx * 0.15 + goalwardDir * (pressRank ? 15 : 1),
    y: carrier.y + carrier.vy * 0.13 + laneSign * (pressRank ? 18 : 2),
    pace: pressRank ? 0.94 : 1,
    sprint: distance(player, carrier) > (pressRank ? 71 : 34) && player.stamina > 0.27,
  };
}

export function pressureOn(state, carrier, radius = 100) {
  let presserCount = 0;
  for (const player of state.players) {
    if (player.team === carrier.team || player.role === 'keeper') continue;
    if (distance(player, carrier) < radius) presserCount++;
  }
  return presserCount;
}

// The carrier's escape plan when pressed: burst diagonally into the open
// side if a presser blocks the direct route, otherwise drift infield
// toward goal as the range closes.
export function dribbleTarget(state, owner) {
  const dir = attackDirection(state, owner.team);
  const middle = FIELD.height / 2;
  if (owner.role === 'keeper') {
    return { x: owner.x + dir * 30, y: middle, pace: 0.34 };
  }
  const goalLineX = dir === 1 ? FIELD.width : 0;
  const range = Math.abs(goalLineX - owner.x);
  const lead = state.press ? state.press.players[0] : null;
  const blockedAhead = lead && distance(lead, owner) < 96 && (lead.x - owner.x) * dir > -8;
  const openSide = Math.sign(owner.y - (lead ? lead.y : middle)) || (owner.y > middle ? 1 : -1);
  const burst = range > 170 && blockedAhead;
  const targetY = burst
    ? owner.y + openSide * 88
    : owner.y + (middle - owner.y) * (range < 300 ? 0.83 : 0.38);
  return {
    x: owner.x + dir * 112,
    y: clamp(targetY, 25, FIELD.height - 25),
    pace: 0.86,
    sprint: Boolean(burst) && owner.stamina > 0.40,
  };
}

export function findTackler(state) {
  const carrier = state.ball.owner;
  if (!carrier || carrier.shield > 0 || carrier.role === 'keeper') return null;
  const pressers = state.press ? state.press.players : [];
  for (const defender of pressers) {
    if (defender.team === carrier.team || defender.tackle > 0) continue;
    const gap = distance(carrier, defender);
    if (gap > 25.2) continue;
    const facingGain = (carrier.x - defender.x) * defender.face;
    const stripsIt = gap < 22.8 || Math.abs(carrier.vx) < 87 || facingGain > 7;
    if (stripsIt) return defender;
  }
  return null;
}

export function drawPressure(ctx, state) {
  const press = state.press;
  if (!press || state.phase !== 'play') return;
  const fade = clamp(1 - (state.time - press.time) / 0.72, 0, 1);
  if (fade <= 0) return;
  const carrierPoint = project(press.x, press.y);
  ctx.save();
  ctx.globalAlpha = fade;
  for (const player of press.players) {
    if (distance(player, press) > 109) continue;
    const point = project(player.x, player.y);
    // Amber warning ring around each presser.
    for (const [colour, width] of [['#522c2a', 5], ['#ffb02e', 2.5]]) {
      ctx.strokeStyle = colour;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.ellipse(point.x, point.y, 23, 12, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Arrow from the ring toward the carrier.
    const dx = carrierPoint.x - point.x;
    const dy = carrierPoint.y - point.y;
    const length = Math.hypot(dx, dy);
    if (length < 33) continue;
    const ux = dx / length;
    const uy = dy / length;
    const tipX = carrierPoint.x - ux * 12;
    const tipY = carrierPoint.y - uy * 12;
    ctx.beginPath();
    ctx.moveTo(point.x + ux * 19, point.y + uy * 13);
    ctx.lineTo(tipX, tipY);
    ctx.moveTo(tipX - ux * 7 - uy * 4, tipY - uy * 7 + ux * 4);
    ctx.lineTo(tipX, tipY);
    ctx.lineTo(tipX - ux * 7 + uy * 4, tipY - uy * 7 - ux * 4);
    ctx.stroke();
  }
  ctx.restore();
}
