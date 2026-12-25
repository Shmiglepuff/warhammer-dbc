// Сначала применяем изменения бойцов. Состояние отряда и расход когезии
// фиксируем только после подтверждения всех записей Foundry.
import { CONDITIONS_DEF } from "../constants/conditions.mjs";
import {
  buildSoloPassiveActiveEffect, buildSquadAbilityActiveEffect, getActorSquadModeSummary
} from "../constants/squad-mode.mjs";
import { NS } from "../helpers/html.mjs";

export class SquadSyncError extends Error {}

function desiredEffects(actor, state) {
  const view = getActorSquadModeSummary(actor, state);
  if (!view.inSquad) return [];
  if (view.mode === "solo") return [buildSoloPassiveActiveEffect(state.faction)].filter(Boolean);
  const abilities = [view.activeAbility];
  if (view.sustainedAbility?.id !== view.activeAbility?.id) abilities.push(view.sustainedAbility);
  return abilities.filter(Boolean).map(ab => buildSquadAbilityActiveEffect(ab, {
    squadName: state.name, factionKey: state.faction
  }));
}

const idOf = ef => ef.id || ef._id;
const managed = actor => Array.from(actor.effects?.contents ?? actor.effects ?? [])
  .filter(ef => idOf(ef) && ef.flags?.[NS]?.squadModeManaged === true);

function sameEffect(ef, data) {
  if (ef.disabled || ef.name !== data.name || ef.origin !== data.origin) return false;
  const flags = ef.flags[NS];
  return Object.entries(data.flags[NS]).every(([k, v]) => JSON.stringify(flags[k]) === JSON.stringify(v))
    && ef.changes?.length === data.changes.length
    && data.changes.every((ch, i) => {
      const current = ef.changes[i];
      return current.key === ch.key && current.mode === ch.mode && current.value === ch.value;
    });
}

async function remove(actor, ids) {
  if (!ids.length) return;
  await actor.deleteEmbeddedDocuments("ActiveEffect", ids);
  if (managed(actor).some(ef => ids.includes(idOf(ef)))) throw Error("Снятие эффекта отменено");
}

async function replaceEffects(actor, state, undo) {
  const obsolete = managed(actor);
  const create = desiredEffects(actor, state).filter(data => {
    const ix = obsolete.findIndex(ef => sameEffect(ef, data));
    if (ix === -1) return true;
    obsolete.splice(ix, 1);
    return false;
  });
  if (create.length) {
    const made = await actor.createEmbeddedDocuments("ActiveEffect", create);
    const ids = (made ?? []).map(idOf);
    if (ids.length) undo.push(() => remove(actor, ids));
    if (ids.length !== create.length) throw Error("Создание эффекта отменено");
  }
  if (obsolete.length) {
    const previous = obsolete.map(ef => ef.toObject?.() ?? { ...ef, _id: idOf(ef) });
    undo.push(async () => {
      const existing = new Set(managed(actor).map(idOf));
      const missing = previous.filter(ef => !existing.has(ef._id));
      if (!missing.length) return;
      const restored = await actor.createEmbeddedDocuments("ActiveEffect", missing, { keepId: true });
      if (restored?.length !== missing.length) throw Error("Восстановление эффекта отменено");
    });
    await remove(actor, obsolete.map(idOf));
  }
  return { removed: obsolete.length, created: create.length };
}

async function clearConditions(actor, keys, undo) {
  const before = {}, patch = {};
  const conditions = actor.system?.conditions;
  for (const key of keys) {
    for (const field of [key, CONDITIONS_DEF[key]?.levelField]) {
      if (!field || !conditions?.[field]) continue;
      const path = "system.conditions." + field;
      before[path] = conditions[field];
      patch[path] = field === key ? false : 0;
    }
  }
  if (!Object.keys(patch).length) return;
  const write = async data => {
    const doc = await actor.update(data);
    if (doc === null || (!doc && actor._source)) throw Error("Обновление состояния бойца отменено");
  };
  await write(patch);
  undo.push(() => write(before));
}

// В журнал попадают только изменённые этой операцией поля и эффекты.
// Отдельно сообщаем об отказе Foundry восстановить прежние данные.
export async function applySquadChanges(actors, state, { clears = [], commit } = {}) {
  const undo = [], results = [];
  try {
    for (const actor of actors) {
      results.push(await replaceEffects(actor, state, undo));
      if (clears.length) await clearConditions(actor, clears, undo);
    }
    if (commit) await commit(state);
    return results;
  } catch (error) {
    const failures = [];
    for (const revert of undo.reverse()) {
      try { await revert(); } catch (err) { failures.push(err); }
    }
    if (failures.length) throw new SquadSyncError("Не удалось полностью восстановить отряд. Проверьте эффекты бойцов.", {
      cause: new AggregateError([error, ...failures])
    });
    throw new SquadSyncError("Изменения отряда отменены. Когезия сохранена.", { cause: error });
  }
}
