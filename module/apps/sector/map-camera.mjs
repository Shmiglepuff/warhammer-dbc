// module/apps/sector/map-camera.mjs
// Камера карты сектора и слоя звёздной системы: viewBox, анимации с корректной отменой, вход/выход в систему.

import { systemLayerHTML, systemBackdrop } from "../sector-system.mjs";
import { fleetList } from "../sector-fleet.mjs";
import { esc } from "../../helpers/html.mjs";
import { EL_ID, D, RT, CB, atlasRaw, atlasSize, fitViewRect, maxZoomW, isGmView, isActorVisibleInCurrentView } from "./state-storage.mjs";
import { CX, CY, masked } from "./system-look.mjs";
import { applyMapParallax, updateScaleBar } from "./map-backdrop.mjs";
import { renderMap as renderSvgMap, drawDraft as drawSvgDraft } from "./map-svg.mjs";
import {
  isHololithMode, syncHololith, pauseHololith, holoCamera, holoWake,
  holoCenterOn, holoAnimateToRect, holoFit, resetHoloCompass
} from "./map-hololith.mjs";
import { playWarpCue, playAuspexPing } from "./holo-audio.mjs";
import { setSystemPingListener, getActiveSystemPings } from "./holo-pings.mjs";
import { wireMapFlight, flyCamera } from "./keyboard-flight.mjs";
import { setGlobesNavPaused } from "./planet-3d.mjs";

// Ленивая подгрузка 3D-оррерия звёздной системы (0 нагрузки при старте Foundry; фоновый idle-прогрев после открытия карты).
let _sys3dMod = null;
let _sys3dLoading = null;
let _sys3dPrefetchScheduled = false;
function loadSystem3D() {
  if (_sys3dMod) return Promise.resolve(_sys3dMod);
  if (!_sys3dLoading) {
    _sys3dLoading = import("./system-3d.mjs")
      .then(m => { _sys3dMod = m; return m; })
      .catch(err => { _sys3dLoading = null; console.warn("warhammer-dbc | lazy system-3d load:", err); return null; });
  }
  return _sys3dLoading;
}

function prefetchSystem3D() {
  if (_sys3dMod || _sys3dLoading || _sys3dPrefetchScheduled || typeof setTimeout !== "function") return;
  _sys3dPrefetchScheduled = true;
  const run = () => { if (D.open && isHololithMode()) loadSystem3D(); };
  if (typeof globalThis.requestIdleCallback === "function") globalThis.requestIdleCallback(run, { timeout: 1200 });
  else setTimeout(run, 450);
}

export function stopSystem3D(release = false) {
  _sys3dMod?.stopSystem3D?.(release);
}

export function disposeSystem3DResources() {
  _sys3dMod?.disposeSystem3DResources?.();
}

export function wireSectorFlight(el) {
  const scope = () => D.open && D.tab === "map" && el.isConnected && !isLayerTransitioning()
    && [D.atlasId, D.layer, D.engine, D.sysId].join("/");
  wireMapFlight(scope, (axis, dt) => {
    if (D.drag && D.drag.mode !== "holo-orbit") return;
    if (isHololithMode()) {
      if (D.layer === "system") return _sys3dMod?.system3DFly(axis, dt);
      flyCamera(holoCamera(), axis, dt);
      holoWake();
    } else if (D.layer === "system") {
      const host = el.querySelector(".sx-sysview");
      if (!host || !RT.svCam) return;
      const speed = (host.clientHeight || 600) * .75 * dt;
      RT.svCam.x -= axis.right * speed;
      RT.svCam.y += axis.forward * speed;
      applyCam(host);
    } else {
      cancelViewAnim();
      const speed = D.view.h * .75 * dt;
      setView({ ...D.view, x: D.view.x + axis.right * speed, y: D.view.y - axis.forward * speed });
    }
  }, code => !code.startsWith("Arrow") && (!code.startsWith("Page") || isHololithMode()));
}

export function system3DFit() {
  _sys3dMod?.system3DFit?.();
}

export function system3DZoom(factor) {
  _sys3dMod?.system3DZoom?.(factor);
}

export function system3DToggleTilt() {
  _sys3dMod?.system3DToggleTilt?.();
}

export function system3DFocusBody(bodyId, ms = 520) {
  if (_sys3dMod) { _sys3dMod.system3DFocusBody(bodyId, ms); return; }
  loadSystem3D().then(m => m?.system3DFocusBody?.(bodyId, ms));
}

let _navTimer = 0;

/** Обновляет масштабную линейку после остановки зума/перетаскивания без пересчёта стилей всего SVG-поддерева. */
function markMapNavigating(svg, rawA) {
  if (!svg) return;
  clearTimeout(_navTimer);
  _navTimer = setTimeout(() => {
    _navTimer = 0;
    updateScaleBar(svg, rawA);
  }, 160);
}

/** Отменяет текущую анимацию камеры и корректно завершает её Promise значением `false`. */
export function cancelViewAnim() {
  holoCamera().cancelFly();
  if (RT.anim) {
    if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(RT.anim);
    RT.anim = 0;
  }
  const resolve = RT.animResolve;
  RT.animResolve = null;
  if (typeof resolve === "function") resolve(false);
}

export function renderActiveMap(el, ctx) {
  const wrap = el?.querySelector?.(".sx-mapwrap");
  const svg = el?.querySelector?.(".sx-map");
  const stage = el?.querySelector?.(".sx-holo-stage");
  if (isHololithMode()) {
    if (syncHololith(el, ctx)) {
      prefetchSystem3D();
      return;
    }
  }
  pauseHololith();
  wrap?.classList.remove("is-hololith");
  resetHoloCompass(wrap);
  if (stage) stage.style.display = "none";
  if (svg) svg.style.display = "";
  renderSvgMap(el, ctx);
}

export function drawActiveDraft(svg) {
  if (isHololithMode()) { holoWake(); return; }
  drawSvgDraft(svg);
}

export function setView(v, _rerender = false) {
  const rawA = atlasRaw();
  const { w: cw, h: ch } = atlasSize(rawA);
  const w = Math.max(220, Math.min(maxZoomW(rawA), v.w)), h = w * (ch / cw);
  const padX = Math.max(240, w * 0.3), padY = Math.max(180, h * 0.3);
  const x = Math.max(-padX, Math.min(cw + padX - w, v.x));
  const y = Math.max(-padY, Math.min(ch + padY - h, v.y));
  D.view = { x, y, w, h };
  const svg = typeof document !== "undefined" ? document.querySelector(`#${EL_ID} .sx-map`) : null;
  if (svg) {
    markMapNavigating(svg, rawA);
    svg.setAttribute("viewBox", `${D.view.x} ${D.view.y} ${D.view.w} ${D.view.h}`);
    applyMapParallax(svg, rawA, { updateBar: false });
  }
}

export function centerOn(p, w) {
  cancelViewAnim();
  if (isHololithMode()) {
    holoCenterOn(p, w, true);
    return;
  }
  const { w: cw, h: ch } = atlasSize(atlasRaw());
  const ww = w ?? Math.min(D.view.w, Math.max(800, cw * 0.4));
  setView({ x: p[0] - ww / 2, y: p[1] - ww * (ch / cw) / 2, w: ww });
}

/** Плавно перемещает viewBox к `to`. Возвращает `true` по завершении и `false` при прерывании. */
export function animateView(to, ms = 320) {
  cancelViewAnim();
  if (isHololithMode()) {
    return holoAnimateToRect(to, ms);
  }
  return new Promise(res => {
    RT.animResolve = res;
    const from = { ...D.view };
    const t0 = performance.now();
    const dur = Math.max(1, Number(ms) || 1);
    const step = now => {
      if (RT.animResolve !== res) return;
      const t = Math.min(1, (now - t0) / dur);
      const e = 1 - Math.pow(1 - t, 3);
      setView({
        x: from.x + (to.x - from.x) * e,
        y: from.y + (to.y - from.y) * e,
        w: from.w + (to.w - from.w) * e
      }, false);
      if (t < 1) {
        RT.anim = requestAnimationFrame(step);
      } else {
        RT.anim = 0;
        RT.animResolve = null;
        res(true);
      }
    };
    RT.anim = requestAnimationFrame(step);
  });
}

/** Только карта (пересборка SVG только при реальном изменении данных/размера, без лишней вспышки при зуме). */
export function scheduleMap(force = false) {
  if (isHololithMode()) { holoWake(); return; }
  clearTimeout(RT.mapT);
  RT.mapT = setTimeout(() => {
    const el = typeof document !== "undefined" ? document.getElementById(EL_ID) : null;
    if (!el || !RT.ctx || !D.open || D.tab !== "map" || D.layer !== "sector") return;
    if (!force) {
      const svg = el.querySelector(".sx-map");
      if (svg?.childElementCount > 0 && RT.lastSvgK) {
        const base = fitViewRect(RT.ctx.A);
        const cw = svg.clientWidth || 1000, ch = svg.clientHeight || 600;
        const curK = Math.max(base.w / cw, base.h / ch);
        if (Math.abs(curK - RT.lastSvgK) < 0.002) {
          updateScaleBar(svg, RT.ctx.A);
          return;
        }
      }
    }
    renderActiveMap(el, RT.ctx);
  }, 160);
}

let _enterSeq = 0;
let _warpVeilTimer = 0;
let _layerTransition = false;

export function isLayerTransitioning() {
  return _layerTransition;
}

const waitMs = ms => new Promise(r => setTimeout(r, ms));
const nextFrame = () => (typeof requestAnimationFrame === "function"
  ? new Promise(r => requestAnimationFrame(() => r()))
  : waitMs(16));

/** Создаёт или возвращает кинематографическую завесу «скачка в варп» поверх окна карты. */
function ensureWarpVeil() {
  if (typeof document === "undefined") return null;
  const wrap = document.querySelector(`#${EL_ID} .sx-mapwrap`);
  if (!wrap) return null;
  let veil = wrap.querySelector(".sx-warp-veil");
  if (!veil) {
    veil = document.createElement("div");
    veil.className = "sx-warp-veil";
    veil.setAttribute("aria-hidden", "true");
    wrap.appendChild(veil);
  }
  return veil;
}

function setWarpVeil(phase, { dive = false } = {}) {
  const veil = ensureWarpVeil();
  if (!veil) return;
  clearTimeout(_warpVeilTimer);
  veil.classList.remove("is-in", "is-out", "is-dive");
  if (phase === "in") {
    void veil.offsetWidth;
    if (dive) veil.classList.add("is-dive");
    veil.classList.add("is-in");
  } else if (phase === "out") {
    void veil.offsetWidth;
    if (dive) veil.classList.add("is-dive");
    veil.classList.add("is-out");
    _warpVeilTimer = setTimeout(() => { veil.classList.remove("is-out", "is-dive"); }, 650);
  }
}

export async function enterSystem(id, { animate = true } = {}) {
  if (_layerTransition) return;
  const rawA = atlasRaw();
  const a = game.actors.get(id), p = rawA?.pos?.[id];
  if (!a || !isActorVisibleInCurrentView(a, CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER)) return;
  const { w: cw, h: ch } = atlasSize(rawA);
  const seq = ++_enterSeq;
  if (D.layer !== "system") D.prevView = { ...D.view };

  const shouldFade = animate && !!p && D.layer !== "system" && typeof document !== "undefined";
  _layerTransition = true;
  setGlobesNavPaused(true);
  let veilShown = false;
  let veilCleared = false;
  const clearVeilOnce = (dive = false) => {
    if (!veilShown || veilCleared) return;
    veilCleared = true;
    setWarpVeil("out", { dive });
  };
  try {
    const sys3dPromise = isHololithMode()
      ? Promise.race([loadSystem3D(), waitMs(4000).then(() => _sys3dMod)])
      : null;
    if (shouldFade) {
      // Фаза 1: быстрый плавный нырок к звезде + гарантированный потолок ожидания (никогда не зависнет на завесе!)
      veilShown = true;
      setWarpVeil("in", { dive: isHololithMode() });
      playWarpCue("in");
      const w = 240;
      const flyP = animateView({ x: p[0] - w / 2, y: p[1] - w * (ch / cw) / 2, w }, 220);
      await Promise.all([
        Promise.race([flyP, waitMs(320)]),
        waitMs(230),
        sys3dPromise
      ]);
      if (seq !== _enterSeq || !D.open || D.tab !== "map" || D.edit) {
        clearVeilOnce(false);
        return;
      }
    } else if (sys3dPromise) {
      await sys3dPromise;
    }
    if (D.sysId !== id) { D.itab.system = "main"; D.itab.body = "main"; }
    pauseHololith();
    D.layer = "system"; D.sysId = id; D.body = null; D.sysZoneId = null; D.sel = { kind: "system", id };
    RT.svCam = null; RT.svSig = "";
    CB.refresh();
    // Фаза 2: проявляем сцену сразу после первого отрисованного кадра 3D-оррерия (без лишней искусственной задержки)
    if (shouldFade) {
      await Promise.race([nextFrame(), waitMs(60)]);
      if (seq === _enterSeq && D.layer === "system") {
        _sys3dMod?.system3DArrive?.(460);
        clearVeilOnce(isHololithMode());
      }
    } else if (isHololithMode()) {
      _sys3dMod?.system3DArrive?.(280);
    }
  } finally {
    if (veilShown && !veilCleared) clearVeilOnce(false);
    setGlobesNavPaused(false);
    if (seq === _enterSeq) _layerTransition = false;
  }
}

export async function exitSystem({ animate = true } = {}) {
  if (_layerTransition || D.layer !== "system") return;
  const seq = ++_enterSeq;
  const sysId = D.sysId;
  const returningToWebway = D.returnTab === "webway";
  const shouldFade = !returningToWebway && animate && isHololithMode() && typeof document !== "undefined";
  _layerTransition = true;
  setGlobesNavPaused(true);
  let veilShown = false;
  let veilCleared = false;
  const clearVeilOnce = (dive = false) => {
    if (!veilShown || veilCleared) return;
    veilCleared = true;
    setWarpVeil("out", { dive });
  };
  try {
    if (shouldFade) {
      // Фаза 1: быстрый отлёт камеры 3D-системы + затемнение
      veilShown = true;
      setWarpVeil("in", { dive: true });
      playWarpCue("out");
      _sys3dMod?.system3DPullOut?.(200);
      await waitMs(220);
      if (seq !== _enterSeq || D.layer !== "system") {
        clearVeilOnce(false);
        return;
      }
    }
    stopSystemOrbitLoop();
    setSystemPingListener("system2d", null);
    // Ставим 3D-систему на паузу БЕЗ уничтожения WebGL2-контекста и кэша .glb -> повторный вход < 5 мс!
    stopSystem3D(false);
    cancelViewAnim();
    if (returningToWebway) {
      D.returnTab = "";
      D.layer = "sector"; D.body = null; D.sysZoneId = null; D.sysTool = "select"; RT.svSig = "";
      D.tab = "webway";
      CB.refresh();
      return;
    }
    const rawA = atlasRaw();
    const { w: cw, h: ch } = atlasSize(rawA);
    const p = rawA?.pos?.[sysId];
    D.layer = "sector"; D.body = null; D.sysZoneId = null; D.sysTool = "select"; RT.svSig = "";
    if (p) { const w = 240; D.view = { x: p[0] - w / 2, y: p[1] - w * (ch / cw) / 2, w, h: w * (ch / cw) }; }
    CB.refresh();
    let back = D.prevView || fitViewRect(rawA);
    if (back.w < 760) {
      const cx = back.x + back.w / 2, cy = back.y + back.w * (ch / cw) / 2;
      back = { x: cx - 380, y: cy - 380 * (ch / cw), w: 760 };
    }
    if (isHololithMode()) {
      if (p) holoCenterOn(p, Math.max(520, cw * 0.28), false);
      if (shouldFade) {
        await Promise.race([nextFrame(), waitMs(60)]);
        if (seq === _enterSeq && D.layer === "sector") {
          holoFit(true, 440);
          clearVeilOnce(true);
        }
      } else {
        holoFit(true, 360);
      }
    } else {
      animateView(back, 320).then(ok => { if (ok) scheduleMap(); });
    }
  } finally {
    if (veilShown && !veilCleared) clearVeilOnce(false);
    setGlobesNavPaused(false);
    if (seq === _enterSeq) _layerTransition = false;
  }
}

export function svFit(host) {
  const w = host.clientWidth || 1000, h = host.clientHeight || 600;
  const ext = Number(host.querySelector(".sv-cam")?.dataset.ext) || 700;
  const s = Math.min(w, h) / (ext * 2) * 1.02;
  return { s, x: w / 2 - 700 * s, y: h / 2 - 700 * s };
}

function currentOrbitElapsedSec(now = performance.now()) {
  const activeMs = _orbitEpoch ? (now - _orbitEpoch) : 0;
  return (activeMs + _orbitPausedMs) / 1000;
}

// Кэш 1-кадровых статичных снимков для 2D-слоя системы:
// устраняет вытеснение декодера 24-кадровых анимированных WebP в Chromium (причина мерцания и пропадания планет в 2D).
const _staticAnimPosterCache = new Map();
const _staticAnimPending = new Map();
const MAX_STATIC_POSTERS = 64;

function captureStaticAnimPoster(url) {
  if (!url || typeof document === "undefined" || typeof Image === "undefined") return Promise.resolve("");
  if (_staticAnimPosterCache.has(url)) return Promise.resolve(_staticAnimPosterCache.get(url));
  if (_staticAnimPending.has(url)) return _staticAnimPending.get(url);
  const p = new Promise(resolve => {
    const loader = new Image();
    loader.decoding = "async";
    loader.onload = () => {
      try {
        const nw = loader.naturalWidth || 128;
        const nh = loader.naturalHeight || 128;
        const cap = Math.min(256, Math.max(nw, nh));
        const sc = cap / Math.max(1, Math.max(nw, nh));
        const c = document.createElement("canvas");
        c.width = Math.max(32, Math.round(nw * sc));
        c.height = Math.max(32, Math.round(nh * sc));
        const g = c.getContext("2d");
        if (g) {
          g.drawImage(loader, 0, 0, c.width, c.height);
          let out = "";
          try { out = c.toDataURL("image/webp", 0.92); } catch { out = ""; }
          if (!out || !out.startsWith("data:image/")) {
            try { out = c.toDataURL("image/png"); } catch { out = ""; }
          }
          if (out) {
            if (_staticAnimPosterCache.size >= MAX_STATIC_POSTERS) {
              _staticAnimPosterCache.delete(_staticAnimPosterCache.keys().next().value);
            }
            _staticAnimPosterCache.set(url, out);
            resolve(out);
            return;
          }
        }
      } catch { /* ignore canvas taint/error */ }
      resolve("");
    };
    loader.onerror = () => resolve("");
    loader.src = url;
  }).finally(() => { _staticAnimPending.delete(url); });
  _staticAnimPending.set(url, p);
  return p;
}

/** Заменяет 24-кадровые анимированные WebP внутри 2D-слоя системы на лёгкие статичные 1-кадровые постеры. */
function freezeAnimSpritesInHost(host) {
  if (!host || typeof document === "undefined") return;
  const imgs = host.querySelectorAll('.sv-cam-hd img[src*="/anim/"]');
  for (let i = 0; i < imgs.length; i++) {
    const img = imgs[i];
    const orig = img.getAttribute("src") || "";
    if (!orig || orig.startsWith("data:")) continue;
    const cached = _staticAnimPosterCache.get(orig);
    if (cached) {
      img.setAttribute("src", cached);
      continue;
    }
    captureStaticAnimPoster(orig).then(dataUrl => {
      if (dataUrl && img.isConnected && img.getAttribute("src") === orig) {
        img.setAttribute("src", dataUrl);
      }
    });
  }
}

let _svDomHost = null;
let _svDomSig = "";
let _svDomCache = null;

function getSvDomCache(host) {
  if (_svDomHost === host && _svDomSig === RT.svSig && _svDomCache) return _svDomCache;
  _svDomHost = host;
  _svDomSig = RT.svSig || "";
  const statics = Array.from(host.querySelectorAll(".sv-proj")).map(el => ({
    el, wx: Number(el.dataset.wx), wy: Number(el.dataset.wy)
  }));
  const orbs = Array.from(host.querySelectorAll(".sv-orb-hd")).map(el => ({
    el,
    cx: Number(el.dataset.cx) || 700,
    cy: Number(el.dataset.cy) || 700,
    r: Number(el.dataset.r) || 100,
    a0: Number(el.dataset.a0) || 0,
    dur: Math.max(10, Number(el.dataset.dur) || 180),
    umbra: el.querySelector(".sv-umbra")
  }));
  const moons = Array.from(host.querySelectorAll(".sv-moon-hd")).map(el => ({
    el,
    mr: Number(el.dataset.mr) || 24,
    a0: Number(el.dataset.ma0) || 0,
    md: Math.max(10, Number(el.dataset.md) || 80)
  }));
  const belts = Array.from(host.querySelectorAll(".sv-belt-hd")).map(el => ({
    el,
    a0: Number(el.dataset.a0) || 0,
    dur: Math.max(30, Number(el.dataset.dur) || 600),
    img: el.querySelector(".sv-belt-art")
  }));
  for (const list of [statics, orbs, moons]) {
    for (let i = 0; i < list.length; i++) {
      const el = list[i].el;
      el.style.left = "0px";
      el.style.top = "0px";
    }
  }
  _svDomCache = {
    svg: host.querySelector(".sv-back"),
    statics, orbs, moons, belts,
    lastCamSig: "",
    invSet: false
  };
  return _svDomCache;
}

/** Проецирует все тела и SVG-орбиты системы через GPU transform: translate3d (0 layout-reflow и 0 перерисовки SVG на 30Hz орбитах). */
function projectSystemScene(host, now = performance.now(), { forceCam = false } = {}) {
  if (!host || !RT.svCam) return;
  const { x, y, s } = RT.svCam;
  const vw = host.clientWidth || 1000;
  const vh = host.clientHeight || 600;
  const elapsedSec = currentOrbitElapsedSec(now);

  const dom = getSvDomCache(host);
  const camSig = `${x.toFixed(2)}|${y.toFixed(2)}|${s.toFixed(4)}|${vw}|${vh}`;
  const camChanged = forceCam || dom.lastCamSig !== camSig;

  if (camChanged) {
    dom.lastCamSig = camSig;
    host.style.setProperty("--sv-s", s.toFixed(4));
    if (!dom.invSet) {
      host.style.setProperty("--inv", "1");
      dom.invSet = true;
    }
    if (dom.svg && s > 0) {
      dom.svg.setAttribute("viewBox", `${(-x / s).toFixed(2)} ${(-y / s).toFixed(2)} ${(vw / s).toFixed(2)} ${(vh / s).toFixed(2)}`);
    }
    for (let i = 0; i < dom.statics.length; i++) {
      const st = dom.statics[i];
      if (Number.isFinite(st.wx) && Number.isFinite(st.wy)) {
        st.el.style.transform = `translate3d(${(x + st.wx * s).toFixed(2)}px, ${(y + st.wy * s).toFixed(2)}px, 0)`;
      }
    }
  }

  for (let i = 0; i < dom.orbs.length; i++) {
    const o = dom.orbs[i];
    const deg = (o.a0 + (elapsedSec / o.dur) * 360) % 360;
    const rad = (deg * Math.PI) / 180;
    const wx = o.cx + Math.sin(rad) * o.r;
    const wy = o.cy - Math.cos(rad) * o.r;
    o.el.style.transform = `translate3d(${(x + wx * s).toFixed(2)}px, ${(y + wy * s).toFixed(2)}px, 0)`;
    if (o.umbra) o.umbra.style.rotate = `${deg.toFixed(1)}deg`;
  }

  for (let i = 0; i < dom.moons.length; i++) {
    const m = dom.moons[i];
    const rad = (((m.a0 + (elapsedSec / m.md) * 360) % 360) * Math.PI) / 180;
    m.el.style.transform = `translate3d(${(Math.sin(rad) * m.mr * s).toFixed(2)}px, ${(-Math.cos(rad) * m.mr * s).toFixed(2)}px, 0)`;
  }

  for (let i = 0; i < dom.belts.length; i++) {
    const b = dom.belts[i];
    if (b.img) b.img.style.rotate = `${((b.a0 + (elapsedSec / b.dur) * 360) % 360).toFixed(2)}deg`;
  }
  renderSystem2DPings(host, now);
}

function renderSystem2DPings(host, now = performance.now()) {
  if (!host || !RT.svCam) return false;
  const pings = getActiveSystemPings(now, D.sysId);
  let layer = host.querySelector(".sv-pings-layer");
  if (!pings.length) {
    if (layer && layer.childElementCount) layer.innerHTML = "";
    return false;
  }
  if (!layer) {
    layer = document.createElement("div");
    layer.className = "sv-pings-layer";
    host.appendChild(layer);
  }
  const hostRect = host.getBoundingClientRect();
  const actor = game.actors?.get?.(D.sysId);
  const isGM = isGmView();
  const liveIds = new Set();
  for (let i = 0; i < pings.length; i++) {
    const pg = pings[i];
    const u = Math.max(0, Math.min(1, (now - pg.t0) / Math.max(500, pg.dur || 4200)));
    if (u >= 1) continue;
    liveIds.add(pg.id);
    let px = RT.svCam.x + (CX + pg.wx) * RT.svCam.s;
    let py = RT.svCam.y + (CY + pg.wz) * RT.svCam.s;
    if (pg.targetKind === "body" && pg.targetId && typeof CSS?.escape === "function") {
      const bEl = host.querySelector(`[data-body="${CSS.escape(pg.targetId)}"]:not(.sv-belt):not(.sv-belt-hit)`);
      if (bEl) {
        const br = bEl.getBoundingClientRect();
        if (br.width > 0 || br.height > 0) {
          px = br.left + br.width * 0.5 - hostRect.left;
          py = br.top + br.height * 0.5 - hostRect.top;
        }
      }
    } else if (pg.targetKind === "ship" && pg.targetId && typeof CSS?.escape === "function") {
      const sEl = host.querySelector(`[data-ship="${CSS.escape(pg.targetId)}"]`);
      if (sEl) {
        const sr = sEl.getBoundingClientRect();
        if (sr.width > 0 || sr.height > 0) {
          px = sr.left + sr.width * 0.5 - hostRect.left;
          py = sr.top + sr.height * 0.5 - hostRect.top;
        }
      }
    }
    let dispLabel = pg.label || "";
    if (pg.targetKind === "body" && pg.targetId && actor) {
      const b = actor.items?.get?.(pg.targetId);
      if (b) {
        if (masked(b, isGM)) dispLabel = "Неопознанный сигнал";
        else if (isGM && (!dispLabel || dispLabel === "Неопознанный сигнал")) dispLabel = b.name || dispLabel;
      }
    } else if (pg.targetKind === "zone" && pg.targetId && actor) {
      const z = (actor.system?.systemZones || []).find(item => item?.id === pg.targetId);
      if (z?.hidden && !isGM) dispLabel = "";
    }
    const t = Math.max(0, Math.min(1, (u - 0.58) / 0.42));
    const fade = 1 - t * t * (3 - 2 * t);
    const col = /^#[0-9a-f]{6}$/i.test(pg.color || "") ? pg.color : "#f0c86e";
    const escId = typeof CSS?.escape === "function" ? CSS.escape(pg.id) : String(pg.id).replace(/"/g, "");
    let node = layer.querySelector(`[data-ping-id="${escId}"]`);
    if (!node) {
      const tag = (dispLabel ? `${pg.userName || "ПИНГ"}: ${dispLabel}` : (pg.userName || "ПИНГ")).toUpperCase();
      node = document.createElement("div");
      node.className = "sv-tac-ping";
      node.dataset.pingId = pg.id;
      node.style.setProperty("--pc", col);
      node.innerHTML = `<i class="sv-tp-r1"></i><i class="sv-tp-r2"></i><i class="sv-tp-cross"></i><span class="sv-tp-tag">${esc(tag)}</span>`;
      layer.appendChild(node);
    }
    node.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0)`;
    node.style.opacity = fade.toFixed(3);
  }
  for (const ch of Array.from(layer.children)) {
    if (!liveIds.has(ch.dataset.pingId)) ch.remove();
  }
  return liveIds.size > 0;
}

export function wakeSystem2DPings(host = null) {
  const targetHost = host || (typeof document !== "undefined" ? document.querySelector(`#${EL_ID} .sx-sysview`) : null);
  if (targetHost && RT.svCam) renderSystem2DPings(targetHost, performance.now());
  syncSystemOrbitLoop();
}

export function applyCam(host) {
  if (!RT.svCam || RT.svCam.id !== D.sysId) RT.svCam = { id: D.sysId, ...svFit(host) };
  const fit = svFit(host);
  const maxPan = Math.max(host.clientWidth || 800, host.clientHeight || 600) * Math.max(1, RT.svCam.s / fit.s) * 0.9;
  const cx = (host.clientWidth || 1000) / 2 - 700 * RT.svCam.s;
  const cy = (host.clientHeight || 600) / 2 - 700 * RT.svCam.s;
  RT.svCam.x = Math.max(cx - maxPan, Math.min(cx + maxPan, RT.svCam.x));
  RT.svCam.y = Math.max(cy - maxPan, Math.min(cy + maxPan, RT.svCam.y));
  const cam = host.querySelector(".sv-cam");
  if (cam) cam.style.transform = "";
  projectSystemScene(host);
  const bg = host.querySelector(".sv-bg");
  host.classList.toggle("zoomed", RT.svCam.s > fit.s * 1.8);
  if (bg) {
    bg.style.transform = `translate(${((RT.svCam.x - fit.x) * 0.08).toFixed(1)}px, ${((RT.svCam.y - fit.y) * 0.08).toFixed(1)}px) scale(${(1 + Math.log2(Math.max(0.2, RT.svCam.s / fit.s)) * 0.05).toFixed(3)})`;
  }
}

let _orbitRaf = 0;
let _orbitLast = 0;
let _orbitEpoch = 0;
let _orbitPausedMs = 0;

export function stopSystemOrbitLoop() {
  if (_orbitRaf && typeof cancelAnimationFrame === "function") cancelAnimationFrame(_orbitRaf);
  _orbitRaf = 0;
}

function tickSystemOrbits(now) {
  _orbitRaf = 0;
  if (!D.open || D.tab !== "map" || D.layer !== "system" || isHololithMode()) return;
  const spinActive = Boolean(D.spin) && !document.documentElement?.classList?.contains("wh-anim-off");
  const hasPings = getActiveSystemPings(now, D.sysId).length > 0;
  if (!spinActive && !hasPings) return;
  const host = document.querySelector(`#${EL_ID} .sx-sysview`);
  if (!host?.isConnected) return;
  if (spinActive && !_orbitEpoch) _orbitEpoch = now;
  if (now - _orbitLast >= 33) {
    _orbitLast = now;
    if (spinActive) projectSystemScene(host, now);
    else renderSystem2DPings(host, now);
  }
  if (spinActive || getActiveSystemPings(now, D.sysId).length > 0) {
    _orbitRaf = requestAnimationFrame(tickSystemOrbits);
  }
}

function syncSystemOrbitLoop() {
  if (typeof requestAnimationFrame !== "function") return;
  const in2dSys = D.open && D.tab === "map" && D.layer === "system" && !isHololithMode();
  const spinActive = in2dSys && Boolean(D.spin) && !document.documentElement?.classList?.contains("wh-anim-off");
  const hasPings = in2dSys && getActiveSystemPings(performance.now(), D.sysId).length > 0;
  if (!spinActive && _orbitEpoch) {
    _orbitPausedMs += performance.now() - _orbitEpoch;
    _orbitEpoch = 0;
  }
  if (!spinActive && !hasPings) {
    stopSystemOrbitLoop();
    return;
  }
  if (!_orbitRaf) {
    if (spinActive) _orbitEpoch = performance.now();
    _orbitLast = 0;
    _orbitRaf = requestAnimationFrame(tickSystemOrbits);
  }
}

export function renderSystemLayer(el, ctx) {
  const host = el.querySelector(".sx-sysview");
  const actor = game.actors.get(D.sysId);
  if (!host || !actor) return;
  if (isHololithMode()) {
    stopSystemOrbitLoop();
    setSystemPingListener("system2d", null);
    RT.svSig = "";
    _svDomCache = null;
    if (_sys3dMod) {
      if (_sys3dMod.mountSystem3D(host, actor, ctx)) return;
    } else {
      loadSystem3D().then(m => {
        if (!m || !D.open || D.tab !== "map" || D.layer !== "system" || !isHololithMode()) return;
        const freshHost = document.querySelector(`#${EL_ID} .sx-sysview`);
        const freshActor = game.actors.get(D.sysId);
        if (freshHost && freshActor) m.mountSystem3D(freshHost, freshActor, RT.ctx || ctx);
      });
      return;
    }
  }
  stopSystem3D(true);
  const ships = fleetList(ctx.A).filter(f => f.sys === D.sysId)
    .map(f => ({ id: f.id, name: f.name, color: f.color, body: f.body, sel: D.sel?.kind === "ship" && D.sel.id === f.id }));
  const { html, sig } = systemLayerHTML(actor, { isGM: isGmView(), sel: D.body || "", selZone: D.sysZoneId || "", ships });
  host.classList.toggle("paused", !D.spin);
  if (sig !== RT.svSig || !host.querySelector(".sv-cam")) {
    _orbitPausedMs = 0;
    _orbitEpoch = 0;
    host.innerHTML = `<div class="sv-bg" style="background-image:url('${systemBackdrop(actor.id)}')"></div>` + html + `<div class="sv-hover"></div><div class="sv-ctl">
      <a data-act="sv-spin" data-tooltip="${D.spin ? "Остановить орбиты" : "Запустить орбиты"}"><i class="fa-solid ${D.spin ? "fa-pause" : "fa-play"}"></i></a>
      <a data-act="sv-zoom" data-z="1.25" data-tooltip="Приблизить"><i class="fa-solid fa-plus"></i></a>
      <a data-act="sv-zoom" data-z="0.8" data-tooltip="Отдалить"><i class="fa-solid fa-minus"></i></a>
      <a data-act="sv-fit" data-tooltip="Вписать систему · WASD — сдвиг · Shift — быстрее"><i class="fa-solid fa-expand"></i></a>
    </div>`;
    RT.svSig = sig;
    _svDomCache = null;
    freezeAnimSpritesInHost(host);
  }
  host.querySelectorAll(".sel[data-body], .sv-ring.sel, .sv-ship.sel, .sv-syszone.sel").forEach(e => e.classList.remove("sel"));
  if (D.body) {
    host.querySelectorAll(`[data-body="${D.body}"]`).forEach(e => e.classList.add("sel"));
    host.querySelector(`[data-ring="${D.body}"]`)?.classList.add("sel");
  }
  if (D.sysZoneId) {
    host.querySelectorAll(`[data-syszone="${D.sysZoneId}"]`).forEach(e => e.classList.add("sel"));
  }
  if (D.sel?.kind === "ship") host.querySelectorAll(`[data-ship="${D.sel.id}"]`).forEach(e => e.classList.add("sel"));
  applyCam(host);
  setSystemPingListener("system2d", entry => {
    if (!D.open || D.tab !== "map" || D.layer !== "system" || isHololithMode()) return;
    if (entry?.sysId && D.sysId && entry.sysId !== D.sysId) return;
    playAuspexPing();
    wakeSystem2DPings();
  });
  syncSystemOrbitLoop();
}

export function svZoom(host, f, cx, cy) {
  if (!RT.svCam) return;
  const r = host.getBoundingClientRect();
  const mx = (cx ?? r.left + r.width / 2) - r.left, my = (cy ?? r.top + r.height / 2) - r.top;
  const fit = svFit(host).s;
  const ns = Math.max(fit * 0.55, Math.min(fit * 4.6, RT.svCam.s * f));
  if (f < 1 && RT.svCam.s <= fit * 0.62) { exitSystem(); return; }
  const k = ns / RT.svCam.s;
  RT.svCam = { ...RT.svCam, s: ns, x: mx - (mx - RT.svCam.x) * k, y: my - (my - RT.svCam.y) * k };
  applyCam(host);
}
