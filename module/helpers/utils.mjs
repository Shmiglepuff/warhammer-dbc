import { WEAPON_PROPERTIES } from "../constants/weapon-properties.mjs";
import { isAeldariBranch } from "../constants/aeldari-branches.mjs";
import { esc } from "./html.mjs";

export function _getAmmoSpent(weapon, rofMode) {
  const sys = weapon.system;
  switch (rofMode) {
    case "single":      return 1;
    case "semi":        return sys.rof_semi  || 1;
    case "full":        return sys.rof_full  || 1;
    case "wideSemi":    return sys.rof_semi  || 1;   // Широкая очередь: расход не меняется
    case "wideFull":    return sys.rof_full  || 1;
    case "suppression": return Math.max(sys.rof_semi || 0, sys.rof_full || 0) || 1;
    default:            return 0;
  }
}

function _fmtAmmoProp(p) {
  if (!p) return "";
  const key = typeof p === "string" ? p : p.key;
  if (!key) return "";
  const def = WEAPON_PROPERTIES[key];
  const label = def?.label || key;
  if (typeof p === "string") return label;
  const r = p.rating;
  const r2 = p.rating2;
  const hasR = r !== undefined && r !== null && (
    (def?.rating && !(def?.ratingDice && (!r || r === 0)))
    || (r !== 0 && r !== "")
  );
  if (!hasR) return label;
  const hasR2 = def?.rating2 && r2 !== undefined && r2 !== null && r2 !== 0 && r2 !== "";
  return `${label} (${r}${hasR2 ? `/${r2}` : ""})`;
}

function _fmtCondFxSummary(c) {
  const fx = [];
  if (c.atk)     fx.push(`${c.atk > 0 ? "+" : ""}${c.atk}`);
  if (c.dmg)     fx.push(`${c.dmg > 0 ? "+" : ""}${c.dmg} урона`);
  if (c.pen)     fx.push(`${c.pen > 0 ? "+" : ""}${c.pen} Проб.`);
  if (c.dmgDice) fx.push(`${c.dmgDice > 0 ? "+" : ""}${c.dmgDice}d10`);
  for (const p of (c.wp || [])) {
    const s = _fmtAmmoProp(p);
    if (s) fx.push(s);
  }
  for (const k of (c.rm || [])) {
    if (k) fx.push(`−${WEAPON_PROPERTIES[k]?.label || k}`);
  }
  return fx.join(", ");
}

export function _buildAmmoModString(sys) {
  if (!sys) return "";
  const parts = [];
  if (sys.attackMod      && sys.attackMod      !== 0)
    parts.push(`Атака ${sys.attackMod >= 0 ? "+" : ""}${sys.attackMod}`);
  if (sys.damageMod      && sys.damageMod      !== 0)
    parts.push(`Урон ${sys.damageMod >= 0 ? "+" : ""}${sys.damageMod}`);
  if (sys.damageDiceMod  && sys.damageDiceMod  !== 0)
    parts.push(`${sys.damageDiceMod > 0 ? "+" : ""}${sys.damageDiceMod}d10`);
  if (sys.dieSizeOverride && sys.dieSizeOverride > 0)
    parts.push(`куб d${sys.dieSizeOverride}`);
  if (sys.noDamage)
    parts.push("без урона");
  if (sys.penetrationMod && sys.penetrationMod !== 0)
    parts.push(`Проб. ${sys.penetrationMod >= 0 ? "+" : ""}${sys.penetrationMod}`);
  if (sys.damageTypeOverride || sys.damageSubtype) {
    if (sys.damageTypeOverride && sys.damageSubtype)
      parts.push(`→${sys.damageTypeOverride}(${sys.damageSubtype})`);
    else if (sys.damageTypeOverride)
      parts.push(`→${sys.damageTypeOverride}`);
    else
      parts.push(`Подвид (${sys.damageSubtype})`);
  }
  if (sys.reliabilityMod && sys.reliabilityMod !== 0)
    parts.push(`Надёжн. ${sys.reliabilityMod >= 0 ? "+" : ""}${sys.reliabilityMod}`);
  if (sys.rangeMod       && sys.rangeMod       !== 0)
    parts.push(`Дальн. ${sys.rangeMod >= 0 ? "+" : ""}${sys.rangeMod}м`);
  if (sys.rangeMultiplier && sys.rangeMultiplier !== 1)
    parts.push(`Дальн. ×${sys.rangeMultiplier}`);
  if (Array.isArray(sys.properties) && sys.properties.length) {
    const propStrs = sys.properties.map(_fmtAmmoProp).filter(Boolean);
    if (propStrs.length) parts.push(propStrs.join(", "));
  }
  if (Array.isArray(sys.removeProps) && sys.removeProps.length) {
    const rmStrs = sys.removeProps.filter(Boolean).map(k => `−${WEAPON_PROPERTIES[k]?.label || k}`);
    if (rmStrs.length) parts.push(rmStrs.join(", "));
  }
  if (Array.isArray(sys.condMods) && sys.condMods.length) {
    const condStrs = sys.condMods
      .filter(Boolean)
      .map(c => {
        const fx = _fmtCondFxSummary(c);
        return fx ? `${c.label}: ${fx}` : (c.label || c.note || "");
      })
      .filter(Boolean);
    if (condStrs.length) parts.push(`Усл.: ${condStrs.join("; ")}`);
  }
  if (sys.special)
    parts.push(sys.special);
  return parts.join(", ");
}

export function _buildAmmoModDetails(sys) {
  if (!sys) return "";
  const lines = [];
  if (sys.attackMod      && sys.attackMod      !== 0)
    lines.push(`📊 Атака: ${sys.attackMod >= 0 ? "+" : ""}${sys.attackMod}`);
  if (sys.damageMod      && sys.damageMod      !== 0)
    lines.push(`💥 Урон: ${sys.damageMod >= 0 ? "+" : ""}${sys.damageMod}`);
  if (sys.damageDiceMod  && sys.damageDiceMod  !== 0)
    lines.push(`🎲 Кубы урона: ${sys.damageDiceMod > 0 ? "+" : ""}${sys.damageDiceMod}d10`);
  if (sys.dieSizeOverride && sys.dieSizeOverride > 0)
    lines.push(`🎲 Гранность куба: d${Number(sys.dieSizeOverride)}`);
  if (sys.noDamage)
    lines.push("🚫 Без урона (только эффекты свойств)");
  if (sys.penetrationMod && sys.penetrationMod !== 0)
    lines.push(`🔩 Пробитие: ${sys.penetrationMod >= 0 ? "+" : ""}${sys.penetrationMod}`);
  if (sys.damageTypeOverride || sys.damageSubtype) {
    if (sys.damageTypeOverride && sys.damageSubtype)
      lines.push(`🔄 Тип урона: → ${esc(sys.damageTypeOverride)} (${esc(sys.damageSubtype)})`);
    else if (sys.damageTypeOverride)
      lines.push(`🔄 Тип урона: → ${esc(sys.damageTypeOverride)}`);
    else
      lines.push(`🔄 Подвид урона: ${esc(sys.damageSubtype)}`);
  }
  if (sys.reliabilityMod && sys.reliabilityMod !== 0)
    lines.push(`🔧 Надёжность: ${sys.reliabilityMod >= 0 ? "+" : ""}${sys.reliabilityMod}`);
  if (sys.rangeMod       && sys.rangeMod       !== 0)
    lines.push(`📏 Дальность: ${sys.rangeMod >= 0 ? "+" : ""}${sys.rangeMod}м`);
  if (sys.rangeMultiplier && sys.rangeMultiplier !== 1)
    lines.push(`📏 Дальность ×${sys.rangeMultiplier}`);
  if (Array.isArray(sys.properties) && sys.properties.length) {
    const propStrs = sys.properties.map(_fmtAmmoProp).filter(Boolean);
    if (propStrs.length) lines.push(`🏷️ Свойства оружия: ${propStrs.map(esc).join(", ")}`);
  }
  if (Array.isArray(sys.removeProps) && sys.removeProps.length) {
    const rmStrs = sys.removeProps.filter(Boolean).map(k => WEAPON_PROPERTIES[k]?.label || k);
    if (rmStrs.length) lines.push(`➖ Убирает свойства: ${rmStrs.map(esc).join(", ")}`);
  }
  if (Array.isArray(sys.condMods) && sys.condMods.length) {
    for (const c of sys.condMods) {
      if (!c) continue;
      const fx = _fmtCondFxSummary(c);
      const noteStr = c.note ? ` (${esc(c.note)})` : "";
      lines.push(`⚡ Условно — ${esc(c.label || "")}${fx ? `: ${esc(fx)}` : ""}${noteStr}`);
    }
  }
  if (sys.special)
    lines.push(`✨ Свойства: ${esc(sys.special)}`);
  if (sys.description)
    lines.push(`<em>${esc(sys.description)}</em>`);
  return lines.join("<br/>");
}

export function _degWord(n) {
  const a = Math.abs(Number(n) || 0) % 100, b = a % 10;
  if (a >= 11 && a <= 14) return "степеней";
  if (b === 1) return "степень";
  if (b >= 2 && b <= 4) return "степени";
  return "степеней";
}

export function _getActorFromIds(actorId, tokenId) {
  if (tokenId) {
    const token = canvas.tokens?.get(tokenId);
    if (token?.actor) return token.actor;
  }
  if (actorId) return game.actors.get(actorId);
  return null;
}

// Канонические сокращения бонусов характеристик (Warhammer FFG).
// Бонус = десятки значения характеристики. Поддерживаются и краткие (A,I,P,W,F),
// и привычные расширенные формы (Ag,Int,Per,WP,Fel) — как алиасы.
const _CHAR_BONUS_KEYS = {
  ws: "ws", bs: "bs", s: "s", t: "t",
  a: "ag",  ag: "ag",
  i: "int", int: "int",
  p: "per", per: "per",
  w: "wp",  wp: "wp",
  f: "fel", fel: "fel",
  inf: "inf",
  cor: "__cor"          // Порча — отдельный бонус, не из characteristics
};

/**
 * Подставляет бонусы характеристик в строку формулы урона/дальности.
 * Канонические токены: WS.b, BS.b, S.b, T.b, A.b (Ловкость), I.b (Интеллект),
 * P.b (Восприятие), W.b (Воля), F.b (Товарищество), Inf.b (Влияние), Cor.b (Порча).
 * Регистр и пробелы не важны: «1d10 + I.b», «1d5+a.b» и т.п. работают.
 * @param {object} chars  actor.system.characteristics
 * @param {number} corB   actor.system.corruptionBonus (для Cor.b)
 */
export function resolveCharFormula(formula, chars, corB = 0) {
  return String(formula ?? "").replace(
    /(?<![A-Za-z])(Int|Inf|Cor|Per|Fel|WS|BS|Ag|WP|S|T|A|I|P|W|F)\.b(?![A-Za-z0-9])/gi,
    (m, tok) => {
      const key = _CHAR_BONUS_KEYS[tok.toLowerCase()];
      if (key === "__cor") return corB;
      return chars?.[key]?.bonus ?? 0;
    }
  );
}

/**
 * Название ресурса «Очки Судьбы» в зависимости от персонажа:
 *   субраса Друкхари → «Очки Боли»; Хаосит → «Очки Бесчестья»; иначе «Очки Судьбы».
 * Возвращает { plural, one, word } (множ., ед., короткое слово).
 */
export function fateTerm(system) {
  if (system?.race === "drukhari")
    return { plural: "Очки Боли", one: "Очко Боли", word: "Боль" };
  if (isAeldariBranch(system?.race))
    return { plural: "Очки Судьбы", one: "Очко Судьбы", word: "Судьба" };
  if (system?.alignment === "heretic")
    return { plural: "Очки Бесчестья", one: "Очко Бесчестья", word: "Бесчестье" };
  return { plural: "Очки Судьбы", one: "Очко Судьбы", word: "Судьба" };
}

export function _calcMaxCarry(idx) {
  const table = [
    0.9,2.25,4.5,9,18,27,36,45,56,68,
    78,90,112,125,337,450,675,900,1350,1800,
    2250,2900,3550,4200,4850,5500,6300,7250,8300,9550,
    11000,13000,15000,17000,20000,23000,26000,30000,35000,40000,
    46000,53000,70000,80000,92000,106000
  ];
  const n = Number(idx);
  const safeIdx = Number.isFinite(n) ? clamp(Math.floor(n), 0, table.length - 1) : 0;
  return table[safeIdx];
}

// ── Общие чистые утилиты (числа и нормализация строк) ───────────────────────

/** Ограничивает число n диапазоном [min, max]. */
export function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

/** Форматирует число со знаком: >0 → "+N", <0 → "-N", 0 → zero (по умолчанию "±0"). */
export function formatSigned(n, { zero = "±0" } = {}) {
  const v = Number(n) || 0;
  if (v > 0) return `+${v}`;
  if (v < 0) return `${v}`;
  return zero;
}

/** Нормализует строку для сравнения: нижний регистр, схлопывание пробелов, trim. */
export function normStr(s) {
  return String(s ?? "").toLowerCase().replace(/\s+/g, " ").trim();
}

/** Нормализует имя из списков (талантов/черт): убирает хвостовую пунктуацию, унифицирует апострофы/тире и схлопывает пробелы. */
export function cleanNorm(s) {
  return String(s ?? "")
    .replace(/[’‘`]/g, "'")
    .replace(/[–—−]/g, "-")
    .trim()
    .replace(/[.;]+$/g, "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

/** Безопасно возвращает массив предметов актора из Foundry Collection или plain Array. */
export function actorItemsArray(actor) {
  const raw = actor?.items;
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  if (Array.isArray(raw.contents)) return raw.contents;
  if (typeof raw.values === "function") return [...raw.values()];
  if (typeof raw[Symbol.iterator] === "function") return [...raw];
  return [];
}

/**
 * Проверка «надет / активен» для gear/tool/cybernetic с защитой от LooseStringField,
 * который в Foundry DataModel приводит boolean `false` к строке `"false"`.
 */
export function isItemWorn(item) {
  const w = item?.system?.worn;
  if (w === false || w === 0) return false;
  if (typeof w === "string") {
    const s = w.trim().toLowerCase();
    if (s === "false" || s === "0" || s === "no" || s === "off") return false;
  }
  return true;
}

/** Безопасный синхронный резолв UUID (не падает на битых строках и компендиумах). */
export function safeFromUuidSync(uuid) {
  if (!uuid || typeof uuid !== "string") return null;
  const fn = globalThis.fromUuidSync;
  if (typeof fn !== "function") return null;
  try {
    return fn(uuid) || null;
  } catch {
    return null;
  }
}

function isFlagRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

// Вложенные словари (эффекты, счётчики за бой) Foundry тоже сливает по ключам.
// Строим отдельный патч, не добавляя служебные поля в состояние вызывающего кода.
function replacementPatch(prev, next) {
  if (!isFlagRecord(prev) || !isFlagRecord(next) || prev === next) return next;
  const patch = { ...next };
  for (const [k, oldValue] of Object.entries(prev)) {
    if (!Object.hasOwn(next, k)) {
      const deletion = globalThis.foundry?.data?.operators?.ForcedDeletion;
      if (deletion?.create) patch[k] = deletion.create();
      else patch[`-=${k}`] = null; // Foundry 13
    } else if (isFlagRecord(oldValue)) patch[k] = replacementPatch(oldValue, next[k]);
  }
  return patch;
}

/** Значение флага для атомарного doc.update вместе с полями system. */
export function flagReplacementValue(doc, scope, key, next) {
  const Document = globalThis.foundry?.abstract?.Document;
  if (!Document || !(doc instanceof Document)) return next;
  const prev = doc.getFlag?.(scope, key) ?? doc.flags?.[scope]?.[key];
  return replacementPatch(prev, next);
}

/**
 * Атомарная замена объекта-флага без ловушки глубокого слияния Foundry `doc.setFlag`:
 * ключи, присутствовавшие в старом флаге и удалённые из `nextObj`, явно сбрасываются через `-=key: null`.
 * При `nextObj == null` или пустом объекте (если `unsetIfEmpty`) вызывает `doc.unsetFlag`.
 */
export async function replaceFlag(doc, scope, key, nextObj, { unsetIfEmpty = false } = {}) {
  if (!doc) return;
  if (nextObj == null || (unsetIfEmpty && typeof nextObj === "object" && !Array.isArray(nextObj) && Object.keys(nextObj).length === 0)) {
    if (typeof doc.unsetFlag === "function") return await doc.unsetFlag(scope, key);
    if (typeof doc.update === "function") return await doc.update({ [`flags.${scope}.-=${key}`]: null });
    if (doc.flags?.[scope] && typeof doc.flags[scope] === "object") delete doc.flags[scope][key];
    return doc;
  }
  const value = flagReplacementValue(doc, scope, key, nextObj);
  if (typeof doc.update === "function" && (value !== nextObj || typeof doc.setFlag !== "function")) {
    return await doc.update({ [`flags.${scope}.${key}`]: value });
  }
  if (typeof doc.setFlag === "function") {
    return await doc.setFlag(scope, key, nextObj);
  }
  doc.flags ??= {};
  doc.flags[scope] ??= {};
  doc.flags[scope][key] = nextObj;
  return doc;
}

/** Обход всех актёров мира и непривязанных токенов на всех сценах без дубликатов. */
export function collectWorldAndTokenActors(g = globalThis.game) {
  const out = [];
  const seen = new Set();
  const add = (a) => {
    if (!a || seen.has(a)) return;
    seen.add(a);
    out.push(a);
  };
  for (const a of (g?.actors || [])) add(a);
  for (const sc of (g?.scenes || [])) {
    for (const t of (sc?.tokens || [])) {
      if (!t?.actorLink && t?.actor) add(t.actor);
    }
  }
  return out;
}

/** Расчёт непоглощаемого урона в Раны (сначала Раны, затем Крит). */
export function unsoakableWoundDamagePatch(system, amount) {
  let value = Number(system?.wounds?.value) || 0;
  let critical = Number(system?.wounds?.critical) || 0;
  const prevValue = value;
  const prevCritical = critical;
  const dmg = Math.max(0, Number(amount) || 0);
  if (value >= dmg) value -= dmg;
  else { critical += (dmg - value); value = 0; }
  const updates = { "system.wounds.value": value, "system.wounds.critical": critical };
  if (dmg > 0) updates["system.wounds.firstAidUsed"] = false;
  return { updates, prevValue, value, prevCritical, critical, dmg };
}

/** Расчёт лечения (сначала Крит, затем Раны до max). */
export function healCriticalThenWoundsPatch(system, amount) {
  const heal = Math.max(0, Number(amount) || 0);
  const w = Number(system?.wounds?.value) || 0;
  const wm = Number(system?.wounds?.max) || w;
  const crit = Math.max(0, Number(system?.wounds?.critical) || 0);
  const critHealed = Math.min(crit, heal);
  const rem = heal - critHealed;
  const nextCrit = crit - critHealed;
  const nw = Math.min(wm, w + rem);
  const updates = {};
  if (nextCrit !== crit) updates["system.wounds.critical"] = nextCrit;
  if (nw !== w) updates["system.wounds.value"] = nw;
  return { updates, prevWounds: w, nextWounds: nw, prevCrit: crit, nextCrit, critHealed, woundsHealed: nw - w };
}

/** Безопасное чтение настройки системы warhammer-dbc с фоллбэком (без зависимости от automation/). */
export function getSystemSetting(key, fallback) {
  try {
    const g = globalThis.game;
    if (g?.settings?.settings?.has?.(`warhammer-dbc.${key}`)) {
      return g.settings.get("warhammer-dbc", key);
    }
    if (typeof g?.settings?.get === "function") {
      return g.settings.get("warhammer-dbc", key);
    }
  } catch {
    // Настройка ещё не зарегистрирована или вне Foundry
  }
  return fallback;
}
// ── Режим видимости сообщений чата ──────────────────────────────────────────
// v14: core.messageMode + ChatMessage.applyMode (public/gm/blind/self).
// v13: core.rollMode + ChatMessage.applyRollMode (publicroll/gmroll/…).
// Старые API в v14 работают с предупреждениями до v16 — используем новые, где есть.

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

/** Текущий режим видимости сообщений пользователя. */
export function chatMode() {
  const settings = game?.settings;
  if (settings?.settings?.has?.("core.messageMode")) {
    return settings.get("core", "messageMode") ?? "public";
  }
  return settings?.get?.("core", "rollMode") ?? "publicroll";
}

/** Применяет режим видимости к данным сообщения (по умолчанию — текущий). */
export function applyChatMode(chatData, mode = chatMode()) {
  if (typeof ChatMessage.applyMode === "function") {
    const map = foundry?.dice?.Roll?._mapLegacyRollMode;
    const v14Mode = map ? map(mode) : (LEGACY_TO_V14_MODE[mode] ?? mode ?? "public");
    return ChatMessage.applyMode(chatData, v14Mode);
  }
  const legacyMode = V14_TO_LEGACY_MODE[mode] ?? mode ?? "publicroll";
  return typeof ChatMessage.applyRollMode === "function"
    ? ChatMessage.applyRollMode(chatData, legacyMode)
    : chatData;
}
