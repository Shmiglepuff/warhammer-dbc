// ════════════════════════════════════════════════════════════════════════
//  КАРТОГРАФ СЕКТОРА — чистое хранилище мульти-атласа (v3 envelope) и
//  геометрия масштабируемого холста. Без импортов и зависимостей Foundry.
// ════════════════════════════════════════════════════════════════════════

export const W = 2000;
export const H = 1200;
export const MIN_W = 1200;
export const MAX_W = 8000;
export const MIN_H = 800;
export const MAX_H = 5000;
export const PRIMARY_ID = "primary";

export const CANVAS_PRESETS = Object.freeze([
  Object.freeze({ key: "standard",  label: "Стандартный",          w: 2000, h: 1200, hint: "до ~25 систем" }),
  Object.freeze({ key: "large",     label: "Крупный",              w: 3200, h: 2000, hint: "до ~50 систем" }),
  Object.freeze({ key: "calixis",   label: "Огромный (Каликсида)", w: 4800, h: 3000, hint: "60–100+ систем" }),
  Object.freeze({ key: "segmentum", label: "Сегментум",            w: 6400, h: 4000, hint: "мультисектор" })
]);

const BASE_DIAG = Math.hypot(W, H);
const ATLAS_KEYS = [
  "width", "height", "sectors", "subsectors", "zones",
  "routes", "labels", "worlds", "pos", "flags", "ships", "plan", "jump"
];

function clone(val) {
  if (val == null || typeof val !== "object") return val;
  if (typeof structuredClone === "function") return structuredClone(val);
  return JSON.parse(JSON.stringify(val));
}

function makeLocalId(prefix = "sec") {
  const rnd = Math.floor(Math.random() * 1e9).toString(36);
  const ts = Date.now().toString(36).slice(-5);
  return `${prefix}_${ts}${rnd}`.slice(0, 16);
}

function defaultContourPoly(w, h, seedStr = "") {
  let s = 2166136261;
  for (const ch of String(seedStr || `${w}x${h}`)) {
    s ^= ch.charCodeAt(0);
    s = Math.imul(s, 16777619);
  }
  s = (s >>> 0) || 1;
  const nextR = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const n = 22, cx = w / 2, cy = h / 2, rx = w * 0.44, ry = h * 0.43;
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = 0.94 + nextR() * 0.12;
    pts.push([Math.round(cx + Math.cos(a) * rx * k), Math.round(cy + Math.sin(a) * ry * k)]);
  }
  return pts;
}

// ── Размеры холста и масштабирование ────────────────────────────────────

/** Зажать размеры холста в допустимый диапазон `[MIN_W..MAX_W] × [MIN_H..MAX_H]`. */
export function clampSize(w, h) {
  const nw = Number(w), nh = Number(h);
  const cw = Number.isFinite(nw) && nw > 0 ? Math.max(MIN_W, Math.min(MAX_W, Math.round(nw))) : W;
  const ch = Number.isFinite(nh) && nh > 0 ? Math.max(MIN_H, Math.min(MAX_H, Math.round(nh))) : H;
  return { w: cw, h: ch };
}

/** Фактические размеры холста атласа (с безопасным фоллбеком к 2000×1200). */
export function atlasSize(A) {
  return clampSize(A?.width ?? W, A?.height ?? H);
}

/** Центрированный viewBox, гарантирующий видимость рамки и подписей сетки. */
export function fitViewRect(A) {
  const { w, h } = atlasSize(A);
  const aspect = h / w;
  const padX = Math.max(48, w * 0.03);
  const padY = Math.max(42, h * 0.035);
  const vw = Math.max(w + padX * 2, (h + padY * 2) / aspect);
  const vh = vw * aspect;
  return { x: (w - vw) / 2, y: (h - vh) / 2, w: vw, h: vh };
}

/** Максимальная ширина viewBox при отдалении камеры. */
export function maxZoomW(A) {
  const { w, h } = atlasSize(A);
  return Math.max(3400, Math.round(Math.max(w, h) * 1.7));
}

/** Масштабный коэффициент дистанций (ровно 1.0 при 2000×1200 или без width/height). */
export function distScale(A) {
  if (!A || (A.width == null && A.height == null)) return 1;
  const { w, h } = atlasSize(A);
  if (w === W && h === H) return 1;
  return Math.hypot(w, h) / BASE_DIAG;
}

// ── Нормализация одиночного атласа и конверта v3 ────────────────────────

export function blankAtlas({ width = W, height = H } = {}) {
  const { w, h } = clampSize(width, height);
  return {
    width: w, height: h,
    sectors: [], subsectors: [], zones: [],
    routes: [], labels: [], worlds: [],
    pos: {}, flags: {}, ships: {},
    plan: null, jump: null
  };
}

export function normalizeSingleAtlas(raw) {
  const a = raw && typeof raw === "object" ? raw : {};
  const { w, h } = clampSize(a.width ?? W, a.height ?? H);
  return {
    width: w,
    height: h,
    sectors: Array.isArray(a.sectors) ? clone(a.sectors) : [],
    subsectors: Array.isArray(a.subsectors) ? clone(a.subsectors) : [],
    zones: Array.isArray(a.zones) ? clone(a.zones) : [],
    routes: Array.isArray(a.routes) ? clone(a.routes) : [],
    labels: Array.isArray(a.labels) ? clone(a.labels) : [],
    worlds: Array.isArray(a.worlds) ? clone(a.worlds) : [],
    pos: a.pos && typeof a.pos === "object" && !Array.isArray(a.pos) ? clone(a.pos) : {},
    flags: a.flags && typeof a.flags === "object" && !Array.isArray(a.flags) ? clone(a.flags) : {},
    ships: a.ships && typeof a.ships === "object" && !Array.isArray(a.ships) ? clone(a.ships) : {},
    plan: a.plan && typeof a.plan === "object" ? clone(a.plan) : null,
    jump: a.jump && typeof a.jump === "object" ? clone(a.jump) : null
  };
}

function primaryIdOf(raw) {
  const id = raw?._primaryMeta?.id;
  return typeof id === "string" && id.trim() ? id.trim() : PRIMARY_ID;
}

function extraMapOf(raw) {
  return raw?._extra && typeof raw._extra === "object" && !Array.isArray(raw._extra) ? raw._extra : {};
}

function orderedIds(raw) {
  const priId = primaryIdOf(raw);
  const extra = extraMapOf(raw);
  const extraIds = Object.keys(extra);
  const valid = new Set([priId, ...extraIds]);
  const out = [];
  const seen = new Set();
  if (Array.isArray(raw?._order)) {
    for (const id of raw._order) {
      if (typeof id === "string" && valid.has(id) && !seen.has(id)) {
        seen.add(id);
        out.push(id);
      }
    }
  }
  if (!seen.has(priId)) { seen.add(priId); out.unshift(priId); }
  for (const id of extraIds) {
    if (!seen.has(id)) { seen.add(id); out.push(id); }
  }
  return out;
}

function rawSlotFor(raw, id) {
  if (!raw || typeof raw !== "object") return null;
  const priId = primaryIdOf(raw);
  if (!id || id === priId) return raw;
  return extraMapOf(raw)[id] || null;
}

function slotNameOf(raw, id, defaultName = "Сектор") {
  const priId = primaryIdOf(raw);
  if (id === priId) {
    const mName = String(raw?._primaryMeta?.name || "").trim();
    const sName = String(raw?.sectors?.[0]?.name || "").trim();
    const dName = String(defaultName || "").trim();
    return mName || sName || dName || "Сектор";
  }
  const slot = extraMapOf(raw)[id];
  const mName = String(slot?._meta?.name || "").trim();
  const sName = String(slot?.sectors?.[0]?.name || "").trim();
  return mName || sName || id;
}

function buildNormalizedEnvelope(raw, defaultName = "Сектор") {
  const src = raw && typeof raw === "object" ? raw : {};
  const priId = primaryIdOf(src);
  const priAtlas = normalizeSingleAtlas(src);
  const priMetaSrc = src._primaryMeta && typeof src._primaryMeta === "object" ? src._primaryMeta : {};
  const env = {
    ...priAtlas,
    _v: 3,
    _primaryMeta: {
      id: priId,
      name: String(priMetaSrc.name || priAtlas.sectors?.[0]?.name || "").trim() || (priMetaSrc.name === "" ? "" : String(defaultName || "").trim()),
      gmOnly: !!priMetaSrc.gmOnly,
      presetKey: String(priMetaSrc.presetKey || "")
    },
    _order: [],
    _extra: {}
  };
  const extraSrc = extraMapOf(src);
  for (const [eid, eslot] of Object.entries(extraSrc)) {
    if (!eid || eid === priId || !eslot || typeof eslot !== "object") continue;
    const norm = normalizeSingleAtlas(eslot);
    const em = eslot._meta && typeof eslot._meta === "object" ? eslot._meta : {};
    env._extra[eid] = {
      ...norm,
      _meta: {
        name: String(em.name || norm.sectors?.[0]?.name || eid).trim() || eid,
        gmOnly: !!em.gmOnly,
        presetKey: String(em.presetKey || "")
      }
    };
  }
  env._order = orderedIds({ ...src, _primaryMeta: env._primaryMeta, _extra: env._extra });
  return env;
}

/** Упорядоченный список видимых секторов в конверте. */
export function listAtlasEntries(raw, { isGM = true, defaultName = "Сектор" } = {}) {
  const src = raw && typeof raw === "object" ? raw : {};
  const priId = primaryIdOf(src);
  const ids = orderedIds(src);
  const out = [];
  for (const id of ids) {
    const isPrimary = id === priId;
    const slot = isPrimary ? src : extraMapOf(src)[id];
    if (!slot) continue;
    const meta = isPrimary ? (src._primaryMeta || {}) : (slot._meta || {});
    const gmOnly = !!meta.gmOnly;
    if (!isGM && gmOnly) continue;
    const { w, h } = atlasSize(slot);
    const systemCount = slot.pos && typeof slot.pos === "object" ? Object.keys(slot.pos).length : 0;
    out.push({
      id,
      name: slotNameOf(src, id, defaultName),
      gmOnly,
      primary: isPrimary,
      presetKey: String(meta.presetKey || ""),
      width: w,
      height: h,
      systemCount
    });
  }
  return out;
}

/** Разрешить активный id сектора с учётом прав видимости (фоллбек к основному/первому видимому). */
export function resolveActiveAtlasId(raw, preferredId, { isGM = true } = {}) {
  const entries = listAtlasEntries(raw, { isGM });
  if (!entries.length) return null;
  if (preferredId && entries.some(e => e.id === preferredId)) return preferredId;
  const pri = entries.find(e => e.primary);
  return pri ? pri.id : entries[0].id;
}

/** Прочитать и нормализовать одиночный атлас по id из конверта (или плоского legacy-объекта). */
export function readAtlasFromEnvelope(raw, id) {
  const src = raw && typeof raw === "object" ? raw : {};
  const priId = primaryIdOf(src);
  if (!id || id === priId) return normalizeSingleAtlas(src);
  const slot = extraMapOf(src)[id];
  return slot ? normalizeSingleAtlas(slot) : normalizeSingleAtlas(src);
}

/** Атомарно записать одиночный атлас в конверт v3, сохраняя остальные секторы. */
export function writeAtlasIntoEnvelope(raw, id, singleAtlas, metaPatch = null) {
  const env = buildNormalizedEnvelope(raw, "");
  const priId = primaryIdOf(env);
  const targetId = id || priId;
  const norm = normalizeSingleAtlas(singleAtlas);

  if (targetId === priId) {
    for (const k of ATLAS_KEYS) env[k] = norm[k];
    const prev = env._primaryMeta || {};
    const nextName = metaPatch && "name" in metaPatch
      ? String(metaPatch.name || "").trim()
      : (String(norm.sectors?.[0]?.name || "").trim() || String(prev.name || "").trim());
    env._primaryMeta = {
      id: priId,
      name: nextName,
      gmOnly: metaPatch && "gmOnly" in metaPatch ? !!metaPatch.gmOnly : !!prev.gmOnly,
      presetKey: metaPatch && "presetKey" in metaPatch ? String(metaPatch.presetKey || "") : String(prev.presetKey || "")
    };
  } else {
    const prev = env._extra[targetId]?._meta || {};
    const nextName = metaPatch && "name" in metaPatch
      ? String(metaPatch.name || "").trim()
      : (String(norm.sectors?.[0]?.name || "").trim() || String(prev.name || "").trim() || targetId);
    env._extra[targetId] = {
      ...norm,
      _meta: {
        name: nextName,
        gmOnly: metaPatch && "gmOnly" in metaPatch ? !!metaPatch.gmOnly : !!prev.gmOnly,
        presetKey: metaPatch && "presetKey" in metaPatch ? String(metaPatch.presetKey || "") : String(prev.presetKey || "")
      }
    };
    if (!env._order.includes(targetId)) env._order.push(targetId);
  }
  return env;
}

/** Создать новый независимый сектор в `_extra` и `_order`. Возвращает `{ raw, id }`. */
export function createAtlasInEnvelope(raw, {
  id = "",
  name = "Новый сектор",
  subtitle = "",
  width = W,
  height = H,
  gmOnly = false,
  presetKey = "",
  withContour = true,
  contourPoly = null
} = {}) {
  const env = buildNormalizedEnvelope(raw, "");
  const priId = primaryIdOf(env);
  const taken = new Set([priId, ...Object.keys(env._extra)]);
  let slotId = typeof id === "string" && id.trim() && !taken.has(id.trim()) ? id.trim() : "";
  while (!slotId || taken.has(slotId)) slotId = makeLocalId("sec");

  const { w, h } = clampSize(width, height);
  const cleanName = String(name || "").trim() || "Новый сектор";
  const single = blankAtlas({ width: w, height: h });
  if (withContour) {
    const poly = Array.isArray(contourPoly) && contourPoly.length >= 3
      ? clone(contourPoly)
      : defaultContourPoly(w, h, `${slotId}:${cleanName}`);
    single.sectors.push({
      id: makeLocalId("sc"),
      name: cleanName,
      subtitle: String(subtitle || "").trim(),
      desc: "",
      poly
    });
  }
  env._extra[slotId] = {
    ...single,
    _meta: {
      name: cleanName,
      gmOnly: !!gmOnly,
      presetKey: String(presetKey || "")
    }
  };
  env._order = [...env._order.filter(x => x !== slotId), slotId];
  return { raw: env, id: slotId };
}

/** Удалить слот сектора (запрещено, если остался единственный; при удалении основного продвигает следующий). */
export function deleteAtlasFromEnvelope(raw, id) {
  const env = buildNormalizedEnvelope(raw, "");
  const ids = orderedIds(env);
  if (ids.length <= 1 || !id || !ids.includes(id)) return env;

  const priId = primaryIdOf(env);
  if (id !== priId) {
    delete env._extra[id];
    env._order = ids.filter(x => x !== id);
    return env;
  }

  const nextId = ids.find(x => x !== priId);
  const promoted = env._extra[nextId];
  if (!promoted) return env;

  const promotedAtlas = normalizeSingleAtlas(promoted);
  const pm = promoted._meta || {};
  delete env._extra[nextId];
  for (const k of ATLAS_KEYS) env[k] = promotedAtlas[k];
  env._primaryMeta = {
    id: nextId,
    name: String(pm.name || promotedAtlas.sectors?.[0]?.name || nextId).trim(),
    gmOnly: !!pm.gmOnly,
    presetKey: String(pm.presetKey || "")
  };
  env._order = ids.filter(x => x !== priId);
  return env;
}

/** Поменять местами целевой `_extra[id]` и основной (top-level) сектор. */
export function setPrimaryAtlasInEnvelope(raw, id) {
  const env = buildNormalizedEnvelope(raw, "");
  const priId = primaryIdOf(env);
  if (!id || id === priId || !env._extra[id]) return env;

  const oldPrimaryAtlas = normalizeSingleAtlas(env);
  const oldPm = env._primaryMeta || {};
  const targetSlot = env._extra[id];
  const targetAtlas = normalizeSingleAtlas(targetSlot);
  const targetMeta = targetSlot._meta || {};

  delete env._extra[id];
  env._extra[priId] = {
    ...oldPrimaryAtlas,
    _meta: {
      name: String(oldPm.name || oldPrimaryAtlas.sectors?.[0]?.name || "Сектор").trim() || "Сектор",
      gmOnly: !!oldPm.gmOnly,
      presetKey: String(oldPm.presetKey || "")
    }
  };
  for (const k of ATLAS_KEYS) env[k] = targetAtlas[k];
  env._primaryMeta = {
    id,
    name: String(targetMeta.name || targetAtlas.sectors?.[0]?.name || id).trim() || id,
    gmOnly: !!targetMeta.gmOnly,
    presetKey: String(targetMeta.presetKey || "")
  };
  env._order = [id, ...orderedIds(env).filter(x => x !== id)];
  return env;
}

// ── Межсекторные запросы, дедупликация и очистка ────────────────────────

/** Множество id актёров систем, уже размещённых на картах ДРУГИХ секторов. */
export function placedElsewhereSet(raw, activeId) {
  const out = new Set();
  if (!raw || typeof raw !== "object") return out;
  const priId = primaryIdOf(raw);
  const curId = activeId || priId;
  for (const id of orderedIds(raw)) {
    if (id === curId) continue;
    const slot = rawSlotFor(raw, id);
    if (slot?.pos && typeof slot.pos === "object") {
      for (const sysId of Object.keys(slot.pos)) out.add(sysId);
    }
  }
  return out;
}

/** Найти id сектора, в котором размещён корабль `shipId` (фоллбек — основной сектор). */
export function findAtlasIdForShip(raw, shipId) {
  const priId = primaryIdOf(raw);
  if (!raw || typeof raw !== "object" || !shipId) return priId;
  for (const id of orderedIds(raw)) {
    const slot = rawSlotFor(raw, id);
    if (slot?.ships?.[shipId]) return id;
  }
  return priId;
}

/** Найти id первого видимого сектора, в котором размещена система `sysId`. */
export function findAtlasIdForSystem(raw, sysId, { isGM = true } = {}) {
  if (!raw || typeof raw !== "object" || !sysId) return null;
  for (const entry of listAtlasEntries(raw, { isGM })) {
    const slot = rawSlotFor(raw, entry.id);
    if (slot?.pos?.[sysId]) return entry.id;
  }
  return null;
}

/** Получить флаги системы (`flags[sysId]`) из того сектора, где они заданы. */
export function findSystemFlagAcrossAtlases(raw, sysId) {
  if (!raw || typeof raw !== "object" || !sysId) return null;
  const ids = orderedIds(raw);
  // Сначала предпочитаем сектор, где система реально размещена на карте.
  for (const id of ids) {
    const slot = rawSlotFor(raw, id);
    if (slot?.pos?.[sysId] && slot?.flags?.[sysId]) return slot.flags[sysId];
  }
  for (const id of ids) {
    const slot = rawSlotFor(raw, id);
    if (slot?.flags?.[sysId]) return slot.flags[sysId];
  }
  return null;
}

/** Удалить `shipId` из всех секторов, кроме `keepAtlasId`, вернув `{ raw, dayAcc }`. */
export function dedupeShipAcrossAtlases(raw, keepAtlasId, shipId) {
  const env = buildNormalizedEnvelope(raw, "");
  const priId = primaryIdOf(env);
  const keep = keepAtlasId || priId;
  let dayAcc = 0;

  const stripSlot = (slot) => {
    if (!slot || typeof slot !== "object") return;
    if (slot.ships && shipId in slot.ships) {
      const acc = Number(slot.ships[shipId]?.dayAcc) || 0;
      if (acc > dayAcc) dayAcc = acc;
      delete slot.ships[shipId];
    }
    if (slot.plan?.ship === shipId) slot.plan = null;
  };

  if (keep !== priId) stripSlot(env);
  for (const [eid, slot] of Object.entries(env._extra)) {
    if (eid !== keep) stripSlot(slot);
  }
  return { raw: env, dayAcc };
}

/** Объединить `routes` и `ships` со всех секторов (работает и на плоских legacy/mock-объектах). */
export function mergeRoutesAndShips(raw) {
  if (!raw || typeof raw !== "object") return { routes: [], ships: {} };
  const routes = [];
  const seenRouteIds = new Set();
  const ships = {};

  const absorb = (slot) => {
    if (!slot || typeof slot !== "object") return;
    if (Array.isArray(slot.routes)) {
      for (const r of slot.routes) {
        if (!r || typeof r !== "object") continue;
        if (r.id) {
          if (seenRouteIds.has(r.id)) continue;
          seenRouteIds.add(r.id);
        }
        routes.push(r);
      }
    }
    const sm = slot.ships || slot.fleet || null;
    if (sm && typeof sm === "object") {
      for (const [sid, entry] of Object.entries(sm)) {
        if (!entry || typeof entry !== "object") continue;
        if (!(sid in ships) || (!ships[sid]?.sys && entry.sys)) ships[sid] = entry;
      }
    }
  };

  absorb(raw);
  const extra = extraMapOf(raw);
  const priId = primaryIdOf(raw);
  for (const id of orderedIds(raw)) {
    if (id !== priId) absorb(extra[id]);
  }
  return { routes, ships };
}

/** Очистить удалённого актёра (`starSystem` или `ship`) изо всех секторов конверта. */
export function purgeActorFromEnvelope(raw, actorId, actorType) {
  if (!raw || typeof raw !== "object" || !actorId || (actorType !== "starSystem" && actorType !== "ship")) {
    return { changed: false, raw };
  }
  const env = clone(raw);
  let changed = false;

  const purgeSlot = (slot) => {
    if (!slot || typeof slot !== "object") return;
    if (actorType === "starSystem") {
      if (slot.pos && actorId in slot.pos) { delete slot.pos[actorId]; changed = true; }
      if (slot.flags && actorId in slot.flags) { delete slot.flags[actorId]; changed = true; }
      if (Array.isArray(slot.routes)) {
        const before = slot.routes.length;
        slot.routes = slot.routes.filter(r => r.a !== actorId && r.b !== actorId);
        if (slot.routes.length !== before) changed = true;
      }
      if (slot.ships && typeof slot.ships === "object") {
        for (const sh of Object.values(slot.ships)) {
          if (sh && sh.sys === actorId) { sh.sys = ""; sh.body = ""; changed = true; }
        }
      }
      if (slot.plan && (
        slot.plan.from === actorId
        || slot.plan.to === actorId
        || (Array.isArray(slot.plan.legs) && slot.plan.legs.some(l => l.a === actorId || l.b === actorId))
      )) {
        slot.plan = null;
        changed = true;
      }
    } else if (actorType === "ship") {
      if (slot.ships && actorId in slot.ships) { delete slot.ships[actorId]; changed = true; }
      if (slot.plan?.ship === actorId) { slot.plan = null; changed = true; }
    }
  };

  purgeSlot(env);
  if (env._extra && typeof env._extra === "object") {
    for (const slot of Object.values(env._extra)) purgeSlot(slot);
  }
  return { changed, raw: changed ? env : raw };
}

// ── Изменение размера холста сектора ────────────────────────────────────

/**
 * Изменить размер холста одиночного атласа (чистая операция, без мутации исходника).
 * Режимы: `"center"` (сдвиг на половину разницы), `"scale"` (пропорционально), `"topleft"` (без сдвига).
 * Возвращает `{ atlas, clippedCount }`.
 */
export function resizeAtlasData(A, newW, newH, mode = "center") {
  const out = normalizeSingleAtlas(A);
  const oldW = out.width;
  const oldH = out.height;
  const { w, h } = clampSize(newW, newH);
  const dx = (w - oldW) / 2;
  const dy = (h - oldH) / 2;
  const sx = w / oldW;
  const sy = h / oldH;

  const tx = (x, y) => {
    const nx = Number(x) || 0;
    const ny = Number(y) || 0;
    if (mode === "scale") return [Math.round(nx * sx), Math.round(ny * sy)];
    if (mode === "topleft") return [Math.round(nx), Math.round(ny)];
    return [Math.round(nx + dx), Math.round(ny + dy)];
  };

  const isOut = (x, y) => x < 0 || x > w || y < 0 || y > h;
  let clippedCount = 0;

  for (const list of [out.sectors, out.subsectors, out.zones]) {
    for (const sh of list) {
      if (!Array.isArray(sh?.poly)) continue;
      sh.poly = sh.poly.map(p => tx(p[0], p[1]));
      if (sh.poly.some(p => isOut(p[0], p[1]))) clippedCount++;
    }
  }
  for (const [id, p] of Object.entries(out.pos)) {
    if (!Array.isArray(p)) continue;
    const np = tx(p[0], p[1]);
    out.pos[id] = np;
    if (isOut(np[0], np[1])) clippedCount++;
  }
  for (const lb of out.labels) {
    if (!lb || typeof lb !== "object") continue;
    const [nx, ny] = tx(lb.x, lb.y);
    lb.x = nx;
    lb.y = ny;
    if (isOut(nx, ny)) clippedCount++;
  }
  for (const wr of out.worlds) {
    if (!wr || typeof wr !== "object") continue;
    const [nx, ny] = tx(wr.x, wr.y);
    wr.x = nx;
    wr.y = ny;
    if (isOut(nx, ny)) clippedCount++;
  }

  out.width = w;
  out.height = h;
  return { atlas: out, clippedCount };
}
