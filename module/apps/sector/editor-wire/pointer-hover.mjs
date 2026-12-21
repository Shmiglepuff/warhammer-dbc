// module/apps/sector/editor-wire/pointer-hover.mjs
// Двойной клик, контекстное меню, всплывающие карточки (hovercard) с кэшем прокладки курса и SVG-подсветка.

import { INHABITANTS, STAR_CLASSES } from "../../../constants/star-system.mjs";
import { SHIP_RELATIONS } from "../../../constants/ship-tokens.mjs";
import { esc } from "../../../helpers/html.mjs";
import { planCourse } from "../../sector-fleet.mjs";
import { ROUTE_KINDS, ZONE_KINDS, D, RT, CB, editing, atlas, atlasRaw, saveAtlas, findShape, isGmView } from "../state-storage.mjs";
import { dist, inPoly } from "../geometry.mjs";
import { travelEstimate, activeCommandShip } from "../systems-ctx.mjs";
import { handleProtContextMenu } from "../protectorate-tab.mjs";
import { svgScale, enterSystem, isHololithMode } from "../map-render.mjs";
import {
  holoCamera, holoHitTest, holoResetPose, holoUpdateCoords, holoSetHover, holoSetCoursePreview
} from "../map-hololith.mjs";
import { safeAsync } from "../editor-dialogs.mjs";
import { finishPolygon, setCourse, pushEditUndo } from "../editor-map-actions.mjs";
import { clearCoursePreview, drawCoursePreview } from "./pointer-svg-drag.mjs";

export function wireCanvasHoverAndMenus(el, st) {
  let _hoverRaf = 0, _hoverEv = null;
  let _lastMapKey = "", _mapCardW = 220, _mapCardH = 74;
  let _hoverPlanCache = { ctx: null, shipId: "", from: "", map: new Map() };
  let _sysHoverRaf = 0, _sysHoverEv = null;
  let _lastSysEl = null, _sysCardW = 200, _sysCardH = 60;
  let _hoverWrapRect = null, _hoverWrapRectAt = 0;

  st.clearMapHover = (clearHoloCourse = true) => {
    if (_hoverRaf) { cancelAnimationFrame(_hoverRaf); _hoverRaf = 0; }
    _hoverEv = null;
    if (_lastMapKey) {
      _lastMapKey = "";
      el.querySelector(".sx-hovercard")?.classList.remove("on");
      clearCoursePreview(st.svgOf());
      if (clearHoloCourse) holoSetCoursePreview(null);
    }
  };

  el.addEventListener("dblclick", safeAsync("dblclick", async ev => {
    const inStage = ev.target.closest(".sx-holo-stage") && isHololithMode();
    if (!ev.target.closest(".sx-map") && !inStage) return;
    if (!editing()) {
      if (D.layer !== "sector") return;
      const hit = inStage
        ? holoHitTest(el, ev.clientX, ev.clientY)
        : (() => {
            const g = ev.target.closest?.(".sx-sys, .sx-sys-name");
            const id = g ? (g.dataset.id || g.dataset.for || "") : "";
            return id ? { k: "system", id } : null;
          })();
      if (hit?.k === "system" && hit.id) await enterSystem(hit.id);
      return;
    }
    if (["sector", "subsector", "zone"].includes(D.tool) && D.pts.length >= 3) {
      const k = inStage ? (holoCamera().visibleAtlasWidth() / Math.max(240, holoCamera().vw)) : svgScale(st.svgOf());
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
    if (ev.target.closest(".sx-compass") && isHololithMode()) {
      ev.preventDefault();
      holoResetPose(340);
      return;
    }
    if (ev.target.closest(".sx-holo-stage") && isHololithMode()) {
      ev.preventDefault();
      if (st.holoOrbitSuppressedMenu) return;
      const hit = holoHitTest(el, ev.clientX, ev.clientY);
      if (editing() && D.editShape && hit?.k === "vtx") {
        const A = atlas(), shp = findShape(A, D.editShape.kind, D.editShape.id);
        if (shp && shp.poly.length > 3) { pushEditUndo(A); shp.poly.splice(Number(hit.i), 1); await saveAtlas(A); }
        return;
      }
      if (!editing() && D.layer === "sector") {
        if (hit?.k === "system") {
          const cmdShip = activeCommandShip(RT.ctx);
          if (cmdShip && cmdShip.sys && !cmdShip.inWarp) {
            holoSetCoursePreview(null);
            if (cmdShip.sys === hit.id) {
              D.course = null;
              if (D.plan?.ship === cmdShip.id) D.plan = null;
              if (game.user.isGM && atlasRaw()?.plan?.ship === cmdShip.id) { const A = atlas(); A.plan = null; await saveAtlas(A); }
              else { D.sel = { kind: "ship", id: cmdShip.id }; CB.refresh(); }
              return;
            }
            await setCourse(cmdShip.id, hit.id, false);
            return;
          }
        } else if (D.course) {
          D.course = null;
          holoSetCoursePreview(null);
          CB.refresh();
        }
      }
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
      return;
    }
    if (!editing() && D.layer === "sector" && ev.target.closest(".sx-map")) {
      const sysHit = ev.target.closest(".sx-sys, .sx-sys-name");
      const sysId = sysHit ? (sysHit.dataset.id || sysHit.dataset.for || "") : "";
      if (sysId) {
        const cmdShip = activeCommandShip(RT.ctx);
        if (cmdShip && cmdShip.sys && !cmdShip.inWarp) {
          ev.preventDefault();
          clearCoursePreview(st.svgOf());
          if (cmdShip.sys === sysId) {
            D.course = null;
            if (D.plan?.ship === cmdShip.id) D.plan = null;
            if (game.user.isGM && atlasRaw()?.plan?.ship === cmdShip.id) {
              const A = atlas(); A.plan = null; await saveAtlas(A);
            } else {
              D.sel = { kind: "ship", id: cmdShip.id };
              CB.refresh();
            }
            return;
          }
          await setCourse(cmdShip.id, sysId, false);
          return;
        }
      } else if (D.course) {
        ev.preventDefault();
        D.course = null;
        clearCoursePreview(st.svgOf());
        CB.refresh();
      }
    }
  }));

  el.addEventListener("pointermove", ev => {
    if (D.drag) return;
    const sysHost = ev.target.closest?.(".sx-sysview");
    if (sysHost) {
      _sysHoverEv = ev;
      if (_sysHoverRaf) return;
      _sysHoverRaf = requestAnimationFrame(() => {
        _sysHoverRaf = 0;
        const e = _sysHoverEv; if (!e) return;
        const host = el.querySelector(".sx-sysview");
        const card = host?.querySelector(".sv-hover");
        if (!host || !card) return;
        const t = RT.svDrag ? null : e.target.closest?.("[data-hn]");
        if (!t) {
          if (_lastSysEl) { _lastSysEl = null; card.classList.remove("on"); }
          return;
        }
        if (t !== _lastSysEl) {
          _lastSysEl = t;
          card.className = `sv-hover on own-${t.dataset.hk || "none"}`;
          card.innerHTML = `<b>${esc(t.dataset.hn)}</b>${t.dataset.ht ? `<small>${esc(t.dataset.ht)}</small>` : ""}${t.dataset.ho ? `<em>${esc(t.dataset.ho)}</em>` : ""}${(!editing() || !D.sysTool || D.sysTool === "select") ? `<span class="hc-hint">ЛКМ — выбрать · Shift+ЛКМ — пинг</span>` : ""}`;
          _sysCardW = card.offsetWidth || 200;
          _sysCardH = card.offsetHeight || 60;
        }
        const r = host.getBoundingClientRect();
        const x = e.clientX - r.left + 16, y = e.clientY - r.top + 14;
        card.style.left = `${Math.min(x, r.width - _sysCardW - 8)}px`;
        card.style.top = `${Math.min(y, r.height - _sysCardH - 8)}px`;
      });
      return;
    }

    _hoverEv = ev;
    if (_hoverRaf) return;
    _hoverRaf = requestAnimationFrame(() => {
      _hoverRaf = 0;
      const e = _hoverEv; if (!e || D.drag) return;
      const wrap = el.querySelector(".sx-mapwrap"), card = el.querySelector(".sx-hovercard");
      if (!card || !wrap) return;
      let isRoute = false, isShip = false, isZone = false, isWorld = false, id = "", hitKind = "";
      if (isHololithMode() && e.target.closest?.(".sx-holo-stage")) {
        holoUpdateCoords(el, e.clientX, e.clientY);
        if (performance.now() - (RT._lastWheelAt || 0) < 140) return;
        const hHit = holoHitTest(el, e.clientX, e.clientY);
        holoSetHover(hHit);
        if (hHit && ["system", "world", "ship", "route", "zone"].includes(hHit.k)) {
          hitKind = hHit.k;
          id = hHit.id || "";
          isRoute = hHit.k === "route";
          isShip = hHit.k === "ship";
          isZone = hHit.k === "zone";
          isWorld = hHit.k === "world";
        }
      } else {
        const g = e.target.closest?.(".sx-map .sx-sys, .sx-map .sx-sys-name, .sx-map .sx-ship, .sx-map .sx-route, .sx-map .sx-zone, .sx-map .sx-zone-name");
        isRoute = !!g?.classList.contains("sx-route");
        isShip = !!g?.classList.contains("sx-ship");
        isZone = !!(g?.classList.contains("sx-zone") || g?.classList.contains("sx-zone-name"));
        id = g ? (g.dataset.id || g.dataset.for || "") : "";
        hitKind = g ? (isShip ? "ship" : isRoute ? "route" : isZone ? "zone" : "system") : "";
      }
      const key = !hitKind ? "" : `${isShip ? "sh" : isRoute ? "rt" : isZone ? "zn" : isWorld ? "wl" : "sy"}:${id}:${D.ruler ? 1 : 0}:${D.course || ""}:${D.activeShip || ""}:${D.sel?.id || ""}:${D.eraId || ""}`;
      if (!key) {
        if (_lastMapKey) { _lastMapKey = ""; card.classList.remove("on"); clearCoursePreview(st.svgOf()); holoSetCoursePreview(null); }
        return;
      }
      if (key !== _lastMapKey) {
        const s = !isShip && !isRoute && !isZone && !isWorld ? RT.ctx?.byId?.[id] : null;
        const w = isWorld ? (RT.ctx?.A?.worlds || []).find(x => x.id === id) : null;
        const f = isShip ? RT.ctx?.fleetById?.[id] : null;
        const rt = isRoute ? (RT.ctx?.A?.routes || []).find(x => x.id === id) : null;
        const zn = isZone ? (RT.ctx?.A?.zones || []).find(x => x.id === id) : null;
        if (!s && !w && !f && !rt && !zn) { _lastMapKey = ""; card.classList.remove("on"); clearCoursePreview(st.svgOf()); return; }
        _lastMapKey = key;
        if (w) {
          clearCoursePreview(st.svgOf());
          card.className = "sv-hover sx-hovercard on own-imperial";
          card.innerHTML = `<b>${w.capital || w.key ? "✦ " : ""}${esc(w.name)}</b><small>${esc(w.type || "Мир")}${w.sub ? ` · ${esc(w.sub)}` : ""}</small>${w.loyalty ? `<em>${esc(w.loyalty)}${w.population ? ` · ${esc(w.population)}` : ""}</em>` : ""}<i class="hc-hint">клик — открыть 3D-досье мира</i>`;
        } else if (s) {
          const gmView = isGmView();
          const inh = s.inhabitants.filter(kk => gmView || kk !== "heretics").map(kk => INHABITANTS[kk]).join(", ");
          const cmdShip = !editing() && !D.ruler ? activeCommandShip(RT.ctx) : null;
          let hintText = D.ruler
            ? "клик — точка дальномера"
            : (isHololithMode() ? "ЛКМ — досье · 2× ЛКМ — 3D орбиты · Shift+ЛКМ — пинг" : "ЛКМ — войти в систему");
          let preview = null;
          if (cmdShip && cmdShip.sys && !cmdShip.inWarp && cmdShip.sys !== s.id && RT.ctx?.nodes) {
            if (_hoverPlanCache.ctx !== RT.ctx || _hoverPlanCache.shipId !== cmdShip.id || _hoverPlanCache.from !== cmdShip.sys) {
              _hoverPlanCache = { ctx: RT.ctx, shipId: cmdShip.id, from: cmdShip.sys, map: new Map() };
            }
            if (_hoverPlanCache.map.has(s.id)) {
              preview = _hoverPlanCache.map.get(s.id);
            } else {
              preview = planCourse({ A: RT.ctx.A, nodes: RT.ctx.nodes, inPoly }, cmdShip.sys, s.id, { direct: false });
              _hoverPlanCache.map.set(s.id, preview);
            }
            const estMn = preview ? preview.legs.reduce((n, l) => n + l.est[0], 0) : 0;
            const estMx = preview ? preview.legs.reduce((n, l) => n + l.est[1], 0) : 0;
            const estTag = preview ? ` (~${estMn}–${estMx} сут.${preview.legs.length > 1 ? `, ${preview.legs.length} отр.` : ""})` : "";
            hintText = D.course
              ? `ЛКМ — курс «${esc(cmdShip.name)}»${estTag}`
              : `ЛКМ — досье · 2× ЛКМ — 3D орбиты · ПКМ — курс «${esc(cmdShip.name)}»${estTag}${isHololithMode() ? " · Shift+ЛКМ — пинг" : ""}`;
          } else if (D.course) {
            hintText = "корабль уже в этой системе";
          }
          if (D.course && preview) {
            if (isHololithMode()) holoSetCoursePreview(preview);
            else drawCoursePreview(st.svgOf(), preview);
          } else {
            clearCoursePreview(st.svgOf());
            holoSetCoursePreview(null);
          }
          card.className = `sv-hover sx-hovercard on own-${s.chaos && gmView ? "chaos" : s.inhabitants.includes("mechanicus") ? "mechanicus" : s.inhabitants.includes("astartes") ? "astartes" : s.lost ? "abandoned" : "imperial"}`;
          card.innerHTML = `<b>${s.key || s.capital ? "✦ " : ""}${esc(s.name)}</b><small>${esc(STAR_CLASSES[s.starClass] || "")}${s.region ? ` · ${esc(s.region)}` : ""}</small>
            <em>${s.lost ? "Потерянный мир · " : ""}тел ${s.total || 0} · обитаемых ${s.habitable || 0}${inh ? ` · ${esc(inh)}` : ""}</em>
            <i class="hc-hint">${hintText}</i>`;
        } else if (f) {
          clearCoursePreview(st.svgOf());
          card.className = "sv-hover sx-hovercard on";
          card.innerHTML = `<b>${esc(f.name)}</b><small>${esc(SHIP_RELATIONS[f.rel]?.label || "Корабль")}</small><em>${esc(RT.ctx?.byId?.[f.sys]?.name || "")}</em>${(isGmView() || f.canMove) ? `<i class="hc-hint">перетащите на звезду — переместить · клик — досье</i>` : ""}`;
        } else if (rt) {
          clearCoursePreview(st.svgOf());
          const nodes = RT.ctx?.nodes;
          const na = nodes?.[rt.a]?.name || "?", nb = nodes?.[rt.b]?.name || "?";
          const kd = ROUTE_KINDS[rt.kind] || ROUTE_KINDS.stable;
          const est = nodes ? travelEstimate(rt, nodes, RT.ctx?.A) : null;
          card.className = "sv-hover sx-hovercard on";
          card.innerHTML = `<b>${esc(na)} ↔ ${esc(nb)}</b><small style="color:${kd.color}">${esc(kd.label)}${est ? ` · ${esc(est.formula)} сут.${est.mult > 1 ? ` ×${est.mult}` : ""}` : ""}</small>${rt.note ? `<em>${esc(rt.note)}</em>` : ""}`;
        } else if (zn) {
          clearCoursePreview(st.svgOf());
          const kd = ZONE_KINDS[zn.kind] || ZONE_KINDS.hazard;
          const descShort = zn.desc ? (zn.desc.length > 96 ? `${zn.desc.slice(0, 94)}…` : zn.desc) : "";
          const ownerPart = zn.kind === "territory" && zn.owner ? ` · ${zn.owner}` : "";
          card.className = "sv-hover sx-hovercard on";
          card.innerHTML = `<b>${esc(zn.name || kd.label)}</b><small style="color:${zn.color || kd.color}">${esc(kd.label)}${esc(ownerPart)}${zn.gmOnly ? " · [ГМ]" : ""}</small>${descShort ? `<em>${esc(descShort)}</em>` : ""}<i class="hc-hint">${editing() ? "клик — выбрать и править зону" : "клик — открыть досье зоны"}</i>`;
        }
        _mapCardW = card.offsetWidth || 220;
        _mapCardH = card.offsetHeight || 74;
      }
      const nowRectAt = performance.now();
      if (!_hoverWrapRect || nowRectAt - _hoverWrapRectAt > 250) {
        _hoverWrapRect = wrap.getBoundingClientRect();
        _hoverWrapRectAt = nowRectAt;
      }
      const r = _hoverWrapRect;
      card.style.left = `${Math.min(e.clientX - r.left + 16, r.width - _mapCardW - 8)}px`;
      card.style.top = `${Math.min(e.clientY - r.top + 14, r.height - _mapCardH - 8)}px`;
    });
  });

  let _lastHoverSysName = null;
  let _lastHoverSub = null, _lastHoverSubName = null;
  let _lastHoverZone = null, _lastHoverZoneName = null;
  const clearSubHover = () => {
    _lastHoverSub?.classList.remove("hover");
    _lastHoverSubName?.classList.remove("hover");
    _lastHoverSub = null;
    _lastHoverSubName = null;
  };
  const clearZoneHover = () => {
    _lastHoverZone?.classList.remove("hover");
    _lastHoverZoneName?.classList.remove("hover");
    _lastHoverZone = null;
    _lastHoverZoneName = null;
  };

  el.querySelector(".sx-mapwrap")?.addEventListener("pointerleave", () => {
    if (_hoverRaf) { cancelAnimationFrame(_hoverRaf); _hoverRaf = 0; }
    if (_sysHoverRaf) { cancelAnimationFrame(_sysHoverRaf); _sysHoverRaf = 0; }
    _hoverEv = null;
    _sysHoverEv = null;
    _lastMapKey = "";
    _lastSysEl = null;
    _hoverWrapRect = null;
    _hoverWrapRectAt = 0;
    clearSubHover();
    clearZoneHover();
    clearCoursePreview(st.svgOf());
    holoSetHover(null);
    holoSetCoursePreview(null);
    holoUpdateCoords(el, null, null);
    el.querySelectorAll(".sv-hover").forEach(c => c.classList.remove("on"));
  });

  el.addEventListener("pointerover", ev => {
    if (D.drag || isHololithMode()) return;
    const g = ev.target.closest?.(".sx-sys");
    const next = g ? el.querySelector(`.sx-sys-name[data-for="${g.dataset.id}"]`) : null;
    if (_lastHoverSysName !== next) {
      _lastHoverSysName?.classList.remove("hover");
      next?.classList.add("hover");
      _lastHoverSysName = next;
    }
    const zoneHit = ev.target.closest?.(".sx-zone, .sx-zone-name");
    const zoneId = zoneHit?.dataset.id || "";
    const nextZone = zoneId ? el.querySelector(`.sx-zone[data-id="${zoneId}"]`) : null;
    const nextZoneNm = zoneId ? el.querySelector(`.sx-zone-name[data-id="${zoneId}"]`) : null;
    if (_lastHoverZone !== nextZone || _lastHoverZoneName !== nextZoneNm) {
      clearZoneHover();
      nextZone?.classList.add("hover");
      nextZoneNm?.classList.add("hover");
      _lastHoverZone = nextZone;
      _lastHoverZoneName = nextZoneNm;
    }
    const subHit = !zoneId ? ev.target.closest?.(".sx-sub, .sx-sub-name") : null;
    const subId = subHit?.dataset.id || "";
    const nextSub = subId ? el.querySelector(`.sx-sub[data-id="${subId}"]`) : null;
    const nextSubNm = subId ? el.querySelector(`.sx-sub-name[data-id="${subId}"]`) : null;
    if (_lastHoverSub !== nextSub || _lastHoverSubName !== nextSubNm) {
      clearSubHover();
      nextSub?.classList.add("hover");
      nextSubNm?.classList.add("hover");
      _lastHoverSub = nextSub;
      _lastHoverSubName = nextSubNm;
    }
  });
}
