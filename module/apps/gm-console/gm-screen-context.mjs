// module/apps/gm-console/gm-screen-context.mjs
// Подготовка контекста (_prepareContext) и DOM-слушателей (_onRender) для Ширмы Ведущего.

import { sceneVeilTotal } from "../../helpers/veil-state.mjs";
import { LIGHT, sceneState } from "../../nightlords/core.mjs";
import { readEnvForScene } from "../../constants/scene-nexus.mjs";
import { envView } from "../../constants/environment.mjs";
import {
  isWeatherPenaltiesEnabled,
  listSceneShelterRegions,
  weatherPenaltySummary
} from "../../constants/weather-fx.mjs";
import {
  isWorldWeatherPenaltiesEnabled,
  patchSceneWeatherEnv
} from "../../weather/boot.mjs";
import { previewCanvasWeather } from "../../weather/renderer.mjs";
import {
  SYS, GMC_TPL, esc, safeImg, normName, compareRu, setting, signedMod,
  ensureGmcTemplates, DIFFICULTY_SCALE_40K, COMBAT_REF_40K
} from "./util.mjs";
import { setWorldSetting } from "./sockets.mjs";
import {
  getPartyActors, getHeroCardData, getSkillsList, BUILTIN_TABLES_40K
} from "./adapter.mjs";

export const GMC_WX_PRESETS = Object.freeze([
  { key: "clear", short: "Ясно",   label: "Ясно (без осадков)", icon: "fa-sun" },
  { key: "rain",  short: "Дождь",  label: "Дождь",              icon: "fa-cloud-showers-heavy" },
  { key: "storm", short: "Гроза",  label: "Гроза / ливень",     icon: "fa-cloud-bolt" },
  { key: "snow",  short: "Снег",   label: "Снег / метель",      icon: "fa-snowflake" },
  { key: "fog",   short: "Туман",  label: "Туман",              icon: "fa-smog" },
  { key: "toxic", short: "Дым",    label: "Дым / смог",         icon: "fa-industry" },
  { key: "wind",  short: "Ветер",  label: "Шквальный ветер",    icon: "fa-wind" },
  { key: "ash",   short: "Пепел",  label: "Пепельная буря",     icon: "fa-volcano" }
]);

const GMC_WX_ICONS = Object.freeze({
  clear: "fa-sun", clouds: "fa-cloud", rain: "fa-cloud-showers-heavy", storm: "fa-cloud-bolt",
  snow: "fa-snowflake", fog: "fa-smog", wind: "fa-wind", heat: "fa-fire",
  ash: "fa-volcano", acid: "fa-biohazard", toxic: "fa-industry", radstorm: "fa-radiation",
  shipnorm: "fa-shuttle-space", warp: "fa-circle-notch", warpstorm: "fa-tornado", gellar: "fa-bolt", breach: "fa-wind"
});

const GMC_WX_SHORT = Object.freeze({
  clear: "Ясно", clouds: "Облака", rain: "Дождь", storm: "Гроза", snow: "Снег",
  fog: "Туман", wind: "Ветер", heat: "Жара", ash: "Пепел", acid: "Кислота",
  toxic: "Смог", radstorm: "Рад-буря", shipnorm: "Отсеки", materium: "Космос",
  orbit: "Орбита", void: "Пустота", translation: "Переход", warp: "Варп",
  warpstorm: "Варп-шторм", gellar: "Геллер", breach: "Разгерм."
});

export const SCREEN_TEMPLATES = Object.freeze([
  `${GMC_TPL}/screen-head.hbs`,
  `${GMC_TPL}/screen-party.hbs`,
  `${GMC_TPL}/screen-ref.hbs`,
  `${GMC_TPL}/screen-tables.hbs`
]);

function buildSceneWeatherContext(scene, night, needHead) {
  let sceneEnvLabel = "20°C · Ясно";
  let wxCurKey = "clear";
  let wxActiveKeys = new Set(["clear"]);
  let wxShortLabel = "Ясно";
  let wxBarIcon = "fa-sun";
  let wxFxActive = false;
  let wxFxEnabled = true;
  let wxLayerShort = "Поверх";
  let wxLayerLabel = "Поверх токенов и ассетов";
  let wxDensity = 1;
  let wxDensityPct = 100;
  let wxSpeed = 1;
  let wxLifetime = 1;
  let wxOpacity = 0.6;
  let wxOpacityPct = 60;
  let wxColorHex = "#8cc8f0";
  let wxPenActive = false;
  let wxPenItems = [];
  let wxShelterCount = 0;
  let wxMoreSummary = "без частиц";

  if (scene && needHead) {
    try {
      const rawEnv = readEnvForScene(scene);
      const ev = envView(rawEnv);
      if (ev) {
        const tVal = ev.temp?.value ?? 20;
        const wLbl = ev.weather?.label || "Ясно";
        wxCurKey = ev.weather?.key || "clear";
        wxActiveKeys = new Set(ev.weather?.keys || [wxCurKey]);
        if (ev.weather?.multi) {
          const firstKey = ev.weather.items?.[0]?.key || wxCurKey;
          const firstShort = GMC_WX_SHORT[firstKey] || (ev.weather.items?.[0]?.label || wLbl).split(/\s*\/\s*/)[0];
          wxShortLabel = `${firstShort} +${ev.weather.count - 1}`;
        } else {
          wxShortLabel = GMC_WX_SHORT[wxCurKey] || (wLbl.length > 14 ? `${wLbl.slice(0, 13)}…` : wLbl);
        }
        wxBarIcon = GMC_WX_ICONS[wxCurKey] || "fa-cloud-bolt";
        const fx = ev.fx;
        wxFxActive = Boolean(fx?.active);
        wxFxEnabled = fx?.raw?.enabled !== false;
        wxLayerShort = fx?.layerMeta?.short || "Поверх";
        wxLayerLabel = fx?.layerMeta?.label || wxLayerShort;
        wxDensity = fx?.densityMult ?? 1;
        wxDensityPct = Math.round(wxDensity * 100);
        wxSpeed = fx?.speedMult ?? 1;
        wxLifetime = fx?.lifetimeMult ?? 1;
        wxOpacity = fx?.opacity ?? 0.6;
        wxOpacityPct = Math.round(wxOpacity * 100);
        wxColorHex = fx?.colorHex || "#8cc8f0";
        wxPenActive = isWeatherPenaltiesEnabled(ev.raw, isWorldWeatherPenaltiesEnabled());
        const penSum = weatherPenaltySummary(ev.raw, night.light || "normal");
        wxPenItems = penSum.items || [];
        wxShelterCount = listSceneShelterRegions(scene).length;
        const parts = [
          wxFxActive ? `${wxDensityPct}% · ${wxLayerShort}` : "FX выкл",
          wxShelterCount ? `укр. ${wxShelterCount}` : "укр. 0",
          wxPenItems.length ? (wxPenActive ? `штрафы (${wxPenItems.length})` : `штрафы выкл`) : "без штрафов"
        ];
        wxMoreSummary = parts.join(" · ");
        sceneEnvLabel = `${tVal}°C · ${wLbl} · ${parts.join(" · ")}`;
      }
    } catch { /* ignore */ }
  }

  return {
    sceneEnvLabel,
    wxShortLabel,
    wxBarIcon,
    wxFxActive,
    wxFxEnabled,
    wxLayerShort,
    wxLayerLabel,
    wxDensity,
    wxDensityPct,
    wxSpeed,
    wxLifetime,
    wxOpacity,
    wxOpacityPct,
    wxColorHex,
    wxPenActive,
    wxPenItems,
    wxShelterCount,
    wxMoreSummary,
    wxQuickPresets: GMC_WX_PRESETS.map(p => ({ ...p, selected: wxActiveKeys.has(p.key) }))
  };
}

export async function buildGmScreenContext(app, options = {}) {
  await ensureGmcTemplates(SCREEN_TEMPLATES);
  const reqParts = Array.isArray(options?.parts) && options.parts.length ? options.parts : null;
  const needTables = !reqParts || reqParts.includes("tables");
  const needHead = !reqParts || reqParts.includes("head");
  const needParty = !reqParts || reqParts.includes("party");
  const party = (needParty || !app.picked) ? getPartyActors() : [];
  const partyIds = new Set(party.map(a => a.id));
  if (needParty) {
    if (!app.picked) app.picked = new Set(partyIds);
    else for (const id of [...app.picked]) if (!partyIds.has(id)) app.picked.delete(id);
  }

  const heroes = needParty ? party.map(a => ({ ...getHeroCardData(a), picked: app.picked.has(a.id) })) : [];
  const skills = needParty ? getSkillsList().map(s => ({ ...s, selected: s.key === app.checkSkill })) : [];

  const savedMode = setting("gmcTableMode", "");
  const activeMode = app.tableMode ?? (savedMode || (globalThis.game?.combat?.started ? "combat" : "city"));
  const showAll = activeMode === "all";

  const scene = globalThis.canvas?.scene ?? globalThis.game?.scenes?.active ?? null;
  const veil = scene ? sceneVeilTotal(scene) : 0;
  const night = scene ? sceneState(scene) : { terror: 0, light: "normal" };
  const wxCtx = buildSceneWeatherContext(scene, night, needHead);

  const combat = globalThis.game?.combat;
  const combatActive = Boolean(combat?.started);
  const combatLabel = combatActive ? `Ход (Р.${combat.round})` : "Начать бой";
  const combatTip = combatActive
    ? "Перейти к следующему ходу боя (Shift+клик — завершить бой)"
    : "Добавить выделенные токены (или сцену) в бой и бросить инициативу";

  const shipDoc = (globalThis.game?.actors?.contents ?? []).find(a => a.type === "ship");
  const flagship = shipDoc ? {
    uuid: shipDoc.uuid,
    name: shipDoc.name,
    img: safeImg(shipDoc.img),
    hull: `${shipDoc.system?.hullIntegrity?.value ?? 0}/${shipDoc.system?.derived?.hullIntegrityMax ?? shipDoc.system?.hullIntegrity?.max ?? 0}`,
    shields: shipDoc.system?.voidShieldsDown ? "Сняты" : (shipDoc.system?.derived?.chars?.voidShields ?? shipDoc.system?.chars?.voidShields ?? 0),
    crew: shipDoc.system?.crew?.population ?? 100,
    morale: shipDoc.system?.crew?.morale ?? 100,
    supplies: shipDoc.system?.supplies?.value ?? 0,
    defilement: Number(shipDoc.system?.defilement) || 0
  } : null;

  const ov = setting("gmcPartyOverride", { showAllPc: false }) || {};
  const pins = (setting("gmcScreenPins", { list: [] })?.list ?? []).map(p => ({
    ...p,
    img: p.img || "icons/svg/book.svg",
    typeLabel: { Actor: "Актёр", Scene: "Сцена", JournalEntry: "Журнал", Item: "Предмет" }[p.type] || p.type || ""
  }));

  const builtinTables = needTables ? BUILTIN_TABLES_40K : [];
  const worldTables = needTables
    ? [...(globalThis.game?.tables ?? [])]
        .sort((a, b) => compareRu(a.name, b.name))
        .map(t => ({ uuid: t.uuid, name: t.name }))
    : [];

  let sceneNotesHtml = "";
  const sceneNotes = needTables ? String(scene?.getFlag?.(SYS, "sceneNotes") ?? "") : "";
  if (needTables && app.notesTab === "scene" && app.sceneNotesPreview && sceneNotes.trim()) {
    const TE = globalThis.foundry?.applications?.ux?.TextEditor?.implementation ?? globalThis.TextEditor;
    sceneNotesHtml = TE?.enrichHTML ? await TE.enrichHTML(sceneNotes.replace(/\n/g, "<br>"), { async: true }) : esc(sceneNotes);
  }

  return {
    heroes,
    flagship,
    empty: !heroes.length,
    skills,
    checkMod: app.checkMod,
    checkModLabel: app.checkModLabel,
    isPaused: Boolean(globalThis.game?.paused),
    combatActive,
    combatLabel,
    combatTip,
    weatherOpen: app.weatherOpen,
    weatherMoreOpen: app.weatherMoreOpen,
    ...wxCtx,
    sceneName: scene?.name || "Нет сцены",
    sceneVeil: signedMod(veil),
    sceneTerror: `${night.terror ?? 0}/10`,
    sceneLightLabel: LIGHT[night.light]?.label || "Свет",
    showAllPc: Boolean(ov.showAllPc),
    isModeCombat: activeMode === "combat",
    isModeTravel: activeMode === "travel",
    isModeCity: activeMode === "city",
    isModePrep: activeMode === "prep",
    isModeAll: showAll,
    showCombatTools: showAll || activeMode === "combat",
    showTravelTools: showAll || activeMode === "travel",
    showCityTools: showAll || activeMode === "city",
    showPrepTools: showAll || activeMode === "prep",
    difficulties: DIFFICULTY_SCALE_40K.map(d => ({ ...d, signed: signedMod(d.mod) })),
    quickDiffTiles: [30, 10, 0, -10, -20, -30].map(m => {
      const d = DIFFICULTY_SCALE_40K.find(x => x.mod === m) || { mod: m, label: String(m), tone: "norm" };
      const shortMap = { 30: "Легко", 10: "Обычно", 0: "Вызов", "-10": "Сложно", "-20": "Трудно", "-30": "Тяжело" };
      return { ...d, short: shortMap[String(m)] || d.label, signed: signedMod(d.mod) };
    }),
    extraDiffRows: DIFFICULTY_SCALE_40K
      .filter(d => ![30, 10, 0, -10, -20, -30].includes(d.mod))
      .map(d => ({ ...d, signed: signedMod(d.mod) })),
    combatRefs: COMBAT_REF_40K,
    isNotesScene: app.notesTab === "scene",
    isNotesPins: app.notesTab === "pins",
    isNotesWorld: app.notesTab === "world",
    sceneNotesPreview: app.sceneNotesPreview,
    sceneNotes,
    sceneNotesHtml,
    worldNotes: String(setting("gmcNotes", "") || ""),
    pins,
    tableWhisper: app.tableWhisper,
    tableFilter: app.tableFilter,
    dockOpen: app.dockOpen,
    builtinTables,
    worldTables
  };
}

export function bindGmScreenDom(app, el, context, options) {
  const on = (node, type, fn) => {
    if (!node || node.dataset[`gmc${type}`]) return;
    node.dataset[`gmc${type}`] = "1";
    node.addEventListener(type, fn);
  };

  for (const cb of el.querySelectorAll("input[data-pick]")) {
    on(cb, "change", () => {
      const id = cb.dataset.pick;
      if (cb.checked) app.picked.add(id);
      else app.picked.delete(id);
    });
  }

  on(el.querySelector("select[name='gmcSkill']"), "change", (ev) => {
    app.checkSkill = ev.currentTarget.value;
  });
  on(el.querySelector("input[name='gmcMod']"), "input", (ev) => {
    app.checkMod = Number(ev.currentTarget.value) || 0;
    app.checkModLabel = app.checkMod ? signedMod(app.checkMod) : "";
  });
  const dockFold = el.querySelector("details[data-gmc-fold='dock']");
  on(dockFold, "toggle", () => {
    app.dockOpen = Boolean(dockFold.open);
  });
  const wxMoreFold = el.querySelector("details[data-gmc-fold='wxMore']");
  on(wxMoreFold, "toggle", () => {
    app.weatherMoreOpen = Boolean(wxMoreFold.open);
  });

  const previewWx = (fxPatch) => {
    const sc = globalThis.canvas?.scene;
    if (!sc) return;
    const cur = readEnvForScene(sc);
    previewCanvasWeather({ ...cur, fx: { ...(cur?.fx || {}), ...fxPatch } });
  };
  const commitWx = async (fxPatch) => {
    const sc = globalThis.canvas?.scene;
    if (!sc) return;
    await patchSceneWeatherEnv(sc, { fx: fxPatch });
  };
  for (const [name, key] of [
    ["gmcWxDensity", "density"],
    ["gmcWxSpeed", "speed"],
    ["gmcWxLifetime", "lifetime"],
    ["gmcWxOpacity", "opacity"]
  ]) {
    const inp = el.querySelector(`input[name='${name}']`);
    const outEl = el.querySelector(`[data-gmc-wx-out='${key}']`);
    on(inp, "input", () => {
      const val = Number(inp.value);
      if (outEl) outEl.textContent = (key === "density" || key === "opacity") ? `${Math.round(val * 100)}%` : `×${val.toFixed(1)}`;
      previewWx({ [key]: val });
    });
    on(inp, "change", () => commitWx({ [key]: Number(inp.value) }));
  }
  const wxCol = el.querySelector("input[name='gmcWxColor']");
  on(wxCol, "input", () => previewWx({ color: wxCol.value || "" }));
  on(wxCol, "change", () => commitWx({ color: wxCol.value || "" }));

  on(el.querySelector("input[name='gmcTableWhisper']"), "change", (ev) => {
    app.tableWhisper = Boolean(ev.currentTarget.checked);
  });
  const applyTableFilter = () => {
    const q = normName(app.tableFilter);
    for (const btn of el.querySelectorAll(".gmc-tbl-btn")) {
      const txt = normName(btn.textContent);
      btn.hidden = Boolean(q && !txt.includes(q));
    }
  };
  on(el.querySelector("input[name='gmcTableFind']"), "input", (ev) => {
    app.tableFilter = ev.currentTarget.value;
    applyTableFilter();
  });
  if (app.tableFilter) applyTableFilter();
  on(el.querySelector("textarea[name='gmcWorldNotes']"), "input", (ev) => {
    const val = ev.currentTarget.value;
    clearTimeout(app._worldNoteTimer);
    app._worldNoteTimer = setTimeout(() => setWorldSetting("gmcNotes", val), 450);
  });
  on(el.querySelector("textarea[name='gmcSceneNotes']"), "input", (ev) => {
    const val = ev.currentTarget.value;
    const sc = globalThis.canvas?.scene;
    if (!sc) return;
    clearTimeout(app._sceneNoteTimer);
    app._sceneNoteTimer = setTimeout(() => sc.setFlag(SYS, "sceneNotes", val), 450);
  });

  const reqParts = Array.isArray(options?.parts) && options.parts.length ? options.parts : null;
  if (!reqParts || reqParts.includes("tables")) {
    const previewBox = el.querySelector("[data-gmc-scene-preview]");
    if (previewBox && context?.sceneNotesHtml) {
      previewBox.replaceChildren();
      const tpl = document.createElement("template");
      tpl.innerHTML = String(context.sceneNotesHtml);
      previewBox.append(tpl.content.cloneNode(true));
    }
  }
}
