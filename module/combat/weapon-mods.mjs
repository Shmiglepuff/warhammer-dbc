// module/combat/weapon-mods.mjs
// ─────────────────────────────────────────────────────────────────────────────
//  Модификации оружия: привязка к оружию и агрегация эффектов.
//  Модификация — Item типа "weaponMod" с system.installedOn = id оружия.
//  Также учитывает поддерживаемые психосилы и ActiveEffect с weaponBuff.
// ─────────────────────────────────────────────────────────────────────────────

import { evaluatePsyEffects } from "./psy-effects.mjs";
import { NS } from "../helpers/html.mjs";

function _iterItems(actor) {
  const it = actor?.items;
  if (!it) return [];
  if (Array.isArray(it)) return it;
  if (Array.isArray(it.contents)) return it.contents;
  if (typeof it[Symbol.iterator] === "function") return [...it];
  return [];
}

function _iterEffects(actor) {
  const ef = actor?.effects;
  if (!ef) return [];
  if (Array.isArray(ef)) return ef;
  if (Array.isArray(ef.contents)) return ef.contents;
  if (typeof ef[Symbol.iterator] === "function") return [...ef];
  return [];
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

/** Все установленные на данное оружие модификации (среди предметов актора). */
export function getInstalledMods(actor, weapon) {
  if (!actor || !weapon) return [];
  return _iterItems(actor).filter(i =>
    i.type === "weaponMod" && i.system?.installedOn === weapon.id
  );
}

/**
 * Сворачивает эффекты всех установленных модификаций в один объект.
 * Числовые — складываются; множители (rangeMult/clipMult) — перемножаются.
 * addProps — список {key,rating,rating2}; removeProps — массив ключей.
 */
export function getModEffects(actor, weapon) {
  const fx = {
    attackMod: 0, damageMod: 0, penMod: 0, rangeMod: 0, rangeMult: 1,
    clipMod: 0, clipMult: 1, rofSemiMod: 0, rofFullMod: 0,
    reliabilityMod: 0, balanceMod: 0, weightPct: 0,
    damageType: "", damageSubtype: "",
    addProps: [], removeProps: [], names: []
  };
  for (const mod of getInstalledMods(actor, weapon)) {
    const e = mod.system.effects || {};
    fx.attackMod      += e.attackMod      || 0;
    fx.damageMod      += e.damageMod      || 0;
    fx.penMod         += e.penMod         || 0;
    fx.rangeMod       += e.rangeMod       || 0;
    fx.rangeMult      *= (e.rangeMult ?? 1) || 1;
    fx.clipMod        += e.clipMod        || 0;
    fx.clipMult       *= (e.clipMult ?? 1) || 1;
    fx.rofSemiMod     += e.rofSemiMod     || 0;
    fx.rofFullMod     += e.rofFullMod     || 0;
    fx.reliabilityMod += e.reliabilityMod || 0;
    fx.balanceMod     += e.balanceMod     || 0;
    fx.weightPct      += e.weightPct      || 0;
    for (const p of (e.addProps || [])) fx.addProps.push(p);
    for (const k of (e.removeProps || [])) fx.removeProps.push(k);
    fx.names.push(mod.name);
  }

  // ── Усиление от поддерживаемых психосил (PR-масштабируемый weaponBuff) ──
  const seenPowerNames = new Set();
  const basePR = Number(actor?.system?.psyker?.rating) || 0;
  const curPR  = Number(actor?.system?.psyker?.currentRating) || 0;
  for (const power of _iterItems(actor)) {
    if (power?.type !== "psychicPower" || !power.system?.isSustained) continue;
    const wbRaw = power.system?.effects?.weaponBuff;
    if (!wbRaw || !wbRaw.enabled) continue;
    if (!_weaponMatchesBuffScope(weapon, wbRaw.scope || "equipped")) continue;
    const pr = Number(power.system?.manifestedEPR) || curPR || basePR;
    const deg = Number(power.system?.manifestedDoS) || 1;
    const ev = evaluatePsyEffects(power, { pr, basePR, currentPR: curPR, deg, actor });
    const wb = ev.weaponBuff;
    fx.damageMod += Number(wb.damageMod) || 0;
    fx.penMod    += Number(wb.penMod)    || 0;
    fx.rangeMod  += Number(wb.rangeMod)  || 0;
    if (wb.damageType)    fx.damageType    = wb.damageType;
    if (wb.damageSubtype) fx.damageSubtype = wb.damageSubtype;
    for (const p of (wb.addProps || [])) fx.addProps.push(p);
    fx.names.push(power.name);
    seenPowerNames.add(power.name);
  }

  // ── Усиление от временных ActiveEffect психосил (наложенных на союзника/себя) ──
  for (const ef of _iterEffects(actor)) {
    if (!ef || ef.disabled === true || ef.isSuppressed === true) continue;
    const pe = ef.flags?.[NS]?.psyEffect;
    const wb = pe?.weaponBuff;
    if (!wb || !wb.enabled) continue;
    const pName = String(pe.powerName || ef.name || "Психосила");
    if (seenPowerNames.has(pName)) continue;
    if (!_weaponMatchesBuffScope(weapon, wb.scope || "equipped")) continue;
    fx.damageMod += Number(wb.damageMod) || 0;
    fx.penMod    += Number(wb.penMod)    || 0;
    fx.rangeMod  += Number(wb.rangeMod)  || 0;
    if (wb.damageType)    fx.damageType    = wb.damageType;
    if (wb.damageSubtype) fx.damageSubtype = wb.damageSubtype;
    for (const p of (wb.addProps || [])) fx.addProps.push(p);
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
  const ammo = s.loadedAmmoId ? actor?.items?.get(s.loadedAmmoId)?.system : null;
  const mult = (fx.rangeMult || 1) * (Number(ammo?.rangeMultiplier) || 1);
  const add  = (fx.rangeMod || 0) + (Number(ammo?.rangeMod) || 0);
  const base = Number(s.range) || 0;
  return { base, mult, add, eff: Math.max(0, Math.round(base * mult) + add) };
}

/**
 * Итоговый список свойств оружия с учётом модификаций:
 * собственные weaponProps + добавленные модами − убранные модами.
 * Возвращает массив {key, rating, rating2} (для resolveWeaponPropsList).
 */
export function mergeWeaponPropEntries(weapon, modFx) {
  const own = globalThis.foundry?.utils?.deepClone
    ? globalThis.foundry.utils.deepClone(weapon?.system?.weaponProps ?? [])
    : (weapon?.system?.weaponProps ?? []).map(p => ({ ...p }));
  const removed = new Set(modFx?.removeProps ?? []);
  const result = own.filter(p => !removed.has(p.key));
  for (const p of (modFx?.addProps ?? [])) {
    if (removed.has(p.key)) continue;
    const existing = result.find(x => x.key === p.key);
    if (existing) {
      // Берём больший рейтинг, если свойство уже есть (строковые — формулы кубика — не максимизируем)
      existing.rating  = (typeof existing.rating === "string" || typeof p.rating === "string")
        ? (existing.rating || p.rating || 0)
        : Math.max(existing.rating  || 0, p.rating  || 0);
      // rating2 может быть формулой кубика (строка, напр. «2d10») — не вычисляем max.
      existing.rating2 = (typeof existing.rating2 === "string" || typeof p.rating2 === "string")
        ? (existing.rating2 || p.rating2 || 0)
        : Math.max(existing.rating2 || 0, p.rating2 || 0);
    } else {
      result.push({ key: p.key, rating: p.rating || 0, rating2: p.rating2 || 0 });
    }
  }
  return result;
}
