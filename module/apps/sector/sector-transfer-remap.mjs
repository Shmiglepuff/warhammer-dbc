// module/apps/sector/sector-transfer-remap.mjs
// Перепривязка ID, слияние Паутины, планирование импорта и подготовка данных
// создания актёров starSystem для переноса Карты Сектора между мирами Foundry VTT.

import {
  W, H, PRIMARY_ID,
  cloneAtlasVal, makeLocalId, normalizeSingleAtlas
} from "./atlas-geometry.mjs";
import {
  primaryIdOf, orderedIds,
  buildNormalizedEnvelope, readAtlasFromEnvelope,
  writeAtlasIntoEnvelope, createAtlasInEnvelope
} from "./atlas-envelope.mjs";
import {
  blankWebway, normalizeWebway, makeWebwayId, isVaultOfThousandPaths
} from "./webway/webway-model.mjs";

const NS = "warhammer-dbc";
const VALID_FVTT_ID_RE = /^[A-Za-z0-9]{16}$/;
const FVTT_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

/** Очистить флаги документа от мироспецифичных ссылок (например, journalUuid). */
export function cleanPortableFlags(flags) {
  if (!flags || typeof flags !== "object") return {};
  const out = cloneAtlasVal(flags);
  if (out[NS] && typeof out[NS] === "object" && "journalUuid" in out[NS]) {
    delete out[NS].journalUuid;
  }
  return out;
}

function mapLookup(m, key) {
  if (!key) return "";
  if (m instanceof Map) return m.get(key) || "";
  if (m && typeof m === "object") return m[key] || "";
  return "";
}

/** Перепривязать ссылки Паутины (`linkedSystemId`, `linkedBodyId`, `pocketSystemId`) под ID нового мира. */
export function remapWebwayForWorld(webwayRaw, {
  systemIdMap = new Map(),
  bodyIdMap = new Map(),
  validWorldIds = null,
  clearDeadLinks = true
} = {}) {
  const ww = normalizeWebway(webwayRaw || blankWebway());
  for (const n of ww.nodes) {
    if (n.linkedSystemId) {
      const oldSys = n.linkedSystemId;
      const mappedSys = mapLookup(systemIdMap, oldSys);
      if (mappedSys) {
        n.linkedSystemId = mappedSys;
        if (n.linkedBodyId) {
          const mappedBody = mapLookup(bodyIdMap, `${oldSys}:${n.linkedBodyId}`) || mapLookup(bodyIdMap, n.linkedBodyId);
          n.linkedBodyId = mappedBody || (clearDeadLinks ? "" : n.linkedBodyId);
        }
      } else if (clearDeadLinks) {
        n.linkedSystemId = "";
        n.linkedBodyId = "";
      }
    } else if (n.linkedBodyId && clearDeadLinks) {
      n.linkedBodyId = "";
    }

    if (n.pocketSystemId) {
      const mappedPocket = mapLookup(systemIdMap, n.pocketSystemId);
      if (mappedPocket) n.pocketSystemId = mappedPocket;
      else if (clearDeadLinks) n.pocketSystemId = "";
    }

    if (n.linkedWorldId && validWorldIds instanceof Set && !validWorldIds.has(n.linkedWorldId)) {
      if (clearDeadLinks) n.linkedWorldId = "";
    }
  }
  return normalizeWebway(ww);
}

/** Безопасное слияние двух сетей Паутины с сохранением канонического синглтона «Свод Тысячи Троп». */
export function mergeWebwayForTransfer(baseRaw, incomingRaw) {
  const base = normalizeWebway(baseRaw || blankWebway());
  const incoming = normalizeWebway(incomingRaw || blankWebway());
  if (!base.nodes.length && !base.zones.length && !Object.keys(base.dioramas || {}).length) return incoming;
  if (!incoming.nodes.length && !incoming.zones.length && !Object.keys(incoming.dioramas || {}).length) return base;

  const usedN = new Set(base.nodes.map(n => n.id));
  const usedE = new Set(base.edges.map(e => e.id));
  const usedZ = new Set(base.zones.map(z => z.id));
  const existingPairKeys = new Set(
    base.edges.map(e => `${e.a < e.b ? `${e.a}|${e.b}` : `${e.b}|${e.a}`}|${e.isNexusLink ? 1 : 0}`)
  );
  const existingVault = base.nodes.find(n => isVaultOfThousandPaths(n)) || null;
  let keptVaultId = existingVault?.id || "";
  const nMap = new Map();
  const eMap = new Map();

  const newNodes = [];
  for (const n of incoming.nodes) {
    if (isVaultOfThousandPaths(n)) {
      if (keptVaultId) {
        nMap.set(n.id, keptVaultId);
        continue;
      }
      let id = n.id;
      while (usedN.has(id)) id = makeWebwayId("wn");
      usedN.add(id);
      keptVaultId = id;
      nMap.set(n.id, id);
      newNodes.push({ ...n, id });
      continue;
    }
    let id = n.id;
    while (usedN.has(id)) id = makeWebwayId("wn");
    usedN.add(id);
    nMap.set(n.id, id);
    newNodes.push({ ...n, id });
  }

  const newEdges = [];
  for (const e of incoming.edges) {
    const a = nMap.get(e.a) || e.a;
    const b = nMap.get(e.b) || e.b;
    if (!a || !b || a === b) continue;
    const pk = `${a < b ? `${a}|${b}` : `${b}|${a}`}|${e.isNexusLink ? 1 : 0}`;
    if (existingPairKeys.has(pk)) continue;
    existingPairKeys.add(pk);
    let id = e.id;
    while (usedE.has(id)) id = makeWebwayId("we");
    usedE.add(id);
    eMap.set(e.id, id);
    newEdges.push({ ...e, id, a, b });
  }

  for (const n of newNodes) {
    if (n.intelNodeIds?.length) {
      n.intelNodeIds = [...new Set(n.intelNodeIds.map(x => nMap.get(x) || x).filter(x => x !== n.id))];
    }
    if (n.intelEdgeIds?.length) {
      n.intelEdgeIds = [...new Set(n.intelEdgeIds.map(x => eMap.get(x)).filter(Boolean))];
    }
  }

  const newZones = incoming.zones.map(z => {
    let id = z.id;
    while (usedZ.has(id)) id = makeWebwayId("wz");
    usedZ.add(id);
    return { ...z, id };
  });

  const mergedDioramas = { ...(base.dioramas || {}) };
  for (const [dk, dv] of Object.entries(incoming.dioramas || {})) {
    if (!dk || !dv || typeof dv !== "object") continue;
    const mappedKey = dk === "commorragh" ? "commorragh" : (nMap.get(dk) || dk);
    if (!mergedDioramas[mappedKey]) mergedDioramas[mappedKey] = { ...cloneAtlasVal(dv), id: mappedKey };
  }

  return normalizeWebway({
    ...base,
    width: Math.max(base.width, incoming.width),
    height: Math.max(base.height, incoming.height),
    nodes: [...base.nodes, ...newNodes],
    edges: [...base.edges, ...newEdges],
    zones: [...base.zones, ...newZones],
    dioramas: mergedDioramas
  });
}

/** Перепривязать все ссылки одиночного атласа сектора под ID актёров нового мира. */
export function remapAtlasForWorld(atlasRaw, {
  systemIdMap = new Map(),
  bodyIdMap = new Map(),
  shipIdMap = new Map(),
  clearDeadLinks = true,
  includeWebway = true
} = {}) {
  const src = normalizeSingleAtlas(atlasRaw);
  const worldIds = new Set((src.worlds || []).map(w => String(w?.id || "")).filter(Boolean));
  const out = {
    ...src,
    pos: {},
    flags: {},
    routes: [],
    ships: {},
    plan: null,
    jump: null
  };

  for (const [oldId, coords] of Object.entries(src.pos || {})) {
    const nextId = mapLookup(systemIdMap, oldId);
    if (nextId) out.pos[nextId] = cloneAtlasVal(coords);
    else if (!clearDeadLinks) out.pos[oldId] = cloneAtlasVal(coords);
  }

  for (const [oldId, fl] of Object.entries(src.flags || {})) {
    const nextId = mapLookup(systemIdMap, oldId);
    const targetId = nextId || (!clearDeadLinks ? oldId : "");
    if (!targetId || !fl || typeof fl !== "object") continue;
    const cleanFl = cloneAtlasVal(fl);
    if (clearDeadLinks && "journal" in cleanFl) delete cleanFl.journal;
    out.flags[targetId] = cleanFl;
  }

  const routeEnd = id => worldIds.has(id) ? id : mapLookup(systemIdMap, id) || (!clearDeadLinks ? id : "");
  const seenRouteKeys = new Set();
  for (const r of (src.routes || [])) {
    if (!r || typeof r !== "object") continue;
    const a = routeEnd(r.a);
    const b = routeEnd(r.b);
    if (!a || !b || a === b) continue;
    const rk = `${a < b ? `${a}|${b}` : `${b}|${a}`}|${r.kind || "stable"}`;
    if (seenRouteKeys.has(rk)) continue;
    seenRouteKeys.add(rk);
    out.routes.push({ ...cloneAtlasVal(r), a, b });
  }

  for (const [oldShipId, sh] of Object.entries(src.ships || {})) {
    if (!sh || typeof sh !== "object") continue;
    const nextShipId = mapLookup(shipIdMap, oldShipId) || (!clearDeadLinks ? oldShipId : "");
    if (!nextShipId) continue;
    const oldSys = String(sh.sys || "");
    const nextSys = oldSys ? (mapLookup(systemIdMap, oldSys) || (!clearDeadLinks ? oldSys : "")) : "";
    const oldBody = String(sh.body || "");
    const nextBody = (nextSys && oldBody)
      ? (mapLookup(bodyIdMap, `${oldSys}:${oldBody}`) || mapLookup(bodyIdMap, oldBody) || (!clearDeadLinks ? oldBody : ""))
      : "";
    out.ships[nextShipId] = { ...cloneAtlasVal(sh), sys: nextSys, body: nextBody, inWarp: false };
  }

  if (Array.isArray(out.eras)) {
    out.eras = out.eras.map(er => {
      if (!er || typeof er !== "object" || !er.systemStates || typeof er.systemStates !== "object") return er;
      const nextStates = {};
      for (const [k, st] of Object.entries(er.systemStates)) {
        if (worldIds.has(k)) {
          nextStates[k] = st;
        } else {
          const nk = mapLookup(systemIdMap, k);
          if (nk) nextStates[nk] = st;
          else if (!clearDeadLinks) nextStates[k] = st;
        }
      }
      return { ...er, systemStates: nextStates };
    });
  }

  if (Array.isArray(out.chronicle)) {
    out.chronicle = out.chronicle.map(ev => {
      if (!ev || typeof ev !== "object" || !ev.targetId) return ev;
      if (worldIds.has(ev.targetId)) return ev;
      const nk = mapLookup(systemIdMap, ev.targetId);
      if (nk) return { ...ev, targetId: nk };
      return clearDeadLinks ? { ...ev, targetId: "" } : ev;
    });
  }

  if (!includeWebway) {
    out.webway = null;
  } else if (src.webway) {
    out.webway = remapWebwayForWorld(src.webway, {
      systemIdMap,
      bodyIdMap,
      validWorldIds: worldIds,
      clearDeadLinks
    });
  }

  return normalizeSingleAtlas(out);
}

/** Спланировать импорт Паутины (`"replace"` или `"merge"`) без мутации исходников. */
export function planWebwayImport(currentWebway, incomingWebway, {
  mode = "replace",
  systemIdMap = new Map(),
  bodyIdMap = new Map(),
  validWorldIds = null,
  clearDeadLinks = true
} = {}) {
  const remapped = remapWebwayForWorld(incomingWebway, {
    systemIdMap,
    bodyIdMap,
    validWorldIds,
    clearDeadLinks
  });
  if (mode === "merge") {
    return mergeWebwayForTransfer(currentWebway, remapped);
  }
  return remapped;
}

/**
 * Спланировать применение пакета переноса к текущему мульти-атласу мира.
 * Режимы для секторов:
 *  - `"add"` (по умолчанию) — добавить как новый независимый сектор(ы), не трогая существующие;
 *  - `"replace-active"` — заменить активный сектор (остальные из пакета, если их >1, добавятся рядом);
 *  - `"replace-all"` — полностью заменить все секторы мира содержимым пакета;
 *  - `"webway-only"` (или `bundle.scope === "webway"`) — обновить только Паутину в `targetAtlasId`.
 */
export function planSectorImport(currentEnvelope, bundle, {
  mode = "add",
  targetAtlasId = "",
  includeWebway = true,
  webwayMode = "replace",
  systemIdMap = new Map(),
  bodyIdMap = new Map(),
  shipIdMap = new Map(),
  clearDeadLinks = true
} = {}) {
  let env = buildNormalizedEnvelope(currentEnvelope || {}, "");
  const priId = primaryIdOf(env);
  const existingIds = new Set(orderedIds(env));
  const resolvedTargetId = (targetAtlasId && existingIds.has(targetAtlasId)) ? targetAtlasId : priId;

  // Импорт только Паутины (из webway-пакета или из сектора с режимом webway-only)
  if (bundle?.scope === "webway" || mode === "webway-only") {
    const incomingWw = bundle?.scope === "webway"
      ? bundle.webway
      : (bundle?.sectors?.[0]?.atlas?.webway || null);
    if (!incomingWw) {
      return { envelope: env, importedIds: [], activeId: resolvedTargetId, importedWebway: false };
    }
    const targetAtlas = readAtlasFromEnvelope(env, resolvedTargetId);
    const validWorldIds = new Set((targetAtlas.worlds || []).map(w => String(w?.id || "")).filter(Boolean));
    targetAtlas.webway = planWebwayImport(targetAtlas.webway, incomingWw, {
      mode: webwayMode,
      systemIdMap,
      bodyIdMap,
      validWorldIds,
      clearDeadLinks
    });
    env = writeAtlasIntoEnvelope(env, resolvedTargetId, targetAtlas);
    return { envelope: env, importedIds: [], activeId: resolvedTargetId, importedWebway: true };
  }

  const incomingSectors = Array.isArray(bundle?.sectors) ? bundle.sectors : [];
  if (!incomingSectors.length) {
    return { envelope: env, importedIds: [], activeId: resolvedTargetId, importedWebway: false };
  }

  const remapOpts = { systemIdMap, bodyIdMap, shipIdMap, clearDeadLinks, includeWebway };

  if (mode === "replace-all") {
    const primarySrc = incomingSectors.find(s => s.id === bundle.primaryId) || incomingSectors[0];
    const primaryRemapped = remapAtlasForWorld(primarySrc.atlas, remapOpts);
    const nextEnv = {
      ...primaryRemapped,
      _v: 3,
      _primaryMeta: {
        id: primarySrc.id || PRIMARY_ID,
        name: primarySrc.meta?.name || primaryRemapped.sectors?.[0]?.name || "Сектор",
        gmOnly: Boolean(primarySrc.meta?.gmOnly),
        presetKey: String(primarySrc.meta?.presetKey || "")
      },
      _order: [],
      _extra: {}
    };
    const taken = new Set([nextEnv._primaryMeta.id]);
    const secToId = new Map([[primarySrc, nextEnv._primaryMeta.id]]);
    const importedIds = [nextEnv._primaryMeta.id];
    for (const sec of incomingSectors) {
      if (sec === primarySrc) continue;
      let sid = sec.id && !taken.has(sec.id) ? sec.id : makeLocalId("sec");
      while (taken.has(sid)) sid = makeLocalId("sec");
      taken.add(sid);
      secToId.set(sec, sid);
      const remapped = remapAtlasForWorld(sec.atlas, remapOpts);
      nextEnv._extra[sid] = {
        ...remapped,
        _meta: {
          name: sec.meta?.name || remapped.sectors?.[0]?.name || sid,
          gmOnly: Boolean(sec.meta?.gmOnly),
          presetKey: String(sec.meta?.presetKey || "")
        }
      };
      importedIds.push(sid);
    }
    nextEnv._order = incomingSectors.map(sec => secToId.get(sec)).filter(Boolean);
    return {
      envelope: buildNormalizedEnvelope(nextEnv, ""),
      importedIds,
      activeId: nextEnv._primaryMeta.id,
      importedWebway: includeWebway
    };
  }

  const importedIds = [];
  let startIdx = 0;

  if (mode === "replace-active") {
    const first = incomingSectors[0];
    const prevAtlas = readAtlasFromEnvelope(env, resolvedTargetId);
    const remapped = remapAtlasForWorld(first.atlas, remapOpts);
    if (!includeWebway && prevAtlas.webway) {
      remapped.webway = prevAtlas.webway;
    }
    if (!Object.keys(remapped.ships || {}).length && Object.keys(prevAtlas.ships || {}).length) {
      remapped.ships = cloneAtlasVal(prevAtlas.ships);
    }
    if (!(remapped.chronicle?.length) && prevAtlas.chronicle?.length) {
      remapped.chronicle = cloneAtlasVal(prevAtlas.chronicle);
    }
    env = writeAtlasIntoEnvelope(env, resolvedTargetId, remapped, {
      name: first.meta?.name || remapped.sectors?.[0]?.name || "Сектор",
      gmOnly: Boolean(first.meta?.gmOnly),
      presetKey: String(first.meta?.presetKey || "")
    });
    importedIds.push(resolvedTargetId);
    startIdx = 1;
  }

  // Режим `"add"` (или хвост после `"replace-active"`)
  for (let i = startIdx; i < incomingSectors.length; i++) {
    const sec = incomingSectors[i];
    const remapped = remapAtlasForWorld(sec.atlas, remapOpts);
    const created = createAtlasInEnvelope(env, {
      id: existingIds.has(sec.id) ? "" : sec.id,
      name: sec.meta?.name || remapped.sectors?.[0]?.name || "Импортированный сектор",
      width: remapped.width || W,
      height: remapped.height || H,
      gmOnly: Boolean(sec.meta?.gmOnly),
      presetKey: String(sec.meta?.presetKey || ""),
      withContour: false
    });
    env = writeAtlasIntoEnvelope(created.raw, created.id, remapped, {
      name: sec.meta?.name || remapped.sectors?.[0]?.name || "Импортированный сектор",
      gmOnly: Boolean(sec.meta?.gmOnly),
      presetKey: String(sec.meta?.presetKey || "")
    });
    existingIds.add(created.id);
    importedIds.push(created.id);
  }

  return {
    envelope: env,
    importedIds,
    activeId: importedIds[0] || resolvedTargetId,
    importedWebway: includeWebway
  };
}

function makeFoundryId(used) {
  let id;
  do {
    id = "";
    for (let i = 0; i < 16; i++) {
      id += FVTT_ALPHABET[Math.floor(Math.random() * FVTT_ALPHABET.length)];
    }
  } while (used?.has?.(id));
  used?.add?.(id);
  return id;
}

/** Подготовить чистые данные для `Actor.createDocuments` из снимка `starSystem` (с гарантированно валидными 16-симв. `_id` и целыми `parentId`). */
export function prepareSystemActorCreateData(systemSnap, { folderId = null } = {}) {
  const items = Array.isArray(systemSnap?.items) ? systemSnap.items : [];
  const usedIds = new Set();
  const oldToPrepared = new Map();
  const sourceBodies = [];

  const clonedItems = items.map((it, idx) => {
    const origId = String(it._id || it.id || "");
    let nextId = (VALID_FVTT_ID_RE.test(origId) && !usedIds.has(origId))
      ? origId
      : makeFoundryId(usedIds);
    usedIds.add(nextId);
    if (origId) oldToPrepared.set(origId, nextId);
    sourceBodies.push({
      oldId: origId || nextId,
      preparedId: nextId,
      name: String(it.name || "Небесное тело"),
      bodyType: String(it.system?.bodyType || ""),
      parentId: String(it.system?.parentId || ""),
      idx
    });
    return {
      _id: nextId,
      name: String(it.name || "Небесное тело"),
      type: "celestialBody",
      img: String(it.img || ""),
      sort: Number(it.sort) || 0,
      system: cloneAtlasVal(it.system || {}),
      flags: cleanPortableFlags(it.flags)
    };
  });

  // Перепривязать parentId (спутники/станции/планеты), если чей-то _id пришлось перегенерировать
  for (const it of clonedItems) {
    const pid = String(it.system?.parentId || "");
    if (pid && oldToPrepared.has(pid)) {
      it.system.parentId = oldToPrepared.get(pid);
    }
  }

  const actorData = {
    name: String(systemSnap?.name || "Безымянная система"),
    type: "starSystem",
    img: String(systemSnap?.img || "icons/svg/sun.svg"),
    folder: folderId || null,
    ownership: cloneAtlasVal(systemSnap?.ownership || { default: 0 }),
    system: cloneAtlasVal(systemSnap?.system || {}),
    flags: cleanPortableFlags(systemSnap?.flags || {}),
    items: clonedItems
  };

  return {
    actorData,
    sourceId: String(systemSnap?.sourceId || ""),
    sourceBodies
  };
}
