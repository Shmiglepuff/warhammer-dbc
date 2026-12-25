// module/boot/init.mjs — выделено из warhammer-dbc.mjs (рефакторинг 2026-10-26)
import { refreshEnvWidget, refreshEnvironment } from "../apps/environment.mjs";
import { registerHooks } from "../hooks.mjs";
import { refreshSectorDrawer, registerSectorSettings } from "../apps/sector/boot.mjs";
import { refreshVeilOverlay } from "../apps/veil-overlay.mjs";
import { refreshVeilWindow } from "../apps/veil/boot.mjs";
import { registerTurnEffects } from "../combat/turn-effects.mjs";
import { registerAutoCombat } from "../combat/auto-combat.mjs";
import { registerCommandSystem } from "../combat/command.mjs";
import { registerWeatherSystem } from "../weather/boot.mjs";
import { registerStatuses } from "../combat/statuses.mjs";
import { registerCritFx } from "../combat/crit-fx.mjs";
import { registerTracker } from "../combat/tracker.mjs";
import { registerInitiative } from "../combat/initiative.mjs";
import { AMMO_CATEGORIES } from "../constants/ammo.mjs";
import { CHARACTERISTICS, IMPROVEMENTS, IMPROVEMENT_BONUS, SKILL_RANKS } from "../constants/characteristics.mjs";
import { BALANCE_PARRY_MOD, HIT_LOCATIONS, MELEE_STANCES, MELEE_TECHNIQUES } from "../constants/combat.mjs";
import { AVAILABILITY, DAMAGE_TYPES, ITEM_TYPES, WEAPON_CLASSES } from "../constants/items.mjs";
import { RACES, SUBRACES } from "../constants/races.mjs";
import { GROUP_SKILLS_DEF, SKILLS_DEF } from "../constants/skills.mjs";
import { WEAPON_PROPERTIES } from "../constants/weapon-properties.mjs";
import { registerDataModels } from "../data/models.mjs";
import { registerDerivedActorProvider, DERIVED_ACTOR_PROVIDERS } from "../data/derived/character.mjs";
import { WarhammerActor } from "../documents/actor.mjs";
import { WarhammerItem } from "../documents/item.mjs";
import { registerGameIcons } from "../helpers/gi.mjs";
import { registerLoyalEngines } from "../loyalists/engine.mjs";
import { registerThroneHooks } from "../loyalists/fate.mjs";
import { registerLoyalistMechanics } from "../loyalists/boot.mjs";
import { registerDeathCultMechanics } from "../deathcult/boot.mjs";
import { registerMechanicumMechanics } from "../mechanicum/boot.mjs";
import { registerImplantMechanics } from "../implants/boot.mjs";
import { registerWeaponAndTalentMechanics } from "../weapons/boot.mjs";
import { registerHandlebarsHelpers } from "../helpers/handlebars.mjs";
import { registerSidebarRailSettings, applySidebarRail } from "../ui/sidebar-rail.mjs";
import { registerLanguageSettings } from "../chat/languages-ui.mjs";
import { HOT_TEMPLATES, ensureTemplates, scheduleDeferredTemplateWarmup } from "../helpers/template-loader.mjs";
import { installPackCache } from "../helpers/pack-cache.mjs";
import { installPerf } from "../helpers/perf.mjs";
import { installScrollKeeper } from "../helpers/scroll-keeper.mjs";
import { registerToadSettings } from "../helpers/toad-rules.mjs";
import { registerHouseruleSettings } from "../helpers/houserules.mjs";
import { resolveActor } from "../helpers/actor-resolve.mjs";
import { ensureStyle } from "../helpers/lazy-css.mjs";
import { registerGmRequestHandler, isPlainObject, hasOwnerPerm } from "../helpers/socket-auth.mjs";
import { WarhammerCharacterSheet } from "../sheets/actor-sheet.mjs";
import { WarhammerDaemonSheet } from "../sheets/daemon-sheet.mjs";
import { WarhammerDemonPrinceSheet } from "../sheets/demon-prince-sheet.mjs";
import { WarhammerHordeSheet } from "../sheets/horde-sheet.mjs";
import { WarhammerItemSheet } from "../sheets/item-sheet.mjs";
import { WarhammerShipSheet } from "../sheets/ship-sheet.mjs";
import { WarhammerStarSystemSheet } from "../sheets/star-system-sheet.mjs";
import { WarhammerVehicleSheet } from "../sheets/vehicle-sheet.mjs";

const _deferReady = (fn, timeout = 800) => {
  if (typeof globalThis.requestIdleCallback === "function") {
    globalThis.requestIdleCallback(() => fn(), { timeout });
  } else {
    setTimeout(fn, 16);
  }
};

const _rerenderOpenApp = (appId) => {
  try {
    const inst = foundry?.applications?.instances?.get?.(appId)
      || Object.values(ui?.windows || {}).find(w => w?.id === appId);
    if (inst?.rendered) inst.render();
  } catch { /* ignore */ }
};

// ─── Инициализация ────────────────────────────────────────────────────────────

Hooks.once("init", () => {
  console.log("Warhammer DBC | Инициализация");

  // ── Загрузка горячих партиалов (15 вместо 49 на старте — быстрый вход по Radmin VPN) ──
  ensureTemplates(HOT_TEMPLATES).catch(err => console.warn("Warhammer DBC | HOT_TEMPLATES preload:", err));
  Hooks.on("deleteCombat", combat => import("../elite/night-support.mjs")
    .then(m => m.clearNightSupport(combat)).catch(e => console.error("Warhammer DBC | Повелители Ночи", e)));
  Hooks.on("deleteCombat", combat => import("../elite/xenos.mjs")
    .then(m => m.endXenosBattle(combat)).catch(e => console.error("Warhammer DBC | Саэдат", e)));
  Hooks.on("updateWorldTime", () => import("../elite/xenos.mjs")
    .then(m => m.expireXenosForms()).catch(e => console.error("Warhammer DBC | Облики", e)));
  Hooks.once("ready", () => import("../elite/blades.mjs")
    .then(m => m.registerBladeEvents()).catch(e => console.error("Warhammer DBC | Клинки Судьбы", e)));
  Hooks.once("ready", () => import("../elite/beast-master.mjs")
    .then(m => m.registerBeastMaster()).catch(e => console.error("Warhammer DBC | Укротитель зверей", e)));
  Hooks.once("ready", () => import("../elite/succubus-active.mjs")
    .then(m => m.registerSuccubusActiveHooks()).catch(e => console.error("Warhammer DBC | Суккуба", e)));
  Hooks.once("ready", () => import("../elite/chaos-cycle.mjs")
    .then(m => m.registerChaosEvents()).catch(e => console.error("Warhammer DBC | Пакты", e)));
  Hooks.once("ready", () => import("../elite/loyal.mjs")
    .then(m => m.registerLoyalEvents()).catch(e => console.error("Warhammer DBC | Элитные архетипы", e)));
  Hooks.once("ready", () => scheduleDeferredTemplateWarmup(4, 3000));
  Hooks.once("ready", () => _deferReady(() => import("../apps/void-tactical-grid.mjs")
    .then(m => { m.initVoidTacticalGrid(); m.refreshVoidTacticalGrid(); })
    .catch(e => console.warn("warhammer-dbc | void-tactical-grid:", e)), 1000));
  Hooks.once("ready", () => _deferReady(() => import("../apps/combat-vfx.mjs")
    .then(m => { m.initCombatVfx(); m.refreshOverwatchCones(); })
    .catch(e => console.warn("warhammer-dbc | combat-vfx:", e)), 1000));
  Hooks.once("ready", () => _deferReady(() => import("../apps/token-rings-v14.mjs")
    .then(m => { m.initDynamicTokenRings(); m.refreshAllTokenRings(); })
    .catch(e => console.warn("warhammer-dbc | token-rings-v14:", e)), 1100));
  Hooks.once("ready", () => _deferReady(() => import("../apps/combat-telemetry.mjs")
    .then(m => {
      m.registerCombatTelemetry();
      document?.querySelectorAll?.(".wh-open-telemetry-btn")?.forEach(btn => {
        if (btn.dataset.whCtBound) return;
        btn.dataset.whCtBound = "1";
        btn.addEventListener("click", (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          Promise.resolve(ensureStyle("combat-telemetry")).then(() => m.openCombatTelemetry(btn.dataset.telemetryId || ""));
        });
      });
    })
    .catch(e => console.warn("warhammer-dbc | combat-telemetry:", e)), 1200));
  Hooks.once("ready", () => {
    registerGmRequestHandler("squadModeAction", async (payload, requester) => {
      if (!isPlainObject(payload) || !requester || !game?.user || game.user !== game.users?.activeGM) return;
      const m = await import("../apps/squad-cohesion.mjs");
      m.registerSquadCohesion();
      const st = m.loadSquadModeState();
      const op = String(payload.op || "");
      const actorOf = (id) => { const s = String(id || "").trim(); return s ? resolveActor({ id: s }) : null; };
      const owns = (a) => Boolean(a && (requester.isGM || hasOwnerPerm(a, requester)));
      const isLeaderOwner = requester.isGM || owns(actorOf(st?.leaderId));
      const canActivate = isLeaderOwner || (st?.members || []).some(mb => mb.mode === "squad" && owns(actorOf(mb.actorId)));
      if (op === "setMode") {
        const actorId = String(payload.actorId || "").trim();
        const mode = payload.mode === "solo" ? "solo" : (payload.mode === "squad" ? "squad" : "");
        if (mode && owns(actorOf(actorId))) await m.setMemberSquadMode(actorId, mode);
      } else if (op === "activateAbility" && canActivate) {
        await m.activateSquadAbility(String(payload.abilityId || ""), { actor: actorOf(payload.actorId) });
      } else if (op === "endAbility" && isLeaderOwner) {
        await m.endSquadAbility({ clearSustained: payload.clearSustained !== false, postChat: Boolean(payload.postChat) });
      } else if (op === "adjustCohesion" && isLeaderOwner) {
        await m.adjustCohesion(Number(payload.delta) || 0, {
          reason: String(payload.reason || ""),
          postChat: payload.postChat !== false,
          actorName: String(payload.actorName || requester.name || "")
        });
      }
    });
    registerGmRequestHandler("lootStashAction", async (payload, requester) => {
      if (!isPlainObject(payload) || !requester || !game?.user || game.user !== game.users?.activeGM) return;
      const m = await import("../apps/loot-acquisition.mjs");
      m.registerLootAcquisition();
      if (payload.op === "claim") {
        const actorId = String(payload.actorId || "").trim();
        const actor = actorId ? resolveActor({ id: actorId }) : null;
        if (!actor || actor.type !== "character" || (!requester.isGM && !hasOwnerPerm(actor, requester))) return;
        await m.requestClaimLootItem({ itemId: String(payload.itemId || ""), actorId, qty: Number(payload.qty) || 1 });
      }
    });
  });

  registerHandlebarsHelpers();
  installScrollKeeper();   // прокрутка всех окон переживает перерисовку
  installPerf();           // экономия анимаций: фоновые окна на паузе
  // LRU-кэш документов компендиумов с авто-инвалидацией при правках.
  installPackCache();

  CONFIG.Actor.documentClass = WarhammerActor;
  CONFIG.Item.documentClass  = WarhammerItem;
  // Модели данных system (TypeDataModel) вместо устаревшего template.json (v14).
  registerDataModels();
  // Состояния по ходам боя (Кровотечение, Горение, счётчики Оглушения…).
  registerTurnEffects();
  // Состояния листа ↔ значки токена/трекера.
  registerStatuses();
  registerGameIcons();
  registerLoyalEngines();
  registerThroneHooks();
  registerLoyalistMechanics();
  registerDeathCultMechanics();
  registerMechanicumMechanics();
  registerImplantMechanics();
  registerWeaponAndTalentMechanics();
  // Регистрация флага разовой миграции склонностей без статического импорта module/seed/* (69 КБ).
  game.settings.register("warhammer-dbc", "talentAptFix", { scope: "world", config: false, type: Number, default: 0 });
  registerCritFx();
  registerTracker();
  registerInitiative();
  registerHooks();

  // Инициатива 1d10 + A.b (стр. 32); при равенстве первым ходит тот, у кого
  // выше A — тай-брейк в дробной части (@initTie = A/100).
  CONFIG.Combat.initiative = {
    formula: "1d10 + @initiative + @initiativeMod + @initTie",
    decimals: 2
  };

  CONFIG.WARHAMMER = {
    RACES, SUBRACES, CHARACTERISTICS, IMPROVEMENTS,
    IMPROVEMENT_BONUS, SKILL_RANKS, SKILLS_DEF, GROUP_SKILLS_DEF,
    ITEM_TYPES, WEAPON_CLASSES, DAMAGE_TYPES, AVAILABILITY,
    HIT_LOCATIONS, MELEE_TECHNIQUES, MELEE_STANCES,
    BALANCE_PARRY_MOD, AMMO_CATEGORIES, WEAPON_PROPERTIES
  };

  // Реестр провайдеров производных данных (доступен с init до ready).
  game.warhammerDBC = foundry.utils.mergeObject(game.warhammerDBC || {}, {
    registerDerivedActorProvider,
    DERIVED_ACTOR_PROVIDERS
  });

  // ── Регистрация листов (только новый API v13) ─────────────────────────────

  // Базовые листы ядра (V1/V2) — убираем, чтобы по умолчанию были листы системы.
  for (const cls of [foundry.appv1?.sheets?.ActorSheet, foundry.applications?.sheets?.ActorSheetV2].filter(Boolean)) {
    try { foundry.documents.collections.Actors.unregisterSheet("core", cls); } catch (e) { /* не зарегистрирован */ }
  }
  foundry.documents.collections.Actors.registerSheet("warhammer-dbc",
    WarhammerCharacterSheet, {
      types: ["character"], makeDefault: true, label: "Лист персонажа WH"
    }
  );
  foundry.documents.collections.Actors.registerSheet("warhammer-dbc",
    WarhammerShipSheet, {
      types: ["ship"], makeDefault: true, label: "Лист корабля WH"
    }
  );
  foundry.documents.collections.Actors.registerSheet("warhammer-dbc",
    WarhammerStarSystemSheet, {
      types: ["starSystem"], makeDefault: true, label: "Лист звёздной системы WH"
    }
  );
  foundry.documents.collections.Actors.registerSheet("warhammer-dbc",
    WarhammerHordeSheet, {
      types: ["horde"], makeDefault: true, label: "Лист орды WH"
    }
  );
  foundry.documents.collections.Actors.registerSheet("warhammer-dbc",
    WarhammerVehicleSheet, {
      types: ["vehicle"], makeDefault: true, label: "Лист техники WH"
    }
  );
  foundry.documents.collections.Actors.registerSheet("warhammer-dbc",
    WarhammerDaemonSheet, {
      types: ["daemon"], makeDefault: true, label: "Лист демона WH"
    }
  );
  foundry.documents.collections.Actors.registerSheet("warhammer-dbc",
    WarhammerDemonPrinceSheet, {
      types: ["demonPrince"], makeDefault: true, label: "Лист Демон-Принца WH"
    }
  );

  for (const cls of [foundry.appv1?.sheets?.ItemSheet, foundry.applications?.sheets?.ItemSheetV2].filter(Boolean)) {
    try { foundry.documents.collections.Items.unregisterSheet("core", cls); } catch (e) { /* не зарегистрирован */ }
  }
  foundry.documents.collections.Items.registerSheet("warhammer-dbc",
    WarhammerItemSheet, {
      makeDefault: true, label: "Лист предмета WH"
    }
  );

  // Настройка: убрать серую рамку у заметок-пинов на сцене.
  game.settings.register("warhammer-dbc", "hideNoteFrame", {
    name: "Заметки сцены без рамки",
    hint: "Убирает серую подложку-рамку у иконок заметок (журнал-пинов) на карте.",
    scope: "world", config: true, type: Boolean, default: false,
    onChange: () => {
      try {
        canvas?.notes?.placeables?.forEach(n => {
          const res = n.draw?.();
          if (res && typeof res.catch === "function") {
            res.catch(e => console.warn("warhammer-dbc | hideNoteFrame draw:", e));
          }
        });
      } catch (e) { console.warn("warhammer-dbc | hideNoteFrame:", e); }
    }
  });

  // Подробное отладочное логирование сидера и служебных операций в консоль.
  game.settings.register("warhammer-dbc", "debugLogging", {
    name: "Отладочные логи (Warhammer DBC)",
    hint: "Печатать подробные логи заливки компендиумов и диагностики в консоль браузера.",
    scope: "world", config: true, type: Boolean, default: false
  });

  // Опциональные правила псайкеров «Жабьей Книги» (Феномены/Прорывы, цена PR, опц. правила 1-3).
  registerToadSettings();
  // Включаемые хоумрулы кампании (Астартес, Предсказания d100, Снятый шлем и Особенности брони).
  registerHouseruleSettings();
  // Рунические языки чата (Outer Wilds Translator) и персональное раскрытие ГМом.
  registerLanguageSettings();

  // Версия разложенных по папкам компендиумов (одноразовая миграция раскладки)
  game.settings.register("warhammer-dbc", "packFoldersVersion", {
    scope: "world", config: false, type: Number, default: 0
  });

  // Версия проставленных хватов рукопашному оружию (одноразовая миграция)
  game.settings.register("warhammer-dbc", "weaponGripsVersion", {
    scope: "world", config: false, type: Number, default: 0
  });

  // Столица протектората Вольного Торговца (id актёра-системы)
  const _refreshSec = () => { try { refreshSectorDrawer(); } catch (e) {} };
  game.settings.register("warhammer-dbc", "protectorateCapital", {
    scope: "world", config: false, type: String, default: "", onChange: _refreshSec
  });
  // Династия игрока-ВТ (отображается на его планетах как владение)
  game.settings.register("warhammer-dbc", "playerDynasty", {
    scope: "world", config: false, type: String, default: "", onChange: _refreshSec
  });
  game.settings.register("warhammer-dbc", "dynastyCrest", {  // путь к картинке герба
    scope: "world", config: false, type: String, default: "", onChange: _refreshSec
  });
  game.settings.register("warhammer-dbc", "dynastyMotto", {  // девиз
    scope: "world", config: false, type: String, default: "", onChange: _refreshSec
  });
  // Список известных династий Вольных Торговцев (для выбора при генерации)
  game.settings.register("warhammer-dbc", "dynasties", {
    scope: "world", config: false, type: Array, default: [], onChange: _refreshSec
  });
  // Дефолтный сектор и список регионов для систем
  game.settings.register("warhammer-dbc", "defaultSector", {
    scope: "world", config: false, type: String, default: "", onChange: _refreshSec
  });
  game.settings.register("warhammer-dbc", "regions", {
    scope: "world", config: false, type: Array, default: [], onChange: _refreshSec
  });
  // Карта сектора (Картограф): контуры секторов/субсекторов/зон, маршруты, позиции систем.
  registerSectorSettings();
  // Прочие траты протектората (ручные): { resKey: amount }
  game.settings.register("warhammer-dbc", "protectorateOtherCosts", {
    scope: "world", config: false, type: Object, default: {}, onChange: _refreshSec
  });
  // Контракты протектората: [{ id, name, cost: {resKey: amount}, gain: "услуги/текст" }]
  game.settings.register("warhammer-dbc", "protectorateContracts", {
    scope: "world", config: false, type: Array, default: [], onChange: _refreshSec
  });
  // Стратегическое состояние Протектората (Патент, ФП, склады, указы, очереди, кризисы, летопись).
  game.settings.register("warhammer-dbc", "protectorateState", {
    scope: "world", config: false, type: Object, default: {}, onChange: _refreshSec
  });
  // Штаб Битв («Книга Битв»): ростер формирований масштабного сражения.
  game.settings.register("warhammer-dbc", "battleFormations", {
    scope: "world", config: false, type: Array, default: []
  });
  // Биржа и Обмен: локальные торговые площадки и валюты этого мира.
  const _notifyTradeMarkets = () => { try { Hooks.callAll("warhammerDbc.tradeMarketsChanged"); } catch (e) {} };
  const _notifyTradeCurrencies = () => { try { Hooks.callAll("warhammerDbc.tradeCurrenciesChanged"); } catch (e) {} };
  game.settings.register("warhammer-dbc", "customTradeMarkets", {
    scope: "world", config: false, type: Array, default: [], onChange: _notifyTradeMarkets
  });
  game.settings.register("warhammer-dbc", "hiddenTradeMarkets", {
    scope: "world", config: false, type: Array, default: [], onChange: _notifyTradeMarkets
  });
  game.settings.register("warhammer-dbc", "customTradeCurrencies", {
    scope: "world", config: false, type: Array, default: [], onChange: _notifyTradeCurrencies
  });
  game.settings.register("warhammer-dbc", "hiddenTradeCurrencies", {
    scope: "world", config: false, type: Array, default: [], onChange: _notifyTradeCurrencies
  });
  // Командование (DoomBC, стр. 51–52): отряды, Слаженность, Риск, Присутствие и активные Команды.
  registerCommandSystem();
  // Отрядный режим и Когезия (Solo ↔ Squad, пул Когезии, тактические способности отряда).
  if (!game.settings.settings?.has?.("warhammer-dbc.squadModeState")) {
    game.settings.register("warhammer-dbc", "squadModeState", {
      name: "Состояние Отрядного режима и Когезии",
      hint: "Партийная Когезия, доктрина, режимы бойцов и активные тактические приказы.",
      scope: "world", config: false, type: Object,
      default: {
        name: "Ударный Отряд",
        faction: "deathwatch",
        leaderId: "",
        cohesion: 5,
        maxCohesion: 5,
        bonusMod: 0,
        activeAbilityId: "",
        sustainedAbilityId: "",
        members: [],
        log: []
      },
      onChange: () => _rerenderOpenApp("wh-squad-cohesion")
    });
  }
  // Тактическая сетка пустотных кораблей и встроенные PIXI боевые VFX / оверлей Перехвата.
  if (!game.settings.settings?.has?.("warhammer-dbc.enableVoidTacticalGrid")) {
    game.settings.register("warhammer-dbc", "enableVoidTacticalGrid", {
      name: "Тактическая сетка пустотного боя",
      hint: "При выборе токена корабля отображает на канвасе дуги обстрела (Н/ЛБ/ПБ/К/НП), кольца дальности в ПЕ, траекторию поворота и маркеры ордонанса.",
      scope: "client", config: true, type: Boolean, default: true,
      onChange: () => import("../apps/void-tactical-grid.mjs").then(m => m.refreshVoidTacticalGrid()).catch(() => {})
    });
  }
  if (!game.settings.settings?.has?.("warhammer-dbc.enableCombatVfx")) {
    game.settings.register("warhammer-dbc", "enableCombatVfx", {
      name: "Боевые визуальные эффекты (PIXI VFX)",
      hint: "Включает лёгкие встроенные анимации трассеров, лучей, щитов и варп-импульсов на канвасе (уважает prefers-reduced-motion).",
      scope: "client", config: true, type: Boolean, default: true
    });
  }
  if (!game.settings.settings?.has?.("warhammer-dbc.enableOverwatchOverlay")) {
    game.settings.register("warhammer-dbc", "enableOverwatchOverlay", {
      name: "Сектор перехвата (Overwatch) на канвасе",
      hint: "Отображает янтарный тактический конус 45° для всех видимых токенов в режиме Дозора (Overwatch).",
      scope: "client", config: true, type: Boolean, default: true,
      onChange: () => import("../apps/combat-vfx.mjs").then(m => m.refreshOverwatchCones()).catch(() => {})
    });
  }
  // Разбор сражения (боевая телеметрия) и настройки онбординг-тура для новых игроков.
  if (!game.settings.settings?.has?.("warhammer-dbc.combatTelemetryHistory")) {
    game.settings.register("warhammer-dbc", "combatTelemetryHistory", {
      name: "История боевой телеметрии",
      hint: "Снимок текущего боя и последние 8 отчётов Разбора сражения.",
      scope: "world", config: false, type: Object,
      default: { active: null, history: [] },
      onChange: () => _rerenderOpenApp("wh-combat-telemetry")
    });
  }
  if (!game.settings.settings?.has?.("warhammer-dbc.onboardingCompleted")) {
    game.settings.register("warhammer-dbc", "onboardingCompleted", {
      name: "Онбординг-тур завершён",
      hint: "Отмечает, что короткий интерактивный тур по интерфейсу Warhammer DBC уже пройден или пропущен.",
      scope: "client", config: true, type: Boolean, default: false
    });
  }
  // Foundry v14 Dynamic Token Rings, Симулятор Варп-перехода и Сундук Трофеев / Приобретение.
  if (!game.settings.settings?.has?.("warhammer-dbc.enableDynamicTokenRings")) {
    game.settings.register("warhammer-dbc", "enableDynamicTokenRings", {
      name: "Динамические кольца токенов (Foundry v14)",
      hint: "Автоматическая подсветка и вспышки нативных колец токенов v14: активный ход, крит/кровотечение, Перехват, блок щита и Варп-феномены.",
      scope: "client", config: true, type: Boolean, default: true,
      onChange: () => import("../apps/token-rings-v14.mjs").then(m => m.refreshAllTokenRings()).catch(() => {})
    });
  }
  if (!game.settings.settings?.has?.("warhammer-dbc.warpVoyageHistory")) {
    game.settings.register("warhammer-dbc", "warpVoyageHistory", {
      name: "Журнал Варп-переходов",
      hint: "История последних 10 симулированных Варп-переходов кампании.",
      scope: "world", config: false, type: Array, default: [],
      onChange: () => _rerenderOpenApp("wh-warp-voyage")
    });
  }
  if (!game.settings.settings?.has?.("warhammer-dbc.partyLootStash")) {
    game.settings.register("warhammer-dbc", "partyLootStash", {
      name: "Сундук Трофеев Отряда",
      hint: "Общий сундук добычи и казны отряда с раздачей предметов игрокам.",
      scope: "world", config: false, type: Object,
      default: { name: "Сундук Трофеев Отряда", thrones: 0, profitNote: "", items: [] },
      onChange: () => _rerenderOpenApp("wh-loot-acquisition")
    });
  }
  // Интегрированные эффекты погоды, регионы-укрытия (RegionBehavior) и авто-штрафы.
  registerWeatherSystem();
  // Боевой Режиссёр: учёт ОД/Реакций, авто-резолв атак, авто-фокус хода, авто-отметка павших.
  registerAutoCombat();
  // Нексус Сцен: именованные группы сцен + общая Завеса группы.
  // [{ id, name, color, order, sceneIds:[], veil:{...} }]
  game.settings.register("warhammer-dbc", "sceneGroups", {
    scope: "world", config: false, type: Array, default: [],
    onChange: () => {
      try { Hooks.callAll("warhammerDbc.sceneNexusRefresh"); } catch (e) {}
      try { refreshVeilOverlay(); } catch (e) {}
      try { refreshVeilWindow(); } catch (e) {}
      try { refreshEnvWidget(); } catch (e) {}
      try { refreshEnvironment(); } catch (e) {}
    }
  });
  game.settings.register("warhammer-dbc", "nexusSubgroupControls", {
    name: "Нексус Сцен: Завеса, Среда и Тьма на подгруппах",
    hint: "Показывает кнопки настройки Завесы, Окружения и Тьмы прямо в заголовках подгрупп Нексуса (с независимым переопределением от группы).",
    scope: "world", config: true, type: Boolean, default: true,
    onChange: () => {
      try { Hooks.callAll("warhammerDbc.sceneNexusRefresh"); } catch (e) {}
      try { refreshVeilOverlay(); } catch (e) {}
      try { refreshVeilWindow(); } catch (e) {}
      try { refreshEnvWidget(); } catch (e) {}
      try { refreshEnvironment(); } catch (e) {}
    }
  });
  game.settings.register("warhammer-dbc", "nexusNightTerror", {
    name: "Нексус Сцен: быстрая Тьма и Террор Повелителей Ночи",
    hint: "Добавляет в заголовки групп и подгрупп Нексуса кнопки быстрого затемнения и настройки Ужаса (Liber Noctis) сразу для всех сцен.",
    scope: "world", config: true, type: Boolean, default: true,
    onChange: () => {
      try { Hooks.callAll("warhammerDbc.sceneNexusRefresh"); } catch (e) {}
    }
  });
  game.settings.register("warhammer-dbc", "enableFearHud", {
    name: "Визуальная шкала Уровня Страха на сцене (Liber Noctis)",
    hint: "Показывает наглядный индикатор Уровня Страха / Ужаса сцены (0–10) и освещения поверх карты для всех игроков.",
    scope: "world", config: true, type: Boolean, default: true,
    onChange: () => {
      import("../nightlords/widget.mjs").then(m => { m.refreshFearHud(); m.refreshNightWidget(); }).catch(() => {});
    }
  });
  game.settings.register("warhammer-dbc", "clientShowFearHud", {
    name: "Показывать шкалу Уровня Страха на этом экране",
    hint: "Личный выключатель визуальной панели Уровня Страха / Ужаса сцены поверх карты (если она включена ГМом).",
    scope: "client", config: true, type: Boolean, default: true,
    onChange: () => {
      import("../nightlords/widget.mjs").then(m => m.refreshFearHud()).catch(() => {});
    }
  });
  registerSidebarRailSettings();
  try { applySidebarRail(); } catch { /* до готовности DOM */ }

  game.settings.register("warhammer-dbc", "hackMinigamesMode", {
    name: "Режим мини-игр взлома и отмычек",
    hint: "Гибридный: запускает мини-игру с форами от навыков персонажа и кнопкой мгновенного броска 1d100. Можно переключить на «Только мини-игры» или «Только броски 1d100».",
    scope: "world",
    config: true,
    type: String,
    choices: {
      hybrid: "Гибридный (мини-игры + форы навыков + 1d100)",
      minigame_only: "Только интерактивные мини-игры",
      dice_only: "Только классические броски 1d100"
    },
    default: "hybrid"
  });
  game.settings.register("warhammer-dbc", "hackTimeScale", {
    name: "Множитель таймера мини-игр взлома",
    hint: "Глобальный коэффициент времени для всех мини-игр взлома (0.75 — напряжённее, 1.0 — стандарт, 1.3–1.6 — спокойнее).",
    scope: "world",
    config: true,
    type: String,
    choices: {
      "0.75": "×0.75 (жёстче)",
      "1": "×1.0 (стандарт)",
      "1.3": "×1.3 (спокойнее)",
      "1.6": "×1.6 (мягко)"
    },
    default: "1"
  });
  game.settings.register("warhammer-dbc", "hackPresets", {
    scope: "world",
    config: false,
    type: Array,
    default: []
  });

  // Корабельный Апотекарион Астартес (DoomBC Core, стр. 485–490): тумблеры переключения модулей.
  const _refreshShipSheets = () => {
    try {
      for (const app of Object.values(ui.windows || {})) {
        if (app?.actor?.type === "ship" || app?.document?.type === "ship") app.render(false);
      }
      if (foundry?.applications?.instances) {
        for (const app of foundry.applications.instances.values()) {
          if (app?.actor?.type === "ship" || app?.document?.type === "ship") app.render(false);
        }
      }
    } catch (_e) {}
  };
  game.settings.register("warhammer-dbc", "shipApothecarionEnabled", {
    name: "Корабельный Апотекарион Астартес (вкладка корабля)",
    hint: "Включает вкладку «Апотекарион» на листе корабля с узлом «Апотекарион астартес»: Генный Свод, создание Астартес по DoomBC Core (стр. 485–490) и операционный стол.",
    scope: "world", config: true, type: Boolean, default: true, onChange: _refreshShipSheets
  });
  game.settings.register("warhammer-dbc", "shipApothecarionCohorts", {
    name: "Апотекарион: Когорты рекрутов и Фермы Геносемени",
    hint: "Открывает массовый набор партий рекрутов (10–100 чел.) с прогоном отсева и 10-летние циклы Ферм Геносемени (стр. 488).",
    scope: "world", config: true, type: Boolean, default: true, onChange: _refreshShipSheets
  });
  game.settings.register("warhammer-dbc", "shipApothecarionPrimaris", {
    name: "Апотекарион: Протокол Примарис и Рубикон Примарис",
    hint: "Разрешает матрицы «Сангримортус» (22 органа), операцию 1П (Витые Жилы / Магнификат / Велизариево Горнило) и переход через Рубикон Примарис на операционном столе.",
    scope: "world", config: true, type: Boolean, default: true, onChange: _refreshShipSheets
  });
  game.settings.register("warhammer-dbc", "shipApothecarionRaptorPseudo", {
    name: "Апотекарион: Раптор-Формула и Псевдо-Астартес",
    hint: "Включает ускоренную 2-месячную Раптор-Формулу («Колыбель Новорождённых») и взрослую имплантацию Псевдо-Астартес (19–50 лет) по стр. 488.",
    scope: "world", config: true, type: Boolean, default: true, onChange: _refreshShipSheets
  });
  game.settings.register("warhammer-dbc", "shipApothecarionHeresy", {
    name: "Апотекарион: Запретные методы, Химеризация и Био-чаны",
    hint: "Включает работу с осквернённым/мутировавшим геносеменем, химерную спайку двух легионов, химерную подсадку чужого органа и еретические био-чаны (+Порча / +DP).",
    scope: "world", config: true, type: Boolean, default: true, onChange: _refreshShipSheets
  });
  game.settings.register("warhammer-dbc", "shipApothecarionStasisRisk", {
    name: "Апотекарион: Тревога стазиса и риск Осквернения (DP)",
    hint: "При повреждении/обесточивании узла показывает тревогу стазиса (риск деградации прогеноидов >24 ч) и отмечает варп-риск от высокого DP корабля.",
    scope: "world", config: true, type: Boolean, default: true, onChange: _refreshShipSheets
  });
  game.settings.register("warhammer-dbc", "shipApothecarionBioLabUnlock", {
    name: "Апотекарион: открывать вкладку от «Лаборатории Биологис»",
    hint: "Если включено, вкладка «Апотекарион» появляется также при наличии корабельной «Лаборатории Биологис» даже без отдельного узла «Апотекарион астартес».",
    scope: "world", config: true, type: Boolean, default: false, onChange: _refreshShipSheets
  });

  // Голографические зелёные иконки заметок (для звёздных карт).
  try {
    const base = "systems/warhammer-dbc/assets/map-icons/";
    foundry.utils.mergeObject(CONFIG.JournalEntry.noteIcons, {
      "Голо · Система":    base + "system.svg",
      "Голо · Звезда":     base + "star.svg",
      "Голо · Планета":    base + "planet.svg",
      "Голо · Станция":    base + "station.svg",
      "Голо · Аномалия":   base + "anomaly.svg",
      "Голо · Флот":       base + "fleet.svg",
      "Голо · Точка":      base + "waypoint.svg",
      "Игроки · Золото":   base + "player-gold.svg",
      "Игроки · Красный":  base + "player-red.svg",
      "Игроки · Синий":    base + "player-blue.svg",
      "Игроки · Зелёный":  base + "player-green.svg"
    });
  } catch (e) { console.warn("warhammer-dbc | noteIcons", e); }
});

// Прямой переход с заметки-пина звёздной системы на лист актёра (минуя журнал).
// Срабатывает ТОЛЬКО если у журнала заметки выставлен наш флаг systemActorUuid —
// обычные журналы открываются как прежде.
Hooks.once("setup", () => {
  try {
    const NoteCls = foundry.canvas?.placeables?.Note ?? globalThis.Note;
    if (!NoteCls?.prototype?._onClickLeft2) return;
    const orig = NoteCls.prototype._onClickLeft2;
    NoteCls.prototype._onClickLeft2 = function (event) {
      try {
        const uuid = this.document?.entry?.getFlag?.("warhammer-dbc", "systemActorUuid");
        if (uuid) {
          fromUuid(uuid).then(a => a?.sheet?.render(true)).catch(() => {});
          return;
        }
      } catch (e) { /* падаем к обычному поведению журнала */ }
      return orig.call(this, event);
    };
  } catch (e) { console.warn("warhammer-dbc | note→actor patch", e); }
});
