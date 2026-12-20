// module/helpers/gi.mjs
// ════════════════════════════════════════════════════════════════════════
//  Иконки game-icons.net (CC BY 3.0) вместо эмодзи — во всём интерфейсе.
//  • gi(name) — разметка иконки для шаблонов и карточек чата.
//  • Наблюдатель DOM подменяет эмодзи из GI_EMOJI на иконки в любом окне,
//    сообщении чата, подсказке и уведомлении — в том числе в старых сообщениях
//    и текстах из данных, которые нельзя переписать.
//  • Там, где HTML недопустим (option, title, placeholder), эмодзи убираются.
//  • Не трогает редакторы (contenteditable, ProseMirror), поля ввода и SVG.
//  Карта и CSS-классы — module/helpers/gi-map.mjs, styles/ui/gi.css
//  (генерирует tools/gi/gi_build.py).
// ════════════════════════════════════════════════════════════════════════
import { GI_EMOJI, GI_TINT, GI_FA } from "./gi-map.mjs";
import { esc } from "./html.mjs";

export const GI_PATH = "systems/warhammer-dbc/assets/icons/gi";
const sanitizeGiName = (name) => String(name ?? "").replace(/[^a-z0-9_-]/gi, "");
const SAFE_CSS_COLOR_RE = /^#[0-9a-f]{3,8}$|^(?:rgb|hsl)a?\([^;{}]+\)$|^[a-z]{3,20}$/i;
export const giUrl = (name) => `${GI_PATH}/${sanitizeGiName(name)}.svg`;

/** <i class="wh-gi gi-…"> — цвет берётся из текста (или tint). */
export function gi(name, { cls = "", tint = "", title = "" } = {}) {
  const safeName = sanitizeGiName(name);
  if (!safeName) return "";
  const rawTint = String(tint ?? "").trim();
  const st = rawTint && SAFE_CSS_COLOR_RE.test(rawTint) ? ` style="--gi-c:${esc(rawTint)}"` : "";
  const tt = title ? ` data-tooltip="${esc(title)}"` : "";
  const safeCls = cls ? ` ${esc(cls)}` : "";
  return `<i class="wh-gi gi-${safeName}${safeCls}"${st}${tt} aria-hidden="true"></i>`;
}

const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const KEYS = Object.keys(GI_EMOJI).sort((a, b) => b.length - a.length);
// Эмодзи + необязательный селектор варианта (U+FE0F/FE0E) + пробел после него (иконка его заменит отступом).
// Быстрый предфильтр по диапазону символов: отсекает 99.9% латиницы/кириллицы за наносекунды,
// не запуская 150-ветвевой regex по каждому тексту интерфейса.
const RX_FAST = /[\u2300-\u27BF\u{1F000}-\u{1FAFF}]/u;
const RX = new RegExp(`(?:${KEYS.map(escRe).join("|")})[\\uFE0E\\uFE0F]?`, "u");
const RX_G = new RegExp(RX.source, "gu");
const VS = /[\uFE0E\uFE0F]/gu;
const hasEmoji = (s) => !!s && RX_FAST.test(s) && RX.test(s);

/** HTML-строка: эмодзи → иконки. */
export function iconizeHtml(html) {
  if (!hasEmoji(html)) return html;
  return String(html).replace(RX_G, m => { const k = m.replace(VS, ""); return gi(GI_EMOJI[k], { tint: GI_TINT[k] }); });
}
/** Обычный текст: эмодзи убираются (для option/title/уведомлений без HTML). */
export function stripEmoji(text) {
  if (!hasEmoji(text)) return text;
  return String(text).replace(RX_G, "").replace(/^\s+/, "").replace(/ {2,}/g, " ");
}

const SKIP_TAGS = new Set(["SCRIPT", "STYLE", "TEXTAREA", "INPUT", "CODE", "PRE", "NOSCRIPT", "CANVAS", "SVG"]);
const SKIP_IDS = new Set([
  "board", "pause", "fps", "performance-stats", "scene-controls", "sidebar-tabs", "hotbar", "players", "tooltip",
  "wh-select-popup", "notifications", "wh-countdown-hud"
]);
// Вкладки сайдбара без наших карточек (у ГМа здесь сотни актёров/предметов/сцен/папок):
// не тратим время на FA→GI и массовый обход атрибутов при раскрытии папок и поиске.
const SKIP_DIRS = new Set([
  "actors", "items", "scenes", "journal", "tables", "cards", "macros", "playlists", "compendium"
]);
const SKIP_DIR_SELECTOR = [...SKIP_DIRS].map(id => `#${id}`).join(", ");
const STRIP_TAGS = new Set(["OPTION", "OPTGROUP", "TITLE"]);
const ATTRS = ["placeholder", "title", "aria-label"];

function skipEl(el) {
  for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
    if (SKIP_TAGS.has(e.tagName) || SKIP_IDS.has(e.id) || e.isContentEditable || e.namespaceURI === "http://www.w3.org/2000/svg") return true;
    if (e.classList?.contains("ProseMirror") || e.classList?.contains("wh-gi-skip") || e.classList?.contains("wh-veil-fx")) return true;
  }
  return false;
}

function inSkipDirectory(el) {
  for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
    if (e.id && SKIP_DIRS.has(e.id)) return true;
    if (e.id === "chat" || e.id === "combat") return false;
  }
  return false;
}

function iconizeText(node) {
  const v = node.nodeValue;
  if (!hasEmoji(v)) return;
  const p = node.parentElement;
  if (!p || skipEl(p)) return;
  if (STRIP_TAGS.has(p.tagName)) { node.nodeValue = stripEmoji(v); return; }
  const frag = document.createDocumentFragment();
  let last = 0;
  for (const m of v.matchAll(RX_G)) {
    if (m.index > last) frag.append(v.slice(last, m.index));
    const k = m[0].replace(VS, "");
    const i = document.createElement("i");
    i.className = `wh-gi gi-${GI_EMOJI[k]}`;
    i.setAttribute("aria-hidden", "true");
    if (GI_TINT[k]) i.style.setProperty("--gi-c", GI_TINT[k]);
    frag.append(i);
    last = m.index + m[0].length;
    // Пробел сразу после эмодзи сохраняем — он отделяет иконку от текста.
  }
  if (last < v.length) frag.append(v.slice(last));
  node.replaceWith(frag);
}

/** Пройти поддерево: текст → иконки, атрибуты → без эмодзи. */
// ── Тематические значки Font Awesome → game-icons, только в окнах и карточках системы ──
// Служебные значки (плюс, крестик, стрелки, замок, глаз, поиск) в карту не входят и остаются FA.
const FA_SCOPE = ".warhammer-dbc, .wh-cog, .wh-roll-result, .chat-message .message-content, [id^='wh-'], .whx, .nlt-root";
const FA_STYLE = /^fa-(solid|regular|duotone|light|thin|sharp|fw|lg|xs|sm|xl|[1-9]x|spin|pulse|beat|fade|bounce|flip|shake)$/;
function faIconize(root) {
  if (root.nodeType === 1 && inSkipDirectory(root)) return;
  // O(1) проверка по live HTMLCollection тегов <i>: если <i> нет — пропускаем все дорогие closest/querySelector!
  const isSelfI = root.nodeType === 1 && root.tagName === "I";
  const liveIs = root.getElementsByTagName ? root.getElementsByTagName("i") : null;
  if (!isSelfI && (!liveIs || liveIs.length === 0)) return;
  const list = [];
  if (isSelfI) {
    const cn = root.className;
    if (typeof cn === "string" && cn.includes("fa-") && !cn.includes("wh-gi") && root.dataset?.noGi == null) list.push(root);
  }
  if (liveIs?.length) {
    for (let k = 0; k < liveIs.length; k++) {
      const el = liveIs[k];
      const cn = el.className;
      if (typeof cn === "string" && cn.includes("fa-") && !cn.includes("wh-gi") && el.dataset?.noGi == null) list.push(el);
    }
  }
  if (!list.length) return;
  const inScope = root.nodeType === 1 && !!root.closest?.(FA_SCOPE);
  if (root.nodeType === 1 && !inScope && !root.querySelector?.(FA_SCOPE)) return;
  const insideWinContent = root.nodeType === 1 && !!root.closest?.(".window-content");
  for (const el of list) {
    if (el.classList.contains("wh-gi") || el.dataset.noGi != null) continue;
    const cls = el.className.split(/\s+/).filter(Boolean);
    const icon = cls.find(c => c.startsWith("fa-") && !FA_STYLE.test(c));
    const gi = icon && GI_FA[icon.slice(3)];
    if (!gi) continue;
    if (!inScope && !el.closest(FA_SCOPE)) continue;
    if (!insideWinContent && el.closest(".scene-control, #controls, #sidebar-tabs, .window-header")) continue;
    el.className = [...cls.filter(c => !c.startsWith("fa-") && c !== "fas" && c !== "far"), "wh-gi", `gi-${gi}`].join(" ");
    el.dataset.fa = icon;   // исходный значок — для кода, который ищет его по классу
    el.setAttribute("aria-hidden", "true");
  }
}

export function iconize(root) {
  if (!root) return;
  if (root.nodeType === 3) return iconizeText(root);
  if (root.nodeType !== 1 && root.nodeType !== 11) return;
  if (root.nodeType === 1) {
    if (root.classList?.contains("wh-gi") || skipEl(root)) return;
  }
  const skipDir = root.nodeType === 1 && inSkipDirectory(root);
  if (!skipDir) faIconize(root);
  // Дешёвая проверка до обхода: в большинстве вставок эмодзи нет вовсе.
  const txt = root.textContent;
  const hasText = hasEmoji(txt);
  if (root.nodeType === 1) {
    for (const a of ATTRS) { const v = root.getAttribute(a); if (hasEmoji(v)) root.setAttribute(a, stripEmoji(v)); }
  }
  // Массовый обход [placeholder],[title],[aria-label] делаем только в окнах/карточках системы,
  // а не в гигантских каталогах сайдбара ГМа.
  if (!skipDir && root.querySelectorAll && root.childElementCount > 0) {
    for (const el of root.querySelectorAll("[placeholder],[title],[aria-label]")) {
      for (const a of ATTRS) { const v = el.getAttribute(a); if (hasEmoji(v)) el.setAttribute(a, stripEmoji(v)); }
    }
  }
  if (!hasText) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: n => (hasEmoji(n.nodeValue) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP) });
  const list = [];
  while (walker.nextNode()) list.push(walker.currentNode);
  for (const n of list) iconizeText(n);
}

let _obs = null;
const _queue = new Set();
let _flushRaf = 0;

function flushQueue() {
  _flushRaf = 0;
  if (!_queue.size) return;
  const queued = _queue;
  const nodes = [];
  for (const n of queued) {
    if (!n.isConnected) continue;
    // Если предок уже в очереди, потомок будет пройден вместе с ним — не обходим дважды.
    let dup = false;
    for (let p = n.parentNode; p; p = p.parentNode) {
      if (queued.has(p)) { dup = true; break; }
    }
    if (!dup) nodes.push(n);
  }
  _queue.clear();
  const t0 = typeof performance !== "undefined" ? performance.now() : 0;
  for (let idx = 0; idx < nodes.length; idx++) {
    const n = nodes[idx];
    if (n.isConnected) iconize(n);
    // Тайм-слайсинг: не держим главный поток > 6 мс на массовых вставках (каталоги/листы).
    if (t0 && idx + 1 < nodes.length && performance.now() - t0 > 6) {
      for (let rest = idx + 1; rest < nodes.length; rest++) {
        if (nodes[rest].isConnected) _queue.add(nodes[rest]);
      }
      if (_queue.size && !_flushRaf) _flushRaf = requestAnimationFrame(flushQueue);
      break;
    }
  }
}

/** Запуск наблюдателя (на init): всё, что появляется в документе, проходит iconize пакетом в rAF. */
export function registerGameIcons() {
  if (_obs || typeof MutationObserver === "undefined") return;
  _obs = new MutationObserver(records => {
    let added = false;
    for (const r of records) {
      const t = r.target;
      if (t instanceof Element && (SKIP_IDS.has(t.id) || SKIP_DIRS.has(t.id) || t.classList?.contains("wh-veil-fx") || t.classList?.contains("wh-gi-skip") || t.classList?.contains("whc-casing") || t.classList?.contains("ProseMirror") || t.closest?.(SKIP_DIR_SELECTOR))) continue;
      for (const n of r.addedNodes) {
        if (!n.isConnected) continue;
        if (n.nodeType === 1) {
          if (n.classList?.contains("wh-gi") || n.classList?.contains("wh-gi-skip") || n.classList?.contains("whc-casing") || SKIP_TAGS.has(n.tagName) || SKIP_IDS.has(n.id)) continue;
        } else if (n.nodeType === 3) {
          if (!hasEmoji(n.nodeValue)) continue;
        } else {
          continue;
        }
        _queue.add(n);
        added = true;
      }
    }
    if (added && !_flushRaf) _flushRaf = requestAnimationFrame(flushQueue);
  });
  const start = () => { iconize(document.body); _obs.observe(document.body, { childList: true, subtree: true }); };
  if (document.body) start(); else document.addEventListener("DOMContentLoaded", start, { once: true });
  // Уведомления живут и в тексте (не HTML): убираем эмодзи до показа.
  Hooks.once("ready", () => {
    const n = ui.notifications; if (!n?.notify || n._whGi) return;
    const orig = n.notify.bind(n);
    n.notify = (message, type, options) => orig(typeof message === "string" ? stripEmoji(message) : message, type, options);
    n._whGi = true;
  });
  Handlebars.registerHelper("gi", (name, opts) => new Handlebars.SafeString(gi(name, { cls: opts?.hash?.cls || "", tint: opts?.hash?.tint || "", title: opts?.hash?.title || "" })));
}
