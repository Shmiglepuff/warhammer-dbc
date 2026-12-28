// module/apps/chargen/tooltips.mjs
// ═══════════════════════════════════════════════════════════════════════════
//  Быстрые описания талантов и черт при наведении (data-tooltip) для Мастера
//  создания персонажа. Использует TALENT_LIBRARY (через describeTalentEntry)
//  и TRAIT_LIBRARY (ленивый индекс по EN/RU-названиям).
// ═══════════════════════════════════════════════════════════════════════════

import { TRAIT_LIBRARY } from "../../constants/traits-library.mjs";
import { describeTalentEntry } from "../../sheets/character/talent-describe.mjs";
import { ruTalentEntry, ruTraitEntry } from "../../sheets/character/shared.mjs";
import { esc } from "../../helpers/html.mjs";

const _normKey = (s) => String(s || "")
  .toLowerCase()
  .replace(/\([^)]*\)/g, " ")
  .replace(/\[[^\]]*\]/g, " ")
  .replace(/[«»"'`’]/g, "")
  .replace(/\s+/g, " ")
  .trim();

let _traitIndex = null;
function getTraitIndex() {
  if (_traitIndex) return _traitIndex;
  _traitIndex = new Map();
  for (const item of TRAIT_LIBRARY) {
    const full = String(item?.name || "").trim();
    if (!full) continue;
    const desc = String(item?.system?.description || "").trim();
    const ben = String(item?.system?.benefit || "").trim();
    const rec = {
      name: full,
      ruName: ruTraitEntry(full),
      description: desc || ben,
      benefit: ben || desc,
      source: String(item?.system?.source || "").trim()
    };
    const parts = full.split("/").map(p => p.trim()).filter(Boolean);
    const keys = [full, ...parts];
    for (const k of keys) {
      const nk = _normKey(k);
      if (nk && !_traitIndex.has(nk)) _traitIndex.set(nk, rec);
      // Вариант без хвостового «(X)» / «+N» / числа рейтинга
      const noNum = nk.replace(/\s+[+-]?\d+\s*$/g, "").trim();
      if (noNum && !_traitIndex.has(noNum)) _traitIndex.set(noNum, rec);
    }
  }
  return _traitIndex;
}

/**
 * Разрешает описание черты (трейта): берёт inline benefit/description,
 * а если его нет — подтягивает полное правило из TRAIT_LIBRARY.
 */
export function describeTraitEntry(traitOrName) {
  const isObj = traitOrName && typeof traitOrName === "object";
  const rawName = String(isObj ? (traitOrName.name || "") : (traitOrName || "")).trim();
  const inlineBenefit = isObj ? String(traitOrName.benefit || traitOrName.description || "").trim() : "";
  const rating = isObj && traitOrName.rating != null && traitOrName.rating !== "" ? String(traitOrName.rating).trim() : "";
  const display = rawName
    ? (rawName.includes(" / ")
      ? (rawName.split(" / ").map(p => p.trim()).find(p => /[а-яё]/i.test(p)) || rawName.split(" / ").pop().trim())
      : ruTraitEntry(rawName))
    : "";

  const idx = getTraitIndex();
  const candidates = [];
  if (rawName) {
    candidates.push(rawName);
    for (const part of rawName.split("/")) candidates.push(part.trim());
    // Unnatural Strength (+2) -> Unnatural Strength
    candidates.push(rawName.replace(/\s*\([^)]*\)/g, "").trim());
    candidates.push(rawName.replace(/\s*[+-]?\d+\s*$/g, "").trim());
  }
  let found = null;
  for (const c of candidates) {
    const k = _normKey(c);
    if (k && idx.has(k)) { found = idx.get(k); break; }
  }

  const text = inlineBenefit || found?.description || found?.benefit || "";
  // Если исходное имя на латинице и в библиотеке есть русское название — подставляем его с сохранением рейтинга в скобках
  const parenMatch = rawName.match(/\(([^)]+)\)\s*$/);
  const parenSuffix = parenMatch ? ` (${parenMatch[1]})` : "";
  const foundRuBase = found?.ruName ? found.ruName.replace(/\s*\([^)]*\)\s*$/g, "").trim() : "";
  const useFoundRu = Boolean(foundRuBase && !/[а-яё]/i.test(display));
  const titleBase = useFoundRu
    ? `${foundRuBase}${parenSuffix}`
    : (display || found?.ruName || rawName);
  const label = rating && !titleBase.includes(`(${rating})`) && !new RegExp(`\\b${rating}\\b`).test(titleBase)
    ? `${titleBase} (${rating})`
    : titleBase;

  return {
    rawName,
    label,
    description: text,
    tooltip: text ? `${label}: ${text}` : ""
  };
}

/** Разбивает строку по запятым/точкам с запятой верхнего уровня (не внутри скобок). */
export function splitTopLevelList(raw) {
  const s = String(raw || "");
  if (!s.trim()) return [];
  const out = [];
  let depth = 0;
  let cur = "";
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === "(" || ch === "[") depth++;
    else if (ch === ")" || ch === "]") depth = Math.max(0, depth - 1);
    if ((ch === "," || ch === ";") && depth === 0) {
      if (cur.trim()) out.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

/** Разделяет альтернативы вида «A или B», «A or B», «A / B» на отдельные токены (не разрывая скобки). */
function splitAlternatives(entry) {
  const s = String(entry || "").replace(/[.;]+$/g, "").trim();
  if (!s) return [];
  // Если было двуязычное «EN / RU» или «RU / EN» одного и того же таланта, не делим по «/»
  const byOr = [];
  let od = 0, oStart = 0;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === "(" || ch === "[") od++;
    else if (ch === ")" || ch === "]") od = Math.max(0, od - 1);
    if (od === 0) {
      const m = s.slice(i).match(/^\s+(?:или|or)\s+/i);
      if (m) {
        const piece = s.slice(oStart, i).trim();
        if (piece) byOr.push(piece);
        i += m[0].length - 1;
        oStart = i + 1;
      }
    }
  }
  const oTail = s.slice(oStart).trim();
  if (oTail) byOr.push(oTail);

  const out = [];
  for (const seg of byOr) {
    const slashParts = [];
    let sd = 0, sStart = 0;
    for (let i = 0; i < seg.length; i++) {
      const ch = seg[i];
      if (ch === "(" || ch === "[") sd++;
      else if (ch === ")" || ch === "]") sd = Math.max(0, sd - 1);
      if (sd === 0 && seg.slice(i).match(/^\s+\/\s+/)) {
        const m = seg.slice(i).match(/^\s+\/\s+/);
        slashParts.push(seg.slice(sStart, i).trim());
        i += m[0].length - 1;
        sStart = i + 1;
      }
    }
    slashParts.push(seg.slice(sStart).trim());
    const cleanSlash = slashParts.filter(Boolean);
    const isBilingual = cleanSlash.length === 2 && (
      (!/[а-яё]/i.test(cleanSlash[0]) && /[a-z]/i.test(cleanSlash[0]) && /[а-яё]/i.test(cleanSlash[1])) ||
      (/[а-яё]/i.test(cleanSlash[0]) && !/[а-яё]/i.test(cleanSlash[1]) && /[a-z]/i.test(cleanSlash[1]))
    );
    if (isBilingual || cleanSlash.length <= 1) out.push(seg);
    else out.push(...cleanSlash);
  }
  return out.length ? out : [s];
}

/** Формирует компактную информативную подсказку для таланта (название, уровень, требования, эффект). */
export function talentTooltipText(raw, precomputed = null) {
  const info = precomputed?.benefit ? precomputed : describeTalentEntry(raw);
  if (!info?.benefit) return "";
  const title = info.ruName || ruTalentEntry(raw);
  const meta = [];
  if (info.tier) meta.push(`Ур. ${info.tier}`);
  if (info.requirement && !/^нет$/i.test(String(info.requirement).trim())) {
    meta.push(`Треб.: ${info.requirement}`);
  }
  const head = meta.length ? `${title} (${meta.join(" · ")})` : title;
  return `${head} — ${info.benefit}`;
}

/**
 * Рендерит список/строку талантов как интерактивные чипы с мгновенным описанием при наведении.
 * Поддерживает массивы, строки с запятыми и альтернативы «или / or».
 */
export function renderTalentChipsHtml(rawInput, { joinWith = "" } = {}) {
  const list = Array.isArray(rawInput)
    ? rawInput.flatMap(item => splitTopLevelList(item))
    : splitTopLevelList(rawInput);
  if (!list.length) return "";

  const groupsHtml = list.map(item => {
    const alts = splitAlternatives(item);
    return alts.map(alt => {
      const clean = alt.trim();
      const label = ruTalentEntry(clean);
      const tip = talentTooltipText(clean);
      if (!tip) return `<span class="cg-tal-chip is-plain">${esc(label)}</span>`;
      return `<span class="cg-tal-chip" data-tooltip="${esc(tip)}">${esc(label)}</span>`;
    }).join(`<span class="cg-tal-sep">или</span>`);
  });

  const sep = joinWith ? `<span class="cg-tal-sep">${esc(joinWith.trim())}</span>` : "";
  return `<span class="cg-tal-chips">${groupsHtml.join(sep)}</span>`;
}

/** Рендерит чип черты (трейта) с гарантированным описанием из объекта или TRAIT_LIBRARY. */
export function renderTraitChipHtml(traitOrName) {
  const info = describeTraitEntry(traitOrName);
  if (!info.label) return "";
  const tipAttr = info.tooltip ? ` data-tooltip="${esc(info.tooltip)}"` : "";
  return `<span class="cg-trait${info.tooltip ? "" : " is-plain"}"${tipAttr}>${esc(info.label)}</span>`;
}
