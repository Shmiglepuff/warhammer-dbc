// module/apps/veil-overlay.mjs
// ════════════════════════════════════════════════════════════════════════
//  Атмосферный движок Завесы (Warhammer 40,000):
//   • Единый лёгкий <canvas> по периферии экрана (центр поля боя всегда чист):
//     частицы материи Бога (угли Кхорна, споры Нургла, нити Тзинча, шёлк
//     Слаанеш, пепел Неделимого, золотая пыльца Освящённой земли),
//     процедурные трещины реальности в углах, мимолётные проблески из-за
//     Завесы (+5) и ударные волны при Пси-Феноменах / Варп-Прорывах.
//   • Редкие периферийные шёпоты, рассыпающиеся в пыль при приближении курсора.
//   • Короткие сбои телеметрии Когитатора / Ауспекса на +4 и +5.
//   • Настройка клиента: «full» / «atmosphere» / «off» + учёт wh-anim-off.
// ════════════════════════════════════════════════════════════════════════

import { veilTotal } from "../constants/veil.mjs";
import { readVeilForScene } from "../constants/scene-nexus.mjs";
import { ensureStyles } from "../helpers/lazy-css.mjs";
import {
  VEIL_PROFILES, VEIL_WHISPERS, COGITATOR_GLITCHES,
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

function makeBranchingCrack(w, h, style, burst = false) {
  // Якорь строго по углам / краям экрана — никогда по центру карты.
  const corner = Math.floor(Math.random() * 4);
  const edgeOffset = 0.04 + Math.random() * 0.22;
  let sx, sy, baseAng;
  if (corner === 0) { sx = w * edgeOffset; sy = 0; baseAng = 0.65 + Math.random() * 0.7; }
  else if (corner === 1) { sx = w * (1 - edgeOffset); sy = 0; baseAng = Math.PI - (0.65 + Math.random() * 0.7); }
  else if (corner === 2) { sx = w * edgeOffset; sy = h; baseAng = -(0.65 + Math.random() * 0.7); }
  else { sx = w * (1 - edgeOffset); sy = h; baseAng = Math.PI + (0.65 + Math.random() * 0.7); }
  // Иногда выходим из левого/правого края в верхней/нижней трети
  if (Math.random() < 0.42) {
    const left = Math.random() < 0.5;
    sx = left ? 0 : w;
    sy = Math.random() < 0.5 ? h * (0.08 + Math.random() * 0.22) : h * (0.7 + Math.random() * 0.22);
    baseAng = left ? (Math.random() * 0.8 - 0.4) : (Math.PI + (Math.random() * 0.8 - 0.4));
  }

  const maxLen = Math.min(w, h) * (burst ? (0.24 + Math.random() * 0.14) : (0.14 + Math.random() * 0.14));
  const segs = style === "prism" ? 7 : (style === "vein" ? 11 : 9);
  const step = maxLen / segs;
  const jitter = style === "prism" ? 0.48 : (style === "porcelain" ? 0.26 : (style === "vein" ? 0.34 : 0.42));

  const buildPath = (x0, y0, ang, count, lenStep, depth) => {
    const pts = [{ x: x0, y: y0 }];
    const children = [];
    let x = x0, y = y0, a = ang;
    for (let i = 0; i < count; i++) {
      a += (Math.random() - 0.5) * jitter * 2;
      x += Math.cos(a) * lenStep * (0.78 + Math.random() * 0.44);
      y += Math.sin(a) * lenStep * (0.78 + Math.random() * 0.44);
      pts.push({ x, y });
      if (depth < 2 && i >= 1 && i < count - 1 && Math.random() < (depth === 0 ? 0.45 : 0.22)) {
        const side = Math.random() < 0.5 ? 1 : -1;
        const forkAng = a + side * (style === "prism" ? 0.65 : (0.35 + Math.random() * 0.55));
        children.push(buildPath(x, y, forkAng, Math.max(2, Math.floor(count * 0.52)), lenStep * 0.72, depth + 1));
      }
    }
    return { pts, children };
  };

  return {
    root: buildPath(sx, sy, baseAng, segs, step, 0),
    style,
    age: 0,
    life: burst ? (1.9 + Math.random() * 0.9) : (6.5 + Math.random() * 5.5),
    width: burst ? 2.4 : (style === "porcelain" ? 1.1 : (style === "scar" ? 2.1 : 1.5)),
    seed: Math.random() * 10
  };
}

function makeGlimpse(w, h, kind) {
  // Избегаем левого верхнего дока сцены и нижнего HUD токена
  const spots = [
    { x: w * (0.64 + Math.random() * 0.14), y: h * (0.14 + Math.random() * 0.14) },
    { x: w * (0.64 + Math.random() * 0.14), y: h * (0.58 + Math.random() * 0.14) },
    { x: w * (0.11 + Math.random() * 0.09), y: h * (0.38 + Math.random() * 0.24) }
  ];
  const pt = rand(spots);
  return {
    kind,
    x: pt.x,
    y: pt.y,
    size: 46 + Math.random() * 44,
    rot: Math.random() * Math.PI * 2,
    spin: (Math.random() - 0.5) * 0.22,
    age: 0,
    life: 3.6 + Math.random() * 2.6,
    flies: kind === "flies" ? Array.from({ length: 5 }, (_, i) => ({ ang: i * 1.25, rad: 16 + Math.random() * 34, spd: 2.2 + Math.random() * 2.4 })) : null
  };
}

class VeilOverlay {
  constructor() {
    this.el = null;
    this.canvas = null;
    this.ctx = null;
    this.level = 0;
    this.tier = "stable";
    this.god = "";
    this.mode = "full";
    this.profile = VEIL_PROFILES.undivided;
    this._raf = 0;
    this._lastTs = 0;
    this._w = 0;
    this._h = 0;
    this._dpr = 1;
    this._particles = [];
    this._dust = [];
    this._cracks = [];
    this._glimpses = [];
    this._bursts = [];
    this._activeWhispers = new Set();
    this._cogActive = false;
    this._timers = new Set();
    this._whisperCooldown = 4;
    this._cogCooldown = 14;
    this._crackCooldown = 2;
    this._glimpseCooldown = 7;
    this._glitchCooldown = 12;
    this._mouseX = -9999;
    this._mouseY = -9999;
    this._lastMouseCheck = 0;
    this._onResize = () => this._resize();
    this._onPointerMove = (ev) => this._handlePointer(ev);
    this._onVisibility = () => { if (!document.hidden) this._lastTs = 0; };
  }

  _ensure() {
    if (this.el) return;
    const el = document.createElement("div");
    el.className = "wh-veil-fx";
    el.setAttribute("aria-hidden", "true");
    el.innerHTML = `<div class="wh-veil-vignette"></div><canvas class="wh-veil-canvas"></canvas><div class="wh-veil-layer"></div>`;
    document.body.appendChild(el);
    this.el = el;
    this.canvas = el.querySelector(".wh-veil-canvas");
    this.layer = el.querySelector(".wh-veil-layer");
    this.ctx = this.canvas?.getContext?.("2d") || null;
    this._resize();
    globalThis.addEventListener?.("resize", this._onResize, { passive: true });
    globalThis.addEventListener?.("pointermove", this._onPointerMove, { passive: true });
    document.addEventListener("visibilitychange", this._onVisibility);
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

  _teardown() {
    if (this._raf) { cancelAnimationFrame(this._raf); this._raf = 0; }
    for (const id of this._timers) clearTimeout(id);
    this._timers.clear();
    globalThis.removeEventListener?.("resize", this._onResize);
    globalThis.removeEventListener?.("pointermove", this._onPointerMove);
    document.removeEventListener("visibilitychange", this._onVisibility);
    if (this.el) { this.el.remove(); this.el = null; }
    this.canvas = null; this.layer = null; this.ctx = null;
    this._particles = []; this._dust = []; this._cracks = [];
    this._glimpses = []; this._bursts = [];
    this._activeWhispers.clear();
    this._cogActive = false;
    this.level = 0; this.tier = "stable";
  }

  stop() { this._teardown(); }

  _syncParticleBudget() {
    const target = this.tier === "infernal" ? 54
      : this.tier === "torn" ? (this.level >= 4 ? 38 : 26)
      : this.tier === "thin" ? 16
      : (this.tier === "sacred" ? 20 : (this.tier === "dense" ? 12 : 0));
    while (this._particles.length < target) this._particles.push(this._makeParticle(true));
    if (this._particles.length > target) this._particles.length = target;
  }

  _makeParticle(randomPos = false) {
    const w = this._w || 1280, h = this._h || 720;
    const kind = this.profile.particleKind;
    // Держим частицы преимущественно по периферии (края/углы)
    let x, y;
    const edgeBand = Math.random();
    if (randomPos) {
      if (edgeBand < 0.34) { x = Math.random() * w * 0.26; y = Math.random() * h; }
      else if (edgeBand < 0.68) { x = w * (0.74 + Math.random() * 0.26); y = Math.random() * h; }
      else if (edgeBand < 0.85) { x = Math.random() * w; y = Math.random() * h * 0.22; }
      else { x = Math.random() * w; y = h * (0.76 + Math.random() * 0.24); }
    } else if (kind === "embers" || kind === "incense") {
      x = Math.random() < 0.5 ? Math.random() * w * 0.35 : w * (0.65 + Math.random() * 0.35);
      y = h + 12;
    } else if (kind === "spores") {
      x = Math.random() * w;
      y = h * (0.72 + Math.random() * 0.3);
    } else {
      x = Math.random() < 0.5 ? -8 : w + 8;
      y = Math.random() * h;
    }
    const vx = kind === "embers" ? (Math.random() - 0.5) * 18
      : kind === "spores" ? (Math.random() - 0.5) * 12
      : kind === "incense" ? (Math.random() - 0.5) * 8
      : (x < w * 0.5 ? 1 : -1) * (6 + Math.random() * 14);
    const vy = kind === "embers" ? -(22 + Math.random() * 38)
      : kind === "incense" ? -(10 + Math.random() * 16)
      : kind === "spores" ? -(4 + Math.random() * 10)
      : (Math.random() - 0.5) * 14;
    return {
      x, y, vx, vy,
      size: kind === "spores" ? (2.2 + Math.random() * 3.4)
        : kind === "silk" ? (3 + Math.random() * 5)
        : (1.2 + Math.random() * 2.4),
      alpha: 0.22 + Math.random() * 0.52,
      phase: Math.random() * Math.PI * 2,
      life: 4 + Math.random() * 8,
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
    this.el.style.setProperty("--vf-vig", this.profile.vignette);
    this.el.style.setProperty("--vf-pri", rgba(this.profile.primary, 0.85));
    this.el.style.setProperty("--vf-sec", rgba(this.profile.secondary, 0.85));
    this._syncParticleBudget();

    // Стартовый импульс при пересечении порогов вверх (+3, +4, +5)
    if (hadLoop && isBurstTriggerDelta(prevLevel, t)) {
      this.triggerBurst({ intensity: t >= 5 ? 1.25 : 0.9, god: nextGod });
    }

    // При переключении в «atmosphere» убираем активные текстовые элементы сразу
    if (mode === "atmosphere") {
      this._activeWhispers.forEach(w => w.el.remove());
      this._activeWhispers.clear();
      this.layer?.querySelectorAll(".wh-veil-cog").forEach(n => n.remove());
      this._cogActive = false;
    }

    if (!this._raf) {
      this._lastTs = 0;
      this._raf = requestAnimationFrame((ts) => this._tick(ts));
    }
  }

  /** Запускает разовую ударную волну прорыва (при Феноменах, Прорывах, сдвиге Завесы или кнопке ГМа). */
  triggerBurst({ intensity = 1, god = "", label = "" } = {}) {
    const mode = getVeilFxMode();
    if (mode === "off" || document.hidden || document.body?.classList?.contains("wh-anim-off")) return;
    const effGod = (god && VEIL_PROFILES[god]) ? god : (this.god || "undivided");
    const prof = VEIL_PROFILES[effGod] || VEIL_PROFILES.undivided;
    const ephemeral = !this.el;
    if (ephemeral) {
      this._ensure();
      this.profile = prof;
      this.el.className = `wh-veil-fx tier-burst god-${prof.key}`;
      this.el.style.setProperty("--vf-vig", prof.vignette);
      this.el.style.setProperty("--vf-pri", rgba(prof.primary, 0.85));
      this.el.style.setProperty("--vf-sec", rgba(prof.secondary, 0.85));
    }
    const w = this._w || 1280, h = this._h || 720;
    const cx = Math.random() < 0.5 ? w * 0.14 : w * 0.86;
    const cy = Math.random() < 0.5 ? h * 0.16 : h * 0.84;
    this._bursts.push({
      x: cx, y: cy, age: 0, life: 1.85,
      intensity: Math.max(0.6, Math.min(1.5, Number(intensity) || 1)),
      pri: prof.primary, sec: prof.secondary
    });
    // 2 мгновенные трещины разлома + выброс частиц
    this._cracks.push(makeBranchingCrack(w, h, prof.crackStyle === "none" ? "jagged" : prof.crackStyle, true));
    if (intensity >= 1) this._cracks.push(makeBranchingCrack(w, h, prof.crackStyle === "none" ? "jagged" : prof.crackStyle, true));
    for (let i = 0; i < 24; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 45 + Math.random() * 140;
      this._dust.push({
        x: cx, y: cy,
        vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd,
        size: 1.5 + Math.random() * 2.6,
        age: 0, life: 0.9 + Math.random() * 0.9,
        color: i % 3 === 0 ? prof.secondary : prof.primary
      });
    }
    this._flashGlitch();
    if (label && mode === "full") this._spawnCogitatorGlitch(label, effGod);

    if (!this._raf) {
      this._lastTs = 0;
      this._raf = requestAnimationFrame((ts) => this._tick(ts));
    }
    if (ephemeral) {
      this._timeout(() => {
        if (this.tier === "stable" && !this._bursts.length) this._teardown();
      }, 2400);
    }
  }

  _flashGlitch() {
    if (!this.el) return;
    this.el.classList.remove("is-glitch");
    void this.el.offsetWidth;
    this.el.classList.add("is-glitch");
    this._timeout(() => this.el?.classList.remove("is-glitch"), 260);
  }

  _handlePointer(ev) {
    this._mouseX = ev.clientX;
    this._mouseY = ev.clientY;
    const now = performance.now();
    if (now - this._lastMouseCheck < 65 || !this._activeWhispers.size) return;
    this._lastMouseCheck = now;
    for (const item of [...this._activeWhispers]) {
      if (item.shattered) continue;
      const dx = this._mouseX - item.px;
      const dy = this._mouseY - item.py;
      if (dx * dx + dy * dy < 145 * 145) this._shatterWhisper(item);
    }
  }

  _shatterWhisper(item) {
    if (item.shattered) return;
    item.shattered = true;
    item.el.classList.add("is-shatter");
    const rect = item.el.getBoundingClientRect?.();
    const cx = rect ? rect.left + rect.width * 0.5 : item.px;
    const cy = rect ? rect.top + rect.height * 0.5 : item.py;
    const spread = rect ? Math.max(40, rect.width * 0.45) : 70;
    for (let i = 0; i < 16; i++) {
      this._dust.push({
        x: cx + (Math.random() - 0.5) * spread * 1.4,
        y: cy + (Math.random() - 0.5) * 18,
        vx: (Math.random() - 0.5) * 65,
        vy: -(12 + Math.random() * 44),
        size: 1.2 + Math.random() * 2.1,
        age: 0,
        life: 0.65 + Math.random() * 0.55,
        color: item.colorRgb
      });
    }
    this._timeout(() => {
      item.el.remove();
      this._activeWhispers.delete(item);
    }, 360);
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
    el.style.setProperty("--vw-col", rgba(prof.primary, 0.78));
    el.style.setProperty("--vw-glow", rgba(prof.primary, 0.45));
    const dur = 5.4 + Math.random() * 2.6;
    el.style.animationDuration = `${dur.toFixed(2)}s`;
    this.layer.appendChild(el);
    const item = {
      el,
      px: (zone.x / 100) * (this._w || 1280),
      py: (zone.y / 100) * (this._h || 720),
      colorRgb: prof.primary,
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
    }, 820);
    this._timeout(() => {
      if (!el.isConnected) return;
      el.classList.remove("is-corrupt");
      el.classList.add("is-recover");
      if (txt) txt.textContent = item.post;
    }, 2450);
    this._timeout(() => {
      el.remove();
      this._cogActive = false;
    }, 3450);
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

    if (this.tier !== "stable" || this._bursts.length || this._cracks.length || this._dust.length) {
      this._raf = requestAnimationFrame((t) => this._tick(t));
    }
  }

  _update(dt) {
    const w = this._w || 1280, h = this._h || 720;
    const prof = this.profile;

    // 1. Частицы
    for (let i = 0; i < this._particles.length; i++) {
      const p = this._particles[i];
      p.age += dt;
      p.phase += dt * (prof.particleKind === "silk" ? 1.8 : 1.1);
      const sway = prof.particleKind === "spores" ? Math.sin(p.phase) * 14
        : prof.particleKind === "silk" ? Math.sin(p.phase) * 26
        : Math.sin(p.phase) * 8;
      p.x += (p.vx + sway * 0.45) * dt;
      p.y += p.vy * dt;
      if (p.age >= p.life || p.x < -30 || p.x > w + 30 || p.y < -30 || p.y > h + 30) {
        this._particles[i] = this._makeParticle(false);
      }
    }

    // 2. Пыль от рассыпавшихся шёпотов и всплесков
    for (let i = this._dust.length - 1; i >= 0; i--) {
      const d = this._dust[i];
      d.age += dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.vx *= 0.96;
      d.vy *= 0.96;
      if (d.age >= d.life) this._dust.splice(i, 1);
    }

    // 3. Трещины реальности (на Прорывающейся +3/+4 и Инфернальной +5+)
    for (let i = this._cracks.length - 1; i >= 0; i--) {
      this._cracks[i].age += dt;
      if (this._cracks[i].age >= this._cracks[i].life) this._cracks.splice(i, 1);
    }
    if (this.tier === "torn" || this.tier === "infernal") {
      const maxCracks = this.tier === "infernal" ? 4 : (this.level >= 4 ? 2 : 1);
      this._crackCooldown -= dt;
      if (this._crackCooldown <= 0 && this._cracks.length < maxCracks) {
        this._cracks.push(makeBranchingCrack(w, h, prof.crackStyle, false));
        this._crackCooldown = this.tier === "infernal" ? (2.6 + Math.random() * 2.4) : (4.5 + Math.random() * 4.5);
      }
    }

    // 4. Проблески из-за Завесы (глаза, астролябии, мухи, зеркальные дуги)
    for (let i = this._glimpses.length - 1; i >= 0; i--) {
      const g = this._glimpses[i];
      g.age += dt;
      g.rot += g.spin * dt;
      if (g.age >= g.life) this._glimpses.splice(i, 1);
    }
    if ((this.tier === "infernal" || this.level >= 4) && prof.glimpseKind !== "none") {
      const maxG = this.tier === "infernal" ? 2 : 1;
      this._glimpseCooldown -= dt;
      if (this._glimpseCooldown <= 0 && this._glimpses.length < maxG) {
        this._glimpses.push(makeGlimpse(w, h, prof.glimpseKind));
        this._glimpseCooldown = this.tier === "infernal" ? (5.5 + Math.random() * 5) : (12 + Math.random() * 9);
      }
    }

    // 5. Ударные волны
    for (let i = this._bursts.length - 1; i >= 0; i--) {
      this._bursts[i].age += dt;
      if (this._bursts[i].age >= this._bursts[i].life) this._bursts.splice(i, 1);
    }

    // 6. Редкий микро-глитч краёв (+3..+5)
    if (this.tier === "torn" || this.tier === "infernal") {
      this._glitchCooldown -= dt;
      if (this._glitchCooldown <= 0) {
        this._flashGlitch();
        this._glitchCooldown = this.tier === "infernal" ? (9 + Math.random() * 9) : (18 + Math.random() * 14);
      }
    }

    // 7. Убегающие шёпоты (+3..+5, только в режиме «full»)
    if (this.mode === "full" && (this.tier === "torn" || this.tier === "infernal")) {
      this._whisperCooldown -= dt;
      if (this._whisperCooldown <= 0) {
        this._spawnWhisper();
        this._whisperCooldown = this.tier === "infernal" ? (11 + Math.random() * 7) : (this.level >= 4 ? (15 + Math.random() * 9) : (20 + Math.random() * 12));
      }
    }

    // 8. Сбой телеметрии Когитатора (+4..+5, только в режиме «full»)
    if (this.mode === "full" && this.level >= 4) {
      this._cogCooldown -= dt;
      if (this._cogCooldown <= 0) {
        this._spawnCogitatorGlitch();
        this._cogCooldown = this.tier === "infernal" ? (24 + Math.random() * 16) : (34 + Math.random() * 20);
      }
    }
  }

  _drawCrackNode(ctx, node, alpha, width, pri, sec, style) {
    const pts = node.pts;
    const totalSegs = pts.length - 1;
    if (totalSegs < 1) return;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    // Сегментная отрисовка с сужением от края экрана к острию разлома
    for (let i = 0; i < totalSegs; i++) {
      const p0 = pts[i], p1 = pts[i + 1];
      const taper = Math.max(0.18, 1 - (i / totalSegs) * 0.82);
      const segW = Math.max(0.55, width * taper);
      const segA = alpha * (0.45 + 0.55 * taper);

      // 1. Мягкий эфирный ореол
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.strokeStyle = rgba(pri, segA * 0.34);
      ctx.lineWidth = segW * 4.4;
      ctx.stroke();

      // 2. Призматический хроматический сдвиг (Тзинч)
      if (style === "prism") {
        ctx.beginPath();
        ctx.moveTo(p0.x + 2.2, p0.y - 1.2);
        ctx.lineTo(p1.x + 2.2, p1.y - 1.2);
        ctx.strokeStyle = rgba(sec, segA * 0.48);
        ctx.lineWidth = segW * 1.05;
        ctx.stroke();
      }

      // 3. Тёмная бездна самого разлома реальности (физическая трещина, а не плоская неоновая линия)
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.strokeStyle = `rgba(5, 2, 10, ${(segA * 0.92).toFixed(3)})`;
      ctx.lineWidth = segW * 1.6;
      ctx.stroke();

      // 4. Кромка энергии Варпа + острый блик
      ctx.beginPath();
      ctx.moveTo(p0.x + 0.55, p0.y - 0.35);
      ctx.lineTo(p1.x + 0.55, p1.y - 0.35);
      ctx.strokeStyle = rgba(style === "scar" ? pri : sec, segA * 0.88);
      ctx.lineWidth = Math.max(0.45, segW * 0.62);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(p0.x + 0.4, p0.y - 0.25);
      ctx.lineTo(p1.x + 0.4, p1.y - 0.25);
      ctx.strokeStyle = `rgba(255, 244, 250, ${(segA * 0.54).toFixed(3)})`;
      ctx.lineWidth = Math.max(0.35, segW * 0.26);
      ctx.stroke();
    }

    for (const ch of node.children) {
      this._drawCrackNode(ctx, ch, alpha * 0.74, Math.max(0.55, width * 0.58), pri, sec, style);
    }
  }

  _drawGlimpse(ctx, g, pri, sec) {
    const t = g.age / g.life;
    const env = t < 0.2 ? (t / 0.2) : (t > 0.72 ? (1 - t) / 0.28 : 1);
    const a = env * (this.tier === "infernal" ? 0.28 : 0.16);
    if (a <= 0.005) return;

    ctx.save();
    ctx.translate(g.x, g.y);

    if (g.kind === "astrolabe-eye" || g.kind === "star-eye") {
      ctx.save();
      ctx.rotate(g.rot);
      ctx.strokeStyle = rgba(pri, a);
      ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.arc(0, 0, g.size, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = rgba(sec, a * 0.8);
      ctx.beginPath(); ctx.arc(0, 0, g.size * 0.72, 0.3, Math.PI * 1.65); ctx.stroke();
      // 8 лучей для Неделимого или геометрические хорды для Тзинча
      const rays = g.kind === "star-eye" ? 8 : 6;
      for (let i = 0; i < rays; i++) {
        const ang = (i / rays) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * g.size * 0.32, Math.sin(ang) * g.size * 0.32);
        ctx.lineTo(Math.cos(ang) * g.size * 1.12, Math.sin(ang) * g.size * 1.12);
        ctx.stroke();
      }
      ctx.restore();

      // Узкий приоткрывающийся глаз в центре дымки
      const blink = Math.max(0.05, Math.sin(Math.min(1, t * 1.15) * Math.PI));
      const ew = g.size * 0.56, eh = g.size * 0.26 * blink;
      ctx.strokeStyle = rgba(pri, a * 1.4);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-ew, 0);
      ctx.quadraticCurveTo(0, -eh * 1.8, ew, 0);
      ctx.quadraticCurveTo(0, eh * 1.8, -ew, 0);
      ctx.stroke();
      // Тёмный вертикальный зрачок-щель в радужке
      ctx.fillStyle = rgba(sec, a * 1.15);
      ctx.beginPath();
      ctx.ellipse(0, 0, ew * 0.16, eh * 0.78, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(6, 2, 12, ${(a * 2.4).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(0, 0, ew * 0.075, eh * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (g.kind === "flies" && g.flies) {
      ctx.fillStyle = `rgba(12,18,6,${(a * 2.4).toFixed(3)})`;
      for (const f of g.flies) {
        const ang = f.ang + g.age * f.spd;
        const fx = Math.cos(ang) * f.rad + Math.sin(g.age * 7 + f.ang) * 4;
        const fy = Math.sin(ang * 1.3) * (f.rad * 0.65);
        ctx.beginPath();
        ctx.ellipse(fx, fy, 2.8, 1.5, ang, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (g.kind === "slash") {
      ctx.rotate(g.rot * 0.3);
      ctx.strokeStyle = rgba(pri, a * 1.4);
      ctx.lineWidth = 1.8;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.arc(0, 0, g.size * (0.6 + i * 0.18), -0.9, 0.9);
        ctx.stroke();
      }
    } else if (g.kind === "mirror") {
      ctx.rotate(g.rot);
      ctx.strokeStyle = rgba(sec, a * 1.2);
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(0, 0, g.size * 0.9, -1.1, 1.1); ctx.stroke();
      ctx.strokeStyle = rgba(pri, a * 1.3);
      ctx.beginPath(); ctx.arc(6, 0, g.size * 0.72, -1.0, 1.0); ctx.stroke();
    }

    ctx.restore();
  }

  _render() {
    const ctx = this.ctx;
    const w = this._w, h = this._h;
    ctx.setTransform(this._dpr, 0, 0, this._dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const prof = this.profile;
    const pri = prof.primary, sec = prof.secondary;
    const cx = w * 0.5, cy = h * 0.5;

    // 1. Частицы (мягко затухают в центре экрана, чтобы поле боя оставалось кристально чистым)
    const kind = prof.particleKind;
    for (const p of this._particles) {
      const lifeEnv = Math.sin(Math.min(1, p.age / p.life) * Math.PI);
      const dx = (p.x - cx) / (w * 0.5);
      const dy = (p.y - cy) / (h * 0.5);
      const edgeMask = Math.min(1, Math.max(0.08, (dx * dx + dy * dy - 0.18) * 1.35));
      const a = p.alpha * lifeEnv * edgeMask;
      if (a <= 0.01) continue;
      const col = p.alt ? sec : pri;

      if (kind === "silk") {
        ctx.strokeStyle = rgba(col, a * 0.55);
        ctx.lineWidth = p.size * 0.55;
        ctx.beginPath();
        ctx.moveTo(p.x - p.vx * 0.35, p.y - p.vy * 0.35);
        ctx.quadraticCurveTo(p.x, p.y + Math.sin(p.phase) * 8, p.x + p.vx * 0.35, p.y + p.vy * 0.35);
        ctx.stroke();
      } else if (kind === "threads") {
        ctx.fillStyle = rgba(col, a * 0.9);
        ctx.fillRect(p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size);
      } else {
        ctx.fillStyle = rgba(col, a);
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Нити судьбы Тзинча между близкими периферийными искрами
    if (kind === "threads" && this._particles.length > 4) {
      ctx.lineWidth = 0.7;
      for (let i = 0; i < this._particles.length; i += 2) {
        const a = this._particles[i];
        const b = this._particles[(i + 1) % this._particles.length];
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        if (dist < 130) {
          ctx.strokeStyle = rgba(pri, (1 - dist / 130) * 0.24);
          ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        }
      }
    }

    // 2. Проблески из-за Завесы
    for (const g of this._glimpses) this._drawGlimpse(ctx, g, pri, sec);

    // 3. Процедурные трещины реальности
    for (const c of this._cracks) {
      const t = c.age / c.life;
      const env = t < 0.14 ? (t / 0.14) : (t > 0.7 ? (1 - t) / 0.3 : 1);
      const pulse = 0.8 + 0.2 * Math.sin(c.age * 4.2 + c.seed);
      const a = env * pulse * (this.tier === "infernal" ? 0.78 : 0.56);
      if (a > 0.01) this._drawCrackNode(ctx, c.root, a, c.width, pri, sec, c.style);
    }

    // 4. Ударные волны прорыва
    for (const b of this._bursts) {
      const t = b.age / b.life;
      const rad = (0.05 + t * 0.95) * Math.max(w, h) * 0.85;
      const a = (1 - t) * (1 - t) * 0.55 * b.intensity;
      ctx.strokeStyle = rgba(b.pri, a);
      ctx.lineWidth = 3 * (1 - t) + 1;
      ctx.beginPath(); ctx.arc(b.x, b.y, rad, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = rgba(b.sec, a * 0.65);
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(b.x, b.y, Math.max(4, rad - 16), 0, Math.PI * 2); ctx.stroke();
    }

    // 5. Пыль от рассыпавшихся шёпотов и вспышек
    for (const d of this._dust) {
      const a = (1 - d.age / d.life) * 0.82;
      ctx.fillStyle = rgba(d.color, a);
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.size * (1 - d.age / d.life * 0.4), 0, Math.PI * 2);
      ctx.fill();
    }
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

    if ((total !== 0 || fireBurst) && getVeilFxMode() !== "off") {
      Promise.resolve(ensureStyles(["veil", "veil-rt"]))
        .then(() => {
          _overlay.set(total, v?.god || "");
          if (fireBurst) {
            _overlay.triggerBurst({
              intensity: Number(burst.intensity) || 1.15,
              god: burst.god || v?.god || "",
              label: burst.label || ""
            });
          }
        })
        .catch(() => {});
    } else {
      _overlay.set(total, v?.god || "");
    }
  } catch (e) {
    if (globalThis.canvas?.ready) console.debug("warhammer-dbc | refreshVeilOverlay:", e);
  }
}
