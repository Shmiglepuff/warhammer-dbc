import { GRIPS, MELEE_STANCES, MELEE_TECHNIQUES, gripEffects, parseGrips } from "../constants/combat.mjs";
import { CHARACTERISTICS }                  from "../constants/characteristics.mjs";
import { qualityEffects }                   from "../constants/quality.mjs";
import { talentFatigueRules }               from "../constants/talent-mechanics.mjs";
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
    const melee = [...(actor.items ?? [])].filter(i => i.type === "weapon" && i.system?.equipped && (i.system.weaponClass === "melee" || i.system.weaponClass === "thrown"));
    weapon = melee.find(w => w.id === mainId) || melee.find(w => w.id === offId) || melee[0] || null;
  }

  // Определяем характеристику по умолчанию (Повалить — Athletics(S), остальные — WS)
  const defaultChar = isKnock ? "s" : "ws";
  const baseVal     = isKnock ? athTotal : wsTotal;

  // Автомодификаторы (стр. 32, 38-39, 43, 68): Усталость, Стойка, Лёжа, Хват, Оружие
  const autoNotes = [];
  let autoMod = 0;
  const fatVal = actor.system.fatigue?.value ?? 0;
  if (fatVal >= 1) {
    const fRule = talentFatigueRules(actor);
    const fatImm = fRule.ignorePenalty || (fRule.mentalOnly && defaultChar !== "s" && defaultChar !== "ws");
    if (!fatImm) { autoMod -= 10; autoNotes.push("усталость −10"); }
  }
  const stance = actor.system.meleeStance || "standard";
  if (defaultChar === "ws") {
    const stWs = MELEE_STANCES[stance]?.wsBonus ?? 0;
    if (stWs) { autoMod += stWs; autoNotes.push(`стойка ${stWs > 0 ? "+" : ""}${stWs}`); }
    if (actor.system.conditions?.prone) { autoMod -= 20; autoNotes.push("лежит −20"); }
  } else if (defaultChar === "s" && stance === "springing") {
    autoMod -= 10; autoNotes.push("Пружинящая стойка −10");
  }
  if (weapon) {
    const grips = parseGrips(weapon.system?.grips);
    const prim = grips[0] || "";
    const gripKey = weapon.getFlag?.("warhammer-dbc", "hudGrip") || prim;
    const isSec = !!prim && gripKey !== prim;
    const gDef = GRIPS[gripKey] ? gripEffects(gripKey, isSec) : null;
    if (defaultChar === "ws") {
      const qMod = qualityEffects(weapon).auto.testMod || 0;
      const mMod = getModEffects(actor, weapon).attackMod || 0;
      const wBon = (Number(weapon.system?.attackBonus) || 0) + qMod + mMod;
      if (wBon) { autoMod += wBon; autoNotes.push(`оружие ${wBon > 0 ? "+" : ""}${wBon}`); }
      if (isFeint && gripKey === "Об") {
        autoMod += 10; autoNotes.push("Обратный хват (Финт) +10");
      } else if (gDef?.ws) {
        autoMod += gDef.ws; autoNotes.push(`хват ${gDef.ws > 0 ? "+" : ""}${gDef.ws}`);
      }
      if (isDisarm && /whip|flail|кнут|цеп|кистен|плёт/i.test(`${weapon.name} ${weapon.system?.weaponType || ""}`)) {
        autoMod += 10; autoNotes.push("кнут/кистень +10");
      }
    } else if (isKnock && gripKey === "2р" && isSec) {
      autoMod += 10; autoNotes.push("хват 2р (вторичный) +10");
    }
  }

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
        ${autoNotes.length
          ? `<div class="atk-range-info" style="margin-bottom:6px;font-size:0.84em;">Учтено автоматически: <b>${autoNotes.join(", ")}</b></div>`
          : ""}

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
      // При смене характеристики — обновляем базовое значение
      html.find("#contest-char").on("change", ev => {
        const key = ev.currentTarget.value;
        const val = (isKnock && key === "s") ? athTotal : (actor.system.characteristics[key]?.total ?? 0);
        html.find("#contest-self").val(val);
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