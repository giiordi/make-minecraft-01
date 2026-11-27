// Keyboard and mouse: pointer-lock look, WASD movement held down, one-shot key presses, click queues
// for breaking and placing, and the mouse wheel for the hotbar.

const MOVE_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'ShiftLeft', 'ShiftRight', 'KeyG', 'KeyR', 'KeyF']);

export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set();
  let lookX = 0;
  let lookY = 0;
  let breakClicks = 0;
  let placeClicks = 0;
  let wheelSteps = 0;
  let locked = false;
  let lockListener = null;

  const onKeyDown = (event) => {
    if (event.repeat) return;
    if (event.code === 'Tab' || MOVE_KEYS.has(event.code) || /^Digit[1-8]$/.test(event.code)) event.preventDefault();
    keys.add(event.code);
    pressed.add(event.code);
  };
  const onKeyUp = (event) => {
    keys.delete(event.code);
  };
  const onMouseMove = (event) => {
    if (!locked) return;
    lookX += event.movementX || 0;
    lookY += event.movementY || 0;
  };
  const onMouseDown = (event) => {
    if (!locked) return;
    if (event.button === 0) breakClicks += 1;
    if (event.button === 2) placeClicks += 1;
  };
  const onWheel = (event) => {
    if (!locked) return;
    wheelSteps += Math.sign(event.deltaY);
  };
  /** Esc releases the mouse mid-run; clicking the world takes it back without touching the menu. */
  const onCanvasDown = () => {
    if (!locked && canvas.requestPointerLock) canvas.requestPointerLock();
  };
  const onLockChange = () => {
    locked = document.pointerLockElement === canvas;
    if (!locked) keys.clear();
    if (lockListener) lockListener(locked);
  };

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('mousemove', onMouseMove);
  window.addEventListener('mousedown', onMouseDown);
  window.addEventListener('wheel', onWheel, { passive: true });
  window.addEventListener('blur', () => keys.clear());
  canvas.addEventListener('mousedown', onCanvasDown);
  document.addEventListener('pointerlockchange', onLockChange);
  window.addEventListener('contextmenu', (event) => event.preventDefault());

  return {
    get locked() {
      return locked;
    },
    setLockListener(listener) {
      lockListener = listener;
    },
    lock() {
      if (canvas.requestPointerLock) canvas.requestPointerLock();
    },
    unlock() {
      if (document.exitPointerLock) document.exitPointerLock();
    },
    down(code) {
      return keys.has(code);
    },
    takePressed() {
      const out = new Set(pressed);
      pressed.clear();
      return out;
    },
    takeLook() {
      const out = { dx: lookX, dy: lookY };
      lookX = 0;
      lookY = 0;
      return out;
    },
    takeClicks() {
      const out = { break: breakClicks, place: placeClicks };
      breakClicks = 0;
      placeClicks = 0;
      return out;
    },
    takeWheel() {
      const out = wheelSteps;
      wheelSteps = 0;
      return out;
    },
    command() {
      return {
        forward: keys.has('KeyW'),
        back: keys.has('KeyS'),
        left: keys.has('KeyA'),
        right: keys.has('KeyD'),
        jump: keys.has('Space'),
        sprint: keys.has('ShiftLeft') || keys.has('ShiftRight'),
      };
    },
  };
}
