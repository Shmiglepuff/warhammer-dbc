// module/apps/trade-exchange.mjs
// ════════════════════════════════════════════════════════════════════════════
//  БИРЖА И ОБМЕН (Warhammer DBC · Система Обмена, Бартера и Реквизиции).
//  ApplicationV2 в 7-темной оправе Реликвария, доступная из «Ауспекса мира»
//  и вкладки «Трюм» листа корабля.
//  Универсальные рынки вшиты в систему; локальные площадки кампании живут
//  исключительно в мировых настройках (`customTradeMarkets`) и настраиваются ГМом.
// ════════════════════════════════════════════════════════════════════════════

import { ensureStyle } from "../helpers/lazy-css.mjs";
import { isAeldariBranch } from "../constants/aeldari-branches.mjs";
import {
  TRADE_RARITY_TABLE,
  TRADE_QUALITY,
  TRADE_SCALES,
  TRADE_SERVICES,
  TRADE_SERVICE_BY_KEY,
  TRADE_RELATIONS,
  TRADE_TACTICS,
  TRADE_COMPLICATIONS,
  DEMAND_CATEGORY_LABELS,
  resolveMarket,
  parseItemAvailability,
  effectiveLotRarity,
  computeLotBaseValue,
  describeLotPricing,
  itemDocToTradeLot,
  marketDemandForLot,
  computeBarterDeal,
  resolveHaggleOutcome,
  computeRequisitionCheck,
  suggestAutoBalanceOffer
} from "../constants/trade-barter.mjs";
import {
  getActiveTradeMarkets,
  deleteWorldMarket,
  toggleHideBuiltinMarket,
  restoreAllHiddenMarkets,
  openMarketEditorDialog,
  hiddenBuiltinCount
} from "./trade-market-editor.mjs";
import { SHIP_CARGO_PRESETS } from "../constants/ship-cargo-catalog.mjs";
import { resolveCargoIcon } from "../constants/ship-cargo-icons.mjs";
import { CARGO_QUALITY } from "../constants/ship.mjs";
import { gearNameRu } from "../constants/gear-localization.mjs";
import { isHouseruleDocAllowed } from "../helpers/houserules.mjs";
import { resolveSheetItemIcon } from "../helpers/hud-icons.mjs";
import { packDocs } from "../helpers/pack-cache.mjs";
import { GEAR_PACKS, gearChips } from "../sheets/character/picker-gear.mjs";
import { evalTest } from "../helpers/test.mjs";
import { esc } from "../helpers/html.mjs";
import { chatMode, applyChatMode } from "../helpers/utils.mjs";
import { WhDialog } from "../helpers/dialog.mjs";
import { decorateCogFrame } from "../sheets/v2/legacy-sheet.mjs";

const _api = globalThis.foundry?.applications?.api || {};
const BaseApp = (_api.ApplicationV2 && _api.HandlebarsApplicationMixin)
  ? _api.HandlebarsApplicationMixin(_api.ApplicationV2)
  : class {};

let _seq = 1;
const nextId = () => `lot-${_seq++}`;

const TRADABLE_ACTOR_TYPES = new Set([
  "weapon", "weaponMod", "armor", "armorMod", "forcefield",
  "ammo", "gear", "drug", "tool", "implant", "cybernetic"
]);

const TX_CAT_META = Object.freeze([
  { key: "weapons",         short: "Оружие",   img: "systems/warhammer-dbc/assets/rogue-trader/hud-icons/wpn-rifle.webp" },
  { key: "armor",           short: "Броня",    img: "systems/warhammer-dbc/assets/rogue-trader/hud-icons/arm-power.webp" },
  { key: "shields",         short: "Щиты",     img: "systems/warhammer-dbc/assets/rogue-trader/hud-icons/arm-shield.webp" },
  { key: "weapon-mods",     short: "Моды ор.", img: "systems/warhammer-dbc/assets/rogue-trader/hud-icons/mod-tech.webp" },
  { key: "armor-mods",      short: "Моды бр.", img: "systems/warhammer-dbc/assets/rogue-trader/hud-icons/mod/mod-arm-plating.webp" },
  { key: "armour-systems",  short: "Системы",  img: "systems/warhammer-dbc/assets/rogue-trader/hud-icons/mod/mod-arm-autosenses.webp" },
  { key: "ammunition",      short: "Патроны",  img: "systems/warhammer-dbc/assets/rogue-trader/hud-icons/ammo/ammo-bolt.webp" },
  { key: "gear",            short: "Снаряж.",  img: "systems/warhammer-dbc/assets/rogue-trader/hud-icons/gear/gear-tool.webp" },
  { key: "tools",           short: "Инстр.",   img: "systems/warhammer-dbc/assets/rogue-trader/hud-icons/gear/gear-auspex.webp" },
  { key: "chemistry",       short: "Химия",    img: "systems/warhammer-dbc/assets/rogue-trader/hud-icons/drug/drug-stimm.webp" },
  { key: "implants",        short: "Импланты", img: "systems/warhammer-dbc/assets/rogue-trader/hud-icons/implant/imp-cortex.webp" },
  { key: "ship-components", short: "Корабль",  img: "systems/warhammer-dbc/assets/rogue-trader/hud-icons/psy/psy-navigator.webp" }
]);

const ALIGN_LABELS = {
  loyalist: "Лоялист (Империум)",
  renegade: "Ренегат / Отступник",
  chaos: "Слуга Хаоса",
  xenos: "Ксенос / Вольный"
};

const SHIP_CARGO_PRESET_NAMES = new Set(SHIP_CARGO_PRESETS.map(p => String(p.name || "").trim().toLowerCase()));

const OFFER_SORT_OPTIONS = Object.freeze([
  { key: "demand_desc", label: "★ Спрос" },
  { key: "price_desc",  label: "ОЦ ↓" },
  { key: "price_asc",   label: "ОЦ ↑" },
  { key: "rarity_desc", label: "R ↓" },
  { key: "rarity_asc",  label: "R ↑" },
  { key: "name_asc",    label: "А–Я" }
]);

const WANT_SORT_OPTIONS = Object.freeze([
  { key: "price_asc",   label: "ОЦ ↑" },
  { key: "price_desc",  label: "ОЦ ↓" },
  { key: "rarity_asc",  label: "R ↑" },
  { key: "rarity_desc", label: "R ↓" },
  { key: "name_asc",    label: "А–Я" }
]);

const SHIP_SUB_OPTIONS = Object.freeze([
  { key: "modules",  label: "Все узлы" },
  { key: "weapon",   label: "Орудия и ангары" },
  { key: "core",     label: "Двиг., Варп, Щиты" },
  { key: "systems",  label: "Мостики и отсеки" },
  { key: "ordnance", label: "Боеголовки / торпеды" },
  { key: "hull",     label: "Корпуса кораблей" }
]);

function fmtOc(n) {
  const v = Math.round(Number(n) || 0);
  return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, "\u202F");
}

function classifyShipEntrySub(doc) {
  if (doc.type === "cargo") return "ordnance";
  const k = doc.system?.kind || "supplemental";
  if (k === "hull") return "hull";
  if (k === "weapon") return "weapon";
  if (["drive", "warp", "voidShield", "gellar"].includes(k)) return "core";
  return "systems";
}

function isTradeCargoDoc(doc) {
  if (doc?.type !== "cargo") return false;
  const nm = String(doc.name || "").trim().toLowerCase();
  if (SHIP_CARGO_PRESET_NAMES.has(nm)) return true;
  let cur = doc.folder;
  let guard = 0;
  while (cur && guard++ < 6) {
    if (/торгов.*груз/i.test(String(cur.name || ""))) return true;
    cur = cur.folder;
  }
  return false;
}

function sortTradeList(list, mode, priceKey) {
  const arr = [...list];
  arr.sort((a, b) => {
    switch (mode) {
      case "demand_desc":
        return ((b.demand?.mult ?? 1) - (a.demand?.mult ?? 1)) || ((b[priceKey] ?? 0) - (a[priceKey] ?? 0)) || a.name.localeCompare(b.name, "ru");
      case "price_desc":
        return ((b[priceKey] ?? 0) - (a[priceKey] ?? 0)) || ((b.rarityNum ?? 0) - (a.rarityNum ?? 0)) || a.name.localeCompare(b.name, "ru");
      case "price_asc":
        return ((a[priceKey] ?? 0) - (b[priceKey] ?? 0)) || ((a.rarityNum ?? 0) - (b.rarityNum ?? 0)) || a.name.localeCompare(b.name, "ru");
      case "rarity_desc":
        return ((b.rarityNum ?? 0) - (a.rarityNum ?? 0)) || ((b[priceKey] ?? 0) - (a[priceKey] ?? 0)) || a.name.localeCompare(b.name, "ru");
      case "rarity_asc":
        return ((a.rarityNum ?? 0) - (b.rarityNum ?? 0)) || ((a[priceKey] ?? 0) - (b[priceKey] ?? 0)) || a.name.localeCompare(b.name, "ru");
      case "name_asc":
        return a.name.localeCompare(b.name, "ru");
      default:
        return ((a[priceKey] ?? 0) - (b[priceKey] ?? 0)) || a.name.localeCompare(b.name, "ru");
    }
  });
  return arr;
}

function actorSkillTotal(actor, skillKey) {
  if (!actor) return 30;
  const sk = actor.system?.skills?.[skillKey];
  if (sk && Number.isFinite(Number(sk.total))) return Number(sk.total);
  return Number(actor.system?.characteristics?.fel?.total) || 30;
}

function actorInfTotal(actor) {
  return Number(actor?.system?.characteristics?.inf?.total) || 20;
}

function actorAlignmentKey(actor) {
  const race = String(actor?.system?.race || "").trim();
  if (isAeldariBranch(race) || race === "sslyth") return "xenos";
  const raw = String(actor?.system?.alignment || "").toLowerCase();
  if (/лоял|loyal|imp/i.test(raw)) return "loyalist";
  if (/хаос|chaos|heret|khorne|nurgle|tzeentch|slaanesh|undiv/i.test(raw)) return "chaos";
  if (/ксен|xeno|eldar|aeldar|drukh/i.test(raw)) return "xenos";
  return "renegade";
}

function listAvailableShips() {
  const isGM = Boolean(globalThis.game?.user?.isGM);
  const list = (globalThis.game?.actors?.contents || [...(globalThis.game?.actors || [])])
    .filter(a => a && a.type === "ship" && (a.isOwner || isGM));
  list.sort((a, b) => {
    const aRel = a.system?.shipRelation === "player" ? 0 : 1;
    const bRel = b.system?.shipRelation === "player" ? 0 : 1;
    if (aRel !== bRel) return aRel - bRel;
    const aCargo = a.items?.some?.(i => i.type === "cargo") ? 0 : 1;
    const bCargo = b.items?.some?.(i => i.type === "cargo") ? 0 : 1;
    if (aCargo !== bCargo) return aCargo - bCargo;
    return a.name.localeCompare(b.name, "ru");
  });
  return list;
}

function listNegotiatorGroups() {
  const isGM = Boolean(globalThis.game?.user?.isGM);
  const userCharId = globalThis.game?.user?.character?.id || "";
  const allChars = (globalThis.game?.actors?.contents || [...(globalThis.game?.actors || [])])
    .filter(a => a && a.type === "character" && (a.isOwner || isGM));

  const byPriority = (a, b) => {
    if (a.id === userCharId) return -1;
    if (b.id === userCharId) return 1;
    const infDiff = actorInfTotal(b) - actorInfTotal(a);
    if (infDiff !== 0) return infDiff;
    return a.name.localeCompare(b.name, "ru");
  };

  if (!isGM) {
    const owned = [...allChars].sort(byPriority);
    return { groups: owned.length ? [{ label: "Персонажи", items: owned }] : [], flat: owned };
  }

  const players = allChars.filter(a => a.hasPlayerOwner || a.id === userCharId).sort(byPriority);
  const playerIds = new Set(players.map(a => a.id));
  const others = allChars.filter(a => !playerIds.has(a.id)).sort(byPriority);

  const groups = [];
  if (players.length) groups.push({ label: "Персонажи игроков", items: players });
  if (others.length) groups.push({ label: "Прочие персонажи мира", items: others });
  return { groups, flat: [...players, ...others] };
}

function groupMarketsForSelect(markets, selectedKey) {
  const map = new Map();
  for (const m of markets) {
    const g = m.group || (m.isCustom ? "Площадки мира" : "Галактические рынки");
    if (!map.has(g)) map.set(g, []);
    map.get(g).push({ ...m, selected: m.key === selectedKey });
  }
  return [...map.entries()].map(([label, items]) => ({ label, items }));
}

function fmtRarity(r) {
  const n = Number(r) || 0;
  return n > 0 ? `+${n}` : (n < 0 ? `−${Math.abs(n)}` : "0");
}

function defaultWindowPos() {
  return {
    width: Math.min(1260, (globalThis.innerWidth || 1440) - 48),
    height: Math.min(820, (globalThis.innerHeight || 960) - 48)
  };
}

export class TradeExchangeApp extends BaseApp {
  static DEFAULT_OPTIONS = {
    id: "wh-trade-exchange",
    classes: ["warhammer-dbc", "wh-cog", "wh-holo", "wh-trade"],
    position: defaultWindowPos(),
    window: {
      title: "Биржа и Обмен — Торговля, Бартер и Реквизиция",
      resizable: true,
      icon: "fa-solid fa-scale-balanced"
    }
  };

  static PARTS = {
    main: {
      template: "systems/warhammer-dbc/templates/apps/trade-exchange.hbs",
      scrollable: [".tx-body", ".tx-lot-list", ".tx-src-list"]
    }
  };

  constructor(options = {}) {
    const pos = defaultWindowPos();
    super(foundry.utils.mergeObject({ position: pos }, options, { inplace: false }));

    const markets = getActiveTradeMarkets();
    const ships = listAvailableShips();
    const { flat: pcs } = listNegotiatorGroups();
    this._catCache = new Map();
    this.tradeState = {
      tab: options.tab || "deal",
      isWide: false,
      marketKey: options.marketKey || markets[0]?.key || "frontier_port",
      shipId: options.shipId || ships[0]?.id || "",
      negotiatorId: options.negotiatorId || pcs[0]?.id || "",
      recipientId: "",
      relation: 0,
      tactic: "commerce",
      burnInf: 0,
      extraMod: 0,
      brokerMod: 0,
      offerLots: [],
      wantLots: [],
      offerSrc: "hold",
      offerHighOnly: false,
      offerHoldSort: "demand_desc",
      offerInvSort: "price_desc",
      offerHoldQuery: "",
      offerInvQuery: "",
      wantSrc: "arsenal",
      wantCatKey: "weapons",
      wantShipSub: "modules",
      wantCatQuality: "common",
      wantCatSort: "price_asc",
      wantCargoSort: "price_asc",
      wantRespectCap: true,
      wantCatQuery: "",
      wantCargoQuery: "",
      wantName: "Плазмаган / спецснаряжение",
      wantRarity: 2,
      wantQuality: "good",
      wantScale: "single",
      wantQty: 1,
      offerCustomName: "Трофейный предмет / снаряжение",
      offerCustomRarity: 1,
      offerCustomQuality: "common",
      offerCustomQty: 1,
      optsFoldOpen: false,
      modsFoldOpen: false,
      histFoldOpen: false,
      reqRarity: 0,
      reqQuality: "common",
      reqScale: "single",
      reqForged: false,
      reqExtraMod: 0,
      lastOutcome: null,
      dealHistory: []
    };

    this._onMarketsChanged = () => { if (this.rendered) this.render(); };
    this._marketsHookId = globalThis.Hooks?.on?.("warhammerDbc.tradeMarketsChanged", this._onMarketsChanged) ?? null;
  }

  _onClose(options) {
    if (this._marketsHookId != null) {
      try { globalThis.Hooks?.off?.("warhammerDbc.tradeMarketsChanged", this._marketsHookId); } catch { /* ignore */ }
      this._marketsHookId = null;
    }
    return super._onClose?.(options);
  }

  _shipActor() {
    return globalThis.game?.actors?.get?.(this.tradeState.shipId) || listAvailableShips()[0] || null;
  }

  _negotiatorActor() {
    return globalThis.game?.actors?.get?.(this.tradeState.negotiatorId) || listNegotiatorGroups().flat[0] || null;
  }

  _recipientActor() {
    if (this.tradeState.recipientId) {
      const explicit = globalThis.game?.actors?.get?.(this.tradeState.recipientId);
      if (explicit) return explicit;
    }
    return this._negotiatorActor();
  }

  async _loadArsenalCategory(catKey) {
    if (this._catCache.has(catKey)) return this._catCache.get(catKey);
    const meta = GEAR_PACKS.find(p => p.key === catKey) || GEAR_PACKS[0];
    const rawDocs = await packDocs(meta.id).catch(() => []);
    const entries = [];
    for (const doc of rawDocs) {
      if (!doc || !isHouseruleDocAllowed(doc)) continue;
      // Компендиум узлов корабля хранит также 88 торговых грузов — в Бирже они живут на вкладке «Грузы / Рабы»
      if (catKey === "ship-components" && isTradeCargoDoc(doc)) continue;
      const nameRu = gearNameRu(doc.name) || doc.name;
      const baseLot = itemDocToTradeLot(doc, { qty: 1 });
      const effR = effectiveLotRarity(baseLot);
      const chips = gearChips(doc).slice(0, 3).join(" · ");
      entries.push({
        uuid: doc.uuid,
        doc,
        name: nameRu,
        chips,
        rarity: effR,
        rarityText: fmtRarity(effR),
        shipSub: catKey === "ship-components" ? classifyShipEntrySub(doc) : "",
        img: resolveSheetItemIcon(doc),
        searchText: `${nameRu} ${doc.name || ""} ${chips} ${doc.folder?.name || ""}`.toLowerCase()
      });
    }
    entries.sort((a, b) => (a.rarity - b.rarity) || a.name.localeCompare(b.name, "ru"));
    this._catCache.set(catKey, entries);
    return entries;
  }

  _buildHoldLots(ship, market, activeMarkets) {
    const offeredByItem = new Map();
    for (const o of this.tradeState.offerLots) {
      if (o.shipItemId) offeredByItem.set(o.shipItemId, (offeredByItem.get(o.shipItemId) || 0) + (Number(o.qty) || 1));
    }
    const rows = (ship?.items?.filter?.(i => i.type === "cargo") || []).map(it => {
      const s = it.system || {};
      const totalQty = Math.max(1, Number(s.quantity) || 1);
      const inPan = offeredByItem.get(it.id) || 0;
      const avail = Math.max(0, totalQty - inPan);
      const unitLot = {
        name: it.name,
        description: s.description || "",
        cargoType: s.cargoType || "equipment",
        isCargo: true,
        lc: Math.max(1, Number(s.lc) || 1),
        qty: 1,
        rarity: Number(s.rarity ?? 0),
        rarityManual: s.rarityManual !== false,
        quality: s.quality || "common",
        xenos: Boolean(s.xenos),
        astartes: Boolean(s.astartes),
        archeotech: Boolean(s.archeotech),
        contraband: Boolean(s.contraband),
        heretical: Boolean(s.heretical)
      };
      const baseUnit = computeLotBaseValue(unitLot);
      const dem = marketDemandForLot(market, unitLot, "offer", activeMarkets);
      const effUnit = dem.blocked ? 0 : Math.round(baseUnit * dem.mult);
      return {
        id: it.id,
        name: it.name,
        img: resolveCargoIcon(it),
        lc: unitLot.lc,
        totalQty,
        avail,
        inPan,
        rarityNum: unitLot.rarity,
        rarityText: fmtRarity(unitLot.rarity),
        qualityShort: CARGO_QUALITY[unitLot.quality] || unitLot.quality,
        shipSupply: Boolean(s.shipSupply),
        demand: dem,
        showDemand: Boolean(dem?.status && dem.status !== "norm"),
        effUnit,
        effUnitFmt: fmtOc(effUnit),
        canAdd: avail > 0 && !dem.blocked,
        canAddAll: avail > 1 && !dem.blocked,
        searchText: `${it.name} ${unitLot.cargoType} ${dem.label || ""}`.toLowerCase()
      };
    });
    return sortTradeList(rows, this.tradeState.offerHoldSort || "demand_desc", "effUnit");
  }

  _buildInventoryLots(pc, market, activeMarkets) {
    if (!pc) return [];
    const offeredByActorItem = new Map();
    for (const o of this.tradeState.offerLots) {
      if (o.actorItemId) offeredByActorItem.set(o.actorItemId, (offeredByActorItem.get(o.actorItemId) || 0) + (Number(o.qty) || 1));
    }
    const rows = (pc.items?.filter?.(i => TRADABLE_ACTOR_TYPES.has(i.type)) || []).map(it => {
      const qtyRaw = Number(it.system?.quantity);
      const totalQty = (Number.isFinite(qtyRaw) && qtyRaw > 0) ? Math.floor(qtyRaw) : 1;
      const inPan = offeredByActorItem.get(it.id) || 0;
      const avail = Math.max(0, totalQty - inPan);
      const lot = itemDocToTradeLot(it, { actorItemId: it.id, qty: 1 });
      const effR = effectiveLotRarity(lot);
      const baseUnit = computeLotBaseValue(lot);
      const dem = marketDemandForLot(market, lot, "offer", activeMarkets);
      const effUnit = dem.blocked ? 0 : Math.round(baseUnit * dem.mult);
      const chips = gearChips(it).slice(0, 2).join(" · ");
      return {
        id: it.id,
        name: gearNameRu(it.name) || it.name,
        img: resolveSheetItemIcon(it),
        chips,
        totalQty,
        avail,
        rarityNum: effR,
        rarityText: fmtRarity(effR),
        qualityShort: TRADE_QUALITY[lot.quality]?.short || "Comm.Q",
        pricingNote: describeLotPricing(lot),
        demand: dem,
        showDemand: Boolean(dem?.status && dem.status !== "norm"),
        effUnit,
        effUnitFmt: fmtOc(effUnit),
        canAdd: avail > 0 && !dem.blocked,
        canAddAll: avail > 1 && !dem.blocked,
        searchText: `${it.name} ${chips} ${dem.label || ""}`.toLowerCase()
      };
    });
    return sortTradeList(rows, this.tradeState.offerInvSort || "price_desc", "effUnit");
  }

  async _prepareContext() {
    await ensureStyle("trade");
    const st = this.tradeState;
    const isGM = Boolean(globalThis.game?.user?.isGM);
    const activeMarkets = getActiveTradeMarkets();
    if (!activeMarkets.some(m => m.key === st.marketKey)) {
      st.marketKey = activeMarkets[0]?.key || "frontier_port";
    }

    const ships = listAvailableShips();
    const { groups: rawNegGroups, flat: pcs } = listNegotiatorGroups();
    const ship = this._shipActor();
    if (ship && !ships.some(s => s.id === st.shipId)) st.shipId = ship.id;
    const pc = this._negotiatorActor();
    if (pc && !pcs.some(a => a.id === st.negotiatorId)) st.negotiatorId = pc.id;
    if (st.recipientId && !pcs.some(a => a.id === st.recipientId)) st.recipientId = "";
    const recip = this._recipientActor();

    const negInf = pc ? actorInfTotal(pc) : 25;
    const negAlign = pc ? actorAlignmentKey(pc) : "renegade";
    const tacMeta = TRADE_TACTICS[st.tactic] || TRADE_TACTICS.commerce;
    const negSkill = pc ? actorSkillTotal(pc, tacMeta.skill) : 40;

    const deal = computeBarterDeal({
      marketKey: st.marketKey,
      markets: activeMarkets,
      relation: st.relation,
      tactic: st.tactic,
      negotiatorInf: negInf,
      actorAlignment: negAlign,
      offerLots: st.offerLots,
      wantLots: st.wantLots,
      burnInf: st.burnInf,
      extraMod: st.extraMod
    });

    const playerTarget = negSkill + deal.totalMod;
    const brokerTarget = deal.market.brokerSkill + (Number(st.brokerMod) || 0);
    const effectiveMaxRarity = Math.min(5, deal.market.maxRarity + Math.max(0, Number(st.relation) || 0));
    const spreadMult = 1 + (deal.effectiveSpreadPct / 100);

    // Декорируем лоты в чашах (выбор качества + маркер ручной цены + форматирование ОЦ)
    const decorateLot = (item) => {
      const canQual = item.kind !== "service";
      const curQ = item.quality || "common";
      return {
        ...item,
        canQual,
        effectiveValueFmt: fmtOc(item.effectiveValue),
        pricingNote: describeLotPricing(item),
        isCustomPrice: Number.isFinite(Number(item.customUnitValue)) && Number(item.customUnitValue) > 0,
        qualOpts: canQual
          ? Object.values(TRADE_QUALITY).map(q => ({ key: q.key, short: q.short, selected: q.key === curQ }))
          : []
      };
    };
    const dealView = {
      ...deal,
      offerEffectiveFmt: fmtOc(deal.offerEffective),
      wantEffectiveFmt: fmtOc(deal.wantEffective),
      shortfallFmt: fmtOc(deal.shortfall),
      surplusFmt: fmtOc(deal.surplus),
      offerItems: deal.offerItems.map(decorateLot),
      wantItems: deal.wantItems.map(decorateLot)
    };

    const allHoldLots = this._buildHoldLots(ship, deal.market, activeMarkets);
    const holdLots = st.offerHighOnly ? allHoldLots.filter(h => h.demand.mult >= 1.15 && h.canAdd) : allHoldLots;
    const invLots = this._buildInventoryLots(pc, deal.market, activeMarkets);

    // Встроенный каталог Арсенала для правой чаши
    const isShipCat = st.wantCatKey === "ship-components";
    const shipSub = st.wantShipSub || "modules";
    let arsenalItems = [];
    let arsenalHiddenCap = 0;
    if (st.tab === "deal" && st.wantSrc === "arsenal") {
      const rawEntries = await this._loadArsenalCategory(st.wantCatKey);
      for (const e of rawEntries) {
        if (isShipCat) {
          if (shipSub === "modules" && e.shipSub === "hull") continue;
          if (shipSub !== "modules" && e.shipSub !== shipSub) continue;
        }
        const overCap = e.rarity > effectiveMaxRarity;
        if (st.wantRespectCap && overCap) {
          arsenalHiddenCap++;
          continue;
        }
        const unitLot = itemDocToTradeLot(e.doc, { qualityOverride: st.wantCatQuality || "common", qty: 1 });
        const base = computeLotBaseValue(unitLot);
        const dem = marketDemandForLot(deal.market, unitLot, "want", activeMarkets);
        const buyUnit = dem.blocked ? 0 : Math.max(1, Math.round(base * dem.mult * spreadMult));
        arsenalItems.push({
          uuid: e.uuid,
          name: e.name,
          img: e.img,
          chips: e.chips,
          rarityNum: e.rarity,
          rarityText: e.rarityText,
          pricingNote: describeLotPricing(unitLot),
          overCap,
          demand: dem,
          showDemand: Boolean(dem?.status && dem.status !== "norm"),
          buyUnit,
          buyUnitFmt: fmtOc(buyUnit),
          canAdd: !dem.blocked,
          searchText: e.searchText
        });
      }
      arsenalItems = sortTradeList(arsenalItems, st.wantCatSort || "price_asc", "buyUnit");
    }

    // Встроенный каталог Грузов / Рабов для правой чаши
    const cargoBuyLots = (st.tab === "deal" && st.wantSrc === "cargo")
      ? sortTradeList(SHIP_CARGO_PRESETS.map((p, idx) => {
          const ps = p.system || {};
          const lot = {
            name: p.name, description: ps.description || "", cargoType: ps.cargoType || "equipment",
            isCargo: true, lc: ps.lc || 1, qty: 1, rarity: ps.rarity ?? 0, rarityManual: true,
            quality: ps.quality || "common", xenos: Boolean(ps.xenos), astartes: Boolean(ps.astartes),
            archeotech: Boolean(ps.archeotech), contraband: Boolean(ps.contraband), heretical: Boolean(ps.heretical)
          };
          const base = computeLotBaseValue(lot);
          const dem = marketDemandForLot(deal.market, lot, "want", activeMarkets);
          const buyUnit = dem.blocked ? 0 : Math.max(1, Math.round(base * dem.mult * spreadMult));
          return {
            idx,
            name: p.name,
            img: resolveCargoIcon({ name: p.name, img: p.img, system: ps }),
            lc: lot.lc,
            rarityNum: lot.rarity,
            rarityText: fmtRarity(lot.rarity),
            demand: dem,
            showDemand: Boolean(dem?.status && dem.status !== "norm"),
            buyUnit,
            buyUnitFmt: fmtOc(buyUnit),
            canAdd: !dem.blocked,
            searchText: `${p.name} ${ps.description || ""} ${ps.cargoType || ""}`.toLowerCase()
          };
        }), st.wantCargoSort || "price_asc", "buyUnit")
      : [];

    const marketGroups = groupMarketsForSelect(activeMarkets, st.marketKey);
    const negotiatorGroups = rawNegGroups.map(g => ({
      label: g.label,
      items: g.items.map(a => ({ id: a.id, name: a.name, selected: a.id === st.negotiatorId, inf: actorInfTotal(a) }))
    }));
    const recipientGroups = rawNegGroups.map(g => ({
      label: g.label,
      items: g.items.map(a => ({ id: a.id, name: a.name, selected: a.id === st.recipientId }))
    }));

    const reqCalc = computeRequisitionCheck({
      inf: negInf,
      rarity: st.reqRarity,
      quality: st.reqQuality,
      scale: st.reqScale,
      marketKey: st.marketKey,
      markets: activeMarkets,
      alignment: negAlign,
      forgedDocs: st.reqForged,
      extraMod: st.reqExtraMod
    });

    const marketsView = activeMarkets.map(m => {
      const highs = Object.entries(m.demand || {})
        .filter(([, v]) => v >= 1.25)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([k, v]) => `${DEMAND_CATEGORY_LABELS[k] || k} ×${v.toFixed(2)}`);
      const lows = Object.entries(m.demand || {})
        .filter(([, v]) => v <= 0.65)
        .sort((a, b) => a[1] - b[1])
        .slice(0, 3)
        .map(([k, v]) => (v === 0 ? `${DEMAND_CATEGORY_LABELS[k] || k} (запрет)` : `${DEMAND_CATEGORY_LABELS[k] || k} ×${v.toFixed(2)}`));
      return {
        ...m,
        spreadPct: Math.round(m.spread * 100),
        policyLabel: m.reqPolicy === "forbidden" ? "Только Бартер" : m.reqPolicy === "chaos_only" ? "Бартер / Дань Хаоса" : "Реквизиция (своим) / Бартер",
        policyTone: m.reqPolicy === "forbidden" ? "barter" : m.reqPolicy === "chaos_only" ? "chaos" : "imperial",
        highsText: highs.join(" · "),
        lowsText: lows.join(" · "),
        selected: m.key === st.marketKey,
        canEdit: isGM,
        delTitle: m.overridesBuiltin ? "Сбросить к базовым параметрам системы" : "Удалить площадку из этого мира"
      };
    });

    const meterPct = Math.max(0, Math.min(100, Math.round((deal.coveragePct / 140) * 100)));

    return {
      st,
      isGM,
      hiddenCount: hiddenBuiltinCount(),
      ships: ships.map(s => ({ id: s.id, name: s.name, selected: s.id === st.shipId, lcUsed: s.system?.derived?.lc?.used ?? 0, lcMax: s.system?.derived?.lc?.max ?? 0 })),
      negotiatorGroups,
      recipientGroups,
      hasNegotiators: pcs.length > 0,
      shipName: ship?.name || "— нет корабля —",
      negName: pc?.name || "Переговорщик",
      recipName: recip?.name || pc?.name || "Переговорщик",
      negInf,
      negAlignLabel: ALIGN_LABELS[negAlign] || "Ренегат",
      negSkill,
      playerTarget,
      brokerTarget,
      effectiveMaxRarity,
      deal: dealView,
      meterPct,
      holdCount: allHoldLots.length,
      invCount: invLots.length,
      holdLots,
      invLots,
      isShipCat,
      offerHoldSortOpts: OFFER_SORT_OPTIONS.map(o => ({ ...o, selected: o.key === (st.offerHoldSort || "demand_desc") })),
      offerInvSortOpts: OFFER_SORT_OPTIONS.map(o => ({ ...o, selected: o.key === (st.offerInvSort || "price_desc") })),
      wantCatSortOpts: WANT_SORT_OPTIONS.map(o => ({ ...o, selected: o.key === (st.wantCatSort || "price_asc") })),
      wantCargoSortOpts: WANT_SORT_OPTIONS.map(o => ({ ...o, selected: o.key === (st.wantCargoSort || "price_asc") })),
      shipSubOpts: SHIP_SUB_OPTIONS.map(o => ({ ...o, selected: o.key === shipSub })),
      arsenalCats: TX_CAT_META.map(c => ({ ...c, active: c.key === st.wantCatKey })),
      arsenalItems,
      arsenalHiddenCap,
      cargoBuyLots,
      marketGroups,
      relations: TRADE_RELATIONS.map(r => ({ ...r, selected: r.val === Number(st.relation) })),
      activeRelationLabel: (TRADE_RELATIONS.find(r => r.val === Number(st.relation)) || TRADE_RELATIONS[2]).label,
      tactics: Object.values(TRADE_TACTICS).map(t => ({ ...t, selected: t.key === st.tactic, skillVal: pc ? actorSkillTotal(pc, t.skill) : 40 })),
      rarities: TRADE_RARITY_TABLE.map(r => {
        const searchSigned = r.searchMod > 0 ? `+${r.searchMod}` : (r.searchMod < 0 ? `−${Math.abs(r.searchMod)}` : "0");
        return {
          ...r,
          reqModSigned: r.reqMod > 0 ? `+${r.reqMod}` : (r.reqMod < 0 ? `−${Math.abs(r.reqMod)}` : "0"),
          accessTip: `Поиск (Inquiry): ${searchSigned}${r.minInf ? ` · Реком. Inf ${r.minInf}+` : ""} · 1 шт. = ${r.unit} ОЦ · 1 LC = ${r.lc} ОЦ`,
          tone: r.r <= -2 ? "abundant" : r.r <= 0 ? "common" : r.r <= 2 ? "rare" : "relic",
          selectedWant: r.r === Number(st.wantRarity),
          selectedOffer: r.r === Number(st.offerCustomRarity),
          selectedReq: r.r === Number(st.reqRarity)
        };
      }),
      codexLegend: [
        { term: "ОЦ (Очки Ценности)", text: "мера бартерного обмена там, где имперская реквизиция не действует (вольные порты, фронтир, чёрный рынок)." },
        { term: "Рекв.", text: "модификатор к тесту Реквизиции от Inf (действует лишь в своей юрисдикции: лоялисты на имперских рынках; Хаос — дань −10)." },
        { term: "1 шт. / 1 LC", text: "база для 1 предмета обычного качества (Comm.Q) или 1 ед. корабельного трюма (LC — Load Capacity) оптового груза." },
        { term: "Где найти", text: "условие доступа: для R +1..+5 нужен указанный Inf, тест Inquiry или брокер; при Отношении +1/+2 лимит редкости рынка растёт на +1/+2." }
      ],
      codexFormula: {
        steps: [
          { k: "Личное:", v: "База (1 шт.) × Класс (патроны ×0.30, гранаты ×0.35, спец ×1.45, тяж. ×1.85–2.30, щиты ×2.20, силов. броня ×2.80–4.20) × Происхождение × Качество" },
          { k: "Ксено / Астартес:", v: "Галактический порог редкости (боевой ксенотех / Астартес не ниже R +1, археотех R +3) + множитель редкости (×1.25..×1.75)" },
          { k: "Груз (LC):", v: "База (1 LC) × LC × Качество × Кол-во (1 LC ≈ 10× обычного предмета)" },
          { k: "Узлы корабля:", v: "Пустотный масштаб от класса узла (1 150..3 000 ОЦ), очков SP, места/энергии и R (макробатарея ≈ 4 500+ ОЦ, корпус корабля ≈ 60 000+ ОЦ)" },
          { k: "Отдаём / Получаем:", v: "Отдаём × Спрос (0.30..1.60) · Получаем × Дефицит (0.85..1.15) × (1 + Маржа ± Отношение)" }
        ],
        qualities: Object.values(TRADE_QUALITY).map(q => ({
          short: q.short,
          label: q.label,
          multText: `×${q.mult}`,
          reqModSigned: q.reqMod > 0 ? `+${q.reqMod}` : (q.reqMod < 0 ? `−${Math.abs(q.reqMod)}` : "0")
        })),
        scales: Object.values(TRADE_SCALES).map(s => ({
          short: s.key === "single" ? "1 шт." : s.key === "pair" ? "2–3 шт." : s.key === "squad" ? "5–10 шт." : s.key === "platoon" ? "20–30 шт." : s.key === "company" ? "100 шт." : "Груз LC",
          label: s.label,
          multText: s.isCargo ? "по LC" : `×${s.mult}`,
          reqModSigned: s.reqMod > 0 ? `+${s.reqMod}` : (s.reqMod < 0 ? `−${Math.abs(s.reqMod)}` : "0")
        })),
        balances: [
          { range: "≥140%", mod: "+25", text: "Щедрое перепокрытие — авто-согласие (если не Вражда)", tone: "hi" },
          { range: "120–139%", mod: "+20", text: "Выгодное для торговца предложение", tone: "hi" },
          { range: "108–119%", mod: "+10", text: "Хороший запас сверху", tone: "hi" },
          { range: "95–107%", mod: "0", text: "Равноценный обмен", tone: "norm" },
          { range: "80–94%", mod: "−10", text: "Недоплата — жёсткий торг", tone: "warn" },
          { range: "60–79%", mod: "−25", text: "Сильный демпинг", tone: "lo" },
          { range: "<60%", mod: "−40", text: "Оскорбительно мало", tone: "lo" }
        ],
        notes: [
          "Вес имени (Inf): каждые +10 сверх 20 дают +5 к торгу (до +10 на чужом рынке, +15 при Запугивании, +20 в своей юрисдикции). Гарантия (−1..3 Inf) даёт +10 за очко.",
          "Ориентир масштабов: Силовой меч Good.Q ≈ 300–380 ОЦ (≈ 1 LC медпакетов R 0), а базовая корабельная Макробатарея ≈ 4 500+ ОЦ (≈ 15 силовых мечей или крупный груз трофеев / флотский контракт)."
        ]
      },
      qualities: Object.values(TRADE_QUALITY).map(q => ({
        ...q,
        selectedWant: q.key === st.wantQuality,
        selectedOffer: q.key === st.offerCustomQuality,
        selectedCat: q.key === st.wantCatQuality,
        selectedReq: q.key === st.reqQuality
      })),
      scales: Object.values(TRADE_SCALES).filter(s => !s.isCargo).map(s => ({ ...s, selectedWant: s.key === st.wantScale, selectedReq: s.key === st.reqScale })),
      servicesAll: TRADE_SERVICES.map(s => {
        const buyValue = Math.max(1, Math.round(s.value * spreadMult));
        return { ...s, buyValue, buyValueFmt: fmtOc(buyValue) };
      }),
      servicesOffer: TRADE_SERVICES.filter(s => s.canOffer).map(s => ({ ...s, valueFmt: fmtOc(s.value) })),
      reqCalc,
      marketsView,
      complications: TRADE_COMPLICATIONS,
      canAutoBalance: deal.shortfall > 0 && allHoldLots.some(h => h.canAdd && !h.shipSupply),
      canCommit: Boolean(deal.offerItems.length || deal.wantItems.length) && Boolean(ship?.isOwner || pc?.isOwner || recip?.isOwner || isGM)
    };
  }

  _applyDomFilter(el, scope, query) {
    const q = String(query || "").trim().toLowerCase();
    const list = el.querySelector(`.tx-src-list[data-tx-list="${scope}"]`);
    if (!list) return;
    let shown = 0;
    for (const row of list.querySelectorAll(".tx-src-row")) {
      const hay = row.dataset.search || "";
      const ok = !q || hay.includes(q);
      row.hidden = !ok;
      if (ok) shown++;
    }
    const emptyEl = list.querySelector(".tx-filter-empty");
    if (emptyEl) emptyEl.hidden = shown > 0;
  }

  async _onRender(ctx, opts) {
    await super._onRender(ctx, opts);
    const el = this.element;
    if (!el) return;
    decorateCogFrame(el);

    // Восстанавливаем активные фильтры поиска без сброса при перерисовке
    this._applyDomFilter(el, "hold", this.tradeState.offerHoldQuery);
    this._applyDomFilter(el, "inv", this.tradeState.offerInvQuery);
    this._applyDomFilter(el, "arsenal", this.tradeState.wantCatQuery);
    this._applyDomFilter(el, "cargo", this.tradeState.wantCargoQuery);

    if (el.dataset.txDelegated === "1") return;
    el.dataset.txDelegated = "1";

    el.addEventListener("toggle", (ev) => {
      const det = ev.target;
      if (!det?.dataset?.txFold) return;
      if (det.dataset.txFold === "opts") this.tradeState.optsFoldOpen = Boolean(det.open);
      if (det.dataset.txFold === "mods") this.tradeState.modsFoldOpen = Boolean(det.open);
      if (det.dataset.txFold === "hist") this.tradeState.histFoldOpen = Boolean(det.open);
    }, true);

    el.addEventListener("input", (ev) => {
      const inp = ev.target?.closest?.("[data-tx-filter]");
      if (!inp || !el.contains(inp)) return;
      const scope = inp.dataset.txFilter;
      const val = inp.value || "";
      if (scope === "hold") this.tradeState.offerHoldQuery = val;
      if (scope === "inv") this.tradeState.offerInvQuery = val;
      if (scope === "arsenal") this.tradeState.wantCatQuery = val;
      if (scope === "cargo") this.tradeState.wantCargoQuery = val;
      this._applyDomFilter(el, scope, val);
    });

    el.addEventListener("change", (ev) => {
      const qSel = ev.target?.closest?.("[data-lot-qual]");
      if (qSel && el.contains(qSel)) {
        const arr = qSel.dataset.lotSide === "offer" ? this.tradeState.offerLots : this.tradeState.wantLots;
        const item = arr.find(x => x.id === qSel.dataset.lotId);
        if (item) {
          item.quality = qSel.value || "common";
          this.tradeState.lastOutcome = null;
          this.render();
        }
        return;
      }

      const target = ev.target?.closest?.("[data-tx-field]");
      if (!target || !el.contains(target)) return;
      const f = target.dataset.txField;
      const val = target.type === "checkbox" ? target.checked : target.value;
      if (["relation", "burnInf", "extraMod", "brokerMod", "wantRarity", "wantQty", "offerCustomRarity", "offerCustomQty", "reqRarity", "reqExtraMod"].includes(f)) {
        this.tradeState[f] = Number(val) || 0;
      } else {
        this.tradeState[f] = val;
      }
      if (f === "shipId") this.tradeState.offerLots = this.tradeState.offerLots.filter(l => !l.shipItemId);
      if (f === "negotiatorId") this.tradeState.offerLots = this.tradeState.offerLots.filter(l => !l.actorItemId);
      if (["marketKey", "shipId", "negotiatorId", "relation", "tactic"].includes(f)) this.tradeState.lastOutcome = null;
      this.render();
    });

    el.addEventListener("click", (ev) => {
      const btn = ev.target?.closest?.("button");
      if (!btn || !el.contains(btn) || btn.disabled) return;

      if (btn.dataset.txTab) { this.tradeState.tab = btn.dataset.txTab; this.render(); return; }
      if (btn.dataset.offerSrc) { this.tradeState.offerSrc = btn.dataset.offerSrc; this.render(); return; }
      if (btn.dataset.wantSrc) { this.tradeState.wantSrc = btn.dataset.wantSrc; this.render(); return; }
      if (btn.dataset.wantCat) { this.tradeState.wantCatKey = btn.dataset.wantCat; this.render(); return; }

      if (btn.dataset.pickMarket) {
        this.tradeState.marketKey = btn.dataset.pickMarket;
        this.tradeState.tab = "deal";
        this.tradeState.lastOutcome = null;
        this.render();
        return;
      }
      if (btn.dataset.txAddMarket) { this._editMarket(null); return; }
      if (btn.dataset.editMarket) { this._editMarket(resolveMarket(btn.dataset.editMarket, getActiveTradeMarkets())); return; }
      if (btn.dataset.delMarket) { this._removeWorldMarket(btn.dataset.delMarket); return; }
      if (btn.dataset.hideMarket) { this._hideBuiltinMarket(btn.dataset.hideMarket); return; }
      if (btn.dataset.txRestoreMarkets) { restoreAllHiddenMarkets().then(() => this.render()); return; }

      if (btn.dataset.addHold) { this._addHoldItem(btn.dataset.addHold, 1); return; }
      if (btn.dataset.addHoldAll) { this._addHoldItem(btn.dataset.addHoldAll, Infinity); return; }
      if (btn.dataset.addInv) { this._addInventoryItem(btn.dataset.addInv, 1); return; }
      if (btn.dataset.addInvAll) { this._addInventoryItem(btn.dataset.addInvAll, Infinity); return; }
      if (btn.dataset.addOfferService) { this._addServiceLot("offer", btn.dataset.addOfferService); return; }
      if (btn.dataset.txAddOfferCustom) { this._addCustomOffer(el); return; }

      if (btn.dataset.addArsenal) { this._addArsenalItem(btn.dataset.addArsenal); return; }
      if (btn.dataset.addWantCargo != null) { this._addWantCargoPreset(Number(btn.dataset.addWantCargo)); return; }
      if (btn.dataset.addWantService) { this._addServiceLot("want", btn.dataset.addWantService); return; }
      if (btn.dataset.txAddWantCustom) { this._addCustomWant(el); return; }

      if (btn.dataset.txLib) { this._openTradeLibrary("want", btn.dataset.txLib); return; }
      if (btn.dataset.txOfferLib) { this._openTradeLibrary("offer", btn.dataset.txOfferLib); return; }

      if (btn.dataset.lotPrice) { this._editLotCustomPrice(btn.dataset.lotSide, btn.dataset.lotId); return; }
      if (btn.dataset.lotStep) {
        const { lotSide, lotId, lotStep } = btn.dataset;
        const arr = lotSide === "offer" ? this.tradeState.offerLots : this.tradeState.wantLots;
        const item = arr.find(x => x.id === lotId);
        if (!item) return;
        const next = (Number(item.qty) || 1) + (Number(lotStep) || 0);
        if (next <= 0) {
          const idx = arr.indexOf(item);
          if (idx >= 0) arr.splice(idx, 1);
        } else {
          item.qty = item.maxQty ? Math.min(item.maxQty, next) : next;
        }
        this.tradeState.lastOutcome = null;
        this.render();
        return;
      }
      if (btn.dataset.lotDel) {
        const key = btn.dataset.lotSide === "offer" ? "offerLots" : "wantLots";
        this.tradeState[key] = this.tradeState[key].filter(x => x.id !== btn.dataset.lotId);
        this.tradeState.lastOutcome = null;
        this.render();
        return;
      }
      if (btn.dataset.txClearSide) {
        if (btn.dataset.txClearSide === "offer") this.tradeState.offerLots = [];
        else this.tradeState.wantLots = [];
        this.tradeState.lastOutcome = null;
        this.render();
        return;
      }
      if (btn.dataset.txAct === "toggle-high") {
        this.tradeState.offerHighOnly = !this.tradeState.offerHighOnly;
        this.render();
        return;
      }
      if (btn.dataset.txAct === "expand") { this._toggleExpand(); return; }
      if (btn.dataset.txAct === "autobalance") { this._autoBalanceFromHold(); return; }
      if (btn.dataset.txAct === "clear") {
        this.tradeState.offerLots = [];
        this.tradeState.wantLots = [];
        this.tradeState.lastOutcome = null;
        this.render();
        return;
      }
      if (btn.dataset.txAct === "haggle") { this._rollHaggle(); return; }
      if (btn.dataset.txAct === "complication") { this._rollComplication(); return; }
      if (btn.dataset.txAct === "commit") { this._commitDeal(); return; }
      if (btn.dataset.txAct === "req-roll") { this._rollRequisition(); }
    });
  }

  _toggleExpand() {
    this.tradeState.isWide = !this.tradeState.isWide;
    const vw = globalThis.innerWidth || 1440;
    const vh = globalThis.innerHeight || 960;
    if (this.tradeState.isWide) {
      this.setPosition({
        width: Math.round(vw * 0.96),
        height: Math.round(vh * 0.94),
        left: Math.round(vw * 0.02),
        top: Math.round(vh * 0.03)
      });
    } else {
      const def = defaultWindowPos();
      this.setPosition({
        width: def.width,
        height: def.height,
        left: Math.max(16, Math.round((vw - def.width) / 2)),
        top: Math.max(16, Math.round((vh - def.height) / 2))
      });
    }
    this.render();
  }

  async _editLotCustomPrice(side, lotId) {
    const arr = side === "offer" ? this.tradeState.offerLots : this.tradeState.wantLots;
    const lot = arr.find(x => x.id === lotId);
    if (!lot) return;
    const curAuto = Math.round(computeLotBaseValue({ ...lot, customUnitValue: null, qty: 1 }));
    const curVal = Number.isFinite(Number(lot.customUnitValue)) && Number(lot.customUnitValue) > 0
      ? Math.round(Number(lot.customUnitValue))
      : curAuto;

    let applied = null;
    await new Promise((resolve) => {
      new WhDialog({
        title: `Договорная цена (ОЦ / шт.): ${lot.name}`,
        content: `<div class="tx-ed-form">
          <p style="margin:0;font-size:12px;">Авторасчёт базы за 1 ед.: <b>${curAuto} ОЦ</b> (с учётом спроса и маржи площадки).</p>
          <label><span>Ручная базовая цена за 1 ед. (ОЦ)</span>
            <input type="number" name="customUnit" value="${curVal}" min="1" max="2000000" step="1"/>
          </label>
        </div>`,
        buttons: {
          ok: {
            label: "Применить",
            default: true,
            callback: (html) => {
              const root = html instanceof HTMLElement ? html : html?.[0];
              const v = Number(root?.querySelector("[name='customUnit']")?.value);
              if (Number.isFinite(v) && v > 0) applied = Math.round(v);
              resolve();
            }
          },
          reset: {
            label: "Сбросить на авто",
            callback: () => { applied = 0; resolve(); }
          },
          cancel: { label: "Отмена", callback: () => resolve() }
        },
        close: () => resolve()
      }, { classes: ["warhammer-dbc", "wh-cog", "wh-holo", "wh-trade-ed"], width: 390 }).render(true);
    });

    if (applied === null) return;
    if (applied === 0) delete lot.customUnitValue;
    else lot.customUnitValue = applied;
    this.tradeState.lastOutcome = null;
    this.render();
  }

  async _autoBalanceFromHold() {
    const activeMarkets = getActiveTradeMarkets();
    const ship = this._shipActor();
    const pc = this._negotiatorActor();
    const deal = computeBarterDeal({
      marketKey: this.tradeState.marketKey,
      markets: activeMarkets,
      relation: this.tradeState.relation,
      tactic: this.tradeState.tactic,
      negotiatorInf: pc ? actorInfTotal(pc) : 25,
      actorAlignment: pc ? actorAlignmentKey(pc) : "renegade",
      offerLots: this.tradeState.offerLots,
      wantLots: this.tradeState.wantLots,
      burnInf: this.tradeState.burnInf,
      extraMod: this.tradeState.extraMod
    });
    if (deal.shortfall <= 0) {
      return globalThis.ui?.notifications?.info?.("Предложение уже покрывает запрос.");
    }
    const holdLots = this._buildHoldLots(ship, deal.market, activeMarkets);
    const suggestion = suggestAutoBalanceOffer({ holdLots, shortfall: deal.shortfall });
    if (!suggestion.picks.length) {
      return globalThis.ui?.notifications?.warn?.("В трюме нет доступного коммерческого груза для автоподбора.");
    }
    for (const p of suggestion.picks) {
      this._addHoldItem(p.id, p.qty, { silentRender: true });
    }
    this.tradeState.lastOutcome = null;
    globalThis.ui?.notifications?.info?.(`Автоподбор добавил ${suggestion.picks.length} поз. из трюма (+${suggestion.totalAdded} ОЦ).`);
    this.render();
  }

  async _editMarket(existing) {
    const saved = await openMarketEditorDialog(existing);
    if (!saved) return;
    this.tradeState.marketKey = saved.key;
    this.tradeState.lastOutcome = null;
    globalThis.ui?.notifications?.info?.(`Площадка «${saved.short}» сохранена для текущего мира.`);
    this.render();
  }

  async _removeWorldMarket(key) {
    const m = resolveMarket(key, getActiveTradeMarkets());
    const ok = await WhDialog.confirm({
      title: m.overridesBuiltin ? `Сбросить «${m.short}»` : `Удалить площадку «${m.short}»`,
      content: m.overridesBuiltin
        ? `<p>Сбросить локальные правки для «<b>${esc(m.name)}</b>» к базовым значениям системы?</p>`
        : `<p>Удалить площадку «<b>${esc(m.name)}</b>» из настроек этого мира?</p>`
    });
    if (!ok) return;
    await deleteWorldMarket(key);
    this.render();
  }

  async _hideBuiltinMarket(key) {
    const active = getActiveTradeMarkets();
    if (active.length <= 1) {
      return globalThis.ui?.notifications?.warn?.("Нельзя скрыть последнюю доступную торговую площадку.");
    }
    await toggleHideBuiltinMarket(key, true);
    this.render();
  }

  async _openTradeLibrary(side = "want", initialTab = "weapons") {
    const activeMarkets = getActiveTradeMarkets();
    const market = resolveMarket(this.tradeState.marketKey, activeMarkets);
    const { openArsenalBrowser } = await import("../sheets/character/picker-gear.mjs");
    return openArsenalBrowser({
      actor: this._negotiatorActor(),
      title: side === "want"
        ? `Библиотека Арсенала → Запрос (${market.short})`
        : `Библиотека Арсенала → Предложение (${market.short})`,
      initialTab,
      includeShip: true,
      tradeSide: side,
      market,
      markets: activeMarkets,
      pickLabel: side === "want" ? "+ В запрос" : "+ В чашу",
      onPick: (doc, { quality, scale, qty } = {}) => {
        const lot = {
          id: nextId(),
          ...itemDocToTradeLot(doc, { qualityOverride: quality, scale, qty })
        };
        const targetArr = side === "want" ? this.tradeState.wantLots : this.tradeState.offerLots;
        const dup = targetArr.find(x => x.itemUuid && x.itemUuid === lot.itemUuid && x.quality === lot.quality && x.scale === lot.scale);
        if (dup) dup.qty = (Number(dup.qty) || 1) + (Number(lot.qty) || 1);
        else targetArr.push(lot);
        this.tradeState.lastOutcome = null;
        globalThis.ui?.notifications?.info?.(`${lot.name} — добавлено ${side === "want" ? "в запрос" : "в предложение"}.`);
        this.render();
      }
    });
  }

  _addHoldItem(itemId, addQty = 1, { silentRender = false } = {}) {
    const ship = this._shipActor();
    const it = ship?.items?.get?.(itemId);
    if (!it) return;
    const s = it.system || {};
    const maxQty = Math.max(1, Number(s.quantity) || 1);
    const existing = this.tradeState.offerLots.find(l => l.shipItemId === itemId);
    if (existing) {
      const next = addQty === Infinity ? maxQty : Math.min(maxQty, (Number(existing.qty) || 1) + addQty);
      existing.qty = next;
    } else {
      const take = addQty === Infinity ? maxQty : Math.min(maxQty, Math.max(1, addQty));
      this.tradeState.offerLots.push({
        id: nextId(),
        shipItemId: it.id,
        name: it.name,
        description: s.description || "",
        cargoType: s.cargoType || "equipment",
        isCargo: true,
        lc: Math.max(1, Number(s.lc) || 1),
        qty: take,
        maxQty,
        rarity: Number(s.rarity ?? 0),
        rarityManual: s.rarityManual !== false,
        quality: s.quality || "common",
        xenos: Boolean(s.xenos),
        astartes: Boolean(s.astartes),
        archeotech: Boolean(s.archeotech),
        contraband: Boolean(s.contraband),
        heretical: Boolean(s.heretical)
      });
    }
    this.tradeState.lastOutcome = null;
    if (!silentRender) this.render();
  }

  _addInventoryItem(itemId, addQty = 1) {
    const pc = this._negotiatorActor();
    const it = pc?.items?.get?.(itemId);
    if (!it) return;
    const qtyRaw = Number(it.system?.quantity);
    const maxQty = (Number.isFinite(qtyRaw) && qtyRaw > 0) ? Math.floor(qtyRaw) : 1;
    const existing = this.tradeState.offerLots.find(l => l.actorItemId === itemId);
    if (existing) {
      existing.qty = addQty === Infinity ? maxQty : Math.min(maxQty, (Number(existing.qty) || 1) + addQty);
    } else {
      const take = addQty === Infinity ? maxQty : Math.min(maxQty, Math.max(1, addQty));
      this.tradeState.offerLots.push({
        id: nextId(),
        maxQty,
        ...itemDocToTradeLot(it, { actorItemId: it.id, qty: take })
      });
    }
    this.tradeState.lastOutcome = null;
    this.render();
  }

  async _addArsenalItem(uuid) {
    const entries = await this._loadArsenalCategory(this.tradeState.wantCatKey);
    const found = entries.find(e => e.uuid === uuid);
    const doc = found?.doc || await fromUuid(uuid).catch(() => null);
    if (!doc) return;
    const qual = this.tradeState.wantCatQuality || "common";
    const lot = {
      id: nextId(),
      ...itemDocToTradeLot(doc, { qualityOverride: qual, qty: 1 })
    };
    const dup = this.tradeState.wantLots.find(x => x.itemUuid && x.itemUuid === lot.itemUuid && x.quality === lot.quality && x.scale === lot.scale);
    if (dup) dup.qty = (Number(dup.qty) || 1) + 1;
    else this.tradeState.wantLots.push(lot);
    this.tradeState.lastOutcome = null;
    this.render();
  }

  _addWantCargoPreset(presetIdx) {
    const preset = SHIP_CARGO_PRESETS[presetIdx];
    if (!preset) return;
    const dup = this.tradeState.wantLots.find(x => x.isCargo && x.presetIdx === presetIdx);
    if (dup) {
      dup.qty = (Number(dup.qty) || 1) + 1;
    } else {
      const ps = preset.system || {};
      this.tradeState.wantLots.push({
        id: nextId(),
        presetIdx,
        name: preset.name,
        description: ps.description || "",
        cargoType: ps.cargoType,
        isCargo: true,
        lc: ps.lc || 1,
        qty: 1,
        rarity: ps.rarity ?? 0,
        rarityManual: true,
        quality: ps.quality || "common",
        xenos: Boolean(ps.xenos),
        astartes: Boolean(ps.astartes),
        archeotech: Boolean(ps.archeotech),
        contraband: Boolean(ps.contraband),
        heretical: Boolean(ps.heretical)
      });
    }
    this.tradeState.lastOutcome = null;
    this.render();
  }

  _addServiceLot(side, serviceKey) {
    const srv = TRADE_SERVICE_BY_KEY[serviceKey];
    if (!srv) return;
    const arr = side === "offer" ? this.tradeState.offerLots : this.tradeState.wantLots;
    const dup = arr.find(x => x.kind === "service" && x.serviceKey === serviceKey);
    if (dup) dup.qty = (Number(dup.qty) || 1) + 1;
    else arr.push({ id: nextId(), kind: "service", serviceKey: srv.key, name: srv.label, category: srv.category, unitValue: srv.value, qty: 1 });
    this.tradeState.lastOutcome = null;
    this.render();
  }

  _addCustomOffer(el) {
    const st = this.tradeState;
    const nm = String(el.querySelector("[data-tx-input='offerCustomName']")?.value || st.offerCustomName || "Предмет").trim();
    st.offerCustomName = nm;
    st.offerLots.push({
      id: nextId(), name: nm, isCargo: false, scale: "single",
      qty: Math.max(1, Number(st.offerCustomQty) || 1),
      rarity: Number(st.offerCustomRarity) || 0, rarityManual: true, quality: st.offerCustomQuality || "common"
    });
    st.lastOutcome = null;
    this.render();
  }

  _addCustomWant(el) {
    const st = this.tradeState;
    const nm = String(el.querySelector("[data-tx-input='wantName']")?.value || st.wantName || "Снаряжение").trim();
    st.wantName = nm;
    st.wantLots.push({
      id: nextId(), name: nm, isCargo: false,
      scale: st.wantScale || "single", qty: Math.max(1, Number(st.wantQty) || 1),
      rarity: Number(st.wantRarity) || 0, rarityManual: true, quality: st.wantQuality || "common"
    });
    st.lastOutcome = null;
    this.render();
  }

  async _rollHaggle() {
    const ctx = await this._prepareContext();
    const { deal, playerTarget, brokerTarget, negName } = ctx;
    if (!deal.wantItems.length && !deal.offerItems.length) {
      return ui.notifications.warn("Добавьте позиции в чаши «Отдаём» и «Получаем» перед торгом.");
    }
    const rP = await new Roll("1d100").evaluate();
    const rB = await new Roll("1d100").evaluate();
    const out = resolveHaggleOutcome({
      tactic: this.tradeState.tactic,
      playerRoll: rP.total,
      playerTarget,
      brokerRoll: rB.total,
      brokerTarget,
      deal
    });
    this.tradeState.lastOutcome = { ...out, playerRoll: rP.total, playerTarget, brokerRoll: rB.total, brokerTarget };
    this.render();

    const toneCls = out.verdict === "accepted" ? "roll-success" : "roll-failure";
    const repTxt = out.repDelta ? ` · Отношение: <b>${out.repDelta > 0 ? `+${out.repDelta}` : out.repDelta}</b>` : "";
    const offerList = deal.offerItems.map(i => `${esc(i.name)} ×${i.qty} (${i.effectiveValue} ОЦ)`).join(", ") || "—";
    const wantList = deal.wantItems.map(i => `${esc(i.name)} ×${i.qty} (${i.effectiveValue} ОЦ)`).join(", ") || "—";

    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor: this._negotiatorActor() || this._shipActor() }),
      content: `<div class="wh-roll-result">
        <div class="roll-header">⚖ Обмен и Торг — ${esc(deal.market.short)}</div>
        <div class="roll-threshold">Переговорщик: <b>${esc(negName)}</b> (${esc(out.tactic.short)}) · Покрытие чаш: <b>${deal.coveragePct}%</b> (${deal.offerEffective} / ${deal.wantEffective} ОЦ)</div>
        <div class="roll-threshold" style="font-size:.86em;"><b>Отдаём:</b> ${offerList}<br/><b>Получаем:</b> ${wantList}</div>
        <div class="roll-dice">Переговорщик: <b>${rP.total}</b> против <b>${playerTarget}</b> (${out.playerRes.success ? `${out.playerRes.deg} СУ` : `${out.playerRes.deg} СП`}) · Брокер: <b>${rB.total}</b> против <b>${brokerTarget}</b> (${out.brokerRes.success ? `${out.brokerRes.deg} СУ` : `${out.brokerRes.deg} СП`})</div>
        <div class="roll-outcome"><span class="${toneCls}">${esc(out.verdictLabel)}</span>${repTxt}</div>
        <div class="roll-threshold" style="font-size:.86em;">${esc(out.note)}${out.remainingShortfall ? ` Остаток к доплате: <b>${out.remainingShortfall} ОЦ</b>.` : ""}</div>
      </div>`,
      rolls: [rP, rB],
      sound: CONFIG.sounds.dice
    }, chatMode()));
  }

  async _rollComplication() {
    const r = await new Roll("1d10").evaluate();
    const row = TRADE_COMPLICATIONS[Math.max(0, Math.min(9, r.total - 1))] || TRADE_COMPLICATIONS[0];
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor: this._shipActor() }),
      content: `<div class="wh-roll-result">
        <div class="roll-header">🎲 Осложнение сделки (1d10 = ${r.total})</div>
        <div class="roll-outcome"><span class="roll-failure">${esc(row.title)}</span></div>
        <div class="roll-threshold">${esc(row.text)}</div>
      </div>`,
      rolls: [r],
      sound: CONFIG.sounds.dice
    }, chatMode()));
  }

  async _rollRequisition() {
    const ctx = await this._prepareContext();
    const { reqCalc, negName, deal } = ctx;
    if (!reqCalc.access.allowed) {
      return ui.notifications.warn(reqCalc.access.label);
    }
    const r = await new Roll("1d100").evaluate();
    const ev = evalTest(r.total, reqCalc.target);
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor: this._negotiatorActor() }),
      content: `<div class="wh-roll-result">
        <div class="roll-header">📜 Тест Реквизиции — ${esc(deal.market.short)}</div>
        <div class="roll-threshold">${esc(negName)} · ${esc(reqCalc.rarityRow.label)} · ${esc(reqCalc.quality.short)} · ${esc(reqCalc.scale.label)} → Порог <b>${reqCalc.target}</b></div>
        <div class="roll-dice">1d100: <b>${r.total}</b></div>
        <div class="roll-outcome">${ev.success
          ? `<span class="roll-success">Реквизиция одобрена (${ev.deg} СУ)</span>`
          : `<span class="roll-failure">Отказ в реквизиции (${ev.deg} СП)${this.tradeState.reqForged ? " — риск вскрытия фальшивых хартий!" : ""}</span>`}</div>
      </div>`,
      rolls: [r],
      sound: CONFIG.sounds.dice
    }, chatMode()));
  }

  async _commitDeal() {
    const ship = this._shipActor();
    const pc = this._negotiatorActor();
    const recip = this._recipientActor();
    const isGM = Boolean(globalThis.game?.user?.isGM);
    const canEditShip = Boolean(ship && (ship.isOwner || isGM));
    const canEditPc = Boolean(pc && (pc.isOwner || isGM));
    const canEditRecip = Boolean(recip && (recip.isOwner || isGM));
    if (!canEditShip && !canEditPc && !canEditRecip) {
      return ui.notifications.warn("Нет прав на изменение трюма корабля или инвентаря персонажей.");
    }
    const ctx = await this._prepareContext();
    const { deal } = ctx;
    if (!deal.offerItems.length && !deal.wantItems.length) return;

    const hasLibraryBuys = this.tradeState.wantLots.some(l => l.itemUuid);
    const hasInvOffers = this.tradeState.offerLots.some(l => l.actorItemId);
    const ok = await WhDialog.confirm({
      title: `Закрыть сделку — ${deal.market.short}`,
      content: `<p>Провести обмен?${canEditShip ? ` Трюм <b>${esc(ship.name)}</b> будет обновлён.` : ""}${hasLibraryBuys && canEditRecip ? ` Купленные предметы будут выданы персонажу <b>${esc(recip.name)}</b>.` : ""}${hasInvOffers && canEditPc ? ` Отданные личные предметы будут списаны у <b>${esc(pc.name)}</b>.` : ""}</p>
        <p style="font-size:.88em;opacity:.85;">Отдаём: <b>${deal.offerEffective} ОЦ</b> · Получаем: <b>${deal.wantEffective} ОЦ</b>.</p>`
    });
    if (!ok) return;

    // 1. Списание грузов корабля и личных предметов переговорщика
    if (canEditShip) {
      const toDelete = [];
      const toUpdate = [];
      for (const lot of this.tradeState.offerLots) {
        if (!lot.shipItemId) continue;
        const it = ship.items.get(lot.shipItemId);
        if (!it) continue;
        const cur = Math.max(1, Number(it.system?.quantity) || 1);
        const take = Math.max(1, Number(lot.qty) || 1);
        if (take >= cur) toDelete.push(it.id);
        else toUpdate.push({ _id: it.id, "system.quantity": cur - take });
      }
      if (toUpdate.length) await ship.updateEmbeddedDocuments("Item", toUpdate);
      if (toDelete.length) await ship.deleteEmbeddedDocuments("Item", toDelete);
    }

    if (canEditPc) {
      const pcDel = [];
      const pcUpd = [];
      for (const lot of this.tradeState.offerLots) {
        if (!lot.actorItemId) continue;
        const it = pc.items.get(lot.actorItemId);
        if (!it) continue;
        const cur = Number(it.system?.quantity);
        const take = Math.max(1, Number(lot.qty) || 1);
        if (Number.isFinite(cur) && cur > take) pcUpd.push({ _id: it.id, "system.quantity": cur - take });
        else pcDel.push(it.id);
      }
      if (pcUpd.length) await pc.updateEmbeddedDocuments("Item", pcUpd);
      if (pcDel.length) await pc.deleteEmbeddedDocuments("Item", pcDel);
    }

    // 2. Начисление купленных грузов, услуг, корабельных узлов и личных предметов получателю
    const shipCreate = [];
    const recipCreate = [];
    const shipUpd = {};
    let addSupplies = 0, addHi = 0, addCp = 0;
    for (const lot of this.tradeState.wantLots) {
      if (lot.isCargo && lot.presetIdx != null && SHIP_CARGO_PRESETS[lot.presetIdx]) {
        const preset = SHIP_CARGO_PRESETS[lot.presetIdx];
        shipCreate.push({
          name: preset.name,
          type: "cargo",
          img: preset.img,
          system: { ...foundry.utils.deepClone(preset.system), quantity: Math.max(1, Number(lot.qty) || 1), origin: `Обмен · ${deal.market.short}` }
        });
      } else if (lot.itemUuid) {
        const srcDoc = await fromUuid(lot.itemUuid).catch(() => null);
        if (srcDoc) {
          const baseObj = srcDoc.toObject();
          delete baseObj._id;
          delete baseObj.folder;
          delete baseObj.sort;
          if (baseObj.system && "quality" in baseObj.system && lot.quality) baseObj.system.quality = lot.quality;
          const q = Math.max(1, Number(lot.qty) || 1);
          if (srcDoc.type === "component") {
            const count = Math.min(10, q);
            for (let i = 0; i < count; i++) shipCreate.push(foundry.utils.deepClone(baseObj));
          } else if (srcDoc.type === "cargo") {
            baseObj.system = { ...(baseObj.system || {}), quantity: q, origin: `Обмен · ${deal.market.short}` };
            shipCreate.push(baseObj);
          } else if (baseObj.system && "quantity" in baseObj.system) {
            baseObj.system.quantity = q;
            recipCreate.push(baseObj);
          } else {
            const count = Math.min(10, q);
            for (let i = 0; i < count; i++) recipCreate.push(foundry.utils.deepClone(baseObj));
          }
        }
      } else if (lot.kind === "service") {
        const q = Math.max(1, Number(lot.qty) || 1);
        if (lot.serviceKey === "supplies_month") addSupplies += q;
        if (lot.serviceKey === "repair_light" || lot.serviceKey === "repair_heavy") addHi += q;
        if (lot.serviceKey === "crew_pack") addCp += q * 5;
      }
    }
    if (canEditShip && shipCreate.length) await ship.createEmbeddedDocuments("Item", shipCreate);
    if (canEditRecip && recipCreate.length) await recip.createEmbeddedDocuments("Item", recipCreate);
    if (canEditShip) {
      if (addSupplies > 0) {
        const maxSup = Number(ship.system?.derived?.supplies?.max) || 6;
        const curSup = Number(ship.system?.supplies?.value) || 0;
        shipUpd["system.supplies.value"] = Math.min(maxSup, curSup + addSupplies);
      }
      if (addHi > 0) {
        const maxHi = Number(ship.system?.derived?.hullIntegrityMax) || Number(ship.system?.hullIntegrity?.max) || 60;
        const curHi = Number(ship.system?.hullIntegrity?.value) || 0;
        shipUpd["system.hullIntegrity.value"] = Math.min(maxHi, curHi + addHi);
      }
      if (addCp > 0) {
        const maxCp = Number(ship.system?.derived?.cpMax) || 100;
        const curCp = Number(ship.system?.crew?.population) || 0;
        shipUpd["system.crew.population"] = Math.min(maxCp, curCp + addCp);
      }
      if (Object.keys(shipUpd).length) await ship.update(shipUpd);
    }

    const offSummary = deal.offerItems.map(i => `<li>${esc(i.name)} ×${i.qty} (${i.effectiveValue} ОЦ)</li>`).join("") || "<li>—</li>";
    const wantSummary = deal.wantItems.map(i => `<li>${esc(i.name)} ×${i.qty} (${i.effectiveValue} ОЦ)</li>`).join("") || "<li>—</li>";
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor: ship || pc }),
      content: `<div class="wh-roll-result">
        <div class="roll-header">📦 Сделка закрыта — ${esc(deal.market.short)} (${esc(ship?.name || pc?.name || "Группа")})</div>
        <div class="roll-threshold"><b>Списано (${deal.offerEffective} ОЦ):</b><ul style="margin:3px 0;padding-left:16px;">${offSummary}</ul>
        <b>Получено (${deal.wantEffective} ОЦ${recipCreate.length && recip ? ` → ${esc(recip.name)}` : ""}):</b><ul style="margin:3px 0;padding-left:16px;">${wantSummary}</ul></div>
      </div>`
    }, chatMode()));

    const now = new Date();
    const stamp = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    this.tradeState.dealHistory.unshift({
      time: stamp,
      market: deal.market.short,
      offer: deal.offerEffective,
      want: deal.wantEffective,
      summary: `${deal.offerItems.map(i => `${i.name}×${i.qty}`).join(", ") || "—"} ⇄ ${deal.wantItems.map(i => `${i.name}×${i.qty}`).join(", ") || "—"}`
    });
    if (this.tradeState.dealHistory.length > 15) this.tradeState.dealHistory.length = 15;

    this.tradeState.offerLots = [];
    this.tradeState.wantLots = [];
    this.tradeState.lastOutcome = null;
    ui.notifications.info(`Сделка на площадке «${deal.market.short}» проведена.${recipCreate.length && recip ? ` Выдано предметов (${recipCreate.length}) → «${recip.name}».` : ""}`);
    this.render();
  }
}

let _inst = null;
export function openTradeExchange(options = {}) {
  if (_inst && _inst.rendered) {
    if (options.shipId) _inst.tradeState.shipId = options.shipId;
    if (options.marketKey) _inst.tradeState.marketKey = options.marketKey;
    if (options.tab) _inst.tradeState.tab = options.tab;
    _inst.render({ force: true });
    _inst.bringToFront?.();
    return _inst;
  }
  _inst = new TradeExchangeApp(options);
  _inst.render({ force: true });
  return _inst;
}
