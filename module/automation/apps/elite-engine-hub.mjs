// module/automation/apps/elite-engine-hub.mjs
// Универсальный Хаб Двигателей Элитных Архетипов (Core Chaos Pact + Кастом «Загонщик»).
// Чистая доменная логика отделена от ApplicationV2, поэтому модуль безопасно импортируется в Node.

import {
  MODULE_ID,
  esc,
  clamp,
  isActiveGM,
  getSetting,
  setFlag,
  getAutoFlag,
  actorItems,
  actorHasElite,
  extractTraitRating,
  postChatCard
} from "../core/utils.mjs";
import { addAblativeLayer } from "../combat/ablative-undo.mjs";
import { resolveImplantEffects } from "../../constants/implant-mechanics.mjs";

/**
 * Проверить право редактировать актора (владелец или активный ГМ).
 * Для чистых Node-моков без `isOwner` и без `globalThis.game` разрешает мутации.
 */
export function canEditActor(actor) {
  if (!actor) return false;
  if (actor.isOwner === undefined && globalThis.game == null) return true;
  return Boolean(actor.isOwner) || isActiveGM();
}

function actorInstanceKey(actor) {
  return String(actor?.uuid || actor?.id || actor?._id || "").trim();
}

function sanitizeDomId(raw) {
  return String(raw || "").replace(/[^a-zA-Z0-9_-]/g, "-");
}

const CHAR_UNNATURAL_PATTERNS = {
  ws:  /unnatural\s+(?:ws|weapon\s+skill)|сверхъест\.?\s+(?:ws|оружейн)/i,
  bs:  /unnatural\s+(?:bs|ballistic\s+skill)|сверхъест\.?\s+(?:bs|стрелков)/i,
  s:   /unnatural\s+(?:s\b|strength)|сверхъест\.?\s+(?:s\b|сил)/i,
  t:   /unnatural\s+(?:t\b|toughness)|сверхъест\.?\s+(?:t\b|стойк)/i,
  ag:  /unnatural\s+(?:ag|a\b|agility)|сверхъест\.?\s+(?:a\b|ловк)/i,
  int: /unnatural\s+(?:int|i\b|intelligence)|сверхъест\.?\s+(?:i\b|интеллект)/i,
  per: /unnatural\s+(?:per|p\b|perception)|сверхъест\.?\s+(?:p\b|воспр)/i,
  wp:  /unnatural\s+(?:wp|w\b|willpower)|сверхъест\.?\s+(?:w\b|вол)/i,
  fel: /unnatural\s+(?:fel|f\b|fellowship)|сверхъест\.?\s+(?:f\b|общит|товар)/i,
  inf: /unnatural\s+(?:inf|influence)|сверхъест\.?\s+(?:inf|влиян)/i
};

const PACT_STAGE_RE = /(?:pact\s*stage|стадия\s*пакта)\s*(\d)/i;

/**
 * Извлечь суммарный рейтинг Unnatural (charKey) из предметов актора (черты/таланты/импланты).
 */
function extractUnnaturalFromItems(actor, charKey) {
  const k = String(charKey || "").toLowerCase();
  const re = CHAR_UNNATURAL_PATTERNS[k];
  let total = 0;
  let floorMax = 0;
  for (const item of actorItems(actor)) {
    if (!["trait", "talent", "implant", "cybernetic", "ability"].includes(item?.type)) continue;
    if (item.type === "implant" || item.type === "cybernetic") {
      const installed = typeof item.getFlag === "function"
        ? item.getFlag("warhammer-dbc", "installed")
        : item.flags?.["warhammer-dbc"]?.installed;
      if (installed !== true) continue;
      const impFx = resolveImplantEffects(item);
      let matchedViaFx = false;
      if (impFx.charBonuses[k]) {
        total += Number(impFx.charBonuses[k]) || 0;
        matchedViaFx = true;
      }
      if (impFx.unnaturalFloor[k] > 0) {
        floorMax = Math.max(floorMax, Number(impFx.unnaturalFloor[k]) || 0);
        matchedViaFx = true;
      }
      if (!matchedViaFx && re && re.test(String(item.name || ""))) {
        const rating = extractTraitRating(item, 0);
        if (rating > 0) total += rating;
      }
      continue;
    }
    const fx = item.system?.effects || {};
    let matchedViaFx = false;
    if (String(fx.charBonusStat || "").toLowerCase() === k && Number(fx.charBonusValue)) {
      total += Number(fx.charBonusValue);
      matchedViaFx = true;
    }
    if (Array.isArray(fx.charBonuses)) {
      for (const cb of fx.charBonuses) {
        if (String(cb?.stat || "").toLowerCase() === k && Number(cb?.value)) {
          total += Number(cb.value);
          matchedViaFx = true;
        }
      }
    }
    if (!matchedViaFx && re && re.test(String(item.name || ""))) {
      const rating = extractTraitRating(item, 0);
      if (rating > 0) total += rating;
    }
  }
  return Math.max(total, floorMax);
}

/**
 * Вычислить актуальный бонус характеристики (например P.b или F.b) с учётом Unnatural.
 * Не дублирует Unnatural, если prepareCharacterData уже внёс traitCharBonus в char.bonus.
 */
export function getCharacteristicBonus(actor, charKey, minVal = 1) {
  const k = String(charKey || "").toLowerCase();
  const sys = actor?.system || {};
  const ch = sys.characteristics?.[k] || {};
  const hasPreparedTraits = sys.traitCharBonus != null && typeof sys.traitCharBonus === "object";

  if (hasPreparedTraits && Number.isFinite(Number(ch.bonus))) {
    return Math.max(minVal, Math.trunc(Number(ch.bonus)));
  }

  const unSys = (Number(ch.supernatural) || 0)
    + (Number(sys.traitCharBonus?.[k]) || 0)
    + (Number(sys.pathCharBonus?.[k]) || 0);
  const unItems = extractUnnaturalFromItems(actor, k);
  const unTotal = Math.max(unSys, unItems);

  const rawTotal = ch.total ?? ch.base;
  if (rawTotal != null && Number.isFinite(Number(rawTotal))) {
    const derived = Math.floor(Number(rawTotal) / 10) + unTotal;
    const explicit = Number.isFinite(Number(ch.bonus)) ? Number(ch.bonus) : 0;
    return Math.max(minVal, Math.trunc(Math.max(explicit, derived)));
  }

  if (Number.isFinite(Number(ch.bonus))) {
    return Math.max(minVal, Math.trunc(Number(ch.bonus) + unTotal));
  }

  return Math.max(minVal, unTotal);
}

/**
 * Словарь интерактивных двигателей для Core Chaos Elites + «Загонщик».
 */
export const CORE_ELITE_ENGINES = {
  "Мейстер": {
    key: "Мейстер",
    slug: "maester",
    name: "Мейстер",
    subtitle: "Пакт Нургла · Вирус Жизни и Культивация",
    god: "Нургл",
    theme: "nurgle",
    icon: "fa-solid fa-biohazard",
    matcher: /мейстер|maester/i,
    hasStages: true,
    maxStage: 5,
    primaryCounter: "cultivation",
    stageCaps: {
      maxPatients:    [3, 3, 4, 5, 6, 7],
      ablativeWounds: [7, 8, 9, 10, 11, 12],
      overhealCap:    [0, 14, 16, 18, 20, 22],
      maxInjections:  [7, 7, 9, 11, 12, 14],
      maxCultivation: [3, 3, 4, 5, 6, 7],
      regen:          [1, 1, 2, 2, 3, 3],
      regenBonus:     ["нет", "+10", "+15", "+20", "+30", "Авто"]
    },
    capLabels: [
      { key: "ablativeWounds", label: "Аблативные Раны" },
      { key: "overhealCap",    label: "Сверхукрепление" },
      { key: "regen",          label: "Regeneration", prefix: "+" },
      { key: "regenBonus",     label: "Бонус регена" },
      { key: "maxPatients",    label: "Макс. пациентов" }
    ],
    counters: [
      { key: "cultivation", label: "Культивация",       capKey: "maxCultivation", defaultValue: 0,     resetTo: "zero" },
      { key: "injections",  label: "Инъекции",          capKey: "maxInjections",  defaultValue: "max", resetTo: "max"  },
      { key: "patients",    label: "Активные пациенты", capKey: "maxPatients",    defaultValue: 0,     resetTo: "zero" }
    ],
    toggles: [],
    lists: [],
    spends: [
      {
        id: "replace-medicae-regen",
        name: "Замена провала Medicae / Regeneration",
        counter: "cultivation",
        cost: 1,
        minStage: 0,
        text: "При провале теста Medicae или теста T для Regeneration заменить провал 1 Успехом."
      },
      {
        id: "disease-protection",
        name: "Защита от болезни / зависимости",
        counter: "cultivation",
        cost: 1,
        minStage: 0,
        text: "При инъекции Вируса Жизни дать пациенту 1 раз заменить 1 Успехом провал теста против болезни или снятия Зависимости."
      },
      {
        id: "revive-stage-2",
        name: "Оживление (Стадия 2)",
        counter: "cultivation",
        cost: 2,
        extraCost: { injections: 1 },
        minStage: 2,
        text: "За полудействие (2 Культивации + 1 Инъекция) вернуть к жизни существо, умершее ≤ 1 мин (12 раундов) назад; сохраняет крит. эффекты смерти, Беспомощно до −7 Ран."
      },
      {
        id: "remove-temp-crit-stage-4",
        name: "Снятие временного крита (Стадия 4)",
        counter: "cultivation",
        cost: 2,
        minStage: 4,
        text: "Через Целительный Прожектор снять любой временный Критический Эффект (бесполезная конечность, длительный штраф)."
      },
      {
        id: "remove-perm-crit-stage-4",
        name: "Снятие постоянного крита (Стадия 4)",
        counter: "cultivation",
        cost: 3,
        minStage: 4,
        text: "Через Целительный Прожектор снять любой постоянный Критический Эффект (потерянные органы и конечности отрастают за секунды)."
      },
      {
        id: "life-virus-injection",
        name: "Инъекция Вируса Жизни (Аблативные Раны)",
        counter: "injections",
        cost: 1,
        minStage: 0,
        fx: { addAblativeFromCap: "ablativeWounds", ablativeLabel: "Вирус Жизни" },
        text: "Ввести Вирус Жизни выбранной цели (отмеченный/выделенный токен, иначе себе): цель получает Аблативные Раны по текущей Стадии Пакта (7–12)."
      }
    ]
  },

  "Ревенант": {
    key: "Ревенант",
    slug: "revenant",
    name: "Ревенант",
    subtitle: "Пакт Кхорна · Мстительный Дух и Грозная Форма",
    god: "Кхорн",
    theme: "khorne",
    icon: "fa-solid fa-skull",
    matcher: /ревенант|revenant/i,
    hasStages: true,
    maxStage: 5,
    primaryCounter: "vengeance",
    stageCaps: {
      maxVengeance:      [3, 4, 5, 6, 7, 8],
      spiritStats:       [30, 34, 38, 42, 46, 50],
      spiritSkillBonus:  [0, 0, 10, 10, 20, 30],
      legacyMutations:   [1, 1, 2, 2, 3, 3],
      daemonWeaponProps: [0, 1, 1, 2, 2, 3],
      maxSwornEnemies:   [8, 8, 8, 8, 8, 8]
    },
    capLabels: [
      { key: "maxVengeance",      label: "Очки Мести" },
      { key: "spiritStats",       label: "Х-ки Духа" },
      { key: "spiritSkillBonus",  label: "Навыки Духа", prefix: "+" },
      { key: "legacyMutations",   label: "Мутации Наследия" },
      { key: "daemonWeaponProps", label: "Свойства Дем. оружия" }
    ],
    counters: [
      { key: "vengeance", label: "Очки Мести", capKey: "maxVengeance", defaultValue: "max", resetTo: "max" }
    ],
    toggles: [
      {
        key: "dreadForm",
        label: "Грозная Форма",
        minStage: 2,
        hint: "Преимущество на Interrogate/Intimidate; переброс атак по Ненавистным, Преимущество по Заклятым Врагам. На Стадии 3+: Fear (1), −10/−20 к атакам по Ревенанту."
      }
    ],
    lists: [
      {
        key: "swornEnemies",
        label: "Заклятые Враги",
        max: 8,
        placeholder: "Имя Заклятого Врага (макс. 8)..."
      }
    ],
    spends: [
      {
        id: "replace-sworn-attack-fail",
        name: "Замена провала атаки по Заклятому",
        counter: "vengeance",
        cost: 1,
        minStage: 0,
        text: "При провале атаки по Ненавистной цели или Заклятому Врагу заменить провал 1 Успехом."
      },
      {
        id: "win-stealth-awareness",
        name: "Победа Stealth / Awareness",
        counter: "vengeance",
        cost: 1,
        minStage: 0,
        text: "При проигрыше Stealth vs Awareness (обойти охрану цели) или Awareness vs Stealth (выследить её) — вместо этого победить."
      },
      {
        id: "legacy-weapon-vengeance",
        name: "Оружие Наследия (Оружие Отмщения)",
        counter: "vengeance",
        cost: 1,
        minStage: 0,
        text: "Сделать Оружие Отмщения Оружием Наследия Гнева до конца боя (мутации по Стадии Пакта)."
      },
      {
        id: "legacy-weapon-other",
        name: "Оружие Наследия (обычное оружие)",
        counter: "vengeance",
        cost: 2,
        minStage: 0,
        text: "Сделать обычное оружие (не Оружие Отмщения) Оружием Наследия Гнева до конца боя."
      },
      {
        id: "enter-dread-form",
        name: "Принять Грозную Форму (Стадия 2)",
        counter: "vengeance",
        cost: 1,
        minStage: 2,
        fx: { setToggle: { key: "dreadForm", value: true } },
        text: "За свободное действие принять Грозную Форму до конца боя или сцены."
      },
      {
        id: "miraculous-escape",
        name: "Чудесное Спасение (Стадия 3)",
        counter: "vengeance",
        cost: 1,
        minStage: 3,
        text: "Раз за бой или сцену отменить смерть без траты Очка Бесчестия и получения Порчи."
      }
    ]
  },

  "Когитор": {
    key: "Когитор",
    slug: "cogitor",
    name: "Когитор",
    subtitle: "Пакт Тзинча · Инфернальное Вдохновение и Каменное Сердце",
    god: "Тзинч",
    theme: "tzeentch",
    icon: "fa-solid fa-eye",
    matcher: /когитор|cogitor/i,
    hasStages: true,
    maxStage: 5,
    primaryCounter: "inspiration",
    stageCaps: {
      maxInspiration:     [4, 5, 6, 7, 8, 9],
      regenPerMeditation: [1, 1, 1, 2, 2, 3],
      machineRating:      [0, 1, 2, 3, 4, 5],
      mentalAccelPenalty: [0, -20, -15, -10, -5, 0],
      otherAccelPenalty:  [0, -10, -10, -5, -5, 0]
    },
    capLabels: [
      { key: "maxInspiration",     label: "Вдохновение" },
      { key: "regenPerMeditation", label: "Реген / 9 ч" },
      { key: "machineRating",      label: "Machine", prefix: "+" },
      { key: "mentalAccelPenalty", label: "Штраф ментал." },
      { key: "otherAccelPenalty",  label: "Штраф проч." }
    ],
    counters: [
      { key: "inspiration", label: "Очки Вдохновения", capKey: "maxInspiration", defaultValue: "max", resetTo: "max" }
    ],
    toggles: [],
    lists: [],
    spends: [
      {
        id: "replace-iw-fail",
        name: "Замена провала I / W",
        counter: "inspiration",
        cost: 1,
        minStage: 0,
        text: "При провале любого теста Интеллекта (I) или Воли (W) заменить провал 1 Успехом."
      },
      {
        id: "bonus-10-iw",
        name: "+10 к тесту I / W",
        counter: "inspiration",
        cost: 1,
        minStage: 0,
        text: "Добавить +10 к любому тесту Интеллекта (I) или Воли (W) (эффект складывается)."
      },
      {
        id: "accelerate-mind",
        name: "Ускорение Сознания (Стадия 1)",
        counter: "inspiration",
        cost: 1,
        minStage: 1,
        text: "Раз в Ход получить дополнительное ментальное полудействие (штрафы на действия хода зависят от Стадии Пакта)."
      },
      {
        id: "temp-skill-lore-trade",
        name: "Временный навык Lore / Trade на 9 ч (Стадия 2)",
        counter: "inspiration",
        cost: 1,
        minStage: 2,
        text: "На 9 часов получить любой навык групп Lore, Linguistics или Trade на +0 (либо базовое владение известным снаряжением)."
      },
      {
        id: "clear-all-fatigue",
        name: "Полное снятие Усталости",
        counter: "inspiration",
        cost: 1,
        minStage: 0,
        fx: { clearAllFatigue: true },
        text: "Мгновенно получить аналог полноценного сна: снять всю Усталость и восстановить до 2d10 урона в I и W."
      }
    ]
  },

  "Мастер Казней": {
    key: "Мастер Казней",
    slug: "master-of-executions",
    name: "Мастер Казней",
    subtitle: "Хаос Неделимый · Трофеи Черепов и Приговор Казни",
    god: "Неделимый",
    theme: "chaos",
    icon: "fa-solid fa-axe-battle",
    matcher: /мастер\s*казн|master\s*of\s*executions/i,
    hasStages: false,
    maxStage: 0,
    primaryCounter: "trophies",
    dynamicCaps: {
      maxTrophies: { char: "per", min: 1 }
    },
    capLabels: [
      { key: "maxTrophies", label: "Макс. Трофеев (P.b)" }
    ],
    counters: [
      { key: "trophies", label: "Трофеи Черепов", capKey: "maxTrophies", defaultValue: 0, resetTo: "zero" }
    ],
    toggles: [
      {
        key: "executionCharge",
        label: "Заряд на Казнь",
        minStage: 0,
        hint: "Активный Приговор Казни: фокус цели боя (Преимущество на Казнь / заряд Окончательной Казни)."
      }
    ],
    lists: [
      {
        key: "executionTargets",
        label: "Приговор Казни (Фокус цели)",
        max: 3,
        placeholder: "Имя достойной трофея цели..."
      }
    ],
    spends: [
      {
        id: "trophy-as-infamy",
        name: "Трофей как Очко Бесчестия",
        counter: "trophies",
        cost: 1,
        minStage: 0,
        text: "Потратить 1 Трофей как Очко Бесчестия на выслеживание, преследование или бой с офицером, чемпионом или чудовищем."
      },
      {
        id: "mark-execution-prey",
        name: "Приговор Казни (Отмеченная Добыча)",
        counter: "trophies",
        cost: 1,
        minStage: 0,
        fx: { setToggle: { key: "executionCharge", value: true } },
        text: "За свободное действие отметить достойную трофея цель: Преимущество на все атаки Казни по ней и Unnatural Senses до P метров."
      },
      {
        id: "mist-leap",
        name: "Туманный Прыжок (Mist Leap)",
        counter: "trophies",
        cost: 1,
        minStage: 0,
        text: "За полное действие телепортироваться Mistwalker в базовый контакт с достойной добычей, считая это Натиском."
      },
      {
        id: "final-execution",
        name: "Окончательная Казнь (Заряд)",
        counter: "trophies",
        cost: 1,
        minStage: 0,
        fx: { setToggle: { key: "executionCharge", value: true } },
        text: "Первая атака Казни получает Extreme (9) и Proven (5), каждая следующая — −1 к Extreme и +1 к Proven; убийство даёт Fear (2) на 1 раунд."
      }
    ]
  },

  "Тёмный Апостол": {
    key: "Тёмный Апостол",
    slug: "dark-apostle",
    name: "Тёмный Апостол",
    subtitle: "Хаос Неделимый · Пул Литаний и Тёмное Красноречие",
    god: "Неделимый",
    theme: "chaos",
    icon: "fa-solid fa-book-skull",
    matcher: /т[её]мный\s*апостол|dark\s*apostle/i,
    hasStages: false,
    maxStage: 0,
    primaryCounter: "litanies",
    dynamicCaps: {
      maxLitanies: { char: "fel", min: 1 }
    },
    capLabels: [
      { key: "maxLitanies", label: "Пул Литаний (F.b)" }
    ],
    counters: [
      { key: "litanies", label: "Пул Литаний", capKey: "maxLitanies", defaultValue: "max", resetTo: "max" }
    ],
    toggles: [
      {
        key: "fanaticAura",
        label: "Аура Фанатизма активна",
        minStage: 0,
        hint: "Командное Присутствие усиливает фанатизм и стойкость паствы."
      }
    ],
    lists: [],
    spends: [
      {
        id: "aura-of-fanaticism",
        name: "Аура Фанатизма",
        counter: "litanies",
        cost: 1,
        minStage: 0,
        fx: { setToggle: { key: "fanaticAura", value: true } },
        text: "Вдохнуть неистовую веру в паству в Командном Присутствии: подчинённые получают Fanatic и сопротивление страху до конца сцены."
      },
      {
        id: "dark-eloquence-reroll",
        name: "Тёмное Красноречие (Реролл Морали)",
        counter: "litanies",
        cost: 1,
        minStage: 0,
        text: "Перебросить неудачное социальное взаимодействие или тест Морали/Командования с бонусом +10 на переброс."
      },
      {
        id: "squad-blessing-litany",
        name: "Благословение Отряда (Литания Хаоса)",
        counter: "litanies",
        cost: 1,
        minStage: 0,
        text: "До конца боя дать подчинённым в Командном Присутствии благословение Покровителя (Неделимый: Extreme 9/−1; Кхорн: Frenzy+Hatred; Нургл: игнор ландшафта; Тзинч: Fanatic; Слаанеш: +30 Command)."
      },
      {
        id: "unholy-rally-word",
        name: "Слово Нечестивого Единения",
        counter: "litanies",
        cost: 2,
        minStage: 0,
        text: "Мгновенно снять Подавление и Шок с союзников в Командном Присутствии и дать +10 к их следующей атаке."
      }
    ]
  },

  "Загонщик": {
    key: "Загонщик",
    slug: "zagonshchik",
    name: "Загонщик",
    subtitle: "Падший Арбитр · Двойной Контур (Зверь/Машина) и Кольцо Загона",
    god: "Отступник / Core",
    theme: "arbites",
    icon: "fa-solid fa-crosshairs",
    matcher: /загонщик|zagonshchik/i,
    hasStages: false,
    maxStage: 0,
    primaryCounter: "trophyNodes",
    dynamicCaps: {
      maxPack: { maxOf: ["per", "int"], min: 2 },
      maxNodes: 3,
      maxElectro: 3,
      maxReroll: 1
    },
    capLabels: [
      { key: "maxPack", label: "Поток телеметрии (P.b; лимит Миньонов max(P.b, I.b))" },
      { key: "maxNodes", label: "Трофейные узлы (Потрошение Хрома)" }
    ],
    counters: [
      { key: "trophyNodes", label: "Трофейные узлы (Хром)", capKey: "maxNodes", defaultValue: 0, resetTo: 0 },
      { key: "electroCharges", label: "Электрокожух (3/бой)", capKey: "maxElectro", defaultValue: 3, resetTo: 3 },
      { key: "aquilaReroll", label: "Спиленная Аквила (1/сцена)", capKey: "maxReroll", defaultValue: 1, resetTo: 1 }
    ],
    toggles: [
      {
        key: "mastiff1Machine",
        label: "Пёс 1: Режим «Машина» (выкл. = «Зверь»)",
        minStage: 0,
        hint: "«Зверь»: Лояльность=P, +2 SPD, Unnatural P(+2), преследование при Выходе из боя. «Машина»: Лояльность=I, From Beyond, Sturdy, −1 SPD, снятие штрафов тьмы/дыма/лёгкого укрытия в 5 м."
      },
      {
        key: "mastiff2Machine",
        label: "Пёс 2: Режим «Машина» (выкл. = «Зверь»)",
        minStage: 0,
        hint: "Повторное переключение того же мастифа чаще чем раз в 2 Раунда перегревает мост: 1 Усталость («Зверь») или 1d5 непогл. E в голову («Машина»)."
      },
      {
        key: "triangulation",
        label: "Кольцо Загона (Триангуляция ≥90°, Размер цели ≤ +1)",
        minStage: 0,
        hint: "Цель окружена Загонщиком и мастифом (или 2 мастифами) под углом ≥90°: Реакция Свободной Атаки +10 при Избегании и отрезание пути отхода (Размер ≤ +1)."
      },
      {
        key: "corticalOverride",
        label: "Синхронный Срыв (Перегрузка Моста · I.b Раундов)",
        minStage: 0,
        hint: "1/бой: мастиф получает оба режима («Зверь» + «Машина») и +1 Реакцию; по окончании — 1d10 непогл. E в голову до ремонта (Tech-Use−10)."
      }
    ],
    lists: [
      {
        key: "markedPrey",
        label: "Цели в Кольце Загона / Установленные узлы",
        max: 4,
        placeholder: "Цель или модификация мастифа..."
      }
    ],
    spends: [
      {
        id: "dual-cortex-switch",
        name: "Двойной Контур: Переключить режим",
        counter: "trophyNodes",
        cost: 0,
        minStage: 0,
        text: "В начале Хода переключить 1 мастифа за Свободное действие (или всю свору за Полудействие) между «Зверем» и «Машиной». Чаще 1 раза в 2 Раунда — перегрев (1 Усталость или 1d5 E в голову)."
      },
      {
        id: "triangulation-strike",
        name: "Кольцо Загона: Свободная Атака (+10)",
        counter: "trophyNodes",
        cost: 0,
        minStage: 0,
        text: "Цель в Кольце Загона успешно Избежала атаки: другой участник Кольца тратит Реакцию на Свободную Атаку или приём (Повалить/Захват/Обезоруживание) с +10 (1/Раунд на цель)."
      },
      {
        id: "triangulation-cutoff",
        name: "Кольцо Загона: Отрезать отход (Размер ≤ +1)",
        counter: "trophyNodes",
        cost: 0,
        minStage: 0,
        text: "Реакция при начале движения/отступления цели Размера ≤ +1: встречный тест Command(P) или Tech-Use(I) против A цели — сместить её вектор движения до Полудвижения."
      },
      {
        id: "broken-aquila-reroll",
        name: "Спиленная Аквила: Переброс (1/сцена)",
        counter: "aquilaReroll",
        cost: 1,
        minStage: 0,
        text: "Перебросить проваленный тест Security, Stealth или ухода от погони в имперских городах и на кораблях."
      },
      {
        id: "electro-carapace",
        name: "Электрокожух: Разряд 1d5+2 E(El)",
        counter: "electroCharges",
        cost: 1,
        minStage: 0,
        text: "Поразить атакующего мастифа в рукопашной или Борьбе разрядом 1d5+2 E(El) со свойством Shocking (3 раза за бой)."
      },
      {
        id: "chain-hunt",
        name: "Закон Бродячей Стаи: Цепная Травля (1 ОС/ОБ)",
        counter: "trophyNodes",
        cost: 0,
        minStage: 0,
        text: "1/бой при срабатывании Триангуляции за 1 Очко Судьбы / Бесчестия: каждое попадание в Кольце даёт следующему участнику бесплатную Свободную Атаку (до 2 доп. атак, всего до 3 ударов в цепи)."
      }
    ]
  }
};

/**
 * Найти определение двигателя по ключу (русское имя, slug или нечёткое совпадение е/ё).
 */
export function resolveEngineDef(engineKeyOrDef) {
  if (!engineKeyOrDef) return null;
  if (typeof engineKeyOrDef === "object" && engineKeyOrDef.key && CORE_ELITE_ENGINES[engineKeyOrDef.key]) {
    return CORE_ELITE_ENGINES[engineKeyOrDef.key];
  }
  const raw = String(engineKeyOrDef).trim();
  if (!raw) return null;
  if (CORE_ELITE_ENGINES[raw]) return CORE_ELITE_ENGINES[raw];
  const norm = raw.toLowerCase().replace(/ё/g, "е");
  for (const def of Object.values(CORE_ELITE_ENGINES)) {
    if (def.slug === norm) return def;
    if (def.key.toLowerCase().replace(/ё/g, "е") === norm) return def;
    if (def.matcher?.test(raw)) return def;
  }
  return null;
}

/**
 * Получить список всех двигателей CORE_ELITE_ENGINES, подходящих данному актору (поддержка мульти-элиток).
 */
export function getEngineDefsForActor(actor) {
  if (!actor) return [];
  const customEnabled = getSetting("enableCustomElites", true);
  const matched = [];
  for (const def of Object.values(CORE_ELITE_ENGINES)) {
    if (def.slug === "zagonshchik" && !customEnabled) continue;
    if (actorHasElite(actor, def.matcher)) {
      matched.push(def);
    }
  }
  return matched;
}

/**
 * Попытаться определить Стадию Пакта (0..5) по талантам актора, если во флаге стадия ещё не сохранена.
 */
function detectStageFromActorItems(actor, def) {
  if (!def?.hasStages) return 0;
  let highest = 0;
  for (const item of actorItems(actor)) {
    if (!["talent", "trait", "ability"].includes(item?.type)) continue;
    const name = String(item.name || "");
    const m = name.match(PACT_STAGE_RE);
    if (!m) continue;
    const stageNum = clamp(Number(m[1]), 0, def.maxStage ?? 5);
    // Если в имени указан архетип — фильтруем по нему; иначе принимаем общий Pact Stage N.
    const mentionsOther = Object.values(CORE_ELITE_ENGINES).some(
      other => other.key !== def.key && other.hasStages && other.matcher.test(name)
    );
    if (!mentionsOther && stageNum > highest) highest = stageNum;
  }
  return highest;
}

/**
 * Вычислить динамические лимиты двигателя для актора и выбранной Стадии Пакта.
 */
export function computeEngineCaps(defOrKey, actor = null, stage = 0) {
  const def = resolveEngineDef(defOrKey);
  if (!def) return {};
  const effStage = def.hasStages ? clamp(Math.trunc(Number(stage) || 0), 0, def.maxStage ?? 5) : 0;
  const caps = { stage: effStage };

  if (def.stageCaps) {
    for (const [k, arr] of Object.entries(def.stageCaps)) {
      if (Array.isArray(arr) && arr.length > 0) {
        caps[k] = arr[clamp(effStage, 0, arr.length - 1)];
      }
    }
  }

  if (def.dynamicCaps) {
    for (const [k, spec] of Object.entries(def.dynamicCaps)) {
      if (typeof spec === "number") {
        caps[k] = spec;
      } else if (Array.isArray(spec?.maxOf) && spec.maxOf.length) {
        const vals = spec.maxOf.map(ch => getCharacteristicBonus(actor, ch, 0));
        caps[k] = Math.max(spec.min ?? 1, ...vals);
      } else if (spec?.char) {
        caps[k] = getCharacteristicBonus(actor, spec.char, spec.min ?? 1);
      }
    }
  }

  const primaryDef = def.counters.find(c => c.key === def.primaryCounter) || def.counters[0];
  if (primaryDef) {
    caps.primaryCounter = primaryDef.key;
    caps.primaryMax = Number(caps[primaryDef.capKey]) || 0;
  }
  return caps;
}

/**
 * Собрать актуальное состояние двигателя из флага `warhammer-dbc.eliteEngines.<key>`
 * (с фоллбэком на legacy `warhammer-dbc-automation`).
 */
export function getEngineState(actor, engineKey) {
  const def = resolveEngineDef(engineKey);
  if (!def) return null;

  const saved = getAutoFlag(actor, `eliteEngines.${def.key}`)
    ?? getAutoFlag(actor, `eliteEngines.${def.slug}`)
    ?? null;

  const rawStage = saved?.stage != null ? Number(saved.stage) : detectStageFromActorItems(actor, def);
  const stage = def.hasStages ? clamp(Math.trunc(rawStage || 0), 0, def.maxStage ?? 5) : 0;
  const caps = computeEngineCaps(def, actor, stage);

  const counters = {};
  for (const cDef of def.counters) {
    const cap = Math.max(0, Number(caps[cDef.capKey]) || 0);
    const savedVal = saved?.counters?.[cDef.key];
    const fallback = cDef.defaultValue === "max" ? cap : (Number(cDef.defaultValue) || 0);
    counters[cDef.key] = clamp(savedVal != null ? Number(savedVal) : fallback, 0, cap);
  }

  const toggles = {};
  for (const tDef of (def.toggles || [])) {
    toggles[tDef.key] = Boolean(saved?.toggles?.[tDef.key]);
  }

  const lists = {};
  for (const lDef of (def.lists || [])) {
    const rawList = Array.isArray(saved?.lists?.[lDef.key]) ? saved.lists[lDef.key] : [];
    lists[lDef.key] = rawList
      .map(v => String(v ?? "").trim())
      .filter(Boolean)
      .slice(0, lDef.max || 16);
  }

  return {
    key: def.key,
    slug: def.slug,
    stage,
    caps,
    counters,
    toggles,
    lists
  };
}

/**
 * Чистая иммутабельная мутация счётчика состояния двигателя с клампингом в [0, max].
 * Поддерживает как канонический объект состояния (`{ counters, caps, ... }`), так и плоский словарь счётчиков.
 */
export function mutateEngineCounter(state, key, delta, max) {
  if (!state || typeof state !== "object" || !key) return state;

  if (state.counters && typeof state.counters === "object") {
    const cur = Number(state.counters[key]) || 0;
    let upper = Number(max);
    if (!Number.isFinite(upper)) {
      const def = resolveEngineDef(state.key || state.slug);
      const cDef = def?.counters?.find(c => c.key === key);
      const capVal = cDef ? state.caps?.[cDef.capKey] : undefined;
      upper = Number.isFinite(Number(capVal)) ? Number(capVal) : Number.MAX_SAFE_INTEGER;
    }
    const nextVal = clamp(cur + (Number(delta) || 0), 0, Math.max(0, upper));
    return {
      ...state,
      counters: {
        ...state.counters,
        [key]: nextVal
      }
    };
  }

  const cur = Number(state[key]) || 0;
  const upper = Number.isFinite(Number(max)) ? Math.max(0, Number(max)) : Number.MAX_SAFE_INTEGER;
  const nextVal = clamp(cur + (Number(delta) || 0), 0, upper);
  return {
    ...state,
    [key]: nextVal
  };
}

function serializeEngineState(state) {
  return {
    stage: state.stage,
    counters: { ...state.counters },
    toggles: { ...state.toggles },
    lists: Object.fromEntries(Object.entries(state.lists || {}).map(([k, arr]) => [k, [...arr]]))
  };
}

async function saveEngineState(actor, def, state) {
  await setFlag(actor, MODULE_ID, `eliteEngines.${def.key}`, serializeEngineState(state));
  return state;
}

/**
 * Изменить Стадию Пакта (0..5) и сохранить флаг.
 */
export async function setEngineStage(actor, engineKey, stage) {
  const def = resolveEngineDef(engineKey);
  if (!def || !actor) return { ok: false, reason: "invalid-engine" };
  if (!canEditActor(actor)) {
    globalThis.ui?.notifications?.warn?.(`Нет прав для изменения «${def.name}» у «${actor.name}».`);
    return { ok: false, reason: "no-permission" };
  }
  const cur = getEngineState(actor, def.key);
  const nextStage = def.hasStages ? clamp(Math.trunc(Number(stage) || 0), 0, def.maxStage ?? 5) : 0;
  const nextCaps = computeEngineCaps(def, actor, nextStage);
  const nextCounters = {};
  for (const cDef of def.counters) {
    const cap = Math.max(0, Number(nextCaps[cDef.capKey]) || 0);
    nextCounters[cDef.key] = clamp(cur.counters[cDef.key] ?? 0, 0, cap);
  }
  const nextState = { ...cur, stage: nextStage, caps: nextCaps, counters: nextCounters };
  return saveEngineState(actor, def, nextState);
}

/**
 * Изменить счётчик двигателя на delta (или задать точное значение при exact = true) и сохранить флаг.
 */
export async function updateEngineCounter(actor, engineKey, counterKey, delta, { exact = false } = {}) {
  const def = resolveEngineDef(engineKey);
  if (!def || !actor) return { ok: false, reason: "invalid-engine" };
  if (!canEditActor(actor)) {
    globalThis.ui?.notifications?.warn?.(`Нет прав для изменения ресурсов «${def.name}» у «${actor.name}».`);
    return { ok: false, reason: "no-permission" };
  }
  const cDef = def.counters.find(c => c.key === counterKey);
  if (!cDef) return null;
  const cur = getEngineState(actor, def.key);
  const cap = Math.max(0, Number(cur.caps[cDef.capKey]) || 0);
  const effDelta = exact ? ((Number(delta) || 0) - (cur.counters[counterKey] || 0)) : (Number(delta) || 0);
  const nextState = mutateEngineCounter(cur, counterKey, effDelta, cap);
  return saveEngineState(actor, def, nextState);
}

/**
 * Сбросить счётчики двигателя (combat/scene reset: "max" → кап, "zero" → 0).
 */
export async function resetEngineState(actor, engineKey) {
  const def = resolveEngineDef(engineKey);
  if (!def || !actor) return { ok: false, reason: "invalid-engine" };
  if (!canEditActor(actor)) {
    globalThis.ui?.notifications?.warn?.(`Нет прав для сброса «${def.name}» у «${actor.name}».`);
    return { ok: false, reason: "no-permission" };
  }
  const cur = getEngineState(actor, def.key);
  const nextCounters = {};
  for (const cDef of def.counters) {
    const cap = Math.max(0, Number(cur.caps[cDef.capKey]) || 0);
    nextCounters[cDef.key] = typeof cDef.resetTo === "number"
      ? clamp(cDef.resetTo, 0, cap)
      : (cDef.resetTo === "max" ? cap : 0);
  }
  const nextToggles = {};
  for (const tDef of (def.toggles || [])) {
    nextToggles[tDef.key] = false;
  }
  const nextState = { ...cur, counters: nextCounters, toggles: nextToggles };
  return saveEngineState(actor, def, nextState);
}

/**
 * Переключить тумблер двигателя (Грозная Форма / Триангуляция Ствола / Заряд на Казнь).
 */
export async function toggleEngineFlag(actor, engineKey, toggleKey, explicitValue) {
  const def = resolveEngineDef(engineKey);
  if (!def || !actor) return { ok: false, reason: "invalid-engine" };
  if (!canEditActor(actor)) {
    globalThis.ui?.notifications?.warn?.(`Нет прав для изменения «${def.name}» у «${actor.name}».`);
    return { ok: false, reason: "no-permission" };
  }
  const tDef = (def.toggles || []).find(t => t.key === toggleKey);
  if (!tDef) return null;
  const cur = getEngineState(actor, def.key);
  if (def.hasStages && (tDef.minStage || 0) > cur.stage) {
    globalThis.ui?.notifications?.warn?.(`${def.name}: «${tDef.label}» доступно со Стадии Пакта ${tDef.minStage}.`);
    return { ok: false, reason: "stage-too-low", requiredStage: tDef.minStage, state: cur };
  }
  const nextVal = explicitValue !== undefined ? Boolean(explicitValue) : !cur.toggles[toggleKey];
  const nextState = { ...cur, toggles: { ...cur.toggles, [toggleKey]: nextVal } };
  await saveEngineState(actor, def, nextState);
  return { ok: true, value: nextVal, state: nextState };
}

/**
 * Добавить запись в список двигателя (Заклятые Враги до 8, Отмеченная Добыча, Приговор Казни).
 */
export async function addEngineListEntry(actor, engineKey, listKey, rawText) {
  const def = resolveEngineDef(engineKey);
  if (!def || !actor) return { ok: false, reason: "invalid-engine" };
  if (!canEditActor(actor)) {
    globalThis.ui?.notifications?.warn?.(`Нет прав для редактирования списка «${def.name}» у «${actor.name}».`);
    return { ok: false, reason: "no-permission" };
  }
  const lDef = (def.lists || []).find(l => l.key === listKey);
  if (!lDef) return { ok: false, reason: "unknown-list" };
  const text = String(rawText ?? "").trim();
  if (!text) return { ok: false, reason: "empty" };
  const cur = getEngineState(actor, def.key);
  const existing = cur.lists[listKey] || [];
  if (existing.length >= (lDef.max || 8)) {
    globalThis.ui?.notifications?.warn?.(`${def.name}: достигнут лимит «${lDef.label}» (${lDef.max}).`);
    return { ok: false, reason: "list-full", max: lDef.max, state: cur };
  }
  if (existing.some(e => e.toLowerCase() === text.toLowerCase())) {
    return { ok: false, reason: "duplicate", state: cur };
  }
  const nextState = {
    ...cur,
    lists: { ...cur.lists, [listKey]: [...existing, text] }
  };
  await saveEngineState(actor, def, nextState);
  return { ok: true, entry: text, state: nextState };
}

/**
 * Удалить запись из списка двигателя по индексу.
 */
export async function removeEngineListEntry(actor, engineKey, listKey, index) {
  const def = resolveEngineDef(engineKey);
  if (!def || !actor) return { ok: false, reason: "invalid-engine" };
  if (!canEditActor(actor)) {
    globalThis.ui?.notifications?.warn?.(`Нет прав для редактирования списка «${def.name}» у «${actor.name}».`);
    return { ok: false, reason: "no-permission" };
  }
  const cur = getEngineState(actor, def.key);
  const existing = cur.lists[listKey] || [];
  const idx = Number(index);
  if (!Number.isInteger(idx) || idx < 0 || idx >= existing.length) {
    return { ok: false, reason: "out-of-range", state: cur };
  }
  const nextList = existing.filter((_, i) => i !== idx);
  const nextState = {
    ...cur,
    lists: { ...cur.lists, [listKey]: nextList }
  };
  await saveEngineState(actor, def, nextState);
  return { ok: true, state: nextState };
}

/**
 * Выполнить трату ресурса двигателя:
 * проверяет права, Стадию Пакта и достаточность ресурса(ов), списывает, сохраняет флаг
 * `warhammer-dbc.eliteEngines.<key>` и публикует экранированную карточку в чат.
 */
export async function spendEngineAction(actor, engineKey, spendIndex) {
  const def = resolveEngineDef(engineKey);
  if (!def || !actor) return { ok: false, reason: "invalid-engine" };
  if (!canEditActor(actor)) {
    globalThis.ui?.notifications?.warn?.(`Нет прав для траты ресурсов «${def.name}» у «${actor.name}».`);
    return { ok: false, reason: "no-permission" };
  }
  const spend = def.spends?.[spendIndex];
  if (!spend) return { ok: false, reason: "unknown-spend" };

  const cur = getEngineState(actor, def.key);
  const reqStage = Number(spend.minStage) || 0;
  if (def.hasStages && cur.stage < reqStage) {
    globalThis.ui?.notifications?.warn?.(`${def.name}: «${spend.name}» требует Стадию Пакта ${reqStage} (текущая: ${cur.stage}).`);
    return { ok: false, reason: "stage-too-low", requiredStage: reqStage, currentStage: cur.stage, state: cur };
  }

  const counterKey = spend.counter || def.primaryCounter;
  const counterDef = def.counters.find(c => c.key === counterKey) || def.counters[0];
  const cost = spend.cost != null ? Math.max(0, Number(spend.cost) || 0) : 1;
  const available = Number(cur.counters[counterKey]) || 0;

  if (cost > 0 && available < cost) {
    globalThis.ui?.notifications?.warn?.(`${def.name}: недостаточно «${counterDef?.label || counterKey}» (нужно ${cost}, есть ${available}).`);
    return {
      ok: false,
      reason: "insufficient-resource",
      counter: counterKey,
      required: cost,
      available,
      state: cur
    };
  }

  const extraCosts = spend.extraCost && typeof spend.extraCost === "object" ? Object.entries(spend.extraCost) : [];
  for (const [ek, ev] of extraCosts) {
    const eNeed = Math.max(0, Number(ev) || 0);
    const eAvail = Number(cur.counters[ek]) || 0;
    if (eAvail < eNeed) {
      const eDef = def.counters.find(c => c.key === ek);
      globalThis.ui?.notifications?.warn?.(`${def.name}: недостаточно «${eDef?.label || ek}» (нужно ${eNeed}, есть ${eAvail}).`);
      return {
        ok: false,
        reason: "insufficient-resource",
        counter: ek,
        required: eNeed,
        available: eAvail,
        state: cur
      };
    }
  }

  const capMain = Number(cur.caps[counterDef?.capKey]) || 0;
  let nextState = cost > 0 ? mutateEngineCounter(cur, counterKey, -cost, capMain) : cur;
  const costParts = cost > 0 ? [`−${cost} ${counterDef?.label || counterKey} (${nextState.counters[counterKey]}/${capMain})`] : ["Тактическое действие"];

  for (const [ek, ev] of extraCosts) {
    const eNeed = Math.max(0, Number(ev) || 0);
    const eDef = def.counters.find(c => c.key === ek);
    const eCap = Number(cur.caps[eDef?.capKey]) || 0;
    nextState = mutateEngineCounter(nextState, ek, -eNeed, eCap);
    costParts.push(`−${eNeed} ${eDef?.label || ek} (${nextState.counters[ek]}/${eCap})`);
  }

  const effects = [];
  if (spend.fx?.setToggle) {
    const tk = spend.fx.setToggle.key;
    const tv = Boolean(spend.fx.setToggle.value);
    nextState = { ...nextState, toggles: { ...nextState.toggles, [tk]: tv } };
    const tDef = (def.toggles || []).find(t => t.key === tk);
    effects.push(`${tDef?.label || tk}: ${tv ? "активно" : "отключено"}`);
  }
  if (spend.fx?.clearAllFatigue) {
    const curFatigue = Number(actor.system?.fatigue?.value) || 0;
    if (curFatigue > 0 && typeof actor.update === "function") {
      await actor.update({ "system.fatigue.value": 0 });
      effects.push(`Усталость снята: ${curFatigue} → 0`);
    } else if (curFatigue > 0) {
      effects.push(`Усталость к снятию: ${curFatigue} → 0`);
    }
  }
  if (spend.fx?.addAblativeFromCap) {
    const amount = Math.max(0, Number(nextState.caps?.[spend.fx.addAblativeFromCap]) || 0);
    if (amount > 0) {
      const targetTokens = [...(globalThis.game?.user?.targets ?? [])];
      const fallbackTokens = targetTokens.length ? targetTokens : [...(globalThis.canvas?.tokens?.controlled ?? [])];
      const recipients = fallbackTokens
        .map(t => t?.actor ?? t?.document?.actor)
        .filter(Boolean);
      const uniqueTargets = recipients.length
        ? [...new Map(recipients.map(a => [actorInstanceKey(a) || a, a])).values()]
        : [actor];
      const ablativeLabel = spend.fx.ablativeLabel || spend.name;
      const granted = [];
      for (const tgt of uniqueTargets) {
        if (!canEditActor(tgt)) {
          effects.push(`${tgt.name || "Цель"}: нет прав выдать +${amount} Аблативных Ран`);
          continue;
        }
        await addAblativeLayer(tgt, {
          label: ablativeLabel,
          value: amount,
          source: def.slug || "maester"
        });
        granted.push(tgt.name || "Цель");
      }
      if (granted.length) {
        effects.push(`${ablativeLabel} (+${amount} Аблативных Ран): ${granted.join(", ")}`);
      }
    }
  }

  await saveEngineState(actor, def, nextState);

  const lines = [esc(spend.text)];
  for (const eff of effects) {
    lines.push(`<strong>Эффект:</strong> ${esc(eff)}`);
  }

  await postChatCard({
    actor,
    title: `${def.name}: ${spend.name}`,
    subtitle: def.hasStages ? `${esc(def.god)} · Стадия Пакта ${nextState.stage}` : esc(def.god),
    lines,
    footer: esc(costParts.join(" · ")),
    cls: `wda-theme-${def.theme || "chaos"}`
  });

  return {
    ok: true,
    state: nextState,
    spend,
    cost,
    counter: counterKey,
    effects
  };
}

// ── UI: ApplicationV2 (ленивое создание класса — безопасно для Node.js) ──────

let _EliteEngineHubClass = null;
const _openInstances = new Map();

function renderPipsHtml(counterKey, current, max, editable = true) {
  const safeMax = clamp(max, 0, 24);
  if (safeMax <= 0) return `<span class="wda-muted">0</span>`;
  let out = "";
  for (let i = 1; i <= safeMax; i++) {
    const on = i <= current;
    out += `<button type="button" class="wda-pip ${on ? "is-on" : ""}" data-wda-pip="${esc(counterKey)}" data-val="${i}" title="${i}/${safeMax}" aria-label="${esc(counterKey)} ${i} из ${safeMax}" ${!editable ? "disabled" : ""}></button>`;
  }
  return out;
}

/**
 * Собрать класс ApplicationV2 для Хаба Элитных Двигателей.
 * Возвращает null, если globalThis.foundry.applications.api.ApplicationV2 недоступен (Node-тесты).
 */
export function createEliteEngineHubClass() {
  const Base = globalThis.foundry?.applications?.api?.ApplicationV2;
  if (!Base) return null;
  if (_EliteEngineHubClass) return _EliteEngineHubClass;

  class EliteEngineHub extends Base {
    static DEFAULT_OPTIONS = {
      id: "wda-elite-engine-hub",
      classes: ["warhammer-dbc", "wda-window", "wda-elite-hub"],
      window: {
        title: "Элитные Двигатели — Core Chaos & Кастом",
        resizable: true,
        icon: "fa-solid fa-crown"
      },
      position: { width: 760, height: 680 }
    };

    constructor(actor, opts = {}) {
      const instKey = actorInstanceKey(actor);
      super({ ...opts, id: instKey ? `wda-elite-hub-${sanitizeDomId(instKey)}` : "wda-elite-engine-hub" });
      this._actor = actor || null;
      this._actorKey = instKey;
      const actorDefs = actor ? getEngineDefsForActor(actor) : [];
      this._activeKey = opts.engineKey || actorDefs[0]?.key || Object.keys(CORE_ELITE_ENGINES)[0];
      this._hooks = [];
    }

    get title() {
      const name = this._actor?.name ? ` — ${this._actor.name}` : "";
      return `Элитные Двигатели${name}`;
    }

    _matchesThisActor(doc) {
      if (!this._actor || !doc) return false;
      const myKey = actorInstanceKey(this._actor);
      const docKey = actorInstanceKey(doc);
      if (myKey && docKey && myKey === docKey) return true;
      const tokActorKey = doc.actor ? actorInstanceKey(doc.actor) : "";
      if (myKey && tokActorKey && myKey === tokActorKey) return true;
      if (this._actor.token?.id && doc.id && this._actor.token.id === doc.id) return true;
      return false;
    }

    _ensureHooks() {
      if (this._hooks.length > 0 || !globalThis.Hooks?.on) return;
      const onUpdate = (doc) => {
        if (!this._actor || !this.rendered) return;
        if (this._matchesThisActor(doc)) this.render();
      };
      const onDelete = (doc) => {
        if (!this._actor) return;
        if (this._matchesThisActor(doc)) this.close();
      };
      this._hooks.push(["updateActor", globalThis.Hooks.on("updateActor", onUpdate)]);
      this._hooks.push(["deleteActor", globalThis.Hooks.on("deleteActor", onDelete)]);
      this._hooks.push(["deleteToken", globalThis.Hooks.on("deleteToken", onDelete)]);
    }

    _renderIfNoHook() {
      if (this._hooks.length === 0) this.render();
    }

    async close(options = {}) {
      if (globalThis.Hooks?.off) {
        for (const [name, id] of this._hooks) {
          globalThis.Hooks.off(name, id);
        }
      }
      this._hooks = [];
      const key = this._actorKey || actorInstanceKey(this._actor);
      if (key) _openInstances.delete(key);
      return super.close(options);
    }

    async _renderHTML() {
      this._ensureHooks();
      const actor = this._actor;
      if (!actor) {
        return `<div class="wda-shell"><div class="wda-empty">Выберите токен или актора, чтобы открыть Хаб Элитных Двигателей.</div></div>`;
      }

      const editable = canEditActor(actor);
      const customEnabled = getSetting("enableCustomElites", true);
      const actorDefs = getEngineDefsForActor(actor);
      const allDefs = Object.values(CORE_ELITE_ENGINES).filter(d => customEnabled || d.slug !== "zagonshchik");
      const visibleDefs = actorDefs.length > 0 ? actorDefs : allDefs;

      if (!resolveEngineDef(this._activeKey)) {
        this._activeKey = visibleDefs[0].key;
      }
      const def = resolveEngineDef(this._activeKey);
      const state = getEngineState(actor, def.key);
      const isOwnedElite = actorDefs.some(d => d.key === def.key);

      const tabsHtml = visibleDefs.map(d => `
        <button type="button" class="wda-tab ${d.key === def.key ? "is-active" : ""}" data-wda-engine-tab="${esc(d.key)}">
          <i class="${esc(d.icon)}" aria-hidden="true"></i>
          <span>${esc(d.name)}</span>
        </button>`).join("");

      const allSelectHtml = actorDefs.length > 0
        ? `<select class="wda-select wda-engine-switcher" data-wda-switch-any aria-label="Открыть другой двигатель">
             <option value="">+ Все двигатели…</option>
             ${allDefs.map(d => `<option value="${esc(d.key)}" ${d.key === def.key ? "selected" : ""}>${esc(d.name)} (${esc(d.god)})</option>`).join("")}
           </select>`
        : "";

      const stageBarHtml = def.hasStages ? `
        <section class="wda-panel">
          <div class="wda-panel-head">
            <span class="wda-panel-title">Стадия Пакта</span>
            <span class="wda-badge">Стадия ${esc(state.stage)} / ${esc(def.maxStage)}</span>
          </div>
          <div class="wda-stage-bar">
            ${Array.from({ length: (def.maxStage ?? 5) + 1 }, (_, s) => `
              <button type="button" class="wda-stage-btn ${s === state.stage ? "is-active" : ""}" data-wda-stage="${s}" ${!editable ? "disabled" : ""}>
                Стадия ${s}
              </button>`).join("")}
          </div>
        </section>` : "";

      const capsHtml = (def.capLabels || []).length ? `
        <section class="wda-caps-grid">
          ${def.capLabels.map(cl => {
            const raw = state.caps[cl.key];
            const valText = (cl.prefix && typeof raw === "number" && raw > 0) ? `${cl.prefix}${raw}` : String(raw ?? "—");
            return `<div class="wda-cap-pill">
              <span class="wda-cap-lbl">${esc(cl.label)}</span>
              <strong class="wda-cap-val">${esc(valText)}</strong>
            </div>`;
          }).join("")}
        </section>` : "";

      const countersHtml = def.counters.map(cDef => {
        const curVal = state.counters[cDef.key] ?? 0;
        const maxVal = Number(state.caps[cDef.capKey]) || 0;
        return `
          <div class="wda-counter-row">
            <div class="wda-counter-meta">
              <strong>${esc(cDef.label)}</strong>
              <span class="wda-counter-num">${esc(curVal)} / ${esc(maxVal)}</span>
            </div>
            <div class="wda-counter-controls">
              <button type="button" class="wda-step-btn" data-wda-step="${esc(cDef.key)}" data-delta="-1" title="Уменьшить" ${!editable ? "disabled" : ""}>−</button>
              <div class="wda-pips">${renderPipsHtml(cDef.key, curVal, maxVal, editable)}</div>
              <button type="button" class="wda-step-btn" data-wda-step="${esc(cDef.key)}" data-delta="1" title="Увеличить" ${!editable ? "disabled" : ""}>+</button>
            </div>
          </div>`;
      }).join("");

      const togglesHtml = (def.toggles || []).map(tDef => {
        const on = Boolean(state.toggles[tDef.key]);
        const locked = def.hasStages && (tDef.minStage || 0) > state.stage;
        return `
          <div class="wda-toggle-row ${locked ? "is-locked" : ""}">
            <div class="wda-toggle-info">
              <strong>${esc(tDef.label)}</strong>
              ${tDef.hint ? `<small>${esc(tDef.hint)}</small>` : ""}
            </div>
            <button type="button" class="wda-toggle-btn ${on ? "is-on" : ""}" data-wda-toggle="${esc(tDef.key)}" ${locked || !editable ? "disabled" : ""}>
              ${locked ? `Стадия ${esc(tDef.minStage)}+` : (on ? "АКТИВНО" : "ВЫКЛ")}
            </button>
          </div>`;
      }).join("");

      const listsHtml = (def.lists || []).map(lDef => {
        const entries = state.lists[lDef.key] || [];
        const full = entries.length >= (lDef.max || 8);
        return `
          <section class="wda-panel wda-list-box">
            <div class="wda-panel-head">
              <span class="wda-panel-title">${esc(lDef.label)}</span>
              <span class="wda-badge">${esc(entries.length)} / ${esc(lDef.max)}</span>
            </div>
            <div class="wda-tags">
              ${entries.length
                ? entries.map((entry, idx) => `
                  <span class="wda-tag">
                    <span>${esc(entry)}</span>
                    <button type="button" class="wda-tag-del" data-wda-list-del="${esc(lDef.key)}" data-idx="${idx}" title="Удалить" ${!editable ? "disabled" : ""}>×</button>
                  </span>`).join("")
                : `<span class="wda-muted">Список пуст</span>`}
            </div>
            <div class="wda-list-add">
              <input type="text" class="wda-input" data-wda-list-input="${esc(lDef.key)}" placeholder="${esc(lDef.placeholder || "Добавить...")}" ${full || !editable ? "disabled" : ""}>
              <button type="button" class="wda-btn" data-wda-list-add="${esc(lDef.key)}" ${full || !editable ? "disabled" : ""}>Добавить</button>
            </div>
          </section>`;
      }).join("");

      const spendsHtml = def.spends.map((sp, idx) => {
        const cKey = sp.counter || def.primaryCounter;
        const cDef = def.counters.find(c => c.key === cKey);
        const curVal = Number(state.counters[cKey]) || 0;
        const cost = sp.cost != null ? Math.max(0, Number(sp.cost) || 0) : 1;
        const stageLocked = def.hasStages && (Number(sp.minStage) || 0) > state.stage;
        let extraLack = false;
        const extraBadges = [];
        if (sp.extraCost) {
          for (const [ek, ev] of Object.entries(sp.extraCost)) {
            const eDef = def.counters.find(c => c.key === ek);
            if ((Number(state.counters[ek]) || 0) < Number(ev)) extraLack = true;
            extraBadges.push(`${ev} ${eDef?.label || ek}`);
          }
        }
        const disabled = !editable || stageLocked || (cost > 0 && curVal < cost) || extraLack;
        const badgeParts = [];
        if (cost > 0) badgeParts.push(`${cost} ${cDef?.label || cKey}`);
        badgeParts.push(...extraBadges);
        const costBadge = badgeParts.length ? badgeParts.join(" + ") : "Свободно / Тактика";
        return `
          <button type="button" class="wda-spend-btn ${disabled ? "is-disabled" : ""}" data-wda-spend="${idx}" ${disabled ? "disabled" : ""}>
            <div class="wda-spend-head">
              <strong>${esc(sp.name)}</strong>
              <span class="wda-cost-badge">${esc(costBadge)}</span>
            </div>
            <div class="wda-spend-desc">${esc(sp.text)}</div>
            ${stageLocked ? `<div class="wda-stage-lock">Требуется Стадия Пакта ${esc(sp.minStage)}</div>` : ""}
          </button>`;
      }).join("");

      return `
        <div class="wda-shell wda-theme-${esc(def.theme || "chaos")}">
          <header class="wda-header">
            <div class="wda-title-block">
              <div class="wda-title-main">
                <i class="${esc(def.icon)}" aria-hidden="true"></i>
                <span>${esc(def.name)}</span>
                <span class="wda-actor-chip">${esc(actor.name)}</span>
              </div>
              <div class="wda-subtitle">${esc(def.subtitle)}${!isOwnedElite ? " · (предпросмотр)" : ""}${!editable ? " · только чтение" : ""}</div>
            </div>
            <div class="wda-header-actions">${allSelectHtml}</div>
          </header>

          <nav class="wda-tabs" role="tablist">${tabsHtml}</nav>

          <div class="wda-scroll">
            ${stageBarHtml}
            ${capsHtml}
            <section class="wda-panel">
              <div class="wda-panel-head">
                <span class="wda-panel-title">Счётчики ресурсов</span>
              </div>
              <div class="wda-counters">${countersHtml}</div>
              ${togglesHtml ? `<div class="wda-toggles">${togglesHtml}</div>` : ""}
            </section>
            ${listsHtml}
            <section class="wda-panel">
              <div class="wda-panel-head">
                <span class="wda-panel-title">Траты и Способности</span>
              </div>
              <div class="wda-spend-list">${spendsHtml}</div>
            </section>
          </div>

          <footer class="wda-footer">
            <button type="button" class="wda-btn wda-btn-warn" data-wda-reset ${!editable ? "disabled" : ""}>
              <i class="fa-solid fa-rotate-left" aria-hidden="true"></i> Сброс ресурсов
            </button>
            <button type="button" class="wda-btn" data-wda-close>Закрыть</button>
          </footer>
        </div>`;
    }

    _replaceHTML(result, content) {
      const prevScrollTop = content.querySelector(".wda-scroll")?.scrollTop ?? 0;
      content.innerHTML = result;
      const nextScroll = content.querySelector(".wda-scroll");
      if (nextScroll && prevScrollTop > 0) nextScroll.scrollTop = prevScrollTop;
    }

    _onRender() {
      const root = this.element;
      if (!root || !this._actor) return;
      const actor = this._actor;
      const key = this._activeKey;

      root.querySelectorAll("[data-wda-engine-tab]").forEach(btn => {
        btn.addEventListener("click", (ev) => {
          ev.preventDefault();
          this._activeKey = btn.dataset.wdaEngineTab;
          this.render();
        });
      });

      root.querySelector("[data-wda-switch-any]")?.addEventListener("change", (ev) => {
        const nextKey = ev.currentTarget.value;
        if (nextKey && resolveEngineDef(nextKey)) {
          this._activeKey = nextKey;
          this.render();
        }
      });

      root.querySelectorAll("[data-wda-stage]").forEach(btn => {
        btn.addEventListener("click", async (ev) => {
          ev.preventDefault();
          await setEngineStage(actor, key, Number(btn.dataset.wdaStage));
          this._renderIfNoHook();
        });
      });

      root.querySelectorAll("[data-wda-pip]").forEach(btn => {
        btn.addEventListener("click", async (ev) => {
          ev.preventDefault();
          const cKey = btn.dataset.wdaPip;
          const clickedVal = Number(btn.dataset.val);
          const curVal = getEngineState(actor, key)?.counters?.[cKey] ?? 0;
          const targetVal = curVal === clickedVal ? clickedVal - 1 : clickedVal;
          await updateEngineCounter(actor, key, cKey, targetVal, { exact: true });
          this._renderIfNoHook();
        });
      });

      root.querySelectorAll("[data-wda-step]").forEach(btn => {
        btn.addEventListener("click", async (ev) => {
          ev.preventDefault();
          await updateEngineCounter(actor, key, btn.dataset.wdaStep, Number(btn.dataset.delta));
          this._renderIfNoHook();
        });
      });

      root.querySelectorAll("[data-wda-toggle]").forEach(btn => {
        btn.addEventListener("click", async (ev) => {
          ev.preventDefault();
          await toggleEngineFlag(actor, key, btn.dataset.wdaToggle);
          this._renderIfNoHook();
        });
      });

      root.querySelectorAll("[data-wda-list-add]").forEach(btn => {
        btn.addEventListener("click", async (ev) => {
          ev.preventDefault();
          const lKey = btn.dataset.wdaListAdd;
          const inp = root.querySelector(`[data-wda-list-input="${lKey}"]`);
          if (!inp?.value?.trim()) return;
          await addEngineListEntry(actor, key, lKey, inp.value);
          this._renderIfNoHook();
        });
      });

      root.querySelectorAll("[data-wda-list-input]").forEach(inp => {
        inp.addEventListener("keydown", async (ev) => {
          if (ev.key !== "Enter") return;
          ev.preventDefault();
          const lKey = inp.dataset.wdaListInput;
          if (!inp.value.trim()) return;
          await addEngineListEntry(actor, key, lKey, inp.value);
          this._renderIfNoHook();
        });
      });

      root.querySelectorAll("[data-wda-list-del]").forEach(btn => {
        btn.addEventListener("click", async (ev) => {
          ev.preventDefault();
          await removeEngineListEntry(actor, key, btn.dataset.wdaListDel, Number(btn.dataset.idx));
          this._renderIfNoHook();
        });
      });

      root.querySelectorAll("[data-wda-spend]").forEach(btn => {
        btn.addEventListener("click", async (ev) => {
          ev.preventDefault();
          if (btn.disabled) return;
          await spendEngineAction(actor, key, Number(btn.dataset.wdaSpend));
          this._renderIfNoHook();
        });
      });

      root.querySelector("[data-wda-reset]")?.addEventListener("click", async (ev) => {
        ev.preventDefault();
        await resetEngineState(actor, key);
        this._renderIfNoHook();
      });

      root.querySelector("[data-wda-close]")?.addEventListener("click", (ev) => {
        ev.preventDefault();
        this.close();
      });
    }
  }

  _EliteEngineHubClass = EliteEngineHub;
  return _EliteEngineHubClass;
}

/**
 * Открыть Хаб Элитных Двигателей для указанного (или активного) актора.
 */
export function openEliteEngineHub(actor = null, opts = {}) {
  const target = actor
    || globalThis.canvas?.tokens?.controlled?.[0]?.actor
    || globalThis.game?.user?.character
    || null;
  if (!target) {
    globalThis.ui?.notifications?.warn?.("Выберите токен или назначьте персонажа для открытия Элитного Двигателя.");
    return null;
  }
  const HubClass = createEliteEngineHubClass();
  if (!HubClass) return null;

  const instKey = actorInstanceKey(target);
  let inst = instKey ? _openInstances.get(instKey) : null;
  if (!inst) {
    inst = new HubClass(target, opts);
    if (instKey) _openInstances.set(instKey, inst);
  } else {
    inst._actor = target;
    inst._actorKey = instKey;
    if (opts.engineKey && resolveEngineDef(opts.engineKey)) {
      inst._activeKey = resolveEngineDef(opts.engineKey).key;
    }
  }
  inst.render({ force: true });
  return inst;
}
