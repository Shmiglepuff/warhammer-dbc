import test from "node:test";
import assert from "node:assert/strict";

import { TAROT_DECK } from "../module/constants/tarot.mjs";
import { TAROT_DOMAINS, TAROT_CARD_SEMANTICS, TAROT_CONSTELLATIONS } from "../module/constants/tarot-semantics.mjs";
import { analyzeTarotSpread } from "../module/helpers/tarot-oracle.mjs";

test("TAROT_CARD_SEMANTICS covers all 78 cards with valid domains, motifs, and omen scores", () => {
  assert.equal(TAROT_DECK.length, 78);
  for (const card of TAROT_DECK) {
    const sem = TAROT_CARD_SEMANTICS[card.n];
    assert.ok(sem, `Missing semantics for card #${card.n} (${card.name})`);
    assert.ok(Number.isInteger(sem.upOmen) && sem.upOmen >= -3 && sem.upOmen <= 3, `Invalid upOmen on #${card.n}`);
    assert.ok(Number.isInteger(sem.revOmen) && sem.revOmen >= -3 && sem.revOmen <= 3, `Invalid revOmen on #${card.n}`);
    assert.ok(typeof sem.upMotif === "string" && sem.upMotif.length >= 10, `Weak upMotif on #${card.n}`);
    assert.ok(typeof sem.revMotif === "string" && sem.revMotif.length >= 10, `Weak revMotif on #${card.n}`);
    assert.ok(Array.isArray(sem.upTags) && sem.upTags.length >= 2, `Missing upTags on #${card.n}`);
    assert.ok(Array.isArray(sem.revTags) && sem.revTags.length >= 2, `Missing revTags on #${card.n}`);
    for (const t of [...sem.upTags, ...sem.revTags]) {
      assert.ok(TAROT_DOMAINS[t], `Unknown domain tag "${t}" on card #${card.n}`);
    }
  }
  assert.ok(TAROT_CONSTELLATIONS.length >= 25);
});

test("analyzeTarotSpread returns null on empty spread and gracefully handles partial spreads", () => {
  assert.equal(analyzeTarotSpread({ spread: "cross", slots: [{ cardN: null }, { cardN: null }] }), null);
  assert.equal(analyzeTarotSpread(null), null);

  const partial = analyzeTarotSpread({
    spread: "cross",
    slots: [{ cardN: 5, reversed: false }, { cardN: null }, { cardN: null }, { cardN: null }]
  });
  assert.ok(partial);
  assert.equal(partial.drawnCount, 1);
  assert.equal(partial.totalSlots, 4);
  assert.equal(partial.isPartial, true);
  assert.equal(partial.threads.length, 1);
  assert.equal(partial.trajectory, null);
  assert.ok(partial.summaryText.includes("Бог Император"));
});

test("analyzeTarotSpread classifies blessed, cursed, and volatile extremes accurately", () => {
  const blessed = analyzeTarotSpread({
    spread: "cross",
    slots: [
      { cardN: 5, reversed: false },
      { cardN: 9, reversed: false },
      { cardN: 18, reversed: false },
      { cardN: 26, reversed: false }
    ]
  });
  assert.equal(blessed.verdict.key, "blessed");
  assert.equal(blessed.vault.key, "clear");
  assert.equal(blessed.scale.key, "cosmic");
  assert.equal(blessed.trajectory.label, "Ровная поступь");

  const cursed = analyzeTarotSpread({
    spread: "cross",
    slots: [
      { cardN: 16, reversed: false },
      { cardN: 50, reversed: false },
      { cardN: 47, reversed: false },
      { cardN: 37, reversed: false }
    ]
  });
  assert.equal(cursed.verdict.key, "cursed");
  assert.ok(cursed.constellations.some(c => c.id === "pall_of_discordia"));

  const volatile = analyzeTarotSpread({
    spread: "cross",
    slots: [
      { cardN: 5, reversed: false },
      { cardN: 46, reversed: false },
      { cardN: 16, reversed: true },
      { cardN: 18, reversed: false }
    ]
  });
  assert.equal(volatile.verdict.key, "volatile");
  assert.ok(volatile.constellations.some(c => c.id === "throne_and_abyss"));
});

test("analyzeTarotSpread builds Cross lens arcs and Pentagram axes including unreliable Hand & ritual warnings", () => {
  const crossTurn = analyzeTarotSpread({
    spread: "cross",
    slots: [
      { cardN: 16, reversed: false }, // -3
      { cardN: 46, reversed: false }, // -2
      { cardN: 9, reversed: false },  // +3
      { cardN: 18, reversed: false }  // +2
    ]
  });
  assert.equal(crossTurn.threads.length, 2);
  assert.equal(crossTurn.trajectory.label, "Перелом к просвету");
  assert.ok(crossTurn.verdict.icon.startsWith("systems/warhammer-dbc/assets/rogue-trader/"));

  // Два однотипных звена в Кресте не должны повторять одинаковый каркас фразы
  const crossSamePolarity = analyzeTarotSpread({
    spread: "cross",
    slots: [
      { cardN: 60, reversed: true },
      { cardN: 9, reversed: false },
      { cardN: 3, reversed: true },
      { cardN: 33, reversed: false }
    ]
  });
  assert.notEqual(
    crossSamePolarity.threads[0].text.slice(0, 18),
    crossSamePolarity.threads[1].text.slice(0, 18)
  );

  const penta = analyzeTarotSpread({
    spread: "penta",
    slots: [
      { cardN: 73, reversed: true },  // Heart: Дворянин rev
      { cardN: 27, reversed: false }, // Mind: Инквизитор up
      { cardN: 55, reversed: true },  // Hand: Незнакомец rev (unreliable!)
      { cardN: 49, reversed: false }, // Eye: Повелитель Перемен
      { cardN: 66, reversed: true }   // Shadow: Губернатор rev
    ],
    lastRitual: { success: false, deg: 2, corruptedCards: 2 }
  });
  assert.equal(penta.threads.length, 3);
  assert.ok(penta.threads[1].text.includes("ненадёжен"));
  assert.equal(penta.ritualNote.kind, "corrupted");
  assert.ok(penta.constellations.some(c => c.id === "hunters_eye"));
  assert.ok(penta.gmAdvice.hooks.length >= 2);
  assert.ok(penta.gmAdvice.visionText.length > 10);
});

test("analyzeTarotSpread is deterministic, supports variations, and runs well under 1 ms per spread", () => {
  const spread = {
    spread: "penta",
    slots: [
      { cardN: 25, reversed: false },
      { cardN: 37, reversed: false },
      { cardN: 7, reversed: false },
      { cardN: 13, reversed: false },
      { cardN: 20, reversed: true }
    ]
  };
  const a = analyzeTarotSpread(spread, { variation: 0 });
  const b = analyzeTarotSpread(spread, { variation: 0 });
  assert.deepEqual(a, b);
  assert.ok(a.constellations.some(c => c.id === "echo_of_heresy"));

  const t0 = performance.now();
  for (let i = 0; i < 500; i++) {
    const r = analyzeTarotSpread(spread, { variation: i % 5 });
    assert.ok(r.summaryText.length > 40);
  }
  const elapsed = performance.now() - t0;
  assert.ok(elapsed < 250, `Expected 500 spreads < 250ms, got ${elapsed.toFixed(1)}ms`);
});
