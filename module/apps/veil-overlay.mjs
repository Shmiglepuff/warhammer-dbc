// module/apps/veil-overlay.mjs
// ════════════════════════════════════════════════════════════════════════
//  Атмосферный движок Завесы (Warhammer 40,000):
//   • Живописные 2K-полотна краевых варп-разломов и дымки под каждого Бога
//     (assets/veil/rift-*.webp, наложение screen, двойной параллакс-дрейф —
//     ни одного грубого вектора, центр поля боя всегда идеально чист).
//   • Призрачные живописные проблески (+4/+5+ и при прорывах): фантомный
//     череп в дыму и око из тумана (assets/veil/apparition-*.webp),
//     рассыпающиеся в тлеющий пепел при приближении курсора.
//   • Мягкие боке-частицы на <canvas> (угли, споры, искры, пепел, ладан).
//   • Редкие периферийные шёпоты-паранойя, убегающие от курсора.
//   • Короткие сбои телеметрии Когитатора / Ауспекса по центру под компасом.
//   • Настройка клиента: «full» / «atmosphere» / «off» + учёт wh-anim-off.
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

/** Создаёт предрендеренный 32×32 боке-спрайт с мягким свечением для частиц (вместо плоских кружков). */
function makeGlowSprite(rgb) {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 32;
  c.height = 32;
  const ctx = c.getContext?.("2d");
  if (!ctx) return null;
  const g = ctx.createRadialGradient(16, 16, 0.5, 16, 16, 16);
  g.addColorStop(0, `rgba(255,250,245,0.95)`);
  g.addColorStop(0.24, rgba(rgb, 0.85));
  g.addColorStop(0.58, rgba(rgb, 0.28));
  g.addColorStop(1, rgba(rgb, 0));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 32, 32);
  return c;
}

class VeilOverlay {
  constructor() {
    this.el = null;
    this.canvas = null;
    this.ctx = null;
    this.riftA = null;
    this.riftB = null;
    this.shockEl = null;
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
    this._whisperCooldown = 4;
    this._cogCooldown = 14;
    this._apparitionCooldown = 9;
    this._glitchCooldown = 14;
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
    el.innerHTML = [
      `<div class="wh-veil-vignette"></div>`,
      `<div class="wh-veil-rift wh-veil-rift-a"></div>`,
      `<div class="wh-veil-rift wh-veil-rift-b"></div>`,
      `<div class="wh-veil-shockwave"></div>`,
      `<canvas class="wh-veil-canvas"></canvas>`,
      `<div class="wh-veil-layer"></div>`
    ].join("");
    document.body.appendChild(el);
    this.el = el;
    this.riftA = el.querySelector(".wh-veil-rift-a");
    this.riftB = el.querySelector(".wh-veil-rift-b");
    this.shockEl = el.querySelector(".wh-veil-shockwave");
    this.canvas = el.querySelector(".wh-veil-canvas");
    this.layer = el.querySelector(".wh-veil-layer");
    this.ctx = this.canvas?.getContext?.("2d") || null;
    this._resize();
    globalThis.addEventListener?.("resize", this._onResize, { passive: true });
    globalThis.addEventListener?.("pointermove", this._onPointerMove, { passive: true });
    document.addEventListener("visibilitychange", this._onVisibility);
  }

  _syncSprites(prof) {
    if (this._spriteKey === prof.key && this._spritePri) return;
    this._spriteKey = prof.key;
    this._spritePri = makeGlowSprite(prof.primary);
    this._spriteSec = makeGlowSprite(prof.secondary);
  }

  _applyProfileArt(prof) {
    if (!this.el) return;
    this.el.style.setProperty("--vf-vig", prof.vignette);
    this.el.style.setProperty("--vf-pri", rgba(prof.primary, 0.85));
    this.el.style.setProperty("--vf-sec", rgba(prof.secondary, 0.85));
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

  _teardown() {
    if (this._raf) { cancelAnimationFrame(this._raf); this._raf = 0; }
    for (const id of this._timers) clearTimeout(id);
    this._timers.clear();
    globalThis.removeEventListener?.("resize", this._onResize);
    globalThis.removeEventListener?.("pointermove", this._onPointerMove);
    document.removeEventListener("visibilitychange", this._onVisibility);
    if (this.el) { this.el.remove(); this.el = null; }
    this.canvas = null; this.layer = null; this.ctx = null;
    this.riftA = null; this.riftB = null; this.shockEl = null;
    this._particles = []; this._dust = [];
    this._activeWhispers.clear();
    this._activeApparitions.clear();
    this._cogActive = false;
    this.level = 0; this.tier = "stable";
  }

  stop() { this._teardown(); }

  _syncParticleBudget() {
    const target = this.tier === "infernal" ? 48
      : this.tier === "torn" ? (this.level >= 4 ? 34 : 24)
      : this.tier === "thin" ? 16
      : (this.tier === "sacred" ? 22 : (this.tier === "dense" ? 12 : 0));
    while (this._particles.length < target) this._particles.push(this._makeParticle(true));
    if (this._particles.length > target) this._particles.length = target;
  }

  _makeParticle(randomPos = false) {
    const w = this._w || 1280, h = this._h || 720;
    const kind = this.profile.particleKind;
    let x, y;
    const edgeBand = Math.random();
    if (randomPos) {
      if (edgeBand < 0.36) { x = Math.random() * w * 0.24; y = Math.random() * h; }
      else if (edgeBand < 0.72) { x = w * (0.76 + Math.random() * 0.24); y = Math.random() * h; }
      else if (edgeBand < 0.86) { x = Math.random() * w; y = Math.random() * h * 0.20; }
      else { x = Math.random() * w; y = h * (0.78 + Math.random() * 0.22); }
    } else if (kind === "embers" || kind === "incense") {
      x = Math.random() < 0.5 ? Math.random() * w * 0.30 : w * (0.70 + Math.random() * 0.30);
      y = h + 14;
    } else if (kind === "spores") {
      x = Math.random() * w;
      y = h * (0.74 + Math.random() * 0.28);
    } else {
      x = Math.random() < 0.5 ? -10 : w + 10;
      y = Math.random() * h;
    }
    const vx = kind === "embers" ? (Math.random() - 0.5) * 20
      : kind === "spores" ? (Math.random() - 0.5) * 10
      : kind === "incense" ? (Math.random() - 0.5) * 7
      : (x < w * 0.5 ? 1 : -1) * (5 + Math.random() * 14);
    const vy = kind === "embers" ? -(24 + Math.random() * 40)
      : kind === "incense" ? -(9 + Math.random() * 16)
      : kind === "spores" ? -(4 + Math.random() * 9)
      : (Math.random() - 0.5) * 14;
    return {
      x, y, vx, vy,
      size: kind === "spores" ? (5 + Math.random() * 7)
        : kind === "silk" ? (5.5 + Math.random() * 7)
        : (3.2 + Math.random() * 5.2),
      alpha: 0.25 + Math.random() * 0.55,
      phase: Math.random() * Math.PI * 2,
      life: 4.5 + Math.random() * 7.5,
      age: randomPos ? Math.random() * 6 : 0,
      alt: Math.random() < 0.36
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
      this._applyProfileArt(prof);
    }

    const w = this._w || 1280, h = this._h || 720;
    const cx = Math.random() < 0.5 ? w * 0.16 : w * 0.84;
    const cy = Math.random() < 0.5 ? h * 0.22 : h * 0.72;
    if (this.shockEl) {
      this.shockEl.style.setProperty("--sx", `${((cx / w) * 100).toFixed(1)}%`);
      this.shockEl.style.setProperty("--sy", `${((cy / h) * 100).toFixed(1)}%`);
    }

    // Вспышка краевых разломов + мягкая ударная волна-ореол
    this.el.classList.remove("is-burst");
    void this.el.offsetWidth;
    this.el.classList.add("is-burst");
    this._timeout(() => this.el?.classList.remove("is-burst"), 1450);

    // Выброс мягких тлеющих искр из разлома
    const count = Math.round(24 * Math.max(0.7, Math.min(1.4, Number(intensity) || 1)));
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 40 + Math.random() * 145;
      this._dust.push({
        x: cx, y: cy,
        vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd,
        size: 4 + Math.random() * 6.5,
        age: 0, life: 0.95 + Math.random() * 0.95,
        alt: i % 3 === 0
      });
    }

    this._flashGlitch();
    if (prof.apparitions?.length) this._spawnApparition(effGod, true);
    if (label && mode === "full") this._spawnCogitatorGlitch(label, effGod);

    if (!this._raf) {
      this._lastTs = 0;
      this._raf = requestAnimationFrame((ts) => this._tick(ts));
    }
    if (ephemeral) {
      this._timeout(() => {
        if (this.tier === "stable" && !this._dust.length && !this._activeApparitions.size) this._teardown();
      }, 4200);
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
    if (now - this._lastMouseCheck < 65) return;
    this._lastMouseCheck = now;

    for (const item of [...this._activeWhispers]) {
      if (item.shattered) continue;
      const dx = this._mouseX - item.px;
      const dy = this._mouseY - item.py;
      if (dx * dx + dy * dy < 145 * 145) this._shatterElement(item, this._activeWhispers, 16);
    }
    for (const app of [...this._activeApparitions]) {
      if (app.shattered) continue;
      const dx = this._mouseX - app.px;
      const dy = this._mouseY - app.py;
      if (dx * dx + dy * dy < 155 * 155) this._shatterElement(app, this._activeApparitions, 22);
    }
  }

  _shatterElement(item, poolSet, sparkCount) {
    if (item.shattered) return;
    item.shattered = true;
    item.el.classList.add("is-shatter");
    const rect = item.el.getBoundingClientRect?.();
    const cx = rect ? rect.left + rect.width * 0.5 : item.px;
    const cy = rect ? rect.top + rect.height * 0.5 : item.py;
    const spread = rect ? Math.max(40, rect.width * 0.38) : 70;
    for (let i = 0; i < sparkCount; i++) {
      this._dust.push({
        x: cx + (Math.random() - 0.5) * spread * 1.4,
        y: cy + (Math.random() - 0.5) * Math.min(80, spread),
        vx: (Math.random() - 0.5) * 68,
        vy: -(12 + Math.random() * 48),
        size: 3.5 + Math.random() * 5.2,
        age: 0,
        life: 0.7 + Math.random() * 0.6,
        alt: i % 3 === 0
      });
    }
    this._timeout(() => {
      item.el.remove();
      poolSet.delete(item);
    }, 420);
  }

  /** Проявляет живописный призрачный образ из дымки (череп-фантом или варп-око, только WebP-арт). */
  _spawnApparition(godOverride = "", fromBurst = false) {
    if (!this.layer) return;
    if (!fromBurst && this._activeApparitions.size >= 1) return;
    if (this._activeApparitions.size >= 2) return;

    const godKey = godOverride || this.god || "undivided";
    const prof = VEIL_PROFILES[godKey] || this.profile;
    if (!prof.apparitions?.length) return;

    const artPath = rand(prof.apparitions);
    const zone = pickApparitionZone();
    const size = Math.round(168 + Math.random() * 72);
    const dur = fromBurst ? 3.8 : (6.4 + Math.random() * 2.6);

    const wrap = document.createElement("div");
    wrap.className = `wh-veil-apparition${fromBurst ? " is-burst-app" : ""}`;
    wrap.style.left = `${zone.x}vw`;
    wrap.style.top = `${zone.y}vh`;
    wrap.style.width = `${size}px`;
    wrap.style.height = `${size}px`;
    wrap.style.animationDuration = `${dur.toFixed(2)}s`;
    if (prof.apparitionFilter) wrap.style.setProperty("--va-filter", prof.apparitionFilter);

    const img = document.createElement("img");
    img.src = `${VEIL_ASSET_BASE}${artPath}`;
    img.alt = "";
    img.decoding = "async";
    wrap.appendChild(img);
    this.layer.appendChild(wrap);

    const rec = {
      el: wrap,
      px: (zone.x / 100) * (this._w || 1280),
      py: (zone.y / 100) * (this._h || 720),
      shattered: false
    };
    this._activeApparitions.add(rec);
    this._timeout(() => {
      if (!rec.shattered) {
        wrap.remove();
        this._activeApparitions.delete(rec);
      }
    }, dur * 1000 + 120);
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
    el.style.setProperty("--vw-col", rgba(prof.primary, 0.84));
    el.style.setProperty("--vw-glow", rgba(prof.primary, 0.48));
    const dur = 5.6 + Math.random() * 2.6;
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

    if (this.tier !== "stable" || this._dust.length || this._activeApparitions.size) {
      this._raf = requestAnimationFrame((t) => this._tick(t));
    }
  }

  _update(dt) {
    const w = this._w || 1280, h = this._h || 720;
    const prof = this.profile;

    // 1. Периферийные частицы (мягкие боке-угли, споры, пепел, ладан)
    for (let i = 0; i < this._particles.length; i++) {
      const p = this._particles[i];
      p.age += dt;
      p.phase += dt * (prof.particleKind === "silk" ? 1.8 : 1.05);
      const sway = prof.particleKind === "spores" ? Math.sin(p.phase) * 14
        : prof.particleKind === "silk" ? Math.sin(p.phase) * 24
        : Math.sin(p.phase) * 8;
      p.x += (p.vx + sway * 0.45) * dt;
      p.y += p.vy * dt;
      if (p.age >= p.life || p.x < -30 || p.x > w + 30 || p.y < -30 || p.y > h + 30) {
        this._particles[i] = this._makeParticle(false);
      }
    }

    // 2. Пыль от рассыпавшихся шёпотов, проблесков и всплесков
    for (let i = this._dust.length - 1; i >= 0; i--) {
      const d = this._dust[i];
      d.age += dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.vx *= 0.96;
      d.vy *= 0.96;
      if (d.age >= d.life) this._dust.splice(i, 1);
    }

    // 3. Живописные призрачные проблески из дымки (+4 редко, +5+ активнее)
    if ((this.tier === "infernal" || this.level >= 4) && prof.apparitions?.length) {
      this._apparitionCooldown -= dt;
      if (this._apparitionCooldown <= 0) {
        this._spawnApparition("", false);
        this._apparitionCooldown = this.tier === "infernal" ? (13 + Math.random() * 10) : (24 + Math.random() * 16);
      }
    }

    // 4. Редкий микро-глитч краёв (+3..+5)
    if (this.tier === "torn" || this.tier === "infernal") {
      this._glitchCooldown -= dt;
      if (this._glitchCooldown <= 0) {
        this._flashGlitch();
        this._glitchCooldown = this.tier === "infernal" ? (11 + Math.random() * 10) : (20 + Math.random() * 15);
      }
    }

    // 5. Убегающие шёпоты (+3..+5, только в режиме «full»)
    if (this.mode === "full" && (this.tier === "torn" || this.tier === "infernal")) {
      this._whisperCooldown -= dt;
      if (this._whisperCooldown <= 0) {
        this._spawnWhisper();
        this._whisperCooldown = this.tier === "infernal" ? (11 + Math.random() * 7) : (this.level >= 4 ? (15 + Math.random() * 9) : (20 + Math.random() * 12));
      }
    }

    // 6. Сбой телеметрии Когитатора (+4..+5, только в режиме «full»)
    if (this.mode === "full" && this.level >= 4) {
      this._cogCooldown -= dt;
      if (this._cogCooldown <= 0) {
        this._spawnCogitatorGlitch();
        this._cogCooldown = this.tier === "infernal" ? (24 + Math.random() * 16) : (34 + Math.random() * 20);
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

    // 1. Периферийные боке-частицы (центр экрана мягко маскируется)
    for (const p of this._particles) {
      const lifeEnv = Math.sin(Math.min(1, p.age / p.life) * Math.PI);
      const dx = (p.x - cx) / (w * 0.5);
      const dy = (p.y - cy) / (h * 0.5);
      const edgeMask = Math.min(1, Math.max(0.02, (dx * dx + dy * dy - 0.24) * 1.45));
      const a = p.alpha * lifeEnv * edgeMask;
      if (a <= 0.015) continue;
      const r = p.size;
      ctx.globalAlpha = a;
      ctx.drawImage(p.alt ? spSec : spPri, p.x - r, p.y - r, r * 2, r * 2);
    }

    // 2. Тлеющая пыль от рассыпавшихся шёпотов, фантомов и всплесков
    for (const d of this._dust) {
      const t = d.age / d.life;
      const a = (1 - t) * 0.85;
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
