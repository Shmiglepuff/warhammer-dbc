// module/boot/vehicle-seats.mjs — выделено из warhammer-dbc.mjs (рефакторинг 2026-10-26)
import { handleSectorFleetSocket } from "../apps/sector-drawer.mjs";
import { installGmRelay, registerGmRequestHandler } from "../helpers/socket-auth.mjs";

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

// Проверка и сборка безопасного патча посадочных мест:
// • next — массив объектов без null/примитивов;
// • точное совпадение множества уникальных id с before (места не добавляются и не удаляются);
// • при изменении uuid запрашивающий игрок владеет и прежним, и новым персонажем;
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

  const resolveOwned = (u) => {
    if (!u) return { ok: true, actor: null };
    try {
      const d = fromUuidSync(u);
      const a = d?.actor ?? d;
      if (!a) return { ok: false, actor: null };
      const ok = requester.isGM || !!a.testUserPermission?.(requester, "OWNER");
      return { ok, actor: a };
    } catch {
      return { ok: false, actor: null };
    }
  };

  const patched = foundry.utils.deepClone(before);
  for (const seat of patched) {
    const oldU = typeof seat.uuid === "string" ? seat.uuid : "";
    const newU = nextUuidById.get(seat.id) ?? "";
    if (oldU === newU) continue;
    const oldCheck = resolveOwned(oldU);
    const newCheck = resolveOwned(newU);
    if (!oldCheck.ok || !newCheck.ok) return null;
    seat.uuid = newU;
    if ("name" in seat) seat.name = newCheck.actor?.name || "";
    if ("img" in seat) seat.img = newCheck.actor?.img || "";
  }
  return patched;
}

Hooks.once("ready", () => {
  installGmRelay();

  registerGmRequestHandler("vehicleStations", async (data, requester) => {
    if (!requester || typeof data?.vehicleUuid !== "string" || !data.vehicleUuid) return;
    const doc = await fromUuid(data.vehicleUuid);
    const veh = doc?.actor ?? doc;
    if (veh?.type !== "vehicle") return;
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
      const text = String(data.text ?? "").slice(0, 20000);
      if (page.inputShared) page.inputText = text;
      else { (page.entries ||= {})[requester.id] = text; }   // всегда под id отправителя
      await j.update({ "flags.warhammer-dbc.cogitator.pages": pages });
    });
  });
});
