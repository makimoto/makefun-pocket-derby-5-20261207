import { strikeBall } from './ball.js';
import { clamp, distance, FIELD, project, SIDES } from './config.js';
import { attackDirection } from './players.js';

export const MAX_CHARGE = 0.88;

export function startCharge(state, player, automatic = false) {
  state.charge = { player, started: state.time, automatic };
}

export function chargePower(state) {
  return clamp((state.time - (state.charge?.started ?? state.time)) / MAX_CHARGE, 0, 1);
}

export function shootBall(state, aimY = 0) {
  const power = chargePower(state);
  const { ball } = state;
  const shooter = ball.owner;
  const direction = attackDirection(state, shooter.team);
  const middle = FIELD.height / 2;
  const keeper = state.players.find(player => player.team !== shooter.team && player.role === 'keeper');
  const corner = Math.abs(aimY) > 0.2 ? Math.sign(aimY) : keeper.y >= middle ? -1 : 1;
  const rivals = state.players.filter(player => player.team !== shooter.team && distance(player, shooter) < 47).length;
  const accuracy = (state.charge?.automatic ? 42 : 19) + rivals * 35 + Math.max(0, power - 0.84) * 55;
  const target = {
    x: direction === 1 ? FIELD.width + 24 : -24,
    y: middle + corner * (FIELD.mouth * 0.38) + (state.random() - 0.5) * accuracy,
  };
  const pace = 373 + power * 302;
  const shot = strikeBall(state, target, {
    kind: 'shot', power, peak: 15 + power * 69,
    duration: clamp(distance(ball, target) / pace, 0.25, 2.65), friction: 0,
  });
  state.lastShot = shot;
  state.charge = null;
  return shot;
}

export function drawPower(ctx, state) {
  const charge = state.charge;
  const shot = state.lastShot;
  // The gauge belongs to the charge and the strike, never to the celebration:
  // once the ball is in the net (phase 'goal') it must not stamp over players.
  if (!charge && (state.phase !== 'play' || !shot || state.time - shot.started > 0.70)) return;
  if (state.phase !== 'play' && state.phase !== 'goal') return;
  if (!charge && state.phase === 'goal') return;
  const player = charge?.player ?? shot.player;
  const point = charge ? project(player.x, player.y) : project(shot.origin.x, shot.origin.y);
  const power = charge ? chargePower(state) : shot.power;
  const x = clamp(point.x, 69, 1211);
  const y = point.y - 58;
  const side = SIDES[player.team];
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
