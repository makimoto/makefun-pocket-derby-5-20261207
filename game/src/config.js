// Shared constants and tiny helpers for Pocket Derby 5.
//
// The pitch is measured in abstract units (1000 x 450) and only projected
// to screen pixels at draw time, so the simulation never cares about the
// canvas size. The match clock runs fast: 2 simulation ticks make one
// game-second, and a half is 45 game-minutes, which lands a full match at
// roughly three real minutes.

export const FIELD = { width: 1000, height: 450, mouth: 118, depth: 38, bar: 49 };

// Screen layout of the broadcast view: the pitch trapezoid sits between
// farY and nearY, widening as it comes toward the viewer.
export const STAGE = { width: 1280, height: 800, farY: 228, nearY: 706, farWidth: 1016, nearWidth: 1120 };

export const STEP = 1 / 60;                 // one simulation tick, seconds
export const TICKS_PER_GAME_SECOND = 2;     // clock acceleration
export const HALF_TICKS = 45 * 60 * TICKS_PER_GAME_SECOND;
export const MATCH_TICKS = HALF_TICKS * 2;

// Team identities: index 0 is the player's amber side, 1 the teal CPU side.
// "keeper" is the distinct shirt colour worn by each goalkeeper.
export const SIDES = [
  { label: 'YOU', light: '#ffc66a', shirt: '#efa634', shade: '#b96921', ink: '#231b14', keeper: '#ffeab0' },
  { label: 'CPU', light: '#63e5d5', shirt: '#36cdbd', shade: '#157f80', ink: '#082c30', keeper: '#b5fff0' },
];

// A neutral input frame: what the autopilot "presses" when nobody is driving.
export const EMPTY_INPUT = Object.freeze({
  x: 0, y: 0, sprint: false, pass: false, shoot: false, release: false,
});

export function clamp(value, min, max) {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

export function mix(start, end, amount) {
  return start + (end - start) * amount;
}

export function distance(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}

// Deterministic PRNG (mulberry32): a seeded match must replay identically
// for the screenshots, so Math.random is never used by the simulation.
export function createRandom(seed) {
  let state = (seed >>> 0) || 1;
  return function nextRandom() {
    state = (state + 0x6D2B79F5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Project pitch units to stage pixels: centre-anchored, the trapezoid
// widening toward the near touchline; z lifts a point straight up the
// screen (ball height).
export function project(x, y, z = 0) {
  const depth = y / FIELD.height;
  const widthHere = mix(STAGE.farWidth, STAGE.nearWidth, depth);
  return {
    x: STAGE.width / 2 + (x / FIELD.width - 0.5) * widthHere,
    y: mix(STAGE.farY, STAGE.nearY, depth) - z * 0.9,
  };
}
