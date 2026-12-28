// module/apps/veil-overlay.mjs
// ════════════════════════════════════════════════════════════════════════
//  Хоррор-движок Завесы (Warhammer 40,000):
//   • «Голоса Варпа» в голове игрока: 5 уникальных шрифтов под каждого Бога,
//     живая расшифровка из шифра Энунции прямо на глазах (со срывом букв
//     обратно в руны), перекличка 2–3 голосов с разных сторон экрана,
//     личное обращение по имени персонажа игрока и навязчивые «царапины
//     на стене»; при приближении курсора голос ломается в шифр и сгорает.
//   • Резкие доработанные скримеры 25-го кадра (180–310мс, жёсткий контраст,
//     джиттер, RGB-разрыв, просадка света и хрип суб-баса — НИКАКИХ медленно
//     плавающих черепов!).
//   • Искажение самого полотна карты (#board): божественный цветокор,
//     SVG-рябь feDisplacementMap, бесшовный ползучий туман, угловые разломы.
//   • «Волна прорыва»: просадка люменов, тряска палубы, искажение карты,
//     резкий скример 25-го кадра + какофония 6–7 голосов + звук Поля Геллера
//     (Web Audio) + красная тревога Когитатора.
// ════════════════════════════════════════════════════════════════════════

import { veilTotal } from "../constants/veil.mjs";
import { readVeilForScene } from "../constants/scene-nexus.mjs";
import { ensureStyles } from "../helpers/lazy-css.mjs";
import {
  VEIL_ASSET_BASE, VEIL_PROFILES, VEIL_WHISPERS, VEIL_DIALOGUES,
  VEIL_PERSONAL_TEMPLATES, VEIL_SCRAWLS, VEIL_BREACH_IMPERATIVES,
  COGITATOR_GLITCHES, scrambleEnuncia,
  computeVeilFxTier, veilFxProfile, isBurstTriggerDelta, pickWhisperZone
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

/** Определяет чистое имя персонажа текущего игрока или выделенного токена для личного шёпота. */
function resolvePlayerCharacterName() {
  try {
    const raw = globalThis.game?.user?.character?.name
      || globalThis.canvas?.tokens?.controlled?.[0]?.name
      || "";
    const cleaned = String(raw)
      .replace(/\([^)]*\)/g, "")
      .replace(/\[[^\]]*\]/g, "")
      .trim();
    if (!cleaned || cleaned.length < 2) return "";
    // Берём имя (до 2 слов, чтобы не вставлять длинный титул)
    const parts = cleaned.split(/\s+/).filter(Boolean);
    return parts.slice(0, parts[0].length <= 4 && parts.length > 1 ? 2 : 1).join(" ");
  } catch {
    return "";
  }
}

/** Тонкий спрайт тлеющего пепла/искорки. */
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

/** Процедурный суб-бас гул прорыва Поля Геллера + резкий скрежет скримера (Web Audio API). */
let _audioCtx = null;
function playVeilAudio(kind = "breach", god = "undivided") {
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
    const isSting = kind === "screamer";
    const dur = isSting ? 0.58 : 2.35;
    const peak = Math.min(isSting ? 0.22 : 0.28, Math.max(0.05, vol * (isSting ? 0.26 : 0.34)));

    master.gain.setValueAtTime(0.0001, now);
    master.gain.exponentialRampToValueAtTime(peak, now + (isSting ? 0.018 : 0.08));
    if (!isSting) master.gain.exponentialRampToValueAtTime(peak * 0.52, now + 0.9);
    master.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    master.connect(_audioCtx.destination);

    // 1. Суб-бас провал Поля Геллера
    const sub = _audioCtx.createOscillator();
    const subFlt = _audioCtx.createBiquadFilter();
    sub.type = "sawtooth";
    const startHz = god === "khorne" ? 64 : (god === "tzeentch" ? 72 : 54);
    sub.frequency.setValueAtTime(isSting ? startHz * 1.6 : startHz, now);
    sub.frequency.exponentialRampToValueAtTime(isSting ? 34 : 24, now + dur * 0.9);
    subFlt.type = "lowpass";
    subFlt.Q.value = isSting ? 6.0 : 4.2;
    subFlt.frequency.setValueAtTime(isSting ? 520 : 280, now);
    subFlt.frequency.exponentialRampToValueAtTime(70, now + dur * 0.88);
    sub.connect(subFlt);
    subFlt.connect(master);
    sub.start(now);
    sub.stop(now + dur + 0.05);

    // 2. Диссонансный скрежет / варп-тритон
    const drone = _audioCtx.createOscillator();
    const droneGain = _audioCtx.createGain();
    drone.type = isSting ? "sawtooth" : "triangle";
    drone.frequency.setValueAtTime(isSting ? 310 : startHz * 1.414, now);
    drone.frequency.exponentialRampToValueAtTime(isSting ? 128 : startHz * 1.06, now + dur * 0.82);
    droneGain.gain.setValueAtTime(isSting ? 0.22 : 0.16, now);
    droneGain.gain.exponentialRampToValueAtTime(0.001, now + dur * 0.85);
    drone.connect(droneGain);
    droneGain.connect(master);
    drone.start(now);
    drone.stop(now + dur);

    // 3. Фильтрованный шёпот статики / резкий вдох тьмы
    const nDur = isSting ? 0.42 : 1.55;
    const bufLen = Math.floor(_audioCtx.sampleRate * nDur);
    const buf = _audioCtx.createBuffer(1, bufLen, _audioCtx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) data[i] = (Math.random() * 2 - 1) * 0.72;
    const noise = _audioCtx.createBufferSource();
    noise.buffer = buf;
    const bp = _audioCtx.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.value = isSting ? 3.2 : 2.2;
    bp.frequency.setValueAtTime(isSting ? 1450 : 880, now);
    bp.frequency.exponentialRampToValueAtTime(210, now + nDur * 0.92);
    const nGain = _audioCtx.createGain();
    nGain.gain.setValueAtTime(isSting ? 0.34 : 0.22, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + nDur);
    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(master);
    noise.start(now);
    noise.stop(now + nDur + 0.02);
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
    this._activeHands = new Set();
    this._cogActive = false;
    this._timers = new Set();
    this._intervals = new Set();
    this._warpWave = null;
    this._voiceCooldown = 3.2;
    this._cogCooldown = 14;
    this._screamerCooldown = 24;
    this._handCooldown = 19;
    this._lumenCooldown = 14;
    this._rippleCooldown = 12;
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
    document.body?.classList?.remove("wh-veil-warping");
  }

  _clearVoices() {
    for (const v of this._activeVoices) {
      this._clearInterval(v.cipherId);
      v.el.remove();
    }
    this._activeVoices.clear();
  }

  _teardown() {
    if (this._raf) { cancelAnimationFrame(this._raf); this._raf = 0; }
    for (const id of this._timers) clearTimeout(id);
    this._timers.clear();
    for (const id of this._intervals) clearInterval(id);
    this._intervals.clear();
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
    this.lumenEl = null;
    this._particles = []; this._dust = [];
    this._activeVoices.clear();
    this._activeHands.clear();
    this._cogActive = false;
    this.level = 0; this.tier = "stable";
  }

  stop() { this._teardown(); }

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

  _triggerLumenFlicker(heavy = false) {
    if (!this.el || document.body?.classList?.contains("wh-anim-off")) return;
    const cls = heavy ? "is-lumen-heavy" : "is-lumen-dip";
    this.el.classList.remove("is-lumen-heavy", "is-lumen-dip");
    void this.el.offsetWidth;
    this.el.classList.add(cls);
    this._timeout(() => this.el?.classList.remove(cls), heavy ? 460 : 240);
  }

  /**
   * ДОРАБОТАННЫЙ СКРИМЕР 25-ГО КАДРА (180–310мс!):
   * Резкая просадка света + судорожный высококонтрастный выпад с RGB-разрывом и
   * мгновенной обрезкой в темноту (никакого медленного 7-секундного плавания!).
   */
  _triggerScreamer(godOverride = "", fromBreach = false) {
    if (!this.layer || this.mode !== "full" || document.body?.classList?.contains("wh-anim-off")) return;
    const godKey = godOverride || this.god || "undivided";
    const prof = VEIL_PROFILES[godKey] || this.profile;
    const pool = prof.screamers;
    if (!pool?.length) return;

    const artPath = fromBreach && prof.breachScreamer ? prof.breachScreamer : rand(pool);
    const flashMs = fromBreach ? 310 : (190 + Math.floor(Math.random() * 90));

    // Короткий пред-удар света за 60мс + скрежет
    this._triggerLumenFlicker(fromBreach);
    if (!fromBreach) playVeilAudio("screamer", godKey);

    this._timeout(() => {
      if (!this.layer || !this.el) return;
      const wrap = document.createElement("div");
      wrap.className = `wh-veil-screamer${fromBreach ? " is-breach-screamer" : ""}`;
      // Размещаем крупный силуэт чуть смещённо к левому/правому флангу или чуть правее центра
      const sx = fromBreach ? (Math.random() < 0.5 ? 36 : 64) : (Math.random() < 0.5 ? 28 : 72);
      const sy = 46 + (Math.random() - 0.5) * 8;
      wrap.style.left = `${sx}vw`;
      wrap.style.top = `${sy}vh`;
      wrap.style.animationDuration = `${flashMs}ms`;

      const img = document.createElement("img");
      img.src = `${VEIL_ASSET_BASE}${artPath}`;
      img.alt = "";
      img.decoding = "sync";
      wrap.appendChild(img);
      this.layer.appendChild(wrap);

      // Независимые анимированные когтистые руки с разных краёв экрана при прорыве
      if (fromBreach) this._spawnAnimatedHands(3, true);

      // Жёсткое обрезание — мгновенно исчезает, оставляя мозг в вопросе «ЧТО ЭТО БЫЛО?!»
      this._timeout(() => wrap.remove(), flashMs + 30);
    }, fromBreach ? 75 : 55);
  }

  /**
   * Спавнит 1–3 независимые анимированные когтистые руки (анимированный RGBA WebP),
   * которые выползают с разных краёв экрана, реально разжимают/сжимают пальцы и
   * отдёргиваются в темноту при приближении курсора.
   */
  _spawnAnimatedHands(count = 1, fromBreach = false) {
    if (!this.layer || this.mode !== "full" || document.body?.classList?.contains("wh-anim-off")) return;
    if (!fromBreach && this._activeHands.size >= 1) return;
    const spots = [
      { x: 14, y: 102, rot: 14,  flip: 1,  scale: 0.92 }, // низ-лево тянется вправо-вверх
      { x: 86, y: 102, rot: -16, flip: -1, scale: 0.96 }, // низ-право тянется влево-вверх
      { x: -1, y: 62,  rot: 74,  flip: 1,  scale: 0.84 }, // левый край тянется из темноты
      { x: 101, y: 58, rot: -76, flip: -1, scale: 0.86 }  // правый край тянется из темноты
    ];
    // Перемешиваем без повторов
    const picked = [...spots].sort(() => Math.random() - 0.5).slice(0, Math.min(count, spots.length));
    const durMs = fromBreach ? 1550 : 3400;

    picked.forEach((sp, idx) => {
      this._timeout(() => {
        if (!this.layer) return;
        const wrap = document.createElement("div");
        wrap.className = `wh-veil-hand${fromBreach ? " is-breach-hand" : ""}`;
        const jitterX = (Math.random() - 0.5) * 6;
        const x = sp.x === -1 || sp.x === 101 ? sp.x : (sp.x + jitterX);
        wrap.style.left = `${x.toFixed(1)}vw`;
        wrap.style.top = `${sp.y.toFixed(1)}vh`;
        wrap.style.setProperty("--vh-rot", `${(sp.rot + (Math.random() - 0.5) * 10).toFixed(1)}deg`);
        wrap.style.setProperty("--vh-flip", String(sp.flip));
        wrap.style.setProperty("--vh-sc", (sp.scale * (0.92 + Math.random() * 0.16)).toFixed(2));
        wrap.style.animationDuration = `${durMs}ms`;

        const img = document.createElement("img");
        // Cache-bust query по индексу запускает цикл анимации WebP заново для каждой руки
        img.src = `${VEIL_ASSET_BASE}assets/veil/hand-claw-anim.webp?t=${Date.now() + idx}`;
        img.alt = "";
        wrap.appendChild(img);
        this.layer.appendChild(wrap);

        const rec = {
          el: wrap,
          px: (Math.max(5, Math.min(95, x)) / 100) * (this._w || 1280),
          py: (Math.min(86, sp.y - 12) / 100) * (this._h || 720),
          retracted: false
        };
        this._activeHands.add(rec);
        this._timeout(() => {
          if (!rec.retracted) {
            wrap.remove();
            this._activeHands.delete(rec);
          }
        }, durMs + 120);
      }, idx * 115);
    });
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

    if (hadLoop && isBurstTriggerDelta(prevLevel, t)) {
      this.triggerBurst({ intensity: t >= 5 ? 1.25 : 0.9, god: nextGod });
    }

    if (mode === "atmosphere") {
      this._clearVoices();
      this._activeHands.forEach(h => h.el.remove());
      this._activeHands.clear();
      this.layer?.querySelectorAll(".wh-veil-cog, .wh-veil-screamer, .wh-veil-hand").forEach(n => n.remove());
      this._cogActive = false;
    }

    if (!this._raf) {
      this._lastTs = 0;
      this._raf = requestAnimationFrame((ts) => this._tick(ts));
    }
  }

  /**
   * «ВОЛНА ПРОРЫВА» — Какофония Голосов + Резкий Скример 25-го кадра + Разрыв Реальности:
   *  1) Тряска палубы + реальное коробление карты (#board feDisplacementMap) + суб-бас гул.
   *  2) Резкий 25-й кадр активного Бога (310мс) + быстрый выпад рук снизу (580мс).
   *  3) Лавина из 6–7 голосов в голове: крупный выжженный императив + личное имя + эхо-шёпоты,
   *     судорожно расшифровывающиеся из шифра Энунции и сгорающие обратно в руны.
   *  4) Сверху по центру — красная тревога Когитатора.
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

    // 1. Тряска палубы + деформация карты
    document.body?.classList.remove("wh-veil-shake");
    void document.body?.offsetWidth;
    document.body?.classList.add("wh-veil-shake");
    this._timeout(() => document.body?.classList.remove("wh-veil-shake"), 540);
    this._startWarpWave(Math.round(36 * power), 1.8);

    this.el.classList.remove("is-breach");
    void this.el.offsetWidth;
    this.el.classList.add("is-breach");
    this._timeout(() => this.el?.classList.remove("is-breach"), 1950);

    if (mode === "full") {
      // 2. Звук прорыва Поля Геллера + резкий 25-й кадр активного Бога
      playVeilAudio("breach", effGod);
      this._triggerScreamer(effGod, true);

      // 3. Какофония Голосов в Голове (крупный императив + 5-6 лавинных шёпотов + личное имя)
      const impPool = VEIL_BREACH_IMPERATIVES[effGod] || VEIL_BREACH_IMPERATIVES.undivided;
      this._timeout(() => {
        this._spawnVoiceLine({
          text: rand(impPool),
          godKey: effGod,
          variant: "imperative",
          x: 50,
          y: 16,
          align: "center",
          dur: 2.9
        });
      }, 240);

      const whispers = VEIL_WHISPERS[effGod] || VEIL_WHISPERS.undivided;
      const charName = resolvePlayerCharacterName();
      const personalPool = VEIL_PERSONAL_TEMPLATES[effGod] || VEIL_PERSONAL_TEMPLATES.undivided;
      const slots = [
        { x: 11, y: 34, align: "left" },
        { x: 75, y: 26, align: "right" },
        { x: 14, y: 56, align: "left" },
        { x: 74, y: 50, align: "right" },
        { x: 72, y: 65, align: "right" }
      ];
      slots.forEach((slot, idx) => {
        this._timeout(() => {
          const line = (idx === 1 && charName)
            ? rand(personalPool).replaceAll("{NAME}", charName)
            : rand(whispers);
          this._spawnVoiceLine({
            text: line,
            godKey: effGod,
            variant: idx % 2 === 0 ? "cacophony" : "whisper",
            x: slot.x + (Math.random() - 0.5) * 4,
            y: slot.y + (Math.random() - 0.5) * 5,
            align: slot.align,
            dur: 2.6 + Math.random() * 1.1,
            force: true
          });
        }, 320 + idx * 135);
      });

      // 4. Красная тревога Когитатора
      this._spawnCogitatorGlitch(label || "ПОЛЕ ГЕЛЛЕРА // ВТОРЖЕНИЕ В НООСФЕРУ", effGod);
    }

    if (!this._raf) {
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
    if (now - this._lastMouseCheck < 65) return;
    this._lastMouseCheck = now;

    for (const item of [...this._activeVoices]) {
      if (item.shattered || item.variant === "imperative" || item.variant === "sacred") continue;
      const dx = this._mouseX - item.px;
      const dy = this._mouseY - item.py;
      if (dx * dx + dy * dy < 140 * 140) this._shatterVoice(item);
    }
    // Если подвести курсор к вылезающей анимированной руке — она резко отдёргивается в темноту!
    for (const hand of [...this._activeHands]) {
      if (hand.retracted) continue;
      const dx = this._mouseX - hand.px;
      const dy = this._mouseY - hand.py;
      if (dx * dx + dy * dy < 165 * 165) {
        hand.retracted = true;
        hand.el.classList.add("is-retract");
        this._timeout(() => { hand.el.remove(); this._activeHands.delete(hand); }, 340);
      }
    }
  }

  /** При приближении курсора голос пугается, ломается обратно в шифр Энунции и сгорает в пепел. */
  _shatterVoice(item) {
    if (item.shattered) return;
    item.shattered = true;
    this._clearInterval(item.cipherId);
    if (item.glyphs) {
      item.el.textContent = scrambleEnuncia(item.text, item.glyphs, 0);
    }
    item.el.classList.add("is-shatter");
    const rect = item.el.getBoundingClientRect?.();
    const cx = rect ? rect.left + rect.width * 0.5 : item.px;
    const cy = rect ? rect.top + rect.height * 0.5 : item.py;
    const spread = rect ? Math.max(40, rect.width * 0.42) : 70;
    for (let i = 0; i < 14; i++) {
      this._dust.push({
        x: cx + (Math.random() - 0.5) * spread * 1.2,
        y: cy + (Math.random() - 0.5) * 20,
        vx: (Math.random() - 0.5) * 38,
        vy: -(14 + Math.random() * 38),
        size: 2.0 + Math.random() * 3.0,
        age: 0,
        life: 0.75 + Math.random() * 0.6,
        alt: i % 3 === 0
      });
    }
    this._timeout(() => {
      item.el.remove();
      this._activeVoices.delete(item);
    }, 380);
  }

  /**
   * Рендерит одну живую строку голоса в голове с дешифровкой Энунции,
   * случайными сбоями отдельных букв и индивидуальным почерком Бога.
   */
  _spawnVoiceLine({ text, godKey, variant = "whisper", x, y, align = "left", dur = 6.2, tilt = null, scale = 1, force = false } = {}) {
    if (!this.layer || this.mode !== "full" || !text) return null;
    const maxV = force ? 10 : (this.tier === "infernal" ? 5 : 3);
    if (this._activeVoices.size >= maxV) return null;

    const prof = VEIL_PROFILES[godKey] || VEIL_PROFILES.undivided;
    const glyphs = prof.cipherGlyphs || "";
    const styleKey = prof.voiceStyle || "scrawl";
    const angle = tilt !== null ? tilt : ((Math.random() - 0.5) * (variant === "imperative" ? 2.2 : 5.4));

    const el = document.createElement("span");
    el.className = [
      "wh-veil-whisper",
      `vs-${styleKey}`,
      `vv-${variant}`,
      `align-${align}`
    ].join(" ");
    el.style.left = `${x.toFixed(2)}vw`;
    el.style.top = `${y.toFixed(2)}vh`;
    el.style.setProperty("--vw-col", rgba(prof.primary, variant === "imperative" ? 0.96 : 0.90));
    el.style.setProperty("--vw-sec", rgba(prof.secondary, 0.86));
    el.style.setProperty("--vw-glow", rgba(prof.primary, 0.55));
    el.style.setProperty("--vw-rot", `${angle.toFixed(2)}deg`);
    el.style.setProperty("--vw-scale", String(scale));
    el.style.animationDuration = `${dur.toFixed(2)}s`;

    // Начинаем с полного шифра Энунции (кроме Освящённой земли)
    el.textContent = glyphs ? scrambleEnuncia(text, glyphs, 0) : text;
    this.layer.appendChild(el);

    const rec = {
      el,
      text,
      glyphs,
      variant,
      px: (x / 100) * (this._w || 1280),
      py: (y / 100) * (this._h || 720),
      shattered: false,
      cipherId: 0
    };

    // Живая пошаговая расшифровка из глифов Энунции + редкие срывы букв + обратный распад в шифр
    if (glyphs) {
      const startTs = performance.now();
      const decodeMs = variant === "imperative" ? 420 : (variant === "cacophony" ? 480 : 760);
      const totalMs = dur * 1000;
      const chars = [...text];
      const gArr = [...glyphs];
      // Порядок проявления букв — хаотичный, чтобы текст «собирался в сознании»
      const lockAt = chars.map(() => 0.12 + Math.random() * 0.88);
      let nextSlipAt = decodeMs + 600 + Math.random() * 900;

      rec.cipherId = this._interval(() => {
        if (rec.shattered || !el.isConnected) {
          this._clearInterval(rec.cipherId);
          return;
        }
        const elapsed = performance.now() - startTs;
        if (elapsed < decodeMs) {
          const p = elapsed / decodeMs;
          el.textContent = chars.map((ch, i) => {
            if (" ….,—!?:".includes(ch)) return ch;
            return p >= lockAt[i] ? ch : gArr[Math.floor(Math.random() * gArr.length)];
          }).join("");
        } else if (elapsed > totalMs - 520) {
          // В финале голос снова распадается в шифр Энунции
          const pBack = Math.max(0, (totalMs - elapsed) / 520);
          el.textContent = scrambleEnuncia(text, glyphs, pBack * 0.85);
        } else if (elapsed >= nextSlipAt) {
          // Кратковременный срыв 1–2 букв обратно в руны на 90мс
          const glitchCount = styleKey === "glitch" ? 3 : 1;
          const out = [...chars];
          for (let k = 0; k < glitchCount; k++) {
            const idx = Math.floor(Math.random() * out.length);
            if (!" ….,—!?:".includes(out[idx])) out[idx] = gArr[Math.floor(Math.random() * gArr.length)];
          }
          el.textContent = out.join("");
          this._timeout(() => {
            if (!rec.shattered && el.isConnected) el.textContent = text;
          }, 95);
          nextSlipAt = elapsed + (styleKey === "glitch" ? 340 : 720) + Math.random() * 750;
        } else if (el.textContent !== text) {
          el.textContent = text;
        }
      }, 55);
    }

    this._activeVoices.add(rec);
    this._timeout(() => {
      if (!rec.shattered) {
        this._clearInterval(rec.cipherId);
        el.remove();
        this._activeVoices.delete(rec);
      }
    }, dur * 1000 + 120);
    return rec;
  }

  /** Режиссёр голосов в голове: выбирает одиночный шёпот, перекличку, личное имя или царапины безумия. */
  _directVoiceEvent() {
    if (!this.layer || this.mode !== "full") return;

    // В Освящённой земле — тихие благородные строчки Высокой Готики
    if (this.tier === "sacred" || this.tier === "dense") {
      const z = pickWhisperZone();
      this._spawnVoiceLine({
        text: rand(VEIL_WHISPERS.sacred),
        godKey: "sacred",
        variant: "sacred",
        x: z.x,
        y: z.y,
        align: z.align,
        dur: 6.4,
        tilt: 0
      });
      return;
    }

    const godKey = this.god || rand(GOD_BAG);
    const roll = Math.random();

    // 1. Личное обращение по имени персонажа (~20% на +3..+5+)
    const charName = resolvePlayerCharacterName();
    if (charName && this.level >= 3 && roll < 0.22) {
      const tpl = rand(VEIL_PERSONAL_TEMPLATES[godKey] || VEIL_PERSONAL_TEMPLATES.undivided);
      const z = pickWhisperZone();
      this._spawnVoiceLine({
        text: tpl.replaceAll("{NAME}", charName),
        godKey,
        variant: "personal",
        x: z.x,
        y: z.y,
        align: z.align,
        dur: 6.8,
        scale: 1.08
      });
      return;
    }

    // 2. Перекличка / спор 2–3 голосов с противоположных сторон экрана (~32% на +3..+5+)
    if (this.level >= 3 && roll < 0.54) {
      const seq = rand(VEIL_DIALOGUES[godKey] || VEIL_DIALOGUES.undivided);
      const startSide = Math.random() < 0.5 ? "left" : "right";
      seq.forEach((line, idx) => {
        const side = idx % 2 === 0 ? startSide : (startSide === "left" ? "right" : "left");
        const z = pickWhisperZone(Math.random, side);
        const isFinalShout = idx === seq.length - 1 && line === line.toUpperCase();
        this._timeout(() => {
          this._spawnVoiceLine({
            text: line,
            godKey,
            variant: isFinalShout ? "retort" : (idx === 0 ? "whisper" : "reply"),
            x: z.x,
            y: z.y,
            align: z.align,
            dur: 5.4 + idx * 0.4,
            scale: isFinalShout ? 1.16 : 1
          });
        }, idx * 1250);
      });
      return;
    }

    // 3. Навязчивые «царапины на стене» каскадом (~22% на +4/+5+)
    if (this.level >= 4 && roll < 0.76) {
      const seq = rand(VEIL_SCRAWLS[godKey] || VEIL_SCRAWLS.undivided);
      const side = Math.random() < 0.5 ? "left" : "right";
      const baseX = side === "left" ? (10 + Math.random() * 6) : (73 + Math.random() * 3);
      const baseY = 34 + Math.random() * 14;
      seq.forEach((line, idx) => {
        this._timeout(() => {
          this._spawnVoiceLine({
            text: line,
            godKey,
            variant: idx === seq.length - 1 ? "retort" : "scrawl",
            x: baseX + (side === "left" ? idx * 1.8 : -idx * 1.8),
            y: baseY + idx * 5.2,
            align: side,
            dur: 4.8 + idx * 0.25,
            tilt: (idx % 2 === 0 ? -1 : 1) * (1.8 + idx * 1.1),
            scale: 0.92 + idx * 0.14,
            force: true
          });
        }, idx * 420);
      });
      return;
    }

    // 4. Одиночный периферийный шёпот
    const z = pickWhisperZone();
    this._spawnVoiceLine({
      text: rand(VEIL_WHISPERS[godKey] || VEIL_WHISPERS.undivided),
      godKey,
      variant: "whisper",
      x: z.x,
      y: z.y,
      align: z.align,
      dur: 6.2 + Math.random() * 2.2
    });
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
    }, 760);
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

    if (this.tier !== "stable" || this._warpWave || this._dust.length || this._activeVoices.size) {
      this._raf = requestAnimationFrame((t) => this._tick(t));
    }
  }

  _update(dt) {
    const w = this._w || 1280, h = this._h || 720;
    const prof = this.profile;

    // 0. Живое искажение карты (#board feDisplacementMap)
    if (this._warpWave && this.dispEl) {
      this._warpWave.age += dt;
      const t = this._warpWave.age / this._warpWave.life;
      if (t >= 1) {
        this._clearWarpWave();
      } else {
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

    // 2. Пепел от рассыпавшихся голосов
    for (let i = this._dust.length - 1; i >= 0; i--) {
      const d = this._dust[i];
      d.age += dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.vx *= 0.96;
      d.vy *= 0.97;
      if (d.age >= d.life) this._dust.splice(i, 1);
    }

    // 3. Периодическая пространственная рябь на карте (+3..+5)
    if ((this.tier === "torn" || this.tier === "infernal") && !this._warpWave) {
      this._rippleCooldown -= dt;
      if (this._rippleCooldown <= 0) {
        this._startWarpWave(this.tier === "infernal" ? 13 : 6, this.tier === "infernal" ? 1.2 : 0.85);
        this._rippleCooldown = this.tier === "infernal" ? (14 + Math.random() * 10) : (24 + Math.random() * 14);
      }
    }

    // 4. Редкая просадка света (+4/+5, full)
    if (this.mode === "full" && (this.tier === "infernal" || this.level >= 4)) {
      this._lumenCooldown -= dt;
      if (this._lumenCooldown <= 0) {
        this._triggerLumenFlicker(false);
        this._lumenCooldown = this.tier === "infernal" ? (15 + Math.random() * 12) : (26 + Math.random() * 16);
      }
    }

    // 5. Редкий резкий скример 25-го кадра (+5+ Инфернальная, только full — НИКАКИХ медленных плаваний!)
    if (this.mode === "full" && this.tier === "infernal" && prof.screamers?.length) {
      this._screamerCooldown -= dt;
      if (this._screamerCooldown <= 0) {
        this._triggerScreamer("", false);
        this._screamerCooldown = 24 + Math.random() * 18;
      }
      // Одиночная живая анимированная рука, тянущаяся из тёмного края экрана (отдёргивается от курсора)
      this._handCooldown -= dt;
      if (this._handCooldown <= 0) {
        this._spawnAnimatedHands(1, false);
        this._handCooldown = 22 + Math.random() * 16;
      }
    }

    // 6. Голоса в голове (освящённые литании на −3..−1; шёпот, перекличка, имя, царапины на +2..+5+)
    if (this.mode === "full" && (this.tier === "sacred" || this.level >= 2)) {
      this._voiceCooldown -= dt;
      if (this._voiceCooldown <= 0) {
        this._directVoiceEvent();
        this._voiceCooldown = this.tier === "infernal" ? (6.5 + Math.random() * 5.0)
          : this.level >= 4 ? (9.0 + Math.random() * 6.0)
          : this.level >= 3 ? (12.0 + Math.random() * 7.0)
          : (17.0 + Math.random() * 10.0);
      }
    }

    // 7. Сбой телеметрии Когитатора (+4..+5+, только full)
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
