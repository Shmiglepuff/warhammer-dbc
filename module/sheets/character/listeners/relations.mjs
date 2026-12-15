// module/sheets/character/listeners/relations.mjs
// Слушатели вкладки «СВЯЗИ» листа персонажа: просмотр досье, фильтры, граф, добавление/редактирование связей и drag-drop актёра.

import {
  clampAffinity,
  affinityToTrust
} from "../../../constants/relations.mjs";
import {
  loadRelationsRegistry,
  upsertRelationLink,
  deleteRelationLink,
  setKnownNpc
} from "../../../apps/relations/store.mjs";

const _openRelDialog = (fn, ...args) =>
  import("../../../apps/relations/dialogs.mjs").then(m => m[fn](...args));
const _openRelGraph = (opts) =>
  import("../../../apps/relations-graph.mjs").then(m => m.openRelationsGraph(opts));

async function _resolveDroppedActor(data) {
  if (!data || typeof data !== "object") return null;
  if (data.type === "Actor" && typeof globalThis.Actor?.fromDropData === "function") {
    try {
      const a = await globalThis.Actor.fromDropData(data);
      if (a) return a;
    } catch { /* fallback below */ }
  }
  if (data.uuid && typeof globalThis.fromUuid === "function") {
    try {
      const doc = await globalThis.fromUuid(data.uuid);
      return doc?.actor ?? doc ?? null;
    } catch { /* ignore */ }
  }
  return null;
}

/** Обработка перетаскивания Актёра на вкладку «СВЯЗИ» (создаёт связь с перетащенным персонажем/НПС). */
export async function handleRelationsActorDrop(sheet, event, data) {
  const actor = sheet?.actor;
  if (!actor || actor.type !== "character") return false;
  const target = event?.target instanceof Element ? event.target : null;
  const onRelationsZone = Boolean(
    target?.closest?.("[data-relations-drop], .rel-tab, .sheet-tabs a.rel-open-graph, .sheet-tabs a[data-tab='relations']")
    || sheet._legacyTabs?.primary === "relations"
  );
  if (!onRelationsZone) return false;
  const dropped = await _resolveDroppedActor(data);
  if (!dropped || dropped.id === actor.id) return true;
  if (!["character", "daemon", "demonPrince"].includes(dropped.type)) return true;
  await _openRelDialog("openRelationLinkDialog", { fromActorId: actor.id, toActorId: dropped.id });
  return true;
}

/** Просмотровые слушатели вкладки «СВЯЗИ» (доступны и наблюдателям, и владельцам). */
export function bindRelationsUI(html) {
  const root = html?.[0] ?? html;
  if (!root || typeof root.querySelectorAll !== "function") return;

  // Фильтр по типу связи (клиентский — без перерисовки всего листа)
  root.querySelectorAll(".rel-flt[data-rel-filter]").forEach(btn => {
    if (btn.dataset.whBound) return;
    btn.dataset.whBound = "1";
    btn.addEventListener("click", ev => {
      ev.preventDefault();
      const key = btn.dataset.relFilter || "all";
      this._relKindFilter = key;
      root.querySelectorAll(".rel-flt[data-rel-filter]").forEach(b =>
        b.classList.toggle("is-on", b.dataset.relFilter === key)
      );
      root.querySelectorAll(".rel-card[data-kind]").forEach(card =>
        card.classList.toggle("is-filtered-out", key !== "all" && card.dataset.kind !== key)
      );
    });
  });

  // Открыть лист (если есть права / ГМ) или безопасное досье НПС (если игрок без прав на статы)
  root.querySelectorAll(".rel-card-open[data-rel-open]").forEach(btn => {
    if (btn.dataset.whBound) return;
    btn.dataset.whBound = "1";
    btn.addEventListener("click", ev => {
      ev.preventDefault();
      const oid = btn.dataset.relOpen || "";
      if (!oid) return;
      const canSheet = btn.dataset.canSheet === "1";
      const targetActor = canSheet ? globalThis.game?.actors?.get?.(oid) : null;
      if (targetActor?.sheet) {
        targetActor.sheet.render(true);
      } else {
        _openRelDialog("openNpcDossierDialog", oid, {
          onOpenGraph: (id) => _openRelGraph({ focusActorId: id })
        });
      }
    });
  });

  // Открыть интерактивный граф связей (весь граф с фокусом на персонаже или конкретной связи)
  root.querySelectorAll("[data-rel-act='graph']").forEach(btn => {
    if (btn.dataset.whBound) return;
    btn.dataset.whBound = "1";
    btn.addEventListener("click", ev => {
      ev.preventDefault();
      _openRelGraph({ focusActorId: this.actor.id });
    });
  });

  root.querySelectorAll("[data-rel-act='graph-edge']").forEach(btn => {
    if (btn.dataset.whBound) return;
    btn.dataset.whBound = "1";
    btn.addEventListener("click", ev => {
      ev.preventDefault();
      _openRelGraph({ focusActorId: this.actor.id, selectedEdgeId: btn.dataset.linkId || "" });
    });
  });
}

/** Редактирующие слушатели вкладки «СВЯЗИ» (добавление, редактирование, доверие, удаление, допуск НПС ГМом). */
export function bindRelations(html) {
  const root = html?.[0] ?? html;
  if (!root || typeof root.querySelectorAll !== "function") return;

  root.querySelectorAll("[data-rel-act='add']").forEach(btn => {
    if (btn.dataset.whBound) return;
    btn.dataset.whBound = "1";
    btn.addEventListener("click", ev => {
      ev.preventDefault();
      const isPersonalFilter = String(this._relKindFilter || "").startsWith("p:");
      _openRelDialog("openRelationLinkDialog", {
        fromActorId: this.actor.id,
        ...(isPersonalFilter ? { bondScope: "personal" } : {})
      });
    });
  });

  root.querySelectorAll("[data-rel-act='add-personal']").forEach(btn => {
    if (btn.dataset.whBound) return;
    btn.dataset.whBound = "1";
    btn.addEventListener("click", ev => {
      ev.preventDefault();
      _openRelDialog("openRelationLinkDialog", { fromActorId: this.actor.id, bondScope: "personal" });
    });
  });

  root.querySelectorAll("[data-rel-act='edit']").forEach(btn => {
    if (btn.dataset.whBound) return;
    btn.dataset.whBound = "1";
    btn.addEventListener("click", ev => {
      ev.preventDefault();
      const lid = btn.dataset.linkId || "";
      const reg = loadRelationsRegistry();
      const link = reg.links.find(l => l.id === lid);
      if (link) _openRelDialog("openRelationLinkDialog", { fromActorId: this.actor.id, link });
    });
  });

  root.querySelectorAll("[data-rel-act='npc-quick-vis']").forEach(btn => {
    if (btn.dataset.whBound) return;
    btn.dataset.whBound = "1";
    btn.addEventListener("click", async ev => {
      ev.preventDefault();
      if (!globalThis.game?.user?.isGM) return;
      const oid = btn.dataset.otherId || "";
      if (!oid) return;
      const reg = loadRelationsRegistry();
      const prev = reg.knownNpcs[oid] || null;
      const target = globalThis.game?.actors?.get?.(oid) || null;
      const nextScope = prev?.scope === "all" ? "none" : "all";
      const ok = await setKnownNpc({
        ...(prev || {}),
        actorId: oid,
        name: target?.name || prev?.name || "",
        scope: nextScope
      });
      if (ok) {
        ui.notifications?.info(
          nextScope === "all"
            ? `НПС «${target?.name || prev?.name || ""}» открыт всем игрокам.`
            : `НПС «${target?.name || prev?.name || ""}» скрыт от игроков.`
        );
      }
    });
  });

  root.querySelectorAll("[data-rel-act='del']").forEach(btn => {
    if (btn.dataset.whBound) return;
    btn.dataset.whBound = "1";
    btn.addEventListener("click", async ev => {
      ev.preventDefault();
      const lid = btn.dataset.linkId || "";
      if (!lid) return;
      const ok = await foundry.applications.api.DialogV2.confirm({
        classes: ["warhammer-dbc"],
        window: { title: "Удалить связь?" },
        content: "<p>Удалить эту связь из досье и графа связей?</p>",
        rejectClose: false
      });
      if (ok) await deleteRelationLink(lid);
    });
  });

  // Быстрый клик по пипсу шкалы доверия (−3…+3)
  root.querySelectorAll(".rel-tpip[data-rel-trust]").forEach(btn => {
    if (btn.dataset.whBound) return;
    btn.dataset.whBound = "1";
    btn.addEventListener("click", async ev => {
      ev.preventDefault();
      if (btn.disabled) return;
      const lid = btn.dataset.linkId || "";
      const val = Number(btn.dataset.relTrust) || 0;
      const reg = loadRelationsRegistry();
      const link = reg.links.find(l => l.id === lid);
      if (!link || link.trust === val) return;
      await upsertRelationLink({ ...link, trust: val });
    });
  });

  // Быстрый шаг личного отношения (−100…+100) на карточке личной связи
  root.querySelectorAll(".rel-tpip[data-rel-aff-step]").forEach(btn => {
    if (btn.dataset.whBound) return;
    btn.dataset.whBound = "1";
    btn.addEventListener("click", async ev => {
      ev.preventDefault();
      if (btn.disabled) return;
      const lid = btn.dataset.linkId || "";
      const delta = Number(btn.dataset.relAffStep) || 0;
      const reg = loadRelationsRegistry();
      const link = reg.links.find(l => l.id === lid);
      if (!link || link.bondScope !== "personal") return;
      const aff = clampAffinity((link.affinity || 0) + delta);
      await upsertRelationLink({ ...link, bondScope: "personal", affinity: aff, trust: affinityToTrust(aff) });
    });
  });

  // Пульт ГМа «Знакомые НПС»
  root.querySelectorAll("[data-rel-act='known-mgr']").forEach(btn => {
    if (btn.dataset.whBound) return;
    btn.dataset.whBound = "1";
    btn.addEventListener("click", ev => {
      ev.preventDefault();
      _openRelDialog("openKnownNpcsManager", { focusPcId: this.actor.hasPlayerOwner ? this.actor.id : "" });
    });
  });

  root.querySelectorAll("[data-rel-act='known-self']").forEach(btn => {
    if (btn.dataset.whBound) return;
    btn.dataset.whBound = "1";
    btn.addEventListener("click", ev => {
      ev.preventDefault();
      _openRelDialog("openKnownNpcsManager", { focusNpcId: this.actor.id });
    });
  });

  // Быстрый переключатель допуска прямо в листе НПС (ГМ)
  root.querySelectorAll("[data-rel-self-scope]").forEach(btn => {
    if (btn.dataset.whBound) return;
    btn.dataset.whBound = "1";
    btn.addEventListener("click", async ev => {
      ev.preventDefault();
      const scope = btn.dataset.relSelfScope || "none";
      if (scope === "selected") {
        _openRelDialog("openKnownNpcsManager", { focusNpcId: this.actor.id });
        return;
      }
      const reg = loadRelationsRegistry();
      const prev = reg.knownNpcs[this.actor.id] || {};
      const ok = await setKnownNpc({
        ...prev,
        actorId: this.actor.id,
        name: this.actor.name,
        scope
      });
      if (ok) {
        ui.notifications?.info(scope === "all"
          ? `НПС «${this.actor.name}» теперь знаком всем игрокам.`
          : `НПС «${this.actor.name}» скрыт от игроков.`);
      }
    });
  });
}
