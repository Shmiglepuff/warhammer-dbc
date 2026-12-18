// module/weather/renderer.mjs
// ════════════════════════════════════════════════════════════════════════════
//  PIXI-рендерер интегрированных погодных эффектов на карте (Warhammer DBC).
//  • Процедурные мягкие спрайты (без сетевых запросов, пул без GC в кадре).
//  • Поддержка всех 3 слоёв PrimaryCanvasGroup: поверх токенов, под токенами,
//    под тайлами/ассетами.
//  • Точное вырезание регионов-укрытий (`weatherShelter` и `suppressWeather`)
//    через BLEND_MODES.ERASE внутри отфильтрованного контейнера.
//  • 60 FPS, уважает clientWeatherFx, prefers-reduced-motion и document.hidden.
// ════════════════════════════════════════════════════════════════════════════

import { readEnvForScene } from "../constants/scene-nexus.mjs";
import {
  resolveEffectiveWeatherFx,
  listSceneShelterRegions
} from "../constants/weather-fx.mjs";

const _TEX_CACHE = new Map();

function _makeCanvas(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

function _getParticleTexture(shape) {
  const PIXI = globalThis.PIXI;
  if (!PIXI) return null;
  if (typeof document === "undefined") return PIXI.Texture?.WHITE || null;
  if (_TEX_CACHE.has(shape)) {
    const cached = _TEX_CACHE.get(shape);
    if (cached && !cached.destroyed && !cached.baseTexture?.destroyed) return cached;
    _TEX_CACHE.delete(shape);
  }

  let c;
  if (shape === "streak") {
    c = _makeCanvas(8, 56);
    const ctx = c.getContext("2d");
    const g = ctx.createLinearGradient(4, 0, 4, 56);
    g.addColorStop(0.0, "rgba(255,255,255,0)");
    g.addColorStop(0.35, "rgba(255,255,255,0.45)");
    g.addColorStop(0.82, "rgba(255,255,255,0.95)");
    g.addColorStop(1.0, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(4, 30, 1.8, 25, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (shape === "gust") {
    c = _makeCanvas(112, 14);
    const ctx = c.getContext("2d");
    const g = ctx.createLinearGradient(0, 7, 112, 7);
    g.addColorStop(0.0, "rgba(255,255,255,0)");
    g.addColorStop(0.28, "rgba(255,255,255,0.55)");
    g.addColorStop(0.65, "rgba(255,255,255,0.85)");
    g.addColorStop(1.0, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(56, 7, 52, 2.6, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (shape === "cloud" || shape === "smoke") {
    const isSmoke = shape === "smoke";
    c = _makeCanvas(180, 140);
    const ctx = c.getContext("2d");
    const puffs = isSmoke
      ? [[62, 74, 52, 0.44], [108, 66, 56, 0.48], [88, 52, 46, 0.42], [126, 82, 44, 0.36], [48, 86, 40, 0.34]]
      : [[58, 74, 56, 0.34], [108, 70, 62, 0.38], [86, 56, 50, 0.32], [132, 82, 44, 0.26], [42, 82, 42, 0.26]];
    for (const [x, y, r, a] of puffs) {
      const g = ctx.createRadialGradient(x, y, r * 0.12, x, y, r);
      g.addColorStop(0.0, `rgba(255,255,255,${a})`);
      g.addColorStop(0.55, `rgba(255,255,255,${(a * 0.48).toFixed(3)})`);
      g.addColorStop(1.0, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (shape === "ember") {
    c = _makeCanvas(24, 24);
    const ctx = c.getContext("2d");
    const g = ctx.createRadialGradient(12, 12, 1, 12, 12, 11);
    g.addColorStop(0.0, "rgba(255,255,255,1)");
    g.addColorStop(0.38, "rgba(255,255,255,0.72)");
    g.addColorStop(1.0, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 24, 24);
  } else if (shape === "spark") {
    c = _makeCanvas(28, 28);
    const ctx = c.getContext("2d");
    const g = ctx.createRadialGradient(14, 14, 1, 14, 14, 13);
    g.addColorStop(0.0, "rgba(255,255,255,1)");
    g.addColorStop(0.32, "rgba(255,255,255,0.65)");
    g.addColorStop(1.0, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 28, 28);
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.fillRect(13, 3, 2, 22);
    ctx.fillRect(3, 13, 22, 2);
  } else {
    // flake (snow) & fallback
    c = _makeCanvas(22, 22);
    const ctx = c.getContext("2d");
    const g = ctx.createRadialGradient(11, 11, 1.5, 11, 11, 10);
    g.addColorStop(0.0, "rgba(255,255,255,0.98)");
    g.addColorStop(0.55, "rgba(255,255,255,0.62)");
    g.addColorStop(1.0, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(11, 11, 10, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = PIXI.Texture.from(c);
  _TEX_CACHE.set(shape, tex);
  return tex;
}

let _reducedMql = null;
let _reducedPref = false;
function _isReducedMotion() {
  try {
    if (document.body?.classList?.contains?.("wh-anim-off")) return true;
    if (!_reducedMql && typeof globalThis.matchMedia === "function") {
      _reducedMql = globalThis.matchMedia("(prefers-reduced-motion: reduce)");
      _reducedPref = Boolean(_reducedMql.matches);
      _reducedMql.addEventListener?.("change", e => { _reducedPref = Boolean(e.matches); });
    }
    return _reducedPref;
  } catch { return false; }
}

function _isClientFxEnabled() {
  try {
    return globalThis.game?.settings?.get?.("warhammer-dbc", "clientWeatherFx") !== false;
  } catch { return true; }
}

function _perfScale() {
  const mode = Number(globalThis.canvas?.performance?.mode);
  if (mode === 0) return 0.45;
  if (mode === 1) return 0.72;
  return 1.0;
}

export class CanvasWeatherRenderer {
  constructor() {
    this.root = null;
    this.particlesLayer = null;
    this.flashGfx = null;
    this.eraseLayer = null;
    try { this.isolateFilter?.destroy?.(); } catch { /* ignore */ }
    this.isolateFilter = null;
    this._flashLayer = undefined;
    this.pool = [];
    this.cfg = null;
    this.layersCfg = [];
    this._layerCounts = [];
    this.bounds = { x: 0, y: 0, width: 1000, height: 1000 };
    this._tickFn = null;
    this._flashTimer = 4.5;
    this._flashAlpha = 0;
    this._poolSig = "";
    this._liveSig = "";
    this._previewEnv = null;
    this._shelterRaf = 0;
  }

  teardown() {
    if (this._shelterRaf && typeof cancelAnimationFrame === "function") {
      try { cancelAnimationFrame(this._shelterRaf); } catch { /* ignore */ }
    }
    this._shelterRaf = 0;
    if (this._tickFn && globalThis.canvas?.app?.ticker) {
      try { globalThis.canvas.app.ticker.remove(this._tickFn); } catch { /* ignore */ }
    }
    this._tickFn = null;
    this.pool = [];
    this.cfg = null;
    this.layersCfg = [];
    this._layerCounts = [];
    this._poolSig = "";
    this._liveSig = "";
    this._previewEnv = null;
    if (this.root) {
      try {
        this.root.mask = null;
        this.root.filters = null;
        this.root.parent?.removeChild?.(this.root);
        this.root.destroy({ children: true, texture: false, baseTexture: false });
      } catch { /* ignore */ }
    }
    this.root = null;
    this.particlesLayer = null;
    this.flashGfx = null;
    this.eraseLayer = null;
    try { this.isolateFilter?.destroy?.(); } catch { /* ignore */ }
    this.isolateFilter = null;
    this._flashLayer = undefined;
  }

  preview(envOverride) {
    this._previewEnv = envOverride || null;
    this.refresh();
  }

  clearPreview() {
    if (this._previewEnv === null) return;
    this._previewEnv = null;
    this.refresh();
  }

  scheduleShelters() {
    if (typeof requestAnimationFrame !== "function") {
      this.refreshShelters();
      return;
    }
    if (this._shelterRaf) return;
    this._shelterRaf = requestAnimationFrame(() => {
      this._shelterRaf = 0;
      this.refreshShelters();
    });
  }

  refresh() {
    const canvas = globalThis.canvas;
    const PIXI = globalThis.PIXI;
    if (!canvas?.ready || !canvas.scene || !canvas.primary || !PIXI) {
      this.teardown();
      return;
    }
    if (!_isClientFxEnabled()) {
      this.teardown();
      return;
    }

    const env = this._previewEnv ?? readEnvForScene(canvas.scene);
    const fx = resolveEffectiveWeatherFx(env);
    const layers = Array.isArray(fx.layers) && fx.layers.length ? fx.layers : (fx.active ? [fx] : []);
    if (!fx.active || !layers.length) {
      const keepPreview = this._previewEnv;
      this.teardown();
      this._previewEnv = keepPreview;
      return;
    }

    const rect = canvas.dimensions?.sceneRect || { x: 0, y: 0, width: canvas.dimensions?.width || 2000, height: canvas.dimensions?.height || 2000 };
    const areaMpx = Math.max(0.55, Math.min(4.0, (rect.width * rect.height) / 1_000_000));
    const perf = _perfScale();
    const multiScale = layers.length > 1 ? (1 / Math.pow(layers.length, 0.38)) : 1;
    const rawCounts = layers.map(l => {
      const isCloud = l.shape === "cloud" || l.shape === "smoke";
      const cap = isCloud ? 92 : 640;
      return Math.max(isCloud ? 6 : 16, Math.min(cap, Math.round(l.densityPerMpx * areaMpx * perf * multiScale)));
    });
    // Общий бюджет ≤ 640 частиц для стабильных 60 FPS при 2–6 одновременных условиях
    const totalRaw = rawCounts.reduce((s, n) => s + n, 0);
    const totalCap = 640;
    const counts = totalRaw > totalCap
      ? rawCounts.map((n, idx) => {
          const isCloud = layers[idx].shape === "cloud" || layers[idx].shape === "smoke";
          return Math.max(isCloud ? 4 : 12, Math.round((n / totalRaw) * totalCap));
        })
      : rawCounts;

    const poolSig = [
      canvas.scene.id,
      layers.map(l => l.shape).join("+"),
      Math.round(rect.x), Math.round(rect.y), Math.round(rect.width), Math.round(rect.height)
    ].join("|");
    const liveSig = layers.map(l => [
      l.type, l.colorHex, l.secondaryColorInt, l.lifetimeSec, l.speedPx, l.sizePx, l.opacity, l.angleDeg, l.flash ? 1 : 0
    ].join(",")).join("|");

    this.bounds = { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
    this.cfg = fx;
    this.layersCfg = layers;
    this._flashLayer = undefined;

    const freshlyMounted = !this.root || this.root.destroyed;
    if (freshlyMounted) {
      this._mountContainer(canvas, PIXI, fx);
    } else {
      this._applyLayerOrder(canvas, fx);
    }

    if (poolSig !== this._poolSig || freshlyMounted) {
      this._poolSig = poolSig;
      this._liveSig = liveSig;
      this._layerCounts = counts;
      this._rebuildMultiPool(PIXI, layers, counts);
    } else {
      const countsChanged = counts.length !== this._layerCounts.length || counts.some((c, i) => c !== this._layerCounts[i]);
      if (countsChanged) {
        this._layerCounts = counts;
        if (layers.length === 1) {
          this._resizePool(PIXI, layers[0], counts[0], 0);
        } else {
          this._resizeMultiPool(PIXI, layers, counts);
        }
      }
      if (liveSig !== this._liveSig) {
        this._liveSig = liveSig;
        this._applyLiveParamsMulti(layers);
      }
    }

    this.refreshShelters();
    this._ensureTicker(canvas);
  }

  _mountContainer(canvas, PIXI, fx) {
    const root = new PIXI.Container();
    root.name = "warhammer-dbc-weather";
    root.eventMode = "none";
    root.interactiveChildren = false;
    root.mask = canvas.masks?.scene || null;

    const particlesLayer = new PIXI.Container();
    particlesLayer.eventMode = "none";
    const flashGfx = new PIXI.Graphics();
    flashGfx.eventMode = "none";
    flashGfx.visible = false;
    const eraseLayer = new PIXI.Container();
    eraseLayer.eventMode = "none";

    root.addChild(particlesLayer);
    root.addChild(flashGfx);
    root.addChild(eraseLayer);

    const VoidFilter = globalThis.foundry?.canvas?.rendering?.filters?.VoidFilter;
    const filter = VoidFilter?.create ? VoidFilter.create() : new PIXI.Filter();
    filter.blendMode = PIXI.BLEND_MODES.NORMAL;
    filter.enabled = false;
    root.filterArea = canvas.app?.renderer?.screen || null;
    root.filters = [filter];

    this.root = root;
    this.particlesLayer = particlesLayer;
    this.flashGfx = flashGfx;
    this.eraseLayer = eraseLayer;
    this.isolateFilter = filter;

    this._applyLayerOrder(canvas, fx);
    canvas.primary.addChild(root);
    canvas.primary.sortDirty = true;
  }

  _applyLayerOrder(canvas, fx) {
    if (!this.root) return;
    const lm = fx.layerMeta || { elevation: Infinity, sortLayer: 1000, sort: 10 };
    const levelElev = Number(canvas?.level?.elevation?.bottom);
    const baseElev = Number.isFinite(levelElev) ? levelElev : 0;
    this.root.elevation = lm.elevation === Infinity ? Infinity : (baseElev + (Number(lm.elevation) || 0));
    this.root.sortLayer = lm.sortLayer;
    this.root.sort = lm.sort;
    this.root.zIndex = lm.sort;
    if (canvas?.primary) canvas.primary.sortDirty = true;
  }

  _createParticle(PIXI, tex, fx, index, layerIdx = 0) {
    const sp = new PIXI.Sprite(tex);
    sp.anchor.set(0.5);
    const isSecondary = fx.secondaryColorInt !== fx.colorInt && (index % 4 === 0);
    sp.tint = isSecondary ? fx.secondaryColorInt : fx.colorInt;
    if (fx.shape === "spark" || fx.shape === "ember") {
      sp.blendMode = PIXI.BLEND_MODES.ADD;
    }

    const p = {
      sprite: sp,
      layerIdx,
      fx,
      x: 0, y: 0, vx: 0, vy: 0,
      age: 0, life: 1,
      baseAlpha: fx.opacity,
      baseScaleX: 1, baseScaleY: 1,
      phase: Math.random() * Math.PI * 2,
      spin: 0,
      texW: Math.max(1, tex.width),
      texH: Math.max(1, tex.height),
      isSecondary,
      angleJitter: (Math.random() - 0.5),
      speedRand: 0.76 + Math.random() * 0.48,
      lifeRand: 0.68 + Math.random() * 0.64,
      scaleRand: 0.72 + Math.random() * 0.58,
      aspectRand: Math.random(),
      alphaRand: 0.68 + Math.random() * 0.45
    };
    this._resetParticle(p, fx, true);
    this.particlesLayer.addChild(sp);
    return p;
  }

  _rebuildMultiPool(PIXI, layers, counts) {
    if (!this.particlesLayer) return;
    const old = this.particlesLayer.removeChildren();
    for (const c of old) {
      try { c.destroy({ children: false, texture: false, baseTexture: false }); } catch { /* ignore */ }
    }
    this.pool = [];

    for (let li = 0; li < layers.length; li++) {
      const lfx = layers[li];
      const tex = _getParticleTexture(lfx.shape);
      if (!tex) continue;
      const cnt = counts[li] || 0;
      for (let i = 0; i < cnt; i++) {
        this.pool.push(this._createParticle(PIXI, tex, lfx, i, li));
      }
    }

    const flashFx = layers.find(l => l.flash) || layers[0];
    this._syncFlashGfx(flashFx);
  }

  _resizeMultiPool(PIXI, layers, counts) {
    if (!this.particlesLayer) return;
    const nextPool = [];
    for (let li = 0; li < layers.length; li++) {
      const lfx = layers[li];
      const target = counts[li] || 0;
      const existing = this.pool.filter(p => (p.layerIdx ?? 0) === li);
      if (existing.length > target) {
        const keep = existing.slice(0, target);
        const drop = existing.slice(target);
        for (const p of drop) {
          try {
            p.sprite.parent?.removeChild?.(p.sprite);
            p.sprite.destroy({ children: false, texture: false, baseTexture: false });
          } catch { /* ignore */ }
        }
        nextPool.push(...keep);
      } else {
        nextPool.push(...existing);
        const tex = _getParticleTexture(lfx.shape);
        if (tex) {
          for (let i = existing.length; i < target; i++) {
            nextPool.push(this._createParticle(PIXI, tex, lfx, i, li));
          }
        }
      }
    }
    this.pool = nextPool;
  }

  _resizePool(PIXI, fx, targetCount, layerIdx = 0) {
    if (!this.particlesLayer) return;
    const cur = this.pool.length;
    if (targetCount < cur) {
      const removed = this.pool.splice(targetCount);
      for (const p of removed) {
        try {
          p.sprite.parent?.removeChild?.(p.sprite);
          p.sprite.destroy({ children: false, texture: false, baseTexture: false });
        } catch { /* ignore */ }
      }
    } else if (targetCount > cur) {
      const tex = _getParticleTexture(fx.shape);
      if (!tex) return;
      for (let i = cur; i < targetCount; i++) {
        this.pool.push(this._createParticle(PIXI, tex, fx, i, layerIdx));
      }
    }
  }

  _applyParticleMotionAndStyle(p, fx) {
    const rad = (fx.angleDeg * Math.PI) / 180;
    const spreadRad = (fx.shape === "streak" || fx.shape === "gust") ? 0.05 : 0.24;
    const a = rad + p.angleJitter * spreadRad;
    const spd = fx.speedPx * p.speedRand;

    p.vx = Math.cos(a) * spd;
    p.vy = Math.sin(a) * spd;
    p.life = Math.max(0.25, fx.lifetimeSec * p.lifeRand);

    if (fx.shape === "streak") {
      const sy = (fx.sizePx / p.texH) * p.scaleRand;
      p.baseScaleX = Math.max(0.4, sy * 0.72);
      p.baseScaleY = sy;
      p.sprite.rotation = a - Math.PI / 2;
      p.spin = 0;
    } else if (fx.shape === "gust") {
      const sx = (fx.sizePx / p.texW) * p.scaleRand;
      p.baseScaleX = sx;
      p.baseScaleY = sx * (0.65 + p.aspectRand * 0.5);
      p.sprite.rotation = a;
      p.spin = 0;
    } else if (fx.shape === "cloud" || fx.shape === "smoke") {
      const sc = (fx.sizePx / p.texW) * p.scaleRand;
      p.baseScaleX = sc;
      p.baseScaleY = sc * (0.78 + p.aspectRand * 0.32);
    } else {
      const sc = (fx.sizePx / p.texW) * p.scaleRand;
      p.baseScaleX = sc;
      p.baseScaleY = sc;
    }

    p.baseAlpha = fx.opacity * p.alphaRand;
    p.sprite.tint = (p.isSecondary && fx.secondaryColorInt !== fx.colorInt) ? fx.secondaryColorInt : fx.colorInt;
    p.sprite.scale.set(p.baseScaleX, p.baseScaleY);
  }

  _applyLiveParamsMulti(layers) {
    for (let i = 0, n = this.pool.length; i < n; i++) {
      const p = this.pool[i];
      const lfx = layers[p.layerIdx ?? 0] || layers[0];
      p.fx = lfx;
      const frac = p.life > 0 ? Math.min(0.99, p.age / p.life) : 0;
      this._applyParticleMotionAndStyle(p, lfx);
      p.age = frac * p.life;
    }
    const flashFx = layers.find(l => l.flash) || layers[0];
    this._syncFlashGfx(flashFx);
  }

  _syncFlashGfx(fx) {
    if (!this.flashGfx) return;
    this.flashGfx.clear();
    this.flashGfx.visible = false;
    this._flashAlpha = 0;
    if (fx.flash) {
      const flashColor = fx.type === "warp" ? 0xd874ff : 0xdceeff;
      this.flashGfx.beginFill(flashColor, 1);
      this.flashGfx.drawRect(this.bounds.x - 200, this.bounds.y - 200, this.bounds.width + 400, this.bounds.height + 400);
      this.flashGfx.endFill();
    }
  }

  _resetParticle(p, fx, initial = false) {
    const b = this.bounds;
    const pad = Math.min(260, Math.max(40, fx.sizePx * 0.7));
    p.angleJitter = Math.random() - 0.5;
    p.speedRand = 0.76 + Math.random() * 0.48;
    p.lifeRand = 0.68 + Math.random() * 0.64;
    p.scaleRand = 0.72 + Math.random() * 0.58;
    p.aspectRand = Math.random();
    p.alphaRand = 0.68 + Math.random() * 0.45;

    this._applyParticleMotionAndStyle(p, fx);
    p.age = initial ? Math.random() * p.life : 0;

    p.x = (b.x - pad) + Math.random() * (b.width + pad * 2);
    p.y = (b.y - pad) + Math.random() * (b.height + pad * 2);

    if (fx.shape === "cloud" || fx.shape === "smoke") {
      p.sprite.rotation = Math.random() * Math.PI * 2;
      p.spin = (Math.random() - 0.5) * 0.08;
    } else if (fx.shape !== "streak" && fx.shape !== "gust") {
      p.sprite.rotation = Math.random() * Math.PI * 2;
      p.spin = (Math.random() - 0.5) * 1.4;
    }

    p.sprite.position.set(p.x, p.y);
    p.sprite.alpha = 0;
  }

  /** Перестраивает вырезы регионов-укрытий (`weatherShelter` и `suppressWeather`). */
  refreshShelters() {
    const canvas = globalThis.canvas;
    const PIXI = globalThis.PIXI;
    if (!this.root || !this.eraseLayer || !canvas?.scene || !PIXI) return;

    const old = this.eraseLayer.removeChildren();
    for (const c of old) {
      try { c.destroy({ children: true }); } catch { /* ignore */ }
    }

    const shelters = listSceneShelterRegions(canvas.scene)
      .filter(s => s.suppressVisual && s.viewed !== false && s.region?.viewed !== false);
    const RegionMesh = globalThis.foundry?.canvas?.placeables?.regions?.RegionMesh;
    let added = 0;

    for (const s of shelters) {
      const regionDoc = s.region;
      if (RegionMesh && regionDoc?.object) {
        try {
          const mesh = new RegionMesh(regionDoc.object);
          mesh.blendMode = PIXI.BLEND_MODES.ERASE;
          this.eraseLayer.addChild(mesh);
          added++;
          continue;
        } catch { /* fallback к полигонам ниже */ }
      }
      // Фолбэк через polygonTree / polygons (работает даже до отрисовки RegionMesh)
      const tree = regionDoc?.polygonTree;
      const g = new PIXI.Graphics();
      g.blendMode = PIXI.BLEND_MODES.ERASE;
      let drew = false;
      if (tree && Array.isArray(tree.children)) {
        const drawNode = (node) => {
          if (!node) return;
          const poly = node.polygon;
          if (poly?.points?.length >= 6) {
            g.beginFill(0xffffff, 1);
            g.drawPolygon(poly.points);
            for (const hole of (node.children || [])) {
              if (hole?.polygon?.points?.length >= 6) {
                g.beginHole();
                g.drawPolygon(hole.polygon.points);
                g.endHole();
              }
            }
            g.endFill();
            drew = true;
            // Острова внутри дыр
            for (const hole of (node.children || [])) {
              for (const island of (hole?.children || [])) drawNode(island);
            }
          }
        };
        for (const ch of tree.children) drawNode(ch);
      } else if (Array.isArray(regionDoc?.polygons)) {
        for (const poly of regionDoc.polygons) {
          if (poly?.points?.length >= 6) {
            g.beginFill(0xffffff, 1).drawPolygon(poly.points).endFill();
            drew = true;
          }
        }
      }
      if (drew) {
        this.eraseLayer.addChild(g);
        added++;
      } else {
        g.destroy();
      }
    }

    if (this.isolateFilter) {
      this.root.filterArea = canvas.app?.renderer?.screen || null;
      this.isolateFilter.enabled = added > 0;
    }
  }

  _ensureTicker(canvas) {
    if (this._tickFn || !canvas?.app?.ticker) return;
    this._tickFn = () => this._tick(canvas.app.ticker.deltaMS);
    canvas.app.ticker.add(this._tickFn);
  }

  _tick(deltaMS) {
    if (!this.root || this.root.destroyed || !this.cfg) return;
    if (this.root.visible === false || this.root.renderable === false) return;
    if (typeof document !== "undefined" && document.hidden) return;
    if (_isReducedMotion()) return;
    if (typeof document !== "undefined" && document.body?.classList?.contains?.("wh-sector-open")) return;
    if (this.isolateFilter?.enabled && globalThis.canvas?.app?.renderer?.screen) {
      this.root.filterArea = globalThis.canvas.app.renderer.screen;
    }
    const dt = Math.min(0.08, Math.max(0.001, (Number(deltaMS) || 16.6) / 1000));
    const fx = this.cfg;
    const b = this.bounds;
    // Вычисляем видимый прямоугольник камеры в мировых координатах для отсечения (culling) спрайтов за экраном.
    let vMinX = -Infinity, vMaxX = Infinity, vMinY = -Infinity, vMaxY = Infinity;
    const scr = globalThis.canvas?.app?.renderer?.screen;
    const wt = globalThis.canvas?.stage?.worldTransform;
    if (scr && wt && Math.abs(wt.a) > 1e-4 && Math.abs(wt.d) > 1e-4) {
      const x0 = (-wt.tx) / wt.a;
      const x1 = (scr.width - wt.tx) / wt.a;
      const y0 = (-wt.ty) / wt.d;
      const y1 = (scr.height - wt.ty) / wt.d;
      vMinX = Math.min(x0, x1) - 180;
      vMaxX = Math.max(x0, x1) + 180;
      vMinY = Math.min(y0, y1) - 180;
      vMaxY = Math.max(y0, y1) + 180;
    }

    for (let i = 0, n = this.pool.length; i < n; i++) {
      const p = this.pool[i];
      const pfx = p.fx || fx;
      p.age += dt;
      if (p.age >= p.life) {
        this._resetParticle(p, pfx, false);
        continue;
      }

      const pad = Math.min(280, Math.max(48, pfx.sizePx * 0.8));
      const minX = b.x - pad, maxX = b.x + b.width + pad;
      const minY = b.y - pad, maxY = b.y + b.height + pad;
      const spanX = maxX - minX, spanY = maxY - minY;
      const wobble = pfx.wobble || 0;
      const isCloud = pfx.shape === "cloud" || pfx.shape === "smoke";

      const sway = wobble ? Math.sin(p.age * (isCloud ? 0.55 : 2.2) + p.phase) * wobble : 0;
      p.x += (p.vx + sway) * dt;
      p.y += (p.vy + (isCloud ? Math.cos(p.age * 0.45 + p.phase) * wobble * 0.35 : 0)) * dt;

      if (p.x < minX) p.x += spanX;
      else if (p.x > maxX) p.x -= spanX;
      if (p.y < minY) p.y += spanY;
      else if (p.y > maxY) p.y -= spanY;

      const sp = p.sprite;
      const inView = p.x >= vMinX && p.x <= vMaxX && p.y >= vMinY && p.y <= vMaxY;
      sp.renderable = inView;
      if (!inView) continue;

      const t = p.age / p.life;
      let envAlpha = 1;
      if (t < 0.18) envAlpha = t / 0.18;
      else if (t > 0.78) envAlpha = (1 - t) / 0.22;

      sp.x = p.x;
      sp.y = p.y;
      sp.alpha = Math.max(0, Math.min(1, p.baseAlpha * envAlpha));
      if (p.spin) sp.rotation += p.spin * dt;
      if (isCloud) {
        const breathe = 1 + Math.sin(p.age * 0.6 + p.phase) * 0.07;
        sp.scale.set(p.baseScaleX * breathe, p.baseScaleY * breathe);
      }
    }

    // Лёгкие вспышки молнии (гроза) или варп-разрядов (кэшируем слой без .find() на 60 FPS)
    const flashLayer = this._flashLayer !== undefined
      ? this._flashLayer
      : (this._flashLayer = this.layersCfg?.find?.(l => l.flash) || (fx.flash ? fx : null));
    if (flashLayer && this.flashGfx) {
      if (this._flashAlpha > 0) {
        this._flashAlpha = Math.max(0, this._flashAlpha - dt * 1.45);
        this.flashGfx.alpha = this._flashAlpha;
        this.flashGfx.visible = this._flashAlpha > 0.005;
      } else {
        this._flashTimer -= dt;
        if (this._flashTimer <= 0) {
          this._flashAlpha = flashLayer.type === "warp" ? 0.15 : 0.2;
          this.flashGfx.alpha = this._flashAlpha;
          this.flashGfx.visible = true;
          this._flashTimer = 5.5 + Math.random() * 8.5;
        }
      }
    }
  }
}

export const weatherRenderer = new CanvasWeatherRenderer();
export function refreshCanvasWeather() {
  try { weatherRenderer.refresh(); } catch (err) { console.warn("warhammer-dbc | refreshCanvasWeather:", err); }
}
export function previewCanvasWeather(envOverride) {
  try { weatherRenderer.preview(envOverride); } catch (err) { console.warn("warhammer-dbc | previewCanvasWeather:", err); }
}
export function clearCanvasWeatherPreview() {
  try { weatherRenderer.clearPreview(); } catch (err) { console.warn("warhammer-dbc | clearCanvasWeatherPreview:", err); }
}
export function refreshCanvasWeatherShelters() {
  try { weatherRenderer.refreshShelters(); } catch (err) { console.warn("warhammer-dbc | refreshCanvasWeatherShelters:", err); }
}
export function scheduleCanvasWeatherShelters() {
  try { weatherRenderer.scheduleShelters(); } catch (err) { console.warn("warhammer-dbc | scheduleCanvasWeatherShelters:", err); }
}
export function teardownCanvasWeather() {
  try { weatherRenderer.teardown(); } catch (err) { console.warn("warhammer-dbc | teardownCanvasWeather:", err); }
}
