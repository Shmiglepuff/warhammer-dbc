// module/boot/ui.mjs — выделено из warhammer-dbc.mjs (рефакторинг 2026-10-26)
import { openEnvironment, refreshEnvWidget, refreshEnvironment } from "../apps/environment.mjs";
import { initHUD, refreshHUD } from "../apps/hud.mjs";
import { registerActionWheel } from "../apps/action-wheel.mjs";
import { initSectorDrawer, toggleSectorDrawer } from "../apps/sector-drawer.mjs";
import { initTokenVariants } from "../apps/token-variants.mjs";
import { initSelectSkin } from "../ui/select-skin.mjs";
import { registerCogitatorAudioSettings, initCogitatorAudio } from "../ui/cogitator-audio.mjs";
import { openTarotReader, openVeilMystic, veilShift } from "../apps/veil.mjs";
import { registerSystemSettingsUI } from "../apps/system-settings.mjs";
import { addSceneControlTools } from "../automation/apps/hotbar-macros.mjs";
import { getSetting } from "../automation/core/utils.mjs";
import { registerGmRequestHandler } from "../helpers/socket-auth.mjs";

registerSystemSettingsUI();

// Тяжёлые окна и разовые миграции грузятся лениво по первому обращению —
// чтобы не тащить при старте ~1.5+ МБ библиотек бестиария, био-лаборатории, когитатора и т.п.
const openCogitatorManager = (...a) => import("../apps/cogitator.mjs").then(m => m.openCogitatorManager(...a));
let _sysOverviewMod = null;
const _loadSysOverview = () => import("../apps/systems-overview.mjs").then(m => (_sysOverviewMod = m));
const openSystemsOverview    = (...a) => _loadSysOverview().then(m => m.openSystemsOverview(...a));
const refreshSystemsOverview = () => { _sysOverviewMod?.refreshSystemsOverview?.(); };
const openCraftWorkshop = (...a) => import("../apps/craft-workshop.mjs").then(m => m.openCraftWorkshop(...a));
const openBestiary      = (...a) => import("../apps/bestiary.mjs").then(m => m.openBestiary(...a));
const openRigManager    = (...a) => import("../apps/rig-manager.mjs").then(m => m.openRigManager(...a));
const openSurgeon       = (...a) => import("../apps/surgeon.mjs").then(m => m.openSurgeon(...a));
const openBattleHQ      = (...a) => import("../apps/battle-hq.mjs").then(m => m.openBattleHQ(...a));
const openCommandConsole = (...a) => import("../apps/command-console.mjs").then(m => m.openCommandConsole(...a));
const migrateWeaponGrips = (...a) => import("../migrations/weapon-grips.mjs").then(m => m.migrateWeaponGrips(...a));

let _nexusMod = null;
const _loadNexus = () => import("../apps/scene-nexus.mjs").then(m => (_nexusMod = m));
const openSceneNexus    = (...a) => _loadNexus().then(m => m.openSceneNexus(...a));
const execSceneTeleport = (...a) => _loadNexus().then(m => m.execSceneTeleport(...a));
export const refreshSceneNexus = () => { _nexusMod?.refreshSceneNexus?.(); };

// ── Кнопка «Обзор звёздных систем» в меню управления сценой ───────────────────
// Доступ-фолбэк (на случай иной версии API контролов): game.warhammerDBC.openSystemsOverview()
Hooks.once("ready", () => {
  game.warhammerDBC = foundry.utils.mergeObject(game.warhammerDBC || {}, { openSystemsOverview, toggleSectorDrawer, openCraftWorkshop, openCogitatorManager, openBestiary, openTarotReader, openRigManager, openSurgeon, openVeilMystic, veilShift, openSceneNexus, openEnvironment, openBattleHQ, openCommandConsole, migrateWeaponGrips });
});

// Кузница живёт в нижней панели вкладки актёров, а не в отдельном меню сцены.
function mountBestiaryButton(element) {
  if (!game.user.isGM) return;
  const root = element instanceof HTMLElement ? element : element?.[0];
  const footer = root?.querySelector(".directory-footer");
  if (!footer || footer.querySelector(".wh-bestiary-open")) return;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "wh-bestiary-open";
  button.dataset.tooltip = "Каталог противников и генератор отряда (только ГМ)";
  button.innerHTML = `<span class="wbo-sigil" inert><i class="fa-solid fa-skull"></i></span>
    <span class="wbo-text" inert><b>Кузница Бестиария</b><small>каталог · генератор отряда</small></span>
    <i class="wbo-arrow fa-solid fa-chevron-right" inert></i>`;
  button.addEventListener("click", event => { event.preventDefault(); openBestiary(); });
  footer.append(button);
}
Hooks.on("renderActorDirectory", (_app, element) => mountBestiaryButton(element));
Hooks.on("renderActorTab", (_app, element) => mountBestiaryButton(element));

// ── Одноразовая миграция: хваты + профили ББ из канон-текста (стр. 39, 207-221) ─
// Ручной перезапуск (в т.ч. с перезаписью): game.warhammerDBC.migrateWeaponGrips({force:true})
Hooks.once("ready", async () => {
  if (game.user !== game.users?.activeGM) return;
  const VERSION = 2;
  if ((game.settings.get("warhammer-dbc", "weaponGripsVersion") || 0) >= VERSION) return;
  try {
    await migrateWeaponGrips();
    await game.settings.set("warhammer-dbc", "weaponGripsVersion", VERSION);
  } catch (e) { console.error("Warhammer DBC | Авто-миграция хватов:", e); }
});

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
// Звуковой движок когитатора и настройки анимаций
Hooks.once("init", () => registerCogitatorAudioSettings());
Hooks.once("ready", () => initCogitatorAudio());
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
// Колесо действий вместо меню токена (ПКМ по своему персонажу/кораблю).
Hooks.once("init", () => registerActionWheel());
Hooks.once("ready", () => initSectorDrawer());
// Варианты облика токена: кнопка в меню токена (игрок выбирает сам).
Hooks.once("init", () => initTokenVariants());

// ── Виджет «Окружающая Среда» (левый-нижний угол, видят все) ──────────────────
Hooks.once("ready",     () => refreshEnvWidget());
Hooks.on("canvasReady", () => refreshEnvWidget());
Hooks.on("updateScene", (scene) => {
  if (scene?.id !== canvas?.scene?.id) return;
  refreshEnvWidget();                                   // виджет — только для просматриваемой сцены
  refreshEnvironment();                                 // окно ГМа
});

// ── Нексус Сцен: держать открытое окно в актуальном состоянии ─────────────────
// Сцены (имя/превью/флаг-переход/активна) и выбор токенов влияют на галерею.
Hooks.on("warhammerDbc.sceneNexusRefresh", () => refreshSceneNexus());
Hooks.on("createScene", () => refreshSceneNexus());
Hooks.on("deleteScene", () => refreshSceneNexus());
Hooks.on("updateScene", () => refreshSceneNexus());
Hooks.on("controlToken", () => refreshSceneNexus());
Hooks.on("canvasReady",  () => refreshSceneNexus());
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
          || k === "nexusReq" || k === "-=nexusReq"
          || k === "nexusGoto" || k === "-=nexusGoto"
        );
        if (relayOnly) return;
      }
    }
  }
  refreshSceneNexus();
});
// Список игроков перерисовывается при активности/подключении — обновляем присутствие.
Hooks.on("renderPlayerList", () => refreshSceneNexus());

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

// ── Одноразовая раскладка компендиумов по папкам ─────────────────────────────
// packFolders из манифеста не переприменяется к уже созданному миру, поэтому
// раскладываем программно один раз (по версии-флагу; ручную перестановку не трогаем).
Hooks.once("ready", async () => {
  if (game.user !== game.users?.activeGM) return;
  const VERSION = 7;
  if ((game.settings.get("warhammer-dbc", "packFoldersVersion") || 0) >= VERSION) return;
  const STRUCT = [
    ["Арсенал", ["weapons", "ammunition", "armor", "shields", "armour-systems", "armor-mods", "weapon-mods", "gear", "tools", "chemistry", "implants"]],
    ["Продвижение", ["traits", "talents"]],
    ["Псайкана и Мистика", ["psychic-powers", "tech-powers", "navigator-powers"]],
    ["Порча и Хаос", ["diseases", "mutations"]],
    ["Корабли и техника", ["ship-components", "vehicle-equipment", "vehicle-traits", "vehicle-weapons", "vehicles", "small-craft"]],
    ["Другое", ["bestiary"]]
  ];
  try {
    let parent = game.folders.find(f => f.type === "Compendium" && f.name === "Warhammer DBC");
    if (!parent) parent = await Folder.create({ name: "Warhammer DBC", type: "Compendium" });
    for (const [name, packs] of STRUCT) {
      let folder = game.folders.find(f => f.type === "Compendium" && f.name === name && ((f.folder?.id ?? null) === parent.id));
      if (!folder) folder = await Folder.create({ name, type: "Compendium", folder: parent.id });
      for (const p of packs) {
        const pack = game.packs.get(`warhammer-dbc.${p}`);
        if (pack && (pack.folder?.id ?? null) !== folder.id) {
          try { await pack.setFolder(folder); } catch (e) { console.warn("Warhammer DBC | setFolder", p, e); }
        }
      }
    }
    await game.settings.set("warhammer-dbc", "packFoldersVersion", VERSION);
    console.log("Warhammer DBC | Компендиумы разложены по папкам.");
    ui.notifications?.info("Warhammer DBC: компендиумы разложены по папкам.");
  } catch (e) { console.error("Warhammer DBC | Раскладка компендиумов:", e); }
});
// Авто-обновление окна обзора при изменении систем/планет (экстракциумы, улучшения и т.п.)
Hooks.on("updateItem", (item) => { if (item?.type === "celestialBody") refreshSystemsOverview(); });
Hooks.on("createItem", (item) => { if (item?.type === "celestialBody") refreshSystemsOverview(); });
Hooks.on("deleteItem", (item) => { if (item?.type === "celestialBody") refreshSystemsOverview(); });
Hooks.on("updateActor", (actor) => { if (actor?.type === "starSystem") refreshSystemsOverview(); });

// ── Навигация сцен: вместо ванильного выпадающего списка — кнопка Нексуса ──
// Стрелка «развернуть» превращается в кнопку «Нексус» (та же позиция у плашки
// текущей сцены), список остальных сцен скрыт стилями (cog/cog-nav.css).
Hooks.on("renderSceneNavigation", (app, element) => {
  const root = element instanceof HTMLElement ? element : element?.[0];
  const btn = root?.querySelector("#scene-navigation-expand");
  if (!btn || btn.dataset.whNexus) return;
  btn.dataset.whNexus = "1";
  btn.removeAttribute("data-action");               // без ванильного toggleExpand
  btn.classList.add("wh-nav-nexus");
  btn.setAttribute("data-tooltip", "Нексус Сцен");
  btn.setAttribute("aria-label", "Нексус Сцен");
  btn.innerHTML = `<i class="fa-solid fa-diagram-project" inert></i><span>Нексус</span>`;
  btn.addEventListener("click", ev => { ev.preventDefault(); ev.stopPropagation(); openSceneNexus(); });
  root.classList.remove("expanded");
});

let _cogTriggerAt = 0;

Hooks.on("getSceneControlButtons", (controls) => {
  try {
    if (!controls || typeof controls !== "object" || Array.isArray(controls)) return;

    // Открыть окно и сразу вернуть активным контролом «tokens», иначе группа
    // «залипает» активной и повторный клик не вызывает onChange (окно не открыть).
    const resetToTokens = () => setTimeout(() => {
      try { ui.controls?.activate?.({ control: "tokens" }); } catch (e) { console.warn("warhammer-dbc | reset control:", e); }
    }, 60);

    const addPanelControl = (name, title, icon, order, onOpen, { toolTitle = title, toolIcon = icon } = {}) => {
      const fire = () => { onOpen(); resetToTokens(); };
      controls[name] = {
        name, title, icon, order, visible: true,
        onChange: (_event, active) => { if (active) fire(); },
        tools: {
          open: { name: "open", title: toolTitle, icon: toolIcon, order: 1, button: true, onChange: fire }
        },
        activeTool: "open"
      };
    };

    const openCogDebounced = () => {
      const now = Date.now();
      if (now - _cogTriggerAt < 150) return;
      _cogTriggerAt = now;
      openCogitatorManager();
    };

    // «Звёздные системы» открывают шторку Картографа сектора (обзор протектората — внутри неё).
    addPanelControl("wh-systems", "Звёздные системы", "fa-solid fa-circle-nodes", 90,
      () => toggleSectorDrawer(true), { toolTitle: "Обзор систем", toolIcon: "fa-solid fa-table-list" });
    addPanelControl("wh-craft", "Крафт и Исследования", "fa-solid fa-hammer", 91,
      () => openCraftWorkshop(), { toolTitle: "Мастерская", toolIcon: "fa-solid fa-flask" });
    addPanelControl("wh-cog", "Когитаторы", "fa-solid fa-terminal", 92, openCogDebounced);
    addPanelControl("wh-veil", "Завеса и Мистика", "fa-solid fa-hand-sparkles", 94, () => openVeilMystic());
    addPanelControl("wh-nexus", "Нексус Сцен", "fa-solid fa-diagram-project", 95, () => openSceneNexus());
    if (game.user.isGM) {
      addPanelControl("wh-env", "Окружающая Среда", "fa-solid fa-cloud-sun-rain", 96, () => openEnvironment());
    }
    addPanelControl("wh-battles", "Штаб Битв", "fa-solid fa-chess-rook", 97, () => openBattleHQ());
    addPanelControl("wh-command", "Командование", "fa-solid fa-bullhorn", 98,
      () => openCommandConsole(), { toolTitle: "Командный Пульт" });

    if (getSetting("enableHotbarMacros", true)) addSceneControlTools(controls);
  } catch (e) { console.warn("warhammer-dbc | scene control", e); }
});
