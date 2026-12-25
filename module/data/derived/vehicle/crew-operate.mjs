// module/data/derived/vehicle/crew-operate.mjs
// Разрешение экипажа техники, вычисление навыка Operate, талантов экипажа и совместимости с чертой Legion.

import { safeUuidSync } from "../../../helpers/actor-resolve.mjs";
import { resolveVehicleCrewTalents } from "../../../constants/vehicle-crew-talents.mjs";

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

/**
 * Собрать всех посаженных членов экипажа машины в массив `{ role, actor }`.
 * Поддерживает `system.stations` и прямые ссылки (driver/pilot/gunner/commander/dreadnought.pilot).
 */
export function collectVehicleCrewEntries(actor, system = actor?.system) {
  const sys = system || {};
  const entries = [];
  const seen = new Set();

  const pushEntry = (role, resolvedActor, nameFallback = "") => {
    if (!resolvedActor || resolvedActor === actor) return;
    const key = `${role}:${resolvedActor.uuid || resolvedActor.id || resolvedActor.name || ""}`;
    if (seen.has(key)) return;
    seen.add(key);
    entries.push({ role, actor: resolvedActor, name: resolvedActor.name || nameFallback });
  };

  const stations = Array.isArray(sys.stations) ? sys.stations : [];
  for (const st of stations) {
    if (!st) continue;
    const resolved = resolveStationActor(st);
    if (resolved) pushEntry(String(st.role || "crew"), resolved, st.name || "");
  }

  for (const directRole of ["driver", "pilot", "gunner", "commander"]) {
    const val = sys[directRole];
    if (val && typeof val === "object") {
      const resolved = resolveStationActor(val) || (val.system ? val : null);
      if (resolved) pushEntry(directRole, resolved);
    }
  }
  if (sys.dreadnought?.pilot && typeof sys.dreadnought.pilot === "object") {
    const resolved = resolveStationActor(sys.dreadnought.pilot) || (sys.dreadnought.pilot.system ? sys.dreadnought.pilot : null);
    if (resolved) pushEntry("dreadnought", resolved);
  }

  return entries;
}

/**
 * Вычислить агрегированные модификаторы всех талантов посаженного экипажа и пилота Дредноута.
 */
export function getVehicleCrewTalents(actor, system = actor?.system, vehicleState = null) {
  const entries = collectVehicleCrewEntries(actor, system);
  return resolveVehicleCrewTalents(entries, vehicleState);
}

/**
 * Проверить совместимость водителя/пилота с чертой «Легион / Legion».
 * Канон: персонажи с Размером < 1 и S.b < 8 получают −20 к управлению; Астартес получают синергию.
 */
export function evaluateLegionCrewCompatibility(driverActor, tf) {
  if (!tf?.legion) {
    return { active: false, isAstartes: false, synergy: false, penalty: 0, note: "" };
  }
  if (!driverActor?.system) {
    return { active: true, isAstartes: false, synergy: false, penalty: 0, note: "Легион: техника создана для Космодесантников (не-Астартес с Размером < 1 и S.b < 8 получают −20)." };
  }
  const ds = driverActor.system;
  const race = String(ds.race || "").toLowerCase();
  const isAstartes = race === "astartes"
    || Boolean(ds.geneSeed?.legion)
    || /астартес|astartes|космодесант|space\s+marine/i.test(`${race} ${ds.species || ""} ${driverActor.name || ""}`);
  if (isAstartes) {
    return {
      active: true,
      isAstartes: true,
      synergy: true,
      penalty: 0,
      note: "Легион: синергия с экипажем Астартес (уверенное управление, иммунитет к Страху/Подавлению экипажа)."
    };
  }
  const size = Number(ds.sizeTotal ?? ds.size ?? 0) || 0;
  const sChar = ds.characteristics?.s || {};
  const sb = Number(sChar.bonus) || (Math.floor((Number(sChar.total ?? sChar.base) || 0) / 10) + (Number(sChar.unnatural) || 0));
  if (size < 1 && sb < 8) {
    return {
      active: true,
      isAstartes: false,
      synergy: false,
      penalty: -20,
      note: `Легион: ${driverActor.name || "водитель"} (Размер ${size}, S.b ${sb}) не Астартес — штраф −20 на управление.`
    };
  }
  return { active: true, isAstartes: false, synergy: false, penalty: 0, note: "Легион: экипаж соответствует габаритам/силе управления." };
}
