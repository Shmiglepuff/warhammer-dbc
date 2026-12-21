// module/apps/sector/map-overlay2d.mjs
// Чёткий 2D-векторный оверлей поверх WebGL2 в нативном DPR (фасад модулей ./overlay2d/*):
// LRU-кэши спрайтов/текста, делегирование мировых/сущностных/редакторских слоёв, хит-тест и dispose().

import { fleetList } from "../sector-fleet.mjs";
import { D, editing, atlasSize, isGmView } from "./state-storage.mjs";
import { hexToRgba, resolveActiveEra } from "./holo-visual.mjs";
import { TERRITORY_VARIANTS } from "./map-backdrop.mjs";
import { getProtEng } from "./protectorate-tab.mjs";
import {
  computeZoomLod, resolveShipFactionKind, drawShipGlyph, clearArcLabelCache
} from "./overlay2d/primitives.mjs";
import { renderWorldLayers } from "./overlay2d/layers-world.mjs";
import { renderEntityLayers } from "./overlay2d/layers-entities.mjs";
import { drawEditorLayer } from "./overlay2d/editor-layer.mjs";
import { hitTestOverlay } from "./overlay2d/hit-test.mjs";

export { computeZoomLod, resolveShipFactionKind, drawShipGlyph };

const MAX_IMG_CACHE = 64;
const MAX_GLOW_CACHE = 48;
const MAX_TW_CACHE = 800;

function lruTouch(map, key, val) {
  map.delete(key);
  map.set(key, val);
}

function lruEvict(map, limit, onEvict = null) {
  while (map.size > limit) {
    const firstKey = map.keys().next().value;
    const evicted = map.get(firstKey);
    map.delete(firstKey);
    if (onEvict) onEvict(evicted);
  }
}

export class HololithOverlay2D {
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.onImageReady = typeof opts?.onImageReady === "function" ? opts.onImageReady : null;
    this.width = 0;
    this.height = 0;
    this.dpr = 1;
    this._imgCache = new Map();
    this._glowCache = new Map();
    this._twCache = new Map();
    this._routeGeoCache = { A: null, nodes: null, map: new Map() };
    this._keySysIds = new Set();
    this._connectedSys = new Set();
    this._crisisSys = new Set();
    this._projectedSys = new Map();
    this._bodyRadiusById = new Map();
    this._hitById = new Map();
    this._labelOrder = [];
    this._dimById = {};
    this._sysLabelState = new Map();
    this._areaLabelState = new Map();
    this._camTrack = null;
    this._labelAtlasRef = null;
    this._labelAnimating = false;
    this._visSectors = [];
    this._visSubs = [];
    this._visZones = [];
    this._visRoutes = [];
    this._visLabels = [];
    this._allPos = [];
    this.hits = {
      vtx: [],
      mids: [],
      moveGrip: null,
      labelCurveGrip: null,
      labelRotGrip: null,
      labelMoveGrip: null,
      activeLabelMeta: null,
      ships: [],
      systems: [],
      labels: [],
      routes: [],
      zoneLabels: [],
      subLabels: []
    };
  }

  _getImage(src) {
    if (!src) return null;
    let entry = this._imgCache.get(src);
    if (entry) {
      lruTouch(this._imgCache, src, entry);
      return entry.ok ? entry.img : null;
    }
    const img = new Image();
    entry = { img, ok: false };
    img.onload = () => {
      entry.ok = true;
      if (this.ctx) this.onImageReady?.();
    };
    img.src = src;
    this._imgCache.set(src, entry);
    lruEvict(this._imgCache, MAX_IMG_CACHE, ev => {
      if (ev?.img) { ev.img.onload = null; ev.img.src = ""; }
    });
    return entry.ok ? entry.img : null;
  }

  _getStarGlowSprite(hex) {
    let spr = this._glowCache.get(hex);
    if (spr) {
      lruTouch(this._glowCache, hex, spr);
      return spr;
    }
    const c = document.createElement("canvas");
    c.width = 64;
    c.height = 64;
    const gctx = c.getContext("2d");
    const g = gctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "rgba(255,255,255,0.95)");
    g.addColorStop(0.16, hexToRgba(hex, 0.82));
    g.addColorStop(0.45, hexToRgba(hex, 0.24));
    g.addColorStop(1, "rgba(0,0,0,0)");
    gctx.fillStyle = g;
    gctx.fillRect(0, 0, 64, 64);
    this._glowCache.set(hex, c);
    lruEvict(this._glowCache, MAX_GLOW_CACHE, old => {
      if (old) { old.width = 0; old.height = 0; }
    });
    return c;
  }

  _measureText(ctx, text, font) {
    if (font && ctx.font !== font) ctx.font = font;
    const key = `${ctx.font}\0${text}`;
    let w = this._twCache.get(key);
    if (w !== undefined) {
      lruTouch(this._twCache, key, w);
      return w;
    }
    w = ctx.measureText(text).width;
    this._twCache.set(key, w);
    lruEvict(this._twCache, MAX_TW_CACHE);
    return w;
  }

  resize(cssW, cssH, dpr = 1) {
    const effDpr = Math.min(Math.max(1, dpr), 2.0);
    const pw = Math.max(64, Math.round(cssW * effDpr));
    const ph = Math.max(64, Math.round(cssH * effDpr));
    if (pw !== this.width || ph !== this.height || effDpr !== this.dpr) {
      this.width = pw;
      this.height = ph;
      this.dpr = effDpr;
      this.canvas.width = pw;
      this.canvas.height = ph;
    }
  }

  /** Главный рендер 2D-оверлея за кадр. */
  render(cam, mapCtx, vis, timeSec, dpr = 1, state = {}) {
    if (!this.ctx || !mapCtx?.A) return;
    this.resize(cam.vw, cam.vh, dpr);
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, cam.vw, cam.vh);

    const { A, systems = [], nodes = {} } = mapCtx;
    const isGM = isGmView();
    const ed = editing();
    const sel = D.sel || {};
    const hover = state.hover || null;
    const dragPrev = state.drag || null;
    const coursePreview = state.coursePreview || null;
    const layers = state.layers || D.layers || { routes: true, labels: true, subsectors: true, zones: true, ships: true };
    const safe = state.safeInsets || { left: 0, right: 0, top: 84, bottom: 64 };
    const activeEra = state.activeEra !== undefined ? state.activeEra : resolveActiveEra(A, D.eraId);
    const gpuRoutes = !!state.gpuRoutes;
    const gpuBodies = !!state.gpuBodies;
    const isSel = (k, id) => sel.kind === k && sel.id === id;
    const isHov = (k, id) => hover?.k === k && hover?.id === id;
    const isVis = obj => isGM || !obj?.gmOnly;

    const hits = this.hits;
    hits.vtx.length = 0;
    hits.mids.length = 0;
    hits.moveGrip = null;
    hits.labelCurveGrip = null;
    hits.labelRotGrip = null;
    hits.labelMoveGrip = null;
    hits.activeLabelMeta = null;
    hits.ships.length = 0;
    hits.systems.length = 0;
    hits.labels.length = 0;
    hits.routes.length = 0;
    hits.zoneLabels.length = 0;
    hits.subLabels.length = 0;

    const { w: cw, h: ch } = atlasSize(A);
    const viewRatio = (typeof cam.visibleAtlasWidth === "function" ? cam.visibleAtlasWidth() : cam.dist * 1.25) / Math.max(200, cw);
    const lod = computeZoomLod(viewRatio, { editing: ed });
    const isCoolTheme = ["nightlords", "tzeentch", "coldVoid"].includes(vis?.resolvedPreset);

    const placed = Array.isArray(state.placed) ? state.placed : [
      ...systems.filter(s => s.pos).map(s => ({ ...s, nodeKind: "system" })),
      ...(A.worlds || [])
        .filter(w => isVis(w) && Number.isFinite(w.x) && Number.isFinite(w.y))
        .map(w => ({
          id: w.id, nodeKind: "world", name: w.name || "Мир", pos: [w.x, w.y],
          starClass: w.starClass || "yellowDwarf", starClasses: [w.starClass || "yellowDwarf"],
          nStars: 1, role: w.role || (w.capital ? "capital" : ""), key: !!w.key, capital: !!w.capital,
          lost: !!w.lost, discovered: !w.gmOnly, prot: false,
          habitable: Number(w.habitable) || 1, total: Number(w.total) || 1,
          features: Array.isArray(w.features) ? w.features : [],
          inhabitants: Array.isArray(w.inhabitants) ? w.inhabitants : [],
          chaos: !!w.chaos, res: {}, region: w.sub || "",
          eraStates: w.eraStates || null, eraStatus: w.eraStatus || null
        }))
    ];
    const keySysIds = this._keySysIds;
    keySysIds.clear();
    const allPos = this._allPos;
    allPos.length = 0;
    for (let i = 0; i < placed.length; i++) {
      const p = placed[i];
      if (p.key || p.capital) keySysIds.add(p.id);
      allPos.push(p.pos);
    }
    const visSectors = this._visSectors; visSectors.length = 0;
    for (const sc of (A.sectors || [])) if (isVis(sc)) visSectors.push(sc);
    const visSubs = this._visSubs; visSubs.length = 0;
    for (const sb of (A.subsectors || [])) if (isVis(sb)) visSubs.push(sb);
    const visZones = this._visZones; visZones.length = 0;
    for (const z of (A.zones || [])) {
      if (!isVis(z)) continue;
      visZones.push(z);
      if (z.kind === "territory" && z.variant && z.variant !== "none") {
        const art = TERRITORY_VARIANTS[z.variant]?.art;
        if (art) this._getImage(art);
      }
    }
    const visRoutes = this._visRoutes; visRoutes.length = 0;
    for (const r of (A.routes || [])) if (nodes[r.a] && nodes[r.b] && isVis(r)) visRoutes.push(r);
    const visLabels = this._visLabels; visLabels.length = 0;
    for (const lb of (A.labels || [])) if (isVis(lb)) visLabels.push(lb);

    const focusSysId = ((hover?.k === "system" || hover?.k === "world") ? hover.id : null)
      || ((sel.kind === "system" || sel.kind === "world") ? sel.id : null);
    const connectedSys = this._connectedSys;
    connectedSys.clear();
    if (focusSysId) {
      for (const r of visRoutes) {
        if (r.a === focusSysId) connectedSys.add(r.b);
        else if (r.b === focusSysId) connectedSys.add(r.a);
      }
    }

    const ovMode = state.ovMode || D.overlay || "normal";
    const protEng = getProtEng();
    const protSnap = protEng && (ovMode === "protectorate" || ovMode === "threats")
      ? protEng.getLiveProtectorate()
      : null;
    const corridors = protSnap?.supply?.corridorRouteIds || null;
    const supBySys = protSnap?.supply?.bySystem || null;
    const crisisSys = this._crisisSys;
    crisisSys.clear();
    for (const c of (protSnap?.state?.crises || [])) {
      if (c?.sysId) crisisSys.add(c.sysId);
    }
    const fleet = Array.isArray(state.fleet) ? state.fleet : fleetList(A).filter(f => f.sys && nodes[f.sys]);

    const frame = {
      cam, A, nodes, vis, timeSec, state, cw, ch, lod, isCoolTheme, isGM, ed, layers, safe,
      activeEra, gpuRoutes, gpuBodies, isSel, isHov, dragPrev, coursePreview,
      placed, allPos, keySysIds, visSectors, visSubs, visZones, visRoutes, visLabels,
      focusSysId, connectedSys, ovMode, corridors, supBySys, crisisSys, fleet
    };

    const routeByPair = renderWorldLayers(this, ctx, frame);
    renderEntityLayers(this, ctx, frame, routeByPair);
    if (ed) drawEditorLayer(this, ctx, cam, A, nodes, vis, hover, dragPrev);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  /** Точный хит-тест экранной точки `(sx, sy)` по всем слоям карты. */
  hitTest(sx, sy, cam, A, isGM = false) {
    return hitTestOverlay(this.hits, sx, sy, cam, A, isGM);
  }

  /** Освобождает LRU-кэши изображений, offscreen-спрайтов свечения и метрик текста. */
  dispose() {
    for (const ev of this._imgCache.values()) {
      if (ev?.img) { ev.img.onload = null; ev.img.src = ""; }
    }
    this._imgCache.clear();
    for (const c of this._glowCache.values()) {
      if (c) { c.width = 0; c.height = 0; }
    }
    this._glowCache.clear();
    this._twCache.clear();
    this._keySysIds.clear();
    this._connectedSys.clear();
    this._crisisSys.clear();
    this._projectedSys.clear();
    this._bodyRadiusById.clear();
    this._hitById.clear();
    this._labelOrder.length = 0;
    this._dimById = {};
    this._sysLabelState.clear();
    this._areaLabelState.clear();
    this._camTrack = null;
    this._labelAtlasRef = null;
    this._labelAnimating = false;
    this._visSectors.length = 0;
    this._visSubs.length = 0;
    this._visZones.length = 0;
    this._visRoutes.length = 0;
    this._visLabels.length = 0;
    this._allPos.length = 0;
    this.onImageReady = null;
    if (this._routeGeoCache) { this._routeGeoCache.A = null; this._routeGeoCache.nodes = null; this._routeGeoCache.map.clear(); }
    clearArcLabelCache();
    this.hits = {
      vtx: [], mids: [], moveGrip: null,
      labelCurveGrip: null, labelRotGrip: null, labelMoveGrip: null, activeLabelMeta: null,
      ships: [], systems: [], labels: [], routes: [], zoneLabels: [], subLabels: []
    };
    this.ctx = null;
  }
}
