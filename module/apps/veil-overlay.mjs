// module/apps/veil-overlay.mjs
// ════════════════════════════════════════════════════════════════════════
//  Хоррор-движок Завесы (Warhammer 40,000):
//   • Искажение самого полотна карты (#board): божественный цветокор,
//     SVG-рябь feDisplacementMap, тряска палубы и просадка люмен-света.
//   • Бесшовный 2-слойный ползучий туман, 2K-полотна угловых разломов и
//     тонкий дрейфующий пепел/угли/споры на <canvas>.
//   • Резкие скримеры 25-го кадра (190–310 мс, жёсткий RGB-выпад).
//   • «Голоса Варпа» (шифр Энунции, 5 шрифтов, диалоги, личное имя,
//     Когитатор, мастеринговые .ogg-звуки) — делегируются veil-fx-voices.mjs.
// ════════════════════════════════════════════════════════════════════════

import { veilTotal } from "../constants/veil.mjs";
import { readVeilForScene } from "../constants/scene-nexus.mjs";
import { ensureStyles } from "../helpers/lazy-css.mjs";
import {
  VEIL_ASSET_BASE, VEIL_PROFILES,
  computeVeilFxTier, veilFxProfile, isBurstTriggerDelta
} from "./veil-fx-data.mjs";
import {
  playVeilAudio, shatterVoice, directVoiceEvent,
  spawnBreachChorus, spawnCogitatorGlitch
} from "./veil-fx-voices.mjs";

const SYS = "warhammer-dbc";
const rand = (a) => a[Math.floor(Math.random() * a.length)];
const rgba = (rgb, a) => `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${Math.max(0, Math.min(1, a)).toFixed(3)})`;

export function getVeilFxMode() {
  try {
    const v = globalThis.game?.settings?.get?.(SYS, "veilFxMode");
    if (v === "off" || v === "atmosphere" || v === "full") return v;
  } catch { /* setting not yet registered */ }
  return "full";
}

/** Тонкий спрайт тлеющего пепла/искорки. */
function makeAshSprite(rgb) {
  const doc = globalThis.document;
  if (!doc) return null;
  const c = doc.createElement("canvas");
  c.width = 24;
  c.height = 24;
  const ctx = c.getContext?.("2d");
  if (!ctx) return null;
  const g = ctx.createRadialGradient(12, 12, 0.4, 12, 12, 12);
  g.addColorStop(0, "rgba(255,244,236,0.92)");
  g.addColorStop(0.28, rgba(rgb, 0.72));
  g.addColorStop(0.65, rgba(rgb, 0.16));
  g.addColorStop(1, rgba(rgb, 0));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 24, 24);
  return c;
}

class VeilOverlay {
  constructor() {
    this.el = null;
    this.svgDefs = null;
    this.turbEl = null;
    this.dispEl = null;
    this.canvas = null;
    this.ctx = null;
    this.riftA = null;
    this.riftB = null;
    this.fogA = null;
    this.fogB = null;
    this.lumenEl = null;
    this.layer = null;
    this.level = 0;
    this.tier = "stable";
    this.god = "";
    this.mode = "full";
    this.profile = VEIL_PROFILES.undivided;
    this._spritePri = null;
    this._spriteSec = null;
    this._spriteKey = "";
    this._raf = 0;
    this._lastTs = 0;
    this._w = 0;
    this._h = 0;
    this._dpr = 1;
    this._particles = [];
    this._dust = [];
    this._activeVoices = new Set();
    this._bags = new Map();
    this._cogActive = false;
    this._timers = new Set();
    this._intervals = new Set();
    this._warpWave = null;
    this._voiceCooldown = 3.2;
    this._cogCooldown = 14;
    this._screamerCooldown = 24;
    this._lumenCooldown = 14;
    this._rippleCooldown = 12;
    this._mouseX = -9999;
    this._mouseY = -9999;
    this._lastMouseCheck = 0;
    this._onResize = () => this._resize();
    this._onPointerMove = (ev) => this._handlePointer(ev);
    this._onVisibility = () => { if (!globalThis.document?.hidden) this._lastTs = 0; };
  }

  _ensureSvgDefs() {
    const doc = globalThis.document;
    if (!doc?.body || (this.svgDefs && this.svgDefs.isConnected)) return;
    const svg = doc.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("class", "wh-veil-svg-defs");
    svg.setAttribute("width", "0");
    svg.setAttribute("height", "0");
    svg.setAttribute("aria-hidden", "true");
    svg.innerHTML = [
      "<defs>",
      `<filter id="wh-veil-warp-distort" x="-4%" y="-4%" width="108%" height="108%" color-interpolation-filters="sRGB">`,
      `<feTurbulence id="wh-veil-turb" type="fractalNoise" baseFrequency="0.011 0.024" numOctaves="2" seed="9" result="noise"/>`,
      `<feDisplacementMap id="wh-veil-disp" in="SourceGraphic" in2="noise" scale="0" xChannelSelector="R" yChannelSelector="G"/>`,
      "</filter></defs>"
    ].join("");
    doc.body.appendChild(svg);
    this.svgDefs = svg;
    this.turbEl = svg.querySelector("#wh-veil-turb");
    this.dispEl = svg.querySelector("#wh-veil-disp");
  }

  _ensure() {
    const doc = globalThis.document;
    if (!doc?.body || this.el) return;
    this._ensureSvgDefs();
    const el = doc.createElement("div");
    el.className = "wh-veil-fx";
    el.setAttribute("aria-hidden", "true");
    el.innerHTML = [
      `<div class="wh-veil-vignette"></div>`,
      `<div class="wh-veil-fog wh-veil-fog-a"></div>`,
      `<div class="wh-veil-fog wh-veil-fog-b"></div>`,
      `<div class="wh-veil-rift wh-veil-rift-a"></div>`,
      `<div class="wh-veil-rift wh-veil-rift-b"></div>`,
      `<div class="wh-veil-lumen"></div>`,
      `<canvas class="wh-veil-canvas"></canvas>`,
      `<div class="wh-veil-layer"></div>`
    ].join("");
    doc.body.appendChild(el);
    this.el = el;
    this.fogA = el.querySelector(".wh-veil-fog-a");
    this.fogB = el.querySelector(".wh-veil-fog-b");
    this.riftA = el.querySelector(".wh-veil-rift-a");
    this.riftB = el.querySelector(".wh-veil-rift-b");
    this.lumenEl = el.querySelector(".wh-veil-lumen");
    this.canvas = el.querySelector(".wh-veil-canvas");
    this.layer = el.querySelector(".wh-veil-layer");
    this.ctx = this.canvas?.getContext?.("2d") || null;

    const fogUrl = `url("${VEIL_ASSET_BASE}assets/veil/warp-fog-tile.webp")`;
    if (this.fogA) this.fogA.style.backgroundImage = fogUrl;
    if (this.fogB) this.fogB.style.backgroundImage = fogUrl;

    this._resize();
    globalThis.addEventListener?.("resize", this._onResize, { passive: true });
    globalThis.addEventListener?.("pointermove", this._onPointerMove, { passive: true });
    doc.addEventListener?.("visibilitychange", this._onVisibility);
  }

  _syncSprites(prof) {
    if (this._spriteKey === prof.key && this._spritePri) return;
    this._spriteKey = prof.key;
    this._spritePri = makeAshSprite(prof.primary);
    this._spriteSec = makeAshSprite(prof.secondary);
  }

  _applyBoardGrading(tier, prof) {
    const body = globalThis.document?.body;
    if (!body) return;
    if (tier === "stable" || this.mode === "off") {
      body.classList.remove("wh-veil-board-active", "wh-veil-warping", "wh-veil-shake");
      body.style.removeProperty("--vb-filter");
      return;
    }
    let f = "";
    if (tier === "sacred") f = prof.boardInfernal;
    else if (tier === "dense") f = prof.boardTorn;
    else if (tier === "thin") f = "contrast(1.04) saturate(0.93)";
    else if (tier === "torn") f = prof.boardTorn;
    else if (tier === "infernal") f = prof.boardInfernal;

    if (f) {
      body.style.setProperty("--vb-filter", f);
      body.classList.add("wh-veil-board-active");
    } else {
      body.classList.remove("wh-veil-board-active");
      body.style.removeProperty("--vb-filter");
    }
  }

  _applyProfileArt(prof) {
    if (!this.el) return;
    this.el.style.setProperty("--vf-vig", prof.vignette);
    this.el.style.setProperty("--vf-pri", rgba(prof.primary, 0.88));
    this.el.style.setProperty("--vf-sec", rgba(prof.secondary, 0.88));
    this.el.style.setProperty("--vf-fog-filter", prof.fogFilter || "none");
    const url = prof.riftArt ? `url("${VEIL_ASSET_BASE}${prof.riftArt}")` : "none";
    if (this.riftA) this.riftA.style.backgroundImage = url;
    if (this.riftB) this.riftB.style.backgroundImage = url;
    this._syncSprites(prof);
  }

  _resize() {
    if (!this.canvas) return;
    this._w = Math.max(320, globalThis.innerWidth || 1280);
    this._h = Math.max(240, globalThis.innerHeight || 720);
    this._dpr = Math.min(1.5, globalThis.devicePixelRatio || 1);
    this.canvas.width = Math.round(this._w * this._dpr);
    this.canvas.height = Math.round(this._h * this._dpr);
  }

  _timeout(fn, delay) {
    const id = setTimeout(() => { this._timers.delete(id); fn(); }, delay);
    this._timers.add(id);
    return id;
  }

  _interval(fn, ms) {
    const id = setInterval(fn, ms);
    this._intervals.add(id);
    return id;
  }

  _clearInterval(id) {
    if (!id) return;
    clearInterval(id);
    this._intervals.delete(id);
  }

  _clearWarpWave() {
    this._warpWave = null;
    if (this.dispEl) this.dispEl.setAttribute("scale", "0");
    globalThis.document?.body?.classList?.remove("wh-veil-warping");
  }

  _clearVoices() {
    for (const v of this._activeVoices) {
      this._clearInterval(v.cipherId);
      v.el.remove();
    }
    this._activeVoices.clear();
  }

  _teardown() {
    if (this._raf) { globalThis.cancelAnimationFrame?.(this._raf); this._raf = 0; }
    for (const id of this._timers) clearTimeout(id);
    this._timers.clear();
    for (const id of this._intervals) clearInterval(id);
    this._intervals.clear();
    this._clearWarpWave();
    const doc = globalThis.document;
    doc?.body?.classList?.remove("wh-veil-board-active", "wh-veil-shake");
    doc?.body?.style?.removeProperty("--vb-filter");
    globalThis.removeEventListener?.("resize", this._onResize);
    globalThis.removeEventListener?.("pointermove", this._onPointerMove);
    doc?.removeEventListener?.("visibilitychange", this._onVisibility);
    if (this.el) { this.el.remove(); this.el = null; }
    if (this.svgDefs) { this.svgDefs.remove(); this.svgDefs = null; }
    this.turbEl = null; this.dispEl = null;
    this.canvas = null; this.layer = null; this.ctx = null;
    this.riftA = null; this.riftB = null; this.fogA = null; this.fogB = null;
    this.lumenEl = null;
    this._particles = []; this._dust = [];
    this._activeVoices.clear();
    this._cogActive = false;
    this.level = 0; this.tier = "stable";
  }

  stop() { this._teardown(); }

  _startWarpWave(peak = 14, life = 1.0) {
    const body = globalThis.document?.body;
    if (!body || body.classList?.contains("wh-anim-off")) return;
    this._ensureSvgDefs();
    if (!this.dispEl) return;
    this._warpWave = { age: 0, life, peak, seed: Math.floor(Math.random() * 50) + 1 };
    this.turbEl?.setAttribute("seed", String(this._warpWave.seed));
    body.classList.add("wh-veil-warping");
  }

  _triggerLumenFlicker(heavy = false) {
    if (!this.el || globalThis.document?.body?.classList?.contains("wh-anim-off")) return;
    const cls = heavy ? "is-lumen-heavy" : "is-lumen-dip";
    this.el.classList.remove("is-lumen-heavy", "is-lumen-dip");
    void this.el.offsetWidth;
    this.el.classList.add(cls);
    this._timeout(() => this.el?.classList.remove(cls), heavy ? 460 : 240);
  }

  /** Резкий скример 25-го кадра (190–310 мс: просадка света + контрастный RGB-выпад + мгновенная обрезка). */
  _triggerScreamer(godOverride = "", fromBreach = false) {
    const doc = globalThis.document;
    if (!doc || !this.layer || this.mode !== "full" || doc.body?.classList?.contains("wh-anim-off")) return;
    const godKey = godOverride || this.god || "undivided";
    const prof = VEIL_PROFILES[godKey] || this.profile;
    const pool = prof.screamers;
    if (!pool?.length) return;

    const artPath = fromBreach && prof.breachScreamer ? prof.breachScreamer : rand(pool);
    const flashMs = fromBreach ? 310 : (190 + Math.floor(Math.random() * 90));

    this._triggerLumenFlicker(fromBreach);
    if (!fromBreach) playVeilAudio("screamer");

    this._timeout(() => {
      if (!this.layer || !this.el) return;
      const wrap = doc.createElement("div");
      wrap.className = `wh-veil-screamer${fromBreach ? " is-breach-screamer" : ""}`;
      const sx = fromBreach ? (Math.random() < 0.5 ? 36 : 64) : (Math.random() < 0.5 ? 28 : 72);
      const sy = 46 + (Math.random() - 0.5) * 8;
      wrap.style.left = `${sx}vw`;
      wrap.style.top = `${sy}vh`;
      wrap.style.animationDuration = `${flashMs}ms`;

      const img = doc.createElement("img");
      img.src = `${VEIL_ASSET_BASE}${artPath}`;
      img.alt = "";
      img.decoding = "sync";
      wrap.appendChild(img);
      this.layer.appendChild(wrap);
      this._timeout(() => wrap.remove(), flashMs + 30);
    }, fromBreach ? 75 : 55);
  }

  _syncParticleBudget() {
    const target = this.tier === "infernal" ? 30
      : this.tier === "torn" ? (this.level >= 4 ? 22 : 16)
      : this.tier === "thin" ? 10
      : (this.tier === "sacred" ? 18 : (this.tier === "dense" ? 10 : 0));
    while (this._particles.length < target) this._particles.push(this._makeParticle(true));
    if (this._particles.length > target) this._particles.length = target;
  }

  _makeParticle(randomPos = false) {
    const w = this._w || 1280, h = this._h || 720;
    const kind = this.profile.particleKind;
    let x, y;
    const edgeBand = Math.random();
    if (randomPos) {
      if (edgeBand < 0.34) { x = Math.random() * w * 0.24; y = Math.random() * h; }
      else if (edgeBand < 0.68) { x = w * (0.76 + Math.random() * 0.24); y = Math.random() * h; }
      else if (edgeBand < 0.80) { x = Math.random() * w; y = Math.random() * h * 0.20; }
      else { x = Math.random() * w; y = h * (0.72 + Math.random() * 0.28); }
    } else if (kind === "embers" || kind === "incense") {
      x = Math.random() * w;
      y = h + 10;
    } else if (kind === "spores") {
      x = Math.random() * w;
      y = h * (0.72 + Math.random() * 0.30);
    } else {
      x = Math.random() < 0.5 ? -8 : w + 8;
      y = Math.random() * h;
    }
    const vx = kind === "embers" ? (Math.random() - 0.5) * 20
      : kind === "spores" ? (Math.random() - 0.5) * 9
      : kind === "incense" ? (Math.random() - 0.5) * 6
      : (x < w * 0.5 ? 1 : -1) * (5 + Math.random() * 14);
    const vy = kind === "embers" ? -(20 + Math.random() * 32)
      : kind === "incense" ? -(8 + Math.random() * 14)
      : kind === "spores" ? -(3 + Math.random() * 8)
      : -(4 + Math.random() * 12);
    return {
      x, y, vx, vy,
      size: kind === "spores" ? (2.6 + Math.random() * 3.8) : (1.8 + Math.random() * 2.8),
      alpha: 0.16 + Math.random() * 0.38,
      phase: Math.random() * Math.PI * 2,
      life: 5 + Math.random() * 7,
      age: randomPos ? Math.random() * 6 : 0,
      alt: Math.random() < 0.35
    };
  }

  set(total, god = "") {
    const mode = getVeilFxMode();
    const t = Number(total) || 0;
    const nextGod = VEIL_PROFILES[god] && god !== "sacred" ? god : "";
    const tier = computeVeilFxTier(t);
    this.mode = mode;

    if (mode === "off" || tier === "stable" || !globalThis.document?.body) {
      this.god = nextGod;
      this._teardown();
      return;
    }

    const prevLevel = this.level;
    const hadLoop = Boolean(this._raf);
    this.level = t;
    this.tier = tier;
    this.god = nextGod;
    this.profile = veilFxProfile(t, nextGod);

    this._ensure();
    if (!this.el) return;
    this.el.className = [
      "wh-veil-fx",
      `tier-${tier}`,
      `god-${this.profile.key}`,
      this.profile.heartbeat && (tier === "torn" || tier === "infernal") ? "has-heartbeat" : "",
      mode === "atmosphere" ? "mode-atmo" : "mode-full"
    ].filter(Boolean).join(" ");
    this._applyProfileArt(this.profile);
    this._applyBoardGrading(tier, this.profile);
    this._syncParticleBudget();

    if (hadLoop && isBurstTriggerDelta(prevLevel, t)) {
      this.triggerBurst({ intensity: t >= 5 ? 1.25 : 0.9, god: nextGod });
    }

    if (mode === "atmosphere") {
      this._clearVoices();
      this.layer?.querySelectorAll(".wh-veil-cog, .wh-veil-screamer").forEach(n => n.remove());
      this._cogActive = false;
    }

    if (!this._raf && globalThis.requestAnimationFrame) {
      this._lastTs = 0;
      this._raf = requestAnimationFrame((ts) => this._tick(ts));
    }
  }

  /** «Волна прорыва»: тряска палубы + коробление карты + скример 25-го кадра + какофония голосов + .ogg звук + Когитатор. */
  triggerBurst({ intensity = 1, god = "", label = "" } = {}) {
    const doc = globalThis.document;
    const mode = getVeilFxMode();
    if (!doc?.body || mode === "off" || doc.hidden || doc.body.classList?.contains("wh-anim-off")) return;
    const effGod = (god && VEIL_PROFILES[god]) ? god : (this.god || "undivided");
    const prof = VEIL_PROFILES[effGod] || VEIL_PROFILES.undivided;
    const ephemeral = !this.el;
    if (ephemeral) {
      this._ensure();
      if (!this.el) return;
      this.profile = prof;
      this.el.className = `wh-veil-fx tier-burst god-${prof.key} ${mode === "atmosphere" ? "mode-atmo" : "mode-full"}`;
      this._applyProfileArt(prof);
    }

    const power = Math.max(0.7, Math.min(1.4, Number(intensity) || 1));
    doc.body.classList.remove("wh-veil-shake");
    void doc.body.offsetWidth;
    doc.body.classList.add("wh-veil-shake");
    this._timeout(() => globalThis.document?.body?.classList?.remove("wh-veil-shake"), 540);
    this._startWarpWave(Math.round(36 * power), 1.8);

    this.el.classList.remove("is-breach");
    void this.el.offsetWidth;
    this.el.classList.add("is-breach");
    this._timeout(() => this.el?.classList.remove("is-breach"), 1950);

    if (mode === "full") {
      playVeilAudio("breach");
      this._triggerScreamer(effGod, true);
      spawnBreachChorus(this, effGod);
      spawnCogitatorGlitch(this, label || "ПОЛЕ ГЕЛЛЕРА // ВТОРЖЕНИЕ В НООСФЕРУ", effGod);
    }

    if (!this._raf && globalThis.requestAnimationFrame) {
      this._lastTs = 0;
      this._raf = requestAnimationFrame((ts) => this._tick(ts));
    }
    if (ephemeral) {
      this._timeout(() => {
        if (this.tier === "stable" && !this._warpWave && !this._activeVoices.size) this._teardown();
      }, 4500);
    }
  }

  _handlePointer(ev) {
    this._mouseX = ev.clientX;
    this._mouseY = ev.clientY;
    const now = performance.now();
    if (now - this._lastMouseCheck < 65 || !this._activeVoices.size) return;
    this._lastMouseCheck = now;
    for (const item of [...this._activeVoices]) {
      if (item.shattered || item.variant === "imperative" || item.variant === "sacred") continue;
      const dx = this._mouseX - item.px;
      const dy = this._mouseY - item.py;
      if (dx * dx + dy * dy < 140 * 140) shatterVoice(this, item);
    }
  }

  _tick(ts) {
    this._raf = 0;
    const doc = globalThis.document;
    if (!this.el || !this.ctx || !doc) return;
    if (doc.hidden || doc.body?.classList?.contains("wh-anim-off")) {
      this._lastTs = 0;
      this._raf = requestAnimationFrame((t) => this._tick(t));
      return;
    }
    const dt = this._lastTs ? Math.min(0.05, (ts - this._lastTs) / 1000) : 0.016;
    this._lastTs = ts;
    this._update(dt);
    this._render();

    if (this.tier !== "stable" || this._warpWave || this._dust.length || this._activeVoices.size) {
      this._raf = requestAnimationFrame((t) => this._tick(t));
    }
  }

  _update(dt) {
    const w = this._w || 1280, h = this._h || 720;
    const prof = this.profile;

    if (this._warpWave && this.dispEl) {
      this._warpWave.age += dt;
      const t = this._warpWave.age / this._warpWave.life;
      if (t >= 1) {
        this._clearWarpWave();
      } else {
        const env = t < 0.16 ? (t / 0.16) : Math.pow(1 - (t - 0.16) / 0.84, 1.7);
        this.dispEl.setAttribute("scale", Math.max(0, this._warpWave.peak * env).toFixed(1));
        const bfX = (0.010 + Math.sin(t * 9) * 0.004).toFixed(4);
        const bfY = (0.020 + Math.cos(t * 7) * 0.006).toFixed(4);
        this.turbEl?.setAttribute("baseFrequency", `${bfX} ${bfY}`);
      }
    }

    for (let i = 0; i < this._particles.length; i++) {
      const p = this._particles[i];
      p.age += dt;
      p.phase += dt * (prof.particleKind === "silk" ? 1.6 : 1.0);
      const sway = prof.particleKind === "spores" ? Math.sin(p.phase) * 14
        : prof.particleKind === "silk" ? Math.sin(p.phase) * 20
        : Math.sin(p.phase) * 8;
      p.x += (p.vx + sway * 0.45) * dt;
      p.y += p.vy * dt;
      if (p.age >= p.life || p.x < -30 || p.x > w + 30 || p.y < -30 || p.y > h + 30) {
        this._particles[i] = this._makeParticle(false);
      }
    }

    for (let i = this._dust.length - 1; i >= 0; i--) {
      const d = this._dust[i];
      d.age += dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.vx *= 0.96;
      d.vy *= 0.97;
      if (d.age >= d.life) this._dust.splice(i, 1);
    }

    if ((this.tier === "torn" || this.tier === "infernal") && !this._warpWave) {
      this._rippleCooldown -= dt;
      if (this._rippleCooldown <= 0) {
        this._startWarpWave(this.tier === "infernal" ? 13 : 6, this.tier === "infernal" ? 1.2 : 0.85);
        this._rippleCooldown = this.tier === "infernal" ? (14 + Math.random() * 10) : (24 + Math.random() * 14);
      }
    }

    if (this.mode === "full" && (this.tier === "infernal" || this.level >= 4)) {
      this._lumenCooldown -= dt;
      if (this._lumenCooldown <= 0) {
        this._triggerLumenFlicker(false);
        this._lumenCooldown = this.tier === "infernal" ? (15 + Math.random() * 12) : (26 + Math.random() * 16);
      }
    }

    if (this.mode === "full" && this.tier === "infernal" && prof.screamers?.length) {
      this._screamerCooldown -= dt;
      if (this._screamerCooldown <= 0) {
        this._triggerScreamer("", false);
        this._screamerCooldown = 24 + Math.random() * 18;
      }
    }

    if (this.mode === "full" && (this.tier === "sacred" || this.level >= 2)) {
      this._voiceCooldown -= dt;
      if (this._voiceCooldown <= 0) {
        directVoiceEvent(this);
        this._voiceCooldown = this.tier === "infernal" ? (6.5 + Math.random() * 5.0)
          : this.level >= 4 ? (9.0 + Math.random() * 6.0)
          : this.level >= 3 ? (12.0 + Math.random() * 7.0)
          : (17.0 + Math.random() * 10.0);
      }
    }

    if (this.mode === "full" && this.level >= 4) {
      this._cogCooldown -= dt;
      if (this._cogCooldown <= 0) {
        spawnCogitatorGlitch(this);
        this._cogCooldown = this.tier === "infernal" ? (22 + Math.random() * 14) : (32 + Math.random() * 18);
      }
    }
  }

  _render() {
    const ctx = this.ctx;
    const w = this._w, h = this._h;
    ctx.setTransform(this._dpr, 0, 0, this._dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const cx = w * 0.5, cy = h * 0.5;
    const spPri = this._spritePri;
    const spSec = this._spriteSec || spPri;
    if (!spPri) return;

    ctx.globalCompositeOperation = "lighter";
    for (const p of this._particles) {
      const lifeEnv = Math.sin(Math.min(1, p.age / p.life) * Math.PI);
      const dx = (p.x - cx) / (w * 0.5);
      const dy = (p.y - cy) / (h * 0.5);
      const edgeMask = Math.min(1, Math.max(0.02, (dx * dx + dy * dy - 0.28) * 1.5));
      const a = p.alpha * lifeEnv * edgeMask;
      if (a <= 0.015) continue;
      const r = p.size;
      ctx.globalAlpha = a;
      ctx.drawImage(p.alt ? spSec : spPri, p.x - r, p.y - r, r * 2, r * 2);
    }
    for (const d of this._dust) {
      const t = d.age / d.life;
      const a = (1 - t) * 0.72;
      if (a <= 0.01) continue;
      const r = d.size * (1 - t * 0.35);
      ctx.globalAlpha = a;
      ctx.drawImage(d.alt ? spSec : spPri, d.x - r, d.y - r, r * 2, r * 2);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }
}

export const _overlay = new VeilOverlay();
export { VeilOverlay };

export function stopVeilOverlay() {
  _overlay.stop();
}

export function triggerVeilBurst(opts = {}) {
  try {
    Promise.resolve(ensureStyles(["veil", "veil-rt"]))
      .then(() => _overlay.triggerBurst(opts))
      .catch(() => {});
  } catch { /* ignore */ }
}

let _lastSeenBurstAt = 0;

export function refreshVeilOverlay() {
  try {
    const scene = canvas?.scene ?? game.scenes?.current ?? null;
    if (!scene) { _overlay.set(0); return; }
    const v = readVeilForScene(scene);
    const total = veilTotal(v);
    const burst = v?.lastBurst;
    const fireBurst = burst && Number(burst.at) > _lastSeenBurstAt && (Date.now() - Number(burst.at) < 10000);
    if (fireBurst) _lastSeenBurstAt = Number(burst.at);

    if (total === 0 && !fireBurst) { _overlay.set(0); return; }
    Promise.resolve(ensureStyles(["veil", "veil-rt"]))
      .then(() => {
        _overlay.set(total, v?.god || "");
        if (fireBurst) {
          _overlay.triggerBurst({
            intensity: Number(burst.intensity) || 1.2,
            god: burst.god || v?.god || "",
            label: burst.label || ""
          });
        }
      })
      .catch(() => { _overlay.set(total, v?.god || ""); });
  } catch { /* ignore */ }
}
