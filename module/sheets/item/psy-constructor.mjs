// module/sheets/item/psy-constructor.mjs
// ═════════════════════════════════════════════════════════════════════════════
//  Визуальный механический конструктор психосил (v0.4.0):
//   • Пресеты быстрого создания (5 стартовых шаблонов)
//   • Чистая сводка автоматизируемых эффектов (summarizePsyPowerBadges)
//   • Точный расчёт превью порога психотеста (resolvePsyCastPreview)
//   • Подготовка контекста и слушатели DOM для листа психосилы
// ═════════════════════════════════════════════════════════════════════════════

import { CHARACTERISTICS, SKILL_RANKS } from "../../constants/characteristics.mjs";
import { WEAPON_PROPERTIES, WEAPON_PROPERTIES_LIST } from "../../constants/weapon-properties.mjs";
import { PSY_POWER_TYPES } from "../../constants/psyker.mjs";
import { DAMAGE_TYPES } from "../../constants/items.mjs";
import { BOOKS } from "../../seed/organize.mjs";
import { parsePsyProps } from "../../combat/psy-formula.mjs";
import { esc } from "../../helpers/html.mjs";

// ── Справочники конструктора ────────────────────────────────────────────────

export const PSY_DAMAGE_TYPE_OPTIONS = Object.freeze({
  energy:   "Энергетический",
  impact:   "Ударный",
  rending:  "Режущий",
  blast:    "Взрывной",
  chemical: "Химический"
});

const DMG_SHORT = Object.freeze({
  energy: "E", impact: "I", rending: "R", blast: "X", chemical: "Ch"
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

// ── Утилиты форматирования и парсинга ───────────────────────────────────────

function charAbbr(key) {
  if (!key) return "";
  if (key === "psyniscience") return "Псин";
  if (key === "logic") return "Лог";
  if (key === "cor") return "Cor";
  return CHARACTERISTICS[key]?.abbr ?? String(key).toUpperCase();
}

function signedNum(n) {
  const v = Number(n) || 0;
  return v >= 0 ? `+${v}` : `−${Math.abs(v)}`;
}

function signedValOrFormula(num, formula) {
  const f = String(formula || "").trim();
  if (f) return /^[+−-]/.test(f) ? f : `+${f}`;
  const v = Number(num) || 0;
  return v ? signedNum(v) : "";
}

function parseHybridNumFormula(raw) {
  const s = String(raw ?? "").trim();
  if (!s) return { value: 0, formula: "" };
  const norm = s.replace(/[−–—]/g, "-");
  if (/^[+-]?\d+$/.test(norm)) return { value: Number(norm), formula: "" };
  return { value: 0, formula: s };
}

function displayHybridNumFormula(val, formula) {
  const f = String(formula || "").trim();
  if (f) return f;
  const n = Number(val) || 0;
  return n ? String(n) : "0";
}

function applyPropRatingValue(prop, def, slot, raw) {
  const s = String(raw ?? "").trim();
  const isSecond = slot === 2;
  const numKey = isSecond ? "rating2" : "rating";
  const formKey = isSecond ? "rating2F" : "ratingF";
  const isDice = isSecond ? !!def?.rating2Dice : !!def?.ratingDice;

  if (!s) {
    prop[numKey] = isDice ? "" : 0;
    prop[formKey] = "";
    return;
  }
  const norm = s.replace(/[−–—]/g, "-");
  if (!isDice && /^-?\d+$/.test(norm)) {
    prop[numKey] = Number(norm);
    prop[formKey] = "";
  } else if (isDice && !/PR|ПР|Успех|Провал|W\.b|T\.b|S\.b|I\.b|A\.b|P\.b|F\.b|½/i.test(s)) {
    prop[numKey] = s;
    prop[formKey] = "";
  } else {
    prop[numKey] = isDice ? "" : 0;
    prop[formKey] = s;
  }
}

function formatPropDisplay(p, def, slot) {
  const isSecond = slot === 2;
  const f = String(isSecond ? (p.rating2F || "") : (p.ratingF || "")).trim();
  if (f) return f;
  const v = isSecond ? p.rating2 : p.rating;
  if (v === undefined || v === null || v === "") return "";
  return String(v);
}

// ── Точный расчёт превью порога психотеста (общий для листа и HUD) ──────────

/**
 * Вычисляет характеристику/навык и превью порога психотеста (при эPR = тPR),
 * полностью совпадая с `PsyMixin._resolvePsyCastAttr` в `psy.mjs`.
 */
export function resolvePsyCastPreview(actorSys, powerSys) {
  const s = powerSys || {};
  const aSys = actorSys || {};
  let key = s.testChar || "wp";
  if (s.discipline === "divination" && (key === "per" || !s.testChar)) key = "psyniscience";

  const skillTotal = (skKey, baseChar) => {
    const sk = aSys.skills?.[skKey];
    if (sk && sk.total !== undefined && sk.total !== null && Number.isFinite(Number(sk.total))) {
      return Number(sk.total);
    }
    const rankBon = SKILL_RANKS[sk?.rank ?? "untrained"]?.bonus ?? -20;
    const baseVal = Number(aSys.characteristics?.[baseChar]?.total) || 0;
    return baseVal + rankBon + (Number(sk?.misc) || 0);
  };

  let baseVal = 0;
  let abbr = "";
  let fullLabel = "";
  if (key === "psyniscience") {
    baseVal = skillTotal("psyniscience", "per");
    abbr = "Псин";
    fullLabel = "Псинаука";
  } else if (key === "logic") {
    baseVal = skillTotal("logic", "int");
    abbr = "Лог";
    fullLabel = "Логика";
  } else if (key === "cor") {
    baseVal = Number(aSys.corruption?.value) || 0;
    abbr = "Cor";
    fullLabel = "Порча";
  } else {
    baseVal = Number(aSys.characteristics?.[key]?.total) || 0;
    abbr = CHARACTERISTICS[key]?.abbr ?? String(key).toUpperCase();
    fullLabel = CHARACTERISTICS[key]?.label ?? abbr;
  }

  const tpr = Number(aSys.psyker?.currentRating) || 0;
  const mod = Number(s.testMod) || 0;
  const threshold = baseVal + 5 * tpr + mod;
  return { key, baseVal, abbr, fullLabel, tpr, mod, threshold };
}

// ── Чистая сводка бейджей автоматизации психосилы ───────────────────────────

/**
 * Чистая функция (без глобалов Foundry): возвращает компактные бейджи
 * всех активных автоматизируемых механик психосилы для Листа предмета и Актёра.
 * @param {object} sys system-данные предмета psychicPower
 * @returns {Array<{kind:string, text:string, tip:string}>}
 */
export function summarizePsyPowerBadges(sys) {
  const s = sys || {};
  const ef = s.effects || {};
  const out = [];
  const push = (kind, text, tip = text) => {
    if (text) out.push({ kind, text, tip });
  };

  // 1. Основной боевой урон + Pen
  if (s.damage) {
    const dt = DMG_SHORT[s.damageType] || "E";
    const sub = s.damageSubtype ? `(${s.damageSubtype})` : "";
    const pen = String(s.penFormula || "").trim() || (Number(s.penetration) > 0 ? String(s.penetration) : "");
    const penPart = pen ? ` · Pen ${pen}` : "";
    push("dmg", `⚔ ${s.damage} ${dt}${sub}${penPart}`, `Урон ${s.damage} ${DAMAGE_TYPES[s.damageType] || ""}${sub}${pen ? `, пробитие ${pen}` : ""}`);
  }

  // 2. Урон в характеристику
  if (s.charDamageStat && s.charDamageFormula) {
    const ca = charAbbr(s.charDamageStat);
    push("dmg", `💀 −${s.charDamageFormula} ${ca}`, `Урон в характеристику ${ca}: ${s.charDamageFormula}`);
  }

  // 3. Встречный тест цели
  if (s.opposed?.char) {
    const oc = charAbbr(s.opposed.char);
    const om = Number(s.opposed.mod) || 0;
    const omStr = om ? signedNum(om) : "+0";
    const safe = s.opposed.safe ? " vss" : "";
    push("ctrl", `⚖ vs ${oc}${omStr}${safe}`, `Встречный тест цели: ${oc}${omStr}${s.opposed.safe ? " (безопасный vss)" : ""}`);
  }

  // 4. Усиление оружия / Психоклинок
  const wb = ef.weaponBuff;
  if (wb?.enabled) {
    const parts = [];
    const dmgB = signedValOrFormula(wb.damageMod, wb.damageFormula);
    if (dmgB) parts.push(`${dmgB} Ур`);
    const penB = signedValOrFormula(wb.penMod, wb.penFormula);
    if (penB) parts.push(`${penB} Пб`);
    if (Number(wb.rangeMod)) parts.push(`${signedNum(wb.rangeMod)}м`);
    const props = (wb.addProps || []).map(p => WEAPON_PROPERTIES[p.key]?.en || WEAPON_PROPERTIES[p.key]?.label || p.key);
    if (props.length) parts.push(props.slice(0, 2).join(", ") + (props.length > 2 ? ` +${props.length - 2}` : ""));
    const body = parts.length ? parts.join(" · ") : "активно";
    push("buff", `🗡 Оружие ${body}`, `Усиление оружия: ${body}`);
  }

  // 5. Защита: Броня / Силовое поле / Аблативные раны
  const arm = String(ef.armourFormula || "").trim() || (Number(ef.armourAll) > 0 ? String(ef.armourAll) : "");
  if (arm) {
    const armStr = /^[+−-]/.test(arm) ? arm : `+${arm}`;
    push("def", `🛡 ${armStr} ОБ`, `Естественная броня на все зоны: ${armStr} AP`);
  }
  if (ef.forceFieldFormula) {
    push("def", `✨ Поле 1-(${ef.forceFieldFormula})`, `Силовое поле с рейтингом 1–(${ef.forceFieldFormula})`);
  }
  if (ef.ablativeFormula) {
    push("def", `🛡 Аблат. ${ef.ablativeFormula}`, `Аблативные раны: ${ef.ablativeFormula}`);
  }

  // 6. Исцеление / Очищение
  if (ef.healFormula) {
    push("heal", `💚 Лечение ${ef.healFormula}`, `Восстановление Ран: ${ef.healFormula}`);
  }
  if (ef.clearFatigue) {
    const cf = ef.clearFatigue === "all" ? "всю" : ef.clearFatigue;
    push("heal", `🌿 −Уст. ${cf}`, `Снимает Усталость: ${cf}`);
  }
  if (Array.isArray(ef.clearConditions) && ef.clearConditions.length) {
    const names = ef.clearConditions.map(k => PSY_CONDITIONS_MAP[k] || k);
    const short = names.length <= 2 ? names.join(", ") : `${names.slice(0, 2).join(", ")} +${names.length - 2}`;
    push("heal", `🩹 Снять: ${short}`, `Снимает состояния: ${names.join(", ")}`);
  }

  // 7. Характеристики (Unnatural и +/-)
  const unList = [];
  if (ef.charBonusStat && Number(ef.charBonusValue)) {
    unList.push(`${charAbbr(ef.charBonusStat)} ${signedNum(ef.charBonusValue)}`);
  }
  for (const cb of (ef.charBonuses || [])) {
    const v = signedValOrFormula(cb.value, cb.formula);
    if (cb.stat && v) unList.push(`${charAbbr(cb.stat)} ${v}`);
  }
  if (unList.length) {
    push("buff", `💪 Unnat. ${unList.join(", ")}`, `Сверхъестественные характеристики: ${unList.join(", ")}`);
  }

  const valList = [];
  for (const cv of (ef.charValueBonuses || [])) {
    const v = signedValOrFormula(cv.value, cv.formula);
    if (cv.stat && v) valList.push(`${v} ${charAbbr(cv.stat)}`);
  }
  if (valList.length) {
    push("buff", `▲ ${valList.join(", ")}`, `Модификаторы характеристик: ${valList.join(", ")}`);
  }

  // 8. Скорость / Полёт / Инициатива / Раны / Реакции / Размер
  if (ef.flyerFormula) {
    push("buff", `🪽 Полёт (${ef.flyerFormula})`, `Полёт со скоростью ${ef.flyerFormula}`);
  }
  const spd = signedValOrFormula(ef.speedMod, ef.speedFormula);
  if (spd) push("buff", `🏃 SPD ${spd}`, `Модификатор скорости (SPD): ${spd}`);
  const ini = signedValOrFormula(ef.initMod, ef.initFormula);
  if (ini) push("buff", `⚡ Иниц. ${ini}`, `Модификатор инициативы: ${ini}`);
  const wnd = signedValOrFormula(ef.woundsBonus, ef.woundsFormula);
  if (wnd) push("buff", `❤ Раны ${wnd}`, `Бонус к максимуму Ран: ${wnd}`);
  if (Number(ef.extraReactions)) {
    push("buff", `↺ ${signedNum(ef.extraReactions)} Реакц.`, `Дополнительные реакции за раунд: ${signedNum(ef.extraReactions)}`);
  }
  if (Number(ef.sizeMod)) {
    push("buff", `📏 Размер ${signedNum(ef.sizeMod)}`, `Модификатор Размера: ${signedNum(ef.sizeMod)}`);
  }

  // 9. Состояния и Страх
  for (const ic of (ef.inflictConditions || [])) {
    if (!ic?.key) continue;
    const lbl = PSY_CONDITIONS_MAP[ic.key] || ic.key;
    const meta = [];
    if (ic.resistChar) {
      const rm = Number(ic.resistMod) || 0;
      meta.push(`${charAbbr(ic.resistChar)}${rm >= 0 ? `+${rm}` : `−${Math.abs(rm)}`}`);
    }
    if (ic.rounds) meta.push(`${ic.rounds}р`);
    else if (ic.level) meta.push(`ур.${ic.level}`);
    const suf = meta.length ? ` (${meta.join(", ")})` : "";
    push("ctrl", `⚡ ${lbl}${suf}`, `Накладывает «${lbl}»${suf}${ic.note ? ` — ${ic.note}` : ""}`);
  }

  const fear = String(ef.fearFormula || "").trim() || (Number(ef.fearRating) > 0 ? String(ef.fearRating) : "");
  if (fear) {
    push("ctrl", `👁 Страх ${fear}${ef.fearAura ? " (аура)" : ""}`, `Рейтинг Страха: ${fear}${ef.fearAura ? " (проверка окружению)" : ""}`);
  }

  // 10. Модификаторы тестов и Перебросы
  for (const tm of (ef.testMods || [])) {
    if (!tm?.scope) continue;
    const scopeLbl = tm.label || PSY_TEST_MOD_SCOPES[tm.scope] || tm.scope;
    const modStr = signedValOrFormula(tm.mod, tm.formula);
    const advStr = tm.adv ? "Преим." : (tm.dis ? "Помеха" : "");
    const tail = [modStr, advStr].filter(Boolean).join(" ");
    if (tail) push("mod", `🎯 ${scopeLbl} ${tail}`, `Модификатор тестов (${PSY_TEST_MOD_SCOPES[tm.scope] || tm.scope}): ${tail}`);
  }
  if (ef.rerollRule && PSY_REROLL_RULES[ef.rerollRule]) {
    push("mod", `🎲 ${PSY_REROLL_RULES[ef.rerollRule]}`, `Правило переброса: ${PSY_REROLL_RULES[ef.rerollRule]}`);
  }

  // 11. Варп / Вуаль / Феномены / Порча / Безумие / Усталость / Цикл
  if (Number(ef.veilDelta)) {
    const vd = Number(ef.veilDelta);
    push("warp", `🌀 Вуаль ${vd > 0 ? `+${vd}` : `−${Math.abs(vd)}`}`, `Сдвиг Вуали: ${vd > 0 ? `+${vd}` : `−${Math.abs(vd)}`}`);
  }
  if (Number(ef.phenomenaMod)) {
    push("warp", `🌀 Феном. ${signedNum(ef.phenomenaMod)}`, `Модификатор бросков Феноменов: ${signedNum(ef.phenomenaMod)}`);
  }
  if (ef.corTarget) push("warp", `☣ +${ef.corTarget} Cor`, `Порча цели: +${ef.corTarget}`);
  if (ef.corGain) push("warp", `☣ +${ef.corGain} Cor (себе)`, `Порча псайкеру: +${ef.corGain}`);
  if (ef.insanityTarget) push("warp", `🧠 +${ef.insanityTarget} Ins`, `Безумие цели: +${ef.insanityTarget}`);
  if (ef.fatigueTarget) push("ctrl", `😓 +${ef.fatigueTarget} Уст.`, `Усталость цели: +${ef.fatigueTarget}`);
  if (ef.fatigueSelf) push("warp", `😓 +${ef.fatigueSelf} Уст. (себе)`, `Усталость псайкеру: +${ef.fatigueSelf}`);
  if (Number(s.cycle) > 0) {
    push("warp", `♻ Цикл (${s.cycle})`, `Цикл (${s.cycle}): бесплатное поддержание при эPR ≥ ${s.cycle}`);
  }

  return out;
}

// ── Подготовка контекста для листа психосилы ────────────────────────────────

export function preparePsyConstructorContext(item, ctx) {
  const sys = ctx.system;
  const blankEf = createBlankPsyEffects();
  sys.effects = {
    ...blankEf,
    ...(sys.effects || {}),
    weaponBuff: { ...blankEf.weaponBuff, ...(sys.effects?.weaponBuff || {}) }
  };
  if (!sys.opposed || typeof sys.opposed !== "object") {
    sys.opposed = { char: "", mod: 0, safe: false };
  }
  const ef = sys.effects;
  if (!Array.isArray(ef.charBonuses))       ef.charBonuses = [];
  if (!Array.isArray(ef.charValueBonuses))  ef.charValueBonuses = [];
  if (!Array.isArray(ef.clearConditions))   ef.clearConditions = [];
  if (!Array.isArray(ef.inflictConditions)) ef.inflictConditions = [];
  if (!Array.isArray(ef.testMods))          ef.testMods = [];
  if (!Array.isArray(ef.weaponBuff.addProps)) ef.weaponBuff.addProps = [];
  if (!Array.isArray(sys.extraTypes))       sys.extraTypes = [];
  if (!Array.isArray(sys.weaponProps))      sys.weaponProps = [];
  if (!Array.isArray(sys.profiles))         sys.profiles = [];
  if (!Array.isArray(sys.variants))         sys.variants = [];

  // Пресеты и живые бейджи автоматизации
  ctx.psyPresets = Object.values(PSY_POWER_PRESETS).map(({ key, label, icon, desc }) => ({ key, label, icon, desc }));
  ctx.automationBadges = summarizePsyPowerBadges(sys);

  // Справочники селектов
  ctx.psyBookOptions = [
    { key: "", label: "— не указана —" },
    ...Object.entries(BOOKS).map(([key, label]) => ({ key, label }))
  ];
  ctx.psyTargetModeOptions      = PSY_TARGET_MODES;
  ctx.psyTargetScopeOptions     = PSY_TARGET_SCOPES;
  ctx.psyTestCharOptions        = PSY_CAST_CHAR_OPTIONS;
  ctx.psyOpposedCharOptions     = PSY_OPPOSED_CHAR_OPTIONS;
  ctx.psyDamageTypeOptions      = PSY_DAMAGE_TYPE_OPTIONS;
  ctx.psyDamageSubtypeOptions   = PSY_DAMAGE_SUBTYPES;
  ctx.psyWeaponBuffScopeOptions = PSY_WEAPON_BUFF_SCOPES;
  ctx.psyTestModScopeOptions    = PSY_TEST_MOD_SCOPE_OPTIONS;
  ctx.psyConditionOptions       = PSY_CONDITION_OPTIONS;
  ctx.psyRerollOptions          = PSY_REROLL_OPTIONS;

  // Доп. типы (учитываем и PSY_POWER_TYPES, и расширенные теги компилятора)
  ctx.extraTypesActive = sys.extraTypes.map((e, idx) => ({
    idx,
    type: e.type,
    x: e.x ?? "",
    label: e.label || PSY_EXTRA_TYPE_LABELS[e.type] || e.type
  }));
  const usedTypes = new Set([sys.powerType, ...sys.extraTypes.map(e => e.type)]);
  ctx.extraTypesAvailable = Object.entries(PSY_EXTRA_TYPE_LABELS)
    .filter(([k]) => !usedTypes.has(k))
    .map(([key, label]) => ({ key, label }));

  // Свойства атаки (с поддержкой числовых и формульных рейтингов)
  const wpKeys = new Set(sys.weaponProps.map(p => p.key));
  ctx.weaponPropsActive = sys.weaponProps
    .map(p => {
      const def = WEAPON_PROPERTIES[p.key];
      if (!def) return null;
      return {
        key: p.key,
        rating: p.rating ?? 0,
        rating2: p.rating2 ?? 0,
        ratingF: p.ratingF ?? "",
        rating2F: p.rating2F ?? "",
        hasRating: Boolean(def.rating || p.ratingF),
        hasRating2: Boolean(def.rating2 || p.rating2F),
        ratingDisplay: formatPropDisplay(p, def, 1),
        rating2Display: formatPropDisplay(p, def, 2),
        def
      };
    })
    .filter(Boolean);
  ctx.weaponPropsAvailable = WEAPON_PROPERTIES_LIST.filter(d => !wpKeys.has(d.key));

  // Усиление оружия: свойства с поддержкой формул
  const wbKeys = new Set(ef.weaponBuff.addProps.map(p => p.key));
  ctx.weaponBuffPropsActive = ef.weaponBuff.addProps
    .map(p => {
      const def = WEAPON_PROPERTIES[p.key];
      if (!def) return null;
      return {
        key: p.key,
        rating: p.rating ?? 0,
        rating2: p.rating2 ?? 0,
        ratingF: p.ratingF ?? "",
        rating2F: p.rating2F ?? "",
        hasRating: Boolean(def.rating || p.ratingF),
        hasRating2: Boolean(def.rating2 || p.rating2F),
        ratingDisplay: formatPropDisplay(p, def, 1),
        rating2Display: formatPropDisplay(p, def, 2),
        def
      };
    })
    .filter(Boolean);
  ctx.weaponBuffPropsAvailable = WEAPON_PROPERTIES_LIST.filter(d => !wbKeys.has(d.key));

  // Бонусы характеристик (Unnatural и плоские/PR +/-)
  ctx.charBonusOptions = Object.entries(CHARACTERISTICS)
    .map(([key, m]) => ({ key, abbr: m.abbr, label: m.label }));
  ctx.charBonusesActive = ef.charBonuses.map((cb, idx) => ({
    idx,
    stat: cb.stat,
    value: cb.value ?? 0,
    formula: cb.formula ?? "",
    displayVal: displayHybridNumFormula(cb.value, cb.formula),
    abbr: CHARACTERISTICS[cb.stat]?.abbr ?? cb.stat
  }));
  ctx.charValueBonusesActive = ef.charValueBonuses.map((cv, idx) => ({
    idx,
    stat: cv.stat,
    value: cv.value ?? 0,
    formula: cv.formula ?? "",
    displayVal: displayHybridNumFormula(cv.value, cv.formula),
    abbr: CHARACTERISTICS[cv.stat]?.abbr ?? cv.stat
  }));

  // Очищение состояний
  const clrSet = new Set(ef.clearConditions);
  ctx.clearConditionsActive = ef.clearConditions.map(key => ({
    key,
    label: PSY_CONDITIONS_MAP[key] || key
  }));
  ctx.clearConditionsAvailable = PSY_CONDITION_OPTIONS.filter(c => !clrSet.has(c.key));

  // Накладываемые состояния
  ctx.inflictConditionsActive = ef.inflictConditions.map((ic, idx) => ({
    idx,
    key: ic.key || "stunned",
    label: PSY_CONDITIONS_MAP[ic.key] || ic.key || "—",
    rounds: ic.rounds ?? "",
    level: ic.level ?? "",
    resistChar: ic.resistChar ?? "",
    resistMod: ic.resistMod ?? 0,
    note: ic.note ?? ""
  }));

  // Модификаторы тестов
  ctx.testModsActive = ef.testMods.map((tm, idx) => ({
    idx,
    scope: tm.scope || "all",
    label: tm.label ?? "",
    mod: tm.mod ?? 0,
    formula: tm.formula ?? "",
    modDisplay: displayHybridNumFormula(tm.mod, tm.formula),
    adv: Boolean(tm.adv),
    dis: Boolean(tm.dis)
  }));

  // Доп. профили атаки и вариации
  ctx.psyProfiles = sys.profiles.map((p, idx) => ({
    idx,
    label: p.label ?? "",
    damage: p.damage ?? "",
    damageType: p.damageType ?? "energy",
    damageSubtype: p.damageSubtype ?? "",
    penetration: p.penetration ?? 0,
    penFormula: p.penFormula ?? "",
    propsText: p.propsText ?? "",
    charDamageStat: p.charDamageStat ?? "",
    charDamageFormula: p.charDamageFormula ?? ""
  }));
  ctx.psyVariants = sys.variants.map((v, idx) => ({
    idx,
    label: v.label ?? "",
    testMod: v.testMod ?? 0,
    note: v.note ?? ""
  }));

  // Состояние раскрытия секций (боевой блок всегда доступен, открыт если есть боевые поля)
  ctx.psyHasCombatProfile = Boolean(
    ["attack", "psychicShoot", "psychicBlade"].includes(sys.powerType) ||
    sys.damage || sys.opposed?.char || sys.charDamageStat ||
    sys.weaponProps.length || sys.profiles.length
  );
  ctx.psyHasStatsDef = Boolean(
    ef.charBonuses.length || ef.charValueBonuses.length ||
    ef.armourAll || ef.armourFormula || ef.forceFieldFormula || ef.ablativeFormula ||
    ef.woundsBonus || ef.woundsFormula || ef.initMod || ef.initFormula ||
    ef.speedMod || ef.speedFormula || ef.flyerFormula || ef.sizeMod || ef.extraReactions
  );
  ctx.psyHasHeal = Boolean(ef.healFormula || ef.clearFatigue || ef.clearConditions.length);
  ctx.psyHasControl = Boolean(
    ef.inflictConditions.length || ef.fearRating || ef.fearFormula || ef.fearAura ||
    ef.fatigueTarget || ef.corTarget || ef.insanityTarget
  );
  ctx.psyHasTestWarp = Boolean(
    ef.testMods.length || ef.veilDelta || ef.phenomenaMod ||
    ef.corGain || ef.fatigueSelf || ef.rerollRule || ef.grantedTraits
  );
  ctx.psyHasWeaponBuff = Boolean(ef.weaponBuff?.enabled || sys.powerType === "psychicBlade");
}

// ── Проверка, есть ли на психосиле уже настроенная механика ──────────────────

function hasExistingMechanics(sys) {
  if (!sys) return false;
  if (sys.damage || sys.penFormula || sys.opposed?.char || sys.charDamageStat) return true;
  if ((sys.weaponProps || []).length || (sys.profiles || []).length) return true;
  const ef = sys.effects || {};
  if ((ef.charBonuses || []).length || (ef.charValueBonuses || []).length) return true;
  if ((ef.inflictConditions || []).length || (ef.testMods || []).length || (ef.clearConditions || []).length) return true;
  if (ef.armourAll || ef.armourFormula || ef.forceFieldFormula || ef.ablativeFormula) return true;
  if (ef.healFormula || ef.clearFatigue || ef.fearRating || ef.fearFormula || ef.weaponBuff?.enabled) return true;
  if (ef.initMod || ef.initFormula || ef.speedMod || ef.speedFormula || ef.flyerFormula || ef.woundsBonus || ef.woundsFormula) return true;
  return false;
}

// ── Слушатели конструктора психосил ─────────────────────────────────────────

export function bindPsyConstructorListeners(sheet, html) {
  const item = sheet.item;
  if (item.type !== "psychicPower") return;

  // 1. Шаблоны быстрого заполнения
  html.find(".psy-preset-apply[data-preset]").on("click", async ev => {
    ev.preventDefault();
    const key = ev.currentTarget.dataset.preset;
    const preset = PSY_POWER_PRESETS[key];
    if (!preset) return;

    if (hasExistingMechanics(item.system)) {
      const ok = await foundry.applications.api.DialogV2.confirm({
        window: { title: `Применить шаблон «${preset.label}»`, icon: "fa-solid fa-wand-magic-sparkles" },
        classes: ["warhammer-dbc", "wh-cog", "wh-holo"],
        content: `<p>Заполнить механические поля психосилы <b>${esc(item.name)}</b> по шаблону <b>${esc(preset.label)}</b>?</p>
          <p style="font-size:0.86em;opacity:0.8;">Название, дисциплина, цена XP, требуемый PR и текст правил сохранятся. Текущий урон и эффекты будут заменены.</p>`,
        yes: { label: "Применить шаблон" },
        no: { label: "Отмена" },
        rejectClose: false
      });
      if (!ok) return;
    }

    const data = preset.build();
    const patch = {};
    for (const [k, v] of Object.entries(data)) patch[`system.${k}`] = v;
    await item.update(patch);
  });

  // 2. Доп. типы (extraTypes)
  html.find(".xtype-add-select").on("change", async ev => {
    const type = ev.currentTarget.value;
    if (!type) return;
    const arr = foundry.utils.deepClone(item.system.extraTypes || []);
    if (!arr.some(e => e.type === type)) {
      arr.push({ type, label: PSY_EXTRA_TYPE_LABELS[type] || type, x: "" });
      await item.update({ "system.extraTypes": arr });
    }
  });
  html.find(".xtype-remove").on("click", async ev => {
    ev.preventDefault();
    const idx = Number(ev.currentTarget.dataset.index);
    const type = ev.currentTarget.dataset.type;
    const arr = (item.system.extraTypes || []).filter((e, i) =>
      Number.isFinite(idx) ? i !== idx : e.type !== type
    );
    await item.update({ "system.extraTypes": arr });
  });
  html.find(".xtype-x").on("change", async ev => {
    const idx = Number(ev.currentTarget.dataset.index);
    const type = ev.currentTarget.dataset.type;
    const raw = ev.currentTarget.value.trim();
    const arr = foundry.utils.deepClone(item.system.extraTypes || []);
    const entry = Number.isFinite(idx) ? arr[idx] : arr.find(e => e.type === type);
    if (entry) {
      entry.x = /^-?\d+$/.test(raw) ? Number(raw) : raw;
      await item.update({ "system.extraTypes": arr });
    }
  });

  // 3. Особые свойства атаки (weaponProps — поддержка чисел и формул ratingF/rating2F)
  html.find(".wprop-add-select").on("change", async ev => {
    const key = ev.currentTarget.value;
    if (!key) return;
    const props = foundry.utils.deepClone(item.system.weaponProps || []);
    if (!props.some(p => p.key === key)) {
      props.push({ key, rating: 0, rating2: 0, ratingF: "", rating2F: "" });
      await item.update({ "system.weaponProps": props });
    }
  });
  html.find(".wprop-remove").on("click", async ev => {
    ev.preventDefault();
    const key = ev.currentTarget.dataset.key;
    if (!key) return;
    const props = (item.system.weaponProps || []).filter(p => p.key !== key);
    await item.update({ "system.weaponProps": props });
  });
  html.find(".psy-wprop-input").on("change", async ev => {
    const key = ev.currentTarget.dataset.key;
    const slot = Number(ev.currentTarget.dataset.slot) || 1;
    const props = foundry.utils.deepClone(item.system.weaponProps || []);
    const p = props.find(x => x.key === key);
    if (!p) return;
    applyPropRatingValue(p, WEAPON_PROPERTIES[key], slot, ev.currentTarget.value);
    await item.update({ "system.weaponProps": props });
  });

  // 4. Доп. профили атаки (profiles)
  html.find(".psy-profile-add").on("click", async ev => {
    ev.preventDefault();
    const arr = foundry.utils.deepClone(item.system.profiles || []);
    arr.push({
      label: "", damage: "", damageType: "energy", damageSubtype: "",
      penetration: 0, penFormula: "", propsText: "", weaponProps: [],
      charDamageStat: "", charDamageFormula: ""
    });
    await item.update({ "system.profiles": arr });
  });
  html.find(".psy-profile-remove").on("click", async ev => {
    ev.preventDefault();
    const i = Number(ev.currentTarget.dataset.index);
    const arr = (item.system.profiles || []).filter((_, idx) => idx !== i);
    await item.update({ "system.profiles": arr });
  });
  html.find(".psy-profile-field").on("change", async ev => {
    const i = Number(ev.currentTarget.dataset.index);
    const field = ev.currentTarget.dataset.field;
    const arr = foundry.utils.deepClone(item.system.profiles || []);
    if (!arr[i]) return;
    const val = ev.currentTarget.value;
    arr[i][field] = field === "penetration" ? (parseInt(val) || 0) : val;
    if (field === "propsText") arr[i].weaponProps = parsePsyProps(val);
    await item.update({ "system.profiles": arr });
  });

  // 5. Вариации броска (variants)
  html.find(".psy-variant-add").on("click", async ev => {
    ev.preventDefault();
    const arr = foundry.utils.deepClone(item.system.variants || []);
    arr.push({ label: "", testMod: 0, note: "" });
    await item.update({ "system.variants": arr });
  });
  html.find(".psy-variant-remove").on("click", async ev => {
    ev.preventDefault();
    const i = Number(ev.currentTarget.dataset.index);
    const arr = (item.system.variants || []).filter((_, idx) => idx !== i);
    await item.update({ "system.variants": arr });
  });
  html.find(".psy-variant-field").on("change", async ev => {
    const i = Number(ev.currentTarget.dataset.index);
    const field = ev.currentTarget.dataset.field;
    const arr = foundry.utils.deepClone(item.system.variants || []);
    if (!arr[i]) return;
    arr[i][field] = field === "testMod" ? (parseInt(ev.currentTarget.value) || 0) : ev.currentTarget.value;
    await item.update({ "system.variants": arr });
  });

  // 6. Бонусы Unnatural характеристик (effects.charBonuses)
  html.find(".psy-cbonus-add").on("change", async ev => {
    const stat = ev.currentTarget.value;
    if (!stat) return;
    const arr = foundry.utils.deepClone(item.system.effects?.charBonuses || []);
    arr.push({ stat, value: 0, formula: "½PR(окр.▲)" });
    await item.update({ "system.effects.charBonuses": arr, "system.effects.autoGenerated": false });
  });
  html.find(".psy-cbonus-remove").on("click", async ev => {
    ev.preventDefault();
    const idx = Number(ev.currentTarget.dataset.index);
    const arr = (item.system.effects?.charBonuses || []).filter((_, i) => i !== idx);
    await item.update({ "system.effects.charBonuses": arr, "system.effects.autoGenerated": false });
  });
  html.find(".psy-cbonus-val").on("change", async ev => {
    const idx = Number(ev.currentTarget.dataset.index);
    const arr = foundry.utils.deepClone(item.system.effects?.charBonuses || []);
    if (!arr[idx]) return;
    const { value, formula } = parseHybridNumFormula(ev.currentTarget.value);
    arr[idx].value = value;
    arr[idx].formula = formula;
    await item.update({ "system.effects.charBonuses": arr, "system.effects.autoGenerated": false });
  });

  // 7. Плоские/PR бонусы характеристик (effects.charValueBonuses)
  html.find(".psy-cvbonus-add").on("change", async ev => {
    const stat = ev.currentTarget.value;
    if (!stat) return;
    const arr = foundry.utils.deepClone(item.system.effects?.charValueBonuses || []);
    arr.push({ stat, value: 10, formula: "" });
    await item.update({ "system.effects.charValueBonuses": arr, "system.effects.autoGenerated": false });
  });
  html.find(".psy-cvbonus-remove").on("click", async ev => {
    ev.preventDefault();
    const idx = Number(ev.currentTarget.dataset.index);
    const arr = (item.system.effects?.charValueBonuses || []).filter((_, i) => i !== idx);
    await item.update({ "system.effects.charValueBonuses": arr, "system.effects.autoGenerated": false });
  });
  html.find(".psy-cvbonus-val").on("change", async ev => {
    const idx = Number(ev.currentTarget.dataset.index);
    const arr = foundry.utils.deepClone(item.system.effects?.charValueBonuses || []);
    if (!arr[idx]) return;
    const { value, formula } = parseHybridNumFormula(ev.currentTarget.value);
    arr[idx].value = value;
    arr[idx].formula = formula;
    await item.update({ "system.effects.charValueBonuses": arr, "system.effects.autoGenerated": false });
  });

  // 8. Очищение состояний (effects.clearConditions)
  html.find(".psy-clrcond-add").on("change", async ev => {
    const key = ev.currentTarget.value;
    if (!key) return;
    const arr = [...(item.system.effects?.clearConditions || [])];
    if (!arr.includes(key)) {
      arr.push(key);
      await item.update({ "system.effects.clearConditions": arr, "system.effects.autoGenerated": false });
    }
  });
  html.find(".psy-clrcond-remove").on("click", async ev => {
    ev.preventDefault();
    const key = ev.currentTarget.dataset.key;
    const arr = (item.system.effects?.clearConditions || []).filter(k => k !== key);
    await item.update({ "system.effects.clearConditions": arr, "system.effects.autoGenerated": false });
  });

  // 9. Накладываемые состояния (effects.inflictConditions)
  html.find(".psy-cond-add").on("click", async ev => {
    ev.preventDefault();
    const arr = foundry.utils.deepClone(item.system.effects?.inflictConditions || []);
    arr.push({ key: "stunned", rounds: "1", level: "", resistChar: "wp", resistMod: 0, note: "" });
    await item.update({ "system.effects.inflictConditions": arr, "system.effects.autoGenerated": false });
  });
  html.find(".psy-cond-remove").on("click", async ev => {
    ev.preventDefault();
    const idx = Number(ev.currentTarget.dataset.index);
    const arr = (item.system.effects?.inflictConditions || []).filter((_, i) => i !== idx);
    await item.update({ "system.effects.inflictConditions": arr, "system.effects.autoGenerated": false });
  });
  html.find(".psy-cond-field").on("change", async ev => {
    const idx = Number(ev.currentTarget.dataset.index);
    const field = ev.currentTarget.dataset.field;
    const arr = foundry.utils.deepClone(item.system.effects?.inflictConditions || []);
    if (!arr[idx]) return;
    const raw = ev.currentTarget.value;
    arr[idx][field] = field === "resistMod" ? (parseInt(raw) || 0) : raw;
    await item.update({ "system.effects.inflictConditions": arr, "system.effects.autoGenerated": false });
  });

  // 10. Модификаторы тестов (effects.testMods)
  html.find(".psy-tmod-add").on("click", async ev => {
    ev.preventDefault();
    const arr = foundry.utils.deepClone(item.system.effects?.testMods || []);
    arr.push({ scope: "all", label: "", mod: 10, formula: "", adv: false, dis: false });
    await item.update({ "system.effects.testMods": arr, "system.effects.autoGenerated": false });
  });
  html.find(".psy-tmod-remove").on("click", async ev => {
    ev.preventDefault();
    const idx = Number(ev.currentTarget.dataset.index);
    const arr = (item.system.effects?.testMods || []).filter((_, i) => i !== idx);
    await item.update({ "system.effects.testMods": arr, "system.effects.autoGenerated": false });
  });
  html.find(".psy-tmod-field").on("change", async ev => {
    const idx = Number(ev.currentTarget.dataset.index);
    const field = ev.currentTarget.dataset.field;
    const arr = foundry.utils.deepClone(item.system.effects?.testMods || []);
    if (!arr[idx]) return;
    if (field === "modHybrid") {
      const { value, formula } = parseHybridNumFormula(ev.currentTarget.value);
      arr[idx].mod = value;
      arr[idx].formula = formula;
    } else if (field === "adv" || field === "dis") {
      arr[idx][field] = Boolean(ev.currentTarget.checked);
    } else {
      arr[idx][field] = ev.currentTarget.value;
    }
    await item.update({ "system.effects.testMods": arr, "system.effects.autoGenerated": false });
  });

  // 11. Бафф оружия: добавляемые свойства (effects.weaponBuff.addProps — с формулами)
  html.find(".wbuff-add-select").on("change", async ev => {
    const key = ev.currentTarget.value;
    if (!key) return;
    const props = foundry.utils.deepClone(item.system.effects?.weaponBuff?.addProps || []);
    if (!props.some(p => p.key === key)) {
      props.push({ key, rating: 0, rating2: 0, ratingF: "", rating2F: "" });
      await item.update({
        "system.effects.weaponBuff.addProps": props,
        "system.effects.autoGenerated": false
      });
    }
  });
  html.find(".wbuff-remove").on("click", async ev => {
    ev.preventDefault();
    const key = ev.currentTarget.dataset.key;
    if (!key) return;
    const props = (item.system.effects?.weaponBuff?.addProps || []).filter(p => p.key !== key);
    await item.update({
      "system.effects.weaponBuff.addProps": props,
      "system.effects.autoGenerated": false
    });
  });
  html.find(".psy-wbuff-prop-input").on("change", async ev => {
    const key = ev.currentTarget.dataset.key;
    const slot = Number(ev.currentTarget.dataset.slot) || 1;
    const props = foundry.utils.deepClone(item.system.effects?.weaponBuff?.addProps || []);
    const p = props.find(x => x.key === key);
    if (!p) return;
    applyPropRatingValue(p, WEAPON_PROPERTIES[key], slot, ev.currentTarget.value);
    await item.update({
      "system.effects.weaponBuff.addProps": props,
      "system.effects.autoGenerated": false
    });
  });
}
