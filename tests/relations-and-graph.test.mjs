// tests/relations-and-graph.test.mjs
// Тесты системы связей, допуска «Знакомые НПС», защиты секретов ГМа и раскладки «Паутины Связей».

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { RELATION_KINDS, NPC_STATUSES, TRUST_SCALE, formatTrustSigned, trustLabel } from "../module/constants/relations.mjs";
import {
  computeGraphLayout,
  computeEdgeCurve,
  selectNodesInRect,
  arrangeNodesGroup,
  sanitizeEdgeBends,
  worldPointToEdgeBend,
  edgeBendToWorldPoint,
  reverseEdgeBends,
  flipEdgeBends
} from "../module/apps/relations/layout.mjs";
import {
  NS,
  RELATIONS_SETTING,
  resolveActorPortrait,
  loadRelationsRegistry,
  getVisibleRegistry,
  getLinkableTargetsFor,
  getActorRelations,
  resolveNodeProfile,
  applyRelationsOpAsGM,
  registerRelationsRefresher,
  unregisterRelationsRefresher
} from "../module/apps/relations/store.mjs";
import { TAB_MANIFEST } from "../module/sheets/actor/lazy-tabs.mjs";
import { HOT_TEMPLATES, RARE_ACTOR_TABS } from "../module/helpers/template-loader.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");

test("relations constants cover all 16 kinds (split Retinue & Subordinate), 8 NPC statuses, and -3..+3 trust scale", () => {
  assert.equal(RELATION_KINDS.length, 16);
  assert.equal(NPC_STATUSES.length, 8);
  assert.equal(TRUST_SCALE.length, 7);
  const kindKeys = new Set(RELATION_KINDS.map(k => k.key));
  for (const k of ["ally", "brotherhood", "romance", "family", "mentor", "patron", "vassal", "subordinate", "bond", "debt", "contact", "neutral", "suspicion", "rival", "betrayer", "enemy"]) {
    assert.ok(kindKeys.has(k), `missing relation kind ${k}`);
  }
  const vassal = RELATION_KINDS.find(k => k.key === "vassal");
  const subordinate = RELATION_KINDS.find(k => k.key === "subordinate");
  assert.equal(vassal?.label, "Свита");
  assert.equal(subordinate?.label, "Подчинённый");
  for (const k of RELATION_KINDS) {
    assert.ok(!k.short.endsWith("."), `relation kind ${k.key} short label must not be abbreviated (got ${k.short})`);
  }
  const statusKeys = new Set(NPC_STATUSES.map(s => s.key));
  for (const s of ["alive", "wounded", "captive", "hiding", "corrupted", "missing", "unknown", "dead"]) {
    assert.ok(statusKeys.has(s), `missing NPC status ${s}`);
  }
  assert.equal(formatTrustSigned(2), "+2");
  assert.equal(formatTrustSigned(-3), "−3");
  assert.equal(formatTrustSigned(0), "0");
  assert.equal(trustLabel(3), "Беззаветная верность");
  assert.equal(trustLabel(-3), "Кровная вражда");
});

test("resolveActorPortrait skips stock mystery-man, falls back to prototypeToken/scene token/snapshot", () => {
  const prevCanvas = globalThis.canvas;
  try {
    globalThis.canvas = {
      tokens: {
        placeables: [
          { document: { actorId: "aScene", texture: { src: "tokens/inquisitor.webp" } } }
        ]
      }
    };
    // 1. Custom actor.img takes priority
    assert.equal(
      resolveActorPortrait({ id: "a1", img: "portraits/hero.webp", prototypeToken: { texture: { src: "tok.webp" } } }),
      "portraits/hero.webp"
    );
    // 2. Stock mystery-man.svg falls back to prototypeToken.texture.src
    assert.equal(
      resolveActorPortrait({ id: "a2", img: "icons/svg/mystery-man.svg", prototypeToken: { texture: { src: "tokens/marine.webp" } } }),
      "tokens/marine.webp"
    );
    // 3. Stock img & stock prototypeToken fall back to active scene token texture
    assert.equal(
      resolveActorPortrait({ id: "aScene", img: "icons/svg/mystery-man.svg", prototypeToken: { texture: { src: "icons/svg/mystery-man.svg" } } }),
      "tokens/inquisitor.webp"
    );
    // 4. Null actor preserves knownNpc snapshot fallbackImg instead of overwriting with mystery-man
    assert.equal(resolveActorPortrait(null, "portraits/saved-npc.webp"), "portraits/saved-npc.webp");
    // 5. Completely empty falls back to default placeholder
    assert.equal(resolveActorPortrait(null, ""), "icons/svg/mystery-man.svg");
  } finally {
    globalThis.canvas = prevCanvas;
  }
});

test("relations store enforces Known NPCs access, hides GM secrets from players, and syncs bidirectionally", async () => {
  const prevGame = globalThis.game;
  const prevUi = globalThis.ui;

  const settingsStore = new Map([[`${NS}.${RELATIONS_SETTING}`, { knownNpcs: {}, links: [], layout: {} }]]);
  const gm = { id: "gm1", isGM: true };
  const p1 = { id: "u1", isGM: false };
  const p2 = { id: "u2", isGM: false };

  const pc1 = {
    id: "pc1", name: "Кесарион", type: "character", img: "pc1.webp",
    hasPlayerOwner: true, ownership: { u1: 3 },
    system: { archetype: "Повелитель Ночи" },
    testUserPermission: (u, lvl) => u.id === "u1" || lvl === "LIMITED"
  };
  const pc2 = {
    id: "pc2", name: "Валерия", type: "character", img: "pc2.webp",
    hasPlayerOwner: true, ownership: { u2: 3 },
    system: { archetype: "Вольный Торговец" },
    testUserPermission: (u, lvl) => u.id === "u2" || lvl === "LIMITED"
  };
  const npcSecret = {
    id: "npcSecret", name: "Инквизитор Крейвен", type: "character", img: "inq.webp",
    hasPlayerOwner: false, ownership: {},
    system: { archetype: "Ордо Маллеус" },
    testUserPermission: () => false
  };
  const npcBroker = {
    id: "npcBroker", name: "Скупщик Зара", type: "character", img: "zara.webp",
    hasPlayerOwner: false, ownership: {},
    system: { archetype: "Холодный Торговец" },
    testUserPermission: () => false
  };

  const actors = [pc1, pc2, npcSecret, npcBroker];
  const actorMap = new Map(actors.map(a => [a.id, a]));
  let refreshHits = 0;
  const onRef = () => { refreshHits++; };
  registerRelationsRefresher(onRef);

  try {
    globalThis.ui = { notifications: { warn: () => {}, info: () => {} } };
    globalThis.game = {
      user: gm,
      users: { activeGM: gm, contents: [gm, p1, p2] },
      actors: { contents: actors, get: (id) => actorMap.get(id) || null },
      settings: {
        get: (ns, key) => settingsStore.get(`${ns}.${key}`),
        set: async (ns, key, val) => { settingsStore.set(`${ns}.${key}`, structuredClone(val)); }
      }
    };

    // 1. Пока НПС не отмечены знакомыми, игрок 1 НЕ может создать связь с npcBroker или npcSecret
    assert.equal(getLinkableTargetsFor("pc1", loadRelationsRegistry(), p1).map(t => t.id).includes("npcBroker"), false);
    assert.equal(await applyRelationsOpAsGM({
      op: "upsertLink",
      link: { fromId: "pc1", toId: "npcBroker", kind: "contact", trust: 1 }
    }, p1), false, "player cannot link to unknown NPC");

    // 2. ГМ открывает npcBroker ТОЛЬКО для pc1 (scope='selected') с публичным досье (без статблока!)
    assert.equal(await applyRelationsOpAsGM({
      op: "setKnownNpc",
      npc: {
        actorId: "npcBroker",
        role: "Холодный Торговец",
        faction: "Порт-Странник",
        status: "alive",
        publicNote: "Торгует ксенотехом в нижних доках.",
        scope: "selected",
        allowedActorIds: ["pc1"]
      }
    }, gm), true);

    // Игрок 1 теперь видит npcBroker в списке целей, а игрок 2 — НЕТ!
    assert.equal(getLinkableTargetsFor("pc1", loadRelationsRegistry(), p1).some(t => t.id === "npcBroker"), true);
    assert.equal(getLinkableTargetsFor("pc2", loadRelationsRegistry(), p2).some(t => t.id === "npcBroker"), false);

    // Игрок 1 НЕ имеет прав на лист НПС (canOpenSheet === false), но получает безопасный публичный профиль
    const safeProf = resolveNodeProfile("npcBroker", loadRelationsRegistry(), p1);
    assert.equal(safeProf.canOpenSheet, false);
    assert.equal(safeProf.name, "Скупщик Зара");
    assert.equal(safeProf.publicNote, "Торгует ксенотехом в нижних доках.");

    // 3. Игрок 1 создаёт связь pc1 -> npcBroker (попытка пробросить gmNote/gmHidden игроком отсекается!)
    assert.equal(await applyRelationsOpAsGM({
      op: "upsertLink",
      link: {
        fromId: "pc1", toId: "npcBroker", kind: "contact", trust: 2,
        label: "Поставщик редких клинков", note: "Обещал скидку",
        gmNote: "SPOOF", gmHidden: true
      }
    }, p1), true);

    const created = loadRelationsRegistry().links[0];
    assert.equal(created.gmNote, "", "player cannot write gmNote");
    assert.equal(created.gmHidden, false, "player cannot set gmHidden");

    // 4. ГМ добавляет секретную заметку к этой связи и отдельную скрытую интригу npcSecret -> pc1
    assert.equal(await applyRelationsOpAsGM({
      op: "upsertLink",
      link: { ...created, gmNote: "Работает на Инквизицию" }
    }, gm), true);
    assert.equal(await applyRelationsOpAsGM({
      op: "upsertLink",
      link: { fromId: "npcSecret", toId: "pc1", kind: "enemy", trust: -3, label: "Тайное досье", gmNote: "Готовит засаду", gmHidden: true }
    }, gm), true);

    // ГМ видит обе связи и gmNote; Игрок 1 видит только свою связь и БЕЗ gmNote!
    const visGM = getVisibleRegistry(gm);
    const visP1 = getVisibleRegistry(p1);
    assert.equal(visGM.links.length, 2);
    assert.equal(visGM.links.find(l => l.id === created.id)?.gmNote, "Работает на Инквизицию");
    assert.equal(visP1.links.length, 1, "gmHidden link completely hidden from player");
    assert.equal(visP1.links[0].gmNote, "", "gmNote stripped from player view");

    // 5. Игрок 2 НЕ может редактировать или удалить связь Игрока 1
    assert.equal(await applyRelationsOpAsGM({ op: "deleteLink", linkId: created.id }, p2), false);

    // 6. ГМ создаёт связь pc2 -> npcSecret с опцией revealNpcTo: сразу открывает npcSecret для pc2!
    assert.equal(await applyRelationsOpAsGM({
      op: "upsertLink",
      link: { fromId: "pc2", toId: "npcSecret", kind: "rival", trust: -1, label: "Допрос на орбите" },
      revealNpcTo: { actorId: "npcSecret", forActorId: "pc2", mode: "selected" }
    }, gm), true);

    assert.equal(getActorRelations("pc2", p2).some(r => r.otherId === "npcSecret"), true);

    // 7. ГМ перетаскивает скрытого НПС на карту (saveLayout) — хранится в layout, скрыт от не-допущенных игроков, и может быть убран через removeNodeId
    assert.equal(await applyRelationsOpAsGM({
      op: "saveLayout",
      positions: { npcSecret: { x: 320, y: 210, pinned: true } }
    }, gm), true);
    assert.deepEqual(loadRelationsRegistry().layout.npcSecret, { x: 320, y: 210, pinned: true });
    assert.equal(await applyRelationsOpAsGM({ op: "saveLayout", positions: { npcSecret: { x: 1, y: 1, pinned: true } } }, p1), false, "player cannot write global layout");
    assert.equal(await applyRelationsOpAsGM({ op: "saveLayout", removeNodeId: "npcSecret" }, gm), true);
    assert.equal(loadRelationsRegistry().layout.npcSecret, undefined);
    assert.ok(refreshHits >= 6);
  } finally {
    unregisterRelationsRefresher(onRef);
    globalThis.game = prevGame;
    globalThis.ui = prevUi;
  }
});

test("computeGraphLayout places nodes without collisions and preserves pinned coordinates", () => {
  const nodes = [
    { id: "a", isParty: true },
    { id: "b", isParty: true },
    { id: "c", isParty: false },
    { id: "d", isParty: false },
    { id: "e", isParty: false }
  ];
  const edges = [
    { fromId: "a", toId: "b" },
    { fromId: "a", toId: "c" },
    { fromId: "b", toId: "d" },
    { fromId: "c", toId: "e" }
  ];
  const pos = computeGraphLayout(nodes, edges, { a: { x: 120, y: 140, pinned: true } });
  assert.deepEqual(pos.a, { x: 120, y: 140 }, "pinned node keeps exact coordinates");
  const ids = Object.keys(pos);
  assert.equal(ids.length, 5);
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      const d = Math.hypot(pos[ids[i]].x - pos[ids[j]].x, pos[ids[i]].y - pos[ids[j]].y);
      assert.ok(d >= 70, `nodes ${ids[i]} and ${ids[j]} must not overlap (dist=${d.toFixed(1)})`);
    }
  }

  // Перетаскивание одного узла при фиксации текущих позиций остальных не должно сдвигать соседей
  const pinnedAll = Object.fromEntries(Object.entries(pos).map(([id, p]) => [id, { x: p.x, y: p.y, pinned: true }]));
  pinnedAll.b = { x: pos.b.x + 250, y: pos.b.y - 120, pinned: true };
  const afterDrag = computeGraphLayout(nodes, edges, pinnedAll);
  assert.deepEqual(afterDrag.b, { x: pos.b.x + 250, y: pos.b.y - 120 });
  for (const id of ["a", "c", "d", "e"]) {
    assert.deepEqual(afterDrag[id], pos[id], `sibling node ${id} must stay frozen when node b is dragged`);
  }
});

test("Relations tab wiring keeps HOT_TEMPLATES <= 15, HBS < 300 LOC, and registers lazy tab & CSS", () => {
  assert.ok(HOT_TEMPLATES.length <= 15, `HOT_TEMPLATES (${HOT_TEMPLATES.length}) must stay <= 15`);
  assert.ok(RARE_ACTOR_TABS.relations, "tab-relations registered in RARE_ACTOR_TABS");
  assert.ok(TAB_MANIFEST.relations, "relations entry present in TAB_MANIFEST");
  for (const rel of ["templates/actor/parts/tab-relations.hbs", "templates/apps/relations-graph.hbs"]) {
    const loc = fs.readFileSync(path.join(ROOT, rel), "utf8").split(/\r?\n/).length;
    assert.ok(loc < 300, `${rel} must be < 300 LOC (got ${loc})`);
  }
  const cssIndex = fs.readFileSync(path.join(ROOT, "styles/warhammer-dbc.css"), "utf8");
  assert.match(cssIndex, /cog\/cog-relations\.css/);

  // 1. Вкладка связей не протекает в «Показатели» и другие вкладки
  const relCss = fs.readFileSync(path.join(ROOT, "styles/cog/cog-relations.css"), "utf8");
  assert.match(relCss, /\.rel-tab:not\(\.active\)\s*\{\s*display:\s*none\s*!important;/);
  assert.match(relCss, /\.rel-tab\.active\s*\{[\s\S]*?display:\s*flex;/);

  // 2. Чёткий нативный зум графа и подписи рёбер, жёстко закреплённые внутри SVG <g class="rg-edge">
  const graphHbs = fs.readFileSync(path.join(ROOT, "templates/apps/relations-graph.hbs"), "utf8");
  const tabHbs = fs.readFileSync(path.join(ROOT, "templates/actor/parts/tab-relations.hbs"), "utf8");
  const charSheetHbs = fs.readFileSync(path.join(ROOT, "templates/actor/character-sheet.hbs"), "utf8");
  const actorSheetJs = fs.readFileSync(path.join(ROOT, "module/sheets/actor-sheet.mjs"), "utf8");
  const hudCss = fs.readFileSync(path.join(ROOT, "styles/cog/cog-hud.css"), "utf8");
  assert.match(graphHbs, /class="rg-svg-world"/);
  assert.match(graphHbs, /class="rg-elbl-g"/);
  assert.doesNotMatch(graphHbs, /class="rg-edge-labels"/);
  assert.match(graphHbs, /--rg-z:/);
  assert.doesNotMatch(graphHbs, /loading="lazy"/);
  assert.doesNotMatch(tabHbs, /loading="lazy"/);
  assert.match(relCss, /\.rg-elbl-g\s*\{[\s\S]*?pointer-events:\s*all;/);

  // 2b. В листе персонажа кнопка «СВЯЗИ» сразу открывает Граф без дублирующей вкладки «Досье связей»
  assert.match(charSheetHbs, /<a class="item rel-open-graph" data-rel-act="graph"/);
  assert.doesNotMatch(charSheetHbs, /tab-relations\.hbs/);
  assert.match(actorSheetJs, /if \(!onlyTab \|\| need\("relationsUI"\)\) bindRelationsUI\.call\(this, html\);/);

  // 2c. Всплывающая панель оружия в HUD поднята выше шильдика WS/BS и разведена от центрального портрета
  assert.match(hudCss, /\.whx-sock-pop\s*\{[\s\S]*?bottom:\s*calc\(100%\s*\+\s*44px\);/);
  assert.match(hudCss, /\.whx-socket\.is-main \.whx-sock-pop\s*\{[\s\S]*?right:\s*-2px;/);
  assert.match(hudCss, /\.whx-socket\.is-off \.whx-sock-pop\s*\{[\s\S]*?left:\s*-2px;/);

  // 3. Быстрое переключение видимости НПС в 1 клик + мгновенное связывание без диалога выбора перса
  const dialogsJs = fs.readFileSync(path.join(ROOT, "module/apps/relations/dialogs.mjs"), "utf8");
  const graphJs = fs.readFileSync(path.join(ROOT, "module/apps/relations-graph.mjs"), "utf8");
  const listenerJs = fs.readFileSync(path.join(ROOT, "module/sheets/character/listeners/relations.mjs"), "utf8");
  assert.match(dialogsJs, /data-qvis=/);
  assert.match(graphHbs, /data-act="node-scope"/);
  assert.match(graphJs, /\[data-act=node-scope\]/);
  assert.match(graphHbs, /class="rg-wire-preview"/);
  assert.match(graphHbs, /data-act="set-edge-kind"/);
  assert.match(graphJs, /async _createOrSelectLink\(/);
  assert.match(tabHbs, /data-rel-act="npc-quick-vis"/);
  assert.match(listenerJs, /npc-quick-vis/);

  // 4. Вертикальная центровка однострочных полей и селектов в шапке листа
  const reqCss = fs.readFileSync(path.join(ROOT, "styles/cog/cog-sheet-reliquary.css"), "utf8");
  assert.match(reqCss, /line-height:\s*1\s*!important;/);

  // 5. Выделение рамкой и групповые действия в «Паутине Связей»
  assert.match(graphHbs, /class="rg-marquee"/);
  assert.match(graphHbs, /data-act="toggle-drag-tool"/);
  assert.match(graphHbs, /data-act="multi-arrange"/);
  assert.match(graphHbs, /is-multi-sel/);
  assert.match(relCss, /\.rg-marquee\s*\{/);
  assert.match(relCss, /\.rg-node\.is-multi-sel \.rg-node-orb/);

  // 6. Явная стрелка направления (markerUnits=userSpaceOnUse + обрезка кривой до портрета и кнопки направления)
  assert.match(graphHbs, /markerUnits="userSpaceOnUse"/);
  assert.match(graphHbs, /data-act="set-edge-dir"/);
  assert.match(graphHbs, /data-act="flip-edge-dir"/);
  assert.match(graphHbs, /data-directed="/);
  assert.match(dialogsJs, /name="dirMode"/);
});

test("computeEdgeCurve trims directed edges cleanly outside orb and lower nameplate", () => {
  // Взаимная связь идёт прямо к центрам узлов (endTrim = 0)
  const mut = computeEdgeCurve(100, 300, 400, 100, { curveOffset: 16, directed: false, targetLarge: true });
  assert.equal(mut.endTrim, 0);
  assert.equal(mut.ex, 400);
  assert.equal(mut.ey, 100);

  // Направленная сверху вниз (к портрету цели сверху) — обрезка строго по радиусу орба (36 / 40 при zoom=1)
  const topNpc = computeEdgeCurve(200, 50, 200, 350, { curveOffset: 0, directed: true, targetLarge: false, zoom: 1 });
  assert.equal(topNpc.endTrim, 36);
  assert.ok(Math.abs(Math.hypot(200 - topNpc.ex, 350 - topNpc.ey) - 36) <= 2);

  const topParty = computeEdgeCurve(200, 50, 200, 350, { curveOffset: 0, directed: true, targetLarge: true, zoom: 1 });
  assert.equal(topParty.endTrim, 40);
  assert.ok(Math.abs(Math.hypot(200 - topParty.ex, 350 - topParty.ey) - 40) <= 2);

  // Направленная снизу вверх (проходит под плашкой имени цели) — выносит стрелку за нижнюю границу плашки (> 75px)
  const fromBelow = computeEdgeCurve(180, 420, 260, 120, { curveOffset: 24, directed: true, targetLarge: true, zoom: 1 });
  assert.ok(fromBelow.endTrim >= 75 && fromBelow.endTrim <= 120, `expected nameplate clearance trim, got ${fromBelow.endTrim}`);
  assert.ok(fromBelow.ey > 120 + 68, `arrow tip ey=${fromBelow.ey} must sit visibly below target nameplate`);

  // При отдалении (zoom=0.45) нижняя плашка крупнее в мировых координатах — обрезка растёт и пилюля сдвигается к источнику
  const fromBelowZoomOut = computeEdgeCurve(95, -72, 261, -348, { curveOffset: 26, directed: true, targetLarge: true, zoom: 0.45 });
  assert.ok(fromBelowZoomOut.endTrim >= 125, `zoomed-out nameplate clearance must be >= 125 (got ${fromBelowZoomOut.endTrim})`);
  assert.ok(fromBelowZoomOut.my > fromBelowZoomOut.ey + 30, `edge pill (my=${fromBelowZoomOut.my}) must stay clear of arrowhead (ey=${fromBelowZoomOut.ey})`);

  // Близкие узлы — обрезка не превышает 45% длины отрезка
  const close = computeEdgeCurve(100, 200, 100, 100, { curveOffset: 0, directed: true, targetLarge: false, zoom: 1 });
  assert.ok(close.endTrim <= 45, `close-node trim must stay <= 45 (got ${close.endTrim})`);
});

test("selectNodesInRect and arrangeNodesGroup handle marquee selection and group alignment cleanly", () => {
  const positions = {
    n1: { x: 100, y: 100 },
    n2: { x: 240, y: 130 },
    n3: { x: 380, y: 110 },
    n4: { x: 800, y: 600 }
  };

  // Перевёрнутый прямоугольник (тянули справа-налево и снизу-вверх)
  const hit1 = selectNodesInRect(positions, { x1: 400, y1: 180, x2: 80, y2: 80 });
  assert.deepEqual(hit1.sort(), ["n1", "n2", "n3"]);

  // Учёт pad (задевание края портрета узла)
  const hitPad = selectNodesInRect(positions, { x1: 120, y1: 120, x2: 220, y2: 140 }, { pad: 28 });
  assert.deepEqual(hitPad.sort(), ["n1", "n2"]);

  // Выравнивание в ряд сохраняет центр масс и равномерный шаг
  const row = arrangeNodesGroup(positions, ["n3", "n1", "n2"], "row", { gapX: 160 });
  assert.equal(Object.keys(row).length, 3);
  assert.equal(row.n1.y, row.n2.y);
  assert.equal(row.n2.y, row.n3.y);
  assert.equal(row.n2.x - row.n1.x, 160);
  assert.equal(row.n3.x - row.n2.x, 160);

  // Выравнивание в столбец
  const col = arrangeNodesGroup(positions, ["n1", "n2", "n3"], "col", { gapY: 140 });
  assert.equal(col.n1.x, col.n2.x);
  assert.equal(col.n3.y - col.n1.y, 140);
  assert.equal(col.n2.y - col.n3.y, 140);

  // Сетка и круг для 4 узлов — без наложений
  const grid = arrangeNodesGroup(positions, ["n1", "n2", "n3", "n4"], "grid", { gapX: 170, gapY: 140 });
  assert.equal(Object.keys(grid).length, 4);
  const circle = arrangeNodesGroup(positions, ["n1", "n2", "n3", "n4"], "circle");
  assert.equal(Object.keys(circle).length, 4);
  for (const a of Object.keys(circle)) {
    for (const b of Object.keys(circle)) {
      if (a >= b) continue;
      assert.ok(Math.hypot(circle[a].x - circle[b].x, circle[a].y - circle[b].y) >= 120);
    }
  }

  // Меньше 2 узлов — ничего не меняет
  assert.deepEqual(arrangeNodesGroup(positions, ["n1"], "row"), {});
});

test("relations store supports batchSetKnownScope and batch removeNodeIds for multi-selection (GM only)", async () => {
  const prevGame = globalThis.game;
  const settingsStore = new Map([[`${NS}.${RELATIONS_SETTING}`, {
    knownNpcs: {},
    factions: { fac_1: { id: "fac_1", name: "Ордо Ксенос", scope: "all" } },
    links: [],
    layout: {
      npc1: { x: 100, y: 100, pinned: true },
      npc2: { x: 200, y: 100, pinned: true },
      pc1: { x: 300, y: 100, pinned: true }
    }
  }]]);
  const gm = { id: "gm1", isGM: true };
  const p1 = { id: "u1", isGM: false };
  const actors = [
    { id: "pc1", name: "Кесарион", type: "character", hasPlayerOwner: true, ownership: { u1: 3 } },
    { id: "npc1", name: "Вольфрам", type: "character", hasPlayerOwner: false, ownership: {} },
    { id: "npc2", name: "Брутус", type: "character", hasPlayerOwner: false, ownership: {} }
  ];
  const actorMap = new Map(actors.map(a => [a.id, a]));
  try {
    globalThis.game = {
      user: gm,
      users: { activeGM: gm, contents: [gm, p1] },
      actors: { contents: actors, get: (id) => actorMap.get(id) || null },
      settings: {
        get: (ns, key) => settingsStore.get(`${ns}.${key}`),
        set: async (ns, key, val) => { settingsStore.set(`${ns}.${key}`, structuredClone(val)); }
      }
    };

    // Игрок не может массово менять видимость
    assert.equal(await applyRelationsOpAsGM({ op: "batchSetKnownScope", actorIds: ["npc1", "npc2"], scope: "all" }, p1), false);

    // ГМ открывает сразу обоих НПС (пропуская pc1 и fac_1)
    assert.equal(await applyRelationsOpAsGM({ op: "batchSetKnownScope", actorIds: ["npc1", "npc2", "pc1", "fac_1"], scope: "all" }, gm), true);
    const regAfterOpen = loadRelationsRegistry();
    assert.equal(regAfterOpen.knownNpcs.npc1?.scope, "all");
    assert.equal(regAfterOpen.knownNpcs.npc2?.scope, "all");
    assert.equal(regAfterOpen.knownNpcs.pc1, undefined);

    // ГМ массово скрывает обратно и убирает со схемы batch removeNodeIds
    assert.equal(await applyRelationsOpAsGM({ op: "batchSetKnownScope", actorIds: ["npc1", "npc2"], scope: "none" }, gm), true);
    assert.equal(await applyRelationsOpAsGM({ op: "saveLayout", removeNodeIds: ["npc1", "npc2"] }, gm), true);
    const regAfterRem = loadRelationsRegistry();
    assert.equal(regAfterRem.layout.npc1, undefined);
    assert.equal(regAfterRem.layout.npc2, undefined);
    assert.deepEqual(regAfterRem.layout.pc1, { x: 300, y: 100, pinned: true });
  } finally {
    globalThis.game = prevGame;
  }
});

test("player can toggle and reverse directed arrow on own link without allowing third-party hijack", async () => {
  const prevGame = globalThis.game;
  const settingsStore = new Map([[`${NS}.${RELATIONS_SETTING}`, {
    knownNpcs: {
      npc1: { actorId: "npc1", name: "Мастер-канонир", scope: "all", allowedActorIds: [] }
    },
    factions: {},
    links: [],
    layout: {}
  }]]);
  const gm = { id: "gm1", isGM: true };
  const p1 = { id: "u1", isGM: false };
  const p2 = { id: "u2", isGM: false };
  const actors = [
    { id: "pc1", name: "Кесарион", type: "character", hasPlayerOwner: true, ownership: { u1: 3 } },
    { id: "pc2", name: "Маркор", type: "character", hasPlayerOwner: true, ownership: { u2: 3 } },
    { id: "npc1", name: "Мастер-канонир", type: "character", hasPlayerOwner: false, ownership: {} }
  ];
  const actorMap = new Map(actors.map(a => [a.id, a]));
  try {
    globalThis.game = {
      user: gm,
      users: { activeGM: gm, contents: [gm, p1, p2] },
      actors: { contents: actors, get: (id) => actorMap.get(id) || null },
      settings: {
        get: (ns, key) => settingsStore.get(`${ns}.${key}`),
        set: async (ns, key, val) => { settingsStore.set(`${ns}.${key}`, structuredClone(val)); }
      }
    };

    // Игрок 1 создаёт направленную связь pc1 -> npc1 (Подчинённый)
    assert.equal(await applyRelationsOpAsGM({
      op: "upsertLink",
      link: { fromId: "pc1", toId: "npc1", kind: "subordinate", mutual: false }
    }, p1), true);
    const l1 = loadRelationsRegistry().links[0];
    assert.equal(l1.kind, "subordinate");
    assert.equal(l1.mutual, false);

    // Игрок 1 разворачивает стрелку: npc1 -> pc1
    assert.equal(await applyRelationsOpAsGM({
      op: "upsertLink",
      link: { ...l1, fromId: "npc1", toId: "pc1", mutual: false }
    }, p1), true);
    const l2 = loadRelationsRegistry().links[0];
    assert.equal(l2.fromId, "npc1");
    assert.equal(l2.toId, "pc1");
    assert.equal(l2.mutual, false);

    // Игрок 1 по-прежнему видит свою входящую связь и может развернуть её обратно
    assert.equal(getActorRelations("pc1", p1).length, 1);
    assert.equal(await applyRelationsOpAsGM({
      op: "upsertLink",
      link: { ...l2, fromId: "pc1", toId: "npc1", mutual: false }
    }, p1), true);

    // Игрок 2 НЕ может изменить или развернуть эту связь
    assert.equal(await applyRelationsOpAsGM({
      op: "upsertLink",
      link: { ...l2, fromId: "npc1", toId: "pc1", mutual: false }
    }, p2), false);
  } finally {
    globalThis.game = prevGame;
  }
});

test("bendable relation edges: 1-bend pass-through, multi-bend S-curve spline, reversal symmetry, and store persistence", async () => {
  // 1. Локальные координаты (t, n) ↔ мировые координаты + разворот направления без смещения геометрии
  const b1 = worldPointToEdgeBend(100, 200, 500, 200, 300, 80);
  assert.equal(b1.t, 0.5);
  assert.equal(b1.n, -120);
  const w1 = edgeBendToWorldPoint(100, 200, 500, 200, b1);
  assert.equal(Math.round(w1.x), 300);
  assert.equal(Math.round(w1.y), 80);

  const rev = reverseEdgeBends([b1]);
  const wRev = edgeBendToWorldPoint(500, 200, 100, 200, rev[0]);
  assert.equal(Math.round(wRev.x), 300);
  assert.equal(Math.round(wRev.y), 80);

  const flipped = flipEdgeBends([b1]);
  assert.equal(flipped[0].n, 120);

  // 2. Один изгиб: кривая проходит ровно через точку изгиба (handle совпадает с точкой (300, 80))
  const c1 = computeEdgeCurve(100, 200, 500, 200, { bends: [b1], directed: false });
  assert.match(c1.path, /^M 100 200 Q 300 -40 500 200$/);
  assert.equal(c1.handles.length, 1);
  assert.equal(c1.handles[0].x, 300);
  assert.equal(c1.handles[0].y, 80);
  assert.equal(c1.mx, 300);
  assert.equal(c1.my, 80);
  assert.equal(c1.addPoints.length, 2);

  // 3. Два изгиба (S-кривая): плавный кубический сплайн Catmull-Rom + обрезка направленной стрелки
  const sBends = [{ t: 0.3, n: -110 }, { t: 0.7, n: 110 }];
  const c2 = computeEdgeCurve(100, 200, 500, 200, { bends: sBends, directed: true, targetLarge: true, zoom: 1 });
  assert.match(c2.path, /^M 100 200 C /);
  assert.equal(c2.handles.length, 2);
  assert.ok(c2.endTrim >= 36, `directed spline must trim arrowhead outside orb (got ${c2.endTrim})`);
  assert.ok(Math.hypot(500 - c2.ex, 200 - c2.ey) >= 34, "directed spline tip must stay outside target orb");
  assert.equal(c2.handleNearLabel, false);

  // 4. Ограничение sanitizeEdgeBends: не более 4 точек и зажим координат
  const clamped = sanitizeEdgeBends([
    { t: 10, n: 9999 },
    { t: -9, n: -9999 },
    { t: 0.3, n: 20 },
    { t: 0.7, n: -20 },
    { t: 0.9, n: 50 }
  ]);
  assert.equal(clamped.length, 4);
  assert.equal(clamped[0].t, 2.5);
  assert.equal(clamped[0].n, 1800);
  assert.equal(clamped[1].t, -1.5);
  assert.equal(clamped[1].n, -1800);

  // 5. Сохранение bends в реестре через applyRelationsOpAsGM
  const prevGame = globalThis.game;
  const settingsStore = new Map([[`${NS}.${RELATIONS_SETTING}`, { knownNpcs: {}, factions: {}, links: [], layout: {} }]]);
  const gm = { id: "gm1", isGM: true };
  try {
    globalThis.game = {
      user: gm,
      users: { activeGM: gm, contents: [gm] },
      actors: { contents: [], get: () => null },
      settings: {
        get: (ns, key) => settingsStore.get(`${ns}.${key}`),
        set: async (ns, key, val) => { settingsStore.set(`${ns}.${key}`, structuredClone(val)); }
      }
    };
    assert.equal(await applyRelationsOpAsGM({
      op: "upsertLink",
      link: { fromId: "a1", toId: "b1", kind: "ally", mutual: false, bends: sBends }
    }, gm), true);
    const saved = loadRelationsRegistry().links[0];
    assert.deepEqual(saved.bends, sBends);
  } finally {
    globalThis.game = prevGame;
  }

  // 6. Шаблон и CSS содержат ручки изгиба и кнопки инспектора
  const graphHbs = fs.readFileSync(path.join(ROOT, "templates/apps/relations-graph.hbs"), "utf8");
  const relCss = fs.readFileSync(path.join(ROOT, "styles/cog/cog-relations.css"), "utf8");
  assert.match(graphHbs, /class="rg-bend-handle"/);
  assert.match(graphHbs, /class="rg-bend-add"/);
  assert.match(graphHbs, /data-act="edge-add-bend"/);
  assert.match(graphHbs, /data-act="edge-reset-bend"/);
  assert.match(relCss, /\.rg-bend-handle\s*\{/);
  assert.match(relCss, /\.rg-bend-add\s*\{/);
});
