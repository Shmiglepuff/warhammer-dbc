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
  computeStealthSummary, computeWarfrontSummary,
  getActiveCampaignMode, getActiveCampaignModeMeta
} from "../module/apps/campaign/state.mjs";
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
  assert.match(manifest.version, /^0\.8\.(?:3[5-9]|[4-9]\d)$/);
  assert.ok(manifest.download.endsWith(`/v${manifest.version}/warhammer-dbc.zip`));
  const rel = CHANGELOG_RELEASES.find(r => r.version === "0.8.35");
  assert.ok(rel, "v0.8.35 changelog entry must exist");
  assert.ok(rel.sections?.length >= 3);
});
