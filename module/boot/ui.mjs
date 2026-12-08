// module/boot/ui.mjs — выделено из warhammer-dbc.mjs (рефакторинг 2026-10-26)
import { openEnvironment, refreshEnvWidget, refreshEnvironment } from "../apps/environment.mjs";
import { initHUD } from "../apps/hud.mjs";
import { registerActionWheel } from "../apps/action-wheel.mjs";
import { initSectorDrawer, toggleSectorDrawer } from "../apps/sector-drawer.mjs";
import { initTokenVariants } from "../apps/token-variants.mjs";
import { initSelectSkin } from "../ui/select-skin.mjs";
import { registerCogitatorAudioSettings, initCogitatorAudio } from "../ui/cogitator-audio.mjs";
import { openTarotReader, openVeilMystic, veilShift } from "../apps/veil.mjs";
import { registerSystemSettingsUI } from "../apps/system-settings.mjs";
import { addSceneControlTools } from "../automation/apps/hotbar-macros.mjs";
import { getSetting } from "../automation/core/utils.mjs";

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
  if (!game.user.isGM) return;
  const VERSION = 2;
  if ((game.settings.get("warhammer-dbc", "weaponGripsVersion") || 0) >= VERSION) return;
  try {
    await migrateWeaponGrips();
    await game.settings.set("warhammer-dbc", "weaponGripsVersion", VERSION);
  } catch (e) { console.error("Warhammer DBC | Авто-миграция хватов:", e); }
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
Hooks.on("createScene", () => refreshSceneNexus());
Hooks.on("deleteScene", () => refreshSceneNexus());
Hooks.on("updateScene", () => refreshSceneNexus());
Hooks.on("controlToken", () => refreshSceneNexus());
Hooks.on("canvasReady",  () => refreshSceneNexus());
Hooks.on("updateUser",   () => refreshSceneNexus());
// Список игроков перерисовывается при активности/подключении — обновляем присутствие.
Hooks.on("renderPlayerList", () => refreshSceneNexus());

// ── Нексус: перенос через флаги User-документа (надёжный канал вместо сокета) ──
// Игрок пишет запрос в flags.warhammer-dbc.nexusReq своего user → активный ГМ
// выполняет перенос. ГМ пишет ответ в flags.warhammer-dbc.nexusGoto user'а игрока
// → тот показывает целевую сцену / получает сообщение.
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
  if (!game.user.isGM) return;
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
    const ICON = "fa-solid fa-circle-nodes";
    // Открыть окно и сразу вернуть активным контролом «tokens», иначе группа
    // «залипает» активной и повторный клик не вызывает onChange (окно не открыть).
    const CRAFT_ICON = "fa-solid fa-hammer";
    const COG_ICON = "fa-solid fa-terminal";
    const VEIL_ICON = "fa-solid fa-hand-sparkles";
    const NEXUS_ICON = "fa-solid fa-diagram-project";
    const triggerVeil = () => {
      openVeilMystic();
      setTimeout(() => { try { ui.controls?.activate?.({ control: "tokens" }); } catch (e) {} }, 60);
    };
    const triggerNexus = () => {
      openSceneNexus();
      setTimeout(() => { try { ui.controls?.activate?.({ control: "tokens" }); } catch (e) {} }, 60);
    };
    const ENV_ICON = "fa-solid fa-cloud-sun-rain";
    const BATTLE_ICON = "fa-solid fa-chess-rook";
    const CMD_ICON = "fa-solid fa-bullhorn";
    const triggerEnv = () => {
      openEnvironment();
      setTimeout(() => { try { ui.controls?.activate?.({ control: "tokens" }); } catch (e) {} }, 60);
    };
    const triggerBattle = () => {
      openBattleHQ();
      setTimeout(() => { try { ui.controls?.activate?.({ control: "tokens" }); } catch (e) {} }, 60);
    };
    const triggerCommand = () => {
      openCommandConsole();
      setTimeout(() => { try { ui.controls?.activate?.({ control: "tokens" }); } catch (e) {} }, 60);
    };
    // «Звёздные системы» открывают шторку Картографа сектора (обзор протектората — внутри неё).
    const trigger = () => {
      toggleSectorDrawer(true);
      setTimeout(() => { try { ui.controls?.activate?.({ control: "tokens" }); } catch (e) {} }, 60);
    };
    const triggerCraft = () => {
      openCraftWorkshop();
      setTimeout(() => { try { ui.controls?.activate?.({ control: "tokens" }); } catch (e) {} }, 60);
    };
    const triggerCog = () => {
      const now = Date.now();
      if (now - _cogTriggerAt < 150) return;
      _cogTriggerAt = now;
      openCogitatorManager();
      setTimeout(() => { try { ui.controls?.activate?.({ control: "tokens" }); } catch (e) {} }, 60);
    };
    if (Array.isArray(controls)) {
      // Foundry v12 и ранее — массив групп
      controls.push({
        name: "wh-systems", title: "Звёздные системы", icon: ICON, layer: null,
        visible: true, activeTool: "open",
        tools: [{ name: "open", title: "Обзор систем", icon: "fa-solid fa-table-list",
                  button: true, onClick: () => trigger() }]
      });
      controls.push({
        name: "wh-craft", title: "Крафт и Исследования", icon: CRAFT_ICON, layer: null,
        visible: true, activeTool: "open",
        tools: [{ name: "open", title: "Мастерская", icon: "fa-solid fa-flask",
                  button: true, onClick: () => triggerCraft() }]
      });
      controls.push({
        name: "wh-cog", title: "Когитаторы", icon: COG_ICON, layer: null,
        visible: true, activeTool: "open",
        tools: [{ name: "open", title: "Когитаторы", icon: "fa-solid fa-terminal",
                  button: true, onClick: () => triggerCog() }]
      });
      controls.push({
        name: "wh-veil", title: "Завеса и Мистика", icon: VEIL_ICON, layer: null,
        visible: true, activeTool: "open",
        tools: [{ name: "open", title: "Завеса и Мистика", icon: VEIL_ICON,
                  button: true, onClick: () => triggerVeil() }]
      });
      controls.push({
        name: "wh-nexus", title: "Нексус Сцен", icon: NEXUS_ICON, layer: null,
        visible: true, activeTool: "open",
        tools: [{ name: "open", title: "Нексус Сцен", icon: NEXUS_ICON,
                  button: true, onClick: () => triggerNexus() }]
      });
      if (game.user.isGM) controls.push({
        name: "wh-env", title: "Окружающая Среда", icon: ENV_ICON, layer: null,
        visible: true, activeTool: "open",
        tools: [{ name: "open", title: "Окружающая Среда", icon: ENV_ICON,
                  button: true, onClick: () => triggerEnv() }]
      });
      controls.push({
        name: "wh-battles", title: "Штаб Битв", icon: BATTLE_ICON, layer: null,
        visible: true, activeTool: "open",
        tools: [{ name: "open", title: "Штаб Битв", icon: BATTLE_ICON,
                  button: true, onClick: () => triggerBattle() }]
      });
      controls.push({
        name: "wh-command", title: "Командование", icon: CMD_ICON, layer: null,
        visible: true, activeTool: "open",
        tools: [{ name: "open", title: "Командный Пульт", icon: CMD_ICON,
                  button: true, onClick: () => triggerCommand() }]
      });
    } else if (controls && typeof controls === "object") {
      // Foundry v13 — объект-словарь групп (onChange, без устаревшего onClick)
      controls["wh-systems"] = {
        name: "wh-systems", title: "Звёздные системы", icon: ICON, order: 90, visible: true,
        onChange: (_event, active) => { if (active) trigger(); },
        tools: {
          open: { name: "open", title: "Обзор систем", icon: "fa-solid fa-table-list",
                  order: 1, button: true, onChange: () => trigger() }
        },
        activeTool: "open"
      };
      controls["wh-craft"] = {
        name: "wh-craft", title: "Крафт и Исследования", icon: CRAFT_ICON, order: 91, visible: true,
        onChange: (_event, active) => { if (active) triggerCraft(); },
        tools: {
          open: { name: "open", title: "Мастерская", icon: "fa-solid fa-flask",
                  order: 1, button: true, onChange: () => triggerCraft() }
        },
        activeTool: "open"
      };
      controls["wh-cog"] = {
        name: "wh-cog", title: "Когитаторы", icon: COG_ICON, order: 92, visible: true,
        onChange: (_event, active) => { if (active) triggerCog(); },
        tools: {
          open: { name: "open", title: "Когитаторы", icon: "fa-solid fa-terminal",
                  order: 1, button: true, onChange: () => triggerCog() }
        },
        activeTool: "open"
      };
      controls["wh-veil"] = {
        name: "wh-veil", title: "Завеса и Мистика", icon: VEIL_ICON, order: 94, visible: true,
        onChange: (_event, active) => { if (active) triggerVeil(); },
        tools: {
          open: { name: "open", title: "Завеса и Мистика", icon: VEIL_ICON,
                  order: 1, button: true, onChange: () => triggerVeil() }
        },
        activeTool: "open"
      };
      controls["wh-nexus"] = {
        name: "wh-nexus", title: "Нексус Сцен", icon: NEXUS_ICON, order: 95, visible: true,
        onChange: (_event, active) => { if (active) triggerNexus(); },
        tools: {
          open: { name: "open", title: "Нексус Сцен", icon: NEXUS_ICON,
                  order: 1, button: true, onChange: () => triggerNexus() }
        },
        activeTool: "open"
      };
      if (game.user.isGM) controls["wh-env"] = {
        name: "wh-env", title: "Окружающая Среда", icon: ENV_ICON, order: 96, visible: true,
        onChange: (_event, active) => { if (active) triggerEnv(); },
        tools: {
          open: { name: "open", title: "Окружающая Среда", icon: ENV_ICON,
                  order: 1, button: true, onChange: () => triggerEnv() }
        },
        activeTool: "open"
      };
      controls["wh-battles"] = {
        name: "wh-battles", title: "Штаб Битв", icon: BATTLE_ICON, order: 97, visible: true,
        onChange: (_event, active) => { if (active) triggerBattle(); },
        tools: {
          open: { name: "open", title: "Штаб Битв", icon: BATTLE_ICON,
                  order: 1, button: true, onChange: () => triggerBattle() }
        },
        activeTool: "open"
      };
      controls["wh-command"] = {
        name: "wh-command", title: "Командование", icon: CMD_ICON, order: 98, visible: true,
        onChange: (_event, active) => { if (active) triggerCommand(); },
        tools: {
          open: { name: "open", title: "Командный Пульт", icon: CMD_ICON,
                  order: 1, button: true, onChange: () => triggerCommand() }
        },
        activeTool: "open"
      };
    }
    if (getSetting("enableHotbarMacros", true)) addSceneControlTools(controls);
  } catch (e) { console.warn("warhammer-dbc | scene control", e); }
});
