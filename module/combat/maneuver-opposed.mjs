// module/combat/maneuver-opposed.mjs
// ═════════════════════════════════════════════════════════════════════════════
//  Встречное разрешение боевых манёвров (Wave 4B, DoomBC):
//  Grapple, Knockdown, Disarm, Feint (+ consumeFeintBlock), Press, Shield Bash,
//  Overwatch (activateOverwatch / clearOverwatch / isOverwatchActive).
//  Слой L3 (module/combat/*): без импортов из sheets/ или apps/.
// ═════════════════════════════════════════════════════════════════════════════

import { SKILL_RANKS } from "../constants/characteristics.mjs";
import { resolveWeaponGrips } from "../constants/combat.mjs";
import { combatTraitTestMods } from "../constants/combat-traits-mechanics.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { NS, esc } from "../helpers/html.mjs";
import { evalTest, testOpts, testNotes } from "../helpers/test.mjs";
import { evaluateFatiguePenalty } from "../helpers/fatigue.mjs";
import { resolveTokenActor } from "../helpers/actor-resolve.mjs";
import { _degWord, actorItemsArray, chatMode, applyChatMode, formatSigned } from "../helpers/utils.mjs";
import { equippedWeapons, handWeaponIds } from "./hand-shield.mjs";

const RE_MAG_LOCK = /mag[\s-]*lock|magnetic\s*lock|weapon\s*chain|devotion\s*chain|магнитн[а-яё]*\s*зам|цеп[ьи]\s*преданн|прикован[а-яё]*\s*к\s*рук|темляк/i;
const RE_TWO_HANDED = /двуручн|two[\s-]*handed/i;

export const MANEUVER_OPPOSE_META = Object.freeze({
  grapple:    Object.freeze({ key: "grapple",    label: "Захват",      enLabel: "Grapple",     icon: "bolt",   color: "#d99b43", opposeLabel: "WS / Атлетика / Акробатика", btnLabel: "Сопротивляться Захвату (WS / Атл. / Акр.)" }),
  knockdown:  Object.freeze({ key: "knockdown",  label: "Повалить",    enLabel: "Knockdown",   icon: "warn",   color: "#9fb4ff", opposeLabel: "S / Ag",                     btnLabel: "Сопротивляться Сбиванию с ног (S / Ag)" }),
  disarm:     Object.freeze({ key: "disarm",     label: "Обезоружить", enLabel: "Disarm",      icon: "sword",  color: "#ffb84d", opposeLabel: "WS",                         btnLabel: "Сопротивляться Обезоруживанию (WS)" }),
  feint:      Object.freeze({ key: "feint",      label: "Финт",        enLabel: "Feint",       icon: "spark",  color: "#c9a8ff", opposeLabel: "WS",                         btnLabel: "Сопротивляться Финту (WS)" }),
  press:      Object.freeze({ key: "press",      label: "Давление",    enLabel: "Press",       icon: "run",    color: "#8fd0ff", opposeLabel: "WS / S",                     btnLabel: "Сопротивляться Давлению (WS / S)" }),
  shieldBash: Object.freeze({ key: "shieldBash", label: "Удар Щитом",  enLabel: "Shield Bash", icon: "shield", color: "#6fe6ff", opposeLabel: "S / Ag",                     btnLabel: "Сопротивляться Удару Щитом (S / Ag)" })
});

const MANEUVER_ALIASES = Object.freeze({
  grapple: "grapple", захват: "grapple", борьба: "grapple",
  knockdown: "knockdown", повалить: "knockdown", "сбить с ног": "knockdown",
  disarm: "disarm", обезоружить: "disarm",
  feint: "feint", финт: "feint",
  press: "press", давление: "press",
  shieldbash: "shieldBash", "shield-bash": "shieldBash", shield_bash: "shieldBash", "shield bash": "shieldBash", "удар щитом": "shieldBash"
});

const OVERWATCH_MODE_LABELS = Object.freeze({
  single: "Одиночный выстрел",
  semi: "Короткая очередь",
  full: "Длинная очередь",
  suppression: "Подавляющий огонь"
});

/** Нормализует ключ или русское/английское название боевого манёвра. */
export function normalizeManeuverKey(raw) {
  if (!raw) return "";
  const direct = String(raw).trim();
  if (MANEUVER_OPPOSE_META[direct]) return direct;
  return MANEUVER_ALIASES[direct.toLowerCase().replace(/\s+/g, " ")] || "";
}

function _getFlag(doc, key) {
  if (!doc) return undefined;
  return typeof doc.getFlag === "function" ? doc.getFlag(NS, key) : doc.flags?.[NS]?.[key];
}

async function _setFlag(doc, key, value) {
  if (!doc) return;
  if (typeof doc.setFlag === "function") return void (await doc.setFlag(NS, key, value));
  if (typeof doc.update === "function") return void (await doc.update({ [`flags.${NS}.${key}`]: value }));
  doc.flags ??= {};
  doc.flags[NS] ??= {};
  doc.flags[NS][key] = value;
}

async function _unsetFlag(doc, key) {
  if (!doc) return;
  if (typeof doc.unsetFlag === "function") return void (await doc.unsetFlag(NS, key));
  if (typeof doc.update === "function") return void (await doc.update({ [`flags.${NS}.-=${key}`]: null }));
  if (doc.flags?.[NS]) delete doc.flags[NS][key];
}

async function _updateDoc(doc, patch) {
  if (!doc || !patch || !Object.keys(patch).length) return;
  if (typeof doc.update === "function") return void (await doc.update(patch));
  for (const [pathKey, val] of Object.entries(patch)) {
    const parts = pathKey.split(".");
    let cur = doc;
    for (let i = 0; i < parts.length - 1; i++) {
      if (!cur[parts[i]] || typeof cur[parts[i]] !== "object") cur[parts[i]] = {};
      cur = cur[parts[i]];
    }
    const last = parts[parts.length - 1];
    if (last.startsWith("-=")) delete cur[last.slice(2)];
    else cur[last] = val;
  }
}

function _actorUuid(actor) {
  if (!actor) return "";
  if (typeof actor === "string") return actor.trim();
  return String(actor.token?.uuid || actor.document?.uuid || actor.uuid || (actor.id ? `Actor.${actor.id}` : "")).trim();
}

function _actorMatchKeys(ref) {
  const out = new Set();
  if (!ref) return out;
  if (typeof ref === "string") { if (ref.trim()) out.add(ref.trim()); return out; }
  for (const cand of [
    ref.token?.uuid, ref.document?.uuid, ref.uuid, ref.actor?.uuid,
    ref.id, ref.actor?.id, ref.id ? `Actor.${ref.id}` : "", ref.actor?.id ? `Actor.${ref.actor.id}` : ""
  ]) {
    const s = String(cand || "").trim();
    if (s) out.add(s);
  }
  return out;
}

function _currentRound(overrideRound = null) {
  if (overrideRound != null && Number.isFinite(Number(overrideRound))) return Math.max(0, Math.trunc(Number(overrideRound)));
  const r = Number(globalThis.game?.combat?.round);
  return Number.isFinite(r) && r > 0 ? Math.trunc(r) : 0;
}

function _charTotal(actor, charKey) {
  const ch = actor?.system?.characteristics?.[charKey];
  if (!ch) return 0;
  return (ch.total != null && Number.isFinite(Number(ch.total))) ? Number(ch.total) : (Number(ch.value ?? ch.base) || 0);
}

function _skillTotal(actor, skillKey, charKey) {
  const sk = actor?.system?.skills?.[skillKey];
  if (sk && sk.total != null && Number.isFinite(Number(sk.total))) return Number(sk.total);
  const rankBon = SKILL_RANKS[sk?.rank ?? "untrained"]?.bonus ?? -20;
  return _charTotal(actor, charKey) + rankBon + (Number(sk?.miscBonus ?? sk?.misc) || 0);
}

async function _rollD100(forcedRoll = null) {
  if (forcedRoll !== null && forcedRoll !== undefined && forcedRoll !== "") {
    const clamped = Math.max(1, Math.min(100, Math.trunc(Number(forcedRoll) || 1)));
    if (typeof globalThis.Roll === "function") {
      try { return { total: clamped, rollObj: await new globalThis.Roll(String(clamped)).evaluate() }; }
      catch { return { total: clamped, rollObj: null }; }
    }
    return { total: clamped, rollObj: null };
  }
  if (typeof globalThis.Roll === "function") {
    const r = await new globalThis.Roll("1d100").evaluate();
    return { total: r.total, rollObj: r };
  }
  return { total: Math.floor(Math.random() * 100) + 1, rollObj: null };
}

async function _postChat(actor, content, rolls = [], extraFlags = null) {
  if (typeof globalThis.ChatMessage?.create !== "function") return null;
  const speaker = typeof globalThis.ChatMessage.getSpeaker === "function"
    ? globalThis.ChatMessage.getSpeaker({ actor })
    : { alias: actor?.name || "" };
  const mode = typeof globalThis.game !== "undefined" ? chatMode() : "public";
  const base = {
    speaker,
    content,
    ...(rolls.length ? { rolls } : {}),
    ...(globalThis.CONFIG?.sounds?.dice ? { sound: globalThis.CONFIG.sounds.dice } : {})
  };
  const msgData = applyChatMode(base, mode);
  if (extraFlags) {
    msgData.flags = { ...(msgData.flags || {}), [NS]: { ...(msgData.flags?.[NS] || {}), ...extraFlags } };
  }
  return await globalThis.ChatMessage.create(msgData);
}

function _resolveActorByUuid(uuid) {
  const u = String(uuid || "").trim();
  if (!u) return null;
  return resolveTokenActor({ tokenUuid: u.includes(".Token.") ? u : "", actorUuid: u });
}

function _pickPrimaryWeapon(actor) {
  const eq = equippedWeapons(actor);
  if (!eq.length) return null;
  const { mainId, offId } = handWeaponIds(actor);
  return eq.find(w => w.id === mainId) || eq.find(w => w.id === offId) || eq[0] || null;
}

function _inspectDisarmWeapon(actor, weapon) {
  if (!weapon) return { magneticLocked: false, isTwoHanded: false, notes: [] };
  const sys = weapon.system || {};
  const grips = resolveWeaponGrips(weapon);
  const activeGrip = _getFlag(weapon, "hudGrip") || grips[0] || "";
  const combinedText = `${weapon.name || ""} ${sys.special || ""} ${sys.description || ""}`;
  const modHasMagLock = actorItemsArray(actor)
    .filter(m => m?.type === "weaponMod" && m.system?.installedOn === (weapon.id ?? weapon._id))
    .some(m => Boolean(m.system?.magLock || m.system?.effects?.magLock) || RE_MAG_LOCK.test(`${m.name || ""} ${m.system?.description || ""}`));
  const magneticLocked = Boolean(sys.magLock || modHasMagLock || activeGrip === "П" || activeGrip === "П+Л" || RE_MAG_LOCK.test(combinedText));
  const isTwoHanded = activeGrip === "2р" || (!activeGrip && grips[0] === "2р") || RE_TWO_HANDED.test(combinedText);
  const notes = [];
  if (magneticLocked) notes.push("Оружие защищено магнитным замком / креплением предплечья — выбить его из рук невозможно.");
  if (isTwoHanded) notes.push("Двуручное оружие (2р): сложнее выбить (ГМ может дать +10 защитнику или оставить оружие у ног).");
  return { magneticLocked, isTwoHanded, notes };
}

function _selectDefenderStat(defender, maneuver, opposeMode = "") {
  const mode = String(opposeMode || "").trim().toLowerCase();
  const cands = {
    ws:         () => ({ statKey: "ws",         charKey: "ws", baseVal: _charTotal(defender, "ws"),                label: "WS" }),
    s:          () => ({ statKey: "s",          charKey: "s",  baseVal: _charTotal(defender, "s"),                 label: "Сила (S)" }),
    ag:         () => ({ statKey: "ag",         charKey: "ag", baseVal: _charTotal(defender, "ag"),                label: "Ловкость (Ag)" }),
    athletics:  () => ({ statKey: "athletics",  charKey: "s",  baseVal: _skillTotal(defender, "athletics", "s"),   label: "Атлетика (S)" }),
    acrobatics: () => ({ statKey: "acrobatics", charKey: "ag", baseVal: _skillTotal(defender, "acrobatics", "ag"), label: "Акробатика (Ag)" })
  };
  if (maneuver === "grapple") {
    if (mode === "ws" || mode === "athletics" || mode === "acrobatics") return cands[mode]();
    return [cands.athletics(), cands.acrobatics(), cands.ws()].sort((a, b) => b.baseVal - a.baseVal)[0];
  }
  if (maneuver === "knockdown" || maneuver === "shieldBash") {
    if (mode === "s" || mode === "ag" || mode === "athletics" || mode === "acrobatics") return cands[mode]();
    const sOpt = cands.s(), agOpt = cands.ag();
    return agOpt.baseVal > sOpt.baseVal ? agOpt : sOpt;
  }
  if (maneuver === "press") {
    if (mode === "ws" || mode === "s") return cands[mode]();
    const wsOpt = cands.ws(), sOpt = cands.s();
    return sOpt.baseVal > wsOpt.baseVal ? sOpt : wsOpt;
  }
  return cands.ws();
}

function _sturdyBonusForManeuver(defender, maneuver) {
  if (maneuver !== "grapple" && maneuver !== "knockdown" && maneuver !== "shieldBash" && maneuver !== "press") {
    return { mod: 0, label: "" };
  }
  const mods = combatTraitTestMods(defender, { charKey: "s" });
  if (maneuver === "grapple") {
    const hit = mods.find(m => m.key === "ct#sturdy#grapple");
    return hit ? { mod: Number(hit.mod) || 20, label: hit.talent || "Устойчивый (Sturdy)" } : { mod: 0, label: "" };
  }
  const kd = mods.find(m => m.key === "ct#sturdy#knockdown");
  if (kd) return { mod: Number(kd.mod) || 30, label: kd.talent || "Устойчивый (Sturdy)" };
  if (maneuver === "shieldBash") {
    const gr = mods.find(m => m.key === "ct#sturdy#grapple");
    if (gr) return { mod: Number(gr.mod) || 20, label: gr.talent || "Устойчивый (Sturdy)" };
  }
  return { mod: 0, label: "" };
}

/**
 * Генерирует безопасную интерактивную кнопку встречного броска `.wh-maneuver-oppose-btn`
 * для карточек манёвров (`grapple`, `knockdown`, `disarm`, `feint`, `press`, `shieldBash`).
 */
export function buildManeuverOpposeButton({
  maneuver = "",
  attackerUuid = "",
  attackerDeg = 1,
  attackerRoll = 0,
  attackerThreshold = 0,
  targetUuid = "",
  weaponId = "",
  attackerSuccess = true
} = {}) {
  const key = normalizeManeuverKey(maneuver);
  const meta = MANEUVER_OPPOSE_META[key];
  if (!meta) return "";
  const degNum = Math.max(0, Math.trunc(Number(attackerDeg) || 0));
  const rollNum = Math.max(0, Math.trunc(Number(attackerRoll) || 0));
  const thrNum = Math.trunc(Number(attackerThreshold) || 0);
  return `<div class="roll-defense-section roll-maneuver-oppose-wrap">`
    + `<button type="button" class="wh-maneuver-oppose-btn"`
    + ` data-maneuver="${esc(key)}" data-attacker-uuid="${esc(attackerUuid || "")}"`
    + ` data-attacker-deg="${degNum}" data-attacker-roll="${rollNum}"`
    + ` data-target-uuid="${esc(targetUuid || "")}" data-weapon-id="${esc(weaponId || "")}"`
    + ` data-attacker-threshold="${thrNum}" data-attacker-success="${attackerSuccess ? "1" : "0"}">`
    + `${rollIcon(meta.icon, meta.color)}${esc(meta.btnLabel)}</button></div>`;
}

/**
 * Разрешает встречный тест боевого манёвра и применяет эффекты к защитнику и атакующему.
 * Поддерживает: `grapple`, `knockdown`, `disarm`, `feint`, `press`, `shieldBash`.
 */
export async function resolveManeuverOpposed(dataset = {}, {
  defenderActor = null,
  attackerActor = null,
  forcedRoll = null,
  opposeMode = "",
  extraMod = 0,
  round = null,
  silent = false
} = {}) {
  const ds = dataset || {};
  const maneuver = normalizeManeuverKey(ds.maneuver);
  const meta = MANEUVER_OPPOSE_META[maneuver];
  if (!meta) return { ok: false, reason: "unknown-maneuver" };

  const attacker = attackerActor || _resolveActorByUuid(ds.attackerUuid);
  const defender = defenderActor
    || _resolveActorByUuid(ds.targetUuid)
    || globalThis.canvas?.tokens?.controlled?.[0]?.actor
    || [...(globalThis.game?.user?.targets ?? [])][0]?.actor
    || null;
  if (!defender) {
    globalThis.ui?.notifications?.warn?.("⚠️ Выберите токен защищающегося для встречного броска манёвра.");
    return { ok: false, reason: "no-defender", maneuver };
  }
  if (globalThis.game?.user && defender.isOwner === false && !globalThis.game.user.isGM) {
    globalThis.ui?.notifications?.warn?.(`Нет прав совершать встречный бросок за «${defender.name}».`);
    return { ok: false, reason: "not-owner", maneuver };
  }

  const stat = _selectDefenderStat(defender, maneuver, opposeMode || ds.opposeMode || "");
  const modParts = [];
  let totalMod = 0;

  const fatEval = evaluateFatiguePenalty(defender, stat.charKey);
  if (fatEval.penalty !== 0) { totalMod += fatEval.penalty; modParts.push(`усталость ${formatSigned(fatEval.penalty)}`); }
  if (stat.charKey === "ws" && defender.system?.conditions?.prone) { totalMod -= 20; modParts.push("лежит −20"); }

  const sturdy = _sturdyBonusForManeuver(defender, maneuver);
  if (sturdy.mod !== 0) { totalMod += sturdy.mod; modParts.push(`${sturdy.label} ${formatSigned(sturdy.mod)}`); }

  const manualMod = (Number(extraMod) || 0) + (Number(ds.extraMod) || 0);
  if (manualMod !== 0) { totalMod += manualMod; modParts.push(`мод. ${formatSigned(manualMod)}`); }

  const threshold = stat.baseVal + totalMod;
  const rollRes = await _rollD100(forcedRoll ?? ds.forcedRoll);
  const defTest = evalTest(rollRes.total, threshold, testOpts(defender, stat.charKey));
  const defSigned = defTest.success ? defTest.deg : -defTest.deg;
  const defDeg = defTest.success ? defTest.deg : 0;

  const rawAtkDeg = Number(ds.attackerDeg);
  const atkSuccess = ds.attackerSuccess !== "0" && ds.attackerSuccess !== false && (Number.isFinite(rawAtkDeg) ? rawAtkDeg > 0 : true);
  const atkDeg = Math.max(1, Math.trunc(Math.abs(Number.isFinite(rawAtkDeg) && rawAtkDeg !== 0 ? rawAtkDeg : 1)));
  const atkRoll = Math.max(0, Math.trunc(Number(ds.attackerRoll) || 0));
  const atkSigned = atkSuccess ? atkDeg : -atkDeg;
  const rawAtkThr = ds.attackerThreshold;
  const atkThreshold = (rawAtkThr !== undefined && rawAtkThr !== null && String(rawAtkThr).trim() !== ""
    && Number.isFinite(Number(rawAtkThr)) && Number(rawAtkThr) > 0)
    ? Number(rawAtkThr)
    : null;

  let attackerWins;
  if (!atkSuccess) {
    attackerWins = false;
  } else if (!defTest.success) {
    attackerWins = true;
  } else if (atkDeg !== defTest.deg) {
    attackerWins = atkDeg > defTest.deg;
  } else {
    attackerWins = atkThreshold !== null ? (atkThreshold >= threshold) : true;
  }
  const dosDelta = attackerWins ? Math.max(0, atkSigned - defSigned) : 0;
  const defenderMargin = !attackerWins ? Math.max(0, defSigned - atkSigned) : 0;

  const atkUuid = _actorUuid(attacker) || String(ds.attackerUuid || "").trim();
  const defUuid = _actorUuid(defender) || String(ds.targetUuid || "").trim();
  const curRound = _currentRound(round);
  const notes = [];
  const effects = {};

  if (maneuver === "grapple") {
    if (attackerWins) {
      await _updateDoc(defender, { "system.conditions.grappled": true });
      const by = atkUuid || attacker?.name || "unknown";
      await _setFlag(defender, "grappledBy", by);
      if (attacker && defUuid) await _setFlag(attacker, "grappledTarget", defUuid);
      Object.assign(effects, { grappled: true, grappledBy: by, grappledTarget: defUuid });
      notes.push("Цель схвачена (В Захвате): нельзя двигаться, −20 к действиям вне Борьбы; вырваться — встречный S/A.");
    } else {
      if (defender.system?.conditions?.grappled && (!atkUuid || _getFlag(defender, "grappledBy") === atkUuid)) {
        await _updateDoc(defender, { "system.conditions.grappled": false });
        await _unsetFlag(defender, "grappledBy");
        if (attacker) await _unsetFlag(attacker, "grappledTarget");
      }
      effects.escaped = true;
      notes.push("Защитник вырывается из захвата!");
    }
  } else if (maneuver === "knockdown") {
    effects.prone = attackerWins;
    if (attackerWins) {
      await _updateDoc(defender, { "system.conditions.prone": true });
      notes.push("Цель сбита с ног (Повален).");
      if (dosDelta >= 2) {
        effects.extraFatigue = true;
        notes.push(`Победа с перевесом ${dosDelta} СУ (≥2): по правилам DoomBC цель дополнительно получает +1 Усталости (или кратковременное Оглушение).`);
      }
    } else {
      notes.push("Защитник удержался на ногах!");
    }
  } else if (maneuver === "disarm") {
    const reqWeaponId = String(ds.weaponId || "").trim();
    const primaryWeapon = (reqWeaponId
      ? actorItemsArray(defender).find(i => i?.type === "weapon" && (i.id === reqWeaponId || i._id === reqWeaponId))
      : null) || _pickPrimaryWeapon(defender);
    const inspect = _inspectDisarmWeapon(defender, primaryWeapon);
    notes.push(...inspect.notes);
    Object.assign(effects, { magneticLocked: inspect.magneticLocked, isTwoHanded: inspect.isTwoHanded, disarmed: false });
    if (attackerWins) {
      if (!primaryWeapon) {
        notes.push("У цели нет экипированного оружия для обезоруживания.");
      } else if (inspect.magneticLocked) {
        Object.assign(effects, { weaponId: primaryWeapon.id, weaponName: primaryWeapon.name });
      } else {
        await _updateDoc(primaryWeapon, { "system.equipped": false });
        Object.assign(effects, { disarmed: true, weaponId: primaryWeapon.id, weaponName: primaryWeapon.name, canSnatch: dosDelta >= 3 });
        notes.push(dosDelta >= 3
          ? `Оружие «${primaryWeapon.name}» выбито (перевес ${dosDelta} ≥ 3 СУ — атакующий может сразу перехватить его в свободную руку)!`
          : `Оружие «${primaryWeapon.name}» выбито из рук (снято с экипировки, отлетает на 1d5 м).`);
      }
    } else {
      notes.push("Защитник удержал оружие в руках!");
    }
  } else if (maneuver === "feint") {
    if (attackerWins) {
      const feintData = {
        attackerUuid: atkUuid,
        attackerActorUuid: attacker?.uuid || "",
        attackerId: attacker?.id || "",
        attackerName: attacker?.name || "",
        round: curRound,
        expiresRound: curRound > 0 ? curRound + 1 : 0
      };
      await _setFlag(defender, "feintedAgainst", feintData);
      effects.feintedAgainst = feintData;
      notes.push("Финт успешен: цель не сможет использовать Уклонение или Парирование против следующей атаки этого противника!");
    } else {
      effects.feintedAgainst = null;
      notes.push("Защитник разгадал финт!");
    }
  } else if (maneuver === "press") {
    if (attackerWins) {
      const pushDistance = 1 + dosDelta;
      const bonusData = { active: true, bonus: 10, targetUuid: defUuid, pushDistance, round: curRound };
      if (attacker) await _setFlag(attacker, "pressedBonus", bonusData);
      Object.assign(effects, { pushDistance, pressedBonus: bonusData });
      notes.push(`Цель оттеснена на ${pushDistance} м! Атакующий получает позиционное преимущество (+10).`);
    } else {
      Object.assign(effects, { pushDistance: 0, pressedBonus: null });
      notes.push("Защитник удержал позицию!");
    }
  } else if (maneuver === "shieldBash") {
    if (attackerWins) {
      const patch = { "system.conditions.prone": true };
      effects.prone = true;
      if (dosDelta >= 3) {
        const curStun = Math.max(0, Math.trunc(Number(defender.system?.conditions?.stunnedRounds) || 0));
        patch["system.conditions.stunned"] = true;
        patch["system.conditions.stunnedRounds"] = Math.max(1, curStun);
        Object.assign(effects, { stunned: true, stunnedRounds: patch["system.conditions.stunnedRounds"] });
        notes.push(`Мощный удар щитом (перевес ${dosDelta} ≥ 3 СУ): цель Повалена и Оглушена на 1 раунд!`);
      } else {
        effects.stunned = false;
        notes.push("Удар щитом сбивает цель с ног (Повален)!");
      }
      await _updateDoc(defender, patch);
    } else {
      Object.assign(effects, { prone: false, stunned: false });
      notes.push("Защитник выдержал удар щитом!");
    }
  }

  const atkLabel = attacker?.name || "Атакующий";
  const defLabel = defender.name || "Защитник";
  const verdictHtml = attackerWins
    ? `<span class="roll-failure">${esc(atkLabel)} побеждает в манёвре «${esc(meta.label)}»${dosDelta > 0 ? ` (перевес ${dosDelta} ${_degWord(dosDelta)})` : " (равенство в пользу атакующего)"}</span>`
    : `<span class="roll-success">${esc(defLabel)} успешно сопротивляется (${defenderMargin > 0 ? `${defenderMargin} ${_degWord(defenderMargin)}` : "отпор"})</span>`;
  const modLine = modParts.length ? ` (${modParts.map(esc).join(", ")})` : "";
  const notesHtml = notes.map(n => `<div class="roll-threshold" style="font-size:0.85em;">${esc(n)}</div>`).join("");

  const chatHtml = `<div class="wh-roll-result">`
    + `<div class="roll-header">${rollIcon(meta.icon, meta.color)}Встречный тест: ${esc(meta.label)} — ${esc(defLabel)}</div>`
    + `<div class="roll-threshold">${esc(stat.label)}: <b>${stat.baseVal}</b>${modLine} → Порог: <b>${threshold}</b></div>`
    + `<div class="roll-dice">Бросок защитника: <b>${rollRes.total}</b> (${defTest.success ? `успех, ${defTest.deg} ${_degWord(defTest.deg)}` : `провал, ${defTest.deg} ${_degWord(defTest.deg)}`})`
    + ` · Атакующий: ${atkSuccess ? `${atkDeg} ${_degWord(atkDeg)}` : "провал"}${atkRoll ? ` (бросок ${atkRoll})` : ""}</div>`
    + `<div class="roll-outcome">${verdictHtml}${testNotes(defTest)}</div>`
    + `${notesHtml}</div>`;

  if (!silent) {
    await _postChat(defender, chatHtml, rollRes.rollObj ? [rollRes.rollObj] : [], {
      maneuverOpposed: { maneuver, attackerUuid: atkUuid, defenderUuid: defUuid, attackerWins, dosDelta }
    });
  }

  return {
    ok: true, maneuver, attackerWins, attackerSuccess: atkSuccess, attackerDeg: atkDeg, attackerRoll: atkRoll,
    defenderRoll: rollRes.total, defenderTest: defTest, defenderDeg: defDeg, defenderSigned: defSigned,
    dosDelta, defenderMargin, threshold, baseVal: stat.baseVal, totalMod, sturdyBonus: sturdy.mod,
    statKey: stat.statKey, statLabel: stat.label, charKey: stat.charKey, notes, effects, chatHtml
  };
}

function _inspectFeintFlag(defender, attacker, { round = null, matchAny = false, messageId = "" } = {}) {
  const flag = _getFlag(defender, "feintedAgainst");
  if (!flag || typeof flag !== "object" || !flag.attackerUuid) return { status: "none", flag: null };
  const curRound = _currentRound(round);
  if (curRound > 0 && Number(flag.expiresRound) > 0 && curRound > Number(flag.expiresRound)) {
    return { status: "expired", flag };
  }
  const msgId = String(messageId || "").trim();
  const consumedMsgId = String(flag.consumedOnMessageId || "").trim();
  if (consumedMsgId && (!msgId || consumedMsgId !== msgId)) {
    return { status: "consumed", flag };
  }
  if (matchAny) return { status: "match", flag };
  const atkKeys = _actorMatchKeys(attacker);
  if (!atkKeys.size) return { status: "no-attacker", flag };
  const stored = [flag.attackerUuid, flag.attackerActorUuid, flag.attackerId].map(s => String(s || "").trim()).filter(Boolean);
  return stored.some(k => atkKeys.has(k)) ? { status: "match", flag } : { status: "other", flag };
}

/** Неразрушающая проверка активной блокировки Финта на защитнике против конкретного атакующего. */
export function hasFeintBlock(defender, attacker = null, opts = {}) {
  return _inspectFeintFlag(defender, attacker, opts).status === "match";
}

/**
 * Проверяет и одноразово расходует эффект Финта (`flags.warhammer-dbc.feintedAgainst`),
 * блокирующий Уклонение/Парирование защитника против следующей атаки этого противника.
 * При переданном `messageId` блокировка сохраняется для обеих кнопок (Dodge и Parry) одной и той же карточки атаки
 * и снимается при переходе к следующей отдельной атаке.
 */
export async function consumeFeintBlock(defender, attacker = null, opts = {}) {
  const { status, flag } = _inspectFeintFlag(defender, attacker, opts);
  if (status === "expired") {
    await _unsetFlag(defender, "feintedAgainst");
    return { blocked: false, consumed: false, expired: true, reason: "" };
  }
  if (status === "consumed") {
    await _unsetFlag(defender, "feintedAgainst");
    return { blocked: false, consumed: false, alreadyConsumed: true, reason: "" };
  }
  if (status === "other") return { blocked: false, consumed: false, otherAttacker: true, reason: "" };
  if (status !== "match") return { blocked: false, consumed: false, reason: "" };
  const msgId = String(opts?.messageId || "").trim();
  const sameMsg = Boolean(msgId && flag.consumedOnMessageId === msgId);
  if (msgId) {
    if (!sameMsg) {
      await _setFlag(defender, "feintedAgainst", { ...flag, consumedOnMessageId: msgId });
    }
  } else {
    await _unsetFlag(defender, "feintedAgainst");
  }
  const atkNote = flag.attackerName ? ` (${flag.attackerName})` : "";
  return {
    blocked: true,
    consumed: !sameMsg,
    attackerUuid: flag.attackerUuid,
    attackerName: flag.attackerName || "",
    round: Number(flag.round) || 0,
    expiresRound: Number(flag.expiresRound) || 0,
    ...(msgId ? { consumedOnMessageId: msgId } : {}),
    reason: `Финт${atkNote}: цель не может использовать Уклонение и Парирование против этой атаки.`
  };
}

/** Активирует Дозор (Overwatch): взводит `flags.warhammer-dbc.overwatch` до выстрела или следующего Хода. */
export async function activateOverwatch(actor, { weaponId = "", mode = "single", coneAngle = 45, round = null, silent = false } = {}) {
  if (!actor) return { ok: false, reason: "no-actor" };
  let weapon = weaponId ? actorItemsArray(actor).find(i => i?.id === weaponId || i?._id === weaponId) : null;
  if (!weapon && !weaponId) {
    const eq = equippedWeapons(actor).filter(w => w.system?.weaponClass && w.system.weaponClass !== "melee");
    const { mainId, offId } = handWeaponIds(actor);
    weapon = eq.find(w => w.id === mainId) || eq.find(w => w.id === offId) || eq[0] || null;
  }
  const effMode = OVERWATCH_MODE_LABELS[mode] ? mode : "single";
  const curRound = _currentRound(round);
  const weaponName = String(weapon?.name || "").trim();
  const payload = {
    active: true,
    weaponId: String(weapon?.id || weaponId || "").trim(),
    weaponName,
    mode: effMode,
    coneAngle: Math.max(15, Math.min(180, Math.trunc(Number(coneAngle) || 45))),
    round: curRound
  };
  await _setFlag(actor, "overwatch", payload);

  const modeLabel = OVERWATCH_MODE_LABELS[effMode] || effMode;
  const chatHtml = `<div class="wh-roll-result">`
    + `<div class="roll-header">${rollIcon("target", "#6fe6ff")}Дозор (Overwatch) — ${esc(actor.name || "Стрелок")}</div>`
    + `<div class="roll-threshold">${weaponName ? `Оружие: <b>${esc(weaponName)}</b> · ` : ""}Режим: <b>${esc(modeLabel)}</b> · Сектор: <b>${payload.coneAngle}°</b>${curRound ? ` · Раунд ${curRound}` : ""}</div>`
    + `<div class="roll-outcome"><span class="roll-success">Сектор взят под прицел</span> — готов реакционный выстрел по первому противнику в зоне (снимается после выстрела или в начале следующего Хода).</div>`
    + `</div>`;
  if (!silent) await _postChat(actor, chatHtml, [], { overwatchArmed: payload });
  return { ok: true, overwatch: payload, weapon, chatHtml };
}

/** Снимает активный Дозор (Overwatch) с актора. */
export async function clearOverwatch(actor) {
  if (!actor) return { ok: false, cleared: false };
  const wasActive = isOverwatchActive(actor);
  await _unsetFlag(actor, "overwatch");
  return { ok: true, cleared: wasActive };
}

/** Возвращает true, если у актора активен Дозор (Overwatch). */
export function isOverwatchActive(actor) {
  const ow = _getFlag(actor, "overwatch");
  return Boolean(ow && typeof ow === "object" && ow.active === true);
}

/** Возвращает текущее состояние Дозора (или null, если не активен). */
export function getOverwatchState(actor) {
  const ow = _getFlag(actor, "overwatch");
  return (ow && typeof ow === "object" && ow.active === true) ? { ...ow } : null;
}
