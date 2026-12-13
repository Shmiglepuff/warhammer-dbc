// module/helpers/socket-auth/validate-psy.mjs
// Валидация и пересборка полезной нагрузки ретрансляции пси-эффектов (`whPsyApply`).

import { NS } from "../html.mjs";
import { SPECIAL_TAG_KEYS } from "../../constants/psy-constructor.mjs";
import { safeUuidSync } from "../actor-resolve.mjs";
import {
  CHAR_KEYS,
  isPlainObject,
  clampInt,
  isSafeImgPath,
  sanitizePsyFormulaOrNum,
  resolveValidConditionsSet
} from "./sanitize.mjs";
import {
  flagOf,
  hasOwnerPerm,
  actorHasOtherPlayerOwner,
  userOwnsAnySceneOrCombatActor,
  actorIsVisibleOnSceneOrCombat,
  hasCombatCardMarker
} from "./permissions.mjs";

export const PSY_ALLOWED_KINDS = new Set([
  "heal", "ablative", "buff", "debuff", "condition", "charDamage", "fear", "veil", "techResource"
]);

const SAFE_AE_EXACT_KEYS = new Set([
  "wda.init", "wda.spd", "wda.speed", "wda.flyer", "wda.woundsMax",
  "wda.fear", "wda.size", "wda.reactions", "wda.pr", "wda.forceField", "wda.ablative"
]);
const SAFE_AE_CHAR_RE  = /^wda\.char\.(ws|bs|s|t|ag|int|per|wp|fel|inf)(?:\.(?:mod|unnatural))?$/;
const SAFE_AE_UNNAT_RE = /^wda\.unnatural\.(ws|bs|s|t|ag|int|per|wp|fel|inf)$/;
const SAFE_AE_ARMOR_RE = /^wda\.armou?r\.(all|head|body|leftArm|rightArm|leftLeg|rightLeg)$/;
const SAFE_AE_MODES     = new Set([2, 3, 4, "add", "subtract", "downgrade", "upgrade"]);
const SAFE_REROLL_RULES = new Set(["", "fail", "pass", "all1", "all10", "damage", "phenomena"]);
const SAFE_SPECIAL_TAGS = new Set(SPECIAL_TAG_KEYS);
const SAFE_SOURCE_KINDS  = new Set(["psy", "tech"]);
const SAFE_SHIELD_NATURES = new Set(["warp", "technological"]);

function isSafePsyAeKey(key) {
  if (typeof key !== "string" || !key) return false;
  return SAFE_AE_EXACT_KEYS.has(key)
    || SAFE_AE_CHAR_RE.test(key)
    || SAFE_AE_UNNAT_RE.test(key)
    || SAFE_AE_ARMOR_RE.test(key);
}

function aeKeyBounds(key) {
  if (key === "wda.forceField") return [0, 100];
  if (key === "wda.fear") return [0, 4];
  if (key === "wda.reactions") return [0, 5];
  if (key === "wda.size") return [-5, 5];
  if (key === "wda.flyer") return [0, 50];
  if (key === "wda.ablative") return [0, 100];
  if (key === "wda.pr") return [-10, 20];
  return [-100, 100];
}

function sanitizePsyEffectData(rawEd, powerName) {
  if (!isPlainObject(rawEd)) return { ok: false, reason: "Invalid effectData object" };

  const clean = {
    name: String(rawEd.name || powerName || "Эффект психосилы").slice(0, 120),
    img: isSafeImgPath(rawEd.img)
      ? rawEd.img.trim()
      : (isSafeImgPath(rawEd.icon) ? rawEd.icon.trim() : "icons/svg/daze.svg"),
    origin: typeof rawEd.origin === "string" ? rawEd.origin.slice(0, 128) : "",
    disabled: false,
    duration: {},
    changes: [],
    flags: {}
  };

  if (isPlainObject(rawEd.duration)) {
    const dur = {};
    if (rawEd.duration.rounds != null) {
      const r = Number(rawEd.duration.rounds);
      if (!Number.isFinite(r)) return { ok: false, reason: "Non-finite effectData.duration.rounds" };
      if (r > 0) dur.rounds = Math.max(1, Math.min(100, Math.round(r)));
    }
    if (rawEd.duration.turns != null) {
      const t = Number(rawEd.duration.turns);
      if (!Number.isFinite(t)) return { ok: false, reason: "Non-finite effectData.duration.turns" };
      if (t >= 0) dur.turns = Math.max(0, Math.min(100, Math.round(t)));
    }
    if (rawEd.duration.seconds != null) {
      const sec = Number(rawEd.duration.seconds);
      if (!Number.isFinite(sec)) return { ok: false, reason: "Non-finite effectData.duration.seconds" };
      if (sec >= 0) dur.seconds = Math.max(0, Math.min(86400, Math.round(sec)));
    }
    if (rawEd.duration.startRound != null && Number.isFinite(Number(rawEd.duration.startRound))) {
      dur.startRound = Math.max(0, Math.min(100000, Math.round(Number(rawEd.duration.startRound))));
    }
    if (rawEd.duration.startTurn != null && Number.isFinite(Number(rawEd.duration.startTurn))) {
      dur.startTurn = Math.max(0, Math.min(1000, Math.round(Number(rawEd.duration.startTurn))));
    }
    if (typeof rawEd.duration.combat === "string" && rawEd.duration.combat.length <= 64) {
      dur.combat = rawEd.duration.combat;
    }
    clean.duration = dur;
  }

  const rawChanges = Array.isArray(rawEd.changes) ? rawEd.changes : [];
  if (rawChanges.length > 32) return { ok: false, reason: "Too many ActiveEffect changes (>32)" };
  for (const ch of rawChanges) {
    if (!isPlainObject(ch)) return { ok: false, reason: "Non-object ActiveEffect change" };
    const key = typeof ch.key === "string" ? ch.key.trim() : "";
    if (!isSafePsyAeKey(key)) {
      return { ok: false, reason: `Disallowed ActiveEffect change key: ${key}` };
    }
    const mode = ch.mode ?? 2;
    if (!SAFE_AE_MODES.has(mode)) {
      return { ok: false, reason: `Disallowed ActiveEffect change mode: ${mode}` };
    }
    const numVal = Number(ch.value);
    if (!Number.isFinite(numVal)) {
      return { ok: false, reason: `Non-finite ActiveEffect change value for ${key}` };
    }
    const [lo, hi] = aeKeyBounds(key);
    const bounded = Math.max(lo, Math.min(hi, Math.round(numVal)));
    clean.changes.push({ key, mode, value: String(bounded) });
  }

  const rawPsyFlag = rawEd.flags?.[NS]?.psyEffect;
  if (isPlainObject(rawPsyFlag)) {
    const cleanTestMods = [];
    for (const tm of (Array.isArray(rawPsyFlag.testMods) ? rawPsyFlag.testMods.slice(0, 16) : [])) {
      if (!isPlainObject(tm) || typeof tm.scope !== "string" || !tm.scope.trim()) continue;
      const cleanFormula = tm.formula !== undefined && tm.formula !== null
        ? String(tm.formula).trim().slice(0, 48)
        : "";
      cleanTestMods.push({
        scope: tm.scope.trim().slice(0, 32),
        label: String(tm.label || "").slice(0, 120),
        mod: clampInt(tm.mod, -100, 100, 0),
        formula: cleanFormula,
        adv: Boolean(tm.adv),
        dis: Boolean(tm.dis)
      });
    }

    let cleanWeaponBuff = null;
    if (isPlainObject(rawPsyFlag.weaponBuff) && rawPsyFlag.weaponBuff.enabled) {
      const wb = rawPsyFlag.weaponBuff;
      const addProps = [];
      for (const p of (Array.isArray(wb.addProps) ? wb.addProps.slice(0, 12) : [])) {
        if (!isPlainObject(p) || typeof p.key !== "string" || !p.key.trim()) continue;
        const cleanTxt = (v) => (typeof v === "string" && /^[0-9dD+\-−\s×x*a-zA-Zа-яА-ЯёЁ./()]{1,24}$/.test(v.trim())) ? v.trim() : "";
        const rt1 = cleanTxt(p.ratingText) || (typeof p.rating === "string" && !Number.isFinite(Number(p.rating)) ? cleanTxt(p.rating) : "");
        const rt2 = cleanTxt(p.rating2Text) || (typeof p.rating2 === "string" && !Number.isFinite(Number(p.rating2)) ? cleanTxt(p.rating2) : "");
        addProps.push({
          key: p.key.trim().slice(0, 32),
          ...(p.rating != null ? { rating: clampInt(p.rating, 0, 50, 0) } : {}),
          ...(p.rating2 != null ? { rating2: clampInt(p.rating2, -50, 50, 0) } : {}),
          ...(rt1 ? { ratingText: rt1 } : {}),
          ...(rt2 ? { rating2Text: rt2 } : {})
        });
      }
      cleanWeaponBuff = {
        enabled: true,
        scope: typeof wb.scope === "string" ? wb.scope.slice(0, 32) : "equipped",
        damageMod: clampInt(wb.damageMod, -50, 50, 0),
        penMod: clampInt(wb.penMod, -50, 50, 0),
        rangeMod: clampInt(wb.rangeMod, -500, 500, 0),
        damageType: typeof wb.damageType === "string" ? wb.damageType.slice(0, 32) : "",
        damageSubtype: typeof wb.damageSubtype === "string" ? wb.damageSubtype.slice(0, 16) : "",
        addProps
      };
    }

    const rawReroll = typeof rawPsyFlag.rerollRule === "string" ? rawPsyFlag.rerollRule : "";
    const rawTags = Array.isArray(rawPsyFlag.specialTags) ? rawPsyFlag.specialTags : [];
    const cleanSourceKind = SAFE_SOURCE_KINDS.has(rawPsyFlag.sourceKind) ? rawPsyFlag.sourceKind : "psy";
    const cleanForceFieldNature = SAFE_SHIELD_NATURES.has(rawPsyFlag.forceFieldNature)
      ? rawPsyFlag.forceFieldNature
      : (cleanSourceKind === "tech" ? "technological" : "warp");

    clean.flags = {
      [NS]: {
        psyEffect: {
          sourceKind: cleanSourceKind,
          powerName: String(rawPsyFlag.powerName || clean.name).slice(0, 120),
          powerId: String(rawPsyFlag.powerId || "").slice(0, 64),
          casterActorUuid: String(rawPsyFlag.casterActorUuid || "").slice(0, 128),
          targetScope: String(rawPsyFlag.targetScope || "self").slice(0, 32),
          testMods: cleanTestMods,
          rerollRule: SAFE_REROLL_RULES.has(rawReroll) ? rawReroll : "",
          phenomenaMod: clampInt(rawPsyFlag.phenomenaMod, -100, 100, 0),
          forceFieldRating: clampInt(rawPsyFlag.forceFieldRating, 0, 100, 0),
          forceFieldNature: cleanForceFieldNature,
          fearRating: clampInt(rawPsyFlag.fearRating, 0, 4, 0),
          fearAura: Boolean(rawPsyFlag.fearAura),
          extraReactions: clampInt(rawPsyFlag.extraReactions, 0, 5, 0),
          grantedTraits: String(rawPsyFlag.grantedTraits || "").slice(0, 200),
          specialTags: [...new Set(rawTags.filter(t => typeof t === "string" && SAFE_SPECIAL_TAGS.has(t)))],
          weaponBuff: cleanWeaponBuff,
          pr: clampInt(rawPsyFlag.pr, 0, 30, 0),
          deg: clampInt(rawPsyFlag.deg, 0, 30, 0)
        }
      }
    };
  }

  return { ok: true, effectData: clean };
}

/**
 * Валидация и пересборка полезной нагрузки ретрансляции пси-эффектов (`whPsyApply`).
 */
export function validatePsyApply(msg, {
  users,
  targets = null,
  message = null,
  combat = null,
  scene = null,
  validConditions = null,
  resolveUuid = null
} = {}) {
  const requester = users?.get?.(msg?.userId);
  if (!requester) return { ok: false, reason: "Unknown userId" };
  if (!isPlainObject(msg?.payload)) return { ok: false, reason: "Invalid psy payload" };

  const rawPayload = msg.payload;
  const kind = typeof rawPayload.kind === "string" ? rawPayload.kind : "";
  if (!PSY_ALLOWED_KINDS.has(kind)) {
    return { ok: false, reason: `Disallowed psy kind: ${kind}` };
  }

  const rawUuids = Array.isArray(msg?.targetActorUuids) ? msg.targetActorUuids : [];
  if (rawUuids.length > 30) {
    return { ok: false, reason: "Too many targetActorUuids (>30)" };
  }
  const seenUuids = new Set();
  const targetActorUuids = [];
  for (const u of rawUuids) {
    if (typeof u !== "string" || !u || u.length > 160) {
      return { ok: false, reason: "Invalid targetActorUuid entry" };
    }
    if (!seenUuids.has(u)) {
      seenUuids.add(u);
      targetActorUuids.push(u);
    }
  }

  const validCondSet = resolveValidConditionsSet(validConditions);
  const resolver = typeof resolveUuid === "function"
    ? resolveUuid
    : (typeof globalThis.fromUuidSync === "function" ? safeUuidSync : null);

  // Резолв целей и отклонение неразрешённых UUID, если переданы targets или активен resolver
  const resolvedList = [];
  if (Array.isArray(targets)) {
    for (const entry of targets) {
      if (!entry || typeof entry !== "object") continue;
      const token = entry.token ?? (entry.actor ? entry : null);
      const actor = entry.actor ?? entry;
      if (actor) resolvedList.push({ actor, token });
    }
    if (targetActorUuids.length > 0 && resolvedList.length < targetActorUuids.length) {
      return { ok: false, reason: "Unresolved targetActorUuid in request" };
    }
  } else if (resolver && targetActorUuids.length) {
    for (const u of targetActorUuids) {
      let doc = null;
      try { doc = resolver(u); } catch { doc = null; }
      const token = doc && "actor" in doc ? doc : null;
      const actor = doc ? ("actor" in doc ? doc.actor : doc) : null;
      if (!actor) {
        return { ok: false, reason: `Unresolved targetActorUuid: ${u}` };
      }
      resolvedList.push({ actor, token });
    }
  }

  // Проверка прав не-ГМ и защита скрытых / вне-сценовых акторов и чужих ПК
  const authorId = message?.author?.id ?? message?.user?.id ?? null;
  const validMsg = Boolean(message && authorId === requester.id && hasCombatCardMarker(message));
  let ownsCaster = false;
  let ownsAllTargets = false;

  if (!requester.isGM) {
    if (typeof rawPayload.casterActorUuid === "string" && rawPayload.casterActorUuid && resolver) {
      try {
        const cDoc = resolver(rawPayload.casterActorUuid);
        const cActor = cDoc ? ("actor" in cDoc ? cDoc.actor : cDoc) : null;
        if (hasOwnerPerm(cActor, requester)) ownsCaster = true;
      } catch { /* ignore */ }
    }

    ownsAllTargets = resolvedList.length > 0 && resolvedList.every(t => hasOwnerPerm(t.actor, requester));
    const inSceneOrCombat = userOwnsAnySceneOrCombatActor(requester, { combat, scene });

    if (!validMsg && !ownsCaster && !inSceneOrCombat && !ownsAllTargets) {
      return { ok: false, reason: "Requester is not authorized to apply psy effects" };
    }

    for (const { actor, token } of resolvedList) {
      if (hasOwnerPerm(actor, requester)) continue;
      if (token?.parent?.tokens && !scene) {
        return { ok: false, reason: "Target token is on an unauthorized scene" };
      }
      if (!actorIsVisibleOnSceneOrCombat(actor, token, { combat, scene })) {
        return { ok: false, reason: "Cannot apply psy effect to hidden or off-scene actor" };
      }
      if (actorHasOtherPlayerOwner(actor, requester, users) && !validMsg) {
        return {
          ok: false,
          reason: "Valid cast card authored by requester is required to apply psy effects to another player's actor"
        };
      }
    }
  }

  const powerName = String(rawPayload.powerName || "Психосила").slice(0, 120);
  const cleanPayload = {
    kind,
    ...(SAFE_SOURCE_KINDS.has(rawPayload.sourceKind) ? { sourceKind: rawPayload.sourceKind } : {}),
    ...(SAFE_SHIELD_NATURES.has(rawPayload.forceFieldNature) ? { forceFieldNature: rawPayload.forceFieldNature } : {}),
    powerName,
    powerId: String(rawPayload.powerId || "").slice(0, 64),
    casterActorUuid: typeof rawPayload.casterActorUuid === "string" ? rawPayload.casterActorUuid.slice(0, 128) : "",
    targetScope: typeof rawPayload.targetScope === "string" ? rawPayload.targetScope.slice(0, 32) : "self",
    silent: Boolean(rawPayload.silent)
  };

  if (kind === "buff" || kind === "debuff") {
    const edCheck = sanitizePsyEffectData(rawPayload.effectData, powerName);
    if (!edCheck.ok) return edCheck;
    cleanPayload.effectData = edCheck.effectData;
    if (rawPayload.durationRounds != null) {
      const dr = Number(rawPayload.durationRounds);
      if (!Number.isFinite(dr)) return { ok: false, reason: "Non-finite durationRounds" };
      cleanPayload.durationRounds = dr > 0 ? Math.max(1, Math.min(100, Math.round(dr))) : null;
    }
    if (rawPayload.durationFormula) {
      const df = sanitizePsyFormulaOrNum(rawPayload.durationFormula, 1, 100);
      if (!df.ok) return df;
      cleanPayload.durationFormula = df.value;
    }
  } else if (kind === "veil") {
    if (!requester.isGM && !validMsg) {
      return { ok: false, reason: "Valid cast card authored by requester is required to modify scene Veil" };
    }
    const rawDelta = Number(rawPayload.veilDelta);
    if (!Number.isFinite(rawDelta)) return { ok: false, reason: "Non-finite veilDelta" };
    const clamped = Math.max(-5, Math.min(5, Math.round(rawDelta)));
    if (clamped === 0) return { ok: false, reason: "Zero veilDelta" };
    cleanPayload.veilDelta = clamped;
  } else if (kind === "fear") {
    const rawFr = rawPayload.fearRating === undefined ? 1 : Number(rawPayload.fearRating);
    if (!Number.isFinite(rawFr)) return { ok: false, reason: "Non-finite fearRating" };
    cleanPayload.fearRating = Math.max(1, Math.min(4, Math.round(rawFr)));
    if (rawPayload.extraMod !== undefined) {
      const em = Number(rawPayload.extraMod);
      if (!Number.isFinite(em)) return { ok: false, reason: "Non-finite extraMod" };
      cleanPayload.extraMod = Math.max(-60, Math.min(60, Math.round(em)));
    }
  } else if (kind === "heal") {
    if (rawPayload.healFormula !== undefined && rawPayload.healFormula !== null && rawPayload.healFormula !== "") {
      const hf = sanitizePsyFormulaOrNum(rawPayload.healFormula, 0, 100);
      if (!hf.ok) return hf;
      cleanPayload.healFormula = hf.value;
    }
    if (rawPayload.clearFatigue !== undefined && rawPayload.clearFatigue !== null && rawPayload.clearFatigue !== "") {
      if (typeof rawPayload.clearFatigue === "string" && rawPayload.clearFatigue.trim().toLowerCase() === "all") {
        cleanPayload.clearFatigue = "all";
      } else {
        const cf = sanitizePsyFormulaOrNum(rawPayload.clearFatigue, 0, 20);
        if (!cf.ok) return cf;
        cleanPayload.clearFatigue = cf.value;
      }
    }
    if (Array.isArray(rawPayload.clearConditions)) {
      const cleanClear = [];
      for (const rawKey of rawPayload.clearConditions.slice(0, 20)) {
        const key = typeof rawKey === "string" ? rawKey.trim() : "";
        if (!key || !validCondSet.has(key)) {
          return { ok: false, reason: `Invalid condition key: ${rawKey}` };
        }
        cleanClear.push(key);
      }
      cleanPayload.clearConditions = cleanClear;
    }
  } else if (kind === "ablative") {
    const rawVal = rawPayload.value !== undefined ? rawPayload.value : rawPayload.ablative;
    if (rawVal !== undefined && rawVal !== null && rawVal !== "") {
      const n = Number(rawVal);
      if (!Number.isFinite(n)) return { ok: false, reason: "Non-finite ablative value" };
      cleanPayload.value = Math.max(0, Math.min(100, Math.round(n)));
    }
    if (rawPayload.ablativeFormula !== undefined && rawPayload.ablativeFormula !== null && rawPayload.ablativeFormula !== "") {
      const af = sanitizePsyFormulaOrNum(rawPayload.ablativeFormula, 0, 100);
      if (!af.ok) return af;
      cleanPayload.ablativeFormula = af.value;
    }
    if (rawPayload.durationRounds != null) {
      const dr = Number(rawPayload.durationRounds);
      if (!Number.isFinite(dr)) return { ok: false, reason: "Non-finite durationRounds" };
      cleanPayload.durationRounds = dr > 0 ? Math.max(1, Math.min(100, Math.round(dr))) : null;
    }
    if (rawPayload.durationFormula) {
      const df = sanitizePsyFormulaOrNum(rawPayload.durationFormula, 1, 100);
      if (!df.ok) return df;
      cleanPayload.durationFormula = df.value;
    }
    if (typeof rawPayload.layerId === "string" && /^[A-Za-z0-9_-]{1,48}$/.test(rawPayload.layerId)) {
      cleanPayload.layerId = rawPayload.layerId;
    }
  } else if (kind === "charDamage") {
    const stat = typeof rawPayload.charDamageStat === "string" ? rawPayload.charDamageStat.trim().toLowerCase() : "";
    if (!CHAR_KEYS.has(stat)) {
      return { ok: false, reason: `Invalid charDamageStat: ${stat}` };
    }
    cleanPayload.charDamageStat = stat;
    const rawAmt = rawPayload.amount !== undefined ? rawPayload.amount : rawPayload.charDamage;
    if (rawAmt !== undefined && rawAmt !== null && rawAmt !== "") {
      const n = Number(rawAmt);
      if (!Number.isFinite(n)) return { ok: false, reason: "Non-finite charDamage amount" };
      cleanPayload.amount = Math.max(0, Math.min(50, Math.round(n)));
    }
    if (rawPayload.charDamageFormula !== undefined && rawPayload.charDamageFormula !== null && rawPayload.charDamageFormula !== "") {
      const cdf = sanitizePsyFormulaOrNum(rawPayload.charDamageFormula, 0, 50);
      if (!cdf.ok) return cdf;
      cleanPayload.charDamageFormula = cdf.value;
    }
  } else if (kind === "condition") {
    if (rawPayload.skipResist) {
      const cardAllowsSkipResist = validMsg && Boolean(
        flagOf(message, "psy")?.skipResist || flagOf(message, "psySkipResist")
      );
      if (!requester.isGM && !cardAllowsSkipResist) {
        return { ok: false, reason: "Non-GM cannot set skipResist without authorized psy card" };
      }
      cleanPayload.skipResist = true;
    }

    const rawConds = Array.isArray(rawPayload.conditions)
      ? rawPayload.conditions
      : (rawPayload.condition ? [rawPayload.condition] : []);
    if (rawConds.length > 10) return { ok: false, reason: "Too many conditions (>10)" };
    const cleanConds = [];
    for (const cnd of rawConds) {
      if (!isPlainObject(cnd)) return { ok: false, reason: "Non-object condition entry" };
      const key = typeof cnd.key === "string" ? cnd.key.trim() : "";
      if (!key || !validCondSet.has(key)) {
        return { ok: false, reason: `Invalid condition key: ${cnd.key}` };
      }
      const roundsChk = sanitizePsyFormulaOrNum(cnd.rounds, 1, 50);
      if (!roundsChk.ok) return roundsChk;
      const levelChk = sanitizePsyFormulaOrNum(cnd.level, 1, 20);
      if (!levelChk.ok) return levelChk;
      const resistChar = typeof cnd.resistChar === "string" ? cnd.resistChar.trim().toLowerCase() : "";
      if (resistChar && !CHAR_KEYS.has(resistChar)) {
        return { ok: false, reason: `Invalid resistChar: ${resistChar}` };
      }
      const resistMod = cnd.resistMod != null ? Number(cnd.resistMod) : 0;
      if (!Number.isFinite(resistMod)) return { ok: false, reason: "Non-finite resistMod" };
      cleanConds.push({
        key,
        rounds: roundsChk.value,
        level: levelChk.value,
        resistChar,
        resistMod: Math.max(-60, Math.min(60, Math.round(resistMod))),
        note: String(cnd.note || "").slice(0, 200)
      });
    }
    cleanPayload.conditions = cleanConds;

    if (rawPayload.fatigueTarget !== undefined && rawPayload.fatigueTarget !== null && rawPayload.fatigueTarget !== "") {
      const f = sanitizePsyFormulaOrNum(rawPayload.fatigueTarget, 0, 20);
      if (!f.ok) return f;
      cleanPayload.fatigueTarget = f.value;
    }
    if (rawPayload.corTarget !== undefined && rawPayload.corTarget !== null && rawPayload.corTarget !== "") {
      const c = sanitizePsyFormulaOrNum(rawPayload.corTarget, 0, 20);
      if (!c.ok) return c;
      cleanPayload.corTarget = c.value;
    }
    const rawIns = rawPayload.insanityTarget !== undefined ? rawPayload.insanityTarget : rawPayload.insTarget;
    if (rawIns !== undefined && rawIns !== null && rawIns !== "") {
      const ins = sanitizePsyFormulaOrNum(rawIns, 0, 20);
      if (!ins.ok) return ins;
      cleanPayload.insanityTarget = ins.value;
    }
  } else if (kind === "techResource") {
    if (!requester.isGM && !ownsCaster && !ownsAllTargets && !validMsg) {
      return { ok: false, reason: "Caster ownership or valid cast card is required for techResource" };
    }
    if (rawPayload.cognitionGain !== undefined && rawPayload.cognitionGain !== null && rawPayload.cognitionGain !== "") {
      if (typeof rawPayload.cognitionGain === "string" && rawPayload.cognitionGain.trim().toLowerCase() === "all") {
        cleanPayload.cognitionGain = "all";
      } else {
        const cg = sanitizePsyFormulaOrNum(rawPayload.cognitionGain, 0, 20);
        if (!cg.ok) return cg;
        cleanPayload.cognitionGain = cg.value;
      }
    }
    if (rawPayload.energyGain !== undefined && rawPayload.energyGain !== null && rawPayload.energyGain !== "") {
      if (typeof rawPayload.energyGain === "string" && rawPayload.energyGain.trim().toLowerCase() === "all") {
        cleanPayload.energyGain = "all";
      } else {
        const eg = sanitizePsyFormulaOrNum(rawPayload.energyGain, 0, 20);
        if (!eg.ok) return eg;
        cleanPayload.energyGain = eg.value;
      }
    }
    if (!cleanPayload.cognitionGain && !cleanPayload.energyGain) {
      return { ok: false, reason: "Empty techResource gains" };
    }
  }

  return { ok: true, requester, kind, targetActorUuids, payload: cleanPayload };
}
