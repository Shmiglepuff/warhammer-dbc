// module/apps/sector/editor-canvas-pointer.mjs
// События указателя, колёсика, контекстного меню и всплывающих карточек на холсте карты и слоя системы.

import { INHABITANTS, STAR_CLASSES } from "../../constants/star-system.mjs";
import { SHIP_RELATIONS } from "../../constants/ship-tokens.mjs";
import { esc } from "../../helpers/html.mjs";
import {
  ROUTE_KINDS, D, RT, editing, atlas, atlasRaw, saveAtlas, findShape, maxZoomW
} from "./state-storage.mjs";
import { ptsAttr, dist, smoothPath } from "./geometry.mjs";
import { assignRegions, travelEstimate } from "./systems-ctx.mjs";
import { handleProtContextMenu } from "./protectorate-tab.mjs";
import {
  svgScale, svgPoint, setView, cancelViewAnim, scheduleMap,
  applyCam, svZoom, enterSystem, drawDraft
} from "./map-render.mjs";
import { safeAsync } from "./editor-dialogs.mjs";
import { finishPolygon, svActivate, onMapClick } from "./editor-map-actions.mjs";

export function wireCanvasPointers(el) {
  const svgOf = () => el.querySelector(".sx-map");

  el.addEventListener("wheel", ev => {
    const host = ev.target.closest(".sx-sysview");
    if (host) { ev.preventDefault(); svZoom(host, ev.deltaY < 0 ? 1.15 : 1 / 1.15, ev.clientX, ev.clientY); return; }
    const svg = ev.target.closest(".sx-map");
    if (!svg) return;
    ev.preventDefault();
    cancelViewAnim();
    const [mx, my] = svgPoint(svg, ev);
    const k = ev.deltaY < 0 ? 1 / 1.18 : 1.18;
    const nw = Math.max(220, Math.min(maxZoomW(atlasRaw()), D.view.w * k)), f = nw / D.view.w;
    setView({ x: mx - (mx - D.view.x) * f, y: my - (my - D.view.y) * f, w: nw });
    if (ev.deltaY < 0 && !editing() && !D.course && nw <= 340 && RT.ctx) {
      let best = null, bd = nw * 0.2;
      for (const s of RT.ctx.systems) if (s.pos) { const d = dist(s.pos, [mx, my]); if (d < bd) { bd = d; best = s; } }
      if (best) enterSystem(best.id);
    }
  }, { passive: false });

  el.addEventListener("pointerdown", ev => {
    const host = ev.target.closest(".sx-sysview");
    if (host && ev.button === 0 && !ev.target.closest(".sv-ctl") && RT.svCam) {
      RT.svMoved = false;
      RT.svDrag = { x: ev.clientX, y: ev.clientY, cx: RT.svCam.x, cy: RT.svCam.y, tgt: ev.target };
      host.setPointerCapture(ev.pointerId);
      return;
    }
    const svg = ev.target.closest(".sx-map");
    if (!svg || ev.button !== 0) return;
    cancelViewAnim();
    const p = svgPoint(svg, ev);
    const tgt = ev.target.closest("[data-k]");
    const rawA = atlasRaw();
    let origPos = null;
    if (tgt?.dataset.k === "system") origPos = rawA?.pos?.[tgt.dataset.id] ? [...rawA.pos[tgt.dataset.id]] : null;
    else if (tgt?.dataset.k === "label") {
      const lb = (rawA?.labels || []).find(x => x.id === tgt.dataset.id);
      if (lb) origPos = [lb.x, lb.y];
    }
    D.drag = {
      start: [ev.clientX, ev.clientY], p0: p, origPos, moved: false,
      tgt: tgt ? { k: tgt.dataset.k, id: tgt.dataset.id, i: Number(tgt.dataset.i) } : null,
      view0: { ...D.view }, mode: "pan"
    };
    if (editing() && D.tool === "select") {
      if (tgt?.dataset.k === "vtx") D.drag.mode = "vtx";
      else if (tgt?.dataset.k === "system") D.drag.mode = "sys";
      else if (tgt?.dataset.k === "label") D.drag.mode = "label";
    }
    svg.setPointerCapture(ev.pointerId);
  });

  const cancelDrag = () => { D.drag = null; RT.svDrag = null; RT.svMoved = false; };
  el.addEventListener("pointercancel", cancelDrag);
  el.addEventListener("lostpointercapture", cancelDrag);

  el.addEventListener("pointermove", ev => {
    if (RT.svDrag) {
      const dx = ev.clientX - RT.svDrag.x, dy = ev.clientY - RT.svDrag.y;
      if (!RT.svMoved && Math.hypot(dx, dy) < 4) return;
      RT.svMoved = true;
      RT.svCam = { ...RT.svCam, x: RT.svDrag.cx + dx, y: RT.svDrag.cy + dy };
      applyCam(el.querySelector(".sx-sysview"));
      return;
    }
    const svg = ev.target.closest?.(".sx-map") || (D.drag ? svgOf() : null);
    if (!svg) return;
    const p = svgPoint(svg, ev);
    if (!D.drag && editing() && (D.pts.length || D.routeFrom)) { D.cursor = p; drawDraft(svg); return; }
    if (!D.drag) return;
    const dx = ev.clientX - D.drag.start[0], dy = ev.clientY - D.drag.start[1];
    if (!D.drag.moved && Math.hypot(dx, dy) < 4) return;
    D.drag.moved = true;
    const m = D.drag.mode, t = D.drag.tgt;
    if (m === "pan") {
      const kk = svgScale(svg, D.drag.view0);
      setView({ x: D.drag.view0.x - dx * kk, y: D.drag.view0.y - dy * kk, w: D.drag.view0.w }, false);
    } else if (m === "sys") {
      const o = D.drag.p0, tr = `translate(${p[0] - o[0]} ${p[1] - o[1]})`;
      svg.querySelector(`.sx-sys[data-id="${t.id}"]`)?.setAttribute("transform", tr);
      svg.querySelector(`.sx-sys-name[data-for="${t.id}"]`)?.setAttribute("transform", tr);
      svg.querySelectorAll(".sx-route").forEach(r => r.style.opacity = ".25");
    } else if (m === "label") {
      const g = svg.querySelector(`.sx-label[data-id="${t.id}"]`);
      const nx = D.drag.origPos ? D.drag.origPos[0] + (p[0] - D.drag.p0[0]) : p[0];
      const ny = D.drag.origPos ? D.drag.origPos[1] + (p[1] - D.drag.p0[1]) : p[1];
      g?.setAttribute("x", nx); g?.setAttribute("y", ny);
    } else if (m === "vtx" && D.editShape) {
      const c = svg.querySelectorAll(".sx-vtx")[t.i];
      c?.setAttribute("cx", p[0]); c?.setAttribute("cy", p[1]);
      const shp = svg.querySelector(`[data-k="${D.editShape.kind}"][data-id="${D.editShape.id}"]`);
      if (shp) {
        const pts = [...svg.querySelectorAll(".sx-vtx")].map(vv => [Number(vv.getAttribute("cx")), Number(vv.getAttribute("cy"))]);
        shp.querySelectorAll("polygon").forEach(pg => pg.setAttribute("points", ptsAttr(pts)));
        const dPath = smoothPath(pts);
        shp.querySelectorAll("path").forEach(pa => pa.setAttribute("d", dPath));
      }
    }
  });

  el.addEventListener("pointerup", safeAsync("pointerup", async ev => {
    if (RT.svDrag) {
      const d = RT.svDrag; RT.svDrag = null;
      if (!RT.svMoved) await svActivate(d.tgt);
      RT.svMoved = false;
      return;
    }
    const svg = svgOf();
    if (!D.drag || !svg) return;
    const drag = D.drag; D.drag = null;
    const p = svgPoint(svg, ev);
    const t = drag.tgt;
    if (drag.moved) {
      if (drag.mode === "pan") { scheduleMap(); return; }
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
        if (l) {
          l.x = Math.round(drag.origPos ? drag.origPos[0] + (p[0] - drag.p0[0]) : p[0]);
          l.y = Math.round(drag.origPos ? drag.origPos[1] + (p[1] - drag.p0[1]) : p[1]);
          await saveAtlas(A);
        }
      } else if (drag.mode === "vtx" && D.editShape) {
        const shp = findShape(A, D.editShape.kind, D.editShape.id);
        if (shp) { shp.poly[t.i] = [Math.round(p[0]), Math.round(p[1])]; await saveAtlas(A); if (D.editShape.kind === "subsector") await assignRegions(A); }
      }
      return;
    }
    await onMapClick(p, t);
  }));

  el.addEventListener("dblclick", safeAsync("dblclick", async ev => {
    if (!ev.target.closest(".sx-map") || !editing()) return;
    if (["sector", "subsector", "zone"].includes(D.tool) && D.pts.length >= 3) {
      const k = svgScale(svgOf());
      if (D.pts.length > 3 && dist(D.pts.at(-1), D.pts.at(-2)) < 8 * k) D.pts.pop();
      await finishPolygon();
    }
  }));

  el.addEventListener("contextmenu", safeAsync("contextmenu", async ev => {
    const pl = ev.target.closest("[data-pactor]");
    if (pl && D.tab === "prot") {
      handleProtContextMenu(ev, pl);
      return;
    }
    const vtx = ev.target.closest(".sx-vtx");
    if (vtx && editing() && D.editShape) {
      ev.preventDefault();
      const A = atlas(), shp = findShape(A, D.editShape.kind, D.editShape.id);
      if (shp && shp.poly.length > 3) {
        shp.poly.splice(Number(vtx.dataset.i), 1);
        await saveAtlas(A);
      }
    }
  }));

  let _hoverRaf = 0, _hoverEv = null;
  el.addEventListener("pointermove", ev => {
    _hoverEv = ev;
    if (_hoverRaf) return;
    _hoverRaf = requestAnimationFrame(() => {
      _hoverRaf = 0;
      const e = _hoverEv; if (!e) return;
      const wrap = el.querySelector(".sx-mapwrap"), card = el.querySelector(".sx-hovercard");
      if (!card || !wrap) return;
      const g = !D.drag && e.target.closest?.(".sx-map .sx-sys, .sx-map .sx-sys-name, .sx-map .sx-ship, .sx-map .sx-route");
      const isRoute = g?.classList.contains("sx-route");
      const isShip = g?.classList.contains("sx-ship");
      const s = g && !isShip && !isRoute ? RT.ctx?.byId?.[g.dataset.id || g.dataset.for] : null;
      const f = isShip ? RT.ctx?.fleetById?.[g.dataset.id] : null;
      const rt = isRoute ? (RT.ctx?.A?.routes || []).find(x => x.id === g.dataset.id) : null;
      if (!s && !f && !rt) { card.classList.remove("on"); return; }
      if (s) {
        const inh = s.inhabitants.filter(kk => game.user.isGM || kk !== "heretics").map(kk => INHABITANTS[kk]).join(", ");
        card.className = `sv-hover sx-hovercard on own-${s.chaos && game.user.isGM ? "chaos" : s.inhabitants.includes("mechanicus") ? "mechanicus" : s.inhabitants.includes("astartes") ? "astartes" : s.lost ? "abandoned" : "imperial"}`;
        card.innerHTML = `<b>${s.key || s.capital ? "✠ " : ""}${esc(s.name)}</b><small>${esc(STAR_CLASSES[s.starClass] || "")}${s.region ? ` · ${esc(s.region)}` : ""}</small>
          <em>${s.lost ? "Потерянный мир · " : ""}тел ${s.total || 0} · обитаемых ${s.habitable || 0}${inh ? ` · ${esc(inh)}` : ""}</em>
          <i class="hc-hint">${D.ruler ? "клик — точка дальномера" : D.course ? "клик — цель курса" : "клик — войти в систему"}</i>`;
      } else if (f) {
        card.className = "sv-hover sx-hovercard on";
        card.innerHTML = `<b>${esc(f.name)}</b><small>${esc(SHIP_RELATIONS[f.rel]?.label || "Корабль")}</small><em>${esc(RT.ctx?.byId?.[f.sys]?.name || "")}</em>`;
      } else if (rt) {
        const nodes = RT.ctx?.nodes;
        const na = nodes?.[rt.a]?.name || "?", nb = nodes?.[rt.b]?.name || "?";
        const kd = ROUTE_KINDS[rt.kind] || ROUTE_KINDS.stable;
        const est = nodes ? travelEstimate(rt, nodes, RT.ctx?.A) : null;
        card.className = "sv-hover sx-hovercard on";
        card.innerHTML = `<b>${esc(na)} ↔ ${esc(nb)}</b><small style="color:${kd.color}">${esc(kd.label)}${est ? ` · ${esc(est.formula)} сут.${est.mult > 1 ? ` ×${est.mult}` : ""}` : ""}</small>${rt.note ? `<em>${esc(rt.note)}</em>` : ""}`;
      }
      const r = wrap.getBoundingClientRect();
      card.style.left = `${Math.min(e.clientX - r.left + 16, r.width - card.offsetWidth - 8)}px`;
      card.style.top = `${Math.min(e.clientY - r.top + 14, r.height - card.offsetHeight - 8)}px`;
    });
  });

  el.addEventListener("pointermove", ev => {
    const host = ev.target.closest?.(".sx-sysview");
    if (!host) return;
    const card = host.querySelector(".sv-hover");
    if (!card) return;
    const t = RT.svDrag ? null : ev.target.closest?.("[data-hn]");
    if (!t) { card.classList.remove("on"); return; }
    const r = host.getBoundingClientRect();
    card.className = `sv-hover on own-${t.dataset.hk || "none"}`;
    card.innerHTML = `<b>${esc(t.dataset.hn)}</b>${t.dataset.ht ? `<small>${esc(t.dataset.ht)}</small>` : ""}${t.dataset.ho ? `<em>${esc(t.dataset.ho)}</em>` : ""}`;
    const x = ev.clientX - r.left + 16, y = ev.clientY - r.top + 14;
    card.style.left = `${Math.min(x, r.width - card.offsetWidth - 8)}px`;
    card.style.top = `${Math.min(y, r.height - card.offsetHeight - 8)}px`;
  });

  el.querySelector(".sx-mapwrap")?.addEventListener("pointerleave", () => {
    el.querySelectorAll(".sv-hover").forEach(c => c.classList.remove("on"));
  });

  el.addEventListener("pointerover", ev => {
    const g = ev.target.closest?.(".sx-sys");
    el.querySelectorAll(".sx-sys-name.hover").forEach(n => n.classList.remove("hover"));
    if (g) el.querySelector(`.sx-sys-name[data-for="${g.dataset.id}"]`)?.classList.add("hover");
  });
}
