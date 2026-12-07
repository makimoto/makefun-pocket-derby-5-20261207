export const SIDES = [
  { label: 'YOU', light: '#ffc66a', shirt: '#efa634', shade: '#b96921', ink: '#231b14', keeper: '#ffeab0' },
  { label: 'CPU', light: '#63e5d5', shirt: '#36cdbd', shade: '#157f80', ink: '#082c30', keeper: '#b5fff0' },
];

export const FIELD = { width: 1000, height: 450, mouth: 118, depth: 38, bar: 49 };
export const STAGE = { width: 1280, height: 800, farY: 228, nearY: 706, farWidth: 1016, nearWidth: 1120 };
export const STEP = 1 / 60;
export const TICKS_PER_GAME_SECOND = 2;
export const HALF_TICKS = 45 * 60 * TICKS_PER_GAME_SECOND;
export const MATCH_TICKS = HALF_TICKS * 2;
export const EMPTY_INPUT = Object.freeze({ x: 0, y: 0, sprint: false, pass: false, shoot: false, release: false });

export const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
export const mix = (start, end, amount) => start + (end - start) * amount;
export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export function project(x, y, z = 0) {
  const depth = y / FIELD.height;
  const width = mix(STAGE.farWidth, STAGE.nearWidth, depth);
  return {
    x: STAGE.width / 2 + (x / FIELD.width - 0.5) * width,
    y: mix(STAGE.farY, STAGE.nearY, depth) - z * 0.9,
  };
}

export function createRandom(seed) {
  let value = seed >>> 0;
  return () => {
    value = (value + 0x6d2b79f5) >>> 0;
    let bits = Math.imul(value ^ (value >>> 15), value | 1);
    bits ^= bits + Math.imul(bits ^ (bits >>> 7), bits | 61);
    return ((bits ^ (bits >>> 14)) >>> 0) / 4294967296;
  };
}
