// module/helpers/talent-queue.mjs
// Очередь сериализации асинхронных правок актора от хуков талантов (Psy Rating / Sound Constitution),
// чтобы массовое создание предметов (мастер создания / элитка) не устраивало гонок обновлений.

const _actorQueues = new Map();

export function enqueueTalentHook(actorKey, task) {
  const prev = _actorQueues.get(actorKey) || Promise.resolve();
  const next = prev.catch(() => {}).then(task);
  const tracked = next.finally(() => {
    if (_actorQueues.get(actorKey) === tracked) _actorQueues.delete(actorKey);
  });
  _actorQueues.set(actorKey, tracked);
  return tracked;
}

export async function flushTalentHookQueue(actor) {
  const key = actor?.uuid || actor?.id;
  if (!key) return;
  while (_actorQueues.has(key)) {
    const cur = _actorQueues.get(key);
    try { await cur; } catch { /* логируется внутри хука */ }
    if (_actorQueues.get(key) === cur) break;
  }
}
