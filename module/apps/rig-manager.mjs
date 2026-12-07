// ════════════════════════════════════════════════════════════════════════
//  Разгрузка — окно размещения предметов по слотам (Warhammer DBC).
//  Слотовая модель: разгрузки (gear с isRig) дают именованные слоты фикс-
//  размера; предмет кладётся в слот, если помещается по размеру. Рюкзаки —
//  контейнеры (любой предмет, доставание = полное действие). Размещение
//  хранится на акторе во флаге warhammer-dbc.stowage = { itemId: location }.
// ════════════════════════════════════════════════════════════════════════

import { STOWABLE_TYPES, itemSizeStr, fits, expandSlots, isContainerRig, RIG_COMFORT_HINT } from "../constants/rig.mjs";
import { ITEM_TYPES } from "../constants/items.mjs";
import { WhAppBase } from "../sheets/v2/legacy-app.mjs";

const NS = "warhammer-dbc";
const FLAG = "stowage";
const _rigWinId = (actor) => "wh-rig-" + String(actor?.uuid || actor?.id || "").replace(/[^A-Za-z0-9_-]/g, "-");
const _canEditActor = (actor) => !!(actor && (game.user?.isGM || actor.isOwner));

function _resolveActor(actorUuid, actorId) {
  if (actorUuid && typeof fromUuidSync === "function") {
    try {
      const doc = fromUuidSync(actorUuid);
      if (doc) return doc.actor ?? doc;
      if (actorUuid.includes(".Token.")) return null;
    } catch (e) { /* игнорируем некорректный uuid */ }
  }
  return game.actors?.get(actorId) ?? null;
}

function _rigIdOfLoc(loc) {
  if (typeof loc !== "string" || !loc) return "";
  if (loc.startsWith("bp:")) return loc.slice(3);
  return loc.split(":")[0] || "";
}

/** Проверяет, создаст ли помещение `itemId` в `targetLoc` цикл вложения разгрузок (A → B → A или A → A). */
export function wouldCreateCycle(itemId, targetLoc, stow = {}) {
  if (!itemId || !targetLoc) return false;
  let curRigId = _rigIdOfLoc(targetLoc);
  const visited = new Set([itemId]);
  while (curRigId) {
    if (visited.has(curRigId)) return true;
    visited.add(curRigId);
    curRigId = _rigIdOfLoc(stow[curRigId]);
  }
  return false;
}

export class RigManager extends WhAppBase {
  static get defaultOptions() {
    return foundry.utils.mergeObject(super.defaultOptions, {
      classes: ["warhammer-dbc", "wh-holo", "wh-rig"],
      template: "systems/warhammer-dbc/templates/apps/rig-manager.hbs",
      width: 640, height: 720, resizable: true,
      scrollY: [".wh-rig-scroll"]
    });
  }
  constructor(actor, options = {}) {
    super(foundry.utils.mergeObject({ id: _rigWinId(actor) }, options, { inplace: false }));
    this.actorId = actor.id;
    this.actorUuid = actor.uuid || (actor.id ? `Actor.${actor.id}` : "");
    this._hookIds = [];
  }
  get actor() { return _resolveActor(this.actorUuid, this.actorId); }
  get title() { return `Разгрузка — ${this.actor?.name || ""}`; }

  async _onFirstRender(context, options) {
    if (super._onFirstRender) await super._onFirstRender(context, options);
    const sameActor = (a) => {
      if (!a) return false;
      return this.actorUuid ? (a.uuid === this.actorUuid) : (a.id === this.actorId);
    };
    const refresh = foundry.utils.debounce(() => this.rendered && this.render(false), 120);
    for (const h of ["createItem", "updateItem", "deleteItem"]) {
      this._hookIds.push([h, Hooks.on(h, (item) => { if (sameActor(item?.parent)) refresh(); })]);
    }
    this._hookIds.push(["updateActor", Hooks.on("updateActor", (a) => { if (sameActor(a)) refresh(); })]);
  }

  _onClose(options) {
    for (const [h, id] of this._hookIds || []) Hooks.off(h, id);
    this._hookIds = [];
    if (super._onClose) super._onClose(options);
  }

  // ВАЖНО: update() рекурсивно МЕРЖИТ объекты флага, поэтому удаление ключа —
  // только через синтаксис `-=`, иначе «убрать из слота» не работает.
  async _assign(itemId, location) {
    const actor = this.actor;
    if (!_canEditActor(actor) || !itemId || !location) return;
    const item = actor.items?.get(itemId);
    if (!item) return;
    const stow = actor.getFlag(NS, FLAG) || {};
    if (wouldCreateCycle(itemId, location, stow)) {
      ui.notifications?.warn("Нельзя поместить разгрузку внутрь самой себя или создать циклическое вложение.");
      return;
    }
    await actor.update({ [`flags.${NS}.${FLAG}.${itemId}`]: location });
    if (this.rendered) this.render(false);
  }
  async _unassign(itemId) {
    const actor = this.actor;
    if (!_canEditActor(actor) || !itemId) return;
    await actor.update({ [`flags.${NS}.${FLAG}.-=${itemId}`]: null });
    if (this.rendered) this.render(false);
  }
  async _clearSlot(slotId) {
    const actor = this.actor;
    if (!_canEditActor(actor) || !slotId) return;
    const stow = actor.getFlag(NS, FLAG) || {};
    const upd = {};
    for (const [iid, loc] of Object.entries(stow)) if (loc === slotId) upd[`flags.${NS}.${FLAG}.-=${iid}`] = null;
    if (Object.keys(upd).length) {
      await actor.update(upd);
      if (this.rendered) this.render(false);
    }
  }

  getData() {
    const actor = this.actor;
    if (!actor) return { missing: true };
    const stow = actor.getFlag(NS, FLAG) || {};
    const items = actor.items;

    const stowable = items.filter(i => STOWABLE_TYPES.includes(i.type));
    const rigs = items.filter(i => i.type === "gear" && i.system?.isRig);

    // Первый проход: собираем все валидные слоты/контейнеры и реально занятые предметы,
    // чтобы исчезнувшие слоты или дубликаты в одном слоте возвращались в «Не размещено».
    const locOf = (id) => stow[id];
    const validLocs = new Set();
    const claimedItemIds = new Set();
    const rigSlotsMap = new Map();
    const slotOccupant = new Map();
    const containerItems = new Map();

    for (const rig of rigs) {
      if (isContainerRig(rig)) {
        const loc = `bp:${rig.id}`;
        validLocs.add(loc);
        const inBp = stowable.filter(i => i.id !== rig.id && locOf(i.id) === loc && !wouldCreateCycle(i.id, loc, stow));
        containerItems.set(rig.id, inBp);
        for (const i of inBp) claimedItemIds.add(i.id);
      } else {
        const expanded = expandSlots(rig);
        rigSlotsMap.set(rig.id, expanded);
        for (const sl of expanded) {
          validLocs.add(sl.id);
          const occ = stowable.find(i => i.id !== rig.id && !claimedItemIds.has(i.id) && locOf(i.id) === sl.id && !wouldCreateCycle(i.id, sl.id, stow));
          if (occ) {
            slotOccupant.set(sl.id, occ);
            claimedItemIds.add(occ.id);
          }
        }
      }
    }

    const isAssigned = (item) => {
      const loc = locOf(item.id);
      return Boolean(loc && validLocs.has(loc) && claimedItemIds.has(item.id));
    };

    const wt = (i) => Number(i.system?.weight) || 0;
    const wsum = (arr) => Math.round(arr.reduce((a, i) => a + wt(i), 0) * 100) / 100;

    const rigViews = rigs.map(rig => {
      const comfort = rig.system?.rig?.comfort || "normal";
      const comfortHint = RIG_COMFORT_HINT[comfort] || "";
      const canQuickDraw = comfort === "normal";        // неудобные не дают Quick Draw
      const backSlot = !!rig.system?.rig?.backSlot;
      if (isContainerRig(rig)) {
        const loc = `bp:${rig.id}`;
        const inBp = containerItems.get(rig.id) || [];
        const contents = inBp.map(i => ({ id: i.id, name: i.name, size: itemSizeStr(i), weight: wt(i) }));
        const addable = stowable
          .filter(i => i.id !== rig.id && !isAssigned(i) && !wouldCreateCycle(i.id, loc, stow))
          .map(i => ({ id: i.id, name: i.name, size: itemSizeStr(i) }));
        return { id: rig.id, name: rig.name, container: true, comfortHint, canQuickDraw, backSlot,
          contents, addable, count: contents.length, weight: wsum(inBp) };
      }
      const inRig = [];
      const slots = (rigSlotsMap.get(rig.id) || []).map(sl => {
        const occ = slotOccupant.get(sl.id) || null;
        if (occ) inRig.push(occ);
        const opts = occ ? [] : stowable
          .filter(i => i.id !== rig.id && !isAssigned(i) && !wouldCreateCycle(i.id, sl.id, stow) && fits(itemSizeStr(i), sl.size))
          .map(i => ({ id: i.id, name: i.name, size: itemSizeStr(i) }));
        return { id: sl.id, size: sl.size, note: sl.note, isMag: sl.isMag,
          item: occ ? { id: occ.id, name: occ.name, weight: wt(occ) } : null, opts };
      });
      return { id: rig.id, name: rig.name, container: false, comfortHint, canQuickDraw, backSlot,
        slots, count: inRig.length, total: slots.length, weight: wsum(inRig),
        isMagAny: slots.some(s => s.isMag) };
    });

    // Не размещено: стоуимые предметы без валидной/занятой локации.
    const unassignedItems = stowable.filter(i => !isAssigned(i));
    const unassigned = unassignedItems
      .map(i => ({ id: i.id, name: i.name, type: ITEM_TYPES[i.type] || i.type, size: itemSizeStr(i), weight: wt(i) }))
      .sort((a, b) => a.name.localeCompare(b.name, "ru"));

    // Спину можно занять только одной разгрузкой — предупреждаем при конфликте.
    const backCount = rigs.filter(r => r.system?.rig?.backSlot).length;

    return {
      actorName: actor.name, hasRigs: rigViews.length > 0, rigs: rigViews, unassigned,
      backConflict: backCount > 1,
      unassignedWeight: wsum(unassignedItems)
    };
  }

  activateListeners(html) {
    super.activateListeners(html);
    const el = html[0] ?? html;
    // Назначить предмет в слот
    el.querySelectorAll("[data-slot-assign]").forEach(sel => sel.addEventListener("change", e => {
      const itemId = e.target.value; if (!itemId) return;
      this._assign(itemId, sel.dataset.slotAssign);
    }));
    // Убрать из слота
    el.querySelectorAll("[data-slot-clear]").forEach(b => b.addEventListener("click", () => this._clearSlot(b.dataset.slotClear)));
    // Добавить в рюкзак
    el.querySelectorAll("[data-bp-add]").forEach(sel => sel.addEventListener("change", e => {
      const itemId = e.target.value; if (!itemId) return;
      this._assign(itemId, `bp:${sel.dataset.bpAdd}`);
    }));
    // Достать (сделать не размещённым)
    el.querySelectorAll("[data-item-clear]").forEach(b => b.addEventListener("click", () => this._unassign(b.dataset.itemClear)));
  }
}

export function openRigManager(actor) {
  if (!actor) return null;
  const existing = foundry.applications?.instances?.get?.(_rigWinId(actor));
  if (existing) { existing.render({ force: true }); existing.bringToFront?.(); return existing; }
  const app = new RigManager(actor);
  app.render(true);
  return app;
}
