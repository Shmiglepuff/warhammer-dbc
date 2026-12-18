// module/constants/command.mjs
// ═════════════════════════════════════════════════════════════════════════════
//  КОМАНДОВАНИЕ (DoomBC Corebook, стр. 51–52) + таланты группы «Лидерство»
//  (стр. 89–90) + Дрессировка (стр. 52) + Контроль Орды (стр. 54).
//  Чистая логика без зависимостей от DOM/Foundry — покрыта юнит-тестами.
// ═════════════════════════════════════════════════════════════════════════════

import { SKILL_RANKS } from "./characteristics.mjs";
import { resolveActorPowerArmour } from "./power-armour-history.mjs";

/** Роли командующего (стр. 51–52). */
export const COMMAND_ROLES = {
  commander: {
    key: "commander", label: "Командир",
    hint: "Полный бонус/штраф Слаженности, раздаёт Командное Присутствие, может отдавать приказы подчинения (Command vs W)."
  },
  coordinator: {
    key: "coordinator", label: "Координатор",
    hint: "½ Слаженности (окр. ▲) при плюсе или ×2 при минусе; без Командного Присутствия и Героического Конца; не теряет командование от провала Морали."
  },
  tamer: {
    key: "tamer", label: "Дрессировщик",
    hint: "Управление животными через Survival (P); лимит P.b; лимит Успехов = 2 + ранги Awareness и Survival выше +0; без Детальных Команд, Брифинга, Подвига и талантов Лидерства."
  }
};

/** Таблица Риска Командира (стр. 51). maxDos = null означает «Нет ограничения». */
export const RISK_LEVELS = [
  { level: 1, maxDos: 3,    short: "Вне поля боя",     desc: "Командир не на поле боя и передаёт приказы вокс-связью, телепатией и т.п." },
  { level: 2, maxDos: 5,    short: "Глубокий тыл",     desc: "На поле боя, но в глубоком тылу (вне угрозы атак в ближайший Раунд)." },
  { level: 3, maxDos: 7,    short: "Позади строя",     desc: "На поле боя, но больше половины подчинённых находятся в большей опасности." },
  { level: 4, maxDos: 10,   short: "Ближний тыл",      desc: "На поле боя, не в самой гуще; часть подчинённых в большей опасности." },
  { level: 5, maxDos: null, short: "Передовая",        desc: "На самой передовой, принимая на себя максимальный риск (без лимита Успехов)." }
];

/** Три эффекта Командного Присутствия (стр. 52, Свободное действие Command(F)+0). */
export const COMMAND_PRESENCES = {
  extreme: {
    key: "extreme", num: 1, label: "Экстремальный Урон",
    short: "Подчинённые наносят Экстремальный Урон",
    hordeAllowed: true,
    desc: "Подчинённые (включая рядовых NPC и Орды), не способные наносить Экстремальный Урон ранее, получают эту способность."
  },
  concentrate: {
    key: "concentrate", num: 2, label: "Концентрация огня/ударов",
    short: "3 бойца → 1 атака (−20 Избегание, +2d10 урона)",
    hordeAllowed: false,
    desc: "За каждые 3 подчинённых с одинаковым оружием — 1 атака по мин. WS/BS в самый поздний ход: −20 на Избегания цели и +2 кубика урона."
  },
  willpower: {
    key: "willpower", num: 3, label: "Воля Командира",
    short: "Подчинённые используют W Командира/Лидера в тестах Морали",
    hordeAllowed: true,
    desc: "Подчинённые (и Орды) могут использовать значение W Командира (или делегированного Лидера) в тестах Морали."
  }
};

/** Категории для «Общей Команды» (стр. 52). */
export const GENERAL_COMMAND_TYPES = [
  { key: "attack",     label: "Атаки (WS / BS)" },
  { key: "evade",      label: "Избегания (Уклонение / Парирование)" },
  { key: "awareness",  label: "Внимательность и поиск (Awareness / Scrutiny)" },
  { key: "movement",   label: "Движение и ландшафт (Athletics / Acrobatics / Operate)" },
  { key: "stealth",    label: "Скрытность и засада (Stealth)" },
  { key: "custom",     label: "Особый вид тестов (указать вручную)" }
];

/** Короткие Команды (стр. 52, Полудействие Command(F)+0, до след. хода Командира). */
export const SHORT_COMMANDS = {
  inspire: {
    key: "inspire", num: 1, label: "Воодушевление", mult: 1,
    short: "+(Успехи × 1) на все применимые тесты",
    worksOnMoraleBroken: false,
    desc: "Все подчинённые получают бонус +(Успехи×1) на все применимые тесты."
  },
  general: {
    key: "general", num: 2, label: "Общая Команда", mult: 3,
    short: "+(Успехи × 3) на один вид тестов",
    worksOnMoraleBroken: false,
    desc: "Все подчинённые получают бонус +(Успехи×3) на выбранный вид тестов (атаки, избегания, внимательность, трудный ландшафт и т.п.)."
  },
  personal: {
    key: "personal", num: 3, label: "Личная Команда", mult: 5,
    short: "+(Успехи × 5) одному подчинённому",
    worksOnMoraleBroken: false,
    desc: "Один выбранный подчинённый получает бонус +(Успехи×5) на все тесты по выполнению этой команды."
  },
  morale: {
    key: "morale", num: 4, label: "Укрепление Морали", mult: 5,
    short: "+(Успехи × 5) Мораль + сброс Подавления/Шока",
    worksOnMoraleBroken: true,
    desc: "Все подчинённые получают +(Успехи×5) на тесты Морали и могут сбрасывать Подавление/Шок в начале и в конце своего Хода. Действует и на сломленных Моралью."
  }
};

/** 11 канонических талантов для Детальной Команды «Особая Тактика» (стр. 52). */
export const SPECIAL_TACTICS_TALENTS = [
  { key: "Bayonet Charge",  label: "Bayonet Charge / Штыковая Атака" },
  { key: "Berserk Charge",  label: "Berserk Charge / Безумный Натиск" },
  { key: "Covering Fire",   label: "Covering Fire / Огонь на Прикрытие" },
  { key: "Double Team",     label: "Double Team / Вдвоём на Одного" },
  { key: "Friendly Fire",   label: "Friendly Fire / Огонь по Своим" },
  { key: "Hip Shooting",    label: "Hip Shooting / Стрельба от Бедра" },
  { key: "Leap Up",         label: "Leap Up / Вскочить" },
  { key: "On This Mark",    label: "On This Mark / По Моей Команде" },
  { key: "Rapid Reload",    label: "Rapid Reload / Быстрая Перезарядка" },
  { key: "Target Selection",label: "Target Selection / Выбор Цели" },
  { key: "Takedown",        label: "Takedown / Оглушающий Удар" }
];

/** Детальные Команды (стр. 52, Полное действие Command(F)+0, трата Успехов). */
export const DETAILED_COMMANDS = {
  courage: {
    key: "courage", label: "Храбрость", cost: 1, variable: false, worksOnMoraleBroken: true,
    short: "Авто-выход из Подавления/Шока/Горения + переброс Морали",
    desc: "Подчинённые автоматически выходят из Подавления, Шока и паники Горения, и перебрасывают проваленные тесты Морали до след. хода командира."
  },
  rally: {
    key: "rally", label: "Сплочение", cost: 2, variable: false, worksOnMoraleBroken: false,
    short: "+5 к Слаженности (если ниже стартовой)",
    desc: "Если текущая Слаженность ниже стартовой на миссию, отряд получает +5 к Слаженности (только в бою/опасности)."
  },
  volley: {
    key: "volley", label: "Залповый Огонь", cost: 2, variable: false, worksOnMoraleBroken: false,
    short: "Доп. полудействие на Прицеливание + Подавление цели",
    desc: "Подчинённые получают доп. полудействие только на Прицеливание (стрелковое, не метательное). Цель проходит Подавление +20 при 3+ стрелках (−5 за каждые +3)."
  },
  cover: {
    key: "cover", label: "Прикрытие", cost: 3, variable: true, worksOnMoraleBroken: false,
    short: "+(потрач. Усп. × 3) к Избеганиям, Парирование +1 Размер, обмен Реакциями в 3 м",
    desc: "Бонус к Избеганиям = Успехи×3, Парирование врагов на +1 Размер больше, обмен Реакциями/Отскоком с подчинёнными в 3 м."
  },
  onslaught: {
    key: "onslaught", label: "Синхронный Натиск", cost: 3, variable: false, worksOnMoraleBroken: false,
    short: "Свободное Давление после рукопашной (+10 за каждого соратника)",
    desc: "Подчинённые в базовом контакте с соратником могут после рукопашной провести Давление свободным действием с +10 за каждого соратника."
  },
  tactics: {
    key: "tactics", label: "Особая Тактика", cost: 4, variable: false, worksOnMoraleBroken: false,
    short: "Выдаёт отряду 1 из 11 боевых талантов",
    desc: "Подчинённые получают выбранный талант из канонического списка (стр. 52) до след. хода командира."
  }
};

/** Все 21 талант группы «Лидерство» (стр. 89–90) для авто-детекции и подсказок. */
export const LEADERSHIP_TALENTS = [
  { key: "airOfAuthority",     re: /\bAir of Authority\b|Аура Власти/i,             tier: 1, label: "Air of Authority / Аура Власти",          summary: "×10 подчинённых (F.b×20); +10 Лояльности миньонам-людям" },
  { key: "battleSigns",        re: /\bBattle Signs\b|Боевые Жесты/i,                tier: 1, label: "Battle Signs / Боевые Жесты",              summary: "Беззвучные Короткие Команды жестами (1/Раунд в поле зрения)" },
  { key: "fieldExecution",     re: /\bField Execution\b|Полевая Казнь/i,            tier: 1, label: "Field Execution / Полевая Казнь",          summary: "Intimidate vs W и казнь сломленного → остальные сбрасывают Шок/Подавление/панику" },
  { key: "radiantPresence",    re: /\bRadiant Presence\b|Блистательное Присутствие/i, tier: 1, label: "Radiant Presence / Блистательное Присутствие", summary: "+10 на тесты Морали союзникам, видящим/слышащим персонажа" },
  { key: "rally",              re: /^Rally\b|(?<![а-яёa-z0-9_])Сплотить(?=$|[^а-яёa-z0-9_])/i, tier: 1, label: "Rally / Сплотить",                         summary: "За Реакцию при Риск 3+ тест Command(W)+0 отменяет потерю Слаженности" },
  { key: "rancor",             re: /\bRancor\b|Злопамятность/i,                     tier: 1, label: "Rancor / Злопамятность",                   summary: "+10 на Команды и +1 к Max.У против Ненавистных врагов" },
  { key: "warChant",           re: /\bWar Chant\b|Боевая Песнь/i,                   tier: 1, label: "War Chant / Боевая Песнь",                 summary: "Все 3 Присутствия (W.b×2 / ×20), переброс Морали, +1 Усп. поющим, +3/поющий к Intimidate" },
  { key: "backToBack",         re: /\bBack to Back\b|Спиной к Спине/i,              tier: 2, label: "Back to Back / Спиной к Спине",            summary: "При успешной Команде даёт Fanatic себе и до ⌈F.b/2⌉ подчинённым" },
  { key: "bravado",            re: /\bBravado\b|Бравада/i,                          tier: 2, label: "Bravado / Бравада",                        summary: "Считает свой Риск на +1 выше реального (если Риск > 1)" },
  { key: "camaraderie",        re: /\bCamaraderie\b|Дружество/i,                    tier: 2, label: "Camaraderie / Дружество",                  summary: "Поднимает стартовую Слаженность отряда минимум до +20" },
  { key: "dutyAboveAll",       re: /\bDuty Above All\b|Долг Превыше Всего/i,        tier: 2, label: "Duty Above All / Долг Превыше Всего",      summary: "Внутренние конфликты в отряде не понижают Слаженность" },
  { key: "eloquence",          re: /\bEloquence\b|Красноречие/i,                    tier: 2, label: "Eloquence / Красноречие",                  summary: "+5/+10/+15 на Команды от Linguistics (+10/+20/+30); на +30 ещё +1 к Max.У" },
  { key: "ironDiscipline",     re: /\bIron Discipline\b|Железная Дисциплина/i,      tier: 2, label: "Iron Discipline / Железная Дисциплина",    summary: "Подчинённые перебрасывают проваленные тесты Морали (даже вдали от командира)" },
  { key: "livingLegend",       re: /\bLiving Legend\b|Живая Легенда/i,              tier: 2, label: "Living Legend / Живая Легенда",            summary: "Использует Inf вместо F в механиках командования и лидерства" },
  { key: "protege",            re: /\bProt[eé]g[eé]\b|Протеже/i,                    tier: 2, label: "Protege / Протеже",                        summary: "Личная Команда любимчику свободным действием (−30 на команды остальным до конца боя)" },
  { key: "adjutant",           re: /\bAdjutant\b|Адъютант/i,                        tier: 3, label: "Adjutant / Адъютант",                     summary: "Даёт своему Командиру ⌈I.b/2⌉ перебросов Command за бой и переброс Lore" },
  { key: "bringItDown",        re: /\bBring It Down!?\b|Валите Это/i,               tier: 3, label: "Bring It Down! / Валите Это!",             summary: "Уменьшает бонус попадания Короткой Команды по Размер 2+ на −20 ради +1d10 урона (кратно)" },
  { key: "frontlineCommander", re: /\bFrontline Commander\b|Фронтовой Командир/i,   tier: 3, label: "Frontline Commander / Фронтовой Командир", summary: "Переброс Command на острие; в рукопашной: 1 Короткая свободно или 1 Детальная за полудействие" },
  { key: "fanOut",             re: /\bFan Out!?\b|Разбежаться/i,                    tier: 3, label: "Fan Out! / Разбежаться!",                  summary: "После Инициативы тест Command(P)+0 даёт Reposition до Успехи союзникам" },
  { key: "intoTheJaws",        re: /\bInto the Jaws of Hell\b|В Самое Пекло/i,      tier: 3, label: "Into the Jaws of Hell / В Самое Пекло",    summary: "Подчинённые рядом с командиром автоматически проходят тесты Морали" },
  { key: "voiceOfGod",         re: /\bVoice of God\b|Глас Божий/i,                  tier: 3, label: "Voice of God / Глас Божий",                summary: "До ⌈Inf.b/2⌉ раз за бой при Риск 4+ Личная Команда даёт временное ОБ" }
];

// ── Вспомогательные функции извлечения статов и талантов актёра ──────────────

export function charTotal(actor, key) {
  const c = actor?.system?.characteristics?.[key];
  return Number(c?.total ?? c?.value ?? c?.base ?? 0) || 0;
}

export function charBonus(actor, key) {
  const c = actor?.system?.characteristics?.[key];
  if (c?.bonus !== undefined && c?.bonus !== null) return Number(c.bonus) || 0;
  return Math.floor(charTotal(actor, key) / 10);
}

/** Бонус ранга навыка (+0/+10/+20/+30 или −20 за неизученный). */
export function skillRankMod(actor, skillKey) {
  const s = actor?.system?.skills?.[skillKey];
  if (!s) return -20;
  if (typeof s.rank === "string" && SKILL_RANKS[s.rank]) return SKILL_RANKS[s.rank].bonus;
  if (Number.isFinite(Number(s.bonus))) return Number(s.bonus);
  return -20;
}

/** Количество ступеней продвижения выше +0 (0..3) для простого или группового навыка. */
export function skillAdvancesAboveZero(actor, skillKey) {
  const grp = actor?.system?.groupSkills?.[skillKey];
  const s = (Array.isArray(grp) && grp.length) ? grp : (actor?.system?.skills?.[skillKey] ?? grp);
  if (!s) return 0;
  const rankSteps = (r) => {
    const b = SKILL_RANKS[r]?.bonus;
    return (Number.isFinite(b) && b > 0) ? Math.floor(b / 10) : 0;
  };
  if (Array.isArray(s)) {
    let best = 0;
    for (const entry of s) best = Math.max(best, rankSteps(entry?.rank));
    return best;
  }
  return rankSteps(s.rank);
}

/** Авто-детекция всех талантов группы «Лидерство» у актёра. */
export function detectLeadershipTalents(actor) {
  const found = {};
  const list = [];
  const items = actor?.items ? [...actor.items] : [];
  for (const t of LEADERSHIP_TALENTS) {
    const hit = items.some(i => (i.type === "talent" || i.type === "trait") && t.re.test(String(i.name || "")));
    found[t.key] = hit;
    if (hit) list.push(t);
  }
  return { flags: found, list };
}

/** Эффективная характеристика командования: F (или Inf при Living Legend, если выше, или P для Дрессировки). */
export function commandPrimaryChar(actor, role = "commander", useLivingLegend = true) {
  if (role === "tamer") return { key: "per", abbr: "P", total: charTotal(actor, "per"), bonus: charBonus(actor, "per") };
  const t = detectLeadershipTalents(actor).flags;
  const fTot = charTotal(actor, "fel");
  const infTot = charTotal(actor, "inf");
  if (useLivingLegend && t.livingLegend && infTot > fTot) {
    return { key: "inf", abbr: "Inf", total: infTot, bonus: charBonus(actor, "inf"), viaLivingLegend: true };
  }
  return { key: "fel", abbr: "F", total: fTot, bonus: charBonus(actor, "fel"), viaLivingLegend: false };
}

/** Базовый порог теста Командования (Command(F)+0 или Survival(P)+0 для Дрессировки) без Слаженности. */
export function commandBaseThreshold(actor, { role = "commander", charOverride = "", featMode = false, useLivingLegend = true } = {}) {
  const skillKey = role === "tamer" ? "survival" : "command";
  let rMod = skillRankMod(actor, skillKey);
  // Подвиг (стр. 52): Лидер считается имеющим Command+0, даже если навык не изучен.
  if (featMode && rMod < 0) rMod = 0;
  const prim = charOverride
    ? { key: charOverride, abbr: charOverride.toUpperCase(), total: charTotal(actor, charOverride), bonus: charBonus(actor, charOverride) }
    : commandPrimaryChar(actor, role, useLivingLegend);
  return {
    skillKey,
    charKey: prim.key,
    charAbbr: prim.abbr,
    charVal: prim.total,
    rankMod: rMod,
    base: prim.total + rMod,
    viaLivingLegend: !!prim.viaLivingLegend
  };
}

/** Максимум подчинённых (стр. 51–52, 89 + Кибернетическая Кора ×I.b для машин). */
export function subordinateCap(actor, { role = "commander", warChant = false, machinesOnly = false } = {}) {
  if (!actor) return 0;
  if (role === "tamer") return Math.max(0, charBonus(actor, "per"));
  const t = detectLeadershipTalents(actor).flags;
  const mult = t.airOfAuthority ? 20 : 2;
  let baseCap;
  if (warChant && t.warChant) {
    baseCap = Math.max(0, charBonus(actor, "wp") * mult);
  } else {
    const prim = commandPrimaryChar(actor, role);
    baseCap = Math.max(0, prim.bonus * mult);
  }
  if (machinesOnly) {
    const items = actor?.items ? [...actor.items] : [];
    const hasCybCortex = items.some(i =>
      (i.type === "implant" || i.type === "cybernetic")
      && (typeof i.getFlag === "function" ? i.getFlag("warhammer-dbc", "installed") : i.flags?.["warhammer-dbc"]?.installed)
      && /Cybernetica\s+Cortex|Кибернетическ[а-яё]*\s+Кора/i.test(String(i.name || ""))
    );
    if (hasCybCortex) baseCap *= Math.max(1, charBonus(actor, "int"));
  }
  return baseCap;
}

/** Максимум одновременных командиров/координаторов на одного подчинённого: ⌊P.b / 2⌋ (стр. 51). */
export function maxCommandersFor(actor) {
  return Math.max(0, Math.floor(charBonus(actor, "per") / 2));
}

/** Модификатор Слаженности с учётом роли (стр. 51). */
export function effectiveCohesionMod(cohesion, role = "commander") {
  const c = clampCohesion(cohesion);
  if (role === "coordinator") return c >= 0 ? Math.ceil(c / 2) : c * 2;
  return c;
}

/** Ограничение Слаженности в миссии: −40 .. +40 (стр. 51). */
export function clampCohesion(v) {
  return Math.max(-40, Math.min(40, Number(v) || 0));
}

/** Стартовая Слаженность на миссию: −30 .. +30 (с Camaraderie минимум +20). */
export function clampStartCohesion(v, hasCamaraderie = false) {
  const base = Math.max(-30, Math.min(30, Number(v) || 0));
  return hasCamaraderie ? Math.max(20, base) : base;
}

/** Расчёт эффективного Риска и потолка Успехов (стр. 51–52, 89–90 + хоумрул «Снятый шлем»). */
export function resolveRiskCap(actor, { role = "commander", risk = 3, rancor = false, useEloquence = false, helmetlessEnabled } = {}) {
  if (role === "tamer") {
    const awAdv = skillAdvancesAboveZero(actor, "awareness");
    const svAdv = skillAdvancesAboveZero(actor, "survival");
    return {
      effectiveRisk: null,
      maxDos: 2 + awAdv + svAdv,
      testBonus: 0,
      notes: [`Дрессировка: лимит Успехов = 2 + ${awAdv} (Awareness) + ${svAdv} (Survival) = ${2 + awAdv + svAdv}`]
    };
  }
  const t = actor ? detectLeadershipTalents(actor).flags : {};
  const baseRisk = Math.max(1, Math.min(5, Number(risk) || 3));
  let effRisk = baseRisk;
  const notes = [];
  if (t.bravado && effRisk > 1 && effRisk < 5) {
    effRisk += 1;
    notes.push(`Бравада: Риск ${risk} → ${effRisk}`);
  }
  const pa = actor ? resolveActorPowerArmour(actor, { helmetlessEnabled }) : null;
  if (pa?.powerHelmetOff && baseRisk >= 2) {
    if (effRisk < 5) effRisk += 1;
    notes.push("Снятый шлем (+1 Риск)");
  }
  // Хоральная Траллсеть (с активной Короной Маршала): Риск командования всегда не ниже 4
  if (actor) {
    const items = actor?.items ? [...actor.items] : [];
    const isInst = i => (i.type === "implant" || i.type === "cybernetic")
      && (typeof i.getFlag === "function" ? i.getFlag("warhammer-dbc", "installed") : i.flags?.["warhammer-dbc"]?.installed);
    const hasThrallnet = items.some(i => isInst(i) && /Cantic\s+Thrallnet|Хоральн[а-яё]*\s+Траллсеть/i.test(String(i.name || "")));
    const hasCrown = items.some(i => (isInst(i) || i.type === "trait" || i.type === "talent")
      && /Marshal['’]?s?\s+Crown|Корона\s+Маршала/i.test(String(i.name || "")));
    if (hasThrallnet && hasCrown && effRisk < 4) {
      effRisk = 4;
      notes.push("Хоральная Траллсеть: Риск ≥ 4");
    }
  }
  const row = RISK_LEVELS.find(r => r.level === effRisk) || RISK_LEVELS[2];
  let maxDos = row.maxDos; // null = без лимита
  let testBonus = 0;

  if (rancor && t.rancor) {
    testBonus += 10;
    if (maxDos !== null) maxDos += 1;
    notes.push("Злопамятность: +10 и +1 Max.У");
  }
  if (useEloquence && t.eloquence) {
    const lingAdv = skillAdvancesAboveZero(actor, "linguistics");
    if (lingAdv >= 1) {
      const b = lingAdv * 5;
      testBonus += b;
      if (lingAdv >= 3 && maxDos !== null) maxDos += 1;
      notes.push(`Красноречие: +${b}${lingAdv >= 3 ? " и +1 Max.У" : ""}`);
    }
  }
  return { effectiveRisk: effRisk, maxDos, testBonus, notes };
}

/**
 * Суммарный модификатор Слаженности отряда от особенностей силовой брони Астартес
 * («Руководи с передовой» +15 [складывается], «Кровь брата» +10, «Непобедимый» −10).
 */
export function powerArmourCohesionMod(actors = [], opts = {}) {
  const seen = new Set();
  const breakdown = [];
  let total = 0;
  for (const actor of (actors || [])) {
    if (!actor) continue;
    const key = actor.id ?? actor._id ?? actor;
    if (seen.has(key)) continue;
    seen.add(key);
    const pa = resolveActorPowerArmour(actor, opts);
    if (!pa.historiesEnabled || !pa.cohesionMod) continue;
    total += pa.cohesionMod;
    const sources = pa.entries
      .filter(e => e.id === "lead_from_front" || e.id === "blood_of_brother" || e.id === "unvanquished")
      .map(e => e.name);
    breakdown.push({
      actorId: actor.id ?? actor._id ?? "",
      actorName: actor.name || "",
      mod: pa.cohesionMod,
      sources
    });
  }
  return { total, breakdown };
}

/** Применить потолок Успехов от Риска (или Дрессировки), +1 после потолка для поющих Боевую Песнь. */
export function applyRiskCap(rawDos, maxDos, extraAfterCap = 0) {
  const d = Math.max(0, Number(rawDos) || 0);
  if (d <= 0) return 0;
  const capped = (maxDos === null || maxDos === undefined) ? d : Math.min(d, maxDos);
  return capped + Math.max(0, Number(extraAfterCap) || 0);
}

/** Расчёт бонуса Короткой Команды по типу и Успехам (стр. 52). */
export function shortCommandBonus(kind, dos) {
  const def = SHORT_COMMANDS[kind];
  if (!def) return 0;
  return Math.max(0, Number(dos) || 0) * def.mult;
}

/** Залповый Огонь (стр. 52): модификатор теста Подавления цели по числу стрелков (3+ → +20, −5 за каждые +3). */
export function volleyPinningMod(shootersCount) {
  const n = Math.max(0, Number(shootersCount) || 0);
  if (n < 3) return null;
  const extraTriples = Math.floor((n - 3) / 3);
  return 20 - extraTriples * 5;
}

/**
 * Валидация набора Детальных Команд против полученных Успехов (стр. 52).
 * picks: { courage?: bool, rally?: bool, volley?: bool, cover?: number(0 или 3+), onslaught?: bool, tactics?: string }
 */
export function validateDetailedPicks(picks = {}, availableDos = 0) {
  let spent = 0;
  const chosen = [];
  if (picks.courage) { spent += 1; chosen.push({ key: "courage", cost: 1, label: "Храбрость" }); }
  if (picks.rally)   { spent += 2; chosen.push({ key: "rally", cost: 2, label: "Сплочение (+5 Слаженности)" }); }
  if (picks.volley)  { spent += 2; chosen.push({ key: "volley", cost: 2, label: "Залповый Огонь" }); }
  const coverDos = Math.max(0, Number(picks.cover) || 0);
  if (coverDos >= 3) { spent += coverDos; chosen.push({ key: "cover", cost: coverDos, bonus: coverDos * 3, label: `Прикрытие (+${coverDos * 3} Избегания)` }); }
  if (picks.onslaught) { spent += 3; chosen.push({ key: "onslaught", cost: 3, label: "Синхронный Натиск" }); }
  if (picks.tactics) { spent += 4; chosen.push({ key: "tactics", cost: 4, talent: picks.tactics, label: `Особая Тактика (${picks.tactics})` }); }
  const avail = Math.max(0, Number(availableDos) || 0);
  return { ok: spent <= avail && chosen.length > 0, spent, remaining: avail - spent, chosen };
}

/** Заряды Брифинга (стр. 52): каждый Успех даёт 1 ход Короткой Команды с ⌊I.b / 2⌋ Успехов. */
export function briefingResult(commander, combinedDos) {
  const charges = Math.max(0, Number(combinedDos) || 0);
  const dosPerCharge = Math.max(1, Math.floor(charBonus(commander, "int") / 2));
  return { charges, dosPerCharge };
}

/**
 * Перевод «Валите Это!» (Bring It Down!, стр. 90): каждые −20 к попаданию → +1d10 урона по цели Размер 2+.
 */
export function bringItDownConversion(hitBonus, steps = 1, targetSize = 2) {
  const b = Math.max(0, Number(hitBonus) || 0);
  if ((Number(targetSize) || 0) < 2) return { hitBonus: b, extraDice: 0, usedSteps: 0 };
  const maxSteps = Math.floor(b / 20);
  const used = Math.max(0, Math.min(maxSteps, Number(steps) || 0));
  return { hitBonus: b - used * 20, extraDice: used, usedSteps: used };
}

/** Макс. число перебросов от Адъютантов (⌈I.b/2⌉ наибольшего Адъютанта, стр. 90). */
export function adjutantRerollLimit(adjutantActors = []) {
  let best = 0;
  for (const a of adjutantActors) {
    if (!a) continue;
    if (!detectLeadershipTalents(a).flags.adjutant) continue;
    best = Math.max(best, Math.ceil(charBonus(a, "int") / 2));
  }
  return best;
}

/** Макс. зарядов «Глас Божий» за бой: ⌈Inf.b/2⌉ (стр. 90). */
export function voiceOfGodLimit(commander) {
  if (!commander || !detectLeadershipTalents(commander).flags.voiceOfGod) return 0;
  return Math.max(1, Math.ceil(charBonus(commander, "inf") / 2));
}

/**
 * Сводный расчёт активных бонусов Командования для подчинённого актёра.
 * squads — массив записей отрядов; actor — проверяемый подчинённый;
 * ctx: { kind: "attack"|"evade"|"morale"|"skill"|"char", skillKey?, charKey?, category?, isPsyOrTech?, isSocial?, isLongAction? }
 * Возвращает агрегированные бонусы (не складывает несколько Коротких Команд — берёт максимум, стр. 52).
 */
export function evaluateSubordinateCommand(squads = [], actor, ctx = {}, actorResolver = () => null) {
  const empty = {
    bonus: 0, bonusSource: "",
    moraleBonus: 0, moraleSources: [],
    evadeBonus: 0, evadeSources: [],
    presence: { active: false, extreme: false, concentrate: false, willpower: false, commanderW: 0, commanderName: "" },
    moraleAutoPass: false, moraleReroll: false, moraleRecoveryBothEnds: false,
    extraAimHalf: false, parrySizeBonus: 0, coverReactionShare: false,
    syncOnslaught: false, grantedTalent: "",
    bringItDownAvailable: false, bringItDownSourceBonus: 0,
    warChantSinging: false, voiceOfGodIp: false,
    activeCommands: [], notes: []
  };
  if (!actor || !Array.isArray(squads) || !squads.length) return empty;

  const isHorde = actor.type === "horde";
  const maxCmds = isHorde ? 1 : maxCommandersFor(actor);
  const matching = [];

  for (const sq of squads) {
    if (!sq || !Array.isArray(sq.members)) continue;
    const mem = sq.members.find(m => m.actorId === actor.id);
    if (!mem) continue;
    const commander = actorResolver(sq.commanderId);
    const leader = sq.leaderId ? actorResolver(sq.leaderId) : null;
    matching.push({ sq, mem, commander, leader });
  }
  if (!matching.length) return empty;

  // Ограничение «Несколько Командиров»: не больше ⌊P.b / 2⌋ одновременно (если P.b < 2 — разрешаем 1, иначе 0 сломает новичков? Нет, в корбуке: «несколько — не больше ½P.b», но 1 командир доступен любому персонажу!).
  const effectiveCap = Math.max(1, maxCmds);
  const activePairs = matching.slice(0, effectiveCap);
  const res = structuredClone(empty);
  const shortEligible = !ctx.isPsyOrTech && !ctx.isLongAction && (!ctx.isSocial || ctx.kind === "morale");

  for (const { sq, mem, commander, leader } of activePairs) {
    const cmdTal = commander ? detectLeadershipTalents(commander).flags : {};
    const ldrTal = leader ? detectLeadershipTalents(leader).flags : {};
    const hasTal = (k) => !!(cmdTal[k] || ldrTal[k]);
    const moraleBroken = !!mem.moraleBroken;
    // Игрок, не признавший авторитет Командира, воспринимает его команды как от Координатора (стр. 51).
    const effRole = (sq.role === "commander" && mem.refusesAuthority) ? "coordinator" : (sq.role || "commander");
    const cmdLost = !!sq.commandLost && effRole !== "coordinator";
    const cName = commander?.name || sq.name || "Командир";

    // Пассивные таланты Лидерства (работают даже без активной Команды):
    if (hasTal("radiantPresence") && !sq.warChantMuted) {
      res.moraleBonus += 10;
      res.moraleSources.push(`Блистательное Присутствие (+10)`);
    }
    if (hasTal("ironDiscipline")) {
      res.moraleReroll = true;
      res.notes.push("Железная Дисциплина: переброс проваленных тестов Морали");
    }
    if (hasTal("intoTheJaws") && !cmdLost) {
      res.moraleAutoPass = true;
      res.notes.push("В Самое Пекло: авто-успех тестов Морали рядом с командиром");
    }

    if (cmdLost) continue;

    // Командное Присутствие (не работает у Координатора и при провале Морали подчинённого)
    const presenceOn = effRole !== "coordinator" && !moraleBroken && (sq.presenceActive || sq.warChantActive || !!sq.activeCommand);
    if (presenceOn) {
      const modes = sq.warChantActive ? ["extreme", "concentrate", "willpower"] : [sq.presenceMode || "extreme"];
      res.presence.active = true;
      res.presence.commanderName = cName;
      if (modes.includes("extreme")) res.presence.extreme = true;
      if (modes.includes("concentrate") && !isHorde) res.presence.concentrate = true;
      if (modes.includes("willpower")) {
        res.presence.willpower = true;
        const wSrc = leader || commander;
        const wVal = wSrc ? charTotal(wSrc, "wp") : 0;
        if (wVal > res.presence.commanderW) res.presence.commanderW = wVal;
      }
      if (sq.warChantActive && mem.singing) {
        res.warChantSinging = true;
        res.moraleReroll = true;
        res.notes.push("Боевая Песнь (поёт): переброс Морали, +1 Усп. к командам");
      }
    }

    // Орда получает ТОЛЬКО эффекты 1 и 3 Командного Присутствия (стр. 54)!
    if (isHorde) continue;

    const ac = sq.activeCommand;
    if (!ac) continue;

    // ── Короткая Команда ──
    if (ac.kind === "short") {
      const def = SHORT_COMMANDS[ac.subKind];
      if (!def) continue;
      if (moraleBroken && !def.worksOnMoraleBroken) continue;
      if (ac.subKind === "personal" && ac.targetActorId && ac.targetActorId !== actor.id) continue;

      const dos = (Number(ac.dos) || 0) + (sq.warChantActive && mem.singing ? 1 : 0);
      const val = shortCommandBonus(ac.subKind, dos);
      res.activeCommands.push(`${def.label} (+${val}, ${cName})`);

      if (ac.subKind === "morale") {
        res.moraleRecoveryBothEnds = true;
        if (val > 0 && ctx.kind === "morale") {
          if (val > res.bonus) { res.bonus = val; res.bonusSource = `Укрепление Морали (+${val})`; }
        }
        res.moraleSources.push(`Укрепление Морали (+${val})`);
        res.notes.push(`Укрепление Морали: +${val} на Мораль, сброс Подавления/Шока в начале и конце Хода`);
      } else if (shortEligible) {
        let applies = false;
        if (ac.subKind === "inspire") applies = true;
        else if (ac.subKind === "personal") {
          applies = true;
          if (ac.voiceOfGod) res.voiceOfGodIp = true;
        } else if (ac.subKind === "general") {
          const cat = ac.generalCategory || "attack";
          if (cat === "attack" && ctx.kind === "attack") applies = true;
          else if (cat === "evade" && ctx.kind === "evade") applies = true;
          else if (cat === "awareness" && ["awareness", "scrutiny"].includes(ctx.skillKey)) applies = true;
          else if (cat === "movement" && ["athletics", "acrobatics", "operate"].includes(ctx.skillKey)) applies = true;
          else if (cat === "stealth" && ctx.skillKey === "stealth") applies = true;
          else if (cat === "custom") applies = true;
        }
        if (applies && val > res.bonus) {
          res.bonus = val;
          res.bonusSource = `${def.label}${ac.generalCustom ? ` (${ac.generalCustom})` : ""} (+${val})`;
        }
        if (applies && ctx.kind === "attack" && hasTal("bringItDown") && val >= 20) {
          res.bringItDownAvailable = true;
          res.bringItDownSourceBonus = Math.max(res.bringItDownSourceBonus, val);
        }
      }
    }

    // ── Детальная Команда ──
    if (ac.kind === "detailed" && ac.picks) {
      const p = ac.picks;
      if (p.courage) {
        res.moraleReroll = true;
        res.activeCommands.push(`Храбрость (${cName})`);
        res.notes.push("Храбрость: авто-выход из Подавления/Шока/Горения, переброс Морали");
      }
      if (moraleBroken) continue; // на сломленного Моралью действует только Храбрость!
      if (p.volley) {
        res.extraAimHalf = true;
        res.activeCommands.push(`Залповый Огонь (${cName})`);
        res.notes.push("Залповый Огонь: доп. полудействие на Прицеливание (стрелковое)");
      }
      if (Number(p.cover) >= 3) {
        const covBonus = Number(p.cover) * 3;
        res.parrySizeBonus = Math.max(res.parrySizeBonus, 1);
        res.coverReactionShare = true;
        res.activeCommands.push(`Прикрытие (+${covBonus} Избегания, ${cName})`);
        if (covBonus > res.evadeBonus) res.evadeBonus = covBonus;
        res.evadeSources.push(`Прикрытие (+${covBonus})`);
        res.notes.push(`Прикрытие: +${covBonus} Избегания, Парирование +1 Размер, обмен Реакциями в 3 м`);
      }
      if (p.onslaught) {
        res.syncOnslaught = true;
        res.activeCommands.push(`Синхронный Натиск (${cName})`);
        res.notes.push("Синхронный Натиск: свободное Давление после рукопашной (+10 за каждого соратника)");
      }
      if (p.tactics) {
        res.grantedTalent = p.tactics;
        res.activeCommands.push(`Особая Тактика: ${p.tactics} (${cName})`);
        res.notes.push(`Особая Тактика: временный талант ${p.tactics}`);
      }
    }
  }

  // Суммируем пассивный бонус Морали (Radiant Presence) с максимальным от Команды при тестах Морали.
  if (ctx.kind === "morale") {
    res.moraleBonus += res.bonus;
  }
  // Для Избегания: наибольший из Короткой Команды или Прикрытия (если оба применимы, Прикрытие — Детальная Команда, складывается по букве, но берём сумму evadeBonus + bonus).
  if (ctx.kind === "evade") {
    res.evadeBonus += res.bonus;
    if (res.bonus > 0 && res.bonusSource) res.evadeSources.push(res.bonusSource);
  }
  return res;
}
