import { ELITE_ARCHETYPES } from "../constants/elite-archetypes.mjs";
import { GEAR_LIBRARY } from "../constants/gear-library.mjs";
import { refreshDrukhariBeasts } from "./drukhari-beasts-fix.mjs";

const NS = "warhammer-dbc";
const charge = "Brutal Charge (WS.b) / Жестокий Натиск";
const halfCharge = "Brutal Charge (½ WS.b) / Жестокий Натиск";

// Отпечатки исходных строк 0.9.8 и старых компендиумов. Пользовательские описания не заменяем.
function signature(value) {
  let n = 2166136261;
  for (const c of value) n = Math.imul(n ^ c.codePointAt(0), 16777619);
  return value.length + "-" + (n >>> 0);
}
const previous = new Map([
  ["Power Dance / Силовой Танец", ["274-185085253"]],
  ["Элитный архетип: Ведьма", ["223-3102140153"]],
  ["Gladiators of Commoragh / Гладиаторы Комморага", ["523-3408832238", "612-514302199"]],
  ["Элитный архетип: Суккуб", ["225-1626806471"]],
  ["Brutal Charge (WS.b) / Жестокий Натиск", ["69-2710758161"]],
  ["Storm of Blades / Шторм Клинков", ["594-1736606569"]],
  ["Performance of Blades / Представление Клинков", ["164-1493386657"]],
  ["Prerogative of Strike / Прерогатива Удара", ["257-1259290142"]],
  ["Blood Dancer / Кровавый Танцор", ["158-3134621475"]],
  ["Superagility / Сверхловкость", ["238-128529616", "252-2074572550"]],
  ["Leader of Brides of Death / Предводительница Невест Смерти", ["346-2096688048", "347-1054194008"]],
  ["Beast Master / Мастер Зверей", ["1001-3645650683", "858-4267092610"]],
  ["Razorwing / Бритвокрыл", ["219-3800053405"]],
  ["Hellspider / Адский Паук", ["147-1123125628", "178-3593966797"]],
  ["Clawed Fiend / Когтистый Дьявол", ["157-1357403794", "188-4160288107"]],
  ["Khymera / Кхимера", ["232-3544956847", "263-3825465434"]],
  ["Barghesi / Бхаргези", ["138-748543777", "169-3600607878"]],
  ["Unusual Animals / Необычные Звери", []],
  ["Lord of Lords / Владыка Владык", ["526-1873605741"]],
  ["Beast Master Mask / Маска Повелителя Зверей", ["103-2771695708"]]
]);

function marker(e) {
  return [e.charBonus && "Характеристики: " + e.charBonus, e.gear && "Снаряжение: " + e.gear, e.note].filter(Boolean).join(". ");
}

const replacements = new Map();
for (const e of ELITE_ARCHETYPES.filter(e => ["Ведьма", "Суккуб", "Укротитель", "Гемункул", "Бичеватель"].includes(e.name))) {
  for (const [name, text] of e.traits ?? []) replacements.set(name, { type: "trait", text, elite: e.name });
  for (const [name, , req, text] of e.talents ?? []) replacements.set(name, { type: "talent", text, req, elite: e.name });
  replacements.set("Элитный архетип: " + e.name, { type: "trait", text: marker(e), elite: e.name, marker: true });
}
const mask = GEAR_LIBRARY.find(i => i.name === "Beast Master Mask / Маска Повелителя Зверей");
if (mask) replacements.set(mask.name, { type: "gear", text: mask.system.effect });

export function drukhariItemPatch(item, folder = "") {
  const name = item.name === charge ? halfCharge : item.name;
  const entry = replacements.get(name);
  if (!entry || entry.type !== item.type || (folder && entry.elite && folder !== entry.elite)) return null;
  const flags = item.flags?.[NS];
  const system = item._source?.system ?? item.system;
  const patch = {};
  if (entry.marker) {
    if (!flags?.eliteMarker || flags.eliteGrant !== entry.elite) return null;
    const list = system.effects?.charValueBonuses;
    if (entry.elite === "Суккуб" && Array.isArray(list) && list.length === 3 &&
        ["ws", "ag", "per"].every(stat => list.some(b => b.stat === stat && b.value === 3))) {
      patch["system.effects.charValueBonuses"] = list.filter(b => b.stat !== "per");
    }
  }
  const key = item.type === "gear" ? "effect" : "benefit";
  if (entry.text && system[key] !== entry.text && previous.get(item.name)?.includes(signature(system[key] || ""))) {
    patch["system." + key] = entry.text;
  }
  if (item.name === charge && (patch["system.benefit"] || flags?.eliteGrant === "Суккуб" ||
      system.source === "Элитный архетип: Суккуб")) patch.name = name;
  if (name === "Unusual Animals / Необычные Звери" &&
      system.requirement === "Подчинить 3 Бхаргези, либо 5 Когтистых Дьяволов или Кхимер") {
    patch["system.requirement"] = entry.req;
  }
  return Object.keys(patch).length ? { _id: item.id, ...patch } : null;
}

export async function refreshDrukhariRules(withUnlockedPack) {
  const counts = { library: 0, actors: 0, beasts: 0 };
  for (const id of ["talents", "traits", "gear"]) {
    const pack = game.packs.get(NS + "." + id);
    if (!pack) continue;
    const index = await pack.getIndex();
    const updates = [];
    for (const row of index) {
      if (!previous.has(row.name)) continue;
      const item = await pack.getDocument(row._id);
      const change = drukhariItemPatch(item, item.folder?.name);
      if (change) updates.push(change);
    }
    if (!updates.length) continue;
    await withUnlockedPack(pack, () => Item.updateDocuments(updates, { pack: pack.collection }));
    counts.library += updates.length;
  }
  const beasts = game.packs.get(NS + ".bestiary");
  if (beasts) counts.beasts = await withUnlockedPack(beasts, () => refreshDrukhariBeasts(beasts));
  const actors = new Set(game.actors ?? []);
  for (const scene of game.scenes ?? []) {
    for (const token of scene.tokens ?? []) if (!token.actorLink && token.actor) actors.add(token.actor);
  }
  for (const actor of actors) {
    if (actor.type !== "character") continue;
    const updates = Array.from(actor.items, item => drukhariItemPatch(item)).filter(Boolean);
    if (!updates.length) continue;
    await actor.updateEmbeddedDocuments("Item", updates, { render: false });
    counts.actors++;
  }
  return counts;
}
