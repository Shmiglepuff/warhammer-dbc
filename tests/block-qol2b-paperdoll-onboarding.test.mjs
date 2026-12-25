import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  BODY_ZONES,
  BODY_ZONE_KEYS,
  normalizeZoneKey,
  resolveCyberneticZones,
  buildPaperdollModel
} from "../module/apps/body-paperdoll.mjs";

import {
  ONBOARDING_SETTING_KEY,
  ONBOARDING_STEPS,
  filterAvailableSteps,
  clampStepIndex,
  computePopoverPosition,
  shouldAutoStartOnboarding,
  renderOnboardingCardHtml,
  registerOnboardingSettings,
  isOnboardingCompleted,
  markOnboardingCompleted,
  startOnboardingTour,
  closeOnboardingTour,
  maybeAutoStartOnboarding,
  _resetOnboardingRuntimeForTests
} from "../module/apps/onboarding-tour.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// ═══════════════════════════════════════════════════════════════════════════
//  BLOCK 2B: BODY PAPERDOLL
// ═══════════════════════════════════════════════════════════════════════════

test("BODY_ZONES defines all 6 canonical zones with d100 ranges and Russian labels", () => {
  assert.equal(BODY_ZONES.length, 6);
  assert.deepEqual(BODY_ZONE_KEYS, ["head", "body", "rightArm", "leftArm", "rightLeg", "leftLeg"]);

  const byKey = Object.fromEntries(BODY_ZONES.map(z => [z.key, z]));
  assert.equal(byKey.head.rollRange, "01–10");
  assert.equal(byKey.head.label, "Голова");
  assert.equal(byKey.body.rollRange, "31–70");
  assert.equal(byKey.body.label, "Корпус / Торс");
  assert.equal(byKey.rightArm.rollRange, "11–20");
  assert.equal(byKey.rightArm.label, "Правая рука");
  assert.equal(byKey.leftArm.rollRange, "21–30");
  assert.equal(byKey.leftArm.label, "Левая рука");
  assert.equal(byKey.rightLeg.rollRange, "71–85");
  assert.equal(byKey.rightLeg.label, "Правая нога");
  assert.equal(byKey.leftLeg.rollRange, "86–00");
  assert.equal(byKey.leftLeg.label, "Левая нога");

  assert.equal(normalizeZoneKey("П. Рука"), "rightArm");
  assert.equal(normalizeZoneKey("Л. Нога"), "leftLeg");
  assert.equal(normalizeZoneKey("Корпус / Торс"), "body");
  assert.equal(normalizeZoneKey("unknown-zone", "head"), "head");
});

test("buildPaperdollModel computes all 6 zones, AP tones (heavy/medium/light/bare), and armor details", () => {
  const actor = {
    id: "act-1",
    name: "Брат Кассий",
    system: {
      wounds: { value: 14, max: 18, critical: 0 },
      fatigue: { value: 1, max: 8 },
      corruption: { value: 5, limit: 100 },
      characteristics: { t: { total: 45, bonus: 4 } },
      absorption: {
        toughnessBonus: 4,
        armorOnly: { head: 8, body: 10, rightArm: 5, leftArm: 2, rightLeg: 0, leftLeg: 4 },
        head: 12, body: 14, rightArm: 9, leftArm: 6, rightLeg: 4, leftLeg: 8
      }
    },
    items: [
      {
        id: "arm-1",
        type: "armor",
        name: "Силовая броня Мк VII",
        system: {
          equipped: true,
          armorType: "power",
          head: 8, body: 10, rightArm: 5, leftArm: 2, rightLeg: 0, leftLeg: 4,
          ablative: { value: 3, max: 6 }
        },
        flags: { "warhammer-dbc": { corrosiveDegraded: { leftArm: 1 } } }
      },
      {
        id: "arm-unequipped",
        type: "armor",
        name: "Запасная кираса",
        system: { equipped: false, body: 6 }
      }
    ]
  };

  const model = buildPaperdollModel(actor, { selectedZone: "head" });
  assert.equal(model.actorId, "act-1");
  assert.equal(model.actorName, "Брат Кассий");
  assert.equal(model.toughnessBonus, 4);
  assert.equal(model.wounds.value, 14);
  assert.equal(model.wounds.max, 18);
  assert.equal(model.fatigue.value, 1);
  assert.equal(model.corruption.value, 5);
  assert.equal(model.helmetCapable, true);
  assert.equal(model.helmetOff, false);
  assert.equal(model.helmetArmorId, "arm-1");
  assert.equal(model.selectedZone, "head");
  assert.equal(model.activeZone.key, "head");

  const z = model.zoneMap;
  assert.equal(z.head.tone, "heavy");
  assert.equal(z.body.tone, "heavy");
  assert.equal(z.rightArm.tone, "medium");
  assert.equal(z.leftLeg.tone, "medium");
  assert.equal(z.leftArm.tone, "light");
  assert.equal(z.rightLeg.tone, "bare");

  assert.equal(z.body.armorItems.length, 1);
  assert.deepEqual(z.body.armorItems[0].ablative, { value: 3, max: 6 });
  assert.equal(z.leftArm.armorItems[0].corroded, 1);
  assert.equal(z.leftArm.armorItems[0].effectiveAP, 1);
  assert.equal(z.rightLeg.armorItems.length, 0);
});

test("buildPaperdollModel zeroes head AP and marks danger tone when Power Armor helmet is off", () => {
  const actor = {
    id: "act-pa",
    name: "Капитан Титус",
    system: {
      characteristics: { t: { bonus: 5 } },
      powerArmour: { hasHelmetCapable: true, helmetOff: true, equippedId: "pa-1" },
      absorption: {
        toughnessBonus: 5,
        armorOnly: { head: 8, body: 10, rightArm: 8, leftArm: 8, rightLeg: 8, leftLeg: 8 },
        head: 13, body: 15, rightArm: 13, leftArm: 13, rightLeg: 13, leftLeg: 13
      }
    },
    items: [
      {
        id: "pa-1",
        type: "armor",
        name: "Силовая броня Астартес",
        system: { equipped: true, armorType: "power", helmetOff: true, head: 8, body: 10, rightArm: 8, leftArm: 8, rightLeg: 8, leftLeg: 8 }
      }
    ]
  };

  const model = buildPaperdollModel(actor, { selectedZone: "head" });
  assert.equal(model.helmetCapable, true);
  assert.equal(model.helmetOff, true);
  assert.equal(model.zoneMap.head.helmetOff, true);
  assert.equal(model.zoneMap.head.armorAP, 0);
  assert.equal(model.zoneMap.head.totalAbsorption, 5);
  assert.equal(model.zoneMap.head.tone, "danger");
  assert.equal(model.zoneMap.head.armorItems[0].suppressedByHelmetOff, true);
  assert.equal(model.zoneMap.head.armorItems[0].effectiveAP, 0);
  assert.equal(model.zoneMap.body.helmetOff, false);
  assert.equal(model.zoneMap.body.armorAP, 10);
  assert.equal(model.zoneMap.body.tone, "heavy");
});

test("resolveCyberneticZones and buildPaperdollModel match Russian/English limb keywords safely without false positives", () => {
  const actor = {
    id: "act-cyb",
    name: "Магос Дельта",
    system: { characteristics: { t: { bonus: 4 } } },
    items: [
      { id: "c1", type: "cybernetic", name: "Окулярный ауспекс", system: { equipped: true, category: "bionic" } },
      { id: "c2", type: "implant", name: "Бионическая рука", system: { installed: "рука" }, flags: { "warhammer-dbc": { installed: true, bodySide: "left" } } },
      { id: "c3", type: "cybernetic", name: "Правая кисть с когтями", system: { equipped: true } },
      { id: "c4", type: "cybernetic", name: "Усиленные ноги скитария", system: { equipped: true } },
      { id: "c5", type: "implant", name: "Конструкция позвоночника", system: { equipped: true } },
      { id: "c6", type: "cybernetic", name: "Бионические лёгкие", system: { equipped: true } },
      { id: "c7", type: "cybernetic", name: "Запасной глаз на складе", system: { equipped: false }, flags: { "warhammer-dbc": { installed: false } } }
    ]
  };

  // Проверка отсутствия ложного срабатывания "КонстРУКция" на руку
  assert.deepEqual(resolveCyberneticZones(actor.items[4]).zones, ["body"]);

  const model = buildPaperdollModel(actor);
  assert.equal(model.zoneMap.head.cybernetics.length, 1);
  assert.equal(model.zoneMap.head.cybernetics[0].name, "Окулярный ауспекс");

  assert.equal(model.zoneMap.leftArm.cybernetics.length, 1);
  assert.equal(model.zoneMap.leftArm.cybernetics[0].name, "Бионическая рука");

  assert.equal(model.zoneMap.rightArm.cybernetics.length, 1);
  assert.equal(model.zoneMap.rightArm.cybernetics[0].name, "Правая кисть с когтями");

  assert.equal(model.zoneMap.leftLeg.cybernetics.length, 1);
  assert.equal(model.zoneMap.rightLeg.cybernetics.length, 1);

  assert.equal(model.zoneMap.body.cybernetics.length, 2);
  assert.ok(model.zoneMap.body.cybernetics.some(c => c.name === "Конструкция позвоночника"));
  assert.ok(model.zoneMap.body.cybernetics.some(c => c.name === "Бионические лёгкие"));
});

test("buildPaperdollModel detects crippling, flags.crippled, piercing impaled, and critical wounds", () => {
  const actor = {
    id: "act-inj",
    name: "Ветеран Вальд",
    system: {
      wounds: { value: 0, max: 12, critical: 4, criticalNotes: "Правая нога: раздроблена кость" },
      characteristics: { t: { bonus: 4 } },
      absorption: { armorOnly: { head: 6, body: 8, rightArm: 6, leftArm: 6, rightLeg: 6, leftLeg: 6 }, toughnessBonus: 4 },
      conditions: { crippling: true, cripplingRating: 3 }
    },
    flags: {
      "warhammer-dbc": {
        cripplingRating: 3,
        cripplingLocation: "Л. Рука",
        crippled: { rightArm: 2 },
        piercingImpaled: [{ armorKey: "head", hitLocation: "Голова", weaponName: "Иглострел" }]
      }
    },
    items: []
  };

  const model = buildPaperdollModel(actor);
  assert.equal(model.crippled, true);
  assert.equal(model.cripplingRating, 3);
  assert.equal(model.critical, 4);

  assert.equal(model.zoneMap.leftArm.crippled, true);
  assert.equal(model.zoneMap.leftArm.tone, "danger");
  assert.equal(model.zoneMap.rightArm.crippled, true);
  assert.equal(model.zoneMap.rightArm.tone, "danger");
  assert.equal(model.zoneMap.head.tone, "danger");
  assert.ok(model.zoneMap.head.injuries.some(i => i.kind === "piercing"));
  assert.ok(model.zoneMap.rightLeg.injuries.some(i => i.kind === "critical"));
});

test("buildPaperdollModel handles null / empty / missing fields without throwing", () => {
  const mNull = buildPaperdollModel(null);
  assert.equal(mNull.zones.length, 6);
  assert.equal(mNull.selectedZone, "body");
  assert.equal(mNull.activeZone.key, "body");
  assert.equal(mNull.toughnessBonus, 0);
  assert.equal(mNull.helmetCapable, false);
  assert.equal(mNull.helmetOff, false);
  assert.equal(mNull.zoneMap.head.tone, "bare");

  const mEmpty = buildPaperdollModel({});
  assert.equal(mEmpty.zones.length, 6);
  assert.equal(mEmpty.wounds.value, 0);
  assert.equal(mEmpty.corruption.limit, 100);
});

// ═══════════════════════════════════════════════════════════════════════════
//  BLOCK 4B: PLAYER ONBOARDING TOUR
// ═══════════════════════════════════════════════════════════════════════════

test("ONBOARDING_STEPS has 6 canonical Russian steps and ONBOARDING_SETTING_KEY is canonical", () => {
  assert.equal(ONBOARDING_SETTING_KEY, "onboardingCompleted");
  assert.equal(ONBOARDING_STEPS.length, 6);
  assert.deepEqual(
    ONBOARDING_STEPS.map(s => s.id),
    ["welcome", "sceneDock", "actionWheel", "hud", "palette", "squadAndSettings"]
  );
  for (const step of ONBOARDING_STEPS) {
    assert.ok(step.title.length >= 6, `Step ${step.id} must have a non-empty title`);
    assert.ok(step.body.length >= 20, `Step ${step.id} must have helpful body text`);
  }
});

test("filterAvailableSteps preserves centered steps, resolves fallback selectors, and skips missing requireTarget steps", () => {
  const custom = [
    { id: "c1", target: null, title: "Welcome", body: "Intro" },
    { id: "c2", target: "#wh-sector, #sidebar", requireTarget: false, title: "Fallback", body: "Text" },
    { id: "c3", target: "#missing-opt", requireTarget: false, title: "Graceful", body: "Text" },
    { id: "c4", target: "#missing-req", requireTarget: true, title: "Strict", body: "Text" }
  ];

  const filtered = filterAvailableSteps(custom, (sel) => sel === "#sidebar");
  assert.equal(filtered.length, 3);
  assert.equal(filtered[0].id, "c1");
  assert.equal(filtered[0].anchored, false);

  assert.equal(filtered[1].id, "c2");
  assert.equal(filtered[1].resolvedTarget, "#sidebar");
  assert.equal(filtered[1].anchored, true);

  assert.equal(filtered[2].id, "c3");
  assert.equal(filtered[2].resolvedTarget, null);
  assert.equal(filtered[2].anchored, false);
});

test("clampStepIndex and computePopoverPosition clamp safely inside viewport", () => {
  assert.equal(clampStepIndex(-5, 6), 0);
  assert.equal(clampStepIndex(0, 6), 0);
  assert.equal(clampStepIndex(3, 6), 3);
  assert.equal(clampStepIndex(99, 6), 5);
  assert.equal(clampStepIndex(NaN, 6), 0);
  assert.equal(clampStepIndex(2, 0), 0);

  const vp = { width: 1280, height: 720 };
  const card = { width: 380, height: 220 };

  const centered = computePopoverPosition(null, card, vp, "center");
  assert.equal(centered.mode, "centered");
  assert.equal(centered.left, Math.round((1280 - 380) / 2));

  // Полноэкранный #canvas должен центрироваться, а не улетать за край
  const fullCanvas = computePopoverPosition({ left: 0, top: 0, width: 1280, height: 720 }, card, vp, "bottom");
  assert.equal(fullCanvas.mode, "centered");

  // Элемент у правого края экрана переворачивается влево и не выходит за границы
  const edgeRight = computePopoverPosition({ left: 1180, top: 100, width: 90, height: 500 }, card, vp, "right");
  assert.equal(edgeRight.mode, "anchored");
  assert.equal(edgeRight.placement, "left");
  assert.ok(edgeRight.left >= 16 && edgeRight.left + card.width <= vp.width - 16);
  assert.ok(edgeRight.top >= 16 && edgeRight.top + card.height <= vp.height - 16);
});

test("shouldAutoStartOnboarding, headless guards, and settings registration work safely", async () => {
  assert.equal(shouldAutoStartOnboarding({ completed: false, wizardOpen: false, alreadyAttempted: false }), true);
  assert.equal(shouldAutoStartOnboarding({ completed: true, wizardOpen: false, alreadyAttempted: false }), false);
  assert.equal(shouldAutoStartOnboarding({ completed: false, wizardOpen: true, alreadyAttempted: false }), false);
  assert.equal(shouldAutoStartOnboarding({ completed: false, wizardOpen: false, alreadyAttempted: true }), false);

  _resetOnboardingRuntimeForTests();
  assert.equal(startOnboardingTour({ force: true }), null);
  assert.equal(maybeAutoStartOnboarding({ delayMs: 10 }), false);
  assert.equal(closeOnboardingTour(), true);

  const prevGame = globalThis.game;
  const registered = new Map();
  const values = new Map();
  globalThis.game = {
    settings: {
      settings: registered,
      register(ns, key, cfg) {
        registered.set(`${ns}.${key}`, cfg);
        values.set(`${ns}.${key}`, cfg.default);
      },
      get(ns, key) { return values.get(`${ns}.${key}`); },
      async set(ns, key, val) { values.set(`${ns}.${key}`, val); }
    }
  };
  try {
    assert.equal(registerOnboardingSettings(), true);
    const def = registered.get(`warhammer-dbc.${ONBOARDING_SETTING_KEY}`);
    assert.equal(def.scope, "client");
    assert.equal(def.type, Boolean);
    assert.equal(def.default, false);
    assert.equal(isOnboardingCompleted(), false);

    await markOnboardingCompleted(true);
    assert.equal(isOnboardingCompleted(), true);
  } finally {
    globalThis.game = prevGame;
    _resetOnboardingRuntimeForTests();
  }
});

test("renderOnboardingCardHtml escapes XSS payloads cleanly", () => {
  const html = renderOnboardingCardHtml({
    id: "xss",
    icon: 'fa-crown" onclick="alert(1)',
    kicker: "<script>alert(1)</script>",
    title: '<b>Evil</b> "Title"',
    body: "<img src=x onerror=alert(2)>",
    hint: "<i>Hint</i>"
  }, 0, 6);

  assert.ok(!html.includes("<script>"));
  assert.ok(!html.includes("<img"));
  assert.ok(!html.includes('onclick="alert'));
  assert.ok(html.includes("&lt;script&gt;"));
  assert.ok(html.includes("&lt;img src=x onerror=alert(2)&gt;"));
  assert.ok(html.includes("1 / 6"));
});

test("startOnboardingTour mounts spotlight overlay, navigates via keyboard, marks completed, and cleans up DOM/listeners", async () => {
  const prevDoc = globalThis.document;
  const prevGame = globalThis.game;
  const prevAdd = globalThis.addEventListener;
  const prevRemove = globalThis.removeEventListener;
  const prevW = globalThis.innerWidth;
  const prevH = globalThis.innerHeight;

  const listeners = new Map();
  const makeEl = (tag = "div") => {
    const classes = new Set();
    const children = [];
    const el = {
      tagName: tag.toUpperCase(),
      id: "",
      className: "",
      innerHTML: "",
      style: {},
      dataset: {},
      parentNode: null,
      classList: {
        add: (...cs) => cs.forEach(c => classes.add(c)),
        remove: (...cs) => cs.forEach(c => classes.delete(c)),
        contains: (c) => classes.has(c)
      },
      setAttribute() {},
      getBoundingClientRect: () => ({ left: 100, top: 80, width: 390, height: 220 }),
      appendChild(child) { child.parentNode = el; children.push(child); return child; },
      remove() {
        if (!el.parentNode) return;
        const idx = el.parentNode._children.indexOf(el);
        if (idx >= 0) el.parentNode._children.splice(idx, 1);
        el.parentNode = null;
      },
      querySelectorAll: () => [],
      _children: children
    };
    return el;
  };

  const body = makeEl("body");
  const dockTarget = { getBoundingClientRect: () => ({ left: 16, top: 16, width: 280, height: 90 }) };
  const settingValues = new Map([["warhammer-dbc.onboardingCompleted", false]]);
  const registered = new Map([["warhammer-dbc.onboardingCompleted", { scope: "client", type: Boolean, default: false }]]);

  globalThis.innerWidth = 1280;
  globalThis.innerHeight = 720;
  globalThis.addEventListener = (ev, fn) => {
    if (!listeners.has(ev)) listeners.set(ev, new Set());
    listeners.get(ev).add(fn);
  };
  globalThis.removeEventListener = (ev, fn) => { listeners.get(ev)?.delete(fn); };
  globalThis.document = {
    body,
    activeElement: null,
    createElement: (tag) => makeEl(tag),
    getElementById: (id) => body._children.find(c => c.id === id) || null,
    querySelector: (sel) => (sel === "#wh-scene-dock" ? dockTarget : null)
  };
  globalThis.game = {
    settings: {
      settings: registered,
      register: () => {},
      get: (ns, k) => settingValues.get(`${ns}.${k}`),
      set: async (ns, k, v) => { settingValues.set(`${ns}.${k}`, v); }
    }
  };

  try {
    _resetOnboardingRuntimeForTests();
    const ctrl = startOnboardingTour({ force: false });
    assert.ok(ctrl, "startOnboardingTour should mount and return controller");
    assert.equal(ctrl.index, 0);
    assert.equal(ctrl.total, 6);
    assert.equal(body._children.length, 1);
    assert.equal(body._children[0].id, "wh-onboarding-overlay");
    assert.equal(listeners.get("keydown")?.size, 1);
    assert.equal(listeners.get("resize")?.size, 1);

    // ArrowRight -> step 1 (sceneDock, anchored spotlight visible!)
    const onKey = [...listeners.get("keydown")][0];
    onKey({ key: "ArrowRight", preventDefault() {} });
    assert.equal(ctrl.index, 1);
    assert.equal(body._children[0]._children[0].classList.contains("is-visible"), true);

    // ArrowLeft -> back to step 0
    onKey({ key: "ArrowLeft", preventDefault() {} });
    assert.equal(ctrl.index, 0);

    // Escape -> closes overlay, removes listeners, marks onboardingCompleted=true
    onKey({ key: "Escape", preventDefault() {} });
    assert.equal(body._children.length, 0);
    assert.equal(listeners.get("keydown")?.size, 0);
    assert.equal(listeners.get("resize")?.size, 0);
    assert.equal(isOnboardingCompleted(), true);

    // Subsequent non-forced start must NOT reopen after dismissal
    assert.equal(startOnboardingTour({ force: false }), null);
  } finally {
    _resetOnboardingRuntimeForTests();
    globalThis.document = prevDoc;
    globalThis.game = prevGame;
    globalThis.addEventListener = prevAdd;
    globalThis.removeEventListener = prevRemove;
    globalThis.innerWidth = prevW;
    globalThis.innerHeight = prevH;
  }
});

// ═══════════════════════════════════════════════════════════════════════════
//  ARCHITECTURAL & QUALITY INVARIANTS
// ═══════════════════════════════════════════════════════════════════════════

test("Block 2B & 4B meet line budgets, <260 LOC HBS, zero triple-stache, zero Cyrillic \\b/\\w, and dark Reliquary CSS", () => {
  const bpMjs = fs.readFileSync(path.join(root, "module/apps/body-paperdoll.mjs"), "utf8");
  const bpHbs = fs.readFileSync(path.join(root, "templates/apps/body-paperdoll.hbs"), "utf8");
  const bpCss = fs.readFileSync(path.join(root, "styles/ui/body-paperdoll.css"), "utf8");
  const obMjs = fs.readFileSync(path.join(root, "module/apps/onboarding-tour.mjs"), "utf8");
  const obCss = fs.readFileSync(path.join(root, "styles/ui/onboarding-tour.css"), "utf8");

  assert.ok(bpMjs.split(/\r?\n/).length <= 600, "body-paperdoll.mjs must be <= 600 lines");
  assert.ok(obMjs.split(/\r?\n/).length <= 450, "onboarding-tour.mjs must be <= 450 lines");
  assert.ok(bpHbs.split(/\r?\n/).length < 260, `body-paperdoll.hbs must be < 260 LOC, got ${bpHbs.split(/\r?\n/).length}`);
  assert.ok(!bpHbs.includes("{{{"), "body-paperdoll.hbs must not contain raw triple-stache {{{...}}}");

  assert.match(bpMjs, /from\s+["']\.\.\/sheets\/v2\/cog-chrome\.mjs["']/);
  assert.match(bpMjs, /decorateCogFrame/);

  // Zero Cyrillic \b or \w regexes in created .mjs files (strip comments first)
  const stripCmt = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
  const bpCode = stripCmt(bpMjs);
  const obCode = stripCmt(obMjs);
  const badCyrRegex = /\\b[а-яёА-ЯЁ]|[а-яёА-ЯЁ]\\b|\\w[а-яёА-ЯЁ]|[а-яёА-ЯЁ]\\w/;
  assert.ok(!badCyrRegex.test(bpCode), "body-paperdoll.mjs must not use Cyrillic \\b or \\w regexes");
  assert.ok(!badCyrRegex.test(obCode), "onboarding-tour.mjs must not use Cyrillic \\b or \\w regexes");
  const anyWordBoundaryInRegex = /\/[^/\n]*\\[bwBW][^/\n]*\//;
  assert.ok(!anyWordBoundaryInRegex.test(bpCode), "body-paperdoll.mjs must not rely on \\b/\\w in regexes");
  assert.ok(!anyWordBoundaryInRegex.test(obCode), "onboarding-tour.mjs must not rely on \\b/\\w in regexes");

  // Reliquary dark obsidian + brass checks (zero white backgrounds or backdrop-filter)
  for (const [name, css] of [["body-paperdoll.css", bpCss], ["onboarding-tour.css", obCss]]) {
    assert.ok(!/backdrop-filter\s*:/i.test(css), `${name} must not use backdrop-filter`);
    assert.ok(!/background(?:-color)?\s*:\s*(?:#fff(?:fff)?|white|rgb\(\s*255\s*,\s*255\s*,\s*255\s*\))/i.test(css), `${name} must not use white backgrounds`);
    assert.ok(css.includes("#b6914c"), `${name} must include forged brass #b6914c accent`);
  }
});
