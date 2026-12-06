import test from "node:test";
import assert from "node:assert/strict";
import {
  CHAR_COST, SKILL_COST, TALENT_COST,
  charAptitudeSet, talentApts, aptitudeCat,
  charCostXP, skillCostXP, talentCostXP, specialTalentCostXP
} from "../module/constants/advancement.mjs";

test("charAptitudeSet всегда включает general и нормализует список", () => {
  const set = charAptitudeSet(["ws", "offence", ""]);
  assert.equal(set.has("general"), true);
  assert.equal(set.has("ws"), true);
  assert.equal(set.has("offence"), true);
});

test("talentApts даёт ['general'] для пустых склонностей", () => {
  assert.deepEqual(talentApts([]), ["general"]);
  assert.deepEqual(talentApts(["finesse", "finesse"]), ["finesse"]);
});

test("aptitudeCat определяет ally (2+), neutral (1) и enemy (0)", () => {
  const charApts = ["ws", "offence", "finesse"];
  assert.equal(aptitudeCat(charApts, ["ws", "offence"]), "ally");
  assert.equal(aptitudeCat(charApts, ["ws", "defence"]), "neutral");
  assert.equal(aptitudeCat(charApts, ["psyker", "knowledge"]), "enemy");
  assert.equal(aptitudeCat([], []), "neutral"); // обе содержат general
});

test("charCostXP / skillCostXP / talentCostXP возвращают точные цены таблиц DoomBC", () => {
  const charApts = ["ws", "offence", "psyker"];
  // ws = ["ws", "offence"] -> 2 совпадения (ally)
  assert.equal(charCostXP(0, "ws", charApts), CHAR_COST.ally[0]);
  assert.equal(charCostXP(4, "ws", charApts), CHAR_COST.ally[4]);
  // t = ["t", "defence"] -> 0 совпадений (enemy)
  assert.equal(charCostXP(1, "t", charApts), CHAR_COST.enemy[1]);

  // skillCostXP + override культуры легиона
  assert.equal(skillCostXP(2, ["psyker", "willpower"], charApts), SKILL_COST.neutral[2]);
  assert.equal(skillCostXP(2, ["psyker", "willpower"], charApts, "ally"), SKILL_COST.ally[2]);

  // talentCostXP tier 1..3
  assert.equal(talentCostXP(3, ["ws", "offence"], charApts), TALENT_COST.ally[2]);
  assert.equal(talentCostXP(2, ["defence", "toughness"], charApts), TALENT_COST.enemy[1]);
});

test("specialTalentCostXP: Sound Constitution 100 XP (70 XP у Нургла)", () => {
  assert.equal(specialTalentCostXP({ system: { patronGod: "khorne" } }, "Sound Constitution"), 100);
  assert.equal(specialTalentCostXP({ system: { patronGod: "nurgle" } }, "Крепкое Здоровье"), 70);
  assert.equal(specialTalentCostXP({ system: { patronGod: "nurgle" } }, "Mighty Shot"), null);
});
