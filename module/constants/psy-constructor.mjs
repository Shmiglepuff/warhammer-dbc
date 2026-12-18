// module/constants/psy-constructor.mjs
// Чистые справочники, фабрика пустой структуры system.effects и 5 пресетов конструктора психосил
// (листовой модуль без зависимостей от sheets/apps/combat/seed).

import { PSY_POWER_TYPES } from "./psyker.mjs";

// ── Справочники конструктора ────────────────────────────────────────────────

export const PSY_DAMAGE_TYPE_OPTIONS = Object.freeze({
  energy:   "Энергетический",
  impact:   "Ударный",
  rending:  "Режущий",
  blast:    "Взрывной",
  chemical: "Химический"
});

export const PSY_DAMAGE_SUBTYPES = Object.freeze([
  { key: "",   label: "—" },
  { key: "Fl", label: "(Fl) Пламя" },
  { key: "El", label: "(El) Электричество" },
  { key: "Ls", label: "(Ls) Лазер" },
  { key: "Cr", label: "(Cr) Дробящий" },
  { key: "Fr", label: "(Fr) Осколочный" },
  { key: "Tx", label: "(Tx) Токсичный" }
]);

export const PSY_TARGET_MODES = Object.freeze([
  { key: "auto",    label: "Авто (по типу)" },
  { key: "self",    label: "Себя" },
  { key: "ally",    label: "Союзник" },
  { key: "enemy",   label: "Враг" },
  { key: "aoe",     label: "Зона / Аура" },
  { key: "weapon",  label: "Оружие" },
  { key: "summon",  label: "Призыв" },
  { key: "utility", label: "Утилита / Объект" }
]);

export const PSY_TARGET_SCOPES = Object.freeze([
  { key: "self",    label: "Себя" },
  { key: "target",  label: "Цель" },
  { key: "allies",  label: "Союзники" },
  { key: "enemies", label: "Враги" },
  { key: "aoe",     label: "Зона / Аура" }
]);

export const PSY_CAST_CHAR_OPTIONS = Object.freeze([
  { key: "wp",           label: "WP — Воля" },
  { key: "psyniscience", label: "Псинаука (навык)" },
  { key: "cor",          label: "Порча (Cor)" },
  { key: "logic",        label: "Логика (Logic)" },
  { key: "int",          label: "Int — Интеллект" },
  { key: "per",          label: "Per — Восприятие" },
  { key: "fel",          label: "Fel — Товарищество" },
  { key: "t",            label: "T — Стойкость" },
  { key: "s",            label: "S — Сила" },
  { key: "ag",           label: "Ag — Ловкость" },
  { key: "ws",           label: "WS — Рукопашный" },
  { key: "bs",           label: "BS — Стрелковый" },
  { key: "inf",          label: "Inf — Влияние" }
]);

export const PSY_OPPOSED_CHAR_OPTIONS = Object.freeze([
  { key: "",             label: "— нет —" },
  { key: "wp",           label: "WP (Воля)" },
  { key: "t",            label: "T (Стойкость)" },
  { key: "s",            label: "S (Сила)" },
  { key: "ag",           label: "Ag (Ловкость)" },
  { key: "per",          label: "Per (Восприятие)" },
  { key: "int",          label: "Int (Интеллект)" },
  { key: "fel",          label: "Fel (Товарищество)" },
  { key: "ws",           label: "WS (Рукопашный)" },
  { key: "bs",           label: "BS (Стрелковый)" },
  { key: "inf",          label: "Inf (Влияние)" },
  { key: "cor",          label: "Cor (Порча)" },
  { key: "psyniscience", label: "Псинаука" },
  { key: "logic",        label: "Логика" }
]);

export const PSY_CONDITIONS_MAP = Object.freeze({
  bleeding:       "Кровотечение",
  haemorrhaging:  "Обескровливание",
  stunned:        "Оглушён",
  fatigued:       "Усталость",
  poisoned:       "Отравление",
  prone:          "Повален",
  unconscious:    "Без сознания",
  blinded:        "Ослеплён",
  deafened:       "Оглох",
  burning:        "Горение",
  radiation:      "Радиация",
  hallucinogenic: "Галлюцинации",
  pinned:         "Подавлен",
  crippling:      "Калечение",
  addicted:       "Зависимость",
  frenzied:       "Ярость",
  helpless:       "Беспомощен",
  stupor:         "Ступор",
  nullField:      "Нуль-поле"
});

export const PSY_CONDITION_OPTIONS = Object.freeze(
  Object.entries(PSY_CONDITIONS_MAP).map(([key, label]) => ({ key, label }))
);

export const PSY_TEST_MOD_SCOPES = Object.freeze({
  all:          "Все тесты",
  attack:       "Атаки (WS/BS)",
  evade:        "Избегание (Укл./Пар.)",
  fear:         "Страх / Мораль",
  stealth:      "Скрытность",
  awareness:    "Бдительность",
  command:      "Командование",
  intimidate:   "Запугивание",
  psyniscience: "Психонаука",
  psy:          "Психотесты",
  ws:           "WS (Рукопашный)",
  bs:           "BS (Стрелковый)",
  s:            "S (Сила)",
  t:            "T (Стойкость)",
  ag:           "Ag (Ловкость)",
  int:          "Int (Интеллект)",
  per:          "Per (Восприятие)",
  wp:           "WP (Воля)",
  fel:          "Fel (Товарищество)"
});

export const PSY_TEST_MOD_SCOPE_OPTIONS = Object.freeze(
  Object.entries(PSY_TEST_MOD_SCOPES).map(([key, label]) => ({ key, label }))
);

export const PSY_REROLL_RULES = Object.freeze({
  "":          "— нет —",
  fail:        "Переброс провалов",
  pass:        "Переброс успехов (враг)",
  all1:        "Замена кубов на 1",
  all10:       "Замена кубов на 10",
  damage:      "Переброс урона",
  phenomena:   "Переброс Феномена"
});

export const PSY_REROLL_OPTIONS = Object.freeze(
  Object.entries(PSY_REROLL_RULES).map(([key, label]) => ({ key, label }))
);

export const PSY_EXTRA_TYPE_LABELS = Object.freeze({
  ...PSY_POWER_TYPES,
  unseen:        "Незримое",
  reaction:      "Реагирование",
  physical:      "Физическое",
  melee:         "Рукопашное",
  biomanip:      "Биоманипуляция",
  trueFlesh:     "Истинная Плоть",
  fleshContact:  "Контакт Плоти",
  openFlame:     "Открытое Пламя",
  personalFlame: "Личное Пламя",
  grounding:     "Заземление",
  geneLegacy:    "Генное Наследие",
  bloodSac:      "Кровавая Жертва",
  facet:         "Грань",
  crystal:       "Кристалл",
  squadSecret:   "Секрет Отряда",
  minor:         "Малая"
});

export const PSY_WEAPON_BUFF_SCOPES = Object.freeze([
  { key: "equipped", label: "Снаряжённому" },
  { key: "all",      label: "Всему оружию" },
  { key: "force",    label: "Силовому (Force)" },
  { key: "melee",    label: "Ближнему бою" },
  { key: "ranged",   label: "Стрелковому" }
]);

/** Канонический реестр допустимых specialTags психосил и техночудес (разделяется с socket-auth). */
export const SPECIAL_TAG_KEYS = Object.freeze([
  "ignoreArmor", "ignoreToughness", "unsoakable", "autoHit",
  "antiDaemon", "antiXenos", "antiWarp", "antiLaser",
  "aura", "dispel", "divination", "time", "void",
  "techDisrupt", "holo", "invisibility", "teleport",
  "immuneFlame", "immuneElectric", "immuneFear",
  "mindControl", "summon", "resurrect", "forceFocus", "bloodSacrifice"
]);

// ── Пустая структура system.effects ─────────────────────────────────────────

export function createBlankPsyEffects() {
  return {
    targetScope: "self",
    charBonusStat: "",
    charBonusValue: 0,
    charBonuses: [],
    charValueBonuses: [],
    armourAll: 0,
    armourFormula: "",
    initMod: 0,
    initFormula: "",
    speedMod: 0,
    speedFormula: "",
    flyerFormula: "",
    woundsBonus: 0,
    woundsFormula: "",
    fearRating: 0,
    fearFormula: "",
    fearAura: false,
    sizeMod: 0,
    extraReactions: 0,
    ablativeFormula: "",
    forceFieldFormula: "",
    shieldNature: "warp",
    shieldType: "dome",
    overloadThreshold: 0,
    healFormula: "",
    clearFatigue: "",
    clearConditions: [],
    inflictConditions: [],
    testMods: [],
    veilDelta: 0,
    phenomenaMod: 0,
    corGain: "",
    corTarget: "",
    insanityTarget: "",
    fatigueSelf: "",
    fatigueTarget: "",
    rerollRule: "",
    specialTags: [],
    grantedTraits: "",
    autoGenerated: false,
    weaponBuff: {
      enabled: false,
      scope: "equipped",
      damageMod: 0,
      damageFormula: "",
      penMod: 0,
      penFormula: "",
      rangeMod: 0,
      damageType: "",
      damageSubtype: "",
      addProps: []
    }
  };
}

// ── 5 пресетов конструктора психосил ────────────────────────────────────────

export const PSY_POWER_PRESETS = Object.freeze({
  attack: {
    key: "attack",
    label: "Психовыстрел / Урон",
    icon: "fa-bolt",
    desc: "Атакующая психострельба: урон 1d10+2*PR (E), Pen PR, дальность PR×10м",
    build: () => ({
      powerType: "psychicShoot",
      shootSubtype: "projectile",
      action: "half",
      range: "PR×10м",
      duration: "",
      targetMode: "enemy",
      sustainable: false,
      sustainCost: 1,
      sustainAction: "free",
      damage: "1d10+2*PR",
      damageType: "energy",
      damageSubtype: "",
      penetration: 0,
      penFormula: "PR",
      opposed: { char: "", mod: 0, safe: false },
      weaponProps: [],
      charDamageStat: "",
      charDamageFormula: "",
      effects: { ...createBlankPsyEffects(), targetScope: "enemies" }
    })
  },
  buff: {
    key: "buff",
    label: "Бафф / Поддержание",
    icon: "fa-shield-halved",
    desc: "Поддерживаемое вливание: +PR ОБ и Unnatural T (+½PR окр.▲)",
    build: () => ({
      powerType: "infusion",
      shootSubtype: "",
      action: "half",
      range: "Сам",
      duration: "Поддержание",
      targetMode: "self",
      sustainable: true,
      sustainCost: 1,
      sustainAction: "free",
      damage: "",
      damageType: "energy",
      damageSubtype: "",
      penetration: 0,
      penFormula: "",
      opposed: { char: "", mod: 0, safe: false },
      weaponProps: [],
      charDamageStat: "",
      charDamageFormula: "",
      effects: {
        ...createBlankPsyEffects(),
        targetScope: "self",
        armourFormula: "PR",
        charBonuses: [{ stat: "t", value: 0, formula: "½PR(окр.▲)" }]
      }
    })
  },
  heal: {
    key: "heal",
    label: "Исцеление / Щит",
    icon: "fa-heart-pulse",
    desc: "Лечение 1d5+PR Ран, снятие 1 Усталости и аблативный щит PR",
    build: () => ({
      powerType: "change",
      shootSubtype: "",
      action: "half",
      range: "PR×5м",
      duration: "",
      targetMode: "ally",
      sustainable: false,
      sustainCost: 1,
      sustainAction: "free",
      damage: "",
      damageType: "energy",
      damageSubtype: "",
      penetration: 0,
      penFormula: "",
      opposed: { char: "", mod: 0, safe: false },
      weaponProps: [],
      charDamageStat: "",
      charDamageFormula: "",
      effects: {
        ...createBlankPsyEffects(),
        targetScope: "allies",
        healFormula: "1d5+PR",
        clearFatigue: "1",
        ablativeFormula: "PR"
      }
    })
  },
  control: {
    key: "control",
    label: "Контроль / Состояние",
    icon: "fa-brain",
    desc: "Встречный тест vs WP и наложение состояния «Оглушён» (1 раунд)",
    build: () => ({
      powerType: "change",
      shootSubtype: "",
      action: "half",
      range: "PR×10м",
      duration: "1 Раунд",
      targetMode: "enemy",
      sustainable: false,
      sustainCost: 1,
      sustainAction: "free",
      damage: "",
      damageType: "energy",
      damageSubtype: "",
      penetration: 0,
      penFormula: "",
      opposed: { char: "wp", mod: 0, safe: false },
      weaponProps: [],
      charDamageStat: "",
      charDamageFormula: "",
      effects: {
        ...createBlankPsyEffects(),
        targetScope: "enemies",
        inflictConditions: [{ key: "stunned", rounds: "1", level: "", resistChar: "wp", resistMod: 0, note: "" }]
      }
    })
  },
  blade: {
    key: "blade",
    label: "Психоклинок / Бафф оружия",
    icon: "fa-khanda",
    desc: "Поддерживаемое усиление оружия: +PR Ур, +½PR Пб, тип E и свойство Force",
    build: () => ({
      powerType: "psychicBlade",
      shootSubtype: "",
      action: "half",
      range: "Сам",
      duration: "Поддержание",
      targetMode: "weapon",
      sustainable: true,
      sustainCost: 1,
      sustainAction: "free",
      damage: "",
      damageType: "energy",
      damageSubtype: "",
      penetration: 0,
      penFormula: "",
      opposed: { char: "", mod: 0, safe: false },
      weaponProps: [],
      charDamageStat: "",
      charDamageFormula: "",
      effects: {
        ...createBlankPsyEffects(),
        targetScope: "self",
        weaponBuff: {
          enabled: true,
          scope: "equipped",
          damageMod: 0,
          damageFormula: "PR",
          penMod: 0,
          penFormula: "½PR(окр.▲)",
          rangeMod: 0,
          damageType: "energy",
          damageSubtype: "",
          addProps: [{ key: "force", rating: 0 }]
        }
      }
    })
  }
});
