import test from "node:test";
import assert from "node:assert/strict";
import {
  CHAR_COST, SKILL_COST, TALENT_COST,
  charAptitudeSet, talentApts, aptitudeCat,
  charCostXP, skillCostXP, talentCostXP, specialTalentCostXP
} from "../module/constants/advancement.mjs";
import { APTITUDES, aptitudeKey } from "../module/constants/characteristics.mjs";
import { APT_CHAR_KEYS, APT_SPEC_META } from "../module/apps/chargen/constants.mjs";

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

test("фантомные склонности leadership и inf удалены из APTITUDES, aptitudeKey и мастера создания", () => {
  assert.equal("leadership" in APTITUDES, false, "Лидерство не существует как склонность");
  assert.equal("inf" in APTITUDES, false, "Влияние не существует как склонность");
  assert.equal(Object.keys(APTITUDES).length, 18, "Ровно 18 канонических склонностей (9 х-к + 8 спец. + Общее)");
  assert.equal(aptitudeKey("leadership"), "");
  assert.equal(aptitudeKey("Лидерство"), "");
  assert.equal(aptitudeKey("inf"), "");
  assert.equal(aptitudeKey("Влияние"), "");
  assert.equal(APT_CHAR_KEYS.includes("inf"), false);
  assert.equal(APT_SPEC_META.some(m => m.key === "leadership"), false);
});
