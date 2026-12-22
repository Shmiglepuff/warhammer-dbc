import test from "node:test";
import assert from "node:assert/strict";
import { reserveTorpedoesAsGM } from "../module/helpers/ship-ammo.mjs";
import { addVaultBatch } from "../module/helpers/apothecarion/vault.mjs";
import { executeDealCommit } from "../module/apps/trade/deal-commit.mjs";
import { mergeLegacyCraftProjects } from "../module/apps/craft/store.mjs";
import { buildActorSnapshot } from "../module/apps/downtime/execute.mjs";
import { normalizeDowntimeState } from "../module/apps/downtime/store.mjs";

test("V06 — второй пуск не может списать последнюю торпеду повторно", async () => {
  let receipts = [];
  const item = {
    uuid: "Actor.ship.Item.last", id: "last", type: "torpedo",
    system: { quantity: 1 }, parent: { items: new Map() },
    getFlag: () => receipts,
    async update(patch) {
      await new Promise(resolve => setImmediate(resolve));
      this.system.quantity = patch["system.quantity"];
      receipts = patch["flags.warhammer-dbc.launchReceipts"];
    }
  };
  item.parent.items.set(item.id, item);
  const fire = request => reserveTorpedoesAsGM(item, { count: 1, request });
  assert.deepEqual(await Promise.all([fire("A"), fire("B")]), [true, false]);
  assert.equal(await fire("A"), true);
  assert.deepEqual(receipts, ["A"]);
  assert.equal(item.system.quantity, 0);
});

test("Q03 — объединять можно только одинаково проверенные партии", () => {
  for (const assessed of [true, false]) {
    const { state } = addVaultBatch({}, { assessed, qty: 4 });
    const extra = addVaultBatch(state, { assessed: !assessed }).state;
    const final = addVaultBatch(extra, { assessed, qty: 2 }).state;
    assert.deepEqual(final.vault.map(b => [b.assessed, b.qty]), [[!assessed, 1], [assessed, 6]]);
  }
});

test("M04 — перенос сохраняет настройки безымянного исследования", () => {
  const proj = { id: "project", mode: "research", title: "", gmMod: 15, baseBank: 100 };
  const migrated = mergeLegacyCraftProjects([{ id: "other", title: "Work" }], [{ userId: "gm", projects: [proj] }]);
  assert.equal(migrated.find(p => p.id === "project")?.gmMod, 15);
});

test("L04 и L05 — сохраняются нулевая лояльность и прерванный перелёт", () => {
  const snapshot = buildActorSnapshot({ actorId: "m" }, [{ id: "m", loyalty: 0 }]);
  assert.equal(snapshot.loyalty, 0);
  const persisted = normalizeDowntimeState({ shipId: "ship", pendingTransit: true, assignments: [{ id: "a", kind: "training", done: true }] });
  assert.equal(persisted.pendingTransit, true);
  assert.equal(persisted.assignments[0].done, true);
});

test("T01–T03 — выдача 11 отдельных предметов, пустая ссылка и отмена оплаты", async () => {
  let paid = false, delivered = [], cancelled = false, missing = true;
  const pc = {
    id: "buyer", name: "Buyer", system: { wallet: { scrip: 100 } },
    async update(patch) {
      if (cancelled) return undefined;
      this.system.wallet.scrip = patch["system.wallet.scrip"];
      paid = true;
      return this;
    },
    async createEmbeddedDocuments(_, batch) {
      delivered = batch.map((doc, id) => ({ ...doc, id }));
      return delivered;
    },
    async deleteEmbeddedDocuments(_, ids) {
      delivered = delivered.filter(doc => !ids.includes(doc.id));
    }
  };
  const buy = () => executeDealCommit({
    dealRecord: {
      offerLots: [{ kind: "currency", currencyKey: "scrip", qty: 50 }],
      wantLots: [{ itemUuid: "Item.weapon", qty: 11 }]
    },
    computedDeal: { market: { short: "QA" }, offerItems: [], wantItems: [] },
    pc, recip: pc, requester: { isGM: true }, postChat: false,
    resolveUuid: () => missing ? null : ({ type: "weapon", name: "gun", system: {} })
  });
  assert.equal((await buy()).ok, false);
  assert.equal(paid, false);
  missing = false;
  cancelled = true;
  await assert.rejects(buy(), /Запись отменена/);
  assert.deepEqual(delivered, []);
  cancelled = false;
  assert.equal((await buy()).ok, true);
  assert.equal(delivered.length, 11);
  assert.equal(pc.system.wallet.scrip, 50);
});
