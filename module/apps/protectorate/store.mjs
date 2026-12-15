// module/apps/protectorate/store.mjs
// Хранилище Foundry settings, извлечение живых данных мира и мемоизация снимка Протектората.

import { SHIP_MAX_SUPPLIES, defaultProtectorateState } from "../../constants/protectorate.mjs";
import { mergeRoutesAndShips } from "../sector/atlas-store.mjs";
import { NS, extractiumList, normalizeProtectorateState } from "./state.mjs";
import { computeProtectorateSnapshot } from "./snapshot.mjs";

let _cacheSig = "";
let _cacheSnap = null;
let _protRev = 1;
let _cacheRev = -1;
let _cacheIsGM = null;
let _revHooksInstalled = false;

export function invalidateProtectorateCache() {
  _protRev++;
  _cacheSig = "";
  _cacheSnap = null;
  _cacheRev = -1;
}

function _ensureProtRevHooks() {
  if (_revHooksInstalled || typeof globalThis.Hooks?.on !== "function") return;
  _revHooksInstalled = true;
  const bumpIfActor = (a) => {
    if (a?.type === "starSystem" || a?.type === "ship") invalidateProtectorateCache();
  };
  const bumpIfItem = (it) => {
    if (it?.type === "celestialBody" || it?.parent?.type === "starSystem" || it?.parent?.type === "ship") {
      invalidateProtectorateCache();
    }
  };
  for (const h of ["createActor", "updateActor", "deleteActor"]) globalThis.Hooks.on(h, bumpIfActor);
  for (const h of ["createItem", "updateItem", "deleteItem"]) globalThis.Hooks.on(h, bumpIfItem);
  globalThis.Hooks.on("updateSetting", (settingDoc) => {
    const key = String(settingDoc?.key || "");
    if (
      key === `${NS}.sectorAtlas`
      || key === `${NS}.protectorateCapital`
      || key === `${NS}.protectorateState`
      || key === `${NS}.protectorateOtherCosts`
      || key === `${NS}.protectorateContracts`
    ) {
      invalidateProtectorateCache();
    }
  });
}

export function registerProtectorateSettings() {
  _ensureProtRevHooks();
  if (typeof game === "undefined" || !game.settings) return;
  if (game.settings.settings?.has?.(`${NS}.protectorateState`)) return;
  game.settings.register(NS, "protectorateState", {
    scope: "world", config: false, type: Object, default: defaultProtectorateState(),
    onChange: () => {
      invalidateProtectorateCache();
      import("../sector-drawer.mjs")
        .then(m => m.refreshSectorDrawer?.())
        .catch(err => console.warn("warhammer-dbc | protectorate refresh:", err));
    }
  });
}

export function getProtectorateState() {
  try {
    return normalizeProtectorateState(game.settings.get(NS, "protectorateState"));
  } catch {
    return defaultProtectorateState();
  }
}

export async function saveProtectorateState(next) {
  if (!game.user?.isGM) {
    ui.notifications?.warn("Изменять состояние Протектората может только Мастер.");
    return null;
  }
  const norm = normalizeProtectorateState(next);
  invalidateProtectorateCache();
  await game.settings.set(NS, "protectorateState", norm);
  return norm;
}

export function extractLiveInputs(atlasData = null) {
  const rawAtlas = atlasData || (() => {
    try { return game.settings.get(NS, "sectorAtlas") || {}; } catch { return {}; }
  })();
  const A = mergeRoutesAndShips(rawAtlas);
  const capitalRef = game.settings.get(NS, "protectorateCapital") || "";
  const otherCosts = game.settings.get(NS, "protectorateOtherCosts") || {};
  const contracts  = game.settings.get(NS, "protectorateContracts") || [];
  const state      = getProtectorateState();

  const isGM = !!game.user?.isGM;
  const systems = game.actors
    .filter(a => a.type === "starSystem" && a.system?.inProtectorate && (isGM || a.visible !== false))
    .sort((a, b) => a.name.localeCompare(b.name, "ru"))
    .map(a => {
      const starItem = a.items.find(i => i.type === "celestialBody" && i.system.bodyType === "star");
      const bodies = a.items
        .filter(i => {
          if (i.type !== "celestialBody" || i.system.bodyType === "star") return false;
          if (isGM) return true;
          const s = i.system;
          const hasPop = !!(s.population?.size || (Number(s.resources?.manpower) || 0) > 0);
          const visibleImps = (s.improvements || []).filter(im => !im.hidden && (!im.secret || !!s.revealed));
          const isCapital = capitalRef === `${a.id}.${i.id}`;
          if (s.scouted === false && !hasPop && !visibleImps.length && !isCapital) return false;
          return true;
        })
        .map(b => {
          const s = b.system;
          const hasPop = !!(s.population?.size || (Number(s.resources?.manpower) || 0) > 0);
          const imps = isGM ? (s.improvements || []) : (s.improvements || []).filter(im => !im.hidden && (!im.secret || !!s.revealed));
          return {
            id: b.id, name: b.name, bodyType: s.bodyType, worldClass: s.worldClass || "",
            worldEnv: s.worldEnv || "", gravity: s.gravity || "", atmosphereType: s.atmosphereType || "",
            habitability: s.habitability || "", bodySize: s.bodySize || "", climate: s.climate || "",
            allegiance: s.allegiance || "",
            hasPop, tithe: s.tithe || "", titheExempt: s.titheExempt || [],
            resources: s.resources || {}, extractiums: s.extractiums || {},
            improvements: imps
          };
        });
      return {
        id: a.id, name: a.name, region: a.system.region || "",
        starClass: starItem?.system?.starClass || "",
        features: Array.isArray(a.system?.features) ? a.system.features : [],
        bodies
      };
    });

  const fleetMap = A?.ships || A?.fleet || {};
  const ships = game.actors
    .filter(a => a.type === "ship")
    .map(a => {
      const pos = fleetMap[a.id] || {};
      const s = a.system || {};
      return {
        id: a.id, name: a.name,
        shipType: s.shipType || "frigate",
        rel: s.shipRelation || "neutral",
        sysId: pos.sys || "", bodyId: pos.body || "",
        supplies: s.derived?.supplies?.value ?? (Number(s.supplies?.value) || 0),
        suppliesMax: Number(s.derived?.supplies?.max) || Number(s.supplies?.max) || SHIP_MAX_SUPPLIES,
        hullValue: Number(s.hullIntegrity?.value) || 0,
        hullMax: Number(s.derived?.hullIntegrityMax) || Number(s.hullIntegrity?.max) || 0
      };
    });

  return { systems, ships, capitalRef, state, otherCosts, contracts, routes: A?.routes || [] };
}

export function getLiveProtectorate(atlasData = null) {
  _ensureProtRevHooks();
  const isGM = Boolean(globalThis.game?.user?.isGM);
  // O(1) возврат кэша в реальном Foundry (избегаем 60 FPS обхода всех акторов и JSON.stringify на карте Сектора).
  if (!atlasData && _revHooksInstalled && globalThis.game?.ready && _cacheSnap && _cacheRev === _protRev && _cacheIsGM === isGM) {
    return _cacheSnap;
  }
  const inputs = extractLiveInputs(atlasData);
  const sig = JSON.stringify([
    isGM,
    inputs.capitalRef,
    inputs.state.enabled,
    inputs.state.excludedShips,
    inputs.state.cycle,
    inputs.state.daysInCycle,
    inputs.state.sandboxMode,
    inputs.state.pf,
    inputs.state.warrant,
    inputs.state.edicts,
    inputs.state.stockpile,
    inputs.state.queues,
    inputs.state.crises,
    inputs.state.diplomacy,
    inputs.state.worlds,
    inputs.state.history,
    (inputs.state.cycleSnapshots || []).map(s => [s.id, s.cycle, s.at]),
    inputs.otherCosts,
    inputs.contracts,
    inputs.routes,
    inputs.systems.map(s => [
      s.id, s.name, s.region, s.starClass, s.features,
      s.bodies.map(b => [
        b.id, b.name, b.bodyType, b.worldClass, b.worldEnv, b.gravity, b.atmosphereType,
        b.habitability, b.bodySize, b.hasPop,
        b.tithe, b.titheExempt, b.resources,
        extractiumList(b.extractiums), b.improvements
      ])
    ]),
    inputs.ships.map(s => [s.id, s.name, s.shipType, s.rel, s.sysId, s.bodyId, s.supplies, s.suppliesMax, s.hullValue, s.hullMax])
  ]);
  if (sig === _cacheSig && _cacheSnap) {
    if (!atlasData) { _cacheRev = _protRev; _cacheIsGM = isGM; }
    return _cacheSnap;
  }
  _cacheSnap = computeProtectorateSnapshot(inputs);
  _cacheSig = sig;
  if (!atlasData) {
    _cacheRev = _protRev;
    _cacheIsGM = isGM;
  }
  return _cacheSnap;
}
