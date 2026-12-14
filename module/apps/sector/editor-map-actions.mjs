// module/apps/sector/editor-map-actions.mjs
// Операции выделения, полигонов, курса флота, кликов по карте, правок объектов и поиска систем.

import { canCommand, planCourse } from "../sector-fleet.mjs";
import {
  NS, EL_ID, PALETTE, D, RT, CB, editing, atlas, atlasRaw, rawEnvelope, saveAtlas, rid,
  activeAtlasId, activeAtlasMeta, activeAtlasName, setActiveAtlas, findAtlasIdForSystem
} from "./state-storage.mjs";
import { dist, inPoly } from "./geometry.mjs";
import { assignRegions } from "./systems-ctx.mjs";
import { centerOn, enterSystem, drawDraft, toolHint } from "./map-render.mjs";
import {
  promptRegion, promptMapLabel, promptNewSystem, confirmDeleteContour
} from "./editor-dialogs.mjs";

export function select(kind, id) {
  if (kind && (D.sel?.kind !== kind || D.sel?.id !== id)) {
    D.itab[kind === "subsector" || kind === "sector" ? "region" : kind] = editing() ? "edit" : "main";
  }
  D.sel = kind ? { kind, id } : null;
  if (!kind || D.editShape?.id !== id) D.editShape = null;
  CB.refresh();
}

export async function finishPolygon() {
  const pts = D.pts.slice(), kind = D.tool;
  D.pts = []; D.cursor = null;
  if (pts.length < 3) { CB.refresh(); return; }
  const res = await promptRegion(kind, { defaultKind: D.zoneKind });
  if (!res) { CB.refresh(); return; }
  const A = atlas(), id = rid();
  let metaPatch = null;
  if (kind === "sector") {
    const meta = activeAtlasMeta();
    const name = res.name || meta.name || "Сектор";
    A.sectors.push({ id, name, poly: pts, desc: "" });
    if (A.sectors.length === 1) metaPatch = { name };
    if (meta.primary && !game.settings.get(NS, "defaultSector")) await game.settings.set(NS, "defaultSector", name);
  } else if (kind === "subsector") {
    const name = res.name || `Субсектор ${A.subsectors.length + 1}`;
    A.subsectors.push({ id, name, color: res.color || PALETTE[0], poly: pts, desc: "" });
    const regions = game.settings.get(NS, "regions") || [];
    if (!regions.includes(name)) await game.settings.set(NS, "regions", [...regions, name]);
  } else {
    const zObj = { id, name: res.name || "", kind: res.kind || D.zoneKind || "warpstorm", poly: pts, desc: "", gmOnly: !!res.gmOnly };
    if ((zObj.kind === "nebula" || zObj.kind === "xenos") && res.variant) zObj.variant = res.variant;
    A.zones.push(zObj);
  }
  D.sel = { kind, id }; D.tool = "select";
  await saveAtlas(A, { metaPatch });
  if (kind === "subsector") await assignRegions(A);
}

export function pickShip(id) {
  D.sel = { kind: "ship", id };
  if (RT.ctx?.fleetById?.[id]?.canMove) D.activeShip = id;
  CB.refresh();
}

/** Выбор в слое системы и в списках: корабль, иначе тело (вход в систему при нужде). */
export async function svActivate(target) {
  const shp = target.closest?.("[data-ship], [data-pick-ship]");
  if (shp && !shp.closest("[data-act]")) { pickShip(shp.dataset.ship || shp.dataset.pickShip); return true; }
  const svb = target.closest?.(".sx-sysview [data-body], [data-sv-body]");
  if (!svb) return false;
  const sysId = svb.dataset.sys || D.sysId;
  if (D.layer !== "system" || D.sysId !== sysId) await enterSystem(sysId, { animate: false });
  const id = svb.dataset.body ?? svb.dataset.svBody;
  const b = game.actors.get(D.sysId)?.items.get(id);
  D.body = b ? id : null;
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
  obj[f] = val;
  if (s.kind === "zone" && f === "kind") obj.variant = "";
  await saveAtlas(A);
  if (s.kind === "subsector" && f === "name" && oldName && val && oldName !== val) {
    const regions = (game.settings.get(NS, "regions") || []).map(r => (r === oldName ? val : r));
    if (!regions.includes(val)) regions.push(val);
    await game.settings.set(NS, "regions", regions);
    const ups = game.actors.filter(a => a.type === "starSystem" && a.system.region === oldName).map(a => ({ _id: a.id, "system.region": val }));
    if (ups.length) await Actor.updateDocuments(ups);
  }
}

export async function deleteSel(A) {
  const s = D.sel;
  if (!s || !game.user.isGM) return;
  const KEYS = { sector: "sectors", subsector: "subsectors", zone: "zones", route: "routes", label: "labels", world: "worlds" };
  if (s.kind === "system") { delete A.pos[s.id]; A.routes = A.routes.filter(r => r.a !== s.id && r.b !== s.id); }
  else if (KEYS[s.kind]) {
    if (s.kind === "sector" || s.kind === "subsector") {
      const obj = A[KEYS[s.kind]].find(x => x.id === s.id);
      const ok = await confirmDeleteContour(s.kind, obj?.name || "");
      if (!ok) return;
    }
    A[KEYS[s.kind]] = A[KEYS[s.kind]].filter(x => x.id !== s.id);
    if (s.kind === "world") A.routes = A.routes.filter(r => r.a !== s.id && r.b !== s.id);
  }
  D.sel = null; D.editShape = null;
  await saveAtlas(A);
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
    if (!t || t.k === "vtx") { if (!t) select(null); return; }
    select(t.k, t.id);
    return;
  }
  if (["sector", "subsector", "zone"].includes(tool)) {
    const mapSvg = document.querySelector(`#${EL_ID} .sx-map`);
    const stageW = mapSvg?.clientWidth || document.querySelector(`#${EL_ID} .sx-holo-stage`)?.clientWidth || 1000;
    const k = D.view.w / stageW;
    if (D.pts.length >= 3 && dist(p, D.pts[0]) < 12 * k) { await finishPolygon(); return; }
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
      const id = rid();
      A.routes.push({ id, a, b, kind: D.routeKind || "stable", note: "" });
      D.sel = { kind: "route", id };
      await saveAtlas(A);
    } else CB.refresh();
    return;
  }
  if (tool === "label") {
    const text = await promptMapLabel();
    if (!text) return;
    const id = rid();
    A.labels.push({ id, text, x: Math.round(p[0]), y: Math.round(p[1]), size: 22 });
    D.sel = { kind: "label", id }; D.tool = "select";
    await saveAtlas(A);
    return;
  }
  if (tool === "system") {
    if (D.placing) {
      const id = D.placing;
      A.pos[id] = [Math.round(p[0]), Math.round(p[1])];
      D.sel = { kind: "system", id }; D.placing = null; D.tool = "select";
      await saveAtlas(A);
      await assignRegions(A, id);
      return;
    }
    const name = await promptNewSystem();
    if (!name) return;
    const actor = await Actor.create({ name, type: "starSystem", img: "icons/svg/sun.svg", system: { sector: activeAtlasName() || "" } });
    if (!actor) return;
    A.pos[actor.id] = [Math.round(p[0]), Math.round(p[1])];
    D.sel = { kind: "system", id: actor.id }; D.tool = "select";
    await saveAtlas(A);
    await assignRegions(A, actor.id);
    actor.sheet.render(true);
    return;
  }
  if (tool === "erase") {
    if (!t || t.k === "vtx") return;
    D.sel = { kind: t.k, id: t.id };
    await deleteSel(A);
  }
}

export function doSearch(q) {
  D.search = q || "";
  const lq = D.search.trim().toLowerCase();
  if (!lq) { CB.refresh(); return; }
  const isGM = !!game.user.isGM;
  const canSee = a => isGM || a.testUserPermission(game.user, "OBSERVER");
  const candidates = game.actors.filter(a => a.type === "starSystem" && canSee(a));
  const exact = candidates.filter(a => a.name.toLowerCase() === lq);
  const partial = candidates.filter(a => a.name.toLowerCase().includes(lq) && !exact.includes(a));
  const ordered = [...exact, ...partial];
  const curRaw = atlasRaw();
  let target = ordered.find(a => curRaw?.pos?.[a.id]) || null;
  let targetAtlasId = null;
  if (!target) {
    const env = rawEnvelope();
    for (const a of ordered) {
      const foundId = findAtlasIdForSystem(env, a.id, { isGM });
      if (foundId) { target = a; targetAtlasId = foundId; break; }
    }
  }
  if (target) {
    if (targetAtlasId && targetAtlasId !== activeAtlasId()) setActiveAtlas(targetAtlasId);
    const p = atlasRaw()?.pos?.[target.id];
    if (p) {
      if (D.layer === "system") { D.layer = "sector"; D.body = null; }
      D.sel = { kind: "system", id: target.id };
      centerOn(p, 600);
    }
  }
  CB.refresh();
}
