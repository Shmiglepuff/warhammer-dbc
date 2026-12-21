// tests/v0839-roadmap-suite.test.mjs
// Комплексный регрессионный набор для всех 4 направлений v0.8.39:
//  1) Квантованные .glb-модели сектора и fast-path парсер
//  2) Хирургический частичный рендер V2 и сохранение фокуса/скролла
//  3) Автоматизация пустотного и технобоя + Трекер боя
//  4) Downtime Hub, Trade ACK, Campaign Evidence/Battle Bridge, GM Encounter Builder,
//     Homebrew Studio, Шпаргалка правил 40k, PDF-экспорт чарника и центральная проводка.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { parseGlb } from "../module/apps/sector/webgl/glb-parser.mjs";
import {
  flattenChangePaths,
  isSafeSurgicalChange,
  applySurgicalDomPatch,
  captureSheetUiState,
  restoreSheetUiState
} from "../module/sheets/v2/surgical-patch.mjs";
import {
  computeRelativeBearing,
  evaluateShipWeaponArc,
  computeShipArcAndRange,
  resolveVoidShieldsAndHull,
  selectShipCritTargetComponent,
  applyShipCriticalToActor,
  resolveShipTurnStart,
  buildShipTacticalBarHtml
} from "../module/combat/void-combat.mjs";
import {
  computeVehicleTacticalInfo,
  summarizeVehicleStatus,
  buildVehicleTacticalBarHtml
} from "../module/combat/vehicle-combat-auto.mjs";
import {
  resolveDowntimeAssignment,
  buildDowntimeChatHtml,
  computeTransitSummary
} from "../module/apps/downtime/engine.mjs";
import {
  createTradeDealTemplate,
  applyTradeDealPatch,
  sanitizeTradeDeal
} from "../module/apps/trade/store.mjs";
import {
  renderEvidenceBoard,
  computeCombatStealthPenalty
} from "../module/apps/campaign/evidence-board.mjs";
import {
  campaignFormationId,
  campaignUnitToBattleFormation,
  syncBattleOutcomeToCampaignUnit
} from "../module/apps/campaign/battle-bridge.mjs";
import {
  evaluateEncounterBalance,
  buildEncounterSpawnCoords
} from "../module/apps/gm-console/encounter-builder.mjs";
import {
  emptyHomebrewRegistry,
  normalizeHomebrewRegistry,
  exportHomebrewJson,
  parseHomebrewImportJson,
  mergeWithHomebrew,
  buildFoundryItemDataFromHomebrew
} from "../module/constants/homebrew-registry.mjs";
import { computeQuickModifierTotal } from "../module/apps/quick-reference.mjs";
import { buildCharacterPrintHtml } from "../module/apps/character-pdf-export.mjs";
import { LAZY_CSS_BUNDLES } from "../tools/build-release.mjs";

const ROOT = process.cwd();

test("1. Quantized sector GLB fast-path decodes real models with valid geometry", () => {
  const dir = path.join(ROOT, "assets/sector/models/silence-reach");
  const glbFile = fs.readdirSync(dir).find(f => f.endsWith(".glb"));
  assert.ok(glbFile, "silence-reach sample GLB must exist");
  const raw = fs.readFileSync(path.join(dir, glbFile));
  const parsed = parseGlb(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength));
  assert.ok(parsed.primitives.length > 0, "at least one primitive decoded");
  const pos = parsed.primitives[0].positions;
  assert.ok(pos instanceof Float32Array && pos.length >= 9);
  let maxR = 0;
  for (let i = 0; i < pos.length; i += 3) {
    const r = Math.hypot(pos[i], pos[i + 1], pos[i + 2]);
    assert.ok(Number.isFinite(r));
    if (r > maxR) maxR = r;
  }
  assert.ok(maxR >= 0.5 && maxR <= 2.0, `reasonable normalized radius (got ${maxR})`);
});

test("2. Surgical V2 patch guards thresholds, updates DOM safely, and preserves scroll/focus", () => {
  assert.deepEqual(
    flattenChangePaths({ _id: "abc", system: { wounds: { value: 9 }, notes: "ok" } }),
    { "system.wounds.value": 9, "system.notes": "ok" }
  );

  // Character, ship, vehicle, horde scalar whitelists & threshold guards
  assert.equal(isSafeSurgicalChange({ type: "character", system: { wounds: { value: 12, max: 15 } } }, { system: { wounds: { value: 10 } } }), true);
  assert.equal(isSafeSurgicalChange({ type: "character", system: { wounds: { value: 12, max: 15 } } }, { system: { wounds: { value: 0 } } }), false);
  assert.equal(isSafeSurgicalChange({ type: "character", system: { wounds: { value: 12, max: 15 } } }, { system: { wounds: { value: 15 } } }), false);
  assert.equal(isSafeSurgicalChange({ type: "character", system: { wounds: { value: 12, max: 15 } } }, { system: { characteristics: { ws: { value: 50 } } } }), false);
  assert.equal(isSafeSurgicalChange({ type: "ship", system: { hullIntegrity: { value: 40, max: 60 } } }, { system: { hullIntegrity: { value: 35 } } }), true);
  assert.equal(isSafeSurgicalChange({ type: "ship", system: { hullIntegrity: { value: 40, max: 60 } } }, { system: { hullIntegrity: { value: 0 } } }), false);
  assert.equal(isSafeSurgicalChange({ type: "vehicle", system: { structure: { value: 25, max: 30 } } }, { system: { structure: { value: 20 } } }), true);
  assert.equal(isSafeSurgicalChange({ type: "vehicle", system: { structure: { value: 25, max: 30 } } }, { system: { structure: { value: 0 } } }), false);
  assert.equal(isSafeSurgicalChange({ documentName: "Item", type: "weapon" }, { system: { magazineCur: 12 } }), true);

  // Mock DOM patch & scroll restore
  const inp = { type: "number", value: "12" };
  const vital = { textContent: "12" };
  const bar = { dataset: { barMaxPath: "system.wounds.max" }, style: { width: "80%" } };
  const scrollBox = { dataset: { scrollKey: "body-main" }, scrollTop: 145, scrollLeft: 0, className: "sheet-body" };
  const mockRoot = {
    contains: () => false,
    querySelectorAll: (sel) => {
      if (sel.includes('name="system.wounds.value"')) return [inp];
      if (sel.includes('data-vital-path="system.wounds.value"')) return [vital];
      if (sel.includes('data-bar-path="system.wounds.value"')) return [bar];
      if (sel.includes("[data-scroll-key]")) return [scrollBox];
      return [];
    },
    querySelector: (sel) => sel.includes('data-scroll-key="body-main"') ? scrollBox : null
  };

  const patched = applySurgicalDomPatch(mockRoot, { system: { wounds: { max: 15 } } }, { system: { wounds: { value: 9 } } });
  assert.equal(patched, true);
  assert.equal(inp.value, "9");
  assert.equal(vital.textContent, "9");
  assert.equal(bar.style.width, "60%");

  const snap = captureSheetUiState(mockRoot);
  assert.ok(snap?.scrolls?.length === 1 && snap.scrolls[0].top === 145);
  scrollBox.scrollTop = 0;
  restoreSheetUiState(mockRoot, snap);
  assert.equal(scrollBox.scrollTop, 145);
});

test("3. Voidship combat: arcs, VU bands, void shields, crits, and turn start recharge", async () => {
  // Bearing & sectors
  assert.equal(computeRelativeBearing({ x: 0, y: 0 }, 0, { x: 0, y: -100 }).sector, "prow");
  assert.equal(computeRelativeBearing({ x: 0, y: 0 }, 0, { x: 100, y: 0 }).sector, "star");
  assert.equal(computeRelativeBearing({ x: 0, y: 0 }, 0, { x: -100, y: 0 }).sector, "port");
  assert.equal(computeRelativeBearing({ x: 0, y: 0 }, 0, { x: 0, y: 100 }).sector, "aft");

  // Prow wide on cruiser vs narrow on frigate & nova
  assert.equal(evaluateShipWeaponArc({ arc: "prow", wType: "macrobattery" }, "frigate", 80), false);
  assert.equal(evaluateShipWeaponArc({ arc: "prow", wType: "macrobattery" }, "cruiser", 80), true);
  assert.equal(evaluateShipWeaponArc({ arc: "prow", wType: "nova" }, "cruiser", 80), false);
  assert.equal(evaluateShipWeaponArc({ arc: "keel", wType: "lance" }, "frigate", 170), true);

  const shipActor = {
    type: "ship",
    name: "Молот Императора",
    system: {
      shipType: "cruiser",
      voidShieldsDown: true,
      crew: { population: 80, morale: 70 },
      derived: { chars: { voidShields: 2, armour: 18 } }
    },
    items: [
      { id: "br", type: "component", name: "Мостик", system: { kind: "bridge", status: "intact" }, async update(u) { Object.assign(this.system, { status: u["system.status"], damaged: u["system.damaged"] }); } },
      { id: "dr", type: "component", name: "Плазма-двигатель", system: { kind: "drive", status: "intact" }, async update(u) { Object.assign(this.system, { status: u["system.status"], damaged: u["system.damaged"] }); } },
      { id: "vs", type: "component", name: "Щиты", system: { kind: "voidShield", status: "intact" }, async update(u) { Object.assign(this.system, { status: u["system.status"], damaged: u["system.damaged"] }); } },
      { id: "au", type: "component", name: "Авгуры", system: { kind: "augur", status: "intact" }, async update(u) { Object.assign(this.system, { status: u["system.status"], damaged: u["system.damaged"] }); } },
      { id: "hd", type: "component", name: "Трюм", system: { kind: "hold", status: "fire" }, async update(u) { Object.assign(this.system, { status: u["system.status"], damaged: u["system.damaged"] }); } }
    ],
    async update(u) {
      if ("system.voidShieldsDown" in u) this.system.voidShieldsDown = u["system.voidShieldsDown"];
      if ("system.crew.population" in u) this.system.crew.population = u["system.crew.population"];
      if ("system.crew.morale" in u) this.system.crew.morale = u["system.crew.morale"];
    }
  };

  const atkTok = { center: { x: 0, y: 0 }, document: { rotation: 0 } };
  const tgtTok = { name: "Рейдер <Хаоса>", center: { x: 600, y: 0 }, document: { rotation: 0 }, actor: { type: "ship", system: { derived: { chars: { voidShields: 1, armour: 15 } } } } };
  const geo = computeShipArcAndRange(shipActor, atkTok, tgtTok, { size: 100, distance: 1, units: "ПЕ" });
  assert.equal(geo.dist, 6);
  assert.equal(geo.isVU, true);
  assert.equal(geo.evaluateWeapon({ system: { weapon: { arc: "star", wType: "macrobattery", range: 10 } } }).band, 0);
  assert.equal(geo.evaluateWeapon({ system: { weapon: { arc: "star", wType: "macrobattery", range: 2 } } }).outOfRange, true);

  // Salvo math: weakest hit absorbed by shield, lance ignores armour, crit enforces >= 1 HI
  const macro = resolveVoidShieldsAndHull({ rawDamages: [14, 6, 12], voidShields: 1, armour: 18, sumDamage: true });
  assert.deepEqual(macro.passedDamages, [12, 14]);
  assert.equal(macro.hullDamage, 8);
  assert.equal(macro.overloaded, true);

  const lanceZero = resolveVoidShieldsAndHull({ rawDamages: [5], voidShields: 0, armour: 20, ignoreArmour: false, sumDamage: false, critTriggered: true });
  assert.equal(lanceZero.hullDamage, 1);

  // Turn start auto-recharges void shields & reports fire
  const ts = await resolveShipTurnStart(shipActor, { postChat: false });
  assert.equal(ts.recharged, true);
  assert.equal(shipActor.system.voidShieldsDown, false);
  assert.deepEqual(ts.fires, ["Трюм"]);

  // Crit 3 hits augur; Crit 9 halves crew CP/CM
  assert.equal(selectShipCritTargetComponent(shipActor, 3).component.id, "au");
  const applied = await applyShipCriticalToActor(shipActor, 9, { postChat: false, rng: () => 0.1 });
  assert.equal(applied.ok, true);
  assert.equal(shipActor.system.crew.population, 40);
  assert.equal(shipActor.system.crew.morale, 35);

  const barHtml = buildShipTacticalBarHtml(shipActor, atkTok, tgtTok);
  assert.ok(!barHtml.includes("<Хаоса>"), "ship target name must be HTML-escaped");
  assert.ok(barHtml.includes("&lt;Хаоса&gt;"));
});

test("4. Vehicle combat: facing side AP, distance, holofield bypass at point-blank, XSS escape", () => {
  const vehTarget = {
    type: "vehicle",
    name: "Сокол",
    system: {
      armour: { front: 35, side: 25, rear: 15 },
      voidShields: { count: 2, activeStructure: 18 },
      fireRounds: 1,
      derived: {
        holoField: true,
        deflector: 35,
        voidShieldsActive: 2,
        onFire: true,
        armour: { front: 35, side: 25, rear: 15 }
      }
    },
    items: []
  };

  const far = computeVehicleTacticalInfo(
    { center: { x: 0, y: -500 } },
    { name: "Танк <1>", center: { x: 0, y: 0 }, document: { rotation: 0 }, actor: vehTarget },
    { size: 100, distance: 2, units: "м" }
  );
  assert.equal(far.side, "front");
  assert.equal(far.targetSideAP, 35);
  assert.equal(far.distance, 10);
  assert.equal(far.isPointBlank, false);
  assert.equal(far.defenseMods.hitMods[0].mod, -20);

  const pb = computeVehicleTacticalInfo(
    { center: { x: 0, y: 100 } },
    { name: "Танк <1>", center: { x: 0, y: 0 }, document: { rotation: 0 }, actor: vehTarget },
    { size: 100, distance: 2, units: "м" }
  );
  assert.equal(pb.side, "rear");
  assert.equal(pb.targetSideAP, 15);
  assert.equal(pb.isPointBlank, true);
  assert.equal(pb.defenseMods.hitMods.length, 0, "Holofield bypassed at point-blank");

  const st = summarizeVehicleStatus(vehTarget);
  assert.equal(st.voidShields, 2);
  assert.equal(st.onFire, true);
  const html = buildVehicleTacticalBarHtml(vehTarget, { center: { x: 0, y: -500 } }, { name: "<script>x</script>", center: { x: 0, y: 0 }, document: { rotation: 0 }, actor: vehTarget });
  assert.ok(!html.includes("<script>"), "vehicle tracker HTML must escape target name");
});

test("5. Downtime Hub & Trade Joint Table readiness + security invariants", () => {
  const transit = computeTransitSummary({
    days: 14,
    warpTransit: true,
    gellerActive: true,
    hasNavigator: true,
    assignments: [{ actorId: "a1", actorName: "Ассасин", activity: "training", shifts: 2 }]
  });
  assert.equal(transit.days, 14);
  assert.ok(transit.totalShifts >= 2);

  const train = resolveDowntimeAssignment(
    { actorName: "Ассасин", activity: "training", shifts: 2, bonusMod: 0, note: "<b>xss</b>" },
    { characteristics: { int: { total: 40 } }, skills: {}, fastLearner: true },
    { rolls: [20, 25] }
  );
  assert.ok(train && typeof train.summary === "string");

  const chatHtml = buildDowntimeChatHtml({
    title: "Перелёт <script>1</script>",
    days: 10,
    mode: "warp",
    results: [train],
    warpEvents: []
  });
  assert.ok(!chatHtml.includes("<script>1</script>"));

  // Trade Joint Table readiness resets on offer/want edit
  const baseDeal = sanitizeTradeDeal({
    ...createTradeDealTemplate({ actorId: "a1", actorName: "Торговец" }),
    playerReady: true,
    gmApproved: true
  });
  const afterEdit = applyTradeDealPatch(baseDeal, { offerBonusOc: 50 }, { isGM: false });
  assert.equal(afterEdit.playerReady, false, "playerReady resets when offer changes");
  assert.equal(afterEdit.gmApproved, false, "gmApproved resets when offer changes");
});

test("6. Campaign Evidence Board, Battle Bridge & GM Encounter Builder", () => {
  const boardHtml = renderEvidenceBoard(
    { id: "c1", title: "Ересь", evidence: [{ id: "e1", title: "<img onerror=1>", kind: "clue", status: "lead", linkedIds: [], note: "Зацепка" }] },
    { isGM: true }
  );
  assert.ok(!boardHtml.includes("<img onerror=1>"));

  const pen = computeCombatStealthPenalty({ loudWeapons: 2, casualties: 3, failedCheck: true });
  assert.ok(pen.planetDelta < 0 && pen.sectorDelta < 0);

  const unit = { id: "u42", name: "412-й Кадийский", kind: "infantry", strength: 80, readiness: 75, morale: 70, notes: "" };
  const form = campaignUnitToBattleFormation(unit);
  assert.equal(form.id, campaignFormationId("u42"));
  const updated = syncBattleOutcomeToCampaignUnit(unit, { ...form, hp: Math.floor((form.hpMax || 100) / 2), morale: 55 });
  assert.ok(updated.strength <= unit.strength);

  const bal = evaluateEncounterBalance(
    [{ count: 4, wounds: 14, tb: 4, armor: 4, ws: 40, bs: 40, tier: "troop" }],
    [{ wounds: 15, tb: 4, armor: 5, ws: 45, bs: 45 }, { wounds: 14, tb: 3, armor: 4, ws: 40, bs: 50 }]
  );
  assert.ok(bal.tone && bal.label && Number.isFinite(bal.ratio));

  const coords = buildEncounterSpawnCoords(500, 500, 100, 5);
  assert.equal(coords.length, 5);
  const uniq = new Set(coords.map(c => `${c.x},${c.y}`));
  assert.equal(uniq.size, 5, "all spawned encounter tokens must have distinct coordinates");
});

test("7. Homebrew Studio Registry, 40k Quick Reference & A4 Character PDF Export", () => {
  const reg = normalizeHomebrewRegistry({
    version: 1,
    __proto__: { polluted: true },
    talent: [{ name: "Тактический Инстинкт", tier: 2, apt1: "offence", benefit: "+10 к Инициативе" }],
    item: [{ name: "Мельта-кинжал", itemType: "weapon", damage: "1d10+4", pen: 6, rarity: "veryRare" }]
  });
  assert.equal(({}).polluted, undefined);
  assert.equal(reg.talent.length, 1);
  assert.equal(reg.item.length, 1);

  const exported = exportHomebrewJson(reg);
  const parsed = parseHomebrewImportJson(exported);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.registry.talent[0].name, "Тактический Инстинкт");

  const base = [{ name: "Jaded" }];
  const merged = mergeWithHomebrew(base, "talent", { entries: reg.talent });
  assert.equal(base.length, 1, "mergeWithHomebrew must not mutate base array");
  assert.equal(merged.length, 2);

  const itemPayload = buildFoundryItemDataFromHomebrew("talent", reg.talent[0]);
  assert.equal(itemPayload.type, "talent");
  assert.equal(itemPayload.flags["warhammer-dbc"].homebrewId, reg.talent[0].id);

  assert.equal(computeQuickModifierTotal(["act_aim_half", "act_charge"], -10), 20);

  const pdfHtml = buildCharacterPrintHtml({
    name: "Инквизитор <script>alert(1)</script>",
    img: "javascript:alert(2)",
    type: "character",
    system: {
      race: "human",
      faction: "inquisition",
      wounds: { value: 14, max: 16, critical: 0 },
      fate: { value: 3, max: 3 },
      characteristics: { ws: { total: 45, bonus: 4 }, bs: { total: 42, bonus: 4 } },
      skills: {},
      notes: "<img src=x onerror=alert(3)>"
    },
    items: []
  });
  assert.ok(pdfHtml.includes("@page"));
  assert.ok(!pdfHtml.includes("<script>alert(1)</script>"));
  assert.ok(!pdfHtml.includes("javascript:alert(2)"));
  assert.ok(!pdfHtml.includes("<img src=x onerror=alert(3)>"));
});

test("8. Central CSS, lazy bundle, and boot API wiring invariants", () => {
  const mainCss = fs.readFileSync(path.join(ROOT, "styles/warhammer-dbc.css"), "utf8");
  for (const rel of ["ui/downtime-hub.css", "ui/homebrew-studio.css", "ui/quick-reference.css"]) {
    assert.ok(mainCss.includes(`@import url("${rel}")`), `styles/warhammer-dbc.css must import ${rel}`);
    assert.ok(fs.existsSync(path.join(ROOT, "styles", rel)), `styles/${rel} must exist`);
  }
  assert.deepEqual(LAZY_CSS_BUNDLES.downtime, ["ui/downtime-hub.css"]);
  assert.deepEqual(LAZY_CSS_BUNDLES.homebrew, ["ui/homebrew-studio.css"]);
  assert.deepEqual(LAZY_CSS_BUNDLES["quick-ref"], ["ui/quick-reference.css"]);

  const bootUi = fs.readFileSync(path.join(ROOT, "module/boot/ui.mjs"), "utf8");
  for (const sym of ["registerDowntimeSync", "homebrewRegistry", "openDowntimeHub", "openEncounterBuilder", "openHomebrewStudio", "openQuickReference", "exportCharacterPdf"]) {
    assert.ok(bootUi.includes(sym), `module/boot/ui.mjs must wire ${sym}`);
  }
});
