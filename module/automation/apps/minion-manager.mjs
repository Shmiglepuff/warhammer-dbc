// module/automation/apps/minion-manager.mjs
// Менеджер Миньонов и Кибермастифов (Owner ↔ Minion Linker & Tactical Console).
// Чистая доменная логика отделена от ApplicationV2 и 100% тестируема в Node.js.

import {
  MODULE_ID,
  esc,
  clamp,
  isActiveGM,
  setFlag,
  getAutoFlag,
  actorItems,
  actorHasElite,
  postChatCard
} from "../core/utils.mjs";
import { calcDetailedReactions } from "../combat/reaction-tracker.mjs";
import { hasHomeworld } from "../../constants/homeworlds.mjs";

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

const MASTIFF_NAME_RE = /кибер[- ]?мастиф|cyber[- ]?mastiff|\bmastiff\b|мастиф/i;
const BEAST_NAME_RE = /завр|дракон|карнозавр|мегазавр|раптор|зверь|хищник|волк|медведь|конь|скакун|ящер|beast|saurian|dragon|carnosaur|raptor|hound|mount|pteranodon/i;
const EXODITE_SUPPRESSED_TRAIT_RE = /\bBestial\b|\bStampede\b|Звериный|Паническое Бегство|Топот/i;
const EXODITE_TRAIT_RE = /^Exodite\s*(\/|$)|^Экзодит\s*$/i;
const FORBIDDEN_WEAPON_TYPES = new Set(["plasma", "melta"]);
const FORBIDDEN_WEAPON_CLASSES = new Set(["heavy", "stationary", "launcher"]);
const FORBIDDEN_WEAPON_NAME_RE = /\bplasma\b|\bmelta\b|плазм|мельт/i;

const CONDITION_LABELS = {
  bleeding: "Кровотечение",
  haemorrhaging: "Обескровливание",
  burning: "Горение",
  onFire: "В огне",
  stunned: "Оглушён",
  prone: "Лежит",
  knockedDown: "Сбит с ног",
  pinned: "Подавлен",
  unconscious: "Без сознания",
  helpless: "Беспомощен",
  stupor: "Ступор",
  poisoned: "Отравлен",
  blinded: "Ослеплён",
  deafened: "Оглушён (слух)",
  frenzied: "Ярость",
  grappled: "В захвате",
  addicted: "Зависимость",
  fatigued: "Усталость",
  exhausted: "Истощение",
  fear: "Страх",
  shock: "Шок",
  dead: "Мёртв"
};

const CONDITION_COUNTERS = {
  stunned: { key: "stunnedRounds", suffix: " р." },
  blinded: { key: "blindedRounds", suffix: " р." },
  haemorrhaging: { key: "haemorrhagingLevel", prefix: "ур. " },
  bleeding: { key: "bleedingLevel", prefix: "ур. " },
  burning: { key: "burningLevel", prefix: "ур. " },
  fatigued: { key: "fatiguedLevel", prefix: "ур. " },
  radiation: { key: "radiationLevel", prefix: "ур. " }
};

function isActorDead(doc) {
  if (!doc) return false;
  return Boolean(doc.statuses?.has?.("dead")) || Boolean(doc.system?.conditions?.dead);
}

const ROLE_LABELS = {
  mastiff: "Кибермастиф",
  beast: "Зверь (Экзодит)",
  bodyguard: "Телохранитель",
  scout: "Разведчик",
  gunner: "Стрелок",
  minion: "Миньон"
};

function normalizeMinionEntry(raw) {
  if (!raw || typeof raw !== "object") return null;
  const uuid = String(raw.uuid || "").trim();
  if (!uuid) return null;
  const role = String(raw.role || (raw.isMastiff ? "mastiff" : (raw.isBeast ? "beast" : "minion"))).trim() || "minion";
  const isMastiff = Boolean(raw.isMastiff || role === "mastiff" || MASTIFF_NAME_RE.test(String(raw.alias || "")));
  const isBeast = Boolean(raw.isBeast || role === "beast" || (!isMastiff && BEAST_NAME_RE.test(String(raw.alias || ""))));
  return {
    uuid,
    alias: String(raw.alias || "").trim(),
    role: isMastiff && role === "minion" ? "mastiff" : (isBeast && role === "minion" ? "beast" : role),
    initiativeSync: raw.initiativeSync !== false,
    isMastiff,
    isBeast
  };
}

/**
 * Проверить право редактировать актора (владелец или активный ГМ).
 * Для чистых Node-моков без `isOwner` и без `globalThis.game` разрешает мутации.
 */
export function canEditActor(actor) {
  if (!actor) return false;
  if (actor.isOwner === undefined && globalThis.game == null) return true;
  return Boolean(actor.isOwner) || isActiveGM();
}

function actorInstanceKey(actor) {
  return String(actor?.uuid || actor?.id || actor?._id || "").trim();
}

function sanitizeDomId(raw) {
  return String(raw || "").replace(/[^a-zA-Z0-9_-]/g, "-");
}

function docMatchesUuid(doc, targetUuid) {
  if (!doc || !targetUuid) return false;
  const target = String(targetUuid).trim();
  if (!target) return false;
  const docUuid = String(doc.uuid || "").trim();
  const tokUuid = String(doc.token?.uuid || "").trim();
  if (docUuid && docUuid === target) return true;
  if (tokUuid && tokUuid === target) return true;
  if (target.includes(".Token.") || docUuid.includes(".Token.")) return false;
  const docId = String(doc.id || doc._id || "").trim();
  return Boolean(docId && (target === docId || target === `Actor.${docId}`));
}

function isSameActorReference(ownerActor, candidateUuid) {
  if (!ownerActor || !candidateUuid) return false;
  const cand = String(candidateUuid).trim();
  if (!cand) return false;
  const ownerUuid = String(ownerActor.uuid || "").trim();
  const ownerTokUuid = String(ownerActor.token?.uuid || "").trim();
  const ownerId = String(ownerActor.id || ownerActor._id || "").trim();
  if (ownerUuid && cand === ownerUuid) return true;
  if (ownerTokUuid && cand === ownerTokUuid) return true;
  // Два разных несвязанных токена одного прототипа имеют разные .Token. UUID — это разные акторы.
  if (ownerUuid.includes(".Token.") && cand.includes(".Token.")) return false;
  if (ownerId && (cand === ownerId || cand === `Actor.${ownerId}`)) return true;
  if (ownerId && !ownerUuid.includes(".Token.") && cand.endsWith(`.Actor.${ownerId}`)) return true;
  return false;
}

/**
 * Прочитать список привязанных миньонов из флага `warhammer-dbc.minions`
 * (с фоллбэком на legacy `warhammer-dbc-automation`).
 * @returns {Array<{ uuid: string, alias: string, role: string, initiativeSync: boolean, isMastiff: boolean }>}
 */
export function getLinkedMinions(ownerActor) {
  const raw = getAutoFlag(ownerActor, "minions");
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const item of raw) {
    const norm = normalizeMinionEntry(item);
    if (norm) out.push(norm);
  }
  return out;
}

/**
 * Привязать миньона к хозяину. Проверяет права, запрещает дубликаты и самопривязку.
 */
export async function linkMinion(ownerActor, { uuid, alias = "", role = "minion", initiativeSync = true, isMastiff = false, isBeast = false } = {}) {
  const existing = getLinkedMinions(ownerActor);
  if (!ownerActor) {
    return { ok: false, reason: "no-owner", minions: existing };
  }
  if (!canEditActor(ownerActor)) {
    globalThis.ui?.notifications?.warn?.(`Нет прав для изменения списка миньонов «${ownerActor.name}».`);
    return { ok: false, reason: "no-permission", minions: existing };
  }
  const cleanUuid = String(uuid || "").trim();
  if (!cleanUuid) {
    return { ok: false, reason: "invalid-uuid", minions: existing };
  }
  if (isSameActorReference(ownerActor, cleanUuid)) {
    return { ok: false, reason: "self-link", minions: existing };
  }
  if (existing.some(m => m.uuid === cleanUuid)) {
    return { ok: false, reason: "duplicate", minions: existing };
  }

  const entry = normalizeMinionEntry({
    uuid: cleanUuid,
    alias,
    role,
    initiativeSync,
    isMastiff,
    isBeast
  });
  const updated = [...existing, entry];
  await setFlag(ownerActor, MODULE_ID, "minions", updated);
  return { ok: true, entry, minions: updated };
}

/**
 * Отвязать миньона от хозяина по UUID.
 */
export async function unlinkMinion(ownerActor, uuid) {
  const existing = getLinkedMinions(ownerActor);
  if (!ownerActor) {
    return { ok: false, reason: "no-owner", minions: existing };
  }
  if (!canEditActor(ownerActor)) {
    globalThis.ui?.notifications?.warn?.(`Нет прав для отвязки миньонов «${ownerActor.name}».`);
    return { ok: false, reason: "no-permission", minions: existing };
  }
  const cleanUuid = String(uuid || "").trim();
  if (!cleanUuid || !existing.some(m => m.uuid === cleanUuid)) {
    return { ok: false, reason: "not-found", minions: existing };
  }
  const updated = existing.filter(m => m.uuid !== cleanUuid);
  await setFlag(ownerActor, MODULE_ID, "minions", updated);
  return { ok: true, removedUuid: cleanUuid, minions: updated };
}

/**
 * Переключить синхронизацию инициативы для конкретного привязанного миньона.
 */
export async function setMinionInitiativeSync(ownerActor, uuid, enabled) {
  const existing = getLinkedMinions(ownerActor);
  if (!ownerActor) {
    return { ok: false, reason: "no-owner", minions: existing };
  }
  if (!canEditActor(ownerActor)) {
    globalThis.ui?.notifications?.warn?.(`Нет прав для изменения настроек миньонов «${ownerActor.name}».`);
    return { ok: false, reason: "no-permission", minions: existing };
  }
  const cleanUuid = String(uuid || "").trim();
  let found = false;
  const updated = existing.map(m => {
    if (m.uuid !== cleanUuid) return m;
    found = true;
    return { ...m, initiativeSync: Boolean(enabled) };
  });
  if (!found) return { ok: false, reason: "not-found", minions: existing };
  await setFlag(ownerActor, MODULE_ID, "minions", updated);
  return { ok: true, minions: updated };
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

function isDocDefeated(doc) {
  if (!doc) return false;
  const sys = doc.system || {};
  if (isActorDead(doc) || sys.conditions?.unconscious) return true;
  if (doc.defeated) return true;
  if (sys.minorNpc && Number.isFinite(Number(sys.wounds?.value)) && Number(sys.wounds.value) <= 0) {
    return true;
  }
  return false;
}

function findResolvedDocForLink(link, resolvedMinionDocs) {
  if (!Array.isArray(resolvedMinionDocs) || !link) return null;
  // Сначала точное совпадение UUID (критично для двух несвязанных кибермастифов с общим id прототипа)
  for (const raw of resolvedMinionDocs) {
    const doc = raw?.actor ?? raw;
    if (!doc) continue;
    const rawUuid = String(raw?.uuid || "").trim();
    const docUuid = String(doc.uuid || "").trim();
    const tokUuid = String(doc.token?.uuid || "").trim();
    if ((rawUuid && rawUuid === link.uuid) || (docUuid && docUuid === link.uuid) || (tokUuid && tokUuid === link.uuid)) {
      return doc;
    }
  }
  if (link.uuid.includes(".Token.")) return null;
  for (const raw of resolvedMinionDocs) {
    const doc = raw?.actor ?? raw;
    if (!doc) continue;
    const docId = String(doc.id || doc._id || "");
    if (docId && (link.uuid === docId || link.uuid === `Actor.${docId}`)) {
      return doc;
    }
  }
  return null;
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

/**
 * Эффективные черты миньона-зверя с учётом присутствия хозяина-Экзодита на поле боя (Ответвления #3295):
 * пока Экзодит в строю, его звери теряют черты Bestial и Stampede.
 */
export function getEffectiveMinionTraits(ownerActor, minionDoc) {
  const traits = actorItems(minionDoc).filter(i => i?.type === "trait");
  const active = isExoditeOwner(ownerActor) && !isDocDefeated(ownerActor) && isBeastMinion(null, minionDoc);
  if (!active) return { traits, suppressed: [] };
  const kept = [];
  const suppressed = [];
  for (const t of traits) {
    if (EXODITE_SUPPRESSED_TRAIT_RE.test(String(t.name || ""))) suppressed.push(t);
    else kept.push(t);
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
  const extraBeastSlots = isExodite ? perB * 2 : 0;
  const maxTrainableBeasts = isExodite ? perB * 3 : 0;
  const ownerOnBattlefield = isExodite && !isDocDefeated(ownerActor);

  let activeBeasts = 0;
  const beastEntries = [];
  const suppressedTraits = [];
  for (const link of links) {
    const doc = findResolvedDocForLink(link, resolvedMinionDocs);
    if (!isBeastMinion(link, doc)) continue;
    const defeated = isDocDefeated(doc);
    if (!defeated) activeBeasts += 1;
    const eff = doc ? getEffectiveMinionTraits(ownerActor, doc) : { traits: [], suppressed: [] };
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
  if (isExodite && activeBeasts > maxBeastSlots) {
    errors.push({
      code: "exodite-beast-cap-exceeded",
      severity: "error",
      activeBeasts,
      maxBeastSlots,
      message: `Превышен лимит миньонов-зверей Экзодита: ${activeBeasts} / ${maxBeastSlots} (бонус Экзодита +P.b×2 = +${extraBeastSlots}, без требований Inf).`
    });
  }

  return {
    isExodite,
    ignoresInfamyReq: isExodite,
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
 * Снять черты Bestial / Stampede с миньона-зверя Экзодита (сохраняя список снятых во флаге на случай восстановления).
 */
export async function applyExoditeBeastSuppression(ownerActor, minionDoc) {
  if (!isExoditeOwner(ownerActor) || !minionDoc || !canEditActor(minionDoc)) {
    return { ok: false, removed: [] };
  }
  const { suppressed } = getEffectiveMinionTraits(ownerActor, minionDoc);
  if (!suppressed.length) return { ok: true, removed: [] };
  const ids = suppressed.map(t => t.id || t._id).filter(Boolean);
  const names = suppressed.map(t => t.name).filter(Boolean);
  if (ids.length && typeof minionDoc.deleteEmbeddedDocuments === "function") {
    await minionDoc.deleteEmbeddedDocuments("Item", ids);
  }
  await setFlag(minionDoc, MODULE_ID, "exoditeSuppressedTraits", names);
  return { ok: true, removed: names };
}

/**
 * Рассчитать синхронизированный порядок инициативы для привязанных миньонов:
 * каждый миньон с `initiativeSync !== false` получает `ownerInit - 0.01 * (idx + 1)`,
 * чтобы ходить единым блоком сразу вслед за хозяином.
 */
export function computeSharedInitiativeOrder(ownerInit, linkedMinions = []) {
  if (ownerInit == null || ownerInit === "") return [];
  const baseInit = Number(ownerInit);
  if (!Number.isFinite(baseInit) || !Array.isArray(linkedMinions)) return [];
  const synced = linkedMinions
    .map(normalizeMinionEntry)
    .filter(m => m && m.initiativeSync !== false);

  return synced.map((m, idx) => ({
    uuid: m.uuid,
    alias: m.alias,
    role: m.role,
    isMastiff: m.isMastiff,
    order: idx + 1,
    initiative: Number((baseInit - 0.01 * (idx + 1)).toFixed(2))
  }));
}

/**
 * Разрешить документ актора по UUID (работает для Actor.<id> и несвязанных Scene.<s>.Token.<t>.Actor.<id>).
 */
export async function resolveMinionActor(uuid) {
  const cleanUuid = String(uuid || "").trim();
  if (!cleanUuid) return null;
  try {
    if (typeof globalThis.fromUuid === "function") {
      const doc = await globalThis.fromUuid(cleanUuid);
      if (doc) return doc.actor ?? doc;
    }
    if (typeof globalThis.fromUuidSync === "function") {
      const doc = globalThis.fromUuidSync(cleanUuid);
      if (doc) return doc.actor ?? doc;
    }
  } catch {
    // Фоллбэк ниже
  }
  if (cleanUuid.includes(".Token.")) {
    const placeables = globalThis.canvas?.tokens?.placeables || [];
    for (const tok of placeables) {
      if (tok?.actor?.uuid === cleanUuid || tok?.document?.uuid === cleanUuid || tok?.document?.actor?.uuid === cleanUuid) {
        return tok.actor ?? tok.document?.actor ?? null;
      }
    }
    return null;
  }
  const actors = globalThis.game?.actors;
  if (actors) {
    const cleanId = cleanUuid.replace(/^Actor\./, "");
    return actors.get?.(cleanId) || actors.find?.(a => a.uuid === cleanUuid || a.id === cleanId) || null;
  }
  return null;
}

/**
 * Применить общую инициативу стаи в активном Combat Tracker Foundry.
 * Сопоставляет участников СНАЧАЛА по точному UUID (`actor.uuid` / `token.uuid`), чтобы
 * два несвязанных кибермастифа от одного прототипа оба получили свои раздельные слоты инициативы.
 */
export async function syncPackInitiativeInCombat(ownerActor, combat = globalThis.game?.combat) {
  if (!ownerActor || !combat?.combatants) {
    globalThis.ui?.notifications?.warn?.("Нет активного боя для синхронизации инициативы.");
    return { ok: false, reason: "no-combat", updated: [] };
  }
  const combatants = [...combat.combatants];
  const ownerUuid = String(ownerActor.uuid || "").trim();
  const ownerTokUuid = String(ownerActor.token?.uuid || "").trim();
  const ownerIsToken = ownerUuid.includes(".Token.");

  let ownerCombatant = combatants.find(c =>
    (ownerUuid && (c.actor?.uuid === ownerUuid || c.token?.uuid === ownerUuid))
    || (ownerTokUuid && c.token?.uuid === ownerTokUuid)
  );
  if (!ownerCombatant && !ownerIsToken) {
    ownerCombatant = combatants.find(c =>
      c.actorId === ownerActor.id || c.actor?.id === ownerActor.id
    );
  }
  if (!ownerCombatant || ownerCombatant.initiative == null || ownerCombatant.initiative === "" || !Number.isFinite(Number(ownerCombatant.initiative))) {
    globalThis.ui?.notifications?.warn?.(`У «${ownerActor.name}» ещё не брошена инициатива в текущем бою.`);
    return { ok: false, reason: "no-owner-initiative", updated: [] };
  }

  const linked = getLinkedMinions(ownerActor);
  const plan = computeSharedInitiativeOrder(ownerCombatant.initiative, linked);
  const updated = [];
  const usedCombatantIds = new Set([ownerCombatant.id]);

  for (const item of plan) {
    const doc = await resolveMinionActor(item.uuid);
    const isTokenLink = item.uuid.includes(".Token.");

    // 1) Точное совпадение по UUID (actor.uuid или token.uuid)
    let cb = combatants.find(c =>
      !usedCombatantIds.has(c.id) && (c.actor?.uuid === item.uuid || c.token?.uuid === item.uuid)
    );
    // 2) Совпадение по UUID разрешённого документа (если ссылка была Token-UUID, а у комбатанта actor.uuid)
    if (!cb && doc) {
      const dUuid = String(doc.uuid || "").trim();
      const dTokUuid = String(doc.token?.uuid || "").trim();
      if (dUuid || dTokUuid) {
        cb = combatants.find(c =>
          !usedCombatantIds.has(c.id) && (
            (dUuid && (c.actor?.uuid === dUuid || c.token?.uuid === dUuid))
            || (dTokUuid && c.token?.uuid === dTokUuid)
          )
        );
      }
    }
    // 3) Фоллбэк по actorId ТОЛЬКО для обычных (не .Token.) ссылок
    if (!cb && !isTokenLink) {
      cb = combatants.find(c =>
        !usedCombatantIds.has(c.id) && (
          (doc?.id && (c.actorId === doc.id || c.actor?.id === doc.id))
          || `Actor.${c.actorId}` === item.uuid
        )
      );
    }

    if (!cb) continue;
    const canModifyCb = isActiveGM() || Boolean(cb.isOwner) || (cb.isOwner === undefined && globalThis.game == null);
    if (!canModifyCb) continue;

    usedCombatantIds.add(cb.id);
    if (typeof combat.setInitiative === "function") {
      await combat.setInitiative(cb.id, item.initiative);
    } else if (typeof cb.update === "function") {
      await cb.update({ initiative: item.initiative });
    }
    updated.push({
      combatantId: cb.id,
      uuid: item.uuid,
      name: cb.name || doc?.name || item.alias,
      initiative: item.initiative
    });
  }

  if (updated.length > 0) {
    await postChatCard({
      actor: ownerActor,
      title: "Синхронизация Инициативы Стаи",
      subtitle: `${esc(ownerActor.name)} (Иниц. ${esc(ownerCombatant.initiative)})`,
      lines: updated.map(u => `${esc(u.name)} → <strong>${esc(u.initiative)}</strong>`),
      cls: "wda-theme-arbites"
    });
  } else {
    globalThis.ui?.notifications?.info?.("Среди привязанных миньонов нет участников в текущем бою.");
  }

  return { ok: true, ownerInitiative: ownerCombatant.initiative, updated };
}

// ── UI: ApplicationV2 (ленивое создание класса — безопасно для Node.js) ──────

let _MinionManagerClass = null;
const _openManagers = new Map();

function extractActiveConditions(actor) {
  const conds = actor?.system?.conditions || {};
  const out = [];
  if (isActorDead(actor)) {
    out.push({ key: "dead", label: CONDITION_LABELS.dead });
  }
  for (const [k, v] of Object.entries(conds)) {
    if (k === "dead") continue;
    // Отфильтровываем числовые счётчики (stunnedRounds, haemorrhagingLevel и т.д.) — выводим только активные булевые флаги.
    if (v !== true) continue;
    let label = CONDITION_LABELS[k];
    if (!label) continue;
    const ctr = CONDITION_COUNTERS[k];
    if (ctr) {
      const cnt = Number(conds[ctr.key]) || 0;
      if (cnt > 0) {
        label = `${label} (${ctr.prefix || ""}${cnt}${ctr.suffix || ""})`;
      }
    }
    out.push({ key: k, label });
  }
  return out;
}

let _cleanupHooksRegistered = false;

/**
 * Очистить устаревшие ссылки на удалённого актора/токена из списков миньонов всех акторов мира.
 */
export async function pruneDeletedMinionLinks(deletedDoc) {
  if (!deletedDoc || !isActiveGM()) return 0;
  const actors = globalThis.game?.actors;
  if (!actors) return 0;
  const targetDoc = deletedDoc.actor ?? deletedDoc;
  const deletedUuids = new Set(
    [deletedDoc.uuid, targetDoc?.uuid, deletedDoc.id, targetDoc?.id ? `Actor.${targetDoc.id}` : ""]
      .map(s => String(s || "").trim())
      .filter(Boolean)
  );
  if (deletedUuids.size === 0) return 0;

  let pruned = 0;
  for (const owner of actors) {
    const links = getLinkedMinions(owner);
    if (!links.length) continue;
    const kept = links.filter(m => !deletedUuids.has(m.uuid) && !docMatchesUuid(targetDoc, m.uuid));
    if (kept.length !== links.length) {
      await setFlag(owner, MODULE_ID, "minions", kept);
      pruned += (links.length - kept.length);
    }
  }
  return pruned;
}

/**
 * Зарегистрировать глобальные хуки очистки устаревших ссылок миньонов на `deleteActor`/`deleteToken`.
 */
export function registerMinionCleanupHooks() {
  if (_cleanupHooksRegistered || typeof globalThis.Hooks?.on !== "function") return;
  _cleanupHooksRegistered = true;
  globalThis.Hooks.on("deleteActor", (doc) => { void pruneDeletedMinionLinks(doc); });
  globalThis.Hooks.on("deleteToken", (doc) => { void pruneDeletedMinionLinks(doc); });
}

/**
 * Собрать класс ApplicationV2 для Менеджера Миньонов и Кибермастифов.
 * Возвращает null вне Foundry VTT (Node-тесты).
 */
export function createMinionManagerClass() {
  const Base = globalThis.foundry?.applications?.api?.ApplicationV2;
  if (!Base) return null;
  if (_MinionManagerClass) return _MinionManagerClass;

  class MinionManager extends Base {
    static DEFAULT_OPTIONS = {
      id: "wda-minion-manager",
      classes: ["warhammer-dbc", "wda-window", "wda-minion-manager"],
      window: {
        title: "Менеджер Миньонов и Кибермастифов",
        resizable: true,
        icon: "fa-solid fa-paw"
      },
      position: { width: 780, height: 660 }
    };

    constructor(ownerActor, opts = {}) {
      const ownerKey = actorInstanceKey(ownerActor);
      super({ ...opts, id: ownerKey ? `wda-minions-${sanitizeDomId(ownerKey)}` : "wda-minion-manager" });
      this._owner = ownerActor || null;
      this._ownerKey = ownerKey;
      this._hooks = [];
    }

    get title() {
      const name = this._owner?.name ? ` — ${this._owner.name}` : "";
      return `Миньоны и Кибермастифы${name}`;
    }

    _matchesOwner(doc) {
      if (!this._owner || !doc) return false;
      const ownerKey = actorInstanceKey(this._owner);
      const docKey = actorInstanceKey(doc);
      if (ownerKey && docKey && ownerKey === docKey) return true;
      const tokActorKey = doc.actor ? actorInstanceKey(doc.actor) : "";
      if (ownerKey && tokActorKey && ownerKey === tokActorKey) return true;
      if (this._owner.token?.id && doc.id && this._owner.token.id === doc.id) return true;
      return false;
    }

    _ensureHooks() {
      if (this._hooks.length > 0 || !globalThis.Hooks?.on) return;
      const onActor = (doc) => {
        if (!this.rendered || !this._owner || !doc) return;
        if (this._matchesOwner(doc)) {
          this.render();
          return;
        }
        const linked = getLinkedMinions(this._owner);
        if (linked.some(m => docMatchesUuid(doc, m.uuid))) {
          this.render();
        }
      };
      const onDelete = async (doc) => {
        if (!this._owner || !doc) return;
        if (this._matchesOwner(doc)) {
          this.close();
          return;
        }
        const linked = getLinkedMinions(this._owner);
        const matched = linked.find(m => docMatchesUuid(doc.actor ?? doc, m.uuid) || m.uuid === doc.uuid);
        if (matched) {
          if (canEditActor(this._owner)) {
            await unlinkMinion(this._owner, matched.uuid);
          }
          if (this.rendered) this.render();
        }
      };
      const onCombat = () => { if (this.rendered) this.render(); };
      this._hooks.push(["updateActor", globalThis.Hooks.on("updateActor", onActor)]);
      this._hooks.push(["deleteActor", globalThis.Hooks.on("deleteActor", onDelete)]);
      this._hooks.push(["deleteToken", globalThis.Hooks.on("deleteToken", onDelete)]);
      this._hooks.push(["updateCombat", globalThis.Hooks.on("updateCombat", onCombat)]);
      this._hooks.push(["deleteCombat", globalThis.Hooks.on("deleteCombat", onCombat)]);
      this._hooks.push(["updateCombatant", globalThis.Hooks.on("updateCombatant", onCombat)]);
      this._hooks.push(["deleteCombatant", globalThis.Hooks.on("deleteCombatant", onCombat)]);
    }

    _renderIfNoHook() {
      if (this._hooks.length === 0) this.render();
    }

    async close(options = {}) {
      if (globalThis.Hooks?.off) {
        for (const [name, id] of this._hooks) {
          globalThis.Hooks.off(name, id);
        }
      }
      this._hooks = [];
      const key = this._ownerKey || actorInstanceKey(this._owner);
      if (key) _openManagers.delete(key);
      return super.close(options);
    }

    async _renderHTML() {
      this._ensureHooks();
      const owner = this._owner;
      if (!owner) {
        return `<div class="wda-shell"><div class="wda-empty">Выберите токен или актора-хозяина, чтобы открыть Менеджер Миньонов.</div></div>`;
      }

      const editable = canEditActor(owner);
      const links = getLinkedMinions(owner);
      const resolvedPairs = await Promise.all(
        links.map(async link => ({ link, doc: await resolveMinionActor(link.uuid) }))
      );
      const resolvedDocs = resolvedPairs.map(p => p.doc).filter(Boolean);
      const validation = validateZagonshchikPackLimits(owner, links, resolvedDocs);
      const exoditeInfo = evaluateExoditeBeastMinions(owner, links, resolvedDocs);
      const loyaltyBonus = homeworldMinionLoyaltyBonus(owner);

      const highbornBannerHtml = loyaltyBonus > 0 ? `
        <section class="wda-panel wda-pack-status wda-highborn-loyalty">
          <div class="wda-caps-grid">
            <div class="wda-cap-pill">
              <span class="wda-cap-lbl">Привычка к власти (Знать)</span>
              <strong class="wda-cap-val">+${esc(loyaltyBonus)} к Лояльности всех миньонов</strong>
            </div>
          </div>
        </section>` : "";

      const exoditeBannerHtml = exoditeInfo.isExodite ? `
        <section class="wda-panel wda-pack-status wda-exodite-beasts">
          <div class="wda-caps-grid">
            <div class="wda-cap-pill">
              <span class="wda-cap-lbl">Звери Экзодита (+P.b×2, без Inf)</span>
              <strong class="wda-cap-val ${exoditeInfo.activeBeasts > exoditeInfo.maxBeastSlots ? "is-danger" : ""}">${esc(exoditeInfo.activeBeasts)} / ${esc(exoditeInfo.maxBeastSlots)}</strong>
            </div>
            <div class="wda-cap-pill">
              <span class="wda-cap-lbl">Обучение командам (P.b×3)</span>
              <strong class="wda-cap-val">до ${esc(exoditeInfo.maxTrainableBeasts)}</strong>
            </div>
            <div class="wda-cap-pill">
              <span class="wda-cap-lbl">Bestial / Stampede</span>
              <strong class="wda-cap-val">${exoditeInfo.ownerOnBattlefield ? "Сняты на поле боя" : "Неактивно (вне боя)"}</strong>
            </div>
          </div>
          ${exoditeInfo.errors.map(err => `
            <div class="wda-validation-banner is-error">
              <i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i>
              <span>${esc(err.message)}</span>
            </div>`).join("")}
          ${exoditeInfo.suppressedTraits.length ? `
            <div class="wda-validation-banner is-warn">
              <i class="fa-solid fa-paw" aria-hidden="true"></i>
              <span>Экзодит подавляет Bestial / Stampede у зверей: ${esc(exoditeInfo.suppressedTraits.map(t => `${t.minionName}: ${t.traitName}`).join("; "))}.</span>
            </div>` : ""}
        </section>` : "";

      const showPackBanner = validation.isZagonshchik || validation.activeMastiffs > 0 || validation.errors.length > 0 || validation.warnings.length > 0;
      const alertsHtml = showPackBanner ? `
        <section class="wda-panel wda-pack-status">
          <div class="wda-caps-grid">
            <div class="wda-cap-pill">
              <span class="wda-cap-lbl">Активные мастифы</span>
              <strong class="wda-cap-val ${validation.activeMastiffs > validation.maxActiveMastiffs ? "is-danger" : ""}">${esc(validation.activeMastiffs)} / ${esc(validation.maxActiveMastiffs)}</strong>
            </div>
            <div class="wda-cap-pill">
              <span class="wda-cap-lbl">Реакции стаи</span>
              <strong class="wda-cap-val">≤ ${esc(validation.packReactionCap)}</strong>
            </div>
            <div class="wda-cap-pill">
              <span class="wda-cap-lbl">Триангуляция (Размер)</span>
              <strong class="wda-cap-val">${validation.triangulationMaxSize > 0 ? `≤ ${esc(validation.triangulationMaxSize)}` : "—"}</strong>
            </div>
          </div>
          ${validation.errors.map(err => `
            <div class="wda-validation-banner is-error">
              <i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i>
              <span>${esc(err.message)}</span>
            </div>`).join("")}
          ${validation.warnings.map(warn => `
            <div class="wda-validation-banner is-warn">
              <i class="fa-solid fa-circle-exclamation" aria-hidden="true"></i>
              <span>${esc(warn.message)}</span>
            </div>`).join("")}
        </section>` : "";

      const cardsHtml = resolvedPairs.length
        ? resolvedPairs.map(({ link, doc }) => {
            const displayName = doc?.name || link.alias || "(недоступный актор)";
            const img = doc?.img || "icons/svg/mystery-man.svg";
            const wCur = Number(doc?.system?.wounds?.value ?? 0);
            const wMax = Math.max(1, Number(doc?.system?.wounds?.max ?? 1));
            const crit = Number(doc?.system?.wounds?.critical ?? (wCur < 0 ? Math.abs(wCur) : 0));
            const hpPct = clamp(Math.round((Math.max(0, wCur) / wMax) * 100), 0, 100);
            const hpState = hpPct <= 25 || crit > 0 ? "is-crit" : (hpPct <= 55 ? "is-warn" : "is-ok");
            const conds = extractActiveConditions(doc);
            const roleLabel = ROLE_LABELS[link.role] || link.role;
            const canRollMinion = Boolean(doc) && canEditActor(doc);
            const beastSupp = (exoditeInfo.ownerOnBattlefield && doc && isBeastMinion(link, doc))
              ? getEffectiveMinionTraits(owner, doc).suppressed
              : [];
            const loy = loyaltyBonus > 0 ? effectiveMinionLoyalty(owner, doc) : null;

            return `
              <article class="wda-minion-card ${link.isMastiff ? "is-mastiff" : ""}" data-minion-uuid="${esc(link.uuid)}">
                <img class="wda-minion-avatar" src="${esc(img)}" alt="${esc(displayName)}">
                <div class="wda-minion-main">
                  <div class="wda-minion-head">
                    <strong class="wda-minion-name">${esc(displayName)}</strong>
                    <span class="wda-role-badge ${link.isMastiff ? "is-mastiff" : ""}">${esc(roleLabel)}</span>
                    ${loy ? `<span class="wda-role-badge" title="Привычка к власти (Знать): +${esc(loyaltyBonus)} к Лояльности">Лояльность ${esc(loy.total)} (+${esc(loyaltyBonus)})</span>` : ""}
                    ${exoditeInfo.ownerOnBattlefield && isBeastMinion(link, doc) ? `<span class="wda-role-badge">Без Bestial/Stampede</span>` : ""}
                    <label class="wda-sync-toggle" title="Синхронизировать инициативу сразу после хозяина">
                      <input type="checkbox" data-wda-sync-toggle="${esc(link.uuid)}" ${link.initiativeSync ? "checked" : ""} ${!editable ? "disabled" : ""}>
                      <span>Иниц.</span>
                    </label>
                  </div>
                  <div class="wda-hp-wrap">
                    <div class="wda-hp-bar">
                      <div class="wda-hp-fill ${hpState}" style="width:${hpPct}%"></div>
                    </div>
                    <span class="wda-hp-text">Раны: <strong>${esc(wCur)} / ${esc(wMax)}</strong>${crit > 0 ? ` · <span class="wda-crit-text">Крит ${esc(crit)}</span>` : ""}</span>
                  </div>
                  <div class="wda-cond-badges">
                    ${conds.length
                      ? conds.map(c => `<span class="wda-cond-badge">${esc(c.label)}</span>`).join("")
                      : `<span class="wda-muted">Без активных состояний</span>`}
                  </div>
                </div>
                <div class="wda-minion-actions">
                  ${beastSupp.length && canRollMinion ? `<button type="button" class="wda-btn wda-btn-sm" data-wda-exodite-suppress="${esc(link.uuid)}" title="Снять Bestial / Stampede (черта Экзодита)"><i class="fa-solid fa-paw" aria-hidden="true"></i> Снять Bestial/Stampede</button>` : ""}
                  <button type="button" class="wda-btn wda-btn-sm" data-wda-minion-roll="${esc(link.uuid)}" title="Быстрый бросок атаки / Бдительности" ${!canRollMinion ? "disabled" : ""}>
                    <i class="fa-solid fa-dice-d20" aria-hidden="true"></i> Бросок
                  </button>
                  <button type="button" class="wda-btn wda-btn-sm" data-wda-minion-target="${esc(link.uuid)}" title="Выбрать / сфокусировать токен" ${!doc ? "disabled" : ""}>
                    <i class="fa-solid fa-crosshairs" aria-hidden="true"></i> Токен
                  </button>
                  <button type="button" class="wda-btn wda-btn-sm" data-wda-minion-sheet="${esc(link.uuid)}" title="Открыть лист актора" ${!doc ? "disabled" : ""}>
                    <i class="fa-solid fa-id-card" aria-hidden="true"></i> Лист
                  </button>
                  <button type="button" class="wda-btn wda-btn-sm wda-btn-danger" data-wda-minion-unlink="${esc(link.uuid)}" title="Отвязать миньона" ${!editable ? "disabled" : ""}>
                    <i class="fa-solid fa-link-slash" aria-hidden="true"></i>
                  </button>
                </div>
              </article>`;
          }).join("")
        : `<div class="wda-empty">Пока нет привязанных миньонов. Выделите токен миньона на сцене и нажмите «Привязать выделенный токен».</div>`;

      return `
        <div class="wda-shell wda-theme-arbites">
          <header class="wda-header">
            <div class="wda-title-block">
              <div class="wda-title-main">
                <i class="fa-solid fa-paw" aria-hidden="true"></i>
                <span>Тактическая Консоль Стаи</span>
                <span class="wda-actor-chip">${esc(owner.name)}</span>
              </div>
              <div class="wda-subtitle">Привязано миньонов: ${esc(links.length)}${validation.isZagonshchik ? " · Режим «Загонщик» (Option B)" : ""}${!editable ? " · только чтение" : ""}</div>
            </div>
            <div class="wda-header-actions">
              <button type="button" class="wda-btn wda-btn-accent" data-wda-link-selected ${!editable ? "disabled" : ""}>
                <i class="fa-solid fa-link" aria-hidden="true"></i> Привязать выделенный токен
              </button>
              <button type="button" class="wda-btn" data-wda-sync-init ${!editable ? "disabled" : ""}>
                <i class="fa-solid fa-stopwatch" aria-hidden="true"></i> Синхронизировать Инициативу
              </button>
            </div>
          </header>

          <div class="wda-scroll">
            ${highbornBannerHtml}
            ${exoditeBannerHtml}
            ${alertsHtml}
            <section class="wda-minion-list">
              ${cardsHtml}
            </section>
          </div>

          <footer class="wda-footer">
            <span class="wda-footer-hint">Миньоны с галочкой «Иниц.» получают инициативу сразу после хозяина (−0.01).</span>
            <button type="button" class="wda-btn" data-wda-close>Закрыть</button>
          </footer>
        </div>`;
    }

    _replaceHTML(result, content) {
      const prevScrollTop = content.querySelector(".wda-scroll")?.scrollTop ?? 0;
      content.innerHTML = result;
      const nextScroll = content.querySelector(".wda-scroll");
      if (nextScroll && prevScrollTop > 0) nextScroll.scrollTop = prevScrollTop;
    }

    _onRender() {
      const root = this.element;
      if (!root || !this._owner) return;
      const owner = this._owner;

      root.querySelector("[data-wda-link-selected]")?.addEventListener("click", async (ev) => {
        ev.preventDefault();
        const controlled = globalThis.canvas?.tokens?.controlled || [];
        const targets = controlled.filter(t => t?.actor && !isSameActorReference(owner, t.actor.uuid || t.actor.id));
        if (!targets.length) {
          globalThis.ui?.notifications?.warn?.("Выделите на сцене хотя бы один токен миньона (кроме самого хозяина).");
          return;
        }
        let added = 0;
        for (const tok of targets) {
          const a = tok.actor;
          const isMastiff = MASTIFF_NAME_RE.test(a.name || "");
          const isBeast = !isMastiff && (isExoditeOwner(owner) || isBeastMinion(null, a)) && isBeastMinion(null, a);
          const res = await linkMinion(owner, {
            uuid: a.uuid || `Actor.${a.id}`,
            alias: a.name || "",
            role: isMastiff ? "mastiff" : (isBeast ? "beast" : "minion"),
            initiativeSync: true,
            isMastiff,
            isBeast
          });
          if (res.ok) added += 1;
        }
        if (added > 0) {
          globalThis.ui?.notifications?.info?.(`Привязано миньонов: ${added}.`);
          this._renderIfNoHook();
        } else {
          globalThis.ui?.notifications?.warn?.("Выделенные токены уже привязаны.");
        }
      });

      root.querySelector("[data-wda-sync-init]")?.addEventListener("click", async (ev) => {
        ev.preventDefault();
        await syncPackInitiativeInCombat(owner);
      });

      root.querySelectorAll("[data-wda-sync-toggle]").forEach(chk => {
        chk.addEventListener("change", async (ev) => {
          await setMinionInitiativeSync(owner, chk.dataset.wdaSyncToggle, ev.currentTarget.checked);
        });
      });

      root.querySelectorAll("[data-wda-minion-unlink]").forEach(btn => {
        btn.addEventListener("click", async (ev) => {
          ev.preventDefault();
          await unlinkMinion(owner, btn.dataset.wdaMinionUnlink);
          this._renderIfNoHook();
        });
      });

      root.querySelectorAll("[data-wda-minion-sheet]").forEach(btn => {
        btn.addEventListener("click", async (ev) => {
          ev.preventDefault();
          const doc = await resolveMinionActor(btn.dataset.wdaMinionSheet);
          doc?.sheet?.render?.(true);
        });
      });

      root.querySelectorAll("[data-wda-minion-target]").forEach(btn => {
        btn.addEventListener("click", async (ev) => {
          ev.preventDefault();
          const doc = await resolveMinionActor(btn.dataset.wdaMinionTarget);
          const tok = doc?.token?.object || doc?.getActiveTokens?.()?.[0];
          if (!tok) {
            globalThis.ui?.notifications?.warn?.("Токен этого миньона не найден на текущей сцене.");
            return;
          }
          if (ev.shiftKey) {
            tok.setTarget?.(!tok.isTargeted, { releaseOthers: false });
          } else {
            tok.control?.({ releaseOthers: true });
            globalThis.canvas?.animatePan?.({ x: tok.center.x, y: tok.center.y, duration: 250 });
          }
        });
      });

      root.querySelectorAll("[data-wda-minion-roll]").forEach(btn => {
        btn.addEventListener("click", async (ev) => {
          ev.preventDefault();
          const doc = await resolveMinionActor(btn.dataset.wdaMinionRoll);
          if (!doc) return;
          const weapon = actorItems(doc).find(i => i.type === "weapon" && i.system?.equipped)
            || actorItems(doc).find(i => i.type === "weapon");
          if (weapon && typeof doc.sheet?._showAttackDialog === "function") {
            doc.sheet._showAttackDialog(weapon);
            return;
          }
          const perFallback = (Number(doc.system?.characteristics?.per?.total ?? doc.system?.characteristics?.ws?.total ?? 30) || 30) - 20;
          const awTotal = Number(doc.system?.skills?.awareness?.total ?? perFallback);
          if (typeof doc.sheet?._rollSkill === "function") {
            doc.sheet._rollSkill("Бдительность", awTotal, "per");
            return;
          }
          doc.sheet?.render?.(true);
        });
      });

      root.querySelectorAll("[data-wda-exodite-suppress]").forEach(btn => {
        btn.addEventListener("click", async (ev) => {
          ev.preventDefault();
          const doc = await resolveMinionActor(btn.dataset.wdaExoditeSuppress);
          if (!doc) return;
          const r = await applyExoditeBeastSuppression(owner, doc);
          if (r.ok && r.removed.length) {
            globalThis.ui?.notifications?.info?.(`Экзодит снял черты у «${doc.name}»: ${r.removed.join(", ")}.`);
            this._renderIfNoHook();
          }
        });
      });

      root.querySelector("[data-wda-close]")?.addEventListener("click", (ev) => {
        ev.preventDefault();
        this.close();
      });
    }
  }

  _MinionManagerClass = MinionManager;
  return _MinionManagerClass;
}

/**
 * Открыть Менеджер Миньонов и Кибермастифов для указанного (или активного) актора.
 */
export function openMinionManager(ownerActor = null, opts = {}) {
  const target = ownerActor
    || globalThis.canvas?.tokens?.controlled?.[0]?.actor
    || globalThis.game?.user?.character
    || null;
  if (!target) {
    globalThis.ui?.notifications?.warn?.("Выберите токен или назначьте персонажа для открытия Менеджера Миньонов.");
    return null;
  }
  const ManagerClass = createMinionManagerClass();
  if (!ManagerClass) return null;

  const ownerKey = actorInstanceKey(target);
  let inst = ownerKey ? _openManagers.get(ownerKey) : null;
  if (!inst) {
    inst = new ManagerClass(target, opts);
    if (ownerKey) _openManagers.set(ownerKey, inst);
  } else {
    inst._owner = target;
    inst._ownerKey = ownerKey;
  }
  inst.render({ force: true });
  return inst;
}
