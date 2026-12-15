// module/apps/hacking/hub-listeners.mjs
// Привязка всех DOM-слушателей Конструктора Взломов ГМа (вкладки, игроки, цепочки, библиотека, живой пульт).

import {
  HACK_BUILTIN_PRESETS,
  HACK_DIFFICULTY_TIERS,
  HACK_GAME_MAP,
  hackLevelToTier
} from "../../constants/hacking-minigames.mjs";
import { openHackMinigame } from "./app.mjs";
import {
  dismissHackRequest,
  listGmChallenges,
  listHackRequests,
  sendHackChallengeToPlayer,
  sendLiveDirective
} from "./boot.mjs";
import { NS, defaultStageCustom, makeStage, normalizeTab } from "./hub-fields.mjs";
import {
  listAccessibleCogitators,
  listLockedDoorsOnScene,
  readCustomPresets,
  resolveOperatorActor
} from "./hub-discovery.mjs";

export function bindHubListeners(hub, root) {
  // ── Вкладки и шапка ──
  root.querySelectorAll("[data-hkhub-tab]").forEach(btn => {
    btn.addEventListener("click", () => {
      hub._tab = normalizeTab(btn.dataset.hkhubTab);
      hub.render(false);
    });
  });

  root.querySelector("[data-hkhub-refresh]")?.addEventListener("click", () => hub.render(false));
  root.querySelector("[data-hkhub-cyber]")?.addEventListener("click", async () => {
    const actor = resolveOperatorActor(hub._explicitActor);
    if (!actor) return;
    const mod = await import("../cyber-hack-console.mjs");
    mod.openCyberHackConsole(actor);
  });

  // ── Входящие запросы игроков ──
  root.querySelectorAll("[data-hkreq-quick]").forEach(btn => {
    btn.addEventListener("click", async () => {
      const req = listHackRequests().find(r => r.requestId === btn.dataset.hkreqQuick);
      if (!req) return;
      const r = await sendHackChallengeToPlayer(req.userId, {
        targetTitle: req.targetTitle,
        actorId: req.actorId,
        gameKey: req.gameKey,
        level: req.level,
        infoWard: req.infoWard,
        linkedDoor: req.linkedDoor,
        linkedCogitator: req.linkedCogitator,
        allowDiceFallback: false,
        allowSwitch: false
      });
      if (r.ok) {
        dismissHackRequest(req.requestId);
        ui.notifications?.info(`Мини-игра «${req.targetTitle}» выдана игроку ${req.userName}.`);
        hub._tab = "live";
        hub.render(false);
      }
    });
  });

  root.querySelectorAll("[data-hkreq-load]").forEach(btn => {
    btn.addEventListener("click", () => {
      const req = listHackRequests().find(r => r.requestId === btn.dataset.hkreqLoad);
      if (!req) return;
      hub.applyPrefill({
        targetUserId: req.userId,
        actorId: req.actorId,
        targetTitle: req.targetTitle,
        gameKey: req.gameKey,
        level: req.level,
        infoWard: req.infoWard,
        linkedDoor: req.linkedDoor,
        linkedCogitator: req.linkedCogitator
      });
      dismissHackRequest(req.requestId);
      hub._tab = "designer";
      hub.render(false);
    });
  });

  root.querySelectorAll("[data-hkreq-dismiss]").forEach(btn => {
    btn.addEventListener("click", () => {
      dismissHackRequest(btn.dataset.hkreqDismiss);
      hub.render(false);
    });
  });

  // ── Персональные карточки игроков ──
  root.querySelectorAll("[data-hkhub-focus-user]").forEach(card => {
    card.addEventListener("click", (ev) => {
      if (ev.target.closest("select, button")) return;
      hub._focusedUserId = card.dataset.hkhubFocusUser;
      hub.render(false);
    });
  });

  root.querySelectorAll("[data-hkhub-user-actor]").forEach(sel => {
    sel.addEventListener("change", () => {
      hub._userActorMap.set(sel.dataset.hkhubUserActor, String(sel.value || ""));
    });
  });

  root.querySelectorAll("[data-hkhub-push-one]").forEach(btn => {
    btn.addEventListener("click", async (ev) => {
      ev.stopPropagation();
      const uid = btn.dataset.hkhubPushOne;
      const u = game.users?.get?.(uid);
      const res = await sendHackChallengeToPlayer(uid, hub._buildNodePayload(uid));
      if (res.ok) {
        ui.notifications?.info(`Мини-игра «${hub._gm.targetTitle}» выдана лично игроку ${u?.name || ""}!`);
        hub.render(false);
      }
    });
  });

  // ── Основные поля узла ──
  root.querySelector("[data-hkhub-unlink]")?.addEventListener("click", () => {
    hub._gm.linkedDoor = null;
    hub._gm.linkedCogitator = null;
    hub._gm.linkedLabel = "";
    hub.render(false);
  });
  root.querySelector("[data-hkhub-gm-title]")?.addEventListener("input", (ev) => { hub._gm.targetTitle = String(ev.currentTarget.value || ""); });
  root.querySelector("[data-hkhub-gm-tmode]")?.addEventListener("change", (ev) => {
    hub._gm.timerMode = String(ev.currentTarget.value || "per_stage");
    hub.render(false);
  });
  root.querySelector("[data-hkhub-gm-sharedsec]")?.addEventListener("input", (ev) => {
    hub._gm.sharedTimeSec = Math.max(0, Math.min(900, Math.trunc(Number(ev.currentTarget.value) || 0)));
  });
  root.querySelector("[data-hkhub-gm-skillw]")?.addEventListener("change", (ev) => { hub._gm.skillWeight = String(ev.currentTarget.value || "normal"); });
  root.querySelector("[data-hkhub-gm-vis]")?.addEventListener("change", (ev) => { hub._gm.chatVisibility = String(ev.currentTarget.value || "public"); });
  root.querySelector("[data-hkhub-gm-ward]")?.addEventListener("input", (ev) => { hub._gm.infoWard = Math.max(0, Math.min(6, Math.trunc(Number(ev.currentTarget.value) || 0))); });
  root.querySelector("[data-hkhub-gm-mod]")?.addEventListener("input", (ev) => { hub._gm.extraMod = Math.max(-40, Math.min(40, Math.trunc(Number(ev.currentTarget.value) || 0))); });
  root.querySelector("[data-hkhub-gm-note]")?.addEventListener("input", (ev) => { hub._gm.gmNote = String(ev.currentTarget.value || ""); });
  root.querySelector("[data-hkhub-gm-dice]")?.addEventListener("change", (ev) => { hub._gm.allowDiceFallback = Boolean(ev.currentTarget.checked); });
  root.querySelector("[data-hkhub-gm-switch]")?.addEventListener("change", (ev) => { hub._gm.allowSwitch = Boolean(ev.currentTarget.checked); });

  // ── Цепочка этапов (1–5) ──
  root.querySelectorAll("[data-hkst-sel]").forEach(btn => {
    btn.addEventListener("click", () => {
      hub._activeStageIdx = Number(btn.dataset.hkstSel) || 0;
      hub.render(false);
    });
  });

  root.querySelector("[data-hkst-add]")?.addEventListener("click", () => {
    if (hub._gm.stages.length >= 5) return;
    const prev = hub._activeStage();
    hub._gm.stages.push(makeStage("auto", prev.level));
    hub._activeStageIdx = hub._gm.stages.length - 1;
    hub.render(false);
  });

  root.querySelector("[data-hkst-del]")?.addEventListener("click", () => {
    if (hub._gm.stages.length <= 1) return;
    hub._gm.stages.splice(hub._activeStageIdx, 1);
    hub._activeStageIdx = Math.max(0, hub._activeStageIdx - 1);
    hub.render(false);
  });

  const st = hub._activeStage();
  root.querySelector("[data-hkst-game]")?.addEventListener("change", (ev) => {
    st.gameKey = String(ev.currentTarget.value || "auto");
    hub.render(false);
  });
  root.querySelector("[data-hkst-label]")?.addEventListener("input", (ev) => {
    st.label = String(ev.currentTarget.value || "");
  });
  root.querySelector("[data-hkst-level]")?.addEventListener("input", (ev) => {
    st.level = Math.max(1, Math.min(10, Math.trunc(Number(ev.currentTarget.value) || 5)));
    const tMeta = HACK_DIFFICULTY_TIERS[hackLevelToTier(st.level) - 1] || HACK_DIFFICULTY_TIERS[2];
    const lbl = root.querySelector("[data-hkst-lvl-lbl]");
    if (lbl) { lbl.textContent = `${tMeta.label} · Ур. ${st.level}/10`; lbl.style.color = tMeta.color; }
    const dsc = root.querySelector("[data-hkst-lvl-desc]");
    if (dsc) dsc.textContent = tMeta.desc;
    const activePillEm = root.querySelector(".hk-stage-pill.is-active em");
    if (activePillEm) activePillEm.textContent = `Ур.${st.level}`;
  });

  // ── Тонкая настройка этапа и кастомный контент ──
  const tuneBox = root.querySelector(".hk-tune-box");
  tuneBox?.addEventListener("toggle", () => { hub._tuneOpen = Boolean(tuneBox.open); });
  root.querySelectorAll("[data-tune]").forEach(inp => {
    const key = inp.dataset.tune;
    const sync = () => {
      if (inp.type === "number") {
        st.custom[key] = inp.value === "" ? "" : (Number.isFinite(Number(inp.value)) ? Number(inp.value) : 0);
      } else {
        st.custom[key] = String(inp.value ?? "");
      }
    };
    inp.addEventListener("input", sync);
    inp.addEventListener("change", sync);
  });
  root.querySelectorAll("[data-tune-cb]").forEach(cb => {
    cb.addEventListener("change", () => {
      st.custom[cb.dataset.tuneCb] = Boolean(cb.checked);
    });
  });
  root.querySelector("[data-hkhub-tune-reset]")?.addEventListener("click", () => {
    st.custom = defaultStageCustom();
    hub.render(false);
  });

  // ── Последствия ──
  const consBox = root.querySelector(".hk-cons-box");
  consBox?.addEventListener("toggle", () => { hub._consOpen = Boolean(consBox.open); });
  root.querySelector("[data-hkhub-win-clue]")?.addEventListener("input", (ev) => { hub._gm.winClue = String(ev.currentTarget.value || ""); });
  root.querySelector("[data-hkhub-fail-alert]")?.addEventListener("input", (ev) => { hub._gm.failAlert = String(ev.currentTarget.value || ""); });
  root.querySelector("[data-hkhub-win-journal]")?.addEventListener("change", (ev) => { hub._gm.consequences.winJournalId = String(ev.currentTarget.value || ""); });
  root.querySelector("[data-hkhub-win-macro]")?.addEventListener("change", (ev) => { hub._gm.consequences.winMacroId = String(ev.currentTarget.value || ""); });
  root.querySelector("[data-hkhub-fail-macro]")?.addEventListener("change", (ev) => { hub._gm.consequences.failMacroId = String(ev.currentTarget.value || ""); });
  root.querySelector("[data-hkhub-fail-fatigue]")?.addEventListener("change", (ev) => { hub._gm.consequences.failFatigue = Boolean(ev.currentTarget.checked); });

  // ── Нижняя панель действий конструктора ──
  root.querySelector("[data-hkhub-gm-test]")?.addEventListener("click", () => {
    const p = hub._buildNodePayload(hub._focusedUserId);
    const testActor = p.actorId ? game.actors?.get?.(p.actorId) : resolveOperatorActor(hub._explicitActor);
    openHackMinigame({
      ...p,
      actor: testActor,
      practice: true,
      allowSwitch: true,
      context: p.gameKey === "lockpick" ? "door_mech" : "cogitator"
    });
  });

  root.querySelector("[data-hkhub-preset-save]")?.addEventListener("click", async () => {
    const p = hub._buildNodePayload();
    const name = p.targetTitle.slice(0, 48);
    const list = readCustomPresets();
    const gMeta = HACK_GAME_MAP[p.stages[0]?.gameKey];
    list.push({
      id: `usr_${Date.now()}`,
      name,
      targetTitle: p.targetTitle,
      icon: gMeta?.icon || "fa-star",
      gameKey: p.gameKey,
      level: p.level,
      stages: p.stages,
      infoWard: p.infoWard,
      extraMod: p.extraMod,
      timerMode: p.timerMode,
      sharedTimeSec: p.sharedTimeSec,
      skillWeight: p.skillWeight,
      gmNote: p.gmNote,
      winClue: p.winClue,
      failAlert: p.failAlert,
      chatVisibility: p.chatVisibility,
      allowDiceFallback: p.allowDiceFallback,
      allowSwitch: p.allowSwitch,
      consequences: p.consequences
    });
    await game.settings.set(NS, "hackPresets", list.slice(-24));
    ui.notifications?.info(`Узел «${name}» сохранён в библиотеку мира.`);
    hub.render(false);
  });

  root.querySelector("[data-hkhub-gm-send]")?.addEventListener("click", async () => {
    const uid = hub._focusedUserId;
    const u = uid ? game.users?.get?.(uid) : null;
    if (!u || u.isGM) {
      ui.notifications?.warn("Выберите игрока в списке выше.");
      return;
    }
    const res = await sendHackChallengeToPlayer(uid, hub._buildNodePayload(uid));
    if (res.ok) {
      ui.notifications?.info(`Узел «${hub._gm.targetTitle}» выдан лично игроку ${u.name}!`);
      hub._tab = "live";
      hub.render(false);
    }
  });

  // ── Вкладка 2: Библиотека, двери, когитаторы, каталог механик ──
  const findPreset = (id) => [...HACK_BUILTIN_PRESETS, ...readCustomPresets()].find(x => x.id === id);

  root.querySelectorAll("[data-hkhub-preset-apply]").forEach(btn => {
    btn.addEventListener("click", () => {
      const p = findPreset(btn.dataset.hkhubPresetApply);
      if (!p) return;
      hub.applyPrefill({ ...p, targetTitle: p.targetTitle || p.name });
      hub._tab = "designer";
      hub.render(false);
    });
  });

  root.querySelectorAll("[data-hkhub-preset-test]").forEach(btn => {
    btn.addEventListener("click", () => {
      const p = findPreset(btn.dataset.hkhubPresetTest);
      if (!p) return;
      openHackMinigame({
        actor: resolveOperatorActor(hub._explicitActor),
        targetTitle: p.targetTitle || p.name,
        stages: p.stages,
        gameKey: p.gameKey || "auto",
        level: p.level ?? 5,
        infoWard: p.infoWard ?? 0,
        extraMod: p.extraMod ?? 0,
        timerMode: p.timerMode || "per_stage",
        sharedTimeSec: p.sharedTimeSec ?? 0,
        skillWeight: p.skillWeight || "normal",
        custom: p.custom || null,
        practice: true,
        allowSwitch: true
      });
    });
  });

  root.querySelectorAll("[data-hkhub-preset-del]").forEach(btn => {
    btn.addEventListener("click", async (ev) => {
      ev.stopPropagation();
      const id = btn.dataset.hkhubPresetDel;
      await game.settings.set(NS, "hackPresets", readCustomPresets().filter(p => p.id !== id));
      hub.render(false);
    });
  });

  root.querySelectorAll("[data-hkhub-door-self]").forEach(cb => {
    cb.addEventListener("change", async () => {
      const wall = canvas?.scene?.walls?.get?.(cb.dataset.hkhubDoorSelf);
      if (wall) await wall.setFlag(NS, "hackPlayerSelf", Boolean(cb.checked));
    });
  });

  root.querySelectorAll("[data-hkhub-door-pan]").forEach(btn => {
    btn.addEventListener("click", () => {
      const wall = canvas?.scene?.walls?.get?.(btn.dataset.hkhubDoorPan);
      if (!wall?.c || !canvas?.animatePan) return;
      const [x1, y1, x2, y2] = wall.c;
      canvas.animatePan({ x: (x1 + x2) / 2, y: (y1 + y2) / 2, duration: 350 });
    });
  });

  root.querySelectorAll("[data-hkhub-door-send]").forEach(btn => {
    btn.addEventListener("click", () => {
      const d = listLockedDoorsOnScene(canvas?.scene).find(x => x.id === btn.dataset.hkhubDoorSend);
      if (!d || !canvas?.scene) return;
      hub.applyPrefill({
        targetTitle: d.name,
        gameKey: d.gameKey,
        level: d.level,
        infoWard: d.infoWard,
        linkedDoor: { sceneId: canvas.scene.id, wallId: d.id, label: `Дверь «${d.name}»` }
      });
      hub._tab = "designer";
      hub.render(false);
    });
  });

  root.querySelectorAll("[data-hkhub-cog-self]").forEach(cb => {
    cb.addEventListener("change", async () => {
      const j = game.journal?.get?.(cb.dataset.hkhubCogSelf);
      if (j) await j.update({ [`flags.${NS}.cogitator.allowPlayerSelfHack`]: Boolean(cb.checked) });
    });
  });

  root.querySelectorAll("[data-hkhub-cog-open]").forEach(btn => {
    btn.addEventListener("click", async () => {
      const mod = await import("../cogitator.mjs");
      mod.openCogitator(btn.dataset.hkhubCogOpen);
    });
  });

  root.querySelectorAll("[data-hkhub-cog-send]").forEach(btn => {
    btn.addEventListener("click", () => {
      const c = listAccessibleCogitators().find(x => x.id === btn.dataset.hkhubCogSend);
      if (!c) return;
      hub.applyPrefill({
        targetTitle: c.title,
        security: c.security,
        infoWard: c.infoWard,
        gameKey: c.hackGame !== "dice" ? c.hackGame : "auto",
        linkedCogitator: { journalId: c.id, pageId: c.startPage, label: `Когитатор «${c.title}»` }
      });
      hub._tab = "designer";
      hub.render(false);
    });
  });

  root.querySelectorAll("[data-hkhub-launch-game]").forEach(btn => {
    btn.addEventListener("click", () => {
      const key = btn.dataset.hkhubLaunchGame;
      const gMeta = HACK_GAME_MAP[key];
      openHackMinigame({
        actor: resolveOperatorActor(hub._explicitActor),
        targetTitle: gMeta ? gMeta.label : "Взлом",
        gameKey: key,
        level: 5,
        practice: true,
        allowSwitch: true,
        context: key === "lockpick" ? "door_mech" : "cogitator"
      });
    });
  });

  root.querySelectorAll("[data-hkhub-cat-send]").forEach(btn => {
    btn.addEventListener("click", () => {
      const key = btn.dataset.hkhubCatSend;
      const gMeta = HACK_GAME_MAP[key];
      hub.applyPrefill({ targetTitle: gMeta ? gMeta.label : "Защищённый узел", gameKey: key });
      hub._tab = "designer";
      hub.render(false);
    });
  });

  // ── Вкладка 3: Живой пульт ГМа ──
  root.querySelectorAll("[data-hklive-cmd]").forEach(btn => {
    btn.addEventListener("click", async () => {
      const cmd = btn.dataset.hkliveCmd;
      const id = btn.dataset.hkliveId;
      const amt = Number(btn.dataset.hkliveAmt) || 0;
      const ok = await sendLiveDirective(id, cmd, amt);
      if (ok) {
        const labels = { add_time: `+${amt} с`, add_hint: `+${amt} подск.`, force_win: "успех засчитан", recall: "вызов отозван" };
        ui.notifications?.info(`Команда игроку: ${labels[cmd] || cmd}.`);
        hub.render(false);
      }
    });
  });

  root.querySelectorAll("[data-hklive-resend]").forEach(btn => {
    btn.addEventListener("click", async () => {
      const rec = listGmChallenges().find(x => x.challengeId === btn.dataset.hkliveResend);
      if (!rec) return;
      const res = await sendHackChallengeToPlayer(rec.userId, { ...rec.payload, consequences: rec.consequences });
      if (res.ok) {
        ui.notifications?.info(`Новый сеанс «${rec.targetTitle}» выдан игроку ${rec.userName}.`);
        hub.render(false);
      }
    });
  });
}
