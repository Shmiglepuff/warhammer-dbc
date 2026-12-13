// module/apps/gm-console/util.mjs
// Общие лёгкие утилиты Пульта ведущего 2.0 для warhammer-dbc (без тяжёлых импортов).

import { esc } from "../../helpers/html.mjs";
import { ensureTemplates } from "../../helpers/template-loader.mjs";

export const SYS = "warhammer-dbc";
export const SOCK = "system.warhammer-dbc";
export const GMC_TPL = "systems/warhammer-dbc/templates/apps/gm-console";
export { esc };

export const renderTemplate = (path, data) => {
  const fn = globalThis.foundry?.applications?.handlebars?.renderTemplate ?? globalThis.renderTemplate;
  return fn(path, data);
};

export function ensureGmcTemplates(paths) {
  return ensureTemplates(paths);
}

const RU_COLLATOR = new Intl.Collator("ru");
export const compareRu = (a, b) => RU_COLLATOR.compare(a ?? "", b ?? "");

/** Безопасная очистка пользовательского HTML (раздатки, заметки, описания). */
export function cleanHtml(s) {
  const raw = String(s ?? "");
  if (typeof globalThis.foundry?.utils?.cleanHTML === "function") {
    return globalThis.foundry.utils.cleanHTML(raw);
  }
  return esc(raw);
}

/** Проверка URL изображения/ресурса на отсутствие опасных схем. */
export function safeImg(url, fallback = "icons/svg/mystery-man.svg") {
  const s = String(url ?? "").trim();
  if (!s) return fallback;
  if (/^(?:javascript|vbscript|data:text\/html|data:image\/svg)/i.test(s)) return fallback;
  if (/^(?:https?:\/\/|\/|systems\/|modules\/|worlds\/|icons\/|assets\/|tokens\/|sounds\/|ui\/)/i.test(s)) return s;
  if (/^[a-zA-Z0-9_.\-\/ ()%]+$/.test(s) && !s.includes("..")) return s;
  return fallback;
}

/** Нормализация строки для фаззи-поиска (регистр, ё=е, пробелы). */
export const normName = (s) =>
  String(s ?? "").trim().toLowerCase().replaceAll("ё", "е").replace(/\s+/g, " ");

/** Перевод латинской раскладки в кириллицу для поиска «цфыв» -> «wasd» и обратно. */
const EN_TO_RU = {
  q: "й", w: "ц", e: "у", r: "к", t: "е", y: "н", u: "г", i: "ш", o: "щ", p: "з", "[": "х", "]": "ъ",
  a: "ф", s: "ы", d: "в", f: "а", g: "п", h: "р", j: "о", k: "л", l: "д", ";": "ж", "'": "э",
  z: "я", x: "ч", c: "с", v: "м", b: "и", n: "т", m: "ь", ",": "б", ".": "ю"
};
const RU_TO_EN = Object.fromEntries(Object.entries(EN_TO_RU).map(([k, v]) => [v, k]));

export function flipKeyboardLayout(str) {
  const s = normName(str);
  if (!s) return "";
  let out = "";
  for (const ch of s) out += EN_TO_RU[ch] ?? RU_TO_EN[ch] ?? ch;
  return out;
}

/** Отказ с уведомлением: ВСЕГДА возвращает null. */
export function refuse(message) {
  globalThis.ui?.notifications?.warn?.(message);
  return null;
}

/** Безопасное чтение системной настройки без падения до регистрации. */
export function setting(key, fallback) {
  try {
    const v = globalThis.game?.settings?.get?.(SYS, key);
    return v === undefined ? fallback : v;
  } catch {
    return fallback;
  }
}

/** Защита от двойного клика / повторного запуска действия на объекте. */
const BUSY = new WeakMap();
export async function once(owner, key, fn) {
  if (!owner || typeof owner !== "object") return fn();
  let keys = BUSY.get(owner);
  if (!keys) BUSY.set(owner, keys = new Set());
  if (keys.has(key)) return null;
  keys.add(key);
  try {
    return await fn();
  } finally {
    keys.delete(key);
  }
}

/** Последовательная очередь промисов по строковому ключу (serialKey). */
export function serialByKey(map, key, fn) {
  const prev = map.get(key) ?? Promise.resolve();
  const run = prev.then(fn, fn);
  const tail = run.catch(() => {});
  map.set(key, tail);
  tail.then(() => {
    if (map.get(key) === tail) map.delete(key);
  });
  return run;
}

/** Foundry v13–v14 совместимый режим сообщения чата. */
export function defaultMessageMode(mode = null) {
  try {
    const chosen = mode ?? globalThis.game?.settings?.get?.("core", "messageMode") ?? globalThis.game?.settings?.get?.("core", "rollMode");
    if (!chosen || chosen === "ic" || chosen === "publicroll") return "public";
    if (chosen === "gmroll") return "gm";
    if (chosen === "blindroll") return "blind";
    if (chosen === "selfroll") return "self";
    return chosen;
  } catch {
    return "public";
  }
}

/** Применить режим чата (совместимость v13/v14) к объекту ChatMessageData. */
export function applyMessageModeData(msgData, mode = null) {
  const m = defaultMessageMode(mode);
  const out = { ...msgData };
  const gmIds = [...(globalThis.game?.users ?? [])].filter(u => u.isGM).map(u => u.id);
  if (m === "gm") {
    out.whisper = gmIds;
  } else if (m === "blind") {
    out.whisper = gmIds;
    out.blind = true;
  } else if (m === "self" && globalThis.game?.user?.id) {
    out.whisper = [globalThis.game.user.id];
  }
  return out;
}

/** Склонение существительных в русском языке. */
export function plural(n, one, few, many) {
  const v = Math.abs(Number(n) || 0);
  const a = v % 10;
  const b = v % 100;
  return a === 1 && b !== 11 ? one : (a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many);
}

/** Форматирование модификатора со знаком (+10 / −20 / +0). */
export function signedMod(n) {
  const v = Math.round(Number(n) || 0);
  if (v > 0) return `+${v}`;
  if (v < 0) return `−${Math.abs(v)}`;
  return "+0";
}

/** Базовый класс ApplicationV2 + HandlebarsApplicationMixin (безопасен в Node-тестах). */
export function makeAppBase() {
  const api = globalThis.foundry?.applications?.api || {};
  return (api.ApplicationV2 && api.HandlebarsApplicationMixin)
    ? api.HandlebarsApplicationMixin(api.ApplicationV2)
    : class {};
}

/** Оформить окно в 7-темной рамке Reliquary (ленивый импорт legacy-sheet.mjs для чистого boot-графа и Node-тестов). */
let _decorateFn = null;
export function decorateApp(el) {
  if (!el) return;
  if (_decorateFn) { try { _decorateFn(el); } catch { /* ignore */ } return; }
  import("../../sheets/v2/legacy-sheet.mjs").then(m => {
    _decorateFn = m.decorateCogFrame || (() => {});
    try { _decorateFn(el); } catch { /* ignore */ }
  }).catch(() => {});
}

/** Генерация короткого ID (работает и в браузере, и в Node). */
export function randomId(len = 8) {
  return globalThis.foundry?.utils?.randomID?.(len)
    || Math.random().toString(36).slice(2, 2 + len).padEnd(len, "0");
}

/** Каноническая шкала сложностей Warhammer 40k (DoomBC / DH / BC). */
export const DIFFICULTY_SCALE_40K = Object.freeze([
  { mod: 60,  label: "Тривиально",        en: "Trivial",        tone: "easy" },
  { mod: 40,  label: "Просто",            en: "Elementary",     tone: "easy" },
  { mod: 30,  label: "Легко",             en: "Simple",         tone: "easy" },
  { mod: 20,  label: "Обыденно",          en: "Routine",        tone: "easy" },
  { mod: 10,  label: "Обычно",            en: "Ordinary",       tone: "norm" },
  { mod: 0,   label: "Вызов (Стандарт)",  en: "Challenging",    tone: "norm" },
  { mod: -10, label: "Сложно",            en: "Difficult",      tone: "hard" },
  { mod: -20, label: "Трудно",            en: "Hard",           tone: "hard" },
  { mod: -30, label: "Очень трудно",      en: "Very Hard",      tone: "hard" },
  { mod: -40, label: "Экстремально",      en: "Arduous",        tone: "deadly" },
  { mod: -50, label: "Безумно",           en: "Punishing",      tone: "deadly" },
  { mod: -60, label: "Почти невозможно",  en: "Hellish",        tone: "deadly" }
]);

/** Краткая боевая справка Warhammer 40k для правой колонки Ширмы ГМа. */
export const COMBAT_REF_40K = Object.freeze([
  { title: "Очереди и прицел", rows: [
    ["Полуприцел / Полный", "+10 / +20"],
    ["Короткая / Длинная", "+10 / +20 (−10 ДБ на дальн.)"],
    ["В упор (≤3 м)", "+30 BS"],
    ["Превосходство 2:1 / 3:1", "+10 / +20 WS"]
  ]},
  { title: "Освещение и укрытие", rows: [
    ["Полутьма / Тьма", "−10 / −20 ББ (−30 ДБ)"],
    ["Лёгкое укрытие", "AP 4 (дерево/лист)"],
    ["Среднее / Тяжёлое", "AP 8 (пласталь) / AP 16 (ферробетон)"],
    ["Лежачая цель", "+20 ББ / −20 ДБ (>3 м)"]
  ]},
  { title: "Страх (тест Воли)", rows: [
    ["Страх 1 / 2", "W+0 (ИП +10) / W−10 (ИП +0)"],
    ["Страх 3 / 4", "W−20 (ИП −10) / W−30 (ИП −20)"],
    ["Усталость", "−10 ко всем тестам (кроме T, Inf, Cor)"],
    ["Крит-успех / Крит-провал", "01–05 / 96–100 (86+ Отравлен)"]
  ]}
]);
