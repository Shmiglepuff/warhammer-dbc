// module/automation/rules/talent-pack.mjs
// Расширенный пакет механик талантов (40+ записей), универсальные поставщики
// для TEST_MOD_PROVIDERS / ATTACK_CTX_PROVIDERS / ROLL_FX_PROVIDERS / PSY_FX_PROVIDERS,
// фикс реального броска формул вида "1d5" и пассивки кастомного элитного архетипа «Загонщик».

import {
  NS,
  actorItems,
  actorHasElite,
  getSetting,
  getFlag,
  getAutoFlag,
  hasItemBySlugOrPattern,
  findItemsBySlugOrPattern,
  extractTraitRating,
  toSlug
} from "../core/utils.mjs";

import {
  TALENT_MECH,
  TEST_MOD_PROVIDERS,
  ATTACK_CTX_PROVIDERS,
  ROLL_FX_PROVIDERS,
  PSY_FX_PROVIDERS
} from "../../constants/talent-mechanics.mjs";
import {
  isHelmetOffEffective,
  isHelmetModSuppressed
} from "../../constants/power-armour-history.mjs";

const half = (n) => Math.ceil((Number(n) || 0) / 2);
const bonus = (actor, key) => Number(actor?.system?.characteristics?.[key]?.bonus) || 0;

const CHAR_ABBR_TO_KEY = Object.freeze({
  ws: "ws",
  bs: "bs",
  s: "s",
  t: "t",
  a: "ag",
  ag: "ag",
  i: "int",
  int: "int",
  p: "per",
  per: "per",
  w: "wp",
  wp: "wp",
  f: "fel",
  fel: "fel",
  inf: "inf"
});

const UPGRADED_DICE_FLAG = Symbol.for("wda.diceFormulaUpgraded");

const isKnife = (w) =>
  /(^|;)\s*Нож/i.test(String(w?.system?.special || "")) ||
  w?.system?.profileLabel === "Нож" ||
  /Нож|Кинжал|Knife|Dagger/i.test(String(w?.name || ""));

const isUnarmedOrKnife = (w) =>
  !w ||
  isKnife(w) ||
  w?.system?.weaponType === "unarmed" ||
  w?.system?.weaponClass === "unarmed" ||
  /Безоруж|Кулак|Удар|Кастет|Unarmed|Fist|Knuckle/i.test(String(w?.name || ""));

// ═══════════════════════════════════════════════════════════════════════════
//  1. Расширенный реестр EXTRA_TALENT_MECH (совместим со схемой TALENT_MECH)
// ═══════════════════════════════════════════════════════════════════════════

const TWO_WEAPON_WIELDER_DEF = {
  test: [{
    char: ["ws", "bs"],
    mod: 0,
    note: "Два Оружия: открывает парную атаку двумя руками за Полное действие со штрафом −20 (снижается Ambidextrous или профильными талантами)."
  }]
};

const TWO_WEAPON_MASTER_DEF = {
  hit: [{
    mod: 20,
    when: "Мастер Двух Оружий: полностью снимает штраф −20 при бое двумя руками"
  }]
};

export const EXTRA_TALENT_MECH = {
  // ── Боевые / Рукопашные (14; Swift/Lightning Attack встроены в ядро combat.mjs) ─
  "Counter Attack": {
    hit: [{
      melee: true,
      mod: -10,
      when: "Контратака после успешного Парирования (свободная базовая рукопашная атака, WS −10, 1/Раунд)"
    }]
  },
  "Combat Master": {
    test: [{
      skill: ["parry", "dodge"],
      char: ["ws"],
      mod: 0,
      note: "Мастер Боя: враги не получают бонусов численного перевеса (2:1, 3:1) против носителя."
    }],
    hit: [{
      melee: true,
      mod: 0,
      when: "Мастер Боя: противники не получают бонуса за численный перевес"
    }]
  },
  "Assassin Strike": {
    test: [{
      skill: ["acrobatics"],
      mod: 0,
      note: "Удар Ассасина: после попадания в рукопашной — тест Acrobatics+0 для бесплатного Полудвижения."
    }],
    hit: [{
      melee: true,
      mod: 0,
      when: "Удар Ассасина: после попадания — Acrobatics+0 для бесплатного Полудвижения"
    }]
  },
  "Whirlwind of Death": {
    hit: [{
      melee: true,
      mod: 0,
      when: "Ураган Смерти: +½WS.b (окр.▲) урона Величине (Magnitude) Орды в рукопашной"
    }]
  },
  "Thunder Charge": {
    hit: [{
      melee: true,
      rof: ["charge"],
      mod: 0,
      when: "Громовой Натиск: Напролом (Overrun) наносит урон и сбивает с ног (Knockdown) при 5+ степенях провала цели"
    }]
  },
  "Furious Assault": {
    hit: [{
      melee: true,
      rof: ["allout"],
      mod: 0,
      when: "Яростный Штурм: дополнительная рукопашная атака (полудействие/Реакция) после Полной атаки"
    }]
  },
  "Takedown": {
    toggle: {
      melee: true,
      label: "Вырубание: оглушение вместо летального урона (тест T+0 или Оглушён на 1d5 р.)",
      fx: () => ({
        props: [{ key: "shocking" }],
        label: "Вырубание: несмертельный удар (T+0 или Оглушён на 1d5 р.)"
      })
    }
  },
  "Disarm": {
    test: [{
      char: ["ws"],
      skill: ["parry"],
      mod: 0,
      note: "Обезоружить: встречный тест WS, чтобы выбить оружие противника (при 3+ Успехах — перехватить)."
    }]
  },
  "Street Fighting": {
    roll: ({ actor, isMelee, weapon }) => {
      if (!isMelee || !isUnarmedOrKnife(weapon)) return null;
      const critBonus = Math.min(5, Math.max(1, half(bonus(actor, "ws"))));
      return {
        critBonus,
        label: `Уличный Боец: +${critBonus} к Криту (½WS.b, макс. 5; безоружный / нож)`
      };
    }
  },
  "Blind Fighting": {
    hit: [{
      melee: true,
      mod: 15,
      when: "Бой Вслепую: вслепую / во тьме (вдвое снижает штраф −30 → −15)"
    }]
  },
  "Devastating Assault": {
    hit: [{
      melee: true,
      rof: ["allout"],
      mod: 0,
      when: "Сокрушительный Штурм: при попадании Полной атакой — бесплатная 2-я рукопашная атака"
    }]
  },
  "Preternatural Speed": {
    hit: [{
      melee: true,
      rof: ["charge"],
      mod: 0,
      when: "Запредельная Скорость: удвоенная дистанция Натиска (Натиск ×2)"
    }]
  },
  "Frenzy": {
    test: [{
      char: ["ws", "bs", "s", "int", "wp", "fel"],
      mod: 0,
      note: "Ярость: при активном состоянии Ярости действуют +10 WS/S/W и −20 BS/I/F, иммунитет к Усталости, Оглушению, Страху и Подавлению (без Избеганий и Бегства)."
    }]
  },
  "Battle Rage": {
    test: [
      {
        skill: ["parry"],
        mod: 0,
        note: "Боевая Ярость: позволяет Парировать, находясь в Ярости (штрафы −20 I/F сохраняются)."
      },
      {
        char: ["wp"],
        mod: 0,
        note: "Боевая Ярость: позволяет перебросить проваленный тест W для выхода из Ярости."
      }
    ],
    reroll: "тест Силы Воли (W) для выхода из Ярости"
  },

  // ── Стрелковые и Мобильность (10 + 2 алиаса компендиума) ──────────────────
  "Hip Shooting": {
    hit: [{
      ranged: true,
      rof: ["single"],
      mod: 0,
      when: "Стрельба от Бедра: одиночный выстрел в рамках Полного Движения"
    }]
  },
  "Independent Targeting": {
    hit: [{
      ranged: true,
      mod: 0,
      when: "Независимое Прицеливание: стрельба из двух орудий по целям >10 м друг от друга"
    }]
  },
  "Target Selection": {
    hit: [{
      ranged: true,
      mod: 20,
      when: "Выбор Целей: стрельба в рукопашную (отменяет штраф −20, без риска попасть по союзнику)"
    }]
  },
  "Hard Target": {
    test: [{
      skill: ["dodge"],
      mod: 0,
      note: "Трудная Цель: после Натиска или Бега стрелковые атаки противников по носителю получают штраф −10 BS до начала его следующего Хода."
    }]
  },
  "Sprint": {
    test: [{
      skill: ["athletics"],
      char: ["ag"],
      mod: 0,
      note: "Спринт: Полное Движение +A.b метров или Бег ×2 (2 раунда подряд дают +1 Усталость)."
    }]
  },
  "Leap Up": {
    test: [{
      skill: ["acrobatics"],
      char: ["ag"],
      mod: 0,
      note: "Вскочить: встать из положения Лёжа за Свободное действие."
    }]
  },
  "Quick Draw": {
    test: [{
      char: ["ag"],
      mod: 0,
      note: "Быстрое Выхватывание: достать Пистолет, Основное или 1H рукопашное оружие за Свободное действие."
    }],
    hit: [{
      mod: 0,
      when: "Быстрое Выхватывание: Свободное действие достать Пистолет / Основное / 1H рукопашное"
    }]
  },
  "Rapid Reload": {
    test: [{
      char: ["ag"],
      mod: 0,
      note: "Быстрая Перезарядка: сокращает время перезарядки оружия вдвое."
    }],
    hit: [{
      ranged: true,
      mod: 0,
      when: "Быстрая Перезарядка: время перезарядки сокращено вдвое"
    }]
  },
  "Two-Weapon Wielder": TWO_WEAPON_WIELDER_DEF,
  "Two Weapon Wielder": TWO_WEAPON_WIELDER_DEF,
  "Two-Weapon Master": TWO_WEAPON_MASTER_DEF,
  "Two Weapon Master": TWO_WEAPON_MASTER_DEF,

  // ── Разум / Социальные / Лидерство / Выживание (8) ────────────────────────
  "Fearless": {
    test: [{
      char: ["wp"],
      mod: 0,
      note: "Бесстрашный: иммунитет к Страху и Подавлению (отступление требует тест W+0)."
    }]
  },
  "Jaded": {
    test: [{
      char: ["wp"],
      mod: 0,
      note: "Пресыщенный: иммунитет к мирскому Ужасу и Безумию (кроме демонов и порождений Варпа)."
    }]
  },
  "Iron Discipline": {
    test: [{
      skill: ["command"],
      mod: 0,
      note: "Железная Дисциплина: подчинённые в видимости могут перебросить проваленные тесты Морали (Страх и Подавление)."
    }],
    reroll: "проваленные тесты Страха и Подавления для подчинённых в видимости"
  },
  "Air of Authority": {
    test: [{
      skill: ["command"],
      mod: 0,
      note: "Аура Власти: Командование действует на F.b×20 целей (включая неподчинённых)."
    }]
  },
  "Inspire Wrath": {
    test: [{
      skill: ["charm"],
      mod: 0,
      note: "Вдохновить Гнев: тест Charm+0 наделяет союзников талантом Hatred (Ненависть)."
    }]
  },
  "Master Orator": {
    test: [{
      skill: ["charm", "command"],
      mod: 0,
      note: "Мастер Оратор: воздействует на толпу ×10 от обычного числа целей."
    }]
  },
  "Paranoia": {
    test: [{
      skill: ["awareness"],
      char: ["per"],
      mod: 0,
      note: "Паранойя: +2 к Инициативе и тайные проверки ГМа на обнаружение скрытых угроз."
    }]
  },
  "Step Aside": {
    test: [{
      skill: ["dodge", "parry"],
      mod: 0,
      note: "Шаг в Сторону: +1 дополнительная Реакция в Раунд на Избегание (Уклонение или Парирование)."
    }]
  },

  // ── Кастомные таланты элитного архетипа «Загонщик» (DoomBC Core · Отступники, 7) ──
  "Split-Second Relay": {
    test: [{
      char: ["ag", "per"],
      mod: 0,
      note: "Ретранслятор Рефлексов: единый бросок Инициативы Загонщика и мастифов по max(A.b, P.b) и свободное чередование Полудействий в одном Ходе."
    }]
  },
  "Vicious Tether": {
    test: [{
      char: ["s"],
      mod: 10,
      when: "рывок стального поводка (S+10 vs S цели в Захвате/Укусе мастифа, сбивает с ног и подтягивает на S.b м)"
    }]
  },
  "Acoustic Blindspot": {
    test: [{
      skill: ["stealth"],
      mod: 0,
      note: "Акустическая Тень: −30 к тестам слуха и аудио-сенсорам врагов, пока мастиф в «Машине» в 15 м; ложный вокс-сигнал (Awareness(P)−10 в 20 м)."
    }]
  },
  "Cannibalize Chassis": {
    test: [{
      skill: ["techUse"],
      mod: 0,
      note: "Потрошение Хрома: 10 мин (Tech-Use+0) → 1 трофейный узел (до 3); 1 ч (Tech-Use−10) → спинная турель (SP/Las/Stub ≤R1), модуль или электрокожух (1d5+2 E(El) Shocking, 3/бой)."
    }]
  },
  "Cortical Override": {
    toggle: {
      label: "Перегрузка Моста: Синхронный Срыв (1/бой, I.b Раундов — оба режима + +1 Реакция, затем 1d10 E в голову)",
      fx: () => ({ label: "Синхронный Срыв активен" })
    }
  },
  "Hound of the Precinct": {
    test: [{
      skill: ["techUse"],
      mod: 0,
      note: "Пёс Превосходства: 1 кибермастиф — Превосходящий Миньон (+1 бионика); перенос кортикального блока в новое шасси (1 смена, Tech-Use−20, потеря 1 Inf вместо 1d5)."
    }]
  },
  "Law of the Stray": {
    toggle: {
      label: "Закон Бродячей Стаи: Цепная Травля (1 ОС/ОБ в Кольце Загона — до 2 доп. Свободных Атак +10)",
      fx: () => ({ hit: 10, label: "Цепная Травля (+10)" })
    }
  }
};

// ═══════════════════════════════════════════════════════════════════════════
//  2. Универсальные чистые хелперы (Dark Sight, Brutal Charge, формулы кубов)
// ═══════════════════════════════════════════════════════════════════════════

const DARK_SIGHT_ITEM_SLUGS = new Set([
  "dark-sight",
  "occulobe",
  "auto-senses",
  "photovisor",
  "photo-visor",
  "preysense",
  "preysense-visor"
]);

const DARK_SIGHT_ITEM_PATTERN =
  /Фото-?визор|Photo-?visor|Ночные Линзы|Night Lenses|Preysense|Пре[ий]?сенс|Охотнич[ьи][ейя]?\s*Визор|Auto-?Senses|Авто-?чувств|Оккулоб|Occulobe/i;

function hasAstartesOcculobe(system) {
  if (!system) return false;
  const isAstartes =
    String(system.race || "").toLowerCase() === "astartes" ||
    Boolean(system.physio?.astartes) ||
    Boolean(String(system.geneSeed?.legion || "").trim());
  if (!isAstartes) return false;

  const normList = (arr) => Array.isArray(arr) ? arr.map(s => String(s).toLowerCase()) : [];
  const disabled = new Set([
    ...normList(system.geneSeed?.lost),
    ...normList(system.physio?.lost),
    ...normList(system.physio?.off)
  ]);
  return !disabled.has("occulobe") && !disabled.has("оккулоб");
}

function isDarkSightItemMatch(item) {
  const rawSlug = String(item?.system?.slug || "").trim().toLowerCase();
  if (rawSlug) {
    const suffix = rawSlug.includes(":") ? rawSlug.slice(rawSlug.lastIndexOf(":") + 1) : rawSlug;
    if (DARK_SIGHT_ITEM_SLUGS.has(rawSlug) || DARK_SIGHT_ITEM_SLUGS.has(suffix)) return true;
  }
  const derivedSlug = toSlug(item?.name);
  if (derivedSlug && DARK_SIGHT_ITEM_SLUGS.has(derivedSlug)) return true;
  return DARK_SIGHT_ITEM_PATTERN.test(String(item?.name || ""));
}

function isDarkSightGearActive(item, equippedArmorById) {
  const sys = item?.system || {};
  if (sys.activatable && !sys.active) return false;

  if (item.type === "armor") {
    if (isHelmetOffEffective(item)) return false;
    return sys.equipped === true || sys.worn === true;
  }
  if (item.type === "implant" || item.type === "cybernetic") {
    const flag = typeof item.getFlag === "function"
      ? item.getFlag(NS, "installed")
      : (item.flags?.[NS]?.installed !== undefined ? item.flags[NS].installed : getFlag(item, "installed"));
    if (flag !== undefined) return Boolean(flag);
    return typeof sys.installed === "boolean" && sys.installed === true;
  }
  if (item.type === "armorMod") {
    const installedOn = String(sys.installedOn || "").trim();
    if (installedOn) {
      const hostArmor = equippedArmorById.get(installedOn);
      if (!hostArmor) return false;
      if (isHelmetModSuppressed(hostArmor, item)) return false;
      return true;
    }
    return sys.installed === true || sys.equipped === true || sys.active === true;
  }
  if (item.type === "gear") {
    return sys.equipped === true || sys.worn === true || sys.installed === true || sys.active === true;
  }
  return false;
}

/**
 * Универсальная проверка наличия Dark Sight (Тёмного / Ночного Зрения):
 *  - Оккулоб Астартес (`system.race === "astartes"` / `system.physio.astartes` / `geneSeed.legion`,
 *    если `occulobe` не числится в `geneSeed.lost` / `physio.lost` / `physio.off`);
 *  - Трейт Dark Sight / Ночное Зрение / Тёмное Зрение (по slug или имени);
 *  - Надетое/установленное/активное снаряжение, броня, имплант или бронемод (Фотовизор,
 *    Ночные Линзы, Preysense, Auto-Senses — предметы в рюкзаке без equipped/installed/active игнорируются!);
 *  - Фоллбэк по строковому полю `system.traits`.
 */
export function hasDarkSightUniversal(actor) {
  if (!actor) return false;
  if (hasAstartesOcculobe(actor.system)) return true;

  if (hasItemBySlugOrPattern(actor, {
    slug: "dark-sight",
    pattern: /^Dark Sight\b|Ночное Зрение|Т[её]мное Зрение/i,
    types: ["trait"]
  })) {
    return true;
  }

  const items = actorItems(actor);
  const equippedArmorById = new Map();
  for (const item of items) {
    if (item?.type === "armor" && (item.system?.equipped === true || item.system?.worn === true)) {
      if (item.id) equippedArmorById.set(String(item.id), item);
      if (item._id) equippedArmorById.set(String(item._id), item);
    }
  }

  for (const item of items) {
    if (!item || !["gear", "implant", "cybernetic", "armorMod", "armor"].includes(item.type)) continue;
    if (!isDarkSightItemMatch(item)) continue;
    if (isDarkSightGearActive(item, equippedArmorById)) return true;
  }

  if (typeof actor.system?.traits === "string" && /Dark Sight|Ночное Зрение|Т[её]мное Зрение/i.test(actor.system.traits)) {
    return true;
  }
  return false;
}

/**
 * Извлечь суммарный (наибольший) бонус урона черты `Brutal Charge (X)` / `Брутальный Натиск (X)` /
 * `Жестокий Натиск (X)` — поддерживает числовой рейтинг и ссылки на бонус хар-ки (напр. `WS.b`).
 */
export function extractBrutalChargeBonus(actor) {
  if (!actor) return 0;
  let best = 0;
  const resolveExpr = (item) => {
    const numeric = extractTraitRating(item, 0);
    if (numeric > 0) return numeric;
    const m = String(item?.name || "").match(/\(\s*([A-Za-z]+)\.b\s*\)/i);
    if (m) {
      const charKey = CHAR_ABBR_TO_KEY[m[1].toLowerCase()];
      if (charKey) return Math.max(0, bonus(actor, charKey));
    }
    return 0;
  };

  const traits = findItemsBySlugOrPattern(actor, {
    slug: "brutal-charge",
    pattern: /Brutal Charge|Брутальн\w*\s+Натиск|Жесток\w*\s+Натиск/i,
    types: ["trait"]
  });
  for (const t of traits) {
    const val = resolveExpr(t);
    if (val > best) best = val;
  }

  if (best === 0 && typeof actor.system?.traits === "string") {
    const sm = actor.system.traits.match(/(?:Brutal Charge|Брутальн\w*\s+Натиск|Жесток\w*\s+Натиск)\s*\(\s*([+-]?\d+)\s*\)/i);
    if (sm) best = Math.max(0, Number(sm[1]) || 0);
  }
  return best;
}

/**
 * Синхронно вычислить простую формулу бонусных кубов (напр. `"1d5"`, `"2d5+1"`, `"1d10-1"`, `"3"`).
 * Используется в toggle-талантах с `bonusDiceFormula` вместо захардкоженной константы `+3`.
 *
 * @param {string|number} formula
 * @param {(sides: number) => number} [rollFn] Детерминируемый генератор для тестов (1..sides)
 * @returns {{ formula: string, total: number, rolls: Array<{ count: number, sides: number, sign: number, values: number[] }> }}
 */
export function rollBonusDiceFormula(formula, rollFn) {
  const clean = String(formula ?? "0").trim();
  if (!clean) return { formula: "0", total: 0, rolls: [] };

  const rng = typeof rollFn === "function"
    ? rollFn
    : (sides) => Math.floor(Math.random() * sides) + 1;

  const compact = clean.replace(/\s+/g, "");
  const tokens = compact.match(/[+-]?[^+-]+/g) || [];
  let total = 0;
  const rolls = [];

  for (const tok of tokens) {
    const sign = tok.startsWith("-") ? -1 : 1;
    const body = tok.replace(/^[+-]/, "");
    const dm = body.match(/^(\d*)d(\d+)$/i);
    if (dm) {
      const count = dm[1] === "" ? 1 : Math.max(0, Number(dm[1]) || 0);
      const sides = Math.max(1, Number(dm[2]) || 1);
      const values = [];
      let sum = 0;
      for (let i = 0; i < count; i++) {
        const raw = Number(rng(sides));
        const die = Number.isFinite(raw) ? raw : 1;
        values.push(die);
        sum += die;
      }
      rolls.push({ count, sides, sign, values });
      total += sign * sum;
    } else {
      const num = Number(body);
      if (Number.isFinite(num)) total += sign * num;
    }
  }

  return { formula: clean, total, rolls };
}

/**
 * @deprecated Нативный конвейер `talent-mechanics.mjs` + `attack.mjs` уже поддерживает `bonusFormula: "1d5"`.
 * Оставлено для обратной совместимости с внешними/тестовыми `bonusDiceFormula` toggle-записями;
 * по умолчанию НЕ вызывается при стартовой регистрации `registerTalentPack`.
 */
export function upgradeToggleDiceFormulas(talentMech, { rollFn } = {}) {
  const upgraded = [];
  if (!talentMech || typeof talentMech !== "object") return upgraded;

  for (const [key, entry] of Object.entries(talentMech)) {
    const toggle = entry?.toggle;
    if (!toggle || typeof toggle.fx !== "function") continue;
    if (toggle.fx[UPGRADED_DICE_FLAG]) continue;

    let formula = typeof toggle.bonusDiceFormula === "string" ? toggle.bonusDiceFormula.trim() : "";
    if (!formula && typeof toggle.bonusFormula === "string" && toggle.bonusFormula.trim()) {
      // Уже использует нативный Roll bonusFormula в talent-mechanics.mjs + attack.mjs
      continue;
    }
    if (!formula) continue;

    const origFx = toggle.fx;
    const wrappedFx = (actor, ctx) => {
      const base = origFx(actor, ctx) || {};
      // Если fx уже нативно возвращает bonusFormula (и не передан тестовый rollFn) — не дублируем бросок
      if (base.bonusFormula && typeof rollFn !== "function") {
        return base;
      }
      const rolled = rollBonusDiceFormula(base.bonusFormula || formula, rollFn);
      const sign = rolled.total >= 0 ? "+" : "−";
      const label = `${key}: ${sign}${Math.abs(rolled.total)} (${rolled.formula}) урона`;
      const out = {
        ...base,
        dmg: rolled.total,
        rolledDice: rolled,
        label
      };
      if (base.bonusFormula) delete out.bonusFormula;
      return out;
    };
    wrappedFx[UPGRADED_DICE_FLAG] = true;

    entry.toggle = {
      ...toggle,
      bonusDiceFormula: formula,
      fx: wrappedFx
    };
    upgraded.push(key);
  }

  return upgraded;
}

// ═══════════════════════════════════════════════════════════════════════════
//  3. Поставщики для реестров warhammer-dbc (идемпотентные)
// ═══════════════════════════════════════════════════════════════════════════

function currentSceneLightKey() {
  try {
    const scene = globalThis.canvas?.scene ?? globalThis.game?.scenes?.viewed;
    return scene?.getFlag?.(NS, "night")?.light || "normal";
  } catch {
    return "normal";
  }
}

export function wdaTestModProvider(actor, { skillKey = "", charKey = "", lightKey = null } = {}) {
  if (!actor) return [];
  const out = [];

  // 1) Универсальное Dark Sight: ТОЛЬКО при полутьме/тьме (dim/dark), никогда при обычном/ярком свете,
  //    и НЕ для Повелителей Ночи (VIII легион уже получает Оккулоб через nightlords/boot.mjs).
  const isNightLordBlood = actor.system?.geneSeed?.legion === "VIII";
  const effectiveLight = lightKey ?? currentSceneLightKey();
  const isLowLight = effectiveLight === "dim" || effectiveLight === "dark";
  if (
    isLowLight &&
    !isNightLordBlood &&
    (skillKey === "awareness" || (!skillKey && charKey === "per")) &&
    hasDarkSightUniversal(actor)
  ) {
    const isDark = effectiveLight === "dark";
    out.push({
      key: "wda#dark-sight",
      talent: "Dark Sight",
      label: isDark
        ? "Dark Sight: без штрафов в полной тьме (компенсация освещения)"
        : "Dark Sight: без штрафов в полутьме (компенсация освещения)",
      mod: isDark ? 20 : 10,
      adv: false,
      deg: 0,
      degX2: false,
      auto: false,
      note: "Видит в полутьме и тьме без штрафов освещения."
    });
  }

  // 2) Пассивки элитного архетипа «Загонщик» (только если включён enableCustomElites)
  if (getSetting("enableCustomElites", true) && actorHasElite(actor, /Загонщик|Zagonshchik/i)) {
    if (skillKey === "survival" || skillKey === "awareness") {
      out.push({
        key: "wda#zagon-track",
        talent: "Загонщик",
        label: "Загонщик: выслеживание намеченной добычи со стаей кибермастифов",
        mod: 10,
        adv: false,
        deg: 0,
        degX2: false,
        auto: false,
        note: "Совместный ауспик-поиск следов через Вокс-канал Наведения."
      });
    }
    if (skillKey === "command") {
      out.push({
        key: "wda#zagon-vox",
        talent: "Загонщик",
        label: "Загонщик: Вокс-канал Наведения (тактическая команда стае в 50 м)",
        mod: 10,
        adv: false,
        deg: 0,
        degX2: false,
        auto: false,
        note: "Передача приказов кибермастифам через вокс-свисток."
      });
    }
  }

  return out;
}
wdaTestModProvider.__wdaProviderId = "wda:test-mods";

export function wdaAttackCtxProvider(actor, weapon, { isMelee = false } = {}, res) {
  if (!actor || !res) return;

  // 1) Blind Fighting: когда актор Ослеплён и атакует в рукопашной — половинит штраф −30 (+15, auto: true)
  const hasBlindFighting = hasItemBySlugOrPattern(actor, {
    slug: "blind-fighting",
    pattern: /^Blind Fighting\b|Бой Вслепую/i,
    types: ["talent"]
  });
  if (hasBlindFighting && isMelee && actor.system?.conditions?.blinded) {
    const existing = res.hit.find(h => h.key === "Blind Fighting#0" || h.key === "wda#blind-fighting");
    const label = "Бой Вслепую: Ослеплён (половинит штраф −30 → −15)";
    if (existing) {
      existing.mod = 15;
      existing.auto = true;
      existing.label = label;
    } else {
      res.hit.push({
        key: "wda#blind-fighting",
        label,
        mod: 15,
        auto: true,
        rof: null
      });
    }
  }

  // 2) Target Selection: в стрельбе даёт галочку +20 для отмены штрафа стрельбы в рукопашную
  const hasTargetSelection = hasItemBySlugOrPattern(actor, {
    slug: "target-selection",
    pattern: /^Target Selection\b|Выбор Целей/i,
    types: ["talent"]
  });
  if (hasTargetSelection && !isMelee) {
    const already = res.hit.some(h => h.key === "Target Selection#0" || h.key === "wda#target-selection");
    if (!already) {
      res.hit.push({
        key: "wda#target-selection",
        label: "Выбор Целей: стрельба в рукопашную (отменяет штраф −20)",
        mod: 20,
        auto: false,
        rof: null
      });
    }
  }

  // 3) Пассивки элитного архетипа «Загонщик» (фланговая травля стаи)
  if (getSetting("enableCustomElites", true) && actorHasElite(actor, /Загонщик|Zagonshchik/i)) {
    if (!res.hit.some(h => h.key === "wda#zagon-flank")) {
      res.hit.push({
        key: "wda#zagon-flank",
        label: isMelee
          ? "Загонщик: цель загнана кибермастифами (фланг стаи)"
          : "Загонщик: Вокс-наведение по цели во фланге кибермастифов (Размер ≤ 1)",
        mod: 10,
        auto: false,
        rof: null
      });
    }
    if (!res.toggles.some(t => t.key === "wda#zagon-focus")) {
      res.toggles.push({
        key: "wda#zagon-focus",
        label: "Загонщик: Согласованная травля стаи (+2 Dmg по схваченной/отмеченной добыче)"
      });
    }
  }
}
wdaAttackCtxProvider.__wdaProviderId = "wda:attack-ctx";

export function wdaRollFxProvider(ctx) {
  if (!ctx?.actor) return null;
  const { actor, isMelee = false, rofMode = "", toggles = [] } = ctx;
  const out = [];

  // 1) Brutal Charge (X): ТОЛЬКО для рукопашного Натиска!
  if (isMelee && rofMode === "charge") {
    const brutalBonus = extractBrutalChargeBonus(actor);
    if (brutalBonus > 0) {
      out.push({
        dmg: brutalBonus,
        label: `Brutal Charge (${brutalBonus}): +${brutalBonus} Dmg при Натиске`
      });
    }
  }

  // 2) Загонщик: Согласованная травля стаи (+2 Dmg при активной галочке)
  if (toggles.includes("wda#zagon-focus") && getSetting("enableCustomElites", true) && actorHasElite(actor, /Загонщик|Zagonshchik/i)) {
    out.push({
      dmg: 2,
      label: "Загонщик: Согласованная травля стаи (+2 Dmg)"
    });
  }

  // 3) Опциональные внешние toggle-эффекты с bonusDiceFormula (если переданы в ctx)
  if (Array.isArray(ctx.bonusDiceToggles)) {
    for (const item of ctx.bonusDiceToggles) {
      if (!item?.formula || (item.key && !toggles.includes(item.key))) continue;
      const rolled = rollBonusDiceFormula(item.formula, ctx.rollFn);
      out.push({
        dmg: rolled.total,
        rolledDice: rolled,
        label: `${item.label || item.key || "Бонусные кубы"}: ${rolled.total >= 0 ? "+" : "−"}${Math.abs(rolled.total)} (${rolled.formula})`
      });
    }
  }

  return out.length ? out : null;
}
wdaRollFxProvider.__wdaProviderId = "wda:roll-fx";

export function wdaPsyFxProvider(actor, _power, fx) {
  if (!actor || !fx) return;
  fx.notes ??= [];

  if (hasItemBySlugOrPattern(actor, {
    slug: "warp-lock",
    pattern: /^Warp Lock\b|Варп-Замок/i,
    types: ["talent"]
  })) {
    fx.notes.push("Варп-Замок: 1/сессию можно отменить Психический Феномен (получив 1d5 урона в W без Пробития)");
  }

  const isFrenzied = Boolean(
    actor.system?.conditions?.frenzied ||
    getFlag(actor, "frenzied") ||
    getAutoFlag(actor, "frenzied")
  );
  const hasMentalRage = hasItemBySlugOrPattern(actor, {
    slug: "mental-rage",
    pattern: /^Mental Rage\b|Ментальный Гнев/i,
    types: ["talent"]
  });
  if (isFrenzied && !hasMentalRage) {
    fx.notes.push("Ярость: в активной Ярости нельзя применять психосилы (нужен талант Mental Rage)");
  }
}
wdaPsyFxProvider.__wdaProviderId = "wda:psy-fx";

// ═══════════════════════════════════════════════════════════════════════════
//  4. Идемпотентная регистрация в модуле talent-mechanics.mjs
// ═══════════════════════════════════════════════════════════════════════════

const DEFAULT_TALENT_MOD = {
  TALENT_MECH,
  TEST_MOD_PROVIDERS,
  ATTACK_CTX_PROVIDERS,
  ROLL_FX_PROVIDERS,
  PSY_FX_PROVIDERS
};

function pushProviderOnce(list, provider) {
  if (!Array.isArray(list)) return false;
  const pid = provider.__wdaProviderId;
  if (list.some(fn => fn === provider || (pid && fn?.__wdaProviderId === pid))) {
    return false;
  }
  list.push(provider);
  return true;
}

/**
 * Безопасно зарегистрировать `EXTRA_TALENT_MECH`, модернизацию `bonusDiceFormula` и все
 * поставщики (`TEST_MOD_PROVIDERS`, `ATTACK_CTX_PROVIDERS`, `ROLL_FX_PROVIDERS`, `PSY_FX_PROVIDERS`).
 * Идемпотентно: повторный вызов не перезаписывает существующие ключи и не дублирует поставщиков.
 */
export function registerTalentPack(talentMod = DEFAULT_TALENT_MOD, opts = {}) {
  const result = {
    addedTalents: [],
    skippedTalents: [],
    upgradedDiceTalents: [],
    providersRegistered: []
  };
  if (!talentMod || typeof talentMod !== "object") return result;

  const mech = talentMod.TALENT_MECH;
  if (mech && typeof mech === "object") {
    for (const [key, def] of Object.entries(EXTRA_TALENT_MECH)) {
      if (Object.prototype.hasOwnProperty.call(mech, key)) {
        result.skippedTalents.push(key);
        continue;
      }
      mech[key] = def.toggle ? { ...def, toggle: { ...def.toggle } } : { ...def };
      result.addedTalents.push(key);
    }

    if (opts.upgradeDice === true || typeof opts.rollFn === "function") {
      result.upgradedDiceTalents = upgradeToggleDiceFormulas(mech, { rollFn: opts.rollFn });
    }
  }

  if (pushProviderOnce(talentMod.TEST_MOD_PROVIDERS, wdaTestModProvider)) {
    result.providersRegistered.push("TEST_MOD_PROVIDERS");
  }
  if (pushProviderOnce(talentMod.ATTACK_CTX_PROVIDERS, wdaAttackCtxProvider)) {
    result.providersRegistered.push("ATTACK_CTX_PROVIDERS");
  }
  if (pushProviderOnce(talentMod.ROLL_FX_PROVIDERS, wdaRollFxProvider)) {
    result.providersRegistered.push("ROLL_FX_PROVIDERS");
  }
  if (pushProviderOnce(talentMod.PSY_FX_PROVIDERS, wdaPsyFxProvider)) {
    result.providersRegistered.push("PSY_FX_PROVIDERS");
  }

  return result;
}
