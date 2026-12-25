// module/apps/npc-forge.mjs
// 15-Second NPC Threat Forge (Warhammer DBC · Foundry v14 · Reliquary AppV2).
// Чистый генератор 100% Foundry v14 TypeDataModel-валидных противников (4 тира × 8 фракций × 6 ролей).

import { CHARACTERISTICS, SKILL_RANKS } from "../constants/characteristics.mjs";
import { DAMAGE_TYPES, WEAPON_CLASSES } from "../constants/items.mjs";
import { SKILLS_DEF } from "../constants/skills.mjs";
import { CHARACTER_CHAR_KEYS, CHARACTER_SKILL_KEYS } from "../data/defaults/shared.mjs";
import { NS } from "../helpers/html.mjs";
import { ensureStyle } from "../helpers/lazy-css.mjs";
import { clamp } from "../helpers/utils.mjs";
import { decorateCogFrame } from "../sheets/v2/cog-chrome.mjs";

const _api = globalThis.foundry?.applications?.api || {};
const BaseForgeApp = (_api.ApplicationV2 && _api.HandlebarsApplicationMixin)
  ? _api.HandlebarsApplicationMixin(_api.ApplicationV2) : class {};

const HIT_ZONES = Object.freeze(["head", "body", "rightArm", "leftArm", "rightLeg", "leftLeg"]);
const COUNT_STEPS = Object.freeze([1, 2, 3, 4, 5, 6]);
const SKILL_RANK_ORDER = Object.freeze(["untrained", "knows", "trained", "veteran", "expert", "master"]);

const _mods = (ws, bs, s, t, ag, int, per, wp, fel, inf) => Object.freeze({ ws, bs, s, t, ag, int, per, wp, fel, inf });
const _tier = (key, label, shortLabel, badge, icon, baseStat, wounds, talentCount, fate, skillStep, psyRating, armorTier, dmgBonus, forceField, fear, unnaturalBonus, minorNpc, quality, hint) =>
  Object.freeze({ key, label, shortLabel, badge, icon, baseStat, wounds, talentCount, fate, skillStep, psyRating, armorTier, dmgBonus, forceField, fear, unnaturalBonus, minorNpc, quality, hint });
const _fac = (key, label, shortLabel, icon, race, alignment, size, isTechpriest, shieldNature, psyClass, img, woundsMod, titlePrefix, statMods) =>
  Object.freeze({ key, label, shortLabel, icon, race, alignment, patronGod: "undivided", size, isTechpriest, disposition: -1, shieldNature, psyClass, img, woundsMod, titlePrefix, statMods });
const _role = (key, label, shortLabel, icon, unnaturalStat, skills, statMods) =>
  Object.freeze({ key, label, shortLabel, icon, unnaturalStat, skills: Object.freeze(skills), statMods });
const _w = (name, weaponClass, weaponType, range, rofSingle, rofSemi, rofFull, damage, damageType, penetration, mag, reload, props = [], special = "") =>
  Object.freeze({ name, weaponClass, weaponType, range, rofSingle, rofSemi, rofFull, damage, damageType, penetration, mag, reload, props, special });
const _a = (name, armorType, head, body, arms, legs, maxAgility, props = [], weight = 8) =>
  Object.freeze({ name, armorType, head, body, arms, legs, maxAgility, props, weight });
const _tr = (name, rating, benefit, effects = {}) => Object.freeze({ name, rating, benefit, effects });
const _psy = (name, discipline, powerType, prRequired, testMod, action, range, sustainable, damage, damageType, penetration, props, effect) =>
  Object.freeze({ name, discipline, powerType, prRequired, testMod, action, range, sustainable, damage, damageType, penetration, props, effect });

// ── 4 Канонических тира угрозы ───────────────────────────────────────────────
export const NPC_THREAT_TIERS = Object.freeze({
  trooper: _tier("trooper", "Рядовой / Трупер",  "Рядовой", "I",   "fa-solid fa-user",        30, 10, 1, 0, 1, 2, 0, 0,  0, 0, 0, true,  "common", "База ~30 · Раны 10 · 1 талант · массовый боец строя."),
  veteran: _tier("veteran", "Ветеран / Сержант", "Ветеран", "II",  "fa-solid fa-user-shield", 38, 14, 3, 1, 2, 3, 1, 1,  0, 0, 0, false, "common", "База ~38 · Раны 14 · 3 таланта · закалённый боец или сержант."),
  elite:   _tier("elite",   "Элита / Чемпион",   "Элита",   "III", "fa-solid fa-skull",       46, 18, 5, 2, 3, 4, 2, 2, 30, 0, 2, false, "good",   "База ~46 · Раны 18 · 5 талантов · Сверхъест. черта + Силовое поле."),
  boss:    _tier("boss",    "Босс / Лорд",       "Босс",    "IV",  "fa-solid fa-crown",       55, 26, 7, 3, 4, 6, 3, 3, 45, 2, 4, false, "best",   "База ~55 · Раны 26 · 7 талантов · Сверхъест. + Силовое поле + Страх.")
});

// ── 8 Иконических фракций Warhammer 40,000 ───────────────────────────────────
export const NPC_FACTIONS = Object.freeze({
  imperium_guard: _fac("imperium_guard", "Астра Милитарум / Гвардия",  "Гвардия",    "fa-solid fa-shield-halved",     "human",    "loyalist", 0, false, "technological", "bound",          "icons/svg/soldier.svg",  0, "Гвардеец",           _mods(0,  2,  0,  2,  0,  0, 2,  2,  0,  0)),
  inquisition:    _fac("inquisition",    "Инквизиция / Арбитес",       "Инквизиция", "fa-solid fa-scale-balanced",    "human",    "loyalist", 0, false, "technological", "bound",          "icons/svg/eye.svg",      1, "Оперативник Ордоса", _mods(2,  2,  0,  2,  0,  4, 4,  4,  2,  5)),
  astartes:       _fac("astartes",       "Адептус Астартес",           "Астартес",   "fa-solid fa-chess-knight",      "astartes", "loyalist", 1, false, "technological", "bound",          "icons/svg/helmet.svg",   6, "Космодесантник",     _mods(6,  6,  8,  8,  4,  2, 4,  6,  0,  4)),
  cultists:       _fac("cultists",       "Культисты / Еретики",        "Культисты",  "fa-solid fa-fire-flame-curved", "human",    "heretic",  0, false, "warp",          "unbound",        "icons/svg/hood.svg",    -1, "Культист",           _mods(2, -2,  0,  0,  2, -2, 0,  2, -2, -2)),
  chaos_marines:  _fac("chaos_marines",  "Космодесант Хаоса",          "ХСМ",        "fa-solid fa-skull-crossbones",  "astartes", "heretic",  1, false, "warp",          "unbound",        "icons/svg/skull.svg",    6, "Легионер Хаоса",     _mods(8,  6,  8,  8,  4,  2, 4,  6, -2,  5)),
  aeldari:        _fac("aeldari",        "Аэльдари Мира-Корабля",      "Аэльдари",   "fa-solid fa-star",              "azuriane", "neutral",  0, false, "warp",          "ancientMastery", "icons/svg/wing.svg",     0, "Воин Аэльдари",      _mods(4,  6, -2, -2, 10,  4, 8,  6,  2,  2)),
  drukhari:       _fac("drukhari",       "Друкхари Комморры",          "Друкхари",   "fa-solid fa-khanda",            "drukhari", "heretic",  0, false, "technological", "unbound",        "icons/svg/sword.svg",    0, "Кабалит Друкхари",   _mods(6,  6,  0, -2, 10,  4, 6, -2,  0,  2)),
  mechanicum:     _fac("mechanicum",     "Адептус Механикум / Скитарии","Механикум", "fa-solid fa-gears",             "human",    "loyalist", 0, true,  "technological", "bound",          "icons/svg/cog.svg",      2, "Скитарий",           _mods(0,  6,  2,  6,  0,  8, 4,  4, -6,  2))
});

// ── 6 Боевых ролей ───────────────────────────────────────────────────────────
export const NPC_ROLES = Object.freeze({
  gunner:    _role("gunner",    "Стрелок",           "Стрелок",     "fa-solid fa-crosshairs",    "bs", ["awareness", "dodge", "athletics", "stealth"],                         _mods(-2,  8,  0,  2,  4,  0, 4,  0,  0, 0)),
  bruiser:   _role("bruiser",   "Штурмовик ББ",      "Штурмовик",   "fa-solid fa-hammer",        "s",  ["parry", "athletics", "intimidate", "dodge"],                          _mods(10, -4,  8,  6,  2, -2, 0,  2,  0, 0)),
  heavy:     _role("heavy",     "Тяжёлое оружие",    "Тяж. оружие", "fa-solid fa-burst",         "t",  ["awareness", "athletics", "intimidate", "techUse"],                    _mods(-2,  8,  6,  6, -4,  0, 2,  2,  0, 0)),
  psyker:    _role("psyker",    "Псайкер",           "Псайкер",     "fa-solid fa-wand-sparkles", "wp", ["psyniscience", "scrutiny", "awareness", "logic", "dodge"],            _mods( 0,  0, -2,  0,  2,  6, 6, 12,  2, 2)),
  commander: _role("commander", "Командир / Офицер", "Командир",    "fa-solid fa-medal",         "wp", ["command", "scrutiny", "parry", "intimidate", "charm", "awareness"],   _mods( 6,  6,  2,  4,  2,  4, 4,  6, 10, 8)),
  assassin:  _role("assassin",  "Ассасин / Снайпер", "Ассасин",     "fa-solid fa-bullseye",      "ag", ["stealth", "awareness", "dodge", "acrobatics", "scrutiny"],            _mods( 4, 10,  0, -2, 10,  2, 8,  2, -2, 0))
});

// ── Общие запасные стволы/клинки и фракционный арсенал [faction][role] ───────
const SIDE = Object.freeze({
  lp:  _w("Лазпистолет",               "pistol", "laser",      30, 1, 2, 0, "1d10+2", "energy",  0, 30, "1", ["reliable"], "Надёжное."),
  bp:  _w("Болт-пистолет",             "pistol", "bolt",       30, 1, 2, 0, "1d10+5", "blast",   4,  8, "1", ["tearing"],  "Рвущее."),
  abp: _w("Болт-пистолет Астартес",    "pistol", "bolt",       30, 1, 2, 0, "1d10+9", "blast",   4, 14, "1", ["tearing", "legion"], "Рвущее, Легион."),
  cbp: _w("Болт-пистолет Легиона",     "pistol", "bolt",       30, 1, 2, 0, "1d10+9", "blast",   4, 14, "1", ["tearing", "legion"], "Рвущее, Легион."),
  cpl: _w("Плазма-пистолет Легиона",   "pistol", "plasma",     30, 1, 2, 0, "1d10+8", "energy",  6, 10, "3", ["maximal", "overheats"], "Максимальное, Перегрев."),
  sp:  _w("Сюрикеновый пистолет",      "pistol", "shuriken",   30, 1, 3, 5, "1d10+4", "rending", 2, 40, "2", ["razorSharp"], "Бритвенно острое."),
  dp:  _w("Осколочный пистолет",       "pistol", "splinter",   30, 1, 3, 0, "1d10+2", "rending", 3, 60, "2", ["toxic:2"], "Токсичное (2)."),
  fp:  _w("Фосфорный пистолет",        "pistol", "plasma",     30, 1, 0, 0, "1d10+4", "energy",  4,  8, "2", ["reliable"], "Надёжное."),
  kn:  _w("Боевой нож",                "melee",  "lowtech",     0, 1, 0, 0, "1d5+2",  "rending", 1,  0, "",  [], "Боевой клинок."),
  akn: _w("Боевой нож Астартес",       "melee",  "lowtech",     0, 1, 0, 0, "1d10+2", "rending", 2,  0, "",  ["legion"], "Легион."),
  wbn: _w("Клинок психокости",         "melee",  "wraithbone",  0, 1, 0, 0, "1d10+2", "rending", 3,  0, "",  ["razorSharp"], "Бритвенно острое.")
});

const FACTION_ARSENAL = Object.freeze({
  imperium_guard: {
    gunner:    [_w("Лазган М36", "basic", "laser", 100, 1, 3, 0, "1d10+3", "energy", 0, 60, "1", ["reliable"], "Надёжное."), SIDE.kn],
    bruiser:   [_w("Цепной меч Гвардии", "melee", "chain", 0, 1, 0, 0, "1d10+3", "rending", 2, 0, "", ["tearing"], "Рвущее."), SIDE.lp],
    heavy:     [_w("Тяжёлый болтер Мк IV", "heavy", "bolt", 150, 0, 0, 6, "1d10+8", "blast", 5, 60, "2", ["tearing"], "Подавляющий болтерный огонь."), SIDE.lp],
    psyker:    [_w("Психосиловой посох Санкционированного", "melee", "psychic", 0, 1, 0, 0, "1d10+2", "impact", 2, 0, "", ["force"], "Психосиловое."), SIDE.lp],
    commander: [_w("Силовой меч Офицера", "melee", "power", 0, 1, 0, 0, "1d10+5", "energy", 5, 0, "", ["powerField"], "Силовое поле."), SIDE.bp],
    assassin:  [_w("Длинноствольный лазган «Лонглаз»", "basic", "laser", 150, 1, 0, 0, "1d10+4", "energy", 1, 40, "1", ["accurate", "reliable", "felling:4"], "Меткое, Разящее (4)."), SIDE.kn]
  },
  inquisition: {
    gunner:    [_w("Болтер-карабин Ордосов", "basic", "bolt", 90, 1, 3, 0, "1d10+5", "blast", 4, 24, "1", ["tearing", "reliable"], "Рвущее, Надёжное."), SIDE.kn],
    bruiser:   [_w("Шоковая булава Арбитес", "melee", "shock", 0, 1, 0, 0, "1d10+3", "impact", 2, 0, "", ["shocking"], "Шокирующее."),
                _w("Боевой дробовик Арбитес", "basic", "solid", 30, 1, 3, 0, "1d10+4", "impact", 0, 12, "2", ["scatter", "reliable"], "Рассеивание.")],
    heavy:     [_w("Мельтаган Инквизиции", "basic", "melta", 20, 1, 0, 0, "2d10+10", "energy", 12, 5, "2", ["melta"], "Мельта."), SIDE.bp],
    psyker:    [_w("Психосиловой меч Инквизиции", "melee", "psychic", 0, 1, 0, 0, "1d10+4", "rending", 3, 0, "", ["force", "sanctified"], "Психосиловое, Освящённое."),
                _w("Игольный пистолет", "pistol", "needler", 30, 1, 0, 0, "1d10+2", "rending", 0, 6, "2", ["accurate", "toxic:2"], "Меткое, Токсичное (2).")],
    commander: [_w("Освящённый силовой клинок", "melee", "power", 0, 1, 0, 0, "1d10+6", "energy", 6, 0, "", ["powerField", "sanctified"], "Силовое поле, Освящённое."),
                _w("Инферно-пистолет", "pistol", "melta", 10, 1, 0, 0, "2d10+10", "energy", 12, 3, "1", ["melta"], "Мельта.")],
    assassin:  [_w("Игольная снайперская винтовка", "basic", "needler", 180, 1, 0, 0, "1d10+3", "rending", 2, 6, "2", ["accurate", "precise", "toxic:4"], "Меткое, Точное, Токсичное (4)."),
                _w("Силовой кинжал убийцы", "melee", "power", 0, 1, 0, 0, "1d10+3", "energy", 5, 0, "", ["powerField"], "Силовое поле.")]
  },
  astartes: {
    gunner:    [_w("Болтер Астартес «Годвин»", "basic", "bolt", 100, 1, 3, 0, "1d10+9", "blast", 4, 28, "1", ["tearing", "legion", "reliable"], "Рвущее, Легион."), SIDE.akn],
    bruiser:   [_w("Цепной меч Астартес", "melee", "chain", 0, 1, 0, 0, "1d10+6", "rending", 3, 0, "", ["tearing", "legion"], "Рвущее, Легион."), SIDE.abp],
    heavy:     [_w("Тяжёлый болтер Астартес", "heavy", "bolt", 150, 0, 0, 6, "1d10+12", "blast", 5, 60, "2", ["tearing", "legion"], "Рвущее, Легион."), SIDE.abp],
    psyker:    [_w("Психосиловая алебарда Библиария", "melee", "psychic", 0, 1, 0, 0, "1d10+7", "rending", 4, 0, "", ["force", "legion"], "Психосиловое, Легион."), SIDE.abp],
    commander: [_w("Реликтовый силовой меч", "melee", "power", 0, 1, 0, 0, "1d10+8", "energy", 6, 0, "", ["powerField", "legion"], "Силовое поле, Легион."), SIDE.cpl],
    assassin:  [_w("Снайперский болтер «Сталкер»", "basic", "bolt", 200, 1, 0, 0, "1d10+9", "blast", 4, 24, "1", ["accurate", "tearing", "legion"], "Меткое, Рвущее."), SIDE.akn]
  },
  cultists: {
    gunner:    [_w("Автоган культиста", "basic", "solid", 90, 1, 3, 10, "1d10+3", "impact", 0, 30, "2", [], "Массовый автоогонь."),
                _w("Ржавый тесак", "melee", "lowtech", 0, 1, 0, 0, "1d5+2", "rending", 0, 0, "", ["primitive"], "Примитивное.")],
    bruiser:   [_w("Зазубренный цепной топор", "melee", "chain", 0, 1, 0, 0, "1d10+4", "rending", 2, 0, "", ["tearing"], "Рвущее."),
                _w("Автопистолет", "pistol", "solid", 30, 1, 0, 6, "1d10+2", "impact", 0, 18, "1", [], "")],
    heavy:     [_w("Тяжёлый стаббер еретиков", "heavy", "solid", 100, 0, 0, 8, "1d10+4", "impact", 3, 75, "2", [], "Заградительный огонь."), SIDE.lp],
    psyker:    [_w("Ритуальный варп-жезл Колдуна", "melee", "psychic", 0, 1, 0, 0, "1d10+3", "impact", 2, 0, "", ["force", "tainted"], "Психосиловое, Порча."), SIDE.lp],
    commander: [_w("Осквернённый цепной меч", "melee", "chain", 0, 1, 0, 0, "1d10+5", "rending", 3, 0, "", ["tearing", "tainted"], "Рвущее, Порча."), SIDE.bp],
    assassin:  [_w("Охотничий карабин с токсином", "basic", "solid", 120, 1, 0, 0, "1d10+3", "impact", 1, 8, "1", ["accurate", "toxic:2"], "Меткое, Токсичное (2)."),
                _w("Ритуальный кинжал", "melee", "lowtech", 0, 1, 0, 0, "1d5+2", "rending", 1, 0, "", ["toxic:1"], "Токсичное (1).")]
  },
  chaos_marines: {
    gunner:    [_w("Болтер Легиона Хаоса", "basic", "bolt", 100, 1, 3, 0, "1d10+9", "blast", 4, 24, "1", ["tearing", "legion"], "Рвущее, Легион."), SIDE.akn],
    bruiser:   [_w("Цепной топор Легиона", "melee", "chain", 0, 1, 0, 0, "1d10+7", "rending", 4, 0, "", ["tearing", "legion"], "Рвущее, Легион."), SIDE.cbp],
    heavy:     [_w("Автопушка «Жнец» Хаоса", "heavy", "solid", 200, 1, 4, 0, "3d10+8", "impact", 6, 40, "2", ["reliable", "legion"], "Скорострельная автопушка."), SIDE.cbp],
    psyker:    [_w("Психосиловой посох Чернокнижника", "melee", "psychic", 0, 1, 0, 0, "1d10+7", "energy", 4, 0, "", ["force", "tainted", "legion"], "Психосиловое, Порча."), SIDE.cpl],
    commander: [_w("Демонический силовой меч", "melee", "power", 0, 1, 0, 0, "1d10+9", "energy", 7, 0, "", ["powerField", "tainted", "legion"], "Силовое поле, Порча."), SIDE.cpl],
    assassin:  [_w("Снайперский болтер Легиона", "basic", "bolt", 200, 1, 0, 0, "1d10+9", "blast", 5, 18, "1", ["accurate", "tearing", "legion"], "Меткое, Рвущее."),
                _w("Силовой коготь Легиона", "melee", "power", 0, 1, 0, 0, "1d10+6", "energy", 6, 0, "", ["powerField", "proven:4"], "Силовое поле, Проверенное (4).")]
  },
  aeldari: {
    gunner:    [_w("Сюрикеновая катапульта", "basic", "shuriken", 60, 1, 3, 10, "1d10+4", "rending", 2, 100, "2", ["razorSharp", "reliable"], "Бритвенно острое."), SIDE.wbn],
    bruiser:   [_w("Силовой меч Баньши / Аспекта", "melee", "power", 0, 1, 0, 0, "1d10+5", "energy", 6, 0, "", ["powerField", "razorSharp"], "Силовое поле, Бритвенно острое."), SIDE.sp],
    heavy:     [_w("Звёздная пушка Аэльдари", "heavy", "plasma", 150, 1, 2, 0, "2d10+8", "energy", 10, 20, "2", ["reliable"], "Плазма Аэльдари."), SIDE.sp],
    psyker:    [_w("Поющее копьё Провидца", "melee", "psychic", 0, 1, 0, 0, "1d10+5", "energy", 5, 0, "", ["force", "razorSharp"], "Психосиловое."), SIDE.sp],
    commander: [_w("Клинок Экзарха", "melee", "power", 0, 1, 0, 0, "1d10+7", "energy", 7, 0, "", ["powerField", "razorSharp"], "Силовое поле."),
                _w("Фузионный пистолет", "pistol", "fusion", 20, 1, 0, 0, "2d10+8", "energy", 12, 6, "2", ["melta"], "Мельта.")],
    assassin:  [_w("Длинная винтовка Следопыта", "basic", "laser", 300, 1, 0, 0, "1d10+5", "energy", 4, 24, "1", ["accurate", "precise", "felling:4"], "Меткое, Точное."), SIDE.wbn]
  },
  drukhari: {
    gunner:    [_w("Осколочная винтовка Кабалита", "basic", "splinter", 100, 1, 3, 5, "1d10+3", "rending", 3, 200, "2", ["toxic:2"], "Отравленные иглы."), SIDE.wbn],
    bruiser:   [_w("Клаива Инкуба / Клинок Гекатрии", "melee", "power", 0, 1, 0, 0, "1d10+6", "energy", 6, 0, "", ["powerField", "razorSharp"], "Силовое поле."), SIDE.dp],
    heavy:     [_w("Тёмное копьё Кабала", "heavy", "darklight", 200, 1, 0, 0, "2d10+10", "energy", 12, 10, "2", ["lance"], "Тёмносветовое копьё."), SIDE.dp],
    psyker:    [_w("Пси-клинок Тёмной Паутины", "melee", "psychic", 0, 1, 0, 0, "1d10+4", "rending", 4, 0, "", ["force", "toxic:2"], "Психосиловое, Токсичное (2)."), SIDE.dp],
    commander: [_w("Агонайзер Архонта", "melee", "shock", 0, 1, 0, 0, "1d10+5", "energy", 6, 0, "", ["flexible", "shocking", "toxic:3"], "Гибкое, Шокирующее."),
                _w("Бластер Тёмного Света", "pistol", "darklight", 40, 1, 0, 0, "2d10+6", "energy", 10, 6, "2", ["lance"], "Копьё Тёмного Света.")],
    assassin:  [_w("Длинная осколочная винтовка", "basic", "splinter", 240, 1, 0, 0, "1d10+4", "rending", 4, 24, "2", ["accurate", "precise", "toxic:4"], "Меткое, Точное."),
                _w("Отравленный стилет Комморры", "melee", "lowtech", 0, 1, 0, 0, "1d10+2", "rending", 3, 0, "", ["toxic:3"], "Токсичное (3).")]
  },
  mechanicum: {
    gunner:    [_w("Гальваническая винтовка Скитария", "basic", "solid", 120, 1, 2, 0, "1d10+5", "impact", 4, 18, "2", ["reliable", "accurate"], "Надёжное, Меткое."),
                _w("Дуговой резак", "melee", "shock", 0, 1, 0, 0, "1d10+2", "energy", 2, 0, "", ["shocking"], "Шокирующее.")],
    bruiser:   [_w("Дуговая булава Скитария", "melee", "shock", 0, 1, 0, 0, "1d10+5", "impact", 4, 0, "", ["shocking", "concussive:1"], "Шокирующее, Оглушающее (1)."), SIDE.fp],
    heavy:     [_w("Плазменный каливер Скитариев", "heavy", "plasma", 90, 1, 3, 0, "1d10+9", "energy", 8, 24, "3", ["maximal", "overheats"], "Максимальное, Перегрев."), SIDE.fp],
    psyker:    [_w("Резонансный техно-посох", "melee", "psychic", 0, 1, 0, 0, "1d10+4", "energy", 4, 0, "", ["force", "shocking"], "Психосиловое, Шокирующее."), SIDE.fp],
    commander: [_w("Топор Омниссии", "melee", "power", 0, 1, 0, 0, "1d10+7", "energy", 6, 0, "", ["powerField"], "Силовое поле."),
                _w("Волкитный серпента", "pistol", "laser", 30, 1, 2, 0, "1d10+6", "energy", 4, 10, "2", ["reliable"], "Лучевое археотех-оружие.")],
    assassin:  [_w("Трансурановая аркебуза", "heavy", "solid", 300, 1, 0, 0, "2d10+8", "impact", 8, 6, "2", ["accurate", "felling:4", "reliable"], "Меткое, Разящее (4)."),
                _w("Транссонический клинок", "melee", "power", 0, 1, 0, 0, "1d10+4", "rending", 5, 0, "", ["razorSharp"], "Бритвенно острое.")]
  }
});

// Фракционная броня по тирам [trooper, veteran, elite, boss]
const FACTION_ARMOR = Object.freeze({
  imperium_guard: [_a("Флак-броня Гвардии", "flak", 3, 4, 3, 3, 100, ["flak"], 8), _a("Усиленный флак Сержанта", "flak", 4, 5, 4, 4, 100, ["flak"], 10), _a("Панцирь Темпестус", "carapace", 6, 7, 6, 6, 60, ["hard", "sealed"], 14), _a("Мастерский панцирь Офицера", "carapace", 7, 8, 7, 7, 65, ["hard", "sealed"], 15)],
  inquisition:    [_a("Панцирь Арбитес", "carapace", 5, 6, 5, 5, 60, ["hard"], 13), _a("Панцирь Ордосов", "carapace", 6, 7, 6, 6, 65, ["hard", "sealed"], 14), _a("Силовая броня Инквизиции", "power", 8, 9, 8, 8, 70, ["hard", "sealed"], 24), _a("Реликтовый доспех Инквизитора", "power", 9, 10, 9, 9, 75, ["hard", "sealed", "void"], 26)],
  astartes:       [_a("Силовая броня Mk VII", "power", 8, 10, 8, 8, 100, ["hard", "sealed", "void"], 40), _a("Силовая броня Ветерана", "power", 8, 10, 8, 8, 100, ["hard", "sealed", "void"], 40), _a("Мастерская силовая броня", "power", 9, 11, 9, 9, 100, ["hard", "sealed", "void"], 42), _a("Реликтовый доспех Капитана", "power", 10, 12, 10, 10, 100, ["hard", "sealed", "void"], 46)],
  cultists:       [_a("Стёганая броня культиста", "simple", 2, 3, 2, 2, 100, ["primitive"], 5), _a("Трофейный флак отступника", "flak", 4, 4, 4, 4, 100, ["flak"], 9), _a("Шипованный панцирь Поборника", "carapace", 5, 6, 5, 5, 60, ["hard"], 14), _a("Осквернённый панцирь Ересиарха", "carapace", 7, 8, 7, 7, 65, ["hard", "sealed"], 16)],
  chaos_marines:  [_a("Силовая броня Легиона", "power", 8, 10, 8, 8, 100, ["hard", "sealed", "void"], 42), _a("Доспех Ветерана Долгой Войны", "power", 8, 10, 8, 8, 100, ["hard", "sealed", "void"], 42), _a("Осквернённый доспех Чемпиона", "power", 9, 11, 9, 9, 100, ["hard", "sealed", "void"], 44), _a("Варп-кованый доспех Лорда Хаоса", "power", 10, 12, 10, 10, 100, ["hard", "sealed", "void"], 48)],
  aeldari:        [_a("Ячеистая броня Стража", "mesh", 4, 4, 4, 4, 100, [], 4), _a("Броня Воинского Аспекта", "aspect", 6, 6, 6, 6, 100, ["aspect"], 6), _a("Усиленная броня Экзарха", "aspect", 7, 7, 7, 7, 100, ["aspect", "sealed"], 7), _a("Рунный доспех Автарха", "aspect", 8, 9, 8, 8, 100, ["aspect", "runesOfProtection", "sealed"], 8)],
  drukhari:       [_a("Доспех Кабалита", "drukhari", 4, 5, 4, 4, 100, [], 5), _a("Усиленный доспех Сибарита", "drukhari", 5, 6, 5, 5, 100, [], 6), _a("Доспех Инкуба", "drukhari", 6, 7, 6, 6, 100, ["hard"], 8), _a("Призрачный доспех Архонта", "drukhari", 7, 8, 7, 7, 100, ["hard", "stealthed"], 8)],
  mechanicum:     [_a("Боевые пластины Скитария", "carapace", 5, 6, 5, 5, 65, ["sealed"], 12), _a("Пластины Альфы Скитариев", "carapace", 6, 7, 6, 6, 65, ["hard", "sealed"], 14), _a("Серводоспех Магоса", "power", 8, 9, 8, 8, 70, ["hard", "sealed", "void"], 24), _a("Доспех Архимагоса", "power", 9, 10, 9, 9, 75, ["hard", "sealed", "void"], 28)]
});

// Каталог талантов и распределение по ролям (набираются 1 / 3 / 5 / 7 по тиру)
const TAL = Object.freeze({
  rapidReload: ["Быстрая перезарядка (Rapid Reload)", 1, "Сокращает время перезарядки вдвое."],
  marksman:    ["Меткий выстрел (Marksman)", 2, "Нет штрафов за дальнюю и экстремальную дистанцию."],
  nerves:      ["Стальные нервы (Nerves of Steel)", 1, "Переброс проваленных тестов Подавления."],
  deadeye:     ["Хладнокровный прицел (Deadeye Shot)", 2, "Штраф Избирательной атаки снижен до −10."],
  mightyShot:  ["Убойный выстрел (Mighty Shot)", 3, "+½ BS.b к урону стрелкового оружия."],
  stepAside:   ["Уход в сторону (Step Aside)", 3, "Дополнительная Реакция на уклонение/парирование."],
  ironJaw:     ["Железная челюсть (Iron Jaw)", 2, "Тест Стойкости для снятия Оглушения."],
  furious:     ["Быстрый натиск (Furious Assault)", 2, "Дополнительная рукопашная атака за Реакцию."],
  swift:       ["Молниеносная атака (Swift Attack)", 2, "Серия ударов по степеням успеха."],
  crushing:    ["Сокрушительный удар (Crushing Blow)", 3, "+½ WS.b к урону рукопашных атак."],
  hardy:       ["Крепкий орешек (Hardy)", 1, "Снижает последствия тяжёлых ранений."],
  counter:     ["Контратака (Counter Attack)", 2, "Бесплатный ответный удар после Парирования."],
  lightning:   ["Молниеносные удары (Lightning Attack)", 3, "Шквал дополнительных попаданий в ближнем бою."],
  fearless:    ["Бесстрашие (Fearless)", 3, "Иммунитет к Страху и Подавлению."],
  bulging:     ["Могучие бицепсы (Bulging Biceps)", 2, "Стрельба из тяжёлого оружия без установки на сошки."],
  hipShoot:    ["Стрельба от бедра (Hip Shooting)", 2, "Стрельба после полного движения."],
  trueGrit:    ["Непоколебимый (True Grit)", 3, "Снижает критический урон на T.b."],
  psyFocus:    ["Психическая концентрация (Psy Focus)", 1, "+10 к тестам Концентрации психосил."],
  bastion:     ["Оплот железной воли (Bastion of Iron Will)", 2, "+5×PR к сопротивлению вражеским психосилам."],
  conduit:     ["Варп-проводник (Warp Conduit)", 2, "Усиление психосил при броске на мощь."],
  reflexes:    ["Молниеносные рефлексы (Lightning Reflexes)", 1, "Два броска Инициативы, берётся лучший."],
  favoured:    ["Любимец Варпа (Favoured by the Warp)", 3, "Переброс таблицы Феноменов Варпа."],
  mentalFort:  ["Ментальная стойкость (Mental Fortitude)", 2, "Игнорирует штраф Усталости до W.b."],
  jaded:       ["Закалённый разум (Jaded)", 1, "Иммунитет к обычному ужасу и крови."],
  ironDisc:    ["Железная дисциплина (Iron Discipline)", 1, "Союзники рядом перебрасывают Страх и Подавление."],
  authority:   ["Властный голос (Air of Authority)", 1, "Командование охватывает больше бойцов."],
  combatMst:   ["Тактический гений (Combat Master)", 3, "Противники не получают бонус за численность."],
  quickDraw:   ["Быстрое выхватывание (Quick Draw)", 1, "Смена оружия свободным действием."],
  assassinStk: ["Удар ассасина (Assassin Strike)", 2, "Акробатический отход после рукопашной атаки."],
  catfall:     ["Кошачья грация (Catfall)", 1, "Смягчает падение и усиливает акробатику."],
  blademaster: ["Мастер клинка (Blademaster)", 3, "Переброс 1 промаха ближнего боя в раунд."]
});

const ROLE_TALENT_KEYS = Object.freeze({
  gunner:    ["rapidReload", "marksman", "nerves", "deadeye", "mightyShot", "stepAside", "ironJaw"],
  bruiser:   ["furious", "swift", "crushing", "hardy", "counter", "lightning", "fearless"],
  heavy:     ["bulging", "nerves", "rapidReload", "hardy", "hipShoot", "mightyShot", "trueGrit"],
  psyker:    ["psyFocus", "bastion", "conduit", "reflexes", "favoured", "mentalFort", "jaded"],
  commander: ["ironDisc", "authority", "combatMst", "quickDraw", "counter", "stepAside", "fearless"],
  assassin:  ["assassinStk", "marksman", "reflexes", "deadeye", "catfall", "stepAside", "blademaster"]
});

// Канонические психосилы для роли psyker (2 / 2 / 3 / 4 в зависимости от тира)
const PSYKER_POWERS = Object.freeze([
  _psy("Психический разряд (Smite)", "telekinesis", "attack", 1, 0, "half", "30 м", false, "1d10+4", "energy", 3, ["shocking"], "Молния варп-энергии бьёт цель (1d10+PR, Шокирующее)."),
  _psy("Кинетический щит (Force Dome)", "telekinesis", "buff", 1, 0, "half", "На себя", true, "", "energy", 0, [], "Повышает защиту псайкера (+PR AP)."),
  _psy("Волна ужаса (Terrify)", "telepathy", "debuff", 2, -10, "half", "25 м", false, "", "impact", 0, [], "Цель проходит тест Воли −10×PR или получает эффект Страха."),
  _psy("Инфернальный шторм (Molten Beam)", "pyromancy", "attack", 3, -10, "full", "40 м", false, "2d10+6", "energy", 8, ["melta", "flame"], "Испепеляющий луч огня Варпа, прожигающий броню.")
]);

const _parseWeaponProps = (specs = []) => specs.map(s => {
  const [key, r] = String(s).split(":");
  return { key: key.trim(), rating: r !== undefined ? (Number(r) || 0) : 0 };
});

function _scaleDamageFormula(baseFormula, bonus) {
  if (!bonus) return baseFormula;
  const m = String(baseFormula || "1d10+3").match(/^(\d+d\d+)(?:\s*([+-])\s*(\d+))?$/i);
  if (!m) return baseFormula;
  const nextMod = (m[3] ? (m[2] === "-" ? -Number(m[3]) : Number(m[3])) : 0) + bonus;
  return nextMod === 0 ? m[1] : `${m[1]}${nextMod > 0 ? "+" : ""}${nextMod}`;
}

function _buildWeaponItem(spec, { dmgBonus = 0, quality = "common", factionKey = "" } = {}) {
  const isMelee = spec.weaponClass === "melee";
  return {
    name: spec.name, type: "weapon", img: isMelee ? "icons/svg/sword.svg" : "icons/svg/target.svg",
    system: {
      weaponClass: spec.weaponClass, weaponType: spec.weaponType, range: Number(spec.range) || 0,
      reload: String(spec.reload || ""), magazineCur: Number(spec.mag) || 0, magazineMax: Number(spec.mag) || 0,
      rof_single: Number(spec.rofSingle) || 0, rof_semi: Number(spec.rofSemi) || 0, rof_full: Number(spec.rofFull) || 0,
      damage: _scaleDamageFormula(spec.damage, dmgBonus), damageType: spec.damageType,
      penetration: Math.max(0, Number(spec.penetration) || 0), quality, equipped: true,
      weight: isMelee ? 2 : (spec.weaponClass === "heavy" ? 12 : (spec.weaponClass === "pistol" ? 1.5 : 4)),
      drukhari: factionKey === "drukhari", eldar: factionKey === "aeldari",
      weaponProps: _parseWeaponProps(spec.props), special: spec.special
    }
  };
}

function _buildArmorItem(spec, { quality = "common", factionKey = "" } = {}) {
  return {
    name: spec.name, type: "armor", img: "icons/svg/shield.svg",
    system: {
      armorType: spec.armorType, equipped: true, stacks: false, maxAgility: Number(spec.maxAgility) || 100,
      head: Number(spec.head) || 0, body: Number(spec.body) || 0,
      rightArm: Number(spec.arms) || 0, leftArm: Number(spec.arms) || 0,
      rightLeg: Number(spec.legs) || 0, leftLeg: Number(spec.legs) || 0,
      quality, weight: Number(spec.weight) || 8, properties: [...spec.props], strengthBonus: 0,
      drukhari: factionKey === "drukhari", eldar: factionKey === "aeldari",
      special: `Сформировано Кузницей угроз (${spec.armorType}).`
    }
  };
}

function _buildForceFieldItem(rating, factionDef, tierDef) {
  const isWarp = factionDef.shieldNature === "warp";
  const name = isWarp
    ? (tierDef.key === "boss" ? "Варп-барьер Повелителя" : "Теневое поле Варпа")
    : (tierDef.key === "boss" ? "Железный Нимб / Розарий" : "Рефракторное поле");
  return {
    name, type: "forcefield", img: "icons/svg/aura.svg",
    system: {
      shieldNature: isWarp ? "warp" : "technological", shieldType: "dome",
      ratingMin: 1, ratingMax: rating, overloadThreshold: tierDef.key === "boss" ? 5 : 10,
      currentRating: rating, isSpecialRating: false, equipped: true, status: "active",
      quality: tierDef.quality, availability: 2, weight: 0.5,
      drukhari: factionDef.key === "drukhari", eldar: factionDef.key === "aeldari"
    }
  };
}

function _buildTraitItem(spec) {
  const fx = spec.effects || {};
  return {
    name: spec.name, type: "trait", img: "icons/svg/upgrade.svg",
    system: {
      hasRating: Boolean(spec.rating > 0), rating: Number(spec.rating) || 0, benefit: spec.benefit,
      effects: {
        charBonusStat: String(fx.charBonusStat || ""), charBonusValue: Number(fx.charBonusValue) || 0,
        charBonuses: [], charValueBonuses: [], armourAll: Number(fx.armourAll) || 0,
        naturalArmour: Number(fx.naturalArmour) || 0, machine: Number(fx.machine) || 0,
        apAll: 0, apHead: 0, apBody: 0, apArms: 0, apLegs: 0,
        fearRating: Number(fx.fearRating) || 0, sizeMod: Number(fx.sizeMod) || 0, initMod: Number(fx.initMod) || 0,
        speedMod: 0, woundsBonus: 0, flyer: 0, flyerAgMult: 0, reactionsMod: 0,
        stationary: false, stacksNaturalArmourWithMachine: false
      }
    }
  };
}

const _buildTalentItem = ([name, tier, benefit]) => ({
  name, type: "talent", img: "icons/svg/combat.svg",
  system: { tier: Number(tier) || 1, benefit, specialization: "", purchased: true, granted: true, cost: 0 }
});

const _buildPsychicPowerItem = (spec) => ({
  name: spec.name, type: "psychicPower", img: "icons/svg/lightning.svg",
  system: {
    discipline: spec.discipline, powerType: spec.powerType, prRequired: Number(spec.prRequired) || 1,
    testChar: "wp", testMod: Number(spec.testMod) || 0, action: spec.action, range: spec.range,
    sustainable: Boolean(spec.sustainable), sustainCost: 1, sustainAction: "free",
    damage: spec.damage, damageType: spec.damageType, penetration: Number(spec.penetration) || 0,
    weaponProps: _parseWeaponProps(spec.props), effect: spec.effect
  }
});

function _buildFactionTraits(factionDef, roleDef, tierDef) {
  const traits = [];
  if (factionDef.race === "astartes") {
    traits.push(_tr("Сверхъестественная Сила (4)", 4, "+4 к Бонусу Силы (Астартес).", { charBonusStat: "s", charBonusValue: 4 }));
    traits.push(_tr("Сверхъестественная Стойкость (4)", 4, "+4 к Бонусу Стойкости (Астартес).", { charBonusStat: "t", charBonusValue: 4 }));
    traits.push(_tr("Размер (1)", 1, "Размер +1 к скорости (Астартес).", { sizeMod: 1 }));
  } else if (factionDef.race === "azuriane" || factionDef.race === "drukhari") {
    traits.push(_tr("Сверхъестественная Ловкость (2)", 2, "+2 к Бонусу Ловкости.", { charBonusStat: "ag", charBonusValue: 2 }));
    traits.push(_tr("Сверхъестественное Восприятие (2)", 2, "+2 к Бонусу Восприятия.", { charBonusStat: "per", charBonusValue: 2 }));
    if (factionDef.race === "drukhari") traits.push(_tr("Тёмное Зрение", 0, "Видит в полной темноте без штрафов."));
  } else if (factionDef.key === "mechanicum") {
    const mach = tierDef.key === "boss" ? 4 : (tierDef.key === "elite" ? 3 : 2);
    traits.push(_tr(`Машина (${mach})`, mach, `Кибернетическое тело: +${mach} к броне, иммунитет к холоду/ядам и вакууму.`, { machine: mach }));
  }
  if (tierDef.unnaturalBonus > 0) {
    const stat = roleDef.unnaturalStat || "t";
    const abbr = CHARACTERISTICS[stat]?.abbr || stat.toUpperCase();
    if (!traits.some(tr => tr.effects?.charBonusStat === stat)) {
      traits.push(_tr(`Сверхъестественная х-ка ${abbr} (${tierDef.unnaturalBonus})`, tierDef.unnaturalBonus,
        `+${tierDef.unnaturalBonus} к бонусу ${abbr} (${tierDef.shortLabel}).`, { charBonusStat: stat, charBonusValue: tierDef.unnaturalBonus }));
    } else if (tierDef.key === "boss") {
      const alt = stat === "t" ? "ws" : "t";
      const altAbbr = CHARACTERISTICS[alt]?.abbr || alt.toUpperCase();
      if (!traits.some(tr => tr.effects?.charBonusStat === alt)) {
        traits.push(_tr(`Сверхъестественная х-ка ${altAbbr} (2)`, 2, `+2 к бонусу ${altAbbr} (Лорд).`, { charBonusStat: alt, charBonusValue: 2 }));
      }
    }
  }
  if (tierDef.fear > 0) {
    traits.push(_tr(`Страх (${tierDef.fear})`, tierDef.fear, `Ужасающее присутствие: рейтинг Страха ${tierDef.fear}.`, { fearRating: tierDef.fear }));
  }
  return traits;
}

/** Генерирует полный 100% Foundry v14 TypeDataModel-валидный чертёж NPC (Node-тестируемый). */
export function buildForgedNpcBlueprint({
  tier = "trooper", faction = "imperium_guard", role = "gunner", customName = "", count = 1, rng = Math.random
} = {}) {
  const tierDef = NPC_THREAT_TIERS[tier] || NPC_THREAT_TIERS.trooper;
  const factionDef = NPC_FACTIONS[faction] || NPC_FACTIONS.imperium_guard;
  const roleDef = NPC_ROLES[role] || NPC_ROLES.gunner;
  const rand = typeof rng === "function" ? rng : Math.random;
  const safeCount = clamp(Math.trunc(Number(count) || 1), 1, 6);
  const name = String(customName || "").trim().slice(0, 80) || `${factionDef.titlePrefix} — ${roleDef.shortLabel} (${tierDef.shortLabel})`;

  const traitSpecs = _buildFactionTraits(factionDef, roleDef, tierDef);
  const unByChar = {};
  for (const tr of traitSpecs) {
    const st = tr.effects?.charBonusStat;
    if (st) unByChar[st] = (unByChar[st] || 0) + (Number(tr.effects.charBonusValue) || 0);
  }

  const characteristics = {};
  for (const k of CHARACTER_CHAR_KEYS) {
    const jitter = Math.round(((clamp(Number(rand()) || 0, 0, 1) * 2) - 1) * 2);
    const base = clamp(Math.trunc(tierDef.baseStat + (factionDef.statMods[k] || 0) + (roleDef.statMods[k] || 0) + jitter), 15, 95);
    characteristics[k] = {
      base, advance: 0, supernatural: 0, improvement: "none", grantedImp: "none",
      total: base, bonus: Math.floor(base / 10) + (unByChar[k] || 0), cost: 0
    };
  }

  const primarySkillSet = new Set(roleDef.skills);
  const rankIdx = clamp(tierDef.skillStep, 1, 4);
  const primaryRank = SKILL_RANK_ORDER[rankIdx] || "knows";
  const secondaryRank = SKILL_RANK_ORDER[Math.max(1, rankIdx - 1)] || "knows";
  const skills = {};
  let trainedSkillsCount = 0;
  for (const skKey of CHARACTER_SKILL_KEYS) {
    const rank = primarySkillSet.has(skKey) ? primaryRank : ((skKey === "awareness" || skKey === "dodge") ? secondaryRank : "untrained");
    const charKey = SKILLS_DEF[skKey]?.char || "per";
    skills[skKey] = { rank, grantedRank: "untrained", cost: 0, total: characteristics[charKey].total + (SKILL_RANKS[rank]?.bonus ?? -20) };
    if (rank !== "untrained") trainedSkillsCount++;
  }

  const items = [];
  const weaponSpecs = FACTION_ARSENAL[factionDef.key]?.[roleDef.key] || FACTION_ARSENAL.imperium_guard.gunner;
  for (const ws of weaponSpecs) items.push(_buildWeaponItem(ws, { dmgBonus: tierDef.dmgBonus, quality: tierDef.quality, factionKey: factionDef.key }));

  const armorPool = FACTION_ARMOR[factionDef.key] || FACTION_ARMOR.imperium_guard;
  const armorItem = _buildArmorItem(armorPool[clamp(tierDef.armorTier, 0, armorPool.length - 1)], { quality: tierDef.quality, factionKey: factionDef.key });
  items.push(armorItem);

  const forceFieldItem = tierDef.forceField > 0 ? _buildForceFieldItem(tierDef.forceField, factionDef, tierDef) : null;
  if (forceFieldItem) items.push(forceFieldItem);

  const talentKeyPool = ROLE_TALENT_KEYS[roleDef.key] || ROLE_TALENT_KEYS.gunner;
  const talentSpecs = talentKeyPool.slice(0, clamp(tierDef.talentCount, 1, talentKeyPool.length)).map(k => TAL[k]);
  for (const ts of talentSpecs) items.push(_buildTalentItem(ts));
  for (const tr of traitSpecs) items.push(_buildTraitItem(tr));

  const isPsyker = roleDef.key === "psyker";
  const psyRating = isPsyker ? tierDef.psyRating : 0;
  const psyPowers = [];
  if (isPsyker) {
    const powerCount = tierDef.key === "boss" ? 4 : (tierDef.key === "elite" ? 3 : 2);
    for (const ps of PSYKER_POWERS.slice(0, powerCount)) {
      const pItem = _buildPsychicPowerItem(ps);
      items.push(pItem);
      psyPowers.push(pItem);
    }
  }

  const woundsMax = Math.max(4, tierDef.wounds + factionDef.woundsMod + Math.round(((clamp(Number(rand()) || 0, 0, 1) * 2) - 1)));
  const agB = Math.max(1, characteristics.ag.bonus);
  const spd = Math.max(1, agB + factionDef.size);
  const armorZones = {
    head: armorItem.system.head, body: armorItem.system.body,
    leftArm: armorItem.system.leftArm, rightArm: armorItem.system.rightArm,
    leftLeg: armorItem.system.leftLeg, rightLeg: armorItem.system.rightLeg
  };
  const bestAP = Math.max(...HIT_ZONES.map(z => armorZones[z]));
  const cogMax = factionDef.isTechpriest ? Math.max(2, characteristics.int.bonus) : 0;
  const tokDim = factionDef.size >= 1 ? 1.5 : 1;

  const actorData = {
    name, type: "character", img: factionDef.img, items,
    system: {
      race: factionDef.race, alignment: factionDef.alignment, patronGod: factionDef.patronGod,
      archetype: `${roleDef.label} (${tierDef.shortLabel})`, isPsyker, isTechpriest: factionDef.isTechpriest,
      minorNpc: tierDef.minorNpc, size: factionDef.size,
      wounds: { value: woundsMax, max: woundsMax, critical: 0, firstAidUsed: false },
      fatigue: { value: 0, max: Math.max(2, characteristics.t.bonus + characteristics.wp.bonus) },
      fate: { value: tierDef.fate, max: tierDef.fate, burned: 0, base: tierDef.fate },
      characteristics, skills, armor: armorZones,
      movement: { halfMove: spd, move: spd * 2, charge: spd * 3, run: spd * 6 },
      initiative: agB,
      psyker: { class: isPsyker ? factionDef.psyClass : "bound", rating: psyRating, sustain: 0, currentRating: psyRating, focuses: [] },
      cognition: { value: cogMax, max: cogMax, bonusMax: 0, regen: Math.ceil(cogMax / 2) },
      notes: `Кузница угроз: ${factionDef.label} · ${roleDef.label} · ${tierDef.label}.`
    },
    prototypeToken: { name, actorLink: false, disposition: factionDef.disposition, displayName: 30, width: tokDim, height: tokDim, texture: { src: factionDef.img } },
    flags: { [NS]: { setupDone: true, npcForge: { tier: tierDef.key, faction: factionDef.key, role: roleDef.key, count: safeCount } } }
  };

  const summary = {
    name, tierKey: tierDef.key, tierLabel: tierDef.label, tierBadge: tierDef.badge,
    factionKey: factionDef.key, factionLabel: factionDef.label, roleKey: roleDef.key, roleLabel: roleDef.label,
    count: safeCount, wounds: woundsMax, fate: tierDef.fate, bestAP, bodyAP: armorZones.body,
    armorName: armorItem.name, armorType: armorItem.system.armorType,
    forceFieldName: forceFieldItem?.name || "", forceFieldRating: forceFieldItem ? forceFieldItem.system.ratingMax : 0,
    isPsyker, psyRating, trainedSkillsCount,
    stats: CHARACTER_CHAR_KEYS.map(k => ({
      key: k, abbr: CHARACTERISTICS[k]?.abbr || k.toUpperCase(),
      total: characteristics[k].total, bonus: characteristics[k].bonus, unnatural: unByChar[k] || 0
    })),
    weapons: items.filter(i => i.type === "weapon").map(w => ({
      name: w.name, damage: w.system.damage, damageType: DAMAGE_TYPES[w.system.damageType] || w.system.damageType,
      penetration: w.system.penetration, weaponClass: WEAPON_CLASSES[w.system.weaponClass] || w.system.weaponClass, range: w.system.range
    })),
    talents: talentSpecs.map(t => t[0]), traits: traitSpecs.map(tr => tr.name), psyPowers: psyPowers.map(p => p.name)
  };
  return { actorData, items, summary };
}

/** Чистый расчёт координат сетки высадки `count` токенов вокруг центра экрана/сцены. */
export function planNpcSpawnGrid(count = 1, center = { x: 1000, y: 1000 }, gridSize = 100) {
  const n = clamp(Math.trunc(Number(count) || 1), 1, 6);
  const step = Math.max(50, Math.round(Number(gridSize) || 100));
  const cols = n <= 1 ? 1 : (n <= 4 ? 2 : 3);
  const rows = Math.ceil(n / cols);
  const cx = Number.isFinite(Number(center?.x)) ? Number(center.x) : 1000;
  const cy = Number.isFinite(Number(center?.y)) ? Number(center.y) : 1000;
  return Array.from({ length: n }, (_, i) => ({
    index: i,
    x: Math.round(cx + ((i % cols) - (cols - 1) / 2) * step),
    y: Math.round(cy + (Math.floor(i / cols) - (rows - 1) / 2) * step)
  }));
}

function _resolveViewportCenter() {
  const stage = globalThis.canvas?.stage;
  const dims = globalThis.canvas?.dimensions || globalThis.canvas?.scene?.dimensions || {};
  const rect = dims.sceneRect;
  const px = Number(stage?.pivot?.x), py = Number(stage?.pivot?.y);
  if (Number.isFinite(px) && Number.isFinite(py) && px > 0 && py > 0) {
    if (!rect || (px >= rect.x && px <= rect.x + rect.width && py >= rect.y && py <= rect.y + rect.height)) return { x: px, y: py };
  }
  if (rect && Number.isFinite(rect.x) && Number.isFinite(rect.y)) {
    return { x: rect.x + Number(rect.width || 0) / 2, y: rect.y + Number(rect.height || 0) / 2 };
  }
  return { x: Number(dims.width || 2000) / 2, y: Number(dims.height || 2000) / 2 };
}

function _isGmAllowed() {
  if (globalThis.game?.user && !globalThis.game.user.isGM) {
    globalThis.ui?.notifications?.warn?.("Кузница угроз NPC доступна только Мастеру (ГМу).");
    return false;
  }
  return true;
}

/** Создаёт NPC-актора (только ГМ) и при `spawnOnScene: true` высаживает `count` unlinked-токенов сеткой. */
export async function spawnForgedNpc({
  tier = "trooper", faction = "imperium_guard", role = "gunner", customName = "", count = 1, spawnOnScene = false
} = {}) {
  if (!_isGmAllowed()) return { ok: false, reason: "gm-only", actor: null, tokens: [], blueprint: null };
  const safeCount = clamp(Math.trunc(Number(count) || 1), 1, 6);
  const blueprint = buildForgedNpcBlueprint({ tier, faction, role, customName, count: safeCount });
  if (typeof globalThis.Actor?.create !== "function") return { ok: false, reason: "no-foundry-actor", actor: null, tokens: [], blueprint };

  const actor = await globalThis.Actor.create(blueprint.actorData);
  if (!actor) return { ok: false, reason: "create-failed", actor: null, tokens: [], blueprint };
  const tokens = [];
  if (spawnOnScene && globalThis.canvas?.ready && globalThis.canvas?.scene) {
    const gridSize = Number(globalThis.canvas?.grid?.size || globalThis.canvas?.scene?.grid?.size) || 100;
    const coords = planNpcSpawnGrid(safeCount, _resolveViewportCenter(), gridSize);
    const tokenDocs = [];
    for (let i = 0; i < coords.length; i++) {
      const tokName = safeCount > 1 ? `${actor.name} #${i + 1}` : actor.name;
      const pos = coords[i];
      const td = typeof actor.getTokenDocument === "function"
        ? (await actor.getTokenDocument({ name: tokName, x: pos.x, y: pos.y, actorLink: false, hidden: false })).toObject()
        : {
            name: tokName, actorId: actor.id, x: pos.x, y: pos.y,
            width: blueprint.actorData.prototypeToken.width, height: blueprint.actorData.prototypeToken.height,
            texture: { src: blueprint.actorData.img }, disposition: blueprint.actorData.prototypeToken.disposition,
            actorLink: false, hidden: false
          };
      tokenDocs.push(td);
    }
    const created = await globalThis.canvas.scene.createEmbeddedDocuments("Token", tokenDocs);
    if (Array.isArray(created)) tokens.push(...created);
  }

  globalThis.ui?.notifications?.info?.(`Кузница угроз: создан «${actor.name}»${tokens.length ? ` и высажено токенов: ${tokens.length}` : ""}.`);
  return { ok: true, actor, tokens, blueprint };
}

export const createForgedNpcActors = spawnForgedNpc;

/** Reliquary ApplicationV2 — 15-секундная Кузница угроз NPC. */
export class NpcForgeApp extends BaseForgeApp {
  static DEFAULT_OPTIONS = {
    id: "wh-npc-forge",
    classes: ["warhammer-dbc", "wh-cog", "wh-holo", "wh-npc-forge"],
    window: { title: "Кузница угроз NPC (15 сек)", icon: "fa-solid fa-anvil", resizable: true },
    position: { width: 920, height: 700 }
  };
  static PARTS = { main: { template: "systems/warhammer-dbc/templates/apps/npc-forge.hbs", scrollable: [".nf-scroll"] } };

  constructor(options = {}) {
    super(options);
    this._tier = NPC_THREAT_TIERS[options.tier] ? options.tier : "trooper";
    this._faction = NPC_FACTIONS[options.faction] ? options.faction : "imperium_guard";
    this._role = NPC_ROLES[options.role] ? options.role : "gunner";
    this._count = clamp(Math.trunc(Number(options.count) || 1), 1, 6);
    this._customName = String(options.customName || "");
    this._busy = false;
    this._abort = null;
  }

  async _prepareContext() {
    await ensureStyle("npc-forge");
    const preview = buildForgedNpcBlueprint({
      tier: this._tier, faction: this._faction, role: this._role, customName: this._customName, count: this._count, rng: () => 0.5
    });
    return {
      tiers: Object.values(NPC_THREAT_TIERS).map(t => ({ ...t, active: t.key === this._tier })),
      factions: Object.values(NPC_FACTIONS).map(f => ({ ...f, active: f.key === this._faction })),
      roles: Object.values(NPC_ROLES).map(r => ({ ...r, active: r.key === this._role })),
      counts: COUNT_STEPS.map(n => ({ val: n, active: this._count === n })),
      tierHint: NPC_THREAT_TIERS[this._tier].hint, count: this._count, customName: this._customName,
      canSpawnOnScene: Boolean(globalThis.canvas?.ready && globalThis.canvas?.scene), preview: preview.summary
    };
  }

  _onRender(context, options) {
    super._onRender?.(context, options);
    decorateCogFrame(this.element);
    const root = this.element?.querySelector?.(".nf-root");
    if (!root) return;
    this._abort?.abort();
    this._abort = new AbortController();
    const sig = { signal: this._abort.signal };

    root.addEventListener("click", async (ev) => {
      const btn = ev.target?.closest?.("button");
      if (!btn || btn.disabled) return;
      if (btn.dataset.nfTier && NPC_THREAT_TIERS[btn.dataset.nfTier]) { this._tier = btn.dataset.nfTier; this.render(); return; }
      if (btn.dataset.nfFaction && NPC_FACTIONS[btn.dataset.nfFaction]) { this._faction = btn.dataset.nfFaction; this.render(); return; }
      if (btn.dataset.nfRole && NPC_ROLES[btn.dataset.nfRole]) { this._role = btn.dataset.nfRole; this.render(); return; }
      if (btn.dataset.nfCount) { this._count = clamp(Math.trunc(Number(btn.dataset.nfCount) || 1), 1, 6); this.render(); return; }
      if (btn.dataset.nfCreate && !this._busy) {
        this._busy = true;
        try {
          const spawnOnScene = btn.dataset.nfCreate === "spawn";
          const res = await spawnForgedNpc({
            tier: this._tier, faction: this._faction, role: this._role, customName: this._customName, count: this._count, spawnOnScene
          });
          if (res?.ok && !spawnOnScene) res.actor?.sheet?.render?.(true);
        } catch (err) {
          console.error("warhammer-dbc | NpcForgeApp:", err);
          globalThis.ui?.notifications?.error?.(`Кузница угроз: ${err?.message || "ошибка создания"}`);
        } finally { this._busy = false; }
      }
    }, sig);

    root.querySelector('[name="customName"]')?.addEventListener("input", (ev) => {
      this._customName = String(ev.target.value || "").slice(0, 80);
    }, sig);
  }

  _onClose(options) { this._abort?.abort(); this._abort = null; return super._onClose?.(options); }
}

let _forgeInstance = null;

/** Открывает (или выводит на передний план) 15-секундную Кузницу угроз NPC. */
export function openNpcForge(opts = {}) {
  if (!_isGmAllowed()) return null;
  if (!_forgeInstance) _forgeInstance = new NpcForgeApp(opts);
  else if (opts && typeof opts === "object") {
    if (opts.tier && NPC_THREAT_TIERS[opts.tier]) _forgeInstance._tier = opts.tier;
    if (opts.faction && NPC_FACTIONS[opts.faction]) _forgeInstance._faction = opts.faction;
    if (opts.role && NPC_ROLES[opts.role]) _forgeInstance._role = opts.role;
    if (opts.count !== undefined) _forgeInstance._count = clamp(Math.trunc(Number(opts.count) || 1), 1, 6);
  }
  _forgeInstance.render?.({ force: true });
  return _forgeInstance;
}
