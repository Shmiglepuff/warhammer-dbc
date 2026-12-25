// Камера Картографа. Управление не зависит от раскладки, автоповтора и анимаций сцены.
const fallback = { w:"KeyW", ц:"KeyW", a:"KeyA", ф:"KeyA", s:"KeyS", ы:"KeyS", d:"KeyD", в:"KeyD" };
const codeOf = ev => ev.code && ev.code !== "Unidentified" ? ev.code : fallback[ev.key?.toLowerCase()] || ev.key;
const typing = el => el?.isContentEditable || el?.closest?.("input, textarea, select, [contenteditable], [role=textbox]");
const blocked = () => document.hidden || typing(document.activeElement)
  || document.querySelector("dialog[open], .application.dialog, #context-menu, #wh-select-popup.is-open");
const keys = new Set(["KeyW","KeyA","KeyS","KeyD","PageUp","PageDown","ArrowLeft","ArrowRight","ArrowUp","ArrowDown"]);

export function flightVector(held, fast) {
  const has = (a,b) => Number(held.has(a) || held.has(b));
  const right = has("KeyD","ArrowRight") - has("KeyA","ArrowLeft");
  const forward = has("KeyW","ArrowUp") - has("KeyS","ArrowDown");
  const up = Number(held.has("PageUp")) - Number(held.has("PageDown"));
  const length = Math.hypot(right, forward, up);
  if (!length) return null;
  const scale = (fast ? 2.7 : 1) / length;
  return { right: right * scale, forward: forward * scale, up: up * scale };
}

export function flightDelta(cam, axis, distance) {
  const yaw = cam.plan ? 0 : cam.yaw;
  const co = Math.cos(yaw), si = Math.sin(yaw);
  return {
    x: (axis.right * co - axis.forward * si) * distance,
    z: -(axis.right * si + axis.forward * co) * distance,
    y: axis.up * distance
  };
}

export function flyCamera(cam, axis, dt, diorama = false) {
  const delta = flightDelta(cam, axis, Math.max(7, cam.dist * .8) * dt);
  cam.cancelFly?.();
  cam.stopMomentum?.();
  if (diorama) {
    cam.fly = null;
    cam.autoRotate = false;
    cam.zoomAnchor = null;
    cam.targetDist = cam.dist;
  }
  const bound = (x, max) => diorama ? Math.max(-max, Math.min(max, x)) : x;
  cam.tx = bound(cam.tx + delta.x, 85);
  cam.tz = bound(cam.tz + delta.z, 85);
  cam.ty = bound(cam.ty + delta.y, 55);
  cam.updateMatrices();
  cam.dirty = true;
}

// scope меняется при переходе в другую карту. Захватываем только клавиши текущего вида
// до обработчиков Foundry, чтобы во время полёта не перемещались выбранные токены.
export function wireMapFlight(scope, move, accepts, signal = null) {
  const held = new Set();
  let active, frame = 0, last = 0, fast = false, disposed = false;
  function reset() {
    held.clear();
    active = null;
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
  }
  function tick(now) {
    frame = 0;
    if (disposed || active !== scope() || blocked()) return reset();
    for (const code of held) if (!accepts(code)) return reset();
    const dt = Math.min(.075, Math.max(0, now - last) / 1000);
    last = Math.max(last, now);
    const axis = flightVector(held, fast);
    if (dt && axis) move(axis, dt);
    if (held.size) frame = requestAnimationFrame(tick);
  }
  function keydown(ev) {
    if (disposed) return;
    if (ev.ctrlKey || ev.metaKey || ev.altKey || ev.isComposing) return reset();
    fast = ev.shiftKey;
    const code = codeOf(ev);
    if (!keys.has(code) || ev.defaultPrevented || typing(ev.target)) return;
    const next = scope();
    if (!next || blocked() || !accepts(code)) return;
    ev.preventDefault();
    ev.stopImmediatePropagation();
    if (ev.repeat) return;
    if (active !== next) reset();
    active = next;
    held.add(code);
    if (!frame) {
      // Даже короткое нажатие между двумя кадрами даёт один шаг.
      last = performance.now() + 1000 / 60;
      move(flightVector(held, fast), 1 / 60);
      frame = requestAnimationFrame(tick);
    }
  }
  function keyup(ev) {
    if (disposed) return;
    fast = ev.shiftKey;
    if (!held.delete(codeOf(ev))) return;
    ev.preventDefault();
    ev.stopImmediatePropagation();
    if (!held.size) reset();
  }
  function focusin(ev) {
    if (typing(ev.target)) reset();
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    reset();
    window.removeEventListener?.("keydown", keydown, true);
    window.removeEventListener?.("keyup", keyup, true);
    window.removeEventListener?.("blur", reset);
    window.removeEventListener?.("focusin", focusin, true);
    document.removeEventListener?.("visibilitychange", reset);
  }
  if (signal?.aborted) {
    disposed = true;
    return dispose;
  }
  window.addEventListener("keydown", keydown, true);
  window.addEventListener("keyup", keyup, true);
  window.addEventListener("blur", reset);
  window.addEventListener("focusin", focusin, true);
  document.addEventListener("visibilitychange", reset);
  signal?.addEventListener?.("abort", dispose, { once: true });
  return dispose;
}
