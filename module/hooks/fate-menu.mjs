// module/hooks/fate-menu.mjs
// Контекстное меню Очков Судьбы / Бесчестья / Боли по ПКМ на карточке броска в чате.

import { _executeAttackRoll } from "../combat/attack.mjs";
import { evalTest }           from "../helpers/test.mjs";
import { fateTerm, _degWord, chatMode, applyChatMode } from "../helpers/utils.mjs";

// Единый обработчик закрытия активного меню: предотвращает утечки слушателей и гонку setTimeout.
let activeCloseMenu = null;

function _makeFateMenuItem(label, enabled, tooltip = "") {
  const item = document.createElement("div");
  item.className = `wh-fate-menu-item${enabled ? "" : " is-disabled"}`;
  item.textContent = label;
  if (tooltip) item.dataset.tooltip = tooltip;
  return item;
}

/** Привязывает контекстное меню ПКМ для переброса или +10 за Очки Судьбы. */
export function attachFateContextMenu(message, html) {
  // Проверяем — есть ли в сообщении бросок WH (класс .wh-roll-result)
  if (!html.querySelector(".wh-roll-result")) return;

  html.addEventListener("contextmenu", async (ev) => {
    ev.preventDefault();
    ev.stopPropagation();

    // Аккуратно закрываем предыдущее меню (очищаем таймер и оба слушателя на document)
    if (activeCloseMenu) activeCloseMenu();
    document.querySelectorAll(".wh-fate-context-menu").forEach(m => m.remove());

    // Извлекаем данные броска из сообщения
    const rolls = message.rolls ?? [];
    if (rolls.length === 0) return;

    // Определяем актора — по speaker сообщения
    const speaker = message.speaker;
    let actor = null;
    if (speaker?.token) {
      const tokenDoc = canvas.tokens?.get(speaker.token)?.document
        ?? game.scenes?.active?.tokens?.get(speaker.token);
      actor = tokenDoc?.actor;
    }
    if (!actor && speaker?.actor) {
      actor = game.actors?.get(speaker.actor);
    }

    // Если актор не найден — пробуем по выделенному токену
    if (!actor) {
      actor = canvas.tokens?.controlled?.[0]?.actor;
    }

    // Очки судьбы (название зависит от персонажа: Судьба/Бесчестье/Боль)
    const fate     = actor?.system?.fate;
    const fateVal  = fate?.value ?? 0;
    const isOwner  = !!actor?.isOwner;
    const canSpend = Boolean(actor && isOwner && fateVal > 0);
    const ft       = fateTerm(actor?.system);
    const disabledTip = !actor
      ? "Актор не найден"
      : (!isOwner ? "Нет прав на персонажа" : `Нет ${ft.plural}`);

    // Строим меню
    const menu = document.createElement("div");
    menu.className = "wh-fate-context-menu";
    menu.style.left = `${ev.clientX}px`;
    menu.style.top = `${ev.clientY}px`;

    // Заголовок
    const header = document.createElement("div");
    header.className = "wh-fate-menu-header";
    header.textContent = `${ft.plural}${actor ? ` — ${actor.name}` : ""}`;
    menu.appendChild(header);

    // Кнопка: Потратить судьбу — переброс
    const btnReroll = _makeFateMenuItem(
      `Переброс (${ft.word}: ${fateVal})`,
      canSpend,
      !canSpend ? disabledTip : ""
    );
    menu.appendChild(btnReroll);

    // Кнопка: Потратить судьбу — +10
    const btnBonus = _makeFateMenuItem(
      `Добавить +10 (${ft.word}: ${fateVal})`,
      canSpend,
      !canSpend ? disabledTip : ""
    );
    menu.appendChild(btnBonus);

    document.body.appendChild(menu);

    // Закрытие по клику/ПКМ вне меню с полной очисткой таймера и слушателей
    let attachTimer = null;
    const closeMenu = () => {
      if (attachTimer !== null) {
        clearTimeout(attachTimer);
        attachTimer = null;
      }
      menu.remove();
      document.removeEventListener("click", closeMenu);
      document.removeEventListener("contextmenu", closeMenu);
      if (activeCloseMenu === closeMenu) activeCloseMenu = null;
    };
    activeCloseMenu = closeMenu;
    attachTimer = setTimeout(() => {
      attachTimer = null;
      document.addEventListener("click", closeMenu);
      document.addEventListener("contextmenu", closeMenu);
    }, 50);

    // ── Переброс ──────────────────────────────────────────────────────────
    btnReroll.addEventListener("click", async (ev2) => {
      ev2.stopPropagation();
      closeMenu();

      if (!canSpend) return;
      if (!actor?.isOwner) {
        return ui.notifications.warn("⚠️ Нет прав на трату Очков Судьбы этого персонажа.");
      }

      // Тратим очко судьбы
      const curFate = Number(actor.system?.fate?.value ?? fateVal);
      if (curFate <= 0) return;
      const nextFate = curFate - 1;
      await actor.update({ "system.fate.value": nextFate });

      // Если это была атака — повторяем атаку целиком (новый бросок d100,
      // место попадания, урон, кнопки защиты), а не «голый» переброс.
      const atk = message.flags?.["warhammer-dbc"]?.attack;
      if (atk) {
        const atkActor = game.actors?.get(atk.actorId) ?? actor;
        const atkItem  = atkActor?.items?.get(atk.itemId);
        if (atkItem) {
          await _executeAttackRoll(atkActor, atkItem, atk.charKey, atk.threshold,
            atk.rofMode, atk.aimTarget, { ...(atk.opts || {}), skipAmmo: true });
          ui.notifications.info(
            `✨ ${actor.name} тратит ${ft.one} на переброс атаки! Осталось: ${nextFate}`);
          return;
        }
      }

      // Перебрасываем все кости из сообщения
      const roll = rolls[0];
      if (!roll) return;

      // Строим новый бросок с той же формулой
      const newRoll = new Roll(roll.formula);
      await newRoll.evaluate();

      const rollMode = chatMode();

      // Извлекаем порог из старого сообщения
      const thresholdMatch = message.content.match(/Порог.*?<b>(\d+)<\/b>/);
      const threshold = thresholdMatch ? parseInt(thresholdMatch[1]) : null;

      const rv  = newRoll.total;
      const t   = threshold !== null ? evalTest(rv, threshold) : null;
      const hit = t ? t.success : null;
      const deg = t ? t.deg : null;

      let outcomeHtml = `<div class="roll-dice">Новый бросок: <b>${rv}</b></div>`;
      if (threshold !== null && hit !== null) {
        outcomeHtml += hit
          ? `<div class="roll-outcome"><span class="roll-success">Успех — ${deg} ${_degWord(deg)}</span></div>`
          : `<div class="roll-outcome"><span class="roll-failure">Провал — ${deg} ${_degWord(deg)}</span></div>`;
      }

      const newMessageData = applyChatMode({
        speaker: message.speaker,
        content: `
          <div class="wh-roll-result">
            <div class="roll-header">Переброс за ${ft.one}</div>
            <div class="roll-damage-meta">
              ${ft.word} потрачена (осталось: ${nextFate})
            </div>
            ${threshold !== null
              ? `<div class="roll-threshold">Порог: <b>${threshold}</b></div>`
              : ""}
            ${outcomeHtml}
          </div>`,
        rolls: [newRoll],
        sound: CONFIG.sounds.dice
      }, rollMode);

      await ChatMessage.create(newMessageData);

      ui.notifications.info(
        `✨ ${actor.name} тратит ${ft.one} на переброс! Осталось: ${nextFate}`
      );
    });

    // ── +10 к броску ──────────────────────────────────────────────────────
    btnBonus.addEventListener("click", async (ev2) => {
      ev2.stopPropagation();
      closeMenu();

      if (!canSpend) return;
      if (!actor?.isOwner) {
        return ui.notifications.warn("⚠️ Нет прав на трату Очков Судьбы этого персонажа.");
      }

      // Тратим очко судьбы
      const curFate = Number(actor.system?.fate?.value ?? fateVal);
      if (curFate <= 0) return;
      const nextFate = curFate - 1;
      await actor.update({ "system.fate.value": nextFate });

      const roll = rolls[0];
      if (!roll) return;

      const oldRv = roll.total;

      // Если это была атака — повторяем атаку целиком с улучшенным на 10
      // броском (меньше = лучше), сохраняя место попадания/урон/защиту.
      const atkB = message.flags?.["warhammer-dbc"]?.attack;
      if (atkB) {
        const atkActor = game.actors?.get(atkB.actorId) ?? actor;
        const atkItem  = atkActor?.items?.get(atkB.itemId);
        if (atkItem) {
          await _executeAttackRoll(atkActor, atkItem, atkB.charKey, atkB.threshold,
            atkB.rofMode, atkB.aimTarget,
            { ...(atkB.opts || {}), forcedRoll: Math.max(1, oldRv - 10), skipAmmo: true });
          ui.notifications.info(
            `➕ ${actor.name} тратит ${ft.one}: +10 к атаке! Осталось: ${nextFate}`);
          return;
        }
      }

      // Извлекаем порог из сообщения
      const thresholdMatch = message.content.match(/Порог.*?<b>(\d+)<\/b>/);
      const threshold = thresholdMatch ? parseInt(thresholdMatch[1]) : null;

      // Новый результат = старый − 10 (бросок стал лучше на 10)
      // В d100 меньше = лучше, поэтому вычитаем 10
      const newRv    = Math.max(1, oldRv - 10);
      const rollMode = chatMode();

      const evT = threshold !== null ? evalTest(newRv, threshold) : null;
      const hit = evT ? evT.success : null;
      const deg = evT ? evT.deg : null;

      let outcomeHtml = `
        <div class="roll-dice">
          Старый бросок: <b>${oldRv}</b> → Новый: <b>${newRv}</b>
          <span style="font-size:0.82em;color:var(--cog-phos, #6ee7b7);">(−10)</span>
        </div>`;
      if (threshold !== null && hit !== null) {
        outcomeHtml += hit
          ? `<div class="roll-outcome"><span class="roll-success">Успех — ${deg} ${_degWord(deg)}</span></div>`
          : `<div class="roll-outcome"><span class="roll-failure">Провал — ${deg} ${_degWord(deg)}</span></div>`;
      }

      // Создаём фиктивный ролл с нужным значением для записи
      const fakeRoll = new Roll(`${newRv}`);
      await fakeRoll.evaluate();

      const newMessageData = applyChatMode({
        speaker: message.speaker,
        content: `
          <div class="wh-roll-result">
            <div class="roll-header">+10 за ${ft.one}</div>
            <div class="roll-damage-meta">
              ${ft.word} потрачена (осталось: ${nextFate})
            </div>
            ${threshold !== null
              ? `<div class="roll-threshold">Порог: <b>${threshold}</b></div>`
              : ""}
            ${outcomeHtml}
          </div>`,
        rolls: [fakeRoll],
        sound: CONFIG.sounds.dice
      }, rollMode);

      await ChatMessage.create(newMessageData);

      ui.notifications.info(
        `✨ ${actor.name} тратит ${ft.one} на +10! Осталось: ${nextFate}`
      );
    });
  });
}
