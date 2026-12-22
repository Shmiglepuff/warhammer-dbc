import { flushTalentHookQueue } from "../../helpers/talent-queue.mjs";

// Запоминаем только записи текущего клиента на этом персонаже. Снимок всего
// листа поверх живого документа мог бы затереть параллельную правку другого игрока.
export function watchRegistration(actor) {
  const sources = new Map(), changed = new Map(), added = new Set(), removed = new Set();
  const hooks = [];
  const record = (event, fn) => hooks.push([event, Hooks.on(event, fn)]);
  const own = (doc, user) => user === game.user.id && (doc === actor || doc.parent === actor);
  const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const read = foundry.utils.getProperty;
  function track(doc, changes, options, user) {
    if (!own(doc, user) || added.has(doc.id)) return;
    const before = sources.get(doc.id);
    if (!before) return;
    const paths = changed.get(doc.id) || new Map();
    for (const raw of Object.keys(foundry.utils.flattenObject(changes))) {
      if (!/^(system|flags|name|img|prototypeToken)(\.|$)/.test(raw)) continue;
      const path = raw.replace(".-=", ".");
      paths.set(path, foundry.utils.deepClone(read(doc._source, path)));
    }
    changed.set(doc.id, paths);
  }
  sources.set(actor.id, actor.toObject());
  for (const it of actor.items) sources.set(it.id, it.toObject());
  record("updateActor", track);
  record("updateItem", track);
  record("createItem", (it, opt, user) => { if (own(it, user)) added.add(it.id); });
  record("deleteItem", (it, opt, user) => {
    if (own(it, user) && !added.delete(it.id) && sources.has(it.id)) removed.add(it.id);
  });
  const stop = () => { for (const [event, id] of hooks.splice(0)) Hooks.off(event, id); };
  return {
    stop,
    async undo() {
      await flushTalentHookQueue(actor);
      stop();
      const drop = [...added].filter(id => actor.items.has(id));
      if (drop.length) await actor.deleteEmbeddedDocuments("Item", drop);
      const lost = [...removed].filter(id => !actor.items.has(id)).map(id => sources.get(id));
      if (lost.length) await actor.createEmbeddedDocuments("Item", lost, { keepId: true, renderSheet: false });
      await flushTalentHookQueue(actor);
      for (const [id, paths] of changed) {
        const doc = id === actor.id ? actor : actor.items.get(id);
        if (!doc) continue;
        const patch = {};
        for (const [key, ours] of paths) {
          const old = read(sources.get(id), key);
          if (!equal(read(doc._source, key), ours) || equal(old, ours)) continue;
          if (old === undefined) patch[key.replace(/\.([^.]+)$/, ".-=$1")] = null;
          else patch[key] = old;
        }
        if (Object.keys(patch).length) await doc.update(patch);
      }
    }
  };
}
