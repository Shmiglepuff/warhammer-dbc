// module/hooks/soul-burn.mjs
// Выжигание Души (Психосиловое оружие при попадании): встречный тест W+tPR×5 vs W+tPR×5.

import { rollIcon }                from "../constants/roll-icons.mjs";
import { evalTest, testOpts }      from "../helpers/test.mjs";
import { chatMode, applyChatMode } from "../helpers/utils.mjs";
import { esc }                     from "../helpers/html.mjs";
import { resolveActor }            from "../helpers/actor-resolve.mjs";
import { evaluateFatiguePenalty }  from "../automation/combat/reaction-tracker.mjs";
import { sendGmRequest, registerGmRequestHandler, installGmRelay } from "../helpers/socket-auth.mjs";

let _soulBurnRelayReady = false;

function _hasOwnerPerm(doc, user) {
  if (!doc || !user) return false;
  if (typeof doc.testUserPermission === "function") return !!doc.testUserPermission(user, "OWNER");
  return (doc.ownership?.[user.id] ?? doc.ownership?.default ?? 0) >= 3;
}

function _resolveRequestScene(token, requester) {
  if (token?.parent?.tokens) return token.parent;
  const viewed = requester?.viewedScene ? globalThis.game?.scenes?.get?.(requester.viewedScene) : null;
  const viewedAllowed = Boolean(viewed && (viewed.active || viewed.testUserPermission?.(requester, "OBSERVER")));
  return (viewedAllowed ? viewed : null)
    ?? globalThis.canvas?.scene
    ?? globalThis.game?.scenes?.active
    ?? null;
}

function _isVisibleOnSceneOrCombat(actor, token, scene = null) {
  if (!actor) return false;
  if (token?.hidden === true || actor.hidden === true || actor.token?.hidden === true) return false;
  const effScene = scene ?? (token?.parent?.tokens ? token.parent : (globalThis.canvas?.scene ?? globalThis.game?.scenes?.active ?? null));
  const combat = globalThis.game?.combat ?? null;
  if (!effScene && !combat) return true;
  for (const t of (effScene?.tokens ?? [])) {
    if (!t || t.hidden) continue;
    if (token && (t === token || (t.uuid && t.uuid === token.uuid))) return true;
    if (actor.id && (t.actor?.id === actor.id || t.actorId === actor.id)) return true;
  }
  for (const c of (combat?.combatants ?? [])) {
    if (!c || c.hidden || c.token?.hidden) continue;
    if (actor.id && (c.actor?.id === actor.id || c.actorId === actor.id)) return true;
  }
  return false;
}

/**
 * Через Боль (Друкхари, Ответвления #79): при Выжигании Души сначала выжигаются
 * Очки Боли — 1 Очко Боли поглощает 3 единицы урона до списания Ран.
 */
export function computeDrukhariPainSoak(target, rawDamage) {
  const dmg = Math.max(0, Math.round(Number(rawDamage) || 0));
  const sys = target?.system || {};
  const isDrukhari = sys.race === "drukhari" || Boolean(sys.painActive);
  if (!isDrukhari || dmg <= 0) {
    return { painBefore: 0, painSpent: 0, painAfter: 0, soaked: 0, remainingDamage: dmg };
  }
  const painBefore = Math.max(0, Math.floor(Number(sys.fate?.value) || 0));
  if (painBefore <= 0) {
    return { painBefore: 0, painSpent: 0, painAfter: 0, soaked: 0, remainingDamage: dmg };
  }
  const needed = Math.ceil(dmg / 3);
  const painSpent = Math.min(painBefore, needed);
  const soaked = Math.min(dmg, painSpent * 3);
  return {
    painBefore,
    painSpent,
    painAfter: painBefore - painSpent,
    soaked,
    remainingDamage: Math.max(0, dmg - soaked)
  };
}

export async function _applySoulBurnDamageToTarget(target, dmg) {
  const amount = Math.max(0, Math.min(200, Math.round(Number(dmg) || 0)));
  if (!target || amount <= 0) return null;
  if (target.type === "horde") {
    const curM = Number(target.system?.magnitude?.value) || 0;
    const nextM = Math.max(0, curM - 1);
    await target.update({ "system.magnitude.value": nextM });
    return { isHorde: true, curM, nextM };
  }
  if (target.type === "vehicle") {
    const curS = Number(target.system?.structure?.value) || 0;
    const curC = Number(target.system?.structure?.critical) || 0;
    const newS = Math.max(0, curS - amount);
    const newC = curC + Math.max(0, amount - curS);
    await target.update({ "system.structure.value": newS, "system.structure.critical": newC });
    return { isVehicle: true, curS, newS, curC, newC };
  }
  const painSoak = computeDrukhariPainSoak(target, amount);
  const remDmg = painSoak.remainingDamage;
  const curW = target.system.wounds?.value ?? 0;
  const curC = target.system.wounds?.critical ?? 0;
  let newW = curW, newC = curC;
  const patch = {};
  if (painSoak.painSpent > 0) {
    patch["system.fate.value"] = painSoak.painAfter;
  }
  if (remDmg > 0) {
    if (curW >= remDmg) newW = curW - remDmg;
    else { newC = curC + (remDmg - curW); newW = 0; }
    patch["system.wounds.value"] = newW;
    patch["system.wounds.critical"] = newC;
    patch["system.wounds.firstAidUsed"] = false;
  }
  if (Object.keys(patch).length) await target.update(patch);
  return { curW, newW, curC, newC, painSoak };
}

export function registerSoulBurnRelay() {
  if (_soulBurnRelayReady) return;
  _soulBurnRelayReady = true;
  installGmRelay();
  registerGmRequestHandler("whSoulBurn", async (msg, requester) => {
    if (!requester || typeof msg?.targetUuid !== "string" || !msg.targetUuid) return;
    const rawDmg = Number(msg.dmg);
    if (!Number.isFinite(rawDmg) || rawDmg <= 0) return;
    const dmg = Math.max(1, Math.min(200, Math.round(rawDmg)));
    const doc = typeof globalThis.fromUuid === "function" ? await fromUuid(msg.targetUuid).catch(() => null) : null;
    const target = doc?.actor ?? (doc?.system ? doc : null);
    const token = doc?.actor ? doc : null;
    if (!target) return;

    const effScene = _resolveRequestScene(token, requester);
    if (!requester.isGM) {
      let authorized = _hasOwnerPerm(target, requester);
      if (!authorized && typeof msg.attackerUuid === "string" && msg.attackerUuid && typeof globalThis.fromUuid === "function") {
        const atkDoc = await fromUuid(msg.attackerUuid).catch(() => null);
        const atkActor = atkDoc?.actor ?? atkDoc;
        if (_hasOwnerPerm(atkActor, requester)) authorized = true;
      }
      if (!authorized) {
        for (const t of (effScene?.tokens ?? [])) {
          if (_hasOwnerPerm(t?.actor, requester)) { authorized = true; break; }
        }
      }
      if (!authorized || (!_hasOwnerPerm(target, requester) && !_isVisibleOnSceneOrCombat(target, token, effScene))) {
        console.warn("Warhammer DBC | whSoulBurn отклонён: недостаточно прав или цель скрыта", msg);
        return;
      }
    }
    await _applySoulBurnDamageToTarget(target, dmg);
  });
}

if (typeof globalThis.Hooks?.once === "function") {
  globalThis.Hooks.once("ready", () => registerSoulBurnRelay());
}

/** Привязывает обработчик кнопки «Выжигание Души» в карточках чата. */
export function bindSoulBurnHandlers(html) {
  registerSoulBurnRelay();
  html.querySelectorAll(".wh-soulburn-btn").forEach(btn => {
    btn.addEventListener("click", async (ev) => {
      ev.preventDefault();
      const ds = ev.currentTarget.dataset;
      await _resolveSoulBurn(ds.attackerId, ds.attackerUuid || "");
    });
  });
}

/** Инициирует Выжигание Души от псайкера по отмеченной/выбранной цели. */
export async function _resolveSoulBurn(attackerId, attackerUuid = "") {
  const attacker = resolveActor({ uuid: attackerUuid, id: attackerId });
  if (!attacker) return ui.notifications.warn("⚠️ Не найден псайкер-источник.");

  const targets  = [...(game.user.targets ?? [])];
  const selected = canvas.tokens?.controlled ?? [];
  const targetTok = targets[0]
                 ?? selected.find(t => t.actor && t.actor !== attacker)
                 ?? selected[0]
                 ?? null;
  const target = targetTok?.actor ?? null;
  if (!target) return ui.notifications.warn("⚠️ Отметьте или выберите токен цели!");

  await _executeSoulBurn(attacker, target, targetTok);
}

// Опозный тест W+tPR×5 vs W+tPR×5. При победе псайкера — d10 непоглощаемого
// E Dmg за каждый чистый Успех, напрямую в Раны цели (минуя броню и T.b).
async function _executeSoulBurn(attacker, target, targetTok = null) {
  const rollMode = chatMode();
  const allRolls = [];

  const pWp  = attacker.system.characteristics?.wp?.total ?? 0;
  const pPr  = attacker.system.psyker?.currentRating ?? 0;
  const pFat = evaluateFatiguePenalty(attacker, "wp").penalty;
  const pEff = pWp + 5 * pPr + pFat;

  const tWp  = target.system.characteristics?.wp?.total ?? 0;
  const tPr  = target.system.psyker?.currentRating ?? 0;
  const tFat = (target.type === "vehicle" || target.type === "horde") ? 0 : evaluateFatiguePenalty(target, "wp").penalty;
  const tEff = tWp + 5 * tPr + tFat;

  // Бросок псайкера (с evalTest: криты 1-5/96-100, Unnatural WP, отравление)
  const pRoll = await new Roll("1d100").evaluate(); allRolls.push(pRoll);
  const pRv   = pRoll.total;
  const pTest = evalTest(pRv, pEff, testOpts(attacker, "wp"));
  const pSucc = pTest.success;
  const pDoS  = pSucc ? pTest.deg : 0;

  // Встречный бросок цели
  const tRoll = await new Roll("1d100").evaluate(); allRolls.push(tRoll);
  const tRv   = tRoll.total;
  const tTest = evalTest(tRv, tEff, testOpts(target, "wp"));
  const tSucc = tTest.success;
  const tDoS  = tSucc ? tTest.deg : 0;

  // Чистые Успехи псайкера над целью (при равных Успехах побеждает более высокий Порог с 1 Успехом, стр. 25)
  let net = 0;
  if (pSucc) {
    if (!tSucc) net = pDoS;
    else if (pDoS > tDoS) net = pDoS - tDoS;
    else if (pDoS === tDoS && pEff > tEff) net = 1;
  }
  const burned = net > 0;

  let dmgNote = "";
  if (burned) {
    const dRoll = await new Roll(`${net}d10`).evaluate(); allRolls.push(dRoll);
    const dmg   = dRoll.total;
    const painSoak = (target.type !== "horde" && target.type !== "vehicle")
      ? computeDrukhariPainSoak(target, dmg)
      : { painBefore: 0, painSpent: 0, painAfter: 0, soaked: 0, remainingDamage: dmg };
    const remDmg = painSoak.remainingDamage;
    const curW  = target.system.wounds?.value    ?? 0;
    const curC  = target.system.wounds?.critical ?? 0;
    let newW = curW, newC = curC;
    if (remDmg > 0) {
      if (curW >= remDmg) newW = curW - remDmg;
      else { newC = curC + (remDmg - curW); newW = 0; }
    }

    let relayTag = "";
    if (target.isOwner) {
      await _applySoulBurnDamageToTarget(target, dmg);
    } else if (game.users?.activeGM) {
      const targetUuid = targetTok?.document?.uuid || target.token?.uuid || target.uuid || "";
      const sent = targetUuid
        ? await sendGmRequest("whSoulBurn", { targetUuid, dmg, attackerUuid: attacker.uuid || "" })
        : false;
      relayTag = sent ? " (отправлено ГМу)" : " (не удалось отправить ГМу)";
    } else {
      ui.notifications?.warn("Нужен активный ГМ, чтобы применить урон Выжигания Души к чужому персонажу.");
      relayTag = " (требуется ГМ)";
    }

    const isVeh = target.type === "vehicle";
    const curS  = Number(target.system?.structure?.value) || 0;
    const curSC = Number(target.system?.structure?.critical) || 0;
    const newS  = Math.max(0, curS - dmg);
    const newSC = curSC + Math.max(0, dmg - curS);

    const maxW   = target.system.wounds?.max ?? 0;
    const isDaemon = target.type === "daemon" || target.type === "demonPrince"
      || target.items?.some(i => i.type === "trait" && /^Daemonic\b|Демонический/i.test(i.name));
    const deathThreshold = maxW + (isDaemon ? 1 : 7);   // стр. 290: живые −(Макс+7), демоны −(Макс+1)
    const soulDestroyed  = target.type !== "horde" && !isVeh && newC >= deathThreshold;
    const painLine = painSoak.painSpent > 0
      ? `<div class="roll-threshold">💜 Через Боль: сожжено <b>${painSoak.painSpent}</b> Очк. Боли (${painSoak.painBefore} → ${painSoak.painAfter}), поглощено <b>${painSoak.soaked}</b> урона, прошло в Раны: <b>${remDmg}</b></div>`
      : "";
    dmgNote = `
      <div class="roll-damage-section">
        <div class="roll-damage-label">${rollIcon("fire","#ff8a3a")}Непоглощаемый E урон: <b>${dmg}</b> (${net}d10 за ${net} Успех(ов))${relayTag}</div>
        ${painLine}
        ${target.type === "horde"
          ? `<div class="roll-threshold">Орда: −1 Магнитуды</div>`
          : isVeh
            ? `<div class="roll-threshold">Структура: <b>${curS}</b> → <b>${newS}</b>${newSC > curSC ? ` | Крит. структура: <b>${newSC}</b>` : ""}</div>`
            : `<div class="roll-threshold">Раны: <b>${curW}</b> → <b>${newW}</b>${newC > curC ? ` | Крит. раны: <b>${newC}</b>` : ""}</div>`}
        ${soulDestroyed ? `<div class="roll-threshold" style="color:#ff7a6b;"><b>${rollIcon("skull","#ff6b6b")}Душа разорвана на куски — цель уничтожена!</b></div>` : ""}
      </div>`;
  }

  const messageData = applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor: attacker }),
    content: `
      <div class="wh-roll-result">
        <div class="roll-header">${rollIcon("fire","#ff8a3a")}Выжигание Души → ${esc(target.name)}</div>
        <div class="roll-threshold">Псайкер W+tPR×5${pFat ? ` ${pFat >= 0 ? "+" : "−"}${Math.abs(pFat)} уст.` : ""} → Порог <b>${pEff}</b> | Бросок <b>${pRv}</b>
          ${pSucc ? `<span class="roll-success">(успех, ${pDoS} ст.)</span>` : `<span class="roll-failure">(провал)</span>`}</div>
        <div class="roll-threshold">Цель W+tPR×5${tFat ? ` ${tFat >= 0 ? "+" : "−"}${Math.abs(tFat)} уст.` : ""} → Порог <b>${tEff}</b> | Бросок <b>${tRv}</b>
          ${tSucc ? `<span class="roll-success">(успех, ${tDoS} ст.)</span>` : `<span class="roll-failure">(провал)</span>`}</div>
        <div class="roll-outcome">${burned
          ? `<span class="roll-failure">Душа выжжена — ${net} чист. Успех(ов)!</span>`
          : `<span class="roll-success">Цель устояла</span>`}</div>
        ${dmgNote}
        <details class="roll-dice-details"><summary>Показать кубы</summary>${(await Promise.all(allRolls.map(r => r.render()))).join("")}</details>
      </div>`,
    rolls: allRolls,
    sound: CONFIG.sounds.dice
  }, rollMode);
  await ChatMessage.create(messageData);
}
