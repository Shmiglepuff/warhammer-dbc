// module/apps/hacking/hub.mjs
// Конструктор Взломов ГМа (HackHubApp — тонкий класс-координатор над hub-fields / hub-discovery / hub-listeners).

import {
  HACK_BUILTIN_PRESETS,
  HACK_DIFFICULTY_TIERS,
  HACK_GAME_MAP,
  HACK_GAME_TYPES,
  hackLevelToTier,
  resolveHackLevel
} from "../../constants/hacking-minigames.mjs";
import { sanitizeHackCustom } from "../../helpers/hacking-engines.mjs";
import { computeActorCyberDefense } from "../../helpers/noosphere-hacking.mjs";
import { ensureTemplates } from "../../helpers/template-loader.mjs";
import { WhAppBase } from "../../sheets/v2/legacy-app.mjs";
import { listGmChallenges, listHackRequests } from "./boot.mjs";
import {
  ACTIVE_STATES,
  NS,
  STATE_LABELS,
  buildExtendedTuneFields,
  fmtClock,
  makeStage,
  normalizeTab
} from "./hub-fields.mjs";
import {
  formatPresetEntry,
  listAccessibleCogitators,
  listLockedDoorsOnScene,
  readCustomPresets,
  resolveOperatorActor
} from "./hub-discovery.mjs";
import { bindHubListeners } from "./hub-listeners.mjs";

export { resolveOperatorActor, listLockedDoorsOnScene } from "./hub-discovery.mjs";

let _hubInstance = null;

export class HackHubApp extends WhAppBase {
  static get defaultOptions() {
    return foundry.utils.mergeObject(super.defaultOptions, {
      id: "wh-hack-hub",
      classes: ["warhammer-dbc", "wh-holo", "wh-hack-hub"],
      title: "Конструктор Взломов ГМа",
      template: "systems/warhammer-dbc/templates/apps/hack-hub.hbs",
      width: 920,
      height: 700,
      resizable: true
    });
  }

  constructor({ actor = null, tab = "designer", targetUserId = "", prefill = null } = {}) {
    super();
    this._explicitActor = actor;
    this._tab = normalizeTab(tab);
    this._tuneOpen = false;
    this._consOpen = false;
    this._activeStageIdx = 0;

    const nonGmUsers = [...(game.users || [])]
      .filter(u => !u.isGM)
      .sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name, "ru"));
    this._focusedUserId = (targetUserId && game.users?.get?.(targetUserId))
      ? targetUserId
      : (nonGmUsers[0]?.id || "");
    this._userActorMap = new Map();

    this._gm = {
      targetTitle: "Защищённый узел",
      stages: [makeStage("auto", 5)],
      infoWard: 0,
      extraMod: 0,
      timerMode: "per_stage",
      sharedTimeSec: 0,
      skillWeight: "normal",
      gmNote: "",
      winClue: "",
      failAlert: "",
      chatVisibility: "public",
      allowDiceFallback: false,
      allowSwitch: false,
      linkedDoor: null,
      linkedCogitator: null,
      linkedLabel: "",
      consequences: {
        unlockDoor: true,
        unlockCogitator: true,
        winJournalId: "",
        winMacroId: "",
        failFatigue: false,
        failMacroId: ""
      }
    };

    if (prefill) this.applyPrefill(prefill);

    this._onTrackerHook = (rec, opts = {}) => {
      if (!this.rendered) return;
      if (opts?.ephemeral && rec?.challengeId) {
        if (this._tab === "live") this._patchLiveChallengeCard(rec);
        else this._refreshLiveBadgesOnly();
        return;
      }
      if (this._tab === "live") { this.render(false); return; }
      const activeTag = document.activeElement?.tagName;
      const typingInside = Boolean(
        this.element?.contains?.(document.activeElement)
        && (activeTag === "INPUT" || activeTag === "TEXTAREA" || activeTag === "SELECT")
      );
      if (typingInside) this._refreshLiveBadgesOnly();
      else this.render(false);
    };
    Hooks.on("warhammerDbc.hackTrackerUpdated", this._onTrackerHook);
  }

  _patchLiveChallengeCard(rec) {
    const root = this.element;
    if (!root || !rec?.challengeId) return;
    const escId = typeof CSS?.escape === "function"
      ? CSS.escape(String(rec.challengeId))
      : String(rec.challengeId).replace(/["\\]/g, "\\$&");
    const card = root.querySelector(`[data-hklive-card="${escId}"]`);
    if (!card) { this.render(false); return; }
    const stageEl = card.querySelector("[data-hklive-stage]");
    if (stageEl) {
      const stageCount = Math.max(1, Number(rec.stageCount) || 1);
      stageEl.textContent = `${Math.min(stageCount, (Number(rec.stageIdx) || 0) + 1)}/${stageCount}`;
    }
    const clockEl = card.querySelector("[data-hklive-clock]");
    if (clockEl) clockEl.textContent = rec.noTimer ? "∞" : (rec.timeLeft > 0 ? fmtClock(rec.timeLeft) : "—");
    const misEl = card.querySelector("[data-hklive-mistakes]");
    if (misEl) misEl.textContent = String(Number(rec.mistakes) || 0);
  }

  _refreshLiveBadgesOnly() {
    const root = this.element;
    if (!root) return;
    const activeCount = listGmChallenges().filter(c => ACTIVE_STATES.has(c.state)).length;
    const badge = root.querySelector("[data-hkhub-live-badge]");
    if (badge) {
      badge.textContent = String(activeCount);
      badge.hidden = activeCount <= 0;
    }
  }

  applyPrefill(p = {}) {
    if (!p || typeof p !== "object") return;
    if (p.targetUserId && game.users?.get?.(p.targetUserId)) this._focusedUserId = p.targetUserId;
    if (p.actorId && this._focusedUserId) this._userActorMap.set(this._focusedUserId, String(p.actorId));
    if (p.targetTitle) this._gm.targetTitle = String(p.targetTitle);
    const fallbackLevel = p.level != null
      ? Math.max(1, Math.min(10, Math.trunc(Number(p.level) || 5)))
      : (p.security ? resolveHackLevel(p.security, p.infoWard || 0) : (this._gm.stages[0]?.level || 5));

    if (Array.isArray(p.stages) && p.stages.length) {
      this._gm.stages = p.stages.slice(0, 5).map(s => makeStage(s.gameKey, s.level ?? fallbackLevel, s.label, s.custom));
      this._activeStageIdx = 0;
    } else if (p.gameKey || p.level != null || p.security || p.custom) {
      this._gm.stages = [makeStage(p.gameKey || this._gm.stages[0]?.gameKey || "auto", fallbackLevel, "", p.custom)];
      this._activeStageIdx = 0;
    }

    if (p.infoWard != null) this._gm.infoWard = Math.max(0, Math.min(6, Math.trunc(Number(p.infoWard) || 0)));
    if (p.extraMod != null) this._gm.extraMod = Math.max(-40, Math.min(40, Math.trunc(Number(p.extraMod) || 0)));
    if (p.timerMode) this._gm.timerMode = String(p.timerMode);
    if (p.sharedTimeSec != null) this._gm.sharedTimeSec = Math.max(0, Math.trunc(Number(p.sharedTimeSec) || 0));
    if (p.skillWeight) this._gm.skillWeight = String(p.skillWeight);
    if (p.gmNote != null) this._gm.gmNote = String(p.gmNote);
    if (p.winClue != null) this._gm.winClue = String(p.winClue);
    if (p.failAlert != null) this._gm.failAlert = String(p.failAlert);
    if (p.chatVisibility) this._gm.chatVisibility = String(p.chatVisibility);
    if (p.allowDiceFallback != null) this._gm.allowDiceFallback = Boolean(p.allowDiceFallback);
    if (p.allowSwitch != null) this._gm.allowSwitch = Boolean(p.allowSwitch);
    if (p.consequences && typeof p.consequences === "object") {
      this._gm.consequences = { ...this._gm.consequences, ...p.consequences };
    }
    this._gm.linkedDoor = p.linkedDoor || null;
    this._gm.linkedCogitator = p.linkedCogitator || null;
    this._gm.linkedLabel = p.linkedDoor?.label || p.linkedCogitator?.label || "";
  }

  _activeStage() {
    if (!this._gm.stages.length) this._gm.stages = [makeStage("auto", 5)];
    this._activeStageIdx = Math.max(0, Math.min(this._gm.stages.length - 1, this._activeStageIdx));
    return this._gm.stages[this._activeStageIdx];
  }

  _actorChoicesForUser(u) {
    const owned = [...(game.actors || [])].filter(a => a.type === "character" && a.testUserPermission?.(u, "OWNER"));
    if (u.character && !owned.some(a => a.id === u.character.id)) owned.unshift(u.character);
    const chosenId = this._userActorMap.get(u.id) || u.character?.id || owned[0]?.id || "";
    if (chosenId) this._userActorMap.set(u.id, chosenId);
    return owned.map(a => {
      const cDef = a.system ? computeActorCyberDefense(a) : null;
      return {
        id: a.id,
        name: a.name,
        img: a.img,
        tech: cDef?.techUseTotal ?? 0,
        sec: cDef?.securityTotal ?? 0,
        selected: a.id === chosenId
      };
    });
  }

  _buildNodePayload(forUserId = "") {
    const stages = this._gm.stages.slice(0, 5).map(s => ({
      gameKey: s.gameKey || "auto",
      level: Math.max(1, Math.min(10, Math.trunc(Number(s.level) || 5))),
      label: String(s.label || "").trim(),
      custom: sanitizeHackCustom({ ...s.custom, skillWeight: this._gm.skillWeight, noTimer: this._gm.timerMode === "none" })
    }));
    return {
      targetTitle: this._gm.targetTitle.trim() || "Защищённый узел",
      actorId: forUserId ? (this._userActorMap.get(forUserId) || "") : "",
      stages,
      gameKey: stages[0].gameKey,
      level: stages[0].level,
      infoWard: this._gm.infoWard,
      extraMod: this._gm.extraMod,
      timerMode: this._gm.timerMode,
      sharedTimeSec: this._gm.sharedTimeSec,
      skillWeight: this._gm.skillWeight,
      gmNote: this._gm.gmNote,
      winClue: this._gm.winClue,
      failAlert: this._gm.failAlert,
      chatVisibility: this._gm.chatVisibility,
      allowDiceFallback: this._gm.allowDiceFallback,
      allowSwitch: this._gm.allowSwitch,
      linkedDoor: this._gm.linkedDoor,
      linkedCogitator: this._gm.linkedCogitator,
      consequences: { ...this._gm.consequences }
    };
  }

  async getData() {
    await ensureTemplates([
      "systems/warhammer-dbc/templates/apps/hack-hub-gm.hbs",
      "systems/warhammer-dbc/templates/apps/hack-hub-library.hbs",
      "systems/warhammer-dbc/templates/apps/hack-hub-live.hbs"
    ]);

    const actor = resolveOperatorActor(this._explicitActor);
    const lockedDoors = listLockedDoorsOnScene(canvas?.scene);
    const cogitators = listAccessibleCogitators();
    const rawChallenges = listGmChallenges();

    const activeByUser = new Map();
    for (const c of rawChallenges) {
      if (ACTIVE_STATES.has(c.state) && !activeByUser.has(c.userId)) activeByUser.set(c.userId, c);
    }

    const players = [...(game.users || [])]
      .filter(u => !u.isGM)
      .sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name, "ru"))
      .map(u => {
        const choices = this._actorChoicesForUser(u);
        const selAct = choices.find(x => x.selected) || choices[0] || null;
        const live = activeByUser.get(u.id);
        return {
          id: u.id,
          name: u.name,
          active: Boolean(u.active),
          focused: this._focusedUserId === u.id,
          img: selAct?.img || u.avatar || "icons/svg/mystery-man.svg",
          actorChoices: choices,
          liveBadge: live ? `В игре (${live.stageIdx + 1}/${live.stageCount})` : ""
        };
      });

    if (!players.some(p => p.focused) && players.length) {
      this._focusedUserId = players[0].id;
      players[0].focused = true;
    }

    const challenges = rawChallenges.map(c => {
      const gLabel = c.gameKey === "auto" ? "Авто" : (HACK_GAME_MAP[c.gameKey]?.short || c.gameKey);
      return {
        ...c,
        gameLabel: gLabel,
        stageNum: Math.min(c.stageCount, (c.stageIdx || 0) + 1),
        isActive: ACTIVE_STATES.has(c.state),
        isWon: c.state === "won",
        stateLabel: STATE_LABELS[c.state] || c.state,
        clockText: c.noTimer ? "∞" : (c.timeLeft > 0 ? fmtClock(c.timeLeft) : "—"),
        elapsedText: c.mode === "dice" ? "1d100" : `${(Number(c.elapsedSec) || 0).toFixed(1)} с`
      };
    });

    const st = this._activeStage();
    const stTierMeta = HACK_DIFFICULTY_TIERS[hackLevelToTier(st.level) - 1] || HACK_DIFFICULTY_TIERS[2];
    const stGame = st.gameKey || "auto";

    return {
      actor,
      isTabDesigner: this._tab === "designer",
      isTabLibrary: this._tab === "library",
      isTabLive: this._tab === "live",
      requests: listHackRequests().map(r => ({
        ...r,
        gameLabel: r.gameKey === "auto" ? "Авто" : (HACK_GAME_MAP[r.gameKey]?.short || r.gameKey)
      })),
      lockedDoors,
      lockedDoorsCount: lockedDoors.length,
      cogitators,
      players,
      focusedPlayer: players.find(p => p.focused) || null,
      gm: this._gm,
      isSharedTimer: this._gm.timerMode === "shared",
      gmLinkedLabel: this._gm.linkedLabel || "",
      tuneOpen: this._tuneOpen,
      consOpen: this._consOpen,
      stagesCount: this._gm.stages.length,
      canAddStage: this._gm.stages.length < 5,
      canDelStage: this._gm.stages.length > 1,
      stageTabs: this._gm.stages.map((s, idx) => {
        const gm = HACK_GAME_MAP[s.gameKey];
        return { idx, num: idx + 1, active: idx === this._activeStageIdx, icon: gm?.icon || "fa-shuffle", short: s.label || gm?.short || "Авто", level: s.level };
      }),
      activeStage: {
        ...st,
        tierMeta: stTierMeta,
        isAuto: stGame === "auto",
        isMath: stGame === "math",
        isWords: stGame === "words",
        isWordle: stGame === "wordle",
        isMatrix: stGame === "matrix",
        isMaze: stGame === "maze",
        isSignal: stGame === "signal",
        isLockpick: stGame === "lockpick",
        extraTuneFields: buildExtendedTuneFields(stGame, st.custom)
      },
      presets: [
        ...HACK_BUILTIN_PRESETS.map(p => formatPresetEntry(p, false)),
        ...readCustomPresets().map(p => formatPresetEntry(p, true))
      ],
      challenges,
      activeChallengesCount: challenges.filter(c => c.isActive).length,
      journals: [...(game.journal || [])]
        .filter(j => !j.flags?.[NS]?.cogitator)
        .slice(0, 60)
        .map(j => ({ id: j.id, name: j.name, selectedWin: j.id === this._gm.consequences.winJournalId })),
      macros: [...(game.macros || [])]
        .slice(0, 60)
        .map(m => ({ id: m.id, name: m.name, selectedWin: m.id === this._gm.consequences.winMacroId, selectedFail: m.id === this._gm.consequences.failMacroId })),
      games: HACK_GAME_TYPES.map(g => ({
        ...g,
        skillHint: g.skill === "security" ? "Security(I)" : "Tech-Use + Security",
        selectedStage: g.key === stGame
      }))
    };
  }

  activateListeners(html) {
    super.activateListeners(html);
    const root = html?.[0] ?? html;
    if (root) bindHubListeners(this, root);
  }

  async close(options) {
    if (this._onTrackerHook) {
      Hooks.off("warhammerDbc.hackTrackerUpdated", this._onTrackerHook);
      this._onTrackerHook = null;
    }
    if (_hubInstance === this) _hubInstance = null;
    return super.close(options);
  }
}

export function openHackHub(opts = {}) {
  if (!game.user?.isGM) {
    ui.notifications?.warn("Конструктор мини-игр взлома доступен только ГМу.");
    return null;
  }
  if (_hubInstance?.rendered) {
    if (opts.actor) _hubInstance._explicitActor = opts.actor;
    if (opts.tab) _hubInstance._tab = normalizeTab(opts.tab);
    if (opts.targetUserId) _hubInstance._focusedUserId = opts.targetUserId;
    if (opts.prefill) _hubInstance.applyPrefill(opts.prefill);
    _hubInstance.render(false);
    _hubInstance.bringToFront?.();
    return _hubInstance;
  }
  _hubInstance = new HackHubApp(opts);
  _hubInstance.render(true);
  return _hubInstance;
}
