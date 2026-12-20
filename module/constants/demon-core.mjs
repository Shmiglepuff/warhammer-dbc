// module/constants/demon-core.mjs
// Лёгкий базовый модуль метаданных Богов Хаоса (сигилы/цвета) и таблиц Очков Бесчестия /
// Покровительства (корбук 438). Вынесен из demon-mechanics.mjs + demon-prince.mjs (~91 КБ),
// чтобы не тащить реестры Даров и механик демонов в eager boot каждого персонажа.

import { WARP_GODS_MAP } from "./veil.mjs";

const ASSET = (n) => `systems/warhammer-dbc/assets/${n}.png`;

export const DAEMON_GOD_KEYS = Object.freeze(["undivided", "khorne", "nurgle", "tzeentch", "slaanesh"]);

const DEMON_GC2 = Object.freeze({
  undivided: "#5c2d91",
  khorne: "#8a5a1e",
  nurgle: "#4a5a20",
  tzeentch: "#7a4bd6",
  slaanesh: "#42c7c4"
});

const DEMON_HUE = Object.freeze({
  undivided: "113deg",
  khorne: "200deg",
  nurgle: "-74deg",
  tzeentch: "51deg",
  slaanesh: "155deg"
});

const GOD_KEY_SET = new Set(DAEMON_GOD_KEYS);

/** Сигил, цвет и палитра Бога Хаоса для токенов/шапок демонов и Демон-Принцев. */
export function daemonSigilMeta(key) {
  const k = GOD_KEY_SET.has(key) ? key : "undivided";
  const g = WARP_GODS_MAP[k];
  return {
    key: k,
    color: g?.color || "#b477ff",
    glow:  g?.glow  || "rgba(180,119,255,0.9)",
    gc2:   DEMON_GC2[k] || "#5c2d91",
    hue:   DEMON_HUE[k] || "113deg",
    sigil: ASSET(g?.sigil || "Chaos")
  };
}

export const DAEMON_SIGILS = new Set(DAEMON_GOD_KEYS.map(k => daemonSigilMeta(k).sigil));

// ── Очки Бесчестия (корбук 438) ───────────────────────────────────────────
export const DP_INFAMY_ABILITIES = [
  { key: "surge",    cor: 0,  label: "Прилив Сил",      icon: "⚡", desc: "Немедленно снять всю Усталость." },
  { key: "heal",     cor: 0,  label: "Исцеление",       icon: "✚", desc: "Восстановить Раны: Cor 0 — 1d5; Cor 20 — снять Отрицательные Раны и 1d5+1; Cor 60 — снять Отрицательные и 1d10." },
  { key: "boost",    cor: 0,  label: "Усиление",        icon: "↑", desc: "+10 к любому тесту Характеристики/Навыка (объявить до броска).", disGod: "tzeentch" },
  { key: "reroll",   cor: 0,  label: "Переброс",        icon: "↻", desc: "Перебросить тест с теми же модификаторами (один раз на тест).", disGod: "nurgle" },
  { key: "success",  cor: 20, label: "Успех",           icon: "✦", desc: "+1 Успех к успешному тесту (Тзинч на Cor 20+ — 1d5 Успехов)." },
  { key: "calmWarp", cor: 20, label: "Усмирение Варпа", icon: "🌀", desc: "Перебросить 1d100 по таблице Феноменов / Прорывов / Отвращения Варпа." },
  { key: "speed",    cor: 60, label: "Скорость",        icon: "»", desc: "Заменить кубик броска Инициативы результатом 10." },
  { key: "recover",  cor: 60, label: "Приход в себя",   icon: "◉", desc: "Немедленно выйти из Оглушения, Ступора или Шока.", disGod: "slaanesh" },
  { key: "awaken",   cor: 60, label: "Пробуждение",     icon: "☼", desc: "Без сознания в начале Хода → пробуждение в начале следующего Хода." }
];

// Особая способность-трата от Покровительства (кнопка появляется у своего Бога).
export const DP_PATRON_ABILITIES = {
  slaanesh: { key: "slaaneshCrit", label: "Сладкое Страдание", icon: "✦",
    desc: "Проигнорировать все эффекты Критического Эффекта, кроме потери конечностей, смерти или Оглушения." },
  khorne:   { key: "khorneHatred", label: "Атака Ненависти", icon: "⚔",
    desc: "Автоматически преуспеть в тесте WS или BS с 1 Успехом (объявить до теста)." }
};

// Преимущество и недостаток Покровительства для Очков Бесчестия (корбук 438).
export const DP_PATRONAGE = {
  undivided: { adv: "Неделимый: Очки Бесчестия без узких модификаций Бога.", dis: "" },
  slaanesh:  { adv: "Сладкое Страдание: игнор эффектов Крит-эффекта (кроме потери конечностей / смерти / Оглушения).",
               dis: "Гиперчувствительность: недоступен «Приход в себя»." },
  nurgle:    { adv: "Живучесть: «Исцеление» всегда даёт максимум (без броска).",
               dis: "Принятие Судьбы: недоступен «Переброс»." },
  khorne:    { adv: "Атака Ненависти: авто-успех WS/BS с 1 Успехом.",
               dis: "Пока Она Льётся: «Исцеление» даёт на 2 Раны меньше (мин. 1); нельзя лечиться при Кровотечении." },
  tzeentch:  { adv: "Вспышка Гения: «Успех» доступен уже на Cor 0, а на Cor 20+ даёт 1d5 Успехов.",
               dis: "Безумная Гордыня: недоступно «Усиление»." }
};
