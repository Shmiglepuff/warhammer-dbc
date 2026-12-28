// module/apps/veil-overlay.mjs
// ════════════════════════════════════════════════════════════════════════
//  Хоррор-движок Завесы (Warhammer 40,000 — «Отказ Поля Геллера»):
//   • Реальное искажение пространства на самом полотне карты (#board):
//     божественный цветокор, живая SVG-рябь пространства (feTurbulence +
//     feDisplacementMap), моргание люмен-ламп и тряска палубы при прорыве.
//   • Живой 2-слойный бесшовный ползучий туман Имматериума вдоль краёв.
//   • 2K-полотна краевых разломов + тянущиеся из тьмы когтистые руки (+5).
//   • Галерея крупных живописных 40k-видений под каждого Бога + редкие
//     25-е кадры в момент просадки света.
//   • Настоящий «Прорыв Поля Геллера» (БЕЗ салюта!): просадка света,
//     коробление карты, хроматический сдвиг, нависающее видение, тревога
//     Когитатора и глубокий процедурный суб-бас гул (Web Audio API).
//   • Тонкий дрейфующий пепел/угли/споры на <canvas> и убегающий шёпот.
// ════════════════════════════════════════════════════════════════════════

import { veilTotal } from "../constants/veil.mjs";
import { readVeilForScene } from "../constants/scene-nexus.mjs";
import { ensureStyles } from "../helpers/lazy-css.mjs";
import {
  VEIL_ASSET_BASE, VEIL_PROFILES, VEIL_WHISPERS, COGITATOR_GLITCHES,
  computeVeilFxTier, veilFxProfile, isBurstTriggerDelta,
  pickWhisperZone, pickApparitionZone
} from "./veil-fx-data.mjs";

const SYS = "warhammer-dbc";
const rand = (a) => a[Math.floor(Math.random() * a.length)];
const rgba = (rgb, a) => `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
const GOD_BAG = ["undivided", "undivided", "khorne", "nurgle", "tzeentch", "slaanesh"];

export function getVeilFxMode() {
  try {
    const v = globalThis.game?.settings?.get?.(SYS, "veilFxMode");
    if (v === "off" || v === "atmosphere" || v === "full") return v;
  } catch { /* setting not yet registered */ }
  return "full";
}

/** Тонкий мягкий спрайт пепла/искорки (небольшой, естественный, без «боке-фейерверка»). */
function makeAshSprite(rgb) {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 24;
  c.height = 24;
  const ctx = c.getContext?.("2d");
  if (!ctx) return null;
  const g = ctx.createRadialGradient(12, 12, 0.4, 12, 12, 12);
  g.addColorStop(0, `rgba(255,244,236,0.92)`);
  g.addColorStop(0.28, rgba(rgb, 0.72));
  g.addColorStop(0.65, rgba(rgb, 0.16));
  g.addColorStop(1, rgba(rgb, 0));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 24, 24);
  return c;
}

/**
 * Процедурный глубокий суб-бас гул прорыва Поля Геллера (Web Audio API, 0 внешних файлов).
 * Уважает громкость интерфейса Foundry; тихо пропускает при отсутствии user gesture.
 */
let _audioCtx = null;
function playGellarBreachSound(god = "undivided") {
  try {
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) return;
    let vol = 0.5;
    try {
      const fv = globalThis.game?.settings?.get?.("core", "globalInterfaceVolume");
      if (Number.isFinite(Number(fv))) vol = Number(fv);
    } catch { /* fallback */ }
    if (vol <= 0.01) return;

    if (!_audioCtx) _audioCtx = new AC();
    if (_audioCtx.state === "suspended") _audioCtx.resume?.().catch(() => {});
    if (_audioCtx.state !== "running") return;

    const now = _audioCtx.currentTime;
    const master = _audioCtx.createGain();
    const peak = Math.min(0.28, Math.max(0.05, vol * 0.34));
    master.gain.setValueAtTime(0.0001, now);
    master.gain.exponentialRampToValueAtTime(peak, now + 0.09);
    master.gain.exponentialRampToValueAtTime(peak * 0.55, now + 0.9);
    master.gain.exponentialRampToValueAtTime(0.0001, now + 2.35);
    master.connect(_audioCtx.destination);

    // 1. Инфразвуковой провал генератора Поля Геллера (54 Hz → 25 Hz)
    const sub = _audioCtx.createOscillator();
    const subFlt = _audioCtx.createBiquadFilter();
    sub.type = "sawtooth";
    const startHz = god === "khorne" ? 60 : (god === "tzeentch" ? 68 : 52);
    sub.frequency.setValueAtTime(startHz, now);
    sub.frequency.exponentialRampToValueAtTime(24, now + 2.1);
    subFlt.type = "lowpass";
    subFlt.Q.value = 4.2;
    subFlt.frequency.setValueAtTime(260, now);
    subFlt.frequency.exponentialRampToValueAtTime(68, now + 2.0);
    sub.connect(subFlt);
    subFlt.connect(master);
    sub.start(now);
    sub.stop(now + 2.4);

    // 2. Диссонансный варп-тритон (жуткий металлический гул переборок)
    const drone = _audioCtx.createOscillator();
    const droneGain = _audioCtx.createGain();
    drone.type = "triangle";
    drone.frequency.setValueAtTime(startHz * 1.414, now);
    drone.frequency.exponentialRampToValueAtTime(startHz * 1.06, now + 1.8);
    droneGain.gain.setValueAtTime(0.18, now);
    droneGain.gain.exponentialRampToValueAtTime(0.001, now + 1.9);
    drone.connect(droneGain);
    droneGain.connect(master);
    drone.start(now);
    drone.stop(now + 2.0);

    // 3. Фильтрованный тёмный порыв ветра / шёпот статики
    const bufLen = Math.floor(_audioCtx.sampleRate * 1.6);
    const buf = _audioCtx.createBuffer(1, bufLen, _audioCtx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) data[i] = (Math.random() * 2 - 1) * 0.7;
    const noise = _audioCtx.createBufferSource();
    noise.buffer = buf;
    const bp = _audioCtx.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.value = 2.4;
    bp.frequency.setValueAtTime(860, now);
    bp.frequency.exponentialRampToValueAtTime(190, now + 1.5);
    const nGain = _audioCtx.createGain();
    nGain.gain.setValueAtTime(0.24, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 1.55);
    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(master);
    noise.start(now);
    noise.stop(now + 1.6);
  } catch { /* audio disabled or blocked */ }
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
    this.handsEl = null;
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
    this._activeWhispers = new Set();
    this._activeApparitions = new Set();
    this._cogActive = false;
    this._timers = new Set();
    // Активная волна искажения пространства (#board SVG feDisplacementMap)
    this._warpWave = null; // { age, life, peak, baseFreq }
    this._whisperCooldown = 5;
    this._cogCooldown = 14;
    this._apparitionCooldown = 6;
    this._handsCooldown = 16;
    this._lumenCooldown = 12;
    this._rippleCooldown = 10;
    this._mouseX = -9999;
    this._mouseY = -9999;
    this._lastMouseCheck = 0;
    this._onResize = () => this._resize();
    this._onPointerMove = (ev) => this._handlePointer(ev);
    this._onVisibility = () => { if (!document.hidden) this._lastTs = 0; };
  }

  _ensureSvgDefs() {
    if (this.svgDefs && this.svgDefs.isConnected) return;
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("class", "wh-veil-svg-defs");
    svg.setAttribute("width", "0");
    svg.setAttribute("height", "0");
    svg.setAttribute("aria-hidden", "true");
    svg.innerHTML = [
      `<defs>`,
      `<filter id="wh-veil-warp-distort" x="-4%" y="-4%" width="108%" height="108%" color-interpolation-filters="sRGB">`,
      `<feTurbulence id="wh-veil-turb" type="fractalNoise" baseFrequency="0.011 0.024" numOctaves="2" seed="9" result="noise"/>`,
      `<feDisplacementMap id="wh-veil-disp" in="SourceGraphic" in2="noise" scale="0" xChannelSelector="R" yChannelSelector="G"/>`,
      `</filter>`,
      `</defs>`
    ].join("");
    document.body.appendChild(svg);
    this.svgDefs = svg;
    this.turbEl = svg.querySelector("#wh-veil-turb");
    this.dispEl = svg.querySelector("#wh-veil-disp");
  }

  _ensure() {
    if (this.el) return;
    this._ensureSvgDefs();
    const el = document.createElement("div");
    el.className = "wh-veil-fx";
    el.setAttribute("aria-hidden", "true");
    el.innerHTML = [
      `<div class="wh-veil-vignette"></div>`,
      `<div class="wh-veil-fog wh-veil-fog-a"></div>`,
      `<div class="wh-veil-fog wh-veil-fog-b"></div>`,
      `<div class="wh-veil-rift wh-veil-rift-a"></div>`,
      `<div class="wh-veil-rift wh-veil-rift-b"></div>`,
      `<div class="wh-veil-hands"></div>`,
      `<div class="wh-veil-lumen"></div>`,
      `<canvas class="wh-veil-canvas"></canvas>`,
      `<div class="wh-veil-layer"></div>`
    ].join("");
    document.body.appendChild(el);
    this.el = el;
    this.fogA = el.querySelector(".wh-veil-fog-a");
    this.fogB = el.querySelector(".wh-veil-fog-b");
    this.riftA = el.querySelector(".wh-veil-rift-a");
    this.riftB = el.querySelector(".wh-veil-rift-b");
    this.handsEl = el.querySelector(".wh-veil-hands");
    this.lumenEl = el.querySelector(".wh-veil-lumen");
    this.canvas = el.querySelector(".wh-veil-canvas");
    this.layer = el.querySelector(".wh-veil-layer");
    this.ctx = this.canvas?.getContext?.("2d") || null;

    const fogUrl = `url("${VEIL_ASSET_BASE}assets/veil/warp-fog-tile.webp")`;
    if (this.fogA) this.fogA.style.backgroundImage = fogUrl;
    if (this.fogB) this.fogB.style.backgroundImage = fogUrl;
    if (this.handsEl) this.handsEl.style.backgroundImage = `url("${VEIL_ASSET_BASE}assets/veil/apparition-hands.webp")`;

    this._resize();
    globalThis.addEventListener?.("resize", this._onResize, { passive: true });
    globalThis.addEventListener?.("pointermove", this._onPointerMove, { passive: true });
    document.addEventListener("visibilitychange", this._onVisibility);
  }

  _syncSprites(prof) {
    if (this._spriteKey === prof.key && this._spritePri) return;
    this._spriteKey = prof.key;
    this._spritePri = makeAshSprite(prof.primary);
    this._spriteSec = makeAshSprite(prof.secondary);
  }

  _applyBoardGrading(tier, prof) {
    const body = document.body;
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
    this.el.style.setProperty("--vf-pri", rgba(prof.primary, 0.85));
    this.el.style.setProperty("--vf-sec", rgba(prof.secondary, 0.85));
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

  _clearWarpWave() {
    this._warpWave = null;
    if (this.dispEl) this.dispEl.setAttribute("scale", "0");
    document.body?.classList?.remove("wh-veil-warping");
  }

  _teardown() {
    if (this._raf) { cancelAnimationFrame(this._raf); this._raf = 0; }
    for (const id of this._timers) clearTimeout(id);
    this._timers.clear();
    this._clearWarpWave();
    document.body?.classList?.remove("wh-veil-board-active", "wh-veil-shake");
    document.body?.style?.removeProperty("--vb-filter");
    globalThis.removeEventListener?.("resize", this._onResize);
    globalThis.removeEventListener?.("pointermove", this._onPointerMove);
    document.removeEventListener("visibilitychange", this._onVisibility);
    if (this.el) { this.el.remove(); this.el = null; }
    if (this.svgDefs) { this.svgDefs.remove(); this.svgDefs = null; }
    this.turbEl = null; this.dispEl = null;
    this.canvas = null; this.layer = null; this.ctx = null;
    this.riftA = null; this.riftB = null; this.fogA = null; this.fogB = null;
    this.handsEl = null; this.lumenEl = null;
    this._particles = []; this._dust = [];
    this._activeWhispers.clear();
    this._activeApparitions.clear();
    this._cogActive = false;
    this.level = 0; this.tier = "stable";
  }

  stop() { this._teardown(); }

  /** Запускает живую волну искажения самого пространства карты (#board feDisplacementMap). */
  _startWarpWave(peak = 14, life = 1.0) {
    if (document.body?.classList?.contains("wh-anim-off")) return;
    this._ensureSvgDefs();
    if (!this.dispEl) return;
    this._warpWave = {
      age: 0,
      life,
      peak,
      seed: Math.floor(Math.random() * 50) + 1
    };
    this.turbEl?.setAttribute("seed", String(this._warpWave.seed));
    document.body?.classList?.add("wh-veil-warping");
  }

  /** Просадка корабельных люмен-ламп (короткое жуткое мерцание света, как при сбое генератора). */
  _triggerLumenFlicker(heavy = false) {
    if (!this.el || document.body?.classList?.contains("wh-anim-off")) return;
    const cls = heavy ? "is-lumen-heavy" : "is-lumen-dip";
    this.el.classList.remove("is-lumen-heavy", "is-lumen-dip");
    void this.el.offsetWidth;
    this.el.classList.add(cls);
    this._timeout(() => this.el?.classList.remove(cls), heavy ? 520 : 280);
  }

  /** Медленное выползание призрачных рук из нижнего тумана (+5 и при прорывах). */
  _triggerHandsSurge(fromBreach = false) {
    if (!this.handsEl || this.mode !== "full") return;
    const cls = fromBreach ? "is-breach-hands" : "is-creep-hands";
    this.handsEl.classList.remove("is-breach-hands", "is-creep-hands");
    void this.handsEl.offsetWidth;
    this.handsEl.classList.add(cls);
    this._timeout(() => this.handsEl?.classList.remove(cls), fromBreach ? 2600 : 7200);
  }

  _syncParticleBudget() {
    const target = this.tier === "infernal" ? 36
      : this.tier === "torn" ? (this.level >= 4 ? 26 : 18)
      : this.tier === "thin" ? 12
      : (this.tier === "sacred" ? 20 : (this.tier === "dense" ? 10 : 0));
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
    const vx = kind === "embers" ? (Math.random() - 0.5) * 22
      : kind === "spores" ? (Math.random() - 0.5) * 10
      : kind === "incense" ? (Math.random() - 0.5) * 6
      : (x < w * 0.5 ? 1 : -1) * (5 + Math.random() * 14);
    const vy = kind === "embers" ? -(20 + Math.random() * 34)
      : kind === "incense" ? -(8 + Math.random() * 14)
      : kind === "spores" ? -(3 + Math.random() * 8)
      : -(4 + Math.random() * 12);
    return {
      x, y, vx, vy,
      size: kind === "spores" ? (2.8 + Math.random() * 4.2) : (1.8 + Math.random() * 3.0),
      alpha: 0.18 + Math.random() * 0.42,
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

    if (mode === "off" || tier === "stable") {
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

    // Стартовый прорыв при скачке Истончения вверх (+3, +4, +5)
    if (hadLoop && isBurstTriggerDelta(prevLevel, t)) {
      this.triggerBurst({ intensity: t >= 5 ? 1.25 : 0.9, god: nextGod });
    }

    // При переключении в «atmosphere» убираем видения, руки, шёпоты и Когитатор
    if (mode === "atmosphere") {
      this._activeWhispers.forEach(w => w.el.remove());
      this._activeWhispers.clear();
      this._activeApparitions.forEach(a => a.el.remove());
      this._activeApparitions.clear();
      this.handsEl?.classList.remove("is-breach-hands", "is-creep-hands");
      this.layer?.querySelectorAll(".wh-veil-cog").forEach(n => n.remove());
      this._cogActive = false;
    }

    if (!this._raf) {
      this._lastTs = 0;
      this._raf = requestAnimationFrame((ts) => this._tick(ts));
    }
  }

  /**
   * Настоящий «Прорыв Поля Геллера» (НИКАКОГО салюта!):
   *  1) Тряска палубы + просадка корабельных люменов + хроматический разрыв.
   *  2) Реальное искажение геометрии карты (#board feDisplacementMap 0→44→0).
   *  3) Вспышка краевых разломов + выползание рук из тумана + крупное видение Бога.
   *  4) Глубокий суб-бас гул корпуса (Web Audio) + тревога Когитатора.
   */
  triggerBurst({ intensity = 1, god = "", label = "" } = {}) {
    const mode = getVeilFxMode();
    if (mode === "off" || document.hidden || document.body?.classList?.contains("wh-anim-off")) return;
    const effGod = (god && VEIL_PROFILES[god]) ? god : (this.god || "undivided");
    const prof = VEIL_PROFILES[effGod] || VEIL_PROFILES.undivided;
    const ephemeral = !this.el;
    if (ephemeral) {
      this._ensure();
      this.profile = prof;
      this.el.className = `wh-veil-fx tier-burst god-${prof.key} ${mode === "atmosphere" ? "mode-atmo" : "mode-full"}`;
      this._applyProfileArt(prof);
    }

    const power = Math.max(0.7, Math.min(1.4, Number(intensity) || 1));

    // 1. Тряска палубы на #board
    document.body?.classList.remove("wh-veil-shake");
    void document.body?.offsetWidth;
    document.body?.classList.add("wh-veil-shake");
    this._timeout(() => document.body?.classList.remove("wh-veil-shake"), 560);

    // 2. Реальная деформация пространства самой сцены (SVG feDisplacementMap)
    this._startWarpWave(Math.round(38 * power), 1.85);

    // 3. Двойная просадка света (Gellar Capacitor sputter) + вспышка разломов и тумана
    this._triggerLumenFlicker(true);
    this.el.classList.remove("is-breach");
    void this.el.offsetWidth;
    this.el.classList.add("is-breach");
    this._timeout(() => this.el?.classList.remove("is-breach"), 1900);

    // 4. Крупное пугающее видение Бога + тянущиеся из нижнего дыма руки (только в режиме full)
    if (mode === "full") {
      this._triggerHandsSurge(true);
      if (prof.breachApparition || prof.apparitions?.length) {
        this._spawnApparition(effGod, "breach");
      }
      playGellarBreachSound(effGod);
      this._spawnCogitatorGlitch(label || "ПОЛЕ ГЕЛЛЕРА // КРИТИЧЕСКИЙ СБОЙ // ПРОРЫВ", effGod);
    }

    if (!this._raf) {
      this._lastTs = 0;
      this._raf = requestAnimationFrame((ts) => this._tick(ts));
    }
    if (ephemeral) {
      this._timeout(() => {
        if (this.tier === "stable" && !this._warpWave && !this._activeApparitions.size) this._teardown();
      }, 4200);
    }
  }

  _handlePointer(ev) {
    this._mouseX = ev.clientX;
    this._mouseY = ev.clientY;
    const now = performance.now();
    if (now - this._lastMouseCheck < 65) return;
    this._lastMouseCheck = now;

    for (const item of [...this._activeWhispers]) {
      if (item.shattered) continue;
      const dx = this._mouseX - item.px;
      const dy = this._mouseY - item.py;
      if (dx * dx + dy * dy < 145 * 145) this._shatterElement(item, this._activeWhispers, 12);
    }
    for (const app of [...this._activeApparitions]) {
      if (app.shattered || app.kind === "breach") continue;
      const dx = this._mouseX - app.px;
      const dy = this._mouseY - app.py;
      if (dx * dx + dy * dy < 170 * 170) this._shatterElement(app, this._activeApparitions, 16);
    }
  }

  _shatterElement(item, poolSet, ashCount) {
    if (item.shattered) return;
    item.shattered = true;
    item.el.classList.add("is-shatter");
    const rect = item.el.getBoundingClientRect?.();
    const cx = rect ? rect.left + rect.width * 0.5 : item.px;
    const cy = rect ? rect.top + rect.height * 0.5 : item.py;
    const spread = rect ? Math.max(40, rect.width * 0.35) : 70;
    // Мягкий дрейфующий пепел вверх, а не салют во все стороны
    for (let i = 0; i < ashCount; i++) {
      this._dust.push({
        x: cx + (Math.random() - 0.5) * spread * 1.2,
        y: cy + (Math.random() - 0.5) * Math.min(90, spread),
        vx: (Math.random() - 0.5) * 32,
        vy: -(14 + Math.random() * 38),
        size: 2.2 + Math.random() * 3.4,
        age: 0,
        life: 0.8 + Math.random() * 0.7,
        alt: i % 3 === 0
      });
    }
    this._timeout(() => {
      item.el.remove();
      poolSet.delete(item);
    }, 450);
  }

  /**
   * Проявляет крупный живописный образ из дымки:
   *  - kind="ambient": 300–430px на краю экрана, медленно плывёт и исчезает при наведении курсора;
   *  - kind="subliminal": 25-й кадр на 320ms во время просадки света (+5);
   *  - kind="breach": огромное (54–68vh) нависающее видение Бога при «Волне прорыва».
   */
  _spawnApparition(godOverride = "", kind = "ambient") {
    if (!this.layer || this.mode !== "full") return;
    if (kind === "ambient" && this._activeApparitions.size >= 1) return;
    if (this._activeApparitions.size >= 2) return;

    const godKey = godOverride || this.god || "undivided";
    const prof = VEIL_PROFILES[godKey] || this.profile;
    if (!prof.apparitions?.length) return;

    const artPath = kind === "breach" && prof.breachApparition
      ? prof.breachApparition
      : rand(prof.apparitions);

    const wrap = document.createElement("div");
    let px = (this._w || 1280) * 0.78;
    let py = (this._h || 720) * 0.48;
    let dur = 7.4;

    if (kind === "breach") {
      wrap.className = "wh-veil-apparition is-breach-vision";
      const side = Math.random() < 0.5 ? 24 : 76;
      wrap.style.left = `${side}vw`;
      wrap.style.top = `48vh`;
      px = (side / 100) * (this._w || 1280);
      py = 0.48 * (this._h || 720);
      dur = 2.6;
    } else if (kind === "subliminal") {
      wrap.className = "wh-veil-apparition is-subliminal";
      const side = Math.random() < 0.5 ? 26 : 74;
      wrap.style.left = `${side}vw`;
      wrap.style.top = `46vh`;
      px = (side / 100) * (this._w || 1280);
      py = 0.46 * (this._h || 720);
      dur = 0.42;
    } else {
      const zone = pickApparitionZone();
      const size = Math.round(300 + Math.random() * 130);
      wrap.className = "wh-veil-apparition is-ambient-vision";
      wrap.style.left = `${zone.x}vw`;
      wrap.style.top = `${zone.y}vh`;
      wrap.style.width = `${size}px`;
      wrap.style.height = `${size}px`;
      px = (zone.x / 100) * (this._w || 1280);
      py = (zone.y / 100) * (this._h || 720);
      dur = 7.2 + Math.random() * 2.8;
    }

    wrap.style.animationDuration = `${dur.toFixed(2)}s`;
    if (prof.apparitionFilter) wrap.style.setProperty("--va-filter", prof.apparitionFilter);

    const img = document.createElement("img");
    img.src = `${VEIL_ASSET_BASE}${artPath}`;
    img.alt = "";
    img.decoding = "async";
    wrap.appendChild(img);
    this.layer.appendChild(wrap);

    const rec = { el: wrap, px, py, kind, shattered: false };
    this._activeApparitions.add(rec);
    this._timeout(() => {
      if (!rec.shattered) {
        wrap.remove();
        this._activeApparitions.delete(rec);
      }
    }, dur * 1000 + 140);
  }

  _spawnWhisper() {
    if (!this.layer || this.mode !== "full") return;
    const maxW = this.tier === "infernal" ? 2 : 1;
    if (this._activeWhispers.size >= maxW) return;
    const godKey = this.god || rand(GOD_BAG);
    const prof = VEIL_PROFILES[godKey] || VEIL_PROFILES.undivided;
    const pool = VEIL_WHISPERS[godKey] || VEIL_WHISPERS.undivided;
    const zone = pickWhisperZone();
    const el = document.createElement("span");
    el.className = `wh-veil-whisper align-${zone.align}`;
    el.textContent = rand(pool);
    el.style.left = `${zone.x}vw`;
    el.style.top = `${zone.y}vh`;
    el.style.setProperty("--vw-col", rgba(prof.primary, 0.86));
    el.style.setProperty("--vw-glow", rgba(prof.primary, 0.45));
    const dur = 5.8 + Math.random() * 2.6;
    el.style.animationDuration = `${dur.toFixed(2)}s`;
    this.layer.appendChild(el);
    const item = {
      el,
      px: (zone.x / 100) * (this._w || 1280),
      py: (zone.y / 100) * (this._h || 720),
      shattered: false
    };
    this._activeWhispers.add(item);
    this._timeout(() => {
      if (!item.shattered) {
        el.remove();
        this._activeWhispers.delete(item);
      }
    }, dur * 1000 + 100);
  }

  _spawnCogitatorGlitch(overrideCorrupt = "", godOverride = "") {
    if (!this.layer || this.mode !== "full" || this._cogActive) return;
    const godKey = godOverride || this.god || rand(GOD_BAG);
    const prof = VEIL_PROFILES[godKey] || VEIL_PROFILES.undivided;
    const pool = COGITATOR_GLITCHES[godKey] || COGITATOR_GLITCHES.undivided;
    const item = rand(pool);
    const corruptLine = overrideCorrupt || item.corrupt;
    this._cogActive = true;

    const el = document.createElement("div");
    el.className = "wh-veil-cog";
    el.style.setProperty("--vc-col", rgba(prof.primary, 0.92));
    el.innerHTML = `<span class="wh-vc-dot"></span><span class="wh-vc-txt">${item.pre}</span>`;
    this.layer.appendChild(el);
    const txt = el.querySelector(".wh-vc-txt");

    this._timeout(() => {
      if (!el.isConnected) return;
      el.classList.add("is-corrupt");
      if (txt) txt.textContent = corruptLine;
    }, 780);
    this._timeout(() => {
      if (!el.isConnected) return;
      el.classList.remove("is-corrupt");
      el.classList.add("is-recover");
      if (txt) txt.textContent = item.post;
    }, 2550);
    this._timeout(() => {
      el.remove();
      this._cogActive = false;
    }, 3550);
  }

  _tick(ts) {
    this._raf = 0;
    if (!this.el || !this.ctx) return;
    if (document.hidden || document.body?.classList?.contains("wh-anim-off")) {
      this._lastTs = 0;
      this._raf = requestAnimationFrame((t) => this._tick(t));
      return;
    }
    const dt = this._lastTs ? Math.min(0.05, (ts - this._lastTs) / 1000) : 0.016;
    this._lastTs = ts;
    this._update(dt);
    this._render();

    if (this.tier !== "stable" || this._warpWave || this._dust.length || this._activeApparitions.size) {
      this._raf = requestAnimationFrame((t) => this._tick(t));
    }
  }

  _update(dt) {
    const w = this._w || 1280, h = this._h || 720;
    const prof = this.profile;

    // 0. Живое искажение пространства карты (#board SVG feDisplacementMap)
    if (this._warpWave && this.dispEl) {
      this._warpWave.age += dt;
      const t = this._warpWave.age / this._warpWave.life;
      if (t >= 1) {
        this._clearWarpWave();
      } else {
        // Быстрый ударный подъём и вязкое затухание
        const env = t < 0.16 ? (t / 0.16) : Math.pow(1 - (t - 0.16) / 0.84, 1.7);
        const scale = Math.max(0, this._warpWave.peak * env);
        this.dispEl.setAttribute("scale", scale.toFixed(1));
        const bfX = (0.010 + Math.sin(t * 9) * 0.004).toFixed(4);
        const bfY = (0.020 + Math.cos(t * 7) * 0.006).toFixed(4);
        this.turbEl?.setAttribute("baseFrequency", `${bfX} ${bfY}`);
      }
    }

    // 1. Периферийный пепел / угли / споры / ладан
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

    // 2. Пепел от рассыпавшихся шёпотов/видений
    for (let i = this._dust.length - 1; i >= 0; i--) {
      const d = this._dust[i];
      d.age += dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.vx *= 0.96;
      d.vy *= 0.97;
      if (d.age >= d.life) this._dust.splice(i, 1);
    }

    // 3. Периодическая пространственная рябь на самой карте (+3..+5)
    if ((this.tier === "torn" || this.tier === "infernal") && !this._warpWave) {
      this._rippleCooldown -= dt;
      if (this._rippleCooldown <= 0) {
        this._startWarpWave(this.tier === "infernal" ? 14 : 7, this.tier === "infernal" ? 1.25 : 0.9);
        this._rippleCooldown = this.tier === "infernal" ? (12 + Math.random() * 9) : (22 + Math.random() * 14);
      }
    }

    // 4. Просадка корабельных люмен-ламп + редкий 25-й кадр (+4/+5, только в full)
    if (this.mode === "full" && (this.tier === "infernal" || this.level >= 4)) {
      this._lumenCooldown -= dt;
      if (this._lumenCooldown <= 0) {
        this._triggerLumenFlicker(false);
        if (this.tier === "infernal" && Math.random() < 0.45) {
          this._spawnApparition("", "subliminal");
        }
        this._lumenCooldown = this.tier === "infernal" ? (14 + Math.random() * 12) : (26 + Math.random() * 16);
      }
    }

    // 5. Крупные видения Богов из дымки (+4 редко, +5 активнее, только в full)
    if (this.mode === "full" && (this.tier === "infernal" || this.level >= 4) && prof.apparitions?.length) {
      this._apparitionCooldown -= dt;
      if (this._apparitionCooldown <= 0) {
        this._spawnApparition("", "ambient");
        this._apparitionCooldown = this.tier === "infernal" ? (11 + Math.random() * 8) : (20 + Math.random() * 14);
      }
    }

    // 6. Призрачные когтистые руки, медленно поднимающиеся из нижнего тумана (+5, только в full)
    if (this.mode === "full" && this.tier === "infernal") {
      this._handsCooldown -= dt;
      if (this._handsCooldown <= 0) {
        this._triggerHandsSurge(false);
        this._handsCooldown = 19 + Math.random() * 14;
      }
    }

    // 7. Убегающие шёпоты (+3..+5, только в full)
    if (this.mode === "full" && (this.tier === "torn" || this.tier === "infernal")) {
      this._whisperCooldown -= dt;
      if (this._whisperCooldown <= 0) {
        this._spawnWhisper();
        this._whisperCooldown = this.tier === "infernal" ? (10 + Math.random() * 7) : (this.level >= 4 ? (14 + Math.random() * 8) : (18 + Math.random() * 12));
      }
    }

    // 8. Сбой телеметрии Когитатора (+4..+5, только в full)
    if (this.mode === "full" && this.level >= 4) {
      this._cogCooldown -= dt;
      if (this._cogCooldown <= 0) {
        this._spawnCogitatorGlitch();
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

// Пересчитать оверлей по завесе просматриваемой сцены.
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
