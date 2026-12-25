// module/apps/warp-voyage.mjs
// Симулятор Варп-перехода (Warhammer DBC · Pillar 3A · L4 ApplicationV2).

import { NS, esc } from "../helpers/html.mjs";
import { clamp, formatSigned, applyChatMode, chatMode } from "../helpers/utils.mjs";
import { inStoreQueue } from "../helpers/void-stores.mjs";
import { shipMoraleMaximum } from "../constants/ship.mjs";
import { evalTest } from "../helpers/test.mjs";
import { ensureStyle } from "../helpers/lazy-css.mjs";
import { sceneVeilTotal } from "../helpers/veil-state.mjs";
import { veilNavMod } from "../constants/veil.mjs";
import { decorateCogFrame } from "../sheets/v2/cog-chrome.mjs";
import { logSessionRecapEvent } from "./session-recap.mjs";

export const WARP_VOYAGE_SETTING = "warpVoyageHistory";
export const MAX_VOYAGE_HISTORY = 10;

export const WARP_ROUTE_STABILITY = Object.freeze({
  stable:    Object.freeze({ key: "stable",    label: "Стабильный (+10)",      short: "Стабильный",      navMod:  10, encMod: -15, durMult: 0.75, tone: "ok",     desc: "Освящённая имперская магистраль с устойчивыми эфирными течениями." }),
  known:     Object.freeze({ key: "known",     label: "Известный (±0)",        short: "Известный",       navMod:   0, encMod:   0, durMult: 1,    tone: "norm",   desc: "Разведанный тракт, занесённый в звёздные карты Навис Нобилите." }),
  uncharted: Object.freeze({ key: "uncharted", label: "Неисследованный (−10)", short: "Неисследованный", navMod: -10, encMod:  10, durMult: 1.5,  tone: "warn",   desc: "Редкая или забытая тропа без актуальных ориентиров." }),
  tempest:   Object.freeze({ key: "tempest",   label: "Варп-шторм (−20)",      short: "Штормовой",       navMod: -20, encMod:  20, durMult: 2,    tone: "danger", desc: "Бурные эфирные течения и постоянное давление на Поле Геллера." }),
  rift:      Object.freeze({ key: "rift",      label: "Варп-разлом (−30)",     short: "Разлом",          navMod: -30, encMod:  30, durMult: 2.5,  tone: "crit",   desc: "Окраина Цикатрикс Маледиктум или дикая аномалия Имматериума." })
});
export const WARP_ROUTE_STABILITY_LIST = Object.freeze(Object.values(WARP_ROUTE_STABILITY));

export const ASTRONOMICAN_VISIBILITY = Object.freeze({
  clear:    Object.freeze({ key: "clear",    label: "Ясный Свет (+10)",       short: "Ясный",        navMod:  10, encMod: -5, tone: "ok",   desc: "Свет Золотого Трона чётко ведёт Третий Глаз Навигатора." }),
  obscured: Object.freeze({ key: "obscured", label: "Затуманенный (−10)",     short: "Затуманенный", navMod: -10, encMod: 10, tone: "warn", desc: "Пылевые завесы Имматериума и дальние штормы приглушают маяк." }),
  blind:    Object.freeze({ key: "blind",    label: "Слепая зона (−30)",      short: "Слепая зона",  navMod: -30, encMod: 25, tone: "crit", desc: "Империум Нигилус или тень Разлома — Астрономикон не виден." })
});
export const ASTRONOMICAN_VISIBILITY_LIST = Object.freeze(Object.values(ASTRONOMICAN_VISIBILITY));

export const GELLAR_STRENGTH_PRESETS = Object.freeze([
  Object.freeze({ value: 15,  label: "+15 · Освящённое / Археотех-поле" }),
  Object.freeze({ value: 10,  label: "+10 · Усиленное Поле Геллера" }),
  Object.freeze({ value: 0,   label: "±0 · Штатное Поле Геллера" }),
  Object.freeze({ value: -15, label: "−15 · Нестабильное / Повреждённое" }),
  Object.freeze({ value: -35, label: "−35 · Критический сбой / Без поля" })
]);

export const WARP_ENCOUNTERS_TABLE = Object.freeze([
  Object.freeze({ id: "temporal_surge",      min:  1, max:  10, severity: "ok",     title: "Темпоральное ускорение",          hullDelta:  0, moraleDelta:   3, crewDelta:   0, daysDelta: -2, summary: "Попутное эфирное течение сжимает субъективное время перехода; экипаж воодушевлён." }),
  Object.freeze({ id: "calm_tide",           min: 11, max:  25, severity: "ok",     title: "Спокойное течение Имматериума",   hullDelta:  0, moraleDelta:   0, crewDelta:   0, daysDelta:  0, summary: "Ровный ход через Варп; Поле Геллера держит стабильный контур без перегрузок." }),
  Object.freeze({ id: "phantom_echo",        min: 26, max:  34, severity: "ok",     title: "Призрачный эхо-след",             hullDelta:  0, moraleDelta:  -2, crewDelta:   0, daysDelta:  0, summary: "Ауспики фиксируют фантомные силуэты давно сгинувших флотов за границей поля." }),
  Object.freeze({ id: "warp_whispers",       min: 35, max:  43, severity: "warn",   title: "Шёпоты за переборками",           hullDelta:  0, moraleDelta:  -5, crewDelta:   0, daysDelta:  0, summary: "Навязчивые сны и шёпот Имматериума подтачивают дисциплину на нижних палубах." }),
  Object.freeze({ id: "warp_becalmed",       min: 44, max:  52, severity: "warn",   title: "Варп-отмель (Эфирный штиль)",     hullDelta:  0, moraleDelta:  -3, crewDelta:   0, daysDelta:  3, summary: "Судно вязнет в неподвижном эфире, теряя дни и расходуя корабельные запасы." }),
  Object.freeze({ id: "warp_hallucinations", min: 53, max:  61, severity: "warn",   title: "Варп-галлюцинации",               hullDelta:  0, moraleDelta:  -8, crewDelta:  -2, daysDelta:  0, summary: "Ожившие миражи и паника в жилых отсеках приводят к стычкам и травмам (тест WP+0)." }),
  Object.freeze({ id: "bulkhead_fire",       min: 62, max:  70, severity: "warn",   title: "Эфирное возгорание и перегрузка", hullDelta: -2, moraleDelta:  -4, crewDelta:  -2, daysDelta:  1, summary: "Вспышки варп-пламени и замыкания в технических отсеках требуют экстренной локализации." }),
  Object.freeze({ id: "hull_stress",         min: 71, max:  78, severity: "danger", title: "Напряжение корпуса и Эфирный риф",hullDelta: -4, moraleDelta:  -5, crewDelta:  -3, daysDelta:  1, summary: "Осколки ложной реальности бьют по бронеплитам, деформируя шпангоуты и переборки." }),
  Object.freeze({ id: "gellar_flicker",      min: 79, max:  85, severity: "danger", title: "Мерцание Поля Геллера",           hullDelta: -3, moraleDelta: -10, crewDelta:  -5, daysDelta:  1, summary: "Кратковременный провал защитного контура впускает кошмар Имматериума в трюмы." }),
  Object.freeze({ id: "chrono_eddy",         min: 86, max:  91, severity: "danger", title: "Хроно-воронка и разлом",          hullDelta: -3, moraleDelta:  -8, crewDelta:  -3, daysDelta:  5, summary: "Корабль затягивает в водоворот искажённого времени; судовые хронометры сбиваются." }),
  Object.freeze({ id: "warp_plague",         min: 92, max:  96, severity: "crit",   title: "Эфирная хворь и мятеж палуб",     hullDelta: -2, moraleDelta: -12, crewDelta:  -8, daysDelta:  2, summary: "Вспышка мутагенной заразы и культы отчаяния; абордажные команды зачищают отсеки." }),
  Object.freeze({ id: "daemonic_incursion",  min: 97, max: 100, severity: "crit",   title: "Демоническое вторжение",          hullDelta: -6, moraleDelta: -15, crewDelta: -12, daysDelta:  3, summary: "Прорыв Поля Геллера! Варп-хищники материализуются на палубах — боевая тревога!" })
]);

const ROUTE_KIND_MAP = Object.freeze({
  stable: "stable", main: "stable", highway: "stable",
  known: "known", corridor: "known", standard: "known",
  uncharted: "uncharted", obscure: "uncharted",
  unstable: "tempest", tempest: "tempest", storm: "tempest",
  perilous: "rift", rift: "rift", hazard: "rift"
});
const SEVERITY_LABELS = Object.freeze({ ok: "Штатно", warn: "Осложнение", danger: "Угроза", crit: "Критический прорыв" });

const _makeId = () => globalThis.foundry?.utils?.randomID?.(8) || `wv${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const _cleanText = (v, max = 140) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

function _iterActors(actorsInput = null) {
  const src = actorsInput ?? globalThis.game?.actors;
  if (!src) return [];
  if (Array.isArray(src)) return src;
  if (Array.isArray(src.contents)) return src.contents;
  return typeof src.values === "function" ? [...src.values()] : [...src];
}

function _extractAtlasSlots(atlas) {
  if (!atlas || typeof atlas !== "object" || Array.isArray(atlas)) return [];
  const slots = [{ name: _cleanText(atlas._primaryMeta?.name || atlas.sectors?.[0]?.name || atlas.name || "", 80), slot: atlas }];
  for (const bag of [atlas._extra, atlas.atlases]) {
    if (!bag || typeof bag !== "object" || Array.isArray(bag)) continue;
    for (const [id, extra] of Object.entries(bag)) {
      if (extra && typeof extra === "object") {
        slots.push({ name: _cleanText(extra._meta?.name || extra.sectors?.[0]?.name || extra.name || id, 80), slot: extra });
      }
    }
  }
  return slots;
}

/** Извлекает маршруты и звёздные системы из `sectorAtlas` (одиночный, v3 `_extra` и актёры `starSystem`). */
export function extractSectorRoutes(atlas, actors = null) {
  const actorMap = new Map();
  const sysById = new Map();
  for (const a of _iterActors(actors)) {
    if (!a?.id) continue;
    actorMap.set(a.id, a);
    if (a.type === "starSystem" && a.name) {
      sysById.set(a.id, { id: a.id, name: _cleanText(a.name, 90), sectorName: _cleanText(a.system?.sector || "", 80) });
    }
  }

  const routes = [];
  const seenRoutes = new Set();
  for (const { name: sectorName, slot } of _extractAtlasSlots(atlas)) {
    const localNames = new Map();
    const localCoords = new Map();
    for (const w of (Array.isArray(slot.worlds) ? slot.worlds : [])) {
      if (!w || typeof w !== "object") continue;
      const id = _cleanText(w.id || w.name, 64), nm = _cleanText(w.name || w.id, 90);
      if (!id || !nm) continue;
      localNames.set(id, nm);
      if (Number.isFinite(Number(w.x)) && Number.isFinite(Number(w.y))) localCoords.set(id, [Number(w.x), Number(w.y)]);
      if (!sysById.has(id)) sysById.set(id, { id, name: nm, sectorName });
    }
    if (slot.pos && typeof slot.pos === "object" && !Array.isArray(slot.pos)) {
      for (const [id, pt] of Object.entries(slot.pos)) {
        const nm = _cleanText(actorMap.get(id)?.name || localNames.get(id) || id, 90);
        if (nm) localNames.set(id, nm);
        if (Array.isArray(pt) && Number.isFinite(Number(pt[0])) && Number.isFinite(Number(pt[1]))) {
          localCoords.set(id, [Number(pt[0]), Number(pt[1])]);
        }
        if (id && nm && !sysById.has(id)) sysById.set(id, { id, name: nm, sectorName });
      }
    }
    for (let i = 0; i < (Array.isArray(slot.routes) ? slot.routes.length : 0); i++) {
      const r = slot.routes[i];
      if (!r || typeof r !== "object") continue;
      const isArr = Array.isArray(r);
      const aId = _cleanText(isArr ? r[0] : (r.a ?? r.from ?? r.originId ?? r.origin), 64);
      const bId = _cleanText(isArr ? r[1] : (r.b ?? r.to ?? r.destinationId ?? r.destination), 64);
      if (!aId || !bId) continue;

      const origin = _cleanText((!isArr && r.originName) || localNames.get(aId) || actorMap.get(aId)?.name || aId, 90);
      const destination = _cleanText((!isArr && r.destinationName) || localNames.get(bId) || actorMap.get(bId)?.name || bId, 90);
      const rawKind = isArr ? r[2] : (r.kind ?? r.stability ?? "known");
      const stabilityKey = ROUTE_KIND_MAP[String(rawKind || "").trim().toLowerCase()] || "known";
      const stab = WARP_ROUTE_STABILITY[stabilityKey];

      let baseDays = Number(!isArr ? r.days : NaN);
      if (!Number.isFinite(baseDays) || baseDays < 1) {
        const pA = localCoords.get(aId), pB = localCoords.get(bId);
        baseDays = (pA && pB) ? clamp(Math.round(Math.hypot(pA[0] - pB[0], pA[1] - pB[1]) / 65), 3, 45) : 10;
      } else {
        baseDays = clamp(Math.round(baseDays), 1, 180);
      }
      const dedupKey = `${origin.toLowerCase()}|${destination.toLowerCase()}|${stabilityKey}`;
      if (seenRoutes.has(dedupKey)) continue;
      seenRoutes.add(dedupKey);

      const routeId = _cleanText((!isArr && r.id) || `${sectorName || "sec"}_${aId}_${bId}_${i}`, 80);
      routes.push({
        id: routeId, sectorName, originId: aId, destinationId: bId, origin, destination,
        kind: String(rawKind || "known"), stabilityKey, baseDays,
        note: _cleanText(!isArr ? r.note : "", 160),
        label: `${origin} → ${destination} (${stab.short}, ~${baseDays} дн.${sectorName ? ` · ${sectorName}` : ""})`
      });
    }
  }
  return {
    routes: routes.sort((a, b) => a.label.localeCompare(b.label, "ru")),
    systems: [...sysById.values()].sort((a, b) => a.name.localeCompare(b.name, "ru"))
  };
}

/** Определяет базовый навык Navigation (Warp) персонажа-Навигатора. */
export function resolveNavigatorWarpSkill(navigatorActor) {
  const sys = navigatorActor?.system;
  if (!sys) return 40;
  const navList = Array.isArray(sys.groupSkills?.navigation) ? sys.groupSkills.navigation : [];
  const warpSpec = navList.find(s => /варп|warp/i.test(String(s?.name || s?.spec || ""))) || navList[0];
  if (warpSpec && Number.isFinite(Number(warpSpec.total))) return Number(warpSpec.total);
  if (Number.isFinite(Number(sys.skills?.navigationWarp?.total))) return Number(sys.skills.navigationWarp.total);
  const intTot = Number(sys.characteristics?.int?.total);
  if (Number.isFinite(intTot) && intTot > 0) return intTot;
  const perTot = Number(sys.characteristics?.per?.total);
  return Number.isFinite(perTot) && perTot > 0 ? perTot : 40;
}

/** Оценивает модификатор Поля Геллера по компонентам корабля. */
export function inferShipGellarStrength(shipActor) {
  if (!shipActor) return 0;
  const items = Array.isArray(shipActor.items) ? shipActor.items : [...(shipActor.items?.values?.() ?? [])];
  const gellar = items.find(i => i?.type === "component" && (i.system?.kind === "gellar" || /геллер|gellar/i.test(String(i.name || ""))));
  if (!gellar) return 0;
  const dmg = String(gellar.system?.damage || gellar.system?.status || "").toLowerCase();
  if (dmg === "destroyed" || dmg === "unpowered" || dmg === "off") return -35;
  if (dmg === "damaged" || dmg === "depressurised") return -15;
  const q = String(gellar.system?.quality || "common").toLowerCase();
  return q === "best" ? 10 : q === "good" ? 5 : q === "poor" ? -10 : 0;
}

function _gellarTierFor(gellarStrength, stabilityKey, veilLevel) {
  const risk = (Number(veilLevel) || 0) * 6 - (Number(gellarStrength) || 0)
    + (stabilityKey === "rift" ? 25 : stabilityKey === "tempest" ? 15 : stabilityKey === "uncharted" ? 5 : 0);
  if (gellarStrength <= -30 || risk >= 40) return { key: "critical", label: "Критический риск прорыва", tone: "crit" };
  if (gellarStrength <= -10 || risk >= 20) return { key: "strained", label: "Повышенная нагрузка", tone: "danger" };
  if (risk >= 5) return { key: "watch", label: "Умеренная турбулентность", tone: "warn" };
  return { key: "fortified", label: "Контур стабилен", tone: "ok" };
}

/** Чистый расчёт плана Варп-перехода (Node-тестируемый). */
export function computeWarpVoyagePlan({
  origin = "", destination = "", baseDays = 10, stabilityKey = "known", astronomicanKey = "clear",
  veilLevel = 0, gellarStrength = null, shipActor = null, navigatorActor = null, charted = true
} = {}) {
  const stability = WARP_ROUTE_STABILITY[stabilityKey] || WARP_ROUTE_STABILITY.known;
  const astronomican = ASTRONOMICAN_VISIBILITY[astronomicanKey] || ASTRONOMICAN_VISIBILITY.clear;
  const days = clamp(Math.round(Number(baseDays) || 10), 1, 180);
  const veil = clamp(Math.round(Number(veilLevel) || 0), -5, 10);
  const gellar = (gellarStrength === null || gellarStrength === undefined || gellarStrength === "")
    ? inferShipGellarStrength(shipActor)
    : clamp(Math.round(Number(gellarStrength) || 0), -50, 40);
  const isCharted = Boolean(charted);

  const navigatorBaseSkill = resolveNavigatorWarpSkill(navigatorActor);
  const veilMod = veilNavMod(veil);
  const chartedMod = isCharted ? 0 : -10;
  const shipNavBonus = Number(shipActor?.system?.derived?.crewTalents?.warpNavBonus) || 0;
  const navMod = stability.navMod + astronomican.navMod + veilMod + chartedMod + shipNavBonus;
  const navigatorThreshold = navigatorBaseSkill + navMod;
  const estimatedDays = Math.max(1, Math.round(days * stability.durMult));
  const encounterRolls = clamp(Math.max(1, Math.ceil(days / 5)), 1, 6);
  const encounterShift = stability.encMod + astronomican.encMod + (veil * 5) - gellar;
  const gellarTier = _gellarTierFor(gellar, stability.key, veil);

  const breakdown = [
    { label: "База Навигатора", value: navigatorBaseSkill, signed: String(navigatorBaseSkill) },
    { label: `Маршрут (${stability.short})`, value: stability.navMod, signed: formatSigned(stability.navMod) },
    { label: `Астрономикон (${astronomican.short})`, value: astronomican.navMod, signed: formatSigned(astronomican.navMod) }
  ];
  if (veilMod) breakdown.push({ label: `Завеса (${formatSigned(veil)})`, value: veilMod, signed: formatSigned(veilMod) });
  if (chartedMod) breakdown.push({ label: "Без карт маршрута", value: chartedMod, signed: formatSigned(chartedMod) });
  if (shipNavBonus) breakdown.push({ label: "Бонус корабля/экипажа", value: shipNavBonus, signed: formatSigned(shipNavBonus) });

  return {
    origin: _cleanText(origin, 90) || "Точка отправления",
    destination: _cleanText(destination, 90) || "Точка назначения",
    baseDays: days, stabilityKey: stability.key, stability, astronomicanKey: astronomican.key, astronomican,
    veilLevel: veil, gellarStrength: gellar, charted: isCharted,
    shipId: shipActor?.id || "", shipName: _cleanText(shipActor?.name || "", 90),
    navigatorId: navigatorActor?.id || "", navigatorName: _cleanText(navigatorActor?.name || "", 90) || "Навигатор Дома",
    navigatorBaseSkill, navMod, navigatorThreshold, estimatedDays, encounterRolls, encounterShift, gellarTier, breakdown
  };
}

/** Разрешение единичного Варп-столкновения по таблице из 12 исходов. */
export function resolveWarpEncounter(rollD100, { gellarStrength = 0, veilLevel = 0, extraShift = 0 } = {}) {
  const rawRoll = clamp(Math.round(Number(rollD100) || 1), 1, 100);
  const shift = Math.round((Number(veilLevel) || 0) * 5 - (Number(gellarStrength) || 0) + (Number(extraShift) || 0));
  const effectiveRoll = clamp(rawRoll + shift, 1, 100);
  const row = WARP_ENCOUNTERS_TABLE.find(e => effectiveRoll >= e.min && effectiveRoll <= e.max) || WARP_ENCOUNTERS_TABLE.at(-1);
  return {
    id: row.id, title: row.title, rawRoll, shift, effectiveRoll,
    severity: row.severity, severityLabel: SEVERITY_LABELS[row.severity] || row.severity,
    hullDelta: row.hullDelta, moraleDelta: row.moraleDelta, crewDelta: row.crewDelta, daysDelta: row.daysDelta,
    summary: row.summary
  };
}

function _durationAfterNav(estimatedDays, navTest) {
  const mult = navTest.success
    ? (navTest.deg >= 4 ? 0.5 : navTest.deg === 3 ? 0.65 : navTest.deg === 2 ? 0.8 : 1)
    : Math.min(3, 1 + 0.25 * navTest.deg);
  return Math.max(1, Math.round(estimatedDays * mult));
}

/** Полная симуляция Варп-перехода: Навигация, корректировка срока, серия столкновений и итоги. */
export function simulateWarpVoyage(planInput, { rollFn = null } = {}) {
  const plan = (planInput?.stability && planInput?.astronomican && Number.isFinite(planInput.navigatorThreshold))
    ? planInput : computeWarpVoyagePlan(planInput || {});
  const draw = typeof rollFn === "function"
    ? (sides, tag) => clamp(Math.round(Number(rollFn(sides, tag)) || 1), 1, sides)
    : (sides) => Math.floor(Math.random() * sides) + 1;

  const navRoll = draw(100, "navigation");
  const navEval = evalTest(navRoll, plan.navigatorThreshold);
  const signedDeg = navEval.success ? navEval.deg : -navEval.deg;
  const navAdjustedDays = _durationAfterNav(plan.estimatedDays, navEval);
  const navFailShift = navEval.success ? 0 : Math.min(30, navEval.deg * 5);
  const rollCount = clamp(plan.encounterRolls + (navEval.critFail ? 1 : 0), 1, 6);

  const encounters = [];
  let hullDelta = 0, moraleDelta = 0, crewDelta = 0, encDaysDelta = 0;
  for (let idx = 0; idx < rollCount; idx++) {
    const enc = resolveWarpEncounter(draw(100, `encounter_${idx + 1}`), {
      gellarStrength: plan.gellarStrength, veilLevel: plan.veilLevel,
      extraShift: (plan.stability.encMod || 0) + (plan.astronomican.encMod || 0) + navFailShift
    });
    encounters.push({ index: idx + 1, ...enc });
    hullDelta += enc.hullDelta; moraleDelta += enc.moraleDelta; crewDelta += enc.crewDelta; encDaysDelta += enc.daysDelta;
  }

  const actualDays = Math.max(1, navAdjustedDays + encDaysDelta);
  const daysDelta = actualDays - plan.baseDays;
  let status = "clean", statusLabel = "Чистый Варп-переход", tone = "ok";
  if (encounters.some(e => e.severity === "crit") || hullDelta <= -10 || crewDelta <= -15) {
    status = "catastrophic"; statusLabel = "Катастрофический прорыв Варпа"; tone = "crit";
  } else if (encounters.some(e => e.severity === "danger") || !navEval.success || hullDelta <= -4) {
    status = "perilous"; statusLabel = "Опасный переход с потерями"; tone = "danger";
  } else if (encounters.some(e => e.severity === "warn") || moraleDelta < 0) {
    status = "turbulent"; statusLabel = "Неспокойный переход"; tone = "warn";
  }

  const navLabel = navEval.success
    ? `Курс удержан (+${navEval.deg} СУ${navEval.critSuccess ? ", Крит" : ""})`
    : `Сбой курса (−${navEval.deg} СП${navEval.critFail ? ", Крит-провал" : ""})`;
  const summary = `${plan.origin} → ${plan.destination}: ${actualDays} дн. в Варпе (${statusLabel.toLowerCase()}); Корпус ${formatSigned(hullDelta, { zero: "0" })}, Мораль ${formatSigned(moraleDelta, { zero: "0" })}, Экипаж ${formatSigned(crewDelta, { zero: "0" })}.`;

  return {
    id: _makeId(), timestamp: Date.now(),
    origin: plan.origin, destination: plan.destination,
    shipId: plan.shipId, shipName: plan.shipName, navigatorId: plan.navigatorId, navigatorName: plan.navigatorName,
    stabilityKey: plan.stabilityKey, stabilityLabel: plan.stability.short,
    astronomicanKey: plan.astronomicanKey, astronomicanLabel: plan.astronomican.short,
    veilLevel: plan.veilLevel, gellarStrength: plan.gellarStrength, gellarTier: plan.gellarTier,
    baseDays: plan.baseDays, estimatedDays: plan.estimatedDays, navAdjustedDays, actualDays,
    navigation: {
      roll: navRoll, threshold: plan.navigatorThreshold, navMod: plan.navMod,
      success: navEval.success, deg: navEval.deg, signedDeg,
      critSuccess: navEval.critSuccess, critFail: navEval.critFail, label: navLabel
    },
    encounters, totals: { hullDelta, moraleDelta, crewDelta, daysDelta },
    status, statusLabel, tone, appliedToShip: false, summary
  };
}

/** Чистая XSS-безопасная карточка Варп-перехода для чата. */
export function buildWarpVoyageChatHTML(report) {
  if (!report || typeof report !== "object") return "";
  const nav = report.navigation || {}, tot = report.totals || {};
  const encRows = (report.encounters || []).map(e => {
    const imp = [
      e.hullDelta ? `Корпус ${formatSigned(e.hullDelta)}` : "",
      e.moraleDelta ? `Мораль ${formatSigned(e.moraleDelta)}` : "",
      e.crewDelta ? `Экипаж ${formatSigned(e.crewDelta)}` : "",
      e.daysDelta ? `Дни ${formatSigned(e.daysDelta)}` : ""
    ].filter(Boolean).join(", ");
    return `<div class="wv-chat-enc wv-sev-${esc(e.severity)}"><b>#${Number(e.index) || 1} [${Number(e.effectiveRoll) || 0}] ${esc(e.title)}</b>${imp ? ` <em>(${esc(imp)})</em>` : ""}<div>${esc(e.summary)}</div></div>`;
  }).join("");

  return `<div class="wh-roll-result wh-warp-voyage-card wv-tone-${esc(report.tone || "ok")}">
    <div class="roll-header wv-chat-head">✦ Варп-переход: ${esc(report.origin)} → ${esc(report.destination)}</div>
    <div class="roll-threshold">Корабль: <b>${esc(report.shipName || "Без корабля")}</b> · Навигатор: <b>${esc(report.navigatorName || "—")}</b></div>
    <div class="roll-threshold">Навигация (Варп): <b>${Number(nav.roll) || 0}</b> против <b>${Number(nav.threshold) || 0}</b> · <span class="${nav.success ? "roll-success" : "roll-failure"}">${esc(nav.label || "")}</span></div>
    <div class="roll-outcome"><span class="${report.tone === "ok" ? "roll-success" : "roll-failure"}">${esc(report.statusLabel || "")}</span> · В пути: <b>${Number(report.actualDays) || 1} дн.</b></div>
    <div class="roll-threshold">Потери: Корпус <b>${esc(formatSigned(tot.hullDelta, { zero: "0" }))}</b> · Мораль <b>${esc(formatSigned(tot.moraleDelta, { zero: "0" }))}</b> · Экипаж <b>${esc(formatSigned(tot.crewDelta, { zero: "0" }))}</b></div>
    ${encRows ? `<div class="wv-chat-list">${encRows}</div>` : ""}
  </div>`;
}

// ── Хранилище истории переходов и применение к кораблю ───────────────────────

let _appInstance = null;

export function loadWarpVoyageHistory() {
  try {
    const raw = globalThis.game?.settings?.get?.(NS, WARP_VOYAGE_SETTING);
    return Array.isArray(raw) ? raw.filter(x => x && typeof x === "object").slice(0, MAX_VOYAGE_HISTORY) : [];
  } catch { return []; }
}

export async function saveWarpVoyageHistory(list) {
  if (!globalThis.game?.user?.isGM) return false;
  await globalThis.game.settings.set(NS, WARP_VOYAGE_SETTING, Array.isArray(list) ? list.slice(0, MAX_VOYAGE_HISTORY) : []);
  return true;
}

export async function recordWarpVoyageHistory(report) {
  if (!report || !globalThis.game?.user?.isGM) return loadWarpVoyageHistory();
  const next = [report, ...loadWarpVoyageHistory().filter(r => r.id !== report.id)].slice(0, MAX_VOYAGE_HISTORY);
  await saveWarpVoyageHistory(next);
  return next;
}

export async function applyWarpVoyageToShip(report, shipActor = null) {
  if (!globalThis.game?.user?.isGM) {
    globalThis.ui?.notifications?.warn?.("Применять урон Варп-перехода к кораблю может только Мастер.");
    return { ok: false, reason: "GM only" };
  }
  const ship = shipActor || (report?.shipId ? globalThis.game?.actors?.get?.(report.shipId) : null);
  if (!ship || ship.type !== "ship") {
    globalThis.ui?.notifications?.warn?.("Выберите корабль для применения последствий перехода.");
    return { ok: false, reason: "No ship" };
  }
  if (!report || (report.shipId && ship.id && report.shipId !== ship.id)) {
    globalThis.ui?.notifications?.warn?.("Выбранный корабль не соответствует отчёту о переходе.");
    return { ok: false, reason: "Wrong ship" };
  }
  return inStoreQueue(ship, () => applyVoyageReport(ship, report));
}

async function applyVoyageReport(ship, report) {
  const saved = ship.getFlag?.(NS, "warpVoyageReceipts") ?? ship.flags?.[NS]?.warpVoyageReceipts;
  const receipts = Array.isArray(saved) ? saved : [];
  const alreadyApplied = Boolean(report.appliedToShip) || (report.id && receipts.includes(report.id))
    || (report?.id && loadWarpVoyageHistory().some(r => r.id === report.id && r.appliedToShip));
  if (alreadyApplied) {
    globalThis.ui?.notifications?.info?.("Последствия этого перехода уже применены к кораблю.");
    return { ok: false, reason: "Already applied" };
  }
  const tot = report?.totals || {};
  const curHull = Number(ship.system?.hullIntegrity?.value) || 0;
  const maxHull = Math.max(curHull, Number(ship.system?.derived?.hullIntegrityMax || ship.system?.hullIntegrity?.max) || curHull);
  const nextHull = clamp(curHull + (Number(tot.hullDelta) || 0), 0, maxHull);
  const nextMorale = clamp(Number(ship.system?.crew?.morale ?? 100) + (Number(tot.moraleDelta) || 0), 0, Math.max(0, shipMoraleMaximum(ship.system)));
  const maxPop = Math.max(0, Number(ship.system?.derived?.cpMax ?? 100));
  const nextPop = clamp(Number(ship.system?.crew?.population ?? 100) + (Number(tot.crewDelta) || 0), 0, maxPop);

  // Отметка и последствия попадают на корабль одной операцией. Повтор
  // безопасен даже при сбое последующей записи мировой истории.
  const patch = { "system.hullIntegrity.value": nextHull, "system.crew.morale": nextMorale, "system.crew.population": nextPop };
  if (report.id) patch[`flags.${NS}.warpVoyageReceipts`] = [...receipts.slice(1 - MAX_VOYAGE_HISTORY), report.id];
  const updated = await ship.update(patch);
  if (updated === null || (!updated && ship._source)) {
    globalThis.ui?.notifications?.warn?.("Изменения корабля отменены. Переход можно применить повторно.");
    return { ok: false, reason: "Update cancelled" };
  }
  if (report && typeof report === "object" && !Object.isFrozen(report)) report.appliedToShip = true;
  await saveWarpVoyageHistory(loadWarpVoyageHistory().map(r => (r.id === report?.id ? { ...r, appliedToShip: true } : r)));
  globalThis.ui?.notifications?.info?.(`Корабль «${ship.name}» обновлён: HI ${nextHull}, Мораль ${nextMorale}, Экипаж ${nextPop}%.`);
  return { ok: true, hull: nextHull, morale: nextMorale, population: nextPop };
}

export function registerWarpVoyage() {
  if (typeof globalThis.game?.settings?.register === "function" && !globalThis.game.settings.settings?.has?.("warhammer-dbc.warpVoyageHistory")) {
    globalThis.game.settings.register("warhammer-dbc", "warpVoyageHistory", {
      name: "Журнал Варп-переходов",
      hint: "История последних 10 симулированных Варп-переходов кампании.",
      scope: "world", config: false, type: Array, default: [],
      onChange: () => { if (_appInstance?.rendered) _appInstance.render(); }
    });
  }
  return true;
}

export function openWarpVoyage(options = {}) {
  if (!_appInstance) _appInstance = new WarpVoyageApp(options);
  _appInstance.render({ force: true });
  return _appInstance;
}

// ── Reliquary ApplicationV2 ──────────────────────────────────────────────────

const _api = globalThis.foundry?.applications?.api || {};
const BaseApp = (_api.ApplicationV2 && _api.HandlebarsApplicationMixin)
  ? _api.HandlebarsApplicationMixin(_api.ApplicationV2) : class {};

export class WarpVoyageApp extends BaseApp {
  static DEFAULT_OPTIONS = {
    id: "wh-warp-voyage",
    classes: ["warhammer-dbc", "wh-cog", "wh-holo", "wh-warp-voyage"],
    window: { title: "Симулятор Варп-перехода", resizable: true, icon: "fa-solid fa-hurricane" },
    position: { width: 1020, height: 740 }
  };
  static PARTS = { main: { template: "systems/warhammer-dbc/templates/apps/warp-voyage.hbs" } };

  constructor(options = {}) {
    super(options);
    this._form = {
      shipId: "", navigatorId: "", routeId: "", origin: "Точка Мандевиля", destination: "Дальняя система",
      baseDays: 10, stabilityKey: "known", astronomicanKey: "clear", veilLevel: sceneVeilTotal(), gellarStrength: 0, charted: true
    };
    this._selectedReportId = "";
    this._lastReport = null;
    this._busy = false;
    this._abort = null;
  }

  _listActorsByType(type) {
    const isGM = Boolean(globalThis.game?.user?.isGM);
    return _iterActors()
      .filter(a => a?.type === type && (isGM || a.isOwner || a.hasPlayerOwner || a.system?.shipRelation === "player"))
      .sort((a, b) => String(a.name || "").localeCompare(String(b.name || ""), "ru"));
  }

  async _prepareContext() {
    await ensureStyle("warp-voyage");
    const isGM = Boolean(globalThis.game?.user?.isGM);
    const ships = this._listActorsByType("ship");
    const navs = this._listActorsByType("character");
    if (this._form.shipId && !ships.some(s => s.id === this._form.shipId)) this._form.shipId = "";
    if (!this._form.shipId && ships.length) this._form.shipId = ships[0].id;
    if (this._form.navigatorId && !navs.some(n => n.id === this._form.navigatorId)) this._form.navigatorId = "";

    const shipActor = ships.find(s => s.id === this._form.shipId) || null;
    const navigatorActor = navs.find(n => n.id === this._form.navigatorId) || null;
    let atlasRaw = null;
    try { atlasRaw = globalThis.game?.settings?.get?.(NS, "sectorAtlas") || null; } catch { atlasRaw = null; }
    const sectorData = extractSectorRoutes(atlasRaw);
    const plan = computeWarpVoyagePlan({ ...this._form, shipActor, navigatorActor });
    const history = loadWarpVoyageHistory();
    const activeReport = (this._selectedReportId && history.find(h => h.id === this._selectedReportId))
      || (this._lastReport && history.find(h => h.id === this._lastReport.id))
      || this._lastReport || history[0] || null;

    const viewReport = activeReport ? {
      ...activeReport,
      hullSigned: formatSigned(activeReport.totals?.hullDelta, { zero: "0" }),
      moraleSigned: formatSigned(activeReport.totals?.moraleDelta, { zero: "0" }),
      crewSigned: formatSigned(activeReport.totals?.crewDelta, { zero: "0" }),
      daysSigned: formatSigned(activeReport.totals?.daysDelta, { zero: "0" }),
      canApplyShip: Boolean(isGM && !activeReport.appliedToShip && (activeReport.shipId || shipActor)),
      encounters: (activeReport.encounters || []).map(e => ({
        ...e, shiftSigned: formatSigned(e.shift, { zero: "0" }),
        hullSigned: e.hullDelta ? formatSigned(e.hullDelta) : "", moraleSigned: e.moraleDelta ? formatSigned(e.moraleDelta) : "",
        crewSigned: e.crewDelta ? formatSigned(e.crewDelta) : "", daysSigned: e.daysDelta ? formatSigned(e.daysDelta) : ""
      }))
    } : null;

    return {
      isGM, form: this._form,
      plan: { ...plan, navModSigned: formatSigned(plan.navMod), encShiftSigned: formatSigned(plan.encounterShift, { zero: "0" }) },
      ships: ships.map(s => ({ id: s.id, name: s.name, selected: s.id === this._form.shipId, hi: Number(s.system?.hullIntegrity?.value) || 0, morale: Number(s.system?.crew?.morale ?? 100) })),
      navigators: navs.map(n => ({ id: n.id, name: n.name, selected: n.id === this._form.navigatorId, skill: resolveNavigatorWarpSkill(n) })),
      sectorRoutes: sectorData.routes.map(r => ({ ...r, selected: r.id === this._form.routeId })),
      sectorSystems: sectorData.systems,
      stabilities: WARP_ROUTE_STABILITY_LIST.map(s => ({ ...s, selected: s.key === this._form.stabilityKey })),
      astronomicans: ASTRONOMICAN_VISIBILITY_LIST.map(a => ({ ...a, selected: a.key === this._form.astronomicanKey })),
      gellarPresets: GELLAR_STRENGTH_PRESETS.map(g => ({ ...g, selected: g.value === Number(this._form.gellarStrength) })),
      report: viewReport,
      history: history.map(h => ({ id: h.id, route: `${h.origin} → ${h.destination}`, days: h.actualDays, tone: h.tone || "ok", statusLabel: h.statusLabel || "", selected: activeReport?.id === h.id }))
    };
  }

  async _runVoyage() {
    const shipActor = this._listActorsByType("ship").find(s => s.id === this._form.shipId) || null;
    const navigatorActor = this._listActorsByType("character").find(n => n.id === this._form.navigatorId) || null;
    const plan = computeWarpVoyagePlan({ ...this._form, shipActor, navigatorActor });
    const preRolled = [];
    if (typeof globalThis.Roll === "function") {
      for (let i = 0; i < 8; i++) preRolled.push((await new globalThis.Roll("1d100").evaluate()).total);
    }
    let cursor = 0;
    const report = simulateWarpVoyage(plan, { rollFn: preRolled.length ? () => preRolled[cursor++ % preRolled.length] : null });
    this._lastReport = report;
    this._selectedReportId = report.id;
    if (globalThis.game?.user?.isGM) await recordWarpVoyageHistory(report);
    this.render();
  }

  async _postReportToChat(report) {
    if (!report || !globalThis.ChatMessage?.create) return;
    await globalThis.ChatMessage.create(applyChatMode({ speaker: { alias: "Варп-Навигация" }, content: buildWarpVoyageChatHTML(report) }, chatMode()));
    globalThis.ui?.notifications?.info?.("Отчёт о Варп-переходе отправлен в чат.");
  }

  async _sendReportToRecap(report) {
    if (!report) return;
    if (!globalThis.game?.user?.isGM) { globalThis.ui?.notifications?.warn?.("Записывать события в Летопись сессии может только Мастер."); return; }
    await logSessionRecapEvent({
      category: "travel", title: `Варп-переход: ${report.origin} → ${report.destination}`,
      detail: report.summary, actorName: report.shipName || report.navigatorName || "", ts: Date.now()
    });
    globalThis.ui?.notifications?.info?.("Переход записан в Летопись сессии.");
  }

  _activeReport() {
    const history = loadWarpVoyageHistory();
    return (this._selectedReportId && history.find(h => h.id === this._selectedReportId)) || this._lastReport || history[0] || null;
  }

  _onRender(context, options) {
    super._onRender?.(context, options);
    decorateCogFrame(this.element);
    const root = this.element?.querySelector?.(".wv-root");
    if (!root) return;
    this._abort?.abort();
    this._abort = new AbortController();
    const sig = { signal: this._abort.signal };

    root.addEventListener("change", (ev) => {
      const el = ev.target, field = el?.dataset?.wvField;
      if (!field) return;
      if (field === "routeId") {
        this._form.routeId = el.value;
        let atlasRaw = null;
        try { atlasRaw = globalThis.game?.settings?.get?.(NS, "sectorAtlas") || null; } catch { atlasRaw = null; }
        const hit = extractSectorRoutes(atlasRaw).routes.find(r => r.id === el.value);
        if (hit) Object.assign(this._form, { origin: hit.origin, destination: hit.destination, stabilityKey: hit.stabilityKey, baseDays: hit.baseDays });
      } else if (field === "shipId") {
        this._form.shipId = el.value;
        const ship = this._listActorsByType("ship").find(s => s.id === el.value);
        if (ship) this._form.gellarStrength = inferShipGellarStrength(ship);
      } else if (field === "charted") this._form.charted = Boolean(el.checked);
      else if (field === "baseDays" || field === "veilLevel" || field === "gellarStrength") this._form[field] = Number(el.value) || 0;
      else this._form[field] = String(el.value || "");
      this.render();
    }, sig);

    root.addEventListener("click", (ev) => {
      const btn = ev.target?.closest?.("button"), act = btn?.dataset?.wvAct;
      if (!btn || btn.disabled || this._busy || !act) return;
      if (act === "pick-history") { this._selectedReportId = btn.dataset.reportId || ""; this.render(); return; }
      this._busy = true;
      const done = () => { this._busy = false; };
      const onErr = (err) => { console.error("warhammer-dbc | WarpVoyageApp:", err); globalThis.ui?.notifications?.error?.(`Варп-переход: ${err?.message || "ошибка"}`); };
      if (act === "simulate") this._runVoyage().catch(onErr).finally(done);
      else if (act === "apply-ship") {
        const rep = this._activeReport();
        const ship = this._listActorsByType("ship").find(s => s.id === (rep?.shipId || this._form.shipId)) || null;
        applyWarpVoyageToShip(rep, ship).then(res => {
          if (res?.ok && this._lastReport?.id === rep?.id) this._lastReport = { ...this._lastReport, appliedToShip: true };
          this.render();
        }).catch(onErr).finally(done);
      } else if (act === "post-chat") this._postReportToChat(this._activeReport()).catch(onErr).finally(done);
      else if (act === "post-recap") this._sendReportToRecap(this._activeReport()).catch(onErr).finally(done);
      else if (act === "clear-history") saveWarpVoyageHistory([]).then(() => { this._lastReport = null; this._selectedReportId = ""; this.render(); }).catch(onErr).finally(done);
      else done();
    }, sig);
  }

  _onClose(options) { this._abort?.abort(); this._abort = null; return super._onClose?.(options); }
}
