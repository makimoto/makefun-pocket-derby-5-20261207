// Passing: pick the best receiver by scoring every team-mate on forward
// gain, lane clearance, space at the destination and (for the human) the
// direction being steered. Through balls beyond the defensive line and low
// crosses from wide areas are recognised and labelled on screen, and the
// receiver's run is drawn so a still shows the whole story.
import { strikeBall } from './ball.js';
import { clamp, distance, FIELD, project, SIDES } from './config.js';
import { attackDirection, fromOwnGoal } from './players.js';

// How close the nearest opponent comes to the passing lane, capped: a lane
// with nobody within 94 units is simply "clear".
function laneClearance(state, start, end, team) {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const lengthSq = Math.max(1, dx * dx + dy * dy);
  let clearance = 94;
  for (const rival of state.players) {
    if (rival.team === team) continue;
    const along = ((rival.x - start.x) * dx + (rival.y - start.y) * dy) / lengthSq;
    if (along < 0.09 || along > 1.06) continue;
    const offX = rival.x - start.x - dx * along;
    const offY = rival.y - start.y - dy * along;
    clearance = Math.min(clearance, Math.hypot(offX, offY));
  }
  return clearance;
}

function leadDistance(receiver, gain, crossing) {
  if (crossing) return 28;
  if (receiver.role === 'forward' && gain > 21) return 104;
  if (gain > 10) return 67;
  return 23;
}

export function choosePass(state, owner, aim = null) {
  const dir = attackDirection(state, owner.team);
  const middle = FIELD.height / 2;
  const ownerProgress = fromOwnGoal(state, owner.team, owner.x);
  const opponents = state.players.filter(p => p.team !== owner.team && p.role !== 'keeper');
  const defensiveLine = Math.max(...opponents.map(p => fromOwnGoal(state, owner.team, p.x)));
  const pressedHard = opponents.filter(p => distance(p, owner) < 91).length > 1;
  const steering = aim && Math.hypot(aim.x, aim.y) > 0.1;
  const lastPass = state.lastPass;
  let best = null;

  for (const receiver of state.players) {
    if (receiver.team !== owner.team || receiver === owner) continue;
    if (receiver.role === 'keeper') continue;
    const gap = distance(owner, receiver);
    if (gap < 31 || gap > 580) continue;
    const gain = (receiver.x - owner.x) * dir;
    const isWide = receiver.role === 'left' || receiver.role === 'right';
    const isCross = ownerProgress > 665
      && Math.abs(owner.y - middle) > 80
      && Math.abs(receiver.y - middle) < 85
      && Math.abs(receiver.y - owner.y) > 65;
    const target = {
      x: clamp(receiver.x + dir * leadDistance(receiver, gain, isCross), 21, FIELD.width - 21),
      y: clamp(
        receiver.y + receiver.vy * 0.24 + (isWide && !isCross ? Math.sign(receiver.y - middle) * 13 : 0),
        22, FIELD.height - 22),
    };
    const ahead = (target.x - owner.x) * dir;
    const clearance = laneClearance(state, owner, target, owner.team);
    const spaceAtTarget = Math.min(120, ...opponents.map(p => distance(p, target)));
    const isThrough = !isCross && gain > 40 && ahead > 111
      && fromOwnGoal(state, owner.team, target.x) > defensiveLine + 5;
    const isReturn = lastPass && lastPass.player === receiver && state.time - lastPass.started < 2.4;
    const bearing = steering
      ? ((receiver.x - owner.x) * aim.x + (receiver.y - owner.y) * aim.y) / gap
      : 0;
    let score = clamp(gain, -175, 260) * 0.44
      + clearance * 1.72
      + spaceAtTarget * 0.59
      + (isThrough ? 47 : 0)
      + (isCross ? 66 : 0)
      + bearing * 320
      - Math.max(0, gap - 265) * (owner.role === 'keeper' ? 0.43 : 0.21)
      - (isReturn ? 60 : 0);
    if (steering && bearing < -0.1) score -= 200;
    if (pressedHard && isWide) score += Math.abs(target.y - owner.y) * 0.34;
    const option = {
      receiver, target, clearance, gain,
      through: isThrough, crossing: isCross, score,
    };
    if (!best || score > best.score) best = option;
  }
  return best;
}

export function playPass(state, option) {
  if (!option) return null;
  const range = distance(state.ball, option.target);
  const pace = option.crossing ? 420 : option.through ? 399 : 372;
  const pass = strikeBall(state, option.target, {
    kind: 'pass',
    receiver: option.receiver,
    through: option.through,
    cross: option.crossing,
    duration: clamp(range / pace, 0.23, 1.35),
    friction: 116,
  });
  state.lastPass = pass;
  return pass;
}

// The receiver runs onto the pass target; if the ball is late, they go to
// the ball itself instead.
export function runTarget(state, player) {
  const action = state.ball.action;
  if (!action || action.receiver !== player) return null;
  const ballLate = action.elapsed > action.duration + 0.04;
  const aimPoint = ballLate ? state.ball : action.target;
  return {
    x: aimPoint.x, y: aimPoint.y,
    pace: 1, sprint: distance(player, aimPoint) > 42,
  };
}

// On-screen pass graphics: dashed lane while the ball travels, a landing
// ellipse, a curved run arrow for the receiver, and a label chip for long
// balls ("THROUGH BALL" / "LOW CROSS" / "PASS INTO SPACE").
export function drawRun(ctx, state) {
  const pass = state.lastPass;
  if (!pass || state.phase !== 'play') return;
  if (state.lastShot && state.lastShot.started > pass.started) return;
  const age = state.time - pass.started;
  const fade = clamp(pass.ended ? 0.8 - (state.time - pass.ended) * 2.4 : 1.2 - age * 0.26, 0, 1);
  if (fade <= 0) return;
  const colour = SIDES[pass.player.team].light;
  const originPx = project(pass.origin.x, pass.origin.y);
  const targetPx = project(pass.target.x, pass.target.y);
  const receiverPx = project(pass.receiver.x, pass.receiver.y);
  const ballPx = project(state.ball.x, state.ball.y);

  ctx.save();
  ctx.globalAlpha = fade;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (state.ball.action === pass) {
    ctx.setLineDash([4, 8]);
    ctx.strokeStyle = '#173d32';
    ctx.lineWidth = 5.2;
    ctx.beginPath();
    ctx.moveTo(ballPx.x, ballPx.y);
    ctx.lineTo(targetPx.x, targetPx.y);
    ctx.stroke();
    ctx.strokeStyle = colour;
    ctx.lineWidth = 2.55;
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.strokeStyle = colour;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.ellipse(targetPx.x, targetPx.y, 15, 9, 0, 0, Math.PI * 2);
  ctx.stroke();

  drawRunArrow(ctx, receiverPx, targetPx, colour);
  if (distance(pass.origin, pass.target) > 122) drawPassLabel(ctx, pass, originPx, targetPx, colour);
  ctx.restore();
}

function drawRunArrow(ctx, fromPx, toPx, colour) {
  const gap = Math.hypot(toPx.x - fromPx.x, toPx.y - fromPx.y);
  if (gap <= 24) return;
  const ux = (toPx.x - fromPx.x) / gap;
  const uy = (toPx.y - fromPx.y) / gap;
  const headX = toPx.x - ux * 16;
  const headY = toPx.y - uy * 15 + 7;
  const bend = ux > 0 ? 10 : -10;
  const shaft = Math.min(23, gap * 0.32);
  ctx.beginPath();
  ctx.moveTo(fromPx.x + ux * 12, fromPx.y + uy * 9 + 10);
  ctx.quadraticCurveTo(
    (fromPx.x + headX) / 2, (fromPx.y + headY) / 2 + bend,
    headX - ux * 6, headY - uy * 6);
  ctx.strokeStyle = '#183e33';
  ctx.lineWidth = 9;
  ctx.stroke();
  ctx.lineWidth = 4;
  ctx.strokeStyle = colour;
  ctx.stroke();
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(headX, headY);
  ctx.lineTo(headX - ux * shaft - uy * 6, headY - uy * shaft + ux * 6);
  ctx.lineTo(headX - ux * shaft + uy * 6, headY - uy * shaft - ux * 6);
  ctx.closePath();
  ctx.fill();
}

function drawPassLabel(ctx, pass, originPx, targetPx, colour) {
  const heading = pass.through ? 'THROUGH BALL' : pass.cross ? 'LOW CROSS' : 'PASS INTO SPACE';
  const steep = Math.abs(targetPx.y - originPx.y) > 110;
  const sideOffset = steep ? Math.sign(targetPx.y - originPx.y) * 38 : 0;
  const x = clamp(originPx.x * 0.67 + targetPx.x * 0.33 + sideOffset, 144, 1100);
  const y = originPx.y * 0.67 + targetPx.y * 0.33 - (steep ? 26 : 19);
  ctx.font = '800 12px "DejaVu Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const width = ctx.measureText(heading).width + 20;
  ctx.fillStyle = '#0a271f';
  ctx.beginPath();
  ctx.roundRect(x - width / 2, y - 10, width, 20, 3);
  ctx.fill();
  ctx.fillStyle = colour;
  ctx.fillText(heading, x, y);
}
