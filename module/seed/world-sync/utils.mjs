// module/seed/world-sync/utils.mjs
// Чистые утилиты нормализации имён, глубокого сравнения и разбора строк (без Foundry globals).

import { CHARACTERISTICS } from "../../constants/characteristics.mjs";
import { NS, CHAR_MAP } from "./config.mjs";

export function normSyncName(s) {
  return String(s ?? "")
    .replace(/[’‘`]/g, "'")
    .replace(/[–—−]/g, "-")
    .replace(/ё/gi, "е")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export function enHalf(name) {
  const raw = String(name ?? "").trim();
  const slash = raw.indexOf("/");
  const part = slash >= 0 ? raw.slice(0, slash) : raw;
  return normSyncName(part);
}

export function ruHalf(name) {
  const raw = String(name ?? "").trim();
  const slash = raw.indexOf("/");
  if (slash < 0) return "";
  return normSyncName(raw.slice(slash + 1));
}

export function halfTokens(s) {
  return normSyncName(s)
    .split(/[^a-zа-я0-9]+/i)
    .filter(w => w.length >= 3)
    .map(w => w.slice(0, 4));
}

export function halvesCompatible(a, b) {
  const na = normSyncName(a);
  const nb = normSyncName(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  const ta = halfTokens(na);
  const tb = halfTokens(nb);
  if (!ta.length || !tb.length) return na === nb;
  const setB = new Set(tb);
  const overlap = ta.filter(t => setB.has(t)).length;
  if (overlap === 0) return false;
  return overlap / Math.max(ta.length, tb.length) >= 0.4;
}

/** Рекурсивное глубокое сравнение, независимое от порядка ключей объектов. */
export function deepEqual(a, b) {
  if (a === b) return true;
  if (Number.isNaN(a) && Number.isNaN(b)) return true;
  if ((a === undefined || a === null) && (b === undefined || b === null)) return true;
  if (a === null || b === null || typeof a !== "object" || typeof b !== "object") return false;
  if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (!deepEqual(a[i], b[i])) return false;
    }
    return true;
  }
  const keysA = Object.keys(a).filter(k => a[k] !== undefined);
  const keysB = Object.keys(b).filter(k => b[k] !== undefined);
  if (keysA.length !== keysB.length) return false;
  for (const k of keysA) {
    if (!Object.prototype.hasOwnProperty.call(b, k) || b[k] === undefined) return false;
    if (!deepEqual(a[k], b[k])) return false;
  }
  return true;
}

export function cloneVal(v) {
  if (v === null || typeof v !== "object") return v;
  return JSON.parse(JSON.stringify(v));
}

export function getFlagSafe(doc, key) {
  if (!doc) return undefined;
  if (typeof doc.getFlag === "function") return doc.getFlag(NS, key);
  return doc.flags?.[NS]?.[key];
}

export function splitTopLevel(str) {
  const out = [];
  let depth = 0, cur = "";
  for (const ch of String(str || "")) {
    if (ch === "(") depth++;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    if (ch === "," && depth === 0) { out.push(cur.trim()); cur = ""; }
    else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

/** Разбор строки charBonus элитки (совпадает с eliteCharParts в elite-become.mjs). */
export function parseEliteCharParts(charBonus) {
  const parts = [];
  const norm = String(charBonus || "").replace(/\s*,?\s*а\s+также\s+/gi, ", ");
  for (const raw of norm.split(",")) {
    const m = raw.trim().match(/^([+−–-])\s?(\d+(?:d\d+)?)\s*(?:к\s+)?(.+)$/);
    if (!m) continue;
    const sign = m[1] === "+" ? 1 : -1;
    const amount = m[2];
    const what = m[3].split(/\.\s/)[0].trim();
    if (/^Cor$/i.test(what)) parts.push({ kind: "cor", sign, amount });
    else if (/^(Ins|Insanity|Безумие|Безумия)$/i.test(what)) parts.push({ kind: "ins", sign, amount });
    else if (/^Ран/i.test(what)) parts.push({ kind: "wounds", sign, amount: Number(amount) || 0 });
    else if (/характеристик/i.test(what)) {
      parts.push({ kind: "char", sign, amount: Number(amount) || 0, stats: Object.keys(CHARACTERISTICS).filter(k => k !== "inf") });
    } else {
      const stats = what.split(/\s+или\s+|\s*\/\s*/).map(w => CHAR_MAP[w.trim()]).filter(Boolean);
      if (stats.length) parts.push({ kind: "char", sign, amount: Number(amount) || 0, stats });
    }
  }
  return parts;
}

export function addToBucket(map, key, val) {
  if (!key) return;
  let arr = map.get(key);
  if (!arr) { arr = []; map.set(key, arr); }
  arr.push(val);
}
