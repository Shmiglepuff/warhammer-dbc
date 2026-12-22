import { reversalOptions, reverseMessage } from "../elite/reversal.mjs";
import { bladeAllowance, doubleDestiny, spendBlade } from "../elite/blades.mjs";
// module/hooks/fate-menu.mjs
// Контекстное меню Очков Судьбы / Бесчестья / Боли по ПКМ на карточке броска в чате.

import { _executeAttackRoll } from "../combat/attack.mjs";
import { runWithoutAPSpend }  from "../combat/auto-combat.mjs";
import { evalTest, testOpts, testNotes } from "../helpers/test.mjs";
import { safeUuidSync }       from "../helpers/actor-resolve.mjs";
import { fateTerm, _degWord, chatMode, applyChatMode } from "../helpers/utils.mjs";

// Единый обработчик закрытия активного меню: предотвращает утечки слушателей и гонку setTimeout.
let activeCloseMenu = null;
const pendingRerolls = new Set();

function fateRestriction(actor, message, action) {
  if (!actor) return "";
  const s = actor.system;
  if (s.race === "drukhari" && action === "bonus") return "Очки Боли нельзя тратить на Усиление.";
  if (s.conditions?.nullField && fateTerm(s).word === "Судьба") return "В нуль-поле нельзя тратить Очки Судьбы.";
  if (action !== "reroll") return "";
  const flags = message.flags?.["warhammer-dbc"];
  if (pendingRerolls.has(message.id) || flags?.fateRerolled || flags?.attack?.opts?.fateRerolled) {
    return "На этот тест переброс уже потрачен.";
  }
  const meta = extractCardTestMeta(message);
  const threshold = flags?.attack?.threshold ?? meta.threshold;
  if (_isD100Roll(message.rolls[0]) && Number.isFinite(threshold)
    && evaluateFateTest(actor, meta, message.rolls[0].total, threshold).success) {
    return "Переброс доступен только для проваленного теста.";
  }
  return "";
}

function _resolveAttackActor(atk, fallbackActor) {
  if (atk?.tokenUuid) {
    const doc = safeUuidSync(atk.tokenUuid);
    if (doc?.actor) return doc.actor;
  }
  if (atk?.actorUuid) {
    const doc = safeUuidSync(atk.actorUuid);
    const a = doc?.actor ?? doc;
    if (a) return a;
  }
  // Для несвязанного (synthetic) токена сохраняем актора токена из message.speaker.token
  if (fallbackActor && (!atk?.actorId || fallbackActor.id === atk.actorId)) {
    return fallbackActor;
  }
  return game.actors?.get(atk?.actorId) ?? fallbackActor ?? null;
}

const SINGLE_CHAR_MAP = Object.freeze({
  S: "s", "С": "s",
  T: "t", "Т": "t",
  A: "ag", "А": "ag",
  I: "int", "І": "int",
  P: "per", "Р": "per",
  W: "wp",
  F: "fel"
});

function _parseCardThreshold(content) {
  const s = String(content || "");
  const arrowMatches = [...s.matchAll(/(?:Порог|Предел)[^<]*?:?\s*<b>[-−+]?\d+<\/b>\s*→\s*<b>([-−+]?\d+)<\/b>/gi)];
  if (arrowMatches.length) {
    const n = parseInt(arrowMatches.at(-1)[1].replace("−", "-"), 10);
    if (Number.isFinite(n)) return n;
  }
  const matches = [...s.matchAll(/(?:Порог|Предел)[^<]*?:?\s*<b>([-−+]?\d+)<\/b>/gi)];
  if (!matches.length) return null;
  const n = parseInt(matches.at(-1)[1].replace("−", "-"), 10);
  return Number.isFinite(n) ? n : null;
}

const RU_CHAR_PATTERNS = [
  ["wp",  /(?:^|[^\p{L}])Сила\s+Воли(?=$|[^\p{L}])/iu],
  ["ws",  /(?:^|[^\p{L}])Ближн(?:ий|его)\s+Бо[йя](?=$|[^\p{L}])/iu],
  ["bs",  /(?:^|[^\p{L}])Дальн(?:ий|его)\s+Бо[йя](?=$|[^\p{L}])/iu],
  ["int", /(?:^|[^\p{L}])Интеллект(?:а)?(?=$|[^\p{L}])/iu],
  ["per", /(?:^|[^\p{L}])Восприяти[ея](?=$|[^\p{L}])/iu],
  ["ag",  /(?:^|[^\p{L}])Ловкост[ьи](?=$|[^\p{L}])/iu],
  ["t",   /(?:^|[^\p{L}])Стойкост[ьи](?=$|[^\p{L}])/iu],
  ["fel", /(?:^|[^\p{L}])Общительност[ьи](?=$|[^\p{L}])/iu],
  ["inf", /(?:^|[^\p{L}])Влияни[ея](?=$|[^\p{L}])/iu],
  ["s",   /(?:^|[^\p{L}])Сил[аы](?=$|[^\p{L}])/iu]
];

function _resolveCardCharKey(message) {
  const fl = message?.flags?.["warhammer-dbc"];
  const direct = fl?.testMeta?.charKey || fl?.charKey || fl?.attack?.charKey || fl?.testChar || "";
  if (direct) return String(direct).toLowerCase();
  const text = String(message?.content || "").replace(/<[^>]+>/g, " ");
  const mMulti = text.match(/\b(WS|BS|Ag|WP|Int|Per|Fel|Inf|Cor)\s*(?:[:(—–-]|[+-−]\s*\d|\s+\d)/i);
  if (mMulti) {
    const k = mMulti[1].toLowerCase();
    return k === "cor" ? "cor" : k;
  }
  const mSingle = text.match(/(?:^|[^\p{L}])([STAPWFIТАСРІ])\s*(?:[:(—–-]|[+-−]\s*\d|\s+\d)/u);
  if (mSingle && SINGLE_CHAR_MAP[mSingle[1]]) {
    return SINGLE_CHAR_MAP[mSingle[1]];
  }
  if (/(?:^|[^\p{L}])Уклонени[ея](?=$|[^\p{L}])/iu.test(text)) return "ag";
  if (/(?:^|[^\p{L}])Парировани[ея](?=$|[^\p{L}])/iu.test(text)) return "ws";
  if (/(?:^|[^\p{L}])(?:Страх(?=$|[^\p{L}])|Морал)/iu.test(text)) return "wp";
  for (const [k, rx] of RU_CHAR_PATTERNS) {
    if (rx.test(text)) return k;
  }
  return "";
}

function _resolveCardAssistants(message) {
  const fl = message?.flags?.["warhammer-dbc"];
  const rawFlag = fl?.testMeta?.assistants;
  if (Number.isFinite(Number(rawFlag))) return Math.max(0, Math.floor(Number(rawFlag)));
  const text = String(message?.content || "").replace(/<[^>]+>/g, " ");
  const mBreak = text.match(/ассистент(?:ы|ов)?\s*[:(]\s*(\d+)/iu);
  if (mBreak) return Math.max(0, parseInt(mBreak[1], 10) || 0);
  const mNote = text.match(/Ассистенты:\s*\+(\d+)\s*Успех/iu);
  if (mNote) return Math.max(0, parseInt(mNote[1], 10) || 0);
  return 0;
}

/** Извлекает контекст исходного d100-теста из флагов и HTML карточки чата. */
export function extractCardTestMeta(message) {
  const fl = message?.flags?.["warhammer-dbc"];
  const tm = fl?.testMeta || {};
  const flagThr = tm.threshold !== undefined && tm.threshold !== null ? Number(tm.threshold) : NaN;
  const threshold = Number.isFinite(flagThr) ? flagThr : _parseCardThreshold(message?.content);
  return {
    threshold,
    charKey: _resolveCardCharKey(message),
    assistants: _resolveCardAssistants(message),
    talDeg: Math.max(0, Math.floor(Number(tm.talDeg) || 0)),
    talDegX2: Boolean(tm.talDegX2)
  };
}

/** Пересчёт d100-теста при перебросе или +10 за Очко Судьбы с сохранением Unnatural, ассистентов и бонусных Успехов талантов. */
export function evaluateFateTest(actor, meta, rv, threshold) {
  const base = evalTest(rv, threshold, testOpts(actor, meta?.charKey));
  const assistN = Math.max(0, Math.floor(Number(meta?.assistants) || 0));
  const assistDeg = base.success && assistN > 0 ? assistN : 0;
  let deg = base.deg + assistDeg;
  let talBonusDeg = 0;
  if (base.success) {
    const beforeTal = deg;
    if (meta?.talDegX2) deg *= 2;
    deg += Math.max(0, Math.floor(Number(meta?.talDeg) || 0));
    talBonusDeg = deg - beforeTal;
  }
  return { ...base, deg, assistDeg, talBonusDeg };
}

function _isD100Roll(roll) {
  if (!roll) return false;
  if (/\b1d100\b/i.test(String(roll.formula || ""))) return true;
  return Boolean(roll.terms?.some?.(t => t.faces === 100));
}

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
    // Не перехватываем ПКМ по заголовку сообщения Foundry и карточкам без бросков
    if (ev.target?.closest?.(".message-header, .message-delete, .message-metadata")) return;

    const rolls = message.rolls ?? [];
    if (rolls.length === 0) return;

    ev.preventDefault();
    ev.stopPropagation();

    // Аккуратно закрываем предыдущее меню (очищаем таймер и оба слушателя на document)
    if (activeCloseMenu) activeCloseMenu();
    document.querySelectorAll(".wh-fate-context-menu").forEach(m => m.remove());

    // Определяем актора — по speaker сообщения (поддержка мульти-сцены через speaker.scene)
    const speaker = message.speaker;
    let actor = null;
    if (speaker?.token) {
      const tokenDoc = (speaker.scene ? game.scenes?.get(speaker.scene)?.tokens?.get(speaker.token) : null)
        ?? canvas.tokens?.get(speaker.token)?.document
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
    const blades = isOwner ? bladeAllowance(actor, message) : 0;
    const canSpend = Boolean(actor && isOwner && (fateVal > 0 || blades > 0));
    const ft       = fateTerm(actor?.system);
    const poolLabel = blades ? "Клинки Судьбы" : ft.word;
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

    const isAttackCard = Boolean(message.flags?.["warhammer-dbc"]?.attack);
    const hasDiceRoll  = Boolean(rolls[0]?.dice?.length || (rolls[0]?.formula && /\d*d\d+/i.test(String(rolls[0].formula))));
    const rerollBlock = fateRestriction(actor, message, "reroll");
    const bonusBlock = fateRestriction(actor, message, "bonus");
    const canReroll    = canSpend && !rerollBlock && (isAttackCard || hasDiceRoll);
    const rerollTip    = !canSpend ? disabledTip : (!canReroll ? "В карточке нет броска кубиков для переброса" : "");

    // Кнопка: Потратить судьбу — переброс
    const btnReroll = _makeFateMenuItem(
      `Переброс (${poolLabel}: ${blades || fateVal})`,
      canReroll,
      rerollBlock || rerollTip
    );
    menu.appendChild(btnReroll);

    const canAddBonus  = canSpend && !bonusBlock && (isAttackCard || _isD100Roll(rolls[0]));
    const bonusTip     = !canSpend ? disabledTip : (!canAddBonus ? "Доступно только для бросков d100" : "");

    // Кнопка: Потратить судьбу — +10
    const btnBonus = _makeFateMenuItem(
      `Добавить +10 (${poolLabel}: ${blades || fateVal})`,
      canAddBonus,
      bonusBlock || bonusTip
    );
    menu.appendChild(btnBonus);
    const flipAttack = message.flags?.["warhammer-dbc"]?.attack;
    const flipMeta = extractCardTestMeta(message);
    const flipThreshold = flipAttack?.threshold ?? flipMeta.threshold;
    if (Number.isFinite(flipThreshold)) for (const opt of reversalOptions(actor, message)) {
      const btn = _makeFateMenuItem("Обратить · " + opt.item.name.split(" / ").at(-1), true, opt.label);
      menu.appendChild(btn);
      btn.addEventListener("click", async event => {
        event.stopPropagation();
        closeMenu();
        const weapon = flipAttack && actor.items.get(flipAttack.itemId);
        if (flipAttack && (!weapon || (flipAttack.actorUuid && flipAttack.actorUuid !== actor.uuid))) return;
        const targets = (message.flags?.["warhammer-dbc"]?.targets || []).map(uuid => safeUuidSync(uuid)?.object).filter(Boolean);
        if (flipAttack && targets.length !== (message.flags?.["warhammer-dbc"]?.targets?.length ?? 0))
          return ui.notifications.warn("Исходная цель больше недоступна на сцене.");
        await reverseMessage(actor, message, opt.key, rv => evaluateFateTest(actor, flipMeta, rv, flipThreshold),
          rv => runWithoutAPSpend(actor, () => _executeAttackRoll(actor, weapon, flipAttack.charKey, flipThreshold,
            flipAttack.rofMode, flipAttack.aimTarget, { ...(flipAttack.opts || {}), forcedRoll: rv,
              eliteReversed: true, skipAmmo: true, skipAP: true }, targets)));
      });
    }

    document.body.appendChild(menu);
    const rect = menu.getBoundingClientRect();
    const pad = 8;
    const vw = window.innerWidth || document.documentElement?.clientWidth || 1280;
    const vh = window.innerHeight || document.documentElement?.clientHeight || 720;
    menu.style.left = `${Math.max(pad, Math.min(vw - rect.width - pad, ev.clientX))}px`;
    menu.style.top  = `${Math.max(pad, Math.min(vh - rect.height - pad, ev.clientY))}px`;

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

      if (!canReroll || fateRestriction(actor, message, "reroll")) return;
      if (!actor?.isOwner) {
        return ui.notifications.warn("⚠️ Нет прав на трату Очков Судьбы этого персонажа.");
      }

      const atk = message.flags?.["warhammer-dbc"]?.attack;
      const atkActor = atk ? _resolveAttackActor(atk, actor) : null;
      if (atk && atkActor && actor.uuid && atkActor.uuid && actor.uuid !== atkActor.uuid) {
        return ui.notifications.warn("⚠️ Можно тратить только Очки Судьбы самого атакующего персонажа.");
      }
      const atkItem  = atk ? atkActor?.items?.get(atk.itemId) : null;
      const roll = rolls[0];
      if (!atkItem && !hasDiceRoll) return;

      // Тратим очко судьбы только после проверки наличия броска/предмета атаки
      const curFate = Number(actor.system?.fate?.value ?? fateVal);
      const available = bladeAllowance(actor, message);
      if ((blades && !available) || (!blades && curFate <= 0)) return;
      const nextFate = (blades ? available : curFate) - 1;
      const originalMeta = extractCardTestMeta(message);
      let destiny;
      pendingRerolls.add(message.id);
      try {
        await message.setFlag("warhammer-dbc", "fateRerolled", true);
        try {
          destiny = await doubleDestiny(actor, message, atk?.charKey || originalMeta.charKey, atk?.threshold ?? originalMeta.threshold);
          if (destiny?.keep) return;
          if (blades) {
            if (!await spendBlade(actor, message)) {
              await message.unsetFlag("warhammer-dbc", "fateRerolled");
              return;
            }
          } else await actor.update({ "system.fate.value": nextFate });
        } catch (e) {
          await message.unsetFlag("warhammer-dbc", "fateRerolled");
          throw e;
        }
      } finally {
        pendingRerolls.delete(message.id);
      }

      // Если это была атака — повторяем атаку целиком (новый бросок d100,
      // место попадания, урон, кнопки защиты), не списывая повторно ОД и патроны.
      if (atk && atkItem) {
        await runWithoutAPSpend(atkActor, () =>
          _executeAttackRoll(atkActor, atkItem, atk.charKey, atk.threshold,
            atk.rofMode, atk.aimTarget, { ...(atk.opts || {}), forcedRoll: destiny?.roll.total, fateRerolled: true, skipAmmo: true, skipAP: true })
        );
        ui.notifications.info(
          `✨ ${actor.name} тратит ${blades ? "очко Клинков Судьбы" : ft.one} на переброс атаки! Осталось: ${nextFate}`);
        return;
      }

      // Строим новый бросок с той же формулой
      const newRoll = destiny?.roll ?? await new Roll(roll.formula).evaluate();

      const rollMode  = chatMode();
      const meta      = extractCardTestMeta(message);
      const threshold = meta.threshold;

      const rv  = newRoll.total;
      const t   = threshold !== null ? evaluateFateTest(actor, meta, rv, threshold) : null;
      const hit = t ? t.success : null;
      const deg = t ? t.deg : null;

      let outcomeHtml = `<div class="roll-dice">Новый бросок: <b>${rv}</b></div>`;
      if (threshold !== null && hit !== null) {
        outcomeHtml += hit
          ? `<div class="roll-outcome"><span class="roll-success">Успех — ${deg} ${_degWord(deg)}</span></div>`
          : `<div class="roll-outcome"><span class="roll-failure">Провал — ${deg} ${_degWord(deg)}</span></div>`;
        const notes = testNotes(t);
        if (notes) outcomeHtml += notes;
        if (t.talBonusDeg > 0) {
          outcomeHtml += `<div class="roll-threshold" style="font-size:0.85em;"><span class="roll-success">Таланты: +${t.talBonusDeg} Успех.</span></div>`;
        }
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
        sound: CONFIG.sounds.dice,
        flags: {
          "warhammer-dbc": {
            fateRerolled: true,
            charKey: meta.charKey,
            testMeta: { ...meta }
          }
        }
      }, rollMode);

      await ChatMessage.create(newMessageData);

      ui.notifications.info(
        `✨ ${actor.name} тратит ${ft.one} на переброс! Осталось: ${nextFate}`
      );
    });

    // ── +10 к броску (повышает порог на +10 без сдвига d100, локации попадания и критов) ──
    btnBonus.addEventListener("click", async (ev2) => {
      ev2.stopPropagation();
      closeMenu();

      if (!canAddBonus || fateRestriction(actor, message, "bonus")) return;
      if (!actor?.isOwner) {
        return ui.notifications.warn("⚠️ Нет прав на трату Очков Судьбы этого персонажа.");
      }

      const roll = rolls[0];
      if (!roll) return;

      const atkB = message.flags?.["warhammer-dbc"]?.attack;
      const atkActorB = atkB ? _resolveAttackActor(atkB, actor) : null;
      if (atkB && atkActorB && actor.uuid && atkActorB.uuid && actor.uuid !== atkActorB.uuid) {
        return ui.notifications.warn("⚠️ Можно тратить только Очки Судьбы самого атакующего персонажа.");
      }

      // Тратим очко судьбы только после проверки наличия броска и совпадения атакующего
      const curFate = Number(actor.system?.fate?.value ?? fateVal);
      const available = bladeAllowance(actor, message);
      if ((blades && !available) || (!blades && curFate <= 0)) return;
      const nextFate = (blades ? available : curFate) - 1;
      if (blades) {
        if (!await spendBlade(actor, message)) return;
      } else await actor.update({ "system.fate.value": nextFate });

      const oldRv = roll.total;

      // Если это была атака — повторяем атаку с порогом +10 и тем же значением d100,
      // чтобы не сдвигались место попадания (реверс d100) и криты 1–5 / 96+.
      if (atkB) {
        const atkItem = atkActorB?.items?.get(atkB.itemId);
        if (atkItem) {
          await runWithoutAPSpend(atkActorB, () =>
            _executeAttackRoll(atkActorB, atkItem, atkB.charKey, (Number(atkB.threshold) || 0) + 10,
              atkB.rofMode, atkB.aimTarget,
              { ...(atkB.opts || {}), forcedRoll: oldRv, skipAmmo: true, skipAP: true })
          );
          ui.notifications.info(
            `➕ ${actor.name} тратит ${blades ? "очко Клинков Судьбы" : ft.one}: +10 к атаке! Осталось: ${nextFate}`);
          return;
        }
      }

      // Извлекаем контекст теста из флагов и HTML (порог, х-ка, ассистенты, таланты)
      const meta      = extractCardTestMeta(message);
      const threshold = meta.threshold;
      const rollMode  = chatMode();

      let newThr = null;
      let shownRv = oldRv;
      let evT = null;
      let outcomeHtml = "";
      if (threshold !== null) {
        newThr = threshold + 10;
        evT = evaluateFateTest(actor, meta, oldRv, newThr);
        outcomeHtml = `<div class="roll-dice">Бросок: <b>${oldRv}</b></div>`;
      } else {
        shownRv = Math.max(1, oldRv - 10);
        outcomeHtml = `
          <div class="roll-dice">
            Старый бросок: <b>${oldRv}</b> → Новый: <b>${shownRv}</b>
            <span style="font-size:0.82em;color:var(--cog-phos, #6ee7b7);">(−10)</span>
          </div>`;
      }

      const hit = evT ? evT.success : null;
      const deg = evT ? evT.deg : null;
      if (evT && hit !== null) {
        outcomeHtml += hit
          ? `<div class="roll-outcome"><span class="roll-success">Успех — ${deg} ${_degWord(deg)}</span></div>`
          : `<div class="roll-outcome"><span class="roll-failure">Провал — ${deg} ${_degWord(deg)}</span></div>`;
        const notes = testNotes(evT);
        if (notes) outcomeHtml += notes;
        if (evT.talBonusDeg > 0) {
          outcomeHtml += `<div class="roll-threshold" style="font-size:0.85em;"><span class="roll-success">Таланты: +${evT.talBonusDeg} Успех.</span></div>`;
        }
      }

      // Создаём фиктивный ролл с сохранённым значением для записи
      const fakeRoll = new Roll(`${shownRv}`);
      await fakeRoll.evaluate();

      const newMessageData = applyChatMode({
        speaker: message.speaker,
        content: `
          <div class="wh-roll-result">
            <div class="roll-header">+10 за ${ft.one}</div>
            <div class="roll-damage-meta">
              ${ft.word} потрачена (осталось: ${nextFate})
            </div>
            ${newThr !== null
              ? `<div class="roll-threshold">Исходный порог: ${threshold} + 10 (${ft.word}) → Порог: <b>${newThr}</b></div>`
              : ""}
            ${outcomeHtml}
          </div>`,
        rolls: [fakeRoll],
        sound: CONFIG.sounds.dice,
        flags: {
          "warhammer-dbc": {
            charKey: meta.charKey,
            testMeta: {
              ...meta,
              threshold: newThr !== null ? newThr : threshold
            }
          }
        }
      }, rollMode);

      await ChatMessage.create(newMessageData);

      ui.notifications.info(
        `✨ ${actor.name} тратит ${ft.one} на +10! Осталось: ${nextFate}`
      );
    });
  });
}
