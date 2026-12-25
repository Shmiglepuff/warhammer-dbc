// module/combat/vehicle/ram.mjs
// Таран техникой: диалог, таланты экипажа, автоматический ответный урон от крупной цели и карточка чата.

import { rollIcon } from "../../constants/roll-icons.mjs";
import { chatMode, applyChatMode } from "../../helpers/utils.mjs";
import { esc } from "../../helpers/html.mjs";
import { WhDialog as Dialog } from "../../helpers/dialog.mjs";
import { applyDamageToVehicle } from "./damage.mjs";

/**
 * Оценить Поглощение / AP выбранной цели для автоматической подстановки ответного урона Тарана.
 */
export function detectTargetRamAbsorption(targetActor) {
  if (!targetActor?.system) return 0;
  const sys = targetActor.system;
  if (targetActor.type === "vehicle") {
    const dArm = sys.derived?.armour || sys.armour || {};
    return Math.max(Number(dArm.front) || 0, Number(dArm.side) || 0);
  }
  if (targetActor.type === "horde") {
    return Math.max(0, Number(sys.absorption) || 0);
  }
  const abs = sys.absorption || {};
  const bodyAp = Number(abs.body ?? sys.armor?.body) || 0;
  const tb = Number(abs.toughnessBonus ?? sys.characteristics?.t?.bonus) || 0;
  return Math.max(0, bodyAp + tb);
}

/**
 * Чистый расчёт ответного урона Тарана от цели ≥ машины (Поглощение цели + 1d5/1d10 − таланты).
 */
export function calculateRamCounterDamage({
  targetAbsorption = 0,
  fast = false,
  ramCounterReduce = 0,
  dieRoll = 0
} = {}) {
  const dieFormula = fast ? "1d10" : "1d5";
  const baseAbs = Math.max(0, Number(targetAbsorption) || 0);
  const reduce = Math.max(0, Number(ramCounterReduce) || 0);
  const rollVal = Math.max(0, Number(dieRoll) || 0);
  const total = Math.max(0, baseAbs + rollVal - reduce);
  return { dieFormula, baseAbs, reduce, rollVal, total };
}

export async function showRamDialog(actor) {
  if (actor.type !== "vehicle") return;
  const der     = actor.system.derived || {};
  const frontAP = Number(der.armour?.front ?? actor.system.armour?.front) || 0;
  const rm      = der.ramMods || {};
  const ct      = der.crewTalents || {};
  const dmgCode = rm.damageType === "rending" ? "R" : rm.damageType === "energy" ? "E" : rm.damageType === "blast" ? "X" : "I(Cr)";
  const pen     = Number(rm.pen) || 0;
  const bonusD  = Math.max(0, Number(rm.bonusDice) || 0);
  const bonusFlat = Number(rm.bonusFlat) || 0;
  const counterRed = Math.max(0, Number(rm.counterReduce ?? ct.ramCounterReduce) || 0);
  const noDodge = Boolean(rm.noDodgeBonus || der.traitFlags?.spikes);

  const firstTarget = [...(globalThis.game?.user?.targets ?? [])]
    .map(t => t.actor ?? t.document?.actor).find(Boolean) || null;
  const detectedAbs = detectTargetRamAbsorption(firstTarget);
  const targetSize = firstTarget?.type === "vehicle"
    ? Number(firstTarget.system?.derived?.sizeTotal ?? firstTarget.system?.size ?? 0)
    : Number(firstTarget?.system?.sizeTotal ?? firstTarget?.system?.size ?? 0);
  const selfSize = Number(der.sizeTotal ?? actor.system?.size ?? 0);
  const defaultBig = firstTarget ? (targetSize >= selfSize) : false;

  const modBits = [];
  if (rm.damageType) modBits.push(`тип ${dmgCode}`);
  if (pen > 0)       modBits.push(`Pen ${pen}`);
  if (bonusD > 0)    modBits.push(`+${bonusD}d10 урона`);
  if (bonusFlat)     modBits.push(`${bonusFlat > 0 ? "+" : ""}${bonusFlat} к урону`);
  if (counterRed > 0) modBits.push(`−${counterRed} ответного урона`);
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
          <select id="ram-big">
            <option value="0"${defaultBig ? "" : " selected"}>Нет — цель &lt; машины</option>
            <option value="1"${defaultBig ? " selected" : ""}>Да — цель ≥ машины (ответный удар)</option>
          </select>
        </div>
        <div class="atk-dlg-row"><label>Поглощение / AP цели${firstTarget ? ` (${esc(firstTarget.name)})` : ""}:</label>
          <input id="ram-tgt-abs" type="number" min="0" value="${detectedAbs}"/>
        </div>
        <label class="veh-check"><input type="checkbox" id="ram-auto-counter" checked/> Автоматически применить ответный урон в Лобовую AP (если цель ≥ машины)</label>
        ${modBits.length ? `<div class="atk-range-info" style="font-size:0.82em;">Оснащение и экипаж Тарана: <b>${esc(modBits.join(" · "))}</b>.</div>` : ""}
        <div class="atk-range-info" style="font-size:0.82em;">
          ${esc(dmgCode)}${pen ? `, Pen ${pen}` : ""}. Уклонение от Тарана ${noDodge ? "±0 (Шипы/Когти)" : "+30"}. Вираж — встречный против Operate+0.
          Крупная цель бьёт машину в лоб (Поглощение цели +1d5/1d10${counterRed ? ` −${counterRed}` : ""}).
        </div>
      </div>`,
    buttons: {
      ram: {
        icon: '<i class="fas fa-truck-monster"></i>',
        label: "Таранить!",
        callback: async html => {
          const fast = html.find("#ram-fast").val() === "1";
          const targetBigger = html.find("#ram-big").val() === "1";
          const targetAbsorption = Math.max(0, parseInt(html.find("#ram-tgt-abs").val(), 10) || 0);
          const autoApplyCounter = html.find("#ram-auto-counter").is(":checked");
          await resolveRam(actor, { fast, targetBigger, targetAbsorption, autoApplyCounter });
        }
      },
      cancel: { label: "Отмена" }
    },
    default: "ram"
  }, { classes: ["warhammer-dbc", "dialog", "wh-attack-dialog"], width: 450 }).render(true);
}

/**
 * Разрешение Тарана (бросок урона + опциональный ответный удар от крупной/прочной цели).
 */
export async function resolveRam(actor, {
  fast = false,
  targetBigger = false,
  targetAbsorption = 0,
  autoApplyCounter = false
} = {}) {
  const der       = actor.system.derived || {};
  const frontAP   = Number(der.armour?.front ?? actor.system.armour?.front) || 0;
  const rm        = der.ramMods || {};
  const ct        = der.crewTalents || {};
  const dmgType   = rm.damageType || "impact";
  const dmgCode   = dmgType === "rending" ? "R" : dmgType === "energy" ? "E" : dmgType === "blast" ? "X" : "I(Cr)";
  const dmgSub    = dmgType === "impact" ? "Cr" : "";
  const pen       = Number(rm.pen) || 0;
  const bonusDice = Math.max(0, Number(rm.bonusDice) || 0);
  const bonusFlat = Number(rm.bonusFlat) || 0;
  const counterRed = Math.max(0, Number(rm.counterReduce ?? ct.ramCounterReduce) || 0);
  const noDodge   = Boolean(rm.noDodgeBonus || der.traitFlags?.spikes);
  const dodgeMod  = noDodge ? 0 : 30;
  const diceCount = 1 + (fast ? 1 : 0) + bonusDice;
  const formula   = Array(diceCount).fill("1d10").join(" + ");
  const roll      = await new Roll(formula).evaluate();
  const rolls     = [roll];
  const dmg       = Math.max(0, frontAP + roll.total + bonusFlat);
  const attackerTokenUuid = (actor.token ?? actor.getActiveTokens?.()[0]?.document)?.uuid || "";

  let counter = null;
  let counterApplied = false;
  let counterHtml = "";
  if (targetBigger) {
    const dieFormula = fast ? "1d10" : "1d5";
    const cRoll = await new Roll(dieFormula).evaluate();
    rolls.push(cRoll);
    counter = calculateRamCounterDamage({
      targetAbsorption,
      fast,
      ramCounterReduce: counterRed,
      dieRoll: cRoll.total
    });
    if (autoApplyCounter) {
      await applyDamageToVehicle(actor, {
        rawDamage: counter.total,
        penetration: 0,
        damageType: "impact",
        subtype: "Cr",
        side: "front",
        vehicleLocation: "Корпус",
        attackerName: "Ответный удар Тарана",
        weaponName: `Таран (${dieFormula})`
      });
      counterApplied = true;
    }
    const redNote = counter.reduce > 0 ? ` − ${counter.reduce} (таланты)` : "";
    counterHtml = `<div class="roll-allout-note">
      Ответный удар крупной цели в Лобовую AP: Погл. <b>${counter.baseAbs}</b> + ${esc(dieFormula)} (<b>${counter.rollVal}</b>)${redNote} = <b>${counter.total}</b> I(Cr)${
        counterApplied ? " — <b>применён к Лобовой броне</b>." : "."
      }
      ${!counterApplied ? `<div style="margin-top:4px;"><button class="wh-apply-dmg-btn" type="button"
        data-damage="${counter.total}" data-penetration="0" data-damage-type="impact"
        data-subtype="Cr" data-hit-location="Корпус" data-vehicle-side="front"
        data-weapon-name="Ответный удар Тарана" data-attacker="${esc(actor.name)}"
        data-actor-uuid="${esc(actor.uuid || "")}">
        Применить ответный удар в Лоб: <b>${counter.total}</b> I(Cr)
      </button></div>` : ""}
    </div>`;
  } else {
    counterHtml = `<div class="roll-threshold" style="font-size:0.82em;">Цель &lt; машины: её отбрасывает на &lt;Урон до поглощения / 10 × (1 + Размер машины − Размер цели)&gt; м; меньшую на 1+ Размер — тест или сбита с ног.</div>`;
  }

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

  const diceLabel = diceCount > 1 ? `${diceCount}×1d10` : "1d10";
  const diceDetail = `${fast ? "разгон +1d10" : ""}${fast && bonusDice ? ", " : ""}${bonusDice ? `оснащ./таланты +${bonusDice}d10` : ""}`;
  const targetUuids = [...(globalThis.game?.user?.targets ?? [])]
    .map(t => t?.document?.uuid || t?.uuid || "")
    .filter(Boolean);

  if (globalThis.ChatMessage?.create) {
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker?.({ actor }) || { alias: actor.name || "Техника" },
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
          <div class="roll-threshold">Урон ${esc(dmgCode)}${pen ? `, Pen ${pen}` : ""}: Лоб.AP <b>${frontAP}</b> + <b>${roll.total}</b> (${esc(diceLabel)}${diceDetail ? `: ${esc(diceDetail)}` : ""})${bonusFlat ? ` ${bonusFlat > 0 ? "+" : "−"} <b>${Math.abs(bonusFlat)}</b>` : ""} = <b>${dmg}</b></div>
          <div class="roll-dice">${rollIcon("dice", "#6fe6ff")}${esc(diceLabel)}: <b>${roll.total}</b></div>
          ${counterHtml}
          ${defenseBtns}
          ${applyBtn}
        </div>`,
      rolls, sound: globalThis.CONFIG?.sounds?.dice
    }, chatMode()));
  }

  return { dmg, pen, dmgType, diceCount, bonusFlat, counter, counterApplied };
}
