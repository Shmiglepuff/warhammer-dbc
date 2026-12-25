// module/sheets/ship/damage-control.mjs
// ════════════════════════════════════════════════════════════════════════
//  Интерактивная аварийная служба отсеков корабля (UI, диалог выбора
//  исполнителя, бросок 1d100 и Reliquary-карточка в чат).
//  Чистая модель состояний и критов живёт в module/helpers/ship-damage.mjs
//  и реэкспортируется здесь для полной обратной совместимости.
// ════════════════════════════════════════════════════════════════════════
import { clearShipFireCounter } from "../../combat/void-bridge-orders.mjs";
import { crewRatingSkill } from "../../constants/ship.mjs";
import { SHIP_PROPERTIES } from "../../constants/ship-properties.mjs";
import { esc } from "../../helpers/html.mjs";
import { evalTest } from "../../helpers/test.mjs";
import { chatMode, applyChatMode } from "../../helpers/utils.mjs";
import { WhDialog as Dialog } from "../../helpers/dialog.mjs";
import {
  DAMAGE_LOG_MAX,
  COMPARTMENT_HAZARDS,
  normalizeCompartmentStatus,
  isStatusDamagedFlag,
  summarizeShipHazards,
  resolveDamageControlAction,
  getCompartmentFixActions,
  pickCritCompartment,
  readShipDamageLog,
  appendShipDamageLog
} from "../../helpers/ship-damage.mjs";

export {
  DAMAGE_LOG_MAX,
  COMPARTMENT_HAZARDS,
  normalizeCompartmentStatus,
  isStatusDamagedFlag,
  summarizeShipHazards,
  resolveDamageControlAction,
  getCompartmentFixActions,
  pickCritCompartment,
  readShipDamageLog,
  appendShipDamageLog
};

function _itemsArray(actor) {
  if (!actor?.items) return [];
  if (Array.isArray(actor.items)) return actor.items;
  return [...(actor.items.values?.() ?? actor.items ?? [])];
}

function _getItem(actor, id) {
  if (!actor?.items || !id) return null;
  if (typeof actor.items.get === "function") return actor.items.get(id) || null;
  return _itemsArray(actor).find(i => i?.id === id) || null;
}

function _readActorSkillOrChar(actor, skillKey, charKey, fallback) {
  if (!actor?.system) return fallback;
  const skTotal = Number(actor.system.skills?.[skillKey]?.total);
  if (Number.isFinite(skTotal) && skTotal > 0) return skTotal;
  const chTotal = Number(actor.system.characteristics?.[charKey]?.total);
  if (Number.isFinite(chTotal) && chTotal > 0) return chTotal;
  return fallback;
}

function _collectCrewCandidates(shipActor, plan, crewActor = null) {
  const cr = crewRatingSkill(shipActor?.system?.crew?.rating, 30)
    + (Number(shipActor?.system?.derived?.combat?.crBonus) || 0);
  const candidates = [];
  const seen = new Set();

  const pushActor = (act, roleLabel, prefer = false) => {
    if (!act || seen.has(act.id || act.name)) return;
    seen.add(act.id || act.name);
    const val = _readActorSkillOrChar(act, plan.skillKey, plan.charKey, cr);
    const altVal = plan.altSkillKey ? _readActorSkillOrChar(act, plan.altSkillKey, plan.altCharKey, cr) : val;
    candidates.push({
      id: act.id || act.name,
      label: roleLabel ? `${act.name} (${roleLabel})` : act.name,
      value: val,
      altValue: altVal,
      prefer
    });
  };

  if (crewActor) pushActor(crewActor, "назначен", true);

  for (const o of (shipActor?.system?.officers || [])) {
    if (!o?.uuid) continue;
    let doc;
    try { doc = globalThis.fromUuidSync?.(o.uuid) ?? null; } catch { doc = null; }
    const off = doc?.actor ?? doc;
    if (!off) continue;
    const prefer = Boolean(plan.postRe && plan.postRe.test(o.title || ""));
    pushActor(off, o.title || "Офицер", prefer);
  }

  candidates.sort((a, b) => Number(b.prefer) - Number(a.prefer));
  candidates.push({
    id: "__crew__",
    label: `Экипаж корабля (CR ${cr})`,
    value: cr,
    altValue: cr,
    prefer: candidates.length === 0
  });
  return candidates;
}

/** Построить чистую Reliquary-карточку инженерной / аварийной службы для чата. */
export function buildDamageControlChatHtml({
  shipName,
  compName,
  actionLabel,
  actorLabel,
  skillLabel,
  roll,
  threshold,
  dos,
  success,
  instant = false,
  prevStatus,
  nextStatus,
  flavor = ""
}) {
  const prevMeta = COMPARTMENT_HAZARDS[prevStatus] || COMPARTMENT_HAZARDS.damaged;
  const nextMeta = COMPARTMENT_HAZARDS[nextStatus] || COMPARTMENT_HAZARDS.intact;
  const outcomeHtml = instant
    ? `<span class="roll-warning">Аварийная продувка выполнена — пожар потушен, отсек разгерметизирован!</span>`
    : success
      ? `<span class="roll-success">Успех (${Number(dos) || 1} СУ) — ${esc(nextMeta.label)}!</span>`
      : `<span class="roll-failure">Провал (${Number(dos) || 1} СП) — авария не устранена (${esc(prevMeta.label)}).</span>`;
  const rollMeta = instant
    ? `<div class="roll-threshold">${esc(actorLabel)} · ${esc(skillLabel)}</div>`
    : `<div class="roll-threshold">${esc(actorLabel)} · ${esc(skillLabel)} → Порог <b>${Number(threshold) || 0}</b></div>
       <div class="roll-dice">1d100: <b>${Number(roll) || 0}</b></div>`;
  const transition = (instant || success)
    ? `<div class="roll-damage-meta">Отсек: <b>${esc(compName)}</b> · ${esc(prevMeta.label)} → <b>${esc(nextMeta.label)}</b></div>`
    : `<div class="roll-damage-meta">Отсек: <b>${esc(compName)}</b> · Статус без изменений: <b>${esc(prevMeta.label)}</b></div>`;

  return `<div class="wh-roll-result wh-dc-card">
    <div class="roll-header"><i class="fa-solid fa-wrench"></i> Аварийная служба: ${esc(actionLabel)} — ${esc(shipName)}</div>
    ${rollMeta}
    <div class="roll-outcome">${outcomeHtml}</div>
    ${transition}
    ${flavor ? `<div class="roll-distort-desc">${esc(flavor)}</div>` : ""}
  </div>`;
}

async function _executeRollAndApply(shipActor, comp, curStatus, actionKey, {
  base,
  mod,
  actorLabel,
  skillLabel,
  rollValue = null,
  postChat = true
}) {
  const basePlan = resolveDamageControlAction(curStatus, actionKey, 1);
  if (!basePlan) return { ok: false, reason: "invalid-action", status: curStatus };

  let rollTotal = null;
  let rolls = [];
  let success = true;
  let dos = 1;
  const threshold = Number(base) + Number(mod);

  if (!basePlan.instant) {
    if (Number.isFinite(Number(rollValue)) && rollValue !== null) {
      rollTotal = Math.max(1, Math.min(100, Math.round(Number(rollValue))));
    } else if (typeof globalThis.Roll === "function") {
      const r = await (new globalThis.Roll("1d100")).evaluate();
      rollTotal = Number(r.total);
      rolls = [r];
    } else {
      rollTotal = Math.floor(Math.random() * 100) + 1;
    }
    const ev = evalTest(rollTotal, threshold);
    success = ev.success;
    dos = ev.deg;
  }

  const finalPlan = resolveDamageControlAction(curStatus, actionKey, success ? dos : 0) || basePlan;
  const fault = ["fire", "depressurized"].includes(curStatus) && comp.getFlag?.("warhammer-dbc", "underlyingFault");
  const keepFault = fault && finalPlan.nextStatus === "depressurized";
  const nextStatus = (basePlan.instant || success) ? (keepFault ? "depressurized" : fault || finalPlan.nextStatus) : curStatus;

  if ((basePlan.instant || success) && typeof comp.update === "function") {
    await comp.update({
      "system.status": nextStatus,
      "flags.warhammer-dbc.underlyingFault": keepFault ? fault : null,
      "system.damaged": Boolean(keepFault) || isStatusDamagedFlag(nextStatus)
    });
  }

  if (basePlan.instant || success) {
    if (curStatus === "fire" && nextStatus !== "fire") await clearShipFireCounter(shipActor, comp.id);
    const nextLabel = COMPARTMENT_HAZARDS[nextStatus]?.label || nextStatus;
    await appendShipDamageLog(shipActor, {
      ts: Date.now(),
      compId: comp.id,
      compName: comp.name,
      status: nextStatus,
      critRoll: null,
      note: basePlan.instant
        ? `${finalPlan.label} → ${nextLabel}`
        : `${finalPlan.label} (${dos} СУ) → ${nextLabel}`
    });
    try {
      globalThis.Hooks?.callAll?.("warhammer-dbc.voidCombatFx", {
        kind: "damageControl",
        attackerId: "",
        targetId: String(shipActor.id || ""),
        critStatus: nextStatus,
        componentId: comp.id,
        actionKey
      });
    } catch { /* non-blocking */ }
  }

  const chatHtml = buildDamageControlChatHtml({
    shipName: shipActor.name || "Корабль",
    compName: comp.name || "Отсек",
    actionLabel: finalPlan.label,
    actorLabel,
    skillLabel,
    roll: rollTotal,
    threshold,
    dos,
    success,
    instant: basePlan.instant,
    prevStatus: curStatus,
    nextStatus,
    flavor: finalPlan.flavor
  });

  if (postChat && globalThis.ChatMessage?.create) {
    const payload = {
      speaker: globalThis.ChatMessage.getSpeaker?.({ actor: shipActor }) || { alias: shipActor.name },
      content: chatHtml,
      ...(rolls.length ? { rolls, sound: globalThis.CONFIG?.sounds?.dice } : {})
    };
    const msgData = globalThis.game ? applyChatMode(payload, chatMode()) : payload;
    await globalThis.ChatMessage.create(msgData);
  }

  return {
    ok: true,
    success: basePlan.instant || success,
    instant: basePlan.instant,
    roll: rollTotal,
    threshold,
    dos,
    prevStatus: curStatus,
    nextStatus,
    componentId: comp.id,
    componentName: comp.name,
    actionKey,
    chatHtml
  };
}

/**
 * Интерактивное устранение аварии отсека (диалог с выбором исполнителя/модификатора,
 * бросок 1d100, обновление `system.status`, запись в `flags.warhammer-dbc.damageLog`
 * и Reliquary-карточка инженерной службы в чат).
 */
export async function executeCompartmentDamageControl(shipActor, componentId, actionKey, {
  crewActor = null,
  skipDialog = false,
  rollValue = null,
  modOverride = null,
  postChat = true
} = {}) {
  if (!shipActor || shipActor.type !== "ship") return { ok: false, reason: "not-ship" };
  const comp = _getItem(shipActor, componentId);
  if (!comp || comp.type !== "component") return { ok: false, reason: "component-not-found" };
  if (shipActor.isOwner === false) {
    globalThis.ui?.notifications?.warn?.("Управлять аварийными партиями может только владелец корабля или ГМ.");
    return { ok: false, reason: "no-permission" };
  }

  const curStatus = normalizeCompartmentStatus(comp.system);
  const plan = resolveDamageControlAction(curStatus, actionKey, 1);
  if (!plan) {
    const msg = curStatus === "destroyed"
      ? `Отсек «${comp.name}» уничтожен — требуется ремонт в сухом доке верфи.`
      : `Действие «${actionKey}» неприменимо к статусу «${COMPARTMENT_HAZARDS[curStatus]?.label || curStatus}».`;
    globalThis.ui?.notifications?.warn?.(msg);
    return { ok: false, reason: "invalid-action", status: curStatus };
  }

  const candidates = _collectCrewCandidates(shipActor, plan, crewActor);
  const primaryCand = candidates[0];
  const repairTechBonus = plan.skillKey === "techUse"
    ? (Number(shipActor?.system?.derived?.combat?.repairTechBonus) || 0)
    : 0;
  let compRepairPenalty = 0;
  if (actionKey === "repair") {
    for (const p of (Array.isArray(comp.system?.shipProps) ? comp.system.shipProps : [])) {
      const rm = Number(SHIP_PROPERTIES[p?.key]?.auto?.repairMod) || 0;
      if (rm < compRepairPenalty) compRepairPenalty = rm;
    }
  }
  const initialMod = modOverride != null
    ? Number(modOverride)
    : (plan.mod + repairTechBonus + compRepairPenalty);

  // Прямое выполнение (для авто-тестов, мгновенной продувки при skipDialog или при отсутствии DialogV2).
  const canOpenDialog = !skipDialog && Boolean(globalThis.foundry?.applications?.api?.DialogV2);
  if (!canOpenDialog) {
    return _executeRollAndApply(shipActor, comp, curStatus, actionKey, {
      base: primaryCand.value,
      mod: initialMod,
      actorLabel: primaryCand.label,
      skillLabel: plan.skillHint,
      rollValue,
      postChat
    });
  }

  const hz = COMPARTMENT_HAZARDS[curStatus] || COMPARTMENT_HAZARDS.damaged;
  const candOpts = candidates.map((c, idx) =>
    `<option value="${idx}" data-val="${c.value}" data-alt="${c.altValue}" ${idx === 0 ? "selected" : ""}>${esc(c.label)} (${c.value})</option>`
  ).join("");
  const methodField = actionKey === "extinguish" ? `
    <label class="wide"><span>Метод тушения</span>
      <select id="dc-method">
        <option value="cmd" selected>Командование (Command +0)</option>
        <option value="tech">Техумение (Tech-Use −10)</option>
      </select>
    </label>` : "";

  const fieldsHtml = plan.instant
    ? `<div class="sfd-note bad">${esc(plan.flavor)}</div>`
    : `<div class="sfd-grid">
        <label class="wide"><span>Исполнитель / Офицер</span><select id="dc-actor">${candOpts}</select></label>
        ${methodField}
        <label><span>База навыка</span><input id="dc-base" type="number" value="${primaryCand.value}"/></label>
        <label><span>Модификатор</span><input id="dc-mod" type="number" value="${initialMod}"/></label>
      </div>
      <div class="sfd-total"><span>Порог теста</span><b id="dc-total">${primaryCand.value + initialMod}</b><small id="dc-break">${esc(plan.skillHint)}</small></div>`;

  const content = `
    <div class="wh-ship-fire sfd">
      <div class="sfd-top solo">
        <div class="sfd-card sfd-gun">
          <i class="wh-gi gi-${esc(plan.gi)}"></i>
          <div class="sfd-ttl"><b>${esc(plan.label)} — ${esc(comp.name)}</b><small>${esc(shipActor.name)} · ${esc(hz.label)}</small></div>
          <div class="sfd-chips"><span>Тест <b>${esc(plan.skillHint)}</b></span></div>
        </div>
      </div>
      ${fieldsHtml}
      ${!plan.instant ? `<details class="sfd-rules"><summary>Эффект</summary>${esc(plan.flavor)}</details>` : ""}
    </div>`;

  return new Promise(resolve => {
    let settled = false;
    const finish = (val) => { if (!settled) { settled = true; resolve(val); } };
    new Dialog({
      title: `Аварийная служба: ${comp.name}`,
      content,
      buttons: {
        run: {
          icon: `<i class="fas ${esc(plan.icon)}"></i>`,
          label: plan.label,
          callback: async html => {
            if (plan.instant) {
              const res = await _executeRollAndApply(shipActor, comp, curStatus, actionKey, {
                base: 0, mod: 0, actorLabel: "Мостик", skillLabel: plan.skillHint, rollValue, postChat
              });
              finish(res);
              return;
            }
            const idx = parseInt(html.find("#dc-actor").val(), 10) || 0;
            const cand = candidates[idx] || primaryCand;
            const method = html.find("#dc-method").val() || "cmd";
            const base = parseInt(html.find("#dc-base").val(), 10) || 0;
            const mod = parseInt(html.find("#dc-mod").val(), 10) || 0;
            const skillLabel = actionKey === "extinguish"
              ? (method === "tech" ? "Техумение (Tech-Use −10)" : "Командование (Command +0)")
              : plan.skillHint;
            const res = await _executeRollAndApply(shipActor, comp, curStatus, actionKey, {
              base, mod, actorLabel: cand.label, skillLabel, rollValue, postChat
            });
            finish(res);
          }
        },
        cancel: {
          label: "Отмена",
          callback: () => finish({ ok: false, cancelled: true })
        }
      },
      default: "run",
      render: html => {
        if (plan.instant) return;
        const syncFromSelect = () => {
          const idx = parseInt(html.find("#dc-actor").val(), 10) || 0;
          const cand = candidates[idx] || primaryCand;
          const method = html.find("#dc-method").val() || "cmd";
          const useAlt = actionKey === "extinguish" && method === "tech";
          html.find("#dc-base").val(useAlt ? cand.altValue : cand.value);
          html.find("#dc-mod").val(useAlt ? plan.altMod : initialMod);
          updTotal();
        };
        function updTotal() {
          const b = parseInt(html.find("#dc-base").val(), 10) || 0;
          const m = parseInt(html.find("#dc-mod").val(), 10) || 0;
          html.find("#dc-total").text(b + m);
          html.find("#dc-break").text(`База ${b}${m ? ` ${m > 0 ? `+${m}` : `−${-m}`}` : ""}`);
        }
        html.find("#dc-actor, #dc-method").on("change", syncFromSelect);
        html.find("#dc-base, #dc-mod").on("input change", updTotal);
        updTotal();
      },
      close: () => finish({ ok: false, cancelled: true })
    }, {
      classes: ["dialog", "warhammer-dbc", "wh-holo", "wh-cog", "wh-attack-dialog", "wh-ship-fire-dialog"],
      width: 460,
      resizable: true
    }).render(true);
  });
}
