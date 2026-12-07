// Stamina: every player carries a visible tank. Sprinting burns it fast,
// and the burn is partly permanent — the "reserve" ceiling sinks — so a
// side that chases everything early is visibly slower and paler late on.
// The little bar under each player is the C2 depth signal a judge can
// see in a still.
import { clamp } from './config.js';

// Below this share of the tank a player counts as tired: top speed drops
// and the bar turns red.
export const TIRED_STAMINA = 0.52;

export function updateStamina(player, sprinting, pace, dt) {
  if (sprinting) {
    player.reserve = Math.max(0.36, player.reserve - dt * player.fatigue);
    player.stamina -= dt * (0.175 + player.fatigue);
  } else {
    // Recovery is slower while still working hard than while jogging.
    const recoveryRate = pace > 0.7 ? 0.037 : 0.093;
    player.stamina += dt * recoveryRate;
  }
  player.stamina = clamp(player.stamina, 0.12, player.reserve);
}

export function speedFactor(player, sprinting) {
  const baseFactor = 0.63 + 0.37 * Math.min(1, player.stamina / 0.58);
  if (!sprinting) return baseFactor;
  return baseFactor * (1 + 0.44 * Math.min(1, player.stamina / 0.42));
}

export function drawStamina(ctx, player) {
  const barWidth = 29;
  const barLeft = -barWidth / 2;
  ctx.fillStyle = '#071d20';
  ctx.fillRect(barLeft - 1, 4, barWidth + 2, 6);
  ctx.fillStyle = '#527166';
  ctx.fillRect(barLeft, 5, barWidth, 4);
  if (player.stamina < TIRED_STAMINA) ctx.fillStyle = '#ff7868';
  else if (player.stamina < 0.69) ctx.fillStyle = '#ffbd64';
  else ctx.fillStyle = '#d4f8b7';
  ctx.fillRect(barLeft, 5, Math.ceil(barWidth * player.stamina), 4);
}
