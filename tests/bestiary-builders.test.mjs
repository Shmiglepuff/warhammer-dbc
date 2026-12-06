import test from "node:test";
import assert from "node:assert/strict";
import { CHARS, CH, SK, createBestiaryBuilders } from "../module/constants/bestiary-builders.mjs";
import { expandedGalaxyEntries } from "../module/constants/bestiary-expanded-galaxy.mjs";
import { expandedXenosEntries } from "../module/constants/bestiary-expanded-xenos.mjs";
import { gscEntries } from "../module/constants/bestiary-gsc.mjs";
import { nurgleEntries } from "../module/constants/bestiary-nurgle.mjs";
import { tyranidEntries } from "../module/constants/bestiary-tyranids.mjs";
import { daemonEntries } from "../module/constants/bestiary-daemons.mjs";

test("createBestiaryBuilders формирует корректные билдеры черт, талантов, оружия и брони", () => {
  const { tr, ab, wp, arm, ff, unnat, nat, fear, sizeTr } = createBestiaryBuilders({
    traitSource: "Тестовая книга",
    abilitySpec: "Тестовый архетип"
  });
  assert.equal(CHARS.length, 10);

  const ch = CH({ ws: 35, bs: 40, t: 35 });
  assert.equal(ch.ws.base, 35);
  assert.equal(ch.bs.bonus, 4);

  const sk = SK({ awareness: 10 });
  assert.equal(sk.awareness.rank, 10);

  const trait = tr("Сталь", "Плюс к AP", { armourAll: 3 }, 3);
  assert.equal(trait.inline.type, "trait");
  assert.equal(trait.inline.system.source, "Тестовая книга");
  assert.equal(trait.inline.system.effects.armourAll, 3);

  const ability = ab("Удар", "Бонус к атаке", 2);
  assert.equal(ability.inline.system.specialization, "Тестовый архетип");
  assert.equal(ability.inline.system.tier, 2);

  const weapon = wp("Клинок", { rof: [1, 0, 0], pen: 4, damage: "1d10+5" });
  assert.equal(weapon.inline.type, "weapon");
  assert.equal(weapon.inline.system.penetration, 4);

  const armor = arm("Панцирь", 6, { bodyBonus: 1 });
  assert.equal(armor.inline.system.head, 6);
  assert.equal(armor.inline.system.body, 7);

  assert.equal(ff("Рефракционное", 30).inline.system.ratingMax, 30);
  assert.equal(unnat("s", 3, "Сила").inline.system.effects.charBonusStat, "s");
  assert.equal(nat(5).inline.system.effects.armourAll, 5);
  assert.equal(fear(2).inline.system.effects.fearRating, 2);
  assert.equal(sizeTr(1).inline.system.effects.sizeMod, 1);
});

test("Все 6 рефакторированных бестиариев генерируют непустые валидные списки акторов", () => {
  const suites = [
    ["bestiary-expanded-galaxy", expandedGalaxyEntries()],
    ["bestiary-expanded-xenos", expandedXenosEntries()],
    ["bestiary-gsc", gscEntries()],
    ["bestiary-nurgle", nurgleEntries()],
    ["bestiary-tyranids", tyranidEntries()],
    ["bestiary-daemons", daemonEntries()]
  ];
  for (const [label, entries] of suites) {
    assert.ok(Array.isArray(entries) && entries.length > 0, `${label} должен возвращать непустой массив`);
    for (const e of entries) {
      assert.equal(typeof e.name, "string", `${label}: отсутствует name`);
      assert.ok(e.system && e.system.characteristics, `${label}: ${e.name} без characteristics`);
    }
  }
});
