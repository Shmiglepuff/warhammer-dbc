// module/apps/sector/editor-map-actions.mjs
// Операции выделения, полигонов, курса флота, кликов по карте, правок объектов и поиска систем.

import { canCommand, planCourse } from "../sector-fleet.mjs";
import {
  NS, EL_ID, PALETTE, ZONE_KINDS, D, RT, CB, editing, atlas, atlasRaw, rawEnvelope, saveAtlas, rid,
  findShape, activeAtlasId, activeAtlasMeta, activeAtlasName, setActiveAtlas, findAtlasIdForSystem,
  isGmView, isActorVisibleInCurrentView
} from "./state-storage.mjs";
import { dist, inPoly } from "./geometry.mjs";
import { assignRegions, pruneRegionsIfUnused } from "./systems-ctx.mjs";
import { centerOn, enterSystem, drawDraft, toolHint, isHololithMode, system3DFocusBody } from "./map-render.mjs";
import { collectLocalObjectEntries } from "./archive-index.mjs";
import {
  promptMapLabel, promptNewSystem, confirmDeleteContour
} from "./editor-dialogs.mjs";
import {
  pushUndoSnapshot, stepUndoAtlas, stepRedoAtlas, translatePoly, simplifyPoly
} from "./editor-shapes.mjs";
import { SYS_TOOL_HOTKEYS } from "./system-editor.mjs";

export function pushEditUndo(A) {
  pushUndoSnapshot(activeAtlasId(), A || atlasRaw());
}

export async function undoEdit() {
  if (!editing()) return false;
  const A = atlas();
  if (!stepUndoAtlas(activeAtlasId(), A)) return false;
  D.pts = []; D.cursor = null; D.routeFrom = null;
  if (D.sel && !findShape(A, D.sel.kind, D.sel.id) && !(D.sel.kind === "system" && A.pos?.[D.sel.id])) {
    D.sel = null; D.editShape = null;
  }
  await saveAtlas(A);
  return true;
}

export async function redoEdit() {
  if (!editing()) return false;
  const A = atlas();
  if (!stepRedoAtlas(activeAtlasId(), A)) return false;
  D.pts = []; D.cursor = null; D.routeFrom = null;
  await saveAtlas(A);
  return true;
}

export function select(kind, id) {
  if (kind && (D.sel?.kind !== kind || D.sel?.id !== id)) {
    const tabKey = (kind === "subsector" || kind === "sector") ? "region" : kind;
    D.itab[tabKey] = editing() ? "edit" : "main";
  }
  D.sel = kind ? { kind, id } : null;
  if (kind && id) D.inspCollapsed = false;
  if (editing() && ["zone", "subsector", "sector"].includes(kind) && id) {
    D.editShape = { kind, id };
  } else if (!kind || D.editShape?.id !== id) {
    D.editShape = null;
  }
  CB.refresh();
}

/** Мгновенное создание зоны, субсектора или контура сектора из полигона (без блокирующей модалки + с поддержкой Ctrl+Z). */
export async function createShapeFromPoly(kind, pts) {
  if (!Array.isArray(pts) || pts.length < 3 || !game.user?.isGM) return null;
  const cleanPts = pts.map(pt => [Math.round(pt[0]), Math.round(pt[1])]);
  const A = atlas(), id = rid();
  pushEditUndo(A);
  let metaPatch = null;
  if (kind === "sector") {
    const meta = activeAtlasMeta();
    const name = meta.name || `Сектор ${A.sectors.length + 1}`;
    A.sectors.push({ id, name, poly: cleanPts, desc: "" });
    if (A.sectors.length === 1) metaPatch = { name };
    if (meta.primary && !game.settings.get(NS, "defaultSector")) await game.settings.set(NS, "defaultSector", name);
  } else if (kind === "subsector") {
    const idx = A.subsectors.length;
    const name = `Субсектор ${idx + 1}`;
    const color = PALETTE[idx % PALETTE.length];
    A.subsectors.push({ id, name, color, poly: cleanPts, desc: "" });
    const regions = game.settings.get(NS, "regions") || [];
    if (!regions.includes(name)) await game.settings.set(NS, "regions", [...regions, name]);
  } else {
    const zKind = D.zoneKind || "warpstorm";
    const kd = ZONE_KINDS[zKind] || ZONE_KINDS.warpstorm;
    const density = Math.max(0.15, Math.min(2.2, Number(D.zoneDensity) || 1.0));
    const zObj = { id, name: kd.label, kind: zKind, color: kd.color, density, poly: cleanPts, desc: "", owner: "", gmOnly: false };
    A.zones.push(zObj);
  }
  D.sel = { kind, id };
  D.editShape = { kind, id };
  D.itab[kind === "subsector" || kind === "sector" ? "region" : kind] = "edit";
  D.inspCollapsed = false;
  await saveAtlas(A, { metaPatch });
  if (kind === "subsector") await assignRegions(A);
  return id;
}

export async function finishPolygon() {
  const pts = D.pts.slice(), kind = D.tool;
  D.pts = []; D.cursor = null;
  if (pts.length < 3) { CB.refresh(); return; }
  await createShapeFromPoly(kind, pts);
}

export async function duplicateSelectedShape() {
  const s = D.sel;
  if (!s || !["zone", "subsector", "sector"].includes(s.kind) || !game.user?.isGM) return;
  const A = atlas();
  const shp = findShape(A, s.kind, s.id);
  if (!shp?.poly?.length) return;
  pushEditUndo(A);
  const id = rid();
  const copy = typeof structuredClone === "function" ? structuredClone(shp) : JSON.parse(JSON.stringify(shp));
  copy.id = id;
  copy.name = copy.name ? `${copy.name} (копия)` : "Копия";
  copy.poly = translatePoly(copy.poly, 42, 34);
  if (Array.isArray(copy.labelPos) && Number.isFinite(Number(copy.labelPos[0])) && Number.isFinite(Number(copy.labelPos[1]))) {
    copy.labelPos = [Math.round(Number(copy.labelPos[0]) + 42), Math.round(Number(copy.labelPos[1]) + 34)];
  }
  const key = s.kind === "sector" ? "sectors" : (s.kind === "subsector" ? "subsectors" : "zones");
  A[key].push(copy);
  D.sel = { kind: s.kind, id };
  D.editShape = { kind: s.kind, id };
  await saveAtlas(A);
  if (s.kind === "subsector") await assignRegions(A);
}

export async function simplifySelectedShape() {
  const s = D.sel;
  if (!s || !["zone", "subsector", "sector"].includes(s.kind) || !game.user?.isGM) return;
  const A = atlas();
  const shp = findShape(A, s.kind, s.id);
  if (!shp?.poly || shp.poly.length <= 4) return;
  const next = simplifyPoly(shp.poly, 34);
  if (next.length === shp.poly.length) {
    ui.notifications?.info("Контур уже достаточно гладкий.");
    return;
  }
  pushEditUndo(A);
  shp.poly = next;
  await saveAtlas(A);
}

export async function handleEditorKeydown(ev, svgOf) {
  if (D.tab !== "map") return false;
  const key = ev.key;
  const low = key.toLowerCase();
  if (D.layer === "system") {
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return false;
    if (key === "Escape") {
      if (D.riftRedrawId) { D.riftRedrawId = ""; CB.refresh(); ev.stopPropagation(); return true; }
      if (D.sysTool && D.sysTool !== "select") { D.sysTool = "select"; CB.refresh(); ev.stopPropagation(); return true; }
      if (D.body || D.sysZoneId) { D.body = null; D.sysZoneId = null; CB.refresh(); ev.stopPropagation(); return true; }
      return false;
    }
    if (D.sysTool === "warpRift" && (key === "[" || key === "х" || key === "Х")) {
      D.riftBrushWidth = Math.max(22, (D.riftBrushWidth || 56) - 8);
      CB.refresh();
      return true;
    }
    if (D.sysTool === "warpRift" && (key === "]" || key === "ъ" || key === "Ъ")) {
      D.riftBrushWidth = Math.min(160, (D.riftBrushWidth || 56) + 8);
      CB.refresh();
      return true;
    }
    const mappedSys = SYS_TOOL_HOTKEYS[low];
    if (mappedSys) {
      ev.preventDefault();
      D.sysTool = mappedSys;
      if (mappedSys !== "warpRift") D.riftRedrawId = "";
      CB.refresh();
      return true;
    }
    return false;
  }
  if ((ev.ctrlKey || ev.metaKey) && (low === "z" || key === "я" || key === "Я")) {
    ev.preventDefault(); ev.stopPropagation();
    if (ev.shiftKey) await redoEdit();
    else await undoEdit();
    return true;
  }
  if ((ev.ctrlKey || ev.metaKey) && (low === "y" || key === "н" || key === "Н")) {
    ev.preventDefault(); ev.stopPropagation();
    await redoEdit();
    return true;
  }
  if (ev.ctrlKey || ev.metaKey || ev.altKey) return false;
  if (key === "Escape") {
    if (D.pts.length || D.routeFrom || D.placing) {
      D.pts = []; D.routeFrom = null; D.placing = null; D.cursor = null; CB.refresh(); ev.stopPropagation(); return true;
    }
    if (D.tool !== "select") { D.tool = "select"; CB.refresh(); ev.stopPropagation(); return true; }
    if (D.sel || D.editShape) { D.sel = null; D.editShape = null; CB.refresh(); ev.stopPropagation(); return true; }
    return false;
  }
  if (key === "Enter" && D.pts.length >= 3) {
    ev.preventDefault();
    await finishPolygon();
    return true;
  }
  if (key === "Backspace" && D.pts.length) {
    D.pts.pop(); drawDraft(svgOf?.()); CB.refresh(); ev.preventDefault(); return true;
  }
  if ((key === "Delete" || key === "Backspace") && D.sel && !D.pts.length) {
    ev.preventDefault();
    await deleteSel(atlas());
    return true;
  }
  if (key === "[" || key === "х" || key === "Х") {
    D.brushWidth = Math.max(28, (D.brushWidth || 56) - 10); CB.refresh(); return true;
  }
  if (key === "]" || key === "ъ" || key === "Ъ") {
    D.brushWidth = Math.min(160, (D.brushWidth || 56) + 10); CB.refresh(); return true;
  }
  const TOOL_KEYS = { v: "select", м: "select", x: "erase", ч: "erase", n: "system", т: "system", r: "route", к: "route", z: "zone", я: "zone", u: "subsector", г: "subsector", b: "sector", и: "sector", t: "label", е: "label" };
  const mapped = TOOL_KEYS[low];
  if (mapped) {
    ev.preventDefault();
    D.tool = mapped; D.pts = []; D.routeFrom = null; D.placing = null;
    if (mapped !== "select") D.editShape = null;
    CB.refresh();
    return true;
  }
  return false;
}

export function pickShip(id) {
  D.sel = { kind: "ship", id };
  if (RT.ctx?.fleetById?.[id]?.canMove) D.activeShip = id;
  CB.refresh();
}

/** Выбор в слое системы и в списках: корабль, пространственная зона, иначе тело (вход в систему при нужде). */
export async function svActivate(target) {
  const shp = target.closest?.("[data-ship], [data-pick-ship]");
  if (shp && !shp.closest("[data-act]")) { pickShip(shp.dataset.ship || shp.dataset.pickShip); return true; }
  const svz = target.closest?.("[data-syszone]");
  if (svz && !svz.closest("[data-act]")) {
    const sysId = svz.dataset.sys || D.sysId;
    if (sysId && (D.layer !== "system" || D.sysId !== sysId)) await enterSystem(sysId, { animate: false });
    D.sysZoneId = svz.dataset.syszone || null;
    D.body = null;
    D.sel = { kind: "system", id: D.sysId };
    CB.refresh();
    return true;
  }
  const svb = target.closest?.(".sx-sysview [data-body], [data-sv-body]");
  if (!svb) return false;
  const sysId = svb.dataset.sys || D.sysId;
  if (D.layer !== "system" || D.sysId !== sysId) await enterSystem(sysId, { animate: false });
  const id = svb.dataset.body ?? svb.dataset.svBody;
  const b = game.actors.get(D.sysId)?.items.get(id);
  D.body = b ? id : null;
  D.sysZoneId = null;
  D.sel = { kind: "system", id: D.sysId };
  CB.refresh();
  return true;
}

/** Проложить курс корабля до системы to (по маршрутам или напрямую). */
export async function setCourse(shipId, to, direct) {
  const A = atlas(), e = A.ships[shipId], ship = game.actors.get(shipId);
  if (!e?.sys || !ship) return;
  if (!canCommand(ship)) { ui.notifications.warn("Курс прокладывает капитан корабля или Мастер."); return; }
  if (e.sys === to) { ui.notifications.info("Корабль уже в этой системе."); return; }
  const nodes = RT.ctx?.nodes;
  if (!nodes) return;
  const plan = planCourse({ A, nodes, inPoly }, e.sys, to, { direct });
  if (!plan) return;
  if (!direct && !plan.viaRoutes) ui.notifications.info("Известных маршрутов туда нет — курс проложен прямым прыжком.");
  plan.ship = shipId; plan.by = game.user.id;
  D.course = null; D.activeShip = shipId; D.sel = { kind: "ship", id: shipId };
  if (game.user.isGM) { D.plan = null; A.plan = plan; await saveAtlas(A); }
  else { D.plan = plan; CB.refresh(); }
}

export async function editSel(A, f, val) {
  const s = D.sel;
  if (!s || !game.user.isGM) return;
  const list = { sector: A.sectors, subsector: A.subsectors, zone: A.zones, route: A.routes, label: A.labels, world: A.worlds }[s.kind];
  const obj = list?.find(x => x.id === s.id);
  if (!obj) return;
  const oldName = obj.name;
  pushEditUndo(A);
  const prevKind = s.kind === "zone" ? obj.kind : "";
  const nextVal = (s.kind === "subsector" && f === "name") ? String(val || "").trim() : val;
  obj[f] = nextVal;
  if (s.kind === "zone" && f === "kind") {
    obj.variant = "";
    const oldKd = ZONE_KINDS[prevKind];
    const newKd = ZONE_KINDS[nextVal];
    if (newKd && (!obj.color || (oldKd && obj.color.toLowerCase() === oldKd.color.toLowerCase()))) {
      obj.color = newKd.color;
    }
  }
  await saveAtlas(A);
  if (s.kind === "subsector" && f === "name") {
    const oldTrim = String(oldName || "").trim();
    if (oldTrim && nextVal && oldTrim !== nextVal) {
      const regions = [...new Set(
        (game.settings.get(NS, "regions") || [])
          .map(r => {
            const rt = String(r || "").trim();
            return rt === oldTrim ? nextVal : rt;
          })
          .filter(Boolean)
      )].sort((a, b) => a.localeCompare(b, "ru"));
      if (!regions.includes(nextVal)) regions.push(nextVal);
      regions.sort((a, b) => a.localeCompare(b, "ru"));
      await game.settings.set(NS, "regions", regions);
      const ups = game.actors
        .filter(a => a.type === "starSystem" && String(a.system.region || "").trim() === oldTrim)
        .map(a => ({ _id: a.id, "system.region": nextVal }));
      if (ups.length) await Actor.updateDocuments(ups);
    } else if (oldTrim && !nextVal) {
      await pruneRegionsIfUnused([oldTrim], rawEnvelope());
    }
  }
}

export async function deleteSel(A) {
  const s = D.sel;
  if (!s || !game.user.isGM) return;
  const KEYS = { sector: "sectors", subsector: "subsectors", zone: "zones", route: "routes", label: "labels", world: "worlds" };
  let deletedSubName = "";
  if (s.kind === "sector" || s.kind === "subsector") {
    const obj = A[KEYS[s.kind]].find(x => x.id === s.id);
    if (s.kind === "subsector") deletedSubName = String(obj?.name || "").trim();
    const ok = await confirmDeleteContour(s.kind, obj?.name || "");
    if (!ok) return;
  }
  pushEditUndo(A);
  if (s.kind === "system") { delete A.pos[s.id]; A.routes = A.routes.filter(r => r.a !== s.id && r.b !== s.id); }
  else if (KEYS[s.kind]) {
    A[KEYS[s.kind]] = A[KEYS[s.kind]].filter(x => x.id !== s.id);
    if (s.kind === "world") A.routes = A.routes.filter(r => r.a !== s.id && r.b !== s.id);
  }
  D.sel = null; D.editShape = null;
  await saveAtlas(A);
  if (deletedSubName) {
    await pruneRegionsIfUnused([deletedSubName], rawEnvelope());
  }
}

export async function onMapClick(p, t) {
  const tool = editing() ? D.tool : "select";
  if (tool === "select") {
    if (!editing() && D.ruler && t?.k === "system") {
      if (!D.rulerFrom || D.rulerTo) { D.rulerFrom = t.id; D.rulerTo = null; }
      else if (D.rulerFrom !== t.id) D.rulerTo = t.id;
      CB.refresh();
      return;
    }
    if (!editing() && t?.k === "ship") { pickShip(t.id); return; }
    if (!editing() && t?.k === "system") {
      if (D.course) { await setCourse(D.course, t.id, false); return; }
      D.inspCollapsed = false;
      select("system", t.id);
      return;
    }
    if (!t || t.k === "vtx" || t.k === "mid" || t.k === "move-shape"
      || t.k === "label-curve" || t.k === "label-rot" || t.k === "label-move") {
      if (!t) select(null);
      return;
    }
    select(t.k, t.id);
    return;
  }
  if (["sector", "subsector", "zone"].includes(tool)) {
    if ((D.drawMode || "brush") !== "poly") return;
    if (t && (t.k === "vtx" || t.k === "mid" || t.k === "move-shape")) return;
    const mapSvg = document.querySelector(`#${EL_ID} .sx-map`);
    const stageW = mapSvg?.clientWidth || document.querySelector(`#${EL_ID} .sx-holo-stage`)?.clientWidth || 1000;
    const k = D.view.w / stageW;
    if (D.pts.length >= 3 && dist(p, D.pts[0]) < 16 * k) { await finishPolygon(); return; }
    D.pts.push([Math.round(p[0]), Math.round(p[1])]);
    drawDraft(mapSvg);
    const hEl = document.querySelector(`#${EL_ID} .sx-hint`);
    if (hEl) hEl.innerHTML = toolHint();
    return;
  }
  const A = atlas();
  if (tool === "route") {
    if (t?.k !== "system") return;
    if (!D.routeFrom) { D.routeFrom = t.id; CB.refresh(); return; }
    if (D.routeFrom === t.id) return;
    const a = D.routeFrom, b = t.id;
    D.routeFrom = null; D.cursor = null;
    if (!A.routes.some(r => (r.a === a && r.b === b) || (r.a === b && r.b === a))) {
      pushEditUndo(A);
      const id = rid();
      A.routes.push({ id, a, b, kind: D.routeKind || "stable", note: "" });
      D.sel = { kind: "route", id };
      D.itab.route = "edit";
      await saveAtlas(A);
    } else CB.refresh();
    return;
  }
  if (tool === "label") {
    const text = await promptMapLabel();
    if (!text) return;
    pushEditUndo(A);
    const id = rid();
    A.labels.push({ id, text, x: Math.round(p[0]), y: Math.round(p[1]), size: 22 });
    D.sel = { kind: "label", id }; D.itab.label = "edit";
    await saveAtlas(A);
    return;
  }
  if (tool === "system") {
    if (D.placing) {
      pushEditUndo(A);
      const id = D.placing;
      A.pos[id] = [Math.round(p[0]), Math.round(p[1])];
      D.sel = { kind: "system", id }; D.placing = null;
      await saveAtlas(A);
      await assignRegions(A, id);
      return;
    }
    const name = await promptNewSystem();
    if (!name) return;
    const actor = await Actor.create({ name, type: "starSystem", img: "icons/svg/sun.svg", system: { sector: activeAtlasName() || "" } });
    if (!actor) return;
    pushEditUndo(A);
    A.pos[actor.id] = [Math.round(p[0]), Math.round(p[1])];
    D.sel = { kind: "system", id: actor.id };
    await saveAtlas(A);
    await assignRegions(A, actor.id);
    actor.sheet.render(true);
    return;
  }
  if (tool === "erase") {
    if (!t || t.k === "vtx" || t.k === "mid" || t.k === "move-shape") return;
    D.sel = { kind: t.k, id: t.id };
    await deleteSel(A);
  }
}

export async function doSearch(q) {
  D.search = q || "";
  const lq = D.search.trim().toLowerCase();
  if (!lq) { CB.refresh(); return; }
  const isGM = isGmView();
  const canSee = a => isActorVisibleInCurrentView(a, CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER);
  const candidates = game.actors.filter(a => a.type === "starSystem" && canSee(a));
  const curRaw = atlasRaw();
  const env = rawEnvelope();

  const findSystemMatch = (list) => {
    const inCur = list.find(a => curRaw?.pos?.[a.id]);
    if (inCur) return { actor: inCur, atlasId: null };
    for (const a of list) {
      const foundId = findAtlasIdForSystem(env, a.id, { isGM });
      if (foundId) return { actor: a, atlasId: foundId };
    }
    return null;
  };

  const exactSys = candidates.filter(a => a.name.toLowerCase() === lq);
  const partialSys = candidates.filter(a => a.name.toLowerCase().includes(lq) && !exactSys.includes(a));

  const sysEntries = candidates.map(a => ({ id: a.id, name: a.name, actor: a, region: a.system?.region || "", prot: !!a.system?.inProtectorate, pos: curRaw?.pos?.[a.id] || null }));
  const allBodies = collectLocalObjectEntries(sysEntries, { isGM, includeUnplaced: true });
  const exactBodies = allBodies.filter(b => b.name.toLowerCase() === lq);
  const partialBodies = allBodies.filter(b => !exactBodies.includes(b) && b.q.includes(lq));

  const findBodyMatch = (list) => {
    const inCur = list.find(b => curRaw?.pos?.[b.sysId]);
    if (inCur) return { entry: inCur, atlasId: null };
    for (const b of list) {
      const foundId = findAtlasIdForSystem(env, b.sysId, { isGM });
      if (foundId) return { entry: b, atlasId: foundId };
    }
    return null;
  };

  // Приоритет: точная система → точный локальный объект (станция/планета) → частичная система → частичный объект
  const hitSys = findSystemMatch(exactSys);
  const hitBodyExact = !hitSys ? findBodyMatch(exactBodies) : null;
  const hitSysPartial = (!hitSys && !hitBodyExact) ? findSystemMatch(partialSys) : null;
  const hitBodyPartial = (!hitSys && !hitBodyExact && !hitSysPartial) ? findBodyMatch(partialBodies) : null;

  const sysHit = hitSys || hitSysPartial;
  const bodyHit = hitBodyExact || hitBodyPartial;

  if (sysHit) {
    if (sysHit.atlasId && sysHit.atlasId !== activeAtlasId()) setActiveAtlas(sysHit.atlasId);
    const p = atlasRaw()?.pos?.[sysHit.actor.id];
    if (p) {
      if (D.layer === "system") { D.layer = "sector"; D.body = null; }
      D.sel = { kind: "system", id: sysHit.actor.id };
      centerOn(p, 600);
    }
    CB.refresh();
    return;
  }

  if (bodyHit) {
    const { entry, atlasId } = bodyHit;
    if (atlasId && atlasId !== activeAtlasId()) setActiveAtlas(atlasId);
    D.inspCollapsed = false;
    if (D.layer !== "system" || D.sysId !== entry.sysId) {
      await enterSystem(entry.sysId, { animate: false });
    }
    D.body = entry.id;
    D.sel = { kind: "system", id: entry.sysId };
    CB.refresh();
    if (isHololithMode()) setTimeout(() => system3DFocusBody(entry.id, 520), 90);
    return;
  }

  CB.refresh();
}
