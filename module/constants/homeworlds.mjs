// module/constants/homeworlds.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Родные миры (хоумрул «Адептус Тяпляпус» / Derbius — 26 миров).
//  Чистый листовой модуль без зависимостей, полностью тестируемый в Node.
// ════════════════════════════════════════════════════════════════════════════

const BASE_STATS = new Set(["ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel"]);

const H = (key, name, modsText, featureName, featureText, fx = {}) => Object.freeze({
  key,
  name,
  modsText,
  featureName,
  featureText,
  fx: Object.freeze(fx)
});

/**
 * Все 26 родных миров из документа «Адептус Тяпляпус: Родные миры» (Derbius).
 * Порядок 1..26 соответствует таблице документа (можно бросать 1d26).
 */
export const HOMEWORLDS = Object.freeze([
  H("feral", "Дикий", "+3 S, +3 T, −3 F", "Старые Пути",
    "В руках персонажа любое примитивное оружие теряет качество Primitive и получает качество Proven (3).",
    { chars: { s: 3, t: 3, fel: -3 }, autoMech: "primitiveToProven3" }),

  H("voidborn", "Пустота", "+3 I, +3 W, −3 S", "Из пустоты",
    "Персонаж в невесомости тратит на полудвижение полудействие вместо полного действия, получает +20 к тестам против вращения и умение Trade (Voidfarer) +0.",
    { chars: { int: 3, wp: 3, s: -3 }, skills: ["Trade (Voidfarer)"] }),

  H("frontier", "Пограничный", "+3 BS, +3 P, −3 F", "Надейся на себя",
    "Персонаж получает +20 к навыку Tech-Use, когда добавляет личные модификации к оружию, и +10, когда ремонтирует свои вещи.",
    { chars: { bs: 3, per: 3, fel: -3 }, testNotes: [{ skill: "techUse", mod: 20, label: "Модификация оружия (Пограничный)" }, { skill: "techUse", mod: 10, label: "Ремонт своих вещей (Пограничный)" }] }),

  H("hive", "Мир-улей", "+3 A, +3 P, −3 W", "Бесчисленные Толпы в Металлических Горах",
    "Персонаж игнорирует толпы при движении, считая их за открытую местность. В закрытом помещении получает бонус +20 к проверкам Navigate (Surface).",
    { chars: { ag: 3, per: 3, wp: -3 }, testNotes: [{ skill: "navigation", mod: 20, label: "Navigate (Surface) в помещении (Мир-улей)" }] }),

  H("shrine", "Мир-храм", "+3 F, +3 W, −3 P", "Пламенная вера",
    "Всякий раз, когда персонаж тратит очко Бесчестия/Судьбы, игрок бросает 1d10. При выпадении 1 общее количество очков не уменьшается.",
    { chars: { fel: 3, wp: 3, per: -3 }, autoMech: "shrineRefundOn1" }),

  H("highborn", "Знать", "+3 F, +3 I, −3 T", "Привычка к власти",
    "Персонаж получает +5 на тест Command(F) при командовании прямыми подчинёнными, +10 к Лояльности всех миньонов и Common Lore (Intrigue) +0.",
    { chars: { fel: 3, int: 3, t: -3 }, skills: ["Common Lore (Intrigue)"], minionLoyaltyBonus: 10, testNotes: [{ skill: "command", mod: 5, label: "Прямые подчинённые (Знать)" }] }),

  H("garden", "Мир-сад", "+3 F, +3 A, −3 T", "Безмятежность Зелени",
    "Персонаж уменьшает вдвое действие любого результата из таблицы Шока или Ментальных травм и получает +10 ко всем проверкам на Подавление Травм и Расстройств.",
    { chars: { fel: 3, ag: 3, t: -3 }, suppressionBonus: 10, halfShockTrauma: true }),

  H("death", "Мир смерти", "+3 A, +3 P, −3 F", "Паранойя Выжившего",
    "Когда персонажа застали Врасплох, атаки по нему не получают бонус +30.",
    { chars: { ag: 3, per: 3, fel: -3 }, autoMech: "noSurpriseBonus" }),

  H("forge", "Мир-кузня", "+3 I, +3 T, −3 F", "Выросший в труде",
    "Персонаж начинает игру с талантом «Технический Трюк» или «Общие знания (Трущобы/Технологии/Труд) +10».",
    {
      chars: { int: 3, t: 3, fel: -3 },
      optionChoice: {
        label: "Выросший в труде (выберите 1 из 4)",
        options: [
          { id: "techKnock", label: "Талант «Технический Трюк»", talents: ["Technical Knock"] },
          { id: "loreSump",  label: "Общие знания (Отстойник) +10", skills: ["Common Lore (Sump)+10"] },
          { id: "loreTech",  label: "Общие знания (Технологии) +10", skills: ["Common Lore (Tech)+10"] },
          { id: "loreToil",  label: "Общие знания (Труд) +10", skills: ["Common Lore (Toil)+10"] }
        ]
      }
    }),

  H("feudal", "Феодальный", "+3 P, +3 WS, −3 I", "Житие тяжкое",
    "Персонаж получает +1 к S.b для расчёта своей грузоподъёмности.",
    { chars: { per: 3, ws: 3, int: -3 }, carrySbBonus: 1 }),

  H("research", "Исследовательская станция", "+3 P, +3 I, −3 F", "Погоня за знаниями",
    "Выберите Int.b × 2 специализаций из Scholastic Lore и Forbidden Lore. Эти специализации всегда считаются Дружественными при покупке за опыт.",
    { chars: { per: 3, int: 3, fel: -3 }, friendlyLorePicks: true }),

  H("penal", "Мир-тюрьма", "+3 F, +3 A, −3 T", "Палец на Пульсе",
    "Персонаж начинает с первым рангом в Общих знаниях (Преступность), Проницательности, Запретных знаниях (Пираты или Преступный мир), а также получает талант Связи (Преступники или Пираты).",
    {
      chars: { fel: 3, ag: 3, t: -3 },
      skills: ["Common Lore (Crime)", "Scrutiny"],
      skillChoice: { label: "Запретные знания (+0)", options: ["Forbidden Lore (Pirates)", "Forbidden Lore (Underworld)"] },
      talentChoice: { label: "Талант «Связи»", options: ["Peer (Criminals)", "Peer (Pirates)"] }
    }),

  H("agri", "Агромир", "+3 F, +3 S, −3 A", "Сила земли",
    "Персонаж начинает игру с чертой Brutal Charge (2) и +2 Ранами.",
    {
      chars: { fel: 3, s: 3, ag: -3 },
      wounds: 2,
      traits: [{ name: "Brutal Charge (2) / Брутальный Натиск (2)", benefit: "+2 урона при рукопашном Натиске (Агромир: Сила земли).", rating: 2, hasRating: true, effects: {} }]
    }),

  H("quarantine", "Карантинный", "+3 BS, +3 I, −3 S", "Скрытный от природы",
    "Персонаж начинает игру с навыками Stealth +0, Deceive +0 и талантом Light Sleeper.",
    { chars: { bs: 3, int: 3, s: -3 }, skills: ["Stealth", "Deceive"], talents: ["Light Sleeper"] }),

  H("civilized", "Цивилизованный", "+3 W, +3 P, −3 I", "Благословенное Невежество",
    "Когда персонаж получает Порчу от моральных или интеллектуальных причин, он может уменьшить её на 1 (до минимума в 1).",
    { chars: { wp: 3, per: 3, int: -3 }, autoMech: "reduceMentalCor" }),

  H("fortress", "Мир-крепость", "+3 BS, +3 W, −3 F", "Бесконечные враги",
    "Получите «Ненависть» ([выбрать]), с которыми связан мир-крепость, и этот бонус работает также на стрелковых навыках.",
    {
      chars: { bs: 3, wp: 3, fel: -3 },
      customTalent: { base: "Hatred", label: "Враги мира-крепости (Ненависть)", placeholder: "Орки / Хаос / Тираниды / Еретики..." },
      autoMech: "rangedHatred"
    }),

  H("cemetery", "Мир-кладбище", "+3 F, +3 W, −3 P", "Абсолютная вера в прошлое",
    "Один раз за столкновение может потратить очко Бесчестия/Судьбы после провала теста на Страх, чтобы считать его пройденным с 1 степенью успеха, получив 1 очко Порчи.",
    { chars: { fel: 3, wp: 3, per: -3 }, autoMech: "fearPassForInfamy" }),

  H("station", "Космическая станция", "+3 P, +3 I, −3 F", "Никто не говорит по-другому",
    "Персонаж получает «Хорошую Репутацию» ([выбрать]), связанную с тем, кто владел станцией.",
    {
      chars: { per: 3, int: 3, fel: -3 },
      customTalent: { base: "Good Reputation", label: "Владелец станции (Хорошая Репутация)", placeholder: "Имперский Флот / Вольные Торговцы / Механикум..." }
    }),

  H("cardinal", "Кардинальский", "+3 F, +3 W, −3 P", "Священное Воспитание",
    "Персонаж начинает с Общими знаниями (Экклезиархия) +0 и талантом «Связи (Адепта Сороритас)»; ИЛИ с Общими знаниями (Хаос) +0, Лингвистикой (Глифы Хаоса) +0 и +3 Влияния.",
    {
      chars: { fel: 3, wp: 3, per: -3 },
      optionChoice: {
        label: "Священное Воспитание (выберите ветку)",
        options: [
          { id: "imperium", label: "Экклезиархия: Общие знания (Экклезиархия) +0 и Связи (Адепта Сороритас)", skills: ["Common Lore (Ecclesiarchy)"], talents: ["Peer (Adepta Sororitas)"] },
          { id: "chaos",    label: "Культ Хаоса: Общие знания (Хаос) +0, Лингвистика (Глифы Хаоса) +0 и +3 Влияния", skills: ["Common Lore (Chaos)", "Linguistics (Chaos Glyphs)"], infBonus: 3 }
        ]
      }
    }),

  H("warzone", "Военная зона", "+3 A, +3 P, −3 T", "Выживание среди убийц",
    "Выполняя одиночную атаку, персонаж может изменить результат определения места попадания, увеличив или уменьшив результат броска на величину до своего A.b.",
    { chars: { ag: 3, per: 3, t: -3 }, autoMech: "shiftHitLocByAgB" }),

  H("daemon", "Демонический", "+3 W, +3 P, −3 F", "Варп-чутье",
    "Персонаж получает Psyniscience +0 (даже без трейта Psyker, но в этом случае навык нельзя прокачивать) и 1d10 очков Порчи.",
    { chars: { wp: 3, per: 3, fel: -3 }, skills: ["Psyniscience"], corRoll: "1d10", psyniscienceLockWithoutPsyker: true }),

  H("mining", "Добывающий", "+3 S, +3 T, −3 F", "Потом и кровью",
    "Персонаж начинает получать штрафы за усталость, лишь накопив T.b Усталости.",
    { chars: { s: 3, t: 3, fel: -3 }, autoMech: "fatigueThresholdTb" }),

  H("schola", "Схола Прогениум", "+3 WS или +3 BS, +3 W, −3 F", "Закалка",
    "Персонаж ополовинивает любые действующие на него штрафы к тестам W.",
    { chars: { wp: 3, fel: -3 }, orUp: { stats: ["ws", "bs"], amount: 3 }, autoMech: "halveWpPenalties" }),

  H("hellforge", "Адская кузня", "+3 I, +3 T, −3 W", "Дым сожженных душ",
    "Персонаж с адской кузни получает 1d5 очков Порчи и может перебрасывать неуспешные проверки Страха от демонических существ.",
    { chars: { int: 3, t: 3, wp: -3 }, corRoll: "1d5", autoMech: "rerollDaemonFear" }),

  H("pleasure", "Удовольствий", "+3 F, +3 A, −3 W", "Нега разума",
    "Персонаж получает +10 на Подавление Травм и Расстройств и на тесты Зависимости.",
    { chars: { fel: 3, ag: 3, wp: -3 }, suppressionBonus: 10, addictionBonus: 10 }),

  H("industrial", "Промышленный", "+3 I, +3 A, −3 T", "Ну-ка вместе",
    "Персонаж может становиться дополнительным помощником или ассистентом сверх максимального значения для теста.",
    { chars: { int: 3, ag: 3, t: -3 }, autoMech: "extraAssistant" })
]);

export const HOMEWORLD_BY_KEY = Object.freeze(Object.fromEntries(HOMEWORLDS.map(h => [h.key, h])));

/** Найти родной мир по ключу или точному названию. */
export function homeworldByKey(keyOrName) {
  if (!keyOrName) return null;
  const s = String(keyOrName).trim();
  if (HOMEWORLD_BY_KEY[s]) return HOMEWORLD_BY_KEY[s];
  const low = s.toLowerCase().replace(/ё/g, "е");
  return HOMEWORLDS.find(h => h.name.toLowerCase().replace(/ё/g, "е") === low) || null;
}

/** Проверить, относится ли актёр к указанному родному миру (по ключу system.bio.homeworldId или названию черты). */
export function actorHomeworldKey(actor) {
  const sys = actor?.system;
  if (!sys) return "";
  const autoFlag = typeof actor?.getFlag === "function"
    ? actor.getFlag("warhammer-dbc", "homeworldAutoApply")
    : actor?.flags?.["warhammer-dbc"]?.homeworldAutoApply;
  if (sys.bio?.homeworldAutoApply === false || autoFlag === false) return "";
  const id = String(sys.bio?.homeworldId || "").trim();
  if (id && HOMEWORLD_BY_KEY[id]) return id;
  const name = String(sys.bio?.homeworld || "").trim();
  if (name) {
    const byName = homeworldByKey(name);
    if (byName) return byName.key;
  }
  return "";
}

/** Имеет ли актёр активный родной мир с заданным ключом (учитывает и id в биографии, и явную черту особенности). */
export function hasHomeworld(actor, key) {
  if (!actor || !key) return false;
  const autoFlag = typeof actor?.getFlag === "function"
    ? actor.getFlag("warhammer-dbc", "homeworldAutoApply")
    : actor?.flags?.["warhammer-dbc"]?.homeworldAutoApply;
  if (actor?.system?.bio?.homeworldAutoApply === false || autoFlag === false) return false;
  if (actorHomeworldKey(actor) === key) return true;
  const hw = HOMEWORLD_BY_KEY[key];
  if (!hw) return false;
  const featLow = hw.featureName.toLowerCase().replace(/ё/g, "е");
  return (actor.items || []).some(i => i.type === "trait"
    && String(i.name || "").toLowerCase().replace(/ё/g, "е").includes(featLow));
}

export const CIVILIZED_COR_NOTE = "Благословенное Невежество (Цивилизованный мир): получаемая Порча от моральных или интеллектуальных причин уменьшается на 1 (до минимума 1).";

/**
 * Цивилизованный мир («Благословенное Невежество»): при получении Порчи от моральных
 * или интеллектуальных причин уменьшает прирост на 1 (до минимума в 1).
 * @param {object} actor
 * @param {number} amount
 * @param {boolean} [isMental=true]
 * @returns {{ amount: number, raw: number, reduced: number, applied: boolean, note: string }}
 */
export function applyCivilizedCorReduction(actor, amount, isMental = true) {
  const raw = Math.max(0, Math.trunc(Number(amount) || 0));
  if (!isMental || raw <= 1 || !hasHomeworld(actor, "civilized")) {
    return { amount: raw, raw, reduced: 0, applied: false, note: "" };
  }
  const next = Math.max(1, raw - 1);
  const reduced = raw - next;
  return { amount: next, raw, reduced, applied: reduced > 0, note: reduced > 0 ? CIVILIZED_COR_NOTE : "" };
}

/**
 * Разбор списка дружественных специализаций Исследовательской станции (Research Station).
 * Формат записей: "scholasticLore:Occult" | "forbiddenLore:Warp" или просто название специализации.
 */
export function parseFriendlyLoreSpecs(list) {
  const out = [];
  for (const raw of (Array.isArray(list) ? list : [])) {
    const s = String(raw || "").trim();
    if (!s) continue;
    const colon = s.indexOf(":");
    if (colon > 0) {
      const group = s.slice(0, colon).trim();
      const spec = s.slice(colon + 1).trim();
      if ((group === "scholasticLore" || group === "forbiddenLore") && spec) {
        out.push({ group, spec });
      }
    } else {
      out.push({ group: "", spec: s });
    }
  }
  return out;
}

/**
 * Чистый расчёт всех эффектов выбранного Родного мира для мастера создания и актора.
 * @param {string|{
 *   key?: string,
 *   autoApply?: boolean,
 *   statPick?: string,        // schola: "ws" | "bs"
 *   optionId?: string,        // forge / cardinal
 *   skillPick?: string,       // penal: Forbidden Lore choice
 *   talentPick?: string,      // penal: Peer choice
 *   customSpec?: string,      // fortress (Hatred) / station (Good Reputation)
 *   friendlyLores?: string[], // research: ["scholasticLore:Occult", ...]
 *   corRollVal?: number       // daemon (1d10) / hellforge (1d5)
 * }|null} pick
 */
export function resolveHomeworldEffects(pick) {
  const empty = {
    entry: null,
    chars: {},
    wounds: 0,
    infBonus: 0,
    cor: 0,
    corRoll: "",
    skills: [],
    talents: [],
    traits: [],
    friendlyLores: [],
    psyniscienceLock: false,
    unresolved: [],
    summaryText: ""
  };
  if (!pick) return empty;
  const obj = typeof pick === "string" ? { key: pick } : pick;
  const entry = homeworldByKey(obj.key);
  if (!entry) return empty;

  const fx = entry.fx || {};
  const chars = {};
  const addChar = (k, v) => {
    if (!BASE_STATS.has(k) || !v) return;
    chars[k] = (chars[k] || 0) + v;
  };
  for (const [k, v] of Object.entries(fx.chars || {})) addChar(k, Number(v) || 0);

  let wounds = Number(fx.wounds) || 0;
  let infBonus = Number(fx.infBonus) || 0;
  const skills = [...(fx.skills || [])];
  const talents = [...(fx.talents || [])];
  const traits = [...(fx.traits || [])];
  const unresolved = [];

  if (fx.orUp) {
    const allowed = fx.orUp.stats || [];
    const amt = Math.abs(Number(fx.orUp.amount) || 0);
    if (obj.statPick && allowed.includes(obj.statPick)) {
      addChar(obj.statPick, amt);
    } else {
      unresolved.push({ key: entry.key, field: "statPick", reason: `выберите характеристику для +${amt}` });
    }
  }

  if (fx.optionChoice) {
    const opt = (fx.optionChoice.options || []).find(o => o.id === obj.optionId);
    if (opt) {
      if (opt.skills?.length) skills.push(...opt.skills);
      if (opt.talents?.length) talents.push(...opt.talents);
      if (opt.infBonus) infBonus += Number(opt.infBonus) || 0;
    } else {
      unresolved.push({ key: entry.key, field: "optionId", reason: fx.optionChoice.label || "выберите вариант" });
    }
  }

  if (fx.skillChoice) {
    if (obj.skillPick && fx.skillChoice.options.includes(obj.skillPick)) {
      skills.push(obj.skillPick);
    } else {
      unresolved.push({ key: entry.key, field: "skillPick", reason: fx.skillChoice.label || "выберите навык" });
    }
  }

  if (fx.talentChoice) {
    if (obj.talentPick && fx.talentChoice.options.includes(obj.talentPick)) {
      talents.push(obj.talentPick);
    } else {
      unresolved.push({ key: entry.key, field: "talentPick", reason: fx.talentChoice.label || "выберите талант" });
    }
  }

  if (fx.customTalent) {
    const spec = String(obj.customSpec || "").trim();
    if (spec) {
      talents.push(`${fx.customTalent.base} (${spec})`);
    } else {
      unresolved.push({ key: entry.key, field: "customSpec", reason: fx.customTalent.label || "укажите специализацию" });
    }
  }

  const friendlyLores = fx.friendlyLorePicks
    ? [...new Set((Array.isArray(obj.friendlyLores) ? obj.friendlyLores : []).map(s => String(s || "").trim()).filter(Boolean))]
    : [];

  const corRoll = String(fx.corRoll || "");
  const cor = corRoll && Number.isFinite(Number(obj.corRollVal)) && Number(obj.corRollVal) > 0
    ? Math.floor(Number(obj.corRollVal))
    : 0;

  for (const k of Object.keys(chars)) {
    if (!chars[k]) delete chars[k];
  }

  // Черта родного мира создаётся всегда, чтобы её текст и авто-механики были видны на листе актёра.
  const traitTitle = `Родной мир (${entry.name}): ${entry.featureName}`;
  const extraDetail = [];
  if (fx.customTalent && obj.customSpec) extraDetail.push(`Специализация: ${String(obj.customSpec).trim()}.`);
  if (friendlyLores.length) extraDetail.push(`Дружественные знания: ${friendlyLores.map(x => x.replace(/^[^:]+:/, "")).join(", ")}.`);
  const summaryText = `${entry.name} (${entry.modsText}) — ${entry.featureName}: ${entry.featureText}`;

  return {
    entry,
    chars,
    wounds,
    infBonus,
    cor,
    corRoll,
    skills,
    talents,
    traits: [
      {
        name: traitTitle,
        benefit: `${entry.featureText}${extraDetail.length ? ` ${extraDetail.join(" ")}` : ""}`,
        effects: {}
      },
      ...traits
    ],
    friendlyLores,
    psyniscienceLock: Boolean(fx.psyniscienceLockWithoutPsyker),
    unresolved,
    summaryText
  };
}
