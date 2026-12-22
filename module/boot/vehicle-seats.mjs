// module/boot/vehicle-seats.mjs — выделено из warhammer-dbc.mjs (рефакторинг 2026-10-26)
import { handleSectorFleetSocket } from "../apps/sector/boot.mjs";
import {
  installGmRelay,
  registerGmRequestHandler,
  validateCyberItemPatch,
  resolveAuthorizedScene
} from "../helpers/socket-auth.mjs";
import { resolveActor } from "../helpers/actor-resolve.mjs";

// ── GM-релей: посадка игрока в чужую технику/корабль, флот сектора, дневник когитатора ──
// Игрок не может обновлять документы, которыми не владеет. Клиент игрока пишет
// запрос во флаг своего User-документа (аутентифицируется сервером Foundry),
// а активный ГМ валидирует и применяет патч.

const _diaryQueues = new Map();

function _enqueueDiaryWrite(journalId, task) {
  const prev = _diaryQueues.get(journalId) || Promise.resolve();
  const next = prev.catch(() => {}).then(task);
  const tracked = next.finally(() => {
    if (_diaryQueues.get(journalId) === tracked) _diaryQueues.delete(journalId);
  });
  _diaryQueues.set(journalId, tracked);
  return tracked;
}

function _canAccessVessel(doc, actor, requester) {
  if (requester?.isGM) return true;
  if (!actor || !requester) return false;
  const tok = doc && "actor" in doc ? doc : (actor.token ?? null);
  if (tok?.hidden === true) return false;
  const hasPerm = Boolean(
    actor.testUserPermission?.(requester, "OBSERVER")
    || actor.testUserPermission?.(requester, "LIMITED")
  );
  const tokScene = tok?.parent ?? null;
  if (tokScene) {
    const sceneAccessible = Boolean(
      tokScene.active
      || (requester.viewedScene && requester.viewedScene === tokScene.id)
      || tokScene.testUserPermission?.(requester, "OBSERVER")
    );
    if (!sceneAccessible) return false;
    return hasPerm || !tok.hidden;
  }
  if (hasPerm) return true;
  for (const sc of (globalThis.game?.scenes ?? [])) {
    if (!sc) continue;
    const accessible = Boolean(
      sc.active
      || (requester.viewedScene && requester.viewedScene === sc.id)
      || sc.testUserPermission?.(requester, "OBSERVER")
    );
    if (!accessible) continue;
    for (const t of (sc.tokens ?? [])) {
      if (t && !t.hidden && (t.actorId === actor.id || t.actor?.id === actor.id)) return true;
    }
  }
  return false;
}

// Проверка и сборка безопасного патча посадочных мест:
// • next — массив объектов без null/примитивов;
// • точное совпадение множества уникальных id с before (места не добавляются и не удаляются);
// • при изменении uuid запрашивающий игрок владеет прежним (если тот ещё существует; мёртвые
//   ссылки на удалённые актёры/токены любой игрок может очистить/занять) и новым персонажем;
// • возвращается глубокая копия before с обновлением ТОЛЬКО uuid (и серверных name/img по uuid),
//   произвольные поля клиента никогда не сохраняются.
function _applyValidatedSeatPatch(before, next, requester) {
  if (!Array.isArray(before) || !Array.isArray(next)) return null;
  if (before.length !== next.length) return null;

  const beforeIds = new Set();
  for (const s of before) {
    if (!s || typeof s !== "object" || typeof s.id !== "string" || !s.id) return null;
    if (beforeIds.has(s.id)) return null;
    beforeIds.add(s.id);
  }

  const nextUuidById = new Map();
  for (const s of next) {
    if (!s || typeof s !== "object" || Array.isArray(s)) return null;
    if (typeof s.id !== "string" || !beforeIds.has(s.id) || nextUuidById.has(s.id)) return null;
    const rawUuid = (s.uuid === undefined || s.uuid === null) ? "" : s.uuid;
    if (typeof rawUuid !== "string") return null;
    nextUuidById.set(s.id, rawUuid);
  }
  if (nextUuidById.size !== beforeIds.size) return null;

  const resolveOwned = (u, { allowMissing = false } = {}) => {
    if (!u) return { ok: true, actor: null };
    try {
      const a = resolveActor({ uuid: u });
      if (!a) return { ok: allowMissing, actor: null };
      const ok = requester.isGM || !!a.testUserPermission?.(requester, "OWNER");
      return { ok, actor: a };
    } catch {
      return { ok: allowMissing, actor: null };
    }
  };

  const patched = foundry.utils.deepClone(before);
  for (const seat of patched) {
    const oldU = typeof seat.uuid === "string" ? seat.uuid : "";
    const newU = nextUuidById.get(seat.id) ?? "";
    if (oldU === newU) continue;
    const oldCheck = resolveOwned(oldU, { allowMissing: true });
    const newCheck = resolveOwned(newU, { allowMissing: false });
    if (!oldCheck.ok || !newCheck.ok) return null;
    seat.uuid = newU;
    if ("name" in seat) seat.name = newCheck.actor?.name || "";
    if ("img" in seat) seat.img = newCheck.actor?.img || "";
  }
  return patched;
}

function _collectAllVehicles() {
  const out = [];
  for (const a of (globalThis.game?.actors ?? [])) {
    if (a?.type === "vehicle") out.push(a);
  }
  for (const sc of (globalThis.game?.scenes ?? [])) {
    for (const tok of (sc?.tokens ?? [])) {
      if (!tok.actorLink && tok.actor?.type === "vehicle") out.push(tok.actor);
    }
  }
  return out;
}

function _vehicleReferencesActor(veh, actor) {
  const stations = veh?.system?.stations;
  if (!Array.isArray(stations) || !stations.length || !actor) return false;
  const uuids = new Set([actor.uuid, actor.token?.uuid, actor.id ? `Actor.${actor.id}` : ""].filter(Boolean));
  return stations.some(st => {
    if (!st || typeof st !== "object") return false;
    if (st.uuid && uuids.has(st.uuid)) return true;
    if (st.actorUuid && uuids.has(st.actorUuid)) return true;
    if (st.actorId && actor.id && st.actorId === actor.id) return true;
    return false;
  });
}

let _crewIndexDirty = true;
let _crewToVehicles = new Map();

function _invalidateVehicleCrewIndex() {
  _crewIndexDirty = true;
}

function _rebuildVehicleCrewIndex() {
  const map = new Map();
  const addKey = (k, veh) => {
    if (!k) return;
    let set = map.get(k);
    if (!set) { set = new Set(); map.set(k, set); }
    set.add(veh);
  };
  for (const veh of _collectAllVehicles()) {
    const stations = veh?.system?.stations;
    if (!Array.isArray(stations) || !stations.length) continue;
    for (const st of stations) {
      if (!st || typeof st !== "object") continue;
      if (st.uuid) addKey(st.uuid, veh);
      if (st.actorUuid) addKey(st.actorUuid, veh);
      if (st.actorId) addKey(st.actorId, veh);
    }
  }
  _crewToVehicles = map;
  _crewIndexDirty = false;
}

function _vehiclesForCrewActor(actor) {
  if (_crewIndexDirty) _rebuildVehicleCrewIndex();
  if (_crewToVehicles.size === 0 || !actor) return null;
  let found = null;
  const keys = [actor.uuid, actor.token?.uuid, actor.id ? `Actor.${actor.id}` : "", actor.id];
  for (const k of keys) {
    if (!k) continue;
    const set = _crewToVehicles.get(k);
    if (!set) continue;
    if (!found) found = new Set(set);
    else for (const v of set) found.add(v);
  }
  return found;
}

function _reprepareVehicle(veh) {
  try {
    veh.prepareData?.();
    if (veh.sheet?.rendered) veh.sheet.render?.(false);
  } catch (e) {
    console.warn("Warhammer DBC | vehicle re-prepare:", e);
  }
}

Hooks.once("ready", () => {
  installGmRelay();

  // Пересчитываем технику с посаженным экипажем после полной загрузки мира/сцен
  // (устраняет порядок загрузки init→ready, когда effectiveOperate был 0).
  for (const veh of _collectAllVehicles()) {
    if (Array.isArray(veh.system?.stations) && veh.system.stations.some(s => s?.uuid || s?.actorUuid || s?.actorId)) {
      _reprepareVehicle(veh);
    }
  }

  registerGmRequestHandler("whShipLaunch", async (data, requester) => {
    if (!requester || typeof data?.itemUuid !== "string" || typeof data.request !== "string") return;
    const item = await fromUuid(data.itemUuid);
    const ship = item?.parent;
    if (item?.type !== "torpedo" || ship?.type !== "ship" || !ship.testUserPermission(requester, "OWNER")) return;
    const { reserveTorpedoesAsGM } = await import("../helpers/ship-ammo.mjs");
    await reserveTorpedoesAsGM(item, data);
  });

  registerGmRequestHandler("vehicleStations", async (data, requester) => {
    if (!requester || typeof data?.vehicleUuid !== "string" || !data.vehicleUuid) return;
    const doc = await fromUuid(data.vehicleUuid);
    const veh = doc?.actor ?? doc;
    if (veh?.type !== "vehicle") return;
    if (!_canAccessVessel(doc, veh, requester)) {
      return console.warn("Warhammer DBC | Посадка (техника) отклонена: нет видимости/доступа к технике.");
    }
    const before = Array.isArray(veh.system.stations) ? veh.system.stations : [];
    const patched = _applyValidatedSeatPatch(before, data.stations, requester);
    if (!patched) return console.warn("Warhammer DBC | Посадка (техника) отклонена.");
    await veh.update({ "system.stations": patched });
  });

  registerGmRequestHandler("shipOfficers", async (data, requester) => {
    if (!requester || typeof data?.shipUuid !== "string" || !data.shipUuid) return;
    const doc = await fromUuid(data.shipUuid);
    const ship = doc?.actor ?? doc;
    if (ship?.type !== "ship") return;
    if (!_canAccessVessel(doc, ship, requester)) {
      return console.warn("Warhammer DBC | Посадка (офицер) отклонена: нет видимости/доступа к кораблю.");
    }
    const before = Array.isArray(ship.system.officers) ? ship.system.officers : [];
    const patched = _applyValidatedSeatPatch(before, data.officers, requester);
    if (!patched) return console.warn("Warhammer DBC | Посадка (офицер) отклонена.");
    await ship.update({ "system.officers": patched });
  });

  registerGmRequestHandler("sectorFleet", async (data, requester) => {
    if (!requester) return;
    // Игрок прокладывает курс / выводит свой корабль на орбиту — пишет ГМ.
    await handleSectorFleetSocket(data, requester);
  });

  registerGmRequestHandler("cogitatorDiary", async (data, requester) => {
    if (!requester || typeof data?.journalId !== "string" || !data.journalId) return;
    const journalId = data.journalId;
    await _enqueueDiaryWrite(journalId, async () => {
      // Игрок ведёт запись на странице-дневнике когитатора — пишет ГМ (сериализовано по journalId).
      const j = game.journal.get(journalId);
      const cog = j?.getFlag("warhammer-dbc", "cogitator");
      if (!j || !cog) return;
      if (!requester.isGM && !j.testUserPermission(requester, "OBSERVER")) return;
      const pages = foundry.utils.deepClone(cog.pages || []);
      const page = pages.find(p => p.id === data.pageId);
      if (!page || !page.input) return;
      const op = String(data.op || "note");
      if (op === "log-add") {
        const text = String(data.text ?? "").trim().slice(0, 4000);
        if (!text) return;
        const ts = Date.now();
        const dNow = new Date(ts);
        const p2 = n => String(n).padStart(2, "0");
        const entry = {
          id: `${ts.toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
          ts,
          stamp: `${p2(dNow.getDate())}.${p2(dNow.getMonth() + 1)} ${p2(dNow.getHours())}:${p2(dNow.getMinutes())}`,
          authorId: requester.id,
          author: requester.name || "Оператор",
          text
        };
        if (page.inputShared) {
          page.logEntries = [entry, ...(Array.isArray(page.logEntries) ? page.logEntries : [])].slice(0, 300);
        } else {
          page.userLogs ||= {};
          const prev = Array.isArray(page.userLogs[requester.id]) ? page.userLogs[requester.id] : [];
          page.userLogs[requester.id] = [entry, ...prev].slice(0, 300);
        }
      } else if (op === "log-del") {
        const eid = String(data.entryId || "");
        if (!eid) return;
        const isCogOwner = requester.isGM || cog.ownerUserId === requester.id;
        if (page.inputShared) {
          const list = Array.isArray(page.logEntries) ? page.logEntries : [];
          const hit = list.find(e => e?.id === eid);
          if (!hit || (!isCogOwner && hit.authorId !== requester.id)) return;
          page.logEntries = list.filter(e => e?.id !== eid);
        } else {
          page.userLogs ||= {};
          const prev = Array.isArray(page.userLogs[requester.id]) ? page.userLogs[requester.id] : [];
          page.userLogs[requester.id] = prev.filter(e => e?.id !== eid);
        }
      } else {
        const text = String(data.text ?? "").slice(0, 20000);
        if (page.inputShared) page.inputText = text;
        else { (page.entries ||= {})[requester.id] = text; }   // всегда под id отправителя
      }
      await j.update({ "flags.warhammer-dbc.cogitator.pages": pages });
    });
  });

  registerGmRequestHandler("cogitatorHackUnlock", async (data, requester) => {
    if (!requester || typeof data?.journalId !== "string" || !data.journalId || typeof data?.pageId !== "string") return;
    const journalId = data.journalId;
    await _enqueueDiaryWrite(journalId, async () => {
      const j = game.journal.get(journalId);
      const cog = j?.getFlag("warhammer-dbc", "cogitator");
      if (!j || !cog || cog.hackable === false) return;
      if (!requester.isGM && !j.testUserPermission(requester, "OBSERVER")) return;
      if (!(cog.pages || []).some(p => p.id === data.pageId)) return;
      const hacked = Array.isArray(cog.hackedPages) ? [...cog.hackedPages] : [];
      if (!hacked.includes(data.pageId)) {
        hacked.push(data.pageId);
        await j.update({ "flags.warhammer-dbc.cogitator.hackedPages": hacked });
      }
    });
  });

  registerGmRequestHandler("cogitatorAction", async (data, requester) => {
    if (!requester || typeof data?.journalId !== "string" || !data.journalId || typeof data?.actionId !== "string") return;
    const journalId = data.journalId;
    await _enqueueDiaryWrite(journalId, async () => {
      const j = game.journal.get(journalId);
      const cog = j?.getFlag("warhammer-dbc", "cogitator");
      if (!j || !cog) return;
      if (!requester.isGM && !j.testUserPermission(requester, "OBSERVER")) return;
      const pages = foundry.utils.deepClone(cog.pages || []);
      const page = pages.find(p => p.id === data.pageId);
      const act = (page?.actions || []).find(a => a.id === data.actionId);
      if (!page || !act) return;
      const hacked = Array.isArray(cog.hackedPages) && cog.hackedPages.includes(page.id);
      if (act.locked && !requester.isGM && !hacked) return;
      if (act.type === "clue") {
        act.claimed = true;
      } else {
        act.state = !act.state;
        if (act.type === "sceneDoors") {
          const sc = game.scenes?.active || canvas?.scene;
          const doorWalls = (sc?.walls || []).filter(w => Number(w.door) > 0);
          if (doorWalls.length) {
            const ds = act.state ? (CONST.WALL_DOOR_STATES?.OPEN ?? 1) : (CONST.WALL_DOOR_STATES?.CLOSED ?? 0);
            await sc.updateEmbeddedDocuments("Wall", doorWalls.map(w => ({ _id: w.id, ds })));
          }
        }
      }
      await j.update({ "flags.warhammer-dbc.cogitator.pages": pages });
    });
  });

  registerGmRequestHandler("whCyberItemPatch", async (data, requester) => {
    if (!requester || typeof data?.actorUuid !== "string" || typeof data?.itemId !== "string") return;
    const doc = await fromUuid(data.actorUuid);
    const actor = doc?.actor ?? doc;
    const token = doc?.documentName === "Token" ? doc : (actor?.token ?? null);
    const item = actor?.items?.get?.(data.itemId);
    if (!actor || !item) return;
    const scene = resolveAuthorizedScene(token, requester);
    const res = validateCyberItemPatch(
      { userId: requester.id, patch: data.patch },
      { users: game.users, actor, item, token, combat: game.combat, scene }
    );
    if (!res.ok) {
      return console.warn(`Warhammer DBC | whCyberItemPatch отклонён (${requester.name}): ${res.reason}`);
    }
    await item.update(res.patch);
  });
});

// Инвалидация кэша посадки экипажа только при изменении самой техники или её токенов.
Hooks.on("createActor", (a) => { if (a?.type === "vehicle") _invalidateVehicleCrewIndex(); });
Hooks.on("deleteActor", (a) => { if (a?.type === "vehicle") _invalidateVehicleCrewIndex(); });
Hooks.on("createToken", (t) => { if (t?.actor?.type === "vehicle") _invalidateVehicleCrewIndex(); });
Hooks.on("updateToken", (t, ch) => { if (t?.actor?.type === "vehicle" && ch && "actorLink" in ch) _invalidateVehicleCrewIndex(); });
Hooks.on("deleteToken", (t) => { if (t?.actor?.type === "vehicle") _invalidateVehicleCrewIndex(); });
Hooks.on("canvasReady", () => _invalidateVehicleCrewIndex());

const _refreshVehiclesForCrew = (actor) => {
  if (!actor || !globalThis.game?.ready) return;
  const vehicles = _vehiclesForCrewActor(actor);
  if (!vehicles) return;
  for (const veh of vehicles) _reprepareVehicle(veh);
};

// Когда обновляется водитель/пилот (или его броня/импланты/эффекты), пересчитываем технику (O(1) по индексу).
Hooks.on("updateActor", (actor, changes) => {
  if (!actor || !globalThis.game?.ready) return;
  if (actor.type === "vehicle") {
    if (!changes || changes.system?.stations !== undefined) _invalidateVehicleCrewIndex();
    return;
  }
  _refreshVehiclesForCrew(actor);
});
Hooks.on("createItem", (item) => _refreshVehiclesForCrew(item?.parent));
Hooks.on("updateItem", (item) => _refreshVehiclesForCrew(item?.parent));
Hooks.on("deleteItem", (item) => _refreshVehiclesForCrew(item?.parent));
Hooks.on("createActiveEffect", (ef) => _refreshVehiclesForCrew(ef?.parent));
Hooks.on("updateActiveEffect", (ef) => _refreshVehiclesForCrew(ef?.parent));
Hooks.on("deleteActiveEffect", (ef) => _refreshVehiclesForCrew(ef?.parent));
