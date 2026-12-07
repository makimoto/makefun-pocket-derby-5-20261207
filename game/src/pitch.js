// Pitch and goals: the floodlit night look. A trapezoid of striped turf
// with light washes and lamp haze, chalk markings drawn in pitch units,
// corner flags, and two netted goals whose mesh ripples when a goal goes
// in. Everything is drawn through project(), so this file works purely in
// pitch coordinates except where it says otherwise.
import { clamp, createRandom, FIELD, project, STAGE } from './config.js';

const CHALK = '#e5f2c5';
const FULL_TURN = Math.PI * 2;

// Stroke a polyline through pitch-space points ([x, y] or [x, y, z]).
function tracePath(ctx, points, close = false) {
  ctx.beginPath();
  points.forEach(([x, y, z], index) => {
    const p = project(x, y, z);
    if (index === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
  if (close) ctx.closePath();
}

function traceBox(ctx, x, y, width, height) {
  tracePath(ctx, [[x, y], [x + width, y], [x + width, y + height], [x, y + height]], true);
}

function traceArc(ctx, cx, cy, radius, startAngle, endAngle) {
  const points = [];
  for (let i = 0; i <= 64; i++) {
    const angle = startAngle + (endAngle - startAngle) * (i / 64);
    points.push([cx + radius * Math.cos(angle), cy + radius * Math.sin(angle)]);
  }
  tracePath(ctx, points);
}

function paintSpot(ctx, x, y, size) {
  const p = project(x, y);
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, size, size * 0.78, 0, 0, FULL_TURN);
  ctx.fill();
}

function paintTurf(ctx) {
  const { width, height } = FIELD;
  const turfShade = ctx.createLinearGradient(0, STAGE.farY, 0, STAGE.nearY);
  turfShade.addColorStop(0, '#245146');
  turfShade.addColorStop(0.44, '#2e7457');
  turfShade.addColorStop(1, '#215744');
  traceBox(ctx, -16, -8, width + 32, height + 18);
  ctx.fillStyle = turfShade;
  ctx.fill();
  ctx.save();
  ctx.clip();

  // Mowing stripes along the length of the pitch.
  const bandWidth = width / 12;
  for (let stripe = 0; stripe < 12; stripe++) {
    const overhang = stripe === 0 || stripe === 11 ? 16 : 0;
    traceBox(ctx, stripe * bandWidth - (stripe === 0 ? 16 : 0), -8, bandWidth + overhang, height + 18);
    ctx.fillStyle = stripe % 2 === 0 ? '#bbe39215' : '#0b291014';
    ctx.fill();
  }

  // Floodlight washes pooled on the grass (screen space).
  const pools = [
    [162, 255, 396, '#fff0a243'],
    [1119, 261, 422, '#8bf1d940'],
    [627, 485, 430, '#cffd9730'],
    [638, 753, 340, '#07282761'],
  ];
  for (const [px, py, radius, colour] of pools) {
    const glow = ctx.createRadialGradient(px, py, 0, px, py, radius);
    glow.addColorStop(0, colour);
    glow.addColorStop(1, colour.slice(0, -2) + '00');
    ctx.fillStyle = glow;
    ctx.fillRect(0, STAGE.farY - 10, STAGE.width, STAGE.nearY - STAGE.farY + 22);
  }

  // Haze cones falling from the two lamp positions.
  for (const sideSign of [1, -1]) {
    const colour = sideSign === 1 ? '#ffeabd25' : '#b4ffed25';
    const lampX = 500 - sideSign * 421;
    const haze = ctx.createLinearGradient(lampX, 218, lampX + sideSign * 364, 470);
    haze.addColorStop(0, colour);
    haze.addColorStop(1, '#d9ffdc00');
    ctx.fillStyle = haze;
    tracePath(ctx, [
      [lampX - 55, -10], [lampX + 55, -10],
      [lampX + sideSign * 390, 225], [lampX + sideSign * 287, 320],
    ], true);
    ctx.fill();
  }

  // Grass grain: thousands of seeded flecks, identical every frame.
  const grainRandom = createRandom(5021);
  for (let i = 0; i < 6600; i++) {
    const fleckX = 57 + grainRandom() * 1166;
    const fleckY = 217 + grainRandom() * 503;
    ctx.fillStyle = i % 2 === 0 ? '#dcf5b213' : '#041f2018';
    ctx.fillRect(fleckX, fleckY, 0.5 + grainRandom() * 2.6, 0.6 + grainRandom() * 1.0);
  }
  ctx.restore();
}

function paintCornerFlags(ctx) {
  const { width, height } = FIELD;
  for (const [cx, cy] of [[0, 0], [width, 0], [0, height], [width, height]]) {
    const foot = project(cx, cy);
    const top = project(cx, cy, 17);
    ctx.strokeStyle = '#172a22';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(foot.x, foot.y);
    ctx.lineTo(top.x, top.y);
    ctx.stroke();
    ctx.strokeStyle = '#d7dabc';
    ctx.lineWidth = 1.35;
    ctx.stroke();
    ctx.fillStyle = cy === 0 ? '#ffb558' : '#ffc674';
    ctx.beginPath();
    ctx.moveTo(top.x, top.y);
    ctx.lineTo(top.x + (cx ? -11 : 11), top.y + 3.4);
    ctx.lineTo(top.x, top.y + 7.0);
    ctx.closePath();
    ctx.fill();
  }
}

export function drawPitch(ctx) {
  const { width, height } = FIELD;
  ctx.save();
  // Apron around the playing surface.
  traceBox(ctx, -36, -11, width + 72, height + 34);
  ctx.fillStyle = '#0b252a';
  ctx.fill();
  ctx.strokeStyle = '#477570';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  paintTurf(ctx);

  ctx.strokeStyle = CHALK;
  ctx.fillStyle = CHALK;
  ctx.lineWidth = 2.45;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  traceBox(ctx, 0, 0, width, height);
  ctx.stroke();
  tracePath(ctx, [[width / 2, 0], [width / 2, height]]);
  ctx.stroke();
  traceArc(ctx, width / 2, height / 2, 62, 0, FULL_TURN);
  ctx.stroke();
  paintSpot(ctx, width / 2, height / 2, 4);

  // Boxes, penalty spots and arcs at both ends.
  for (const dir of [1, -1]) {
    const lineX = dir === 1 ? 0 : width;
    traceBox(ctx, lineX, 98, dir * 153, height - 196);
    ctx.stroke();
    traceBox(ctx, lineX, 155, dir * 55, height - 310);
    ctx.stroke();
    const spotX = lineX + dir * 101;
    paintSpot(ctx, spotX, height / 2, 3.2);
    const halfAngle = Math.acos(52 / 76);
    const facing = dir === 1 ? 0 : Math.PI;
    traceArc(ctx, spotX, height / 2, 76, facing - halfAngle, facing + halfAngle);
    ctx.stroke();
    const topStart = dir === 1 ? 0 : Math.PI * 0.5;
    const bottomStart = dir === 1 ? Math.PI * 1.5 : Math.PI;
    traceArc(ctx, lineX, 0, 15, topStart, topStart + Math.PI / 2);
    ctx.stroke();
    traceArc(ctx, lineX, height, 15, bottomStart, bottomStart + Math.PI / 2);
    ctx.stroke();
  }
  ctx.restore();
  paintCornerFlags(ctx);
}

// One goal frame with a meshed net. During the goal celebration the net
// ripples: each net vertex is displaced by a decaying sine wave.
function paintGoal(ctx, state, side) {
  const { width, height, mouth, depth, bar } = FIELD;
  const goalLineX = side === 1 ? width : 0;
  const mouthTop = (height - mouth) / 2;
  const mouthBottom = (height + mouth) / 2;
  const sinceGoal = state.goal && state.goal.side === side ? state.time - state.goal.time : 10;
  const ripple = state.phase === 'goal' ? clamp(1 - sinceGoal / 0.93, 0, 1) : 0;

  const netPoint = (along, across, up) => {
    const wave = ripple * along
      * Math.sin(across * 14 - sinceGoal * 30)
      * Math.sin(up * Math.PI * 0.83) * 8;
    return [
      goalLineX + side * (depth * along + wave),
      mouthTop + (mouthBottom - mouthTop) * across,
      up * bar - along * up * 13,
    ];
  };
  const netSurface = (corners, fill) => {
    tracePath(ctx, corners.map(([a, b, c]) => netPoint(a, b, c)), true);
    ctx.fillStyle = fill;
    ctx.fill();
  };

  ctx.save();
  netSurface([[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]], '#052b2f8a');
  netSurface([[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], ripple ? '#ffdb8b61' : '#b7e0d63b');
  netSurface([[1, 0, 0], [1, 0, 1], [1, 1, 1], [1, 1, 0]], ripple ? '#ffdb8b61' : '#b7e0d63b');
  netSurface([[0, 1, 0], [1, 1, 0], [1, 1, 1], [0, 1, 1]], '#a7d6ca3b');

  // Mesh: vertical runs, then horizontal levels.
  ctx.strokeStyle = ripple ? '#ffdea1dc' : '#c2e4d2a5';
  ctx.lineWidth = 1.14;
  for (let rung = 0; rung <= 10; rung++) {
    const across = rung / 10;
    const run = [[0, across, 1], [0.32, across, 1], [0.66, across, 1], [1, across, 1],
      [1, across, 0.67], [1, across, 0.34], [1, across, 0]];
    tracePath(ctx, run.map(([a, b, c]) => netPoint(a, b, c)));
    ctx.stroke();
  }
  for (let rung = 0; rung <= 4; rung++) {
    const level = rung / 4;
    const back = [[0, 0, level], [1, 0, level], [1, 0.2, level], [1, 0.4, level],
      [1, 0.6, level], [1, 0.8, level], [1, 1, level], [0, 1, level]];
    tracePath(ctx, back.map(([a, b, c]) => netPoint(a, b, c)));
    ctx.stroke();
    const sideRun = [[level, 0, 0], [level, 0, 1], [level, 1, 1], [level, 1, 0]];
    tracePath(ctx, sideRun.map(([a, b, c]) => netPoint(a, b, c)));
    ctx.stroke();
  }

  // Frame: dark under-stroke, pale post, bright edge.
  const frame = [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]];
  tracePath(ctx, frame.map(([a, b, c]) => netPoint(a, b, c)));
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#092b2d';
  ctx.lineWidth = 8.5;
  ctx.stroke();
  ctx.strokeStyle = '#f2efd2';
  ctx.lineWidth = 4.6;
  ctx.stroke();
  ctx.strokeStyle = '#ffffffba';
  ctx.lineWidth = 1.15;
  ctx.stroke();
  ctx.restore();
}

export function drawGoals(ctx, state) {
  paintGoal(ctx, state, -1);
  paintGoal(ctx, state, 1);
}
