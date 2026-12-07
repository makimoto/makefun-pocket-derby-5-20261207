// Shooting: hold to charge, release to strike. The POWER gauge above the
// shooter's head is a core readability element, so it is drawn only while
// charging (and for a short beat after the strike) — never during the goal
// celebration, where it would stamp over the scorer.
import { strikeBall } from './ball.js';
import { clamp, distance, FIELD, project, SIDES } from './config.js';
import { attackDirection } from './players.js';

export const MAX_CHARGE = 0.88;   // seconds of holding for a full-power shot

export function startCharge(state, player, automatic = false) {
  state.charge = { player, started: state.time, automatic };
}

export function chargePower(state) {
  const startedAt = state.charge ? state.charge.started : state.time;
  return clamp((state.time - startedAt) / MAX_CHARGE, 0, 1);
}

export function shootBall(state, aimY = 0) {
  const power = chargePower(state);
  const ball = state.ball;
  const shooter = ball.owner;
  const dir = attackDirection(state, shooter.team);
  const middle = FIELD.height / 2;
  const keeper = state.players.find(p => p.team !== shooter.team && p.role === 'keeper');
  // Aim at the far corner from the keeper unless the player steered it.
  let cornerSign;
  if (Math.abs(aimY) > 0.2) cornerSign = Math.sign(aimY);
  else cornerSign = keeper.y >= middle ? -1 : 1;
  // Pressure ruins accuracy: nearby opponents and an overcooked charge
  // both spray the shot; autopilot shots are wilder than human ones.
  const nearbyRivals = state.players
    .filter(p => p.team !== shooter.team && distance(p, shooter) < 47).length;
  const spray = (state.charge && state.charge.automatic ? 42 : 19)
    + nearbyRivals * 35
    + Math.max(0, power - 0.84) * 55;
  const target = {
    x: dir === 1 ? FIELD.width + 24 : -24,
    y: middle + cornerSign * (FIELD.mouth * 0.38) + (state.random() - 0.5) * spray,
  };
  const pace = 373 + power * 302;
  const shot = strikeBall(state, target, {
    kind: 'shot',
    power,
    peak: 15 + power * 69,
    duration: clamp(distance(ball, target) / pace, 0.25, 2.65),
    friction: 0,
  });
  state.lastShot = shot;
  state.charge = null;
  return shot;
}

export function drawPower(ctx, state) {
  const charging = state.charge;
  const recentShot = state.lastShot;
  if (state.phase === 'goal') return;              // celebration stays clean
  if (state.phase !== 'play') return;
  const freshStrike = recentShot && state.time - recentShot.started <= 0.70;
  if (!charging && !freshStrike) return;
  const player = charging ? charging.player : recentShot.player;
  const anchor = charging
    ? project(player.x, player.y)
    : project(recentShot.origin.x, recentShot.origin.y);
  const power = charging ? chargePower(state) : recentShot.power;
  const side = SIDES[player.team];
  const x = clamp(anchor.x, 69, 1211);
  const y = anchor.y - 58;
  ctx.save();
  ctx.fillStyle = '#0a2224';
  ctx.beginPath();
  ctx.roundRect(x - 44, y - 13, 88, 25, 4);
  ctx.fill();
  ctx.fillStyle = '#fbf0cf';
  ctx.font = '800 11px "DejaVu Sans", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText('POWER', x - 37, y - 5);
  ctx.textAlign = 'right';
  ctx.fillStyle = side.light;
  ctx.fillText(`${Math.round(power * 100)}%`, x + 37, y - 5);
  ctx.fillStyle = '#405756';
  ctx.fillRect(x - 37, y + 3, 74, 4);
  ctx.fillStyle = power > 0.87 ? '#ff8f62' : side.light;
  ctx.fillRect(x - 37, y + 3, 74 * power, 4);
  ctx.restore();
}
