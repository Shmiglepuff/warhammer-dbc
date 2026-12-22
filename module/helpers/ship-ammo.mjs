// Резервируем боезапас до публикации атаки. Очередь общая для обеих труб,
// подтверждение записывается вместе с количеством в том же Item.
import { sendGmRequest } from "./socket-auth.mjs";

const NS = "warhammer-dbc";
const pending = new Map();

export async function reserveTorpedoesAsGM(item, { count, request }) {
  if (item?.type !== "torpedo" || !Number.isSafeInteger(count) || count < 1 || !request) return false;
  const key = item.uuid;
  const commit = async () => {
    const current = item.parent?.items?.get(item.id);
    if (!current) return false;
    const receipts = current.getFlag(NS, "launchReceipts") || [];
    if (receipts.includes(request)) return true;
    const stock = Number(current.system.quantity);
    if (!Number.isFinite(stock) || stock < count) return false;
    await current.update({
      "system.quantity": stock - count,
      "flags.warhammer-dbc.launchReceipts": [...receipts.slice(-15), request]
    });
    return current.getFlag(NS, "launchReceipts")?.includes(request);
  };
  const task = (pending.get(key) || Promise.resolve()).then(commit, commit);
  pending.set(key, task);
  try { return await task; }
  finally { if (pending.get(key) === task) pending.delete(key); }
}

export async function reserveTorpedoes(item, count) {
  const request = foundry.utils.randomID();
  const data = { itemUuid: item.uuid, count, request };
  const gm = game.users?.activeGM;
  if (!gm || gm.id === game.user.id) return reserveTorpedoesAsGM(item, data);
  if (!await sendGmRequest("whShipLaunch", data)) return false;
  const until = Date.now() + 8000;
  while (Date.now() < until) {
    if (item.getFlag(NS, "launchReceipts")?.includes(request)) return true;
    if (item.system.quantity < count) return false;
    await new Promise(resolve => setTimeout(resolve, 75));
  }
  return false;
}
