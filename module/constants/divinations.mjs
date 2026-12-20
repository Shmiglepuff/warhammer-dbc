// module/constants/divinations.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Предсказания d100 (хоумрул «Адептус Тяпляпус» — 25 записей, 01–100).
//  Чистый листовой модуль без зависимостей, полностью тестируемый в Node.
// ════════════════════════════════════════════════════════════════════════════

const BASE_STATS = new Set(["ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel"]);

const D = (id, from, to, name, effectText, fx = {}) => ({
  id,
  from,
  to,
  range: from === to ? String(from).padStart(2, "0") : `${String(from).padStart(2, "0")}–${String(to).padStart(2, "0")}`,
  name,
  effectText,
  fx
});

export const DIVINATIONS = Object.freeze([
  D("div01", 1, 1,
    "Порча души одаривает плоть",
    "Сделайте бросок по таблице Даров один раз.",
    { traitNote: "Сделайте бросок по таблице Даров один раз." }),

  D("div02", 2, 5,
    "Верь своему страху",
    "P +5 и талант «Паранойя»",
    { chars: { per: 5 }, talents: ["Paranoia"] }),

  D("div03", 6, 9,
    "Смерть во имя истины есть награда",
    "Талант «Бесстрашный»",
    { talents: ["Fearless"] }),

  D("div04", 10, 13,
    "Боль приносит откровения",
    "Получив первый раз за бой Критическую Рану, бросьте 1к10. На 10, получив урон, игнорируйте критический эффект.",
    { traitNote: "Получив первый раз за бой Критическую Рану, бросьте 1к10. На 10, получив урон, игнорируйте критический эффект." }),

  D("div05", 14, 17,
    "Будь благом братьям и погибелью врагам",
    "Талант «Ненависть (любая)» и «Связи (повязанные с персонажем)»",
    {
      talents: ["Peer (повязанные с персонажем)"],
      customTalent: { base: "Hatred", label: "Ненависть", placeholder: "Напр.: Еретики, Ксеносы, Псайкеры…" }
    }),

  D("div06", 18, 21,
    "Мудрые учатся на чужих ошибках",
    "A или I +3; WS или BS −3.",
    { orUp: { stats: ["ag", "int"], amount: 3 }, orDown: { stats: ["ws", "bs"], amount: -3 } }),

  D("div07", 22, 25,
    "Убей врага прежде, чем он солжет",
    "«Быстрая Реакция» или «Молниеносные Рефлексы»",
    { talentChoice: ["Rapid Reaction", "Lightning Reflexes"] }),

  D("div08", 26, 29,
    "У истины тысяча граней",
    "P и I +3; первое получение очков порчи в сессию наделяет +1 очком порчи",
    { chars: { per: 3, int: 3 }, traitNote: "Первое получение очков порчи в сессию наделяет +1 дополнительным очком порчи." }),

  D("div09", 30, 33,
    "Раздумья сбивают с пути",
    "I -3, W +3",
    { chars: { int: -3, wp: 3 } }),

  D("div10", 34, 38,
    "Ложь порождает возмездие",
    "F или S +3; W или T -3",
    { orUp: { stats: ["fel", "s"], amount: 3 }, orDown: { stats: ["wp", "t"], amount: -3 } }),

  D("div11", 39, 43,
    "Разум без цели блуждает во тьме",
    "W или I +3",
    { orUp: { stats: ["wp", "int"], amount: 3 } }),

  D("div12", 44, 49,
    "Если цель важна, за неё стоит умереть",
    "T или W +3; F или S -3",
    { orUp: { stats: ["t", "wp"], amount: 3 }, orDown: { stats: ["fel", "s"], amount: -3 } }),

  D("div13", 50, 54,
    "Тёмные мечты лежат на темном сердце",
    "При бросках мутаций считайте Inf.b. на 1 выше",
    { traitNote: "При бросках мутаций считайте Inf.b. на 1 выше." }),

  D("div14", 55, 59,
    "Насилие решает всё",
    "WS или BS +3; I или F -3",
    { orUp: { stats: ["ws", "bs"], amount: 3 }, orDown: { stats: ["int", "fel"], amount: -3 } }),

  D("div15", 60, 63,
    "Невежество — удел слабых",
    "I +5; F -3",
    { chars: { int: 5, fel: -3 } }),

  D("div16", 64, 67,
    "Лишь безумные будут процветать",
    "W +3 и +3 очка порчи",
    { chars: { wp: 3 }, cor: 3 }),

  D("div17", 68, 71,
    "Подозрительный разум — здоровый разум",
    "Талант «Паранойя» и Фобия (−1)",
    { talents: ["Paranoia"], traitNote: "Фобия (−1) — уточните предмет фобии с ГМом." }),

  D("div18", 72, 75,
    "Страдание — безжалостный учитель",
    "Первый раз за время игровой сессии когда он получает урон, он получает бонус +20 к следующей проверке до конца своего следующего хода.",
    { traitNote: "Первый раз за игровую сессию, когда персонаж получает урон, он получает бонус +20 к следующей проверке до конца своего следующего хода." }),

  D("div19", 76, 79,
    "Есть лишь один истинный страх — умереть, подведя Богов",
    "+5 Ран и +5 T",
    { wounds: 5, chars: { t: 5 } }),

  D("div20", 80, 83,
    "Лишь со смертью завершается служение",
    "Первый раз за время игровой сессии, когда персонаж получает очки Усталости, уменьшите их количество на 1 (до минимума 0).",
    { traitNote: "Первый раз за игровую сессию, когда персонаж получает очки Усталости, уменьшите их количество на 1 (до минимума 0)." }),

  D("div21", 84, 87,
    "Невинность есть иллюзия",
    "I +5 и «Аналитический Взгляд»",
    { chars: { int: 5 }, talents: ["Analytical Eye"] }),

  D("div22", 88, 91,
    "Ты рожден для войны",
    "WS, BS, S, T или A +3; I или F −3",
    { orUp: { stats: ["ws", "bs", "s", "t", "ag"], amount: 3 }, orDown: { stats: ["int", "fel"], amount: -3 } }),

  D("div23", 92, 95,
    "Ничто не заменит веру",
    "W +3, «Идолопоклонник»",
    { chars: { wp: 3 }, talents: ["Idolater"] }),

  D("div24", 96, 99,
    "Даже не имеющий ничего может отдать свою жизнь",
    "Когда персонаж сжигает Inf для Чудесного Спасения, бросьте 1к10. При результате 10, он выживает, но не снижает свой Inf",
    { traitNote: "Когда персонаж сжигает Inf для Чудесного Спасения, бросьте 1к10. При результате 10 он выживает, не снижая свой Inf." }),

  D("div25", 100, 100,
    "Не спрашивай почему ты служишь. Спрашивай как",
    "Получите дополнительное Очко Бесчестья",
    { infPoint: 1, traitNote: "+1 дополнительное Очко Бесчестья / Судьбы (Предсказание 100)." })
]);

/** Найти Предсказание по результату броска d100 (1..100). */
export function divinationByRoll(d100) {
  const r = Number(d100);
  if (!Number.isFinite(r) || r < 1 || r > 100) return null;
  return DIVINATIONS.find(d => r >= d.from && r <= d.to) || null;
}

/** Найти Предсказание по стабильному id ("div01".."div25"). */
export function divinationById(id) {
  if (!id) return null;
  return DIVINATIONS.find(d => d.id === String(id)) || null;
}

/**
 * Чистый расчёт эффектов выбранного Предсказания.
 * @param {string|{id?:string, roll?:number, up?:string, down?:string, talent?:string}|null} pick
 */
export function resolveDivinationEffects(pick) {
  const empty = {
    entry: null,
    chars: {},
    wounds: 0,
    cor: 0,
    infPoint: 0,
    talents: [],
    notes: [],
    traitNote: "",
    unresolved: [],
    summaryText: ""
  };
  if (!pick) return empty;
  const obj = typeof pick === "string" ? { id: pick } : pick;
  const entry = obj.id ? divinationById(obj.id) : (obj.roll ? divinationByRoll(obj.roll) : null);
  if (!entry) return empty;

  const fx = entry.fx || {};
  const chars = {};
  const addChar = (k, v) => {
    if (!BASE_STATS.has(k) || !v) return;
    chars[k] = (chars[k] || 0) + v;
  };

  if (fx.chars) {
    for (const [k, v] of Object.entries(fx.chars)) addChar(k, Number(v) || 0);
  }

  const wounds = Number(fx.wounds) || 0;
  const cor = Number(fx.cor) || 0;
  const infPoint = Number(fx.infPoint) || 0;
  const talents = Array.isArray(fx.talents) ? [...fx.talents] : [];
  const traitNote = String(fx.traitNote || "");
  const notes = traitNote ? [traitNote] : [];
  const unresolved = [];

  if (fx.orUp) {
    const allowed = fx.orUp.stats || [];
    const amt = Math.abs(Number(fx.orUp.amount) || 0);
    if (obj.up && allowed.includes(obj.up)) {
      addChar(obj.up, amt);
    } else {
      unresolved.push({ id: entry.id, name: entry.name, field: "up", reason: `выберите характеристику для +${amt}` });
    }
  }

  if (fx.orDown) {
    const allowed = fx.orDown.stats || [];
    const amt = -Math.abs(Number(fx.orDown.amount) || 0);
    if (obj.down && allowed.includes(obj.down)) {
      addChar(obj.down, amt);
    } else {
      unresolved.push({ id: entry.id, name: entry.name, field: "down", reason: `выберите характеристику для −${Math.abs(amt)}` });
    }
  }

  if (Array.isArray(fx.talentChoice) && fx.talentChoice.length) {
    if (obj.talent && fx.talentChoice.includes(obj.talent)) {
      talents.push(obj.talent);
    } else {
      unresolved.push({ id: entry.id, name: entry.name, field: "talent", reason: "выберите талант" });
    }
  }

  if (fx.customTalent?.base) {
    const spec = String(obj.customSpec || "").trim();
    talents.push(spec ? `${fx.customTalent.base} (${spec})` : `${fx.customTalent.base} (любая)`);
    if (!spec) {
      unresolved.push({ id: entry.id, name: entry.name, field: "customSpec", reason: `укажите специализацию для «${fx.customTalent.label || fx.customTalent.base}»` });
    }
  }

  for (const k of Object.keys(chars)) {
    if (!chars[k]) delete chars[k];
  }

  const rollPrefix = obj.roll ? `[${String(obj.roll).padStart(2, "0")}] ` : "";
  const summaryText = `${rollPrefix}${entry.name} — ${entry.effectText}`;

  return {
    entry,
    chars,
    wounds,
    cor,
    infPoint,
    talents,
    notes,
    traitNote,
    unresolved,
    summaryText
  };
}
