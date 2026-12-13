import { GRIPS, MELEE_STANCES, MELEE_TECHNIQUES, gripEffects, resolveWeaponGrips } from "../constants/combat.mjs";
import { CHARACTERISTICS }                  from "../constants/characteristics.mjs";
import { qualityEffects }                   from "../constants/quality.mjs";
import { evaluateFatiguePenalty }           from "../helpers/fatigue.mjs";
import { getModEffects }                    from "./weapon-mods.mjs";
import { handWeaponIds }                    from "./hand-shield.mjs";
import { _degWord }                         from "../helpers/utils.mjs";
import { rollIcon }                         from "../constants/roll-icons.mjs";
import { evalTest, testOpts }               from "../helpers/test.mjs";
import { chatMode, applyChatMode }          from "../helpers/utils.mjs";
import { WhDialog as Dialog }               from "../helpers/dialog.mjs";

export async function _showContestDialog(actor, techDef, weapon = null) {
  const wsTotal  = actor.system.characteristics.ws?.total ?? 0;
  const athTotal = actor.system.skills?.athletics?.total ?? (actor.system.characteristics.s?.total ?? 0);
  const isKnock  = techDef.label === "Повалить";
  const isFeint  = techDef.label === "Финт";
  const isDisarm = techDef.label === "Обезоружить";

  // Определяем активное рукопашное оружие (если не передано)
  if (!weapon) {
    const { mainId, offId } = handWeaponIds(actor);
    const melee = [...(actor.items ?? [])].filter(i => i.type === "weapon" && i.system?.equipped && (i.system.weaponClass === "melee" || (i.system.weaponClass === "thrown" && i.system.weaponType !== "grenade")));
    weapon = melee.find(w => w.id === mainId) || melee.find(w => w.id === offId) || melee[0] || null;
  }

  // Определяем характеристику по умолчанию (Повалить — Athletics(S), остальные — WS)
  const defaultChar = isKnock ? "s" : "ws";
  const baseVal     = isKnock ? athTotal : wsTotal;

  // Автомодификаторы (стр. 32, 38-39, 43, 68): Усталость, Стойка, Лёжа, Хват, Оружие.
  // Вынесено в функцию, чтобы корректно пересчитываться при смене характеристики в диалоге.
  const computeAutoForChar = (charKey) => {
    const notes = [];
    let mod = 0;
    const fatEval = evaluateFatiguePenalty(actor, charKey);
    if (fatEval.penalty !== 0) {
      mod += fatEval.penalty;
      notes.push(`усталость ${fatEval.penalty >= 0 ? "+" : "−"}${Math.abs(fatEval.penalty)}`);
    }
    const stance = actor.system.meleeStance || "standard";
    if (charKey === "ws") {
      const stWs = MELEE_STANCES[stance]?.wsBonus ?? 0;
      if (stWs) { mod += stWs; notes.push(`стойка ${stWs > 0 ? "+" : ""}${stWs}`); }
      if (actor.system.conditions?.prone) { mod -= 20; notes.push("лежит −20"); }
    } else if (charKey === "s" && stance === "springing") {
      mod -= 10; notes.push("Пружинящая стойка −10");
    }
    if (weapon) {
      const grips = resolveWeaponGrips(weapon);
      const prim = grips[0] || "";
      const gripKey = weapon.getFlag?.("warhammer-dbc", "hudGrip") || prim;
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
        if (isDisarm && /whip|flail|кнут|цеп|кистен|плёт/i.test(`${weapon.name} ${weapon.system?.weaponType || ""}`)) {
          mod += 10; notes.push("кнут/кистень +10");
        }
      } else if (isKnock && charKey === "s" && gripKey === "2р" && isSec) {
        mod += 10; notes.push("хват 2р (вторичный) +10");
      }
    }
    return { mod, notes };
  };
  let lastAuto = computeAutoForChar(defaultChar);
  const autoMod = lastAuto.mod;
  const autoNotes = lastAuto.notes;

  // Строим опции для выбора характеристики
  const charOptions = Object.entries(CHARACTERISTICS).map(([key, meta]) => {
    const val = (isKnock && key === "s") ? athTotal : (actor.system.characteristics[key]?.total ?? 0);
    const lbl = (isKnock && key === "s") ? `Атлетика (${meta.abbr})` : `${meta.abbr} — ${meta.label}`;
    return `<option value="${key}" ${key === defaultChar ? "selected" : ""}>
      ${lbl} (${val})
    </option>`;
  }).join("");

  new Dialog({
    title: techDef.label,
    content: `
      <div class="wh-attack-form">
        <div class="atk-dlg-header">
          <span class="atk-weapon-name">${techDef.label}</span>
        </div>
        ${techDef.chatNote
          ? `<div class="atk-technique-chatnote" style="margin-bottom:6px;">
               ${techDef.chatNote}
             </div>`
          : ""}
        <div class="atk-range-info" style="margin-bottom:8px;">
          ${techDef.note}
        </div>
        <div id="contest-auto-notes" class="atk-range-info" style="margin-bottom:6px;font-size:0.84em;${autoNotes.length ? "" : "display:none;"}">Учтено автоматически: <b>${autoNotes.join(", ")}</b></div>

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
        icon: '<i class="fas fa-dice-d10"></i>', label: "Бросок!",
        callback: async html => {
          const charKey  = html.find("#contest-char").val();
          const charMeta = CHARACTERISTICS[charKey];
          const selfVal  = parseInt(html.find("#contest-self").val()) || 0;
          const mod      = parseInt(html.find("#contest-mod").val())  || 0;
          const eff      = selfVal + mod;

          const roll     = await new Roll("1d100").evaluate();
          const rv       = roll.total;
          const _t       = evalTest(rv, eff, testOpts(actor, charKey));
          const hit      = _t.success;
          const deg      = _t.deg;
          const rollMode = chatMode();
          const outcome  = hit
            ? `<span class="roll-success">Успех — ${deg} ${_degWord(deg)}</span>`
            : `<span class="roll-failure">Провал — ${deg} ${_degWord(deg)}</span>`;
          const modStr   = mod !== 0 ? ` ${mod >= 0 ? "+" : ""}${mod}` : "";
          const srcLabel = (isKnock && charKey === "s") ? "Атлетика (S)" : (charMeta?.abbr ?? charKey);

          const messageData = applyChatMode({
            speaker: ChatMessage.getSpeaker({ actor }),
            content: `
              <div class="wh-roll-result">
                <div class="roll-technique-block">${rollIcon("sword")}Приём: <b>${techDef.label}</b>
                  ${techDef.chatNote
                    ? `<div class="roll-technique-note">${techDef.chatNote}</div>`
                    : ""}
                </div>
                <div class="roll-header">${techDef.label}</div>
                <div class="roll-threshold">
                  ${srcLabel}: <b>${selfVal}</b>${modStr}
                  → Порог: <b>${eff}</b>
                </div>
                <div class="roll-dice">Бросок: <b>${rv}</b></div>
                <div class="roll-outcome">${outcome}</div>
                ${hit
                  ? `<div class="roll-location" style="font-size:0.88em;margin-top:3px;">
                       ${rollIcon("spark","#8fd0ff")}${techDef.note}
                     </div>`
                  : ""}
              </div>`,
            rolls: [roll],
            sound: CONFIG.sounds.dice
          }, rollMode);

          await ChatMessage.create(messageData);
        }
      },
      cancel: { label: "Отмена" }
    },
    default: "roll",
    render: html => {
      // При смене характеристики — обновляем базовое значение и пересчитываем автомодификаторы
      html.find("#contest-char").on("change", ev => {
        const key = ev.currentTarget.value;
        const val = (isKnock && key === "s") ? athTotal : (actor.system.characteristics[key]?.total ?? 0);
        html.find("#contest-self").val(val);
        const nextAuto = computeAutoForChar(key);
        const curMod = parseInt(html.find("#contest-mod").val()) || 0;
        html.find("#contest-mod").val(curMod - lastAuto.mod + nextAuto.mod);
        lastAuto = nextAuto;
        const notesEl = html.find("#contest-auto-notes");
        if (nextAuto.notes.length) {
          notesEl.show().find("b").text(nextAuto.notes.join(", "));
        } else {
          notesEl.hide().find("b").text("");
        }
        _updateTotal(html);
      });
      html.find("#contest-mod").on("input", () => _updateTotal(html));

      function _updateTotal(html) {
        const base = parseInt(html.find("#contest-self").val()) || 0;
        const mod  = parseInt(html.find("#contest-mod").val())  || 0;
        html.find("#contest-total-display").text(base + mod);
      }

      _updateTotal(html);
    },
    close: () => {}
  }, { classes: ["warhammer-dbc", "dialog", "wh-attack-dialog"], width: 440 }).render(true);
}