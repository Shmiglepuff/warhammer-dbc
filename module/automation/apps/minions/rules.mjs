import { elitePassives } from "../../../constants/elite-mechanics.mjs";
// module/automation/apps/minions/rules.mjs
// Правила стаи Загонщика, бонусы Лояльности Родного мира (Знать) и правила зверей Экзодита (в т.ч. обратимое подавление черт).

import {
  MODULE_ID,
  setFlag,
  unsetFlag,
  getAutoFlag,
  actorItems,
  actorHasElite
} from "../../core/utils.mjs";
import { canEditActor } from "../../core/actor-access.mjs";
import { calcDetailedReactions } from "../../combat/reaction-tracker.mjs";
import { hasHomeworld } from "../../../constants/homeworlds.mjs";
import {
  MASTIFF_NAME_RE,
  BEAST_NAME_RE,
  docMatchesUuid,
  normalizeMinionEntry,
  getLinkedMinions,
  findResolvedDocForLink
} from "./links.mjs";

const EXODITE_SUPPRESSED_TRAIT_RE = /\bBestial\b|\bStampede\b|Звериный|Паническое Бегство|Топот/i;
const EXODITE_TRAIT_RE = /^Exodite\s*(\/|$)|^Экзодит\s*$/i;
const FORBIDDEN_WEAPON_TYPES = new Set(["plasma", "melta"]);
const FORBIDDEN_WEAPON_CLASSES = new Set(["heavy", "stationary", "launcher"]);
const FORBIDDEN_WEAPON_NAME_RE = /\bplasma\b|\bmelta\b|плазм|мельт/i;

/** Знать / Highborn («Привычка к власти»): +10 к Лояльности всех миньонов. */
export function homeworldMinionLoyaltyBonus(ownerActor) {
  return hasHomeworld(ownerActor, "highborn") ? 10 : 0;
}

/** Эффективная Лояльность миньона с учётом бонуса Родного мира хозяина. */
export function effectiveMinionLoyalty(ownerActor, minionDoc = null) {
  const bonus = homeworldMinionLoyaltyBonus(ownerActor);
  const rawLoy = minionDoc?.system?.loyalty;
  const base = (rawLoy != null && rawLoy !== "" && Number.isFinite(Number(rawLoy)))
    ? Number(rawLoy)
    : (Number(ownerActor?.system?.characteristics?.fel?.total ?? ownerActor?.system?.characteristics?.fel?.base) || 0);
  return { base, bonus, total: base + bonus };
}

export function isActorDead(doc) {
  if (!doc) return false;
  return Boolean(doc.statuses?.has?.("dead")) || Boolean(doc.system?.conditions?.dead);
}

export function isDocDefeated(doc) {
  if (!doc) return false;
  const sys = doc.system || {};
  if (isActorDead(doc) || sys.conditions?.unconscious) return true;
  if (doc.defeated) return true;
  if (sys.minorNpc && Number.isFinite(Number(sys.wounds?.value)) && Number(sys.wounds.value) <= 0) {
    return true;
  }
  return false;
}

/**
 * Максимум Реакций хозяина на раунд (аналогично warhammer-dbc: база 1 + Step Aside / Defensive Stance и др.).
 */
export function calcOwnerReactions(ownerActor) {
  if (!ownerActor) return 0;
  const c = ownerActor.system?.conditions || {};
  if (isActorDead(ownerActor) || c.unconscious || c.stunned || c.helpless || c.stupor) return 0;
  return calcDetailedReactions(ownerActor).total;
}

/**
 * Проверить правила элитного архетипа «Загонщик» (DoomBC Core · Отступники):
 *  • 2 бесплатных Кибермастифа-Ренегата без требований Inf; дополнительные — через Minion of Chaos до max(P.b, I.b).
 *  • Предупреждение о запрещённом вооружении спинной турели (только пистолет/компакт SP, Las или Stub до R1; без тяжёлого/плазмы/мельты).
 *  • Закон Бродячей Стаи: передача 1 Реакции в Раунд (не более 2 Реакций на одно существо за Раунд).
 *  • Триангуляция Загона (отрезание пути отхода): Размер цели не выше +1 (не более чем на +1 выше Размера мастифа 0).
 */
export function validateZagonshchikPackLimits(ownerActor, linkedMinions = null, resolvedMinionDocs = [], opts = {}) {
  const links = Array.isArray(linkedMinions) ? linkedMinions.map(normalizeMinionEntry).filter(Boolean) : getLinkedMinions(ownerActor);
  const isZagonshchik = actorHasElite(ownerActor, /загонщик|zagonshchik/i);
  const ownerReactions = Number.isFinite(Number(opts.ownerReactions))
    ? Math.max(0, Math.trunc(Number(opts.ownerReactions)))
    : calcOwnerReactions(ownerActor);

  const errors = [];
  const warnings = [];
  const forbiddenWeapons = [];
  let activeMastiffs = 0;

  for (const link of links) {
    const doc = findResolvedDocForLink(link, resolvedMinionDocs);
    const isMastiff = Boolean(link.isMastiff || link.role === "mastiff" || MASTIFF_NAME_RE.test(doc?.name || link.alias || ""));
    if (!isMastiff) continue;

    if (!isDocDefeated(doc)) {
      activeMastiffs += 1;
    }

    if (doc) {
      for (const item of actorItems(doc)) {
        if (item?.type !== "weapon") continue;
        const wType = String(item.system?.weaponType || "").toLowerCase().trim();
        const wClass = String(item.system?.weaponClass || "").toLowerCase().trim();
        const wName = String(item.name || "");
        const avail = Number(item.system?.availability);
        const isPlasmaOrMelta = FORBIDDEN_WEAPON_TYPES.has(wType) || FORBIDDEN_WEAPON_NAME_RE.test(wName);
        const isHeavyTurret = FORBIDDEN_WEAPON_CLASSES.has(wClass);
        const isTooRareTurret = wClass !== "melee" && Number.isFinite(avail) && avail > 1;

        if (isPlasmaOrMelta || isHeavyTurret || isTooRareTurret) {
          const entry = {
            minionUuid: link.uuid,
            minionName: doc.name || link.alias || link.uuid,
            weaponName: wName || "Оружие",
            weaponType: wType,
            weaponClass: wClass
          };
          forbiddenWeapons.push(entry);
          warnings.push({
            code: isPlasmaOrMelta ? "forbidden-mastiff-weapon" : "forbidden-mastiff-heavy-weapon",
            severity: "warning",
            ...entry,
            message: `Кибермастиф «${entry.minionName}»: недопустимое вооружение спинной турели («${entry.weaponName}» — разрешены пистолет/компакт SP, Las или Stub до R1).`
          });
        }
      }
    }
  }

  const hasMinionTalent = actorItems(ownerActor).some(i => i?.type === "talent" && /Minion of Chaos|Миньон Хаоса/i.test(i.name || ""));
  const perB = Number(ownerActor?.system?.characteristics?.per?.bonus) || Math.floor((Number(ownerActor?.system?.characteristics?.per?.total) || 0) / 10);
  const intB = Number(ownerActor?.system?.characteristics?.int?.bonus) || Math.floor((Number(ownerActor?.system?.characteristics?.int?.total) || 0) / 10);
  const maxActiveMastiffs = hasMinionTalent ? Math.max(2, perB, intB) : 2;
  if (activeMastiffs > maxActiveMastiffs) {
    errors.push({
      code: "mastiff-cap-exceeded",
      severity: "error",
      activeMastiffs,
      maxActiveMastiffs,
      message: `Превышен лимит активных кибермастифов: ${activeMastiffs} (бесплатно 2 по «Двойному Контуру»; больше — через Minion of Chaos до max(P.b, I.b) = ${Math.max(2, perB, intB)}).`
    });
  }

  const packReactionCap = ownerReactions;
  if (opts.usedPackReactions != null && Number(opts.usedPackReactions) > packReactionCap) {
    warnings.push({
      code: "pack-reactions-exceeded",
      severity: "warning",
      usedPackReactions: Number(opts.usedPackReactions),
      packReactionCap,
      message: `Переданные Реакции (${opts.usedPackReactions}) превышают лимит (${packReactionCap}; по «Закону Бродячей Стаи» — не более 2 Реакций на существо за Раунд).`
    });
  }

  // Триангуляция Загона (отрезание отхода): Размер цели ≤ +1 (не более чем на +1 выше Размера мастифа 0).
  const triangulationMaxSize = activeMastiffs > 0 ? 1 : 0;

  let triangulationValid = activeMastiffs > 0;
  if (opts.targetSize != null && Number.isFinite(Number(opts.targetSize))) {
    const tSize = Number(opts.targetSize);
    if (activeMastiffs === 0) {
      triangulationValid = false;
      warnings.push({
        code: "triangulation-no-mastiff",
        severity: "warning",
        targetSize: tSize,
        triangulationMaxSize,
        message: "Кольцо Загона невозможно: в строю нет активных кибермастифов."
      });
    } else if (tSize > triangulationMaxSize) {
      triangulationValid = false;
      warnings.push({
        code: "triangulation-size-exceeded",
        severity: "warning",
        targetSize: tSize,
        triangulationMaxSize,
        message: `Отрезание пути отхода в Кольце Загона недоступно для цели Размера ${tSize}: макс. Размер цели — +1 (на 1 выше Размера мастифа).`
      });
    }
  }

  return {
    isZagonshchik,
    valid: errors.length === 0,
    ok: errors.length === 0 && warnings.length === 0,
    activeMastiffs,
    maxActiveMastiffs,
    ownerReactions,
    packReactionCap,
    triangulationMaxSize,
    triangulationValid,
    forbiddenWeapons,
    errors,
    warnings
  };
}

/** Проверить, является ли хозяин Экзодитом (или Иннари с Прошлым Экзодита; Ответвления #3295). */
export function isExoditeOwner(ownerActor) {
  const sys = ownerActor?.system || {};
  if (sys.race === "exodite") return true;
  if (sys.race === "ynnari" && sys.ynnariPast === "exodite") return true;
  return actorItems(ownerActor).some(i => i?.type === "trait" && EXODITE_TRAIT_RE.test(String(i.name || "").trim()));
}

/** Определить, является ли привязанный миньон зверем. */
export function isBeastMinion(link = null, doc = null) {
  if (link?.isBeast || link?.role === "beast") return true;
  if (doc?.system?.isBeast) return true;
  const nm = String(doc?.name || link?.alias || "");
  if (BEAST_NAME_RE.test(nm)) return true;
  return actorItems(doc).some(i => i?.type === "trait" && EXODITE_SUPPRESSED_TRAIT_RE.test(String(i.name || "")));
}

/** Учитываем реальный токен хозяина, не путая разные экземпляры одного прототипа. */
export function ownerPresent(ownerActor) {
  if (!ownerActor || isDocDefeated(ownerActor)) return false;
  const combat = globalThis.game?.combat;
  if (combat?.started) return Array.from(combat.combatants ?? []).some(c =>
    !c.defeated && c.actor && (c.actor === ownerActor || docMatchesUuid(ownerActor, c.actor.uuid)));
  if (globalThis.canvas?.ready && ownerActor.getActiveTokens) return ownerActor.getActiveTokens().length > 0;
  return true;
}

/** Укротитель подавляет только Bestial. Экзодит также подавляет Stampede. */
export function getEffectiveMinionTraits(ownerActor, minionDoc, link = null) {
  const traits = actorItems(minionDoc).filter(i => i?.type === "trait");
  const exodite = isExoditeOwner(ownerActor);
  const master = elitePassives(actorItems(ownerActor)).has("beasts");
  const active = (exodite || master) && ownerPresent(ownerActor) && isBeastMinion(link, minionDoc);
  if (!active) return { traits, suppressed: [] };
  const kept = [];
  const suppressed = [];
  for (const t of traits) {
    if ((exodite ? EXODITE_SUPPRESSED_TRAIT_RE : /\bBestial\b|Звериный/i).test(String(t.name || ""))) suppressed.push(t);
    else kept.push(t);
  }
  if (master && !getAutoFlag(ownerActor, "beastFanaticOff")
    && !kept.some(t => /\bFanatic\b|Фанатик/i.test(t.name))) {
    kept.push({ type: "trait", name: "Fanatic / Фанатик", system: { source: ownerActor.uuid, benefit: "По отношению к Укротителю" } });
  }
  return { traits: kept, suppressed };
}

/**
 * Оценка правил Экзодита для миньонов-зверей (Ответвления #3295):
 *  • Игнорирует требования по Inf для миньонов-зверей.
 *  • Дополнительные слоты миньонов-зверей: +P.b × 2.
 *  • Одновременное обучение командам: до P.b × 3 зверей; приказ не добивать врага.
 *  • Пока Экзодит на поле боя, его звери теряют черты Bestial и Stampede.
 */
export function evaluateExoditeBeastMinions(ownerActor, linkedMinions = null, resolvedMinionDocs = []) {
  const links = Array.isArray(linkedMinions) ? linkedMinions.map(normalizeMinionEntry).filter(Boolean) : getLinkedMinions(ownerActor);
  const isExodite = isExoditeOwner(ownerActor);
  const perB = Math.max(
    0,
    Number(ownerActor?.system?.characteristics?.per?.bonus)
      || Math.floor((Number(ownerActor?.system?.characteristics?.per?.total ?? ownerActor?.system?.characteristics?.per?.base) || 0) / 10)
  );
  const beastMaster = elitePassives(actorItems(ownerActor)).has("beasts");
  const extraBeastSlots = (Number(beastMaster) + 2 * Number(isExodite)) * perB;
  const maxTrainableBeasts = isExodite || beastMaster ? perB * 3 : 0;
  const ownerOnBattlefield = (isExodite || beastMaster) && ownerPresent(ownerActor);

  let activeBeasts = 0;
  const beastEntries = [];
  const suppressedTraits = [];
  const counted = new Set();
  for (const link of links) {
    const doc = findResolvedDocForLink(link, resolvedMinionDocs);
    if (!isBeastMinion(link, doc)) continue;
    const identity = doc?.uuid || link.uuid.replace(/^Actor\./, "");
    if (counted.has(identity)) continue;
    counted.add(identity);
    const defeated = isDocDefeated(doc);
    if (!defeated) activeBeasts += 1;
    const eff = doc ? getEffectiveMinionTraits(ownerActor, doc, link) : { traits: [], suppressed: [] };
    for (const tr of eff.suppressed) {
      suppressedTraits.push({
        minionUuid: link.uuid,
        minionName: doc?.name || link.alias || link.uuid,
        traitId: tr.id || tr._id || "",
        traitName: tr.name || ""
      });
    }
    beastEntries.push({
      uuid: link.uuid,
      name: doc?.name || link.alias || link.uuid,
      defeated,
      fanatic: eff.traits.some(t => /\bFanatic\b|Фанатик/i.test(t.name)),
      suppressedCount: eff.suppressed.length,
      suppressedNames: eff.suppressed.map(t => t.name)
    });
  }

  const hasMinionTalent = actorItems(ownerActor).some(i => i?.type === "talent" && /Minion of Chaos|Миньон Хаоса/i.test(String(i.name || "")));
  const infB = Math.max(
    0,
    Number(ownerActor?.system?.characteristics?.inf?.bonus)
      || Math.floor((Number(ownerActor?.system?.characteristics?.inf?.total ?? ownerActor?.system?.characteristics?.inf?.base) || 0) / 10)
  );
  const baseSlots = hasMinionTalent ? Math.max(1, infB) : 0;
  const maxBeastSlots = baseSlots + extraBeastSlots;
  const errors = [];
  if ((isExodite || beastMaster) && activeBeasts > maxBeastSlots) {
    errors.push({
      code: "exodite-beast-cap-exceeded",
      severity: "error",
      activeBeasts,
      maxBeastSlots,
      message: beastMaster ? "Превышен лимит миньонов-зверей Укротителя · " + activeBeasts + " / " + maxBeastSlots
        : `Превышен лимит миньонов-зверей Экзодита: ${activeBeasts} / ${maxBeastSlots} (бонус Экзодита +P.b×2 = +${extraBeastSlots}, без требований Inf).`
    });
  }

  return {
    isExodite,
    beastMaster, ignoresInfamyReq: isExodite || beastMaster,
    perBonus: perB,
    extraBeastSlots,
    maxBeastSlots,
    maxTrainableBeasts,
    ownerOnBattlefield,
    activeBeasts,
    beastEntries,
    suppressedTraits,
    valid: errors.length === 0,
    errors
  };
}

/**
 * Снять черты Bestial / Stampede с миньона-зверя Экзодита НЕДЕСТРУКТИВНО:
 * сохраняет полные `item.toObject()` снапшоты в `flags["warhammer-dbc"].exoditeSuppressedItems`
 * (и имена в `exoditeSuppressedTraits` для обратной совместимости) для последующего восстановления.
 */
export async function applyExoditeBeastSuppression(ownerActor, minionDoc) {
  if (!isExoditeOwner(ownerActor) || !minionDoc || !canEditActor(minionDoc)) {
    return { ok: false, removed: [] };
  }
  const { suppressed } = getEffectiveMinionTraits(ownerActor, minionDoc);
  if (!suppressed.length) return { ok: true, removed: [] };

  const ids = suppressed.map(t => t.id || t._id).filter(Boolean);
  const names = suppressed.map(t => t.name).filter(Boolean);

  const prevSnapshots = Array.isArray(getAutoFlag(minionDoc, "exoditeSuppressedItems"))
    ? getAutoFlag(minionDoc, "exoditeSuppressedItems")
    : [];
  const mergedSnapshots = [...prevSnapshots];
  const seenSnapNames = new Set(
    mergedSnapshots.map(s => String(s?.name || "").trim().toLowerCase()).filter(Boolean)
  );
  for (const t of suppressed) {
    const obj = typeof t.toObject === "function" ? t.toObject() : structuredClone(t);
    delete obj._id;
    delete obj.id;
    const key = String(obj.name || "").trim().toLowerCase();
    if (key && !seenSnapNames.has(key)) {
      mergedSnapshots.push(obj);
      seenSnapNames.add(key);
    }
  }

  const prevNames = Array.isArray(getAutoFlag(minionDoc, "exoditeSuppressedTraits"))
    ? getAutoFlag(minionDoc, "exoditeSuppressedTraits")
    : [];
  const mergedNames = [...new Set([...prevNames, ...names])];

  // Сначала сохраняем полные снапшоты во флаги, затем удаляем встроенные предметы.
  await setFlag(minionDoc, MODULE_ID, "exoditeSuppressedItems", mergedSnapshots);
  await setFlag(minionDoc, MODULE_ID, "exoditeSuppressedTraits", mergedNames);

  if (ids.length && typeof minionDoc.deleteEmbeddedDocuments === "function") {
    await minionDoc.deleteEmbeddedDocuments("Item", ids);
  } else if (ids.length && Array.isArray(minionDoc.items)) {
    const idSet = new Set(ids);
    for (let i = minionDoc.items.length - 1; i >= 0; i--) {
      const it = minionDoc.items[i];
      if (idSet.has(it?.id || it?._id)) minionDoc.items.splice(i, 1);
    }
  }

  return { ok: true, removed: names, snapshots: mergedSnapshots };
}

/**
 * Восстановить ранее снятые Экзодитом черты `Bestial` / `Stampede` из `flags["warhammer-dbc"].exoditeSuppressedItems`.
 */
export async function restoreExoditeBeastSuppression(minionDoc) {
  if (!minionDoc || !canEditActor(minionDoc)) {
    return { ok: false, reason: !minionDoc ? "no-minion" : "no-permission", restored: [] };
  }
  const savedItems = getAutoFlag(minionDoc, "exoditeSuppressedItems");
  if (!Array.isArray(savedItems) || !savedItems.length) {
    return { ok: true, restored: [] };
  }

  const existingNames = new Set(
    actorItems(minionDoc)
      .filter(i => i?.type === "trait")
      .map(i => String(i.name || "").trim().toLowerCase())
      .filter(Boolean)
  );
  const toRestore = [];
  for (const raw of savedItems) {
    if (!raw || typeof raw !== "object") continue;
    const nm = String(raw.name || "").trim();
    if (!nm || existingNames.has(nm.toLowerCase())) continue;
    const clone = structuredClone(raw);
    delete clone._id;
    delete clone.id;
    toRestore.push(clone);
    existingNames.add(nm.toLowerCase());
  }

  if (toRestore.length) {
    if (typeof minionDoc.createEmbeddedDocuments === "function") {
      await minionDoc.createEmbeddedDocuments("Item", toRestore);
    } else if (Array.isArray(minionDoc.items)) {
      minionDoc.items.push(...toRestore);
    }
  }

  await unsetFlag(minionDoc, MODULE_ID, "exoditeSuppressedItems");
  await unsetFlag(minionDoc, MODULE_ID, "exoditeSuppressedTraits");

  return { ok: true, restored: toRestore.map(i => i.name) };
}
