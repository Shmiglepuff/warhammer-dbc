// module/combat/void-psychic-runtime.mjs
// ════════════════════════════════════════════════════════════════════════
//  Полная автоматизация всех 18/18 Корабельных Психотехник
//  (VOID_PSYCHIC[0..17], Книга Пустоты v.2, с. 184–185).
//  Хранит активные состояния и временные щиты в `flags.warhammer-dbc.voidPsychic`.
//  Строго L3 (combat): импортирует только constants/ и helpers/.
// ════════════════════════════════════════════════════════════════════════

import { VOID_PSYCHIC } from "../constants/void-psychic.mjs";
import { resolveShipCrewTalents } from "../constants/void-crew-talents.mjs";
import { shipMoraleMaximum } from "../constants/ship.mjs";
import { evalTest } from "../helpers/test.mjs";
import { esc } from "../helpers/html.mjs";
import { chatMode, applyChatMode } from "../helpers/utils.mjs";
import { WhDialog as Dialog } from "../helpers/dialog.mjs";
import { resolveActor } from "../helpers/actor-resolve.mjs";
import {
  appendShipDamageLog,
  isStatusDamagedFlag,
  normalizeCompartmentStatus,
  pickCritCompartment
} from "../helpers/ship-damage.mjs";
import { summarizeBridgeEffectModifiers } from "./void-bridge-orders.mjs";

const FLAG_NS = "warhammer-dbc";
const FLAG_KEY = "voidPsychic";

/** Канонические 18 ключей корабельных психотехник (соответствуют VOID_PSYCHIC[0..17]). */
const TECHNIQUE_META = [
  { key: "abjureTheVessel",      limit: "",          needsTarget: true,  descShort: "Вычитает СУ из чужой корабельной психотехники (≤0 → отмена)." },
  { key: "astropathicJamming",   limit: "",          needsTarget: false, descShort: "Зона помех астропатии радиусом СУ ПЕ (Aegis of Will исключает союзников)." },
  { key: "seekThePeer",          limit: "",          needsTarget: true,  descShort: "Обнаруживает сильнейшего псайкера на корабле в пределах P.b + СУ ПЕ." },
  { key: "blackMark",            limit: "",          needsTarget: true,  descShort: "При абордаже врага наносит его кораблю 1d5 + СУ урона CM." },
  { key: "theTiesThatBind",      limit: "",          needsTarget: false, descShort: "+5×⌊СУ/3⌋ к одному Длительному Действию экипажа до конца след. СР." },
  { key: "unseenStandard",       limit: "",          needsTarget: false, descShort: "+10×min(P.b, ⌊СУ/2⌋) к «Ударил-отступил» (вдвое меньше для Абордажа)." },
  { key: "maskOfTheVoid",        limit: "round",     needsTarget: true,  descShort: "Враг в 2×эPR ПЕ получает −5×СУ к BS по этому кораблю в след. СХ." },
  { key: "unnaturalResolve",     limit: "encounter", needsTarget: false, descShort: "Восстанавливает кораблю 1d5 + СУ CM (1 раз за встречу)." },
  { key: "controlTheWeakMind",   limit: "",          needsTarget: true,  descShort: "Выбранное орудие врага (в СУ ПЕ) немедленно стреляет в пустоту и пропускает след. СХ." },
  { key: "darkLabyrinth",        limit: "",          needsTarget: false, descShort: "Тенебро-лабиринт на борту на 1 + СУ СХ (+20 защиты от абордажа/налёта)." },
  { key: "diviningTheWay",       limit: "combat",    needsTarget: false, descShort: "+1d5 Успехов к следующему Манёвру корабля (1 раз за бой)." },
  { key: "takingTheShot",        limit: "combat",    needsTarget: false, descShort: "+10×СУ (макс. +30) к следующему тесту Стрельбы корабля (1 раз за бой)." },
  { key: "premonition",          limit: "round",     needsTarget: false, descShort: "Атаки по кораблю до конца след. СХ получают −10 (при 3+ СУ — −20)." },
  { key: "flashFire",            limit: "combat",    needsTarget: true,  descShort: "Поджигает по 1 узлу на вражеском корабле (в 6 ПЕ) за каждый СУ (1/бой)." },
  { key: "quellFlames",          limit: "",          needsTarget: false, descShort: "Мгновенно тушит 1 + ⌊СУ/3⌋ пожаров на своём корабле." },
  { key: "psychicDeflection",    limit: "",          needsTarget: false, descShort: "+СУ временных Пустотных Щитов против следующего залпа (гаснут первыми)." },
  { key: "dimensionalLabyrinth", limit: "",          needsTarget: false, descShort: "Тенебро-лабиринт на борту на СУ СХ (против абордажа и наведения)." },
  { key: "empyreanStorm",        limit: "combat",    needsTarget: true,  descShort: "1d10 + эPR урона HI игнорируя броню и щиты (1 + ⌊СУ/2⌋ целей в 8 ПЕ, 1/бой)." }
];

const SHIP_TECHNIQUES_RAW = VOID_PSYCHIC.slice(0, 18);

/** Канонический реестр всех 18 корабельных психотехник. */
export const VOID_PSYCHIC_SPECS = Object.freeze(
  Object.fromEntries(
    TECHNIQUE_META.map((meta, idx) => {
      const [fullName, discipline, opts = {}] = SHIP_TECHNIQUES_RAW[idx] || [];
      const [enPart, ruPart] = String(fullName || "").split("/").map(s => s.trim());
      return [meta.key, Object.freeze({
        index: idx,
        key: meta.key,
        name: fullName || meta.key,
        en: enPart || meta.key,
        ru: ruPart || enPart || meta.key,
        discipline: discipline || "",
        tc: opts.tc || "wp",
        testMod: Number(opts.test) || 0,
        req: opts.req || "",
        src: opts.src || "",
        fx: opts.fx || "",
        limit: meta.limit,
        needsTarget: meta.needsTarget,
        descShort: meta.descShort
      })];
    })
  )
);

function _norm(s) {
  return String(s || "").toLowerCase().replace(/ё/g, "е").replace(/\s+/g, " ").trim();
}

/** Найти спецификацию корабельной психотехники по ключу, EN/RU-названию или индексу 0..17. */
export function resolveVoidPsychicSpec(keyOrName) {
  if (typeof keyOrName === "number" && Number.isInteger(keyOrName)) {
    const meta = TECHNIQUE_META[keyOrName];
    return meta ? VOID_PSYCHIC_SPECS[meta.key] : null;
  }
  const raw = String(keyOrName || "").trim();
  if (!raw) return null;
  if (VOID_PSYCHIC_SPECS[raw]) return VOID_PSYCHIC_SPECS[raw];
  const n = _norm(raw);
  return Object.values(VOID_PSYCHIC_SPECS).find(sp =>
    _norm(sp.key) === n || _norm(sp.en) === n || _norm(sp.ru) === n || _norm(sp.name) === n
  ) || null;
}

/** Вернуть список всех 18 корабельных психотехник в каноническом порядке. */
export function listVoidPsychicTechniques() {
  return TECHNIQUE_META.map(m => VOID_PSYCHIC_SPECS[m.key]);
}

function _itemsArray(actor) {
  if (!actor?.items) return [];
  if (Array.isArray(actor.items)) return actor.items;
  return [...(actor.items.values?.() ?? actor.items ?? [])];
}

function _readState(shipActor) {
  let raw = null;
  try {
    raw = typeof shipActor?.getFlag === "function"
      ? shipActor.getFlag(FLAG_NS, FLAG_KEY)
      : shipActor?.flags?.[FLAG_NS]?.[FLAG_KEY];
  } catch {
    raw = shipActor?.flags?.[FLAG_NS]?.[FLAG_KEY];
  }
  const src = (raw && typeof raw === "object") ? raw : {};
  const active = {};
  if (src.active && typeof src.active === "object") {
    for (const [k, v] of Object.entries(src.active)) {
      if (v && typeof v === "object") active[k] = { ...v, data: { ...(v.data || {}) } };
    }
  }
  return {
    active,
    tempVS: Math.max(0, Number(src.tempVS) || 0),
    usedCombat: { ...(src.usedCombat || {}) },
    usedEncounter: { ...(src.usedEncounter || {}) }
  };
}

async function _writeState(shipActor, state) {
  if (!shipActor) return;
  if (typeof shipActor.setFlag === "function") {
    await shipActor.setFlag(FLAG_NS, FLAG_KEY, state);
  } else if (typeof shipActor.update === "function") {
    await shipActor.update({ [`flags.${FLAG_NS}.${FLAG_KEY}`]: state });
  } else {
    shipActor.flags ??= {};
    shipActor.flags[FLAG_NS] ??= {};
    shipActor.flags[FLAG_NS][FLAG_KEY] = state;
  }
}

async function _rollDie(sides, forced = null, rng = Math.random) {
  if (forced != null && Number.isFinite(Number(forced))) {
    return Math.max(1, Math.floor(Number(forced)));
  }
  if (typeof globalThis.Roll === "function") {
    try {
      const r = await (new globalThis.Roll(`1d${sides}`)).evaluate();
      return Math.max(1, Number(r.total) || 1);
    } catch { /* fallback */ }
  }
  return Math.floor((typeof rng === "function" ? rng() : Math.random()) * sides) + 1;
}

function _readPsykerBase(psykerActor, tc) {
  if (!psykerActor?.system) return 40;
  const sys = psykerActor.system;
  if (tc === "psyniscience") {
    const sk = sys.skills?.psyniscience;
    const rawSk = sk?.total;
    const skVal = (rawSk !== undefined && rawSk !== null && rawSk !== "") ? Number(rawSk) : NaN;
    if (sk && Number.isFinite(skVal)) return skVal;
    const perVal = Number(sys.characteristics?.per?.total ?? sys.characteristics?.per?.base);
    if (Number.isFinite(perVal) && perVal > 0) return perVal;
  }
  const wpVal = Number(sys.characteristics?.wp?.total ?? sys.characteristics?.wp?.base);
  return Number.isFinite(wpVal) && wpVal > 0 ? wpVal : 40;
}

function _extractPsykerPR(psykerActor) {
  const sys = psykerActor?.system;
  if (!sys) return 0;
  const psy = sys.psyker;
  if (psy && typeof psy === "object") {
    const cur = Number(psy.currentRating);
    const sus = Number(psy.sustain) || 0;
    if (Number.isFinite(cur) && (sus > 0 || cur > 0)) return Math.max(0, cur);
    const rat = Number(psy.rating);
    if (Number.isFinite(rat) && rat > 0) return rat;
    const pr = Number(psy.pr);
    if (Number.isFinite(pr) && pr > 0) return pr;
  }
  const leg = sys.psyRating;
  if (leg && typeof leg === "object") {
    const eff = Number(leg.effective ?? leg.base);
    if (Number.isFinite(eff) && eff > 0) return eff;
  } else if (Number.isFinite(Number(leg)) && Number(leg) > 0) {
    return Number(leg);
  }
  const direct = Number(sys.pr);
  return Number.isFinite(direct) && direct > 0 ? direct : 0;
}

function _readPsykerPR(psykerActor) {
  return Math.max(1, _extractPsykerPR(psykerActor));
}

function _calcVoidPsychicTalentBonus(spec, crewTalents) {
  const flags = crewTalents?.flags || {};
  const divBonus = spec?.discipline === "Прорицание"
    ? (Number(crewTalents?.divinationPsychicBonus) || (flags.frontierChoir ? 10 : 0))
    : 0;
  return Math.max(0, Number(crewTalents?.voidPsychicBonus) || 0) + divBonus;
}

async function _applyEmpyreanHullDamage(targetShip, dmg) {
  const d = Math.max(0, Number(dmg) || 0);
  if (!targetShip || d <= 0 || typeof targetShip.update !== "function") return null;
  const cur = Math.max(0, Number(targetShip.system?.hullIntegrity?.value) || 0);
  const next = Math.max(0, cur - d);
  const lost = cur - next;
  const isDread = Boolean(targetShip.system?.derived?.combat?.isDreadnought)
    || _itemsArray(targetShip).some(i => i?.type === "component" && i.system?.kind === "hull"
      && (Array.isArray(i.system?.shipProps) ? i.system.shipProps : []).some(p => p?.key === "dreadnought"));
  const effectiveCrewHit = isDread
    ? (next >= 100 ? 0 : Math.max(0, Math.min(cur, 100) - next))
    : lost;
  const cp = Number(targetShip.system?.crew?.population) || 0;
  const cm = Number(targetShip.system?.crew?.morale) || 0;
  const cMods = targetShip.system?.derived?.crewMods || {};
  const bMods = summarizeBridgeEffectModifiers(targetShip);
  const cpDelta = effectiveCrewHit > 0 ? Math.max(1, effectiveCrewHit + (Number(cMods.cpLoss) || 0) - (Number(bMods.cpLossReduce) || 0)) : 0;
  const cmDelta = effectiveCrewHit > 0 ? Math.max(1, effectiveCrewHit + (Number(cMods.cmLoss) || 0) - (Number(bMods.cmLossReduce) || 0)) : 0;
  await targetShip.update({
    "system.hullIntegrity.value": next,
    "system.crew.population": Math.max(0, cp - cpDelta),
    "system.crew.morale": Math.max(0, cm - cmDelta)
  });
  return { cur, next, lost, cpDelta, cmDelta, dreadnoughtProtected: isDread && lost > effectiveCrewHit };
}

function _readPerBonus(psykerActor) {
  const c = psykerActor?.system?.characteristics?.per;
  if (!c) return 3;
  if (c.bonus != null && Number.isFinite(Number(c.bonus))) return Math.max(1, Number(c.bonus));
  return Math.max(1, Math.floor((Number(c.total ?? c.base) || 30) / 10));
}

function _findShipPsykerOfficers(shipActor) {
  const out = [];
  const seen = new Set();
  for (const o of (shipActor?.system?.officers || [])) {
    if (!o) continue;
    const off = o.actor || (o.uuid ? resolveActor({ uuid: o.uuid, id: o.actorId }) : null);
    if (!off || seen.has(off.id || off.name)) continue;
    seen.add(off.id || off.name);
    const isPsyPost = /астропат|хор|псайк|библиар|колдун|навигатор/i.test(String(o.title || ""));
    const pr = _extractPsykerPR(off);
    const baseRating = Number(off.system?.psyker?.rating) || 0;
    out.push({ actor: off, title: o.title || "Офицер", pr: Math.max(0, pr), prefer: isPsyPost || pr > 0 || baseRating > 0 });
  }
  out.sort((a, b) => Number(b.prefer) - Number(a.prefer) || (b.pr - a.pr));
  return out;
}

/** Получить активные корабельные психотехники на корабле. */
export function getActiveVoidPsychicEffects(shipActor) {
  const st = _readState(shipActor);
  const list = Object.values(st.active);
  return {
    list,
    active: st.active,
    tempVS: st.tempVS,
    usedCombat: st.usedCombat,
    usedEncounter: st.usedEncounter
  };
}

/** Потребить разовый активный психоэффект (например Taking the Shot / Divining the Way). */
export async function consumeVoidPsychicEffect(shipActor, key) {
  if (!shipActor || !key) return null;
  const st = _readState(shipActor);
  const removed = st.active[key] || null;
  if (!removed) return null;
  delete st.active[key];
  if (key === "psychicDeflection") st.tempVS = 0;
  await _writeState(shipActor, st);
  return removed;
}

/** Снять временные Пустотные Щиты от Psychic Deflection после завершения залпа. */
export async function consumeTempVoidShields(shipActor) {
  if (!shipActor) return 0;
  const st = _readState(shipActor);
  const prev = st.tempVS;
  if (prev <= 0 && !st.active.psychicDeflection) return 0;
  st.tempVS = 0;
  delete st.active.psychicDeflection;
  await _writeState(shipActor, st);
  return prev;
}

/**
 * Выполнить манифестацию одной из 18 Корабельных Психотехник.
 * Проводит проверку 1d100 против порога `skill + test + 5*effectivePR + talentBonus + extraMod`
 * и применяет реальный игровой эффект к кораблю / цели.
 */
export async function manifestVoidPsychicTechnique(shipActor, techniqueKey, {
  psykerActor = null,
  effectivePR = null,
  extraMod = 0,
  targetShip = null,
  targetEffectKey = "",
  componentId = "",
  forcedRoll = null,
  forcedEffectRoll = null,
  autoApply = true,
  postChat = true,
  rng = Math.random
} = {}) {
  if (!shipActor || shipActor.type !== "ship") return { ok: false, reason: "not-ship" };
  const spec = resolveVoidPsychicSpec(techniqueKey);
  if (!spec) return { ok: false, reason: "unknown-technique" };

  const st = _readState(shipActor);
  if (spec.limit === "encounter" && st.usedEncounter[spec.key]) {
    return { ok: false, reason: "encounter-limit", technique: spec };
  }
  if (spec.limit === "combat" && st.usedCombat[spec.key]) {
    return { ok: false, reason: "combat-limit", technique: spec };
  }

  const officerEntries = psykerActor
    ? [{ role: "Псайкер", actor: psykerActor }]
    : _findShipPsykerOfficers(shipActor).map(o => ({ role: o.title, actor: o.actor }));
  const actor = psykerActor || officerEntries[0]?.actor || null;
  const crewTalents = shipActor.system?.derived?.crewTalents
    || resolveShipCrewTalents(shipActor, actor ? [actor] : null);
  const crewFlags = crewTalents.flags || {};

  const ePR = Math.max(1, Math.floor(Number(effectivePR ?? _readPsykerPR(actor)) || 1));
  const baseSkill = _readPsykerBase(actor, spec.tc);
  const talentBonus = _calcVoidPsychicTalentBonus(spec, crewTalents);
  const threshold = baseSkill + spec.testMod + (5 * ePR) + talentBonus + (Number(extraMod) || 0);

  let rollTotal;
  const rolls = [];
  if (forcedRoll != null && Number.isFinite(Number(forcedRoll))) {
    rollTotal = Math.max(1, Math.min(100, Math.floor(Number(forcedRoll))));
  } else if (typeof globalThis.Roll === "function") {
    const r = await (new globalThis.Roll("1d100")).evaluate();
    rollTotal = Number(r.total);
    rolls.push(r);
  } else {
    rollTotal = Math.floor((typeof rng === "function" ? rng() : Math.random()) * 100) + 1;
  }

  const ev = evalTest(rollTotal, threshold);
  const { success, deg } = ev;
  const pb = _readPerBonus(actor);
  const effect = { key: spec.key, applied: false, summary: "", details: {} };
  let actionButtonHtml = "";

  if (success) {
    effect.applied = true;
    if (spec.limit === "encounter") st.usedEncounter[spec.key] = true;
    if (spec.limit === "combat") st.usedCombat[spec.key] = true;

    switch (spec.key) {
      case "abjureTheVessel": {
        let cancelled = false;
        let reducedKey = "";
        let remaining = 0;
        let appliedToTarget = false;
        if (targetShip) {
          const tState = _readState(targetShip);
          const pickKey = (targetEffectKey && tState.active[targetEffectKey])
            ? targetEffectKey
            : Object.keys(tState.active)[0];
          if (pickKey) {
            reducedKey = pickKey;
            const prevDeg = Math.max(1, Number(tState.active[pickKey].deg) || 1);
            remaining = Math.max(0, prevDeg - deg);
            if (remaining <= 0) {
              delete tState.active[pickKey];
              if (pickKey === "psychicDeflection") tState.tempVS = 0;
              cancelled = true;
            } else {
              tState.active[pickKey].deg = remaining;
            }
            if (autoApply && targetShip.isOwner) {
              await _writeState(targetShip, tState);
              appliedToTarget = true;
            }
          }
        }
        effect.details = { reducedDeg: deg, targetEffectKey: reducedKey, remaining, cancelled, appliedToTarget };
        if (targetShip && !targetShip.isOwner) {
          effect.summary = reducedKey
            ? `Ограждение судна (−${deg} СУ против «${reducedKey}»): нет прав на цель — примените вручную/ГМ.`
            : `Ограждение судна (−${deg} СУ): нет прав на цель — примените вручную/ГМ.`;
        } else {
          effect.summary = reducedKey
            ? (cancelled ? `Техника «${reducedKey}» полностью отменена (−${deg} СУ).` : `Техника «${reducedKey}» ослаблена до ${remaining} СУ.`)
            : `Ограждение судна: −${deg} СУ против вражеской корабельной техники или силы навигатора.`;
        }
        break;
      }

      case "astropathicJamming": {
        const radiusVU = deg;
        const excludeMax = crewFlags.aegisOfWill ? deg : 0;
        st.active[spec.key] = {
          key: spec.key, name: spec.ru, deg, turnsLeft: 1, expiresOn: "nextTurn",
          data: { radiusVU, aegisExcludeMax: excludeMax, label: `Астроподавление (${radiusVU} ПЕ)` }
        };
        effect.details = { radiusVU, aegisExcludeMax: excludeMax };
        effect.summary = `Зона астропатических помех радиусом ${radiusVU} ПЕ${excludeMax ? ` (Aegis of Will: до ${excludeMax} исключений)` : ""}.`;
        break;
      }

      case "seekThePeer": {
        const rangeVU = pb + deg;
        let maxPr = 0;
        let strongestName = "";
        if (targetShip) {
          for (const o of _findShipPsykerOfficers(targetShip)) {
            if (o.pr > maxPr) { maxPr = o.pr; strongestName = o.actor.name || ""; }
          }
        }
        st.active[spec.key] = {
          key: spec.key, name: spec.ru, deg, turnsLeft: 1, expiresOn: "nextTurn",
          data: { rangeVU, detectedMaxPR: maxPr, targetName: targetShip?.name || "", label: `Поиск равных (${rangeVU} ПЕ)` }
        };
        effect.details = { rangeVU, detectedMaxPR: maxPr, strongestName };
        effect.summary = targetShip
          ? `Дальность ${rangeVU} ПЕ: на «${targetShip.name}» обнаружен макс. PR ${maxPr}${strongestName ? ` (${strongestName})` : ""}.`
          : `Дальность сканирования варпа: ${rangeVU} ПЕ (P.b ${pb} + ${deg} СУ).`;
        break;
      }

      case "blackMark": {
        const d5 = await _rollDie(5, forcedEffectRoll, rng);
        const cmLoss = d5 + deg;
        let appliedToTarget = false;
        if (autoApply && targetShip?.isOwner && typeof targetShip.update === "function") {
          const curCm = Number(targetShip.system?.crew?.morale) || 0;
          await targetShip.update({ "system.crew.morale": Math.max(0, curCm - cmLoss) });
          appliedToTarget = true;
        }
        effect.details = { roll: d5, cmLoss, appliedToTarget, targetUuid: targetShip?.uuid || "" };
        effect.summary = appliedToTarget
          ? `Чёрная метка: −${cmLoss} CM вражескому кораблю (1d5=${d5} + ${deg} СУ) — применено!`
          : (targetShip && !targetShip.isOwner
            ? `Чёрная метка: −${cmLoss} CM вражескому кораблю (1d5=${d5} + ${deg} СУ) — нет прав на цель — примените вручную/ГМ.`
            : `Чёрная метка: −${cmLoss} CM вражескому кораблю (1d5=${d5} + ${deg} СУ).`);
        break;
      }

      case "theTiesThatBind": {
        const bonus = 5 * Math.floor(deg / 3);
        st.active[spec.key] = {
          key: spec.key, name: spec.ru, deg, turnsLeft: 2, expiresOn: "nextTurn",
          data: { longActionBonus: bonus, label: `Связующие узы (+${bonus} к ДД)` }
        };
        effect.details = { longActionBonus: bonus };
        effect.summary = bonus > 0
          ? `Экипаж получает +${bonus} к одному Длительному Действию до конца след. СР.`
          : `Успех (${deg} СУ), но для бонуса +5 требуется 3+ СУ.`;
        break;
      }

      case "unseenStandard": {
        const stacks = Math.min(pb, Math.floor(deg / 2));
        const hitAndRunBonus = 10 * stacks;
        const boardingBonus = Math.floor(hitAndRunBonus / 2);
        st.active[spec.key] = {
          key: spec.key, name: spec.ru, deg, turnsLeft: 1, expiresOn: "nextTurn",
          data: { hitAndRunBonus, boardingBonus, label: `Незримый знаменосец (+${hitAndRunBonus}/+${boardingBonus})` }
        };
        effect.details = { hitAndRunBonus, boardingBonus };
        effect.summary = `+${hitAndRunBonus} к «Ударил-отступил» (+${boardingBonus} при полном Абордаже).`;
        break;
      }

      case "maskOfTheVoid": {
        const penalty = -5 * deg;
        const rangeVU = 2 * ePR;
        st.active[spec.key] = {
          key: spec.key, name: spec.ru, deg, turnsLeft: 2, expiresOn: "nextTurn",
          data: { enemyBsPenalty: penalty, rangeVU, targetUuid: targetShip?.uuid || "", label: `Пустотные миражи (${penalty} BS врагу)` }
        };
        effect.details = { enemyBsPenalty: penalty, rangeVU, targetUuid: targetShip?.uuid || "" };
        effect.summary = `Цель (в ${rangeVU} ПЕ) получает ${penalty} BS при стрельбе по этому кораблю в след. СХ.`;
        break;
      }

      case "unnaturalResolve": {
        const d5 = await _rollDie(5, forcedEffectRoll, rng);
        const heal = d5 + deg;
        const curCm = Number(shipActor.system?.crew?.morale) || 0;
        const maxCm = shipMoraleMaximum(shipActor.system);
        const nextCm = Math.min(maxCm, curCm + heal);
        if (typeof shipActor.update === "function") {
          await shipActor.update({ "system.crew.morale": nextCm });
        }
        effect.details = { roll: d5, healed: nextCm - curCm, rawHeal: heal, prevCm: curCm, nextCm };
        effect.summary = `Восстановлено +${nextCm - curCm} CM (1d5=${d5} + ${deg} СУ): ${curCm} → ${nextCm}.`;
        break;
      }

      case "controlTheWeakMind": {
        const rangeVU = deg;
        st.active[spec.key] = {
          key: spec.key, name: spec.ru, deg, turnsLeft: 1, expiresOn: "nextTurn",
          data: { rangeVU, targetUuid: targetShip?.uuid || "", forcedFire: true, skipNextTurn: true, label: `Контроль стрелка (${rangeVU} ПЕ)` }
        };
        effect.details = { rangeVU, targetUuid: targetShip?.uuid || "", forcedFire: true, skipNextTurn: true };
        effect.summary = `Орудие цели (в ${rangeVU} ПЕ) стреляет немедленно по воле псайкера и пропускает след. СХ.`;
        break;
      }

      case "darkLabyrinth": {
        const turns = 1 + deg;
        st.active[spec.key] = {
          key: spec.key, name: spec.ru, deg, turnsLeft: turns, expiresOn: "turns",
          data: { tenebroMaze: true, boardingDefBonus: 20, label: `Тёмный лабиринт (${turns} СХ)` }
        };
        effect.details = { turns, tenebroMaze: true, boardingDefBonus: 20 };
        effect.summary = `Корабль считается оснащённым Тенебро-лабиринтом на ${turns} СХ (+20 к защите от абордажа).`;
        break;
      }

      case "diviningTheWay": {
        const bonusDos = await _rollDie(5, forcedEffectRoll, rng);
        st.active[spec.key] = {
          key: spec.key, name: spec.ru, deg, turnsLeft: 99, expiresOn: "consumed",
          data: { maneuverBonusDos: bonusDos, label: `Прорицание пути (+${bonusDos} СУ манёвра)` }
        };
        effect.details = { maneuverBonusDos: bonusDos };
        effect.summary = `+${bonusDos} Успехов к следующему Манёвру корабля (потребляется при выполнении).`;
        break;
      }

      case "takingTheShot": {
        const bsBonus = Math.min(30, 10 * deg);
        st.active[spec.key] = {
          key: spec.key, name: spec.ru, deg, turnsLeft: 99, expiresOn: "consumed",
          data: { nextShotBsBonus: bsBonus, label: `Рассчитанный выстрел (+${bsBonus} BS)` }
        };
        effect.details = { nextShotBsBonus: bsBonus };
        effect.summary = `+${bsBonus} к следующему тесту Стрельбы корабля (потребляется при выстреле).`;
        break;
      }

      case "premonition": {
        const penalty = deg >= 3 ? -20 : -10;
        st.active[spec.key] = {
          key: spec.key, name: spec.ru, deg, turnsLeft: 2, expiresOn: "nextTurn",
          data: { incomingHitPenalty: penalty, label: `Предчувствие (${penalty} по кораблю)` }
        };
        effect.details = { incomingHitPenalty: penalty };
        effect.summary = `Все атаки по кораблю до конца следующего СХ получают ${penalty}.`;
        break;
      }

      case "flashFire": {
        const igniteCount = deg;
        const ignited = [];
        if (autoApply && targetShip?.isOwner) {
          const exclude = new Set();
          for (let i = 0; i < igniteCount; i++) {
            const pick = pickCritCompartment(targetShip, 5, rng, { excludeIds: exclude });
            if (!pick.component) break;
            exclude.add(pick.component.id);
            if (typeof pick.component.update === "function") {
              await pick.component.update({ "system.status": "fire", "system.damaged": false });
            }
            await appendShipDamageLog(targetShip, {
              ts: Date.now(), compId: pick.component.id, compName: pick.component.name,
              status: "fire", critRoll: 5, note: "Психотехника «Да вспыхнет пламя!»"
            });
            ignited.push({ id: pick.component.id, name: pick.component.name });
          }
        } else {
          const tgtAttr = targetShip?.uuid ? ` data-target-uuid="${esc(targetShip.uuid)}"` : "";
          actionButtonHtml = `<div class="roll-damage-section"><button class="wh-ship-crit-apply-btn" type="button" data-crit-roll="5" data-crit-count="${igniteCount}"${tgtAttr}>🔥 Поджечь узлы (×${igniteCount}) → ${esc(targetShip?.name || "цели")}</button></div>`;
        }
        effect.details = { igniteCount, ignited, targetUuid: targetShip?.uuid || "" };
        effect.summary = ignited.length
          ? `Подожжены узлы цели: ${ignited.map(x => x.name).join(", ")}.`
          : `Поджигает ${igniteCount} узл. на вражеском корабле (в пределах 6 ПЕ).`;
        break;
      }

      case "quellFlames": {
        const maxPutOut = 1 + Math.floor(deg / 3);
        const burning = _itemsArray(shipActor).filter(c =>
          c?.type === "component" && normalizeCompartmentStatus(c.system) === "fire"
        );
        if (componentId) {
          burning.sort((a, b) => (a.id === componentId ? -1 : b.id === componentId ? 1 : 0));
        }
        const extinguished = [];
        for (const comp of burning.slice(0, maxPutOut)) {
          const fault = comp.getFlag?.(FLAG_NS, "underlyingFault") || null;
          const nextSt = fault || "intact";
          if (typeof comp.update === "function") {
            await comp.update({
              "system.status": nextSt,
              "system.damaged": isStatusDamagedFlag(nextSt),
              "flags.warhammer-dbc.underlyingFault": null
            });
          }
          await appendShipDamageLog(shipActor, {
            ts: Date.now(), compId: comp.id, compName: comp.name,
            status: nextSt, critRoll: null, note: "Психотехника «Да стихнет пламя!»"
          });
          extinguished.push({ id: comp.id, name: comp.name, nextStatus: nextSt });
        }
        if (extinguished.length) {
          const ft = typeof shipActor.getFlag === "function" ? shipActor.getFlag(FLAG_NS, "fireTurns") : shipActor.flags?.[FLAG_NS]?.fireTurns;
          if (ft && typeof ft === "object") {
            const nextFt = { ...ft };
            let changed = false;
            for (const ex of extinguished) {
              if (ex.id in nextFt) { delete nextFt[ex.id]; changed = true; }
            }
            if (changed) {
              if (typeof shipActor.setFlag === "function") await shipActor.setFlag(FLAG_NS, "fireTurns", nextFt);
              else if (typeof shipActor.update === "function") await shipActor.update({ "flags.warhammer-dbc.fireTurns": nextFt });
            }
          }
        }
        effect.details = { maxPutOut, extinguished };
        effect.summary = extinguished.length
          ? `Потушены пожары (${extinguished.length}/${maxPutOut}): ${extinguished.map(x => x.name).join(", ")}.`
          : `Готовность погасить до ${maxPutOut} пожар(ов) — активных очагов нет.`;
        break;
      }

      case "psychicDeflection": {
        st.tempVS = (st.tempVS || 0) + deg;
        st.active[spec.key] = {
          key: spec.key, name: spec.ru, deg, turnsLeft: 1, expiresOn: "nextTurn",
          data: { tempVS: st.tempVS, label: `Психический щит (+${st.tempVS} VS)` }
        };
        effect.details = { tempVSAdded: deg, tempVSTotal: st.tempVS };
        effect.summary = `+${deg} временных Пустотных Щитов (всего +${st.tempVS} VS против следующего залпа).`;
        break;
      }

      case "dimensionalLabyrinth": {
        const turns = deg;
        st.active[spec.key] = {
          key: spec.key, name: spec.ru, deg, turnsLeft: turns, expiresOn: "turns",
          data: { tenebroMaze: true, boardingDefBonus: 20, label: `Пространственный лабиринт (${turns} СХ)` }
        };
        effect.details = { turns, tenebroMaze: true, boardingDefBonus: 20 };
        effect.summary = `Пространственный Тенебро-лабиринт на ${turns} СХ (+20 защиты от абордажа/наведения).`;
        break;
      }

      case "empyreanStorm": {
        const d10 = await _rollDie(10, forcedEffectRoll, rng);
        const hiDamage = d10 + ePR;
        const maxTargets = 1 + Math.floor(deg / 2);
        let appliedToTarget = false;
        let hullRes = null;
        if (autoApply && targetShip?.isOwner && typeof targetShip.update === "function") {
          hullRes = await _applyEmpyreanHullDamage(targetShip, hiDamage);
          appliedToTarget = Boolean(hullRes);
        }
        if (appliedToTarget) {
          if (maxTargets > 1) {
            actionButtonHtml = `<div class="roll-damage-section"><button class="wh-ship-dmg-btn" type="button" data-hi="${hiDamage}">⚡ Применить ${hiDamage} HI к доп. цели (ещё до ${maxTargets - 1})</button></div>`;
          }
        } else {
          const tgtAttr = targetShip?.uuid ? ` data-target-uuid="${esc(targetShip.uuid)}"` : "";
          actionButtonHtml = `<div class="roll-damage-section"><button class="wh-ship-dmg-btn" type="button" data-hi="${hiDamage}"${tgtAttr}>⚡ Применить ${hiDamage} HI (игнор брони/щитов) → ${esc(targetShip?.name || "цели")}</button></div>`;
        }
        effect.details = {
          roll: d10, effectivePR: ePR, hiDamage, maxTargets, ignoreArmour: true, ignoreShields: true, appliedToTarget,
          cpDelta: hullRes?.cpDelta || 0, cmDelta: hullRes?.cmDelta || 0,
          dreadnoughtProtected: Boolean(hullRes?.dreadnoughtProtected)
        };
        const crewSuffix = hullRes && (hullRes.cpDelta || hullRes.cmDelta)
          ? ` (−${hullRes.cpDelta} CP / −${hullRes.cmDelta} CM)`
          : (hullRes?.dreadnoughtProtected ? " (Дредноут: без потерь CP/CM)" : "");
        effect.summary = `Эмпирейская буря: ${hiDamage} HI (1d10=${d10} + эPR ${ePR}, игнор брони и щитов; до ${maxTargets} цел. в 8 ПЕ)${appliedToTarget ? ` — применено${crewSuffix}!` : "."}`;
        break;
      }
    }

    await _writeState(shipActor, st);
  }

  if (postChat && globalThis.ChatMessage?.create) {
    const html = `<div class="wh-roll-result wh-void-psy-card">
      <div class="roll-header"><i class="fa-solid fa-eye"></i> Корабельная психотехника: ${esc(spec.ru)} — ${esc(shipActor.name)}</div>
      <div class="roll-threshold">${esc(actor?.name || "Хор астропатов")} · ${esc(spec.discipline)} · ${esc(spec.tc.toUpperCase())} ${baseSkill} ${spec.testMod >= 0 ? `+${spec.testMod}` : `−${-spec.testMod}`} + 5×PR(${5 * ePR})${talentBonus ? ` +${talentBonus} тал.` : ""}${extraMod ? ` ${extraMod > 0 ? `+${extraMod}` : `−${-extraMod}`}` : ""} → Порог <b>${threshold}</b></div>
      <div class="roll-dice">1d100: <b>${rollTotal}</b></div>
      <div class="roll-outcome">${success ? `<span class="roll-success">Успех (${deg} СУ)</span>` : `<span class="roll-failure">Провал (${deg} СП)</span>`}</div>
      ${success ? `<div class="roll-damage-meta">${esc(effect.summary)}</div>${actionButtonHtml}` : `<div class="roll-distort-desc">${esc(spec.descShort)}</div>`}
    </div>`;
    const payload = {
      speaker: globalThis.ChatMessage.getSpeaker?.({ actor: shipActor }) || { alias: shipActor.name },
      content: html,
      ...(rolls.length ? { rolls, sound: globalThis.CONFIG?.sounds?.dice } : {})
    };
    await globalThis.ChatMessage.create(globalThis.game ? applyChatMode(payload, chatMode()) : payload);
  }

  return {
    ok: true,
    technique: spec,
    psykerName: actor?.name || "Хор астропатов",
    effectivePR: ePR,
    threshold,
    roll: rollTotal,
    success,
    deg,
    talentBonus,
    effect,
    state: _readState(shipActor)
  };
}

/** Сбросить лимиты корабельных психотехник (1/бой и/или 1/встреча). */
export async function resetVoidPsychicLimits(shipActor, { combat = true, encounter = false } = {}) {
  if (!shipActor || shipActor.type !== "ship") return { ok: false, reason: "not-ship" };
  const st = _readState(shipActor);
  if (combat) st.usedCombat = {};
  if (encounter) st.usedEncounter = {};
  await _writeState(shipActor, st);
  return { ok: true, usedCombat: st.usedCombat, usedEncounter: st.usedEncounter };
}

/** Тик активных корабельных психотехник в начале Стратегического Хода. */
export async function tickVoidPsychicAtTurnStart(shipActor, { resetCombat = false } = {}) {
  if (!shipActor || shipActor.type !== "ship") return { expired: [], active: [], tempVS: 0, combatReset: false };
  const st = _readState(shipActor);
  const expired = [];
  const nextActive = {};
  for (const [k, eff] of Object.entries(st.active)) {
    if (!eff) continue;
    if (eff.expiresOn === "consumed" && k !== "psychicDeflection") {
      if (resetCombat) expired.push(eff);
      else nextActive[k] = eff;
      continue;
    }
    const rem = (Number(eff.turnsLeft) || 1) - 1;
    if (rem <= 0) {
      expired.push(eff);
      if (k === "psychicDeflection") st.tempVS = 0;
    } else {
      const updated = { ...eff, turnsLeft: rem };
      if (k === "darkLabyrinth" || k === "dimensionalLabyrinth") {
        updated.data = { ...(eff.data || {}), label: `${eff.name} (${rem} СХ)` };
      }
      nextActive[k] = updated;
    }
  }
  if (!nextActive.psychicDeflection) st.tempVS = 0;
  st.active = nextActive;
  if (resetCombat) st.usedCombat = {};
  await _writeState(shipActor, st);
  return { expired, active: Object.values(nextActive), tempVS: st.tempVS, combatReset: Boolean(resetCombat) };
}

/** Reliquary-диалог запуска любой из 18 Корабельных Психотехник с листа корабля. */
export function showVoidPsychicDialog(shipActor, { targetShip = null } = {}) {
  if (!shipActor || shipActor.type !== "ship") return null;
  const techs = listVoidPsychicTechniques();
  const candidates = _findShipPsykerOfficers(shipActor);
  const defaultPsy = candidates[0]?.actor || null;
  const defaultPR = defaultPsy ? _readPsykerPR(defaultPsy) : 4;
  const crewTalents = shipActor.system?.derived?.crewTalents || resolveShipCrewTalents(shipActor);

  const techOpts = techs.map(t =>
    `<option value="${esc(t.key)}">${esc(t.ru)} (${esc(t.discipline)} · ${esc(t.tc.toUpperCase())} ${t.testMod >= 0 ? `+${t.testMod}` : t.testMod})</option>`
  ).join("");
  const psyOpts = [
    ...candidates.map((c, idx) => `<option value="${idx}">${esc(c.actor.name)} (${esc(c.title)} · PR ${c.pr || 1})</option>`),
    `<option value="-1">Астропатический хор корабля (база 40)</option>`
  ].join("");

  const initTalentBonus = _calcVoidPsychicTalentBonus(techs[0], crewTalents);
  const content = `
    <div class="wh-ship-fire sfd">
      <div class="sfd-top solo">
        <div class="sfd-card sfd-gun">
          <i class="wh-gi gi-all-seeing-eye"></i>
          <div class="sfd-ttl"><b>Корабельная Психотехника (18)</b><small>${esc(shipActor.name)}${targetShip ? ` → ${esc(targetShip.name)}` : ""}</small></div>
          <div class="sfd-chips"><span id="vp-talent-chip">Таланты <b>+${initTalentBonus}</b></span></div>
        </div>
      </div>
      <div class="sfd-grid">
        <label class="wide"><span>Психотехника</span><select id="vp-tech">${techOpts}</select></label>
        <label class="wide"><span>Псайкер / Хор</span><select id="vp-psy">${psyOpts}</select></label>
        <label><span>Эффективный PR (эPR)</span><input id="vp-pr" type="number" min="1" value="${defaultPR}"/></label>
        <label><span>Доп. модификатор</span><input id="vp-mod" type="number" value="0"/></label>
      </div>
      <div class="sfd-total"><span>Порог манифестации</span><b id="vp-total">—</b><small id="vp-desc"></small></div>
    </div>`;

  const dlg = new Dialog({
    title: `Корабельная Психотехника — ${shipActor.name}`,
    content,
    buttons: {
      manifest: {
        icon: '<i class="fas fa-eye"></i>',
        label: "Манифестировать",
        callback: async html => {
          const key = String(html.find("#vp-tech").val() || "");
          const psyIdx = parseInt(html.find("#vp-psy").val(), 10);
          const psyActor = psyIdx >= 0 ? (candidates[psyIdx]?.actor || null) : null;
          const ePR = Math.max(1, parseInt(html.find("#vp-pr").val(), 10) || 1);
          const mod = parseInt(html.find("#vp-mod").val(), 10) || 0;
          const res = await manifestVoidPsychicTechnique(shipActor, key, {
            psykerActor: psyActor,
            effectivePR: ePR,
            extraMod: mod,
            targetShip
          });
          if (!res.ok && res.reason === "encounter-limit") {
            globalThis.ui?.notifications?.warn?.("Эта психотехника уже применялась в этой игровой встрече.");
          } else if (!res.ok && res.reason === "combat-limit") {
            globalThis.ui?.notifications?.warn?.("Эта психотехника уже применялась в этом бою.");
          }
        }
      },
      cancel: { label: "Отмена" }
    },
    default: "manifest",
    render: html => {
      const upd = () => {
        const spec = resolveVoidPsychicSpec(html.find("#vp-tech").val());
        const psyIdx = parseInt(html.find("#vp-psy").val(), 10);
        const psyActor = psyIdx >= 0 ? (candidates[psyIdx]?.actor || null) : null;
        const base = _readPsykerBase(psyActor, spec?.tc || "wp");
        const ePR = Math.max(1, parseInt(html.find("#vp-pr").val(), 10) || 1);
        const mod = parseInt(html.find("#vp-mod").val(), 10) || 0;
        const tBonus = _calcVoidPsychicTalentBonus(spec, crewTalents);
        const thr = base + (spec?.testMod || 0) + 5 * ePR + tBonus + mod;
        html.find("#vp-talent-chip b").text(`+${tBonus}`);
        html.find("#vp-total").text(thr);
        html.find("#vp-desc").text(spec?.descShort || "");
      };
      html.find("#vp-psy").on("change", () => {
        const idx = parseInt(html.find("#vp-psy").val(), 10);
        const c = idx >= 0 ? candidates[idx] : null;
        if (c) html.find("#vp-pr").val(Math.max(1, c.pr || 1));
        upd();
      });
      html.find("input, select").on("input change", upd);
      upd();
    }
  }, {
    classes: ["dialog", "warhammer-dbc", "wh-holo", "wh-cog", "wh-attack-dialog", "wh-ship-fire-dialog"],
    width: 520,
    resizable: true
  });
  dlg.render(true);
  return dlg;
}
