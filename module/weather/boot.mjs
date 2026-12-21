// module/weather/boot.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Инициализация интегрированной системы погоды Warhammer DBC:
//   • Регистрация RegionBehavior `weatherShelter` («Укрытие от погоды»)
//   • Мировая опция `autoWeatherPenalties` и клиентский тумблер `clientWeatherFx`
//   • Подключение авто-штрафов погоды/ночи в TEST_MOD_PROVIDERS и ATTACK_CTX_PROVIDERS
//   • Хуки канваса и регионов для живого обновления частиц и вырезов укрытий
// ════════════════════════════════════════════════════════════════════════════

import { TEST_MOD_PROVIDERS, ATTACK_CTX_PROVIDERS } from "../constants/talent-mechanics.mjs";
import { normalizeWeathers } from "../constants/environment.mjs";
import { readEnvForScene, resolveEnvContainer, envSceneHasOverride } from "../constants/scene-nexus.mjs";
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
import { registerTacticalRegionBehaviors } from "../regions/tactical-regions.mjs";
import {
  refreshCanvasWeather,
  clearCanvasWeatherPreview,
  refreshCanvasWeatherShelters,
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

/**
 * Быстро обновляет окружение/погоду активной сцены (используется из Пульта ГМа и Палитры).
 * Если сцена в группе Нексуса без override — мягко создаёт override сцены на базе унаследованного env.
 */
export async function patchSceneWeatherEnv(scene, patch = {}) {
  const sc = scene || _activeScene();
  if (!sc || !globalThis.game?.user?.isGM) return null;
  const c = resolveEnvContainer(sc, "scene", null);
  const base = envSceneHasOverride(sc) ? c.read() : readEnvForScene(sc);
  const next = { ...base, ...patch };
  if (Array.isArray(patch.weathers)) {
    next.weathers = normalizeWeathers(patch.weathers, patch.weather || base?.weather || "clear");
    next.weather = next.weathers[0] || "clear";
  } else if (patch.weather !== undefined) {
    next.weathers = normalizeWeathers([patch.weather], patch.weather);
    next.weather = next.weathers[0] || "clear";
  }
  if (patch.fx && typeof patch.fx === "object") {
    next.fx = { ...(base?.fx || {}), ...patch.fx };
  }
  await c.write(next);
  clearCanvasWeatherPreview();
  // c.write(next) уже запускает updateScene → scheduleRefreshCanvasWeather() (коалесцируется в 1 кадр).
  scheduleRefreshCanvasWeather();
  try { globalThis.Hooks?.callAll?.("warhammerDbc.sceneNexusRefresh"); } catch { /* ignore */ }
  return next;
}

/**
 * Добавляет поведение «Укрытие от погоды» выделенному региону или создаёт новый регион-укрытие в центре обзора.
 */
export async function createOrAttachShelterRegion(scene, { openSheet = true } = {}) {
  const sc = scene || _activeScene();
  if (!sc) {
    globalThis.ui?.notifications?.warn?.("Нет активной сцены.");
    return null;
  }
  if (!globalThis.game?.user?.isGM) return null;

  const selected = globalThis.canvas?.regions?.controlled?.[0]?.document || null;
  if (selected) {
    const already = [...(selected.behaviors || [])].some(b => !b.disabled && b.type === SHELTER_BEHAVIOR_TYPE);
    if (already) {
      globalThis.ui?.notifications?.info?.(`У региона «${selected.name}» уже есть укрытие от погоды.`);
      return selected;
    }
    await selected.createEmbeddedDocuments("RegionBehavior", [{
      name: "Укрытие от погоды",
      type: SHELTER_BEHAVIOR_TYPE,
      system: { suppressVisual: true, suppressPenalties: true, suppressDarkness: false, radShield: 0 }
    }]);
    refreshCanvasWeatherShelters();
    globalThis.ui?.notifications?.info?.(`К региону «${selected.name}» добавлено укрытие от погоды.`);
    return selected;
  }

  const gs = Number(sc.grid?.size) || 100;
  const cx = Math.round(globalThis.canvas?.stage?.pivot?.x ?? ((sc.dimensions?.sceneX || 0) + (sc.dimensions?.sceneWidth || 2000) / 2));
  const cy = Math.round(globalThis.canvas?.stage?.pivot?.y ?? ((sc.dimensions?.sceneY || 0) + (sc.dimensions?.sceneHeight || 2000) / 2));
  const w = gs * 4, h = gs * 4;
  const [created] = await sc.createEmbeddedDocuments("Region", [{
    name: "Укрытие (помещение)",
    color: "#4da870",
    shapes: [{ type: "rectangle", x: Math.round(cx - w / 2), y: Math.round(cy - h / 2), width: w, height: h }],
    behaviors: [{
      name: "Укрытие от погоды",
      type: SHELTER_BEHAVIOR_TYPE,
      system: { suppressVisual: true, suppressPenalties: true, suppressDarkness: false, radShield: 0 }
    }]
  }]);
  refreshCanvasWeatherShelters();
  try { globalThis.ui?.controls?.activate?.({ control: "regions" }); } catch { /* ignore */ }
  if (openSheet) created?.sheet?.render?.(true);
  globalThis.ui?.notifications?.info?.("Создан регион-укрытие — подгоните контур на слое Регионов.");
  return created || null;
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
  // Для RegionBehavior: doc.parent — это RegionDocument, а не Scene; проверяем scene/region.parent первыми.
  const scId = doc.scene?.id
    || doc.region?.parent?.id
    || (doc.parent?.documentName === "Scene" ? doc.parent.id : doc.parent?.parent?.id)
    || "";
  return scId === curId;
}

let _weatherRefreshRaf = 0;
function scheduleRefreshCanvasWeather() {
  if (typeof requestAnimationFrame !== "function") {
    refreshCanvasWeather();
    return;
  }
  if (_weatherRefreshRaf) return;
  _weatherRefreshRaf = requestAnimationFrame(() => {
    _weatherRefreshRaf = 0;
    refreshCanvasWeather();
  });
}

function _regionHasWeatherShelter(regionDoc) {
  if (!regionDoc?.behaviors) return false;
  for (const b of regionDoc.behaviors) {
    if (b?.type === SHELTER_BEHAVIOR_TYPE || b?.type === "suppressWeather") return true;
  }
  return false;
}

export function registerWeatherSystem() {
  if (_registered) return;
  _registered = true;

  registerWeatherShelterBehavior();
  registerTacticalRegionBehaviors();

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
  Hooks.on("canvasTearDown", () => {
    if (_weatherRefreshRaf && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(_weatherRefreshRaf);
      _weatherRefreshRaf = 0;
    }
    teardownCanvasWeather();
  });
  Hooks.on("warhammerDbc.sceneNexusRefresh", () => scheduleRefreshCanvasWeather());
  Hooks.on("warhammerDbc.weatherShelterChanged", () => scheduleCanvasWeatherShelters());
  Hooks.on("warhammerDbc.weatherPenaltiesChanged", () => {
    import("../apps/environment.mjs").then(m => m.refreshEnvironment?.()).catch(() => {});
  });

  Hooks.on("updateScene", (scene, change) => {
    if (!scene?.id || scene.id !== globalThis.canvas?.scene?.id) return;
    if (change && typeof change === "object") {
      const relevant = Boolean(
        change.flags?.["warhammer-dbc"]
        || "weather" in change
        || "width" in change
        || "height" in change
        || "padding" in change
        || "grid" in change
      );
      if (!relevant) return;
    }
    scheduleRefreshCanvasWeather();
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
    if (region?.document && _isOnCurrentScene(region.document) && _regionHasWeatherShelter(region.document)) {
      scheduleCanvasWeatherShelters();
    }
  });
  Hooks.on("refreshRegion", (region, flags) => {
    if (!region?.document || !_isOnCurrentScene(region.document) || !_regionHasWeatherShelter(region.document)) return;
    if (!flags || flags.refreshGeometry || flags.refreshShapes || flags.refreshVisibility || flags.refreshState) {
      scheduleCanvasWeatherShelters();
    }
  });
  Hooks.on("createRegionBehavior", (doc) => onBehaviorChange(doc, false));
  Hooks.on("updateRegionBehavior", (doc) => onBehaviorChange(doc, false));
  Hooks.on("deleteRegionBehavior", (doc) => onBehaviorChange(doc, true));
}
