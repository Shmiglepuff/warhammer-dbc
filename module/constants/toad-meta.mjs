// module/constants/toad-meta.mjs
// Лёгкий листовой индекс Чудес Веры (14 записей) и Молитв Книги Трона (12 записей)
// для module/helpers/toad-rules.mjs — без импорта тяжёлых библиотек loyalists.mjs (952 КБ) и toad-extra.mjs (143 КБ).

export const TOAD_MIRACLES_META = Object.freeze([
  Object.freeze({ name: "Light Of The Emperor / Свет Императора", circle: 1, xp: 300, sustained: true, alliesOnly: false, cooldown13h: false }),
  Object.freeze({ name: "Divine Deliverance / Божественное Избавление", circle: 1, xp: 300, sustained: false, alliesOnly: false, cooldown13h: false }),
  Object.freeze({ name: "Endless Crusade / Бесконечный Крестовый Поход", circle: 1, xp: 300, sustained: true, alliesOnly: false, cooldown13h: false }),
  Object.freeze({ name: "Holy Fusillade / Священная Стрельба", circle: 1, xp: 300, sustained: true, alliesOnly: false, cooldown13h: false }),
  Object.freeze({ name: "Blinding Radiance / Ослепительное Сияние", circle: 1, xp: 300, sustained: false, alliesOnly: false, cooldown13h: false }),
  Object.freeze({ name: "Divine Guidance / Божественное Направление", circle: 2, xp: 500, sustained: true, alliesOnly: false, cooldown13h: false }),
  Object.freeze({ name: "The Emperor’s Deliverance / Избавление Императора", circle: 2, xp: 500, sustained: true, alliesOnly: false, cooldown13h: false }),
  Object.freeze({ name: "Pure Faith / Чистая Вера", circle: 2, xp: 500, sustained: true, alliesOnly: false, cooldown13h: false }),
  Object.freeze({ name: "Purge The Unclean / Убей Нечистого", circle: 2, xp: 500, sustained: false, alliesOnly: false, cooldown13h: false }),
  Object.freeze({ name: "Hand Of The Emperor / Длань Императора", circle: 3, xp: 750, sustained: true, alliesOnly: false, cooldown13h: true }),
  Object.freeze({ name: "The Emperor’s Grace / Милость Императора", circle: 3, xp: 750, sustained: true, alliesOnly: false, cooldown13h: true }),
  Object.freeze({ name: "Shield Of Faith / Щит Веры", circle: 3, xp: 750, sustained: true, alliesOnly: false, cooldown13h: true }),
  Object.freeze({ name: "Spirit Of The Martyr / Дух Мученика", circle: 3, xp: 750, sustained: false, alliesOnly: true, cooldown13h: true }),
  Object.freeze({ name: "The Emperor’s Wrath / Гнев Императора", circle: 3, xp: 750, sustained: true, alliesOnly: true, cooldown13h: true })
]);

export const MIRACLE_BY_NAME = new Map(
  TOAD_MIRACLES_META.map(m => [m.name.toLowerCase(), m])
);

export const MIRACLE_BY_EN = new Map(
  TOAD_MIRACLES_META.map(m => [m.name.toLowerCase().split(" / ")[0].trim(), m])
);

export const PRAYER_NAMES = new Set([
  "Император Защищает",
  "Только Смерть Освобождает от Долга",
  "Гимн Крестового Похода",
  "Псалом Непоколебимых",
  "Молитва Мученика",
  "Наставление Воина",
  "Литания Ненависти",
  "Плач Покаяния",
  "Слово Пастыря",
  "Молитва Странника",
  "Рука Милосердия",
  "Катехизис Изгнания"
]);
