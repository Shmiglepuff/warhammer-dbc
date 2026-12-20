// module/apps/sector/editor-panel-wire.mjs
// Делегирование событий панели картографа (клики, поля форм, сабмиты и фильтры).

import { completeSystem } from "../sector-system.mjs";
import { executeCourse, moveShipFree, orbitShip, surveyRoute, auspexScanBody } from "../sector-fleet.mjs";
import { WhDialog } from "../../helpers/dialog.mjs";
import { esc } from "../../helpers/html.mjs";
import {
  NS, D, RT, CB, atlas, atlasRaw, saveAtlas, rid, findShape,
  atlasSize, fitViewRect, maxZoomW, activeAtlasId, activeAtlasMeta, activeAtlasName,
  setActiveAtlas, createSectorAtlas, deleteSectorAtlas, setPrimarySectorAtlas,
  resizeAtlasData, placeShipExclusive, purgeDeletedActor, setSectorEngine, setProtZoom
} from "./state-storage.mjs";
import { bbox, inPoly, blobPoly } from "./geometry.mjs";
import { fleetRequest, activeCommandShip } from "./systems-ctx.mjs";
import {
  ensureProtLoaded, handleProtClick, handleProtChange, handleProtSubmit, handleShipProtDock, applyProtectorateZoom
} from "./protectorate-tab.mjs";
import { openWebwayTab } from "./webway-tab.mjs";
import { importJournal, worldToSystem, completeAll, clearMap, relaxAtlas, autoPlace } from "./journal-import.mjs";
import {
  animateView, cancelViewAnim, centerOn, scheduleMap,
  svFit, applyCam, svZoom, enterSystem, exitSystem, renderLegend, drawDraft, toolHint,
  isHololithMode, holoFit, holoZoomBy, holoToggleTilt, holoSetCameraPreset, holoTogglePause, holoExportPng,
  holoSetVisualPreview, holoInvalidateVisual, holoSetZoneDensityPreview, holoSetDragPreview, holoWake,
  system3DFit, system3DZoom, system3DToggleTilt, system3DFocusBody,
  hydrateDossierPlanets3D, disposeDossierPlanets3D
} from "./map-render.mjs";
import { DEFAULT_ERAS_M41_M42 } from "./holo-visual.mjs";
import { renderInspector } from "./inspector.mjs";
import {
  safeAsync, promptNewSectorAtlas, confirmResizeClipped, confirmDeleteSector
} from "./editor-dialogs.mjs";
import {
  select, svActivate, setCourse, editSel, deleteSel, doSearch, finishPolygon,
  undoEdit, redoEdit, duplicateSelectedShape, simplifySelectedShape, pushEditUndo
} from "./editor-map-actions.mjs";
import {
  SYS_TOOL_BY_KEY, canHostSatellite, openSystemPlaceBodyDialog, deleteSystemBody,
  openSystemZoneDialog, deleteSystemZone, updateSystemZoneField
} from "./system-editor.mjs";
import { toggleHoloAudio, setHoloAmbienceActive, playRelayClick, playAuspexPing, playWarpCue } from "./holo-audio.mjs";
import { isAtlasLabelLocked } from "./overlay2d/primitives.mjs";
import { normalizeStarHex, normalizeStarSize, starSizeLabel } from "../../constants/star-appearance.mjs";

function findPrimaryStar(actor) {
  const stars = actor?.items?.filter(i => i.type === "celestialBody" && i.system?.bodyType === "star") || [];
  return stars.find(i => !Number(i.system?.starGroup)) || stars[0] || null;
}

export function wirePanelEvents(el, { installSilenceReachPreset, installImperiumGalaxyPreset } = {}) {
  el.addEventListener("click", safeAsync("click", async ev => {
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
      cancelViewAnim();
      D.returnTab = "";
      D.tab = t.dataset.tab;
      try { game.tooltip?.deactivate?.(); } catch (err) { console.debug("warhammer-dbc | sector tooltip deactivate:", err); }
      CB.refresh();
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
      case "edit-mode":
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
      case "sys-open-generator": {
        if (!game.user.isGM) break;
        const targetActor = game.actors.get(D.layer === "system" ? D.sysId : D.sel?.id);
        if (!targetActor || targetActor.type !== "starSystem") break;
        const { openGenerateSystemDialog } = await import("../../sheets/star-system/generator-dialog.mjs");
        openGenerateSystemDialog(targetActor);
        break;
      }
      case "sys-star-gen": {
        if (!game.user.isGM) break;
        const targetActor = game.actors.get(D.layer === "system" ? D.sysId : D.sel?.id);
        if (!targetActor || targetActor.type !== "starSystem") break;
        const explicitBody = t.dataset.body ? targetActor.items.get(t.dataset.body) : null;
        const activeBody = (D.layer === "system" && D.body) ? targetActor.items.get(D.body) : null;
        const starItem = (explicitBody?.system?.bodyType === "star" ? explicitBody : null)
          || (activeBody?.system?.bodyType === "star" ? activeBody : null)
          || findPrimaryStar(targetActor);
        const { openStarGeneratorDialog } = await import("../../sheets/star-system/star-generator-dialog.mjs");
        openStarGeneratorDialog({
          actor: targetActor,
          starItem,
          editPrimary: !starItem,
          onSaved: () => { holoWake(); CB.refresh(); }
        });
        break;
      }
      case "sys-star-preset-pick": {
        if (!game.user.isGM || D.layer !== "system") break;
        const targetActor = game.actors.get(D.sysId);
        const bid = t.closest("[data-edit-body]")?.dataset.editBody || D.body;
        const b = targetActor?.items.get(bid);
        const preset = String(t.dataset.preset || "");
        if (b && preset) {
          const same = !b.system?.starCustomColor && b.system?.starColorPreset === preset;
          await b.update({ "system.starColorPreset": same ? "" : preset, "system.starCustomColor": "" });
          holoWake();
        }
        break;
      }
      case "sys-star-color-clear": {
        if (!game.user.isGM || D.layer !== "system") break;
        const targetActor = game.actors.get(D.sysId);
        const bid = t.closest("[data-edit-body]")?.dataset.editBody || D.body;
        const b = targetActor?.items.get(bid);
        if (b) { await b.update({ "system.starCustomColor": "" }); holoWake(); }
        break;
      }
      case "sys-star-size-auto": {
        if (!game.user.isGM || D.layer !== "system") break;
        const targetActor = game.actors.get(D.sysId);
        const bid = t.closest("[data-edit-body]")?.dataset.editBody || D.body;
        const b = targetActor?.items.get(bid);
        if (b) { await b.update({ "system.starSize": 0 }); holoWake(); }
        break;
      }
      case "sys-primary-color-clear": {
        if (!game.user.isGM || D.sel?.kind !== "system") break;
        const star = findPrimaryStar(game.actors.get(D.sel.id));
        if (star) { await star.update({ "system.starCustomColor": "" }); holoWake(); }
        break;
      }
      case "sys-primary-size-auto": {
        if (!game.user.isGM || D.sel?.kind !== "system") break;
        const star = findPrimaryStar(game.actors.get(D.sel.id));
        if (star) { await star.update({ "system.starSize": 0 }); holoWake(); }
        break;
      }
      case "sys-body-del": {
        const targetActor = game.actors.get(D.sysId);
        const bid = t.dataset.id || D.body;
        if (targetActor && bid) await deleteSystemBody(targetActor, bid);
        break;
      }
      case "sys-zone-add": {
        const targetActor = game.actors.get(t.dataset.sys || (D.layer === "system" ? D.sysId : D.sel?.id));
        if (targetActor && game.user.isGM) await openSystemZoneDialog(targetActor);
        break;
      }
      case "sys-zone-edit": {
        const targetActor = game.actors.get(D.layer === "system" ? D.sysId : D.sel?.id);
        const zid = t.dataset.id || D.sysZoneId;
        if (targetActor && zid && game.user.isGM) await openSystemZoneDialog(targetActor, { zoneId: zid });
        break;
      }
      case "sys-zone-del": {
        const targetActor = game.actors.get(D.layer === "system" ? D.sysId : D.sel?.id);
        const zid = t.dataset.id || D.sysZoneId;
        if (targetActor && zid && game.user.isGM) await deleteSystemZone(targetActor, zid);
        break;
      }
      case "sys-zone-hide": {
        const targetActor = game.actors.get(D.layer === "system" ? D.sysId : D.sel?.id);
        const zid = t.dataset.id || D.sysZoneId;
        if (targetActor && zid && game.user.isGM) {
          const curZ = (targetActor.system?.systemZones || []).find(z => z?.id === zid);
          if (curZ) await updateSystemZoneField(targetActor, zid, "hidden", !curZ.hidden);
        }
        break;
      }
      case "sys-zone-color-clear": {
        const targetActor = game.actors.get(D.layer === "system" ? D.sysId : D.sel?.id);
        const zid = t.dataset.id || D.sysZoneId;
        if (targetActor && zid && game.user.isGM) await updateSystemZoneField(targetActor, zid, "customColor", "");
        break;
      }
      case "sys-add-moon": {
        const targetActor = game.actors.get(D.sysId);
        const host = targetActor?.items.get(t.dataset.host || D.body);
        if (targetActor && host && canHostSatellite(host)) {
          await openSystemPlaceBodyDialog(targetActor, {
            tool: "moon",
            bodyType: "moon",
            zone: host.system?.zone || "primaryBiosphere",
            parentId: host.id,
            asSatellite: true,
            hostBody: host,
            orbitAngle: Math.floor(Math.random() * 360),
            orbitOrder: 500
          });
        }
        break;
      }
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
      case "sys-enter": if (D.sel?.kind === "system") await enterSystem(D.sel.id); break;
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
          el.querySelectorAll('.sx-mapctl [data-act="holo-view"]').forEach(btn => btn.classList.toggle("on", btn === t));
        }
        break;
      case "holo-pause":
        if (isHololithMode()) {
          const playing = holoTogglePause();
          const ic = t.querySelector("i");
          if (ic) ic.className = `fa-solid ${playing ? "fa-pause" : "fa-play"}`;
          t.classList.toggle("on", !playing);
        }
        break;
      case "holo-export": {
        const nm = (activeAtlasName() || "sector").replace(/[^a-zA-Z0-9а-яА-Я_-]+/g, "_");
        holoExportPng(`${nm}-hololith.png`);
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
      case "focus-body-sys": {
        const sid = t.dataset.id;
        if (!sid) break;
        D.inspCollapsed = false;
        select("system", sid);
        const p = atlasRaw()?.pos?.[sid];
        if (p) centerOn(p, 600);
        break;
      }
      case "insp-wide":
        D.inspWide = !D.inspWide;
        D.inspCollapsed = false;
        CB.refresh();
        break;
      case "insp-collapse":
        D.inspCollapsed = !D.inspCollapsed;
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
      case "world-center": {
        const w = (atlasRaw()?.worlds || []).find(x => x.id === D.sel?.id);
        if (w && Number.isFinite(w.x) && Number.isFinite(w.y)) centerOn([w.x, w.y], 1150);
        break;
      }
      case "sv3d-tilt":
        system3DToggleTilt();
        t.classList.toggle("on");
        break;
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
      case "sys-exit": exitSystem(); break;
      case "sys-complete": if (sysA) await completeSystem(sysA); break;
      case "complete-all": await completeAll(); break;
      case "sv-spin": D.spin = !D.spin; RT.svSig = ""; CB.refresh(); break;
      case "sv-fit": {
        if (isHololithMode()) { system3DFit(); break; }
        const host = el.querySelector(".sx-sysview");
        RT.svCam = { id: D.sysId, ...svFit(host) }; applyCam(host);
        break;
      }
      case "sv-zoom":
        if (isHololithMode()) system3DZoom(Number(t.dataset.z) || 1);
        else svZoom(el.querySelector(".sx-sysview"), Number(t.dataset.z) || 1);
        break;
      case "body-back": D.body = null; D.sysZoneId = null; CB.refresh(); break;
      case "body-focus": if (D.body && isHololithMode()) system3DFocusBody(D.body, 520); break;
      case "body-sheet": {
        const b = game.actors.get(D.sysId)?.items.get(D.body);
        if (b && !game.user.isGM && b.system?.signal && !b.system?.scouted) {
          ui.notifications?.info?.("Неопознанный сигнал — сначала проведите разведку ауспексом.");
          break;
        }
        b?.sheet.render(true);
        break;
      }
      case "body-journal": {
        const b = game.actors.get(D.sysId)?.items.get(D.body);
        const jUuid = b?.getFlag?.("warhammer-dbc", "journalUuid") || game.actors.get(D.sysId)?.system?.journalUuid;
        const doc = jUuid ? await fromUuid(jUuid) : null;
        if (doc?.parent?.sheet) doc.parent.sheet.render({ force: true, pageId: doc.id });
        else if (doc?.sheet) doc.sheet.render({ force: true });
        break;
      }
      case "body-art-popout": {
        const src = t.dataset.src, title = t.dataset.title || "Локация";
        const V2 = foundry.applications?.apps?.ImagePopout || globalThis.ImagePopout;
        if (src && V2) new V2({ src, window: { title }, showTitle: true }).render({ force: true });
        break;
      }
      case "body-scout": case "body-reveal": {
        const b = game.actors.get(D.sysId)?.items.get(D.body);
        if (b && game.user.isGM) await b.update(t.dataset.act === "body-scout" ? { "system.scouted": !b.system.scouted } : { "system.revealed": !b.system.revealed });
        break;
      }
      case "body-auspex": {
        const sysActor = game.actors.get(D.sysId), b = sysActor?.items.get(D.body);
        const shipEntry = RT.ctx?.fleet?.find(sh => sh.canMove && sh.sys === D.sysId && !sh.inWarp);
        if (sysActor && b && shipEntry) { playAuspexPing(); await auspexScanBody(sysActor, b, shipEntry.actor, RT.ctx?.A); CB.refresh(); }
        break;
      }
      case "sv3d-send-ship": {
        const shipEntry = RT.ctx?.fleet?.find(sh => sh.canMove && sh.sys === D.sysId && !sh.inWarp);
        const sysA2 = game.actors.get(D.sysId);
        if (shipEntry && sysA2 && D.body) {
          playWarpCue("in");
          if (game.user.isGM) await orbitShip({ A: getA(), saveAtlas }, shipEntry.id, sysA2, D.body);
          else {
            try { await fleetRequest("orbit", { ship: shipEntry.id, sys: D.sysId, body: D.body }); }
            catch (err) { console.error("warhammer-dbc | sv3d-send-ship:", err); }
          }
          CB.refresh();
        }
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
      case "route-survey": {
        if (D.sel?.kind === "route" && RT.ctx?.nodes) {
          await surveyRoute({ A: getA(), nodes: RT.ctx.nodes, saveAtlas }, D.sel.id);
          CB.refresh();
        }
        break;
      }
      case "ruler-toggle":
        D.ruler = !D.ruler;
        if (!D.ruler) { D.rulerFrom = null; D.rulerTo = null; }
        CB.refresh();
        break;
      case "ruler-clear":
        D.ruler = false; D.rulerFrom = null; D.rulerTo = null;
        CB.refresh();
        break;
      case "ship-resupply-map": case "ship-repair-map":
        await handleShipProtDock(t.dataset.act, atlasRaw());
        break;
      case "ship-place": {
        const id = el.querySelector("[data-ship-pick]")?.value;
        if (!id || !game.user.isGM || !sysA) break;
        D.sel = { kind: "ship", id };
        await placeShipExclusive(id, sysA.id, "");
        break;
      }
      case "helm-focus": {
        if (ev.target.closest?.("[data-helm-ship]")) break;
        const sid = t.closest?.("[data-helm-id]")?.dataset.helmId || activeCommandShip(RT.ctx)?.id;
        if (!sid) break;
        D.sel = { kind: "ship", id: sid };
        D.activeShip = sid;
        const e = atlasRaw()?.ships?.[sid];
        const p = e?.sys ? atlasRaw()?.pos?.[e.sys] : null;
        if (p) centerOn(p, 720);
        CB.refresh();
        break;
      }
      case "helm-course": {
        const sid = t.closest?.("[data-helm-id]")?.dataset.helmId || activeCommandShip(RT.ctx)?.id;
        if (!sid) break;
        D.activeShip = sid;
        D.course = D.course === sid ? null : sid;
        if (D.course && D.layer === "system") exitSystem(); else CB.refresh();
        break;
      }
      case "sys-course-here": {
        const toSysId = D.sel?.kind === "system" ? D.sel.id : (D.layer === "system" ? D.sysId : null);
        const cmd = activeCommandShip(RT.ctx);
        if (!toSysId || !cmd) break;
        if (D.layer === "system") exitSystem();
        await setCourse(cmd.id, toSysId, false);
        break;
      }
      case "ship-course": {
        const sid = shipActId();
        if (!sid) break;
        D.activeShip = sid;
        D.course = D.course === sid ? null : sid;
        if (D.course && D.layer === "system") exitSystem(); else CB.refresh();
        break;
      }
      case "ship-uncourse": {
        const sid = shipActId(), A = getA();
        if (!sid) break;
        if (D.plan?.ship === sid) D.plan = null;
        if (A.plan?.ship === sid) {
          if (game.user.isGM) { A.plan = null; await saveAtlas(A); }
          else {
            try { await fleetRequest("clearPlan", { ship: sid }); }
            catch (err) {
              console.error("warhammer-dbc | fleetRequest clearPlan:", err);
              ui.notifications?.error("Не удалось отменить курс корабля.");
            }
          }
        }
        CB.refresh();
        break;
      }
      case "ship-direct": {
        const sid = shipActId();
        const A = atlasRaw();
        const cur = (D.plan?.ship === sid ? D.plan : null) || (A.plan?.ship === sid ? A.plan : null);
        if (cur) await setCourse(cur.ship, cur.to, !cur.direct);
        break;
      }
      case "ship-send": {
        const sid = shipActId();
        const pl = D.plan?.ship === sid ? D.plan : D.plan;
        if (pl) {
          if (!game.users?.activeGM) { ui.notifications.warn("Мастер вне сети — курс пока сохранён только у вас."); break; }
          try {
            await fleetRequest("plan", { plan: pl });
            ui.notifications.info("Курс передан Мастеру.");
            D.plan = null;
            CB.refresh();
          } catch (err) {
            console.error("warhammer-dbc | fleetRequest plan:", err);
            ui.notifications?.error("Не удалось передать курс Мастеру.");
          }
        }
        break;
      }
      case "ship-exec":
      case "ship-exec-one": {
        const sid = shipActId();
        const A = getA();
        const plan = (A.plan?.ship === sid ? A.plan : null) || (D.plan?.ship === sid ? D.plan : null);
        if (!plan || !game.user.isGM || !RT.ctx?.nodes) break;
        D.plan = null;
        playWarpCue("in");
        await executeCourse({ A, nodes: RT.ctx.nodes, inPoly, saveAtlas }, plan.ship, plan, { singleLeg: t.dataset.act === "ship-exec-one" });
        break;
      }
      case "ship-exec-free": {
        const sid = shipActId();
        const A = getA();
        const plan = (A.plan?.ship === sid ? A.plan : null) || (D.plan?.ship === sid ? D.plan : null);
        if (!plan || !sid || !RT.ctx?.nodes) break;
        const path = plan.legs?.length ? [plan.legs[0].a, ...plan.legs.map(l => l.b)] : null;
        D.plan = null; D.course = null;
        playWarpCue("in");
        if (game.user.isGM) {
          await moveShipFree({ A, nodes: RT.ctx.nodes, saveAtlas }, plan.ship, plan.to, { path });
        } else {
          if (!game.users?.activeGM) { ui.notifications?.warn("Мастер вне сети — перемещение корабля требует активного Мастера."); break; }
          try {
            await fleetRequest("freeMove", { ship: plan.ship, to: plan.to, path });
            ui.notifications?.info(`Корабль направлен в «${RT.ctx.nodes[plan.to]?.name || "систему"}» (без проверки).`);
            CB.refresh();
          } catch (err) {
            console.error("warhammer-dbc | fleetRequest freeMove:", err);
            ui.notifications?.error("Не удалось переместить корабль.");
          }
        }
        break;
      }
      case "ship-move-free": {
        const sid = D.sel?.id;
        const toSysId = t.closest(".sx-ship-free")?.querySelector("[data-ship-move-sys]")?.value
          || el.querySelector("[data-ship-move-sys]")?.value;
        if (!sid || !toSysId || !RT.ctx?.nodes) break;
        D.plan = null; D.course = null;
        if (game.user.isGM) {
          await moveShipFree({ A: getA(), nodes: RT.ctx.nodes, saveAtlas }, sid, toSysId);
        } else {
          if (!game.users?.activeGM) { ui.notifications?.warn("Мастер вне сети — перемещение корабля требует активного Мастера."); break; }
          try {
            await fleetRequest("freeMove", { ship: sid, to: toSysId });
            ui.notifications?.info(`Корабль направлен в «${RT.ctx.nodes[toSysId]?.name || "систему"}» (без проверки).`);
            CB.refresh();
          } catch (err) {
            console.error("warhammer-dbc | fleetRequest freeMove:", err);
            ui.notifications?.error("Не удалось переместить корабль.");
          }
        }
        break;
      }
      case "ship-sheet": game.actors.get(D.sel?.id)?.sheet.render(true); break;
      case "ship-goto": {
        const e = atlasRaw()?.ships?.[D.sel?.id];
        if (e?.sys) { const sid = D.sel.id; await enterSystem(e.sys); D.sel = { kind: "ship", id: sid }; CB.refresh(); }
        break;
      }
      case "ship-hide": { const A = getA(), e = A.ships[D.sel?.id]; if (e && game.user.isGM) { e.hidden = !e.hidden; await saveAtlas(A); } break; }
      case "ship-remove": {
        const sid = D.sel?.id;
        const sh = sid ? game.actors.get(sid) : null;
        if (!game.user.isGM || !sid) break;
        const removeFromMap = async () => {
          const A = getA();
          if (A.ships[sid]) {
            delete A.ships[sid];
            if (A.plan?.ship === sid) A.plan = null;
            D.sel = null;
            await saveAtlas(A);
          }
        };
        if (!sh) { await removeFromMap(); break; }
        new WhDialog({
          title: `Убрать корабль — ${sh.name}`,
          content: `<p>Что сделать с кораблём <b>«${esc(sh.name)}»</b>?</p>
            <ul style="margin:6px 0 0 18px;font-size:12px;line-height:1.45">
              <li><b>Снять с карты</b> — убрать маркер с карты сектора (лист корабля останется в Актёрах).</li>
              <li><b>Удалить актёра корабля</b> — полностью удалить корабль с карты, из Протектората и из мира Foundry.</li>
            </ul>`,
          buttons: {
            mapOnly: {
              icon: '<i class="fa-solid fa-anchor-circle-xmark"></i>',
              label: "Снять с карты",
              callback: async () => {
                await removeFromMap();
                ui.notifications?.info(`Корабль «${sh.name}» снят с карты сектора.`);
              }
            },
            deleteActor: {
              icon: '<i class="fa-solid fa-trash"></i>',
              label: "Удалить актёра",
              callback: async () => {
                await purgeDeletedActor(sh);
                D.sel = null;
                await sh.delete();
                ui.notifications?.info(`Корабль «${sh.name}» полностью удалён.`);
                CB.refresh();
              }
            },
            cancel: { label: "Отмена" }
          },
          default: "mapOnly"
        }, { width: 480, classes: ["warhammer-dbc", "wh-sx-dlg"] }).render(true);
        break;
      }
      case "ship-orbit": {
        const sid = t.dataset.ship, bid = t.dataset.body;
        if (game.user.isGM) await orbitShip({ A: getA(), saveAtlas }, sid, game.actors.get(D.sysId), bid);
        else {
          try { await fleetRequest("orbit", { ship: sid, sys: D.sysId, body: bid }); }
          catch (err) {
            console.error("warhammer-dbc | fleetRequest orbit:", err);
            ui.notifications?.error("Не удалось отправить запрос на смену орбиты.");
          }
        }
        break;
      }
      case "auto-place": pushEditUndo(atlasRaw()); await autoPlace(); break;
      case "sys-open": sysA?.sheet.render(true); break;
      case "sys-center": { const p = atlasRaw()?.pos?.[D.sel?.id]; if (p) centerOn(p, 600); break; }
      case "sys-journal": {
        const jUuid = atlasRaw()?.flags?.[D.sel?.id]?.journal || sysA?.system?.journalUuid;
        const doc = jUuid ? await fromUuid(jUuid) : null;
        if (doc?.parent?.sheet) doc.parent.sheet.render({ force: true, pageId: doc.id });
        else if (doc?.sheet) doc.sheet.render({ force: true });
        break;
      }
      case "sys-disc": {
        if (!sysA) break;
        const L = CONST.DOCUMENT_OWNERSHIP_LEVELS;
        const open = (sysA.ownership?.default ?? 0) >= L.OBSERVER;
        await sysA.update({ "ownership.default": open ? L.NONE : L.OBSERVER, "system.discovered": !open });
        break;
      }
      case "sys-prot": if (sysA) await sysA.update({ "system.inProtectorate": !sysA.system.inProtectorate }); break;
      case "sys-unplace": {
        if (sysA) {
          const A = getA();
          delete A.pos[sysA.id]; A.routes = A.routes.filter(r => r.a !== sysA.id && r.b !== sysA.id); D.sel = null;
          await saveAtlas(A);
        }
        break;
      }
      case "edit-shape": D.editShape = D.editShape?.id === D.sel?.id ? null : { ...D.sel }; CB.refresh(); break;
      case "del-shape": await deleteSel(getA()); break;
      case "import-journal": { const jid = el.querySelector("[data-imp-journal]")?.value; if (jid) await importJournal(jid); break; }
      case "world-to-system": await worldToSystem(getA(), D.sel?.id); break;
    }
  }));

  el.addEventListener("change", safeAsync("change", async ev => {
    if (await handleProtChange(ev.target)) return;
    if (ev.target.matches?.("[data-helm-ship]")) {
      const sid = ev.target.value;
      if (sid) {
        D.activeShip = sid;
        D.sel = { kind: "ship", id: sid };
        D.course = null;
        const e = atlasRaw()?.ships?.[sid];
        const p = e?.sys ? atlasRaw()?.pos?.[e.sys] : null;
        if (p) centerOn(p, 760);
        CB.refresh();
      }
      return;
    }
    if (ev.target.dataset.act === "atlas-switch") {
      cancelViewAnim();
      setActiveAtlas(ev.target.value);
      CB.refresh();
      return;
    }
    if (ev.target.dataset.act === "layer-opt") {
      const lk = ev.target.dataset.layer;
      if (lk) {
        (D.layers ??= { routes: true, labels: true, subsectors: true, zones: true, grid: true, ships: true })[lk] = !!ev.target.checked;
        holoWake();
        CB.refresh();
      }
      return;
    }
    if (ev.target.dataset.act === "archive-role") {
      D.archiveRole = ev.target.value || "";
      CB.refresh();
      return;
    }
    if (ev.target.dataset.act === "node-era-status") {
      if (!game.user.isGM) return;
      const eid = ev.target.dataset.eraId, nid = ev.target.dataset.nodeId;
      const A = atlas();
      const er = (A.eras || []).find(x => x.id === eid);
      if (er && nid) {
        (er.systemStates ??= {})[nid] = ev.target.value || "intact";
        await saveAtlas(A);
        holoInvalidateVisual();
      }
      return;
    }
    const eraF = ev.target.dataset.eraF;
    if (eraF) {
      if (!game.user.isGM) return;
      const eid = ev.target.dataset.eraId;
      const A = atlas();
      const er = (A.eras || []).find(x => x.id === eid);
      if (er) {
        er[eraF] = ev.target.type === "range" ? Number(ev.target.value) : ev.target.value;
        await saveAtlas(A);
        holoInvalidateVisual();
      }
      return;
    }
    const visF = ev.target.dataset.visF;
    if (visF) {
      if (!game.user.isGM) return;
      const A = atlas();
      const val = ev.target.type === "checkbox" ? ev.target.checked
        : (ev.target.type === "range" || ev.target.type === "number") ? Number(ev.target.value)
          : ev.target.value;
      A.visual = { ...(A.visual || {}), [visF]: val };
      await saveAtlas(A);
      holoInvalidateVisual();
      return;
    }
    const sysZoneF = ev.target.dataset.syszoneF;
    if (sysZoneF && game.user.isGM && D.layer === "system") {
      const actor = game.actors.get(D.sysId);
      const zid = ev.target.closest("[data-edit-syszone]")?.dataset.editSyszone || D.sysZoneId;
      if (actor && zid) {
        const val = ev.target.type === "checkbox" ? !!ev.target.checked
          : (ev.target.type === "number" || ev.target.type === "range" || sysZoneF === "intensity") ? Number(ev.target.value)
            : ev.target.value;
        await updateSystemZoneField(actor, zid, sysZoneF, val);
      }
      return;
    }
    const bodyF = ev.target.dataset.bodyF;
    if (bodyF && game.user.isGM && D.layer === "system") {
      const actor = game.actors.get(D.sysId);
      const bid = ev.target.closest("[data-edit-body]")?.dataset.editBody || D.body;
      const b = actor?.items.get(bid);
      if (b) {
        if (bodyF === "name") {
          const nm = String(ev.target.value || "").trim();
          if (nm) await b.update({ name: nm });
        } else if (bodyF === "starGroup") {
          await b.update({ "system.starGroup": Math.max(0, Math.min(2, Number(ev.target.value) || 0)) });
          holoWake();
        } else if (bodyF === "starSize") {
          await b.update({ "system.starSize": normalizeStarSize(ev.target.value) });
          holoWake();
        } else if (bodyF === "starColorPreset") {
          const val = String(ev.target.value || "");
          await b.update(val
            ? { "system.starColorPreset": val, "system.starCustomColor": "" }
            : { "system.starColorPreset": "" });
          holoWake();
        } else if (bodyF === "starCustomColor") {
          const hex = normalizeStarHex(ev.target.value);
          if (hex) {
            await b.update({ "system.starCustomColor": hex, "system.starColorPreset": "" });
            holoWake();
          }
        } else if (bodyF === "starClass") {
          await b.update({ "system.starClass": ev.target.value });
          holoWake();
        } else if (bodyF === "sectorModel") {
          await b.update({ "flags.warhammer-dbc.sectorModel": ev.target.value });
        } else if (ev.target.type === "checkbox") {
          await b.update({ [`system.${bodyF}`]: !!ev.target.checked });
        } else {
          await b.update({ [`system.${bodyF}`]: ev.target.value });
        }
      }
      return;
    }
    const f = ev.target.dataset.f, sf = ev.target.dataset.sysF, fl = ev.target.dataset.flag, secF = ev.target.dataset.sectorF;
    if (f === "search") { await doSearch(ev.target.value); return; }
    if (!game.user.isGM) return;
    if (f === "mapW" || f === "mapH" || f === "resizeMode") return;
    if (sf && D.sel?.kind === "system") {
      const a = game.actors.get(D.sel.id);
      if (a) {
        if (sf === "name") {
          const nm = String(ev.target.value || "").trim();
          if (nm) await a.update({ name: nm });
        } else if (sf === "starClass") {
          const star = findPrimaryStar(a);
          if (star) { await star.update({ "system.starClass": ev.target.value }); holoWake(); }
        } else if (sf === "starSize") {
          const star = findPrimaryStar(a);
          if (star) { await star.update({ "system.starSize": normalizeStarSize(ev.target.value) }); holoWake(); }
        } else if (sf === "starColorPreset") {
          const star = findPrimaryStar(a);
          const val = String(ev.target.value || "");
          if (star) {
            await star.update(val
              ? { "system.starColorPreset": val, "system.starCustomColor": "" }
              : { "system.starColorPreset": "" });
            holoWake();
          }
        } else if (sf === "starCustomColor") {
          const star = findPrimaryStar(a);
          const hex = normalizeStarHex(ev.target.value);
          if (star && hex) {
            await star.update({ "system.starCustomColor": hex, "system.starColorPreset": "" });
            holoWake();
          }
        } else if (sf === "discovered") {
          const L = CONST.DOCUMENT_OWNERSHIP_LEVELS;
          await a.update({ "ownership.default": ev.target.checked ? L.OBSERVER : L.NONE, "system.discovered": ev.target.checked });
        } else if (sf === "inProtectorate") {
          await a.update({ "system.inProtectorate": ev.target.checked });
        } else if (sf === "sectorModel") {
          await a.update({ "flags.warhammer-dbc.sectorModel": ev.target.value });
          holoWake();
        } else {
          await a.update({ [`system.${sf}`]: ev.target.value });
        }
      }
      return;
    }
    if (fl && D.sel?.kind === "system") { const A = atlas(); (A.flags[D.sel.id] ??= {})[fl] = ev.target.checked; await saveAtlas(A); return; }
    if (secF) {
      const A = atlas();
      const meta = activeAtlasMeta();
      if (secF === "gmOnly") {
        await saveAtlas(A, { metaPatch: { gmOnly: ev.target.checked } });
        return;
      }
      const val = ev.target.value;
      const { w: cw, h: ch } = atlasSize(A);
      if (!A.sectors.length) A.sectors.push({ id: rid(), name: meta.name || "Сектор", poly: blobPoly([cw / 2, ch / 2], Math.round(cw * 0.45), Math.round(ch * 0.43), 1), desc: "" });
      const old = A.sectors[0].name || meta.name;
      A.sectors[0][secF] = val;
      await saveAtlas(A, { metaPatch: secF === "name" ? { name: val } : null });
      if (secF === "name" && val && val !== old) {
        if (meta.primary) await game.settings.set(NS, "defaultSector", val);
        const ups = game.actors.filter(a => a.type === "starSystem" && a.system.sector === old).map(a => ({ _id: a.id, "system.sector": val }));
        if (ups.length) await Actor.updateDocuments(ups);
      }
      return;
    }
    if (!f || !D.sel) return;
    if (f === "labelCurve" || f === "labelAngle" || f === "curve" || f === "angle") {
      if (isAtlasLabelLocked(atlasRaw(), D.sel.kind, D.sel.id)) return;
      holoSetDragPreview(null);
    }
    const val = ev.target.type === "checkbox" ? ev.target.checked : ev.target.type === "range" ? Number(ev.target.value) : ev.target.value;
    if (f === "labelLocked" && val) holoSetDragPreview(null);
    await editSel(atlas(), f, val);
  }));

  el.addEventListener("submit", safeAsync("submit", async ev => {
    const form = ev.target.closest?.("form[data-pform]");
    if (!form) return;
    ev.preventDefault();
    await handleProtSubmit(form);
  }));

  el.addEventListener("keydown", safeAsync("search-enter", async ev => { if (ev.target.dataset?.f === "search" && ev.key === "Enter") await doSearch(ev.target.value); }));

  el.addEventListener("input", ev => {
    if (ev.target.dataset?.act === "archive-search") {
      D.archiveQ = ev.target.value || "";
      const q = D.archiveQ.trim().toLowerCase();
      let totalVis = 0;
      el.querySelectorAll(".sx-archive .sx-ar-grp").forEach(g => {
        const searchOnly = g.classList.contains("is-search-only");
        if (searchOnly && !q) {
          g.style.display = "none";
          return;
        }
        let n = 0;
        g.querySelectorAll(".sx-ar-item").forEach(r => {
          const on = !q || (r.dataset.q || "").includes(q);
          const wrap = r.closest(".sx-ar-item-wrap") || r;
          wrap.style.display = on ? "" : "none";
          if (on) n++;
        });
        g.style.display = n ? "" : "none";
        const badge = g.querySelector(".sx-ar-gh em");
        if (badge) badge.textContent = String(n);
        totalVis += n;
      });
      const emptyEl = el.querySelector(".sx-archive .sx-ar-empty");
      if (emptyEl) emptyEl.style.display = totalVis ? "none" : "";
      return;
    }
    if (ev.target.dataset?.act === "brush-width") {
      D.brushWidth = Math.max(28, Math.min(160, Number(ev.target.value) || 56));
      const bEl = ev.target.closest(".sx-ed-width")?.querySelector(".sx-ed-wrow b");
      if (bEl) bEl.textContent = `${Math.round(D.brushWidth)} px`;
      const hEl = el.querySelector(".sx-hint");
      if (hEl) hEl.innerHTML = toolHint();
      return;
    }
    if (ev.target.dataset?.act === "zone-density") {
      D.zoneDensity = Math.max(0.15, Math.min(2.2, Number(ev.target.value) || 1.0));
      const bEl = ev.target.closest(".sx-ed-dens")?.querySelector(".sx-ed-wrow b");
      if (bEl) bEl.textContent = `${Math.round(D.zoneDensity * 100)}%`;
      return;
    }
    if (ev.target.dataset?.f === "density" && D.sel?.kind === "zone" && game.user?.isGM) {
      const val = Math.max(0.15, Math.min(2.2, Number(ev.target.value) || 1.0));
      D.zoneDensity = val;
      const bEl = ev.target.closest(".sx-zone-dens")?.querySelector(".sx-ed-wrow b");
      if (bEl) bEl.textContent = `${Math.round(val * 100)}%`;
      holoSetZoneDensityPreview(D.sel.id, val);
      return;
    }
    if ((ev.target.dataset?.f === "labelCurve" || ev.target.dataset?.f === "curve") && D.sel && game.user?.isGM) {
      if (isAtlasLabelLocked(atlasRaw(), D.sel.kind, D.sel.id)) return;
      const val = Math.max(-110, Math.min(110, Math.round(Number(ev.target.value) || 0)));
      const bEl = ev.target.closest(".sx-lbl-pose")?.querySelector(`[data-lbl-readout="${ev.target.dataset.f}"]`);
      if (bEl) bEl.textContent = val > 0 ? `+${val}` : String(val);
      holoSetDragPreview({ mode: "label-curve", kind: D.sel.kind, id: D.sel.id, curve: val });
      return;
    }
    if ((ev.target.dataset?.f === "labelAngle" || ev.target.dataset?.f === "angle") && D.sel && game.user?.isGM) {
      if (isAtlasLabelLocked(atlasRaw(), D.sel.kind, D.sel.id)) return;
      const val = Math.max(-180, Math.min(180, Math.round(Number(ev.target.value) || 0)));
      const bEl = ev.target.closest(".sx-lbl-pose")?.querySelector(`[data-lbl-readout="${ev.target.dataset.f}"]`);
      if (bEl) bEl.textContent = `${val}°`;
      holoSetDragPreview({ mode: "label-rot", kind: D.sel.kind, id: D.sel.id, angle: val });
      return;
    }
    if (ev.target.dataset?.bodyF === "starSize" || ev.target.dataset?.sysF === "starSize") {
      const n = normalizeStarSize(ev.target.value);
      const fld = ev.target.closest(".sx-fld");
      const out = fld?.querySelector("[data-star-size-readout]");
      const clsSel = ev.target.closest(".sx-sys-ed-sel, .ix-body")?.querySelector('[data-body-f="starClass"], [data-sys-f="starClass"]');
      const cls = clsSel?.value || "yellowDwarf";
      if (out && n > 0) out.textContent = `${n}/10 · ${starSizeLabel(n, cls)}`;
      return;
    }
    const visF = ev.target.dataset?.visF;
    if (!visF || !game.user?.isGM) return;
    const isRng = ev.target.type === "range";
    const val = isRng ? Number(ev.target.value) : ev.target.value;
    if (isRng) {
      const em = ev.target.closest(".sx-vis-rng")?.querySelector("em");
      if (em) em.textContent = (visF === "tilt" || visF === "yaw") ? `${Math.round(val)}°` : `${Math.round(val * 100)}%`;
    }
    holoSetVisualPreview({ [visF]: val });
  });

  el.addEventListener("input", ev => {
    if (!ev.target.matches?.("[data-pq], [data-pfilter='cands']")) return;
    D.pq = ev.target.value;
    const q = D.pq.trim().toLowerCase();
    el.querySelectorAll(".px-cand").forEach(r => { r.style.display = !q || (r.dataset.q || "").includes(q) ? "" : "none"; });
  });

  el.addEventListener("input", ev => {
    if (!ev.target.matches?.("[data-ix-filter]")) return;
    D.ixq = ev.target.value;
    const q = D.ixq.trim().toLowerCase();
    el.querySelectorAll(".sx-insp .ix-grp").forEach(g => {
      let n = 0;
      g.querySelectorAll(".ix-row").forEach(r => { const on = !q || (r.dataset.q || "").includes(q); r.style.display = on ? "" : "none"; if (on) n++; });
      g.style.display = n ? "" : "none";
    });
  });
}
