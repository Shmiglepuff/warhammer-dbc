// module/apps/gm-console/gm-screen.mjs
// Ширма Ведущего (Shift+G): AppV2 с 4 независимыми PARTS (head, party, ref, tables).

import { veilShift } from "../../helpers/veil-state.mjs";
import { sceneState, applyNightToScenes } from "../../nightlords/core.mjs";
import { readEnvForScene } from "../../constants/scene-nexus.mjs";
import { envView, toggleWeatherKey } from "../../constants/environment.mjs";
import { isWeatherPenaltiesEnabled } from "../../constants/weather-fx.mjs";
import {
  isWorldWeatherPenaltiesEnabled,
  patchSceneWeatherEnv,
  createOrAttachShelterRegion
} from "../../weather/boot.mjs";
import { clearCanvasWeatherPreview } from "../../weather/renderer.mjs";
import {
  SYS, GMC_TPL, esc, setting, signedMod,
  makeAppBase, decorateApp, refuse
} from "./util.mjs";
import { setWorldSetting } from "./sockets.mjs";
import { registerChatAction } from "./chat-actions.mjs";
import { postSimpleCard } from "./cards.mjs";
import {
  getPartyActors, rollSkillCheck, toggleCondition, rollBuiltin40kTable
} from "./adapter.mjs";
import { buildGmScreenContext, bindGmScreenDom } from "./gm-screen-context.mjs";
import {
  runQuickCombat,
  openCatalogForActor,
  launchGmApp,
  openCorruptionRiteDialog,
  openQuickVitalDialog,
  openPickStatusDialog,
  openGrantRewardDialog,
  openBulkVitalDialog,
  runPartyRestDialog,
  runSecretRollDialog,
  runSecretGroupCheck
} from "./gm-screen-actions.mjs";

const BaseApp = makeAppBase();
const LIGHT_ORDER = ["bright", "normal", "dim", "dark"];
const WX_LAYER_ORDER = ["above", "belowTokens", "belowAssets"];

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
  _worldNoteTimer = null;
  _sceneNoteTimer = null;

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
    return buildGmScreenContext(this, options);
  }

  _onRender(context, options) {
    super._onRender?.(context, options);
    globalThis.document?.getElementById?.("wh-gmc-launcher")?.classList?.add("is-open");
    const el = this.element;
    if (!el) return;
    decorateApp(el);
    bindGmScreenDom(this, el, context, options);
  }

  _cleanupTimersAndWeather() {
    clearTimeout(this._worldNoteTimer);
    this._worldNoteTimer = null;
    clearTimeout(this._sceneNoteTimer);
    this._sceneNoteTimer = null;
    clearCanvasWeatherPreview();
    globalThis.document?.getElementById?.("wh-gmc-launcher")?.classList?.remove("is-open");
  }

  _onClose(options) {
    this._cleanupTimersAndWeather();
    return super._onClose?.(options);
  }

  async close(options) {
    this._cleanupTimersAndWeather();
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
    if (await runQuickCombat(ev)) this.render({ parts: ["head"] });
  }

  static async #onLaunch(_ev, target) {
    return launchGmApp(target.dataset.app);
  }

  static async #onGrantItemFromPack(_ev, target) {
    const actor = this.#actorFromTarget(target);
    if (actor) return openCatalogForActor(actor);
  }

  static async #onOpenCorruptionRite(_ev, target) {
    return openCorruptionRiteDialog(this.#actorFromTarget(target));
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
    if (await openQuickVitalDialog(this.#actorFromTarget(target))) this.render({ parts: ["party"] });
  }

  static async #onPickStatus(_ev, target) {
    if (await openPickStatusDialog(this.#actorFromTarget(target))) this.render({ parts: ["party"] });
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
    if (await openGrantRewardDialog(this.#selectedPartyActors())) this.render({ parts: ["party"] });
  }

  static async #onBulkVital() {
    if (await openBulkVitalDialog(this.#selectedPartyActors())) this.render({ parts: ["party"] });
  }

  static async #onPartyRest() {
    if (await runPartyRestDialog(this.#selectedPartyActors())) this.render({ parts: ["party"] });
  }

  static async #onSecretRoll() {
    await runSecretRollDialog();
  }

  static async #onSecretGroupCheck() {
    await runSecretGroupCheck(this.#selectedPartyActors(), this.checkSkill, this.checkMod);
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
