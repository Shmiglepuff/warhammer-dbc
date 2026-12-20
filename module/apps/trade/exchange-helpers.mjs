// module/apps/trade/exchange-helpers.mjs
// Константы, сортировки, классификаторы, выборка актёров/кораблей и сборщики лотов трюма/инвентаря/арсенала.

import { isAeldariBranch } from "../../constants/aeldari-branches.mjs";
import {
  TRADE_QUALITY,
  effectiveLotRarity,
  computeLotBaseValue,
  describeLotPricing,
  itemDocToTradeLot,
  marketDemandForLot
} from "../../constants/trade-barter.mjs";
import { fmtOc } from "./contracts-ui.mjs";
import { SHIP_CARGO_PRESETS } from "../../constants/ship-cargo-catalog.mjs";
import { resolveCargoIcon } from "../../constants/ship-cargo-icons.mjs";
import { CARGO_QUALITY } from "../../constants/ship.mjs";
import { gearNameRu } from "../../constants/gear-localization.mjs";
import { isHouseruleDocAllowed } from "../../helpers/houserules.mjs";
import { resolveSheetItemIcon } from "../../helpers/hud-icons.mjs";
import { packDocs } from "../../helpers/pack-cache.mjs";
import { GEAR_PACKS, gearChips } from "../../sheets/character/picker-gear.mjs";

export const ACTIVE_DEAL_KEY = "wh-trade-active-deal";
export const ACTIVE_CONTRACT_KEY = "wh-trade-active-contract";

let _seq = 1;
export const nextTradeLotId = () => `lot-${Date.now().toString(36)}-${_seq++}`;

export const TRADABLE_ACTOR_TYPES = new Set([
  "weapon", "weaponMod", "armor", "armorMod", "forcefield",
  "ammo", "gear", "drug", "tool", "implant", "cybernetic"
]);

export const TX_CAT_META = Object.freeze([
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

export const ALIGN_LABELS = Object.freeze({
  loyalist: "Лоялист (Империум)",
  renegade: "Ренегат / Отступник",
  chaos: "Слуга Хаоса",
  xenos: "Ксенос / Вольный"
});

const SHIP_CARGO_PRESET_NAMES = new Set(SHIP_CARGO_PRESETS.map(p => String(p.name || "").trim().toLowerCase()));

export const OFFER_SORT_OPTIONS = Object.freeze([
  { key: "demand_desc", label: "★ Спрос" },
  { key: "price_desc",  label: "ОЦ ↓" },
  { key: "price_asc",   label: "ОЦ ↑" },
  { key: "rarity_desc", label: "R ↓" },
  { key: "rarity_asc",  label: "R ↑" },
  { key: "name_asc",    label: "А–Я" }
]);

export const WANT_SORT_OPTIONS = Object.freeze([
  { key: "price_asc",   label: "ОЦ ↑" },
  { key: "price_desc",  label: "ОЦ ↓" },
  { key: "rarity_asc",  label: "R ↑" },
  { key: "rarity_desc", label: "R ↓" },
  { key: "name_asc",    label: "А–Я" }
]);

export const SHIP_SUB_OPTIONS = Object.freeze([
  { key: "modules",  label: "Все узлы" },
  { key: "weapon",   label: "Орудия и ангары" },
  { key: "core",     label: "Двиг., Варп, Щиты" },
  { key: "systems",  label: "Мостики и отсеки" },
  { key: "ordnance", label: "Боеголовки / торпеды" },
  { key: "hull",     label: "Корпуса кораблей" }
]);

export const CODEX_LEGEND = Object.freeze([
  { term: "ОЦ (Очки Ценности)", text: "мера бартерного обмена там, где имперская реквизиция не действует (вольные порты, фронтир, чёрный рынок)." },
  { term: "Рекв.", text: "модификатор к тесту Реквизиции от Inf (действует лишь в своей юрисдикции: лоялисты на имперских рынках; Хаос — дань −10)." },
  { term: "1 шт. / 1 LC", text: "база для 1 предмета обычного качества (Comm.Q) или 1 ед. корабельного трюма (LC — Load Capacity) оптового груза." },
  { term: "Где найти", text: "условие доступа: для R +1..+5 нужен указанный Inf, тест Inquiry или брокер; при Отношении +1/+2 лимит редкости рынка растёт на +1/+2." }
]);

export const CODEX_FORMULA_STEPS = Object.freeze([
  { k: "Личное:", v: "База (1 шт.) × Класс (патроны ×0.30, гранаты ×0.35, спец ×1.45, тяж. ×1.85–2.30, щиты ×2.20, силов. броня ×2.80–4.20) × Происхождение × Качество" },
  { k: "Ксено / Астартес:", v: "Галактический порог редкости (боевой ксенотех / Астартес не ниже R +1, археотех R +3) + множитель редкости (×1.25..×1.75)" },
  { k: "Груз (LC):", v: "База (1 LC) × LC × Качество × Кол-во (1 LC ≈ 10× обычного предмета)" },
  { k: "Узлы корабля:", v: "Пустотный масштаб от класса узла (1 150..3 000 ОЦ), очков SP, места/энергии и R (макробатарея ≈ 4 500+ ОЦ, корпус корабля ≈ 60 000+ ОЦ)" },
  { k: "Кастомные ОЦ:", v: "Любой лот в чашах, ручную позицию, поправку ±ОЦ и контракт обмена можно оценить в договорных ОЦ — синхронизируется для всех игроков." },
  { k: "Валюты и розница:", v: "1 ОЦ = 10 Тронов (Θ) / 10 Скрипа (S); 1 Марка Аурития (Au) = 10 ОЦ. Мелкие покупки (≤ 40 ОЦ, R ≤ 0) покупаются в 1 клик; оплата крупняка R +3+ мелкой розницей даёт штраф (−15..−25), Ауритий и бартер — без штрафа." }
]);

export const CODEX_BALANCES = Object.freeze([
  { range: "≥140%", mod: "+25", text: "Щедрое перепокрытие — авто-согласие (если не Вражда)", tone: "hi" },
  { range: "120–139%", mod: "+20", text: "Выгодное для торговца предложение", tone: "hi" },
  { range: "108–119%", mod: "+10", text: "Хороший запас сверху", tone: "hi" },
  { range: "95–107%", mod: "0", text: "Равноценный обмен", tone: "norm" },
  { range: "80–94%", mod: "−10", text: "Недоплата — жёсткий торг", tone: "warn" },
  { range: "60–79%", mod: "−25", text: "Сильный демпинг", tone: "lo" },
  { range: "<60%", mod: "−40", text: "Оскорбительно мало", tone: "lo" }
]);

export const CODEX_NOTES = Object.freeze([
  "Вес имени (Inf): каждые +10 сверх 20 дают +5 к торгу (до +10 на чужом рынке, +15 при Запугивании, +20 в своей юрисдикции). Гарантия (−1..3 Inf) даёт +10 за очко.",
  "Ориентир масштабов: Силовой меч Good.Q ≈ 300–380 ОЦ (≈ 1 LC медпакетов R 0), а базовая корабельная Макробатарея ≈ 4 500+ ОЦ (≈ 15 силовых мечей или флотский контракт)."
]);

export function readSession(key) {
  try { return globalThis.sessionStorage?.getItem?.(key) || ""; } catch { return ""; }
}

export function writeSession(key, val) {
  try {
    if (val) globalThis.sessionStorage?.setItem?.(key, String(val));
    else globalThis.sessionStorage?.removeItem?.(key);
  } catch { /* ignore */ }
}

export function classifyShipEntrySub(doc) {
  if (doc.type === "cargo") return "ordnance";
  const k = doc.system?.kind || "supplemental";
  if (k === "hull") return "hull";
  if (k === "weapon") return "weapon";
  if (["drive", "warp", "voidShield", "gellar"].includes(k)) return "core";
  return "systems";
}

export function isTradeCargoDoc(doc) {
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

export function sortTradeList(list, mode, priceKey) {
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

export function actorSkillTotal(actor, skillKey) {
  if (!actor) return 30;
  const sk = actor.system?.skills?.[skillKey];
  if (sk && Number.isFinite(Number(sk.total))) return Number(sk.total);
  return Number(actor.system?.characteristics?.fel?.total) || 30;
}

export function actorInfTotal(actor) {
  return Number(actor?.system?.characteristics?.inf?.total) || 20;
}

export function actorAlignmentKey(actor) {
  const race = String(actor?.system?.race || "").trim();
  if (isAeldariBranch(race) || race === "sslyth") return "xenos";
  const raw = String(actor?.system?.alignment || "").toLowerCase();
  if (/лоял|loyal|imp/i.test(raw)) return "loyalist";
  if (/хаос|chaos|heret|khorne|nurgle|tzeentch|slaanesh|undiv/i.test(raw)) return "chaos";
  if (/ксен|xeno|eldar|aeldar|drukh/i.test(raw)) return "xenos";
  return "renegade";
}

export function canViewPartyActor(actor) {
  const u = globalThis.game?.user;
  if (!actor || !u) return false;
  if (u.isGM || actor.isOwner || actor.hasPlayerOwner) return true;
  if (actor.type === "ship" && actor.system?.shipRelation === "player") return true;
  try {
    if (actor.testUserPermission?.(u, "OBSERVER") || actor.testUserPermission?.(u, "LIMITED")) return true;
  } catch { /* ignore */ }
  return false;
}

export function listAvailableShips() {
  const list = (globalThis.game?.actors?.contents || [...(globalThis.game?.actors || [])])
    .filter(a => a && a.type === "ship" && canViewPartyActor(a));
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

export function listNegotiatorGroups() {
  const isGM = Boolean(globalThis.game?.user?.isGM);
  const userCharId = globalThis.game?.user?.character?.id || "";
  const allChars = (globalThis.game?.actors?.contents || [...(globalThis.game?.actors || [])])
    .filter(a => a && a.type === "character" && canViewPartyActor(a));

  const byPriority = (a, b) => {
    if (a.id === userCharId) return -1;
    if (b.id === userCharId) return 1;
    const aOwn = a.isOwner ? 0 : 1;
    const bOwn = b.isOwner ? 0 : 1;
    if (aOwn !== bOwn) return aOwn - bOwn;
    const infDiff = actorInfTotal(b) - actorInfTotal(a);
    if (infDiff !== 0) return infDiff;
    return a.name.localeCompare(b.name, "ru");
  };

  if (!isGM) {
    const party = [...allChars].sort(byPriority);
    return { groups: party.length ? [{ label: "Персонажи партии", items: party }] : [], flat: party };
  }

  const players = allChars.filter(a => a.hasPlayerOwner || a.id === userCharId).sort(byPriority);
  const playerIds = new Set(players.map(a => a.id));
  const others = allChars.filter(a => !playerIds.has(a.id)).sort(byPriority);

  const groups = [];
  if (players.length) groups.push({ label: "Персонажи игроков", items: players });
  if (others.length) groups.push({ label: "Прочие персонажи мира", items: others });
  return { groups, flat: [...players, ...others] };
}

export function groupMarketsForSelect(markets, selectedKey) {
  const map = new Map();
  for (const m of markets) {
    const g = m.group || (m.isCustom ? "Площадки мира" : "Галактические рынки");
    if (!map.has(g)) map.set(g, []);
    map.get(g).push({ ...m, selected: m.key === selectedKey });
  }
  return [...map.entries()].map(([label, items]) => ({ label, items }));
}

export function fmtRarity(r) {
  const n = Number(r) || 0;
  return n > 0 ? `+${n}` : (n < 0 ? `−${Math.abs(n)}` : "0");
}

export function defaultWindowPos() {
  return {
    width: Math.min(1340, (globalThis.innerWidth || 1440) - 40),
    height: Math.min(840, (globalThis.innerHeight || 960) - 44)
  };
}

export async function loadArsenalCategory(catCache, catKey) {
  if (catCache.has(catKey)) return catCache.get(catKey);
  const meta = GEAR_PACKS.find(p => p.key === catKey) || GEAR_PACKS[0];
  const rawDocs = await packDocs(meta.id).catch(() => []);
  const entries = [];
  for (const doc of rawDocs) {
    if (!doc || !isHouseruleDocAllowed(doc)) continue;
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
  catCache.set(catKey, entries);
  return entries;
}

export function buildHoldLots(ship, market, activeMarkets, dealObj, sortMode = "demand_desc") {
  const offeredByItem = new Map();
  for (const o of (dealObj?.offerLots || [])) {
    if (o.shipItemId) offeredByItem.set(o.shipItemId, (offeredByItem.get(o.shipItemId) || 0) + (Number(o.qty) || 1));
  }
  const rows = (ship?.items?.filter?.(i => i.type === "cargo") || []).map(it => {
    const s = it.system || {};
    const totalQty = Math.max(1, Number(s.quantity) || 1);
    const inPan = offeredByItem.get(it.id) || 0;
    const avail = Math.max(0, totalQty - inPan);
    const unitLot = {
      name: it.name, description: s.description || "", cargoType: s.cargoType || "equipment",
      isCargo: true, lc: Math.max(1, Number(s.lc) || 1), qty: 1,
      rarity: Number(s.rarity ?? 0), rarityManual: s.rarityManual !== false, quality: s.quality || "common",
      xenos: Boolean(s.xenos), astartes: Boolean(s.astartes), archeotech: Boolean(s.archeotech),
      contraband: Boolean(s.contraband), heretical: Boolean(s.heretical)
    };
    const baseUnit = computeLotBaseValue(unitLot);
    const dem = marketDemandForLot(market, unitLot, "offer", activeMarkets);
    const effUnit = dem.blocked ? 0 : Math.round(baseUnit * dem.mult);
    return {
      id: it.id, name: it.name, img: resolveCargoIcon(it),
      lc: unitLot.lc, totalQty, avail, inPan,
      rarityNum: unitLot.rarity, rarityText: fmtRarity(unitLot.rarity),
      qualityShort: CARGO_QUALITY[unitLot.quality] || unitLot.quality,
      shipSupply: Boolean(s.shipSupply), demand: dem,
      showDemand: Boolean(dem?.status && dem.status !== "norm"),
      effUnit, effUnitFmt: fmtOc(effUnit),
      canAdd: avail > 0 && !dem.blocked, canAddAll: avail > 1 && !dem.blocked,
      searchText: `${it.name} ${unitLot.cargoType} ${dem.label || ""}`.toLowerCase()
    };
  });
  return sortTradeList(rows, sortMode || "demand_desc", "effUnit");
}

export function buildInventoryLots(pc, market, activeMarkets, dealObj, sortMode = "price_desc") {
  if (!pc) return [];
  const offeredByActorItem = new Map();
  for (const o of (dealObj?.offerLots || [])) {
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
      id: it.id, name: gearNameRu(it.name) || it.name, img: resolveSheetItemIcon(it),
      chips, totalQty, avail, rarityNum: effR, rarityText: fmtRarity(effR),
      qualityShort: TRADE_QUALITY[lot.quality]?.short || "Comm.Q",
      pricingNote: describeLotPricing(lot), demand: dem,
      showDemand: Boolean(dem?.status && dem.status !== "norm"),
      effUnit, effUnitFmt: fmtOc(effUnit),
      canAdd: avail > 0 && !dem.blocked, canAddAll: avail > 1 && !dem.blocked,
      searchText: `${it.name} ${chips} ${dem.label || ""}`.toLowerCase()
    };
  });
  return sortTradeList(rows, sortMode || "price_desc", "effUnit");
}
