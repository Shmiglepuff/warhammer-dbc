// module/apps/cogitator/render-text.mjs
// Безопасный рендер текста терминала, Бинарный Кант, скрапкод и санитизация CSS/URL.

import { esc } from "../../helpers/html.mjs";

export function toBinary(str) {
  return String(str ?? "").split("").map(ch => ch.charCodeAt(0).toString(2).padStart(8, "0")).join(" ");
}

const SCRAP_WORDS = ["YOURS", "MINE", "DARK", "GODS", "FALL", "HERESY", "BLOOD", "CHAOS", "DEATH",
  "FEAR", "RUIN", "FLESH", "SOUL", "KNEEL", "OBEY", "DESPAIR", "DAMNED", "HELL", "VOID", "WARP",
  "SLAY", "BURN", "DECAY", "CORRUPT", "REPENT", "MALICE", "TORMENT", "SCREAM", "WE SEE YOU",
  "JOIN US", "NO ESCAPE", "THE END", "BLOOD GOD", "ALL IS DUST", "TURN BACK", "TOO LATE",
  "YOUR SOUL", "IS OURS", "HERETIC", "TZEENTCH", "KHORNE", "NURGLE", "SLAANESH", "THE FALLEN"];
const SCRAP_GLYPHS = "ABCDEFGHKLMNPQRSTUVWXYZ0123456789@#$%&*!?/\\|~^<>{}[]=+±§¤×÷¬";

function scrapChar() {
  return SCRAP_GLYPHS[Math.floor(Math.random() * SCRAP_GLYPHS.length)];
}

export function scrapText(len) {
  len = Math.min(Math.max(len | 0, 24), 300);
  let out = "";
  while (out.length < len) {
    if (Math.random() < 0.10) out += SCRAP_WORDS[Math.floor(Math.random() * SCRAP_WORDS.length)];
    else {
      const n = 1 + Math.floor(Math.random() * 4);
      for (let i = 0; i < n; i++) out += scrapChar();
    }
  }
  return out.slice(0, len);
}

const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function safeCssColor(val, fallback) {
  const s = String(val ?? "").trim();
  if (/^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(s)) return s;
  if (/^(?:rgb|hsl)a?\(\s*[0-9.,%\s/+-]+\)$/i.test(s)) return s;
  if (/^[a-z]{3,20}$/i.test(s)) return s;
  return fallback;
}

export function safeCssFont(val) {
  const s = String(val ?? "").trim();
  if (!s) return "";
  return /^[a-zA-Z0-9\s,'"-]{1,80}$/.test(s) ? s.replace(/["<>]/g, "") : "";
}

export function safeCssSize(val) {
  const s = String(val ?? "").trim();
  if (!s) return "";
  return /^\d{1,3}(?:\.\d{1,2})?(?:px|rem|em|%)$/.test(s) ? s : "";
}

export function buildCogStyle(d, page) {
  const fg = safeCssColor(page?.color || d?.theme?.fg, "#33ff66");
  const bg = safeCssColor(d?.theme?.bg, "#020a04");
  const accent = safeCssColor(d?.theme?.accent, "#8dffb0");
  const parts = [`--cog-fg:${fg}`, `--cog-bg:${bg}`, `--cog-accent:${accent}`];
  const font = safeCssFont(d?.theme?.font);
  if (font) parts.push(`--cog-font:${font}`);
  const size = safeCssSize(d?.theme?.size);
  if (size) parts.push(`--cog-size:${size}`);
  return parts.join("; ") + ";";
}

export function safeImgUrl(url) {
  const s = String(url ?? "").trim();
  if (!s) return "";
  if (/^(?:javascript|vbscript|data:(?!image\/(?:png|jpeg|webp|gif|avif);))/i.test(s)) return "";
  return s;
}

export function renderPlain(text, links, clickable) {
  const raw = String(text ?? "");
  if (!clickable || !Array.isArray(links) || !links.length) return esc(raw);
  const map = new Map();
  for (const link of links) {
    const tok = String(link?.token || "").trim();
    if (!tok || !link?.target || map.has(tok)) continue;
    map.set(tok, String(link.target));
  }
  if (!map.size) return esc(raw);
  const tokens = [...map.keys()].sort((a, b) => b.length - a.length);
  const re = new RegExp(tokens.map(escapeRegex).join("|"), "g");
  let out = "", last = 0, m;
  while ((m = re.exec(raw))) {
    if (m.index > last) out += esc(raw.slice(last, m.index));
    const tok = m[0];
    out += `<a class="cog-link" data-target="${esc(map.get(tok))}">${esc(tok)}</a>`;
    last = re.lastIndex;
  }
  if (last < raw.length) out += esc(raw.slice(last));
  return out;
}

/**
 * Рендер тела страницы: маркеры 【L:page:cmd】текст【/L】, 【TP】...【/TP】, 【S】...【/S】, 【B】...【/B】.
 */
export function renderBody(page, opts = {}) {
  const clickable = !!opts.clickable;
  const qualifies = opts.qualifies !== false;
  const gmView = !!opts.gmView;
  const raw = page?.body || "";
  const links = page?.links || [];
  const re = /【L:([^:】]+):([^】]*)】([\s\S]*?)【\/L】|【TP】([\s\S]*?)【\/TP】|【S】([\s\S]*?)【\/S】|【B】([\s\S]*?)【\/B】/g;
  let out = "", last = 0, m;
  while ((m = re.exec(raw))) {
    out += renderPlain(raw.slice(last, m.index), links, clickable);
    if (m[3] !== undefined) {
      const inner = esc(m[3]);
      out += clickable ? `<a class="cog-link" data-target="${esc(m[1])}">${inner}</a>` : inner;
    } else if (m[4] !== undefined) {
      out += qualifies ? `<span class="cog-tp">${esc(m[4])}</span>`
                       : `<span class="cog-binary" data-tooltip="Бинарный Кант">${esc(toBinary(m[4]))}</span>`;
    } else if (m[5] !== undefined) {
      const inner = m[5];
      if (gmView) out += `<span class="cog-scrapcode cog-scrap-real">${esc(inner)}</span>`;
      else {
        const L = Math.min(Math.max(inner.length, 24), 300);
        out += `<span class="cog-scrapcode" data-len="${L}">${esc(scrapText(L))}</span>`;
      }
    } else {
      const inner = m[6];
      out += gmView ? `<span class="cog-locked cog-locked-real" data-tooltip="Виден только ГМ">${esc(inner)}</span>`
           : opts.unlocked ? `<span class="cog-decrypted" data-tooltip="Расшифровано взломом">${esc(inner)}</span>`
                    : `<span class="cog-locked" data-tooltip="Доступ закрыт">[ЗАБЛОКИРОВАНО]</span>`;
    }
    last = re.lastIndex;
  }
  out += renderPlain(raw.slice(last), links, clickable);
  return out;
}
