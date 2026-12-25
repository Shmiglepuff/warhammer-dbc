// module/apps/body-paperdoll.mjs
// Интерактивная схема тела (Body Paperdoll · Warhammer DBC · Reliquary AppV2).
// Чистая Node-тестируемая модель 6 зон + 40k Cogitator Bio-Scan SVG и 1-клик действия.

import { NS, esc } from "../helpers/html.mjs";
import { ensureStyle } from "../helpers/lazy-css.mjs";
import { actorItemsArray, applyChatMode, chatMode } from "../helpers/utils.mjs";
import { resolveActor } from "../helpers/actor-resolve.mjs";
import { DAMAGE_TYPES } from "../constants/items.mjs";
import { classifyImplant } from "../constants/body-map.mjs";
import { isPowerArmourItem, isHelmetCapableArmor, isHelmetOffEffective } from "../constants/power-armour-history.mjs";
import { getCorrosiveDegradation, getCripplingState, clearCripplingStatus, resolveArmorLocationKey } from "../combat/weapon-fx-wave4.mjs";
import { calculateDamageAbsorption } from "../combat/damage/absorption.mjs";
import { applyDamageToActor, applyDamageToToken, showApplyDamageDialog } from "../combat/damage.mjs";
import { totalAblativeWounds } from "../automation/combat/ablative/layers.mjs";
import { decorateCogFrame } from "../sheets/v2/cog-chrome.mjs";

const _api = globalThis.foundry?.applications?.api || {};
const BaseApp = (_api.ApplicationV2 && _api.HandlebarsApplicationMixin)
  ? _api.HandlebarsApplicationMixin(_api.ApplicationV2) : class {};
const getDialogV2 = () => globalThis.foundry?.applications?.api?.DialogV2;

/** 6 канонических зон тела Warhammer DBC (совпадают с таблицей попаданий d100). */
export const BODY_ZONES = Object.freeze([
  Object.freeze({ key: "head",     rollRange: "01–10", label: "Голова",        shortLabel: "Голова",  hitLocation: "Голова",  side: "center" }),
  Object.freeze({ key: "body",     rollRange: "31–70", label: "Корпус / Торс", shortLabel: "Торс",    hitLocation: "Торс",    side: "center" }),
  Object.freeze({ key: "rightArm", rollRange: "11–20", label: "Правая рука",   shortLabel: "П. рука", hitLocation: "П. Рука", side: "left"   }),
  Object.freeze({ key: "leftArm",  rollRange: "21–30", label: "Левая рука",    shortLabel: "Л. рука", hitLocation: "Л. Рука", side: "right"  }),
  Object.freeze({ key: "rightLeg", rollRange: "71–85", label: "Правая нога",   shortLabel: "П. нога", hitLocation: "П. Нога", side: "left"   }),
  Object.freeze({ key: "leftLeg",  rollRange: "86–00", label: "Левая нога",    shortLabel: "Л. нога", hitLocation: "Л. Нога", side: "right"  })
]);

export const BODY_ZONE_KEYS = Object.freeze(BODY_ZONES.map(z => z.key));
const ZONE_SET = new Set(BODY_ZONE_KEYS);

const TONE_LABELS = Object.freeze({
  heavy: "Тяжёлая броня", medium: "Средняя броня", light: "Лёгкая броня", bare: "Без брони", danger: "Уязвимость / Травма"
});
const IMPLANT_CAT_RU = Object.freeze({
  mechanicus: "Механикус", mechEnergy: "Механикус", mechFocus: "Механикус", mechOther: "Механикус",
  mechadendrite: "Механодендрит", bionic: "Бионика", cybernetic: "Кибернетика", psybernetic: "Псибернетика",
  archeotech: "Археотех", skitarii: "Скитарии", bioimplant: "Биоимплант", necrodermal: "Гробничная"
});
const QUAL_RU = Object.freeze({ poor: "Низк.", common: "Обычн.", good: "Хор.", best: "Высш.", artisan: "Ремесл." });

// Безопасные регексы без кириллических \b и \w.
const LEFT_SIDE_RE = /(?<![а-яё])лев(?:ая|ой|ую|ый|ого|ое|ом)|(?<![а-яёa-z])л\.|(?<![a-z])left(?![a-z])/i;
const RIGHT_SIDE_RE = /(?<![а-яё])прав(?:ая|ой|ую|ый|ого|ое|ом)|(?<![а-яёa-z])п\.|(?<![a-z])right(?![a-z])/i;
const BOTH_SIDES_RE = /(?<![а-яё])обе(?![а-яё])|обоих|парн|(?<![а-яё])руки(?![а-яё])|(?<![а-яё])ноги(?![а-яё])|(?<![a-z])both(?![a-z])|(?<![a-z])arms(?![a-z])|(?<![a-z])legs(?![a-z])/i;
const HEAD_KW_RE = /голов|(?<![а-яё])глаз|окуляр|череп|мозг|мозж|визор|(?<![а-яё])лиц(?:о|а|е|ев)|(?<![а-яё])уш(?:и|ей|ам|ах|н)|(?<![а-яё])ухо(?![а-яё])|слух|респират|кортикал|нейро|(?<![а-яё])миу(?![а-яё])|вокс-?бусин|ауспекс|(?<![a-z])head(?![a-z])|skull|cranial|ocular|cortex|brain|visor|(?<![a-z])face(?![a-z])|neural|(?<![a-z])miu(?![a-z])|(?<![a-z])eye(?![a-z])|(?<![a-z])ear(?![a-z])/i;
const ARM_KW_RE = /(?<![а-яё])рук(?:а|у|и|е|ой|ам|ах)|предплеч|плеч|кист(?:ь|и|ью|ей)|локт|кулак|ладон|манипулятор|(?<![a-z])arm(?![a-z])|(?<![a-z])hand(?![a-z])|wrist|shoulder|fist|elbow|servo-?arm/i;
const LEG_KW_RE = /(?<![а-яё])ног(?:а|у|и|е|ой|ам|ах)|стоп(?:а|у|ы|е|ой)|бедр|колен|голен|гусениц|дигитигр|(?<![a-z])leg(?![a-z])|(?<![a-z])foot(?![a-z])|(?<![a-z])feet(?![a-z])|thigh|knee|shin|ankle|tracked/i;
const BODY_KW_RE = /торс|корпус|тулов|груд|сердц|лёгк(?:и|ое|ом|их|им)|легк(?:и|ое|ом|их|им)|позвон|скелет|мышц|подкож|(?<![а-яё])кож(?:а|и|у|е|н)|орган|реактор|механодендр|мехадендр|желуд|почк|(?<![а-яё])кров(?:ь|и|я|о)|автосангв|внутрен|torso|(?<![a-z])body(?![a-z])|chest|heart|lung|spine|spinal|skeletal|(?<![a-z])rib|dermal|subdermal|(?<![a-z])skin(?![a-z])|organ|mechadendr|autosangu|stomach|(?<![a-z])core(?![a-z])/i;
const FULLBODY_KW_RE = /всё\s+тело|все\s+тело|полностью|full\s*body|whole\s*body/i;

const _readFlag = (doc, key) => !doc ? undefined : (typeof doc.getFlag === "function" ? doc.getFlag(NS, key) : doc.flags?.[NS]?.[key]);
const _int0 = (v) => Math.max(0, Math.trunc(Number(v) || 0));

/** Приводит произвольный ключ / русскую подпись зоны к одному из 6 канонических ключей. */
export function normalizeZoneKey(raw, fallback = "body") {
  const s = String(raw || "").trim();
  if (!s) return fallback;
  if (ZONE_SET.has(s)) return s;
  const low = s.toLowerCase();
  if (low === "torso" || low === "корпус" || low === "корпус / торс") return "body";
  const mapped = resolveArmorLocationKey(s, s);
  if (ZONE_SET.has(mapped) && (mapped !== "body" || /торс|корпус|body/i.test(s))) return mapped;
  if (HEAD_KW_RE.test(low)) return "head";
  if (ARM_KW_RE.test(low)) return LEFT_SIDE_RE.test(low) ? "leftArm" : "rightArm";
  if (LEG_KW_RE.test(low)) return LEFT_SIDE_RE.test(low) ? "leftLeg" : "rightLeg";
  return fallback;
}

function _isCyberneticEquipped(item) {
  if (!item || (item.type !== "cybernetic" && item.type !== "implant")) return false;
  const sys = item.system || {};
  const flagInst = _readFlag(item, "installed");
  if (flagInst === false || sys.disabled === true || sys.equipped === false || sys.installed === false) return false;
  return true;
}

/** Определяет зоны тела для установленного импланта/кибернетики (без кириллических \b/\w). */
export function resolveCyberneticZones(item) {
  if (!item) return { zones: ["body"], fullBody: false };
  const sys = item.system || {};
  const locRaw = String(sys.location || "").trim();
  const instRaw = typeof sys.installed === "string" ? sys.installed.trim() : "";
  const nameRaw = String(item.name || "").trim();
  const flagSide = String(_readFlag(item, "bodySide") || sys.side || "").trim().toLowerCase();
  const hay = `${locRaw} ${instRaw} ${nameRaw}`.toLowerCase();

  if (ZONE_SET.has(locRaw)) return { zones: [locRaw], fullBody: false };
  const locLow = locRaw.toLowerCase();
  if (locLow === "all" || locLow === "fullbody" || FULLBODY_KW_RE.test(hay)) return { zones: ["body"], fullBody: true };
  if (locLow === "arms" || locLow === "руки") return { zones: ["rightArm", "leftArm"], fullBody: false };
  if (locLow === "legs" || locLow === "ноги") return { zones: ["rightLeg", "leftLeg"], fullBody: false };

  const side = (flagSide === "left" || flagSide === "right")
    ? flagSide : (LEFT_SIDE_RE.test(hay) ? "left" : (RIGHT_SIDE_RE.test(hay) ? "right" : ""));

  if (HEAD_KW_RE.test(hay)) return { zones: ["head"], fullBody: false };
  if (ARM_KW_RE.test(hay)) {
    return (!side && BOTH_SIDES_RE.test(hay))
      ? { zones: ["rightArm", "leftArm"], fullBody: false }
      : { zones: [side === "left" ? "leftArm" : "rightArm"], fullBody: false };
  }
  if (LEG_KW_RE.test(hay)) {
    return (!side && BOTH_SIDES_RE.test(hay))
      ? { zones: ["rightLeg", "leftLeg"], fullBody: false }
      : { zones: [side === "left" ? "leftLeg" : "rightLeg"], fullBody: false };
  }
  if (BODY_KW_RE.test(hay)) return { zones: ["body"], fullBody: false };

  const cls = classifyImplant(nameRaw, instRaw || locRaw, sys.category || "");
  if (cls) {
    if (cls.kind === "cranial" || cls.kind === "eye" || cls.kind === "respirator") return { zones: ["head"], fullBody: false };
    if (cls.kind === "arm") return { zones: [side === "left" ? "leftArm" : "rightArm"], fullBody: false };
    if (cls.kind === "leg") return { zones: [side === "left" ? "leftLeg" : "rightLeg"], fullBody: false };
    if (cls.kind === "fullbody") return { zones: ["body"], fullBody: true };
  }
  return { zones: ["body"], fullBody: false };
}

function _collectZoneInjuries(actor) {
  const byZone = Object.fromEntries(BODY_ZONE_KEYS.map(k => [k, []]));
  const sys = actor?.system || {};
  let anyCrippled = false, cripplingRating = 0, cripplingZone = "";

  const pushCrippling = (zoneKey, rating, detail = "") => {
    const zk = ZONE_SET.has(zoneKey) ? zoneKey : "body";
    const r = Math.max(1, _int0(rating) || 1);
    anyCrippled = true;
    if (r > cripplingRating) cripplingRating = r;
    if (!cripplingZone) cripplingZone = zk;
    if (!byZone[zk].some(x => x.kind === "crippling")) {
      byZone[zk].push({
        kind: "crippling", severity: "danger", rating: r, label: `Калечение (${r})`,
        detail: detail || `При трате 2+ ОД на физ. действия: +${r} непоглощаемого урона.`
      });
    }
  };

  const cripState = getCripplingState(actor);
  if (cripState.active) pushCrippling(normalizeZoneKey(cripState.location, "body"), cripState.rating || 1);

  const rawCripFlag = _readFlag(actor, "crippled");
  if (rawCripFlag === true) {
    pushCrippling(normalizeZoneKey(_readFlag(actor, "cripplingLocation") || "body", "body"), _readFlag(actor, "cripplingRating") || 1);
  } else if (typeof rawCripFlag === "string") {
    pushCrippling(normalizeZoneKey(rawCripFlag, "body"), _readFlag(actor, "cripplingRating") || 1);
  } else if (Array.isArray(rawCripFlag)) {
    for (const entry of rawCripFlag) {
      if (typeof entry === "string") pushCrippling(normalizeZoneKey(entry, "body"), 1);
      else if (entry && typeof entry === "object") {
        pushCrippling(normalizeZoneKey(entry.zone || entry.location, "body"), entry.rating || 1, String(entry.note || entry.detail || ""));
      }
    }
  } else if (rawCripFlag && typeof rawCripFlag === "object") {
    if ("location" in rawCripFlag || "zone" in rawCripFlag) {
      pushCrippling(normalizeZoneKey(rawCripFlag.zone || rawCripFlag.location, "body"), rawCripFlag.rating || 1, String(rawCripFlag.note || rawCripFlag.detail || ""));
    } else {
      for (const [k, v] of Object.entries(rawCripFlag)) {
        if (!v) continue;
        pushCrippling(
          normalizeZoneKey(k, "body"),
          typeof v === "number" ? v : (typeof v === "object" ? (v.rating || 1) : 1),
          typeof v === "string" ? v : (typeof v === "object" ? String(v.note || v.detail || "") : "")
        );
      }
    }
  }

  const impaled = _readFlag(actor, "piercingImpaled");
  if (Array.isArray(impaled)) {
    for (const e of impaled) {
      if (!e) continue;
      const zk = normalizeZoneKey(e.armorKey || e.hitLocation, "body");
      byZone[zk].push({
        kind: "piercing", severity: "danger", rating: 1,
        label: `Застрявший снаряд${e.weaponName ? ` (${e.weaponName})` : ""}`,
        detail: zk === "head" ? "−10 на все действия; извлечение — Полудействие (+1 R урона)." : "−10 на действия этой зоной; извлечение — Полудействие (+1 R урона)."
      });
    }
  }

  const critVal = _int0(sys.wounds?.critical);
  const critNote = String(sys.wounds?.criticalNotes || sys.wounds?.criticalNote || _readFlag(actor, "criticalNote") || "").trim();
  if (critVal > 0 || critNote) {
    byZone[critNote ? normalizeZoneKey(critNote, "body") : "body"].push({
      kind: "critical", severity: critVal >= 5 ? "danger" : "warn", rating: critVal,
      label: critVal > 0 ? `Критический урон: ${critVal}` : "Критическое повреждение",
      detail: critNote || "Персонаж получил критический урон — требуется Медика / лечение."
    });
  }

  return { byZone, anyCrippled, cripplingRating, cripplingZone };
}

function _resolveTone(armorAP, { helmetOff = false, crippled = false, hasDangerInjury = false } = {}) {
  if (helmetOff || crippled || hasDangerInjury) return "danger";
  if (armorAP >= 8) return "heavy";
  if (armorAP >= 4) return "medium";
  if (armorAP >= 1) return "light";
  return "bare";
}

/** Чистая Node-тестируемая сборка модели данных интерактивной схемы тела. */
export function buildPaperdollModel(actor, { selectedZone = "body", helmetlessEnabled } = {}) {
  const sys = actor?.system || {};
  const abs = sys.absorption || {};
  const items = actorItemsArray(actor);
  const equippedArmors = items.filter(i => i?.type === "armor" && Boolean(i.system?.equipped));

  const actorId = String(actor?.id ?? actor?._id ?? "");
  const actorUuid = String(actor?.uuid ?? (actorId ? `Actor.${actorId}` : ""));
  const actorName = String(actor?.name || "Безымянный");
  const tChar = sys.characteristics?.t || {};
  const baseTB = Number.isFinite(Number(abs.toughnessBonus))
    ? _int0(abs.toughnessBonus)
    : (Number.isFinite(Number(tChar.bonus)) ? _int0(tChar.bonus) : _int0((Number(tChar.total ?? tChar.value) || 0) / 10));

  const primaryHelmet = equippedArmors.find(isPowerArmourItem) || equippedArmors.find(isHelmetCapableArmor) || null;
  const paSys = sys.powerArmour || null;
  const helmetCapable = Boolean(paSys?.hasHelmetCapable || primaryHelmet);
  const helmetArmorId = String(paSys?.equippedId || paSys?.powerArmorId || primaryHelmet?.id || primaryHelmet?._id || "");
  const helmetOff = helmetlessEnabled !== undefined
    ? Boolean((helmetlessEnabled && paSys?.helmetOff) || equippedArmors.some(a => isHelmetOffEffective(a, { enabled: helmetlessEnabled })))
    : (paSys && "helmetOff" in paSys ? Boolean(paSys.helmetOff) : equippedArmors.some(a => Boolean(a.system?.helmetOff)));

  const cybByZone = Object.fromEntries(BODY_ZONE_KEYS.map(k => [k, []]));
  for (const item of items) {
    if (!_isCyberneticEquipped(item)) continue;
    const { zones: targetZones, fullBody } = resolveCyberneticZones(item);
    const cat = String(item.system?.category || (item.type === "cybernetic" ? "cybernetic" : "bionic"));
    const qual = String(item.system?.quality || "common");
    const entry = {
      id: String(item.id ?? item._id ?? ""), name: String(item.name || "Имплант"),
      category: cat, categoryLabel: IMPLANT_CAT_RU[cat] || cat,
      quality: qual, qualityLabel: QUAL_RU[qual] || qual,
      locationLabel: fullBody ? "Всё тело" : String(item.system?.location || (typeof item.system?.installed === "string" ? item.system.installed : "") || ""),
      fullBody
    };
    for (const zk of targetZones) if (cybByZone[zk]) cybByZone[zk].push(entry);
  }

  const injuryPack = _collectZoneInjuries(actor);
  const resolvedSelected = normalizeZoneKey(selectedZone, "body");
  const hasFullDerivedNatural = Boolean(abs.natural && typeof abs.natural === "object" && "head" in abs.natural);
  const anyExplicitHelmOff = equippedArmors.some(x => x.system?.helmetOff);

  const zones = BODY_ZONES.map(zDef => {
    const zk = zDef.key, isHead = zk === "head", zoneHelmetOff = isHead && helmetOff;
    const zoneTB = Number.isFinite(Number(abs.tbByZone?.[zk])) ? _int0(abs.tbByZone[zk]) : baseTB;

    const armorItems = [];
    let nonStackMax = 0, stackSum = 0, nonHelmMax = 0, nonHelmStack = 0;
    for (const arm of equippedArmors) {
      const baseAP = _int0(arm.system?.[zk]);
      if (baseAP <= 0) continue;
      const corroded = getCorrosiveDegradation(arm, zk);
      const itemHelmOff = isHead && helmetOff && (Boolean(arm.system?.helmetOff) || !anyExplicitHelmOff);
      const effectiveAP = itemHelmOff ? 0 : Math.max(0, baseAP - corroded);
      const stacks = Boolean(arm.system?.stacks);
      const ablMax = _int0(arm.system?.ablative?.max), ablVal = _int0(arm.system?.ablative?.value);

      armorItems.push({
        id: String(arm.id ?? arm._id ?? ""), name: String(arm.name || "Броня"),
        baseAP, effectiveAP, corroded, stacks, suppressedByHelmetOff: itemHelmOff,
        ablative: ablMax > 0 ? { value: ablVal, max: ablMax } : null
      });
      if (stacks) stackSum += effectiveAP; else nonStackMax = Math.max(nonStackMax, effectiveAP);
      if (isHead && !itemHelmOff) { if (stacks) nonHelmStack += effectiveAP; else nonHelmMax = Math.max(nonHelmMax, effectiveAP); }
    }

    let armorAP, zeroedByHelmetOff = false;
    if (abs.armorOnly && abs.armorOnly[zk] != null) {
      armorAP = _int0(abs.armorOnly[zk]);
      if (zoneHelmetOff && !hasFullDerivedNatural) { armorAP = nonHelmMax + nonHelmStack; zeroedByHelmetOff = true; }
    } else {
      armorAP = zoneHelmetOff ? (nonHelmMax + nonHelmStack) : Math.max(nonStackMax + stackSum, _int0(sys.armor?.[zk]));
      if (zoneHelmetOff) zeroedByHelmetOff = true;
    }

    const totalAbsorption = (!zeroedByHelmetOff && abs[zk] != null && Number.isFinite(Number(abs[zk])))
      ? _int0(abs[zk]) : (armorAP + zoneTB);
    const injuries = injuryPack.byZone[zk] || [];
    const zoneCrippled = injuries.some(inj => inj.kind === "crippling");
    const tone = _resolveTone(armorAP, { helmetOff: zoneHelmetOff, crippled: zoneCrippled, hasDangerInjury: injuries.some(i => i.severity === "danger") });

    return {
      ...zDef, isHead, armorAP, toughnessBonus: zoneTB, totalAbsorption, tone, toneLabel: TONE_LABELS[tone] || TONE_LABELS.bare,
      armorItems, hasArmor: armorItems.length > 0,
      cybernetics: cybByZone[zk] || [], hasCybernetics: (cybByZone[zk]?.length || 0) > 0,
      injuries, hasInjuries: injuries.length > 0,
      helmetOff: zoneHelmetOff, canToggleHelmet: isHead && helmetCapable,
      crippled: zoneCrippled, selected: zk === resolvedSelected
    };
  });

  const zoneMap = Object.fromEntries(zones.map(z => [z.key, z]));
  const activeZone = zoneMap[resolvedSelected] || zones[1] || zones[0];

  const wVal = _int0(sys.wounds?.value), wMax = _int0(sys.wounds?.max), wCrit = _int0(sys.wounds?.critical);
  const wLost = Math.max(0, wMax - wVal);
  const wPct = wMax > 0 ? Math.max(0, Math.min(100, Math.round((wVal / wMax) * 100))) : 0;
  const wLevelKey = (wCrit > 0 || (wMax > 0 && wVal <= 0)) ? "critical" : (wLost > baseTB * 2 ? "heavy" : (wLost > 0 ? "light" : "healthy"));
  const wLevelLabel = { critical: "Критическое", heavy: "Тяжёлое", light: "Лёгкое", healthy: "Стабилен" }[wLevelKey];

  let ablativeWounds = 0;
  try { ablativeWounds = _int0(totalAblativeWounds(actor)); } catch { ablativeWounds = 0; }

  return {
    actorId, actorUuid, actorName,
    wounds: { value: wVal, max: wMax, critical: wCrit, lost: wLost, pct: wPct, levelKey: wLevelKey, levelLabel: wLevelLabel },
    critical: wCrit,
    fatigue: { value: _int0(sys.fatigue?.value), max: _int0(sys.fatigue?.max) },
    corruption: { value: _int0(sys.corruption?.value), limit: Math.max(1, _int0(sys.corruption?.limit) || 100) },
    toughnessBonus: baseTB, helmetCapable, helmetOff, helmetArmorId,
    crippled: injuryPack.anyCrippled, cripplingRating: injuryPack.cripplingRating, cripplingZone: injuryPack.cripplingZone,
    ablativeWounds, hardOverlapWarning: String(abs.hardOverlapWarning || ""),
    zones, zoneMap, selectedZone: resolvedSelected, activeZone
  };
}

// ── Приложение Reliquary AppV2 ───────────────────────────────────────────────

const _winId = (actor) => "wh-body-paperdoll-" + String(actor?.uuid || actor?.id || "").replace(/[^A-Za-z0-9_-]/g, "-");
const _canEdit = (actor) => Boolean(actor && (globalThis.game?.user?.isGM || actor.isOwner));
const _findActorToken = (actor) => !actor ? null : (actor.token ? (actor.token.object ?? actor.token) : (actor.getActiveTokens?.(true, false)?.[0] || null));

export class BodyPaperdollApp extends BaseApp {
  static DEFAULT_OPTIONS = {
    classes: ["warhammer-dbc", "wh-cog", "wh-holo", "wh-body-paperdoll"],
    position: { width: 760, height: 610 },
    window: { resizable: true, icon: "fa-solid fa-person-rays", title: "Схема тела — Био-скан" }
  };

  static PARTS = {
    main: { template: "systems/warhammer-dbc/templates/apps/body-paperdoll.hbs", scrollable: [".bp-diag-scroll"] }
  };

  constructor(actor, options = {}) {
    const id = _winId(actor);
    super(globalThis.foundry?.utils?.mergeObject ? globalThis.foundry.utils.mergeObject({ id }, options, { inplace: false }) : { id, ...options });
    this.actorId = String(actor?.id || "");
    this.actorUuid = String(actor?.uuid || (this.actorId ? `Actor.${this.actorId}` : ""));
    this._actorFallback = actor;
    this.selectedZone = normalizeZoneKey(options.zone, "body");
    this._hookIds = [];
    this._abort = null;
    this._scheduleRender = typeof globalThis.foundry?.utils?.debounce === "function"
      ? globalThis.foundry.utils.debounce(() => { if (this.rendered) this.render(); }, 80)
      : () => { if (this.rendered) this.render(); };
  }

  get actor() { return resolveActor({ uuid: this.actorUuid, id: this.actorId }) || this._actorFallback || null; }
  get title() { return `Схема тела · ${this.actor?.name || "Персонаж"}`; }

  selectZone(zoneKey) {
    this.selectedZone = normalizeZoneKey(zoneKey, "body");
    if (this.rendered) this.render();
  }

  async _prepareContext() {
    await ensureStyle("body-paperdoll");
    const actor = this.actor;
    return { ...buildPaperdollModel(actor, { selectedZone: this.selectedZone }), canEdit: _canEdit(actor) };
  }

  _registerRefreshHooks() {
    if (this._hookIds.length || typeof globalThis.Hooks?.on !== "function") return;
    const onMutate = (doc) => {
      const a = this.actor;
      if (!doc || !a) return;
      if (doc.id === a.id || (a.uuid && doc.uuid === a.uuid) || doc.parent?.id === a.id || (a.uuid && doc.parent?.uuid === a.uuid)) {
        this._scheduleRender();
      }
    };
    for (const ev of ["updateActor", "createItem", "updateItem", "deleteItem", "createActiveEffect", "updateActiveEffect", "deleteActiveEffect"]) {
      this._hookIds.push([ev, globalThis.Hooks.on(ev, onMutate)]);
    }
  }

  _onClose(options) {
    this._abort?.abort();
    this._abort = null;
    if (typeof globalThis.Hooks?.off === "function") {
      for (const [ev, id] of this._hookIds) globalThis.Hooks.off(ev, id);
    }
    this._hookIds = [];
    return super._onClose?.(options);
  }

  _onRender(context, options) {
    super._onRender?.(context, options);
    this._registerRefreshHooks();
    const el = this.element;
    if (!el) return;
    decorateCogFrame(el);
    this._abort?.abort();
    this._abort = typeof AbortController === "function" ? new AbortController() : null;
    const sig = this._abort ? { signal: this._abort.signal } : undefined;

    el.querySelectorAll("[data-bp-zone]").forEach(node => {
      const pick = () => {
        const zk = node.getAttribute("data-bp-zone");
        if (!zk || zk === this.selectedZone) return;
        this.selectedZone = normalizeZoneKey(zk, "body");
        this.render();
      };
      node.addEventListener("click", pick, sig);
      node.addEventListener("keydown", ev => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); pick(); } }, sig);
    });
    el.querySelectorAll("[data-bp-action]").forEach(btn => btn.addEventListener("click", () => this._handleAction(btn.dataset.bpAction), sig));
  }

  async _handleAction(action) {
    const actor = this.actor;
    if (!actor) return;
    const model = buildPaperdollModel(actor, { selectedZone: this.selectedZone });
    const zone = model.activeZone;
    if (action === "damage") await this._openZoneDamageDialog(actor, zone);
    else if (action === "heal") await this._openHealingOrMedicae(actor, zone);
    else if (action === "surgeon") {
      if (typeof globalThis.game?.warhammerDBC?.openSurgeon === "function") globalThis.game.warhammerDBC.openSurgeon(actor);
      else (await import("./surgeon.mjs")).openSurgeon(actor);
    } else if (action === "toggle-helmet") await this._toggleHelmet(actor, model);
    else if (action === "clear-crippling") await this._clearCrippling(actor);
  }

  async _openZoneDamageDialog(actor, zone) {
    const DialogV2 = getDialogV2();
    const hitLoc = zone?.hitLocation || "Торс";
    const typeOpts = Object.entries(DAMAGE_TYPES || { impact: "Ударный", rending: "Режущий", energy: "Энергетический", explosive: "Взрывной" })
      .map(([k, lbl]) => `<option value="${esc(k)}">${esc(lbl)}</option>`).join("");

    const readDraft = (root) => ({
      rawDamage: _int0(root?.querySelector("#bp-dmg-raw")?.value),
      penetration: _int0(root?.querySelector("#bp-dmg-pen")?.value),
      cover: _int0(root?.querySelector("#bp-dmg-cov")?.value),
      damageType: String(root?.querySelector("#bp-dmg-type")?.value || "impact"),
      hitLocation: hitLoc,
      weaponName: `Схема тела (${zone?.label || hitLoc})`
    });

    const previewHtml = (draft) => {
      const calc = calculateDamageAbsorption(actor, draft);
      return `<div class="bp-dmg-prev"><span>Броня − PEN: <b>${esc(calc.armorAP)} − ${esc(calc.effectivePenetration)} = ${esc(calc.effArmorAP)}</b></span>`
        + `<span>Поглощение: <b>${esc(calc.totalAbsorption)}</b> (T.b ${esc(calc.tb)})</span>`
        + `<span class="${calc.netDamage > 0 ? "is-hit" : "is-soak"}">Итог: <b>${esc(calc.netDamage)}</b></span></div>`;
    };

    if (!DialogV2?.wait) {
      const tok = _findActorToken(actor);
      await showApplyDamageDialog({ rawDamage: 10, penetration: 0, damageType: "impact", hitLocation: hitLoc }, { targets: tok?.document?.uuid ? [tok.document.uuid] : [], forceDialog: true });
      return;
    }

    const initial = { rawDamage: 10, penetration: 0, cover: 0, damageType: "impact", hitLocation: hitLoc };
    await DialogV2.wait({
      window: { title: `Урон в зону: ${zone?.label || hitLoc}`, icon: "fa-solid fa-burst" },
      classes: ["warhammer-dbc", "wh-cog", "wh-holo", "dialog"],
      position: { width: 390 },
      content: `<div class="bp-dmg-form"><div class="bp-dmg-meta">Цель: <b>${esc(actor.name)}</b> · Зона: <b>${esc(hitLoc)}</b> (${esc(zone?.rollRange || "")})</div>`
        + `<div class="bp-dmg-grid"><label><span>Урон</span><input id="bp-dmg-raw" type="number" min="0" value="10"/></label>`
        + `<label><span>Пробитие</span><input id="bp-dmg-pen" type="number" min="0" value="0"/></label>`
        + `<label><span>Укрытие</span><input id="bp-dmg-cov" type="number" min="0" value="0"/></label></div>`
        + `<label class="bp-dmg-type-row"><span>Тип урона</span><select id="bp-dmg-type">${typeOpts}</select></label>`
        + `<div id="bp-dmg-preview">${previewHtml(initial)}</div></div>`,
      render: (_ev, dlg) => {
        const root = dlg?.element;
        if (!root) return;
        const upd = () => { const box = root.querySelector("#bp-dmg-preview"); if (box) box.innerHTML = previewHtml(readDraft(root)); };
        for (const id of ["#bp-dmg-raw", "#bp-dmg-pen", "#bp-dmg-cov", "#bp-dmg-type"]) {
          root.querySelector(id)?.addEventListener("input", upd);
          root.querySelector(id)?.addEventListener("change", upd);
        }
      },
      buttons: [
        {
          action: "apply", icon: "fa-solid fa-burst", label: "Применить", default: true,
          callback: async (_ev, btn, dlg) => {
            const draft = readDraft(dlg?.element || btn?.form);
            if (_canEdit(actor)) await applyDamageToActor(actor, draft);
            else {
              const tok = _findActorToken(actor);
              if (tok) await applyDamageToToken(tok, draft);
              else await showApplyDamageDialog(draft, { forceDialog: true });
            }
          }
        },
        {
          action: "dialog", icon: "fa-solid fa-crosshairs", label: "Выбрать цель…",
          callback: async (_ev, btn, dlg) => {
            const tok = _findActorToken(actor);
            await showApplyDamageDialog(readDraft(dlg?.element || btn?.form), { targets: tok?.document?.uuid ? [tok.document.uuid] : [], forceDialog: true });
          }
        },
        { action: "cancel", label: "Отмена" }
      ],
      rejectClose: false
    });
  }

  async _openHealingOrMedicae(actor, zone) {
    if (!_canEdit(actor)) { globalThis.ui?.notifications?.warn?.("Недостаточно прав для лечения этого персонажа."); return; }
    const sheet = actor?.sheet;
    if (typeof sheet?._openHealingDialog === "function") { sheet._openHealingDialog(); return; }
    if (typeof sheet?._showHealingDialog === "function") { sheet._showHealingDialog(); return; }
    const intVal = Number(actor?.system?.characteristics?.int?.total ?? actor?.system?.characteristics?.int?.value) || 30;
    const medItem = actorItemsArray(actor).find(i => i?.type === "skill" && /medicae|медик/i.test(String(i.name || "")));
    const target = Number(medItem?.system?.total) || intVal;
    if (typeof globalThis.Roll === "function" && typeof globalThis.ChatMessage?.create === "function") {
      const roll = await new globalThis.Roll("1d100").evaluate();
      const ok = roll.total <= target, deg = Math.floor(Math.abs(target - roll.total) / 10) + 1;
      const content = `<div class="wh-roll-result" style="padding:6px 9px;background:#0a0f0d;color:#e2d7be;border-left:3px solid ${ok ? "#5fd48e" : "#e05d5d"};">`
        + `<b>Медика (${esc(zone?.label || "Тело")})</b>: <b>${esc(roll.total)}</b> против <b>${esc(target)}</b> — ${ok ? `Успех (${esc(deg)} СУ)` : `Провал (${esc(deg)} СП)`}</div>`;
      const speaker = globalThis.ChatMessage.getSpeaker?.({ actor }) || { alias: actor.name };
      await globalThis.ChatMessage.create(globalThis.foundry ? applyChatMode({ speaker, content, rolls: [roll] }, chatMode()) : { speaker, content });
      return;
    }
    globalThis.ui?.notifications?.info?.(`${actor.name}: откройте лист персонажа для полного диалога лечения.`);
  }

  async _toggleHelmet(actor, model) {
    if (!_canEdit(actor)) { globalThis.ui?.notifications?.warn?.("Недостаточно прав для изменения состояния шлема."); return; }
    const items = actorItemsArray(actor);
    const arm = items.find(i => i?.type === "armor" && (i.id === model.helmetArmorId || i._id === model.helmetArmorId))
      || items.find(i => i?.type === "armor" && i.system?.equipped && isHelmetCapableArmor(i));
    if (!arm || typeof arm.update !== "function") { globalThis.ui?.notifications?.warn?.("Не найден надетый комплект брони со шлемом."); return; }
    const next = !Boolean(arm.system?.helmetOff);
    await arm.update({ "system.helmetOff": next });
    globalThis.ui?.notifications?.info?.(next ? `${actor.name}: шлем снят (0 AP на голове).` : `${actor.name}: шлем надет и загерметизирован.`);
  }

  async _clearCrippling(actor) {
    if (!_canEdit(actor)) { globalThis.ui?.notifications?.warn?.("Недостаточно прав для снятия состояния Калечения."); return; }
    await clearCripplingStatus(actor);
    if (_readFlag(actor, "crippled") != null && typeof actor.unsetFlag === "function") {
      try { await actor.unsetFlag(NS, "crippled"); } catch { /* ignore */ }
    }
    globalThis.ui?.notifications?.info?.(`${actor.name}: состояние «Калечение» снято.`);
  }
}

/** Открыть (или вывести на передний план) интерактивную схему тела для указанного актора. */
export function openBodyPaperdoll(actor, { zone = "body" } = {}) {
  const target = (actor && typeof actor === "object") ? actor
    : (typeof actor === "string" ? resolveActor({ uuid: actor, id: actor }) : null)
      || globalThis.canvas?.tokens?.controlled?.find(t => t?.actor)?.actor
      || globalThis.game?.user?.character
      || globalThis.game?.actors?.find?.(a => a.type === "character" && a.hasPlayerOwner);
  if (!target) { globalThis.ui?.notifications?.warn?.("Выделите токен персонажа, чтобы открыть Схему тела."); return null; }
  void ensureStyle("body-paperdoll");
  const existing = globalThis.foundry?.applications?.instances?.get?.(_winId(target));
  if (existing) { if (zone) existing.selectZone(zone); existing.render?.({ force: true }); existing.bringToFront?.(); return existing; }
  const app = new BodyPaperdollApp(target, { zone });
  app.render?.({ force: true });
  return app;
}
