// module/apps/smart-templates.mjs
// Умные шаблоны Blast / Spray / Flame / Psychic Blast (Warhammer DBC).
// Foundry v14: нативные Region-шаблоны (`canvas.regions.placeRegion`, `region.tokens`).
// Foundry v13: автоматический фоллбэк на `MeasuredTemplate` + `collectTokensInTemplate`.
// Все расчётные функции чистые и 100% тестируются в Node без глобалов Foundry.

import { collectTokensInTemplate, unitToMetersFactor } from "../combat/tactical-geometry.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { esc, NS } from "../helpers/html.mjs";
import { applyChatMode, chatMode } from "../helpers/utils.mjs";
import { safeUuidSync } from "../helpers/actor-resolve.mjs";
import { openGroupSaveDialog } from "./group-saves.mjs";

const HEX_COLOR_RE = /^#[0-9a-fA-F]{3,8}$/;
const SPRAY_TEXT_RE = /spray|flamer|огнем[её]т|распыл/iu;
const FLAME_NAME_RE = /flamer|огнем[её]т/iu;
const BARRAGE_TEXT_RE = /barrage|залп|артобстрел/iu;
const CONE_TEXT_RE = /cone|spray|конус|веер|стру[яюи]/iu;
const LINE_TEXT_RE = /line|beam|ray|лини[яюи]|луч/iu;
const PSY_BLAST_TEXT_RE = /blast|взрыв|област|aoe|волна/iu;

const KIND_COLORS = Object.freeze({
  blast: "#ff6b2b", barrage: "#e0522b", smoke: "#8fa3b0", haywire: "#4fd1ff",
  spray: "#ff9d3b", flame: "#ff521b", psychic_blast: "#a270ff", psychic_cone: "#b57aff", psychic_line: "#9868ff"
});

const _safeColor = (raw, fb = "#ff6b2b") => (HEX_COLOR_RE.test(String(raw || "").trim()) ? String(raw).trim() : fb);
const _tokenId = (tok) => String(tok?.id ?? tok?.document?.id ?? "");
const _tokenName = (tok) => String(tok?.name ?? tok?.document?.name ?? tok?.actor?.name ?? "Цель");
const _tokenUuid = (tok) => String(tok?.document?.uuid ?? tok?.uuid ?? "");

function _unwrapHtmlRoot(html) {
  if (!html) return null;
  if (typeof html.querySelectorAll === "function") return html;
  return html[0] && typeof html[0].querySelectorAll === "function" ? html[0] : null;
}

function _safeChatPayload(data) {
  if (globalThis.foundry && globalThis.ChatMessage) return applyChatMode(data, chatMode());
  return data;
}

function _extractCenter(tok, gridSize = 100) {
  if (!tok || typeof tok !== "object") return null;
  const obj = tok.object ?? tok.token ?? tok;
  if (obj.center && Number.isFinite(Number(obj.center.x)) && Number.isFinite(Number(obj.center.y))) {
    return { x: Number(obj.center.x), y: Number(obj.center.y) };
  }
  const doc = obj.document ?? obj;
  if (Number.isFinite(Number(doc.x)) && Number.isFinite(Number(doc.y))) {
    const w = Number(doc.width), h = Number(doc.height);
    if (Number.isFinite(w) && Number.isFinite(h) && (obj.document || obj.actor || doc.texture || doc.actorId)) {
      const gs = Number(gridSize) || 100;
      return { x: Number(doc.x) + (w * gs) / 2, y: Number(doc.y) + (h * gs) / 2 };
    }
    return { x: Number(doc.x), y: Number(doc.y) };
  }
  return null;
}

function _resolveGrid(grid = null) {
  const g = grid || {};
  const cDim = globalThis.canvas?.dimensions;
  const sGrid = globalThis.canvas?.scene?.grid;
  const gridSize = Math.max(1, Number(g.gridSize ?? g.size ?? cDim?.size ?? globalThis.canvas?.grid?.size ?? sGrid?.size) || 100);
  const gridDistance = Math.max(0.1, Number(g.gridDistance ?? g.distance ?? cDim?.distance ?? sGrid?.distance) || 2);
  const units = String(g.units ?? sGrid?.units ?? cDim?.units ?? "м").trim() || "м";
  const unitFactor = Math.max(0.01, Number(unitToMetersFactor(units)) || 1);
  const pxPerMeter = (gridSize / gridDistance) / unitFactor;
  return { gridSize, gridDistance, units, unitFactor, pxPerMeter, meterPerPx: 1 / pxPerMeter };
}

function _normalizeProps(weapon, props) {
  const raw = (Array.isArray(props) && props.length) ? props
    : (Array.isArray(weapon?.system?.weaponProps) ? weapon.system.weaponProps
      : (Array.isArray(weapon?.system?.properties) ? weapon.system.properties : []));
  const out = [];
  for (const p of raw) {
    if (!p) continue;
    if (typeof p === "string") {
      const m = p.trim().match(/^([a-zA-Z]+)\s*(?:\(\s*(\d+(?:\.\d+)?)\s*\))?$/);
      out.push(m ? { key: m[1].toLowerCase(), rating: m[2] ? Number(m[2]) : 0 } : { key: p.trim().toLowerCase(), rating: 0 });
    } else if (typeof p === "object" && p.key) {
      out.push({ key: String(p.key).trim().toLowerCase(), rating: Number(p.rating) || 0 });
    }
  }
  return out;
}

/** Извлекает спецификацию тактического шаблона из оружия, психосилы или явных параметров. */
export function extractTemplateSpecFromWeapon({
  weapon = null, props = null, blastMeters = 0, isSpray = false, isFlame = false,
  isPsychic = false, rangeMeters = 0, label = "", color = ""
} = {}) {
  const sys = weapon?.system || {};
  const list = _normalizeProps(weapon, props);
  const findProp = (k) => list.find(p => p.key === k) || null;

  const blastProp = findProp("blast");
  const barrageProp = findProp("barrage");
  const smokeProp = findProp("smoke");
  const haywireProp = findProp("haywire");
  const wType = String(sys.weaponType || "");
  const wName = String(weapon?.name || "");
  const powerMeta = `${sys.powerType || ""} ${sys.targetMode || ""} ${sys.special || ""}`;

  const blastRating = Math.max(Number(blastMeters) || 0, Number(blastProp?.rating) || 0);
  const barrageRating = Number(barrageProp?.rating) || (barrageProp || BARRAGE_TEXT_RE.test(wType) ? 4 : 0);
  const smokeRating = Number(smokeProp?.rating) || 0;
  const haywireRating = Number(haywireProp?.rating) || 0;
  const effBlast = Math.max(blastRating, barrageRating, smokeRating, haywireRating);

  const effFlame = Boolean(isFlame || findProp("flame") || wType.toLowerCase() === "flame" || FLAME_NAME_RE.test(wName));
  const effSpray = Boolean(isSpray || findProp("spray") || SPRAY_TEXT_RE.test(wType));
  const effPsychic = Boolean(isPsychic || weapon?.type === "psyPower" || weapon?.type === "psychicPower" || wType.toLowerCase() === "psychic");
  const effRange = Number(rangeMeters || sys.range) || 0;

  let kind, shapeType, radiusMeters = 0, lengthMeters = 0, angleDeg = 0, widthMeters = 0;
  let allowDodge = true, dodgeMod = 0;

  if (effPsychic) {
    const wantsCone = effSpray || CONE_TEXT_RE.test(powerMeta);
    const wantsLine = !wantsCone && LINE_TEXT_RE.test(powerMeta);
    const wantsBlast = effBlast > 0 || PSY_BLAST_TEXT_RE.test(`${powerMeta} ${wName}`) || Boolean(isPsychic);
    if (wantsCone) { kind = "psychic_cone"; shapeType = "cone"; lengthMeters = effRange || 20; radiusMeters = lengthMeters; angleDeg = 30; }
    else if (wantsLine) { kind = "psychic_line"; shapeType = "line"; lengthMeters = effRange || 20; widthMeters = 2; }
    else if (wantsBlast) { kind = "psychic_blast"; shapeType = "circle"; radiusMeters = effBlast || (Number(sys.blast) || 0) || Math.min(effRange || 5, 15) || 5; }
    else return null;
  } else if (effBlast > 0) {
    shapeType = "circle";
    radiusMeters = effBlast;
    if (blastRating > 0) kind = "blast";
    else if (barrageRating > 0) { kind = "barrage"; dodgeMod = -10; }
    else if (smokeRating > 0) { kind = "smoke"; allowDodge = false; }
    else if (haywireRating > 0) { kind = "haywire"; allowDodge = false; }
    else kind = "blast";
  } else if (effSpray || effFlame) {
    kind = effFlame ? "flame" : "spray";
    shapeType = "cone";
    angleDeg = 30;
    lengthMeters = effRange || 30;
    radiusMeters = lengthMeters;
  } else {
    return null;
  }

  const base = wName ? `${wName} — ` : "";
  const tagMap = { blast: effFlame ? "Огненный взрыв" : "Взрыв", barrage: "Залп", smoke: "Дым", haywire: "ЭМИ-поле", psychic_blast: "Пси-взрыв" };
  const defaultLabel = shapeType === "cone"
    ? `${base}${kind === "psychic_cone" ? "Пси-конус" : (effFlame ? "Пламя" : "Распыление")} ${angleDeg}° (${lengthMeters} м)`
    : (shapeType === "line" ? `${base}Пси-линия (${lengthMeters}×${widthMeters} м)` : `${base}${tagMap[kind] || "Взрыв"} (${radiusMeters} м)`);

  return {
    kind, shapeType, radiusMeters, lengthMeters, angleDeg, widthMeters,
    label: String(label || defaultLabel).trim(),
    color: _safeColor(color, KIND_COLORS[kind] || "#ff6b2b"),
    allowDodge, dodgeMod, flame: effFlame, blastRating: effBlast
  };
}

function _resolveCollisionTester(type = "move", testCollisionFn = null) {
  if (typeof testCollisionFn === "function") return (o, t) => Boolean(testCollisionFn(o, t, { type, mode: "any" }));
  const backend = globalThis.CONFIG?.Canvas?.polygonBackends?.[type];
  if (typeof backend?.testCollision === "function") return (o, t) => Boolean(backend.testCollision(o, t, { type, mode: "any" }));
  const sweep = globalThis.foundry?.canvas?.geometry?.ClockwiseSweepPolygon;
  if (typeof sweep?.testCollision === "function") return (o, t) => Boolean(sweep.testCollision(o, t, { type, mode: "any" }));
  const walls = globalThis.canvas?.walls;
  const RayCls = globalThis.foundry?.canvas?.geometry?.Ray ?? globalThis.Ray;
  if (typeof walls?.checkCollision === "function" && typeof RayCls === "function") {
    return (o, t) => Boolean(walls.checkCollision(new RayCls(o, t), { type, mode: "any" }));
  }
  return null;
}

/** Разделяет токены на `clear` (прямая видимость/проходимость от центра шаблона) и `blocked` (за стеной). */
export function filterTokensByWallLoS(origin, tokens = [], { type = "move", checkLoS = true, testCollisionFn = null, gridSize = null } = {}) {
  const list = (Array.isArray(tokens) ? tokens : [...(tokens || [])]).filter(Boolean);
  if (!checkLoS || !origin || !list.length) return { clear: list, blocked: [] };
  const gs = Number(gridSize ?? globalThis.canvas?.dimensions?.size ?? globalThis.canvas?.scene?.grid?.size) || 100;
  const originPt = _extractCenter(origin, gs) || { x: Number(origin.x) || 0, y: Number(origin.y) || 0 };
  const tester = _resolveCollisionTester(type, testCollisionFn);
  if (!tester) return { clear: list, blocked: [] };

  const clear = [], blocked = [];
  for (const tok of list) {
    const center = _extractCenter(tok, gs);
    if (!center || Math.hypot(center.x - originPt.x, center.y - originPt.y) < 1e-6) { clear.push(tok); continue; }
    let hit;
    try { hit = Boolean(tester(originPt, center)); } catch { hit = false; }
    (hit ? blocked : clear).push(tok);
  }
  return { clear, blocked };
}

function _shapeFromV14Region(sh, meterPerPx, gridSize) {
  if (!sh || typeof sh !== "object") return null;
  const t = String(sh.type || "circle").toLowerCase();
  const x = Number(sh.x) || 0, y = Number(sh.y) || 0;
  if (t === "circle") return { type: "circle", x, y, radiusMeters: (Number(sh.radius) || 0) * meterPerPx };
  if (t === "cone") {
    return { type: "cone", x, y, distanceMeters: (Number(sh.radius) || 0) * meterPerPx, angleDeg: Number(sh.angle) || 30, directionDeg: Number(sh.rotation ?? sh.direction) || 0 };
  }
  if (t === "line" || t === "ray") {
    return { type: "line", x, y, distanceMeters: (Number(sh.length ?? sh.radius) || 0) * meterPerPx, widthMeters: (Number(sh.width) || gridSize) * meterPerPx, directionDeg: Number(sh.rotation ?? sh.direction) || 0 };
  }
  return null;
}

/** Собирает токены внутри v14 `RegionDocument` или v13 `MeasuredTemplateDocument` с проверкой стен. */
export function collectTargetsInRegionOrTemplate(
  doc,
  { origin = null, checkLoS = true, excludeTokenId = null, grid = null, testCollisionFn = null, tokens = null } = {}
) {
  const d = doc?.document ?? doc;
  if (!d || typeof d !== "object") return { targets: [], blocked: [], origin: null, shapeType: "" };

  const g = _resolveGrid(grid);
  const allTokens = tokens !== null ? (Array.isArray(tokens) ? tokens : [...tokens]) : (globalThis.canvas?.tokens?.placeables || []);
  const excl = excludeTokenId ? String(excludeTokenId) : "";
  const isRegion = Array.isArray(d.shapes) || d.documentName === "Region";
  let shapeType;
  let resolvedOrigin = origin ? (_extractCenter(origin, g.gridSize) || { x: Number(origin.x) || 0, y: Number(origin.y) || 0 }) : null;
  let inside = [];

  if (isRegion) {
    const sh = Array.isArray(d.shapes) ? d.shapes[0] : null;
    shapeType = String(sh?.type || "circle").toLowerCase();
    if (!resolvedOrigin && sh && Number.isFinite(Number(sh.x)) && Number.isFinite(Number(sh.y))) {
      resolvedOrigin = { x: Number(sh.x), y: Number(sh.y) };
    }
    const liveTokens = d.tokens ? [...d.tokens].filter(Boolean) : [];
    if (liveTokens.length > 0 && tokens === null) {
      inside = liveTokens.map(t => t.object ?? t).filter(t => !excl || _tokenId(t) !== excl);
    } else if (sh) {
      const geom = _shapeFromV14Region(sh, g.meterPerPx, g.gridSize);
      if (geom) {
        inside = collectTokensInTemplate(geom, allTokens, {
          gridSize: g.gridSize, gridDistance: g.gridDistance, units: g.units, excludeTokenId: excl || null
        }).map(m => m.token);
      } else if (typeof d.testPoint === "function") {
        inside = allTokens.filter(t => {
          if (excl && _tokenId(t) === excl) return false;
          const c = _extractCenter(t, g.gridSize);
          return c ? Boolean(d.testPoint({ x: c.x, y: c.y, elevation: Number(t.document?.elevation ?? t.elevation) || 0 })) : false;
        });
      }
    }
  } else {
    const rawT = String(d.t || d.type || "circle").toLowerCase();
    shapeType = rawT === "ray" ? "line" : rawT;
    const x = Number(d.x) || 0, y = Number(d.y) || 0;
    if (!resolvedOrigin) resolvedOrigin = { x, y };
    const distM = (Number(d.distance) || 0) * g.unitFactor;
    inside = collectTokensInTemplate({
      type: rawT, x, y, radiusMeters: distM, distanceMeters: distM,
      angleDeg: Number(d.angle) || 30, directionDeg: Number(d.direction) || 0, widthMeters: (Number(d.width) || 2) * g.unitFactor
    }, allTokens, { gridSize: g.gridSize, gridDistance: g.gridDistance, units: g.units, excludeTokenId: excl || null }).map(m => m.token);
  }

  const los = filterTokensByWallLoS(resolvedOrigin, inside, { type: "move", checkLoS, testCollisionFn, gridSize: g.gridSize });
  return { targets: los.clear, blocked: los.blocked, origin: resolvedOrigin, shapeType };
}

function _applyUserTargets(tokens) {
  const user = globalThis.game?.user;
  if (!user) return false;
  const list = (tokens || []).map(t => t?.object ?? t).filter(Boolean);
  const wanted = new Set(list);
  const changes = [...(user.targets || [])].filter(t => !wanted.has(t));
  changes.push(...list.filter(t => !user.targets?.has?.(t)));
  if (changes.length && changes.every(t => typeof t?.setTarget === "function")) {
    changes.forEach((t, i) => t.setTarget(wanted.has(t), { releaseOthers: false, groupSelection: i + 1 < changes.length }));
    return true;
  }
  if (typeof user.updateTokenTargets === "function") {
    user.updateTokenTargets(list.map(t => _tokenId(t)).filter(Boolean));
    return true;
  }
  return false;
}

function _buildTemplateSummaryHtml(spec, doc, docType, targets, blocked) {
  const iconKey = spec.flame ? "fire" : (spec.kind?.startsWith("psychic") ? "warp" : "burst");
  const badge = spec.shapeType === "cone"
    ? `Конус ${spec.angleDeg || 30}° · ${spec.lengthMeters || spec.radiusMeters} м`
    : (spec.shapeType === "line" ? `Линия ${spec.lengthMeters}×${spec.widthMeters || 2} м` : `Круг R=${spec.radiusMeters} м`);
  const caughtHtml = targets.length
    ? targets.map(t => `<span class="wh-tpl-chip">${esc(_tokenName(t))}</span>`).join("")
    : `<span class="wh-tpl-none">В зоне нет открытых целей</span>`;
  const blockedHtml = blocked.length
    ? `<div class="wh-tpl-blocked">🧱 За стеной / преградой (${blocked.length}): ${blocked.map(t => esc(_tokenName(t))).join(", ")}</div>`
    : "";

  const savePreset = spec.flame ? "flame" : (spec.allowDodge ? "dodge_blast" : "hazard");
  const saveBtn = `<button type="button" class="wh-template-group-save-btn" data-save-preset="${esc(savePreset)}" data-save-mod="${Math.trunc(Number(spec.dodgeMod) || 0)}" data-save-title="${esc(spec.label)}" data-token-ids="${esc(JSON.stringify(targets.map(_tokenId).filter(Boolean)))}" data-token-uuids="${esc(JSON.stringify(targets.map(_tokenUuid).filter(Boolean)))}">🎲 Групповое Уклонение / Спасбросок</button>`;
  const clearBtn = `<button type="button" class="wh-clear-template-btn" data-doc-uuid="${esc(doc?.uuid || "")}" data-doc-id="${esc(doc?.id || "")}" data-doc-type="${esc(docType)}" data-scene-id="${esc(globalThis.canvas?.scene?.id || "")}">🗑️ Убрать шаблон</button>`;

  return `<div class="wh-roll-result wh-tpl-card"><div class="roll-header">${rollIcon(iconKey, _safeColor(spec.color))} ${esc(spec.label)} <span class="wh-tpl-badge">${esc(badge)}</span></div><div class="wh-tpl-targets"><div class="wh-tpl-label">Попали в зону (<b>${targets.length}</b>):</div><div class="wh-tpl-chips">${caughtHtml}</div></div>${blockedHtml}<div class="wh-tpl-actions">${saveBtn}${clearBtn}</div></div>`;
}

/** Размещает шаблон (v14 Region / v13 MeasuredTemplate), авто-таргетит цели и постит карточку в чат. */
export async function placeSmartTemplate(spec, { attackerToken = null, applyTargets = true, checkLoS = true, postSummary = true } = {}) {
  const c = globalThis.canvas;
  if (!c?.ready || !c.scene) {
    globalThis.ui?.notifications?.warn("Сцена не готова для размещения шаблона.");
    return null;
  }
  const effSpec = (spec && spec.shapeType) ? spec : extractTemplateSpecFromWeapon({ weapon: spec });
  if (!effSpec) return null;

  const g = _resolveGrid();
  const atkTok = attackerToken || c.tokens?.controlled?.[0] || globalThis.game?.user?.character?.getActiveTokens?.()?.[0] || null;
  const primaryTgt = [...(globalThis.game?.user?.targets || [])][0] || null;
  const atkC = _extractCenter(atkTok, g.gridSize);
  const tgtC = _extractCenter(primaryTgt, g.gridSize);
  let initRot = 0;
  if (atkC && tgtC && (tgtC.x !== atkC.x || tgtC.y !== atkC.y)) {
    initRot = ((Math.atan2(tgtC.y - atkC.y, tgtC.x - atkC.x) * 180 / Math.PI) + 360) % 360;
  } else if (atkTok) {
    initRot = (((Number(atkTok.document?.rotation ?? atkTok.rotation) || 0) - 90) % 360 + 360) % 360;
  }

  let useV14 = typeof c.regions?.placeRegion === "function";
  const color = _safeColor(effSpec.color);
  const metaFlags = { [NS]: { smartTemplate: true, templateKind: effSpec.kind, flame: Boolean(effSpec.flame), blastRating: Number(effSpec.blastRating) || 0 } };
  let doc = null;

  if (useV14) {
    const v14Shape = effSpec.shapeType === "cone"
      ? { type: "cone", x: 0, y: 0, radius: Math.max(1, Math.round((effSpec.lengthMeters || effSpec.radiusMeters || 30) * g.pxPerMeter)), angle: Number(effSpec.angleDeg) || 30, rotation: initRot, curvature: "round" }
      : (effSpec.shapeType === "line"
        ? { type: "line", x: 0, y: 0, length: Math.max(1, Math.round((effSpec.lengthMeters || effSpec.radiusMeters || 20) * g.pxPerMeter)), width: Math.max(1, Math.round((effSpec.widthMeters || 2) * g.pxPerMeter)), rotation: initRot }
        : { type: "circle", x: 0, y: 0, radius: Math.max(1, Math.round((effSpec.radiusMeters || 4) * g.pxPerMeter)) });
    try {
      doc = await c.regions.placeRegion({
        name: effSpec.label || "Шаблон атаки", color, shapes: [v14Shape],
        levels: c.level?.id ? [c.level.id] : [],
        visibility: globalThis.CONST?.REGION_VISIBILITY?.ALWAYS ?? 2,
        highlightMode: "coverage", displayMeasurements: true, flags: metaFlags
      }, { create: true, allowRotation: true });
      if (!doc) return null;
    } catch (err) {
      console.warn("warhammer-dbc | smart-templates v14 placeRegion fallback:", err);
      useV14 = false;
    }
  }
  if (!useV14) {
    const fromAtk = effSpec.shapeType === "cone" || effSpec.shapeType === "line";
    const fallbackC = { x: (c.dimensions?.width || 1000) / 2, y: (c.dimensions?.height || 1000) / 2 };
    const pt = fromAtk ? (atkC || tgtC || fallbackC) : (tgtC || atkC || fallbackC);
    const distU = ((fromAtk ? (effSpec.lengthMeters || effSpec.radiusMeters) : effSpec.radiusMeters) || 4) / g.unitFactor;
    try {
      const created = await c.scene.createEmbeddedDocuments("MeasuredTemplate", [{
        t: effSpec.shapeType === "line" ? "ray" : (effSpec.shapeType || "circle"),
        x: Math.round(pt.x), y: Math.round(pt.y), distance: Math.round(distU * 100) / 100,
        direction: Math.round(initRot), angle: Number(effSpec.angleDeg) || 30,
        width: Math.round(((effSpec.widthMeters || 2) / g.unitFactor) * 100) / 100, fillColor: color, flags: metaFlags
      }]);
      doc = created?.[0] || null;
    } catch (err) {
      console.warn("warhammer-dbc | smart-templates MeasuredTemplate error:", err);
      globalThis.ui?.notifications?.warn?.("Не удалось создать шаблон на сцене (проверьте права доступа).");
      return null;
    }
    if (!doc) return null;
  }

  const excludeTokenId = (effSpec.shapeType === "cone" || effSpec.shapeType === "line") ? _tokenId(atkTok) : null;
  const collected = collectTargetsInRegionOrTemplate(doc, { checkLoS, excludeTokenId });
  if (applyTargets) _applyUserTargets(collected.targets);

  const docType = useV14 ? "Region" : "MeasuredTemplate";
  if (postSummary && typeof globalThis.ChatMessage?.create === "function") {
    await globalThis.ChatMessage.create(_safeChatPayload({
      speaker: { alias: "Система" },
      content: _buildTemplateSummaryHtml(effSpec, doc, docType, collected.targets, collected.blocked),
      flags: { [NS]: { smartTemplate: { docUuid: doc.uuid || "", docType, kind: effSpec.kind } } }
    }));
  }
  return { doc, docType, spec: effSpec, targets: collected.targets, blocked: collected.blocked, origin: collected.origin, shapeType: collected.shapeType };
}

/** Безопасная HTML-кнопка размещения шаблона для карточек атак/психосил. */
export function buildPlaceTemplateButtonHtml(spec, { attackerTokenUuid = "", label = "" } = {}) {
  if (!spec || typeof spec !== "object" || !spec.shapeType) return "";
  const safe = {
    kind: String(spec.kind || "blast"), shapeType: String(spec.shapeType || "circle"),
    radiusMeters: Number(spec.radiusMeters) || 0, lengthMeters: Number(spec.lengthMeters) || 0,
    angleDeg: Number(spec.angleDeg) || 0, widthMeters: Number(spec.widthMeters) || 0,
    label: String(spec.label || "Шаблон"), color: _safeColor(spec.color),
    allowDodge: Boolean(spec.allowDodge), dodgeMod: Math.trunc(Number(spec.dodgeMod) || 0),
    flame: Boolean(spec.flame), blastRating: Number(spec.blastRating) || 0
  };
  const iconKey = safe.flame ? "fire" : (safe.kind.startsWith("psychic") ? "warp" : "burst");
  return `<button type="button" class="wh-place-template-btn" data-template-spec="${esc(JSON.stringify(safe))}" data-attacker-token="${esc(attackerTokenUuid)}">${rollIcon(iconKey, safe.color)} ${esc(String(label || `Шаблон: ${safe.label}`).trim())}</button>`;
}

function _resolveTemplateTokensFromDataset(ds) {
  const out = [], seen = new Set();
  const add = (tok) => {
    const obj = tok?.object ?? tok;
    if (!obj?.actor) return;
    const key = _tokenUuid(obj) || _tokenId(obj);
    if (key && seen.has(key)) return;
    if (key) seen.add(key);
    out.push(obj);
  };
  if (ds.tokenUuids) { try { for (const u of JSON.parse(ds.tokenUuids)) { const d = safeUuidSync(u); if (d) add(d); } } catch { /* ignore */ } }
  if (ds.tokenIds) { try { for (const id of JSON.parse(ds.tokenIds)) { const t = globalThis.canvas?.tokens?.get?.(id); if (t) add(t); } } catch { /* ignore */ } }
  return out;
}

function _canDeleteTemplateDoc(doc) {
  if (!doc) return false;
  const user = globalThis.game?.user;
  if (!user) return doc.isOwner !== false;
  if (user.isGM || doc.isOwner === true) return true;
  try { return Boolean(doc.testUserPermission?.(user, "OWNER")); } catch { return false; }
}

/** Привязывает чат-кнопки `.wh-place-template-btn`, `.wh-clear-template-btn`, `.wh-template-group-save-btn`. */
export function bindSmartTemplateChatHandlers(html, message = null) {
  const root = _unwrapHtmlRoot(html);
  if (!root) return;

  // Авто-вставка 1-клик кнопки умного шаблона из флага сообщения (без обратного импорта combat -> apps).
  const flagSpec = message?.flags?.[NS]?.templateSpec;
  if (flagSpec && typeof flagSpec === "object" && flagSpec.shapeType && !root.querySelector(".wh-place-template-btn")) {
    const card = root.querySelector(".wh-roll-result") || root;
    const atkTokUuid = String(
      message?.flags?.[NS]?.attack?.tokenUuid
      || message?.flags?.[NS]?.psyCast?.tokenUuid
      || ""
    );
    const btnHtml = buildPlaceTemplateButtonHtml(flagSpec, { attackerTokenUuid: atkTokUuid });
    if (btnHtml && typeof document !== "undefined") {
      const wrap = document.createElement("div");
      wrap.className = "wh-template-bar roll-wprop-effects";
      wrap.innerHTML = btnHtml;
      const anchor = card.querySelector(".roll-dice-details, .roll-defense-btns, .roll-apply-dmg-section");
      if (anchor) anchor.before(wrap);
      else card.append(wrap);
    }
  }

  root.querySelectorAll(".wh-place-template-btn").forEach(btn => {
    if (btn.dataset.whTplBound === "1") return;
    btn.dataset.whTplBound = "1";
    btn.addEventListener("click", async (ev) => {
      ev.preventDefault();
      if (btn.dataset.busy === "1") return;
      let spec;
      try { spec = JSON.parse(btn.dataset.templateSpec || "null"); } catch { spec = null; }
      if (!spec) return;
      const atkDoc = btn.dataset.attackerToken ? safeUuidSync(btn.dataset.attackerToken) : null;
      btn.dataset.busy = "1";
      try { await placeSmartTemplate(spec, { attackerToken: atkDoc?.object ?? atkDoc ?? null }); }
      catch (err) { console.error("warhammer-dbc | placeSmartTemplate:", err); globalThis.ui?.notifications?.error?.("Не удалось разместить шаблон."); }
      finally { delete btn.dataset.busy; }
    });
  });

  root.querySelectorAll(".wh-clear-template-btn").forEach(btn => {
    if (btn.dataset.whTplBound === "1") return;
    btn.dataset.whTplBound = "1";
    btn.addEventListener("click", async (ev) => {
      ev.preventDefault();
      if (btn.disabled || btn.dataset.busy === "1") return;
      const ds = btn.dataset;
      let doc = ds.docUuid ? safeUuidSync(ds.docUuid) : null;
      if (!doc && ds.docId) {
        const sc = (ds.sceneId && globalThis.game?.scenes?.get?.(ds.sceneId)) || globalThis.canvas?.scene;
        doc = ds.docType === "Region" ? (sc?.regions?.get?.(ds.docId) || null) : (sc?.templates?.get?.(ds.docId) || sc?.regions?.get?.(ds.docId) || null);
      }
      if (!doc) { btn.disabled = true; btn.textContent = "✓ Шаблон уже удалён"; return; }
      if (!_canDeleteTemplateDoc(doc)) return globalThis.ui?.notifications?.warn("Убрать шаблон может только ГМ или его владелец.");
      btn.dataset.busy = "1";
      try { await doc.delete(); btn.disabled = true; btn.textContent = "✓ Шаблон убран"; }
      catch (err) { console.error("warhammer-dbc | deleteSmartTemplate:", err); globalThis.ui?.notifications?.error?.("Не удалось удалить шаблон."); }
      finally { delete btn.dataset.busy; }
    });
  });

  root.querySelectorAll(".wh-template-group-save-btn").forEach(btn => {
    if (btn.dataset.whTplBound === "1") return;
    btn.dataset.whTplBound = "1";
    btn.addEventListener("click", (ev) => {
      ev.preventDefault();
      if (globalThis.game?.user && !globalThis.game.user.isGM) {
        globalThis.ui?.notifications?.warn?.("Групповые спасброски доступны только Мастеру (ГМу).");
        return;
      }
      const ds = btn.dataset;
      openGroupSaveDialog({
        presetKey: ds.savePreset || "dodge_blast",
        mod: Number(ds.saveMod) || 0,
        title: ds.saveTitle || "Спасбросок от шаблона",
        tokens: _resolveTemplateTokensFromDataset(ds)
      });
    });
  });
}
