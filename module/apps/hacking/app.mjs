// module/apps/hacking/app.mjs
// ═════════════════════════════════════════════════════════════════════════════
//  Окно интерактивной мини-игры взлома (ApplicationV2 через WhAppBase).
//  • Поддержка многоэтапных цепочек (1–5 этапов, общий / поэтапный / без таймера)
//  • Живой пульт вмешательства ГМа (+время, +подсказка, засчитать успех, отозвать)
//  • Чистая графическая сцена с минимумом HTML в 7-темном стиле Reliquary
// ═════════════════════════════════════════════════════════════════════════════

import {
  HACK_DIFFICULTY_TIERS,
  HACK_GAME_MAP,
  HACK_GAME_TYPES,
  hackLevelToTier
} from "../../constants/hacking-minigames.mjs";
import {
  computeHackAssist,
  generateHackPuzzle,
  makeRng,
  pickAutoHackGame,
  sanitizeHackCustom
} from "../../helpers/hacking-engines.mjs";
import { evalTest, testOpts } from "../../helpers/test.mjs";
import { esc } from "../../helpers/html.mjs";
import { ensureStyle } from "../../helpers/lazy-css.mjs";
import { sendGmRequest } from "../../helpers/socket-auth.mjs";
import { WhAppBase } from "../../sheets/v2/legacy-app.mjs";
import { hackSfx, isHackAudioMuted, setHackAudioMuted } from "./audio.mjs";

const NS = "warhammer-dbc";

const MOUNT_LOADERS = {
  math:     () => import("./renderers-text.mjs").then(m => m.mountMathGame),
  words:    () => import("./renderers-text.mjs").then(m => m.mountWordsGame),
  wordle:   () => import("./renderers-text.mjs").then(m => m.mountWordleGame),
  matrix:   () => import("./renderers-grid.mjs").then(m => m.mountMatrixGame),
  maze:     () => import("./renderers-grid.mjs").then(m => m.mountMazeGame),
  signal:   () => import("./renderers-grid.mjs").then(m => m.mountSignalGame),
  lockpick: () => import("./renderers-grid.mjs").then(m => m.mountLockpickGame),
  netmap:   () => import("./games/netmap.mjs").then(m => m.mountNetmapGame),
  pockets:  () => import("./games/pockets.mjs").then(m => m.mountPocketsGame),
  pairs:    () => import("./games/pairs.mjs").then(m => m.mountPairsGame),
  tune:     () => import("./games/tune.mjs").then(m => m.mountTuneGame),
  polarity: () => import("./games/polarity.mjs").then(m => m.mountPolarityGame),
  dials:    () => import("./renderers-ritual.mjs").then(m => m.mountDialsGame),
  shell:    () => import("./renderers-ritual.mjs").then(m => m.mountShellGame),
  hardware: () => import("./renderers-ritual.mjs").then(m => m.mountHardwareGame),
  litany:   () => import("./renderers-ritual.mjs").then(m => m.mountLitanyGame),
  wires:    () => import("./renderers-cipher-wires.mjs").then(m => m.mountWiresGame),
  cipher:   () => import("./renderers-cipher-wires.mjs").then(m => m.mountCipherGame)
};

const _activeChallengeApps = new Map();

function fmtClock(sec) {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

export function getHackMinigamesMode() {
  try {
    return String(game.settings?.get?.("warhammer-dbc", "hackMinigamesMode") || "hybrid");
  } catch {
    return "hybrid";
  }
}

export function getGlobalHackTimeScale() {
  try {
    const v = Number(game.settings?.get?.("warhammer-dbc", "hackTimeScale"));
    return Number.isFinite(v) && v >= 0.5 && v <= 2.5 ? v : 1;
  } catch {
    return 1;
  }
}

/** Применить живую команду ГМа к активному окну мини-игры игрока. */
export function applyLiveChallengeCommand(challengeId, cmdObj = {}) {
  const app = _activeChallengeApps.get(challengeId);
  if (!app || !app.rendered) return false;
  return app._handleLiveCommand(cmdObj);
}

export function closeActiveChallengeApp(challengeId) {
  const app = _activeChallengeApps.get(challengeId);
  if (app) {
    _activeChallengeApps.delete(challengeId);
    try { app.close(); } catch {}
    return true;
  }
  return false;
}

function resolveChatWhisper(visibility, actor) {
  if (visibility === "gm_only") {
    return game.users?.filter?.(u => u.isGM)?.map(u => u.id) || [];
  }
  if (visibility === "whisper_both") {
    const ids = new Set(game.users?.filter?.(u => u.isGM)?.map(u => u.id) || []);
    if (game.user?.id) ids.add(game.user.id);
    if (actor) {
      for (const u of (game.users || [])) {
        if (actor.testUserPermission?.(u, "OWNER")) ids.add(u.id);
      }
    }
    return [...ids];
  }
  return undefined;
}

function normalizeStages(config, worldScale) {
  const rawList = Array.isArray(config.stages) && config.stages.length
    ? config.stages
    : [{
      gameKey: config.gameKey || "auto",
      level: config.level ?? null,
      label: "",
      custom: config.custom || {}
    }];

  const baseSkillWeight = String(config.skillWeight || config.custom?.skillWeight || "normal");
  const timerMode = String(config.timerMode || (config.custom?.noTimer ? "none" : "per_stage"));

  return rawList.slice(0, 5).map((st, idx) => {
    const reqKey = String(st.gameKey || "auto");
    const resolvedKey = (reqKey && reqKey !== "auto" && HACK_GAME_MAP[reqKey])
      ? reqKey
      : pickAutoHackGame({
        context: config.context || "cogitator",
        preset: config.preset || "",
        level: st.level ?? config.level ?? 5,
        rng: makeRng(st.custom?.seed ?? config.seed)
      });
    const rawCustom = { ...(st.custom || {}) };
    if (!rawCustom.timeScale) rawCustom.timeScale = worldScale;
    if (!rawCustom.skillWeight) rawCustom.skillWeight = baseSkillWeight;
    if (timerMode === "none") rawCustom.noTimer = true;
    return {
      idx,
      gameKey: resolvedKey,
      level: st.level ?? config.level ?? null,
      label: String(st.label || "").trim(),
      custom: sanitizeHackCustom(rawCustom)
    };
  });
}

export class HackMinigameApp extends WhAppBase {
  static get defaultOptions() {
    return foundry.utils.mergeObject(super.defaultOptions, {
      id: "",
      classes: ["warhammer-dbc", "wh-holo", "wh-hack-app"],
      title: "Взлом системы",
      template: "systems/warhammer-dbc/templates/apps/hack-minigame.hbs",
      width: 760,
      height: 590,
      resizable: true
    });
  }

  constructor(config = {}, onResolve = null) {
    const worldScale = getGlobalHackTimeScale();
    const stages = normalizeStages(config, worldScale);
    const firstMeta = HACK_GAME_MAP[stages[0].gameKey] || HACK_GAME_MAP.matrix;
    const titleStr = config.targetTitle
      ? `Взлом: ${config.targetTitle}`
      : `Терминал взлома — ${firstMeta.label}`;

    super({
      id: config.appId || `wh-hack-${Date.now()}-${Math.floor(Math.random() * 1e4)}`,
      window: { title: titleStr }
    });

    const timerMode = ["none", "shared", "per_stage"].includes(String(config.timerMode))
      ? String(config.timerMode)
      : (stages[0].custom.noTimer ? "none" : "per_stage");

    this._cfg = {
      actor: config.actor || null,
      targetTitle: String(config.targetTitle || "Защищённый узел"),
      context: config.context || "cogitator",
      level: config.level ?? null,
      security: config.security ?? "medium",
      infoWard: Math.max(0, Math.trunc(Number(config.infoWard) || 0)),
      extraMod: Number(config.extraMod) || 0,
      submode: config.submode || "timing",
      seed: config.seed ?? null,
      timerMode,
      sharedTimeSec: Math.max(0, Math.trunc(Number(config.sharedTimeSec) || 0)),
      skillWeight: String(config.skillWeight || stages[0].custom.skillWeight || "normal"),
      practice: Boolean(config.practice),
      allowSwitch: Boolean(config.allowSwitch),
      allowDiceFallback: config.allowDiceFallback === true && getHackMinigamesMode() !== "minigame_only",
      postChat: config.postChat !== false,
      chatVisibility: String(config.chatVisibility || "public"),
      gmNote: String(config.gmNote || "").trim(),
      winClue: String(config.winClue || "").trim(),
      failAlert: String(config.failAlert || "").trim(),
      challengeId: String(config.challengeId || "").trim(),
      onDiceFallback: typeof config.onDiceFallback === "function" ? config.onDiceFallback : null
    };

    this._stages = stages;
    this._stageIdx = 0;
    this._gameKey = stages[0].gameKey;
    this._onResolve = onResolve;
    this._resolved = false;
    this._ended = false;
    this._mistakes = 0;
    this._totalElapsed = 0;
    this._timerId = null;
    this._stageTimer = null;
    this._transitioning = false;
    this._mountToken = 0;
    this._heartbeatAt = 0;
    this._renderer = null;
    this._result = null;
    this._startAt = 0;
    this._sessionStartAt = Date.now();
    this._bonusTimeSec = 0;
    this._sharedLeft = 0;
    this._sharedLimit = 0;
    this._timeLeft = 60;
    this._timeLimit = 60;
    this._noTimer = timerMode === "none";
    this._finishFn = null;
    this._toastFn = null;
    this._updateTimerUi = null;

    if (this._cfg.challengeId) {
      _activeChallengeApps.set(this._cfg.challengeId, this);
    }

    this._buildStage(0, { resetShared: true });
  }

  _buildStage(idx, { resetShared = false } = {}) {
    this._stageIdx = Math.max(0, Math.min(this._stages.length - 1, idx));
    const st = this._stages[this._stageIdx];
    this._gameKey = st.gameKey;
    const c = st.custom;

    this._assist = computeHackAssist(this._cfg.actor, {
      gameKey: this._gameKey,
      level: st.level ?? this._cfg.level,
      security: this._cfg.security,
      infoWard: this._cfg.infoWard,
      extraMod: this._cfg.extraMod,
      hybrid: c.hybrid !== false,
      skillWeight: c.skillWeight || this._cfg.skillWeight
    });
    this._puzzle = generateHackPuzzle(this._gameKey, {
      level: this._assist.level,
      assist: this._assist,
      seed: c.seed ?? this._cfg.seed,
      subMode: this._cfg.submode,
      custom: c
    });
    this._hintsLeft = c.hints >= 0 ? c.hints : (this._assist.hints || 0);
    this._noTimer = this._cfg.timerMode === "none" || c.noTimer || Number(this._puzzle.timeSec) === 0;

    if (this._noTimer) {
      this._timeLimit = 0;
      this._timeLeft = 0;
    } else if (this._cfg.timerMode === "shared") {
      if (resetShared || this._sharedLimit <= 0) {
        const autoSum = this._stages.reduce((acc, s) => {
          const base = s.custom.timeSec || (40 + (Number(s.level ?? this._cfg.level) || 5) * 6);
          return acc + base;
        }, 0);
        this._sharedLimit = this._cfg.sharedTimeSec > 0 ? this._cfg.sharedTimeSec : Math.max(30, Math.round(autoSum * (this._assist.timeMult || 1)));
        this._sharedLeft = this._sharedLimit;
      }
      this._timeLimit = this._sharedLimit;
      this._timeLeft = Math.max(1, this._sharedLeft);
    } else {
      this._timeLimit = Math.max(10, Number(this._puzzle.timeSec) || 60);
      this._timeLeft = this._timeLimit;
    }
    this._bonusTimeSec = 0;
    this._ended = false;
    this._result = null;
  }

  getData() {
    const st = this._stages[this._stageIdx];
    const gameMeta = HACK_GAME_MAP[this._gameKey] || HACK_GAME_MAP.matrix;
    const level = this._assist.level;
    const tier = hackLevelToTier(level);
    const tierMeta = HACK_DIFFICULTY_TIERS[tier - 1] || HACK_DIFFICULTY_TIERS[2];
    const actor = this._cfg.actor;
    const operatorLabel = actor ? actor.name : (game.user?.name || "Оператор");
    const canRetry = Boolean(this._cfg.practice);
    const hasMultiStages = this._stages.length > 1;
    const stageHeading = st.label || (hasMultiStages ? `Этап ${this._stageIdx + 1}/${this._stages.length}: ${gameMeta.label}` : gameMeta.label);

    const tipBits = [this._assist.skillLabel];
    for (const ch of (this._assist.chips || [])) tipBits.push(ch.text);
    if (this._cfg.practice) tipBits.push("Предпросмотр ГМа (без чата)");
    const assistSummaryTip = tipBits.join(" · ");
    const assistShortTag = this._cfg.practice
      ? "Предпросмотр"
      : (this._assist.infoWard > 0 ? `Инф.${this._assist.infoWard}` : (this._assist.chips?.length ? `Форы (${this._assist.chips.length})` : ""));

    const initialBarPct = this._noTimer || this._timeLimit <= 0
      ? 100
      : Math.max(0, Math.min(100, (this._timeLeft / this._timeLimit) * 100)).toFixed(1);

    return {
      gameKey: this._gameKey,
      gameMeta,
      stageHeading,
      hasMultiStages,
      stageNum: this._stageIdx + 1,
      stageCount: this._stages.length,
      stageDots: this._stages.map((s, i) => ({
        done: i < this._stageIdx,
        cur: i === this._stageIdx,
        title: s.label || `${i + 1}. ${HACK_GAME_MAP[s.gameKey]?.label || s.gameKey}`
      })),
      level,
      tier,
      tierMeta,
      targetTitle: this._cfg.targetTitle,
      operatorLabel,
      assist: this._assist,
      assistSummaryTip: assistShortTag ? assistSummaryTip : "",
      assistShortTag,
      hintsLeft: this._hintsLeft,
      noTimer: this._noTimer,
      initialClock: this._noTimer ? "∞" : fmtClock(this._timeLeft),
      initialBarPct,
      muted: isHackAudioMuted(),
      practice: this._cfg.practice,
      canRetry,
      allowSwitch: this._cfg.allowSwitch || canRetry,
      allowDiceFallback: this._cfg.allowDiceFallback,
      gmNote: this._cfg.gmNote,
      allGames: HACK_GAME_TYPES.map(g => ({
        ...g,
        selected: g.key === this._gameKey
      }))
    };
  }

  _stopLoop() {
    this._mountToken = (this._mountToken || 0) + 1;
    if (this._stageTimer) {
      clearTimeout(this._stageTimer);
      this._stageTimer = null;
      this._transitioning = false;
    }
    if (this._timerId) {
      clearInterval(this._timerId);
      this._timerId = null;
    }
    try { this._renderer?.destroy?.(); } catch {}
    this._renderer = null;
  }

  _handleLiveCommand(cmdObj = {}) {
    if (this._ended) return false;
    const cmd = String(cmdObj.cmd || "");
    const amount = Number(cmdObj.amount) || 0;
    if (cmd === "recall") {
      this._ended = true;
      this._stopLoop();
      ui.notifications?.info("ГМ отозвал активный вызов взлома.");
      this._resolveAndClose({
        ok: false,
        mode: "cancelled",
        gameKey: this._gameKey,
        level: this._assist.level,
        tier: this._assist.tier,
        elapsedSec: Math.max(0, (Date.now() - this._sessionStartAt) / 1000),
        mistakes: this._mistakes,
        dos: 0,
        summary: "Вызов отозван ГМом."
      });
      return true;
    }
    if (cmd === "add_time" && !this._noTimer) {
      const add = Math.max(5, Math.min(180, amount || 15));
      this._bonusTimeSec += add;
      if (this._cfg.timerMode === "shared") this._sharedLimit += add;
      this._timeLimit = Math.max(this._timeLimit, this._timeLeft + add);
      this._timeLeft += add;
      hackSfx.hint();
      this._updateTimerUi?.();
      this._toastFn?.(`ГМ ДОБАВИЛ +${add} С`);
      return true;
    }
    if (cmd === "add_hint") {
      const add = Math.max(1, Math.min(5, amount || 1));
      this._hintsLeft += add;
      const root = this.element;
      const btn = root?.querySelector?.("[data-hk-hint]");
      const cnt = root?.querySelector?.("[data-hk-hint-cnt]");
      if (cnt) cnt.textContent = String(this._hintsLeft);
      if (btn) btn.disabled = this._hintsLeft <= 0;
      hackSfx.hint();
      this._toastFn?.(`ГМ ВЫДАЛ ПОДСКАЗКУ (+${add})`);
      return true;
    }
    if (cmd === "force_win") {
      this._finishFn?.(true, "Доступ открыт по решению ГМа.", { forceFinal: true });
      return true;
    }
    return false;
  }

  _reportChallengeStatus(state, payload = {}) {
    if (!this._cfg.challengeId) return;
    const data = {
      challengeId: this._cfg.challengeId,
      state,
      actorId: this._cfg.actor?.id || "",
      actorName: this._cfg.actor?.name || "",
      gameKey: this._gameKey,
      stageIdx: this._stageIdx,
      stageCount: this._stages.length,
      timeLeft: this._noTimer ? 0 : Math.max(0, Math.round(this._timeLeft)),
      noTimer: this._noTimer,
      mode: payload.mode || "minigame",
      elapsedSec: payload.elapsedSec || 0,
      mistakes: payload.mistakes ?? this._mistakes,
      dos: payload.dos || 0,
      summary: payload.summary || ""
    };
    if (game.user?.isGM) {
      import("./boot.mjs")
        .then(m => m.recordGmChallengeStatus?.(
          { ...data, userId: game.user.id, userName: game.user.name },
          { ephemeral: state === "progress" && !payload.stageTransition }
        ))
        .catch(() => {});
    } else if (state === "progress" && !payload.stageTransition && typeof game.socket?.emit === "function") {
      // Эфемерный heartbeat таймера/ошибок шлём напрямую по сокету (0 записей БД и 0 updateUser-штормов).
      game.socket.emit(`system.${NS}`, { whHack: "progress", payload: data });
    } else {
      sendGmRequest("whHackChallengeStatus", data).catch(() => {});
    }
  }

  activateListeners(html) {
    super.activateListeners(html);
    const root = html?.[0] ?? html;
    if (!root) return;

    this._stopLoop();
    const stage = root.querySelector("[data-hk-stage]");
    const clockEl = root.querySelector("[data-hk-clock]");
    const tfillEl = root.querySelector("[data-hk-tfill]");
    const timerBox = root.querySelector("[data-hk-timer]");
    const hintBtn = root.querySelector("[data-hk-hint]");
    const hintCnt = root.querySelector("[data-hk-hint-cnt]");
    const overlayEl = root.querySelector("[data-hk-overlay]");
    const toastEl = root.querySelector("[data-hk-toast]");

    let toastTimer = null;
    this._toastFn = (msg) => {
      if (!toastEl) return;
      toastEl.textContent = msg;
      toastEl.hidden = false;
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(() => { toastEl.hidden = true; }, 1600);
    };

    const updateTimerUi = () => {
      if (this._noTimer) return;
      if (clockEl) clockEl.textContent = fmtClock(this._timeLeft);
      const ratio = Math.max(0, Math.min(1, this._timeLeft / Math.max(1, this._timeLimit)));
      if (tfillEl) {
        tfillEl.style.width = `${(ratio * 100).toFixed(1)}%`;
        tfillEl.classList.toggle("is-warn", ratio <= 0.35 && ratio > 0.16);
        tfillEl.classList.toggle("is-crit", ratio <= 0.16);
      }
      if (timerBox) {
        timerBox.classList.toggle("is-warn", ratio <= 0.35 && ratio > 0.16);
        timerBox.classList.toggle("is-crit", ratio <= 0.16);
      }
    };
    this._updateTimerUi = updateTimerUi;

    const showResult = (res) => {
      if (!overlayEl) return;
      const card = overlayEl.querySelector("[data-hk-rescard]");
      const ico = overlayEl.querySelector("[data-hk-resico]");
      const ttl = overlayEl.querySelector("[data-hk-restitle]");
      const sum = overlayEl.querySelector("[data-hk-ressummary]");
      const clueEl = overlayEl.querySelector("[data-hk-resclue]");
      const stEl = overlayEl.querySelector("[data-hk-resstats]");
      if (card) {
        card.classList.toggle("is-ok", Boolean(res.ok));
        card.classList.toggle("is-bad", !res.ok);
      }
      if (ico) {
        ico.textContent = "";
        const iEl = document.createElement("i");
        iEl.className = res.ok ? "fa-solid fa-unlock-keyhole" : "fa-solid fa-triangle-exclamation";
        ico.appendChild(iEl);
      }
      if (ttl) ttl.textContent = res.ok ? "ДОСТУП ОТКРЫТ" : "ВТОРЖЕНИЕ ПРЕРВАНО";
      if (sum) sum.textContent = res.summary || (res.ok ? "Узел успешно взломан." : (this._cfg.failAlert || "Защита заблокировала сеанс."));
      if (clueEl) {
        if (res.ok && this._cfg.winClue) {
          clueEl.textContent = this._cfg.winClue;
          clueEl.hidden = false;
        } else {
          clueEl.hidden = true;
        }
      }
      if (stEl) {
        stEl.textContent = "";
        const items = [
          `Время: ${res.elapsedSec.toFixed(1)} с`,
          `Ошибки: ${res.mistakes}`,
          this._stages.length > 1 ? `Этапы: ${res.ok ? this._stages.length : this._stageIdx + 1}/${this._stages.length}` : (res.ok ? `Успехи: ${res.dos}` : `Ур. ${res.level}/10`)
        ];
        for (const text of items) {
          const sp = document.createElement("span");
          sp.className = "hk-res-pill";
          sp.textContent = text;
          stEl.appendChild(sp);
        }
      }
      overlayEl.hidden = false;
    };

    const finishGame = async (ok, summary, { forceFinal = false } = {}) => {
      if (this._ended) return;

      // Если это многоэтапная цепочка и игрок прошёл не последний этап — переходим на следующий!
      if (ok && !forceFinal && this._stageIdx + 1 < this._stages.length) {
        this._ended = true;
        this._stopLoop();
        this._transitioning = true;
        if (this._cfg.timerMode === "shared" && !this._noTimer) {
          this._sharedLeft = Math.max(5, this._timeLeft);
        }
        hackSfx.pinLock();
        const nextIdx = this._stageIdx + 1;
        const nextSt = this._stages[nextIdx];
        const nextMeta = HACK_GAME_MAP[nextSt.gameKey] || HACK_GAME_MAP.matrix;
        this._toastFn?.(`ЭТАП ${this._stageIdx + 1} ПРОЙДЕН → ${nextSt.label || nextMeta.label}`);
        this._stageTimer = setTimeout(() => {
          this._stageTimer = null;
          this._transitioning = false;
          if (!this.rendered) return;
          this._buildStage(nextIdx, { resetShared: false });
          this._reportChallengeStatus("progress", { mode: "minigame", stageTransition: true });
          this.render(false);
        }, 650);
        return;
      }

      this._ended = true;
      this._stopLoop();
      const elapsedSec = Math.max(0.1, (Date.now() - this._sessionStartAt) / 1000);
      const timeRatio = this._noTimer ? 0.5 : Math.max(0, Math.min(1, this._timeLeft / Math.max(1, this._timeLimit)));
      const dos = ok
        ? Math.max(1, 1 + Math.floor(timeRatio * 3) + (this._mistakes === 0 ? 1 : 0) + (this._cfg.infoWard || 0))
        : -Math.max(1, 1 + this._mistakes);

      if (ok) hackSfx.win();
      else hackSfx.lose();

      this._result = {
        ok: Boolean(ok),
        mode: "minigame",
        gameKey: this._gameKey,
        level: this._assist.level,
        tier: this._assist.tier,
        stageCount: this._stages.length,
        elapsedSec,
        mistakes: this._mistakes,
        dos,
        summary: String(summary || "")
      };

      showResult(this._result);
      this._reportChallengeStatus(ok ? "won" : "lost", this._result);

      if (this._cfg.postChat && !this._cfg.practice) {
        await this._postMinigameChat(this._result);
      }
    };
    this._finishFn = finishGame;

    const api = {
      isEnded: () => this._ended,
      addMistake: () => {
        this._mistakes++;
        this._reportChallengeStatus("progress", { mode: "minigame" });
      },
      addTime: (deltaSec) => {
        const d = Number(deltaSec) || 0;
        if (!d || this._ended || this._noTimer) return;
        this._bonusTimeSec += d;
        const elapsed = (Date.now() - this._startAt) / 1000;
        const baseStart = this._cfg.timerMode === "shared" ? this._sharedLeft : this._timeLimit;
        this._timeLeft = Math.max(0, Math.min(this._timeLimit + 20, baseStart + this._bonusTimeSec - elapsed));
        updateTimerUi();
      },
      finish: (ok, summary) => { finishGame(ok, summary); }
    };

    const mountToken = ++this._mountToken;
    const loader = MOUNT_LOADERS[this._gameKey] || MOUNT_LOADERS.matrix;
    this._startAt = Date.now();
    const stageStartLeft = this._cfg.timerMode === "shared" ? this._sharedLeft : this._timeLimit;

    const startClockLoop = () => {
      updateTimerUi();
      // В тренировочном режиме без таймера (и без живого challengeId) 120мс-цикл не нужен.
      if (this._noTimer && !this._cfg?.challengeId) return;
      this._timerId = setInterval(() => {
        if (this._ended) return;
        const now = Date.now();
        if (!this._noTimer) {
          const elapsed = (now - this._startAt) / 1000;
          this._timeLeft = Math.max(0, stageStartLeft + this._bonusTimeSec - elapsed);
          updateTimerUi();
          if (this._timeLeft <= 0) {
            finishGame(false, this._cfg.failAlert || "Время сеанса истекло — защита сбросила канал.");
            return;
          }
        }
        if (this._cfg.challengeId && now - this._heartbeatAt >= 2500) {
          this._heartbeatAt = now;
          this._reportChallengeStatus("progress", { mode: "minigame" });
        }
      }, 120);
    };

    this._reportChallengeStatus(this._stageIdx === 0 ? "opened" : "progress", { mode: "minigame", stageTransition: true });
    this._heartbeatAt = Date.now();

    loader()
      .then((mountFn) => {
        if (mountToken !== this._mountToken || this._ended) return;
        this._startAt = Date.now();
        if (stage && typeof mountFn === "function") {
          this._renderer = mountFn(stage, this._puzzle, api);
        }
        startClockLoop();
      })
      .catch((err) => {
        console.error("warhammer-dbc | HackMinigameApp renderer load failed:", err);
        if (mountToken === this._mountToken && !this._ended) {
          finishGame(false, "Ошибка загрузки модуля мини-игры.");
        }
      });

    hintBtn?.addEventListener("click", () => {
      if (this._ended || this._hintsLeft <= 0) return;
      const used = this._renderer?.useHint?.();
      if (used) {
        this._hintsLeft = Math.max(0, this._hintsLeft - 1);
        if (hintCnt) hintCnt.textContent = String(this._hintsLeft);
        if (this._hintsLeft <= 0) hintBtn.disabled = true;
      }
    });

    root.querySelector("[data-hk-mute]")?.addEventListener("click", (ev) => {
      const next = !isHackAudioMuted();
      setHackAudioMuted(next);
      const ic = ev.currentTarget.querySelector("i");
      if (ic) ic.className = next ? "fa-solid fa-volume-xmark" : "fa-solid fa-volume-high";
    });

    root.querySelector("[data-hk-switch]")?.addEventListener("change", (ev) => {
      const nextKey = String(ev.currentTarget.value || "");
      if (!HACK_GAME_MAP[nextKey] || nextKey === this._gameKey) return;
      this._stopLoop();
      this._stages[this._stageIdx].gameKey = nextKey;
      this._cfg.seed = null;
      this._buildStage(this._stageIdx, { resetShared: false });
      this.render(false);
    });

    const restart = () => {
      this._stopLoop();
      this._cfg.seed = null;
      this._mistakes = 0;
      this._sessionStartAt = Date.now();
      this._buildStage(0, { resetShared: true });
      this.render(false);
    };
    root.querySelector("[data-hk-restart]")?.addEventListener("click", restart);
    root.querySelector("[data-hk-retry]")?.addEventListener("click", restart);

    root.querySelector("[data-hk-close-res]")?.addEventListener("click", () => {
      this._resolveAndClose(this._result);
    });

    root.querySelector("[data-hk-cancel]")?.addEventListener("click", () => {
      const payload = this._result || {
        ok: false,
        mode: "cancelled",
        gameKey: this._gameKey,
        level: this._assist.level,
        tier: this._assist.tier,
        elapsedSec: Math.max(0, (Date.now() - this._sessionStartAt) / 1000),
        mistakes: this._mistakes,
        dos: 0,
        summary: "Сеанс взлома прерван оператором."
      };
      if (!this._ended || this._transitioning) this._reportChallengeStatus("cancelled", payload);
      this._resolveAndClose(payload);
    });

    root.querySelector("[data-hk-dice]")?.addEventListener("click", async () => {
      if (this._ended) return;
      this._ended = true;
      this._stopLoop();

      if (this._cfg.onDiceFallback) {
        try {
          const customRes = await this._cfg.onDiceFallback();
          const out = {
            ok: Boolean(customRes?.ok),
            mode: "dice",
            gameKey: this._gameKey,
            level: this._assist.level,
            tier: this._assist.tier,
            elapsedSec: 0,
            mistakes: 0,
            dos: Number(customRes?.dos) || (customRes?.ok ? 1 : -1),
            summary: String(customRes?.summary || "Разрешено броском 1d100."),
            d100: customRes?.d100 || null
          };
          this._reportChallengeStatus(out.ok ? "won" : "lost", out);
          this._resolveAndClose(out);
        } catch (err) {
          console.error("warhammer-dbc | HackMinigameApp onDiceFallback:", err);
          this._resolveAndClose({ ok: false, mode: "cancelled", gameKey: this._gameKey, level: this._assist.level, tier: this._assist.tier, elapsedSec: 0, mistakes: 0, dos: 0, summary: "Ошибка броска 1d100." });
        }
        return;
      }

      const actor = this._cfg.actor;
      const target = this._assist.d100Threshold;
      const ward = this._cfg.infoWard;
      const roll = await new Roll("1d100").evaluate();
      const rv = roll.total;
      const tRes = evalTest(rv, target, actor ? testOpts(actor, "int") : {});
      const ok = tRes.success && (ward <= 0 || tRes.deg > ward);
      const dos = tRes.success ? tRes.deg : -tRes.deg;

      if (this._cfg.postChat && !this._cfg.practice) {
        const gMeta = HACK_GAME_MAP[this._gameKey] || HACK_GAME_MAP.matrix;
        const whisper = resolveChatWhisper(this._cfg.chatVisibility, actor);
        await ChatMessage.create({
          speaker: actor ? ChatMessage.getSpeaker({ actor }) : ChatMessage.getSpeaker(),
          rolls: [roll],
          sound: CONFIG.sounds?.dice,
          ...(whisper ? { whisper } : {}),
          content: `<div class="wh-cog-hackmsg ${ok ? "ok" : "bad"}">
            <b><i class="fa-solid ${esc(gMeta.icon)}"></i> Взлом «${esc(this._cfg.targetTitle)}» (1d100)</b>
            <div>${esc(this._assist.skillLabel)} · ${esc(this._assist.tierMeta?.label || "")} (Ур. ${this._assist.level}/10) → порог <b>${target}%</b>${ward ? ` · Инфограждение <b>${ward}</b>` : ""}</div>
            <div>1d100 = <b>${rv}</b> — ${ok ? `успех, ${tRes.deg} ст.` : (tRes.success && ward > 0 ? `отражено Инфограждением (${tRes.deg} ≤ ${ward})` : `провал, ${tRes.deg} ст.`)}</div>
          </div>`
        });
      }

      const out = {
        ok,
        mode: "dice",
        gameKey: this._gameKey,
        level: this._assist.level,
        tier: this._assist.tier,
        elapsedSec: 0,
        mistakes: 0,
        dos,
        summary: ok ? `Бросок 1d100 = ${rv} ≤ ${target} (${tRes.deg} ст. успеха).` : `Бросок 1d100 = ${rv} против ${target} — провал.`,
        d100: { rollValue: rv, target, deg: tRes.deg, success: tRes.success }
      };
      this._reportChallengeStatus(ok ? "won" : "lost", out);
      this._resolveAndClose(out);
    });
  }

  async _postMinigameChat(res) {
    try {
      const actor = this._cfg.actor;
      const gMeta = HACK_GAME_MAP[res.gameKey] || HACK_GAME_MAP.matrix;
      const whisper = resolveChatWhisper(this._cfg.chatVisibility, actor);
      const chainNote = this._stages.length > 1 ? ` · этапов: ${this._stages.length}` : "";
      const clueHtml = (res.ok && this._cfg.winClue)
        ? `<div class="wh-cog-clue"><i class="fa-solid fa-scroll"></i> ${esc(this._cfg.winClue)}</div>`
        : "";
      const failHtml = (!res.ok && this._cfg.failAlert)
        ? `<div class="wh-cog-clue is-bad"><i class="fa-solid fa-triangle-exclamation"></i> ${esc(this._cfg.failAlert)}</div>`
        : "";
      await ChatMessage.create({
        speaker: actor ? ChatMessage.getSpeaker({ actor }) : ChatMessage.getSpeaker(),
        ...(whisper ? { whisper } : {}),
        content: `<div class="wh-cog-hackmsg ${res.ok ? "ok" : "bad"}">
          <b><i class="fa-solid ${esc(gMeta.icon)}"></i> ${res.ok ? "Взлом выполнен" : "Взлом провален"}: «${esc(this._cfg.targetTitle)}»</b>
          <div>Механика: <b>${esc(gMeta.label)}</b>${chainNote} · ${esc(this._assist.tierMeta?.label || "")} (Ур. ${res.level}/10)</div>
          <div>${esc(res.summary)} (${res.elapsedSec.toFixed(1)} с · ошибок: ${res.mistakes}${res.ok ? ` · Успехи: ${res.dos}` : ""})</div>
          ${clueHtml}${failHtml}
        </div>`
      });
    } catch (err) {
      console.warn("warhammer-dbc | _postMinigameChat:", err);
    }
  }

  _resolveAndClose(payload) {
    if (!this._resolved) {
      this._resolved = true;
      this._onResolve?.(payload);
    }
    this.close();
  }

  async close(options) {
    const wasTransitioning = Boolean(this._transitioning);
    this._stopLoop();
    if (this._cfg.challengeId && _activeChallengeApps.get(this._cfg.challengeId) === this) {
      _activeChallengeApps.delete(this._cfg.challengeId);
    }
    if (!this._resolved) {
      this._resolved = true;
      const fallback = this._result || {
        ok: false,
        mode: "cancelled",
        gameKey: this._gameKey,
        level: this._assist.level,
        tier: this._assist.tier,
        elapsedSec: Math.max(0, (Date.now() - (this._sessionStartAt || Date.now())) / 1000),
        mistakes: this._mistakes,
        dos: 0,
        summary: "Окно взлома закрыто."
      };
      if (!this._ended || wasTransitioning) this._reportChallengeStatus("cancelled", fallback);
      this._onResolve?.(fallback);
    }
    return super.close(options);
  }
}

/**
 * Открыть интерактивную мини-игру взлома и дождаться её результата.
 * По базе доступно только ГМу, либо по подписанному вызову от ГМа / явно разрешённому объекту.
 */
export function openHackMinigame(config = {}) {
  const allowed = Boolean(
    game.user?.isGM
    || config.challengeId
    || config._authorized
  );
  if (!allowed) {
    ui.notifications?.warn("Мини-игры взлома выводит только ГМ.");
    return Promise.resolve({ ok: false, mode: "cancelled", summary: "Доступ только через ГМа." });
  }
  return new Promise((resolve) => {
    Promise.resolve(ensureStyle("hacking")).finally(() => {
      const app = new HackMinigameApp(config, resolve);
      app.render(true);
    });
  });
}
