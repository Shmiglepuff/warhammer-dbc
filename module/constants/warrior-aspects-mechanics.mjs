// module/constants/warrior-aspects-mechanics.mjs
// ═════════════════════════════════════════════════════════════════════════════
//  Чистый L1-резолвер Путей Азуриана («Книга Аэльдари», гл. II):
//   • WARRIOR_ASPECT_SPECS — все 10 Воинских Аспектов (лимит 2 атак, боевые/тест-моды)
//   • MINOR_ASPECT_SPECS   — Малые Аспекты (5 основных + Чёрные Когти)
//   • SEER_PATH_SPECS      — все 6 Путей Видящих
//   • CIVILIAN_PATH_SPECS  — Гражданские Пути (Изгой −1000 XP, Ремесленник, Ваул, Рулевой Титана и др.)
//   • Маска Войны (Анн-тхаг): resolveWarMaskState(actor)
//   • Рантайм-API: resolveAeldariPathPassives, aeldariPathTestMods,
//     aeldariPathAttackMods, isOutcastDiscountElite
//
//  Строго L1 (module/constants/*): импортирует ТОЛЬКО из ./ внутри constants/.
//  Ноль кириллических \b / \w в регулярных выражениях.
// ═════════════════════════════════════════════════════════════════════════════

import { PATH_GRADE_ORDER, AELDARI_PATH_AUTO } from "./aeldari-path-passives.mjs";
import { specialtyMatches } from "./skills.mjs";

const NS = "warhammer-dbc";

// ── Вспомогательные чистые утилиты ───────────────────────────────────────────

function _norm(raw) {
  return String(raw ?? "")
    .replace(/[\u2018\u2019\u201A\u201B\u0060\u00B4]/g, "'")
    .replace(/ё/gi, "е")
    .replace(/[–—−]/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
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
  if (Number.isFinite(Number(c.bonus))) return Number(c.bonus);
  return Math.floor((Number(c.total ?? c.value ?? c.base) || 0) / 10);
}

function _unnaturalBonus(actor, key) {
  const c = actor?.system?.characteristics?.[key];
  if (!c) return 0;
  if (Number.isFinite(Number(c.supernatural)) && Number(c.supernatural) > 0) {
    return Number(c.supernatural);
  }
  const base = Math.floor((Number(c.total ?? c.value ?? c.base) || 0) / 10);
  const bonus = Number(c.bonus) || base;
  return Math.max(0, bonus - base);
}

function _basePsyRating(actor) {
  const r = Number(actor?.system?.psyker?.rating ?? actor?.system?.psyker?.baseRating ?? 0);
  return Number.isFinite(r) && r > 0 ? Math.floor(r) : 0;
}

const RANK_BONUS_MAP = Object.freeze({
  untrained: -20,
  knows: 0,
  trained: 10,
  veteran: 20,
  expert: 30,
  master: 40,
  mastery: 40
});

function _skillRankBonus(actor, skillKey, spec = "") {
  const sys = actor?.system;
  if (!sys) return 0;
  if (spec) {
    const list = sys.groupSkills?.[skillKey];
    if (Array.isArray(list)) {
      const entry = list.find(e => specialtyMatches(e?.specialty || "", spec));
      if (!entry) return 0;
      return _parseRankValue(entry.rank);
    }
    return 0;
  }
  const sk = sys.skills?.[skillKey];
  if (!sk) return 0;
  return _parseRankValue(sk.rank);
}

function _parseRankValue(rank) {
  if (typeof rank === "number" && Number.isFinite(rank)) return Math.max(0, rank);
  const k = _norm(rank);
  if (k in RANK_BONUS_MAP) return Math.max(0, RANK_BONUS_MAP[k]);
  const num = Number(rank);
  return Number.isFinite(num) ? Math.max(0, num) : 0;
}

function _skillStepAboveZero(actor, skillKey, spec = "") {
  const val = _skillRankBonus(actor, skillKey, spec);
  if (val >= 40) return 4;
  if (val >= 30) return 3;
  if (val >= 20) return 2;
  if (val >= 10) return 1;
  return 0;
}

function _gradeIdx(grade) {
  return PATH_GRADE_ORDER.indexOf(String(grade || "").trim().toLowerCase());
}

function _makeModRow(key, talent, label, {
  mod = 0, adv = false, dis = false, deg = 0, degX2 = false, auto = false, group = "", note = ""
} = {}) {
  return { key, talent, label, mod, adv, dis, deg, degX2, auto, group, note };
}

// ── Алиасы ключей Путей (поддержка EN/RU алиасов, в т.ч. crimsonHunter → eagle) ─

const PATH_KEY_ALIASES = Object.freeze({
  banshee: "banshee", howlingbanshee: "banshee", howlingbanshees: "banshee",
  "воющие баньши": "banshee", "суинмуре": "banshee",
  warpspider: "warpspider", warpspiders: "warpspider",
  "варп-пауки": "warpspider", "кьюанснанар": "warpspider",
  scorpion: "scorpion", strikingscorpion: "scorpion", strikingscorpions: "scorpion",
  "жалящие скорпионы": "scorpion", "меантокатх": "scorpion",
  avenger: "avenger", direavenger: "avenger", direavengers: "avenger",
  "зловещие мстители": "avenger", "есиккаман": "avenger",
  firedragon: "firedragon", firedragons: "firedragon",
  "огненные драконы": "firedragon", "киамкурон": "firedragon",
  swoopinghawk: "swoopinghawk", swoopinghawks: "swoopinghawk",
  "пикирующие ястребы": "swoopinghawk", "меарновас": "swoopinghawk",
  shiningspear: "shiningspear", shiningspears: "shiningspear",
  "сияющие копья": "shiningspear", "сверкающие копья": "shiningspear", "иррикшад": "shiningspear",
  darkreaper: "darkreaper", darkreapers: "darkreaper",
  "темные жнецы": "darkreaper", "отбуанна": "darkreaper",
  shadowspectre: "shadowspectre", shadowspectres: "shadowspectre",
  "теневые фантомы": "shadowspectre", "оттанн": "shadowspectre",
  eagle: "eagle", eaglepilot: "eagle", eaglepilots: "eagle",
  crimsonhunter: "eagle", crimsonhunters: "eagle",
  "орлиные пилоты": "eagle", "амон харакхт": "eagle",
  blindingclaws: "blindingClaws", "ослепляющие когти": "blindingClaws",
  slicingorbs: "slicingOrbs", "рассекающие сферы": "slicingOrbs",
  crystaldragons: "crystalDragons", "кристальные драконы": "crystalDragons",
  goldenraptors: "goldenRaptors", "золотые рапторы": "goldenRaptors",
  coiledserpents: "coiledSerpents", "свернувшиеся змеи": "coiledSerpents",
  ebontalons: "ebonTalons", "черные когти": "ebonTalons",
  warlock: "warlock", "путь варлока": "warlock",
  spiritseer: "spiritseer", "путь духовидца": "spiritseer",
  bonesinger: "bonesinger", "путь певца кости": "bonesinger",
  farseer: "farseer", "путь провидца": "farseer",
  wayseer: "wayseer", "путь путевидца": "wayseer",
  civilpsyker: "civilPsyker", civilianpsyker: "civilPsyker", "путь гражданского псайкера": "civilPsyker",
  outcast: "outcast", "путь изгоя": "outcast",
  artisan: "artisan", "путь ремесленника": "artisan",
  vaul: "vaul", "путь ваула": "vaul",
  titanhelm: "titanHelm", "путь рулевого титана": "titanHelm"
});

// ── Классификаторы оружия для Аспектов ───────────────────────────────────────

function _weaponHay(weapon) {
  if (!weapon) return "";
  const s = weapon.system || {};
  return _norm(`${weapon.name || ""} ${s.weaponType || ""} ${s.weaponClass || ""} ${s.special || ""} ${s.profileLabel || ""}`);
}

function _weaponHasProp(weapon, propKey) {
  const props = weapon?.system?.weaponProps || weapon?.system?.properties || [];
  if (!Array.isArray(props)) return false;
  return props.some(p => _norm(typeof p === "string" ? p : p?.key) === _norm(propKey));
}

function _isShurikenWeapon(w) {
  const wt = _norm(w?.system?.weaponType);
  return wt === "shuriken" || _weaponHay(w).includes("сюрикен") || _weaponHay(w).includes("shuriken");
}

function _isPowerWeapon(w) {
  const wt = _norm(w?.system?.weaponType);
  const hay = _weaponHay(w);
  return wt === "power" || _weaponHasProp(w, "powerField")
    || hay.includes("силов") || hay.includes("power") || hay.includes("энергетическ") && hay.includes("меч");
}

function _isChainWeapon(w) {
  const wt = _norm(w?.system?.weaponType);
  const hay = _weaponHay(w);
  return wt === "chain" || hay.includes("цепн") || hay.includes("пило") || hay.includes("chain");
}

function _isMonofilamentWeapon(w) {
  const wt = _norm(w?.system?.weaponType);
  const hay = _weaponHay(w);
  return wt === "monofilament" || _weaponHasProp(w, "monofilament")
    || hay.includes("моно") || hay.includes("смертопря") || hay.includes("death spinner") || hay.includes("spinner");
}

function _isFlameWeapon(w) {
  const wt = _norm(w?.system?.weaponType);
  const hay = _weaponHay(w);
  return wt === "flame" || _weaponHasProp(w, "flame")
    || hay.includes("огнем") || hay.includes("flame") || hay.includes("дыхани") && hay.includes("дракон");
}

function _isFusionOrMeltaWeapon(w) {
  const wt = _norm(w?.system?.weaponType);
  const hay = _weaponHay(w);
  return wt === "melta" || wt === "fusion" || _weaponHasProp(w, "melta")
    || hay.includes("фузион") || hay.includes("мельт") || hay.includes("fusion") || hay.includes("melta");
}

function _isPlasmaWeapon(w) {
  const wt = _norm(w?.system?.weaponType);
  const hay = _weaponHay(w);
  return wt === "plasma" || hay.includes("плазм") || hay.includes("plasma");
}

function _isRocketOrLauncherWeapon(w) {
  const wt = _norm(w?.system?.weaponType);
  const wc = _norm(w?.system?.weaponClass);
  const hay = _weaponHay(w);
  return wt === "rocket" || wt === "launcher" || wc === "launcher"
    || hay.includes("ракет") || hay.includes("жнец") || hay.includes("reaper") || hay.includes("missile") || hay.includes("launcher");
}

function _isHeavyWeapon(w) {
  const wc = _norm(w?.system?.weaponClass);
  const hay = _weaponHay(w);
  return wc === "heavy" || wc === "launcher" || hay.includes("тяжел") || hay.includes("heavy") || _isRocketOrLauncherWeapon(w);
}

function _isLanceWeapon(w) {
  const hay = _weaponHay(w);
  return hay.includes("копь") || hay.includes("lance") || hay.includes("spear");
}

function _isPrismWeapon(w) {
  const hay = _weaponHay(w);
  return _weaponHasProp(w, "prisma") || hay.includes("призм") || hay.includes("prism");
}

function _isThrownWeapon(w) {
  const wc = _norm(w?.system?.weaponClass);
  const hay = _weaponHay(w);
  return wc === "thrown" || hay.includes("метател") || hay.includes("дротик") || hay.includes("сфер") || hay.includes("thrown");
}

function _isWitchOrSingingWeapon(w) {
  const hay = _weaponHay(w);
  return _weaponHasProp(w, "witchsEdge") || hay.includes("ведьмин") || hay.includes("поющ")
    || hay.includes("witchblade") || hay.includes("witch") || hay.includes("singing");
}

// ── Чтение и нормализация строк Путей актора ─────────────────────────────────

function _rawPathRows(actor) {
  const sys = actor?.system || {};
  const list = [];
  const collect = (src) => {
    if (!src) return;
    const arr = Array.isArray(src) ? src : Object.values(src);
    for (const row of arr) {
      if (!row) continue;
      if (typeof row === "string") {
        const key = _canonicalPathKey(row);
        if (key) list.push({ key, grade: "novice", gradeIdx: _gradeIdx("novice"), active: undefined });
        continue;
      }
      const key = _canonicalPathKey(row.key || row.id || row.name);
      if (!key) continue;
      const grade = PATH_GRADE_ORDER.includes(row.grade) ? row.grade : "novice";
      list.push({ ...row, key, grade, gradeIdx: _gradeIdx(grade) });
    }
  };
  collect(sys.paths);
  collect(sys.aeldariPaths);
  return list;
}

function _normalizeActorPaths(actor) {
  const rows = _rawPathRows(actor);
  if (!rows.length) return { all: [], active: [] };

  // Схлопываем дубли одного пути, беря максимальную градацию и флаг активности.
  const byKey = new Map();
  const hasExplicitActive = rows.some(r => r.active === true);
  const hasExplicitInactive = rows.some(r => r.active === false);

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const isRowActive = hasExplicitActive
      ? r.active === true
      : (hasExplicitInactive ? false : i === rows.length - 1);
    const prev = byKey.get(r.key);
    if (!prev) {
      byKey.set(r.key, { key: r.key, grade: r.grade, gradeIdx: r.gradeIdx, active: isRowActive });
    } else {
      const bestIdx = Math.max(prev.gradeIdx, r.gradeIdx);
      byKey.set(r.key, {
        key: r.key,
        grade: PATH_GRADE_ORDER[bestIdx] || prev.grade,
        gradeIdx: bestIdx,
        active: prev.active || isRowActive
      });
    }
  }
  const all = [...byKey.values()];
  const active = all.filter(r => r.active);
  return { all, active };
}

function _isExarchActor(actor, walkedAspects) {
  if (walkedAspects.some(a => a.grade === "lost")) return true;
  const sys = actor?.system || {};
  const eliteNames = [
    String(sys.eliteArchetype || ""),
    ...(Array.isArray(sys.eliteArchetypes)
      ? sys.eliteArchetypes.map(e => (typeof e === "string" ? e : e?.name || ""))
      : [])
  ];
  if (eliteNames.some(n => /экзарх|exarch/i.test(_norm(n)))) return true;
  return _actorItems(actor).some(i =>
    (i?.type === "talent" || i?.type === "trait") && !i.system?.disabled
    && /exarch\s+of\s+the|экзарх\s+/i.test(_norm(i.name))
  );
}

// ═════════════════════════════════════════════════════════════════════════════
// 1. WARRIOR_ASPECT_SPECS — все 10 Воинских Аспектов («Книга Аэльдари», гл. II)
// ═════════════════════════════════════════════════════════════════════════════

export const WARRIOR_ASPECT_SPECS = Object.freeze({
  banshee: Object.freeze({
    id: "banshee",
    ru: "Суинмуре (Воющие Баньши)",
    en: "Howling Banshees",
    group: "Путь Воина",
    attackLimit: 2,
    attackLimitGrade: "next",
    attackLimitCondition: "сюрикен или силовое оружие",
    weaponMatchesLimit: (w) => !w || _isShurikenWeapon(w) || _isPowerWeapon(w),
    grades: Object.freeze({
      novice: "Acrobatics, Cleave (триггер на сочленение); Прыжок/Перебежка/Выход — полудействие",
      next: "Лимит атак = 2 (сюрикен/силовое); без штрафа 2 оружия (пистолет/клинок); Run and Gun; прыжок от A.b; +10 Избегание после прыжка",
      master: "Авто-успех и бесплатный прыжок в движении; +1 Dmg за 3 м прыжка (до +6, ×2 при убийстве с 1 удара)",
      lost: "+ступень Acrobatics к атаке по цели Шлема Баньши; по цели в Ступоре кубики рукопашного урона = 10"
    }),
    testMods(actor, gradeIdx, { skillKey, charKey }) {
      const out = [];
      if (gradeIdx >= 1 && (skillKey === "dodge" || skillKey === "parry")) {
        out.push(_makeModRow("path#banshee#jumpEvade", "Воющие Баньши",
          "Воющие Баньши (Идущий): +10 на физическое избегание после прыжка в прошлом раунде", { mod: 10, auto: false }));
      }
      if (gradeIdx >= 2 && skillKey === "acrobatics") {
        out.push(_makeModRow("path#banshee#autoJump", "Воющие Баньши",
          "Воющие Баньши (Мастер): автоуспех на все тесты Прыжков (бесплатно в движении)", { mod: 0, auto: true, note: "Автоуспех на Прыжок" }));
      }
      if (gradeIdx >= 3 && !skillKey && charKey === "ws") {
        const acMod = _skillRankBonus(actor, "acrobatics");
        if (acMod > 0) {
          out.push(_makeModRow("path#banshee#maskHit", "Воющие Баньши",
            `Воющие Баньши (Заблудившийся): +${acMod} (ступень Acrobatics) по цели Шлема Баньши`, { mod: acMod, auto: false }));
        }
      }
      return out;
    },
    attackMods(actor, gradeIdx, { isMelee, weapon, jumpedMeters = 0, targetBansheeMasked = false, bansheeStupor = false }) {
      const fx = { hitMod: 0, dmg: 0, maxAttacks: 1, notes: [] };
      if (gradeIdx >= 1 && (!weapon || _isShurikenWeapon(weapon) || _isPowerWeapon(weapon))) {
        fx.maxAttacks = 2;
        fx.notes.push("Воющие Баньши (Идущий): лимит атак в ход = 2 (сюрикен/силовое оружие)");
      }
      if (gradeIdx >= 2 && isMelee && jumpedMeters >= 3) {
        const bonus = Math.min(6, Math.floor(jumpedMeters / 3));
        fx.dmg += bonus;
        fx.notes.push(`Воющие Баньши (Мастер, прыжок ${jumpedMeters} м): +${bonus} Dmg`);
      }
      if (gradeIdx >= 3 && targetBansheeMasked) {
        const acMod = _skillRankBonus(actor, "acrobatics");
        if (acMod > 0) {
          fx.hitMod += acMod;
          fx.notes.push(`Воющие Баньши (Заблудившийся, Шлем Баньши): +${acMod} к попаданию`);
        }
      }
      if (gradeIdx >= 3 && isMelee && bansheeStupor) {
        fx.notes.push("Воющие Баньши (Заблудившийся): цель в Ступоре от Шлема — кубики рукопашного урона считаются равными 10");
      }
      return fx;
    }
  }),

  warpspider: Object.freeze({
    id: "warpspider",
    ru: "Кьюанснанар (Варп-Пауки)",
    en: "Warp Spiders",
    group: "Путь Воина",
    attackLimit: 2,
    attackLimitGrade: "next",
    attackLimitCondition: "моносетевое или силовое оружие",
    weaponMatchesLimit: (w) => !w || _isMonofilamentWeapon(w) || _isPowerWeapon(w),
    grades: Object.freeze({
      novice: "Navigation (Warp); +30 против Страха от Варпа; засада генератором при A > P игнорирует анти-засаду",
      next: "Лимит атак = 2 (моносетевое/силовое); +20 Stealth после выхода из варп-прыжка (через Psyniscience−20)",
      master: "+5 к стрельбе за конечность с оружием аспекта; В Упор моносетевым +1d10 первому попаданию",
      lost: "Всегда безопасный выход из варпа; ×2 W.b против варп-урона; +ступень Psyniscience против психосил/демонов"
    }),
    testMods(actor, gradeIdx, { skillKey, charKey }) {
      const out = [];
      if (gradeIdx >= 0 && !skillKey && charKey === "wp") {
        out.push(_makeModRow("path#warpspider#warpFear", "Варп-Пауки",
          "Варп-Пауки (Новичок): +30 на сопротивление Страху, связанному с Варпом", { mod: 30, auto: false }));
      }
      if (gradeIdx >= 1 && skillKey === "stealth") {
        out.push(_makeModRow("path#warpspider#warpStealth", "Варп-Пауки",
          "Варп-Пауки (Идущий): +20 к Скрытности после выхода из варп-прыжка", { mod: 20, auto: false }));
      }
      if (gradeIdx >= 2 && !skillKey && charKey === "bs") {
        out.push(_makeModRow("path#warpspider#limbBs", "Варп-Пауки",
          "Варп-Пауки (Мастер): +5 к стрелковым атакам за каждую конечность с оружием аспекта", { mod: 5, auto: false }));
      }
      if (gradeIdx >= 3 && !skillKey && charKey === "wp") {
        const psyMod = _skillRankBonus(actor, "psyniscience");
        if (psyMod > 0) {
          out.push(_makeModRow("path#warpspider#warpResist", "Варп-Пауки",
            `Варп-Пауки (Заблудившийся): +${psyMod} (ступень Psyniscience) против психосил и демонов`, { mod: psyMod, auto: false }));
        }
      }
      return out;
    },
    attackMods(_actor, gradeIdx, { isMelee, weapon, pointBlank = false, weaponLimbs = 1 }) {
      const fx = { hitMod: 0, bonusDice: 0, maxAttacks: 1, notes: [] };
      if (gradeIdx >= 1 && (!weapon || _isMonofilamentWeapon(weapon) || _isPowerWeapon(weapon))) {
        fx.maxAttacks = 2;
        fx.notes.push("Варп-Пауки (Идущий): лимит атак в ход = 2 (моносетевое/силовое оружие)");
      }
      if (gradeIdx >= 2 && !isMelee && (!weapon || _isMonofilamentWeapon(weapon))) {
        const limbs = Math.max(1, Math.floor(Number(weaponLimbs) || 1));
        fx.hitMod += 5 * limbs;
        fx.notes.push(`Варп-Пауки (Мастер): +${5 * limbs} BS (${limbs} конечн. с оружием аспекта)`);
        if (pointBlank) {
          fx.bonusDice += 1;
          fx.notes.push("Варп-Пауки (Мастер, В Упор): +1d10 к урону первого попадания");
        }
      }
      return fx;
    }
  }),

  scorpion: Object.freeze({
    id: "scorpion",
    ru: "Меантокатх (Жалящие Скорпионы)",
    en: "Striking Scorpions",
    group: "Путь Воина",
    attackLimit: 2,
    attackLimitGrade: "next",
    attackLimitCondition: "сюрикен, цепное или силовое оружие",
    weaponMatchesLimit: (w) => !w || _isShurikenWeapon(w) || _isChainWeapon(w) || _isPowerWeapon(w),
    grades: Object.freeze({
      novice: "Stealth; застав врасплох: тест P−20 за цель → +1 ОД до конца раунда",
      next: "Лимит атак = 2 (сюрикен/цепное/силовое); попадание в сочленение снижает AP конечности на 1; оборона цепным → Power Field",
      master: "Убив 3+ врасплох: +1 ОД на атаки до конца боя; во главе отряда +20 Stealth и бесшумное движение",
      lost: "Постоянно бесшумное движение; +ступень Stealth (+1..+4) и +Unnatural P к урону рукопашных и атак В Упор"
    }),
    testMods(_actor, gradeIdx, { skillKey }) {
      const out = [];
      if (gradeIdx >= 2 && skillKey === "stealth") {
        out.push(_makeModRow("path#scorpion#leaderStealth", "Жалящие Скорпионы",
          "Жалящие Скорпионы (Мастер): +20 к Скрытности во главе отряда (бесшумное движение)", { mod: 20, auto: false }));
      }
      if (gradeIdx >= 3 && skillKey === "stealth") {
        out.push(_makeModRow("path#scorpion#lostSilent", "Жалящие Скорпионы",
          "Жалящие Скорпионы (Заблудившийся): постоянно бесшумное и незаметное передвижение", { mod: 0, auto: true, note: "Постоянно бесшумен" }));
      }
      return out;
    },
    attackMods(actor, gradeIdx, { isMelee, weapon, pointBlank = false }) {
      const fx = { dmg: 0, maxAttacks: 1, notes: [] };
      if (gradeIdx >= 1 && (!weapon || _isShurikenWeapon(weapon) || _isChainWeapon(weapon) || _isPowerWeapon(weapon))) {
        fx.maxAttacks = 2;
        fx.notes.push("Жалящие Скорпионы (Идущий): лимит атак в ход = 2 (сюрикен/цепное/силовое)");
      }
      if (gradeIdx >= 3 && (isMelee || pointBlank)) {
        const stStep = _skillStepAboveZero(actor, "stealth");
        const unP = _unnaturalBonus(actor, "per");
        const add = stStep + unP;
        if (add > 0) {
          fx.dmg += add;
          fx.notes.push(`Жалящие Скорпионы (Заблудившийся): +${add} Dmg (Stealth +${stStep}${unP ? `, Unnatural P +${unP}` : ""})`);
        }
      }
      return fx;
    }
  }),

  avenger: Object.freeze({
    id: "avenger",
    ru: "Есиккаман/Диал-Маман (Зловещие Мстители)",
    en: "Dire Avengers",
    group: "Путь Воина",
    attackLimit: 2,
    attackLimitGrade: "next",
    attackLimitCondition: "сюрикен или силовое оружие",
    weaponMatchesLimit: (w) => !w || _isShurikenWeapon(w) || _isPowerWeapon(w),
    grades: Object.freeze({
      novice: "Common Lore (Tech, War), Forbidden Lore (воен.); +10 на короткую/длинную очередь из сюрикен-оружия (+10 по подавленной/той же цели)",
      next: "Лимит атак = 2 (сюрикен/силовое); +Common Lore (War) на обнаружение ловушек/засад; тактическая метка Common Lore (War) свободным действием",
      master: "+Common Lore (War) к Командованию; +ступень Лора фракции в СУ; расширенные тактические метки",
      lost: "В Броне Мстителя +10 и Преимущество на Common Lore (War), замена Command; 1 команда = 3 команды"
    }),
    testMods(actor, gradeIdx, { skillKey, spec }) {
      const out = [];
      const warRank = _skillRankBonus(actor, "commonLore", "War");
      if (gradeIdx >= 1 && skillKey === "awareness" && warRank > 0) {
        out.push(_makeModRow("path#avenger#traps", "Зловещие Мстители",
          `Зловещие Мстители (Идущий): +${warRank} (Common Lore War) на обнаружение ловушек, засад и мин`, { mod: warRank, auto: false }));
      }
      if (gradeIdx >= 2 && skillKey === "command" && warRank > 0) {
        out.push(_makeModRow("path#avenger#cmd", "Зловещие Мстители",
          `Зловещие Мстители (Мастер): +${warRank} (Common Lore War) к Командованию`, { mod: warRank, auto: true }));
      }
      if (gradeIdx >= 3 && skillKey === "commonLore" && (!spec || specialtyMatches(spec, "War"))) {
        out.push(_makeModRow("path#avenger#lostWar", "Зловещие Мстители",
          "Зловещие Мстители (Заблудившийся): +10 и Преимущество на Common Lore (War) в Аспектной броне", { mod: 10, adv: true, auto: false }));
      }
      return out;
    },
    attackMods(_actor, gradeIdx, { isMelee, weapon, rofMode = "", targetPinned = false }) {
      const fx = { hitMod: 0, maxAttacks: 1, notes: [] };
      const isShur = !weapon || _isShurikenWeapon(weapon);
      if (gradeIdx >= 0 && !isMelee && isShur && (rofMode === "semi" || rofMode === "full" || rofMode === "wideSemi" || rofMode === "wideFull")) {
        const bonus = targetPinned ? 20 : 10;
        fx.hitMod += bonus;
        fx.notes.push(`Зловещие Мстители (Новичок): +${bonus} BS на очередь из сюрикен-оружия${targetPinned ? " (по подавленной цели)" : ""}`);
      }
      if (gradeIdx >= 1 && (!weapon || _isShurikenWeapon(weapon) || _isPowerWeapon(weapon))) {
        fx.maxAttacks = 2;
        fx.notes.push("Зловещие Мстители (Идущий): лимит атак в ход = 2 (сюрикен/силовое оружие)");
      }
      return fx;
    }
  }),

  firedragon: Object.freeze({
    id: "firedragon",
    ru: "Киамкурон (Огненные Драконы)",
    en: "Fire Dragons",
    group: "Путь Воина",
    attackLimit: 2,
    attackLimitGrade: "next",
    attackLimitCondition: "огнемётное, фузионное или силовое оружие",
    weaponMatchesLimit: (w) => !w || _isFlameWeapon(w) || _isFusionOrMeltaWeapon(w) || _isPowerWeapon(w),
    grades: Object.freeze({
      novice: "Navigation (Surface); разрушение укрепления → W−20 за +1 ОД; огненным оружием −15 (−20 в здании) на A/Dodge цели в укрытии",
      next: "Лимит атак = 2 (огнемёт/фузион/силовое); Tech-Use+10 → Deflagrate (½BS.b▼) фузионному; Proven (W.b) огненному",
      master: "Фузионное оружие игнорирует иммунитет цели к Melta; Tech-Use+10 → второй выстрел огненным с Surge (4)",
      lost: "Tech-Use+0 → Lance фузионному (весь магазин) или Melta огненному В Упор"
    }),
    testMods(_actor, gradeIdx, { skillKey }) {
      const out = [];
      if (gradeIdx >= 1 && skillKey === "techUse") {
        out.push(_makeModRow("path#firedragon#tune", "Огненные Драконы",
          "Огненные Драконы (Идущий+): +10 Tech-Use на предбоевую калибровку фузионного/огненного оружия", { mod: 10, auto: false }));
      }
      return out;
    },
    attackMods(_actor, gradeIdx, { isMelee, weapon, targetIsVehicle = false }) {
      const fx = { targetEvadeMod: 0, ignoreMeltaImmunity: false, maxAttacks: 1, notes: [] };
      const isFlame = _isFlameWeapon(weapon);
      const isFusion = _isFusionOrMeltaWeapon(weapon);
      if (gradeIdx >= 0 && !isMelee && isFlame) {
        fx.targetEvadeMod -= 15;
        fx.notes.push("Огненные Драконы (Новичок): цель в укрытии/у стены −15 (−20 в здании) на A и Dodge");
      }
      if (gradeIdx >= 1 && (!weapon || isFlame || isFusion || _isPowerWeapon(weapon))) {
        fx.maxAttacks = 2;
        fx.notes.push("Огненные Драконы (Идущий): лимит атак в ход = 2 (огнемёт/фузион/силовое)");
      }
      if (gradeIdx >= 2 && !isMelee && isFusion) {
        fx.ignoreMeltaImmunity = true;
        fx.notes.push(`Огненные Драконы (Мастер): фузионное оружие игнорирует иммунитет${targetIsVehicle ? " техники" : ""} к свойству Melta`);
      }
      return fx;
    }
  }),

  swoopinghawk: Object.freeze({
    id: "swoopinghawk",
    ru: "Меарновас/Сииспеираигх (Пикирующие Ястребы)",
    en: "Swooping Hawks",
    group: "Путь Воина",
    attackLimit: 2,
    attackLimitGrade: "next",
    attackLimitCondition: "спектральные крылья",
    weaponMatchesLimit: () => true,
    grades: Object.freeze({
      novice: "Operate (Aeronautica); скорость Спектральных Крыльев +A.b; в воздухе +A.b×2 к Избеганию (кроме Anti-Air)",
      next: "Лимит атак = 2 (со спектральными крыльями); граната 1/раунд −1 ОД; с низкой высоты +10 к атаке и сдвиг Blast на A.b м",
      master: "В воздухе нельзя совершать прицельные/избирательные атаки (кроме Anti-Air); Подавление гранатами",
      lost: "Погоня за техникой: T−20 устанавливает SPD Крыльев = SPD техники +5 (1d3 Усталости)"
    }),
    derived(actor, gradeIdx, out) {
      if (gradeIdx >= 0) {
        const ab = _charBonus(actor, "ag");
        if (ab > 0) out.speedMod += ab;
      }
    },
    testMods(actor, gradeIdx, { skillKey }) {
      const out = [];
      if (gradeIdx >= 0 && (skillKey === "dodge" || skillKey === "parry")) {
        const bonus = _charBonus(actor, "ag") * 2;
        if (bonus > 0) {
          out.push(_makeModRow("path#swoopinghawk#airEvade", "Пикирующие Ястребы",
            `Пикирующие Ястребы (Новичок): +${bonus} (+A.b×2) к физ. избеганию в воздухе на Крыльях (кроме Anti-Air)`, { mod: bonus, auto: false }));
        }
      }
      return out;
    },
    attackMods(_actor, gradeIdx, { airborne = false }) {
      const fx = { hitMod: 0, maxAttacks: 1, notes: [] };
      if (gradeIdx >= 1) {
        fx.maxAttacks = 2;
        fx.notes.push("Пикирующие Ястребы (Идущий): лимит атак в ход = 2 (со Спектральными Крыльями)");
        if (airborne) {
          fx.hitMod += 10;
          fx.notes.push("Пикирующие Ястребы (Идущий, низкая высота): +10 к атаке и сдвиг Blast до A.b м");
        }
      }
      return fx;
    }
  }),

  shiningspear: Object.freeze({
    id: "shiningspear",
    ru: "Иррикшад (Сверкающие Копья)",
    en: "Shining Spears",
    group: "Путь Воина",
    attackLimit: 2,
    attackLimitGrade: "next",
    attackLimitCondition: "верхом на скакуне или гравибайке",
    weaponMatchesLimit: () => true,
    grades: Object.freeze({
      novice: "Operate (Aeronautica); профиль лазерного/звёздного копья; Верховный Удар — переброс урона; обращение броска против Судьбы/Бесчестия",
      next: "Лимит атак = 2 (скакун/гравибайк); Devastating (1) на лазерном/звёздном копье; +1 Dmg копья за убийство (до Inf.b)",
      master: "На гравибайке игнорирует Blast/Graviton/Haywire/Linger/Smoke; убийство чемпиона восстанавливает +1 Очко Судьбы",
      lost: "Вызов чемпиона: +1d10 Dmg и +WS.b Pen в ближнем бою против выбранного чемпиона"
    }),
    testMods(_actor, gradeIdx, { skillKey, spec }) {
      const out = [];
      if (gradeIdx >= 2 && skillKey === "operate" && (!spec || specialtyMatches(spec, "Aeronautica"))) {
        out.push(_makeModRow("path#shiningspear#jetbike", "Сияющие Копья",
          "Сияющие Копья (Мастер): на гравибайке игнорирует шаблоны Blast, Graviton, Haywire, Linger, Smoke", {
            mod: 0, auto: true, note: "Игнор шаблонов при движении на гравибайке"
          }));
      }
      return out;
    },
    attackMods(actor, gradeIdx, { isMelee, weapon, mounted = false, targetIsChampion = false }) {
      const fx = { pen: 0, bonusDice: 0, maxAttacks: 1, addProps: [], notes: [] };
      if (gradeIdx >= 1) {
        if (mounted || !weapon) {
          fx.maxAttacks = 2;
          fx.notes.push("Сияющие Копья (Идущий): лимит атак в ход = 2 (на скакуне / гравибайке)");
        }
        if (_isLanceWeapon(weapon)) {
          fx.addProps.push({ key: "devastating", rating: 1 });
          fx.notes.push("Сияющие Копья (Идущий): лазерное/звёздное копьё получает Devastating (1)");
        }
      }
      if (gradeIdx >= 3 && targetIsChampion) {
        fx.bonusDice += 1;
        if (isMelee) fx.pen += _charBonus(actor, "ws");
        fx.notes.push(`Сияющие Копья (Заблудившийся, дуэль с чемпионом): +1d10 Dmg${isMelee ? `, +${_charBonus(actor, "ws")} Pen` : ""}`);
      }
      return fx;
    }
  }),

  darkreaper: Object.freeze({
    id: "darkreaper",
    ru: "ОтБуанна (Тёмные Жнецы)",
    en: "Dark Reapers",
    group: "Путь Воина",
    attackLimit: 2,
    attackLimitGrade: "next",
    attackLimitCondition: "эльдарское тяжёлое оружие",
    weaponMatchesLimit: (w) => !w || _isHeavyWeapon(w),
    grades: Object.freeze({
      novice: "Подавление: врагам −BS.b×2; +2 BS за каждого подавленного врага (до +30)",
      next: "Лимит атак = 2 (тяжёлое эльдарское оружие); +BS.b Dmg по подавленным; подавление на 2 раунда; штрафы к BS уполовиниваются (▼)",
      master: "Увеличение очереди Сюрикен/Ракетного на до BS.b (5+ даёт Surge); передача Прицеливания отряду",
      lost: "+20 BS из Сюрикен/Ракетного оружия; игнор укрытий, скорости, высоты, ближнего боя и заложников"
    }),
    testMods(_actor, gradeIdx, { skillKey, charKey }) {
      const out = [];
      if (gradeIdx >= 1 && !skillKey && charKey === "bs") {
        out.push(_makeModRow("path#darkreaper#halfPen", "Тёмные Жнецы",
          "Тёмные Жнецы (Идущий): все внешние штрафы к BS уменьшаются вдвое (окр.▼)", {
            mod: 0, auto: true, note: "Уполовинивает все штрафы BS (окр.▼)"
          }));
      }
      if (gradeIdx >= 3 && !skillKey && charKey === "bs") {
        out.push(_makeModRow("path#darkreaper#lostBs", "Тёмные Жнецы",
          "Тёмные Жнецы (Заблудившийся): +20 BS из Сюрикен/Ракетного оружия (игнор укрытий/скорости/высоты)", { mod: 20, auto: false }));
      }
      return out;
    },
    attackMods(actor, gradeIdx, { isMelee, weapon, targetPinned = false }) {
      const fx = { hitMod: 0, dmg: 0, ignoreCover: false, halveBsPenalties: false, maxAttacks: 1, notes: [] };
      if (gradeIdx >= 1 && (!weapon || _isHeavyWeapon(weapon))) {
        fx.maxAttacks = 2;
        fx.notes.push("Тёмные Жнецы (Идущий): лимит атак в ход = 2 (тяжёлое эльдарское оружие)");
      }
      if (gradeIdx >= 1 && !isMelee) {
        fx.halveBsPenalties = true;
        if (targetPinned) {
          const bsb = _charBonus(actor, "bs");
          fx.dmg += bsb;
          fx.notes.push(`Тёмные Жнецы (Идущий, подавленная цель): +${bsb} Dmg (+BS.b)`);
        }
      }
      if (gradeIdx >= 3 && !isMelee && (!weapon || _isShurikenWeapon(weapon) || _isRocketOrLauncherWeapon(weapon))) {
        fx.hitMod += 20;
        fx.ignoreCover = true;
        fx.notes.push("Тёмные Жнецы (Заблудившийся): +20 BS, игнор укрытий, скорости, высоты и ближнего боя");
      }
      return fx;
    }
  }),

  shadowspectre: Object.freeze({
    id: "shadowspectre",
    ru: "ОтТанн (Теневые Фантомы)",
    en: "Shadow Spectres",
    group: "Путь Воина",
    attackLimit: 1,
    attackLimitGrade: "next",
    attackLimitCondition: "система объединённого огня «Призрачный Свет» (до 10 Фантомов)",
    weaponMatchesLimit: (w) => !w || _isPrismWeapon(w),
    grades: Object.freeze({
      novice: "В воздухе на крыльях без движения: +10 Stealth за раунд (до +30, сбрасывается после стрельбы)",
      next: "«Призрачный Свет»: до 10 Фантомов в 30 м питают Катализатор (+1 Prisma/ход, +1d10 Dmg)",
      master: "Tech-Use(I)+10 → +1 к Prisma призматического оружия; во главе отряда радиус Призрачного Света 50 м",
      lost: "Tech-Use(I)−30 → добавляет Melta призматическому оружию (тратит весь магазин)"
    }),
    testMods(_actor, gradeIdx, { skillKey }) {
      const out = [];
      if (gradeIdx >= 0 && skillKey === "stealth") {
        out.push(_makeModRow("path#shadowspectre#hoverStealth", "Теневые Фантомы",
          "Теневые Фантомы (Новичок): +10 к Скрытности за раунд без движения в воздухе (до +30)", { mod: 10, auto: false }));
      }
      if (gradeIdx >= 2 && skillKey === "techUse") {
        out.push(_makeModRow("path#shadowspectre#prismaTune", "Теневые Фантомы",
          "Теневые Фантомы (Мастер): +10 Tech-Use на усиление Prisma (+1)", { mod: 10, auto: false }));
      }
      return out;
    },
    attackMods(_actor, gradeIdx, { isMelee, weapon, ghostlightActive = false }) {
      const fx = { bonusDice: 0, maxAttacks: 1, notes: [] };
      if (gradeIdx >= 1 && !isMelee && (!weapon || _isPrismWeapon(weapon))) {
        if (ghostlightActive) {
          fx.bonusDice += 1;
          fx.notes.push("Теневые Фантомы (Призрачный Свет — Катализатор): +1d10 Dmg, +1 Prisma/ход");
        } else {
          fx.notes.push("Теневые Фантомы (Идущий): доступен объединённый огонь «Призрачный Свет» (+1d10 Dmg Катализатору)");
        }
      }
      return fx;
    }
  }),

  eagle: Object.freeze({
    id: "eagle",
    ru: "Амон Харакхт (Орлиные Пилоты)",
    en: "Crimson Hunters / Eagle Pilots",
    group: "Путь Воина",
    attackLimit: 1,
    attackLimitGrade: "next",
    attackLimitCondition: "роль экипажа техники (+10 на тесты роли, 2 роли на Мастере)",
    weaponMatchesLimit: () => true,
    grades: Object.freeze({
      novice: "Operate (Aeronautica); Screeching Steel работает на эльдарской технике (0 Усталости при 6+ бPR)",
      next: "+10 на все тесты выбранной роли экипажа; W+10 от Оглушения/Беспомощности; Командир +Autonomous (+5/+5/+5)",
      master: "Вторая роль экипажа (раздельная инициатива); одноместная техника +10 на все тесты; Autonomous (+5/+5/+5)",
      lost: "Душевная связь с техникой (6 ч медитации): техника получает Warded; Командир Autonomous (+10/+10/+10)"
    }),
    testMods(_actor, gradeIdx, { skillKey, spec }) {
      const out = [];
      if (gradeIdx >= 1 && skillKey === "operate" && (!spec || specialtyMatches(spec, "Aeronautica"))) {
        out.push(_makeModRow("path#eagle#crewRole", "Орлиные Пилоты",
          "Орлиные Пилоты (Идущий): +10 на все тесты в выбранной роли экипажа", { mod: 10, auto: false }));
      }
      if (gradeIdx >= 2 && skillKey === "operate") {
        out.push(_makeModRow("path#eagle#soloCraft", "Орлиные Пилоты",
          "Орлиные Пилоты (Мастер): +10 на все тесты в одноместной технике (или 2 роли экипажа)", { mod: 10, auto: false }));
      }
      return out;
    },
    attackMods(_actor, gradeIdx, { isMelee, targetIsVehicle = false }) {
      const fx = { hitMod: 0, maxAttacks: 1, notes: [] };
      if (gradeIdx >= 1 && !isMelee && targetIsVehicle) {
        fx.hitMod += 10;
        fx.notes.push("Орлиные Пилоты (Идущий+): +10 к бортовым тестам Стрелка/Пилота в роли экипажа");
      }
      return fx;
    }
  })
});

// ═════════════════════════════════════════════════════════════════════════════
// 2. MINOR_ASPECT_SPECS — Малые Воинские Аспекты («Книга Аэльдари», гл. II)
// ═════════════════════════════════════════════════════════════════════════════

export const MINOR_ASPECT_SPECS = Object.freeze({
  blindingClaws: Object.freeze({
    id: "blindingClaws",
    ru: "Йиррикиш-Гилиарстилл (Ослепляющие Когти)",
    en: "Blinding Claws",
    group: "Малые Аспекты",
    grades: Object.freeze({
      novice: "Athletics +1 ступень; Weapon Training (Plasma), Deflect Shot, Blade Shield; не сдвигаем при парировании щитом",
      next: "Щит +2 AP, силовой щит +10 (270°); +10 BS из плазменного оружия; единственный выстрел плазмы в раунд можно перебросить",
      master: "Непоколебимая Стойка: ещё +2 AP щита, +10 силового щита, −10 перегрузки, защита от Flush и всего кроме Warp Weapon",
      lost: "Делит AP и рейтинг щитов с соседними союзниками в Непоколебимой Стойке; переброс Парирования"
    }),
    testMods(_actor, gradeIdx, { skillKey, charKey }) {
      const out = [];
      if (gradeIdx >= 1 && !skillKey && charKey === "bs") {
        out.push(_makeModRow("path#blindingClaws#plasma", "Ослепляющие Когти",
          "Ослепляющие Когти (Идущий): +10 на стрельбу из плазменного оружия", { mod: 10, auto: false }));
      }
      if (gradeIdx >= 3 && skillKey === "parry") {
        out.push(_makeModRow("path#blindingClaws#parryReroll", "Ослепляющие Когти",
          "Ослепляющие Когти (Заблудившийся): переброс тестов Парирования в Непоколебимой Стойке", {
            mod: 0, auto: false, note: "Переброс тестов Парирования"
          }));
      }
      return out;
    },
    attackMods(_actor, gradeIdx, { isMelee, weapon }) {
      if (gradeIdx >= 1 && !isMelee && _isPlasmaWeapon(weapon)) {
        return { hitMod: 10, notes: ["Ослепляющие Когти (Идущий): +10 BS плазменным оружием (переброс при 1 выстреле в раунд)"] };
      }
      return {};
    }
  }),

  slicingOrbs: Object.freeze({
    id: "slicingOrbs",
    ru: "Буаниркейланн (Рассекающие Сферы)",
    en: "Slicing Orbs",
    group: "Малые Аспекты",
    grades: Object.freeze({
      novice: "Атака с фланга/тыла: +10 к атаке, цель −20 на Физическое избегание",
      next: "Прицельная атака +BS.b Dmg (+BS.b за Избирательную, +BS.b за фланг/тыл)",
      master: "До 3 перебросов метательного за бой; Преимущество на 1-й бросок метательного в раунд; 16+ непоглощ. → +1 атака",
      lost: "Метательное оружие (Thrown) получает Eldar Accurate и Eldar Precise"
    }),
    testMods(_actor, gradeIdx, { skillKey, charKey }) {
      const out = [];
      if (gradeIdx >= 0 && !skillKey && (charKey === "ws" || charKey === "bs")) {
        out.push(_makeModRow("path#slicingOrbs#flank", "Рассекающие Сферы",
          "Рассекающие Сферы (Новичок): +10 атака не с передней арки (цель −20 Избегание)", { mod: 10, auto: false }));
      }
      if (gradeIdx >= 2 && !skillKey && charKey === "bs") {
        out.push(_makeModRow("path#slicingOrbs#thrownAdv", "Рассекающие Сферы",
          "Рассекающие Сферы (Мастер): Преимущество на 1-й бросок метательного оружия в раунд", { mod: 0, adv: true, auto: false }));
      }
      return out;
    },
    attackMods(actor, gradeIdx, { weapon, aimed = false, targetFlanked = false }) {
      const fx = { hitMod: 0, dmg: 0, targetEvadeMod: 0, addProps: [], notes: [] };
      if (gradeIdx >= 0 && targetFlanked) {
        fx.hitMod += 10;
        fx.targetEvadeMod -= 20;
        fx.notes.push("Рассекающие Сферы (Новичок, фланг/тыл): +10 к атаке, цели −20 Избегание");
      }
      if (gradeIdx >= 1 && aimed) {
        const bsb = _charBonus(actor, "bs");
        const mult = targetFlanked ? 2 : 1;
        fx.dmg += bsb * mult;
        fx.notes.push(`Рассекающие Сферы (Идущий, Прицеливание${targetFlanked ? " + фланг" : ""}): +${bsb * mult} Dmg`);
      }
      if (gradeIdx >= 3 && _isThrownWeapon(weapon)) {
        fx.addProps.push({ key: "eldarAccurate" }, { key: "eldarPrecise" });
        fx.notes.push("Рассекающие Сферы (Заблудившийся): Thrown получает Eldar Accurate и Eldar Precise");
      }
      return fx;
    }
  }),

  crystalDragons: Object.freeze({
    id: "crystalDragons",
    ru: "Субарнсубаст-Куром (Кристальные Драконы)",
    en: "Crystal Dragons",
    group: "Малые Аспекты",
    grades: Object.freeze({
      novice: "Medicae +1 ступень; перенос раненых эльдар +4 S.b; Преимущество против Трудного Ландшафта",
      next: "+30 крафт Химии (без Монотонности); доп. Полудвижение к тяжело/критически раненому союзнику",
      master: "+1 ОД на медицинскую помощь; Полудействие считает эльдара Легкораненным для следующего Medicae",
      lost: "Автоуспех Страха и Подавления ради спасения союзного эльдара; Best.Q медикаменты ×3 с удвоенным эффектом"
    }),
    testMods(_actor, gradeIdx, { skillKey, charKey, spec }) {
      const out = [];
      if (gradeIdx >= 0 && (skillKey === "athletics" || skillKey === "acrobatics" || (!skillKey && charKey === "ag"))) {
        out.push(_makeModRow("path#crystalDragons#terrain", "Кристальные Драконы",
          "Кристальные Драконы (Новичок): Преимущество на тесты против Трудного Ландшафта", { mod: 0, adv: true, auto: false }));
      }
      if (gradeIdx >= 1 && (skillKey === "trade" || skillKey === "scholasticLore") && (!spec || specialtyMatches(spec, "Chymist") || specialtyMatches(spec, "Chymistry"))) {
        out.push(_makeModRow("path#crystalDragons#chem", "Кристальные Драконы",
          "Кристальные Драконы (Идущий): +30 на крафт Химии (без Монотонности)", { mod: 30, auto: false }));
      }
      if (gradeIdx >= 3 && !skillKey && charKey === "wp") {
        out.push(_makeModRow("path#crystalDragons#saveFear", "Кристальные Драконы",
          "Кристальные Драконы (Заблудившийся): автоуспех Страха и Подавления при спасении союзного эльдара", {
            mod: 0, auto: false, note: "Автоуспех Страха/Подавления ради спасения эльдара"
          }));
      }
      return out;
    },
    attackMods() { return {}; }
  }),

  goldenRaptors: Object.freeze({
    id: "goldenRaptors",
    ru: "Арисэдар (Золотые Рапторы)",
    en: "Golden Raptors",
    group: "Малые Аспекты",
    grades: Object.freeze({
      novice: "Parry +1 ступень; Ambidextrous, TWW (Melee), Bodyguard, Blade Dancer; отдельные стойки на ТК-руки",
      next: "+1 ТК-рука, +WS.b м; враги −10 в ближнем бою за каждую вооружённую ТК-руку (до −30); контратаки по ТК-рукам",
      master: "+2 ТК-руки; двуручные мечи в 1 ТК-руке; +10 к Parry за вооружённую ТК-руку (до +30)",
      lost: "Переброс 1-й рукопашной атаки и приёмов до числа активных ТК-рук"
    }),
    testMods(_actor, gradeIdx, { skillKey }) {
      const out = [];
      if (gradeIdx >= 2 && skillKey === "parry") {
        out.push(_makeModRow("path#goldenRaptors#tkParry", "Золотые Рапторы",
          "Золотые Рапторы (Мастер): +10 к Парированию за каждую телекинетическую руку с оружием (до +30)", { mod: 10, auto: false }));
      }
      return out;
    },
    attackMods(_actor, gradeIdx, { isMelee }) {
      if (gradeIdx >= 3 && isMelee) {
        return { notes: ["Золотые Рапторы (Заблудившийся): переброс 1-й рукопашной атаки и приёмов по числу активных ТК-рук"] };
      }
      return {};
    }
  }),

  coiledSerpents: Object.freeze({
    id: "coiledSerpents",
    ru: "Сэймаинаарин (Свернувшиеся Змеи)",
    en: "Coiled Serpents",
    group: "Малые Аспекты",
    grades: Object.freeze({
      novice: "Interrogate +1 ступень; Scrutiny/Psyniscience раскрывает точное Cor/Безумие эльдара; −W.b урона в пытках",
      next: "+10 Scrutiny; +Cor цели к Interrogate против неё; −1d5 Cor от внешних источников",
      master: "Ещё +10 Scrutiny (итого +20); Scholastic Lore (Legend) усиливает пытки против Хаоса или снимает Cor/Безумие",
      lost: "Касание обжигает грешников/хаоситов (W+30 / W+0); касание лба автоматически раскрывает Cor"
    }),
    testMods(_actor, gradeIdx, { skillKey }) {
      const out = [];
      if (gradeIdx >= 1 && skillKey === "scrutiny") {
        const mod = gradeIdx >= 2 ? 20 : 10;
        out.push(_makeModRow("path#coiledSerpents#scrutiny", "Свернувшиеся Змеи",
          `Свернувшиеся Змеи (${gradeIdx >= 2 ? "Мастер" : "Идущий"}): +${mod} к Проницательности`, { mod, auto: true }));
      }
      if (gradeIdx >= 1 && skillKey === "interrogate") {
        out.push(_makeModRow("path#coiledSerpents#interrogate", "Свернувшиеся Змеи",
          "Свернувшиеся Змеи (Идущий): +значение Cor цели на тесты Допроса против неё", {
            mod: 0, auto: false, note: "+Cor цели к Допросу"
          }));
      }
      return out;
    },
    attackMods() { return {}; }
  }),

  ebonTalons: Object.freeze({
    id: "ebonTalons",
    ru: "Дорча-Гилиарстилл (Чёрные Когти)",
    en: "Ebon Talons",
    group: "Малые Аспекты",
    attackLimit: 4,
    attackLimitGrade: "lost",
    attackLimitCondition: "безоружные атаки каждой конечностью",
    grades: Object.freeze({
      novice: "Athletics +1; Unarmed Warrior/Master; Unnatural S/T (+1); Natural Weapons (2); −20 не-безоружным оружием",
      next: "Unnatural S/T (+1); Natural Weapons (4); Преимущество по целям после Напролом/Захвата",
      master: "Unnatural S/T (+1); Deadly Natural Weapons (6); доп. атака второй рукой при избегании цели",
      lost: "Unnatural S/T (+1); 4 ОД и лимит атак в ход = 4 (по конечности)"
    }),
    testMods() { return []; },
    attackMods(_actor, gradeIdx, { isMelee }) {
      if (gradeIdx >= 3 && isMelee) {
        return { maxAttacks: 4, notes: ["Чёрные Когти (Заблудившийся): лимит атак в ход = 4 (каждой конечностью)"] };
      }
      return {};
    }
  })
});

// ═════════════════════════════════════════════════════════════════════════════
// 3. SEER_PATH_SPECS — все 6 Путей Видящих («Книга Аэльдари», гл. II)
// ═════════════════════════════════════════════════════════════════════════════

export const SEER_PATH_SPECS = Object.freeze({
  warlock: Object.freeze({
    id: "warlock",
    ru: "Путь Варлока",
    en: "Path of the Warlock",
    group: "Путь Видящих",
    grades: Object.freeze({
      novice: "Parry, Psyniscience; Дисциплина Варлока; +5×бPR Command во главе стражей/аспектников",
      next: "Secrets of the Seer; Unnatural W (+2); убийство Ведьминым/Поющим оружием → W+20 за +1 ОД",
      master: "Ведьмино/Поющее оружие получает Sanctified (или Extreme 9/−1); убийство снижает стоимость психосилы на 1 ОД",
      lost: "Unnatural W (+2); +½бPR(окр.▲) к Pen всех атак"
    }),
    testMods(actor, gradeIdx, { skillKey }) {
      const out = [];
      if (gradeIdx >= 0 && skillKey === "command") {
        const bpr = _basePsyRating(actor);
        if (bpr > 0) {
          out.push(_makeModRow("path#warlock#cmd", "Путь Варлока",
            `Путь Варлока (Новичок): +${bpr * 5} (+5×бPR) к Командованию стражами и аспектниками`, { mod: bpr * 5, auto: false }));
        }
      }
      return out;
    },
    attackMods(actor, gradeIdx, { weapon }) {
      const fx = { pen: 0, addProps: [], notes: [] };
      if (gradeIdx >= 2 && _isWitchOrSingingWeapon(weapon)) {
        fx.addProps.push({ key: "sanctified" });
        fx.notes.push("Путь Варлока (Мастер): Ведьмино/Поющее оружие получает Sanctified (или Extreme 9/−1)");
      }
      if (gradeIdx >= 3) {
        const penAdd = Math.ceil(_basePsyRating(actor) / 2);
        if (penAdd > 0) {
          fx.pen += penAdd;
          fx.notes.push(`Путь Варлока (Заблудившийся): +${penAdd} Pen (+½бPR окр.▲) ко всем атакам`);
        }
      }
      return fx;
    }
  }),

  spiritseer: Object.freeze({
    id: "spiritseer",
    ru: "Путь Духовидца",
    en: "Path of the Spiritseer",
    group: "Путь Видящих",
    grades: Object.freeze({
      novice: "Psyniscience, Trade (Jeweler); Командование психокостяными конструктами через Tech-Use(W)",
      next: "Unnatural W (+2); 1/бой W+10 усиливает конструкт (+1 ступень навыков, +W.b×2 хар-к, +W.b Init)",
      master: "Конструкты в W.b м получают Fanatic и +2 реакции; +1 на все тесты (кроме T) за конструкта (до +20)",
      lost: "Unnatural W (+2); W.b+I.b стартовых успехов на Командование конструктами"
    }),
    testMods(_actor, gradeIdx, { skillKey, charKey }) {
      const out = [];
      if (gradeIdx >= 0 && (skillKey === "techUse" || skillKey === "command")) {
        out.push(_makeModRow("path#spiritseer#cmd", "Путь Духовидца",
          "Путь Духовидца (Новичок): Командование психокостяными конструктами через Tech-Use(W)", {
            mod: 0, auto: false, note: "Tech-Use(W) вместо Command(F) для конструктов"
          }));
      }
      if (gradeIdx >= 2 && charKey !== "t") {
        out.push(_makeModRow("path#spiritseer#constructs", "Путь Духовидца",
          "Путь Духовидца (Мастер): +1 на все тесты (кроме T) за каждого конструкта в битве (до +20)", {
            mod: 0, auto: false, note: "+1 за конструкта в бою (до +20)"
          }));
      }
      return out;
    },
    attackMods() { return {}; }
  }),

  bonesinger: Object.freeze({
    id: "bonesinger",
    ru: "Путь Певца Кости",
    en: "Path of the Bonesinger",
    group: "Путь Видящих",
    grades: Object.freeze({
      novice: "Forbidden Lore (Bonesinger), Trade (Musician); смена с психокостью −2 ч; крафт +5×бPR",
      next: "Unnatural W (+2); Unnatural F (+2) при работе с психокостью (полные СУ); экстренный ремонт психокости 1/сцену",
      master: "Unnatural F (+4) при работе с психокостью; секреты пустотных кораблей и сверхтяжёлой техники",
      lost: "Unnatural W (+2); галактическая песнь (6 м / взгляд): врагам −10 BS и +10 WS (×2 психокостяным)"
    }),
    testMods(actor, gradeIdx, { skillKey, spec }) {
      const out = [];
      if (gradeIdx >= 0 && (
        (skillKey === "forbiddenLore" && (!spec || specialtyMatches(spec, "Bonesinger")))
        || (skillKey === "trade" && (!spec || specialtyMatches(spec, "Musician")))
      )) {
        const bpr = _basePsyRating(actor);
        if (bpr > 0) {
          out.push(_makeModRow("path#bonesinger#craft", "Путь Певца Кости",
            `Путь Певца Кости: +${bpr * 5} (+5×бPR) к крафту и песнопению с психокостью`, { mod: bpr * 5, auto: false }));
        }
      }
      return out;
    },
    attackMods() { return {}; }
  }),

  farseer: Object.freeze({
    id: "farseer",
    ru: "Путь Провидца",
    en: "Path of the Farseer",
    group: "Путь Видящих",
    grades: Object.freeze({
      novice: "Forbidden Lore (Warp, Daemons, Psykers), Psyniscience; обмен эPR ↔ СУ 3:1; W−10 → +W.b эPR не-атакующим",
      next: "Unnatural W (+2); игнор/перенаправление своих феноменов; уполовинивает внешние штрафы манифестации",
      master: "Unnatural W (+2); Command(W)+5×бPR; +30 психосилам Прорицания; ×3 СУ на Psyniscience; бPR×3 СУ в начале боя",
      lost: "Unnatural W (+2); Psyniscience(P)−40 → +3×СУ на Избегание или снижение попаданий; Кристаллизация"
    }),
    testMods(actor, gradeIdx, { skillKey }) {
      const out = [];
      if (gradeIdx >= 2 && skillKey === "command") {
        const bpr = _basePsyRating(actor);
        if (bpr > 0) {
          out.push(_makeModRow("path#farseer#cmd", "Путь Провидца",
            `Путь Провидца (Мастер): Command(W) +${bpr * 5} (+5×бPR) для эльдар`, { mod: bpr * 5, auto: false }));
        }
      }
      if (gradeIdx >= 2 && skillKey === "psyniscience") {
        out.push(_makeModRow("path#farseer#psyni", "Путь Провидца",
          "Путь Провидца (Мастер): утраивает Успехи Psyniscience при поиске варп-следов и судьбы (+30 Прорицание)", {
            mod: 0, auto: false, note: "×3 Успехи Psyniscience; +30 психосилам Прорицания"
          }));
      }
      return out;
    },
    attackMods() { return {}; }
  }),

  wayseer: Object.freeze({
    id: "wayseer",
    ru: "Путь Путевидца",
    en: "Path of the Wayseer",
    group: "Путь Видящих",
    grades: Object.freeze({
      novice: "Управление Защитными рунами Паутины (FL SercamBelach+20 без ритуальной формы); наблюдение через врата",
      next: "Восстановление защитных рун (8 ч / 4 ч); открытие стабильного маршрута между вратами сектора",
      master: "Медитация обнаруживает врата в секторе; FL(SercamBelach)−40 насильно открывает чужие врата",
      lost: "Путешествие по Паутине в психической форме (Hoverer 10, Phase); +30 на все тесты FL(SercamBelach)"
    }),
    testMods(_actor, gradeIdx, { skillKey, spec }) {
      const out = [];
      if (gradeIdx >= 3 && skillKey === "forbiddenLore" && (!spec || specialtyMatches(spec, "SercamBelach"))) {
        out.push(_makeModRow("path#wayseer#sercam", "Путь Путевидца",
          "Путь Путевидца (Заблудившийся): +30 на все тесты Forbidden Lore (SercamBelach)", { mod: 30, auto: true }));
      }
      return out;
    },
    attackMods() { return {}; }
  }),

  civilPsyker: Object.freeze({
    id: "civilPsyker",
    ru: "Путь Гражданского Псайкера",
    en: "Path of the Civilian Psyker",
    group: "Путь Видящих",
    grades: Object.freeze({
      novice: "1 фундаментальная/редкая не-эльдарская дисциплина; +10 на мирное применение психосил выбранной дисциплины",
      next: "Выбранный навык получает +бPR×2 на все тесты",
      master: "+2 навыка с +бPR×2 ИЛИ усиление выбранного навыка до +бPR×3",
      lost: "Unnatural W (+1); переход на иной Путь Видящего до Мастера/Заблудившегося"
    }),
    testMods(actor, gradeIdx, { skillKey }) {
      const out = [];
      const chosen = String(_getFlag(actor, "civilPsykerSkill") || actor?.system?.civilPsykerSkill || "").trim();
      const bpr = _basePsyRating(actor);
      if (gradeIdx >= 1 && bpr > 0 && skillKey && chosen && _norm(chosen) === _norm(skillKey)) {
        const mult = gradeIdx >= 2 ? 3 : 2;
        out.push(_makeModRow("path#civilPsyker#skill", "Путь Гражданского Псайкера",
          `Гражданский Псайкер: +${bpr * mult} (+бPR×${mult}) на выбранный навык`, { mod: bpr * mult, auto: true }));
      }
      return out;
    },
    attackMods() { return {}; }
  })
});

// ═════════════════════════════════════════════════════════════════════════════
// 4. CIVILIAN_PATH_SPECS — Гражданские Пути («Книга Аэльдари», гл. II)
// ═════════════════════════════════════════════════════════════════════════════

export const CIVILIAN_PATH_SPECS = Object.freeze({
  outcast: Object.freeze({
    id: "outcast",
    ru: "Путь Изгоя (Отступника)",
    en: "Path of the Outcast",
    group: "Прочие Пути",
    grades: Object.freeze({
      novice: "+1 дополнительная Склонность (без пересчёта XP при завершении пути)",
      next: "Cheap Shot на одноручное оружие (1 ч); +10 Реквизиция у отступников; +20 обыск трупов; Прицеливание → +1 Успех на атаку",
      master: "Элитные архетипы Корсаров и Рейнджеров дешевле на 1000 XP; обучение 2 путям сразу",
      lost: "Переход на Путь Проклятия (сохраняет бонусы Изгоя)"
    }),
    testMods(_actor, gradeIdx, { skillKey, charKey }) {
      const out = [];
      if (gradeIdx >= 1) {
        if (skillKey === "commerce" || (!skillKey && charKey === "inf")) {
          out.push(_makeModRow("path#outcast#req", "Путь Изгоя",
            "Путь Изгоя (Идущий): +10 на Реквизицию у эльдар-отступников", { mod: 10, auto: false }));
        }
        if (skillKey === "awareness") {
          out.push(_makeModRow("path#outcast#loot", "Путь Изгоя",
            "Путь Изгоя (Идущий): +20 на изучение трупов на предмет снаряжения", { mod: 20, auto: false }));
        }
        if (!skillKey && (charKey === "ws" || charKey === "bs")) {
          out.push(_makeModRow("path#outcast#aim", "Путь Изгоя",
            "Путь Изгоя (Идущий): при Прицеливании +1 Успех на атаку (может обратить провал в успех)", {
              mod: 0, deg: 1, auto: false
            }));
        }
      }
      return out;
    },
    attackMods(_actor, gradeIdx, { aimed = false }) {
      if (gradeIdx >= 1 && aimed) {
        return {
          deg: 1,
          notes: ["Путь Изгоя (Идущий, Прицеливание): +1 Успех на атаку (потенциально превращает провал в успех)"]
        };
      }
      return {};
    }
  }),

  artisan: Object.freeze({
    id: "artisan",
    ru: "Путь Ремесленника",
    en: "Path of the Artisan",
    group: "Прочие Пути",
    grades: Object.freeze({
      novice: "4 Trade (+10, смена −2 ч, +1d5 СУ); +20 на установку модификаций",
      next: "Mastery в Trade вдвое снижает банк успехов и даёт таланты Крафта; Best.Q+ снимает 1d10 Безумия",
      master: "Улучшенный банк успехов крафта (Poor /8, Comm /2, Good ×1, Best ×7)",
      lost: "Только Best.Q+; считается за 5 мастеров, втрое быстрее смены"
    }),
    testMods(_actor, gradeIdx, { skillKey }) {
      const out = [];
      if (gradeIdx >= 0 && (skillKey === "techUse" || skillKey === "trade")) {
        out.push(_makeModRow("path#artisan#modInstall", "Путь Ремесленника",
          "Путь Ремесленника (Новичок): +20 на установку модификаций", { mod: 20, auto: false }));
      }
      if (gradeIdx >= 0 && skillKey === "trade") {
        out.push(_makeModRow("path#artisan#trade", "Путь Ремесленника",
          "Путь Ремесленника (Новичок): +10 на 4 выбранных ремесла (+1d5 СУ, смена −2 ч)", { mod: 10, auto: false }));
      }
      return out;
    },
    attackMods() { return {}; }
  }),

  vaul: Object.freeze({
    id: "vaul",
    ru: "Путь Ваула",
    en: "Path of Vaul",
    group: "Прочие Пути",
    grades: Object.freeze({
      novice: "+30 при крафте эльдарских предметов R3+; крит. провал → 2 Усталости за 1 Успех",
      next: "Использует навыки ассистентов-эльдар; −I.b×20 банка за каждого ассистента с другого Пути (до 5)",
      master: "Преимущество соло на не-психокостяной крафт/исследование; с Mastery +30 и −I.b×100 банка",
      lost: "Только Best.Q+; считается за 5 мастеров, втрое быстрее смены"
    }),
    testMods(_actor, gradeIdx, { skillKey }) {
      const out = [];
      if (gradeIdx >= 0 && (skillKey === "trade" || skillKey === "techUse")) {
        out.push(_makeModRow("path#vaul#r3craft", "Путь Ваула",
          "Путь Ваула (Новичок): +30 на крафт эльдарских предметов Редкости R3 и выше", { mod: 30, auto: false }));
      }
      if (gradeIdx >= 2 && (skillKey === "trade" || skillKey === "techUse")) {
        out.push(_makeModRow("path#vaul#soloAdv", "Путь Ваула",
          "Путь Ваула (Мастер): Преимущество соло на крафт/исследования (не-психокость); с Mastery ещё +30", {
            mod: 0, adv: true, auto: false
          }));
      }
      return out;
    },
    attackMods() { return {}; }
  }),

  titanHelm: Object.freeze({
    id: "titanHelm",
    ru: "Путь Рулевого Титана",
    en: "Path of the Titan Helmsman",
    group: "Прочие Пути",
    grades: Object.freeze({
      novice: "+10 на все тесты при управлении Боевым Шагоходом, Стражем-марионеткой или Лордом-марионеткой",
      next: "Доступ и +10 на управление Призрачным Рыцарем",
      master: "Доступ и +10 на управление Титаном Ревенант",
      lost: "С двумя братьями/сёстрами — доступ и +10 на управление Титаном Фантом"
    }),
    testMods(_actor, gradeIdx, { skillKey }) {
      const out = [];
      if (gradeIdx >= 0 && (skillKey === "operate" || !skillKey)) {
        const tierLabel = gradeIdx >= 3 ? "до Титана Фантом"
          : gradeIdx >= 2 ? "до Титана Ревенант"
          : gradeIdx >= 1 ? "до Призрачного Рыцаря"
          : "Боевого Шагохода / Стража- или Лорда-марионетки";
        out.push(_makeModRow("path#titanHelm#walker", "Путь Рулевого Титана",
          `Путь Рулевого Титана: +10 на все тесты при управлении шагоходом / Титаном (${tierLabel})`, {
            mod: 10, auto: false
          }));
      }
      return out;
    },
    attackMods(_actor, gradeIdx, { pilotingWalker = false }) {
      if (gradeIdx >= 0 && pilotingWalker) {
        return { hitMod: 10, notes: ["Путь Рулевого Титана: +10 на все тесты при управлении шагоходом / Титаном"] };
      }
      return {};
    }
  })
});

function _canonicalPathKey(rawKey) {
  const raw = String(rawKey || "").trim();
  if (!raw) return "";
  if (
    WARRIOR_ASPECT_SPECS[raw] || MINOR_ASPECT_SPECS[raw]
    || SEER_PATH_SPECS[raw] || CIVILIAN_PATH_SPECS[raw]
  ) return raw;
  const n = _norm(raw);
  const compact = n.replace(/[\s_-]+/g, "");
  return PATH_KEY_ALIASES[n] || PATH_KEY_ALIASES[compact] || raw;
}

// ═════════════════════════════════════════════════════════════════════════════
// 5. Маска Войны (Анн-тхаг) — resolveWarMaskState(actor)
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Разрешает состояние Маски Войны (`flags.warhammer-dbc.warMaskActive`) для персонажа
 * на Пути Воина, Малом Аспекте или Экзарха.
 */
export function resolveWarMaskState(actor) {
  const { all } = _normalizeActorPaths(actor);
  const walkedAspects = all.filter(r => Boolean(WARRIOR_ASPECT_SPECS[r.key] || MINOR_ASPECT_SPECS[r.key]));
  const exarch = _isExarchActor(actor, walkedAspects);
  const available = walkedAspects.length > 0 || exarch;

  if (!available) {
    return {
      available: false,
      active: false,
      warMaskActive: false,
      warMaskOff: false,
      fearImmune: false,
      insanityImmune: false,
      combatHorrorImmune: false,
      moraleMod: 0,
      frenzyControlMod: 0,
      socialPenalty: 0,
      permanentFrenzy: false,
      note: ""
    };
  }

  const rawFlag = _getFlag(actor, "warMaskActive");
  const active = Boolean(rawFlag);
  const permanentFrenzy = exarch || walkedAspects.some(a => a.grade === "lost");

  if (active) {
    return {
      available: true,
      active: true,
      warMaskActive: true,
      warMaskOff: false,
      fearImmune: true,
      insanityImmune: true,
      combatHorrorImmune: true,
      moraleMod: 10,
      frenzyControlMod: 30,
      socialPenalty: -10,
      permanentFrenzy,
      note: "Маска Войны активна: защита от Страха, Безумия и травм ужаса боя (+10 Мораль, +30 контроль Ярости); −10 мирному Обаянию/Эмпатии вне боя"
    };
  }

  return {
    available: true,
    active: false,
    warMaskActive: false,
    warMaskOff: true,
    fearImmune: false,
    insanityImmune: false,
    combatHorrorImmune: false,
    moraleMod: 0,
    frenzyControlMod: 0,
    socialPenalty: 0,
    permanentFrenzy,
    note: "Маска Войны снята: обычное социальное взаимодействие, без защиты от ужасов боя"
  };
}

// ═════════════════════════════════════════════════════════════════════════════
// 6. Скидка Пути Изгоя (−1000 XP на Корсаров / Рейнджеров)
// ═════════════════════════════════════════════════════════════════════════════

const OUTCAST_DISCOUNT_TOKENS = Object.freeze([
  "корсар", "corsair", "анратх", "anhrathe",
  "феларх", "felarch", "присягнувшие клинки", "sworn blade",
  "пустотный сновидец", "void dreamer",
  "следопыт", "рейнджер", "ranger", "pathfinder",
  "эшаирр", "eshairr", "странник хоека", "hoec", "ступающий", "wayfarer"
]);

/**
 * Проверяет, имеет ли персонаж скидку −1000 XP Пути Изгоя (Мастер / Заблудившийся)
 * на указанный элитный архетип Корсаров или Рейнджеров.
 */
export function isOutcastDiscountElite(actor, eliteKeyOrName) {
  if (!actor || !eliteKeyOrName) return false;
  const { all } = _normalizeActorPaths(actor);
  const outcastRow = all.find(r => r.key === "outcast");
  if (!outcastRow || outcastRow.gradeIdx < 2) return false; // Мастер (2) или Заблудившийся (3)

  const rawName = typeof eliteKeyOrName === "string"
    ? eliteKeyOrName
    : `${eliteKeyOrName.name || ""} ${eliteKeyOrName.key || ""} ${eliteKeyOrName.en || ""}`;
  const hay = _norm(rawName);
  if (!hay) return false;
  return OUTCAST_DISCOUNT_TOKENS.some(tok => hay.includes(tok));
}

// ═════════════════════════════════════════════════════════════════════════════
// 7. Единый рантайм-API: Passives, TestMods, AttackMods
// ═════════════════════════════════════════════════════════════════════════════

/**
 * Сводка всех активных и пройденных Путей Азуриана персонажа, Маски Войны,
 * лимита атак, производных модификаторов и скидки Изгоя.
 * Примечание: unnaturalBonus отражает кумулятивные Unnatural-бонусы из AELDARI_PATH_AUTO
 * (которые уже применяются в armor-stats.mjs через computePathPassives — не дублировать!).
 */
export function resolveAeldariPathPassives(actor) {
  const { all } = _normalizeActorPaths(actor);
  const warMask = resolveWarMaskState(actor);

  const walkedAspects = [];
  const activeAspects = [];
  const minorAspects = [];
  const seerPaths = [];
  const civilianPaths = [];
  const unnaturalBonus = {};
  const charValueBonus = {};
  const summaryChips = [];

  const out = {
    activeAspects,
    walkedAspects,
    isWalkingAspect: false,
    exarch: false,
    minorAspects,
    seerPaths,
    civilianPaths,
    warMask,
    initMod: 0,
    speedMod: 0,
    unnaturalBonus,
    charValueBonus,
    maxAttacks: 1,
    maxAttacksNote: "",
    outcastEliteDiscount: 0,
    summaryChips
  };

  if (!actor || !all.length) {
    out.exarch = warMask.available && _isExarchActor(actor, []);
    if (warMask.warMaskActive) summaryChips.push("Маска Войны активна (иммун. Страх/Безумие боя, −10 соц.)");
    return out;
  }

  for (const row of all) {
    // 1. Авто-Unnatural из AELDARI_PATH_AUTO (кумулятивно по градациям)
    const autoGrades = AELDARI_PATH_AUTO[row.key];
    if (autoGrades) {
      for (let i = 0; i <= row.gradeIdx; i++) {
        const auto = autoGrades[PATH_GRADE_ORDER[i]];
        if (auto?.charBonus) {
          for (const [k, v] of Object.entries(auto.charBonus)) {
            unnaturalBonus[k] = (unnaturalBonus[k] || 0) + v;
          }
        }
      }
    }

    // 2. Классификация по группам
    const wSpec = WARRIOR_ASPECT_SPECS[row.key];
    const mSpec = MINOR_ASPECT_SPECS[row.key];
    const sSpec = SEER_PATH_SPECS[row.key];
    const cSpec = CIVILIAN_PATH_SPECS[row.key];

    if (wSpec) {
      const entry = {
        key: row.key, grade: row.grade, gradeIdx: row.gradeIdx, active: row.active,
        ru: wSpec.ru, en: wSpec.en, attackLimit: wSpec.attackLimit
      };
      walkedAspects.push(entry);
      if (row.active) activeAspects.push(entry);
      if (typeof wSpec.derived === "function") wSpec.derived(actor, row.gradeIdx, out);

      const limGrade = _gradeIdx(wSpec.attackLimitGrade || "next");
      if (wSpec.attackLimit > out.maxAttacks && row.gradeIdx >= limGrade) {
        out.maxAttacks = wSpec.attackLimit;
        out.maxAttacksNote = `Лимит атак в ход: ${wSpec.attackLimit} (${wSpec.ru} — ${wSpec.attackLimitCondition})`;
      }
      summaryChips.push(`${wSpec.ru} (${row.grade})`);
    } else if (mSpec) {
      const entry = {
        key: row.key, grade: row.grade, gradeIdx: row.gradeIdx, active: row.active,
        ru: mSpec.ru, en: mSpec.en
      };
      minorAspects.push(entry);
      walkedAspects.push(entry);
      if (row.active) activeAspects.push(entry);
      if (mSpec.attackLimit && row.gradeIdx >= _gradeIdx(mSpec.attackLimitGrade || "lost") && mSpec.attackLimit > out.maxAttacks) {
        out.maxAttacks = mSpec.attackLimit;
        out.maxAttacksNote = `Лимит атак в ход: ${mSpec.attackLimit} (${mSpec.ru} — ${mSpec.attackLimitCondition})`;
      }
      summaryChips.push(`${mSpec.ru} (${row.grade})`);
    } else if (sSpec) {
      seerPaths.push({
        key: row.key, grade: row.grade, gradeIdx: row.gradeIdx, active: row.active,
        ru: sSpec.ru, en: sSpec.en
      });
      summaryChips.push(`${sSpec.ru} (${row.grade})`);
    } else if (cSpec) {
      civilianPaths.push({
        key: row.key, grade: row.grade, gradeIdx: row.gradeIdx, active: row.active,
        ru: cSpec.ru, en: cSpec.en
      });
      if (row.key === "outcast" && row.gradeIdx >= 2) {
        out.outcastEliteDiscount = 1000;
      }
      summaryChips.push(`${cSpec.ru} (${row.grade})`);
    }
  }

  out.isWalkingAspect = activeAspects.length > 0;
  out.exarch = _isExarchActor(actor, walkedAspects);

  if (warMask.warMaskActive) {
    summaryChips.push("Маска Войны активна (Страх/Безумие боя, +10 Мораль, −10 соц.)");
  } else if (warMask.warMaskOff) {
    summaryChips.push("Маска Войны снята");
  }
  if (out.outcastEliteDiscount > 0) {
    summaryChips.push("Путь Изгоя: −1000 XP Корсары/Рейнджеры");
  }

  return out;
}

/**
 * Модификаторы теста навыка/характеристики от Путей Азуриана и Маски Войны
 * в точном формате `talentTestMods`:
 *   [{ key, talent, label, mod, adv, dis, deg, degX2, auto, group, note }]
 */
export function aeldariPathTestMods(actor, { skillKey = "", charKey = "", spec = "" } = {}) {
  const out = [];
  if (!actor) return out;
  const sk = String(skillKey || "");
  const ck = String(charKey || "").toLowerCase();
  const sp = String(spec || "");

  // 1. Маска Войны (Анн-тхаг)
  const wm = resolveWarMaskState(actor);
  if (wm.warMaskActive) {
    if (!sk && ck === "wp") {
      out.push(_makeModRow("path#warMask#morale", "Маска Войны",
        "Маска Войны (Анн-тхаг): +10 на тесты Морали (иммунитет к Страху и Безумию ужасов боя)", {
          mod: 10, auto: false, note: "Иммунитет к Страху/Безумию боя; не действует против эльдар других миров-кораблей"
        }));
      out.push(_makeModRow("path#warMask#frenzy", "Маска Войны",
        "Маска Войны (Анн-тхаг): +30 на вход/выход из Ярости (автовыход вне боя)", {
          mod: 30, auto: false
        }));
    }
    if (sk === "charm" || sk === "scrutiny") {
      out.push(_makeModRow("path#warMask#social", "Маска Войны",
        "Маска Войны: −10 к мирному Обаянию и Эмпатии вне боя", {
          mod: -10, auto: true, note: "Активная Маска Войны подавляет мирные эмоции"
        }));
    }
  }

  // 2. Все достигнутые Пути персонажа
  const { all } = _normalizeActorPaths(actor);
  const ctx = { skillKey: sk, charKey: ck, spec: sp };
  for (const row of all) {
    const specDef = WARRIOR_ASPECT_SPECS[row.key]
      || MINOR_ASPECT_SPECS[row.key]
      || SEER_PATH_SPECS[row.key]
      || CIVILIAN_PATH_SPECS[row.key];
    if (!specDef || typeof specDef.testMods !== "function") continue;
    const rows = specDef.testMods(actor, row.gradeIdx, ctx);
    if (Array.isArray(rows) && rows.length) out.push(...rows);
  }
  return out;
}

/**
 * Боевые модификаторы атаки от Путей Азуриана (Аспекты, Малые Аспекты, Видящие, Изгой, Рулевой Титана).
 * → { hitMod, dmg, pen, bonusDice, deg, targetEvadeMod, ignoreCover, ignoreMeltaImmunity, halveBsPenalties, maxAttacks, addProps, notes }
 */
export function aeldariPathAttackMods(actor, opts = {}) {
  const out = {
    hitMod: 0,
    dmg: 0,
    pen: 0,
    bonusDice: 0,
    deg: 0,
    targetEvadeMod: 0,
    ignoreCover: false,
    ignoreMeltaImmunity: false,
    halveBsPenalties: false,
    maxAttacks: 1,
    addProps: [],
    notes: []
  };
  if (!actor) return out;
  const { all } = _normalizeActorPaths(actor);
  if (!all.length) return out;

  const seenProps = new Set();
  for (const row of all) {
    const specDef = WARRIOR_ASPECT_SPECS[row.key]
      || MINOR_ASPECT_SPECS[row.key]
      || SEER_PATH_SPECS[row.key]
      || CIVILIAN_PATH_SPECS[row.key];
    if (!specDef || typeof specDef.attackMods !== "function") continue;
    const fx = specDef.attackMods(actor, row.gradeIdx, opts || {});
    if (!fx || typeof fx !== "object") continue;
    out.hitMod += Number(fx.hitMod) || 0;
    out.dmg += Number(fx.dmg) || 0;
    out.pen += Number(fx.pen) || 0;
    out.bonusDice += Number(fx.bonusDice) || 0;
    out.deg += Number(fx.deg) || 0;
    out.targetEvadeMod += Number(fx.targetEvadeMod) || 0;
    if (fx.ignoreCover) out.ignoreCover = true;
    if (fx.ignoreMeltaImmunity) out.ignoreMeltaImmunity = true;
    if (fx.halveBsPenalties) out.halveBsPenalties = true;
    if (Number(fx.maxAttacks) > out.maxAttacks) out.maxAttacks = Number(fx.maxAttacks);
    if (Array.isArray(fx.addProps)) {
      for (const p of fx.addProps) {
        if (!p?.key || seenProps.has(p.key)) continue;
        seenProps.add(p.key);
        out.addProps.push({ ...p });
      }
    }
    if (Array.isArray(fx.notes)) {
      for (const n of fx.notes) {
        if (n && !out.notes.includes(n)) out.notes.push(n);
      }
    }
  }
  return out;
}
