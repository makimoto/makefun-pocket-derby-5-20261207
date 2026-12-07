// Keyboard input. Held keys are tracked as a set; pass / shoot / release
// are edge-triggered (one press = one event, consumed by read()), movement
// and sprint are level-triggered. onInteraction fires on every fresh key
// press — it exists so the audio context can unlock inside a user gesture.
const KEY_GROUPS = {
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
  pass: ['KeyZ', 'KeyJ'],
  shoot: ['KeyX', 'KeyK'],
  sprint: ['ShiftLeft', 'ShiftRight'],
};
const GAME_KEYS = new Set([...Object.values(KEY_GROUPS).flat(), 'Enter']);

export function createInput(onInteraction) {
  const held = new Set();
  let confirmPressed = false;
  let passPressed = false;
  let shootPressed = false;
  let shootReleased = false;

  const anyHeld = group => KEY_GROUPS[group].some(code => held.has(code));

  window.addEventListener('keydown', event => {
    if (!GAME_KEYS.has(event.code)) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    if (held.has(event.code) || event.repeat) return;
    if (event.code === 'Enter') confirmPressed = true;
    if (KEY_GROUPS.pass.includes(event.code) && !anyHeld('pass')) passPressed = true;
    if (KEY_GROUPS.shoot.includes(event.code) && !anyHeld('shoot')) shootPressed = true;
    held.add(event.code);
    onInteraction();
  });

  window.addEventListener('keyup', event => {
    if (!held.delete(event.code)) return;
    if (KEY_GROUPS.shoot.includes(event.code) && !anyHeld('shoot')) shootReleased = true;
  });

  window.addEventListener('blur', () => {
    held.clear();
    confirmPressed = false;
    passPressed = false;
    shootPressed = false;
    shootReleased = false;
  });

  return {
    takeConfirm() {
      const was = confirmPressed;
      confirmPressed = false;
      return was;
    },
    read() {
      const rawX = Number(anyHeld('right')) - Number(anyHeld('left'));
      const rawY = Number(anyHeld('down')) - Number(anyHeld('up'));
      const length = Math.hypot(rawX, rawY) || 1;
      const frame = {
        x: rawX / length,
        y: rawY / length,
        sprint: anyHeld('sprint'),
        pass: passPressed,
        shoot: shootPressed || anyHeld('shoot'),
        release: shootReleased,
      };
      passPressed = false;
      shootPressed = false;
      shootReleased = false;
      return frame;
    },
  };
}
