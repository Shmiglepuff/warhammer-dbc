// module/constants/squad-mode.mjs
// ═════════════════════════════════════════════════════════════════════════════
//  ОТРЯДНЫЙ РЕЖИМ И КОГЕЗИЯ (Warhammer 40k / Deathwatch / DoomBC).
//  Строгий слой L1: чистые константы, каталоги доктрин и 24 способностей,
//  расчёт максимальной Когезии, нормализация состояния и конструкторы ActiveEffect.
// ═════════════════════════════════════════════════════════════════════════════

import { SKILLS_DEF } from "./skills.mjs";
import { SKILL_RANKS } from "./characteristics.mjs";

const NS = "warhammer-dbc";
const AE_ADD = 2;
const AE_UPGRADE = 4;

/** 5 канонических фракционных доктрин отряда и их пассивы Соло-режима. */
export const SQUAD_FACTIONS = Object.freeze({
  deathwatch: Object.freeze({
    key: "deathwatch",
    name: "Караул Смерти / Астартес",
    shortName: "Караул Смерти",
    leaderBonus: 1,
    color: "#c8a24a",
    icon: "fa-shield-halved",
    soloPassive: Object.freeze({
      name: "Боевая Подготовка Астартес",
      summary: "+10 к Внимательности и +1 к Инициативе в Соло-режиме",
      img: "icons/svg/combat.svg",
      changes: Object.freeze([
        Object.freeze({ key: "wda.init", mode: AE_ADD, value: "1" }),
        Object.freeze({ key: "wda.skill.awareness", mode: AE_ADD, value: "10" })
      ]),
      flags: Object.freeze({ skillBonuses: Object.freeze({ awareness: 10 }), initBonus: 1 })
    })
  }),
  imperialGuard: Object.freeze({
    key: "imperialGuard",
    name: "Имперская Гвардия / Астра Милитарум",
    shortName: "Астра Милитарум",
    leaderBonus: 0,
    color: "#5fa86c",
    icon: "fa-person-rifle",
    soloPassive: Object.freeze({
      name: "Инстинкт Ветерана",
      summary: "+10 к Уклонению и маскировке в укрытии в Соло-режиме",
      img: "icons/svg/shield.svg",
      changes: Object.freeze([
        Object.freeze({ key: "wda.skill.dodge", mode: AE_ADD, value: "10" }),
        Object.freeze({ key: "wda.skill.stealth", mode: AE_ADD, value: "10" }),
        Object.freeze({ key: "wda.armour.all", mode: AE_ADD, value: "1" })
      ]),
      flags: Object.freeze({ skillBonuses: Object.freeze({ dodge: 10, stealth: 10 }), coverBonus: 1 })
    })
  }),
  inquisition: Object.freeze({
    key: "inquisition",
    name: "Свита Инквизиции / Вольный Торговец",
    shortName: "Инквизиция",
    leaderBonus: 1,
    color: "#b84a4a",
    icon: "fa-eye",
    soloPassive: Object.freeze({
      name: "Оперативная Автономия",
      summary: "+10 к Проницательности (Scrutiny) и Сбору сведений в Соло-режиме",
      img: "icons/svg/eye.svg",
      changes: Object.freeze([
        Object.freeze({ key: "wda.skill.scrutiny", mode: AE_ADD, value: "10" }),
        Object.freeze({ key: "wda.skill.inquiry", mode: AE_ADD, value: "10" })
      ]),
      flags: Object.freeze({ skillBonuses: Object.freeze({ scrutiny: 10, inquiry: 10 }) })
    })
  }),
  chaosWarband: Object.freeze({
    key: "chaosWarband",
    name: "Банда Хаоса / Избранные",
    shortName: "Банда Хаоса",
    leaderBonus: 0,
    color: "#9d4edd",
    icon: "fa-skull",
    soloPassive: Object.freeze({
      name: "Эгоизм Варпа",
      summary: "+10 к Запугиванию и +2 к урону в ближнем бою в Соло-режиме",
      img: "icons/svg/skull.svg",
      changes: Object.freeze([
        Object.freeze({ key: "wda.skill.intimidate", mode: AE_ADD, value: "10" }),
        Object.freeze({ key: "system.characteristics.s.bonus", mode: AE_ADD, value: "2" })
      ]),
      flags: Object.freeze({ skillBonuses: Object.freeze({ intimidate: 10 }), meleeDamageBonus: 2 })
    })
  }),
  aeldariHost: Object.freeze({
    key: "aeldariHost",
    name: "Ударный Отряд Эльдар",
    shortName: "Отряд Эльдар",
    leaderBonus: 1,
    color: "#4ecdc4",
    icon: "fa-feather-pointed",
    soloPassive: Object.freeze({
      name: "Танец Одиночки",
      summary: "+10 к Акробатике и +1 м к базовому движению в Соло-режиме",
      img: "icons/svg/wing.svg",
      changes: Object.freeze([
        Object.freeze({ key: "wda.speed", mode: AE_ADD, value: "1" }),
        Object.freeze({ key: "wda.skill.acrobatics", mode: AE_ADD, value: "10" })
      ]),
      flags: Object.freeze({ skillBonuses: Object.freeze({ acrobatics: 10 }), speedBonus: 1 })
    })
  })
});

export const SQUAD_FACTION_LIST = Object.freeze(Object.values(SQUAD_FACTIONS));

/** Типы тактических способностей Отрядного режима. */
export const SQUAD_ABILITY_KINDS = Object.freeze({
  attack:   Object.freeze({ key: "attack",   label: "Атака",   icon: "fa-crosshairs" }),
  defense:  Object.freeze({ key: "defense",  label: "Оборона", icon: "fa-shield-halved" }),
  maneuver: Object.freeze({ key: "maneuver", label: "Манёвр",  icon: "fa-arrows-to-circle" })
});

/**
 * 24 канонические способности Отрядного режима:
 * 8 универсальных + 4 Deathwatch + 3 Imperial Guard + 3 Inquisition + 3 Chaos + 3 Aeldari.
 */
export const SQUAD_MODE_ABILITIES = Object.freeze([
  // ── Универсальные (8) ─────────────────────────────────────────────────────
  Object.freeze({
    id: "bolter_assault",
    name: "Шквал Огня / Bolter Assault",
    faction: "universal",
    kind: "attack",
    cost: 3,
    sustained: false,
    sustainCost: 0,
    action: "Свободное / Полное",
    icon: "fa-crosshairs",
    img: "icons/svg/target.svg",
    summary: "+10 BS/WS и +2 к урону — синхронный штурмовой залп и натиск отряда",
    ruleText: "Все бойцы отряда в зоне поддержки совершают одновременный натиск или залповый огонь. До начала следующего раунда участники в Отрядном режиме получают +10 к BS и WS и +2 к наносимому урону.",
    aeChanges: Object.freeze([
      Object.freeze({ key: "wda.char.bs.mod", mode: AE_ADD, value: "10" }),
      Object.freeze({ key: "wda.char.ws.mod", mode: AE_ADD, value: "10" }),
      Object.freeze({ key: "system.characteristics.s.bonus", mode: AE_ADD, value: "2" })
    ]),
    flags: Object.freeze({ damageBonus: 2, rangedDamageBonus: 2, meleeDamageBonus: 2, syncAssault: true })
  }),
  Object.freeze({
    id: "tactical_advance",
    name: "Тактическое Продвижение",
    faction: "universal",
    kind: "maneuver",
    cost: 1,
    sustained: true,
    sustainCost: 1,
    action: "Полное действие",
    icon: "fa-person-running",
    img: "icons/svg/upgrade.svg",
    summary: "Перебежки между укрытиями с +10 к Уклонению и +2 м движения",
    ruleText: "Отряд прикрывает друг друга короткими перебежками от укрытия к укрытию. Пока способность поддерживается, бойцы получают +2 м к базовой скорости и +10 к Ловкости/Уклонению.",
    aeChanges: Object.freeze([
      Object.freeze({ key: "wda.speed", mode: AE_ADD, value: "2" }),
      Object.freeze({ key: "wda.char.ag.mod", mode: AE_ADD, value: "10" })
    ]),
    flags: Object.freeze({ skillBonuses: Object.freeze({ dodge: 10 }), speedBonus: 2, coverAdvance: true })
  }),
  Object.freeze({
    id: "fire_for_effect",
    name: "Огонь на Поражение",
    faction: "universal",
    kind: "attack",
    cost: 2,
    sustained: false,
    sustainCost: 0,
    action: "Свободное действие",
    icon: "fa-bullseye",
    img: "icons/svg/fire.svg",
    summary: "+10 BS и +2 к Пробитию (Pen) для всех стрелковых атак отряда",
    ruleText: "Бойцы корректируют траектории и концентрируют огонь по уязвимым точкам. До следующего хода лидера стрелковые атаки отряда получают +10 к BS и +2 к Пробитию (Pen).",
    aeChanges: Object.freeze([
      Object.freeze({ key: "wda.char.bs.mod", mode: AE_ADD, value: "10" })
    ]),
    flags: Object.freeze({ penBonus: 2, rangedOnly: true })
  }),
  Object.freeze({
    id: "strongpoint",
    name: "Опорный Пункт",
    faction: "universal",
    kind: "defense",
    cost: 2,
    sustained: true,
    sustainCost: 1,
    action: "Полное действие",
    icon: "fa-tower-observation",
    img: "icons/svg/castle.svg",
    summary: "+2 AP ко всем зонам и +20 к тестам против Подавления",
    ruleText: "Отряд занимает круговую оборону и уплотняет огневой периметр. Пока позиция удерживается, каждый боец получает +2 AP ко всем зонам тела и +20 к сопротивлению Подавлению (+10 к Воле).",
    aeChanges: Object.freeze([
      Object.freeze({ key: "wda.armour.all", mode: AE_ADD, value: "2" }),
      Object.freeze({ key: "wda.char.wp.mod", mode: AE_ADD, value: "10" })
    ]),
    flags: Object.freeze({ armorAllBonus: 2, pinningResistBonus: 20 })
  }),
  Object.freeze({
    id: "regroup",
    name: "Перегруппировка",
    faction: "universal",
    kind: "maneuver",
    cost: 1,
    sustained: false,
    sustainCost: 0,
    action: "Полудействие",
    icon: "fa-arrows-to-circle",
    img: "icons/svg/aura.svg",
    summary: "Мгновенный выход из Подавления/Шока и +10 к Уклонению до след. хода",
    ruleText: "По команде лидера бойцы смыкают ряды, мгновенно сбрасывая Подавление и Шок, и получают +10 к Уклонению (Ag) и +1 к Инициативе до начала следующего раунда.",
    aeChanges: Object.freeze([
      Object.freeze({ key: "wda.skill.dodge", mode: AE_ADD, value: "10" }),
      Object.freeze({ key: "wda.init", mode: AE_ADD, value: "1" })
    ]),
    flags: Object.freeze({ clearsConditions: Object.freeze(["pinned", "stunned"]), skillBonuses: Object.freeze({ dodge: 10 }) })
  }),
  Object.freeze({
    id: "furious_charge",
    name: "Яростный Натиск",
    faction: "universal",
    kind: "attack",
    cost: 2,
    sustained: false,
    sustainCost: 0,
    action: "Свободное действие",
    icon: "fa-khanda",
    img: "icons/svg/sword.svg",
    summary: "+10 WS, +2 м к дальности Натиска и +2 к урону в ближнем бою",
    ruleText: "Отряд единой волной врезается в строй врага. До конца раунда бойцы получают +10 к WS, +2 м к скорости/дальности Натиска и +2 к урону в ближнем бою.",
    aeChanges: Object.freeze([
      Object.freeze({ key: "wda.char.ws.mod", mode: AE_ADD, value: "10" }),
      Object.freeze({ key: "wda.speed", mode: AE_ADD, value: "2" }),
      Object.freeze({ key: "system.characteristics.s.bonus", mode: AE_ADD, value: "2" })
    ]),
    flags: Object.freeze({ chargeRangeBonus: 2, meleeDamageBonus: 2 })
  }),
  Object.freeze({
    id: "suppressing_fire",
    name: "Заградительный Огонь",
    faction: "universal",
    kind: "attack",
    cost: 2,
    sustained: true,
    sustainCost: 1,
    action: "Полное действие",
    icon: "fa-burst",
    img: "icons/svg/explosion.svg",
    summary: "Штраф Подавления по врагам усилен на −10, отряд получает +10 BS при подавлении",
    ruleText: "Перекрёстный огонь прижимает противника к земле. Тесты Воли врагов против Подавления получают дополнительный штраф −10, а бойцы отряда получают +10 к BS при ведении подавляющего огня.",
    aeChanges: Object.freeze([
      Object.freeze({ key: "wda.char.bs.mod", mode: AE_ADD, value: "10" })
    ]),
    flags: Object.freeze({ suppressionPenalty: -10, pinningTestPenalty: -10 })
  }),
  Object.freeze({
    id: "lead_by_example",
    name: "Личный Пример",
    faction: "universal",
    kind: "defense",
    cost: 2,
    sustained: true,
    sustainCost: 1,
    action: "Свободное действие",
    icon: "fa-flag",
    img: "icons/svg/sun.svg",
    summary: "Отряд использует Волю Лидера и получает +10 к тестам Страха и Морали",
    ruleText: "Стойкость командира вдохновляет весь строй. Пока способность поддерживается, все участники в Отрядном режиме могут использовать Волю (WP) Лидера и получают +10 к тестам Страха и Морали.",
    aeChanges: Object.freeze([
      Object.freeze({ key: "wda.char.wp.mod", mode: AE_ADD, value: "10" })
    ]),
    flags: Object.freeze({ shareLeaderWp: true, fearBonus: 10, moraleBonus: 10 })
  }),

  // ── Караул Смерти / Астартес (4) ──────────────────────────────────────────
  Object.freeze({
    id: "oath_of_moment",
    name: "Клятва Момента",
    faction: "deathwatch",
    kind: "attack",
    cost: 2,
    sustained: true,
    sustainCost: 1,
    action: "Свободное действие",
    icon: "fa-scroll",
    img: "icons/svg/book.svg",
    summary: "+10 WS/BS и переброс промахов против объявленной приоритетной цели",
    ruleText: "Истребительная команда скрепляет обет уничтожить главную угрозу. Бойцы получают +10 к WS и BS, а против названной цели Клятвы могут перебрасывать проваленные броски попадания и иммунны к её Страху.",
    aeChanges: Object.freeze([
      Object.freeze({ key: "wda.char.ws.mod", mode: AE_ADD, value: "10" }),
      Object.freeze({ key: "wda.char.bs.mod", mode: AE_ADD, value: "10" })
    ]),
    flags: Object.freeze({ rerollVsOathTarget: true, moraleImmuneVsOath: true })
  }),
  Object.freeze({
    id: "brotherhood_in_arms",
    name: "Боевое Братство",
    faction: "deathwatch",
    kind: "defense",
    cost: 2,
    sustained: true,
    sustainCost: 1,
    action: "Полудействие",
    icon: "fa-shield-halved",
    img: "icons/svg/shield.svg",
    summary: "+1 доп. Реакция, +10 WS/Парирование и прикрытие плечом к плечу",
    ruleText: "Боевые братья читают движения друг друга без слов. Каждый участник в Отрядном режиме получает +1 дополнительную Реакцию за раунд, +10 к WS и Парированию и может прикрыть союзника в 2 м.",
    aeChanges: Object.freeze([
      Object.freeze({ key: "wda.reactions", mode: AE_ADD, value: "1" }),
      Object.freeze({ key: "wda.char.ws.mod", mode: AE_ADD, value: "10" })
    ]),
    flags: Object.freeze({ extraReactions: 1, skillBonuses: Object.freeze({ parry: 10 }), shoulderToShoulder: true })
  }),
  Object.freeze({
    id: "squad_advance",
    name: "Клиновой Прорыв",
    faction: "deathwatch",
    kind: "maneuver",
    cost: 1,
    sustained: true,
    sustainCost: 1,
    action: "Полудействие",
    icon: "fa-angles-up",
    img: "icons/svg/wing.svg",
    summary: "+2 м движения, +2 к Инициативе и неудержимое продвижение клином",
    ruleText: "Астартес выстраиваются штурмовым клином и прорезают позиции врага. Пока строй сохраняется, отряд получает +2 м к базовой скорости и +2 к Инициативе, игнорируя сложный рельеф при перестроении.",
    aeChanges: Object.freeze([
      Object.freeze({ key: "wda.speed", mode: AE_ADD, value: "2" }),
      Object.freeze({ key: "wda.init", mode: AE_ADD, value: "2" })
    ]),
    flags: Object.freeze({ speedBonus: 2, initBonus: 2, ignoreDifficultTerrain: true })
  }),
  Object.freeze({
    id: "stalwart_defence",
    name: "Несокрушимая Оборона",
    faction: "deathwatch",
    kind: "defense",
    cost: 3,
    sustained: true,
    sustainCost: 1,
    action: "Полное действие",
    icon: "fa-chess-rook",
    img: "icons/svg/tower.svg",
    summary: "+3 AP ко всем зонам, +10 к Стойкости и иммунитет к опрокидыванию",
    ruleText: "Команда смыкает керамитовые щиты в неприступный бастион. Бойцы получают +3 AP ко всем зонам тела, +10 к Стойкости (T) и не могут быть сбиты с ног или отброшены.",
    aeChanges: Object.freeze([
      Object.freeze({ key: "wda.armour.all", mode: AE_ADD, value: "3" }),
      Object.freeze({ key: "wda.char.t.mod", mode: AE_ADD, value: "10" })
    ]),
    flags: Object.freeze({ armorAllBonus: 3, immuneKnockdown: true })
  }),

  // ── Имперская Гвардия / Астра Милитарум (3) ───────────────────────────────
  Object.freeze({
    id: "first_rank_fire",
    name: "Первая Шеренга — Огонь!",
    faction: "imperialGuard",
    kind: "attack",
    cost: 2,
    sustained: false,
    sustainCost: 0,
    action: "Полудействие",
    icon: "fa-person-rifle",
    img: "icons/svg/target.svg",
    summary: "+10 BS и дополнительный залп из лазганов и скорострельного оружия",
    ruleText: "Отточенный веками устав Астра Милитарум: отделение ведёт непрерывный шереножный огонь. Бойцы получают +10 к BS и +1 дополнительный выстрел при стрельбе из базового лазерного или скорострельного оружия.",
    aeChanges: Object.freeze([
      Object.freeze({ key: "wda.char.bs.mod", mode: AE_ADD, value: "10" })
    ]),
    flags: Object.freeze({ extraLasShot: 1, volleyDrill: true })
  }),
  Object.freeze({
    id: "fix_bayonets",
    name: "Примкнуть Штыки!",
    faction: "imperialGuard",
    kind: "attack",
    cost: 2,
    sustained: false,
    sustainCost: 0,
    action: "Свободное действие",
    icon: "fa-hand-fist",
    img: "icons/svg/sword.svg",
    summary: "+10 WS, +10 WP против Страха и +2 к урону в штыковой атаке",
    ruleText: "С лязгом примыкаются штыки, и гвардейцы идут в отчаянную рукопашную. До конца раунда отряд получает +10 к WS, +10 к Воле (WP) против Страха и +2 к урону в ближнем бою.",
    aeChanges: Object.freeze([
      Object.freeze({ key: "wda.char.ws.mod", mode: AE_ADD, value: "10" }),
      Object.freeze({ key: "wda.char.wp.mod", mode: AE_ADD, value: "10" }),
      Object.freeze({ key: "system.characteristics.s.bonus", mode: AE_ADD, value: "2" })
    ]),
    flags: Object.freeze({ meleeDamageBonus: 2, bayonetCharge: true })
  }),
  Object.freeze({
    id: "bring_it_down",
    name: "Валите Его!",
    faction: "imperialGuard",
    kind: "attack",
    cost: 2,
    sustained: false,
    sustainCost: 0,
    action: "Полудействие",
    icon: "fa-crosshairs",
    img: "icons/svg/fire.svg",
    summary: "+15 BS и +3 к Пробитию (Pen) по крупной или тяжелобронированной цели",
    ruleText: "Сержант указывает цель для тяжёлых расчётов и мельта-стрелков. Все стрелковые атаки отряда по выбранному монстру, технике или элитной цели получают +15 к BS и +3 к Пробитию (Pen).",
    aeChanges: Object.freeze([
      Object.freeze({ key: "wda.char.bs.mod", mode: AE_ADD, value: "15" })
    ]),
    flags: Object.freeze({ penBonus: 3, vsArmoredOrMassive: true })
  }),

  // ── Свита Инквизиции / Вольный Торговец (3) ───────────────────────────────
  Object.freeze({
    id: "inquisitorial_mandate",
    name: "Мандат Инквизиции",
    faction: "inquisition",
    kind: "defense",
    cost: 2,
    sustained: true,
    sustainCost: 1,
    action: "Свободное действие",
    icon: "fa-scale-balanced",
    img: "icons/svg/holy-shield.svg",
    summary: "+15 WP и +10 Fel — нерушимый авторитет и защита разума от порчи",
    ruleText: "Печать Розария и непоколебимая вера сплачивают аколитов перед лицом ереси. Отряд получает +15 к Воле (WP), +10 к Товариществу (Fel) и бонус к сопротивлению Страху, контролю разума и Порче.",
    aeChanges: Object.freeze([
      Object.freeze({ key: "wda.char.wp.mod", mode: AE_ADD, value: "15" }),
      Object.freeze({ key: "wda.char.fel.mod", mode: AE_ADD, value: "10" })
    ]),
    flags: Object.freeze({ fearBonus: 15, corruptionResistBonus: 10 })
  }),
  Object.freeze({
    id: "witch_hunt",
    name: "Охота на Ведьм",
    faction: "inquisition",
    kind: "attack",
    cost: 2,
    sustained: true,
    sustainCost: 1,
    action: "Полудействие",
    icon: "fa-fire-flame-curved",
    img: "icons/svg/lightning.svg",
    summary: "+10 WS/BS, +10 WP против психосил и +2 к урону по псайкерам и демонам",
    ruleText: "Свита переходит на протокол зачистки псайкеров и варп-сущностей. Бойцы получают +10 к WS, BS и Воле (WP) при сопротивлении психосилам и +2 к урону по псайкерам и демонам.",
    aeChanges: Object.freeze([
      Object.freeze({ key: "wda.char.ws.mod", mode: AE_ADD, value: "10" }),
      Object.freeze({ key: "wda.char.bs.mod", mode: AE_ADD, value: "10" }),
      Object.freeze({ key: "wda.char.wp.mod", mode: AE_ADD, value: "10" })
    ]),
    flags: Object.freeze({ psyResistBonus: 10, antiPsykerDamageBonus: 2 })
  }),
  Object.freeze({
    id: "coordinated_verdict",
    name: "Слаженный Приговор",
    faction: "inquisition",
    kind: "attack",
    cost: 2,
    sustained: false,
    sustainCost: 0,
    action: "Полудействие",
    icon: "fa-gavel",
    img: "icons/svg/eye.svg",
    summary: "+10 BS, +10 Per и +2 к Пробитию при фокусировке огня по отмеченной цели",
    ruleText: "Аколиты отмечают слабые стыки брони и выносят цели смертный приговор. До следующего хода бойцы получают +10 к BS, +10 к Восприятию (Per) и +2 к Пробитию по выбранной цели.",
    aeChanges: Object.freeze([
      Object.freeze({ key: "wda.char.bs.mod", mode: AE_ADD, value: "10" }),
      Object.freeze({ key: "wda.char.per.mod", mode: AE_ADD, value: "10" })
    ]),
    flags: Object.freeze({ penBonus: 2, markedTargetBonus: 10 })
  }),

  // ── Банда Хаоса / Избранные (3) ──────────────────────────────────────────
  Object.freeze({
    id: "dark_pact_assault",
    name: "Натиск Тёмного Пакта",
    faction: "chaosWarband",
    kind: "attack",
    cost: 2,
    sustained: false,
    sustainCost: 0,
    action: "Свободное действие",
    icon: "fa-bolt",
    img: "icons/svg/blood.svg",
    summary: "+10 WS/BS и +3 к урону за счёт кровавой клятвы варбанды",
    ruleText: "Еретики взывают к Губительным Силам в едином порыве резни. До следующего раунда бойцы в Отрядном режиме получают +10 к WS и BS и +3 к урону атак.",
    aeChanges: Object.freeze([
      Object.freeze({ key: "wda.char.ws.mod", mode: AE_ADD, value: "10" }),
      Object.freeze({ key: "wda.char.bs.mod", mode: AE_ADD, value: "10" }),
      Object.freeze({ key: "system.characteristics.s.bonus", mode: AE_ADD, value: "3" })
    ]),
    flags: Object.freeze({ damageBonus: 3, darkPact: true })
  }),
  Object.freeze({
    id: "blood_frenzy",
    name: "Кровавое Неистовство",
    faction: "chaosWarband",
    kind: "attack",
    cost: 2,
    sustained: true,
    sustainCost: 1,
    action: "Свободное действие",
    icon: "fa-skull",
    img: "icons/svg/skull.svg",
    summary: "+15 WS, +1 м движения, Страх (1) и +2 к урону в ближнем бою",
    ruleText: "Варбанда отдаётся ярости битвы. Пока способность поддерживается, бойцы получают +15 к WS, +1 м к скорости, рейтинг Страха 1 и +2 к урону в ближнем бою.",
    aeChanges: Object.freeze([
      Object.freeze({ key: "wda.char.ws.mod", mode: AE_ADD, value: "15" }),
      Object.freeze({ key: "wda.speed", mode: AE_ADD, value: "1" }),
      Object.freeze({ key: "wda.fear", mode: AE_UPGRADE, value: "1" }),
      Object.freeze({ key: "system.characteristics.s.bonus", mode: AE_ADD, value: "2" })
    ]),
    flags: Object.freeze({ meleeDamageBonus: 2, fearRating: 1 })
  }),
  Object.freeze({
    id: "unholy_shield",
    name: "Щит Скверны",
    faction: "chaosWarband",
    kind: "defense",
    cost: 3,
    sustained: true,
    sustainCost: 1,
    action: "Полудействие",
    icon: "fa-shield-virus",
    img: "icons/svg/terror.svg",
    summary: "+2 AP ко всем зонам, варп-поле (25) и +4 аблативных Ран",
    ruleText: "Сотканный из проклятий варп-покров окружает варбанду. Пока способность поддерживается, бойцы получают +2 AP ко всем зонам, Силовое поле рейтинга 25 и +4 аблативных Ран.",
    aeChanges: Object.freeze([
      Object.freeze({ key: "wda.armour.all", mode: AE_ADD, value: "2" }),
      Object.freeze({ key: "wda.forceField", mode: AE_UPGRADE, value: "25" }),
      Object.freeze({ key: "wda.ablative", mode: AE_ADD, value: "4" })
    ]),
    flags: Object.freeze({ armorAllBonus: 2, warpShieldRating: 25, ablativeBonus: 4 })
  }),

  // ── Ударный Отряд Эльдар (3) ──────────────────────────────────────────────
  Object.freeze({
    id: "webway_strike",
    name: "Удар из Паутины",
    faction: "aeldariHost",
    kind: "maneuver",
    cost: 2,
    sustained: false,
    sustainCost: 0,
    action: "Свободное действие",
    icon: "fa-wind",
    img: "icons/svg/daze.svg",
    summary: "+3 Инициативы, +2 м движения и +10 WS/BS при внезапном манёвре",
    ruleText: "Воины Аэльдари обрушиваются на врага с нечеловеческой стремительностью. В этом раунде отряд получает +3 к Инициативе, +2 м к скорости и +10 к WS и BS.",
    aeChanges: Object.freeze([
      Object.freeze({ key: "wda.init", mode: AE_ADD, value: "3" }),
      Object.freeze({ key: "wda.speed", mode: AE_ADD, value: "2" }),
      Object.freeze({ key: "wda.char.ws.mod", mode: AE_ADD, value: "10" }),
      Object.freeze({ key: "wda.char.bs.mod", mode: AE_ADD, value: "10" })
    ]),
    flags: Object.freeze({ ambushStrike: true, initBonus: 3, speedBonus: 2 })
  }),
  Object.freeze({
    id: "battle_focus",
    name: "Боевой Фокус",
    faction: "aeldariHost",
    kind: "maneuver",
    cost: 2,
    sustained: true,
    sustainCost: 1,
    action: "Полудействие",
    icon: "fa-feather-pointed",
    img: "icons/svg/wing.svg",
    summary: "+10 Ag, +2 м движения и +1 доп. Реакция — огонь и манёвр без пауз",
    ruleText: "Отряд движется как единый поток, стреляя на бегу и уходя с линии огня. Пока способность поддерживается, бойцы получают +10 к Ловкости (Ag), +2 м к скорости и +1 дополнительную Реакцию.",
    aeChanges: Object.freeze([
      Object.freeze({ key: "wda.char.ag.mod", mode: AE_ADD, value: "10" }),
      Object.freeze({ key: "wda.speed", mode: AE_ADD, value: "2" }),
      Object.freeze({ key: "wda.reactions", mode: AE_ADD, value: "1" })
    ]),
    flags: Object.freeze({ fireOnTheMove: true, extraReactions: 1 })
  }),
  Object.freeze({
    id: "aspect_harmony",
    name: "Гармония Аспектов",
    faction: "aeldariHost",
    kind: "attack",
    cost: 3,
    sustained: true,
    sustainCost: 1,
    action: "Свободное действие",
    icon: "fa-star",
    img: "icons/svg/sun.svg",
    summary: "+10 WS/BS, +10 Ag и +2 к Пробитию — идеальная синхронность воинов",
    ruleText: "Воины Аспектов сливаются в едином боевом танце Каэла Менша Кхейна. Пока способность поддерживается, отряд получает +10 к WS, BS и Ловкости (Ag), а атаки получают +2 к Пробитию (Pen).",
    aeChanges: Object.freeze([
      Object.freeze({ key: "wda.char.ws.mod", mode: AE_ADD, value: "10" }),
      Object.freeze({ key: "wda.char.bs.mod", mode: AE_ADD, value: "10" }),
      Object.freeze({ key: "wda.char.ag.mod", mode: AE_ADD, value: "10" })
    ]),
    flags: Object.freeze({ penBonus: 2, aspectHarmony: true })
  })
]);

export const SQUAD_ABILITY_BY_ID = Object.freeze(
  Object.fromEntries(SQUAD_MODE_ABILITIES.map(ab => [ab.id, ab]))
);

/** Триггеры потери и восстановления Когезии. */
export const COHESION_TRIGGERS = Object.freeze({
  damage: Object.freeze([
    Object.freeze({ id: "heavy_damage",  delta: -1, label: "Тяжёлое ранение / Крит",     icon: "fa-droplet",              hint: "Боец получил критический урон или потерял половину Ран за удар (−1)" }),
    Object.freeze({ id: "member_down",   delta: -2, label: "Боец выведен из строя",       icon: "fa-skull-crossbones",     hint: "Член отряда без сознания, при смерти или погиб (−2)" }),
    Object.freeze({ id: "fear_failed",   delta: -1, label: "Провал Страха / Подавление",  icon: "fa-face-grimace",         hint: "Член отряда провалил тест Страха, Морали или был Подавлен (−1)" }),
    Object.freeze({ id: "friendly_fire", delta: -1, label: "Огонь по своим / конфликт",   icon: "fa-triangle-exclamation", hint: "Случайный урон союзнику или острый внутренний конфликт (−1)" }),
    Object.freeze({ id: "leader_down",   delta: -3, label: "Лидер повержен",              icon: "fa-crown",                hint: "Командир или Лидер отряда выведен из строя (−3)" })
  ]),
  regain: Object.freeze([
    Object.freeze({ id: "rally_command",   delta: 1, label: "Сплочение (Command)",        icon: "fa-bullhorn",             hint: "Успешный тест Командования для восстановления строя (+1)" }),
    Object.freeze({ id: "kill_elite",      delta: 1, label: "Уничтожен элитный враг",     icon: "fa-crosshairs",           hint: "Убит опасный противник, лидер врагов или крупная угроза (+1)" }),
    Object.freeze({ id: "objective_taken", delta: 2, label: "Задача выполнена",           icon: "fa-flag-checkered",       hint: "Захвачена ключевая точка или выполнена цель миссии (+2)" }),
    Object.freeze({ id: "oath_fulfilled",  delta: 1, label: "Клятва / Доктрина",          icon: "fa-medal",                hint: "Выполнена Клятва Момента или образцовый тактический манёвр (+1)" })
  ])
});

export const COHESION_TRIGGER_BY_ID = Object.freeze(
  Object.fromEntries([
    ...COHESION_TRIGGERS.damage.map(t => [t.id, t]),
    ...COHESION_TRIGGERS.regain.map(t => [t.id, t])
  ])
);

/** Получить способность по ID. */
export function getSquadAbility(id) {
  return SQUAD_ABILITY_BY_ID[String(id || "")] || null;
}

/** Получить все способности, доступные для выбранной доктрины (универсальные + фракционные). */
export function getAbilitiesForFaction(factionKey = "deathwatch") {
  const key = SQUAD_FACTIONS[factionKey] ? factionKey : "deathwatch";
  return SQUAD_MODE_ABILITIES.filter(ab => ab.faction === "universal" || ab.faction === key);
}

const CHAR_LABEL_SHORT = Object.freeze({
  ws: "WS", bs: "BS", s: "S", t: "T", ag: "Ag", int: "Int", per: "Per", wp: "WP", fel: "Fel", inf: "Inf"
});

/** Форматирует одно ActiveEffect-изменение в компактный чип для UI (например, `+10 BS`, `+2 AP`). */
export function formatAeChangeChip(ch) {
  if (!ch || typeof ch.key !== "string") return "";
  const valNum = Number(ch.value);
  const sign = Number.isFinite(valNum) ? (valNum >= 0 ? `+${valNum}` : `${valNum}`) : String(ch.value ?? "");
  const k = ch.key;
  if (k.startsWith("wda.skill.")) {
    const skill = k.slice("wda.skill.".length);
    return `${sign} ${SKILLS_DEF[skill]?.label || skill}`;
  }
  if (k.startsWith("wda.char.") && k.endsWith(".mod")) {
    const stat = k.slice("wda.char.".length, -".mod".length);
    return `${sign} ${CHAR_LABEL_SHORT[stat] || stat.toUpperCase()}`;
  }
  if (k.startsWith("system.characteristics.") && k.endsWith(".bonus")) {
    const stat = k.slice("system.characteristics.".length, -".bonus".length);
    return `${sign} ${CHAR_LABEL_SHORT[stat] || stat.toUpperCase()}.b`;
  }
  if (k === "wda.armour.all" || k === "wda.armor.all") return `${sign} AP`;
  if (k === "wda.init") return `${sign} Иниц.`;
  if (k === "wda.speed") return `${sign} м Движ.`;
  if (k === "wda.reactions") return `${sign} Реакц.`;
  if (k === "wda.fear") return `Страх (${ch.value})`;
  if (k === "wda.forceField") return `Поле ${ch.value}`;
  if (k === "wda.ablative") return `${sign} Аблат.`;
  if (k === "wda.woundsMax") return `${sign} Раны`;
  return `${k} ${sign}`;
}

function _extractFelBonus(actor) {
  const fel = actor?.system?.characteristics?.fel;
  if (!fel || typeof fel !== "object") return 0;
  if (fel.bonus !== undefined && fel.bonus !== null && Number.isFinite(Number(fel.bonus))) {
    return Math.max(0, Math.floor(Number(fel.bonus)));
  }
  const total = Number(fel.total ?? fel.value ?? fel.base ?? 0);
  const baseBonus = Number.isFinite(total) ? Math.max(0, Math.floor(total / 10)) : 0;
  const unnatural = Number(fel.unnatural ?? fel.supernatural ?? 0);
  return baseBonus + (Number.isFinite(unnatural) ? Math.max(0, Math.floor(unnatural)) : 0);
}

function _extractCommandCohesionBonus(actor) {
  const cmd = actor?.system?.skills?.command;
  if (!cmd || typeof cmd !== "object") return 0;

  if (typeof cmd.rank === "string" && SKILL_RANKS[cmd.rank]) {
    const b = SKILL_RANKS[cmd.rank].bonus;
    if (b < 0) return 0;
    return Math.floor(b / 10) + 1;
  }

  if (cmd.rank !== undefined && cmd.rank !== null && Number.isFinite(Number(cmd.rank))) {
    const n = Number(cmd.rank);
    if (n < 0) return 0;
    if (n >= 10) return Math.floor(n / 10) + 1;
    if (n > 0) return Math.floor(n);
    if (cmd.bonus !== undefined && cmd.bonus !== null && Number.isFinite(Number(cmd.bonus))) {
      const b = Number(cmd.bonus);
      return b < 0 ? 0 : Math.floor(b / 10) + 1;
    }
    return cmd.trained === true ? 1 : 0;
  }

  if (cmd.bonus !== undefined && cmd.bonus !== null && Number.isFinite(Number(cmd.bonus))) {
    const b = Number(cmd.bonus);
    if (b < 0) return 0;
    return Math.floor(b / 10) + 1;
  }

  return 0;
}

/**
 * Рассчитать максимальную Когезию отряда по Лидеру и выбранной доктрине.
 * Формула: Fel.b + бонус ранга Command (+1..+5) + бонус доктрины + ручной модификатор (минимум 1).
 */
export function computeMaxCohesion(leaderActor, { factionKey = "deathwatch", bonusMod = 0 } = {}) {
  const fac = SQUAD_FACTIONS[factionKey] || SQUAD_FACTIONS.deathwatch;
  const felBonus = _extractFelBonus(leaderActor);
  const commandBonus = _extractCommandCohesionBonus(leaderActor);
  const factionBonus = Number(fac.leaderBonus) || 0;
  const mod = Number.isFinite(Number(bonusMod)) ? Math.trunc(Number(bonusMod)) : 0;
  const max = Math.max(1, felBonus + commandBonus + factionBonus + mod);

  const parts = [`Fel.b ${felBonus}`];
  if (commandBonus > 0) parts.push(`Command +${commandBonus}`);
  if (factionBonus !== 0) parts.push(`${fac.shortName} ${factionBonus > 0 ? `+${factionBonus}` : factionBonus}`);
  if (mod !== 0) parts.push(`Мод. ${mod > 0 ? `+${mod}` : mod}`);
  const breakdown = `${parts.join(" + ")} = ${max}`;

  return { max, felBonus, commandBonus, factionBonus, bonusMod: mod, breakdown };
}

/** Создать чистое состояние Отрядного режима по умолчанию. */
export function createDefaultSquadState() {
  return {
    name: "Ударный Отряд",
    faction: "deathwatch",
    leaderId: "",
    cohesion: 5,
    maxCohesion: 5,
    bonusMod: 0,
    activeAbilityId: "",
    sustainedAbilityId: "",
    members: [],
    log: []
  };
}

/** Безопасно нормализовать произвольный объект состояния Отрядного режима. */
export function normalizeSquadState(raw) {
  const def = createDefaultSquadState();
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return def;

  const faction = SQUAD_FACTIONS[raw.faction] ? raw.faction : def.faction;
  const rawName = typeof raw.name === "string" ? raw.name.trim().slice(0, 80) : "";
  const name = rawName || def.name;
  const leaderId = typeof raw.leaderId === "string" ? raw.leaderId.trim().slice(0, 64) : "";

  const bonusModRaw = Number(raw.bonusMod);
  const bonusMod = Number.isFinite(bonusModRaw)
    ? Math.max(-10, Math.min(20, Math.trunc(bonusModRaw)))
    : 0;

  const maxRaw = Number(raw.maxCohesion);
  const maxCohesion = Number.isFinite(maxRaw)
    ? Math.max(1, Math.min(30, Math.trunc(maxRaw)))
    : def.maxCohesion;

  const cohRaw = Number(raw.cohesion);
  const cohesion = Number.isFinite(cohRaw)
    ? Math.max(0, Math.min(maxCohesion, Math.trunc(cohRaw)))
    : Math.min(def.cohesion, maxCohesion);

  const activeCandidate = getSquadAbility(raw.activeAbilityId);
  const activeAbilityId = (activeCandidate && (activeCandidate.faction === "universal" || activeCandidate.faction === faction))
    ? activeCandidate.id
    : "";

  const sustainedCandidate = getSquadAbility(raw.sustainedAbilityId);
  const sustainedAbilityId = (sustainedCandidate && sustainedCandidate.sustained && (sustainedCandidate.faction === "universal" || sustainedCandidate.faction === faction))
    ? sustainedCandidate.id
    : "";

  const seenIds = new Set();
  const members = [];
  if (Array.isArray(raw.members)) {
    for (const m of raw.members) {
      const actorId = typeof m === "string"
        ? m.trim().slice(0, 64)
        : (typeof m?.actorId === "string" ? m.actorId.trim().slice(0, 64) : "");
      if (!actorId || seenIds.has(actorId)) continue;
      seenIds.add(actorId);
      const mode = m?.mode === "solo" ? "solo" : "squad";
      members.push({ actorId, mode });
    }
  }

  const log = [];
  if (Array.isArray(raw.log)) {
    for (const entry of raw.log.slice(0, 12)) {
      if (!entry || typeof entry !== "object") continue;
      log.push({
        ts: Number.isFinite(Number(entry.ts)) ? Math.trunc(Number(entry.ts)) : 0,
        delta: Number.isFinite(Number(entry.delta)) ? Math.trunc(Number(entry.delta)) : 0,
        after: Number.isFinite(Number(entry.after)) ? Math.trunc(Number(entry.after)) : cohesion,
        reason: String(entry.reason || "").slice(0, 120),
        actorName: String(entry.actorName || "").slice(0, 80)
      });
    }
  }

  return {
    name,
    faction,
    leaderId,
    cohesion,
    maxCohesion,
    bonusMod,
    activeAbilityId,
    sustainedAbilityId,
    members,
    log
  };
}

/**
 * Построить валидный Foundry ActiveEffect payload для способности Отрядного режима.
 * Использует нативные ключи `wda.*` / `system.characteristics.*`, обрабатываемые `ae-processor.mjs`.
 */
export function buildSquadAbilityActiveEffect(abilityOrId, { squadName = "", factionKey = "" } = {}) {
  const ability = typeof abilityOrId === "string" ? getSquadAbility(abilityOrId) : abilityOrId;
  if (!ability || typeof ability !== "object" || !ability.id) return null;

  const effFaction = SQUAD_FACTIONS[factionKey] ? factionKey : (ability.faction || "universal");
  const changes = (Array.isArray(ability.aeChanges) ? ability.aeChanges : [])
    .filter(ch => ch && typeof ch.key === "string" && ch.key.trim())
    .map(ch => ({
      key: ch.key.trim(),
      mode: Number.isFinite(Number(ch.mode)) ? Number(ch.mode) : AE_ADD,
      value: String(ch.value ?? "0")
    }));

  return {
    name: `Отряд: ${ability.name}`,
    img: String(ability.img || "icons/svg/aura.svg"),
    disabled: false,
    origin: `warhammer-dbc.squadMode.ability.${ability.id}`,
    description: String(ability.ruleText || ability.summary || ""),
    changes,
    flags: {
      [NS]: {
        squadModeManaged: true,
        squadModeKind: "ability",
        squadModeAbilityId: String(ability.id),
        squadModeFaction: String(effFaction),
        squadModeSustained: Boolean(ability.sustained),
        squadName: String(squadName || ""),
        squadModeMods: ability.flags ? { ...ability.flags } : {}
      }
    }
  };
}

/**
 * Построить валидный Foundry ActiveEffect payload для пассива Соло-режима выбранной доктрины.
 */
export function buildSoloPassiveActiveEffect(factionKey = "deathwatch") {
  const key = SQUAD_FACTIONS[factionKey] ? factionKey : "deathwatch";
  const fac = SQUAD_FACTIONS[key];
  const passive = fac.soloPassive;
  const changes = (Array.isArray(passive.changes) ? passive.changes : [])
    .filter(ch => ch && typeof ch.key === "string" && ch.key.trim())
    .map(ch => ({
      key: ch.key.trim(),
      mode: Number.isFinite(Number(ch.mode)) ? Number(ch.mode) : AE_ADD,
      value: String(ch.value ?? "0")
    }));

  return {
    name: `Соло: ${passive.name}`,
    img: String(passive.img || "icons/svg/combat.svg"),
    disabled: false,
    origin: `warhammer-dbc.squadMode.solo.${key}`,
    description: String(passive.summary || ""),
    changes,
    flags: {
      [NS]: {
        squadModeManaged: true,
        squadModeKind: "solo",
        squadModeFaction: key,
        squadModeAbilityId: `solo_${key}`,
        squadModeMods: passive.flags ? { ...passive.flags } : {}
      }
    }
  };
}

/**
 * Вернуть сводку состояния Отрядного режима для конкретного актора.
 */
export function getActorSquadModeSummary(actor, squadState) {
  const st = normalizeSquadState(squadState);
  const actorId = typeof actor === "string"
    ? actor.trim()
    : String(actor?.id ?? actor?._id ?? "").trim();
  const faction = SQUAD_FACTIONS[st.faction] || SQUAD_FACTIONS.deathwatch;
  const member = actorId ? st.members.find(m => m.actorId === actorId) : null;
  const inSquad = Boolean(member);
  const mode = inSquad ? member.mode : "none";
  const isLeader = Boolean(actorId && st.leaderId === actorId);

  const activeAbility = (inSquad && mode === "squad" && st.activeAbilityId)
    ? getSquadAbility(st.activeAbilityId)
    : null;
  const sustainedAbility = (inSquad && mode === "squad" && st.sustainedAbilityId)
    ? getSquadAbility(st.sustainedAbilityId)
    : null;
  const soloPassive = (inSquad && mode === "solo")
    ? faction.soloPassive
    : null;

  return {
    inSquad,
    mode,
    isLeader,
    cohesion: st.cohesion,
    maxCohesion: st.maxCohesion,
    faction,
    activeAbility,
    sustainedAbility,
    soloPassive
  };
}
