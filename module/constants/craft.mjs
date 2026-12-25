// module/constants/craft.mjs
// Данные и движок системы Крафта и Исследований (Warhammer DBC).
//
// Крафт — расширенный тест. Сложность считается из Редкости (как реквизиция)
// и Качества; Банк Успехов зависит от категории/размера (ориентир, правит ГМ)
// и множится по Качеству. Навык определяется категорией предмета; при Trade
// прочие навыки крафта получают +10, Знания +20; при Tech-Use/Medicae Знания +10.
// Инструменты дают модификатор ко всем навыкам комбинированного теста.
//
// Все числа — ориентир и правятся в окне (решение всегда за ГМом).

import { signedDeg } from "../helpers/test.mjs";
import { SKILLS_DEF, GROUP_SKILLS_DEF, ruSpecialty, specialtyMatches } from "./skills.mjs";
import { SKILL_RANKS } from "./characteristics.mjs";
import { AELDARI_MATERIALS, AELDARI_CRAFT_RULES, AELDARI_RUNE_RULES } from "./aeldari-gear-full.mjs";

export { AELDARI_MATERIALS, AELDARI_CRAFT_RULES, AELDARI_RUNE_RULES };

// Порядок Редкости для выпадающего списка: −5..+5, 0 по центру.
export const RARITY_ORDER = [-5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5];

// ── Качество: множитель Банка + модификатор сложности (корбук стр. 165, 467;
//    кн. Аэльдари стр. 126, 134; кн. Друкхари стр. 110) ──────────────────────
export const CRAFT_QUALITY = {
  poor:    { label: "Низкое (Poor.Q)",      bankMult: 0.25, diff:  10, xenosDiff:  10 },
  common:  { label: "Обычное (Comm.Q)",     bankMult: 1,    diff:   0, xenosDiff:   0 },
  good:    { label: "Хорошее (Good.Q)",     bankMult: 4,    diff: -10, xenosDiff: -20 },
  best:    { label: "Высшее (Best.Q)",      bankMult: 14,   diff: -20, xenosDiff: -30 },
  artisan: { label: "Ремесленное (Arts.Q)", bankMult: 36,   diff: -70, xenosDiff: -70, aeldariOnly: true, shieldGearMult: 18 }
};

/** Модификатор сложности Качества (для Аэльдари/Друкхари: Good −20, Best −30, Arts −70). */
export function craftQualityDiff(quality, category = null) {
  const q = CRAFT_QUALITY[quality] || CRAFT_QUALITY.common;
  return category?.xenosQuality ? (q.xenosDiff ?? q.diff) : q.diff;
}

/** Множитель Банка Качества (Arts.Q: ×36 для оружия/брони, ×18 для силовых щитов и снаряжения; кн. Аэльдари стр. 126). */
export function craftQualityBankMult(quality, category = null) {
  const q = CRAFT_QUALITY[quality] || CRAFT_QUALITY.common;
  if (quality === "artisan" && category?.artisanHalfBank && q.shieldGearMult) return q.shieldGearMult;
  return q.bankMult;
}

// ── Редкость → модификатор сложности (стр. 165, таблица реквизиции) ──────────
export const RARITY_LABELS = {
  "-5": "Повсеместно", "-4": "Распространено", "-3": "Изобильно", "-2": "Обычно",
  "-1": "Средне", "0": "Дефицит", "1": "Редко", "2": "Очень редко",
  "3": "Чрезвычайно редко", "4": "Почти уникально", "5": "Уникально"
};
const RARITY_DIFF_TABLE = {
  "-5": 70, "-4": 50, "-3": 30, "-2": 20, "-1": 10,
  "0": 0, "1": -10, "2": -20, "3": -30, "4": -50, "5": -70
};
export function rarityDiff(r) {
  const k = String(Math.max(-5, Math.min(5, Math.round(Number(r || 0)))));
  return RARITY_DIFF_TABLE[k] ?? (-10 * Number(r || 0));
}

// ── Инструменты (модификатор ко всем навыкам крафта) ────────────────────────
export const CRAFT_TOOLS = [
  { key: "none",    mod: -30, label: "Совсем без инструментов",  note: "Топор без инструментов, дом голыми руками." },
  { key: "improv",  mod: -20, label: "Импровизированные",        note: "Ковка молотом на костре, химикаты на кухне." },
  { key: "primit",  mod: -10, label: "Примитивные",              note: "Инструменты дикого мира / из мусора." },
  { key: "common",  mod:   0, label: "Обычные",                  note: "Стандартный набор." },
  { key: "good",    mod: +10, label: "Качественные (Good.Q)",    note: "Плазменная кузница, полноценная лаборатория." },
  { key: "best",    mod: +20, label: "Очень качественные (Best.Q)", note: "Полевая кузница Механикум, Апотекарион." },
  { key: "master",  mod: +30, label: "Мастерский комплект",      note: "Стационарная/корабельная кузница Механикум, Апотекарион Астартес." },
  { key: "haemLab", mod: +60, label: "Лаборатория Гемункула",    note: "Стационарный комплекс R4 (+60 крафт/исследование; +80 Medicae/Chymistry/Chymist; кн. Друкхари стр. 63)." }
];

// ── Категории предметов: навыки крафта (req) и навыки исследования (research) ─
// req: массив требований. Каждое: {skill:"techUse"} или {group:"trade", spec:"Weaponsmith"}.
// alt (строка) — примечание об альтернативном Знании. baseBank — ориентир Банка.
const S  = (skill) => ({ skill });
const G  = (group, spec) => ({ group, spec });

// Категории по «первой таблице» (Банки Успехов по Категории × Редкости), с
// корректным маппингом Навыков из «второй таблицы». banks = [<0, 0, 1, 2, 3, 4, 5];
// null = «–» (не создаётся при этой Редкости). machine=true — примечание ×(Размер+1).
const C = (key, label, icon, req, banks, extra = {}) => ({ key, label, icon, req, banks, ...extra });

export const CRAFT_CATEGORIES = [
  C("improv",     "Оружие/ловушки из подручных", "improv",  [ S("survival") ],                                                   [4, 6, 8, null, null, null, null]),
  C("explosive",  "Взрывчатка",                  "explosive", [ S("techUse") ],                                                [4, 6, 10, 20, 40, 90, 200]),
  C("primWeapon", "Примитивное оружие",          "primWeapon",   [ G("trade", "Weaponsmith") ],                                       [5, 10, 20, null, null, null, null]),
  C("firearm",    "Огнестрельное оружие",        "firearm",   [ G("trade", "Weaponsmith") ],                                       [10, 15, 30, 55, 100, 250, 750]),
  C("bolt",       "Болт-оружие",                 "bolt",  [ G("trade", "Weaponsmith"), S("techUse"), G("forbiddenLore", "Mechanicum") ], [null, null, 40, 75, 200, 700, 2000], { alt: "For.Lore (Mechanicum или Astartes)" }),
  C("lasWeapon",  "Лаз-оружие",                  "lasPlasma",[ G("trade", "Weaponsmith"), S("techUse") ],                         [20, 20, 30, 75, 250, 1000, 2300]),
  C("lasPlasma",  "Плазма и Мельта",             "lasPlasma",[ G("trade", "Weaponsmith"), S("techUse"), G("forbiddenLore", "Mechanicum") ], [20, 20, 30, 75, 250, 1000, 2300]),
  C("volkiteGrav","Волькитовое и грав-оружие",   "mechWeapon",[ G("trade", "Weaponsmith"), S("techUse"), G("forbiddenLore", "Archeotech") ], [null, null, null, 100, 300, 1000, 2300], { alt: "Корбук стр. 467: For.Lore (Archeotech)" }),
  C("flamer",     "Огнемёты",                    "flamer",   [ G("trade", "Weaponsmith"), S("techUse") ],                         [10, 10, 20, 40, 80, 200, 600]),
  C("launcher",   "Пусковые установки",          "launcher", [ G("trade", "Weaponsmith"), S("techUse") ],                     [5, 10, 20, 45, 90, 220, 700]),
  C("grenade",    "Гранаты и ракеты",            "grenade",[ G("trade", "Weaponsmith"), S("techUse") ],                        [2, 4, 8, 15, 30, 90, 250]),
  C("mechWeapon", "Оружие Механикум",            "mechWeapon",  [ G("trade", "Weaponsmith"), S("techUse"), G("forbiddenLore", "Mechanicum") ], [null, 25, 50, 100, 300, 1000, 2300]),
  C("ammo",       "Боеприпасы",                  "ammo",  [ G("trade", "Weaponsmith") ],                                       [1, 2, 4, 10, 20, 60, 120]),
  C("chainShock", "Пило и Шоковое оружие",       "chainShock", [ G("trade", "Weaponsmith"), S("techUse") ],                         [15, 15, 30, 55, 100, 250, 750]),
  C("powerWeapon","Силовое оружие",              "powerWeapon", [ G("trade", "Weaponsmith"), S("techUse"), G("forbiddenLore", "Mechanicum") ], [null, null, null, 75, 200, 700, 2000]),
  C("psychicW",   "Психосиловое оружие",         "psychicW",[ G("trade", "Weaponsmith"), G("forbiddenLore", "Warp") ],          [null, null, null, null, 400, 1000, 2300], { alt: "Пронизывание (стр. 468): всегда как Comm.Q, ГМ может снизить Банк до −90%" }),
  C("weaponMod",  "Модификации оружия",          "weaponMod",   [ G("trade", "Weaponsmith"), S("techUse") ],                         [5, 10, 15, 30, 70, 160, 350]),
  C("armor",      "Броня",                       "armor", [ G("trade", "Armourer") ],                                          [10, 20, 40, 80, 200, 700, 1500]),
  C("powerArmor", "Силовая и Ячеистая броня",    "powerArmor", [ G("trade", "Armourer"), S("techUse") ],                       [null, null, null, 100, 250, 900, 2500]),
  C("exoSuit",    "Экзо-Костюмы / Терминаторская","exoSuit", [ G("trade", "Armourer"), S("techUse"), G("forbiddenLore", "Mechanicum") ], [null, null, null, 200, 500, 1800, 5000]),
  C("armorMod",   "Модификации брони",           "armorMod",   [ G("trade", "Armourer"), S("techUse") ],                            [5, 10, 20, 40, 100, 300, 700]),
  C("systems",    "Системы",                     "systems",[ S("techUse"), G("forbiddenLore", "Mechanicum") ],                  [null, 20, 40, 75, 150, 500, 800], { artisanHalfBank: true }),
  C("shield",     "Технологические щиты",        "shield", [ S("techUse"), G("forbiddenLore", "Archeotech") ],             [null, null, null, 80, 200, 700, 2000], { artisanHalfBank: true, alt: "For.Lore (Archeotech или Mechanicum)" }),
  C("warpShield", "Чародейские щиты",            "shield", [ G("scholasticLore", "Occult"), G("forbiddenLore", "Warp") ],  [null, null, null, 80, 200, 700, 2000], { artisanHalfBank: true, alt: "For.Lore (Heresy или Warp)" }),
  C("gear",       "Снаряжение",                  "gear", [ S("techUse") ],                                                 [5, 10, 20, 40, 100, 300, 700], { artisanHalfBank: true }),
  C("tools",      "Инструменты",                 "tools", [ S("techUse") ],                                                    [2, 5, 10, 30, 80, 250, 600], { artisanHalfBank: true }),
  C("bionics",    "Бионика и Мехадендриты",      "bionics",[ S("techUse"), G("forbiddenLore", "Mechanicum") ],                 [null, 15, 25, 50, 120, 320, 750]),
  C("cyber",      "Кибернетика",                 "cyber",[ S("techUse"), G("forbiddenLore", "Mechanicum") ],                 [null, 20, 35, 70, 150, 400, 1000]),
  C("chem",       "Химия (наркотики и яды)",     "chem",  [ G("trade", "Chymist") ],                                           [1, 2, 4, 10, 20, 60, 120]),
  C("wheeled",    "Колёсные машины",             "wheeled",[ G("trade", "Engineer") ],                                         [30, 40, 60, 100, 200, 350, 700], { machine: true }),
  C("tracked",    "Гусеничные машины",           "tracked",[ G("trade", "Engineer") ],                                         [40, 80, 120, 180, 300, 400, 800], { machine: true }),
  C("walker",     "Шагоходы",                    "walker",[ G("trade", "Engineer") ],                                         [null, 100, 140, 200, 350, 500, 1000], { machine: true }),
  C("flyer",      "Самолёты",                    "flyer",[ G("trade", "Engineer") ],                                         [null, 200, 300, 400, 600, 1000, 1500], { machine: true }),
  C("skimmer",    "Скиммеры",                    "skimmer",[ G("trade", "Engineer") ],                                         [null, null, null, null, 700, 1200, 2000], { machine: true }),
  C("demonHull",  "Оболочки демонических машин", "demonHull", [ G("trade", "Engineer"), G("forbiddenLore", "Warp") ],              [15, 20, 30, 50, 100, 175, 350], { machine: true }),
  // ── Аэльдари и Друкхари: Психокость, Руны, Биоскульптура ──────────────────
  C("wraithboneGear", "Психокостяное оружие/броня (Аэльдари)", "psychicW", [ G("forbiddenLore", "Bonesinger") ], [null, 15, 30, 70, 160, 450, 1200], { xenosQuality: true, bonesinger: true, alt: "Певец Кости (стр. 296–297): For.Lore(Bonesinger)(F/I), +5 за бPR (>0); призыв: 4 ч → 100 г × Успехи" }),
  C("eldarRunes",     "Руны и Камни Душ (Аэльдари)",           "psychicW", [ G("forbiddenLore", "Bonesinger"), G("scholasticLore", "Occult") ], [null, null, 25, 60, 150, 400, 1000], { xenosQuality: true, bonesinger: true, artisanHalfBank: true, alt: "Аэльдари (стр. 126, 297): Arts.Q для снаряжения ×18, Good −20 / Best −30" }),
  C("drukhariCraft",  "Оружие/Броня Комморага (Друкхари)",     "armor",    [ G("trade", "Weaponsmith"), S("techUse") ],               [10, 20, 35, 75, 180, 500, 1400], { xenosQuality: true, alt: "Друкхари (стр. 110): Good −20, Best −30, Arts −70 (Банк ×36; нельзя улучшать до Arts.Q)" }),
  C("haemFleshcraft", "Биоскульптура и Гомункулярии (Гемункул)","chem",    [ S("medicae"), G("trade", "Chymist") ],                   [10, 20, 40, 90, 220, 600, 1600], { xenosQuality: true, alt: "Лаборатория Гемункула (стр. 63): +60 крафт, +80 Medicae/Chymistry/Chymist" })
];

/**
 * Призыв Психокости (Певец Кости, Книга Аэльдари, гл. VII, стр. 296):
 * 4 часа пения без материалов → 100 г молодой психокости за каждый Успех
 * (психопластик ×3 = 300 г/успех, стелхене ×1 = 100 г/успех).
 */
export function summonWraithbone({ deg = 0, hours = 4, material = "wraithbone" } = {}) {
  const shifts = Math.max(1, Math.floor((Number(hours) || 4) / 4));
  const matMult = material === "psychoplastic" ? 3 : 1;
  const perShiftGrams = Math.max(0, Number(deg) || 0) * 100 * matMult;
  return {
    shifts,
    material,
    grams: perShiftGrams * shifts,
    kg: Number(((perShiftGrams * shifts) / 1000).toFixed(2))
  };
}

// Банк из таблицы по Редкости. bucket: r<0 → индекс 0, r 0..5 → r+1. null = не создаётся.
export function bankFromTable(category, rarity) {
  if (!category?.banks) return null;
  const r = Number(rarity || 0);
  const idx = r < 0 ? 0 : Math.min(6, r + 1);
  const v = category.banks[idx];
  return (v === null || v === undefined) ? null : v;
}

// ── Исследование: только Tech-Use, Medicae, Linguistics, Forbidden/Scholastic Lore ─
export const RESEARCH_SKILLS = [
  { skill: "techUse" }, { skill: "medicae" },
  { group: "linguistics" }, { group: "forbiddenLore" }, { group: "scholasticLore" }
];
export const RESEARCH_KINDS = [
  { key: "blueprint", label: "Чертёж / рецепт для крафта" },
  { key: "psychic",   label: "Психосила / ритуал / вязь" },
  { key: "truename",  label: "Истинное имя демона" },
  { key: "lore",      label: "Изучение (обоснование Знаний)" },
  { key: "other",     label: "Иное знание" }
];

// ── Материалы (справочно) ───────────────────────────────────────────────────
export const CRAFT_MATERIALS = [
  { r: -3, name: "Рокрит",         desc: "Стройматериал-пенобетон; строительство и кораблестроение." },
  { r: -3, name: "Пластек",        desc: "Лёгкий прочный полимер; почти всё, флак-броня." },
  { r: -2, name: "Пласталь",       desc: "Прочный сплав железа; каркасы, листы брони, панцирь." },
  { r: -1, name: "Керамит",        desc: "Жароустойчивый композит; силовая броня, обшивка." },
  { r: -1, name: "Латейская Сталь", desc: "Сталь с адамантием в 0-G; клинки, пило-оружие." },
  { r: -1, name: "Телдрит",        desc: "Жидкий металл; компенсаторы отдачи танков." },
  { r:  0, name: "Диамантин",      desc: "Твёрдый органик (зубы/когти ксеносов); укрепление." },
  { r:  1, name: "Адамантин",      desc: "Прочный лёгкий металл; терминаторская броня, щиты." },
  { r:  2, name: "Психокристаллы", desc: "Формируются в местах пси-резонанса; пси-технологии." },
  { r:  3, name: "Ноктилит",       desc: "Ковкий в магнитном поле; подавление/усиление Варпа." },
  // ── Материалы Аэльдари (Книга Аэльдари, гл. VII) ──
  { r: -4, name: "Психопластик",     eldar: true, desc: "Бытовой материал Аэльдари, считается психокостью; призыв ×3 (300 г/успех)." },
  { r: -1, name: "Психокость",       eldar: true, desc: "Конструкционный материал Певцов Кости (возраст от R−2 свежей до R5 эпохи до Падения)." },
  { r:  0, name: "Стекло Души",      eldar: true, desc: "Особый прочный витражный кристалл Аэльдари; хранит образы и психические отпечатки." },
  { r:  1, name: "Стелхене",         eldar: true, desc: "Адаптивный стелс-материал Рейнджеров; подходит для маскировочной обшивки." },
  { r:  3, name: "Кристалл Анафемы", eldar: true, desc: "Ресурс Призрачных Звёзд (R2 Арлекинам/Друкхари/Корсарам); свойство Пронизывания / Toxic (3)." }
];

// ── Разрешение навыка крафтера ──────────────────────────────────────────────
// req: {skill} или {group,spec}. Возвращает {label, total, trained, char}.
export function reqSkillLabel(req) {
  if (req.skill) return SKILLS_DEF[req.skill]?.label || req.skill;
  const g = GROUP_SKILLS_DEF[req.group]?.label || req.group;
  return req.spec ? `${g} (${ruSpecialty(req.spec)})` : g;
}
export function reqIsLore(req) {
  if (req.group) return ["forbiddenLore", "scholasticLore", "commonLore"].includes(req.group);
  return false;
}
export function reqIsTrade(req) { return req.group === "trade"; }

export function resolveSkillTotal(actor, req) {
  const label = reqSkillLabel(req);
  if (!actor) return { label, total: null, trained: false };
  const sys = actor.system || {};
  if (req.skill) {
    const sk = sys.skills?.[req.skill];
    const total = sk?.total ?? null;
    return { label, total, trained: !!sk && sk.rank && sk.rank !== "untrained" };
  }
  // Групповой навык: ищем специализацию по RU/EN-эквивалентности, иначе нетренированный (char −20).
  const entries = Array.isArray(sys.groupSkills?.[req.group]) ? sys.groupSkills[req.group] : [];
  const hit = entries.find(e => specialtyMatches(e.specialty || e.name || "", req.spec || ""));
  if (hit) return { label, total: hit.total ?? null, trained: hit.rank && hit.rank !== "untrained" };
  // Нетренированный: характеристика группы − 20.
  const def = GROUP_SKILLS_DEF[req.group];
  const charVal = def ? (actor.system.characteristics?.[def.char]?.total ?? 0) : 0;
  return { label, total: charVal - 20, trained: false };
}

const LORE_GROUPS = ["forbiddenLore", "scholasticLore", "commonLore"];

// ── Реальные навыки крафтера для выбора вручную ─────────────────────────────
// Групповые Навыки (Ремесло/Знания) вписываются на листе со своими спец-названиями,
// поэтому крафтер выбирает конкретный Навык из того, что у него есть на самом деле.
// research=true — оставляем только Навыки исследования (Tech-Use, Medicae,
// Linguistics, Forbidden/Scholastic Lore).
// Крафт учитывает только релевантные Навыки: плоские Tech-Use/Survival/Medicae и
// групповые Ремесло + Знания. Исследование — Tech-Use/Medicae + Знания/Лингвистика.
const CRAFT_FLAT    = ["survival", "techUse", "medicae"];
const CRAFT_GROUPS  = ["trade", "forbiddenLore", "scholasticLore"];
const RESEARCH_FLAT = ["techUse", "medicae", "logic"];
const RESEARCH_GRPS = ["linguistics", "forbiddenLore", "scholasticLore"];

export function buildAvailableSkills(actor, research = false, reqs = []) {
  const out = [];
  const chars = actor?.system?.characteristics || {};
  const untr = (charKey) => (chars[charKey]?.total ?? 0) - 20;
  const flatOk  = research ? RESEARCH_FLAT : CRAFT_FLAT;
  const groupOk = research ? RESEARCH_GRPS : CRAFT_GROUPS;

  const rank = (r) => SKILL_RANKS[r ?? "untrained"]?.bonus ?? -20;

  for (const [key, def] of Object.entries(SKILLS_DEF)) {
    if (!flatOk.includes(key)) continue;
    const sk = actor?.system?.skills?.[key];
    out.push({ value: `skill:${key}`, label: def.label,
      total: sk?.total ?? untr(def.char), rankBonus: rank(sk?.rank), char: def.char || "int",
      isLore: false, isTrade: false });
  }
  for (const [gkey, gdef] of Object.entries(GROUP_SKILLS_DEF)) {
    if (!groupOk.includes(gkey)) continue;
    const entries = Array.isArray(actor?.system?.groupSkills?.[gkey]) ? actor.system.groupSkills[gkey] : [];
    entries.forEach((e, idx) => {
      const spec = e.specialty || e.name || "—";
      out.push({ value: `group:${gkey}:spec:${spec}`, spec, label: `${gdef.label} (${ruSpecialty(spec)})`,
        total: e.total ?? untr(e.char || gdef.char), rankBonus: rank(e.rank), char: e.char || gdef.char || "int",
        isLore: LORE_GROUPS.includes(gkey), isTrade: gkey === "trade" });
    });
  }
  // Добавляем явные неизученные варианты для требуемых категорией групповых навыков,
  // чтобы suggestOption не подменял отсутствующий Trade/Lore на «Выживание» и сохранял синергию.
  for (const req of (Array.isArray(reqs) ? reqs : [])) {
    if (!req?.group || !groupOk.includes(req.group)) continue;
    const gdef = GROUP_SKILLS_DEF[req.group];
    if (!gdef) continue;
    const spec = String(req.spec || "").trim();
    const already = out.some(o => o.value.startsWith(`group:${req.group}:`) && (!spec || specialtyMatches(o.spec || o.label, spec)));
    if (already) continue;
    const val = `group:${req.group}:untrained:${spec || "any"}`;
    if (out.some(o => o.value === val)) continue;
    const specRu = spec ? ` (${ruSpecialty(spec)})` : "";
    out.push({
      value: val,
      spec,
      label: `${gdef.label}${specRu} [неизуч.]`,
      total: untr(gdef.char),
      rankBonus: -20,
      char: gdef.char || "int",
      isLore: LORE_GROUPS.includes(req.group),
      isTrade: req.group === "trade",
      untrained: true
    });
  }
  return out;
}
export function findSkillOption(available, value) { return available.find(o => o.value === value) || null; }

// Авто-подбор варианта по подсказке категории (req) из доступных навыков.
export function suggestOption(available, req) {
  if (!req) return available[0]?.value || "";
  if (req.skill) {
    const o = available.find(a => a.value === `skill:${req.skill}`);
    if (o) return o.value;
  }
  if (req.group) {
    // Сначала ищем изученный навык точной специализации, затем неизученный точной специализации, затем любой из группы.
    const trainedExact = available.find(a => !a.untrained && a.value.startsWith(`group:${req.group}:`) && specialtyMatches(a.spec || a.label, req.spec || ""));
    if (trainedExact) return trainedExact.value;
    const untrainedExact = available.find(a => a.untrained && a.value.startsWith(`group:${req.group}:`) && specialtyMatches(a.spec || a.label, req.spec || ""));
    if (untrainedExact) return untrainedExact.value;
    const anyG = available.find(a => a.value.startsWith(`group:${req.group}:`));
    if (anyG) return anyG.value;
  }
  return available[0]?.value || "";
}

// Комбинированный тест (стр. 25, 467): ОДИН бросок проверяется против
// НАИМЕНЬШЕГО из итоговых порогов участвующих навыков!
// Синергия крафта (стр. 467):
//   • Trade в тесте → прочие навыки получают +10, Знания +20;
//   • без Trade, но с Tech-Use/Medicae → Знания получают +10.
// mods: { rarityMod, qualityMod, toolMod, gmMod, improveMod, fatigueMod, talentMod, bonesingerMod }
export function computeCombined(selectedOpts, mods = {}) {
  const opts = selectedOpts.filter(Boolean);
  const external = (mods.rarityMod || 0) + (mods.qualityMod || 0)
    + (mods.toolMod || 0) + (mods.gmMod || 0) + (mods.improveMod || 0) + (mods.fatigueMod || 0)
    + (mods.talentMod || 0) + (mods.bonesingerMod || 0);
  if (!opts.length) return { limit: null, external, rows: [] };

  const hasTrade   = opts.some(o => o.isTrade);
  const hasTechMed = opts.some(o => /^skill:(techUse|medicae)$/.test(o.value));
  const syn = (o) => {
    if (hasTrade) return o.isLore ? 20 : (o.isTrade ? 0 : 10);
    if (hasTechMed && o.isLore) return 10;
    return 0;
  };

  const rows = opts.map(o => {
    const s = syn(o);
    const eff = o.total + s + external;
    return {
      value: o.value,
      label: o.label,
      total: o.total,
      rankBonus: o.rankBonus,
      char: o.char || "int",
      synergy: s,
      eff,
      isPrimary: false,
      contrib: o.total + s
    };
  });
  let minIdx = 0;
  for (let i = 1; i < rows.length; i++) if (rows[i].eff < rows[minIdx].eff) minIdx = i;
  rows[minIdx].isPrimary = true;
  const primary = rows[minIdx];
  const limit = primary.eff;
  return { limit, external, primary, hasTrade, hasTechMed, rows };
}

/** Итоговый Банк Успехов с учётом Качества, Улучшения, Размера машины и режима Исследования. */
export function bankFor(baseBank, quality, improve, { category = null, machineSize = 0, research = false } = {}) {
  if (research) return Math.max(1, Math.round(Number(baseBank || 1)));
  const mult = craftQualityBankMult(quality, category);
  const machineMult = category?.machine ? Math.max(1, Math.round(Number(machineSize) || 0) + 1) : 1;
  let bank = Math.round(Number(baseBank || 0) * machineMult * mult);
  // Аэльдари стр. 126 / Друкхари стр. 110: предметы нельзя улучшать до Arts.Q
  if (improve && quality !== "artisan") bank = Math.round(bank / 2);
  return Math.max(1, bank);
}

/** Определяет активные таланты ветки Крафта (корбук стр. 101) и бонус Певца Кости (Аэльдари стр. 297). */
export function detectCraftTalents(actor) {
  const res = {
    workaholic: false,
    fabricator: false,
    safetyPrecautions: false,
    slowShift: false,
    prototyping: false,
    locum: false,
    masterEngineseer: false,
    basePR: Math.max(0, Number(actor?.system?.psyker?.rating) || 0),
    hasMentalDisorder: Array.isArray(actor?.system?.disorders) && actor.system.disorders.length > 0
  };
  if (!actor?.items) return res;
  for (const it of actor.items) {
    if (it.type !== "talent" && it.type !== "trait") continue;
    const n = String(it.name || "").toLowerCase();
    if (/workaholic|трудоголик/.test(n)) res.workaholic = true;
    if (/fabricator|фабрикатор/.test(n) && !/фабрикатор-лорд|fabricator-lord/.test(n)) res.fabricator = true;
    if (/safety\s+precautions|техника\s+безопасности/.test(n)) res.safetyPrecautions = true;
    if (/slow\s+shift|медленная\s+смена/.test(n)) res.slowShift = true;
    if (/prototyping|прототипирование/.test(n)) res.prototyping = true;
    if (/\blocum\b|локум/.test(n)) res.locum = true;
    if (/master\s+engineseer|мастер-технопровидец/.test(n)) res.masterEngineseer = true;
  }
  return res;
}

// Степени успеха теста d100 vs target (роллер отрабатывает одну смену).
export function degreesOfSuccess(roll, target) {
  return signedDeg(roll, target);   // стр. 25: 1–5 — успех, 96+ — провал
}
