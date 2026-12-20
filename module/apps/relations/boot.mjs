// module/apps/relations/boot.mjs
// Лёгкий стартовый слой подсистемы «Связи и Знакомые НПС» (~2 КБ вместо ~91 КБ на холодном старте):
// регистрирует мировую настройку, GM-релей и подписки листов, а тяжёлые store/sanitize/layout/queries
// подгружает лениво по первому открытию вкладки «Связи», графа или входящей GM-операции.

import { installGmRelay, registerGmRequestHandler } from "../../helpers/socket-auth.mjs";

export const NS = "warhammer-dbc";
export const RELATIONS_SETTING = "relationsRegistry";

const _refreshers = new Set();
let _refreshEpoch = 0;
let _cacheInvalidator = null;
let _systemRegistered = false;

export function getRelationsRefreshEpoch() {
  return _refreshEpoch;
}

export function _registerRelationsCacheInvalidator(fn) {
  if (typeof fn === "function") _cacheInvalidator = fn;
}

export function registerRelationsRefresher(fn) {
  if (typeof fn === "function") _refreshers.add(fn);
}

export function unregisterRelationsRefresher(fn) {
  _refreshers.delete(fn);
}

export function notifyRelationsRefresh() {
  _refreshEpoch++;
  for (const fn of [..._refreshers]) {
    try { fn(); } catch (e) { console.warn("warhammer-dbc | relations refresh:", e); }
  }
}

function _emptyRegistryDefault() {
  return {
    version: 3,
    knownNpcs: {},
    factions: {},
    aliases: {},
    links: [],
    layout: {},
    hiddenNodes: [],
    drawings: []
  };
}

/** Идемпотентная регистрация мировой настройки и GM-релея связей (вызывается на init). */
export function registerRelationsSync() {
  if (_systemRegistered) return;
  _systemRegistered = true;
  const g = globalThis.game;
  if (g?.settings?.register && !g.settings.settings?.has?.(`${NS}.${RELATIONS_SETTING}`)) {
    g.settings.register(NS, RELATIONS_SETTING, {
      scope: "world",
      config: false,
      type: Object,
      default: _emptyRegistryDefault(),
      onChange: () => {
        try { _cacheInvalidator?.(); } catch { /* ignore */ }
        notifyRelationsRefresh();
      }
    });
  }
  installGmRelay();
  registerGmRequestHandler("whRelationsOp", async (req, user) => {
    try {
      const m = await import("./mutations.mjs");
      await m.applyRelationsOpAsGM(req, user);
    } catch (e) {
      console.error("Warhammer DBC | Связи whRelationsOp:", e);
    }
  });
}

/** Лёгкий триггер снимка знакомого НПС: подгружает mutations.mjs только если актёр реально есть в knownNpcs. */
export async function syncKnownNpcActorSnapshotLazy(actor, changes = {}) {
  const g = globalThis.game;
  if (!actor || !g?.user?.isGM || (g.users?.activeGM && g.user !== g.users.activeGM)) return;
  if (!("name" in changes || "img" in changes || "prototypeToken" in changes)) return;
  let raw = null;
  try { raw = g.settings?.get?.(NS, RELATIONS_SETTING); } catch { return; }
  if (!raw?.knownNpcs?.[actor.id]) return;
  const m = await import("./mutations.mjs");
  return m.syncKnownNpcActorSnapshot(actor, changes);
}
