import { ELITE_RES, resValue } from "../../nightlords/core.mjs";
import { eliteTalentRank } from "../../constants/elite-mechanics.mjs";
import { eliteSegments, eliteTools } from "./elite-rule-tools.mjs";
// Загружается только для персонажа с элитным архетипом на вкладке «Способности».
import { ELITE_ARCHETYPES, ELITE_TALENTS_LIBRARY } from "../../constants/elite-archetypes.mjs";
import { archetypeArtKey, artFrame } from "../../constants/archetype-art.mjs";
import { eliteEmblemKey, eliteEmblemUrl } from "../../constants/elite-icons.mjs";
import { charAptitudeSet, dynamicAptKind } from "../../constants/advancement.mjs";
import { NS } from "../../helpers/html.mjs";
import { ruTalentString, splitTopLevel } from "./shared.mjs";
import { eliteTraitGrants, FREE_TALENT_ACTUALLY_TRAIT_RE } from "./elite-become.mjs";
import { eliteTalentRows, indexEliteTalents, loadEliteTalentIndex } from "./elite-view.mjs";
import { addPickerItem, computeTalentPricing, dynamicTalentCostRange, pickerTalentRequirements } from "./picker-abilities.mjs";
import { sheetEliteNames } from "./elite-panel-controls.mjs";

const norm = v => String(v ?? "").trim().replace(/\s+/g, " ").toLowerCase();
const parts = name => String(name || "").split(/\s+\/\s+/).map(s => s.trim()).filter(Boolean);
const title = name => parts(name).find(s => /[а-яё]/i.test(s)) || name;
const keyOf = name => norm(parts(name)[0]);
const elites = new Map(ELITE_ARCHETYPES.map(e => [norm(e.name), e]));
const base = indexEliteTalents(ELITE_TALENTS_LIBRARY);
const pending = new WeakSet();
let extra;

function linked(item, name) {
  const grant = item.flags?.[NS]?.eliteGrant;
  return grant ? norm(grant) === norm(name) : norm(item.system?.source) === norm("Элитный архетип: " + name);
}

function itemKeyMap(items, type) {
  const map = new Map();
  for (const i of items) {
    if (i.type !== type || i.flags?.[NS]?.eliteMarker) continue;
    for (const part of parts(i.name)) map.set(norm(part), i);
    if (i.name === "Brutal Charge (WS.b) / Жестокий Натиск" && linked(i, "Суккуб")) {
      map.set(norm("Brutal Charge (½ WS.b)"), i);
    }
  }
  return map;
}

function match(map, name) {
  for (const part of parts(name)) {
    const found = map.get(norm(part));
    if (found) {
      // The Cold of Darkness и Cold of Darkness одинаково переведены.
      if (parts(name).length > 1 && parts(found.name).length > 1
        && keyOf(name) !== keyOf(found.name) && /^[a-z]/.test(keyOf(name)) && /^[a-z]/.test(keyOf(found.name))) continue;
      return found;
    }
  }
}

function rule(name, item, fallback) {
  const sys = item?.system;
  const blocks = [sys?.benefit || fallback, sys?.description, sys?.notes].filter(Boolean);
  const text = [...new Set(blocks)].join("\n\n") || "Описание не заполнено.";
  return {
    key: keyOf(name), name, label: title(name), itemId: item?.id,
    rating: sys?.hasRating ? [sys.rating, sys.hasRating2 ? sys.rating2 : null].filter(v => v != null).join(" / ") : "",
    text, segments: eliteSegments(text), source: fallback
  };
}

function traitRows(entry, items, state) {
  const given = items.filter(i => i.type === "trait" && !i.flags?.[NS]?.eliteMarker && linked(i, entry.name));
  const owned = itemKeyMap(given, "trait");
  const legacy = itemKeyMap(items.filter(i => !i.flags?.[NS]?.eliteGrant && !i.system?.source), "trait");
  const rows = new Map();
  for (const [name, text] of entry.traits || []) {
    const item = match(owned, name) || match(legacy, name);
    rows.set(item?.id || name, rule(name, item, text));
  }
  for (const item of given) if (!rows.has(item.id)) rows.set(item.id, rule(item.name, item));
  return [...rows.values()].map(row => ({ ...row, open: state.trait === row.key }));
}

async function sources(names) {
  let index;
  try { index = await loadEliteTalentIndex(); }
  catch (err) { console.warn("warhammer-dbc | Индекс талантов недоступен, использую встроенную библиотеку", err); }
  // Для Аэльдари отдельные ветки хранятся в тематических папках.
  if (!extra && (!index || names.some(n => !elites.get(norm(n))?.talents?.length))) {
    const { TALENT_LIBRARY } = await import("../../constants/talents-library.mjs");
    extra = indexEliteTalents(TALENT_LIBRARY);
  }
  return index;
}

function choices(entry, index) {
  const docs = new Map();
  // Если есть авторский список, он задаёт состав ветки. В старых папках
  // компендиума встречаются прежние варианты тех же талантов и стадий Пакта.
  const explicit = !!entry.talents?.length;
  const listed = new Map(eliteTalentRows(entry, explicit ? base : extra).map(({ doc }) => [keyOf(doc.name), doc]));
  for (const { doc } of eliteTalentRows(entry, index)) {
    const key = keyOf(doc.name);
    // У старых редакций иногда совпадает только английская часть названия
    // (например, Vow Stage), но отличаются требования и уровни.
    if (key && (!explicit || norm(listed.get(key)?.name) === norm(doc.name))) docs.set(key, { doc, reference: listed.get(key)?.system?.benefit });
  }
  for (const [key, doc] of listed) if (!docs.has(key)) docs.set(key, { doc });
  const starting = splitTopLevel(entry.freeTalents || "").filter(s => !FREE_TALENT_ACTUALLY_TRAIT_RE.test(s.trim()));
  // Автоматическая выдача только для однозначных стартовых записей.
  // Специализации, обмены, условия и развилки остаются в штатном Становлении.
  for (const raw of starting) {
    if (!/^[a-z][a-z '\u2019-]+$/i.test(raw.trim())) continue;
    const key = norm(raw);
    const doc = (index || extra).byName.get(key);
    if (doc && !docs.has(key) && !dynamicAptKind(doc.name)) docs.set(key, { doc, start: true });
  }
  return { docs, starting: ruTalentString(starting.join(", ")) };
}

function requirementsContext(items, names, index) {
  const ownedTalents = new Set();
  for (const i of items) {
    if (!["talent", "trait"].includes(i.type)) continue;
    const key = keyOf(i.name);
    ownedTalents.add(key);
    ownedTalents.add(key.replace(/\s*\([^)]*\)\s*$/, "").trim());
  }
  return {
    ownedTalents, actorElites: names.map(norm),
    talentNames: new Set([...(index || extra).byName.keys(), ...base.byName.keys()])
  };
}

function displayDoc(doc) {
  const folder = globalThis.game?.packs?.get?.("warhammer-dbc.talents")?.folders?.get?.(doc.folder);
  return folder ? { name: doc.name, system: doc.system, folder } : doc;
}

export async function elitePanelContext(sheet, names = sheetEliteNames(sheet.actor)) {
  if (!names.length) return null;
  const { actor } = sheet;
  const view = sheet._eliteView || {};
  const active = names.includes(view.active) ? view.active : names[0];
  const items = Array.from(actor.items);
  const owned = itemKeyMap(items, "talent");
  const index = await sources(names);
  const opts = requirementsContext(items, names, index);
  const apts = charAptitudeSet(actor.system.aptitudes);
  const edit = sheet.isEditable && actor.isOwner !== false;
  const cards = names.map(name => {
    const entry = elites.get(norm(name)) || { name };
    const state = view.cards?.get(name) || {};
    const resource = edit && Object.hasOwn(ELITE_RES, name) ? ELITE_RES[name] : null;
    const consoleLabel = resource ? (resource.blink ? "Варп-Рывок" : resource.label)
      : edit && name === "Некрокузнец" ? "Протоколы" : null;
    const showConsole = Boolean(consoleLabel && state.mode === "console");
    const balance = resource?.max && actor.getFlag ? resValue(actor, resource) + "/" + resource.max(actor) : "";
    const traits = traitRows(entry, items, state);
    for (const row of traits) {
      const item = row.itemId && items.find(i => i.id === row.itemId);
      Object.assign(row, eliteTools("trait", row.name, item, row.source, actor.system, edit, actor));
    }
    if (edit && globalThis.game?.user?.isGM) {
      const known = itemKeyMap(items, "trait");
      for (const row of traits) row.restore = !row.itemId && !match(known, row.name);
    }
    const { docs, starting } = choices(entry, index);
    for (const i of items) {
      if (i.type === "talent" && linked(i, name) && !docs.has(keyOf(i.name))) docs.set(keyOf(i.name), { doc: i, start: true });
    }
    const talents = Array.from(docs.values(), ({ doc, start, reference }) => {
      const data = displayDoc(doc);
      const item = match(owned, doc.name);
      const row = rule(doc.name, item, doc.system?.benefit || doc.system?.description);
      const tools = eliteTools("talent", row.name, item, row.source, actor.system, edit, actor);
      if (reference && reference.trim() !== (item?.system?.benefit || row.source || "").trim()) tools.canonical = reference;
      const requirements = start ? [] : pickerTalentRequirements(data, actor, opts);
      const dyn = dynamicAptKind(data.name);
      const rank = eliteTalentRank(actor, data);
      const available = !item || (rank && !rank.full && rank.owned > 0);
      return {
        ...row, ...tools, start, requirements, rank, tier: rank?.tier || doc.system?.tier || 1, open: state.talent === row.key,
        unmet: requirements.some(r => r.ok === false),
        price: start || !available ? null : dyn ? dynamicTalentCostRange(actor, data, apts, dyn) : computeTalentPricing(actor, data, apts).xp,
        buy: !!(edit && available && !start), grant: !!(edit && available && globalThis.game?.user?.isGM)
      };
    }).sort((a, b) => Number(!!a.start) - Number(!!b.start) || a.tier - b.tier || a.label.localeCompare(b.label, "ru"));
    return {
      art: globalThis.foundry?.utils?.getRoute ? artFrame(archetypeArtKey(entry), { w: 285, h: 76, frac: 1 }) : "",
      name, category: entry.group || entry.god || entry.race, icon: eliteEmblemUrl(entry), theme: eliteEmblemKey(entry),
      active: active === name, folded: !!state.folded, consoleLabel, showConsole, balance,
      showTalents: !showConsole && (state.mode === "talents" || !traits.length),
      traits, talents, owned: talents.filter(t => t.itemId).length, starting
    };
  });
  return { cards, multi: names.length > 1 };
}

// Проверки повторяются при нажатии и после возможного диалога требований.
export async function addEliteTalent(sheet, name, key, mode) {
  const { actor } = sheet;
  const grant = mode === "grant";
  const allowed = () => sheet.isEditable && actor.isOwner !== false &&
    (!grant || globalThis.game?.user?.isGM) && sheetEliteNames(actor).includes(name);
  if (!allowed() || (!grant && mode !== "buy") || pending.has(actor)) return;
  pending.add(actor);
  try {
    const index = await sources([name]);
    const entry = elites.get(norm(name)) || { name };
    const choice = choices(entry, index).docs.get(key);
    if (!choice || (choice.start && !grant)) return;
    const id = choice.doc._id || choice.doc.id;
    const doc = id ? await game.packs.get("warhammer-dbc.talents").getDocument(id) : choice.doc;
    if (!doc || doc.type !== "talent" || keyOf(doc.name) !== key) {
      ui.notifications.warn("Запись изменилась. Откройте лист заново.");
      return;
    }
    const rank = eliteTalentRank(actor, doc);
    const canCreate = () => allowed() && (rank ? !rank.full && rank.owned === eliteTalentRank(actor, doc)?.owned
      : !match(itemKeyMap(actor.items, "talent"), doc.name));
    if (!canCreate()) return;
    const opts = requirementsContext(actor.items, sheetEliteNames(actor), index);
    const reqs = grant ? [] : pickerTalentRequirements(doc, actor, opts);
    return await addPickerItem(actor, doc, "talent", charAptitudeSet(actor.system.aptitudes), reqs,
      { grant: grant ? name : null, canCreate });
  } finally {
    pending.delete(actor);
  }
}

// Точечное восстановление у старых персонажей. Ни списания опыта,
// ни повторного применения маркера, ни удаления старых предметов.
export async function restoreEliteTrait(sheet, name, key) {
  const actor = sheet.actor;
  const entry = elites.get(norm(name));
  if (!entry || pending.has(actor) || !sheet.isEditable || actor.isOwner === false
    || !globalThis.game?.user?.isGM || !sheetEliteNames(actor).includes(name)) return;
  const data = eliteTraitGrants(entry).find(d => keyOf(d.name) === key);
  if (!data || match(itemKeyMap(actor.items, "trait"), data.name)) return;
  pending.add(actor);
  try {
    await actor.createEmbeddedDocuments("Item", [data]);
  } finally {
    pending.delete(actor);
  }
}
