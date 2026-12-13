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
  isWeatherPenaltiesEnabled,
  listSceneShelterRegions,
  getShelterStatusForActor,
  collectWeatherTestMods,
  collectWeatherAttackMods,
  weatherPenaltySummary
} from "../module/constants/weather-fx.mjs";
import { defaultEnv, normalizeEnv, envView } from "../module/constants/environment.mjs";
import { registerWeatherShelterBehavior } from "../module/weather/shelter-behavior.mjs";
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
