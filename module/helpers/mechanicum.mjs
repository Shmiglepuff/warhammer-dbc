// module/helpers/mechanicum.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Чистые L1-предикаты и расчёт механик книги «Механикум и Сервиторы».
//  Импортирует ТОЛЬКО constants/* и ./utils.mjs (нулевые нарушения L1).
// ════════════════════════════════════════════════════════════════════════════

import { actorItemsArray } from "./utils.mjs";
import { identifyMechanicusFrame, effectiveImplantQuality, isImplantToggleActive } from "../constants/implant-mechanics.mjs";

// Локальная копия ключа книги, чтобы не подтягивать 176 КБ справочник mechanicum-arsenal.mjs в eager-загрузку.
const MECHANICUM_BOOK_KEY = "mechanicum";

const MECH_ACTOR_RE = /техножрец|технопровидец|магос|архимагос|доминус|секутор|скитарий|сикариец|электрожрец|корпускар|фульгурит|механикум|механикус|лексмеханик|эксплоратор|ксенарит|tech-?priest|magos|archmagos|dominus|skitarii|sicarian|electropriest|mechanicu[ms]/i;
const ARCHMAGOS_RE  = /архимагос|archmagos/i;
const DARK_ANGELS_RE = /т[её]мн[а-яё]*\s+ангел|dark\s+angel/i;
const TERM_CHAMP_RE  = /чемпион[\s–-]*терминатор|terminator\s+champion|чист[а-яё]+/i;

const SICARIAN_ARMOUR_RE  = /Sicarian\s+Battle\s+Armour|Боевые\s+Латы\s+Сикарийца/i;
const MARSHAL_CROWN_RE    = /Marshal['’]?s?\s+Crown|Корона\s+Маршала/i;
const CONTROL_STAVE_RE    = /Control\s+Stave|Посох\s+Контроля|Посох\s+Аукторит/i;
const CORPOSANT_STAVE_RE  = /Corposant\s+Stave|Посох\s+Корпосант|Посох\s+Огней\s+Эльмоса/i;
const EMOTIONAL_VAULT_RE  = /Emotional\s+Vault|Хранилище\s+Эмоций/i;
const BETA_WAVE_RE        = /Beta[\s–-]*Wave\s+Generator|Генератор\s+Бета[\s–-]*Волн/i;
const OMNISPEX_RE         = /Omnispex|Ompispex|Омниспекс/i;
const VENERATION_RE       = /Bionics\s+of\s+Veneration|Бионика\s+Почтения/i;
const VOLTAIC_RE          = /Voltaic\s+Blaster|Вольтаик\s+Бластер/i;
const TECHNO_MITRE_RE     = /Cerebral\s+Techno[\s–-]*Mitre|Церебральн[а-яё]*\s+Техно[\s–-]*Митра/i;
const BINARY_CORTEX_RE    = /Binary\s+Cortex|Бинарн[а-яё]*\s+Кора/i;
const THRALLNET_RE        = /Cantic\s+Thrallnet|Хоральн[а-яё]*\s+Траллсеть/i;
const CYBERNETICA_RE      = /Cybernetica\s+Cortex|Кибернетическ[а-яё]*\s+Кора/i;
const ASPERGILLUM_RE      = /Aspergillum\s+of\s+Tarentum|Аспергилла\s+Тарента/i;
const SURGE_WAFER_RE      = /Imperative\s+Surge[\s–-]*Wafer|Пластина\s+Всплеска\s+Императивов/i;
const HYDRAULIC_CLAW_RE   = /Hydraulic\s+Claw|Гидравлическ[а-яё]*\s+Клешня/i;
const ADAMANTINE_HAND_RE  = /Adamantine\s+Hand|Адамантинов[а-яё]*\s+Рука/i;
const MAG_INVERTER_RE     = /Mag[\s–-]*Inverter\s+Shield|Маг[\s–-]*Инвертирующ[а-яё]*\s+Щит/i;
const SERVITOR_TRAIT_RE   = /Base\s+of\s+Servitor|База\s+Сервитора|^Cherub\b|^Херувим(?![а-яё])/i;
const GLADIATOR_MOM_RE    = /Gladiator\s+Momentum|Гладиатор\s*\(Очки\s+Момента\)|Хроногладиатор/i;
const CLIMB_SPINDLES_RE   = /Climbing\s+Spindles|Шпиндели\s+для\s+Карабканья/i;
const VOLTLOCK_RE         = /Voltlock|Вольтлок/i;
const RUNIC_CIRCUIT_RE    = /Runic\s+Circuit|Руническ[а-яё]*\s+Цеп/i;

function readFlag(doc, key) {
  if (!doc) return undefined;
  if (typeof doc.getFlag === "function") return doc.getFlag("warhammer-dbc", key);
  return doc.flags?.["warhammer-dbc"]?.[key];
}

function isInstalledImplant(item) {
  if (!item || (item.type !== "implant" && item.type !== "cybernetic")) return false;
  return Boolean(readFlag(item, "installed"));
}

function isEquipped(item) {
  if (!item) return false;
  return Boolean(item.system?.equipped);
}

function findInstalledImplant(actor, re) {
  return actorItemsArray(actor).find(i => isInstalledImplant(i) && re.test(String(i.name || ""))) || null;
}

function findOwnedItem(actor, re, types = null) {
  return actorItemsArray(actor).find(i => {
    if (types && !types.includes(i.type)) return false;
    return re.test(String(i.name || ""));
  }) || null;
}

function actorEliteText(actor) {
  const s = actor?.system || {};
  const arr = Array.isArray(s.eliteArchetypes) ? s.eliteArchetypes : [];
  const names = arr.map(e => (typeof e === "string" ? e : e?.name || "")).join(" ");
  return `${s.archetype || ""} ${s.eliteArchetype || ""} ${names} ${s.faction || ""} ${s.legion || ""} ${s.subrace || ""}`;
}

/** Относится ли персонаж к Механикум / Адептус Механикус / Тёмным Механикум / Скитариям. */
export function isMechanicumActor(actor) {
  if (!actor) return false;
  const s = actor.system || {};
  if (s.isTechpriest) return true;
  if (MECH_ACTOR_RE.test(actorEliteText(actor))) return true;
  return actorItemsArray(actor).some(i =>
    (i.type === "trait" && /Mechanicum\s+Implants|Импланты\s+Механикум/i.test(String(i.name || "")))
    || (isInstalledImplant(i) && ["mechanicus", "skitarii", "mechEnergy", "mechFocus", "mechOther"].includes(i.system?.category))
  );
}

/**
 * Расчёт эффективной Редкости предмета книги «Механикум и Сервиторы» для актёра:
 *  • +1 ко всему снаряжению/кибернетике для персонажей не из Механикум;
 *  • Phosphex Pistol: Архимагос → R 4, иначе нельзя снизить;
 *  • Phosphex Incinerator Cannon: Тёмные Ангелы Чемпион-Терминатор → R 4, иначе нельзя снизить;
 *  • Phosphex Grenade: редкость нельзя снизить;
 *  • Rod of Office (Poor.Q): R 0 (символ власти).
 */
export function effectiveMechanicumRarity(actor, item) {
  if (!item) return { base: 0, effective: 0, delta: 0, locked: false, note: "" };
  const name = String(item.name || "");
  const sys = item.system || {};
  const base = Number(sys.availability ?? 0) || 0;
  const isMechBook = sys.book === MECHANICUM_BOOK_KEY || /Механикум и Сервиторы/i.test(String(sys.source || ""));
  if (!isMechBook) return { base, effective: base, delta: 0, locked: false, note: "" };

  // Poor.Q Посох Власти = R 0
  if (/Rod\s+of\s+Office|Посох\s+Власти/i.test(name) && String(sys.quality || "").toLowerCase() === "poor") {
    return { base, effective: 0, delta: -base, locked: false, note: "Poor.Q Посох Власти: лишь символ власти (R 0)" };
  }

  const mech = isMechanicumActor(actor);
  const eliteTxt = actorEliteText(actor);

  if (/Phosphex\s+Pistol|Фосфексн[а-яё]*\s+Пистолет/i.test(name)) {
    if (ARCHMAGOS_RE.test(eliteTxt)) {
      return { base, effective: 4, delta: 4 - base, locked: true, note: "Архимагос снижает редкость Фосфексного Пистолета до R 4 (ниже снизить нельзя)" };
    }
    const eff = mech ? base : base + 1;
    return { base, effective: eff, delta: eff - base, locked: true, note: mech ? "Редкость Фосфексного Пистолета нельзя снизить" : "+1 для не-Механикум; редкость нельзя снизить" };
  }

  if (/Phosphex\s+Incinerator\s+Cannon|Фосфексн[а-яё]*\s+Сжигающ/i.test(name)) {
    if (DARK_ANGELS_RE.test(eliteTxt) && TERM_CHAMP_RE.test(eliteTxt)) {
      return { base, effective: 4, delta: 4 - base, locked: true, note: "Тёмные Ангелы (Чемпион Терминатор): R 4 (ниже снизить нельзя)" };
    }
    const eff = mech ? base : base + 1;
    return { base, effective: eff, delta: eff - base, locked: true, note: mech ? "Редкость Фосфексного Сжигающего Орудия нельзя снизить" : "+1 для не-Механикум; редкость нельзя снизить" };
  }

  if (/Phosphex\s+Grenade|Фосфексн[а-яё]*\s+Граната/i.test(name)) {
    const eff = mech ? base : base + 1;
    return { base, effective: eff, delta: eff - base, locked: true, note: mech ? "Редкость Фосфексной Гранаты нельзя снизить" : "+1 для не-Механикум; редкость нельзя снизить" };
  }

  if (!mech) {
    return { base, effective: base + 1, delta: 1, locked: false, note: "+1 к редкости снаряжения Механикум для не-Механикум" };
  }
  return { base, effective: base, delta: 0, locked: false, note: "Персонаж Механикум: базовая редкость" };
}

export function hasDominusSecutorOrArchmagosFrame(actor) {
  if (!actor) return false;
  if (/доминус|секутор|архимагос|dominus|secutor|archmagos/i.test(actorEliteText(actor))) return true;
  return actorItemsArray(actor).some(i => {
    if (!isInstalledImplant(i)) return false;
    const fid = identifyMechanicusFrame(i);
    if (fid === "dominus") return true;
    return /секутор|архимагос|secutor|archmagos/i.test(String(i.name || ""));
  });
}

export function hasSicarianBattleArmour(actor) {
  return actorItemsArray(actor).some(i =>
    SICARIAN_ARMOUR_RE.test(String(i.name || ""))
    && ((i.type === "armor" && isEquipped(i)) || isInstalledImplant(i))
  );
}

export function hasActiveMarshalCrown(actor) {
  return actorItemsArray(actor).some(i =>
    MARSHAL_CROWN_RE.test(String(i.name || ""))
    && (isInstalledImplant(i) || i.type === "trait" || i.type === "talent")
  );
}

export function hasControlStave(actor) {
  return actorItemsArray(actor).some(i => i.type === "weapon" && isEquipped(i) && CONTROL_STAVE_RE.test(String(i.name || "")));
}

export function hasCorposantStave(actor) {
  return actorItemsArray(actor).some(i => i.type === "weapon" && isEquipped(i) && CORPOSANT_STAVE_RE.test(String(i.name || "")));
}

export function getEmotionalVault(actor) {
  return findInstalledImplant(actor, EMOTIONAL_VAULT_RE);
}

export function getBetaWaveGenerator(actor) {
  return findInstalledImplant(actor, BETA_WAVE_RE)
    || findOwnedItem(actor, BETA_WAVE_RE, ["tool", "gear"]);
}

export function hasOmnispex(actor) {
  return Boolean(findOwnedItem(actor, OMNISPEX_RE, ["gear", "tool"]));
}

export function getBionicsOfVeneration(actor) {
  return findInstalledImplant(actor, VENERATION_RE);
}

export function hasVoltaicBlaster(actor) {
  return Boolean(findOwnedItem(actor, VOLTAIC_RE, ["weapon"]));
}

export function getCerebralTechnoMitre(actor) {
  return findInstalledImplant(actor, TECHNO_MITRE_RE);
}

export function getBinaryCortex(actor) {
  return findInstalledImplant(actor, BINARY_CORTEX_RE);
}

export function hasCanticThrallnet(actor) {
  return Boolean(findInstalledImplant(actor, THRALLNET_RE)) && hasActiveMarshalCrown(actor);
}

export function getCyberneticaCortex(actor) {
  return findInstalledImplant(actor, CYBERNETICA_RE);
}

export function hasActiveAspergillum(actor) {
  const imp = findInstalledImplant(actor, ASPERGILLUM_RE);
  if (imp && isImplantToggleActive(imp)) return imp;
  const am = actorItemsArray(actor).find(i => i.type === "armorMod" && ASPERGILLUM_RE.test(String(i.name || "")) && i.system?.active);
  return am || null;
}

export function hasActiveSurgeWafer(actor) {
  const wafer = actorItemsArray(actor).find(i => i.type === "gear" && SURGE_WAFER_RE.test(String(i.name || "")));
  if (!wafer) return null;
  if (readFlag(wafer, "techActive") || readFlag(actor, "surgeWaferActive")) return wafer;
  return null;
}

export function hasHydraulicClaw(actor) {
  return actorItemsArray(actor).some(i =>
    HYDRAULIC_CLAW_RE.test(String(i.name || ""))
    && ((i.type === "weapon" && isEquipped(i)) || isInstalledImplant(i))
  );
}

export function hasAdamantineHand(actor) {
  return Boolean(findInstalledImplant(actor, ADAMANTINE_HAND_RE));
}

export function hasMagInverterShield(actor) {
  return actorItemsArray(actor).some(i => i.type === "weapon" && isEquipped(i) && MAG_INVERTER_RE.test(String(i.name || "")));
}

export function hasVoltlockWeapon(actor) {
  return Boolean(findOwnedItem(actor, VOLTLOCK_RE, ["weapon"]));
}

export function hasRunicCircuit(actor) {
  return Boolean(findInstalledImplant(actor, RUNIC_CIRCUIT_RE));
}

export function hasServitorOrCherubTrait(actor) {
  // Older imported chassis predate the separate Base of Servitor / Cherub trait.
  if (["armed","labor","primitive","cherub","breacher","destroyer","redemption"].includes(actor?.flags?.["warhammer-dbc"]?.servitor?.base)) return true;
  if (actorItemsArray(actor).some(i=>i.type === "trait" && /^(?:Профильный (?:Боец|Рабочий)|Запрограммированные Инстинкты)$/i.test(i.name))) return true;
  return actorItemsArray(actor).some(i => i.type === "trait" && SERVITOR_TRAIT_RE.test(String(i.name || "")));
}

export function hasGladiatorMomentum(actor) {
  if (/Хроногладиатор|Chrono[\s–-]*Gladiator/i.test(String(actor?.name || ""))) return true;
  return actorItemsArray(actor).some(i => (i.type === "trait" || i.type === "talent") && GLADIATOR_MOM_RE.test(String(i.name || "")));
}

export function hasClimbingSpindles(actor) {
  return Boolean(findOwnedItem(actor, CLIMB_SPINDLES_RE, ["weapon"]));
}

/**
 * Посох Корпосант: расчёт дальности Техночуда «Люминен Шок» = (I.b + макс. Rng оружия) × 5 м.
 */
export function corposantLuminenShockRange(actor, staveItem = null) {
  const ib = Number(actor?.system?.characteristics?.int?.bonus) || 0;
  const stave = staveItem || actorItemsArray(actor).find(i => i.type === "weapon" && isEquipped(i) && CORPOSANT_STAVE_RE.test(String(i.name || "")));
  const maxRng = Math.max(4, Number(stave?.system?.range) || 4);
  return (ib + maxRng) * 5;
}

/**
 * Сводка производных бонусов от кибернетики/снаряжения книги «Механикум и Сервиторы».
 */
export function resolveMechanicumDerivedState(actor, opts = {}) {
  const out = {
    sicarianArmour: false,
    sicarianEnergyBonus: 0,
    sicarianNimble: 0,
    venerationTechBonus: 0,
    venerationSocialBonus: 0,
    venerationInfBonus: 0,
    venerationHaywireReduce: 0,
    binaryCortex: false,
    binarySecondIntB: 0,
    binaryCogMaxBonus: 0,
    binaryCogRegenBonus: 0,
    binarySlavoslovieCap: 1,
    cyberneticaCortex: false,
    cyberneticaMachinesMult: 1,
    cyberneticaAgPenalty: 0,
    hydraulicClawAgPenalty: 0,
    canticThrallnet: false,
    canticMinMachineRisk: 0,
    surgeWaferActive: false,
    surgeWaferQuality: "",
    corposantStave: false,
    corposantLuminenShockMeters: 0
  };
  if (!actor) return out;

  const qualityBoost = opts.qualityBoost !== undefined
    ? (Number(opts.qualityBoost) || 0)
    : (Number(actor.system?.frameState?.qualityBoost) || 0);
  const size = Number(actor.system?.sizeTotal ?? actor.system?.size) || 0;
  const hasHeavyFrame = hasDominusSecutorOrArchmagosFrame(actor);
  const intB = Number(actor.system?.characteristics?.int?.bonus) || 0;

  if (hasSicarianBattleArmour(actor)) {
    out.sicarianArmour = true;
    // Если надета именно как броня (а не через IMPLANT_MECH), добавляем 1⚡ Актуаторных Банок.
    const installedAsImpl = Boolean(findInstalledImplant(actor, SICARIAN_ARMOUR_RE));
    out.sicarianEnergyBonus = installedAsImpl ? 0 : 1;
    out.sicarianNimble = 10;
  }

  const ven = getBionicsOfVeneration(actor);
  if (ven) {
    const q = effectiveImplantQuality(ven, qualityBoost);
    out.venerationTechBonus = 10;
    out.venerationSocialBonus = 10;
    out.venerationInfBonus = 10;
    if (q === "good" || q === "best" || q === "artisan") out.venerationHaywireReduce = 2;
  }

  const bin = getBinaryCortex(actor);
  if (bin) {
    out.binaryCortex = true;
    out.binarySlavoslovieCap = 2;
    const secondIntB = Math.max(0, Number(readFlag(bin, "secondBrainIntB") ?? readFlag(actor, "binaryCortexIntB")) || 0);
    out.binarySecondIntB = secondIntB;
    if (secondIntB > 0) {
      out.binaryCogMaxBonus = secondIntB;
      out.binaryCogRegenBonus = Math.ceil(secondIntB / 2);
    }
  }

  const cyb = getCyberneticaCortex(actor);
  if (cyb) {
    out.cyberneticaCortex = true;
    out.cyberneticaMachinesMult = Math.max(1, intB);
    if (size <= 0 && !hasHeavyFrame) out.cyberneticaAgPenalty = -10;
  }

  if (hasHydraulicClaw(actor) && size <= 0 && !hasHeavyFrame) {
    out.hydraulicClawAgPenalty = -10;
  }

  if (hasCanticThrallnet(actor)) {
    out.canticThrallnet = true;
    out.canticMinMachineRisk = 4;
  }

  const surge = hasActiveSurgeWafer(actor);
  if (surge) {
    out.surgeWaferActive = true;
    out.surgeWaferQuality = String(surge.system?.quality || "common").toLowerCase();
  }

  if (hasCorposantStave(actor)) {
    out.corposantStave = true;
    out.corposantLuminenShockMeters = corposantLuminenShockRange(actor);
  }

  return out;
}
