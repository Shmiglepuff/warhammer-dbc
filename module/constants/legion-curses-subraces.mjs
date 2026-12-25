// module/constants/legion-curses-subraces.mjs
// ═════════════════════════════════════════════════════════════════════════════
//  Волна 6A — чистый L1-реестр и рантайм-механики:
//   1. LEGION_CURSE_SPECS — проклятья всех 18 Легионов Первого Основания + RS/BR/GK
//      + CHAPTER_CURSE_OVERRIDES (ключевые дочерние ордена) с активным флагом
//      flags.warhammer-dbc.legionCurseActive и счётчиком стадий legionCurseStage.
//   2. SUBRACE_WAVE6_SPECS + belisarianFurnaceCheck / activateBelisarianFurnace /
//      tickBelisarianFurnace / resetBelisarianFurnace — Примарис (Велизариево
//      Горнило), Мандрагора (Drasii), Дискордант (Haywire W.b×3 м), Африэль,
//      Слаангор/Пестигор/Кхорнгор/Тзаангор, Эльданар (6 дружеств. навыков),
//      Серый Человек (Oteshii) + расовые черты Огрина, Ратлинга, Зверолюда,
//      Йигори, Наги, Сслита, Полуэльдара, Сквата и Репликанта.
//   3. ORIGIN_WAVE6_SPECS + LOYAL_OMEN_SPECS — Топ-25+ боевых происхождений
//      (Миры-Корабли, Кабалы, Ковены, Культы Ведьм, Маски Арлекинов,
//      все 10 LOYALIST_ORIGINS) и пассивные Знамения Добродетелей (loyalOmen).
//
//  Строго L1: импортирует ТОЛЬКО из ./* внутри module/constants/.
//  Без кириллических границ слов в регулярных выражениях (используются lookaround).
// ═════════════════════════════════════════════════════════════════════════════

import { LEGION_MIN } from "./legion-geneseed-index.mjs";
import { LOYALIST_ORIGINS } from "./loyalist-throne-data.mjs";
import { specialtyMatches } from "./skills.mjs";
import { ORIGIN_WAVE8_EXTRA_SPECS, CHAPTER_CURSE_WAVE8_OVERRIDES } from "./origins-wave8-extra.mjs";

const NS = "warhammer-dbc";

const SOCIAL_SKILLS = Object.freeze([
  "charm", "command", "commerce", "deceive", "inquiry", "interrogate", "intimidate", "scrutiny"
]);
const INTELLECT_SOCIAL_SKILLS = Object.freeze([
  "charm", "commerce", "deceive", "inquiry", "logic", "medicae", "techUse", "trade",
  "commonLore", "scholasticLore", "forbiddenLore"
]);
const BASE_STAT_KEYS = new Set(["ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel", "inf"]);

// ── Чистые вспомогательные функции ───────────────────────────────────────────

function _norm(raw) {
  return String(raw ?? "")
    .replace(/[\u2018\u2019\u201A\u201B\u0060\u00B4]/g, "'")
    .replace(/ё/gi, "е")
    .replace(/[–—−]/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function _halfUp(n) {
  return Math.ceil((Number(n) || 0) / 2);
}

function _getFlag(actor, key) {
  if (!actor || !key) return undefined;
  if (typeof actor.getFlag === "function") return actor.getFlag(NS, key);
  return actor.flags?.[NS]?.[key];
}

function _actorItems(actor) {
  const raw = actor?.items;
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  if (Array.isArray(raw.contents)) return raw.contents;
  if (typeof raw.values === "function") return [...raw.values()];
  return [...raw];
}

function _charBonus(actor, key) {
  const c = actor?.system?.characteristics?.[key];
  if (!c) return 0;
  if (c.bonus !== undefined && c.bonus !== null && Number.isFinite(Number(c.bonus))) {
    return Math.max(0, Number(c.bonus));
  }
  return Math.max(0, Math.floor((Number(c.total ?? c.value ?? c.base) || 0) / 10));
}

function _unnatural(actor, key) {
  const c = actor?.system?.characteristics?.[key];
  if (!c) return 0;
  if (Number.isFinite(Number(c.supernatural)) && Number(c.supernatural) > 0) {
    return Number(c.supernatural);
  }
  const base = Math.floor((Number(c.total ?? c.value ?? c.base) || 0) / 10);
  const b = Number(c.bonus) || base;
  return Math.max(0, b - base);
}

function _corBonus(actor) {
  const c = Math.max(0, Number(actor?.system?.corruption?.value) || 0);
  const un = Math.max(0, Number(actor?.system?.corruption?.unnatural) || 0);
  return Math.floor(c / 10) + un;
}

function _hasTrait(actor, rx) {
  return _actorItems(actor).some(
    i => i && i.type === "trait" && !i.system?.disabled && rx.test(_norm(i.name))
  );
}

function _hasTalent(actor, rx) {
  return _actorItems(actor).some(
    i => i && i.type === "talent" && !i.system?.disabled && rx.test(_norm(i.name))
  );
}

function _addMap(target, patch) {
  if (!patch) return;
  for (const [k, v] of Object.entries(patch)) {
    const n = Number(v) || 0;
    if (n) target[k] = (target[k] || 0) + n;
  }
}

function _makeModRow(key, talent, label, {
  mod = 0, adv = false, dis = false, deg = 0, degX2 = false, auto = false, group = "", note = ""
} = {}) {
  return { key, talent, label, mod, adv, dis, deg, degX2, auto, group, note };
}

function _normStatKey(raw) {
  const s = _norm(raw);
  if (!s) return "";
  if (BASE_STAT_KEYS.has(s)) return s;
  const map = {
    a: "ag", agility: "ag", "ловкость": "ag",
    i: "int", intelligence: "int", "интеллект": "int",
    p: "per", perception: "per", "восприятие": "per",
    w: "wp", willpower: "wp", "воля": "wp",
    f: "fel", fellowship: "fel", "общительность": "fel", "товарищество": "fel",
    strength: "s", "сила": "s",
    toughness: "t", "стойкость": "t"
  };
  return map[s] || "";
}

function _readCurseState(actor) {
  const rawActive = _getFlag(actor, "legionCurseActive");
  const rawStage = Math.max(0, Math.trunc(Number(_getFlag(actor, "legionCurseStage")) || 0));
  const mode = typeof rawActive === "string" ? _norm(rawActive) : "";
  const active = Boolean(rawActive) || rawStage > 0;
  let stage = rawStage;
  if (stage === 0 && active) {
    if (mode === "blackrage" || mode === "black_rage" || mode === "black-rage" || mode === "permanent" || mode === "stage2" || mode === "2") {
      stage = 2;
    } else {
      stage = 1;
    }
  }
  return { active, stage, mode };
}

function _subraceGiftActive(actor) {
  return Boolean(
    _getFlag(actor, "subraceGiftActive")
    || _getFlag(actor, "slaangorClawActive")
    || _getFlag(actor, "pestigorGiftActive")
    || _getFlag(actor, "khorngorGiftActive")
  );
}

function _isBiteWeapon(weapon) {
  if (!weapon) return false;
  const hay = _norm(`${weapon.name || ""} ${weapon.system?.special || ""} ${weapon.system?.profileLabel || ""}`);
  return /укус|клык|bite|fang/.test(hay);
}

function _isNaturalOrUnarmed(weapon, opts = {}) {
  if (opts.unarmedAttack) return true;
  if (!weapon) return false;
  const hay = _norm(`${weapon.name || ""} ${weapon.system?.weaponType || ""} ${weapon.system?.special || ""}`);
  return /естествен|когт|клык|укус|рог|кулак|безоруж|natural|claw|bite|unarmed|fist/.test(hay);
}

function _weaponQualityTier(weapon) {
  const q = _norm(weapon?.system?.quality || "common");
  if (q === "poor") return 0;
  if (q === "good") return 2;
  if (q === "best") return 3;
  if (q === "artisan" || q === "arts") return 4;
  return 1;
}

// ═════════════════════════════════════════════════════════════════════════════
// 1. ПРОКЛЯТЬЯ ЛЕГИОНОВ И ОРДЕНОВ (LEGION_CURSE_SPECS + CHAPTER_CURSE_OVERRIDES)
// ═════════════════════════════════════════════════════════════════════════════

export const CHAPTER_CURSE_OVERRIDES = Object.freeze({
  vengeance:       Object.freeze({ legion: "I",    name: "Непрощённый (Ангелы Мщения)", testModDelta: -10, note: "Ангелы Мщения: тест W−10 вместо W+0 при предательстве союзника." }),
  starphantoms:    Object.freeze({ legion: "I",    name: "Старые Счёты", note: "Звёздные Фантомы: при встрече «должника» тест W+0 или обязан мстить (−10 ментальные на сутки за бездействие)." }),
  absolution:      Object.freeze({ legion: "I",    name: "Искупление Калибана", cured: true, note: "Ангелы Искупления: вина за Калибан искуплена, активного проклятья нет." }),
  consortium:      Object.freeze({ legion: "III",  name: "Смеющийся Рок", note: "Консорциум: Цегорах настроил Эльдар и Арлекинов против вас." }),
  steelbrethren:   Object.freeze({ legion: "IV",   name: "Инфопроклятье", psyTechResistMod: -10, note: "Стальное Братство: Техночудеса против вас получают Преимущество, ваши встречные −10; в Медренгарде −20 ментальные." }),
  destroyers:      Object.freeze({ legion: "V",    name: "Опьянение Битвой (Уничтожители)", testModDelta: -10, note: "Уничтожители: все тесты против Опьянения Битвой −10 (W+10 вместо W+20)." }),
  mantis:          Object.freeze({ legion: "V",    name: "Боевая Дымка", note: "Воины Богомолы: боевой транс «Боевая Дымка» (как Опьянение Битвой Белых Шрамов)." }),
  blacktemplars:   Object.freeze({ legion: "VII",  name: "Презирай Ведьму", mentalPenaltyNearPsyker: -10, frenzyExitPenaltyNearPsyker: -20, note: "Чёрные Храмовники: рядом с союзным псайкером −10 ментальные и −20 на выход из Ярости." }),
  executioners:    Object.freeze({ legion: "VII",  name: "Нерушимое Слово", note: "Палачи: солгать — W+10 (W−10 с братьями); нарушение слова — −20 на ментальные на месяц." }),
  invaders:        Object.freeze({ legion: "VII",  name: "Злой Рок", note: "Захватчики: проклятье Идхарэ — случайные опасности всегда целятся в вас." }),
  souldrinkers:    Object.freeze({ legion: "VII",  name: "Отмеченный (Тзинч)", note: "Испивающие Души: мутации по таблице Хаоса / Тзинча." }),
  fleshtearers:    Object.freeze({ legion: "IX",   name: "Красная Жажда / Чёрный Гнев (Расчленители)", thirstModDelta: -10, rageModDelta: -10, thirstUnnatural: { s: 2, t: 2 }, note: "Расчленители: −10 на сопротивление Красной Жажде и Чёрному Гневу, но в Красной Жажде +2 Unnatural S и T." }),
  sanguine:        Object.freeze({ legion: "IX",   name: "Красная Жажда / Чёрный Гнев (Ангелы Сангвина)", thirstModDelta: 20, rageModDelta: -10, note: "Ангелы Сангвина: +20 на Красную Жажду (без перманентной), −10 на Чёрный Гнев." }),
  lamenters:       Object.freeze({ legion: "IX",   name: "Красная Жажда + Злой Рок (Плакальщики)", thirstModDelta: 30, rageModDelta: 30, note: "Плакальщики: +30 против Красной Жажды и Чёрного Гнева, но «Злой Рок» притягивает случайные беды." }),
  blooddrinkers:   Object.freeze({ legion: "IX",   name: "Красная Жажда / Чёрный Гнев (Кровопийцы)", thirstModDelta: 20, rageModDelta: 20, note: "Кровопийцы: +20 против обоих проклятий, но Порча Тзинча ×2." }),
  howlinggriffons: Object.freeze({ legion: "XIII", name: "Проклятье Слова", note: "Воющие Грифоны: неизлечимая Ненависть (Тяжесть 3+) к Несущим Слово." }),
  ashenclaws:      Object.freeze({ legion: "XIX",  name: "Пепельная Слепота (Пепельные Когти)", sableModDelta: -20, note: "Пепельные Когти: тест Пепельной Слепоты W−10 вместо W+10." }),
  carcharodons:    Object.freeze({ legion: "XIX",  name: "Пепельная Слепота (Кархародоны)", sableModDelta: -20, note: "Кархародоны: тест Пепельной Слепоты W−10 вместо W+10; при перманентной теряет речь вслух." }),
  revilers:        Object.freeze({ legion: "XIX",  name: "Пепельная Слепота (Бранители)", sableModDelta: -10, note: "Бранители: тест Пепельной Слепоты W+0 вместо W+10." }),
  ...CHAPTER_CURSE_WAVE8_OVERRIDES
});

export const LEGION_CURSE_SPECS = Object.freeze({
  I: Object.freeze({
    id: "I",
    legion: "Тёмные Ангелы",
    en: "Dark Angels",
    curseName: "Бремя Знания / Непрощённый",
    enCurse: "Burden of Knowledge / The Unforgiven",
    hasActiveToggle: true,
    derived(_actor, state, chOv, out) {
      if (chOv?.cured) {
        out.summaryChips.push("Ангелы Искупления: вина Калибана искуплена");
        return;
      }
      out.summaryChips.push(
        state.active
          ? "Бремя Знания (активно): +10 W vs допрос/Страх, −10 Charm с чужаками"
          : "Бремя Знания / Непрощённый (+10 W vs допрос/Страх, −10 Charm с чужаками)"
      );
    },
    testMods(_actor, state, chOv, { skillKey, charKey }) {
      if (chOv?.cured) return [];
      const out = [];
      if (charKey === "wp" && (!skillKey || skillKey === "interrogate")) {
        out.push(_makeModRow("w6#curse#I#wp", "Бремя Знания",
          "Бремя Знания (I Легион): против допроса и Страха", { mod: 10, auto: state.active }));
      }
      if (!skillKey && charKey === "wp") {
        const uMod = Number(chOv?.testModDelta) || 0;
        out.push(_makeModRow("w6#curse#I#unforgiven", "Непрощённый",
          `Непрощённый (I Легион): при предательстве союзника (W${uMod >= 0 ? "+" : ""}${uMod} или Врасплох на Провалы ходов)`,
          { mod: uMod, auto: false }));
      }
      if (skillKey === "charm") {
        out.push(_makeModRow("w6#curse#I#charm", "Бремя Знания",
          "Бремя Знания (I Легион): скрытность и недоверие в общении с чужаками", { mod: -10, auto: state.active }));
      }
      return out;
    },
    damageIn(_actor, _state, chOv, { isFear }) {
      if (chOv?.cured) return null;
      return {
        fearReduce: 0,
        notes: [isFear ? "Бремя Знания (I Легион): +10 W против Страха и допроса" : "Бремя Знания: стойкость к допросу и Страху (+10 W)"]
      };
    }
  }),

  III: Object.freeze({
    id: "III",
    legion: "Дети Императора",
    en: "Emperor's Children",
    curseName: "Опьянение Битвой / Отмеченный Слаанеш",
    enCurse: "Battle Intoxication / Excess of Slaanesh",
    hasActiveToggle: true,
    derived(_actor, state, _chOv, out) {
      if (state.active) {
        _addMap(out.charValueBonus, { ws: 10, ag: 10 });
        out.summaryChips.push("Опьянение Битвой (III, активно): +10 WS/Ag, −10 W на сдерживание");
      } else {
        out.summaryChips.push("Опьянение Битвой / Отмеченный (III): в избытке +10 WS/Ag, −10 W сдерживание");
      }
    },
    testMods(_actor, state, _chOv, { skillKey, charKey }) {
      if (skillKey || charKey !== "wp") return [];
      return [_makeModRow("w6#curse#III#restraint", "Опьянение Битвой",
        "Опьянение Битвой (III Легион): сдерживание жажды избытка и совершенства", {
          mod: -10, auto: state.active
        })];
    },
    attackMods(_actor, state, _chOv, { isMelee }) {
      if (!state.active) return null;
      return {
        notes: [isMelee
          ? "Опьянение Битвой (III, активно): +10 WS/Ag от боевого экстаза (−10 W на сдерживание)"
          : "Опьянение Битвой (III, активно): +10 Ag в боевом экстазе (−10 W на сдерживание)"]
      };
    }
  }),

  IV: Object.freeze({
    id: "IV",
    legion: "Железные Воины",
    en: "Iron Warriors",
    curseName: "Неверная Длань",
    enCurse: "Wayward Hand",
    hasActiveToggle: true,
    derived(_actor, state, chOv, out) {
      if (state.active) {
        _addMap(out.charValueBonus, { t: 5 });
        out.summaryChips.push("Неверная Длань (IV, активно): +5 T железного упорства, −10 F с чужаками");
      } else {
        out.summaryChips.push(chOv?.name
          ? `${chOv.name} (IV): встречные Техночудеса −10`
          : "Неверная Длань (IV): мутации конечностей (срезаются бионикой ≥Comm.Q)");
      }
    },
    testMods(_actor, state, chOv, { skillKey, charKey }) {
      const out = [];
      if (skillKey === "medicae" || skillKey === "techUse") {
        out.push(_makeModRow("w6#curse#IV#bionic", "Неверная Длань",
          "Неверная Длань (IV Легион): замена мутировавших конечностей бионикой Легиона", { mod: 10, auto: false }));
      }
      if (!skillKey && charKey === "wp" && state.active) {
        out.push(_makeModRow("w6#curse#IV#resolve", "Железная Решимость",
          "Железные Воины (активно): стойкость против Страха и Подавления", { mod: 10, auto: true }));
      }
      if (chOv?.psyTechResistMod && !skillKey && (charKey === "wp" || charKey === "int")) {
        out.push(_makeModRow("w6#curse#IV#infocurse", chOv.name,
          `${chOv.name}: встречные тесты против Техночудес`, { mod: chOv.psyTechResistMod, auto: false }));
      }
      if (state.active && (skillKey === "charm" || (!skillKey && charKey === "fel"))) {
        out.push(_makeModRow("w6#curse#IV#bitter", "Неверная Длань",
          "Железные Воины: мрачная отчуждённость в общении", { mod: -10, auto: true }));
      }
      return out;
    }
  }),

  V: Object.freeze({
    id: "V",
    legion: "Белые Шрамы",
    en: "White Scars",
    curseName: "Опьянение Битвой (Жажда Схватки)",
    enCurse: "Battle Frenzy / Call of the Hunt",
    hasActiveToggle: true,
    derived(_actor, state, chOv, out) {
      if (state.active) {
        out.speedMod += 1;
        _addMap(out.charValueBonus, { ag: 10 });
        out.summaryChips.push(`${chOv?.name || "Опьянение Битвой"} (V, активно): +1 SPD, +10 Ag, +10 Натиск`);
      } else {
        const thr = 20 + (Number(chOv?.testModDelta) || 0);
        out.summaryChips.push(`${chOv?.name || "Опьянение Битвой"} (V): тест W+${thr} чтобы выйти из боя`);
      }
    },
    testMods(actor, _state, chOv, { skillKey, charKey }) {
      if (skillKey || charKey !== "wp") return [];
      const thr = 20 + (Number(chOv?.testModDelta) || 0);
      const out = [_makeModRow("w6#curse#V#disengage", chOv?.name || "Опьянение Битвой",
        `Опьянение Битвой (V Легион): выход из рукопашной / отказ от драки`, { mod: thr, auto: false })];
      if (_hasTalent(actor, /fearless|бесстраш/)) {
        out.push(_makeModRow("w6#curse#V#fearless", "Опьянение Битвой",
          "Опьянение Битвой (с талантом Fearless): −10 на тесты W для выхода из боя", { mod: -10, auto: false }));
      }
      return out;
    },
    attackMods(_actor, state, _chOv, { isMelee, rofMode }) {
      if (!state.active || !isMelee) return null;
      if (rofMode === "charge") {
        return { hitMod: 10, notes: ["Опьянение Битвой (V Легион, Натиск): +10 WS в охотничьем азарте"] };
      }
      return { notes: ["Опьянение Битвой (V Легион): +1 SPD, +10 Ag в охотничьем азарте"] };
    }
  }),

  VI: Object.freeze({
    id: "VI",
    legion: "Космические Волки",
    en: "Space Wolves",
    curseName: "Проклятье Вульфена",
    enCurse: "Curse of the Wulfen",
    hasActiveToggle: true,
    derived(_actor, state, _chOv, out) {
      if (state.active) {
        _addMap(out.charValueBonus, { ws: 10, s: 10, ag: 10 });
        out.speedMod += 2;
        if (state.stage >= 2) {
          _addMap(out.charBonus, { s: 2, t: 2, ag: 2 });
        }
        out.summaryChips.push(
          state.stage >= 2
            ? "Проклятье Вульфена (полный Вульфен): +10 WS/S/Ag, +2 UnS/T/A, +2 SPD, Deadly Natural Weapons (3), −20 речь"
            : "Проклятье Вульфена (активно): +10 WS/S/Ag, +2 SPD, усиление когтей/клыков, +10 Awareness, −20 речь"
        );
      } else {
        out.summaryChips.push("Проклятье Вульфена (VI): +10 Awareness (обострённые чувства хищника)");
      }
    },
    testMods(_actor, state, _chOv, { skillKey, charKey }) {
      const out = [];
      if (skillKey === "awareness" || (!skillKey && charKey === "per")) {
        out.push(_makeModRow("w6#curse#VI#senses", "Проклятье Вульфена",
          "Проклятье Вульфена (VI Легион): звериные обострённые чувства", { mod: 10, auto: true }));
      }
      if (state.active && SOCIAL_SKILLS.includes(skillKey) && skillKey !== "intimidate") {
        out.push(_makeModRow("w6#curse#VI#speech", "Проклятье Вульфена",
          "Вульфен: звериный рык — штраф к членораздельной речи", { mod: -20, auto: true }));
      }
      return out;
    },
    attackMods(_actor, state, _chOv, { isMelee, weapon, unarmedAttack }) {
      if (!state.active || !isMelee) return null;
      const natural = _isNaturalOrUnarmed(weapon, { unarmedAttack });
      return {
        dmg: natural ? 3 : 1,
        pen: natural ? 2 : 0,
        props: natural ? [{ key: "razorSharp", rating: 0 }] : [],
        notes: [natural
          ? "Проклятье Вульфена (когти/клыки): Deadly Natural Weapons (3), +3 Dmg, +2 Pen, снятие Primitive"
          : "Проклятье Вульфена (активно): +10 WS/S/Ag, +1 Dmg звериной яростью"]
      };
    }
  }),

  VII: Object.freeze({
    id: "VII",
    legion: "Имперские Кулаки",
    en: "Imperial Fists",
    curseName: "Мрак",
    enCurse: "The Gloom",
    hasActiveToggle: true,
    derived(_actor, state, chOv, out) {
      if (state.active) {
        out.reactionsMod -= 1;
        out.summaryChips.push(`${chOv?.name || "Мрак"} (VII, активно): −30 ко всем тестам, −1 Реакция/Ход`);
      } else {
        out.summaryChips.push(chOv?.name
          ? `${chOv.name} (VII): ${chOv.note}`
          : "Мрак (VII): при подведении братьев тест W+0 или −30 и −1 Реакция");
      }
    },
    testMods(_actor, state, chOv, { skillKey, charKey }) {
      const out = [];
      if (state.active) {
        out.push(_makeModRow("w6#curse#VII#gloom", chOv?.name || "Мрак",
          "Мрак (VII Легион, активно): тяжесть вины (−30 ко всем тестам, −1 Реакция/Ход)", { mod: -30, auto: true }));
      } else if (!skillKey && charKey === "wp") {
        out.push(_makeModRow("w6#curse#VII#hold", "Упорство Дорна",
          "Имперские Кулаки: удержание позиции и проверка Мрака (W+0 при провале долга)", { mod: 10, auto: false }));
      }
      if (chOv?.mentalPenaltyNearPsyker && (charKey === "wp" || charKey === "int")) {
        out.push(_makeModRow("w6#curse#VII#bt_psy", chOv.name,
          "Презирай Ведьму (Чёрные Храмовники): рядом с союзным псайкером (−20 выход из Ярости)",
          { mod: chOv.mentalPenaltyNearPsyker, auto: false }));
      }
      return out;
    }
  }),

  VIII: Object.freeze({
    id: "VIII",
    legion: "Повелители Ночи",
    en: "Night Lords",
    curseName: "Рок Ночного Призрака",
    enCurse: "Curse of the Night Haunter",
    hasActiveToggle: true,
    derived(_actor, state, _chOv, out) {
      out.initMod += 2;
      out.summaryChips.push(
        state.active
          ? "Рок Ночного Призрака (VIII, видение активно): +2 Init, +10 Awareness, −10 W рассудок"
          : "Рок Ночного Призрака (VIII): пророческие видения (+2 Init, +10 Awareness vs −10 W рассудок)"
      );
    },
    testMods(_actor, state, _chOv, { skillKey, charKey }) {
      const out = [];
      if (skillKey === "awareness" || (!skillKey && charKey === "per")) {
        out.push(_makeModRow("w6#curse#VIII#visions", "Рок Ночного Призрака",
          "Рок Ночного Призрака (VIII Легион): пророческие вспышки и предвидение угроз", { mod: 10, auto: true }));
      }
      if (!skillKey && charKey === "wp") {
        out.push(_makeModRow("w6#curse#VIII#sanity", "Рок Ночного Призрака",
          "Рок Ночного Призрака (VIII Легион): кошмары о собственной гибели (рассудок / ментальная устойчивость)",
          { mod: -10, auto: state.active }));
        out.push(_makeModRow("w6#curse#VIII#mortal", "Рок Ночного Призрака",
          "Рок Ночного Призрака: при потенциально смертельном уроне W+10 или −10×Провалы на след. действие",
          { mod: 10, auto: false }));
      }
      return out;
    }
  }),

  IX: Object.freeze({
    id: "IX",
    legion: "Кровавые Ангелы",
    en: "Blood Angels",
    curseName: "Красная Жажда / Чёрный Гнев",
    enCurse: "Red Thirst / Black Rage",
    hasActiveToggle: true,
    derived(_actor, state, chOv, out) {
      const isBlackRage = state.active && (state.stage >= 2 || state.mode === "blackrage" || state.mode === "black_rage" || state.mode === "black-rage");
      if (isBlackRage) {
        out.fearImmune = true;
        _addMap(out.charValueBonus, { ws: 20, s: 20, t: 20 });
        _addMap(out.charBonus, { s: 2, t: 2 });
        out.woundsBonus += 10;
        out.summaryChips.push("Чёрный Гнев (IX, активен): Frenzy/Fearless, +20 WS/S/T, +2 UnS/T, +10 Ран");
      } else if (state.active) {
        _addMap(out.charValueBonus, { ws: 10 });
        const unBonus = chOv?.thirstUnnatural || { s: 1 };
        _addMap(out.charBonus, unBonus);
        out.summaryChips.push(
          chOv?.thirstUnnatural
            ? "Красная Жажда (Расчленители, активна): +10 WS, +2 UnS/T, проверка жажды крови"
            : "Красная Жажда (IX, активна): +10 WS, +1 Unnatural S, проверка жажды крови (W+0 после убийства)"
        );
      } else {
        const thMod = 30 + (Number(chOv?.thirstModDelta) || 0);
        const rgMod = 10 + (Number(chOv?.rageModDelta) || 0);
        out.summaryChips.push(`Красная Жажда (W+${thMod}) / Чёрный Гнев (W${rgMod >= 0 ? "+" : ""}${rgMod})`);
      }
    },
    testMods(_actor, state, chOv, { skillKey, charKey }) {
      if (skillKey || charKey !== "wp") return [];
      const isBlackRage = state.active && (state.stage >= 2 || state.mode === "blackrage" || state.mode === "black_rage" || state.mode === "black-rage");
      if (isBlackRage) {
        return [_makeModRow("w6#curse#IX#blackrage", "Чёрный Гнев",
          "Чёрный Гнев (IX Легион): считает себя Сангвинием — перманентная Ярость и Бесстрашие", {
            mod: 0, auto: true, note: "Frenzy и Fearless активны"
          })];
      }
      const thMod = 30 + (Number(chOv?.thirstModDelta) || 0);
      const rgMod = 10 + (Number(chOv?.rageModDelta) || 0);
      const out = [
        _makeModRow("w6#curse#IX#thirst", "Красная Жажда",
          state.active
            ? "Красная Жажда (активна): после убийства тест W+0 или обязан пить кровь жертвы"
            : `Красная Жажда (IX Легион): сдерживание в начале боя (W${thMod >= 0 ? "+" : ""}${thMod})`,
          { mod: state.active ? 0 : thMod, auto: false }),
        _makeModRow("w6#curse#IX#rage", "Чёрный Гнев",
          `Чёрный Гнев (IX Легион): перед Ментальным Расстройством (W${rgMod >= 0 ? "+" : ""}${rgMod})`,
          { mod: rgMod, auto: false })
      ];
      return out;
    },
    attackMods(_actor, state, _chOv, { isMelee }) {
      if (!state.active || !isMelee) return null;
      const isBlackRage = state.stage >= 2 || state.mode === "blackrage" || state.mode === "black_rage" || state.mode === "black-rage";
      if (isBlackRage) {
        return {
          dmg: 2,
          critBonus: 1,
          notes: ["Чёрный Гнев (IX Легион): перманентная Ярость/Бесстрашие, +20 WS/S/T, +2 Dmg, +1 Крит"]
        };
      }
      return {
        notes: ["Красная Жажда (IX Легион): +10 WS, +1 Unnatural S; после убийства тест W+0 (жажда крови)"]
      };
    }
  }),

  X: Object.freeze({
    id: "X",
    legion: "Железные Руки",
    en: "Iron Hands",
    curseName: "Презрение к Слабости",
    enCurse: "Contempt for Weakness",
    hasActiveToggle: true,
    derived(_actor, state, _chOv, out) {
      out.summaryChips.push(
        state.active
          ? "Презрение к Слабости (X, активно): −1 входящий урон, +10 W vs боль/Шок, −10 Charm"
          : "Презрение к Слабости (X): Иерархичность и Перфекционизм, +10 Tech-Use бионики"
      );
    },
    testMods(_actor, state, _chOv, { skillKey, charKey }) {
      const out = [];
      if (skillKey === "techUse") {
        out.push(_makeModRow("w6#curse#X#tech", "Плоть Слаба",
          "Железные Руки (X Легион): настройка и обслуживание бионики", { mod: 10, auto: false }));
      }
      if (!skillKey && charKey === "wp" && state.active) {
        out.push(_makeModRow("w6#curse#X#pain", "Презрение к Слабости",
          "Железные Руки (активно): холодное игнорирование боли и Шока", { mod: 10, auto: true }));
      }
      if (skillKey === "charm") {
        out.push(_makeModRow("w6#curse#X#charm", "Презрение к Слабости",
          "Железные Руки (X Легион): презрение к «слабым» смертным", { mod: -10, auto: state.active }));
      }
      return out;
    },
    damageIn(_actor, state) {
      if (!state.active) return null;
      return { dmgReduce: 1, notes: ["Презрение к Слабости (X Легион): −1 входящий урон (бесчувствие к боли плоти)"] };
    }
  }),

  XII: Object.freeze({
    id: "XII",
    legion: "Пожиратели Миров",
    en: "World Eaters",
    curseName: "Гвозди Мясника / Отмеченный Кхорном",
    enCurse: "Butcher's Nails / Marked by Khorne",
    hasActiveToggle: true,
    derived(_actor, state, _chOv, out) {
      if (state.active) {
        out.fearImmune = true;
        _addMap(out.charValueBonus, { ws: 10, s: 10 });
        out.summaryChips.push("Гвозди Мясника (XII, активны): Ярость/Fearless, +10 WS/S, +2 Dmg ближн., −20 I/F");
      } else {
        out.summaryChips.push("Гвозди Мясника (XII): +1 Dmg ближн., −10 W сдерживание ярости");
      }
    },
    testMods(_actor, state, _chOv, { skillKey, charKey }) {
      const out = [];
      if (!skillKey && charKey === "wp") {
        out.push(_makeModRow("w6#curse#XII#nails_wp", "Гвозди Мясника",
          "Гвозди Мясника (XII Легион): сдерживание жажды резни / отказ от ближнего боя", { mod: -10, auto: state.active }));
      }
      if (state.active && (INTELLECT_SOCIAL_SKILLS.includes(skillKey) || (!skillKey && (charKey === "int" || charKey === "fel")))) {
        out.push(_makeModRow("w6#curse#XII#nails_mind", "Гвозди Мясника",
          "Гвозди Мясника (активно): боль в мозгу мешает сложным и мирным действиям", { mod: -20, auto: true }));
      }
      return out;
    },
    attackMods(_actor, state, _chOv, { isMelee }) {
      if (!isMelee) return null;
      if (state.active) {
        return {
          dmg: 2,
          critBonus: 1,
          notes: ["Гвозди Мясника (XII, активны): +10 WS/S, +2 Dmg, +1 Крит в кровавой ярости"]
        };
      }
      return {
        dmg: 1,
        notes: ["Гвозди Мясника (XII Легион): +1 Dmg в ближнем бою (подавляют Каталептический Узел)"]
      };
    }
  }),

  XIII: Object.freeze({
    id: "XIII",
    legion: "Ультрамарины",
    en: "Ultramarines",
    curseName: "Чистота Геносемени",
    enCurse: "Purity of Gene-Seed",
    hasActiveToggle: true,
    derived(_actor, state, chOv, out) {
      out.corruptionResistBonus = Math.max(out.corruptionResistBonus, 10);
      out.summaryChips.push(
        chOv?.name
          ? `Чистота Геносемени (+10 vs Порча/Мутации) · ${chOv.name}`
          : state.active
            ? "Чистота Геносемени (XIII, Кодекс активен): +10 vs Порча/Мутации, +10 W Мораль"
            : "Чистота Геносемени (XIII): +10 против Порчи и Мутаций"
      );
    },
    testMods(_actor, state, _chOv, { skillKey, charKey }) {
      if (skillKey || (charKey !== "t" && charKey !== "wp")) return [];
      const out = [_makeModRow("w6#curse#XIII#purity", "Чистота Геносемени",
        "Чистота Геносемени (XIII Легион): сопротивление Порче и Мутациям", { mod: 10, auto: false })];
      if (state.active && charKey === "wp") {
        out.push(_makeModRow("w6#curse#XIII#codex", "Дисциплина Кодекса",
          "Ультрамарины (активно): стойкость духа и Мораль", { mod: 10, auto: true }));
      }
      return out;
    },
    damageIn() {
      return { notes: ["Чистота Геносемени (XIII Легион): +10 к сопротивлению Порче и Мутациям"] };
    }
  }),

  XIV: Object.freeze({
    id: "XIV",
    legion: "Гвардия Смерти",
    en: "Death Guard",
    curseName: "Отмеченный Нурглом / Чума Разрушения",
    enCurse: "Marked by Nurgle / Destroyer Plague",
    hasActiveToggle: true,
    derived(_actor, state, _chOv, out) {
      if (state.active) {
        _addMap(out.charValueBonus, { t: 10 });
        out.speedMod -= 1;
        out.summaryChips.push("Онемение Барбаруса / Чума (XIV, активно): +10 T, −1 SPD, −1 входящий урон");
      } else {
        out.summaryChips.push("Отмеченный Нурглом (XIV): +10 T против ядов/болезней/боли; риск Чумы Разрушения (7 / 1–7)");
      }
    },
    testMods(_actor, _state, _chOv, { skillKey, charKey }) {
      if (skillKey || charKey !== "t") return [];
      return [_makeModRow("w6#curse#XIV#endure", "Стойкость Барбаруса",
        "Гвардия Смерти (XIV Легион): против боли, истощения и обычных токсинов (риск Чумы Разрушения без Нургла)",
        { mod: 10, auto: false })];
    },
    damageIn(_actor, state) {
      if (!state.active) return null;
      return { dmgReduce: 1, notes: ["Гвардия Смерти (XIV, активно): онемелая плоть снижает входящий урон на 1"] };
    }
  }),

  XV: Object.freeze({
    id: "XV",
    legion: "Тысяча Сынов",
    en: "Thousand Sons",
    curseName: "Изменение Плоти",
    enCurse: "The Flesh-Change",
    hasActiveToggle: true,
    derived(_actor, state, _chOv, out) {
      const escalation = Math.max(state.active ? 1 : 0, state.stage);
      if (state.active) {
        out.psyRatingBonus += 1;
        out.summaryChips.push(`Изменение Плоти (XV, Push/активно, стадия ${escalation}): +1 PR, +10 пси, эскалация Прорыва +${escalation * 10}`);
      } else {
        out.summaryChips.push(`Изменение Плоти (XV${escalation ? `, стадия ${escalation}` : ""}): W+20 против мутации; при Push +1 PR и +10 пси`);
      }
    },
    testMods(_actor, state, _chOv, { skillKey, charKey }) {
      const out = [];
      const escalation = Math.max(state.active ? 1 : 0, state.stage);
      if (state.active && (skillKey === "psyniscience" || (!skillKey && charKey === "wp"))) {
        out.push(_makeModRow("w6#curse#XV#push", "Изменение Плоти",
          `Изменение Плоти (XV Легион, Push/активно): +10 к психотестам (+1 PR, риск Прорыва/мутации +${escalation * 10})`,
          { mod: 10, auto: true }));
      }
      if (!skillKey && charKey === "wp") {
        out.push(_makeModRow("w6#curse#XV#resist", "Изменение Плоти",
          `Изменение Плоти (XV Легион): сдерживание мутации перед расстройством/сильной психосилой (стадия ${escalation})`,
          { mod: Math.max(-20, 20 - escalation * 10), auto: false }));
      }
      return out;
    }
  }),

  XVI: Object.freeze({
    id: "XVI",
    legion: "Чёрный Легион",
    en: "Black Legion",
    curseName: "Опустошение",
    enCurse: "The Bereft",
    hasActiveToggle: true,
    derived(_actor, state, _chOv, out) {
      if (state.active) {
        out.initMod -= 2;
        out.summaryChips.push("Опустошение (XVI, активно): потрясение от потери командира (−2 Init, −20 тесты)");
      } else {
        out.summaryChips.push("Опустошение (XVI): при потере командира W+10 или Ступор 1 Раунд");
      }
    },
    testMods(_actor, state, _chOv, { skillKey, charKey }) {
      const out = [];
      if (state.active) {
        out.push(_makeModRow("w6#curse#XVI#bereft", "Опустошение",
          "Опустошение (XVI Легион, активно): потрясение после гибели/бегства командира", { mod: -20, auto: true }));
      } else {
        if (!skillKey && charKey === "wp") {
          out.push(_makeModRow("w6#curse#XVI#check", "Опустошение",
            "Опустошение (XVI Легион): тест при потере Командного Присутствия (иначе Ступор 1 Раунд)", { mod: 10, auto: false }));
        }
        if (skillKey === "command") {
          out.push(_makeModRow("w6#curse#XVI#cmd", "Тёмное Братство",
            "Чёрный Легион: слаженность в строю Тёмного Братства", { mod: 5, auto: false }));
        }
      }
      return out;
    }
  }),

  XVII: Object.freeze({
    id: "XVII",
    legion: "Несущие Слово",
    en: "Word Bearers",
    curseName: "Пылкость Истины",
    enCurse: "Zeal of Primordial Truth",
    hasActiveToggle: true,
    derived(_actor, state, _chOv, out) {
      if (state.active) {
        _addMap(out.charValueBonus, { wp: 10 });
        out.summaryChips.push("Пылкость Истины (XVII, активно): +10 W фанатизма, −10 Scrutiny к догме");
      } else {
        out.summaryChips.push("Пылкость Истины (XVII): +10 W против слома веры, +10 проповедь");
      }
    },
    testMods(_actor, state, _chOv, { skillKey, charKey }) {
      const out = [];
      if (!skillKey && charKey === "wp") {
        out.push(_makeModRow("w6#curse#XVII#zeal", "Пылкость Истины",
          "Несущие Слово (XVII Легион): против слома веры и Страха", { mod: 10, auto: false }));
      }
      if (skillKey === "charm" || skillKey === "command") {
        out.push(_makeModRow("w6#curse#XVII#sermon", "Пылкость Истины",
          "Несущие Слово: проповедь Изначальной Истины", { mod: 10, auto: false }));
      }
      if (state.active && skillKey === "scrutiny") {
        out.push(_makeModRow("w6#curse#XVII#dogma", "Пылкость Истины",
          "Несущие Слово (фанатизм): слепое доверие догме и Тёмному Апостолу", { mod: -10, auto: true }));
      }
      return out;
    }
  }),

  XVIII: Object.freeze({
    id: "XVIII",
    legion: "Саламандры",
    en: "Salamanders",
    curseName: "Милосердие",
    enCurse: "Mercy of Nocturne",
    hasActiveToggle: true,
    derived(_actor, state, _chOv, out) {
      out.summaryChips.push(
        state.active
          ? "Милосердие (XVIII, Защита Слабых активна): −1 входящий урон, +10 W Мораль"
          : "Милосердие (XVIII): W+30 не вмешаться за мирных / W−30 самому вредить им"
      );
    },
    testMods(_actor, state, _chOv, { skillKey, charKey }) {
      if (skillKey || charKey !== "wp") return [];
      const out = [
        _makeModRow("w6#curse#XVIII#intervene", "Милосердие",
          "Милосердие (XVIII Легион): удержаться от вмешательства при гибели мирных", { mod: 30, auto: false }),
        _makeModRow("w6#curse#XVIII#harm", "Милосердие",
          "Милосердие (XVIII Легион): самому убить/пытать небойцов", { mod: -30, auto: false })
      ];
      if (state.active) {
        out.push(_makeModRow("w6#curse#XVIII#shield", "Защита Слабых",
          "Саламандры (прикрывая мирных/союзников): стойкость духа и Мораль", { mod: 10, auto: true }));
      }
      return out;
    },
    damageIn(_actor, state) {
      if (!state.active) return null;
      return { dmgReduce: 1, notes: ["Милосердие (XVIII Легион, Защита Слабых): −1 входящий урон при прикрытии союзников"] };
    }
  }),

  XIX: Object.freeze({
    id: "XIX",
    legion: "Гвардия Ворона",
    en: "Raven Guard",
    curseName: "Пепельная Слепота",
    enCurse: "Sable Brand / Ash Blindness",
    hasActiveToggle: true,
    derived(_actor, state, chOv, out) {
      if (state.active) {
        _addMap(out.charValueBonus, { ws: 10, bs: 10 });
        out.fearImmune = true;
        out.summaryChips.push("Пепельная Слепота (XIX, Sable Brand активна): +10 WS/BS, Fearless, безрассудный натиск, −30 соц.");
      } else {
        const mod = 10 + (Number(chOv?.sableModDelta) || 0);
        out.summaryChips.push(`Пепельная Слепота (XIX): при гибели товарища W${mod >= 0 ? "+" : ""}${mod} (акт. +10 WS/BS, Fearless)`);
      }
    },
    testMods(_actor, state, chOv, { skillKey, charKey }) {
      const out = [];
      if (!skillKey && charKey === "wp") {
        const mod = 10 + (Number(chOv?.sableModDelta) || 0);
        out.push(_makeModRow("w6#curse#XIX#trigger", "Пепельная Слепота",
          `Пепельная Слепота (XIX Легион): тест при смерти товарища (W${mod >= 0 ? "+" : ""}${mod})`,
          { mod, auto: false }));
      }
      if (state.active && SOCIAL_SKILLS.includes(skillKey)) {
        out.push(_makeModRow("w6#curse#XIX#social", "Пепельная Слепота",
          "Пепельная Слепота (активно): мрачное отчуждение и одержимость местью", { mod: -30, auto: true }));
      }
      return out;
    },
    attackMods(_actor, state, _chOv, { isMelee, rofMode }) {
      if (!state.active) return null;
      if (isMelee && rofMode === "charge") {
        return {
          hitMod: 10,
          dmg: 2,
          notes: ["Пепельная Слепота (Sable Brand, безрассудный натиск): +10 WS на Натиск, +2 Dmg, Fearless"]
        };
      }
      return {
        notes: ["Пепельная Слепота (Sable Brand): +10 WS/BS, Fearless, безрассудная атака на убийцу товарища"]
      };
    }
  }),

  XX: Object.freeze({
    id: "XX",
    legion: "Альфа Легион",
    en: "Alpha Legion",
    curseName: "Многоголовая Гидра",
    enCurse: "Hydra Protocol / Compartmentalization",
    hasActiveToggle: true,
    derived(_actor, state, _chOv, out) {
      if (state.active) {
        out.initMod += 2;
        out.summaryChips.push("Протокол Гидры (XX, активно): +2 Init, +10 атака из засады");
      } else {
        out.summaryChips.push("Многоголовая Гидра (XX): +10 Deceive/Stealth прикрытия, −10 Charm открытости");
      }
    },
    testMods(_actor, _state, _chOv, { skillKey }) {
      const out = [];
      if (skillKey === "deceive" || skillKey === "stealth") {
        out.push(_makeModRow("w6#curse#XX#cover", "Многоголовая Гидра",
          "Альфа Легион (XX): конспирация и поддержание легенды", { mod: 10, auto: false }));
      }
      if (skillKey === "charm") {
        out.push(_makeModRow("w6#curse#XX#trust", "Многоголовая Гидра",
          "Альфа Легион (XX): параноидальная скрытность при открытом общении", { mod: -10, auto: false }));
      }
      return out;
    },
    attackMods(_actor, state, _chOv, { fromAmbush }) {
      if (!state.active && !fromAmbush) return null;
      if (fromAmbush) {
        return { hitMod: 10, notes: ["Протокол Гидры (XX Легион): +10 к атаке при раскрытии засады"] };
      }
      return { notes: ["Протокол Гидры (XX, активно): +2 Init, координация внезапного удара"] };
    }
  }),

  RS: Object.freeze({
    id: "RS",
    legion: "Красные Скорпионы",
    en: "Red Scorpions",
    curseName: "Чистота Геносемени (Красные Скорпионы)",
    enCurse: "Purity of Gene-Seed (Red Scorpions)",
    hasActiveToggle: true,
    derived(_actor, _state, _chOv, out) {
      out.corruptionResistBonus = Math.max(out.corruptionResistBonus, 10);
      out.summaryChips.push("Чистота Геносемени (RS): +10 против Порчи и Мутаций, −10 соц. с мутантами");
    },
    testMods(_actor, _state, _chOv, { skillKey, charKey }) {
      const out = [];
      if (!skillKey && (charKey === "t" || charKey === "wp")) {
        out.push(_makeModRow("w6#curse#RS#purity", "Чистота Геносемени",
          "Чистота Геносемени (Красные Скорпионы): сопротивление Порче и Мутациям", { mod: 10, auto: false }));
      }
      if (SOCIAL_SKILLS.includes(skillKey)) {
        out.push(_makeModRow("w6#curse#RS#zeal", "Чистота Геносемени",
          "Красные Скорпионы: нетерпимость к мутантам, абхуманам и отклонениям от Кодекса", { mod: -10, auto: false }));
      }
      return out;
    },
    damageIn() {
      return { notes: ["Чистота Геносемени (Красные Скорпионы): +10 к сопротивлению Порче и Мутациям"] };
    }
  }),

  BR: Object.freeze({
    id: "BR",
    legion: "Кровавые Вороны",
    en: "Blood Ravens",
    curseName: "Тайна Истока / Психический Резонанс",
    enCurse: "Unknown Lineage / Psychic Resonance",
    hasActiveToggle: true,
    derived(_actor, state, _chOv, out) {
      out.summaryChips.push(
        state.active
          ? "Психический Резонанс (BR, активно): +10 Psyniscience, −10 W пси-перегрузка"
          : "Тайна Истока (BR): +10 Lore на поиск реликвий и утраченных знаний"
      );
    },
    testMods(_actor, state, _chOv, { skillKey, charKey }) {
      const out = [];
      if (skillKey === "forbiddenLore" || skillKey === "scholasticLore") {
        out.push(_makeModRow("w6#curse#BR#lore", "Тайна Истока",
          "Кровавые Вороны: поиск реликвий, архивов и тайных знаний", { mod: 10, auto: false }));
      }
      if (state.active && skillKey === "psyniscience") {
        out.push(_makeModRow("w6#curse#BR#psy", "Психический Резонанс",
          "Кровавые Вороны (активно): обострённое пси-восприятие", { mod: 10, auto: true }));
      }
      if (state.active && !skillKey && charKey === "wp") {
        out.push(_makeModRow("w6#curse#BR#strain", "Психический Резонанс",
          "Кровавые Вороны (активно): ментальная перегрузка от психического эха", { mod: -10, auto: true }));
      }
      return out;
    }
  }),

  GK: Object.freeze({
    id: "GK",
    legion: "Серые Рыцари",
    en: "Grey Knights",
    curseName: "Непорочное Семя Императора",
    enCurse: "The Emperor's Gift",
    hasActiveToggle: false,
    derived(_actor, _state, _chOv, out) {
      out.corruptionResistBonus = Math.max(out.corruptionResistBonus, 20);
      out.summaryChips.push("Непорочное Семя Императора (GK): +20 vs Порча/Мутации, −4 Страх демонов");
    },
    testMods(_actor, _state, _chOv, { skillKey, charKey }) {
      if (skillKey || (charKey !== "t" && charKey !== "wp")) return [];
      return [_makeModRow("w6#curse#GK#purity", "Непорочное Семя",
        "Серые Рыцари (GK): сопротивление Порче и Мутациям", { mod: 20, auto: false })];
    },
    damageIn(_actor, _state, _chOv, { isDaemon }) {
      if (!isDaemon) return null;
      return { fearReduce: 4, notes: ["Непорочное Семя Императора (GK): иммунитет к Страху демонов"] };
    }
  })
});

export function getLegionCurseSpec(legionId, chapterId = "") {
  const id = String(legionId || "").trim().toUpperCase();
  const base = LEGION_CURSE_SPECS[id] || null;
  const chKey = _norm(chapterId);
  const chapterOverride = (chKey && CHAPTER_CURSE_OVERRIDES[chKey] && (!id || CHAPTER_CURSE_OVERRIDES[chKey].legion === id))
    ? CHAPTER_CURSE_OVERRIDES[chKey]
    : null;
  if (!base) return null;
  return { spec: base, chapterOverride, legionMeta: LEGION_MIN[id] || null };
}

// ═════════════════════════════════════════════════════════════════════════════
// 2. ВЕЛИЗАРИЕВО ГОРНИЛО (PRIMARIS BELISARIAN FURNACE)
// ═════════════════════════════════════════════════════════════════════════════

function _hasBelisarianFurnace(actor) {
  if (!actor) return false;
  const sys = actor.system || {};
  const lost = Array.isArray(sys.geneSeed?.lost) ? sys.geneSeed.lost : [];
  if (lost.includes("belisarianFurnace")) return false;
  if (sys.race === "astartes" && sys.subrace === "primaris") return true;
  return _hasTrait(actor, /belisarian\s+furnace|велизариев[а-яё]*\s+горнил/);
}

function _belisarianQuality(actor, optQuality = "") {
  const raw = _norm(
    optQuality
    || _getFlag(actor, "belisarianQuality")
    || _actorItems(actor).find(i => i?.type === "trait" && /belisarian\s+furnace|велизариев[а-яё]*\s+горнил/.test(_norm(i.name)))?.system?.quality
    || "common"
  );
  if (raw === "poor" || raw === "good" || raw === "best") return raw;
  return "common";
}

/**
 * Проверка условий срабатывания и состояния «Велизариева Горнила» (Примарис).
 * При уроне, опускающем в Тяжело (≤ ⌊max/2⌋) или Критически (≤ 0 или critical > 0) раненое
 * состояние: даёт Regeneration (+T.b) и +5×T.b на тесты Регенерации, снижаясь на −2 / −10 за ход.
 * 1/столкновение (flags.warhammer-dbc.belisarianUsed).
 */
export function belisarianFurnaceCheck(actor, { woundsAfter, woundsMax, critical = 0, quality = "" } = {}) {
  const eligible = _hasBelisarianFurnace(actor);
  const tb = _charBonus(actor, "t");
  const q = _belisarianQuality(actor, quality);
  const used = Boolean(_getFlag(actor, "belisarianUsed"));
  const state = _getFlag(actor, "belisarianState") || null;
  const wMax = Number.isFinite(Number(woundsMax)) ? Number(woundsMax) : (Number(actor?.system?.wounds?.max) || 0);
  const wAfter = Number.isFinite(Number(woundsAfter)) ? Number(woundsAfter) : (Number(actor?.system?.wounds?.value) || 0);
  const critVal = Number.isFinite(Number(critical)) ? Number(critical) : (Number(actor?.system?.wounds?.critical) || 0);

  const isCritical = critVal > 0 || (wMax > 0 && wAfter <= 0);
  const isHeavyWound = wMax > 0 && wAfter <= Math.floor(wMax / 2);

  if (!eligible) {
    return {
      eligible: false, triggered: false, alreadyUsed: used, active: false, passive: false,
      isHeavyWound, isCritical, quality: q, tb, regen: 0, regenTestMod: 0,
      decayPerRound: { regen: 2, regenTestMod: 10 }, state: null, note: ""
    };
  }

  if (q === "best") {
    return {
      eligible: true, triggered: false, alreadyUsed: false, active: true, passive: true,
      isHeavyWound, isCritical, quality: "best", tb, regen: 5, regenTestMod: 30,
      decayPerRound: { regen: 0, regenTestMod: 0 }, state: { active: true, passive: true, regen: 5, regenTestMod: 30, quality: "best" },
      note: "Велизариево Горнило (Best.Q): пассивно Regeneration (+5) и +30 на тесты Регенерации."
    };
  }

  const goodPassive = q === "good" ? 30 : 0;

  if (state?.active) {
    const curRegen = Math.max(0, Number(state.regen) || 0);
    const curBurstMod = Math.max(0, Number(state.regenTestMod) || 0);
    const totalMod = curBurstMod + goodPassive;
    return {
      eligible: true, triggered: false, alreadyUsed: true, active: curRegen > 0, passive: false,
      isHeavyWound, isCritical, quality: q, tb, regen: curRegen, regenTestMod: totalMod,
      decayPerRound: { regen: 2, regenTestMod: 10 }, state,
      note: `Велизариево Горнило (активно): Regeneration (+${curRegen}), +${totalMod} к тесту Регенерации (−2 / −10 за ход).`
    };
  }

  const baseRegen = q === "poor" ? _halfUp(tb) : tb;
  const burstMod = q === "poor" ? tb * 2 : tb * 5;
  const baseMod = burstMod + goodPassive;
  const triggered = !used && (isHeavyWound || isCritical);

  return {
    eligible: true,
    triggered,
    alreadyUsed: used,
    active: false,
    passive: false,
    isHeavyWound,
    isCritical,
    quality: q,
    tb,
    regen: triggered ? baseRegen : 0,
    regenTestMod: triggered ? baseMod : goodPassive,
    decayPerRound: { regen: 2, regenTestMod: 10 },
    state: null,
    note: triggered
      ? `Велизариево Горнило готово к активации: Regeneration (+${baseRegen}) и +${baseMod} на тесты Регенерации (спад −2 / −10 в ход).`
      : (used
        ? "Велизариево Горнило в гибернации (уже сработало в этом столкновении)."
        : `Велизариево Горнило в режиме ожидания (активируется при ≤${Math.floor(wMax / 2)} Ран или Крите).`)
  };
}

async function _persistFlags(actor, patch) {
  if (!actor) return;
  if (typeof actor.update === "function") {
    await actor.update(patch);
    return;
  }
  actor.flags ??= {};
  actor.flags[NS] ??= {};
  for (const [k, v] of Object.entries(patch)) {
    const clean = k.replace(`flags.${NS}.`, "");
    if (clean.startsWith("-=")) delete actor.flags[NS][clean.slice(2)];
    else actor.flags[NS][clean] = v;
  }
}

/**
 * Активирует «Велизариево Горнило» на акторе: записывает belisarianUsed=true и belisarianState.
 */
export async function activateBelisarianFurnace(actor, opts = {}) {
  const check = belisarianFurnaceCheck(actor, opts);
  if (!check.eligible) return { activated: false, ...check };
  if (check.passive) return { activated: true, ...check };
  if (!opts.force && !check.triggered) return { activated: false, ...check };

  const tb = check.tb;
  const q = check.quality;
  const regen = q === "poor" ? _halfUp(tb) : tb;
  const burstMod = q === "poor" ? tb * 2 : tb * 5;
  const goodPassive = q === "good" ? 30 : 0;
  const regenTestMod = burstMod + goodPassive;
  const state = {
    active: true,
    regen,
    regenTestMod: burstMod,
    initialRegen: regen,
    initialTestMod: burstMod,
    roundsElapsed: 0,
    quality: q,
    tb
  };
  const patch = {
    [`flags.${NS}.belisarianUsed`]: true,
    [`flags.${NS}.belisarianState`]: state
  };
  await _persistFlags(actor, patch);
  return {
    activated: true,
    ...check,
    triggered: true,
    alreadyUsed: true,
    active: true,
    regen,
    regenTestMod,
    state,
    patch,
    note: `Велизариево Горнило активировано: Regeneration (+${regen}), +${regenTestMod} на тесты Регенерации (спад −2 / −10 каждый ход).`
  };
}

/**
 * Раундовый спад «Велизариева Горнила»: −2 к Regeneration и −10 к бонусу теста за ход.
 * При обнулении переходит в гибернацию (belisarianUsed остаётся true).
 */
export async function tickBelisarianFurnace(actor) {
  const st = _getFlag(actor, "belisarianState");
  if (!st || !st.active || st.passive) {
    return { active: Boolean(st?.passive), decayed: false, hibernated: false, state: st || null, note: "" };
  }
  const nextRegen = Math.max(0, (Number(st.regen) || 0) - 2);
  const stillActive = nextRegen > 0;
  const nextMod = stillActive ? Math.max(0, (Number(st.regenTestMod) || 0) - 10) : 0;
  const nextState = {
    ...st,
    active: stillActive,
    regen: nextRegen,
    regenTestMod: nextMod,
    roundsElapsed: (Number(st.roundsElapsed) || 0) + 1
  };
  await _persistFlags(actor, { [`flags.${NS}.belisarianState`]: nextState });
  const goodPassive = _belisarianQuality(actor, st.quality) === "good" ? 30 : 0;
  const effectiveMod = nextMod + goodPassive;
  const note = stillActive
    ? `Велизариево Горнило: спад до Regeneration (+${nextRegen}), +${effectiveMod} к тесту`
    : (goodPassive > 0
      ? `Велизариево Горнило перешло в гибернацию (Good.Q: пассивный +${goodPassive} к тестам Регенерации сохраняется)`
      : "Велизариево Горнило перешло в гибернацию");
  return {
    active: stillActive,
    decayed: true,
    hibernated: !stillActive,
    regen: nextRegen,
    regenTestMod: nextMod,
    state: nextState,
    note
  };
}

/** Сброс флага гибернации «Велизариева Горнила» между столкновениями / миссиями. */
export async function resetBelisarianFurnace(actor) {
  await _persistFlags(actor, {
    [`flags.${NS}.belisarianUsed`]: false,
    [`flags.${NS}.belisarianState`]: null
  });
  return { reset: true };
}

// ═════════════════════════════════════════════════════════════════════════════
// 3. СУБРАСЫ И РАСОВЫЕ ЧЕРТЫ (SUBRACE_WAVE6_SPECS)
// ═════════════════════════════════════════════════════════════════════════════

export const SUBRACE_WAVE6_SPECS = Object.freeze({
  // ── Субрасы ────────────────────────────────────────────────────────────────
  primaris: Object.freeze({
    id: "primaris",
    kind: "subrace",
    label: "Примарис",
    en: "Primaris Astartes",
    derived(actor, out) {
      const bf = belisarianFurnaceCheck(actor);
      out.belisarian = bf;
      if (bf.active && bf.regen > 0) {
        out.regen = Math.max(out.regen, bf.regen);
        out.summaryChips.push(`Велизариево Горнило: Regeneration (+${bf.regen}), +${bf.regenTestMod} тест Регенерации`);
      } else if (bf.eligible) {
        out.summaryChips.push(bf.alreadyUsed
          ? "Велизариево Горнило (гибернация)"
          : "Велизариево Горнило (готово при тяжёлом/крит. ранении)");
      }
    },
    testMods(actor, { skillKey, charKey }) {
      const out = [];
      const bf = belisarianFurnaceCheck(actor);
      if (!skillKey && charKey === "t" && bf.eligible && bf.regenTestMod > 0) {
        out.push(_makeModRow("w6#sub#primaris#furnace", "Велизариево Горнило",
          `Велизариево Горнило: тест Регенерации (Regen +${bf.regen})`, {
            mod: bf.regenTestMod, auto: bf.active || bf.passive
          }));
      }
      const sinewQ = _norm(_getFlag(actor, "sinewCoilsQuality") || "");
      if (skillKey === "athletics" && (sinewQ === "good" || sinewQ === "best")) {
        out.push(_makeModRow("w6#sub#primaris#sinew_ath", "Витые Жилы",
          `Витые Жилы (${sinewQ === "best" ? "Best.Q" : "Good.Q"}): +10 Athletics`, { mod: 10, auto: true }));
      }
      if (skillKey === "acrobatics" && sinewQ === "best") {
        out.push(_makeModRow("w6#sub#primaris#sinew_acr", "Витые Жилы",
          "Витые Жилы (Best.Q): +10 Acrobatics", { mod: 10, auto: true }));
      }
      return out;
    }
  }),

  mandrake: Object.freeze({
    id: "mandrake",
    kind: "subrace",
    label: "Мандрагора (Drasii / Житель Тьмы)",
    en: "Mandrake (Drasii)",
    derived(_actor, out) {
      out.fearImmune = true;
      out.coldAuraRange = Math.max(out.coldAuraRange, 16);
      out.painColdBonus = Math.max(out.painColdBonus || 0, 2);
      out.summaryChips.push("Drasii (Мандрагора): иммун. к Страху/Daemonic/From Beyond/Stuff of Nightmares, аура холода 16 м, +2 Боли");
    },
    testMods(_actor, { skillKey, charKey }) {
      const out = [];
      if (skillKey === "dodge" || skillKey === "stealth") {
        out.push(_makeModRow("w6#sub#mandrake#shadow", "Drasii / Житель Тьмы",
          "Drasii (в Слабом Свете или Тьме): +20 и Преимущество (+Incorporeal при успешном избегании)",
          { mod: 20, adv: true, auto: false }));
      }
      if (!skillKey && charKey === "t") {
        out.push(_makeModRow("w6#sub#mandrake#env", "Drasii / Житель Тьмы",
          "Drasii: иммунитет к холоду/вакууму, +30 против враждебной среды", { mod: 30, auto: false }));
      }
      if (SOCIAL_SKILLS.includes(skillKey)) {
        out.push(
          _makeModRow("w6#sub#mandrake#soc_dr", "Drasii / Житель Тьмы",
            "Drasii: общение с Друкхари (+10) / с Мандрагорами (+30)", { mod: 10, auto: false, group: "drasiiSocial" }),
          _makeModRow("w6#sub#mandrake#soc_mn", "Drasii / Житель Тьмы",
            "Drasii: общение с другими Мандрагорами", { mod: 30, auto: false, group: "drasiiSocial" })
        );
      }
      return out;
    },
    attackMods() {
      return {
        ignoreDaemonic: true,
        ignoreFromBeyond: true,
        ignoreStuffOfNightmares: true,
        notes: [
          "Drasii (Мандрагора): игнорирует Daemonic, Daemonic Presence, From Beyond и Stuff of Nightmares врага",
          "Drasii: аура холода 16 м (+2 Боли при усталости/уроне холодом цели рядом, 1/раунд); убийство даёт −1 Усталость, +1 Рану и заряд Губительного Пламени"
        ]
      };
    },
    damageIn(_actor, { damageType, subtype }) {
      const sub = _norm(subtype || "");
      const isCold = sub === "fr" || sub === "cold" || _norm(damageType).includes("cold") || _norm(damageType).includes("холод");
      return {
        fearReduce: 10,
        dmgReduce: isCold ? 99 : 0,
        notes: [
          "Drasii (Мандрагора): игнорирует Страх (включая сверхъестественный), Daemonic Presence, From Beyond и Stuff of Nightmares",
          ...(isCold ? ["Drasii: иммунитет к холоду и вакууму"] : [])
        ]
      };
    }
  }),

  discordant: Object.freeze({
    id: "discordant",
    kind: "subrace",
    label: "Дискордант",
    en: "Discordant",
    derived(actor, out) {
      const wb = _charBonus(actor, "wp");
      const range = wb * 3;
      out.haywireAuraRange = Math.max(out.haywireAuraRange, range);
      out.haywireIntensity = Math.max(out.haywireIntensity, wb);
      out.summaryChips.push(`Дискордант: аура Haywire ${range} м (W.b×3, инт. ${wb}), анти-машина`);
    },
    testMods(actor, { skillKey, charKey }) {
      const wb = _charBonus(actor, "wp");
      const out = [];
      if (skillKey === "techUse") {
        out.push(_makeModRow("w6#sub#discordant#tech", "Дискордант",
          `Аура Haywire (${wb * 3} м, инт. ${wb}): электроника и кибернетика рядом получают помехи и износ`,
          { mod: -20, auto: false }));
      }
      if (!skillKey && (charKey === "t" || charKey === "wp")) {
        out.push(_makeModRow("w6#sub#discordant#em", "Дискордант",
          "Дискордант: иммунитет к электромагнитным полям и эффектам Haywire", { mod: 20, auto: false }));
      }
      return out;
    },
    attackMods(actor, { targetIsMachine, targetIsVehicle }) {
      const wb = _charBonus(actor, "wp");
      if (targetIsMachine || targetIsVehicle) {
        const pen = Math.max(1, _halfUp(wb));
        return {
          hitMod: 10,
          pen,
          notes: [`Дискордант (аура Haywire ${wb * 3} м, инт. ${wb}): +10 попадание и +${pen} Pen против машин, кибернетики и техники`]
        };
      }
      return {
        notes: [`Дискордант: аура Haywire ${wb * 3} м (инт. ${wb}) подавляет технику и кибернетику`]
      };
    },
    damageIn(_actor, { subtype, fromHaywire }) {
      const sub = _norm(subtype || "");
      if (fromHaywire || sub === "el") {
        return { dmgReduce: 2, notes: ["Дискордант: иммунитет к ЭМ-полям и ослабление электрических/Haywire воздействий"] };
      }
      return null;
    }
  }),

  afriel: Object.freeze({
    id: "afriel",
    kind: "subrace",
    label: "Африэль",
    en: "Afriel Strain",
    derived(actor, out) {
      const chars = _getFlag(actor, "afrielFriendlyChars") ?? actor?.system?.afrielFriendlyChars ?? [];
      const skills = _getFlag(actor, "afrielFriendlySkills") ?? actor?.system?.afrielFriendlySkills ?? [];
      if (Array.isArray(chars)) {
        for (const c of chars.slice(0, 2)) {
          const k = _normStatKey(c);
          if (k && !out.friendlyChars.includes(k)) out.friendlyChars.push(k);
        }
      }
      if (Array.isArray(skills)) {
        for (const s of skills.slice(0, 3)) {
          const clean = String(s || "").trim();
          if (clean && !out.friendlySkills.includes(clean)) out.friendlySkills.push(clean);
        }
      }
      out.summaryChips.push("Африэль: 2 дружеств. хар-ки + 3 навыка; мрачный рок притягивает криты врагов");
    },
    testMods(_actor, { skillKey, charKey }) {
      if (skillKey || (charKey !== "ws" && charKey !== "bs")) return [];
      return [_makeModRow("w6#sub#afriel#strain", "Африэль",
        "Африэль (генетический чемпион): тактическое превосходство (внимание: вражеские криты чаще целятся в Африэля)",
        { mod: 5, auto: false })];
    }
  }),

  slaangor: Object.freeze({
    id: "slaangor",
    kind: "subrace",
    label: "Слаангор",
    en: "Slaangor",
    derived(actor, out) {
      const on = _subraceGiftActive(actor);
      out.summaryChips.push(on
        ? "Слаангор (Дар Излишеств активен): Клешня Deadly Natural Weapons (+2 Dmg, Razor Sharp, Tearing, Extreme 8)"
        : "Слаангор: Дар Излишеств (Клешня за ОБ), тест W+10 против искушения наслаждением");
    },
    testMods(_actor, { skillKey, charKey }) {
      if (skillKey || charKey !== "wp") return [];
      return [_makeModRow("w6#sub#slaangor#tempt", "Дар Излишеств",
        "Слаангор: сопротивление искушению немедленным наслаждением", { mod: 10, auto: false })];
    },
    attackMods(actor, { isMelee, weapon, unarmedAttack }) {
      if (!isMelee || !_subraceGiftActive(actor)) return null;
      const natural = _isNaturalOrUnarmed(weapon, { unarmedAttack }) || !weapon;
      if (!natural) return null;
      return {
        dmg: 2,
        pen: 2,
        props: [{ key: "tearing", rating: 0 }, { key: "razorSharp", rating: 0 }, { key: "extreme", rating: 8 }],
        notes: ["Дар Излишеств (Слаангор): Клешня (1d10+2 R, Deadly Natural Weapons, Extreme 8, Razor Sharp, Reinforced, Tearing)"]
      };
    }
  }),

  pestigor: Object.freeze({
    id: "pestigor",
    kind: "subrace",
    label: "Пестигор",
    en: "Pestigor",
    derived(actor, out) {
      const on = _subraceGiftActive(actor);
      out.summaryChips.push(on
        ? "Пестигор (Дар Тлена активен): Sturdy + Stuff of Nightmares"
        : "Пестигор: Дар Тлена (Sturdy + Stuff of Nightmares за ОБ), W+10 против лени");
    },
    testMods(actor, { skillKey, charKey }) {
      const out = [];
      if (!skillKey && charKey === "wp") {
        out.push(_makeModRow("w6#sub#pestigor#sloth", "Дар Тлена",
          "Пестигор: преодоление апатии и лени", { mod: 10, auto: false }));
      }
      if (_subraceGiftActive(actor) && (skillKey === "athletics" || (!skillKey && (charKey === "s" || charKey === "t")))) {
        out.push(_makeModRow("w6#sub#pestigor#sturdy", "Дар Тлена (Sturdy)",
          "Пестигор (Дар Тлена): Sturdy (+20 Захват/Оглушение, +30 отбрасывание)", { mod: 20, auto: false }));
      }
      return out;
    },
    damageIn(actor) {
      if (!_subraceGiftActive(actor)) return null;
      return { dmgReduce: 0, notes: ["Дар Тлена (Пестигор): активен Stuff of Nightmares (иммунитет к большинству критических эффектов)"] };
    }
  }),

  khorngor: Object.freeze({
    id: "khorngor",
    kind: "subrace",
    label: "Кхорнгор",
    en: "Khorngor",
    derived(actor, out) {
      const on = _subraceGiftActive(actor);
      out.summaryChips.push(on
        ? "Кхорнгор (Дар Гнева активен): Deadly Natural Weapons + Brutal Charge (+2)"
        : "Кхорнгор: Дар Гнева (Deadly Natural Weapons + Brutal Charge +2 за ОБ), W+10 при провокации");
    },
    testMods(_actor, { skillKey, charKey }) {
      if (skillKey || charKey !== "wp") return [];
      return [_makeModRow("w6#sub#khorngor#rage", "Дар Гнева",
        "Кхорнгор: при уроне/оскорблениях/угрозах тест W+10 или вход в Ярость", { mod: 10, auto: false })];
    },
    attackMods(actor, { isMelee, rofMode, weapon, unarmedAttack }) {
      if (!isMelee || !_subraceGiftActive(actor)) return null;
      const isCharge = rofMode === "charge";
      const natural = _isNaturalOrUnarmed(weapon, { unarmedAttack });
      if (!isCharge && !natural) return null;
      return {
        dmg: isCharge ? 2 : 0,
        notes: [
          ...(natural ? ["Дар Гнева (Кхорнгор): естественное оружие становится Deadly Natural Weapons"] : []),
          ...(isCharge ? ["Дар Гнева (Кхорнгор): Brutal Charge усилен на +2 Dmg при Натиске"] : [])
        ]
      };
    }
  }),

  tzaangor: Object.freeze({
    id: "tzaangor",
    kind: "subrace",
    label: "Тзаангор",
    en: "Tzaangor",
    derived(_actor, out) {
      out.summaryChips.push("Тзаангор: сняты Aversion to Order и Stepchildren of the Gods; путь Просветлённого");
    },
    testMods(_actor, { skillKey }) {
      if (skillKey === "psyniscience" || skillKey === "scholasticLore" || skillKey === "forbiddenLore") {
        return [_makeModRow("w6#sub#tzaangor#lore", "Тзаангор",
          "Тзаангор: сродство к оккультным знаниям и хитрости Тзинча", { mod: 5, auto: false })];
      }
      return [];
    }
  }),

  eldanar: Object.freeze({
    id: "eldanar",
    kind: "subrace",
    label: "Эльданар (Кровь Эльданеша)",
    en: "Eldanar (Blood of Eldanesh)",
    derived(actor, out) {
      const fChars = Array.isArray(actor?.system?.eldanarFriendlyChars) ? actor.system.eldanarFriendlyChars : [];
      const fSkills = Array.isArray(actor?.system?.eldanarFriendlySkills) ? actor.system.eldanarFriendlySkills : [];
      for (const c of fChars.slice(0, 3)) {
        const k = _normStatKey(c);
        if (k && !out.friendlyChars.includes(k)) out.friendlyChars.push(k);
      }
      for (const s of fSkills.slice(0, 6)) {
        const clean = String(s || "").trim();
        if (clean && !out.friendlySkills.includes(clean)) out.friendlySkills.push(clean);
      }
      out.corruptionResistBonus = Math.max(out.corruptionResistBonus, 20);
      out.summaryChips.push(`Кровь Эльданеша (Эльданар): ${out.friendlyChars.length}/3 хар-к, ${out.friendlySkills.length}/6 дружеств. навыков, защита от доп. Порчи`);
    },
    testMods(_actor, { skillKey }) {
      if (skillKey === "awareness" || skillKey === "psyniscience") {
        return [_makeModRow("w6#sub#eldanar#sense", "Кровь Эльданеша",
          "Эльданар: естественное чутьё на эльдарские артефакты и руины", { mod: 10, auto: false })];
      }
      return [];
    },
    damageIn() {
      return { notes: ["Кровь Эльданеша (Эльданар): не получает дополнительную Порчу от расы, Путей и иных источников"] };
    }
  }),

  grayman: Object.freeze({
    id: "grayman",
    kind: "subrace",
    label: "Серый Человек (Oteshii)",
    en: "Grayman (Oteshii)",
    derived(_actor, out) {
      out.fearImmune = true;
      out.summaryChips.push("Oteshii (Серый Человек): Fearless, Камуфляж (+10/+20/+30 Stealth), врожд. пси +1 бPR, Миролюбие (W−20 начать бой)");
    },
    testMods(actor, { skillKey, charKey }) {
      const out = [];
      const frenzied = Boolean(actor?.system?.conditions?.frenzied || actor?.system?.conditions?.frenzy);
      const frenzyAdd = frenzied ? 5 : 0;
      if (skillKey === "stealth") {
        out.push(
          _makeModRow("w6#sub#grayman#camo_bright", "Oteshii (Камуфляж)",
            `Камуфляж Oteshii (яркий свет): +${10 + frenzyAdd} Stealth (врагам −${20 + frenzyAdd} Awareness, −${10 + frenzyAdd} атаки)`,
            { mod: 10 + frenzyAdd, auto: true, group: "oteshiiCamo" }),
          _makeModRow("w6#sub#grayman#camo_dim", "Oteshii (Камуфляж)",
            `Камуфляж Oteshii (тусклый свет ×2): +${20 + frenzyAdd} Stealth (врагам −${40 + frenzyAdd} Awareness, −${20 + frenzyAdd} атаки)`,
            { mod: 20 + frenzyAdd, auto: false, group: "oteshiiCamo" }),
          _makeModRow("w6#sub#grayman#camo_dark", "Oteshii (Камуфляж)",
            `Камуфляж Oteshii (тьма ×3): +${30 + frenzyAdd} Stealth (врагам −${60 + frenzyAdd} Awareness, −${30 + frenzyAdd} атаки)`,
            { mod: 30 + frenzyAdd, auto: false, group: "oteshiiCamo" })
        );
      }
      if (skillKey === "psyniscience") {
        out.push(_makeModRow("w6#sub#grayman#psy", "Oteshii",
          "Oteshii: Psyniscience с ½ штрафов; врождённые Blur/Compel/Deja Vu/Invisibility (+1 бPR)",
          { mod: 0, auto: true, note: "½ штрафов к Psyniscience" }));
      }
      if (!skillKey && charKey === "wp") {
        out.push(_makeModRow("w6#sub#grayman#pacifism", "Oteshii (Миролюбие)",
          "Oteshii: миролюбие — тест W−20, чтобы начать бой первым", { mod: -20, auto: false }));
      }
      return out;
    },
    damageIn() {
      return { fearReduce: 10, notes: ["Oteshii (Серый Человек): Fearless; Камуфляж накладывает врагам −10/−20/−30 на атаки по нему"] };
    }
  }),

  // ── Расовые черты не-стандартных рас ───────────────────────────────────────
  ogryn: Object.freeze({
    id: "ogryn",
    kind: "race",
    label: "Огрин (Brute Physiology / BONE-Head)",
    en: "Ogryn",
    derived(_actor, out) {
      out.summaryChips.push("Огрин: авто-снятие Оглушения, иммун. к смерти от Кровотечения, −20 тонкая работа, BONE-Head");
    },
    testMods(_actor, { skillKey, charKey }) {
      const out = [];
      if (skillKey === "techUse" || skillKey === "security" || skillKey === "sleightOfHand" || skillKey === "medicae") {
        out.push(_makeModRow("w6#race#ogryn#fine", "Физиология Громилы",
          "Огрин: штраф −20 на тонкую манипуляцию", { mod: -20, auto: false }));
      }
      if (!skillKey && charKey === "int") {
        out.push(_makeModRow("w6#race#ogryn#bonehead", "КОСТеголов (BONE-Head)",
          "BONE-Head: любой тест I — минимум Полное действие и макс. 1 Успех (Haywire 3+: авто-провал)",
          { mod: 0, auto: true, note: "макс. 1 Успех на тестах I" }));
      }
      return out;
    },
    attackMods(_actor, { isMelee, weapon }) {
      if (!weapon) return null;
      const hay = _norm(`${weapon.name || ""} ${weapon.system?.special || ""}`);
      const isOgrynized = /ogryn|огрин|потрошител|ripper/.test(hay);
      if (isOgrynized) return null;
      return {
        notes: [isMelee
          ? "Физиология Громилы (Огрин): не-Ogrynized оружие — −10 (или 1d10 дубиной, поломка на 1–3)"
          : "Физиология Громилы (Огрин): не-Ogrynized стрелковое — −20 (нужно спилить скобу)"]
      };
    }
  }),

  ratling: Object.freeze({
    id: "ratling",
    kind: "race",
    label: "Ратлинг (Barefoot / Runt)",
    en: "Ratling",
    derived(_actor, out) {
      out.summaryChips.push("Ратлинг: Босоногий (+20 и переброс Stealth/Трудный ландшафт), Коротышка");
    },
    testMods(_actor, { skillKey }) {
      const out = [];
      if (skillKey === "stealth") {
        out.push(_makeModRow("w6#race#ratling#stealth", "Босоногий (Barefoot)",
          "Ратлинг (без обуви): бесшумное движение (+переброс)", { mod: 20, auto: false }));
      }
      if (skillKey === "acrobatics" || skillKey === "athletics") {
        out.push(_makeModRow("w6#race#ratling#terrain", "Босоногий (Barefoot)",
          "Ратлинг (без обуви): тесты Трудного Ландшафта (+переброс)", { mod: 20, auto: false }));
      }
      return out;
    }
  }),

  beastman: Object.freeze({
    id: "beastman",
    kind: "race",
    label: "Зверолюд (Cloven One / Aversion to Order)",
    en: "Beastman",
    derived(actor, out) {
      const isTzaangor = actor?.system?.subrace === "tzaangor";
      for (const t of ["Leap Up", "Jumper", "Preternatural Speed", "Sprint", "Tireless", "Steady Footwork"]) {
        if (!out.friendlyTalents.includes(t)) out.friendlyTalents.push(t);
      }
      out.summaryChips.push(isTzaangor
        ? "Зверолюд (Копытный): +20 Трудный ландшафт"
        : "Зверолюд: Копытный (+20 Трудный ландшафт), Отвращение к Порядку, Пасынки Богов");
    },
    testMods(_actor, { skillKey, charKey }) {
      if (skillKey === "athletics" || skillKey === "acrobatics" || (!skillKey && charKey === "ag")) {
        return [_makeModRow("w6#race#beastman#cloven", "Копытный (Cloven One)",
          "Зверолюд: тесты Трудного Ландшафта", { mod: 20, auto: false })];
      }
      return [];
    }
  }),

  yigori: Object.freeze({
    id: "yigori",
    kind: "race",
    label: "Йигори (Angel Hunters / Pack Consciousness)",
    en: "Yigori / New Men",
    derived(_actor, out) {
      out.summaryChips.push("Йигори: Охотники на Ангелов (переброс/раунд vs Астартес), Сознание Стаи (×2 Командование), Феромоны");
    },
    testMods(_actor, { skillKey, charKey }) {
      const out = [];
      if (skillKey === "command") {
        out.push(_makeModRow("w6#race#yigori#pack", "Сознание Стаи",
          "Йигори (Pack Consciousness): удваивает бонусы Командования в бою и всегда даёт все 3 эффекта КП (W высшего в стае)",
          { mod: 0, auto: true, note: "×2 бонусы Командования, все 3 эффекта КП" }));
      }
      if (skillKey === "dodge" || skillKey === "parry") {
        out.push(_makeModRow("w6#race#yigori#pack_evade", "Сознание Стаи",
          "Йигори: может брать Реакции членов стаи в 3 м на Уклонения", { mod: 0, auto: false, note: "Реакция стаи в 3 м" }));
      }
      if (skillKey === "medicae") {
        out.push(_makeModRow("w6#race#yigori#newmen", "Новые Люди",
          "Йигори: штрафы Medicae на пересадку и бионику вдвое меньше", { mod: 0, auto: false, note: "½ штрафов пересадки/бионики" }));
      }
      if (skillKey === "charm" || skillKey === "deceive" || skillKey === "inquiry") {
        out.push(
          _makeModRow("w6#race#yigori#phero", "Феромонные Железы",
            "Йигори: с людьми, вдыхающими феромоны", { mod: 10, auto: false, group: "yigoriPhero" }),
          _makeModRow("w6#race#yigori#phero_seduce", "Феромонные Железы",
            "Йигори: соблазнение противоположного пола (люди)", { mod: 30, auto: false, group: "yigoriPhero" })
        );
      }
      if (!skillKey && (charKey === "ws" || charKey === "bs" || charKey === "wp")) {
        out.push(_makeModRow("w6#race#yigori#angel", "Охотники на Ангелов",
          "Йигори (Angel Hunters, 1/Раунд): переброс любого теста против/от Космодесантника (делится со стаей в КП)",
          { mod: 0, auto: false, note: "переброс vs Астартес 1/Раунд" }));
      }
      return out;
    },
    attackMods(_actor, { targetIsAstartes }) {
      if (targetIsAstartes) {
        return {
          hitMod: 10,
          notes: ["Охотники на Ангелов (Йигори): 1/Раунд переброс любого теста против Астартес (+тактическое преимущество стаи)"]
        };
      }
      return {
        notes: ["Охотники на Ангелов (Йигори): 1/Раунд переброс против Астартес (делится в Командном Присутствии)"]
      };
    }
  }),

  naga: Object.freeze({
    id: "naga",
    kind: "race",
    label: "Нага (Constrictor / Adaptive Venom)",
    en: "Naga",
    derived(_actor, out) {
      out.summaryChips.push("Нага: Удав (+20 Athletics Захват хвостом, UnS 6), Адаптивная Отрава (Укус 1d10), иммун. к ядам");
    },
    testMods(_actor, { skillKey, charKey }) {
      const out = [];
      if (skillKey === "athletics") {
        out.push(_makeModRow("w6#race#naga#constrictor", "Удав (Constrictor)",
          "Нага: Захват и Борьба хвостом (хвост = пара рук с Unnatural S 6)", { mod: 20, auto: false }));
      }
      if (!skillKey && charKey === "t") {
        out.push(_makeModRow("w6#race#naga#phys", "Изуверская Физиология",
          "Нага: иммунитет к ядам, пост-эффектам и зависимости от наркотиков", { mod: 0, auto: true, note: "иммунитет к ядам и наркотикам" }));
      }
      if (SOCIAL_SKILLS.includes(skillKey)) {
        out.push(_makeModRow("w6#race#naga#vanity", "Безграничное Тщеславие",
          "Нага: −20 соц. взаимодействия со змееподобными; не получает бонусов Командования", { mod: -20, auto: false }));
      }
      return out;
    },
    attackMods(_actor, { isMelee, weapon }) {
      if (!isMelee) return null;
      if (_isBiteWeapon(weapon)) {
        return {
          dmg: 2,
          notes: ["Адаптивная Отрава (Нага): укус 1d10 вместо 1d5; за 1/3/5 ОБ превращает яд клыков в любой яд R2/R3/R4"]
        };
      }
      return { notes: ["Удав (Нага): хвост проводит Захват/Борьбу с Unnatural S (6) и +20 Athletics"] };
    }
  }),

  sslyth: Object.freeze({
    id: "sslyth",
    kind: "race",
    label: "Сслиты (Sslyth Physiology)",
    en: "Sslyth",
    derived(_actor, out) {
      out.summaryChips.push("Сслит: хвост (+30 Athletics Захват, UnS 6), +20 пси-защита/+40 индоктринация, −20 соц. с людьми");
    },
    testMods(_actor, { skillKey, charKey }) {
      const out = [];
      if (skillKey === "athletics") {
        out.push(_makeModRow("w6#race#sslyth#tail", "Физиология Сслита",
          "Сслит: Захват и Борьба хвостом (пара рук с Unnatural S 6)", { mod: 30, auto: false }));
      }
      if (!skillKey && charKey === "wp") {
        out.push(
          _makeModRow("w6#race#sslyth#psy", "Физиология Сслита",
            "Сслит: против психосил на разум (W.b перебросов/день)", { mod: 20, auto: false, group: "sslythMind" }),
          _makeModRow("w6#race#sslyth#hypno", "Физиология Сслита",
            "Сслит: против гипно-индоктринации и не-психического контроля", { mod: 40, auto: false, group: "sslythMind" })
        );
      }
      if (skillKey === "awareness") {
        out.push(_makeModRow("w6#race#sslyth#blood", "Физиология Сслита",
          "Сслит: Unnatural Senses (60) на кровь и раненых", { mod: 10, auto: false }));
      }
      if (SOCIAL_SKILLS.includes(skillKey)) {
        out.push(_makeModRow("w6#race#sslyth#nonimp", "Не Имперец",
          "Сслит: общение с людьми (−20 Сслиту, −40 людям)", { mod: -20, auto: false }));
      }
      return out;
    },
    damageIn(_actor, { fromPsy }) {
      if (!fromPsy) return null;
      return { psyResistBonus: 20, notes: ["Физиология Сслита: +20 против психосил на разум (+40 против индоктринации)"] };
    }
  }),

  halfEldar: Object.freeze({
    id: "halfEldar",
    kind: "race",
    label: "Полуэльдар (Cresldarten / Ishnivelehar)",
    en: "Half-Eldar",
    derived(_actor, out) {
      out.summaryChips.push("Полуэльдар (Cresldarten): тест A+20 на доп. Реакцию (до +2), чует псайкеров; Ishnivelehar (−10 при Хаосе, −20 vs Порча)");
    },
    testMods(_actor, { skillKey, charKey }) {
      const out = [];
      if (!skillKey && charKey === "ag") {
        out.push(_makeModRow("w6#race#halfEldar#react", "Cresldarten",
          "Полуэльдар (начало хода): тест A+20 ради доп. Реакции (копится до +2)", { mod: 20, auto: false }));
      }
      if (!skillKey && charKey === "wp") {
        out.push(
          _makeModRow("w6#race#halfEldar#chaos", "Ishnivelehar",
            "Полуэльдар: в месте действия Хаоса (−10 на все тесты)", { mod: -10, auto: false }),
          _makeModRow("w6#race#halfEldar#cor", "Ishnivelehar",
            "Полуэльдар: сопротивление Порче (+1d5 Порчи из всех источников)", { mod: -20, auto: false })
        );
      }
      if (SOCIAL_SKILLS.includes(skillKey)) {
        out.push(_makeModRow("w6#race#halfEldar#alien", "С Чужаком Ты Не Заговори",
          "Полуэльдар: общение с людьми (взаимный штраф −20)", { mod: -20, auto: false }));
      }
      return out;
    }
  }),

  squat: Object.freeze({
    id: "squat",
    kind: "race",
    label: "Скват (Clever Hands / Void in Veins)",
    en: "Squat",
    derived(_actor, out) {
      out.summaryChips.push("Скват: Умелые Руки (+15/+30 крафт/ремонт), Пустота в Венах (I и Преим. в невесомости), Кряжистый");
    },
    testMods(_actor, { skillKey, charKey }) {
      const out = [];
      if (skillKey === "techUse" || skillKey === "trade" || skillKey === "security") {
        out.push(
          _makeModRow("w6#race#squat#hands", "Умелые Руки (Clever Hands)",
            "Скват: тонкий крафт, ремонт и обслуживание", { mod: 15, auto: false, group: "squatHands" }),
          _makeModRow("w6#race#squat#hands_ext", "Умелые Руки (Clever Hands)",
            "Скват: экстремальный ремонт/расклин/взлом в бою или вакууме", { mod: 30, auto: false, group: "squatHands" })
        );
      }
      if (skillKey === "acrobatics" || skillKey === "operate" || (!skillKey && (charKey === "ag" || charKey === "int"))) {
        out.push(_makeModRow("w6#race#squat#void", "Пустота в Венах (Void in Veins)",
          "Скват (невесомость/микрогравитация): использует I вместо A с Преимуществом", { mod: 0, adv: true, auto: false }));
      }
      if (skillKey === "awareness") {
        out.push(_makeModRow("w6#race#squat#tread", "Надёжная Поступь",
          "Скват: тесты Трудного Ландшафта через Awareness (P) (3+ Успеха — без замедления)", { mod: 0, auto: false, note: "Трудный ландшафт через P" }));
      }
      if (skillKey === "athletics" || (!skillKey && (charKey === "s" || charKey === "t"))) {
        out.push(_makeModRow("w6#race#squat#sturdy", "Кряжистый (Sturdy)",
          "Скват: +20 против Захвата/Оглушения (+30 против сбивания и отбрасывания)", { mod: 20, auto: false }));
      }
      return out;
    },
    damageIn(_actor, { subtype }) {
      const sub = _norm(subtype || "");
      if (sub === "rad" || sub === "radiation") {
        return { dmgReduce: 3, notes: ["Крепкий как Камень (Скват): защита от радиации −3"] };
      }
      return null;
    }
  }),

  replicant: Object.freeze({
    id: "replicant",
    kind: "race",
    label: "Репликант (Enduring / Alchem Monster / Hypno-Scars)",
    en: "Replicant",
    derived(actor, out) {
      const unT = Math.max(4, _unnatural(actor, "t"));
      out.fatigueIgnoreThreshold = Math.max(out.fatigueIgnoreThreshold, unT);
      out.summaryChips.push(`Репликант: Стойкий (без штрафов Усталости до ${unT}), Гипно-Шрамы (Крит. провал I на 86+), Алхим. Чудовище`);
    },
    testMods(_actor, { skillKey, charKey }) {
      const out = [];
      if (!skillKey && charKey === "int") {
        out.push(_makeModRow("w6#race#replicant#hypno", "Гипно-Шрамы (Hypno-Scars)",
          "Репликант: Крит. Провал тестов I на 86+ (−10 к порогу; при Крит. Провале Ступор 1 Раунд)",
          { mod: 0, auto: true, note: "Крит. провал I на 86+" }));
      }
      if (!skillKey && (charKey === "t" || charKey === "wp")) {
        out.push(_makeModRow("w6#race#replicant#alchem", "Алхимическое Чудовище",
          "Репликант: удвоенная длительность ядов/наркотиков; переброс успешных тестов против ядов и Зависимости",
          { mod: 0, auto: false, note: "переброс успехов vs яды/Зависимость" }));
      }
      return out;
    }
  })
});

// ═════════════════════════════════════════════════════════════════════════════
// 4. БОЕВЫЕ ПРОИСХОЖДЕНИЯ (ORIGIN_WAVE6_SPECS) И ЗНАМЕНИЯ (LOYAL_OMEN_SPECS)
// ═════════════════════════════════════════════════════════════════════════════

export const ORIGIN_WAVE6_SPECS = Object.freeze({
  // ── Миры-Корабли Аэльдари (9) ──────────────────────────────────────────────
  saimHann: Object.freeze({
    id: "saimHann",
    group: "craftworld",
    label: "Мир-Корабль Сайм-Ханн",
    en: "Craftworld Saim-Hann",
    derived(_actor, out) {
      out.summaryChips.push("Сайм-Ханн: до 2 Избеганий против одной атаки (сумма Успехов, цена 1 Усталость)");
    },
    testMods(_actor, { skillKey }) {
      if (skillKey === "dodge" || skillKey === "parry" || skillKey === "operate") {
        return [_makeModRow("w6#orig#saimHann#doubleEvade", "Рейдеры Небес (Сайм-Ханн)",
          "Сайм-Ханн: второе Избегание / Вираж против той же атаки (складывает Успехи, цена — 1 Усталость)",
          { mod: 0, auto: false, note: "2-е Избегание за 1 Усталость" })];
      }
      return [];
    }
  }),

  kherIs: Object.freeze({
    id: "kherIs",
    group: "craftworld",
    label: "Мир-Корабль Кхер-Ис",
    en: "Craftworld Kher-Ys",
    derived(_actor, out) {
      out.summaryChips.push("Кхер-Ис: +30 vs психосилы Слаанеш; Свободная Атака при манифестации в рукопашной");
    },
    testMods(_actor, { skillKey, charKey }) {
      if (skillKey || charKey !== "wp") return [];
      return [_makeModRow("w6#orig#kherIs#slaanesh", "Любовь Обманчива (Кхер-Ис)",
        "Кхер-Ис: сопротивление психосилам Слаанеш (+Свободная Атака по псайкеру в рукопашной)",
        { mod: 30, auto: false })];
    },
    damageIn(_actor, { fromPsy, isSlaanesh }) {
      if (!fromPsy) return null;
      return {
        psyResistBonus: isSlaanesh === false ? 0 : 30,
        notes: ["Кхер-Ис: +30 на сопротивление психосилам Слаанеш (и Свободная Атака в радиусе ближнего боя)"]
      };
    }
  }),

  telennar: Object.freeze({
    id: "telennar",
    group: "craftworld",
    label: "Мир-Корабль Теленнар",
    en: "Craftworld Telennar",
    derived(actor, out) {
      const bonus = _corBonus(actor) * 3;
      out.summaryChips.push(`Теленнар: +${bonus} к стрелковым атакам (Cor.b×3)`);
    },
    testMods(actor, { skillKey, charKey }) {
      if (skillKey || charKey !== "bs") return [];
      const bonus = _corBonus(actor) * 3;
      return [_makeModRow("w6#orig#telennar#bs", "Тёмные Души (Теленнар)",
        `Теленнар: бонус к стрелковым атакам (+Cor.b×3 = +${bonus})`, { mod: bonus, auto: bonus > 0 })];
    },
    attackMods(actor, { isMelee }) {
      if (isMelee) return null;
      const bonus = _corBonus(actor) * 3;
      if (bonus <= 0) return { notes: ["Теленнар (Тёмные Души): +Cor.b×3 к стрелковым атакам"] };
      return {
        hitMod: bonus,
        notes: [`Теленнар (Тёмные Души): +${bonus} к стрелковым атакам (Cor.b×3)`]
      };
    }
  }),

  iyanden: Object.freeze({
    id: "iyanden",
    group: "craftworld",
    label: "Мир-Корабль Йанден",
    en: "Craftworld Iyanden",
    derived(_actor, out) {
      out.summaryChips.push("Йанден: +30 на ремонт и крафт психокостяной техники и конструктов");
    },
    testMods(_actor, { skillKey }) {
      if (skillKey === "techUse" || skillKey === "trade") {
        return [_makeModRow("w6#orig#iyanden#wraithbone", "Говорящие-С-Мёртвыми (Йанден)",
          "Йанден: ремонт и крафт психокостяной техники и конструктов", { mod: 30, auto: false })];
      }
      return [];
    }
  }),

  ultwe: Object.freeze({
    id: "ultwe",
    group: "craftworld",
    label: "Мир-Корабль Ультве",
    en: "Craftworld Ulthwe",
    derived(_actor, out) {
      if (!out.friendlyTalents.includes("Psy Rating")) out.friendlyTalents.push("Psy Rating");
      out.summaryChips.push("Ультве: Psy Rating всегда дружественен, доступ к Пути Видящего, +10 предвидение");
    },
    testMods(_actor, { skillKey }) {
      if (skillKey === "psyniscience") {
        return [_makeModRow("w6#orig#ultwe#seer", "Перекошенный Баланс (Ультве)",
          "Ультве: школа Провидцев и чтение нитей судьбы", { mod: 10, auto: false })];
      }
      return [];
    }
  }),

  bielTan: Object.freeze({
    id: "bielTan",
    group: "craftworld",
    label: "Мир-Корабль Биель-Тан",
    en: "Craftworld Biel-Tan",
    derived(_actor, out) {
      out.fearImmune = true;
      out.summaryChips.push("Биель-Тан: Fearless, Hatred (4), +10 ближний бой против Ненавистных, 3 Пути Воина");
    },
    attackMods(_actor, { isMelee }) {
      if (!isMelee) return null;
      return {
        notes: ["Биель-Тан (Раздробленные): Fearless и Hatred (4) — +10 WS в ближнем бою против Ненавистных"]
      };
    },
    damageIn() {
      return { fearReduce: 10, notes: ["Биель-Тан (Раздробленные): Бесстрашие (Fearless)"] };
    }
  }),

  alaitoc: Object.freeze({
    id: "alaitoc",
    group: "craftworld",
    label: "Мир-Корабль Алайток",
    en: "Craftworld Alaitoc",
    derived(_actor, out) {
      out.summaryChips.push("Алайток: Звёздные Странники (+10 Stealth/засада), Hatred (Некроны, Империум)");
    },
    testMods(_actor, { skillKey }) {
      if (skillKey === "stealth" || skillKey === "awareness") {
        return [_makeModRow("w6#orig#alaitoc#ranger", "Единство Перед Угрозой (Алайток)",
          "Алайток: полевая выучка Звёздных Странников", { mod: 10, auto: false })];
      }
      return [];
    },
    attackMods(_actor, { isMelee, targetIsNecron, targetIsImperial, fromAmbush }) {
      if (targetIsNecron || targetIsImperial) {
        return {
          hitMod: isMelee ? 10 : 0,
          notes: ["Алайток: Hatred (Некроны, Империум) — +10 WS ближний бой и стойкость в нуль-зонах"]
        };
      }
      if (fromAmbush) {
        return { hitMod: 5, notes: ["Алайток (Звёздные Странники): +5 к атаке из засады"] };
      }
      return null;
    }
  }),

  lugganath: Object.freeze({
    id: "lugganath",
    group: "craftworld",
    label: "Мир-Корабль Лугганат",
    en: "Craftworld Lugganath",
    derived(_actor, out) {
      out.summaryChips.push("Лугганат: игнорирует штрафы наркотиков и бионики, Hatred (Друкхари)");
    },
    testMods(_actor, { skillKey, charKey }) {
      if (skillKey || (charKey !== "t" && charKey !== "wp")) return [];
      return [_makeModRow("w6#orig#lugganath#drugs", "Корсарский Мир-Корабль (Лугганат)",
        "Лугганат: игнорирует штрафы от наркотиков и бионики", { mod: 0, auto: true, note: "игнор штрафов наркотиков/бионики" })];
    }
  }),

  imeLok: Object.freeze({
    id: "imeLok",
    group: "craftworld",
    label: "Мир-Корабль Име-Лок",
    en: "Craftworld Yme-Loc",
    derived(_actor, out) {
      out.summaryChips.push("Име-Лок: смена ремонта эльдарской техники ÷3 ▲, доступ к Пути Орлиных Пилотов");
    },
    testMods(_actor, { skillKey }) {
      if (skillKey === "techUse" || skillKey === "trade") {
        return [_makeModRow("w6#orig#imeLok#repair", "Повелители Техники (Име-Лок)",
          "Име-Лок: смены ремонта и починки эльдарской техники сокращены втрое (окр. ▲)", { mod: 10, auto: false })];
      }
      return [];
    }
  }),

  // ── Кабалы Друкхари (4) ────────────────────────────────────────────────────
  kab_chernogo_serdca: Object.freeze({
    id: "kab_chernogo_serdca",
    group: "kabal",
    label: "Кабал Чёрного Сердца",
    en: "Kabal of the Black Heart",
    derived(_actor, out) {
      out.summaryChips.push("Кабал Чёрного Сердца: +30 соц. в Коммораге, оружие Proven (2+Q), синергия с Культом Распри/Пророками Плоти");
    },
    testMods(_actor, { skillKey }) {
      const out = [];
      if (SOCIAL_SKILLS.includes(skillKey)) {
        out.push(_makeModRow("w6#orig#blackHeart#soc", "Кабал Чёрного Сердца",
          "Кабал Чёрного Сердца: против жителей Комморага (не Элита/Ковен) и сопротивление их соц. тестам",
          { mod: 30, auto: false }));
      }
      if (skillKey === "dodge" || skillKey === "parry") {
        out.push(_makeModRow("w6#orig#blackHeart#unseen", "Кабал Чёрного Сердца",
          "С Ковеном Пророков Плоти: избегание Незримых атак со штрафом −30 (−20 с Blind Fighting)",
          { mod: 0, auto: false, note: "Избегание Незримых −30/−20" }));
      }
      return out;
    },
    attackMods(_actor, { isMelee, weapon, rofMode, alliedWychCult }) {
      const qTier = _weaponQualityTier(weapon);
      const provenRating = 2 + qTier;
      const notes = [`Кабал Чёрного Сердца: оружие Кабала получает Proven (${provenRating})`];
      let hitMod = 0;
      if (!isMelee && alliedWychCult) {
        hitMod += 10;
        if (rofMode === "semi" || rofMode === "full" || rofMode === "suppress") hitMod += 10;
        notes.push(`Кабал Чёрного Сердца (прикрытие Культа Распри): +${hitMod} BS`);
      }
      return {
        hitMod,
        props: weapon ? [{ key: "proven", rating: provenRating }] : [],
        notes
      };
    }
  }),

  kab_osvezhevannogo_cherepa: Object.freeze({
    id: "kab_osvezhevannogo_cherepa",
    group: "kabal",
    label: "Кабал Освежёванного Черепа",
    en: "Kabal of the Flayed Skull",
    derived(_actor, out) {
      out.summaryChips.push("Кабал Освежёванного Черепа: +10 Command и при исполнении приказа, Преимущество на опознание техники");
    },
    testMods(_actor, { skillKey, charKey }) {
      const out = [];
      if (skillKey === "command") {
        out.push(_makeModRow("w6#orig#flayedSkull#cmd", "Кабал Освежёванного Черепа",
          "Владыки Войны Комморага: тесты Командования", { mod: 10, auto: true }));
      }
      if (!skillKey && (charKey === "ws" || charKey === "bs")) {
        out.push(_makeModRow("w6#orig#flayedSkull#order", "Кабал Освежёванного Черепа",
          "Владыки Войны Комморага: исполняя чужой боевой приказ", { mod: 10, auto: false }));
      }
      if (skillKey === "awareness" || skillKey === "commonLore" || skillKey === "forbiddenLore") {
        out.push(_makeModRow("w6#orig#flayedSkull#id", "Кабал Освежёванного Черепа",
          "Владыки Войны Комморага: опознание вражеского снаряжения и техники", { mod: 0, adv: true, auto: false }));
      }
      return out;
    },
    attackMods(_actor, { followingOrder }) {
      if (!followingOrder) return null;
      return { hitMod: 10, notes: ["Кабал Освежёванного Черепа: +10 к атаке при исполнении чужого приказа"] };
    }
  }),

  kab_umirayushchego_solnca: Object.freeze({
    id: "kab_umirayushchego_solnca",
    group: "kabal",
    label: "Кабал Умирающего Солнца",
    en: "Kabal of the Dying Sun",
    derived(_actor, out) {
      out.summaryChips.push("Кабал Умирающего Солнца: +½ WS.b/BS.b ▲ Dmg против целей ниже статусом или моложе 1000 лет");
    },
    attackMods(actor, { isMelee, lowerStatusTarget }) {
      const add = _halfUp(_charBonus(actor, isMelee ? "ws" : "bs"));
      if (lowerStatusTarget === false) return null;
      const active = lowerStatusTarget === true;
      return {
        dmg: active ? add : 0,
        notes: [`Кабал Умирающего Солнца (Презирающая Элита): +${add} Dmg (½${isMelee ? "WS.b" : "BS.b"} ▲) против целей ниже статусом или моложе 1000 лет`]
      };
    }
  }),

  kab_yadovitogo_yazyka: Object.freeze({
    id: "kab_yadovitogo_yazyka",
    group: "kabal",
    label: "Кабал Ядовитого Языка",
    en: "Kabal of the Poisoned Tongue",
    derived(_actor, out) {
      out.summaryChips.push("Кабал Ядовитого Языка: подделка вокс-/пси-сигналов, +10 Deceive/Tech-Use обмана, Hatred (Чёрное Сердце)");
    },
    testMods(_actor, { skillKey }) {
      if (skillKey === "deceive" || skillKey === "techUse") {
        return [_makeModRow("w6#orig#poisonedTongue#spoof", "Обманчивый Обман (Ядовитый Язык)",
          "Кабал Ядовитого Языка: подделка перехваченных вокс- и пси-сигналов", { mod: 10, auto: false })];
      }
      return [];
    }
  }),

  // ── Ковены Гемункулов (3) ──────────────────────────────────────────────────
  cov_izmenennyh: Object.freeze({
    id: "cov_izmenennyh",
    group: "coven",
    label: "Ковен Изменённых",
    en: "Coven of the Altered",
    derived(_actor, out) {
      out.summaryChips.push("Ковен Изменённых: Unnatural I (+6) для ядов, качество ядов +1, +40 крафт Машин Боли");
    },
    testMods(_actor, { skillKey }) {
      const out = [];
      if (skillKey === "trade" || skillKey === "scholasticLore" || skillKey === "medicae") {
        out.push(_makeModRow("w6#orig#altered#poison", "Ковен Изменённых",
          "Ковен Изменённых: изучение и крафт ядов (Unnatural I +6, качество ядов +1)", { mod: 0, deg: 6, auto: false }));
      }
      if (skillKey === "techUse" || skillKey === "trade") {
        out.push(_makeModRow("w6#orig#altered#engine", "Ковен Изменённых",
          "Ковен Изменённых: крафт Машин Боли", { mod: 40, auto: false }));
      }
      return out;
    }
  }),

  cov_prorokov_ploti: Object.freeze({
    id: "cov_prorokov_ploti",
    group: "coven",
    label: "Ковен Пророков Плоти",
    en: "Prophets of Flesh",
    derived(actor, out) {
      const ib = _charBonus(actor, "int");
      out.summaryChips.push(`Ковен Пророков Плоти: Прорицание через Interrogate(I) (бPR=${ib}, 1d10 R жертве, игнор нуль-полей/Феноменов)`);
    },
    testMods(actor, { skillKey }) {
      if (skillKey !== "interrogate") return [];
      const ib = _charBonus(actor, "int");
      return [_makeModRow("w6#orig#prophets#divine", "Владыки Плоти (Пророки Плоти)",
        `Пророки Плоти: манифестация Прорицания через Interrogate(I) с бPR ${ib} (без Феноменов/Прорывов, игнор нуль-полей)`,
        { mod: 0, auto: false, note: `Прорицание бPR=${ib}` })];
    }
  }),

  cov_temnogo_kredo: Object.freeze({
    id: "cov_temnogo_kredo",
    group: "coven",
    label: "Ковен Тёмного Кредо",
    en: "The Dark Creed",
    derived(actor, out) {
      const ib = _charBonus(actor, "int");
      out.summaryChips.push(`Ковен Тёмного Кредо: 1/Раунд за 5 ОБ Intimidate(I)−20 vs W+10 → 1d5+${ib} непогл. X в Голову`);
    },
    testMods(actor, { skillKey }) {
      if (skillKey !== "intimidate") return [];
      const ib = _charBonus(actor, "int");
      return [_makeModRow("w6#orig#darkCreed#terror", "Ковен Тёмного Кредо",
        `Устаревший Физический Вред (5 ОБ, полд.): Intimidate(I)−20 vs W+10 → 1d5+${ib} непогл. X в Голову (суицид = +6 ОБ)`,
        { mod: -20, auto: false })];
    }
  }),

  // ── Культы Ведьм (2) ───────────────────────────────────────────────────────
  wych_raspri: Object.freeze({
    id: "wych_raspri",
    group: "wychCult",
    label: "Культ Распри",
    en: "Cult of Strife",
    derived(actor, out) {
      const onStims = Boolean(_getFlag(actor, "combatStimsActive"));
      if (!onStims) {
        _addMap(out.charBonus, { ws: 2 });
        out.summaryChips.push("Культ Распри: Unnatural WS (+2) без боевых стимуляторов, +10 WS при прикрытии Чёрного Сердца");
      } else {
        out.summaryChips.push("Культ Распри (под стимуляторами): Unnatural WS (+2) приостановлен; иммун. к пост-эффектам комморитских наркотиков");
      }
    },
    testMods(_actor, { skillKey, charKey }) {
      if (!skillKey && charKey === "ws") {
        return [_makeModRow("w6#orig#strife#ally", "Культ Распри",
          "Культ Распри: при огневом прикрытии Кабала Чёрного Сердца", { mod: 10, auto: false })];
      }
      return [];
    },
    attackMods(_actor, { isMelee, alliedBlackHeart }) {
      if (!isMelee || !alliedBlackHeart) return null;
      return { hitMod: 10, notes: ["Культ Распри (прикрытие Кабала Чёрного Сердца): +10 WS в ближнем бою"] };
    }
  }),

  wych_krasnoy_skorbi: Object.freeze({
    id: "wych_krasnoy_skorbi",
    group: "wychCult",
    label: "Культ Красной Скорби",
    en: "Cult of the Red Grief",
    derived(_actor, out) {
      out.summaryChips.push("Культ Красной Скорби: Acrobatics−10 св. д. перескок между Разорителем и Скайбордом + Реакция на удар");
    },
    testMods(_actor, { skillKey }) {
      if (skillKey === "acrobatics") {
        return [_makeModRow("w6#orig#redGrief#vault", "Культ Красной Скорби",
          "Культ Красной Скорби (1/Раунд, св. д.): перескок между Разорителем и Скайбордом (+Реакция на рукопашную атаку)",
          { mod: -10, auto: false })];
      }
      return [];
    },
    attackMods(_actor, { isMelee }) {
      if (!isMelee) return null;
      return { notes: ["Культ Красной Скорби: при акробатическом перескоке между техникой можно нанести удар за Реакцию"] };
    }
  }),

  // ── Маски Арлекинов (8) ────────────────────────────────────────────────────
  frozenStars: Object.freeze({
    id: "frozenStars",
    group: "masque",
    label: "Маска Замёрзших Звёзд",
    en: "Masque of the Frozen Stars",
    derived(actor, out) {
      const role = _norm(actor?.system?.harlequinRoleMask || "");
      const roleNote = role === "light"
        ? "Свет: 1/бой бесплатное спасение от гибели без ОС"
        : role === "twilight"
          ? "Сумерки: психосилы игнорируют Blunted/Парий/Тень-в-Варпе"
          : (role === "dark" || role === "night")
            ? "Ночь: 1 ОС → +1d10 Dmg на попадание (до 3×)"
            : "Hatred (все не-Эльдар) + дар Роли Труппы";
      out.summaryChips.push(`Маска Замёрзших Звёзд: ${roleNote}`);
    },
    attackMods(actor, { isMelee, targetIsNonEldar, spendFateBonusDice }) {
      const role = _norm(actor?.system?.harlequinRoleMask || "");
      const dice = (role === "dark" || role === "night")
        ? Math.min(3, Math.max(0, Math.trunc(Number(spendFateBonusDice) || 0)))
        : 0;
      const hitMod = (isMelee && targetIsNonEldar) ? 10 : 0;
      const notes = [];
      if (hitMod) notes.push("Маска Замёрзших Звёзд: Hatred (все не-Эльдар) +10 WS");
      if (dice > 0) notes.push(`Маска Замёрзших Звёзд (Ночь): +${dice}d10 Dmg за Очки Судьбы`);
      else if (role === "dark" || role === "night") notes.push("Маска Замёрзших Звёзд (Ночь): за 1 ОС +1d10 Dmg (до 3×)");
      return (hitMod || dice || notes.length) ? { hitMod, bonusDice: dice, notes } : null;
    }
  }),

  hiddenPath: Object.freeze({
    id: "hiddenPath",
    group: "masque",
    label: "Маска Скрытого Пути",
    en: "Masque of the Hidden Path",
    derived(_actor, out) {
      out.summaryChips.push("Маска Скрытого Пути: всё оружие Hallucinogenic (0), +30 Deceive, +1d10 Dmg по доверяющему союзнику");
    },
    testMods(_actor, { skillKey }) {
      if (skillKey !== "deceive") return [];
      return [_makeModRow("w6#orig#hiddenPath#deceive", "Маска Скрытого Пути",
        "Манипуляторы Кулис: все тесты Deceive (эмоции и мысли нечитаемы)", { mod: 30, auto: true })];
    },
    attackMods(_actor, { betrayalTarget }) {
      const bonusDice = betrayalTarget ? 1 : 0;
      return {
        bonusDice,
        props: [{ key: "hallucinogenic", rating: 0 }],
        notes: [
          "Маска Скрытого Пути: всё оружие получает свойство Hallucinogenic (0)",
          ...(bonusDice ? ["Маска Скрытого Пути (предательство союзника, 1-й раунд): +1d10 Dmg"] : [])
        ]
      };
    }
  }),

  endlessDance: Object.freeze({
    id: "endlessDance",
    group: "masque",
    label: "Маска Танца Без Конца",
    en: "Masque of the Endless Dance",
    derived(_actor, out) {
      out.summaryChips.push("Маска Танца Без Конца: +2 ОС в Паутине, Hatred против не-эльдар в Паутине");
    },
    testMods(_actor, { skillKey }) {
      if (skillKey === "navigation") {
        return [_makeModRow("w6#orig#endlessDance#nav", "Дети Паутины",
          "Маска Танца Без Конца: кратчайшие маршруты Паутины", { mod: 20, auto: false })];
      }
      return [];
    },
    attackMods(_actor, { isMelee, inWebway, targetIsNonEldar }) {
      if (isMelee && inWebway && targetIsNonEldar) {
        return { hitMod: 10, notes: ["Маска Танца Без Конца: Hatred против вторгшихся в Паутину (+10 WS, +2 ОС)"] };
      }
      return inWebway ? { notes: ["Маска Танца Без Конца: в Паутине +2 Очка Судьбы"] } : null;
    }
  }),

  midnightSorrow: Object.freeze({
    id: "midnightSorrow",
    group: "masque",
    label: "Маска Полуночной Печали",
    en: "Masque of the Midnight Sorrow",
    derived(_actor, out) {
      out.summaryChips.push("Маска Полуночной Печали: Hatred (Хаос/Варп), запечатывание демонов в осколки Камней Душ");
    },
    testMods(_actor, { skillKey }) {
      if (skillKey === "trade") {
        return [_makeModRow("w6#orig#midnightSorrow#seal", "Маска Полуночной Печали",
          "Запечатывание демона в осколок Камня Душ: Trade(Dancer)(W)−30 vs W+10 (Высший −40)", { mod: -30, auto: false })];
      }
      return [];
    },
    attackMods(_actor, { isMelee, targetIsDaemon, targetIsChaos }) {
      if (isMelee && (targetIsDaemon || targetIsChaos)) {
        return { hitMod: 10, notes: ["Маска Полуночной Печали: Hatred (Хаос, Варп) — +10 WS в ближнем бою"] };
      }
      return null;
    }
  }),

  twistedPath: Object.freeze({
    id: "twistedPath",
    group: "masque",
    label: "Маска Искажённого Пути",
    en: "Masque of the Veiled / Twisted Path",
    derived(_actor, out) {
      // Unnatural Fel = ½ Unnatural Ag уже начисляется в modifiers.mjs — не дублируем!
      out.summaryChips.push("Маска Искажённого Пути: +20 соц. с не-Хаосом/Тиранидами/Некронами (кроме Астартес), Hatred (Тысяча Сынов)");
    },
    testMods(_actor, { skillKey }) {
      if (SOCIAL_SKILLS.includes(skillKey)) {
        return [_makeModRow("w6#orig#twistedPath#soc", "Друзья Каждого (Искажённый Путь)",
          "Маска Искажённого Пути: общение не с Хаосом/Тиранидами/Некронами/Астартес", { mod: 20, auto: false })];
      }
      return [];
    }
  }),

  sleepingShadow: Object.freeze({
    id: "sleepingShadow",
    group: "masque",
    label: "Маска Спящей Тени",
    en: "Masque of the Dreaming / Sleeping Shadow",
    derived(_actor, out) {
      out.summaryChips.push("Маска Спящей Тени: Hatred (Некроны, Механикум), саботаж технологий");
    },
    testMods(_actor, { skillKey }) {
      if (skillKey === "techUse" || skillKey === "security") {
        return [_makeModRow("w6#orig#sleepingShadow#sabotage", "Вечный Сон (Спящая Тень)",
          "Маска Спящей Тени: саботаж технологий Некронов и Империума", { mod: 10, auto: false })];
      }
      return [];
    },
    attackMods(_actor, { isMelee, targetIsNecron, targetIsMachine }) {
      if (isMelee && (targetIsNecron || targetIsMachine)) {
        return { hitMod: 10, notes: ["Маска Спящей Тени: Hatred (Некроны, Адептус Механикус) — +10 WS"] };
      }
      return null;
    }
  }),

  silentShroud: Object.freeze({
    id: "silentShroud",
    group: "masque",
    label: "Маска Безмолвного Покрова",
    en: "Masque of the Silent Shroud",
    derived(_actor, out) {
      out.summaryChips.push("Маска Безмолвного Покрова: полная бесшумность, невидимость техники для авгуров, телепатия Маски");
    },
    testMods(_actor, { skillKey }) {
      if (skillKey === "stealth") {
        return [_makeModRow("w6#orig#silentShroud#silent", "Призраки Тишины",
          "Маска Безмолвного Покрова: бесшумное движение и оружие, скрытность от авгуров пока молчит", { mod: 20, auto: true })];
      }
      return [];
    }
  }),

  reflectedSunset: Object.freeze({
    id: "reflectedSunset",
    group: "masque",
    label: "Маска Отражённого Заката",
    en: "Masque of the Reflected Sunset",
    derived(_actor, out) {
      out.summaryChips.push("Маска Отражённого Заката: против Слаанеш Trade(Dancer)−30 копит Успехи на тесты боя");
    },
    testMods(_actor, { skillKey }) {
      if (skillKey === "trade") {
        return [_makeModRow("w6#orig#reflectedSunset#dance", "Милосердие Князя Наслаждений",
          "Маска Отражённого Заката (против Слаанеш, начало хода): Trade(Dancer)−30 копит Успехи на бой", { mod: -30, auto: false })];
      }
      return [];
    }
  }),

  // ── Происхождения Лоялистов (все 10 из LOYALIST_ORIGINS) ───────────────────
  loyal_hive: Object.freeze({
    id: "loyal_hive",
    group: "loyalistOrigin",
    label: "Мир-Улей",
    en: "Hive World (Loyalist)",
    originRoll: 1,
    derived(_actor, out) {
      out.summaryChips.push("Дитя Шпилей (Мир-Улей): +10 Stealth/Awareness в толпе, руины подулья не Трудный ландшафт");
    },
    testMods(_actor, { skillKey, spec }) {
      const out = [];
      if (skillKey === "stealth" || skillKey === "awareness") {
        out.push(_makeModRow("w6#orig#loyal_hive#crowd", "Дитя Шпилей",
          "Мир-Улей: Скрытность и Бдительность в толпе", { mod: 10, auto: false }));
      }
      if ((skillKey === "commonLore" && (!spec || specialtyMatches(spec, "Underworld")))
        || (skillKey === "navigation" && (!spec || specialtyMatches(spec, "Surface")))) {
        out.push(_makeModRow("w6#orig#loyal_hive#lore", "Дитя Шпилей",
          "Мир-Улей: для городов-ульев", { mod: 10, auto: false }));
      }
      return out;
    }
  }),

  loyal_death: Object.freeze({
    id: "loyal_death",
    group: "loyalistOrigin",
    label: "Мир Смерти",
    en: "Death World (Loyalist)",
    originRoll: 2,
    derived(_actor, out) {
      out.summaryChips.push("Выживальщик (Мир Смерти): +10 против враждебной среды, −10 соц. в цивилизации (<1 мес.)");
    },
    testMods(_actor, { skillKey, charKey }) {
      const out = [];
      if (skillKey === "survival" || (!skillKey && charKey === "t")) {
        out.push(_makeModRow("w6#orig#loyal_death#env", "Выживальщик",
          "Мир Смерти: тесты против враждебной среды", { mod: 10, auto: false }));
      }
      if (SOCIAL_SKILLS.includes(skillKey)) {
        out.push(_makeModRow("w6#orig#loyal_death#soc", "Выживальщик",
          "Мир Смерти: в «цивилизованной» обстановке (первый месяц)", { mod: -10, auto: false }));
      }
      return out;
    }
  }),

  loyal_forge: Object.freeze({
    id: "loyal_forge",
    group: "loyalistOrigin",
    label: "Мир-Кузница",
    en: "Forge World (Loyalist)",
    originRoll: 3,
    derived(_actor, out) {
      out.summaryChips.push("Подданный Омниссии (Мир-Кузница): +10 Реквизиция у Механикус, понимает Бинарный Кант");
    },
    testMods(_actor, { skillKey, charKey }) {
      if (skillKey === "commerce" || (!skillKey && charKey === "inf")) {
        return [_makeModRow("w6#orig#loyal_forge#req", "Подданный Омниссии",
          "Мир-Кузница: Реквизиция у Адептус Механикус", { mod: 10, auto: false })];
      }
      return [];
    }
  }),

  loyal_shrine: Object.freeze({
    id: "loyal_shrine",
    group: "loyalistOrigin",
    label: "Мир-Храм",
    en: "Shrine World (Loyalist)",
    originRoll: 4,
    derived(_actor, out) {
      out.summaryChips.push("Взращённый в Вере (Мир-Храм): +10 против Страха демонов и колдовства, 1-е Чудо −100 XP");
    },
    testMods(_actor, { skillKey, charKey }) {
      if (skillKey || charKey !== "wp") return [];
      return [_makeModRow("w6#orig#loyal_shrine#fear", "Взращённый в Вере",
        "Мир-Храм: против Страха, вызванного демонами и колдовством", { mod: 10, auto: false })];
    },
    damageIn(_actor, { isDaemon, fromPsy }) {
      if (!isDaemon && !fromPsy) return null;
      return { notes: ["Взращённый в Вере (Мир-Храм): +10 к тестам против Страха демонов и колдовства"] };
    }
  }),

  loyal_feudal: Object.freeze({
    id: "loyal_feudal",
    group: "loyalistOrigin",
    label: "Феодальный Мир",
    en: "Feudal World (Loyalist)",
    originRoll: 5,
    derived(_actor, out) {
      out.summaryChips.push("Кровь и Сталь (Феодальный Мир): −10 сложная техника (кроме оружия) первые полгода");
    },
    testMods(_actor, { skillKey }) {
      if (skillKey === "techUse") {
        return [_makeModRow("w6#orig#loyal_feudal#tech", "Кровь и Сталь",
          "Феодальный Мир: сложная техника (кроме оружия) первые полгода", { mod: -10, auto: false })];
      }
      return [];
    }
  }),

  loyal_voidborn: Object.freeze({
    id: "loyal_voidborn",
    group: "loyalistOrigin",
    label: "Рождённый в Пустоте",
    en: "Voidborn (Loyalist)",
    originRoll: 6,
    derived(_actor, out) {
      out.summaryChips.push("Пустотная Выучка: I вместо A с Преимуществом в невесомости, −5 соц. с планетниками");
    },
    testMods(actor, { skillKey, charKey, spec }) {
      const out = [];
      if (skillKey === "acrobatics" || (!skillKey && (charKey === "ag" || charKey === "int"))) {
        out.push(_makeModRow("w6#orig#loyal_voidborn#zerog", "Пустотная Выучка",
          "Рождённый в Пустоте: в невесомости использует I вместо A и получает Преимущество",
          { mod: 0, adv: true, auto: false }));
      }
      if ((skillKey === "navigation" && (!spec || specialtyMatches(spec, "Stellar")))
        || (skillKey === "operate" && (!spec || specialtyMatches(spec, "Voidship")))) {
        if (_hasTrait(actor, /хозяин\s+палуб|master\s+of\s+the\s+decks/)) {
          out.push(_makeModRow("w6#orig#loyal_voidborn#decks", "Пустотная Выучка (Хозяин Палуб)",
            "Рождённый в Пустоте + Хозяин Палуб: Звёздная Навигация / Управление (Космос)", { mod: 10, auto: true }));
        }
      }
      if (SOCIAL_SKILLS.includes(skillKey)) {
        out.push(_makeModRow("w6#orig#loyal_voidborn#soc", "Пустотная Выучка",
          "Рождённый в Пустоте: социальные тесты с «планетниками»", { mod: -5, auto: false }));
      }
      return out;
    }
  }),

  loyal_fortress: Object.freeze({
    id: "loyal_fortress",
    group: "loyalistOrigin",
    label: "Мир-Крепость",
    en: "Fortress World (Loyalist)",
    originRoll: 7,
    derived(_actor, out) {
      out.summaryChips.push("Врата Ада (Мир-Крепость): +10 Мораль против Хаоса, Hatred (Хаос)");
    },
    testMods(_actor, { skillKey, charKey }) {
      if (skillKey || charKey !== "wp") return [];
      return [_makeModRow("w6#orig#loyal_fortress#morale", "Врата Ада",
        "Мир-Крепость: тесты Морали против сил Хаоса", { mod: 10, auto: false })];
    },
    attackMods(_actor, { isMelee, targetIsChaos, targetIsDaemon }) {
      if (isMelee && (targetIsChaos || targetIsDaemon)) {
        return { hitMod: 10, notes: ["Врата Ада (Мир-Крепость): Hatred (Хаос) +10 WS"] };
      }
      return null;
    }
  }),

  loyal_agri: Object.freeze({
    id: "loyal_agri",
    group: "loyalistOrigin",
    label: "Аграрный Мир",
    en: "Agri-World (Loyalist)",
    originRoll: 8,
    derived(_actor, out) {
      out.summaryChips.push("Земля и Труд (Аграрный Мир): выносливость к тяжёлому труду (+10 T от усталости/голода)");
    },
    testMods(_actor, { skillKey, charKey }) {
      if (skillKey || charKey !== "t") return [];
      return [_makeModRow("w6#orig#loyal_agri#toil", "Земля и Труд",
        "Аграрный Мир: тяжёлый физический труд и неприхотливость в пище", { mod: 10, auto: false })];
    }
  }),

  loyal_schola: Object.freeze({
    id: "loyal_schola",
    group: "loyalistOrigin",
    label: "Схола Прогениум",
    en: "Schola Progenium (Loyalist)",
    originRoll: 9,
    derived(_actor, out) {
      out.summaryChips.push("Сирота Империума (Схола Прогениум): выправка Схолы, Hatred (Ксеносы/Еретики/Мутанты)");
    },
    testMods(_actor, { skillKey, charKey }) {
      if (skillKey || charKey !== "wp") return [];
      return [_makeModRow("w6#orig#loyal_schola#discipline", "Сирота Империума",
        "Схола Прогениум: имперская выучка против запугивания и слома воли", { mod: 5, auto: false })];
    }
  }),

  loyal_imperial: Object.freeze({
    id: "loyal_imperial",
    group: "loyalistOrigin",
    label: "Имперский Мир",
    en: "Imperial World (Loyalist)",
    originRoll: 10,
    derived(_actor, out) {
      out.summaryChips.push("Обычный Подданный (Имперский Мир): без штрафов к соц. тестам в любой имперской среде");
    },
    testMods(_actor, { skillKey }) {
      if (SOCIAL_SKILLS.includes(skillKey)) {
        return [_makeModRow("w6#orig#loyal_imperial#soc", "Обычный Подданный",
          "Имперский Мир: не получает средовых штрафов в любой имперской среде",
          { mod: 0, auto: true, note: "без штрафов в имперской среде" })];
      }
      return [];
    }
  }),
  ...ORIGIN_WAVE8_EXTRA_SPECS
});

export const ORIGIN_WAVE6_ALIASES = Object.freeze({
  ulthwe: "ultwe",
  ymeloc: "imeLok",
  "yme-loc": "imeLok",
  kab_otravlennogo_yazyka: "kab_yadovitogo_yazyka",
  cult_razdora: "wych_raspri",
  cult_krasnoy_skorbi: "wych_krasnoy_skorbi",
  veiledpath: "twistedPath",
  dreamingshadow: "sleepingShadow",
  // Русские названия LOYALIST_ORIGINS
  "мир-улей": "loyal_hive",
  "мир смерти": "loyal_death",
  "мир-кузница": "loyal_forge",
  "мир-храм": "loyal_shrine",
  "феодальный мир": "loyal_feudal",
  "рожденный в пустоте": "loyal_voidborn",
  "мир-крепость": "loyal_fortress",
  "аграрный мир": "loyal_agri",
  "схола прогениум": "loyal_schola",
  "имперский мир": "loyal_imperial"
});

export function getOriginWave6Spec(idOrName) {
  if (!idOrName) return null;
  const raw = String(idOrName).trim();
  if (ORIGIN_WAVE6_SPECS[raw]) return ORIGIN_WAVE6_SPECS[raw];
  const low = _norm(raw);
  const aliased = ORIGIN_WAVE6_ALIASES[low] || ORIGIN_WAVE6_ALIASES[raw];
  if (aliased && ORIGIN_WAVE6_SPECS[aliased]) return ORIGIN_WAVE6_SPECS[aliased];
  for (const spec of Object.values(ORIGIN_WAVE6_SPECS)) {
    if (_norm(spec.id) === low || _norm(spec.label) === low || _norm(spec.en) === low) return spec;
  }
  // Резервный поиск по LOYALIST_ORIGINS (на случай передачи номера roll 1..10)
  const rollNum = Number(raw);
  if (Number.isInteger(rollNum) && rollNum >= 1 && rollNum <= LOYALIST_ORIGINS.length) {
    const lo = LOYALIST_ORIGINS.find(o => o.roll === rollNum);
    if (lo) {
      const k = ORIGIN_WAVE6_ALIASES[_norm(lo.name)];
      if (k && ORIGIN_WAVE6_SPECS[k]) return ORIGIN_WAVE6_SPECS[k];
    }
  }
  return null;
}

// ── Пассивные эффекты Знамений Добродетелей (loyalOmen, Книга Трона гл. I) ──
export const LOYAL_OMEN_SPECS = Object.freeze({
  valour: Object.freeze({
    id: "valour",
    label: "Знамение Доблести",
    en: "Omen of Valour",
    derived(_actor, out) {
      out.summaryChips.push("Знамение Доблести: Ярость св. д., игнор боевого ландшафта (тел/обломков), +10 выход из Ярости после боя");
    },
    testMods(_actor, { skillKey, charKey }) {
      if (skillKey || charKey !== "wp") return [];
      return [_makeModRow("w6#omen#valour#frenzy", "Знамение Доблести",
        "Знамение Доблести: выход из Ярости после завершения боя (+10; в бою W+0; вход в Ярость св. д.)",
        { mod: 10, auto: false })];
    }
  }),

  insight: Object.freeze({
    id: "insight",
    label: "Знамение Прозрения",
    en: "Omen of Insight",
    derived(_actor, out) {
      out.summaryChips.push("Знамение Прозрения: Преимущество на встречные Scrutiny/Psyniscience, врагам −10 Deceive");
    },
    testMods(_actor, { skillKey }) {
      if (skillKey === "scrutiny" || skillKey === "psyniscience") {
        return [_makeModRow(`w6#omen#insight#${skillKey}`, "Знамение Прозрения",
          "Знамение Прозрения: встречный тест с Преимуществом (вражеский Deceive −10)",
          { mod: 0, adv: true, auto: false })];
      }
      return [];
    }
  }),

  perfection: Object.freeze({
    id: "perfection",
    label: "Знамение Чистоты",
    en: "Omen of Perfection",
    derived(_actor, out) {
      out.summaryChips.push("Знамение Чистоты: иммунитет к пыткам (без урона W), +20 против Индоктринации и контроля разума");
    },
    testMods(_actor, { skillKey, charKey }) {
      if (skillKey || charKey !== "wp") return [];
      return [_makeModRow("w6#omen#perfection#mind", "Знамение Чистоты",
        "Знамение Чистоты: против Индоктринации и контроля разума (иммунитет к пыткам без урона W)",
        { mod: 20, auto: false })];
    },
    damageIn(_actor, { fromPsy, isMindControl }) {
      if (!fromPsy && !isMindControl) return null;
      return {
        psyResistBonus: 20,
        notes: ["Знамение Чистоты: +20 против Индоктринации и контроля разума; иммунитет к пыткам (без урона W)"]
      };
    }
  }),

  fortitude: Object.freeze({
    id: "fortitude",
    label: "Знамение Стойкости",
    en: "Omen of Fortitude",
    derived(_actor, out) {
      out.summaryChips.push("Знамение Стойкости: иммун. к обычным болезням, +20 vs варп-болезни/яды/Усталость, без Оглушения/Кровотечения при >−5");
    },
    testMods(_actor, { skillKey, charKey }) {
      if (skillKey || charKey !== "t") return [];
      return [_makeModRow("w6#omen#fortitude#resist", "Знамение Стойкости",
        "Знамение Стойкости: против варп-болезней, ядов и Усталости (иммунитет к обычным болезням)",
        { mod: 20, auto: false })];
    }
  })
});

// ── Разрешение активных сущностей на акторе ──────────────────────────────────

function _resolveActorCurse(actor) {
  const sys = actor?.system || {};
  if (sys.race !== "astartes") return null;
  const legId = String(sys.geneSeed?.legion || sys.legion || "").trim().toUpperCase();
  if (!legId) return null;
  const found = getLegionCurseSpec(legId, sys.geneSeed?.chapter || sys.chapter || "");
  if (!found) return null;
  const state = _readCurseState(actor);
  return { ...found, state };
}

function _resolveActorSubraceAndRace(actor) {
  const sys = actor?.system || {};
  const subKey = String(sys.subrace || "").trim();
  const raceKey = String(sys.race || "").trim();
  const subSpec = (subKey && SUBRACE_WAVE6_SPECS[subKey]) ? SUBRACE_WAVE6_SPECS[subKey] : null;
  // Серый Человек заменяет все расовые черты Полуэльдара на Oteshii (races.mjs removesTraits).
  const suppressBaseRace = subKey === "grayman" && raceKey === "halfEldar";
  const raceSpec = (!suppressBaseRace && raceKey && raceKey !== subKey && SUBRACE_WAVE6_SPECS[raceKey])
    ? SUBRACE_WAVE6_SPECS[raceKey]
    : null;
  // Поддержка явной черты Велизариева Горнила или Drasii (напр. район Элиндрах без субрасы Мандрагора)
  const extra = [];
  if (!subSpec && _hasBelisarianFurnace(actor)) extra.push(SUBRACE_WAVE6_SPECS.primaris);
  if (subKey !== "mandrake" && _hasTrait(actor, /drasii|житель\s+тьмы/)) extra.push(SUBRACE_WAVE6_SPECS.mandrake);
  return { subSpec, raceSpec, extra };
}

function _resolveActorOrigin(actor) {
  const sys = actor?.system || {};
  const candidates = [
    sys.world,
    sys.band,
    sys.drukhariFaction,
    sys.harlequinMasque,
    sys.loyalOrigin
  ];
  for (const c of candidates) {
    const spec = getOriginWave6Spec(c);
    if (spec) return spec;
  }
  return null;
}

function _resolveActorOmen(actor) {
  if (!actor) return null;
  const cor = Number(actor.system?.corruption?.value) || 0;
  if (cor > 20 || _getFlag(actor, "omenFrozen")) return null;
  for (const it of _actorItems(actor)) {
    if (!it || it.type !== "trait" || it.system?.disabled) continue;
    const fk = typeof it.getFlag === "function" ? it.getFlag(NS, "loyalOmen") : it.flags?.[NS]?.loyalOmen;
    if (fk && LOYAL_OMEN_SPECS[fk]) return LOYAL_OMEN_SPECS[fk];
    const nm = _norm(it.name);
    if (nm.includes("знамение доблести") || nm.includes("omen of valour")) return LOYAL_OMEN_SPECS.valour;
    if (nm.includes("знамение прозрения") || nm.includes("omen of insight")) return LOYAL_OMEN_SPECS.insight;
    if (nm.includes("знамение чистоты") || nm.includes("omen of perfection")) return LOYAL_OMEN_SPECS.perfection;
    if (nm.includes("знамение стойкости") || nm.includes("omen of fortitude")) return LOYAL_OMEN_SPECS.fortitude;
  }
  const actorOmenFlag = _getFlag(actor, "loyalOmen");
  if (actorOmenFlag && LOYAL_OMEN_SPECS[actorOmenFlag]) return LOYAL_OMEN_SPECS[actorOmenFlag];
  return null;
}

// ═════════════════════════════════════════════════════════════════════════════
// 5. ЕДИНЫЙ ЧИСТЫЙ L1 РАНТАЙМ-API ВОЛНЫ 6A
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Сводка производных эффектов Волны 6A (Проклятья Легионов, Субрасы/Расы, Происхождения, Знамения).
 */
export function resolveWave6CursesSubracesOrigins(actor) {
  const out = {
    curse: null,
    subrace: null,
    raceSpec: null,
    origin: null,
    omen: null,
    initMod: 0,
    speedMod: 0,
    woundsBonus: 0,
    psyRatingBonus: 0,
    reactionsMod: 0,
    charBonus: {},
    charValueBonus: {},
    fearImmune: false,
    fearDelta: 0,
    regen: 0,
    haywireAuraRange: 0,
    haywireIntensity: 0,
    coldAuraRange: 0,
    painColdBonus: 0,
    corruptionResistBonus: 0,
    fatigueIgnoreThreshold: 0,
    friendlyChars: [],
    friendlySkills: [],
    friendlyTalents: [],
    belisarian: null,
    summaryChips: []
  };
  if (!actor) return out;

  const curseCtx = _resolveActorCurse(actor);
  if (curseCtx) {
    const { spec, chapterOverride, state } = curseCtx;
    out.curse = {
      id: spec.id,
      legion: spec.legion,
      name: chapterOverride?.name || spec.curseName,
      active: state.active,
      stage: state.stage,
      mode: state.mode,
      cured: Boolean(chapterOverride?.cured)
    };
    if (typeof spec.derived === "function") spec.derived(actor, state, chapterOverride, out);
    if (typeof chapterOverride?.derived === "function") chapterOverride.derived(actor, state, out);
  }

  const { subSpec, raceSpec, extra } = _resolveActorSubraceAndRace(actor);
  if (subSpec) {
    out.subrace = { id: subSpec.id, kind: subSpec.kind, label: subSpec.label };
    if (typeof subSpec.derived === "function") subSpec.derived(actor, out);
  }
  if (raceSpec) {
    out.raceSpec = { id: raceSpec.id, kind: raceSpec.kind, label: raceSpec.label };
    if (!out.subrace) out.subrace = out.raceSpec;
    if (typeof raceSpec.derived === "function") raceSpec.derived(actor, out);
  }
  for (const ex of extra) {
    if (!out.subrace) out.subrace = { id: ex.id, kind: ex.kind, label: ex.label };
    if (typeof ex.derived === "function") ex.derived(actor, out);
  }

  const originSpec = _resolveActorOrigin(actor);
  if (originSpec) {
    out.origin = { id: originSpec.id, group: originSpec.group, label: originSpec.label };
    if (typeof originSpec.derived === "function") originSpec.derived(actor, out);
  }

  const omenSpec = _resolveActorOmen(actor);
  if (omenSpec) {
    out.omen = { id: omenSpec.id, label: omenSpec.label };
    if (typeof omenSpec.derived === "function") omenSpec.derived(actor, out);
  }

  return out;
}

/**
 * Модификаторы окна теста навыка/характеристики (точный формат talentTestMods).
 * @returns {Array<{ key, talent, label, mod, adv, dis, deg, degX2, auto, group, note }>}
 */
export function wave6TestMods(actor, { skillKey = "", charKey = "", spec = "" } = {}) {
  if (!actor || (!skillKey && !charKey)) return [];
  const out = [];
  const seen = new Set();
  const push = (rows) => {
    if (!Array.isArray(rows)) return;
    for (const r of rows) {
      if (!r || seen.has(r.key)) continue;
      seen.add(r.key);
      out.push(r);
    }
  };
  const ctx = { skillKey, charKey, spec };

  const curseCtx = _resolveActorCurse(actor);
  if (curseCtx?.spec?.testMods) {
    push(curseCtx.spec.testMods(actor, curseCtx.state, curseCtx.chapterOverride, ctx));
  }
  if (typeof curseCtx?.chapterOverride?.testMods === "function") {
    push(curseCtx.chapterOverride.testMods(actor, curseCtx.state, ctx));
  }

  const { subSpec, raceSpec, extra } = _resolveActorSubraceAndRace(actor);
  for (const s of [subSpec, raceSpec, ...extra]) {
    if (s?.testMods) push(s.testMods(actor, ctx));
  }

  const originSpec = _resolveActorOrigin(actor);
  if (originSpec?.testMods) push(originSpec.testMods(actor, ctx));

  const omenSpec = _resolveActorOmen(actor);
  if (omenSpec?.testMods) push(omenSpec.testMods(actor, ctx));

  return out;
}

/**
 * Боевые модификаторы атаки Волны 6A.
 * @returns {{ hitMod, dmg, pen, bonusDice, critBonus, ignoreDaemonic, ignoreFromBeyond, ignoreStuffOfNightmares, props, notes }}
 */
export function wave6AttackMods(actor, opts = {}) {
  const res = {
    hitMod: 0,
    dmg: 0,
    pen: 0,
    bonusDice: 0,
    critBonus: 0,
    ignoreDaemonic: false,
    ignoreFromBeyond: false,
    ignoreStuffOfNightmares: false,
    props: [],
    notes: []
  };
  if (!actor) return res;

  const ctx = {
    isMelee: Boolean(opts.isMelee),
    weapon: opts.weapon || null,
    rofMode: _norm(opts.rofMode || ""),
    unarmedAttack: Boolean(opts.unarmedAttack),
    fromAmbush: Boolean(opts.fromAmbush),
    targetIsAstartes: Boolean(opts.targetIsAstartes),
    targetIsMachine: Boolean(opts.targetIsMachine),
    targetIsVehicle: Boolean(opts.targetIsVehicle),
    targetIsDaemon: Boolean(opts.targetIsDaemon),
    targetIsChaos: Boolean(opts.targetIsChaos),
    targetIsNecron: Boolean(opts.targetIsNecron),
    targetIsImperial: Boolean(opts.targetIsImperial),
    targetIsNonEldar: Boolean(opts.targetIsNonEldar),
    lowerStatusTarget: opts.lowerStatusTarget,
    alliedWychCult: Boolean(opts.alliedWychCult),
    alliedBlackHeart: Boolean(opts.alliedBlackHeart),
    followingOrder: Boolean(opts.followingOrder),
    betrayalTarget: Boolean(opts.betrayalTarget),
    inWebway: Boolean(opts.inWebway),
    spendFateBonusDice: Number(opts.spendFateBonusDice) || 0
  };

  const merge = (fx) => {
    if (!fx) return;
    res.hitMod += Number(fx.hitMod) || 0;
    res.dmg += Number(fx.dmg) || 0;
    res.pen += Number(fx.pen) || 0;
    res.bonusDice += Number(fx.bonusDice) || 0;
    res.critBonus += Number(fx.critBonus) || 0;
    if (fx.ignoreDaemonic) res.ignoreDaemonic = true;
    if (fx.ignoreFromBeyond) res.ignoreFromBeyond = true;
    if (fx.ignoreStuffOfNightmares) res.ignoreStuffOfNightmares = true;
    if (Array.isArray(fx.props)) {
      for (const p of fx.props) {
        if (p?.key && !res.props.some(x => x.key === p.key)) res.props.push(p);
      }
    }
    if (Array.isArray(fx.notes)) {
      for (const n of fx.notes) {
        if (n && !res.notes.includes(n)) res.notes.push(n);
      }
    }
  };

  const curseCtx = _resolveActorCurse(actor);
  if (curseCtx?.spec?.attackMods) {
    merge(curseCtx.spec.attackMods(actor, curseCtx.state, curseCtx.chapterOverride, ctx));
  }
  if (typeof curseCtx?.chapterOverride?.attackMods === "function") {
    merge(curseCtx.chapterOverride.attackMods(actor, curseCtx.state, ctx));
  }

  const { subSpec, raceSpec, extra } = _resolveActorSubraceAndRace(actor);
  for (const s of [subSpec, raceSpec, ...extra]) {
    if (s?.attackMods) merge(s.attackMods(actor, ctx));
  }

  const originSpec = _resolveActorOrigin(actor);
  if (originSpec?.attackMods) merge(originSpec.attackMods(actor, ctx));

  const omenSpec = _resolveActorOmen(actor);
  if (omenSpec?.attackMods) merge(omenSpec.attackMods(actor, ctx));

  return res;
}

/**
 * Защитные модификаторы входящего урона / Страха / психосил Волны 6A.
 * @returns {{ dmgReduce, psyResistBonus, fearReduce, notes }}
 */
export function wave6DamageIn(actor, opts = {}) {
  const res = {
    dmgReduce: 0,
    psyResistBonus: 0,
    fearReduce: 0,
    notes: []
  };
  if (!actor) return res;

  const ctx = {
    damageType: opts.damageType || "",
    subtype: opts.subtype || "",
    isDaemon: Boolean(opts.isDaemon),
    isSlaanesh: opts.isSlaanesh,
    isFear: Boolean(opts.isFear),
    isMindControl: Boolean(opts.isMindControl),
    fromPsy: Boolean(opts.fromPsy),
    fromHaywire: Boolean(opts.fromHaywire)
  };

  const merge = (fx) => {
    if (!fx) return;
    res.dmgReduce += Number(fx.dmgReduce) || 0;
    res.psyResistBonus += Number(fx.psyResistBonus) || 0;
    res.fearReduce += Number(fx.fearReduce) || 0;
    if (Array.isArray(fx.notes)) {
      for (const n of fx.notes) {
        if (n && !res.notes.includes(n)) res.notes.push(n);
      }
    }
  };

  const curseCtx = _resolveActorCurse(actor);
  if (curseCtx?.spec?.damageIn) {
    merge(curseCtx.spec.damageIn(actor, curseCtx.state, curseCtx.chapterOverride, ctx));
  }
  if (typeof curseCtx?.chapterOverride?.damageIn === "function") {
    merge(curseCtx.chapterOverride.damageIn(actor, curseCtx.state, ctx));
  }

  const { subSpec, raceSpec, extra } = _resolveActorSubraceAndRace(actor);
  for (const s of [subSpec, raceSpec, ...extra]) {
    if (s?.damageIn) merge(s.damageIn(actor, ctx));
  }

  const originSpec = _resolveActorOrigin(actor);
  if (originSpec?.damageIn) merge(originSpec.damageIn(actor, ctx));

  const omenSpec = _resolveActorOmen(actor);
  if (omenSpec?.damageIn) merge(omenSpec.damageIn(actor, ctx));

  return res;
}

/** Является ли характеристика дружественной от субрасы Волны 6A (Эльданар / Африэль). */
export function isWave6FriendlyChar(actor, charKey) {
  const ck = _normStatKey(charKey);
  if (!actor || !ck) return false;
  return resolveWave6CursesSubracesOrigins(actor).friendlyChars.includes(ck);
}

/** Является ли навык дружественным от субрасы Волны 6A (Эльданар 6 навыков / Африэль 3 навыка). */
export function isWave6FriendlySkill(actor, skillKeyOrName) {
  if (!actor || !skillKeyOrName) return false;
  const probe = _norm(typeof skillKeyOrName === "object"
    ? (skillKeyOrName.skillKey || skillKeyOrName.key || skillKeyOrName.name || "")
    : skillKeyOrName);
  if (!probe) return false;
  const skills = resolveWave6CursesSubracesOrigins(actor).friendlySkills;
  return skills.some(s => _norm(s) === probe);
}
