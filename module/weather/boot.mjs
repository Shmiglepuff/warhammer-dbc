// module/weather/boot.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Инициализация интегрированной системы погоды Warhammer DBC:
//   • Регистрация RegionBehavior `weatherShelter` («Укрытие от погоды»)
//   • Мировая опция `autoWeatherPenalties` и клиентский тумблер `clientWeatherFx`
//   • Подключение авто-штрафов погоды/ночи в TEST_MOD_PROVIDERS и ATTACK_CTX_PROVIDERS
//   • Хуки канваса и регионов для живого обновления частиц и вырезов укрытий
// ════════════════════════════════════════════════════════════════════════════

import { TEST_MOD_PROVIDERS, ATTACK_CTX_PROVIDERS } from "../constants/talent-mechanics.mjs";
import { readEnvForScene } from "../constants/scene-nexus.mjs";
import { sceneState } from "../nightlords/core.mjs";
import {
  SHELTER_BEHAVIOR_TYPE,
  collectWeatherTestMods,
  collectWeatherAttackMods
} from "../constants/weather-fx.mjs";
import {
  registerWeatherShelterBehavior,
  syncNativeWeatherSuppression
} from "./shelter-behavior.mjs";
import {
  refreshCanvasWeather,
  scheduleCanvasWeatherShelters,
  teardownCanvasWeather
} from "./renderer.mjs";

const SYS = "warhammer-dbc";
let _registered = false;

export function isWorldWeatherPenaltiesEnabled() {
  try {
    return Boolean(globalThis.game?.settings?.get?.(SYS, "autoWeatherPenalties"));
  } catch {
    return false;
  }
}

function _activeScene() {
  return globalThis.canvas?.scene ?? globalThis.game?.scenes?.viewed ?? globalThis.game?.scenes?.active ?? null;
}

function _weatherTestModProvider(actor, ctx) {
  const scene = _activeScene();
  if (!scene) return [];
  const env = readEnvForScene(scene);
  const lightKey = sceneState(scene)?.light || "normal";
  return collectWeatherTestMods(actor, ctx, {
    env,
    lightKey,
    scene,
    worldEnabled: isWorldWeatherPenaltiesEnabled()
  });
}

function _weatherAttackCtxProvider(actor, weapon, ctx, res) {
  const scene = _activeScene();
  if (!scene) return;
  const env = readEnvForScene(scene);
  const hits = collectWeatherAttackMods(actor, weapon, ctx, {
    env,
    scene,
    worldEnabled: isWorldWeatherPenaltiesEnabled()
  });
  if (hits.length) res.hit.push(...hits);
}

function _isOnCurrentScene(doc) {
  const curId = globalThis.canvas?.scene?.id;
  if (!curId || !doc) return false;
  const scId = doc.parent?.id || doc.scene?.id || doc.region?.parent?.id || "";
  return scId === curId;
}

export function registerWeatherSystem() {
  if (_registered) return;
  _registered = true;

  registerWeatherShelterBehavior();

  if (globalThis.game?.settings && !globalThis.game.settings.settings?.has?.(`${SYS}.autoWeatherPenalties`)) {
    globalThis.game.settings.register(SYS, "autoWeatherPenalties", {
      name: "Авто-штрафы от погоды и ночи",
      hint: "Автоматически добавляет игровые модификаторы от дождя, тумана, ветра, пепла, смога и темноты в тесты и атаки (отключается внутри регионов-укрытий).",
      scope: "world",
      config: true,
      type: Boolean,
      default: false,
      onChange: () => {
        try { globalThis.Hooks?.callAll?.("warhammerDbc.weatherPenaltiesChanged"); } catch { /* ignore */ }
      }
    });
  }

  if (globalThis.game?.settings && !globalThis.game.settings.settings?.has?.(`${SYS}.clientWeatherFx`)) {
    globalThis.game.settings.register(SYS, "clientWeatherFx", {
      name: "Погодные эффекты частиц на карте",
      hint: "Включает встроенные частицы погоды (дождь, туман, дым, снег, ветер, пепел) на канвасе этого компьютера.",
      scope: "client",
      config: true,
      type: Boolean,
      default: true,
      onChange: () => refreshCanvasWeather()
    });
  }

  if (!TEST_MOD_PROVIDERS.includes(_weatherTestModProvider)) {
    TEST_MOD_PROVIDERS.push(_weatherTestModProvider);
  }
  if (!ATTACK_CTX_PROVIDERS.includes(_weatherAttackCtxProvider)) {
    ATTACK_CTX_PROVIDERS.push(_weatherAttackCtxProvider);
  }

  const Hooks = globalThis.Hooks;
  if (!Hooks?.on) return;

  Hooks.on("canvasReady", () => refreshCanvasWeather());
  Hooks.on("canvasTearDown", () => teardownCanvasWeather());
  Hooks.on("warhammerDbc.sceneNexusRefresh", () => refreshCanvasWeather());
  Hooks.on("warhammerDbc.weatherShelterChanged", () => scheduleCanvasWeatherShelters());
  Hooks.on("warhammerDbc.weatherPenaltiesChanged", () => {
    import("../apps/environment.mjs").then(m => m.refreshEnvironment?.()).catch(() => {});
  });

  Hooks.on("updateScene", (scene) => {
    if (scene?.id && scene.id === globalThis.canvas?.scene?.id) refreshCanvasWeather();
  });

  const onRegionChange = (doc) => {
    if (!_isOnCurrentScene(doc)) return;
    scheduleCanvasWeatherShelters();
    import("../apps/environment.mjs").then(m => m.refreshEnvironment?.()).catch(() => {});
  };
  const onBehaviorChange = (doc, removed = false) => {
    if (!_isOnCurrentScene(doc)) return;
    if (doc?.type === SHELTER_BEHAVIOR_TYPE) {
      syncNativeWeatherSuppression(doc, { remove: removed });
    }
    scheduleCanvasWeatherShelters();
    import("../apps/environment.mjs").then(m => m.refreshEnvironment?.()).catch(() => {});
  };
  Hooks.on("createRegion", onRegionChange);
  Hooks.on("updateRegion", onRegionChange);
  Hooks.on("deleteRegion", onRegionChange);
  Hooks.on("drawRegion", (region) => {
    if (region?.document && _isOnCurrentScene(region.document)) scheduleCanvasWeatherShelters();
  });
  Hooks.on("refreshRegion", (region, flags) => {
    if (!region?.document || !_isOnCurrentScene(region.document)) return;
    if (!flags || flags.refreshGeometry || flags.refreshShapes || flags.refreshVisibility || flags.refreshState) {
      scheduleCanvasWeatherShelters();
    }
  });
  Hooks.on("createRegionBehavior", (doc) => onBehaviorChange(doc, false));
  Hooks.on("updateRegionBehavior", (doc) => onBehaviorChange(doc, false));
  Hooks.on("deleteRegionBehavior", (doc) => onBehaviorChange(doc, true));
}
