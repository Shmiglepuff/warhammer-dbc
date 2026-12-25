// module/apps/sector/sector-transfer.mjs
// Чистый портативный движок экспорта и импорта Карты Сектора и Паутины между мирами Foundry VTT.
// Работает без браузера/Foundry-глобалов (100% тестируется в Node).

import {
  PRIMARY_ID,
  cloneAtlasVal, makeLocalId, normalizeSingleAtlas
} from "./atlas-geometry.mjs";
import {
  primaryIdOf, orderedIds, rawSlotFor,
  buildNormalizedEnvelope, listAtlasEntries, readAtlasFromEnvelope
} from "./atlas-envelope.mjs";
import {
  blankWebway, normalizeWebway
} from "./webway/webway-model.mjs";
import { cleanPortableFlags } from "./sector-transfer-remap.mjs";

export {
  remapWebwayForWorld,
  mergeWebwayForTransfer,
  remapAtlasForWorld,
  planWebwayImport,
  planSectorImport,
  prepareSystemActorCreateData
} from "./sector-transfer-remap.mjs";

export const SECTOR_TRANSFER_FORMAT = "warhammer-dbc.sector-transfer";
export const SECTOR_TRANSFER_VERSION = 1;

/** Собрать все ID актёров (`starSystem` и `ship`), на которые ссылается список атласов/Паутин. */
export function collectReferencedActorIds(atlases = [], extraWebways = []) {
  const systemIds = new Set();
  const shipIds = new Set();

  const scanWebway = (ww) => {
    if (!ww || typeof ww !== "object" || !Array.isArray(ww.nodes)) return;
    for (const n of ww.nodes) {
      if (!n || typeof n !== "object") continue;
      if (typeof n.linkedSystemId === "string" && n.linkedSystemId.trim()) systemIds.add(n.linkedSystemId.trim());
      if (typeof n.pocketSystemId === "string" && n.pocketSystemId.trim()) systemIds.add(n.pocketSystemId.trim());
    }
  };

  for (const a of (Array.isArray(atlases) ? atlases : [])) {
    if (!a || typeof a !== "object") continue;
    const worldIds = new Set((Array.isArray(a.worlds) ? a.worlds : []).map(w => String(w?.id || "")).filter(Boolean));
    if (a.pos && typeof a.pos === "object") {
      for (const sid of Object.keys(a.pos)) if (sid) systemIds.add(sid);
    }
    if (a.flags && typeof a.flags === "object") {
      for (const sid of Object.keys(a.flags)) if (sid) systemIds.add(sid);
    }
    if (Array.isArray(a.routes)) {
      for (const r of a.routes) {
        if (r?.a && !worldIds.has(r.a)) systemIds.add(String(r.a));
        if (r?.b && !worldIds.has(r.b)) systemIds.add(String(r.b));
      }
    }
    if (a.ships && typeof a.ships === "object") {
      for (const [shId, st] of Object.entries(a.ships)) {
        if (shId) shipIds.add(shId);
        if (st?.sys) systemIds.add(String(st.sys));
      }
    }
    if (Array.isArray(a.eras)) {
      for (const er of a.eras) {
        if (!er?.systemStates || typeof er.systemStates !== "object") continue;
        for (const k of Object.keys(er.systemStates)) {
          if (k && !worldIds.has(k)) systemIds.add(k);
        }
      }
    }
    if (Array.isArray(a.chronicle)) {
      for (const ev of a.chronicle) {
        const tid = typeof ev?.targetId === "string" ? ev.targetId.trim() : "";
        if (tid && !worldIds.has(tid)) systemIds.add(tid);
      }
    }
    if (a.webway) scanWebway(a.webway);
  }

  for (const ww of (Array.isArray(extraWebways) ? extraWebways : [])) scanWebway(ww);
  return { systemIds, shipIds };
}

/** Преобразовать иерархию папок актёра в массив имён от корня к листу. */
export function serializeFolderPath(folderRef, folderMap) {
  const path = [];
  const seen = new Set();
  let cur = typeof folderRef === "string"
    ? folderMap?.get?.(folderRef) || null
    : (folderRef && typeof folderRef === "object" ? folderRef : null);
  while (cur) {
    const id = String(cur.id || cur._id || "");
    if (id && seen.has(id)) break;
    if (id) seen.add(id);
    const nm = String(cur.name || "").trim();
    if (nm) path.unshift(nm);
    const parent = cur.folder;
    if (!parent) break;
    cur = typeof parent === "string"
      ? folderMap?.get?.(parent) || null
      : (typeof parent === "object" ? parent : null);
  }
  return path;
}

function extractActorItems(actor) {
  if (!actor?.items) return [];
  if (Array.isArray(actor.items)) return actor.items;
  if (Array.isArray(actor.items.contents)) return actor.items.contents;
  if (typeof actor.items[Symbol.iterator] === "function") return [...actor.items];
  return [];
}

/** Сериализовать актёр `starSystem` (включая все `celestialBody` и путь папок) для переноса в другой мир. */
export function serializeStarSystemActor(actor, folderMap = null) {
  if (!actor || actor.type !== "starSystem") return null;
  const sourceId = String(actor.id || actor._id || "");
  if (!sourceId) return null;
  const rawObj = typeof actor.toObject === "function" ? actor.toObject() : actor;
  const sysData = cloneAtlasVal(rawObj.system || {});
  if ("journalUuid" in sysData) sysData.journalUuid = "";

  const items = [];
  for (const rawIt of extractActorItems(rawObj)) {
    const it = typeof rawIt?.toObject === "function" ? rawIt.toObject() : rawIt;
    if (!it || it.type !== "celestialBody") continue;
    items.push({
      _id: String(it._id || it.id || makeLocalId("cb")),
      name: String(it.name || "Небесное тело"),
      type: "celestialBody",
      img: String(it.img || ""),
      sort: Number(it.sort) || 0,
      system: cloneAtlasVal(it.system || {}),
      flags: cleanPortableFlags(it.flags)
    });
  }

  return {
    sourceId,
    name: String(rawObj.name || "Безымянная система"),
    img: String(rawObj.img || ""),
    folderPath: serializeFolderPath(actor.folder ?? rawObj.folder, folderMap),
    ownership: cloneAtlasVal(rawObj.ownership || { default: 0 }),
    system: sysData,
    flags: cleanPortableFlags(rawObj.flags),
    items
  };
}

function sanitizeExportAtlas(single, { includeWebway = true, includeShips = false } = {}) {
  const norm = normalizeSingleAtlas(single);
  norm.plan = null;
  norm.jump = null;
  if (!includeShips) norm.ships = {};
  if (!includeWebway) {
    norm.webway = null;
  } else if (norm.webway) {
    norm.webway = normalizeWebway(norm.webway);
  }
  return norm;
}

/**
 * Собрать портативный JSON-пакет переноса сектора(ов) и/или Паутины.
 * `scope`:
 *  - `"active"` — текущий активный сектор (+ его Паутина при `includeWebway`);
 *  - `"all"` — весь мульти-атлас мира (+ Паутины при `includeWebway`);
 *  - `"webway"` — только Паутина активного сектора (+ привязанные системы врат/карманов при `includeSystems`).
 */
export function buildSectorTransferBundle({
  envelope,
  activeId = "",
  actors = [],
  folders = [],
  scope = "active",
  includeWebway = true,
  includeSystems = true,
  includeShips = false,
  regions = [],
  systemVersion = "",
  worldTitle = "",
  exportedAt = ""
} = {}) {
  const cleanScope = (scope === "all" || scope === "webway") ? scope : "active";
  const env = buildNormalizedEnvelope(envelope || {}, "");
  const priId = primaryIdOf(env);
  const entries = listAtlasEntries(env, { isGM: true, defaultName: "Сектор" });
  const targetId = (activeId && entries.some(e => e.id === activeId)) ? activeId : priId;
  const activeEntry = entries.find(e => e.id === targetId) || entries[0] || { id: priId, name: "Сектор", gmOnly: false, presetKey: "" };

  const folderMap = new Map();
  for (const f of (Array.isArray(folders) ? folders : [])) {
    const fid = String(f?.id || f?._id || "");
    if (fid) folderMap.set(fid, f);
  }

  const actorList = Array.isArray(actors) ? actors : (actors?.contents ? actors.contents : [...(actors || [])]);
  const actorById = new Map();
  for (const a of actorList) {
    const aid = String(a?.id || a?._id || "");
    if (aid) actorById.set(aid, a);
  }

  const sectors = [];
  let standaloneWebway = null;
  const subsectorNames = new Set();

  if (cleanScope === "webway") {
    const activeAtlas = readAtlasFromEnvelope(env, targetId);
    standaloneWebway = normalizeWebway(activeAtlas.webway || blankWebway());
  } else {
    const idsToExport = cleanScope === "all" ? orderedIds(env) : [targetId];
    for (const sid of idsToExport) {
      const slot = rawSlotFor(env, sid);
      if (!slot) continue;
      const metaEntry = entries.find(e => e.id === sid);
      const cleanAtlas = sanitizeExportAtlas(slot, { includeWebway, includeShips });
      for (const sb of cleanAtlas.subsectors) {
        const nm = String(sb?.name || "").trim();
        if (nm) subsectorNames.add(nm);
      }
      sectors.push({
        id: sid,
        meta: {
          name: String(metaEntry?.name || cleanAtlas.sectors?.[0]?.name || "Сектор").trim() || "Сектор",
          gmOnly: Boolean(metaEntry?.gmOnly),
          presetKey: String(metaEntry?.presetKey || "")
        },
        atlas: cleanAtlas
      });
    }
  }

  const { systemIds, shipIds } = collectReferencedActorIds(
    sectors.map(s => s.atlas),
    standaloneWebway ? [standaloneWebway] : []
  );

  const nameIndex = { systems: {}, bodies: {}, ships: {} };
  const systems = [];

  for (const sid of systemIds) {
    const a = actorById.get(sid);
    if (!a || a.type !== "starSystem") continue;
    nameIndex.systems[sid] = String(a.name || "");
    for (const rawIt of extractActorItems(a)) {
      if (rawIt?.type !== "celestialBody") continue;
      const bid = String(rawIt.id || rawIt._id || "");
      if (bid) {
        nameIndex.bodies[bid] = {
          name: String(rawIt.name || ""),
          systemId: sid,
          parentId: String(rawIt.system?.parentId || ""),
          bodyType: String(rawIt.system?.bodyType || "")
        };
      }
    }
    if (includeSystems) {
      const snap = serializeStarSystemActor(a, folderMap);
      if (snap) systems.push(snap);
    }
  }

  if (includeShips) {
    for (const shId of shipIds) {
      const sh = actorById.get(shId);
      if (sh && sh.type === "ship") {
        nameIndex.ships[shId] = String(sh.name || "");
      }
    }
  }

  const outRegions = [];
  if (cleanScope !== "webway") {
    const regSet = new Set(subsectorNames);
    if (Array.isArray(regions) && cleanScope === "all") {
      for (const r of regions) {
        const s = String(r || "").trim();
        if (s) regSet.add(s);
      }
    }
    for (const s of [...regSet].sort((a, b) => a.localeCompare(b, "ru"))) outRegions.push(s);
  }

  return {
    format: SECTOR_TRANSFER_FORMAT,
    version: SECTOR_TRANSFER_VERSION,
    scope: cleanScope,
    exportedAt: exportedAt || new Date().toISOString(),
    source: {
      worldTitle: String(worldTitle || ""),
      systemVersion: String(systemVersion || "")
    },
    primaryId: cleanScope === "all" ? priId : (sectors[0]?.id || targetId),
    webwaySourceSectorName: String(activeEntry?.name || "Сектор"),
    sectors,
    webway: standaloneWebway,
    regions: outRegions,
    systems,
    nameIndex
  };
}

/** Сводная статистика пакета переноса для UI-предпросмотра и логов. */
export function summarizeTransferBundle(bundle) {
  if (!bundle || typeof bundle !== "object") {
    return {
      scope: "active", sectorCount: 0, sectorNames: [], systemCount: 0, bodyCount: 0,
      webwayCount: 0, webwayNodeCount: 0, webwayEdgeCount: 0, webwayZoneCount: 0,
      dioramaCount: 0, shipRefCount: 0, worldTitle: "", exportedAt: "", systemVersion: ""
    };
  }
  const sectors = Array.isArray(bundle.sectors) ? bundle.sectors : [];
  const systems = Array.isArray(bundle.systems) ? bundle.systems : [];
  let bodyCount = 0;
  for (const s of systems) bodyCount += Array.isArray(s?.items) ? s.items.length : 0;

  const webways = [];
  if (bundle.scope === "webway" && bundle.webway) {
    webways.push(bundle.webway);
  } else {
    for (const sec of sectors) {
      if (sec?.atlas?.webway && (sec.atlas.webway.nodes?.length || sec.atlas.webway.edges?.length || sec.atlas.webway.zones?.length || Object.keys(sec.atlas.webway.dioramas || {}).length)) {
        webways.push(sec.atlas.webway);
      }
    }
  }
  let webwayNodeCount = 0, webwayEdgeCount = 0, webwayZoneCount = 0, dioramaCount = 0;
  for (const ww of webways) {
    webwayNodeCount += Array.isArray(ww?.nodes) ? ww.nodes.length : 0;
    webwayEdgeCount += Array.isArray(ww?.edges) ? ww.edges.length : 0;
    webwayZoneCount += Array.isArray(ww?.zones) ? ww.zones.length : 0;
    dioramaCount += ww?.dioramas && typeof ww.dioramas === "object" ? Object.keys(ww.dioramas).length : 0;
  }

  return {
    scope: bundle.scope || "active",
    sectorCount: sectors.length,
    sectorNames: sectors.map(s => String(s?.meta?.name || s?.atlas?.sectors?.[0]?.name || s?.id || "Сектор")),
    systemCount: systems.length,
    bodyCount,
    webwayCount: webways.length,
    webwayNodeCount,
    webwayEdgeCount,
    webwayZoneCount,
    dioramaCount,
    shipRefCount: Object.keys(bundle.nameIndex?.ships || {}).length,
    worldTitle: String(bundle.source?.worldTitle || ""),
    exportedAt: String(bundle.exportedAt || ""),
    systemVersion: String(bundle.source?.systemVersion || "")
  };
}

/** Разобрать и провалидировать JSON-пакет переноса (поддерживает пакет v1, сырую Паутину и сырой конверт v3). */
export function parseSectorTransferPayload(input) {
  let raw = input;
  if (typeof input === "string") {
    const trimmed = input.trim();
    if (!trimmed) return { ok: false, error: "Пустой файл или текст JSON." };
    try {
      raw = JSON.parse(trimmed);
    } catch (err) {
      return { ok: false, error: `Некорректный JSON: ${err.message}` };
    }
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, error: "Ожидается JSON-объект пакета переноса." };
  }

  // Вариант 1: нативный пакет warhammer-dbc.sector-transfer
  if (raw.format === SECTOR_TRANSFER_FORMAT) {
    const ver = Number(raw.version) || 1;
    if (ver > SECTOR_TRANSFER_VERSION) {
      return { ok: false, error: `Неподдерживаемая версия формата переноса (v${ver} > v${SECTOR_TRANSFER_VERSION}). Обновите систему.` };
    }
    const scope = (raw.scope === "all" || raw.scope === "webway") ? raw.scope : "active";
    const sectors = [];
    if (scope !== "webway") {
      if (!Array.isArray(raw.sectors) || !raw.sectors.length) {
        return { ok: false, error: "В пакете переноса нет ни одного сектора." };
      }
      for (let i = 0; i < raw.sectors.length; i++) {
        const entry = raw.sectors[i];
        if (!entry || typeof entry !== "object" || !entry.atlas || typeof entry.atlas !== "object") continue;
        const normAtlas = normalizeSingleAtlas(entry.atlas);
        normAtlas.plan = null;
        normAtlas.jump = null;
        if (normAtlas.webway) normAtlas.webway = normalizeWebway(normAtlas.webway);
        const sid = String(entry.id || makeLocalId("sec")).trim() || makeLocalId("sec");
        const m = entry.meta && typeof entry.meta === "object" ? entry.meta : {};
        sectors.push({
          id: sid,
          meta: {
            name: String(m.name || normAtlas.sectors?.[0]?.name || `Сектор ${i + 1}`).trim() || `Сектор ${i + 1}`,
            gmOnly: Boolean(m.gmOnly),
            presetKey: String(m.presetKey || "")
          },
          atlas: normAtlas
        });
      }
      if (!sectors.length) return { ok: false, error: "Секторы в пакете повреждены или пусты." };
    }
    const webway = scope === "webway"
      ? normalizeWebway(raw.webway && typeof raw.webway === "object" ? raw.webway : blankWebway())
      : null;

    const systems = [];
    if (Array.isArray(raw.systems)) {
      for (const s of raw.systems) {
        if (!s || typeof s !== "object" || !s.sourceId) continue;
        systems.push({
          sourceId: String(s.sourceId),
          name: String(s.name || "Безымянная система"),
          img: String(s.img || ""),
          folderPath: Array.isArray(s.folderPath) ? s.folderPath.map(x => String(x || "").trim()).filter(Boolean) : [],
          ownership: s.ownership && typeof s.ownership === "object" ? cloneAtlasVal(s.ownership) : { default: 0 },
          system: s.system && typeof s.system === "object" ? cloneAtlasVal(s.system) : {},
          flags: s.flags && typeof s.flags === "object" ? cleanPortableFlags(s.flags) : {},
          items: Array.isArray(s.items)
            ? s.items.filter(it => it && typeof it === "object" && it.type === "celestialBody").map(it => ({
              _id: String(it._id || makeLocalId("cb")),
              name: String(it.name || "Небесное тело"),
              type: "celestialBody",
              img: String(it.img || ""),
              sort: Number(it.sort) || 0,
              system: it.system && typeof it.system === "object" ? cloneAtlasVal(it.system) : {},
              flags: it.flags && typeof it.flags === "object" ? cleanPortableFlags(it.flags) : {}
            }))
            : []
        });
      }
    }

    const bundle = {
      format: SECTOR_TRANSFER_FORMAT,
      version: ver,
      scope,
      exportedAt: String(raw.exportedAt || ""),
      source: {
        worldTitle: String(raw.source?.worldTitle || ""),
        systemVersion: String(raw.source?.systemVersion || "")
      },
      primaryId: String(raw.primaryId || sectors[0]?.id || PRIMARY_ID),
      webwaySourceSectorName: String(raw.webwaySourceSectorName || ""),
      sectors,
      webway,
      regions: Array.isArray(raw.regions) ? [...new Set(raw.regions.map(x => String(x || "").trim()).filter(Boolean))] : [],
      systems,
      nameIndex: {
        systems: raw.nameIndex?.systems && typeof raw.nameIndex.systems === "object" ? cloneAtlasVal(raw.nameIndex.systems) : {},
        bodies: raw.nameIndex?.bodies && typeof raw.nameIndex.bodies === "object" ? cloneAtlasVal(raw.nameIndex.bodies) : {},
        ships: raw.nameIndex?.ships && typeof raw.nameIndex.ships === "object" ? cloneAtlasVal(raw.nameIndex.ships) : {}
      }
    };
    return { ok: true, bundle, summary: summarizeTransferBundle(bundle) };
  }

  // Вариант 2: сырой JSON Паутины (nodes + edges)
  if (Array.isArray(raw.nodes) && Array.isArray(raw.edges) && !raw._v && !Array.isArray(raw.sectors)) {
    const ww = normalizeWebway(raw);
    const bundle = {
      format: SECTOR_TRANSFER_FORMAT,
      version: SECTOR_TRANSFER_VERSION,
      scope: "webway",
      exportedAt: "",
      source: { worldTitle: "", systemVersion: "" },
      primaryId: "",
      webwaySourceSectorName: "",
      sectors: [],
      webway: ww,
      regions: [],
      systems: [],
      nameIndex: { systems: {}, bodies: {}, ships: {} }
    };
    return { ok: true, bundle, summary: summarizeTransferBundle(bundle) };
  }

  // Вариант 3: сырой снимок настройки sectorAtlas (конверт v3 или одиночный атлас)
  if (raw._v === 3 || (Array.isArray(raw.sectors) && raw.pos && typeof raw.pos === "object")) {
    const bundle = buildSectorTransferBundle({
      envelope: raw,
      scope: raw._v === 3 ? "all" : "active",
      includeWebway: true,
      includeSystems: false,
      includeShips: false
    });
    return { ok: true, bundle, summary: summarizeTransferBundle(bundle) };
  }

  return { ok: false, error: "Файл не распознан как пакет переноса сектора или Паутины Warhammer DBC." };
}
