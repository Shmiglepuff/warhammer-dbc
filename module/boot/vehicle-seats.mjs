// module/boot/vehicle-seats.mjs — выделено из warhammer-dbc.mjs (рефакторинг 2026-10-26)
import { handleSectorFleetSocket } from "../apps/sector-drawer.mjs";

// ── Сокет: посадка игрока в чужую технику через активного ГМа ─────────────────
// Игрок не может обновлять актора-технику, которым не владеет. Клиент игрока
// шлёт запрос, активный ГМ применяет его — но только если игрок сажает/высаживает
// персонажа, которым владеет, и не добавляет/не удаляет сами места.

Hooks.once("ready", () => {
  // Проверка: набор мест не изменён, а любое изменение занятости касается
  // только персонажа, которым владеет запросивший игрок.
  const _validSeatChange = (before, next, requester) => {
    const ids = arr => arr.map(s => s.id).sort().join(",");
    if (ids(before) !== ids(next)) return false;
    const byId = new Map(before.map(s => [s.id, s]));
    const owns = (u) => {
      if (!u) return true;
      try { const d = fromUuidSync(u); const a = d?.actor ?? d; return !!a?.testUserPermission(requester, "OWNER"); }
      catch (e) { return false; }
    };
    for (const s of next) {
      const oldU = (byId.get(s.id)?.uuid) || "", newU = s.uuid || "";
      if (oldU === newU) continue;
      if (!owns(oldU) || !owns(newU)) return false;
    }
    return true;
  };

  game.socket.on("system.warhammer-dbc", async (data) => {
    try {
      if (game.user !== game.users.activeGM) return;      // применяет ровно один ГМ
      const requester = game.users.get(data?.userId);
      if (!requester) return;

      if (data.action === "vehicleStations") {
        const veh = (await fromUuid(data.vehicleUuid))?.actor ?? await fromUuid(data.vehicleUuid);
        if (veh?.type !== "vehicle") return;
        const before = Array.isArray(veh.system.stations) ? veh.system.stations : [];
        const next   = Array.isArray(data.stations) ? data.stations : [];
        if (!_validSeatChange(before, next, requester))
          return console.warn("Warhammer DBC | Посадка (техника) отклонена.");
        await veh.update({ "system.stations": next });
      }
      else if (data.action === "shipOfficers") {
        const ship = (await fromUuid(data.shipUuid))?.actor ?? await fromUuid(data.shipUuid);
        if (ship?.type !== "ship") return;
        const before = Array.isArray(ship.system.officers) ? ship.system.officers : [];
        const next   = Array.isArray(data.officers) ? data.officers : [];
        if (!_validSeatChange(before, next, requester))
          return console.warn("Warhammer DBC | Посадка (офицер) отклонена.");
        await ship.update({ "system.officers": next });
      }
      else if (data.action === "sectorFleet") {
        // Игрок прокладывает курс / выводит свой корабль на орбиту — пишет ГМ.
        await handleSectorFleetSocket(data, requester);
      }
      else if (data.action === "cogitatorDiary") {
        // Игрок ведёт запись на странице-дневнике когитатора — пишет ГМ.
        const j = game.journal.get(data.journalId);
        const cog = j?.getFlag("warhammer-dbc", "cogitator");
        if (!j || !cog) return;
        if (!j.testUserPermission(requester, "OBSERVER")) return;   // нужен доступ к когитатору
        const pages = foundry.utils.deepClone(cog.pages || []);
        const page  = pages.find(p => p.id === data.pageId);
        if (!page || !page.input) return;
        const text = String(data.text ?? "").slice(0, 20000);
        if (data.shared) page.inputText = text;
        else { (page.entries ||= {})[requester.id] = text; }        // всегда под id отправителя
        await j.update({ "flags.warhammer-dbc.cogitator.pages": pages });
      }
    } catch (e) { console.warn("Warhammer DBC | seat socket:", e); }
  });
});
