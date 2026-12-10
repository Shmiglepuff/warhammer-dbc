// module/sheets/character/noosphere-actions.mjs
// ═════════════════════════════════════════════════════════════════════════════
//  Интерактивные действия Ноосферы (стр. 368), Инфограждение предметов,
//  зарядка Электу-Индукторами (стр. 367) и Техномистические таланты (стр. 105–106).
// ═════════════════════════════════════════════════════════════════════════════

import { ELECTOO_SOURCES } from "../../constants/noosphere-hacking.mjs";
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

  const doRoll = async ({ extraMod = 0, whisperX = 0, cogOcc = 0, dataquake = false } = {}) => {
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
    if (res.success && actor.isOwner) {
      await actor.update({ "system.noosphere.scannedRound": true });
    }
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
    if (!res.detected && res.canGlimpseReroll) extras.push("Проблеск Всеведенья: можно потратить 1 ⚙ для переброса Ноосферного Сканирования.");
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
  };

  if (quick) return doRoll({});

  const baseThr = def.techUsePerTotal + def.uplink.testMod;
  return new WhDialog({
    title: "📡 Ноосферное Сканирование (стр. 368)",
    content: `<div class="cyh-dlg">
      <div class="cyh-hint">1/Раунд, тест <b>Tech-Use(P)+0</b> (база <b>${baseThr}</b>${def.hasInfoVigil ? " · Преимущество от Инфо Бдения" : ""}). При успехе активно до начала следующего Хода.</div>
      <div class="cyh-grid2">
        <label><span>Доп. модификатор (±)</span><input id="ns-mod" type="number" value="0"/></label>
        <label><span>Инфо Шёпот цели (X)</span><input id="ns-whisp" type="number" min="0" max="15" value="0"/></label>
      </div>
      <div class="cyh-grid2">
        <label><span>Шестерня Оккультарис (Усп.)</span><input id="ns-cog" type="number" min="0" max="5" value="0" placeholder="0 (обычно 1)"/></label>
        <label class="cyh-chk"><input id="ns-quake" type="checkbox"/><span>Дататрясение (−20)</span></label>
      </div>
    </div>`,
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
  }, { classes: ["dialog", "warhammer-dbc", "wh-holo", "cyh-dialog"], width: 420 }).render(true);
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
    title: "🗣 Инфоречь — Бинарный Кант (стр. 368)",
    content: `<div class="cyh-dlg">
      <div class="cyh-hint">Направленный пакет на Бинарном Канте: содержание читают только адресаты, но остальные подключённые к Ноосфере видят сам факт обмена данными.</div>
      <label><span>Получатели</span><div class="cyh-rcpt-list">${userChecks || "<em>Нет других игроков в сети</em>"}</div></label>
      <label><span>Сообщение (Бинарный Кант)</span><textarea id="is-msg" rows="3" placeholder="01001101... Введите передачу..."></textarea></label>
      <label class="cyh-chk"><input id="is-ping" type="checkbox" checked/><span>Показать открытый импульс трафика в Ноосфере (по канону стр. 368)</span></label>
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
    title: "🕹 Ноосферный Контроль (1 ⚙, стр. 368)",
    content: `<div class="cyh-dlg">
      <div class="cyh-hint">При наличии кодов вокс-доступа трата <b>1 ⚙</b> (есть ${curCog} ⚙) даёт доступ к сенсорам и командам подключённой машины/силовой брони. При просмотре чужих чувств: <b>−30</b> на соответствующее своё чувство.</div>
      <label><span>Цель / носитель устройства</span><select id="nc-tgt">${tOpts}</select></label>
      <label><span>Устройство / канал</span><input id="nc-dev" type="text" placeholder="Авточувства силовой брони, вокс-бусина, турель..."/></label>
      <div class="cyh-note">
        ${def.hasHastaNumerica ? "✓ <b>Hasta Numerica:</b> оператор цели должен выиграть встречный Tech-Use(I)+0, чтобы закрыть доступ.<br/>" : "Обычный приоритет: вводы настоящего оператора имеют приоритет.<br/>"}
        ${def.hasPrehensileDataspike ? "✓ <b>Цепкий Даташип:</b> после рукопашного попадания союзные жрецы получают приоритетный контроль." : ""}
      </div>
    </div>`,
    buttons: {
      go: {
        icon: '<i class="fa-solid fa-gamepad"></i>',
        label: "Подключиться (1 ⚙)",
        callback: async (html) => {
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

  new WhDialog({
    title: "🛡 Инфограждение предмета (½ смены, стр. 368)",
    content: `<div class="cyh-dlg">
      <div class="cyh-hint">
        <b>Правила DoomBC Core (стр. 368):</b> ½ смены (4 ч), тест <b>Tech-Use(I)+0</b> (${def.techUseTotal}${def.uplink.testMod ? ` ${def.uplink.testMod > 0 ? "+" : ""}${def.uplink.testMod} Аплинк` : ""})
        <b>БЕЗ бонусов от механических инструментов</b> (кроме Комби-Инструмента Топора Омниссии).
        Успехи <b>НЕ учитывают Unnatural I</b> и делятся пополам с округлением вверх (<b>⌈Усп. ÷ 2⌉</b>).
        Нельзя наложить на Импланты Механикум и подключённую к ним бионику/кибернетику.
      </div>
      <label><span>Владелец предмета</span><select id="iw-actor">${tOpts}</select></label>
      <label><span>Технологический предмет</span><select id="iw-item"></select></label>
      <div class="cyh-grid2">
        <label><span>Ситуат. модификатор (±)</span><input id="iw-mod" type="number" value="0"/></label>
        ${def.omnissiahAxe
          ? `<label class="cyh-chk"><input id="iw-axe" type="checkbox" checked/><span>Топор Омниссии (+${def.omnissiahAxe.bonus})</span></label>`
          : `<div class="cyh-note">Топора Омниссии нет: бонусы инструментов не применимы.</div>`}
      </div>
    </div>`,
    render: (html) => {
      const syncItems = () => {
        const uuid = String(html.find("#iw-actor").val() || "");
        const a = targets.find(t => t.uuid === uuid)?.actor || actor;
        html.find("#iw-item").html(renderItemOpts(a));
      };
      html.find("#iw-actor").on("change", syncItems);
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
                ? `<span class="roll-success">Успех (${res.rawDos} Усп. → ⌈${res.rawDos}/2⌉ = <b>Инфограждение ${res.wardRating}</b>)${applied ? " · записано на предмет" : ""}</span>`
                : `<span class="roll-failure">Провал (${res.dof} ${_degWord(res.dof)}) — Инфограждение не наложено.</span>`}</div>
              <details class="roll-dice-details"><summary>${rollIcon("chart", "#8fd0ff")}Показать кубы</summary>${dice}</details>
            </div>`
          }, chatMode()));
        }
      },
      cancel: { label: "Отмена" }
    },
    default: "ward"
  }, { classes: ["dialog", "warhammer-dbc", "wh-holo", "cyh-dialog"], width: 480 }).render(true);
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

  new WhDialog({
    title: "⚡ Электу-Индукторы — Зарядка Катушки (стр. 367)",
    content: `<div class="cyh-dlg">
      <div class="cyh-hint">
        Действие: <b>${esc(prof.actionLabel)}</b>${prof.unctorBatteryFree ? " · Унктор Когнис (Best): от батарейного оружия — свободным действием" : ""}.
        Тест: <b>Tech-Use(I)+0</b> (${baseTech}${prof.qualityMod ? ` ${prof.qualityMod > 0 ? "+" : ""}${prof.qualityMod} Индукторы` : ""}${prof.banksMod ? ` +${prof.banksMod} Мотивные Банки` : ""}).
        Восстанавливает 1 ⚡ за Успех до лимита источника.
      </div>
      <label><span>Источник питания (таблица стр. 367)</span><select id="el-src">${srcOpts}</select></label>
      <label><span>Доп. модификатор (±)</span><input id="el-mod" type="number" value="0"/></label>
    </div>`,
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
            const n = Math.max(1, Math.min(ib, parseInt(html.find("#oc-n").val(), 10) || 1));
            const enNow = Number(actor.system?.energy?.value) || 0;
            if (enNow < 1) return ui.notifications?.warn("Недостаточно Энергии (нужно 1 ⚡).");
            const intDmg = Number(actor.system?.charDamage?.int) || 0;
            const nextCog = Math.min(maxCog, (Number(actor.system?.cognition?.value) || 0) + n);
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
            const n = Math.max(1, Math.min(2, parseInt(html.find("#cc-n").val(), 10) || 1));
            const cogNow = Number(actor.system?.cognition?.value) || 0;
            if (cogNow < n) return ui.notifications?.warn(`Недостаточно Когниции (${cogNow}/${n}).`);
            const thr = computeActorCyberDefense(actor).techUseTotal;
            const roll = await new Roll("1d100").evaluate();
            const t = evalTest(roll.total, thr, testOpts(actor, "int"));
            if (t.success) {
              await actor.update({ "system.cognition.value": cogNow - n });
              if (ally?.isOwner && ally.system?.cognition) {
                const am = Number(ally.system.cognition.max) || 0;
                const av = Number(ally.system.cognition.value) || 0;
                await ally.update({ "system.cognition.value": am > 0 ? Math.min(am, av + n) : av + n });
              }
            }
            const dice = await roll.render();
            await ChatMessage.create(applyChatMode({
              speaker: ChatMessage.getSpeaker({ actor }),
              rolls: [roll],
              sound: CONFIG.sounds.dice,
              content: `<div class="wh-roll-result wh-tech-chat-card">
                <div class="roll-header">${techIcon("cognition")} Облачная Когниция — ${esc(actor.name)}</div>
                <div class="roll-threshold">Tech-Use(I)+0: Порог <b>${thr}</b> · Бросок <b>${roll.total}</b></div>
                <div class="roll-outcome">${t.success
                  ? `<span class="roll-success">Передано ${n} ⚙${ally ? ` → ${esc(ally.name)}` : " союзнику"}.</span>`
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
            const n = Math.max(1, Math.min(3, parseInt(html.find("#me-n").val(), 10) || 1));
            const enNow = Number(actor.system?.energy?.value) || 0;
            if (enNow < n) return ui.notifications?.warn(`Недостаточно Энергии (${enNow}/${n}).`);
            await actor.update({ "system.energy.value": enNow - n });
            if (ally?.isOwner && ally.system?.energy) {
              const am = Number(ally.system.energy.maxTotal ?? ally.system.energy.max) || 0;
              const av = Number(ally.system.energy.value) || 0;
              await ally.update({ "system.energy.value": am > 0 ? Math.min(am, av + n) : av + n });
            }
            await ChatMessage.create(applyChatMode({
              speaker: ChatMessage.getSpeaker({ actor }),
              content: `<div class="wh-roll-result wh-tech-chat-card">
                <div class="roll-header">${techIcon("energy")} Мотивное Причастие — ${esc(actor.name)}</div>
                <div class="roll-outcome"><span class="roll-success">Передано <b>${n} ⚡</b>${ally ? ` → ${esc(ally.name)}` : " союзнику в базовом контакте"}.</span></div>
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
