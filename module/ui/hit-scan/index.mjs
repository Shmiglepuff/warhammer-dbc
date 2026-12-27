// module/ui/hit-scan/index.mjs
// ═══════════════════════════════════════════════════════════════════════════
//  Чистый авто-подбор голографического WebP-скана по расе, субрасе,
//  мировоззрению, богу Хаоса, легиону Астартес и надетой броне (с бронёй / без).
// ═══════════════════════════════════════════════════════════════════════════

import { SCAN_BASE, SCAN_PROFILES, SUBRACE_SIGNATURES } from "./catalog.mjs";

export { SCAN_BASE, SCAN_PROFILES, SUBRACE_SIGNATURES };

const RE_TERMINATOR = /терминат|terminator|indomitus|индомит|cataphract|катафракт|tartaros|тартарос|сатурнин|saturnine|dreadnought armou?r/i;
const RE_PRIMARIS   = /примарис|primaris|mk\s*[xх](?![а-яёa-z0-9_])|tacticus|тактикус|gravis|гравис|phobos|фобос/i;
const RE_NIGHTLORDS = /night\s*lord|повелител[а-яё]*\s+ноч|нострам|nostram|claw\s*lord|повелител[а-яё]*\s+когт|viii\b|8-?й\s+легион/i;
const RE_MECHANICUS = /техножрец|магос|механикус|скитари|еретех|некрокузн|tech-?priest|magos|mechanicus|skitarii|heretek|dark\s*mech/i;
const RE_SORORITAS  = /сестр|сороритас|канонисс|целестин|репенти|госпитальер|sororitas|sister|adepta/i;
const RE_PSYKER     = /псайкер|астропат|навигатор|колдун|библиар|провид|ведьм|чернокниж|psyker|navigator|astropath|sorcerer|librarian|witch|warlock/i;

const SUBRACE_SIGNATURES_LOWER = Object.fromEntries(
  Object.entries(SUBRACE_SIGNATURES).map(([k, v]) => [k.toLowerCase(), v])
);

function findSubraceSignature(sub) {
  const raw = String(sub || "").trim();
  if (!raw) return null;
  return SUBRACE_SIGNATURES[raw] || SUBRACE_SIGNATURES_LOWER[raw.toLowerCase()] || null;
}

function itemArray(actor) {
  const raw = actor?.items;
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  if (Array.isArray(raw.contents)) return raw.contents;
  if (typeof raw[Symbol.iterator] === "function") return [...raw];
  return [];
}

function hasEquippedArmor(actor, equippedArmors, previewMode) {
  if (previewMode || (!actor?.id && itemArray(actor).length === 0)) return true;
  if (equippedArmors.some(a => {
    const s = a.system || {};
    return (Number(s.head) || 0) > 0 || (Number(s.body) || 0) > 0
      || (Number(s.leftArm) || 0) > 0 || (Number(s.rightArm) || 0) > 0
      || (Number(s.leftLeg) || 0) > 0 || (Number(s.rightLeg) || 0) > 0;
  })) return true;
  // Учитываем только ручную броню (system.armor), исключая Чёрный Панцирь,
  // природную броню черт/имплантов и щиты, которые попадают в absorption.armorOnly.
  const manual = actor?.system?.armor || {};
  return (Number(manual.head) || 0) > 0 || (Number(manual.body) || 0) > 0
    || (Number(manual.leftArm) || 0) > 0 || (Number(manual.rightArm) || 0) > 0
    || (Number(manual.leftLeg) || 0) > 0 || (Number(manual.rightLeg) || 0) > 0;
}

function resolveAstartesKey(sys, equippedArmors, roleStr) {
  const gs = sys.geneSeed || sys.geneseed || {};
  const armorNames = equippedArmors.map(a => String(a.name || "")).join(" ");
  const legionStr = `${gs.legion || ""} ${gs.chapter || ""} ${gs.cultureLegion || ""} ${gs.cultureChapter || ""} ${roleStr}`;
  const align = String(sys.alignment || "loyalist").toLowerCase();
  const god = String(sys.patronGod || "undivided").toLowerCase();
  const sub = String(sys.subrace || "").toLowerCase();

  if (RE_TERMINATOR.test(armorNames) || /терминат|terminator/i.test(roleStr)) return "astartes-terminator";
  if (RE_NIGHTLORDS.test(legionStr) || gs.legion === "VIII" || gs.cultureLegion === "VIII") return "astartes-nightlords";
  if (align === "heretic" || align === "chaos") {
    if (god === "khorne")   return "astartes-khorne";
    if (god === "nurgle")   return "astartes-nurgle";
    if (god === "tzeentch") return "astartes-tzeentch";
    if (god === "slaanesh") return "astartes-slaanesh";
    return "astartes-chaos";
  }
  if (align === "renegade") return "astartes-renegade";
  if (sub === "primaris" || RE_PRIMARIS.test(armorNames)) return "astartes-primaris";
  if (sub === "pureseeded") return "astartes-pureseeded";
  return "astartes";
}

function resolveProfileKey(actor, equippedArmors) {
  const sys = actor?.system || {};
  const race = String(sys.race || "").trim().toLowerCase();
  const sub = String(sys.subrace || "").trim();
  const align = String(sys.alignment || "loyalist").toLowerCase();
  const elites = Array.isArray(sys.eliteArchetypes) ? sys.eliteArchetypes.join(" ") : "";
  const roleStr = `${sys.archetype || ""} ${sys.eliteArchetype || ""} ${elites} ${sub}`;

  if (race === "astartes")  return resolveAstartesKey(sys, equippedArmors, roleStr);
  if (race === "custodes")  return "custodes";
  if (race === "ogryn")     return "ogryn";
  if (race === "ratling")   return "ratling";
  if (race === "squat")     return "squat";
  if (race === "replicant") return "replicant";
  if (race === "yigori")    return "yigori";
  if (race === "harpy")     return "harpy";
  if (race === "naga")      return "naga";
  if (race === "splice")    return "splice";
  if (race === "sslyth")    return "sslyth";
  if (race === "necron")    return "necron";

  if (race === "beastman") {
    const subSig = findSubraceSignature(sub);
    if (subSig?.profile && SCAN_PROFILES[subSig.profile]) return subSig.profile;
    const god = String(sys.patronGod || "").toLowerCase();
    if (god === "khorne")   return "beastman-khorngor";
    if (god === "nurgle")   return "beastman-pestigor";
    if (god === "slaanesh") return "beastman-slaangor";
    if (god === "tzeentch") return "beastman-tzaangor";
    return "beastman";
  }

  if (race === "drukhari") {
    const subSig = findSubraceSignature(sub);
    if (subSig?.profile && SCAN_PROFILES[subSig.profile]) return subSig.profile;
    return "drukhari";
  }
  if (race === "azuriane") {
    const subSig = findSubraceSignature(sub);
    if (subSig?.profile && SCAN_PROFILES[subSig.profile]) return subSig.profile;
    return "azuriane";
  }
  if (race === "ynnari")    return "ynnari";
  if (race === "harlequin") return "harlequin";
  if (race === "exodite")   return "exodite";
  if (race === "halfeldar") {
    const subSig = findSubraceSignature(sub);
    if (subSig?.profile && SCAN_PROFILES[subSig.profile]) return subSig.profile;
    return "halfEldar";
  }

  const humanSub = findSubraceSignature(sub);
  if (humanSub?.profile && SCAN_PROFILES[humanSub.profile]) return humanSub.profile;

  if (sys.isTechpriest || RE_MECHANICUS.test(roleStr)) {
    return (align === "heretic" || align === "chaos") ? "mechanicus-chaos" : "mechanicus";
  }
  if (RE_SORORITAS.test(roleStr)) return "sororitas";
  if (sys.isPsyker || RE_PSYKER.test(roleStr)) return "psyker";

  return sys.bodyType === "female" ? "human-female" : "human";
}

/**
 * Подбирает голографический WebP-силуэт по расе, субрасе, мировоззрению,
 * богу/легиону и факту надетой брони (armored / bare).
 */
export function resolveHitScan(actor, opts = {}) {
  const sys = actor?.system || {};
  const items = itemArray(actor);
  const equippedArmors = items.filter(i => i.type === "armor" && i.system?.equipped);

  const key = resolveProfileKey(actor, equippedArmors);
  const profile = SCAN_PROFILES[key] || SCAN_PROFILES.human;
  const isArmored = hasEquippedArmor(actor, equippedArmors, Boolean(opts.previewMode));
  let resolvedBareSrc = profile.bareSrc || profile.src;
  if (String(sys.bodyType || "").toLowerCase() === "female" && resolvedBareSrc.endsWith("scan-human-bare.webp")) {
    resolvedBareSrc = `${SCAN_BASE}/scan-human-female-bare.webp`;
  }
  const src = isArmored ? profile.src : resolvedBareSrc;

  const isDaemonActor = actor?.type === "daemon" || actor?.type === "demonPrince";
  const GOD_TAG = { khorne: "KHORNE", nurgle: "NURGLE", tzeentch: "TZEENTCH", slaanesh: "SLAANESH", undivided: "UNDIVIDED" };
  const GOD_RU  = { khorne: "Кхорн", nurgle: "Нургл", tzeentch: "Тзинч", slaanesh: "Слаанеш", undivided: "Неделимый" };

  const subSig = findSubraceSignature(sys.subrace);
  const align = String(sys.alignment || "loyalist").toLowerCase();
  let code = profile.code;
  let label = profile.label;
  if (isDaemonActor) {
    const godKey = String(sys.allegiance || "undivided").toLowerCase();
    const prefixTag = actor.type === "demonPrince" ? "PRINCE" : "DAEMON";
    const prefixRu  = actor.type === "demonPrince" ? "Демон-Принц" : "Демон";
    code = `${prefixTag} // ${GOD_TAG[godKey] || "WARP"}`;
    label = `${prefixRu} · ${GOD_RU[godKey] || "Варп"}`;
  } else {
    if (subSig && !code.includes(subSig.tag)) {
      code = `${code.split("//")[0].trim()} // ${subSig.tag}`;
    } else if (key === "human" || key === "human-female") {
      if (align === "heretic" || align === "chaos") code = "CHAOS // CULTIST";
      else if (align === "renegade") code = "RENEGADE // OUTLAW";
    } else if (key === "psyker" && (align === "heretic" || align === "chaos")) {
      code = "CHAOS // SORCERER";
    }
    if (!isArmored && resolvedBareSrc !== profile.src) {
      code = `${code.split("//")[0].trim()} // BARE`;
    }
    if (subSig && !profile.label.toLowerCase().includes(subSig.label.toLowerCase())) {
      label = `${profile.label} · ${subSig.label}`;
    }
  }

  return {
    key,
    src,
    bareSrc: resolvedBareSrc,
    armoredSrc: profile.src,
    isArmored,
    code,
    label
  };
}
