// module/combat/vehicle/repair.mjs
// Ремонт техники: восстановление Структуры и снятие поломок.

import { _degWord, chatMode, applyChatMode } from "../../helpers/utils.mjs";
import { rollIcon } from "../../constants/roll-icons.mjs";
import { REPAIR_CONDITIONS, REPAIR_PACE } from "../../constants/vehicle.mjs";
import { evalTest } from "../../helpers/test.mjs";
import { esc } from "../../helpers/html.mjs";
import { WhDialog as Dialog } from "../../helpers/dialog.mjs";

const sgn = (n) => `${n >= 0 ? "+" : ""}${n}`;

export async function showRepairDialog(actor) {
  if (actor.type !== "vehicle") return;
  const sys       = actor.system;
  const structMax = Number(sys.derived?.structureMax ?? sys.structure?.max) || 0;
  const repairBonus = Number(sys.derived?.traitFlags?.repairBonus) || 0;
  const hasIndestructible = Boolean(sys.derived?.indestructibleChassis || sys.derived?.traitFlags?.indestructibleChassis);

  const condOpts = REPAIR_CONDITIONS
    .map(c => `<option value="${c.mod}"${c.mod === 0 ? " selected" : ""}>${c.label}</option>`).join("");
  const paceOpts = REPAIR_PACE
    .map(p => `<option value="${p.mod}"${p.mod === 0 ? " selected" : ""}>${p.label}</option>`).join("");

  const states = Array.isArray(sys.damageStates) ? sys.damageStates : [];
  const stateOpts = states.length
    ? `<div class="atk-dlg-row"><label>Снять поломку при Успехе:</label>
         <select id="rp-state"><option value="">— не снимать —</option>
           ${states.map(s => `<option value="${esc(s.id)}">${esc(s.label)}</option>`).join("")}
         </select></div>`
    : "";

  new Dialog({
    title: `Ремонт — ${actor.name}`,
    content: `
      <div class="wh-vehicle-dialog" style="padding:6px;">
        <div class="atk-dlg-row"><label>Навык ремонта (итог):</label><input id="rp-skill" type="number" value="30"/></div>
        <div class="atk-dlg-row"><label>Условия:</label><select id="rp-cond">${condOpts}</select></div>
        <div class="atk-dlg-row"><label>Темп:</label><select id="rp-pace">${paceOpts}</select></div>
        <div class="atk-dlg-row"><label>Доп. мод:</label><input id="rp-mod" type="number" value="${repairBonus}"/></div>
        <div class="atk-dlg-row"><label>+Структуры за Успех:</label><input id="rp-per" type="number" value="2" min="0" data-tooltip="Из описания поломки: Лёгкие +2, прочие +1"/></div>
        ${stateOpts}
        <div class="atk-range-info" style="font-size:0.82em;">
          Восстанавливает Структуру (макс. ${structMax || "—"}). За каждый Успех поверх первого время ремонта −5%.
          ${hasIndestructible ? "<b>Неразрушимое Шасси:</b> ремонт критических повреждений восстанавливает 1 Стр. за каждый нечётный Успех; уничтоженная машина ремонтопригодна от −10 Стр. " : ""}
          Доп. требования по Навыкам и Условия — на вкладке «Повреждения».
        </div>
      </div>`,
    buttons: {
      roll: {
        icon: '<i class="fas fa-wrench"></i>',
        label: "Ремонт!",
        callback: async html => {
          const skill = parseInt(html.find("#rp-skill").val(), 10) || 0;
          const cond  = parseInt(html.find("#rp-cond").val(), 10) || 0;
          const pace  = parseInt(html.find("#rp-pace").val(), 10) || 0;
          const mod   = parseInt(html.find("#rp-mod").val(), 10) || 0;
          const per   = Math.max(0, parseInt(html.find("#rp-per").val(), 10) || 0);
          const stateId = html.find("#rp-state").val() || "";
          await _resolveRepair(actor, { skill, cond, pace, mod, per, stateId });
        }
      },
      cancel: { label: "Отмена" }
    },
    default: "roll"
  }, { classes: ["warhammer-dbc", "dialog", "wh-attack-dialog"], width: 460 }).render(true);
}

export function _hasActiveVehicleFire(states) {
  return (Array.isArray(states) ? states : []).some(s => {
    const txt = typeof s === "string" ? s : String(s?.label || s?.name || s?.key || "");
    return /(?:^|[^а-яёa-z0-9_])Пожар(?!отуш)/i.test(txt) && !/Последствия\s+Пожара/i.test(txt);
  });
}

export async function _resolveRepair(actor, { skill, cond, pace, mod, per, stateId }) {
  const totalMod  = cond + pace + mod;
  const threshold = skill + totalMod;
  const roll      = await new Roll("1d100").evaluate();
  const rv        = roll.total;
  const { success: passed, critFail, deg } = evalTest(rv, threshold);

  const structMax = Number(actor.system.derived?.structureMax ?? actor.system.structure?.max) || 0;
  const curVal    = Number(actor.system.structure?.value) || 0;
  const curCrit   = Number(actor.system.structure?.critical) || 0;
  const hasIndestructible = Boolean(actor.system.derived?.indestructibleChassis || actor.system.derived?.traitFlags?.indestructibleChassis);

  let body, clearedLabel = "";
  if (passed) {
    // Неразрушимое Шасси: ремонт критических повреждений восстанавливает +1 Структуры за каждый нечётный Успех.
    const gain = (curVal <= 0 && curCrit > 0 && hasIndestructible)
      ? Math.max(1, Math.ceil(deg / 2))
      : per * deg;
    let g = gain, newCrit = curCrit, newVal = curVal;
    if (newCrit > 0) { const take = Math.min(newCrit, g); newCrit -= take; g -= take; }
    // Не обнуляем структуру, если structMax === 0 (не задан максимум на листе).
    if (g > 0) newVal = structMax > 0 ? Math.min(structMax, newVal + g) : (newVal + g);
    const upd = { "system.structure.value": newVal, "system.structure.critical": newCrit };

    if (stateId) {
      const states = Array.isArray(actor.system.damageStates) ? actor.system.damageStates : [];
      const st = states.find(s => s.id === stateId);
      if (st) {
        clearedLabel = st.label;
        const remaining = states.filter(s => s.id !== stateId);
        upd["system.damageStates"] = remaining;
        if (!_hasActiveVehicleFire(remaining)) upd["system.fireRounds"] = 0;
      }
    }
    await actor.update(upd);

    body = `<div class="roll-outcome"><span class="roll-success">Успех — ${deg} ${_degWord(deg)}. Восстановлено Структуры: <b>+${newVal - curVal}</b>.${newCrit < curCrit ? ` Снято критических повреждений: <b>${curCrit - newCrit}</b>.` : ""}</span></div>
      <div class="roll-damage-meta">Структура: <b>${curVal}${curCrit ? `/крит ${curCrit}` : ""}</b> → <b>${newVal}${newCrit ? `/крит ${newCrit}` : ""}</b>${structMax ? ` (макс. ${structMax})` : ""}</div>
      ${clearedLabel ? `<div class="roll-allout-note">Снята поломка: <b>${esc(clearedLabel)}</b>.</div>` : ""}`;
  } else {
    body = `<div class="roll-outcome"><span class="roll-failure">Провал — ${deg} ${_degWord(deg)}${critFail ? " (Крит.Провал!)" : ""}. Структура не восстановлена.</span></div>
      ${critFail ? `<div class="roll-allout-note">Крит. Провал: ГМ может усугубить поломку или потратить материалы впустую.</div>` : ""}`;
  }

  await ChatMessage.create(applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `
      <div class="wh-roll-result">
        <div class="roll-header">${rollIcon("dice", "#6fe6ff")}Ремонт — ${esc(actor.name)}</div>
        <div class="roll-threshold">Навык <b>${skill}</b> ${sgn(totalMod)} (условия ${sgn(cond)}${pace ? `, темп ${sgn(pace)}` : ""}${mod ? `, мод ${sgn(mod)}` : ""}) → Порог <b>${threshold}</b></div>
        <div class="roll-dice">${rollIcon("dice", "#6fe6ff")}1d100: <b>${rv}</b></div>
        ${body}
      </div>`,
    rolls: [roll], sound: CONFIG.sounds.dice
  }, chatMode()));
}
