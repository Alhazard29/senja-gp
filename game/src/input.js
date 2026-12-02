// Keyboard and mouse input. Arrows / WASD drive; P pauses; M mutes.
// The on-screen pedals and steering pads are real buttons too, so the
// game is playable with the mouse alone.
export function makeInput() {
  const keys = new Set();
  const state = {
    up: false,
    down: false,
    left: false,
    right: false,
    pausePressed: false,
    mutePressed: false,
    anyPressed: false,
  };

  const keyMap = {
    ArrowUp: 'up',
    KeyW: 'up',
    ArrowDown: 'down',
    KeyS: 'down',
    ArrowLeft: 'left',
    KeyA: 'left',
    ArrowRight: 'right',
    KeyD: 'right',
  };

  function refresh() {
    state.up = keys.has('up');
    state.down = keys.has('down');
    state.left = keys.has('left');
    state.right = keys.has('right');
  }

  window.addEventListener('keydown', (e) => {
    if (keyMap[e.code]) {
      keys.add(keyMap[e.code]);
      e.preventDefault();
    }
    if (e.code === 'KeyP') state.pausePressed = true;
    if (e.code === 'KeyM') state.mutePressed = true;
    if (e.code === 'Enter' || e.code === 'Space') state.anyPressed = true;
  });
  window.addEventListener('keyup', (e) => {
    if (keyMap[e.code]) {
      keys.delete(keyMap[e.code]);
      e.preventDefault();
    }
    refresh();
  });
  window.addEventListener('blur', () => {
    keys.clear();
    refresh();
  });

  // Mouse / touch pedals: hold to drive, release to lift off.
  function bindHold(id, name) {
    const el = document.getElementById(id);
    if (!el) return;
    const on = (e) => {
      e.preventDefault();
      keys.add(name);
      refresh();
    };
    const off = (e) => {
      e.preventDefault();
      keys.delete(name);
      refresh();
    };
    el.addEventListener('pointerdown', on);
    el.addEventListener('pointerup', off);
    el.addEventListener('pointerleave', off);
    el.addEventListener('pointercancel', off);
  }
  bindHold('pedal-gas', 'up');
  bindHold('pedal-brake', 'down');
  bindHold('steer-left', 'left');
  bindHold('steer-right', 'right');

  return {
    state,
    // One frame of driving input: throttle/brake 0..1, steer -1..1.
    drive() {
      return {
        throttle: state.up ? 1 : 0,
        brake: state.down ? 1 : 0,
        steer: (state.left ? -1 : 0) + (state.right ? 1 : 0),
      };
    },
    consumePause() {
      const v = state.pausePressed;
      state.pausePressed = false;
      return v;
    },
    consumeMute() {
      const v = state.mutePressed;
      state.mutePressed = false;
      return v;
    },
    consumeAny() {
      const v = state.anyPressed;
      state.anyPressed = false;
      return v;
    },
  };
}
