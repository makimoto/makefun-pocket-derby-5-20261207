const LEFT = ['ArrowLeft', 'KeyA'];
const RIGHT = ['ArrowRight', 'KeyD'];
const UP = ['ArrowUp', 'KeyW'];
const DOWN = ['ArrowDown', 'KeyS'];
const PASS = ['KeyZ', 'KeyJ'];
const SHOOT = ['KeyX', 'KeyK'];
const SPRINT = ['ShiftLeft', 'ShiftRight'];
const KEYS = new Set([...LEFT, ...RIGHT, ...UP, ...DOWN, ...PASS, ...SHOOT, ...SPRINT, 'Enter']);

export function createInput(onInteraction) {
  const held = new Set();
  const down = keys => keys.some(key => held.has(key));
  let confirm = false;
  let pass = false;
  let shoot = false;
  let release = false;

  window.addEventListener('keydown', event => {
    const key = event.code;
    if (!KEYS.has(key) || event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    if (held.has(key) || event.repeat) return;
    if (key === 'Enter') confirm = true;
    if (PASS.includes(key) && !down(PASS)) pass = true;
    if (SHOOT.includes(key) && !down(SHOOT)) shoot = true;
    held.add(key);
    onInteraction();
  });
  window.addEventListener('keyup', event => {
    if (!held.delete(event.code)) return;
    if (SHOOT.includes(event.code) && !down(SHOOT)) release = true;
  });
  window.addEventListener('blur', () => {
    held.clear();
    confirm = pass = shoot = release = false;
  });

  return {
    takeConfirm() {
      const pressed = confirm;
      confirm = false;
      return pressed;
    },
    read() {
      const x = Number(down(RIGHT)) - Number(down(LEFT));
      const y = Number(down(DOWN)) - Number(down(UP));
      const length = Math.hypot(x, y) || 1;
      const result = { x: x / length, y: y / length, sprint: down(SPRINT), pass, shoot: shoot || down(SHOOT), release };
      pass = shoot = release = false;
      return result;
    },
  };
}
