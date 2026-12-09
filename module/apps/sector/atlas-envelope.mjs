// module/apps/sector/atlas-envelope.mjs
// Конверт мульти-атласа v3: CRUD секторов, порядок, видимость и переключение основного слота.

import {
  W, H, PRIMARY_ID, ATLAS_KEYS,
  cloneAtlasVal, makeLocalId, defaultContourPoly,
  clampSize, atlasSize, blankAtlas, normalizeSingleAtlas
} from "./atlas-geometry.mjs";

export function primaryIdOf(raw) {
  const id = raw?._primaryMeta?.id;
  return typeof id === "string" && id.trim() ? id.trim() : PRIMARY_ID;
}

export function extraMapOf(raw) {
  return raw?._extra && typeof raw._extra === "object" && !Array.isArray(raw._extra) ? raw._extra : {};
}

export function orderedIds(raw) {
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

export function rawSlotFor(raw, id) {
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

export function buildNormalizedEnvelope(raw, defaultName = "Сектор") {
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
      ? cloneAtlasVal(contourPoly)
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
