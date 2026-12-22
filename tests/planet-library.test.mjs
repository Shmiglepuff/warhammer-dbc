import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { PLANET_RECIPES, normalizePlanetArt } from "../module/apps/sector/planet-art.mjs";
import {
  listPlanetRecipes, savePlanetRecipe, deletePlanetRecipe, importPlanetRecipe, exportPlanetRecipe
} from "../module/apps/sector/planet-library.mjs";

function example(seed = 937) {
  return {
    version: 1, seed,
    relief: [3, 0.4, 0.8], ocean: [1, 0.5, 0.1], climate: [5, 0.4, 0.2],
    clouds: [0, 0, 0], cities: [3, 0.32, 0.17], sky: [2, 0.2, 0.3],
    rings: [4, 0.93, 1], anomaly: [6, 1, 1],
    palette: "#ff12ff", land: "#0fef12", sea: "#1145aa", air: "#0077dd", light: "#feab60"
  };
}

// Каждый тест изолирован. Восстанавливаем также встроенный getter
// localStorage новых версий Node, если он существовал до теста.
function setup(t) {
  for (const key of ["game", "localStorage"]) {
    const before = Object.getOwnPropertyDescriptor(globalThis, key);
    t.after(() => {
      if (before) Object.defineProperty(globalThis, key, before);
      else delete globalThis[key];
    });
  }
  const store = new Map();
  const storage = {
    getItem: key => store.get(key) ?? null,
    setItem: (key, value) => store.set(key, value),
    removeItem: key => store.delete(key)
  };
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: storage });
  const switchTo = (world, user, isGM = true) => {
    Object.defineProperty(globalThis, "game", {
      configurable: true,
      value: Object.freeze({ world: Object.freeze({ id: world }), user: Object.freeze({ id: user, isGM }) })
    });
  };
  switchTo("w", "gm");
  return { store, storage, switchTo };
}

describe("Конструктор планет — локальные рецепты", () => {
  it("все готовые миры проходят экспорт и импорт без потери параметров", () => {
    assert.ok(PLANET_RECIPES.length);
    for (const { recipe } of PLANET_RECIPES) {
      assert.deepEqual(importPlanetRecipe(exportPlanetRecipe(recipe)), normalizePlanetArt(recipe));
    }
  });

  it("импорт и экспорт работают без мира и ничего не сохраняют", t => {
    const { store } = setup(t);
    delete globalThis.game;
    const raw = example(999999);
    const input = { ...raw, palette: "#FF12FF" };
    const text = exportPlanetRecipe(input);
    assert.deepEqual(importPlanetRecipe(text), raw);
    assert.deepEqual(importPlanetRecipe("\ufeff" + JSON.stringify(example(1))), example(1));
    assert.equal(input.palette, "#FF12FF");
    assert.equal(store.size, 0);
  });

  it("JSON v1 отклоняет лишние поля, неполные слои, неверные типы, цвета и диапазоны", () => {
    for (const bad of [null, [], { version: 1 }, { ...example(), version: 2 },
      { ...example(), seed: 0 }, { ...example(), seed: 1000000 }, { ...example(), seed: 1.1 },
      { ...example(), ocean: [7, 0.5, 1] }, { ...example(), relief: [2.4, 1, 1] },
      { ...example(), cities: [1, 1, 1.02] }, { ...example(), sky: [2, -1, 1] },
      { ...example(), rings: [6, null, 0] }, { ...example(), anomaly: ["1", 1, 1] },
      { ...example(), clouds: [0, 1] }, { ...example(), climate: [1, 1, 0, 0] },
      { ...example(), palette: "red" }, { ...example(), light: "#aabbcc00" },
      { ...example(), air: "#fff" }, { ...example(), land: ["#ffeebb"] },
      { ...example(), sea: "rgba(0,0,0,0)" }, { ...example(), other: true }]) {
      assert.throws(() => importPlanetRecipe(JSON.stringify(bad)), /[А-Яа-я]/);
    }
    assert.throws(() => exportPlanetRecipe({ ...example(), rings: [6, NaN, 1] }), /Кольца/);
    assert.throws(() => importPlanetRecipe(" "), /JSON/);
    assert.throws(() => importPlanetRecipe("{"), /JSON/);
  });

  it("по имени обновляет единственную запись, не меняет чужие записи и не сохраняет ссылки", t => {
    const { store } = setup(t);
    const first = savePlanetRecipe(" Новая  Земля ", example(1));
    assert.equal(first.label, "Новая Земля");
    const second = savePlanetRecipe("Аркадия", example(2));
    const updated = savePlanetRecipe("новая земля", example(3));
    assert.equal(updated.id, first.id);
    assert.deepEqual(listPlanetRecipes(), [updated, second]);
    updated.recipe.rings[0] = 0;
    listPlanetRecipes()[0].recipe.relief[0] = 4;
    assert.deepEqual(listPlanetRecipes()[0].recipe, example(3));
    assert.throws(() => savePlanetRecipe("   ", example()), /название/);
    assert.throws(() => savePlanetRecipe("Аркадия", example(0)), /Зерно/);
    assert.throws(() => deletePlanetRecipe("нет"), /нет/);
    deletePlanetRecipe(first.id);
    assert.deepEqual(listPlanetRecipes(), [second]);
    deletePlanetRecipe(second.id);
    assert.deepEqual(listPlanetRecipes(), []);
    assert.equal(store.size, 0);
  });

  it("разделяет миры и ведущих, не открывает библиотеку игроку", t => {
    const { switchTo } = setup(t);
    const saved = savePlanetRecipe("Земля", example());
    switchTo("w", "gm2");
    assert.deepEqual(listPlanetRecipes(), []);
    savePlanetRecipe("Земля", example(100));
    switchTo("w2", "gm");
    assert.deepEqual(listPlanetRecipes(), []);
    switchTo("w", "gm", false);
    assert.throws(listPlanetRecipes, /ведущему/);
    assert.throws(() => savePlanetRecipe("Земля", example(2)), /ведущему/);
    assert.throws(() => deletePlanetRecipe(saved.id), /ведущему/);
    switchTo("w", "gm");
    assert.deepEqual(listPlanetRecipes(), [saved]);
    switchTo("", "gm");
    assert.throws(listPlanetRecipes, /мир/);
  });

  it("не затирает повреждённые записи и сообщает об отказе браузера", t => {
    const { store, storage } = setup(t);
    savePlanetRecipe("Аркадия", example());
    const [key] = store.keys();
    for (const damaged of ["{", "{}", '[{"label":"А","recipe":false}]']) {
      store.set(key, damaged);
      assert.throws(() => savePlanetRecipe("Аркадия", example()), /прочитать/);
      assert.equal(store.get(key), damaged);
    }
    store.clear();
    storage.setItem = () => { throw new Error("quota"); };
    assert.throws(() => savePlanetRecipe("Аркадия", example()), /место/);
    storage.getItem = () => { throw new Error("disabled"); };
    assert.throws(listPlanetRecipes, /хранилище/);
  });
});
