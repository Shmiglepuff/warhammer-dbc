// module/chat/languages-engine.mjs
// Чистая логика рунической транслитерации, частичных диалектов, проверки навыков Лингвистики,
// обфускации payload, разбора слэш-команд и процедурного генератора SVG-спиралей в стиле Outer Wilds.
// Не зависит от DOM/Foundry — 100% покрывается unit-тестами в Node.

import { SKILL_RANKS } from "../constants/characteristics.mjs";
import { ruSpecialty } from "../constants/skills.mjs";
import {
  LANGUAGES_CATALOG,
  LANGUAGE_BY_ID,
  resolveLanguage,
  getLanguageScript
} from "./languages-catalog.mjs";

const POLYGLOT_RE = /^(?:все!?|all|любой|any|omni|универсальный)$/i;

/** Детерминированный 32-битный хэш FNV-1a. */
export function fnv1a(str) {
  let h = 0x811c9dc5;
  const s = String(str || "");
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Детерминированный генератор PRNG (Mulberry32). */
function mulberry32(seed) {
  let a = (Number(seed) >>> 0) || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Безопасное экранирование HTML. */
export function escLangHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Очистить базовую HTML-обёртку Foundry v14 `<prose-mirror>` (`<p>…</p>`, `<br>`, `&nbsp;`)
 * в чистый многострочный текст, не повреждая обычные `<` / `>` в ручном вводе.
 */
export function stripChatHtmlToPlain(raw) {
  const s = String(raw ?? "");
  if (!/<\/?(?:p|div|br|span|strong|b|em|i|u|code)\b/i.test(s)) return s.trim();
  return s
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>\s*<p[^>]*>/gi, "\n")
    .replace(/<\/div>\s*<div[^>]*>/gi, "\n")
    .replace(/<\/?(?:p|div|span|strong|b|em|i|u|code)(?:\s+[^>]*)?>/gi, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, "\"")
    .replace(/&#39;|&apos;/gi, "'")
    .trim();
}

/**
 * Детерминированная транслитерация текста в руны выбранного языка.
 * Сохраняет пробелы, переносы строк и базовую пунктуацию, чтобы длина строк совпадала
 * и анимация волны Outer Wilds перетекала без прыжков вёрстки.
 */
export function transliterateToRunes(text, langId, seed = 0) {
  const src = String(text || "");
  const script = getLanguageScript(langId);
  const glyphs = script.glyphs;
  const baseSeed = fnv1a(`${langId}:${seed}`);

  if (script.binaryMode) {
    // Бинарный Кант: компактные 4-битные слова с детерминированным шагом
    let out = "";
    let wordPos = 0;
    for (let i = 0; i < src.length; i++) {
      const ch = src[i];
      if (/\s/.test(ch)) {
        out += ch;
        wordPos = 0;
        continue;
      }
      if (/[.,!?;:—–\-"«»()[\]]/.test(ch)) {
        out += ch === "." ? "·" : ch;
        continue;
      }
      const code = src.charCodeAt(i);
      const bit = ((code + i * 7 + (baseSeed >>> (i % 16))) & 1) ? "1" : "0";
      out += bit;
      wordPos++;
      if (wordPos > 0 && wordPos % 4 === 0 && i + 1 < src.length && !/\s/.test(src[i + 1])) {
        out += "·";
      }
    }
    return out;
  }

  let out = "";
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (/\s/.test(ch)) {
      out += ch;
      continue;
    }
    if (/[.,!?;:—–\-()[\]«»"']/.test(ch)) {
      out += ch === "," || ch === "." ? script.sep : ch;
      continue;
    }
    const h = fnv1a(`${baseSeed}:${ch.toLowerCase()}:${i % 7}`);
    out += glyphs[h % glyphs.length];
  }
  return out;
}

/**
 * Частичная расшифровка текста (для родственных диалектов — напр. Аэльдари читает Друкхари,
 * либо ранг Лингвистики ниже сложности древнего шифра).
 * Возвращает массив токенов `{ kind: "text" | "rune" | "space", value, rune }`.
 */
export function buildPartialTokens(text, langId, seed = 0, ratio = 0.65) {
  const src = String(text || "");
  const clamped = Math.max(0.15, Math.min(0.92, Number(ratio) || 0.65));
  const tokens = src.split(/(\s+)/);
  const out = [];
  let wordIdx = 0;

  for (const tok of tokens) {
    if (!tok) continue;
    if (/^\s+$/.test(tok)) {
      out.push({ kind: "space", value: tok, rune: tok });
      continue;
    }
    const runeWord = transliterateToRunes(tok, langId, `${seed}:w${wordIdx}`);
    const cleanLen = tok.replace(/[^a-zа-яё0-9]/gi, "").length;
    // Короткие служебные слова (1-2 буквы) чаще понятны в родственном диалекте
    const roll = (fnv1a(`${seed}:${langId}:part:${wordIdx}:${tok.toLowerCase()}`) % 1000) / 1000;
    const threshold = cleanLen <= 2 ? Math.min(0.95, clamped + 0.18) : clamped;
    if (roll < threshold) {
      out.push({ kind: "text", value: tok, rune: runeWord });
    } else {
      out.push({ kind: "rune", value: tok, rune: runeWord });
    }
    wordIdx++;
  }
  return out;
}

/**
 * UTF-8-безопасный XOR + Base64 конверт для хранения оригинала в flags
 * (убирает plain text из сырого JSON/DOM/экспорта, работает и в браузере, и в Node).
 */
export function encodeLangPayload(text, seed = 0) {
  const bytes = new TextEncoder().encode(String(text || ""));
  const key = fnv1a(`wh-lang-k:${seed}`);
  const xored = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) {
    const mask = ((key >>> ((i % 4) * 8)) ^ ((i * 131 + 17) & 0xff)) & 0xff;
    xored[i] = bytes[i] ^ mask;
  }
  if (typeof Buffer !== "undefined") {
    return Buffer.from(xored).toString("base64");
  }
  let bin = "";
  for (let i = 0; i < xored.length; i++) bin += String.fromCharCode(xored[i]);
  return globalThis.btoa(bin);
}

export function decodeLangPayload(encoded, seed = 0) {
  if (!encoded) return "";
  try {
    let xored;
    if (typeof Buffer !== "undefined") {
      xored = Uint8Array.from(Buffer.from(String(encoded), "base64"));
    } else {
      const bin = globalThis.atob(String(encoded));
      xored = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) xored[i] = bin.charCodeAt(i);
    }
    const key = fnv1a(`wh-lang-k:${seed}`);
    const bytes = new Uint8Array(xored.length);
    for (let i = 0; i < xored.length; i++) {
      const mask = ((key >>> ((i % 4) * 8)) ^ ((i * 131 + 17) & 0xff)) & 0xff;
      bytes[i] = xored[i] ^ mask;
    }
    return new TextDecoder().decode(bytes);
  } catch {
    return "";
  }
}

/**
 * Извлечь все записи навыка «Лингвистика» с актёра (основная схема + legacy fallback).
 */
export function getActorLinguisticsEntries(actor) {
  const out = [];
  const gs = actor?.system?.groupSkills?.linguistics;
  if (Array.isArray(gs)) {
    for (const e of gs) {
      if (!e || typeof e !== "object") continue;
      const spec = String(e.specialty || e.name || e.spec || "").trim();
      const rank = String(e.rank || "untrained").trim();
      if (spec) out.push({ specialty: spec, rank });
    }
  }
  const legacy = actor?.system?.skills?.linguistics?.specs || actor?.system?.skills?.linguistics?.specializations;
  if (Array.isArray(legacy)) {
    for (const e of legacy) {
      if (!e || typeof e !== "object") continue;
      const spec = String(e.specialty || e.name || e.spec || "").trim();
      const rank = String(e.rank || "untrained").trim();
      if (spec) out.push({ specialty: spec, rank });
    }
  }
  return out;
}

/** Получить бонус ранга SKILL_RANKS (-20 если нетренированное/неизвестное). */
export function rankBonusOf(rankKey) {
  const def = SKILL_RANKS?.[rankKey];
  if (def && Number.isFinite(def.bonus)) return def.bonus;
  if (rankKey === "known") return 0; // на случай старых данных
  return -20;
}

function normSpecStr(s) {
  return String(s || "").trim().toLowerCase().replace(/\s+/g, " ");
}

function splitSpecAtoms(raw) {
  return String(raw || "")
    .split(/[,;/]+/)
    .map(s => normSpecStr(s))
    .filter(Boolean);
}

function entryMatchesLanguage(entrySpec, lang) {
  if (!entrySpec || !lang) return false;
  if (POLYGLOT_RE.test(entrySpec.trim())) return true;
  const wantSet = new Set();
  for (const w of lang.matchSpecs) {
    wantSet.add(normSpecStr(w));
    wantSet.add(normSpecStr(ruSpecialty(w)));
  }
  const haveAtoms = splitSpecAtoms(entrySpec);
  for (const atom of haveAtoms) {
    if (wantSet.has(atom)) return true;
    const translated = normSpecStr(ruSpecialty(atom));
    if (translated && wantSet.has(translated)) return true;
  }
  return false;
}

/**
 * Проверить, насколько конкретный актёр понимает язык `langId`.
 * @returns {{ level: "full"|"partial"|"none", rank: string, bonus: number, matchedSpec: string, ratio: number }}
 */
export function evaluateActorLanguageAccess(actor, langId, { allowDialectPartial = true, minRankBonus = 0 } = {}) {
  const lang = LANGUAGE_BY_ID[langId];
  const none = { level: "none", rank: "untrained", bonus: -20, matchedSpec: "", ratio: 0 };
  if (!actor || !lang) return none;

  const entries = getActorLinguisticsEntries(actor);
  let bestExact = null;
  let bestDialect = null;

  for (const e of entries) {
    const bonus = rankBonusOf(e.rank);
    if (bonus < 0) continue; // untrained не даёт владения

    if (entryMatchesLanguage(e.specialty, lang)) {
      if (!bestExact || bonus > bestExact.bonus) {
        bestExact = { rank: e.rank, bonus, matchedSpec: e.specialty };
      }
      continue;
    }

    if (allowDialectPartial && lang.family) {
      // Проверяем, соответствует ли специализация другому языку из той же языковой семьи
      for (const sibling of LANGUAGES_CATALOG) {
        if (sibling.id === lang.id || sibling.family !== lang.family) continue;
        if (entryMatchesLanguage(e.specialty, sibling)) {
          if (!bestDialect || bonus > bestDialect.bonus) {
            bestDialect = { rank: e.rank, bonus, matchedSpec: e.specialty };
          }
          break;
        }
      }
      // Высокий Готик ↔ Низкий Готик: носитель Низкого Готика понимает часть торжественной речи Высокого
      if (lang.id === "high-gothic") {
        const atoms = splitSpecAtoms(e.specialty);
        if (atoms.some(a => a === "низкий готик" || a === "low gothic" || normSpecStr(ruSpecialty(a)) === "низкий готик")) {
          if (!bestDialect || bonus > bestDialect.bonus) {
            bestDialect = { rank: e.rank, bonus, matchedSpec: e.specialty };
          }
        }
      }
    }
  }

  const reqBonus = Math.max(0, Number(minRankBonus) || 0);

  if (bestExact) {
    if (bestExact.bonus >= reqBonus) {
      return { level: "full", ...bestExact, ratio: 1 };
    }
    // Знает язык, но шифр архаичнее ранга → частичный перевод (70% + 10% за ступень)
    const gap = reqBonus - bestExact.bonus;
    const ratio = gap <= 10 ? 0.72 : 0.50;
    return { level: "partial", ...bestExact, ratio };
  }

  if (bestDialect) {
    // Родственный диалект (например, Аэльдари читает Друкхари): 60% база + 8% за каждые +10 ранга
    const ratio = Math.min(0.84, 0.58 + Math.max(0, bestDialect.bonus / 10) * 0.08);
    return { level: "partial", ...bestDialect, ratio };
  }

  return none;
}

/**
 * Собрать список всех языков, которыми владеет актёр (для выпадающего списка игрока).
 */
export function listActorKnownLanguages(actor) {
  const known = [];
  if (!actor) return known;
  for (const lang of LANGUAGES_CATALOG) {
    const res = evaluateActorLanguageAccess(actor, lang.id, { allowDialectPartial: false, minRankBonus: 0 });
    if (res.level === "full") {
      known.push({ lang, rank: res.rank, bonus: res.bonus, matchedSpec: res.matchedSpec });
    }
  }
  return known;
}

/**
 * Определить итоговый доступ пользователя к языковому сообщению.
 * @param {object} user - Foundry User (или mock `{ id, isGM }`)
 * @param {object} flagData - `message.flags["warhammer-dbc"].whLang`
 * @param {object} opts - `{ actors: Actor[], authorId: string, allowDialectPartial: boolean }`
 * @returns {{ level: "full"|"partial"|"none", reason: string, ratio: number, matchedSpec?: string, rankBonus?: number }}
 */
export function evaluateUserLanguageAccess(user, flagData, { actors = [], authorId = "", allowDialectPartial = true } = {}) {
  if (!flagData || !flagData.lang) return { level: "full", reason: "plain", ratio: 1 };
  if (user?.isGM) return { level: "full", reason: "gm", ratio: 1 };
  if (user?.id && authorId && user.id === authorId) return { level: "full", reason: "author", ratio: 1 };
  if (flagData.revealAll) return { level: "full", reason: "revealAll", ratio: 1 };
  if (Array.isArray(flagData.revealedTo) && user?.id && flagData.revealedTo.includes(user.id)) {
    return { level: "full", reason: "revealed", ratio: 1 };
  }

  const minRankBonus = Number(flagData.minRankBonus) || 0;
  let best = { level: "none", reason: "none", ratio: 0, matchedSpec: "", rankBonus: -20 };
  for (const actor of actors || []) {
    const a = evaluateActorLanguageAccess(actor, flagData.lang, { allowDialectPartial, minRankBonus });
    if (a.level === "full") {
      return { level: "full", reason: "skill", ratio: 1, matchedSpec: a.matchedSpec, rankBonus: a.bonus };
    }
    if (a.level === "partial" && a.ratio > best.ratio) {
      best = { level: "partial", reason: "dialect", ratio: a.ratio, matchedSpec: a.matchedSpec, rankBonus: a.bonus };
    }
  }
  return best;
}

/**
 * Разбор слэш-команд в чате:
 *   /lang <язык> <текст>
 *   /язык <язык> <текст>
 *   /eldar <текст>, /drukhari <текст>, /necron <текст>, /binary <текст>, /chaos <текст>, /ork <текст>, /tau <текст>, /high <текст>, /nostraman <текст>, /fenris <текст>
 * Возвращает `null`, если строка не является языковой командой.
 */
export function parseLanguageCommand(rawMessage) {
  const s = stripChatHtmlToPlain(rawMessage);
  if (!s.startsWith("/")) return null;

  // 1. Явная команда `/lang <язык> <текст>` или `/язык <язык> <текст>`
  const mExplicit = s.match(/^\/(?:lang|язык)\s+([^\s]+)(?:\s+([\s\S]+))?$/i);
  if (mExplicit) {
    const rawArg = String(mExplicit[1] || "").trim().toLowerCase();
    if (/^(?:common|low|lowgothic|off|none|reset|обычный|обычн|низкий|сброс|выкл)$/i.test(rawArg)) {
      const tailText = String(mExplicit[2] || "").trim();
      if (!tailText) return { setOnly: true, reset: true };
    }
    const lang = resolveLanguage(mExplicit[1]);
    if (!lang) return { error: `Неизвестный язык «${mExplicit[1]}». Попробуйте: common, eldar, drukhari, necron, binary, chaos, ork, tau, high.` };
    const text = String(mExplicit[2] || "").trim();
    if (!text) return { setOnly: true, lang };
    return { lang, text };
  }

  // 2. Короткий алиас вида `/eldar Текст` или `/друкхари Текст`
  const mShort = s.match(/^\/([a-zа-яё0-9_-]+)\s+([\s\S]+)$/i);
  if (mShort) {
    const cmd = mShort[1].toLowerCase();
    // Не перехватывать стандартные Foundry и GM Console команды
    const RESERVED = new Set([
      "r", "roll", "gmroll", "gmr", "broll", "br", "selfroll", "sr", "publicroll", "pr",
      "w", "whisper", "ic", "ooc", "me", "em", "emote", "desc", "macro", "m",
      "завеса", "ужас", "свет", "погода", "взлом", "проверка", "страх", "раны", "статус",
      "порча", "безумие", "усталость", "опыт", "фп", "таблица", "таймер", "часы", "звук",
      "волна", "погоня", "тайник", "торговля", "рынок", "кодекс", "банда", "вбой", "межсезонье",
      "пауза", "бой", "нпс", "лут"
    ]);
    if (RESERVED.has(cmd)) return null;
    const lang = resolveLanguage(cmd);
    if (lang) {
      const text = String(mShort[2] || "").trim();
      if (text) return { lang, text };
    }
  }
  return null;
}

/**
 * Процедурный детерминированный SVG-орнамент в стиле Outer Wilds (Nomai Translator Spiral / Xenos Script).
 * Генерирует лёгкий inline SVG (viewBox 0 0 320 44) с уникальными ветвями и узлами под конкретное сообщение.
 * Путь использует `pathLength="100"` для плавной световой волны при расшифровке.
 */
export function buildOuterWildsSvg(langId, seed = 0, { decoded = false, partial = false } = {}) {
  const script = getLanguageScript(langId);
  const rand = mulberry32(fnv1a(`svg:${langId}:${seed}`));
  const stateCls = decoded ? "is-decoded" : (partial ? "is-partial" : "is-locked");
  const kind = script.spiralKind;

  let mainPath = "";
  const branches = [];
  const nodes = [];

  if (kind === "nomai-eldar") {
    // Плавная спираль Номаи / Аэльдари с каллиграфическими ответвлениями-лепестками
    const pts = [];
    const steps = 9;
    for (let i = 0; i <= steps; i++) {
      const x = 14 + (i * 292) / steps;
      const y = 22 + Math.sin(i * 1.15 + rand() * 0.7) * (10 + rand() * 4);
      pts.push([Number(x.toFixed(1)), Number(y.toFixed(1))]);
    }
    mainPath = `M ${pts[0][0]} ${pts[0][1]}`;
    for (let i = 1; i < pts.length; i++) {
      const prev = pts[i - 1];
      const cur = pts[i];
      const cx = ((prev[0] + cur[0]) / 2).toFixed(1);
      const cy = (prev[1] + (i % 2 === 0 ? -7 : 7)).toFixed(1);
      mainPath += ` Q ${cx} ${cy} ${cur[0]} ${cur[1]}`;
    }
    // 3–4 изящные закрученные ветви-улитки
    for (let b = 0; b < 4; b++) {
      const p = pts[2 + b * 2] || pts[pts.length - 2];
      const dir = b % 2 === 0 ? -1 : 1;
      const dx = 14 + rand() * 14;
      const dy = dir * (9 + rand() * 5);
      branches.push(
        `M ${p[0]} ${p[1]} C ${(p[0] + dx * 0.5).toFixed(1)} ${(p[1] + dy).toFixed(1)}, ${(p[0] + dx).toFixed(1)} ${(p[1] + dy * 0.4).toFixed(1)}, ${(p[0] + dx * 0.65).toFixed(1)} ${(p[1] + dy * 0.15).toFixed(1)}`
      );
      nodes.push([Number((p[0] + dx * 0.65).toFixed(1)), Number((p[1] + dy * 0.15).toFixed(1)), (2 + rand() * 1.3).toFixed(1)]);
    }
    nodes.push([pts[0][0], pts[0][1], "2.6"], [pts[pts.length - 1][0], pts[pts.length - 1][1], "2.6"]);
  } else if (kind === "blade-drukhari") {
    // Острая клиновидная спираль-зигзаг Комморры с шипами-лезвиями
    const pts = [[12, 24]];
    for (let i = 1; i <= 10; i++) {
      const x = 12 + i * 29.5;
      const y = i % 2 === 0 ? (10 + rand() * 7) : (28 + rand() * 8);
      pts.push([Number(x.toFixed(1)), Number(y.toFixed(1))]);
    }
    mainPath = "M " + pts.map(p => `${p[0]} ${p[1]}`).join(" L ");
    for (let i = 2; i < pts.length - 1; i += 2) {
      const [x, y] = pts[i];
      const dir = y < 22 ? -1 : 1;
      branches.push(`M ${x} ${y} L ${(x + 12).toFixed(1)} ${(y + dir * 7).toFixed(1)} L ${(x + 5).toFixed(1)} ${(y + dir * 10).toFixed(1)}`);
      nodes.push([x, y, "2.1"]);
    }
  } else if (kind === "cartouche-necron") {
    // Строгий ступенчатый картуш Некронтир с ортогональными отводами и квадратными узлами
    let x = 14;
    let y = 22;
    mainPath = `M ${x} ${y}`;
    for (let i = 0; i < 8; i++) {
      const stepX = 32 + Math.round(rand() * 10);
      const nextY = i % 2 === 0 ? 12 : 32;
      mainPath += ` H ${(x + stepX * 0.5).toFixed(1)} V ${nextY} H ${(x + stepX).toFixed(1)}`;
      if (i % 2 === 1) {
        branches.push(`M ${(x + stepX * 0.5).toFixed(1)} ${nextY} V ${nextY > 22 ? 38 : 6} H ${(x + stepX * 0.5 + 14).toFixed(1)}`);
      }
      nodes.push([Number((x + stepX * 0.5).toFixed(1)), nextY, "2.2"]);
      x += stepX;
      y = nextY;
      if (x > 292) break;
    }
  } else if (kind === "wave-binary") {
    // Меандр бинарных импульсов Механикум
    let x = 10;
    mainPath = `M ${x} 28`;
    for (let i = 0; i < 18; i++) {
      const hi = rand() > 0.45 ? 11 : 31;
      const w = 14 + Math.round(rand() * 5);
      mainPath += ` V ${hi} H ${x + w}`;
      if (hi === 11 && i % 3 === 0) nodes.push([x + Math.round(w / 2), hi, "1.8"]);
      x += w;
      if (x > 304) break;
    }
  } else if (kind === "star-chaos") {
    // Оккультная ломаная дуга Хаоса с рваными лучами и восьмиконечным ядром
    mainPath = "M 14 26 Q 74 6 132 24 T 248 20 T 306 24";
    const cx = 160 + Math.round((rand() - 0.5) * 40);
    for (let a = 0; a < 8; a++) {
      const rad = (a * Math.PI) / 4;
      const r = a % 2 === 0 ? 15 : 10;
      branches.push(`M ${cx} 22 L ${(cx + Math.cos(rad) * r).toFixed(1)} ${(22 + Math.sin(rad) * r).toFixed(1)}`);
    }
    nodes.push([cx, 22, "2.8"], [46, 17, "2.0"], [274, 21, "2.0"]);
  } else if (kind === "orbit-tau") {
    // Чистая орбитальная геометрия Каст Тау
    mainPath = "M 16 22 H 304";
    for (let i = 0; i < 4; i++) {
      const cx = 56 + i * 68 + Math.round((rand() - 0.5) * 12);
      const r = 7 + (i % 2) * 4;
      branches.push(`M ${cx - r} 22 A ${r} ${r} 0 1 0 ${cx + r} 22 A ${r} ${r} 0 1 0 ${cx - r} 22`);
      nodes.push([cx, 22, "2.2"]);
    }
  } else if (kind === "jagged-ork") {
    // Зубчатые орочьи клинья
    let x = 14;
    mainPath = `M ${x} 30`;
    for (let i = 0; i < 11; i++) {
      const peak = 10 + Math.round(rand() * 8);
      mainPath += ` L ${x + 13} ${peak} L ${x + 26} 30`;
      if (i % 3 === 1) nodes.push([x + 13, peak, "2.2"]);
      x += 26;
    }
  } else {
    // Готические / Легионные арки и рунические узлы
    mainPath = "M 16 26 C 64 10, 112 10, 160 22 C 208 34, 256 34, 304 18";
    for (let i = 0; i < 4; i++) {
      const x = 58 + i * 66;
      const y = i < 2 ? 15 : 27;
      branches.push(`M ${x} ${y} L ${x} ${y + (i % 2 === 0 ? -8 : 8)}`);
      nodes.push([x, y, "2.2"]);
    }
    nodes.push([160, 22, "2.8"]);
  }

  const branchMarkup = branches
    .map(d => `<path class="whl-svg-branch" d="${d}" pathLength="100"/>`)
    .join("");
  const nodeMarkup = nodes
    .map(([cx, cy, r]) => `<circle class="whl-svg-node" cx="${cx}" cy="${cy}" r="${r}"/>`)
    .join("");

  return `<svg class="whl-spiral-svg ${stateCls}" viewBox="0 0 320 44" preserveAspectRatio="xMidYMid meet" aria-hidden="true">`
    + `<path class="whl-svg-base" d="${mainPath}" pathLength="100"/>`
    + `<path class="whl-svg-glow" d="${mainPath}" pathLength="100"/>`
    + branchMarkup
    + nodeMarkup
    + `</svg>`;
}
