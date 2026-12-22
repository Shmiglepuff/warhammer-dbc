// module/apps/gm-console/clocks-timers.mjs
// Часы прогресса (SVG + #wh-clocks-hud справа сверху) и Синхронный таймер обратного отсчёта (#wh-countdown-hud).

import {
  GMC_TPL, esc, setting, makeAppBase, decorateApp, refuse, randomId, ensureGmcTemplates
} from "./util.mjs";
import { setWorldSetting, broadcast } from "./sockets.mjs";

const BaseApp = makeAppBase();
const CLOCKS_SETTING = "gmcProgressClocks";
const CLOCK_COLORS = {
  gold: "var(--cs-rim-hi, #d8b45a)",
  crimson: "var(--wh-fail, #c93838)",
  warp: "#9b59d0",
  emerald: "var(--wh-ok, #3bb26f)",
  steel: "#5da0c9"
};

/** Сгенерировать чистый SVG-циферблат часов (4..12 сегментов). */
export function buildClockSvg(segments = 6, filled = 0, colorKey = "gold") {
  const n = Math.max(2, Math.min(12, Math.round(Number(segments) || 6)));
  const f = Math.max(0, Math.min(n, Math.round(Number(filled) || 0)));
  const fillCol = CLOCK_COLORS[colorKey] || CLOCK_COLORS.gold;
  const cx = 18; const cy = 18; const r = 15;
  let paths = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="var(--cs-bg-0, #0c1017)" stroke="var(--cs-line, rgba(226,197,126,0.55))" stroke-width="1.3"/>`;
  for (let i = 0; i < n; i++) {
    const a0 = (-Math.PI / 2) + (i * 2 * Math.PI) / n;
    const a1 = (-Math.PI / 2) + ((i + 1) * 2 * Math.PI) / n;
    const x0 = (cx + r * Math.cos(a0)).toFixed(2);
    const y0 = (cy + r * Math.sin(a0)).toFixed(2);
    const x1 = (cx + r * Math.cos(a1)).toFixed(2);
    const y1 = (cy + r * Math.sin(a1)).toFixed(2);
    const large = (a1 - a0) > Math.PI ? 1 : 0;
    const active = i < f;
    paths += `<path d="M ${cx} ${cy} L ${x0} ${y0} A ${r} ${r} 0 ${large} 1 ${x1} ${y1} Z" fill="${active ? fillCol : "transparent"}" fill-opacity="${active ? "0.88" : "0"}" stroke="var(--cs-line, rgba(226,197,126,0.55))" stroke-width="1"/>`;
  }
  return `<svg viewBox="0 0 36 36" width="32" height="32" aria-hidden="true">${paths}</svg>`;
}

export function readClocksStore() {
  const raw = setting(CLOCKS_SETTING, null);
  const clocks = Array.isArray(raw?.clocks) ? globalThis.foundry.utils.deepClone(raw.clocks) : [];
  return { v: 1, clocks };
}

export async function saveClocksStore(store) {
  if (!globalThis.game?.user?.isGM) return;
  await setWorldSetting(CLOCKS_SETTING, store);
  renderClocksHud();
}

export async function createClock({ name = "Новые часы", segments = 6, color = "gold", pinned = true, visibleToPlayers = true } = {}) {
  if (!globalThis.game?.user?.isGM) return null;
  const store = readClocksStore();
  const clk = {
    id: randomId(8),
    name: String(name || "Часы").trim(),
    segments: Math.max(2, Math.min(12, Number(segments) || 6)),
    filled: 0,
    color: CLOCK_COLORS[color] ? color : "gold",
    pinned: Boolean(pinned),
    visibleToPlayers: Boolean(visibleToPlayers)
  };
  store.clocks.push(clk);
  await saveClocksStore(store);
  return clk;
}

export async function tickClock(idOrName, delta = 1) {
  if (!globalThis.game?.user?.isGM) return null;
  const store = readClocksStore();
  const q = String(idOrName || "").trim().toLowerCase();
  if (!q) return null;
  const exact = store.clocks.filter(c => c.name.toLowerCase() === q);
  const matches = exact.length ? exact : store.clocks.filter(c => c.name.toLowerCase().includes(q));
  const clk = store.clocks.find(c => c.id === idOrName) || (matches.length === 1 ? matches[0] : null);
  if (!clk) return null;
  clk.filled = Math.max(0, Math.min(clk.segments, (Number(clk.filled) || 0) + (Number(delta) || 0)));
  await saveClocksStore(store);
  if (clk.filled >= clk.segments && delta > 0) {
    globalThis.ui?.notifications?.warn?.(`Часы «${clk.name}» заполнены (${clk.filled}/${clk.segments})!`);
  }
  return clk;
}

/** Отрисовка #wh-clocks-hud (справа сверху, левее сайдбара). */
export function renderClocksHud() {
  if (typeof document === "undefined") return;
  const isGM = Boolean(globalThis.game?.user?.isGM);
  const store = readClocksStore();
  const visible = store.clocks.filter(c => c.pinned && (isGM || c.visibleToPlayers));
  let hud = document.getElementById("wh-clocks-hud");
  if (!visible.length) {
    hud?.remove();
    return;
  }
  if (!hud) {
    hud = document.createElement("aside");
    hud.id = "wh-clocks-hud";
    hud.setAttribute("aria-label", "Часы прогресса");
    document.body.append(hud);
  }
  hud.innerHTML = visible.map(c => `
    <div class="gmc-clock-chip${c.visibleToPlayers ? "" : " is-secret"}" data-clock-id="${esc(c.id)}" data-tooltip="${esc(c.name)}: ${c.filled}/${c.segments}${isGM ? " (ЛКМ +1, ПКМ −1)" : ""}">
      <div class="gmc-clock-svg">${buildClockSvg(c.segments, c.filled, c.color)}</div>
      <div class="gmc-clock-meta">
        <b>${esc(c.name)}</b>
        <small>${c.filled} / ${c.segments}${c.visibleToPlayers ? "" : " · ГМ"}</small>
      </div>
    </div>`).join("");

  if (isGM && !hud.dataset.gmcWired) {
    hud.dataset.gmcWired = "1";
    hud.addEventListener("click", (ev) => {
      const chip = ev.target instanceof Element ? ev.target.closest("[data-clock-id]") : null;
      if (chip) tickClock(chip.dataset.clockId, 1);
    });
    hud.addEventListener("contextmenu", (ev) => {
      const chip = ev.target instanceof Element ? ev.target.closest("[data-clock-id]") : null;
      if (!chip) return;
      ev.preventDefault();
      tickClock(chip.dataset.clockId, -1);
    });
  }
}

/* -------------------------------------------------------------------------- */
/*  Синхронный таймер обратного отсчёта (#wh-countdown-hud)                   */
/* -------------------------------------------------------------------------- */

const timerState = { endAt: 0, label: "", interval: null, active: false, lastSecs: -1, lastLabel: null };

function renderCountdownHud() {
  if (typeof document === "undefined") return;
  let el = document.getElementById("wh-countdown-hud");
  if (!timerState.active) {
    el?.remove();
    timerState.lastSecs = -1;
    timerState.lastLabel = null;
    return;
  }
  const remMs = Math.max(0, timerState.endAt - Date.now());
  const secs = Math.ceil(remMs / 1000);
  const mm = String(Math.floor(secs / 60)).padStart(2, "0");
  const ss = String(secs % 60).padStart(2, "0");
  const isGM = Boolean(globalThis.game?.user?.isGM);
  if (!el) {
    el = document.createElement("div");
    el.id = "wh-countdown-hud";
    el.setAttribute("role", "timer");
    el.innerHTML = `<i class="fa-solid fa-stopwatch" style="color:var(--gmc-rim-hi)"></i>
      <span class="gmc-cd-time">${mm}:${ss}</span>
      <span class="gmc-cd-lbl"></span>
      ${isGM ? `<button type="button" class="gmc-ico-btn" data-cd-stop="1" title="Остановить таймер"><i class="fa-solid fa-xmark"></i></button>` : ""}`;
    if (isGM) {
      el.dataset.gmcWired = "1";
      el.addEventListener("click", (ev) => {
        if (ev.target instanceof Element && ev.target.closest("[data-cd-stop]")) stopSyncedTimer();
      });
    }
    document.body.append(el);
    timerState.lastSecs = -1;
    timerState.lastLabel = null;
  }
  if (timerState.lastLabel !== timerState.label) {
    timerState.lastLabel = timerState.label;
    const lblEl = el.querySelector(".gmc-cd-lbl");
    if (lblEl) {
      lblEl.textContent = timerState.label;
      lblEl.hidden = !timerState.label;
    }
  }
  if (timerState.lastSecs !== secs) {
    timerState.lastSecs = secs;
    el.classList.toggle("is-urgent", secs <= 10);
    const timeEl = el.querySelector(".gmc-cd-time");
    if (timeEl) timeEl.textContent = `${mm}:${ss}`;
  }
  if (remMs <= 0) {
    clearInterval(timerState.interval);
    timerState.interval = null;
    import("./soundboard.mjs").then(m => m.playLocalSfx?.({ key: "klaxon" })).catch(() => {});
    setTimeout(() => {
      if (timerState.endAt <= Date.now()) {
        timerState.active = false;
        renderCountdownHud();
      }
    }, 3500);
  }
}

export function handleTimerBroadcast(data = {}) {
  if (data.op === "stop") {
    clearInterval(timerState.interval);
    timerState.interval = null;
    timerState.active = false;
    renderCountdownHud();
    return;
  }
  if (data.op === "start") {
    const durationMs = Math.max(1000, Number(data.durationMs) || 60000);
    timerState.endAt = Date.now() + durationMs;
    timerState.label = String(data.label || "");
    timerState.active = true;
    clearInterval(timerState.interval);
    renderCountdownHud();
    timerState.interval = setInterval(renderCountdownHud, 250);
  }
}

export function startSyncedTimer({ seconds = 60, label = "Обратный отсчёт" } = {}) {
  if (!globalThis.game?.user?.isGM) return refuse("Таймер запускает только ГМ.");
  const payload = { op: "start", durationMs: Math.max(5, Number(seconds) || 60) * 1000, label: String(label || "") };
  handleTimerBroadcast(payload);
  broadcast("gmTimer", payload);
}

export function stopSyncedTimer() {
  if (!globalThis.game?.user?.isGM) return;
  const payload = { op: "stop" };
  handleTimerBroadcast(payload);
  broadcast("gmTimer", payload);
}

export function openClocksTimers() {
  if (!globalThis.game?.user?.isGM) return refuse("Окно часов доступно только ГМу.");
  const app = globalThis.foundry?.applications?.instances?.get?.("wh-gmc-clocks") ?? new ClocksTimersApp();
  app.render({ force: true });
  return app;
}

export class ClocksTimersApp extends BaseApp {
  static DEFAULT_OPTIONS = {
    id: "wh-gmc-clocks",
    classes: ["warhammer-dbc", "wh-gmc-app", "wh-gmc-clocks"],
    window: { title: "Часы Прогресса и Таймер", icon: "fa-solid fa-clock", resizable: true },
    position: { width: 540, height: 520 },
    actions: {
      quickTimer: ClocksTimersApp.#onQuickTimer,
      startCustomTimer: ClocksTimersApp.#onStartCustomTimer,
      stopTimer: ClocksTimersApp.#onStopTimer,
      addClock: ClocksTimersApp.#onAddClock,
      tickClock: ClocksTimersApp.#onTickClock,
      togglePin: ClocksTimersApp.#onTogglePin,
      toggleVis: ClocksTimersApp.#onToggleVis,
      deleteClock: ClocksTimersApp.#onDeleteClock
    }
  };

  static PARTS = {
    main: { template: `${GMC_TPL}/clocks-timers.hbs` }
  };

  async _prepareContext() {
    await ensureGmcTemplates([`${GMC_TPL}/clocks-timers.hbs`]);
    const store = readClocksStore();
    return {
      timerLabel: timerState.label || "",
      clocks: store.clocks.map(c => ({ ...c, svg: buildClockSvg(c.segments, c.filled, c.color) }))
    };
  }

  _onRender(ctx, opts) {
    super._onRender?.(ctx, opts);
    decorateApp(this.element);
  }

  static #onQuickTimer(_ev, target) {
    const label = this.element?.querySelector("input[name='cdLabel']")?.value?.trim() || "Таймер";
    startSyncedTimer({ seconds: Number(target.dataset.sec) || 60, label });
  }

  static #onStartCustomTimer() {
    const label = this.element?.querySelector("input[name='cdLabel']")?.value?.trim() || "Обратный отсчёт";
    const sec = Number(this.element?.querySelector("input[name='cdSec']")?.value) || 60;
    startSyncedTimer({ seconds: sec, label });
  }

  static #onStopTimer() { stopSyncedTimer(); }

  static async #onAddClock() {
    const DialogV2 = globalThis.foundry?.applications?.api?.DialogV2;
    const data = await DialogV2.prompt({
      window: { title: "Новые Часы прогресса" },
      classes: ["warhammer-dbc", "wh-gmc-dlg"],
      content: `<div class="gmc-form-grid">
        <label class="gmc-span2"><span>Название часов</span><input type="text" name="name" placeholder="Охота Инквизиции…" autofocus></label>
        <label><span>Сегменты</span><select name="segments"><option value="4">4</option><option value="6" selected>6</option><option value="8">8</option><option value="10">10</option><option value="12">12</option></select></label>
        <label><span>Цвет</span><select name="color"><option value="gold">Золото</option><option value="crimson">Багряный</option><option value="warp">Варп</option><option value="emerald">Изумруд</option><option value="steel">Сталь</option></select></label>
        <label style="flex-direction:row;align-items:center;gap:6px"><input type="checkbox" name="pinned" checked><span>На HUD</span></label>
        <label style="flex-direction:row;align-items:center;gap:6px"><input type="checkbox" name="vis" checked><span>Видно игрокам</span></label>
      </div>`,
      ok: {
        label: "Создать",
        callback: (_e, btn) => {
          const f = btn.form.elements;
          return { name: f.name.value.trim() || "Часы", segments: Number(f.segments.value) || 6, color: f.color.value, pinned: f.pinned.checked, visibleToPlayers: f.vis.checked };
        }
      },
      rejectClose: false
    });
    if (!data) return;
    await createClock(data);
    this.render();
  }

  static async #onTickClock(_ev, target) {
    await tickClock(target.dataset.id, Number(target.dataset.delta) || 1);
    this.render();
  }

  static async #onTogglePin(_ev, target) {
    const store = readClocksStore();
    const c = store.clocks.find(x => x.id === target.dataset.id);
    if (!c) return;
    c.pinned = !c.pinned;
    await saveClocksStore(store);
    this.render();
  }

  static async #onToggleVis(_ev, target) {
    const store = readClocksStore();
    const c = store.clocks.find(x => x.id === target.dataset.id);
    if (!c) return;
    c.visibleToPlayers = !c.visibleToPlayers;
    await saveClocksStore(store);
    this.render();
  }

  static async #onDeleteClock(_ev, target) {
    const store = readClocksStore();
    store.clocks = store.clocks.filter(x => x.id !== target.dataset.id);
    await saveClocksStore(store);
    this.render();
  }
}
