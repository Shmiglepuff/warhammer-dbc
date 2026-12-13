// ════════════════════════════════════════════════════════════════════════
//  КАРКАС ДОСЬЕ правой панели «Картографа сектора».
//  Любое досье (сектор, система, тело, корабль, субсектор, зона, маршрут,
//  подпись) собирается одинаково:
//    шапка (закреплена): путь › заголовок с иконкой › отметки › действия
//    вкладки › содержимое активной вкладки.
//  Активная вкладка хранится шторкой по ключу досье (D.itab[key]).
// ════════════════════════════════════════════════════════════════════════

import { esc } from "../helpers/html.mjs";
export { esc };

const ESC_ONCE_MAP = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
/** Экранирует HTML-символы, не допуская двойного экранирования уже экранированных сущностей. */
const escOnce = value => String(value ?? "").replace(/&(?!amp;|lt;|gt;|quot;|#39;)|[<>"']/g, ch => ESC_ONCE_MAP[ch]);
const attrs = (o = {}) => Object.entries(o).filter(([, v]) => v != null && v !== false).map(([k, v]) => ` data-${k}="${esc(v)}"`).join("");

/**
 * @param {object} o
 *  key       — ключ досье для памяти вкладки ("sector", "system", "body"…)
 *  kind      — модификатор оформления (ix-<kind>)
 *  accent    — цвет акцента (полоса, иконка)
 *  crumbs    — [{label, data:{pick,id}|{act}}] путь сверху
 *  icon      — HTML иконки (40×40)
 *  title, sub — заголовок и подзаголовок (экранируются; для доверенного HTML используйте titleHtml/subHtml)
 *  badges    — [html] отметки
 *  acts      — [{act, icon, label, tip, cls, data}] кнопки действий
 *  tabs      — [{key, label, icon, count, html}] вкладки (одна — без полосы вкладок)
 *  tab       — активная вкладка
 */
export function ixFrame(o) {
  const tabs = (o.tabs || []).filter(t => t && t.html != null);
  const active = tabs.find(t => t.key === o.tab) || tabs[0];
  const crumbs = (o.crumbs || []).filter(Boolean);
  const acts = (o.acts || []).filter(Boolean);
  const title = o.titleHtml != null ? o.titleHtml : escOnce(o.title || "");
  const sub = o.subHtml != null ? o.subHtml : (o.sub ? escOnce(o.sub) : "");
  return `<div class="ix ix-${esc(o.kind || o.key)}" style="--ac:${esc(o.accent || "var(--brass-hi)")}">
    <header class="ix-head">
      <div class="ix-toprow">
        ${crumbs.length ? `<nav class="ix-crumbs">${crumbs.map(c => c.data ? `<a${attrs(c.data)}>${escOnce(c.label)}</a>` : `<span>${escOnce(c.label)}</span>`).join(`<i class="fa-solid fa-angle-right"></i>`)}</nav>` : `<span class="ix-eyebrow"><i>II</i> МИРОВОЕ ДОСЬЕ</span>`}
        <span class="ix-winbtns">
          <a data-act="insp-wide" data-tooltip="Развернуть / сузить досье"><i class="fa-solid fa-up-right-and-down-left-from-center"></i></a>
          <a data-act="insp-collapse" data-tooltip="Свернуть досье для полного экрана"><i class="fa-solid fa-chevron-right"></i></a>
        </span>
      </div>
      ${o.hero || ""}
      <div class="ix-title">${o.icon || ""}<div><b>${title}</b>${sub ? `<em>${sub}</em>` : ""}</div></div>
      ${(o.badges || []).filter(Boolean).length ? `<div class="ix-badges">${o.badges.filter(Boolean).join("")}</div>` : ""}
      ${acts.length ? `<div class="ix-acts">${acts.map(a => `<button type="button" class="${esc(a.cls || "")}"${a.act ? ` data-act="${esc(a.act)}"` : ""}${attrs(a.data)} data-tooltip="${esc(a.tip || a.label)}"><i class="fa-solid ${esc(a.icon)}"></i><span>${escOnce(a.label)}</span></button>`).join("")}</div>` : ""}
      ${tabs.length > 1 ? `<nav class="ix-tabs">${tabs.map(t => `<a class="${t === active ? "on" : ""}" data-itab="${esc(o.key)}:${esc(t.key)}" data-tooltip="${esc(t.label)}"><i class="fa-solid ${esc(t.icon)}"></i><span>${escOnce(t.label)}</span>${t.count ? `<em>${escOnce(t.count)}</em>` : ""}</a>`).join("")}</nav>` : ""}
    </header>
    <div class="ix-body">${active ? active.html : ""}</div>
  </div>`;
}

/** Раздел внутри вкладки. */
export function ixSec(title, html, note = "") {
  if (!html) return "";
  return `<section class="ix-sec"><h4><span>${escOnce(title)}</span>${note ? `<em>${escOnce(note)}</em>` : ""}</h4>${html}</section>`;
}
/** Плитки-показатели. list: [{v, l, tip, cls}] */
export function ixKpis(list) {
  return `<div class="ix-kpis">${list.filter(Boolean).map(k => `<span${k.tip ? ` data-tooltip="${esc(k.tip)}"` : ""}><b class="${esc(k.cls || "")}">${escOnce(k.v)}</b><small>${escOnce(k.l)}</small></span>`).join("")}</div>`;
}
/** Строка списка. o: {icon, name, nameHtml, meta, data, on, cls, q} */
export function ixRow(o) {
  const label = o.nameHtml != null ? o.nameHtml : escOnce(o.name);
  return `<a class="ix-row ${o.on ? "on" : ""} ${esc(o.cls || "")}"${attrs(o.data)}${o.q ? ` data-q="${esc(o.q)}"` : ""}>${o.icon || ""}<span class="nm">${label}</span>${o.meta ? `<em>${o.meta}</em>` : ""}</a>`;
}
/** Пусто/подсказка. */
export function ixNote(text, cls = "") { return `<div class="ix-note ${esc(cls)}">${text}</div>`; }
/** Отметка в шапке. */
export function ixBadge(text, cls = "", icon = "", tip = "") {
  return `<span class="ix-badge ${esc(cls)}"${tip ? ` data-tooltip="${esc(tip)}"` : ""}>${icon ? `<i class="fa-solid ${esc(icon)}"></i>` : ""}${escOnce(text)}</span>`;
}
