import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  SPLICE_ADAPTATION_GROUPS, SPLICE_ADAPTATIONS, SPLICE_ADAPTATION_BY_KEY,
  SPLICE_UNNATURAL_STATS, computeSpliceSummary, spliceResolvedTraits
} from "../module/constants/splice-adaptations.mjs";
import { RACES, SUBRACE_DATA } from "../module/constants/races.mjs";
import { TRAIT_LIBRARY } from "../module/constants/traits-library.mjs";
import { TALENT_LIBRARY } from "../module/constants/talents-library.mjs";
import { AELDARI_WEAPONS } from "../module/constants/aeldari-weapons.mjs";
import { AZURIANE_PATHS } from "../module/constants/aeldari-paths.mjs";
import { PATH_BOOK } from "../module/constants/aeldari-path-book.mjs";
import { GROUP_SKILL_SPECIALTIES, SKILL_SPECIALTY_RU } from "../module/constants/skills.mjs";
import { CARGO_QUALITY } from "../module/constants/ship.mjs";
import { QUALITY_LABELS } from "../module/constants/ship-quality.mjs";
import { PATH_START_STEPS, PATH_STEP_COST } from "../module/apps/chargen/constants.mjs";
import {
  W, H, MIN_W, MAX_W, MIN_H, MAX_H, CANVAS_PRESETS,
  clampSize, atlasSize, fitViewRect, maxZoomW, distScale,
  blankAtlas, listAtlasEntries, resolveActiveAtlasId, readAtlasFromEnvelope,
  writeAtlasIntoEnvelope, createAtlasInEnvelope, deleteAtlasFromEnvelope,
  setPrimaryAtlasInEnvelope, dedupeShipAcrossAtlases, mergeRoutesAndShips,
  purgeActorFromEnvelope, resizeAtlasData
} from "../module/apps/sector/atlas-store.mjs";
import { legFormula } from "../module/apps/sector-fleet.mjs";
import { placeArea } from "../module/apps/sector/geometry.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("v0.5.3 Bug 1: Сплайсы — 16 адаптаций, обмен Fast Learner (15→10→5→0), Нестабильный Геном (+1..+4) и Unnatural (2)", () => {
  assert.equal(SPLICE_ADAPTATION_GROUPS.length, 4);
  assert.equal(SPLICE_ADAPTATIONS.length, 16);
  assert.deepEqual(SPLICE_UNNATURAL_STATS, ["s", "t", "ag", "per"]);
  assert.equal(Object.keys(SPLICE_ADAPTATION_BY_KEY).length, 16);

  const base = { sensory: "tracker", defensive: "amphibian", offensive: "massiveMaw" };
  assert.equal(computeSpliceSummary(base, []).fastLearnerRating, 15);
  assert.equal(computeSpliceSummary(base, []).unstableGenomeBonus, 1);
  assert.equal(computeSpliceSummary(base, ["regeneration"]).fastLearnerRating, 10);
  assert.equal(computeSpliceSummary(base, ["regeneration", "shapeshifter"]).fastLearnerRating, 5);
  assert.equal(computeSpliceSummary(base, ["regeneration", "shapeshifter", "venomousClaws"]).fastLearnerRating, 0);
  assert.equal(computeSpliceSummary(base, ["regeneration", "shapeshifter", "venomousClaws"]).unstableGenomeBonus, 4);

  // При 3 доп. адаптациях Fast Learner полностью убирается, Unnatural заменяется на выбранный стат, а 6 адаптаций создаются
  const resolved = spliceResolvedTraits(RACES.splice.traits, {
    base,
    extras: ["regeneration", "shapeshifter", "venomousClaws"],
    unnatural: "ag"
  });
  assert.equal(resolved.some(t => /Fast Learner/i.test(t.name)), false, "При 3 доп. адаптациях Fast Learner (0%) должен быть удалён");
  const unnat = resolved.find(t => t.effects?.charBonusStat === "ag" && t.effects?.charBonusValue === 2);
  assert.ok(unnat, "Выбранная характеристика Unnatural (2) должна получать charBonusStat: 'ag', charBonusValue: 2");
  const ug = resolved.find(t => /Unstable Genome/i.test(t.name));
  assert.ok(ug && /\+4/.test(ug.benefit), "Нестабильный Геном должен отражать +4 при 3 доп. адаптациях");
  assert.ok(resolved.some(t => /Регенерация/.test(t.name)), "Выбранные адаптации должны попадать в итоговые черты");

  // Проверяем синхронизацию traits-library.mjs
  const libUg = TRAIT_LIBRARY.find(t => /^Unstable Genome/i.test(t.name));
  assert.ok(libUg && !/повышает Fast Learner/i.test(libUg.system.benefit), "Unstable Genome в traits-library не должен противоречить races.mjs");
});

test("v0.5.3 Bug 2: Artisan с заглавной буквы и Arts.Q во всех таблицах качества + 5 колонок в Мастерской", () => {
  const craftSrc = fs.readFileSync(path.join(ROOT, "module/apps/craft-workshop.mjs"), "utf8");
  const craftCss = fs.readFileSync(path.join(ROOT, "styles/cog/cog-craft.css"), "utf8");
  assert.match(craftSrc, /artisan:\s*"Artisan"/, "QUALITY_SHORT должен содержать artisan: 'Artisan'");
  assert.match(craftCss, /\.cwx-seg\s*\{[^}]*repeat\(5,/s, ".cwx-seg должен отображать 5 колонок в один ряд");

  assert.equal(CARGO_QUALITY.artisan, "Arts.Q");
  assert.equal(QUALITY_LABELS.artisan, "Arts.Q");

  for (const [rel, pattern] of [
    ["module/apps/veil/defile.mjs", /ITEM_QUALITY/],
    ["module/sheets/helpers/combat-gear.mjs", /artisan:\s*"Arts\.Q"/],
    ["module/apps/surgeon.mjs", /artisan:\s*"Arts\.Q"/],
    ["module/sheets/character/powers.mjs", /artisan:\s*"Arts\.Q"/],
    ["templates/item/parts/drug/drug-core.hbs", /eq system\.quality "artisan"/],
    ["module/apps/ship-forge.mjs", /artisan:\s*"Artisan"/]
  ]) {
    const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
    assert.match(src, pattern, `${rel} обязан корректно форматировать качество artisan`);
  }
});

test("v0.5.3 Bug 3: Когитаторы — без мутации frozen this.options, с cogCastState в init и кнопкой взлома", () => {
  const cogSrc = fs.readFileSync(path.join(ROOT, "module/apps/cogitator/console.mjs"), "utf8");
  const cogHbs = fs.readFileSync(path.join(ROOT, "templates/apps/cogitator.hbs"), "utf8");
  const bootUiSrc = fs.readFileSync(path.join(ROOT, "module/boot/ui.mjs"), "utf8");

  assert.equal(/this\.options\.[a-zA-Z0-9_.]+\s*=/.test(cogSrc), false, "cogitator.mjs не должен мутировать замороженный this.options (Foundry v13/v14 crash)");
  assert.match(cogSrc, /get title\(\)/, "CogitatorConsole должен определять динамический геттер get title()");
  assert.match(cogHbs, /data-act="hack"/, "cogitator.hbs должен рендерить кнопку взлома в режиме просмотра");
  assert.match(bootUiSrc, /"cogCastState"/, "cogCastState обязан регистрироваться в eager boot (module/boot/ui.mjs)");
});

test("v0.5.3 Bug 4: Карта сектора — мультисекторность (v3 envelope), изменяемый холст до 8000×5000 и перформанс", () => {
  assert.equal(W, 2000);
  assert.equal(H, 1200);
  assert.ok(CANVAS_PRESETS.some(p => p.w === 4800 && p.h === 3000), "Должен быть пресет под Каликсиду 4800×3000");

  // Clamping & distScale
  assert.deepEqual(clampSize(100, 99999), { w: MIN_W, h: MAX_H });
  assert.deepEqual(clampSize(99999, 100), { w: MAX_W, h: MIN_H });
  assert.equal(distScale(null), 1);
  assert.equal(distScale({ width: 2000, height: 1200 }), 1);
  assert.ok(distScale({ width: 4800, height: 3000 }) > 2.3);
  assert.ok(maxZoomW({ width: 4800, height: 3000 }) >= 8160);

  // Legacy flat atlas backwards compatibility
  const legacy = { ...blankAtlas(), pos: { s1: [500, 400] }, ships: { sh1: { sys: "s1", body: "", dayAcc: 3 } }, routes: [{ id: "r1", a: "s1", b: "s2", kind: "stable" }] };
  const entries1 = listAtlasEntries(legacy, { isGM: true, defaultName: "Старый Сектор" });
  assert.equal(entries1.length, 1);
  assert.equal(entries1[0].name, "Старый Сектор");
  assert.equal(resolveActiveAtlasId(legacy, "nonexistent", { isGM: true }), entries1[0].id);

  // Multi-sector CRUD, gmOnly visibility, ship deduplication, merged Protectorate, actor purge
  const created = createAtlasInEnvelope(legacy, { name: "Каликсида", width: 4800, height: 3000, gmOnly: true });
  const env2 = created.raw;
  assert.equal(listAtlasEntries(env2, { isGM: true }).length, 2);
  assert.equal(listAtlasEntries(env2, { isGM: false }).length, 1, "Скрытый gmOnly-сектор не должен быть виден игрокам");

  const calixis = readAtlasFromEnvelope(env2, created.id);
  assert.deepEqual(atlasSize(calixis), { w: 4800, h: 3000 });
  assert.ok(fitViewRect(calixis).w >= 4800);

  // Dedupe ship preserves dayAcc
  const deduped = dedupeShipAcrossAtlases(env2, created.id, "sh1");
  assert.equal(deduped.dayAcc, 3);
  assert.equal(readAtlasFromEnvelope(deduped.raw, entries1[0].id).ships.sh1, undefined);

  // Add route & ship in Calixis, verify mergeRoutesAndShips sees BOTH sectors
  calixis.routes.push({ id: "r2", a: "c1", b: "c2", kind: "perilous" });
  calixis.ships.sh2 = { sys: "c1", body: "" };
  const env3 = writeAtlasIntoEnvelope(env2, created.id, calixis);
  const merged = mergeRoutesAndShips(env3);
  assert.equal(merged.routes.length, 2);
  assert.ok(merged.ships.sh1 && merged.ships.sh2);

  // Promote secondary to primary & delete secondary & refuse deleting last sector
  const promoted = setPrimaryAtlasInEnvelope(env3, created.id);
  assert.equal(atlasSize(promoted).w, 4800);
  const purged = purgeActorFromEnvelope(promoted, "sh1", "ship");
  assert.equal(purged.changed, true);
  assert.equal(mergeRoutesAndShips(purged.raw).ships.sh1, undefined);
  const afterDel = deleteAtlasFromEnvelope(promoted, entries1[0].id);
  assert.equal(listAtlasEntries(afterDel, { isGM: true }).length, 1);
  assert.equal(listAtlasEntries(deleteAtlasFromEnvelope(afterDel, created.id), { isGM: true }).length, 1, "Нельзя удалить последний сектор");

  // Resize modes: center, scale, topleft + clippedCount
  const baseA = { ...blankAtlas({ width: 2000, height: 1200 }), pos: { a: [1000, 600], edge: [1950, 1150] } };
  const rCenter = resizeAtlasData(baseA, 4000, 2400, "center");
  assert.deepEqual(rCenter.atlas.pos.a, [2000, 1200]);
  const rScale = resizeAtlasData(baseA, 4000, 2400, "scale");
  assert.deepEqual(rScale.atlas.pos.a, [2000, 1200]);
  const rTop = resizeAtlasData(baseA, 1500, 1000, "topleft");
  assert.deepEqual(rTop.atlas.pos.a, [1000, 600]);
  assert.ok(rTop.clippedCount > 0, "Уменьшение с обрезкой edge должно считать clippedCount > 0");

  // Scaled legFormula keeps 2000x1200 identical and scales proportionally on 4800x3000
  const nearBig = legFormula({ pos: [0, 0], region: "R1" }, { pos: [450, 0], region: "R1" }, { width: 4800, height: 3000 });
  assert.equal(nearBig.formula, "1d5", "На карте Каликсиды 4800×3000 расстояние 450px внутри субсектора остаётся коротким (1d5)");

  // placeArea perf on huge subsector zoomed in (k=0.25)
  const t0 = Date.now();
  const hugePoly = [[0, 0], [3000, 0], [3000, 2000], [0, 2000]];
  assert.ok(placeArea("Сектор Каликсида", hugePoly, [], 0.25, 20, 10, 0.62));
  assert.ok(Date.now() - t0 < 200, "placeArea на большом субсекторе должен работать быстро без подвисаний");

  // sector-drawer line cap
  const drawerLines = fs.readFileSync(path.join(ROOT, "module/apps/sector-drawer.mjs"), "utf8").split(/\r?\n/).length;
  assert.ok(drawerLines <= 220, `sector-drawer.mjs обязан оставаться <= 220 строк (сейчас ${drawerLines})`);
});

test("v0.5.3 Bug 5: Все 20 сюрикеновых (Азуриане) и 11 осколочных (Друкхари) орудий имеют Storm + Inaccurate", () => {
  const shurikenNames = [
    "Сюрикен Пистолет (Murehk)", "Спаренный Сюрикен Пистолет", "Сюрикен Арбалет",
    "Сюрикен Катапульта (Tuelean)", "Сюрикен Катапульта Мстителей", "Сюрикен Катапульта Хранитель Врат",
    "Сюрикен Катапульта Стража", "Сюрикен Винтовка", "Стрела Кхейна", "Гнев Азуриана",
    "Сюрикен Пушка", "Пылающие Звёзды Ваула", "Лук Курноуса", "Пистолет Провидца Рока",
    "Пистолет Небобежца", "Пистолет Провидца Войны", "Небесный Сюрикен Арбалет",
    "Песнь Иннеада", "Пистолет Рассекатель", "Шторм Клинков"
  ];
  const splinterNames = [
    "Осколочный Пистолет", "Осколочная Винтовка", "Осколкарабин", "Осколочная Пушка",
    "Измельчитель Осколков", "Осколочный Инфильтратор", "Стая Ос", "Осколкарабин «Удав»",
    "Осколочный Роевой Пистолет", "Осколочная Винтовка «Пробиватель»", "Осколочный Пистолет «Костолом»"
  ];
  for (const nm of [...shurikenNames, ...splinterNames]) {
    const w = AELDARI_WEAPONS.find(x => x.name === nm);
    assert.ok(w, `Не найдено оружие ${nm}`);
    const keys = (w.system.weaponProps || []).map(p => p.key);
    assert.ok(keys.includes("storm"), `${nm} обязан иметь свойство storm`);
    assert.ok(keys.includes("inaccurate"), `${nm} обязан иметь свойство inaccurate`);
  }
  const hqPistol = AELDARI_WEAPONS.find(x => x.name === "Сюрикен Пистолет Арлекинов");
  assert.ok(hqPistol);
  const hqKeys = hqPistol.system.weaponProps.map(p => p.key);
  assert.equal(hqPistol.system.penetration, 4);
  assert.ok(hqKeys.includes("eldarAccurate"));
  assert.equal(hqKeys.includes("storm"), false, "Пистолет Арлекинов — точечное оружие без Storm");
  assert.equal(hqKeys.includes("toxic"), false);
});

test("v0.5.3 Bug 6: Актуальные расовые черты и базовые характеристики Аэльдари", () => {
  // Азуриане
  assert.equal(RACES.azuriane.chars.ag, 30);
  assert.equal(RACES.azuriane.chars.per, 30);
  assert.equal(PATH_START_STEPS, 4);
  assert.deepEqual(PATH_STEP_COST, { novice: 1, next: 2, master: 3, lost: 4 });
  assert.ok(RACES.azuriane.traits.some(t => /Crystal Mind/i.test(t.name)));
  assert.equal(RACES.azuriane.traits.some(t => /Clear Mind/i.test(t.name)), false);
  assert.ok(RACES.azuriane.traits.some(t => /Stranger Among Human/i.test(t.name)));
  assert.equal(RACES.azuriane.traits.some(t => /^(Non Imperial|Speak Not)/i.test(t.name)), false);

  // Друкхари + Враки
  assert.equal(RACES.drukhari.chars.ag, 30);
  assert.equal(RACES.drukhari.chars.per, 30);
  assert.ok(RACES.drukhari.traits.some(t => /Stranger Among Human/i.test(t.name)));
  assert.ok(SUBRACE_DATA.wrack.archOnly.includes("drFreebooter") && SUBRACE_DATA.wrack.archOnly.includes("drKabalite"));

  // Экзодиты
  assert.equal(RACES.exodite.chars.t, 30);
  assert.equal(RACES.exodite.chars.ag, 30);
  assert.equal(RACES.exodite.chars.per, 35);
  assert.equal(RACES.exodite.bonusPoints, 7);
  assert.ok(RACES.exodite.traits.some(t => /Crystal Mind/i.test(t.name)));
  assert.ok(RACES.exodite.traits.some(t => /Stranger Among Human/i.test(t.name)));

  // Арлекины
  assert.equal(RACES.harlequin.chars.ws, 35);
  assert.equal(RACES.harlequin.chars.bs, 35);
  assert.equal(RACES.harlequin.chars.fel, 30);
  assert.equal(RACES.harlequin.traits.some(t => /Distorted Body/i.test(t.name)), false);
  assert.equal(RACES.harlequin.traits.some(t => t.effects?.initMod === 6), false);
});

test("v0.5.3 Bug 7: Путь Проклятия имеет полное описание и тултип, «Певцы Кости» без обрезки", () => {
  assert.ok(PATH_BOOK.damnation?.short?.length > 40, "PATH_BOOK.damnation.short обязан быть заполнен для тултипа");
  assert.ok(PATH_BOOK.damnation?.lore?.length > 100);
  assert.ok(PATH_BOOK.damnation?.special?.length > 40);
  assert.ok(PATH_BOOK.bonesinger.short.startsWith("Певцы Кости"), "bonesinger.short должен начинаться с «Певцы Кости»");
  assert.ok(PATH_BOOK.bonesinger.lore.startsWith("Певцы Кости"), "bonesinger.lore должен начинаться с «Певцы Кости»");

  // Все 41 путь Азуриан обязаны иметь непустое краткое описание для тултипа
  for (const key of Object.keys(AZURIANE_PATHS)) {
    assert.ok(PATH_BOOK[key]?.short?.trim().length > 10, `У пути ${key} отсутствует краткое описание short для тултипа`);
  }
});

test("v0.5.3 Bug 8 & 9: Оружейная Тренировка включает эльдарское оружие, а навыки — эльдарские Знания/Языки/Ремёсла", () => {
  const wt = TALENT_LIBRARY.find(t => /^Weapon Training\s*\//i.test(t.name));
  assert.ok(wt);
  for (const grp of ["Shuriken", "Splinter", "Darklight", "Monofilament", "Fusion", "Needler", "Prisma", "Wraithbone", "Vibro", "Primitive"]) {
    assert.ok(wt.system.specialization.includes(grp), `Weapon Training обязан содержать группу ${grp}`);
  }
  const sharedSrc = fs.readFileSync(path.join(ROOT, "module/sheets/character/shared.mjs"), "utf8");
  for (const ru of ["Сюрикеновое", "Осколочное", "Тёмносветовое", "Моносетевое", "Психокостяное"]) {
    assert.ok(sharedSrc.includes(ru), `_SPEC_RU обязан содержать перевод ${ru}`);
  }

  for (const s of ["Друкхари", "Экзодиты", "Кьонаш", "Ортос", "Саи'лантреш", "Риллиетанн", "Иннари", "Фиан"]) {
    assert.ok(GROUP_SKILL_SPECIALTIES.commonLore.includes(s), `commonLore должен включать ${s}`);
  }
  for (const s of ["Ксеносы (Аэльдари)", "Ксеносы (Друкхари)", "Аспекты", "Костопевцы", "Мон-Кей", "СеркамБелах"]) {
    assert.ok(GROUP_SKILL_SPECIALTIES.forbiddenLore.includes(s), `forbiddenLore должен включать ${s}`);
  }
  assert.ok(GROUP_SKILL_SPECIALTIES.scholasticLore.includes("Эльдарский Оккультизм"));
  for (const s of ["ЛамЭлданнар (Аэльдари)", "ЛамЭлданнар (Древний)", "ЛамЭлданнар (Друкхари)", "Ламбруитх"]) {
    assert.ok(GROUP_SKILL_SPECIALTIES.linguistics.includes(s), `linguistics должен включать ${s}`);
  }
  assert.equal(SKILL_SPECIALTY_RU.lambruith, "Ламбруитх");
  assert.equal(SKILL_SPECIALTY_RU.ynnari, "Иннари");
  assert.equal(SKILL_SPECIALTY_RU.fian, "Фиан");

  const dlgSrc = fs.readFileSync(path.join(ROOT, "module/sheets/character/dialogs.mjs"), "utf8");
  assert.match(dlgSrc, /(?:GROUP_SKILL_SPECIALTIES|buildGroupSkillSelectModel)/, "dialogs.mjs должен предлагать специализации из каталога навыков");
});

test("v0.5.4 UI CSS: кнопка «＋ Каталог» и кнопки «＋» в .panel-title не сжимаются в 18px и не вылезают по высоте", () => {
  const effCss = fs.readFileSync(path.join(ROOT, "styles/sheets/actor-effects.css"), "utf8");
  const advCss = fs.readFileSync(path.join(ROOT, "styles/cog/cog-advance.css"), "utf8");
  const cmpCss = fs.readFileSync(path.join(ROOT, "styles/cog/cog-components.css"), "utf8");
  assert.match(effCss, /\.talent-add-btn\s*\{[^}]*width:\s*auto;/s, ".talent-add-btn обязан иметь width: auto");
  assert.match(effCss, /\.talent-add-btn\s*\{[^}]*min-height:\s*0;/s, ".talent-add-btn обязан сбрасывать min-height: 0");
  assert.match(advCss, /\.advance-cog \.panel-title \.talent-add-btn\s*\{[^}]*white-space:\s*nowrap;/s);
  assert.match(cmpCss, /\.panel-title button\s*\{[^}]*min-height:\s*0;/s);
});
