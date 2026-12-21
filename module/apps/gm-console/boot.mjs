// module/apps/gm-console/boot.mjs
// Лёгкая ленивая точка входа «Пульта ведущего 2.0» (0 тяжёлых статических импортов!).
// Регистрирует сокеты, настройки, хоткеи (Shift+G / Ctrl+K), диспетчер чата, broadcast-слушатели,
// кнопку Art Spotlight в TokenHUD и авто-летопись Хаба кампании.

import { SYS, setting } from "./util.mjs";
import { initGmConsoleSocket, registerLazyGMHandler, registerBroadcast } from "./sockets.mjs";
import { registerGmConsoleChatListeners, registerLazyChatAction } from "./chat-actions.mjs";
import { registerGmConsoleSettings } from "./settings.mjs";
import { ensureStyle } from "../../helpers/lazy-css.mjs";

let _booted = false;

/** Thenable-прокси для ленивого открытия окон (совместим с sync и await). */
export function lazyOpenHandle(loader, { queuedMethods = [] } = {}) {
  const state = { app: null, tail: null };
  const queuedSet = new Set(["render", "close", ...queuedMethods]);
  const ready = Promise.resolve().then(loader).then(app => {
    state.app = app ?? null;
    return app;
  });
  state.tail = ready;
  return new Proxy({}, {
    get(_target, prop) {
      if (prop === "then") return (onF, onR) => state.tail.then(onF, onR);
      if (prop === "catch") return (onR) => state.tail.catch(onR);
      if (prop === "finally") return (onF) => state.tail.finally(onF);
      if (state.app) {
        const v = state.app[prop];
        return typeof v === "function" ? v.bind(state.app) : v;
      }
      if (prop === "rendered") return false;
      if (queuedSet.has(prop)) {
        return (...args) => {
          const next = state.tail.then(app => app?.[prop]?.(...args));
          state.tail = next.then(() => state.app, () => state.app);
          return next;
        };
      }
      return undefined;
    },
    set(_target, prop, value) {
      if (state.app) { state.app[prop] = value; return true; }
      state.tail = state.tail.then(app => { if (app) app[prop] = value; return app; });
      return true;
    }
  });
}

let _gmScreenP = null;
const loadGmScreen = () => {
  if (!_gmScreenP) {
    _gmScreenP = Promise.all([ensureStyle("gm-console"), import("./gm-screen.mjs")])
      .then(([, m]) => m)
      .catch(err => {
        _gmScreenP = null;
        console.error("warhammer-dbc | failed to load gm-screen.mjs:", err);
        globalThis.ui?.notifications?.error?.(`Ошибка загрузки Пульта ГМа: ${err?.message || err}`);
        throw err;
      });
  }
  return _gmScreenP;
};
const loadQuick = () => Promise.all([ensureStyle("gm-console"), import("./quick-actions.mjs")]).then(([, m]) => m);
const loadHub = () => Promise.all([ensureStyle("gm-console"), import("./campaign-hub.mjs")]).then(([, m]) => m);
const loadClocks = () => Promise.all([ensureStyle("gm-console"), import("./clocks-timers.mjs")]).then(([, m]) => m);
const loadSound = () => Promise.all([ensureStyle("gm-console"), import("./soundboard.mjs")]).then(([, m]) => m);
const loadHandouts = () => Promise.all([ensureStyle("gm-console"), import("./handouts-spotlight.mjs")]).then(([, m]) => m);
const loadPalette = () => Promise.all([ensureStyle("gm-console"), import("./command-palette.mjs")]).then(([, m]) => m);

export function openGmScreenLazy() {
  if (!globalThis.game?.user?.isGM) return null;
  return lazyOpenHandle(() => loadGmScreen().then(m => m.GmScreen.open()).catch(err => {
    console.error("warhammer-dbc | openGmScreen error:", err);
    globalThis.ui?.notifications?.error?.(`Не удалось открыть Пульт Ведущего: ${err?.message || err}`);
    return null;
  }));
}

export function toggleGmScreenLazy() {
  if (!globalThis.game?.user?.isGM) return null;
  const existing = globalThis.foundry?.applications?.instances?.get?.("wh-gmc-screen");
  if (existing?.rendered) return existing.close();
  return openGmScreenLazy();
}

export const openCommandPaletteLazy = (...a) => loadPalette().then(m => m.toggleCommandPalette(...a));
export const openCampaignHubLazy = (...a) => loadHub().then(m => m.openCampaignHub(...a));
export const openClocksTimersLazy = (...a) => loadClocks().then(m => m.openClocksTimers(...a));
export const openSoundboardLazy = (...a) => loadSound().then(m => m.openSoundboard(...a));
export const openHandoutsLazy = (...a) => loadHandouts().then(m => m.openHandoutsApp(...a));
export const openImprovNpcLazy = (...a) => loadQuick().then(m => m.openImprovNpcDialog(...a));
export const openCheckPromptLazy = (...a) => loadQuick().then(m => m.openCheckPromptDialog(...a));
export const openTableLootLazy = (...a) => loadQuick().then(m => m.openTableLootDialog(...a));
export const openChaseStealthLazy = (...a) => Promise.all([ensureStyle("gm-console"), import("./chase-stealth-40k.mjs")]).then(([, m]) => m.openChaseStealth(...a));
export const openEncounterDirectorLazy = (...a) => Promise.all([ensureStyle("gm-console"), import("./encounter-director.mjs")]).then(([, m]) => m.openEncounterDirector(...a));
export const openEncounterBuilderLazy = (...a) => Promise.all([ensureStyle("gm-console"), import("./encounter-builder.mjs")]).then(([, m]) => m.openEncounterBuilder(...a));
export const triggerEncounterWaveLazy = (...a) => Promise.all([ensureStyle("gm-console"), import("./encounter-director.mjs")]).then(([, m]) => m.triggerEncounterWave(...a));
export const openGmGeneratorsLazy = (...a) => Promise.all([ensureStyle("gm-console"), import("./gm-generators-40k.mjs")]).then(([, m]) => m.openGmGenerators(...a));
export const openDowntime40kLazy = (...a) => Promise.all([ensureStyle("gm-console"), import("./downtime-40k.mjs")]).then(([, m]) => m.openDowntime40k(...a));
export const openSessionRecapLazy = (...a) => import("../session-recap.mjs").then(m => m.openSessionRecapDialog(...a));
export const openWorldSetupWizardLazy = (...a) => import("../world-setup-wizard.mjs").then(m => m.openWorldSetupWizard(...a));

const LAUNCHER_ID = "wh-gmc-launcher";
const LAUNCHER_POS_KEY = "wh-gmc-launcher-pos";

function clampLauncherPos(left, top, el) {
  const w = el?.offsetWidth || 148;
  const h = el?.offsetHeight || 36;
  const maxX = Math.max(8, (globalThis.window?.innerWidth || 1280) - w - 8);
  const maxY = Math.max(8, (globalThis.window?.innerHeight || 720) - h - 8);
  return {
    left: Math.round(Math.min(maxX, Math.max(8, Number(left) || 8))),
    top: Math.round(Math.min(maxY, Math.max(8, Number(top) || 8)))
  };
}

/** Смонтировать отдельную кованую кнопку «Пульт ГМ» прямо на канвас (строго только ГМ). */
export function mountGmConsoleLauncher() {
  if (!globalThis.game?.user?.isGM) return null;
  const doc = globalThis.document;
  if (!doc?.body) return null;
  const existing = doc.getElementById(LAUNCHER_ID);
  if (existing) return existing;

  const btn = doc.createElement("button");
  btn.id = LAUNCHER_ID;
  btn.type = "button";
  btn.className = "wh-gmc-launcher";
  btn.setAttribute("aria-label", "Пульт Ведущего (Shift+G)");
  btn.dataset.tooltip = "Пульт Ведущего (Shift+G) · ЛКМ: Пульт ГМа · ПКМ: Палитра (Ctrl+K) · Перетащить: сдвинуть · Shift+ПКМ: вернуть на место";
  btn.innerHTML = `<span class="gmc-lch-sigil" aria-hidden="true"><i class="fa-solid fa-crown"></i></span>`
    + `<span class="gmc-lch-tx"><b>ПУЛЬТ ГМ</b></span>`
    + `<kbd class="gmc-lch-kbd" aria-hidden="true">⇧G</kbd>`;

  const applySavedPos = () => {
    try {
      const raw = globalThis.localStorage?.getItem?.(LAUNCHER_POS_KEY);
      if (!raw) return;
      const pos = JSON.parse(raw);
      if (Number.isFinite(pos?.left) && Number.isFinite(pos?.top)) {
        const clamped = clampLauncherPos(pos.left, pos.top, btn);
        btn.classList.add("is-dragged");
        btn.style.left = `${clamped.left}px`;
        btn.style.top = `${clamped.top}px`;
        btn.style.right = "auto";
      }
    } catch { /* ignore */ }
  };

  const resetPos = () => {
    btn.classList.remove("is-dragged");
    btn.style.left = "";
    btn.style.top = "";
    btn.style.right = "";
    try { globalThis.localStorage?.removeItem?.(LAUNCHER_POS_KEY); } catch { /* ignore */ }
  };

  let drag = null;
  let suppressClick = false;

  btn.addEventListener("pointerdown", (ev) => {
    if (ev.button !== 0) return;
    const rect = btn.getBoundingClientRect();
    drag = {
      pointerId: ev.pointerId,
      startX: ev.clientX,
      startY: ev.clientY,
      origLeft: rect.left,
      origTop: rect.top,
      moved: false
    };
    btn.setPointerCapture?.(ev.pointerId);
  });

  btn.addEventListener("pointermove", (ev) => {
    if (!drag || ev.pointerId !== drag.pointerId) return;
    const dx = ev.clientX - drag.startX;
    const dy = ev.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) < 6) return;
    drag.moved = true;
    const clamped = clampLauncherPos(drag.origLeft + dx, drag.origTop + dy, btn);
    btn.classList.add("is-dragged", "is-dragging");
    btn.style.left = `${clamped.left}px`;
    btn.style.top = `${clamped.top}px`;
    btn.style.right = "auto";
  });

  const endDrag = (ev) => {
    if (!drag || (ev && ev.pointerId !== drag.pointerId)) return;
    const wasMoved = drag.moved;
    btn.releasePointerCapture?.(drag.pointerId);
    drag = null;
    btn.classList.remove("is-dragging");
    if (wasMoved) {
      suppressClick = true;
      setTimeout(() => { suppressClick = false; }, 120);
      const rect = btn.getBoundingClientRect();
      try {
        globalThis.localStorage?.setItem?.(LAUNCHER_POS_KEY, JSON.stringify({ left: Math.round(rect.left), top: Math.round(rect.top) }));
      } catch { /* ignore */ }
    }
  };
  btn.addEventListener("pointerup", endDrag);
  btn.addEventListener("pointercancel", endDrag);

  btn.addEventListener("click", (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    if (suppressClick) return;
    toggleGmScreenLazy();
  });

  btn.addEventListener("contextmenu", (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    if (ev.shiftKey) {
      resetPos();
      globalThis.ui?.notifications?.info?.("Позиция кнопки «Пульт ГМ» сброшена.");
      return;
    }
    openCommandPaletteLazy();
  });

  doc.body.appendChild(btn);
  applySavedPos();
  if (globalThis.foundry?.applications?.instances?.get?.("wh-gmc-screen")?.rendered) {
    btn.classList.add("is-open");
  }

  if (mountGmConsoleLauncher._resizeHandler) {
    globalThis.window?.removeEventListener?.("resize", mountGmConsoleLauncher._resizeHandler);
  }
  mountGmConsoleLauncher._resizeHandler = () => {
    if (!btn.isConnected || !btn.classList.contains("is-dragged")) return;
    const rect = btn.getBoundingClientRect();
    const clamped = clampLauncherPos(rect.left, rect.top, btn);
    btn.style.left = `${clamped.left}px`;
    btn.style.top = `${clamped.top}px`;
  };
  globalThis.window?.addEventListener?.("resize", mountGmConsoleLauncher._resizeHandler);

  return btn;
}

export function initGmConsoleBoot() {
  if (_booted) return;
  _booted = true;

  const HooksRef = globalThis.Hooks;
  if (!HooksRef?.once || !HooksRef?.on) return;

  HooksRef.once("init", () => {
    registerGmConsoleSettings();
    registerGmConsoleChatListeners();

    // Регистрация хоткеев Shift+G (Ширма ГМа) и Ctrl+K (Палитра ГМа/Игрока)
    if (globalThis.game?.keybindings?.register) {
      globalThis.game.keybindings.register(SYS, "gmcScreen", {
        name: "Пульт ведущего (Ширма ГМа)",
        hint: "Открыть или закрыть Пульт ведущего: отряд, 5 режимов стола, справочник и таблицы 40k.",
        editable: [{ key: "KeyG", modifiers: ["Shift"] }],
        restricted: true,
        onDown: () => { toggleGmScreenLazy(); return true; }
      });
      globalThis.game.keybindings.register(SYS, "gmcPalette", {
        name: "Командная палитра (Ctrl+K)",
        hint: "Быстрый поиск и запуск: ГМу — окна, сцены, актёры и /команды; игроку — оружие, силы, навыки и безопасные окна.",
        editable: [{ key: "KeyK", modifiers: ["Control"] }],
        restricted: false,
        onDown: () => { openCommandPaletteLazy(); return true; }
      });
    }

    // Ленивые кнопки чата
    for (const act of ["gmRevealTable", "gmCopyToNotes", "gmPromptCheck"]) {
      registerLazyChatAction(act, loadGmScreen);
    }
    for (const act of [
      "quickNpcSpawn", "quickNpcReroll",
      "claimTableLootItem", "distributeAllTableLoot",
      "rollPromptCheck", "closeCheckPrompt"
    ]) {
      registerLazyChatAction(act, loadQuick);
    }

    // Ленивые GM-сокет обработчики
    registerLazyGMHandler("tableLootClaim", loadQuick);
    registerLazyGMHandler("recordPromptCheck", loadQuick);
    registerLazyGMHandler("decodeHandoutSecret", loadHandouts);

    // 5 Broadcast-каналов (СТРОГАЯ проверка senderId.isGM!)
    registerBroadcast("gmSound", (data, senderId) => {
      if (!globalThis.game?.users?.get?.(senderId)?.isGM) return;
      if (data?.key || data?.src) loadSound().then(m => m.playLocalSfx?.(data)).catch(() => {});
    });

    registerBroadcast("combatNextUp", (data, senderId) => {
      if (!globalThis.game?.users?.get?.(senderId)?.isGM) return;
      if (!data?.userIds?.includes?.(globalThis.game?.user?.id)) return;
      if (!setting("gmcCombatNextUpAlert", true)) return;
      const who = data.name ? ` (${data.name})` : "";
      globalThis.ui?.notifications?.info?.(data.nudge
        ? `Ведущий напоминает: сейчас ваш ход${who}!`
        : `Приготовьтесь: ваш ход следующий${who}!`);
    });

    registerBroadcast("gmTimer", (data, senderId) => {
      if (!globalThis.game?.users?.get?.(senderId)?.isGM) return;
      loadClocks().then(m => m.handleTimerBroadcast?.(data, senderId)).catch(() => {});
    });

    registerBroadcast("artSpotlight", (data, senderId) => {
      if (!globalThis.game?.users?.get?.(senderId)?.isGM) return;
      loadHandouts().then(m => m.renderArtSpotlightOverlay?.(data)).catch(() => {});
    });

    registerBroadcast("whHandout", (data, senderId) => {
      if (!globalThis.game?.users?.get?.(senderId)?.isGM) return;
      loadHandouts().then(m => m.renderHandoutOverlay?.(data)).catch(() => {});
    });

    // Регистрация 11 inline-enrichers (Этап 8 подгрузит enrichers.mjs на init)
    import("./enrichers.mjs").then(m => m.registerGmConsoleEnrichers?.()).catch(() => {});
  });

  // Ленивое подключение расширений Трекера боя 40k (без статических импортов combat -> apps)
  let _combatModLoaded = false;
  const ensureCombatMod = () => {
    if (_combatModLoaded) return;
    _combatModLoaded = true;
    Promise.all([ensureStyle("gm-console"), import("./combat-enhancements.mjs")]).then(([, m]) => {
      m.registerCombatEnhancements?.();
      if (globalThis.ui?.combat?.rendered) globalThis.ui.combat.render();
    }).catch(() => { _combatModLoaded = false; });
  };
  HooksRef.on("renderCombatTracker", ensureCombatMod);
  HooksRef.on("combatStart", ensureCombatMod);

  HooksRef.once("ready", () => {
    initGmConsoleSocket();

    // Экспорт в game.warhammerDBC для макросов и модулей
    globalThis.game.warhammerDBC = globalThis.foundry.utils.mergeObject(globalThis.game.warhammerDBC || {}, {
      openGmScreen: openGmScreenLazy,
      toggleGmScreen: toggleGmScreenLazy,
      openCommandPalette: openCommandPaletteLazy,
      openCampaignHub: openCampaignHubLazy,
      openClocksTimers: openClocksTimersLazy,
      openSoundboard: openSoundboardLazy,
      openHandouts: openHandoutsLazy,
      openImprovNpc: openImprovNpcLazy,
      openCheckPrompt: openCheckPromptLazy,
      openTableLoot: openTableLootLazy,
      openChaseStealth: openChaseStealthLazy,
      openEncounterDirector: openEncounterDirectorLazy,
      openEncounterBuilder: openEncounterBuilderLazy,
      triggerEncounterWave: triggerEncounterWaveLazy,
      openGmGenerators: openGmGeneratorsLazy,
      openDowntime40k: openDowntime40kLazy,
      openSessionRecap: openSessionRecapLazy,
      openWorldSetupWizard: openWorldSetupWizardLazy
    });

    // Убираем плавающую кнопку с канваса — Пульт Ведущего открывается из «Ауспекса мира» и по Shift+G
    try { globalThis.document?.getElementById?.(LAUNCHER_ID)?.remove(); } catch { /* ignore */ }

    // Подтянуть закреплённые Часы прогресса HUD при входе в мир
    try {
      const store = setting("gmcProgressClocks", null);
      if (store?.clocks?.some(c => c.pinned && (globalThis.game.user.isGM || c.visibleToPlayers))) {
        loadClocks().then(m => m.renderClocksHud?.()).catch(() => {});
      }
      const ap = setting("gmcCombatAutoPlaylist", null);
      if (globalThis.game.user.isGM && ap?.enabled) {
        loadSound().then(m => m.registerCombatAudioHooks?.()).catch(() => {});
      }
    } catch { /* ignore */ }
  });

  // Авто-музыка боя при старте боя (ленивый перехват)
  HooksRef.on("combatStart", () => {
    if (!globalThis.game?.users?.activeGM?.isSelf) return;
    try {
      if (setting("gmcCombatAutoPlaylist", null)?.enabled) {
        loadSound().then(m => {
          const newly = m.registerCombatAudioHooks?.();
          if (newly) {
            const cfg = m.readAutoPlaylistConfig?.();
            if (cfg?.combatPlaylistId) m.playMoodPlaylist?.(cfg.combatPlaylistId);
          }
        }).catch(() => {});
      }
    } catch { /* ignore */ }
  });

  // Дебаунс-обновление только секции `party` в открытой Ширме ГМа (не сбрасывает ввод в других колонках!)
  let partyQueued = false;
  const refreshParty = () => {
    const app = globalThis.foundry?.applications?.instances?.get?.("wh-gmc-screen");
    if (!app?.rendered || partyQueued) return;
    partyQueued = true;
    const raf = globalThis.requestAnimationFrame || ((fn) => setTimeout(fn, 16));
    raf(() => {
      partyQueued = false;
      if (app?.rendered) app.render({ parts: ["party"] });
    });
  };
  const isTrackedPartyDoc = (actor) => {
    if (!actor) return false;
    if (actor.type === "ship") return true;
    if (actor.type !== "character") return false;
    try {
      const ov = globalThis.game?.settings?.get?.(SYS, "gmcPartyOverride");
      const exc = Array.isArray(ov?.exclude) ? ov.exclude : (Array.isArray(ov?.excludeIds) ? ov.excludeIds : []);
      if (exc.includes(actor.id)) return false;
      const inc = Array.isArray(ov?.include) ? ov.include : (Array.isArray(ov?.includeIds) ? ov.includeIds : []);
      if (inc.includes(actor.id)) return true;
      if (ov?.showAllPc) return !actor.system?.minorNpc;
    } catch { /* ignore */ }
    return Boolean(actor.hasPlayerOwner);
  };
  for (const h of ["updateActor", "createActor", "deleteActor"]) {
    HooksRef.on(h, (doc) => { if (isTrackedPartyDoc(doc)) refreshParty(); });
  }
  let headQueued = false;
  const refreshHead = () => {
    const app = globalThis.foundry?.applications?.instances?.get?.("wh-gmc-screen");
    if (!app?.rendered || headQueued) return;
    headQueued = true;
    const raf = globalThis.requestAnimationFrame || ((fn) => setTimeout(fn, 16));
    raf(() => {
      headQueued = false;
      if (app?.rendered) app.render({ parts: ["head"] });
    });
  };
  HooksRef.on("pauseGame", refreshHead);
  for (const h of [
    "warhammerDbc.sceneNexusRefresh",
    "warhammerDbc.weatherPenaltiesChanged",
    "warhammerDbc.weatherShelterChanged",
    "createRegion",
    "deleteRegion",
    "createRegionBehavior",
    "updateRegionBehavior",
    "deleteRegionBehavior"
  ]) {
    HooksRef.on(h, refreshHead);
  }
  for (const h of ["createItem", "deleteItem", "createActiveEffect", "updateActiveEffect", "deleteActiveEffect"]) {
    HooksRef.on(h, (doc) => { if (isTrackedPartyDoc(doc?.parent)) refreshParty(); });
  }

  // Кнопка «Показать портрет игрокам» (Art Spotlight) прямо в TokenHUD (только ГМ)
  HooksRef.on("renderTokenHUD", (hud, html) => {
    if (!globalThis.game?.user?.isGM) return;
    const root = html instanceof globalThis.HTMLElement ? html : html?.[0];
    const col = root?.querySelector(".col.right");
    if (!col || col.querySelector(".gmc-spotlight-hud")) return;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "control-icon gmc-spotlight-hud";
    btn.dataset.tooltip = "Прожектор арта — показать портрет игрокам";
    btn.innerHTML = '<i class="fa-solid fa-image"></i>';
    btn.addEventListener("click", ev => {
      ev.preventDefault();
      ev.stopPropagation();
      const tok = hud?.object;
      const actor = tok?.actor;
      if (!actor) return;
      const alias = String(actor.getFlag?.(SYS, "hiddenName") || "").trim();
      loadHandouts().then(m => m.showArtSpotlight?.({
        img: actor.img || tok.document?.texture?.src,
        title: alias || tok.name,
        subtitle: "",
        actorUuid: actor.uuid
      }));
    });
    col.append(btn);
  });

  // Авто-летопись сессии Хаба кампании (при включённой записи)
  HooksRef.on("deleteCombat", (combat) => {
    if (!globalThis.game?.users?.activeGM?.isSelf || !combat?.started || !(combat.round >= 1)) return;
    try {
      if (!setting("gmcCampaignHub", null)?.log?.recording) return;
      const foes = [...(combat.combatants || [])]
        .filter(c => c.actor && !c.actor.hasPlayerOwner && c.isDefeated)
        .map(c => c.name);
      const text = `Завершён бой (${combat.round} р.)${foes.length ? ` — повержены: ${foes.slice(0, 6).join(", ")}` : ""}.`;
      loadHub().then(m => m.appendSessionLog?.(text, { category: "combat", isPublic: true })).catch(() => {});
    } catch { /* ignore */ }
  });

  HooksRef.on("createChatMessage", (msg) => {
    if (!globalThis.game?.users?.activeGM?.isSelf) return;
    const rw = msg?.flags?.[SYS]?.gmcReward;
    if (!rw) return;
    try {
      if (!setting("gmcCampaignHub", null)?.log?.recording) return;
      const bits = [
        rw.xp ? `${rw.xp} XP` : "",
        rw.pf ? `${rw.pf} ФП` : "",
        rw.fate ? `${rw.fate} Судьба/Бесч.` : ""
      ].filter(Boolean);
      if (bits.length) {
        loadHub().then(m => m.appendSessionLog?.(`Награда отряду: ${bits.join(", ")}.`, { category: "reward", isPublic: true })).catch(() => {});
      }
    } catch { /* ignore */ }
  });
}
