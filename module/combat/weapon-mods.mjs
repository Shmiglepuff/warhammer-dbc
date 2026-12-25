// module/combat/weapon-mods.mjs
// ─────────────────────────────────────────────────────────────────────────────
//  Модификации оружия: привязка к оружию и агрегация эффектов.
//  Модификация — Item типа "weaponMod" с system.installedOn = id оружия.
//  Также учитывает поддерживаемые психосилы и ActiveEffect с weaponBuff.
// ─────────────────────────────────────────────────────────────────────────────

import { evaluatePsyEffects } from "./psy-effects.mjs";
import { evaluateTechEffects } from "./tech-effects.mjs";
import { qualityEffects } from "../constants/quality.mjs";
import { NS } from "../helpers/html.mjs";
import { actorItemsArray } from "../helpers/utils.mjs";

function _iterEffects(actor) {
  const ef = actor?.effects;
  if (!ef) return [];
  if (Array.isArray(ef)) return ef;
  if (Array.isArray(ef.contents)) return ef.contents;
  if (typeof ef[Symbol.iterator] === "function") return [...ef];
  return [];
}

function _getItem(actor, id) {
  if (!actor || !id) return null;
  if (typeof actor.items?.get === "function") return actor.items.get(id) || null;
  return actorItemsArray(actor).find(i => i?.id === id) || null;
}

function _ammoData(ammo) {
  if (!ammo) return null;
  return ammo.system && typeof ammo.system === "object" ? ammo.system : ammo;
}

function _normPropEntry(p) {
  if (!p) return null;
  if (typeof p === "string") return p ? { key: p, rating: 0, rating2: 0 } : null;
  if (!p.key) return null;
  return {
    key: String(p.key),
    rating: p.rating ?? 0,
    rating2: p.rating2 ?? 0,
    ...(p.ratingText ? { ratingText: String(p.ratingText) } : {}),
    ...(p.rating2Text ? { rating2Text: String(p.rating2Text) } : {})
  };
}

/**
 * Сливает одно свойство `entry` в массив `list`:
 *  • если строковый рейтинг-формула (напр. «2d10» / «1d10») задан у нового свойства — он заменяет старый;
 *  • если строковый рейтинг у существующего, а у нового пусто/0 — сохраняем существующий;
 *  • для числовых рейтингов берём Math.max (кроме `extreme`, где меньший порог сильнее → Math.min);
 *  • знаковый `rating2` сохраняется без обрезания до >= 0.
 */
export function mergePropEntry(list, rawEntry) {
  const p = _normPropEntry(rawEntry);
  if (!p || !Array.isArray(list)) return;
  const existing = list.find(x => x && x.key === p.key);
  if (existing) {
    const newRStr = typeof p.rating === "string" && p.rating.trim() !== "";
    const oldRStr = typeof existing.rating === "string" && existing.rating.trim() !== "";
    if (newRStr) existing.rating = p.rating.trim();
    else if (!oldRStr) {
      const oldR = Number(existing.rating) || 0;
      const newR = Number(p.rating) || 0;
      if (p.key === "extreme") {
        existing.rating = (oldR > 0 && newR > 0) ? Math.min(oldR, newR) : (oldR > 0 ? oldR : newR);
      } else {
        existing.rating = Math.max(oldR, newR);
      }
    }

    const newR2Str = typeof p.rating2 === "string" && p.rating2.trim() !== "";
    const oldR2Str = typeof existing.rating2 === "string" && existing.rating2.trim() !== "";
    if (newR2Str) existing.rating2 = p.rating2.trim();
    else if (!oldR2Str) {
      const oldR2 = Number(existing.rating2) || 0;
      const newR2 = Number(p.rating2) || 0;
      if (oldR2 === 0) existing.rating2 = newR2;
      else if (newR2 === 0) existing.rating2 = oldR2;
      else existing.rating2 = Math.abs(newR2) >= Math.abs(oldR2) ? newR2 : oldR2;
    }
    if (p.ratingText) existing.ratingText = p.ratingText;
    if (p.rating2Text) existing.rating2Text = p.rating2Text;
  } else {
    list.push({
      key: p.key,
      rating: p.rating,
      rating2: p.rating2,
      ...(p.ratingText ? { ratingText: p.ratingText } : {}),
      ...(p.rating2Text ? { rating2Text: p.rating2Text } : {})
    });
  }
}

// Свойства, для которых рейтинг ≤ 0 означает отсутствие свойства (при уменьшении через delta < 0 — удаляем).
const POSITIVE_ONLY_DELTA_PROPS = new Set([
  "blast", "smoke", "felling", "proven", "deflagrate", "devastating",
  "wrecker", "crippling", "corrosive", "storm", "multiStrike", "surge", "rad", "recoil"
]);

function _applyPropDeltas(list, deltas) {
  if (!Array.isArray(list) || !Array.isArray(deltas) || !deltas.length) return;
  for (const d of deltas) {
    if (!d || !d.key) continue;
    const key = String(d.key);
    const delta = Number(d.delta) || 0;
    const idx = list.findIndex(x => x && x.key === key);
    if (idx >= 0) {
      const existing = list[idx];
      if (typeof existing.rating === "string" && existing.rating.trim() !== "") continue;
      const next = (Number(existing.rating) || 0) + delta;
      if (delta < 0 && next <= 0 && (d.removeIfZero || POSITIVE_ONLY_DELTA_PROPS.has(key))) {
        list.splice(idx, 1);
      } else if (key === "extreme") {
        existing.rating = Math.max(1, next);
      } else {
        existing.rating = next;
      }
    } else if (d.base !== undefined && d.base !== null) {
      const baseVal = typeof d.base === "string" ? d.base : (Number(d.base) || 0);
      list.push({ key, rating: baseVal, rating2: d.rating2 ?? 0 });
    } else if (d.createIfMissing) {
      list.push({ key, rating: delta, rating2: d.rating2 ?? 0 });
    }
  }
}

function _weaponMatchesBuffScope(weapon, scope = "equipped") {
  const s = weapon?.system || {};
  if (scope === "equipped") return Boolean(s.equipped);
  if (scope === "melee") return s.weaponClass === "melee";
  if (scope === "ranged") return s.weaponClass !== "melee";
  if (scope === "force") {
    return (s.weaponProps || []).some(p => p?.key === "force" || p?.key === "witchsEdge");
  }
  return true;
}

function _weaponMatchesBuffFilter(weapon, filter) {
  if (!Array.isArray(filter) || !filter.length) return true;
  if (!weapon) return false;
  const s = weapon.system || {};
  const wt = String(s.weaponType || "").toLowerCase();
  const wc = String(s.weaponClass || "").toLowerCase();
  const name = String(weapon.name || "").toLowerCase().replace(/ё/g, "е");
  const special = String(s.special || "").toLowerCase().replace(/ё/g, "е");
  const props = (Array.isArray(s.weaponProps) ? s.weaponProps : [])
    .map(p => String(typeof p === "string" ? p : (p?.key || "")).toLowerCase())
    .filter(Boolean);
  const tags = (Array.isArray(s.tags) ? s.tags : [])
    .map(t => String(t || "").toLowerCase().replace(/ё/g, "е"))
    .filter(Boolean);
  const hay = `${name} ${wt} ${wc} ${special} ${props.join(" ")} ${tags.join(" ")}`;
  return filter.some(raw => {
    const tok = String(raw || "").trim().toLowerCase().replace(/ё/g, "е");
    if (!tok) return false;
    if (tok === "bolter" || tok === "bolt") return wt === "bolt" || wt === "bolter" || hay.includes("bolt") || hay.includes("болт");
    if (tok === "melta" || tok === "fusion") return wt === "melta" || wt === "fusion" || props.includes("melta") || hay.includes("melta") || hay.includes("мельт") || hay.includes("fusion") || hay.includes("фузион");
    if (tok === "flame" || tok === "flamer") return wt === "flame" || props.includes("flame") || hay.includes("flame") || hay.includes("огнем") || hay.includes("incinerator") || hay.includes("инсинератор");
    if (tok === "laser" || tok === "las") return wt === "laser" || wt === "las" || hay.includes("las") || hay.includes("лаз");
    if (tok === "plasma") return wt === "plasma" || hay.includes("plasma") || hay.includes("плазм");
    if (tok === "shuriken") return wt === "shuriken" || hay.includes("shuriken") || hay.includes("сюрикен");
    if (tok === "splinter") return wt === "splinter" || hay.includes("splinter") || hay.includes("осколоч");
    if (tok === "solid" || tok === "sp") return wt === "solid" || wt === "sp" || hay.includes("solid") || hay.includes("твердотел") || hay.includes("shotgun") || hay.includes("дробов");
    if (tok === "power") return wt === "power" || props.includes("powerfield") || hay.includes("power") || hay.includes("силов");
    if (tok === "chain") return wt === "chain" || hay.includes("chain") || hay.includes("цепн") || hay.includes("eviscerator") || hay.includes("эвисцератор");
    if (tok === "melee") return wc === "melee";
    if (tok === "ranged") return wc !== "melee";
    return wt === tok || wc === tok || props.includes(tok) || tags.includes(tok) || hay.includes(tok);
  });
}

function _applyWeaponBuffToFx(fx, wb, extraNoJam = false) {
  fx.damageMod += Number(wb.damageMod ?? wb.dmg ?? 0) || 0;
  fx.penMod += Number(wb.penMod ?? wb.pen ?? 0) || 0;
  fx.rangeMod += Number(wb.rangeMod) || 0;
  fx.reliabilityMod += Number(wb.reliabilityMod ?? wb.reliability ?? 0) || 0;
  if (wb.noJam || extraNoJam) fx.noJam = true;
  fx.singleShotDmgBonus += Number(wb.singleShotDmgBonus) || 0;
  if (wb.damageType) fx.damageType = wb.damageType;
  if (wb.damageSubtype) fx.damageSubtype = wb.damageSubtype;
  for (const p of (wb.addProps || [])) fx.addProps.push(p);
}

/** Все установленные на данное оружие модификации (среди предметов актора). */
export function getInstalledMods(actor, weapon) {
  if (!actor || !weapon) return [];
  return actorItemsArray(actor).filter(i =>
    i.type === "weaponMod" && i.system?.installedOn === weapon.id
  );
}

/**
 * Сворачивает эффекты всех установленных модификаций в один объект.
 * Числовые — складываются; множители (rangeMult/clipMult/reloadMult) — перемножаются;
 * булевы (shieldBlastDouble) — ИЛИ; переопределения (*Set/pointBlankRange/damageType/damageSubtype) — последнее непустое.
 * addProps — список {key,rating,rating2}; removeProps — массив ключей; propDeltas — {key,delta,base?};
 * condMods — условные модификаторы с source = именем модификации.
 */
export function getModEffects(actor, weapon) {
  const fx = {
    attackMod: 0, damageMod: 0, dmgDiceMod: 0, penMod: 0, rangeMod: 0, rangeMult: 1,
    clipMod: 0, clipMult: 1, clipSet: 0,
    rofSemiMod: 0, rofFullMod: 0, rofSemiSet: -1, rofFullSet: -1,
    reliabilityMod: 0, balanceMod: 0, balanceSet: "", penSet: 0,
    parryMod: 0, shieldApMod: 0, shieldBlastDouble: false,
    singleShotMod: 0, semiMod: 0, fullMod: 0, aimMod: 0, calledShotMod: 0,
    singleDmgMod: 0, semiDmgMod: 0, fullDmgMod: 0,
    reloadMod: 0, reloadMult: 1, pointBlankRange: 0,
    critFailMod: 0, critBonus: 0, targetEvadeMod: 0, shieldRatingPenalty: 0,
    painOnPierced: 0, painOnPiercedLiving: 0, painBonusOnPain: 0,
    extraSwiftHit: 0, avgDamage: false, powerFieldChance: 0,
    shockingPenPerMono: 0, resonanceDouble: false, noForcePen: false, galateaForce: false,
    sightsWithoutAim: false, ignoreLongRangeAim: false, ignoreDarknessAim: false,
    ignoreSmokeAim: false, ignoreSpeedAim: false,
    shieldDeflector: 0, defensiveDomeShield: 0, safeGuardArmAp: 0, stealthPenalty: 0,
    weightPct: 0, noJam: false, singleShotDmgBonus: 0,
    damageType: "", damageSubtype: "",
    addProps: [], removeProps: [], propDeltas: [], condMods: [], names: []
  };
  // Бонусы от Материалов (modGroup === "materials") по правилам не складываются — берётся наибольший Dmg/Pen.
  let matDmgMax = 0, matPenMax = 0, matDmgMin = 0, matPenMin = 0;
  for (const mod of getInstalledMods(actor, weapon)) {
    const e = mod.system?.effects || {};
    const isMaterial = mod.system?.modGroup === "materials";
    fx.attackMod           += Number(e.attackMod)           || 0;
    const dMod = Number(e.damageMod) || 0;
    const pMod = Number(e.penMod) || 0;
    if (isMaterial) {
      if (dMod > 0) matDmgMax = Math.max(matDmgMax, dMod);
      else if (dMod < 0) matDmgMin = Math.min(matDmgMin, dMod);
      if (pMod > 0) matPenMax = Math.max(matPenMax, pMod);
      else if (pMod < 0) matPenMin = Math.min(matPenMin, pMod);
    } else {
      fx.damageMod         += dMod;
      fx.penMod            += pMod;
    }
    fx.dmgDiceMod          += Number(e.dmgDiceMod)          || 0;
    fx.rangeMod            += Number(e.rangeMod)            || 0;
    fx.rangeMult           *= (Number(e.rangeMult) > 0 ? Number(e.rangeMult) : 1);
    fx.clipMod             += Number(e.clipMod)             || 0;
    fx.clipMult            *= (Number(e.clipMult) > 0 ? Number(e.clipMult) : 1);
    fx.rofSemiMod          += Number(e.rofSemiMod)          || 0;
    fx.rofFullMod          += Number(e.rofFullMod)          || 0;
    fx.reliabilityMod      += Number(e.reliabilityMod)      || 0;
    fx.balanceMod          += Number(e.balanceMod)          || 0;
    fx.parryMod            += Number(e.parryMod)            || 0;
    fx.shieldApMod         += Number(e.shieldApMod)         || 0;
    fx.singleShotMod       += Number(e.singleShotMod)       || 0;
    fx.semiMod             += Number(e.semiMod)             || 0;
    fx.fullMod             += Number(e.fullMod)             || 0;
    fx.aimMod              += Number(e.aimMod)              || 0;
    fx.calledShotMod       += Number(e.calledShotMod)       || 0;
    fx.singleDmgMod        += Number(e.singleDmgMod)        || 0;
    fx.semiDmgMod          += Number(e.semiDmgMod)          || 0;
    fx.fullDmgMod          += Number(e.fullDmgMod)          || 0;
    fx.reloadMod           += Number(e.reloadMod)           || 0;
    fx.reloadMult          *= (Number(e.reloadMult) > 0 ? Number(e.reloadMult) : 1);
    fx.critFailMod         += Number(e.critFailMod)         || 0;
    fx.critBonus           += Number(e.critBonus)           || 0;
    fx.targetEvadeMod      += Number(e.targetEvadeMod)      || 0;
    fx.shieldRatingPenalty += Number(e.shieldRatingPenalty) || 0;
    fx.painOnPierced       += Number(e.painOnPierced)       || 0;
    fx.painOnPiercedLiving += Number(e.painOnPiercedLiving) || 0;
    fx.painBonusOnPain     += Number(e.painBonusOnPain)     || 0;
    fx.extraSwiftHit       += Number(e.extraSwiftHit)       || 0;
    fx.powerFieldChance     = Math.max(fx.powerFieldChance, Number(e.powerFieldChance) || 0);
    fx.shockingPenPerMono  += Number(e.shockingPenPerMono)  || 0;
    fx.shieldDeflector      = Math.max(fx.shieldDeflector, Number(e.shieldDeflector) || 0);
    fx.defensiveDomeShield  = Math.max(fx.defensiveDomeShield, Number(e.defensiveDomeShield) || 0);
    fx.safeGuardArmAp       = Math.max(fx.safeGuardArmAp, Number(e.safeGuardArmAp) || 0);
    fx.stealthPenalty      += Number(e.stealthPenalty)      || 0;
    fx.weightPct           += Number(e.weightPct)           || 0;

    if (e.shieldBlastDouble) fx.shieldBlastDouble = true;
    if (e.avgDamage)         fx.avgDamage = true;
    if (e.resonanceDouble)   fx.resonanceDouble = true;
    if (e.noForcePen)        fx.noForcePen = true;
    if (e.galateaForce)      fx.galateaForce = true;
    if (e.sightsWithoutAim)  fx.sightsWithoutAim = true;
    if (e.ignoreLongRangeAim) fx.ignoreLongRangeAim = true;
    if (e.ignoreDarknessAim) fx.ignoreDarknessAim = true;
    if (e.ignoreSmokeAim)    fx.ignoreSmokeAim = true;
    if (e.ignoreSpeedAim)    fx.ignoreSpeedAim = true;

    if (Number(e.clipSet) > 0) fx.clipSet = Number(e.clipSet);
    if (e.rofSemiSet !== undefined && e.rofSemiSet !== null && Number(e.rofSemiSet) >= 0) {
      fx.rofSemiSet = Number(e.rofSemiSet);
    }
    if (e.rofFullSet !== undefined && e.rofFullSet !== null && Number(e.rofFullSet) >= 0) {
      fx.rofFullSet = Number(e.rofFullSet);
    }
    if (e.balanceSet !== undefined && e.balanceSet !== null && String(e.balanceSet).trim() !== "") {
      fx.balanceSet = e.balanceSet;
    }
    if (Number(e.penSet) > 0) fx.penSet = Number(e.penSet);
    if (Number(e.pointBlankRange) > 0) fx.pointBlankRange = Number(e.pointBlankRange);

    const dtOv = e.damageTypeOverride || e.damageType;
    if (dtOv) fx.damageType = String(dtOv);
    if (e.damageSubtype) fx.damageSubtype = String(e.damageSubtype);

    for (const p of (e.addProps || [])) fx.addProps.push(p);
    for (const k of (e.removeProps || [])) fx.removeProps.push(k);
    for (const pd of (e.propDeltas || [])) {
      if (!pd || !pd.key) continue;
      fx.propDeltas.push({
        key: String(pd.key),
        delta: Number(pd.delta) || 0,
        ...(pd.base !== undefined ? { base: pd.base } : {}),
        ...(pd.rating2 !== undefined ? { rating2: pd.rating2 } : {}),
        ...(pd.createIfMissing ? { createIfMissing: true } : {}),
        ...(pd.removeIfZero !== undefined ? { removeIfZero: Boolean(pd.removeIfZero) } : {})
      });
    }
    for (const cm of (e.condMods || [])) {
      if (!cm) continue;
      fx.condMods.push({
        ...cm,
        label:   cm.label || "",
        atk:     Number(cm.atk) || 0,
        dmg:     Number(cm.dmg) || 0,
        pen:     Number(cm.pen) || 0,
        dmgDice: Number(cm.dmgDice) || 0,
        painCost: Number(cm.painCost) || 0,
        critBonus: Number(cm.critBonus) || 0,
        targetEvadeMod: Number(cm.targetEvadeMod) || 0,
        evadeCost: Number(cm.evadeCost) || 0,
        penMult: Number(cm.penMult) || 0,
        extraSwiftHit: Number(cm.extraSwiftHit) || 0,
        reliabilityMod: Number(cm.reliabilityMod) || 0,
        wp:      Array.isArray(cm.wp) ? cm.wp : [],
        rm:      Array.isArray(cm.rm) ? cm.rm : [],
        note:    cm.note || "",
        source:  cm.source || mod.name || ""
      });
    }
    fx.names.push(mod.name);
  }
  fx.damageMod += matDmgMax + matDmgMin;
  fx.penMod    += matPenMax + matPenMin;

  // ── Усиление от поддерживаемых психосил (PR-масштабируемый weaponBuff) ──
  const seenPowerNames = new Set();
  const basePR = Number(actor?.system?.psyker?.rating) || 0;
  const curPR  = Number(actor?.system?.psyker?.currentRating) || 0;
  for (const power of actorItemsArray(actor)) {
    if (power?.type !== "psychicPower" || !power.system?.isSustained) continue;
    if ((power.system?.effects?.targetScope || "self") === "enemies") continue;
    const wbRaw = power.system?.effects?.weaponBuff;
    if (!wbRaw || !wbRaw.enabled) continue;
    if (!_weaponMatchesBuffScope(weapon, wbRaw.scope || "equipped")) continue;
    if (!_weaponMatchesBuffFilter(weapon, wbRaw.weaponFilter)) continue;
    const pr = Number(power.system?.manifestedEPR) || curPR || basePR;
    const deg = Number(power.system?.manifestedDoS) || 1;
    const ev = evaluatePsyEffects(power, { pr, basePR, currentPR: curPR, deg, actor });
    const wb = ev.weaponBuff;
    _applyWeaponBuffToFx(fx, wb);
    fx.names.push(power.name);
    seenPowerNames.add(power.name);
  }

  // ── Усиление от поддерживаемых / пассивных Техночудес (weaponBuff) ──
  for (const power of actorItemsArray(actor)) {
    if (power?.type !== "techPower" || !(power.system?.sustained || power.system?.miracleType === "passive")) continue;
    if ((power.system?.effects?.targetScope || "self") === "enemies") continue;
    const wbRaw = power.system?.effects?.weaponBuff;
    if (!wbRaw || !wbRaw.enabled) continue;
    if (!_weaponMatchesBuffScope(weapon, wbRaw.scope || "equipped")) continue;
    if (!_weaponMatchesBuffFilter(weapon, wbRaw.weaponFilter)) continue;
    const ev = evaluateTechEffects(power, {
      actor,
      x: Number(power.system?.activatedX) || Number(power.system?.rating) || 1,
      deg: Number(power.system?.activatedDoS) || 1,
      ironIbDelta: Number(power.system?.activatedIbDelta) || 0
    });
    const wb = ev.weaponBuff;
    _applyWeaponBuffToFx(fx, wb);
    fx.names.push(power.name);
    seenPowerNames.add(power.name);
  }

  // ── Усиление от временных ActiveEffect психосил (наложенных на союзника/себя) ──
  for (const ef of _iterEffects(actor)) {
    if (!ef || ef.disabled === true || ef.isSuppressed === true) continue;
    const pe = ef.flags?.[NS]?.psyEffect;
    const fm = ef.flags?.[NS]?.faithMiracle;
    const wb = pe?.weaponBuff;
    if (!wb || !wb.enabled) continue;
    const pName = String(pe.powerName || ef.name || "Психосила");
    if (seenPowerNames.has(pName)) continue;
    if (!_weaponMatchesBuffScope(weapon, wb.scope || "equipped")) continue;
    const wf = Array.isArray(wb.weaponFilter) && wb.weaponFilter.length
      ? wb.weaponFilter
      : (Array.isArray(fm?.weaponFilter) ? fm.weaponFilter : null);
    if (!_weaponMatchesBuffFilter(weapon, wf)) continue;
    _applyWeaponBuffToFx(fx, wb, Boolean(fm?.noJam));
    fx.names.push(pName);
    seenPowerNames.add(pName);
  }

  return fx;
}

/**
 * Эффективная дальность стрелкового оружия (стр. 35, полосы от Rng): базовая Rng
 * × множители модификаций и заряженного патрона + их прибавки.
 * → { base, mult, add, eff } (eff — в метрах, не меньше 0).
 */
export function effectiveRange(actor, weapon, modFx = null) {
  const s = weapon?.system || {};
  const fx = modFx || getModEffects(actor, weapon);
  const ammo = s.loadedAmmoId ? _getItem(actor, s.loadedAmmoId)?.system : null;
  const mult = (fx.rangeMult || 1) * (Number(ammo?.rangeMultiplier) || 1);
  const add  = (fx.rangeMod || 0) + (Number(ammo?.rangeMod) || 0);
  const base = Number(s.range) || 0;
  return { base, mult, add, eff: Math.max(0, Math.round(base * mult) + add) };
}

/**
 * Эффективная ёмкость магазина оружия с учётом модификаций (clipSet/clipMult/clipMod)
 * и заряженного боеприпаса (clipSet/clipMult/clipMod).
 */
export function effectiveClip(weapon, modFx = null, ammo = null) {
  const s = weapon?.system ?? weapon ?? {};
  const a = _ammoData(ammo);
  const base = Number(modFx?.clipSet) > 0 ? Number(modFx.clipSet) : (Number(s.magazineMax) || 0);
  const mMult = Number(modFx?.clipMult) > 0 ? Number(modFx.clipMult) : 1;
  let clip = Math.round(base * mMult) + (Number(modFx?.clipMod) || 0);
  if (a) {
    if (Number(a.clipSet) > 0) {
      clip = Number(a.clipSet);
    } else {
      const aMult = Number(a.clipMult);
      const mult = (Number.isFinite(aMult) && aMult > 0) ? aMult : 1;
      clip = Math.round(clip * mult) + (Number(a.clipMod) || 0);
    }
  }
  return Math.max(0, clip);
}

/**
 * Эффективная скорострельность { single, semi, full } с учётом модификаций
 * (rofSemiSet/rofFullSet/rofSemiMod/rofFullMod) и боеприпаса.
 */
export function effectiveRoF(weapon, modFx = null, ammo = null) {
  const s = weapon?.system ?? weapon ?? {};
  const a = _ammoData(ammo);
  const single = Math.max(0, Number(s.rof_single) || 0);

  let semi = (modFx?.rofSemiSet !== undefined && modFx?.rofSemiSet !== null && Number(modFx.rofSemiSet) >= 0)
    ? Number(modFx.rofSemiSet)
    : (Number(s.rof_semi) || 0);
  semi += Number(modFx?.rofSemiMod) || 0;
  if (a) {
    if (a.rofSemiSet !== undefined && a.rofSemiSet !== null && Number(a.rofSemiSet) >= 0) {
      semi = Number(a.rofSemiSet);
    } else {
      semi += Number(a.rofSemiMod) || 0;
    }
  }

  let full = (modFx?.rofFullSet !== undefined && modFx?.rofFullSet !== null && Number(modFx.rofFullSet) >= 0)
    ? Number(modFx.rofFullSet)
    : (Number(s.rof_full) || 0);
  full += Number(modFx?.rofFullMod) || 0;
  if (a) {
    if (a.rofFullSet !== undefined && a.rofFullSet !== null && Number(a.rofFullSet) >= 0) {
      full = Number(a.rofFullSet);
    } else {
      full += Number(a.rofFullMod) || 0;
    }
  }

  return { single, semi: Math.max(0, semi), full: Math.max(0, full) };
}

/**
 * Чистая функция применения свойств боеприпаса к списку свойств оружия:
 *  1) сначала удаляет ключи из ammo.removeProps;
 *  2) затем сливает ammo.properties (Math.max для чисел, сохранение/замена строковых формул кубов);
 *  3) затем применяет ammo.propDeltas.
 * Возвращает новый массив (исходный baseProps не мутирует).
 */
export function applyAmmoProps(baseProps, ammo) {
  const cloned = (baseProps ?? []).map(p => (p && typeof p === "object" ? { ...p } : _normPropEntry(p))).filter(Boolean);
  const a = _ammoData(ammo);
  if (!a) return cloned;
  const rm = new Set(a.removeProps || []);
  const result = rm.size ? cloned.filter(p => !rm.has(p.key)) : cloned;
  for (const p of (a.properties || [])) mergePropEntry(result, p);
  _applyPropDeltas(result, a.propDeltas);
  return result;
}

/**
 * Итоговый список свойств оружия с учётом модификаций и (опционально) боеприпаса:
 * собственные weaponProps − убранные модами + добавленные модами + propDeltas модов + свойства/удаления/дельты боеприпаса.
 * Возвращает массив {key, rating, rating2} (для resolveWeaponPropsList).
 */
export function mergeWeaponPropEntries(weapon, modFx, ammo = null) {
  const own = globalThis.foundry?.utils?.deepClone
    ? globalThis.foundry.utils.deepClone(weapon?.system?.weaponProps ?? [])
    : (weapon?.system?.weaponProps ?? []).map(p => ({ ...p }));
  const removed = new Set(modFx?.removeProps ?? []);
  const qAuto = weapon?.system?.quality ? qualityEffects(weapon)?.auto : null;
  if (qAuto?.losesPrimitive) removed.add("primitive");
  const result = own.filter(p => p && !removed.has(p.key));
  for (const gp of (qAuto?.grantsProps ?? [])) {
    const norm = _normPropEntry(gp);
    if (!norm || removed.has(norm.key)) continue;
    mergePropEntry(result, norm);
  }
  const chosenProp = weapon?.system?.qualityPropChoice;
  if (chosenProp && Array.isArray(qAuto?.grantsPropChoice) && qAuto.grantsPropChoice.includes(chosenProp)) {
    const norm = _normPropEntry(chosenProp);
    if (norm && !removed.has(norm.key)) mergePropEntry(result, norm);
  }
  for (const p of (modFx?.addProps ?? [])) {
    const norm = _normPropEntry(p);
    if (!norm || removed.has(norm.key)) continue;
    mergePropEntry(result, norm);
  }
  _applyPropDeltas(result, modFx?.propDeltas);
  return ammo ? applyAmmoProps(result, ammo) : result;
}
