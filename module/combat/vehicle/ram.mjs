// module/combat/vehicle/ram.mjs
// Таран техникой: диалог, бросок урона и карточка с кнопками защиты и применения урона.

import { rollIcon } from "../../constants/roll-icons.mjs";
import { chatMode, applyChatMode } from "../../helpers/utils.mjs";
import { esc } from "../../helpers/html.mjs";
import { WhDialog as Dialog } from "../../helpers/dialog.mjs";

export async function showRamDialog(actor) {
  if (actor.type !== "vehicle") return;
  const der     = actor.system.derived || {};
  const frontAP = Number(der.armour?.front ?? actor.system.armour?.front) || 0;
  const rm      = der.ramMods || {};
  const dmgCode = rm.damageType === "rending" ? "R" : rm.damageType === "energy" ? "E" : rm.damageType === "blast" ? "X" : "I(Cr)";
  const pen     = Number(rm.pen) || 0;
  const bonusD  = Math.max(0, Number(rm.bonusDice) || 0);
  const bonusFlat = Number(rm.bonusFlat) || 0;
  const noDodge = Boolean(rm.noDodgeBonus || der.traitFlags?.spikes);
  const modBits = [];
  if (rm.damageType) modBits.push(`тип ${dmgCode}`);
  if (pen > 0)       modBits.push(`Pen ${pen}`);
  if (bonusD > 0)    modBits.push(`+${bonusD}d10 урона`);
  if (bonusFlat)     modBits.push(`${bonusFlat > 0 ? "+" : ""}${bonusFlat} к урону`);
  if (noDodge)       modBits.push("цели без бонуса Уклонения от Тарана");

  new Dialog({
    title: "Таран",
    content: `
      <div class="wh-vehicle-dialog" style="padding:6px;">
        <div class="atk-dlg-header"><span class="atk-weapon-name">${esc(actor.name)}</span> <span style="opacity:.7">(Лоб. AP ${frontAP})</span></div>
        <div class="atk-dlg-row"><label>Прошла ≥ 1,5 SPD?</label>
          <select id="ram-fast"><option value="1">Да (+1d10)</option><option value="0">Нет</option></select>
        </div>
        <div class="atk-dlg-row"><label>Цель крупнее машины?</label>
          <select id="ram-big"><option value="0">Нет — цель ≤ машины</option><option value="1">Да — цель ≥ машины</option></select>
        </div>
        ${modBits.length ? `<div class="atk-range-info" style="font-size:0.82em;">Оснащение Тарана: <b>${esc(modBits.join(" · "))}</b>.</div>` : ""}
        <div class="atk-range-info" style="font-size:0.82em;">
          ${dmgCode}${pen ? `, Pen ${pen}` : ""}. Уклонение от Тарана ${noDodge ? "±0 (Шипы/Когти)" : "+30"}. Вираж — встречный против Operate+0.
          Крупная цель бьёт машину в лоб (Поглощение цели +1d5/1d10).
        </div>
      </div>`,
    buttons: {
      ram: {
        icon: '<i class="fas fa-truck-monster"></i>',
        label: "Таранить!",
        callback: async html => {
          const fast = html.find("#ram-fast").val() === "1";
          const big  = html.find("#ram-big").val() === "1";
          await _resolveRam(actor, fast, big);
        }
      },
      cancel: { label: "Отмена" }
    },
    default: "ram"
  }, { classes: ["warhammer-dbc", "dialog", "wh-attack-dialog"], width: 420 }).render(true);
}

async function _resolveRam(actor, fast, targetBigger) {
  const der       = actor.system.derived || {};
  const frontAP   = Number(der.armour?.front ?? actor.system.armour?.front) || 0;
  const rm        = der.ramMods || {};
  const dmgType   = rm.damageType || "impact";
  const dmgCode   = dmgType === "rending" ? "R" : dmgType === "energy" ? "E" : dmgType === "blast" ? "X" : "I(Cr)";
  const dmgSub    = dmgType === "impact" ? "Cr" : "";
  const pen       = Number(rm.pen) || 0;
  const bonusDice = Math.max(0, Number(rm.bonusDice) || 0);
  const bonusFlat = Number(rm.bonusFlat) || 0;
  const noDodge   = Boolean(rm.noDodgeBonus || der.traitFlags?.spikes);
  const dodgeMod  = noDodge ? 0 : 30;
  const diceCount = 1 + (fast ? 1 : 0) + bonusDice;
  const formula   = Array(diceCount).fill("1d10").join(" + ");
  const roll      = await new Roll(formula).evaluate();
  const dmg       = Math.max(0, frontAP + roll.total + bonusFlat);
  const attackerTokenUuid = (actor.token ?? actor.getActiveTokens?.()[0]?.document)?.uuid || "";

  const applyBtn = `
    <div class="roll-apply-dmg-section">
      <div class="roll-section-head">Применить к цели <span class="roll-head-hint">— выберите токен</span></div>
      <button class="wh-apply-dmg-btn" type="button"
        data-damage="${dmg}" data-penetration="${pen}" data-damage-type="${esc(dmgType)}"
        data-subtype="${esc(dmgSub)}" data-hit-location="Торс" data-weapon-name="Таран"
        data-attacker="${esc(actor.name)}" data-attacker-token="${esc(attackerTokenUuid)}"
        data-actor-uuid="${esc(actor.uuid || "")}"
        data-felling="0" data-primitive="0" data-ignore-shield="0" data-warp-soak="0">
        Применить урон Тарана: <b>${dmg}</b>${pen ? ` (Pen ${pen})` : ""}
      </button>
    </div>`;

  const defenseBtns = `
    <div class="roll-defense-section">
      <div class="roll-section-head">Защита цели <span class="roll-head-hint">— выберите токен защищающегося</span></div>
      <div class="roll-defense-btns">
        <button class="wh-dodge-btn" type="button" data-extra-mod="${dodgeMod}">${noDodge ? "Уклонение (±0, Шипы/Когти)" : "Уклонение (+30)"}</button>
        <button class="wh-swerve-btn" type="button" data-extra-mod="0">Вираж (встречный)</button>
      </div>
      <div class="roll-defense-note">${noDodge ? "Шипы/Когти: цель не получает бонус к Уклонению от Тарана." : "Уклонение от Тарана +30;"} Вираж — встречной проверкой против Operate+0 таранящего.</div>
    </div>`;

  const bigNote = targetBigger
    ? `<div class="roll-allout-note">Цель ≥ машины: машина получает попадание в Лоб. броню = Поглощению цели от Тарана + 1d5${fast ? "/1d10" : ""}.</div>`
    : `<div class="roll-threshold" style="font-size:0.82em;">Цель ≤ машины: её отбрасывает на &lt;Урон до поглощения / 10 × (1 + Размер машины − Размер цели)&gt; м; меньшую на 1+ Размер — тест или сбита с ног.</div>`;

  const diceLabel = diceCount > 1 ? `${diceCount}×1d10` : "1d10";
  const diceDetail = `${fast ? "разгон +1d10" : ""}${fast && bonusDice ? ", " : ""}${bonusDice ? `оснащ. +${bonusDice}d10` : ""}`;
  const targetUuids = [...(globalThis.game?.user?.targets ?? [])]
    .map(t => t?.document?.uuid || t?.uuid || "")
    .filter(Boolean);

  await ChatMessage.create(applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    flags: {
      "warhammer-dbc": {
        attack: {
          actorId: actor.id || "",
          actorUuid: actor.uuid || "",
          tokenUuid: attackerTokenUuid,
          weaponName: "Таран",
          ram: true
        },
        ...(targetUuids.length ? { targets: targetUuids } : {})
      }
    },
    content: `
      <div class="wh-roll-result">
        <div class="roll-header">${rollIcon("burst", "#ff8a3a")}Таран — ${esc(actor.name)}</div>
        <div class="roll-threshold">Урон ${dmgCode}${pen ? `, Pen ${pen}` : ""}: Лоб.AP <b>${frontAP}</b> + <b>${roll.total}</b> (${diceLabel}${diceDetail ? `: ${diceDetail}` : ""})${bonusFlat ? ` ${bonusFlat > 0 ? "+" : "−"} <b>${Math.abs(bonusFlat)}</b>` : ""} = <b>${dmg}</b></div>
        <div class="roll-dice">${rollIcon("dice", "#6fe6ff")}${diceLabel}: <b>${roll.total}</b></div>
        ${bigNote}
        ${defenseBtns}
        ${applyBtn}
      </div>`,
    rolls: [roll], sound: CONFIG.sounds.dice
  }, chatMode()));
}
