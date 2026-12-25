// module/combat/techniques.mjs
// Боевые приёмы и встречные манёвры (Захват, Повалить, Обезоружить, Финт, Давление, Дозор, Удар Щитом).

import { GRIPS, MELEE_STANCES, gripEffects, resolveWeaponGrips } from "../constants/combat.mjs";
import { CHARACTERISTICS } from "../constants/characteristics.mjs";
import { qualityEffects } from "../constants/quality.mjs";
import { evaluateFatiguePenalty } from "../helpers/fatigue.mjs";
import { getModEffects } from "./weapon-mods.mjs";
import { equippedWeapons, handWeaponIds, isHandShield } from "./hand-shield.mjs";
import { _degWord, actorItemsArray, chatMode, applyChatMode } from "../helpers/utils.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { evalTest, testOpts, testNotes } from "../helpers/test.mjs";
import { NS, esc } from "../helpers/html.mjs";
import { WhDialog as Dialog } from "../helpers/dialog.mjs";
import {
  MANEUVER_OPPOSE_META,
  normalizeManeuverKey,
  buildManeuverOpposeButton,
  activateOverwatch
} from "./maneuver-opposed.mjs";

export const EXTRA_COMBAT_TECHNIQUES = Object.freeze({
  overwatch: Object.freeze({
    key: "overwatch",
    label: "Дозор",
    enLabel: "Overwatch",
    action: "Полное действие",
    modLabel: "BS +0 (сектор)",
    isRanged: true,
    note: "Полное действие: стрелок берёт под прицел сектор (конус 45°) и получает реакционный выстрел по первому противнику в зоне. Снимается при срабатывании или в начале следующего Хода.",
    chatNote: "🎯 Дозор активен: реакционный выстрел по сектору (снимается при выстреле или в начале следующего Хода)"
  }),
  shieldBash: Object.freeze({
    key: "shieldBash",
    label: "Удар Щитом",
    enLabel: "Shield Bash",
    action: "Полудействие",
    modLabel: "WS / S vs S / Ag",
    requiresShield: true,
    note: "Требует экипированный ручной щит. Удар щитом (WS или S) наносит урон 1d5 + S.b (I) и провоцирует встречный тест S / Ag против Повалить (3+ СУ — Оглушён на 1 раунд).",
    chatNote: "🛡️ Удар Щитом: урон 1d5+S.b (I) + встречный тест S/Ag → Повален (3+ СУ: Оглушён 1 р.)"
  })
});

/** Определяет канонический ключ манёвра по описанию приёма (`MELEE_TECHNIQUES` / `EXTRA_COMBAT_TECHNIQUES`). */
export function detectManeuverKey(techDef) {
  if (!techDef) return "";
  if (typeof techDef === "string") {
    const low = techDef.trim().toLowerCase();
    if (low === "overwatch" || low === "дозор") return "overwatch";
    return normalizeManeuverKey(techDef);
  }
  for (const field of [techDef.key, techDef.maneuver, techDef.enLabel, techDef.label]) {
    if (!field) continue;
    const low = String(field).trim().toLowerCase();
    if (low === "overwatch" || low === "дозор") return "overwatch";
    const norm = normalizeManeuverKey(field);
    if (norm) return norm;
  }
  return "";
}

/** Находит экипированный ручной щит актора (с приоритетом переданного предмета и активных рук). */
export function findEquippedHandShield(actor, preferredWeapon = null) {
  if (preferredWeapon && isHandShield(preferredWeapon) && preferredWeapon.system?.equipped) {
    return preferredWeapon;
  }
  const shields = equippedWeapons(actor).filter(isHandShield);
  if (!shields.length) return null;
  const { mainId, offId } = handWeaponIds(actor);
  return shields.find(w => w.id === offId)
    || shields.find(w => w.id === mainId)
    || shields[0]
    || null;
}

function _equippedRangedWeapons(actor) {
  return equippedWeapons(actor).filter(w => {
    const cls = String(w.system?.weaponClass || "").toLowerCase();
    return cls && cls !== "melee";
  });
}

function _actorUuid(actor) {
  if (!actor) return "";
  return String(actor.token?.uuid || actor.document?.uuid || actor.uuid || (actor.id ? `Actor.${actor.id}` : "")).trim();
}

function _firstTargetUuid() {
  const targets = [...(globalThis.game?.user?.targets ?? [])];
  const t = targets[0];
  if (!t) return "";
  return String(t.document?.uuid || t.uuid || t.actor?.uuid || "").trim();
}

function _charTotal(actor, charKey) {
  const ch = actor?.system?.characteristics?.[charKey];
  if (!ch) return 0;
  if (ch.total != null && Number.isFinite(Number(ch.total))) return Number(ch.total);
  return Number(ch.value ?? ch.base) || 0;
}

function _charBonus(actor, charKey) {
  const ch = actor?.system?.characteristics?.[charKey];
  if (!ch) return 0;
  if (ch.bonus != null && Number.isFinite(Number(ch.bonus))) return Number(ch.bonus);
  return Math.floor(_charTotal(actor, charKey) / 10);
}

function _defaultMeleeWeapon(actor) {
  const { mainId, offId } = handWeaponIds(actor);
  const melee = actorItemsArray(actor).filter(
    i => i.type === "weapon" && i.system?.equipped
      && (i.system.weaponClass === "melee" || (i.system.weaponClass === "thrown" && i.system.weaponType !== "grenade"))
  );
  return melee.find(w => w.id === mainId) || melee.find(w => w.id === offId) || melee[0] || null;
}

function _computeAutoForChar(actor, charKey, maneuverKey, weapon) {
  const notes = [];
  let mod = 0;
  const isKnock = maneuverKey === "knockdown";
  const isFeint = maneuverKey === "feint";
  const isDisarm = maneuverKey === "disarm";

  const fatEval = evaluateFatiguePenalty(actor, charKey);
  if (fatEval.penalty !== 0) {
    mod += fatEval.penalty;
    notes.push(`усталость ${fatEval.penalty >= 0 ? "+" : "−"}${Math.abs(fatEval.penalty)}`);
  }
  const stance = actor.system?.meleeStance || "standard";
  if (charKey === "ws") {
    const stWs = MELEE_STANCES[stance]?.wsBonus ?? 0;
    if (stWs) { mod += stWs; notes.push(`стойка ${stWs > 0 ? "+" : ""}${stWs}`); }
    if (actor.system?.conditions?.prone) { mod -= 20; notes.push("лежит −20"); }
  } else if (charKey === "s" && stance === "springing") {
    mod -= 10; notes.push("Пружинящая стойка −10");
  }
  if (weapon) {
    const grips = resolveWeaponGrips(weapon);
    const prim = grips[0] || "";
    const gripKey = weapon.getFlag?.(NS, "hudGrip") || weapon.flags?.[NS]?.hudGrip || prim;
    const isSec = !!prim && gripKey !== prim;
    const gDef = GRIPS[gripKey] ? gripEffects(gripKey, isSec) : null;
    if (charKey === "ws") {
      const qMod = qualityEffects(weapon).auto.testMod || 0;
      const mMod = getModEffects(actor, weapon).attackMod || 0;
      const wBon = (Number(weapon.system?.attackBonus) || 0) + qMod + mMod;
      if (wBon) { mod += wBon; notes.push(`оружие ${wBon > 0 ? "+" : ""}${wBon}`); }
      if (isFeint && gripKey === "Об") {
        mod += 10; notes.push("Обратный хват (Финт) +10");
      } else if (gDef?.ws) {
        mod += gDef.ws; notes.push(`хват ${gDef.ws > 0 ? "+" : ""}${gDef.ws}`);
      }
      if (isDisarm && /whip|flail|кнут|цеп|кистен|плёт/i.test(`${weapon.name || ""} ${weapon.system?.weaponType || ""}`)) {
        mod += 10; notes.push("кнут/кистень +10");
      }
    } else if (isKnock && charKey === "s" && gripKey === "2р" && isSec) {
      mod += 10; notes.push("хват 2р (вторичный) +10");
    }
  }
  return { mod, notes };
}

async function _evalRoll(formula, forcedValue = null) {
  if (forcedValue !== null && forcedValue !== undefined && forcedValue !== "") {
    const val = Math.trunc(Number(forcedValue) || 0);
    if (typeof globalThis.Roll === "function") {
      try {
        const r = await new globalThis.Roll(String(val)).evaluate();
        return { total: val, rollObj: r };
      } catch {
        return { total: val, rollObj: null };
      }
    }
    return { total: val, rollObj: null };
  }
  if (typeof globalThis.Roll === "function") {
    const r = await new globalThis.Roll(formula).evaluate();
    return { total: r.total, rollObj: r };
  }
  const m = String(formula).match(/^\s*(\d+)d(\d+)(?:\s*([+-])\s*(\d+))?\s*$/i);
  if (m) {
    const cnt = Number(m[1]) || 1;
    const sides = Number(m[2]) || 10;
    const sign = m[3] === "-" ? -1 : 1;
    const flat = Number(m[4]) || 0;
    let total = 0;
    for (let i = 0; i < cnt; i++) total += Math.floor(Math.random() * sides) + 1;
    return { total: total + sign * flat, rollObj: null };
  }
  return { total: Math.floor(Math.random() * 100) + 1, rollObj: null };
}

async function _postTechniqueChat(actor, content, rolls = [], extraFlags = null) {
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

/**
 * Собирает безопасную HTML-карточку манёвра с интерактивной кнопкой `.wh-maneuver-oppose-btn`
 * для `Grapple`, `Knockdown`, `Disarm`, `Feint`, `Press` и `Shield Bash`.
 */
export function buildManeuverCardHtml({
  actor,
  techDef,
  maneuverKey = "",
  weapon = null,
  srcLabel = "",
  baseVal = 0,
  mod = 0,
  threshold = 0,
  rollTotal = 0,
  testResult,
  targetUuid = "",
  damageInfo = null,
  extraNotes = []
} = {}) {
  const hit = Boolean(testResult?.success);
  const deg = Number(testResult?.deg) || 0;
  const outcome = hit
    ? `<span class="roll-success">Успех — ${deg} ${_degWord(deg)}</span>`
    : `<span class="roll-failure">Провал — ${deg} ${_degWord(deg)}</span>`;
  const modStr = mod !== 0 ? ` ${mod >= 0 ? "+" : ""}${mod}` : "";
  const label = techDef?.label || MANEUVER_OPPOSE_META[maneuverKey]?.label || "Приём";
  const chatNote = techDef?.chatNote || "";
  const note = techDef?.note || "";
  const iconName = maneuverKey === "shieldBash" ? "shield" : "sword";

  const dmgHtml = damageInfo
    ? `<div class="roll-hit-line">`
      + `<span class="roll-hit-idx">Удар щитом</span>`
      + `<span class="roll-hit-dmg">${Number(damageInfo.total) || 0}</span>`
      + `<span class="roll-hit-loc">${esc(damageInfo.formulaLabel || "1d5+S.b (I)")}</span>`
      + `</div>`
    : "";

  const extraHtml = (extraNotes || [])
    .filter(Boolean)
    .map(n => `<div class="roll-threshold" style="font-size:0.84em;">${esc(n)}</div>`)
    .join("");

  const opposeBtnHtml = (hit && MANEUVER_OPPOSE_META[maneuverKey])
    ? buildManeuverOpposeButton({
        maneuver: maneuverKey,
        attackerUuid: _actorUuid(actor),
        attackerDeg: deg,
        attackerRoll: rollTotal,
        attackerThreshold: threshold,
        targetUuid: targetUuid || "",
        weaponId: weapon?.id || "",
        attackerSuccess: true
      })
    : "";

  return `<div class="wh-roll-result">`
    + `<div class="roll-technique-block">${rollIcon(iconName)}Приём: <b>${esc(label)}</b>`
    + (weapon?.name ? ` <span class="roll-weapon-tag">(${esc(weapon.name)})</span>` : "")
    + (chatNote ? `<div class="roll-technique-note">${esc(chatNote)}</div>` : "")
    + `</div>`
    + `<div class="roll-header">${esc(label)} — ${esc(actor?.name || "Персонаж")}</div>`
    + `<div class="roll-threshold">${esc(srcLabel)}: <b>${baseVal}</b>${esc(modStr)} → Порог: <b>${threshold}</b></div>`
    + `<div class="roll-dice">Бросок: <b>${rollTotal}</b></div>`
    + `<div class="roll-outcome">${outcome}${testResult ? testNotes(testResult) : ""}</div>`
    + `${dmgHtml}`
    + (hit && note ? `<div class="roll-location" style="font-size:0.88em;margin-top:3px;">${rollIcon("spark", "#8fd0ff")}${esc(note)}</div>` : "")
    + `${extraHtml}`
    + `${opposeBtnHtml}`
    + `</div>`;
}

/**
 * Выполняет бросок встречного манёвра (`Grapple`, `Knockdown`, `Disarm`, `Feint`, `Press`)
 * и публикует карточку чата с кнопкой `.wh-maneuver-oppose-btn`.
 */
export async function executeContestManeuver(actor, techDef, {
  weapon = null,
  charKey = "",
  mod = null,
  forcedRoll = null,
  targetUuid = "",
  silent = false
} = {}) {
  const maneuverKey = detectManeuverKey(techDef);
  if (maneuverKey === "shieldBash") {
    return await executeShieldBash(actor, { shield: weapon, charKey: charKey || "ws", mod, forcedRoll, targetUuid, silent });
  }
  const effWeapon = weapon || _defaultMeleeWeapon(actor);
  const isKnock = maneuverKey === "knockdown";
  const effChar = charKey || (isKnock ? "s" : "ws");
  const athTotal = actor.system?.skills?.athletics?.total ?? _charTotal(actor, "s");
  const baseVal = (isKnock && effChar === "s") ? athTotal : _charTotal(actor, effChar);
  const auto = _computeAutoForChar(actor, effChar, maneuverKey, effWeapon);
  const effMod = (mod !== null && mod !== undefined && Number.isFinite(Number(mod)))
    ? Math.trunc(Number(mod))
    : auto.mod;
  const effThreshold = baseVal + effMod;

  const rollRes = await _evalRoll("1d100", forcedRoll);
  const testResult = evalTest(rollRes.total, effThreshold, testOpts(actor, effChar));
  const charMeta = CHARACTERISTICS[effChar];
  const srcLabel = (isKnock && effChar === "s") ? "Атлетика (S)" : (charMeta?.abbr ?? effChar.toUpperCase());
  const effTargetUuid = targetUuid || _firstTargetUuid();

  const chatHtml = buildManeuverCardHtml({
    actor,
    techDef,
    maneuverKey,
    weapon: effWeapon,
    srcLabel,
    baseVal,
    mod: effMod,
    threshold: effThreshold,
    rollTotal: rollRes.total,
    testResult,
    targetUuid: effTargetUuid
  });

  if (!silent) {
    await _postTechniqueChat(actor, chatHtml, rollRes.rollObj ? [rollRes.rollObj] : [], {
      maneuver: {
        key: maneuverKey,
        attackerUuid: _actorUuid(actor),
        attackerDeg: testResult.deg,
        attackerRoll: rollRes.total,
        targetUuid: effTargetUuid,
        weaponId: effWeapon?.id || ""
      }
    });
  }

  return {
    ok: true,
    maneuverKey,
    hit: testResult.success,
    deg: testResult.deg,
    rollTotal: rollRes.total,
    threshold: effThreshold,
    charKey: effChar,
    srcLabel,
    weaponId: effWeapon?.id || "",
    attackerUuid: _actorUuid(actor),
    targetUuid: effTargetUuid,
    test: testResult,
    chatHtml
  };
}

/**
 * Выполняет манёвр Дозор (`Overwatch`): взводит реакционный сектор для экипированного стрелкового оружия.
 */
export async function executeOverwatch(actor, {
  weapon = null,
  weaponId = "",
  mode = "single",
  coneAngle = 45,
  round = null,
  silent = false
} = {}) {
  const ranged = _equippedRangedWeapons(actor);
  let chosen = weapon || (weaponId ? actorItemsArray(actor).find(i => i?.id === weaponId || i?._id === weaponId) : null);
  if (!chosen) {
    const { mainId, offId } = handWeaponIds(actor);
    chosen = ranged.find(w => w.id === mainId) || ranged.find(w => w.id === offId) || ranged[0] || null;
  }
  if (!chosen && !weaponId) {
    globalThis.ui?.notifications?.warn?.("Дозор требует экипированное стрелковое оружие.");
    return { ok: false, reason: "no-ranged-weapon" };
  }
  return await activateOverwatch(actor, {
    weaponId: chosen?.id || weaponId,
    mode,
    coneAngle,
    round,
    silent
  });
}

/**
 * Выполняет манёвр Удар Щитом (`Shield Bash`): требует экипированный ручной щит,
 * проводит проверку WS или S, рассчитывает урон (1d5 + S.b, Ударный) и публикует
 * кнопку встречного теста `.wh-maneuver-oppose-btn` (`data-maneuver="shieldBash"`).
 */
export async function executeShieldBash(actor, {
  shield = null,
  charKey = "ws",
  mod = null,
  forcedRoll = null,
  forcedDamageRoll = null,
  targetUuid = "",
  silent = false
} = {}) {
  const handShield = findEquippedHandShield(actor, shield);
  if (!handShield) {
    globalThis.ui?.notifications?.warn?.("Приём «Удар Щитом» требует экипированный ручной щит.");
    return { ok: false, reason: "no-hand-shield" };
  }

  const effChar = charKey === "s" ? "s" : "ws";
  const baseVal = _charTotal(actor, effChar);
  const auto = _computeAutoForChar(actor, effChar, "shieldBash", handShield);
  const effMod = (mod !== null && mod !== undefined && Number.isFinite(Number(mod)))
    ? Math.trunc(Number(mod))
    : auto.mod;
  const effThreshold = baseVal + effMod;

  const rollRes = await _evalRoll("1d100", forcedRoll);
  const testResult = evalTest(rollRes.total, effThreshold, testOpts(actor, effChar));
  const rolls = rollRes.rollObj ? [rollRes.rollObj] : [];

  const sb = _charBonus(actor, "s");
  let damageInfo = null;
  if (testResult.success) {
    const rawDmg = String(handShield.system?.damage || "").trim();
    const baseFormula = /^\d+d\d+/i.test(rawDmg) ? rawDmg : "1d5";
    const dmgRes = await _evalRoll(baseFormula, forcedDamageRoll);
    if (dmgRes.rollObj) rolls.push(dmgRes.rollObj);
    const dmgTotal = Math.max(1, dmgRes.total + sb);
    damageInfo = {
      roll: dmgRes.total,
      sb,
      total: dmgTotal,
      damageType: "impact",
      formulaLabel: `${baseFormula}+S.b(${sb}) I`
    };
  }

  const srcLabel = CHARACTERISTICS[effChar]?.abbr ?? effChar.toUpperCase();
  const effTargetUuid = targetUuid || _firstTargetUuid();
  const chatHtml = buildManeuverCardHtml({
    actor,
    techDef: EXTRA_COMBAT_TECHNIQUES.shieldBash,
    maneuverKey: "shieldBash",
    weapon: handShield,
    srcLabel,
    baseVal,
    mod: effMod,
    threshold: effThreshold,
    rollTotal: rollRes.total,
    testResult,
    targetUuid: effTargetUuid,
    damageInfo
  });

  if (!silent) {
    await _postTechniqueChat(actor, chatHtml, rolls, {
      maneuver: {
        key: "shieldBash",
        attackerUuid: _actorUuid(actor),
        attackerDeg: testResult.deg,
        attackerRoll: rollRes.total,
        targetUuid: effTargetUuid,
        weaponId: handShield.id
      }
    });
  }

  return {
    ok: true,
    maneuverKey: "shieldBash",
    hit: testResult.success,
    deg: testResult.deg,
    rollTotal: rollRes.total,
    threshold: effThreshold,
    charKey: effChar,
    srcLabel,
    weaponId: handShield.id,
    shieldName: handShield.name,
    damage: damageInfo,
    attackerUuid: _actorUuid(actor),
    targetUuid: effTargetUuid,
    test: testResult,
    chatHtml
  };
}

/** Диалог активации Дозора (Overwatch) для экипированного стрелкового оружия. */
export async function _showOverwatchDialog(actor, weapon = null) {
  const ranged = _equippedRangedWeapons(actor);
  const chosen = weapon && ranged.some(w => w.id === weapon.id) ? weapon : (ranged[0] || null);
  if (!chosen) {
    globalThis.ui?.notifications?.warn?.("Дозор требует экипированное стрелковое оружие.");
    return;
  }
  const wOptions = ranged.map(w =>
    `<option value="${esc(w.id)}" ${w.id === chosen.id ? "selected" : ""}>${esc(w.name)}</option>`
  ).join("");

  new Dialog({
    title: EXTRA_COMBAT_TECHNIQUES.overwatch.label,
    content: `
      <div class="wh-attack-form">
        <div class="atk-dlg-header"><span class="atk-weapon-name">${esc(EXTRA_COMBAT_TECHNIQUES.overwatch.label)}</span></div>
        <div class="atk-technique-chatnote" style="margin-bottom:6px;">${esc(EXTRA_COMBAT_TECHNIQUES.overwatch.chatNote)}</div>
        <div class="atk-range-info" style="margin-bottom:8px;">${esc(EXTRA_COMBAT_TECHNIQUES.overwatch.note)}</div>
        <div class="atk-dlg-row">
          <label>Оружие:</label>
          <select id="overwatch-weapon">${wOptions}</select>
        </div>
        <div class="atk-dlg-row">
          <label>Режим огня:</label>
          <select id="overwatch-mode">
            <option value="single">Одиночный выстрел</option>
            <option value="semi">Короткая очередь</option>
            <option value="full">Длинная очередь</option>
            <option value="suppression">Подавляющий огонь</option>
          </select>
        </div>
      </div>`,
    buttons: {
      arm: {
        icon: '<i class="fas fa-crosshairs"></i>',
        label: "Взять в Дозор",
        callback: async html => {
          const wId = String(html.find("#overwatch-weapon").val() || chosen.id);
          const mode = String(html.find("#overwatch-mode").val() || "single");
          await executeOverwatch(actor, { weaponId: wId, mode });
        }
      },
      cancel: { label: "Отмена" }
    },
    default: "arm",
    close: () => {}
  }, { classes: ["warhammer-dbc", "dialog", "wh-attack-dialog"], width: 420 }).render(true);
}

/** Диалог Удара Щитом (`Shield Bash`). */
export async function _showShieldBashDialog(actor, shield = null) {
  const handShield = findEquippedHandShield(actor, shield);
  if (!handShield) {
    globalThis.ui?.notifications?.warn?.("Приём «Удар Щитом» требует экипированный ручной щит.");
    return;
  }
  const wsVal = _charTotal(actor, "ws");
  const sVal = _charTotal(actor, "s");
  let lastAuto = _computeAutoForChar(actor, "ws", "shieldBash", handShield);

  new Dialog({
    title: EXTRA_COMBAT_TECHNIQUES.shieldBash.label,
    content: `
      <div class="wh-attack-form">
        <div class="atk-dlg-header"><span class="atk-weapon-name">${esc(EXTRA_COMBAT_TECHNIQUES.shieldBash.label)} — ${esc(handShield.name)}</span></div>
        <div class="atk-technique-chatnote" style="margin-bottom:6px;">${esc(EXTRA_COMBAT_TECHNIQUES.shieldBash.chatNote)}</div>
        <div class="atk-range-info" style="margin-bottom:8px;">${esc(EXTRA_COMBAT_TECHNIQUES.shieldBash.note)}</div>
        <div id="sb-auto-notes" class="atk-range-info" style="margin-bottom:6px;font-size:0.84em;${lastAuto.notes.length ? "" : "display:none;"}">Учтено автоматически: <b>${esc(lastAuto.notes.join(", "))}</b></div>
        <div class="atk-dlg-row">
          <label>Характеристика:</label>
          <select id="sb-char">
            <option value="ws" selected>WS — Рукопашный Навык (${wsVal})</option>
            <option value="s">S — Сила (${sVal})</option>
          </select>
        </div>
        <div class="atk-dlg-row"><label>Базовое значение:</label><input id="sb-self" type="number" value="${wsVal}" readonly/></div>
        <div class="atk-dlg-row"><label>Модификатор:</label><input id="sb-mod" type="number" value="${lastAuto.mod}"/></div>
        <div class="atk-dlg-row atk-total-row"><label>Итоговый порог:</label><span id="sb-total-display">${wsVal + lastAuto.mod}</span></div>
      </div>`,
    buttons: {
      roll: {
        icon: '<i class="fas fa-shield-halved"></i>',
        label: "Удар Щитом!",
        callback: async html => {
          const charKey = String(html.find("#sb-char").val() || "ws");
          const mod = parseInt(html.find("#sb-mod").val(), 10) || 0;
          await executeShieldBash(actor, { shield: handShield, charKey, mod });
        }
      },
      cancel: { label: "Отмена" }
    },
    default: "roll",
    render: html => {
      const updateTot = () => {
        const base = parseInt(html.find("#sb-self").val(), 10) || 0;
        const mod = parseInt(html.find("#sb-mod").val(), 10) || 0;
        html.find("#sb-total-display").text(base + mod);
      };
      html.find("#sb-char").on("change", ev => {
        const key = ev.currentTarget.value === "s" ? "s" : "ws";
        html.find("#sb-self").val(key === "s" ? sVal : wsVal);
        const nextAuto = _computeAutoForChar(actor, key, "shieldBash", handShield);
        const curMod = parseInt(html.find("#sb-mod").val(), 10) || 0;
        html.find("#sb-mod").val(curMod - lastAuto.mod + nextAuto.mod);
        lastAuto = nextAuto;
        const notesEl = html.find("#sb-auto-notes");
        if (nextAuto.notes.length) notesEl.show().find("b").text(nextAuto.notes.join(", "));
        else notesEl.hide().find("b").text("");
        updateTot();
      });
      html.find("#sb-mod").on("input", updateTot);
      updateTot();
    },
    close: () => {}
  }, { classes: ["warhammer-dbc", "dialog", "wh-attack-dialog"], width: 440 }).render(true);
}

/** Диалог встречного боевого манёвра (Захват, Повалить, Обезоружить, Финт, Давление, Дозор, Удар Щитом). */
export async function _showContestDialog(actor, techDef, weapon = null) {
  const maneuverKey = detectManeuverKey(techDef);
  if (maneuverKey === "overwatch") return await _showOverwatchDialog(actor, weapon);
  if (maneuverKey === "shieldBash") return await _showShieldBashDialog(actor, weapon);

  const wsTotal = _charTotal(actor, "ws");
  const athTotal = actor.system?.skills?.athletics?.total ?? _charTotal(actor, "s");
  const isKnock = maneuverKey === "knockdown";

  if (!weapon) weapon = _defaultMeleeWeapon(actor);

  const defaultChar = isKnock ? "s" : "ws";
  const baseVal = isKnock ? athTotal : wsTotal;

  let lastAuto = _computeAutoForChar(actor, defaultChar, maneuverKey, weapon);
  const autoMod = lastAuto.mod;
  const autoNotes = lastAuto.notes;

  const charOptions = Object.entries(CHARACTERISTICS).map(([key, meta]) => {
    const val = (isKnock && key === "s") ? athTotal : _charTotal(actor, key);
    const lbl = (isKnock && key === "s") ? `Атлетика (${meta.abbr})` : `${meta.abbr} — ${meta.label}`;
    return `<option value="${esc(key)}" ${key === defaultChar ? "selected" : ""}>${esc(lbl)} (${val})</option>`;
  }).join("");

  new Dialog({
    title: techDef.label,
    content: `
      <div class="wh-attack-form">
        <div class="atk-dlg-header">
          <span class="atk-weapon-name">${esc(techDef.label)}</span>
        </div>
        ${techDef.chatNote
          ? `<div class="atk-technique-chatnote" style="margin-bottom:6px;">${esc(techDef.chatNote)}</div>`
          : ""}
        <div class="atk-range-info" style="margin-bottom:8px;">${esc(techDef.note || "")}</div>
        <div id="contest-auto-notes" class="atk-range-info" style="margin-bottom:6px;font-size:0.84em;${autoNotes.length ? "" : "display:none;"}">Учтено автоматически: <b>${esc(autoNotes.join(", "))}</b></div>

        <div class="atk-dlg-row">
          <label>Характеристика:</label>
          <select id="contest-char">${charOptions}</select>
        </div>

        <div class="atk-dlg-row">
          <label>Ваш бросок с:</label>
          <input id="contest-self" type="number" value="${baseVal}" readonly/>
        </div>

        <div class="atk-dlg-row">
          <label>Модификатор:</label>
          <input id="contest-mod" type="number" value="${autoMod}"/>
        </div>

        <div class="atk-dlg-row atk-total-row">
          <label>Итоговый порог:</label>
          <span id="contest-total-display">${baseVal + autoMod}</span>
        </div>
      </div>`,
    buttons: {
      roll: {
        icon: '<i class="fas fa-dice-d10"></i>',
        label: "Бросок!",
        callback: async html => {
          const charKey = String(html.find("#contest-char").val() || defaultChar);
          const mod = parseInt(html.find("#contest-mod").val(), 10) || 0;
          await executeContestManeuver(actor, techDef, { weapon, charKey, mod });
        }
      },
      cancel: { label: "Отмена" }
    },
    default: "roll",
    render: html => {
      const updateTotal = () => {
        const base = parseInt(html.find("#contest-self").val(), 10) || 0;
        const mod = parseInt(html.find("#contest-mod").val(), 10) || 0;
        html.find("#contest-total-display").text(base + mod);
      };
      html.find("#contest-char").on("change", ev => {
        const key = ev.currentTarget.value;
        const val = (isKnock && key === "s") ? athTotal : _charTotal(actor, key);
        html.find("#contest-self").val(val);
        const nextAuto = _computeAutoForChar(actor, key, maneuverKey, weapon);
        const curMod = parseInt(html.find("#contest-mod").val(), 10) || 0;
        html.find("#contest-mod").val(curMod - lastAuto.mod + nextAuto.mod);
        lastAuto = nextAuto;
        const notesEl = html.find("#contest-auto-notes");
        if (nextAuto.notes.length) notesEl.show().find("b").text(nextAuto.notes.join(", "));
        else notesEl.hide().find("b").text("");
        updateTotal();
      });
      html.find("#contest-mod").on("input", updateTotal);
      updateTotal();
    },
    close: () => {}
  }, { classes: ["warhammer-dbc", "dialog", "wh-attack-dialog"], width: 440 }).render(true);
}
