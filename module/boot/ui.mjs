// module/boot/ui.mjs — выделено из warhammer-dbc.mjs (рефакторинг 2026-10-26)
import { openEnvironment, refreshEnvWidget, refreshEnvironment } from "../apps/environment.mjs";
import { initHUD, refreshHUD } from "../apps/hud.mjs";
import { registerActionWheel } from "../apps/action-wheel/boot.mjs";
import { initSectorDrawer, toggleSectorDrawer, openProtectorate } from "../apps/sector/boot.mjs";
import { initTokenVariants } from "../apps/token-variants.mjs";
import { initSelectSkin } from "../ui/select-skin.mjs";
import { initSmoothThumbs } from "../ui/smooth-thumbs.mjs";
import { registerCogitatorAudioSettings, initCogitatorAudio } from "../ui/cogitator-audio.mjs";
import { veilShift } from "../helpers/veil-state.mjs";
import { initVeilBoot, openTarotReader, openVeilMystic } from "../apps/veil/boot.mjs";
import { initHackingBoot, openHackHub, openHackMinigame } from "../apps/hacking/boot.mjs";
import { initGmConsoleBoot, openGmScreenLazy, openCommandPaletteLazy, openEncounterBuilderLazy } from "../apps/gm-console/boot.mjs";
import { mountSceneDock, refreshSceneDock, scheduleSceneDock, registerSceneDockSettings } from "../apps/scene-dock.mjs";
import { registerSystemSettingsUI } from "../apps/settings/boot.mjs";
import { addSceneControlTools } from "../automation/apps/hotbar-macros.mjs";
import { getSetting } from "../automation/core/utils.mjs";
import { registerGmRequestHandler, installGmRelay } from "../helpers/socket-auth.mjs";
import { ensureStyle } from "../helpers/lazy-css.mjs";
import { initSidebarRail, applySidebarRail } from "../ui/sidebar-rail.mjs";
import { initDirectoryIcons } from "../ui/directory-icons.mjs";
import { registerCraftSync, migrateLegacyCraftProjects, notifyCraftRefresh } from "../apps/craft/store.mjs";
import { registerTradeSync, notifyTradeRefresh } from "../apps/trade/store.mjs";
import { registerRelationsSync, syncKnownNpcActorSnapshotLazy as syncKnownNpcActorSnapshot } from "../apps/relations/boot.mjs";
import { initLanguagesChat, setChatLanguage, createLanguageChatMessage } from "../chat/languages-ui.mjs";

registerSystemSettingsUI();
initVeilBoot();
initHackingBoot();
initGmConsoleBoot();
initSidebarRail();
initDirectoryIcons();
initLanguagesChat();

// Тяжёлые окна и разовые миграции грузятся лениво по первому обращению —
// чтобы не тащить при старте ~1.5+ МБ библиотек бестиария, био-лаборатории, когитатора и т.п.
const openCogitatorManager = (...a) => import("../apps/cogitator.mjs").then(m => m.openCogitatorManager(...a));
let _sysOverviewMod = null;
const _loadSysOverview = () => import("../apps/systems-overview.mjs").then(m => (_sysOverviewMod = m));
const openSystemsOverview    = (...a) => _loadSysOverview().then(m => m.openSystemsOverview(...a));
const refreshSystemsOverview = () => { _sysOverviewMod?.refreshSystemsOverview?.(); };
const openCraftWorkshop = (...a) => import("../apps/craft-workshop.mjs").then(m => m.openCraftWorkshop(...a));
const openRelationsGraph = (...a) => import("../apps/relations-graph.mjs").then(m => m.openRelationsGraph(...a));
const openBestiary      = (...a) => import("../apps/bestiary.mjs").then(m => m.openBestiary(...a));
const openRigManager    = (...a) => import("../apps/rig-manager.mjs").then(m => m.openRigManager(...a));
const openGearModExchange = (...a) => import("../apps/gear-mod-exchange.mjs").then(m => m.openGearModExchange(...a));
const openSurgeon       = (...a) => import("../apps/surgeon.mjs").then(m => m.openSurgeon(...a));
const openBattleHQ      = (...a) => import("../apps/battle-hq.mjs").then(m => m.openBattleHQ(...a));
const openCommandConsole = (...a) => import("../apps/command-console.mjs").then(m => m.openCommandConsole(...a));
const openSquadCohesion  = (...a) => import("../apps/squad-cohesion.mjs").then(m => m.openSquadCohesion(...a));
const openGroupSaveDialog = (...a) => import("../apps/group-saves.mjs").then(m => m.openGroupSaveDialog(...a));
const placeSmartTemplate = (...a) => import("../apps/smart-templates.mjs").then(m => m.placeSmartTemplate(...a));
const toggleVoidTacticalGrid = (...a) => import("../apps/void-tactical-grid.mjs").then(m => m.toggleVoidTacticalGrid(...a));
const openGmSwarmDialog  = (...a) => Promise.all([ensureStyle("gm-swarm"), import("../apps/gm-swarm.mjs")]).then(([, m]) => m.openGmSwarmDialog(...a));
const openCombatTelemetry = (...a) => Promise.all([ensureStyle("combat-telemetry"), import("../apps/combat-telemetry.mjs")]).then(([, m]) => m.openCombatTelemetry(...a));
const openXpAdvisor      = (...a) => Promise.all([ensureStyle("xp-advisor"), import("../apps/xp-advisor.mjs")]).then(([, m]) => m.openXpAdvisor(...a));
const openBodyPaperdoll  = (...a) => Promise.all([ensureStyle("body-paperdoll"), import("../apps/body-paperdoll.mjs")]).then(([, m]) => m.openBodyPaperdoll(...a));
const openSessionRecapDialog = (...a) => import("../apps/session-recap.mjs").then(m => m.openSessionRecapDialog(...a));
const openWorldSetupWizard = (...a) => import("../apps/world-setup-wizard.mjs").then(m => m.openWorldSetupWizard(...a));
const startOnboardingTour = (...a) => import("../apps/onboarding-tour.mjs").then(m => m.startOnboardingTour(...a));
const closeOnboardingTour = (...a) => import("../apps/onboarding-tour.mjs").then(m => m.closeOnboardingTour(...a));
const openWarpVoyage      = (...a) => import("../apps/warp-voyage.mjs").then(m => m.openWarpVoyage(...a));
const openLootAcquisition = (...a) => import("../apps/loot-acquisition.mjs").then(m => m.openLootAcquisition(...a));
const openPartyAuspex     = (...a) => import("../apps/party-auspex.mjs").then(m => m.openPartyAuspex(...a));
const openNpcForge        = (...a) => import("../apps/npc-forge.mjs").then(m => m.openNpcForge(...a));
const createWarhammerQuickMacro = (...a) => import("../apps/hotbar-macros-v2.mjs").then(m => m.createWarhammerQuickMacro(...a));
const exportShipOrVehiclePdf = (...a) => import("../apps/ship-vehicle-pdf-export.mjs").then(m => m.exportShipOrVehiclePdf(...a));
const openTradeExchange  = (...a) => import("../apps/trade-exchange.mjs").then(m => m.openTradeExchange(...a));
const openQuestLog       = (...a) => import("../apps/quest-log.mjs").then(m => m.openQuestLog(...a));
let _downtimeLoaded = false;
const openDowntimeHub    = (...a) => {
  _downtimeLoaded = true;
  return import("../apps/downtime-hub.mjs").then(m => m.openDowntimeHub(...a));
};

function registerDowntimeSync() {
  const g = globalThis.game;
  if (g?.settings?.register && !g.settings.settings?.has?.("warhammer-dbc.downtimeState")) {
    g.settings.register("warhammer-dbc", "downtimeState", {
      scope: "world",
      config: false,
      type: Object,
      default: {
        title: "Цикл межсессионки",
        mode: "downtime",
        days: 7,
        gellerActive: true,
        hasNavigator: true,
        shipId: "",
        assignments: [],
        history: []
      },
      onChange: () => {
        if (_downtimeLoaded || foundry?.applications?.instances?.has?.("wh-downtime-hub")) {
          import("../apps/downtime/store.mjs").then(m => m.notifyDowntimeRefresh()).catch(() => {});
        }
      }
    });
  }
  installGmRelay();
  registerGmRequestHandler("whDowntimeOp", async (req, user) => {
    try {
      const m = await import("../apps/downtime/store.mjs");
      await m.applyDowntimeOpAsGM(req, user);
    } catch (err) {
      console.error("Warhammer DBC | Downtime whDowntimeOp:", err);
    }
  });
}
function registerQuestSyncBoot() {
  const g = globalThis.game;
  if (g?.settings?.register && !g.settings.settings?.has?.("warhammer-dbc.questLog")) {
    g.settings.register("warhammer-dbc", "questLog", {
      name: "Журнал Квестов кампании",
      hint: "Нативные задания, цели, заказчики и заметки отряда Warhammer DBC.",
      scope: "world",
      config: false,
      type: Object,
      default: { version: 1, quests: [] },
      onChange: () => {
        try { scheduleSceneDock(); } catch { /* ignore */ }
        const app = foundry?.applications?.instances?.get?.("wh-quest-log");
        if (app?.rendered) app.render({ force: false });
      }
    });
  }
  installGmRelay();
  registerGmRequestHandler("whQuestOp", async (req, user) => {
    try {
      const m = await import("../apps/quest-log.mjs");
      await m.applyQuestOpAsGM(req, user);
    } catch (err) {
      console.error("Warhammer DBC | QuestLog whQuestOp:", err);
    }
  });
}
const openHomebrewStudio = (...a) => import("../apps/homebrew-studio.mjs").then(m => m.openHomebrewStudio(...a));
const openQuickReference = (...a) => import("../apps/quick-reference.mjs").then(m => m.openQuickReference(...a));
const exportCharacterPdf = (...a) => import("../apps/character-pdf-export.mjs").then(m => m.exportCharacterPdf(...a));
const openStatblockImporter = (...a) => import("../apps/statblock-importer.mjs").then(m => m.openStatblockImporter(...a));
const undoLastCombatAction = (...a) => import("../automation/combat/ablative-undo.mjs").then(m => m.undoLastCombatAction(...a));
const migrateWeaponGrips = (...a) => import("../migrations/weapon-grips.mjs").then(m => m.migrateWeaponGrips(...a));

let _nexusMod = null;
const _loadNexus = () => import("../apps/scene-nexus.mjs").then(m => (_nexusMod = m));
const openSceneNexus    = (...a) => _loadNexus().then(m => m.openSceneNexus(...a));
const execSceneTeleport = (...a) => _loadNexus().then(m => m.execSceneTeleport(...a));
export const refreshSceneNexus = () => { _nexusMod?.refreshSceneNexus?.(); };

// ── Кнопка «Обзор звёздных систем» в меню управления сценой ───────────────────
// Доступ-фолбэк (на случай иной версии API контролов): game.warhammerDBC.openSystemsOverview()
Hooks.once("ready", () => {
  game.warhammerDBC = foundry.utils.mergeObject(game.warhammerDBC || {}, { openSystemsOverview, openProtectorate, toggleSectorDrawer, openCraftWorkshop, openRelationsGraph, openCogitatorManager, openBestiary, openTarotReader, openRigManager, openGearModExchange, openSurgeon, openVeilMystic, veilShift, openSceneNexus, openEnvironment, openBattleHQ, openCommandConsole, openSquadCohesion, openGroupSaveDialog, placeSmartTemplate, toggleVoidTacticalGrid, openGmSwarmDialog, openCombatTelemetry, openXpAdvisor, openBodyPaperdoll, startOnboardingTour, closeOnboardingTour, openWarpVoyage, openLootAcquisition, openPartyAuspex, openNpcForge, createWarhammerQuickMacro, exportShipOrVehiclePdf, openTradeExchange, openQuestLog, openDowntimeHub, openEncounterBuilder: openEncounterBuilderLazy, openHomebrewStudio, openQuickReference, exportCharacterPdf, openStatblockImporter, undoLastCombatAction, openHackHub, openHackMinigame, openGmScreen: openGmScreenLazy, openCommandPalette: openCommandPaletteLazy, openSessionRecap: openSessionRecapDialog, openWorldSetupWizard, migrateWeaponGrips, applySidebarRail, setChatLanguage, createLanguageChatMessage });
  import("../apps/hotbar-macros-v2.mjs").then(m => m.initHotbarMacrosV2()).catch(err => console.warn("warhammer-dbc | hotbar-macros-v2:", err));
});

// Кузница живёт в нижней панели вкладки актёров, а не в отдельном меню сцены.
// (Кнопка «Создать сервитора» перенесена внутрь Кузницы Бестиария, вкладки «Свита» чарника и Ауспекса ГМа.)
function mountBestiaryButton(element) {
  const root = element instanceof HTMLElement ? element : element?.[0];
  const footer = root?.querySelector(".directory-footer");
  footer?.querySelector(".wh-servitor-open")?.remove();
  if (!game.user.isGM) return;
  if (!footer || footer.querySelector(".wh-bestiary-open")) return;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "wh-bestiary-open";
  button.dataset.tooltip = "Каталог противников и генератор отряда (только ГМ)";
  button.innerHTML = `<span class="wbo-sigil" inert><img src="systems/warhammer-dbc/assets/rogue-trader/ui/rt-bestiary-crest.webp" alt="" decoding="async"/></span>
    <span class="wbo-text" inert><b>Кузница Бестиария</b><small>каталог · генератор отряда</small></span>
    <i class="wbo-arrow fa-solid fa-chevron-right" inert></i>`;
  button.addEventListener("click", event => { event.preventDefault(); openBestiary(); });
  footer.append(button);
}
Hooks.on("renderActorDirectory", (_app, element) => mountBestiaryButton(element));
Hooks.on("renderActorTab", (_app, element) => mountBestiaryButton(element));

// Авто-миграция хватов/профилей ББ (weaponGripsVersion) теперь выполняется последовательно
// внутри seed/runner.mjs (runStartupSync), без гонки с сидингом warhammer-dbc.weapons.
// Ручной перезапуск: game.warhammerDBC.migrateWeaponGrips({force:true})

// ── Пересчёт актёров, открытых окон и HUD при переключении хоумрулов ─────────
const HOUSERULE_ACTOR_TYPES = new Set(["character", "vehicle", "daemon", "demonPrince"]);
const HOUSERULE_SHEET_TYPES = new Set(["character", "vehicle", "daemon", "demonPrince", "armor", "disease"]);

Hooks.on("warhammerDbc.houserulesChanged", () => {
  const g = globalThis.game;
  if (!g?.ready) return;
  try {
    // 1. Пересчитываем всех затронутых актёров мира (чисто из _source, без записей в БД).
    for (const a of (g.actors?.contents ?? [])) {
      if (HOUSERULE_ACTOR_TYPES.has(a?.type)) {
        try { a.prepareData?.(); } catch { /* ignore */ }
      }
    }
    // 2. Пересчитываем непривязанные токены на ВСЕХ загруженных сценах.
    for (const sc of (g.scenes ?? [])) {
      for (const tokDoc of (sc?.tokens ?? [])) {
        if (!tokDoc.actorLink && HOUSERULE_ACTOR_TYPES.has(tokDoc.actor?.type)) {
          try { tokDoc.actor.prepareData?.(); } catch { /* ignore */ }
        }
      }
    }
    // 3. Перерисовываем открытые листы, браузер библиотек, мастер создания и пульт настроек.
    const wins = new Set([
      ...Object.values(globalThis.ui?.windows ?? {}),
      ...(globalThis.foundry?.applications?.instances?.values?.() ?? [])
    ]);
    for (const app of wins) {
      if (!app?.rendered) continue;
      const doc = app.document ?? app.actor ?? app.item;
      const isTargetSheet = HOUSERULE_SHEET_TYPES.has(doc?.type);
      const appId = String(app.id || "");
      const appClasses = app.options?.classes || [];
      const isLibraryBrowser = appId.startsWith("wh-library-browser")
        || (Array.isArray(appClasses) && appClasses.includes("wh-library-browser-dialog"))
        || app.constructor?.name === "LibraryBrowser";
      const isChargenOrSettings = appId === "wh-settings-hub" || appId.startsWith("wh-chargen");
      if (isTargetSheet || isChargenOrSettings || isLibraryBrowser) {
        try { app.render?.(); } catch { /* ignore */ }
      }
    }
    // 4. Обновляем полоски HP на канвасе, трекер боя и боевой HUD.
    for (const tok of (globalThis.canvas?.tokens?.placeables ?? [])) {
      if (HOUSERULE_ACTOR_TYPES.has(tok?.actor?.type)) {
        try { tok.drawBars?.(); } catch { /* ignore */ }
      }
    }
    if (globalThis.ui?.combat?.rendered) {
      try { globalThis.ui.combat.render?.(); } catch { /* ignore */ }
    }
    refreshHUD();
  } catch (err) {
    console.warn("Warhammer DBC | Ошибка пересчёта хоумрулов:", err);
  }
});

// ── Боевой HUD (панель внизу вместо хотбара) ──────────────────────────────────
Hooks.once("ready", () => initHUD());
// Единое тематическое выпадающее меню для всех <select> (Firefox / Chrome / Electron)
Hooks.once("ready", () => initSelectSkin());
// Вторичные фоновые сервисы запускаем в idle-слотах после первого кадра ready,
// чтобы не складывать их в один синхронный Long Task при входе в мир.
const _deferReady = (fn, timeout = 800) => {
  if (typeof globalThis.requestIdleCallback === "function") {
    globalThis.requestIdleCallback(() => fn(), { timeout });
  } else {
    setTimeout(fn, 16);
  }
};
// Гладкое 2×-mipmap масштабирование мелких портретов и артов (убирает «лесенки» Skia/Chromium)
Hooks.once("ready", () => _deferReady(() => initSmoothThumbs(), 600));
// Звуковой движок когитатора и настройки анимаций
Hooks.once("init", () => registerCogitatorAudioSettings());
Hooks.once("init", () => registerCraftSync());
Hooks.once("init", () => registerTradeSync());
Hooks.once("init", () => registerDowntimeSync());
Hooks.once("init", () => registerQuestSyncBoot());
Hooks.once("init", () => registerRelationsSync());
Hooks.once("init", () => {
  if (!game.settings?.register) return;
  if (!game.settings.settings?.has?.("warhammer-dbc.worldSetupDone")) {
    game.settings.register("warhammer-dbc", "worldSetupDone", {
      name: "Мастер настройки мира завершён",
      hint: "Отмечает, что первоначальная настройка нового мира уже пройдена.",
      scope: "world",
      config: false,
      type: Boolean,
      default: false
    });
  }
  if (!game.settings.settings?.has?.("warhammer-dbc.sessionRecap")) {
    game.settings.register("warhammer-dbc", "sessionRecap", {
      name: "Хроника текущей сессии",
      hint: "Автоматический буфер ключевых событий сессии для сборки сводки в Журнал.",
      scope: "world",
      config: false,
      type: Object,
      default: { sessionNumber: 1, startedAt: Date.now(), entries: [] },
      onChange: () => {
        try {
          const dlg = foundry?.applications?.instances?.get?.("wh-session-recap")
            || Object.values(ui?.windows || {}).find(w => w?.id === "wh-session-recap");
          if (dlg?.rendered) dlg._refresh?.();
        } catch { /* ignore */ }
      }
    });
  }
});
Hooks.once("ready", () => _deferReady(() => import("../apps/session-recap.mjs")
  .then(m => m.registerSessionRecapHooks())
  .catch(err => console.warn("warhammer-dbc | session-recap:", err)), 1000));
Hooks.once("ready", () => _deferReady(() => {
  if (!game.user?.isGM) return;
  let setupDone;
  try { setupDone = Boolean(game.settings?.get?.("warhammer-dbc", "worldSetupDone")); } catch { setupDone = false; }
  if (setupDone) return;
  const actors = game.actors?.contents || [...(game.actors || [])];
  if (actors.some(a => a?.type === "starSystem" || a?.type === "character")) return;
  import("../apps/world-setup-wizard.mjs")
    .then(m => m.maybeAutoOpenWorldSetup())
    .catch(err => console.warn("warhammer-dbc | worldSetup:", err));
}, 1100));
Hooks.once("ready", () => _deferReady(() => {
  try { if (game.settings?.get?.("warhammer-dbc", "onboardingCompleted")) return; } catch { /* ignore */ }
  import("../apps/onboarding-tour.mjs").then(m => m.maybeAutoStartOnboarding()).catch(() => {});
}, 2400));
Hooks.once("init", () => {
  if (!game.settings || game.settings.settings?.has?.("warhammer-dbc.homebrewRegistry")) return;
  game.settings.register("warhammer-dbc", "homebrewRegistry", {
    name: "Реестр хоумрулов мира",
    hint: "Пользовательские архетипы, элиты, таланты, черты, происхождения и предметы мира.",
    scope: "world",
    config: false,
    type: Object,
    default: { version: 1, archetype: [], elite: [], talent: [], trait: [], origin: [], item: [] }
  });
});
Hooks.once("ready", () => _deferReady(() => initCogitatorAudio(), 900));
Hooks.once("ready", () => {
  setTimeout(() => {
    migrateLegacyCraftProjects().catch(err => console.warn("warhammer-dbc | craft migration:", err));
  }, 1500);
});
// Регистрация трансляции когитаторов на init (сам модуль cogitator.mjs грузится лениво).
Hooks.once("init", () => {
  if (!game.settings || game.settings.settings?.has?.("warhammer-dbc.cogCastState")) return;
  game.settings.register("warhammer-dbc", "cogCastState", {
    scope: "world",
    config: false,
    type: Object,
    default: null,
    onChange: (val) => {
      if (!game.user?.isGM && val) {
        import("../apps/cogitator.mjs")
          .then(m => m.castShow(val.op, val))
          .catch(err => console.warn("warhammer-dbc | cogCastState onChange:", err));
      }
    }
  });
});
Hooks.once("ready", () => {
  if (game.user?.isGM) return;
  try {
    const val = game.settings?.get?.("warhammer-dbc", "cogCastState");
    if (val && (val.op === "open" || val.op === "page") && val.journalId) {
      import("../apps/cogitator.mjs")
        .then(m => m.castShow(val.op, val))
        .catch(err => console.warn("warhammer-dbc | cogCastState hydrate:", err));
    }
  } catch (err) {
    console.warn("warhammer-dbc | cogCastState ready:", err);
  }
});
// Колесо действий вместо меню токена (ПКМ по своему персонажу/кораблю).
Hooks.once("init", () => registerActionWheel());
Hooks.once("ready", () => initSectorDrawer());
// Варианты облика токена: кнопка в меню токена (игрок выбирает сам).
Hooks.once("init", () => initTokenVariants());

// ── Виджет «Окружающая Среда» (левый-нижний угол, видят все) и кнопки когитаторов на сцене ──
let _cogPinsMounted = false;
const _syncCogPins = (fn = "refreshSceneCogPins") => {
  const sc = canvas?.scene;
  const hasPins = Array.isArray(sc?.flags?.["warhammer-dbc"]?.cogPins) && sc.flags["warhammer-dbc"].cogPins.length > 0;
  if (fn === "scheduleRepositionSceneCogPins" && !hasPins && !_cogPinsMounted) return;
  if (fn !== "teardownSceneCogPins" && !hasPins && !_cogPinsMounted) return;
  if (fn === "teardownSceneCogPins") {
    if (!_cogPinsMounted) return;
    _cogPinsMounted = false;
  } else if (hasPins) {
    _cogPinsMounted = true;
  }
  import("../apps/cogitator/scene-pins.mjs")
    .then(m => {
      m[fn]?.();
      if (fn === "refreshSceneCogPins" && !hasPins) _cogPinsMounted = false;
    })
    .catch(err => console.warn(`warhammer-dbc | ${fn}:`, err));
};
Hooks.once("ready",     () => { refreshEnvWidget(); _syncCogPins("refreshSceneCogPins"); });
Hooks.on("canvasReady", () => { refreshEnvWidget(); _syncCogPins("refreshSceneCogPins"); });
Hooks.on("canvasPan",   () => _syncCogPins("scheduleRepositionSceneCogPins"));
Hooks.on("canvasTearDown", () => _syncCogPins("teardownSceneCogPins"));
Hooks.on("updateScene", (scene, change) => {
  if (scene?.id !== canvas?.scene?.id) return;
  if (change && typeof change === "object") {
    const relevant = Boolean(
      change.flags?.["warhammer-dbc"]
      || "weather" in change
      || "environment" in change
      || "darkness" in change
    );
    if (!relevant) return;
  }
  refreshEnvWidget();                                   // виджет — только для просматриваемой сцены
  refreshEnvironment();                                 // окно ГМа
  _syncCogPins("refreshSceneCogPins");
});
Hooks.on("updateJournalEntry", (doc) => {
  if (doc?.flags?.["warhammer-dbc"]?.cogitator) _syncCogPins("refreshSceneCogPins");
});

// ── Нексус Сцен и верхне-левая панель сцены: держать в актуальном состоянии ──
// Склеиваем пачки хуков (массовое добавление токенов/участников боя) в один кадр RAF.
let _sceneUiRaf = 0;
const refreshSceneUi = () => {
  if (typeof requestAnimationFrame !== "function") {
    refreshSceneNexus();
    refreshSceneDock();
    return;
  }
  if (_sceneUiRaf) return;
  _sceneUiRaf = requestAnimationFrame(() => {
    _sceneUiRaf = 0;
    refreshSceneNexus();
    refreshSceneDock();
  });
};
Hooks.on("warhammerDbc.sceneNexusRefresh", refreshSceneUi);
Hooks.on("createScene", refreshSceneUi);
Hooks.on("deleteScene", refreshSceneUi);
Hooks.on("updateScene", refreshSceneUi);
Hooks.on("controlToken", () => refreshSceneNexus());
Hooks.on("canvasReady",  refreshSceneUi);
Hooks.on("createToken",  scheduleSceneDock);
Hooks.on("updateToken",  (_doc, ch) => { if (ch && "hidden" in ch) scheduleSceneDock(); });
Hooks.on("deleteToken",  scheduleSceneDock);
Hooks.on("createCombat", scheduleSceneDock);
Hooks.on("updateCombat", scheduleSceneDock);
Hooks.on("deleteCombat", scheduleSceneDock);
Hooks.on("createCombatant", scheduleSceneDock);
Hooks.on("deleteCombatant", scheduleSceneDock);
Hooks.on("updateUser", (_user, changes) => {
  // Не перерисовываем Нексус Сцен на служебных обновлениях GM-релея (gmReq / nexusReq / nexusGoto).
  if (changes && typeof changes === "object") {
    const topKeys = Object.keys(changes).filter(k => k !== "_id");
    if (topKeys.length === 1 && topKeys[0] === "flags") {
      const scopes = Object.keys(changes.flags || {});
      const whFlags = changes.flags?.["warhammer-dbc"];
      if (scopes.length === 1 && scopes[0] === "warhammer-dbc" && whFlags && typeof whFlags === "object") {
        const whKeys = Object.keys(whFlags);
        const relayOnly = whKeys.length > 0 && whKeys.every(k =>
          k === "gmReq" || k.startsWith("gmReq.") || k.startsWith("-=gmReq")
          || k === "commandReq" || k === "-=commandReq"
          || k === "nexusReq" || k === "-=nexusReq"
          || k === "nexusGoto" || k === "-=nexusGoto"
          || k === "hackChallenge" || k === "-=hackChallenge"
          || k === "hackLiveCmd" || k === "-=hackLiveCmd"
        );
        if (relayOnly) return;
      }
    }
  }
  refreshSceneUi();
});
// Список игроков перерисовывается при активности/подключении — обновляем присутствие.
Hooks.on("renderPlayers", refreshSceneUi);

// ── Нексус: перенос через единый GM-релей (`nexusTeleport`) + совместимость с nexusReq ──
Hooks.once("ready", () => {
  registerGmRequestHandler("nexusTeleport", async (req, user) => {
    if (!req || typeof req !== "object") return;
    await execSceneTeleport(
      { fromSceneId: req.fromSceneId, toSceneId: req.toSceneId, tokenIds: req.tokenIds },
      user
    );
  });
});

// Обратная совместимость со старым флагом nexusReq + обратный канал ответа nexusGoto от ГМа игроку.
Hooks.on("updateUser", async (user, changes) => {
  try {
    const req = foundry.utils.getProperty(changes, "flags.warhammer-dbc.nexusReq");
    if (req && typeof req === "object" && game.user === game.users.activeGM) {
      await user.unsetFlag("warhammer-dbc", "nexusReq");   // очистить до выполнения (без циклов)
      await execSceneTeleport({ fromSceneId: req.fromSceneId, toSceneId: req.toSceneId, tokenIds: req.tokenIds }, user);
    }
    const goto = foundry.utils.getProperty(changes, "flags.warhammer-dbc.nexusGoto");
    if (goto && user.id === game.user.id) {
      await game.user.unsetFlag("warhammer-dbc", "nexusGoto");
      if (goto.toSceneId) { try { await game.scenes.get(goto.toSceneId)?.view(); } catch (e) {} }
      if (goto.msg) ui.notifications?.[goto.msg.kind === "error" ? "error" : goto.msg.kind === "info" ? "info" : "warn"](goto.msg.text);
    }
  } catch (e) { console.error("Warhammer DBC | Нексус updateUser:", e); }
});

// Раскладкой папок компендиумов управляет последовательно seed/runner.mjs → seed/organize.mjs (ensurePackFolders),
// чтобы избежать гонки между pack.setFolder и pack.configure при старте мира.
// Авто-обновление окна обзора при изменении систем/планет (экстракциумы, улучшения и т.п.)
Hooks.on("updateItem", (item) => { if (item?.type === "celestialBody") refreshSystemsOverview(); });
Hooks.on("createItem", (item) => { if (item?.type === "celestialBody") refreshSystemsOverview(); });
Hooks.on("deleteItem", (item) => { if (item?.type === "celestialBody") refreshSystemsOverview(); });
Hooks.on("updateActor", (actor, changes) => {
  if (actor?.type === "starSystem") refreshSystemsOverview();
  if (actor?.type === "character" && actor.system?.craftAvailable && changes) {
    const sys = changes.system;
    const whFlags = changes.flags?.["warhammer-dbc"];
    const craftRelevant = Boolean(
      sys?.skills || sys?.groupSkills || sys?.characteristics || sys?.experience
      || whFlags?.craftProjects || whFlags?.craftState
    );
    if (craftRelevant) notifyCraftRefresh();
  }
  if (actor && changes?.system?.wallet) {
    notifyTradeRefresh();
  }
  if (actor && changes) {
    syncKnownNpcActorSnapshot(actor, changes).catch(err => console.warn("warhammer-dbc | relations snapshot:", err));
  }
});

// ── Навигация сцен: верхне-левая панель «ВЫ ЗДЕСЬ» + «АУСПЕКС МИРА» + жетоны игроков ──
let _cogTriggerAt = 0;
const openCogitatorDebounced = () => {
  const now = Date.now();
  if (now - _cogTriggerAt < 150) return;
  _cogTriggerAt = now;
  openCogitatorManager();
};

const dockCallbacks = {
  openSceneNexus,
  openVeilMystic,
  openTarotReader,
  openEnvironment,
  openCogitatorManager: openCogitatorDebounced,
  toggleSectorDrawer,
  openRelationsGraph,
  openBattleHQ,
  openCommandConsole,
  openSquadCohesion,
  openGroupSaveDialog,
  openGmSwarmDialog,
  openCombatTelemetry,
  openWarpVoyage,
  openLootAcquisition,
  openPartyAuspex,
  openNpcForge,
  startOnboardingTour,
  openHackHub,
  openCraftWorkshop,
  openTradeExchange,
  openQuestLog,
  openGmScreen: openGmScreenLazy,
  openCommandPalette: openCommandPaletteLazy
};
Hooks.once("init", () => {
  registerSceneDockSettings();
});
Hooks.on("renderSceneNavigation", (_app, element) => {
  const root = element instanceof HTMLElement ? element : element?.[0];
  if (root) mountSceneDock(root, dockCallbacks);
});
Hooks.once("ready", () => {
  const nav = document.getElementById("scene-navigation");
  if (nav) mountSceneDock(nav, dockCallbacks);
});

// Все системные панели сведены в единую панель управления внутри «Ауспекса мира»
// (а «Крафт и Исследования» также встроены во вкладку «Снаряжение» листа персонажа),
// чтобы не загромождать левую колонку инструментов Foundry (#scene-controls).
Hooks.on("getSceneControlButtons", (controls) => {
  try {
    if (!controls || typeof controls !== "object" || Array.isArray(controls)) return;
    if (getSetting("enableHotbarMacros", true)) addSceneControlTools(controls);
  } catch (e) { console.warn("warhammer-dbc | scene control", e); }
});
