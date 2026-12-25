import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  XP_PLAN_FLAG,
  analyzeCharacterAdvancements,
  evaluateBuildPlan,
  evaluateTalentPrerequisites,
  purchaseAffordablePlanItems,
  readXpPlan,
  saveXpPlan
} from "../module/apps/xp-advisor.mjs";
import {
  RULE_ENRICHER_PATTERN,
  buildRuleEnricherHtml,
  executeDamageTag,
  parseCheckTag,
  parseDamageTag,
  parseGroupSaveTag,
  parseRuleTag,
  parseTemplateTag
} from "../module/apps/rule-enrichers.mjs";
import {
  parseEnricherTag,
  registerGmConsoleEnrichers
} from "../module/apps/gm-console/enrichers.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function makeTestActor(overrides = {}) {
  const baseChars = {
    ws:  { base: 40, improvement: "none", total: 40, bonus: 4, supernatural: 0, cost: 0 },
    bs:  { base: 35, improvement: "none", total: 35, bonus: 3, supernatural: 0, cost: 0 },
    s:   { base: 35, improvement: "none", total: 35, bonus: 3, supernatural: 0, cost: 0 },
    t:   { base: 35, improvement: "none", total: 35, bonus: 3, supernatural: 0, cost: 0 },
    ag:  { base: 45, improvement: "simple", total: 50, bonus: 5, supernatural: 0, cost: 100 },
    int: { base: 35, improvement: "none", total: 35, bonus: 3, supernatural: 0, cost: 0 },
    per: { base: 40, improvement: "none", total: 40, bonus: 4, supernatural: 0, cost: 0 },
    wp:  { base: 35, improvement: "none", total: 35, bonus: 3, supernatural: 0, cost: 0 },
    fel: { base: 30, improvement: "none", total: 30, bonus: 3, supernatural: 0, cost: 0 },
    inf: { base: 25, improvement: "none", total: 25, bonus: 2, supernatural: 0, cost: 0 }
  };
  const actor = {
    id: "act-1",
    uuid: "Actor.act-1",
    name: "Каликс Вейн",
    type: "character",
    isOwner: true,
    items: overrides.items || [],
    flags: { "warhammer-dbc": {} },
    system: {
      race: overrides.race ?? "human",
      subrace: overrides.subrace ?? "",
      alignment: overrides.alignment ?? "heretic",
      patronGod: overrides.patronGod ?? "undivided",
      isPsyker: Boolean(overrides.isPsyker),
      psyker: { rating: Number(overrides.psyRating) || 0 },
      aptitudes: overrides.aptitudes || ["ws", "offence", "ag", "finesse", "per", "fieldcraft", "defence", "s"],
      experience: {
        total: overrides.totalXP ?? 1000,
        spent: overrides.spentXP ?? 500,
        current: overrides.currentXP ?? 500
      },
      characteristics: { ...baseChars, ...(overrides.characteristics || {}) },
      skills: {
        dodge: { rank: "knows", total: 50, cost: 100 },
        awareness: { rank: "untrained", total: 20, cost: 0 },
        acrobatics: { rank: "trained", total: 60, cost: 300 },
        ...(overrides.skills || {})
      },
      groupSkills: overrides.groupSkills || {},
      eliteArchetypes: overrides.eliteArchetypes || [],
      insanity: { value: 0 },
      corruption: { value: 0 },
      wounds: { value: 14, max: 14, critical: 0 }
    },
    getFlag(ns, key) { return this.flags?.[ns]?.[key]; },
    async setFlag(ns, key, val) {
      this.flags[ns] = this.flags[ns] || {};
      this.flags[ns][key] = val;
    },
    async update(patch) {
      this._lastPatch = patch;
      for (const [k, v] of Object.entries(patch || {})) {
        const parts = k.split(".");
        let cur = this;
        for (let i = 0; i < parts.length - 1; i++) {
          if (!cur[parts[i]] || typeof cur[parts[i]] !== "object") cur[parts[i]] = {};
          cur = cur[parts[i]];
        }
        cur[parts[parts.length - 1]] = v;
      }
      return this;
    }
  };
  return actor;
}

/* -------------------------------------------------------------------------- */
/*  1. XP & Build Advisor — Analysis, Prerequisites, Elites                   */
/* -------------------------------------------------------------------------- */

test("analyzeCharacterAdvancements sorts chars/skills by ally->neutral->enemy and computes exact XP costs", () => {
  const actor = makeTestActor({ currentXP: 200 });
  const res = analyzeCharacterAdvancements(actor, { talentLimit: 0 });

  assert.equal(res.availableXP, 200);
  assert.equal(res.characteristics.length, 9);

  // WS (ws+offence) is ally at step 0 => 100 XP (affordable)
  const ws = res.characteristics.find(c => c.key === "ws");
  assert.equal(ws.aptCat, "ally");
  assert.equal(ws.nextImp, "simple");
  assert.equal(ws.xpCost, 100);
  assert.equal(ws.affordable, true);

  // Ag (ag+finesse) is ally at step 1 (simple -> average) => 250 XP (not affordable at 200 XP)
  const ag = res.characteristics.find(c => c.key === "ag");
  assert.equal(ag.aptCat, "ally");
  assert.equal(ag.nextImp, "average");
  assert.equal(ag.xpCost, 250);
  assert.equal(ag.affordable, false);

  // Fel (fel+social) has 0 matching aptitudes => enemy at step 0 => 500 XP
  const fel = res.characteristics.find(c => c.key === "fel");
  assert.equal(fel.aptCat, "enemy");
  assert.equal(fel.xpCost, 500);
  assert.equal(fel.affordable, false);

  // First characteristic must be ally + cheapest (100 XP)
  assert.equal(res.characteristics[0].aptCat, "ally");
  assert.equal(res.characteristics[0].xpCost, 100);

  // Skills: Awareness (per+fieldcraft, untrained -> knows) is ally => 100 XP, affordable!
  const aw = res.skills.find(s => s.key === "awareness");
  assert.equal(aw.aptCat, "ally");
  assert.equal(aw.nextRank, "knows");
  assert.equal(aw.xpCost, 100);
  assert.equal(aw.affordable, true);
  assert.equal(aw.nextTotal, aw.currentTotal + 20);

  // Dodge (ag+defence, knows -> trained) is ally => 200 XP, affordable!
  const dg = res.skills.find(s => s.key === "dodge");
  assert.equal(dg.aptCat, "ally");
  assert.equal(dg.nextRank, "trained");
  assert.equal(dg.xpCost, 200);
  assert.equal(dg.affordable, true);
  assert.equal(dg.nextTotal, dg.currentTotal + 10);

  // Enemy skill (Commerce: int+social, 0 matches) => 300 XP at rank 0
  const com = res.skills.find(s => s.key === "commerce");
  assert.equal(com.aptCat, "enemy");
  assert.equal(com.xpCost, 300);
  assert.equal(com.affordable, false);

  // Sorting: ally skills precede enemy skills
  assert.ok(res.skills.indexOf(aw) < res.skills.indexOf(com));
});

test("evaluateTalentPrerequisites evaluates chars (WS/Ag), skills (Dodge +10 / RU), talents, psyker & race", () => {
  const actor = makeTestActor({
    items: [{ type: "talent", name: "Quick Draw / Быстрое Выхватывание" }]
  });

  // WS 40 + Ag 35 + Dodge +0 => all met (actor has WS 40, Ag 50, Dodge knows/+0)
  const rOk = evaluateTalentPrerequisites({ system: { requirement: "WS 40, Ag 35, Dodge +0, Quick Draw" } }, actor);
  assert.equal(rOk.met, true);
  assert.deepEqual(rOk.missing, []);

  // Dodge +10 fails (actor only has knows / +0), Int 45 fails (actor has 35)
  const rFail = evaluateTalentPrerequisites({ system: { requirement: "Int 45, Dodge +10, Missing Talent" } }, actor);
  assert.equal(rFail.met, false);
  assert.ok(rFail.missing.length >= 2);

  // Russian skill requirement («Уклонение +10») and psyker check
  const rPsy = evaluateTalentPrerequisites({ system: { requirement: "Уклонение +10, Псайкер" } }, actor);
  assert.equal(rPsy.met, false);
  assert.equal(rPsy.missing.length, 2);

  // Psyker actor satisfies Psyker + PR 2 + Race
  const psyActor = makeTestActor({ race: "astartes", isPsyker: true, psyRating: 3 });
  const rPsyOk = evaluateTalentPrerequisites({ system: { requirement: "Psyker, PR 2, Астартес" } }, psyActor);
  assert.equal(rPsyOk.met, true);
  assert.equal(rPsyOk.missing.length, 0);

  // Already-owned talent is excluded from analyzeCharacterAdvancements().talents
  const analysis = analyzeCharacterAdvancements(actor, { talentLimit: 0 });
  assert.ok(!analysis.talents.some(t => t.key === "quick draw"), "Owned talent must be excluded");
  // Quick Store requires A 50 + Quick Draw -> both met for actor!
  const qs = analysis.talents.find(t => t.key === "quick store");
  assert.ok(qs, "Quick Store should be in catalog");
  assert.equal(qs.met, true);
});

test("analyzeCharacterAdvancements builds Elite Archetype Roadmap sorted closest-to-unlock", () => {
  const actor = makeTestActor({
    race: "drukhari",
    currentXP: 4000,
    characteristics: {
      ws: { base: 55, improvement: "simple", total: 55, bonus: 5, cost: 0 },
      ag: { base: 65, improvement: "average", total: 65, bonus: 6, cost: 0 },
      per: { base: 55, improvement: "simple", total: 55, bonus: 5, cost: 0 }
    },
    skills: {
      awareness: { rank: "veteran", total: 75, cost: 0 },
      survival: { rank: "veteran", total: 75, cost: 0 }
    }
  });
  const res = analyzeCharacterAdvancements(actor);
  assert.ok(res.elites.length > 0, "Expected compatible Drukhari elites");

  // Укротитель requires P 50, A 40, Awareness+20, Survival+20, 2000 xp -> 100% met!
  const tamer = res.elites.find(e => e.name === "Укротитель");
  assert.ok(tamer, "Укротитель should be listed for Drukhari");
  assert.equal(tamer.met, true);
  assert.equal(tamer.missingCount, 0);
  assert.equal(tamer.progressPct, 100);
  assert.equal(tamer.xpCost, 2000);

  // Ready elites must sort before elites with missing requirements
  const firstUnmetIdx = res.elites.findIndex(e => !e.met);
  const tamerIdx = res.elites.indexOf(tamer);
  if (firstUnmetIdx >= 0) assert.ok(tamerIdx < firstUnmetIdx);
});

/* -------------------------------------------------------------------------- */
/*  2. Shopping Cart Evaluator, Flag Persistence & 1-Click Purchase           */
/* -------------------------------------------------------------------------- */

test("evaluateBuildPlan computes totals, deficit, multi-step stat & cascading skill previews", () => {
  const actor = makeTestActor({ currentXP: 400 });
  const plan = evaluateBuildPlan(actor, [
    { kind: "char", key: "ws", label: "WS +5", xpCost: 100, targetStep: "simple" },
    { kind: "char", key: "ws", label: "WS +10", xpCost: 250, targetStep: "average" },
    { kind: "skill", key: "awareness", label: "Бдительность +0", xpCost: 100, targetStep: "knows" },
    { kind: "talent", key: "leap up", label: "Вскочить", xpCost: 150 }
  ]);

  assert.equal(plan.availableXP, 400);
  assert.equal(plan.totalCost, 600);
  assert.equal(plan.remainingXP, 0);
  assert.equal(plan.deficit, 200);
  assert.equal(plan.affordable, false);
  assert.equal(plan.buyableCount, 2); // WS +5 (100) + WS +10 (250) = 350 <= 400; Awareness pushes to 450 > 400

  // WS preview: 40 -> 50 (+10), bonus 4 -> 5
  assert.equal(plan.projectedStats.chars.ws.before, 40);
  assert.equal(plan.projectedStats.chars.ws.after, 50);
  assert.equal(plan.projectedStats.chars.ws.delta, 10);
  assert.equal(plan.projectedStats.chars.ws.afterBonus, 5);

  // Parry uses WS -> cascading +10 preview!
  assert.equal(plan.projectedStats.skills.parry.delta, 10);
  // Awareness jumps from untrained (-20) to knows (+0) => +20
  assert.equal(plan.projectedStats.skills.awareness.delta, 20);
  assert.deepEqual(plan.projectedStats.talents, ["Вскочить"]);
});

test("xpPlan persists in actor.flags without mutating actor.system; purchaseAffordablePlanItems enforces ownership", async () => {
  const actor = makeTestActor({ currentXP: 250 });
  const saved = await saveXpPlan(actor, [
    { kind: "char", key: "ws", label: "WS +5", xpCost: 100, targetStep: "simple" },
    { kind: "skill", key: "awareness", label: "Бдительность +0", xpCost: 100, targetStep: "knows" },
    { kind: "char", key: "fel", label: "Fel +5", xpCost: 500, targetStep: "simple" }
  ]);
  assert.equal(saved, true);
  assert.equal(readXpPlan(actor).length, 3);
  assert.equal(actor.system.xpPlan, undefined, "xpPlan must live in flags, not actor.system");

  // Non-owner cannot purchase
  const prevGame = globalThis.game;
  globalThis.game = { user: { isGM: false } };
  try {
    const foreign = makeTestActor({ currentXP: 500 });
    foreign.isOwner = false;
    const denied = await purchaseAffordablePlanItems(foreign, readXpPlan(actor));
    assert.equal(denied.blocked, true);
    assert.equal(denied.purchased.length, 0);
  } finally {
    globalThis.game = prevGame;
  }

  // Owner buys affordable char + skill (100 + 100 = 200 <= 250), leaves unaffordable Fel (500)
  const buy = await purchaseAffordablePlanItems(actor);
  assert.equal(buy.blocked, false);
  assert.equal(buy.purchased.length, 2);
  assert.equal(buy.spentXp, 200);
  assert.equal(actor.system.characteristics.ws.improvement, "simple");
  assert.equal(actor.system.characteristics.ws.cost, 100);
  assert.equal(actor.system.skills.awareness.rank, "knows");
  assert.equal(actor.system.skills.awareness.cost, 100);
  assert.equal(actor.flags["warhammer-dbc"][XP_PLAN_FLAG].length, 1);
  assert.equal(actor.flags["warhammer-dbc"][XP_PLAN_FLAG][0].key, "fel");
});

/* -------------------------------------------------------------------------- */
/*  3. Clickable @Tag[...] Rule Enrichers & Extended [[/...]] Commands        */
/* -------------------------------------------------------------------------- */

test("@Check[...] parses EN/RU characteristics, skills, signed modifiers, Unicode minus, and custom labels", () => {
  const c1 = parseCheckTag("wp-20");
  assert.equal(c1.targetKind, "char");
  assert.equal(c1.charKey, "wp");
  assert.equal(c1.mod, -20);

  const c2 = parseCheckTag("awareness+10|Обнаружить засаду");
  assert.equal(c2.targetKind, "skill");
  assert.equal(c2.skillKey, "awareness");
  assert.equal(c2.mod, 10);
  assert.equal(c2.label, "Обнаружить засаду");

  const c3 = parseCheckTag("t-10");
  assert.equal(c3.charKey, "t");
  assert.equal(c3.mod, -10);

  const c4 = parseCheckTag("dodge+0");
  assert.equal(c4.skillKey, "dodge");
  assert.equal(c4.mod, 0);

  const c5 = parseCheckTag("ws+20|Удар");
  assert.equal(c5.charKey, "ws");
  assert.equal(c5.mod, 20);
  assert.equal(c5.label, "Удар");

  // Russian characteristics & skills
  assert.equal(parseCheckTag("ББ+10").charKey, "ws");
  assert.equal(parseCheckTag("ДБ-10").charKey, "bs");
  assert.equal(parseCheckTag("С+0").charKey, "s");
  assert.equal(parseCheckTag("Стойк-10").charKey, "t");
  assert.equal(parseCheckTag("Л+15").charKey, "ag");
  assert.equal(parseCheckTag("И-20").charKey, "int");
  assert.equal(parseCheckTag("В+5").charKey, "per");
  assert.equal(parseCheckTag("СВ−20").charKey, "wp");
  assert.equal(parseCheckTag("СВ−20").mod, -20);
  assert.equal(parseCheckTag("Об+10").charKey, "fel");
  assert.equal(parseCheckTag("Бдительность +10").skillKey, "awareness");
  assert.equal(parseCheckTag("Ловкость рук -10").skillKey, "sleightOfHand");
  assert.equal(parseCheckTag("tech-use-15").skillKey, "techUse");
  assert.equal(parseCheckTag("tech-use-15").mod, -15);
  assert.equal(parseCheckTag("unknownstat+10"), null);
});

test("@Damage[...] parses I/R/E/X, Pen N / pen=N / Прб N, loc=..., rejects unsafe formulas, gates execution", async () => {
  const d1 = parseDamageTag("2d10+4 E Pen 6|Плазменный разряд");
  assert.equal(d1.formula, "2d10+4");
  assert.equal(d1.damageType, "energy");
  assert.equal(d1.damageCode, "E");
  assert.equal(d1.penetration, 6);
  assert.equal(d1.hitLocation, "Торс");
  assert.equal(d1.label, "Плазменный разряд");

  const d2 = parseDamageTag("1d10+3 I Pen 2 loc=Голова");
  assert.equal(d2.formula, "1d10+3");
  assert.equal(d2.damageType, "impact");
  assert.equal(d2.penetration, 2);
  assert.equal(d2.hitLocation, "Голова");

  const d3 = parseDamageTag("3d10 X pen=4");
  assert.equal(d3.formula, "3d10");
  assert.equal(d3.damageType, "blast");
  assert.equal(d3.penetration, 4);

  const d4 = parseDamageTag("2d10+2 R Прб 5 loc=\"Левая рука\"");
  assert.equal(d4.damageType, "rending");
  assert.equal(d4.penetration, 5);
  assert.equal(d4.hitLocation, "Левая рука");

  assert.equal(parseDamageTag("1d10 Explosive Pen 3").damageType, "blast");
  assert.equal(parseDamageTag("alert(1) E Pen 2"), null);

  // Execution respects owner/GM gating
  const prevCanvas = globalThis.canvas;
  const prevGame = globalThis.game;
  const applied = [];
  try {
    const ownedTok = { actor: makeTestActor(), uuid: "Token.1" };
    const foreignTok = { actor: { ...makeTestActor(), isOwner: false }, uuid: "Token.2" };
    globalThis.game = { user: { isGM: false, targets: new Set([foreignTok]) } };
    globalThis.canvas = { tokens: { controlled: [ownedTok, foreignTok] } };

    const res = await executeDamageTag(d1, {
      rollFn: async () => 18,
      applyFn: async (act, data) => applied.push({ name: act.name, ...data })
    });
    assert.equal(res.total, 18);
    assert.equal(res.count, 1, "Non-owner token must be skipped for player");
    assert.equal(applied[0].penetration, 6);
    assert.equal(applied[0].damageType, "energy");
  } finally {
    globalThis.canvas = prevCanvas;
    globalThis.game = prevGame;
  }
});

test("@Template[...] and @GroupSave[...] build exact specs and handle RU/EN aliases", () => {
  const t1 = parseTemplateTag("blast 4|Осколочная");
  assert.equal(t1.spec.kind, "blast");
  assert.equal(t1.spec.shapeType, "circle");
  assert.equal(t1.spec.radiusMeters, 4);
  assert.equal(t1.label, "Осколочная");

  const t2 = parseTemplateTag("spray 30|Огнемёт");
  assert.equal(t2.spec.shapeType, "cone");
  assert.equal(t2.spec.lengthMeters, 30);

  const t3 = parseTemplateTag("flame 20");
  assert.equal(t3.spec.kind, "flame");
  assert.equal(t3.spec.flame, true);
  assert.equal(t3.spec.lengthMeters, 20);

  const t4 = parseTemplateTag("psychic 5|Варп-волна");
  assert.equal(t4.spec.kind, "psychic_blast");
  assert.equal(t4.spec.radiusMeters, 5);

  assert.equal(parseTemplateTag("взрыв 6").spec.radiusMeters, 6);
  assert.equal(parseTemplateTag("invalid_tpl 4"), null);

  const g1 = parseGroupSaveTag("fear -10");
  assert.equal(g1.presetKey, "fear");
  assert.equal(g1.mod, -10);

  const g2 = parseGroupSaveTag("pinning -20|Шквал огня");
  assert.equal(g2.presetKey, "pinning");
  assert.equal(g2.mod, -20);
  assert.equal(g2.title, "Шквал огня");

  const g3 = parseGroupSaveTag("dodge_blast 0");
  assert.equal(g3.presetKey, "dodge_blast");
  assert.equal(g3.mod, 0);

  const g4 = parseGroupSaveTag("poison -10");
  assert.equal(g4.presetKey, "poison");
  assert.equal(g4.mod, -10);

  // Default preset mod & Russian aliases
  assert.equal(parseGroupSaveTag("pinning").mod, -20);
  assert.equal(parseGroupSaveTag("страх -15").presetKey, "fear");
  assert.equal(parseGroupSaveTag("unknown_preset 0"), null);

  // Pattern matches all 4 tags in a single prose block
  const sample = "Бросьте @Check[wp-20], получите @Damage[2d10+4 E Pen 6|Плазма], зона @Template[blast 4] и @GroupSave[fear -10].";
  const found = [...sample.matchAll(RULE_ENRICHER_PATTERN)].map(m => parseRuleTag(m[1], m[2]));
  assert.equal(found.length, 4);
  assert.deepEqual(found.map(x => x.kind), ["check", "damage", "template", "groupsave"]);
});

test("XSS escaping on rule enricher HTML and extended [[/...]] commands in gm-console/enrichers.mjs", () => {
  const xssParsed = parseCheckTag('wp-10|<img src=x onerror="alert(1)"> & "test"');
  const html = buildRuleEnricherHtml(xssParsed);
  assert.ok(!html.includes("<img"), "Must escape raw HTML tags");
  assert.ok(!html.includes('onerror="alert'), "Must escape attribute breakout");
  assert.ok(html.includes("&lt;img"));
  assert.ok(html.includes("&quot;test&quot;"));

  // Extended [[/...]] tags
  for (const [cmd, expected] of [
    ["template", "template"], ["шаблон", "template"],
    ["groupsave", "groupsave"], ["спасбросок", "groupsave"],
    ["swarm", "swarm"], ["залп", "swarm"],
    ["squad", "squad"], ["отряд", "squad"]
  ]) {
    const p = parseEnricherTag(cmd, "blast 4");
    assert.ok(p, `Expected [[/${cmd}]] to parse`);
    assert.equal(p.cmd, expected);
  }
  assert.equal(parseEnricherTag("squad", "").gmOnly, false);

  // Registration hooks both [[/...]] and @Tag[...] into CONFIG.TextEditor.enrichers
  const prevConfig = globalThis.CONFIG;
  globalThis.CONFIG = { TextEditor: { enrichers: [] } };
  try {
    registerGmConsoleEnrichers();
    assert.ok(globalThis.CONFIG.TextEditor.enrichers.length >= 2, "Must register both [[/...]] and @Tag[...] enrichers");
  } finally {
    globalThis.CONFIG = prevConfig;
  }
});

/* -------------------------------------------------------------------------- */
/*  4. Architectural Constraints & Hygiene                                    */
/* -------------------------------------------------------------------------- */

test("Architectural constraints: line limits, HBS < 260 LOC, zero raw {{{...}}}, zero Cyrillic \\b/\\w, no white CSS bg", () => {
  const limits = [
    ["module/apps/xp-advisor.mjs", 700],
    ["module/apps/rule-enrichers.mjs", 450],
    ["module/apps/gm-console/enrichers.mjs", 450]
  ];
  for (const [rel, maxLines] of limits) {
    const src = fs.readFileSync(path.join(root, rel), "utf8");
    const lines = src.split(/\r?\n/).length;
    assert.ok(lines <= maxLines, `${rel} has ${lines} lines (max ${maxLines})`);

    // Zero Cyrillic regexes with \b or \w
    const regexes = src.match(/\/(?:\\.|[^/\\\r\n])+\/[gimsuvy]*/g) || [];
    for (const rx of regexes) {
      if (/[\u0400-\u04FF]/.test(rx)) {
        assert.ok(!/\\[bwBW]/.test(rx), `Cyrillic regex with \\b/\\w in ${rel}: ${rx}`);
      }
    }
  }

  const hbs = fs.readFileSync(path.join(root, "templates/apps/xp-advisor.hbs"), "utf8");
  const hbsLines = hbs.split(/\r?\n/).length;
  assert.ok(hbsLines < 260, `templates/apps/xp-advisor.hbs has ${hbsLines} lines (must be < 260)`);
  assert.ok(!/\{\{\{/.test(hbs), "templates/apps/xp-advisor.hbs must contain zero raw {{{...}}}");

  const css = fs.readFileSync(path.join(root, "styles/ui/xp-advisor.css"), "utf8");
  assert.ok(!/background(?:-color)?\s*:\s*(?:#fff\b|#ffffff\b|white\b)/i.test(css), "xp-advisor.css must have zero white backgrounds");
});
