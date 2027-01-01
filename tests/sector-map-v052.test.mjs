import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { buildSilenceReachBlueprint } from "../module/apps/sector/preset-silence-reach.mjs";
import { BRAND_FOLDERS, TWILIGHT_HOOK_NPCS, ensureTwilightHookNPCs } from "../module/apps/sector/twilight-hook-npcs.mjs";
import { splitName, placeArea, inPoly } from "../module/apps/sector/geometry.mjs";
import { planCourse } from "../module/apps/sector-fleet.mjs";
import { objectSprite, bodyLook } from "../module/apps/sector-system.mjs";
import {
  BODY_TYPES, STAR_CLASSES, WORLD_CLASSES, WORLD_ENVIRONMENTS,
  TITHE_GRADES, XENOS_SPECIES, IMP_CATEGORIES,
  ruinUpdate, generateSystem, completeSystemPlan
} from "../module/constants/star-system.mjs";
import { impTooltip, titheLabel } from "../module/constants/star-view.mjs";
import { prepareStarSystemData } from "../module/data/derived/star-system.mjs";
import { extractLiveInputs } from "../module/apps/protectorate-engine.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function assetExists(relFromSystem) {
  const clean = String(relFromSystem || "")
    .split("?")[0]
    .replace(/^\/?systems\/warhammer-dbc\//, "");
  return fs.existsSync(path.join(ROOT, clean));
}

function withFoundryStub(fn) {
  const prevFoundry = globalThis.foundry;
  const prevConst = globalThis.CONST;
  let seq = 1;
  globalThis.foundry = {
    ...(prevFoundry || {}),
    utils: {
      ...(prevFoundry?.utils || {}),
      randomID: (n = 16) => String(seq++).padStart(n, "0")
    }
  };
  globalThis.CONST = {
    ...(prevConst || {}),
    DOCUMENT_OWNERSHIP_LEVELS: { NONE: 0, LIMITED: 1, OBSERVER: 2, OWNER: 3 }
  };
  try {
    return fn();
  } finally {
    if (prevFoundry === undefined) delete globalThis.foundry;
    else globalThis.foundry = prevFoundry;
    if (prevConst === undefined) delete globalThis.CONST;
    else globalThis.CONST = prevConst;
  }
}

test("v0.5.2 Sector Preset: buildSilenceReachBlueprint целостен по структуре, органической геометрии, перечислениям и ассетам", () => {
  const bp = withFoundryStub(() => buildSilenceReachBlueprint());
  assert.equal(bp.sector.name, "Предел Безмолвия");
  assert.equal(bp.width, 2400);
  assert.equal(bp.height, 2100);
  assert.equal(bp.subsectors.length, 6);
  assert.equal(bp.zones.length, 10);
  assert.ok(bp.zones.some(z => z.gmOnly), "Должна быть скрытая ГМ-зона опасности");
  assert.equal(bp.labels.length, 6);
  assert.equal(bp.systems.length, 27);
  assert.equal(bp.routes.length, 40);
  assert.ok(bp.routes.filter(r => r[4]).length >= 6, "В пресете должны быть скрытые ГМ-маршруты");

  // Все системы обязаны лежать строго внутри органического контура сектора и своего субсектора
  const subByName = new Map(bp.subsectors.map(sb => [sb.name, sb]));
  for (const s of bp.systems) {
    assert.ok(inPoly(s.pos, bp.sector.poly), `Система ${s.name} должна лежать внутри контура сектора`);
    const sb = subByName.get(s.region);
    assert.ok(sb && inPoly(s.pos, sb.poly), `Система ${s.name} должна лежать внутри субсектора ${s.region}`);
  }
  for (let i = 0; i < bp.subsectors.length; i++) {
    for (let j = i + 1; j < bp.subsectors.length; j++) {
      const a = bp.subsectors[i].labelPos, b = bp.subsectors[j].labelPos;
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      assert.ok(d >= 320, `Подписи субсекторов ${bp.subsectors[i].name} и ${bp.subsectors[j].name} слишком близко (${d.toFixed(0)}px)`);
    }
  }

  const sysKeys = new Set(bp.systems.map(s => s.key));
  for (const r of bp.routes) {
    assert.ok(sysKeys.has(r[0]) && sysKeys.has(r[1]), `Маршрут ссылается на несуществующую систему: ${r[0]} -> ${r[1]}`);
  }

  for (const s of bp.systems) {
    const items = s.actorData?.items;
    assert.ok(Array.isArray(items) && items.length > 0, `Система ${s.name} должна иметь небесные тела`);
    for (const b of items) {
      const d = b.system || {};
      if (d.bodyType) assert.ok(BODY_TYPES[d.bodyType], `Невалидный bodyType ${d.bodyType} у ${b.name}`);
      if (d.starClass) assert.ok(STAR_CLASSES[d.starClass], `Невалидный starClass ${d.starClass} у ${b.name}`);
      if (d.worldClass) assert.ok(WORLD_CLASSES[d.worldClass], `Невалидный worldClass ${d.worldClass} у ${b.name}`);
      if (d.worldEnv) assert.ok(WORLD_ENVIRONMENTS[d.worldEnv], `Невалидный worldEnv ${d.worldEnv} у ${b.name}`);
      if (d.tithe) assert.ok(TITHE_GRADES[d.tithe], `Невалидный tithe ${d.tithe} у ${b.name}`);
      if (d.xenosSpecies) assert.ok(XENOS_SPECIES[d.xenosSpecies], `Невалидный xenosSpecies ${d.xenosSpecies} у ${b.name}`);
      for (const im of (d.improvements || [])) {
        if (im.cat) assert.ok(IMP_CATEGORIES[im.cat], `Невалидный imp.cat ${im.cat} у ${b.name}`);
      }
      if (b.img && String(b.img).includes("systems/warhammer-dbc/")) {
        assert.ok(assetExists(b.img), `Отсутствует ассет ${b.img} у ${b.name}`);
      }
    }
  }

  // Проверяем все пути к ассетам в файле пресета (локации Сумеречного Крюка и иконки)
  const presetSrc = fs.readFileSync(path.join(ROOT, "module/apps/sector/preset-silence-reach.mjs"), "utf8");
  const refs = [...presetSrc.matchAll(/systems\/warhammer-dbc\/assets\/[a-zA-Z0-9_./-]+\.(?:webp|svg|png)/g)].map(m => m[0]);
  assert.ok(refs.length >= 5, "Пресет должен ссылаться на локации Сумеречного Крюка");
  for (const ref of new Set(refs)) {
    assert.ok(assetExists(ref), `Отсутствует файл ассета из пресета: ${ref}`);
  }
  assert.match(presetSrc, /rawAtlas\?\.sectors\?\.length/, "installSilenceReachSector обязан подтверждать перезапись чужого сектора");
});

test("v0.5.2 Twilight Hook NPCs: 12 NPC, все 24 портрета/токена на диске, 1.5x токены и GM-guard", async () => {
  assert.equal(BRAND_FOLDERS.length, 3);
  assert.equal(TWILIGHT_HOOK_NPCS.length, 12);

  for (const npc of TWILIGHT_HOOK_NPCS) {
    assert.ok(assetExists(`assets/sector/npcs/twilight-hook/portraits/${npc.key}.webp`), `Отсутствует портрет NPC ${npc.key}`);
    assert.ok(assetExists(`assets/sector/npcs/twilight-hook/tokens/${npc.key}.webp`), `Отсутствует токен NPC ${npc.key}`);
  }
  const kormalek = TWILIGHT_HOOK_NPCS.find(n => n.key === "kormalek");
  const grokk = TWILIGHT_HOOK_NPCS.find(n => n.key === "grokk");
  assert.equal(kormalek?.tokenDim, 1.5, "Астартес обязан иметь токен 1.5x1.5");
  assert.equal(grokk?.tokenDim, 1.5, "Огрин обязан иметь токен 1.5x1.5");

  const prevGame = globalThis.game;
  try {
    globalThis.game = { user: { isGM: false } };
    const res = await ensureTwilightHookNPCs();
    assert.deepEqual(res, [], "Не-ГМ не должен создавать NPC Сумеречного Крюка");
  } finally {
    if (prevGame === undefined) delete globalThis.game;
    else globalThis.game = prevGame;
  }
});

test("v0.5.2 Geometry: splitName(minLen) и двухпроходный placeArea со soft fallback", () => {
  assert.deepEqual(splitName("Короткое Имя", 16), ["Короткое Имя"]);
  assert.equal(splitName("Восточный Предел", 9).length, 2);

  const roomy = [[0, 0], [300, 0], [300, 200], [0, 200]];
  const p1 = placeArea("Субсектор Сигма", roomy, [], 1, 18, 10, 0.62);
  assert.ok(p1 && p1.rect && p1.lines.length >= 1, "Свободный полигон должен размещать подпись");

  // Узкий полигон, где строгий проход не помещает всю рамку внутрь, но центр внутри и нет перекрытий
  const narrow = [[0, 0], [80, 0], [80, 28], [0, 28]];
  const p2 = placeArea("Длинное Название Зоны", narrow, [], 1, 14, 8.5, 0.62);
  assert.ok(p2, "Двухпроходный placeArea должен находить soft-fallback внутри узкого полигона");
  assert.ok(inPoly([p2.x, p2.y], narrow), "Центр размещённой подписи обязан лежать внутри полигона");
});

test("v0.5.2 Painted Sprites & System Look: objectSprite возвращает существующие WebP для всех классов объектов", () => {
  assert.ok(assetExists("assets/sector/sprites/mandeville-0.webp"), "Спрайт точки Мандевилля обязан существовать");

  const cases = [
    { name: "Врата", system: { bodyType: "warpGate", scouted: true } },
    { name: "Аномалия", system: { bodyType: "anomaly", scouted: true } },
    { name: "Сигнал", system: { bodyType: "signal", scouted: true } },
    { name: "Скиталец", system: { bodyType: "derelict", allegiance: "abandoned", scouted: true } },
    { name: "Халк Хаоса", system: { bodyType: "derelict", allegiance: "chaos", scouted: true } },
    { name: "Станция Имп", system: { bodyType: "station", allegiance: "imperial", scouted: true } },
    { name: "Станция Мех", system: { bodyType: "station", allegiance: "mechanicus", scouted: true } },
    { name: "Станция Хаос", system: { bodyType: "station", allegiance: "chaos", scouted: true } },
    { name: "Станция Друк", system: { bodyType: "station", allegiance: "xenos", xenosSpecies: "darkEldar", scouted: true } },
    { name: "Станция Тау", system: { bodyType: "station", allegiance: "xenos", xenosSpecies: "tau", scouted: true } },
    { name: "Станция Пират", system: { bodyType: "station", allegiance: "humans", stationType: "Пиратский причал", scouted: true } },
    { name: "Пояс", system: { bodyType: "asteroidBelt", scouted: true } },
    { name: "Пояс Обломков", system: { bodyType: "asteroidBelt", description: "обломки кораблей", scouted: true } },
    { name: "Ледяной Пояс", system: { bodyType: "asteroidBelt", description: "лёд и кристаллы", scouted: true } },
    { name: "Пылевое облако", system: { bodyType: "dustCloud", scouted: true } },
    { name: "Радиационное поле", system: { bodyType: "radiationField", scouted: true } },
    { name: "Грави-течение", system: { bodyType: "gravityRiptide", scouted: true } }
  ];

  for (const item of cases) {
    const sp = objectSprite(item, false);
    assert.ok(sp && sp.includes("/systems/warhammer-dbc/assets/sector/sprites/"), `Нет спрайта для ${item.name}: ${sp}`);
    assert.ok(assetExists(sp), `Спрайт отсутствует на диске: ${sp}`);
  }

  // Маскированный сигнал без разведки должен показывать signal-0.webp игроку
  assert.ok(objectSprite({ name: "Секрет", system: { bodyType: "anomaly", signal: true, scouted: false } }, false).endsWith("signal-0.webp"));

  // bodyLook: лавовый мир получает огненную атмосферу и текстуру lava, густонаселённый мир — огни городов
  const lava = bodyLook({ bodyType: "planet", climate: "burning", worldEnv: "dead", atmospherePresence: "moderate" }, "ignis");
  assert.equal(lava.kind, "lava");
  assert.equal(lava.atm, "#e06a38");
  const hive = bodyLook({ bodyType: "planet", worldClass: "hive", population: { size: "миллиарды" } }, "hive1");
  assert.ok(hive.lights.includes("lights-dense-"), `Мир-улей обязан иметь плотные огни городов: ${hive.lights}`);
});

test("v0.5.2 Fleet & Socket Auth: planCourse учитывает kindMult и тонкие штормы (40 шагов), 0 raw game.socket.emit", () => {
  const prevGame = globalThis.game;
  try {
    globalThis.game = { user: { isGM: true } };
    // Тонкий вертикальный варп-шторм шириной 18px поперёк длинного перелёта (пропускался бы грубой сеткой)
    const thinStorm = [[491, -100], [509, -100], [509, 100], [491, 100]];
    const nodes = {
      s1: { id: "s1", name: "Альфа", pos: [0, 0], region: "R1" },
      s2: { id: "s2", name: "Бета", pos: [1000, 0], region: "R1" }
    };
    const stableCourse = planCourse(
      { A: { routes: [{ id: "r1", a: "s1", b: "s2", kind: "stable" }], zones: [{ kind: "warpstorm", name: "Узкий шторм", poly: thinStorm }] }, nodes, inPoly },
      "s1", "s2"
    );
    const unchartedCourse = planCourse(
      { A: { routes: [], zones: [] }, nodes, inPoly },
      "s1", "s2", { direct: true }
    );
    assert.equal(stableCourse.legs[0].hazards.length, 1, "40-шаговая проверка должна ловить тонкий варп-шторм поперёк маршрута");
    assert.equal(unchartedCourse.legs[0].est[0], stableCourse.legs[0].est[0] * 3, "Неизведанный путь должен умножать оценку времени на x3");
    assert.equal(unchartedCourse.legs[0].est[1], stableCourse.legs[0].est[1] * 3);
  } finally {
    if (prevGame === undefined) delete globalThis.game;
    else globalThis.game = prevGame;
  }

  // Безопасность v0.5.1: ни одного сырого game.socket.emit, только sendGmRequest + Navigator guard
  const fleetSrc = fs.readFileSync(path.join(ROOT, "module/apps/sector-fleet.mjs"), "utf8");
  const ctxSrc = fs.readFileSync(path.join(ROOT, "module/apps/sector/systems-ctx.mjs"), "utf8");
  assert.equal(fleetSrc.includes("game.socket.emit"), false, "sector-fleet.mjs не должен использовать сырой game.socket.emit");
  assert.equal(ctxSrc.includes("game.socket.emit"), false, "systems-ctx.mjs не должен использовать сырой game.socket.emit");
  assert.match(fleetSrc, /sendGmRequest\("sectorFleet",\s*\{\s*op:\s*"auspex"/, "Ауспекс игрока обязан идти через sendGmRequest");
  assert.match(ctxSrc, /data\.op === "auspex"/, "systems-ctx.mjs обязан обрабатывать аутентифицированный op: auspex");
  assert.match(fleetSrc, /if\s*\(!nav && !game\.user\.isGM\)/, "surveyRoute обязан сохранять требование Навигатора из v0.5.1");
});

test("v0.5.2 Star System, View, Derived & Protectorate Fixes", () => {
  // ruinUpdate очищает устаревшие поля колонии
  const ruined = ruinUpdate({
    bodyType: "planet",
    allegiance: "imperial",
    presence: "Улей Примус",
    worldClass: "hive",
    tithe: "exactis",
    dynasty: "Винтерскейл",
    population: { species: "люди", size: "миллиарды" }
  });
  assert.equal(ruined["system.worldClass"], "");
  assert.equal(ruined["system.tithe"], "");
  assert.deepEqual(ruined["system.titheExempt"], []);
  assert.equal(ruined["system.dynasty"], "");
  assert.equal(ruined["system.xenosSpecies"], "");
  assert.deepEqual(ruined["system.improvements"], []);
  assert.equal(ruined["system.resources.manpower"], 0);

  // generateSystem помечает звёзды как scouted: true
  const gen = withFoundryStub(() => generateSystem({ name: "Тест-Система" }));
  const stars = gen.bodies.filter(i => i.system.bodyType === "star");
  assert.ok(stars.length >= 1);
  assert.ok(stars.every(st => st.system.scouted === true), "Звёзды при генерации должны быть scouted: true");

  // completeSystemPlan корректно отрабатывает для heretics и xenos (с передачей xenosSpecies)
  const plan = withFoundryStub(() => completeSystemPlan({
    inhabitants: ["heretics"],
    starId: "star1",
    main: { id: "b1", name: "Планета", system: { bodyType: "planet", allegiance: "heretics", habitability: "verdant", size: "medium" } }
  }));
  assert.ok(Array.isArray(plan.create));

  // impTooltip экранирует HTML в описании, titheLabel скрывает Aptus Non у пустых/заброшенных миров
  const tip = impTooltip({ name: "Форт", desc: "<img src=x onerror=alert(1)>", res: {} });
  assert.equal(tip.includes("<img"), false, "impTooltip обязан экранировать HTML-инъекции в desc");
  assert.ok(tip.includes("&lt;img"));
  assert.equal(titheLabel({ bodyType: "planet", allegiance: "", tithe: "" }), "");
  assert.equal(titheLabel({ bodyType: "planet", allegiance: "abandoned", tithe: "aptusNon" }), "");
  assert.equal(titheLabel({ bodyType: "planet", allegiance: "imperial", tithe: "" }), "Aptus Non");
  assert.equal(titheLabel({ bodyType: "station", allegiance: "imperial", tithe: "exactis" }), "");

  // prepareStarSystemData не складывает weapons из военных улучшений в производство системы
  const fakeActor = {
    system: {},
    items: [{
      type: "celestialBody",
      system: {
        bodyType: "planet",
        resources: { weapons: 10, ore: 5 },
        improvements: [
          { cat: "military", res: { weapons: 25, manpower: 4 } },
          { cat: "production", res: { weapons: 15 } }
        ]
      }
    }]
  };
  prepareStarSystemData(fakeActor);
  assert.equal(fakeActor.system.derived.resources.weapons, 25, "Военное улучшение тратит оружие (25 не должно добавляться), итог 10 + 15 = 25");
  assert.equal(fakeActor.system.derived.resources.manpower, 4);

  // protectorate-engine.mjs: starClass берётся из star-айтема, а секретные улучшения проверяют im.secret + s.revealed
  const prevGame = globalThis.game;
  try {
    const fakeSys = {
      id: "sys1",
      type: "starSystem",
      name: "Звезда",
      visible: true,
      system: {
        inProtectorate: true,
        dominantStar: "Огненное Око", // display name, NOT starClass enum!
        region: "Тест"
      },
      items: [
        { id: "st1", type: "celestialBody", name: "Огненное Око", system: { bodyType: "star", starClass: "yellow" } },
        {
          id: "pl1", type: "celestialBody", name: "Колония", system: {
            bodyType: "planet", allegiance: "rogueTrader", scouted: true, revealed: false,
            population: { size: "миллионы" }, resources: { ore: 20 },
            improvements: [
              { id: "im1", name: "Шахта", cat: "extraction", res: { ore: 10 }, secret: false },
              { id: "im2", name: "Тайный бункер", cat: "extraction", res: { archeotech: 50 }, secret: true }
            ]
          }
        }
      ]
    };
    globalThis.game = {
      user: { isGM: false },
      actors: [fakeSys],
      settings: { get: (_ns, k) => (k === "protectorateCapital" ? "sys1" : k === "protectorateOtherCosts" ? 0 : k === "protectorateContracts" ? [] : {}) }
    };
    const live = extractLiveInputs();
    assert.equal(live.systems[0].starClass, "yellow", "starClass обязан браться из айтема звезды, а не из имени dominantStar");
    assert.equal(live.systems[0].bodies[0].improvements.length, 1, "Нераскрытое secret-улучшение не должно утекать не-ГМ игроку");
    assert.equal(live.systems[0].bodies[0].improvements[0].id, "im1");
  } finally {
    if (prevGame === undefined) delete globalThis.game;
    else globalThis.game = prevGame;
  }
});

test("v0.5.2 Architecture, CSS Bundling & Boot Guards", () => {
  // sector-drawer <= 220 строк и без runtime <link> инъекции
  const drawerSrc = fs.readFileSync(path.join(ROOT, "module/apps/sector-drawer.mjs"), "utf8");
  assert.ok(drawerSrc.split(/\r?\n/).length <= 220, "sector-drawer.mjs обязан оставаться <= 220 строк");
  assert.equal(drawerSrc.includes("sector-polish.css"), false, "sector-drawer.mjs не должен инжектить <link> на sector-polish.css");

  // sector-polish.css импортирован в warhammer-dbc.css, НЕ указан в system.json и не содержит Section 13 .wh-item-picker-dialog
  const polishCss = fs.readFileSync(path.join(ROOT, "styles/sector-polish.css"), "utf8");
  const entryCss = fs.readFileSync(path.join(ROOT, "styles/warhammer-dbc.css"), "utf8");
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "system.json"), "utf8"));
  assert.ok(entryCss.includes('@import url("sector-polish.css");'));
  assert.equal(manifest.styles.includes("styles/sector-polish.css"), false, "sector-polish.css должен бандлиться через warhammer-dbc.css");
  assert.equal(polishCss.includes(".wh-item-picker-dialog"), false, "Section 13 (.wh-item-picker-dialog) должна быть вырезана");

  // tokens.mjs не затирает явный discovered: true у пресетных систем
  const tokensSrc = fs.readFileSync(path.join(ROOT, "module/boot/tokens.mjs"), "utf8");
  assert.match(tokensSrc, /data\?\.system\?\.discovered === undefined/);

  // editor-wire.mjs импортирует preset-silence-reach.mjs только динамически и сохраняет isContentEditable guard
  const wireSrc = fs.readFileSync(path.join(ROOT, "module/apps/sector/editor-wire.mjs"), "utf8");
  assert.equal(/^import\s+.*preset-silence-reach/m.test(wireSrc), false, "preset-silence-reach.mjs нельзя импортировать статически");
  assert.match(wireSrc, /await import\("\.\/preset-silence-reach\.mjs"\)/);
  assert.match(wireSrc, /isContentEditable/);

  // Элементы карты сектора и подписи слоя системы не раздуваются при скролле (фиксированный базовый k и 1:1 screen-space HD-камера с --inv = 1)
  const mapSvgSrc = fs.readFileSync(path.join(ROOT, "module/apps/sector/map-svg.mjs"), "utf8");
  const mapCamSrc = fs.readFileSync(path.join(ROOT, "module/apps/sector/map-camera.mjs"), "utf8");
  assert.match(mapSvgSrc, /const baseView = fitViewRect\(A\);\s*const k = svgScale\(svg, baseView\);/);
  assert.match(mapCamSrc, /host\.style\.setProperty\("--inv", "1"\);/);
  assert.match(mapCamSrc, /projectSystemScene/);
});
