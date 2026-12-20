// ════════════════════════════════════════════════════════════════════════
//  Обмен снаряжения на модификации — окно на листе персонажа (DoomBC Core, стр. 23).
//  Позволяет обменять 1 единицу подходящего предмета инвентаря (приоритетно
//  стартового снаряжения) на до 3 модификаций редкостью не выше R2
//  (модификации оружия, модификации брони или системы силовой брони)
//  с мгновенной установкой на оставшееся оружие/броню или в инвентарь.
// ════════════════════════════════════════════════════════════════════════

import {
  GEAR_MOD_EXCHANGE_COUNT,
  GEAR_MOD_EXCHANGE_MAX_RARITY,
  creationGearDocAllowed,
  effectiveGearRarity,
  isExchangeableActorItem
} from "../sheets/character/creation.mjs";
import { buildActorGearCtx, executeActorGearModExchange } from "../sheets/character/creation/gear-exchange.mjs";
import { gearNameRu } from "../constants/gear-localization.mjs";
import { ITEM_TYPES } from "../constants/items.mjs";
import { ITEM_QUALITY, normQuality } from "../constants/quality.mjs";
import { resolveActor } from "../helpers/actor-resolve.mjs";
import { ensureStyles } from "../helpers/lazy-css.mjs";
import { packDocs } from "../helpers/pack-cache.mjs";
import { WhAppBase } from "../sheets/v2/legacy-app.mjs";

export { executeActorGearModExchange };

const NS = "warhammer-dbc";
const _winId = (actor) => "wh-gear-mod-ex-" + String(actor?.uuid || actor?.id || "").replace(/[^A-Za-z0-9_-]/g, "-");
const _canEdit = (actor) => !!(actor && (globalThis.game?.user?.isGM || actor.isOwner));

const PACK_META = [
  { key: "weapon-mods",    label: "Мод. оружия",   reqKind: "weaponMod", icon: "fa-crosshairs" },
  { key: "armor-mods",     label: "Мод. брони",    reqKind: "armorMod",  icon: "fa-shield" },
  { key: "armour-systems", label: "Системы брони", reqKind: "armorMod",  icon: "fa-microchip" }
];

export class GearModExchangeApp extends WhAppBase {
  static get defaultOptions() {
    return foundry.utils.mergeObject(super.defaultOptions, {
      classes: ["warhammer-dbc", "wh-holo", "wh-rig", "wh-gex"],
      template: "systems/warhammer-dbc/templates/apps/gear-mod-exchange.hbs",
      width: 780, height: 680, resizable: true,
      scrollY: [".wgx-list", ".wgx-cart-list"]
    });
  }
  constructor(actor, options = {}) {
    super(foundry.utils.mergeObject({ id: _winId(actor) }, options, { inplace: false }));
    this.actorId = actor.id;
    this.actorUuid = actor.uuid || (actor.id ? `Actor.${actor.id}` : "");
    this._viewState = {
      itemId: "",
      packKey: "weapon-mods",
      search: "",
      gmAll: false,
      cart: []
    };
    this._packCache = new Map();
    this._busy = false;
  }
  get actor() { return resolveActor({ uuid: this.actorUuid, id: this.actorId }); }
  get title() { return `Обмен на модификации — ${this.actor?.name || ""}`; }

  async _loadPackOptions(packKey, gmAll) {
    const actor = this.actor;
    const cacheKey = `${packKey}|${gmAll ? 1 : 0}|${actor?.system?.race || ""}|${actor?.system?.alignment || ""}`;
    if (this._packCache.has(cacheKey)) return this._packCache.get(cacheKey);
    const meta = PACK_META.find(p => p.key === packKey) || PACK_META[0];
    const docs = await packDocs(`warhammer-dbc.${meta.key}`);
    const ctx = buildActorGearCtx(actor);
    const opts = [];
    for (const doc of docs) {
      const eff = effectiveGearRarity(doc, ctx);
      if (eff.rarity > GEAR_MOD_EXCHANGE_MAX_RARITY) continue;
      if (!gmAll && !creationGearDocAllowed(doc, { kind: meta.reqKind, rarity: GEAR_MOD_EXCHANGE_MAX_RARITY, allowEldarModsForDrukhari: true }, ctx)) {
        continue;
      }
      const name = gearNameRu(doc.name);
      opts.push({
        ref: `${meta.key}|${doc.id || doc._id}`,
        packKey: meta.key,
        type: doc.type,
        name,
        img: doc.img || "icons/svg/upgrade.svg",
        rarity: eff.rarity,
        search: `${doc.name} ${name}`.toLocaleLowerCase("ru")
      });
    }
    opts.sort((a, b) => a.rarity - b.rarity || a.name.localeCompare(b.name, "ru"));
    this._packCache.set(cacheKey, opts);
    return opts;
  }

  async getData() {
    const actor = this.actor;
    if (!actor) return { missing: true };
    const editable = _canEdit(actor);
    const isGM = Boolean(game.user?.isGM);

    const eligibleItems = [...actor.items]
      .filter(isExchangeableActorItem)
      .map(it => {
        const isCreation = Boolean(it.getFlag?.(NS, "creationGear"));
        const qAbbr = ITEM_QUALITY[normQuality(it.system?.quality)]?.abbr || "Comm.Q";
        const qty = ["gear", "tool", "drug"].includes(it.type) ? Math.max(1, Number(it.system?.quantity) || 1) : 1;
        return {
          id: it.id,
          name: gearNameRu(it.name),
          typeLabel: ITEM_TYPES[it.type] || it.type,
          qAbbr,
          qty,
          isCreation,
          selected: it.id === this._viewState.itemId
        };
      })
      .sort((a, b) => Number(b.isCreation) - Number(a.isCreation) || a.name.localeCompare(b.name, "ru"));

    if (!eligibleItems.some(i => i.id === this._viewState.itemId)) {
      this._viewState.itemId = eligibleItems[0]?.id || "";
      if (eligibleItems[0]) eligibleItems[0].selected = true;
    }

    const traded = actor.items.get(this._viewState.itemId);
    const tradedKeepsCopy = traded && ["gear", "tool", "drug"].includes(traded.type) && Number(traded.system?.quantity) > 1;
    const hostWeapons = [...actor.items]
      .filter(i => i.type === "weapon" && (tradedKeepsCopy || i.id !== this._viewState.itemId))
      .map(i => ({ id: i.id, name: gearNameRu(i.name) }));
    const hostArmors = [...actor.items]
      .filter(i => ["armor", "implant", "cybernetic"].includes(i.type) && (tradedKeepsCopy || i.id !== this._viewState.itemId))
      .map(i => ({ id: i.id, name: gearNameRu(i.name) }));

    const allOpts = await this._loadPackOptions(this._viewState.packKey, this._viewState.gmAll && isGM);
    const q = this._viewState.search.trim().toLocaleLowerCase("ru");
    const filtered = (q ? allOpts.filter(o => o.search.includes(q)) : allOpts).slice(0, 140);
    const cartFull = this._viewState.cart.length >= GEAR_MOD_EXCHANGE_COUNT;

    const cartViews = this._viewState.cart.map((c, idx) => {
      const hosts = c.type === "weaponMod" ? hostWeapons : hostArmors;
      const validTarget = hosts.some(h => h.id === c.targetId) ? c.targetId : "";
      if (validTarget !== c.targetId) c.targetId = validTarget;
      return {
        idx,
        name: c.name,
        img: c.img,
        rarity: c.rarity,
        hosts: hosts.map(h => ({ ...h, selected: h.id === validTarget })),
        noneSelected: !validTarget
      };
    });

    return {
      editable,
      isGM,
      gmAll: this._viewState.gmAll && isGM,
      maxMods: GEAR_MOD_EXCHANGE_COUNT,
      maxRarity: GEAR_MOD_EXCHANGE_MAX_RARITY,
      eligibleItems,
      hasEligible: eligibleItems.length > 0,
      tabs: PACK_META.map(p => ({ ...p, active: p.key === this._viewState.packKey })),
      search: this._viewState.search,
      options: filtered.map(o => ({ ...o, disabled: cartFull })),
      cart: cartViews,
      cartCount: cartViews.length,
      canCommit: editable && !!this._viewState.itemId && cartViews.length > 0 && cartViews.length <= GEAR_MOD_EXCHANGE_COUNT && !this._busy
    };
  }

  activateListeners(html) {
    super.activateListeners(html);
    const el = html[0] ?? html;

    el.querySelector("[data-wgx-item]")?.addEventListener("change", ev => {
      this._viewState.itemId = ev.currentTarget.value;
      this.render(false);
    });
    el.querySelectorAll("[data-wgx-tab]").forEach(btn => btn.addEventListener("click", () => {
      this._viewState.packKey = btn.dataset.wgxTab;
      this.render(false);
    }));
    el.querySelector("[data-wgx-gm-all]")?.addEventListener("change", ev => {
      this._viewState.gmAll = Boolean(ev.currentTarget.checked);
      this.render(false);
    });
    const searchEl = el.querySelector("[data-wgx-search]");
    if (this._refocusSearch && searchEl) {
      this._refocusSearch = false;
      searchEl.focus();
      const pos = searchEl.value.length;
      try { searchEl.setSelectionRange(pos, pos); } catch { /* ignore */ }
    }
    searchEl?.addEventListener("input", ev => {
      this._viewState.search = ev.currentTarget.value;
      clearTimeout(this._searchTimer);
      this._searchTimer = setTimeout(() => {
        if (!this.rendered) return;
        this._refocusSearch = true;
        this.render(false);
      }, 180);
    });
    el.querySelectorAll("[data-wgx-add]").forEach(btn => btn.addEventListener("click", async () => {
      if (this._viewState.cart.length >= GEAR_MOD_EXCHANGE_COUNT) return;
      const opts = await this._loadPackOptions(this._viewState.packKey, this._viewState.gmAll && game.user?.isGM);
      const hit = opts.find(o => o.ref === btn.dataset.wgxAdd);
      if (!hit) return;
      this._viewState.cart.push({ ...hit, targetId: "" });
      this.render(false);
    }));
    el.querySelectorAll("[data-wgx-del]").forEach(btn => btn.addEventListener("click", () => {
      this._viewState.cart.splice(Number(btn.dataset.wgxDel), 1);
      this.render(false);
    }));
    el.querySelectorAll("[data-wgx-target]").forEach(sel => sel.addEventListener("change", ev => {
      const c = this._viewState.cart[Number(sel.dataset.wgxTarget)];
      if (c) c.targetId = ev.currentTarget.value;
    }));
    el.querySelector("[data-wgx-cancel]")?.addEventListener("click", () => this.close());
    el.querySelector("[data-wgx-commit]")?.addEventListener("click", async () => {
      if (this._busy) return;
      this._busy = true;
      try {
        const res = await executeActorGearModExchange(this.actor, {
          itemId: this._viewState.itemId,
          mods: this._viewState.cart.map(c => ({ ref: c.ref, targetId: c.targetId })),
          gmBypassFaction: this._viewState.gmAll
        });
        if (!res.ok) {
          ui.notifications?.warn(res.error || "Не удалось провести обмен.");
          return;
        }
        ui.notifications?.info(`⇄ Обмен: ${res.removedName} → ${res.createdNames.join(", ")}`);
        this.close();
      } finally {
        this._busy = false;
      }
    });
  }

  async close(options) {
    clearTimeout(this._searchTimer);
    this._searchTimer = null;
    return super.close(options);
  }
}

export function openGearModExchange(actor) {
  if (!actor) return null;
  const existing = foundry.applications?.instances?.get?.(_winId(actor));
  if (existing) { existing.render({ force: true }); existing.bringToFront?.(); return existing; }
  const app = new GearModExchangeApp(actor);
  ensureStyles(["battle-hq", "battle-hq-rt"]).then(() => app.render({ force: true }));
  return app;
}
