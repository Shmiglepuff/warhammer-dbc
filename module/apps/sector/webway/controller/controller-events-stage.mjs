// module/apps/sector/webway/controller/controller-events-stage.mjs
// Интерактивная обвязка 3D и 2D событий холста Паутины (Уровень 1 + делегирование Уровню 2).

import { cancelWorkshopDrag } from "../workshop/session.mjs";
import {
  WEBWAY_ZONE_KINDS, generateNodeName, generateZoneName, generateSpecialTerritoryProfile
} from "../webway-catalog.mjs";
import {
  makeWebwayId, findWebwayPath, isVaultOfThousandPaths, VAULT_OF_THOUSAND_PATHS_NAME
} from "../webway-model.mjs";
import { webwaySphereRadius, nodeWorldY, zoneWorldY } from "../webway-meshes-gl.mjs";
import { fitWebwayCamera, screenToWebway, hitTestWebway } from "../webway-canvas.mjs";
import { hitTestWebway3D } from "../webway-overlay2d.mjs";
import {
  DEG, ST, currentWebway, editableWebway, getProjectedView, is3DActive, persistWebway,
  deleteItemFromWebway, intersectCameraPlane, clampWorldPointInSphere,
  screenToSafePlacement3D, findAutoLinkTarget, getStageRectCached, configureCam3D
} from "./controller-state.mjs";
import { openPocket3D } from "./controller-hud.mjs";
import { enterDiorama } from "./controller-diorama.mjs";
import { drawFrame, startLoop, renderChromeAndCanvas } from "./controller-render.mjs";
import { commitCorridorBetween } from "./controller-actions-view.mjs";
import {
  handleDioramaWheel, handleDioramaContextMenu,
  handleDioramaPointerDown, handleDioramaPointerMove, handleDioramaPointerUp
} from "./controller-events-diorama.mjs";
import { flushFocusedInspectorField } from "./controller-events-dom.mjs";

export function wireWebwayStageEvents(host) {
  const stage = host.querySelector(".ww-stage");
  const surfaces = [host.querySelector(".ww-ov2d"), host.querySelector(".ww-canvas")].filter(Boolean);

  const eventCoords = (ev, fresh = false) => {
    const rect = getStageRectCached(stage, fresh);
    const sx = ev.clientX - rect.left;
    const sy = ev.clientY - rect.top;
    const W = currentWebway();
    if (is3DActive()) {
      configureCam3D(W, stage);
      const [ax, ay] = ST.cam3d.screenToAtlas(sx, sy);
      return { sx, sy, rect, W, world: { x: ax, y: ay } };
    }
    if (!ST.cam2d) ST.cam2d = fitWebwayCamera(W, rect.width, rect.height);
    return { sx, sy, rect, W, world: screenToWebway(sx, sy, ST.cam2d, rect.width, rect.height) };
  };

  const hitTestAt = (sx, sy, world, W, view) => {
    if (is3DActive()) return hitTestWebway3D(sx, sy, ST.cam3d, W, view, ST.webwayLabelBoxes, ST.layers);
    const box = ST.webwayLabelBoxes?.find(b => sx >= b.x1 && sx <= b.x2 && sy >= b.y1 && sy <= b.y2);
    if (box) {
      const item = view._nodeMap?.get(box.id) || view.nodes.find(n => n.id === box.id);
      if (item) return { kind: "node", id: item.id, item };
    }
    return hitTestWebway(world.x, world.y, view, ST.cam2d?.zoom || 1, ST.layers);
  };

  const flushField = () => flushFocusedInspectorField(host);

  for (const surf of surfaces) {
    surf.addEventListener("wheel", ev => {
      ev.preventDefault();
      if (ST.level === 2) {
        handleDioramaWheel(ev, host);
        return;
      }
      const { sx, sy, rect, world } = eventCoords(ev, true);
      if (is3DActive()) {
        // Для 3D-сферы Паутины зум идёт строго вдоль луча взгляда без рывков к плоскости y=0!
        ST.cam3d.impulseZoom(ev.deltaY * 1.25, Number.NaN, Number.NaN, ev.deltaMode);
        ST.dirtyFrame = true;
        startLoop();
        return;
      }
      const factor = ev.deltaY < 0 ? 1.14 : 0.87;
      const nextZoom = Math.max(0.22, Math.min(2.6, ST.cam2d.zoom * factor));
      ST.cam2d = {
        zoom: nextZoom,
        x: world.x - (sx - rect.width * 0.5) / nextZoom,
        y: world.y - (sy - rect.height * 0.5) / nextZoom
      };
      drawFrame();
    }, { passive: false });

    surf.addEventListener("contextmenu", ev => {
      ev.preventDefault();
      if (ST.lastRightDragged) {
        ST.lastRightDragged = false;
        return;
      }
      if (ST.level === 2) {
        handleDioramaContextMenu(host);
        return;
      }
      if (ST.corridorFrom) {
        ST.corridorFrom = null;
        renderChromeAndCanvas(host, ST.ctx);
      } else if (ST.tool !== "select" && game.user?.isGM && !ST.asPlayer) {
        ST.tool = "select";
        ST.ghost3d = null;
        renderChromeAndCanvas(host, ST.ctx);
      }
    });

    surf.addEventListener("pointerdown", async ev => {
      if (ST.level === 2) {
        await handleDioramaPointerDown(ev, surf, stage, host, flushField);
        return;
      }
      if (ev.button === 0) await flushField();
      const isGM = Boolean(game.user?.isGM);
      const showAll = isGM && !ST.asPlayer;
      const { sx, sy, W, world } = eventCoords(ev, true);
      ST.cursorSx = sx;
      ST.cursorSy = sy;
      ST.cursor = world;
      const view = getProjectedView(W, isGM, ST.asPlayer);

      // ПКМ или Shift+ЛКМ в 3D → орбитальное вращение 360° и наклон камеры!
      if (is3DActive() && (ev.button === 2 || (ev.button === 0 && ev.shiftKey))) {
        ST.lastRightDragged = false;
        ST.drag = { mode: "orbit", sx, sy, lastX: sx, lastY: sy, moved: false, isRight: ev.button === 2 };
        surf.setPointerCapture?.(ev.pointerId);
        surf.classList.add("is-drag");
        return;
      }
      // СКМ (или ПКМ в 2D) → панорамирование
      if (ev.button === 1 || (!is3DActive() && ev.button === 2)) {
        ST.lastRightDragged = false;
        ST.drag = { mode: "pan", sx, sy, lastX: sx, lastY: sy, lastT: performance.now(), camX: ST.cam2d?.x || 0, camY: ST.cam2d?.y || 0, moved: false, isRight: ev.button === 2 };
        surf.setPointerCapture?.(ev.pointerId);
        surf.classList.add("is-drag");
        return;
      }
      if (ev.button !== 0) return;

      const hit = hitTestAt(sx, sy, world, W, view);

      // Режим прокладки маршрута по габариту
      if (ST.pathMode) {
        if (hit?.kind === "node") {
          if (!ST.pathFrom || (ST.pathFrom && ST.pathTo)) {
            ST.pathFrom = hit.id;
            ST.pathTo = null;
            ST.pathResult = null;
          } else if (hit.id !== ST.pathFrom) {
            ST.pathTo = hit.id;
            ST.pathResult = findWebwayPath(W, ST.pathFrom, ST.pathTo, {
              minWidth: ST.pathWidth, isGM, asPlayer: ST.asPlayer
            });
          }
          renderChromeAndCanvas(host, ST.ctx);
        } else {
          ST.drag = { mode: "pan", sx, sy, lastX: sx, lastY: sy, lastT: performance.now(), camX: ST.cam2d?.x || 0, camY: ST.cam2d?.y || 0, moved: false };
          surf.setPointerCapture?.(ev.pointerId);
        }
        return;
      }

      // Инструмент: Узел — ставится ТОЧНО под курсором (без случайных скачков Y и вылетов за горизонт!)
      if (showAll && ST.tool === "node") {
        const editW = editableWebway();
        const kind = ST.nodeKind || "webwayGate";
        const used = new Set(editW.nodes.map(n => n.name));
        if (editW.nodes.some(n => isVaultOfThousandPaths(n))) used.add(VAULT_OF_THOUSAND_PATHS_NAME);
        let sp = null, owner = ST.nodeOwner || "";
        let name = generateNodeName(kind, Math.random, used);
        if (kind === "special") {
          const prof = generateSpecialTerritoryProfile("", Math.random);
          name = prof.name;
          owner = owner || prof.owner;
          sp = {
            archetypeKey: prof.archetypeKey, category: prof.category, icon: prof.icon,
            color: prof.color, halls: prof.halls, mechanics: prof.mechanics, hook: prof.hook
          };
        }
        let nx, ny, nz;
        if (is3DActive()) {
          const pos3 = screenToSafePlacement3D(sx, sy, editW, ST.nodeLayer || "auto");
          nx = pos3.x; ny = pos3.y; nz = pos3.z;
        } else {
          const cw = editW.width || 2200, ch = editW.height || 2200;
          const sphR = webwaySphereRadius(editW);
          nx = Math.max(80, Math.min(cw - 80, Math.round(world.x)));
          ny = Math.max(80, Math.min(ch - 80, Math.round(world.y)));
          nz = ST.nodeLayer === "upper" ? Math.round(sphR * 0.38) : (ST.nodeLayer === "lower" ? Math.round(-sphR * 0.38) : 0);
        }
        const rev = Boolean(ST.newRevealed !== false);
        const newNode = {
          id: makeWebwayId("wn"), kind,
          x: nx, y: ny, z: nz,
          name, stability: kind === "warpRift" ? "breached" : ST.stability,
          owner, deadEnd: kind === "deadEnd", deadEndRevealed: false,
          revealed: rev, gmOnly: false, special: sp
        };
        const nearest = (ST.nodeAutoLink && editW.nodes.length) ? findAutoLinkTarget(editW, nx, ny, nz, 760) : null;
        editW.nodes.push(newNode);
        if (nearest) {
          editW.edges.push({
            id: makeWebwayId("we"), a: nearest.id, b: newNode.id,
            widthClass: ST.corridorWidth || "medium",
            stability: newNode.stability === "breached" ? "breached" : ST.stability,
            isNexusLink: false,
            isDeadEnd: Boolean(nearest.deadEnd || newNode.deadEnd),
            revealed: rev, bend: Math.round(Number(ST.corridorBend) || 0)
          });
        }
        ST.sel = { kind: "node", id: newNode.id };
        await persistWebway(editW);
        return;
      }

      // Инструмент: Коридор — работает И кликом А → Б, И перетаскиванием от А к Б!
      if (showAll && ST.tool === "corridor") {
        if (hit?.kind !== "node") {
          if (ST.corridorFrom) {
            ST.corridorFrom = null;
            renderChromeAndCanvas(host, ST.ctx);
          } else {
            ST.drag = { mode: "pan", sx, sy, lastX: sx, lastY: sy, lastT: performance.now(), camX: ST.cam2d?.x || 0, camY: ST.cam2d?.y || 0, moved: false };
            surf.setPointerCapture?.(ev.pointerId);
            surf.classList.add("is-drag");
          }
          return;
        }
        if (!ST.corridorFrom) {
          ST.corridorFrom = hit.id;
          ST.drag = { mode: "corridorDrag", fromId: hit.id, sx, sy, moved: false };
          surf.setPointerCapture?.(ev.pointerId);
          renderChromeAndCanvas(host, ST.ctx);
          return;
        }
        if (ST.corridorFrom === hit.id) {
          ST.corridorFrom = null;
          renderChromeAndCanvas(host, ST.ctx);
          return;
        }
        await commitCorridorBetween(ST.corridorFrom, hit.id, host);
        return;
      }

      // Инструмент: Зона — клик ставит стандартную зону, а зажатие и растягивание задаёт точный размер!
      if (showAll && ST.tool === "zone") {
        let zx, zy, zElev;
        if (is3DActive()) {
          const p3 = screenToSafePlacement3D(sx, sy, W, ST.nodeLayer || "auto");
          zx = p3.x; zy = p3.y; zElev = p3.z;
        } else {
          const sphR = webwaySphereRadius(W);
          zx = Math.round(world.x);
          zy = Math.round(world.y);
          zElev = ST.nodeLayer === "upper" ? Math.round(sphR * 0.38) : (ST.nodeLayer === "lower" ? Math.round(-sphR * 0.38) : 0);
        }
        ST.draftZone = { kind: ST.zoneKind, x: zx, y: zy, z: zElev, rx: 180, ry: 140, rot: Number(ST.zoneRot) || 0 };
        ST.drag = { mode: "zoneDraw", sx, sy, startX: zx, startY: zy, planeY: zElev, moved: false };
        surf.setPointerCapture?.(ev.pointerId);
        drawFrame();
        return;
      }

      // Инструмент: Кисть стабильности (1 клик перекрашивает стабильность узла или коридора!)
      if (showAll && ST.tool === "stability") {
        if (!hit || (hit.kind !== "node" && hit.kind !== "edge")) {
          ST.drag = { mode: "pan", sx, sy, lastX: sx, lastY: sy, lastT: performance.now(), camX: ST.cam2d?.x || 0, camY: ST.cam2d?.y || 0, moved: false };
          surf.setPointerCapture?.(ev.pointerId);
          return;
        }
        const editW = editableWebway();
        const target = hit.kind === "node"
          ? editW.nodes.find(x => x.id === hit.id)
          : editW.edges.find(x => x.id === hit.id);
        if (target && target.stability !== ST.stability) {
          target.stability = ST.stability;
          ST.sel = { kind: hit.kind, id: hit.id };
          await persistWebway(editW);
        } else if (target) {
          ST.sel = { kind: hit.kind, id: hit.id };
          renderChromeAndCanvas(host, ST.ctx);
        }
        return;
      }

      // Инструмент: Кисть тумана (чёткое переключение видимости с очисткой gmOnly и уведомлением)
      if (showAll && ST.tool === "fog") {
        if (!hit) {
          ST.drag = { mode: "pan", sx, sy, lastX: sx, lastY: sy, lastT: performance.now(), camX: ST.cam2d?.x || 0, camY: ST.cam2d?.y || 0, moved: false };
          surf.setPointerCapture?.(ev.pointerId);
          return;
        }
        const editW = editableWebway();
        let statusMsg = "";
        if (hit.kind === "node") {
          const rn = editW.nodes.find(x => x.id === hit.id);
          if (rn) {
            if (rn.deadEnd && rn.revealed && !rn.deadEndRevealed) {
              rn.deadEndRevealed = true;
              rn.gmOnly = false;
              statusMsg = `Тупик «${rn.name}»: обрыв раскрыт игрокам.`;
            } else {
              const nextVis = rn.gmOnly ? true : !rn.revealed;
              rn.revealed = nextVis;
              if (nextVis) rn.gmOnly = false;
              else if (rn.deadEnd) rn.deadEndRevealed = false;
              statusMsg = nextVis ? `Узел «${rn.name}» открыт игрокам.` : `Узел «${rn.name}» скрыт под туманом.`;
            }
            ST.sel = { kind: "node", id: rn.id };
            await persistWebway(editW);
          }
        } else if (hit.kind === "edge") {
          const re = editW.edges.find(x => x.id === hit.id);
          if (re) {
            const nextVis = re.gmOnly ? true : !re.revealed;
            re.revealed = nextVis;
            if (nextVis) re.gmOnly = false;
            ST.sel = { kind: "edge", id: re.id };
            statusMsg = nextVis ? "Коридор открыт игрокам." : "Коридор скрыт под туманом.";
            await persistWebway(editW);
          }
        } else if (hit.kind === "zone") {
          const rz = editW.zones.find(x => x.id === hit.id);
          if (rz) {
            const nextVis = rz.gmOnly ? true : !rz.revealed;
            rz.revealed = nextVis;
            if (nextVis) rz.gmOnly = false;
            ST.sel = { kind: "zone", id: rz.id };
            statusMsg = nextVis ? `Зона «${rz.name}» открыта игрокам.` : `Зона «${rz.name}» скрыта под туманом.`;
            await persistWebway(editW);
          }
        }
        if (statusMsg) ui.notifications?.info(statusMsg);
        return;
      }

      // Инструмент: Ластик
      if (showAll && ST.tool === "erase") {
        if (!hit) {
          ST.drag = { mode: "pan", sx, sy, lastX: sx, lastY: sy, lastT: performance.now(), camX: ST.cam2d?.x || 0, camY: ST.cam2d?.y || 0, moved: false };
          surf.setPointerCapture?.(ev.pointerId);
          return;
        }
        const editW = editableWebway();
        deleteItemFromWebway(editW, hit.kind, hit.id);
        if (ST.sel?.id === hit.id) ST.sel = null;
        await persistWebway(editW);
        return;
      }

      // Режим Выбора: выделение, стабильное 3D/2D-перетаскивание узла/зоны (Alt+ЛКМ — высота 3D) или панорамирование
      if (hit) {
        ST.sel = { kind: hit.kind, id: hit.id };
        if (showAll && (hit.kind === "node" || hit.kind === "zone")) {
          const snapW = editableWebway();
          const raw = hit.kind === "node"
            ? snapW.nodes.find(x => x.id === hit.id)
            : snapW.zones.find(x => x.id === hit.id);
          if (raw) {
            const cw = snapW.width || 2200, ch = snapW.height || 2200;
            const planeY = hit.kind === "node"
              ? nodeWorldY(raw, snapW)
              : zoneWorldY(raw, view.nodes, snapW);
            const wx0 = raw.x - cw * 0.5;
            const wz0 = raw.y - ch * 0.5;
            // При пологом наклоне (<52°) тащим в плоскости экрана (объект приклеен к курсору и никогда не улетает за горизонт!)
            const useHoriz3D = is3DActive() && !ev.altKey && Math.abs(ST.cam3d.pitch) >= 52 * DEG;
            let ox = 0, oy = 0, oz = 0;
            if (is3DActive()) {
              if (useHoriz3D) {
                const [ax, ay] = ST.cam3d.screenToAtlas(sx, sy, planeY);
                ox = ax - raw.x; oy = ay - raw.y;
              } else {
                const [px, py, pz] = intersectCameraPlane(ST.cam3d, sx, sy, wx0, planeY, wz0);
                ox = px - wx0; oy = py - planeY; oz = pz - wz0;
              }
            } else {
              ox = world.x - raw.x; oy = world.y - raw.y;
            }
            ST.drag = {
              mode: hit.kind, id: hit.id,
              planeY, wx0, wz0,
              altY: Boolean(ev.altKey && is3DActive()),
              useHoriz3D,
              sx, sy,
              ox, oy, oz,
              moved: false, snapshot: snapW
            };
            surf.setPointerCapture?.(ev.pointerId);
          }
        }
        renderChromeAndCanvas(host, ST.ctx);
      } else {
        ST.sel = null;
        ST.drag = { mode: "pan", sx, sy, lastX: sx, lastY: sy, lastT: performance.now(), camX: ST.cam2d?.x || 0, camY: ST.cam2d?.y || 0, moved: false };
        surf.setPointerCapture?.(ev.pointerId);
        surf.classList.add("is-drag");
        renderChromeAndCanvas(host, ST.ctx);
      }
    });

    surf.addEventListener("pointermove", ev => {
      if (ST.level === 2) {
        handleDioramaPointerMove(ev, surf, stage);
        return;
      }
      const { sx, sy, W, world } = eventCoords(ev);
      ST.cursor = world;
      ST.cursorSx = sx;
      ST.cursorSy = sy;
      const isGM = Boolean(game.user?.isGM);
      const showAll = isGM && !ST.asPlayer;

      if (ST.drag) {
        if (ST.drag.mode === "orbit" && is3DActive()) {
          const dx = sx - ST.drag.lastX, dy = sy - ST.drag.lastY;
          ST.drag.lastX = sx; ST.drag.lastY = sy;
          ST.cam3d.orbitByPixels(dx, dy);
          ST.camPreset = "";
          if (!ST.drag.moved && Math.hypot(sx - ST.drag.sx, sy - ST.drag.sy) > 4) {
            ST.drag.moved = true;
            if (ST.drag.isRight) ST.lastRightDragged = true;
          }
          ST.dirtyFrame = true;
          if (!ST.raf || ST.paused) drawFrame();
          return;
        }
        if (ST.drag.mode === "pan") {
          if (is3DActive()) {
            const now = performance.now();
            const dt = (now - (ST.drag.lastT || now)) / 1000;
            ST.cam3d.panByScreenDelta(ST.drag.lastX, ST.drag.lastY, sx, sy, dt);
            ST.drag.lastX = sx; ST.drag.lastY = sy; ST.drag.lastT = now;
          } else {
            ST.cam2d.x = ST.drag.camX - (sx - ST.drag.sx) / ST.cam2d.zoom;
            ST.cam2d.y = ST.drag.camY - (sy - ST.drag.sy) / ST.cam2d.zoom;
          }
          if (!ST.drag.moved && Math.hypot(sx - ST.drag.sx, sy - ST.drag.sy) > 4) {
            ST.drag.moved = true;
            if (ST.drag.isRight) ST.lastRightDragged = true;
          }
          ST.dirtyFrame = true;
          if (!ST.raf || ST.paused) drawFrame();
          return;
        }
        if (ST.drag.mode === "corridorDrag") {
          if (!ST.drag.moved && Math.hypot(sx - ST.drag.sx, sy - ST.drag.sy) > 7) {
            ST.drag.moved = true;
          }
          const view = getProjectedView(W, isGM, ST.asPlayer);
          const h = hitTestAt(sx, sy, world, W, view);
          ST.hover = h ? { kind: h.kind, id: h.id } : null;
          ST.dirtyFrame = true;
          if (!ST.raf || ST.paused) drawFrame();
          return;
        }
        if (ST.drag.mode === "zoneDraw" && ST.draftZone) {
          if (Math.hypot(sx - ST.drag.sx, sy - ST.drag.sy) > 8) ST.drag.moved = true;
          if (ST.drag.moved) {
            if (is3DActive()) {
              const cw = W.width || 2200, ch = W.height || 2200;
              const [px, , pz] = intersectCameraPlane(ST.cam3d, sx, sy, ST.drag.startX - cw * 0.5, ST.drag.planeY || 0, ST.drag.startY - ch * 0.5);
              const ax = cw * 0.5 + px, ay = ch * 0.5 + pz;
              ST.draftZone.rx = Math.max(70, Math.min(620, Math.round(Math.abs(ax - ST.drag.startX))));
              ST.draftZone.ry = Math.max(60, Math.min(520, Math.round(Math.abs(ay - ST.drag.startY))));
            } else {
              ST.draftZone.rx = Math.max(70, Math.min(620, Math.round(Math.abs(world.x - ST.drag.startX))));
              ST.draftZone.ry = Math.max(60, Math.min(520, Math.round(Math.abs(world.y - ST.drag.startY))));
            }
          }
          ST.dirtyFrame = true;
          if (!ST.raf || ST.paused) drawFrame();
          return;
        }
        if (ST.drag.mode === "node" || ST.drag.mode === "zone") {
          if (!ST.drag.moved && Math.hypot(sx - (ST.drag.sx ?? sx), sy - (ST.drag.sy ?? sy)) < 5) {
            return;
          }
          const snapW = ST.drag.snapshot;
          const list = ST.drag.mode === "node" ? snapW.nodes : snapW.zones;
          const target = list.find(x => x.id === ST.drag.id);
          if (target) {
            if (is3DActive()) {
              if (ST.drag.altY) {
                // Alt+ЛКМ — чистая регулировка высоты 3D-яруса (Y) по вертикальному движению мыши
                const pxPerUnit = Math.max(0.12, ST.cam3d.vh / (2 * ST.cam3d.tanHalfY * Math.max(250, ST.cam3d.dist)));
                const maxY = Math.round(webwaySphereRadius(snapW) * 0.80);
                target.z = Math.max(-maxY, Math.min(maxY, Math.round(ST.drag.planeY - (sy - ST.drag.sy) / pxPerUnit)));
              } else if (ST.drag.useHoriz3D) {
                const cw = snapW.width || 2200, ch = snapW.height || 2200;
                const [ax, ay] = ST.cam3d.screenToAtlas(sx, sy, ST.drag.planeY || 0);
                const clamped = clampWorldPointInSphere((ax - ST.drag.ox) - cw * 0.5, ST.drag.planeY, (ay - ST.drag.oy) - ch * 0.5, snapW);
                target.x = clamped.x;
                target.y = clamped.y;
                target.z = Math.round(ST.drag.planeY);
              } else {
                // Свободное 3D-перемещение строго в плоскости экрана — объект приклеен к курсору и никогда не улетает!
                const [px, py, pz] = intersectCameraPlane(ST.cam3d, sx, sy, ST.drag.wx0, ST.drag.planeY, ST.drag.wz0);
                const clamped = clampWorldPointInSphere(px - ST.drag.ox, py - ST.drag.oy, pz - ST.drag.oz, snapW);
                target.x = clamped.x;
                target.y = clamped.y;
                target.z = clamped.z;
              }
            } else {
              const cw = snapW.width || 2200, ch = snapW.height || 2200;
              target.x = Math.max(70, Math.min(cw - 70, Math.round(world.x - ST.drag.ox)));
              target.y = Math.max(70, Math.min(ch - 70, Math.round(world.y - ST.drag.oy)));
            }
            ST.drag.moved = true;
            ST.dirtyFrame = true;
            if (!ST.raf || ST.paused) drawFrame(snapW);
          }
          return;
        }
      }

      // Живой призрачный предпросмотр постановки узла (и линии авто-связи) прямо под курсором!
      if (showAll && ST.tool === "node") {
        let gx, gy, gz;
        if (is3DActive()) {
          const p3 = screenToSafePlacement3D(sx, sy, W, ST.nodeLayer || "auto");
          gx = p3.x; gy = p3.y; gz = p3.z;
        } else {
          const sphR = webwaySphereRadius(W);
          gx = Math.round(world.x);
          gy = Math.round(world.y);
          gz = ST.nodeLayer === "upper" ? Math.round(sphR * 0.38) : (ST.nodeLayer === "lower" ? Math.round(-sphR * 0.38) : 0);
        }
        const near = ST.nodeAutoLink ? findAutoLinkTarget(W, gx, gy, gz, 760) : null;
        ST.ghost3d = { x: gx, y: gy, z: gz, autoLinkId: near?.id || "" };
        ST.dirtyFrame = true;
        if (!ST.raf || ST.paused) drawFrame();
        return;
      } else if (ST.ghost3d) {
        ST.ghost3d = null;
      }

      // Троттлинг 3D hover-пикинга (~30 Гц) спасает главный поток на игровых мышках 500–1000 Гц
      const now = performance.now();
      if (!ST.corridorFrom && now - ST.lastHoverAt < 32) return;
      ST.lastHoverAt = now;

      const view = getProjectedView(W, isGM, ST.asPlayer);
      const h = hitTestAt(sx, sy, world, W, view);
      const nextKey = h ? `${h.kind}:${h.id}` : "";
      const prevKey = ST.hover ? `${ST.hover.kind}:${ST.hover.id}` : "";
      if (nextKey !== prevKey || ST.corridorFrom) {
        ST.hover = h ? { kind: h.kind, id: h.id } : null;
        ST.dirtyFrame = true;
        if (!ST.raf || ST.paused) drawFrame();
      }
    });

    surf.addEventListener("pointerleave", () => {
      if(ST.city?.workshop?.brushPoint&&!ST.drag){ST.city.workshop.brushPoint=null;ST.dirtyFrame=true;if(!ST.raf||ST.paused)drawFrame();}
      if (ST.ghost3d || ST.dioramaGhost) {
        ST.ghost3d = null;
        ST.dioramaGhost = null;
        ST.dirtyFrame = true;
        if (!ST.raf || ST.paused) drawFrame();
      }
    });

    const cancelDrag = () => {
      surf.classList.remove("is-drag");
      if(ST.drag?.mode?.startsWith("wk-")&&ST.city?.workshop){
        cancelWorkshopDrag(ST);
        renderChromeAndCanvas(host,ST.ctx);return;
      }
      if (ST.drag || ST.draftZone) {
        ST.drag = null;
        ST.draftZone = null;
        ST.dirtyFrame = true;
        if (!ST.raf || ST.paused) drawFrame();
      }
    };
    surf.addEventListener("pointercancel", cancelDrag);

    surf.addEventListener("pointerup", async ev => {
      surf.classList.remove("is-drag");
      const drag = ST.drag;
      ST.drag = null;
      if (!drag) return;
      if (ST.level === 2) {
        await handleDioramaPointerUp(ev, stage, host, drag);
        return;
      }

      if (drag.mode === "corridorDrag") {
        if (drag.moved) {
          const { sx, sy, W, world } = eventCoords(ev, true);
          const isGM = Boolean(game.user?.isGM);
          const view = getProjectedView(W, isGM, ST.asPlayer);
          const hit = hitTestAt(sx, sy, world, W, view);
          if (hit?.kind === "node" && hit.id !== drag.fromId) {
            await commitCorridorBetween(drag.fromId, hit.id, host);
          }
        }
        return;
      }

      if (drag.mode === "zoneDraw" && ST.draftZone) {
        const dz = ST.draftZone;
        ST.draftZone = null;
        const editW = editableWebway();
        const def = WEBWAY_ZONE_KINDS[dz.kind] || WEBWAY_ZONE_KINDS.breached;
        const rx = drag.moved ? Math.max(85, Math.round(dz.rx)) : 190;
        const ry = drag.moved ? Math.max(70, Math.round(dz.ry)) : 150;
        const zone = {
          id: makeWebwayId("wz"), kind: dz.kind,
          name: generateZoneName(dz.kind, Math.random),
          x: Math.round(dz.x), y: Math.round(dz.y), z: Math.round(Number(dz.z) || 0),
          rx, ry,
          rot: Number(ST.zoneRot) || 0, veilShift: def.veilShift, enemyMult: def.enemyMult, navMod: def.navMod,
          revealed: Boolean(ST.zoneReveal), gmOnly: false, desc: def.desc
        };
        editW.zones.push(zone);
        ST.sel = { kind: "zone", id: zone.id };
        await persistWebway(editW);
        return;
      }

      if (drag.mode === "node" || drag.mode === "zone") {
        ST.dirtyFrame = true;
        if (drag.moved && drag.snapshot) {
          await persistWebway(drag.snapshot);
        }
      }
    });

    surf.addEventListener("dblclick", async ev => {
      if (ST.level === 2 || ST.transitioning || ST.pathMode) return;
      const isGM = Boolean(game.user?.isGM);
      if (isGM && !ST.asPlayer && ST.tool !== "select") return;
      ev.preventDefault();
      ST.drag = null;
      const { sx, sy, W, world } = eventCoords(ev, true);
      const view = getProjectedView(W, isGM, ST.asPlayer);
      let hit = hitTestAt(sx, sy, world, W, view);
      // Если первый клик уже выбрал узел прямо под курсором, страхуем двойной клик по нему
      if ((!hit || hit.kind !== "node") && ST.sel?.kind === "node") {
        const selNode = view.nodes.find(n => n.id === ST.sel.id);
        if (selNode && is3DActive()) {
          const pr = ST.cam3d.projectAtlas(selNode.x, selNode.y, nodeWorldY(selNode, W) + 12);
          if (pr.visible && Math.hypot(sx - pr.x, sy - pr.y) <= 64) {
            hit = { kind: "node", id: selNode.id, item: selNode };
          }
        }
      }
      if (hit?.kind !== "node" || hit.item._maskedDeadEnd) return;
      if (hit.item.kind === "pocket" && hit.item.pocketSystemId) {
        await openPocket3D(hit.item);
      } else {
        await enterDiorama(hit.item, host);
      }
    });
  }
}
