// module/sheets/character/noosphere-actions.mjs
// ═════════════════════════════════════════════════════════════════════════════
//  Интерактивные действия Ноосферы (стр. 368), Инфограждение предметов,
//  зарядка Электу-Индукторами (стр. 367) и Техномистические таланты (стр. 105–106).
// ═════════════════════════════════════════════════════════════════════════════

import { inOwnerTurn } from "../../helpers/document-turn.mjs";
import { ELECTOO_SOURCES } from "../../constants/noosphere-hacking.mjs";
import { resolveActorFrameState } from "../../constants/implant-mechanics.mjs";
import { rollIcon } from "../../constants/roll-icons.mjs";
import { techIcon } from "../../constants/tech-icons.mjs";
import { WhDialog } from "../../helpers/dialog.mjs";
import { esc } from "../../helpers/html.mjs";
import { sendGmRequest } from "../../helpers/socket-auth.mjs";
import { evalTest, testOpts } from "../../helpers/test.mjs";
import { _degWord, applyChatMode, chatMode } from "../../helpers/utils.mjs";
import {
  canItemBeInfoWarded,
  computeActorCyberDefense,
  computeElectooProfile,
  evaluateElectooRecharge,
  evaluateInfoWarding,
  evaluateNoosphericScan,
  isCyberEligibleItem,
  normalizeItemCyber
} from "../../helpers/noosphere-hacking.mjs";

/** Применить патч system.cyber.* к предмету (напрямую владельцем/ГМом или через GM-релей). */
export async function applyCyberItemPatch(targetActor, item, patch) {
  if (!targetActor || !item || !patch || !Object.keys(patch).length) return false;
  if (game.user?.isGM || targetActor.isOwner) {
    await item.update(patch);
    return true;
  }
  if (!game.users?.activeGM) {
    ui.notifications?.warn("Нужен активный ГМ, чтобы изменить статус предмета на чужом акторе.");
    return false;
  }
  try {
    await sendGmRequest("whCyberItemPatch", {
      actorUuid: targetActor.uuid,
      itemId: item.id,
      patch,
      sceneId: canvas?.scene?.id || ""
    });
    return true;
  } catch (err) {
    console.warn("warhammer-dbc | applyCyberItemPatch:", err);
    ui.notifications?.warn(`Не удалось обновить предмет через ГМ-релей: ${err?.message || err}`);
    return false;
  }
}

/** Собрать список доступных акторов-целей (сам актор + токены на сцене). */
export function collectNoosphereTargetActors(selfActor) {
  const seen = new Set();
  const out = [];
  const targetIds = new Set([...(game.user?.targets ?? [])].map(t => t.actor?.uuid).filter(Boolean));
  const push = (actor, labelPrefix = "") => {
    if (!actor?.uuid || seen.has(actor.uuid)) return;
    seen.add(actor.uuid);
    out.push({
      uuid: actor.uuid,
      name: `${labelPrefix}${actor.name}`,
      actor,
      isSelf: actor.uuid === selfActor?.uuid,
      isTargeted: targetIds.has(actor.uuid)
    });
  };
  for (const t of (game.user?.targets ?? [])) {
    if (t.actor) push(t.actor, "🎯 ");
  }
  if (selfActor) push(selfActor, "★ ");
  for (const tok of (canvas?.tokens?.placeables ?? [])) {
    if (!tok?.actor) continue;
    if (!game.user?.isGM && tok.document?.hidden) continue;
    push(tok.actor, "");
  }
  return out;
}

/** 1. Ноосферное Сканирование (стр. 368): 1/Раунд, Tech-Use(P)+0 + Аплинк + Инфо Бдение. */
export async function runNoosphericScan(actor, { quick = false } = {}) {
  if (!actor) return null;
  const def = computeActorCyberDefense(actor);
  if (!def.connected) {
    ui.notifications?.warn("Вы отключены от Ноосферы! Подключитесь свободным действием на вкладке ТЕХ.");
    return null;
  }

  const doRoll = (options = {}) => inOwnerTurn(actor, "scan", async () => {
    const def = computeActorCyberDefense(actor);
    if (!def.connected || !actor.isOwner) {
      ui.notifications?.warn("Для сканирования нужны подключение к Ноосфере и доступ к листу.");
      return null;
    }
    const combat = game.combat;
    const round = combat?.started ? `${combat.id}:${combat.round}` : null;
    const last = actor.getFlag("warhammer-dbc", "scanAttempt");
    const reroll = round && last?.round === round;
    if (reroll) {
      if (!last.retry || !def.hasGlimpseOfOmniscience || !(actor.system.cognition?.value >= 1)) {
        ui.notifications?.warn("Попытка Ноосферного Сканирования в этом раунде уже использована.");
        return null;
      }
      const repeat = await foundry.applications.api.DialogV2.confirm({
        window: { title: "Проблеск Всеведенья" },
        content: "<p>Повторить предыдущий тест Ноосферного Сканирования за 1 ⚙?</p>",
        rejectClose: false
      });
      if (!repeat || round !== `${game.combat?.id}:${game.combat?.round}` ||
          !computeActorCyberDefense(actor).connected || !(actor.system.cognition?.value >= 1)) return null;
    }
    const { extraMod = 0, whisperX = 0, cogOcc = 0, dataquake = false } = reroll ? last.options : options;
    const r1 = await new Roll("1d100").evaluate();
    const rolls = [r1];
    let r2 = null;
    if (def.hasInfoVigil) {
      r2 = await new Roll("1d100").evaluate();
      rolls.push(r2);
    }
    const res = evaluateNoosphericScan({
      actor,
      rollValue: r1.total,
      rollValue2: r2?.total ?? null,
      extraMod,
      targetWhisperX: whisperX,
      targetCogOccultaris: cogOcc,
      dataquake
    });
    const patch = {};
    if (res.success) patch["system.noosphere.scannedRound"] = true;
    if (round) patch["flags.warhammer-dbc.scanAttempt"] = {
      round, options: { extraMod, whisperX, cogOcc, dataquake },
      retry: !reroll && !res.detected && !!res.canGlimpseReroll
    };
    if (reroll) patch["system.cognition.value"] = actor.system.cognition.value - 1;
    if (Object.keys(patch).length) await actor.update(patch);
    const dice = (await Promise.all(rolls.map(r => r.render()))).join("");
    const modBits = [
      `Tech-Use(P): <b>${res.baseSkill}</b>`,
      res.uplinkMod ? `${res.uplinkMod > 0 ? "+" : ""}${res.uplinkMod} (Аплинк)` : "",
      res.quakeMod ? `−20 (Дататрясение)` : "",
      res.extraMod ? `${res.extraMod > 0 ? "+" : ""}${res.extraMod}` : ""
    ].filter(Boolean).join(" ");
    const rollTxt = r2 ? `${r1.total} / ${r2.total} → <b>${res.rollUsed}</b> (Преимущество · Инфо Бдение)` : `<b>${res.rollUsed}</b>`;
    const extras = [];
    if (res.autoIdentify && res.detected) extras.push("Инфо Бдение: засечённое Техночудо полностью распознано.");
    if (reroll) extras.push("Проблеск Всеведенья: переброс за 1 ⚙.");
    if (!reroll && !res.detected && res.canGlimpseReroll) extras.push("Проблеск Всеведенья: можно потратить 1 ⚙ для переброса Ноосферного Сканирования.");
    if (res.detected && !res.autoIdentify && res.canDecompile) extras.push("Декомпиляция: можно потратить 1 ⚙, чтобы распознать неизвестное Техночудо.");

    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor }),
      rolls,
      sound: CONFIG.sounds.dice,
      content: `<div class="wh-roll-result wh-tech-chat-card">
        <div class="roll-header">${rollIcon("radar", "#74e8ff")}Ноосферное Сканирование — ${esc(actor.name)}</div>
        <div class="roll-threshold">${modBits} → Порог: <b>${res.threshold}</b>${res.requiredDos > 1 ? ` · Требуется Успехов: <b>${res.requiredDos}</b>` : ""}</div>
        <div class="roll-dice">Бросок: ${rollTxt}</div>
        <div class="roll-outcome">${res.detected
          ? `<span class="roll-success">Засечено — ${res.dos} ${_degWord(res.dos)} (активно до начала след. Хода; можно Избегать Незримых техноатак)</span>`
          : (res.success
            ? `<span class="roll-failure">Недостаточно Успехов (${res.dos}/${res.requiredDos}) — шифрование цели скрыло код</span>`
            : `<span class="roll-failure">Провал — ${res.dof} ${_degWord(res.dof)}</span>`)}</div>
        ${extras.length ? `<div class="roll-threshold" style="font-size:0.84em;">${extras.map(esc).join("<br/>")}</div>` : ""}
        <details class="roll-dice-details"><summary>${rollIcon("chart", "#8fd0ff")}Показать кубы</summary>${dice}</details>
      </div>`
    }, chatMode()));
    return res;
  });

  if (quick) return doRoll({});

  const baseThr = def.techUsePerTotal + def.uplink.testMod;
  return new WhDialog({
    title: "Ноосферное Сканирование",
    content: `<div class="cyh-dlg nsx-dlg">
      <div class="nsx-hud">
        <div class="nsx-kpi is-pri"><span>ПОРОГ ТЕСТА</span><b id="ns-live-thr">${baseThr}%</b><small>Tech-Use(P)${def.uplink.testMod ? ` ${def.uplink.testMod > 0 ? "+" : ""}${def.uplink.testMod}` : ""}</small></div>
        <div class="nsx-kpi"><span>НУЖНО УСПЕХОВ</span><b id="ns-live-dos">1</b><small id="ns-live-dos-sub">обычная цель</small></div>
        <div class="nsx-kpi ${def.hasInfoVigil ? "is-ok" : ""}"><span>РЕЖИМ</span><b>${def.hasInfoVigil ? "2d100" : "1/Раунд"}</b><small>${def.hasInfoVigil ? "Преим. (Инфо Бдение)" : "Свободное"}</small></div>
      </div>

      <div class="nsx-what"><i class="fa-solid fa-satellite-dish"></i><span><b>Зачем нужно:</b> засекает скрытые техночудеса и ноосферные атаки до начала след. Хода — даёт право уклоняться от <b>Незримых</b> техноатак.</span></div>

      <div class="cyh-grid2">
        <label class="nsx-field">
          <span>Ситуац. модификатор (±)</span>
          <input id="ns-mod" type="number" value="0"/>
          <small>Бонус или штраф ГМа к порогу (напр. +10 / −10)</small>
        </label>
        <label class="nsx-field">
          <span>Инфо Шёпот цели (уровень)</span>
          <input id="ns-whisp" type="number" min="0" max="15" value="0"/>
          <small>Если цель скрывается: каждый уровень требует +1 Успех</small>
        </label>
      </div>

      <div class="cyh-grid2">
        <label class="nsx-field">
          <span>Шестерня Оккультарис цели</span>
          <input id="ns-cog" type="number" min="0" max="5" value="0"/>
          <small>Требуемые Успехи скрытности (0 = нет; Poor 2, Common 3, Good 4, Best 5)</small>
        </label>
        <label class="nsx-check-card">
          <input id="ns-quake" type="checkbox"/>
          <span><b>Дататрясение (−20)</b><small>Помехи в ноосфере — снижают порог теста на 20</small></span>
        </label>
      </div>

      <details class="nsx-rules">
        <summary><i class="fa-solid fa-book-open"></i> Подробные правила (DoomBC Core, стр. 368)</summary>
        <p>1/Раунд тест <b>Tech-Use(P)+0</b> с учётом модификатора Аплинка. При успехе действует до начала следующего Хода. При наличии <i>Инфо Бдения</i> бросается 2d100 с выбором лучшего результата, а засечённое Техночудо распознаётся сразу.</p>
      </details>
    </div>`,
    render: (html) => {
      const root = html?.[0] ?? html;
      const q = (s) => root.querySelector(s);
      const updateLive = () => {
        const extra = parseInt(q("#ns-mod")?.value, 10) || 0;
        const whisp = Math.max(0, parseInt(q("#ns-whisp")?.value, 10) || 0);
        const cog = Math.max(0, parseInt(q("#ns-cog")?.value, 10) || 0);
        const quake = q("#ns-quake")?.checked ? -20 : 0;
        const thr = Math.max(1, baseThr + extra + quake);
        const baseReq = Math.max(1, cog || 1);
        const needDos = baseReq + whisp;
        const thrEl = q("#ns-live-thr");
        if (thrEl) thrEl.textContent = `${thr}%`;
        const dosEl = q("#ns-live-dos");
        if (dosEl) dosEl.textContent = String(needDos);
        const subEl = q("#ns-live-dos-sub");
        if (subEl) subEl.textContent = needDos > 1 ? `база ${baseReq}${whisp ? ` + Шёпот ${whisp}` : ""}` : "обычная цель";
      };
      ["#ns-mod", "#ns-whisp", "#ns-cog", "#ns-quake"].forEach(s => {
        q(s)?.addEventListener("input", updateLive);
        q(s)?.addEventListener("change", updateLive);
      });
      updateLive();
    },
    buttons: {
      scan: {
        icon: '<i class="fa-solid fa-satellite-dish"></i>',
        label: "Сканировать",
        callback: async (html) => doRoll({
          extraMod: parseInt(html.find("#ns-mod").val(), 10) || 0,
          whisperX: Math.max(0, parseInt(html.find("#ns-whisp").val(), 10) || 0),
          cogOcc: Math.max(0, parseInt(html.find("#ns-cog").val(), 10) || 0),
          dataquake: Boolean(html.find("#ns-quake").is(":checked"))
        })
      },
      cancel: { label: "Отмена" }
    },
    default: "scan"
  }, { classes: ["dialog", "warhammer-dbc", "wh-holo", "cyh-dialog"], width: 470 }).render(true);
}

/** 2. Инфоречь (стр. 368): направленные сообщения на Бинарном Канте в Ноосфере. */
export function openInfoSpeechDialog(actor) {
  if (!actor) return;
  if (actor.system?.noosphere?.connected === false) {
    return ui.notifications?.warn("Подключитесь к Ноосфере, чтобы передавать Инфоречь.");
  }
  const players = (game.users?.contents ?? []).filter(u => u.id !== game.user?.id);
  const userChecks = players.map(u => `
    <label class="cyh-chk"><input type="checkbox" class="is-rcpt" value="${esc(u.id)}" ${u.isGM ? "checked" : ""}/><span>${esc(u.name)}${u.isGM ? " (ГМ)" : ""}</span></label>`).join("");

  new WhDialog({
    title: "Инфоречь — Бинарный Кант",
    content: `<div class="cyh-dlg nsx-dlg">
      <div class="nsx-what"><i class="fa-solid fa-tower-broadcast"></i><span><b>Скрытый канал Ноосферы:</b> текст читают только выбранные получатели; остальные в Ноосфере видят лишь факт передачи.</span></div>
      <label class="nsx-field"><span>Кому передать</span><div class="cyh-rcpt-list">${userChecks || "<em>Нет других игроков в сети</em>"}</div></label>
      <label class="nsx-field"><span>Сообщение</span><textarea id="is-msg" rows="3" placeholder="01001101... Введите передачу..."></textarea></label>
      <label class="nsx-check-card"><input id="is-ping" type="checkbox" checked/><span><b>Открытый импульс трафика</b><small>Показывает в чате, что идёт шифрованный обмен (по канону стр. 368)</small></span></label>
    </div>`,
    buttons: {
      send: {
        icon: '<i class="fa-solid fa-tower-broadcast"></i>',
        label: "Передать пакет",
        callback: async (html) => {
          const text = String(html.find("#is-msg").val() || "").trim();
          if (!text) return ui.notifications?.warn("Введите текст сообщения.");
          const rcpts = [...html.find(".is-rcpt:checked")].map(el => el.value).filter(Boolean);
          const ping = Boolean(html.find("#is-ping").is(":checked"));
          const rcptNames = rcpts.map(id => game.users?.get?.(id)?.name).filter(Boolean);
          await ChatMessage.create({
            speaker: ChatMessage.getSpeaker({ actor }),
            whisper: rcpts.length ? [...new Set([game.user.id, ...rcpts])] : [game.user.id],
            content: `<div class="wh-roll-result wh-tech-chat-card">
              <div class="roll-header">${rollIcon("gear", "#74e8ff")}Инфоречь (Бинарный Кант) · ${esc(actor.name)}</div>
              ${rcptNames.length ? `<div class="roll-threshold" style="font-size:0.8em;">Адресаты: ${esc(rcptNames.join(", "))}</div>` : ""}
              <div class="roll-threshold" style="white-space:pre-line;">${esc(text)}</div>
            </div>`
          });
          if (ping && rcptNames.length) {
            await ChatMessage.create({
              speaker: ChatMessage.getSpeaker({ actor }),
              content: `<div class="wh-roll-result wh-tech-chat-card">
                <div class="roll-threshold" style="font-size:0.82em;opacity:0.85;"><i class="fa-solid fa-network-wired"></i> <b>Ноосферный трафик:</b> замечен направленный бинарный поток от <b>${esc(actor.name)}</b> (содержание зашифровано).</div>
              </div>`
            });
          }
        }
      },
      cancel: { label: "Отмена" }
    },
    default: "send"
  }, { classes: ["dialog", "warhammer-dbc", "wh-holo", "cyh-dialog"], width: 440 }).render(true);
}

/** 3. Инфозрение (стр. 368): скан подключённых существ, вокса и устройств на сцене. */
export async function postInfoSight(actor) {
  if (!actor) return;
  if (actor.system?.noosphere?.connected === false) {
    return ui.notifications?.warn("Подключитесь к Ноосфере, чтобы использовать Инфозрение.");
  }
  const tokens = (canvas?.tokens?.placeables ?? []).filter(t => t?.actor && (game.user?.isGM || !t.document?.hidden));
  const lines = [];
  for (const tok of tokens) {
    const a = tok.actor;
    const def = computeActorCyberDefense(a);
    const linked = [...(a.items || [])].filter(i => isCyberEligibleItem(i) && (normalizeItemCyber(i.system?.cyber).noosphereLinked || (i.type === "armor" && i.system?.equipped && i.system?.armorType === "power")));
    const infected = [...(a.items || [])].filter(i => isCyberEligibleItem(i) && normalizeItemCyber(i.system?.cyber).scrapcode.state !== "none");
    if (!def.uplink.hasNoosphereAccess && !linked.length && !infected.length) continue;
    const tags = [];
    if (def.uplink.hasUplink) tags.push(def.connected ? "Ноосферный узел (Техножрец)" : "Ноосферный узел (откл.)");
    else if (def.uplink.hasFeed) tags.push("Фид Скитарии");
    if (linked.length) tags.push(`подкл. устройств: ${linked.length}`);
    if (infected.length) tags.push(`⚠ Скрапкод: ${infected.length}`);
    lines.push(`• <b>${esc(tok.name)}</b>: ${esc(tags.join(" · "))}`);
  }
  await ChatMessage.create(applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="wh-roll-result wh-tech-chat-card">
      <div class="roll-header">${rollIcon("eye", "#74e8ff")}Инфозрение — ${esc(actor.name)}</div>
      <div class="roll-threshold" style="font-size:0.84em;">Второе зрение Ноосферы (устойчиво к психическим иллюзиям без FL(Mechanicum)+20 и Mind Probe 4, стр. 368).</div>
      <div class="roll-threshold" style="font-size:0.86em;line-height:1.45;">${lines.length ? lines.join("<br/>") : "Явных активных узлов Ноосферы/вокса среди видимых токенов сцены не отмечено."}</div>
    </div>`
  }, chatMode()));
}

/** 4. Ноосферный Контроль (стр. 368): 1 ⚙, только Ноосферное Подключение (не Фид Скитарии). */
export function openNoosphericControlDialog(actor) {
  if (!actor) return;
  const def = computeActorCyberDefense(actor);
  if (!def.connected) return ui.notifications?.warn("Подключитесь к Ноосфере, чтобы использовать Ноосферный Контроль.");
  if (!def.uplink.canControl) {
    return ui.notifications?.warn("Ноосферный Контроль требует Ноосферного Подключения Имплантов Механикум (Фид Лат Скитарии не даёт доступа, стр. 368).");
  }
  const curCog = Number(actor.system?.cognition?.value) || 0;
  const targets = collectNoosphereTargetActors(actor);
  const tOpts = [`<option value="">— Внешнее устройство / вокс-бусина / терминал —</option>`]
    .concat(targets.map(t => `<option value="${esc(t.uuid)}" ${t.isTargeted ? "selected" : ""}>${esc(t.name)}</option>`)).join("");

  new WhDialog({
    title: "Ноосферный Контроль",
    content: `<div class="cyh-dlg nsx-dlg">
      <div class="nsx-hud">
        <div class="nsx-kpi is-pri"><span>ЦЕНА</span><b>1 ⚙</b><small>Когниция</small></div>
        <div class="nsx-kpi ${curCog > 0 ? "is-ok" : "is-bad"}"><span>ДОСТУПНО</span><b>${curCog} ⚙</b><small>у персонажа</small></div>
        <div class="nsx-kpi"><span>ПРИОРИТЕТ</span><b>${def.hasHastaNumerica ? "Ваш" : "Оператор"}</b><small>${def.hasHastaNumerica ? "Hasta Numerica" : "стандарт"}</small></div>
      </div>
      <div class="nsx-what"><i class="fa-solid fa-gamepad"></i><span><b>Что даёт:</b> подключение к сенсорам и командам машины или силовой брони при наличии кодов доступа (просмотр чужих чувств: <b>−30</b> к своему).</span></div>
      <label class="nsx-field"><span>Цель / носитель устройства</span><select id="nc-tgt">${tOpts}</select></label>
      <label class="nsx-field"><span>Устройство / канал</span><input id="nc-dev" type="text" placeholder="Авточувства силовой брони, вокс-бусина, турель..."/></label>
      <details class="nsx-rules">
        <summary><i class="fa-solid fa-book-open"></i> Таланты и правила (стр. 368)</summary>
        <p>${def.hasHastaNumerica ? "✓ <b>Hasta Numerica:</b> оператор цели должен выиграть встречный Tech-Use(I)+0, чтобы закрыть доступ." : "Обычный приоритет: вводы физического оператора имеют приоритет."}${def.hasPrehensileDataspike ? "<br/>✓ <b>Цепкий Даташип:</b> после рукопашного попадания союзные жрецы получают приоритетный контроль." : ""}</p>
      </details>
    </div>`,
    buttons: {
      go: {
        icon: '<i class="fa-solid fa-gamepad"></i>',
        label: "Подключиться (1 ⚙)",
        callback: async (html) => {
          const def = computeActorCyberDefense(actor);
          if (!def.connected || !def.uplink.canControl) {
            return ui.notifications?.warn("Нет подключения или доступа к Ноосферному Контролю.");
          }
          const cog = Number(actor.system?.cognition?.value) || 0;
          if (cog < 1) return ui.notifications?.warn("Недостаточно Когниции (нужно 1 ⚙).");
          await actor.update({ "system.cognition.value": cog - 1 });
          const tgtUuid = String(html.find("#nc-tgt").val() || "");
          const tgt = targets.find(t => t.uuid === tgtUuid)?.actor || null;
          const dev = String(html.find("#nc-dev").val() || "подключённое устройство").trim();
          await ChatMessage.create(applyChatMode({
            speaker: ChatMessage.getSpeaker({ actor }),
            content: `<div class="wh-roll-result wh-tech-chat-card">
              <div class="roll-header">${techIcon("cognition")} Ноосферный Контроль — ${esc(actor.name)}</div>
              <div class="roll-threshold">Потрачено <b>1 ⚙</b> · Цель: <b>${esc(tgt ? `${tgt.name} — ${dev}` : dev)}</b></div>
              <div class="roll-outcome"><span class="roll-success">Канал управления и сенсоров установлен.</span></div>
              <div class="roll-threshold" style="font-size:0.84em;">${def.hasHastaNumerica
                ? "Hasta Numerica: чтобы заблокировать доступ, оператор должен выиграть встречный тест Tech-Use(I)+0."
                : "Вводы физического оператора имеют приоритет."} При фокусировке на чужих сенсорах: <b>−30</b> на соответствующее собственное чувство.</div>
            </div>`
          }, chatMode()));
        }
      },
      cancel: { label: "Отмена" }
    },
    default: "go"
  }, { classes: ["dialog", "warhammer-dbc", "wh-holo", "cyh-dialog"], width: 460 }).render(true);
}

/** 5. Инфограждение предмета (стр. 368): ½ смены, Tech-Use+0 без инструментов (кроме Топора Омниссии), без Unnatural I, ceil(DoS/2). */
export function openInfoWardingDialog(actor) {
  if (!actor) return;
  const def = computeActorCyberDefense(actor);
  if (!def.connected) return ui.notifications?.warn("Подключитесь к Ноосфере, чтобы наложить Инфограждение.");
  const targets = collectNoosphereTargetActors(actor);
  const tOpts = targets.map(t => `<option value="${esc(t.uuid)}" ${t.isTargeted || (!targets.some(x => x.isTargeted) && t.isSelf) ? "selected" : ""}>${esc(t.name)}</option>`).join("");

  const renderItemOpts = (targetActor) => {
    const items = [...(targetActor?.items || [])].filter(isCyberEligibleItem);
    if (!items.length) return `<option value="">— Нет технологических предметов —</option>`;
    return items.map(it => {
      const check = canItemBeInfoWarded(it, targetActor);
      const curWard = normalizeItemCyber(it.system?.cyber).infoWard;
      const tag = !check.allowed ? " [ЗАПРЕЩЕНО стр.368]" : (curWard > 0 ? ` [сейчас Инф.${curWard}]` : "");
      return `<option value="${esc(it.id)}" ${!check.allowed ? "disabled" : ""}>${esc(it.name)}${esc(tag)}</option>`;
    }).join("");
  };

  const baseWardThr = def.techUseTotal + def.uplink.testMod;
  const axeBonus = def.omnissiahAxe?.bonus || 0;

  new WhDialog({
    title: "Инфограждение предмета",
    content: `<div class="cyh-dlg nsx-dlg">
      <div class="nsx-hud">
        <div class="nsx-kpi is-pri"><span>ПОРОГ ТЕСТА</span><b id="iw-live-thr">${baseWardThr + axeBonus}%</b><small>Tech-Use(I), без Unn. I</small></div>
        <div class="nsx-kpi"><span>ТЕКУЩАЯ ЗАЩИТА</span><b id="iw-live-cur">—</b><small id="iw-live-status">выберите предмет</small></div>
        <div class="nsx-kpi"><span>ВРЕМЯ</span><b>4 ч</b><small>½ смены</small></div>
      </div>

      <div class="nsx-what"><i class="fa-solid fa-shield-halved"></i><span><b>Зачем нужно:</b> ставит защитный барьер от взлома и Ноотеургии — взломщику придётся набрать больше Успехов, чем рейтинг Инфограждения.</span></div>

      <div class="nsx-scale">
        ${resolveActorFrameState(actor).noHalfInfoWarding
          ? `<span><b>1 Усп.</b> → Инф. 1</span>
             <span><b>2 Усп.</b> → Инф. 2</span>
             <span><b>3 Усп.</b> → Инф. 3</span>
             <span><b>Полные Усп. (Фрейм Ремесленника)</b></span>`
          : `<span><b>1–2 Усп.</b> → Инф. 1</span>
             <span><b>3–4 Усп.</b> → Инф. 2</span>
             <span><b>5–6 Усп.</b> → Инф. 3</span>
             <span><b>⌈Усп. ÷ 2⌉</b></span>`}
      </div>

      <div class="cyh-grid2">
        <label class="nsx-field"><span>Владелец предмета</span><select id="iw-actor">${tOpts}</select></label>
        <label class="nsx-field"><span>Технологический предмет</span><select id="iw-item"></select></label>
      </div>

      <div class="cyh-grid2">
        <label class="nsx-field">
          <span>Ситуац. модификатор (±)</span>
          <input id="iw-mod" type="number" value="0"/>
          <small>Обычные инструменты не дают бонус</small>
        </label>
        ${def.omnissiahAxe
          ? `<label class="nsx-check-card"><input id="iw-axe" type="checkbox" checked/><span><b>Топор Омниссии (+${axeBonus})</b><small>Единственный инструмент, дающий бонус</small></span></label>`
          : `<div class="nsx-info-box"><i class="fa-solid fa-ban"></i><span>Топора Омниссии нет — бонусы инструментов не применяются.</span></div>`}
      </div>

      <details class="nsx-rules">
        <summary><i class="fa-solid fa-book-open"></i> Подробные правила (DoomBC Core, стр. 368)</summary>
        <p>Ритуал длится ½ смены (4 ч), тест <b>Tech-Use(I)+0</b> без бонусов обычных инструментов и <b>без Unnatural I</b> в подсчёте Успехов. Итоговый рейтинг: <b>⌈Успехи ÷ 2⌉</b>. Нельзя наложить на Импланты Механикум и подключённую к ним бионику/кибернетику.</p>
      </details>
    </div>`,
    render: (html) => {
      const root = html?.[0] ?? html;
      const q = (s) => root.querySelector(s);
      const updateLive = () => {
        const extra = parseInt(q("#iw-mod")?.value, 10) || 0;
        const useAxe = q("#iw-axe")?.checked ? axeBonus : 0;
        const thr = Math.max(1, baseWardThr + useAxe + extra);
        const thrEl = q("#iw-live-thr");
        if (thrEl) thrEl.textContent = `${thr}%`;

        const uuid = String(q("#iw-actor")?.value || "");
        const targetActor = targets.find(t => t.uuid === uuid)?.actor || actor;
        const itemId = String(q("#iw-item")?.value || "");
        const item = targetActor?.items?.get?.(itemId) || null;
        const curEl = q("#iw-live-cur");
        const stEl = q("#iw-live-status");
        if (!item) {
          if (curEl) curEl.textContent = "—";
          if (stEl) stEl.textContent = "нет предмета";
          return;
        }
        const curWard = normalizeItemCyber(item.system?.cyber).infoWard;
        const check = canItemBeInfoWarded(item, targetActor);
        if (curEl) curEl.textContent = curWard > 0 ? `Инф. ${curWard}` : "Нет (0)";
        if (stEl) stEl.textContent = check.allowed ? "можно защитить" : "запрещено стр. 368";
      };
      const syncItems = () => {
        const uuid = String(q("#iw-actor")?.value || "");
        const a = targets.find(t => t.uuid === uuid)?.actor || actor;
        const sel = q("#iw-item");
        if (sel) sel.innerHTML = renderItemOpts(a);
        updateLive();
      };
      q("#iw-actor")?.addEventListener("change", syncItems);
      q("#iw-item")?.addEventListener("change", updateLive);
      q("#iw-mod")?.addEventListener("input", updateLive);
      q("#iw-axe")?.addEventListener("change", updateLive);
      syncItems();
    },
    buttons: {
      ward: {
        icon: '<i class="fa-solid fa-shield-halved"></i>',
        label: "Наложить Инфограждение",
        callback: async (html) => {
          const uuid = String(html.find("#iw-actor").val() || "");
          const targetActor = targets.find(t => t.uuid === uuid)?.actor || actor;
          const itemId = String(html.find("#iw-item").val() || "");
          const item = targetActor?.items?.get?.(itemId);
          if (!item) return ui.notifications?.warn("Выберите допустимый технологический предмет.");
          const extraMod = parseInt(html.find("#iw-mod").val(), 10) || 0;
          const useAxe = Boolean(html.find("#iw-axe").is(":checked"));
          const roll = await new Roll("1d100").evaluate();
          const res = evaluateInfoWarding({ actor, item, ownerActor: targetActor, rollValue: roll.total, extraMod, useOmnissiahAxe: useAxe });
          if (!res.allowed) return ui.notifications?.warn(res.blockedReason);
          let applied = false;
          if (res.success && res.wardRating > 0) {
            applied = await applyCyberItemPatch(targetActor, item, {
              "system.cyber.infoWard": res.wardRating,
              "system.cyber.wardedBy": actor.name
            });
          }
          const dice = await roll.render();
          const bits = [
            `Tech-Use(I): <b>${res.baseTech}</b>`,
            res.uplinkMod ? `${res.uplinkMod > 0 ? "+" : ""}${res.uplinkMod} (Аплинк)` : "",
            res.omnissiahAxeBonus ? `+${res.omnissiahAxeBonus} (Топор Омниссии)` : "",
            res.extraMod ? `${res.extraMod > 0 ? "+" : ""}${res.extraMod}` : ""
          ].filter(Boolean).join(" ");
          await ChatMessage.create(applyChatMode({
            speaker: ChatMessage.getSpeaker({ actor }),
            rolls: [roll],
            sound: CONFIG.sounds.dice,
            content: `<div class="wh-roll-result wh-tech-chat-card">
              <div class="roll-header">${rollIcon("shield", "#5fd39a")}Инфограждение: ${esc(item.name)}</div>
              <div class="roll-threshold">${bits} → Порог: <b>${res.threshold}</b> (без Unnatural I, ½ смены)</div>
              <div class="roll-dice">Бросок: <b>${res.rollValue}</b></div>
              <div class="roll-outcome">${res.success
                ? `<span class="roll-success">Успех (${res.rawDos} Усп. → ${res.noHalfInfoWarding ? "полные Усп., Фрейм Ремесленника" : `⌈${res.rawDos}/2⌉`} = <b>Инфограждение ${res.wardRating}</b>)${applied ? " · записано на предмет" : ""}</span>`
                : `<span class="roll-failure">Провал (${res.dof} ${_degWord(res.dof)}) — Инфограждение не наложено.</span>`}</div>
              <details class="roll-dice-details"><summary>${rollIcon("chart", "#8fd0ff")}Показать кубы</summary>${dice}</details>
            </div>`
          }, chatMode()));
        }
      },
      cancel: { label: "Отмена" }
    },
    default: "ward"
  }, { classes: ["dialog", "warhammer-dbc", "wh-holo", "cyh-dialog"], width: 495 }).render(true);
}

/** 6. Зарядка Катушки Потенции Электу-Индукторами (таблица стр. 367 + Мотивные Банки). */
export function openElectooRechargeDialog(actor) {
  if (!actor) return;
  const prof = computeElectooProfile(actor);
  if (!prof.available) {
    return ui.notifications?.warn("Для зарядки нужны Электу-Индукторы (Импланты Механикум).");
  }
  const srcOpts = ELECTOO_SOURCES.map(s =>
    `<option value="${esc(s.key)}">${esc(s.label)} — лимит ${s.limit} ⚡ (разряд: ${esc(s.drain)})</option>`
  ).join("");
  const baseTech = computeActorCyberDefense(actor).techUseTotal;

  const baseChargeThr = baseTech + (prof.totalMod || 0);
  const curEn = Number(actor.system?.energy?.value) || 0;
  const maxEn = Number(actor.system?.energy?.maxTotal ?? actor.system?.energy?.max) || 0;
  const initSrc = ELECTOO_SOURCES[0] || { limit: 1, drain: "—" };

  new WhDialog({
    title: "Зарядка Катушки Потенции",
    content: `<div class="cyh-dlg nsx-dlg">
      <div class="nsx-hud">
        <div class="nsx-kpi is-pri"><span>ПОРОГ ТЕСТА</span><b id="el-live-thr">${baseChargeThr}%</b><small>Tech-Use(I)</small></div>
        <div class="nsx-kpi is-ok"><span>ЛИМИТ ИСТОЧНИКА</span><b id="el-live-lim">+${initSrc.limit} ⚡</b><small id="el-live-drain">${esc(initSrc.drain)}</small></div>
        <div class="nsx-kpi"><span>КАТУШКА</span><b>${curEn}/${maxEn} ⚡</b><small>${esc(prof.actionLabel)}</small></div>
      </div>
      <div class="nsx-what"><i class="fa-solid fa-bolt"></i><span><b>Эффект:</b> восстанавливает <b>+1 ⚡</b> за каждый Успех теста до лимита выбранного источника.${prof.unctorBatteryFree ? " Унктор Когнис (Best): от батарей — свободно." : ""}</span></div>
      <label class="nsx-field"><span>Источник питания</span><select id="el-src">${srcOpts}</select></label>
      <label class="nsx-field"><span>Доп. модификатор (±)</span><input id="el-mod" type="number" value="0"/><small>Ситуационный бонус/штраф ГМа к порогу</small></label>
    </div>`,
    render: (html) => {
      const root = html?.[0] ?? html;
      const q = (s) => root.querySelector(s);
      const updateLive = () => {
        const extra = parseInt(q("#el-mod")?.value, 10) || 0;
        const srcKey = q("#el-src")?.value;
        const src = ELECTOO_SOURCES.find(s => s.key === srcKey) || initSrc;
        const thrEl = q("#el-live-thr");
        if (thrEl) thrEl.textContent = `${Math.max(1, baseChargeThr + extra)}%`;
        const limEl = q("#el-live-lim");
        if (limEl) limEl.textContent = `+${src.limit} ⚡`;
        const drEl = q("#el-live-drain");
        if (drEl) drEl.textContent = src.drain;
      };
      q("#el-src")?.addEventListener("change", updateLive);
      q("#el-mod")?.addEventListener("input", updateLive);
      updateLive();
    },
    buttons: {
      charge: {
        icon: '<i class="fa-solid fa-bolt"></i>',
        label: "Зарядить Катушку",
        callback: async (html) => {
          const sourceKey = String(html.find("#el-src").val() || "lasBattery");
          const extraMod = parseInt(html.find("#el-mod").val(), 10) || 0;
          const roll = await new Roll("1d100").evaluate();
          const res = evaluateElectooRecharge({ actor, sourceKey, rollValue: roll.total, extraMod });
          if (!res.available) return ui.notifications?.warn(res.blockedReason);
          if (res.actualGain > 0 && actor.isOwner) {
            await actor.update({ "system.energy.value": res.nextEnergy });
          }
          const dice = await roll.render();
          await ChatMessage.create(applyChatMode({
            speaker: ChatMessage.getSpeaker({ actor }),
            rolls: [roll],
            sound: CONFIG.sounds.dice,
            content: `<div class="wh-roll-result wh-tech-chat-card">
              <div class="roll-header">${techIcon("energy")} Зарядка Катушки: ${esc(res.source.label)}</div>
              <div class="roll-threshold">Tech-Use(I): <b>${res.baseSkill}</b>${res.profile.totalMod ? ` ${res.profile.totalMod > 0 ? "+" : ""}${res.profile.totalMod}` : ""}${extraMod ? ` ${extraMod > 0 ? "+" : ""}${extraMod}` : ""} → Порог: <b>${res.threshold}</b> · Лимит: ${res.source.limit} ⚡</div>
              <div class="roll-dice">Бросок: <b>${res.rollValue}</b></div>
              <div class="roll-outcome">${res.success
                ? `<span class="roll-success">Восстановлено +${res.actualGain} ⚡ (Усп. ${res.dos}, катушка ${res.nextEnergy}/${res.maxEnergy}). Разряд источника: ${esc(res.source.drain)}.</span>`
                : `<span class="roll-failure">Провал (${res.dof} ${_degWord(res.dof)}) — энергия не получена.</span>`}</div>
              <details class="roll-dice-details"><summary>${rollIcon("chart", "#8fd0ff")}Показать кубы</summary>${dice}</details>
            </div>`
          }, chatMode()));
        }
      },
      cancel: { label: "Отмена" }
    },
    default: "charge"
  }, { classes: ["dialog", "warhammer-dbc", "wh-holo", "cyh-dialog"], width: 470 }).render(true);
}

/** Сумма списания, начисления и отчёта всегда одна. */
function transferAmount(actor, ally, key, requested) {
  const fail = msg => { ui.notifications?.warn(msg); return 0; };
  if (!ally?.system?.[key] || ![...game.user.targets].some(t => t.actor?.uuid === ally.uuid)) {
    return fail("Выберите союзника с подходящим запасом ресурса.");
  }
  if (key === "cognition" && (!computeActorCyberDefense(actor).connected || !computeActorCyberDefense(ally).connected)) {
    return fail("Оба участника должны быть подключены к Ноосфере.");
  }
  const pool = ally.system[key];
  const max = Number(pool.maxTotal ?? pool.max) || 0;
  const amount = Math.min(requested, Math.max(0, max - Number(pool.value || 0)));
  if (!amount) return fail("У союзника нет места для этого ресурса.");
  if (!(actor.system[key]?.value >= amount)) return fail("Недостаточно ресурса для передачи.");
  return amount;
}

function transferResource(actor, ally, key, requested) {
  const apply = async () => {
    const n = transferAmount(actor, ally, key, requested);
    if (!n) return 0;
    const from = Number(actor.system[key].value);
    const path = `system.${key}.value`;
    await actor.update({ [path]: from - n });
    if (Number(actor.system[key].value) !== from - n) {
      ui.notifications?.warn("Списание отменено, ресурс не передан.");
      return 0;
    }
    if (!ally.isOwner) {
      ui.notifications?.warn(`Нет прав на лист ${ally.name} — союзник или ГМ должен начислить +${n} вручную.`);
      return n;
    }
    const credited = Number(ally.system[key].value || 0) + n;
    try {
      await ally.update({ [path]: credited });
    } catch (error) {
      await actor.update({ [path]: from });
      throw error;
    }
    if (Number(ally.system[key].value) !== credited) {
      await actor.update({ [path]: from });
      ui.notifications?.warn("Начисление отменено, перевод не выполнен.");
      return 0;
    }
    return n;
  };
  if (!ally?.isOwner) return inOwnerTurn(actor, "transfer", apply);
  // Один порядок блокировок для встречных переводов.
  const [a, b] = [actor, ally].sort((a, b) => a.uuid.localeCompare(b.uuid));
  return inOwnerTurn(a, "transfer", () => inOwnerTurn(b, "transfer", apply));
}

/** 7. Быстрые действия Техномистических талантов: Разгон (Overclock), Облачная Когниция, Мотивное Причастие (стр. 105–106). */
export async function runTechnomysticAction(actor, kind) {
  if (!actor) return;
  const ib = Math.max(1, Number(actor.system?.characteristics?.int?.bonus) || 1);

  if (kind === "overclock") {
    const curEn = Number(actor.system?.energy?.value) || 0;
    const curCog = Number(actor.system?.cognition?.value) || 0;
    const maxCog = Number(actor.system?.cognition?.max) || ib;
    new WhDialog({
      title: "🔥 Разгон / Overclock (стр. 106)",
      content: `<div class="cyh-dlg">
        <div class="cyh-hint">1/Ход свободным действием: потратить <b>1 ⚡</b> (есть ${curEn}), чтобы восстановить до <b>${ib} ⚙</b> (сейчас ${curCog}/${maxCog}). За каждую восстановленную ⚙ персонаж получает <b>2 урона в I</b>!</div>
        <label><span>Сколько Когниции восстановить (1–${ib})</span><input id="oc-n" type="number" min="1" max="${ib}" value="${Math.min(ib, Math.max(1, maxCog - curCog))}"/></label>
      </div>`,
      buttons: {
        go: {
          icon: '<i class="fa-solid fa-fire"></i>',
          label: "Разогнать (1 ⚡)",
          callback: async (html) => {
            const current = Number(actor.system?.cognition?.value) || 0;
            const maxCog = Number(actor.system?.cognition?.max) || 0;
            const n = Math.min(maxCog - current, ib, Math.max(1, parseInt(html.find("#oc-n").val(), 10) || 1));
            if (n <= 0) return ui.notifications?.warn("Запас Когниции уже полон.");
            const enNow = Number(actor.system?.energy?.value) || 0;
            if (enNow < 1) return ui.notifications?.warn("Недостаточно Энергии (нужно 1 ⚡).");
            const intDmg = Number(actor.system?.charDamage?.int) || 0;
            const nextCog = current + n;
            await actor.update({
              "system.energy.value": enNow - 1,
              "system.cognition.value": nextCog,
              "system.charDamage.int": intDmg + n * 2
            });
            await ChatMessage.create(applyChatMode({
              speaker: ChatMessage.getSpeaker({ actor }),
              content: `<div class="wh-roll-result wh-tech-chat-card">
                <div class="roll-header">${techIcon("cognition")} Разгон (Overclock) — ${esc(actor.name)}</div>
                <div class="roll-outcome"><span class="roll-success">−1 ⚡ → +${n} ⚙ (${nextCog}/${maxCog}) · Перегрев: <b>+${n * 2} урона в I</b>.</span></div>
              </div>`
            }, chatMode()));
          }
        },
        cancel: { label: "Отмена" }
      },
      default: "go"
    }, { classes: ["dialog", "warhammer-dbc", "wh-holo", "cyh-dialog"], width: 410 }).render(true);
    return;
  }

  if (kind === "cloudCognition") {
    if (actor.system?.noosphere?.connected === false) return ui.notifications?.warn("Нужно подключение к Ноосфере.");
    const curCog = Number(actor.system?.cognition?.value) || 0;
    const ally = [...(game.user?.targets ?? [])].map(t => t.actor).find(a => a && a.uuid !== actor.uuid) || null;
    new WhDialog({
      title: "☁ Облачная Когниция (стр. 105)",
      content: `<div class="cyh-dlg">
        <div class="cyh-hint">1/Ход своб., тест <b>Tech-Use(I)+0</b>: передать до <b>2 ⚙</b> согласному подключённому к Ноосфере союзнику в I×2 м (лимит цели: ⌈½ I.b⌉ ⚙/раунд).${ally ? `<br/>Цель: <b>${esc(ally.name)}</b>` : ""}</div>
        <label><span>Передать ⚙ (1–2, есть ${curCog})</span><input id="cc-n" type="number" min="1" max="2" value="${Math.min(2, Math.max(1, curCog))}"/></label>
      </div>`,
      buttons: {
        go: {
          icon: '<i class="fa-solid fa-share-nodes"></i>',
          label: "Передать ⚙",
          callback: async (html) => {
            const requested = Math.max(1, Math.min(2, parseInt(html.find("#cc-n").val(), 10) || 1));
            if (!transferAmount(actor, ally, "cognition", requested)) return;
            const thr = computeActorCyberDefense(actor).techUseTotal;
            const roll = await new Roll("1d100").evaluate();
            const t = evalTest(roll.total, thr, testOpts(actor, "int"));
            const n = t.success ? await transferResource(actor, ally, "cognition", requested) : 0;
            if (t.success && !n) return;
            const allyCredited = ally.isOwner;
            const dice = await roll.render();
            await ChatMessage.create(applyChatMode({
              speaker: ChatMessage.getSpeaker({ actor }),
              rolls: [roll],
              sound: CONFIG.sounds.dice,
              content: `<div class="wh-roll-result wh-tech-chat-card">
                <div class="roll-header">${techIcon("cognition")} Облачная Когниция — ${esc(actor.name)}</div>
                <div class="roll-threshold">Tech-Use(I)+0: Порог <b>${thr}</b> · Бросок <b>${roll.total}</b></div>
                <div class="roll-outcome">${t.success
                  ? `<span class="roll-success">Передано ${n} ⚙${ally ? ` → ${esc(ally.name)}${allyCredited ? "" : " (начислить вручную — нет прав)"}` : " союзнику"}.</span>`
                  : `<span class="roll-failure">Провал (${t.deg} ${_degWord(t.deg)}) — синхронизация не удалась.</span>`}</div>
                <details class="roll-dice-details"><summary>${rollIcon("chart", "#8fd0ff")}Показать кубы</summary>${dice}</details>
              </div>`
            }, chatMode()));
          }
        },
        cancel: { label: "Отмена" }
      },
      default: "go"
    }, { classes: ["dialog", "warhammer-dbc", "wh-holo", "cyh-dialog"], width: 410 }).render(true);
    return;
  }

  if (kind === "motiveEucharist") {
    const curEn = Number(actor.system?.energy?.value) || 0;
    const ally = [...(game.user?.targets ?? [])].map(t => t.actor).find(a => a && a.uuid !== actor.uuid) || null;
    new WhDialog({
      title: "⚡ Мотивное Причастие (стр. 105)",
      content: `<div class="cyh-dlg">
        <div class="cyh-hint">1/Ход свободным действием без теста: передать до <b>3 ⚡</b> (есть ${curEn}) согласному персонажу в базовом контакте.${ally ? `<br/>Цель: <b>${esc(ally.name)}</b>` : ""}</div>
        <label><span>Передать ⚡ (1–3)</span><input id="me-n" type="number" min="1" max="3" value="${Math.min(3, Math.max(1, curEn))}"/></label>
      </div>`,
      buttons: {
        go: {
          icon: '<i class="fa-solid fa-bolt"></i>',
          label: "Передать ⚡",
          callback: async (html) => {
            const requested = Math.max(1, Math.min(3, parseInt(html.find("#me-n").val(), 10) || 1));
            const n = await transferResource(actor, ally, "energy", requested);
            if (!n) return;
            const allyCredited = ally.isOwner;
            await ChatMessage.create(applyChatMode({
              speaker: ChatMessage.getSpeaker({ actor }),
              content: `<div class="wh-roll-result wh-tech-chat-card">
                <div class="roll-header">${techIcon("energy")} Мотивное Причастие — ${esc(actor.name)}</div>
                <div class="roll-outcome"><span class="roll-success">Передано <b>${n} ⚡</b>${ally ? ` → ${esc(ally.name)}${allyCredited ? "" : " (начислить вручную — нет прав)"}` : " союзнику в базовом контакте"}.</span></div>
              </div>`
            }, chatMode()));
          }
        },
        cancel: { label: "Отмена" }
      },
      default: "go"
    }, { classes: ["dialog", "warhammer-dbc", "wh-holo", "cyh-dialog"], width: 400 }).render(true);
  }
}
