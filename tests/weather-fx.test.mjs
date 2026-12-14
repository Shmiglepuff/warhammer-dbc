// tests/weather-fx.test.mjs
// Комплексные автотесты «Идеи № 8»: интегрированные эффекты погоды,
// поведение регионов-укрытий (RegionBehavior) и опциональные авто-штрафы 40k.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  WEATHER_FX_TYPES,
  WEATHER_FX_LAYERS,
  SHELTER_BEHAVIOR_TYPE,
  CORE_SUPPRESS_BEHAVIOR_TYPE,
  defaultWeatherFx,
  normalizeWeatherFx,
  resolveEffectiveWeatherFx,
  resolveEffectiveWeatherFxList,
  resolveWeatherPenaltyProfile,
  resolveWeatherPenaltyProfiles,
  isWeatherPenaltiesEnabled,
  listSceneShelterRegions,
  getShelterStatusForActor,
  collectWeatherTestMods,
  collectWeatherAttackMods,
  weatherPenaltySummary
} from "../module/constants/weather-fx.mjs";
import { defaultEnv, normalizeEnv, normalizeWeathers, toggleWeatherKey, envView } from "../module/constants/environment.mjs";
import { registerWeatherShelterBehavior, syncNativeWeatherSuppression } from "../module/weather/shelter-behavior.mjs";
import { CanvasWeatherRenderer } from "../module/weather/renderer.mjs";
import { matchSlashCommands } from "../module/apps/gm-console/command-palette.mjs";
import { SETTING_MAP } from "../module/apps/settings/schema.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

test("normalizeWeatherFx и resolveEffectiveWeatherFx корректно клампят и резолвят 11 типов частиц и 3 слоя", () => {
  assert.ok(WEATHER_FX_TYPES.length >= 11);
  assert.equal(WEATHER_FX_LAYERS.length, 3);
  assert.equal(WEATHER_FX_LAYERS.find(l => l.key === "above").sortLayer, 1000);
  assert.equal(WEATHER_FX_LAYERS.find(l => l.key === "belowTokens").sortLayer, 650);
  assert.equal(WEATHER_FX_LAYERS.find(l => l.key === "belowAssets").sortLayer, 450);

  const clamped = normalizeWeatherFx({
    enabled: true,
    type: "fog",
    density: 99,
    lifetime: 0.01,
    speed: -5,
    size: 10,
    opacity: 5,
    angle: 450,
    color: "#AbCdEf",
    layer: "belowAssets"
  });
  assert.equal(clamped.density, 3.0);
  assert.equal(clamped.lifetime, 0.4);
  assert.equal(clamped.speed, 0.2);
  assert.equal(clamped.size, 2.5);
  assert.equal(clamped.opacity, 1.0);
  assert.equal(clamped.angle, 90);
  assert.equal(clamped.color, "#abcdef");
  assert.equal(clamped.layer, "belowAssets");

  // Невалидный цвет игнорируется
  assert.equal(normalizeWeatherFx({ color: "red;alert(1)" }).color, "");

  // Авто-подбор по погоде сцены
  const rainFx = resolveEffectiveWeatherFx({ weather: "rain", fx: defaultWeatherFx() });
  assert.equal(rainFx.active, true);
  assert.equal(rainFx.type, "rain");
  assert.equal(rainFx.layer, "above");
  assert.equal(rainFx.layerMeta.sortLayer, 1000);

  const fogFx = resolveEffectiveWeatherFx({ weather: "fog", fx: defaultWeatherFx() });
  assert.equal(fogFx.active, true);
  assert.equal(fogFx.type, "fog");
  assert.equal(fogFx.layer, "belowTokens");

  const clearFx = resolveEffectiveWeatherFx({ weather: "clear", fx: defaultWeatherFx() });
  assert.equal(clearFx.active, false);

  // Явный выбор дыма поверх ясной сцены + слой под ассетами
  const manualSmoke = resolveEffectiveWeatherFx({
    weather: "clear",
    fx: { enabled: true, type: "smoke", color: "#556677", density: 2.0, lifetime: 1.5, speed: 1.8, layer: "belowAssets" }
  });
  assert.equal(manualSmoke.active, true);
  assert.equal(manualSmoke.type, "smoke");
  assert.equal(manualSmoke.colorHex, "#556677");
  assert.equal(manualSmoke.colorInt, 0x556677);
  assert.equal(manualSmoke.layerMeta.sortLayer, 450);

  // Обратная совместимость legacy env без поля fx
  const legacyEnv = normalizeEnv({ weather: "toxic", temp: 25, gravity: 1, rad: 2 });
  assert.equal(legacyEnv.fx.type, "auto");
  assert.equal(legacyEnv.penaltiesEnabled, null);
  const view = envView(legacyEnv);
  assert.equal(view.fx.type, "smoke");
  assert.equal(view.fx.active, true);
});

test("Регионы-укрытия распознают weatherShelter и базовый suppressWeather, игнорируют disabled и проверяют токен", () => {
  const bunkerRegion = {
    id: "reg-bunker",
    name: "Бункер Адептус",
    behaviors: [
      { type: SHELTER_BEHAVIOR_TYPE, disabled: false, system: { suppressVisual: true, suppressPenalties: true, suppressDarkness: true, radShield: 3, label: "Бункер" } }
    ],
    testPoint: (pt) => pt.x >= 100 && pt.x <= 400 && pt.y >= 100 && pt.y <= 400
  };
  const coreRoofRegion = {
    id: "reg-roof",
    name: "Навес ангара",
    behaviors: [
      { type: CORE_SUPPRESS_BEHAVIOR_TYPE, disabled: false, system: {} }
    ],
    testPoint: (pt) => pt.x >= 500 && pt.x <= 700 && pt.y >= 100 && pt.y <= 400
  };
  const disabledRegion = {
    id: "reg-off",
    name: "Отключённый",
    behaviors: [
      { type: SHELTER_BEHAVIOR_TYPE, disabled: true, system: { suppressVisual: true, suppressPenalties: true } }
    ],
    testPoint: () => true
  };

  const scene = {
    id: "sc-1",
    grid: { size: 100 },
    regions: [bunkerRegion, coreRoofRegion, disabledRegion],
    tokens: []
  };

  const shelters = listSceneShelterRegions(scene);
  assert.equal(shelters.length, 2);
  assert.equal(shelters[0].name, "Бункер");
  assert.equal(shelters[0].radShield, 3);
  assert.equal(shelters[0].suppressDarkness, true);
  assert.equal(shelters[1].name, "Навес ангара");
  assert.equal(shelters[1].suppressVisual, true);
  assert.equal(shelters[1].suppressPenalties, true);
  assert.equal(shelters[1].suppressDarkness, false);

  const actorInside = { id: "a1", items: [] };
  const tokInside = { actorId: "a1", x: 200, y: 200, width: 1, height: 1, elevation: 0 };
  const tokOutside = { actorId: "a2", x: 900, y: 900, width: 1, height: 1, elevation: 0 };
  scene.tokens = [tokInside, tokOutside];

  const stIn = getShelterStatusForActor(actorInside, scene);
  assert.equal(stIn.sheltered, true);
  assert.equal(stIn.suppressPenalties, true);
  assert.equal(stIn.suppressDarkness, true);
  assert.equal(stIn.radShield, 3);
  assert.deepEqual(stIn.regionNames, ["Бункер"]);

  const stOut = getShelterStatusForActor({ id: "a2", items: [] }, scene);
  assert.equal(stOut.sheltered, false);
  assert.equal(stOut.suppressPenalties, false);
});

test("Авто-штрафы от погоды и ночи опциональны, учитывают ветер/лазер, Dark Sight и регионы-укрытия", () => {
  const actor = { id: "a1", items: [], system: {} };
  const darkSightActor = { id: "a3", items: [{ type: "trait", name: "Dark Sight" }], system: {} };
  const bolter = { system: { weaponType: "bolt", damageSubtype: "x" } };
  const lasgun = { system: { weaponType: "laser", damageSubtype: "ls" } };

  const rainEnv = { ...defaultEnv(), weather: "rain" };
  const windEnv = { ...defaultEnv(), weather: "wind" };
  const fogEnv = { ...defaultEnv(), weather: "fog" };
  const ashEnv = { ...defaultEnv(), weather: "ash" };

  // 1. По умолчанию (worldEnabled=false, penaltiesEnabled=null) штрафов нет
  assert.equal(isWeatherPenaltiesEnabled(rainEnv, false), false);
  assert.deepEqual(collectWeatherTestMods(actor, { skillKey: "awareness" }, { env: rainEnv, worldEnabled: false }), []);
  assert.deepEqual(collectWeatherAttackMods(actor, bolter, { isMelee: false }, { env: rainEnv, worldEnabled: false }), []);

  // 2. Включено на мире → дождь даёт −10 ДБ, −10 Бдительность, +10 Скрытность
  const rainAtk = collectWeatherAttackMods(actor, bolter, { isMelee: false }, { env: rainEnv, worldEnabled: true });
  assert.equal(rainAtk.length, 1);
  assert.equal(rainAtk[0].mod, -10);
  assert.equal(rainAtk[0].auto, true);

  const rainAware = collectWeatherTestMods(actor, { skillKey: "awareness" }, { env: rainEnv, worldEnabled: true });
  assert.equal(rainAware[0].mod, -10);
  const rainStealth = collectWeatherTestMods(actor, { skillKey: "stealth" }, { env: rainEnv, worldEnabled: true });
  assert.equal(rainStealth[0].mod, 10);

  // 3. Переопределение сцены penaltiesEnabled=false отключает даже при worldEnabled=true
  assert.deepEqual(
    collectWeatherAttackMods(actor, bolter, { isMelee: false }, { env: { ...rainEnv, penaltiesEnabled: false }, worldEnabled: true }),
    []
  );

  // 4. Шквальный ветер: −20 для болтера, но 0 для лазера!
  const windBolt = collectWeatherAttackMods(actor, bolter, { isMelee: false }, { env: windEnv, worldEnabled: true });
  assert.equal(windBolt[0].mod, -20);
  const windLas = collectWeatherAttackMods(actor, lasgun, { isMelee: false }, { env: windEnv, worldEnabled: true });
  assert.equal(windLas.length, 0);

  // 5. Пепельная буря бьёт и по ближнему (−10), и по дальнему (−20) бою
  assert.equal(collectWeatherAttackMods(actor, bolter, { isMelee: true }, { env: ashEnv, worldEnabled: true })[0].mod, -10);
  assert.equal(collectWeatherAttackMods(actor, bolter, { isMelee: false }, { env: ashEnv, worldEnabled: true })[0].mod, -20);

  // 6. Ночь / Тьма: Бдительность −20 без Dark Sight, 0 с Dark Sight; Скрытность +20
  const darkVis = collectWeatherTestMods(actor, { skillKey: "awareness" }, { env: defaultEnv(), lightKey: "dark", worldEnabled: true });
  assert.equal(darkVis[0].mod, -20);
  const darkVisDs = collectWeatherTestMods(darkSightActor, { skillKey: "awareness" }, { env: defaultEnv(), lightKey: "dark", worldEnabled: true });
  assert.equal(darkVisDs.length, 0);
  const darkStealth = collectWeatherTestMods(actor, { skillKey: "stealth" }, { env: defaultEnv(), lightKey: "dark", worldEnabled: true });
  assert.equal(darkStealth[0].mod, 20);

  // 7. Внутри региона-укрытия штрафы погоды и (при suppressDarkness) ночи не применяются
  const shelterScene = {
    id: "sc-sh",
    grid: { size: 100 },
    regions: [{
      id: "r1",
      name: "Капелла",
      behaviors: [{ type: SHELTER_BEHAVIOR_TYPE, disabled: false, system: { suppressVisual: true, suppressPenalties: true, suppressDarkness: true } }],
      testPoint: () => true
    }],
    tokens: [{ actorId: "a1", x: 100, y: 100, width: 1, height: 1, elevation: 0 }]
  };
  const shelteredAtk = collectWeatherAttackMods(actor, bolter, { isMelee: false }, { env: fogEnv, scene: shelterScene, worldEnabled: true });
  assert.equal(shelteredAtk[0].mod, 0);
  assert.match(shelteredAtk[0].label, /Укрытие/);
  const shelteredTest = collectWeatherTestMods(actor, { skillKey: "awareness" }, { env: fogEnv, lightKey: "dark", scene: shelterScene, worldEnabled: true });
  assert.ok(shelteredTest.every(m => m.mod === 0), "В освещённом укрытии ни туман, ни ночь не должны давать штраф");

  // 8. Сводка штрафов для UI
  const sum = weatherPenaltySummary(fogEnv, "dark");
  assert.equal(sum.hasItems, true);
  assert.ok(sum.items.some(i => i.mod === -20));
});

test("Инварианты: system.json, локализация, настройки, registerWeatherShelterBehavior и шаблон environment.hbs", () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "system.json"), "utf8"));
  assert.ok(manifest.documentTypes?.RegionBehavior?.weatherShelter, "system.json должен объявлять RegionBehavior.weatherShelter");

  for (const lang of ["ru.json", "en.json"]) {
    const loc = JSON.parse(fs.readFileSync(path.join(ROOT, "lang", lang), "utf8"));
    assert.ok(loc.TYPES?.RegionBehavior?.weatherShelter, `${lang}: TYPES.RegionBehavior.weatherShelter`);
    assert.ok(loc.BEHAVIOR?.TYPES?.weatherShelter?.FIELDS?.suppressVisual?.label, `${lang}: suppressVisual`);
    assert.ok(loc.BEHAVIOR?.TYPES?.weatherShelter?.FIELDS?.suppressPenalties?.label, `${lang}: suppressPenalties`);
    assert.ok(loc.BEHAVIOR?.TYPES?.weatherShelter?.FIELDS?.suppressDarkness?.label, `${lang}: suppressDarkness`);
  }

  assert.ok(SETTING_MAP.autoWeatherPenalties, "autoWeatherPenalties должна быть в реестре настроек");
  assert.equal(SETTING_MAP.autoWeatherPenalties.default, false, "Авто-штрафы от погоды должны быть опциональны (default: false)");
  assert.ok(SETTING_MAP.clientWeatherFx, "clientWeatherFx должна быть в реестре клиентских настроек");

  // Регистрация поведения региона на mock CONFIG
  const prevCfg = globalThis.CONFIG;
  try {
    globalThis.CONFIG = { RegionBehavior: {} };
    assert.equal(registerWeatherShelterBehavior(), true);
    assert.ok(globalThis.CONFIG.RegionBehavior.dataModels[SHELTER_BEHAVIOR_TYPE]);
    assert.equal(globalThis.CONFIG.RegionBehavior.typeLabels[SHELTER_BEHAVIOR_TYPE], "TYPES.RegionBehavior.weatherShelter");
  } finally {
    globalThis.CONFIG = prevCfg;
  }

  const envHbs = fs.readFileSync(path.join(ROOT, "templates", "apps", "environment.hbs"), "utf8");
  assert.ok(envHbs.split(/\r?\n/).length < 300, "templates/apps/environment.hbs должен быть < 300 строк");
  assert.equal(/\{\{\{/.test(envHbs), false, "templates/apps/environment.hbs не должен содержать тройных скобок");

  const envCss = fs.readFileSync(path.join(ROOT, "styles", "cog", "cog-env.css"), "utf8");
  assert.equal(/backdrop-filter\s*:/i.test(envCss), false, "cog-env.css не должен использовать backdrop-filter");
});

test("Регрессии v14: fx.enabled=false без фантомных штрафов, hidden/level укрытия и инфо-чип suppressDarkness", () => {
  // 1. Отключённый ручной fx на ясной сцене не должен давать фантомный штраф тумана
  assert.equal(
    resolveWeatherPenaltyProfile({ weather: "clear", fx: { enabled: false, type: "fog" } }),
    null
  );
  assert.equal(
    resolveWeatherPenaltyProfile({ weather: "clear", fx: { enabled: true, type: "fog" } })?.key,
    "fog"
  );

  // 2. Скрытый регион (hidden=true) и регион с active=false игнорируются; токен на другом уровне (v14) не укрыт
  const hiddenRegion = {
    id: "r-hidden", name: "Скрытый", hidden: true,
    behaviors: [{ type: SHELTER_BEHAVIOR_TYPE, disabled: false, system: { suppressVisual: true, suppressPenalties: true } }],
    testPoint: () => true
  };
  const inactiveBehRegion = {
    id: "r-inactive", name: "Неактивный",
    behaviors: [{ type: SHELTER_BEHAVIOR_TYPE, disabled: false, active: false, system: { suppressVisual: true, suppressPenalties: true } }],
    testPoint: () => true
  };
  const upperLevelRegion = {
    id: "r-upper", name: "Верхний бункер", viewed: false,
    behaviors: [{ type: SHELTER_BEHAVIOR_TYPE, disabled: false, system: { suppressVisual: true, suppressPenalties: true, suppressDarkness: true } }],
    includedInLevel: (lvl) => lvl === "lvl-2",
    testPoint: () => true
  };
  const scene = {
    id: "sc-v14",
    grid: { size: 100 },
    regions: [hiddenRegion, inactiveBehRegion, upperLevelRegion],
    tokens: [
      { actorId: "a-lvl1", level: "lvl-1", x: 100, y: 100, width: 1, height: 1, elevation: 0 },
      { actorId: "a-lvl2", level: "lvl-2", x: 100, y: 100, width: 1, height: 1, elevation: 10 }
    ]
  };
  const list = listSceneShelterRegions(scene);
  assert.equal(list.length, 1);
  assert.equal(list[0].id, "r-upper");
  assert.equal(list[0].viewed, false);

  assert.equal(getShelterStatusForActor({ id: "a-lvl1", items: [] }, scene).sheltered, false);
  assert.equal(getShelterStatusForActor({ id: "a-lvl2", items: [] }, scene).sheltered, true);

  // 3. Освещённое укрытие (suppressDarkness) возвращает явный mod=0 чип в окне теста зрения в темноте
  const darkMods = collectWeatherTestMods(
    { id: "a-lvl2", items: [] },
    { skillKey: "awareness" },
    { env: defaultEnv(), lightKey: "dark", scene, worldEnabled: true }
  );
  assert.equal(darkMods.length, 1);
  assert.equal(darkMods[0].mod, 0);
  assert.match(darkMods[0].label, /Укрытие/);
});

test("CanvasWeatherRenderer: v14 elevation уровня, live preview без пересоздания пула и очистка syncNativeWeatherSuppression", () => {
  class MockNode {
    constructor() { this.children = []; this.parent = null; this.destroyed = false; this.visible = true; this.renderable = true; this.scale = { set: (x, y) => { this.sx = x; this.sy = y; } }; this.position = { set: (x, y) => { this.x = x; this.y = y; } }; this.anchor = { set: () => {} }; }
    addChild(c) { c.parent = this; this.children.push(c); return c; }
    removeChild(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); c.parent = null; return c; }
    removeChildren() { const old = this.children.splice(0); old.forEach(c => { c.parent = null; }); return old; }
    getChildByName(n) { return this.children.find(c => c.name === n) || null; }
    destroy() { this.destroyed = true; }
    clear() {}
    beginFill() { return this; }
    drawRect() { return this; }
    drawPolygon() { return this; }
    beginHole() { return this; }
    endHole() { return this; }
    endFill() { return this; }
  }
  class MockFilter { constructor() { this.enabled = false; this.blendMode = 0; } }
  class MockRegionMesh extends MockNode { constructor(regionObj) { super(); this.regionObj = regionObj; } }

  const prevPIXI = globalThis.PIXI;
  const prevCanvas = globalThis.canvas;
  const prevFoundry = globalThis.foundry;
  const prevGame = globalThis.game;
  try {
    globalThis.PIXI = {
      Container: MockNode,
      Sprite: class extends MockNode { constructor(tex) { super(); this.texture = tex; } },
      Graphics: MockNode,
      Filter: MockFilter,
      Texture: { WHITE: { width: 16, height: 16 } },
      BLEND_MODES: { NORMAL: 0, ADD: 1, ERASE: 2 }
    };
    globalThis.foundry = {
      canvas: {
        rendering: { filters: { VoidFilter: { create: () => new MockFilter() } } },
        placeables: { regions: { RegionMesh: MockRegionMesh } }
      }
    };
    globalThis.game = { settings: { get: () => true } };

    const regActive = {
      id: "r1", name: "Бункер", viewed: true, object: { id: "obj1" },
      behaviors: [{ uuid: "beh-1", type: SHELTER_BEHAVIOR_TYPE, disabled: false, viewed: true, system: { suppressVisual: true } }]
    };
    const regOtherLevel = {
      id: "r2", name: "Подвал", viewed: false, object: { id: "obj2" },
      behaviors: [{ uuid: "beh-2", type: SHELTER_BEHAVIOR_TYPE, disabled: false, viewed: false, system: { suppressVisual: true } }]
    };

    const scene = {
      id: "sc-fx",
      getFlag: () => ({ weather: "rain", fx: { enabled: true, type: "rain", layer: "belowTokens", density: 1.0 } }),
      regions: [regActive, regOtherLevel]
    };
    const primary = new MockNode();
    const suppression = new MockNode();
    const sceneMask = new MockNode();
    globalThis.canvas = {
      ready: true,
      scene,
      primary,
      level: { elevation: { bottom: 10 } },
      dimensions: { sceneRect: { x: 0, y: 0, width: 1000, height: 1000 } },
      masks: { scene: sceneMask },
      weather: { suppression },
      app: { renderer: { screen: { x: 0, y: 0, width: 1920, height: 1080 } }, ticker: { add: () => {}, remove: () => {} } }
    };

    const r = new CanvasWeatherRenderer();
    r.refresh();

    // 1. Multi-level v14 elevation: belowTokens получает elevation уровня (10), а не жёсткий 0
    assert.equal(r.root.elevation, 10);
    assert.equal(r.root.sortLayer, 650);
    // Только viewed=true регион добавлен в eraseLayer (подвал на другом уровне не режет дождь!)
    assert.equal(r.eraseLayer.children.length, 1);
    assert.equal(r.isolateFilter.enabled, true);

    // 2. Live preview смены цвета/угла обновляет те же самые спрайты in-place без пересоздания пула
    const firstSprite = r.pool[0].sprite;
    const countBefore = r.pool.length;
    r.preview({ weather: "rain", fx: { enabled: true, type: "rain", layer: "above", density: 1.0, color: "#ff3344", angle: 120 } });
    assert.equal(r.root.elevation, Infinity);
    assert.equal(r.pool.length, countBefore);
    assert.equal(r.pool[0].sprite, firstSprite, "Смена цвета/угла не должна пересоздавать спрайты");
    assert.equal(firstSprite.tint, 0xff3344);

    // 3. Live preview плотности доращивает пул, сохраняя существующие спрайты
    r.preview({ weather: "rain", fx: { enabled: true, type: "rain", layer: "above", density: 1.5, color: "#ff3344" } });
    assert.ok(r.pool.length > countBefore);
    assert.equal(r.pool[0].sprite, firstSprite, "Увеличение плотности сохраняет существующие частицы без мерцания");

    // 3b. Мульти-погода (Дождь + Туман + Ветер) рендерит несколько слоёв частиц одновременно в пределах бюджета ≤ 640
    r.preview({ weathers: ["rain", "fog", "wind"], weather: "rain", fx: defaultWeatherFx() });
    assert.equal(r.layersCfg.length, 3);
    assert.ok(r.pool.length > 0 && r.pool.length <= 640);
    const layerIdxs = new Set(r.pool.map(p => p.layerIdx));
    assert.deepEqual([...layerIdxs].sort(), [0, 1, 2], "В пуле должны присутствовать частицы всех 3 погодных слоёв");
    r._tick(16.6);

    // 4. syncNativeWeatherSuppression добавляет и снимает вырез при переключении suppressVisual
    const beh = { uuid: "beh-1", type: SHELTER_BEHAVIOR_TYPE, disabled: false, viewed: true, region: regActive, system: { suppressVisual: true } };
    assert.equal(syncNativeWeatherSuppression(beh), true);
    assert.equal(suppression.children.length, 1);
    beh.system.suppressVisual = false;
    assert.equal(syncNativeWeatherSuppression(beh), false);
    assert.equal(suppression.children.length, 0);

    // 5. teardown снимает общую маску сцены перед destroy
    const rootRef = r.root;
    r.teardown();
    assert.equal(rootRef.mask, null);
    assert.equal(rootRef.filters, null);
    assert.equal(sceneMask.destroyed, false);
  } finally {
    globalThis.PIXI = prevPIXI;
    globalThis.canvas = prevCanvas;
    globalThis.foundry = prevFoundry;
    globalThis.game = prevGame;
  }
});

test("Интеграция с Пультом ГМа: слэш-команды /погода и компактный блок в screen-head.hbs", () => {
  const prevGame = globalThis.game;
  try {
    globalThis.game = { user: { isGM: true } };
    const rainHits = matchSlashCommands("/погода дождь");
    assert.ok(rainHits.some(h => h.id === "slash:wx:rain"), "/погода дождь должна находить пресет дождя");
    const shHits = matchSlashCommands("/погода укрытие");
    assert.ok(shHits.some(h => h.id === "slash:wx:shelter"), "/погода укрытие должна предлагать создание укрытия");
    const penHits = matchSlashCommands("/погода штрафы");
    assert.ok(penHits.some(h => h.id === "slash:wx:pen"), "/погода штрафы должна переключать авто-штрафы");
    const offHits = matchSlashCommands("/погода выкл");
    assert.ok(offHits.some(h => h.id === "slash:wx:off"), "/погода выкл должна отключать частицы");
  } finally {
    globalThis.game = prevGame;
  }

  const headHbs = fs.readFileSync(path.join(ROOT, "templates", "apps", "gm-console", "screen-head.hbs"), "utf8");
  assert.ok(headHbs.split(/\r?\n/).length < 300, "screen-head.hbs должен быть < 300 строк");
  assert.equal(/\{\{\{/.test(headHbs), false, "screen-head.hbs без тройных скобок");
  assert.match(headHbs, /toggleWeatherPanel/);
  assert.match(headHbs, /setQuickWeather/);
  assert.match(headHbs, /createWeatherShelter/);
  assert.match(headHbs, /toggleWeatherPenalties/);
});

test("Мульти-погода: одновременная активация нескольких условий, слои FX, суммирование штрафов и /погода +", () => {
  // 1. toggleWeatherKey и normalizeWeathers
  let w = toggleWeatherKey({ weather: "clear" }, "rain");
  assert.deepEqual(w, ["rain"]);
  w = toggleWeatherKey({ weathers: w, weather: w[0] }, "fog");
  assert.deepEqual(w, ["rain", "fog"]);
  w = toggleWeatherKey({ weathers: w, weather: w[0] }, "wind");
  assert.deepEqual(w, ["rain", "fog", "wind"]);
  // Повторный клик по «fog» снимает только его
  w = toggleWeatherKey({ weathers: w, weather: w[0] }, "fog");
  assert.deepEqual(w, ["rain", "wind"]);
  // «Ясно» сбрасывает все активные условия
  assert.deepEqual(toggleWeatherKey({ weathers: w, weather: w[0] }, "clear"), ["clear"]);
  // Снятие последнего активного условия возвращает «Ясно»
  assert.deepEqual(toggleWeatherKey({ weathers: ["rain"], weather: "rain" }, "rain"), ["clear"]);
  assert.deepEqual(normalizeWeathers(["clear", "rain", "fog", "rain"]), ["rain", "fog"]);

  // 2. envView и multi-FX слои
  const multiEnv = normalizeEnv({ weathers: ["rain", "fog", "wind"], temp: 12, gravity: 1, rad: 0 });
  assert.equal(multiEnv.weather, "rain");
  assert.deepEqual(multiEnv.weathers, ["rain", "fog", "wind"]);
  const view = envView(multiEnv);
  assert.equal(view.weather.multi, true);
  assert.equal(view.weather.count, 3);
  assert.match(view.weather.label, /Дождь.*\+.*Туман.*\+.*Шквальный ветер/);

  const fxLayers = resolveEffectiveWeatherFxList(multiEnv);
  assert.deepEqual(fxLayers.map(l => l.type), ["rain", "fog", "wind"]);
  const effFx = resolveEffectiveWeatherFx(multiEnv);
  assert.equal(effFx.layers.length, 3);
  assert.equal(effFx.layer, "above", "Самый верхний слой среди Дождь(above)+Туман(belowTokens)+Ветер(above) — above");

  // 3. Стекающиеся авто-штрафы: болтер получает все 3, лазер игнорирует ветер (laserImmune)
  const actor = { id: "a1", items: [], system: {} };
  const bolter = { system: { weaponType: "bolt", damageSubtype: "x" } };
  const lasgun = { system: { weaponType: "laser", damageSubtype: "ls" } };
  const profiles = resolveWeatherPenaltyProfiles(multiEnv);
  assert.deepEqual(profiles.map(p => p.key), ["rain", "fog", "wind"]);

  const boltAtk = collectWeatherAttackMods(actor, bolter, { isMelee: false }, { env: multiEnv, worldEnabled: true });
  assert.equal(boltAtk.length, 3);
  assert.equal(boltAtk.reduce((s, m) => s + m.mod, 0), -50);

  const lasAtk = collectWeatherAttackMods(actor, lasgun, { isMelee: false }, { env: multiEnv, worldEnabled: true });
  assert.equal(lasAtk.length, 2, "Лазерное оружие игнорирует штраф ветра, но получает дождь + туман");
  assert.equal(lasAtk.reduce((s, m) => s + m.mod, 0), -30);

  const awareMods = collectWeatherTestMods(actor, { skillKey: "awareness" }, { env: multiEnv, worldEnabled: true });
  assert.equal(awareMods.length, 3);
  assert.equal(awareMods.reduce((s, m) => s + m.mod, 0), -40);

  const sum = weatherPenaltySummary(multiEnv, "normal");
  assert.equal(sum.profiles.length, 3);
  assert.ok(sum.items.some(i => i.label.startsWith("Дождь:")));
  assert.ok(sum.items.some(i => i.label.startsWith("Туман:")));

  // 4. Комбинированная слэш-команда /погода дождь + туман
  const prevGame = globalThis.game;
  try {
    globalThis.game = { user: { isGM: true } };
    const comboHits = matchSlashCommands("/погода дождь + туман");
    assert.ok(comboHits.some(h => h.id === "slash:wx:combo:rain_fog"), "/погода дождь + туман должна предлагать комбинацию");
    const addHits = matchSlashCommands("/погода +ветер");
    assert.ok(addHits.some(h => h.id === "slash:wx:combo:wind"), "/погода +ветер должна предлагать добавление к текущей погоде");
  } finally {
    globalThis.game = prevGame;
  }
});
