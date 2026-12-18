// module/automation/core/utils.mjs
// Общие чистые утилиты подсистемы автоматизации Warhammer DBC (без зависимостей от jQuery/AppV1).

import { esc } from "../../helpers/html.mjs";
export { esc };

/** Декодировать базовые HTML-сущности, созданные `esc()` в карточках чата. */
export function unescapeHtmlEntities(str) {
  return String(str ?? "")
    .replace(/&rarr;/gi, "→")
    .replace(/&nbsp;/gi, " ")
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;|&#x0*27;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&amp;/gi, "&");
}

/**
 * Проверить, дублирует ли `psyEffect` ActiveEffect уже поддерживаемую `psychicPower`
 * на самом акторе-кастере (во избежание двойного наложения бонусов/брони/реакций).
 */
export function isDuplicateSustainedPsyEffect(actor, effect) {
  if (!actor || !effect) return false;
  const pe = effect.flags?.[NS]?.psyEffect || effect.flags?.["warhammer-dbc"]?.psyEffect;
  if (!pe || typeof pe !== "object") return false;

  const sustainedIds = new Set();
  const sustainedNames = new Set();
  for (const item of actorItems(actor)) {
    const isSustPsy = item?.type === "psychicPower" && item.system?.isSustained;
    const isSustTech = item?.type === "techPower" && (item.system?.sustained || item.system?.miracleType === "passive");
    if (!isSustPsy && !isSustTech) continue;
    if ((item.system?.effects?.targetScope || "self") === "enemies") continue;
    if (item.id) sustainedIds.add(String(item.id));
    if (item._id) sustainedIds.add(String(item._id));
    if (item.uuid) sustainedIds.add(String(item.uuid));
    const nm = String(item.name || "").trim().toLowerCase();
    if (nm) sustainedNames.add(nm);
  }
  if (sustainedIds.size === 0 && sustainedNames.size === 0) return false;

  const sameCaster = !pe.casterActorUuid || !actor.uuid || String(pe.casterActorUuid) === String(actor.uuid);
  if (pe.powerId && sustainedIds.has(String(pe.powerId)) && sameCaster) return true;
  if (effect.origin && sustainedIds.has(String(effect.origin))) return true;
  if (sameCaster) {
    const pName = String(pe.powerName || effect.name || "").trim().toLowerCase();
    if (pName && sustainedNames.has(pName)) return true;
  }
  return false;
}

export const NS = "warhammer-dbc";
export const MODULE_ID = NS;
export const SYSTEM_ID = NS;
export const LEGACY_MODULE_ID = "warhammer-dbc-automation";

/** Ограничить число диапазоном [min, max]. */
export function clamp(value, min, max) {
  const n = Number(value);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

/** Форматировать число со знаком (+10 / −10 / ±0). */
export function formatSigned(n) {
  const v = Number(n) || 0;
  if (v > 0) return `+${v}`;
  if (v < 0) return `−${Math.abs(v)}`;
  return "±0";
}

/** Проверка: является ли текущий пользователь единственным активным ГМом. */
export function isActiveGM() {
  const g = globalThis.game;
  if (!g?.user?.isGM) return false;
  if (g.users?.activeGM) return g.users.activeGM.id === g.user.id;
  return true;
}

/** Безопасное чтение настройки системы с фоллбэком. */
export function getSetting(key, fallback) {
  try {
    const g = globalThis.game;
    if (g?.settings?.settings?.has?.(`${NS}.${key}`)) {
      return g.settings.get(NS, key);
    }
    if (typeof g?.settings?.get === "function") {
      return g.settings.get(NS, key);
    }
  } catch {
    // Настройка ещё не зарегистрирована или вне Foundry
  }
  return fallback;
}

function isFlagScopeActiveInFoundry(scope) {
  if (scope !== LEGACY_MODULE_ID) return true;
  const mods = globalThis.game?.modules;
  if (!mods || typeof mods.get !== "function") return true;
  return Boolean(mods.get(scope)?.active);
}

function readScopedFlag(doc, scope, key) {
  if (!doc) return undefined;
  const parts = String(key || "").split(".");
  let cur = doc.flags?.[scope];
  for (const p of parts) {
    if (cur == null || typeof cur !== "object") { cur = undefined; break; }
    cur = cur[p];
  }
  if (cur !== undefined) return cur;
  if (isFlagScopeActiveInFoundry(scope) && typeof doc.getFlag === "function") {
    try {
      return doc.getFlag(scope, key);
    } catch {
      return undefined;
    }
  }
  return undefined;
}

async function writeScopedFlag(doc, scope, key, value) {
  const targetScope = (scope === LEGACY_MODULE_ID && !isFlagScopeActiveInFoundry(scope)) ? NS : scope;
  if (typeof doc.setFlag === "function") return doc.setFlag(targetScope, key, value);
  doc.flags ??= {};
  doc.flags[targetScope] ??= {};
  const parts = String(key || "").split(".");
  let cur = doc.flags[targetScope];
  for (let i = 0; i < parts.length - 1; i++) {
    cur[parts[i]] ??= {};
    cur = cur[parts[i]];
  }
  cur[parts[parts.length - 1]] = value;
  return doc;
}

async function deleteScopedFlag(doc, scope, key) {
  if (isFlagScopeActiveInFoundry(scope) && typeof doc.unsetFlag === "function") {
    try {
      return await doc.unsetFlag(scope, key);
    } catch {
      /* fallback below when Foundry rejects inactive legacy scope */
    }
  }
  if (scope === LEGACY_MODULE_ID && typeof doc.update === "function") {
    const parts = String(key || "").split(".");
    const leaf = parts.pop();
    const delPath = parts.length
      ? `flags.${scope}.${parts.join(".")}.-=${leaf}`
      : `flags.${scope}.-=${leaf}`;
    try { return await doc.update({ [delPath]: null }); } catch { return doc; }
  }
  const parts = String(key || "").split(".");
  let cur = doc.flags?.[scope];
  for (let i = 0; i < parts.length - 1; i++) {
    if (!cur || typeof cur !== "object") return doc;
    cur = cur[parts[i]];
  }
  if (cur && typeof cur === "object") delete cur[parts[parts.length - 1]];
  return doc;
}

/**
 * Безопасное чтение флага документа (работает и с Foundry Document, и с plain-объектом в тестах).
 * Сначала читает пространство `warhammer-dbc`, при `undefined` — legacy `warhammer-dbc-automation`.
 * Поддерживает как `getFlag(doc, key, fallback)`, так и legacy `getFlag(doc, scope, key, fallback)`.
 */
export function getFlag(doc, key, fallback, legacyFallback) {
  if (!doc) {
    return (key === NS || key === LEGACY_MODULE_ID) && typeof fallback === "string"
      ? legacyFallback
      : fallback;
  }
  if ((key === NS || key === LEGACY_MODULE_ID) && typeof fallback === "string") {
    const scope = key;
    const actualKey = fallback;
    const actualFallback = legacyFallback;
    if (scope === LEGACY_MODULE_ID) {
      const v = readScopedFlag(doc, LEGACY_MODULE_ID, actualKey);
      return v !== undefined ? v : actualFallback;
    }
    const primary = readScopedFlag(doc, NS, actualKey);
    if (primary !== undefined) return primary;
    const legacy = readScopedFlag(doc, LEGACY_MODULE_ID, actualKey);
    return legacy !== undefined ? legacy : actualFallback;
  }

  const primary = readScopedFlag(doc, NS, key);
  if (primary !== undefined) return primary;
  const legacy = readScopedFlag(doc, LEGACY_MODULE_ID, key);
  return legacy !== undefined ? legacy : fallback;
}

/** Алиас `getFlag` для совместимости. */
export const getAutoFlag = getFlag;

/**
 * Безопасная запись флага в пространство `warhammer-dbc`
 * (в Foundry через setFlag, в тестах мутирует flags).
 */
export async function setFlag(doc, key, value, maybeValue) {
  if (!doc) return undefined;
  if ((key === NS || key === LEGACY_MODULE_ID) && typeof value === "string" && arguments.length >= 4) {
    return writeScopedFlag(doc, key, value, maybeValue);
  }
  return writeScopedFlag(doc, NS, key, value);
}

/**
 * Безопасное удаление флага: очищает как `warhammer-dbc`, так и legacy `warhammer-dbc-automation`, если присутствует.
 */
export async function unsetFlag(doc, key, maybeKey) {
  if (!doc) return undefined;
  const actualKey = (key === NS || key === LEGACY_MODULE_ID) && typeof maybeKey === "string"
    ? maybeKey
    : key;

  let res = doc;
  if (readScopedFlag(doc, NS, actualKey) !== undefined) {
    res = await deleteScopedFlag(doc, NS, actualKey);
  }
  if (readScopedFlag(doc, LEGACY_MODULE_ID, actualKey) !== undefined) {
    res = await deleteScopedFlag(doc, LEGACY_MODULE_ID, actualKey);
  }
  return res;
}

/** Получить массив предметов актора (работает и с Collection, и с Array). */
export function actorItems(actor) {
  if (!actor?.items) return [];
  if (Array.isArray(actor.items)) return actor.items;
  if (Array.isArray(actor.items.contents)) return actor.items.contents;
  return [...actor.items];
}

/**
 * Нормализовать имя таланта/черты (английская часть до " / ", без скобок специализации/рейтинга).
 * Пример: "Regeneration (3) / Регенерация (3)" → "regeneration"
 */
export function canonicalAbilityName(name) {
  let en = String(name ?? "").split(" / ")[0].trim();
  en = en.replace(/\s*\([^)]*\)\s*$/, "").trim();
  return en.toLowerCase();
}

/** Преобразовать имя в kebab-slug: "Two-Weapon Wielder" → "two-weapon-wielder". */
export function toSlug(name) {
  return canonicalAbilityName(name)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Проверить, есть ли у актора предмет (талант/черта/имплант) по slug ИЛИ RegExp/подстроке.
 * @param {object} actor
 * @param {object} opts { slug?: string, pattern?: RegExp, types?: string[] | null }
 */
export function hasItemBySlugOrPattern(actor, { slug = "", pattern = null, types = null } = {}) {
  return findItemsBySlugOrPattern(actor, { slug, pattern, types }).length > 0;
}

/** Вернуть все предметы актора, подходящие под slug или pattern. */
export function findItemsBySlugOrPattern(actor, { slug = "", pattern = null, types = null } = {}) {
  const normSlug = String(slug || "").trim().toLowerCase();
  const out = [];
  for (const item of actorItems(actor)) {
    if (types && !types.includes(item.type)) continue;
    const itemSlug = String(item.system?.slug || "").trim().toLowerCase();
    if (normSlug && itemSlug && (itemSlug === normSlug || itemSlug.endsWith(`:${normSlug}`))) {
      out.push(item);
      continue;
    }
    if (normSlug && toSlug(item.name) === normSlug) {
      out.push(item);
      continue;
    }
    if (pattern && pattern.test(String(item.name || ""))) {
      out.push(item);
    }
  }
  return out;
}

/**
 * Извлечь числовой рейтинг черты/таланта (напр. Regeneration (3), Brutal Charge (4), Flyer (6)).
 * Смотрит system.rating, иначе парсит "(+N)" / "(N)" из имени.
 */
export function extractTraitRating(item, fallback = 0) {
  if (!item) return fallback;
  const sysR = Number(item.system?.rating);
  if (Number.isFinite(sysR) && sysR !== 0) return sysR;
  const m = String(item.name || "").match(/\(\s*([+-]?\d+)\s*\)/);
  if (m) return Number(m[1]) || fallback;
  return fallback;
}

/**
 * Проверить наличие элитного архетипа с учётом мульти-элиток (eliteArchetypes[]) и legacy-строки.
 */
export function actorHasElite(actor, matcher) {
  const sys = actor?.system || {};
  const names = [];
  if (Array.isArray(sys.eliteArchetypes)) {
    for (const e of sys.eliteArchetypes) {
      const n = typeof e === "string" ? e.trim() : String(e?.name || "").trim();
      if (n) names.push(n);
    }
  }
  const legacy = String(sys.eliteArchetype || "").trim();
  if (legacy) {
    for (const part of legacy.split(",")) {
      const n = part.trim();
      if (n && !names.includes(n)) names.push(n);
    }
  }
  if (!names.length || matcher == null) return false;
  if (matcher instanceof RegExp) return names.some(n => matcher.test(n));
  const needle = String(matcher).trim().toLowerCase();
  return names.some(n => n.toLowerCase().includes(needle));
}

/**
 * Склонение слова "успех/провал" или "раунд".
 */
export function pluralRu(n, one, few, many) {
  const abs = Math.abs(Math.trunc(Number(n) || 0)) % 100;
  const last = abs % 10;
  if (abs >= 11 && abs <= 19) return many;
  if (last === 1) return one;
  if (last >= 2 && last <= 4) return few;
  return many;
}

/**
 * Безопасный бросок формулы кубов (в Foundry через Roll, в Node-тестах через детерминируемый rng).
 * @param {string} formula Например "1d100", "1d5", "1d10"
 * @param {object} [opts] { rollFn?: (sides) => number }
 * @returns {Promise<{ total: number, roll: object | null }>}
 */
export async function evaluateDice(formula, opts = {}) {
  const f = String(formula || "0").trim();
  if (!opts.rollFn && typeof globalThis.Roll === "function") {
    const r = await new globalThis.Roll(f).evaluate();
    return { total: Number(r.total) || 0, roll: r };
  }
  // Лёгкий парсер простых выражений NdM+K для unit-тестов без Foundry
  const rollDie = opts.rollFn || (sides => Math.floor(Math.random() * sides) + 1);
  let total = 0;
  const cleaned = f.replace(/\s+/g, "");
  const tokens = cleaned.match(/[+-]?[^+-]+/g) || [];
  for (const tok of tokens) {
    const sign = tok.startsWith("-") ? -1 : 1;
    const body = tok.replace(/^[+-]/, "");
    const dm = body.match(/^(\d*)d(\d+)$/i);
    if (dm) {
      const count = Number(dm[1] || 1);
      const sides = Math.max(1, Number(dm[2]) || 1);
      let sum = 0;
      for (let i = 0; i < count; i++) sum += Number(rollDie(sides)) || 1;
      total += sign * sum;
    } else {
      total += sign * (Number(body) || 0);
    }
  }
  return { total, roll: null };
}

/**
 * Сформировать стандартную HTML-карточку чата в стиле Warhammer DBC.
 */
export function buildChatCard({ title, subtitle = "", lines = [], footer = "", cls = "" }) {
  const safeLines = (lines || []).filter(Boolean).map(l => `<div class="roll-threshold">${l}</div>`).join("");
  return `<div class="wh-roll-result wda-card ${esc(cls)}">
    <div class="roll-header">${esc(title)}</div>
    ${subtitle ? `<div class="roll-damage-meta">${subtitle}</div>` : ""}
    ${safeLines}
    ${footer ? `<div class="roll-threshold wda-card-footer">${footer}</div>` : ""}
  </div>`;
}

const LEGACY_TO_V14_MODE = Object.freeze({
  publicroll: "public",
  gmroll: "gm",
  blindroll: "blind",
  selfroll: "self"
});

const V14_TO_LEGACY_MODE = Object.freeze({
  public: "publicroll",
  gm: "gmroll",
  blind: "blindroll",
  self: "selfroll",
  ic: "publicroll"
});

/**
 * Отправить карточку в чат Foundry (учитывает текущий режим видимости messageMode / rollMode).
 */
export async function postChatCard({ actor = null, alias = "Warhammer DBC", title, subtitle = "", lines = [], footer = "", cls = "", rolls = [], flags = {} }) {
  if (typeof globalThis.ChatMessage?.create !== "function") return null;
  const settings = globalThis.game?.settings;
  const hasV14Setting = Boolean(settings?.settings?.has?.("core.messageMode"));
  const mode = hasV14Setting
    ? (settings.get("core", "messageMode") ?? "public")
    : (settings?.get?.("core", "rollMode") ?? "publicroll");
  const speaker = actor ? globalThis.ChatMessage.getSpeaker({ actor }) : { alias };
  const data = {
    speaker,
    content: buildChatCard({ title, subtitle, lines, footer, cls }),
    rolls: rolls.filter(Boolean),
    flags
  };
  if (typeof globalThis.ChatMessage.applyMode === "function") {
    const map = globalThis.foundry?.dice?.Roll?._mapLegacyRollMode;
    const v14Mode = map ? map(mode) : (LEGACY_TO_V14_MODE[mode] ?? mode ?? "public");
    globalThis.ChatMessage.applyMode(data, v14Mode);
  } else if (typeof globalThis.ChatMessage.applyRollMode === "function") {
    const legacyMode = V14_TO_LEGACY_MODE[mode] ?? mode ?? "publicroll";
    globalThis.ChatMessage.applyRollMode(data, legacyMode);
  }
  return globalThis.ChatMessage.create(data);
}

/** Проверка наличия таланта/трейта на актёре по RegExp (без подтягивания cold-trade-catalog). */
export function hasActorTalentMatching(actor, matcher) {
  if (!actor || !matcher) return false;
  for (const it of actorItems(actor)) {
    if (it.type !== "talent" && it.type !== "trait") continue;
    if (matcher.test(String(it.name || ""))) return true;
  }
  return false;
}
