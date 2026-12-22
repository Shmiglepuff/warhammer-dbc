// Регрессии боевых карточек, эффектов хода и модификаторов окружения.
import test from "node:test";
import assert from "node:assert/strict";

import { computeRemainingHits, readAttackResolution, mergeAttackResolution, enqueueMsgResolution }
  from "../module/combat/auto-combat/resolution.mjs";
import { extraHordeHits } from "../module/combat/weapon-properties.mjs";
import { getRegenerationRating } from "../module/automation/combat/turn/regeneration.mjs";
import { applyPsyEffectToActor } from "../module/combat/psy/apply.mjs";
import { collectWeatherTestMods } from "../module/constants/weather-fx.mjs";

test("Разрешение очереди учитывает отбитые и применённые по отдельности попадания", () => {
  const hits = ["голова", "торс", "рука"];
  assert.deepEqual(computeRemainingHits(hits, 1, [2]), { total: 3, evaded: 1, remaining: ["торс"] });
  assert.deepEqual(computeRemainingHits(hits, 1, [0, 1, 2]).remaining, []);
  assert.deepEqual(computeRemainingHits(hits, 0).remaining, hits);
});

test("UUID двух целей читаются из старых и новых флагов карточек", () => {
  const a = "Scene.X.Token.A", b = "Scene.X.Token.B";
  const first = { evaded: 1, applied: true }, second = { evaded: 2, applied: true };
  for (const byTarget of [{ [a]: first }, { Scene: { X: { Token: { A: first } } } }, [[a, first]]]) {
    const current = readAttackResolution({ getFlag: () => ({ byTarget }) });
    const merged = mergeAttackResolution(current, { byTarget: { [b]: second } }, [a, b]);
    assert.deepEqual(merged.byTarget, { [a]: first, [b]: second });
    assert.equal(merged.applied, true);
  }
});

test("Ошибка записи одной карточки не мешает её следующему обновлению", async () => {
  const calls = [];
  const first = enqueueMsgResolution("first", async () => {
    await Promise.resolve();
    calls.push(1);
    throw new Error("отмена");
  });
  const second = enqueueMsgResolution("first", async () => calls.push(2));
  await assert.rejects(first, /отмена/);
  await second;
  assert.deepEqual(calls, [1, 2]);
});

test("Орда получает одинаковые дополнительные попадания по свойствам оружия", () => {
  const weapon = { range: 30 };
  assert.equal(extraHordeHits([], {}, weapon), 0);
  assert.equal(extraHordeHits([{ key: "blast", rating: 3 }], {}, weapon), 3);
  assert.equal(extraHordeHits([{ key: "flame" }], {}, weapon), 1);
  assert.equal(extraHordeHits([], { spray: true }, weapon), 6);
  assert.equal(extraHordeHits([{ key: "blast", ratingText: "Rng/5+1" }], { powerField: true }, weapon), 8);
});

test("Регенерация распознаётся без slug на русском и английском языках", () => {
  const rating = name => getRegenerationRating({ items: [{ type: "trait", name, system: {} }] });
  assert.equal(rating("Регенерация (3)"), 3);
  assert.equal(rating("Regeneration (3)"), 3);
  assert.equal(rating("РегенерацияПредмета (3)"), 0);
  assert.equal(rating("Regeneration Wraithbone (3)"), 0);
});

test("Психосила сообщает фактическое восстановление с учётом критических ран и предела", async () => {
  const heal = async (value, critical, max) => {
    const target = { system: { wounds: { value, critical, max } }, update: async () => {} };
    return applyPsyEffectToActor(target, { kind: "heal", healFormula: 8, silent: true });
  };
  assert.equal((await heal(0, 2, 4)).healed, 6);
  assert.equal((await heal(19, 0, 20)).healed, 1);
  assert.equal((await heal(20, 0, 20)).healed, 0);
  assert.equal((await heal(21, 0, 20)).updates["system.wounds.value"], 21);
});

test("Переполнение Когниции и Энергии не даёт мнимого прироста и не отнимает запас", async () => {
  const target = {
    system: { cognition: { value: 7, max: 8 }, energy: { value: 10, maxTotal: 9 } },
    update: async () => {}
  };
  const r = await applyPsyEffectToActor(target, {
    kind: "techResource", cognitionGain: 3, energyGain: 3, silent: true
  });
  assert.deepEqual([r.cogGained, r.energyGained], [1, 0]);
  assert.equal(r.updates["system.cognition.value"], 8);
  assert.equal(r.updates["system.energy.value"], 10);
});

test("Повторное оглушение не ограничивает бессрочное состояние одним раундом", async () => {
  const target = { system: { conditions: { stunned: true, stunnedRounds: 0 } }, update: async () => {} };
  const payload = { kind: "condition", conditions: [{ key: "stunned", rounds: "1" }], silent: true };
  const r = await applyPsyEffectToActor(target, payload);
  assert.equal(r.updates["system.conditions.stunnedRounds"], 0);
  target.system.conditions.stunned = false;
  const fresh = await applyPsyEffectToActor(target, payload);
  assert.equal(fresh.updates["system.conditions.stunnedRounds"], 1);
});

test("Групповой навык Навигация получает тот же штраф, что и Техпользование", () => {
  const sum = (weather, skillKey) => collectWeatherTestMods({ system: {}, items: [] }, { skillKey }, {
    env: { weather, weathers: [weather], penaltiesEnabled: true }, worldEnabled: true
  }).reduce((n, m) => n + m.mod, 0);
  for (const key of ["navigation", "navigate", "techUse"]) {
    assert.equal(sum("clear", key), 0);
    assert.equal(sum("warpstorm", key), -20);
    assert.equal(sum("gellar", key), -20);
  }
});
