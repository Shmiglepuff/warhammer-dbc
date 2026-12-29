// module/seed/world-sync/match-diff.mjs
// Сопоставление предметов актёра с каноническим каталогом и расчёт патчей diffItemPatch.

import { isManagedImg, itemIconFor } from "../../constants/item-icons.mjs";
import { SYSTEM_DEFAULTS } from "../../data/defaults.mjs";
import { getManualFieldSet } from "../../helpers/item-manual-fields.mjs";
import {
  ITEM_RENAMES,
  ACTOR_SYNC_KEYS,
  IMPLANT_SHIELD_DEF_KEYS,
  COMPONENT_WEAPON_DEF_KEYS,
  DRUG_ADDICTION_DEF_KEYS,
  PARAMETRIC_TRAIT_RE,
  EFFECTS_OWNER_TYPES
} from "./config.mjs";
import {
  normSyncName,
  enHalf,
  ruHalf,
  halvesCompatible,
  deepEqual,
  cloneVal,
  getFlagSafe
} from "./utils.mjs";

function isVehicleMounted(vm) {
  return Boolean(vm && typeof vm === "object" ? vm.isMounted : vm);
}

export function pickBestCandidate(item, candidates, { actorType = "" } = {}) {
  if (item.type === "techPower" && item.system?.book !== "necrons") {
    candidates = candidates?.filter(d => d.system?.book !== "necrons");
  }
  if (!candidates?.length) return null;

  const sys = item.system || {};
  const isVeh = actorType === "vehicle" || isVehicleMounted(sys.vehicleMount);

  // 1. Для оружия жёстко разводим бортовое (vehicleMount.isMounted) и личное ДО fast-path length === 1:
  //    личное оружие никогда не сопоставляется с бортовым орудием техники (и наоборот).
  let pool = candidates;
  if (item.type === "component" && pool.length > 1) {
    const sameHull = pool.filter(c => deepEqual(c.system?.hulls, sys.hulls) && c.system?.kind === sys.kind);
    if (sameHull.length === 1) return sameHull[0];
    if (sameHull.length > 1) pool = sameHull;
    if (pool.some(c => c.system?.voidId)) return null;
  }
  if (item.type === "weapon") {
    pool = pool.filter(c => isVehicleMounted(c.system?.vehicleMount) === isVeh);
    if (!pool.length) return null;
    if (pool.length === 1) return pool[0];
  } else if (pool.length === 1) {
    return pool[0];
  }
  // 1б. Для имплантов и кибернетики разводим одноимённые записи по категории (напр. cybernetic vs bioimplant).
  if (item.type === "implant" || item.type === "cybernetic") {
    const itemCat = String(sys.category || "").trim().toLowerCase();
    if (itemCat) {
      const byCat = pool.filter(c => String(c.system?.category || "").trim().toLowerCase() === itemCat);
      if (byCat.length === 1) return byCat[0];
      if (byCat.length) pool = byCat;
    }
  }

  // 2. Совпадение по eliteGrant / specialization «Элитный архетип: …» / source.
  const eliteGrant = String(getFlagSafe(item, "eliteGrant") || "").trim();
  const itemSrc = normSyncName(sys.source || "");
  const itemSpec = normSyncName(sys.specialization || "");
  if (eliteGrant) {
    const wantSrc = normSyncName(`Элитный архетип: ${eliteGrant}`);
    const byElite = pool.filter(c =>
      normSyncName(c.system?.source || "") === wantSrc
      || normSyncName(c.system?.specialization || "") === wantSrc
      || normSyncName(c.folder || "") === normSyncName(eliteGrant)
    );
    if (byElite.length === 1) return byElite[0];
    if (byElite.length) pool = byElite;
  }
  if (itemSrc) {
    const bySrc = pool.filter(c => normSyncName(c.system?.source || "") === itemSrc);
    if (bySrc.length === 1) return bySrc[0];
    if (bySrc.length) pool = bySrc;
  }
  if (itemSpec && itemSpec.startsWith("элитный архетип:")) {
    const bySpec = pool.filter(c => normSyncName(c.system?.specialization || "") === itemSpec);
    if (bySpec.length === 1) return bySpec[0];
    if (bySpec.length) pool = bySpec;
  }

  // 3. Совпадение по Богу (Дары Богов, мутации, таланты).
  const itemGod = normSyncName(sys.god || "");
  if (itemGod) {
    const byGod = pool.filter(c => normSyncName(c.system?.god || "") === itemGod);
    if (byGod.length === 1) return byGod[0];
    if (byGod.length) pool = byGod;
  }

  // 4. Совпадение по книге (если уже проставлена).
  const itemBook = String(sys.book || "").trim();
  if (itemBook) {
    const byBook = pool.filter(c => (c.system?.book || "") === itemBook);
    if (byBook.length === 1) return byBook[0];
  }

  // 5. Для базовых черт/талантов без элитного источника предпочитаем НЕ-элитную запись.
  if (!eliteGrant && !itemSrc.startsWith("элитный архетип:") && !itemSpec.startsWith("элитный архетип:")) {
    const nonElite = pool.filter(c =>
      !normSyncName(c.system?.source || "").startsWith("элитный архетип:")
      && !normSyncName(c.system?.specialization || "").startsWith("элитный архетип:")
    );
    if (nonElite.length === 1) return nonElite[0];
  }

  // Неоднозначно — не угадываем вслепую.
  return null;
}

/** Найти каноническую запись в каталоге для встроенного предмета актёра. */
export function resolveCanonicalItem(item, catalog, { actorType = "" } = {}) {
  if (!item?.name || !catalog?.byType) return null;
  const rawType = item.type === "cybernetic" ? "implant" : item.type;
  const bucket = catalog.byType.get(rawType);
  if (!bucket) return null;
  // Имена узлов могут повторяться у разных классов, а игрок может дать узлу своё имя.
  if ((rawType === "component" || rawType === "cargo") && item.system?.voidId) {
    const matches = bucket.voidIds?.get(item.system.voidId);
    return matches?.length === 1 ? { canonical: matches[0], renamed: false } : null;
  }

  const nk = normSyncName(item.name);
  // Старая карточка Криптека и одноимённая авторская техносила — разные документы.
  if (rawType === "techPower" && item.system?.book === "necrons") {
    const matches = (bucket.exact.get(nk) || []).filter(d => d.system?.book === "necrons");
    return matches.length === 1 ? {canonical:matches[0],renamed:false} : null;
  }
  // Защита старой корбучной кибернетики «Voidskin / Пустотная Кожа» от перезаписи друкхарским биоимплантом.
  if (
    rawType === "implant"
    && nk === normSyncName("Voidskin / Пустотная Кожа")
    && String(item.system?.category || "").trim().toLowerCase() === "cybernetic"
  ) {
    const cyb = pickBestCandidate(item, bucket.exact.get(normSyncName("Voidskin / Пустотная Кожа (Кибернетика)")), { actorType });
    if (cyb) return { canonical: cyb, renamed: true };
    const sameCat = (bucket.exact.get(nk) || []).filter(c => String(c.system?.category || "").trim().toLowerCase() === "cybernetic");
    const fallback = pickBestCandidate(item, sameCat, { actorType });
    return fallback ? { canonical: fallback, renamed: false } : null;
  }

  // Старая друкхарская запись без суффикса «(Друкхари)» должна мигрировать на друкхарскую карточку,
  // не затрагивая имперские одноимённые аналоги из корбука (`drukhari !== true`).
  if (rawType === "weapon" && item.system?.drukhari === true) {
    const drukhariWeaponTarget = nk === "бласт пистолет" ? "Бласт Пистолет (Друкхари)"
      : nk === "гекатрийский клинок" ? "Гекатрийский Клинок (Друкхари)"
      : "";
    if (drukhariWeaponTarget) {
      const drHit = pickBestCandidate(item, bucket.exact.get(normSyncName(drukhariWeaponTarget)), { actorType });
      if (drHit) return { canonical: drHit, renamed: true };
    }
  }

  const renameTarget = ITEM_RENAMES[rawType]?.[nk];
  if (renameTarget) {
    const hit = pickBestCandidate(item, bucket.exact.get(normSyncName(renameTarget)), { actorType });
    if (hit) return { canonical: hit, renamed: true };
  }

  // Точное нормализованное совпадение имени.
  const exact = pickBestCandidate(item, bucket.exact.get(nk), { actorType });
  if (exact) return { canonical: exact, renamed: false };

  // Фоллбэк по английской или русской половине (если пара однозначна).
  const itemHasSlash = String(item.name).includes(" / ");
  const ek = enHalf(item.name);
  const rk = ruHalf(item.name);
  if (ek) {
    let pool = bucket.en.get(ek);
    if (itemHasSlash && pool?.length) {
      pool = pool.filter(c => String(c.name || "").includes(" / ") && halvesCompatible(rk, ruHalf(c.name)));
    }
    const byEn = pickBestCandidate(item, pool, { actorType });
    if (byEn) return { canonical: byEn, renamed: false };
  }
  if (rk) {
    let pool = bucket.ru.get(rk);
    if (itemHasSlash && pool?.length) {
      pool = pool.filter(c => String(c.name || "").includes(" / ") && halvesCompatible(ek, enHalf(c.name)));
    }
    const byRu = pickBestCandidate(item, pool, { actorType });
    if (byRu) return { canonical: byRu, renamed: false };
  }

  return null;
}

export function isParametricTrait(item) {
  if (item?.type !== "trait") return false;
  if (PARAMETRIC_TRAIT_RE.test(String(item.name || ""))) return true;
  if (item.system?.hasRating && Number(item.system?.rating) > 0) return true;
  return false;
}

export function canonicalEffectsFor(typeKey, rawEffects) {
  const defFx = SYSTEM_DEFAULTS.Item?.[typeKey]?.effects;
  if (!defFx || typeof defFx !== "object") {
    return rawEffects && typeof rawEffects === "object" ? cloneVal(rawEffects) : null;
  }
  const base = cloneVal(defFx);
  if (rawEffects && typeof rawEffects === "object") {
    for (const [ek, ev] of Object.entries(rawEffects)) {
      if (ev === undefined) continue;
      if (
        ev && typeof ev === "object" && !Array.isArray(ev) &&
        base[ek] && typeof base[ek] === "object" && !Array.isArray(base[ek])
      ) {
        base[ek] = { ...base[ek], ...cloneVal(ev) };
      } else {
        base[ek] = cloneVal(ev);
      }
    }
  }
  return base;
}

function diffCanonicalEffects(typeKey, curEffects, wantEffects) {
  const wantFull = canonicalEffectsFor(typeKey, wantEffects);
  if (!wantFull) return null;
  const curFull = canonicalEffectsFor(typeKey, curEffects);
  const staleKeys = (curEffects && typeof curEffects === "object")
    ? Object.keys(curEffects).filter(ek => !(ek in wantFull))
    : [];
  if (!deepEqual(curFull, wantFull) || staleKeys.length > 0) {
    return { wantFull, staleKeys };
  }
  return null;
}

function applyEffectsDiffToUpdate(upd, fxDiff) {
  if (!fxDiff) return;
  upd["system.effects"] = fxDiff.wantFull;
  for (const ek of fxDiff.staleKeys) {
    upd[`system.effects.-=${ek}`] = null;
  }
}

export function diffItemPatch(item, canonical, { renameName = false } = {}) {
  const cur = item.system || {};
  const want = canonical.system || {};
  const typeKey = item.type === "cybernetic" ? "implant" : item.type;
  const keys = ACTOR_SYNC_KEYS[typeKey];
  if (!keys) return null;

  const manualFields = getManualFieldSet(item);
  if (typeKey === "techPower" && want.book === "necrons") {
    if (cur.book !== "necrons" || getFlagSafe(item, "lockSync")) return null;
    if (manualFields.has("cost") || manualFields.has("cognitionCost") ||
        (cur.cost !== undefined && cur.cost !== want.cost && !(cur.cost === 1 && want.cost === 0))) {
      manualFields.add("cost");
      manualFields.add("cognitionCost");
    }
  }
  const upd = { _id: item.id ?? item._id };
  // cost у обычных техносил является состоянием экземпляра. Исправляем
  // только известную подстановку 1 вместо 0 у старых карточек Криптека.
  if (typeKey === "techPower" && want.book === "necrons" && want.cost === 0 &&
      cur.cost === 1 && cur.cryptekTag === want.cryptekTag && !manualFields.has("cost")) {
    upd["system.cost"] = 0;
  }
  let renamed = false;

  if (renameName && !manualFields.has("name") && canonical.name && canonical.name !== item.name) {
    upd.name = canonical.name;
    renamed = true;
  }

  // P0 защита Демонического оружия: привязанный демон изменяет damage/penetration/weaponProps —
  // синхронизация мира не имеет права откатывать их к обычным библиотечным статам.
  const isBoundDaemonWeapon = item.type === "weapon" && Boolean(cur.daemonWeapon?.bound);

  // Защита динамических талантов (Beyond Human / За Гранью Человека, Mastery / Мастерство):
  // выбранные игроком aptSource / aptitudes / charBonusStat не затираются библиотечным ["general"] / "".
  const isDynamicAptTalent = typeKey === "talent" && Boolean(String(cur.aptSource || "").trim());

  for (const k of keys) {
    if (manualFields.has(k)) continue;
    if (typeKey === "techPower" && want.book !== "necrons" &&
      ["cryptekCR","cryptekTag","process","branch","test","prereq"].includes(k)) continue;
    // Встроенное оснащение уже учтено в профиле корпуса.
    if (typeKey === "component" && cur.voidFreeNode && k === "sp") continue;
    if (typeKey === "component" && cur.voidBuiltIn && ["power", "space", "sp"].includes(k)) continue;
    if (isDynamicAptTalent && k === "aptitudes") continue;
    if (isBoundDaemonWeapon && (k === "damage" || k === "penetration" || k === "weaponProps")) {
      continue;
    }
    if (k === "effects") {
      if (isParametricTrait(item)) continue;
      const fxDiff = diffCanonicalEffects(typeKey, cur.effects, want.effects);
      applyEffectsDiffToUpdate(upd, fxDiff);
      continue;
    }
    if (want[k] === undefined) continue;
    // Foundry объединяет объекты. Поля разгрузки, которых нет в книге (например, beltMounts),
    // сохраняются у экземпляра. Повторно писать неизменённую разгрузку не нужно.
    const mergeFields = (typeKey === "component" && (k === "hull" || k === "chars")) || k === "rig";
    if (mergeFields && want[k] && !Array.isArray(want[k]) && typeof want[k] === "object") {
      for (const [field, value] of Object.entries(want[k])) {
        const path = k + "." + field;
        if (!manualFields.has(path) && !deepEqual(cur[k]?.[field], value)) upd["system." + path] = cloneVal(value);
      }
      continue;
    }
    // Защита уже изменённого веса (напр. миниатюризованный Good.Q Когитатор 1 кг вместо 20 кг):
    // если у предмета уже выставлен ненулевой вес, авто-синхронизация не сбрасывает его к библиотечному.
    if (k === "weight") {
      const hasCustomWeight = cur.weight !== undefined && cur.weight !== null && cur.weight !== ""
        && Number.isFinite(Number(cur.weight)) && Number(cur.weight) > 0;
      if (hasCustomWeight) continue;
    }
    // Пустой ratingLabel в библиотеке vehicleTrait не должен затирать рейтинговую метку экземпляра (напр. "½" / "E").
    if (typeKey === "vehicleTrait" && k === "ratingLabel" && !String(want[k] || "").trim()) continue;
    if (!deepEqual(cur[k], want[k])) {
      upd[`system.${k}`] = cloneVal(want[k]);
    }
  }

  // Импланты: синхронизируем только поля определения встроенного щита,
  // сохраняя runtime-состояние экземпляра (status, currentRating, equipped).
  if (typeKey === "implant" && want.shield && typeof want.shield === "object") {
    for (const sk of IMPLANT_SHIELD_DEF_KEYS) {
      if (manualFields.has(`shield.${sk}`)) continue;
      if (want.shield[sk] === undefined) continue;
      if (!deepEqual(cur.shield?.[sk], want.shield[sk])) {
        upd[`system.shield.${sk}`] = cloneVal(want.shield[sk]);
      }
    }
  }

  // Корабельные компоненты: синхронизируем только статы орудия, не затирая установленный сектор обстрела weapon.arc.
  if (typeKey === "component" && !manualFields.has("weapon") && want.weapon && typeof want.weapon === "object") {
    for (const wk of COMPONENT_WEAPON_DEF_KEYS) {
      if (manualFields.has(`weapon.${wk}`)) continue;
      if (want.weapon[wk] === undefined) continue;
      if (!deepEqual(cur.weapon?.[wk], want.weapon[wk])) {
        upd[`system.weapon.${wk}`] = cloneVal(want.weapon[wk]);
      }
    }
  }

  // Препараты: синхронизируем только статические правила зависимости, не сбрасывая addiction.isAddicted персонажа.
  if (typeKey === "drug" && want.addiction && typeof want.addiction === "object") {
    for (const dk of DRUG_ADDICTION_DEF_KEYS) {
      if (manualFields.has(`addiction.${dk}`)) continue;
      if (want.addiction[dk] === undefined) continue;
      if (!deepEqual(cur.addiction?.[dk], want.addiction[dk])) {
        upd[`system.addiction.${dk}`] = cloneVal(want.addiction[dk]);
      }
    }
  }

  // Оружие: если магазин уменьшился — мягко клампим magazineCur до нового magazineMax.
  if (typeKey === "weapon" && !manualFields.has("magazineMax") && want.magazineMax > 0) {
    const curMag = Number(cur.magazineCur);
    if (Number.isFinite(curMag) && curMag > want.magazineMax) {
      upd["system.magazineCur"] = want.magazineMax;
    }
  }

  // Броня: обновляем ablative.max, не затирая уже потраченные ablative.value.
  if (typeKey === "armor" && !manualFields.has("ablative.max") && want.ablative !== undefined) {
    const wantMax = Number(want.ablative?.max) || 0;
    const curMax = Number(cur.ablative?.max) || 0;
    const curVal = Number(cur.ablative?.value) || 0;
    if (curMax !== wantMax) {
      upd["system.ablative.max"] = wantMax;
      if (curMax === 0 && curVal === 0 && wantMax > 0) {
        upd["system.ablative.value"] = Number(want.ablative?.value ?? wantMax) || wantMax;
      } else if (curVal > wantMax) {
        upd["system.ablative.value"] = wantMax;
      }
    }
  }

  // Таланты: specialization синхронизируем ТОЛЬКО если она пустая или элитная
  // (никогда не затираем выбор игрока вроде «Болтеры» или «Орки»).
  if (typeKey === "talent" && want.specialization !== undefined) {
    const curSpec = String(cur.specialization || "").trim();
    const wantSpec = String(want.specialization || "").trim();
    const canSyncSpec = !curSpec || /^Элитный\s+архетип\s*:/i.test(curSpec);
    if (canSyncSpec && curSpec !== wantSpec) {
      upd["system.specialization"] = wantSpec;
    }
  }

  // Эффекты (system.effects): для типов, у которых effects не входит в ACTOR_SYNC_KEYS
  // (пропускаем на параметрических чертах — Unnatural/Fear/Daemonic/Natural Armour).
  // Сравниваем канонически (включая очистку удалённых эффектов), а не поверхностным merge.
  if (!(typeKey === "techPower" && want.book === "necrons") && !("system.effects" in upd) && !keys.includes("effects") && !manualFields.has("effects") && !isParametricTrait(item) && !isDynamicAptTalent) {
    const shouldSyncEffects = (want.effects && typeof want.effects === "object")
      || (EFFECTS_OWNER_TYPES.has(typeKey) && Boolean(SYSTEM_DEFAULTS.Item?.[typeKey]?.effects));
    if (shouldSyncEffects) {
      const fxDiff = diffCanonicalEffects(typeKey, cur.effects, want.effects);
      applyEffectsDiffToUpdate(upd, fxDiff);
    }
  }

  // Иконка: обновляем только системные/дефолтные иконки (кастомные картинки игрока не трогаем).
  if (isManagedImg(item.img)) {
    const wantImg = canonical.img || itemIconFor(typeKey, want);
    if (wantImg && wantImg !== item.img) {
      upd.img = wantImg;
    }
  }

  return Object.keys(upd).length > 1 ? { upd, renamed } : null;
}
