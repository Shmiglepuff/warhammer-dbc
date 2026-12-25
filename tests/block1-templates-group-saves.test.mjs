// tests/block1-templates-group-saves.test.mjs
// Комплексные юнит-тесты для 1A (Smart Templates: v14 Regions + v13 Fallback + Wall LoS)
// и 1B (1-Click GM Group Saves: пресеты, расчёт порогов/усталости/критов, применение последствий, чат-кнопки).

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  extractTemplateSpecFromWeapon,
  filterTokensByWallLoS,
  collectTargetsInRegionOrTemplate,
  placeSmartTemplate,
  buildPlaceTemplateButtonHtml,
  bindSmartTemplateChatHandlers
} from "../module/apps/smart-templates.mjs";

import {
  GROUP_SAVE_PRESETS,
  evaluateGroupSaveForActor,
  runGroupSave,
  applyGroupSaveFailure,
  GroupSavesDialog,
  openGroupSaveDialog,
  bindGroupSaveChatHandlers
} from "../module/apps/group-saves.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function makeActor(overrides = {}) {
  const system = structuredClone(overrides.system || {
    characteristics: {
      ws: { total: 40, bonus: 4 },
      bs: { total: 40, bonus: 4 },
      s:  { total: 40, bonus: 4 },
      t:  { total: 40, bonus: 4 },
      ag: { total: 45, bonus: 4 },
      wp: { total: 35, bonus: 3 },
      per: { total: 35, bonus: 3 }
    },
    skills: {
      dodge: { rank: "trained", miscBonus: 0 }
    },
    fatigue: { value: 0 },
    conditions: {
      stunned: false,
      stunnedRounds: 0,
      pinned: false,
      burning: false,
      burningLevel: 0,
      poisoned: false
    },
    wounds: { value: 12, max: 12, critical: 0 }
  });

  const actor = {
    id: overrides.id || "act1",
    uuid: overrides.uuid || `Actor.${overrides.id || "act1"}`,
    name: overrides.name || "Гвардеец",
    type: overrides.type || "character",
    isOwner: overrides.isOwner ?? true,
    system,
    items: overrides.items || [],
    effects: overrides.effects || [],
    flags: structuredClone(overrides.flags || {}),
    updates: [],
    async update(patch) {
      actor.updates.push(structuredClone(patch));
      for (const [k, v] of Object.entries(patch || {})) {
        const parts = k.split(".");
        let cur = actor;
        for (let i = 0; i < parts.length - 1; i++) {
          cur[parts[i]] ??= {};
          cur = cur[parts[i]];
        }
        cur[parts[parts.length - 1]] = structuredClone(v);
      }
      return actor;
    }
  };
  return actor;
}

function makeToken({ id, name, x, y, width = 1, height = 1, actor = null, uuid = "", actorLink = true } = {}) {
  const tokActor = actor || makeActor({ id: `a_${id}`, name: name || `Токен ${id}` });
  const tokUuid = uuid || `Scene.sc1.Token.${id}`;
  const doc = {
    id,
    uuid: tokUuid,
    name: name || tokActor.name,
    x,
    y,
    width,
    height,
    elevation: 0,
    rotation: 0,
    disposition: -1,
    actorLink,
    actor: tokActor
  };
  return {
    id,
    uuid: tokUuid,
    name: doc.name,
    x,
    y,
    center: { x: x + width * 50, y: y + height * 50 },
    document: doc,
    actor: tokActor,
    targeted: false,
    setTarget(flag) {
      this.targeted = Boolean(flag);
      const user = globalThis.game?.user;
      if (user?.targets instanceof Set) {
        if (flag) user.targets.add(this);
        else user.targets.delete(this);
      }
    }
  };
}

function makeButtonElement(className, dataset = {}) {
  const listeners = new Map();
  return {
    className,
    dataset: { ...dataset },
    disabled: false,
    textContent: "",
    addEventListener(type, fn) {
      listeners.set(type, fn);
    },
    async click() {
      const fn = listeners.get("click");
      if (fn) return fn({ preventDefault() {} });
    }
  };
}

function makeMockHtmlRoot(buttons = []) {
  return {
    querySelectorAll(sel) {
      const cls = sel.replace(/^\./, "");
      return buttons.filter(b => b.className.split(/\s+/).includes(cls));
    }
  };
}

function withGlobals(overrides, fn) {
  const saved = {};
  for (const key of Object.keys(overrides)) {
    saved[key] = Object.prototype.hasOwnProperty.call(globalThis, key) ? globalThis[key] : Symbol.for("unset");
    globalThis[key] = overrides[key];
  }
  const restore = () => {
    for (const [key, val] of Object.entries(saved)) {
      if (val === Symbol.for("unset")) delete globalThis[key];
      else globalThis[key] = val;
    }
  };
  try {
    const out = fn();
    if (out && typeof out.then === "function") {
      return out.finally(restore);
    }
    restore();
    return out;
  } catch (err) {
    restore();
    throw err;
  }
}

// ═════════════════════════════════════════════════════════════════════════════
//  1A. SMART TEMPLATES
// ═════════════════════════════════════════════════════════════════════════════

test("1A extractTemplateSpecFromWeapon detects Blast, Barrage, Smoke, Haywire, Spray, Flame, Blast+Flame, Psychic and returns null for non-AoE", () => {
  // Blast (4)
  const frag = extractTemplateSpecFromWeapon({
    weapon: { name: "Осколочная граната", system: { weaponProps: [{ key: "blast", rating: 4 }] } }
  });
  assert.equal(frag.kind, "blast");
  assert.equal(frag.shapeType, "circle");
  assert.equal(frag.radiusMeters, 4);
  assert.equal(frag.blastRating, 4);
  assert.equal(frag.allowDodge, true);
  assert.equal(frag.flame, false);

  // Barrage (6)
  const mortar = extractTemplateSpecFromWeapon({
    weapon: { name: "Миномёт", system: { weaponProps: [{ key: "barrage", rating: 6 }] } }
  });
  assert.equal(mortar.kind, "barrage");
  assert.equal(mortar.shapeType, "circle");
  assert.equal(mortar.radiusMeters, 6);
  assert.equal(mortar.dodgeMod, -10);

  // Smoke (5)
  const smoke = extractTemplateSpecFromWeapon({
    props: [{ key: "smoke", rating: 5 }]
  });
  assert.equal(smoke.kind, "smoke");
  assert.equal(smoke.shapeType, "circle");
  assert.equal(smoke.radiusMeters, 5);
  assert.equal(smoke.allowDodge, false);

  // Haywire (3)
  const haywire = extractTemplateSpecFromWeapon({
    props: ["haywire(3)"]
  });
  assert.equal(haywire.kind, "haywire");
  assert.equal(haywire.shapeType, "circle");
  assert.equal(haywire.radiusMeters, 3);

  // Spray (cone 30°, custom range 20 m)
  const spray = extractTemplateSpecFromWeapon({
    weapon: { name: "Кислотомёт", system: { range: 20, weaponProps: [{ key: "spray" }] } }
  });
  assert.equal(spray.kind, "spray");
  assert.equal(spray.shapeType, "cone");
  assert.equal(spray.angleDeg, 30);
  assert.equal(spray.lengthMeters, 20);
  assert.equal(spray.flame, false);

  // Spray default 30m when range omitted
  const sprayDefault = extractTemplateSpecFromWeapon({ isSpray: true });
  assert.equal(sprayDefault.shapeType, "cone");
  assert.equal(sprayDefault.lengthMeters, 30);

  // Flame (Flamer -> cone 30°, flame: true)
  const flamer = extractTemplateSpecFromWeapon({
    weapon: { name: "Имперский Огнемёт", system: { range: 20, weaponType: "flame", weaponProps: [{ key: "spray" }, { key: "flame" }] } }
  });
  assert.equal(flamer.kind, "flame");
  assert.equal(flamer.shapeType, "cone");
  assert.equal(flamer.angleDeg, 30);
  assert.equal(flamer.flame, true);

  // Blast + Flame -> circle (NOT cone) with flame: true
  const incendiary = extractTemplateSpecFromWeapon({
    weapon: { name: "Зажигательная граната", system: { weaponProps: [{ key: "blast", rating: 3 }, { key: "flame" }] } }
  });
  assert.equal(incendiary.shapeType, "circle");
  assert.equal(incendiary.radiusMeters, 3);
  assert.equal(incendiary.flame, true);

  // Psychic Blast (circle) & Psychic Cone
  const psyBlast = extractTemplateSpecFromWeapon({
    weapon: { type: "psyPower", name: "Огненный шторм", system: { powerType: "blast", weaponProps: [{ key: "blast", rating: 6 }, { key: "flame" }] } }
  });
  assert.equal(psyBlast.kind, "psychic_blast");
  assert.equal(psyBlast.shapeType, "circle");
  assert.equal(psyBlast.radiusMeters, 6);
  assert.equal(psyBlast.flame, true);

  const psyCone = extractTemplateSpecFromWeapon({
    isPsychic: true, isSpray: true, rangeMeters: 25
  });
  assert.equal(psyCone.kind, "psychic_cone");
  assert.equal(psyCone.shapeType, "cone");
  assert.equal(psyCone.angleDeg, 30);
  assert.equal(psyCone.lengthMeters, 25);

  // Ordinary non-AoE weapon -> null
  const bolter = extractTemplateSpecFromWeapon({
    weapon: { name: "Болтер Годвина", system: { range: 100, weaponType: "bolt", weaponProps: [{ key: "tearing" }] } }
  });
  assert.equal(bolter, null);

  // Custom color sanitization blocks CSS/HTML injection
  const badColor = extractTemplateSpecFromWeapon({ blastMeters: 4, color: 'red" onclick="alert(1)' });
  assert.match(badColor.color, /^#[0-9a-fA-F]{6}$/);
});

test("1A filterTokensByWallLoS separates clear and wall-blocked tokens and handles missing collision APIs", () => {
  const tOpen = makeToken({ id: "t1", name: "Открытый", x: 100, y: 100 }); // center 150,150
  const tWall = makeToken({ id: "t2", name: "За стеной", x: 400, y: 100 }); // center 450,150
  const origin = { x: 100, y: 100 };

  // Injected testCollisionFn blocks targets with x > 300
  const res = filterTokensByWallLoS(origin, [tOpen, tWall], {
    testCollisionFn: (_o, tgt) => tgt.x > 300
  });
  assert.deepEqual(res.clear.map(t => t.id), ["t1"]);
  assert.deepEqual(res.blocked.map(t => t.id), ["t2"]);

  // checkLoS = false skips wall blocking
  const noCheck = filterTokensByWallLoS(origin, [tOpen, tWall], {
    checkLoS: false,
    testCollisionFn: () => true
  });
  assert.equal(noCheck.clear.length, 2);
  assert.equal(noCheck.blocked.length, 0);

  // Without collision backend on globalThis, gracefully treats all tokens as clear
  const graceful = filterTokensByWallLoS(origin, [tOpen, tWall]);
  assert.equal(graceful.clear.length, 2);
  assert.equal(graceful.blocked.length, 0);
});

test("1A collectTargetsInRegionOrTemplate works for v14 Region (tokens set & geometric shapes) and v13 MeasuredTemplate", () => {
  // Grid: 100 px = 2 m -> 50 px/m. Radius 4 m = 200 px.
  const grid = { gridSize: 100, gridDistance: 2, units: "м" };
  const tIn1 = makeToken({ id: "in1", name: "Культист 1", x: 500, y: 450 }); // center (550, 500), dist 50px = 1m
  const tIn2 = makeToken({ id: "in2", name: "Культист 2", x: 600, y: 450 }); // center (650, 500), dist 150px = 3m
  const tOut = makeToken({ id: "out", name: "Далёкий", x: 900, y: 450 });    // center (950, 500), dist 450px = 9m

  // v14 RegionDocument with geometric fallback (empty tokens set) + wall blocking tIn2
  const v14Region = {
    documentName: "Region",
    shapes: [{ type: "circle", x: 500, y: 500, radius: 200 }],
    tokens: new Set()
  };
  const r1 = collectTargetsInRegionOrTemplate(v14Region, {
    grid,
    tokens: [tIn1, tIn2, tOut],
    testCollisionFn: (_o, tgt) => tgt.x > 600
  });
  assert.equal(r1.shapeType, "circle");
  assert.deepEqual(r1.targets.map(t => t.id), ["in1"]);
  assert.deepEqual(r1.blocked.map(t => t.id), ["in2"]);

  // v14 RegionDocument with live doc.tokens Set populated
  const v14Live = {
    documentName: "Region",
    shapes: [{ type: "cone", x: 0, y: 0, radius: 500, angle: 30, rotation: 0 }],
    tokens: new Set([tIn1.document, tIn2.document])
  };
  // attach .object back-ref as Foundry v14 TokenDocument does
  tIn1.document.object = tIn1;
  tIn2.document.object = tIn2;
  const rLive = collectTargetsInRegionOrTemplate(v14Live, {
    grid,
    excludeTokenId: "in1",
    checkLoS: false
  });
  assert.equal(rLive.shapeType, "cone");
  assert.deepEqual(rLive.targets.map(t => t.id), ["in2"]);

  // v13 MeasuredTemplateDocument fallback (distance in scene units = 4m)
  const v13Tpl = {
    t: "circle",
    x: 500,
    y: 500,
    distance: 4
  };
  const r13 = collectTargetsInRegionOrTemplate(v13Tpl, {
    grid,
    tokens: [tIn1, tIn2, tOut],
    checkLoS: false
  });
  assert.equal(r13.shapeType, "circle");
  assert.deepEqual(r13.targets.map(t => t.id), ["in1", "in2"]);
});

test("1A placeSmartTemplate uses v14 canvas.regions.placeRegion with pixel radius and falls back to v13 MeasuredTemplate", async () => {
  const t1 = makeToken({ id: "t1", name: "Орк <script>", x: 480, y: 480 }); // center 530,530
  const t2 = makeToken({ id: "t2", name: "Гретчин", x: 560, y: 480 });      // center 610,530
  const posted = [];
  let capturedRegionData = null;

  const user = {
    id: "gm1",
    isGM: true,
    targets: new Set(),
    updateTokenTargets(ids) { this.lastIds = ids; }
  };

  // --- Foundry v14 path (grid: 100px = 5ft -> unitFactor=0.3048 -> pxPerMeter = 20/0.3048 ≈ 65.6168) ---
  await withGlobals({
    CONST: { REGION_VISIBILITY: { ALWAYS: 2 } },
    game: { user, settings: { get: () => "public" } },
    ChatMessage: {
      applyMode: (d) => d,
      create: async (d) => { posted.push(d); return d; }
    },
    canvas: {
      ready: true,
      level: { id: "lvl-ground" },
      dimensions: { size: 100, distance: 5, width: 2000, height: 2000 },
      scene: { id: "sc1", grid: { size: 100, distance: 5, units: "ft" } },
      tokens: { placeables: [t1, t2], controlled: [], get: (id) => [t1, t2].find(t => t.id === id) },
      regions: {
        async placeRegion(data) {
          capturedRegionData = data;
          const placedShape = { ...data.shapes[0], x: 500, y: 500 };
          return {
            id: "reg-1",
            uuid: "Scene.sc1.Region.reg-1",
            documentName: "Region",
            shapes: [placedShape],
            tokens: new Set()
          };
        }
      }
    }
  }, async () => {
    const spec = extractTemplateSpecFromWeapon({ blastMeters: 4, isFlame: true, label: "Плазмо-взрыв" });
    const res = await placeSmartTemplate(spec, { applyTargets: true, checkLoS: false, postSummary: true });

    assert.equal(res.docType, "Region");
    assert.deepEqual(capturedRegionData.levels, ["lvl-ground"]);
    assert.equal(capturedRegionData.visibility, 2);
    assert.equal(capturedRegionData.highlightMode, "coverage");
    assert.equal(capturedRegionData.displayMeasurements, true);
    // 4m * (100/5)/0.3048 ≈ 262px
    assert.equal(capturedRegionData.shapes[0].radius, Math.round(4 * (100 / 5) / 0.3048));
    assert.equal(res.targets.length, 2);
    assert.equal(user.targets.size, 2);
    assert.equal(posted.length, 1);
    assert.ok(!posted[0].content.includes("<script>"), "Chat summary must escape token names");
    assert.ok(posted[0].content.includes("&lt;script&gt;"));
    assert.ok(posted[0].content.includes("wh-template-group-save-btn"));
    assert.ok(posted[0].content.includes("wh-clear-template-btn"));
    assert.ok(posted[0].content.includes('data-save-preset="flame"'));
  });

  // --- Foundry v13 fallback path (no canvas.regions.placeRegion) ---
  let createdV13 = null;
  await withGlobals({
    game: { user: { id: "gm1", isGM: true, targets: new Set() }, settings: { get: () => "publicroll" } },
    ChatMessage: { create: async (d) => d },
    canvas: {
      ready: true,
      dimensions: { size: 100, distance: 2, width: 2000, height: 2000 },
      scene: {
        id: "sc1",
        grid: { size: 100, distance: 2, units: "м" },
        async createEmbeddedDocuments(type, arr) {
          createdV13 = { type, data: arr[0] };
          return [{ id: "tpl-1", uuid: "Scene.sc1.MeasuredTemplate.tpl-1", ...arr[0] }];
        }
      },
      tokens: { placeables: [t1, t2], controlled: [t1] },
      regions: {} // v13: no placeRegion
    }
  }, async () => {
    const spec = extractTemplateSpecFromWeapon({ isSpray: true, rangeMeters: 20 });
    const res = await placeSmartTemplate(spec, { attackerToken: t1, applyTargets: false, checkLoS: false, postSummary: false });
    assert.equal(res.docType, "MeasuredTemplate");
    assert.equal(createdV13.type, "MeasuredTemplate");
    assert.equal(createdV13.data.t, "cone");
    assert.equal(createdV13.data.angle, 30);
    assert.equal(createdV13.data.distance, 20);
  });
});

test("1A buildPlaceTemplateButtonHtml escapes XSS and bindSmartTemplateChatHandlers guards delete permissions", async () => {
  const spec = extractTemplateSpecFromWeapon({
    blastMeters: 4,
    label: '<img src=x onerror="alert(1)">'
  });
  const html = buildPlaceTemplateButtonHtml(spec, { attackerTokenUuid: 'Scene.s1.Token."bad"' });
  assert.ok(!html.includes("<img"), "Button HTML must escape XSS in label");
  assert.ok(html.includes("wh-place-template-btn"));
  assert.ok(html.includes("data-template-spec="));
  assert.ok(html.includes("data-attacker-token="));

  // Test .wh-clear-template-btn permission enforcement (non-GM non-owner blocked, GM allowed)
  let deletedCount = 0;
  const mockRegionDoc = {
    id: "reg-del",
    uuid: "Scene.sc1.Region.reg-del",
    isOwner: false,
    async delete() { deletedCount++; }
  };

  let warnMsg = "";
  await withGlobals({
    fromUuidSync: (u) => (u === mockRegionDoc.uuid ? mockRegionDoc : null),
    ui: { notifications: { warn: (m) => { warnMsg = m; } } },
    game: { user: { id: "player1", isGM: false } }
  }, async () => {
    const clearBtn = makeButtonElement("wh-clear-template-btn", {
      docUuid: mockRegionDoc.uuid,
      docId: mockRegionDoc.id,
      docType: "Region"
    });
    bindSmartTemplateChatHandlers(makeMockHtmlRoot([clearBtn]));
    await clearBtn.click();
    assert.equal(deletedCount, 0, "Non-owner non-GM must NOT delete template");
    assert.ok(warnMsg.length > 0);
  });

  await withGlobals({
    fromUuidSync: (u) => (u === mockRegionDoc.uuid ? mockRegionDoc : null),
    ui: { notifications: { warn: () => {} } },
    game: { user: { id: "gm1", isGM: true } }
  }, async () => {
    const clearBtn = makeButtonElement("wh-clear-template-btn", {
      docUuid: mockRegionDoc.uuid,
      docId: mockRegionDoc.id,
      docType: "Region"
    });
    bindSmartTemplateChatHandlers(makeMockHtmlRoot([clearBtn]));
    await clearBtn.click();
    assert.equal(deletedCount, 1, "GM must be able to delete template");
    assert.equal(clearBtn.disabled, true);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
//  1B. 1-CLICK GM GROUP SAVES
// ═════════════════════════════════════════════════════════════════════════════

test("1B GROUP_SAVE_PRESETS defines all 8 required presets with valid characteristics/conditions", () => {
  const expected = ["fear", "pinning", "dodge_blast", "poison", "flame", "shock", "hazard", "custom"];
  for (const key of expected) {
    const p = GROUP_SAVE_PRESETS[key];
    assert.ok(p, `Missing preset ${key}`);
    assert.ok(typeof p.label === "string" && p.label.length > 0);
    assert.ok(typeof p.hint === "string" && p.hint.length > 0);
    assert.ok(typeof p.charKey === "string" && p.charKey.length > 0);
  }
  assert.equal(GROUP_SAVE_PRESETS.pinning.mod, -20);
  assert.equal(GROUP_SAVE_PRESETS.pinning.failCondition, "pinned");
  assert.equal(GROUP_SAVE_PRESETS.dodge_blast.skillKey, "dodge");
  assert.equal(GROUP_SAVE_PRESETS.flame.failCondition, "burning");
});

test("1B evaluateGroupSaveForActor calculates skill ranks, fatigue penalty, DoS/DoF, and crits accurately", () => {
  const actor = makeActor({
    id: "vet1",
    name: "Сержант",
    system: {
      characteristics: {
        ag: { total: 45, bonus: 4 },
        wp: { total: 40, bonus: 4 },
        t:  { total: 42, bonus: 4 }
      },
      skills: {
        dodge: { rank: "trained", miscBonus: 5 } // 45 + 10 + 5 = 60
      },
      fatigue: { value: 1 }, // -10 to ag & wp, 0 to t!
      conditions: { poisoned: false }
    }
  });

  // Dodge Blast with Fatigue -10 -> threshold = 60 - 10 + 0 = 50
  const dodgePass = evaluateGroupSaveForActor(actor, { presetKey: "dodge_blast", rollTotal: 25 });
  assert.equal(dodgePass.fatiguePen, -10);
  assert.equal(dodgePass.threshold, 50);
  assert.equal(dodgePass.success, true);
  assert.equal(dodgePass.dos, 3); // floor((50-25)/10)+1 = 3
  assert.equal(dodgePass.dof, 0);

  // Toughness is EXEMPT from Fatigue penalty -> threshold = 42 + 0 - 10 = 32
  const poisonFail = evaluateGroupSaveForActor(actor, { presetKey: "poison", rollTotal: 55 });
  assert.equal(poisonFail.fatiguePen, 0);
  assert.equal(poisonFail.threshold, 32);
  assert.equal(poisonFail.success, false);
  assert.equal(poisonFail.dof, 3); // floor((55-32)/10)+1 = 3

  // Critical success (1-5) and Critical failure (96-100)
  const critOk = evaluateGroupSaveForActor(actor, { charKey: "wp", mod: -20, rollTotal: 3 });
  assert.equal(critOk.success, true);
  assert.equal(critOk.critSuccess, true);

  const critBad = evaluateGroupSaveForActor(actor, { charKey: "wp", mod: 40, rollTotal: 98 });
  assert.equal(critBad.success, false);
  assert.equal(critBad.critFail, true);
});

test("1B runGroupSave dedupes participants, partitions passed/failed, and posts safe chat card with flags", async () => {
  const a1 = makeActor({ id: "g1", name: "Боец Альфа" });
  const a2 = makeActor({ id: "g2", name: "Культист <b>Хаоса</b>" });
  const t1 = makeToken({ id: "tok1", name: "Боец Альфа", x: 0, y: 0, actor: a1 });
  const t2 = makeToken({ id: "tok2", name: "Культист <b>Хаоса</b>", x: 100, y: 0, actor: a2 });
  const rolls = [12, 84];
  const posted = [];

  await withGlobals({
    game: { user: { id: "gm1", isGM: true }, settings: { get: () => "public" } },
    ChatMessage: {
      applyMode: (d) => d,
      create: async (d) => { posted.push(d); return d; }
    }
  }, async () => {
    // Pass t1 twice (once in tokens, once its linked actor in actors) -> must dedupe!
    const res = await runGroupSave({
      tokens: [t1, t2, t1],
      actors: [a1],
      presetKey: "pinning",
      rollFn: (_act, _tok, idx) => rolls[idx],
      postChat: true
    });

    assert.equal(res.total, 2);
    assert.equal(res.passed.length, 1);
    assert.equal(res.failed.length, 1);
    assert.equal(res.passed[0].name, "Боец Альфа");
    assert.equal(res.failed[0].name, "Культист <b>Хаоса</b>");
    assert.equal(res.payload.failAction, "condition");
    assert.equal(res.payload.failCondition, "pinned");

    assert.equal(posted.length, 1);
    const msg = posted[0];
    assert.ok(!msg.content.includes("<b>Хаоса</b>"), "Chat table must escape actor/token names");
    assert.ok(msg.content.includes("&lt;b&gt;Хаоса&lt;/b&gt;"));
    assert.ok(msg.content.includes("wh-group-apply-btn"));
    assert.equal(msg.flags["warhammer-dbc"].groupSave.failed.length, 1);
  });
});

test("1B applyGroupSaveFailure applies condition (with stunnedRounds), fatigue, and damage, and enforces GM/owner permissions", async () => {
  const aCond = makeActor({ id: "c1", name: "Оглушённый" });
  const aFat = makeActor({ id: "f1", name: "Уставший" });
  const aDmg = makeActor({ id: "d1", name: "Раненый" });
  const aForbidden = makeActor({ id: "x1", name: "Чужой", isOwner: false });

  // 1. Condition (stunned + stunnedRounds)
  const resCond = await applyGroupSaveFailure({
    failAction: "condition",
    failCondition: "stunned",
    failRounds: 3,
    failed: [{ actor: aCond, name: aCond.name }]
  });
  assert.deepEqual(resCond.applied, ["Оглушённый"]);
  assert.equal(aCond.system.conditions.stunned, true);
  assert.equal(aCond.system.conditions.stunnedRounds, 3);

  // 2. Fatigue increment
  const resFat = await applyGroupSaveFailure({
    failAction: "fatigue",
    failFatigue: 2,
    failed: [{ actor: aFat, name: aFat.name }]
  });
  assert.deepEqual(resFat.applied, ["Уставший"]);
  assert.equal(aFat.system.fatigue.value, 2);

  // 3. Damage delegation
  const dmgCalls = [];
  const resDmg = await applyGroupSaveFailure({
    title: "Взрыв гранаты",
    testLabel: "Уклонение (Ag)",
    failAction: "damage",
    failDamage: "2d10+2",
    failPen: 4,
    failDmgType: "blast",
    failed: [{ actor: aDmg, name: aDmg.name, tokenUuid: "Scene.sc1.Token.d1" }]
  }, {
    rollDamageFn: async () => 15,
    applyDamageFn: async (actor, data) => { dmgCalls.push({ actor, data }); }
  });
  assert.deepEqual(resDmg.applied, ["Раненый"]);
  assert.equal(dmgCalls.length, 1);
  assert.equal(dmgCalls[0].data.rawDamage, 15);
  assert.equal(dmgCalls[0].data.penetration, 4);
  assert.equal(dmgCalls[0].data.damageType, "blast");

  // 4. Non-GM cannot mutate unowned actors
  await withGlobals({
    game: { user: { id: "p1", isGM: false } }
  }, async () => {
    const resDenied = await applyGroupSaveFailure({
      failAction: "fatigue",
      failFatigue: 1,
      failed: [{ actor: aForbidden, name: aForbidden.name }]
    });
    assert.deepEqual(resDenied.applied, []);
    assert.deepEqual(resDenied.skipped, ["Чужой"]);
    assert.equal(aForbidden.system.fatigue.value, 0);
  });
});

test("1B bindGroupSaveChatHandlers reads message flag and executes 1-click apply button", async () => {
  const a1 = makeActor({ id: "btn1", name: "Подавленный" });
  await withGlobals({
    game: {
      user: { id: "gm1", isGM: true },
      actors: new Map([["btn1", a1]])
    },
    ui: { notifications: { info: () => {}, warn: () => {} } }
  }, async () => {
    const payload = {
      failAction: "condition",
      failCondition: "pinned",
      failed: [{ actorId: "btn1", actorUuid: "Actor.btn1", name: "Подавленный" }]
    };
    const btn = makeButtonElement("wh-group-apply-btn", {});
    const mockMsg = { getFlag: (ns, k) => (ns === "warhammer-dbc" && k === "groupSave" ? payload : null) };
    bindGroupSaveChatHandlers(makeMockHtmlRoot([btn]), mockMsg);
    await btn.click();
    assert.equal(a1.system.conditions.pinned, true);
    assert.equal(btn.disabled, true);
    assert.match(btn.textContent, /Применено \(1\)/);
  });
});

test("1B GroupSavesDialog prepares context & openGroupSaveDialog configures presets/tokens cleanly", async () => {
  const t1 = makeToken({ id: "dlg1", name: "Скитарий", x: 0, y: 0 });
  const dlg = openGroupSaveDialog({ presetKey: "flame", tokens: [t1], mod: -10 });
  assert.ok(dlg instanceof GroupSavesDialog);
  const ctx = await dlg._prepareContext();
  assert.equal(ctx.state.presetKey, "flame");
  assert.equal(ctx.state.mod, -10);
  assert.equal(ctx.selectedCount, 1);
  assert.equal(ctx.isConditionAction, true);
  assert.equal(ctx.presets.length, 8);
});

test("Architectural constraints: line counts <= 700, zero Cyrillic \\b or \\w regexes, no forbidden imports", () => {
  const files = [
    "module/apps/smart-templates.mjs",
    "module/apps/group-saves.mjs"
  ];
  for (const rel of files) {
    const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
    const lines = src.split(/\r?\n/).length;
    assert.ok(lines <= 700, `${rel} has ${lines} lines (limit <= 700)`);
    assert.ok(!src.includes("../boot/"), `${rel} must not import ../boot/`);
    assert.ok(!src.includes("../seed/"), `${rel} must not import ../seed/`);
    // Verify no regex mixes Cyrillic chars with \b or \w
    const regexLiterals = src.match(/\/(?:\\.|[^/\\\r\n])+\/[dgimsuvy]*/g) || [];
    for (const rx of regexLiterals) {
      const hasCyrillic = /[\u0400-\u04FF]/.test(rx);
      if (hasCyrillic) {
        assert.ok(!/\\[bwBW]/.test(rx), `Cyrillic regex with \\b/\\w in ${rel}: ${rx}`);
      }
    }
  }
});
