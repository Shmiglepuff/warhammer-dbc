// module/sheets/ship/officers-drop.mjs — офицерский ростер, drag-and-drop посадка и резолв характеристик офицеров.
import { sendGmRequest } from "../../helpers/socket-auth.mjs";
import { RE_APOTHECARY_POST } from "../../helpers/ship-apothecarion.mjs";

/**
 * Найти характеристику подходящего офицера по регулярному выражению должности.
 * @param {Actor} actor - корабль
 * @param {RegExp|null} postRe - регекс для поиска по o.title
 * @param {string|string[]} charKey - ключ(и) характеристики в system.characteristics (напр. "bs" или ["int", "per"])
 * @param {{ fallback?: number, preferRe?: RegExp|null }} [opts]
 * @returns {{ value: number, name: string, title: string, actor: Actor|null }}
 */
export function resolveOfficerStat(actor, postRe, charKey, { fallback = 35, preferRe = null } = {}) {
  let found = { value: fallback, name: "", title: "", actor: null };
  if (!actor || !postRe) return found;
  const keys = Array.isArray(charKey) ? charKey : [charKey];
  for (const o of (actor.system?.officers || [])) {
    if (!o.uuid || !postRe.test(o.title || "")) continue;
    let doc = null;
    try { doc = fromUuidSync(o.uuid); } catch (e) {}
    const off = doc?.actor ?? doc;
    const ch = off?.system?.characteristics;
    if (!ch) continue;
    let val = null;
    for (const k of keys) {
      if (ch[k]?.total != null) { val = ch[k].total; break; }
    }
    if (val != null) {
      found = { value: val, name: off.name, title: o.title || "", actor: off };
      if (!preferRe || preferRe.test(o.title || "")) break;
    } else if (!preferRe) {
      found = { value: fallback, name: off.name, title: o.title || "", actor: off };
      break;
    }
  }
  return found;
}

export const ShipOfficersMixin = {
  async _persistOfficers(officers) {
    if (this.actor.isOwner) { await this.actor.update({ "system.officers": officers }); return true; }
    const gm = game.users.activeGM;
    if (!gm) { ui.notifications.warn("Нужен активный ГМ, чтобы занять должность на чужом корабле."); return false; }
    return sendGmRequest("shipOfficers", { shipUuid: this.actor.uuid, officers });
  },

  async _onDropActor(event, data) {
    const uuid = data.uuid
      || (data.type === "Actor" && data.id ? `Actor.${data.id}` : null)
      || (data.type === "Token" && data.sceneId && data.tokenId ? `Scene.${data.sceneId}.Token.${data.tokenId}` : null);
    if (!uuid) return false;
    let doc = null; try { doc = await fromUuid(uuid); } catch (e) {}
    const actor = doc?.actor ?? doc;
    if (!actor || actor.id === this.actor.id) return false;
    if (!this.actor.isOwner && !actor.isOwner) {
      ui.notifications.warn("На чужой корабль можно посадить только своего персонажа."); return false;
    }
    const officers = foundry.utils.deepClone(this.actor.system.officers || []);
    if (!officers.length) { ui.notifications.warn("Сначала создайте должности (вкладка «Экипаж» → «Добавить должность»)."); return false; }
    const seatEl = event.target?.closest?.("[data-officer-id]");
    let target = seatEl ? officers.find(o => o.id === seatEl.dataset.officerId) : null;
    // Один персонаж может занимать несколько постов — прежние НЕ освобождаем.
    // Ищем свободное место, но если целевое уже занято этим же — просто выходим.
    if (!target) target = officers.find(o => !o.uuid);
    if (!target) { ui.notifications.warn("Все должности заняты — добавьте новую или освободите одну."); return false; }
    if (target.uuid === uuid) { ui.notifications.info(`${actor.name} уже на этой должности.`); return false; }
    target.uuid = uuid; target.name = actor.name; target.img = actor.img;
    const ok = await this._persistOfficers(officers);
    if (ok && this.actor.isOwner && RE_APOTHECARY_POST.test(String(target.title || ""))) {
      await this.actor.update({ "system.apothecarion.chiefUuid": uuid });
    }
    if (ok) ui.notifications.info(`${actor.name} — ${target.title} на «${this.actor.name}».`);
    return ok;
  }
};

/** Слушатели офицеров, доступные всем (открыть лист, освободить своё место). */
export function bindOfficerPublicListeners(sheet, html) {
  html.find(".ship-officer-open").on("click", async ev => {
    const uuid = ev.currentTarget.closest("[data-uuid]")?.dataset.uuid;
    if (!uuid) return;
    const doc = await fromUuid(uuid);
    (doc?.actor ?? doc)?.sheet?.render(true);
  });
  html.find(".ship-officer-clear").on("click", async ev => {
    const id = ev.currentTarget.closest("[data-officer-id]")?.dataset.officerId;
    const officers = foundry.utils.deepClone(sheet.actor.system.officers || []);
    const o = officers.find(x => x.id === id);
    if (!o) return;
    if (!sheet.actor.isOwner) {
      const occ = o.uuid ? await fromUuid(o.uuid) : null;
      const occActor = occ?.actor ?? occ;
      if (!occActor?.isOwner) return ui.notifications.warn("Освободить можно только своё место.");
    }
    const prevUuid = o.uuid;
    const wasApo = RE_APOTHECARY_POST.test(String(o.title || ""));
    o.uuid = ""; o.name = ""; o.img = "";
    await sheet._persistOfficers(officers);
    if (sheet.actor.isOwner && wasApo && prevUuid && sheet.actor.system?.apothecarion?.chiefUuid === prevUuid) {
      await sheet.actor.update({ "system.apothecarion.chiefUuid": "" });
    }
  });
}

/** Слушатели редактирования должностей и перестановки перетаскиванием. */
export function bindOfficerEditListeners(sheet, html) {
  // Запрещаем всплытие change у несвязанного селекта должности (submitOnChange).
  html.find(".ship-officer-select").on("change", ev => ev.stopPropagation());

  // Добавить должность (из списка или свою).
  html.find(".ship-officer-add").on("click", async () => {
    const title = html.find(".ship-officer-select").val() || "Офицер";
    const officers = foundry.utils.deepClone(sheet.actor.system.officers || []);
    officers.push({ id: foundry.utils.randomID(), title, uuid: "", name: "", img: "" });
    await sheet.actor.update({ "system.officers": officers });
  });
  html.find(".ship-officer-title").on("change", async ev => {
    ev.stopPropagation();
    const id = ev.currentTarget.closest("[data-officer-id]")?.dataset.officerId;
    const officers = foundry.utils.deepClone(sheet.actor.system.officers || []);
    const o = officers.find(x => x.id === id);
    if (o) { o.title = ev.currentTarget.value; await sheet.actor.update({ "system.officers": officers }); }
  });
  html.find(".ship-officer-remove").on("click", async ev => {
    const id = ev.currentTarget.closest("[data-officer-id]")?.dataset.officerId;
    const removed = (sheet.actor.system.officers || []).find(o => o.id === id);
    const officers = (sheet.actor.system.officers || []).filter(o => o.id !== id);
    const upd = { "system.officers": officers };
    if (removed && RE_APOTHECARY_POST.test(String(removed.title || "")) && removed.uuid
        && sheet.actor.system?.apothecarion?.chiefUuid === removed.uuid) {
      upd["system.apothecarion.chiefUuid"] = "";
    }
    await sheet.actor.update(upd);
  });

  // Перестановка должностей перетаскиванием (за «ручку»).
  let dragOfficer = null;
  html.find(".ship-officer-grip").on("dragstart", ev => {
    dragOfficer = ev.currentTarget.closest("[data-officer-id]")?.dataset.officerId;
    const dt = ev.originalEvent?.dataTransfer ?? ev.dataTransfer;
    if (dt) { dt.effectAllowed = "move"; dt.setData("text/plain", "wh-officer-reorder"); }
  });
  html.find(".ship-officer-grip").on("dragend", () => {
    dragOfficer = null;
    html.find(".ship-officer-row").removeClass("wh-drag-over");
  });
  html.find(".ship-officer-row").on("dragover", ev => {
    if (!dragOfficer) return;               // не наша перестановка — не мешаем посадке
    ev.preventDefault();
    const dt = ev.originalEvent?.dataTransfer ?? ev.dataTransfer;
    if (dt) dt.dropEffect = "move";
  });
  html.find(".ship-officer-row").on("dragenter", ev => {
    if (dragOfficer) ev.currentTarget.classList.add("wh-drag-over");
  });
  html.find(".ship-officer-row").on("dragleave", ev => {
    ev.currentTarget.classList.remove("wh-drag-over");
  });
  html.find(".ship-officer-row").on("drop", async ev => {
    if (!dragOfficer) return;               // дроп актора — пусть обработает посадка
    ev.preventDefault(); ev.stopPropagation();
    const overId = ev.currentTarget.dataset.officerId;
    const dragId = dragOfficer; dragOfficer = null;
    if (!overId || dragId === overId) return;
    const officers = foundry.utils.deepClone(sheet.actor.system.officers || []);
    const from = officers.findIndex(o => o.id === dragId);
    const to   = officers.findIndex(o => o.id === overId);
    if (from < 0 || to < 0) return;
    const [moved] = officers.splice(from, 1);
    officers.splice(to, 0, moved);
    await sheet.actor.update({ "system.officers": officers });
  });
}
