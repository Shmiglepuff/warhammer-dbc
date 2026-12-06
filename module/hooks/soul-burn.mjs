// module/hooks/soul-burn.mjs
// Выжигание Души (Психосиловое оружие при попадании): встречный тест W+tPR×5 vs W+tPR×5.

import { rollIcon }                from "../constants/roll-icons.mjs";
import { evalTest, testOpts }      from "../helpers/test.mjs";
import { chatMode, applyChatMode } from "../helpers/utils.mjs";
import { esc }                     from "../helpers/html.mjs";

function _resolveActorById(id) {
  return game.actors?.get(id)
    ?? canvas.tokens?.placeables?.find(t => t.actor?.id === id)?.actor
    ?? null;
}

/** Привязывает обработчик кнопки «Выжигание Души» в карточках чата. */
export function bindSoulBurnHandlers(html) {
  html.querySelectorAll(".wh-soulburn-btn").forEach(btn => {
    btn.addEventListener("click", async (ev) => {
      ev.preventDefault();
      await _resolveSoulBurn(ev.currentTarget.dataset.attackerId);
    });
  });
}

/** Инициирует Выжигание Души от псайкера по отмеченной/выбранной цели. */
export async function _resolveSoulBurn(attackerId) {
  const attacker = _resolveActorById(attackerId);
  if (!attacker) return ui.notifications.warn("⚠️ Не найден псайкер-источник.");

  const targets  = [...(game.user.targets ?? [])];
  const selected = canvas.tokens?.controlled ?? [];
  const target   = targets[0]?.actor
                 ?? selected.find(t => t.actor && t.actor.id !== attackerId)?.actor
                 ?? selected[0]?.actor;
  if (!target) return ui.notifications.warn("⚠️ Отметьте или выберите токен цели!");

  await _executeSoulBurn(attacker, target);
}

// Опозный тест W+tPR×5 vs W+tPR×5. При победе псайкера — d10 непоглощаемого
// E Dmg за каждый чистый Успех, напрямую в Раны цели (минуя броню и T.b).
async function _executeSoulBurn(attacker, target) {
  const rollMode = chatMode();
  const allRolls = [];

  const pWp = attacker.system.characteristics?.wp?.total ?? 0;
  const pPr = attacker.system.psyker?.currentRating ?? 0;
  const pEff = pWp + 5 * pPr;

  const tWp = target.system.characteristics?.wp?.total ?? 0;
  const tPr = target.system.psyker?.currentRating ?? 0;
  const tEff = tWp + 5 * tPr;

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
    const curW  = target.system.wounds?.value    ?? 0;
    const curC  = target.system.wounds?.critical ?? 0;
    // Непоглощаемый урон напрямую в Раны (затем в Критические)
    let newW = curW, newC = curC;
    if (curW >= dmg) newW = curW - dmg;
    else { newC = curC + (dmg - curW); newW = 0; }
    await target.update({ "system.wounds.value": newW, "system.wounds.critical": newC, "system.wounds.firstAidUsed": false });

    const maxW   = target.system.wounds?.max ?? 0;
    const isDaemon = target.type === "daemon" || target.type === "demonPrince"
      || target.items?.some(i => i.type === "trait" && /^Daemonic\b|Демонический/i.test(i.name));
    const deathThreshold = maxW + (isDaemon ? 1 : 7);   // стр. 290: живые −(Макс+7), демоны −(Макс+1)
    const soulDestroyed  = newC >= deathThreshold;
    dmgNote = `
      <div class="roll-damage-section">
        <div class="roll-damage-label">${rollIcon("fire","#ff8a3a")}Непоглощаемый E урон: <b>${dmg}</b> (${net}d10 за ${net} Успех(ов))</div>
        <div class="roll-threshold">Раны: <b>${curW}</b> → <b>${newW}</b>${newC > curC ? ` | Крит. раны: <b>${newC}</b>` : ""}</div>
        ${soulDestroyed ? `<div class="roll-threshold" style="color:#ff7a6b;"><b>${rollIcon("skull","#ff6b6b")}Душа разорвана на куски — цель уничтожена!</b></div>` : ""}
      </div>`;
  }

  const messageData = applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor: attacker }),
    content: `
      <div class="wh-roll-result">
        <div class="roll-header">${rollIcon("fire","#ff8a3a")}Выжигание Души → ${esc(target.name)}</div>
        <div class="roll-threshold">Псайкер W+tPR×5 → Порог <b>${pEff}</b> | Бросок <b>${pRv}</b>
          ${pSucc ? `<span class="roll-success">(успех, ${pDoS} ст.)</span>` : `<span class="roll-failure">(провал)</span>`}</div>
        <div class="roll-threshold">Цель W+tPR×5 → Порог <b>${tEff}</b> | Бросок <b>${tRv}</b>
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
