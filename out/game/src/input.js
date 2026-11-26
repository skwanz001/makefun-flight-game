// Keyboard and mouse, read as one stick. Arrows or WASD fly the plane, Shift and
// Ctrl work the throttle, Space is the airbrake, and the mouse steers toward the
// pointer while its wheel works the throttle. Enter confirms, P pauses, M mutes.
import { FIELD } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;
export const ACTION_RESTART = 8;

export function createInput(canvas) {
  const keys = new Set();
  let actions = 0;
  let mouseX = FIELD.width / 2;
  let mouseActive = false;
  let wheelThrottle = 0;

  function keyDown(event) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(event.key)) event.preventDefault();
    if (event.repeat) return;
    keys.add(event.key.length === 1 ? event.key.toLowerCase() : event.key);
    if (event.key === 'Enter' || event.key === ' ') actions |= ACTION_CONFIRM;
    if (event.key === 'p' || event.key === 'P' || event.key === 'Escape') actions |= ACTION_PAUSE;
    if (event.key === 'm' || event.key === 'M') actions |= ACTION_MUTE;
    if (event.key === 'r' || event.key === 'R') actions |= ACTION_RESTART;
  }
  function keyUp(event) {
    keys.delete(event.key.length === 1 ? event.key.toLowerCase() : event.key);
  }
  function mouseMove(event) {
    const rect = canvas.getBoundingClientRect();
    mouseX = ((event.clientX - rect.left) / rect.width) * FIELD.width;
    mouseActive = true;
  }
  function mouseLeave() {
    mouseActive = false;
  }
  function wheel(event) {
    event.preventDefault();
    wheelThrottle += event.deltaY < 0 ? 0.08 : -0.08;
  }
  function click() {
    actions |= ACTION_CONFIRM;
  }

  window.addEventListener('keydown', keyDown);
  window.addEventListener('keyup', keyUp);
  canvas.addEventListener('mousemove', mouseMove);
  canvas.addEventListener('mouseleave', mouseLeave);
  canvas.addEventListener('wheel', wheel, { passive: false });
  canvas.addEventListener('click', click);

  const held = (...names) => names.some((name) => keys.has(name));

  return {
    /** The stick for this frame: bank and pitch -1..1, throttle -1..1, brake. */
    stick() {
      let bank = 0;
      let pitch = 0;
      if (held('ArrowLeft', 'a')) bank -= 1;
      if (held('ArrowRight', 'd')) bank += 1;
      if (held('ArrowUp', 'w')) pitch += 1;
      if (held('ArrowDown', 's')) pitch -= 1;
      if (mouseActive && !held('ArrowLeft', 'ArrowRight', 'a', 'd')) {
        const offset = (mouseX - FIELD.width / 2) / (FIELD.width / 2);
        if (Math.abs(offset) > 0.06) bank = Math.max(-1, Math.min(1, offset * 1.4));
      }
      let throttle = 0;
      if (held('Shift')) throttle += 1;
      if (held('Control')) throttle -= 1;
      if (wheelThrottle !== 0) {
        throttle += wheelThrottle;
        wheelThrottle = 0;
      }
      return { bank, pitch, throttle, brake: held(' ') };
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
