// ════════════════════════════════════════════════════════════════════════
//  Окружающая Среда — окно ГМа (когитаторный стиль) + экранный виджет.
//  • Окно: левое меню-категории (Погода/Температура/Гравитация/Радиация),
//    справа — редактор с живым предпросмотром механики (корбук 483-484).
//    Только ГМ. Правки авто-сохраняются во флаг текущей сцены.
//  • Виджет: в левом-нижнем углу (справа от списка игроков) — видят ВСЕ.
// ════════════════════════════════════════════════════════════════════════

import {
  WEATHER, WEATHER_GROUPS, RAD_TABLE, RAD_PROTECTION, envView, defaultEnv, toggleWeatherKey
} from "../constants/environment.mjs";
import {
  WEATHER_FX_TYPES, WEATHER_FX_LAYERS, WEATHER_FX_MAP,
  defaultWeatherFx, isWeatherPenaltiesEnabled,
  listSceneShelterRegions, weatherPenaltySummary
} from "../constants/weather-fx.mjs";
import { sceneState } from "../nightlords/core.mjs";
import { isWorldWeatherPenaltiesEnabled, createOrAttachShelterRegion } from "../weather/boot.mjs";
import {
  refreshCanvasWeather,
  previewCanvasWeather,
  clearCanvasWeatherPreview
} from "../weather/renderer.mjs";
import {
  resolveEnvContainer, readEnvForScene, primaryGroupForScene, primarySubgroupForScene,
  getGroup, getSubgroup, envSceneHasOverride, envSubgroupHasOverride, isNexusSubgroupControlsOn
} from "../constants/scene-nexus.mjs";
import { esc } from "../helpers/html.mjs";
import { WhAppBase } from "../sheets/v2/legacy-app.mjs";

function currentScene() { return canvas?.scene ?? game.scenes?.current ?? null; }

const CATS = [
  { key: "weather", label: "Обстановка",   icon: "fa-cloud-sun" },
  { key: "temp",    label: "Температура",  icon: "fa-temperature-half" },
  { key: "gravity", label: "Гравитация",   icon: "fa-weight-hanging" },
  { key: "rad",     label: "Радиация",     icon: "fa-radiation" }
];
// Иконки FontAwesome и тип живого эффекта карточки для каждой обстановки.
const WX = {
  clear: ["fa-sun", "sun"], clouds: ["fa-cloud", "clouds"], rain: ["fa-cloud-showers-heavy", "rain"], storm: ["fa-cloud-bolt", "storm"],
  snow: ["fa-snowflake", "snow"], fog: ["fa-smog", "fog"], wind: ["fa-wind", "wind"], heat: ["fa-fire", "heat"],
  ash: ["fa-volcano", "ash"], acid: ["fa-biohazard", "acid"], toxic: ["fa-industry", "toxic"], radstorm: ["fa-radiation", "rad"],
  shipnorm: ["fa-shuttle-space", "ship"], materium: ["fa-star", "stars"], orbit: ["fa-satellite", "orbit"], void: ["fa-moon", "stars"],
  translation: ["fa-hurricane", "warp"], warp: ["fa-circle-notch", "warp"], warpstorm: ["fa-tornado", "warpstorm"],
  gellar: ["fa-bolt", "gellar"], breach: ["fa-wind", "breach"]
};
const wxIcon = k => (WX[k] || WX.clear)[0];
const wxFx = k => (WX[k] || WX.clear)[1];

const CORE_WEATHER_KEYS = new Set(["clear", "clouds", "rain", "storm", "snow", "fog", "wind", "ash"]);

export class EnvironmentApp extends WhAppBase {
  static get defaultOptions() {
    return foundry.utils.mergeObject(super.defaultOptions, {
      id: "wh-environment",
      classes: ["warhammer-dbc", "wh-holo", "wh-environment"],
      title: "Окружающая Среда",
      template: "systems/warhammer-dbc/templates/apps/environment.hbs",
      width: 720, height: 495, resizable: true
    });
  }

  constructor(...args) { super(...args); this._uiState = { cat: "weather", target: null, scope: null, folds: {} }; }

  getData() {
    const isGM  = game.user.isGM;
    const scene = currentScene();
    const scope = this._uiState.scope || null;
    const subFound = scope?.groupId
      ? (scope.subId ? getSubgroup(scope.groupId, scope.subId) : null)
      : (scene ? primarySubgroupForScene(scene.id) : null);
    const group = (scope?.groupId ? getGroup(scope.groupId) : null)
      || subFound?.group
      || (scene ? primaryGroupForScene(scene.id) : null);
    const inGroup = !!group;
    const inSubgroup = !!subFound && isNexusSubgroupControlsOn();
    const hasSceneOverride = envSceneHasOverride(scene);
    const hasSubOverride = subFound ? envSubgroupHasOverride(subFound.group.id, subFound.subgroup.id) : false;
    // Область правки: по умолчанию — явный target → override сцены → override подгруппы → группа → сцена.
    if (this._uiState.target == null) {
      this._uiState.target = hasSceneOverride ? "scene"
        : (inSubgroup && hasSubOverride ? "subgroup" : (inGroup ? "group" : "scene"));
    }
    if (this._uiState.target === "subgroup" && !inSubgroup) this._uiState.target = inGroup ? "group" : "scene";
    if (this._uiState.target === "group" && !inGroup) this._uiState.target = "scene";
    const target = this._uiState.target;
    const hasOverride = target === "scene" ? hasSceneOverride : (target === "subgroup" ? hasSubOverride : false);
    const containerOpts = scope?.groupId ? scope : (subFound ? { groupId: subFound.group.id, subId: subFound.subgroup.id } : (group ? { groupId: group.id } : null));
    // Для показа: если правим сцену без override — показываем унаследованное.
    const shown = (target === "scene" && !hasSceneOverride)
      ? readEnvForScene(scene)
      : resolveEnvContainer(scene, target, containerOpts).read();
    const v = envView(shown);
    const fx = v.fx;
    const fxRaw = fx.raw;
    const worldPenOn = isWorldWeatherPenaltiesEnabled();
    const penActive = isWeatherPenaltiesEnabled(v.raw, worldPenOn);
    const lightKey = scene ? (sceneState(scene)?.light || "normal") : "normal";
    const penSummary = weatherPenaltySummary(v.raw, lightKey);
    const shelters = scene ? listSceneShelterRegions(scene).map(s => ({
      id: s.id,
      name: s.name,
      suppressVisual: s.suppressVisual,
      suppressPenalties: s.suppressPenalties,
      suppressDarkness: s.suppressDarkness,
      radShield: s.radShield
    })) : [];
    const autoPreset = WEATHER_FX_MAP[fx.autoType] || WEATHER_FX_MAP.none;
    const fxAutoLabel = (fx.layers?.length > 1)
      ? fx.layers.map(l => l.label).join(" + ")
      : autoPreset.label;
    const activeWeatherSet = new Set(v.weather.custom ? [] : (v.weather.keys || [v.weather.key]));
    const allPlanet = WEATHER.filter(w => w.grp === "planet").map(w => ({ ...w, fa: wxIcon(w.key), selected: activeWeatherSet.has(w.key) }));
    const coreWeather = allPlanet.filter(w => CORE_WEATHER_KEYS.has(w.key));
    const extraPlanetWeather = allPlanet.filter(w => !CORE_WEATHER_KEYS.has(w.key));
    const voidWeather = WEATHER.filter(w => w.grp === "void").map(w => ({ ...w, fa: wxIcon(w.key), selected: activeWeatherSet.has(w.key) }));
    const activeWeatherChips = (v.weather.items || [])
      .filter(it => it.key !== "clear")
      .map(it => ({ ...it, fa: wxIcon(it.key) }));
    const folds = this._uiState.folds || {};
    const isExtraActive = Boolean(v.weather.custom)
      || (v.weather.items || []).some(it => it.grp === "void" || !CORE_WEATHER_KEYS.has(it.key));
    const foldMoreWeatherOpen = folds.moreWeather ?? isExtraActive;
    const foldSlidersOpen = folds.fxSliders ?? false;
    const foldSheltersOpen = folds.shelters ?? false;
    const foldPenaltiesOpen = folds.penalties ?? false;
    const foldNoteOpen = folds.note ?? Boolean(v.note);
    const radShelters = shelters.filter(s => s.radShield > 0);
    const fxLayerAutoShort = fx.preset.layer === "belowTokens" ? "Под ток." : fx.preset.layer === "belowAssets" ? "Под асс." : "Поверх";
    const penBrief = penSummary.items.slice(0, 2).map(i => `${i.label.split(":")[0]} ${i.signed}`).join(", ")
      + (penSummary.items.length > 2 ? ` +${penSummary.items.length - 2}` : "");
    const shelterBrief = shelters.slice(0, 2).map(s => s.name).join(", ")
      + (shelters.length > 2 ? ` +${shelters.length - 2}` : "");
    const scopeTip = target === "group"
      ? `Общее окружение группы «${group?.name || ""}»`
      : (target === "subgroup"
        ? `Окружение подгруппы «${subFound?.subgroup?.name || ""}»`
        : `Переопределение только сцены «${scene?.name || ""}»`);

    return {
      isGM,
      sceneName: scene?.name || "— нет активной сцены —",
      inGroup, groupName: group?.name || "",
      inSubgroup, subgroupName: subFound?.subgroup?.name || "",
      target,
      scopeTip,
      isTargetGroup: target === "group",
      isTargetSubgroup: target === "subgroup",
      isTargetScene: target === "scene",
      hasOverride,
      hasSceneOverride,
      hasSubOverride,
      cat: this._uiState.cat,
      cats: CATS.map(c => ({ ...c, active: c.key === this._uiState.cat })),
      isWeather: this._uiState.cat === "weather",
      isTemp:    this._uiState.cat === "temp",
      isGravity: this._uiState.cat === "gravity",
      isRad:     this._uiState.cat === "rad",
      env: v,
      fx,
      fxAutoLabel,
      fxIsAutoType: fxRaw.type === "auto",
      fxLayerCount: fx.layers?.length || 0,
      fxHasCustomColor: Boolean(fxRaw.color),
      fxDensityPct: Math.round(fx.densityMult * 100),
      fxOpacityPct: Math.round(fx.opacity * 100),
      fxTypes: WEATHER_FX_TYPES.map(t => ({ ...t, selected: fxRaw.type === t.key })),
      fxLayers: [
        { key: "auto", short: `Авто (${fxLayerAutoShort})`, selected: fxRaw.layer === "auto" },
        ...WEATHER_FX_LAYERS.map(l => ({ ...l, selected: fxRaw.layer === l.key }))
      ],
      worldPenOn,
      penActive,
      penModeInherit: v.penaltiesEnabled === null,
      penModeOn: v.penaltiesEnabled === true,
      penModeOff: v.penaltiesEnabled === false,
      penSummary,
      penBrief,
      shelters,
      shelterBrief,
      radShelters,
      hasScene: Boolean(scene),
      coreWeather,
      extraPlanetWeather,
      voidWeather,
      activeWeatherChips,
      hasMultiWeather: activeWeatherChips.length > 1,
      foldMoreWeatherOpen,
      foldSlidersOpen,
      foldSheltersOpen,
      foldPenaltiesOpen,
      foldNoteOpen,
      weatherGroups: WEATHER_GROUPS.map(g => ({
        label: g.label,
        items: WEATHER.filter(w => w.grp === g.grp).map(w => ({ ...w, fa: wxIcon(w.key), selected: activeWeatherSet.has(w.key) }))
      })),
      wxIcon: wxIcon(v.weather.key), wxFx: wxFx(v.weather.key),
      // Приборы: термометр −50…+70 °C, гравиметр 0…3 G, счётчик 0…10.
      tempPct: Math.max(0, Math.min(100, ((Number(v.temp.value) || 0) + 50) / 120 * 100)).toFixed(1),
      gravPct: Math.max(0, Math.min(100, (Number(v.raw.gravity) || 0) / 3 * 100)).toFixed(1),
      radPct: Math.max(0, Math.min(100, (Number(v.rad.value) || 0) * 10)).toFixed(0),
      radBeat: (2.2 - Math.min(10, Number(v.rad.value) || 0) * 0.19).toFixed(2),
      weatherCustom: v.weather.custom ? v.raw.weatherText : "",
      gravPresets: [0, 0.2, 0.5, 0.8, 1, 1.5, 2, 3].map(g => ({ g, selected: Number(v.raw.gravity) === g })),
      radLevels: [0, ...RAD_TABLE.map(r => r.lvl)].map(l => ({ l, selected: v.rad.value === l })),
      radTable: RAD_TABLE,
      radProtection: RAD_PROTECTION,
      note: v.note
    };
  }

  async _patch(patch) {
    const scene = currentScene();
    const scope = this._uiState.scope || null;
    if (!scene && !scope?.groupId) { ui.notifications?.warn("Окружение: нет активной сцены."); return; }
    try {
      const c = resolveEnvContainer(scene, this._uiState.target, scope);
      // Первое сохранение override сцены или подгруппы — засеять текущим эффективным окружением.
      const base = (this._uiState.target === "scene" && !envSceneHasOverride(scene))
        ? readEnvForScene(scene)
        : c.read();
      await c.write({ ...base, ...patch });
      clearCanvasWeatherPreview();
      refreshCanvasWeather();
      if (this.rendered) this.render(false);
    } catch (err) {
      console.error("warhammer-dbc | EnvironmentApp _patch:", err);
      ui.notifications?.error(`Окружение: не удалось сохранить изменения — ${err?.message || err}`);
    }
  }

  activateListeners(html) {
    super.activateListeners(html);
    const el = html[0] ?? html;

    // Категории (приборная полоса)
    el.querySelectorAll("[data-cat]").forEach(b => b.addEventListener("click", () => { this._uiState.cat = b.dataset.cat; this.render(false); }));
    // Сохраняем состояние раскрытия <details> между перерисовками
    el.querySelectorAll("details[data-fold]").forEach(d => d.addEventListener("toggle", () => {
      this._uiState.folds ||= {};
      this._uiState.folds[d.dataset.fold] = d.open;
    }));

    if (!game.user.isGM) return;   // редактирование — только ГМ

    // Область правки: Группа / Сцена
    el.querySelectorAll("[data-target]").forEach(b => b.addEventListener("click", () => { this._uiState.target = b.dataset.target; this.render(false); }));
    // Убрать переопределение сцены или подгруппы → вернуться к родительскому уровню
    el.querySelector("[data-act=clearOverride]")?.addEventListener("click", async () => {
      const scene = currentScene();
      const scope = this._uiState.scope || null;
      if (!scene && !scope?.groupId) return;
      try {
        const tgt = this._uiState.target === "subgroup" ? "subgroup" : "scene";
        await resolveEnvContainer(scene, tgt, scope).clear?.();
        this._uiState.target = "group";
        if (this.rendered) this.render(false);
      } catch (err) {
        console.error("warhammer-dbc | EnvironmentApp clearOverride:", err);
        ui.notifications?.error(`Окружение: не удалось сбросить переопределение — ${err?.message || err}`);
      }
    });

    // Погода (поддержка мульти-выбора: повторный клик снимает, «Ясно» сбрасывает всё)
    el.querySelectorAll("[data-weather]").forEach(b => b.addEventListener("click", () => {
      const cur = readCurEnv();
      const weathers = toggleWeatherKey(cur, b.dataset.weather);
      this._patch({ weathers, weather: weathers[0] || "clear", weatherText: "" });
    }));
    el.querySelectorAll("[data-weather-rm]").forEach(b => b.addEventListener("click", () => {
      const cur = readCurEnv();
      const weathers = toggleWeatherKey(cur, b.dataset.weatherRm);
      this._patch({ weathers, weather: weathers[0] || "clear", weatherText: "" });
    }));
    el.querySelector("[name=weatherText]")?.addEventListener("change", e => this._patch({ weatherText: e.target.value.trim() }));

    // Гибкие настройки погодных частиц на карте (с живым предпросмотром 60 FPS при перетаскивании)
    const readCurEnv = () => {
      const scene = currentScene();
      const scope = this._uiState.scope || null;
      if (!scene && !scope?.groupId) return null;
      return (this._uiState.target === "scene" && !envSceneHasOverride(scene))
        ? readEnvForScene(scene)
        : resolveEnvContainer(scene, this._uiState.target, scope).read();
    };
    const patchFx = (fxPatch) => {
      const cur = readCurEnv();
      if (!cur) return;
      return this._patch({ fx: { ...(cur?.fx || defaultWeatherFx()), ...fxPatch } });
    };
    const previewFx = (fxPatch) => {
      const cur = readCurEnv();
      if (!cur) return;
      previewCanvasWeather({ ...cur, fx: { ...(cur?.fx || defaultWeatherFx()), ...fxPatch } });
    };
    el.querySelector("[name=fxEnabled]")?.addEventListener("change", e => patchFx({ enabled: Boolean(e.target.checked) }));
    el.querySelector("[name=fxType]")?.addEventListener("change", e => patchFx({ type: e.target.value || "auto" }));
    el.querySelectorAll("[data-fx-layer]").forEach(b => b.addEventListener("click", () => patchFx({ layer: b.dataset.fxLayer || "auto" })));
    for (const [name, key, isInt] of [
      ["fxDensity", "density", false],
      ["fxLifetime", "lifetime", false],
      ["fxSpeed", "speed", false],
      ["fxSize", "size", false],
      ["fxOpacity", "opacity", false],
      ["fxAngle", "angle", true]
    ]) {
      const inp = el.querySelector(`[name=${name}]`);
      if (!inp) continue;
      const outEl = el.querySelector(`[data-fx-out=${key}]`);
      inp.addEventListener("input", () => {
        const v = Number(inp.value);
        if (outEl) {
          if (key === "density" || key === "opacity") outEl.textContent = `${Math.round(v * 100)}%`;
          else if (key === "angle") outEl.textContent = `${Math.round(v)}°`;
          else outEl.textContent = `×${v.toFixed(1)}`;
        }
        previewFx({ [key]: isInt ? Math.round(v) : v });
      });
      inp.addEventListener("change", () => {
        const v = Number(inp.value);
        patchFx({ [key]: isInt ? Math.round(v) : v });
      });
    }
    const colorInp = el.querySelector("[name=fxColor]");
    colorInp?.addEventListener("input", e => previewFx({ color: e.target.value || "" }));
    colorInp?.addEventListener("change", e => patchFx({ color: e.target.value || "" }));
    el.querySelector("[data-act=resetFxColor]")?.addEventListener("click", () => patchFx({ color: "" }));
    el.querySelector("[data-act=resetFx]")?.addEventListener("click", () => this._patch({ fx: defaultWeatherFx() }));

    // Авто-штрафы от погоды и ночи (переопределение сцены + глобальный тумблер мира)
    el.querySelectorAll("[data-pen-mode]").forEach(b => b.addEventListener("click", () => {
      const m = b.dataset.penMode;
      this._patch({ penaltiesEnabled: m === "on" ? true : (m === "off" ? false : null) });
    }));
    el.querySelector("[data-act=toggleWorldPenalties]")?.addEventListener("click", async () => {
      try {
        await game.settings.set("warhammer-dbc", "autoWeatherPenalties", !isWorldWeatherPenaltiesEnabled());
        if (this.rendered) this.render(false);
      } catch (err) { console.warn("warhammer-dbc | toggleWorldPenalties:", err); }
    });

    // Регионы-укрытия на сцене
    el.querySelector("[data-act=openRegionsLayer]")?.addEventListener("click", () => {
      try { ui.controls?.activate?.({ control: "regions" }); } catch { /* ignore */ }
    });
    el.querySelector("[data-act=createShelterRegion]")?.addEventListener("click", async () => {
      try {
        await createOrAttachShelterRegion(currentScene(), { openSheet: true });
        if (this.rendered) this.render(false);
      } catch (err) {
        console.error("warhammer-dbc | createShelterRegion:", err);
        ui.notifications?.error?.(`Не удалось создать регион-укрытие: ${err?.message || err}`);
      }
    });
    el.querySelectorAll("[data-open-region]").forEach(b => b.addEventListener("click", () => {
      const reg = currentScene()?.regions?.get?.(b.dataset.openRegion);
      reg?.sheet?.render?.(true);
    }));

    // Температура
    const tempIn = el.querySelector("[name=temp]");
    tempIn?.addEventListener("change", e => this._patch({ temp: Math.round(Number(e.target.value) || 0) }));
    el.querySelector("[name=tempRange]")?.addEventListener("input", e => { if (tempIn) tempIn.value = e.target.value; });
    el.querySelector("[name=tempRange]")?.addEventListener("change", e => this._patch({ temp: Math.round(Number(e.target.value) || 0) }));
    el.querySelectorAll("[data-tempstep]").forEach(b => b.addEventListener("click", () => {
      const scene = currentScene();
      const scope = this._uiState.scope || null;
      if (!scene && !scope?.groupId) return;
      const cur = (this._uiState.target === "scene" && !envSceneHasOverride(scene))
        ? readEnvForScene(scene)
        : resolveEnvContainer(scene, this._uiState.target, scope).read();
      this._patch({ temp: Math.round((Number(cur?.temp) || 0) + Number(b.dataset.tempstep)) });
    }));

    // Гравитация
    el.querySelector("[name=gravity]")?.addEventListener("change", e => this._patch({ gravity: Math.max(0, Number(e.target.value) || 0) }));
    el.querySelectorAll("[data-grav]").forEach(b => b.addEventListener("click", () => this._patch({ gravity: Number(b.dataset.grav) })));

    // Радиация
    el.querySelectorAll("[data-rad]").forEach(b => b.addEventListener("click", () => this._patch({ rad: Number(b.dataset.rad) })));
    el.querySelector("[name=radRange]")?.addEventListener("change", e => this._patch({ rad: Number(e.target.value) || 0 }));

    // Заметка ГМа (видна игрокам в виджете)
    el.querySelector("[name=note]")?.addEventListener("change", e => this._patch({ note: e.target.value.trim() }));

    // Сброс к норме
    el.querySelector("[data-act=reset]")?.addEventListener("click", () => this._patch(defaultEnv()));
  }

  async close(options) {
    clearCanvasWeatherPreview();
    _instance = null;
    return super.close(options);
  }
}

let _instance = null;
export function openEnvironment(opts = null) {
  if (!game.user.isGM) { ui.notifications?.info("Окружающая среда настраивается Мастером."); return null; }
  if (!_instance) _instance = new EnvironmentApp();
  if (opts && typeof opts === "object") {
    _instance._uiState.scope = opts.groupId ? { groupId: opts.groupId, subId: opts.subId || "" } : null;
    _instance._uiState.target = opts.target || (opts.subId ? "subgroup" : opts.groupId ? "group" : null);
  } else {
    _instance._uiState.scope = null;
    _instance._uiState.target = null;
  }
  _instance.render(true);
  return _instance;
}
export function refreshEnvironment() { if (_instance?.rendered) _instance.render(false); }

// ══════════════════════════ ЭКРАННЫЙ ВИДЖЕТ ════════════════════════════════
// Постоянная панель в левом-нижнем углу (справа от списка игроков) — для ВСЕХ.
function _widgetHTML(v) {
  const rows = [];
  rows.push(`<div class="wh-env-w-row" style="--c:${v.weather.tone}">
    <span class="wh-env-w-ic">${v.weather.icon}</span>
    <span class="wh-env-w-k">${esc(v.weather.rowLabel)}</span>
    <span class="wh-env-w-v">${esc(v.weather.label)}</span>
  </div>`);
  const tSign = v.temp.testSigned ? `T${v.temp.testSigned}` : "";
  rows.push(`<div class="wh-env-w-row" style="--c:${v.temp.tone}">
    <span class="wh-env-w-ic">🌡</span>
    <span class="wh-env-w-k">Температура</span>
    <span class="wh-env-w-v">${v.temp.value}°C${tSign ? ` <b class="wh-env-w-t">${tSign}</b>` : ""}</span>
  </div>`);
  rows.push(`<div class="wh-env-w-row" style="--c:${v.gravity.tone}">
    <span class="wh-env-w-ic">🪐</span>
    <span class="wh-env-w-k">Гравитация</span>
    <span class="wh-env-w-v">${v.gravity.kind === "zero" ? "0G" : Number(v.gravity.value).toFixed(1) + "G"}</span>
  </div>`);
  const radCls = v.rad.active ? " danger" : "";
  rows.push(`<div class="wh-env-w-row${radCls}" style="--c:${v.rad.tone}">
    <span class="wh-env-w-ic">☢</span>
    <span class="wh-env-w-k">Радиация</span>
    <span class="wh-env-w-v">${v.rad.active ? `ур. ${v.rad.value}` : "норма"}</span>
  </div>`);
  const note = v.note ? `<div class="wh-env-w-note">${esc(v.note)}</div>` : "";
  return `<div class="wh-env-w-head"><span class="wh-env-w-led"></span><span class="wh-env-w-title">ОКРУЖЕНИЕ</span><span class="wh-env-w-collapse" data-tooltip="Свернуть/развернуть">▾</span></div>
    <div class="wh-env-w-body">${rows.join("")}</div>${note}`;
}

// Восстанавливает позицию из localStorage или ставит дефолт правее списка игроков.
function _applyEnvPos(el) {
  let pos = null;
  try { pos = JSON.parse(localStorage.getItem("wh-env-pos") || "null"); } catch (e) {}
  if (pos && Number.isFinite(pos.left) && Number.isFinite(pos.top)) {
    el.style.left = `${pos.left}px`; el.style.top = `${pos.top}px`;
  } else {
    // Дефолт: правее списка игроков и выше нижнего HUD (можно перетащить).
    el.style.left = "232px";
    el.style.top  = `${Math.max(10, (window.innerHeight || 800) - 340)}px`;
  }
  el.style.right = "auto"; el.style.bottom = "auto";
}

// Перетаскивание за шапку (позиция сохраняется на клиенте; движение через GPU translate3d).
function _wireEnvDrag(el) {
  const head = el.querySelector(".wh-env-w-head");
  if (!head) return;
  head.addEventListener("mousedown", ev => {
    if (ev.target.closest(".wh-env-w-collapse")) return;   // клик по «свернуть» — не тащим
    ev.preventDefault();
    el._endDrag?.();
    const r = el.getBoundingClientRect();
    const startLeft = r.left, startTop = r.top;
    const startX = ev.clientX, startY = ev.clientY;
    let dx = 0, dy = 0, raf = 0, ended = false;
    el.classList.add("dragging");
    const move = e => {
      if (!el.isConnected) { up(); return; }
      const left = Math.max(0, Math.min(window.innerWidth  - 40, startLeft + (e.clientX - startX)));
      const top  = Math.max(0, Math.min(window.innerHeight - 24, startTop  + (e.clientY - startY)));
      dx = Math.round(left - startLeft);
      dy = Math.round(top - startTop);
      if (!raf) raf = requestAnimationFrame(() => {
        raf = 0;
        if (!el.isConnected) return;
        el.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
      });
    };
    const up = () => {
      if (ended) return;
      ended = true;
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      document.removeEventListener("mousemove", move);
      document.removeEventListener("mouseup", up);
      window.removeEventListener("blur", up);
      window.removeEventListener("pointercancel", up);
      if (el._endDrag === up) el._endDrag = null;
      if (!el.isConnected) return;
      el.classList.remove("dragging");
      el.style.transform = "";
      const finalLeft = startLeft + dx, finalTop = startTop + dy;
      el.style.left = `${finalLeft}px`; el.style.top = `${finalTop}px`;
      el.style.right = "auto"; el.style.bottom = "auto";
      try { localStorage.setItem("wh-env-pos", JSON.stringify({ left: finalLeft, top: finalTop })); } catch (e) {}
    };
    el._endDrag = up;
    document.addEventListener("mousemove", move, { passive: true });
    document.addEventListener("mouseup", up);
    window.addEventListener("blur", up);
    window.addEventListener("pointercancel", up);
  });
}

export function refreshEnvWidget() {
  try {
    const scene = currentScene();
    let el = document.getElementById("wh-env-widget");
    if (!scene) { el?._endDrag?.(); el?.remove(); return; }
    const fresh = !el;
    if (!el) {
      el = document.createElement("div");
      el.id = "wh-env-widget";
      document.body.appendChild(el);
      try { if (localStorage.getItem("wh-env-collapsed") === "1") el.classList.add("collapsed"); } catch (e) {}
    }
    el._endDrag?.();
    el.classList.toggle("gm", game.user.isGM);
    el.innerHTML = _widgetHTML(envView(readEnvForScene(scene)));
    if (fresh) _applyEnvPos(el);
    _wireEnvDrag(el);
    // Свернуть/развернуть.
    el.querySelector(".wh-env-w-collapse")?.addEventListener("click", ev => {
      ev.stopPropagation();
      const c = el.classList.toggle("collapsed");
      try { localStorage.setItem("wh-env-collapsed", c ? "1" : "0"); } catch (e) {}
    });
    // Клик по телу открывает окно (только ГМ).
    el.querySelector(".wh-env-w-body")?.addEventListener("click", () => { if (game.user.isGM) openEnvironment(); });
  } catch (e) { console.warn("warhammer-dbc | env widget", e); }
  // Встроенная в HUD сводка окружения перерисовывается по этому событию.
  try { document.dispatchEvent(new CustomEvent("wh-env-changed")); } catch (e) { /* нет DOM */ }
}
