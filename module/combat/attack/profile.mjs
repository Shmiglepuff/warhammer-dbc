import { bloodDancer } from "../../elite/wych.mjs";
import { myrmidonShot } from "../../elite/passive-rules.mjs";
import { applyEliteProperties } from "./elite-properties.mjs";
// module/combat/attack/profile.mjs
// Этап 1 конвейера атаки: сборка эффективного профиля оружия, свойств, модов, боеприпасов, талантов и качества.

import { resolveWeaponPropsList, aggregateAuto } from "../weapon-properties.mjs";
import { getModEffects, mergeWeaponPropEntries, mergePropEntry, effectiveClip, effectiveRoF } from "../weapon-mods.mjs";
import { hasGalateaForceAccess }               from "../psy-matrices.mjs";
import { qualityEffects }                        from "../../constants/quality.mjs";
import { splinterFullAutoTearing }               from "../../constants/drukhari-splinter.mjs";
import { talentRollFx }                          from "../../constants/talent-mechanics.mjs";
import { archetypeAttackMods }                   from "../../constants/archetype-passives.mjs";
import { aeldariPathAttackMods }                 from "../../constants/warrior-aspects-mechanics.mjs";
import { loyalistEliteWave5AttackMods }          from "../../constants/loyalist-elites-wave5.mjs";
import { wave5EliteAttackMods }                  from "../../constants/elites-wave5-passives.mjs";
import { wave6AttackMods }                       from "../../constants/legion-curses-subraces.mjs";
import { resolveCombatTraits, isNaturalOrUnarmedWeapon } from "../../constants/combat-traits-mechanics.mjs";
import { hasHomeworld }                          from "../../constants/homeworlds.mjs";
import { actorItemsArray }                       from "../../helpers/utils.mjs";

function _findActorItem(actor, id) {
  if (!actor || !id) return null;
  if (typeof actor.items?.get === "function") return actor.items.get(id) || null;
  return actorItemsArray(actor).find(i => i?.id === id) || null;
}

export const FERAL_OLD_WAYS_NOTE = "Старые Пути (Дикий мир): оружие теряет Primitive и получает Proven (3).";

/**
 * Дикий мир («Старые Пути»): в руках персонажа любое примитивное оружие
 * теряет качество Primitive и получает качество Proven (3).
 */
export function applyFeralOldWays(mergedEntries, actor) {
  if (!Array.isArray(mergedEntries) || !hasHomeworld(actor, "feral")) {
    return { applied: false, note: "", entries: mergedEntries };
  }
  const hadPrimitive = mergedEntries.some(x => x && x.key === "primitive");
  if (!hadPrimitive) {
    return { applied: false, note: "", entries: mergedEntries };
  }
  for (let i = mergedEntries.length - 1; i >= 0; i--) {
    if (mergedEntries[i]?.key === "primitive") mergedEntries.splice(i, 1);
  }
  const exProven = mergedEntries.find(x => x && x.key === "proven");
  if (exProven) {
    if (typeof exProven.rating !== "string") {
      exProven.rating = Math.max(Number(exProven.rating) || 0, 3);
    }
  } else {
    mergedEntries.push({ key: "proven", rating: 3, rating2: 0 });
  }
  return { applied: true, note: FERAL_OLD_WAYS_NOTE, entries: mergedEntries };
}

/**
 * Мир-крепость («Бесконечные враги»): талант Hatred (...) даёт +10 также на стрелковые атаки (BS).
 */
export function fortressRangedHatredMods(actor, isMelee = false) {
  if (!actor || isMelee || !hasHomeworld(actor, "fortress")) return [];
  const items = Array.isArray(actor.items) ? actor.items : [...(actor.items?.values?.() ?? actor.items ?? [])];
  const mods = [];
  const seen = new Set();
  for (const it of items) {
    if (!it || it.type !== "talent") continue;
    const nm = String(it.name || "").trim();
    if (!/^(?:Hatred|Ненависть)(?![а-яёa-z0-9_])/i.test(nm)) continue;
    const m = nm.match(/\(([^)]+)\)/);
    const spec = (m?.[1] || String(it.system?.specialization || it.system?.spec || "")).trim() || "враги";
    const key = spec.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    mods.push({
      spec,
      value: 10,
      label: `Бесконечные враги — Hatred (${spec}) (+10 к стрельбе)`
    });
  }
  return mods;
}

/**
 * Мир смерти («Паранойя Выжившего»): когда цель застали Врасплох, атаки по ней не получают бонус +30.
 */
export function deathWorldNoSurprise(targetActor) {
  return hasHomeworld(targetActor, "death");
}

const MELEE_MODES = new Set(["melee", "charge", "allout", "careful", "fullatk", "free"]);

/**
 * Собирает эффективный профиль атаки с учётом выбранного режима, хвата, модификаций,
 * боеприпасов, выключенного состояния, талантов, качества и дистанционных полос.
 */
export function buildAttackProfile(actor, item, rofMode, opts = {}) {
  const sys = item.system;
  // Метательное (стр. 35): бросок — стрелковая атака BS (S.b×3 м, +S.b к урону,
  // не заклинивает); в рукопашной им можно бить как рукопашным (WS).
  // Граната — тоже бросок BS, но без +S.b; при Крит. Провале падает под ноги.
  const isThrown  = sys.weaponClass === "thrown";
  const isGrenade = isThrown && sys.weaponType === "grenade";
  const isMelee   = sys.weaponClass === "melee" || (isThrown && MELEE_MODES.has(rofMode));
  const chars     = actor.system.characteristics || {};

  // Выбранный профиль атаки (стр. 207-221): переопределяет урон/тип/пробитие.
  const profile     = opts.profile || null;
  let   effDamage   = (profile && profile.damage)     ? profile.damage     : sys.damage;
  const baseDmgType = (profile && profile.damageType) ? profile.damageType : sys.damageType;
  let   effDmgType  = baseDmgType;
  let   effPen0     = profile ? (Number(profile.penetration) || 0) : (Number(sys.penetration) || 0);

  // Хвост типа урона в строке («1d10+2 I(Cr)») отделяем ДО прибавок, иначе
  // «1d10+2 I(Cr)+3» ломает формулу; подвид (Cr/El/…) сохраняем для брони.
  const typeTag       = String(effDamage || "").match(/\s+([REIXCРЕИ])(?:\(([A-Za-z]+)\))?\s*$/);
  const dmgSubtypeTag = typeTag?.[2] || "";
  if (typeTag) effDamage = String(effDamage).slice(0, typeTag.index).trim();

  // Плоский мод урона от хвата (стр. 39): 2р как вторичный +3, Кулачный −2 и т.п.
  const gripDmgFlat = Number(opts.gripDmgFlat) || 0;
  if (gripDmgFlat && effDamage) effDamage = `${effDamage}${gripDmgFlat > 0 ? "+" : ""}${gripDmgFlat}`;

  // ── Особые свойства оружия (+ от установленных модификаций и боеприпасов) ─
  // Если выбран доп. профиль со своими свойствами (Крюк/Посох) — берём их
  // вместо базовых (у профилей разные наборы: Devastating vs Primitive и т.п.).
  const modFx = getModEffects(actor, item);
  if (Number(modFx.penSet) > 0) effPen0 = Number(modFx.penSet);
  // Модификация / психический бафф оружия может переопределять тип и подвид урона.
  if (modFx.damageType) effDmgType = modFx.damageType;
  // Заряженный боеприпас нужен уже здесь: он может убирать/добавлять/менять свойства оружия.
  const loadedAmmo  = (!isMelee && sys.loadedAmmoId) ? _findActorItem(actor, sys.loadedAmmoId) : null;
  const ammoSys     = loadedAmmo?.system;
  const ammoDmgType = (!isMelee && ammoSys?.damageTypeOverride) ? ammoSys.damageTypeOverride : "";
  const ammoSubRaw  = !isMelee
    ? (ammoSys?.damageSubtype || ((String(ammoDmgType || "")).match(/\((Cr|Fr|El|Fl|Ls|Tx|Ac)\)/i) || [])[1] || "")
    : "";
  let effDmgSubtype = (profile?.damageSubtype || sys.damageSubtype || "") || dmgSubtypeTag || "";
  if (modFx.damageSubtype) {
    effDmgSubtype = modFx.damageSubtype;
  } else if (modFx.damageType && modFx.damageType !== baseDmgType) {
    effDmgSubtype = "";
  }
  if (ammoSubRaw) {
    effDmgSubtype = ammoSubRaw;
  } else if (ammoDmgType && ammoDmgType !== effDmgType) {
    effDmgSubtype = "";
  }

  const propSource = (profile && Array.isArray(profile.weaponProps) && profile.weaponProps.length)
    ? { type: item.type, name: item.name, flags: item.flags, system: { ...(item.system || {}), weaponProps: profile.weaponProps } }
    : item;
  const mergedEntries = mergeWeaponPropEntries(propSource, modFx, isMelee ? null : loadedAmmo);

  // Хват может добавлять свойства (Бл → Precise, Хв → Cheap Shot; стр. 39)
  for (const gk of (opts.gripProps || [])) {
    mergePropEntry(mergedEntries, gk);
  }

  // Условные модификаторы от модификаций оружия и боеприпаса (стр. 203):
  // поддерживают { label, atk, dmg, pen, dmgDice, critBonus, targetEvadeMod, evadeCost, penMult, extraSwiftHit, reliabilityMod, wp, rm, note }.
  const checkedConds = Array.isArray(opts.condMods) ? opts.condMods : [];
  const condDmg           = (Number(opts.ammoCondDmg) || 0)     + checkedConds.reduce((s, c) => s + (Number(c?.dmg) || 0), 0);
  const condPen           = (Number(opts.ammoCondPen) || 0)     + checkedConds.reduce((s, c) => s + (Number(c?.pen) || 0), 0);
  const condDmgDice       = (Number(opts.ammoCondDmgDice) || 0) + checkedConds.reduce((s, c) => s + (Number(c?.dmgDice) || 0), 0);
  const condCritBonus     = checkedConds.reduce((s, c) => s + (Number(c?.critBonus) || 0), 0);
  const condEvadeMod      = checkedConds.reduce((s, c) => s + (Number(c?.targetEvadeMod) || 0), 0);
  const condEvadeCost     = checkedConds.reduce((mx, c) => Math.max(mx, Number(c?.evadeCost) || 0), 0);
  const condPenMult       = checkedConds.reduce((m, c) => {
    const v = Number(c?.penMult);
    return (Number.isFinite(v) && v > 0 && v !== 1) ? m * v : m;
  }, 1);
  const condExtraSwiftHit = checkedConds.reduce((s, c) => s + (Number(c?.extraSwiftHit) || 0), 0);
  const condRelMod        = checkedConds.reduce((s, c) => s + (Number(c?.reliabilityMod) || 0), 0);
  const condIgnoreShield        = checkedConds.some(c => Boolean(c?.ignoreShield));
  const condIgnoreIncorporeal   = checkedConds.some(c => Boolean(c?.ignoreIncorporeal));
  const condIgnoreDaemonic      = checkedConds.some(c => Boolean(c?.ignoreDaemonic));
  const condIgnoreCover         = checkedConds.some(c => Boolean(c?.ignoreCover));
  const condIgnoreNaturalArmour = checkedConds.some(c => Boolean(c?.ignoreNaturalArmour));
  const condRemove  = new Set([
    ...(Array.isArray(opts.ammoCondRemove) ? opts.ammoCondRemove : []),
    ...checkedConds.flatMap(c => Array.isArray(c?.rm) ? c.rm : [])
  ]);
  if (condRemove.size) {
    for (let i = mergedEntries.length - 1; i >= 0; i--) {
      if (condRemove.has(mergedEntries[i]?.key)) mergedEntries.splice(i, 1);
    }
  }
  const condProps = [
    ...(Array.isArray(opts.ammoCondProps) ? opts.ammoCondProps : []),
    ...checkedConds.flatMap(c => Array.isArray(c?.wp) ? c.wp : [])
  ];
  for (const p of condProps) mergePropEntry(mergedEntries, p);

  // Свойства, появляющиеся только в двуручном хвате (стр. 211, 220):
  // Силовая Булава и Кистень, оба Крозиуса — «в 2р Хвате получает Concussive (0)».
  if (String(opts.gripKey || "") === "2р") {
    for (const g of (sys.gripProps2h || [])) {
      const e = (typeof g === "string") ? { key: g, rating: 0, rating2: 0 } : { rating: 0, rating2: 0, ...g };
      if (e.key && !mergedEntries.some(x => x.key === e.key)) mergedEntries.push(e);
    }
  }

  // Дикий мир («Старые Пути»): примитивное оружие теряет Primitive и получает Proven (3).
  // Применяется ДО ветки выключенного оружия (weaponOff), чтобы выключенное Силовое/Шоковое оружие не получало Proven (3).
  const feralOldWays = applyFeralOldWays(mergedEntries, actor);
  const feralOldWaysNote = feralOldWays.note;

  // ── Выключенное оружие (стр. 209-211) ────────────────────────────────────
  // Цепное теряет 2 урона, 1 пробитие и Рвущее; шоковое считается примитивным
  // с −2 урона; силовое работает как свой примитивный аналог (offProfile).
  // Сюда же попадает подавление полем Haywire — правило то же самое.
  const wType     = sys.weaponType || "";
  const canOff    = ["chain", "shock", "power"].includes(wType);
  const weaponOff = canOff && !!opts.weaponOff;
  let offDmgMod = 0, offPenMod = 0, offNote = "";
  if (weaponOff) {
    const drop = { chain: ["tearing"], shock: ["shocking"], power: ["powerField"] }[wType] || [];
    for (const k of drop) {
      const i = mergedEntries.findIndex(x => x.key === k);
      if (i >= 0) mergedEntries.splice(i, 1);
    }
    if (wType !== "chain" && !mergedEntries.some(x => x.key === "primitive")) {
      mergedEntries.push({ key: "primitive", rating: 0, rating2: 0 });
    }
    if (wType === "chain") {
      offDmgMod = -2;
      offPenMod = -1;
      offNote = "Оружие выключено: −2 урона, −1 Пробитие, без Рвущего.";
    } else if (wType === "shock") {
      offDmgMod = -2;
      offNote = "Оружие выключено: считается соответствующим примитивным, −2 урона.";
    } else {
      const op = sys.offProfile;
      if (op?.damage) {
        const opTag = String(op.damage).match(/\s+([REIXCРЕИ])(?:\(([A-Za-z]+)\))?\s*$/);
        effDamage = opTag ? String(op.damage).slice(0, opTag.index).trim() : String(op.damage).trim();
        if (op.damageType) effDmgType = op.damageType;
        effDmgSubtype = op.damageSubtype || opTag?.[2] || "";
        if (gripDmgFlat) effDamage = `${effDamage}${gripDmgFlat > 0 ? "+" : ""}${gripDmgFlat}`;
        offPenMod = (Number(op.penetration) || 0) - effPen0;
        offNote = `Оружие выключено: работает как «${op.name}» (${op.damage}, Проб. ${Number(op.penetration) || 0}).`;
      } else {
        offNote = "Оружие выключено: работает как соответствующее примитивное оружие.";
      }
    }
  }

  // Осколочное оружие: длинная очередь рвёт плоть — добавляем Tearing к этому
  // выстрелу до сборки свойств, чтобы он попал и в формулу урона, и в карточку.
  if (splinterFullAutoTearing(sys, rofMode) && !mergedEntries.some(x => x.key === "tearing")) {
    mergedEntries.push({ key: "tearing" });
  }

  // ── Таланты и провайдеры особых правил оружия ─────────────────────────────
  const togglesList = Array.isArray(opts.talentToggles) ? opts.talentToggles : [];
  const tfx = ["character", "daemon", "demonPrince"].includes(actor.type)
    ? talentRollFx({
        actor, weapon: item, isMelee, rofMode, maximal: !!opts.maximal,
        aimTarget: opts.aimTarget || null,
        pointBlank: !!opts.pointBlank,
        shortRange: !!opts.shortRange,
        aimed: !!opts.aimed,
        gripKey: String(opts.gripKey || ""),
        props: resolveWeaponPropsList(mergedEntries), hit: true, toggles: togglesList
      })
    : {
        dmg: 0, pen: 0, deg: 0, reliability: 0, props: [], removeProps: [], tearingExtra: 0,
        critBonus: 0, extraExtremeLevel: 0, bonusDice: 0, bonusFormulas: [], targetEvadeMod: 0, shieldRatingPenalty: 0,
        damageType: "", damageSubtype: "", useAgForSb: false, useWpbForSb: false, noForcePen: false,
        halfTargetTb: false, tripleNetDamage: false, soakWithWp: false, ignoreOrganicTb: false,
        ignoreArmor: false, ignoreShield: false, bypassMeltaPen: 0,
        rerollDmgBest: false, dieAdd: 0, dmgMult: 1, penMult: 1, unarmedD10: false, unarmedWarrior: false,
        sniperAssassin: false, notes: [], cardNotes: []
      };

  // Проброс Wave 3 флагов (Lasgun Volley, Double Tap, Cage Firing), если talentRollFx ещё не скопировал их.
  if (!(Number(tfx.extraHits) > 0) && !isMelee && rofMode !== "single"
    && togglesList.includes("Lasgun Volley")
    && tfx.notes.some(n => /Lasgun Volley/i.test(String(n || "")))) {
    tfx.extraHits = 1;
  }
  if (!tfx.doubleTap && !isMelee
    && togglesList.includes("Double Tap")
    && tfx.notes.some(n => /Double Tap/i.test(String(n || "")))) {
    tfx.doubleTap = true;
  }
  if (!(Number(tfx.evadeCostMult) > 1) && !isMelee
    && togglesList.includes("Cage Firing")
    && tfx.notes.some(n => /Cage Firing/i.test(String(n || "")))) {
    tfx.evadeCostMult = 2;
    tfx.cageFiring = true;
  }

  let ignoreCover = condIgnoreCover;
  let ignoreDaemonic = condIgnoreDaemonic;
  let ignoreNaturalArmour = condIgnoreNaturalArmour;
  let ignoreStuffOfNightmares = false;
  let reduceDaemonic = 0;
  let ignoreTargetTb = false;
  let ignoreMeltaImmunity = false;
  let halveBsPenalties = false;
  let shieldOverloadBonus = 0;

  // Снятие свойств, отключаемых режимами оружия (Бритвоцеп-хлыст, Шреддер-навес, Сюрикен-пушка vs техника).
  const archAtk = ["character", "daemon", "demonPrince"].includes(actor.type)
    ? archetypeAttackMods(actor, {
        isMelee,
        weapon: item,
        rofMode,
        aimed: !!opts.aimed,
        fromAmbush: !!opts.fromAmbush || !!opts.surprise,
        targetIsDaemon: !!opts.targetIsDaemon,
        targetIsHeretic: !!opts.targetIsHeretic,
        longRange: !!opts.longRange
      })
    : null;
  if (archAtk) {
    tfx.dmg += Number(archAtk.dmg) || 0;
    tfx.pen += Number(archAtk.pen) || 0;
    tfx.bonusDice += Number(archAtk.bonusDice) || 0;
    tfx.reliability += Number(archAtk.reliabilityMod) || 0;
    if (archAtk.ignoreCover) ignoreCover = true;
    if (archAtk.ignoreStuffOfNightmares) ignoreStuffOfNightmares = true;
    reduceDaemonic += Number(archAtk.reduceDaemonic) || 0;
    if (archAtk.tearing) mergePropEntry(mergedEntries, { key: "tearing", rating: 0, rating2: 0 });
    if ((Number(archAtk.tearingExtra) || 0) > 0) tfx.tearingExtra = Math.max(tfx.tearingExtra, Number(archAtk.tearingExtra));
    if (archAtk.rerollDmgBest) tfx.rerollDmgBest = true;
    for (const n of (archAtk.notes || [])) {
      if (n && !tfx.notes.includes(n)) tfx.notes.push(n);
    }
  }
  const pathAtk = ["character", "daemon", "demonPrince"].includes(actor.type)
    ? aeldariPathAttackMods(actor, {
        isMelee,
        weapon: item,
        rofMode,
        aimed: !!opts.aimed,
        targetIsVehicle: !!opts.targetIsVehicle
      })
    : null;
  if (pathAtk) {
    tfx.dmg += Number(pathAtk.dmg) || 0;
    tfx.pen += Number(pathAtk.pen) || 0;
    tfx.deg += Number(pathAtk.deg) || 0;
    tfx.bonusDice += Number(pathAtk.bonusDice) || 0;
    tfx.targetEvadeMod += Number(pathAtk.targetEvadeMod) || 0;
    for (const p of (pathAtk.addProps || [])) mergePropEntry(mergedEntries, p);
    if (pathAtk.ignoreCover) ignoreCover = true;
    if (pathAtk.ignoreMeltaImmunity) ignoreMeltaImmunity = true;
    if (pathAtk.halveBsPenalties) halveBsPenalties = true;
    for (const n of (pathAtk.notes || [])) {
      if (n && !tfx.notes.includes(n)) tfx.notes.push(n);
    }
  }
  if (["character", "daemon", "demonPrince"].includes(actor.type)) {
    const w5Opts = {
      isMelee,
      weapon: item,
      rofMode,
      aimed: !!opts.aimed,
      aimTarget: opts.aimTarget || null,
      calledShot: Boolean(opts.calledShot || opts.aimTarget?.value),
      toggles: togglesList,
      talentToggles: togglesList,
      fromAmbush: !!opts.fromAmbush || !!opts.surprise,
      fromHighAltitude: !!opts.fromHighAltitude,
      closeContact: Boolean(opts.closeContact || opts.pointBlank),
      targetInCover: Boolean(opts.targetInCover || (Number(opts.cover) || 0) > 0),
      targetIsCover: Boolean(opts.targetIsCover || opts.targetInCover || (Number(opts.cover) || 0) > 0),
      targetImpaired: !!opts.targetImpaired,
      targetIsVehicle: !!opts.targetIsVehicle,
      targetIsDaemon: !!opts.targetIsDaemon,
      targetIsXenos: !!opts.targetIsXenos,
      targetIsPsyker: !!opts.targetIsPsyker,
      targetIsPossessed: !!opts.targetIsPossessed,
      targetIsMarked: !!opts.targetIsMarked,
      overwatch: !!opts.overwatch
    };
    for (const eAtk of [loyalistEliteWave5AttackMods(actor, w5Opts), wave5EliteAttackMods(actor, w5Opts), wave6AttackMods(actor, w5Opts)]) {
      if (!eAtk) continue;
      tfx.dmg += Number(eAtk.dmg) || 0;
      tfx.pen += Number(eAtk.pen) || 0;
      tfx.bonusDice += Number(eAtk.bonusDice) || 0;
      tfx.critBonus += Number(eAtk.critBonus) || 0;
      tfx.targetEvadeMod += Number(eAtk.targetEvadeMod) || 0;
      if (eAtk.ignoreCover) ignoreCover = true;
      if (eAtk.ignoreDaemonic) ignoreDaemonic = true;
      if (eAtk.ignoreNaturalArmour) ignoreNaturalArmour = true;
      if (eAtk.ignoreStuffOfNightmares) ignoreStuffOfNightmares = true;
      if (eAtk.ignoreTargetTb) ignoreTargetTb = true;
      shieldOverloadBonus += Number(eAtk.shieldOverloadBonus) || 0;
      for (const p of (eAtk.props || eAtk.addProps || [])) mergePropEntry(mergedEntries, p);
      for (const n of (eAtk.notes || [])) if (n && !tfx.notes.includes(n)) tfx.notes.push(n);
    }
  }
  if (Array.isArray(tfx.removeProps) && tfx.removeProps.length) {
    const rmSet = new Set(tfx.removeProps);
    for (let i = mergedEntries.length - 1; i >= 0; i--) {
      if (rmSet.has(mergedEntries[i]?.key)) mergedEntries.splice(i, 1);
    }
  }
  for (const tp of tfx.props) {
    mergePropEntry(mergedEntries, tp);
  }
  if (tfx.damageType) {
    effDmgType = tfx.damageType;
    if (!tfx.damageSubtype) effDmgSubtype = "";
  }
  if (tfx.damageSubtype) {
    effDmgSubtype = tfx.damageSubtype;
  }

  // Колдовское Лезвие (Witch's Edge): выбор перед боем — Force (+бPR) ИЛИ {Dueling, Reinforced, Power Field, Precise, Mighty}.
  const hasWitchsEdge = mergedEntries.some(x => x.key === "witchsEdge");
  const witchsEdgeMartial = hasWitchsEdge && togglesList.includes("wp-witchs-edge-martial");
  if (hasWitchsEdge) {
    if (witchsEdgeMartial) {
      for (const k of ["duelingWeapon", "reinforced", "powerField", "precise", "mighty"]) {
        mergePropEntry(mergedEntries, k);
      }
      tfx.notes.push("Колдовское Лезвие (боевой режим): Dueling, Reinforced, Power Field, Precise, Mighty");
    } else {
      mergePropEntry(mergedEntries, "force");
      tfx.notes.push("Колдовское Лезвие (пси-режим): Force (+бPR Dmg/Pen)");
    }
  }

  if (isMelee && bloodDancer(actor, item)) {
    mergePropEntry(mergedEntries, "powerField");
    tfx.notes.push("Кровавый Танцор · Power Field");
  }

  // Призма (Prisma X): на максимальном заряде +1d10 Dmg и +4 Pen.
  const prismaMaxOn = !isMelee && mergedEntries.some(x => x.key === "prisma") && togglesList.includes("wp-prisma-max");
  if (prismaMaxOn) {
    tfx.bonusDice = (Number(tfx.bonusDice) || 0) + 1;
    tfx.pen = (Number(tfx.pen) || 0) + 4;
    tfx.notes.push("Призма (макс. заряд): +1d10 урона, +4 Пробитие");
  }

  // Хруст (Crunch): в Борьбе S.b ÷ 2 (кроме Скорпионьей Клешни).
  const crunchActive = isMelee && mergedEntries.some(x => x.key === "crunch") && togglesList.includes("wp-crunch");
  if (crunchActive) {
    tfx.notes.push("Хруст (Борьба): автопопадание свободным действием");
  }

  // Максимальный режим (Maximal, стр. 168): добавляет Blast (2) до сборки свойств,
  // чтобы сработали попадание в Торс, доп. попадания по Орде и data-blast для укрытий.
  if (opts.maximal && mergedEntries.some(x => x.key === "maximal")) {
    const exBlast = mergedEntries.find(x => x.key === "blast");
    if (exBlast) {
      if (typeof exBlast.rating !== "string") {
        exBlast.rating = Math.max(Number(exBlast.rating) || 0, 2);
      }
    } else {
      mergedEntries.push({ key: "blast", rating: 2, rating2: 0 });
    }
  }

  const noJam = Boolean(
    applyEliteProperties(actor, item, { isMelee, unarmedAttack: opts.unarmedAttack, entries: mergedEntries, fx: tfx, opts, rofMode })
    || modFx.noJam
  );
  if (tfx.loyalDamageType) {
    effDmgType = tfx.loyalDamageType;
    effDmgSubtype = "";
  }

  // ── Боевые и фракционные черты актора (Auto-Stabilized, Natural Weapons, Living Ammunition) ──
  const combatTraits = resolveCombatTraits(actor);
  const isNaturalAttack = isNaturalOrUnarmedWeapon(item, { isMelee, unarmedAttack: opts.unarmedAttack });
  if (isNaturalAttack) {
    const nwu = combatTraits.naturalWeaponUpgrades;
    if (nwu.deadly) {
      for (let i = mergedEntries.length - 1; i >= 0; i--) {
        if (mergedEntries[i]?.key === "primitive") mergedEntries.splice(i, 1);
      }
      tfx.notes.push("Смертельное Естественное Оружие: снято свойство Primitive");
    }
    if (nwu.hasToxic) {
      const exToxic = mergedEntries.find(x => x && x.key === "toxic");
      if (exToxic) {
        if (typeof exToxic.rating !== "string") {
          exToxic.rating = Math.max(Number(exToxic.rating) || 0, nwu.toxicRating);
        }
      } else {
        mergedEntries.push({ key: "toxic", rating: nwu.toxicRating, rating2: 0 });
      }
      tfx.notes.push(`Токсичный (${nwu.toxicRating}): естественное оружие получает Toxic (${nwu.toxicRating})`);
    }
    if (nwu.warpWeapon) {
      mergePropEntry(mergedEntries, { key: "warpWeapon", rating: 0, rating2: 0 });
      tfx.notes.push("Варп-Оружие: естественное оружие получает свойство Warp Weapon");
    }
  }
  const autoStabilized = Boolean(combatTraits.autoStabilized && !isMelee && sys.weaponClass === "heavy");
  const alwaysBraced = autoStabilized;
  if (autoStabilized) {
    tfx.notes.push("Авто-Стабилизированный: тяжёлое оружие всегда считается Закреплённым (без штрафа за движение и незакреплённость)");
  }
  const livingAmmoActive = Boolean(combatTraits.livingAmmo && !isMelee);
  const clipInfinite = Boolean(livingAmmoActive || ammoSys?.clipInfinite);
  const effAmmoSys = livingAmmoActive ? { ...(ammoSys || {}), clipInfinite: true } : ammoSys;
  if (livingAmmoActive) {
    tfx.notes.push("Живые Боеприпасы: бесконечный боезапас (магазин не расходуется), оружие не заклинивает");
  }

  const wProps = resolveWeaponPropsList(mergedEntries);
  const wp     = aggregateAuto(wProps);
  if (isMelee && opts.unarmedAttack && actor.flags?.["warhammer-dbc"]?.necron?.flowingMode==="blade") {
    effDamage="1d10+5"; effDmgType="rending"; effPen0=5; wp.razorSharp=true; wp.phaseMod=true;
  }
  const toxicProp = wProps.find(p => p.key === "toxic");
  if (toxicProp) {
    wp.toxic = true;
    wp.toxicRating = Number.isFinite(Number(toxicProp.rating)) ? Number(toxicProp.rating) : 0;
  }
  if (tfx.ignoreShield || condIgnoreShield || (!isMelee && ammoSys?.ignoreShield)) wp.ignoreShield = true;
  if (condIgnoreIncorporeal || (!isMelee && ammoSys?.ignoreIncorporeal)) tfx.ignoreIncorporeal = true;
  if (!isMelee && ammoSys?.ignoreOrganicTb) tfx.ignoreOrganicTb = true;
  const silenced = !isMelee && Boolean(ammoSys?.silenced);
  const onHitEffect = (!isMelee && ammoSys?.onHitEffect && typeof ammoSys.onHitEffect === "object")
    ? ammoSys.onHitEffect
    : null;
  if (!isMelee && ammoSys?.ignoreDaemonic) ignoreDaemonic = true;
  if (!isMelee && ammoSys?.ignoreCover) ignoreCover = true;
  if (!isMelee && ammoSys?.ignoreNaturalArmour) ignoreNaturalArmour = true;
  if (onHitEffect?.ignoresDaemonic) ignoreDaemonic = true;
  if (onHitEffect?.ignoresStuffOfNightmares) ignoreStuffOfNightmares = true;
  const singleShotDmgBonus = Number(modFx.singleShotDmgBonus) || 0;
  if (witchsEdgeMartial) wp.forcePR = false;
  wp.reliabilityScore += (modFx.reliabilityMod || 0) + condRelMod + (isMelee ? 0 : (Number(ammoSys?.reliabilityMod) || 0)) + tfx.reliability;
  const ammoTearingExtra = !isMelee ? (Number(ammoSys?.tearingExtra) || 0) : 0;
  const tearingExtra = Math.max(Number(tfx.tearingExtra) || 0, ammoTearingExtra);
  if (tearingExtra > 0) wp.tearingExtra = tearingExtra;

  // ── Качество оружия ──────────────────────────────────────────────────────
  // Стрелковое: ±Надёжность; Рукопашное Best: +1 урон; Best: теряет Primitive.
  // (Мод теста для рукопашного применяется в _showAttackDialog → threshold.)
  const qAuto = qualityEffects(item).auto;
  if (!isMelee) wp.reliabilityScore += qAuto.reliabilityMod || 0;
  if (noJam || livingAmmoActive) wp.reliabilityScore = Math.max(2, wp.reliabilityScore);
  if (qAuto.losesPrimitive || (isNaturalAttack && combatTraits.naturalWeaponUpgrades.deadly)) wp.primitive = false;
  // Приём «Оглушить» игнорирует Primitive (стр. 38).
  if (opts.techniqueOpts?.ignorePrimitive) wp.primitive = false;
  // Психосиловое оружие в руках НЕ-псайкера (стр. 167): теряет Reinforced и становится Primitive (если не Best.Q).
  // Матрица Галатея позволяет Чародею использовать Force-оружие как псайкеру.
  const isPsyker = !!actor.system.isPsyker || hasGalateaForceAccess(actor, item);
  if (wp.forcePR && !isPsyker) {
    wp.reinforced = false;
    if (!qAuto.losesPrimitive) wp.primitive = true;
  }

  // Эффективные параметры магазина и RoF с учётом модификаций и боеприпаса
  const effMagMax = effectiveClip(item, modFx, isMelee ? null : loadedAmmo);
  const { single: effRofSingle, semi: effRofSemi, full: effRofFull } = effectiveRoF(item, modFx, isMelee ? null : loadedAmmo);
  const hasMag    = effMagMax > 0;

  // Мельта/Рассеивание зависят от дистанции — флаг приходит из диалога
  const shortRange = !!opts.shortRange;
  // В упор / в рукопашной (Рассеивание даёт +1d10 только здесь, стр. 170)
  const pointBlank = !!opts.pointBlank;
  // Выбранная полоса дальности (у оружия со своими бонусами по дистанции).
  const bandList   = Array.isArray(sys.rangeBands) ? sys.rangeBands : [];
  const band       = bandList[Number(opts.bandIdx)] || null;
  // Максимальный режим (Maximal) — флаг из диалога
  const maximalOn  = !!(opts.maximal && wp.maximal);

  const ammoDmgMod  = ammoSys?.damageMod         ?? 0;
  const ammoPenMod  = ammoSys?.penetrationMod    ?? 0;
  const ammoRngMult = (ammoSys?.rangeMultiplier ?? 1) * (tfx.loyalRangeMult ?? 1);
  const ammoRngAdd  = ammoSys?.rangeMod          ?? 0;
  const ammoSpecial = ammoSys?.special           || "";

  const isSingleRof = rofMode === "single";
  const isSemiRof   = rofMode === "semi" || rofMode === "wideSemi";
  const isFullRof   = rofMode === "full" || rofMode === "wideFull";
  const modeAtkMod  = isSingleRof ? (modFx.singleShotMod || 0)
    : isSemiRof ? ((modFx.semiMod || 0) + (isMelee ? 0 : (Number(ammoSys?.semiMod) || 0)))
    : isFullRof ? ((modFx.fullMod || 0) + (isMelee ? 0 : (Number(ammoSys?.fullMod) || 0)))
    : 0;
  const modeDmgMod  = isSingleRof ? (modFx.singleDmgMod || 0)
    : isSemiRof ? (modFx.semiDmgMod || 0)
    : isFullRof ? (modFx.fullDmgMod || 0)
    : 0;
  const aimExtraMod         = (modFx.aimMod || 0) + (isMelee ? 0 : (Number(ammoSys?.aimMod) || 0));
  const calledShotMod       = modFx.calledShotMod || 0;
  const pointBlankRange     = (Number(modFx.pointBlankRange) > 0) ? Number(modFx.pointBlankRange) : 3;
  const critFailMod         = Number(modFx.critFailMod) || 0;
  const critFailAt          = Math.max(1, Math.min(100, 96 + critFailMod));
  // Monofilament (X): Критический эффект и Экстремальный урон +2.
  // Prisma (X): Критический эффект и Экстремальный урон +⌊X/2⌋ (+1 к X при Экзархе Теневых Фантомов).
  const hasSpectreExarch = actor?.items?.some?.(i => i.type === "talent" && /Exarch of the Shadow Spectres|Экзарх Теневых Фантомов/i.test(i.name || ""));
  const effPrismaRating = wp.prismaRating > 0 ? (wp.prismaRating + (hasSpectreExarch ? 1 : 0)) : 0;
  const propCritBonus = (wp.monofilamentRating > 0 ? 2 : 0) + (effPrismaRating > 0 ? Math.floor(effPrismaRating / 2) : 0);
  const extraCritBonus      = (Number(modFx.critBonus) || 0) + condCritBonus + (isMelee ? 0 : (Number(ammoSys?.critBonus) || 0)) + propCritBonus;
  const totalCritBonus      = (Number(tfx.critBonus) || 0) + extraCritBonus;
  const extraExtremeLevel   = (Number(tfx.extraExtremeLevel) || 0) + propCritBonus;
  const closeDodge = !isMelee && opts.myrmidon ? myrmidonShot(actor,item)?.dodge || 0 : 0;
  const targetEvadeMod      = closeDodge + (Number(modFx.targetEvadeMod) || 0) + condEvadeMod + (isMelee ? 0 : (Number(ammoSys?.targetEvadeMod) || 0)) + (Number(tfx.targetEvadeMod) || 0);
  const shieldRatingPenalty = (Number(modFx.shieldRatingPenalty) || 0) + (isMelee ? 0 : (Number(ammoSys?.shieldRatingPenalty) || 0)) + (Number(tfx.shieldRatingPenalty) || 0);
  const noDamage            = !isMelee && Boolean(ammoSys?.noDamage || tfx.noDamage);
  const dieSizeOverride     = !isMelee ? (Number(ammoSys?.dieSizeOverride) || 0) : 0;
  const extraSwiftHit       = (Number(modFx.extraSwiftHit) || 0) + condExtraSwiftHit;
  const avgDamage           = Boolean(modFx.avgDamage);
  const noForcePen          = Boolean(modFx.noForcePen);
  const powerFieldChance    = Number(modFx.powerFieldChance) || 0;
  const painOnHit           = Number(modFx.painOnPierced) || 0;
  const painOnLiving        = Number(modFx.painOnPiercedLiving) || 0;
  const painBonus           = Number(modFx.painBonusOnPain) || 0;
  const shockingPenPerMono  = Number(modFx.shockingPenPerMono) || 0;
  const resonanceDouble     = Boolean(modFx.resonanceDouble);

  return {
    sys,
    chars,
    isThrown,
    isGrenade,
    isMelee,
    isPsyker,
    profile,
    effDamage,
    effDmgType,
    effDmgSubtype,
    effPen0,
    dmgSubtypeTag,
    modFx,
    loadedAmmo,
    ammoSys: effAmmoSys,
    clipInfinite,
    livingAmmo: livingAmmoActive,
    autoStabilized,
    alwaysBraced,
    ignoreHeavyMovePenalty: autoStabilized,
    isNaturalAttack,
    combatTraits,
    archAtk,
    pathAtk,
    noJam,
    singleShotDmgBonus,
    ignoreCover,
    ignoreDaemonic,
    ignoreNaturalArmour,
    ignoreStuffOfNightmares,
    reduceDaemonic,
    ignoreTargetTb,
    ignoreMeltaImmunity,
    halveBsPenalties,
    shieldOverloadBonus,
    silenced,
    onHitEffect,
    ammoDmgMod,
    ammoPenMod,
    ammoRngMult,
    ammoRngAdd,
    ammoDmgType,
    ammoSpecial,
    condDmg,
    condPen,
    condDmgDice,
    condEvadeCost,
    condPenMult,
    extraSwiftHit,
    avgDamage,
    noForcePen,
    powerFieldChance,
    painOnHit,
    painOnLiving,
    painBonus,
    shockingPenPerMono,
    resonanceDouble,
    modeAtkMod,
    modeDmgMod,
    aimExtraMod,
    calledShotMod,
    pointBlankRange,
    critFailMod,
    critFailAt,
    extraCritBonus,
    totalCritBonus,
    extraExtremeLevel,
    effPrismaRating,
    crunchActive,
    targetEvadeMod,
    shieldRatingPenalty,
    noDamage,
    dieSizeOverride,
    tearingExtra,
    offDmgMod,
    offPenMod,
    offNote,
    feralOldWaysNote,
    tfx,
    wProps,
    wp,
    qAuto,
    effMagMax,
    effRofSingle,
    effRofSemi: effRofSemi ? effRofSemi + (tfx.loyalRof || 0) : effRofSemi,
    effRofFull: effRofFull ? effRofFull + (tfx.loyalRof || 0) : effRofFull,
    hasMag,
    shortRange,
    pointBlank,
    band,
    maximalOn
  };
}
