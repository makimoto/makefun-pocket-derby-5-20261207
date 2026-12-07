// The ball: carried at the owner's feet, struck into a timed "action"
// (pass / shot) with a recorded flight path, collected by whoever reaches
// it first, and settled gently into the net after a goal. The flight path
// doubles as the trail drawn behind passes and shots.
import { clamp, distance, FIELD, project, SIDES } from './config.js';

export function createBall() {
  return {
    x: FIELD.width / 2, y: FIELD.height / 2, z: 0,
    vx: 0, vy: 0,
    owner: null, heldSince: 0, lastTouch: null, action: null,
  };
}

// A carried ball sits just ahead of the owner's facing, bobbing with gait.
export function carryBall(ball) {
  const owner = ball.owner;
  ball.x = owner.x + owner.face * 11;
  ball.y = owner.y + 2.5 + Math.sin(owner.gait * 2) * 2;
}

export function claimBall(state, player, trap = false) {
  const ball = state.ball;
  ball.owner = player;
  ball.heldSince = state.time;
  ball.lastTouch = player;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.action = null;
  player.trap = trap ? 0.17 : 0;
  player.shield = trap ? 0.34 : 0.60;
  state.charge = null;
  carryBall(ball);
}

// Kick the ball toward a target over a fixed duration. Initial speed is
// solved so that, with the given friction, the ball arrives on time; the
// arc height peaks mid-flight when "peak" is set.
export function strikeBall(state, target, options) {
  const ball = state.ball;
  const origin = { x: ball.x, y: ball.y };
  const strike = {
    ...options,
    origin, target,
    started: state.time, elapsed: 0, ended: null,
    player: ball.owner,
    points: [{ ...origin, z: 0, time: state.time }],
  };
  const gap = distance(origin, target);
  const friction = strike.friction ?? 0;
  const launchSpeed = gap / strike.duration + friction * strike.duration / 2;
  const dirX = (target.x - origin.x) / Math.max(1, gap);
  const dirY = (target.y - origin.y) / Math.max(1, gap);
  ball.vx = dirX * launchSpeed;
  ball.vy = dirY * launchSpeed;
  ball.lastTouch = ball.owner;
  ball.owner = null;
  ball.action = strike;
  return strike;
}

export function advanceBall(state, dt) {
  const ball = state.ball;
  if (ball.owner) {
    carryBall(ball);
    return;
  }
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  const strike = ball.action;
  if (!strike) return;
  strike.elapsed += dt;
  const progress = clamp(strike.elapsed / strike.duration, 0, 1);
  ball.z = strike.peak ? 4 * strike.peak * progress * (1 - progress) : 0;
  if (strike.friction) {
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > 0) {
      const keepFactor = Math.max(0, 1 - strike.friction * dt / speed);
      ball.vx *= keepFactor;
      ball.vy *= keepFactor;
    }
  }
  // Sample the flight path for the trail, about every other frame.
  const lastPoint = strike.points[strike.points.length - 1];
  if (state.time - lastPoint.time >= 0.031) {
    strike.points.push({ x: ball.x, y: ball.y, z: ball.z, time: state.time });
    if (strike.points.length > 100) strike.points.shift();
  }
}

// Who can take this ball right now? Keepers reach highest and widest
// (widest of all against shots), the intended receiver gets a generous
// reach, and everyone else must be close and the ball low.
export function findCollector(state) {
  const ball = state.ball;
  const strike = ball.action;
  const isShot = strike && strike.kind === 'shot';
  let collector = null;
  let nearest = Infinity;
  for (const player of state.players) {
    if (strike && strike.player === player && strike.elapsed < 0.35) continue;
    const isKeeper = player.role === 'keeper';
    const isReceiver = strike && strike.receiver === player;
    const maxHeight = isKeeper ? 42 : isShot ? 12 : 19;
    if (ball.z > maxHeight) continue;
    let reach = 17;
    if (isKeeper) reach = isShot ? 29 : 26;
    else if (isReceiver) reach = 24;
    else if (isShot) reach = 13.5;
    const gap = distance(player, ball);
    if (gap <= reach && gap < nearest) {
      collector = player;
      nearest = gap;
    }
  }
  return collector;
}

// After a goal the ball rattles around inside the net and dies.
export function settleInNet(state, dt) {
  const ball = state.ball;
  const goal = state.goal;
  const goalLineX = goal.side === 1 ? FIELD.width : 0;
  const backX = goalLineX + goal.side * (FIELD.depth - 7);
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  if ((ball.x - backX) * goal.side > 0) {
    ball.x = backX;
    ball.vx *= -0.25;
  }
  const innerX = goalLineX + goal.side * 8;
  ball.x = clamp(ball.x, Math.min(innerX, backX), Math.max(innerX, backX));
  ball.y = clamp(ball.y, (FIELD.height - FIELD.mouth) / 2 + 5, (FIELD.height + FIELD.mouth) / 2 - 5);
  ball.vx *= Math.pow(0.017, dt);
  ball.vy *= Math.pow(0.005, dt);
  ball.z = Math.max(0, ball.z - dt * 24);
}

// One action's trail: a coloured ribbon that thickens toward the ball,
// plus — for shots — a pale dashed "laser" line and a bright core.
function drawTrace(ctx, state, strike) {
  if (!strike || strike.points.length === 0) return;
  const celebrating = strike.kind === 'shot' && state.phase === 'goal';
  const lifetime = celebrating ? 1.82 : strike.ended ? 0.95 : 2.35;
  const fade = clamp(1 - (state.time - (strike.ended ?? strike.started)) / lifetime, 0, 1);
  if (fade <= 0) return;
  const points = strike.points;
  const isShot = strike.kind === 'shot';
  const teamLight = SIDES[strike.player.team].light;
  ctx.save();
  ctx.lineCap = 'round';
  if (isShot) {
    ctx.globalAlpha = fade * 0.90;
    ctx.setLineDash([3, 7]);
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = '#ebf0cc';
    ctx.beginPath();
    points.forEach((p, index) => {
      const px = project(p.x, p.y);
      if (index === 0) ctx.moveTo(px.x, px.y);
      else ctx.lineTo(px.x, px.y);
    });
    ctx.stroke();
    ctx.setLineDash([]);
  }
  const baseWidth = isShot ? 6.5 : 5;
  for (let i = 1; i < points.length; i++) {
    const a = project(points[i - 1].x, points[i - 1].y, points[i - 1].z);
    const b = project(points[i].x, points[i].y, points[i].z);
    const along = i / points.length;
    ctx.globalAlpha = fade * (0.43 + along * 0.57);
    ctx.lineWidth = baseWidth * (0.35 + along * 0.65);
    ctx.strokeStyle = teamLight;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  if (points.length > 1) {
    ctx.globalAlpha = fade * 0.75;
    ctx.lineWidth = isShot ? 2.1 : 1.55;
    ctx.strokeStyle = '#fff7d8';
    ctx.beginPath();
    points.forEach((p, index) => {
      const px = project(p.x, p.y, p.z);
      if (index === 0) ctx.moveTo(px.x, px.y);
      else ctx.lineTo(px.x, px.y);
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

// Pentagon spot layout, as multiples of the ball radius where relevant.
function ballSpots(radius) {
  return [
    [0, 0, 2.9],
    [-radius * 0.73, -1.3, 1.7],
    [radius * 0.55, -radius * 0.52, 1.5],
    [1.2, radius * 0.73, 1.6],
  ];
}

export function drawBall(ctx, state) {
  const ball = state.ball;
  const groundPoint = project(ball.x, ball.y);
  const airPoint = project(ball.x, ball.y, ball.z);
  const radius = ball.owner ? 6.2 : 7.7;
  ctx.save();
  // A high ball gets a dashed drop line and a ringed shadow so its height
  // reads at a glance.
  if (ball.z > 13) {
    ctx.strokeStyle = '#fff4c2';
    ctx.lineWidth = 2.1;
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.moveTo(airPoint.x, airPoint.y);
    ctx.lineTo(groundPoint.x, groundPoint.y + 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  const shadowX = groundPoint.x + 4 + ball.z * 0.08;
  ctx.strokeStyle = '#e8f5c8aa';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(shadowX, groundPoint.y + 3, 10.5 + ball.z * 0.03, 5.3, -0.15, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#091c1fbb';
  ctx.beginPath();
  ctx.ellipse(shadowX, groundPoint.y + 3, 9.5 + ball.z * 0.03, 4.5, -0.15, 0, Math.PI * 2);
  ctx.fill();

  ctx.translate(airPoint.x, airPoint.y);
  // Halo ring, warmer while carried.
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
  // Pentagon spots, rotated by position so the ball appears to roll.
  ctx.fillStyle = '#192a2e';
  ctx.rotate((ball.x + ball.y * 0.55) * 0.05);
  for (const [spotX, spotY, size] of ballSpots(radius)) {
    drawPentagon(ctx, spotX, spotY, size);
  }
  ctx.restore();
}

function drawPentagon(ctx, cx, cy, size) {
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    const angle = i * Math.PI * 0.4 - Math.PI / 2;
    ctx.lineTo(cx + Math.cos(angle) * size, cy + Math.sin(angle) * size);
  }
  ctx.closePath();
  ctx.fill();
}
