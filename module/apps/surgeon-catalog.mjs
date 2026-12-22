// module/apps/surgeon-catalog.mjs
// ═══════════════════════════════════════════════════════════════════════════
//  Чистое ядро каталога и синхронизации Хирургеона (без глобалов Foundry).
//  • Объединяет ВСЕ источники имплантов: склад актора, компендиум implants,
//    каноническую IMPLANT_LIBRARY (275+ позиций) и мировые предметы ГМа.
//  • Безопасно дедуплицирует с учётом двуязычных названий и категорий
//    (напр. Voidskin кибернетика vs биоимплант Друкхари).
//  • Раскладывает все импланты по 10 анатомическим системам и фильтрам
//    категорий, подготавливает превью-чипы и данные создания/установки.
// ═══════════════════════════════════════════════════════════════════════════

import { classifyImplant, implantCatColor } from "../constants/body-map.mjs";
import {
  MECHANICUS_FRAME_DEFS,
  formatImplantAutoChips,
  identifyMechanicusFrame,
  implantMech,
  isMechanicusFrame,
  resolveActorFrameState
} from "../constants/implant-mechanics.mjs";
import { HUD_ICON_DIR, resolveSheetItemIcon } from "../helpers/hud-icons.mjs";

export const SURGEON_NS = "warhammer-dbc";
export const SURGEON_INST_FLAG = "installed";

export const QUAL_LABELS = Object.freeze({
  poor: "Poor.Q",
  common: "Comm.Q",
  good: "Good.Q",
  best: "Best.Q",
  artisan: "Arts.Q"
});

export const QUALITY_CHOICES = Object.freeze([
  { id: "auto",    label: "Авто",   hint: "Качество по канону импланта" },
  { id: "poor",    label: "Poor.Q", hint: "Низкое качество" },
  { id: "common",  label: "Comm.Q", hint: "Обычное качество" },
  { id: "good",    label: "Good.Q", hint: "Хорошее качество" },
  { id: "best",    label: "Best.Q", hint: "Высшее качество" },
  { id: "artisan", label: "Arts.Q", hint: "Ремесленное качество" }
]);

export const IMPL_CAT_LABELS = Object.freeze({
  mechanicus:    "Механикус",
  mechEnergy:    "Механикум · Энергия",
  mechFocus:     "Механикум · Фокус",
  mechOther:     "Механикум · Прочее",
  mechadendrite: "Мехадендриты",
  skitarii:      "Скитарии",
  bionic:        "Бионика",
  cybernetic:    "Кибернетика",
  psybernetic:   "Псибернетика",
  archeotech:    "Археотех",
  bioimplant:    "Биоимплант",
  necrodermal:   "Гробничная"
});

export const IMPL_CATEGORY_CHOICES = Object.freeze([
  { id: "bionic",        label: "Бионика" },
  { id: "cybernetic",    label: "Кибернетика" },
  { id: "mechanicus",    label: "Механикус" },
  { id: "mechEnergy",    label: "Механикум · Энергия" },
  { id: "mechFocus",     label: "Механикум · Фокус" },
  { id: "mechOther",     label: "Механикум · Прочее" },
  { id: "mechadendrite", label: "Мехадендриты" },
  { id: "skitarii",      label: "Скитарии" },
  { id: "psybernetic",   label: "Псибернетика" },
  { id: "archeotech",    label: "Археотех" },
  { id: "bioimplant",    label: "Биоимплант (Друкхари)" },
  { id: "necrodermal",   label: "Гробничная (Некрокузнец)" }
]);

export const CAT_FILTER_DEFS = Object.freeze([
  { id: "all",           label: "Все",          color: "#e8ca82" },
  { id: "owned",         label: "Со склада",    color: "#ffd24d" },
  { id: "bionic",        label: "Бионика",      color: "#4dd2ff" },
  { id: "cybernetic",    label: "Кибернетика",  color: "#7fe0a8" },
  { id: "mechanicus",    label: "Механикус",    color: "#ff9a3c" },
  { id: "frames",        label: "Фреймы",       color: "#ff9a3c" },
  { id: "mechadendrite", label: "Мехадендриты", color: "#ff9a3c" },
  { id: "skitarii",      label: "Скитарии",     color: "#ff6b3c" },
  { id: "psybernetic",   label: "Псибернетика", color: "#c06fff" },
  { id: "bioimplant",    label: "Биоимпланты",  color: "#ff5a8a" },
  { id: "necrodermal",   label: "Гробничная",   color: "#4dff9a" },
  { id: "aeldari",       label: "Аэльдари",     color: "#76e4ff" },
  { id: "archeotech",    label: "Археотех",     color: "#ffd24d" },
  { id: "world",         label: "Мировые",      color: "#d4b4ff" }
]);

export const SURGEON_SYSTEMS = Object.freeze([
  { id: "cortex", label: "Лобная кора",       shortLabel: "Кора",     iconImg: `${HUD_ICON_DIR}/mod-psy.webp`,      kinds: ["cranial"],                  sideable: false, loci: "cranial",             parts: "head",                                         defaultInstalled: "лобная кора" },
  { id: "ocular", label: "Окулярная система", shortLabel: "Глаза",    iconImg: `${HUD_ICON_DIR}/mod-night.webp`,    kinds: ["eye"],                      sideable: true,  loci: "eye:left eye:right",  parts: "head",                                         defaultInstalled: "глаз" },
  { id: "respir", label: "Дыхание и лицо",    shortLabel: "Дыхание",  iconImg: `${HUD_ICON_DIR}/mod-cond.webp`,     kinds: ["respirator", "lung"],       sideable: false, loci: "respirator lung",     parts: "body",                                         defaultInstalled: "дыхательная система" },
  { id: "circ",   label: "Кровь и реактор",   shortLabel: "Кровь",    iconImg: `${HUD_ICON_DIR}/mod-faith.webp`,    kinds: ["heart"],                    sideable: false, loci: "heart",               parts: "body",                                         defaultInstalled: "сердце" },
  { id: "skel",   label: "Скелет и мышцы",    shortLabel: "Скелет",   iconImg: `${HUD_ICON_DIR}/mod-armor.webp`,    kinds: ["skeleton"],                 sideable: false, loci: "skeleton",            parts: "body",                                         defaultInstalled: "скелет" },
  { id: "skin",   label: "Кожа и покровы",    shortLabel: "Кожа",     iconImg: `${HUD_ICON_DIR}/act-dodge.webp`,    kinds: ["skin"],                     sideable: false, loci: "skin",                parts: "head body leftArm rightArm leftLeg rightLeg",  defaultInstalled: "подкожно" },
  { id: "arms",   label: "Руки",              shortLabel: "Руки",     iconImg: `${HUD_ICON_DIR}/wpn-gauntlet.webp`, kinds: ["arm"],                      sideable: true,  loci: "arm:left arm:right",  parts: "leftArm rightArm",                             defaultInstalled: "рука" },
  { id: "legs",   label: "Ноги",              shortLabel: "Ноги",     iconImg: `${HUD_ICON_DIR}/act-parry.webp`,    kinds: ["leg"],                      sideable: true,  loci: "leg:left leg:right",  parts: "leftLeg rightLeg",                             defaultInstalled: "нога" },
  { id: "mech",   label: "Механодендриты",    shortLabel: "Дендриты", iconImg: `${HUD_ICON_DIR}/mod-tech.webp`,     kinds: ["mechadendrite"],            sideable: false, loci: "mechadendrite",       parts: "body",                                         defaultInstalled: "механодендрит" },
  { id: "other",  label: "Торс и прочее",     shortLabel: "Торс",     iconImg: `${HUD_ICON_DIR}/mod-skills.webp`,   kinds: [null, "torso", "fullbody"],  sideable: false, loci: "torso other fullbody", parts: "body",                                        defaultInstalled: "торс" }
]);

const MECHANICUS_CATS = new Set(["mechanicus", "mechEnergy", "mechFocus", "mechOther"]);

export function isImplantItem(item) {
  return item?.type === "implant" || item?.type === "cybernetic";
}

export function getImplantFlag(item, key) {
  if (!item) return undefined;
  if (typeof item.getFlag === "function") return item.getFlag(SURGEON_NS, key);
  return item.flags?.[SURGEON_NS]?.[key];
}

export function isImplantInstalled(item) {
  return Boolean(getImplantFlag(item, SURGEON_INST_FLAG));
}

export function normImplantName(name = "") {
  return String(name || "")
    .replace(/[’‘`]/g, "'")
    .replace(/[–—−]/g, "-")
    .replace(/ё/gi, "е")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export function implantKeys(name = "") {
  const raw = String(name || "");
  const full = normImplantName(raw);
  if (!full) return { full: "", halves: [], bilingual: false };
  const slash = raw.indexOf("/");
  if (slash < 0) return { full, halves: [full], bilingual: false };
  const left = normImplantName(raw.slice(0, slash));
  const right = normImplantName(raw.slice(slash + 1));
  const halves = [...new Set([left, right].filter(Boolean))];
  return { full, halves, bilingual: halves.length > 1 };
}

/** Разбирает «English / Русский» или «Русский / English» на русскую основу и подзаголовок. */
export function splitImplantTitle(name = "") {
  const full = String(name || "").trim();
  const idx = full.indexOf(" / ");
  if (idx < 0) return { ru: full, en: "", full };
  const left = full.slice(0, idx).trim();
  const right = full.slice(idx + 3).trim();
  const leftCyr = /[а-яё]/i.test(left);
  const rightCyr = /[а-яё]/i.test(right);
  if (leftCyr && !rightCyr) return { ru: left, en: right, full };
  if (rightCyr && !leftCyr) return { ru: right, en: left, full };
  return { ru: right || left, en: left, full };
}

export function implantMatches(aKeys, bKeys, halfCounts = null, aCat = "", bCat = "") {
  if (!aKeys?.full || !bKeys?.full) return false;
  // Разделяем одноимённые импланты из принципиально разных семейств (напр. Voidskin кибернетика vs биоимплант).
  if (aCat && bCat && (aCat === "bioimplant") !== (bCat === "bioimplant")) return false;
  if (aKeys.full === bKeys.full) return true;
  if (aKeys.bilingual !== bKeys.bilingual) {
    const single = aKeys.bilingual ? bKeys.full : aKeys.full;
    const bi = aKeys.bilingual ? aKeys : bKeys;
    if (!bi.halves.includes(single)) return false;
    if (halfCounts && (halfCounts.get(single) || 0) > 1) return false;
    return true;
  }
  return false;
}

export function kindOfImplant(item) {
  return classifyImplant(item?.name || "", item?.system?.installed || "", item?.system?.category || "")?.kind || null;
}

export function systemDefById(id) {
  return SURGEON_SYSTEMS.find(s => s.id === id) || null;
}

export function systemIdForKind(kind) {
  const k = kind ?? null;
  for (const sys of SURGEON_SYSTEMS) {
    if (sys.kinds.includes(k)) return sys.id;
  }
  return "other";
}

export function systemDefForImplant(item) {
  return systemDefById(systemIdForKind(kindOfImplant(item))) || SURGEON_SYSTEMS[SURGEON_SYSTEMS.length - 1];
}

/** Свободная сторона ("left" | "right" | null) для парной системы (глаза, руки, ноги). */
export function pickFreeBodySide(actorItems = [], sysDef = null, preferred = null) {
  if (!sysDef?.sideable) return null;
  const kset = new Set(sysDef.kinds);
  const used = new Set(
    actorItems
      .filter(i => isImplantItem(i) && kset.has(kindOfImplant(i)) && isImplantInstalled(i))
      .map(i => getImplantFlag(i, "bodySide"))
      .filter(s => s === "left" || s === "right")
  );
  if ((preferred === "left" || preferred === "right") && !used.has(preferred)) return preferred;
  if (!used.has("left")) return "left";
  if (!used.has("right")) return "right";
  return null;
}

/** Смена фрейма со склада и из каталога проходит одним обновлением документов. */
export async function activateImplant(actor, target, patch, replaced = []) {
  if (!replaced.length) return target.update(patch);
  const old = replaced.map(item => {
    const off = { _id: item.id, [`flags.${SURGEON_NS}.-=${SURGEON_INST_FLAG}`]: null };
    if (item.system?.shield?.status === "active" || item.system?.shield?.equipped) {
      off["system.shield.status"] = "inactive";
      off["system.shield.equipped"] = false;
      if (!item.system.shield.isSpecialRating) off["system.shield.currentRating"] = 0;
    }
    return off;
  });
  const updates = [...old, { _id: target.id, ...patch }];
  const restore = updates.map(({ _id, ...changes }) => {
    const source = actor.items.get(_id).toObject();
    const p = { _id };
    for (const raw of Object.keys(changes)) {
      const field = raw.replace(".-=", ".");
      const value = foundry.utils.getProperty(source, field);
      if (value === undefined) p[field.replace(/\.([^.]+)$/, ".-=$1")] = null;
      else p[field] = value;
    }
    return p;
  });
  try {
    await actor.updateEmbeddedDocuments("Item", updates);
    if (!isImplantInstalled(target) || replaced.some(isImplantInstalled)) throw Error("Смена фрейма отменена.");
  } catch (error) {
    await actor.updateEmbeddedDocuments("Item", restore);
    throw error;
  }
}

function stripPlain(raw = "") {
  return String(raw || "")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function shortSummary(raw = "", maxLen = 140) {
  const plain = stripPlain(raw);
  if (!plain) return "";
  return plain.length > maxLen ? `${plain.slice(0, maxLen - 1).trimEnd()}…` : plain;
}

function isAeldariImplant(doc) {
  const s = doc?.system || {};
  if (s.eldar || s.book === "aeldari") return true;
  const hay = `${doc?.name || ""} ${(Array.isArray(doc?.folderPath) ? doc.folderPath.join(" ") : "")}`;
  return /аэльдар|эльдар|wraithbone|психокост/i.test(hay);
}

function matchCatFilter(entry, filterId) {
  if (!filterId || filterId === "all") return true;
  if (filterId === "owned") return entry.source === "own";
  if (filterId === "world") return entry.source === "world";
  if (filterId === "aeldari") return entry.isAeldari;
  if (filterId === "frames") return Boolean(entry.isFrame);
  if (filterId === "mechanicus") return MECHANICUS_CATS.has(entry.category);
  return entry.category === filterId;
}

function buildHalfCounts(entries) {
  const counts = new Map();
  for (const d of entries) {
    if (!d.keys?.bilingual) continue;
    for (const h of d.keys.halves) counts.set(h, (counts.get(h) || 0) + 1);
  }
  return counts;
}

function toRawObject(doc) {
  if (!doc) return null;
  if (typeof doc.toObject === "function") return doc.toObject();
  return structuredClone(doc);
}

function _hasAnyNumericEffects(effects) {
  if (!effects || typeof effects !== "object") return false;
  if (effects.charBonusStat && (Number(effects.charBonusValue) || 0) !== 0) return true;
  if (Array.isArray(effects.charBonuses) && effects.charBonuses.some(c => c?.stat && (Number(c.value) || 0) !== 0)) return true;
  if (Array.isArray(effects.charValueBonuses) && effects.charValueBonuses.some(c => c?.stat && (Number(c.value) || 0) !== 0)) return true;
  for (const [k, v] of Object.entries(effects)) {
    if (k === "charBonusStat" || k === "charBonusValue" || k === "charBonuses" || k === "charValueBonuses") continue;
    if (typeof v === "number" && v !== 0) return true;
  }
  return false;
}

function _looksStaleFrameText(rawEffect = "", rawDesc = "") {
  const ef = String(rawEffect || "");
  const ds = String(rawDesc || "");
  if (/на 1 \.|генерацию на 1 в Ход|\+5 к максимуму и \+5 к максимуму|макси-мум| Фреймы$| Прочие$/i.test(ds)) return true;
  if (ef && !/[+\-−\d⚙⚡]/.test(ef) && /^Фрейм |^Это обычное человеческое тело/i.test(ef)) return true;
  return false;
}

function enrichEntry(doc, { source, key, uuid = "", worldId = "", libIdx = -1, canonicalFallback = null } = {}) {
  const rawSys = doc?.system || {};
  const fbSys = canonicalFallback?.system || {};
  const category = rawSys.category || fbSys.category || "cybernetic";
  const installed = rawSys.installed || fbSys.installed || "";
  const quality = rawSys.quality || fbSys.quality || "common";
  const availability = rawSys.availability ?? fbSys.availability ?? 0;
  const frameId = identifyMechanicusFrame(doc?.name || "");
  const isFrame = Boolean(frameId);
  const preferCanonicalText = isFrame && fbSys.effect && _looksStaleFrameText(rawSys.effect, rawSys.description);
  const effect = preferCanonicalText ? fbSys.effect : (rawSys.effect || fbSys.effect || "");
  const description = preferCanonicalText ? (fbSys.description || rawSys.description || "") : (rawSys.description || fbSys.description || "");
  const linkedWeapon = rawSys.linkedWeapon || fbSys.linkedWeapon || "";
  const hasShield = Boolean(rawSys.shield?.enabled || fbSys.shield?.enabled);
  const effects = _hasAnyNumericEffects(rawSys.effects)
    ? rawSys.effects
    : (_hasAnyNumericEffects(fbSys.effects) ? fbSys.effects : (rawSys.effects || fbSys.effects || {}));

  const synthItem = {
    name: doc?.name || "",
    type: doc?.type || "implant",
    img: doc?.img || "",
    system: { ...fbSys, ...rawSys, category, installed, quality, availability, effect, description, effects }
  };

  const title = splitImplantTitle(synthItem.name);
  const kind = kindOfImplant(synthItem);
  const systemId = systemIdForKind(kind);
  const sysDef = systemDefById(systemId);
  const catColor = implantCatColor(category);
  const catLabel = isFrame ? "Фрейм" : (IMPL_CAT_LABELS[category] ?? category);
  const aeldari = isAeldariImplant(doc) || isAeldariImplant(canonicalFallback);

  let autoChips = [];
  try {
    autoChips = formatImplantAutoChips(synthItem) || [];
  } catch { autoChips = []; }

  const mech = implantMech(synthItem.name, category);
  const extraChips = [];
  if (mech?.traits?.length) extraChips.push(...mech.traits.slice(0, 2));
  if (linkedWeapon) extraChips.push(`⚔ ${linkedWeapon}`);
  if (hasShield) extraChips.push("🛡 Встроенный щит");

  const folderLabel = Array.isArray(doc?.folderPath) && doc.folderPath.length
    ? doc.folderPath[doc.folderPath.length - 1]
    : (doc?.folder?.name || "");

  const summary = shortSummary(effect || description || mech?.note || "", 150);
  const fullText = stripPlain(description || effect || mech?.note || "");
  const searchHay = [
    synthItem.name,
    title.ru,
    title.en,
    catLabel,
    isFrame ? "фрейм frame" : "",
    sysDef?.label || "",
    folderLabel,
    summary,
    autoChips.join(" "),
    extraChips.join(" ")
  ].join(" ").toLowerCase().replace(/ё/g, "е");

  return {
    key,
    source,
    uuid,
    worldId,
    libIdx,
    name: synthItem.name,
    ruName: title.ru,
    enName: title.en,
    img: resolveSheetItemIcon(synthItem),
    category,
    catLabel,
    catColor,
    isFrame,
    frameId,
    isAeldari: aeldari,
    kind,
    systemId,
    systemLabel: sysDef?.shortLabel || sysDef?.label || "",
    rarity: Number.isFinite(Number(availability)) ? Number(availability) : null,
    defaultQuality: quality,
    defaultQualityLabel: isFrame ? "ФРЕЙМ" : (QUAL_LABELS[quality] ?? ""),
    autoChips: [...autoChips.slice(0, 5), ...extraChips.slice(0, 2)],
    summary,
    fullText,
    folderLabel,
    linkedWeapon,
    hasShield,
    keys: implantKeys(synthItem.name),
    searchHay,
    rawData: source === "lib" ? toRawObject(doc) : null,
    canonicalDoc: canonicalFallback ? toRawObject(canonicalFallback) : null
  };
}

/**
 * Сливает и дедуплицирует ВСЕ источники имплантов в единый синхронизированный каталог:
 *   1. Компендиум `warhammer-dbc.implants` (приоритет UUID и правок ГМа)
 *   2. Каноническая `IMPLANT_LIBRARY` (добивает все недостающие в несинхронизированном паке)
 *   3. Мировые предметы `game.items` (домашние/кастомные импланты ГМа)
 */
export function mergeImplantCatalog({ packDocs = [], libraryDocs = [], worldDocs = [] } = {}) {
  const libByExact = new Map();
  const libByName = new Map();
  for (let i = 0; i < libraryDocs.length; i++) {
    const d = libraryDocs[i];
    if (!d || !isImplantItem(d)) continue;
    const nk = normImplantName(d.name);
    const cat = d.system?.category || "cybernetic";
    libByExact.set(`${nk}|${cat}`, { doc: d, idx: i });
    if (!libByName.has(nk)) libByName.set(nk, { doc: d, idx: i });
  }

  const entries = [];
  const seenExact = new Set();

  // 1) Компендиум implants
  for (const d of packDocs) {
    if (!d || !isImplantItem(d)) continue;
    const nk = normImplantName(d.name);
    const cat = d.system?.category || "cybernetic";
    const ek = `${nk}|${cat}`;
    if (seenExact.has(ek)) continue;
    seenExact.add(ek);
    const fb = libByExact.get(ek)?.doc || libByName.get(nk)?.doc || null;
    entries.push(enrichEntry(d, {
      source: "pack",
      key: `pack:${d.uuid || d.id || nk}`,
      uuid: d.uuid || "",
      canonicalFallback: fb
    }));
  }

  // 2) Каноническая библиотека (все отсутствующие в паке позиции — гарантируем 100% полноту!)
  const packHalfCounts = buildHalfCounts(entries);
  for (let i = 0; i < libraryDocs.length; i++) {
    const d = libraryDocs[i];
    if (!d || !isImplantItem(d)) continue;
    const nk = normImplantName(d.name);
    const cat = d.system?.category || "cybernetic";
    const ek = `${nk}|${cat}`;
    if (seenExact.has(ek)) continue;
    const dKeys = implantKeys(d.name);
    if (entries.some(e => implantMatches(e.keys, dKeys, packHalfCounts, e.category, cat))) continue;
    seenExact.add(ek);
    entries.push(enrichEntry(d, {
      source: "lib",
      key: `lib:${i}`,
      libIdx: i
    }));
  }

  // 3) Мировые импланты из боковой панели предметов мира (game.items)
  for (const d of worldDocs) {
    if (!d || !isImplantItem(d)) continue;
    const nk = normImplantName(d.name);
    const cat = d.system?.category || "cybernetic";
    const ek = `${nk}|${cat}|world:${d.id || d._id || ""}`;
    if (seenExact.has(ek)) continue;
    seenExact.add(ek);
    entries.push(enrichEntry(d, {
      source: "world",
      key: `world:${d.id || d._id || nk}`,
      uuid: d.uuid || "",
      worldId: d.id || d._id || ""
    }));
  }

  entries.sort((a, b) => a.ruName.localeCompare(b.ruName, "ru"));
  const halfCounts = buildHalfCounts(entries);
  return { entries, halfCounts };
}

/** Проверяет, можно ли установить данный имплант из каталога на актора (или уже на складе / лимит). */
export function checkImplantEligibility(actorItems = [], entry, sysDef, halfCounts = null) {
  const implants = actorItems.filter(isImplantItem);
  const same = implants.filter(i =>
    implantMatches(implantKeys(i.name), entry.keys, halfCounts, i.system?.category || "", entry.category)
  );
  const stowed = same.find(i => !isImplantInstalled(i)) || null;
  const installedCount = same.filter(isImplantInstalled).length;
  const limit = sysDef?.sideable ? 2 : 1;

  if (entry.source === "own") {
    return { canInstall: true, reason: "", stowedId: entry.ownId || "", installedCount, limit };
  }
  if (stowed) {
    return { canInstall: true, reason: "stowed", stowedId: stowed.id, installedCount, limit };
  }
  if (installedCount >= limit) {
    return { canInstall: false, reason: "installed", stowedId: "", installedCount, limit };
  }
  return { canInstall: true, reason: "", stowedId: "", installedCount, limit };
}

/**
 * Собирает отфильтрованные карточки каталога для визуального пикера Хирургеона
 * (склад актора идёт первым + все подходящие импланты из объединённого каталога).
 */
export function buildSurgeonCatalogView({
  actorItems = [],
  catalog = { entries: [], halfCounts: new Map() },
  systemId = "all",
  category = "all",
  query = ""
} = {}) {
  const q = normImplantName(query);
  const implants = actorItems.filter(isImplantItem);

  // 1) Неустановленные предметы на складе актора
  const ownedEntries = implants
    .filter(i => !isImplantInstalled(i))
    .map(i => ({
      ...enrichEntry(i, { source: "own", key: `own:${i.id}` }),
      ownId: i.id,
      sourceBadge: "СКЛАД",
      isOwned: true
    }))
    .sort((a, b) => a.ruName.localeCompare(b.ruName, "ru"));

  const frameState = resolveActorFrameState(implants);

  // Вычисляем счётчики для пилюль категорий в рамках выбранной системы и поиска
  const allPool = [];
  for (const own of ownedEntries) {
    if (systemId !== "all" && own.systemId !== systemId) continue;
    if (q && !own.searchHay.includes(q)) continue;
    const isFrameSwap = own.isFrame && own.frameId !== "maximus" && frameState.baseFrame && frameState.baseFrame !== own.frameId;
    allPool.push({
      ...own,
      actionState: "own",
      actionLabel: isFrameSwap ? "Сменить фрейм (склад)" : "Установить со склада",
      disabled: false
    });
  }

  for (const entry of catalog.entries || []) {
    if (systemId !== "all" && entry.systemId !== systemId) continue;
    if (q && !entry.searchHay.includes(q)) continue;
    const sysDef = systemDefById(entry.systemId);
    const elig = checkImplantEligibility(implants, entry, sysDef, catalog.halfCounts);
    // Если предмет уже лежит на складе, он уже показан выше как «СКЛАД» — не дублируем строку!
    if (elig.reason === "stowed") continue;
    const nextSide = sysDef?.sideable ? pickFreeBodySide(implants, sysDef) : null;
    const sideHint = nextSide === "left" ? " (Л)" : nextSide === "right" ? " (П)" : "";
    const isFrameSwap = elig.canInstall && entry.isFrame && entry.frameId !== "maximus" && frameState.baseFrame && frameState.baseFrame !== entry.frameId;
    const isMaximusOverlay = elig.canInstall && entry.frameId === "maximus" && frameState.baseFrame && MECHANICUS_FRAME_DEFS[frameState.baseFrame]?.compatibleWithMaximus;
    const actionLabel = !elig.canInstall
      ? "Установлен"
      : isFrameSwap
        ? "Сменить фрейм"
        : isMaximusOverlay
          ? "Установить поверх"
          : `Установить${sideHint}`;
    allPool.push({
      ...entry,
      sourceBadge: entry.source === "world" ? "МИР" : (entry.source === "lib" ? "БАЗА" : ""),
      isOwned: false,
      actionState: elig.canInstall ? "install" : "installed",
      actionLabel,
      disabled: !elig.canInstall,
      installedCount: elig.installedCount,
      limit: elig.limit
    });
  }

  // Считаем счётчики для каждой пилюли категорий
  const catCounts = new Map();
  for (const f of CAT_FILTER_DEFS) catCounts.set(f.id, 0);
  for (const row of allPool) {
    for (const f of CAT_FILTER_DEFS) {
      if (matchCatFilter(row, f.id)) catCounts.set(f.id, (catCounts.get(f.id) || 0) + 1);
    }
  }

  const categoryPills = CAT_FILTER_DEFS
    .map(f => ({
      ...f,
      count: catCounts.get(f.id) || 0,
      active: category === f.id
    }))
    .filter(f => f.id === "all" || f.active || f.count > 0);

  const items = allPool.filter(row => matchCatFilter(row, category));

  // Счётчики по 10 системам тела (для верхних вкладок выбора системы в каталоге)
  const sysCounts = new Map();
  let totalAllSys = 0;
  const countRowForSys = (row) => {
    if (q && !row.searchHay.includes(q)) return;
    if (!matchCatFilter(row, category)) return;
    totalAllSys++;
    sysCounts.set(row.systemId, (sysCounts.get(row.systemId) || 0) + 1);
  };
  for (const own of ownedEntries) countRowForSys(own);
  for (const entry of catalog.entries || []) {
    const sysDef = systemDefById(entry.systemId);
    const elig = checkImplantEligibility(implants, entry, sysDef, catalog.halfCounts);
    if (elig.reason === "stowed") continue;
    countRowForSys(entry);
  }

  const systemPills = [
    { id: "all", label: "Все системы", count: totalAllSys, active: systemId === "all" },
    ...SURGEON_SYSTEMS.map(s => ({
      id: s.id,
      label: s.shortLabel,
      fullLabel: s.label,
      count: sysCounts.get(s.id) || 0,
      active: systemId === s.id
    }))
  ];

  return {
    items,
    totalCount: items.length,
    ownedCount: ownedEntries.length,
    categoryPills,
    systemPills
  };
}

/**
 * Рассчитать переход при установке Фрейма Механикум (DoomBC Core, стр. 273–274):
 *  • Базовый фрейм взаимоисключим — предыдущий базовый фрейм извлекается на склад.
 *  • «Максимус» ставится ПОВЕРХ совместимого базового фрейма, но несовместим с Хоминис/Фактор.
 *  • Для Астартес выдаётся предупреждение (не блокируя ГМа).
 */
export function planFrameInstallTransition(actorItems = [], targetItemOrName, { actorRace = "" } = {}) {
  const frameId = identifyMechanicusFrame(targetItemOrName);
  if (!frameId) return { isFrame: false, frameId: null, toExtract: [], warnings: [] };

  const installedFrames = (actorItems || [])
    .filter(i => isImplantItem(i) && isImplantInstalled(i))
    .map(i => ({ item: i, fid: identifyMechanicusFrame(i) }))
    .filter(x => Boolean(x.fid));

  const toExtract = [];
  const warnings = [];
  const targetDef = MECHANICUS_FRAME_DEFS[frameId];

  if (actorRace === "astartes") {
    warnings.push("По правилам DoomBC Core (стр. 273) фреймы Механикум недоступны для Космодесантников.");
  }

  if (frameId === "maximus") {
    for (const cur of installedFrames) {
      if (cur.fid === "maximus") continue;
      if (!MECHANICUS_FRAME_DEFS[cur.fid]?.compatibleWithMaximus) {
        toExtract.push(cur.item);
        warnings.push(`Фрейм Максимус нельзя ставить поверх «${MECHANICUS_FRAME_DEFS[cur.fid]?.ru || cur.item.name}» — базовый фрейм извлечён на склад.`);
      }
    }
  } else {
    for (const cur of installedFrames) {
      if (cur.fid === frameId) continue;
      if (cur.fid === "maximus") {
        if (!targetDef?.compatibleWithMaximus) {
          toExtract.push(cur.item);
          warnings.push(`Фрейм «${targetDef?.ru || frameId}» несовместим с Максимусом — Максимус извлечён на склад.`);
        }
      } else {
        toExtract.push(cur.item);
      }
    }
  }

  return { isFrame: true, frameId, toExtract, warnings };
}

/** Подготовить чистый объект предмета для `actor.createEmbeddedDocuments("Item", [obj])`. */
export function prepareImplantCreationData(baseObj, { qualityOverride = "auto", side = null, defaultInstalled = "", canonicalFallback = null } = {}) {
  const obj = structuredClone(baseObj || {});
  delete obj._id;
  delete obj.folder;
  delete obj.sort;
  delete obj.folderPath;
  if (!obj.type || !isImplantItem(obj)) obj.type = "implant";
  if (!obj.system || typeof obj.system !== "object") obj.system = {};

  // Подстраховка от устаревшего компендиума: добиваем отсутствующие/устаревшие каноничные поля из IMPLANT_LIBRARY.
  const fbSys = canonicalFallback?.system;
  if (fbSys && typeof fbSys === "object") {
    if (!_hasAnyNumericEffects(obj.system.effects) && _hasAnyNumericEffects(fbSys.effects)) {
      obj.system.effects = structuredClone(fbSys.effects);
    }
    if (!obj.system.shield?.enabled && fbSys.shield?.enabled) {
      obj.system.shield = structuredClone(fbSys.shield);
    }
    if (!obj.system.linkedWeapon && fbSys.linkedWeapon) {
      obj.system.linkedWeapon = fbSys.linkedWeapon;
    }
    if (!obj.system.category && fbSys.category) obj.system.category = fbSys.category;
    if (!obj.system.installed && fbSys.installed) obj.system.installed = fbSys.installed;
    if (!obj.system.book && fbSys.book) obj.system.book = fbSys.book;
    if (fbSys.eldar && !obj.system.eldar) obj.system.eldar = true;
    if (isMechanicusFrame(obj) && _looksStaleFrameText(obj.system.effect, obj.system.description)) {
      if (fbSys.effect) obj.system.effect = fbSys.effect;
      if (fbSys.description) obj.system.description = fbSys.description;
    } else {
      if (!obj.system.effect && fbSys.effect) obj.system.effect = fbSys.effect;
      if (!obj.system.description && fbSys.description) obj.system.description = fbSys.description;
    }
  }

  const isFrame = isMechanicusFrame(obj);
  if (!isFrame && qualityOverride && qualityOverride !== "auto" && QUAL_LABELS[qualityOverride]) {
    obj.system.quality = qualityOverride;
  } else if (!obj.system.quality) {
    obj.system.quality = "common";
  }
  if (!obj.system.installed && defaultInstalled) {
    obj.system.installed = defaultInstalled;
  }
  if (!obj.flags || typeof obj.flags !== "object") obj.flags = {};
  if (!obj.flags[SURGEON_NS] || typeof obj.flags[SURGEON_NS] !== "object") obj.flags[SURGEON_NS] = {};
  obj.flags[SURGEON_NS][SURGEON_INST_FLAG] = true;
  if (side === "left" || side === "right") {
    obj.flags[SURGEON_NS].bodySide = side;
  }
  return obj;
}
