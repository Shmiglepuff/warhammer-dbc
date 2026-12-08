// module/automation/core/derived-effects.mjs
// Подсистема производных данных актора, ActiveEffect, Ярости (Frenzy),
// полёта (Flyer), Спринта (Sprint) и слоёв аблативных ран.
// Чистый ESM, без jQuery и AppV1; 100% тестируемо в Node 24.

import {
  MODULE_ID,
  actorItems,
  clamp,
  esc,
  extractTraitRating,
  getFlag,
  isActiveGM,
  isDuplicateSustainedPsyEffect,
  postChatCard,
  toSlug,
  unsetFlag
} from "./utils.mjs";
import { registerDerivedActorProvider } from "../../data/derived/character.mjs";
import { isHelmetModSuppressed } from "../../constants/power-armour-history.mjs";
import { _calcMaxCarry } from "../../helpers/utils.mjs";

/** Ключи характеристик DoomBC. */
export const CHAR_KEYS = Object.freeze([
  "ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel", "inf"
]);

const CHAR_KEY_SET = new Set(CHAR_KEYS);

/** Шесть зон попадания DoomBC. */
export const HIT_LOCATIONS = Object.freeze([
  "head", "body", "leftArm", "rightArm", "leftLeg", "rightLeg"
]);

const HIT_LOC_SET = new Set(HIT_LOCATIONS);

/** Вспомогательные карты брони (pure AP) в system.absorption. */
const ABSORPTION_SUB_MAPS = Object.freeze([
  "noSoft", "noConductive", "noShield", "rear"
]);

/** Соответствие навыков DoomBC их базовой характеристике (module/constants/skills.mjs). */
export const SKILL_CHAR_MAP = Object.freeze({
  acrobatics:    "ag",
  athletics:     "s",
  awareness:     "per",
  charm:         "fel",
  command:       "fel",
  commerce:      "int",
  deceive:       "fel",
  dodge:         "ag",
  inquiry:       "fel",
  interrogate:   "wp",
  intimidate:    "wp",
  logic:         "int",
  medicae:       "int",
  parry:         "ws",
  psyniscience:  "per",
  scrutiny:      "per",
  security:      "int",
  sleightOfHand: "ag",
  stealth:       "ag",
  survival:      "per",
  techUse:       "int"
});

/** Соответствие групповых навыков DoomBC их базовой характеристике по умолчанию. */
export const GROUP_SKILL_CHAR_MAP = Object.freeze({
  commonLore:     "int",
  forbiddenLore:  "int",
  scholasticLore: "int",
  linguistics:    "int",
  navigation:     "int",
  operate:        "ag",
  trade:          "int"
});

/**
 * Числовые константы режимов ActiveEffect из Foundry VTT (CONST.ACTIVE_EFFECT_MODES).
 * В ядре Foundry v10–v14: CUSTOM=0, MULTIPLY=1, ADD=2, DOWNGRADE=3, UPGRADE=4, OVERRIDE=5.
 */
export const DEFAULT_AE_MODES = Object.freeze({
  CUSTOM: 0,
  MULTIPLY: 1,
  ADD: 2,
  DOWNGRADE: 3,
  UPGRADE: 4,
  OVERRIDE: 5
});

const POWER_ARMOR_TYPES = new Set(["power", "aspect"]);

// ── Фоллбэк-паттерны для предметов без заполненного system.slug ─────────────

const TALENT_PATTERNS = Object.freeze([
  ["frenzy",             /\bFrenzy\b|^(?:Ярость|Бешенство)(?:\s*\(|$)/i],
  ["battle-rage",        /Battle\s*Rage|Боевой\s*Гнев|Боевая\s*Ярость/i],
  ["sprint",             /\bSprint\b|Спринт/i],
  ["rapid-reload",       /Rapid\s*Reload|Быстрая\s*Перезарядка/i],
  ["quick-draw",         /Quick\s*Draw|Быстрое\s*Выхватывание/i],
  ["counter-attack",     /Counter[\s-]*Attack|Контратака/i],
  ["two-weapon-wielder", /Two[\s-]*Weapon\s*Wielder|Два\s*Оружия|Бой\s*Двумя\s*Оружиями/i],
  ["two-weapon-master",  /Two[\s-]*Weapon\s*Master|Мастер\s*Двух\s*Оружий|Мастер\s*Парного\s*Оружия/i],
  ["ambidextrous",       /\bAmbidextrous\b|Амбидекстр|Двурук/i],
  ["mental-fortitude",   /^Mental\s*Fortitude\b|Ментальная\s*Стойкость/i]
]);

const TRAIT_PATTERNS = Object.freeze([
  ["dark-sight",          /Dark\s*Sight|Ночное\s*Зрение|Т[её]мное\s*Зрение/i],
  ["regeneration",        /\bRegeneration\b|Регенерац/i],
  ["flyer",               /\bFlyer\b|Летун/i],
  ["brutal-charge",       /Brutal\s*Charge|Брутальный\s*Натиск/i],
  ["undying",             /\bUndying\b|Неумирающ/i],
  ["stuff-of-nightmares", /Stuff\s*of\s*Nightmares|Существо\s*из\s*Кошмаров/i]
]);

const DARK_SIGHT_ITEM_SLUGS = new Set([
  "dark-sight",
  "occulobe",
  "auto-senses",
  "photo-visor",
  "preysense",
  "preysense-visor"
]);

const DARK_SIGHT_ITEM_PATTERN =
  /Dark\s*Sight|Ночное\s*Зрение|Т[её]мное\s*Зрение|Occulobe|Оккулоб|Auto[\s-]*Senses|Авто[\s-]*чувств|Photo[\s-]*Visor|Фото[\s-]*визор|Preysense|Охотнич[ьи][ейя]?\s*Визор|Охотничье\s*Зрение|Шлем\s*Тсагуальсы|Целеуказател[ья]\s*Фаэтон|Шлем\s*Диагностор|Tsagualsa|Phaeton\s*Targeter|Diagnostor\s*Helm/i;

// ── WeakMap-снимки для строгой идемпотентности провайдера и шагов ───────────

const _masterSnapshots = new WeakMap();
const _aeSnapshots = new WeakMap();
const _frenzySnapshots = new WeakMap();

// ── Внутренние утилиты ──────────────────────────────────────────────────────

const DEFAULT_CHANGE_PRIORITIES = Object.freeze({
  custom: 0,
  multiply: 10,
  add: 20,
  subtract: 20,
  downgrade: 30,
  upgrade: 40,
  override: 50
});

const VALID_AE_TYPES = new Set(Object.keys(DEFAULT_CHANGE_PRIORITIES));

function getEffectModes() {
  const types = globalThis.CONST?.ACTIVE_EFFECT_CHANGE_TYPES ?? null;
  const legacy = globalThis.CONST?.ACTIVE_EFFECT_MODES ?? null;
  const legacyByNum = {
    [legacy?.CUSTOM    ?? DEFAULT_AE_MODES.CUSTOM]:    "custom",
    [legacy?.MULTIPLY  ?? DEFAULT_AE_MODES.MULTIPLY]:  "multiply",
    [legacy?.ADD       ?? DEFAULT_AE_MODES.ADD]:       "add",
    [legacy?.DOWNGRADE ?? DEFAULT_AE_MODES.DOWNGRADE]: "downgrade",
    [legacy?.UPGRADE   ?? DEFAULT_AE_MODES.UPGRADE]:   "upgrade",
    [legacy?.OVERRIDE  ?? DEFAULT_AE_MODES.OVERRIDE]:  "override"
  };
  const resolvePriority = (key) => {
    const raw = types?.[key];
    if (typeof raw === "number" && Number.isFinite(raw)) return raw;
    if (raw && typeof raw === "object" && typeof raw.priority === "number" && Number.isFinite(raw.priority)) {
      return raw.priority;
    }
    return DEFAULT_CHANGE_PRIORITIES[key];
  };
  const priorities = {
    custom:    resolvePriority("custom"),
    multiply:  resolvePriority("multiply"),
    add:       resolvePriority("add"),
    subtract:  resolvePriority("subtract"),
    downgrade: resolvePriority("downgrade"),
    upgrade:   resolvePriority("upgrade"),
    override:  resolvePriority("override")
  };
  return {
    CUSTOM: "custom",
    MULTIPLY: "multiply",
    ADD: "add",
    SUBTRACT: "subtract",
    DOWNGRADE: "downgrade",
    UPGRADE: "upgrade",
    OVERRIDE: "override",
    priorities,
    legacyByNum
  };
}

function actorEffects(actor) {
  const ef = actor?.effects;
  if (!ef) return [];
  if (Array.isArray(ef)) return ef;
  if (Array.isArray(ef.contents)) return ef.contents;
  if (typeof ef[Symbol.iterator] === "function") return [...ef];
  return [];
}

function parseChangeNumber(raw) {
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : NaN;
  const s = String(raw ?? "").trim().replace(/\u2212/g, "-");
  if (!s) return NaN;
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

function applyNumericMode(current, mode, value, modes) {
  switch (mode) {
    case modes.ADD:       return current + value;
    case modes.SUBTRACT:  return current - value;
    case modes.MULTIPLY:  return current * value;
    case modes.DOWNGRADE: return Math.min(current, value);
    case modes.UPGRADE:   return Math.max(current, value);
    case modes.OVERRIDE:  return value;
    default:              return current;
  }
}

function normalizeItemSlugs(item, fallbackPatterns = null) {
  const out = [];
  const rawSlug = String(item?.system?.slug || "").trim().toLowerCase();
  if (rawSlug) {
    out.push(rawSlug);
    const colon = rawSlug.lastIndexOf(":");
    if (colon >= 0 && colon < rawSlug.length - 1) {
      out.push(rawSlug.slice(colon + 1));
    }
    return out;
  }

  const derived = toSlug(item?.name);
  if (derived) out.push(derived);

  if (fallbackPatterns) {
    const name = String(item?.name || "");
    for (const [slug, re] of fallbackPatterns) {
      if (re.test(name) && !out.includes(slug)) {
        out.push(slug);
      }
    }
  }
  return out;
}

function addToIndexMap(map, slug, item) {
  if (!slug) return;
  let list = map.get(slug);
  if (!list) {
    list = [];
    map.set(slug, list);
  }
  if (!list.includes(item)) list.push(item);
}

function isImplantInstalled(item) {
  const flag = getFlag(item, "installed");
  if (flag !== undefined) return Boolean(flag);
  return typeof item?.system?.installed === "boolean" && item.system.installed === true;
}

function isArmorModActive(item, equippedArmorById) {
  const sys = item?.system || {};
  if (sys.activatable && !sys.active) return false;

  const installedOn = String(sys.installedOn || "").trim();
  if (installedOn) {
    const hostArmor = equippedArmorById.get(installedOn);
    if (!hostArmor) return false;
    const hostType = hostArmor.system?.armorType;
    if (sys.category === "powerSystem" && hostType && !POWER_ARMOR_TYPES.has(hostType)) {
      return false;
    }
    if (isHelmetModSuppressed(hostArmor, item)) return false;
    return true;
  }

  if (sys.installed === true || sys.equipped === true) return true;
  return false;
}

function isGearActive(item) {
  const sys = item?.system || {};
  if (sys.equipped === false) return false;
  if (sys.worn === false) return false;
  if (sys.activatable && !sys.active) return false;
  return true;
}

function itemMatchesDarkSight(item) {
  const rawSlug = String(item?.system?.slug || "").trim().toLowerCase();
  if (rawSlug) {
    const suffix = rawSlug.includes(":") ? rawSlug.slice(rawSlug.lastIndexOf(":") + 1) : rawSlug;
    return DARK_SIGHT_ITEM_SLUGS.has(rawSlug) || DARK_SIGHT_ITEM_SLUGS.has(suffix);
  }
  const slug = toSlug(item?.name);
  if (slug && DARK_SIGHT_ITEM_SLUGS.has(slug)) return true;
  return DARK_SIGHT_ITEM_PATTERN.test(String(item?.name || ""));
}

function hasAstartesOcculobe(system) {
  if (!system?.physio?.astartes) return false;
  const lost = Array.isArray(system.physio.lost) ? system.physio.lost : [];
  const off = Array.isArray(system.physio.off) ? system.physio.off : [];
  const gsLost = Array.isArray(system.geneSeed?.lost) ? system.geneSeed.lost : [];
  return !lost.includes("occulobe") && !off.includes("occulobe") && !gsLost.includes("occulobe");
}

function getCharState(char) {
  const oldTotal = Number(char?.total);
  const safeTotal = Number.isFinite(oldTotal) ? oldTotal : 0;
  const rawBonus = char?.bonus;
  const hasExplicitBonus = rawBonus !== undefined && rawBonus !== null && Number.isFinite(Number(rawBonus));
  const safeBonus = hasExplicitBonus ? Number(rawBonus) : Math.floor(safeTotal / 10);
  const unnaturalDelta = safeBonus - Math.floor(safeTotal / 10);
  return { total: safeTotal, bonus: safeBonus, unnaturalDelta };
}

/**
 * Прочитать актуальное состояние Ярости:
 * приоритет — нативное `system.conditions.frenzied` / `_source.system.conditions.frenzied`,
 * фоллбэк — legacy-флаг `frenzied` (`warhammer-dbc` / `warhammer-dbc-automation`).
 */
function resolveFrenzyState(actor, system = actor?.system) {
  const sysCond = system?.conditions;
  if (sysCond && Object.prototype.hasOwnProperty.call(sysCond, "frenzied") && sysCond.frenzied === true) {
    return true;
  }
  const src = actor?._source?.system?.conditions?.frenzied;
  if (src === true) return true;
  const flag = getFlag(actor, "frenzied");
  if (flag !== undefined && flag !== null) return Boolean(flag);
  if (typeof src === "boolean") return src;
  return Boolean(sysCond?.frenzied);
}

/** Проверка прав на изменение актора в Foundry (владелец или активный ГМ). */
function canModifyActor(actor) {
  if (actor?.isOwner === true || isActiveGM()) return true;
  if (actor?.isOwner === false) return false;
  if (globalThis.game?.user) return false;
  return true;
}

/**
 * Прочитать базовый SPD из system.movement, защищаясь от двойного применения
 * встроенного Actor.applyActiveEffects() по ключу `system.movement.spd` до prepareDerivedData().
 */
function resolveBaseSpeed(actor, mv) {
  if (!mv || typeof mv !== "object") return 0;
  const halfMove = Number(mv.halfMove);
  if (mv.halfMove !== undefined && mv.halfMove !== null && Number.isFinite(halfMove) && halfMove > 0) {
    return halfMove;
  }
  const hasBuiltInSpdOverride = Boolean(
    actor?.overrides && Object.prototype.hasOwnProperty.call(actor.overrides, "system.movement.spd")
  );
  if (!hasBuiltInSpdOverride) {
    const rawSpd = Number(mv.spd);
    if (mv.spd !== undefined && mv.spd !== null && Number.isFinite(rawSpd) && rawSpd > 0) {
      return rawSpd;
    }
  }
  return Number.isFinite(halfMove) && halfMove >= 0 ? halfMove : 0;
}

function applyToughnessBonusDeltaToAbsorption(system, deltaTb) {
  if (!deltaTb || !system?.absorption || typeof system.absorption !== "object") return;
  const abs = system.absorption;
  abs.toughnessBonus = Math.max(0, (Number(abs.toughnessBonus) || 0) + deltaTb);
  for (const loc of HIT_LOCATIONS) {
    if (abs[loc] !== undefined && abs[loc] !== null) {
      abs[loc] = Math.max(0, (Number(abs[loc]) || 0) + deltaTb);
    }
    if (abs.tbByZone && typeof abs.tbByZone === "object" && abs.tbByZone[loc] !== undefined && abs.tbByZone[loc] !== null) {
      abs.tbByZone[loc] = Math.max(0, (Number(abs.tbByZone[loc]) || 0) + deltaTb);
    }
  }
}

function applyArmorDeltaToSubMaps(abs, targetLoc, armorDelta) {
  if (!armorDelta || !abs || typeof abs !== "object") return;
  for (const subKey of ABSORPTION_SUB_MAPS) {
    const subMap = abs[subKey];
    if (subMap && typeof subMap === "object" && subMap[targetLoc] !== undefined && subMap[targetLoc] !== null) {
      subMap[targetLoc] = Math.max(0, Math.round((Number(subMap[targetLoc]) || 0) + armorDelta));
    }
  }
}

function propagateCharDeltasToSkills(system, charTotalDeltas) {
  if (!system || !charTotalDeltas) return;

  let any = false;
  for (const d of Object.values(charTotalDeltas)) {
    if (d) { any = true; break; }
  }
  if (!any) return;

  if (system.skills && typeof system.skills === "object") {
    for (const [key, sk] of Object.entries(system.skills)) {
      if (!sk || typeof sk !== "object") continue;
      const charKey = sk.char || SKILL_CHAR_MAP[key];
      const delta = charKey ? (charTotalDeltas[charKey] || 0) : 0;
      if (!delta) continue;
      const cur = Number(sk.total);
      if (Number.isFinite(cur)) {
        sk.total = cur + delta;
      }
    }
  }

  if (system.groupSkills && typeof system.groupSkills === "object") {
    for (const [groupKey, entries] of Object.entries(system.groupSkills)) {
      if (!Array.isArray(entries)) continue;
      const defaultChar = GROUP_SKILL_CHAR_MAP[groupKey];
      for (const entry of entries) {
        if (!entry || typeof entry !== "object") continue;
        const charKey = entry.char || defaultChar;
        const delta = charKey ? (charTotalDeltas[charKey] || 0) : 0;
        if (!delta) continue;
        const cur = Number(entry.total);
        if (Number.isFinite(cur)) {
          entry.total = cur + delta;
        }
      }
    }
  }
}

function detectMentalFortitude(actor, index = null) {
  if (index) return index.talents.has("mental-fortitude");
  if (actor?._wdaIndex) return actor._wdaIndex.talents.has("mental-fortitude");
  for (const item of actorItems(actor)) {
    if (!item || item.type !== "talent") continue;
    const slugs = normalizeItemSlugs(item, TALENT_PATTERNS);
    if (slugs.includes("mental-fortitude")) return true;
  }
  return false;
}

function detectFortitudeOmen(actor, system = actor?.system) {
  const corVal = Number(system?.corruption?.value) || 0;
  if (corVal > 20 || Boolean(getFlag(actor, "omenFrozen"))) return false;
  for (const item of actorItems(actor)) {
    if (!item) continue;
    if (getFlag(item, "loyalOmen") === "fortitude") return true;
  }
  return false;
}

function recomputeFatigueMax(actor, system, index = null) {
  if (!system?.fatigue || typeof system.fatigue !== "object") return;
  const chars = system.characteristics;
  if (!chars || typeof chars !== "object") return;
  const tb = chars.t ? getCharState(chars.t).bonus : 0;
  const wb = chars.wp ? getCharState(chars.wp).bonus : 0;
  const hasMentalFort = detectMentalFortitude(actor, index);
  const hasFortitudeOmen = detectFortitudeOmen(actor, system);
  system.fatigue.max = Math.max(0, tb + wb * (hasMentalFort ? 2 : 1) + (hasFortitudeOmen ? tb : 0));
}

function computeMovementScale(actor, system) {
  let scale = 1;
  const items = actorItems(actor);
  if (items.some(i => i?.type === "trait" && (toSlug(i.name) === "quadruped" || /Quadruped|Четвероног/i.test(String(i.name || ""))))) {
    scale *= 2;
  }
  if (items.some(i => i?.type === "trait" && (toSlug(i.name) === "amorphous" || /Amorphous|Аморфн/i.test(String(i.name || ""))))) {
    scale *= 0.5;
  }
  if (items.some(i => i?.type === "mutation" && getFlag(i, "navigatorMutation.key") === "witheredBody")) {
    scale *= 0.5;
  }
  if (system?.conditions?.prone) {
    scale *= 0.5;
  }
  return scale;
}

function applySpeedDeltaToMovement(actor, system, rawDelta) {
  if (!rawDelta || !system?.movement || typeof system.movement !== "object") return;
  if (system.armorNoMove) return;
  const mv = system.movement;
  const baseSpd = resolveBaseSpeed(actor, mv);
  // Не сдвигаем обездвиженного актора (базовая скорость 0)
  if (baseSpd > 0) {
    const isProne = Boolean(system.conditions?.prone);
    const isRapidStrike = system.meleeStance === "rapidstrike";
    const chargeBlocked = isProne || isRapidStrike || (Number(mv.charge) || 0) === 0;
    const runBlocked = isProne || isRapidStrike || Boolean(system.armorNoRun) || (Number(mv.run) || 0) === 0;

    const scaledDelta = rawDelta * computeMovementScale(actor, system);
    const nextSpd = Math.max(0.5, Math.round((baseSpd + scaledDelta) * 100) / 100);
    mv.spd = nextSpd;
    mv.halfMove = nextSpd;
    mv.move = Math.round(nextSpd * 2 * 100) / 100;
    mv.charge = chargeBlocked ? 0 : Math.round(nextSpd * 3 * 100) / 100;
    mv.run = runBlocked ? 0 : Math.round(nextSpd * 6 * 100) / 100;
  }
}

function applyAgBonusDeltaToInitiativeAndMovement(actor, system, deltaAgBonus) {
  if (!deltaAgBonus || !system || typeof system !== "object") return;

  if (system.initiative !== undefined && system.initiative !== null && Number.isFinite(Number(system.initiative))) {
    system.initiative = Math.round(Number(system.initiative) + deltaAgBonus);
  }

  applySpeedDeltaToMovement(actor, system, deltaAgBonus);
}

function propagateSecondaryCharPools(actor, system, { deltaSb = 0, deltaTb = 0, deltaWb = 0, deltaIb = 0 } = {}) {
  const chars = system?.characteristics;
  if (!chars || typeof chars !== "object") return;
  if ((deltaSb || deltaTb) && system.encumbrance && typeof system.encumbrance === "object"
    && system.encumbrance.max !== undefined) {
    const sb = chars.s ? getCharState(chars.s).bonus : 0;
    const tb = chars.t ? getCharState(chars.t).bonus : 0;
    const armorCarry = Number(system.armorCarrySBonus) || 0;
    system.encumbrance.max = _calcMaxCarry(sb + armorCarry + tb);
  }
  if (deltaWb && system.deadMight && typeof system.deadMight === "object"
    && system.deadMight.max !== undefined) {
    const wb = chars.wp ? getCharState(chars.wp).bonus : 0;
    system.deadMight.max = Math.max(0, wb * 3);
  }
  if (deltaIb && system.cognition && typeof system.cognition === "object") {
    const ib = chars.int ? getCharState(chars.int).bonus : 0;
    if (system.cognition.max !== undefined) {
      system.cognition.max = Math.max(0, (Number(system.cognition.max) || 0) + deltaIb);
    }
    if (system.cognition.regen !== undefined) {
      system.cognition.regen = Math.ceil(ib / 2);
    }
  }
}

// ── Снимки состояния для идемпотентности ────────────────────────────────────

function captureLocMap(obj) {
  if (!obj || typeof obj !== "object") return null;
  return Object.fromEntries(HIT_LOCATIONS.map(loc => [loc, obj[loc]]));
}

function captureDerivedSnapshot(system) {
  const chars = {};
  if (system?.characteristics && typeof system.characteristics === "object") {
    for (const [k, c] of Object.entries(system.characteristics)) {
      if (!c || typeof c !== "object") continue;
      chars[k] = {
        total: c.total,
        bonus: c.bonus,
        uncapped: c.uncapped,
        hadBonus: Object.prototype.hasOwnProperty.call(c, "bonus")
      };
    }
  }

  const hasAbsorption = Boolean(system?.absorption && typeof system.absorption === "object");
  let absorption = null;
  if (hasAbsorption) {
    const abs = system.absorption;
    const armorOnly = captureLocMap(abs.armorOnly);
    const tbByZone = captureLocMap(abs.tbByZone);
    const subMaps = {};
    for (const subKey of ABSORPTION_SUB_MAPS) {
      subMaps[subKey] = captureLocMap(abs[subKey]);
    }
    absorption = {
      ref: abs,
      toughnessBonus: abs.toughnessBonus,
      locs: captureLocMap(abs),
      armorOnly,
      hadArmorOnly: Boolean(armorOnly),
      tbByZone,
      hadTbByZone: Boolean(tbByZone),
      subMaps
    };
  }

  const hasMovement = Boolean(system?.movement && typeof system.movement === "object");
  const movement = hasMovement
    ? {
        ref: system.movement,
        hadSpd: Object.prototype.hasOwnProperty.call(system.movement, "spd"),
        spd: system.movement.spd,
        halfMove: system.movement.halfMove,
        move: system.movement.move,
        charge: system.movement.charge,
        run: system.movement.run,
        hadFlyer: Object.prototype.hasOwnProperty.call(system.movement, "flyer"),
        flyer: system.movement.flyer,
        hadSprintRun: Object.prototype.hasOwnProperty.call(system.movement, "sprintRun"),
        sprintRun: system.movement.sprintRun
      }
    : null;

  const hadInitiative = Object.prototype.hasOwnProperty.call(system, "initiative");
  const initiative = system.initiative;

  const hadFearRating = Object.prototype.hasOwnProperty.call(system, "fearRating");
  const fearRating = system.fearRating;

  const hadSizeTotal = Object.prototype.hasOwnProperty.call(system, "sizeTotal");
  const sizeTotal = system.sizeTotal;
  const hadSizeMod = Object.prototype.hasOwnProperty.call(system, "sizeMod");
  const sizeMod = system.sizeMod;

  const hasPsyker = Boolean(system?.psyker && typeof system.psyker === "object");
  const psyker = hasPsyker
    ? {
        ref: system.psyker,
        rating: system.psyker.rating,
        currentRating: system.psyker.currentRating
      }
    : null;

  const hadPsyForceField = Object.prototype.hasOwnProperty.call(system, "psyForceField");
  const psyForceField = system.psyForceField && typeof system.psyForceField === "object"
    ? { ...system.psyForceField }
    : system.psyForceField;

  const hasWounds = Boolean(system?.wounds && typeof system.wounds === "object");
  const wounds = hasWounds
    ? {
        hadAblative: Object.prototype.hasOwnProperty.call(system.wounds, "ablative"),
        ablative: system.wounds.ablative,
        hadMax: Object.prototype.hasOwnProperty.call(system.wounds, "max"),
        max: system.wounds.max
      }
    : null;

  const hasSkills = Boolean(system?.skills && typeof system.skills === "object");
  let skills = null;
  if (hasSkills) {
    const totals = {};
    for (const [k, sk] of Object.entries(system.skills)) {
      if (sk && typeof sk === "object") totals[k] = sk.total;
    }
    skills = { ref: system.skills, totals };
  }

  const hasGroupSkills = Boolean(system?.groupSkills && typeof system.groupSkills === "object");
  let groupSkills = null;
  if (hasGroupSkills) {
    const groups = {};
    for (const [gk, entries] of Object.entries(system.groupSkills)) {
      if (Array.isArray(entries)) {
        groups[gk] = entries.map(e => (e && typeof e === "object" ? e.total : undefined));
      }
    }
    groupSkills = { ref: system.groupSkills, groups };
  }

  const hasFatigue = Boolean(system?.fatigue && typeof system.fatigue === "object");
  const fatigue = hasFatigue
    ? {
        ref: system.fatigue,
        hadMax: Object.prototype.hasOwnProperty.call(system.fatigue, "max"),
        max: system.fatigue.max
      }
    : null;

  const hasEncumbrance = Boolean(system?.encumbrance && typeof system.encumbrance === "object");
  const encumbrance = hasEncumbrance
    ? {
        ref: system.encumbrance,
        hadMax: Object.prototype.hasOwnProperty.call(system.encumbrance, "max"),
        max: system.encumbrance.max
      }
    : null;

  const hasDeadMight = Boolean(system?.deadMight && typeof system.deadMight === "object");
  const deadMight = hasDeadMight
    ? {
        ref: system.deadMight,
        hadMax: Object.prototype.hasOwnProperty.call(system.deadMight, "max"),
        max: system.deadMight.max
      }
    : null;

  const hasCognition = Boolean(system?.cognition && typeof system.cognition === "object");
  const cognition = hasCognition
    ? {
        ref: system.cognition,
        hadMax: Object.prototype.hasOwnProperty.call(system.cognition, "max"),
        max: system.cognition.max,
        hadRegen: Object.prototype.hasOwnProperty.call(system.cognition, "regen"),
        regen: system.cognition.regen
      }
    : null;

  return {
    chars,
    hasAbsorption, absorption,
    hasMovement, movement,
    hadInitiative, initiative,
    hadFearRating, fearRating,
    hadSizeTotal, sizeTotal,
    hadSizeMod, sizeMod,
    hasPsyker, psyker,
    hadPsyForceField, psyForceField,
    hasWounds, wounds,
    hasSkills, skills,
    hasGroupSkills, groupSkills,
    hasFatigue, fatigue,
    hasEncumbrance, encumbrance,
    hasDeadMight, deadMight,
    hasCognition, cognition
  };
}

function matchesLocMap(cur, snap) {
  if (!snap) return true;
  if (!cur || typeof cur !== "object") return false;
  for (const loc of HIT_LOCATIONS) {
    if (cur[loc] !== snap[loc]) return false;
  }
  return true;
}

function matchesDerivedFingerprint(system, post) {
  if (!post || !system) return false;

  const curChars = system.characteristics;
  const postCharKeys = Object.keys(post.chars);
  if (postCharKeys.length > 0 && (!curChars || typeof curChars !== "object")) return false;
  for (const k of postCharKeys) {
    const c = curChars?.[k];
    if (!c || c.total !== post.chars[k].total || c.bonus !== post.chars[k].bonus || c.uncapped !== post.chars[k].uncapped) {
      return false;
    }
  }

  if (post.hasAbsorption) {
    const abs = system.absorption;
    if (!abs || abs !== post.absorption.ref) return false;
    if (abs.toughnessBonus !== post.absorption.toughnessBonus) return false;
    if (!matchesLocMap(abs, post.absorption.locs)) return false;
    if (post.absorption.hadArmorOnly && !matchesLocMap(abs.armorOnly, post.absorption.armorOnly)) return false;
    if (post.absorption.hadTbByZone && !matchesLocMap(abs.tbByZone, post.absorption.tbByZone)) return false;
    for (const subKey of ABSORPTION_SUB_MAPS) {
      if (post.absorption.subMaps[subKey] && !matchesLocMap(abs[subKey], post.absorption.subMaps[subKey])) {
        return false;
      }
    }
  } else if (system.absorption && typeof system.absorption === "object") {
    return false;
  }

  if (post.hasMovement) {
    const mv = system.movement;
    if (!mv || mv !== post.movement.ref) return false;
    if (mv.spd !== post.movement.spd || mv.halfMove !== post.movement.halfMove ||
        mv.move !== post.movement.move || mv.charge !== post.movement.charge ||
        mv.run !== post.movement.run) {
      return false;
    }
  } else if (system.movement && typeof system.movement === "object") {
    return false;
  }

  if (system.initiative !== post.initiative) return false;
  if (system.fearRating !== post.fearRating) return false;
  if (system.sizeTotal !== post.sizeTotal || system.sizeMod !== post.sizeMod) return false;

  if (post.hasPsyker) {
    if (!system.psyker || system.psyker !== post.psyker.ref) return false;
    if (system.psyker.rating !== post.psyker.rating || system.psyker.currentRating !== post.psyker.currentRating) return false;
  }

  if (post.hasWounds) {
    if (!system.wounds || system.wounds.ablative !== post.wounds.ablative) return false;
    if (post.wounds.hadMax && system.wounds.max !== post.wounds.max) return false;
  }

  if (post.hasSkills) {
    if (!system.skills || system.skills !== post.skills.ref) return false;
    for (const [k, val] of Object.entries(post.skills.totals)) {
      if (system.skills[k]?.total !== val) return false;
    }
  }

  if (post.hasGroupSkills) {
    if (!system.groupSkills || system.groupSkills !== post.groupSkills.ref) return false;
    for (const [gk, vals] of Object.entries(post.groupSkills.groups)) {
      const curEntries = system.groupSkills[gk];
      if (!Array.isArray(curEntries) || curEntries.length !== vals.length) return false;
      for (let i = 0; i < vals.length; i++) {
        if ((curEntries[i]?.total) !== vals[i]) return false;
      }
    }
  }

  if (post.hasFatigue) {
    if (!system.fatigue || system.fatigue !== post.fatigue.ref) return false;
    if (system.fatigue.max !== post.fatigue.max) return false;
  }

  if (post.hasEncumbrance) {
    if (!system.encumbrance || system.encumbrance !== post.encumbrance.ref) return false;
    if (system.encumbrance.max !== post.encumbrance.max) return false;
  }

  if (post.hasDeadMight) {
    if (!system.deadMight || system.deadMight !== post.deadMight.ref) return false;
    if (system.deadMight.max !== post.deadMight.max) return false;
  }

  if (post.hasCognition) {
    if (!system.cognition || system.cognition !== post.cognition.ref) return false;
    if (system.cognition.max !== post.cognition.max || system.cognition.regen !== post.cognition.regen) return false;
  }

  return true;
}

function restoreLocMap(target, snap) {
  if (!target || typeof target !== "object" || !snap) return;
  for (const loc of HIT_LOCATIONS) {
    target[loc] = snap[loc];
  }
}

function restoreDerivedSnapshot(system, base) {
  if (!base || !system) return;

  if (system.characteristics && typeof system.characteristics === "object") {
    for (const [k, snap] of Object.entries(base.chars)) {
      const c = system.characteristics[k];
      if (!c || typeof c !== "object") continue;
      c.total = snap.total;
      if (snap.hadBonus) c.bonus = snap.bonus;
      else delete c.bonus;
    }
  }

  if (base.hasAbsorption && system.absorption && typeof system.absorption === "object") {
    const abs = system.absorption;
    abs.toughnessBonus = base.absorption.toughnessBonus;
    restoreLocMap(abs, base.absorption.locs);
    if (base.absorption.hadArmorOnly && abs.armorOnly) {
      restoreLocMap(abs.armorOnly, base.absorption.armorOnly);
    } else if (!base.absorption.hadArmorOnly) {
      delete abs.armorOnly;
    }
    if (base.absorption.hadTbByZone && abs.tbByZone) {
      restoreLocMap(abs.tbByZone, base.absorption.tbByZone);
    } else if (!base.absorption.hadTbByZone) {
      delete abs.tbByZone;
    }
    for (const subKey of ABSORPTION_SUB_MAPS) {
      if (base.absorption.subMaps[subKey] && abs[subKey]) {
        restoreLocMap(abs[subKey], base.absorption.subMaps[subKey]);
      }
    }
  } else if (!base.hasAbsorption) {
    delete system.absorption;
  }

  if (base.hasMovement && system.movement && typeof system.movement === "object") {
    const mv = system.movement;
    if (base.movement.hadSpd) mv.spd = base.movement.spd;
    else delete mv.spd;
    mv.halfMove = base.movement.halfMove;
    mv.move = base.movement.move;
    mv.charge = base.movement.charge;
    mv.run = base.movement.run;
    if (base.movement.hadFlyer) mv.flyer = base.movement.flyer;
    else delete mv.flyer;
    if (base.movement.hadSprintRun) mv.sprintRun = base.movement.sprintRun;
    else delete mv.sprintRun;
  } else if (!base.hasMovement) {
    delete system.movement;
  }

  if (base.hadInitiative) system.initiative = base.initiative;
  else delete system.initiative;

  if (base.hadFearRating) system.fearRating = base.fearRating;
  else delete system.fearRating;

  if (base.hadSizeTotal) system.sizeTotal = base.sizeTotal;
  else delete system.sizeTotal;
  if (base.hadSizeMod) system.sizeMod = base.sizeMod;
  else delete system.sizeMod;

  if (base.hasPsyker && system.psyker && typeof system.psyker === "object") {
    system.psyker.rating = base.psyker.rating;
    system.psyker.currentRating = base.psyker.currentRating;
  }

  if (base.hadPsyForceField) {
    system.psyForceField = base.psyForceField && typeof base.psyForceField === "object"
      ? { ...base.psyForceField }
      : base.psyForceField;
    if (system.derived && typeof system.derived === "object") {
      system.derived.psyForceField = system.psyForceField;
    }
  } else {
    delete system.psyForceField;
  }

  if (base.hasWounds && system.wounds && typeof system.wounds === "object") {
    if (base.wounds.hadAblative) system.wounds.ablative = base.wounds.ablative;
    else delete system.wounds.ablative;
    if (base.wounds.hadMax) system.wounds.max = base.wounds.max;
    else delete system.wounds.max;
  }

  if (base.hasSkills && system.skills && typeof system.skills === "object") {
    for (const [k, val] of Object.entries(base.skills.totals)) {
      if (system.skills[k] && typeof system.skills[k] === "object") {
        system.skills[k].total = val;
      }
    }
  }

  if (base.hasGroupSkills && system.groupSkills && typeof system.groupSkills === "object") {
    for (const [gk, vals] of Object.entries(base.groupSkills.groups)) {
      const curEntries = system.groupSkills[gk];
      if (!Array.isArray(curEntries)) continue;
      for (let i = 0; i < vals.length && i < curEntries.length; i++) {
        if (curEntries[i] && typeof curEntries[i] === "object") {
          curEntries[i].total = vals[i];
        }
      }
    }
  }

  if (base.hasFatigue && system.fatigue && typeof system.fatigue === "object") {
    if (base.fatigue.hadMax) system.fatigue.max = base.fatigue.max;
    else delete system.fatigue.max;
  }

  if (base.hasEncumbrance && system.encumbrance && typeof system.encumbrance === "object") {
    if (base.encumbrance.hadMax) system.encumbrance.max = base.encumbrance.max;
    else delete system.encumbrance.max;
  }

  if (base.hasDeadMight && system.deadMight && typeof system.deadMight === "object") {
    if (base.deadMight.hadMax) system.deadMight.max = base.deadMight.max;
    else delete system.deadMight.max;
  }

  if (base.hasCognition && system.cognition && typeof system.cognition === "object") {
    if (base.cognition.hadMax) system.cognition.max = base.cognition.max;
    else delete system.cognition.max;
    if (base.cognition.hadRegen) system.cognition.regen = base.cognition.regen;
    else delete system.cognition.regen;
  }
}

// ── 1. Индекс способностей актора ───────────────────────────────────────────

/**
 * Построить быстрый кэшируемый индекс способностей, черт, имплантов, брони и оружия актора.
 * Сохраняет результат в `actor._wdaIndex` и возвращает его.
 * @param {object} actor
 * @returns {object}
 */
export function buildActorAbilityIndex(actor) {
  const talents = new Map();
  const traits = new Map();
  const implants = new Map();
  const armor = [];
  const weaponSlugs = new Set();

  const index = {
    talents,
    traits,
    implants,
    armor,
    weaponSlugs,
    hasDarkSight: false,
    regeneration: 0,
    flyer: 0,
    armorNoRun: false,
    armorNoMove: false,
    brutalCharge: 0,
    hasUndying: false,
    hasStuffOfNightmares: false,
    hasFrenzy: false,
    hasBattleRage: false,
    hasSprint: false,
    hasRapidReload: false,
    hasQuickDraw: false,
    hasCounterAttack: false,
    hasTwoWeaponWielder: false,
    hasTwoWeaponMaster: false,
    hasAmbidextrous: false
  };

  if (!actor || typeof actor !== "object") return index;

  const items = actorItems(actor);
  const equippedArmorById = new Map();

  // Первый проход: собираем надетую броню (нужно для проверки установленных armorMod).
  for (const item of items) {
    if (!item || typeof item !== "object") continue;
    if (item.type === "armor" && Boolean(item.system?.equipped)) {
      armor.push(item);
      if (item.id) equippedArmorById.set(String(item.id), item);
      if (item._id) equippedArmorById.set(String(item._id), item);
    }
  }

  let itemFlyerMax = 0;

  // Второй проход: индексируем таланты, черты, импланты, оружие и источники Dark Sight.
  for (const item of items) {
    if (!item || typeof item !== "object") continue;
    const type = item.type;

    if (type === "talent") {
      const slugs = normalizeItemSlugs(item, TALENT_PATTERNS);
      for (const s of slugs) addToIndexMap(talents, s, item);
    } else if (type === "trait") {
      const slugs = normalizeItemSlugs(item, TRAIT_PATTERNS);
      for (const s of slugs) addToIndexMap(traits, s, item);
      if (itemMatchesDarkSight(item)) index.hasDarkSight = true;
    } else if (type === "ability" || type === "mutation") {
      const slugs = normalizeItemSlugs(item, TRAIT_PATTERNS);
      if (slugs.includes("regeneration")) addToIndexMap(traits, "regeneration", item);
    } else if (type === "implant" || type === "cybernetic") {
      if (isImplantInstalled(item)) {
        const slugs = normalizeItemSlugs(item);
        for (const s of slugs) addToIndexMap(implants, s, item);
        if (itemMatchesDarkSight(item)) index.hasDarkSight = true;
        const impFly = Number(item.system?.effects?.flyer) || 0;
        if (impFly > itemFlyerMax) itemFlyerMax = impFly;
      }
    } else if (type === "armorMod") {
      if (isArmorModActive(item, equippedArmorById)) {
        if (itemMatchesDarkSight(item)) index.hasDarkSight = true;
        const me = item.system?.effects || {};
        const mf = Number(me.flyer) || 0;
        if (mf > itemFlyerMax) itemFlyerMax = mf;
        if (me.noRun)  index.armorNoRun = true;
        if (me.noMove) index.armorNoMove = true;
      }
    } else if (type === "gear" || type === "tool") {
      if (isGearActive(item)) {
        if (itemMatchesDarkSight(item)) index.hasDarkSight = true;
        const gf = Number(item.system?.effects?.flyer) || 0;
        if (gf > itemFlyerMax) itemFlyerMax = gf;
      }
    } else if (type === "weapon") {
      const slugs = normalizeItemSlugs(item);
      for (const s of slugs) weaponSlugs.add(s);
    }
  }

  // Dark Sight: черта Dark Sight ИЛИ физиология Астартес (Оккулоб) ИЛИ активная оптика.
  if (traits.has("dark-sight") || hasAstartesOcculobe(actor.system)) {
    index.hasDarkSight = true;
  }

  // Regeneration: максимум из черт/способностей/мутаций Regeneration (кроме Wraithbone) и Гемункула (Stage 1+).
  let maxRegen = Math.max(0, Number(actor.system?.haemActive?.regen) || 0);
  for (const item of (traits.get("regeneration") || [])) {
    if (/Wraithbone/i.test(String(item?.name || ""))) continue;
    const rating = Math.max(1, extractTraitRating(item, 1));
    if (rating > maxRegen) maxRegen = rating;
  }
  index.regeneration = maxRegen;

  // Flyer (X)
  let maxFlyer = itemFlyerMax;
  for (const item of (traits.get("flyer") || [])) {
    const rating = Math.max(0, extractTraitRating(item, 0));
    if (rating > maxFlyer) maxFlyer = rating;
  }
  index.flyer = maxFlyer;

  // Brutal Charge (X)
  let maxBrutalCharge = 0;
  for (const item of (traits.get("brutal-charge") || [])) {
    const rating = Math.max(0, extractTraitRating(item, 0));
    if (rating > maxBrutalCharge) maxBrutalCharge = rating;
  }
  index.brutalCharge = maxBrutalCharge;

  // Булевые флаги черт и талантов
  index.hasUndying           = traits.has("undying");
  index.hasStuffOfNightmares = traits.has("stuff-of-nightmares");
  index.hasFrenzy            = talents.has("frenzy") || traits.has("frenzy");
  index.hasBattleRage        = talents.has("battle-rage");
  index.hasSprint            = talents.has("sprint");
  index.hasRapidReload       = talents.has("rapid-reload");
  index.hasQuickDraw         = talents.has("quick-draw");
  index.hasCounterAttack     = talents.has("counter-attack");
  index.hasTwoWeaponWielder  = talents.has("two-weapon-wielder");
  index.hasTwoWeaponMaster   = talents.has("two-weapon-master");
  index.hasAmbidextrous      = talents.has("ambidextrous");

  actor._wdaIndex = index;
  return index;
}

// ── 2. Применение ActiveEffect к производным данным ─────────────────────────

function collectActiveChanges(actor, modes) {
  const list = [];
  let seq = 0;
  for (const effect of actorEffects(actor)) {
    if (!effect || effect.disabled === true || effect.isSuppressed === true) continue;
    if (isDuplicateSustainedPsyEffect(actor, effect)) continue;
    const changes = Array.isArray(effect.system?.changes)
      ? effect.system.changes
      : (Array.isArray(effect.changes) ? effect.changes : []);
    for (const ch of changes) {
      if (!ch || typeof ch.key !== "string") continue;
      const key = ch.key.trim();
      if (!key) continue;
      const val = parseChangeNumber(ch.value);
      if (!Number.isFinite(val)) continue;
      let mode;
      if (typeof ch.type === "string" && ch.type.trim()) {
        mode = ch.type.trim().toLowerCase();
      } else if (ch.mode !== undefined && ch.mode !== null) {
        mode = modes.legacyByNum[Number(ch.mode)] ?? null;
      } else {
        mode = modes.ADD;
      }
      if (!mode || !VALID_AE_TYPES.has(mode) || mode === modes.CUSTOM) continue;
      const priority = ch.priority !== undefined && ch.priority !== null && Number.isFinite(Number(ch.priority))
        ? Number(ch.priority)
        : (modes.priorities[mode] ?? DEFAULT_CHANGE_PRIORITIES[mode] ?? 20);
      list.push({ key, mode, value: val, priority, seq: seq++ });
    }
  }
  list.sort((a, b) => (a.priority - b.priority) || (a.seq - b.seq));
  return list;
}

function classifyChangeKey(key) {
  // system.characteristics.<k>.total | wda.char.<k> | wda.char.<k>.mod
  let m = key.match(/^system\.characteristics\.([a-z]+)\.total$/);
  if (m && CHAR_KEY_SET.has(m[1])) return { kind: "charTotal", stat: m[1] };

  m = key.match(/^wda\.char\.([a-z]+)(?:\.mod)?$/);
  if (m && CHAR_KEY_SET.has(m[1])) return { kind: "charTotal", stat: m[1] };

  // system.characteristics.<k>.bonus | wda.unnatural.<k> | wda.char.<k>.unnatural
  m = key.match(/^system\.characteristics\.([a-z]+)\.bonus$/);
  if (m && CHAR_KEY_SET.has(m[1])) return { kind: "charBonus", stat: m[1] };

  m = key.match(/^wda\.unnatural\.([a-z]+)$/);
  if (m && CHAR_KEY_SET.has(m[1])) return { kind: "charUnnatural", stat: m[1] };

  m = key.match(/^wda\.char\.([a-z]+)\.unnatural$/);
  if (m && CHAR_KEY_SET.has(m[1])) return { kind: "charUnnatural", stat: m[1] };

  // system.absorption.all | wda.armor.all | wda.armour.all
  if (key === "system.absorption.all") return { kind: "absorptionAll" };
  if (key === "wda.armor.all" || key === "wda.armour.all") return { kind: "armorAll" };

  // system.absorption.<loc> | wda.armor.<loc> | wda.armour.<loc>
  m = key.match(/^system\.absorption\.([a-zA-Z]+)$/);
  if (m && HIT_LOC_SET.has(m[1])) return { kind: "absorptionLoc", loc: m[1] };

  m = key.match(/^wda\.armou?r\.([a-zA-Z]+)$/);
  if (m && HIT_LOC_SET.has(m[1])) return { kind: "armorLoc", loc: m[1] };

  // system.initiative | wda.init
  if (key === "system.initiative" || key === "wda.init") return { kind: "initiative" };

  // system.movement.spd | wda.spd | wda.speed
  if (key === "system.movement.spd" || key === "wda.spd" || key === "wda.speed") return { kind: "speed" };

  // wda.flyer
  if (key === "wda.flyer") return { kind: "flyer" };

  // wda.woundsMax
  if (key === "wda.woundsMax") return { kind: "woundsMax" };

  // wda.fear
  if (key === "wda.fear") return { kind: "fear" };

  // wda.size
  if (key === "wda.size") return { kind: "size" };

  // wda.reactions
  if (key === "wda.reactions") return { kind: "reactions" };

  // wda.pr
  if (key === "wda.pr") return { kind: "pr" };

  // wda.forceField
  if (key === "wda.forceField") return { kind: "forceField" };

  // system.wounds.ablative | wda.ablative
  if (key === "system.wounds.ablative" || key === "wda.ablative") return { kind: "ablative" };

  return null;
}

function applyActiveEffectsCore(actor, system, index = null) {
  if (!actor || !system || typeof system !== "object") return { charDeltas: {}, aeAblative: 0, appliedCount: 0 };

  const modes = getEffectModes();
  const changes = collectActiveChanges(actor, modes);
  system.wda ??= {};

  const charTotalChanges = new Map();
  const charUnnaturalChanges = new Map();
  const charBonusChanges = new Map();
  const armorChanges = [];
  const initChanges = [];
  const speedChanges = [];
  const flyerChanges = [];
  const woundsMaxChanges = [];
  const fearChanges = [];
  const sizeChanges = [];
  const reactionChanges = [];
  const prChanges = [];
  const forceFieldChanges = [];
  const ablativeChanges = [];

  let appliedCount = 0;
  for (const ch of changes) {
    const parsed = classifyChangeKey(ch.key);
    if (!parsed) continue;
    appliedCount++;
    switch (parsed.kind) {
      case "charTotal": {
        let arr = charTotalChanges.get(parsed.stat);
        if (!arr) { arr = []; charTotalChanges.set(parsed.stat, arr); }
        arr.push(ch);
        break;
      }
      case "charUnnatural": {
        let arr = charUnnaturalChanges.get(parsed.stat);
        if (!arr) { arr = []; charUnnaturalChanges.set(parsed.stat, arr); }
        arr.push(ch);
        break;
      }
      case "charBonus": {
        let arr = charBonusChanges.get(parsed.stat);
        if (!arr) { arr = []; charBonusChanges.set(parsed.stat, arr); }
        arr.push(ch);
        break;
      }
      case "absorptionAll":
      case "armorAll":
      case "absorptionLoc":
      case "armorLoc":
        armorChanges.push({ ...ch, parsed });
        break;
      case "initiative":
        initChanges.push(ch);
        break;
      case "speed":
        speedChanges.push(ch);
        break;
      case "flyer":
        flyerChanges.push(ch);
        break;
      case "woundsMax":
        woundsMaxChanges.push(ch);
        break;
      case "fear":
        fearChanges.push(ch);
        break;
      case "size":
        sizeChanges.push(ch);
        break;
      case "reactions":
        reactionChanges.push(ch);
        break;
      case "pr":
        prChanges.push(ch);
        break;
      case "forceField":
        forceFieldChanges.push(ch);
        break;
      case "ablative":
        ablativeChanges.push(ch);
        break;
    }
  }

  // ── 2a. Характеристики (total, unnatural, bonus) ──────────────────────────
  const charDeltas = {};
  const charTotalDeltas = {};
  const touchedStats = new Set([
    ...charTotalChanges.keys(),
    ...charUnnaturalChanges.keys(),
    ...charBonusChanges.keys()
  ]);

  const chars = system.characteristics && typeof system.characteristics === "object"
    ? system.characteristics
    : null;

  let deltaSb = 0;
  let deltaTb = 0;
  let deltaWb = 0;
  let deltaAgB = 0;
  let deltaIb = 0;

  if (chars) {
    const rawMaxAg = system.armorMaxAg;
    const hasArmorMaxAg =
      rawMaxAg !== null &&
      rawMaxAg !== undefined &&
      rawMaxAg !== "" &&
      Number.isFinite(Number(rawMaxAg));
    const maxAgCap = hasArmorMaxAg ? Math.max(0, Number(rawMaxAg)) : Infinity;

    for (const stat of touchedStats) {
      const char = chars[stat];
      if (!char || typeof char !== "object") continue;

      const state = getCharState(char);
      let newTotal = state.total;

      const totalList = charTotalChanges.get(stat);
      if (totalList) {
        for (const ch of totalList) {
          newTotal = applyNumericMode(newTotal, ch.mode, ch.value, modes);
        }
        newTotal = Math.round(newTotal);
        if (newTotal < 0) newTotal = 0;
        if (stat !== "inf" && newTotal > 100) newTotal = 100;
        if (stat === "ag" && hasArmorMaxAg && newTotal > maxAgCap) {
          newTotal = maxAgCap;
        }
        char.total = newTotal;
      }

      // Пересчитываем bonus с сохранением оригинальной сверхъестественной дельты
      let unnaturalDelta = state.unnaturalDelta;
      const unList = charUnnaturalChanges.get(stat);
      if (unList) {
        for (const ch of unList) {
          unnaturalDelta = applyNumericMode(unnaturalDelta, ch.mode, ch.value, modes);
        }
        unnaturalDelta = Math.round(unnaturalDelta);
      }

      let newBonus = Math.floor(newTotal / 10) + unnaturalDelta;
      const bonusList = charBonusChanges.get(stat);
      if (bonusList) {
        for (const ch of bonusList) {
          newBonus = applyNumericMode(newBonus, ch.mode, ch.value, modes);
        }
      }
      newBonus = Math.max(0, Math.round(newBonus));
      char.bonus = newBonus;

      const totalDelta = newTotal - state.total;
      const bonusDelta = newBonus - state.bonus;
      charDeltas[stat] = { totalDelta, bonusDelta };
      if (totalDelta) charTotalDeltas[stat] = totalDelta;

      if (stat === "s") deltaSb = bonusDelta;
      else if (stat === "t") deltaTb = bonusDelta;
      else if (stat === "wp") deltaWb = bonusDelta;
      else if (stat === "ag") deltaAgB = bonusDelta;
      else if (stat === "int") deltaIb = bonusDelta;
    }

    // Пропагация дельт характеристик в зависимые производные поля:
    // 1) Навыки и групповые навыки
    propagateCharDeltasToSkills(system, charTotalDeltas);
    // 2) Поглощение при изменении T.b
    if (deltaTb) applyToughnessBonusDeltaToAbsorption(system, deltaTb);
    // 3) Порог Усталости при изменении T.b или W.b (с сохранением Знамения Стойкости)
    if (deltaTb || deltaWb) recomputeFatigueMax(actor, system, index);
    // 4) Вторичные пулы (переносимый вес, deadMight, когниция)
    if (deltaSb || deltaTb || deltaWb || deltaIb) {
      propagateSecondaryCharPools(actor, system, { deltaSb, deltaTb, deltaWb, deltaIb });
    }
    // 5) Инициатива и движение при изменении A.b (ДО явных AE wda.init / wda.spd!)
    if (deltaAgB) applyAgBonusDeltaToInitiativeAndMovement(actor, system, deltaAgB);
  }

  // ── 2b. Броня и поглощение (all / per-location + подкарты AP) ─────────────
  if (armorChanges.length > 0 && system.absorption && typeof system.absorption === "object") {
    const abs = system.absorption;
    const tb = Number(abs.toughnessBonus ?? chars?.t?.bonus ?? 0) || 0;
    if (!abs.armorOnly || typeof abs.armorOnly !== "object") {
      abs.armorOnly = Object.fromEntries(
        HIT_LOCATIONS.map(loc => {
          const tbLoc = Number(abs.tbByZone?.[loc] ?? tb) || 0;
          return [loc, Math.max(0, (Number(abs[loc]) || 0) - tbLoc)];
        })
      );
    }

    for (const ch of armorChanges) {
      const { kind, loc } = ch.parsed;
      const targets = (kind === "absorptionAll" || kind === "armorAll") ? HIT_LOCATIONS : [loc];
      const targetsArmorOnly = (kind === "armorAll" || kind === "armorLoc");

      for (const targetLoc of targets) {
        const oldArmor = Number(abs.armorOnly[targetLoc]) || 0;
        const oldAbs = Number(abs[targetLoc] ?? (oldArmor + tb)) || 0;
        let armorDelta = 0;

        if (ch.mode === modes.ADD || ch.mode === modes.SUBTRACT) {
          const delta = ch.mode === modes.SUBTRACT ? -ch.value : ch.value;
          if (targetsArmorOnly) {
            const newArmor = Math.max(0, Math.round(oldArmor + delta));
            armorDelta = newArmor - oldArmor;
            abs.armorOnly[targetLoc] = newArmor;
            abs[targetLoc] = Math.max(0, Math.round(oldAbs + armorDelta));
          } else {
            const newAbs = Math.max(0, Math.round(oldAbs + delta));
            const newArmor = Math.max(0, Math.round(oldArmor + delta));
            armorDelta = newArmor - oldArmor;
            abs[targetLoc] = newAbs;
            abs.armorOnly[targetLoc] = newArmor;
          }
        } else if (targetsArmorOnly) {
          const newArmor = Math.max(0, Math.round(applyNumericMode(oldArmor, ch.mode, ch.value, modes)));
          armorDelta = newArmor - oldArmor;
          abs.armorOnly[targetLoc] = newArmor;
          abs[targetLoc] = Math.max(0, Math.round(oldAbs + armorDelta));
        } else {
          const newAbs = Math.max(0, Math.round(applyNumericMode(oldAbs, ch.mode, ch.value, modes)));
          const absDelta = newAbs - oldAbs;
          const newArmor = Math.max(0, Math.round(oldArmor + absDelta));
          armorDelta = newArmor - oldArmor;
          abs[targetLoc] = newAbs;
          abs.armorOnly[targetLoc] = newArmor;
        }

        applyArmorDeltaToSubMaps(abs, targetLoc, armorDelta);
      }
    }
  }

  // ── 2c. Инициатива ────────────────────────────────────────────────────────
  if (initChanges.length > 0) {
    let init = Number(system.initiative) || 0;
    for (const ch of initChanges) {
      init = applyNumericMode(init, ch.mode, ch.value, modes);
    }
    system.initiative = Math.round(init);
  }

  // ── 2d. Скорость (movement.spd) — всегда от movement.halfMove, без дубля ──
  if (speedChanges.length > 0) {
    system.movement ??= { halfMove: 0, move: 0, charge: 0, run: 0 };
    const mv = system.movement;
    const oldSpd = resolveBaseSpeed(actor, mv);

    const isProne = Boolean(system.conditions?.prone);
    const isRapidStrike = system.meleeStance === "rapidstrike";
    const chargeBlocked = isProne || isRapidStrike || Boolean(system.armorNoMove) || (oldSpd > 0 && (Number(mv.charge) || 0) === 0);
    const runBlocked = isProne || isRapidStrike || Boolean(system.armorNoMove || system.armorNoRun) || (oldSpd > 0 && (Number(mv.run) || 0) === 0);

    let spd = oldSpd;
    let explicitZero = false;
    for (const ch of speedChanges) {
      const next = applyNumericMode(spd, ch.mode, ch.value, modes);
      if (next <= 0 && (ch.mode === modes.OVERRIDE || ch.mode === modes.MULTIPLY || ch.mode === modes.DOWNGRADE)) {
        explicitZero = true;
      }
      spd = next;
    }

    if (explicitZero && spd <= 0) {
      spd = 0;
    } else if (spd <= 0) {
      spd = oldSpd > 0 ? 0.5 : 0;
    } else {
      spd = Math.round(spd * 100) / 100;
    }

    if (system.armorNoMove) {
      mv.spd = 0;
      mv.halfMove = 0;
      mv.move = 0;
      mv.charge = 0;
      mv.run = 0;
    } else {
      mv.spd = spd;
      mv.halfMove = spd;
      mv.move = Math.round(spd * 2 * 100) / 100;
      mv.charge = chargeBlocked ? 0 : Math.round(spd * 3 * 100) / 100;
      mv.run = runBlocked ? 0 : Math.round(spd * 6 * 100) / 100;
    }
  }

  // ── 2e. Аблативные раны от ActiveEffect (с учётом уже потраченного aeAblativeUsed) ──
  let aeAblative = 0;
  if (ablativeChanges.length > 0) {
    for (const ch of ablativeChanges) {
      aeAblative = applyNumericMode(aeAblative, ch.mode, ch.value, modes);
    }
    aeAblative = Math.max(0, Math.round(aeAblative));
    const aeUsed = Math.max(0, Math.floor(Number(getFlag(actor, "aeAblativeUsed")) || 0));
    const aeRemaining = Math.max(0, aeAblative - aeUsed);
    if (system.wounds && typeof system.wounds === "object") {
      system.wounds.ablative = aeRemaining;
    }
  }

  // ── 2f. Полёт (wda.flyer), Макс. Раны (wda.woundsMax), Страх (wda.fear),
  //        Размер (wda.size), Реакции (wda.reactions), PR (wda.pr), Щит (wda.forceField) ─
  let aeFlyer = 0;
  if (flyerChanges.length > 0) {
    const existingFlyer = Math.max(
      Number(index?.flyer) || 0,
      Number(system.psyFlyerRating) || 0,
      Number(system.movement?.flyer?.spd) || 0
    );
    aeFlyer = existingFlyer;
    for (const ch of flyerChanges) {
      aeFlyer = applyNumericMode(aeFlyer, ch.mode, ch.value, modes);
    }
    aeFlyer = Math.max(0, Math.round(aeFlyer));
    if (aeFlyer > 0) {
      system.movement ??= { halfMove: 0, move: 0, charge: 0, run: 0 };
      const curFly = Number(system.movement.flyer?.spd) || 0;
      if (aeFlyer > curFly) {
        system.movement.flyer = {
          spd: aeFlyer,
          halfMove: aeFlyer,
          move: aeFlyer * 2,
          charge: aeFlyer * 3,
          run: aeFlyer * 6
        };
      }
    }
  }

  if (woundsMaxChanges.length > 0 && system.wounds && typeof system.wounds === "object") {
    let wMax = Number(system.wounds.max) || 0;
    for (const ch of woundsMaxChanges) {
      wMax = applyNumericMode(wMax, ch.mode, ch.value, modes);
    }
    system.wounds.max = Math.max(0, Math.round(wMax));
  }

  if (fearChanges.length > 0) {
    let fear = Number(system.fearRating) || 0;
    for (const ch of fearChanges) {
      fear = applyNumericMode(fear, ch.mode, ch.value, modes);
    }
    system.fearRating = Math.max(0, Math.round(fear));
  }

  if (sizeChanges.length > 0) {
    const oldSize = Number(system.sizeTotal ?? system.size) || 0;
    let newSize = oldSize;
    for (const ch of sizeChanges) {
      newSize = applyNumericMode(newSize, ch.mode, ch.value, modes);
    }
    newSize = Math.round(newSize);
    const sizeDelta = newSize - oldSize;
    system.sizeTotal = newSize;
    system.sizeMod = (Number(system.sizeMod) || 0) + sizeDelta;
    if (sizeDelta && speedChanges.length === 0) {
      applySpeedDeltaToMovement(actor, system, sizeDelta);
    }
  }

  let aeReactions = 0;
  if (reactionChanges.length > 0) {
    for (const ch of reactionChanges) {
      aeReactions = applyNumericMode(aeReactions, ch.mode, ch.value, modes);
    }
    aeReactions = Math.max(0, Math.round(aeReactions));
  }

  if (prChanges.length > 0) {
    system.psyker ??= { class: "bound", rating: 0, sustain: 0, currentRating: 0 };
    const oldRating = Number(system.psyker.rating) || 0;
    let newRating = oldRating;
    for (const ch of prChanges) {
      newRating = applyNumericMode(newRating, ch.mode, ch.value, modes);
    }
    newRating = Math.max(0, Math.round(newRating));
    const prDelta = newRating - oldRating;
    system.psyker.rating = newRating;
    const baseCur = system.psyker.currentRating !== undefined && system.psyker.currentRating !== null
      ? (Number(system.psyker.currentRating) || 0)
      : Math.max(0, oldRating - (Number(system.psyker.sustain) || 0));
    system.psyker.currentRating = Math.max(0, baseCur + prDelta);
  }

  let aeForceField = 0;
  if (forceFieldChanges.length > 0) {
    const existingFF = Number(system.psyForceField?.rating) || 0;
    aeForceField = existingFF;
    for (const ch of forceFieldChanges) {
      aeForceField = applyNumericMode(aeForceField, ch.mode, ch.value, modes);
    }
    aeForceField = Math.max(0, Math.min(100, Math.round(aeForceField)));
    if (aeForceField > existingFF) {
      const ffObj = { rating: aeForceField, label: "Пси-щит (ActiveEffect)" };
      system.psyForceField = ffObj;
      system.derived ??= {};
      system.derived.psyForceField = ffObj;
    }
  }

  system.wda.aeCharDeltas = charDeltas;
  system.wda.aeAblative = aeAblative;
  system.wda.aeFlyer = aeFlyer;
  system.wda.aeReactions = aeReactions;
  system.wda.aeForceField = aeForceField;
  system.wda.aeAppliedCount = appliedCount;

  return { charDeltas, aeAblative, aeFlyer, aeReactions, aeForceField, appliedCount };
}

/**
 * Применить активные Foundry ActiveEffect к производным полям актора.
 * Поддерживает Array и Collection, пропускает disabled/isSuppressed,
 * соблюдает лимиты DoomBC (кап 100 кроме inf, armorMaxAg, сохранение Unnatural bonus,
 * пересчёт навыков/усталости/инициативы/движения и подкарт поглощения).
 */
export function applyActiveEffectsToDerived(actor, system = actor?.system) {
  if (!actor || !system || typeof system !== "object") {
    return { charDeltas: {}, aeAblative: 0, appliedCount: 0 };
  }

  const prev = _aeSnapshots.get(system);
  let base;
  if (prev && matchesDerivedFingerprint(system, prev.post)) {
    restoreDerivedSnapshot(system, prev.base);
    base = prev.base;
  } else {
    base = captureDerivedSnapshot(system);
  }

  const result = applyActiveEffectsCore(actor, system, actor._wdaIndex || null);
  _aeSnapshots.set(system, { base, post: captureDerivedSnapshot(system) });
  return result;
}

// ── 3. Ярость (Frenzy / Battle Rage) ────────────────────────────────────────

function detectBattleRage(actor, index = null) {
  if (index) return Boolean(index.hasBattleRage);
  if (actor?._wdaIndex) return Boolean(actor._wdaIndex.hasBattleRage);
  for (const item of actorItems(actor)) {
    if (!item || item.type !== "talent") continue;
    const slugs = normalizeItemSlugs(item, TALENT_PATTERNS);
    if (slugs.includes("battle-rage")) return true;
  }
  return false;
}

function applyFrenzyCore(actor, system, index = null) {
  if (!actor || !system || typeof system !== "object") return false;

  system.wda ??= {};
  const isFrenzied = resolveFrenzyState(actor, system);
  // Явно гидратируем system.conditions.frenzied (SchemaField в v13/v14 отбрасывает незадекларированные поля)
  system.conditions ??= {};
  system.conditions.frenzied = isFrenzied;

  if (!isFrenzied) {
    system.wda.frenzyActive = false;
    system.wda.frenzyCanParry = false;
    system.wda.frenzyMods = null;
    system.wda.frenzyNote = "";
    return false;
  }

  // По канону DoomBC: Ярость даёт +10 WS, S, W (БЕЗ +10 T!) и −20 BS, I, F;
  // Боевой Гнев (Battle Rage) открывает Парирование и +30 к выходу при верной гибели,
  // но НЕ снимает штраф −20 к I и F.
  const hasBattleRage = detectBattleRage(actor, index);
  const mods = {
    ws: 10,
    s: 10,
    wp: 10,
    bs: -20,
    int: -20,
    fel: -20
  };

  const chars = system.characteristics && typeof system.characteristics === "object"
    ? system.characteristics
    : null;

  if (chars) {
    const charTotalDeltas = {};
    let deltaSb = 0;
    let deltaWb = 0;
    let deltaIb = 0;

    for (const [stat, delta] of Object.entries(mods)) {
      if (!delta) continue;
      const char = chars[stat];
      if (!char || typeof char !== "object") continue;

      const state = getCharState(char);
      const newTotal = clamp(state.total + delta, 0, 100);
      const newBonus = Math.max(0, Math.floor(newTotal / 10) + state.unnaturalDelta);

      char.total = newTotal;
      char.bonus = newBonus;

      const totalDelta = newTotal - state.total;
      const bonusDelta = newBonus - state.bonus;
      if (totalDelta) charTotalDeltas[stat] = totalDelta;
      if (stat === "s") deltaSb = bonusDelta;
      else if (stat === "wp") deltaWb = bonusDelta;
      else if (stat === "int") deltaIb = bonusDelta;
    }

    propagateCharDeltasToSkills(system, charTotalDeltas);
    if (deltaWb) recomputeFatigueMax(actor, system, index);
    if (deltaSb || deltaWb || deltaIb) {
      propagateSecondaryCharPools(actor, system, { deltaSb, deltaWb, deltaIb });
    }
  }

  system.wda.frenzyActive = true;
  system.wda.frenzyCanParry = hasBattleRage;
  system.wda.frenzyMods = mods;
  system.wda.frenzyNote = hasBattleRage
    ? "Ярость (Боевой Гнев / Боевая Ярость): +10 WS/S/W, −20 BS/I/F (иммунитет к Оглушению, Страху и −10 Усталости; Парирование доступно, +30 к выходу при верной гибели)"
    : "Ярость: +10 WS/S/W, −20 BS/I/F (иммунитет к Оглушению, Страху и −10 Усталости; нельзя Избегать)";

  return true;
}

/**
 * Применить модификаторы состояния Ярости к производным характеристикам, навыкам, усталости и поглощению.
 * Читает нативное `system.conditions.frenzied` с фоллбэком на legacy-флаг `frenzied`.
 * С талантом Battle Rage / Боевая Ярость не штрафует I и F и открывает Парирование.
 */
export function applyFrenzyDerived(actor, system = actor?.system) {
  if (!actor || !system || typeof system !== "object") return false;

  const prev = _frenzySnapshots.get(system);
  let base;
  if (prev && matchesDerivedFingerprint(system, prev.post)) {
    restoreDerivedSnapshot(system, prev.base);
    base = prev.base;
  } else {
    base = captureDerivedSnapshot(system);
  }

  const active = applyFrenzyCore(actor, system, null);
  _frenzySnapshots.set(system, { base, post: captureDerivedSnapshot(system) });
  return active;
}

// ── 4. Полёт (Flyer), Спринт (Sprint) и слои аблативных ран ─────────────────

function computeStandaloneAeAblative(actor) {
  const modes = getEffectModes();
  const changes = collectActiveChanges(actor, modes);
  let val = 0;
  for (const ch of changes) {
    if (ch.key === "system.wounds.ablative" || ch.key === "wda.ablative") {
      val = applyNumericMode(val, ch.mode, ch.value, modes);
    }
  }
  return Math.max(0, Math.round(val));
}

function normalizeAblativeLayers(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const value = Math.max(0, Number(entry.value) || 0);
    const max = Math.max(0, Number(entry.max ?? entry.value) || 0);
    out.push({
      id: String(entry.id ?? ""),
      label: String(entry.label ?? ""),
      value,
      max,
      source: String(entry.source ?? "")
    });
  }
  return out;
}

/**
 * Рассчитать производные поля движения (Flyer(X), Sprint) и суммарные временные аблативные раны.
 */
export function applyMovementAndAblativeDerived(actor, system = actor?.system, index = null) {
  if (!actor || !system || typeof system !== "object") return null;

  const idx = index || actor._wdaIndex || buildActorAbilityIndex(actor);
  system.movement ??= { halfMove: 0, move: 0, charge: 0, run: 0 };
  system.wda ??= {};

  // Ограничения передвижения от модификаций брони (noMove / noRun)
  if (idx.armorNoMove || system.armorNoMove) {
    system.movement.halfMove = 0;
    system.movement.move = 0;
    system.movement.charge = 0;
    system.movement.run = 0;
  } else if (idx.armorNoRun || system.armorNoRun) {
    system.movement.run = 0;
  }

  // Flyer (X): максимум из черт, модификаций/снаряжения, поддерживаемых психосил и ActiveEffect wda.flyer
  const effFlyer = Math.max(
    idx.flyer || 0,
    Number(system.psyFlyerRating) || 0,
    Number(system.itemFlyerRating) || 0,
    Number(system.wda?.aeFlyer) || 0
  );
  if (effFlyer > 0) {
    const f = effFlyer;
    system.movement.flyer = {
      spd: f,
      halfMove: f,
      move: f * 2,
      charge: f * 3,
      run: f * 6
    };
  } else {
    system.movement.flyer = null;
  }

  // Sprint (×2 к Бегу полным действием)
  if (idx.hasSprint) {
    system.movement.sprintRun = (Number(system.movement.run) || 0) * 2;
    system.wda.sprintNote = "Спринт: Полное движение +A.b м, Бег ×2 (Усталость при 2 раундах подряд)";
  } else {
    system.movement.sprintRun = null;
    system.wda.sprintNote = "";
  }

  // Аблативные раны: флаг warhammer-dbc.ablativeLayers (с фоллбэком на legacy) + ActiveEffect wda.ablative
  const rawLayers = getFlag(actor, "ablativeLayers");
  const layers = normalizeAblativeLayers(rawLayers);
  const layersSum = layers.reduce((sum, l) => sum + l.value, 0);

  const aeAblative = system.wda.aeAblative !== undefined
    ? Math.max(0, Number(system.wda.aeAblative) || 0)
    : computeStandaloneAeAblative(actor);
  const aeUsed = Math.max(0, Math.floor(Number(getFlag(actor, "aeAblativeUsed")) || 0));
  const aeRemaining = Math.max(0, aeAblative - aeUsed);

  const ablativeTotal = layersSum + aeRemaining;
  system.wda.aeAblativeRemaining = aeRemaining;
  system.wda.ablativeLayers = layers;
  system.wda.ablativeTotal = ablativeTotal;

  if (system.wounds && typeof system.wounds === "object") {
    system.wounds.ablative = ablativeTotal;
  }

  return {
    flyer: system.movement.flyer,
    sprintRun: system.movement.sprintRun,
    ablativeTotal,
    ablativeLayers: layers
  };
}

// ── 5. Мастер-провайдер производных данных ──────────────────────────────────

/**
 * Главный провайдер производных данных автоматизации Warhammer DBC.
 * Вызывает шаги 1–4 безопасно и идемпотентно, никогда не бросает исключения на неполных данных.
 */
export function applyDerivedEnhancements(actor, system = actor?.system) {
  if (!actor || typeof actor !== "object") return null;
  if (!system || typeof system !== "object") {
    try {
      return { index: buildActorAbilityIndex(actor), wda: null };
    } catch (err) {
      console.error(`${MODULE_ID} | Ошибка индексации актора:`, err);
      return null;
    }
  }

  try {
    const prev = _masterSnapshots.get(system);
    let base;
    if (prev && matchesDerivedFingerprint(system, prev.post)) {
      restoreDerivedSnapshot(system, prev.base);
      base = prev.base;
    } else {
      base = captureDerivedSnapshot(system);
    }

    const index = buildActorAbilityIndex(actor);
    applyActiveEffectsCore(actor, system, index);
    applyFrenzyCore(actor, system, index);
    applyMovementAndAblativeDerived(actor, system, index);

    _masterSnapshots.set(system, { base, post: captureDerivedSnapshot(system) });
    return { index, wda: system.wda };
  } catch (err) {
    console.error(`${MODULE_ID} | Ошибка applyDerivedEnhancements:`, err);
    return null;
  }
}

// ── 6. Переключение состояния Ярости с анонсом в чат ────────────────────────

/**
 * Переключить (или принудительно выставить) нативное состояние Ярости
 * в `system.conditions.frenzied` (с очисткой legacy-флага при выключении)
 * и опубликовать карточку-уведомление в чат.
 * @param {object} actor
 * @param {boolean | null} [forceState=null]
 * @returns {Promise<boolean>} Новое состояние frenzied
 */
export async function toggleFrenzy(actor, forceState = null) {
  if (!actor || typeof actor !== "object") return false;

  const wasActive = resolveFrenzyState(actor, actor.system);
  if (!canModifyActor(actor)) return wasActive;

  const nextState = (forceState === null || forceState === undefined)
    ? !wasActive
    : Boolean(forceState);

  if (nextState === wasActive) return nextState;

  if (typeof actor.update === "function") {
    await actor.update({ "system.conditions.frenzied": nextState });
  }
  if (actor.system && typeof actor.system === "object") {
    actor.system.conditions ??= {};
    if (actor.system.conditions.frenzied !== nextState) {
      actor.system.conditions.frenzied = nextState;
    }
  }
  if (!nextState && getFlag(actor, "frenzied") !== undefined) {
    await unsetFlag(actor, "frenzied");
  }

  const hasBattleRage = detectBattleRage(actor);
  const safeName = esc(actor.name || "Персонаж");

  if (nextState) {
    const penaltyLine = hasBattleRage
      ? "<b>Штрафы:</b> −20 BS, −20 I, −20 F (Боевой Гнев / Боевая Ярость: Парирование доступно, Уклонение запрещено)"
      : "<b>Штрафы:</b> −20 BS, −20 I, −20 F (нельзя Избегать)";

    await postChatCard({
      actor,
      title: "Ярость активирована",
      subtitle: `${safeName} впадает в боевую Ярость!`,
      lines: [
        "<b>Бонусы:</b> +10 WS, +10 S, +10 W (игнорирует −10 Усталости, иммунитет к Оглушению и Морали)",
        penaltyLine
      ],
      footer: hasBattleRage
        ? "Выход из Ярости: тест W+0 (1 попытка в Ход; +30 при почти верной гибели)."
        : "Выход из Ярости: тест W+0 (1 попытка в Ход).",
      cls: "wda-frenzy-on"
    });
  } else {
    await postChatCard({
      actor,
      title: "Ярость завершена",
      subtitle: `${safeName} выходит из состояния Ярости.`,
      lines: ["Модификаторы Ярости сняты."],
      cls: "wda-frenzy-off"
    });
  }

  return nextState;
}

// ── 7. Регистрация derived-провайдера в системе warhammer-dbc ───────────────

/**
 * Зарегистрировать `applyDerivedEnhancements` в системе `warhammer-dbc`.
 * Использует переданный `derivedCharacterMod.registerDerivedActorProvider`,
 * `game.warhammerDBC?.registerDerivedActorProvider` или нативный `registerDerivedActorProvider`.
 * Возвращает функцию отмены регистрации.
 */
export function registerDerivedEnhancements(derivedCharacterMod = null) {
  const registerFn =
    derivedCharacterMod?.registerDerivedActorProvider ??
    globalThis.game?.warhammerDBC?.registerDerivedActorProvider ??
    registerDerivedActorProvider ??
    null;

  if (typeof registerFn !== "function") {
    console.warn(`${MODULE_ID} | registerDerivedActorProvider недоступен — провайдер производных данных не зарегистрирован.`);
    return () => {};
  }

  return registerFn(MODULE_ID, applyDerivedEnhancements);
}
