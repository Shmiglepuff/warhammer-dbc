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
import { esc } from "../helpers/html.mjs";
import { WhAppBase } from "../sheets/v2/legacy-app.mjs";
import { ensureStyle } from "../helpers/lazy-css.mjs";

const NS = "warhammer-dbc";
const FLAG = "stowage";
const _rigWinId = (actor) => "wh-rig-" + String(actor?.uuid || actor?.id || "").replace(/[^A-Za-z0-9_-]/g, "-");
const _canEditActor = (actor) => !!(actor && (game.user?.isGM || actor.isOwner));

const PA_SCHEMATIC_ZONES = Object.freeze([
  { key: "packback",  label: "Сзади ранца",     size: "5×3",    tone: "very",   hint: "Очень неудобный · без Quick Draw и без движения" },
  { key: "cuirass",   label: "Бока кирасы",     size: "2× 3×1", tone: "mag",    hint: "Удобные замки · Quick Draw ✓" },
  { key: "forearm",   label: "Предплечья",      size: "2× 1×1", tone: "mag",    hint: "Удобные замки · 1×1 или щит 3×3 · Quick Draw ✓" },
  { key: "backbelt",  label: "Пояс сзади",      size: "4×1",    tone: "awk",    hint: "Неудобный замок · без Quick Draw" },
  { key: "frontbelt", label: "Пояс спереди",    size: "карманы", tone: "belt",  hint: "Карманы 1×1 / кобуры 2×1 · Quick Draw ✓ · не магн." },
  { key: "thigh",     label: "Бёдра",           size: "2× 4×1", tone: "mag",    hint: "Удобные замки · Quick Draw ✓" },
  { key: "shinfront", label: "Голени спереди",  size: "2× 2×1", tone: "awk",    hint: "Неудобные замки · без Quick Draw" },
  { key: "shinback",  label: "Голени сзади",    size: "2× 2×1", tone: "very",   hint: "Очень неудобные · без Quick Draw и без движения" }
]);

function _buildPaSchematicHtml(rig) {
  const zm = rig.paZoneMap || {};
  const zTone = (k, fb) => zm[k]?.tone || fb;
  const zCls = (k, fb) => `wr-pa-zone tone-${zTone(k, fb)}${zm[k]?.hasFilled ? " is-filled" : ""}${zm[k]?.active ? " is-active" : ""}`;
  const zAttr = (k) => `data-pa-rig="${esc(rig.id)}" data-pa-zone="${k}" data-tooltip="${esc(zm[k]?.tooltip || "")}"`;
  const chipsHtml = (rig.paZones || []).map(z =>
    `<button type="button" class="wr-pa-chip tone-${esc(z.tone)}${z.active ? " is-active" : ""}${z.hasFilled ? " is-filled" : ""}" data-pa-rig="${esc(rig.id)}" data-pa-zone="${esc(z.key)}" data-tooltip="${esc(z.tooltip)}">` +
    `<span class="wr-pa-dot"></span><span class="wr-pa-clbl">${esc(z.label)}</span><span class="wr-pa-csz">${esc(z.size)}</span><span class="wr-pa-ccnt">${z.filled}/${z.total}</span></button>`
  ).join("");
  const ariaLbl = rig.isDrukhariRig ? "Схема разгрузки друкхарской брони" : "Схема разгрузки силовой брони";
  return `<div class="wr-pa-schematic">
    <div class="wr-pa-svg-wrap" aria-label="${ariaLbl}">
      <svg class="wr-pa-svg" viewBox="0 0 260 312" xmlns="http://www.w3.org/2000/svg" role="img">
        <g class="wr-pa-body" fill="currentColor" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round">
          <path d="M111,16 C111,7 149,7 149,16 L151,38 C144,44 116,44 110,38 Z"/>
          <path d="M56,42 C38,48 28,74 30,104 L68,96 L72,48 Z"/><path d="M204,42 C222,48 232,74 230,104 L192,96 L188,48 Z"/>
          <path d="M72,44 L188,44 L180,142 L80,142 Z"/>
          <path d="M36,102 L66,98 L61,170 L32,166 Z"/><path d="M224,102 L194,98 L199,170 L228,166 Z"/>
          <path d="M82,142 L178,142 L172,174 L130,186 L88,174 Z"/>
          <path d="M84,174 L124,184 L116,238 L74,234 Z"/><path d="M176,174 L136,184 L144,238 L186,234 Z"/>
          <path d="M72,236 L118,238 L116,296 L64,298 Z"/><path d="M188,236 L142,238 L144,296 L196,298 Z"/>
        </g>
        <g class="${zCls("packback", "very")}" ${zAttr("packback")}><rect x="96" y="42" width="68" height="72" rx="3"/><line x1="118.6" y1="42" x2="118.6" y2="114"/><line x1="141.3" y1="42" x2="141.3" y2="114"/><line x1="96" y1="56.4" x2="164" y2="56.4"/><line x1="96" y1="70.8" x2="164" y2="70.8"/><line x1="96" y1="85.2" x2="164" y2="85.2"/><line x1="96" y1="99.6" x2="164" y2="99.6"/><text x="130" y="83" class="wr-pa-ztxt">${zm.packback?.filled ?? 0}/${zm.packback?.total ?? 1}</text></g>
        <g class="${zCls("cuirass", "mag")}" ${zAttr("cuirass")}><g transform="rotate(-26 74 106)"><rect x="65" y="82" width="16" height="48" rx="2"/><line x1="65" y1="98" x2="81" y2="98"/><line x1="65" y1="114" x2="81" y2="114"/></g><g transform="rotate(26 186 106)"><rect x="179" y="82" width="16" height="48" rx="2"/><line x1="179" y1="98" x2="195" y2="98"/><line x1="179" y1="114" x2="195" y2="114"/></g></g>
        <g class="${zCls("forearm", "mag")}" ${zAttr("forearm")}><rect x="36" y="128" width="22" height="22" rx="3"/><rect x="202" y="128" width="22" height="22" rx="3"/></g>
        <g class="${zCls("backbelt", "awk")}" ${zAttr("backbelt")}><rect x="92" y="122" width="76" height="16" rx="2"/><line x1="111" y1="122" x2="111" y2="138"/><line x1="130" y1="122" x2="130" y2="138"/><line x1="149" y1="122" x2="149" y2="138"/></g>
        <g class="${zCls("frontbelt", "belt")}" ${zAttr("frontbelt")}><rect x="86" y="142" width="88" height="24" rx="2"/><line x1="86" y1="154" x2="174" y2="154"/><line x1="108" y1="142" x2="108" y2="166"/><line x1="130" y1="142" x2="130" y2="166"/><line x1="152" y1="142" x2="152" y2="166"/><text x="130" y="158" class="wr-pa-ztxt">${zm.frontbelt?.filled ?? 0}/${zm.frontbelt?.total ?? 8}</text></g>
        <g class="${zCls("thigh", "mag")}" ${zAttr("thigh")}><g transform="rotate(14 96 204)"><rect x="88" y="176" width="16" height="54" rx="2"/><line x1="88" y1="190" x2="104" y2="190"/><line x1="88" y1="203" x2="104" y2="203"/><line x1="88" y1="217" x2="104" y2="217"/></g><g transform="rotate(-14 164 204)"><rect x="156" y="176" width="16" height="54" rx="2"/><line x1="156" y1="190" x2="172" y2="190"/><line x1="156" y1="203" x2="172" y2="203"/><line x1="156" y1="217" x2="172" y2="217"/></g></g>
        <g class="${zCls("shinfront", "awk")}" ${zAttr("shinfront")}><rect x="70" y="246" width="16" height="34" rx="2"/><line x1="70" y1="263" x2="86" y2="263"/><rect x="174" y="246" width="16" height="34" rx="2"/><line x1="174" y1="263" x2="190" y2="263"/></g>
        <g class="${zCls("shinback", "very")}" ${zAttr("shinback")}><rect x="92" y="246" width="16" height="34" rx="2"/><line x1="92" y1="263" x2="108" y2="263"/><rect x="152" y="246" width="16" height="34" rx="2"/><line x1="152" y1="263" x2="168" y2="263"/></g>
      </svg>
    </div>
    <div class="wr-pa-legend">
      <div class="wr-pa-leg-head"><span>Зоны доспеха (клик — фильтр слотов)</span>${rig.activePaZone ? `<button type="button" class="wr-pa-reset" data-pa-rig="${esc(rig.id)}" data-pa-zone="">Все слоты</button>` : ""}</div>
      <div class="wr-pa-chips">${chipsHtml}</div>
      <div class="wr-pa-key"><span><i class="k-mag"></i>Удобные замки (QD ✓)</span><span><i class="k-belt"></i>Пояс (QD ✓)</span><span><i class="k-awk"></i>Неуд. (без QD)</span><span><i class="k-very"></i>Оч. неуд. (без движ.)</span></div>
    </div>
  </div>`;
}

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
    this._paZoneFilter = {};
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
          paZone: sl.paZone || (sl.zone === "belt" ? "frontbelt" : ""),
          beltMount,
          beltMountMode: sl.beltMountMode || "",
          slotComfortTag,
          item: occ ? { id: occ.id, name: occ.name, weight: wt(occ), isWeapon: occ.type === "weapon" } : null,
          opts
        };
      });

      const activePaZone = isPowerArmorRig ? String(this._paZoneFilter?.[rig.id] || "") : "";
      const magSlots = isPowerArmorRig
        ? slots.filter(s => s.isMag).map(s => ({ ...s, zoneHidden: Boolean(activePaZone && s.paZone !== activePaZone) }))
        : [];
      const beltSlots = isPowerArmorRig
        ? slots.filter(s => !s.isMag).map(s => ({ ...s, zoneHidden: Boolean(activePaZone && s.paZone !== activePaZone) }))
        : [];
      const paZones = isPowerArmorRig ? PA_SCHEMATIC_ZONES.map(z => {
        const zSlots = slots.filter(s => s.paZone === z.key);
        const filledSlots = zSlots.filter(s => s.item);
        const itemNames = filledSlots.map(s => s.item.name).join(", ");
        let tone = z.tone;
        let hint = z.hint;
        if (z.key !== "frontbelt" && zSlots.length) {
          const c = zSlots[0].comfort || "normal";
          if (c === "normal") {
            tone = "mag";
            hint = z.key === "forearm"
              ? "Удобные замки · 1×1 или щит 3×3 · Quick Draw ✓"
              : "Удобные замки · Quick Draw ✓";
          } else if (c === "awkward") {
            tone = "awk";
            hint = "Неудобные замки · без Quick Draw";
          } else if (c === "veryAwkward") {
            tone = "very";
            hint = "Очень неудобные · без Quick Draw и без движения";
          }
        }
        return {
          ...z,
          tone,
          hint,
          filled: filledSlots.length,
          total: zSlots.length,
          hasFilled: filledSlots.length > 0,
          isFull: zSlots.length > 0 && filledSlots.length >= zSlots.length,
          active: activePaZone === z.key,
          tooltip: `${z.label} (${filledSlots.length}/${zSlots.length}) · ${hint}${itemNames ? ` · Занято: ${itemNames}` : ""}`
        };
      }) : [];
      const paZoneMap = {};
      for (const z of paZones) paZoneMap[z.key] = z;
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
        isDrukhariRig: Boolean(prof.isDrukhariRig),
        qualityKey: qKey,
        qualityAbbr: qInfo.abbr,
        qualityLabel: qInfo.label,
        qualityOptions,
        qualitySummary: prof.qualitySummary,
        qualityBadges: prof.qualityBadges,
        variants,
        paBeltSides,
        paZones,
        paZoneMap,
        activePaZone,
        activePaZoneLabel: paZoneMap[activePaZone]?.label || "",
        showMagSection: !activePaZone || activePaZone !== "frontbelt",
        showBeltSection: !activePaZone || activePaZone === "frontbelt",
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

    this._lastPaSchematics = new Map();
    for (const rv of rigViews) {
      if (rv.isPowerArmorRig) this._lastPaSchematics.set(String(rv.id), _buildPaSchematicHtml(rv));
    }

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
    // Монтируем интерактивный SVG-силуэт силовой брони и привязываем фильтр зон
    el.querySelectorAll("[data-pa-schematic]").forEach(host => {
      const htmlStr = this._lastPaSchematics?.get(String(host.dataset.paSchematic || ""));
      if (htmlStr) host.innerHTML = htmlStr;
    });
    el.querySelectorAll("[data-pa-zone]").forEach(node => node.addEventListener("click", e => {
      e.preventDefault();
      const rigId = node.dataset.paRig || "";
      const zone = node.dataset.paZone || "";
      if (!rigId) return;
      this._paZoneFilter[rigId] = (zone && this._paZoneFilter[rigId] !== zone) ? zone : "";
      if (this.rendered) this.render(false);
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
