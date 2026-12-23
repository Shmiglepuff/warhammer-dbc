import { cityBounds } from "../diorama/commorragh-assets.mjs";
// module/apps/sector/webway/controller/controller-diorama.mjs
// Уровень 2 Паутины: переходы, сохранение, редактирование полей и действия 3D-диорамы.

import { stopSound } from "../commorragh/soundscape.mjs";
import { stopTactics } from "../workshop/tactics.mjs";
import { cityState, cityView } from "../commorragh/panel.mjs";
import { WhDialog } from "../../../../helpers/dialog.mjs";
import { D } from "../../state-storage.mjs";
import { nodeWorldY } from "../webway-meshes-gl.mjs";
import {
  COMMORRAGH_STRATA, COMMORRAGH_STRATA_MAP, COMMORRAGH_ARCHETYPE_META, COMMORRAGH_FACTIONS,
  COMMORRAGH_LINK_TYPES, DIORAMA_GLB_PRESETS, DIORAMA_QUICK_PRESETS,
  dioramaKeyForNode, makeDioramaId, normalizeDioramaData,
  projectDioramaView, duplicateDioramaNode
} from "../webway-diorama-data.mjs";
import {
  DIORAMA_DISTRICT_STAMPS, inferDioramaPresetForNode, generateDioramaLayout,
  mergeDioramaData, autoConnectDioramaLinks, relaxDioramaLayout,
  resolveOrGenerateDioramaForNode
} from "../webway-diorama-generator.mjs";
import { WebwayDioramaWebGL } from "../webway-diorama-webgl.mjs";
import { openDioramaGeneratorDialog } from "../webway-dialogs.mjs";
import {
  DEG, ST, CTRL_HOOKS, isAnimOff, currentWebway, editableWebway, is3DActive, persistWebway
} from "./controller-state.mjs";

const waitMs = ms => new Promise(res => setTimeout(res, ms));
export const motionOff = () => isAnimOff() || Boolean(globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
const allDecks = () => new Set(COMMORRAGH_STRATA.map(s => s.id));

// Смена яруса меняет только вид уже доступных мест, не данные города или маршрута.
function showDecks(decks, host, focus) {
  const nodes = ST.dioramaData.nodes.filter(n => decks.has(n.stratum));
  if (!nodes.length && ST.dioramaData.nodes.length) return;
  const cam = ST.dioramaCam;
  const animate = !motionOff();
  ST.dioramaStrata = decks;
  if (!nodes.some(n => n.id === ST.dioramaSelId)) {
    ST.dioramaSelId = nodes.find(n => n.archetype !== "ilmaea_sun")?.id || nodes[0]?.id || "";
    ST.city.edge = "";
  }
  ST.dioramaHovId = ST.dioramaLinkFrom = "";
  ST.dioramaGhost = ST.drag = null;
  ST.dioramaLabelBoxes = [];
  ST.dioZoomOutAcc = 0;
  if (decks.size === 1) ST.dioramaPlaceStratum = [...decks][0];
  if (focus) ST.dioramaTool = "select";
  cam.fitNodes(nodes, { animated: animate, padding: ST.inspCollapsed ? 1.07 : 1.12, duration: cam.plan ? .42 : .64 });
  CTRL_HOOKS.renderChromeAndCanvas?.(host, ST.ctx);
  if (focus && animate) {
    // Угасание короткое, не перехватывает мышь и не переживает повторный выбор.
    for (const layer of host.querySelectorAll(".ww-dio-gl, .ww-ov2d")) {
      for (const effect of layer.getAnimations?.() || []) if (effect.id === "cc-deck") effect.cancel();
      layer.animate?.([{opacity: .3}, {opacity: 1}], {id: "cc-deck", duration: 310, easing: "ease-out"});
    }
  }
}

export function focusCityDeck(id, host, multiple=false) {
  if (ST.level !== 2 || ST.dioramaKey !== "commorragh" || !ST.dioramaData || !host) return;
  if (id !== "all" && !Object.hasOwn(COMMORRAGH_STRATA_MAP, id)) return;
  const decks = id === "all" ? allDecks() : multiple ? new Set(ST.dioramaStrata) : new Set([id]);
  if (multiple && id !== "all") {
    if (!decks.delete(id)) decks.add(id);
    if (!decks.size) return;
  }
  showDecks(decks, host, true);
}

function makeRenderer(canvas, city, parallel) {
  let pending = false;
  const renderer = new WebwayDioramaWebGL(canvas, {
    city, parallel,
    onAssetReady: () => {
      if (ST.diorama !== renderer || ST.level !== 2) return;
      ST.dirtyFrame = true;
      if (pending || !D.open || D.tab !== "webway" || (ST.raf && !ST.paused && !isAnimOff())) return;
      pending = true;
      requestAnimationFrame(() => {
        pending = false;
        if (ST.diorama !== renderer || !ST.dirtyFrame || !D.open || D.tab !== "webway") return;
        if (ST.paused || isAnimOff()) CTRL_HOOKS.drawFrame?.();
        else CTRL_HOOKS.startLoop?.();
      });
    }
  });
  return renderer;
}

/** После замены холста при перерисовке окна требуется новая загрузка геометрии. */
export function mountDiorama(host) {
  const canvas = host.querySelector(".ww-dio-gl");
  if (!ST.diorama && canvas) {
    ST.dioramaLoadedSig = "";
    ST.diorama = makeRenderer(canvas, ST.dioramaKey === "commorragh", false);
  }
  return Boolean(ST.diorama?.ok);
}

/** Единый выход по кнопке, ссылке на узел или при смене сектора. */
export function closeDioramaView({releaseContext = false} = {}) {
  if (ST.level !== 2) return;
  stopTactics(ST.city?.workshop);
  ST.level = 1;
  if (ST.dioramaKey === "commorragh") {
    stopSound();ST.dioramaCam.setWorkshop?.(false);
    ST.inspCollapsed = Boolean(ST.city.previousInspector);
    ST.dioramaEditMode = false;
    ST.dioramaCam.setPlan(false);
    ST.city = cityState();
  }
  ST.dioramaCam.fly = null;
  ST.drag = ST.dioramaGhost = ST.dioramaReturnView = null;
  ST.dioramaSourceNode = ST.dioramaData = null;
  ST.dioramaKey = ST.dioramaSelId = ST.dioramaHovId = ST.dioramaLinkFrom = "";
  ST.dioramaLabelBoxes = [];
  ST.dioZoomOutAcc = ST.dioZoomOutAt = 0;
  try { ST.diorama?.dispose({releaseContext}); } catch {}
  ST.diorama = null;
  ST.dioramaLoadedSig = "";
}

// Замена ссылки на тот же атлас меняет dataRev. Сравниваем содержимое
// доступного вида, чтобы не удалять и не загружать те же буферы повторно.
function viewSignature(key,isGM,data) {
  return `${key}|${isGM ? 1 : 0}|${ST.asPlayer ? 1 : 0}|${JSON.stringify(data)}`;
}

/** Подтянуть актуальную 3D-диораму из `W.dioramas` (автоматически синхронизирует Undo, Redo, «Игрок» и правки ГМа). */
export function syncActiveDioramaFromWebway(W, isGM, { forceReload = false } = {}) {
  if (!ST.dioramaKey) return null;
  const srcNode = ST.dioramaKey === "commorragh"
    ? null
    : (W?.nodes?.find(n => n.id === ST.dioramaKey) || ST.dioramaSourceNode || null);
  const fullData = resolveOrGenerateDioramaForNode(W, srcNode);
  const city = ST.dioramaKey === "commorragh";
  const viewData = city ? cityView(fullData, ST, isGM) : projectDioramaView(fullData, { isGM, asPlayer: ST.asPlayer });
  if (city) {
    const storm = viewData.workshopMap?.phase==="breach" || fullData.skyMood === "breach" || viewData.nodes.some(n=>n.rift) || viewData.links.some(l=>l.rift) ||
      (isGM && !ST.asPlayer && fullData.campaign?.events?.some(e => e.active && e.kind === "dysjunction"));
    ST.dioramaDysjunction = Boolean(storm);
    // После смены игрока, отмены изменения или разворота маршрута цель может попасть на другой ярус.
    const sel = viewData.nodes.find(n => n.id === ST.dioramaSelId);
    if (sel && !ST.dioramaStrata.has(sel.stratum)) {
      if (ST.dioramaStrata.size === 1) ST.dioramaStrata.clear();
      ST.dioramaStrata.add(sel.stratum);
      ST.dioramaCam.fitNodes(viewData.nodes.filter(n => ST.dioramaStrata.has(n.stratum)), {animated: !motionOff()});
    }
  }
  const sig = viewSignature(ST.dioramaKey,isGM,viewData);
  if (forceReload || sig !== ST.dioramaLoadedSig) {
    ST.dioramaData = viewData;
    ST.dioramaLoadedSig = sig;
    if (ST.diorama?.ok) ST.diorama.loadDiorama(viewData);
    if (ST.dioramaSelId && !viewData.nodes.some(n => n.id === ST.dioramaSelId)) {
      ST.dioramaSelId = "";
    }
    if (ST.dioramaLinkFrom && !viewData.nodes.some(n => n.id === ST.dioramaLinkFrom)) {
      ST.dioramaLinkFrom = "";
    }
  }
  return ST.dioramaData;
}

/** Получить свежую изменяемую копию текущей 3D-диорамы для безопасного редактирования ГМом. */
export function editableDiorama() {
  const W = editableWebway();
  const srcNode = ST.dioramaKey === "commorragh"
    ? null
    : (W.nodes.find(n => n.id === ST.dioramaKey) || ST.dioramaSourceNode || null);
  return { W, data: resolveOrGenerateDioramaForNode(W, srcNode) };
}

/** Сохранить отредактированную 3D-диораму в `atlas.webway.dioramas[key]` с поддержкой Undo и синхронизацией игрокам. */
export async function persistDiorama(nextDioData, { recordUndo = true, forceCity = false } = {}) {
  if (!ST.dioramaKey) return;
  const W = editableWebway();
  if (!W.dioramas || typeof W.dioramas !== "object") W.dioramas = {};
  if (ST.dioramaKey === "commorragh") nextDioData = {...nextDioData, id:"commorragh"};
  W.dioramas[ST.dioramaKey] = normalizeDioramaData(nextDioData, ST.dioramaKey);
  ST.dioramaLoadedSig = "";
  return await persistWebway(W, { recordUndo, forceCity });
}

/** Найти ближайший объект диорамы для авто-связи при постановке нового объекта. */
export function findNearestDioramaNode(data, x, y, z, maxDist = 42) {
  if (!data?.nodes?.length) return null;
  let best = null, bestD = maxDist;
  for (const n of data.nodes) {
    if (data.id === "commorragh" && (n.realm !== (ST.city.realm || "Сердце города") || ["ilmaea_sun", "khaines_gate", "dysjunction_chasm"].includes(n.archetype))) continue;
    const d = Math.hypot(n.x - x, (n.y - y) * 0.8, n.z - z);
    if (d < bestD) { bestD = d; best = n; }
  }
  return best;
}

export async function enterDiorama(nodeOrNull, host) {
  if (ST.transitioning || ST.level !== 1 || !host) return;
  ST.transitioning = true;
  const flash = host.querySelector(".ww-warp-flash");
  const animOff = motionOff();
  const atlasId = ST.atlasId;
  const canvas = host.querySelector(".ww-dio-gl");
  const current = () => D.open && D.tab === "webway" && ST.host === host && ST.atlasId === atlasId
    && host.isConnected !== false && canvas === host.querySelector(".ww-dio-gl");
  let incoming;
  ST.dioramaReturnView = null;
  try {
    const W = currentWebway(ST.ctx?.A);
    const key = dioramaKeyForNode(nodeOrNull);
    if (ST.level === 1 && is3DActive() && !animOff) {
      const {tx, ty, tz, yaw, pitch, dist} = ST.cam3d;
      ST.dioramaReturnView = {tx, ty, tz, yaw, pitch, dist};
      if (nodeOrNull) {
        const [tx, tz] = ST.cam3d.atlasToWorld(nodeOrNull.x, nodeOrNull.y);
        const ty = nodeWorldY(nodeOrNull, W);
        ST.cam3d.animateTo({ tx, ty, tz, dist: 240 }, 260);
      } else {
        ST.cam3d.animateTo({ tx: 0, ty: 0, tz: 0, dist: 340 }, 260);
      }
      CTRL_HOOKS.startLoop?.();
    }
    // Запускаем линковку во время пролёта камеры. Пока драйвер занят,
    // прежняя сцена продолжает рисоваться, в том числе при медленном первом входе.
    if (!current()) return false;
    if (canvas) incoming = makeRenderer(canvas, key === "commorragh", true);
    if (flash && !animOff) {
      flash.classList.add("is-on");
      await waitMs(250);
    }
    while (current() && incoming?.pendingPrograms) {
      incoming.finishSetup();
      if (incoming.pendingPrograms) await new Promise(resolve => requestAnimationFrame(resolve));
    }
    if (!current()) return false;
    if (!incoming?.ok) {
      ui.notifications?.warn("WebGL2 недоступен — 3D-диорама не может быть открыта.");
      return;
    }

    const isGM = Boolean(game.user?.isGM);
    const atlas = currentWebway(ST.ctx?.A);
    const source = atlas.nodes?.find(n => n.id === nodeOrNull?.id) ?? nodeOrNull;
    const fullData = resolveOrGenerateDioramaForNode(atlas, source);
    const city = cityState();
    const data = key === "commorragh" ? cityView(fullData, {city, asPlayer:ST.asPlayer}, isGM)
      : projectDioramaView(fullData, {isGM, asPlayer:ST.asPlayer});
    incoming.loadDiorama(data);
    ST.diorama = incoming;
    incoming = null;
    ST.dioramaKey = key;
    ST.city = city;
    ST.dioramaCam.setPlan?.(false);
    if (key === "commorragh") {
      ST.city.previousInspector = ST.inspCollapsed;
      ST.inspCollapsed = true;
      ST.dioramaEditMode = false;
      ST.dioramaPlaceGlb = "";
      ST.dioramaPlaceFaction = "black_heart";
      ST.dioramaPlaceArchetype = "kabal_spire";
    }
    ST.dioramaSourceNode = source ? { ...source } : null;
    ST.dioramaData = data;
    ST.dioramaLoadedSig = viewSignature(key,isGM,data);
    ST.dioramaSelId = "";
    ST.dioramaHovId = "";
    ST.dioramaTool = "select";
    ST.dioramaLinkFrom = "";
    ST.dioramaGhost = null;
    ST.dioramaStrata = allDecks();
    ST.dioramaDysjunction = data.skyMood === "breach";
    ST.dioramaDysjCur = ST.dioramaDysjunction ? 1 : 0;
    ST.dioramaLabelBoxes = [];
    ST.dioZoomOutAcc = 0;
    ST.dioZoomOutAt = 0;
    ST.level = 2;
    ST.drag = null;
    ST.corridorFrom = null;
    ST.draftZone = null;

    const isComm = key === "commorragh";
    const overview = {
      tx: 0, ty: isComm ? 8 : 3, tz: isComm ? 2 : 0,
      yaw: isComm ? 0 : 0.68, pitch: isComm ? .31 : 0.40, dist: isComm ? 122 : 68
    };
    if (animOff || isComm) {
      ST.dioramaCam.jumpTo(overview);
      ST.dioramaCam.autoRotate = false;
    } else {
      ST.dioramaCam.jumpTo({ tx: 0, ty: 14, tz: 0, yaw: 0.45, pitch: 0.54, dist: 108 });
      ST.dioramaCam.flyTo(overview, 0.85);
    }

    CTRL_HOOKS.renderChromeAndCanvas?.(host, ST.ctx);
    if (isComm) {
      // Перед выбором траектории измеряем полноэкранную область города.
      const cam = ST.dioramaCam;
      const area=host.querySelector(".ww-stage");
      if (area?.clientWidth) cam.resize(area.clientWidth,area.clientHeight);
      cam.fitNodes(ST.dioramaData.nodes, {padding: 1.07});
      if (!animOff && ST.dioramaData.nodes.length) {
        const view = cam.pose();
        cam.jumpTo({...view, yaw: view.yaw - .1, pitch: view.pitch + .065, dist: view.dist * 1.18});
        cam.flyTo(view, .74);
      }
      ST.dirtyFrame = true;
      CTRL_HOOKS.drawFrame?.();
    }
    if (flash && !animOff) await waitMs(60);
    return current() && ST.level === 2;
  } finally {
    incoming?.dispose();
    if (ST.level === 1 && ST.atlasId === atlasId && ST.dioramaReturnView) {
      ST.cam3d.jumpTo(ST.dioramaReturnView);
      ST.dioramaReturnView = null;
    }
    if (flash) flash.classList.remove("is-on");
    ST.transitioning = false;
  }
}

export async function exitDiorama(host) {
  if (ST.transitioning || ST.level !== 2 || !host) return;
  ST.transitioning = true;
  const flash = host.querySelector(".ww-warp-flash");
  const animOff = motionOff();
  const atlasId = ST.atlasId;
  try {
    if (flash && !animOff) {
      flash.classList.add("is-on");
      await waitMs(220);
    }
    if (ST.host !== host || ST.atlasId !== atlasId || ST.level !== 2) return;
    if (ST.dioramaReturnView) {
      if (animOff) ST.cam3d.jumpTo(ST.dioramaReturnView);
      else ST.cam3d.animateTo(ST.dioramaReturnView, 480);
    }
    closeDioramaView();
    CTRL_HOOKS.renderChromeAndCanvas?.(host, ST.ctx);
    if (flash && !animOff) await waitMs(50);
  } finally {
    if (flash) flash.classList.remove("is-on");
    ST.transitioning = false;
  }
}

export function selectDioramaNode(nodeId, host, { fly = true } = {}) {
  const n = ST.dioramaData?.nodes?.find(x => x.id === nodeId);
  if (!n) return;
  ST.dioramaSelId = n.id;
  if (!ST.inspCollapsed && ST.dioramaKey === "commorragh" && ST.city.tab === "atlas") ST.city.tab = "place";
  const changeDeck = ST.dioramaKey === "commorragh" && !ST.dioramaStrata.has(n.stratum);
  if (changeDeck && ST.dioramaStrata.size === 1) ST.dioramaStrata.clear();
  ST.dioramaStrata.add(n.stratum);
  if (fly || changeDeck) {
    const meta = COMMORRAGH_ARCHETYPE_META[n.archetype] || { footprint: 4, height: 12 };
    const sc = n.scale || 1;
    const aimY = n.y + (n.inverted ? -meta.height * 0.25 : meta.height * 0.30) * sc;
    const flyDist = Math.max(20, Math.min(48, Math.max(meta.footprint * 4.2, meta.height * 1.9) * sc));
    const cam = ST.dioramaCam;
    const box=ST.dioramaKey==="commorragh" && !cam.plan && cityBounds(n);
    const dist=box?Math.max(20,(box.top-box.low)*1.69,box.radius*3.85):flyDist;
    const target = { tx: n.x, ty: box ? box.center : aimY, tz: n.z, yaw: cam.yaw, pitch: cam.plan ? cam.pitch : box ? .24 : .34, dist };
    if (motionOff()) cam.jumpTo(target);
    else cam.flyTo(target, cam.plan ? .42 : .72, {arc: true});
  }
  CTRL_HOOKS.renderChromeAndCanvas?.(host, ST.ctx);
}

/** Проложить 3D-связь между двумя объектами измерения (Уровень 2). */
export async function commitDioramaLink(fromId, toId, host) {
  if (!fromId || !toId || fromId === toId) {
    ST.dioramaLinkFrom = "";
    CTRL_HOOKS.renderChromeAndCanvas?.(host, ST.ctx);
    return false;
  }
  const { data } = editableDiorama();
  const nA = data.nodes.find(n => n.id === fromId);
  const nB = data.nodes.find(n => n.id === toId);
  if (!nA || !nB) { ST.dioramaLinkFrom = ""; return false; }
  const exists = data.links.find(l => (l.fromId === nA.id && l.toId === nB.id) || (l.fromId === nB.id && l.toId === nA.id));
  if (exists) {
    ST.dioramaSelId = nB.id;
    ST.dioramaLinkFrom = ST.dioramaLinkChain !== false ? nB.id : "";
    if (data.id === "commorragh" && !ST.dioramaLinkFrom) ST.dioramaTool = "select";
    ui.notifications?.info(`Связь «${nA.name} ↔ ${nB.name}» уже существует.`);
    CTRL_HOOKS.renderChromeAndCanvas?.(host, ST.ctx);
    return false;
  }
  const lType = nA.realm === nB.realm && COMMORRAGH_LINK_TYPES[ST.dioramaLinkType] ? ST.dioramaLinkType : "webway";
  data.links.push({
    id: makeDioramaId("dl"),
    fromId: nA.id,
    toId: nB.id,
    type: lType,
    label: COMMORRAGH_LINK_TYPES[lType].name
  });
  ST.dioramaSelId = nB.id;
  ST.dioramaLinkFrom = ST.dioramaLinkChain !== false ? nB.id : "";
  if (data.id === "commorragh" && !ST.dioramaLinkFrom) ST.dioramaTool = "select";
  await persistDiorama(data);
  return true;
}

export async function handleDioramaFieldChange(field, input) {
  if (!ST.dioramaSelId || !ST.dioramaKey) return;
  const { data } = editableDiorama();
  const n = data.nodes.find(x => x.id === ST.dioramaSelId);
  if (!n) return;
  const val = input.type === "checkbox"
    ? Boolean(input.checked)
    : input.type === "number" || input.type === "range"
      ? Number(input.value)
      : String(input.value ?? "");

  if (field === "rotationDeg") {
    const rad = Math.round(((Number(val) || 0) * DEG) * 100) / 100;
    if (Math.abs((n.rotationY || 0) - rad) < 0.005) return;
    n.rotationY = rad;
  } else if (field === "glbFile") {
    const cleanFile = String(val || "").trim();
    if ((n.glbFile || "") === cleanFile) return;
    if (!cleanFile) {
      delete n.glbFile;
      delete n.glbScale;
      delete n.glbYOff;
    } else {
      const preset = DIORAMA_GLB_PRESETS.find(p => p.file === cleanFile);
      n.glbFile = cleanFile;
      n.glbScale = preset?.scale || 9.0;
      n.glbYOff = preset?.yOff ?? -0.5;
    }
  } else if (field === "stratum") {
    const st = COMMORRAGH_STRATA_MAP[val];
    if (!st || n.stratum === st.id) return;
    n.stratum = st.id;
    n.y = st.elevationY;
    ST.dioramaStrata.add(st.id);
  } else if (field === "threatLevel") {
    const tl = Math.max(1, Math.min(5, Math.round(Number(val) || 3)));
    if (n.threatLevel === tl) return;
    n.threatLevel = tl;
  } else {
    if (n[field] === val) return;
    n[field] = val;
  }
  await persistDiorama(data);
}

export async function handleDioramaEnvChange(field, input) {
  if (!ST.dioramaKey) return;
  const { data } = editableDiorama();
  const val = input.type === "checkbox" ? Boolean(input.checked) : String(input.value ?? "");
  if (data[field] === val) return;
  data[field] = val;
  if (field === "skyMood") {
    ST.dioramaDysjunction = val === "breach";
  }
  await persistDiorama(data);
}

export async function handleDioramaLinkFieldChange(linkId, field, input) {
  if (!ST.dioramaKey || !linkId) return;
  const { data } = editableDiorama();
  const link = data.links.find(l => l.id === linkId);
  if (!link) return;
  const val = String(input.value ?? "").trim();
  if (field === "type" && !COMMORRAGH_LINK_TYPES[val]) return;
  if (link[field] === val) return;
  link[field] = val;
  await persistDiorama(data);
}

/** Обработчик всех action-команд Уровня 2 (3D-диорама). Возвращает true, если действие обработано. */
export async function handleDioramaAction(act, el, host, W, isGM) {
  switch (act) {
    case "enter-commorragh": {
      await enterDiorama(null, host);
      return true;
    }
    case "enter-diorama": {
      const nid = el?.dataset?.id || (ST.sel?.kind === "node" ? ST.sel.id : "");
      const node = W.nodes.find(x => x.id === nid) || null;
      if (node) await enterDiorama(node, host);
      return true;
    }
    case "enter-diorama-builder": {
      if (!isGM || ST.asPlayer) return true;
      const nid = el?.dataset?.id || (ST.sel?.kind === "node" ? ST.sel.id : "");
      const node = W.nodes.find(x => x.id === nid) || null;
      if (!node || !await enterDiorama(node, host)) return true;
      ST.dioramaEditMode = true;
      CTRL_HOOKS.renderChromeAndCanvas?.(host, ST.ctx);
      await CTRL_HOOKS.handleWebwayAction?.("diorama-open-generator", null, host);
      return true;
    }
    case "exit-diorama": {
      await exitDiorama(host);
      return true;
    }
    case "diorama-dysjunction": {
      ST.dioramaDysjunction = !ST.dioramaDysjunction;
      CTRL_HOOKS.renderChromeAndCanvas?.(host, ST.ctx);
      return true;
    }
    case "diorama-labels": {
      ST.dioramaShowLabels = !ST.dioramaShowLabels;
      CTRL_HOOKS.renderChromeAndCanvas?.(host, ST.ctx);
      return true;
    }
    case "diorama-territories": {
      ST.dioramaShowTerritories = !ST.dioramaShowTerritories;
      CTRL_HOOKS.renderChromeAndCanvas?.(host, ST.ctx);
      return true;
    }
    case "diorama-reset": {
      ST.dioramaCam.reset(ST.dioramaData?.id === "commorragh");
      ST.dioramaCam.autoRotate = false;
      ST.dirtyFrame = true;
      CTRL_HOOKS.startLoop?.();
      return true;
    }
    case "diorama-toggle-stratum": {
      const sid = el?.dataset?.val;
      if (!Object.hasOwn(COMMORRAGH_STRATA_MAP, sid)) return true;
      if (ST.dioramaKey === "commorragh") {
        const decks = new Set(ST.dioramaStrata);
        if (!decks.delete(sid)) decks.add(sid);
        if (decks.size) showDecks(decks, host, false);
      } else {
        if (ST.dioramaStrata.has(sid)) ST.dioramaStrata.delete(sid);
        else ST.dioramaStrata.add(sid);
        CTRL_HOOKS.renderChromeAndCanvas?.(host, ST.ctx);
      }
      return true;
    }
    case "diorama-select": {
      const did = el?.dataset?.id;
      if (did) selectDioramaNode(did, host, { fly: true });
      return true;
    }
    case "diorama-clear-sel": {
      ST.dioramaSelId = "";
      CTRL_HOOKS.renderChromeAndCanvas?.(host, ST.ctx);
      return true;
    }
    case "diorama-toggle-edit": {
      if (ST.dioramaKey === "commorragh" && isGM && !ST.asPlayer) {
        ST.city.builder = !ST.city.builder;
        ST.dioramaTool = "select";
        ST.dioramaLinkFrom = "";
        CTRL_HOOKS.renderChromeAndCanvas?.(host,ST.ctx);
        return true;
      }
      if (!isGM || ST.asPlayer) return true;
      ST.dioramaEditMode = !ST.dioramaEditMode;
      if (!ST.dioramaEditMode) {
        ST.dioramaTool = "select";
        ST.dioramaLinkFrom = "";
        ST.dioramaGhost = null;
      }
      CTRL_HOOKS.renderChromeAndCanvas?.(host, ST.ctx);
      return true;
    }
    case "diorama-open-place": {
      if (!isGM || ST.asPlayer) return true;
      ST.dioramaEditMode = true;
      ST.dioramaTool = "place";
      ST.dioramaLinkFrom = "";
      CTRL_HOOKS.renderChromeAndCanvas?.(host, ST.ctx);
      return true;
    }
    case "diorama-open-generator": {
      if (!isGM || ST.asPlayer || !ST.dioramaKey) return true;
      const srcNode = ST.dioramaKey === "commorragh"
        ? null
        : (W.nodes.find(n => n.id === ST.dioramaKey) || ST.dioramaSourceNode || null);
      openDioramaGeneratorDialog({
        node: srcNode,
        currentData: ST.dioramaData,
        onGenerated: async (generated, mode) => {
          const { data: cur } = editableDiorama();
          const finalDio = mode === "append" ? mergeDioramaData(cur, generated) : generated;
          ST.dioramaSelId = "";
          ST.dioramaLinkFrom = "";
          ST.dioramaEditMode = true;
          ST.dioramaStrata = new Set(COMMORRAGH_STRATA.map(s => s.id));
          ST.dioramaDysjunction = finalDio.skyMood === "breach";
          await persistDiorama(finalDio);
          ST.dioramaCam.reset(finalDio.nodes.length >= 24);
          ui.notifications?.info(
            mode === "append"
              ? `Район достроен: теперь ${finalDio.nodes.length} зд. и ${finalDio.links.length} связей.`
              : `Узел сгенерирован: ${finalDio.nodes.length} зд. и ${finalDio.links.length} связей.`
          );
        }
      });
      return true;
    }
    case "diorama-quick-reroll": {
      if (!isGM || ST.asPlayer || !ST.dioramaKey) return true;
      const srcNode = ST.dioramaKey === "commorragh"
        ? null
        : (W.nodes.find(n => n.id === ST.dioramaKey) || ST.dioramaSourceNode || null);
      const preset = inferDioramaPresetForNode(srcNode);
      const seed = `dio-${Math.floor(10000 + Math.random() * 89999)}`;
      const generated = generateDioramaLayout({
        id: ST.dioramaKey,
        title: ST.dioramaData?.title || preset.title,
        subtitle: ST.dioramaData?.subtitle || preset.subtitle,
        biome: preset.biome,
        layout: preset.layout,
        scale: preset.scale,
        seed,
        ensureGate: true,
        ensureSun: true,
        ensurePort: true,
        ensureLandmark: true,
        ensureUnderbelly: preset.biome === "drukhari_subrealm" || preset.scale === "citadel",
        ensureBreach: preset.biome === "warp_breach" || preset.biome === "drukhari_subrealm",
        sourceNode: srcNode
      });
      ST.dioramaSelId = "";
      ST.dioramaLinkFrom = "";
      ST.dioramaStrata = new Set(COMMORRAGH_STRATA.map(s => s.id));
      ST.dioramaDysjunction = generated.skyMood === "breach";
      await persistDiorama(generated);
      ui.notifications?.info(`Узел пересобран (${seed}): ${generated.nodes.length} зд., ${generated.links.length} связей.`);
      return true;
    }
    case "diorama-set-stamp": {
      if (!isGM || ST.asPlayer) return true;
      const stp = DIORAMA_DISTRICT_STAMPS.find(s => s.key === el?.dataset?.val);
      if (stp) {
        ST.dioramaStampKey = stp.key;
        if (COMMORRAGH_STRATA_MAP[stp.defaultStratum]) ST.dioramaPlaceStratum = stp.defaultStratum;
      }
      ST.dioramaEditMode = true;
      ST.dioramaTool = "stamp";
      ST.dioramaLinkFrom = "";
      CTRL_HOOKS.renderChromeAndCanvas?.(host, ST.ctx);
      return true;
    }
    case "diorama-autoconnect": {
      if (!isGM || ST.asPlayer || !ST.dioramaKey) return true;
      const { data } = editableDiorama();
      const added = autoConnectDioramaLinks(data, { density: "balanced", defaultType: ST.dioramaLinkType || "webway" });
      if (added > 0) {
        await persistDiorama(data);
        ui.notifications?.info(`Авто-мосты: проложено связей — ${added}.`);
      } else {
        ui.notifications?.info("Все объекты уже соединены.");
      }
      return true;
    }
    case "diorama-relax": {
      if (!isGM || ST.asPlayer || !ST.dioramaKey) return true;
      const { data } = editableDiorama();
      const moved = relaxDioramaLayout(data, { iterations: 20, minGap: 15 });
      if (moved > 0) {
        await persistDiorama(data);
        ui.notifications?.info(`Компоновка разведена: смещено объектов — ${moved}.`);
      } else {
        ui.notifications?.info("Перекрывающихся зданий не найдено.");
      }
      return true;
    }
    case "diorama-clear-all": {
      if (!isGM || ST.asPlayer || !ST.dioramaKey) return true;
      const ok = await WhDialog.confirm({
        title: "Очистить 3D-сцену узла",
        content: "<p>Удалить все объекты и связи из текущего измерения, чтобы застроить его с чистого листа? (<b>Ctrl+Z</b> вернёт всё назад.)</p>",
        yesLabel: "Очистить",
        noLabel: "Отмена"
      });
      if (!ok) return true;
      const { data } = editableDiorama();
      data.nodes = [];
      data.links = [];
      ST.dioramaSelId = "";
      ST.dioramaLinkFrom = "";
      await persistDiorama(data);
      ui.notifications?.info("Сцена очищена — можно строить с чистого листа или запустить Генератор.");
      return true;
    }
    case "diorama-quick-preset": {
      if (!isGM || ST.asPlayer) return true;
      const preset = DIORAMA_QUICK_PRESETS.find(p => p.key === el?.dataset?.val);
      if (preset) {
        ST.dioramaPlaceArchetype = preset.archetype;
        ST.dioramaPlaceGlb = ST.dioramaKey === "commorragh" ? "" : preset.glbFile;
        ST.dioramaPlaceStratum = preset.stratum;
        ST.dioramaPlaceFaction = preset.factionId;
      }
      ST.dioramaEditMode = true;
      ST.dioramaTool = "place";
      ST.dioramaLinkFrom = "";
      CTRL_HOOKS.renderChromeAndCanvas?.(host, ST.ctx);
      return true;
    }
    case "diorama-set-place-stratum": {
      if (COMMORRAGH_STRATA_MAP[el?.dataset?.val]) {
        ST.dioramaPlaceStratum = el.dataset.val;
        CTRL_HOOKS.renderChromeAndCanvas?.(host, ST.ctx);
      }
      return true;
    }
    case "diorama-set-place-glb": {
      ST.dioramaPlaceGlb = String(el?.value ?? "");
      return true;
    }
    case "diorama-set-place-arch": {
      if (COMMORRAGH_ARCHETYPE_META[el?.value]) ST.dioramaPlaceArchetype = el.value;
      return true;
    }
    case "diorama-set-place-fac": {
      if (COMMORRAGH_FACTIONS[el?.value]) ST.dioramaPlaceFaction = el.value;
      return true;
    }
    case "diorama-toggle-autolink": {
      ST.dioramaAutoLink = Boolean(el?.checked);
      return true;
    }
    case "diorama-toggle-place-gmonly": {
      ST.dioramaPlaceGmOnly = Boolean(el?.checked);
      return true;
    }
    case "diorama-start-link": {
      if (!isGM || ST.asPlayer) return true;
      const did = el?.dataset?.id || ST.dioramaSelId;
      if (!did) return true;
      ST.dioramaEditMode = true;
      ST.dioramaTool = "link";
      ST.dioramaLinkFrom = did;
      CTRL_HOOKS.renderChromeAndCanvas?.(host, ST.ctx);
      return true;
    }
    case "diorama-cancel-link": {
      ST.dioramaLinkFrom = "";
      CTRL_HOOKS.renderChromeAndCanvas?.(host, ST.ctx);
      return true;
    }
    case "diorama-set-link-type": {
      if (COMMORRAGH_LINK_TYPES[el?.dataset?.val]) {
        ST.dioramaLinkType = el.dataset.val;
        CTRL_HOOKS.renderChromeAndCanvas?.(host, ST.ctx);
      }
      return true;
    }
    case "diorama-toggle-link-chain": {
      ST.dioramaLinkChain = Boolean(el?.checked);
      return true;
    }
    case "diorama-dup-node": {
      if (!isGM || ST.asPlayer) return true;
      const did = el?.dataset?.id || ST.dioramaSelId;
      if (!did) return true;
      const { data } = editableDiorama();
      const copy = duplicateDioramaNode(data, did);
      if (copy) {
        ST.dioramaSelId = copy.id;
        await persistDiorama(data);
        ui.notifications?.info(`Создана копия объекта «${copy.name}».`);
      }
      return true;
    }
    case "diorama-toggle-gmonly": {
      if (!isGM || ST.asPlayer) return true;
      const did = el?.dataset?.id || ST.dioramaSelId;
      if (!did) return true;
      const { data } = editableDiorama();
      const n = data.nodes.find(x => x.id === did);
      if (n) {
        n.gmOnly = !n.gmOnly;
        await persistDiorama(data);
        ui.notifications?.info(n.gmOnly ? `«${n.name}» скрыт от игроков.` : `«${n.name}» открыт игрокам.`);
      }
      return true;
    }
    case "diorama-del-node": {
      if (!isGM || ST.asPlayer) return true;
      const did = el?.dataset?.id || ST.dioramaSelId;
      if (!did) return true;
      const { data } = editableDiorama();
      if (ST.dioramaKey === "commorragh" && data.nodes.some(n => n.id===did && (n.siege||n.uprising))) {
        ui.notifications?.warn("Завершите конфликт перед удалением места.");
        return true;
      }
      data.nodes = data.nodes.filter(x => x.id !== did);
      data.links = data.links.filter(l => l.fromId !== did && l.toId !== did);
      if (ST.dioramaSelId === did) ST.dioramaSelId = "";
      if (ST.dioramaLinkFrom === did) ST.dioramaLinkFrom = "";
      await persistDiorama(data);
      return true;
    }
    case "diorama-del-link": {
      if (!isGM || ST.asPlayer) return true;
      const lid = el?.dataset?.id;
      if (!lid) return true;
      const { data } = editableDiorama();
      data.links = data.links.filter(l => l.id !== lid);
      await persistDiorama(data);
      return true;
    }
    case "diorama-reset-default": {
      if (!isGM || ST.asPlayer || !ST.dioramaKey) return true;
      const ok = await WhDialog.confirm({
        title: "Сбросить измерение к исходному",
        content: "<p>Удалить все ручные правки в этой 3D-диораме и восстановить исходную версию?</p>",
        yesLabel: "Сбросить",
        noLabel: "Отмена"
      });
      if (!ok) return true;
      if (W.dioramas && W.dioramas[ST.dioramaKey]) {
        delete W.dioramas[ST.dioramaKey];
        ST.dioramaSelId = "";
        ST.dioramaLinkFrom = "";
        ST.dioramaLoadedSig = "";
        await persistWebway(W);
        ui.notifications?.info("Измерение возвращено к исходной конфигурации.");
      }
      return true;
    }
    default:
      return false;
  }
}
