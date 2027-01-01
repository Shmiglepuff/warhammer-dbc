// module/helpers/batch-update.mjs
// Единый батчинг обновлений акторов и токенов для сокращения RTT по сети / Radmin VPN:
//  • связанные мировые акторы (≥2) обновляются одним `Actor.updateDocuments(...)` (1 запись в БД + 1 broadcast);
//  • несвязанные токен-акторы обновляются параллельно через `Promise.all` (1 сетевой RTT вместо N);
//  • повторные патчи к одному актору автоматически склеиваются в один объект.

function _isWorldActor(actor) {
  if (!actor || !actor.id || actor.isToken) return false;
  const gActors = globalThis.game?.actors;
  return typeof gActors?.get === "function" && gActors.get(actor.id) === actor;
}

/**
 * Пакетно обновляет список `{ actor, patch }`.
 * Возвращает массив обновлённых акторов (совместимо с моками тестов без `Actor.updateDocuments`).
 */
export async function batchUpdateActors(entries = [], options = undefined) {
  if (!Array.isArray(entries) || !entries.length) return [];

  // Дедупликация и склейка нескольких патчей одного актора
  const merged = new Map();
  for (const item of entries) {
    const actor = item?.actor;
    const patch = item?.patch;
    if (!actor || !patch || typeof patch !== "object") continue;
    const keys = Object.keys(patch);
    if (!keys.length) continue;
    const prev = merged.get(actor);
    if (prev) Object.assign(prev, patch);
    else merged.set(actor, { ...patch });
  }
  if (!merged.size) return [];

  const worldBatch = [];
  const worldActors = [];
  const otherEntries = [];
  const canWorldBatch = typeof globalThis.Actor?.updateDocuments === "function";

  for (const [actor, patch] of merged.entries()) {
    if (canWorldBatch && _isWorldActor(actor)) {
      worldBatch.push({ _id: actor.id, ...patch });
      worldActors.push(actor);
    } else if (typeof actor.update === "function") {
      otherEntries.push([actor, patch]);
    }
  }

  const tasks = [];
  const okActors = [];

  if (worldBatch.length >= 2) {
    tasks.push(
      globalThis.Actor.updateDocuments(worldBatch, options).then((res) => {
        if (Array.isArray(res)) okActors.push(...worldActors);
      })
    );
  } else if (worldBatch.length === 1) {
    const [a] = worldActors;
    const { _id, ...patch } = worldBatch[0];
    if (typeof a.update === "function") {
      tasks.push(a.update(patch, options).then((u) => {
        if (u !== null && (u || !a._source)) okActors.push(a);
      }));
    }
  }

  for (const [actor, patch] of otherEntries) {
    tasks.push(
      actor.update(patch, options).then((u) => {
        if (u !== null && (u || !actor._source)) okActors.push(actor);
      })
    );
  }

  await Promise.all(tasks);
  return okActors;
}

/**
 * Пакетно обновляет список `{ tokenDoc, patch }` на сцене(ах) через `scene.updateEmbeddedDocuments("Token", ...)`.
 */
export async function batchUpdateTokens(entries = [], options = undefined) {
  if (!Array.isArray(entries) || !entries.length) return 0;
  const byScene = new Map();
  const fallback = [];

  for (const item of entries) {
    const doc = item?.tokenDoc?.document ?? item?.tokenDoc;
    const patch = item?.patch;
    if (!doc || !patch || !Object.keys(patch).length) continue;
    const scene = doc.parent;
    if (doc.id && scene && typeof scene.updateEmbeddedDocuments === "function") {
      let map = byScene.get(scene);
      if (!map) { map = new Map(); byScene.set(scene, map); }
      const prev = map.get(doc.id);
      if (prev) Object.assign(prev, patch);
      else map.set(doc.id, { _id: doc.id, ...patch });
    } else if (typeof doc.update === "function") {
      fallback.push([doc, patch]);
    }
  }

  const tasks = [];
  let count = 0;
  for (const [scene, map] of byScene.entries()) {
    const list = [...map.values()];
    count += list.length;
    tasks.push(scene.updateEmbeddedDocuments("Token", list, options));
  }
  for (const [doc, patch] of fallback) {
    count++;
    tasks.push(doc.update(patch, options));
  }
  await Promise.all(tasks);
  return count;
}
