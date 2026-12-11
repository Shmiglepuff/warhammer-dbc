// module/constants/aeldari-branches.mjs
// Лёгкие предикаты ветвей Аэльдари и Девичьих Миров Экзодитов без импорта
// тяжёлых каталогов (aeldari-origins.mjs, drukhari-factions.mjs, harlequin-masques.mjs).

export const AELDARI_BRANCHES = ["azuriane", "ynnari", "drukhari", "harlequin", "exodite"];

/** Проверка принадлежности расы к ветвям Аэльдари (без Полуэльдаров). */
export function isAeldariBranch(raceKey) {
  return AELDARI_BRANCHES.includes(raceKey);
}

/**
 * Эффективная культурная ветвь Аэльдари:
 * для Иннари возвращает выбранное Прошлое (по умолчанию "azuriane"),
 * для остальных ветвей Аэльдари — саму ветвь, иначе "".
 */
export function effectiveAeldariBranch(raceKey, pastKey = "") {
  if (raceKey === "ynnari") return pastKey || "azuriane";
  return isAeldariBranch(raceKey) ? raceKey : "";
}

/** Разрешённые эльдарские пси-дисциплины по ветви (для Иннари: revenant + дисциплины Прошлого). */
export const AELDARI_PSY_DISCIPLINES_BY_BRANCH = {
  azuriane:  ["warlock", "farseer", "spiritSeer", "voidDreamer", "runesFateBattle"],
  exodite:   ["worldSinger", "warlock", "farseer", "spiritSeer", "voidDreamer", "runesFateBattle"],
  harlequin: ["phantasmagoria"],
  drukhari:  [],
  ynnari:    ["revenant"]
};

/** Полный список разрешённых эльдарских пси-дисциплин с учётом Прошлого Иннари. */
export function getAllowedAeldariPsyDisciplines(raceKey, pastKey = "") {
  if (raceKey === "ynnari") {
    const pastDiscs = AELDARI_PSY_DISCIPLINES_BY_BRANCH[pastKey || "azuriane"] || [];
    return [...new Set(["revenant", ...pastDiscs])];
  }
  return [...(AELDARI_PSY_DISCIPLINES_BY_BRANCH[raceKey] || [])];
}

// ── Девичьи Миры Экзодитов (врезка «Почему у экзодитов T 30?», Ответвления) ──
export const EXODITE_MAIDEN_WORLDS = [
  {
    id: "standard",
    label: "Девичий Мир (Стандартный)",
    name: "Девичий Мир (Стандартный)",
    mods: {},
    chars: "База (S 25, T 30)",
    special: "Классический Девичий Мир Экзодитов — жизнь в гармонии с Духом Мира и тяжёлый труд закаляют тело (базовые S 25, T 30)."
  },
  {
    id: "hunter",
    label: "Мир Хищников и Охоты",
    name: "Мир Хищников и Охоты",
    mods: { s: 5, t: -5 },
    chars: "+5 S, –5 T (S 30, T 25)",
    special: "Опциональный вариант книги (стр. Экзодитов): акцент на физическую силу и охоту на гигантских зверей вместо выносливости."
  },
  {
    id: "primal",
    label: "Первобытный Мир Смерти (ГМ)",
    name: "Первобытный Мир Смерти (ГМ)",
    mods: { s: 5 },
    chars: "+5 S (S 30, T 30 · опция ГМ)",
    special: "Опциональный вариант книги по согласованию ГМ: суровые джунгли и хищники закаляют и Силу, и Стойкость (30/30)."
  },
  {
    id: "garden",
    label: "Древний Сад-Оазис",
    name: "Древний Сад-Оазис",
    mods: { t: -5 },
    chars: "–5 T (S 25, T 25)",
    special: "Опциональный вариант книги: мягкий, плодородный Девичий Мир без изнурительного выживания (стандартная эльдарская база 25/25)."
  }
];

export function getExoditeWorld(id) {
  return EXODITE_MAIDEN_WORLDS.find(w => w.id === id) || null;
}

export function buildExoditeWorldOptions(selectedId) {
  let html = "";
  const active = selectedId || "standard";
  for (const w of EXODITE_MAIDEN_WORLDS) {
    const sel = w.id === active ? " selected" : "";
    html += `<option value="${w.id}"${sel}>${w.label} — ${w.chars}</option>`;
  }
  return html;
}
