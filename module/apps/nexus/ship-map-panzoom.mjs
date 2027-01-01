// module/apps/nexus/ship-map-panzoom.mjs
// ════════════════════════════════════════════════════════════════════════
//  GPU-контроллер плавного зума и панорамирования карты корабля / локаций:
//   • кэширует геометрию вьюпорта через ResizeObserver (0 layout thrashing);
//   • коалесцирует wheel и 1000Hz pointermove в один requestAnimationFrame;
//   • использует translate3d (чистый GPU-композитор) + квантованный --inv-z
//     ТОЛЬКО на слое маяков (.wh-sm-nodes), не трогая 2.5K-арт корпуса;
//   • в покое на 100% снимает transform для попиксельной чёткости.
// ════════════════════════════════════════════════════════════════════════

export function bindShipMapPanZoom({ root, vp, world, nodesEl, zValBtn, st, onEmptyClick }) {
  let vpW = vp?.clientWidth || 0;
  let vpH = vp?.clientHeight || 0;
  let wheelRect = null;
  let wheelRectAt = 0;
  let resizeObs = null;

  if (vp && typeof ResizeObserver === "function") {
    resizeObs = new ResizeObserver(entries => {
      const cr = entries[0]?.contentRect;
      if (cr && cr.width > 0 && cr.height > 0) {
        vpW = cr.width;
        vpH = cr.height;
        wheelRect = null;
      }
    });
    resizeObs.observe(vp);
  }

  const clampZoom = (v) => Math.max(1, Math.min(2.8, Number(v) || 1));
  const clampPan = (z, x, y) => {
    if (z <= 1.005) return { x: 0, y: 0 };
    if (vpW <= 0 || vpH <= 0) return { x: Number(x) || 0, y: Number(y) || 0 };
    return {
      x: Math.max(vpW * (1 - z), Math.min(0, Number(x) || 0)),
      y: Math.max(vpH * (1 - z), Math.min(0, Number(y) || 0))
    };
  };

  let targetZ = clampZoom(st.zoom);
  const initPan = clampPan(targetZ, st.panX, st.panY);
  let targetX = initPan.x;
  let targetY = initPan.y;
  let curZ = targetZ;
  let curX = targetX;
  let curY = targetY;
  let lastInvZStr = "";
  let lastPct = -1;
  let lastCanPan = null;
  let transforming = false;
  let rafId = 0;
  let lastFrameTs = 0;
  let settleTimer = 0;

  const writeTransform = (z, x, y, settled = false) => {
    if (!vp || !world) return;
    const canPan = z > 1.01;
    if (canPan !== lastCanPan) {
      lastCanPan = canPan;
      vp.classList.toggle("can-pan", canPan);
    }
    const pct = Math.round(z * 100);
    if (zValBtn && pct !== lastPct) {
      lastPct = pct;
      zValBtn.textContent = `${pct}%`;
    }
    if (z <= 1.005 && settled) {
      world.style.transform = "";
      if (lastInvZStr !== "1") {
        lastInvZStr = "1";
        (nodesEl || world).style.setProperty("--inv-z", "1");
      }
      return;
    }
    world.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) scale(${z.toFixed(4)})`;
    const invZStr = (Math.round((1 / Math.sqrt(Math.max(1, z))) * 50) / 50).toFixed(2);
    if (invZStr !== lastInvZStr) {
      lastInvZStr = invZStr;
      (nodesEl || world).style.setProperty("--inv-z", invZStr);
    }
  };

  const markTransforming = () => {
    if (vp && !transforming) {
      transforming = true;
      vp.classList.add("is-transforming");
    }
    if (settleTimer) {
      clearTimeout(settleTimer);
      settleTimer = 0;
    }
  };

  const scheduleSettle = () => {
    if (settleTimer) clearTimeout(settleTimer);
    settleTimer = setTimeout(() => {
      settleTimer = 0;
      if (rafId || vp?.classList.contains("panning")) return;
      transforming = false;
      vp?.classList.remove("is-transforming");
      if (curZ <= 1.005) {
        curZ = targetZ = st.zoom = 1;
        curX = targetX = st.panX = 0;
        curY = targetY = st.panY = 0;
        writeTransform(1, 0, 0, true);
      }
    }, 140);
  };

  const tick = (ts) => {
    rafId = 0;
    const dt = lastFrameTs ? Math.min(0.05, Math.max(0.004, (ts - lastFrameTs) / 1000)) : 0.016;
    lastFrameTs = ts;
    const alpha = 1 - Math.exp(-dt * 20);
    const dz = targetZ - curZ;
    const dx = targetX - curX;
    const dy = targetY - curY;
    const done = Math.abs(dz) < 0.0015 && Math.abs(dx) < 0.25 && Math.abs(dy) < 0.25;
    if (done) {
      curZ = targetZ;
      curX = targetX;
      curY = targetY;
    } else {
      curZ += dz * alpha;
      curX += dx * alpha;
      curY += dy * alpha;
    }
    const cl = clampPan(curZ, curX, curY);
    curX = cl.x;
    curY = cl.y;
    st.zoom = curZ;
    st.panX = curX;
    st.panY = curY;
    writeTransform(curZ, curX, curY, false);
    if (!done) {
      rafId = requestAnimationFrame(tick);
    } else {
      lastFrameTs = 0;
      scheduleSettle();
    }
  };

  const scheduleFrame = () => {
    if (!rafId) rafId = requestAnimationFrame(tick);
  };

  const zoomAround = (factor, clientX = null, clientY = null) => {
    if (!vp || !world) return;
    let cx, cy;
    if (clientX !== null && clientY !== null) {
      const now = performance.now();
      if (!wheelRect || now - wheelRectAt > 160) {
        wheelRect = vp.getBoundingClientRect();
        if (wheelRect.width > 0 && wheelRect.height > 0) {
          vpW = wheelRect.width;
          vpH = wheelRect.height;
        }
        wheelRectAt = now;
      }
      cx = clientX - wheelRect.left;
      cy = clientY - wheelRect.top;
    } else {
      if (vpW <= 0 || vpH <= 0) {
        const r = vp.getBoundingClientRect();
        vpW = r.width;
        vpH = r.height;
      }
      cx = vpW / 2;
      cy = vpH / 2;
    }
    const prevZ = targetZ;
    const rawNext = prevZ * factor;
    const nextZ = rawNext <= 1.02 ? 1 : Math.min(2.8, Math.round(rawNext * 1000) / 1000);
    if (Math.abs(nextZ - prevZ) < 0.0005 && (nextZ !== 1 || (targetX === 0 && targetY === 0))) return;
    const wx = (cx - targetX) / prevZ;
    const wy = (cy - targetY) / prevZ;
    targetZ = nextZ;
    const cl = clampPan(nextZ, cx - wx * nextZ, cy - wy * nextZ);
    targetX = cl.x;
    targetY = cl.y;
    st.zoom = targetZ;
    st.panX = targetX;
    st.panY = targetY;
    markTransforming();
    scheduleFrame();
  };

  writeTransform(curZ, curX, curY, curZ <= 1.005);

  vp?.addEventListener("wheel", ev => {
    if (ev.target.closest("[data-sm-drawer]")) return;
    ev.preventDefault();
    if (!ev.deltaY) return;
    const step = Math.sign(ev.deltaY) * Math.min(Math.abs(ev.deltaY), 140);
    const factor = Math.exp(-step * 0.00175);
    zoomAround(factor, ev.clientX, ev.clientY);
  }, { passive: false });

  let panMoved = false;
  vp?.addEventListener("pointerdown", ev => {
    if (ev.button !== 0 || ev.target.closest("[data-sm-node]") || ev.target.closest(".wh-sm-corner-tools") || ev.target.closest(".wh-sm-corner-left") || ev.target.closest("[data-sm-drawer]")) return;
    panMoved = false;
    if (targetZ <= 1.02) return;
    if (vp.clientWidth > 0 && vp.clientHeight > 0) {
      vpW = vp.clientWidth;
      vpH = vp.clientHeight;
    }
    vp.classList.add("panning");
    markTransforming();
    targetZ = curZ;
    targetX = curX;
    targetY = curY;
    const sx = ev.clientX, sy = ev.clientY;
    const ox = curX, oy = curY;
    vp.setPointerCapture(ev.pointerId);
    const onMove = me => {
      if (Math.hypot(me.clientX - sx, me.clientY - sy) > 4) panMoved = true;
      const cl = clampPan(curZ, ox + (me.clientX - sx), oy + (me.clientY - sy));
      curX = targetX = st.panX = cl.x;
      curY = targetY = st.panY = cl.y;
      targetZ = curZ;
      scheduleFrame();
    };
    const onUp = () => {
      vp.classList.remove("panning");
      vp.removeEventListener("pointermove", onMove);
      vp.removeEventListener("pointerup", onUp);
      vp.removeEventListener("pointercancel", onUp);
      scheduleSettle();
    };
    vp.addEventListener("pointermove", onMove);
    vp.addEventListener("pointerup", onUp);
    vp.addEventListener("pointercancel", onUp);
  });

  vp?.addEventListener("click", ev => {
    if (panMoved) { panMoved = false; return; }
    if (ev.target.closest("[data-sm-node]") || ev.target.closest("[data-sm-drawer]") || ev.target.closest(".wh-sm-corner-tools") || ev.target.closest(".wh-sm-corner-left") || ev.target.closest(".wh-sm-empty-overlay")) return;
    onEmptyClick?.();
  });

  root.querySelectorAll("[data-sm-zoom]").forEach(btn => {
    btn.addEventListener("click", ev => {
      ev.stopPropagation();
      const dir = Number(btn.dataset.smZoom);
      if (dir === 0) {
        targetZ = 1; targetX = 0; targetY = 0;
        st.zoom = 1; st.panX = 0; st.panY = 0;
        markTransforming();
        scheduleFrame();
      } else {
        zoomAround(dir > 0 ? 1.28 : 0.78);
      }
    });
  });

  const dispose = () => {
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
    if (settleTimer) { clearTimeout(settleTimer); settleTimer = 0; }
    resizeObs?.disconnect?.();
    resizeObs = null;
  };

  return {
    isTransforming: () => transforming,
    dispose
  };
}
