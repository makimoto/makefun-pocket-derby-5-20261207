import { strikeBall } from './ball.js';
import { clamp, distance, FIELD, project, SIDES } from './config.js';
import { attackDirection, fromOwnGoal } from './players.js';

function laneClearance(state, start, end, team) {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const lengthSquared = dx * dx + dy * dy;
  let clearance = 94;
  for (const rival of state.players) {
    if (rival.team === team) continue;
    const along = ((rival.x - start.x) * dx + (rival.y - start.y) * dy) / Math.max(1, lengthSquared);
    if (along < 0.09 || along > 1.06) continue;
    const gap = Math.hypot(rival.x - start.x - dx * along, rival.y - start.y - dy * along);
    clearance = Math.min(clearance, gap);
  }
  return clearance;
}

export function choosePass(state, owner, aim = null) {
  const direction = attackDirection(state, owner.team);
  const middle = FIELD.height / 2;
  const progress = fromOwnGoal(state, owner.team, owner.x);
  const defendingOutfield = state.players.filter(player => player.team !== owner.team && player.role !== 'keeper');
  const line = Math.max(...defendingOutfield.map(player => fromOwnGoal(state, owner.team, player.x)));
  const previousPass = state.lastPass;
  const underPressure = defendingOutfield.filter(player => distance(player, owner) < 91).length > 1;
  const steer = aim && Math.hypot(aim.x, aim.y) > 0.1;
  let best = null;
  for (const receiver of state.players) {
    if (receiver.team !== owner.team || receiver === owner || receiver.role === 'keeper') continue;
    const gap = distance(owner, receiver);
    if (gap < 31 || gap > 580) continue;
    const gain = (receiver.x - owner.x) * direction;
    const wide = receiver.role === 'left' || receiver.role === 'right';
    const crossing = progress > 665 && Math.abs(owner.y - middle) > 80 &&
      Math.abs(receiver.y - middle) < 85 && Math.abs(receiver.y - owner.y) > 65;
    const lead = crossing ? 28 : receiver.role === 'forward' && gain > 21 ? 104 : gain > 10 ? 67 : 23;
    const target = {
      x: clamp(receiver.x + direction * lead, 21, FIELD.width - 21),
      y: clamp(receiver.y + receiver.vy * 0.24 + (wide && !crossing ? Math.sign(receiver.y - middle) * 13 : 0), 22, FIELD.height - 22),
    };
    const ahead = (target.x - owner.x) * direction;
    const clearance = laneClearance(state, owner, target, owner.team);
    const runSpace = Math.min(120, ...defendingOutfield.map(player => distance(player, target)));
    const through = !crossing && gain > 40 && ahead > 111 && fromOwnGoal(state, owner.team, target.x) > line + 5;
    const returnBall = previousPass?.player === receiver && state.time - previousPass.started < 2.4;
    const bearing = steer ? ((receiver.x - owner.x) * aim.x + (receiver.y - owner.y) * aim.y) / gap : 0;
    const score = clamp(gain, -175, 260) * 0.44 + clearance * 1.72 + runSpace * 0.59
      + (through ? 47 : 0) + (crossing ? 66 : 0) + bearing * 320 - (steer && bearing < -0.1 ? 200 : 0)
      + (underPressure && wide ? Math.abs(target.y - owner.y) * 0.34 : 0)
      - Math.max(0, gap - 265) * (owner.role === 'keeper' ? 0.43 : 0.21) - (returnBall ? 60 : 0);
    const option = { receiver, target, clearance, gain, through, crossing, score };
    if (!best || score > best.score) best = option;
  }
  return best;
}

export function playPass(state, option) {
  if (!option) return null;
  const range = distance(state.ball, option.target);
  const pace = option.crossing ? 420 : option.through ? 399 : 372;
  const pass = strikeBall(state, option.target, {
    kind: 'pass', receiver: option.receiver, through: option.through, cross: option.crossing,
    duration: clamp(range / pace, 0.23, 1.35), friction: 116,
  });
  state.lastPass = pass;
  return pass;
}

export function runTarget(state, player) {
  const pass = state.ball.action;
  if (pass?.receiver !== player) return null;
  const late = pass.elapsed > pass.duration + 0.04;
  const approach = late ? state.ball : pass.target;
  return { x: approach.x, y: approach.y, pace: 1, sprint: distance(player, approach) > 42 };
}

export function drawRun(ctx, state) {
  const pass = state.lastPass;
  if (!pass || state.phase !== 'play' || state.lastShot?.started > pass.started) return;
  const age = state.time - pass.started;
  const fade = clamp(pass.ended ? 0.8 - (state.time - pass.ended) * 2.4 : 1.2 - age * 0.26, 0, 1);
  if (fade <= 0) return;
  const color = SIDES[pass.player.team].light;
  const start = project(pass.origin.x, pass.origin.y);
  const end = project(pass.target.x, pass.target.y);
  const receiving = project(pass.receiver.x, pass.receiver.y);
  const ball = project(state.ball.x, state.ball.y);
  ctx.save();
  ctx.globalAlpha = fade;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (state.ball.action === pass) {
    ctx.strokeStyle = '#173d32';
    ctx.lineWidth = 5.2;
    ctx.setLineDash([4, 8]);
    ctx.beginPath();
    ctx.moveTo(ball.x, ball.y);
    ctx.lineTo(end.x, end.y);
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.55;
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.strokeStyle = color;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.ellipse(end.x, end.y, 15, 9, 0, 0, Math.PI * 2);
  ctx.stroke();

  const gap = Math.hypot(end.x - receiving.x, end.y - receiving.y);
  if (gap > 24) {
    const ux = (end.x - receiving.x) / gap;
    const uy = (end.y - receiving.y) / gap;
    const x = end.x - ux * 16;
    const y = end.y - uy * 15 + 7;
    const bend = ux > 0 ? 10 : -10;
    const shaft = Math.min(23, gap * 0.32);
    ctx.beginPath();
    ctx.moveTo(receiving.x + ux * 12, receiving.y + uy * 9 + 10);
    ctx.quadraticCurveTo((receiving.x + x) / 2, (receiving.y + y) / 2 + bend, x - ux * 6, y - uy * 6);
    ctx.strokeStyle = '#183e33';
    ctx.lineWidth = 9;
    ctx.stroke();
    ctx.lineWidth = 4;
    ctx.strokeStyle = color;
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - ux * shaft - uy * 6, y - uy * shaft + ux * 6);
    ctx.lineTo(x - ux * shaft + uy * 6, y - uy * shaft - ux * 6);
    ctx.closePath();
    ctx.fill();
  }

  if (distance(pass.origin, pass.target) > 122) {
    const heading = pass.through ? 'THROUGH BALL' : pass.cross ? 'LOW CROSS' : 'PASS INTO SPACE';
    const steep = Math.abs(end.y - start.y) > 110;
    const side = steep ? Math.sign(end.y - start.y) * 38 : 0;
    const x = clamp(start.x * 0.67 + end.x * 0.33 + side, 144, 1100);
    const y = start.y * 0.67 + end.y * 0.33 - (steep ? 26 : 19);
    ctx.font = '800 12px "DejaVu Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const width = ctx.measureText(heading).width + 20;
    ctx.fillStyle = '#0a271f';
    ctx.beginPath();
    ctx.roundRect(x - width / 2, y - 10, width, 20, 3);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.fillText(heading, x, y);
  }
  ctx.restore();
}
