import { drawBall, drawBallTrails } from './ball.js';
import { distance, MATCH_TICKS, SIDES, STAGE } from './config.js';
import { drawCrowdWave, drawGoalCelebration, drawStadium } from './crowd.js';
import { goalTelop, matchClock } from './match.js';
import { drawRun } from './passing.js';
import { drawGoals, drawPitch } from './pitch.js';
import { attackDirection, drawPlayer } from './players.js';
import { drawPressure } from './pressing.js';
import { drawPower } from './shooting.js';
import { TIRED_STAMINA } from './stamina.js';

const IVORY = '#f8f4da';
const MUTED = '#adc2bf';
const LINE = '#34565b';
const SANS = '"DejaVu Sans", sans-serif';
const MONO = '"DejaVu Sans Mono", monospace';

function type(ctx, value, x, y, size, color = IVORY, options = {}) {
  ctx.textAlign = options.align ?? 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `${options.italic ? 'italic ' : ''}${options.weight ?? 700} ${size}px ${options.mono ? MONO : SANS}`;
  ctx.letterSpacing = options.track ?? '0px';
  ctx.fillStyle = color;
  ctx.fillText(value, x, y);
  ctx.letterSpacing = '0px';
}

function panel(ctx, x, y, width, height, fill, border, radius = 6) {
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, radius);
  ctx.fillStyle = fill;
  ctx.fill();
  if (border) {
    ctx.strokeStyle = border;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

function polygon(ctx, points, fill) {
  ctx.beginPath();
  for (const [x, y] of points) ctx.lineTo(x, y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function drawBrand(ctx) {
  polygon(ctx, [[47, 26], [96, 26], [89, 75], [45, 88], [36, 77]], '#e8ad55');
  polygon(ctx, [[49, 31], [90, 31], [84, 71], [48, 81], [42, 75]], '#142a30');
  polygon(ctx, [[55, 35], [86, 35], [81, 68], [48, 77], [47, 71]], '#233f41');
  type(ctx, '5', 66, 56, 35, '#ffe4a9', { align: 'center', weight: 900, italic: true });
  type(ctx, 'POCKET', 109, 43, 24, IVORY, { weight: 900, track: '0.065em' });
  type(ctx, 'DERBY 5', 109, 72, 29, IVORY, { weight: 900, track: '0.015em' });
}

function drawScoreboard(ctx, state) {
  const tone = ctx.createLinearGradient(0, 0, 0, 119);
  tone.addColorStop(0, '#101c2a');
  tone.addColorStop(1, '#0d212b');
  ctx.fillStyle = tone;
  ctx.fillRect(0, 0, STAGE.width, 116);
  ctx.fillStyle = '#65827b';
  ctx.fillRect(0, 114, STAGE.width, 2);
  drawBrand(ctx);

  panel(ctx, 310, 20, 660, 78, '#0a1924', '#556f72', 5);
  polygon(ctx, [[311, 21], [521, 21], [501, 97], [311, 97]], '#573d2b');
  polygon(ctx, [[758, 21], [969, 21], [969, 97], [778, 97]], '#153f43');
  polygon(ctx, [[311, 21], [521, 21], [519, 26], [311, 26]], SIDES[0].light);
  polygon(ctx, [[758, 21], [969, 21], [969, 26], [759, 26]], SIDES[1].light);
  polygon(ctx, [[496, 26], [512, 26], [492, 97], [476, 97]], '#bd854a2d');
  polygon(ctx, [[768, 26], [784, 26], [804, 97], [788, 97]], '#58dbc223');

  for (const team of [0, 1]) {
    const side = SIDES[team];
    const x = team === 0 ? 402 : 878;
    const direction = attackDirection(state, team);
    const sparkle = team === 0 ? 346 : 934;
    const showPossession = state.phase !== 'title' && state.phase !== 'fulltime' && state.ball.owner?.team === team;
    type(ctx, side.label, x, 61, 32, side.light, { align: 'center', weight: 900, track: '0.045em' });
    if (showPossession) {
      polygon(ctx, [[sparkle - direction * 5, 57], [sparkle + direction * 6, 62], [sparkle - direction * 5, 67]], side.light);
    }
  }
  type(ctx, state.score[0], 566, 62, 54, IVORY, { align: 'center', weight: 900, mono: true });
  type(ctx, state.score[1], 714, 62, 54, IVORY, { align: 'center', weight: 900, mono: true });
  ctx.fillStyle = '#7f9b96';
  ctx.fillRect(629, 59, 22, 3);

  panel(ctx, 993, 20, 251, 78, '#101f2d', '#405962');
  type(ctx, matchClock(state), 1118, 51, 37, IVORY, { align: 'center', mono: true, weight: 900 });
  const half = state.phase === 'fulltime' ? 'FULL TIME' : state.half === 1 ? '1st HALF' : '2nd HALF';
  type(ctx, half, 1118, 80, 16, '#bcd4cc', { align: 'center', weight: 800, track: '0.11em' });
  const progress = state.playTicks / MATCH_TICKS;
  ctx.fillStyle = '#344c52';
  ctx.fillRect(1005, 93, 227, 2);
  ctx.fillStyle = '#e3c477';
  ctx.fillRect(1005, 93, 227 * progress, 2);
}

function drawTelop(ctx, state) {
  if (['title', 'fulltime', 'halftime', 'goal'].includes(state.phase)) return;
  const latest = state.scorers.at(-1);
  const press = state.press;
  const escaping = state.ball.action?.kind === 'pass' && state.lastPass.player.team === 0 &&
    press?.owner === state.lastPass.player && press.players.length === 2 &&
    press.players.every(player => distance(press, player) < 109) && state.time - press.time < 0.55;
  const alert = state.alert && state.time - state.alert.time < 4.2;
  const message = alert ? state.alert.text : latest ? goalTelop(latest) : 'MATCH IN PLAY';
  const tag = escaping ? 'PRESSURE ×2' : alert ? 'MATCH FEED' : latest ? 'LAST GOAL' : 'LIVE';
  panel(ctx, 390, 118, 500, 32, '#0a2029', '#58726d', 4);
  ctx.fillStyle = escaping ? '#ff947c' : '#c0d6b4';
  ctx.fillRect(404, 130, 6, 7);
  type(ctx, tag, 418, 134, 11, escaping ? '#ff947c' : '#bfd3be', { weight: 900, track: '0.085em' });
  ctx.fillStyle = LINE;
  ctx.fillRect(528, 124, 1, 18);
  type(ctx, message, 541, 134, 15, IVORY, { weight: 800 });
}

function key(ctx, x, y, value) {
  ctx.font = `700 13px ${MONO}`;
  const width = Math.ceil(ctx.measureText(value).width) + 16;
  panel(ctx, x, y - 12, width, 24, '#202f37', '#577177', 4);
  type(ctx, value, x + width / 2, y, 13, IVORY, { mono: true, align: 'center' });
  return x + width;
}

function controls(ctx, y) {
  const entries = [
    [505, 'WASD / ↑↓←→', 'MOVE'],
    [728, 'Z / J', 'PASS'],
    [874, 'X / K', 'SHOOT / HOLD'],
    [1088, 'SHIFT', 'SPRINT'],
  ];
  for (const [x, label, action] of entries) {
    const end = key(ctx, x, y, label);
    type(ctx, action, end + 9, y + 0.5, 12, MUTED, { weight: 800, track: '0.065em' });
  }
}

function drawTouchline(ctx, state) {
  ctx.fillStyle = '#0e202a';
  ctx.fillRect(0, 751, 1280, 49);
  ctx.fillStyle = '#607a73';
  ctx.fillRect(0, 751, 1280, 1);
  if (state.phase === 'fulltime') {
    panel(ctx, 505, 760, 270, 31, '#23353c', '#667e7a', 5);
    type(ctx, 'Press Enter — rematch', 640, 776, 18, IVORY, { align: 'center', weight: 800 });
    return;
  }
  const actor = state.selected;
  panel(ctx, 38, 762, 34, 28, SIDES[0].light, null, 4);
  type(ctx, actor.number, 55, 777, 18, SIDES[0].ink, { align: 'center', weight: 900, mono: true });
  type(ctx, actor.name, 84, 776, 18, IVORY, { weight: 900, track: '0.04em' });
  type(ctx, `STAMINA ${Math.round(actor.stamina * 100)}%`, 173, 776, 12, actor.stamina < TIRED_STAMINA ? '#ff917c' : MUTED, { track: '0.06em' });
  const direction = attackDirection(state, 0);
  type(ctx, direction > 0 ? 'ATTACK →' : '← ATTACK', 335, 776, 14, SIDES[0].light, { weight: 900, track: '0.06em' });
  controls(ctx, 776);
}

function drawTitle(ctx) {
  ctx.fillStyle = '#091b2880';
  ctx.fillRect(0, 228, 1280, 478);
  panel(ctx, 419, 337, 442, 261, '#0f232ef4', '#779b98');
  ctx.fillStyle = '#f1ce83';
  ctx.fillRect(419, 337, 221, 4);
  ctx.fillStyle = '#7de5d6';
  ctx.fillRect(640, 337, 221, 4);
  type(ctx, 'LANTERN PARK', 640, 371, 14, '#b0cdca', { align: 'center', track: '0.19em' });
  type(ctx, 'POCKET', 640, 417, 51, IVORY, { align: 'center', italic: true, weight: 900 });
  type(ctx, 'DERBY 5', 640, 466, 63, '#ffcf7c', { align: 'center', italic: true, weight: 900 });
  type(ctx, 'A three-minute night derby', 640, 511, 18, MUTED, { align: 'center' });
  panel(ctx, 545, 542, 190, 36, '#ffcf7c', null, 4);
  type(ctx, 'Press Enter — kickoff', 640, 561, 15, '#152732', { align: 'center', weight: 900 });
}

function drawHalfTime(ctx) {
  panel(ctx, 460, 128, 360, 72, '#0b242e', '#79a097');
  type(ctx, 'HALF TIME', 640, 152, 31, IVORY, { align: 'center', weight: 900, italic: true });
  type(ctx, 'Teams switch ends', 640, 181, 16, MUTED, { align: 'center' });
}

function drawFullTime(ctx, state) {
  const [home, away] = state.score;
  const winner = home === away ? 'DRAW' : home > away ? 'YOU WIN' : 'CPU WINS';
  const tint = home === away ? IVORY : SIDES[home > away ? 0 : 1].light;
  const mostGoals = Math.max(home, away);
  const rows = Math.max(2, mostGoals > 3 ? Math.ceil(mostGoals / 2) : mostGoals);
  const listAt = 216;
  const extra = Math.max(0, rows - 2) * 16;
  panel(ctx, listAt, 123, 848, 92 + extra, '#0b2330', '#68908d');
  ctx.fillStyle = tint;
  ctx.fillRect(listAt, 123, 266, 3);
  type(ctx, 'FULL TIME', 240, 155, 38, IVORY, { weight: 900, italic: true });
  type(ctx, winner, 240, 190, 24, tint, { weight: 900, track: '0.065em' });
  ctx.fillStyle = LINE;
  ctx.fillRect(482, 135, 1, 66 + extra);
  ctx.fillRect(772, 135, 1, 66 + extra);
  for (const team of [0, 1]) {
    const side = SIDES[team];
    const goals = state.scorers.filter(goal => goal.team === team);
    const x = team === 0 ? 502 : 792;
    type(ctx, `${side.label} SCORERS`, x, 145, 14, side.light, { weight: 900, track: '0.09em' });
    if (!goals.length) type(ctx, 'No goals', x, 174, 17, MUTED);
    const columns = goals.length > 3 ? 2 : 1;
    const lines = Math.ceil(goals.length / columns);
    goals.forEach((goal, i) => {
      const value = `${goal.minute}' No.${goal.number} ${goal.name}${goal.own ? ' (OG)' : ''}`;
      type(ctx, value, x + Math.floor(i / lines) * 132, 166 + (i % lines) * (columns === 2 ? 16 : 20),
        columns === 2 ? 12 : 19, IVORY);
    });
  }
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const stadium = document.createElement('canvas');
  stadium.width = STAGE.width;
  stadium.height = STAGE.height;
  const backdrop = stadium.getContext('2d', { alpha: false });
  drawStadium(backdrop);
  drawPitch(backdrop);

  return {
    draw(state) {
      const density = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.max(1, Math.round(canvas.clientWidth * density));
      const height = Math.max(1, Math.round(canvas.clientHeight * density));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      ctx.setTransform(width / STAGE.width, 0, 0, height / STAGE.height, 0, 0);
      ctx.drawImage(stadium, 0, 0);
      drawCrowdWave(ctx, state);
      drawGoals(ctx, state);
      drawRun(ctx, state);
      drawBallTrails(ctx, state);
      drawPressure(ctx, state);
      const players = [...state.players].sort((a, b) => a.y - b.y);
      for (const player of players) drawPlayer(ctx, player, player === state.selected, state.time);
      drawBall(ctx, state);
      drawPower(ctx, state);
      drawScoreboard(ctx, state);
      drawTouchline(ctx, state);
      drawTelop(ctx, state);
      if (state.phase === 'title') drawTitle(ctx);
      if (state.phase === 'halftime') drawHalfTime(ctx);
      if (state.phase === 'goal') drawGoalCelebration(ctx, state);
      if (state.phase === 'fulltime') drawFullTime(ctx, state);
    },
  };
}
