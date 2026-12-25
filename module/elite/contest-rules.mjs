import { chaosState, int } from "./chaos-passives.mjs";
import { evaluateFatiguePenalty } from "../helpers/fatigue.mjs";
import { CHARACTERISTICS } from "../constants/characteristics.mjs";
import { SKILLS_DEF } from "../constants/skills.mjs";

// DoomBC, стр. 25. Пары заданы явно: текст может описывать чужое действие.
// Слева — инициатор, справа — оппонент. Допустимые замены перечислены отдельно.
const tests = [
  ["Почтенный Мастер", "ws s", "ws s", "melee"],
  ["Бритвенный Танец", "athletics.s+20", "athletics.s", "pull"],
  ["Мастер Зверей", "interrogate.per+10", "wp-10", "beast"],
  ["Ламийский Поцелуй", "chymist+10", "t"],
  ["Ламеянский Поцелуй", "chymist+10", "t"],
  ["Ученик Яэлиндры", "int", "t", "toxic"],
  ["Спой Мне!", "interrogate", "wp"],
  ["Предвестник Ереси", "charm", "wp"],
  ["Железная Клеть", "techUse-10", "wp"],
  ["Пробуждение", "wp", "wp"],
  ["Разрушитель Чар", "wp", "wp", "psy"],
  ["Гипно-Программирование", "hypno", "wp", "safe"],
  ["Финале", "dancer-40", "wp"],
  ["Перенаправить Удар", "ws", "ws"],
  ["Пропустить", "ws", "ws"],
  ["Стадия Пакта 3 (Вампир)", "wp", "wp", "ignoreDamage"],
  ["Мстительный Дух", "stealth", "awareness"],
  ["Мстительный Дух", "awareness", "stealth"],
  ["Стадия Пакта 5 (Ревенант)", "wp", "wp"],
  ["Книга Истинных Имён", "wp", "wp"],
  ["Сцепка Клинков", "s ws", "s ws", "melee"],
  ["Суд Слова", "command charm", "wp", "judgement"],
  ["Знак Мирного Посланца", "charm", "wp"],
  ["Прикосновение Благодати", "wp", "wp"],
  ["Блюститель Оружейной и Свиты", "s", "s"],
  ["Психические Помехи", "psyniscience", "wp"],
  ["Чтение Замысла", "psyniscience", "wp"],
  ["Взор Сквозь Пелену", "psyniscience", "wp"],
  ["След Ведьмы", "awareness", "wp"],
  ["Удар из-под Маски", "deceive+10", "scrutiny awareness"],
  ["Украденный Голос", "deceive+10", "scrutiny wp"],
  ["Вытягивание Жизни", "wp", "wp", "aura"],
  ["Перехват Узлов и Подмена ИФФ", "techUse-20", "techUse"],
  ["Поцелуй Вененума", "sleightOfHand+10", "awareness"],
  ["Скрутить и Оттеснить", "ws+10", "dodge athletics", "melee"],
  ["Унести в Ночь", "s", "s", "lift"],
  ["Ткач Кошмаров", "wp", "wp+10"],
  ["Последнее Слово", "interrogate", "wp"],
  ["Некоронованный Брокер", "deceive-10 commerce-10", "scrutiny"],
  ["Хитрый Приём", "deceive+10", "awareness", "cunning"],
  ["Закон Сильнейшего", "intimidate.fel", "wp+10"],
  ["Хищник Хищников", "ws", "ws"],
  ["Вес Золота", "charm+10", "wp-10"],
  ["Оттеснить Врага!", "ws+20", "ws"],
  ["Гений Душ", "wp-40", "wp+10", "pr"],
  ["Рука Милосердия", "medicae-20", "wp+10"],
  ["Война Чужими Руками", "hypno+10", "wp"],
  ["Война Чужими Руками", "deceive.int+40 deceive+40", "scrutiny legends+10"],
  ["Ремесленная Катапульта", "bs+10", "wp-10", "web"],
  ["Возвышенность", "parry ws+10", "athletics acrobatics", "melee"],
  ["Проклятая Метка", "wp", "wp+10"],
  ["Стальной Поводок", "s+10", "s"],
  ["Тень — Мой Давний Друг", "stealth", "awareness"],
  ["Шаг за Гранью", "stealth-10", "awareness"],
  ["Один Удар — Одна Смерть", "stealth", "awareness"]
];
const fold = s => String(s || "").trim().toLowerCase().replaceAll("ё", "е").replace(/[—–−]/g, "-");
const names = item => String(item?.name || "").split(/\s*\/\s*/).map(fold);
const owns = (actor, name) => Array.from(actor?.items?.values?.() ?? actor?.items ?? []).some(i => names(i).includes(fold(name)));
const specs = {
  chymist: ["trade", "Химик", "int"], dancer: ["trade", "Танцор", "ag"], legends: ["scholasticLore", "Легенды", "int"]
};
const signed = n => (n >= 0 ? "+" : "−") + Math.abs(n);
export function contestChoices(actor, code, rule, defending = false) {
  const sys = actor?.system || {};
  const chars = sys.characteristics;
  const list = code.split(" ");
  if (rule === "melee" && owns(actor, "Рычаг")) {
    if (list.includes("s") && !list.includes("ws")) list.push("ws");
    if (list.includes("athletics")) list.push("deceive");
  }
  if (list.some(k => /^ws(?=[+-]|$)/.test(k)) && owns(actor, "Ложный Клинок")) {
    list.push(list.find(k => k.startsWith("ws")).replace("ws", "deceive.ws"));
  }
  return list.map(test => {
    const [, key, alt, difficulty] = test.match(/^([a-zA-Z]+)(?:\.([a-z]+))?([+-]\d+)?$/);
    const skill = SKILLS_DEF[key], group = specs[key];
    const char = alt || skill?.char || group?.[2] || (key === "hypno" ? "wp" : key);
    const def = CHARACTERISTICS[char];
    let label = skill?.label || group?.[1] || (key === "hypno" ? "Гипно-Программирование" : def.label);
    if (alt) label += " (" + def.abbr + ")";
    let base = Number(chars?.[char]?.total);
    if (group) {
      const row = sys.groupSkills?.[group[0]]?.find(r => [fold(group[1]), key].includes(fold(r.spec || r.name)));
      base = row?.total != null ? base + row.total - chars?.[row.char || char]?.total : base - 20;
    } else if (skill) {
      const value = sys.skills?.[key]?.total;
      base += value != null ? value - chars?.[skill.char]?.total : -20;
    }
    if (rule === "ignoreDamage" && defending) base = Math.min(100, base + (chars?.wp?.charDamage || 0));
    const aura = rule === "aura" && defending ? -3 * (Number(sys.psyker?.rating) || 0) : 0;
    const late = key === "hypno" ? 10 * int(chaosState(actor).active("eight")) : 0;
    const mod = Number(difficulty || 0) - late + aura + (rule === "pr" ? 5 * Number(sys.psyker?.currentRating ?? sys.psyker?.rating ?? 0) : 0);
    const twice = key === "techUse" && owns(actor, "Догматикс");
    const fatigue = evaluateFatiguePenalty(actor, char).penalty || 0;
    label += " " + signed(mod) + (fatigue ? " · усталость " + signed(fatigue) : "");
    return { char, key, label, threshold: base + mod + fatigue, twice, spec: group?.[1] };
  });
}

// Сверяем каждое полное имя. Подстроки могут совпасть у разных правил.
export function contestPresets(item) {
  const parts = names(item);
  return tests.filter(([name]) => parts.includes(fold(name))).map(([name, left, right, rule]) => ({ name, left, right, rule }));
}

export function contestedResult(left, right, rule) {
  if (rule === "psy" && left.score <= 0) return { winner: "failed", degrees: 0 };
  const diff = left.score - right.score;
  // Стр. 25. Форсированное равенство успехов разрешается сравнением пределов.
  const [winner, loser] = diff > 0 ? [left, right] : [right, left];
  const forced = diff !== 0 && loser.supernatural && !winner.supernatural;
  const master = forced && winner.honoured && ["ws", "s"].includes(winner.char);
  if (!diff || (forced && !master)) {
    if (forced) return { winner: left.threshold === right.threshold ? "tie" : left.threshold > right.threshold ? "left" : "right",
      degrees: Number(left.threshold !== right.threshold), forced: true };
    if (left.threshold === right.threshold) return { winner: "tie", degrees: 0 };
    return { winner: left.threshold > right.threshold ? "left" : "right", degrees: 1 };
  }
  const degrees = rule === "safe" && left.score * right.score < 0 ? Math.max(left.score, right.score) : Math.abs(diff);
  return { winner: diff > 0 ? "left" : "right", degrees, ...(master ? { master: true } : {}) };
}
