import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  SECRET_ROLL_PRESETS,
  buildPartyAuspexRow,
  evaluateSecretRoll,
  runSecretPartyRoll,
  PartyAuspexApp,
  openPartyAuspex
} from "../module/apps/party-auspex.mjs";

import {
  NPC_THREAT_TIERS,
  NPC_FACTIONS,
  NPC_ROLES,
  buildForgedNpcBlueprint,
  planNpcSpawnGrid,
  spawnForgedNpc,
  createForgedNpcActors,
  NpcForgeApp,
  openNpcForge
} from "../module/apps/npc-forge.mjs";

import { ACTOR_MODELS, ITEM_MODELS } from "../module/data/models.mjs";
import { CHARACTER_CHAR_KEYS, CHARACTER_SKILL_KEYS } from "../module/data/defaults/shared.mjs";
import { ARMOR_PROPERTIES, DAMAGE_TYPES, WEAPON_CLASSES, WEAPON_TYPES } from "../module/constants/items.mjs";
import { WEAPON_PROPERTIES } from "../module/constants/weapon-properties.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function makeTestPc(overrides = {}) {
  return {
    id: overrides.id || "pc-1",
    name: overrides.name || "Инквизитор Торн",
    type: "character",
    img: overrides.img || "icons/svg/mystery-man.svg",
    hasPlayerOwner: true,
    items: overrides.items || [],
    flags: overrides.flags || {},
    system: {
      wounds: { value: 9, max: 14, critical: 1 },
      fatigue: { value: 1, max: 7 },
      corruption: { value: 24 },
      insanity: { value: 12 },
      fate: { value: 2, max: 3 },
      encumbrance: { current: 20, max: 36 },
      characteristics: {
        ws: { total: 42, bonus: 4 },
        bs: { total: 46, bonus: 4 },
        s:  { total: 35, bonus: 3 },
        t:  { total: 40, bonus: 4 },
        ag: { total: 44, bonus: 4 },
        int:{ total: 48, bonus: 4 },
        per:{ total: 50, bonus: 5 },
        wp: { total: 45, bonus: 4 },
        fel:{ total: 40, bonus: 4 },
        inf:{ total: 35, bonus: 3 }
      },
      skills: {
        awareness:    { rank: "trained", total: 60 },
        scrutiny:     { rank: "knows",   total: 50 },
        psyniscience: { rank: "veteran", total: 70 },
        logic:        { rank: "trained", total: 58 },
        stealth:      { rank: "knows",   total: 44 },
        dodge:        { rank: "trained", total: 54 },
        parry:        { rank: "knows",   total: 42 },
        deceive:      { rank: "untrained", total: 20 }
      },
      absorption: {
        armorOnly: { head: 5, body: 7, leftArm: 5, rightArm: 5, leftLeg: 5, rightLeg: 5 }
      },
      conditions: {
        bleeding: true,
        bleedingLevel: 2,
        pinned: true,
        poisoned: false
      },
      ...(overrides.system || {})
    }
  };
}

// ── 1. GM Party Auspex & Secret Party Rolls ──────────────────────────────────

test("SECRET_ROLL_PRESETS exposes all 10 canonical GM secret checks", () => {
  const keys = Object.keys(SECRET_ROLL_PRESETS);
  assert.deepEqual(keys, [
    "awareness", "scrutiny", "psyniscience", "logic", "stealth",
    "dodge", "deceive", "wp", "per", "t"
  ]);
  for (const p of Object.values(SECRET_ROLL_PRESETS)) {
    assert.ok(p.label.length > 0);
    assert.ok(p.charKey.length > 0);
  }
});

test("buildPartyAuspexRow extracts full tactical snapshot including armor, skills, overload, and conditions", () => {
  const pc = makeTestPc({
    system: {
      encumbrance: { current: 55, max: 36 }
    }
  });
  const row = buildPartyAuspexRow(pc);
  assert.equal(row.actorId, "pc-1");
  assert.equal(row.name, "Инквизитор Торн");
  assert.equal(row.woundsCur, 9);
  assert.equal(row.woundsMax, 14);
  assert.equal(row.woundsPct, 64);
  assert.equal(row.crit, 1);
  assert.equal(row.fatigueCur, 1);
  assert.equal(row.fatigueMax, 7);
  assert.equal(row.corruption, 24);
  assert.equal(row.insanity, 12);
  assert.equal(row.fateCur, 2);
  assert.equal(row.fateMax, 3);
  assert.equal(row.bestAP, 7);
  assert.equal(row.bodyAP, 7);
  assert.equal(row.dodge, 54);
  assert.equal(row.parry, 42);
  assert.equal(row.awareness, 60);
  assert.equal(row.scrutiny, 50);
  assert.equal(row.psyniscience, 70);
  assert.equal(row.overloaded, true);
  assert.ok(row.conditions.includes("Кровотечение (2)"));
  assert.ok(row.conditions.includes("Подавление"));

  // Fallback armor resolution from equipped armor items when absorption is absent
  const rawActor = makeTestPc({
    items: [{
      type: "armor",
      name: "Панцирь",
      system: { equipped: true, stacks: false, head: 6, body: 8, leftArm: 5, rightArm: 5, leftLeg: 5, rightLeg: 5 }
    }],
    system: { absorption: null, armor: { head: 0, body: 0, leftArm: 0, rightArm: 0, leftLeg: 0, rightLeg: 0 } }
  });
  const row2 = buildPartyAuspexRow(rawActor);
  assert.equal(row2.bestAP, 8);
  assert.equal(row2.bodyAP, 8);
});

test("evaluateSecretRoll computes exact threshold with skill rank, fatigue penalty, mod, and testOpts", () => {
  // pc has awareness = 60, fatigue = 1 (-10 penalty on Per), mod = +10 => threshold = 60
  const pc = makeTestPc();
  const r1 = evaluateSecretRoll(pc, { presetKey: "awareness", mod: 10, rollTotal: 25 });
  assert.equal(r1.fatiguePen, -10);
  assert.equal(r1.threshold, 60);
  assert.equal(r1.success, true);
  assert.equal(r1.dos, 4); // floor((60 - 25)/10) + 1 = 4
  assert.equal(r1.dof, 0);

  // Toughness (t) is exempt from fatigue penalty in DoomBC
  const rT = evaluateSecretRoll(pc, { presetKey: "t", mod: -10, rollTotal: 45 });
  assert.equal(rT.fatiguePen, 0);
  assert.equal(rT.threshold, 30);
  assert.equal(rT.success, false);
  assert.equal(rT.dof, 2);

  // Unprepared skill (no precomputed total): char(50) + trained(+10) = 60, fatigue=0 => threshold 60
  const rawPc = {
    id: "pc-raw",
    name: "Новичок",
    system: {
      fatigue: { value: 0, max: 6 },
      characteristics: { per: { total: 50, bonus: 5 } },
      skills: { scrutiny: { rank: "trained" } },
      conditions: {}
    }
  };
  const rRaw = evaluateSecretRoll(rawPc, { presetKey: "scrutiny", mod: -10, rollTotal: 50 });
  assert.equal(rRaw.threshold, 50);
  assert.equal(rRaw.success, true);
  assert.equal(rRaw.dos, 1);

  // Poisoned reduces critFailAt to 86 for non-T checks (via testOpts)
  const poisonedPc = makeTestPc({ system: { fatigue: { value: 0, max: 7 }, conditions: { poisoned: true } } });
  const rPois = evaluateSecretRoll(poisonedPc, { presetKey: "awareness", mod: 40, rollTotal: 88 });
  assert.equal(rPois.critFail, true);
  assert.equal(rPois.success, false);
});

test("runSecretPartyRoll sorts passed first by DoS desc, posts strictly GM-only whisper, and escapes XSS", async () => {
  const prevChat = globalThis.ChatMessage;
  const prevGame = globalThis.game;
  const posted = [];

  globalThis.game = {
    user: { id: "gm-1", isGM: true },
    users: [
      { id: "gm-1", isGM: true },
      { id: "gm-2", isGM: true },
      { id: "player-1", isGM: false }
    ]
  };
  globalThis.ChatMessage = {
    getWhisperRecipients: (role) => role === "GM" ? [{ id: "gm-1" }, { id: "gm-2" }] : [],
    create: async (payload) => { posted.push(payload); return payload; }
  };

  try {
    const a1 = makeTestPc({ id: "a1", name: "Снайпер", system: { fatigue: { value: 0, max: 7 } } });
    const a2 = makeTestPc({ id: "a2", name: '<img src=x onerror="alert(1)">', system: { fatigue: { value: 0, max: 7 } } });
    const a3 = makeTestPc({ id: "a3", name: "Штурмовик", system: { fatigue: { value: 0, max: 7 } } });

    const fixedRolls = [38, 12, 85]; // a1: 38/60 (+3 DoS), a2: 12/60 (+5 DoS), a3: 85/60 (fail)
    const res = await runSecretPartyRoll({
      actors: [a1, a2, a3],
      presetKey: "awareness",
      mod: 0,
      note: '<script>evil()</script>Засада',
      rollFn: (_actor, idx) => fixedRolls[idx],
      postChat: true
    });

    assert.equal(res.total, 3);
    assert.equal(res.passed.length, 2);
    assert.equal(res.failed.length, 1);
    assert.equal(res.results[0].actorId, "a2"); // highest DoS (+5) first
    assert.equal(res.results[1].actorId, "a1"); // second DoS (+3)
    assert.equal(res.results[2].actorId, "a3"); // failed last

    assert.equal(posted.length, 1);
    const msg = posted[0];
    assert.deepEqual(msg.whisper, ["gm-1", "gm-2"]);
    assert.ok(!msg.whisper.includes("player-1"), "Secret GM roll must NEVER whisper players");
    assert.equal(msg.blind, false);
    assert.ok(msg.content.includes("🔒 Тайный бросок ГМа — Внимательность"));
    assert.ok(!msg.content.includes("<script>"), "GM note must be HTML-escaped");
    assert.ok(!msg.content.includes("<img src=x"), "Actor name must be HTML-escaped");
    assert.ok(msg.content.includes("&lt;script&gt;"));
    assert.ok(msg.content.includes("&lt;img src=x"));
  } finally {
    globalThis.ChatMessage = prevChat;
    globalThis.game = prevGame;
  }
});

test("runSecretPartyRoll falls back to [game.user.id] when getWhisperRecipients is unavailable", async () => {
  const prevChat = globalThis.ChatMessage;
  const prevGame = globalThis.game;
  const posted = [];
  globalThis.game = { user: { id: "solo-gm", isGM: true }, users: [] };
  globalThis.ChatMessage = { create: async (p) => { posted.push(p); return p; } };
  try {
    await runSecretPartyRoll({
      actors: [makeTestPc()],
      presetKey: "wp",
      rollFn: () => 20,
      postChat: true
    });
    assert.equal(posted.length, 1);
    assert.deepEqual(posted[0].whisper, ["solo-gm"]);
  } finally {
    globalThis.ChatMessage = prevChat;
    globalThis.game = prevGame;
  }
});

// ── 2. 15-Second NPC Threat Forge (ALL 4 tiers × 8 factions × 6 roles = 192) ─

test("NPC Threat Forge exposes 4 tiers, 8 factions, and 6 combat roles", () => {
  assert.deepEqual(Object.keys(NPC_THREAT_TIERS), ["trooper", "veteran", "elite", "boss"]);
  assert.deepEqual(Object.keys(NPC_FACTIONS), [
    "imperium_guard", "inquisition", "astartes", "cultists",
    "chaos_marines", "aeldari", "drukhari", "mechanicum"
  ]);
  assert.deepEqual(Object.keys(NPC_ROLES), [
    "gunner", "bruiser", "heavy", "psyker", "commander", "assassin"
  ]);
});

test("buildForgedNpcBlueprint produces 100% Foundry v14 TypeDataModel-valid blueprints across ALL 4×8×6=192 combos", () => {
  const tiers = Object.keys(NPC_THREAT_TIERS);
  const factions = Object.keys(NPC_FACTIONS);
  const roles = Object.keys(NPC_ROLES);
  const validArmorTypes = new Set(["simple", "flak", "carapace", "power", "aspect", "drukhari", "mesh", "terminator", "exosuit"]);
  let combos = 0;

  for (const tier of tiers) {
    for (const faction of factions) {
      for (const role of roles) {
        combos++;
        const bp = buildForgedNpcBlueprint({ tier, faction, role, count: 3, rng: () => 0.5 });
        const { actorData, items, summary } = bp;

        // Zero NaN anywhere in the generated object
        const json = JSON.stringify(bp);
        assert.ok(!json.includes("NaN"), `Found NaN in ${tier}/${faction}/${role}`);
        assert.equal(actorData.type, "character");
        assert.ok(actorData.name.length > 0);
        assert.equal(actorData.items, items);

        // Pass through Foundry v14 TypeDataModel cleanData without throwing
        const cleanedActorSys = ACTOR_MODELS.character.cleanData(structuredClone(actorData.system));
        assert.ok(cleanedActorSys.wounds.max >= 4, `Wounds too low on ${tier}/${faction}/${role}`);
        assert.equal(cleanedActorSys.wounds.value, cleanedActorSys.wounds.max);

        // All 10 characteristics valid finite positive numbers
        for (const ck of CHARACTER_CHAR_KEYS) {
          const ch = cleanedActorSys.characteristics[ck];
          assert.ok(Number.isFinite(ch.base) && ch.base >= 15 && ch.base <= 95, `Bad char ${ck} on ${tier}/${faction}/${role}`);
          assert.ok(Number.isFinite(ch.total) && ch.total === ch.base);
          assert.ok(Number.isFinite(ch.bonus) && ch.bonus >= 1);
        }
        // All 21 skills present with valid ranks
        for (const sk of CHARACTER_SKILL_KEYS) {
          assert.ok(cleanedActorSys.skills[sk], `Missing skill ${sk}`);
          assert.ok(Number.isFinite(cleanedActorSys.skills[sk].total));
        }

        // Validate every embedded item against ITEM_MODELS[item.type]
        const weapons = items.filter(i => i.type === "weapon");
        const armors = items.filter(i => i.type === "armor");
        const fields = items.filter(i => i.type === "forcefield");
        const talents = items.filter(i => i.type === "talent");
        const traits = items.filter(i => i.type === "trait");
        const powers = items.filter(i => i.type === "psychicPower");

        assert.ok(weapons.length >= 2, `Expected >=2 weapons for ${tier}/${faction}/${role}`);
        assert.equal(armors.length, 1, `Expected 1 armor for ${tier}/${faction}/${role}`);

        for (const item of items) {
          const model = ITEM_MODELS[item.type];
          assert.ok(model, `Unknown item type '${item.type}'`);
          const cleaned = model.cleanData(structuredClone(item.system));
          assert.ok(cleaned && typeof cleaned === "object");
        }

        for (const w of weapons) {
          assert.ok(w.system.damage && /^\d+d\d+/.test(w.system.damage), `Invalid weapon damage '${w.system.damage}'`);
          assert.ok(Number.isFinite(w.system.penetration) && w.system.penetration >= 0);
          assert.ok(DAMAGE_TYPES[w.system.damageType], `Unknown damageType '${w.system.damageType}'`);
          assert.ok(WEAPON_CLASSES[w.system.weaponClass], `Unknown weaponClass '${w.system.weaponClass}'`);
          assert.ok(WEAPON_TYPES[w.system.weaponType], `Unknown weaponType '${w.system.weaponType}'`);
          assert.ok(Number.isFinite(w.system.range) && w.system.range >= 0);
          assert.ok(Number.isFinite(w.system.rof_semi) && Number.isFinite(w.system.rof_full));
          assert.ok(Number.isFinite(w.system.magazineMax) && w.system.magazineCur === w.system.magazineMax);
          for (const wp of w.system.weaponProps) {
            assert.ok(WEAPON_PROPERTIES[wp.key], `Unknown weaponProp '${wp.key}' on ${w.name}`);
          }
        }

        const arm = armors[0].system;
        assert.ok(validArmorTypes.has(arm.armorType), `Invalid armorType '${arm.armorType}'`);
        for (const z of ["head", "body", "rightArm", "leftArm", "rightLeg", "leftLeg"]) {
          assert.ok(Number.isFinite(arm[z]) && arm[z] >= 2, `Low armor AP ${z} on ${tier}/${faction}/${role}`);
        }
        for (const apKey of arm.properties) {
          assert.ok(ARMOR_PROPERTIES[apKey], `Unknown armor property '${apKey}'`);
        }

        // Tier-specific checks: talents, force fields, fear
        if (tier === "trooper") {
          assert.ok(talents.length >= 1 && talents.length <= 2);
          assert.equal(fields.length, 0);
        } else if (tier === "veteran") {
          assert.ok(talents.length >= 2 && talents.length <= 3);
          assert.equal(fields.length, 0);
        } else if (tier === "elite") {
          assert.ok(talents.length >= 4 && talents.length <= 5);
          assert.equal(fields.length, 1);
          assert.ok(fields[0].system.ratingMax >= 25);
          assert.ok(traits.some(tr => tr.system.effects?.charBonusValue > 0), `Elite missing Unnatural trait (${faction}/${role})`);
        } else if (tier === "boss") {
          assert.ok(talents.length >= 6);
          assert.equal(fields.length, 1);
          assert.ok(fields[0].system.ratingMax >= 40);
          assert.ok(traits.some(tr => tr.system.effects?.fearRating > 0), `Boss missing Fear trait (${faction}/${role})`);
        }

        // Psyker role check
        if (role === "psyker") {
          assert.equal(cleanedActorSys.isPsyker, true);
          assert.ok(cleanedActorSys.psyker.rating >= 2);
          assert.ok(powers.length >= 2, `Psyker ${tier}/${faction} must have psychic powers`);
          assert.equal(summary.isPsyker, true);
          assert.equal(summary.psyRating, cleanedActorSys.psyker.rating);
        } else {
          assert.equal(cleanedActorSys.isPsyker, false);
          assert.equal(cleanedActorSys.psyker.rating, 0);
          assert.equal(powers.length, 0);
        }
      }
    }
  }
  assert.equal(combos, 192);

  // Monotonic tier scaling for same faction/role
  const t1 = buildForgedNpcBlueprint({ tier: "trooper", faction: "imperium_guard", role: "gunner", rng: () => 0.5 });
  const t2 = buildForgedNpcBlueprint({ tier: "veteran", faction: "imperium_guard", role: "gunner", rng: () => 0.5 });
  const t3 = buildForgedNpcBlueprint({ tier: "elite",   faction: "imperium_guard", role: "gunner", rng: () => 0.5 });
  const t4 = buildForgedNpcBlueprint({ tier: "boss",    faction: "imperium_guard", role: "gunner", rng: () => 0.5 });
  assert.ok(t1.summary.wounds < t2.summary.wounds && t2.summary.wounds < t3.summary.wounds && t3.summary.wounds < t4.summary.wounds);
});

test("planNpcSpawnGrid and spawnForgedNpc enforce GM gate and spawn numbered unlinked tokens in grid", async () => {
  const coords = planNpcSpawnGrid(4, { x: 1000, y: 1000 }, 100);
  assert.equal(coords.length, 4);
  const uniq = new Set(coords.map(c => `${c.x},${c.y}`));
  assert.equal(uniq.size, 4, "Grid coordinates must be distinct");

  const prevGame = globalThis.game;
  const prevActor = globalThis.Actor;
  const prevCanvas = globalThis.canvas;

  try {
    // Non-GM blocked
    globalThis.game = { user: { id: "p1", isGM: false } };
    const blocked = await spawnForgedNpc({ tier: "elite", faction: "astartes", role: "bruiser", count: 2, spawnOnScene: true });
    assert.equal(blocked.ok, false);
    assert.equal(blocked.reason, "gm-only");

    // GM creates actor + 3 numbered unlinked tokens
    const createdActors = [];
    const createdTokens = [];
    globalThis.game = { user: { id: "gm1", isGM: true } };
    globalThis.Actor = {
      create: async (data) => {
        const doc = { id: "npc-42", ...data };
        createdActors.push(doc);
        return doc;
      }
    };
    globalThis.canvas = {
      ready: true,
      grid: { size: 100 },
      stage: { pivot: { x: 1200, y: 800 } },
      dimensions: { sceneRect: { x: 0, y: 0, width: 2400, height: 1600 } },
      scene: {
        createEmbeddedDocuments: async (type, docs) => {
          assert.equal(type, "Token");
          createdTokens.push(...docs);
          return docs;
        }
      }
    };

    assert.equal(createForgedNpcActors, spawnForgedNpc);
    const res = await spawnForgedNpc({
      tier: "veteran", faction: "mechanicum", role: "gunner",
      customName: "Скитарий-Авангард", count: 3, spawnOnScene: true
    });
    assert.equal(res.ok, true);
    assert.equal(createdActors.length, 1);
    assert.equal(createdActors[0].name, "Скитарий-Авангард");
    assert.equal(createdTokens.length, 3);
    assert.deepEqual(createdTokens.map(t => t.name), [
      "Скитарий-Авангард #1", "Скитарий-Авангард #2", "Скитарий-Авангард #3"
    ]);
    assert.ok(createdTokens.every(t => t.actorLink === false && t.actorId === "npc-42"));
  } finally {
    globalThis.game = prevGame;
    globalThis.Actor = prevActor;
    globalThis.canvas = prevCanvas;
  }
});

// ── 3. Architectural, Line Limit, Reliquary & Security Checks ────────────────

test("Pillar 3B architectural constraints: line limits, HBS < 250 LOC, zero Cyrillic \\b/\\w, zero XSS, lazy CSS", () => {
  const auspexJs = fs.readFileSync(path.join(root, "module/apps/party-auspex.mjs"), "utf8");
  const forgeJs  = fs.readFileSync(path.join(root, "module/apps/npc-forge.mjs"), "utf8");
  const auspexHbs = fs.readFileSync(path.join(root, "templates/apps/party-auspex.hbs"), "utf8");
  const forgeHbs  = fs.readFileSync(path.join(root, "templates/apps/npc-forge.hbs"), "utf8");
  const auspexCss = fs.readFileSync(path.join(root, "styles/ui/party-auspex.css"), "utf8");
  const forgeCss  = fs.readFileSync(path.join(root, "styles/ui/npc-forge.css"), "utf8");

  const lineCount = (s) => s.split(/\r?\n/).length;
  assert.ok(lineCount(auspexJs) <= 550, `party-auspex.mjs exceeded 550 lines: ${lineCount(auspexJs)}`);
  assert.ok(lineCount(forgeJs) <= 650, `npc-forge.mjs exceeded 650 lines: ${lineCount(forgeJs)}`);
  assert.ok(lineCount(auspexHbs) < 250, `party-auspex.hbs must be < 250 LOC: ${lineCount(auspexHbs)}`);
  assert.ok(lineCount(forgeHbs) < 250, `npc-forge.hbs must be < 250 LOC: ${lineCount(forgeHbs)}`);

  // Zero triple-stache XSS in HBS
  assert.ok(!auspexHbs.includes("{{{"), "party-auspex.hbs must not contain triple-stache {{{");
  assert.ok(!forgeHbs.includes("{{{"), "npc-forge.hbs must not contain triple-stache {{{");

  // Lazy CSS and Reliquary chrome wired
  assert.match(auspexJs, /await\s+ensureStyle\s*\(\s*["']party-auspex["']\s*\)/);
  assert.match(forgeJs,  /await\s+ensureStyle\s*\(\s*["']npc-forge["']\s*\)/);
  assert.match(auspexJs, /decorateCogFrame\s*\(/);
  assert.match(forgeJs,  /decorateCogFrame\s*\(/);

  // Zero Cyrillic \b or \w regexes
  for (const [name, src] of [["party-auspex.mjs", auspexJs], ["npc-forge.mjs", forgeJs]]) {
    assert.ok(!/\\b[^/\n]*[а-яёА-ЯЁ]|[а-яёА-ЯЁ][^/\n]*\\b/.test(src), `${name} must not use \\b with Cyrillic`);
    assert.ok(!/\\w[^/\n]*[а-яёА-ЯЁ]|[а-яёА-ЯЁ][^/\n]*\\w/.test(src), `${name} must not use \\w with Cyrillic`);
  }

  // Zero white backgrounds in Reliquary CSS
  for (const [name, css] of [["party-auspex.css", auspexCss], ["npc-forge.css", forgeCss]]) {
    assert.ok(!/background(?:-color)?\s*:\s*(?:#fff(?:fff)?\b|white\b|rgb\(\s*255\s*,\s*255\s*,\s*255\s*\))/i.test(css),
      `${name} must not use white backgrounds`);
  }

  // Exported App classes & launchers exist
  assert.equal(typeof PartyAuspexApp, "function");
  assert.equal(typeof openPartyAuspex, "function");
  assert.equal(typeof NpcForgeApp, "function");
  assert.equal(typeof openNpcForge, "function");
});
