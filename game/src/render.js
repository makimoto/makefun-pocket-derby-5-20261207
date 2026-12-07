// Renderer: composes each frame in broadcast order — static stadium and
// pitch (pre-rendered once to an offscreen canvas), then the living layers
// (crowd wave, goals, runs, trails, pressure, players sorted by depth,
// ball, power gauge), and finally the broadcast furniture: scoreboard,
// touchline strip, telop, and the title / half-time / full-time panels.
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
const DIVIDER = '#34565b';
const SANS = '"DejaVu Sans", sans-serif';
const MONO = '"DejaVu Sans Mono", monospace';

// One text style entry point so every caption shares the same defaults.
function drawText(ctx, value, x, y, size, colour = IVORY, options = {}) {
  ctx.textAlign = options.align ?? 'left';
  ctx.textBaseline = 'middle';
  const style = options.italic ? 'italic ' : '';
  const weight = options.weight ?? 700;
  const family = options.mono ? MONO : SANS;
  ctx.font = `${style}${weight} ${size}px ${family}`;
  ctx.letterSpacing = options.track ?? '0px';
  ctx.fillStyle = colour;
  ctx.fillText(value, x, y);
  ctx.letterSpacing = '0px';
}

function fillPanel(ctx, x, y, width, height, fill, border, radius = 6) {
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

function fillShape(ctx, points, fill) {
  ctx.beginPath();
  for (const [x, y] of points) ctx.lineTo(x, y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

// The shield badge and wordmark, top-left of the scoreboard.
function drawBrand(ctx) {
  fillShape(ctx, [[47, 26], [96, 26], [89, 75], [45, 88], [36, 77]], '#e8ad55');
  fillShape(ctx, [[49, 31], [90, 31], [84, 71], [48, 81], [42, 75]], '#142a30');
  fillShape(ctx, [[55, 35], [86, 35], [81, 68], [48, 77], [47, 71]], '#233f41');
  drawText(ctx, '5', 66, 56, 35, '#ffe4a9', { align: 'center', weight: 900, italic: true });
  drawText(ctx, 'POCKET', 109, 43, 24, IVORY, { weight: 900, track: '0.065em' });
  drawText(ctx, 'DERBY 5', 109, 72, 29, IVORY, { weight: 900, track: '0.015em' });
}

function drawScoreboard(ctx, state) {
  const boardWash = ctx.createLinearGradient(0, 0, 0, 119);
  boardWash.addColorStop(0, '#101c2a');
  boardWash.addColorStop(1, '#0d212b');
  ctx.fillStyle = boardWash;
  ctx.fillRect(0, 0, STAGE.width, 116);
  ctx.fillStyle = '#65827b';
  ctx.fillRect(0, 114, STAGE.width, 2);
  drawBrand(ctx);

  // Centre score panel with slanted team-tinted halves.
  fillPanel(ctx, 310, 20, 660, 78, '#0a1924', '#556f72', 5);
  fillShape(ctx, [[311, 21], [521, 21], [501, 97], [311, 97]], '#573d2b');
  fillShape(ctx, [[758, 21], [969, 21], [969, 97], [778, 97]], '#153f43');
  fillShape(ctx, [[311, 21], [521, 21], [519, 26], [311, 26]], SIDES[0].light);
  fillShape(ctx, [[758, 21], [969, 21], [969, 26], [759, 26]], SIDES[1].light);
  fillShape(ctx, [[496, 26], [512, 26], [492, 97], [476, 97]], '#bd854a2d');
  fillShape(ctx, [[768, 26], [784, 26], [804, 97], [788, 97]], '#58dbc223');

  for (const team of [0, 1]) {
    const side = SIDES[team];
    const labelX = team === 0 ? 402 : 878;
    drawText(ctx, side.label, labelX, 61, 32, side.light, { align: 'center', weight: 900, track: '0.045em' });
    // A small triangle marks the side currently in possession.
    const inPossession = state.phase !== 'title' && state.phase !== 'fulltime'
      && state.ball.owner && state.ball.owner.team === team;
    if (inPossession) {
      const dir = attackDirection(state, team);
      const markerX = team === 0 ? 346 : 934;
      fillShape(ctx, [[markerX - dir * 5, 57], [markerX + dir * 6, 62], [markerX - dir * 5, 67]], side.light);
    }
  }
  drawText(ctx, state.score[0], 566, 62, 54, IVORY, { align: 'center', weight: 900, mono: true });
  drawText(ctx, state.score[1], 714, 62, 54, IVORY, { align: 'center', weight: 900, mono: true });
  ctx.fillStyle = '#7f9b96';
  ctx.fillRect(629, 59, 22, 3);

  // Clock panel with the match-progress hairline.
  fillPanel(ctx, 993, 20, 251, 78, '#101f2d', '#405962');
  drawText(ctx, matchClock(state), 1118, 51, 37, IVORY, { align: 'center', mono: true, weight: 900 });
  const halfLabel = state.phase === 'fulltime' ? 'FULL TIME' : state.half === 1 ? '1st HALF' : '2nd HALF';
  drawText(ctx, halfLabel, 1118, 80, 16, '#bcd4cc', { align: 'center', weight: 800, track: '0.11em' });
  ctx.fillStyle = '#344c52';
  ctx.fillRect(1005, 93, 227, 2);
  ctx.fillStyle = '#e3c477';
  ctx.fillRect(1005, 93, 227 * (state.playTicks / MATCH_TICKS), 2);
}

// The telop strip under the scoreboard: live feed alerts (passes, shots,
// saves) for four seconds, otherwise the last goal, otherwise a plain
// "in play" line. While team 0 escapes a two-man press it shouts so.
function drawTelop(ctx, state) {
  if (['title', 'fulltime', 'halftime', 'goal'].includes(state.phase)) return;
  const press = state.press;
  const lastPass = state.lastPass;
  const escaping = state.ball.action && state.ball.action.kind === 'pass'
    && lastPass && lastPass.player.team === 0
    && press && press.owner === lastPass.player
    && press.players.length === 2
    && press.players.every(p => distance(press, p) < 109)
    && state.time - press.time < 0.55;
  const freshAlert = state.alert && state.time - state.alert.time < 4.2;
  const latestGoal = state.scorers.length ? state.scorers[state.scorers.length - 1] : null;
  let tag = 'LIVE';
  let message = 'MATCH IN PLAY';
  if (escaping) { tag = 'PRESSURE ×2'; message = state.alert ? state.alert.text : message; }
  if (freshAlert) { if (!escaping) tag = 'MATCH FEED'; message = state.alert.text; }
  else if (!escaping && latestGoal) { tag = 'LAST GOAL'; message = goalTelop(latestGoal); }

  fillPanel(ctx, 390, 118, 500, 32, '#0a2029', '#58726d', 4);
  ctx.fillStyle = escaping ? '#ff947c' : '#c0d6b4';
  ctx.fillRect(404, 130, 6, 7);
  drawText(ctx, tag, 418, 134, 11, escaping ? '#ff947c' : '#bfd3be', { weight: 900, track: '0.085em' });
  ctx.fillStyle = DIVIDER;
  ctx.fillRect(528, 124, 1, 18);
  drawText(ctx, message, 541, 134, 15, IVORY, { weight: 800 });
}

function drawKeyCap(ctx, x, y, label) {
  ctx.font = `700 13px ${MONO}`;
  const width = Math.ceil(ctx.measureText(label).width) + 16;
  fillPanel(ctx, x, y - 12, width, 24, '#202f37', '#577177', 4);
  drawText(ctx, label, x + width / 2, y, 13, IVORY, { mono: true, align: 'center' });
  return x + width;
}

function drawControls(ctx, y) {
  const legend = [
    [505, 'WASD / ↑↓←→', 'MOVE'],
    [728, 'Z / J', 'PASS'],
    [874, 'X / K', 'SHOOT / HOLD'],
    [1088, 'SHIFT', 'SPRINT'],
  ];
  for (const [x, keys, action] of legend) {
    const endX = drawKeyCap(ctx, x, y, keys);
    drawText(ctx, action, endX + 9, y + 0.5, 12, MUTED, { weight: 800, track: '0.065em' });
  }
}

// Bottom strip: at full time it offers the rematch; during play it names
// the driven player, their stamina, the attack direction and the keys.
function drawTouchline(ctx, state) {
  ctx.fillStyle = '#0e202a';
  ctx.fillRect(0, 751, 1280, 49);
  ctx.fillStyle = '#607a73';
  ctx.fillRect(0, 751, 1280, 1);
  if (state.phase === 'fulltime') {
    fillPanel(ctx, 505, 760, 270, 31, '#23353c', '#667e7a', 5);
    drawText(ctx, 'Press Enter — rematch', 640, 776, 18, IVORY, { align: 'center', weight: 800 });
    return;
  }
  const actor = state.selected;
  fillPanel(ctx, 38, 762, 34, 28, SIDES[0].light, null, 4);
  drawText(ctx, actor.number, 55, 777, 18, SIDES[0].ink, { align: 'center', weight: 900, mono: true });
  drawText(ctx, actor.name, 84, 776, 18, IVORY, { weight: 900, track: '0.04em' });
  const staminaColour = actor.stamina < TIRED_STAMINA ? '#ff917c' : MUTED;
  drawText(ctx, `STAMINA ${Math.round(actor.stamina * 100)}%`, 173, 776, 12, staminaColour, { track: '0.06em' });
  const dir = attackDirection(state, 0);
  drawText(ctx, dir > 0 ? 'ATTACK →' : '← ATTACK', 335, 776, 14, SIDES[0].light, { weight: 900, track: '0.06em' });
  drawControls(ctx, 776);
}

function drawTitleCard(ctx) {
  ctx.fillStyle = '#091b2880';
  ctx.fillRect(0, 228, 1280, 478);
  fillPanel(ctx, 419, 337, 442, 261, '#0f232ef4', '#779b98');
  ctx.fillStyle = '#f1ce83';
  ctx.fillRect(419, 337, 221, 4);
  ctx.fillStyle = '#7de5d6';
  ctx.fillRect(640, 337, 221, 4);
  drawText(ctx, 'LANTERN PARK', 640, 371, 14, '#b0cdca', { align: 'center', track: '0.19em' });
  drawText(ctx, 'POCKET', 640, 417, 51, IVORY, { align: 'center', italic: true, weight: 900 });
  drawText(ctx, 'DERBY 5', 640, 466, 63, '#ffcf7c', { align: 'center', italic: true, weight: 900 });
  drawText(ctx, 'A three-minute night derby', 640, 511, 18, MUTED, { align: 'center' });
  fillPanel(ctx, 545, 542, 190, 36, '#ffcf7c', null, 4);
  drawText(ctx, 'Press Enter — kickoff', 640, 561, 15, '#152732', { align: 'center', weight: 900 });
}

function drawHalfTimeCard(ctx) {
  fillPanel(ctx, 460, 128, 360, 72, '#0b242e', '#79a097');
  drawText(ctx, 'HALF TIME', 640, 152, 31, IVORY, { align: 'center', weight: 900, italic: true });
  drawText(ctx, 'Teams switch ends', 640, 181, 16, MUTED, { align: 'center' });
}

// Full-time panel: result on the left, scorer lists per team on the
// right. The panel grows and the lists split into two columns when a
// side scores more than three, so no scorer row is ever clipped.
function drawFullTimeCard(ctx, state) {
  const [youScore, cpuScore] = state.score;
  const result = youScore === cpuScore ? 'DRAW' : youScore > cpuScore ? 'YOU WIN' : 'CPU WINS';
  const resultColour = youScore === cpuScore ? IVORY : SIDES[youScore > cpuScore ? 0 : 1].light;
  const biggestHaul = Math.max(youScore, cpuScore);
  const rowCount = Math.max(2, biggestHaul > 3 ? Math.ceil(biggestHaul / 2) : biggestHaul);
  const extraHeight = Math.max(0, rowCount - 2) * 16;
  const panelX = 216;
  fillPanel(ctx, panelX, 123, 848, 92 + extraHeight, '#0b2330', '#68908d');
  ctx.fillStyle = resultColour;
  ctx.fillRect(panelX, 123, 266, 3);
  drawText(ctx, 'FULL TIME', 240, 155, 38, IVORY, { weight: 900, italic: true });
  drawText(ctx, result, 240, 190, 24, resultColour, { weight: 900, track: '0.065em' });
  ctx.fillStyle = DIVIDER;
  ctx.fillRect(482, 135, 1, 66 + extraHeight);
  ctx.fillRect(772, 135, 1, 66 + extraHeight);

  for (const team of [0, 1]) {
    const side = SIDES[team];
    const goals = state.scorers.filter(g => g.team === team);
    const columnX = team === 0 ? 502 : 792;
    drawText(ctx, `${side.label} SCORERS`, columnX, 145, 14, side.light, { weight: 900, track: '0.09em' });
    if (goals.length === 0) {
      drawText(ctx, 'No goals', columnX, 174, 17, MUTED);
      continue;
    }
    const twoColumns = goals.length > 3;
    const linesPerColumn = Math.ceil(goals.length / (twoColumns ? 2 : 1));
    goals.forEach((goal, index) => {
      const text = `${goal.minute}' No.${goal.number} ${goal.name}${goal.own ? ' (OG)' : ''}`;
      const gx = columnX + Math.floor(index / linesPerColumn) * 132;
      const gy = 166 + (index % linesPerColumn) * (twoColumns ? 16 : 20);
      drawText(ctx, text, gx, gy, twoColumns ? 12 : 19, IVORY);
    });
  }
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false });
  // The stadium and pitch never change: paint them once, offscreen.
  const backdropCanvas = document.createElement('canvas');
  backdropCanvas.width = STAGE.width;
  backdropCanvas.height = STAGE.height;
  const backdrop = backdropCanvas.getContext('2d', { alpha: false });
  drawStadium(backdrop);
  drawPitch(backdrop);

  function draw(state) {
    const density = Math.min(window.devicePixelRatio || 1, 2);
    const pixelWidth = Math.max(1, Math.round(canvas.clientWidth * density));
    const pixelHeight = Math.max(1, Math.round(canvas.clientHeight * density));
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    ctx.setTransform(pixelWidth / STAGE.width, 0, 0, pixelHeight / STAGE.height, 0, 0);
    ctx.drawImage(backdropCanvas, 0, 0);
    drawCrowdWave(ctx, state);
    drawGoals(ctx, state);
    drawRun(ctx, state);
    drawBallTrails(ctx, state);
    drawPressure(ctx, state);
    const byDepth = [...state.players].sort((a, b) => a.y - b.y);
    for (const player of byDepth) {
      drawPlayer(ctx, player, player === state.selected, state.time);
    }
    drawBall(ctx, state);
    drawPower(ctx, state);
    drawScoreboard(ctx, state);
    drawTouchline(ctx, state);
    drawTelop(ctx, state);
    if (state.phase === 'title') drawTitleCard(ctx);
    if (state.phase === 'halftime') drawHalfTimeCard(ctx);
    if (state.phase === 'goal') drawGoalCelebration(ctx, state);
    if (state.phase === 'fulltime') drawFullTimeCard(ctx, state);
  }

  return { draw };
}
