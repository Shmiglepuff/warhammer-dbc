// tests/v093-regions-undo-rig-pdf-importer.test.mjs
// Комплексные юнит-тесты для 5 системных фич (#3 RegionBehavior, #4 Unified Undo,
// #5 Power Armor Rig Silhouette + Combat Link, #6 DoomBC PDF для ship/vehicle/daemon/demonPrince,
// #7 DoomBC Text Statblock Importer).

import assert from "node:assert/strict";
import test from "node:test";

import {
  TACTICAL_REGION_TYPES,
  evaluateTokenCoverRegions,
  evaluateActorSealProtection,
  evaluateActorRadiationReduction,
  evaluateHazardForActor,
  evaluateTokenWarpZones,
  evaluateActorWarpZones,
  evaluateTokenTerrain
} from "../module/regions/tactical-regions.mjs";
import { evaluateTokenCover } from "../module/combat/tactical-geometry.mjs";
import {
  captureActorDamageState,
  recordActionUndoSnapshot,
  undoDamageFromSnapshot,
  undoLastCombatAction
} from "../module/automation/combat/ablative/snapshots.mjs";
import {
  resolveWeaponRigState,
  countRigReloadMagazines,
  expandSlots
} from "../module/constants/rig.mjs";
import {
  canQuickDraw,
  reloadActionCost
} from "../module/automation/combat/two-weapon/rules.mjs";
import {
  PDF_EXPORTABLE_ACTOR_TYPES,
  buildCharacterPrintHtml,
  resolveDossierTheme
} from "../module/apps/character-pdf-export.mjs";
import { encodeJpegPagesToPdf, encodePdfUtf16Hex } from "../module/apps/pdf-writer.mjs";
import {
  SAMPLE_STATBLOCKS,
  parseDoomBcStatblock,
  buildActorCreateDataFromStatblock
} from "../module/apps/statblock-importer.mjs";

function makeMockActor(overrides = {}) {
  const flags = structuredClone(overrides.flags || {});
  const items = structuredClone(overrides.items || []);
  const system = structuredClone(overrides.system || {
    wounds: { value: 14, max: 16, critical: 0, firstAidUsed: false },
    fatigue: { value: 2 },
    fate: { value: 3, max: 3, burned: 0 },
    infamyPoints: 2,
    deadMight: { value: 4, max: 6 },
    corruption: { value: 12 },
    insanity: { value: 5 },
    conditions: { stunned: false, bleeding: false, stupor: false }
  });
  const actor = {
    id: overrides.id || "act1",
    uuid: overrides.uuid || "Actor.act1",
    name: overrides.name || "Ветеран Астартес",
    type: overrides.type || "character",
    isOwner: true,
    system,
    flags,
    items,
    statuses: new Set(),
    getFlag(scope, key) {
      return flags?.[scope]?.[key];
    },
    async setFlag(scope, key, val) {
      flags[scope] ??= {};
      flags[scope][key] = structuredClone(val);
    },
    async update(patch) {
      for (const [path, val] of Object.entries(patch || {})) {
        const parts = path.split(".");
        let cur = actor;
        for (let i = 0; i < parts.length - 1; i++) {
          cur[parts[i]] ??= {};
          cur = cur[parts[i]];
        }
        cur[parts[parts.length - 1]] = structuredClone(val);
      }
      return actor;
    },
    async updateEmbeddedDocuments(docName, patches) {
      if (docName !== "Item") return;
      for (const p of patches) {
        const it = items.find(i => i.id === p._id);
        if (!it) continue;
        for (const [k, v] of Object.entries(p)) {
          if (k === "_id") continue;
          const parts = k.split(".");
          let cur = it;
          for (let i = 0; i < parts.length - 1; i++) {
            cur[parts[i]] ??= {};
            cur = cur[parts[i]];
          }
          cur[parts[parts.length - 1]] = structuredClone(v);
        }
      }
    }
  };
  return actor;
}

// ── #3: Tactical RegionBehavior Zones ────────────────────────────────────────
test("#3 Tactical RegionBehavior: cover AP merges into evaluateTokenCover and respects melee", () => {
  const coverRegion = {
    name: "Рокритовая баррикада",
    shapes: [{ type: "rectangle", x: 0, y: 0, width: 300, height: 300 }],
    behaviors: [{ type: TACTICAL_REGION_TYPES.cover, disabled: false, system: { coverType: "heavy", coverAP: 12, ignoreMelee: true } }]
  };
  const scene = { regions: [coverRegion] };
  const targetTok = { center: { x: 100, y: 100 }, document: { parent: scene } };

  const regRes = evaluateTokenCoverRegions(targetTok, { scene });
  assert.equal(regRes.hasCover, true);
  assert.equal(regRes.coverAP, 12);
  assert.equal(regRes.source, "region");

  const meleeRes = evaluateTokenCoverRegions(targetTok, { scene, isMelee: true });
  assert.equal(meleeRes.hasCover, false);

  const combined = evaluateTokenCover(
    { center: { x: 0, y: 0 } },
    targetTok,
    { scene, walls: [] }
  );
  assert.equal(combined.hasCover, true);
  assert.equal(combined.coverAP, 12);
});

test("#3 Tactical RegionBehavior: hazard seal protection checks power armor & helmetOff", () => {
  const sealedActor = makeMockActor({
    items: [{ id: "pa1", name: "Силовая броня Mk VII", type: "armor", system: { equipped: true, armorType: "power", helmetOff: false } }]
  });
  const unsealedActor = makeMockActor({
    items: [{ id: "pa2", name: "Силовая броня Mk VII", type: "armor", system: { equipped: true, armorType: "power", helmetOff: true } }]
  });
  assert.equal(evaluateActorSealProtection(sealedActor).sealed, true);
  assert.equal(evaluateActorSealProtection(unsealedActor).sealed, false);

  const hzSealed = evaluateHazardForActor(sealedActor, { hazardKind: "vacuum", severity: 3 }, "Разгерметизация");
  assert.equal(hzSealed.protected, true);
  assert.equal(hzSealed.needsTest, false);

  const hzOpen = evaluateHazardForActor(unsealedActor, { hazardKind: "vacuum", severity: 3 }, "Разгерметизация");
  assert.equal(hzOpen.protected, false);
  assert.equal(hzOpen.needsTest, true);

  // Closed Drukhari armor: −2 radiation intensity (−3 for Ghostplate & Incubus Plate), 0 when open or helmetOff
  const kabaliteActor = makeMockActor({
    items: [{ id: "dk1", name: "Кабалитская Броня", type: "armor", system: { equipped: true, armorType: "drukhari", drukhari: true, head: 4, body: 5, leftArm: 4, rightArm: 4, leftLeg: 4, rightLeg: 4, properties: ["sealed", "void"], helmetOff: false } }]
  });
  const ghostplateActor = makeMockActor({
    items: [{ id: "dk2", name: "Призрачная Броня", type: "armor", system: { equipped: true, armorType: "drukhari", drukhari: true, head: 6, body: 7, leftArm: 6, rightArm: 6, leftLeg: 6, rightLeg: 6, properties: ["sealed", "void"], helmetOff: false } }]
  });
  const incubusActor = makeMockActor({
    items: [{ id: "dk3", name: "Латы Инкуба", type: "armor", system: { equipped: true, armorType: "drukhari", drukhari: true, head: 9, body: 10, leftArm: 9, rightArm: 9, leftLeg: 9, rightLeg: 9, properties: ["sealed", "void"], helmetOff: false } }]
  });
  const incubusNoHelm = makeMockActor({
    items: [{ id: "dk4", name: "Латы Инкуба", type: "armor", system: { equipped: true, armorType: "drukhari", drukhari: true, head: 9, body: 10, leftArm: 9, rightArm: 9, leftLeg: 9, rightLeg: 9, properties: ["sealed", "void"], helmetOff: true } }]
  });
  const wychActor = makeMockActor({
    items: [{ id: "dk5", name: "Ведьмин Костюм", type: "armor", system: { equipped: true, armorType: "drukhari", drukhari: true, head: 0, body: 3, leftArm: 3, rightArm: 3, leftLeg: 3, rightLeg: 3, properties: [] } }]
  });

  assert.equal(evaluateActorRadiationReduction(kabaliteActor).reduction, 2);
  assert.equal(evaluateActorRadiationReduction(ghostplateActor).reduction, 3);
  assert.equal(evaluateActorRadiationReduction(incubusActor).reduction, 3);
  assert.equal(evaluateActorRadiationReduction(incubusNoHelm).reduction, 0);
  assert.equal(evaluateActorRadiationReduction(wychActor).reduction, 0);

  const radKabal2 = evaluateHazardForActor(kabaliteActor, { hazardKind: "radiation", severity: 2 }, "Радиация");
  assert.equal(radKabal2.radiationReduction, 2);
  assert.equal(radKabal2.effectiveSeverity, 0);
  assert.equal(radKabal2.protected, true);
  assert.equal(radKabal2.needsTest, false);

  const radKabal4 = evaluateHazardForActor(kabaliteActor, { hazardKind: "radiation", severity: 4 }, "Радиация");
  assert.equal(radKabal4.effectiveSeverity, 2);
  assert.equal(radKabal4.protected, false);
  assert.equal(radKabal4.needsTest, true);

  const radInc3 = evaluateHazardForActor(incubusActor, { hazardKind: "radiation", severity: 3 }, "Радиация");
  assert.equal(radInc3.radiationReduction, 3);
  assert.equal(radInc3.effectiveSeverity, 0);
  assert.equal(radInc3.protected, true);

  const radInc5 = evaluateHazardForActor(incubusActor, { hazardKind: "radiation", severity: 5 }, "Радиация");
  assert.equal(radInc5.effectiveSeverity, 2);
  assert.equal(radInc5.protected, false);

  const vacKabal = evaluateHazardForActor(kabaliteActor, { hazardKind: "vacuum", severity: 3 }, "Вакуум");
  assert.equal(vacKabal.protected, true, "Sealed Drukhari armor still protects against vacuum");
});

test("#3 Tactical RegionBehavior: warpZone & tacticalTerrain evaluators", () => {
  const regions = [
    {
      name: "Очаг Варпа",
      behaviors: [
        { type: TACTICAL_REGION_TYPES.warp, disabled: false, system: { veilShift: 2, perilsBonus: 15, nullField: false } },
        { type: TACTICAL_REGION_TYPES.terrain, disabled: false, system: { terrainKind: "barbedWire", speedMult: 0.5, agTestMod: -10, damageFormula: "1d10+2", penetration: 0 } }
      ]
    }
  ];
  const warp = evaluateTokenWarpZones(null, { regions });
  assert.equal(warp.active, true);
  assert.equal(warp.veilShift, 2);
  assert.equal(warp.perilsBonus, 15);

  const actor = makeMockActor();
  const actorWarp = evaluateActorWarpZones(actor, { regions });
  assert.equal(actorWarp.perilsBonus, 15);

  const walkerTerrain = evaluateTokenTerrain(null, actor, { regions });
  assert.equal(walkerTerrain.active, true);
  assert.equal(walkerTerrain.speedMult, 0.5);
  assert.equal(walkerTerrain.hasTrap, true);

  const flyerActor = makeMockActor({ items: [{ id: "f1", name: "Flyer (8)", type: "trait", system: {} }] });
  const flyerTerrain = evaluateTokenTerrain(null, flyerActor, { regions });
  assert.equal(flyerTerrain.ignoresTerrain, true);
  assert.equal(flyerTerrain.speedMult, 1);
});

// ── #4: Unified 1-Click Combat Undo ──────────────────────────────────────────
test("#4 Unified Combat Undo restores Fate, Burned Fate, Dead Might, Corruption and Item Ammo", async () => {
  const bolter = { id: "w1", name: "Болтер", type: "weapon", system: { clip: { value: 24, max: 24 } } };
  const actor = makeMockActor({ items: [bolter] });

  const snapState = captureActorDamageState(actor);
  assert.equal(snapState.resources.fateValue, 3);
  assert.equal(snapState.resources.deadMightValue, 4);

  const rec = await recordActionUndoSnapshot(
    actor,
    { kind: "resource", reason: "Сжигание Судьбы + очередь", undoLabel: "Откатить трату Судьбы" },
    { itemSnapshots: [{ id: "w1", patch: { "system.clip.value": 24 } }] }
  );
  assert.ok(rec?.undoRef?.snapshotId);

  // Симулируем трату Судьбы, сжигание, потерю ММ, рост Порчи и расход патронов
  await actor.update({
    "system.fate.value": 1,
    "system.fate.max": 2,
    "system.fate.burned": 1,
    "system.deadMight.value": 2,
    "system.corruption.value": 15,
    "system.fatigue.value": 0
  });
  await actor.updateEmbeddedDocuments("Item", [{ _id: "w1", "system.clip.value": 18 }]);

  const res = await undoLastCombatAction(actor, { silent: true });
  assert.equal(res.ok, true);
  assert.equal(actor.system.fate.value, 3);
  assert.equal(actor.system.fate.max, 3);
  assert.equal(actor.system.fate.burned, 0);
  assert.equal(actor.system.deadMight.value, 4);
  assert.equal(actor.system.corruption.value, 12);
  assert.equal(actor.system.fatigue.value, 2);
  assert.equal(actor.items[0].system.clip.value, 24);

  // Повторный откат того же снимка безопасен и возвращает ok=false
  const again = await undoDamageFromSnapshot(actor, rec.undoRef.snapshotId, { silent: true });
  assert.equal(again.ok, false);
});

// ── #5: Interactive Power Armor Rig Silhouette + Combat Link ─────────────────
test("#5 Power Armor Rigging links real stowage slots to canQuickDraw & reloadActionCost", () => {
  const armor = { id: "pa1", name: "Силовая броня Легиона", type: "armor", system: { equipped: true, armorType: "power" } };
  const bp = { id: "bp1", name: "Рюкзак / Backpack", type: "gear", system: { isRig: true, quality: "common" } };
  const bolter = { id: "w1", name: "Болтер Легиона", type: "weapon", system: { weaponClass: "basic", weaponType: "bolt", reload: "Full" } };
  const sword = { id: "w2", name: "Цепной меч", type: "weapon", system: { weaponClass: "melee", grips: "1р" } };
  const knife = { id: "w3", name: "Боевой нож", type: "weapon", system: { weaponClass: "melee", grips: "1р" } };
  const mags = { id: "am1", name: "Болт-магазин", type: "ammo", system: { ammoCategory: "bolt", quantity: 3 } };
  const qdTalent = { id: "t1", name: "Quick Draw", type: "talent", system: {} };

  const paSlots = expandSlots(armor, { flags: {} });
  const thighSlot = paSlots.find(s => s.paZone === "thigh");
  const packBackSlot = paSlots.find(s => s.paZone === "packback");
  const shinFrontSlot = paSlots.find(s => s.paZone === "shinfront");
  assert.ok(thighSlot && packBackSlot && shinFrontSlot);

  const actor = makeMockActor({
    items: [armor, bp, bolter, sword, knife, mags, qdTalent],
    flags: {
      "warhammer-dbc": {
        stowage: {
          w1: thighSlot.id,     // Бедро — удобный магнитный замок (Quick Draw ✓)
          w2: packBackSlot.id,  // Сзади ранца — очень неудобный (без QD, без движения!)
          w3: "bp:bp1",         // В рюкзаке — Полное действие!
          am1: "bp:bp1"         // Все магазины только в рюкзаке (+Полное действие к перезарядке!)
        }
      }
    }
  });

  const bolterRig = resolveWeaponRigState(actor, bolter);
  assert.equal(bolterRig.stowed, true);
  assert.equal(bolterRig.isMag, true);
  assert.equal(bolterRig.comfort, "normal");

  const qdBolter = canQuickDraw(actor, bolter);
  assert.equal(qdBolter.allowed, true);
  assert.equal(qdBolter.actionCost, "free");

  const qdSword = canQuickDraw(actor, sword);
  assert.equal(qdSword.allowed, false);
  assert.equal(qdSword.noMoveOnDraw, true);

  const qdKnife = canQuickDraw(actor, knife);
  assert.equal(qdKnife.allowed, false);
  assert.equal(qdKnife.actionCost, "full");

  const ammoCheck = countRigReloadMagazines(actor, bolter);
  assert.equal(ammoCheck.onlyInBackpack, true);
  const reloadRes = reloadActionCost(bolter, actor);
  assert.equal(reloadRes.backpackPenalty, true);
  assert.equal(reloadRes.effectiveHalfActions, reloadRes.baseHalfActions + 2);
});

// ── #6: DoomBC PDF Export for Ship / Vehicle / Daemon / DemonPrince ──────────
test("#6 DoomBC PDF Export supports ship, vehicle, daemon, and demonPrince cleanly", () => {
  for (const t of ["character", "ship", "vehicle", "daemon", "demonPrince"]) {
    assert.equal(PDF_EXPORTABLE_ACTOR_TYPES.has(t), true);
  }

  const ship = makeMockActor({
    type: "ship",
    name: "Клинок Полуночи",
    system: {
      shipClass: "Ударный крейсер", shipType: "cruiser", captain: "Лорд Малакор",
      chars: { speed: 6, manoeuvrability: 10, detection: 15, voidShields: 2, armour: 20, turretRating: 2 },
      hullIntegrity: { value: 64, max: 70 }, crew: { population: 95, morale: 92, moraleMax: 100 }
    },
    items: [{ id: "c1", name: "Плазменный привод", type: "component", system: { category: "Двигатель", power: 60 } }]
  });
  const shipHtml = buildCharacterPrintHtml(ship);
  assert.match(shipHtml, /Клинок Полуночи/);
  assert.match(shipHtml, /data-actor-type="ship"/);
  assert.match(shipHtml, /Плазменный привод/);
  assert.match(resolveDossierTheme(ship).seal, /КОРАБЛЬ/);

  const veh = makeMockActor({
    type: "vehicle",
    name: "Хищник «Уничтожитель»",
    system: {
      vehicleClass: "Основной танк", vehicleType: "tank", faction: "Астартес",
      armour: { front: 35, side: 28, rear: 20 }, structure: { value: 45, max: 45, critical: 0 },
      chassis: { type: "tracked", spd: 12 }, manoeuvrability: 5, operate: 10, size: 7
    }
  });
  const vehHtml = buildCharacterPrintHtml(veh);
  assert.match(vehHtml, /Хищник/);
  assert.match(vehHtml, /data-actor-type="vehicle"/);

  const dp = makeMockActor({
    type: "demonPrince",
    name: "Валькорн Кровавый",
    system: {
      patronGod: "khorne", rank: "prince", instabilityRating: 2,
      characteristics: { ws: { base: 70, advance: 0 }, bs: { base: 30, advance: 0 }, s: { base: 65, advance: 0, unnatural: 6 }, t: { base: 60, advance: 0, unnatural: 6 }, ag: { base: 50, advance: 0 }, int: { base: 40, advance: 0 }, per: { base: 45, advance: 0 }, wp: { base: 55, advance: 0 }, fel: { base: 35, advance: 0 }, inf: { base: 65, advance: 0 } },
      dp: { favor: 5, ip: 4, syllables: 5, gifts: [{ name: "Крылья Варпа", effect: "Полёт (12)" }] }
    }
  });
  const dpHtml = buildCharacterPrintHtml(dp);
  assert.match(dpHtml, /Валькорн Кровавый/);
  assert.match(dpHtml, /data-actor-type="demonPrince"/);
  assert.match(dpHtml, /Крылья Варпа/);
});

// ── #7: DoomBC Text Statblock -> Ready Actor Importer ────────────────────────
test("#7 Statblock Importer parses Russian & English DoomBC statblocks into Foundry Actor data", () => {
  const csmParsed = parseDoomBcStatblock(SAMPLE_STATBLOCKS[0].text);
  assert.equal(csmParsed.name, "Космодесантник Повелителей Ночи (Ветеран)");
  assert.equal(csmParsed.actorType, "character");
  assert.equal(csmParsed.race, "astartes");
  assert.equal(csmParsed.characteristics.ws.base, 52);
  assert.equal(csmParsed.characteristics.s.base, 48);
  assert.equal(csmParsed.characteristics.s.unnatural, 4); // из черты Сверхъестественная Сила (+4)
  assert.equal(csmParsed.wounds, 22);
  assert.equal(csmParsed.armor.any, true);
  assert.equal(csmParsed.armor.zones.body, 10);
  assert.equal(csmParsed.weapons.length, 2);
  assert.equal(csmParsed.weapons[0].penetration, 4);
  assert.equal(csmParsed.skills.some(s => s.key === "awareness" && s.rank === "trained"), true);
  assert.equal(csmParsed.skills.some(s => s.kind === "group" && s.key === "forbiddenLore"), true);

  const built = buildActorCreateDataFromStatblock(csmParsed);
  assert.equal(built.actorData.type, "character");
  assert.equal(built.actorData.system.wounds.max, 22);
  assert.equal(built.actorData.system.skills.awareness.rank, "trained");
  assert.ok(built.items.some(i => i.type === "armor" && i.system.armorType === "power"));
  assert.ok(built.items.some(i => i.type === "weapon" && /Болтер/i.test(i.name)));

  const daemonParsed = parseDoomBcStatblock(SAMPLE_STATBLOCKS[1].text);
  assert.equal(daemonParsed.actorType, "daemon");
  assert.equal(daemonParsed.patronGod, "khorne");
  assert.equal(daemonParsed.characteristics.ws.base, 55);
  assert.equal(daemonParsed.characteristics.s.unnatural, 2);
  assert.equal(daemonParsed.armor.zones.head, 4);

  const builtDaemon = buildActorCreateDataFromStatblock(daemonParsed);
  assert.equal(builtDaemon.actorData.type, "daemon");
  assert.equal(builtDaemon.actorData.system.allegiance, "khorne");
});

// ── Interactive PDF 1.4 Links, UTF-16BE Cyrillic Popups & HTML <details> ─────
test("Interactive Black Crusade PDF 1.4 emits valid xref, /Link jumps, invisible /Text + /Popup, and <details> HTML", () => {
  const hex = encodePdfUtf16Hex("Ассасин");
  assert.ok(hex.startsWith("<FEFF0410") && hex.endsWith(">"));

  const fakeJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0xff, 0xd9]);
  const pdf = encodeJpegPagesToPdf([
    {
      jpegBytes: fakeJpeg, widthPx: 1240, heightPx: 1754,
      annotations: [
        { kind: "link", rect: [100, 400, 260, 420], destPage: 1, destY: 710 },
        { kind: "popup", rect: [262, 400, 280, 420], title: "Удар Ассасина", contents: "Свободное полудвижение после атаки." }
      ]
    },
    {
      jpegBytes: fakeJpeg, widthPx: 1240, heightPx: 1754,
      annotations: [
        { kind: "link", rect: [80, 800, 150, 818], destPage: 0, destY: 830 }
      ]
    }
  ]);

  const raw = Buffer.from(pdf).toString("latin1");
  assert.ok(raw.startsWith("%PDF-1.4\n"));
  assert.match(raw, /\/Subtype \/Link/);
  assert.match(raw, /\/Dest \[6 0 R \/XYZ 0 710\.00 null\]/);
  assert.match(raw, /\/Dest \[3 0 R \/XYZ 0 830\.00 null\]/);
  assert.match(raw, /\/Subtype \/Text/);
  assert.match(raw, /\/Subtype \/Popup/);
  assert.match(raw, /\/AP << \/N \d+ 0 R >>/);
  assert.match(raw, /\/T <FEFF/);
  assert.match(raw, /\/Contents <FEFF/);

  // Проверяем точность таблицы xref по каждому байтовому смещению
  const startxref = Number(raw.match(/startxref\n(\d+)\n%%EOF/)?.[1]);
  assert.ok(startxref > 0 && raw.slice(startxref, startxref + 4) === "xref");
  const xrefLines = raw.slice(startxref).split("\n").filter(l => /^\d{10} 00000 n /.test(l));
  assert.ok(xrefLines.length >= 12);
  xrefLines.forEach((line, idx) => {
    const objId = idx + 1;
    const byteOff = Number(line.slice(0, 10));
    assert.ok(raw.slice(byteOff, byteOff + 20).startsWith(`${objId} 0 obj\n`), `xref mismatch for obj ${objId}`);
  });

  // HTML-экспорт использует кликабельные <details class="ed-entry"> для раскрытия описаний
  const charActor = makeMockActor({
    items: [{ id: "t1", name: "Удар Ассасина", type: "talent", system: { tier: 3, benefit: "Свободное полудвижение после рукопашной атаки." } }]
  });
  const html = buildCharacterPrintHtml(charActor);
  assert.match(html, /<details class="ed-entry/);
  assert.match(html, /Свободное полудвижение после рукопашной атаки\./);
  assert.match(html, /toggleAllDetails/);
});
