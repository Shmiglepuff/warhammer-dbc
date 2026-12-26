import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { ELITE_ARCHETYPES } from "../module/constants/elite-archetypes.mjs";
import { WhDialog } from "../module/helpers/dialog.mjs";
import { invalidatePack } from "../module/helpers/pack-cache.mjs";
import { elitePanelContext, addEliteTalent } from "../module/sheets/character/elite-panel.mjs";
import { sheetEliteNames } from "../module/sheets/character/elite-panel-controls.mjs";
import { ACTOR_TAB_SUBTEMPLATES } from "../module/helpers/template-loader.mjs";

const NS = "warhammer-dbc";
const packId = NS + ".talents";
const originalGame = globalThis.game, originalUi = globalThis.ui;

test.beforeEach(() => {
  invalidatePack(packId);
  globalThis.game = { user: { isGM: true }, packs: new Map() };
  globalThis.ui = { notifications: { info() {}, warn() {} } };
});
test.afterEach(() => {
  invalidatePack(packId);
  globalThis.game = originalGame;
  globalThis.ui = originalUi;
});

function fixture(...names) {
  const actor = {
    items: [], isOwner: true, type: "character", system: { eliteArchetypes: names },
    async createEmbeddedDocuments(kind, docs) {
      assert.equal(kind, "Item");
      const created = docs.map(d => ({ ...d, id: "doc" + this.items.length }));
      this.items.push(...created);
      return created;
    }
  };
  return { actor, isEditable: true };
}

test("Элитки: все ветки, папки Аэльдари и стартовые дары без загруженного компендиума", async () => {
  assert.ok(ACTOR_TAB_SUBTEMPLATES.abilities.some(p => p.endsWith("/elite-panel.hbs")));
  assert.equal(await elitePanelContext(fixture()), null);
  const sheet = fixture(...ELITE_ARCHETYPES.map(e => e.name));
  const { cards } = await elitePanelContext(sheet);
  assert.equal(cards.length, ELITE_ARCHETYPES.length);
  assert.equal(cards.filter(c => c.active).length, 1);
  for (const [i, e] of ELITE_ARCHETYPES.entries()) {
    const card = cards[i];
    assert.equal(card.traits.length, e.traits.length, e.name);
    assert.ok(card.traits.every(t => t.text && t.label), e.name);
    assert.equal(new Set(card.talents.map(t => t.key)).size, card.talents.length, e.name);
    if (e.talents?.length) assert.equal(card.talents.filter(t => !t.start).length, e.talents.length, e.name);
  }
  assert.equal(cards.find(c => c.name === "Экзарх Аспекта").talents.length, 18);
  assert.ok(cards.find(c => c.name === "Атхистаур (Мимик)").talents.length);
  assert.ok(cards.find(c => c.name === "Гемункул").talents.some(t => t.start && t.grant && !t.buy));
  assert.equal(cards.find(c => c.name === "Мастер Казней").starting, "");
});

test("Черты: устаревшие имена, маркер и изменения на листе без дублирования", async () => {
  const sheet = fixture();
  const a = sheet.actor;
  a.system.eliteArchetype = "Мастер Казней";
  assert.deepEqual(sheetEliteNames(a), ["Мастер Казней"]);
  delete a.system.eliteArchetype;
  const flags = { [NS]: { eliteGrant: "Мастер Казней" } };
  a.items.push({ type: "trait", flags: { [NS]: { ...flags[NS], eliteMarker: {} } }, name: "Маркер" });
  a.items.push({ type: "trait", flags, name: "Туманоходец", id: "own", system: { benefit: "Изменено ГМ", notes: "Заметка" } });
  a.items.push({ type: "trait", flags, name: "Ещё черта", id: "other", system: { benefit: "**Текст** <script>" } });
  const { cards: [card] } = await elitePanelContext(sheet);
  assert.equal(card.name, "Мастер Казней");
  assert.equal(card.traits.length, 6);
  assert.equal(card.traits.find(t => t.itemId === "own").text, "Изменено ГМ\n\nЗаметка");
  assert.ok(!card.traits.some(t => t.name === "Маркер"));
  const segments = card.traits.find(t => t.itemId === "other").segments;
  assert.equal(segments[0].bold, true);
  assert.deepEqual(segments.map(s => s.value), ["Текст", " <script>"]);
});

test("ГМ выдаёт талант с привязкой к элитке один раз даже при двойном нажатии", async () => {
  const sheet = fixture("Мастер Казней", "Ведьма");
  const [a] = (await elitePanelContext(sheet)).cards;
  const t = a.talents[0];
  const add = () => addEliteTalent(sheet, a.name, t.key, "grant");
  await Promise.all([add(), add()]);
  await add();
  const [doc] = sheet.actor.items;
  assert.equal(sheet.actor.items.length, 1);
  assert.equal(doc.system.cost, 0);
  assert.equal(doc.system.purchased, false);
  assert.equal(doc.system.granted, true);
  assert.equal(doc.flags[NS].eliteGrant, a.name);
  assert.ok(!("folder" in doc) && !("_id" in doc));
  const updated = (await elitePanelContext(sheet)).cards[0];
  assert.equal(updated.owned, 1);
  assert.equal(updated.talents[0].grant, false);
  assert.equal(updated.talents[0].buy, false);
});

test("Покупка: цена, проверка после диалога, отмена и доступ наблюдателя", async t => {
  const sheet = fixture("Мастер Казней");
  game.user.isGM = false;
  const [card] = (await elitePanelContext(sheet)).cards;
  const row = card.talents.find(r => r.unmet);
  assert.ok(row.buy && !row.grant);
  const add = mode => addEliteTalent(sheet, card.name, row.key, mode);
  await add("grant");
  const confirm = t.mock.method(WhDialog, "confirm", async () => false);
  await add("buy");
  assert.equal(confirm.mock.callCount(), 1);
  confirm.mock.mockImplementation(async () => { sheet.actor.system.eliteArchetypes = []; return true; });
  await add("buy");
  assert.equal(sheet.actor.items.length, 0);
  sheet.actor.system.eliteArchetypes = [card.name];
  confirm.mock.mockImplementation(async () => true);
  await add("buy");
  const [item] = sheet.actor.items;
  assert.equal(item.system.cost, row.price);
  assert.equal(item.system.purchased, true);
  assert.ok(!item.flags?.[NS]?.eliteGrant);
  sheet.isEditable = false;
  const observed = (await elitePanelContext(sheet)).cards[0];
  assert.ok(observed.traits.length && observed.talents.every(t => !t.buy && !t.grant));
  await addEliteTalent(sheet, card.name, card.talents[1].key, "buy");
  assert.equal(sheet.actor.items.length, 1);
});

test("Компендиум: старые стадии пакта не удваиваются, полный документ загружается по клику", async () => {
  const e = ELITE_ARCHETYPES.find(e => e.name === "Вампир");
  const doc = { name: e.talents[0][0], _id: "ref", type: "talent", folder: "f", system: { tier: 1, benefit: "Из компендиума" } };
  const old = { ...doc, name: "Pact Stage 1 / Стадия Пакта 1", _id: "old" };
  let loaded = 0;
  game.packs.set(packId, {
    collection: packId, folders: new Map([["f", { name: e.name }]]),
    getIndex: async () => [doc, old],
    getDocument: async id => {
      loaded++;
      assert.equal(id, doc._id);
      return { ...doc, toObject: () => structuredClone({ ...doc, effects: [{ name: "Эффект" }] }) };
    }
  });
  const sheet = fixture(e.name);
  const card = (await elitePanelContext(sheet)).cards[0];
  assert.equal(card.talents.length, 5);
  assert.equal(loaded, 0);
  assert.equal(card.talents[0].text, doc.system.benefit);
  await addEliteTalent(sheet, e.name, card.talents[0].key, "grant");
  assert.equal(loaded, 1);
  assert.equal(sheet.actor.items[0].effects[0].name, "Эффект");
  assert.ok(!("_id" in sheet.actor.items[0]));
});

test("Фиксированная цена Пактов и обычные уровни Обета не смешиваются", async t => {
  const names = ["Вампир", "Мейстер", "Ревенант", "Когитор"];
  const sheet = fixture(...names, "Обет Крестоносца");
  const { cards } = await elitePanelContext(sheet);
  for (const card of cards.slice(0, 4)) assert.deepEqual(card.talents.map(r => r.price), [750, 1000, 1000, 1500, 2000]);
  assert.deepEqual(cards[4].talents.filter(t => !t.start).map(r => r.tier), [1, 1, 2, 2, 3]);
  t.mock.method(WhDialog, "confirm", async () => true);
  await addEliteTalent(sheet, names[0], cards[0].talents[0].key, "buy");
  assert.equal(sheet.actor.items[0].system.cost, 750);
});

test("Вкладка «Ночь» и пульт «Протоколы» элитки не перехватывают .nlt-root друг у друга", () => {
  const actorSheetSrc = fs.readFileSync(path.resolve("module/sheets/actor-sheet.mjs"), "utf8");
  const nightTabSrc = fs.readFileSync(path.resolve("module/nightlords/tab.mjs"), "utf8");
  assert.doesNotMatch(actorSheetSrc, /querySelector\?\.\(\s*["']\.nlt-root["']\s*\)/,
    "_mountNightTab must scope to .nlt-tab > .nlt-root, never bare .nlt-root (collides with .elq-console.nlt-root in abilities tab)");
  assert.match(actorSheetSrc, /\.nlt-tab\s*>\s*\.nlt-root/);
  assert.doesNotMatch(nightTabSrc, /querySelector\?\.\(\s*["']\.nlt-root["']\s*\)/,
    "refreshNightTabs must scope Night tab refresh to .nlt-tab > .nlt-root and refresh .elq-console panels with selectedElite");
  assert.match(nightTabSrc, /\.nlt-tab\s*>\s*\.nlt-root/);
  assert.match(nightTabSrc, /\.elq-card\s+\.elq-console\.nlt-root/);
});
