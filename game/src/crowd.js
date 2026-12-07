import { clamp, createRandom, project, SIDES, STAGE } from './config.js';
import { goalTelop } from './match.js';

const FANS = makeFans();
const CONFETTI = makeConfetti();

function makeFans() {
  const random = createRandom(143);
  const fanColors = ['#2e5260', '#4a6c6e', '#58747d', '#5e6968', '#829082', '#a19d7f'];
  return Array.from({ length: 6 }, (_, row) => {
    const near = row > 3;
    const count = near ? 126 : 105;
    return Array.from({ length: count }, (_, i) => {
      const x = (near ? 9 : 53) + (i + random() * 0.65) * (near ? 10.05 : 11.19);
      const y = (near ? 729 + (row - 4) * 12 : 142 + row * 15) + random() * 4.8;
      const color = random() > 0.8 ? (x < 640 ? '#bd8c47' : '#579e94') : fanColors[Math.floor(random() * fanColors.length)];
      return { x, y, color, near, size: 1.45 + random() * 1.5, delay: random() * 0.43, head: random() < 0.4 ? '#aea890' : '#73908a' };
    });
  }).flat();
}

function makeConfetti() {
  const random = createRandom(910);
  return Array.from({ length: 158 }, (_, index) => ({
    x: random(), y: random(), drift: random() - 0.5,
    turn: random() * Math.PI, size: 2 + random() * 4.2,
    color: ['#ffd788', '#fbf0cd', '#ffaf5b', '#66e7db', '#ff8166'][index % 5],
  }));
}

function polygon(ctx, coordinates, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (const [x, y] of coordinates) ctx.lineTo(x, y);
  ctx.closePath();
  ctx.fill();
}

function fan(ctx, person, lift = 0, shirt = person.color) {
  const y = person.y - lift;
  ctx.fillStyle = shirt;
  ctx.beginPath();
  ctx.roundRect(person.x - person.size * 1.38, y, person.size * 2.76, person.size * 2.35, 1.8);
  ctx.fill();
  ctx.fillStyle = person.head;
  ctx.beginPath();
  ctx.ellipse(person.x, y - person.size * 0.86, person.size * 0.74, person.size * 0.83, 0, 0, Math.PI * 2);
  ctx.fill();
  if (lift > 1) {
    ctx.strokeStyle = shirt;
    ctx.lineWidth = 1.75;
    ctx.beginPath();
    ctx.moveTo(person.x - person.size * 2, y - person.size * 1.85);
    ctx.lineTo(person.x - 1, y + 2);
    ctx.lineTo(person.x + person.size * 2, y - person.size * 2.1);
    ctx.stroke();
  }
}

function floodlight(ctx, x, mirror) {
  const y = 147;
  const haze = ctx.createRadialGradient(x, y, 7, x, y, 128);
  haze.addColorStop(0, mirror > 0 ? '#ffc77562' : '#82f8f04f');
  haze.addColorStop(1, '#071d2f00');
  ctx.fillStyle = haze;
  ctx.fillRect(x - 128, 117, 256, 158);

  ctx.fillStyle = '#1e4147';
  ctx.fillRect(x - 5, y + 8, 10, 58);
  ctx.fillStyle = '#829995';
  ctx.fillRect(x - 2, y + 8, 3, 57);
  polygon(ctx, [[x - 36, y - 14], [x + 37, y - 14], [x + 30, y + 15], [x - 29, y + 15]], '#253e4c');
  ctx.fillStyle = '#495e61';
  ctx.fillRect(x - 30, y + 11, 60, 3);
  for (let row = 0; row < 2; row++) {
    for (let lamp = 0; lamp < 7; lamp++) {
      const lx = x - 27 + lamp * 9;
      const ly = y - 8 + row * 9;
      ctx.fillStyle = mirror > 0 ? '#ffe6a272' : '#a8fff681';
      ctx.fillRect(lx - 2, ly - 2, 9, 8);
      ctx.fillStyle = mirror > 0 ? '#fff5c8' : '#e1fff5';
      ctx.fillRect(lx, ly, 5, 4);
    }
  }
  const beam = ctx.createLinearGradient(x, y, x + mirror * 162, y + 161);
  beam.addColorStop(0, mirror > 0 ? '#ffdea533' : '#c5fff12f');
  beam.addColorStop(1, '#ceffae00');
  polygon(ctx, [[x - 27, y + 12], [x + 27, y + 12], [x + mirror * 270, 282], [x + mirror * 122, 300]], beam);
}

export function drawStadium(ctx) {
  const { width, height } = STAGE;
  const night = ctx.createLinearGradient(0, 0, 0, height);
  night.addColorStop(0, '#0c1724');
  night.addColorStop(0.42, '#10262e');
  night.addColorStop(1, '#091b25');
  ctx.fillStyle = night;
  ctx.fillRect(0, 0, width, height);

  polygon(ctx, [[24, 126], [1256, 126], [1280, 215], [0, 215]], '#17343f');
  polygon(ctx, [[31, 125], [1249, 125], [1258, 131], [22, 131]], '#5f7880');
  for (let row = 0; row < 4; row++) {
    const y = 137 + row * 15;
    polygon(ctx, [[39 - row * 7, y], [1241 + row * 7, y], [1280, y + 14], [0, y + 14]], row % 2 ? '#162d39' : '#203c48');
    ctx.fillStyle = '#66808a40';
    ctx.fillRect(0, y + 12, width, 1);
  }
  ctx.fillStyle = '#243943';
  ctx.fillRect(0, 722, width, 30);
  ctx.fillStyle = '#627a6b90';
  ctx.fillRect(0, 724, width, 2);
  ctx.fillRect(0, 738, width, 1);
  for (const person of FANS) fan(ctx, person);

  for (const x of [188, 371, 906, 1088]) {
    polygon(ctx, [[x + 10, 132], [x + 17, 132], [x - 4, 200], [x - 14, 200]], '#162a34');
    ctx.strokeStyle = '#43636b';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + 11, 132);
    ctx.lineTo(x - 11, 201);
    ctx.stroke();
  }
  ctx.fillStyle = '#111e2a';
  ctx.fillRect(0, 199, width, 20);
  for (const [x, color] of [[219, '#bc8d4c'], [1061, '#62b7a7']]) {
    ctx.fillStyle = '#25434a';
    ctx.fillRect(x - 151, 203, 302, 13);
    ctx.fillStyle = color;
    ctx.fillRect(x - 150, 203, 300, 2);
    for (let i = -128; i < 135; i += 40) {
      polygon(ctx, [[x + i, 207], [x + i + 14, 207], [x + i + 7, 213], [x + i - 7, 213]], color + '9b');
    }
  }
  ctx.fillStyle = '#17252a';
  ctx.fillRect(506, 200, 268, 22);
  ctx.fillStyle = '#bfccb7';
  ctx.font = '800 12px "DejaVu Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.letterSpacing = '0.23em';
  ctx.fillText('LANTERN PARK', width / 2, 214);
  ctx.letterSpacing = '0px';

  floodlight(ctx, 88, 1);
  floodlight(ctx, 1192, -1);

  ctx.strokeStyle = '#4b777469';
  ctx.lineWidth = 1;
  for (const sign of [-1, 1]) {
    const x = 640 + sign * 574;
    ctx.beginPath();
    ctx.moveTo(x - sign * 52, 220);
    ctx.lineTo(x, 667);
    ctx.lineTo(x + sign * 25, 717);
    ctx.stroke();
    for (let y = 252; y < 697; y += 35) {
      const sway = (y - 219) / 450 * 50;
      ctx.fillStyle = '#86a9947a';
      ctx.fillRect(x - sign * (50 - sway), y, 2, 5);
    }
  }
}

export function drawCrowdWave(ctx, state) {
  if (state.phase !== 'goal') return;
  const age = state.time - state.goal.time;
  const team = SIDES[state.goal.team];
  ctx.save();
  for (const person of FANS) {
    const stretch = (state.goal.side > 0 ? 1280 - person.x : person.x) / 1280;
    const pulse = Math.max(0, Math.sin((age * 1.73 - stretch * 0.72 - person.delay * 0.34) * Math.PI * 1.85));
    if (pulse < 0.22) continue;
    const fade = clamp(1.25 - age * 0.44, 0, 1);
    ctx.globalAlpha = pulse * fade;
    fan(ctx, person, pulse * (person.near ? 8 : 11), team.light);
  }
  ctx.restore();
}

export function drawGoalCelebration(ctx, state) {
  if (state.phase !== 'goal') return;
  const age = state.time - state.goal.time;
  const side = SIDES[state.goal.team];
  const net = project(state.goal.x, state.goal.y);
  ctx.save();
  ctx.globalAlpha = clamp(1.5 - age * 0.42, 0, 1);
  for (const particle of CONFETTI) {
    const local = particle.y > 0.64;
    const x = local
      ? net.x - state.goal.side * particle.x * 216 + particle.drift * (25 + age * 98)
      : 55 + particle.x * 1170 + particle.drift * age * 77;
    const y = local
      ? net.y - 45 - particle.y * 160 + age * 150 * particle.x
      : 116 + particle.y * 285 + age * 68 * (0.2 + particle.x);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(particle.turn + age * (1 + particle.x * 5));
    ctx.fillStyle = particle.color;
    if (particle.x > 0.64) {
      ctx.beginPath();
      ctx.arc(0, 0, particle.size * 0.41, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillRect(-particle.size / 2, 0, particle.size, particle.size * 0.52);
    }
    ctx.restore();
  }
  ctx.globalAlpha = 1;

  polygon(ctx, [[376, 144], [907, 144], [884, 198], [353, 198]], '#071d29');
  polygon(ctx, [[376, 144], [524, 144], [501, 198], [353, 198]], side.light);
  ctx.fillStyle = '#fff4c9';
  ctx.fillRect(527, 144, 374, 2);
  ctx.fillStyle = '#151e23';
  ctx.font = 'italic 900 37px "DejaVu Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('GOAL!', 438, 173);
  ctx.font = '800 25px "DejaVu Sans", sans-serif';
  ctx.fillStyle = '#fff4d3';
  ctx.fillText(goalTelop(state.goal), 704, 173);
  ctx.restore();
}
