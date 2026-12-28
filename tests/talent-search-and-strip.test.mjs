import test from "node:test";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { deadMightContext, DEAD_MIGHT_ABILITIES, PAIN_ABILITIES } from "../module/apps/infamy-points.mjs";
import { freeTalentPoolOptions } from "../module/apps/chargen/constants.mjs";
import { classifyTalentAvailability } from "../module/sheets/character/picker-abilities.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("Dead Might & Pain strips: gauge for max>10, single-row pips for max<=10, monochrome glyphs", () => {
  const big = deadMightContext({ system: { deadMight: { value: 17, max: 51 }, conditions: {} } });
  assert.equal(big.useGauge, true);
  assert.equal(big.ipPct, 33);
  assert.equal(big.title, "МЁРТВОЕ МОГУЩЕСТВО");
  assert.ok(big.titleSub.includes("Cor"));
  assert.ok(big.ipAbilities.find(a => a.key === "soulForce")?.isGain === true);

  const small = deadMightContext({ system: { deadMight: { value: 3, max: 6 }, conditions: {} } });
  assert.equal(small.useGauge, false);
  assert.equal(small.ipPips.length, 6);

  for (const a of [...DEAD_MIGHT_ABILITIES, ...PAIN_ABILITIES]) {
    assert.equal(/[\u{1F300}-\u{1FAFF}⚡]/u.test(a.icon), false, `no color emoji icon on ${a.key}: ${a.icon}`);
  }
});

test("Talent & Library picker CSS: .pick-row.pick-hidden overrides cog-libraries display:block", () => {
  const libCss = fs.readFileSync(path.join(ROOT, "styles/cog/cog-libraries.css"), "utf8");
  assert.match(libCss, /\.pick-row\.pick-hidden[\s\S]{0,300}display:\s*none\s*!important/i);
  assert.match(libCss, /\.pick-row\[hidden\][\s\S]{0,300}display:\s*none\s*!important/i);

  const relCss = fs.readFileSync(path.join(ROOT, "styles/cog/cog-sheet-reliquary.css"), "utf8");
  assert.match(relCss, /\.dp-ip-pips[\s\S]{0,200}flex-wrap:\s*nowrap\s*!important/i);
  assert.match(relCss, /\.dp-ip-pips[\s\S]{0,200}max-width:\s*none\s*!important/i);
});

test("Talent search: ё/е normalization and Russian aptitudes indexed", () => {
  const pickerSrc = fs.readFileSync(path.join(ROOT, "module/sheets/character/picker-abilities.mjs"), "utf8");
  assert.match(pickerSrc, /replace\(\/ё\/g,\s*"е"\)/);
  assert.match(pickerSrc, /APTITUDES\[a\]/);
  assert.match(pickerSrc, /type="search" class="pick-search"/);

  const condSrc = fs.readFileSync(path.join(ROOT, "module/sheets/character/listeners/conditions.mjs"), "utf8");
  assert.match(condSrc, /replace\(\/ё\/g,\s*"е"\)/);
  assert.match(condSrc, /words\.every/);

  const opts = freeTalentPoolOptions(1, { raceKey: "human" });
  assert.ok(opts.length > 0);
  assert.ok(opts.every(o => !o.search.includes("ё")), "freeTalentPoolOptions normalizes ё -> е");
});

test("Talent picker defaults to reachable (ready + almost) and classifies near-available requirements accurately", () => {
  const pickerSrc = fs.readFileSync(path.join(ROOT, "module/sheets/character/picker-abilities.mjs"), "utf8");
  assert.match(pickerSrc, /const defaultAvail = kind === "talent" \? "reachable" : ""/);
  assert.match(pickerSrc, /<option value="reachable" selected>Доступные и почти/);

  assert.equal(classifyTalentAvailability([]), "ready");
  assert.equal(classifyTalentAvailability([{ text: "WS 35", ok: true, have: "44" }]), "ready");
  assert.equal(classifyTalentAvailability([{ text: "WS 40", ok: false, have: "32" }]), "almost", "char gap <= 10 is almost");
  assert.equal(classifyTalentAvailability([{ text: "WS 50", ok: false, have: "32" }]), "locked", "char gap > 10 is locked");
  assert.equal(classifyTalentAvailability([{ text: "WS 40", ok: false, have: "35" }, { text: "S 40", ok: false, have: "33" }]), "almost", "two close chars are almost");
  assert.equal(classifyTalentAvailability([{ text: "Parry", ok: false, have: "нет" }]), "almost", "1 missing +0 skill is almost");
  assert.equal(classifyTalentAvailability([{ text: "Scholastic Lore (Judgement)+20", ok: false, have: "нет" }]), "locked", "+20 from untrained is 3 ranks away -> locked");
  assert.equal(classifyTalentAvailability([{ text: "Scholastic Lore (Judgement)+20", ok: false, have: "+10" }]), "almost", "+10 -> +20 is 1 rank away -> almost");
  assert.equal(classifyTalentAvailability([{ text: "Элитный архетип: Каратель", ok: false, isElite: true, have: "нет" }]), "locked", "unowned elite is hard lock");
  assert.equal(classifyTalentAvailability([{ text: "PR 3", ok: false, have: "PR 0" }]), "locked", "non-psyker PR req is hard lock");
  assert.equal(classifyTalentAvailability([{ text: "PR 3", ok: false, have: "PR 2" }]), "almost", "psyker 1 PR away is almost");
});
