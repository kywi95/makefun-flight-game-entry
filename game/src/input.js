// Keyboard and mouse input: held keys, one-shot presses, mouse steering.
// One job: turn raw browser events into the control values physics consumes.

export function createInput(canvas) {
  const held = new Set();
  const pressedQueue = [];
  const mouse = { x: 0, y: 0, down: false, inside: false, clicked: null };

  const GAME_KEYS = new Set([
    'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space',
    'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyC',
    'KeyP', 'KeyM', 'KeyR', 'Enter', 'Digit1', 'Digit2', 'Digit3', 'Escape',
  ]);

  window.addEventListener('keydown', (event) => {
    if (GAME_KEYS.has(event.code)) event.preventDefault();
    if (!event.repeat) pressedQueue.push(event.code);
    held.add(event.code);
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => held.clear());

  function canvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * (canvas.width / rect.width),
      y: (event.clientY - rect.top) * (canvas.height / rect.height),
    };
  }
  canvas.addEventListener('pointermove', (event) => {
    const p = canvasPoint(event);
    mouse.x = p.x; mouse.y = p.y; mouse.inside = true;
  });
  canvas.addEventListener('pointerdown', (event) => {
    const p = canvasPoint(event);
    mouse.x = p.x; mouse.y = p.y; mouse.down = true;
    mouse.clicked = { x: p.x, y: p.y };
  });
  window.addEventListener('pointerup', () => { mouse.down = false; });
  canvas.addEventListener('pointerleave', () => { mouse.inside = false; mouse.down = false; });

  return {
    mouse,
    // One-shot key presses since the last frame, e.g. 'KeyG' for gear.
    drainPresses() {
      return pressedQueue.splice(0, pressedQueue.length);
    },
    takeClick() {
      const click = mouse.clicked;
      mouse.clicked = null;
      return click;
    },
    // Continuous flight controls for this frame.
    controls() {
      let pitchStick = 0;
      let rollStick = 0;
      if (held.has('ArrowDown')) pitchStick += 1;   // pull back, nose up
      if (held.has('ArrowUp')) pitchStick -= 1;     // push forward, nose down
      if (held.has('ArrowRight')) rollStick += 1;
      if (held.has('ArrowLeft')) rollStick -= 1;

      // Hold the mouse button and move away from centre to steer gently.
      if (mouse.down && mouse.inside) {
        const dx = (mouse.x - canvas.width / 2) / (canvas.width / 2);
        const dy = (mouse.y - canvas.height / 2) / (canvas.height / 2);
        if (Math.abs(dx) > 0.08) rollStick += Math.max(-1, Math.min(1, dx * 1.6));
        if (Math.abs(dy) > 0.08) pitchStick += Math.max(-1, Math.min(1, dy * 1.6));
      }

      let throttleDelta = 0;
      if (held.has('KeyW')) throttleDelta += 1;
      if (held.has('KeyS')) throttleDelta -= 1;

      let rudder = 0;
      if (held.has('KeyD')) rudder += 1;
      if (held.has('KeyA')) rudder -= 1;

      return {
        pitchStick: Math.max(-1, Math.min(1, pitchStick)),
        rollStick: Math.max(-1, Math.min(1, rollStick)),
        rudder,
        throttleDelta,
        brake: held.has('Space'),
      };
    },
  };
}
