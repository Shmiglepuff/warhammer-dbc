// module/automation/init.mjs
// Точка входа встроенной автоматизации Warhammer DBC (Foundry VTT v13–v14).
// Нативно интегрирует расширенные механики в пространство `warhammer-dbc` с обратной совместимостью для `globalThis.wda`.

import {
  NS,
  MODULE_ID,
  LEGACY_MODULE_ID,
  getSetting
} from "./core/utils.mjs";
import * as derivedCharacterMod from "../data/derived/character.mjs";
import * as talentMechanicsMod from "../constants/talent-mechanics.mjs";
import {
  applyDerivedEnhancements,
  buildActorAbilityIndex,
  applyActiveEffectsToDerived,
  applyFrenzyDerived,
  toggleFrenzy,
  registerDerivedEnhancements
} from "./core/derived-effects.mjs";
import {
  getAblativeLayers,
  totalAblativeWounds,
  addAblativeLayer,
  removeAblativeLayer,
  expireAblativeLayers,
  consumeAblativeLayers,
  consumeAllAblativePools,
  getDamageSnapshots,
  undoDamageFromSnapshot,
  registerAblativeHooks
} from "./combat/ablative-undo.mjs";
import {
  calcDetailedReactions,
  spendTypedReaction,
  getTypedReactions,
  resetTypedReactions,
  consumeActorReaction,
  checkTypedReactionAvailable,
  guardAndConsumeReactionOnClick,
  computeAccurateDefenseScores,
  chooseAccurateBestDefense,
  registerReactionHooks
} from "./combat/reaction-tracker.mjs";
import {
  resolveRegenerationTick,
  resolveStuffOfNightmares,
  resolveUndyingStatus,
  handleTurnStartAutomation,
  handleTurnEndAutomation,
  registerTurnAutomation
} from "./combat/turn-automation.mjs";
import {
  calcTwoWeaponPenalty,
  reloadActionCost,
  canQuickDraw,
  collectTwoWeaponPairs,
  openTwoWeaponDialog
} from "./combat/two-weapon.mjs";
import {
  detectRerollCandidates,
  executeTalentReroll,
  buildEnhancedPsyOpposedData,
  rollEnhancedPsyOpposed,
  rollDenyTheWitch,
  requestFearTestCard,
  registerChatActions
} from "./combat/chat-actions.mjs";
import {
  EXTRA_TALENT_MECH,
  hasDarkSightUniversal,
  rollBonusDiceFormula,
  registerTalentPack
} from "./rules/talent-pack.mjs";
import { registerPowerArmourProviders } from "../combat/power-armour.mjs";
import {
  evaluatePsyEffects,
  resolvePsyDurationRounds,
  buildPsyActiveEffectData,
  buildPsySummaryChips,
  applyPsyEffectToActor,
  dispatchPsyApply,
  registerPsySocketHandler,
  psySustainedTestModProvider,
  psySustainedAttackCtxProvider,
  psySustainedRollFxProvider,
  registerPsyProviders
} from "../combat/psy-effects.mjs";
// Ленивая подгрузка кастомных элиток (Загонщик, Холодный Торговец, сидер и парсер снаряжения ~196 КБ),
// чтобы не тащить их в eager-бандл на старте каждого игрока.
let _eliteGearMod = null;
const _loadEliteGear = () => _eliteGearMod
  ? Promise.resolve(_eliteGearMod)
  : import("./rules/elite-gear.mjs").then(m => (_eliteGearMod = m));
import {
  isKleppaActor,
  hasKleppaItem,
  findKleppaPresencesOnScene,
  detectWarpChatEvent,
  evaluateKleppaVeilSignal,
  checkSceneKleppaVeilReaction,
  registerKleppaVeilSense
} from "./rules/kleppa-veil-sense.mjs";
import {
  CORE_ELITE_ENGINES,
  getEngineDefsForActor
} from "./apps/elite-hub/definitions.mjs";
import { getEngineState } from "./apps/elite-hub/state.mjs";
import { spendEngineAction } from "./apps/elite-hub/actions.mjs";
import {
  getLinkedMinions,
  linkMinion,
  unlinkMinion,
  pruneDeletedMinionLinks,
  registerMinionCleanupHooks
} from "./apps/minions/links.mjs";
import {
  validateZagonshchikPackLimits,
  applyExoditeBeastSuppression,
  restoreExoditeBeastSuppression
} from "./apps/minions/rules.mjs";
import {
  computeSharedInitiativeOrder,
  syncPackInitiativeInCombat
} from "./apps/minions/initiative.mjs";
const openEliteEngineHub = (...a) => import("./apps/elite-hub/view.mjs").then(m => m.openEliteEngineHub(...a));
const openMinionManager = (...a) => import("./apps/minions/view.mjs").then(m => m.openMinionManager(...a));
import {
  buildHotbarMacroSpec,
  executeWeaponMacro,
  executeSkillMacro,
  executePowerMacro,
  executeDrugMacro,
  executeItemMacro,
  executeCustomAction,
  registerSceneControlButtons,
  registerHotbarMacros
} from "./apps/hotbar-macros.mjs";

const parseGearTokens = (...a) => _loadEliteGear().then(m => m.parseGearTokens(...a));
const resolveGearFromPacks = (...a) => _loadEliteGear().then(m => m.resolveGearFromPacks(...a));
const grantResolvedEliteGear = (...a) => _loadEliteGear().then(m => m.grantResolvedEliteGear(...a));
const seedCustomElitesToCompendiums = (...a) => _loadEliteGear().then(m => m.seedCustomElitesToCompendiums(...a));

export const AUTOMATION_SETTINGS_DEF = [
  {
    key: "enableActiveEffects",
    name: "Автоматика ActiveEffect и Ярости (Frenzy)",
    hint: "Применять ActiveEffect (характеристики, броня, инициатива, скорость) и состояние Frenzy/Battle Rage в расчётах персонажа.",
    default: true,
    requiresReload: true
  },
  {
    key: "autoAbsorbAblative",
    name: "Автопоглощение слоями Аблативных Ран",
    hint: "Списывать входящий урон в первую очередь из временных слоёв Аблативных Ран актора (Вирус Жизни, психосилы, щиты).",
    default: true,
    requiresReload: true
  },
  {
    key: "enableUndoDamage",
    name: "Кнопка «Откатить урон» на карточках",
    hint: "Сохранять снапшоты Ран/Критов/Состояний до 10 шагов назад и добавлять кнопку отката в чат.",
    default: true,
    requiresReload: true
  },
  {
    key: "enableTypedReactions",
    name: "Раздельные Реакции (Step Aside / Избегание)",
    hint: "Отслеживать раздельный пул Реакций (Базовые / Избегание / Уклонение) с учётом Step Aside и Защитной стойки на карточках защиты.",
    default: true,
    requiresReload: true
  },
  {
    key: "enableTurnAutomation",
    name: "Автоматика ходов (Regeneration, Stuff of Nightmares, Undying)",
    hint: "Автоматически выполнять тики Регенерации, снятие Кровотечения/Оглушения/Ядов и отсчёт Undying на смене хода (только у активного ГМа).",
    default: true,
    requiresReload: true
  },
  {
    key: "enableTalentPack",
    name: "Расширенный пакет талантов (+43 таланта/черты)",
    hint: "Добавляет в TALENT_MECH и провайдеры атак/тестов более 40 боевых, защитных и элитных механик.",
    default: true,
    requiresReload: true
  },
  {
    key: "enableCustomElites",
    name: "Кастомные элитки («Загонщик», «Холодный Торговец»)",
    hint: "Включает кастомные элитные архетипы («Загонщик» 3000 XP, «Холодный Торговец» 2000 XP), их трекеры в Хабе Элиток и авто-выдачу снаряжения.",
    default: true,
    requiresReload: true
  },
  {
    key: "enableChatActions",
    name: "Кнопки действий в чате (Контратака, Перебросы, Deny the Witch)",
    hint: "Добавляет интерактивные кнопки на карточки атак, парирований и психосил.",
    default: true,
    requiresReload: true
  },
  {
    key: "enableHotbarMacros",
    name: "Хотбар-макросы (hotbarDrop) и кнопки панели сцены",
    hint: "Позволяет перетаскивать оружие, навыки, силы и действия на панель макросов и добавляет кнопки Хаба Элиток и Менеджера Миньонов.",
    default: true,
    requiresReload: true
  }
];

/** Зарегистрировать все 9 мировых настроек автоматизации под пространством `warhammer-dbc`. */
export function registerAutomationSettings() {
  const settings = globalThis.game?.settings;
  if (typeof settings?.register !== "function") return;
  for (const s of AUTOMATION_SETTINGS_DEF) {
    settings.register(NS, s.key, {
      name: s.name,
      hint: s.hint,
      scope: "world",
      config: true,
      type: Boolean,
      default: s.default,
      requiresReload: Boolean(s.requiresReload)
    });
  }
  settings.register(NS, "customElitesSeedVersion", {
    scope: "world",
    config: false,
    type: String,
    default: ""
  });
}

/** Собрать публичный API автоматизации (`game.warhammerDBC.automation` и `globalThis.wda`). */
export function buildAutomationApi() {
  const api = {
    id: MODULE_ID,
    // Derived & Frenzy
    applyDerivedEnhancements,
    buildActorAbilityIndex,
    applyActiveEffectsToDerived,
    applyFrenzyDerived,
    toggleFrenzy,
    // Ablative & Undo
    getAblativeLayers,
    totalAblativeWounds,
    addAblativeLayer,
    removeAblativeLayer,
    expireAblativeLayers,
    consumeAblativeLayers,
    consumeAllAblativePools,
    getDamageSnapshots,
    undoDamageFromSnapshot,
    // Reactions & Defense
    calcDetailedReactions,
    spendTypedReaction,
    getTypedReactions,
    resetTypedReactions,
    consumeActorReaction,
    checkTypedReactionAvailable,
    guardAndConsumeReactionOnClick,
    computeAccurateDefenseScores,
    chooseAccurateBestDefense,
    // Turn automation
    resolveRegenerationTick,
    resolveStuffOfNightmares,
    resolveUndyingStatus,
    handleTurnStartAutomation,
    handleTurnEndAutomation,
    // Two-weapon & reload
    calcTwoWeaponPenalty,
    reloadActionCost,
    canQuickDraw,
    collectTwoWeaponPairs,
    openTwoWeaponDialog,
    openTwoWeaponAttack: openTwoWeaponDialog,
    // Chat actions & Psy / Fear
    detectRerollCandidates,
    executeTalentReroll,
    buildEnhancedPsyOpposedData,
    rollEnhancedPsyOpposed,
    rollDenyTheWitch,
    requestFearTestCard,
    triggerFearAura: requestFearTestCard,
    evaluatePsyEffects,
    resolvePsyDurationRounds,
    buildPsyActiveEffectData,
    buildPsySummaryChips,
    applyPsyEffectToActor,
    dispatchPsyApply,
    psySustainedTestModProvider,
    psySustainedAttackCtxProvider,
    psySustainedRollFxProvider,
    // Rules & Elite gear (lazy-loaded on demand to keep cold boot fast)
    EXTRA_TALENT_MECH,
    hasDarkSightUniversal,
    rollBonusDiceFormula,
    get ZAGONSHCHIK_ELITE() { return _eliteGearMod?.ZAGONSHCHIK_ELITE ?? null; },
    get COLD_TRADER_ELITE() { return _eliteGearMod?.COLD_TRADER_ELITE ?? null; },
    get CUSTOM_ELITES() { return _eliteGearMod?.CUSTOM_ELITES ?? []; },
    loadCustomElites: _loadEliteGear,
    parseGearTokens,
    resolveGearFromPacks,
    grantResolvedEliteGear,
    seedCustomElitesToCompendiums,
    // UI Apps
    CORE_ELITE_ENGINES,
    getEngineDefsForActor,
    getEngineState,
    spendEngineAction,
    openEliteEngineHub,
    getLinkedMinions,
    linkMinion,
    unlinkMinion,
    validateZagonshchikPackLimits,
    computeSharedInitiativeOrder,
    syncPackInitiativeInCombat,
    pruneDeletedMinionLinks,
    applyExoditeBeastSuppression,
    restoreExoditeBeastSuppression,
    openMinionManager,
    // Hotbar macros
    buildHotbarMacroSpec,
    executeWeaponMacro,
    executeSkillMacro,
    executePowerMacro,
    executeDrugMacro,
    executeItemMacro,
    executeCustomAction,
    registerSceneControlButtons,
    // Kleppa Veil & Warp Breach detector
    isKleppaActor,
    hasKleppaItem,
    findKleppaPresencesOnScene,
    detectWarpChatEvent,
    evaluateKleppaVeilSignal,
    checkSceneKleppaVeilReaction
  };

  return api;
}

let _initialized = false;
let _coreProvidersRegistered = false;
let _setupProvidersRegistered = false;
let _psySocketRegistered = false;

function isLegacyAutomationModuleActive() {
  return Boolean(globalThis.game?.modules?.get?.(LEGACY_MODULE_ID)?.active);
}

/**
 * Регистрация провайдеров производных данных и талантов на хуке `setup`
 * (до первичного `Actor.prepareData()` всех мировых актёров и сцен в Foundry VTT).
 */
export function setupAutomationProviders() {
  // Базовые провайдеры Силовой Брони и Психосил являются частью ядра системы и
  // должны регистрироваться всегда, даже если активен устаревший внешний модуль.
  if (!_coreProvidersRegistered) {
    _coreProvidersRegistered = true;
    registerPowerArmourProviders(talentMechanicsMod);
    registerPsyProviders(talentMechanicsMod);
  }

  if (isLegacyAutomationModuleActive()) return false;
  if (_setupProvidersRegistered) return true;
  _setupProvidersRegistered = true;

  if (getSetting("enableActiveEffects", true)) {
    registerDerivedEnhancements(derivedCharacterMod);
  }
  if (getSetting("enableTalentPack", true)) {
    registerTalentPack(talentMechanicsMod);
  }
  return true;
}

/** Инициализация встроенной автоматизации (вызывается на хуке `ready`). */
export async function initializeAutomation() {
  // Идемпотентная гарантия: если setupAutomationProviders() уже вызвался на хуке `setup`, повторная регистрация не выполняется.
  setupAutomationProviders();

  if (!_psySocketRegistered) {
    _psySocketRegistered = true;
    registerPsySocketHandler();
  }

  if (isLegacyAutomationModuleActive()) {
    console.warn(`${NS} | Обнаружен активный внешний модуль '${LEGACY_MODULE_ID}'. Встроенная автоматизация пропущена во избежание дублирования хуков.`);
    if (!globalThis.game?.user || globalThis.game.user.isGM) {
      globalThis.ui?.notifications?.warn?.(
        "Модуль 'warhammer-dbc-automation' теперь встроен в систему warhammer-dbc — отключите внешний модуль, чтобы избежать дублирования хуков."
      );
    }
    return null;
  }

  if (_initialized) return globalThis.game?.warhammerDBC?.automation ?? buildAutomationApi();
  _initialized = true;

  const api = buildAutomationApi();
  const g = globalThis.game;
  if (g) {
    g.warhammerDBC ??= {};
    g.warhammerDBC.automation = api;
    Object.assign(g.warhammerDBC, {
      openEliteEngineHub,
      openMinionManager,
      openTwoWeaponDialog,
      toggleFrenzy,
      requestFearTestCard,
      addAblativeLayer,
      expireAblativeLayers,
      undoDamageFromSnapshot,
      spendTypedReaction,
      calcDetailedReactions
    });
  }
  globalThis.wda = api;

  if (getSetting("enableCustomElites", true)) {
    // Элитные архетипы (~1.8 МБ) и определения кастомных элиток (~196 КБ) не грузим на старте у игроков
    // и не гидрируем компендиумы повторно на каждом входе ГМа: дозаливка нужна только активному ГМу
    // при первой установке или смене версии системы.
    if (g?.user?.isGM && (!g.users?.activeGM || g.users.activeGM === g.user)) {
      const curVer = String(g?.system?.version || "").trim();
      const seededVer = String(getSetting("customElitesSeedVersion", "") || "").trim();
      if (!curVer || seededVer !== curVer) {
        const runCustomEliteSeed = async () => {
          try {
            // Ждём завершения runStartupSync (если он запущен), чтобы не конкурировать за блокировки
            // компендиумов warhammer-dbc.traits / warhammer-dbc.talents и не тормозить первое открытие листа.
            const syncP = g?.warhammerDBC?._startupSyncDone;
            if (syncP && typeof syncP.then === "function") await syncP.catch(() => {});
            const [eliteGearMod, eliteArchetypesMod] = await Promise.all([
              _loadEliteGear(),
              import("../constants/elite-archetypes.mjs")
            ]);
            if (typeof eliteGearMod.registerCustomElites === "function") {
              eliteGearMod.registerCustomElites(eliteArchetypesMod);
            }
            if (typeof eliteGearMod.seedCustomElitesToCompendiums === "function") {
              const res = await eliteGearMod.seedCustomElitesToCompendiums();
              const packEntries = Object.values(res?.packs || {});
              const okToMark = Boolean(curVer) && !res?.skippedReason
                && packEntries.length > 0
                && packEntries.every(p => !p?.missing);
              if (okToMark && typeof g?.settings?.set === "function") {
                await g.settings.set(NS, "customElitesSeedVersion", curVer);
              }
            }
          } catch (err) {
            console.warn(`${NS} | Заливка кастомных элиток в компендиумы:`, err);
          }
        };
        setTimeout(() => { void runCustomEliteSeed(); }, 3500);
      }
    }
  }
  if (getSetting("autoAbsorbAblative", true) || getSetting("enableUndoDamage", true)) {
    registerAblativeHooks();
  }
  if (getSetting("enableTypedReactions", true)) {
    registerReactionHooks();
  }
  if (getSetting("enableTurnAutomation", true)) {
    registerTurnAutomation();
  }
  if (getSetting("enableChatActions", true)) {
    registerChatActions();
  }
  if (getSetting("enableHotbarMacros", true)) {
    registerHotbarMacros();
  }
  registerMinionCleanupHooks();
  registerKleppaVeilSense();

  console.log(`${NS} | Встроенная автоматизация Warhammer DBC инициализирована.`);
  return api;
}

if (typeof globalThis.Hooks?.once === "function") {
  globalThis.Hooks.once("init", () => {
    registerAutomationSettings();
  });

  globalThis.Hooks.once("setup", () => {
    setupAutomationProviders();
  });

  globalThis.Hooks.once("ready", () => {
    void initializeAutomation().catch(err => {
      console.error(`${NS} | Ошибка инициализации автоматизации:`, err);
    });
  });
}
