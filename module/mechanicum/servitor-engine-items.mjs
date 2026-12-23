// Расчёт снаряжения в памяти. В документ Foundry пишет только servitor-engine.
import { TALENT_LIBRARY } from "../constants/talents-library.mjs";
import { TRAIT_LIBRARY } from "../constants/traits-library.mjs";
import { specialtySame } from "../constants/skills.mjs";

export const copy = value => value == null ? value : JSON.parse(JSON.stringify(value));
const normalize = s => String(s ?? "").toLowerCase().replace(/ё/g, "е").replace(/[^\p{L}\d]/gu, "");
const native = {
  ws: "weaponskill", bs: "ballisticskill", s: "strength", t: "toughness", a: "agility",
  ag: "agility", i: "intelligence", int: "intelligence", p: "perception", per: "perception",
  w: "willpower", wp: "willpower", f: "fellowship", fel: "fellowship"
};
function aliases(name) {
  return String(name).split(/\s+\/\s+/).map(s => {
    const key = normalize(s.replace(/\([^)]*\)/g, ""));
    const suffix = key.startsWith("unnatural") ? key.slice(9) : "";
    return Object.hasOwn(native, suffix) ? "unnatural" + native[suffix] : key;
  }).filter(Boolean);
}
function index(library) {
  const map = new Map();
  for (const row of library) for (const alias of aliases(row.name)) {
    if (!map.has(alias)) map.set(alias, row);
  }
  return map;
}
const libraries = { talent: index(TALENT_LIBRARY), trait: index(TRAIT_LIBRARY) };
function entry(type, name) {
  const lib = libraries[type];
  if (!lib) return;
  for (const alias of aliases(name)) if (lib.has(alias)) return lib.get(alias);
}
export function sameItem(row, type, name) {
  if (row.type !== type) return false;
  const keys = aliases(entry(type, name)?.name ?? name);
  return aliases(entry(type, row.name)?.name ?? row.name).some(k => keys.includes(k));
}

const makeId = () => globalThis.foundry?.utils?.randomID?.() ?? globalThis.crypto.randomUUID().replaceAll("-", "").slice(0, 16);
const ratingOf = name => String(name).match(/\(\s*([+-]?\d+)/)?.[1];
const traitCode = name => aliases(entry("trait", name)?.name ?? name)[0];

// В базовом бестиарии Unnatural использует charBonusStat, а старый макрос
// выдавал второй экземпляр с charBonuses. Оставляем один канал модификатора.
export function setTraitRating(row, rating, requestedName) {
  const lib = entry("trait", requestedName);
  const sys = row.system;
  const code = traitCode(requestedName);
  const fx = sys.effects ??= {};
  sys.rating = rating;
  sys.hasRating = true;
  const stat = lib?.system?.effects?.charBonusStat;
  if (stat && code.startsWith("unnatural")) {
    fx.charBonusStat = stat;
    fx.charBonusValue = rating;
    if (Array.isArray(fx.charBonuses)) fx.charBonuses = fx.charBonuses.filter(x => x.stat !== stat);
  }
  if (code === "machine") {
    fx.machine = rating;
    fx.armourAll = 0;
  }
  if (code === "fear") fx.fearRating = rating;
  if (code === "size") fx.sizeMod = rating;
  if (code === "hoverer" || code === "flyer") fx.flyer = rating;
  const baseName = code === "size" ? "Size" : requestedName.split(" / ")[0].replace(/\([^)]*\)/, "").trim();
  const tail = code !== "size" && String(requestedName).match(/\(\s*[+-]?\d+(,[^)]*)\)/)?.[1];
  row.name = baseName + " (" + rating + (tail || "") + ")";
  const ru = lib?.name.split(" / ")[1]?.replace(/\s*\(X\)/, "");
  if (ru && ru !== baseName) row.name += " / " + ru + " (" + rating + ")";
  if (lib && (stat || ["machine", "fear", "size"].includes(code))) {
    for (const key of ["benefit", "description"]) {
      sys[key] = lib.system[key].replace(/\bX\b/g, String(rating));
    }
  }
}

function grantTrait(rows, name, notes, force = false) {
  const found = rows.filter(r => sameItem(r, "trait", name));
  const req = ratingOf(name);
  if (found.length && req == null) return;
  let row = found[0];
  if (!row) {
    const lib = entry("trait", name);
    row = { _id: makeId(), type: "trait", name, img: lib?.img || "icons/svg/item-bag.svg",
      system: copy(lib?.system || { benefit: notes || name, effects: {} }) };
    rows.push(row);
  }
  if (req == null) return;
  const rating = Number(req);
  // Снижение показателя Машины — явное свойство класса. Эффекты Unnatural
  // при совмещении классов доводят бонус до сильнейшего из них.
  const target = force || traitCode(name) === "size" ? rating :
    Math.max(rating, ...found.map(x => Number(x.system.rating || ratingOf(x.name)) || 0));
  setTraitRating(row, target, name);
  for (const dup of found.slice(1)) rows.splice(rows.indexOf(dup), 1);
}

function grantTalent(rows, input, notes) {
  const name = typeof input === "string" ? input : input.name;
  const lib = entry("talent", name);
  const spec = input.specialization ?? (name !== lib?.name ? name.match(/\(([^()]*)\)\s*$/)?.[1] : "") ?? "";
  if (rows.some(row => sameItem(row, "talent", name) && (!spec ||
      specialtySame(row.system?.specialization || row.name.match(/\(([^()]*)\)/)?.[1], spec)))) return;
  const system = copy(lib?.system || { benefit: notes || name });
  if (spec) system.specialization = spec;
  rows.push({ _id: makeId(), type: "talent", name: lib?.name ?? name, img: lib?.img || "icons/svg/upgrade.svg",
    system: { ...system, cost: 0, purchased: false, granted: true } });
}

function plusDamage(damage, delta) {
  const parsed = String(damage).replace(/\s/g, "").match(/^(\d+d\d+)([+-]\d+)?$/i);
  if (!parsed) return "(" + damage + ")+" + delta;
  const extra = Number(parsed[2] || 0) + delta;
  return parsed[1] + (extra === 0 ? "" : (extra > 0 ? "+" : "") + extra);
}

function modifyWeapon(row, patch) {
  if (row.type !== "weapon") return;
  const s = row.system;
  if (patch.match === "melee" ? s.weaponClass !== "melee" : !sameItem(row, "weapon", patch.match)) return;
  if (patch.setDamage) s.damage = patch.setDamage;
  if (patch.addDamage) s.damage = plusDamage(s.damage, patch.addDamage);
  if (patch.setPen != null) s.penetration = patch.setPen;
  if (patch.addPen) s.penetration = (Number(s.penetration) || 0) + patch.addPen;
  const props = new Map((s.weaponProps || []).map(p => [p.key ?? p, p]));
  for (const key of patch.removeProps || []) props.delete(key);
  for (const p of patch.addProps || []) {
    const prop = typeof p === "string" ? { key: p } : p;
    props.set(prop.key, { rating: 0, rating2: 0, ...prop });
  }
  s.weaponProps = Array.from(props.values());
}

const packs = { weapon: "weapons", armor: "armor", gear: "gear", forcefield: "shields" };
async function equipmentData(input) {
  if (input.inline) return copy(input.inline);
  if (input.system) return copy(input);
  const names = input.q || [input.name];
  const pack = globalThis.game?.packs?.get?.("warhammer-dbc." + (input.pack || packs[input.type]));
  const list = await pack?.getIndex();
  for (const name of names) {
    const hit = list?.find(d => (!input.type || d.type === input.type) && sameItem(d, d.type, name));
    if (!hit) continue;
    const doc = await pack.getDocument(hit._id);
    if (!doc) continue;
    const { type, img, system, effects } = doc.toObject();
    return { type, name: doc.name, img, system: { ...system, equipped: input.equipped ?? true }, effects };
  }
  return null;
}

export async function planItems(rows, sources, warnings, retained = new Set()) {
  let apAll = 0, speedMod = 0;
  const ap = { head: 0, body: 0, leftArm: 0, rightArm: 0, leftLeg: 0, rightLeg: 0 };
  // Изъятия касаются только базы, не отменяют дары соседнего профиля.
  for (const source of sources) {
    for (const type of ["trait", "talent", "weapon"]) {
      const field = "remove" + type[0].toUpperCase() + type.slice(1) + "s";
      for (const name of source[field] || []) {
        rows = rows.filter(r => !sameItem(r, type, name));
      }
    }
  }
  for (const source of sources) {
    for (const name of source.addTraits || []) grantTrait(rows, name, source.notes);
    if (source.setMachine != null) grantTrait(rows, "Machine (" + source.setMachine + ")", source.notes, true);
    for (const name of source.addTalents || []) grantTalent(rows, name, source.notes);
    apAll += Number(source.addAp) || 0;
    speedMod += Number(source.addSpeed) || 0;
    for (const key in ap) ap[key] += Number(source.addApByLocation?.[key]) || 0;
    for (const patch of source.modifyWeapons || []) for (const row of rows) modifyWeapon(row, patch);

    // Количество встроенных орудий задаётся самими записями, включая пары.
    const gear = [...(source.addEquipment || [])];
    for (const raw of source.addWeapons || []) {
      if (typeof raw !== "string") gear.push(raw);
      else {
        const name = raw.replace(/^\d+×\s*/, "").replace(/\s*\(.*$/, "").trim();
        if (gear.some(g => g.name === name)) continue;
        const count = Number(raw.match(/^(\d+)×/)?.[1] || 1);
        for (let i = 0; i < count; i++) gear.push({ name, type: "weapon" });
      }
    }
    for (const g of gear) {
      const item = await equipmentData(g);
      if (!item) {
        warnings.push("В библиотеке не найдено снаряжение «" + (g.name || g.q?.[0]) + "». Проверьте комплект вручную.");
        continue;
      }
      if (item.type === "psychicPower" && rows.some(r => r.type === item.type && r.name === item.name)) continue;
      // Личная доработка уже выданного оружия занимает одно крепление.
      // Пара одинаковых орудий при этом остаётся парой.
      const custom = rows.find(row => retained.has(row._id) && row.type === item.type && row.name === item.name);
      if (custom) {
        retained.delete(custom._id);
        continue;
      }
      if (["implant","cybernetic"].includes(item.type)) {
        const flags = (item.flags ??= {})["warhammer-dbc"] ??= {};
        flags.installed = true;
        if (typeof item.system.installed !== "string" || !item.system.installed) {
          const right = !rows.some(r => r.type === item.type && r.name === item.name);
          item.system.installed = /^Bionic Arm/i.test(item.name) ? (right ? "Правая рука" : "Левая рука")
            : /^Bionic Leg/i.test(item.name) ? (right ? "Правая нога" : "Левая нога")
            : /^Bionic Eye/i.test(item.name) ? "Голова" : "Торс";
        }
      }
      rows.push({ ...item, _id: makeId() });
    }
  }
  // Добавочная броня суммируется с надетой, а system.armor задаёт только
  // нижнюю границу AP. Бронелисты Тракториса симметричны.
  if (apAll || speedMod || Object.values(ap).some(Boolean)) {
    const effects = { apAll, speedMod, apHead: ap.head, apBody: ap.body,
      apArms: Math.min(ap.leftArm, ap.rightArm), apLegs: Math.min(ap.leftLeg, ap.rightLeg) };
    const summary = Object.entries(effects).filter(([,n]) => n)
      .map(([k,n]) => ({ apAll:"Броня", apArms:"Руки", apLegs:"Ноги", apHead:"Голова", apBody:"Торс", speedMod:"Скорость" })[k] + " +" + n);
    rows.push({ _id: makeId(), name: "Усиления корпуса сервитора", type: "trait", img: "icons/svg/upgrade.svg",
      system: { benefit: summary.join(", "), effects } });
  }
  return rows;
}
