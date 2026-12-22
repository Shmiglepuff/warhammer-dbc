// Сериализация локальных действий. Для нескольких владельцев дополнительно
// резервируем очередь на общем документе, не передавая операции между клиентами.
const turns = new WeakMap();
const NS = "warhammer-dbc";

export function inDocumentTurn(doc, action) {
  const prior = turns.get(doc) || Promise.resolve();
  const task = prior.catch(() => {}).then(action);
  turns.set(doc, task);
  return task.finally(() => {
    if (turns.get(doc) === task) turns.delete(doc);
  });
}

export function inOwnerTurn(actor, channel, action) {
  return inDocumentTurn(actor, async () => {
    const game = globalThis.game;
    if (!game?.users?.some?.(u => u.active && u.id !== game.user.id &&
      (u.isGM || actor.testUserPermission?.(u, "OWNER")))) return action();
    const id = foundry.utils.randomID();
    const key = "turns." + channel;
    const path = "flags." + NS + "." + key + ".";
    const now = () => game.time?.serverTime ?? Date.now();
    const entries = () => Object.entries(actor.getFlag(NS, key) || {});
    const live = () => entries().filter(([, t]) => t?.expires > now());
    const set = ticket => actor.update({ [path + id]: { ticket, expires: now() + 90000 } }, { render: false });
    // Два этапа алгоритма пекарни. Участник с нулевым номером ещё выбирает билет.
    // Дождаться подтверждения от сервера перед чтением общей очереди.
    try {
      await set(0);
      const ticket = 1 + Math.max(0, ...live().map(([, t]) => Number(t.ticket) || 0));
      await set(ticket);
      const stop = now() + 12000;
      for (;;) {
        const queue = live();
        if (!queue.some(([k, t]) => k === id && t.ticket === ticket) || now() >= stop) {
          throw Error("Операция с персонажем занята. Повторите после завершения действия другого владельца.");
        }
        if (!queue.some(([k, t]) => t.ticket < ticket || (t.ticket === ticket && k < id))) break;
        await new Promise(resolve => setTimeout(resolve, 55));
      }
      return await action();
    } finally {
      const cleanup = Object.fromEntries(entries().filter(([k, t]) => k === id || t?.expires <= now())
        .map(([k]) => [path + "-=" + k, null]));
      if (Object.keys(cleanup).length) await actor.update(cleanup, { render: false }).catch(err => console.warn("DBC | очередь", err));
    }
  });
}
