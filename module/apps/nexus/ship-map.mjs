// module/apps/nexus/ship-map.mjs
// ════════════════════════════════════════════════════════════════════════
//  Интерактивный контроллер «Карты корабля» внутри окна «Нексус Сцен»:
//   • полноширинный 90° холст с нативным качеством (без размытия transform на 100%) + зум/панорамирование;
//   • автоматический темп смешанного отряда (Астартес + человек → по самому медленному / маглев);
//   • живой ортогональный SVG-маршрут при наведении на маяк или родную карточку Нексуса;
//   • Drag & Drop узлов по корпусу и слияние комнат из лотка в Сектора-хабы;
//   • просторный диалог «Настройка корпуса» (90° галерея, FilePicker, актёр корабля).
// ════════════════════════════════════════════════════════════════════════

import {
  getGroup,
  addSceneToGroup,
  setGroupMode,
  updateGroupShipMap,
  createShipMapNode,
  moveShipMapNode,
  addSceneToShipMapNode,
  removeSceneFromShipMapNode,
  renameShipMapNode,
  setShipMapNodeDeck,
  deleteShipMapNode,
  autoPopulateShipMap
} from "../../constants/scene-nexus.mjs";
import {
  SHIP_MAP_HULLS,
  SHIP_MAP_SPEEDS,
  SHIP_MAP_SPEED_ORDER,
  SHIP_MAP_ALERTS,
  SHIP_MAP_ALERT_ORDER,
  normalizeShipMap,
  normalizeSpeedKey,
  computeShipTransit,
  resolvePartySpeedProfile,
  inferShipLengthFromActor
} from "../../constants/ship-map.mjs";
import { resolveTeleportTokens } from "./teleport.mjs";
import { esc } from "../../helpers/html.mjs";

const _dialogV2 = () => globalThis.foundry?.applications?.api?.DialogV2;
const _filePicker = () => globalThis.foundry?.applications?.apps?.FilePicker?.implementation || globalThis.FilePicker;

/** Отправляет в чат Foundry оформленную карточку перехода по кораблю. */
export async function postShipRouteToChat({ groupName, fromName, toName, transit, travelers = "" } = {}) {
  if (!transit || !globalThis.ChatMessage?.create) return;
  const sub = transit.sameSector
    ? "Соседний отсек в том же секторе"
    : `${esc(transit.distText)} · ${esc(transit.tierText)}`;
  const who = travelers ? `<div class="wh-sm-chat-who"><i class="fa-solid fa-users"></i> ${esc(travelers)}</div>` : "";
  const warn = transit.transitDisabled
    ? `<div class="wh-sm-chat-warn"><i class="fa-solid fa-triangle-exclamation"></i> Аварийный режим: маглев и турболифты отключены, переход пешком.</div>`
    : "";
  const content = `<div class="wh-sm-chat-card">
    <div class="wh-sm-chat-head">
      <i class="fa-solid fa-route"></i>
      <span>${esc(groupName || "Корабль")} — Переход по палубам</span>
    </div>
    <div class="wh-sm-chat-route"><b>${esc(fromName || "—")}</b> <span class="wh-sm-chat-arr">→</span> <b>${esc(toName || "—")}</b></div>
    <div class="wh-sm-chat-meta">
      <span>${sub}</span>
      <span class="wh-sm-chat-time"><i class="fa-regular fa-clock"></i> ${esc(transit.timeText)}</span>
    </div>
    <div class="wh-sm-chat-mode">${esc(transit.speedLabel)} · ${esc(transit.alertLabel)}</div>
    ${who}${warn}
  </div>`;
  try {
    await ChatMessage.create({
      user: game.user.id,
      speaker: { alias: groupName || "Корабельный ауспекс" },
      content
    });
  } catch (err) {
    console.error("Warhammer DBC | ShipMap postShipRouteToChat:", err);
  }
}

/** Просторный диалог ГМ «Настройка корпуса корабля» без обрезания карточек. */
export async function openShipMapConfigDialog(groupId, onSaved) {
  const DialogV2 = _dialogV2();
  const g = getGroup(groupId);
  if (!g || !DialogV2) return;
  const sm = normalizeShipMap(g.shipMap);

  const ships = [...(game.actors?.values?.() ?? [])]
    .filter(a => a.type === "ship")
    .sort((a, b) => a.name.localeCompare(b.name, "ru"));

  const hullCardsHtml = SHIP_MAP_HULLS.map(h => {
    const active = h.id === sm.hullPreset ? "on" : "";
    const preview = h.img
      ? `<div class="wh-sm-hcard-img"><img src="${esc(h.img)}" alt="" loading="lazy"/></div>`
      : `<div class="wh-sm-hcard-img is-icon"><i class="fa-solid ${h.id === "schematic" ? "fa-drafting-compass" : "fa-folder-open"}"></i><span>${h.id === "schematic" ? "Векторная схема 90°" : "Свой файл"}</span></div>`;
    return `<div class="wh-sm-hcard ${active}" role="button" tabindex="0" data-hull-pick="${esc(h.id)}" data-hull-len="${h.lengthKm}" data-hull-h="${h.heightKm}">
      ${preview}
      <div class="wh-sm-hcard-foot">
        <div class="wh-sm-hcard-lbl" title="${esc(h.label)}">${esc(h.label)}</div>
        <div class="wh-sm-hcard-sub">${esc(h.cls)} · ${h.lengthKm} км</div>
      </div>
      <span class="wh-sm-hcard-chk"><i class="fa-solid fa-check"></i></span>
    </div>`;
  }).join("");

  const content = `<div class="wh-sm-cfg-dlg">
    <input type="hidden" name="hullPreset" value="${esc(sm.hullPreset)}"/>

    <div class="wh-sm-cfg-sec">
      <div class="wh-sm-cfg-lbl">Профиль корпуса (90° вид сбоку)</div>
      <div class="wh-sm-hcard-grid">${hullCardsHtml}</div>
    </div>

    <div class="wh-sm-cfg-custom ${sm.hullPreset === "custom" ? "on" : ""}" data-custom-row>
      <label class="wh-sm-cfg-lbl">Свой файл корпуса (лучше всего 16:9 вид сбоку)</label>
      <div class="wh-sm-file-row">
        <input type="text" name="customImg" value="${esc(sm.customImg)}" placeholder="Путь к изображению корабля…"/>
        <button type="button" class="wh-sm-pick-btn" data-pick-img><i class="fa-solid fa-file-image"></i> Выбрать файл</button>
      </div>
    </div>

    <div class="wh-sm-cfg-grid2">
      <div class="wh-sm-cfg-field">
        <label class="wh-sm-cfg-lbl">Привязка к актёру корабля</label>
        <select name="shipActorId">
          <option value="">— Без привязки —</option>
          ${ships.map(a => `<option value="${esc(a.id)}" ${a.id === sm.shipActorId ? "selected" : ""}>${esc(a.name)}</option>`).join("")}
        </select>
      </div>
      <div class="wh-sm-cfg-field">
        <label class="wh-sm-cfg-lbl">Темп перемещения по умолчанию</label>
        <select name="defaultSpeed">
          ${SHIP_MAP_SPEED_ORDER.map(k => `<option value="${k}" ${sm.defaultSpeed === k ? "selected" : ""}>${esc(SHIP_MAP_SPEEDS[k].label)}</option>`).join("")}
        </select>
      </div>
    </div>

    <div class="wh-sm-cfg-grid3">
      <div class="wh-sm-cfg-field">
        <label class="wh-sm-cfg-lbl">Длина корпуса (км)</label>
        <input type="number" name="lengthKm" min="0.2" max="50" step="0.1" value="${sm.lengthKm}"/>
      </div>
      <div class="wh-sm-cfg-field">
        <label class="wh-sm-cfg-lbl">Высота корпуса (км)</label>
        <input type="number" name="heightKm" min="0.05" max="10" step="0.05" value="${sm.heightKm}"/>
      </div>
      <div class="wh-sm-cfg-field">
        <label class="wh-sm-cfg-lbl">Коэфф. коридоров</label>
        <input type="number" name="corridorFactor" min="1.0" max="2.5" step="0.05" value="${sm.corridorFactor}"/>
      </div>
    </div>

    <div class="wh-sm-cfg-grid2">
      <div class="wh-sm-cfg-field">
        <label class="wh-sm-cfg-lbl">Режим тревоги корабля</label>
        <select name="alertMode">
          ${SHIP_MAP_ALERT_ORDER.map(k => `<option value="${k}" ${sm.alertMode === k ? "selected" : ""}>${esc(SHIP_MAP_ALERTS[k].label)}</option>`).join("")}
        </select>
      </div>
      <div class="wh-sm-cfg-field wh-sm-cfg-checks">
        <label class="wh-sm-chk"><input type="checkbox" name="showGrid" ${sm.showGrid ? "checked" : ""}/><span>Тактическая сетка и шкала длины</span></label>
        <label class="wh-sm-chk"><input type="checkbox" name="announceTravel" ${sm.announceTravel ? "checked" : ""}/><span>Писать время перехода в чат при телепорте</span></label>
      </div>
    </div>
  </div>`;

  const res = await DialogV2.wait({
    window: { title: `Корпус корабля — ${g.name}`, icon: "fa-solid fa-shuttle-space" },
    classes: ["warhammer-dbc", "wh-sx-dlg", "wh-sm-cfg-win"],
    position: { width: 760 },
    content,
    buttons: [
      {
        action: "save",
        label: "Сохранить корпус",
        icon: "fa-solid fa-check",
        default: true,
        callback: (_ev, btn) => {
          const f = btn.form;
          return {
            hullPreset: f.elements.hullPreset?.value || "tyrant-nl",
            customImg: f.elements.customImg?.value || "",
            shipActorId: f.elements.shipActorId?.value || "",
            lengthKm: Number(f.elements.lengthKm?.value) || 5.1,
            heightKm: Number(f.elements.heightKm?.value) || 0.85,
            corridorFactor: Number(f.elements.corridorFactor?.value) || 1.25,
            defaultSpeed: normalizeSpeedKey(f.elements.defaultSpeed?.value || "walk"),
            alertMode: f.elements.alertMode?.value || "normal",
            showGrid: Boolean(f.elements.showGrid?.checked),
            announceTravel: Boolean(f.elements.announceTravel?.checked)
          };
        }
      },
      { action: "cancel", label: "Отмена", icon: "fa-solid fa-xmark", callback: () => null }
    ],
    rejectClose: false,
    render: (_ev, dlg) => {
      const root = dlg?.element ?? dlg;
      if (!root?.querySelector) return;
      const hiddenHull = root.querySelector("input[name=hullPreset]");
      const customRow = root.querySelector("[data-custom-row]");
      const customInp = root.querySelector("input[name=customImg]");
      const lenInp = root.querySelector("input[name=lengthKm]");
      const hInp = root.querySelector("input[name=heightKm]");
      const actorSel = root.querySelector("select[name=shipActorId]");

      const selectHull = (hid, applyDims = true) => {
        if (hiddenHull) hiddenHull.value = hid;
        root.querySelectorAll("[data-hull-pick]").forEach(card => {
          const on = card.dataset.hullPick === hid;
          card.classList.toggle("on", on);
          if (on && applyDims && hid !== "custom") {
            if (lenInp && card.dataset.hullLen) lenInp.value = card.dataset.hullLen;
            if (hInp && card.dataset.hullH) hInp.value = card.dataset.hullH;
          }
        });
        customRow?.classList.toggle("on", hid === "custom");
      };

      root.querySelectorAll("[data-hull-pick]").forEach(card => {
        const pick = () => selectHull(card.dataset.hullPick, true);
        card.addEventListener("click", pick);
        card.addEventListener("keydown", ev => {
          if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); pick(); }
        });
      });

      root.querySelector("[data-pick-img]")?.addEventListener("click", () => {
        const FP = _filePicker();
        if (!FP) return;
        new FP({
          type: "image",
          current: customInp?.value || "",
          callback: (pickedPath) => {
            if (customInp) customInp.value = pickedPath;
            selectHull("custom", false);
          }
        }).render(true);
      });

      actorSel?.addEventListener("change", () => {
        const act = game.actors?.get?.(actorSel.value);
        if (!act) return;
        const inferred = inferShipLengthFromActor(act);
        if (!inferred) return;
        if (lenInp) lenInp.value = String(inferred.lengthKm);
        if (hInp) hInp.value = String(inferred.heightKm);
        if (hiddenHull?.value !== "custom") selectHull(inferred.hullPreset, false);
      });
    }
  });

  if (!res) return;
  await updateGroupShipMap(groupId, res);
  ui.notifications?.info(`Настройки карты корабля «${g.name}» сохранены.`);
  if (typeof onSaved === "function") onSaved();
}

/** Привязывает все интерактивные обработчики карты корабля внутри окна Нексуса. */
export function bindShipMapListeners(el, app) {
  const isGM = game.user.isGM;

  // Закрытие открытой вертикальной панели отсека по клавише Esc (без закрытия самого Нексуса)
  if (app._smEscHandler) {
    document.removeEventListener("keydown", app._smEscHandler, true);
    app._smEscHandler = null;
  }
  const hasOpenDrawer = Object.values(app._shipStates || {}).some(s => s?.drawerOpen);
  if (hasOpenDrawer) {
    app._smEscHandler = (ev) => {
      if (ev.key !== "Escape") return;
      if (!app.rendered || !app.element?.isConnected) {
        document.removeEventListener("keydown", app._smEscHandler, true);
        app._smEscHandler = null;
        return;
      }
      let closed = false;
      for (const s of Object.values(app._shipStates || {})) {
        if (s?.drawerOpen) { s.drawerOpen = false; closed = true; }
      }
      if (closed) {
        ev.preventDefault();
        ev.stopPropagation();
        app.render(false);
      }
    };
    document.addEventListener("keydown", app._smEscHandler, true);
  }

  el.querySelectorAll("[data-sm-view]").forEach(btn => {
    btn.addEventListener("click", ev => {
      ev.stopPropagation();
      const gid = btn.dataset.smViewGroup;
      app._shipStateFor(gid).viewCards = btn.dataset.smView === "cards";
      app.render(false);
    });
  });

  if (isGM) {
    el.querySelectorAll("[data-sm-mode]").forEach(btn => {
      btn.addEventListener("click", async ev => {
        ev.stopPropagation();
        const gid = btn.dataset.smMode;
        const targetMode = btn.dataset.mode || "shipMap";
        await setGroupMode(gid, targetMode);
        if (targetMode === "shipMap") {
          const g = getGroup(gid);
          const sm = normalizeShipMap(g?.shipMap);
          if (!sm.nodes.length && (g?.sceneIds?.length || 0) > 0) {
            const placed = await autoPopulateShipMap(gid, game.scenes);
            if (placed > 0) ui.notifications?.info(`«${g.name}»: карта корабля включена, размещено отсеков — ${placed}.`);
          }
          app._shipStateFor(gid).viewCards = false;
        }
        app.render();
      });
    });

    el.querySelectorAll("[data-sm-config]").forEach(btn => {
      btn.addEventListener("click", ev => {
        ev.stopPropagation();
        openShipMapConfigDialog(btn.dataset.smConfig, () => app.render());
      });
    });
  }

  el.querySelectorAll(".wh-sm[data-sm-group]").forEach(root => {
    const gid = root.dataset.smGroup;
    const g = getGroup(gid);
    if (!g) return;
    const sm = normalizeShipMap(g.shipMap);
    const st = app._shipStateFor(gid);

    const vp = root.querySelector("[data-sm-viewport]");
    const world = root.querySelector("[data-sm-world]");
    const routeSvg = root.querySelector("[data-sm-route-svg]");
    const routePill = root.querySelector("[data-sm-route-pill]");
    const zValBtn = root.querySelector(".wh-sm-zval");

    const curSceneId = canvas?.scene?.id || game.scenes?.current?.id || "";
    const getOriginSceneId = () => {
      if (st.originSceneId && sm.nodes.some(n => n.sceneIds.includes(st.originSceneId))) return st.originSceneId;
      if (curSceneId && sm.nodes.some(n => n.sceneIds.includes(curSceneId))) return curSceneId;
      return sm.nodes[0]?.sceneIds?.[0] || "";
    };
    const getSpeed = () => normalizeSpeedKey(st.speed || sm.defaultSpeed || "walk");
    const getAlert = () => sm.alertMode || "normal";

    // На 100% НЕ ставим CSS transform, чтобы браузер рендерил 2.5K-арт попиксельно резко!
    const applyTransform = () => {
      if (!vp || !world) return;
      const z = Math.max(1, Math.min(2.8, Number(st.zoom) || 1));
      st.zoom = z;
      if (z <= 1.01) {
        st.zoom = 1; st.panX = 0; st.panY = 0;
        world.style.transform = "";
        world.style.setProperty("--inv-z", "1");
        if (zValBtn) zValBtn.textContent = "100%";
        vp.classList.remove("can-pan");
        return;
      }
      const rect = vp.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        st.panX = Math.max(rect.width * (1 - z), Math.min(0, Number(st.panX) || 0));
        st.panY = Math.max(rect.height * (1 - z), Math.min(0, Number(st.panY) || 0));
      }
      world.style.transform = `translate(${st.panX}px, ${st.panY}px) scale(${z})`;
      world.style.setProperty("--inv-z", (1 / Math.sqrt(z)).toFixed(3));
      if (zValBtn) zValBtn.textContent = `${Math.round(z * 100)}%`;
      vp.classList.add("can-pan");
    };

    const zoomAround = (factor, clientX = null, clientY = null) => {
      if (!vp) return;
      const rect = vp.getBoundingClientRect();
      const cx = clientX !== null ? (clientX - rect.left) : rect.width / 2;
      const cy = clientY !== null ? (clientY - rect.top) : rect.height / 2;
      const prevZ = Number(st.zoom) || 1;
      const nextZ = Math.max(1, Math.min(2.8, Number((prevZ * factor).toFixed(2))));
      if (nextZ === prevZ) return;
      const wx = (cx - (Number(st.panX) || 0)) / prevZ;
      const wy = (cy - (Number(st.panY) || 0)) / prevZ;
      st.zoom = nextZ;
      st.panX = cx - wx * nextZ;
      st.panY = cy - wy * nextZ;
      applyTransform();
    };

    applyTransform();

    vp?.addEventListener("wheel", ev => {
      if (ev.target.closest("[data-sm-drawer]")) return;
      ev.preventDefault();
      zoomAround(ev.deltaY < 0 ? 1.18 : 0.85, ev.clientX, ev.clientY);
    }, { passive: false });

    let panMoved = false;
    vp?.addEventListener("pointerdown", ev => {
      if (ev.button !== 0 || ev.target.closest("[data-sm-node]") || ev.target.closest(".wh-sm-corner-tools") || ev.target.closest(".wh-sm-corner-left") || ev.target.closest("[data-sm-drawer]")) return;
      panMoved = false;
      if ((Number(st.zoom) || 1) <= 1.02) return;
      vp.classList.add("panning");
      const sx = ev.clientX, sy = ev.clientY;
      const ox = Number(st.panX) || 0, oy = Number(st.panY) || 0;
      vp.setPointerCapture(ev.pointerId);
      const onMove = me => {
        if (Math.hypot(me.clientX - sx, me.clientY - sy) > 4) panMoved = true;
        st.panX = ox + (me.clientX - sx);
        st.panY = oy + (me.clientY - sy);
        applyTransform();
      };
      const onUp = () => {
        vp.classList.remove("panning");
        vp.removeEventListener("pointermove", onMove);
        vp.removeEventListener("pointerup", onUp);
        vp.removeEventListener("pointercancel", onUp);
      };
      vp.addEventListener("pointermove", onMove);
      vp.addEventListener("pointerup", onUp);
      vp.addEventListener("pointercancel", onUp);
    });

    // Клик по пустому фону корабля закрывает всплывающую панель отсека
    vp?.addEventListener("click", ev => {
      if (panMoved) { panMoved = false; return; }
      if (ev.target.closest("[data-sm-node]") || ev.target.closest("[data-sm-drawer]") || ev.target.closest(".wh-sm-corner-tools") || ev.target.closest(".wh-sm-corner-left") || ev.target.closest(".wh-sm-empty-overlay")) return;
      if (st.drawerOpen) {
        st.drawerOpen = false;
        app.render(false);
      }
    });

    root.querySelectorAll("[data-sm-zoom]").forEach(btn => {
      btn.addEventListener("click", ev => {
        ev.stopPropagation();
        const dir = Number(btn.dataset.smZoom);
        if (dir === 0) { st.zoom = 1; st.panX = 0; st.panY = 0; applyTransform(); }
        else zoomAround(dir > 0 ? 1.28 : 0.78);
      });
    });

    // ── Живой SVG-маршрут прямо на корпусе ──
    const drawRouteTo = (targetSceneId, targetNodeId = "") => {
      if (!routeSvg || !routePill) return;
      routeSvg.innerHTML = "";
      routePill.classList.add("hidden");
      root.querySelectorAll(".wh-sm-node.hover-link").forEach(n => n.classList.remove("hover-link"));

      const originId = getOriginSceneId();
      if (!originId || !targetSceneId) return;

      const origNode = sm.nodes.find(n => n.sceneIds.includes(originId));
      const tgtNode = (targetNodeId ? sm.nodes.find(n => n.id === targetNodeId) : null)
        || sm.nodes.find(n => n.sceneIds.includes(targetSceneId));
      if (!origNode || !tgtNode) return;

      const nodeEl = root.querySelector(`[data-sm-node="${CSS.escape(tgtNode.id)}"]`);
      nodeEl?.classList.add("hover-link");

      const { tokens: activeTokens } = resolveTeleportTokens();
      const speed = getSpeed();
      const alert = getAlert();
      const party = resolvePartySpeedProfile(activeTokens, speed);
      const tr = computeShipTransit(sm, g.subgroups || [], originId, targetSceneId, { speed, alert, party });
      const origName = game.scenes.get(originId)?.name || origNode.name || "Откуда";
      const tgtName = game.scenes.get(targetSceneId)?.name || tgtNode.name || "Куда";
      if (!tr) return;

      st.lastRoute = { groupName: g.name, fromName: origName, toName: tgtName, transit: tr };
      if (tr.sameSector) return;

      const origEl = root.querySelector(`[data-sm-node="${CSS.escape(origNode.id)}"]`);
      const ox = Number(origEl?.dataset.smX) || origNode.x;
      const oy = Number(origEl?.dataset.smY) || origNode.y;
      const tx = Number(nodeEl?.dataset.smX) || tgtNode.x;
      const ty = Number(nodeEl?.dataset.smY) || tgtNode.y;

      const x1 = ox * 10, y1 = oy * 5.625;
      const x2 = tx * 10, y2 = ty * 5.625;
      const elbowX = x1 + (x2 - x1) * 0.56;
      const d = Math.abs(y2 - y1) < 20
        ? `M ${x1} ${y1} L ${x2} ${y2}`
        : `M ${x1} ${y1} L ${elbowX} ${y1} L ${elbowX} ${y2} L ${x2} ${y2}`;
      const alCls = alert === "emergency" ? "emerg" : alert === "alert" ? "alert" : "";
      const shaft = Math.abs(y2 - y1) >= 20
        ? `<circle cx="${elbowX}" cy="${(y1 + y2) / 2}" r="4.5" class="wh-sm-route-lift"/>`
        : "";
      routeSvg.innerHTML = `<path d="${d}" class="wh-sm-route-glow ${alCls}"/><path d="${d}" class="wh-sm-route-line ${alCls}"/>${shaft}`;

      const mx = Math.max(12, Math.min(88, (ox + tx) / 2));
      const my = Math.max(10, Math.min(86, (oy + ty) / 2));
      routePill.style.left = `${mx}%`;
      routePill.style.top = `${my}%`;
      routePill.textContent = `${tr.distText} · ${tr.timeText}`;
      routePill.classList.remove("hidden");
    };

    // Если панель отсека открыта — держим маршрут к выбранному сектору мягко подсвеченным!
    const drawSelectedRoute = () => {
      if (st.drawerOpen && st.panelTab !== "all" && st.selectedNodeId) {
        const sel = sm.nodes.find(n => n.id === st.selectedNodeId);
        if (sel) {
          const orig = getOriginSceneId();
          const targetId = sel.sceneIds.find(id => id !== orig) || sel.sceneIds[0];
          drawRouteTo(targetId, sel.id);
          return;
        }
      }
      drawRouteTo("");
    };
    drawSelectedRoute();

    const announceIfNeeded = async (sceneId) => {
      if (!sm.announceTravel) return;
      const { tokens: activeTokens } = resolveTeleportTokens();
      if (!activeTokens.length) return;
      const originId = getOriginSceneId();
      const tr = computeShipTransit(sm, g.subgroups || [], originId, sceneId, {
        speed: getSpeed(), alert: getAlert(), tokens: activeTokens
      });
      if (!tr) return;
      await postShipRouteToChat({
        groupName: g.name,
        fromName: game.scenes.get(originId)?.name || "",
        toName: game.scenes.get(sceneId)?.name || "",
        transit: tr,
        travelers: activeTokens.map(t => t.name).join(", ")
      });
    };

    // ── Управление панелью, темпом, тревогой, поиском ──
    root.querySelectorAll("[data-sm-deck]").forEach(btn => {
      btn.addEventListener("click", () => { st.deckSubId = btn.dataset.smDeck || ""; app.render(false); });
    });
    root.querySelectorAll("[data-sm-speed-btn]").forEach(btn => {
      btn.addEventListener("click", () => { st.speed = btn.dataset.smSpeedBtn; app.render(false); });
    });
    if (isGM) {
      root.querySelectorAll("[data-sm-alert-btn]").forEach(btn => {
        btn.addEventListener("click", async () => {
          await updateGroupShipMap(gid, { alertMode: btn.dataset.smAlertBtn });
          app.render(false);
        });
      });
    }
    root.querySelector("[data-sm-grid]")?.addEventListener("click", ev => {
      ev.stopPropagation();
      st.showGrid = !(st.showGrid ?? sm.showGrid);
      vp?.classList.toggle("has-grid", st.showGrid);
      ev.currentTarget.classList.toggle("on", st.showGrid);
    });
    root.querySelector("[data-sm-labels]")?.addEventListener("click", ev => {
      ev.stopPropagation();
      st.showLabels = !(st.showLabels ?? sm.showLabels);
      vp?.classList.toggle("labels-always", st.showLabels);
      ev.currentTarget.classList.toggle("on", st.showLabels);
    });
    root.querySelector("[data-sm-open-actor]")?.addEventListener("click", ev => {
      game.actors?.get?.(ev.currentTarget.dataset.smOpenActor)?.sheet?.render?.(true);
    });
    root.querySelector("[data-sm-reset-origin]")?.addEventListener("click", () => {
      st.originSceneId = "";
      app.render(false);
    });
    const hideTip = () => { try { game.tooltip?.deactivate?.(); } catch { /* ignore */ } };
    root.querySelector("[data-sm-dr-body]")?.addEventListener("scroll", hideTip, { passive: true });
    root.querySelector("[data-sm-open-list]")?.addEventListener("click", ev => {
      ev.stopPropagation();
      hideTip();
      if (st.drawerOpen && st.panelTab === "all") st.drawerOpen = false;
      else { st.drawerOpen = true; st.panelTab = "all"; }
      app.render(false);
    });
    root.querySelector("[data-sm-close-drawer]")?.addEventListener("click", ev => {
      ev.stopPropagation();
      hideTip();
      st.drawerOpen = false;
      app.render(false);
    });
    root.querySelectorAll("[data-sm-drawer-view]").forEach(btn => {
      btn.addEventListener("click", ev => {
        ev.stopPropagation();
        hideTip();
        st.drawerView = btn.dataset.smDrawerView === "cards" ? "cards" : "compact";
        app.render(false);
      });
    });
    root.querySelectorAll("[data-sm-tab]").forEach(btn => {
      btn.addEventListener("click", ev => {
        ev.stopPropagation();
        hideTip();
        st.panelTab = btn.dataset.smTab;
        st.drawerOpen = true;
        app.render(false);
      });
    });
    root.querySelector("[data-sm-post-route]")?.addEventListener("click", async ev => {
      ev.stopPropagation();
      if (!st.lastRoute?.transit) return;
      const { tokens: activeTokens } = resolveTeleportTokens();
      await postShipRouteToChat({ ...st.lastRoute, travelers: activeTokens.map(t => t.name).join(", ") });
    });

    // Поиск внутри вертикального списка «Все отсеки» (работает и в компактных строках, и в карточках)
    const drQ = root.querySelector("[data-sm-dr-q]");
    const applyDrQuery = () => {
      const q = (st.inspQuery || "").trim().toLowerCase();
      root.querySelectorAll("[data-sm-room][data-sm-q]").forEach(c => {
        c.style.display = !q || (c.dataset.smQ || "").includes(q) ? "" : "none";
      });
    };
    drQ?.addEventListener("input", ev => { st.inspQuery = ev.target.value; applyDrQuery(); });
    applyDrQuery();

    const canEditMap = Boolean(isGM && (app._editMode || st.localEdit));

    const openAddNodeDialog = async (initX = 50, initY = 48) => {
      const DialogV2 = _dialogV2();
      if (!DialogV2) return;
      const curGroup = getGroup(gid);
      if (!curGroup) return;
      const curSm = normalizeShipMap(curGroup.shipMap);
      const placedSet = new Set(curSm.nodes.flatMap(n => n.sceneIds));
      const groupScenes = (curGroup.sceneIds || []).map(id => game.scenes.get(id)).filter(Boolean);
      const unplacedInGroup = groupScenes.filter(s => !placedSet.has(s.id));
      const otherWorldScenes = [...(game.scenes?.values?.() ?? [])]
        .filter(s => !(curGroup.sceneIds || []).includes(s.id))
        .sort((a, b) => a.name.localeCompare(b.name, "ru"));
      const subs = curGroup.subgroups || [];

      const optHtml = [
        unplacedInGroup.length
          ? `<optgroup label="Неразмещённые сцены этого корабля">${unplacedInGroup.map(s => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join("")}</optgroup>`
          : "",
        otherWorldScenes.length
          ? `<optgroup label="Добавить сцену из мира на корабль">${otherWorldScenes.map(s => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join("")}</optgroup>`
          : ""
      ].filter(Boolean).join("");

      if (!optHtml) {
        ui.notifications?.warn("Все сцены мира уже размещены на корпусе. Создайте новую сцену Foundry, чтобы привязать её к точке.");
        return;
      }

      const content = `<div class="wh-sm-cfg-dlg">
        <div class="wh-sm-cfg-field">
          <label class="wh-sm-cfg-lbl">Сцена для новой точки</label>
          <select name="sceneId">${optHtml}</select>
        </div>
        <div class="wh-sm-cfg-field">
          <label class="wh-sm-cfg-lbl">Название точки / сектора (необязательно)</label>
          <input type="text" name="nodeName" placeholder="Оставьте пустым — возьмётся название сцены"/>
        </div>
        <div class="wh-sm-cfg-grid2">
          <div class="wh-sm-cfg-field">
            <label class="wh-sm-cfg-lbl">Палуба (ярус)</label>
            <select name="deckSubId">
              <option value="">— Авто по высоте —</option>
              ${subs.map(sb => `<option value="${esc(sb.id)}">${esc(sb.name)}</option>`).join("")}
            </select>
          </div>
          <div class="wh-sm-cfg-field">
            <label class="wh-sm-cfg-lbl">Или добавить в существующий сектор</label>
            <select name="mergeNodeId">
              <option value="">— Создать отдельную точку —</option>
              ${curSm.nodes.map(n => `<option value="${esc(n.id)}">${esc(n.name || game.scenes.get(n.sceneIds[0])?.name || n.id)}</option>`).join("")}
            </select>
          </div>
        </div>
      </div>`;

      const res = await DialogV2.wait({
        window: { title: `Новая точка на корпусе — ${curGroup.name}`, icon: "fa-solid fa-location-dot" },
        classes: ["warhammer-dbc", "wh-sx-dlg"],
        position: { width: 460 },
        content,
        buttons: [
          {
            action: "add",
            label: "Поставить на корпус",
            icon: "fa-solid fa-check",
            default: true,
            callback: (_ev, btn) => {
              const f = btn.form;
              return {
                sceneId: f.elements.sceneId?.value || "",
                nodeName: (f.elements.nodeName?.value || "").trim(),
                deckSubId: f.elements.deckSubId?.value || "",
                mergeNodeId: f.elements.mergeNodeId?.value || ""
              };
            }
          },
          { action: "cancel", label: "Отмена", icon: "fa-solid fa-xmark", callback: () => null }
        ],
        rejectClose: false
      });

      if (!res?.sceneId) return;
      const sc = game.scenes.get(res.sceneId);
      if (!sc) return;
      if (!(curGroup.sceneIds || []).includes(sc.id)) {
        await addSceneToGroup(gid, sc.id);
      }
      if (res.mergeNodeId) {
        await addSceneToShipMapNode(gid, res.mergeNodeId, sc.id);
        st.selectedNodeId = res.mergeNodeId;
      } else {
        const nid = await createShipMapNode(gid, {
          name: res.nodeName || sc.name,
          deckSubId: res.deckSubId,
          x: initX,
          y: initY,
          sceneId: sc.id
        });
        if (nid) st.selectedNodeId = nid;
      }
      st.panelTab = "sector";
      st.drawerOpen = true;
      ui.notifications?.info(`Точка «${res.nodeName || sc.name}» добавлена на корпус корабля.`);
      app.render(false);
    };

    if (isGM) {
      root.querySelector("[data-sm-toggle-edit]")?.addEventListener("click", ev => {
        ev.stopPropagation();
        st.localEdit = !st.localEdit;
        app.render(false);
      });
      root.querySelectorAll("[data-sm-add-node]").forEach(btn => {
        btn.addEventListener("click", ev => {
          ev.stopPropagation();
          openAddNodeDialog(50, 48);
        });
      });
      if (canEditMap && vp && world) {
        vp.addEventListener("dblclick", ev => {
          if (ev.target.closest("[data-sm-node]") || ev.target.closest("[data-sm-drawer]") || ev.target.closest(".wh-sm-corner-tools") || ev.target.closest(".wh-sm-corner-left")) return;
          ev.preventDefault();
          ev.stopPropagation();
          const wRect = world.getBoundingClientRect();
          const nx = Math.round(Math.max(4, Math.min(96, ((ev.clientX - wRect.left) / wRect.width) * 100)) * 10) / 10;
          const ny = Math.round(Math.max(8, Math.min(92, ((ev.clientY - wRect.top) / wRect.height) * 100)) * 10) / 10;
          openAddNodeDialog(nx, ny);
        });
      }
    }

    // ── ЕДИНОЕ ИНТУИТИВНОЕ ПОВЕДЕНИЕ МАЯКОВ: ЛКМ всегда открывает/переключает вертикальную панель отсека! ──
    root.querySelectorAll("[data-sm-node]").forEach(nodeEl => {
      const nodeId = nodeEl.dataset.smNode;
      const firstSceneId = nodeEl.dataset.smFirstScene;
      let dragMoved = false;

      nodeEl.addEventListener("mouseenter", () => drawRouteTo(firstSceneId, nodeId));
      nodeEl.addEventListener("mouseleave", () => drawSelectedRoute());

      if (canEditMap) {
        nodeEl.addEventListener("pointerdown", ev => {
          if (ev.button !== 0) return;
          ev.stopPropagation(); ev.preventDefault();
          dragMoved = false;
          const sx = ev.clientX, sy = ev.clientY;
          const wRect = world.getBoundingClientRect();
          nodeEl.setPointerCapture(ev.pointerId);
          nodeEl.classList.add("dragging");
          let nx = Number(nodeEl.dataset.smX) || 50;
          let ny = Number(nodeEl.dataset.smY) || 50;

          const onMove = me => {
            if (Math.hypot(me.clientX - sx, me.clientY - sy) > 4) dragMoved = true;
            if (!dragMoved) return;
            nx = Math.round(Math.max(2, Math.min(98, ((me.clientX - wRect.left) / wRect.width) * 100)) * 10) / 10;
            ny = Math.round(Math.max(4, Math.min(96, ((me.clientY - wRect.top) / wRect.height) * 100)) * 10) / 10;
            nodeEl.style.left = `${nx}%`;
            nodeEl.style.top = `${ny}%`;
            nodeEl.dataset.smX = String(nx);
            nodeEl.dataset.smY = String(ny);
            drawRouteTo(firstSceneId, nodeId);
          };
          const onUp = async () => {
            nodeEl.classList.remove("dragging");
            nodeEl.removeEventListener("pointermove", onMove);
            nodeEl.removeEventListener("pointerup", onUp);
            nodeEl.removeEventListener("pointercancel", onUp);
            if (dragMoved) {
              st.selectedNodeId = nodeId;
              await moveShipMapNode(gid, nodeId, nx, ny);
              app.render(false);
            }
          };
          nodeEl.addEventListener("pointermove", onMove);
          nodeEl.addEventListener("pointerup", onUp);
          nodeEl.addEventListener("pointercancel", onUp);
        });

        nodeEl.addEventListener("dragover", ev => { ev.preventDefault(); ev.stopPropagation(); nodeEl.classList.add("merge-target"); });
        nodeEl.addEventListener("dragleave", () => nodeEl.classList.remove("merge-target"));
        nodeEl.addEventListener("drop", async ev => {
          ev.preventDefault(); ev.stopPropagation();
          nodeEl.classList.remove("merge-target");
          const sid = ev.dataTransfer?.getData("text/plain");
          if (!sid || !game.scenes.get(sid)) return;
          st.selectedNodeId = nodeId;
          st.panelTab = "sector";
          st.drawerOpen = true;
          await addSceneToShipMapNode(gid, nodeId, sid);
          ui.notifications?.info(`Сцена «${game.scenes.get(sid).name}» объединена в сектор.`);
          app.render(false);
        });
      }

      nodeEl.addEventListener("click", ev => {
        ev.stopPropagation();
        if (dragMoved) return;
        if (st.drawerOpen && st.panelTab === "sector" && st.selectedNodeId === nodeId) {
          st.drawerOpen = false;
        } else {
          st.selectedNodeId = nodeId;
          st.panelTab = "sector";
          st.drawerOpen = true;
        }
        app.render(false);
      });
    });

    // ── Карточки и компактные строки внутри вертикальной панели: живой маршрут и чистые тултипы ──
    root.querySelectorAll("[data-sm-room]").forEach(card => {
      const sid = card.dataset.smRoom;
      const nid = card.dataset.smRoomNode;
      card.addEventListener("mouseenter", () => drawRouteTo(sid, nid));
      card.addEventListener("mouseleave", () => drawSelectedRoute());
      if (isGM) {
        const thumb = card.querySelector(".wh-sm-dc-thumb, .wh-sm-dr-thumb");
        const sc = game.scenes.get(sid);
        if (thumb && sc && (sc.tokens?.size || 0) > 0) {
          thumb.addEventListener("mouseenter", () => {
            try { game.tooltip.activate(thumb, { content: app._tokenTipContent(sc), cssClass: "wh-nx-tip-tt" }); } catch { /* ignore */ }
          });
          thumb.addEventListener("mouseleave", hideTip);
        }
      }
    });

    root.querySelectorAll("[data-sm-teleport]").forEach(btn => {
      btn.addEventListener("click", async ev => {
        ev.stopPropagation();
        hideTip();
        const sid = btn.dataset.smTeleport;
        await announceIfNeeded(sid);
        st.drawerOpen = false;
        await app.requestTeleport(sid);
      });
    });

    root.querySelectorAll("[data-sm-view-only]").forEach(btn => {
      btn.addEventListener("click", ev => {
        ev.stopPropagation();
        hideTip();
        const sid = btn.dataset.smViewOnly;
        if (isGM) game.scenes.get(sid)?.view();
        else app.peekScene(sid);
      });
    });

    root.querySelectorAll("[data-sm-enter]").forEach(thumb => {
      thumb.addEventListener("click", async ev => {
        ev.stopPropagation();
        hideTip();
        const sid = thumb.dataset.smEnter;
        const { tokens } = resolveTeleportTokens();
        if (tokens.length && sid !== curSceneId) {
          await announceIfNeeded(sid);
          st.drawerOpen = false;
          await app.requestTeleport(sid);
        } else if (isGM) {
          game.scenes.get(sid)?.view();
        } else {
          app.peekScene(sid);
        }
      });
    });

    root.querySelectorAll("[data-sm-set-origin]").forEach(btn => {
      btn.addEventListener("click", ev => {
        ev.stopPropagation();
        const sid = btn.dataset.smSetOrigin;
        st.originSceneId = (st.originSceneId === sid) ? "" : sid;
        app.render(false);
      });
    });

    // ── ГМ-инструменты: лоток, авторасстановка, правка сектора ──
    if (isGM) {
      root.querySelectorAll("[data-sm-autoplace]").forEach(btn => {
        btn.addEventListener("click", async () => {
          const placed = await autoPopulateShipMap(gid, game.scenes);
          if (placed > 0) ui.notifications?.info(`Авторасстановка: размещено отсеков — ${placed}.`);
          else ui.notifications?.info("Нет неразмещённых внутренних сцен для авторасстановки.");
          app.render(false);
        });
      });

      root.querySelectorAll("[data-sm-drag-scene]").forEach(chip => {
        chip.addEventListener("dragstart", ev => {
          ev.dataTransfer?.setData("text/plain", chip.dataset.smDragScene);
          vp?.classList.add("edit-drop");
        });
        chip.addEventListener("dragend", () => vp?.classList.remove("edit-drop"));
        chip.addEventListener("click", async () => {
          const sid = chip.dataset.smDragScene;
          const subId = chip.dataset.smDragSub || "";
          const yByIdx = { 0: 30, 1: 49, 2: 63 };
          const subIdx = (g.subgroups || []).findIndex(sb => sb.id === subId);
          const y = yByIdx[subIdx] ?? 49;
          const x = Math.round((26 + ((sm.nodes.length * 11) % 58)) * 10) / 10;
          const nid = await createShipMapNode(gid, {
            name: chip.dataset.smDragName || game.scenes.get(sid)?.name || "",
            deckSubId: subId, x, y, sceneId: sid
          });
          if (nid) { st.selectedNodeId = nid; st.panelTab = "sector"; st.drawerOpen = true; }
          app.render(false);
        });
      });

      if (canEditMap && vp && world) {
        vp.addEventListener("dragover", ev => { ev.preventDefault(); vp.classList.add("edit-drop"); });
        vp.addEventListener("dragleave", ev => { if (!vp.contains(ev.relatedTarget)) vp.classList.remove("edit-drop"); });
        vp.addEventListener("drop", async ev => {
          ev.preventDefault();
          vp.classList.remove("edit-drop");
          const sid = ev.dataTransfer?.getData("text/plain");
          const sc = game.scenes.get(sid);
          if (!sc) return;
          const wRect = world.getBoundingClientRect();
          const nx = Math.round(Math.max(2, Math.min(98, ((ev.clientX - wRect.left) / wRect.width) * 100)) * 10) / 10;
          const ny = Math.round(Math.max(4, Math.min(96, ((ev.clientY - wRect.top) / wRect.height) * 100)) * 10) / 10;
          const nid = await createShipMapNode(gid, { name: sc.name, x: nx, y: ny, sceneId: sid });
          if (nid) { st.selectedNodeId = nid; st.panelTab = "sector"; st.drawerOpen = true; }
          app.render(false);
        });
      }

      root.querySelectorAll("[data-sm-rename-node]").forEach(btn => {
        btn.addEventListener("click", ev => {
          ev.stopPropagation();
          const nid = btn.dataset.smRenameNode;
          const cur = sm.nodes.find(n => n.id === nid);
          if (!cur) return;
          app._promptText("Название сектора", cur.name, async v => {
            await renameShipMapNode(gid, nid, v);
            app.render(false);
          });
        });
      });

      root.querySelectorAll("[data-sm-node-deck]").forEach(sel => {
        sel.addEventListener("change", async ev => {
          await setShipMapNodeDeck(gid, sel.dataset.smNodeDeck, ev.target.value);
          app.render(false);
        });
      });

      root.querySelectorAll("[data-sm-del-node]").forEach(btn => {
        btn.addEventListener("click", async ev => {
          ev.stopPropagation();
          await deleteShipMapNode(gid, btn.dataset.smDelNode);
          if (st.selectedNodeId === btn.dataset.smDelNode) { st.selectedNodeId = ""; st.drawerOpen = false; }
          app.render(false);
        });
      });

      root.querySelectorAll("[data-sm-unplace-scene]").forEach(btn => {
        btn.addEventListener("click", async ev => {
          ev.stopPropagation();
          await removeSceneFromShipMapNode(gid, btn.dataset.smUnplaceScene);
          app.render(false);
        });
      });
    }
  });
}
