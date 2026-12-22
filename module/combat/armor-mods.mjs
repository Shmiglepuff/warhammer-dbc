// module/combat/armor-mods.mjs
// ─────────────────────────────────────────────────────────────────────────────
//  Модификации брони (включая Системы Силовой брони).
//  armorMod.system.installedOn = id брони. Системы (category="powerSystem")
//  работают только с силовой бронёй — «Силовая» (power), «Аспектная» (aspect)
//  или «Друкхарская» (drukhari) — все считаются силовыми для модификаций/систем.
// ─────────────────────────────────────────────────────────────────────────────

import { isHelmetModSuppressed } from "../constants/power-armour-history.mjs";
import { SKILLS_DEF, GROUP_SKILLS_DEF, specialtyMatches } from "../constants/skills.mjs";
import { resolveActorFrameState } from "../constants/implant-mechanics.mjs";
import { fieldModeEffects } from "../constants/drukhari-armor-fields.mjs";
import { missingAspectArmors } from "../constants/aspect-path.mjs";
import { hasChaosRule } from "../elite/chaos-rules.mjs";
import { _hasChaosPatron } from "../data/derived/character/predicates.mjs";

// Типы брони, считающиеся «силовыми» для систем силовой брони.
export const POWER_SYSTEM_ARMOR_TYPES = new Set(["power", "terminator", "exosuit", "aspect", "drukhari"]);

// Особые шлемы/маски, которые по правилам книги принимают системы силовой брони (напр. Ложное Лицо / Маска Секретов).
const RE_POWER_SYSTEM_COMPATIBLE_ARMOR = /Ложное\s+Лицо|Agaith|Маска\s+Секретов|Mask\s+of\s+Secrets/i;

/** Может ли данная броня принимать системы силовой брони (category="powerSystem"). */
export function armorAcceptsPowerSystems(armor) {
  if (!armor) return false;
  if (POWER_SYSTEM_ARMOR_TYPES.has(armor.system?.armorType)) return true;
  return RE_POWER_SYSTEM_COMPATIBLE_ARMOR.test(String(armor.name || ""));
}

import { actorItemsArray as _actorItemsArray, isItemWorn } from "../helpers/utils.mjs";
import { isBeastMask } from "../elite/beast-rules.mjs";

/** Активен ли предмет снаряжения/инструмента (worn !== false, equipped !== false, активен если включаемый). */
export function isActiveGearOrTool(item) {
  if (!item || (item.type !== "gear" && item.type !== "tool")) return false;
  const s = item.system || {};
  if (!isItemWorn(item) || s.equipped === false) return false;
  if (s.activatable && !s.active) return false;
  if (s.quantity !== undefined && s.quantity !== null && s.quantity !== "" && Number(s.quantity) <= 0) return false;
  return true;
}

/** Все модификации, установленные на данную броню (поддерживает пред-индексированный Map armorModsByHost). */
export function getInstalledArmorMods(actor, armor, armorModsByHost = null) {
  if (!actor || !armor) return [];
  const armorId = armor.id ?? armor._id;
  if (!armorId) return [];
  const candidates = armorModsByHost ? (armorModsByHost.get(armorId) || []) : _actorItemsArray(actor);
  if (!candidates.length) return [];
  const out = [];
  for (const i of candidates) {
    if (!i || i.type !== "armorMod" || i.system?.installedOn !== armorId) continue;
    if (i.system.category === "powerSystem" && !armorAcceptsPowerSystems(armor)) continue;
    if (i.system.activatable && !i.system.active) continue;
    if (isHelmetModSuppressed(armor, i)) continue;
    out.push(i);
  }
  return out;
}

/** Свёрнутые эффекты всех модификаций данной брони. */
export function getArmorModEffects(actor, armor, armorModsByHost = null) {
  const fx = {
    apAll: 0, apHead: 0, apBody: 0, apArms: 0, apLegs: 0,
    vs: { energy: 0, impact: 0, rending: 0, blast: 0 },
    vsSub: { El: 0, Ls: 0, Fl: 0, Cr: 0, Fr: 0, warp: 0, warpTorso: 0 },
    vsSubWarpTorsoOnly: false,
    apVsWarpWeapon: false,
    visorAP: 0,
    maxAgilityMod: 0,
    maxAgilityCap: 0,
    apMult: 1,
    superAP: 0,
    weightPct: 0,
    carrySBonus: 0,
    flyer: 0,
    critLegMod: 0,
    haywireReduce: 0,
    jointAimMod: 0,
    headAimMod: 0,
    ablativeRemaining: 0,
    ablativeModIds: [],
    spikedArmor: false,
    sealRetainOnPierce: false,
    extraRuneSlot: 0,
    sleepInArmor: false,
    grantsPhase: false,
    chaosMods: { torment: false, rust: false, fury: false, feathers: false },
    immuneMelta: false,
    immuneDeflagrate: false,
    immuneBlinding: false,
    noRun: false,
    noMove: false,
    noDodge: false,
    stripUnnaturalAg: false,
    removeConductive: false,
    addProps: [],
    propRatings: {},
    forceFields: [],
    skillBonuses: [],
    charBonuses: [],
    charValueBonuses: [],
    speedMod: 0,
    specials: [],
    names: []
  };
  let warpAnyTorso = false;
  let warpAnyNonTorso = false;

  for (const mod of getInstalledArmorMods(actor, armor, armorModsByHost)) {
    const e = mod.system?.effects || {};
    const modName = String(mod.name || "");
    const chaosKind = String(e.chaosMod || (
      /Робы\s+Мучения/i.test(modName) ? "torment"
      : /Латы\s+Ржавчины/i.test(modName) ? "rust"
      : /Сбруя\s+Ярости/i.test(modName) ? "fury"
      : /Плащ\s+Мерцающих\s+Перьев/i.test(modName) ? "feathers"
      : ""
    ));
    const chaosPatron = String(e.patron || ({ torment: "slaanesh", rust: "nurgle", fury: "khorne", feathers: "tzeentch" })[chaosKind] || "");
    const chaosAllowed = !chaosPatron || _hasChaosPatron(actor, chaosPatron);
    if (chaosKind && chaosAllowed) {
      fx.chaosMods[chaosKind] = true;
    }

    const isAblative = Boolean(e.ablativeAp || /^Аблативная(?![а-яё])|^Ablative\b/i.test(modName));
    if (isAblative) {
      const degraded = Math.max(0, Number(
        typeof mod.getFlag === "function"
          ? mod.getFlag("warhammer-dbc", "ablativeDegraded")
          : mod.flags?.["warhammer-dbc"]?.ablativeDegraded
      ) || 0);
      const baseAbl = Number(e.apAll) > 0 ? Number(e.apAll) : 5;
      const remAbl = Math.max(0, baseAbl - degraded);
      fx.apAll += remAbl;
      fx.ablativeRemaining += remAbl;
      if (remAbl > 0 && (mod.id || mod._id)) fx.ablativeModIds.push(mod.id ?? mod._id);
    } else {
      fx.apAll += Number(e.apAll) || 0;
    }
    fx.apHead += Number(e.apHead) || 0;
    fx.apBody += Number(e.apBody) || 0;
    fx.apArms += Number(e.apArms) || 0;
    fx.apLegs += Number(e.apLegs) || 0;

    fx.vs.energy  += Number(e.apVsEnergy)  || 0;
    fx.vs.impact  += Number(e.apVsImpact)  || 0;
    fx.vs.rending += Number(e.apVsRending) || 0;
    fx.vs.blast   += Number(e.apVsBlast)   || 0;

    fx.vsSub.El += Number(e.apVsEl) || 0;
    fx.vsSub.Ls += Number(e.apVsLs) || 0;
    fx.vsSub.Fl += Number(e.apVsFl) || 0;
    fx.vsSub.Cr += Number(e.apVsCr) || 0;
    fx.vsSub.Fr += Number(e.apVsFr) || 0;
    const apVsWarp = Number(e.apVsWarp) || 0;
    if (apVsWarp !== 0) {
      if (mod.system?.modGroup === "torso") {
        fx.vsSub.warpTorso += apVsWarp;
        warpAnyTorso = true;
      } else {
        fx.vsSub.warp += apVsWarp;
        warpAnyNonTorso = true;
      }
    }

    if (e.apVsWarpWeapon && chaosAllowed) fx.apVsWarpWeapon = true;
    fx.visorAP = Math.max(fx.visorAP, Number(e.visorAP) || 0);
    fx.maxAgilityMod += Number(e.maxAgilityMod) || 0;
    fx.jointAimMod += Number(e.jointAimMod) || 0;
    fx.headAimMod  += Number(e.headAimMod)  || 0;
    fx.extraRuneSlot += Number(e.extraRuneSlot) || 0;
    if (e.spikedArmor) fx.spikedArmor = true;
    if (e.sealRetainOnPierce) fx.sealRetainOnPierce = true;
    if (e.sleepInArmor) fx.sleepInArmor = true;
    if (e.grantsPhase) fx.grantsPhase = true;
    const cap = Number(e.maxAgilityCap) || 0;
    if (cap > 0) {
      fx.maxAgilityCap = fx.maxAgilityCap > 0 ? Math.min(fx.maxAgilityCap, cap) : cap;
    }
    const mult = Number(e.apMult);
    if (Number.isFinite(mult) && mult > 0 && mult !== 1) {
      fx.apMult *= mult;
    }
    fx.superAP = Math.max(fx.superAP, Number(e.superAP) || 0);
    fx.weightPct += Number(e.weightPct) || 0;
    fx.carrySBonus += Number(e.carrySBonus) || 0;
    fx.flyer = Math.max(fx.flyer, Number(e.flyer) || 0);
    fx.critLegMod += Number(e.critLegMod) || 0;
    fx.haywireReduce += Number(e.haywireReduce) || 0;

    if (e.immuneMelta)      fx.immuneMelta = true;
    if (e.immuneDeflagrate) fx.immuneDeflagrate = true;
    if (e.immuneBlinding)   fx.immuneBlinding = true;
    if (e.noRun)            fx.noRun = true;
    if (e.noMove)           fx.noMove = true;
    if (e.noDodge)          fx.noDodge = true;
    if (e.stripUnnaturalAg) fx.stripUnnaturalAg = true;
    if (e.removeConductive) fx.removeConductive = true;

    for (const p of (Array.isArray(e.addProps) ? e.addProps : [])) {
      const key = typeof p === "string" ? p.trim() : String(p?.key || "").trim();
      if (!key) continue;
      if (!fx.addProps.includes(key)) fx.addProps.push(key);
      if (p && typeof p === "object" && p.rating !== undefined && p.rating !== null && p.rating !== "") {
        const cur = fx.propRatings[key];
        const nv = Number(p.rating), cv = Number(cur);
        fx.propRatings[key] = (cur !== undefined && Number.isFinite(nv) && Number.isFinite(cv))
          ? Math.max(cv, nv)
          : p.rating;
      }
    }
    if (e.propRatings && typeof e.propRatings === "object") {
      for (const [k, v] of Object.entries(e.propRatings)) {
        if (!k || v === undefined || v === null || v === "") continue;
        const cur = fx.propRatings[k];
        const nv = Number(v), cv = Number(cur);
        fx.propRatings[k] = (cur !== undefined && Number.isFinite(nv) && Number.isFinite(cv))
          ? Math.max(cv, nv)
          : v;
      }
    }

    const ff = e.forceField;
    const ffOverloaded = Boolean(
      (typeof mod.getFlag === "function" ? mod.getFlag("warhammer-dbc", "shieldOverloaded") : mod.flags?.["warhammer-dbc"]?.shieldOverloaded)
    );
    if (ff && typeof ff === "object" && (Number(ff.rating) || 0) > 0 && !ffOverloaded && chaosAllowed) {
      fx.forceFields.push({
        name: mod.name || "Силовое поле модификации",
        rating: Number(ff.rating) || 0,
        rearRating: Number(ff.rearRating) || 0,
        kind: String(ff.kind || "technological"),
        zones: String(ff.zones || ""),
        overload: Number(ff.overload) || 0,
        sourceId: mod.id ?? mod._id ?? ""
      });
    }

    for (const sb of (Array.isArray(e.skillBonuses) ? e.skillBonuses : [])) {
      if (!sb || typeof sb !== "object") continue;
      const val = Number(sb.value ?? sb.mod) || 0;
      const note = String(sb.note || "").trim();
      if (val === 0 && !note) continue;
      fx.skillBonuses.push({
        skill: sb.skill ?? sb.skillKey ?? "",
        spec: String(sb.spec || sb.specialty || "").trim(),
        char: sb.char ?? sb.charKey ?? "",
        value: val,
        cond: String(sb.cond || sb.when || sb.condition || "").trim(),
        note,
        source: mod.name || ""
      });
    }

    for (const cb of (Array.isArray(e.charBonuses) ? e.charBonuses : [])) fx.charBonuses.push(cb);
    for (const cvb of (Array.isArray(e.charValueBonuses) ? e.charValueBonuses : [])) {
      if (cvb && typeof cvb === "object" && cvb.stat && Number(cvb.value)) {
        fx.charValueBonuses.push({ stat: String(cvb.stat), value: Number(cvb.value) });
      }
    }
    fx.speedMod += Number(e.speedMod) || 0;
    const spText = String(e.special || "").trim();
    if (spText) fx.specials.push({ source: mod.name || "", text: spText });
    fx.names.push(mod.name);
  }

  fx.vsSubWarpTorsoOnly = warpAnyTorso && !warpAnyNonTorso;
  return fx;
}

/** AP-надбавка модификаций по локации (ключ поля брони). */
export function armorModApForLocation(fx, key) {
  switch (key) {
    case "head":               return fx.apAll + fx.apHead;
    case "body":               return fx.apAll + fx.apBody;
    case "leftArm": case "rightArm": return fx.apAll + fx.apArms;
    case "leftLeg": case "rightLeg": return fx.apAll + fx.apLegs;
    default:                   return fx.apAll;
  }
}

// ─── Нормализация и сбор бонусов к навыкам/характеристикам от предметов ───────

const CHAR_ALIAS_MAP = Object.freeze({
  ws: "ws", weaponskill: "ws", бб: "ws",
  bs: "bs", ballisticskill: "bs", дб: "bs",
  s: "s", str: "s", strength: "s", сила: "s",
  t: "t", tou: "t", toughness: "t", стойкость: "t",
  ag: "ag", a: "ag", agi: "ag", agility: "ag", ловкость: "ag",
  int: "int", i: "int", intelligence: "int", интеллект: "int",
  per: "per", p: "per", perception: "per", восприятие: "per",
  wp: "wp", w: "wp", willpower: "wp", воля: "wp",
  fel: "fel", f: "fel", fellowship: "fel", общительность: "fel",
  inf: "inf", influence: "inf", влияние: "inf"
});

const SKILL_ALIAS_MAP = (() => {
  const m = new Map();
  const add = (alias, key) => {
    const norm = String(alias || "").toLowerCase().replace(/[\s_-]+/g, "");
    if (norm) m.set(norm, key);
  };
  for (const [key, def] of [...Object.entries(SKILLS_DEF), ...Object.entries(GROUP_SKILLS_DEF)]) {
    add(key, key);
    if (def?.label) add(def.label, key);
  }
  const EN_ALIASES = {
    acrobatics: ["acrobatics"],
    athletics: ["athletics"],
    awareness: ["awareness"],
    charm: ["charm"],
    command: ["command"],
    commerce: ["commerce"],
    deceive: ["deceive"],
    dodge: ["dodge"],
    inquiry: ["inquiry"],
    interrogate: ["interrogate", "interrogation"],
    intimidate: ["intimidate", "intimidation"],
    logic: ["logic"],
    medicae: ["medicae"],
    parry: ["parry"],
    psyniscience: ["psyniscience", "psy", "псичутье", "псичутьё"],
    scrutiny: ["scrutiny"],
    security: ["security"],
    sleightOfHand: ["sleightofhand", "sleight-of-hand", "sleight of hand"],
    stealth: ["stealth"],
    survival: ["survival"],
    techUse: ["techuse", "tech-use", "tech use"],
    commonLore: ["commonlore", "common lore", "comlore"],
    forbiddenLore: ["forbiddenlore", "forbidden lore", "forlore"],
    scholasticLore: ["scholasticlore", "scholastic lore", "schollore"],
    linguistics: ["linguistics"],
    navigation: ["navigation", "navigate"],
    operate: ["operate"],
    trade: ["trade"]
  };
  for (const [key, list] of Object.entries(EN_ALIASES)) {
    for (const a of list) add(a, key);
  }
  return m;
})();

function _normCompact(raw) {
  return String(raw || "").trim().toLowerCase().replace(/[\s_-]+/g, "");
}

function _normalizeSkillKey(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  const head = s.split(/[:(]/)[0].trim();
  const compact = _normCompact(head);
  return SKILL_ALIAS_MAP.get(compact) || "";
}

function _normalizeCharKey(raw) {
  const compact = _normCompact(raw);
  return CHAR_ALIAS_MAP[compact] || "";
}

function _extractInlineSpec(raw) {
  const s = String(raw || "").trim();
  const pm = s.match(/\(([^)]+)\)/);
  if (pm) return pm[1].trim();
  const ci = s.indexOf(":");
  if (ci >= 0) return s.slice(ci + 1).trim();
  return "";
}

function _entryMatchesTarget(entry, targetSkill, targetSpec, targetChar) {
  const rawSkills = entry.skill !== undefined && entry.skill !== "" && entry.skill !== null
    ? (Array.isArray(entry.skill) ? entry.skill : [entry.skill])
    : [];
  const rawChars = entry.char !== undefined && entry.char !== "" && entry.char !== null
    ? (Array.isArray(entry.char) ? entry.char : [entry.char])
    : [];
  const entrySpec = String(entry.spec || "").trim();

  for (const rawSk of rawSkills) {
    const s = String(rawSk || "").trim();
    if (!s) continue;
    if (s === "*" || s.toLowerCase() === "all") {
      if (targetSkill || targetChar) return true;
      continue;
    }
    const skKey = _normalizeSkillKey(s);
    if (skKey) {
      if (targetSkill && targetSkill === skKey) {
        const wantSpec = entrySpec || _extractInlineSpec(s);
        if (!wantSpec) return true;
        if (targetSpec && specialtyMatches(targetSpec, wantSpec)) return true;
      }
      continue;
    }
    const chKey = _normalizeCharKey(s);
    if (chKey && !targetSkill && targetChar && targetChar === chKey) {
      return true;
    }
  }

  for (const rawCh of rawChars) {
    const chKey = _normalizeCharKey(rawCh);
    if (chKey && !targetSkill && targetChar && targetChar === chKey) {
      return true;
    }
  }

  return false;
}

/**
 * Собрать активные бонусы к проверке навыка или характеристики из:
 *  • установленных на надетую броню и активных `armorMod` (`effects.skillBonuses`);
 *  • активных `gear` и `tool`, а также установленных `implant` / `cybernetic` (`system.bonuses`).
 *
 * Возвращает `{ flatBonus, flatNotes, flatMods, condMods }`:
 *  • записи с пустым `cond` применяются автоматически (`flatBonus`, `flatNotes`, `flatMods`);
 *  • записи с непустым `cond` попадают в `condMods` (ситуативные чекбоксы в окне теста).
 */
function _isInstalledImplant(it) {
  if (!it || (it.type !== "implant" && it.type !== "cybernetic")) return false;
  const flag = typeof it.getFlag === "function"
    ? it.getFlag("warhammer-dbc", "installed")
    : it.flags?.["warhammer-dbc"]?.installed;
  return Boolean(flag);
}

export function collectItemSkillBonuses(actor, { skill = "", skillKey = "", spec = "", charKey = "" } = {}) {
  const out = { flatBonus: 0, flatNotes: [], flatMods: [], condMods: [] };
  if (!actor) return out;

  const targetSkill = _normalizeSkillKey(skill || skillKey);
  const targetChar  = _normalizeCharKey(charKey);
  const targetSpec  = String(spec || "").trim() || _extractInlineSpec(skill || skillKey);
  if (!targetSkill && !targetChar) return out;

  const items = _actorItemsArray(actor);
  const rawEntries = [];
  const armorModsByHost = new Map();
  for (const it of items) {
    if (it?.type === "armorMod" && it.system?.installedOn) {
      const hid = it.system.installedOn;
      let arr = armorModsByHost.get(hid);
      if (!arr) { arr = []; armorModsByHost.set(hid, arr); }
      arr.push(it);
    }
  }

  // 1) Активные модификации надетой брони (O(1) поиск по пред-индексу) + свойства и именные бонусы надетой брони
  let hasStealthedArmor = false;
  let hasHeavyArmor = false;
  let hasNoStealthPenaltyArmor = false;
  let hasMk23StealthPenalty = false;
  let stealthedSource = "";
  let heavySource = "";
  for (const it of items) {
    if (it?.type !== "armor" || !it.system?.equipped) continue;
    const fx = getArmorModEffects(actor, it, armorModsByHost);
    for (const sb of fx.skillBonuses) rawEntries.push(sb);

    const nm = String(it.name || "");
    const fld = fieldModeEffects(it);
    const props = new Set([
      ...(Array.isArray(it.system?.properties) ? it.system.properties : []),
      ...(fx.addProps || []),
      ...(fld.addProps || [])
    ]);
    if (props.has("stealthed")) {
      hasStealthedArmor = true;
      if (!stealthedSource) stealthedSource = nm || "Скрытная броня";
    }
    if (props.has("heavy")) {
      hasHeavyArmor = true;
      if (!heavySource) heavySource = nm || "Тяжёлая броня";
    }
    if (fld.noStealthPenalty || /Мк\s*VI\s+Корвус|Ремесленная\s+Броня|Броня\s+Эгида|Corvus|Artificer\s+Armou?r/i.test(nm)) {
      hasNoStealthPenaltyArmor = true;
    }
    if (/Мк\s*(?:II\s+Крестовый|III\s+Железный)|Mk\s*(?:II|III)\b/i.test(nm)) {
      hasMk23StealthPenalty = true;
    }

    // Именные бонусы доспехов
    if (/Синскин|Synskin/i.test(nm)) {
      rawEntries.push(
        { skill: "stealth", spec: "", char: "", value: 10, cond: "", note: "", source: nm },
        { skill: "acrobatics", spec: "", char: "", value: 10, cond: "", note: "", source: nm }
      );
    }
    if (/Терминатор\s+Эгида|Aegis\s+Terminator/i.test(nm)) {
      rawEntries.push({ skill: "", spec: "", char: "wp", value: 30, cond: "встречные тесты против психосил и демонической одержимости", note: "", source: nm });
    } else if (/Броня\s+Эгида|Aegis\s+Armou?r/i.test(nm)) {
      rawEntries.push({ skill: "", spec: "", char: "wp", value: 20, cond: "встречные тесты против психосил и демонической одержимости", note: "", source: nm });
    }
    if (/Броня\s+Провидца|Farseer\s+Armou?r/i.test(nm)) {
      rawEntries.push(
        { skill: "", spec: "", char: "wp", value: 20, cond: "сопротивление вражеским психосилам и одержимости (×2 против Слаанеш)", note: "", source: nm },
        { skill: "", spec: "", char: "wp", value: 10, cond: "психосилы Прорицания и ритуалы", note: "", source: nm }
      );
    }
    if (/Роба\s+Чемпиона|Champion.?s\s+Robe/i.test(nm)) {
      rawEntries.push({ skill: "command", spec: "", char: "", value: 20, cond: "", note: "", source: nm });
    }
    if (/Броня\s+Сияющего\s+Копья|Shining\s+Spear/i.test(nm)) {
      rawEntries.push({ skill: "operate", spec: "", char: "", value: 20, cond: "управление гравициклами", note: "", source: nm });
    }
    if (/Пластина\s+Стража\s+Душ|Soul\s*Warden/i.test(nm)) {
      rawEntries.push(
        { skill: "", spec: "", char: ["ws", "bs"], value: 10, cond: "", note: "", source: nm },
        { skill: "", spec: "", char: ["s", "ag"], value: 10, cond: "атакующие тесты", note: "", source: nm }
      );
    }
    if (/Мк\s*V\s+Ереси|Mk\s*V\s+Heresy/i.test(nm)) {
      rawEntries.push({ skill: ["techUse", "trade"], spec: "", char: "", value: 30, cond: "ремонт и обслуживание брони", note: "", source: nm });
    }
    if (/Мк\s*VI\s+Корвус|Ремесленная\s+Броня|Броня\s+Эгида|Corvus/i.test(nm)) {
      rawEntries.push({ skill: "operate", spec: "Аэронавтика", char: "", value: 10, cond: "Operate (Aeronautica)", note: "", source: nm });
    }
    if (/Мк\s*[XХ]\s+Примарис|Mk\s*X\s+Primaris/i.test(nm) && it.system?.fieldMode === "tacticus") {
      rawEntries.push({ skill: ["techUse", "trade"], spec: "", char: "", value: 20, cond: "ремонт и обслуживание брони (Тактикус)", note: "", source: nm });
    }
  }
  if (hasStealthedArmor) {
    rawEntries.push({ skill: "stealth", spec: "", char: "", value: 10, cond: "", note: "Свойство Stealthed (+10 Stealth, скрыт от тепловизора)", source: `${stealthedSource} (Stealthed)` });
  }
  if (hasMk23StealthPenalty) {
    rawEntries.push({ skill: "stealth", spec: "", char: "", value: -20, cond: "", note: "Шумные сервоприводы ранней модели силовой брони", source: "Силовая броня Mk II/III" });
  } else if (hasHeavyArmor && !hasNoStealthPenaltyArmor) {
    rawEntries.push({ skill: "stealth", spec: "", char: "", value: -10, cond: "", note: "Свойство Heavy (−10 Stealth)", source: `${heavySource} (Heavy)` });
  }
  // Лернеец отменяет только штрафы брони к Скрытности. Пение оружия
  // и отсутствие Пути Аспекта по-прежнему проверяются отдельно.
  if (targetSkill === "stealth" && hasChaosRule(actor, "lernaean")) {
    for (let i = rawEntries.length - 1; i >= 0; --i) {
      if (rawEntries[i].value < 0) rawEntries.splice(i, 1);
    }
  }
  const missingAspects = missingAspectArmors(actor);
  if (missingAspects.length) {
    const lbl = missingAspects.map(a => `${a.name} (${a.reqPath})`).join(", ");
    rawEntries.push({ skill: "*", spec: "", char: "", value: -20, cond: "", note: `Нет Пути Аспекта: ${lbl}`, source: `Броня Аспекта (${missingAspects[0].reqPath})` });
  }

  // 2) Активное снаряжение, инструменты, установленные импланты и модификации экипированного оружия (напр. Досягаемость Певца)
  const equippedWeaponIds = new Set(
    items.filter(i => i?.type === "weapon" && i.system?.equipped !== false).map(i => i.id ?? i._id).filter(Boolean)
  );
  let maskApplied = false;
  for (const it of items) {
    if (it?.type === "weaponMod" && it.system?.installedOn && equippedWeaponIds.has(it.system.installedOn)) {
      const stPen = Number(it.system?.effects?.stealthPenalty) || (/Досягаемость\s+Певца/i.test(String(it.name || "")) ? -20 : 0);
      if (stPen !== 0) {
        rawEntries.push({ skill: "stealth", spec: "", char: "", value: stPen, cond: "", note: "Психическое пение оружия", source: it.name || "" });
      }
      continue;
    }
    if (!isActiveGearOrTool(it) && !_isInstalledImplant(it)) continue;
    if (isBeastMask(it) && targetSkill === "survival") {
      if (maskApplied || !globalThis.game?.combat?.started) continue;
      maskApplied = true;
    }
    const list = Array.isArray(it.system?.bonuses) ? it.system.bonuses : [];
    for (const b of list) {
      if (!b || typeof b !== "object") continue;
      const val = Number(b.value ?? b.mod) || 0;
      const note = String(b.note || "").trim();
      if (val === 0 && !note) continue;
      rawEntries.push({
        skill: b.skill ?? b.skillKey ?? "",
        spec: String(b.spec || b.specialty || "").trim(),
        char: b.char ?? b.charKey ?? "",
        value: val,
        cond: String(b.cond || b.when || b.condition || "").trim(),
        note,
        source: it.name || ""
      });
    }
  }

  // 3) Ситуативные модификаторы установленных Фреймов Механикум (безусловные +30 Awareness / −10 Уклонение уже в skills-and-xp.mjs)
  const fs = resolveActorFrameState(items);
  if (fs.baseFrame === "explorator" && fs.exploratorActive) {
    rawEntries.push(
      { skill: ["athletics", "acrobatics"], spec: "", char: "", value: 20, cond: "передвижение (протискивание, карабканье, прыжки)", note: "", source: "Эксплоратор (фрейм)" },
      { skill: "", spec: "", char: "t", value: 20, cond: "против экстремальных температур", note: "", source: "Эксплоратор (фрейм)" }
    );
  }
  if (fs.baseFrame === "artisan") {
    rawEntries.push({ skill: "trade", spec: "", char: "", value: 10, cond: "подключение к инструментам Крафта через порты", note: "", source: "Ремесленник (фрейм)" });
  }
  if (fs.baseFrame === "lexmechanic") {
    rawEntries.push({ skill: ["commonLore", "scholasticLore", "forbiddenLore"], spec: "", char: "", value: 10, cond: "вспоминание информации / Исследования", note: "", source: "Лексмеханик (фрейм)" });
  }
  if (fs.baseFrame === "factor") {
    rawEntries.push({ skill: ["charm", "commerce", "deceive", "inquiry", "intimidate"], spec: "", char: "", value: 10, cond: "соц. взаимодействие с не-Механикум", note: "", source: "Фактор (фрейм)" });
  }
  if (fs.baseFrame === "dominus") {
    rawEntries.push({ skill: ["commonLore", "scholasticLore", "forbiddenLore"], spec: "", char: "", value: 30, cond: "опознание оружия, техники, тактики и бойцов", note: "", source: "Доминус (фрейм)" });
  }
  if (fs.baseFrame === "xenarite" && !fs.penaltiesNegated) {
    rawEntries.push(
      { skill: ["charm", "commerce", "deceive", "inquiry", "intimidate"], spec: "", char: "", value: -20, cond: "соц. взаимодействие вне Механикум/Скитарии", note: "", source: "Ксенарит (фрейм)" },
      { skill: "command", spec: "", char: "", value: -40, cond: "командование вне Механикум/Скитарии", note: "", source: "Ксенарит (фрейм)" }
    );
  }
  if (fs.hasMaximus) {
    rawEntries.push({ skill: ["charm", "commerce", "deceive", "inquiry", "intimidate", "command"], spec: "", char: "", value: 20, cond: "соц. взаимодействие через Ноосферу", note: "", source: "Максимус (фрейм)" });
  }

  for (const entry of rawEntries) {
    if (!_entryMatchesTarget(entry, targetSkill, targetSpec, targetChar)) continue;
    const val = Number(entry.value) || 0;
    const cond = String(entry.cond || "").trim();
    const source = String(entry.source || "Предмет").trim();
    const note = String(entry.note || "").trim();
    if (!cond) {
      out.flatBonus += val;
      if (val !== 0) {
        out.flatNotes.push(`${source}: ${val > 0 ? "+" : ""}${val}`);
      } else if (note) {
        out.flatNotes.push(`${source}: ${note}`);
      }
      out.flatMods.push({
        source,
        label: source,
        value: val,
        mod: val,
        note,
        cond: "",
        auto: true
      });
    } else {
      out.condMods.push({
        source,
        label: `${source}: ${cond}`,
        value: val,
        mod: val,
        note,
        cond,
        auto: false
      });
    }
  }

  return out;
}
