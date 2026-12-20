// module/apps/sector/editor-wire/pointer-svg-drag.mjs
// Общие вспомогательные функции перетаскивания, SVG-драг/коммит карты и завершение клика/перетаскивания 2D вида системы.

import { esc } from "../../../helpers/html.mjs";
import { moveShipFree } from "../../sector-fleet.mjs";
import { D, RT, CB, editing, atlas, atlasRaw, saveAtlas, findShape } from "../state-storage.mjs";
import { ptsAttr, dist, smoothPath } from "../geometry.mjs";
import { assignRegions, fleetRequest } from "../systems-ctx.mjs";
import { svgScale, svgPoint, setView, scheduleMap, applyCam, wakeSystem2DPings, drawDraft } from "../map-render.mjs";
import { emitSystemPing } from "../holo-pings.mjs";
import { playAuspexPing } from "../holo-audio.mjs";
import { svActivate, onMapClick, pushEditUndo } from "../editor-map-actions.mjs";
import { clampLabelCurve, clampLabelAngle, isAtlasLabelLocked, canDragAtlasLabel } from "../overlay2d/primitives.mjs";
import { handleSystemCanvasClick } from "../system-editor.mjs";
import { layoutSystem } from "../system-layout.mjs";
import { CX, CY } from "../system-look.mjs";

export function parseTranslate(str) {
  const m = String(str || "").match(/translate\(\s*([-\d.]+)[,\s]+([-\d.]+)/);
  return m ? [Number(m[1]) || 0, Number(m[2]) || 0] : [0, 0];
}

export function findSnapSystem(p, radius) {
  const list = RT.ctx?.systems;
  if (!list?.length) return null;
  let best = null, bd = radius;
  for (const s of list) {
    if (!s.pos) continue;
    const d = dist(s.pos, p);
    if (d < bd) { bd = d; best = s; }
  }
  return best;
}

/** Быстрый пересчёт координат мыши в координаты viewBox без getScreenCTM() reflow. */
export function fastSvgPoint(svg, clientX, clientY, rect) {
  const v = D.view;
  const rw = rect.width || 1000, rh = rect.height || 600;
  const scale = Math.max(v.w / rw, v.h / rh);
  const drawnW = v.w / scale, drawnH = v.h / scale;
  const ox = (rw - drawnW) * 0.5, oy = (rh - drawnH) * 0.5;
  return [v.x + (clientX - rect.left - ox) * scale, v.y + (clientY - rect.top - oy) * scale];
}

export function clearShipDragFx(el, st, svg = st.svgOf()) {
  if (st.shipSnapEl) { st.shipSnapEl.classList.remove("drop-target"); st.shipSnapEl = null; }
  st.shipDragCardKey = "";
  svg?.querySelectorAll(".sx-sys.drop-target").forEach(n => n.classList.remove("drop-target"));
  svg?.querySelectorAll(".sx-drag-line").forEach(n => n.remove());
  svg?.querySelectorAll(".sx-tether").forEach(n => { n.style.opacity = ""; });
  el.querySelector(".sx-hovercard")?.classList.remove("on");
}

export function clearCoursePreview(svg) {
  svg?.querySelectorAll(".sx-course-preview").forEach(n => n.remove());
}

export function drawCoursePreview(svg, preview) {
  clearCoursePreview(svg);
  const editLayer = svg?.querySelector(".sx-l-edit");
  const nodes = RT.ctx?.nodes;
  if (!editLayer || !nodes || !preview?.legs?.length) return;
  const pts = [];
  for (const [idx, leg] of preview.legs.entries()) {
    const pa = nodes[leg.a]?.pos, pb = nodes[leg.b]?.pos;
    if (idx === 0 && pa) pts.push(`${pa[0].toFixed(1)},${pa[1].toFixed(1)}`);
    if (pb) pts.push(`${pb[0].toFixed(1)},${pb[1].toFixed(1)}`);
  }
  if (pts.length < 2) return;
  const pl = document.createElementNS("http://www.w3.org/2000/svg", "polyline");
  pl.setAttribute("class", "sx-course-preview");
  pl.setAttribute("points", pts.join(" "));
  editLayer.appendChild(pl);
}

export function startSvgPointerDown(el, svg, ev) {
  const p = svgPoint(svg, ev);
  const tgt = ev.target.closest("[data-k]");
  const lblWrap = ev.target.closest("[data-label-drag='1']");
  const rawA = atlasRaw();
  let origPos = null;
  let shipBase = null;
  let svgLabelMeta = null;
  if (tgt?.dataset.k === "system") origPos = rawA?.pos?.[tgt.dataset.id] ? [...rawA.pos[tgt.dataset.id]] : null;
  else if (tgt?.dataset.k === "label-curve" || tgt?.dataset.k === "label-rot" || tgt?.dataset.k === "label-move") {
    svgLabelMeta = {
      kind: tgt.dataset.lk || "",
      id: tgt.dataset.id || "",
      x: Number(tgt.dataset.lx) || 0,
      y: Number(tgt.dataset.ly) || 0,
      w: Number(tgt.dataset.lw) || 120,
      curve: Number(tgt.dataset.lcurve) || 0,
      angle: Number(tgt.dataset.langle) || 0
    };
    origPos = [svgLabelMeta.x, svgLabelMeta.y];
  } else if (lblWrap) {
    svgLabelMeta = {
      kind: lblWrap.dataset.lk || tgt?.dataset.k || "",
      id: lblWrap.dataset.id || tgt?.dataset.id || "",
      x: Number(lblWrap.dataset.lx) || 0,
      y: Number(lblWrap.dataset.ly) || 0,
      w: Number(lblWrap.dataset.lw) || 120,
      curve: Number(lblWrap.dataset.lcurve) || 0,
      angle: Number(lblWrap.dataset.langle) || 0
    };
    origPos = [svgLabelMeta.x, svgLabelMeta.y];
  } else if (tgt?.dataset.k === "label") {
    const lb = (rawA?.labels || []).find(x => x.id === tgt.dataset.id);
    if (lb) origPos = [lb.x, lb.y];
  } else if (tgt?.dataset.k === "ship") {
    shipBase = parseTranslate(tgt.getAttribute("transform"));
  }
  const wrapEl = el.querySelector(".sx-mapwrap");
  D.drag = {
    start: [ev.clientX, ev.clientY], p0: p, origPos, shipBase, svgLabelMeta, moved: false,
    wrapRect: wrapEl?.getBoundingClientRect() || null,
    tgt: tgt ? { k: tgt.dataset.k, id: tgt.dataset.id, i: Number(tgt.dataset.i), lk: tgt.dataset.lk || "" } : null,
    view0: { ...D.view }, kk: svgScale(svg, D.view), mode: "pan",
    shipEl: tgt?.dataset.k === "ship" ? tgt : null,
    shipBaseAttr: tgt?.dataset.k === "ship" ? (tgt.getAttribute("transform") || "") : ""
  };
  const canDragShip = tgt?.dataset.k === "ship" && (!editing() || D.tool === "select")
    && (game.user.isGM || !!RT.ctx?.fleetById?.[tgt.dataset.id]?.canMove);
  if (canDragShip) {
    D.drag.mode = "ship";
  } else if (editing() && D.tool === "select" && tgt?.dataset.k === "label-curve" && canDragAtlasLabel(rawA, D.sel, svgLabelMeta?.kind, svgLabelMeta?.id)) {
    D.drag.mode = "svg-label-curve";
  } else if (editing() && D.tool === "select" && tgt?.dataset.k === "label-rot" && canDragAtlasLabel(rawA, D.sel, svgLabelMeta?.kind, svgLabelMeta?.id)) {
    D.drag.mode = "svg-label-rot";
  } else if (editing() && D.tool === "select" && tgt?.dataset.k === "label-move" && canDragAtlasLabel(rawA, D.sel, svgLabelMeta?.kind, svgLabelMeta?.id)) {
    D.drag.mode = "svg-area-label";
  } else if (editing() && D.editShape && tgt?.dataset.k === "vtx") {
    D.drag.mode = "vtx";
  } else if (editing() && D.tool === "select") {
    if (tgt?.dataset.k === "system") D.drag.mode = "sys";
    else if (lblWrap && svgLabelMeta?.kind && canDragAtlasLabel(rawA, D.sel, svgLabelMeta.kind, svgLabelMeta.id)) D.drag.mode = "svg-area-label";
    else if (tgt?.dataset.k === "label" && canDragAtlasLabel(rawA, D.sel, "label", tgt.dataset.id)) D.drag.mode = "label";
  }
  svg.setPointerCapture(ev.pointerId);
}

export function applySvgEntityDragFrame(el, st) {
  st.dragRaf = 0;
  const ev = st.dragEv, svg = st.dragSvg;
  st.dragEv = null;
  st.dragSvg = null;
  if (!ev || !svg) return;
  if (!D.drag) {
    if (editing() && (D.pts.length || D.routeFrom)) {
      D.cursor = svgPoint(svg, ev);
      drawDraft(svg);
    }
    return;
  }
  const m = D.drag.mode, t = D.drag.tgt;
  const p = svgPoint(svg, ev);
  if (m === "ship") {
    const g = D.drag.shipEl || svg.querySelector(`.sx-ship[data-id="${t.id}"]`);
    const [bx, by] = D.drag.shipBase || [0, 0];
    const nx = bx + (p[0] - D.drag.p0[0]), ny = by + (p[1] - D.drag.p0[1]);
    if (g) {
      g.classList.add("dragging");
      g.setAttribute("transform", `translate(${nx.toFixed(1)} ${ny.toFixed(1)})`);
    }
    if (!D.drag._tethersDimmed) {
      D.drag._tethersDimmed = true;
      svg.querySelectorAll(".sx-tether").forEach(ln => { ln.style.opacity = "0.18"; });
    }
    const snapR = Math.max(44, 48 * svgScale(svg));
    const snap = findSnapSystem(p, snapR);
    const nextSnapEl = snap ? svg.querySelector(`.sx-sys[data-id="${snap.id}"]`) : null;
    if (st.shipSnapEl !== nextSnapEl) {
      st.shipSnapEl?.classList.remove("drop-target");
      nextSnapEl?.classList.add("drop-target");
      st.shipSnapEl = nextSnapEl;
    }
    const editLayer = svg.querySelector(".sx-l-edit");
    const curSysPos = RT.ctx?.nodes?.[RT.ctx?.fleetById?.[t.id]?.sys]?.pos || [bx, by];
    if (editLayer) {
      let ln = editLayer.querySelector(".sx-drag-line");
      if (!ln) {
        ln = document.createElementNS("http://www.w3.org/2000/svg", "line");
        ln.setAttribute("class", "sx-drag-line");
        editLayer.appendChild(ln);
      }
      const tx = snap ? snap.pos[0] : nx, ty = snap ? snap.pos[1] : ny;
      ln.setAttribute("x1", curSysPos[0].toFixed(1));
      ln.setAttribute("y1", curSysPos[1].toFixed(1));
      ln.setAttribute("x2", tx.toFixed(1));
      ln.setAttribute("y2", ty.toFixed(1));
    }
    const wrap = el.querySelector(".sx-mapwrap"), card = el.querySelector(".sx-hovercard");
    const dragShip = RT.ctx?.fleetById?.[t.id];
    if (card && wrap && dragShip) {
      if (snap && (snap.id !== dragShip.sys || dragShip.inWarp)) {
        const sk = `${dragShip.id}:${snap.id}`;
        if (st.shipDragCardKey !== sk) {
          st.shipDragCardKey = sk;
          card.className = "sv-hover sx-hovercard on";
          card.innerHTML = `<b>${esc(dragShip.name)} → ${esc(snap.name)}</b><i class="hc-hint">отпустите — переместить без проверки</i>`;
          st.shipDragCardW = card.offsetWidth || 210;
          st.shipDragCardH = card.offsetHeight || 52;
        }
        const r = D.drag.wrapRect || wrap.getBoundingClientRect();
        card.style.left = `${Math.min(ev.clientX - r.left + 16, r.width - st.shipDragCardW - 8)}px`;
        card.style.top = `${Math.min(ev.clientY - r.top + 14, r.height - st.shipDragCardH - 8)}px`;
      } else if (st.shipDragCardKey) {
        st.shipDragCardKey = "";
        card.classList.remove("on");
      }
    }
  } else if (m === "sys") {
    const o = D.drag.p0, tr = `translate(${p[0] - o[0]} ${p[1] - o[1]})`;
    svg.querySelector(`.sx-sys[data-id="${t.id}"]`)?.setAttribute("transform", tr);
    svg.querySelector(`.sx-sys-name[data-for="${t.id}"]`)?.setAttribute("transform", tr);
    if (!D.drag._routesDimmed) {
      D.drag._routesDimmed = true;
      svg.querySelectorAll(".sx-route").forEach(r => { r.style.opacity = ".25"; });
    }
  } else if (m === "label") {
    const g = svg.querySelector(`.sx-label[data-id="${t.id}"]`);
    const nx = D.drag.origPos ? D.drag.origPos[0] + (p[0] - D.drag.p0[0]) : p[0];
    const ny = D.drag.origPos ? D.drag.origPos[1] + (p[1] - D.drag.p0[1]) : p[1];
    g?.setAttribute("x", nx); g?.setAttribute("y", ny);
  } else if (m === "svg-area-label" && D.drag.svgLabelMeta) {
    const lm = D.drag.svgLabelMeta;
    const nx = D.drag.origPos ? D.drag.origPos[0] + (p[0] - D.drag.p0[0]) : p[0];
    const ny = D.drag.origPos ? D.drag.origPos[1] + (p[1] - D.drag.p0[1]) : p[1];
    const g = svg.querySelector(`.sx-lbl-wrap[data-lk="${lm.kind}"][data-id="${lm.id}"]`);
    if (g) g.setAttribute("transform", `translate(${nx.toFixed(1)} ${ny.toFixed(1)})${Math.abs(lm.angle) >= 0.2 ? ` rotate(${lm.angle.toFixed(1)})` : ""}`);
    const h = svg.querySelector(".sx-lbl-handles");
    if (h) h.setAttribute("transform", `translate(${(nx - lm.x).toFixed(1)} ${(ny - lm.y).toFixed(1)})`);
  } else if (m === "svg-label-curve" && D.drag.svgLabelMeta) {
    const lm = D.drag.svgLabelMeta;
    const rad = (lm.angle || 0) * Math.PI / 180;
    const dx = (p[0] - D.drag.p0[0]) / Math.max(0.05, D.drag.kk || 1);
    const dy = (p[1] - D.drag.p0[1]) / Math.max(0.05, D.drag.kk || 1);
    const deltaUp = dx * Math.sin(rad) - dy * Math.cos(rad);
    const nextCurve = clampLabelCurve(lm.curve + deltaUp * 1.15, true);
    D.drag.liveCurve = nextCurve;
    const arcId = `sx-larc-${lm.kind}-${String(lm.id).replace(/[^a-zA-Z0-9_-]/g, "")}`;
    const arcPath = svg.querySelector(`#${arcId}`);
    const kScale = Math.max(0.05, D.drag.kk || 1);
    const halfW = Math.max(24 * kScale, lm.w * 0.5);
    const sc = nextCurve * kScale;
    const absL = Math.max(0.5, Math.min(Math.abs(sc), halfW * 0.82));
    const Rarc = (halfW * halfW) / (2 * absL) + absL * 0.5;
    const endY = sc >= 0 ? absL : -absL;
    const dArc = `M${(-halfW).toFixed(1)} ${endY.toFixed(1)} A${Rarc.toFixed(1)} ${Rarc.toFixed(1)} 0 0 ${sc >= 0 ? 1 : 0} ${halfW.toFixed(1)} ${endY.toFixed(1)}`;
    if (arcPath) arcPath.setAttribute("d", dArc);
    const editLayer = svg.querySelector(".sx-l-edit");
    if (editLayer) {
      let pv = editLayer.querySelector(".sx-lbl-live-arc");
      if (!pv) {
        pv = document.createElementNS("http://www.w3.org/2000/svg", "path");
        pv.setAttribute("class", "sx-lbl-guide sx-lbl-live-arc");
        pv.setAttribute("fill", "none");
        editLayer.appendChild(pv);
      }
      pv.setAttribute("transform", `translate(${lm.x.toFixed(1)} ${lm.y.toFixed(1)})${Math.abs(lm.angle) >= 0.2 ? ` rotate(${lm.angle.toFixed(1)})` : ""}`);
      pv.setAttribute("d", dArc);
    }
    const handle = svg.querySelector(".sx-lbl-curve");
    if (handle) handle.setAttribute("transform", `translate(${(p[0] - D.drag.p0[0]).toFixed(1)} ${(p[1] - D.drag.p0[1]).toFixed(1)})`);
  } else if (m === "svg-label-rot" && D.drag.svgLabelMeta) {
    const lm = D.drag.svgLabelMeta;
    const nextAngle = clampLabelAngle(Math.atan2(p[1] - lm.y, p[0] - lm.x) * 180 / Math.PI, true);
    D.drag.liveAngle = nextAngle;
    const g = svg.querySelector(`.sx-lbl-wrap[data-lk="${lm.kind}"][data-id="${lm.id}"]`);
    if (g) g.setAttribute("transform", `translate(${lm.x.toFixed(1)} ${lm.y.toFixed(1)}) rotate(${nextAngle.toFixed(1)})`);
  } else if (m === "vtx" && D.editShape) {
    const c = svg.querySelectorAll(".sx-vtx")[t.i];
    c?.setAttribute("cx", p[0]); c?.setAttribute("cy", p[1]);
    const shp = svg.querySelector(`[data-k="${D.editShape.kind}"][data-id="${D.editShape.id}"]`);
    if (shp) {
      const pts = [...svg.querySelectorAll(".sx-vtx")].map(vv => [Number(vv.getAttribute("cx")), Number(vv.getAttribute("cy"))]);
      shp.querySelectorAll("polygon").forEach(pg => pg.setAttribute("points", ptsAttr(pts)));
      const dPath = smoothPath(pts);
      shp.querySelectorAll("path:not([data-deco])").forEach(pa => pa.setAttribute("d", dPath));
      shp.querySelectorAll("[data-deco]").forEach(pa => { pa.style.display = "none"; });
    }
  }
}

export async function commitSysViewPointerUp(ev, st) {
  if (st.svRaf) {
    cancelAnimationFrame(st.svRaf);
    st.svRaf = 0;
    const host = st.sysViewOf();
    if (host) applyCam(host);
  }
  const d = RT.svDrag;
  RT.svDrag = null;
  if (!RT.svMoved) {
    if (d.shift && D.layer === "system" && (!editing() || !D.sysTool || D.sysTool === "select")) {
      const actor = game.actors.get(D.sysId);
      const host = st.sysViewOf();
      if (actor && host && RT.svCam) {
        const r = host.getBoundingClientRect();
        const wx = (ev.clientX - r.left - RT.svCam.x) / RT.svCam.s - CX;
        const wz = (ev.clientY - r.top - RT.svCam.y) / RT.svCam.s - CY;
        const bodyEl = d.tgt?.closest?.("[data-body]");
        const shipEl = !bodyEl ? d.tgt?.closest?.("[data-ship]") : null;
        const zoneEl = !bodyEl && !shipEl ? d.tgt?.closest?.("[data-syszone]") : null;
        const mvEl = !bodyEl && !shipEl && !zoneEl ? d.tgt?.closest?.(".sv-mv") : null;
        let targetKind = "", targetId = "", label = "";
        if (bodyEl) {
          const b = actor.items.get(bodyEl.dataset.body);
          targetKind = "body";
          targetId = bodyEl.dataset.body || "";
          const isMaskedSig = Boolean(b?.system?.signal && !b?.system?.scouted);
          label = isMaskedSig ? "Неопознанный сигнал" : (b?.name || bodyEl.dataset.hn || "");
        } else if (shipEl) {
          targetKind = "ship";
          targetId = shipEl.dataset.ship || "";
          label = shipEl.dataset.hn || "";
        } else if (zoneEl) {
          const z = (actor.system?.systemZones || []).find(item => item?.id === zoneEl.dataset.syszone);
          if (z && !z.hidden) {
            targetKind = "zone";
            targetId = z.id;
            label = z.name || zoneEl.dataset.hn || "";
          }
        } else if (mvEl) {
          label = "Точка Мандевилля";
        }
        const pingCol = (typeof game !== "undefined" && (game.user?.color?.css || game.user?.color)) || "#f0c86e";
        emitSystemPing(actor.id, wx, wz, {
          targetKind,
          targetId,
          label,
          color: typeof pingCol === "string" ? pingCol : "#f0c86e",
          atlasId: RT.ctx?.atlasId || ""
        });
        playAuspexPing();
        wakeSystem2DPings(host);
        RT.svMoved = false;
        return;
      }
    }
    if (editing() && D.layer === "system" && D.sysTool && D.sysTool !== "select") {
      const actor = game.actors.get(D.sysId);
      const host = st.sysViewOf();
      if (actor && host && RT.svCam) {
        const r = host.getBoundingClientRect();
        const wx = (ev.clientX - r.left - RT.svCam.x) / RT.svCam.s - CX;
        const wz = (ev.clientY - r.top - RT.svCam.y) / RT.svCam.s - CY;
        const bodyEl = d.tgt?.closest?.("[data-body]");
        const hitBody = bodyEl ? (actor.items.get(bodyEl.dataset.body) || null) : null;
        const zoneEl = !hitBody ? d.tgt?.closest?.("[data-syszone]") : null;
        const lay = layoutSystem(actor, !!game.user?.isGM);
        const hitZone = zoneEl ? (lay.systemZones || []).find(z => z.id === zoneEl.dataset.syszone) || null : null;
        await handleSystemCanvasClick(actor, lay, { hitBody, hitZone, worldX: wx, worldZ: wz });
        RT.svMoved = false;
        return;
      }
    }
    await svActivate(d.tgt);
  }
  RT.svMoved = false;
}

export async function commitSvgPointerUp(el, svg, ev, st) {
  if (st.dragRaf) { cancelAnimationFrame(st.dragRaf); st.dragRaf = 0; }
  st.dragEv = null;
  st.dragSvg = null;
  const drag = D.drag;
  D.drag = null;
  if (st.panRaf) { cancelAnimationFrame(st.panRaf); st.panRaf = 0; }
  if (st.panNext) { setView(st.panNext, false); st.panNext = null; }
  const p = svgPoint(svg, ev);
  const t = drag.tgt;
  if (drag.moved) {
    if (drag.mode === "pan") {
      // При чистом панорамировании масштаб (D.view.w) не меняется — полная перестройка SVG не нужна.
      if (Math.abs(D.view.w - (RT.lastRenderW || D.view.w)) > 1) scheduleMap();
      return;
    }
    if (drag.mode === "ship") {
      drag.shipEl?.classList.remove("dragging");
      clearShipDragFx(el, st, svg);
      const snapR = Math.max(54, 58 * svgScale(svg));
      const snap = findSnapSystem(p, snapR);
      const shipEntry = RT.ctx?.fleetById?.[t.id];
      if (snap && (snap.id !== shipEntry?.sys || shipEntry?.inWarp)) {
        D.plan = null; D.course = null;
        D.sel = { kind: "ship", id: t.id };
        if (game.user.isGM) {
          await moveShipFree({ A: atlas(), nodes: RT.ctx.nodes, saveAtlas }, t.id, snap.id);
        } else {
          if (!game.users?.activeGM) {
            drag.shipEl?.setAttribute("transform", drag.shipBaseAttr || "");
            ui.notifications?.warn("Мастер вне сети — перемещение корабля требует активного Мастера.");
            return;
          }
          try {
            await fleetRequest("freeMove", { ship: t.id, to: snap.id });
            ui.notifications?.info(`Корабль направлен в «${snap.name}» (без проверки).`);
            CB.refresh();
          } catch (err) {
            drag.shipEl?.setAttribute("transform", drag.shipBaseAttr || "");
            console.error("warhammer-dbc | fleetRequest freeMove drag:", err);
            ui.notifications?.error("Не удалось переместить корабль.");
          }
        }
      } else {
        drag.shipEl?.setAttribute("transform", drag.shipBaseAttr || "");
      }
      return;
    }
    if (!editing()) return;
    const A = atlas();
    if (drag.mode === "sys") {
      const nx = drag.origPos ? drag.origPos[0] + (p[0] - drag.p0[0]) : p[0];
      const ny = drag.origPos ? drag.origPos[1] + (p[1] - drag.p0[1]) : p[1];
      A.pos[t.id] = [Math.round(nx), Math.round(ny)];
      await saveAtlas(A);
      await assignRegions(A, t.id);
    } else if (drag.mode === "label") {
      const l = A.labels.find(x => x.id === t.id);
      if (l && !l.labelLocked) {
        pushEditUndo(A);
        l.x = Math.round(drag.origPos ? drag.origPos[0] + (p[0] - drag.p0[0]) : p[0]);
        l.y = Math.round(drag.origPos ? drag.origPos[1] + (p[1] - drag.p0[1]) : p[1]);
        await saveAtlas(A);
      }
    } else if (drag.mode === "svg-area-label" && drag.svgLabelMeta) {
      const lm = drag.svgLabelMeta;
      if (!isAtlasLabelLocked(A, lm.kind, lm.id)) {
        const nx = Math.round(drag.origPos ? drag.origPos[0] + (p[0] - drag.p0[0]) : p[0]);
        const ny = Math.round(drag.origPos ? drag.origPos[1] + (p[1] - drag.p0[1]) : p[1]);
        if (lm.kind === "label") {
          const l = A.labels.find(x => x.id === lm.id);
          if (l && !l.labelLocked) { pushEditUndo(A); l.x = nx; l.y = ny; await saveAtlas(A); }
        } else {
          const shp = findShape(A, lm.kind, lm.id);
          if (shp && !shp.labelLocked) { pushEditUndo(A); shp.labelPos = [nx, ny]; await saveAtlas(A); }
        }
      }
    } else if (drag.mode === "svg-label-curve" && drag.svgLabelMeta) {
      const lm = drag.svgLabelMeta;
      if (!isAtlasLabelLocked(A, lm.kind, lm.id)) {
        const val = clampLabelCurve(drag.liveCurve ?? lm.curve, true);
        if (lm.kind === "label") {
          const l = A.labels.find(x => x.id === lm.id);
          if (l && !l.labelLocked) { pushEditUndo(A); l.curve = val; await saveAtlas(A); }
        } else {
          const shp = findShape(A, lm.kind, lm.id);
          if (shp && !shp.labelLocked) { pushEditUndo(A); shp.labelCurve = val; await saveAtlas(A); }
        }
      }
    } else if (drag.mode === "svg-label-rot" && drag.svgLabelMeta) {
      const lm = drag.svgLabelMeta;
      if (!isAtlasLabelLocked(A, lm.kind, lm.id)) {
        const val = clampLabelAngle(drag.liveAngle ?? lm.angle, true);
        if (lm.kind === "label") {
          const l = A.labels.find(x => x.id === lm.id);
          if (l && !l.labelLocked) { pushEditUndo(A); l.angle = val; await saveAtlas(A); }
        } else {
          const shp = findShape(A, lm.kind, lm.id);
          if (shp && !shp.labelLocked) { pushEditUndo(A); shp.labelAngle = val; await saveAtlas(A); }
        }
      }
    } else if (drag.mode === "vtx" && D.editShape) {
      const shp = findShape(A, D.editShape.kind, D.editShape.id);
      if (shp) { shp.poly[t.i] = [Math.round(p[0]), Math.round(p[1])]; await saveAtlas(A); if (D.editShape.kind === "subsector") await assignRegions(A); }
    }
    return;
  }
  await onMapClick(p, t);
}
