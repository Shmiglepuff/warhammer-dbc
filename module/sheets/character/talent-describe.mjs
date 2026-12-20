// module/sheets/character/talent-describe.mjs
// Подробный справочный разбор таланта из полной TALENT_LIBRARY (436 КБ).
// Вынесен из shared.mjs, чтобы полная библиотека талантов не грузилась
// на старте мира — используется только в мастере создания и окнах пикеров.

import { TALENT_LIBRARY } from "../../constants/talents-library.mjs";
import { LOYALIST_TALENTS_LIBRARY } from "../../constants/loyalists.mjs";
import { ELITE_TALENTS_LIBRARY } from "../../constants/elite-archetypes.mjs";
import { TALENT_ALIAS, _norm, ruTalentEntry } from "./shared.mjs";

let _talentLookupCache = null;

function _getTalentLookup() {
  if (_talentLookupCache) return _talentLookupCache;
  const byKey = new Map();
  for (const entry of [...TALENT_LIBRARY, ...LOYALIST_TALENTS_LIBRARY, ...ELITE_TALENTS_LIBRARY]) {
    const parts = String(entry?.name || "").split("/").map(x => x.trim()).filter(Boolean);
    for (const part of parts) {
      const k = _norm(part);
      if (k && !byKey.has(k)) byKey.set(k, entry);
      const base = _norm(part.replace(/\s*\([^)]*\)\s*$/, ""));
      if (base && !byKey.has(base)) byKey.set(base, entry);
    }
  }
  _talentLookupCache = byKey;
  return byKey;
}

/**
 * Возвращает подробное описание таланта по книжной строке (для мастера создания и пикеров).
 */
export function describeTalentEntry(raw, extraDocs = []) {
  const clean = String(raw || "").replace(/[.;]+$/g, "").trim();
  if (!clean) return null;
  const base = clean.split("(")[0].split("/")[0].trim();
  const keys = [_norm(clean), _norm(base), TALENT_ALIAS[_norm(base)], TALENT_ALIAS[_norm(clean)]].filter(Boolean);
  let doc = null;
  if (Array.isArray(extraDocs) && extraDocs.length) {
    for (const d of extraDocs) {
      const parts = String(d?.name || "").split("/").map(x => _norm(x));
      if (parts.some(p => keys.includes(p) || keys.includes(_norm(p.replace(/\s*\([^)]*\)\s*$/, ""))))) {
        doc = d;
        break;
      }
    }
  }
  if (!doc) {
    const cache = _getTalentLookup();
    for (const k of keys) {
      if (cache.has(k)) { doc = cache.get(k); break; }
    }
  }
  const sys = doc?.system || {};
  const benefit = String(sys.benefit || sys.description || sys.notes || "").trim();
  return {
    raw: clean,
    ruName: ruTalentEntry(clean),
    fullName: String(doc?.name || "").trim(),
    tier: Number(sys.tier) || 0,
    requirement: String(sys.requirement || "").trim(),
    aptitudes: Array.isArray(sys.aptitudes) ? sys.aptitudes : [],
    benefit
  };
}
