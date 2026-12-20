// module/apps/gm-console/gm-screen.mjs
// Ширма Ведущего (Shift+G): AppV2 с 4 независимыми PARTS (head, party, ref, tables),
// карточками отряда 40k, 5 режимами стола со всеми окнами warhammer-dbc, Шкалой сложности и 9 таблицами 40k.

import { veilShift, sceneVeilTotal } from "../../helpers/veil-state.mjs";
import { LIGHT, sceneState, applyNightToScenes } from "../../nightlords/core.mjs";
import { readEnvForScene } from "../../constants/scene-nexus.mjs";
import { envView, toggleWeatherKey } from "../../constants/environment.mjs";
import {
  isWeatherPenaltiesEnabled,
  listSceneShelterRegions,
  weatherPenaltySummary
} from "../../constants/weather-fx.mjs";
import {
  isWorldWeatherPenaltiesEnabled,
  patchSceneWeatherEnv,
  createOrAttachShelterRegion
} from "../../weather/boot.mjs";
import {
  previewCanvasWeather,
  clearCanvasWeatherPreview
} from "../../weather/renderer.mjs";
import {
  SYS, GMC_TPL, esc, safeImg, normName, compareRu, setting, signedMod,
  makeAppBase, decorateApp, refuse, ensureGmcTemplates,
  DIFFICULTY_SCALE_40K, COMBAT_REF_40K
} from "./util.mjs";
import { setWorldSetting } from "./sockets.mjs";
import { registerChatAction } from "./chat-actions.mjs";
import { postSimpleCard } from "./cards.mjs";
import {
  getPartyActors, getHeroCardData, getSkillsList, rollSkillCheck,
  applyDamage, applyHealing, getConditions, toggleCondition,
  grantAward, BUILTIN_TABLES_40K, rollBuiltin40kTable
} from "./adapter.mjs";

const BaseApp = makeAppBase();
const LIGHT_ORDER = ["bright", "normal", "dim", "dark"];
const WX_LAYER_ORDER = ["above", "belowTokens", "belowAssets"];
const GMC_WX_PRESETS = Object.freeze([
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

const SCREEN_TEMPLATES = Object.freeze([
  `${GMC_TPL}/screen-head.hbs`,
  `${GMC_TPL}/screen-party.hbs`,
  `${GMC_TPL}/screen-ref.hbs`,
  `${GMC_TPL}/screen-tables.hbs`
]);

// Регистрация чат-кнопок Ширмы ГМа
registerChatAction("gmRevealTable", async (message) => {
  if (!globalThis.game?.user?.isGM) return;
  const res = message?.flags?.[SYS]?.gmcTableResult;
  if (!res) return;
  await postSimpleCard(null, res.title, `<p>${esc(res.body)}</p>`, {
    subtitle: res.subtitle,
    icon: "fa-solid fa-dice-d20",
    messageMode: "public"
  });
});

registerChatAction("gmCopyToNotes", async (message) => {
  if (!globalThis.game?.user?.isGM) return;
  const res = message?.flags?.[SYS]?.gmcTableResult;
  if (!res) return;
  const cur = String(setting("gmcNotes", "") || "");
  const line = `• ${res.title}${res.subtitle ? ` (${res.subtitle})` : ""}: ${res.body}`;
  await setWorldSetting("gmcNotes", cur ? `${cur}\n${line}` : line);
  globalThis.ui?.notifications?.info?.("Добавлено в заметки Ширмы ГМа.");
});

registerChatAction("gmPromptCheck", async (_message, button) => {
  if (!globalThis.game?.user?.isGM) return;
  const skillKey = button.dataset.skill || "awareness";
  const mod = Number(button.dataset.mod) || 0;
  const m = await import("./quick-actions.mjs");
  await m.openCheckPromptDialog({ skillKey, mod });
});

export class GmScreen extends BaseApp {
  static DEFAULT_OPTIONS = {
    id: "wh-gmc-screen",
    classes: ["warhammer-dbc", "wh-gmc-app", "wh-gmc-screen"],
    window: { title: "Пульт Ведущего — Warhammer DBC", icon: "fa-solid fa-crown", resizable: true },
    position: { width: 1080, height: 690 },
    actions: {
      openPalette: GmScreen.#onOpenPalette,
      setTableMode: GmScreen.#onSetTableMode,
      launch: GmScreen.#onLaunch,
      togglePause: GmScreen.#onTogglePause,
      quickCombat: GmScreen.#onQuickCombat,
      shiftVeil: GmScreen.#onShiftVeil,
      shiftTerror: GmScreen.#onShiftTerror,
      cycleLight: GmScreen.#onCycleLight,
      toggleWeatherPanel: GmScreen.#onToggleWeatherPanel,
      setQuickWeather: GmScreen.#onSetQuickWeather,
      toggleWeatherFx: GmScreen.#onToggleWeatherFx,
      cycleWeatherLayer: GmScreen.#onCycleWeatherLayer,
      createWeatherShelter: GmScreen.#onCreateWeatherShelter,
      toggleWeatherPenalties: GmScreen.#onToggleWeatherPenalties,
      openRegionsLayer: GmScreen.#onOpenRegionsLayer,
      toggleShowAllPc: GmScreen.#onToggleShowAllPc,
      pickAll: GmScreen.#onPickAll,
      openActor: GmScreen.#onOpenActor,
      focusToken: GmScreen.#onFocusToken,
      quickVital: GmScreen.#onQuickVital,
      grantItemFromPack: GmScreen.#onGrantItemFromPack,
      openCorruptionRite: GmScreen.#onOpenCorruptionRite,
      sendHack: GmScreen.#onSendHack,
      pickStatus: GmScreen.#onPickStatus,
      clickPill: GmScreen.#onClickPill,
      secretAwareness: GmScreen.#onSecretAwareness,
      grantReward: GmScreen.#onGrantReward,
      bulkVital: GmScreen.#onBulkVital,
      partyRest: GmScreen.#onPartyRest,
      secretRoll: GmScreen.#onSecretRoll,
      secretGroupCheck: GmScreen.#onSecretGroupCheck,
      livePromptCheck: GmScreen.#onLivePromptCheck,
      applyDiffMod: GmScreen.#onApplyDiffMod,
      setNotesTab: GmScreen.#onSetNotesTab,
      toggleScenePreview: GmScreen.#onToggleScenePreview,
      pinQuick: GmScreen.#onPinQuick,
      openPin: GmScreen.#onOpenPin,
      removePin: GmScreen.#onRemovePin,
      rollBuiltinTable: GmScreen.#onRollBuiltinTable,
      rollWorldTable: GmScreen.#onRollWorldTable
    }
  };

  static PARTS = {
    head: { template: `${GMC_TPL}/screen-head.hbs` },
    party: { template: `${GMC_TPL}/screen-party.hbs`, scrollable: [".gmc-scroll"] },
    ref: { template: `${GMC_TPL}/screen-ref.hbs`, scrollable: [".gmc-scroll"] },
    tables: { template: `${GMC_TPL}/screen-tables.hbs`, scrollable: [".gmc-scroll"] }
  };

  picked = null;
  checkSkill = "awareness";
  checkMod = 0;
  checkModLabel = "";
  tableMode = null;
  notesTab = "world";
  sceneNotesPreview = false;
  tableWhisper = true;
  tableFilter = "";
  dockOpen = true;
  weatherOpen = false;
  weatherMoreOpen = false;
  #worldNoteTimer = null;
  #sceneNoteTimer = null;

  static open() {
    if (!globalThis.game?.user?.isGM) return refuse("Пульт Ведущего доступен только ГМу.");
    const app = globalThis.foundry?.applications?.instances?.get?.("wh-gmc-screen") ?? new GmScreen();
    app.render({ force: true });
    return app;
  }

  static toggle() {
    const app = globalThis.foundry?.applications?.instances?.get?.("wh-gmc-screen");
    if (app?.rendered) return app.close();
    return GmScreen.open();
  }

  async _prepareContext(options = {}) {
    await ensureGmcTemplates(SCREEN_TEMPLATES);
    const reqParts = Array.isArray(options?.parts) && options.parts.length ? options.parts : null;
    const needTables = !reqParts || reqParts.includes("tables");
    const needHead = !reqParts || reqParts.includes("head");
    const needParty = !reqParts || reqParts.includes("party");
    const party = (needParty || !this.picked) ? getPartyActors() : [];
    const partyIds = new Set(party.map(a => a.id));
    if (needParty) {
      if (!this.picked) this.picked = new Set(partyIds);
      else for (const id of [...this.picked]) if (!partyIds.has(id)) this.picked.delete(id);
    }

    const heroes = needParty ? party.map(a => ({ ...getHeroCardData(a), picked: this.picked.has(a.id) })) : [];
    const skills = needParty ? getSkillsList().map(s => ({ ...s, selected: s.key === this.checkSkill })) : [];

    const savedMode = setting("gmcTableMode", "");
    const activeMode = this.tableMode ?? (savedMode || (globalThis.game?.combat?.started ? "combat" : "city"));
    const showAll = activeMode === "all";

    const scene = globalThis.canvas?.scene ?? globalThis.game?.scenes?.active ?? null;
    const veil = scene ? sceneVeilTotal(scene) : 0;
    const night = scene ? sceneState(scene) : { terror: 0, light: "normal" };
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
    const wxQuickPresets = GMC_WX_PRESETS.map(p => ({ ...p, selected: wxActiveKeys.has(p.key) }));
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
    if (needTables && this.notesTab === "scene" && this.sceneNotesPreview && sceneNotes.trim()) {
      const TE = globalThis.foundry?.applications?.ux?.TextEditor?.implementation ?? globalThis.TextEditor;
      sceneNotesHtml = TE?.enrichHTML ? await TE.enrichHTML(sceneNotes.replace(/\n/g, "<br>"), { async: true }) : esc(sceneNotes);
    }

    return {
      heroes,
      flagship,
      empty: !heroes.length,
      skills,
      checkMod: this.checkMod,
      checkModLabel: this.checkModLabel,
      isPaused: Boolean(globalThis.game?.paused),
      combatActive,
      combatLabel,
      combatTip,
      sceneEnvLabel,
      weatherOpen: this.weatherOpen,
      weatherMoreOpen: this.weatherMoreOpen,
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
      wxQuickPresets,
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
      isNotesScene: this.notesTab === "scene",
      isNotesPins: this.notesTab === "pins",
      isNotesWorld: this.notesTab === "world",
      sceneNotesPreview: this.sceneNotesPreview,
      sceneNotes,
      sceneNotesHtml,
      worldNotes: String(setting("gmcNotes", "") || ""),
      pins,
      tableWhisper: this.tableWhisper,
      tableFilter: this.tableFilter,
      dockOpen: this.dockOpen,
      builtinTables,
      worldTables
    };
  }

  _onRender(context, options) {
    super._onRender?.(context, options);
    globalThis.document?.getElementById?.("wh-gmc-launcher")?.classList?.add("is-open");
    const el = this.element;
    if (!el) return;
    decorateApp(el);

    const on = (node, type, fn) => {
      if (!node || node.dataset[`gmc${type}`]) return;
      node.dataset[`gmc${type}`] = "1";
      node.addEventListener(type, fn);
    };

    for (const cb of el.querySelectorAll("input[data-pick]")) {
      on(cb, "change", () => {
        const id = cb.dataset.pick;
        if (cb.checked) this.picked.add(id);
        else this.picked.delete(id);
      });
    }

    on(el.querySelector("select[name='gmcSkill']"), "change", (ev) => {
      this.checkSkill = ev.currentTarget.value;
    });
    on(el.querySelector("input[name='gmcMod']"), "input", (ev) => {
      this.checkMod = Number(ev.currentTarget.value) || 0;
      this.checkModLabel = this.checkMod ? signedMod(this.checkMod) : "";
    });
    const dockFold = el.querySelector("details[data-gmc-fold='dock']");
    on(dockFold, "toggle", () => {
      this.dockOpen = Boolean(dockFold.open);
    });
    const wxMoreFold = el.querySelector("details[data-gmc-fold='wxMore']");
    on(wxMoreFold, "toggle", () => {
      this.weatherMoreOpen = Boolean(wxMoreFold.open);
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
      this.tableWhisper = Boolean(ev.currentTarget.checked);
    });
    const applyTableFilter = () => {
      const q = normName(this.tableFilter);
      for (const btn of el.querySelectorAll(".gmc-tbl-btn")) {
        const txt = normName(btn.textContent);
        btn.hidden = Boolean(q && !txt.includes(q));
      }
    };
    on(el.querySelector("input[name='gmcTableFind']"), "input", (ev) => {
      this.tableFilter = ev.currentTarget.value;
      applyTableFilter();
    });
    if (this.tableFilter) applyTableFilter();
    on(el.querySelector("textarea[name='gmcWorldNotes']"), "input", (ev) => {
      const val = ev.currentTarget.value;
      clearTimeout(this.#worldNoteTimer);
      this.#worldNoteTimer = setTimeout(() => setWorldSetting("gmcNotes", val), 450);
    });
    on(el.querySelector("textarea[name='gmcSceneNotes']"), "input", (ev) => {
      const val = ev.currentTarget.value;
      const sc = globalThis.canvas?.scene;
      if (!sc) return;
      clearTimeout(this.#sceneNoteTimer);
      this.#sceneNoteTimer = setTimeout(() => sc.setFlag(SYS, "sceneNotes", val), 450);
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

  _onClose(options) {
    clearTimeout(this.#worldNoteTimer);
    this.#worldNoteTimer = null;
    clearTimeout(this.#sceneNoteTimer);
    this.#sceneNoteTimer = null;
    clearCanvasWeatherPreview();
    globalThis.document?.getElementById?.("wh-gmc-launcher")?.classList?.remove("is-open");
    return super._onClose?.(options);
  }

  async close(options) {
    clearTimeout(this.#worldNoteTimer);
    this.#worldNoteTimer = null;
    clearTimeout(this.#sceneNoteTimer);
    this.#sceneNoteTimer = null;
    clearCanvasWeatherPreview();
    globalThis.document?.getElementById?.("wh-gmc-launcher")?.classList?.remove("is-open");
    return super.close?.(options);
  }

  #selectedPartyActors() {
    const all = getPartyActors();
    const picked = all.filter(a => this.picked?.has(a.id));
    return picked.length ? picked : all;
  }

  #actorFromTarget(target) {
    const uuid = target?.closest?.("[data-uuid]")?.dataset?.uuid;
    return uuid ? globalThis.fromUuidSync?.(uuid) : null;
  }

  static #onOpenPalette() {
    import("./command-palette.mjs").then(m => m.toggleCommandPalette());
  }

  static async #onSetTableMode(_ev, target) {
    const mode = target.dataset.mode || "combat";
    this.tableMode = mode;
    try { await globalThis.game.settings.set(SYS, "gmcTableMode", mode); } catch { /* ignore */ }
    this.render({ parts: ["head"] });
  }

  static async #onShiftVeil(_ev, target) {
    const delta = Number(target.dataset.delta) || 0;
    if (!delta) return;
    await veilShift(delta, "Пульт Ведущего");
    this.render({ parts: ["head"] });
  }

  static async #onShiftTerror(_ev, target) {
    const sc = globalThis.canvas?.scene;
    if (!sc) return;
    const delta = Number(target.dataset.delta) || 0;
    const cur = Number(sceneState(sc)?.terror) || 0;
    const next = Math.max(0, Math.min(10, cur + delta));
    await applyNightToScenes([sc.id], { terror: next, reason: "Пульт Ведущего" });
    this.render({ parts: ["head"] });
  }

  static async #onCycleLight() {
    const sc = globalThis.canvas?.scene;
    if (!sc) return;
    const cur = sceneState(sc)?.light || "normal";
    const idx = (LIGHT_ORDER.indexOf(cur) + 1) % LIGHT_ORDER.length;
    await applyNightToScenes([sc.id], { light: LIGHT_ORDER[idx], syncDarkness: true, reason: "Пульт Ведущего" });
    this.render({ parts: ["head"] });
  }

  static #onToggleWeatherPanel() {
    this.weatherOpen = !this.weatherOpen;
    this.render({ parts: ["head"] });
  }

  static async #onSetQuickWeather(_ev, target) {
    const sc = globalThis.canvas?.scene;
    if (!sc) return refuse("Нет активной сцены.");
    const clicked = target.dataset.weather || "clear";
    const cur = readEnvForScene(sc);
    const weathers = toggleWeatherKey(cur, clicked);
    await patchSceneWeatherEnv(sc, { weathers, weather: weathers[0] || "clear", weatherText: "" });
    this.render({ parts: ["head"] });
  }

  static async #onToggleWeatherFx() {
    const sc = globalThis.canvas?.scene;
    if (!sc) return refuse("Нет активной сцены.");
    const cur = readEnvForScene(sc);
    const enabled = cur?.fx?.enabled === false;
    await patchSceneWeatherEnv(sc, { fx: { enabled } });
    this.render({ parts: ["head"] });
  }

  static async #onCycleWeatherLayer() {
    const sc = globalThis.canvas?.scene;
    if (!sc) return refuse("Нет активной сцены.");
    const ev = envView(readEnvForScene(sc));
    const curLayer = ev.fx?.layer || "above";
    const nextLayer = WX_LAYER_ORDER[(WX_LAYER_ORDER.indexOf(curLayer) + 1) % WX_LAYER_ORDER.length];
    await patchSceneWeatherEnv(sc, { fx: { layer: nextLayer } });
    this.render({ parts: ["head"] });
  }

  static async #onCreateWeatherShelter() {
    const sc = globalThis.canvas?.scene;
    if (!sc) return refuse("Нет активной сцены.");
    await createOrAttachShelterRegion(sc, { openSheet: true });
    this.render({ parts: ["head"] });
  }

  static async #onToggleWeatherPenalties() {
    const sc = globalThis.canvas?.scene;
    if (!sc) return refuse("Нет активной сцены.");
    const cur = readEnvForScene(sc);
    const active = isWeatherPenaltiesEnabled(cur, isWorldWeatherPenaltiesEnabled());
    await patchSceneWeatherEnv(sc, { penaltiesEnabled: !active });
    this.render({ parts: ["head"] });
  }

  static #onOpenRegionsLayer() {
    try { globalThis.ui?.controls?.activate?.({ control: "regions" }); } catch { /* ignore */ }
  }

  static async #onToggleShowAllPc() {
    const ov = setting("gmcPartyOverride", { include: [], exclude: [], showAllPc: false }) || {};
    await setWorldSetting("gmcPartyOverride", { ...ov, showAllPc: !ov.showAllPc });
    this.render({ parts: ["head", "party"] });
  }

  static #onTogglePause() {
    globalThis.game?.togglePause?.(!globalThis.game.paused, { broadcast: true });
    this.render({ parts: ["head"] });
  }

  static async #onQuickCombat(ev) {
    const combat = globalThis.game?.combat;
    if (combat?.started) {
      if (ev.shiftKey) await combat.endCombat?.();
      else await combat.nextTurn?.();
      this.render({ parts: ["head"] });
      return;
    }
    const sc = globalThis.canvas?.scene;
    if (!sc) return refuse("Нет активной сцены.");
    const toks = globalThis.canvas?.tokens?.controlled?.length
      ? globalThis.canvas.tokens.controlled
      : (globalThis.canvas?.tokens?.placeables ?? []).filter(t => t?.actor && !t.document?.hidden);
    if (!toks.length) return refuse("На сцене нет токенов для начала боя.");
    const cbt = combat ?? await globalThis.Combat.create({ scene: sc.id });
    const existing = new Set([...(cbt.combatants ?? [])].map(c => c.tokenId));
    const toAdd = toks.filter(t => !existing.has(t.id)).map(t => ({ tokenId: t.id, sceneId: sc.id, actorId: t.actor?.id }));
    if (toAdd.length) await cbt.createEmbeddedDocuments("Combatant", toAdd);
    await cbt.rollNPC?.();
    await cbt.startCombat?.();
    this.render({ parts: ["head"] });
  }

  static async #onLaunch(_ev, target) {
    const app = target.dataset.app;
    const api = globalThis.game?.warhammerDBC || {};
    switch (app) {
      case "quickNpc":          return (await import("./quick-actions.mjs")).openImprovNpcDialog();
      case "tableLoot":         return (await import("./quick-actions.mjs")).openTableLootDialog();
      case "campaignHub":       return (await import("./campaign-hub.mjs")).openCampaignHub();
      case "endSession":        return (await import("./campaign-hub.mjs")).openCampaignHub("wizard");
      case "clocks":            return (await import("./clocks-timers.mjs")).openClocksTimers();
      case "soundboard":        return (await import("./soundboard.mjs")).openSoundboard();
      case "handouts":          return (await import("./handouts-spotlight.mjs")).openHandoutsApp();
      case "spotlight":         return (await import("./handouts-spotlight.mjs")).openSpotlightDialog();
      case "volleyAttack":      return (await import("./combat-enhancements.mjs")).openOutnumberingVolleyDialog();
      case "batchTokens":       return (await import("./combat-enhancements.mjs")).openBatchTokensDialog();
      case "chaseStealth":      return (await import("./chase-stealth-40k.mjs")).openChaseStealth();
      case "encounterDirector": return (await import("./encounter-director.mjs")).openEncounterDirector();
      case "gmGenerators":      return (await import("./gm-generators-40k.mjs")).openGmGenerators();
      case "downtime":          return (await import("./downtime-40k.mjs")).openDowntime40k();
      case "enrichersHelp":     return (await import("./enrichers.mjs")).openEnrichersGuideDialog();
      case "bestiary":          return api.openBestiary?.();
      case "squadGen":          return api.openBestiary?.({ tab: "generator" });
      case "shipForge":         return api.openBestiary?.({ tab: "ships" });
      case "battleHq":          return api.openBattleHQ?.();
      case "commandConsole":    return api.openCommandConsole?.();
      case "hackHub":           return api.openHackHub?.();
      case "sector":            return api.toggleSectorDrawer?.(true);
      case "systemsOverview":   return api.openSystemsOverview?.();
      case "environment":       return api.openEnvironment?.();
      case "veil":              return api.openVeilMystic?.();
      case "tarot":             return api.openTarotReader?.();
      case "nightWidget":       return (await import("../../nightlords/widget.mjs")).toggleNightWidget?.();
      case "nightGuide":        return (await import("../../nightlords/guide.mjs")).openNightGuide?.();
      case "sceneNexus":        return api.openSceneNexus?.();
      case "trade":             return api.openTradeExchange?.();
      case "marketEditor":      return (await import("../trade-market-editor.mjs")).openMarketEditorDialog?.();
      case "relations":         return api.openRelationsGraph?.();
      case "cogitator":         return api.openCogitatorManager?.();
      case "cyberHack": {
        const a = globalThis.canvas?.tokens?.controlled?.[0]?.actor || getPartyActors()[0];
        if (!a) return refuse("Выделите актёра для консоли Ноосферы.");
        return (await import("../cyber-hack-console.mjs")).openCyberHackConsole?.(a);
      }
      case "craft":             return api.openCraftWorkshop?.();
      case "surgeon":           return api.openSurgeon?.(globalThis.canvas?.tokens?.controlled?.[0]?.actor || getPartyActors()[0]);
      case "rigManager":        return api.openRigManager?.(globalThis.canvas?.tokens?.controlled?.[0]?.actor || getPartyActors()[0]);
      case "systemSettings":    return api.openSettings?.();
      case "changelog":         return (await import("../changelog.mjs")).openChangelog?.();
      case "syncWorld":         return api.syncWorldActors?.({ reason: "manual" });
      case "catalogGrant": {
        const a = globalThis.canvas?.tokens?.controlled?.[0]?.actor || getPartyActors()[0];
        if (!a) return refuse("Выделите токен героя для выдачи предмета из компендиумов.");
        return GmScreen.#openCatalogForActor(a);
      }
      default: return null;
    }
  }

  static async #openCatalogForActor(actor) {
    const DialogV2 = globalThis.foundry?.applications?.api?.DialogV2;
    const groups = [
      { key: "armory", label: "Оружие, Броня, Щиты и Боеприпасы", packs: ["warhammer-dbc.weapons", "warhammer-dbc.armor", "warhammer-dbc.shields", "warhammer-dbc.ammunition", "warhammer-dbc.weapon-mods", "warhammer-dbc.armor-mods"] },
      { key: "gear",   label: "Снаряжение, Инструменты, Химия и Импланты", packs: ["warhammer-dbc.gear", "warhammer-dbc.tools", "warhammer-dbc.chemistry", "warhammer-dbc.implants"] },
      { key: "powers", label: "Псайкана, Техночудеса и Силы Навигатора", packs: ["warhammer-dbc.psychic-powers", "warhammer-dbc.tech-powers", "warhammer-dbc.navigator-powers"] },
      { key: "traits", label: "Таланты, Черты, Мутации и Болезни", packs: ["warhammer-dbc.talents", "warhammer-dbc.traits", "warhammer-dbc.mutations", "warhammer-dbc.diseases"] }
    ];
    const picked = await DialogV2.prompt({
      window: { title: `Каталог 23 паков → ${actor.name}` },
      classes: ["warhammer-dbc", "wh-gmc-dlg"],
      content: `<label style="display:flex;flex-direction:column;gap:4px"><span>Раздел компендиумов</span><select name="grp">${groups.map(g => `<option value="${g.key}">${esc(g.label)}</option>`).join("")}</select></label>`,
      ok: { label: "Открыть каталог", callback: (_e, btn) => btn.form.elements.grp.value },
      rejectClose: false
    });
    const grp = groups.find(g => g.key === picked);
    if (!grp) return;
    const { openLibraryBrowser } = await import("../library-browser.mjs");
    const prepare = grp.key === "powers"
      ? async (data, doc) => {
          if (data?.type !== "psychicPower") return true;
          const { promptSigillitePsyPurchase } = await import("../../sheets/character/psy-dialog.mjs");
          return promptSigillitePsyPurchase(actor, data, doc);
        }
      : null;
    return openLibraryBrowser(actor, { title: `${grp.label} → ${actor.name}`, packs: grp.packs, prepare });
  }

  static async #onGrantItemFromPack(_ev, target) {
    const actor = this.#actorFromTarget(target);
    if (actor) return GmScreen.#openCatalogForActor(actor);
  }

  static async #onOpenCorruptionRite(_ev, target) {
    const actor = this.#actorFromTarget(target);
    if (!actor) return;
    const DialogV2 = globalThis.foundry?.applications?.api?.DialogV2;
    const rite = await DialogV2.wait({
      window: { title: `Душа и Порча: ${actor.name}` },
      classes: ["warhammer-dbc", "wh-gmc-dlg"],
      content: `<p class="gmc-muted">Выберите ритуал (Лоялист ↔ Ренегат ↔ Хаосит / Очищение):</p>`,
      buttons: [
        { action: "purify", label: "Очищение от Порчи", default: true },
        { action: "fall", label: "Падение во Тьму" },
        { action: "redeem", label: "Искупление" }
      ],
      rejectClose: false
    });
    if (!rite) return;
    const mod = await import("../../loyalists/corruption.mjs");
    if (rite === "purify") return mod.openPurification?.(actor);
    if (rite === "fall") return mod.openFall?.(actor);
    if (rite === "redeem") return mod.openRedemption?.(actor);
  }

  static #onPickAll() {
    const all = getPartyActors();
    if (this.picked.size === all.length) this.picked.clear();
    else this.picked = new Set(all.map(a => a.id));
    this.render({ parts: ["party"] });
  }

  static #onOpenActor(_ev, target) {
    this.#actorFromTarget(target)?.sheet?.render?.(true);
  }

  static #onFocusToken(_ev, target) {
    const actor = this.#actorFromTarget(target);
    if (!actor) return;
    const tok = actor.getActiveTokens?.()?.[0];
    if (!tok) return refuse(`Токен «${actor.name}» не найден на текущей сцене.`);
    tok.control?.({ releaseOthers: true });
    globalThis.canvas?.animatePan?.({ x: tok.center.x, y: tok.center.y, duration: 280 });
  }

  static async #onSendHack(_ev, target) {
    const ownerId = target.dataset.ownerId || "";
    const api = globalThis.game?.warhammerDBC;
    if (api?.openHackHub) return api.openHackHub({ targetUserId: ownerId });
  }

  static async #onQuickVital(_ev, target) {
    const actor = this.#actorFromTarget(target);
    if (!actor) return;
    const DialogV2 = globalThis.foundry?.applications?.api?.DialogV2;
    const w = actor.system?.wounds || {};
    const f = actor.system?.fatigue || {};
    const res = await DialogV2.prompt({
      window: { title: `Ресурсы: ${actor.name}` },
      classes: ["warhammer-dbc", "wh-gmc-dlg"],
      content: `<div class="gmc-form-grid">
        <label><span>Урон (прямой, −Раны)</span><input type="number" name="dmg" value="0" min="0"></label>
        <label><span>Исцеление (+Раны, тек. ${w.value ?? 0}/${w.max ?? 0})</span><input type="number" name="heal" value="0" min="0"></label>
        <label><span>Δ Усталость (тек. ${f.value ?? 0}/${f.max ?? 0})</span><input type="number" name="fat" value="0" step="1"></label>
        <label><span>Δ Крит-урон (тек. ${w.critical ?? 0})</span><input type="number" name="crit" value="0" step="1"></label>
      </div>`,
      ok: {
        label: "Применить",
        callback: (_e, btn) => ({
          dmg: Number(btn.form.elements.dmg.value) || 0,
          heal: Number(btn.form.elements.heal.value) || 0,
          fat: Number(btn.form.elements.fat.value) || 0,
          crit: Number(btn.form.elements.crit.value) || 0
        })
      },
      rejectClose: false
    });
    if (!res) return;
    if (res.dmg > 0) await applyDamage(actor, { direct: true, amount: res.dmg });
    if (res.heal > 0) await applyHealing(actor, res.heal);
    const upd = {};
    if (res.fat) upd["system.fatigue.value"] = Math.max(0, (Number(f.value) || 0) + res.fat);
    if (res.crit) upd["system.wounds.critical"] = Math.max(0, (Number(w.critical) || 0) + res.crit);
    if (Object.keys(upd).length) await actor.update(upd);
    this.render({ parts: ["party"] });
  }

  static async #onPickStatus(_ev, target) {
    const actor = this.#actorFromTarget(target);
    if (!actor) return;
    const DialogV2 = globalThis.foundry?.applications?.api?.DialogV2;
    const cond = actor.system?.conditions || {};
    const rows = getConditions().map(st => {
      const on = Boolean((st.key && cond[st.key]) || actor.effects?.some?.(e => e.statuses?.has?.(st.id)));
      return `<label class="gmc-st-pick"><input type="checkbox" name="st" value="${esc(st.id)}" ${on ? "checked" : ""}><span>${esc(st.name)}</span></label>`;
    }).join("");
    const picked = await DialogV2.prompt({
      window: { title: `Состояния: ${actor.name}` },
      classes: ["warhammer-dbc", "wh-gmc-dlg"],
      content: `<div class="gmc-st-grid">${rows}</div>`,
      ok: {
        label: "Сохранить",
        callback: (_e, btn) => [...btn.form.querySelectorAll("input[name='st']")].map(i => ({ id: i.value, on: i.checked }))
      },
      rejectClose: false
    });
    if (!picked) return;
    for (const row of picked) {
      const st = getConditions().find(s => s.id === row.id);
      const cur = Boolean((st?.key && cond[st.key]) || actor.effects?.some?.(e => e.statuses?.has?.(row.id)));
      if (cur !== row.on) await toggleCondition(actor, row.id, row.on);
    }
    this.render({ parts: ["party"] });
  }

  static async #onClickPill(_ev, target) {
    const actor = this.#actorFromTarget(target);
    if (!actor) return;
    const kind = target.dataset.pillKind;
    const id = target.dataset.pillId;
    if (kind === "status") {
      await toggleCondition(actor, id, false);
    } else if (kind === "fatigue") {
      const cur = Number(actor.system?.fatigue?.value) || 0;
      await actor.update({ "system.fatigue.value": Math.max(0, cur - 1) });
    } else if (kind === "crit") {
      const cur = Number(actor.system?.wounds?.critical) || 0;
      await actor.update({ "system.wounds.critical": Math.max(0, cur - 1) });
    } else if (kind === "tab") {
      actor.sheet?.render?.(true);
    }
    this.render({ parts: ["party"] });
  }

  static async #onSecretAwareness(_ev, target) {
    const actor = this.#actorFromTarget(target);
    if (!actor) return;
    await rollSkillCheck(actor, "awareness", { mod: this.checkMod, messageMode: "gm" });
  }

  static async #onGrantReward() {
    const actors = this.#selectedPartyActors();
    if (!actors.length) return refuse("Нет выбранных героев.");
    const DialogV2 = globalThis.foundry?.applications?.api?.DialogV2;
    const data = await DialogV2.prompt({
      window: { title: `Награда отряду (${actors.length})` },
      classes: ["warhammer-dbc", "wh-gmc-dlg"],
      content: `<div class="gmc-form-grid">
        <label><span>Опыт (XP)</span><input type="number" name="xp" value="200" step="50"></label>
        <label><span>Фактор Прибыли</span><input type="number" name="pf" value="0" step="1"></label>
        <label><span>Судьба / Бесчестье</span><input type="number" name="fate" value="0" step="1"></label>
        <label><span>Порча</span><input type="number" name="corruption" value="0" step="1"></label>
        <label><span>Безумие</span><input type="number" name="insanity" value="0" step="1"></label>
        <label class="gmc-span2"><span>Причина / заметка</span><input type="text" name="reason" placeholder="За успешную операцию…"></label>
      </div>`,
      ok: {
        label: "Выдать",
        callback: (_e, btn) => ({
          xp: Number(btn.form.elements.xp.value) || 0,
          pf: Number(btn.form.elements.pf.value) || 0,
          fate: Number(btn.form.elements.fate.value) || 0,
          corruption: Number(btn.form.elements.corruption.value) || 0,
          insanity: Number(btn.form.elements.insanity.value) || 0,
          reason: btn.form.elements.reason.value.trim()
        })
      },
      rejectClose: false
    });
    if (!data) return;
    await grantAward(actors, data);
    this.render({ parts: ["party"] });
  }

  static async #onBulkVital() {
    const actors = this.#selectedPartyActors();
    if (!actors.length) return refuse("Нет выбранных героев.");
    const DialogV2 = globalThis.foundry?.applications?.api?.DialogV2;
    const stOpts = `<option value="">— не менять —</option>`
      + getConditions().map(s => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join("");
    const data = await DialogV2.prompt({
      window: { title: `Массовая правка (${actors.length})` },
      classes: ["warhammer-dbc", "wh-gmc-dlg"],
      content: `<div class="gmc-form-grid">
        <label><span>Прямой урон (−Раны)</span><input type="number" name="dmg" value="0" min="0"></label>
        <label><span>Исцеление (+Раны)</span><input type="number" name="heal" value="0" min="0"></label>
        <label><span>Δ Усталость</span><input type="number" name="fat" value="0" step="1"></label>
        <label><span>Наложить статус</span><select name="status">${stOpts}</select></label>
      </div>`,
      ok: {
        label: "Применить ко всем",
        callback: (_e, btn) => ({
          dmg: Number(btn.form.elements.dmg.value) || 0,
          heal: Number(btn.form.elements.heal.value) || 0,
          fat: Number(btn.form.elements.fat.value) || 0,
          status: btn.form.elements.status.value
        })
      },
      rejectClose: false
    });
    if (!data) return;
    for (const a of actors) {
      if (data.dmg > 0) await applyDamage(a, { direct: true, amount: data.dmg });
      if (data.heal > 0) await applyHealing(a, data.heal);
      if (data.fat) {
        const cur = Number(a.system?.fatigue?.value) || 0;
        await a.update({ "system.fatigue.value": Math.max(0, cur + data.fat) });
      }
      if (data.status) await toggleCondition(a, data.status, true);
    }
    this.render({ parts: ["party"] });
  }

  static async #onPartyRest() {
    const actors = this.#selectedPartyActors();
    if (!actors.length) return refuse("Нет выбранных героев.");
    const DialogV2 = globalThis.foundry?.applications?.api?.DialogV2;
    const ok = await DialogV2.confirm({
      window: { title: "Отдых отряда" },
      classes: ["warhammer-dbc", "wh-gmc-dlg"],
      content: `<p>Восстановить <b>Усталость</b>, <b>Когницию</b> и <b>Энергию</b> до максимума (и +2 Раны) у ${actors.length} героев?</p>`,
      rejectClose: false
    });
    if (!ok) return;
    const worldBatch = [];
    const synthActors = [];
    for (const a of actors) {
      const s = a.system || {};
      const upd = { "system.fatigue.value": 0 };
      if (s.conditions) upd["system.conditions.fatigued"] = false;
      if ((Number(s.cognition?.max) || 0) > 0) upd["system.cognition.value"] = Number(s.cognition.max);
      if ((Number(s.energy?.max) || 0) > 0) upd["system.energy.value"] = Number(s.energy.max);
      const wMax = Number(s.wounds?.max) || 0;
      const wCur = Number(s.wounds?.value) || 0;
      if (wMax > 0 && wCur < wMax) upd["system.wounds.value"] = Math.min(wMax, wCur + 2);
      if (!a.isToken && a.id && typeof globalThis.Actor?.updateDocuments === "function") {
        worldBatch.push({ _id: a.id, ...upd });
      } else {
        synthActors.push([a, upd]);
      }
    }
    if (worldBatch.length) await globalThis.Actor.updateDocuments(worldBatch);
    if (synthActors.length) await Promise.all(synthActors.map(([a, upd]) => a.update(upd)));
    await postSimpleCard(null, "Отдых отряда", `<p>Отдохнули: ${esc(actors.map(a => a.name).join(", "))}. Усталость снята, пулы восстановлены (+2 Раны).</p>`, {
      icon: "fa-solid fa-bed"
    });
    this.render({ parts: ["party"] });
  }

  static async #onSecretRoll() {
    const DialogV2 = globalThis.foundry?.applications?.api?.DialogV2;
    const data = await DialogV2.prompt({
      window: { title: "Тайный бросок за ширмой ГМа" },
      classes: ["warhammer-dbc", "wh-gmc-dlg"],
      content: `<div class="gmc-form-grid">
        <label class="gmc-span2"><span>Формула</span><input type="text" name="formula" value="1d100" autofocus></label>
        <label class="gmc-span2"><span>Подпись</span><input type="text" name="label" placeholder="Скрытая проверка…"></label>
      </div>`,
      ok: {
        label: "Бросить (только ГМу)",
        callback: (_e, btn) => ({ formula: btn.form.elements.formula.value.trim() || "1d100", label: btn.form.elements.label.value.trim() })
      },
      rejectClose: false
    });
    if (!data) return;
    const roll = await new globalThis.Roll(data.formula).evaluate();
    await postSimpleCard(null, data.label || `Тайный бросок: ${data.formula}`, `<div class="gmc-roll-line"><span class="gmc-roll-val">${roll.total}</span><span class="gmc-roll-thr">${esc(data.formula)}</span></div>`, {
      icon: "fa-solid fa-eye-slash",
      rolls: [roll],
      messageMode: "gm"
    });
  }

  static async #onSecretGroupCheck() {
    const actors = this.#selectedPartyActors();
    if (!actors.length) return refuse("Нет выбранных героев.");
    const rows = [];
    for (const a of actors) {
      const r = await rollSkillCheck(a, this.checkSkill, { mod: this.checkMod, messageMode: "gm" });
      if (r) {
        rows.push(`<tr><td>${esc(a.name)}</td><td>${r.result.roll.total} / ${r.threshold}</td><td class="${r.result.success ? "roll-success" : "roll-failure"}">${r.result.success ? `+${r.result.deg}` : `−${r.result.deg}`}</td></tr>`);
      }
    }
    if (rows.length > 1) {
      const skLbl = getSkillsList().find(s => s.key === this.checkSkill)?.label || this.checkSkill;
      await postSimpleCard(null, `Сводка тайной проверки: ${skLbl}`, `<table class="gmc-mini-tbl"><thead><tr><th>Герой</th><th>Бросок</th><th>Итог</th></tr></thead><tbody>${rows.join("")}</tbody></table>`, {
        subtitle: `Мод ${signedMod(this.checkMod)}`,
        icon: "fa-solid fa-eye-slash",
        messageMode: "gm"
      });
    }
  }

  static async #onLivePromptCheck() {
    const actors = this.#selectedPartyActors();
    const m = await import("./quick-actions.mjs");
    await m.postLiveCheckPrompt({
      skillKey: this.checkSkill,
      mod: this.checkMod,
      actors
    });
  }

  static async #onApplyDiffMod(ev, target) {
    const mod = Number(target.dataset.mod) || 0;
    const label = target.dataset.label || "";
    this.checkMod = mod;
    this.checkModLabel = `${label} (${signedMod(mod)})`;
    if (ev.shiftKey) {
      const m = await import("./quick-actions.mjs");
      await m.postLiveCheckPrompt({ skillKey: this.checkSkill, mod, actors: this.#selectedPartyActors() });
    }
    this.render({ parts: ["party"] });
  }

  static #onSetNotesTab(_ev, target) {
    this.notesTab = target.dataset.tab || "world";
    this.render({ parts: ["tables"] });
  }

  static #onToggleScenePreview() {
    this.sceneNotesPreview = !this.sceneNotesPreview;
    this.render({ parts: ["tables"] });
  }

  static async #onPinQuick() {
    const tok = globalThis.canvas?.tokens?.controlled?.[0];
    const doc = tok?.actor ?? globalThis.canvas?.scene;
    if (!doc) return refuse("Выделите токен или откройте сцену, чтобы закрепить.");
    const list = [...(setting("gmcScreenPins", { list: [] })?.list ?? [])];
    if (list.some(p => p.uuid === doc.uuid)) return globalThis.ui?.notifications?.info?.("Уже закреплено.");
    list.unshift({ uuid: doc.uuid, name: doc.name, img: doc.img || doc.thumb || "icons/svg/book.svg", type: doc.documentName });
    await setWorldSetting("gmcScreenPins", { list: list.slice(0, 24) });
    this.render({ parts: ["tables"] });
  }

  static async #onOpenPin(_ev, target) {
    const doc = await globalThis.fromUuid?.(target.dataset.uuid);
    if (!doc) return;
    if (doc.documentName === "Scene") doc.view?.();
    else doc.sheet?.render?.(true);
  }

  static async #onRemovePin(_ev, target) {
    const uuid = target.dataset.uuid;
    const list = (setting("gmcScreenPins", { list: [] })?.list ?? []).filter(p => p.uuid !== uuid);
    await setWorldSetting("gmcScreenPins", { list });
    this.render({ parts: ["tables"] });
  }

  static async #onRollBuiltinTable(_ev, target) {
    const key = target.dataset.key;
    await rollBuiltin40kTable(key, { whisper: this.tableWhisper });
  }

  static async #onRollWorldTable(_ev, target) {
    const tbl = await globalThis.fromUuid?.(target.dataset.uuid);
    if (!tbl?.draw) return;
    const isV14 = typeof globalThis.ChatMessage?.applyMode === "function";
    await tbl.draw(isV14
      ? { messageMode: this.tableWhisper ? "gm" : "public" }
      : { rollMode: this.tableWhisper ? "gmroll" : "publicroll" });
  }
}
