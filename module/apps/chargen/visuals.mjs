// module/apps/chargen/visuals.mjs
// Визуальные хелперы мастера создания: радар характеристик, спарклайны, медальоны, описания снаряжения и молитв.

import { RACES } from "../../constants/races.mjs";
import { CHARACTERISTICS } from "../../constants/characteristics.mjs";
import { chargenIcon, raceIconKey, racePortraitUrl, hasRacePortrait, archetypeIcon } from "../../constants/chargen-iconography.mjs";
import { esc } from "../../helpers/html.mjs";
import { CH, RACE_LOOK, GEAR_QUALITY_LABEL } from "./constants.mjs";

/** «1 Лучшее, 2 Хорошее, 2 Обычное» — качество по слотам свободной выдачи. */
export function qualityMix(list, labels) {
  const n = k => list.filter(q => q === k).length;
  return ["best", "good", "common"].filter(n).map(k => `${n(k)} — ${(labels[k] || k).toLowerCase()}`).join(", ");
}

export function gearTextParagraphs(text) {
  const sentences = String(text || "").trim().match(/[^.!?]+[.!?]+(?:\s+|$)|[^.!?]+$/g) || [];
  const paragraphs = [];
  let current = "";
  for (const sentence of sentences) {
    if (current && current.length + sentence.length > 460) { paragraphs.push(current.trim()); current = ""; }
    current += sentence;
  }
  if (current.trim()) paragraphs.push(current.trim());
  return paragraphs.map(p => `<p>${esc(p)}</p>`).join("");
}

/** Описание остаётся в данных одной строкой, а здесь раскладывается на читаемые блоки. */
export function gearDescriptionHTML(raw) {
  let text = String(raw || "").trim();
  if (!text) return `<p class="cg-gear-no-description">Описание не заполнено.</p>`;
  let category = "", source = "";
  text = text.replace(/^\[([^\]]+)\]\s*/, (_, value) => { category = value; return ""; });
  text = text.replace(/\s*◆\s*([^◆]+?)\.?\s*$/, (_, value) => { source = value.trim(); return ""; });
  const qualityRe = /(?:^|\s)(Poor\.Q|Comm\.Q|Common\.Q|Good\.Q|Best\.Q):\s*/gi;
  const marks = [...text.matchAll(qualityRe)];
  const main = (marks.length ? text.slice(0, marks[0].index) : text).trim();
  const qualities = marks.map((mark, index) => {
    const start = mark.index + mark[0].length;
    const end = index + 1 < marks.length ? marks[index + 1].index : text.length;
    return `<section class="cg-gear-quality"><h6>${esc(GEAR_QUALITY_LABEL[mark[1].toLowerCase()] || mark[1])}</h6>${gearTextParagraphs(text.slice(start, end))}</section>`;
  }).join("");
  return `${category ? `<div class="cg-gear-category">${esc(category)}</div>` : ""}${gearTextParagraphs(main)}${qualities}${source ? `<footer><i class="fa-solid fa-book"></i>${esc(source)}</footer>` : ""}`;
}

/** Короткое правило Молитвы/Чуда для карточки: без строки «Действие… Тип…» и служебных подписей. */
export function faithEffect(text) {
  const t = String(text || "")
    .replace(/Действие:[\s\S]*?Тип:[^\n.]*\.?/, "")
    .replace(/Чудо Веры, не психосила:[^\n]*/g, "").replace(/◆\s*Источник:[^\n]*/g, "")
    .replace(/Полное действие · Common Lore \(Imperial Creed\)\+0 · раз за сцену\.?/, "")
    .replace(/\s+/g, " ").trim();
  return t.length > 150 ? `${t.slice(0, 147)}…` : t;
}

export const capFirst = text => text ? text.charAt(0).toLocaleUpperCase("ru") + text.slice(1) : text;
export const sysPath = p => foundry.utils.getRoute(`systems/warhammer-dbc/assets/${p}`);

/** Индивидуальный живописный символ для каждого архетипа. */
export const archIcon = (key, a) => archetypeIcon(key, a?.name);

/** Радар 9 характеристик: база (тусклая) и итог (яркая). */
export function radarSVG(base, total, { size = 220, max = 60, labels = true } = {}) {
  const c = size / 2, R = size / 2 - (labels ? 26 : 6);
  const pt = (i, v, clamp = true) => {
    const a = -Math.PI / 2 + i * 2 * Math.PI / CH.length;
    const ratio = clamp ? Math.max(0, Math.min(1, v / max)) : Math.max(0, v / max);
    const r = R * ratio;
    return [c + r * Math.cos(a), c + r * Math.sin(a)];
  };
  const poly = vals => CH.map((k, i) => pt(i, vals[k] || 0).map(n => n.toFixed(1)).join(",")).join(" ");
  const rings = [0.25, 0.5, 0.75, 1].map(f => `<polygon class="rg" points="${CH.map((k, i) => pt(i, max * f).map(n => n.toFixed(1)).join(",")).join(" ")}"/>`).join("");
  const spokes = CH.map((k, i) => { const [x, y] = pt(i, max); return `<line class="sp" x1="${c}" y1="${c}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"/>`; }).join("");
  const lbl = labels ? CH.map((k, i) => {
    const [x, y] = pt(i, max * 1.18, false);
    return `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}">${CHARACTERISTICS[k].abbr}<tspan x="${x.toFixed(1)}" dy="11">${total[k] || base[k] || 0}</tspan></text>`;
  }).join("") : "";
  const dots = CH.map((k, i) => { const [x, y] = pt(i, total[k] || 0); return `<circle class="dt" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.6"/>`; }).join("");
  return `<svg class="cg-radar" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">
    ${rings}${spokes}
    <polygon class="pb" points="${poly(base)}"/>
    <polygon class="pt" points="${poly(total)}"/>
    ${dots}${lbl}</svg>`;
}

/** Мини-гистограмма базовых характеристик (для карточек рас). */
export function sparkBars(chars) {
  return `<span class="cg-spark">${CH.map(k => `<i style="--h:${Math.max(8, Math.min(100, ((chars?.[k] || 0) - 10) / 30 * 100))}%" data-tooltip="${CHARACTERISTICS[k].abbr} ${chars?.[k] || 0}"></i>`).join("")}</span>`;
}

export function medal(rk, cls = "") {
  const lk = RACE_LOOK[rk] || { c: "#9dffc9" };
  if (hasRacePortrait(rk)) {
    const label = RACES[rk]?.label || rk;
    return `<span class="cg-medal is-portrait ${cls}" style="--mc:${lk.c}"><img class="cg-race-portrait-img" src="${esc(racePortraitUrl(rk))}" alt="${esc(label)}" decoding="sync" data-tooltip="${esc(label)}"/></span>`;
  }
  return `<span class="cg-medal ${cls}" style="--mc:${lk.c}"><span class="ring"></span>${chargenIcon(raceIconKey(rk), RACES[rk]?.label)}</span>`;
}
