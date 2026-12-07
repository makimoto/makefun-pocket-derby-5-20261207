import { clamp, createRandom, FIELD, project, STAGE } from './config.js';

const CHALK = '#e5f2c5';
const TAU = Math.PI * 2;

function path(ctx, points, close = false) {
  ctx.beginPath();
  for (const [index, [x, y, z]] of points.entries()) {
    const point = project(x, y, z);
    if (index === 0) ctx.moveTo(point.x, point.y);
    else ctx.lineTo(point.x, point.y);
  }
  if (close) ctx.closePath();
}

function box(ctx, x, y, width, height) {
  path(ctx, [[x, y], [x + width, y], [x + width, y + height], [x, y + height]], true);
}

function arc(ctx, x, y, radius, start, end) {
  const angles = Array.from({ length: 65 }, (_, index) => start + (end - start) * index / 64);
  path(ctx, angles.map(angle => [x + radius * Math.cos(angle), y + radius * Math.sin(angle)]));
}

function spot(ctx, x, y, size) {
  const p = project(x, y);
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, size, size * 0.78, 0, 0, TAU);
  ctx.fill();
}

function drawTurf(ctx) {
  const { width, height } = FIELD;
  const light = ctx.createLinearGradient(0, STAGE.farY, 0, STAGE.nearY);
  light.addColorStop(0, '#245146');
  light.addColorStop(0.44, '#2e7457');
  light.addColorStop(1, '#215744');
  box(ctx, -16, -8, width + 32, height + 18);
  ctx.fillStyle = light;
  ctx.fill();
  ctx.save();
  ctx.clip();

  for (let stripe = 0; stripe < 12; stripe++) {
    const band = width / 12;
    box(ctx, stripe * band - (stripe === 0 ? 16 : 0), -8, band + (stripe === 0 || stripe === 11 ? 16 : 0), height + 18);
    ctx.fillStyle = stripe % 2 === 0 ? '#bbe39215' : '#0b291014';
    ctx.fill();
  }

  const washes = [
    [162, 255, 396, '#fff0a243'],
    [1119, 261, 422, '#8bf1d940'],
    [627, 485, 430, '#cffd9730'],
    [638, 753, 340, '#07282761'],
  ];
  for (const [x, y, radius, color] of washes) {
    const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
    glow.addColorStop(0, color);
    glow.addColorStop(1, color.slice(0, -2) + '00');
    ctx.fillStyle = glow;
    ctx.fillRect(0, STAGE.farY - 10, STAGE.width, STAGE.nearY - STAGE.farY + 22);
  }

  for (const [side, color] of [[1, '#ffeabd25'], [-1, '#b4ffed25']]) {
    const lamp = 500 - side * 421;
    const haze = ctx.createLinearGradient(lamp, 218, lamp + side * 364, 470);
    haze.addColorStop(0, color);
    haze.addColorStop(1, '#d9ffdc00');
    ctx.fillStyle = haze;
    path(ctx, [[lamp - 55, -10], [lamp + 55, -10], [lamp + side * 390, 225], [lamp + side * 287, 320]], true);
    ctx.fill();
  }

  const random = createRandom(5021);
  for (let i = 0; i < 6600; i++) {
    const x = 57 + random() * 1166;
    const y = 217 + random() * 503;
    ctx.fillStyle = i % 2 === 0 ? '#dcf5b213' : '#041f2018';
    ctx.fillRect(x, y, 0.5 + random() * 2.6, 0.6 + random() * 1.0);
  }
  ctx.restore();
}

export function drawPitch(ctx) {
  const { width, height } = FIELD;
  ctx.save();
  box(ctx, -36, -11, width + 72, height + 34);
  ctx.fillStyle = '#0b252a';
  ctx.fill();
  ctx.strokeStyle = '#477570';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  drawTurf(ctx);

  ctx.strokeStyle = CHALK;
  ctx.fillStyle = CHALK;
  ctx.lineWidth = 2.45;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  box(ctx, 0, 0, width, height);
  ctx.stroke();
  path(ctx, [[width / 2, 0], [width / 2, height]]);
  ctx.stroke();
  arc(ctx, width / 2, height / 2, 62, 0, TAU);
  ctx.stroke();
  spot(ctx, width / 2, height / 2, 4);

  for (const direction of [1, -1]) {
    const line = direction === 1 ? 0 : width;
    box(ctx, line, 98, direction * 153, height - 196);
    ctx.stroke();
    box(ctx, line, 155, direction * 55, height - 310);
    ctx.stroke();
    const penalty = line + direction * 101;
    spot(ctx, penalty, height / 2, 3.2);
    const angle = Math.acos(52 / 76);
    const middle = direction === 1 ? 0 : Math.PI;
    arc(ctx, penalty, height / 2, 76, middle - angle, middle + angle);
    ctx.stroke();

    const top = direction === 1 ? 0 : Math.PI * 0.5;
    const bottom = direction === 1 ? Math.PI * 1.5 : Math.PI;
    arc(ctx, line, 0, 15, top, top + Math.PI / 2);
    ctx.stroke();
    arc(ctx, line, height, 15, bottom, bottom + Math.PI / 2);
    ctx.stroke();
  }
  ctx.restore();

  for (const [x, y] of [[0, 0], [width, 0], [0, height], [width, height]]) {
    const foot = project(x, y);
    const top = project(x, y, 17);
    ctx.strokeStyle = '#172a22';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(foot.x, foot.y);
    ctx.lineTo(top.x, top.y);
    ctx.stroke();
    ctx.strokeStyle = '#d7dabc';
    ctx.lineWidth = 1.35;
    ctx.stroke();
    ctx.fillStyle = y === 0 ? '#ffb558' : '#ffc674';
    ctx.beginPath();
    ctx.moveTo(top.x, top.y);
    ctx.lineTo(top.x + (x ? -11 : 11), top.y + 3.4);
    ctx.lineTo(top.x, top.y + 7.0);
    ctx.closePath();
    ctx.fill();
  }
}

function drawGoal(ctx, state, side) {
  const { width, height, mouth, depth, bar } = FIELD;
  const x = side === 1 ? width : 0;
  const start = (height - mouth) / 2;
  const end = (height + mouth) / 2;
  const age = state.goal?.side === side ? state.time - state.goal.time : 10;
  const ripple = state.phase === 'goal' ? clamp(1 - age / 0.93, 0, 1) : 0;
  const point = (length, breadth, height) => {
    const netMotion = ripple * length * Math.sin(breadth * 14 - age * 30) * Math.sin(height * Math.PI * 0.83) * 8;
    return [x + side * (depth * length + netMotion), start + (end - start) * breadth, height * bar - length * height * 13];
  };
  const surface = corners => { path(ctx, corners.map(args => point(...args)), true); ctx.fill(); };

  ctx.save();
  ctx.fillStyle = '#052b2f8a';
  surface([[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]]);
  ctx.fillStyle = ripple ? '#ffdb8b61' : '#b7e0d63b';
  surface([[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]]);
  surface([[1, 0, 0], [1, 0, 1], [1, 1, 1], [1, 1, 0]]);
  ctx.fillStyle = '#a7d6ca3b';
  surface([[0, 1, 0], [1, 1, 0], [1, 1, 1], [0, 1, 1]]);

  ctx.strokeStyle = ripple ? '#ffdea1dc' : '#c2e4d2a5';
  ctx.lineWidth = 1.14;
  for (let rung = 0; rung <= 10; rung++) {
    const cross = rung / 10;
    path(ctx, [[0, cross, 1], [0.32, cross, 1], [0.66, cross, 1], [1, cross, 1], [1, cross, 0.67], [1, cross, 0.34], [1, cross, 0]].map(args => point(...args)));
    ctx.stroke();
  }
  for (let rung = 0; rung <= 4; rung++) {
    const level = rung / 4;
    path(ctx, [[0, 0, level], [1, 0, level], [1, 0.2, level], [1, 0.4, level],
      [1, 0.6, level], [1, 0.8, level], [1, 1, level], [0, 1, level]].map(args => point(...args)));
    ctx.stroke();
    path(ctx, [[level, 0, 0], [level, 0, 1], [level, 1, 1], [level, 1, 0]].map(args => point(...args)));
    ctx.stroke();
  }

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  path(ctx, [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]].map(args => point(...args)));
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
  drawGoal(ctx, state, -1);
  drawGoal(ctx, state, 1);
}
