// module/automation/rules/elite/gear-parser.mjs
// Чистый парсер строк стартового снаряжения элитных архетипов и резолвер по компендиумам (100% Node-совместимый).

export const ALL_GEAR_CATEGORIES = [
  "weapons",
  "armor",
  "shields",
  "gear",
  "tools",
  "implants",
  "ammunition",
  "chemistry",
  "armour-systems",
  "armor-mods",
  "weapon-mods"
];

const NON_ALIAS_NOTES = /^(?:(?:poor|common|good|best)\.?\s*q(?:uality)?|компаньон[ыа]?|companion[s]?|шт\.?|x\d+|×\d+|\+\w+)$/i;
const QUALITY_TAG_RE = /\(\s*(?:[^()]*?,\s*)?(poor|common|good|best)\.?\s*q(?:uality)?\s*\)/i;

function extractPureQualityParen(p) {
  const m = String(p || "").trim().match(/^(poor|common|good|best)\.?\s*q(?:uality)?$/i);
  if (m) return m[1].toLowerCase();
  if (/^плох[а-яё]*\s+качеств[а-яё]*$/i.test(p)) return "poor";
  if (/^хорош[а-яё]*\s+качеств[а-яё]*$/i.test(p)) return "good";
  if (/^лучш[а-яё]*\s+качеств[а-яё]*$/i.test(p)) return "best";
  return null;
}

/** Извлечь качество предмета (`poor` | `common` | `good` | `best` | `null`) из строки снаряжения. */
export function extractGearQuality(text) {
  const s = String(text || "");
  const m = s.match(QUALITY_TAG_RE);
  if (m) return m[1].toLowerCase();
  if (/плох[а-яё]*\s+качеств/i.test(s)) return "poor";
  if (/хорош[а-яё]*\s+качеств/i.test(s)) return "good";
  if (/лучш[а-яё]*\s+качеств/i.test(s)) return "best";
  return null;
}

function stripInlineQualityTags(str) {
  return String(str || "")
    .replace(/\s*\(\s*(?:poor|common|good|best)\.?\s*q(?:uality)?\s*\)\s*/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Разбить строку по запятым/точкам с запятой верхнего уровня (уважая вложенные скобки). */
function splitTopLevelGear(str) {
  const parts = [];
  let buf = "";
  let depth = 0;
  for (const ch of String(str || "")) {
    if (ch === "(" || ch === "[" || ch === "«") {
      depth += 1;
      buf += ch;
    } else if (ch === ")" || ch === "]" || ch === "»") {
      depth = Math.max(0, depth - 1);
      buf += ch;
    } else if ((ch === "," || ch === ";") && depth === 0) {
      if (buf.trim()) parts.push(buf.trim());
      buf = "";
    } else {
      buf += ch;
    }
  }
  if (buf.trim()) parts.push(buf.trim());
  return parts;
}

/**
 * Разобрать строку стартового снаряжения на структурированные токены:
 * `"Дробовик Арбитрес (Боевой Дробовик), Карапаксная Броня, 2 Кибермастифа (компаньоны)"`
 * → `[{ raw, name, alias, qty, quality? }, ...]`.
 *
 * Поддерживает несколько хвостовых скобок (`"Item (Good.Q) (Alias)"` → `quality: "good"`, `alias: "Alias"`)
 * и требует явную границу множителя/пробела для ведущего количества (`"40mm Grenade"` не рвётся на `qty: 40`).
 *
 * @param {string} gearString
 * @returns {Array<{ raw: string, name: string, alias: string, qty: number, quality?: string }>}
 */
export function parseGearTokens(gearString) {
  if (typeof gearString !== "string" || !gearString.trim()) return [];
  const rawTokens = splitTopLevelGear(gearString);
  const out = [];

  for (const raw0 of rawTokens) {
    const raw = raw0.replace(/[.]+$/, "").trim();
    if (!raw) continue;

    let work = raw;
    let qty = 1;
    let alias = "";
    let quality = null;

    // 1) Выделяем все скобки в хвосте (поддерживаем "(Боевой Дробовик)", "(x3)", "(Good.Q) (Alias)")
    const parens = [];
    while (true) {
      const pm = work.match(/\s*\(([^()]*)\)\s*$/);
      if (!pm) break;
      parens.unshift(pm[1].trim());
      work = work.slice(0, pm.index).trim();
    }

    for (const p of parens) {
      const qm = p.match(/^[xх×]\s*(\d+)$/i) || p.match(/^(\d+)\s*(?:шт\.?|x|×)$/i);
      if (qm) {
        qty = Math.max(1, Number(qm[1]) || 1);
        continue;
      }
      const pureQual = extractPureQualityParen(p);
      if (pureQual) {
        quality = pureQual;
        continue;
      }
      if (!alias) alias = p;
    }

    // 2) Хвостовой множитель: "Фраг-граната ×3" / "Frag Grenade x2"
    const tailQty = work.match(/\s*[×xх]\s*(\d+)$/i);
    if (tailQty) {
      qty = Math.max(1, Number(tailQty[1]) || 1);
      work = work.slice(0, tailQty.index).trim();
    }

    // 3) Ведущее количество с границей множителя или пробела: "2 Кибермастифа", "3x Frag Grenade" (но НЕ "40mm Grenade")
    const leadQty = work.match(/^(\d+)\s*(?:[×xх]\s*|\s+)(.+)$/i);
    if (leadQty) {
      const parsedQty = Number(leadQty[1]);
      if (Number.isFinite(parsedQty) && parsedQty >= 1 && leadQty[2].trim()) {
        qty = Math.floor(parsedQty);
        work = leadQty[2].trim();
      }
    }

    const name = work.trim();
    if (!name) continue;
    const tok = { raw, name, alias, qty };
    if (quality) tok.quality = quality;
    out.push(tok);
  }

  return out;
}

/** Нормализовать название предмета для сравнения (нижний регистр, ё→е, без знаков препинания). */
export function normalizeGearName(str) {
  return String(str ?? "")
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[-–—/«»"'.,()[\]:;]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Мягкое отбрасывание частых окончаний русского множественного/родительного падежа для длинных слов. */
function russianSoftStem(normalized) {
  return normalized
    .split(" ")
    .map(w => {
      if (w.length < 6 || !/[а-я]/.test(w)) return w;
      return w.replace(/(?:ов|ев|ей|ам|ям|ах|ях|ами|ями|ой|ий|ый|ая|ое|ые|ие|[аяыиуео])$/, "");
    })
    .join(" ")
    .trim();
}

function docNameCandidates(doc) {
  const rawName = String(doc?.name || "").trim();
  if (!rawName) return [];
  const candidates = new Set([rawName]);

  // Формат "EN / RU" — добавляем обе части отдельно
  if (rawName.includes(" / ")) {
    for (const part of rawName.split(" / ")) {
      const p = part.trim();
      if (p) candidates.add(p);
    }
  }
  // Варианты без хвостовых скобок
  for (const c of [...candidates]) {
    const stripped = c.replace(/\s*\([^)]*\)\s*$/, "").trim();
    if (stripped) candidates.add(stripped);
  }
  if (Array.isArray(doc?.system?.aliases)) {
    for (const a of doc.system.aliases) {
      const s = String(a || "").trim();
      if (s) candidates.add(s);
    }
  }
  return [...candidates];
}

function iterableDocs(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value;
  if (Array.isArray(value.contents)) return value.contents;
  if (typeof value[Symbol.iterator] === "function") return [...value];
  return [];
}

const MATCH_PRIORITY = Object.freeze({
  exact: 4,
  normalized: 3,
  alias: 2,
  substring: 1
});

function evaluateCandidateMatch(queries, aliasQueries, docCandidates) {
  let best = null;
  const pick = (matchType, score) => {
    if (!best || score > best.score) best = { matchType, score };
  };

  for (const dc of docCandidates) {
    const dcLower = dc.toLowerCase();
    const dcNorm = normalizeGearName(dc);
    const dcStem = russianSoftStem(dcNorm);
    if (!dcNorm) continue;

    // 1 & 2) Primary queries: exact / normalized
    for (const q of queries) {
      const qLower = q.toLowerCase();
      const qNorm = normalizeGearName(q);
      if (!qNorm) continue;
      if (dcLower === qLower) {
        pick("exact", 400);
        continue;
      }
      if (dcNorm === qNorm) {
        pick("normalized", 300);
        continue;
      }
      const qStem = russianSoftStem(qNorm);
      if (qStem.length >= 5 && dcStem === qStem) {
        pick("normalized", 290);
      }
    }

    // 3) Alias queries: exact / normalized via alias
    for (const aq of aliasQueries) {
      const aqLower = aq.toLowerCase();
      const aqNorm = normalizeGearName(aq);
      if (!aqNorm) continue;
      if (dcLower === aqLower || dcNorm === aqNorm) {
        pick("alias", 250);
        continue;
      }
      const aqStem = russianSoftStem(aqNorm);
      if (aqStem.length >= 5 && dcStem === aqStem) {
        pick("alias", 240);
      }
    }

    // 4) Substring & Russian inflection stem match (с защитой от ложных совпадений по коротким словам)
    const allSubQueries = [...queries, ...aliasQueries];
    for (const sq of allSubQueries) {
      const sqNorm = normalizeGearName(sq);
      const sqStem = russianSoftStem(sqNorm);
      if (sqNorm.length < 4 || dcNorm.length < 4) continue;

      const pairChecks = [
        [sqNorm, dcNorm],
        [sqStem, dcStem]
      ];
      for (const [a, b] of pairChecks) {
        if (a.length < 4 || b.length < 4) continue;
        const shorter = a.length <= b.length ? a : b;
        const longer = a.length <= b.length ? b : a;
        if (!longer.includes(shorter)) continue;
        const ratio = shorter.length / longer.length;
        // Требуем достаточную долю совпадения длины, чтобы короткое общее слово не давало ложных матчей
        if (ratio >= 0.45) {
          pick("substring", 100 + Math.round(ratio * 90));
        }
      }
    }
  }

  return best;
}

/**
 * Сопоставить токены строки снаряжения с документами компендиумов
 * (`weapons`, `armor`, `gear`, `tools`, `implants` либо полные ключи пакетов).
 *
 * @param {string} gearString
 * @param {Record<string, Iterable<object>>} packDocsMap
 * @returns {{ matched: Array<{ token: object, doc: object, packKey: string, matchType: string, qty: number, quality?: string }>, unmatched: Array<{ raw: string, name: string, alias: string, qty: number }> }}
 */
export function resolveGearFromPacks(gearString, packDocsMap) {
  const tokens = parseGearTokens(gearString);
  const matched = [];
  const unmatched = [];

  if (!tokens.length) return { matched, unmatched };
  if (!packDocsMap || typeof packDocsMap !== "object") {
    return { matched, unmatched: tokens };
  }

  // Индексируем документы всех переданных паков в стабильном порядке приоритета категорий
  const preferredOrder = ALL_GEAR_CATEGORIES;
  const allKeys = Object.keys(packDocsMap);
  const orderedKeys = [
    ...preferredOrder.filter(k => allKeys.includes(k)),
    ...allKeys.filter(k => !preferredOrder.includes(k))
  ];

  const indexedDocs = [];
  for (const packKey of orderedKeys) {
    for (const doc of iterableDocs(packDocsMap[packKey])) {
      if (!doc?.name) continue;
      indexedDocs.push({
        packKey,
        doc,
        candidates: docNameCandidates(doc)
      });
    }
  }

  if (!indexedDocs.length) return { matched, unmatched: tokens };

  for (const token of tokens) {
    // Поддержка альтернатив вида "Vox-Legi Shotgun (Good.Q) или Arcus Shock Maul"
    const alternatives = token.name.split(/\s+(?:или|or)\s+/i).map(s => s.trim()).filter(Boolean);
    const branches = alternatives.length ? alternatives : [token.name];
    const hasAlternatives = branches.length > 1;

    const aliasQueries = [];
    if (token.alias) {
      const aliasParts = [token.alias, ...token.alias.split(/[,/]/)]
        .map(p => p.trim())
        .filter(p => p && !NON_ALIAS_NOTES.test(p));
      for (const p of new Set(aliasParts)) {
        aliasQueries.push(p);
      }
    }

    let winner = null;
    for (let bIdx = 0; bIdx < branches.length; bIdx++) {
      const altRaw = branches[bIdx];
      // Качество извлекаем строго из ветки-победителя (без протечки из другой ветки через `token.raw`)!
      let altQuality = extractGearQuality(altRaw);
      if (!altQuality) {
        if (!hasAlternatives) {
          altQuality = token.quality || extractGearQuality(token.raw);
        } else if (bIdx === branches.length - 1 && token.quality) {
          // Хвостовая скобка качества у последней альтернативы ("A или B (Best.Q)")
          altQuality = token.quality;
        }
      }

      const cleanAlt = stripInlineQualityTags(altRaw);
      const primaryQueries = [cleanAlt];
      if (cleanAlt !== altRaw) primaryQueries.push(altRaw);
      if (cleanAlt.includes(" / ")) {
        for (const p of cleanAlt.split(" / ")) {
          if (p.trim()) primaryQueries.push(p.trim());
        }
      }
      // Описательный хвост вроде "Arbites Carapace со спиленной аквилой"
      const flavorSplit = cleanAlt.match(/^(.+?)\s+со?\s+[а-яё]/i);
      if (flavorSplit && flavorSplit[1].trim().length >= 4) {
        primaryQueries.push(flavorSplit[1].trim());
      }

      for (const entry of indexedDocs) {
        const m = evaluateCandidateMatch(primaryQueries, aliasQueries, entry.candidates);
        if (!m) continue;
        if (!winner || m.score > winner.score ||
          (m.score === winner.score && MATCH_PRIORITY[m.matchType] > MATCH_PRIORITY[winner.matchType])) {
          winner = {
            packKey: entry.packKey,
            doc: entry.doc,
            matchType: m.matchType,
            score: m.score,
            quality: altQuality
          };
        }
      }
    }

    if (winner) {
      const rec = {
        token,
        doc: winner.doc,
        packKey: winner.packKey,
        matchType: winner.matchType,
        qty: token.qty
      };
      if (winner.quality) rec.quality = winner.quality;
      matched.push(rec);
    } else {
      unmatched.push(token);
    }
  }

  return { matched, unmatched };
}
