// module/apps/sector/editor-panel-wire.mjs
// Делегирование событий панели картографа (клики, поля форм, сабмиты и фильтры).

import {
  NS, D, RT, CB, atlas, atlasRaw, saveAtlas, rid, findShape,
  atlasSize, fitViewRect, maxZoomW, activeAtlasId, activeAtlasName,
  createSectorAtlas, deleteSectorAtlas, setPrimarySectorAtlas,
  resizeAtlasData, setSectorEngine, setProtZoom,
  isRealGM, isGmView, isActorVisibleInCurrentView, isShipOwnedInCurrentView, setPlayerViewMode
} from "./state-storage.mjs";
import { bbox } from "./geometry.mjs";
import { activeCommandShip } from "./systems-ctx.mjs";
import { ensureProtLoaded, handleProtClick, applyProtectorateZoom } from "./protectorate-tab.mjs";
import { openWebwayTab } from "./webway-tab.mjs";
import { importJournal, clearMap, relaxAtlas, autoPlace } from "./journal-import.mjs";
import {
  animateView, cancelViewAnim, centerOn, scheduleMap,
  enterSystem, exitSystem, renderLegend, drawDraft, toolHint,
  isHololithMode, holoFit, holoZoomBy, holoToggleTilt, holoSetCameraPreset, holoTogglePause, holoExportPng,
  holoInvalidateVisual, holoSetZoneDensityPreview, holoSetDragPreview, holoWake,
  system3DFocusBody, hydrateDossierPlanets3D, disposeDossierPlanets3D
} from "./map-render.mjs";
import { DEFAULT_ERAS_M41_M42 } from "./holo-visual.mjs";
import { renderInspector } from "./inspector.mjs";
import {
  safeAsync, promptNewSectorAtlas, confirmResizeClipped, confirmDeleteSector
} from "./editor-dialogs.mjs";
import {
  select, svActivate, editSel, deleteSel, finishPolygon,
  undoEdit, redoEdit, duplicateSelectedShape, simplifySelectedShape, pushEditUndo
} from "./editor-map-actions.mjs";
import { SYS_TOOL_BY_KEY } from "./system-editor.mjs";
import { toggleHoloAudio, setHoloAmbienceActive, playRelayClick } from "./holo-audio.mjs";
import { isAtlasLabelLocked } from "./overlay2d/primitives.mjs";
import { handleSystemPanelAction } from "./editor-wire/panel-system-actions.mjs";
import { execShipFreeMove, moveShipFreeFromSelect, handleFleetPanelAction } from "./editor-wire/panel-fleet-actions.mjs";
import { wirePanelFormEvents } from "./editor-wire/panel-forms.mjs";

export function wirePanelEvents(el, { installSilenceReachPreset, installImperiumGalaxyPreset } = {}) {
  el.addEventListener("click", safeAsync("click", async ev => {
    if (D.layersOpen && !ev.target.closest(".sx-layers-wrap")) {
      D.layersOpen = false;
      const ovSlot = el.querySelector(".sx-overlays");
      if (ovSlot) {
        const { renderOverlays } = await import("./map-chrome.mjs");
        ovSlot.innerHTML = renderOverlays();
      }
    }
    if (!ev.target.closest("[data-act]") && !ev.target.closest(".sx-sysview") && await svActivate(ev.target)) return;
    const pa = ev.target.closest("[data-pact]");
    if (pa) {
      ev.preventDefault();
      await handleProtClick(pa, RT.ctx);
      return;
    }
    const ovBtn = ev.target.closest("[data-ov]");
    if (ovBtn) {
      D.overlay = ovBtn.dataset.ov || "normal";
      if (D.overlay === "protectorate" || D.overlay === "threats") ensureProtLoaded();
      CB.refresh();
      return;
    }
    if (ev.target.closest("[data-act='legend']")) {
      D.legend = !D.legend;
      el.querySelector(".sx-legend").innerHTML = renderLegend();
      return;
    }
    const itab = ev.target.closest("[data-itab]");
    if (itab) {
      const [key, tab] = itab.dataset.itab.split(":");
      D.itab[key] = tab;
      if (RT.ctx) {
        const ins = el.querySelector(".sx-insp");
        disposeDossierPlanets3D(ins);
        ins.innerHTML = renderInspector(RT.ctx);
        hydrateDossierPlanets3D(ins);
        RT.inspKey = "";
        ins.scrollTop = 0;
      }
      return;
    }
    const t = ev.target.closest("[data-act],.sx-tabs [data-tab],[data-tool],[data-systool],[data-pick],[data-place],[data-color]");
    if (!t || t.closest(".sx-map")) return;
    let _A = null;
    const getA = () => (_A ??= atlas());
    if (t.dataset.tab) {
      if (D.tab === t.dataset.tab) return;
      const leaveSystem = D.tab === "webway" && t.dataset.tab === "map" && D.layer === "system";
      cancelViewAnim();
      D.returnTab = "";
      D.tab = t.dataset.tab;
      try { game.tooltip?.deactivate?.(); } catch (err) { console.debug("warhammer-dbc | sector tooltip deactivate:", err); }
      if (leaveSystem) await exitSystem({ animate: false });
      else CB.refresh();
      return;
    }
    if (t.dataset.tool) {
      D.tool = t.dataset.tool; D.pts = []; D.routeFrom = null; D.placing = null;
      D.editShape = (D.tool === "select" && D.sel && ["zone", "subsector", "sector"].includes(D.sel.kind))
        ? { kind: D.sel.kind, id: D.sel.id } : null;
      CB.refresh(); return;
    }
    if (t.dataset.systool) {
      D.sysTool = SYS_TOOL_BY_KEY[t.dataset.systool] ? t.dataset.systool : "select";
      CB.refresh(); return;
    }
    if (t.dataset.pick) {
      D.inspCollapsed = false;
      if (t.dataset.pick === "body") {
        const sysId = t.dataset.sys || D.sysId;
        const bodyId = t.dataset.id;
        if (!sysId || !bodyId) return;
        const needEnter = D.layer !== "system" || D.sysId !== sysId;
        if (needEnter) await enterSystem(sysId, { animate: D.layer === "sector" });
        if (D.sysId === sysId) {
          D.body = bodyId;
          D.sel = { kind: "system", id: sysId };
          CB.refresh();
          if (isHololithMode()) setTimeout(() => system3DFocusBody(bodyId, 520), needEnter ? 110 : 30);
        }
        return;
      }
      select(t.dataset.pick, t.dataset.id);
      const raw = atlasRaw();
      if (t.dataset.pick === "system") { const p = raw?.pos?.[t.dataset.id]; if (p) centerOn(p); }
      else if (t.dataset.pick === "world") {
        const w = (raw?.worlds || []).find(x => x.id === t.dataset.id);
        if (w && Number.isFinite(w.x) && Number.isFinite(w.y)) centerOn([w.x, w.y], 1250);
      } else {
        const shp = findShape(raw, t.dataset.pick, t.dataset.id);
        if (shp) { const b = bbox(shp.poly); centerOn([(b.x + b.x2) / 2, (b.y + b.y2) / 2], Math.max(500, (b.x2 - b.x) * 1.5)); }
      }
      return;
    }
    if (t.dataset.place) { D.placing = D.placing === t.dataset.place ? null : t.dataset.place; D.tool = D.placing ? "system" : "select"; CB.refresh(); return; }
    if (t.dataset.color && D.sel) { await editSel(getA(), t.dataset.f, t.dataset.color); return; }

    const sysA = D.sel?.kind === "system" ? game.actors.get(D.sel.id) : null;
    const shipActId = () => (D.sel?.kind === "ship" ? D.sel.id : null)
      || t.closest?.("[data-helm-id]")?.dataset.helmId
      || activeCommandShip(RT.ctx)?.id
      || null;
    switch (t.dataset.act) {
      case "toggle": cancelViewAnim(); CB.toggle(); break;
      case "toggle-player-view": {
        if (!isRealGM()) break;
        cancelViewAnim();
        const nextOn = setPlayerViewMode(!D.asPlayer);
        if (nextOn) {
          const curA = atlasRaw();
          if (D.sel) {
            const { kind, id } = D.sel;
            if (kind === "system" && !isActorVisibleInCurrentView(game.actors.get(id))) D.sel = null;
            else if (kind === "world" && (curA?.worlds || []).find(w => w.id === id)?.gmOnly) D.sel = null;
            else if (kind === "route" && (curA?.routes || []).find(r => r.id === id)?.gmOnly) D.sel = null;
            else if (kind === "zone" && (curA?.zones || []).find(z => z.id === id)?.gmOnly) D.sel = null;
            else if (kind === "subsector" && (curA?.subsectors || []).find(s => s.id === id)?.gmOnly) D.sel = null;
            else if (kind === "sector" && (curA?.sectors || []).find(s => s.id === id)?.gmOnly) D.sel = null;
            else if (kind === "label" && (curA?.labels || []).find(l => l.id === id)?.gmOnly) D.sel = null;
            else if (kind === "ship") {
              const sEntry = curA?.ships?.[id];
              const sAct = game.actors.get(id);
              if (sEntry?.hidden && !isShipOwnedInCurrentView(sAct)) D.sel = null;
            }
          }
          if (D.layer === "system" && D.sysId) {
            const sysDoc = game.actors.get(D.sysId);
            if (!isActorVisibleInCurrentView(sysDoc)) {
              ui.notifications?.info?.("Эта звёздная система скрыта от игроков — возврат на карту сектора.");
            } else if (D.sysZoneId) {
              const z = (sysDoc?.system?.systemZones || []).find(item => item?.id === D.sysZoneId);
              if (z?.hidden) D.sysZoneId = null;
            }
          }
        }
        playRelayClick();
        holoInvalidateVisual();
        CB.refresh();
        break;
      }
      case "edit-mode":
        if (!isGmView()) break;
        cancelViewAnim();
        D.edit = !D.edit; D.tool = "select"; D.sysTool = "select"; D.pts = []; D.routeFrom = null; D.placing = null; D.editShape = null; D.course = null;
        if (D.edit) {
          D.inspCollapsed = false;
          for (const k of ["sector", "system", "region", "zone", "route", "label"]) D.itab[k] = "edit";
          if (D.layer === "sector" && D.sel && ["zone", "subsector", "sector"].includes(D.sel.kind)) {
            D.editShape = { kind: D.sel.kind, id: D.sel.id };
          }
        } else {
          for (const k of ["sector", "system", "region", "zone", "route", "label"]) {
            if (D.itab[k] === "edit") D.itab[k] = "main";
          }
        }
        CB.refresh(); break;
      case "ed-undo": await undoEdit(); break;
      case "ed-redo": await redoEdit(); break;
      case "set-draw-mode":
        D.drawMode = t.dataset.mode || "brush";
        D.pts = []; D.cursor = null;
        CB.refresh(); break;
      case "set-brush-width":
        D.brushWidth = Math.max(28, Math.min(160, Number(t.dataset.w) || 56));
        CB.refresh(); break;
      case "set-zone-density": {
        const dVal = Math.max(0.15, Math.min(2.2, Number(t.dataset.d) || 1.0));
        if (t.dataset.scope === "brush") {
          D.zoneDensity = dVal;
          CB.refresh();
        } else if (D.sel?.kind === "zone") {
          D.zoneDensity = dVal;
          holoSetZoneDensityPreview(D.sel.id, dVal);
          await editSel(getA(), "density", dVal);
        }
        break;
      }
      case "shape-dup": await duplicateSelectedShape(); break;
      case "shape-simplify": await simplifySelectedShape(); break;
      case "set-zone-kind":
        D.zoneKind = t.dataset.kind || "warpstorm";
        CB.refresh(); break;
      case "set-route-kind":
        D.routeKind = t.dataset.kind || "stable";
        CB.refresh(); break;
      case "edit-sector-home":
        D.sel = null; D.editShape = null; D.itab.sector = "edit";
        CB.refresh(); break;
      case "hint-done-shape":
        D.editShape = null;
        CB.refresh(); break;
      case "hint-finish-poly":
        await finishPolygon(); break;
      case "hint-undo-pt":
        if (D.pts?.length) {
          D.pts.pop();
          drawDraft(el.querySelector(".sx-map"));
          const hEl = el.querySelector(".sx-hint");
          if (hEl) hEl.innerHTML = toolHint();
        }
        break;
      case "hint-cancel":
        D.pts = []; D.cursor = null; D.routeFrom = null; D.placing = null; D.editShape = null;
        CB.refresh(); break;
      case "ix-home": if (D.layer === "system") exitSystem(); D.sel = null; D.body = null; D.sysZoneId = null; CB.refresh(); break;
      case "ix-fleet": D.sel = null; D.itab.sector = "fleet"; CB.refresh(); break;
      case "map-fit":
        if (isHololithMode()) holoFit(true, 380);
        else animateView(fitViewRect(atlasRaw()), 360).then(ok => { if (ok) scheduleMap(); });
        break;
      case "map-zoom": {
        cancelViewAnim();
        const f = Number(t.dataset.z) || 1;
        if (isHololithMode()) {
          holoZoomBy(f, 180);
          break;
        }
        const rawA = atlasRaw();
        const { w: cw, h: ch } = atlasSize(rawA);
        const cx = D.view.x + D.view.w / 2, cy = D.view.y + D.view.h / 2;
        const nw = Math.max(220, Math.min(maxZoomW(rawA), D.view.w * f)), nh = nw * (ch / cw);
        animateView({ x: cx - nw / 2, y: cy - nh / 2, w: nw }, 180).then(ok => { if (ok) scheduleMap(); });
        break;
      }
      case "prot-zoom": {
        const next = setProtZoom((Number(D.protZoom) || 1) + (Number(t.dataset.d) || 0));
        applyProtectorateZoom(el, next);
        break;
      }
      case "prot-zoom-reset": {
        const next = setProtZoom(1);
        applyProtectorateZoom(el, next);
        break;
      }
      case "engine-toggle": {
        cancelViewAnim();
        const next = setSectorEngine(D.engine === "classic" ? "hololith" : "classic");
        ui.notifications?.info(next === "hololith"
          ? "Включён движок карты: 3D Гололит (WebGL2 + 2D)."
          : "Включена классическая SVG-карта (мгновенный откат).");
        CB.refresh();
        break;
      }
      case "holo-tilt":
        if (isHololithMode()) {
          holoToggleTilt();
          t.classList.toggle("on");
        }
        break;
      case "holo-view":
        if (isHololithMode()) {
          holoSetCameraPreset(t.dataset.view || "overview");
          el.querySelectorAll('[data-act="holo-view"]').forEach(btn => btn.classList.toggle("on", btn === t));
        }
        break;
      case "holo-pause":
        if (isHololithMode()) {
          holoTogglePause();
          CB.refresh();
        }
        break;
      case "holo-export": {
        const nm = (activeAtlasName() || "sector").replace(/[^a-zA-Z0-9а-яА-Я_-]+/g, "_");
        holoExportPng(`${nm}-hololith.png`);
        break;
      }
      case "holo-tac-toggle": {
        D.holoTacMode = !D.holoTacMode;
        try { localStorage.setItem("wh-holo-tac", D.holoTacMode ? "1" : "0"); } catch { /* ignore */ }
        playRelayClick();
        holoWake();
        CB.refresh();
        break;
      }
      case "holo-audio-toggle": {
        toggleHoloAudio();
        setHoloAmbienceActive(D.open);
        playRelayClick();
        CB.refresh();
        break;
      }
      case "open-downtime": {
        playRelayClick();
        globalThis.game?.warhammerDBC?.openDowntimeHub?.({ mode: "warp" });
        break;
      }
      case "vis-reseed": {
        if (!game.user.isGM) break;
        const A = getA();
        A.visual = { ...(A.visual || {}), seed: Math.floor(10000 + Math.random() * 89999) };
        await saveAtlas(A);
        holoInvalidateVisual();
        break;
      }
      case "vis-reset": {
        if (!game.user.isGM) break;
        const A = getA();
        A.visual = {};
        await saveAtlas(A);
        holoInvalidateVisual();
        if (isHololithMode()) holoFit(true, 340);
        break;
      }
      case "vis-color-clear": {
        if (!game.user.isGM) break;
        const key = t.dataset.key;
        if (!["coreColor", "armColor", "riftColor"].includes(key)) break;
        const A = getA();
        A.visual = { ...(A.visual || {}), [key]: "" };
        await saveAtlas(A);
        holoInvalidateVisual();
        break;
      }
      case "zone-color-clear": {
        if (!game.user.isGM || D.sel?.kind !== "zone") break;
        await editSel(getA(), "color", "");
        holoInvalidateVisual();
        break;
      }
      case "reset-label-pose": {
        if (!game.user.isGM || !D.sel) break;
        const A = getA();
        if (isAtlasLabelLocked(A, D.sel.kind, D.sel.id)) break;
        if (D.sel.kind === "label") {
          const l = (A.labels || []).find(x => x.id === D.sel.id);
          if (l && !l.labelLocked) {
            pushEditUndo(A);
            delete l.curve;
            delete l.angle;
            holoSetDragPreview(null);
            await saveAtlas(A);
          }
        } else if (D.sel.kind === "subsector" || D.sel.kind === "zone") {
          const shp = findShape(A, D.sel.kind, D.sel.id);
          if (shp && !shp.labelLocked) {
            pushEditUndo(A);
            delete shp.labelPos;
            delete shp.labelCurve;
            delete shp.labelAngle;
            holoSetDragPreview(null);
            await saveAtlas(A);
          }
        }
        break;
      }
      case "atlas-new": {
        if (!game.user.isGM) break;
        const spec = await promptNewSectorAtlas();
        if (!spec) break;
        await createSectorAtlas(spec);
        ui.notifications?.info(`Создан сектор «${spec.name}» (${spec.width} × ${spec.height}).`);
        break;
      }
      case "atlas-resize-preset": {
        const pw = Number(t.dataset.w), ph = Number(t.dataset.h);
        const wIn = el.querySelector('[data-f="mapW"]');
        const hIn = el.querySelector('[data-f="mapH"]');
        if (wIn && pw) wIn.value = String(pw);
        if (hIn && ph) hIn.value = String(ph);
        el.querySelectorAll('[data-act="atlas-resize-preset"]').forEach(b => b.classList.toggle("on", b === t));
        break;
      }
      case "atlas-resize": {
        if (!game.user.isGM) break;
        const nw = Number(el.querySelector('[data-f="mapW"]')?.value);
        const nh = Number(el.querySelector('[data-f="mapH"]')?.value);
        const mode = el.querySelector('[data-f="resizeMode"]')?.value || "center";
        const cur = atlas();
        const res = resizeAtlasData(cur, nw, nh, mode);
        if (res.atlas.width === cur.width && res.atlas.height === cur.height) {
          ui.notifications?.info(`Размер карты уже ${cur.width} × ${cur.height}.`);
          break;
        }
        if (res.clippedCount > 0) {
          const ok = await confirmResizeClipped(res.atlas.width, res.atlas.height, res.clippedCount);
          if (!ok) break;
        }
        await saveAtlas(res.atlas);
        D.view = fitViewRect(res.atlas);
        CB.refresh();
        ui.notifications?.info(`Размер карты сектора изменён на ${res.atlas.width} × ${res.atlas.height}.`);
        break;
      }
      case "atlas-primary": {
        if (!game.user.isGM) break;
        const nm = activeAtlasName();
        await setPrimarySectorAtlas(activeAtlasId());
        ui.notifications?.info(`Сектор «${nm}» назначен основным.`);
        break;
      }
      case "atlas-delete": {
        if (!game.user.isGM) break;
        const nm = activeAtlasName();
        const ok = await confirmDeleteSector(nm);
        if (!ok) break;
        const deleted = await deleteSectorAtlas(activeAtlasId());
        if (deleted) ui.notifications?.info(`Сектор «${nm}» удалён из атласа.`);
        break;
      }
      case "atlas-export": {
        if (!game.user.isGM) break;
        const { openSectorExportDialog } = await import("./sector-transfer-ui.mjs");
        await openSectorExportDialog({ defaultScope: "active" });
        break;
      }
      case "atlas-import": {
        if (!game.user.isGM) break;
        const { openSectorImportDialog } = await import("./sector-transfer-ui.mjs");
        await openSectorImportDialog({ defaultTarget: "sector" });
        break;
      }
      case "preset-silence-reach": {
        if (!game.user.isGM || !installSilenceReachPreset) break;
        await installSilenceReachPreset();
        break;
      }
      case "preset-imperium": {
        if (!game.user.isGM || !installImperiumGalaxyPreset) break;
        await installImperiumGalaxyPreset();
        break;
      }
      case "archive-toggle":
        D.archiveOpen = D.archiveOpen === false;
        try { localStorage.setItem("wh-sector-archive", D.archiveOpen ? "1" : "0"); } catch { /* ignore */ }
        CB.refresh();
        break;
      case "archive-sub":
        D.archiveSub = t.dataset.sub || "";
        CB.refresh();
        break;
      case "archive-mode":
        D.archiveMode = t.dataset.mode === "objects" ? "objects" : "all";
        CB.refresh();
        break;
      case "archive-obj-cat":
        D.archiveObjCat = t.dataset.cat || "";
        CB.refresh();
        break;
      case "insp-wide":
        D.inspWide = !D.inspWide;
        D.inspCollapsed = false;
        CB.refresh();
        break;
      case "insp-collapse":
        D.inspCollapsed = !D.inspCollapsed;
        try { localStorage.setItem("wh-sector-insp", D.inspCollapsed ? "0" : "1"); } catch { /* ignore */ }
        CB.refresh();
        break;
      case "layers-toggle":
        D.layersOpen = !D.layersOpen;
        CB.refresh();
        break;
      case "layers-reset":
        D.layers = { routes: true, labels: true, subsectors: true, zones: true, grid: true, ships: true };
        holoWake();
        CB.refresh();
        break;
      case "era-pick":
        D.eraId = t.dataset.era || "";
        holoWake();
        CB.refresh();
        break;
      case "eras-enable-m41m42": {
        if (!game.user.isGM) break;
        const A = getA();
        A.eras = DEFAULT_ERAS_M41_M42.map(e => ({ ...e, systemStates: {} }));
        A.activeEra = "m42";
        D.eraId = "m42";
        await saveAtlas(A);
        holoInvalidateVisual();
        break;
      }
      case "eras-disable": {
        if (!game.user.isGM) break;
        const A = getA();
        A.eras = [];
        A.activeEra = "";
        D.eraId = "";
        await saveAtlas(A);
        holoInvalidateVisual();
        break;
      }
      case "era-add": {
        if (!game.user.isGM) break;
        const A = getA();
        const n = (A.eras || []).length + 1;
        const id = rid();
        (A.eras ??= []).push({ id, code: `АКТ ${n}`, label: `Фаза ${n}`, riftIntensity: 0.75, beaconGain: 1.0, nihilus: false, systemStates: {} });
        A.activeEra = id;
        D.eraId = id;
        await saveAtlas(A);
        holoInvalidateVisual();
        break;
      }
      case "era-del": {
        if (!game.user.isGM) break;
        const A = getA();
        const eid = t.dataset.eraId;
        A.eras = (A.eras || []).filter(e => e.id !== eid);
        if (D.eraId === eid) D.eraId = A.eras[0]?.id || "";
        if (A.activeEra === eid) A.activeEra = A.eras[0]?.id || "";
        await saveAtlas(A);
        holoInvalidateVisual();
        break;
      }
      case "chron-add": {
        if (!game.user.isGM) break;
        const box = t.closest(".dx-tl-add");
        const date = String(box?.querySelector('[data-chron-f="date"]')?.value || "").trim();
        const title = String(box?.querySelector('[data-chron-f="title"]')?.value || "").trim();
        const text = String(box?.querySelector('[data-chron-f="text"]')?.value || "").trim();
        const divider = !!box?.querySelector('[data-chron-f="divider"]')?.checked;
        const gmOnly = !!box?.querySelector('[data-chron-f="gmOnly"]')?.checked;
        if (!title && !date) { ui.notifications?.warn("Укажите дату или заголовок события."); break; }
        const A = getA();
        const scope = t.dataset.scope || "";
        (A.chronicle ??= []).push({ id: rid(), date, title: title || date, text, divider, gmOnly, targetId: scope, global: !scope, era: D.eraId || A.activeEra || "" });
        await saveAtlas(A);
        break;
      }
      case "chron-del": {
        if (!game.user.isGM) break;
        const A = getA();
        A.chronicle = (A.chronicle || []).filter(c => c.id !== t.dataset.id);
        await saveAtlas(A);
        break;
      }
      case "tab-prot": cancelViewAnim(); D.returnTab = ""; D.tab = "prot"; CB.refresh(); break;
      case "open-webway-node": {
        cancelViewAnim();
        const nodeId = t.dataset.wwnode || "";
        openWebwayTab(nodeId);
        break;
      }
      case "prot-enable": {
        if (!game.user.isGM) break;
        const cur = foundry.utils.deepClone(game.settings.get(NS, "protectorateState") || {});
        cur.enabled = true;
        await game.settings.set(NS, "protectorateState", cur);
        D.tab = "prot";
        ui.notifications?.info("Протекторат включён и снова доступен на карте сектора.");
        CB.refresh();
        break;
      }
      case "relax": await relaxAtlas(); break;
      case "clear-map": await clearMap(); break;
      case "shape-center": {
        const shp = findShape(atlasRaw(), D.sel?.kind, D.sel?.id);
        if (shp) { const b = bbox(shp.poly); centerOn([(b.x + b.x2) / 2, (b.y + b.y2) / 2], Math.max(500, (b.x2 - b.x) * 1.5)); }
        break;
      }
      case "label-center": { const l = (atlasRaw().labels || []).find(x => x.id === D.sel?.id); if (l) centerOn([l.x, l.y], 700); break; }
      case "ship-exec-free":
        await execShipFreeMove(getA, shipActId);
        break;
      case "ship-move-free":
        await moveShipFreeFromSelect(el, t, getA);
        break;
      case "auto-place": pushEditUndo(atlasRaw()); await autoPlace(); break;
      case "edit-shape": D.editShape = D.editShape?.id === D.sel?.id ? null : { ...D.sel }; CB.refresh(); break;
      case "del-shape": await deleteSel(getA()); break;
      case "import-journal": { const jid = el.querySelector("[data-imp-journal]")?.value; if (jid) await importJournal(jid); break; }
      default: {
        const act = t.dataset.act;
        if (await handleSystemPanelAction(act, { el, t, getA, sysA })) break;
        await handleFleetPanelAction(act, { el, t, ev, getA, sysA, shipActId });
        break;
      }
    }
  }));

  wirePanelFormEvents(el);
}
