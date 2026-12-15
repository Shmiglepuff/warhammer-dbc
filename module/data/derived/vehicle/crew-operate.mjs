// module/data/derived/vehicle/crew-operate.mjs
// Разрешение экипажа техники и вычисление навыка Operate водителя/пилота.

import { safeUuidSync } from "../../../helpers/actor-resolve.mjs";

/**
 * Подобрать документ актёра-члена экипажа по записи места (station) без зависимости
 * от браузера: поддерживает Foundry `safeUuidSync`, `game.actors.get()`, массив моков
 * и прямую ссылку `station.actor`.
 */
export function resolveStationActor(station) {
  if (!station || typeof station !== "object") return null;
  if (station.actor && typeof station.actor === "object") return station.actor;
  const uuid = String(station.uuid || station.actorUuid || "").trim();
  const id   = String(station.actorId || (uuid.startsWith("Actor.") ? uuid.slice(6) : "")).trim();
  let doc = uuid ? safeUuidSync(uuid) : null;
  const actors = globalThis.game?.actors;
  if (!doc && id && actors) {
    if (typeof actors.get === "function") {
      doc = actors.get(id) ?? null;
    } else if (Array.isArray(actors)) {
      doc = actors.find(a => a?.id === id) ?? null;
    }
  }
  if (!doc && uuid && actors) {
    const list = Array.isArray(actors)
      ? actors
      : (Array.isArray(actors.contents) ? actors.contents : [...(actors.values?.() ?? [])]);
    doc = list.find(a => a?.uuid === uuid) ?? null;
  }
  return doc?.actor ?? doc ?? null;
}

const CHASSIS_OPERATE_RE = Object.freeze({
  plane:   /aeronaut|авиа|самол|воздуш|летат/i,
  skimmer: /skimmer|скиммер|aeronaut|авиа|surface|поверхн/i,
  walker:  /walker|шагоход|surface|поверхн/i,
  tracked: /surface|назем|поверхн|тяж|танк/i,
  wheeled: /surface|назем|поверхн|кол[её]с/i
});

/**
 * Прочитать итоговое значение навыка Operate (Управление) у посаженного водителя/пилота.
 * Возвращает число либо null, если навык/актёр недоступны.
 */
export function readDriverOperateTotal(driverActor, chassisType, eldarWalker = false) {
  if (!driverActor?.system) return null;
  const sys = driverActor.system;
  const grp = sys.groupSkills?.operate;
  if (Array.isArray(grp) && grp.length) {
    const prefRe = CHASSIS_OPERATE_RE[chassisType] || null;
    const totals = grp
      .map(e => ({ name: String(e?.specialty || e?.name || e?.spec || ""), total: Number(e?.total) }))
      .filter(e => Number.isFinite(e.total));
    if (totals.length) {
      const matched = prefRe ? totals.filter(e => prefRe.test(e.name)) : [];
      const pool = matched.length ? matched : totals;
      return Math.max(...pool.map(e => e.total));
    }
  }
  if (sys.skills?.operate?.total !== undefined && Number.isFinite(Number(sys.skills.operate.total))) {
    return Number(sys.skills.operate.total);
  }
  const agTot = Number(sys.characteristics?.ag?.total);
  const perTot = Number(sys.characteristics?.per?.total);
  if (eldarWalker && Number.isFinite(perTot) && perTot > 0) {
    const bestChar = Number.isFinite(agTot) ? Math.max(agTot, perTot) : perTot;
    return Math.max(0, bestChar - 20);
  }
  if (Number.isFinite(agTot) && agTot > 0) {
    return Math.max(0, agTot - 20);
  }
  return null;
}
