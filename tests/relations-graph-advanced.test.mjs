// tests/relations-graph-advanced.test.mjs
// Тесты расширенных возможностей «Паутины Связей»:
// 1. «Тайный пакт» (видимость связи только для двух сторон и ГМа)
// 2. Скрытие и удаление любых персонажей (включая ПК) со схемы + возврат
// 3. Токен-копии (дубликаты существующих персонажей для нескольких групп на одном поле)
// 4. Свободное рисование (карандаш, рамки-группы, подписи, ластик и права доступа)

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import {
  ALIAS_ID_PREFIX,
  isAliasNodeId,
  LINK_VISIBILITY_MODES,
  normalizeLinkVisibility,
  GRAPH_DRAW_COLORS
} from "../module/constants/relations.mjs";
import {
  simplifyPoints,
  pointsToSvgPath,
  sanitizeDrawing,
  prepareDrawingView
} from "../module/apps/relations/drawings.mjs";
import {
  NS,
  RELATIONS_SETTING,
  loadRelationsRegistry,
  getVisibleRegistry,
  resolveNodeProfile,
  baseActorIdOf,
  canUserSeeNode,
  canUserSeeLink,
  applyRelationsOpAsGM
} from "../module/apps/relations/store.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");

function makeTestWorld() {
  const settingsStore = new Map([[`${NS}.${RELATIONS_SETTING}`, {
    knownNpcs: {}, factions: {}, aliases: {}, links: [], layout: {},
    hiddenNodes: [], removedNodes: [], drawings: []
  }]]);
  const gm = { id: "gm1", isGM: true };
  const p1 = { id: "u1", isGM: false };
  const p2 = { id: "u2", isGM: false };
  const p3 = { id: "u3", isGM: false };

  const pc1 = {
    id: "pc1", name: "Лорд-капитан Валькор", type: "character", img: "pc1.webp",
    hasPlayerOwner: true, ownership: { u1: 3 }, system: { archetype: "Вольный Торговец" },
    testUserPermission: (u, lvl) => u.id === "u1" || lvl === "LIMITED"
  };
  const pc2 = {
    id: "pc2", name: "Сенешаль Мора", type: "character", img: "pc2.webp",
    hasPlayerOwner: true, ownership: { u2: 3 }, system: { archetype: "Сенешаль" },
    testUserPermission: (u, lvl) => u.id === "u2" || lvl === "LIMITED"
  };
  const pc3 = {
    id: "pc3", name: "Навигатор Талис", type: "character", img: "pc3.webp",
    hasPlayerOwner: true, ownership: { u3: 3 }, system: { archetype: "Навигатор" },
    testUserPermission: (u, lvl) => u.id === "u3" || lvl === "LIMITED"
  };
  const npc1 = {
    id: "npc1", name: "Магос Келл", type: "character", img: "npc1.webp",
    hasPlayerOwner: false, ownership: {}, system: { archetype: "Техножрец" },
    testUserPermission: () => false
  };
  const actors = [pc1, pc2, pc3, npc1];
  const actorMap = new Map(actors.map(a => [a.id, a]));
  const gameMock = {
    user: gm,
    users: { activeGM: gm, contents: [gm, p1, p2, p3] },
    actors: { contents: actors, get: (id) => actorMap.get(id) || null },
    settings: {
      get: (ns, key) => settingsStore.get(`${ns}.${key}`),
      set: async (ns, key, val) => { settingsStore.set(`${ns}.${key}`, structuredClone(val)); }
    }
  };
  return { gm, p1, p2, p3, pc1, pc2, pc3, npc1, gameMock };
}

test("Secret Pact (visibility: participants) is visible ONLY to GM and the two sides, including via token copies", async () => {
  const prevGame = globalThis.game;
  const { gm, p1, p2, p3, gameMock } = makeTestWorld();
  try {
    globalThis.game = gameMock;
    assert.equal(LINK_VISIBILITY_MODES.length, 3);
    assert.equal(normalizeLinkVisibility("participants"), "participants");
    assert.equal(normalizeLinkVisibility(undefined, true), "gm");

    // Player 1 creates a secret pact with Player 2 (pc1 <-> pc2)
    assert.equal(await applyRelationsOpAsGM({
      op: "upsertLink",
      link: { fromId: "pc1", toId: "pc2", kind: "bond", visibility: "participants", label: "Тайная сделка" }
    }, p1), true);

    const reg = loadRelationsRegistry();
    assert.equal(reg.links.length, 1);
    assert.equal(reg.links[0].visibility, "participants");
    assert.equal(reg.links[0].gmHidden, false);

    // GM, Player 1, and Player 2 ALL see it; Player 3 sees NOTHING!
    assert.equal(getVisibleRegistry(gm).links.length, 1);
    assert.equal(getVisibleRegistry(p1).links.length, 1);
    assert.equal(getVisibleRegistry(p2).links.length, 1);
    assert.equal(getVisibleRegistry(p3).links.length, 0, "third player must NOT see secret pact between pc1 and pc2");
    assert.equal(canUserSeeLink(reg.links[0], reg, p3), false);

    // Player 1 cannot escalate to visibility: "gm"
    assert.equal(await applyRelationsOpAsGM({
      op: "upsertLink",
      link: { ...reg.links[0], visibility: "gm" }
    }, p1), true);
    assert.equal(loadRelationsRegistry().links[0].visibility, "public");
    assert.equal(loadRelationsRegistry().links[0].gmHidden, false);

    // GM puts alias copies of pc1 & pc2 and adds a secret pact between the copies -> p1 & p2 see it, p3 does NOT!
    assert.equal(await applyRelationsOpAsGM({
      op: "createAliases",
      items: [
        { id: "dup_c1", actorId: "pc1", tag: "Свита", x: 500, y: 100 },
        { id: "dup_c2", actorId: "pc2", tag: "Свита", x: 700, y: 100 }
      ]
    }, gm), true);
    assert.equal(await applyRelationsOpAsGM({
      op: "upsertLink",
      link: { fromId: "dup_c1", toId: "dup_c2", kind: "bond", visibility: "participants", label: "Тайный сговор копий" }
    }, gm), true);

    const pactAlias = loadRelationsRegistry().links.find(l => l.fromId === "dup_c1");
    assert.ok(pactAlias);
    assert.equal(canUserSeeLink(pactAlias, loadRelationsRegistry(), p1), true);
    assert.equal(canUserSeeLink(pactAlias, loadRelationsRegistry(), p2), true);
    assert.equal(canUserSeeLink(pactAlias, loadRelationsRegistry(), p3), false, "alias secret pact also stays hidden from third players");
  } finally {
    globalThis.game = prevGame;
  }
});

test("GM can hide, remove, and restore ANY character (including PCs and aliases) without affecting Foundry Actors", async () => {
  const prevGame = globalThis.game;
  const { gm, p1, p2, gameMock } = makeTestWorld();
  try {
    globalThis.game = gameMock;

    // 1. Player cannot hide or remove nodes
    assert.equal(await applyRelationsOpAsGM({ op: "setNodesHidden", nodeIds: ["pc2"], hidden: true }, p1), false);
    assert.equal(await applyRelationsOpAsGM({ op: "removeNodesFromBoard", nodeIds: ["pc2"] }, p1), false);

    // 2. GM hides PC2 from players
    assert.equal(await applyRelationsOpAsGM({ op: "setNodesHidden", nodeIds: ["pc2"], hidden: true }, gm), true);
    let reg = loadRelationsRegistry();
    assert.equal(canUserSeeNode("pc2", reg, p1), false, "hidden PC is invisible to other players");
    assert.equal(canUserSeeNode("pc2", reg, gm), true, "GM still sees hidden PC");
    assert.equal(resolveNodeProfile("pc2", reg, gm).isHiddenNode, true);

    // GM unhides PC2
    assert.equal(await applyRelationsOpAsGM({ op: "setNodesHidden", nodeIds: ["pc2"], hidden: false }, gm), true);
    reg = loadRelationsRegistry();
    assert.equal(canUserSeeNode("pc2", reg, p1), true);
    assert.equal(resolveNodeProfile("pc2", reg, gm).isHiddenNode, false);

    // 3. GM links pc1 <-> pc2, then removes pc2 from the board
    assert.equal(await applyRelationsOpAsGM({
      op: "upsertLink",
      link: { fromId: "pc1", toId: "pc2", kind: "vassal", trust: 2 }
    }, gm), true);
    assert.equal(await applyRelationsOpAsGM({
      op: "saveLayout",
      positions: { pc2: { x: 250, y: 180, pinned: true } }
    }, gm), true);
    assert.equal(await applyRelationsOpAsGM({
      op: "removeNodesFromBoard",
      nodeIds: ["pc2"],
      deleteLinks: true
    }, gm), true);

    reg = loadRelationsRegistry();
    assert.ok(reg.removedNodes.includes("pc2"));
    assert.equal(reg.layout.pc2, undefined);
    assert.equal(reg.links.length, 0, "links attached to removed node were cleaned up");

    // 4. GM restores pc2 back to board with explicit position
    assert.equal(await applyRelationsOpAsGM({
      op: "restoreNodesToBoard",
      actorIds: ["pc2"],
      positions: { pc2: { x: 420, y: 260 } }
    }, gm), true);
    reg = loadRelationsRegistry();
    assert.equal(reg.removedNodes.includes("pc2"), false);
    assert.deepEqual(reg.layout.pc2, { x: 420, y: 260, pinned: true });
    assert.equal(p2.isGM, false);
  } finally {
    globalThis.game = prevGame;
  }
});

test("Token copies (aliases) allow multiple independent groups of the same characters on one board", async () => {
  const prevGame = globalThis.game;
  const { gm, p2, gameMock } = makeTestWorld();
  try {
    globalThis.game = gameMock;
    assert.equal(ALIAS_ID_PREFIX, "dup_");
    assert.equal(isAliasNodeId("dup_abc123"), true);
    assert.equal(isAliasNodeId("pc1"), false);

    // Group 1: Lord-Captain (pc1) <-> Seneschal (pc2) & Navigator (pc3)
    assert.equal(await applyRelationsOpAsGM({
      op: "upsertLink",
      link: { fromId: "pc1", toId: "pc2", kind: "vassal", trust: 3, label: "Свита Вольника" }
    }, gm), true);

    // Group 2: Cloned Retinue (pc2 & pc3 copies without pc1) with their own official relation
    assert.equal(await applyRelationsOpAsGM({
      op: "createAliases",
      items: [
        { id: "dup_mora", actorId: "pc2", tag: "Внутри свиты", x: 650, y: 200 },
        { id: "dup_talis", actorId: "pc3", tag: "Внутри свиты", x: 850, y: 200 }
      ]
    }, gm), true);

    // Player 2 owns pc2, so Player 2 can wire a link between dup_mora and dup_talis!
    assert.equal(await applyRelationsOpAsGM({
      op: "upsertLink",
      link: { fromId: "dup_mora", toId: "dup_talis", kind: "rival", trust: -1, label: "Спор за влияние" }
    }, p2), true);

    let reg = loadRelationsRegistry();
    assert.equal(reg.links.length, 2, "Group 1 and Group 2 links coexist independently");
    assert.equal(baseActorIdOf("dup_mora", reg), "pc2");

    const prof = resolveNodeProfile("dup_mora", reg, p2);
    assert.equal(prof.isAlias, true);
    assert.equal(prof.actorId, "pc2");
    assert.equal(prof.name, "Сенешаль Мора");
    assert.equal(prof.aliasTag, "Внутри свиты");

    // Updating alias tag & deleting alias leaves primary pc2 and Group 1 link completely untouched!
    assert.equal(await applyRelationsOpAsGM({ op: "updateAlias", aliasId: "dup_mora", tag: "Офиц. связи" }, gm), true);
    assert.equal(loadRelationsRegistry().aliases.dup_mora.tag, "Офиц. связи");

    assert.equal(await applyRelationsOpAsGM({ op: "removeNodesFromBoard", nodeIds: ["dup_mora"], deleteLinks: true }, gm), true);
    reg = loadRelationsRegistry();
    assert.equal(reg.aliases.dup_mora, undefined);
    assert.equal(reg.removedNodes.includes("pc2"), false, "deleting a copy must NEVER mark primary actor removed");
    assert.equal(reg.links.length, 1);
    assert.equal(reg.links[0].fromId, "pc1");
  } finally {
    globalThis.game = prevGame;
  }
});

test("Freehand drawings, group zone boxes, and text notes simplify, sanitize, and enforce owner/GM permissions", async () => {
  assert.ok(GRAPH_DRAW_COLORS.length >= 6);

  // Ramer-Douglas-Peucker simplification & smooth SVG path
  const dense = [];
  for (let i = 0; i <= 200; i++) dense.push([i * 3, Math.sin(i / 20) * 40]);
  const simp = simplifyPoints(dense, 3.5);
  assert.ok(simp.length >= 4 && simp.length <= 120, `simplified points count=${simp.length}`);
  const dPath = pointsToSvgPath(simp);
  assert.match(dPath, /^M .* Q .* L /);

  // Validation rejects degenerate shapes & sanitizes bad colors
  assert.equal(sanitizeDrawing({ type: "rect", x: 0, y: 0, w: 5, h: 5 }), null);
  assert.equal(sanitizeDrawing({ type: "text", x: 10, y: 10, label: "   " }), null);
  const cleanBox = sanitizeDrawing({ type: "rect", x: 200, y: 200, w: -180, h: -120, color: "javascript:alert(1)", label: "Группа 2" });
  assert.ok(cleanBox);
  assert.equal(cleanBox.x, 20);
  assert.equal(cleanBox.y, 80);
  assert.equal(cleanBox.w, 180);
  assert.equal(cleanBox.h, 120);
  assert.equal(cleanBox.color, "#e6b85c");

  const view = prepareDrawingView(cleanBox, { id: "u1", isGM: true });
  assert.equal(view.isRect, true);
  assert.equal(view.canDelete, true);

  // Store permissions: Player 1 creates, Player 2 cannot delete Player 1's drawing, GM can delete/clear all
  const prevGame = globalThis.game;
  const { gm, p1, p2, gameMock } = makeTestWorld();
  try {
    globalThis.game = gameMock;
    assert.equal(await applyRelationsOpAsGM({
      op: "addDrawing",
      drawing: { id: "drw_p1", type: "rect", x: 50, y: 50, w: 300, h: 200, label: "Свита Вольника", color: "#5cc8ff" }
    }, p1), true);
    assert.equal(await applyRelationsOpAsGM({
      op: "addDrawing",
      drawing: { id: "drw_gm", type: "text", x: 100, y: 30, label: "Официальные отношения", color: "#e6b85c" }
    }, gm), true);
    assert.equal(loadRelationsRegistry().drawings.length, 2);

    // Player 2 cannot delete Player 1's drawing
    assert.equal(await applyRelationsOpAsGM({ op: "deleteDrawing", drawingId: "drw_p1" }, p2), false);
    // Player 1 CAN delete own drawing, NOT GM's
    assert.equal(await applyRelationsOpAsGM({ op: "deleteDrawing", drawingId: "drw_gm" }, p1), false);
    assert.equal(await applyRelationsOpAsGM({ op: "deleteDrawing", drawingId: "drw_p1" }, p1), true);
    assert.equal(loadRelationsRegistry().drawings.length, 1);

    // GM clears all
    assert.equal(await applyRelationsOpAsGM({ op: "clearDrawings" }, gm), true);
    assert.equal(loadRelationsRegistry().drawings.length, 0);
  } finally {
    globalThis.game = prevGame;
  }
});

test("Relations Graph template stays < 300 LOC with zero XSS sinks and exposes all 5 new controls", () => {
  const hbs = fs.readFileSync(path.join(ROOT, "templates/apps/relations-graph.hbs"), "utf8");
  const css = fs.readFileSync(path.join(ROOT, "styles/cog/cog-relations.css"), "utf8");
  const loc = hbs.split(/\r?\n/).length;
  assert.ok(loc < 300, `relations-graph.hbs must be < 300 LOC (got ${loc})`);
  assert.doesNotMatch(hbs, /\{\{\{/, "relations-graph.hbs must have zero raw triple-stash XSS sinks");
  assert.doesNotMatch(css, /backdrop-filter/i, "cog-relations.css must not use backdrop-filter");

  for (const needle of [
    'class="rg-draw-layer"',
    'class="rg-draw-bar"',
    'data-act="toggle-draw"',
    'data-act="place-token"',
    'data-act="clone-node"',
    'data-act="multi-clone"',
    'data-act="set-edge-vis"',
    'data-act="node-hide-toggle"',
    'class="rg-node-dup"'
  ]) {
    assert.ok(hbs.includes(needle), `missing ${needle} in relations-graph.hbs`);
  }
});
