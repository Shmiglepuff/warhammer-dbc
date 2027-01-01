// module/apps/hacking/boot.mjs
// ═════════════════════════════════════════════════════════════════════════════
//  Лёгкий фасад загрузки системы мини-игр взлома (нулевая нагрузка на boot-граф!).
//  • Жёсткий доступ по базе: Конструктор и запуск мини-игр — только у ГМа
//  • Персональная изолированная выдача вызовов каждому игроку по отдельности
//  • Живой пульт ГМа: команды в реальном времени (+время, +подсказка, успех, отзыв)
//  • Входящие запросы игроков ГМу (`whHackRequest`) с дверей и когитаторов
//  • Авто-последствия на стороне ГМа (дверь, когитатор, журнал, макрос, усталость)
//  • Быстрая кнопка «выдать мини-игру» рядом с каждым игроком в списке Foundry
// ═════════════════════════════════════════════════════════════════════════════

import { esc } from "../../helpers/html.mjs";
import { ensureStyle } from "../../helpers/lazy-css.mjs";
const _loadHackingDefs = () => import("../../constants/hacking-minigames.mjs");
import {
  registerGmRequestHandler,
  sendGmRequest,
  validateChallengeStatus,
  validateDoorUnlock,
  validateHackRequest
} from "../../helpers/socket-auth.mjs";

const NS = "warhammer-dbc";
let _initialized = false;

/** Живой журнал персональных вызовов ГМа (ключ = challengeId, по одному на игрока). */
const _gmChallenges = new Map();

/** Входящие запросы игроков ГМу с запертых дверей и когитаторов. */
const _gmRequests = new Map();

function resolveLocalActor(explicitActor = null) {
  if (explicitActor) return explicitActor;
  const tok = canvas?.tokens?.controlled?.find(t => t.actor?.isOwner)?.actor;
  if (tok) return tok;
  if (game.user?.character) return game.user.character;
  return game.actors?.find(a => a.type === "character" && a.isOwner && a.hasPlayerOwner)
    || game.actors?.find(a => a.type === "character" && a.isOwner)
    || null;
}

export function listGmChallenges() {
  return [..._gmChallenges.values()].sort((a, b) => b.createdAt - a.createdAt);
}

export function listHackRequests() {
  return [..._gmRequests.values()].sort((a, b) => b.createdAt - a.createdAt);
}

export function dismissHackRequest(requestId) {
  if (!requestId) return false;
  const ok = _gmRequests.delete(requestId);
  if (ok) {
    try { Hooks.callAll("warhammerDbc.hackTrackerUpdated"); } catch {}
  }
  return ok;
}

async function applyChallengeConsequences(rec, won) {
  if (!game.user?.isGM || !rec) return;
  const c = rec.consequences || {};
  const user = game.users?.get?.(rec.userId) || null;
  const actor = (rec.actorId ? game.actors?.get?.(rec.actorId) : null) || user?.character || null;

  if (won) {
    // 1. Отпирание привязанной двери на сцене
    const ld = rec.payload?.linkedDoor;
    if (ld?.sceneId && ld?.wallId && c.unlockDoor !== false) {
      try {
        const sc = game.scenes?.get?.(ld.sceneId);
        const wall = sc?.walls?.get?.(ld.wallId);
        const lockedState = CONST.WALL_DOOR_STATES?.LOCKED ?? 2;
        const closedState = CONST.WALL_DOOR_STATES?.CLOSED ?? 0;
        if (wall && Number(wall.door) > 0 && Number(wall.ds) === lockedState) {
          await wall.update({ ds: closedState });
          ui.notifications?.info(`Дверь «${rec.targetTitle}» отперта (взлом ${rec.userName}).`);
        }
      } catch (err) {
        console.warn("warhammer-dbc | consequence unlockDoor:", err);
      }
    }

    // 2. Разблокировка привязанной страницы когитатора
    const lc = rec.payload?.linkedCogitator;
    if (lc?.journalId && lc?.pageId && c.unlockCogitator !== false) {
      try {
        const j = game.journal?.get?.(lc.journalId);
        const d = j?.flags?.[NS]?.cogitator;
        if (j && d) {
          const prev = Array.isArray(d.hackedPages) ? d.hackedPages : [];
          if (!prev.includes(lc.pageId)) {
            await j.update({ [`flags.${NS}.cogitator.hackedPages`]: [...prev, lc.pageId] });
          }
        }
      } catch (err) {
        console.warn("warhammer-dbc | consequence unlockCogitator:", err);
      }
    }

    // 3. Показ секретного JournalEntry конкретному игроку
    if (c.winJournalId) {
      try {
        const j = game.journal?.get?.(c.winJournalId);
        if (j) {
          let shown = false;
          const JournalCls = globalThis.foundry?.documents?.collections?.Journal ?? globalThis.Journal;
          if (typeof JournalCls?.show === "function") {
            await JournalCls.show(j, { force: true, users: [rec.userId] });
            shown = true;
          }
          if (!shown) {
            await ChatMessage.create({
              whisper: [rec.userId, game.user.id],
              content: `<div class="wh-cog-hackmsg ok"><b><i class="fa-solid fa-book-open"></i> Извлечённые данные</b><div>@UUID[${j.uuid}]{${esc(j.name)}}</div></div>`
            });
          }
        }
      } catch (err) {
        console.warn("warhammer-dbc | consequence winJournal:", err);
      }
    }

    // 4. Запуск макроса ГМа при успехе
    if (c.winMacroId) {
      try {
        const macro = game.macros?.get?.(c.winMacroId);
        if (macro) await macro.execute({ actor, user, challenge: rec });
      } catch (err) {
        console.warn("warhammer-dbc | consequence winMacro:", err);
      }
    }
    return;
  }

  // Провал: +1 Усталость актёру (если включено ГМом)
  if (c.failFatigue && actor) {
    try {
      const { addFatigue } = await import("../../combat/fatigue.mjs");
      await addFatigue(actor, 1);
    } catch (err) {
      console.warn("warhammer-dbc | consequence failFatigue:", err);
    }
  }

  // Провал: запуск макроса ГМа
  if (c.failMacroId) {
    try {
      const macro = game.macros?.get?.(c.failMacroId);
      if (macro) await macro.execute({ actor, user, challenge: rec });
    } catch (err) {
      console.warn("warhammer-dbc | consequence failMacro:", err);
    }
  }
}

export function recordGmChallengeStatus(entry, { ephemeral = false } = {}) {
  if (!entry?.challengeId) return;
  const rec = _gmChallenges.get(entry.challengeId);
  if (!rec) return;
  if (entry.userId && rec.userId && entry.userId !== rec.userId) return;

  const prevState = rec.state;
  const prevStageIdx = rec.stageIdx;
  const prevGameKey = rec.gameKey;
  rec.state = entry.state;
  if (entry.actorId) rec.actorId = entry.actorId;
  if (entry.actorName) rec.actorName = entry.actorName;
  if (entry.gameKey) rec.gameKey = entry.gameKey;
  if (entry.mode) rec.mode = entry.mode;
  rec.stageIdx = Number(entry.stageIdx) || 0;
  rec.stageCount = Math.max(1, Number(entry.stageCount) || rec.stageCount || 1);
  rec.timeLeft = Number(entry.timeLeft) || 0;
  rec.noTimer = Boolean(entry.noTimer);
  rec.elapsedSec = Number(entry.elapsedSec) || 0;
  rec.mistakes = Number(entry.mistakes) || 0;
  rec.dos = Number(entry.dos) || 0;
  rec.summary = entry.summary || "";
  rec.updatedAt = Date.now();

  if ((entry.state === "won" || entry.state === "lost") && !rec._consequencesApplied) {
    rec._consequencesApplied = true;
    applyChallengeConsequences(rec, entry.state === "won").catch(err => {
      console.warn("warhammer-dbc | applyChallengeConsequences:", err);
    });
  }

  const isPureProgress = ephemeral && prevState === rec.state && prevStageIdx === rec.stageIdx && prevGameKey === rec.gameKey;
  try { Hooks.callAll("warhammerDbc.hackTrackerUpdated", rec, { ephemeral: isPureProgress }); } catch {}
}

export async function openHackMinigame(config = {}) {
  const [, mod] = await Promise.all([ensureStyle("hacking"), import("./app.mjs")]);
  return mod.openHackMinigame(config);
}

/**
 * Конструктор мини-игр взлома — строго только для ГМа.
 */
export async function openHackHub(opts = {}) {
  if (!game.user?.isGM) {
    ui.notifications?.warn("Конструктор мини-игр взлома доступен только ГМу.");
    return null;
  }
  const [, mod] = await Promise.all([ensureStyle("hacking"), import("./hub.mjs")]);
  return mod.openHackHub(opts);
}

/**
 * Запрос игрока ГМу на мини-игру взлома когитатора.
 */
export async function requestCogitatorHack({
  journalId,
  pageId = "",
  targetTitle = "Когитатор",
  security = "mid",
  infoWard = 0,
  gameKey = "auto",
  actor = null
} = {}) {
  const op = resolveLocalActor(actor);
  const { resolveHackLevel } = await _loadHackingDefs();
  const level = resolveHackLevel(security, infoWard);
  const sent = await sendGmRequest("whHackRequest", {
    kind: "cogitator",
    journalId: String(journalId || ""),
    pageId: String(pageId || ""),
    targetTitle: String(targetTitle || "Когитатор"),
    gameKey: String(gameKey || "auto"),
    level,
    infoWard: Math.max(0, Math.trunc(Number(infoWard) || 0)),
    actorId: op?.id || "",
    actorName: op?.name || ""
  });
  if (sent) ui.notifications?.info(`Запрос на взлом «${targetTitle}» отправлен ГМу.`);
  else ui.notifications?.warn("Нет активного ГМа для выдачи мини-игры взлома.");
  return sent;
}

/**
 * Попытка взлома запертой двери (`WallDocument`).
 * По базе игрок отправляет запрос ГМу (если ГМ не включил флаг `hackPlayerSelf` на двери).
 */
export async function openDoorHack(wallDoc, explicitActor = null) {
  if (!wallDoc || Number(wallDoc.door) <= 0) return null;
  const lockedState = CONST.WALL_DOOR_STATES?.LOCKED ?? 2;
  const closedState = CONST.WALL_DOOR_STATES?.CLOSED ?? 0;
  if (Number(wallDoc.ds) !== lockedState) {
    ui.notifications?.info("Эта дверь уже не заперта.");
    return null;
  }
  if (wallDoc.getFlag?.(NS, "hackBlocked") === true) {
    ui.notifications?.warn("Этот замок невозможно взломать или вскрыть отмычкой.");
    return null;
  }

  const actor = resolveLocalActor(explicitActor);
  const kind = String(wallDoc.getFlag?.(NS, "hackLockKind") || "mechanical");
  const level = Math.max(1, Math.min(10, Math.trunc(Number(wallDoc.getFlag?.(NS, "hackLevel")) || 4)));
  const rawGame = String(wallDoc.getFlag?.(NS, "hackGame") || (kind === "mechanical" ? "lockpick" : "auto"));
  const infoWard = Math.max(0, Math.trunc(Number(wallDoc.getFlag?.(NS, "hackInfoWard")) || 0));
  const title = String(wallDoc.getFlag?.(NS, "hackName") || "").trim()
    || (kind === "mechanical" ? "Запертая дверь (механический замок)" : "Запертый шлюз (электронный замок)");
  const playerSelfAllowed = wallDoc.getFlag?.(NS, "hackPlayerSelf") === true;

  // Игрок по базе НЕ запускает мини-игру сам — отправляет 1-клик запрос ГМу!
  if (!game.user?.isGM && !playerSelfAllowed) {
    const scene = wallDoc.parent || canvas?.scene;
    const sent = await sendGmRequest("whHackRequest", {
      kind: "door",
      sceneId: scene?.id || "",
      wallId: wallDoc.id,
      targetTitle: title,
      gameKey: rawGame,
      level,
      infoWard,
      actorId: actor?.id || "",
      actorName: actor?.name || ""
    });
    if (sent) ui.notifications?.info(`Запрос на взлом «${title}» отправлен ГМу.`);
    else ui.notifications?.warn("Нет активного ГМа для выдачи мини-игры взлома.");
    return { ok: false, mode: "requested" };
  }

  const [, { openHackMinigame: runGame, getHackMinigamesMode }] = await Promise.all([
    ensureStyle("hacking"),
    import("./app.mjs")
  ]);
  const mode = getHackMinigamesMode();
  let res;
  if (mode === "dice_only") {
    const [{ computeHackAssist }, { evalTest, testOpts }] = await Promise.all([
      import("../../helpers/hacking-engines.mjs"),
      import("../../helpers/test.mjs")
    ]);
    const gameKey = rawGame === "auto" ? (kind === "mechanical" ? "lockpick" : "matrix") : rawGame;
    const assist = computeHackAssist(actor, { gameKey, level, infoWard });
    const roll = await new Roll("1d100").evaluate();
    const tRes = evalTest(roll.total, assist.d100Threshold, actor ? testOpts(actor, "int") : {});
    const ok = tRes.success && (infoWard <= 0 || tRes.deg > infoWard);
    await ChatMessage.create({
      speaker: actor ? ChatMessage.getSpeaker({ actor }) : ChatMessage.getSpeaker(),
      rolls: [roll],
      sound: CONFIG.sounds?.dice,
      content: `<div class="wh-cog-hackmsg ${ok ? "ok" : "bad"}">
        <b><i class="fa-solid ${kind === "mechanical" ? "fa-key" : "fa-terminal"}"></i> Взлом двери «${esc(title)}»</b>
        <div>${esc(assist.skillLabel)} · ${esc(assist.tierMeta?.label || "")} (Ур. ${level}/10) → порог <b>${assist.d100Threshold}%</b></div>
        <div>1d100 = <b>${roll.total}</b> — ${ok ? `дверь отперта (${tRes.deg} ст.)` : `провал (${tRes.deg} ст.)`}</div>
      </div>`
    });
    res = { ok, mode: "dice", gameKey, level };
  } else {
    res = await runGame({
      actor,
      targetTitle: title,
      gameKey: rawGame,
      level,
      infoWard,
      context: kind === "mechanical" ? "door_mech" : "door_elec",
      allowSwitch: Boolean(game.user?.isGM),
      _authorized: true
    });
  }

  if (res?.ok) {
    const scene = wallDoc.parent || canvas?.scene;
    if (game.user?.isGM || scene?.isOwner) {
      await wallDoc.update({ ds: closedState });
      ui.notifications?.info(`Замок «${title}» отперт!`);
    } else if (scene) {
      const sent = await sendGmRequest("whHackDoorUnlock", {
        sceneId: scene.id,
        wallId: wallDoc.id,
        gameKey: res.gameKey || "lockpick",
        level
      });
      if (sent) ui.notifications?.info(`Замок «${title}» отперт!`);
      else ui.notifications?.warn("Нет активного ГМа для автоматического отпирания двери на сцене.");
    }
  }
  return res;
}

/**
 * Персональная выдача мини-игры взлома ОДНОМУ конкретному игроку.
 * Каждый игрок получает свой уникальный challengeId, независимый таймер и пульт ГМа.
 */
export async function sendHackChallengeToPlayer(userId, nodeConfig = {}) {
  if (!game.user?.isGM) return { ok: false, challengeId: "" };
  const u = game.users?.get?.(userId);
  if (!u || u.isGM) return { ok: false, challengeId: "" };

  const cleanTitle = String(nodeConfig.targetTitle || "Защищённый узел").trim().slice(0, 120) || "Защищённый узел";
  const cleanLevel = Math.max(1, Math.min(10, Math.trunc(Number(nodeConfig.level) || 5)));
  const rawStages = Array.isArray(nodeConfig.stages) && nodeConfig.stages.length
    ? nodeConfig.stages.slice(0, 5).map(s => ({
      gameKey: String(s.gameKey || "auto"),
      level: Math.max(1, Math.min(10, Math.trunc(Number(s.level ?? cleanLevel) || cleanLevel))),
      label: String(s.label || "").trim().slice(0, 80),
      custom: (s.custom && typeof s.custom === "object") ? s.custom : {}
    }))
    : [{
      gameKey: String(nodeConfig.gameKey || "auto"),
      level: cleanLevel,
      label: "",
      custom: (nodeConfig.custom && typeof nodeConfig.custom === "object") ? nodeConfig.custom : {}
    }];

  const timerMode = ["none", "shared", "per_stage"].includes(String(nodeConfig.timerMode))
    ? String(nodeConfig.timerMode)
    : (rawStages[0]?.custom?.noTimer ? "none" : "per_stage");
  const skillWeight = ["off", "light", "normal", "strong"].includes(String(nodeConfig.skillWeight))
    ? String(nodeConfig.skillWeight)
    : "normal";

  const challengeId = `hk-${Date.now()}-${u.id.slice(0, 4)}-${Math.floor(Math.random() * 1e4)}`;
  const chosenActor = nodeConfig.actorId
    ? game.actors?.get?.(nodeConfig.actorId)
    : (u.character || game.actors?.find(a => a.type === "character" && a.testUserPermission?.(u, "OWNER")));

  const payload = {
    op: "open",
    challengeId,
    fromGmId: game.user.id,
    targetTitle: cleanTitle,
    actorId: chosenActor?.id || "",
    stages: rawStages,
    gameKey: rawStages[0].gameKey,
    level: rawStages[0].level,
    infoWard: Math.max(0, Math.min(6, Math.trunc(Number(nodeConfig.infoWard) || 0))),
    extraMod: Math.max(-40, Math.min(40, Math.trunc(Number(nodeConfig.extraMod) || 0))),
    timerMode,
    sharedTimeSec: Math.max(0, Math.min(900, Math.trunc(Number(nodeConfig.sharedTimeSec) || 0))),
    skillWeight,
    gmNote: String(nodeConfig.gmNote || "").slice(0, 220),
    winClue: String(nodeConfig.winClue || "").slice(0, 320),
    failAlert: String(nodeConfig.failAlert || "").slice(0, 220),
    allowDiceFallback: Boolean(nodeConfig.allowDiceFallback),
    allowSwitch: Boolean(nodeConfig.allowSwitch),
    chatVisibility: ["public", "whisper_both", "gm_only"].includes(nodeConfig.chatVisibility) ? nodeConfig.chatVisibility : "public",
    linkedDoor: nodeConfig.linkedDoor?.sceneId && nodeConfig.linkedDoor?.wallId
      ? { sceneId: String(nodeConfig.linkedDoor.sceneId), wallId: String(nodeConfig.linkedDoor.wallId), label: String(nodeConfig.linkedDoor.label || "") }
      : null,
    linkedCogitator: nodeConfig.linkedCogitator?.journalId
      ? { journalId: String(nodeConfig.linkedCogitator.journalId), pageId: String(nodeConfig.linkedCogitator.pageId || ""), label: String(nodeConfig.linkedCogitator.label || "") }
      : null
  };

  // Авто-последствия хранятся только у ГМа (не уходят в payload игрока!)
  const rawCons = nodeConfig.consequences || {};
  const consequences = {
    unlockDoor: rawCons.unlockDoor !== false,
    unlockCogitator: rawCons.unlockCogitator !== false,
    winJournalId: String(rawCons.winJournalId || "").trim(),
    winMacroId: String(rawCons.winMacroId || "").trim(),
    failFatigue: Boolean(rawCons.failFatigue),
    failMacroId: String(rawCons.failMacroId || "").trim()
  };

  try {
    await u.setFlag(NS, "hackChallenge", payload);
  } catch (err) {
    console.warn("warhammer-dbc | sendHackChallengeToPlayer:", err);
    return { ok: false, challengeId: "" };
  }

  const rec = {
    challengeId,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    userId: u.id,
    userName: u.name,
    actorId: chosenActor?.id || "",
    actorName: chosenActor?.name || "",
    targetTitle: cleanTitle,
    stages: rawStages,
    stageIdx: 0,
    stageCount: rawStages.length,
    gameKey: rawStages[0].gameKey,
    level: rawStages[0].level,
    timerMode,
    timeLeft: 0,
    noTimer: timerMode === "none",
    state: "sent",
    mode: "minigame",
    elapsedSec: 0,
    mistakes: 0,
    dos: 0,
    summary: "",
    payload,
    consequences,
    _consequencesApplied: false
  };
  _gmChallenges.set(challengeId, rec);

  // Храним не более 24 записей в сессии ГМа
  if (_gmChallenges.size > 24) {
    const oldest = [..._gmChallenges.values()].sort((a, b) => a.createdAt - b.createdAt)[0];
    if (oldest) _gmChallenges.delete(oldest.challengeId);
  }
  try { Hooks.callAll("warhammerDbc.hackTrackerUpdated", rec); } catch {}
  return { ok: true, challengeId, rec };
}

/**
 * Удобная обёртка отправки (создаёт независимый персональный вызов для каждого userId).
 */
export async function sendHackChallengeToPlayers({ userIds = [], ...nodeConfig } = {}) {
  if (!game.user?.isGM) return { challengeIds: [], sentCount: 0 };
  const challengeIds = [];
  for (const uid of userIds) {
    const r = await sendHackChallengeToPlayer(uid, nodeConfig);
    if (r.ok) challengeIds.push(r.challengeId);
  }
  return { challengeId: challengeIds[0] || "", challengeIds, sentCount: challengeIds.length };
}

/**
 * Команда живого пульта ГМа конкретному игроку:
 * `cmd`: `"add_time"` | `"add_hint"` | `"force_win"` | `"recall"`
 */
export async function sendLiveDirective(challengeId, cmd, amount = 0) {
  if (!game.user?.isGM || !challengeId) return false;
  const rec = _gmChallenges.get(challengeId);
  if (!rec) return false;
  const u = game.users?.get?.(rec.userId);
  if (!u || u.isGM) return false;

  try {
    await u.setFlag(NS, "hackLiveCmd", {
      challengeId,
      fromGmId: game.user.id,
      cmd: String(cmd || ""),
      amount: Number(amount) || 0,
      nonce: Date.now()
    });
    if (cmd === "recall" && (rec.state === "sent" || rec.state === "opened" || rec.state === "progress")) {
      rec.state = "recalled";
      rec.updatedAt = Date.now();
    }
    try { Hooks.callAll("warhammerDbc.hackTrackerUpdated", rec); } catch {}
    return true;
  } catch (err) {
    console.warn("warhammer-dbc | sendLiveDirective:", err);
    return false;
  }
}

/** ГМ отзывает активный персональный вызов игрока. */
export async function recallHackChallenge(challengeId) {
  return sendLiveDirective(challengeId, "recall");
}

async function consumeIncomingChallenge(ch) {
  if (!ch || typeof ch !== "object") return;
  const sender = game.users?.get?.(ch.fromGmId);
  if (!sender?.isGM) return;

  if (ch.op === "recall" && ch.challengeId) {
    const { closeActiveChallengeApp } = await import("./app.mjs");
    if (closeActiveChallengeApp(ch.challengeId)) {
      ui.notifications?.info("ГМ отозвал активный вызов взлома.");
    }
    return;
  }

  const chosenActor = ch.actorId ? game.actors?.get?.(ch.actorId) : null;
  const actor = chosenActor || resolveLocalActor(null);

  await openHackMinigame({
    actor,
    targetTitle: ch.targetTitle || "Вызов взлома",
    stages: Array.isArray(ch.stages) && ch.stages.length ? ch.stages : undefined,
    gameKey: ch.gameKey || "auto",
    level: ch.level ?? 5,
    infoWard: ch.infoWard ?? 0,
    extraMod: ch.extraMod ?? 0,
    timerMode: ch.timerMode || "per_stage",
    sharedTimeSec: ch.sharedTimeSec ?? 0,
    skillWeight: ch.skillWeight || "normal",
    gmNote: ch.gmNote || "",
    winClue: ch.winClue || "",
    failAlert: ch.failAlert || "",
    allowDiceFallback: ch.allowDiceFallback === true,
    allowSwitch: Boolean(ch.allowSwitch),
    chatVisibility: ch.chatVisibility || "public",
    custom: ch.custom || null,
    challengeId: ch.challengeId || "",
    context: ch.gameKey === "lockpick" ? "door_mech" : "cogitator"
  });
}

async function consumeLiveCommand(liveCmd) {
  if (!liveCmd || typeof liveCmd !== "object" || !liveCmd.challengeId) return;
  const sender = game.users?.get?.(liveCmd.fromGmId);
  if (!sender?.isGM) return;
  const { applyLiveChallengeCommand } = await import("./app.mjs");
  applyLiveChallengeCommand(liveCmd.challengeId, liveCmd);
}

function bindDoorControlsOnCanvas() {
  const doors = canvas?.controls?.doors?.children;
  if (!Array.isArray(doors)) return;
  const lockedState = CONST.WALL_DOOR_STATES?.LOCKED ?? 2;
  for (const ctrl of doors) {
    if (!ctrl || ctrl._whHackBound) continue;
    ctrl._whHackBound = true;
    ctrl.on("pointerdown", (ev) => {
      try {
        const orig = ev?.data?.originalEvent || ev?.originalEvent || ev;
        const shift = Boolean(orig?.shiftKey || ev?.shiftKey);
        const btn = orig?.button ?? ev?.button ?? 0;
        if (!shift || btn !== 0) return;
        const wallDoc = ctrl.wall?.document;
        if (!wallDoc || Number(wallDoc.door) <= 0 || Number(wallDoc.ds) !== lockedState) return;
        ev.stopPropagation?.();
        openDoorHack(wallDoc).catch(err => console.warn("warhammer-dbc | openDoorHack:", err));
      } catch (err) {
        console.warn("warhammer-dbc | door pointerdown:", err);
      }
    });
  }
}

async function injectWallConfigFields(app, html) {
  if (!game.user?.isGM) return;
  const wallDoc = app?.document || app?.object;
  if (!wallDoc) return;
  const root = html instanceof HTMLElement ? html : (html?.[0] ?? html);
  if (!root || root.dataset?.whWallHackLoading || root.querySelector?.("[data-wh-wall-hack]")) return;
  if (root.dataset) root.dataset.whWallHackLoading = "1";
  let HACK_DIFFICULTY_TIERS;
  let HACK_GAME_TYPES;
  let hackLevelToTier;
  try {
    ({ HACK_DIFFICULTY_TIERS, HACK_GAME_TYPES, hackLevelToTier } = await _loadHackingDefs());
  } finally {
    if (root.dataset) delete root.dataset.whWallHackLoading;
  }
  if (!root.isConnected || root.querySelector?.("[data-wh-wall-hack]")) return;

  const form = root.tagName === "FORM" ? root : (root.querySelector("form") || root);
  if (!form) return;

  const curName = String(wallDoc.getFlag?.(NS, "hackName") || "");
  const curKind = String(wallDoc.getFlag?.(NS, "hackLockKind") || "mechanical");
  const curLevel = Math.max(1, Math.min(10, Math.trunc(Number(wallDoc.getFlag?.(NS, "hackLevel")) || 4)));
  const curGame = String(wallDoc.getFlag?.(NS, "hackGame") || "auto");
  const curWard = Math.max(0, Math.trunc(Number(wallDoc.getFlag?.(NS, "hackInfoWard")) || 0));
  const curPlayerSelf = wallDoc.getFlag?.(NS, "hackPlayerSelf") === true;
  const curBlocked = wallDoc.getFlag?.(NS, "hackBlocked") === true;

  const fs = document.createElement("fieldset");
  fs.dataset.whWallHack = "1";
  fs.className = "wh-wall-hack-fs";

  const legend = document.createElement("legend");
  legend.textContent = "Warhammer DBC: Замок и взлом двери";
  fs.appendChild(legend);

  const addGroup = (labelTxt, controlEl) => {
    const grp = document.createElement("div");
    grp.className = "form-group";
    const lbl = document.createElement("label");
    lbl.textContent = labelTxt;
    const fields = document.createElement("div");
    fields.className = "form-fields";
    fields.appendChild(controlEl);
    grp.appendChild(lbl);
    grp.appendChild(fields);
    fs.appendChild(grp);
  };

  const nameInp = document.createElement("input");
  nameInp.type = "text";
  nameInp.name = `flags.${NS}.hackName`;
  nameInp.value = curName;
  nameInp.placeholder = "Например: Гермошлюз реактора";
  addGroup("Название замка", nameInp);

  const kindSel = document.createElement("select");
  kindSel.name = `flags.${NS}.hackLockKind`;
  for (const [val, txt] of [["mechanical", "Механический замок (Security / Отмычки)"], ["electronic", "Электронный шлюз (Tech-Use + Security)"]]) {
    const opt = document.createElement("option");
    opt.value = val;
    opt.textContent = txt;
    if (val === curKind) opt.selected = true;
    kindSel.appendChild(opt);
  }
  addGroup("Тип замка", kindSel);

  const lvlSel = document.createElement("select");
  lvlSel.name = `flags.${NS}.hackLevel`;
  for (let lv = 1; lv <= 10; lv++) {
    const tMeta = HACK_DIFFICULTY_TIERS[hackLevelToTier(lv) - 1];
    const opt = document.createElement("option");
    opt.value = String(lv);
    opt.textContent = `Ур. ${lv}/10 — ${tMeta?.label || ""}`;
    if (lv === curLevel) opt.selected = true;
    lvlSel.appendChild(opt);
  }
  addGroup("Сложность (1–10)", lvlSel);

  const gameSel = document.createElement("select");
  gameSel.name = `flags.${NS}.hackGame`;
  const autoOpt = document.createElement("option");
  autoOpt.value = "auto";
  autoOpt.textContent = "Автоподбор по типу замка";
  if (curGame === "auto") autoOpt.selected = true;
  gameSel.appendChild(autoOpt);
  for (const g of HACK_GAME_TYPES) {
    const opt = document.createElement("option");
    opt.value = g.key;
    opt.textContent = `${g.short} — ${g.label}`;
    if (curGame === g.key) opt.selected = true;
    gameSel.appendChild(opt);
  }
  addGroup("Мини-игра взлома", gameSel);

  const wardInp = document.createElement("input");
  wardInp.type = "number";
  wardInp.min = "0";
  wardInp.max = "6";
  wardInp.name = `flags.${NS}.hackInfoWard`;
  wardInp.value = String(curWard);
  addGroup("Инфограждение", wardInp);

  const selfChk = document.createElement("input");
  selfChk.type = "checkbox";
  selfChk.name = `flags.${NS}.hackPlayerSelf`;
  selfChk.checked = curPlayerSelf;
  addGroup("Игроки запускают сами (без запроса ГМу)", selfChk);

  const blkChk = document.createElement("input");
  blkChk.type = "checkbox";
  blkChk.name = `flags.${NS}.hackBlocked`;
  blkChk.checked = curBlocked;
  addGroup("Запретить взлом", blkChk);

  const footer = form.querySelector("footer, .sheet-footer, button[type='submit']");
  if (footer?.parentNode) footer.parentNode.insertBefore(fs, footer);
  else form.appendChild(fs);

  const doorSel = form.querySelector("select[name='door']");
  const syncVis = () => {
    const isDoor = Number(doorSel?.value ?? wallDoc.door) > 0;
    fs.style.display = isDoor ? "" : "none";
  };
  doorSel?.addEventListener("change", syncVis);
  syncVis();
}

function injectPlayerListButtons(_app, html) {
  if (!game.user?.isGM) return;
  const root = html instanceof HTMLElement ? html : (html?.[0] ?? html);
  if (!root) return;
  const rows = root.querySelectorAll?.("li.player[data-user-id], .player[data-user-id]") || [];
  for (const row of rows) {
    if (row.querySelector(".wh-pl-hack-btn")) continue;
    const uid = row.dataset?.userId;
    const u = uid ? game.users?.get?.(uid) : null;
    if (!u || u.isGM) continue;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "wh-pl-hack-btn";
    btn.dataset.tooltip = `Выдать мини-игру взлома: ${u.name}`;
    btn.setAttribute("aria-label", `Выдать мини-игру взлома: ${u.name}`);
    const ico = document.createElement("i");
    ico.className = "fa-solid fa-key";
    btn.appendChild(ico);
    btn.addEventListener("click", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      openHackHub({ tab: "designer", targetUserId: uid });
    });
    row.appendChild(btn);
  }
}

export function initHackingBoot() {
  if (_initialized) return;
  _initialized = true;

  // 1. GM-релеи: отпирание дверей, живой статус вызовов и входящие запросы игроков
  Hooks.once("ready", async () => {
    registerGmRequestHandler("whHackDoorUnlock", async (req, user) => {
      const scene = game.scenes?.get?.(req?.sceneId) || canvas?.scene || null;
      const wall = scene?.walls?.get?.(req?.wallId) || null;
      const res = validateDoorUnlock(
        { ...req, userId: user?.id },
        { users: game.users, scene, wall, combat: game.combat }
      );
      if (!res.ok) {
        console.warn("warhammer-dbc | whHackDoorUnlock rejected:", res.reason);
        return;
      }
      await wall.update({ ds: res.nextDs });
    });

    registerGmRequestHandler("whHackChallengeStatus", async (req, user) => {
      const res = validateChallengeStatus({ ...req, userId: user?.id }, { users: game.users });
      if (!res.ok) return;
      recordGmChallengeStatus(res);
    });

    // Эфемерный сокет-канал живого прогресса мини-игр (0 записей User в БД)
    game.socket?.on?.(`system.${NS}`, (msg, senderId) => {
      if (!msg || msg.whHack !== "progress") return;
      if (!game.user?.isGM || (game.users?.activeGM && game.users.activeGM !== game.user)) return;
      const res = validateChallengeStatus({ ...(msg.payload || {}), state: "progress", userId: senderId }, { users: game.users });
      if (!res.ok) return;
      recordGmChallengeStatus(res, { ephemeral: true });
    });

    registerGmRequestHandler("whHackRequest", async (req, user) => {
      const scene = req?.sceneId ? (game.scenes?.get?.(req.sceneId) || null) : (canvas?.scene || null);
      const wall = (req?.wallId && scene) ? (scene.walls?.get?.(req.wallId) || null) : null;
      const journal = req?.journalId ? (game.journal?.get?.(req.journalId) || null) : null;
      const res = validateHackRequest(
        { ...req, userId: user?.id },
        { users: game.users, scene, wall, journal }
      );
      if (!res.ok) {
        console.warn("warhammer-dbc | whHackRequest rejected:", res.reason);
        return;
      }
      // Убираем дубликат от того же игрока на тот же объект
      for (const [rid, old] of _gmRequests.entries()) {
        if (old.userId === res.userId && old.kind === res.kind && old.targetTitle === res.targetTitle) {
          _gmRequests.delete(rid);
        }
      }
      _gmRequests.set(res.requestId, { ...res, createdAt: Date.now() });
      if (_gmRequests.size > 12) {
        const oldest = [..._gmRequests.values()].sort((a, b) => a.createdAt - b.createdAt)[0];
        if (oldest) _gmRequests.delete(oldest.requestId);
      }
      ui.notifications?.info(`Запрос на взлом от ${res.userName}: «${res.targetTitle}» — откройте Конструктор Взломов.`);
      try { Hooks.callAll("warhammerDbc.hackTrackerUpdated"); } catch {}
    });

    // Если персональный вызов пришёл, пока игрок перезагружался — сразу открываем его при входе
    try {
      const pending = game.user?.getFlag?.(NS, "hackChallenge");
      if (pending && typeof pending === "object" && !game.user?.isGM) {
        await game.user.unsetFlag(NS, "hackChallenge");
        if (pending.op !== "recall") await consumeIncomingChallenge(pending);
      }
    } catch (err) {
      console.warn("warhammer-dbc | pending hackChallenge:", err);
    }

    // Гидратация списка игроков (в v13/v14 Players мог отрендериться до ready)
    if (globalThis.ui?.players?.element) {
      injectPlayerListButtons(globalThis.ui.players, globalThis.ui.players.element);
    }
  });

  // 2. Входящие персональные вызовы и живые директивы ГМа в реальном времени
  Hooks.on("updateUser", async (user, changes) => {
    try {
      if (!user || user.id !== game.user?.id) return;
      const ch = foundry.utils.getProperty(changes, `flags.${NS}.hackChallenge`);
      const liveCmd = foundry.utils.getProperty(changes, `flags.${NS}.hackLiveCmd`);
      const hasCh = ch && typeof ch === "object";
      const hasCmd = liveCmd && typeof liveCmd === "object";
      if (!hasCh && !hasCmd) return;
      if (hasCh && hasCmd && typeof game.user.update === "function") {
        const del = globalThis.foundry?.data?.operators?.ForcedDeletion;
        const clear = del?.create
          ? { [`flags.${NS}.hackChallenge`]: del.create(), [`flags.${NS}.hackLiveCmd`]: del.create() }
          : { [`flags.${NS}.-=hackChallenge`]: null, [`flags.${NS}.-=hackLiveCmd`]: null };
        await game.user.update(clear);
      } else {
        if (hasCh) await game.user.unsetFlag(NS, "hackChallenge");
        if (hasCmd) await game.user.unsetFlag(NS, "hackLiveCmd");
      }
      if (hasCh) await consumeIncomingChallenge(ch);
      if (hasCmd) await consumeLiveCommand(liveCmd);
    } catch (err) {
      console.warn("warhammer-dbc | hack updateUser handler:", err);
    }
  });

  // 3. Поля замка в диалоге настроек стены (для ГМа)
  Hooks.on("renderWallConfig", injectWallConfigFields);

  // 4. Быстрая кнопка выдачи взлома рядом с игроками в списке Foundry (только ГМ; v13/v14: renderPlayers)
  Hooks.on("renderPlayers", injectPlayerListButtons);

  // 5. Shift + ЛКМ по запертой двери на канвасе (игрок → запрос ГМу; ГМ/opt-in → запуск)
  let _doorBindT = 0;
  const scheduleDoorBind = (delay = 60) => {
    if (_doorBindT) clearTimeout(_doorBindT);
    _doorBindT = setTimeout(() => {
      _doorBindT = 0;
      bindDoorControlsOnCanvas();
    }, delay);
  };
  Hooks.on("canvasReady", () => scheduleDoorBind(80));
  Hooks.on("createWall", () => scheduleDoorBind(60));
  Hooks.on("updateWall", () => scheduleDoorBind(60));
}
