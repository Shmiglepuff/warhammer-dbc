// module/apps/relations-graph.mjs
// Тонкая оболочка окна «Паутина Связей» (AppV2): жизненный цикл, трекинг AbortController/RAF/таймеров
// и делегирование в модули graph-model, graph-stage, graph-actions ([data-act=node-scope] и др.) и graph-gestures.

import { ensureStyle } from "../helpers/lazy-css.mjs";
import { GRAPH_DRAW_COLORS } from "../constants/relations.mjs";
import { decorateCogFrame } from "../sheets/v2/legacy-sheet.mjs";
import {
  registerRelationsRefresher,
  unregisterRelationsRefresher
} from "./relations/store.mjs";
import { collectGraphModel } from "./relations/graph-model.mjs";
import {
  applyStageTransform,
  fitToViewport,
  fitEdgeLabelBoxes
} from "./relations/graph-stage.mjs";
import {
  wireGraphActions,
  createOrSelectLink,
  saveEdgeBends
} from "./relations/graph-actions.mjs";
import { wireGraphGestures } from "./relations/graph-gestures.mjs";

const _api = globalThis.foundry?.applications?.api || {};
const BaseApp = (_api.ApplicationV2 && _api.HandlebarsApplicationMixin)
  ? _api.HandlebarsApplicationMixin(_api.ApplicationV2)
  : class {};

let _graphInstance = null;

export class RelationsGraphApp extends BaseApp {
  static DEFAULT_OPTIONS = {
    id: "wh-relations-graph",
    classes: ["warhammer-dbc", "wh-cog", "wh-holo", "wh-rel-graph"],
    position: {
      width: Math.min(1560, (globalThis.innerWidth || 1600) - 44),
      height: Math.min(940, (globalThis.innerHeight || 1000) - 44)
    },
    window: { title: "Паутина Связей — Досье кампании", resizable: true, icon: "fa-solid fa-diagram-project" }
  };

  static PARTS = {
    main: { template: "systems/warhammer-dbc/templates/apps/relations-graph.hbs", scrollable: [".rg-insp"] }
  };

  constructor(options = {}) {
    const pos = {
      width: Math.min(1560, (globalThis.innerWidth || 1600) - 44),
      height: Math.min(940, (globalThis.innerHeight || 1000) - 44)
    };
    super(foundry.utils.mergeObject({ position: pos }, options, { inplace: false }));
    this.focusActorId = options.focusActorId || "";
    this.onlyFocusCircle = Boolean(options.onlyFocusCircle);
    this.selectedNodeIds = new Set(options.focusActorId ? [options.focusActorId] : []);
    this.selectedNodeId = options.focusActorId || "";
    this.selectedEdgeId = options.selectedEdgeId || "";
    this.scopeFilter = "all";
    this.kindFilter = "all";
    this.searchQuery = "";
    this.showHidden = true;
    this.labelMode = "smart"; // "smart" (наведение/выбор/приближение) | "all" (всегда все)
    this.inspectorOpen = Boolean(options.focusActorId || options.selectedEdgeId);
    this.filtersExpanded = false;
    this.connectMode = false;
    this.connectFromId = "";
    this.connectScope = "";
    this.dragTool = "select";
    this.drawTool = "";
    this.drawColor = GRAPH_DRAW_COLORS[0].hex;
    this.drawWidth = 3;
    this._spaceHeld = false;
    this.panX = 0;
    this.panY = 0;
    this.zoom = 1;
    this._needsFit = true;
    this._localPos = {};
    this._localBends = {};
    this._edgeBendsMap = {};
    this._lastPositions = {};
    this._stageCache = null;
    this._renderAbort = null;
    this._activeRafs = new Set();
    this._searchTimer = null;
    this._suppressEdgeClickUntil = 0;
    this._onSync = () => { if (this.rendered) this.render(); };
    registerRelationsRefresher(this._onSync);
  }

  _scheduleRaf(fn) {
    const rafFn = globalThis.requestAnimationFrame;
    if (typeof rafFn !== "function") {
      fn();
      return 0;
    }
    let id = 0;
    id = rafFn(() => {
      this._activeRafs.delete(id);
      fn();
    });
    this._activeRafs.add(id);
    return id;
  }

  _cancelRaf(id) {
    if (!id) return;
    this._activeRafs.delete(id);
    globalThis.cancelAnimationFrame?.(id);
  }

  _cleanupRenderResources() {
    if (this._searchTimer) {
      clearTimeout(this._searchTimer);
      this._searchTimer = null;
    }
    if (this._renderAbort) {
      this._renderAbort.abort();
      this._renderAbort = null;
    }
    for (const id of this._activeRafs) {
      globalThis.cancelAnimationFrame?.(id);
    }
    this._activeRafs.clear();
    this._spaceHeld = false;
  }

  _setSelection(ids = []) {
    const uniq = [...new Set((ids || []).filter(Boolean))];
    this.selectedNodeIds = new Set(uniq);
    this.selectedNodeId = uniq.length === 1 ? uniq[0] : "";
    if (uniq.length > 0) {
      this.selectedEdgeId = "";
      this.inspectorOpen = true;
    }
  }

  async close(options) {
    unregisterRelationsRefresher(this._onSync);
    this._cleanupRenderResources();
    this._stageCache = null;
    if (_graphInstance === this) _graphInstance = null;
    return super.close(options);
  }

  _isPersonalContext() {
    return this.scopeFilter === "personal" || String(this.kindFilter || "").startsWith("p:");
  }

  _resolveConnectScope() {
    if (this.connectScope === "personal" || this.connectScope === "official") return this.connectScope;
    if (this._isPersonalContext()) return "personal";
    return "official";
  }

  async _createOrSelectLink(fromId, toId, opts) {
    return createOrSelectLink(this, fromId, toId, opts);
  }

  async _saveEdgeBends(eid, nextBends) {
    return saveEdgeBends(this, eid, nextBends);
  }

  setFocus(actorId, { edgeId = "", onlyCircle = false } = {}) {
    if (actorId) {
      this.focusActorId = actorId;
      this._setSelection(edgeId ? [] : [actorId]);
      this.onlyFocusCircle = Boolean(onlyCircle);
    }
    if (edgeId) {
      this._setSelection([]);
      this.selectedEdgeId = edgeId;
      this.inspectorOpen = true;
    }
    this._needsFit = true;
    if (this.rendered) this.render();
  }

  _collectGraphModel() {
    return collectGraphModel(this);
  }

  _fitToViewport(root) {
    fitToViewport(this, root);
  }

  _applyStageTransform(root, opts) {
    applyStageTransform(this, root, opts);
  }

  async _prepareContext(options) {
    await ensureStyle("relations");
    registerRelationsRefresher(this._onSync);
    return { ...(await super._prepareContext(options)), ...collectGraphModel(this) };
  }

  async _onRender(context, options) {
    await super._onRender(context, options);
    // Всегда очищаем прошлые window-слушатели, таймеры и RAF до перепривязки (даже если .rg-viewport отсутствует).
    this._cleanupRenderResources();
    this._stageCache = null;
    this._renderAbort = new AbortController();
    decorateCogFrame(this.element);
    const part = this.element.querySelector('[data-application-part="main"]') ?? this.element;
    fitEdgeLabelBoxes(this, part);
    if (this._needsFit) {
      this._needsFit = false;
      fitToViewport(this, part);
    } else {
      applyStageTransform(this, part, { zoomChanged: true });
    }
    const { signal } = this._renderAbort;
    wireGraphActions(this, part, { signal });
    wireGraphGestures(this, part, { signal });
    if (this._refocusSearch) {
      this._refocusSearch = false;
      const inp = part.querySelector(".rg-search");
      if (inp) {
        inp.focus();
        const pos = inp.value.length;
        try { inp.setSelectionRange(pos, pos); } catch { /* ignore */ }
      }
    }
  }
}

export function openRelationsGraph({ focusActorId = "", selectedEdgeId = "", onlyFocusCircle = false } = {}) {
  if (!_graphInstance) {
    _graphInstance = new RelationsGraphApp({ focusActorId, selectedEdgeId, onlyFocusCircle });
  } else if (focusActorId || selectedEdgeId) {
    _graphInstance.setFocus(focusActorId, { edgeId: selectedEdgeId, onlyCircle: onlyFocusCircle });
  }
  _graphInstance.render({ force: true });
  return _graphInstance;
}

export function refreshRelationsGraph() {
  if (_graphInstance?.rendered) _graphInstance.render();
}
