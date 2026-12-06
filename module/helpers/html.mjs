// module/helpers/html.mjs
// Канонические константы и экранирование HTML для шаблонов, карточек чата и диалогов.

export const NS = "warhammer-dbc";
export const SOCK = "system.warhammer-dbc";

const ESC_MAP = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;"
};

/** Безопасное экранирование произвольного значения перед вставкой в HTML. */
export const esc = value => String(value ?? "").replace(/[&<>"']/g, ch => ESC_MAP[ch]);
