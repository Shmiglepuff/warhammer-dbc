// module/seed/world-sync/runner.mjs
// Применение плана синхронизации в Foundry runtime (один актёр и весь мир + непривязанные токены).

import { esc } from "../../helpers/html.mjs";
import { loadCanonicalCatalog, clearCanonicalCatalogCache } from "./catalog.mjs";
import { planActorSync } from "./plan.mjs";

// Вето preCreate/Update/Delete в Foundry может вернуть пустой или
// неполный список документов без исключения. Такую операцию нужно повторить.
function checkBatch(result, expected, operation) {
  if (result === null || result === false || (Array.isArray(result) && result.length !== expected.length)) {
    throw Error(`${operation}: обработано ${result?.length ?? 0} из ${expected.length} предметов.`);
  }
}

export async function syncActorFromLibraries(actor, {
  catalog = null,
  syncItems = true,
  syncElites = true,
  dryRun = false,
  notify = false
} = {}) {
  if (!actor) return { changed: false, stats: null };
  if (!actor.isOwner && !globalThis.game?.user?.isGM) {
    if (notify) globalThis.ui?.notifications?.warn("Недостаточно прав для обновления этого актёра.");
    return { changed: false, stats: null };
  }

  const cat = catalog || await loadCanonicalCatalog();
  const plan = planActorSync(actor, cat, { syncItems, syncElites });
  const hasActorPatch = Object.keys(plan.actorPatch).length > 0;
  const changed = hasActorPatch
    || plan.itemUpdates.length > 0
    || plan.itemCreates.length > 0
    || plan.itemDeletes.length > 0;

  if (!dryRun && changed) {
    const opts = { whWorldSync: true };
    const before = actor._source ?? actor;
    const restore = Object.fromEntries(Object.keys(plan.actorPatch).map(k => [
      k, structuredClone(k.split(".").reduce((o, key) => o?.[key], before))
    ]));
    const priorItems = plan.itemUpdates.map(({ _id }) => actor.items?.get?.(_id)?.toObject?.()).filter(Boolean);
    let wroteActor = false;
    try {
      if (hasActorPatch) {
        const updated = await actor.update(plan.actorPatch, opts);
        if (updated === null || (!updated && actor._source)) throw Error("Обновление персонажа отменено.");
        wroteActor = true;
      }
      if (plan.itemUpdates.length) {
        const updated = await actor.updateEmbeddedDocuments("Item", plan.itemUpdates, opts);
        checkBatch(updated, plan.itemUpdates, "Обновление");
      }
    } catch (error) {
      // Метка и дельта ран образуют одну операцию. Вернуть только затронутые
      // поля и документы, прежде чем следующий план снова вычислит дельту.
      const errors = [error];
      if (wroteActor) {
        try {
          const restored = await actor.update(restore, opts);
          if (restored === null || (!restored && actor._source)) throw Error("Откат изменений персонажа отменён.", { cause: error });
        } catch (e) { errors.push(e); }
      }
      const changedItems = priorItems.filter(o => {
        const current = actor.items.get(o._id)?.toObject?.();
        return current && JSON.stringify(current) !== JSON.stringify(o);
      });
      if (changedItems.length) {
        try {
          const restored = await actor.updateEmbeddedDocuments("Item", changedItems, opts);
          checkBatch(restored, changedItems, "Откат изменений");
        } catch (e) { errors.push(e); }
      }
      if (errors.length > 1) throw new AggregateError(errors, "Не удалось полностью отменить синхронизацию.", { cause: error });
      throw error;
    }
    // Маркер ран уже согласован с актёром. При частичном отказе новый план
    // добавит только недостающие черты и не начислит раны второй раз.
    if (plan.itemCreates.length) {
      const created = await actor.createEmbeddedDocuments("Item", plan.itemCreates, opts);
      checkBatch(created, plan.itemCreates, "Создание");
    }
    if (plan.itemDeletes.length) {
      const deleted = await actor.deleteEmbeddedDocuments("Item", plan.itemDeletes, opts);
      checkBatch(deleted, plan.itemDeletes, "Удаление");
    }
  }

  if (notify) {
    if (!changed) {
      globalThis.ui?.notifications?.info(`${actor.name}: все предметы и элитки уже актуальны.`);
    } else {
      const s = plan.stats;
      const parts = [];
      if (s.itemsUpdated) parts.push(`предметов: ${s.itemsUpdated}`);
      if (s.elitesSynced) parts.push(`элиток: ${s.elitesSynced}`);
      if (s.eliteTraitsAdded) parts.push(`новых черт: ${s.eliteTraitsAdded}`);
      if (s.eliteTraitsUpdated) parts.push(`обновл. черт: ${s.eliteTraitsUpdated}`);
      if (s.eliteTraitsRemoved) parts.push(`снято устар. черт: ${s.eliteTraitsRemoved}`);
      globalThis.ui?.notifications?.info(`${actor.name} ${dryRun ? "требует обновления" : "обновлён"} (${parts.join(", ") || "данные синхронизированы"}).`);
    }
  }

  return { changed, ...plan };
}

let _worldSyncBusy = false;

export async function syncWorldActors({
  includeTokens = true,
  onlyIds = null,
  syncItems = true,
  syncElites = true,
  dryRun = false,
  quiet = false,
  postReport = true,
  reason = "manual",
  fromVersion = "",
  toVersion = ""
} = {}) {
  const g = globalThis.game;
  if (!g?.user?.isGM) {
    if (reason === "manual" && !quiet) {
      globalThis.ui?.notifications?.warn("Синхронизацию актёров мира может запускать только ГМ.");
    }
    return { actorsChecked: 0, actorsUpdated: 0, tokensUpdated: 0, itemsUpdated: 0, elitesSynced: 0, errors: 0 };
  }
  const activeGM = g.users?.activeGM;
  if (activeGM && activeGM !== g.user && activeGM.id !== g.user.id) {
    if (!quiet) {
      globalThis.ui?.notifications?.warn(
        `Синхронизацию актёров должен выполнять активный ГМ (${activeGM.name || activeGM.id}), чтобы избежать гонки записей.`
      );
    }
    return { actorsChecked: 0, actorsUpdated: 0, tokensUpdated: 0, itemsUpdated: 0, elitesSynced: 0, errors: 0, skippedNonActiveGM: true };
  }
  if (_worldSyncBusy) return { actorsChecked: 0, actorsUpdated: 0, tokensUpdated: 0, itemsUpdated: 0, elitesSynced: 0, errors: 0, busy: true };

  _worldSyncBusy = true;
  const t0 = performance.now();
  const report = {
    actorsChecked: 0,
    actorsUpdated: 0,
    tokensUpdated: 0,
    itemsUpdated: 0,
    itemsRenamed: 0,
    elitesSynced: 0,
    eliteTraitsAdded: 0,
    eliteTraitsUpdated: 0,
    eliteTraitsRemoved: 0,
    errors: 0,
    failedIds: [],
    details: []
  };

  try {
    const filter = Array.isArray(onlyIds) ? new Set(onlyIds) : null;
    const catalog = await loadCanonicalCatalog();

    // 1. Все актёры мира (персонажи, техника, корабли, демоны, орды).
    const worldActors = [...(g.actors?.values?.() ?? g.actors ?? [])];
    for (const actor of worldActors) {
      const key = actor.uuid || `Actor.${actor.id}`;
      if (filter && !filter.has(key)) continue;
      report.actorsChecked++;
      try {
        const res = await syncActorFromLibraries(actor, { catalog, syncItems, syncElites, dryRun, notify: false });
        if (res.changed) {
          report.actorsUpdated++;
          report.itemsUpdated += res.stats.itemsUpdated;
          report.itemsRenamed += res.stats.itemsRenamed;
          report.elitesSynced += res.stats.elitesSynced;
          report.eliteTraitsAdded += res.stats.eliteTraitsAdded;
          report.eliteTraitsUpdated += res.stats.eliteTraitsUpdated;
          report.eliteTraitsRemoved += res.stats.eliteTraitsRemoved;
          report.details.push({ name: actor.name, kind: "actor", stats: res.stats });
        }
      } catch (err) {
        report.errors++;
        report.failedIds.push(key);
        console.error(`Warhammer DBC | Ошибка синхронизации актёра «${actor?.name}»:`, err);
      }
      if (report.actorsChecked % 16 === 0) await new Promise(r => setTimeout(r, 0));
    }

    // 2. Непривязанные (unlinked) синтетические токены на сценах.
    if (includeTokens) {
      for (const scene of (g.scenes?.values?.() ?? g.scenes ?? [])) {
        for (const tok of (scene.tokens?.values?.() ?? scene.tokens ?? [])) {
          if (tok.actorLink) continue;
          const key = tok.uuid || `Scene.${scene.id}.Token.${tok.id}`;
          if (filter && !filter.has(key)) continue;
          try {
            if (!tok.actor) continue;
            report.actorsChecked++;
            const res = await syncActorFromLibraries(tok.actor, { catalog, syncItems, syncElites, dryRun, notify: false });
            if (res.changed) {
              report.tokensUpdated++;
              report.itemsUpdated += res.stats.itemsUpdated;
              report.itemsRenamed += res.stats.itemsRenamed;
              report.elitesSynced += res.stats.elitesSynced;
              report.eliteTraitsAdded += res.stats.eliteTraitsAdded;
              report.eliteTraitsUpdated += res.stats.eliteTraitsUpdated;
              report.eliteTraitsRemoved += res.stats.eliteTraitsRemoved;
              report.details.push({ name: `${tok.name || tok.actor.name} (${scene.name})`, kind: "token", stats: res.stats });
            }
          } catch (err) {
            report.errors++;
            report.failedIds.push(key);
            console.error(`Warhammer DBC | Ошибка синхронизации токена «${tok?.name}»:`, err);
          }
        }
        await new Promise(r => setTimeout(r, 0));
      }
    }

    const ms = Math.round(performance.now() - t0);
    const totalTouched = report.actorsUpdated + report.tokensUpdated;
    console.log(
      `Warhammer DBC | Синхронизация актёров (${reason}): проверено ${report.actorsChecked}, ` +
      `обновлено актёров=${report.actorsUpdated}, токенов=${report.tokensUpdated}, ` +
      `предметов=${report.itemsUpdated}, элиток=${report.elitesSynced} (${ms} мс).`
    );

    if (!quiet) {
      if (report.errors > 0) {
        globalThis.ui?.notifications?.warn?.(`Warhammer DBC: ошибок синхронизации: ${report.errors}, обработано с изменениями: ${totalTouched}.`);
      } else if (dryRun) {
        globalThis.ui?.notifications?.info?.(`Warhammer DBC: предварительный расчёт. Требуют обновления: ${totalTouched}.`);
      } else if (totalTouched === 0) {
        if (reason === "manual") {
          globalThis.ui?.notifications?.info("Warhammer DBC: все персонажи и элитки уже актуальны.");
        }
      } else {
        const verStr = toVersion ? ` (v${toVersion})` : "";
        globalThis.ui?.notifications?.info(
          `Warhammer DBC${verStr}: обновлено актёров: ${report.actorsUpdated}` +
          (report.tokensUpdated ? `, токенов: ${report.tokensUpdated}` : "") +
          ` · предметов: ${report.itemsUpdated}` +
          (report.elitesSynced ? ` · элиток: ${report.elitesSynced}` : "") + "."
        );
      }
    }

    // Краткая сводка в чат шёпотом ГМу, если были реальные изменения.
    if (postReport && !dryRun && totalTouched > 0 && globalThis.ChatMessage?.create) {
      const gmIds = [...(g.users?.values?.() ?? [])].filter(u => u.isGM).map(u => u.id);
      const rows = report.details.slice(0, 20).map(d => {
        const s = d.stats;
        const bits = [];
        if (s.itemsUpdated) bits.push(`предм. ${s.itemsUpdated}`);
        if (s.elitesSynced) bits.push(`элиток ${s.elitesSynced}`);
        if (s.eliteTraitsAdded) bits.push(`+${s.eliteTraitsAdded} черт`);
        if (s.eliteTraitsUpdated) bits.push(`~${s.eliteTraitsUpdated} черт`);
        if (s.eliteTraitsRemoved) bits.push(`−${s.eliteTraitsRemoved} устар.`);
        return `<li><b>${esc(d.name)}</b>: ${esc(bits.join(", ") || "обновлено")}</li>`;
      }).join("");
      const more = report.details.length > 20 ? `<div style="opacity:.75;font-size:11px">…и ещё ${report.details.length - 20}</div>` : "";
      const head = reason === "upgrade"
        ? `Автообновление мира → v${esc(toVersion || g.system?.version || "")}`
        : "Синхронизация актёров с библиотеками";
      const sub = fromVersion && toVersion ? `Версия системы: v${esc(fromVersion)} → v${esc(toVersion)}. ` : "";
      await globalThis.ChatMessage.create({
        whisper: gmIds,
        content: `<div class="wh-roll-result"><div class="roll-header">${head}</div>
          <div class="roll-threshold" style="font-size:12px">${sub}Обновлено актёров: <b>${report.actorsUpdated}</b>${report.tokensUpdated ? `, токенов: <b>${report.tokensUpdated}</b>` : ""} · предметов: <b>${report.itemsUpdated}</b>${report.elitesSynced ? ` · элиток: <b>${report.elitesSynced}</b>` : ""}. Состояние игроков (надетое, патроны, качество, опыт, свои предметы) сохранено.</div>
          <ul style="margin:6px 0 0 16px;padding:0;font-size:12px">${rows}</ul>${more}</div>`
      });
    }
  } finally {
    _worldSyncBusy = false;
    clearCanonicalCatalogCache();
  }

  return report;
}
