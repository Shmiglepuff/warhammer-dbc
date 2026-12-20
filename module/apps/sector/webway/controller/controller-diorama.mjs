// module/apps/sector/webway/controller/controller-diorama.mjs
// Уровень 2 Паутины: переходы, сохранение, редактирование полей и действия 3D-диорамы.

import { WhDialog } from "../../../../helpers/dialog.mjs";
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

/** Подтянуть актуальную 3D-диораму из `W.dioramas` (автоматически синхронизирует Undo, Redo, «Игрок» и правки ГМа). */
export function syncActiveDioramaFromWebway(W, isGM, { forceReload = false } = {}) {
  if (!ST.dioramaKey) return null;
  const srcNode = ST.dioramaKey === "commorragh"
    ? null
    : (W?.nodes?.find(n => n.id === ST.dioramaKey) || ST.dioramaSourceNode || null);
  const fullData = resolveOrGenerateDioramaForNode(W, srcNode);
  const viewData = projectDioramaView(fullData, { isGM, asPlayer: ST.asPlayer });
  const sig = `${ST.dataRev}|${ST.dioramaKey}|${isGM ? 1 : 0}|${ST.asPlayer ? 1 : 0}|${JSON.stringify(viewData)}`;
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
export async function persistDiorama(nextDioData, { recordUndo = true } = {}) {
  if (!ST.dioramaKey) return;
  const W = editableWebway();
  if (!W.dioramas || typeof W.dioramas !== "object") W.dioramas = {};
  W.dioramas[ST.dioramaKey] = normalizeDioramaData(nextDioData, ST.dioramaKey);
  ST.dioramaLoadedSig = "";
  await persistWebway(W, { recordUndo });
}

/** Найти ближайший объект диорамы для авто-связи при постановке нового объекта. */
export function findNearestDioramaNode(data, x, y, z, maxDist = 42) {
  if (!data?.nodes?.length) return null;
  let best = null, bestD = maxDist;
  for (const n of data.nodes) {
    const d = Math.hypot(n.x - x, (n.y - y) * 0.8, n.z - z);
    if (d < bestD) { bestD = d; best = n; }
  }
  return best;
}

export async function enterDiorama(nodeOrNull, host) {
  if (ST.transitioning || !host) return;
  ST.transitioning = true;
  const flash = host.querySelector(".ww-warp-flash");
  const animOff = isAnimOff();
  try {
    const W = currentWebway();
    const isGM = Boolean(game.user?.isGM);
    const key = dioramaKeyForNode(nodeOrNull);
    const fullData = resolveOrGenerateDioramaForNode(W, nodeOrNull);
    const data = projectDioramaView(fullData, { isGM, asPlayer: ST.asPlayer });
    if (ST.level === 1 && is3DActive() && !animOff) {
      if (nodeOrNull) {
        const [tx, tz] = ST.cam3d.atlasToWorld(nodeOrNull.x, nodeOrNull.y);
        const ty = nodeWorldY(nodeOrNull, W);
        ST.cam3d.animateTo({ tx, ty, tz, dist: 240 }, 260);
      } else {
        ST.cam3d.animateTo({ tx: 0, ty: 0, tz: 0, dist: 340 }, 260);
      }
      CTRL_HOOKS.startLoop?.();
    }
    if (flash && !animOff) {
      flash.classList.add("is-on");
      await waitMs(250);
    }

    const dioCanvas = host.querySelector(".ww-dio-gl");
    if (!ST.diorama && dioCanvas) {
      ST.diorama = new WebwayDioramaWebGL(dioCanvas, {
        onAssetReady: () => { ST.dirtyFrame = true; if (ST.paused || isAnimOff()) CTRL_HOOKS.drawFrame?.(); }
      });
    }
    if (!ST.diorama?.ok) {
      ui.notifications?.warn("WebGL2 недоступен — 3D-диорама не может быть открыта.");
      return;
    }

    ST.dioramaKey = key;
    ST.dioramaSourceNode = nodeOrNull ? { ...nodeOrNull } : null;
    ST.diorama.loadDiorama(data);
    ST.dioramaData = data;
    ST.dioramaLoadedSig = `${ST.dataRev}|${key}|${isGM ? 1 : 0}|${ST.asPlayer ? 1 : 0}|${JSON.stringify(data)}`;
    ST.dioramaSelId = "";
    ST.dioramaHovId = "";
    ST.dioramaTool = "select";
    ST.dioramaLinkFrom = "";
    ST.dioramaGhost = null;
    ST.dioramaStrata = new Set(COMMORRAGH_STRATA.map(s => s.id));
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
    if (animOff) {
      ST.dioramaCam.jumpTo({ tx: 0, ty: isComm ? 5 : 3, tz: isComm ? 2 : 0, yaw: 0.68, pitch: isComm ? 0.36 : 0.40, dist: isComm ? 96 : 68 });
      ST.dioramaCam.autoRotate = false;
    } else {
      ST.dioramaCam.jumpTo({ tx: 0, ty: isComm ? 22 : 14, tz: 0, yaw: 0.45, pitch: 0.54, dist: isComm ? 148 : 108 });
      ST.dioramaCam.flyTo({ tx: 0, ty: isComm ? 5 : 3, tz: isComm ? 2 : 0, yaw: 0.68, pitch: isComm ? 0.36 : 0.40, dist: isComm ? 96 : 68 }, 0.85);
    }

    CTRL_HOOKS.renderChromeAndCanvas?.(host, ST.ctx);
    if (flash && !animOff) await waitMs(60);
  } finally {
    if (flash) flash.classList.remove("is-on");
    ST.transitioning = false;
  }
}

export async function exitDiorama(host) {
  if (ST.transitioning || ST.level !== 2 || !host) return;
  ST.transitioning = true;
  const flash = host.querySelector(".ww-warp-flash");
  const animOff = isAnimOff();
  try {
    if (flash && !animOff) {
      flash.classList.add("is-on");
      await waitMs(220);
    }
    ST.level = 1;
    ST.drag = null;
    ST.dioramaHovId = "";
    ST.dioramaLabelBoxes = [];
    ST.dioZoomOutAcc = 0;
    ST.dioZoomOutAt = 0;
    if (ST.diorama) {
      try { ST.diorama.dispose(); } catch {}
      ST.diorama = null;
      ST.dioramaLoadedSig = "";
    }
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
  ST.dioramaStrata.add(n.stratum);
  if (fly) {
    const meta = COMMORRAGH_ARCHETYPE_META[n.archetype] || { footprint: 4, height: 12 };
    const sc = n.scale || 1;
    const aimY = n.y + (n.inverted ? -meta.height * 0.25 : meta.height * 0.30) * sc;
    const flyDist = Math.max(20, Math.min(48, Math.max(meta.footprint * 4.2, meta.height * 1.9) * sc));
    ST.dioramaCam.flyTo({ tx: n.x, ty: aimY, tz: n.z, pitch: 0.34, dist: flyDist }, isAnimOff() ? 0.05 : 0.72);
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
    ui.notifications?.info(`Связь «${nA.name} ↔ ${nB.name}» уже существует.`);
    CTRL_HOOKS.renderChromeAndCanvas?.(host, ST.ctx);
    return false;
  }
  const lType = COMMORRAGH_LINK_TYPES[ST.dioramaLinkType] ? ST.dioramaLinkType : "webway";
  data.links.push({
    id: makeDioramaId("dl"),
    fromId: nA.id,
    toId: nB.id,
    type: lType,
    label: COMMORRAGH_LINK_TYPES[lType].name
  });
  ST.dioramaSelId = nB.id;
  ST.dioramaLinkFrom = ST.dioramaLinkChain !== false ? nB.id : "";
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
      await enterDiorama(node, host);
      return true;
    }
    case "enter-diorama-builder": {
      if (!isGM || ST.asPlayer) return true;
      const nid = el?.dataset?.id || (ST.sel?.kind === "node" ? ST.sel.id : "");
      const node = W.nodes.find(x => x.id === nid) || null;
      await enterDiorama(node, host);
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
      if (sid) {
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
        ST.dioramaPlaceGlb = preset.glbFile;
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
