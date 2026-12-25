// module/constants/advancement.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Автоматизация трат опыта по СКЛОННОСТЯМ (Black Crusade, стр. 23-24).
//  Персонаж выбирает 8 склонностей (+ «Общая» всегда 9-я). У каждого объекта
//  (характеристика/навык/талант) — 2 склонности. Категория цены:
//    2 совпадения → Дружественная (ally), 1 → Нейтральная (neutral), 0 → Враждебная (enemy).
//  «Общая» (general) считается у всех — участвует в совпадениях всегда.
// ════════════════════════════════════════════════════════════════════════════

import { aptitudeKey } from "./characteristics.mjs";
import { hasHomeworld, parseFriendlyLoreSpecs } from "./homeworlds.mjs";
import { specialtyMatches } from "./skills.mjs";
import { resolveActorFrameState } from "./implant-mechanics.mjs";
import { isAeldariBranch } from "./aeldari-branches.mjs";
import {
  isArchetypeFriendlyChar,
  isAffiliationFriendlySkill,
  isAffiliationFriendlyTalent
} from "./archetype-passives.mjs";
import { isWave6FriendlyChar, isWave6FriendlySkill } from "./legion-curses-subraces.mjs";
import { shadowSkillCategory } from "../elite/chaos-rules.mjs";

// Склонности характеристик (стр. 24): Хар → [склонность хар-ки, склонность спец.].
export const CHAR_APTITUDES = {
  ws:  ["ws",  "offence"],
  bs:  ["bs",  "finesse"],
  s:   ["s",   "offence"],
  t:   ["t",   "defence"],
  ag:  ["ag",  "finesse"],
  int: ["int", "knowledge"],
  per: ["per", "fieldcraft"],
  wp:  ["wp",  "psyker"],
  fel: ["fel", "social"]
};

// Шаги продвижения характеристики (+5..+25) → индекс в таблице цен.
export const CHAR_STEPS = ["+5", "+10", "+15", "+20", "+25"];
// Ранги навыка (+0..+30) → индекс.
export const SKILL_STEPS = ["+0", "+10", "+20", "+30"];

// ── Таблицы цен (стр. 23) ────────────────────────────────────────────────────
export const CHAR_COST   = {   // +5/+10/+15/+20/+25
  ally:    [100, 250, 500, 750, 1000],
  neutral: [250, 500, 750, 1000, 1500],
  enemy:   [500, 750, 1000, 1500, 2500]
};
export const SKILL_COST  = {   // +0/+10/+20/+30
  ally:    [100, 200, 350, 550],
  neutral: [200, 350, 500, 750],
  enemy:   [300, 500, 700, 900]
};
export const TALENT_COST = {   // уровень 1/2/3
  ally:    [150, 300, 400],
  neutral: [250, 500, 750],
  enemy:   [400, 750, 1000]
};

export const ALIGN_LABEL = { ally: "Дружественная", neutral: "Нейтральная", enemy: "Враждебная" };

const CAT_ORDER = ["enemy", "neutral", "ally"];

/** Сдвинуть категорию цены на delta ступеней (+1 дружественнее, −1 враждебнее). */
export function shiftAffinityCat(cat, delta) {
  const idx = CAT_ORDER.indexOf(cat);
  if (idx < 0) return cat;
  const d = Number(delta) || 0;
  if (!d) return cat;
  return CAT_ORDER[Math.max(0, Math.min(2, idx + d))];
}

// ── Аэльдари: ветви, пси-дисциплины, Путь Видящего, Кристальный Разум ────────
const AELDARI_CORE_RACES = new Set(["azuriane", "drukhari", "exodite", "ynnari", "harlequin"]);
const SEER_PATH_KEYS = new Set(["warlock", "farseer", "spiritseer", "bonesinger", "wayseer", "seer", "civilpsyker"]);
const SEER_PATH_RE = /Пут[ьи]\s+(?:Видящ|Варлок|Провидц|Духовидц|Певца\s+Кости|Путевидц|Гражданского\s+Псайкера)|Path\s+of\s+the\s+(?:Seer|Warlock|Farseer|Spiritseer|Civil\s+Psyker)/i;

/** Эльдарские пси-дисциплины (не-эльдары платят ×2 XP за их психосилы, «Книга Аэльдари»). */
export const AELDARI_PSY_DISCIPLINES = new Set([
  "warlock", "spiritSeer", "farseer", "voidDreamer",
  "runesFateBattle", "revenant", "phantasmagoria", "worldSinger"
]);
const AELDARI_PSY_DISCIPLINES_LOW = new Set([...AELDARI_PSY_DISCIPLINES].map(d => d.toLowerCase()));

/** Проверить, относится ли ключ дисциплины к эльдарским пси-дисциплинам. */
export function isAeldariPsyDiscipline(discipline) {
  const k = String(discipline || "").trim().toLowerCase();
  return Boolean(k) && AELDARI_PSY_DISCIPLINES_LOW.has(k);
}

/**
 * Стоимость эльдарской психосилы в XP («Книга Аэльдари», Древнее Мастерство):
 * для не-эльдар стоимость психосил эльдарских дисциплин удваивается (×2).
 * Принимает (actor, powerItem) либо (actor, baseCost, discipline).
 */
export function psychicPowerCostXP(actor, baseCostOrPower, discipline = "") {
  const isObj = baseCostOrPower && typeof baseCostOrPower === "object";
  const base = Math.max(0, Number(isObj ? (baseCostOrPower.system?.cost ?? baseCostOrPower.cost) : baseCostOrPower) || 0);
  if (!base) return 0;
  const disc = isObj ? (baseCostOrPower.system?.discipline ?? baseCostOrPower.discipline ?? "") : discipline;
  if (!isAeldariPsyDiscipline(disc)) return base;
  const race = String(actor?.system?.race || "").trim();
  return AELDARI_CORE_RACES.has(race) ? base : base * 2;
}

/** Есть ли у персонажа Путь Видящего (Варлок / Провидец / Духовидец / Певец Кости / Путевидец). */
export function hasSeerPath(actor) {
  const sys = actor?.system || {};
  const rawPaths = Array.isArray(sys.paths)
    ? sys.paths
    : (sys.paths && typeof sys.paths === "object" ? Object.values(sys.paths) : []);
  for (const p of rawPaths) {
    if (typeof p === "string") {
      if (SEER_PATH_KEYS.has(p.toLowerCase().trim()) || SEER_PATH_RE.test(p)) return true;
    } else if (p && typeof p === "object") {
      const k = String(p.key || p.id || "").toLowerCase().trim();
      const lbl = String(p.label || p.name || p.group || "");
      if (SEER_PATH_KEYS.has(k) || SEER_PATH_RE.test(lbl)) return true;
    }
  }
  for (const field of [sys.path, sys.currentPath]) {
    if (typeof field === "string" && (SEER_PATH_KEYS.has(field.toLowerCase().trim()) || SEER_PATH_RE.test(field))) {
      return true;
    }
  }
  const arch = String(sys.archetype || sys.archetypeKey || "").trim();
  if (/^(?:aelEsdainn|aelIdainn|aelTainn|aelVeavarath|exWorldsinger)$|Варлок|Провидец|Духовидец|Певец Кости|Певец Камня/i.test(arch)) {
    return true;
  }
  return false;
}

function _isTrueborn(actor) {
  const sub = String(actor?.system?.subrace || "").trim().toLowerCase();
  return sub === "trueborn" || sub === "trueborndrukhari" || /истиннорожд/i.test(sub);
}

function _isAeldariiCitizen(actor) {
  const sys = actor?.system || {};
  const arch = String(sys.archetype || sys.archetypeKey || "").trim();
  if (/^aelAeldarii$|Аэльдари[ий]|Aeldarii/i.test(arch)) return true;
  return (actor?.items || []).some(i => i.type === "trait" && /Just Civilian|Просто Гражданский|Gaze of Fate|Взор Судьбы/i.test(String(i.name || "")));
}

function _actorXpProgress(actor) {
  const exp = actor?.system?.experience || {};
  return Math.max(Number(exp.total) || 0, Number(exp.spent) || 0);
}

function _isDragonPrince(actor) {
  const sys = actor?.system || {};
  const arch = String(sys.archetype || sys.archetypeKey || "").trim();
  if (/^exDragonPrince$|Драконий\s+Принц|Dragon\s+Prince/i.test(arch)) return true;
  return (actor?.items || []).some(i => i.type === "trait" && /Hereditary Nobility|Наследственная Благородность/i.test(String(i.name || "")));
}

function _hasLostNobility(actor) {
  if (actor?.system?.lostNobility) return true;
  return (actor?.items || []).some(i =>
    (i.type === "talent" || i.type === "trait")
    && /Lost Nobility|(?:Потерянное|Утраченное)\s+Благородство/i.test(String(i.name || ""))
  );
}

function _hasEliteName(actor, re) {
  const sys = actor?.system || {};
  const list = Array.isArray(sys.eliteArchetypes)
    ? sys.eliteArchetypes.map(e => (typeof e === "string" ? e : e?.name || ""))
    : [];
  if (sys.eliteArchetype) list.push(String(sys.eliteArchetype));
  return list.some(n => re.test(String(n || "")));
}

function _normalizeLoreGroup(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  if (s === "scholasticLore" || /scholastic\s*lore|schol\.?\s*lore|уч[её]н/i.test(s)) return "scholasticLore";
  if (s === "forbiddenLore" || /forbidden\s*lore|for\.?\s*lore|запретн/i.test(s)) return "forbiddenLore";
  return "";
}

function _extractLoreGroupAndSpec(keyOrObj) {
  if (!keyOrObj) return { group: "", spec: "" };
  if (typeof keyOrObj === "object") {
    const group = _normalizeLoreGroup(keyOrObj.group || keyOrObj.groupKey || keyOrObj.skillKey || keyOrObj.skill || keyOrObj.key || keyOrObj.name || "");
    const spec = String(keyOrObj.spec || keyOrObj.specialty || "").trim();
    if (group && spec) return { group, spec };
    if (!spec && typeof (keyOrObj.name || keyOrObj.label) === "string") {
      return _extractLoreGroupAndSpec(keyOrObj.name || keyOrObj.label);
    }
    return { group, spec };
  }
  const s = String(keyOrObj).trim();
  const colon = s.indexOf(":");
  if (colon > 0) {
    const g = _normalizeLoreGroup(s.slice(0, colon));
    const sp = s.slice(colon + 1).trim();
    if (g && sp) return { group: g, spec: sp };
  }
  const paren = s.match(/^([^(]+)\(([^)]+)\)/);
  if (paren) {
    const g = _normalizeLoreGroup(paren[1]);
    const sp = paren[2].trim();
    if (g && sp) return { group: g, spec: sp };
  }
  return { group: "", spec: "" };
}

/**
 * Исследовательская станция («Погоня за знаниями»): выбранные специализации
 * Scholastic Lore и Forbidden Lore всегда считаются Дружественными при покупке за опыт.
 */
export function isResearchFriendlyLore(actor, groupKey, spec) {
  if (!actor || !hasHomeworld(actor, "research")) return false;
  const g = _normalizeLoreGroup(groupKey);
  if (g !== "scholasticLore" && g !== "forbiddenLore") return false;
  const cleanSpec = String(spec || "").trim();
  if (!cleanSpec) return false;
  const picks = parseFriendlyLoreSpecs(actor?.system?.bio?.homeworldFriendlyLores);
  if (!picks.length) return false;
  return picks.some(p => (!p.group || p.group === g) && specialtyMatches(cleanSpec, p.spec));
}

/**
 * Демонический мир («Варп-чутье»): без черты «Псайкер» навык Psyniscience
 * выдаётся на +0 и заблокирован от прокачки выше +0.
 */
export function isDaemonPsyniscienceLocked(actor) {
  if (!actor) return false;
  const hasLock = Boolean(actor.system?.bio?.homeworldPsyniscienceLock) || hasHomeworld(actor, "daemon");
  if (!hasLock) return false;
  if (actor.system?.isPsyker) return false;
  const items = Array.isArray(actor.items) ? actor.items : [...(actor.items?.values?.() ?? actor.items ?? [])];
  return !items.some(i => i?.type === "trait" && /^Psyker\b|Псайкер/i.test(String(i.name || "")));
}

const PSYNISCIENCE_RANK_STEPS = { untrained: 0, knows: 1, trained: 2, veteran: 3, expert: 4 };
/** Демонический мир («Варп-чутье»): запрещает прокачку Psyniscience выше +0 (knows) без черты «Псайкер». */
export function isPsyniscienceRankBlocked(actor, skillKey, targetRank) {
  if (String(skillKey || "") !== "psyniscience") return false;
  if (!isDaemonPsyniscienceLocked(actor)) return false;
  return (PSYNISCIENCE_RANK_STEPS[targetRank] ?? 0) > PSYNISCIENCE_RANK_STEPS.knows;
}

function _normalizeSkillKey(raw) {
  if (!raw) return "";
  if (typeof raw === "object") {
    return _normalizeSkillKey(raw.skill || raw.group || raw.key || raw.name || raw.label || "");
  }
  const s = String(raw).trim().toLowerCase();
  if (!s) return "";
  if (s === "charm" || /обаяни/.test(s)) return "charm";
  if (s === "deceive" || /обман/.test(s)) return "deceive";
  if (s === "scrutiny" || /проницательност/.test(s)) return "scrutiny";
  if (s === "stealth" || /скрытност/.test(s)) return "stealth";
  if (s === "survival" || /выживани/.test(s)) return "survival";
  if (s === "linguistics" || /лингвистик/.test(s)) return "linguistics";
  return s;
}

function _branchTokens(keyOrBranches) {
  if (!keyOrBranches) return [];
  if (Array.isArray(keyOrBranches)) return keyOrBranches.map(x => String(x || "").trim()).filter(Boolean);
  if (typeof keyOrBranches === "object") {
    const out = [];
    for (const v of [keyOrBranches.branch, keyOrBranches.folder, keyOrBranches.group, keyOrBranches.name]) {
      if (v) out.push(String(v).trim());
    }
    if (Array.isArray(keyOrBranches.branches)) {
      for (const b of keyOrBranches.branches) if (b) out.push(String(b).trim());
    }
    return out;
  }
  return [String(keyOrBranches).trim()].filter(Boolean);
}

/**
 * Расовые и архетипные сдвиги дружественности продвижений (Eldarten / Druchiiten /
 * Exodite / Eldanar / Trueborn / Dragon Prince / Lost Nobility / Воин Курноуса).
 *
 * @param {object} actor
 * @param {"char"|"skill"|"talent"} kind
 * @param {string|string[]|object} keyOrBranches
 * @returns {{ shift: number, forceCat: "ally"|"enemy"|null, locked: boolean }}
 */
export function racialAffinityShift(actor, kind, keyOrBranches) {
  const out = { shift: 0, forceCat: null, locked: false };
  if (!actor || !kind || !keyOrBranches) return out;
  const sys = actor.system || {};
  const race = String(sys.race || "").trim();
  const sub = String(sys.subrace || "").trim();
  const normKind = String(kind).toLowerCase();

  if (normKind === "char" || normKind === "characteristic") {
    const ck = String(keyOrBranches).trim().toLowerCase();
    // Драконий Принц Экзодитов (Hereditary Nobility): WS и Fel всегда дружественны.
    if (_isDragonPrince(actor) && (ck === "ws" || ck === "fel")) {
      out.forceCat = "ally";
    }
    // Эльданар (Кровь Эльданеша): 3 выбранные характеристики всегда дружественны.
    if (sub === "eldanar" && Array.isArray(sys.eldanarFriendlyChars) && sys.eldanarFriendlyChars.includes(ck)) {
      out.forceCat = "ally";
    }
    // Базовые архетипы (Благородная Евгеника / Noble Eugenics — 2 выбранные хар-ки, Драконий Принц) и субрасы Wave 6.
    if (isArchetypeFriendlyChar(actor, ck) || isWave6FriendlyChar(actor, ck)) {
      out.forceCat = "ally";
    }
    return out;
  }

  if (normKind === "skill") {
    // Исследовательская станция («Погоня за знаниями»): выбранные Scholastic/Forbidden Lore всегда Дружественны.
    const lore = _extractLoreGroupAndSpec(keyOrBranches);
    if (lore.group && lore.spec && isResearchFriendlyLore(actor, lore.group, lore.spec)) {
      out.forceCat = "ally";
    }
    // Полки Астра Милитарум, Ордена Сороритас, Малые Ордосы и субрасы/происхождения Wave 6.
    if (isAffiliationFriendlySkill(actor, keyOrBranches) || isWave6FriendlySkill(actor, keyOrBranches)) {
      out.forceCat = "ally";
    }
    const sk = _normalizeSkillKey(keyOrBranches);
    if (!sk) return out;
    // Истиннорождённый Друкхари («Ответвления»): Charm/Deceive/Scrutiny +1 друж., Stealth/Survival +1 вражд.
    if (_isTrueborn(actor)) {
      if (sk === "charm" || sk === "deceive" || sk === "scrutiny") out.shift += 1;
      if (sk === "stealth" || sk === "survival") out.shift -= 1;
    }
    // Lost Nobility / Потерянное Благородство: все Linguistics на +1 ступень дружественнее.
    if (_hasLostNobility(actor) && sk === "linguistics") {
      out.shift += 1;
    }
    // Элитный архетип Воин Курноуса: Survival всегда дружественный.
    if (sk === "survival" && _hasEliteName(actor, /Воин\s+Курноуса/i)) {
      out.forceCat = "ally";
    }
    // Эльданар (Кровь Эльданеша): 6 выбранных навыков всегда дружественны.
    if (sub === "eldanar" && Array.isArray(sys.eldanarFriendlySkills) && sys.eldanarFriendlySkills.map(_normalizeSkillKey).includes(sk)) {
      out.forceCat = "ally";
    }
    // Район Костяные Отвалы (Друкхари): Medicae, F.L (Xenos/Xenobiology), S.L (Beasts) дружественны.
    if (sys.drukhariDistrict === "dist_kostyanye_otvaly") {
      const rawSkStr = typeof keyOrBranches === "string" ? keyOrBranches : `${keyOrBranches?.name || ""} ${keyOrBranches?.spec || ""}`;
      if (sk === "medicae") out.forceCat = "ally";
      else if (sk === "forbiddenlore" && /xenos|xenobiolog|ксенос|ксенобиолог/i.test(rawSkStr)) out.forceCat = "ally";
      else if (sk === "scholasticlore" && /beast|звер/i.test(rawSkStr)) out.forceCat = "ally";
    }
    return out;
  }

  if (normKind === "talent") {
    const branches = _branchTokens(keyOrBranches);
    if (!branches.length) return out;
    const joined = branches.join(" | ");

    // Азуриане, Друкхари, Экзодиты, Иннари, Арлекины (Eldarten / Druchiiten / Illiengau / Dorchacarrec):
    if (AELDARI_CORE_RACES.has(race)) {
      if (/скорост|speed|внимательност|awareness|избеган|evasion/i.test(joined)) {
        out.shift += 1;
      }
      if (/берсерк|berserk|пугилист|pugilist/i.test(joined)) {
        out.shift -= 1;
      }
      if (/смелост|courage|boldness/i.test(joined)) {
        if (_isAeldariiCitizen(actor) && _actorXpProgress(actor) < 2500) {
          out.locked = true;
        } else {
          out.forceCat = "ally";
        }
      }
    } else if (race === "halfEldar") {
      if (sub === "grayman") {
        if (/скорост|speed|внимательност|awareness|избеган|evasion/i.test(joined)) out.forceCat = "ally";
      } else if (/избеган|evasion/i.test(joined)) {
        out.forceCat = "ally";
      }
    }

    // Истиннорождённый Друкхари («Ответвления»): Пилот/Всадник −1, Социальное +1.
    if (_isTrueborn(actor)) {
      if (/пилот|pilot|всадник|rider/i.test(joined)) out.shift -= 1;
      if (/социальн|social/i.test(joined)) out.shift += 1;
    }

    // Элитный архетип Воин Курноуса: ветка «Всадник» всегда дружественна (перебивает сдвиг Истиннорождённого).
    if (/всадник|rider/i.test(joined) && _hasEliteName(actor, /Воин\s+Курноуса/i)) {
      out.forceCat = "ally";
      out.shift = 0;
    }
    // Происхождения Миров-Кораблей и Фракций (Книга Аэльдари / Ответвления)
    if (sys.world === "zulasa" && /пугилист|pugilist|берсерк|berserk/i.test(joined)) { out.forceCat = "ally"; out.shift = 0; }
    if (sys.world === "drohai" && /социальн|social/i.test(joined)) { out.forceCat = "enemy"; out.shift = 0; }
    if (sys.world === "ultwe" && /psy.?rating|пси.?рейтинг/i.test(joined)) { out.forceCat = "ally"; out.shift = 0; }
    if (sys.world === "ilSaraidh" && /паранойя|paranoia/i.test(joined)) { out.forceCat = "ally"; out.shift = 0; }
    if (sys.drukhariFaction === "kab_oniksovogo_shrama" && /resistance.*(?:psychic|психо)|сопротивлен.*(?:psychic|психо)|gaze\s+into\s+abyss|взгляд\s+в\s+бездн/i.test(joined)) {
      out.shift += 1;
    }
    // Полки Астра Милитарум, Ордена Сороритас и Малые Ордосы: дружественные таланты.
    if (isAffiliationFriendlyTalent(actor, branches)) {
      out.forceCat = "ally";
    }
    return out;
  }

  return out;
}

/** Применить расовый/архетипный сдвиг дружественности к базовой категории цены. */
export function applyRacialAffinity(baseCat, actor, kind, keyOrBranches) {
  const mod = racialAffinityShift(actor, kind, keyOrBranches);
  const start = mod.forceCat || baseCat;
  return mod.shift ? shiftAffinityCat(start, mod.shift) : start;
}

/**
 * Есть ли у персонажа механика «Кристальный Разум» (Crystal Mind):
 * Азуриане, Экзодиты, Иннари, Арлекины или явный трейт Crystal Mind.
 * Друкхари иммунны к Безумию (Ins = 0) — всегда false.
 */
export function hasCrystalMind(actor) {
  const sys = actor?.system || {};
  if (sys.race === "drukhari") return false;
  if (["azuriane", "exodite", "ynnari", "harlequin"].includes(sys.race)) return true;
  return (actor?.items || []).some(i => i.type === "trait" && /Crystal Mind|Кристальный Разум/i.test(String(i.name || "")));
}

/**
 * Неснижаемое Безумие от «Кристального Разума» за враждебное продвижение («Книга Аэльдари», гл. I):
 *  - skill:  +0 → 1, +10 → 2, +20 → 3, +30 → 4, Mastery → 5
 *  - talent: Tier 1 → 1, Tier 2 → 3, Tier 3 → 5
 *  - char:   +5 → 1, +10 → 2, +15 → 3, +20 → 4, +25 → 5
 */
export function crystalMindInsanity(kind, stepOrTier) {
  const k = String(kind || "").trim().toLowerCase();
  const raw = typeof stepOrTier === "string" ? stepOrTier.trim().toLowerCase() : stepOrTier;

  if (k === "skill") {
    if (typeof raw === "number") {
      if (raw === 0 || raw === 1) return 1;
      if (raw === 10 || raw === 2) return 2;
      if (raw === 20 || raw === 3) return 3;
      if (raw === 30 || raw === 4) return 4;
      if (raw === 40 || raw === 5) return 5;
      return 0;
    }
    const map = {
      "+0": 1, "0": 1, "1": 1, "knows": 1,
      "+10": 2, "10": 2, "2": 2, "trained": 2,
      "+20": 3, "20": 3, "3": 3, "veteran": 3,
      "+30": 4, "30": 4, "4": 4, "expert": 4,
      "+40": 5, "40": 5, "5": 5, "master": 5, "mastery": 5, "мастерство": 5
    };
    return map[raw] ?? 0;
  }

  if (k === "talent") {
    const t = typeof raw === "number" ? raw : Number((String(raw || "").match(/(\d+)/) || [])[1] || 0);
    if (t === 1) return 1;
    if (t === 2) return 3;
    if (t === 3) return 5;
    return 0;
  }

  if (k === "char" || k === "characteristic") {
    if (typeof raw === "number") {
      if (raw >= 1 && raw <= 5) return raw;
      if (raw === 10) return 2;
      if (raw === 15) return 3;
      if (raw === 20) return 4;
      if (raw === 25) return 5;
      return 0;
    }
    const map = {
      "+5": 1, "1": 1, "simple": 1,
      "+10": 2, "10": 2, "2": 2, "average": 2,
      "+15": 3, "15": 3, "3": 3, "trained": 3,
      "+20": 4, "20": 4, "4": 4, "significant": 4,
      "+25": 5, "25": 5, "5": 5, "expert": 5
    };
    return map[raw] ?? 0;
  }

  return 0;
}

// Множество склонностей персонажа (+ всегда «general»).
export function charAptitudeSet(list) {
  // Старые листы хранят склонности текстом — приводим к ключам (aptitudeKey).
  const s = new Set((Array.isArray(list) ? list : []).map(x => aptitudeKey(x) || String(x).trim()).filter(Boolean));
  s.add("general");
  return s;
}

// Категория по числу совпадений склонностей объекта со склонностями персонажа.
/** Склонности таланта для расчёта: пустой список = «Общая» (талант без склонностей —
 *  элитный, расовый, Дар — нейтрален для всех, как Вера/Неделимый в книгах). */
export function talentApts(itemApts) {
  const a = [...new Set((Array.isArray(itemApts) ? itemApts : []).filter(Boolean))];
  return a.length ? a : ["general"];
}

export function aptitudeCat(charApts, itemApts) {
  const set = (charApts instanceof Set) ? charApts : charAptitudeSet(charApts);
  const items = talentApts(itemApts);
  let matches = 0;
  for (const a of items) if (set.has(a)) matches++;
  return matches >= 2 ? "ally" : (matches === 1 ? "neutral" : "enemy");
}

const clampIdx = (v, max) => Math.max(0, Math.min(max, (parseInt(v) || 0)));

/** Итоговая категория цены таланта с учётом alwaysHostile, фреймов Механикум, культуры, добродетели и расовых сдвигов. */
export function talentAffinityCat(itemApts, charApts, cultCat = null, actor = null, itemGodOrVirtue = "", opts = {}) {
  const tName = String(opts?.name || opts?.talentName || "");
  if (opts?.alwaysHostile || opts?.system?.alwaysHostile || /Echo of Fate|Эхо Судьбы/i.test(tName)) {
    return "enemy";
  }
  if (actor && tName) {
    const fs = resolveActorFrameState(actor);
    // Доминус (стр. 274): Cybernetic Excellence всегда дружественный.
    if (fs.friendlyCyberneticExcellence && /Cybernetic Excellence|Кибернетическ[а-яё]*\s+Совершенств/i.test(tName)) {
      return "ally";
    }
    // Ксенарит (стр. 274): Exotic Weapon Training (ксенооружие) всегда дружественный.
    if (fs.friendlyXenosExoticWeapon
      && /Exotic Weapon Training|Оружейная\s+Тренировка.*Экзот/i.test(tName)
      && /xenos|ксено|eldar|эльдар|drukhari|друкхари|necron|некрон|ork|орк|tau|тау|tyranid|тиранид|kroot|круут|jokaero|джокаеро/i.test(`${tName} ${opts?.spec || opts?.specialty || ""}`)) {
      return "ally";
    }
  }
  const baseCat = cultCat || (actor ? virtueCatForItem(actor, itemGodOrVirtue) : null) || aptitudeCat(charApts, itemApts);
  if (actor && !cultCat) {
    const branches = opts?.branch ?? opts?.branches ?? opts?.folder ?? "";
    const probe = [
      ...(Array.isArray(branches) ? branches : [branches]),
      tName,
      opts?.spec || opts?.specialty || ""
    ].filter(Boolean);
    if (probe.length) return applyRacialAffinity(baseCat, actor, "talent", probe);
  }
  return baseCat;
}

// Культура легиона может объявить Навык или Талант дружественным/враждебным
// «независимо от Покровительства» — это перебивает обычный подсчёт склонностей.
// cultCat: "ally" | "enemy" | null (см. legions.mjs → cultureCat).
export function talentCostXP(tier, itemApts, charApts, cultCat = null, actor = null, itemGodOrVirtue = "", opts = {}) {
  const tName = String(opts?.name || opts?.talentName || "");
  if (actor && tName) {
    const spec = specialTalentCostXP(actor, tName, { ...opts, tier });
    if (spec != null) return spec;
  }
  const cat = talentAffinityCat(itemApts, charApts, cultCat, actor, itemGodOrVirtue, opts);
  return TALENT_COST[cat][clampIdx((parseInt(tier) || 1) - 1, 2)];
}

/**
 * Особые фиксированные цены талантов:
 * - У стадий Пактов цена указана непосредственно в требованиях, в отличие от Ступеней Обета.
 * - Sound Constitution / Крепкое Здоровье (стр. 66): 100 XP (70 XP для Нургла / Стойкости)
 * - Understanding the Rune / Понимание Руны (Книга Аэльдари): 100 XP (50 XP при Пути Видящего)
 * - Echo of Fate / Эхо Судьбы (или любой талант с alwaysHostile: true): всегда Враждебный (1000 XP на 3 ур.)
 */
export function specialTalentCostXP(actor, talentName, talentObj = null) {
  const s = String(talentName || "");
  if (/\bPact Stage [1-5]\b|Стадия Пакта [1-5]\b/i.test(s)) {
    const req = talentObj?.system?.requirement ?? talentObj?.req ?? "";
    const price = String(req).match(/(?:^|,)\s*(\d+)\s*xp\s*:/i);
    if (price) return Number(price[1]);
  }
  if (/Sound Constitution|Крепкое Здоровье/i.test(s)) {
    const isAel = isAeldariBranch(actor?.system?.race);
    const isLoyalist = !isAel && actor?.system?.alignment === "loyalist";
    const pg = String(actor?.system?.patronGod || "").toLowerCase();
    const vt = String(actor?.system?.virtue || "").toLowerCase();
    const isNurgle = !isAel && !isLoyalist && (pg === "nurgle" || /нургл|nurgle/i.test(pg));
    const isFortitude = isLoyalist && (vt === "fortitude" || /стойкост/i.test(vt));
    return (isNurgle || isFortitude) ? 70 : 100;
  }
  if (/Understanding the Rune|Понимание Руны/i.test(s)) {
    return hasSeerPath(actor) ? 50 : 100;
  }
  if (/Echo of Fate|Эхо Судьбы/i.test(s) || talentObj?.alwaysHostile || talentObj?.system?.alwaysHostile) {
    const tier = Number(talentObj?.system?.tier ?? talentObj?.tier) || 3;
    return TALENT_COST.enemy[clampIdx(tier - 1, 2)];
  }
  return null;
}

// ── Опциональное правило Книги Трона (гл. I, стр. 6, Приложение стр. 213): продвижение по Добродетелям ──
const VIRTUE_OPPOSITE = { valour: "perfection", perfection: "valour", fortitude: "insight", insight: "fortitude" };
const GOD_TO_VIRTUE = {
  "кхорн": "valour", khorne: "valour", "доблесть": "valour", valour: "valour",
  "тзинч": "insight", tzeentch: "insight", "прозрение": "insight", insight: "insight",
  "нургл": "fortitude", nurgle: "fortitude", "стойкость": "fortitude", fortitude: "fortitude",
  "слаанеш": "perfection", slaanesh: "perfection", "чистота": "perfection", perfection: "perfection",
  "неделимый": "faith", undivided: "faith", "вера": "faith", faith: "faith"
};
const VIRTUE_CHAR_ALLY = {
  valour: new Set(["ws", "s"]),
  insight: new Set(["int", "wp"]),
  fortitude: new Set(["t", "wp"]),
  perfection: new Set(["ag", "fel"])
};
const VIRTUE_CHAR_ENEMY = {
  valour: new Set(["ag", "fel"]),
  insight: new Set(["t"]),
  fortitude: new Set(["int", "per"]),
  perfection: new Set(["ws", "s"])
};
export function virtueXpModeEnabled() {
  try { return !!game.settings.get("warhammer-dbc", "loyalVirtueXpMode"); } catch { return false; }
}
export function virtueCatForItem(actor, itemGodOrVirtue) {
  if (!virtueXpModeEnabled() || isAeldariBranch(actor?.system?.race) || actor?.system?.alignment !== "loyalist") return null;
  const v = String(actor?.system?.virtue || "faith").toLowerCase();
  const norm = GOD_TO_VIRTUE[String(itemGodOrVirtue || "").trim().toLowerCase()] || "faith";
  if (v === "faith" || norm === "faith") return "neutral";
  if (norm === v) return "ally";
  if (VIRTUE_OPPOSITE[v] === norm) return "enemy";
  return "neutral";
}
export function virtueCatForChar(actor, charKey) {
  if (!actor || !virtueXpModeEnabled() || isAeldariBranch(actor?.system?.race) || actor?.system?.alignment !== "loyalist") return null;
  const v = String(actor?.system?.virtue || "faith").toLowerCase();
  if (v === "faith") return "neutral";
  if (VIRTUE_CHAR_ALLY[v]?.has(charKey)) return "ally";
  if (VIRTUE_CHAR_ENEMY[v]?.has(charKey)) return "enemy";
  return "neutral";
}
export function virtueCatForSkill(actor, itemAptsOrCharKey, { alwaysFriendly = false, itemGodOrVirtue = "" } = {}) {
  if (!actor || !virtueXpModeEnabled() || isAeldariBranch(actor?.system?.race) || actor?.system?.alignment !== "loyalist") return null;
  if (alwaysFriendly) return "ally";
  if (itemGodOrVirtue) return virtueCatForItem(actor, itemGodOrVirtue);
  const list = Array.isArray(itemAptsOrCharKey) ? itemAptsOrCharKey : [itemAptsOrCharKey];
  const charKey = list.find(k => k && k in CHAR_APTITUDES);
  return charKey ? virtueCatForChar(actor, charKey) : "neutral";
}

/** Итоговая категория цены характеристики с учётом Добродетели, склонностей и расовых правил. */
export function charAffinityCat(charKey, charApts, actor = null) {
  const baseCat = virtueCatForChar(actor, charKey) || aptitudeCat(charApts, CHAR_APTITUDES[charKey] || []);
  return actor ? applyRacialAffinity(baseCat, actor, "char", charKey) : baseCat;
}

export function charCostXP(stepIndex, charKey, charApts, actor = null) {
  const cat = charAffinityCat(charKey, charApts, actor);
  return CHAR_COST[cat][clampIdx(stepIndex, 4)];
}

/** Итоговая категория цены навыка с учётом культуры, Добродетели, склонностей и расовых правил. */
export function skillAffinityCat(itemApts, charApts, cultCat = null, actor = null, opts = {}) {
  const override = shadowSkillCategory(actor, opts?.skillKey || opts?.skill || opts?.name);
  if (override) return override;
  const baseCat = cultCat || virtueCatForSkill(actor, itemApts, opts) || aptitudeCat(charApts, itemApts);
  if (!actor || cultCat) return baseCat;
  const gSpec = opts?.spec ?? opts?.specialty ?? "";
  const gKey = opts?.group ?? opts?.groupKey ?? (gSpec ? (opts?.skillKey ?? opts?.skill ?? "") : "");
  const skillId = (gKey && gSpec)
    ? { group: gKey, spec: gSpec, specialty: gSpec }
    : (opts?.skillKey ?? opts?.skill ?? gKey ?? opts?.name ?? "");
  return skillId ? applyRacialAffinity(baseCat, actor, "skill", skillId) : baseCat;
}

export function skillCostXP(rankIndex, itemApts, charApts, cultCat = null, actor = null, opts = {}) {
  const cat = skillAffinityCat(itemApts, charApts, cultCat, actor, opts);
  return SKILL_COST[cat][clampIdx(rankIndex, 3)];
}

// ════════════════════════════════════════════════════════════════════════════
//  ТАЛАНТЫ С ДИНАМИЧЕСКИМИ СКЛОННОСТЯМИ (стр. 62)
//  У «Mastery / Мастерство» и «Beyond Human / За Гранью Человека» в книге
//  вместо фиксированных склонностей стоит «как у Характеристики» / «как у
//  Навыка»: талант наследует ОБЕ склонности того объекта, к которому привязан.
//  Поэтому его цена (стр. 23) зависит от выбранной специализации, а не от
//  записи в компендиуме — считаем её через resolveTalentAptitudes().
// ════════════════════════════════════════════════════════════════════════════

// Ключ таланта → чем параметризуется: "char" (характеристика) | "skill" (навык).
export const DYNAMIC_APT_TALENTS = {
  "beyond human": "char",
  "за гранью человека": "char",
  "mastery": "skill",
  "мастерство": "skill"
};

const normName = (s) => String(s || "").toLowerCase().replace(/\s+/g, " ").trim();

/**
 * Определяет, наследует ли талант склонности от Характеристики/Навыка.
 * Имя может быть двуязычным («Mastery / Мастерство») — проверяем обе части.
 * @returns {"char"|"skill"|null}
 */
export function dynamicAptKind(talentName) {
  for (const part of String(talentName || "").split("/")) {
    const k = DYNAMIC_APT_TALENTS[normName(part)];
    if (k) return k;
  }
  return null;
}

/**
 * Склонности таланта с учётом привязки. Для обычных талантов — их собственные.
 * @param {string} talentName  имя таланта (для определения динамики)
 * @param {string[]} ownApts   склонности из компендиума (запасной вариант)
 * @param {string}   specKey   ключ характеристики ("ws") или навыка ("dodge"/"commonLore")
 * @param {object}   defs      { CHAR_APTITUDES?, skills, groupSkills } — таблицы навыков
 */
export function resolveTalentAptitudes(talentName, ownApts, specKey, defs = {}) {
  const kind = dynamicAptKind(talentName);
  if (!kind || !specKey) return Array.isArray(ownApts) ? ownApts : [];
  if (kind === "char") return CHAR_APTITUDES[specKey] || (Array.isArray(ownApts) ? ownApts : []);
  const def = (defs.skills || {})[specKey] || (defs.groupSkills || {})[specKey];
  return def ? [def.char, def.apt2].filter(Boolean)
             : (Array.isArray(ownApts) ? ownApts : []);
}
