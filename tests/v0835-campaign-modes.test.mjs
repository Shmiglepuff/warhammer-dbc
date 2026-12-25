import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  CAMPAIGN_MODES, CAMPAIGN_MODE_KEYS, getCampaignModeDef,
  defaultCampaignState, buildCampaignPreset, stealthBandFor, loyaltyBandFor
} from "../module/constants/campaign-modes.mjs";
import {
  normalizeCampaignState, switchCampaignMode, computeRadialLayout,
  clampRadialPos, snapRadialPosToOrbit,
  computeStealthSummary, computeWarfrontSummary,
  getActiveCampaignMode, getActiveCampaignModeMeta
} from "../module/apps/campaign/state.mjs";
import {
  renderEvidenceBoard, computeCombatStealthPenalty, applyCampaignStealthDelta, nextEvidenceStatus
} from "../module/apps/campaign/evidence-board.mjs";
import {
  campaignUnitToBattleFormation, syncBattleOutcomeToCampaignUnit,
  syncCampaignUnitsToBattleHQ, pullBattleCasualtiesToCampaign
} from "../module/apps/campaign/battle-bridge.mjs";
import {
  computeRetinueAssistThreshold, renderRetinuePanel, wireRetinueRadialDrag
} from "../module/apps/campaign/radial-retinue.mjs";
import {
  handleCampaignAction, saveRetinueMemberPosition
} from "../module/apps/campaign/controller.mjs";
import { normalizeProtectorateState } from "../module/apps/protectorate/state.mjs";
import { CHANGELOG_RELEASES } from "../module/constants/changelogs.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");

test("All 11 canonical campaign modes (5 Imperial/Renegade + 6 Xenos incl. Raidband) are registered with valid engines and starter presets", () => {
  const expected = [
    "rogueTrader", "guard", "inquisition", "warband", "astartes",
    "drukhariKabal", "xenosRaidband", "harlequin", "corsairs", "craftworld", "haemonculi"
  ];
  assert.deepEqual([...CAMPAIGN_MODE_KEYS].sort(), [...expected].sort());

  const xenosModes = Object.values(CAMPAIGN_MODES).filter(m => m.group === "xenos");
  assert.equal(xenosModes.length, 6, "Must include all 6 Xenos/Aeldari campaign modes including Raidband");

  for (const key of expected) {
    const def = getCampaignModeDef(key);
    assert.equal(def.key, key);
    assert.ok(def.label && def.tabLabel && def.icon && def.accent);
    assert.ok(def.crestImg && def.crestImg.startsWith("systems/warhammer-dbc/assets/"), `Mode ${key} must reference a painterly crestImg`);
    const relCrest = def.crestImg.replace(/^systems\/warhammer-dbc\//, "");
    assert.ok(fs.existsSync(path.join(ROOT, relCrest)), `Missing crest asset on disk: ${relCrest}`);
    assert.ok(Array.isArray(def.terms?.roles) && def.terms.roles.length >= 6);

    const preset = buildCampaignPreset(key);
    const norm = normalizeCampaignState(preset);
    assert.equal(norm.mode, key);
    assert.ok(norm.retinue.members.length >= 3, `Preset ${key} must seed at least 3 retinue members`);
    assert.ok(norm.retinue.members.some(m => m.ring === "center"), `Preset ${key} must include a center leader`);
  }
  assert.ok(fs.existsSync(path.join(ROOT, "assets/rogue-trader/campaign/cm-astrolabe-orrery.webp")), "Missing tactical astrolabe backdrop asset");
});

test("normalizeCampaignState clamps ranges cleanly and preserves cross-mode data when switching modes", () => {
  const inq = buildCampaignPreset("inquisition");
  inq.inquisition.groupPlanetStealth = 145;
  inq.inquisition.groupSectorStealth = -12;
  inq.warfront.campaigns.push({
    id: "c1", name: "Оборона Моста", status: "advancing", progress: 220,
    victoryReasons: ["Артиллерия"], defeatReasons: ["Нет прометия"]
  });

  const norm1 = normalizeCampaignState(inq);
  assert.equal(norm1.inquisition.groupPlanetStealth, 100);
  assert.equal(norm1.inquisition.groupSectorStealth, 0);
  assert.equal(norm1.warfront.campaigns[0].progress, 100);

  // Switch mode to guard without losing inquisition cases/notes or retinue
  const switched = normalizeCampaignState({ ...norm1, mode: "guard" });
  assert.equal(switched.mode, "guard");
  assert.equal(switched.inquisition.cases.length, norm1.inquisition.cases.length);
  assert.equal(switched.inquisition.notes.length, norm1.inquisition.notes.length);
  assert.equal(switched.retinue.members.length, norm1.retinue.members.length);
  assert.equal(switched.warfront.campaigns[0].name, "Оборона Моста");
});

test("normalizeProtectorateState embeds campaign state cleanly without breaking existing Protectorate defaults", () => {
  const prot = normalizeProtectorateState({
    cycle: 3,
    campaign: { mode: "astartes", profile: { name: "3-я Рота" } }
  });
  assert.equal(prot.cycle, 3);
  assert.equal(getActiveCampaignMode(prot), "astartes");
  assert.equal(getActiveCampaignModeMeta(prot).tabLabel, "Орден Астартес");
  assert.equal(prot.campaign.profile.name, "3-я Рота");
  assert.ok(prot.warrant && prot.pf && prot.stockpile, "Core RT fields remain intact");
});

test("switchCampaignMode isolates per-mode data in modeVault without overwriting other factions", () => {
  const inq = normalizeCampaignState(buildCampaignPreset("inquisition"));
  assert.equal(inq.profile.name, "Ячейка «Чёрная Печать»");
  assert.equal(inq.inquisition.groupPlanetStealth, 76);

  // Switch to xenosRaidband and populate its preset while preserving vault
  let cur = switchCampaignMode(inq, "xenosRaidband");
  assert.equal(cur.mode, "xenosRaidband");
  assert.equal(cur.profile.name, "", "Fresh mode starts clean without leaking Inquisition title");
  const raidPreset = buildCampaignPreset("xenosRaidband");
  cur = normalizeCampaignState({ ...raidPreset, modeVault: cur.modeVault });
  assert.equal(cur.profile.name, "Рейд-Банда «Клыки Затмения»");

  // Switch back to inquisition: all Inquisition HQ, retinue, cases, notes and stealth are 100% intact!
  const restoredInq = switchCampaignMode(cur, "inquisition");
  assert.equal(restoredInq.mode, "inquisition");
  assert.equal(restoredInq.profile.name, "Ячейка «Чёрная Печать»");
  assert.equal(restoredInq.inquisition.groupPlanetStealth, 76);
  assert.equal(restoredInq.inquisition.cases.length, 2);
  assert.equal(restoredInq.inquisition.notes.length, 2);
  assert.equal(restoredInq.retinue.members.length, 5);
  assert.equal(restoredInq.retinue.members[0].name, "Инквизитор");
});

test("computeRadialLayout staggers 4-inner + 2-outer (Rogue Trader preset) cleanly without angular overlap", () => {
  const rt = buildCampaignPreset("rogueTrader");
  const layout = computeRadialLayout(rt.retinue);
  const innerAngles = layout.nodes.filter(n => n.ring === "inner").map(n => Math.atan2(n.y - 300, n.x - 300));
  const outerAngles = layout.nodes.filter(n => n.ring === "outer").map(n => Math.atan2(n.y - 300, n.x - 300));
  for (const oa of outerAngles) {
    for (const ia of innerAngles) {
      let diff = Math.abs(oa - ia);
      if (diff > Math.PI) diff = 2 * Math.PI - diff;
      assert.ok(diff >= Math.PI / 6, `Outer node angle too close to inner spoke (${(diff * 180 / Math.PI).toFixed(1)} deg)`);
    }
  }
});

test("computeRadialLayout distributes center, inner and outer rings with spokes and auto-balances >7 inner members", () => {
  const members = [
    { id: "ldr", name: "Инквизитор", ring: "center" },
    ...Array.from({ length: 9 }, (_, i) => ({ id: `in${i}`, name: `Офицер ${i}`, ring: "inner" })),
    { id: "out1", name: "Агент", ring: "outer", parentId: "in0" }
  ];
  const layout = computeRadialLayout({ members });
  assert.equal(layout.center.id, "ldr");
  assert.equal(layout.nodes.length, 11);
  assert.equal(layout.nodes.filter(n => n.ring === "inner").length, 7, "Inner ring caps at 7 for crisp readability");
  assert.equal(layout.nodes.filter(n => n.ring === "outer").length, 3, "Overflow inner nodes spill to outer ring");
  assert.equal(layout.edges.length, 10);
  assert.ok(layout.edges.some(e => e.fromId === "in0" && e.toId === "out1" && e.kind === "branch"));

  // Every node stays inside the 600x600 SVG bounds
  for (const n of layout.nodes) {
    assert.ok(n.x >= 50 && n.x <= 550 && n.y >= 50 && n.y <= 550, `Node ${n.member.id} out of bounds: (${n.x},${n.y})`);
  }
});

test("computeStealthSummary computes dual planet/sector bands, averages, weakest-link warning and compromised count", () => {
  const sum = computeStealthSummary(
    { groupPlanetStealth: 62, groupSectorStealth: 88 },
    [
      { id: "a1", name: "Дознаватель", status: "active", planetStealth: 78, sectorStealth: 90 },
      { id: "a2", name: "Арбитр", status: "active", planetStealth: 22, sectorStealth: 70 },
      { id: "a3", name: "Павший агент", status: "kia", planetStealth: 0, sectorStealth: 0 }
    ]
  );
  assert.equal(sum.planetBand.key, "cover");
  assert.equal(sum.sectorBand.key, "ghost");
  assert.equal(sum.avgAgentPlanet, 50);
  assert.equal(sum.avgAgentSector, 80);
  assert.equal(sum.compromisedCount, 1, "KIA agents are excluded from active compromised count");
  assert.equal(sum.weakestAgent?.member?.id, "a2");
  assert.equal(sum.weakestAgent?.band?.key, "hunted");
  assert.equal(stealthBandFor(5).key, "compromised");
  assert.equal(loyaltyBandFor(25).key, "plotting");
});

test("computeWarfrontSummary aggregates wins/losses, logistics shortages and unit strength ratio", () => {
  const preset = buildCampaignPreset("guard");
  preset.warfront.logistics.fuel.value = 25;
  const sum = computeWarfrontSummary(preset.warfront, getCampaignModeDef("guard"));
  assert.equal(sum.campaignCount, 1);
  assert.equal(sum.unitCount, 3);
  assert.equal(sum.totalStrength, 220);
  assert.equal(sum.totalMaxStrength, 244);
  assert.equal(sum.strengthPct, 90);
  assert.equal(sum.activeOps, 1);
  assert.equal(sum.enemyCount, 1);
  assert.ok(sum.criticalLogistics.some(l => l.key === "fuel"), "Fuel at 25% must flag as critical shortage");
});

test("Campaign CSS is lazy-bundled inside sector, has 0 backdrop-filter, and supports small monitors", () => {
  const buildSrc = read("tools/build-release.mjs");
  assert.match(buildSrc, /sector:\s*\[[^\]]*"cog\/cog-campaign\.css"/);
  const mainCss = read("styles/warhammer-dbc.css");
  assert.match(mainCss, /@import\s+url\("cog\/cog-campaign\.css"\)/);

  const css = read("styles/cog/cog-campaign.css");
  assert.doesNotMatch(css, /backdrop-filter/i);
  assert.match(css, /\.cm-rad-stage/);
  assert.match(css, /\.cm-scheme-grid/);
  assert.match(css, /@media\s*\(max-width:\s*1366px\),\s*\(max-height:\s*780px\)/);
});

test("v0.8.35 manifest version and changelog entry are aligned", () => {
  const manifest = JSON.parse(read("system.json"));
  assert.match(manifest.version, /^(?:0\.8\.(?:3[5-9]|[4-9]\d|\d{3,})|0\.(?:9|[1-9]\d+)\.\d+|[1-9]\d*\.\d+\.\d+)$/);
  assert.ok(manifest.download.endsWith(`/v${manifest.version}/warhammer-dbc.zip`));
  const rel = CHANGELOG_RELEASES.find(r => r.version === "0.8.35");
  assert.ok(rel, "v0.8.35 changelog entry must exist");
  assert.ok(rel.sections?.length >= 3);
});

test("Evidence Board normalizes case.evidence backwards-compatibly, renders escaped pins & threads, and computes combat stealth penalties", async () => {
  const inq = buildCampaignPreset("inquisition");
  // Legacy case without evidence normalizes to empty array cleanly
  const normLegacy = normalizeCampaignState(inq);
  assert.deepEqual(normLegacy.inquisition.cases[0].evidence, []);

  // Rich evidence items with self-link deduplication & HTML escaping
  inq.inquisition.cases[0].evidence = [
    {
      id: "e1", title: '<script>alert(1)</script> Шифр', kind: "clue",
      linkUuid: "JournalEntry.j1", linkLabel: "Архив <b>Доков</b>",
      status: "verified", linkedIds: ["e1", "e2", "e2"], note: "Найдено у причала"
    },
    {
      id: "e2", title: "Магос-отступник", kind: "suspect",
      linkUuid: "Actor.a9", linkLabel: "Магос Кросс",
      status: "lead", linkedIds: [], note: "Контакт в подулье"
    }
  ];
  const norm = normalizeCampaignState(inq);
  const c0 = norm.inquisition.cases[0];
  assert.equal(c0.evidence.length, 2);
  assert.deepEqual(c0.evidence[0].linkedIds, ["e2"], "Self-links and duplicates are stripped");
  assert.equal(nextEvidenceStatus("lead"), "verified");
  assert.equal(nextEvidenceStatus("verified"), "compromised");
  assert.equal(nextEvidenceStatus("compromised"), "lead");

  const boardHtml = renderEvidenceBoard(c0, { isGM: true });
  assert.ok(!boardHtml.includes("<script>"), "Evidence board must escape XSS payloads");
  assert.match(boardHtml, /&lt;script&gt;/);
  assert.match(boardHtml, /data-pact="cm-ev-open-uuid"/);
  assert.match(boardHtml, /data-pact="cm-ev-status"/);
  assert.match(boardHtml, /cm-ev-thread/, "Bidirectional thread badges render for linked clues");

  const calm = computeCombatStealthPenalty({ loudWeapons: 0, casualties: 0, failedCheck: false });
  assert.equal(calm.delta, 0);
  assert.equal(calm.sectorDelta, 0);
  assert.equal(calm.severity, "none");

  const loud = computeCombatStealthPenalty({ loudWeapons: 3, casualties: 4, failedCheck: true });
  assert.ok(loud.delta <= -35 && loud.planetDelta === loud.delta);
  assert.ok(loud.sectorDelta < 0, "Severe planet firefight spills into sector stealth");
  assert.equal(loud.severity, "critical");

  // applyCampaignStealthDelta updates protectorate state & posts chat alert card
  const prevGame = globalThis.game;
  const prevChat = globalThis.ChatMessage;
  let savedProt = normalizeProtectorateState({ campaign: norm });
  const posted = [];
  try {
    globalThis.game = {
      user: { isGM: true },
      settings: {
        get: () => savedProt,
        set: async (_ns, _k, v) => { savedProt = v; }
      }
    };
    globalThis.ChatMessage = { create: async (d) => { posted.push(d); return d; } };
    const applied = await applyCampaignStealthDelta(-20, "Перестрелка из болтеров", { sectorDelta: -5, postChat: true });
    assert.equal(applied.applied, true);
    assert.equal(applied.planetAfter, applied.planetBefore - 20);
    assert.equal(applied.sectorAfter, applied.sectorBefore - 5);
    assert.equal(posted.length, 1);
    assert.match(posted[0].content, /Перестрелка из болтеров/);
  } finally {
    globalThis.game = prevGame;
    globalThis.ChatMessage = prevChat;
  }
});

test("Battle HQ Bridge converts Campaign units into valid formations and syncs post-battle attrition back cleanly", async () => {
  const guardDef = getCampaignModeDef("guard");
  const astartesDef = getCampaignModeDef("astartes");
  const unit = {
    id: "u1", name: "1-я Пехотная рота", echelon: "battalion",
    strength: 80, maxStrength: 100, readiness: 80, status: "ready", note: "Держит мост"
  };

  const fGuard = campaignUnitToBattleFormation(unit, guardDef);
  assert.equal(fGuard.id, "cm-unit-u1");
  assert.equal(fGuard.name, "1-я Пехотная рота");
  assert.equal(fGuard.strengthMax, 100);
  assert.equal(fGuard.strength, 80);
  assert.ok(fGuard.S > 0 && fGuard.DEF === fGuard.S * 2);

  const fMarine = campaignUnitToBattleFormation({ ...unit, id: "u2", name: "Тактическое отделение", maxStrength: 10, strength: 10 }, astartesDef);
  assert.equal(fMarine.unitType, "astartes");
  assert.equal(fMarine.strengthMax, 50);
  assert.equal(fMarine.moraleMax, 100);

  // Simulate post-clash casualties in Battle HQ
  const damaged = { ...fGuard, strength: 45, morale: Math.round(fGuard.moraleMax * 0.4) };
  const after = syncBattleOutcomeToCampaignUnit(unit, damaged);
  assert.equal(after.strength, 45);
  assert.equal(after.readiness, 40);
  assert.equal(after.morale, 40);
  assert.equal(after.status, "depleted");
  assert.match(after.note, /\[Штаб Битв: состав 45\/100, дух 40%\]/);

  // Destroyed unit sets status "lost" without duplicating old stamp
  const destroyed = syncBattleOutcomeToCampaignUnit(after, { ...fGuard, strength: 0, morale: 0 });
  assert.equal(destroyed.strength, 0);
  assert.equal(destroyed.status, "lost");
  assert.equal((destroyed.note.match(/\[Штаб Битв:/g) || []).length, 1, "Repeated sync replaces old stamp cleanly");

  // Full push -> clash damage -> pull cycle via mocked world setting
  const prevGame = globalThis.game;
  let storedRoster = [];
  try {
    globalThis.game = {
      user: { isGM: true },
      settings: {
        get: () => storedRoster,
        set: async (_ns, _k, val) => { storedRoster = val; }
      }
    };
    const pushRes = await syncCampaignUnitsToBattleHQ([unit], guardDef, { openHQ: false });
    assert.equal(pushRes.ok, true);
    assert.equal(pushRes.added, 1);
    assert.equal(storedRoster.length, 1);

    // Apply battle attrition in Battle HQ roster and pull back
    storedRoster[0].strength = 50;
    storedRoster[0].morale = Math.round(storedRoster[0].moraleMax * 0.5);
    const pullRes = pullBattleCasualtiesToCampaign([unit]);
    assert.equal(pullRes.ok, true);
    assert.equal(pullRes.updatedCount, 1);
    assert.equal(pullRes.units[0].strength, 50);
    assert.equal(pullRes.units[0].readiness, 50);
  } finally {
    globalThis.game = prevGame;
  }
});

test("Radial Retinue renders interactive action bar and computes assist check thresholds from actor skills or retinue metrics", () => {
  const modeInq = getCampaignModeDef("inquisition");
  const modeGuard = getCampaignModeDef("guard");
  const linkedActor = {
    name: "Дознаватель Кейн",
    system: {
      skills: { inquiry: { total: 64, label: "Дознание" }, awareness: { total: 48, label: "Бдительность" } },
      characteristics: { fel: { total: 42 } }
    }
  };
  const fromActor = computeRetinueAssistThreshold({ name: "Кейн", loyalty: 50 }, linkedActor, modeInq);
  assert.equal(fromActor.threshold, 64);

  const fromStrength = computeRetinueAssistThreshold({ name: "1-я рота", strength: 80, maxStrength: 100 }, null, modeGuard);
  assert.ok(fromStrength.threshold >= 55 && fromStrength.threshold <= 75);

  const preset = buildCampaignPreset("inquisition");
  const html = renderRetinuePanel({ retinue: preset.retinue, modeKey: "inquisition", D: {}, isGM: true });
  assert.match(html, /data-pact="cm-ret-assist"/);
  assert.match(html, /data-pact="cm-ret-downtime"/);
  assert.match(html, /data-pact="cm-ret-actions"/);
  assert.match(html, /data-can-drag="1"/);
  assert.match(html, /class="cm-rad-node[^"]*is-draggable/);
  assert.doesNotMatch(html, /data-pact="cm-ret-reset-pos"/, "Reset button hidden when no custom positions exist");

  const playerHtml = renderRetinuePanel({ retinue: preset.retinue, modeKey: "inquisition", D: {}, isGM: false });
  assert.match(playerHtml, /data-can-drag="0"/);
  assert.doesNotMatch(playerHtml, /is-draggable/);
});

test("Radial Retinue custom positions: circular clamping, Shift orbit snap, 5+2 non-collision layout, dynamic spokes & persistence", async () => {
  // 1. Clamping keeps dragged profiles inside the astrolabe circle (radius <= 246 around 300,300)
  const clamped = clampRadialPos(900, 300);
  assert.equal(clamped.x, 546);
  assert.equal(clamped.y, 300);
  assert.deepEqual(clampRadialPos("bad", undefined), { x: 300, y: 300 });

  // 2. Orbit snap snaps near center to (300,300) and outer drags onto rInner / rOuter
  assert.deepEqual(snapRadialPosToOrbit(315, 290), { x: 300, y: 300 });
  const snappedOuter = snapRadialPosToOrbit(510, 300, { rInner: 142, rOuter: 218 });
  assert.equal(snappedOuter.x, 518);
  assert.equal(snappedOuter.y, 300);

  // 3. 5-inner + 2-outer auto-layout (user's exact party shape) must not place an outer node on the exact angle of an inner node
  const party52 = {
    members: [
      { id: "c", name: "Лидер", ring: "center" },
      ...Array.from({ length: 5 }, (_, i) => ({ id: `i${i}`, name: `Офицер ${i}`, ring: "inner" })),
      { id: "o0", name: "Агент 1", ring: "outer" },
      { id: "o1", name: "Агент 2", ring: "outer" }
    ]
  };
  const lay52 = computeRadialLayout(party52);
  const inAng = lay52.nodes.filter(n => n.ring === "inner").map(n => Math.atan2(n.y - 300, n.x - 300));
  const outAng = lay52.nodes.filter(n => n.ring === "outer").map(n => Math.atan2(n.y - 300, n.x - 300));
  for (const oa of outAng) {
    for (const ia of inAng) {
      let diff = Math.abs(oa - ia);
      if (diff > Math.PI) diff = 2 * Math.PI - diff;
      assert.ok(diff >= (15 * Math.PI) / 180, `5+2 outer node collided with inner spoke (${(diff * 180 / Math.PI).toFixed(1)} deg)`);
    }
  }

  // 4. Custom posX/posY override node coordinates, move connected SVG spokes, survive normalize + switchCampaignMode
  const preset = buildCampaignPreset("inquisition");
  const movedId = preset.retinue.members[1].id;
  preset.retinue.members[1].posX = 435.4;
  preset.retinue.members[1].posY = 188.2;
  const norm = normalizeCampaignState(preset);
  assert.equal(norm.retinue.members[1].posX, 435.4);
  assert.equal(norm.retinue.members[1].posY, 188.2);
  assert.equal(norm.retinue.members[0].posX, null);

  const layCustom = computeRadialLayout(norm.retinue);
  assert.equal(layCustom.hasCustomPositions, true);
  const movedNode = layCustom.nodes.find(n => n.member.id === movedId);
  assert.equal(movedNode.x, 435.4);
  assert.equal(movedNode.y, 188.2);
  assert.equal(movedNode.hasCustomPos, true);
  const spoke = layCustom.edges.find(e => e.toId === movedId);
  assert.ok(spoke);
  assert.equal(spoke.x2, 435.4);
  assert.equal(spoke.y2, 188.2);

  // Vault round-trip preserves custom coordinates across campaign mode switches
  const sw = switchCampaignMode(norm, "guard");
  const restored = switchCampaignMode(sw, "inquisition");
  assert.equal(restored.retinue.members[1].posX, 435.4);
  assert.equal(restored.retinue.members[1].posY, 188.2);

  // Reset controls appear in toolbar & inspector when custom positions exist
  const htmlCustom = renderRetinuePanel({ retinue: norm.retinue, modeKey: "inquisition", D: { cmRetSel: movedId }, isGM: true });
  assert.match(htmlCustom, /data-pact="cm-ret-reset-pos"/);
  assert.match(htmlCustom, /data-pact="cm-ret-reset-one"/);
  assert.match(htmlCustom, /data-from="/);
  assert.match(htmlCustom, /data-to="/);

  // 5. Persistence & reset controller actions via mocked Foundry world settings
  const prevGame = globalThis.game;
  const prevUi = globalThis.ui;
  let savedProt = normalizeProtectorateState({ campaign: norm });
  try {
    globalThis.game = {
      user: { isGM: true },
      settings: {
        get: () => savedProt,
        set: async (_ns, _k, v) => { savedProt = v; }
      }
    };
    globalThis.ui = { notifications: { info: () => {}, warn: () => {} } };

    let renders = 0;
    await saveRetinueMemberPosition(movedId, 210, 420, () => { renders++; });
    assert.equal(savedProt.campaign.retinue.members[1].posX, 210);
    assert.equal(savedProt.campaign.retinue.members[1].posY, 420);
    assert.equal(renders, 1);

    await handleCampaignAction("cm-ret-reset-one", { dataset: { id: movedId } }, {}, { render: () => { renders++; } });
    assert.equal(savedProt.campaign.retinue.members[1].posX, null);
    assert.equal(savedProt.campaign.retinue.members[1].posY, null);

    await saveRetinueMemberPosition(movedId, 160, 260, () => {});
    await saveRetinueMemberPosition(norm.retinue.members[0].id, 310, 290, () => {});
    await handleCampaignAction("cm-ret-reset-pos", { dataset: {} }, {}, { render: () => {} });
    assert.ok(savedProt.campaign.retinue.members.every(m => m.posX === null && m.posY === null));
  } finally {
    globalThis.game = prevGame;
    globalThis.ui = prevUi;
  }
});

test("wireRetinueRadialDrag moves medallion & SVG spokes live, suppresses post-drag click, supports Shift-snap, Escape cancel & arrow keys", async () => {
  const makeTarget = () => {
    const map = new Map();
    return {
      addEventListener(type, fn, cap = false) {
        const k = `${type}:${Boolean(cap)}`;
        if (!map.has(k)) map.set(k, []);
        map.get(k).push(fn);
      },
      removeEventListener(type, fn, cap = false) {
        const k = `${type}:${Boolean(cap)}`;
        const arr = map.get(k);
        if (arr) map.set(k, arr.filter(x => x !== fn));
      },
      emit(type, ev = {}, cap = false) {
        const arr = [...(map.get(`${type}:${Boolean(cap)}`) || [])];
        for (const fn of arr) fn(ev);
      }
    };
  };

  const doc = makeTarget();
  const win = makeTarget();
  doc.defaultView = win;

  const makeClassList = () => {
    const s = new Set();
    return { add: (...a) => a.forEach(x => s.add(x)), remove: (...a) => a.forEach(x => s.delete(x)), has: (x) => s.has(x) };
  };

  const spoke = {
    dataset: { from: "c", to: "m1" },
    attrs: { x1: "300", y1: "300", x2: "442", y2: "300" },
    setAttribute(k, v) { this.attrs[k] = v; }
  };
  const node = {
    dataset: { id: "m1", name: "Ганс Кайзер", rx: "442", ry: "300" },
    style: { left: "73.7%", top: "50%" },
    classList: makeClassList(),
    closest(sel) { return sel.includes("cm-rad-node") ? this : null; }
  };
  const live = { textContent: "" };
  const stage = Object.assign(makeTarget(), {
    ownerDocument: doc,
    dataset: { rInner: "142", rOuter: "218", canDrag: "1" },
    classList: makeClassList(),
    contains: (el) => el === node,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 600, height: 600 }),
    querySelector: (sel) => sel === ".cm-rad-live" ? live : null,
    querySelectorAll: (sel) => sel === ".cm-rad-spoke" ? [spoke] : []
  });
  const container = {
    dataset: {},
    querySelectorAll: (sel) => sel.includes("cm-rad-stage") ? [stage] : []
  };

  const commits = [];
  wireRetinueRadialDrag(container, { isGM: true, onMoveCommit: (id, x, y) => commits.push({ id, x, y }) });

  // 1. Drag m1 by (+40, -60) -> (482, 240); spoke updates live & click immediately after is suppressed
  stage.emit("pointerdown", { button: 0, pointerId: 1, clientX: 442, clientY: 300, target: node });
  doc.emit("pointermove", { pointerId: 1, clientX: 482, clientY: 240, shiftKey: false });
  assert.equal(node.classList.has("is-dragging"), true);
  assert.equal(node.dataset.rx, "482");
  assert.equal(node.dataset.ry, "240");
  assert.equal(spoke.attrs.x2, "482");
  assert.equal(spoke.attrs.y2, "240");

  doc.emit("pointerup", { pointerId: 1 });
  assert.equal(node.classList.has("is-dragging"), false);
  assert.equal(commits.length, 1);
  assert.deepEqual(commits[0], { id: "m1", x: 482, y: 240 });

  let stopped = false;
  stage.emit("click", { preventDefault() {}, stopPropagation() { stopped = true; } }, true);
  assert.equal(stopped, true, "Immediate post-drag synthetic click must be suppressed");

  // 2. Escape mid-drag reverts node and spoke cleanly without committing
  stage.emit("pointerdown", { button: 0, pointerId: 2, clientX: 482, clientY: 240, target: node });
  doc.emit("pointermove", { pointerId: 2, clientX: 400, clientY: 200, shiftKey: false });
  assert.equal(node.dataset.rx, "400");
  win.emit("keydown", { key: "Escape", preventDefault() {}, stopPropagation() {} });
  assert.equal(node.dataset.rx, "482");
  assert.equal(node.dataset.ry, "240");
  assert.equal(spoke.attrs.x2, "482");
  assert.equal(commits.length, 1, "Cancelled drag must not commit");

  // 3. Keyboard arrow key nudges by 12 units and commits cleanly
  stage.emit("keydown", { key: "ArrowLeft", shiftKey: false, altKey: false, target: node, preventDefault() {} });
  assert.equal(node.dataset.rx, "470");
  assert.equal(spoke.attrs.x2, "470");
  await new Promise(r => setTimeout(r, 280));
  assert.equal(commits.length, 2);
  assert.deepEqual(commits[1], { id: "m1", x: 470, y: 240 });
});
