// module/sheets/daemon-actions.mjs
// Интерактивная автоматизация механик Демона (DoomBC Core, стр. 108–110, 393–394):
// 1. Атака Одержимостью (расширенный встречный тест W vs W до 5 СУ, 1d10 отпор, переход в Хост, 3d10 урон души при выходе).
// 2. Демоническое Владычество (W vs W с модификаторами стр. 393, автопровал по Inf/рангу, запись повелителя).
// 3. Применение урона Варп-Нестабильности (1d5 + Провалы) и авто-изгнание в Варп при Ранах < 0.
// 4. Демоническое Присутствие / Тест Страха в чат.
// 5. Переключение Фазы (Incorporeal) за Полудействие и Поглощение трупа во Вселении (свободное действие).

import { evalTest, testOpts } from "../helpers/test.mjs";
import { hasServitorOrCherubTrait } from "../helpers/mechanicum.mjs";
import { chatMode, applyChatMode } from "../helpers/utils.mjs";
import { esc } from "../helpers/html.mjs";
import { markDead } from "../combat/crit-fx.mjs";
import {
  DOMINION_MODIFIERS,
  hasUnnaturalWillpower,
  actorDaemonFeatures,
  resolvePossessionRound,
  computeHostEjectionInfo,
  resolveDominionAttempt,
  computeVesselFeastHeal
} from "../constants/daemon-automation.mjs";

import { inOwnerTurn } from "../helpers/document-turn.mjs";

const NS = "warhammer-dbc";

function getFlagSafe(doc, key) {
  return typeof doc?.getFlag === "function" ? doc.getFlag(NS, key) : doc?.flags?.[NS]?.[key];
}

function candidateActors(excludeId = "", byUuid = false) {
  const seen = new Set();
  const out = [];
  const push = (a, tag = "") => {
    const ref = byUuid ? a?.uuid : a?.id;
    if (!a || ref === excludeId || seen.has(ref)) return;
    if (!["character", "daemon", "demonPrince"].includes(a.type)) return;
    seen.add(ref);
    out.push({ actor: a, tag });
  };
  for (const t of (game.user?.targets || [])) push(t?.actor, "цель");
  for (const tok of (canvas?.tokens?.placeables || [])) push(tok?.actor, "сцена");
  for (const a of (game.actors || [])) push(a, "");
  return out;
}

function resolveActorByIdOrUuid(idOrUuid) {
  if (!idOrUuid) return null;
  if (typeof globalThis.fromUuidSync === "function" && String(idOrUuid).includes(".")) {
    const doc = globalThis.fromUuidSync(idOrUuid);
    if (doc?.actor) return doc.actor;
    if (doc?.system) return doc;
  }
  return game.actors?.get?.(idOrUuid) || null;
}

/** Применить непоглощаемый урон Варп-Нестабильности и автоматически изгнать демона при падении < 0 Ран (стр. 110). */
export async function applyWarpInstabilityDamage(daemon, damage, { reason = "Варп-Нестабильность", repel = false } = {}) {
  if (!daemon) return null;
  if (!daemon.isOwner && !game.user?.isGM) {
    ui.notifications?.warn("Применять урон Нестабильности может владелец демона или ГМ.");
    return null;
  }
  const dmg = Math.max(0, Math.trunc(Number(damage) || 0));
  const cur = Number(daemon.system?.wounds?.value ?? 0);
  const rawNext = cur - dmg;
  const banished = rawNext < 0;
  const nextW = Math.max(0, rawNext);

  const patch = { "system.wounds.value": nextW };
  if (repel) patch[`flags.${NS}.possessionDuel.repelApplied`] = true;
  await daemon.update(patch);
  if (banished) {
    try { await markDead(daemon); } catch (err) { console.warn("warhammer-dbc | daemon banish markDead:", err); }
    await daemon.setFlag?.(NS, "manifestTracker", null);
  }

  await ChatMessage.create(applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor: daemon }),
    content: `<div class="wh-roll-result wh-daemon-card">
      <div class="roll-header">🌀 ${esc(reason)} — ${esc(daemon.name)}</div>
      <div class="roll-threshold">Нанесено <b>${dmg}</b> непоглощаемого E Dmg (Раны: ${cur} → <b>${nextW}</b>)</div>
      <div class="roll-outcome">${banished
        ? `<span class="roll-failure">⚡ ИЗГНАН В ВАРП!</span> Раны опустились ниже 0 (${rawNext}) — демон развоплощён и выброшен обратно в Имматериум.`
        : `<span class="roll-success">Демон удержался в реальности</span> (осталось <b>${nextW}</b> Ран).`}</div>
    </div>`
  }, chatMode()));

  return { dmg, cur, nextW, banished };
}

function samePossessionTarget(duel, target) {
  return duel.targetUuid ? duel.targetUuid === target.uuid : duel.targetId === target.id;
}

/** Карточка действительна только для выдавшего её раунда и его цели. */
export async function usePossessionCard(daemon, target, command, cardId) {
  if (!daemon?.isOwner || !target || !cardId) return null;
  return inOwnerTurn(daemon, "possession", async () => {
    const duel = getFlagSafe(daemon, "possessionDuel");
    if (duel?.cardId !== cardId || !samePossessionTarget(duel, target)) return null;
    switch (command) {
      case "next":
        if (duel.status !== "ongoing") return null;
        return executePossessionRound(daemon, target, duel);
      case "repel":
        if (duel.status !== "repelled" || duel.repelApplied) return null;
        return applyWarpInstabilityDamage(daemon, duel.repelDamage, { reason: "Отпор Одержимости (1d10 E)", repel: true });
      case "host":
        if (duel.status !== "possessed") return null;
        return applyPossessionTakeover(daemon, target, duel.hostBonus);
      case "leave":
        if (!["possessed", "host"].includes(duel.status)) return null;
        return leavePossessedHost(daemon, target);
      default: return null;
    }
  });
}

/** Выполнить один раунд Атаки Одержимостью (W+0 vs W+0 до 5 СУ, стр. 109) и записать прогресс на демона. */
export async function executePossessionRound(daemon, target, { daemonMod = 0, targetMod = 0 } = {}) {
  if (!daemon || !target) return null;
  const duel = getFlagSafe(daemon, "possessionDuel") || null;
  const sameTarget = duel && duel.status === "ongoing" && samePossessionTarget(duel, target);
  const prevDaemonWins = sameTarget ? (Number(duel.daemonWins) || 0) : 0;
  const prevTargetWins = sameTarget ? (Number(duel.targetWins) || 0) : 0;
  const roundNum = sameTarget ? ((Number(duel.round) || 0) + 1) : 1;

  const dWp = Number(daemon.system?.characteristics?.wp?.total ?? daemon.system?.characteristics?.wp?.base) || 0;
  const tWp = Number(target.system?.characteristics?.wp?.total ?? target.system?.characteristics?.wp?.base) || 0;
  // Store only the manual adjustments in the duel. Each new round derives these modifiers once.
  const protectedHost = hasServitorOrCherubTrait(target);
  const dThr = dWp + (Number(daemonMod) || 0) - (protectedHost ? 20 : 0);
  const tThr = tWp + (Number(targetMod) || 0) + (protectedHost ? 40 : 0);
  const dUnnat = hasUnnaturalWillpower(daemon);
  const tUnnat = hasUnnaturalWillpower(target);

  const dRollObj = await new Roll("1d100").evaluate();
  const tRollObj = await new Roll("1d100").evaluate();
  const dOpts = testOpts(daemon, "wp");
  const tOpts = testOpts(target, "wp");

  let side = 0;
  const res = resolvePossessionRound({
    daemonRoll: dRollObj.total,
    daemonThr: dThr,
    daemonUnnatW: dUnnat,
    targetRoll: tRollObj.total,
    targetThr: tThr,
    targetUnnatW: tUnnat,
    daemonWins: prevDaemonWins,
    targetWins: prevTargetWins,
    evalFn: (r, thr) => evalTest(r, thr, (side++ === 0) ? dOpts : tOpts)
  });

  const nextState = {
    cardId: foundry.utils.randomID(), repelApplied: false, repelDamage: 0, hostBonus: 0, bonusWounds: 0,
    targetId: target.id,
    targetUuid: target.uuid || target.id,
    targetName: target.name,
    daemonWins: res.daemonWins,
    targetWins: res.targetWins,
    round: roundNum,
    status: res.status,
    daemonMod: Number(daemonMod) || 0,
    targetMod: Number(targetMod) || 0
  };

  let outcomeHtml = "";
  let extraRolls = [dRollObj, tRollObj];
  let actionButtons = "";
  const dActorUuid = esc(daemon.uuid || daemon.id);
  const tActorUuid = esc(target.uuid || target.id);

  if (res.status === "possessed") {
    const bonusWoundsRoll = await new Roll("1d10+3").evaluate();
    nextState.hostBonus = bonusWoundsRoll.total;
    extraRolls.push(bonusWoundsRoll);
    const dWb = Number(daemon.system?.characteristics?.wp?.bonus) || Math.floor(dWp / 10);
    const dInfB = Number(daemon.system?.characteristics?.inf?.bonus) || 0;
    const eject = computeHostEjectionInfo({ daemonWp: dWp, daemonWpB: dWb, daemonInfB: dInfB, hostWp: tWp });
    const ejectLine = eject.stable
      ? `W демона (${dWp}) ≥ W хоста (${tWp}) — <b>долговременное вселение</b>.`
      : `⚠️ W демона (${dWp}) &lt; W хоста (${tWp}) — выброс через <b>${esc(eject.ejectFormula)}</b> (мин. 1) Раундов (далее Incorporeal на <b>${eject.incorporealMin}</b> мин).`;

    outcomeHtml = `<span class="roll-success">⛧ ОДЕРЖИМОСТЬ ЗАВЕРШЕНА (${res.daemonWins}/5)!</span>
      <div class="dmg-tb-note">
        <b>${esc(daemon.name)}</b> захватывает тело <b>${esc(target.name)}</b>!<br/>
        • Хост получает <b>+10 S, +10 T</b> и <b>+${bonusWoundsRoll.total} Ран</b> (1d10+3), действует в Инициативу демона и использует его I/P/W (и WS/BS, если выше).<br/>
        • ${ejectLine}
      </div>`;
    actionButtons = `<div class="dx-chat-acts">
      <button type="button" class="wh-daemon-possess-host" data-card-id="${nextState.cardId}" data-actor-uuid="${dActorUuid}" data-target-uuid="${tActorUuid}" data-bonus-wounds="${bonusWoundsRoll.total}">
        <i class="fa-solid fa-skull"></i> Перевести демона в Хост (+${bonusWoundsRoll.total} Ран хосту)
      </button>
      <button type="button" class="wh-daemon-possess-leave" data-card-id="${nextState.cardId}" data-actor-uuid="${dActorUuid}" data-target-uuid="${tActorUuid}">
        <i class="fa-solid fa-door-open"></i> Покинуть Хост (3d10 урон души + 1d10 Порчи)
      </button>
    </div>`;
  } else if (res.status === "repelled") {
    const repelRoll = await new Roll("1d10").evaluate();
    nextState.repelDamage = repelRoll.total;
    extraRolls.push(repelRoll);
    outcomeHtml = `<span class="roll-failure">🛡️ ЖЕРТВА ОТБИЛА ОДЕРЖИМОСТЬ (${res.targetWins}/5)!</span>
      <div class="dmg-tb-note">
        <b>${esc(daemon.name)}</b> отброшен, не может атаковать Одержимостью <b>${esc(target.name)}</b> в течение <b>24 часов</b> и получает <b>${repelRoll.total}</b> непоглощаемого E Dmg в торс (1d10).
      </div>`;
    actionButtons = `<div class="dx-chat-acts">
      <button type="button" class="wh-daemon-possess-repel-dmg" data-card-id="${nextState.cardId}" data-target-uuid="${tActorUuid}" data-actor-uuid="${dActorUuid}" data-dmg="${repelRoll.total}">
        <i class="fa-solid fa-bolt"></i> Применить ${repelRoll.total} E Dmg демону
      </button>
    </div>`;
  } else {
    const roundLine = res.roundWinner === "daemon"
      ? `<span class="roll-success">Раунд ${roundNum}: Демон +${res.delta} СУ</span>`
      : res.roundWinner === "target"
        ? `<span class="roll-failure">Раунд ${roundNum}: Жертва +${res.delta} СУ</span>`
        : `<span>Раунд ${roundNum}: Ничья (0)</span>`;
    const tieNote = res.unnatTieIgnored
      ? `<br/><em>Правило стр. 109: Unnatural W атакующего не вызывает форсированную ничью при его проигрыше.</em>`
      : "";
    outcomeHtml = `${roundLine} · Счёт: <b>Демон ${res.daemonWins}/5</b> — <b>${esc(target.name)} ${res.targetWins}/5</b>${tieNote}`;
    actionButtons = `<div class="dx-chat-acts">
      <button type="button" class="wh-daemon-possess-next" data-card-id="${nextState.cardId}" data-actor-uuid="${dActorUuid}" data-target-uuid="${tActorUuid}" data-dmod="${Number(daemonMod) || 0}" data-tmod="${Number(targetMod) || 0}">
        <i class="fa-solid fa-dice-d20"></i> Следующий раунд Одержимости (${roundNum + 1})
      </button>
    </div>`;
  }

  await daemon.setFlag?.(NS, "possessionDuel", nextState);
  await ChatMessage.create(applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor: daemon }),
    rolls: extraRolls,
    sound: CONFIG.sounds.dice,
    content: `<div class="wh-roll-result wh-daemon-card">
      <div class="roll-header">👁️ Атака Одержимостью (Раунд ${roundNum}) — ${esc(daemon.name)} → ${esc(target.name)}</div>
      <div class="roll-threshold">
        ${protectedHost ? "Сервитор · демону −20 · жертве +40<br/>" : ""}
        Демон W: <b>${dThr}</b> → бросок <b>${dRollObj.total}</b> (${res.daemonResult.success ? `Успех ${res.daemonResult.deg}` : `Провал ${res.daemonResult.deg}`})<br/>
        Жертва W: <b>${tThr}</b> → бросок <b>${tRollObj.total}</b> (${res.targetResult.success ? `Успех ${res.targetResult.deg}` : `Провал ${res.targetResult.deg}`})
      </div>
      <div class="roll-outcome">${outcomeHtml}</div>
      ${actionButtons}
    </div>`
  }, chatMode()));

  return { res, state: nextState };
}

/** Перевести демона в форму `host` и (при наличии прав) добавить хосту бонусные Раны из 1d10+3. */
export async function applyPossessionTakeover(daemon, target, bonusWounds = 0) {
  if (!daemon) return null;
  if (!daemon.isOwner && !game.user?.isGM) {
    ui.notifications?.warn("Только владелец или ГМ может завершить вселение.");
    return null;
  }
  const bw = Math.max(0, Math.trunc(Number(bonusWounds) || 0));
  await daemon.update({ "system.form": "host" });
  const prev = getFlagSafe(daemon, "possessionDuel") || {};
  await daemon.setFlag?.(NS, "possessionDuel", {
    ...prev,
    targetId: target?.id || prev.targetId || "",
    targetUuid: target?.uuid || prev.targetUuid || "",
    targetName: target?.name || prev.targetName || "Хост",
    status: "host",
    bonusWounds: bw
  });
  let hostNote = "";
  if (target && (target.isOwner || game.user?.isGM) && bw > 0) {
    const curW = Number(target.system?.wounds?.value ?? 0);
    const maxW = Number(target.system?.wounds?.max ?? 0);
    await target.update({ "system.wounds.value": curW + bw, "system.wounds.max": maxW + bw });
    hostNote = ` Хосту добавлено +${bw} Ран (${curW + bw}/${maxW + bw}).`;
  }
  ui.notifications?.info(`${daemon.name} переведён в форму «Хост (живой)».${hostNote}`);
  return true;
}

/** Добровольный или вынужденный выход из Хоста: 3d10 урона во все Характеристики души + 1d10 Порчи выжившему хосту (стр. 109). */
export async function leavePossessedHost(daemon, target = null) {
  if (!daemon) return null;
  if (!daemon.isOwner && !game.user?.isGM) {
    ui.notifications?.warn("Только владелец или ГМ может завершить Одержимость.");
    return null;
  }
  const prev = getFlagSafe(daemon, "possessionDuel") || {};
  const host = target || resolveActorByIdOrUuid(prev.targetUuid || prev.targetId);
  const soulDmg = await new Roll("3d10").evaluate();
  const corRoll = await new Roll("1d10").evaluate();
  const dmgVal = soulDmg.total;
  const corVal = corRoll.total;

  await daemon.update({ "system.form": "trueForm" });
  await daemon.setFlag?.(NS, "possessionDuel", null);

  let appliedNote = "";
  if (host && (host.isOwner || game.user?.isGM)) {
    const upd = {};
    const charDmg = host.system?.charDamage || {};
    for (const k of ["ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel"]) {
      upd[`system.charDamage.${k}`] = (Number(charDmg[k]) || 0) + dmgVal;
    }
    const curCor = Number(host.system?.corruption?.value ?? 0);
    upd["system.corruption.value"] = Math.min(100, curCor + corVal);
    const bw = Math.max(0, Math.trunc(Number(prev.bonusWounds) || 0));
    if (bw > 0) {
      const nextMax = Math.max(1, (Number(host.system?.wounds?.max) || 1) - bw);
      upd["system.wounds.max"] = nextMax;
      upd["system.wounds.value"] = Math.min(nextMax, Number(host.system?.wounds?.value) || 0);
    }
    await host.update(upd);
    appliedNote = `<br/>На <b>${esc(host.name)}</b> применено: <b>+${dmgVal}</b> урона души во все Характеристики (WS..Fel) и <b>+${corVal}</b> Порчи.`;
  }

  await ChatMessage.create(applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor: daemon }),
    rolls: [soulDmg, corRoll],
    sound: CONFIG.sounds.dice,
    content: `<div class="wh-roll-result wh-daemon-card">
      <div class="roll-header">⛓️ Выход из Хоста — ${esc(daemon.name)}${host ? ` ↛ ${esc(host.name)}` : ""}</div>
      <div class="roll-threshold">Последствия для выжившего хоста (стр. 109): <b>${dmgVal}</b> урона во все Характеристики (3d10) + <b>${corVal}</b> Порчи (1d10)</div>
      <div class="dmg-tb-note">Урон поражает душу и восстанавливается в 12 раз медленнее обычного (<b>1 пункт за 12 часов</b>).${appliedNote}</div>
    </div>`
  }, chatMode()));

  return { dmgVal, corVal };
}

/** Открыть интерактивный диалог Атаки Одержимостью (W vs W, стр. 109). */
export async function openPossessionDialog(daemon) {
  const DialogV2 = foundry?.applications?.api?.DialogV2;
  if (!DialogV2?.wait || !daemon) return null;

  const duel = getFlagSafe(daemon, "possessionDuel") || null;
  const feat = actorDaemonFeatures(daemon);
  const cands = candidateActors(daemon.uuid, true);
  const preId = duel?.targetUuid || duel?.targetId || game.user?.targets?.first?.()?.actor?.uuid || cands[0]?.actor?.uuid || "";
  const trueNameOn = Boolean(daemon.system?.trueNameKnown);
  const curHost = duel?.status === "host" ? resolveActorByIdOrUuid(duel.targetUuid || duel.targetId) : null;

  const optsHtml = cands.length
    ? cands.map(({ actor: a, tag }) => {
      const wp = Number(a.system?.characteristics?.wp?.total ?? a.system?.characteristics?.wp?.base) || 0;
      const sel = (a.uuid === preId || a.id === preId) ? "selected" : "";
      return `<option value="${esc(a.uuid || a.id)}" ${sel}>${esc(a.name)} (W ${wp}${tag ? ` · ${tag}` : ""})</option>`;
    }).join("")
    : `<option value="">— Нет доступных персонажей в мире —</option>`;

  const duelBanner = duel?.status === "host"
    ? `<div class="dx-auto-banner is-host"><i class="fa-solid fa-skull"></i> Сейчас в Хосте: <b>${esc(duel.targetName || curHost?.name || "Хост")}</b></div>`
    : duel?.status === "ongoing"
      ? `<div class="dx-auto-banner"><i class="fa-solid fa-fire"></i> Идёт дуэль (Раунд ${duel.round}): Демон <b>${duel.daemonWins}/5</b> vs ${esc(duel.targetName)} <b>${duel.targetWins}/5</b></div>`
      : "";

  const content = `<div class="dx-auto-body">
    ${duelBanner}
    <p class="dx-auto-hint">Расширенный встречный тест <b>W+0 vs W+0</b> в конце каждого Хода демона на дистанции до <b>${feat.possessionRangeM} м</b> (W.b). Победа на <b>5 Успехов</b> — захват тела; 5 Успехов жертвы — отпор (<b>1d10 E</b> в торс демону и 24 ч запрета).</p>
    ${!feat.hasPossession ? `<p class="dx-auto-warn"><i class="fa-solid fa-triangle-exclamation"></i> У демона нет трейта <b>Possession</b> (или дара «Похититель Тел» в Истинной Форме) — бросок доступен по решению ГМа / условиям ритуала.</p>` : ""}
    <label class="dx-auto-fld">Цель Одержимости
      <select name="targetId">${optsHtml}</select>
    </label>
    <div class="dx-auto-row2">
      <label class="dx-auto-fld">Мод. W демона
        <input type="number" name="daemonMod" value="${Number(duel?.daemonMod) || 0}" step="5"/>
      </label>
      <label class="dx-auto-fld">Мод. W жертвы
        <input type="number" name="targetMod" value="${duel ? (Number(duel.targetMod) || 0) : (trueNameOn ? 30 : 0)}" step="5"/>
      </label>
    </div>
    ${trueNameOn ? `<p class="dx-auto-hint">Истинное Имя раскрыто: жертве по умолчанию добавлено <b>+30 W</b>.</p>` : ""}
  </div>`;

  const buttons = [
    {
      action: "roll",
      label: duel?.status === "ongoing" ? `Раунд ${(Number(duel.round) || 0) + 1} (W vs W)` : "Начать Одержимость",
      icon: "fa-solid fa-eye",
      default: true,
      callback: (_ev, btn) => ({
        act: "roll",
        targetId: btn?.form?.elements?.targetId?.value || "",
        daemonMod: Number(btn?.form?.elements?.daemonMod?.value) || 0,
        targetMod: Number(btn?.form?.elements?.targetMod?.value) || 0
      })
    }
  ];
  if (duel?.status === "host") {
    buttons.push({
      action: "leave",
      label: "Покинуть Хост",
      icon: "fa-solid fa-door-open",
      callback: () => ({ act: "leave" })
    });
  }
  if (duel) {
    buttons.push({
      action: "reset",
      label: "Сбросить",
      icon: "fa-solid fa-rotate-left",
      callback: () => ({ act: "reset" })
    });
  }
  buttons.push({ action: "cancel", label: "Закрыть", icon: "fa-solid fa-xmark", callback: () => null });

  const choice = await DialogV2.wait({
    window: { title: `Атака Одержимостью — ${daemon.name}`, icon: "fa-solid fa-eye" },
    classes: ["warhammer-dbc", "wh-holo", "dx-auto-dlg"],
    position: { width: 520 },
    content,
    buttons,
    rejectClose: false
  }).catch(() => null);

  if (!choice) return null;
  if (choice.act === "reset") {
    await daemon.setFlag?.(NS, "possessionDuel", null);
    ui.notifications?.info("Трекер Одержимости сброшен.");
    return null;
  }
  if (choice.act === "leave") {
    return leavePossessedHost(daemon, curHost);
  }
  const target = resolveActorByIdOrUuid(choice.targetId);
  if (!target) {
    ui.notifications?.warn("Выберите цель Одержимости.");
    return null;
  }
  return executePossessionRound(daemon, target, { daemonMod: choice.daemonMod, targetMod: choice.targetMod });
}

/** Открыть диалог Демонического Владычества (W vs W, DoomBC Core стр. 393–394). */
export async function openDominionDialog(daemon) {
  const DialogV2 = foundry?.applications?.api?.DialogV2;
  if (!DialogV2?.wait || !daemon) return null;

  const s = daemon.system || {};
  const rank = s.rank || "lesser";
  const dWp = Number(s.characteristics?.wp?.total ?? s.characteristics?.wp?.base) || 0;
  const dWb = Number(s.characteristics?.wp?.bonus) || Math.floor(dWp / 10);
  const dInf = Number(s.characteristics?.inf?.total ?? s.characteristics?.inf?.base) || 0;
  const dIb = Number(s.characteristics?.inf?.bonus) || Math.floor(dInf / 10);
  const chainsBonus = s.activeLocus === "chains" ? dInf : 0;
  const bound = getFlagSafe(daemon, "dominion") || null;
  const cands = candidateActors(daemon.id);
  const preId = game.user?.targets?.first?.()?.actor?.id || bound?.masterId || cands[0]?.actor?.id || "";

  const optsHtml = `<option value="__manual__">— Ввести W / Inf ритуалиста вручную —</option>`
    + cands.map(({ actor: a, tag }) => {
      const wp = Number(a.system?.characteristics?.wp?.total ?? a.system?.characteristics?.wp?.base) || 0;
      const inf = Number(a.system?.characteristics?.inf?.total ?? a.system?.characteristics?.inf?.base) || 0;
      const sel = a.id === preId ? "selected" : "";
      return `<option value="${esc(a.id)}" data-wp="${wp}" data-inf="${inf}" ${sel}>${esc(a.name)} (W ${wp} · Inf ${inf}${tag ? ` · ${tag}` : ""})</option>`;
    }).join("");

  const modsHtml = DOMINION_MODIFIERS.map(m => {
    const checked = (m.key === "trueName" && s.trueNameKnown) ? "checked" : "";
    const sign = m.mod > 0 ? `+${m.mod}` : String(m.mod);
    return `<label class="dx-dom-chk"><input type="checkbox" name="domMod" value="${m.mod}" ${checked}/><span>${esc(m.label)}</span><b>${sign}</b></label>`;
  }).join("");

  const boundHtml = bound?.masterName
    ? `<div class="dx-auto-banner is-bound"><i class="fa-solid fa-link"></i> Сейчас подчинён: <b>${esc(bound.masterName)}</b> (${bound.days} дн., СУ ${bound.dos}). Перехват даёт демону Преимущество и +${(Number(bound.dos) || 1) * 10} W.</div>`
    : "";

  const content = `<div class="dx-auto-body">
    ${boundHtml}
    <p class="dx-auto-hint">Встречный тест <b>W+0 vs W+0</b> (Полное действие). Победа ритуалиста подчиняет демона на <b>W.b ритуалиста дней</b>; победа демона даёт иммунитет к этому ритуалисту на <b>${Math.max(1, dWb + dIb)} дн.</b> (W.b+Inf.b).</p>
    <label class="dx-auto-fld">Ритуалист / Повелитель
      <select name="masterId" class="dx-dom-master">${optsHtml}</select>
    </label>
    <div class="dx-auto-row3">
      <label class="dx-auto-fld">Имя (вручную)<input type="text" name="manualName" value="Ритуалист"/></label>
      <label class="dx-auto-fld">W ритуалиста<input type="number" name="manualWp" value="40" min="1"/></label>
      <label class="dx-auto-fld">Inf ритуалиста<input type="number" name="manualInf" value="40" min="0"/></label>
    </div>
    <div class="dx-auto-row2">
      <label class="dx-auto-fld">Доп. мод. ритуалисту (PR / жертвы)
        <input type="number" name="extraMasterMod" value="0" step="5"/>
      </label>
      <label class="dx-auto-fld">Мод. демону (приказ +5..+30${chainsBonus ? `, Локус Цепей +${chainsBonus}` : ""})
        <input type="number" name="daemonMod" value="${chainsBonus}" step="5"/>
      </label>
    </div>
    <details class="dx-dom-mods" open>
      <summary>Канонические модификаторы призыва / Владычества (стр. 393)</summary>
      <div class="dx-dom-grid">${modsHtml}</div>
    </details>
  </div>`;

  const buttons = [
    {
      action: "roll",
      label: "Бросить Владычество (W vs W)",
      icon: "fa-solid fa-crown",
      default: true,
      callback: (_ev, btn) => {
        const f = btn?.form;
        let modSum = Number(f?.elements?.extraMasterMod?.value) || 0;
        f?.querySelectorAll?.('input[name="domMod"]:checked').forEach(cb => { modSum += Number(cb.value) || 0; });
        return {
          act: "roll",
          masterId: f?.elements?.masterId?.value || "__manual__",
          manualName: f?.elements?.manualName?.value?.trim() || "Ритуалист",
          manualWp: Number(f?.elements?.manualWp?.value) || 40,
          manualInf: Number(f?.elements?.manualInf?.value) || 0,
          masterMod: modSum,
          daemonMod: Number(f?.elements?.daemonMod?.value) || 0
        };
      }
    }
  ];
  if (bound) {
    buttons.push({
      action: "release",
      label: "Снять Владычество",
      icon: "fa-solid fa-link-slash",
      callback: () => ({ act: "release" })
    });
  }
  buttons.push({ action: "cancel", label: "Закрыть", icon: "fa-solid fa-xmark", callback: () => null });

  const choice = await DialogV2.wait({
    window: { title: `Демоническое Владычество — ${daemon.name}`, icon: "fa-solid fa-crown" },
    classes: ["warhammer-dbc", "wh-holo", "dx-auto-dlg"],
    position: { width: 580 },
    content,
    render: (_ev, dlg) => {
      const root = dlg?.element ?? dlg;
      const sel = root?.querySelector?.(".dx-dom-master");
      const mRow = root?.querySelector?.(".dx-auto-row3");
      const sync = () => {
        if (mRow && sel) mRow.style.display = sel.value === "__manual__" ? "" : "none";
      };
      sel?.addEventListener("change", sync);
      sync();
    },
    buttons,
    rejectClose: false
  }).catch(() => null);

  if (!choice) return null;
  if (choice.act === "release") {
    await daemon.setFlag?.(NS, "dominion", null);
    ui.notifications?.info(`${daemon.name} освобождён от Демонического Владычества.`);
    return null;
  }

  const masterActor = choice.masterId !== "__manual__" ? resolveActorByIdOrUuid(choice.masterId) : null;
  const masterName = masterActor?.name || choice.manualName;
  const mWp = masterActor ? (Number(masterActor.system?.characteristics?.wp?.total ?? masterActor.system?.characteristics?.wp?.base) || 0) : choice.manualWp;
  const mWb = masterActor ? (Number(masterActor.system?.characteristics?.wp?.bonus) || Math.floor(mWp / 10)) : Math.floor(mWp / 10);
  const mInf = masterActor ? (Number(masterActor.system?.characteristics?.inf?.total ?? masterActor.system?.characteristics?.inf?.base) || 0) : choice.manualInf;

  const isForeignTakeover = Boolean(bound && bound.masterId && bound.masterId !== (masterActor?.id || ""));
  const dRollObj = await new Roll("1d100").evaluate();
  const mRollObj = await new Roll("1d100").evaluate();
  const dOpts = testOpts(daemon, "wp");
  const mOpts = masterActor ? testOpts(masterActor, "wp") : {};

  let idx = 0;
  const res = resolveDominionAttempt({
    daemonRank: rank,
    daemonInf: dInf,
    daemonWp: dWp,
    daemonWpB: dWb,
    daemonInfB: dIb,
    daemonMod: choice.daemonMod,
    masterInf: mInf,
    masterWp: mWp,
    masterWpB: mWb,
    masterMod: choice.masterMod,
    daemonRoll: dRollObj.total,
    masterRoll: mRollObj.total,
    alreadyBound: isForeignTakeover,
    alreadyBoundDos: bound?.dos || 1,
    evalFn: (r, thr) => evalTest(r, thr, (idx++ === 0) ? dOpts : mOpts)
  });

  if (res.winner === "master") {
    await daemon.setFlag?.(NS, "dominion", {
      masterId: masterActor?.id || "",
      masterName,
      days: res.controlDays,
      dos: res.margin
    });
  } else if (res.winner === "daemon" && bound && (!isForeignTakeover || bound.masterName === masterName)) {
    await daemon.setFlag?.(NS, "dominion", null);
  }

  const outcomeHtml = res.autoFailed
    ? `<span class="roll-failure">АВТОПРОВАЛ ВЛАДЫЧЕСТВА!</span> ${esc(res.reason)} Иммунитет демона: <b>${res.immunityDays} дн.</b>`
    : res.winner === "master"
      ? `<span class="roll-success">⛓️ ДЕМОН ПОДЧИНЁН (+${res.margin} СУ)!</span> <b>${esc(masterName)}</b> повелевает демоном <b>${res.controlDays} дн.</b> (или до изгнания в Варп).`
      : res.winner === "daemon"
        ? `<span class="roll-failure">🔥 ДЕМОН ВЫРВАЛСЯ (+${res.margin} СУ)!</span> <b>${esc(masterName)}</b> не может подчинять этого демона <b>${res.immunityDays} дн.</b>`
        : `<span>Ничья — контроль не изменился.</span>`;

  await ChatMessage.create(applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor: daemon }),
    rolls: res.autoFailed ? [] : [dRollObj, mRollObj],
    sound: res.autoFailed ? null : CONFIG.sounds.dice,
    content: `<div class="wh-roll-result wh-daemon-card">
      <div class="roll-header">👑 Демоническое Владычество — ${esc(masterName)} → ${esc(daemon.name)}</div>
      ${res.autoFailed ? "" : `<div class="roll-threshold">
        Ритуалист W: <b>${res.masterThr}</b> (мод. ${choice.masterMod >= 0 ? "+" : ""}${choice.masterMod}) → бросок <b>${mRollObj.total}</b><br/>
        Демон W: <b>${res.daemonThr}</b>${res.boundBonus ? ` (чужое Владычество +${res.boundBonus} + Преимущество)` : ""} → бросок <b>${dRollObj.total}</b>
      </div>`}
      <div class="roll-outcome">${outcomeHtml}</div>
    </div>`
  }, chatMode()));

  return res;
}

/** Отправить в чат карточку Теста Страха (Fear X) и Демонического Присутствия с кнопкой броска для выбранного токена. */
export async function broadcastDaemonPresence(daemon) {
  if (!daemon) return null;
  const feat = actorDaemonFeatures(daemon);
  const fear = feat.fearRating;
  const fearMod = fear > 0 ? -10 * (fear - 1) : 0;
  const presPen = feat.presencePenalty;
  const presRng = feat.presenceRange;
  const isSlaanesh = daemon.system?.allegiance === "slaanesh";

  const lines = [];
  if (fear > 0) lines.push(`<b>Fear (${fear}) / Страх (${fear}):</b> тест <b>W${fearMod === 0 ? "+0" : fearMod}</b> — при провале бросок по Таблице Шока (+10 за каждый Провал).`);
  if (presPen > 0) lines.push(`<b>Daemonic Presence:</b> все смертные в радиусе <b>${presRng} м</b> получают <b>−${presPen} W</b>.`);
  if (isSlaanesh) lines.push(`<b>Alluring Presence (Слаанеш):</b> враги получают <b>−10</b> на Избегание атак демона.`);
  if (!lines.length) lines.push(`Смертные ощущают неестественное присутствие Варпа (при необходимости задайте черты <b>Fear (X)</b> или <b>Daemonic Presence</b>).`);

  const fearBtn = fear > 0
    ? `<div class="dx-chat-acts">
        <button type="button" class="wh-daemon-fear-roll" data-fear="${fear}" data-fear-mod="${fearMod}" data-presence-pen="${presPen}" data-source-name="${esc(daemon.name)}">
          <i class="fa-solid fa-skull-crossbones"></i> Пройти тест Страха (${fear}) · W${fearMod === 0 ? "+0" : fearMod}
        </button>
      </div>`
    : "";

  await ChatMessage.create(applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor: daemon }),
    content: `<div class="wh-roll-result wh-daemon-card">
      <div class="roll-header">👁️ Присутствие и Страх — ${esc(daemon.name)}</div>
      <div class="dmg-tb-note">${lines.join("<br/>")}</div>
      ${fearBtn}
    </div>`
  }, chatMode()));

  return { fear, presPen, presRng };
}

/** Переключить Трейт Phase (Incorporeal) за Полудействие (стр. 109). */
export async function toggleDaemonPhase(daemon) {
  if (!daemon) return null;
  if (!daemon.isOwner && !game.user?.isGM) {
    ui.notifications?.warn("Переключать Фазу может владелец демона или ГМ.");
    return null;
  }
  const was = Boolean(getFlagSafe(daemon, "phasedIncorporeal"));
  const next = !was;
  await daemon.setFlag?.(NS, "phasedIncorporeal", next);
  await ChatMessage.create(applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor: daemon }),
    content: `<div class="wh-roll-result wh-daemon-card">
      <div class="roll-header">👻 Фаза (Полудействие) — ${esc(daemon.name)}</div>
      <div class="roll-outcome">${next
        ? `<span class="roll-success">Перешёл в Бесплотность (Incorporeal)</span> — игнорирует обычную материю и броню, уязвим к силовому/варп/психическому оружию.`
        : `<span>Материализовался в реальности</span> — потерял состояние Бесплотности.`}</div>
    </div>`
  }, chatMode()));
  return next;
}

/** Поглощение трупа во Вселении за свободное действие (стр. 393). */
export async function openVesselFeastDialog(daemon) {
  const DialogV2 = foundry?.applications?.api?.DialogV2;
  if (!DialogV2?.prompt || !daemon) return null;

  const cur = Number(daemon.system?.wounds?.value ?? 0);
  const max = Math.max(1, Number(daemon.system?.wounds?.max ?? 1));
  const tgt = game.user?.targets?.first?.()?.actor;
  const defCorpseW = Number(tgt?.system?.wounds?.max) || 12;

  const corpseW = await DialogV2.prompt({
    window: { title: `Поглощение трупа — ${daemon.name}`, icon: "fa-solid fa-droplet" },
    classes: ["warhammer-dbc", "wh-holo", "dx-auto-dlg"],
    rejectClose: false,
    content: `<div class="dx-auto-body">
      <p class="dx-auto-hint">Свободным действием демон в форме Вселения поглощает труп в касании, восстанавливая до его максимума Ран (не выше собственного максимума <b>${cur}/${max}</b>, стр. 393).</p>
      <label class="dx-auto-fld">Макс. запас Ран поглощаемого трупа${tgt ? ` (цель: ${esc(tgt.name)})` : ""}
        <input type="number" name="corpseWounds" value="${defCorpseW}" min="1" autofocus/>
      </label>
    </div>`,
    ok: {
      label: "Поглотить",
      icon: "fa-solid fa-droplet",
      callback: (_ev, btn) => Number(btn?.form?.elements?.corpseWounds?.value) || 0
    }
  }).catch(() => null);

  if (!corpseW || corpseW <= 0) return null;
  const res = computeVesselFeastHeal({ curWounds: cur, maxWounds: max, corpseMaxWounds: corpseW });
  if (res.healed > 0) {
    await daemon.update({ "system.wounds.value": res.nextWounds });
  }
  await ChatMessage.create(applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor: daemon }),
    content: `<div class="wh-roll-result wh-daemon-card">
      <div class="roll-header">🩸 Поглощение трупа (Вселение) — ${esc(daemon.name)}</div>
      <div class="roll-outcome">${res.healed > 0
        ? `<span class="roll-success">Восстановлено +${res.healed} Ран</span> (${cur} → <b>${res.nextWounds}/${max}</b>)${res.full ? " · Оболочка полностью напитана." : ""}`
        : `<span>Раны уже на максимуме (${cur}/${max}).</span>`}</div>
    </div>`
  }, chatMode()));
  return res;
}
