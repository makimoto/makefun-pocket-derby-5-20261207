// Stadium dressing: night sky, roof and stands full of seeded fans, two
// floodlight pylons, hoardings — and, when a goal goes in, the crowd wave
// and confetti celebration with the big GOAL! banner. Fans and confetti
// are generated once from fixed seeds so every frame is stable.
import { clamp, createRandom, project, SIDES, STAGE } from './config.js';
import { goalTelop } from './match.js';

const FAN_BASE_COLOURS = ['#2e5260', '#4a6c6e', '#58747d', '#5e6968', '#829082', '#a19d7f'];
const CONFETTI_COLOURS = ['#ffd788', '#fbf0cd', '#ffaf5b', '#66e7db', '#ff8166'];

function buildFans() {
  const fanRandom = createRandom(143);
  const fans = [];
  for (let row = 0; row < 6; row++) {
    const nearStand = row > 3;
    const count = nearStand ? 126 : 105;
    for (let i = 0; i < count; i++) {
      const x = (nearStand ? 9 : 53) + (i + fanRandom() * 0.65) * (nearStand ? 10.05 : 11.19);
      const y = (nearStand ? 729 + (row - 4) * 12 : 142 + row * 15) + fanRandom() * 4.8;
      const teamTinted = fanRandom() > 0.8;
      fans.push({
        x, y,
        color: teamTinted
          ? (x < 640 ? '#bd8c47' : '#579e94')
          : FAN_BASE_COLOURS[Math.floor(fanRandom() * FAN_BASE_COLOURS.length)],
        near: nearStand,
        size: 1.45 + fanRandom() * 1.5,
        delay: fanRandom() * 0.43,
        head: fanRandom() < 0.4 ? '#aea890' : '#73908a',
      });
    }
  }
  return fans;
}

function buildConfetti() {
  const confettiRandom = createRandom(910);
  const pieces = [];
  for (let i = 0; i < 158; i++) {
    pieces.push({
      x: confettiRandom(), y: confettiRandom(),
      drift: confettiRandom() - 0.5,
      turn: confettiRandom() * Math.PI,
      size: 2 + confettiRandom() * 4.2,
      color: CONFETTI_COLOURS[i % CONFETTI_COLOURS.length],
    });
  }
  return pieces;
}

const FANS = buildFans();
const CONFETTI = buildConfetti();

function fillPolygon(ctx, points, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  for (const [x, y] of points) ctx.lineTo(x, y);
  ctx.closePath();
  ctx.fill();
}

// One spectator: rounded shoulders and a head; with lift > 1 the arms go
// up (used by the celebration wave, in the scoring team's colour).
function drawFan(ctx, person, lift = 0, shirt = person.color) {
  const topY = person.y - lift;
  ctx.fillStyle = shirt;
  ctx.beginPath();
  ctx.roundRect(person.x - person.size * 1.38, topY, person.size * 2.76, person.size * 2.35, 1.8);
  ctx.fill();
  ctx.fillStyle = person.head;
  ctx.beginPath();
  ctx.ellipse(person.x, topY - person.size * 0.86, person.size * 0.74, person.size * 0.83, 0, 0, Math.PI * 2);
  ctx.fill();
  if (lift > 1) {
    ctx.strokeStyle = shirt;
    ctx.lineWidth = 1.75;
    ctx.beginPath();
    ctx.moveTo(person.x - person.size * 2, topY - person.size * 1.85);
    ctx.lineTo(person.x - 1, topY + 2);
    ctx.lineTo(person.x + person.size * 2, topY - person.size * 2.1);
    ctx.stroke();
  }
}

function drawFloodlight(ctx, x, mirror) {
  const headY = 147;
  const warm = mirror > 0;
  const halo = ctx.createRadialGradient(x, headY, 7, x, headY, 128);
  halo.addColorStop(0, warm ? '#ffc77562' : '#82f8f04f');
  halo.addColorStop(1, '#071d2f00');
  ctx.fillStyle = halo;
  ctx.fillRect(x - 128, 117, 256, 158);

  ctx.fillStyle = '#1e4147';
  ctx.fillRect(x - 5, headY + 8, 10, 58);
  ctx.fillStyle = '#829995';
  ctx.fillRect(x - 2, headY + 8, 3, 57);
  fillPolygon(ctx, [[x - 36, headY - 14], [x + 37, headY - 14], [x + 30, headY + 15], [x - 29, headY + 15]], '#253e4c');
  ctx.fillStyle = '#495e61';
  ctx.fillRect(x - 30, headY + 11, 60, 3);
  for (let row = 0; row < 2; row++) {
    for (let lamp = 0; lamp < 7; lamp++) {
      const lampX = x - 27 + lamp * 9;
      const lampY = headY - 8 + row * 9;
      ctx.fillStyle = warm ? '#ffe6a272' : '#a8fff681';
      ctx.fillRect(lampX - 2, lampY - 2, 9, 8);
      ctx.fillStyle = warm ? '#fff5c8' : '#e1fff5';
      ctx.fillRect(lampX, lampY, 5, 4);
    }
  }
  const beam = ctx.createLinearGradient(x, headY, x + mirror * 162, headY + 161);
  beam.addColorStop(0, warm ? '#ffdea533' : '#c5fff12f');
  beam.addColorStop(1, '#ceffae00');
  fillPolygon(ctx, [[x - 27, headY + 12], [x + 27, headY + 12], [x + mirror * 270, 282], [x + mirror * 122, 300]], beam);
}

export function drawStadium(ctx) {
  const { width, height } = STAGE;
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, '#0c1724');
  sky.addColorStop(0.42, '#10262e');
  sky.addColorStop(1, '#091b25');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);

  // Roof line and the banded stand wall behind the far touchline.
  fillPolygon(ctx, [[24, 126], [1256, 126], [1280, 215], [0, 215]], '#17343f');
  fillPolygon(ctx, [[31, 125], [1249, 125], [1258, 131], [22, 131]], '#5f7880');
  for (let row = 0; row < 4; row++) {
    const y = 137 + row * 15;
    fillPolygon(ctx, [[39 - row * 7, y], [1241 + row * 7, y], [1280, y + 14], [0, y + 14]], row % 2 ? '#162d39' : '#203c48');
    ctx.fillStyle = '#66808a40';
    ctx.fillRect(0, y + 12, width, 1);
  }
  // Near-stand parapet.
  ctx.fillStyle = '#243943';
  ctx.fillRect(0, 722, width, 30);
  ctx.fillStyle = '#627a6b90';
  ctx.fillRect(0, 724, width, 2);
  ctx.fillRect(0, 738, width, 1);

  for (const person of FANS) drawFan(ctx, person);

  // Vomitory shadows cutting the far stand.
  for (const x of [188, 371, 906, 1088]) {
    fillPolygon(ctx, [[x + 10, 132], [x + 17, 132], [x - 4, 200], [x - 14, 200]], '#162a34');
    ctx.strokeStyle = '#43636b';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + 11, 132);
    ctx.lineTo(x - 11, 201);
    ctx.stroke();
  }

  // Hoardings: two team-coloured boards and the ground name between them.
  ctx.fillStyle = '#111e2a';
  ctx.fillRect(0, 199, width, 20);
  for (const [boardX, colour] of [[219, '#bc8d4c'], [1061, '#62b7a7']]) {
    ctx.fillStyle = '#25434a';
    ctx.fillRect(boardX - 151, 203, 302, 13);
    ctx.fillStyle = colour;
    ctx.fillRect(boardX - 150, 203, 300, 2);
    for (let i = -128; i < 135; i += 40) {
      fillPolygon(ctx, [[boardX + i, 207], [boardX + i + 14, 207], [boardX + i + 7, 213], [boardX + i - 7, 213]], colour + '9b');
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

  drawFloodlight(ctx, 88, 1);
  drawFloodlight(ctx, 1192, -1);

  // Rain-gutter seams running down both sides of the view.
  ctx.strokeStyle = '#4b777469';
  ctx.lineWidth = 1;
  for (const sign of [-1, 1]) {
    const seamX = 640 + sign * 574;
    ctx.beginPath();
    ctx.moveTo(seamX - sign * 52, 220);
    ctx.lineTo(seamX, 667);
    ctx.lineTo(seamX + sign * 25, 717);
    ctx.stroke();
    for (let y = 252; y < 697; y += 35) {
      const sway = (y - 219) / 450 * 50;
      ctx.fillStyle = '#86a9947a';
      ctx.fillRect(seamX - sign * (50 - sway), y, 2, 5);
    }
  }
}

// During a goal the whole ground bounces in the scoring team's colour,
// the wave travelling away from the goal that was scored in.
export function drawCrowdWave(ctx, state) {
  if (state.phase !== 'goal') return;
  const sinceGoal = state.time - state.goal.time;
  const scoringSide = SIDES[state.goal.team];
  ctx.save();
  for (const fan of FANS) {
    const fromGoal = (state.goal.side > 0 ? 1280 - fan.x : fan.x) / 1280;
    const pulse = Math.max(0, Math.sin((sinceGoal * 1.73 - fromGoal * 0.72 - fan.delay * 0.34) * Math.PI * 1.85));
    if (pulse < 0.22) continue;
    ctx.globalAlpha = pulse * clamp(1.25 - sinceGoal * 0.44, 0, 1);
    drawFan(ctx, fan, pulse * (fan.near ? 8 : 11), scoringSide.light);
  }
  ctx.restore();
}

// Confetti bursts near the net and drifts over the stands, under a banner
// that names the scorer (goalTelop) next to the big GOAL!.
export function drawGoalCelebration(ctx, state) {
  if (state.phase !== 'goal') return;
  const sinceGoal = state.time - state.goal.time;
  const scoringSide = SIDES[state.goal.team];
  const netPoint = project(state.goal.x, state.goal.y);
  ctx.save();
  ctx.globalAlpha = clamp(1.5 - sinceGoal * 0.42, 0, 1);
  for (const piece of CONFETTI) {
    const nearNet = piece.y > 0.64;
    const px = nearNet
      ? netPoint.x - state.goal.side * piece.x * 216 + piece.drift * (25 + sinceGoal * 98)
      : 55 + piece.x * 1170 + piece.drift * sinceGoal * 77;
    const py = nearNet
      ? netPoint.y - 45 - piece.y * 160 + sinceGoal * 150 * piece.x
      : 116 + piece.y * 285 + sinceGoal * 68 * (0.2 + piece.x);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(piece.turn + sinceGoal * (1 + piece.x * 5));
    ctx.fillStyle = piece.color;
    if (piece.x > 0.64) {
      ctx.beginPath();
      ctx.arc(0, 0, piece.size * 0.41, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillRect(-piece.size / 2, 0, piece.size, piece.size * 0.52);
    }
    ctx.restore();
  }
  ctx.globalAlpha = 1;

  fillPolygon(ctx, [[376, 144], [907, 144], [884, 198], [353, 198]], '#071d29');
  fillPolygon(ctx, [[376, 144], [524, 144], [501, 198], [353, 198]], scoringSide.light);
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
