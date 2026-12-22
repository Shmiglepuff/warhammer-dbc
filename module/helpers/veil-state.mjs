// module/helpers/veil-state.mjs
// Чистые операции чтения/записи состояния Завесы сцены (без UI/Application-зависимостей из apps/veil.mjs).

import { veilTotal } from "../constants/veil.mjs";
import { resolveVeilContainer } from "../constants/scene-nexus.mjs";

export const VEIL_MIN  = -5;
export const VEIL_MAX  = 5;
export const VEIL_FLAG = "veil";

function _currentScene() {
  return globalThis.canvas?.scene ?? globalThis.game?.scenes?.current ?? null;
}

/** Прочитать состояние Завесы сцены (или группы/подгруппы Нексуса). */
export function readVeil(scene = _currentScene(), opts = null) {
  return resolveVeilContainer(scene, opts).read();
}

/** Записать состояние Завесы сцены/группы/подгруппы (только ГМ). */
export async function writeVeil(scene, value, opts = null) {
  if (!scene && !opts?.groupId) {
    globalThis.ui?.notifications?.warn?.("Завеса: нет активной сцены.");
    return;
  }
  if (!globalThis.game?.user?.isGM) return;
  await resolveVeilContainer(scene, opts).write(value);
}

/** Итоговое Истончение Завесы текущей/переданной сцены (с учётом Нексуса). */
export function sceneVeilTotal(scene = _currentScene()) {
  try {
    return veilTotal(readVeil(scene));
  } catch {
    return 0;
  }
}

/**
 * Сдвинуть Завесу сцены на `delta`.
 * Поддерживает обе сигнатуры:
 *   • `veilShift(scene, delta, note?)` — явная сцена;
 *   • `veilShift(delta, note?)` — текущая сцена (совместимость с apps/veil.mjs и API game.warhammerDBC).
 */
export async function veilShift(arg1, arg2 = "", arg3 = "", scope = null) {
  let scene;
  let delta;
  let note;
  if (arg1 && typeof arg1 === "object") {
    scene = arg1;
    delta = Number(arg2 || 0);
    note  = String(arg3 || "Сдвиг завесы");
  } else {
    scene = _currentScene();
    delta = Number(arg1 || 0);
    note  = String(arg2 || "Сдвиг завесы");
  }
  if (!scene || !globalThis.game?.user?.isGM) return;
  const v = readVeil(scene, scope);
  v.manual = (Number(v.manual) || 0) + delta;
  v.log = [{ delta, note, time: Date.now() }, ...(v.log || [])].slice(0, 30);
  await writeVeil(scene, v, scope);
}
