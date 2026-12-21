// ════════════════════════════════════════════════════════════════════════
//  Разгрузка — окно размещения предметов по слотам (Warhammer DBC).
//  Слотовая модель с масштабированием от Качества (Poor/Common/Good/Best):
//  разгрузки (gear с isRig) дают именованные слоты, магнитные замки и/или
//  контейнер-рюкзак. Качество меняет слоты, замки, удобство (Quick Draw),
//  вес Ношения и ограничения движения в реальном времени.
//  Размещение хранится на акторе во флаге warhammer-dbc.stowage = { itemId: location }.
// ════════════════════════════════════════════════════════════════════════

import {
  STOWABLE_TYPES, itemSizeStr, itemFitsSlot, expandSlots, resolveRigProfile,
  BELT_MOUNT_MODES, normalizeBeltMounts,
  isPowerArmorForRig, PA_BELT_SIDE_MODES, normalizePaBeltConfig,
  RIG_COMFORT_HINT, RIG_COMFORT_LABEL, computeRigEncumbranceAndMove
} from "../constants/rig.mjs";
import { ITEM_QUALITY, qualityListFor, normQuality } from "../constants/quality.mjs";
import { ITEM_TYPES } from "../constants/items.mjs";
import { resolveActor } from "../helpers/actor-resolve.mjs";
import { WhAppBase } from "../sheets/v2/legacy-app.mjs";
import { ensureStyle } from "../helpers/lazy-css.mjs";

const NS = "warhammer-dbc";
const FLAG = "stowage";
const _rigWinId = (actor) => "wh-rig-" + String(actor?.uuid || actor?.id || "").replace(/[^A-Za-z0-9_-]/g, "-");
const _canEditActor = (actor) => !!(actor && (game.user?.isGM || actor.isOwner));

function _rigIdOfLoc(loc) {
  if (typeof loc !== "string" || !loc) return "";
  if (loc.startsWith("bp:")) return loc.slice(3);
  if (loc.startsWith("pa:")) return loc.split(":")[1] || "";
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
      width: 680, height: 740, resizable: true,
      scrollY: [".wh-rig-scroll"]
    });
  }
  constructor(actor, options = {}) {
    super(foundry.utils.mergeObject({ id: _rigWinId(actor) }, options, { inplace: false }));
    this.actorId = actor.id;
    this.actorUuid = actor.uuid || (actor.id ? `Actor.${actor.id}` : "");
    this._hookIds = [];
  }
  get actor() { return resolveActor({ uuid: this.actorUuid, id: this.actorId }); }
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
  async _setRigQuality(rigId, quality) {
    const actor = this.actor;
    if (!_canEditActor(actor) || !rigId) return;
    const rig = actor.items?.get(rigId);
    if (!rig || rig.type !== "gear") return;
    const allowed = qualityListFor(rig);
    const nextQ = allowed.includes(quality) ? quality : normQuality(quality);
    await rig.update({ "system.quality": nextQ });
    if (this.rendered) this.render(false);
  }
  async _setRigVariant(rigId, variant) {
    const actor = this.actor;
    if (!_canEditActor(actor) || !rigId) return;
    const rig = actor.items?.get(rigId);
    if (!rig || rig.type !== "gear") return;
    await rig.update({ "system.rig.variant": String(variant || "") });
    if (this.rendered) this.render(false);
  }
  async _setBeltMount(rigId, mountIdx, mode) {
    const actor = this.actor;
    if (!_canEditActor(actor) || !rigId) return;
    const idx = Number(mountIdx);
    if (idx !== 0 && idx !== 1) return;
    if (!BELT_MOUNT_MODES[mode]) return;
    const rig = actor.items?.get(rigId);
    if (!rig || rig.type !== "gear") return;
    const nextMounts = normalizeBeltMounts(rig.system?.rig?.beltMounts);
    nextMounts[idx] = mode;
    await rig.update({ "system.rig.beltMounts": nextMounts });
    // Если в этом креплении уже лежал предмет, не подходящий под новый тип крепления — освобождаем слот.
    const slotId = `${rig.id}:s:1:${idx}`;
    const updatedSlot = expandSlots(rig, actor).find(s => s.id === slotId);
    const stow = actor.getFlag(NS, FLAG) || {};
    const clearUpd = {};
    for (const [iid, loc] of Object.entries(stow)) {
      if (loc !== slotId) continue;
      const occ = actor.items?.get(iid);
      if (!occ || !updatedSlot || !itemFitsSlot(occ, updatedSlot)) {
        clearUpd[`flags.${NS}.${FLAG}.-=${iid}`] = null;
      }
    }
    if (Object.keys(clearUpd).length) await actor.update(clearUpd);
    if (this.rendered) this.render(false);
  }
  async _setPaBeltSide(armorId, side, mode) {
    const actor = this.actor;
    if (!_canEditActor(actor) || !armorId) return;
    if (side !== "left" && side !== "right") return;
    if (!PA_BELT_SIDE_MODES[mode]) return;
    const armor = actor.items?.get(armorId);
    if (!armor || !isPowerArmorForRig(armor)) return;
    const allCfg = actor.getFlag(NS, "paBeltConfig") || {};
    const cur = normalizePaBeltConfig(allCfg[armorId]);
    if (cur[side] === mode) return;
    const replacedLocs = side === "left"
      ? (mode === "holster"
        ? new Set([`pa:${armorId}:s:fl:0`, `pa:${armorId}:s:fl:1`])
        : new Set([`pa:${armorId}:s:flh:0`]))
      : (mode === "holster"
        ? new Set([`pa:${armorId}:s:fr:0`, `pa:${armorId}:s:fr:1`])
        : new Set([`pa:${armorId}:s:frh:0`]));
    const upd = { [`flags.${NS}.paBeltConfig.${armorId}.${side}`]: mode };
    const stow = actor.getFlag(NS, FLAG) || {};
    for (const [iid, loc] of Object.entries(stow)) {
      if (replacedLocs.has(loc)) upd[`flags.${NS}.${FLAG}.-=${iid}`] = null;
    }
    await actor.update(upd);
    if (this.rendered) this.render(false);
  }

  getData() {
    const actor = this.actor;
    if (!actor) return { missing: true };
    const stow = actor.getFlag(NS, FLAG) || {};
    const items = actor.items;
    const editable = _canEditActor(actor);

    const stowable = items.filter(i => STOWABLE_TYPES.includes(i.type));
    const powerArmors = items.filter(i => i.type === "armor" && i.system?.equipped && isPowerArmorForRig(i));
    const hasUnequippedPowerArmor = !powerArmors.length
      && items.some(i => i.type === "armor" && !i.system?.equipped && isPowerArmorForRig(i));
    const gearRigs = items.filter(i => i.type === "gear" && i.system?.isRig);
    const rigs = [...powerArmors, ...gearRigs];

    // Первый проход: собираем все валидные слоты/контейнеры (с учётом Качества!)
    // и реально занятые предметы, чтобы исчезнувшие при понижении качества слоты
    // автоматически возвращали предметы в «Не размещено».
    const locOf = (id) => stow[id];
    const validLocs = new Set();
    const claimedItemIds = new Set();
    const rigProfileMap = new Map();
    const rigSlotsMap = new Map();
    const slotOccupant = new Map();
    const containerItems = new Map();

    for (const rig of rigs) {
      const prof = resolveRigProfile(rig, actor);
      rigProfileMap.set(rig.id, prof);
      if (prof.container) {
        const loc = `bp:${rig.id}`;
        validLocs.add(loc);
        const inBp = stowable.filter(i => i.id !== rig.id && !claimedItemIds.has(i.id) && locOf(i.id) === loc && !wouldCreateCycle(i.id, loc, stow));
        containerItems.set(rig.id, inBp);
        for (const i of inBp) claimedItemIds.add(i.id);
      }
      const expanded = expandSlots(rig, actor);
      rigSlotsMap.set(rig.id, expanded);
      for (const sl of expanded) {
        validLocs.add(sl.id);
        const occ = stowable.find(i =>
          i.id !== rig.id && !claimedItemIds.has(i.id) && locOf(i.id) === sl.id
          && !wouldCreateCycle(i.id, sl.id, stow) && itemFitsSlot(i, sl)
        );
        if (occ) {
          slotOccupant.set(sl.id, occ);
          claimedItemIds.add(occ.id);
        }
      }
    }

    const isAssigned = (item) => {
      const loc = locOf(item.id);
      return Boolean(loc && validLocs.has(loc) && claimedItemIds.has(item.id));
    };

    const wt = (i) => {
      const w = Number(i.system?.weight) || 0;
      if (["gear", "drug", "tool", "ammo"].includes(i.type)) {
        const q = Number(i.system?.quantity);
        return Math.round(w * (Number.isFinite(q) ? Math.max(0, q) : 1) * 100) / 100;
      }
      return w;
    };
    const wsum = (arr) => Math.round(arr.reduce((a, i) => a + wt(i), 0) * 100) / 100;

    const rigViews = rigs.map(rig => {
      const prof = rigProfileMap.get(rig.id) || resolveRigProfile(rig, actor);
      const qKey = normQuality(rig.system?.quality);
      const qInfo = ITEM_QUALITY[qKey] || ITEM_QUALITY.common;
      const qualityOptions = qualityListFor(rig).map(k => ({
        key: k,
        label: ITEM_QUALITY[k]?.label || k,
        abbr: ITEM_QUALITY[k]?.abbr || k,
        selected: k === qKey
      }));
      const comfortHint = RIG_COMFORT_HINT[prof.comfort] || "";
      const canQuickDraw = prof.canQuickDraw;
      const backSlot = prof.backSlot;
      const hasContainer = prof.container;
      const expanded = rigSlotsMap.get(rig.id) || [];
      const hasSlots = expanded.length > 0;
      const backOnly = !hasContainer && !hasSlots;

      let contents = [];
      let addable = [];
      let bpWeight = 0;
      let bpDiscount = 0;
      if (hasContainer) {
        const loc = `bp:${rig.id}`;
        const inBp = containerItems.get(rig.id) || [];
        bpWeight = wsum(inBp);
        bpDiscount = prof.containerWeightDiscount > 0
          ? Math.round(Math.min(bpWeight, prof.containerWeightDiscount) * 100) / 100
          : 0;
        contents = inBp.map(i => ({ id: i.id, name: i.name, size: itemSizeStr(i), weight: wt(i) }));
        addable = stowable
          .filter(i => i.id !== rig.id && !isAssigned(i) && !wouldCreateCycle(i.id, loc, stow))
          .map(i => ({ id: i.id, name: i.name, size: itemSizeStr(i) }));
      }

      const isPowerArmorRig = Boolean(prof.isPowerArmorRig);
      const inSlots = [];
      const mixedComfort = isPowerArmorRig || expanded.some(s => s.comfort !== prof.comfort);
      const beltMountOpts = Object.values(BELT_MOUNT_MODES);
      const slots = expanded.map(sl => {
        const occ = slotOccupant.get(sl.id) || null;
        if (occ) inSlots.push(occ);
        const opts = occ ? [] : stowable
          .filter(i => i.id !== rig.id && !isAssigned(i) && !wouldCreateCycle(i.id, sl.id, stow) && itemFitsSlot(i, sl))
          .map(i => ({ id: i.id, name: i.name, size: itemSizeStr(i) }));
        const slotComfortTag = (mixedComfort && sl.comfort !== "normal")
          ? (sl.comfort === "veryAwkward" ? "оч. неуд." : "неуд.")
          : "";
        const beltMount = Number.isInteger(sl.beltMountIndex)
          ? {
              rigId: rig.id,
              index: sl.beltMountIndex,
              mode: sl.beltMountMode || "holster",
              options: beltMountOpts.map(m => ({ key: m.key, label: m.label, selected: m.key === sl.beltMountMode }))
            }
          : null;
        const displaySize = sl.beltMountMode === "sheath"
          ? "Ножны"
          : sl.beltMountMode === "loop"
            ? "Петля"
            : sl.accept === "beltMag"
              ? "2×1 / меч"
              : sl.accept === "forearmShield"
                ? "1×1 / щит"
                : sl.size;
        return {
          id: sl.id, size: sl.size, displaySize, note: sl.note, isMag: sl.isMag,
          comfort: sl.comfort || "normal",
          zone: sl.zone || (sl.isMag ? "mag" : "slot"),
          beltMount,
          beltMountMode: sl.beltMountMode || "",
          slotComfortTag,
          item: occ ? { id: occ.id, name: occ.name, weight: wt(occ) } : null,
          opts
        };
      });

      const magSlots = isPowerArmorRig ? slots.filter(s => s.isMag) : [];
      const beltSlots = isPowerArmorRig ? slots.filter(s => !s.isMag) : [];
      const paBeltSides = isPowerArmorRig ? {
        armorId: rig.id,
        leftOptions: Object.values(PA_BELT_SIDE_MODES).map(m => ({ ...m, selected: m.key === prof.paBeltConfig?.left })),
        rightOptions: Object.values(PA_BELT_SIDE_MODES).map(m => ({ ...m, selected: m.key === prof.paBeltConfig?.right }))
      } : null;

      const slotsWeight = wsum(inSlots);
      const totalWeight = Math.round((bpWeight + slotsWeight) * 100) / 100;
      const variants = prof.variants
        ? prof.variants.map(v => ({ ...v, selected: v.key === prof.variant }))
        : null;

      return {
        id: rig.id,
        name: rig.name,
        isPowerArmorRig,
        qualityKey: qKey,
        qualityAbbr: qInfo.abbr,
        qualityLabel: qInfo.label,
        qualityOptions,
        qualitySummary: prof.qualitySummary,
        qualityBadges: prof.qualityBadges,
        variants,
        paBeltSides,
        container: hasContainer,
        hasSlots,
        backOnly,
        comfort: prof.comfort,
        comfortLabel: RIG_COMFORT_LABEL[prof.comfort] || prof.comfort,
        comfortHint,
        canQuickDraw,
        backSlot,
        contents,
        addable,
        bpCount: contents.length,
        bpWeight,
        bpDiscount,
        slots,
        magSlots,
        beltSlots,
        magCount: magSlots.filter(s => s.item).length,
        magTotal: magSlots.length,
        beltCount: beltSlots.filter(s => s.item).length,
        beltTotal: beltSlots.length,
        slotCount: inSlots.length,
        slotTotal: slots.length,
        count: contents.length + inSlots.length,
        total: slots.length,
        weight: totalWeight,
        weightIgnored: prof.ignoreRigAndContentsWeight,
        isMagAny: slots.some(s => s.isMag)
      };
    });

    // Не размещено: стоуимые предметы без валидной/занятой локации.
    const unassignedItems = stowable.filter(i => !isAssigned(i));
    const unassigned = unassignedItems
      .map(i => ({ id: i.id, name: i.name, type: ITEM_TYPES[i.type] || i.type, size: itemSizeStr(i), weight: wt(i) }))
      .sort((a, b) => a.name.localeCompare(b.name, "ru"));

    // Спину можно занять только одной разгрузкой — предупреждаем при конфликте.
    const backCount = rigViews.filter(r => r.backSlot).length;
    const rigFx = computeRigEncumbranceAndMove(actor, [...items], stow);

    return {
      actorName: actor.name,
      editable,
      hasRigs: rigViews.length > 0,
      hasUnequippedPowerArmor,
      rigs: rigViews,
      unassigned,
      backConflict: backCount > 1,
      rigFxNotes: rigFx.notes,
      unassignedWeight: wsum(unassignedItems)
    };
  }

  activateListeners(html) {
    super.activateListeners(html);
    const el = html[0] ?? html;
    // Смена качества разгрузки прямо в менеджере
    el.querySelectorAll("[data-rig-quality]").forEach(sel => sel.addEventListener("change", e => {
      this._setRigQuality(sel.dataset.rigQuality, e.target.value);
    }));
    // Смена компоновки (Good.Q / Best.Q Бандольер и Ремень)
    el.querySelectorAll("[data-rig-variant]").forEach(sel => sel.addEventListener("change", e => {
      this._setRigVariant(sel.dataset.rigVariant, e.target.value);
    }));
    // Смена бокового крепления Ремня (кобура / ножны под меч / неудобная петля)
    el.querySelectorAll("[data-belt-mount]").forEach(sel => sel.addEventListener("change", e => {
      this._setBeltMount(sel.dataset.beltRig, sel.dataset.beltMount, e.target.value);
    }));
    // Смена крайних пар переднего пояса силовой брони (2 кармана 1×1 ↔ кобура 2×1)
    el.querySelectorAll("[data-pa-belt-side]").forEach(sel => sel.addEventListener("change", e => {
      this._setPaBeltSide(sel.dataset.paArmor, sel.dataset.paBeltSide, e.target.value);
    }));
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
  const target = actor
    || globalThis.canvas?.tokens?.controlled?.find(t => t?.actor)?.actor
    || globalThis.game?.user?.character
    || globalThis.game?.actors?.find?.(a => a.type === "character" && a.hasPlayerOwner);
  if (!target) {
    globalThis.ui?.notifications?.warn?.("Выделите токен персонажа, чтобы открыть Менеджер разгрузки.");
    return null;
  }
  const existing = foundry.applications?.instances?.get?.(_rigWinId(target));
  if (existing) { existing.render({ force: true }); existing.bringToFront?.(); return existing; }
  const app = new RigManager(target);
  ensureStyle("battle-hq").then(() => app.render({ force: true }));
  return app;
}
