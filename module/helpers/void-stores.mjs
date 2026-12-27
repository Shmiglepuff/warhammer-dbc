// Книга Пустоты 22.12.2026, стр. 117, 128, 141–143.
// Остатки лежат на актёре и конкретных орудиях. Отсутствие значения у
// старого документа означает полный бак или погреб. Явный ноль сохраняем.
import { isShipNodeDown } from "../constants/ship.mjs";
import { effectiveWeapon } from "../constants/ship-quality.mjs";

const NS = "warhammer-dbc";
const n = v => Math.max(0, Math.trunc(Number(v) || 0));
const stock = (v, max) => v == null || v === "" ? max : Math.min(max, n(v));
const all = actor => Array.from(actor?.items?.contents ?? actor?.items ?? []);
const has = (item, key) => item?.system?.shipProps?.some(p => p.key === key);
const working = i => !isShipNodeDown(i.system);

export function storesFor(actor) {
  const s = actor.system, d = s.derived || {}, saved = s.voidStores || {};
  const active = all(actor).filter(i => i.type === "component" && !i.system?.stored && working(i));
  const engine = active.find(i => i.system.kind === "drive");
  const heavy = ["battlecruiser", "grandCruiser", "battleship"].includes(d.shipType ?? s.shipType);
  const fuelMax = (heavy ? 6000 : 3000) + n(d.fuelReserve);
  const people = n(d.people || s.hull?.people || saved.people);
  const monthly = (cp, pc) => Math.ceil((people * cp / 100 + pc * 100) / 5000);
  // Сохранённые месяцы старого листа продолжают синхронно работать с HUD.
  const unit = Math.max(1, monthly(d.cpMax ?? 100, 0));
  const foodMax = n(d.supplies?.max ?? 6) * unit;
  const food = Math.min(foodMax, Math.max(0, Math.round((s.supplies?.value ?? foodMax / unit) * unit)));
  const monthlyUse = people ? monthly(n(s.crew?.population ?? 100), n(s.passengersAboard)) : 1;
  return {
    fuelMax, fuel: stock(saved.plasma, fuelMax), foodMax, food, unit, people, monthlyUse,
    harvest: n(d.harvest), self: !!has(engine, "selfSustaining"),
    hungry: !!(d.fuelHungry || has(engine, "fuelHungry")),
    mult: heavy && !(d.efficientDrive || has(engine, "efficientDrive")) ? 2 : 1
  };
}

export function plasmaCost(stores, mode, amount = 1) {
  const k = n(amount);
  const base = {
    cruise: k, hard: Math.ceil(k * 1.5), warp: 15 + k,
    battle: 3 * Math.floor(k / 10), flank: 2 * k, overdrive: k, orbit: k
  }[mode];
  if (base === undefined) throw new RangeError("Неизвестный режим хода");
  const extra = stores.hungry && ["cruise", "hard", "warp"].includes(mode) ? k : 0;
  return stores.self ? 0 : (base + extra) * stores.mult;
}

export function magazineFor(item, ship = item.parent) {
  const sys = item.system;
  const w = effectiveWeapon(sys);
  const type = w.wType || "macrobattery";
  const label = [item.name, sys.voidName, sys.aspects, w.subtype, sys.nameEn].join(" ");
  const kinetic = /кинетическ|kinetic/i.test(label);
  if (has(item, "selfSustaining") || type === "bay" || (type === "lance" && !kinetic) ||
      /молниевая дуга|тёмная пушка|генератор зв[её]здных импульсов|орудийная осколочная|гарпунные орудия|lightning arc|dark cannon|star pulse generator/i.test(label)) return null;
  const special = type === "torpedo" || type === "nova";
  const plasma = !special && (kinetic || /плазм|plasma|энергетич|призрачного света|ghostlight|energy weapon|[лЛ]азерн/i.test(label));
  const extra = n(ship?.system?.derived?.deepGunRoom);
  const raw = n(w.magazine ?? sys.weapon?.magazine);
  const max = special ? (raw ? raw + extra : 0) : Math.max(1, n(w.strength)) * (15 + extra);
  if (!max) return null; // у авторских и старых аппаратов ёмкость может быть не задана
  const charge = item.flags?.[NS]?.magazine;
  return {
    max, value: stock(charge, max), cargo: plasma ? "plasma" : "shells",
    perLoad: type === "torpedo" ? 4 : type === "nova" ? 5 : 50, type,
    unit: type === "torpedo" ? "торп." : type === "nova" ? "снар." : "зар."
  };
}

const pending = new WeakMap();
export async function inStoreQueue(ship, work) {
  const result = (pending.get(ship) || Promise.resolve()).then(work, work);
  pending.set(ship, result);
  try { return await result; }
  finally { if (pending.get(ship) === result) pending.delete(ship); }
}

// Резервируем весь залп одним пакетом до бросков. Не списываем часть,
// когда хотя бы одна из выбранных батарей не может дать заявленный залп.
export function spendCharges(ship, requests) {
  return inStoreQueue(ship, async () => {
    const updates = [], seen = new Set();
    for (const { id, count } of requests) {
      const item = ship.items.get(id);
      if (!item || seen.has(id) || !working(item) || !Number.isSafeInteger(count) || count < 1) return false;
      seen.add(id);
      const mag = magazineFor(item, ship);
      if (!mag) continue;
      if (mag.value < count) return false;
      updates.push({ _id: id, [`flags.${NS}.magazine`]: mag.value - count });
    }
    if (updates.length) await ship.updateEmbeddedDocuments("Item", updates);
    return true;
  });
}

// Порты снабжения. Колонки — снаряды/мины, плазма, провизия, эскадрильи.
// null означает недоступность, 0 — обычный тест.
export const PORTS = [
  ["Мир-кузня / адская кузня", 20, 20, 0, 10],
  ["Флот / крепость / рыцарский мир / зона войны", 20, 10, 0, 20],
  ["Судоверфь / улей / промышленный мир", 10, 10, 0, 10],
  ["Цивилизованный / храм / вассал / кардинальский", 0, 0, 10, null],
  ["Агромир", -10, 0, 20, null],
  ["Добывающий / глубокий космос / каменоломня", 0, 10, -10, null],
  ["Пираты / демонический мир", 0, 0, -10, null],
  ["Удовольствия / кладбище / каторга", -10, -10, 0, null],
  ["Колония / фронтир / захолустье / исследовательская станция", -20, -10, 0, null],
  ["Дикий / феодальный / изолированный", null, null, 0, null]
];

export const PROVISION_QUALITY = {
  poor: { rarity: -3, morale: -1 }, common: { rarity: -1, morale: 0 },
  good: { rarity: 0, morale: 1 }, best: { rarity: 1, morale: 2 }
};

// Трюм занимает LC. Израсходованный Груз полностью или частично перелит
// во встроенный бак. Для неполного Груза сохраняем физический остаток.
function takeCargo(ship, key, amount, unit, changes, itemId = "") {
  let remain = amount;
  for (const c of all(ship)) {
    if (remain <= 0) break;
    if (itemId && c.id !== itemId) continue;
    if (c.type !== "cargo" || c.system?.cargoType !== key || c.system.shipSupply) continue;
    const qty = n(c.system.quantity);
    if (!qty) continue;
    const size = n(c.system.lc ?? 1) * unit;
    if (!size) continue;
    const available = qty * size - Math.min(size - 1, n(c.flags?.[NS]?.partialUse));
    const taken = Math.min(available, remain), left = available - taken;
    remain -= taken;
    changes.push({ _id: c.id, "system.quantity": Math.ceil(left / size), [`flags.${NS}.partialUse`]: (size - left % size) % size });
  }
  return amount - remain;
}

// Заполнение из выбранной партии. Плазма измеряется в тунах и только при
// подаче на орудие преобразуется в заряды (2 туна = 1 заряд).
export function transferStock(ship, sourceId, targetId, requested) {
  return inStoreQueue(ship, async () => {
    const st = storesFor(ship), changes = [], patch = {};
    const gun = ship.items.get(targetId), mag = gun && magazineFor(gun, ship);
    const food = targetId === "provisions", tank = targetId === "plasma";
    if (!food && !tank && !mag) throw new Error("Выберите орудие с крюйт-камерой.");
    const key = mag?.cargo ?? targetId;
    const space = mag ? mag.max - mag.value : food ? st.foodMax - st.food : st.fuelMax - st.fuel;
    let qty = Math.min(space, n(requested));
    const per = mag?.cargo === "plasma" ? 2 : 1;
    const source = ship.items.get(sourceId);
    if (sourceId === "plasma") {
      if (per !== 2) throw new Error("Из бака можно заряжать только плазменные орудия.");
      qty = Math.min(qty, Math.floor(st.fuel / 2));
      patch["system.voidStores.plasma"] = st.fuel - 2 * qty;
    } else if (source?.type === "component") {
      const other = magazineFor(source, ship);
      if (source === gun || !other || other.cargo !== key || (key !== "plasma" && other.type !== mag?.type))
        throw new Error("Несовместимые боеприпасы.");
      const by = tank ? 2 : 1;
      qty = Math.min(Math.floor(qty / by), other.value) * by;
      changes.push({ _id: source.id, "flags.warhammer-dbc.magazine": other.value - qty / by });
    } else {
      const model = source?.flags?.[NS]?.gunModel;
      if (key === "shells" && model && model !== gun?.name) throw new Error("Снаряды для другой модели.");
      const taken = takeCargo(ship, key, qty * per, key === "plasma" ? 100 : mag?.perLoad || 1, changes, sourceId);
      if (taken % per) throw new Error("В партии нечётное число тунов. Перелейте через бак.");
      qty = taken / per;
    }
    if (!qty) throw new Error("Нет места или подходящего припаса.");
    if (food) {
      patch["system.supplies.value"] = (st.food + qty) / st.unit;
      patch["system.voidStores.foodQuality"] = source?.system.quality || "common";
    } else if (tank) patch["system.voidStores.plasma"] = st.fuel + qty;
    else changes.push({ _id: gun.id, "flags.warhammer-dbc.magazine": mag.value + qty });
    if (changes.length) await ship.updateEmbeddedDocuments("Item", changes);
    if (Object.keys(patch).length) await ship.update(patch);
    return { qty, hours: Math.ceil(qty / (mag?.perLoad || (tank ? 100 : 1))) };
  });
}

export function voyagePlan(ship, { fuel = 0, months = 0, ration = false, hungerDays = 0, refill = false } = {}) {
  const s = ship.system, st = storesFor(ship), changes = [], patch = {};
  const taken = takeCargo(ship, "plasma", Math.max(0, n(fuel) - st.fuel), 100, changes);
  const missing = Math.max(0, n(fuel) - st.fuel - taken);
  const left = Math.max(0, st.fuel + taken - n(fuel));
  if (fuel || refill) patch["system.voidStores.plasma"] = left;
  const monthly = ration ? Math.ceil(st.monthlyUse / 2) : st.monthlyUse;
  const need = monthly * n(months), grown = st.harvest * n(months);
  const added = takeCargo(ship, "provisions", Math.max(0, need - st.food - grown), 1, changes);
  const available = st.food + grown + added;
  const food = Math.min(st.foodMax, Math.max(0, available - need));
  const waste = Math.max(0, available - need - st.foodMax);
  const fed = monthly > 0 ? Math.min(n(months), Math.floor(available / monthly)) : n(months);
  const hungry = (n(months) - fed) * 30 + (available === 0 ? n(hungerDays) : 0);
  if (months) patch["system.supplies.value"] = food / st.unit;
  const morale = (PROVISION_QUALITY[s.voidStores?.foodQuality]?.morale || 0) - (ration ? 2 : 0);
  const cp = n(s.crew?.population), cm = n(s.crew?.morale);
  const cmMax = Math.max(cm, n((Number(s.crew?.moraleMax) || 100) + (Number(s.derived?.moraleMaxBonus) || 0)));
  if (hungry) patch["system.crew.population"] = Math.max(0, cp - hungry);
  if (hungry || fed * morale) patch["system.crew.morale"] = Math.min(cmMax, Math.max(0, cm + fed * morale - 2 * hungry));
  return { changes, patch, fuel: left, missing, food, hungry, waste, taken, added };
}

export async function applyVoyage(ship, opts) {
  return inStoreQueue(ship, async () => {
    const plan = voyagePlan(ship, opts);
    if (plan.changes.length) await ship.updateEmbeddedDocuments("Item", plan.changes);
    if (Object.keys(plan.patch).length) await ship.update(plan.patch);
    return plan;
  });
}
