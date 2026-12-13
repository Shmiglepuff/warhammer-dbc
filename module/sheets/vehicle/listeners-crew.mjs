// module/sheets/vehicle/listeners-crew.mjs
// Посадка и управление местами экипажа на листе техники (включая drag-drop от игроков-не-владельцев).
import { sendGmRequest } from "../../helpers/socket-auth.mjs";

const _migratedCrewActors = new WeakSet();

/** Сохранить массив мест напрямую (владелец) или через аутентифицированный GM-релей. */
export async function persistVehicleStations(actor, stations) {
  if (actor.isOwner) {
    await actor.update({ "system.stations": stations });
    return true;
  }
  const gm = game.users.activeGM;
  if (!gm) {
    ui.notifications.warn("Нужен активный ГМ на сессии, чтобы занять место в чужой технике.");
    return false;
  }
  return sendGmRequest("vehicleStations", {
    vehicleUuid: actor.uuid,
    stations
  });
}

/** Перетаскивание актора или токена на лист → посадка на станцию. */
export async function handleDropActor(sheet, event, data) {
  const uuid = data.uuid
    || (data.type === "Actor" && data.id ? `Actor.${data.id}` : null)
    || (data.type === "Token" && data.sceneId && data.tokenId ? `Scene.${data.sceneId}.Token.${data.tokenId}` : null);
  if (!uuid) return false;

  let doc = null;
  try { doc = await fromUuid(uuid); } catch { doc = null; }
  const occActor = doc?.actor ?? doc;
  if (!occActor || occActor.id === sheet.actor.id) return false;

  if (!sheet.actor.isOwner && !occActor.isOwner) {
    ui.notifications.warn("В чужую технику можно посадить только своего персонажа.");
    return false;
  }

  const stations = foundry.utils.deepClone(sheet.actor.system.stations || []);
  if (!stations.length) {
    ui.notifications.warn("В машине ещё нет мест — их создаёт владелец техники/ГМ (вкладка «Экипаж»).");
    return false;
  }

  const seatEl = event.target?.closest?.("[data-station-id]");
  let target = seatEl ? stations.find(s => s.id === seatEl.dataset.stationId) : null;
  if (!target) target = stations.find(s => !s.uuid);
  if (!target) {
    ui.notifications.warn("Все места заняты — добавьте новое место или освободите одно.");
    return false;
  }

  for (const s of stations) {
    if (s.uuid === uuid) { s.uuid = ""; s.name = ""; s.img = ""; }
  }

  target.uuid = uuid;
  target.name = occActor.name;
  target.img = occActor.img;
  const ok = await persistVehicleStations(sheet.actor, stations);
  if (ok) ui.notifications.info(`${occActor.name} занял место в «${sheet.actor.name}».`);
  return ok;
}

/** Разовая миграция старого ростера system.crew → system.stations. */
export async function migrateLegacyCrew(actor) {
  const old = actor.system.crew;
  if (!Array.isArray(old) || !old.length) return false;
  if ((actor.system.stations || []).length) return false;
  const stations = old.map(c => ({
    id: foundry.utils.randomID(),
    role: c.role || "passenger",
    uuid: c.uuid || "",
    name: c.name || "",
    img: c.img || ""
  }));
  await actor.update({ "system.stations": stations, "system.crew": [] });
  return true;
}

/** Привязка слушателей вкладки «Экипаж» (открытие/высадка доступны и игроку-не-владельцу). */
export function bindVehicleCrewListeners(sheet, html, { isEditable = false } = {}) {
  const actor = sheet.actor;

  html.find(".veh-station-open").on("click", async ev => {
    const uuid = ev.currentTarget.closest("[data-uuid]")?.dataset.uuid;
    if (!uuid) return;
    const doc = await fromUuid(uuid);
    (doc?.actor ?? doc)?.sheet?.render(true);
  });

  html.find(".veh-station-clear").on("click", async ev => {
    const id = ev.currentTarget.closest("[data-station-id]")?.dataset.stationId;
    const stations = foundry.utils.deepClone(actor.system.stations || []);
    const s = stations.find(x => x.id === id);
    if (!s) return;
    if (!actor.isOwner) {
      const occ = s.uuid ? await fromUuid(s.uuid) : null;
      const occActor = occ?.actor ?? occ;
      if (!occActor?.isOwner) return ui.notifications.warn("Освободить можно только своё место.");
    }
    s.uuid = "";
    s.name = "";
    s.img = "";
    await persistVehicleStations(actor, stations);
  });

  if (!isEditable) return;

  if (!_migratedCrewActors.has(actor) && Array.isArray(actor.system.crew) && actor.system.crew.length && !(actor.system.stations || []).length) {
    _migratedCrewActors.add(actor);
    migrateLegacyCrew(actor).catch(err => {
      _migratedCrewActors.delete(actor);
      console.error("warhammer-dbc | vehicle legacy crew migration:", err);
    });
  }

  html.find(".veh-add-role, .veh-add-count").on("change", ev => ev.stopPropagation());
  html.find(".veh-add-stations").on("click", async () => {
    const role = html.find(".veh-add-role").val() || "gunner";
    const count = Math.max(1, Math.min(20, parseInt(html.find(".veh-add-count").val()) || 1));
    const stations = foundry.utils.deepClone(actor.system.stations || []);
    for (let i = 0; i < count; i++) {
      stations.push({ id: foundry.utils.randomID(), role, uuid: "", name: "", img: "" });
    }
    await actor.update({ "system.stations": stations });
  });

  html.find(".veh-station-remove").on("click", async ev => {
    const id = ev.currentTarget.closest("[data-station-id]")?.dataset.stationId;
    const stations = (actor.system.stations || []).filter(s => s.id !== id);
    const upd = actor.items
      .filter(i => i.type === "weapon" && i.system.vehicleMount?.stationId === id)
      .map(i => ({ _id: i.id, "system.vehicleMount.stationId": "" }));
    await actor.update({ "system.stations": stations });
    if (upd.length) await actor.updateEmbeddedDocuments("Item", upd);
  });
}
