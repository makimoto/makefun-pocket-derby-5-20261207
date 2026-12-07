import { clamp } from './config.js';

export const TIRED_STAMINA = 0.52;

export function updateStamina(player, sprint, pace, dt) {
  if (sprint) {
    player.reserve = Math.max(0.36, player.reserve - dt * player.fatigue);
    player.stamina -= dt * (0.175 + player.fatigue);
  } else {
    player.stamina += dt * (pace > 0.7 ? 0.037 : 0.093);
  }
  player.stamina = clamp(player.stamina, 0.12, player.reserve);
}

export function speedFactor(player, sprint) {
  const tired = 0.63 + 0.37 * Math.min(1, player.stamina / 0.58);
  return tired * (sprint ? 1 + 0.44 * Math.min(1, player.stamina / 0.42) : 1);
}

export function drawStamina(ctx, player) {
  const width = 29;
  ctx.fillStyle = '#071d20';
  ctx.fillRect(-width / 2 - 1, 4, width + 2, 6);
  ctx.fillStyle = '#527166';
  ctx.fillRect(-width / 2, 5, width, 4);
  ctx.fillStyle = player.stamina < TIRED_STAMINA ? '#ff7868' : player.stamina < 0.69 ? '#ffbd64' : '#d4f8b7';
  ctx.fillRect(-width / 2, 5, Math.ceil(width * player.stamina), 4);
}
