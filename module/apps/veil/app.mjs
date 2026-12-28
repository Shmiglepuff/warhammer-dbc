// module/apps/veil/app.mjs
// Класс VeilMystic (глобальное окно «Завеса и Мистика»), открытие и хуки обновления/выгрузки сцены.

import { isVeilBootWired } from "./boot.mjs";
import { VEIL_FACTORS, VEIL_EVENTS, WARP_GODS, warpGod, defaultVeil, veilTotal, veilLevelInfo, veilNavMod } from "../../constants/veil.mjs";
import { resolveVeilContainer } from "../../constants/scene-nexus.mjs";
import { readVeil, writeVeil } from "../../helpers/veil-state.mjs";
import { refreshVeilOverlay, stopVeilOverlay, getVeilFxMode, triggerVeilBurst } from "../veil-overlay.mjs";
import { chatMode, applyChatMode, clamp } from "../../helpers/utils.mjs";
import { esc } from "../../helpers/html.mjs";
import { WhAppBase } from "../../sheets/v2/legacy-app.mjs";
import { VEIL_SUBTEMPLATES, ensureTemplates } from "../../helpers/template-loader.mjs";
import { ensureStyles } from "../../helpers/lazy-css.mjs";
import {
  _newJourney, _newRitual, _tarotSlots, _newDefile,
  currentScene, veilContainerLabel, veilSigil, navigatorsList, resolveNavigator, ritualActorsList
} from "./state.mjs";
import {
  tarotUsedN, tarotRollSlot, tarotRandomAll, tarotHint,
  buildTarotData, postTarotReading, openTarotRitualDialog, wireTarotListeners, openCardImage
} from "./tarot.mjs";
import {
  getDefileWeaponSync, clearDefileCache, buildDefileData, runDefileRitual, runDefileApply, wireDefileListeners
} from "./defile.mjs";
import {
  journeySkillTotal, buildJourneyData, occNavMod, rollNavTest, postJourneyCard,
  rollNavigation, postNavPower, journeyActions, wireJourneyListeners
} from "./warp-journey.mjs";
import {
  buildRitualData, applyPresetToRitual, resolveRitualFailure, castRitual, wireRitualListeners
} from "./rituals.mjs";

export { openCardImage };

let _veil = null;

export class VeilMystic extends WhAppBase {
  static get defaultOptions() {
    return foundry.utils.mergeObject(super.defaultOptions, {
      id: "wh-veil",
      classes: ["warhammer-dbc", "wh-holo", "wh-veil"],
      title: "Завеса и Мистика",
      template: "systems/warhammer-dbc/templates/apps/veil.hbs",
      width: Math.min(1100, (globalThis.innerWidth || 1200) - 60),
      height: Math.min(760, (globalThis.innerHeight || 900) - 60),
      resizable: true,
      scrollY: [".wh-veil-scroll"]
    });
  }

  constructor(...args) {
    super(...args);
    this._uiState = { tab: "veil", navId: "", godPicker: false, scope: null };
    this.ritual = _newRitual();
    this.journey = _newJourney();
    this.tarot = { subtab: "reading", spread: "cross", question: "", teomant: "", quirit: "", variation: 0, lastRitual: null, slots: _tarotSlots("cross") };
    this.defile = _newDefile();
    this._defileWeaponCache = new Map();
    this._defileWeaponLoading = new Set();
    this._busy = false;
  }

  async _runGuarded(key, fn) {
    if (this._busy) return;
    this._busy = true;
    try {
      return await fn();
    } catch (err) {
      console.error(`warhammer-dbc | VeilMystic (${key}):`, err);
      ui.notifications?.error(`Завеса: ${err?.message || "ошибка выполнения действия"}`);
    } finally {
      this._busy = false;
    }
  }

  _navigators() { return navigatorsList(); }
  _ritualActors() { return ritualActorsList(); }
  _ritualData() { return buildRitualData(this); }
  _jSkillTotal(actor, value) { return journeySkillTotal(actor, value); }
  _journeyData() { return buildJourneyData(this); }

  async getData() {
    await Promise.all([ensureStyles(["veil", "veil-rt"]), ensureTemplates(VEIL_SUBTEMPLATES)]);
    const scene = currentScene();
    const scope = this._uiState.scope || null;
    const container = resolveVeilContainer(scene, scope);
    const v = readVeil(scene, scope);
    const total = veilTotal(v);
    const info = veilLevelInfo(total);
    const isGM = game.user.isGM;

    const factors = VEIL_FACTORS.map(f => ({
      key: f.key, label: f.label, value: f.value,
      signed: (f.value > 0 ? "+" : "") + f.value,
      pos: f.value > 0, neg: f.value < 0,
      group: f.group || "",
      active: !!v.factors[f.key]
    }));

    const rituals = (v.rituals || []).map((r, i) => ({
      idx: i, name: r.name || "Ритуал", delta: Number(r.delta) || 0,
      signed: ((Number(r.delta) || 0) > 0 ? "+" : "") + (Number(r.delta) || 0),
      active: !!r.active
    }));

    const log = (v.log || []).slice(0, 12).map(e => ({
      signed: ((Number(e.delta) || 0) > 0 ? "+" : "") + (Number(e.delta) || 0),
      pos: (Number(e.delta) || 0) > 0, neg: (Number(e.delta) || 0) < 0,
      note: e.note || "", when: e.time ? new Date(e.time).toLocaleTimeString("ru") : ""
    }));

    const navs = this._navigators();
    const navActor = resolveNavigator(this);
    const navId = navActor?.id || "";
    const isNavTab = this._uiState.tab === "nav";
    const journeyData = isNavTab ? this._journeyData() : null;
    const navSkillTot = isNavTab ? this._jSkillTotal(navActor, this.journey.navSkill) : 0;
    const navPowers = navActor
      ? navActor.items.filter(i => i.type === "navigatorPower").map(i => ({
          id: i.id, name: i.name,
          testChar: i.system.testChar || "", testMod: i.system.testMod || 0,
          action: i.system.action || "", range: i.system.range || "",
          sustainable: !!i.system.sustainable,
          effect: i.system.effect || i.system.description || ""
        }))
      : [];

    const gauge = clamp(50 + total * 9, 0, 100);
    const godMeta = warpGod(v.god);
    const godColor = godMeta?.color || "";
    const gods = WARP_GODS.map(g => ({ key: g.key, label: g.label, color: g.color, selected: g.key === v.god }));
    const veilFxMode = getVeilFxMode();

    return {
      isGM,
      tab: this._uiState.tab,
      isVeil: this._uiState.tab === "veil",
      isRituals: this._uiState.tab === "rituals",
      isNav: this._uiState.tab === "nav",
      isTarot: this._uiState.tab === "tarot",
      isDefile: this._uiState.tab === "defile",
      tarot: this._uiState.tab === "tarot" ? this._tarotData() : null,
      defile: this._uiState.tab === "defile" ? this._defileData() : null,
      sceneName: veilContainerLabel(scene, scope),
      isSubgroupScope: container.kind === "subgroup",
      subHasOverride: Boolean(container.kind === "subgroup" && container.hasOverride),
      base: v.base, manual: v.manual,
      total, totalSigned: (total > 0 ? "+" : "") + total,
      tier: info.tier, levelLabel: info.label, consequence: info.consequence,
      gauge,
      veilFxMode,
      fxIsFull: veilFxMode === "full",
      fxIsAtmo: veilFxMode === "atmosphere",
      fxIsOff: veilFxMode === "off",
      god: v.god, godMeta, godColor, gods, godPickerOpen: this._uiState.godPicker,
      ritual: this._uiState.tab === "rituals" ? this._ritualData() : null,
      journey: journeyData,
      ...veilSigil(total),
      activeFactors: factors.filter(f => f.active).length,
      factors, rituals, log,
      anomalies: Array.isArray(v.anomalies) ? v.anomalies : [],
      events: VEIL_EVENTS,
      navigators: navs.map(a => ({ id: a.id, name: a.name, selected: a.id === navId })),
      hasNav: !!navActor,
      navName: navActor?.name || "",
      navHouse: navActor?.system?.navigatorHouse || "",
      navSkillTotal: navSkillTot,
      navMod: veilNavMod(total) + (journeyData?.riftActive ? (journeyData.riftHazard?.navPenalty || 0) : 0),
      navPowers,
      navPowerCount: navPowers.length
    };
  }

  // ── Таро ──
  _tarotUsedN(except = -1) { return tarotUsedN(this.tarot, except); }
  _tarotRollSlot(i) { tarotRollSlot(this.tarot, i); }
  _tarotRandomAll() { tarotRandomAll(this.tarot); }
  _tarotHint() { return tarotHint(this.tarot); }
  _tarotData() { return buildTarotData(this.tarot); }
  _tarotPost() { postTarotReading(this.tarot); }
  _tarotRitual(onDone = null) { openTarotRitualDialog(this.tarot, onDone); }

  // ── Осквернение ──
  _defileWeapon() { return getDefileWeaponSync(this); }
  _defileData() { return buildDefileData(this); }
  async _defileRitual() { return this._runGuarded("defileRitual", () => runDefileRitual(this)); }
  async _defileApply() { return this._runGuarded("defileApply", () => runDefileApply(this)); }

  // ── Навигация / Варп-путешествие ──
  _journeyNav() { return resolveNavigator(this); }
  _occNavMod() { return occNavMod(this.journey); }
  async _roll(eff) { return rollNavTest(eff); }
  async _jPost(title, tier, body, rolls = []) { return postJourneyCard(title, tier, body, rolls); }
  async _rollNavigation() { return this._runGuarded("rollNavigation", () => rollNavigation(this)); }
  async _postNavPower(id) { return this._runGuarded("postNavPower", () => postNavPower(this, id)); }
  async _rollStability() { return this._runGuarded("rollStability", () => journeyActions.rollStability(this)); }
  async _rollDuration() { return this._runGuarded("rollDuration", () => journeyActions.rollDuration(this)); }
  async _readOmens() { return this._runGuarded("readOmens", () => journeyActions.readOmens(this)); }
  async _enterWarp() { return this._runGuarded("enterWarp", () => journeyActions.enterWarp(this)); }
  async _findBeacon() { return this._runGuarded("findBeacon", () => journeyActions.findBeacon(this)); }
  async _directShip() { return this._runGuarded("directShip", () => journeyActions.directShip(this)); }
  async _warpEncounter() { return this._runGuarded("warpEncounter", () => journeyActions.warpEncounter(this)); }
  async _warpInvasion() { return this._runGuarded("warpInvasion", () => journeyActions.warpInvasion(this)); }
  async _exitWarp() { return this._runGuarded("exitWarp", () => journeyActions.exitWarp(this)); }
  async _warpStorm() { return this._runGuarded("warpStorm", () => journeyActions.warpStorm(this)); }

  // ── Ритуалы ──
  _applyPreset(idxStr) { applyPresetToRitual(this, idxStr); }
  async _castRitual() { return this._runGuarded("castRitual", () => castRitual(this)); }
  async _ritualFailure(R, failures, prMax, allRolls) { return resolveRitualFailure(R, failures, prMax, allRolls); }

  async close(options) {
    clearDefileCache(this);
    if (_veil === this) _veil = null;
    return super.close(options);
  }

  activateListeners(html) {
    super.activateListeners(html);
    const el = html instanceof HTMLElement ? html : (html?.[0] ?? html);
    const rr = () => this.render(false);
    const isGM = game.user.isGM;

    el.querySelectorAll("[data-tab]").forEach(b =>
      b.addEventListener("click", () => { this._uiState.tab = b.dataset.tab; rr(); }));

    if (this._uiState.tab === "tarot") wireTarotListeners(this, el, rr);
    if (this._uiState.tab === "defile") wireDefileListeners(this, el, rr);

    wireJourneyListeners(this, el, rr);
    wireRitualListeners(this, el, rr);

    // Личный режим визуальных эффектов Завесы (доступен всем игрокам и ГМу)
    el.querySelectorAll("[data-fx-mode]").forEach(btn => btn.addEventListener("click", async () => {
      const m = btn.dataset.fxMode;
      if (!m) return;
      try { await game.settings.set("warhammer-dbc", "veilFxMode", m); } catch { /* ignore */ }
      refreshVeilOverlay();
      rr();
    }));

    if (!isGM) return;

    const scene = currentScene();
    const scope = this._uiState.scope || null;
    const _read = () => readVeil(scene, scope);
    const _write = (v) => writeVeil(scene, v, scope);

    el.querySelector("[data-act=clearSubVeil]")?.addEventListener("click", async () => {
      const c = resolveVeilContainer(scene, scope);
      if (c?.kind === "subgroup" && typeof c.clear === "function") {
        await c.clear();
        rr();
      }
    });

    el.querySelector("[data-act=godpick]")?.addEventListener("click", () => {
      this._uiState.godPicker = !this._uiState.godPicker; rr();
    });
    el.querySelectorAll("[data-setgod]").forEach(b => b.addEventListener("click", async () => {
      this._uiState.godPicker = false;
      const v = _read(); v.god = b.dataset.setgod || ""; await _write(v);
    }));

    el.querySelectorAll("[data-factor]").forEach(cb => cb.addEventListener("change", async e => {
      const key = cb.dataset.factor;
      const grp = cb.dataset.group || "";
      const v = _read();
      v.factors[key] = e.target.checked;
      if (grp && e.target.checked) {
        for (const f of VEIL_FACTORS) if (f.group === grp && f.key !== key) v.factors[f.key] = false;
      }
      await _write(v);
    }));

    el.querySelector("[name=base]")?.addEventListener("change", async e => {
      const v = _read(); v.base = parseInt(e.target.value) || 0; await _write(v);
    });
    el.querySelector("[name=manual]")?.addEventListener("change", async e => {
      const v = _read(); v.manual = parseInt(e.target.value) || 0; await _write(v);
    });
    el.querySelectorAll("[data-nudge]").forEach(b => b.addEventListener("click", async () => {
      const v = _read(); v.manual = (v.manual || 0) + Number(b.dataset.nudge); await _write(v);
    }));

    el.querySelectorAll("[data-event]").forEach(b => b.addEventListener("click", async () => {
      const ev = VEIL_EVENTS.find(x => x.key === b.dataset.event);
      if (!ev) return;
      const v = _read();
      v.manual = (v.manual || 0) + ev.delta;
      v.log = [{ delta: ev.delta, note: ev.label, time: Date.now() }, ...(v.log || [])].slice(0, 30);
      await _write(v);
    }));

    el.querySelector("[data-act=clearlog]")?.addEventListener("click", async () => {
      const v = _read(); v.log = []; await _write(v);
    });
    el.querySelector("[data-act=clearanomalies]")?.addEventListener("click", async () => {
      const v = _read(); v.anomalies = []; await _write(v);
    });
    el.querySelector("[data-act=reset]")?.addEventListener("click", async () => {
      await _write(defaultVeil());
    });
    el.querySelector("[data-act=announce]")?.addEventListener("click", () => this._announce());
    el.querySelector("[data-act=burst]")?.addEventListener("click", async () => {
      const v = _read();
      v.lastBurst = { at: Date.now(), intensity: 1.25, god: v.god || "", label: "ТРЕВОГА // ПРОРЫВ ЗАВЕСЫ" };
      await _write(v);
      refreshVeilOverlay();
    });

    el.querySelector("[data-act=ritualAdd]")?.addEventListener("click", async () => {
      const v = _read();
      v.rituals = [...(v.rituals || []), { name: "Новый ритуал", delta: -1, active: true }];
      await _write(v);
    });
    el.querySelectorAll("[data-ritual-name]").forEach(inp => inp.addEventListener("change", async e => {
      const i = Number(inp.dataset.ritualName); const v = _read();
      if (v.rituals[i]) { v.rituals[i].name = e.target.value; await _write(v); }
    }));
    el.querySelectorAll("[data-ritual-delta]").forEach(inp => inp.addEventListener("change", async e => {
      const i = Number(inp.dataset.ritualDelta); const v = _read();
      if (v.rituals[i]) { v.rituals[i].delta = parseInt(e.target.value) || 0; await _write(v); }
    }));
    el.querySelectorAll("[data-ritual-active]").forEach(cb => cb.addEventListener("change", async e => {
      const i = Number(cb.dataset.ritualActive); const v = _read();
      if (v.rituals[i]) { v.rituals[i].active = e.target.checked; await _write(v); }
    }));
    el.querySelectorAll("[data-ritual-del]").forEach(b => b.addEventListener("click", async () => {
      const i = Number(b.dataset.ritualDel); const v = _read();
      v.rituals.splice(i, 1); await _write(v);
    }));
  }

  _announce() {
    const scene = currentScene();
    const scope = this._uiState.scope || null;
    const v = readVeil(scene, scope);
    const total = veilTotal(v);
    const info = veilLevelInfo(total);
    const active = VEIL_FACTORS.filter(f => v.factors[f.key])
      .map(f => `${f.label} (${f.value > 0 ? "+" : ""}${f.value})`);
    const rituals = (v.rituals || []).filter(r => r.active)
      .map(r => `${esc(r.name)} (${(Number(r.delta) || 0) > 0 ? "+" : ""}${Number(r.delta) || 0})`);
    const factorsHtml = active.length ? `<div class="wv-chat-factors">${active.map(esc).join(" · ")}</div>` : "";
    const ritualsHtml = rituals.length ? `<div class="wv-chat-factors">Ритуалы: ${rituals.join(" · ")}</div>` : "";
    ChatMessage.create(applyChatMode({
      speaker: { alias: "Завеса" },
      content: `<div class="wh-veil-chat wv-tier-${info.tier}">
        <div class="wv-chat-head">◈ ИСТОНЧЕНИЕ ЗАВЕСЫ ◈</div>
        <div class="wv-chat-scene">${esc(veilContainerLabel(scene, scope))}</div>
        <div class="wv-chat-total">${total > 0 ? "+" : ""}${total}</div>
        <div class="wv-chat-label">${esc(info.label)}</div>
        ${factorsHtml}${ritualsHtml}
        <div class="wv-chat-cons">${esc(info.consequence)}</div>
      </div>`
    }, chatMode()));
  }
}

export function openVeilMystic(tab = null, scope = null) {
  if (!_veil) _veil = new VeilMystic();
  if (tab && typeof tab === "object") {
    _veil._uiState.scope = tab.groupId ? { groupId: tab.groupId, subId: tab.subId || "" } : null;
    _veil._uiState.tab = tab.tab || "veil";
  } else {
    _veil._uiState.scope = scope?.groupId ? { groupId: scope.groupId, subId: scope.subId || "" } : null;
    if (tab) _veil._uiState.tab = tab;
  }
  _veil.render(true);
  return _veil;
}

export function openTarotReader() { return openVeilMystic("tarot"); }

export function refreshVeilWindow() { if (_veil?.rendered) _veil.render(false); }

const _veilFallbackHooks = [];
let _veilFallbackAbort = null;

if (!isVeilBootWired() && !globalThis.__whVeilFallbackWired) {
  globalThis.__whVeilFallbackWired = true;
  if (globalThis.Hooks?.once) {
    Hooks.once("ready", () => {
      if (typeof document !== "undefined") {
        _veilFallbackAbort?.abort();
        _veilFallbackAbort = typeof AbortController === "function" ? new AbortController() : null;
        document.addEventListener("click", (ev) => {
          const img = ev.target?.closest?.("img.tr-pv-art, img.tr-gc-art, img.tc-art");
          if (!img) return;
          openCardImage(img.getAttribute("src"), img.dataset.title || "Карта");
        }, _veilFallbackAbort ? { signal: _veilFallbackAbort.signal } : undefined);
      }
      refreshVeilOverlay();
    });
  }
  if (globalThis.Hooks?.on) {
    _veilFallbackHooks.push(["updateScene", Hooks.on("updateScene", (scene) => {
      if (scene?.id === currentScene()?.id) {
        if (_veil?.rendered) _veil.render(false);
        refreshVeilOverlay();
      }
    })]);
    _veilFallbackHooks.push(["canvasReady", Hooks.on("canvasReady", () => {
      if (_veil?.rendered) _veil.render(false);
      refreshVeilOverlay();
    })]);
    _veilFallbackHooks.push(["canvasTearDown", Hooks.on("canvasTearDown", () => {
      stopVeilOverlay();
    })]);
  }
}
