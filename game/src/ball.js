import { clamp, distance, FIELD, project, SIDES } from './config.js';

export function createBall() {
  return { x: FIELD.width / 2, y: FIELD.height / 2, z: 0, vx: 0, vy: 0, owner: null, heldSince: 0, lastTouch: null, action: null };
}

export function carryBall(ball) {
  const player = ball.owner;
  ball.x = player.x + player.face * 11;
  ball.y = player.y + 2.5 + Math.sin(player.gait * 2) * 2;
}

export function claimBall(state, player, trap = false) {
  const ball = state.ball;
  ball.owner = player;
  ball.heldSince = state.time;
  ball.lastTouch = player;
  ball.z = ball.vx = ball.vy = 0;
  ball.action = null;
  player.trap = trap ? 0.17 : 0;
  player.shield = trap ? 0.34 : 0.60;
  state.charge = null;
  carryBall(ball);
}

export function strikeBall(state, target, options) {
  const ball = state.ball;
  const origin = { x: ball.x, y: ball.y };
  const action = {
    ...options, origin, target, started: state.time, elapsed: 0, ended: null,
    player: ball.owner, points: [{ ...origin, z: 0, time: state.time }],
  };
  const gap = distance(origin, target);
  const speed = gap / action.duration + (action.friction ?? 0) * action.duration / 2;
  ball.vx = (target.x - origin.x) / Math.max(1, gap) * speed;
  ball.vy = (target.y - origin.y) / Math.max(1, gap) * speed;
  ball.lastTouch = ball.owner;
  ball.owner = null;
  ball.action = action;
  return action;
}

export function advanceBall(state, dt) {
  const ball = state.ball;
  if (ball.owner) {
    carryBall(ball);
    return;
  }
  const action = ball.action;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  if (!action) return;
  action.elapsed += dt;
  const portion = clamp(action.elapsed / action.duration, 0, 1);
  ball.z = action.peak ? 4 * action.peak * portion * (1 - portion) : 0;
  const speed = Math.hypot(ball.vx, ball.vy);
  if (action.friction && speed) {
    const keep = Math.max(0, 1 - action.friction * dt / speed);
    ball.vx *= keep;
    ball.vy *= keep;
  }
  if (state.time - action.points.at(-1).time >= 0.031) {
    action.points.push({ x: ball.x, y: ball.y, z: ball.z, time: state.time });
    if (action.points.length > 100) action.points.shift();
  }
}

export function findCollector(state) {
  const { ball } = state;
  let winner = null;
  let bestGap = Infinity;
  const action = ball.action;
  for (const player of state.players) {
    if (action?.player === player && action.elapsed < 0.35) continue;
    const keeper = player.role === 'keeper';
    const shot = action?.kind === 'shot';
    const receiver = action?.receiver === player;
    const maxHeight = keeper ? 42 : shot ? 12 : 19;
    if (ball.z > maxHeight) continue;
    const reach = keeper ? (shot ? 29 : 26) : receiver ? 24 : shot ? 13.5 : 17;
    const gap = distance(player, ball);
    if (gap > reach || gap >= bestGap) continue;
    winner = player;
    bestGap = gap;
  }
  return winner;
}

export function settleInNet(state, dt) {
  const { ball, goal } = state;
  const inside = goal.side === 1 ? FIELD.width : 0;
  const back = inside + goal.side * (FIELD.depth - 7);
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  if ((ball.x - back) * goal.side > 0) {
    ball.x = back;
    ball.vx *= -0.25;
  }
  ball.x = clamp(ball.x, Math.min(inside + goal.side * 8, back), Math.max(inside + goal.side * 8, back));
  ball.y = clamp(ball.y, (FIELD.height - FIELD.mouth) / 2 + 5, (FIELD.height + FIELD.mouth) / 2 - 5);
  ball.vx *= Math.pow(0.017, dt);
  ball.vy *= Math.pow(0.005, dt);
  ball.z = Math.max(0, ball.z - dt * 24);
}

function drawTrace(ctx, state, action) {
  if (!action || !action.points.length) return;
  const age = state.time - (action.ended ?? action.started);
  const goal = action.kind === 'shot' && state.phase === 'goal';
  const duration = goal ? 1.82 : action.ended ? 0.95 : 2.35;
  const fade = clamp(1 - age / duration, 0, 1);
  if (fade <= 0) return;
  const pigment = SIDES[action.player.team].light;
  const points = action.points;
  const shot = action.kind === 'shot';
  ctx.save();
  ctx.lineCap = 'round';
  if (shot) {
    ctx.globalAlpha = fade * 0.90;
    ctx.setLineDash([3, 7]);
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = '#ebf0cc';
    ctx.beginPath();
    points.forEach((p, index) => {
      const point = project(p.x, p.y);
      if (index === 0) ctx.moveTo(point.x, point.y);
      else ctx.lineTo(point.x, point.y);
    });
    ctx.stroke();
    ctx.setLineDash([]);
  }
  const thickness = shot ? 6.5 : 5;
  for (let index = 1; index < points.length; index++) {
    const a = project(points[index - 1].x, points[index - 1].y, points[index - 1].z);
    const b = project(points[index].x, points[index].y, points[index].z);
    const hover = index / points.length;
    ctx.globalAlpha = fade * (0.43 + hover * 0.57);
    ctx.lineWidth = thickness * (0.35 + hover * 0.65);
    ctx.strokeStyle = pigment;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  if (points.length > 1) {
    ctx.globalAlpha = fade * 0.75;
    ctx.lineWidth = shot ? 2.1 : 1.55;
    ctx.strokeStyle = '#fff7d8';
    ctx.beginPath();
    points.forEach((p, index) => {
      const point = project(p.x, p.y, p.z);
      if (index === 0) ctx.moveTo(point.x, point.y);
      else ctx.lineTo(point.x, point.y);
    });
    ctx.stroke();
  }
  ctx.restore();
}

export function drawBallTrails(ctx, state) {
  if (state.phase === 'fulltime' || state.phase === 'title' || state.phase === 'halftime') return;
  drawTrace(ctx, state, state.lastPass);
  drawTrace(ctx, state, state.lastShot);
}

export function drawBall(ctx, state) {
  const { ball } = state;
  const ground = project(ball.x, ball.y);
  const air = project(ball.x, ball.y, ball.z);
  const radius = ball.owner ? 6.2 : 7.7;
  ctx.save();
  if (ball.z > 13) {
    ctx.strokeStyle = '#fff4c2';
    ctx.lineWidth = 2.1;
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.moveTo(air.x, air.y);
    ctx.lineTo(ground.x, ground.y + 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.strokeStyle = '#e8f5c8aa';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(ground.x + 4 + ball.z * 0.08, ground.y + 3, 10.5 + ball.z * 0.03, 5.3, -0.15, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#091c1fbb';
  ctx.beginPath();
  ctx.ellipse(ground.x + 4 + ball.z * 0.08, ground.y + 3, 9.5 + ball.z * 0.03, 4.5, -0.15, 0, Math.PI * 2);
  ctx.fill();

  ctx.translate(air.x, air.y);
  ctx.strokeStyle = '#0e302d';
  ctx.lineWidth = 5.4;
  ctx.beginPath();
  ctx.arc(0, 0, radius + 5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = ball.owner ? '#ffedc48f' : '#fff2bb';
  ctx.lineWidth = ball.owner ? 1.5 : 2;
  ctx.stroke();
  if (!ball.owner) {
    ctx.strokeStyle = '#fff7d3';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(-radius - 9, 0);
    ctx.lineTo(-radius - 4, 0);
    ctx.moveTo(radius + 4, 0);
    ctx.lineTo(radius + 9, 0);
    ctx.stroke();
  }

  const tone = ctx.createRadialGradient(-2, -3, 0, 0, 1, radius + 1);
  tone.addColorStop(0.2, '#fffff0');
  tone.addColorStop(0.72, '#faf1d8');
  tone.addColorStop(1, '#b5c0ab');
  ctx.fillStyle = tone;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#192a2e';
  ctx.rotate((ball.x + ball.y * 0.55) * 0.05);
  for (const [x, y, size] of [[0, 0, 2.9], [-radius * 0.73, -1.3, 1.7], [radius * 0.55, -radius * 0.52, 1.5], [1.2, radius * 0.73, 1.6]]) {
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const angle = i * Math.PI * 0.4 - Math.PI / 2;
      ctx.lineTo(x + Math.cos(angle) * size, y + Math.sin(angle) * size);
    }
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}
