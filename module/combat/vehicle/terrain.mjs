// module/combat/vehicle/terrain.mjs
// Тест Трудного Ландшафта для техники.

import { _degWord, chatMode, applyChatMode } from "../../helpers/utils.mjs";
import { rollIcon } from "../../constants/roll-icons.mjs";
import { TERRAIN_TABLE, TERRAIN_MANEUVER_MODS } from "../../constants/vehicle.mjs";
import { evalTest } from "../../helpers/test.mjs";
import { esc } from "../../helpers/html.mjs";
import { WhDialog as Dialog } from "../../helpers/dialog.mjs";

const sgn = (n) => `${n >= 0 ? "+" : ""}${n}`;

export async function showTerrainDialog(actor) {
  if (actor.type !== "vehicle") return;
  const der     = actor.system.derived || {};
  const operate = Number(der.effectiveOperate ?? actor.system.operate) || 0;
  const gearTer = Number(der.terrainMod) || (der.traitFlags?.dozerBlade ? 10 : 0);
  if (der.traitFlags?.ignoreDifficultTerrain || der.crewTalents?.ignoreTerrainPenalty) {
    return ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="wh-roll-result"><div class="roll-header">${rollIcon("burst", "#b0a080")}Трудный Ландшафт — ${esc(actor.name)}</div>
        <div class="roll-outcome"><span class="roll-success">Игнорирует Трудный Ландшафт (черта/талант экипажа), тест не требуется.</span></div></div>`
    }, chatMode()));
  }

  const terrainOpts = TERRAIN_TABLE
    .map((t) => `<option value="${t.mod}">${t.mod} — ${esc(t.label)}</option>`).join("");
  const manOpts = TERRAIN_MANEUVER_MODS
    .map((m) => `<option value="${m.mod}"${m.mod === 0 ? " selected" : ""}>${esc(m.label)}</option>`).join("");

  new Dialog({
    title: "Трудный Ландшафт",
    content: `
      <div class="wh-vehicle-dialog" style="padding:6px;">
        <div class="atk-dlg-row"><label>Operate мехвода:</label><input id="tr-op" type="number" value="${operate}"/></div>
        <div class="atk-dlg-row"><label>Ландшафт:</label><select id="tr-terrain">${terrainOpts}</select></div>
        <div class="atk-dlg-row"><label>Манёвр:</label><select id="tr-man">${manOpts}</select></div>
        <div class="atk-dlg-row"><label>Доп. мод:</label><input id="tr-mod" type="number" value="0"/></div>
        ${gearTer > 0 ? `<div class="atk-range-info" style="font-size:0.82em;">Оснащение (Отвал / Плуг / Шоковый Нос): штраф Трудного Ландшафта уменьшен на <b>${gearTer}</b>.</div>` : ""}
        <div class="atk-range-info" style="font-size:0.82em;">
          Провал → Провалы непоглощаемого урона в Ходовую. 5+ Провалов / Крит.Провал → остановка.
          Если суммарный штраф ≥ 0 — проезд безопасен без теста${der.walker ? " (Шагоход не замедляется)" : ""}.
        </div>
      </div>`,
    buttons: {
      roll: {
        icon: '<i class="fas fa-dice-d10"></i>',
        label: "Тест!",
        callback: async html => {
          const op  = parseInt(html.find("#tr-op").val(), 10) || 0;
          const ter = parseInt(html.find("#tr-terrain").val(), 10) || 0;
          const man = parseInt(html.find("#tr-man").val(), 10) || 0;
          const md  = parseInt(html.find("#tr-mod").val(), 10) || 0;
          await _resolveTerrain(actor, op, ter, man, md);
        }
      },
      cancel: { label: "Отмена" }
    },
    default: "roll"
  }, { classes: ["warhammer-dbc", "dialog", "wh-attack-dialog"], width: 420 }).render(true);
}

async function _resolveTerrain(actor, operate, terrainMod, manMod, extraMod) {
  const der = actor.system.derived || {};
  const gearTer = Number(der.terrainMod) || (der.traitFlags?.dozerBlade ? 10 : 0);
  const effTerrainMod = (gearTer > 0 && terrainMod < 0)
    ? Math.min(0, terrainMod + gearTer)
    : terrainMod;
  const totalMod  = effTerrainMod + manMod + extraMod;
  const threshold = operate + totalMod;

  if (totalMod >= 0) {
    return ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="wh-roll-result">
        <div class="roll-header">${rollIcon("burst", "#b0a080")}Трудный Ландшафт — ${esc(actor.name)}</div>
        <div class="roll-outcome"><span class="roll-success">Суммарный штраф ${sgn(totalMod)} ≥ 0${gearTer > 0 ? ` (оснащение +${gearTer} к ландшафту)` : ""} — проезд безопасен без теста.</span></div>
      </div>`
    }, chatMode()));
  }

  const roll   = await new Roll("1d100").evaluate();
  const rv     = roll.total;
  const { success: passed, critFail, deg } = evalTest(rv, threshold);
  const dop     = passed ? 0 : deg;
  const stopped = critFail || dop >= 5;

  let body;
  if (passed) {
    body = `<div class="roll-outcome"><span class="roll-success">Успех — ${deg} ${_degWord(deg)}. Ходовая не повреждена.</span></div>`;
  } else {
    body = `
      <div class="roll-outcome"><span class="roll-failure">Провал — ${dop} ${_degWord(dop)}${critFail ? " (Крит.Провал!)" : ""}.</span></div>
      <div class="roll-damage-section">
        <div class="roll-damage-label">${rollIcon("blood", "#ff6b6b")}Непоглощаемый урон в Ходовую: <b>${dop}</b></div>
        <button class="wh-vehicle-track-dmg-btn" type="button" data-actor-id="${esc(actor.id)}" data-actor-uuid="${esc(actor.uuid || "")}" data-dmg="${dop}">
          Применить ${dop} урона в Ходовую (Структура)
        </button>
      </div>
      ${stopped ? `<div class="roll-allout-note">Машина останавливается, зайдя наполовину в область Трудного Ландшафта.</div>` : ""}`;
  }

  const terNote = gearTer > 0 && effTerrainMod !== terrainMod
    ? `ландшафт ${sgn(terrainMod)} + оснащ. ${gearTer} = ${sgn(effTerrainMod)}`
    : `ландшафт ${sgn(effTerrainMod)}`;

  await ChatMessage.create(applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `
      <div class="wh-roll-result">
        <div class="roll-header">${rollIcon("burst", "#b0a080")}Трудный Ландшафт — ${esc(actor.name)}</div>
        <div class="roll-threshold">Operate <b>${operate}</b> ${sgn(totalMod)} (${terNote}${manMod ? `, манёвр ${sgn(manMod)}` : ""}${extraMod ? `, мод ${sgn(extraMod)}` : ""}) → Порог <b>${threshold}</b></div>
        <div class="roll-dice">${rollIcon("dice", "#6fe6ff")}1d100: <b>${rv}</b></div>
        ${body}
      </div>`,
    rolls: [roll], sound: CONFIG.sounds.dice
  }, chatMode()));
}
