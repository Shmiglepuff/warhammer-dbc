// module/apps/sector/map-camera.mjs
// Камера карты сектора и слоя звёздной системы: viewBox, анимации с корректной отменой, вход/выход в систему.

import { systemLayerHTML, systemBackdrop } from "../sector-system.mjs";
import { fleetList } from "../sector-fleet.mjs";
import { EL_ID, D, RT, CB, atlasRaw, atlasSize, fitViewRect, maxZoomW } from "./state-storage.mjs";
import { applyMapParallax, updateScaleBar } from "./map-backdrop.mjs";
import { renderMap as renderSvgMap, drawDraft as drawSvgDraft } from "./map-svg.mjs";
import {
  isHololithMode, syncHololith, pauseHololith, holoCamera, holoWake,
  holoCenterOn, holoAnimateToRect, holoFit, resetHoloCompass
} from "./map-hololith.mjs";
import { mountSystem3D, stopSystem3D, system3DArrive, system3DPullOut } from "./system-3d.mjs";

let _navTimer = 0;

/** На время активного перетаскивания/зума ставит декоративные SVG-анимации на паузу и обновляет линейку после остановки. */
function markMapNavigating(svg, rawA) {
  const wrap = svg?.closest?.(".sx-mapwrap");
  if (!wrap) return;
  wrap.classList.add("is-navigating");
  clearTimeout(_navTimer);
  _navTimer = setTimeout(() => {
    _navTimer = 0;
    wrap.classList.remove("is-navigating");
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
    if (syncHololith(el, ctx)) return;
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

/** Только карта (масштаб/сдвиг) — подписи пересчитываются под новый масштаб. */
export function scheduleMap() {
  if (isHololithMode()) { holoWake(); return; }
  clearTimeout(RT.mapT);
  RT.mapT = setTimeout(() => {
    const el = typeof document !== "undefined" ? document.getElementById(EL_ID) : null;
    if (el && RT.ctx && D.open && D.tab === "map" && D.layer === "sector") renderActiveMap(el, RT.ctx);
  }, 160);
}

let _enterSeq = 0;
let _warpVeilTimer = 0;
let _layerTransition = false;

const waitMs = ms => new Promise(r => setTimeout(r, ms));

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

function setWarpVeil(phase) {
  const veil = ensureWarpVeil();
  if (!veil) return;
  clearTimeout(_warpVeilTimer);
  veil.classList.remove("is-in", "is-out");
  if (phase === "in") {
    void veil.offsetWidth;
    veil.classList.add("is-in");
  } else if (phase === "out") {
    void veil.offsetWidth;
    veil.classList.add("is-out");
    _warpVeilTimer = setTimeout(() => { veil.classList.remove("is-out"); }, 650);
  }
}

export async function enterSystem(id, { animate = true } = {}) {
  if (_layerTransition) return;
  const rawA = atlasRaw();
  const a = game.actors.get(id), p = rawA?.pos?.[id];
  if (!a || (!game.user.isGM && !a.testUserPermission(game.user, "OBSERVER"))) return;
  const { w: cw, h: ch } = atlasSize(rawA);
  const seq = ++_enterSeq;
  if (D.layer !== "system") D.prevView = { ...D.view };

  const shouldFade = animate && !!p && D.layer !== "system" && typeof document !== "undefined";
  _layerTransition = true;
  try {
    if (shouldFade) {
      // Фаза 1: плавное приближение на звезду + мягкое затемнение до 100% темноты
      setWarpVeil("in");
      const w = 240;
      const flyP = animateView({ x: p[0] - w / 2, y: p[1] - w * (ch / cw) / 2, w }, 360);
      await Promise.all([flyP, waitMs(370)]);
      if (seq !== _enterSeq || !D.open || D.tab !== "map" || D.edit) {
        setWarpVeil("out");
        return;
      }
    }
    if (D.sysId !== id) { D.itab.system = "main"; D.itab.body = "main"; }
    pauseHololith();
    D.layer = "system"; D.sysId = id; D.body = null; D.sel = { kind: "system", id };
    RT.svCam = null; RT.svSig = "";
    CB.refresh();
    // Фаза 2: даём GPU/DOM спокойно отрендерить первый кадр за тёмной завесой, затем синхронно проявляем + плавный подлёт!
    if (shouldFade) {
      await waitMs(75);
      if (seq === _enterSeq && D.layer === "system") {
        system3DArrive(620);
        requestAnimationFrame(() => {
          if (seq === _enterSeq) setWarpVeil("out");
        });
      }
    } else if (isHololithMode()) {
      system3DArrive(320);
    }
  } finally {
    if (seq === _enterSeq) _layerTransition = false;
  }
}

export async function exitSystem({ animate = true } = {}) {
  if (_layerTransition || D.layer !== "system") return;
  const seq = ++_enterSeq;
  const sysId = D.sysId;
  const shouldFade = animate && isHololithMode() && typeof document !== "undefined";
  _layerTransition = true;
  try {
    if (shouldFade) {
      // Фаза 1: плавный отлёт камеры 3D-системы + мягкое затемнение
      setWarpVeil("in");
      system3DPullOut(320);
      await waitMs(360);
      if (seq !== _enterSeq || D.layer !== "system") {
        setWarpVeil("out");
        return;
      }
    }
    stopSystemOrbitLoop();
    stopSystem3D();
    cancelViewAnim();
    const rawA = atlasRaw();
    const { w: cw, h: ch } = atlasSize(rawA);
    const p = rawA?.pos?.[sysId];
    D.layer = "sector"; D.body = null; D.sysTool = "select"; RT.svSig = "";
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
        await waitMs(65);
        if (seq === _enterSeq && D.layer === "sector") {
          holoFit(true, 580);
          requestAnimationFrame(() => {
            if (seq === _enterSeq) setWarpVeil("out");
          });
        }
      } else {
        holoFit(true, 420);
      }
    } else {
      animateView(back, 360).then(ok => { if (ok) scheduleMap(); });
    }
  } finally {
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

/** Проецирует все тела и SVG-орбиты системы в 1:1 экранные пиксели (без GPU-растягивания transform:scale). */
function projectSystemScene(host, now = performance.now()) {
  if (!host || !RT.svCam) return;
  const { x, y, s } = RT.svCam;
  const vw = host.clientWidth || 1000;
  const vh = host.clientHeight || 600;
  const elapsedSec = currentOrbitElapsedSec(now);

  host.style.setProperty("--sv-s", s.toFixed(4));
  host.style.setProperty("--inv", "1");

  const svg = host.querySelector(".sv-back");
  if (svg && s > 0) {
    svg.setAttribute("viewBox", `${(-x / s).toFixed(2)} ${(-y / s).toFixed(2)} ${(vw / s).toFixed(2)} ${(vh / s).toFixed(2)}`);
  }

  const statics = host.querySelectorAll(".sv-proj");
  for (let i = 0; i < statics.length; i++) {
    const n = statics[i];
    const wx = Number(n.dataset.wx), wy = Number(n.dataset.wy);
    if (Number.isFinite(wx) && Number.isFinite(wy)) {
      n.style.left = `${(x + wx * s).toFixed(2)}px`;
      n.style.top = `${(y + wy * s).toFixed(2)}px`;
    }
  }

  const orbs = host.querySelectorAll(".sv-orb-hd");
  for (let i = 0; i < orbs.length; i++) {
    const o = orbs[i];
    const cx = Number(o.dataset.cx) || 700;
    const cy = Number(o.dataset.cy) || 700;
    const r = Number(o.dataset.r) || 100;
    const a0 = Number(o.dataset.a0) || 0;
    const dur = Math.max(10, Number(o.dataset.dur) || 180);
    const deg = (a0 + (elapsedSec / dur) * 360) % 360;
    const rad = (deg * Math.PI) / 180;
    const wx = cx + Math.sin(rad) * r;
    const wy = cy - Math.cos(rad) * r;
    o.style.left = `${(x + wx * s).toFixed(2)}px`;
    o.style.top = `${(y + wy * s).toFixed(2)}px`;
    const umbra = o.querySelector(".sv-umbra");
    if (umbra) umbra.style.rotate = `${deg.toFixed(1)}deg`;
  }

  const moons = host.querySelectorAll(".sv-moon-hd");
  for (let i = 0; i < moons.length; i++) {
    const m = moons[i];
    const mr = Number(m.dataset.mr) || 24;
    const a0 = Number(m.dataset.ma0) || 0;
    const md = Math.max(10, Number(m.dataset.md) || 80);
    const rad = (((a0 + (elapsedSec / md) * 360) % 360) * Math.PI) / 180;
    m.style.left = `${(Math.sin(rad) * mr * s).toFixed(2)}px`;
    m.style.top = `${(-Math.cos(rad) * mr * s).toFixed(2)}px`;
  }

  const belts = host.querySelectorAll(".sv-belt-hd");
  for (let i = 0; i < belts.length; i++) {
    const b = belts[i];
    const a0 = Number(b.dataset.a0) || 0;
    const dur = Math.max(30, Number(b.dataset.dur) || 600);
    const img = b.querySelector(".sv-belt-art");
    if (img) img.style.rotate = `${((a0 + (elapsedSec / dur) * 360) % 360).toFixed(2)}deg`;
  }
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
  if (!D.open || D.tab !== "map" || D.layer !== "system" || !D.spin) return;
  if (document.documentElement?.classList?.contains("wh-anim-off")) return;
  const host = document.querySelector(`#${EL_ID} .sx-sysview`);
  if (!host?.isConnected) return;
  if (!_orbitEpoch) _orbitEpoch = now;
  if (now - _orbitLast >= 33) {
    _orbitLast = now;
    projectSystemScene(host, now);
  }
  _orbitRaf = requestAnimationFrame(tickSystemOrbits);
}

function syncSystemOrbitLoop() {
  if (typeof requestAnimationFrame !== "function") return;
  const shouldRun = D.open && D.tab === "map" && D.layer === "system" && D.spin
    && !document.documentElement?.classList?.contains("wh-anim-off");
  if (!shouldRun) {
    if (_orbitEpoch) {
      _orbitPausedMs += performance.now() - _orbitEpoch;
      _orbitEpoch = 0;
    }
    stopSystemOrbitLoop();
    return;
  }
  if (!_orbitRaf) {
    _orbitEpoch = performance.now();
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
    RT.svSig = "";
    if (mountSystem3D(host, actor, ctx)) return;
  }
  stopSystem3D();
  const ships = fleetList(ctx.A).filter(f => f.sys === D.sysId)
    .map(f => ({ id: f.id, name: f.name, color: f.color, body: f.body, sel: D.sel?.kind === "ship" && D.sel.id === f.id }));
  const { html, sig } = systemLayerHTML(actor, { isGM: game.user.isGM, sel: D.body || "", ships });
  host.classList.toggle("paused", !D.spin);
  if (sig !== RT.svSig || !host.querySelector(".sv-cam")) {
    _orbitPausedMs = 0;
    _orbitEpoch = 0;
    host.innerHTML = `<div class="sv-bg" style="background-image:url('${systemBackdrop(actor.id)}')"></div>` + html + `<div class="sv-hover"></div><div class="sv-ctl">
      <a data-act="sv-spin" data-tooltip="${D.spin ? "Остановить орбиты" : "Запустить орбиты"}"><i class="fa-solid ${D.spin ? "fa-pause" : "fa-play"}"></i></a>
      <a data-act="sv-zoom" data-z="1.25" data-tooltip="Приблизить"><i class="fa-solid fa-plus"></i></a>
      <a data-act="sv-zoom" data-z="0.8" data-tooltip="Отдалить"><i class="fa-solid fa-minus"></i></a>
      <a data-act="sv-fit" data-tooltip="Вписать систему"><i class="fa-solid fa-expand"></i></a>
    </div>`;
    RT.svSig = sig;
  }
  host.querySelectorAll(".sel[data-body], .sv-ring.sel, .sv-ship.sel").forEach(e => e.classList.remove("sel"));
  if (D.body) {
    host.querySelectorAll(`[data-body="${D.body}"]`).forEach(e => e.classList.add("sel"));
    host.querySelector(`[data-ring="${D.body}"]`)?.classList.add("sel");
  }
  if (D.sel?.kind === "ship") host.querySelectorAll(`[data-ship="${D.sel.id}"]`).forEach(e => e.classList.add("sel"));
  applyCam(host);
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
