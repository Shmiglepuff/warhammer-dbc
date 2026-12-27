// tests/uncovered-apps-and-v0834.test.mjs
// Покрытие ранее непокрытых топ-левел приложений (cyber-hack-console, token-variants,
// trade-market-editor, veil-overlay), рантайм-механики qualityVariant, детектора
// ReferenceError в validate-system.mjs и визуальных фиксов листа персонажа + Пульта ГМа.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { openCyberHackConsole } from "../module/apps/cyber-hack-console.mjs";
import { tokenVariants } from "../module/apps/token-variants.mjs";
import {
  loadWorldCustomMarkets,
  loadWorldHiddenMarkets,
  getActiveTradeMarkets,
  saveWorldMarket,
  deleteWorldMarket,
  toggleHideBuiltinMarket,
  restoreAllHiddenMarkets,
  hiddenBuiltinCount
} from "../module/apps/trade-market-editor.mjs";
import { VeilOverlay, stopVeilOverlay } from "../module/apps/veil-overlay.mjs";
import { resolveImplantEffects, formatImplantAutoChips } from "../module/constants/implant-mechanics.mjs";
import { qualityEffects } from "../module/constants/quality.mjs";
import { scanUndeclaredIdentifiers } from "../tools/validate-system.mjs";
import {
  isStaleChunkError,
  extractStaleChunkName
} from "../module/helpers/chunk-guard.mjs";
import {
  HUD_ICON_DIR,
  resolveHudWeaponIcon,
  resolveHudArmorIcon,
  resolveSheetItemIcon
} from "../module/helpers/hud-icons.mjs";
import {
  CRAFT_CATEGORIES,
  CRAFT_QUALITY,
  CRAFT_TOOLS,
  craftQualityDiff,
  craftQualityBankMult,
  bankFor,
  buildAvailableSkills,
  suggestOption,
  summonWraithbone,
  detectCraftTalents
} from "../module/constants/craft.mjs";
import { biomassFor, BIO_TEST_SKILLS } from "../module/constants/bio-lab.mjs";
import { specialtySame, specialtyMatches, ruSpecialty, SKILLS_DEF, GROUP_SKILLS_DEF } from "../module/constants/skills.mjs";
import { skillCatFor } from "../module/sheets/helpers/skill-affinity.mjs";
import { talentAffinityCat } from "../module/constants/advancement.mjs";
import { ruTalentEntry, ruGearString, ruSkillEntry, ruTraitEntry } from "../module/sheets/character/shared.mjs";
import { describeTraitEntry } from "../module/apps/chargen/tooltips.mjs";
import { creationGearDocAllowed } from "../module/sheets/character/creation/gear-rules.mjs";
import { gearNameRu } from "../module/constants/gear-localization.mjs";
import { LOYALIST_ORIGINS } from "../module/constants/loyalist-throne-data.mjs";
import { actorHomeworldKey, hasHomeworld } from "../module/constants/homeworlds.mjs";
import {
  gearPointCost,
  RACE_ART,
  ALIGNS,
  ARCH_GROUP_ORDER,
  archGroupOf,
  archSubgroupLabel,
  archetypesFor
} from "../module/apps/chargen/constants.mjs";
import { createTalentsFromList } from "../module/sheets/character/grant-lists.mjs";
import { buildBioCatalog, resolveBioSkillBase, checkBioEntryReqs } from "../module/apps/craft/bio-vm.mjs";
import { CAT_GROUPS } from "../module/apps/craft/project-vm.mjs";
import { sanitizeCraftProject } from "../module/apps/craft/store.mjs";
import {
  CHARGEN_RACE_PORTRAITS,
  racePortraitUrl,
  CHARGEN_SUBRACE_PORTRAITS,
  subracePortraitUrl,
  CHARGEN_ARCHETYPE_EMBLEMS,
  archetypeEmblemUrl,
  archetypeIcon
} from "../module/constants/chargen-iconography.mjs";
import { RACES, SUBRACES } from "../module/constants/races.mjs";
import { ARCHETYPES } from "../module/constants/archetypes.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");

test("Покрытие 4 ранее нетестированных приложений: trade-market-editor, token-variants, veil-overlay, cyber-hack-console", async () => {
  // 1) trade-market-editor: полный CRUD настроек мира и защита ГМа
  const prevGame = globalThis.game;
  const store = { customTradeMarkets: [], hiddenTradeMarkets: [] };
  let setCalls = 0;
  globalThis.game = {
    user: { isGM: true },
    settings: {
      get: (_ns, key) => store[key] ?? [],
      set: async (_ns, key, val) => { store[key] = val; setCalls++; }
    }
  };
  try {
    assert.deepEqual(loadWorldCustomMarkets(), []);
    assert.deepEqual(loadWorldHiddenMarkets(), []);
    const baseLen = getActiveTradeMarkets().length;
    assert.ok(baseLen >= 5);

    const saved = await saveWorldMarket({
      name: "Тестовая Станция", short: "Тест-Порт",
      reqPolicy: "forbidden", spread: 0.2, brokerSkill: 45
    });
    assert.ok(saved && saved.key);
    assert.equal(getActiveTradeMarkets().length, baseLen + 1);

    await toggleHideBuiltinMarket("imperial_factorum", true);
    assert.equal(hiddenBuiltinCount(), 1);
    await restoreAllHiddenMarkets();
    assert.equal(hiddenBuiltinCount(), 0);

    await deleteWorldMarket(saved.key);
    assert.equal(getActiveTradeMarkets().length, baseLen);
    assert.ok(setCalls >= 4);

    // Игрок не может изменять торговые площадки мира
    globalThis.game.user = { isGM: false };
    assert.equal(await saveWorldMarket({ name: "Нелегал", short: "Хак" }), null);
    assert.equal(await deleteWorldMarket("imperial_factorum"), false);
  } finally {
    globalThis.game = prevGame;
  }

  // 2) token-variants: возвращает отфильтрованный список вариантов с флага актёра
  const mockActor = {
    getFlag: (_ns, key) => key === "tokenVariants"
      ? [{ id: "v1", name: "Боевой", img: "a.webp" }, { id: "bad", name: "Пустой", img: "" }]
      : null
  };
  const vars = tokenVariants(mockActor);
  assert.equal(vars.length, 1);
  assert.equal(vars[0].img, "a.webp");
  assert.deepEqual(tokenVariants(null), []);

  // 3) veil-overlay: корректный жизненный цикл без DOM/canvas
  const vo = new VeilOverlay();
  assert.equal(typeof vo.set, "function");
  assert.equal(typeof vo.stop, "function");
  assert.doesNotThrow(() => vo.set(0, ""));
  assert.doesNotThrow(() => vo.stop());
  assert.doesNotThrow(() => stopVeilOverlay());

  // 4) cyber-hack-console: безопасный ранний возврат null при отсутствующем актёре
  assert.equal(typeof openCyberHackConsole, "function");
  assert.equal(openCyberHackConsole(null), null);
  assert.equal(openCyberHackConsole(undefined), null);
});

test("Рантайм-механика system.qualityVariant: Бинарная Кора (+1 Реакция) и Портал Паутины (вес 0.1 кг)", () => {
  // Бинарная Кора Good.Q: v2 = «+1 Реакция на Избегания»
  const cortex = {
    name: "Binary Cortex / Бинарная Кора",
    type: "implant",
    system: {
      category: "cybernetic",
      quality: "good",
      qualityVariant: "v2",
      effects: {}
    }
  };
  const fx = resolveImplantEffects(cortex);
  assert.equal(fx.reactionsMod, 1, "Выбор v2 на Бинарной Коре должен реально давать +1 к реакциям");
  assert.ok(fx.selectedVariants.some(v => /Реакц/i.test(v)));
  const chips = formatImplantAutoChips(cortex);
  assert.ok(chips.some(c => c.includes("Реакции +1")));
  assert.ok(chips.some(c => c.startsWith("Выбор:")));

  // Портал Паутины Best.Q: v0 = миниатюрная версия 0.1 кг
  const portal = {
    name: "Webway Portal / Портал Паутины",
    type: "gear",
    system: {
      quality: "best",
      weight: 12,
      qualityVariant: "v0",
      qualityEffects: {
        best: "Уменьшается до миниатюрной версии 0.1 кг, вшиваемой в броню (открывает лишь 1 портал) ИЛИ Может иметь до 50 активных куполов."
      }
    }
  };
  const qf = qualityEffects(portal);
  assert.equal(qf.auto.weightOverride, 0.1, "Выбранный вариант Best.Q Портала Паутины должен переопределять вес до 0.1 кг");
  assert.ok(qf.reminders.some(r => r.includes("Выбранный вариант")));
});

test("validate-system.mjs scanUndeclaredIdentifiers ловит необъявленные переменные (ReferenceError)", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "wh-undef-test-"));
  const badFile = path.join(tmpDir, "bad.mjs");
  const okFile = path.join(tmpDir, "ok.mjs");
  try {
    fs.writeFileSync(badFile, "export function boom(x) { return x + undeclaredCrashVar; }\n", "utf8");
    fs.writeFileSync(okFile, "export function fine(x) { const localVar = 2; return x + localVar; }\n", "utf8");
    const res = await scanUndeclaredIdentifiers(tmpDir, [
      { relPath: "bad.mjs", absPath: badFile, content: fs.readFileSync(badFile, "utf8") },
      { relPath: "ok.mjs", absPath: okFile, content: fs.readFileSync(okFile, "utf8") }
    ]);
    assert.equal(res.skipped, false);
    assert.equal(res.hits.length, 1);
    assert.equal(res.hits[0].file, "bad.mjs");
    assert.ok(res.hits[0].ids.includes("undeclaredCrashVar"));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("Визуальные фиксы листа персонажа и Пульта ГМа: Био-скан, звезда дара, бейдж Аугметики, оранжевый фокус, шапка Боя, темы ГМа", () => {
  const tabsCss = read("styles/cog/cog-sheet-tabs-reliquary.css");
  const sheetCss = read("styles/cog/cog-sheet-reliquary.css");
  const gmcCss = read("styles/ui/gm-console.css");

  // 1. Кнопка Хирургеона в ◄ БИО-СКАН ► — компактная 24×24, не width: 100%
  assert.match(tabsCss, /\.bcx-fig-head \.bsx-surg\.bc-surgeon-btn[\s\S]*?width:\s*24px\s*!important/);
  assert.equal(/\.bsx-surg\.bc-surgeon-btn\s*\{\s*width:\s*100%/m.test(tabsCss), false);

  // 2. Звезда бесплатного дара — без квадратного фона и прямоугольной тени
  assert.match(tabsCss, /\.grant-toggle\.is-on[\s\S]*?background-color:\s*transparent\s*!important[\s\S]*?box-shadow:\s*none\s*!important/);

  // 3. Бейджи счётчиков Аугметики и Свиты — выведены из тяжёлой рамки и имеют читаемый цвет текста
  assert.match(tabsCss, /:is\(\.bcx-subtab, \.cbx-subtab\) :is\(\.bcx-badge, \.cbx-chip\)[\s\S]*?color:\s*var\(--cs-rim-hi\)\s*!important/);

  // 4. Убран оранжевый focus/active-outline Foundry v13 на кнопках
  assert.match(sheetCss, /:is\(button, a, summary, \[tabindex\]\):is\(:focus, \.active\)\s*\{\s*outline:\s*none\s*!important/);

  // 4b. Панель .abx2 .abx-bar непрозрачна и не выходит за границы окна
  assert.match(sheetCss, /\.abx2 \.abx-bar\s*\{[\s\S]*?width:\s*100%\s*!important[\s\S]*?border-image:\s*none\s*!important[\s\S]*?background:\s*linear-gradient/);

  // 5. Шапки «Раны» и «Реакции» в сводке боя не переносятся на вторую строку
  assert.match(tabsCss, /\.cbx-card-h\s*\{[\s\S]*?flex-wrap:\s*nowrap\s*!important/);

  // 6. В Пульте ГМа не осталось голых тематических hex-цветов вне var(...) (кроме чистого #000/#fff и цветов текста на фиксированных текстурах хендаутов)
  const gmcMain = gmcCss.split(".gmc-handout-sheet.style-slate")[0];
  const noVar = gmcMain.replace(/var\([^)]+\)/g, "VAR()");
  const bareHex = (noVar.match(/#[0-9a-fA-F]{3,8}\b/g) || []).filter(h => !/^#(000|fff|000000|ffffff)$/i.test(h));
  assert.deepEqual(bareHex, [], `В основном стиле Пульта ГМа остались голые #hex вне var(): ${bareHex.join(", ")}`);
});

test("Защита от устаревшего кэша чанков (chunk-guard.mjs) и панель элитных архетипов (.ceng-card)", () => {
  const errMsg = "error loading dynamically imported module: http://26.136.232.40:30000/systems/warhammer-dbc/chunks/elite-CM6XCFVX.mjs";
  assert.equal(isStaleChunkError(new Error(errMsg)), true);
  assert.equal(extractStaleChunkName(new Error(errMsg)), "elite-CM6XCFVX.mjs");
  assert.equal(isStaleChunkError(new Error("обычная ошибка сети")), false);

  const cengHbs = read("templates/actor/parts/core-engine-card.hbs");
  assert.match(cengHbs, /class="ceng-emblem-img"/);
  assert.equal(/class="ceng-emblem-img"[^>]*loading="lazy"/.test(cengHbs), false, "Герб элитного архетипа не должен иметь loading=lazy");
  assert.match(cengHbs, /data-ce-collapse/);
  assert.match(cengHbs, /class="ceng-counter-card"/);
  assert.match(cengHbs, /class="ceng-mini-summary"/);
});

test("Аудит Крафта и Биолаборатории по книгам DoomBC (Core, Аэльдари, Друкхари)", () => {
  // 1. Все категории CRAFT_CATEGORIES (вкл. 4 ксенокатегории, lasWeapon, volkiteGrav, warpShield) присутствуют в CAT_GROUPS
  const groupedKeys = new Set(CAT_GROUPS.flatMap(g => g.keys));
  for (const cat of CRAFT_CATEGORIES) {
    assert.ok(groupedKeys.has(cat.key), `Категория крафта ${cat.key} потерялась и не показана в CAT_GROUPS`);
  }
  assert.ok(CAT_GROUPS.some(g => g.key === "xenos"));

  // 2. Arts.Q: множитель ×36 (оружие/броня) и ×18 (щиты/снаряжение), запрет Улучшения, ксено-модификаторы −20/−30
  assert.equal(CRAFT_QUALITY.artisan.bankMult, 36);
  const boltCat = CRAFT_CATEGORIES.find(c => c.key === "bolt");
  const shieldCat = CRAFT_CATEGORIES.find(c => c.key === "shield");
  const druCat = CRAFT_CATEGORIES.find(c => c.key === "drukhariCraft");
  assert.equal(craftQualityBankMult("artisan", boltCat), 36);
  assert.equal(craftQualityBankMult("artisan", shieldCat), 18);
  assert.equal(craftQualityDiff("good", boltCat), -10);
  assert.equal(craftQualityDiff("best", boltCat), -20);
  assert.equal(craftQualityDiff("good", druCat), -20);
  assert.equal(craftQualityDiff("best", druCat), -30);
  assert.equal(bankFor(100, "artisan", true, { category: boltCat }), 3600, "Улучшение не должно делить Банк Arts.Q пополам");
  assert.equal(bankFor(100, "good", true, { category: boltCat }), 200, "Улучшение до Good.Q делит Банк пополам");
  assert.equal(bankFor(50, "best", true, { research: true }), 50, "Исследование не умножается на Качество и не делится Улучшением");

  // 3. Машины: множитель ×(Размер + 1)
  const tankCat = CRAFT_CATEGORIES.find(c => c.key === "tracked");
  assert.equal(bankFor(80, "common", false, { category: tankCat, machineSize: 3 }), 320);

  // 4. Лаборатория Гемункула (+60) присутствует в CRAFT_TOOLS
  assert.ok(CRAFT_TOOLS.some(t => t.key === "haemLab" && t.mod === 60));

  // 5. Певец Кости: For.Lore(Bonesinger), 100 г/Успех (300 г для психопластика)
  const wbCat = CRAFT_CATEGORIES.find(c => c.key === "wraithboneGear");
  assert.equal(wbCat.req[0].group, "forbiddenLore");
  assert.equal(wbCat.req[0].spec, "Bonesinger");
  assert.equal(summonWraithbone({ deg: 4, hours: 4 }).grams, 400);
  assert.equal(summonWraithbone({ deg: 4, hours: 4, material: "psychoplastic" }).grams, 1200);

  // 6. Неизученный групповой навык не подменяется на Выживание
  const bareActor = { system: { characteristics: { int: { total: 40 }, per: { total: 30 } }, skills: {}, groupSkills: {} } };
  const avail = buildAvailableSkills(bareActor, false, boltCat.req);
  const pickedTrade = suggestOption(avail, boltCat.req[0]);
  assert.match(pickedTrade, /^group:trade:untrained:/, "Отсутствующий Trade (Weaponsmith) должен оставаться неизученным Trade, а не Survival");

  // 7. store.mjs не режет высокие банки R4/R5 (до 100000 / 500000)
  const bigProj = sanitizeCraftProject({ id: "big1", baseBank: 5000, machineSize: 4, slowShift: true, project: { accumulated: 25000, shifts: 200, fatigue: 200, log: [] } });
  assert.equal(bigProj.baseBank, 5000);
  assert.equal(bigProj.machineSize, 4);
  assert.equal(bigProj.slowShift, true);
  assert.equal(bigProj.project.accumulated, 25000);

  // 8. Таланты крафта определяются корректно
  const talented = {
    system: { psyker: { rating: 3 }, disorders: [] },
    items: [
      { type: "talent", name: "Fabricator / Фабрикатор" },
      { type: "talent", name: "Workaholic / Трудоголик" },
      { type: "talent", name: "Safety Precautions / Техника Безопасности" },
      { type: "talent", name: "Slow Shift / Медленная Смена" }
    ]
  };
  const dt = detectCraftTalents(talented);
  assert.equal(dt.fabricator, true);
  assert.equal(dt.workaholic, true);
  assert.equal(dt.safetyPrecautions, true);
  assert.equal(dt.slowShift, true);
  assert.equal(dt.basePR, 3);

  // 9. Биолаборатория: Ферментный Чан исключён из каталога выращиваемых имплантов, large учитывается в biomassFor, комбинированный тест и проверка допуска
  const bioCat = buildBioCatalog();
  assert.ok(bioCat.length > 5);
  assert.equal(bioCat.some(x => /Ферментный Чан|Enzyme Vat/i.test(x.label)), false, "Ферментный Чан нельзя выращивать в Ферментном Чане");
  assert.equal(biomassFor(0, false, false), 2);
  assert.equal(biomassFor(0, false, true), 3, "Крупный обычный имплант R0 требует R×3+3 = 3 биомассы");
  assert.ok(BIO_TEST_SKILLS.some(s => s.key === "chymistryAndChymist" && s.combined));
  const bioCrafter = {
    system: {
      characteristics: { int: { total: 40 } },
      skills: { medicae: { rank: "trained", total: 50 } },
      groupSkills: {
        scholasticLore: [{ specialty: "Chymistry", rank: "knows", total: 45 }],
        trade: [{ specialty: "Chymist", rank: "knows", total: 35 }]
      }
    }
  };
  assert.equal(resolveBioSkillBase(bioCrafter, "chymistryAndChymist"), 35, "Комбинированный тест берёт меньший из Chymistry (45) и Chymist (35)");
  assert.equal(checkBioEntryReqs(bioCrafter).ok, true);
  assert.equal(checkBioEntryReqs(bareActor).ok, false);
});

test("Все 19 субрас имеют собственные живописные портреты-бюсты (.webp) и новую вёрстку галереи", () => {
  const keys = Object.keys(SUBRACES);
  assert.equal(keys.length, 19);
  for (const k of keys) {
    assert.ok(CHARGEN_SUBRACE_PORTRAITS[k], `Отсутствует портрет субрасы: ${k}`);
    const url = subracePortraitUrl(k);
    const rel = url.replace(/^systems\/warhammer-dbc\//, "");
    const abs = path.join(ROOT, rel);
    assert.ok(fs.existsSync(abs), `Файл бюста субрасы не найден: ${rel}`);
    assert.ok(fs.statSync(abs).size > 4000, `Подозрительно маленький файл бюста: ${rel}`);
  }
  const originSrc = read("module/apps/chargen/step-origin.mjs");
  assert.match(originSrc, /cg-subrace-card/);
  assert.match(originSrc, /cg-sub-bust-img/);

  // Слоты характеристик Мастера создания используют --rt-chat-well-url, а не растянутую --cs-stat-url (фикс темы Гемункулов)
  const appsRelCss = read("styles/cog/cog-chargen-reliquary.css");
  assert.match(appsRelCss, /html \.application\.wh-cgn \.cg-slot\s*\{[\s\S]*?--rt-chat-well-url/);

  // Описание предмета в правой колонке Мастера создания не схлопывается при flex-shrink внутри прокручиваемого .cg-detail
  const chargenCss = read("styles/cog/cog-chargen.css");
  assert.match(chargenCss, /\.cg-detail > \* \{ flex: 0 0 auto; \}/);
  assert.match(chargenCss, /\.cg-gear-description \{ flex: 0 0 auto;/);

  // _dossier() объявляет aspFx и divFx ДО startCorDisp (без TDZ ReferenceError при «Случайно» или открытии Досье)
  const dossierSrc = read("module/apps/chargen/step-dossier.mjs");
  const dossierBody = dossierSrc.slice(dossierSrc.indexOf("export function renderDossier("));
  const aspDeclIdx = dossierBody.indexOf("const aspFx =");
  const divDeclIdx = dossierBody.indexOf("const divFx =");
  const startCorIdx = dossierBody.indexOf("const startCorDisp =");
  assert.ok(aspDeclIdx > 0 && divDeclIdx > 0 && startCorIdx > 0);
  assert.ok(aspDeclIdx < startCorIdx && divDeclIdx < startCorIdx, "aspFx и divFx должны объявляться до startCorDisp в _dossier()");
});

test("CharGen Waves 1-4: specialtySame/Matches, Legion/Origin affinities, RU локализация талантов/черт/снаряжения, правила арсеналов и идемпотентность", async () => {
  // Wave 1: specialtySame и односторонний specialtyMatches не склеивают разные Ксеносы/ЛамЭлданнар
  assert.equal(specialtySame("Ксеносы (Орки)", "Ксеносы (Аэльдари)"), false);
  assert.equal(specialtySame("Ксеносы (Орки)", "Xenos (Orks)"), true);
  assert.equal(specialtySame("ЛамЭлданнар (Аэльдари)", "ЛамЭлданнар (Корсары)"), false);
  assert.equal(specialtyMatches("Ксеносы (Орки)", "Ксеносы (Аэльдари)"), false);
  assert.equal(specialtyMatches("Варп, Демоны и Псайкеры", "Варп"), true);
  assert.equal(specialtyMatches("Варп", "Варп, Демоны и Псайкеры"), false);
  assert.equal(ruSpecialty("Underworld — тёмные палубы"), "Преступный мир — тёмные палубы");

  // Wave 1: Культуры легионов и принадлежности лоялистов срабатывают на двуязычных именах навыков
  const nlActor = {
    system: {
      race: "astartes", alignment: "heretic", aptitudes: [],
      geneSeed: { legion: "VIII", cultureLegion: "VIII" }
    }
  };
  assert.equal(skillCatFor(nlActor, SKILLS_DEF.stealth, "ag", "stealth").cat, "ally", "Культура VIII Легиона (Stealth) должна давать ally");
  const ordoActor = {
    system: {
      race: "human", alignment: "loyalist", aptitudes: [],
      loyalAffil: "ordo:Ордо Милитум"
    }
  };
  assert.equal(
    skillCatFor(ordoActor, GROUP_SKILLS_DEF.scholasticLore, "int", { group: "scholasticLore", specialty: "Тактика Империалис" }).cat,
    "ally",
    "Ордо Милитум: Scholastic Lore (Tactica Imperialis) -> ally"
  );

  // Wave 1: Аэльдари-происхождения влияют на категорию талантов и сбрасывают shift при forceCat
  const ultweActor = { system: { race: "azuriane", world: "ultwe", aptitudes: [] } };
  assert.equal(
    talentAffinityCat(["wp", "psyker"], new Set(["general"]), null, ultweActor, "", { name: "Psy Rating / Пси-рейтинг", branches: ["Псайкер"] }),
    "ally"
  );
  const zulasaActor = { system: { race: "azuriane", world: "zulasa", aptitudes: [] } };
  assert.equal(
    talentAffinityCat(["ws", "offence"], new Set(["general"]), null, zulasaActor, "", { name: "Frenzy / Безумие", branches: ["Берсерк"] }),
    "ally"
  );

  // Wave 1: RU-локализация талантов Лоялистов и черт с «RU / EN»
  assert.equal(ruTalentEntry("Trench Bomber"), "Окопный Бомбардир");
  assert.equal(ruTalentEntry("Unusual Animals"), "Необычные Звери");
  assert.equal(ruTraitEntry("Пылающее Сердце / Burning Heart"), "Пылающее Сердце");
  assert.equal(describeTraitEntry({ name: "Пылающее Сердце / Burning Heart", benefit: "Тест" }).label, "Пылающее Сердце");
  assert.match(ruSkillEntry("Common Lore (Adeptus Mechanicus)"), /Адептус Механикум/i);

  // Wave 2: Допуск арсеналов — Еретик видит базовое имперское, lowtech открыт примитивным, утечки закрыты
  const baseImpPistol = {
    type: "weapon", name: "Laspistol / Лазпистолет",
    folder: { name: "Стрелковое · Имперское" },
    system: { weaponType: "las", rarity: 0, weaponClass: "pistol" }
  };
  assert.equal(creationGearDocAllowed(baseImpPistol, { kind: "ranged", rarity: 4 }, { align: "heretic", raceKey: "human" }), true, "Еретик должен видеть базовое человеческое оружие");

  const lowtechSpear = {
    type: "weapon", name: "Spear / Копьё",
    folder: { name: "Рукопашное · Примитивное" },
    system: { weaponType: "lowtech", rarity: -1, weaponClass: "melee" }
  };
  assert.equal(creationGearDocAllowed(lowtechSpear, { kind: "melee", rarity: 4, primitiveOnly: true }, { raceKey: "exodite" }), true, "primitiveOnly должен допускать weaponType=lowtech");

  const nlWeapon = {
    type: "weapon", name: "Nostraman Chainglaive / Нострамская Цепная Глефа",
    folder: { name: "Liber Noctis" },
    system: { weaponType: "chain", weaponClass: "melee", rarity: 3, book: "noctis" }
  };
  assert.equal(creationGearDocAllowed(nlWeapon, { kind: "melee", rarity: 4 }, { raceKey: "human", align: "renegade" }), false, "Оружие Liber Noctis не должно утекать не-Повелителям Ночи");

  const mechWeapon = {
    type: "weapon", name: "Galvanic Rifle / Гальваническая Винтовка",
    folder: { name: "Стрелковое · Механикум" },
    system: { weaponType: "mechanicus", weaponClass: "basic", rarity: 2 }
  };
  assert.equal(creationGearDocAllowed(mechWeapon, { kind: "ranged", rarity: 4 }, { raceKey: "human", align: "loyalist", archKey: "loyal01" }), false, "Арсенал Механикум не должен утекать обычным архетипам");

  // Wave 2: Локализация снаряжения (5 перевёрнутых имён и базовые фразы)
  assert.equal(gearNameRu("Медкит Эльдар / Eldar Medkit"), "Медкит Эльдар");
  assert.equal(gearNameRu("Вокс-бусина Друкхари / Drukhari Vox-Bead"), "Вокс-бусина Друкхари");
  assert.match(ruGearString("Aspect Armor"), /аспектн[а-яё]*\s+брон/i);
  assert.match(ruGearString("Assault Shotgun"), /штурмов[а-яё]*\s+дробовик/i);

  // Wave 3: LOYALIST_ORIGINS имеют структурированные skills/talents; homeworldAutoApply=false выключает пассивки
  const shrineOrig = LOYALIST_ORIGINS.find(o => o.name === "Мир-Храм");
  assert.ok(shrineOrig?.skills?.includes("Common Lore (Imperial Creed)"));
  const manualHwActor = {
    system: { bio: { homeworldId: "feral", homeworldAutoApply: false } },
    items: [{ type: "trait", name: "Родной мир (Дикий): Старые Пути" }]
  };
  assert.equal(actorHomeworldKey(manualHwActor), "");
  assert.equal(hasHomeworld(manualHwActor, "feral"), false);

  // Wave 3/4: Боеприпасы не берут доплату за качество в gearPointCost
  assert.equal(
    gearPointCost([{ ref: "ammunition|a1", rarity: 1, quality: "best" }]),
    gearPointCost([{ ref: "ammunition|a1", rarity: 1, quality: "common" }])
  );

  // Wave 1/4: createTalentsFromList с dedupGlobal=true блокирует кросс-источниковые дубли при создании
  const prevGame = globalThis.game;
  globalThis.game = { packs: new Map() };
  try {
    const items = [
      { type: "talent", name: "Jaded / Закалённый", system: { specialization: "", notes: "Стартовый талант: Раса" } }
    ];
    const mockActor = {
      items,
      async createEmbeddedDocuments(_t, arr) { items.push(...arr); return arr; }
    };
    const added = await createTalentsFromList(mockActor, ["Jaded"], "Родной мир: Тест", { dedupGlobal: true });
    assert.equal(added, 0, "При создании персонажа (dedupGlobal) дубль неповторяемого таланта из другого источника не создаётся");
  } finally {
    globalThis.game = prevGame;
  }
});

test("Новые темы (Аэльдари/Друкхари/Гемункулы/Арлекины): собственные гербы, скины оружия/брони, живописные иконки Механикум и CharGen", () => {
  // 1. 4 отдельных геральдических герба новых тем существуют и подключены во всех 3 местах (rogue-trader, item-reliquary, system-settings)
  const rtCss = read("styles/themes/rogue-trader.css");
  const itemRelCss = read("styles/cog/cog-item-reliquary.css");
  const settingsCss = read("styles/ui/system-settings.css");
  const dialogsCss = read("styles/ui/dialogs.css");

  for (const th of ["aeldari", "drukhari", "haemonculi", "harlequin"]) {
    const abs = path.join(ROOT, "assets", "themes", `crest-${th}.webp`);
    assert.ok(fs.existsSync(abs) && fs.statSync(abs).size > 4000, `Отсутствует или повреждён герб темы: crest-${th}.webp`);
    assert.ok(rtCss.includes(`crest-${th}.webp`), `rogue-trader.css должен использовать crest-${th}.webp`);
    assert.ok(itemRelCss.includes(`crest-${th}.webp`), `cog-item-reliquary.css должен использовать crest-${th}.webp`);
    assert.ok(settingsCss.includes(`crest-${th}.webp`), `system-settings.css должен использовать crest-${th}.webp`);
    assert.match(dialogsCss, new RegExp(`html\\.wh-theme-${th}\\s+\\.warhammer-dbc\\s+\\.wh-setup-sigil`), `dialogs.css должен задавать .wh-setup-sigil для ${th}`);
  }

  // 2. Все 17 иконок Механикум заменены на живописные прозрачные WebP (>= 5 KB, RIFF/WEBP)
  const mechItems = [
    "arc-blaster", "breacher", "control-stave", "cybernetica-cortex", "eradication-pistol",
    "hydraulic-claw", "mag-inverter-shield", "neutron-fusil", "phase-claw", "phosphex-pistol",
    "phosphor-torch", "sicarian-battle-armour", "uncreator-gauntlet", "vengeance-grenade-launcher",
    "voltaic-blaster", "voltlock-arquebus", "voltlock-handgun"
  ];
  for (const slug of mechItems) {
    const abs = path.join(ROOT, "assets", "mechanicum", "items", `${slug}.webp`);
    assert.ok(fs.existsSync(abs) && fs.statSync(abs).size > 5000, `Иконка Механикум отсутствует или слишком мала: ${slug}.webp`);
    const head = fs.readFileSync(abs).subarray(0, 16).toString("ascii");
    assert.ok(head.startsWith("RIFF") && head.includes("WEBP"), `Невалидный WebP заголовок у ${slug}.webp`);
  }

  // 3. Скины Гемункулов и Арлекинов отдают собственные 16 моделей wpn-* / arm-* и не откатываются к имперской базе
  const haemOwner = { type: "character", name: "Развалина", system: { race: "drukhari", subrace: "wrack" } };
  const hlqOwner  = { type: "character", name: "Теневидец", system: { race: "harlequin" } };

  const haemBlade = { type: "weapon", name: "Хирургический нож", img: "systems/warhammer-dbc/assets/item-icons/weapon-knife.svg", system: { weaponClass: "melee" }, parent: haemOwner };
  const haemArmor = { type: "armor", name: "Панцирный доспех", img: "systems/warhammer-dbc/assets/item-icons/armor.svg", system: { armorType: "carapace" }, parent: haemOwner };
  const haemClaw  = { type: "weapon", name: "Когти", img: "systems/warhammer-dbc/assets/item-icons/weapon-melee.svg", system: { weaponClass: "melee" }, parent: haemOwner };
  assert.equal(resolveSheetItemIcon(haemBlade), `${HUD_ICON_DIR}/skins/haemonculi/wpn-knife.webp`);
  assert.equal(resolveHudArmorIcon(haemArmor), `${HUD_ICON_DIR}/skins/haemonculi/arm-carapace.webp`);
  assert.equal(resolveHudWeaponIcon(haemClaw), `${HUD_ICON_DIR}/skins/drukhari/nat-claw.webp`);

  const hlqSword  = { type: "weapon", name: "Силовой меч", img: "systems/warhammer-dbc/assets/item-icons/weapon-melee.svg", system: { weaponClass: "melee" }, parent: hlqOwner };
  const hlqShield = { type: "forcefield", name: "Поле Домино", img: "systems/warhammer-dbc/assets/item-icons/forcefield.svg", system: {}, parent: hlqOwner };
  const hlqClaw   = { type: "weapon", name: "Когти", img: "systems/warhammer-dbc/assets/item-icons/weapon-melee.svg", system: { weaponClass: "melee" }, parent: hlqOwner };
  assert.equal(resolveSheetItemIcon(hlqSword), `${HUD_ICON_DIR}/skins/harlequin/wpn-chainsword.webp`);
  assert.equal(resolveHudArmorIcon(hlqShield), `${HUD_ICON_DIR}/skins/harlequin/arm-shield.webp`);
  assert.equal(resolveHudWeaponIcon(hlqClaw), `${HUD_ICON_DIR}/skins/aeldari/nat-claw.webp`);

  // 4. Мастер создания (Step VIII) и выдача стартового снаряжения используют resolveSheetItemIcon вместо сырого doc.img
  const stepGearSrc = read("module/apps/chargen/step-gear-dossier.mjs");
  const gearGrantSrc = read("module/sheets/character/creation/gear-grant/pickers.mjs");
  assert.match(stepGearSrc, /resolveSheetItemIcon/);
  assert.match(stepGearSrc, /_resolveGearIcon\(doc\)/);
  assert.match(gearGrantSrc, /resolveSheetItemIcon\(doc/);

  // 5. Все 20 рас (включая Некрона из Liber Aeternum) имеют собственные портреты-бюсты (.webp) и в рейке шагов убрана вертикальная полоска .cg-steps-line
  const raceKeys = Object.keys(RACES);
  assert.equal(raceKeys.length, 20);
  for (const rk of raceKeys) {
    assert.ok(CHARGEN_RACE_PORTRAITS[rk], `Отсутствует портрет расы: ${rk}`);
    const rel = racePortraitUrl(rk).replace(/^systems\/warhammer-dbc\//, "");
    const abs = path.join(ROOT, rel);
    assert.ok(fs.existsSync(abs) && fs.statSync(abs).size > 5000, `Файл портрета расы отсутствует или слишком мал: ${rel}`);
  }
  const chargenMainSrc = read("module/apps/chargen.mjs");
  const chargenCss = read("styles/cog/cog-chargen.css");
  const stepOriginSrc = read("module/apps/chargen/step-origin.mjs");
  assert.equal(chargenMainSrc.includes("cg-steps-line"), false, "Вертикальная полоска .cg-steps-line должна быть удалена из chargen.mjs");
  assert.equal(chargenCss.includes("cg-steps-line"), false, "Стили .cg-steps-line должны быть удалены из cog-chargen.css");
  assert.match(stepOriginSrc, /cg-race-bust/);
  assert.match(stepOriginSrc, /racePortraitUrl\(k\)/);

  // 6. Все 19 рас имеют собственные панорамные баннеры шапки (assets/chargen-art/banners/banner-<rk>.webp)
  const archArtSrc = read("module/constants/archetype-art.mjs");
  for (const rk of raceKeys) {
    assert.equal(RACE_ART[rk], `banners/banner-${rk}`, `RACE_ART должен ссылаться на баннер расы ${rk}`);
    assert.ok(archArtSrc.includes(`"banners/banner-${rk}"`), `archetype-art.mjs FOCUS должен содержать banners/banner-${rk}`);
    const abs = path.join(ROOT, "assets", "chargen-art", "banners", `banner-${rk}.webp`);
    assert.ok(fs.existsSync(abs) && fs.statSync(abs).size > 8000, `Отсутствует или слишком мал баннер расы: banner-${rk}.webp`);
  }

  // 7. Все 96 архетипов всех рас (вкл. 9 Некронов Liber Aeternum) имеют собственные скульптурные эмблемы-символы (.webp)
  const archKeys = Object.keys(ARCHETYPES);
  assert.equal(archKeys.length, 96);
  for (const ak of archKeys) {
    assert.ok(CHARGEN_ARCHETYPE_EMBLEMS[ak], `Отсутствует иконка архетипа: ${ak}`);
    const rel = archetypeEmblemUrl(ak).replace(/^systems\/warhammer-dbc\//, "");
    const abs = path.join(ROOT, rel);
    assert.ok(fs.existsSync(abs) && fs.statSync(abs).size > 3000, `Файл иконки архетипа отсутствует или слишком мал: ${rel}`);
  }
  assert.match(archetypeIcon("loyal02", "Гвардеец"), /cg-arch-emblem.*arch-loyal02\.webp/);

  // 8. В Мастере создания и карточках Мировоззрений/Добродетелей/Архетипов убраны рамки-щитки (clip-path: polygon)
  const rtCgSection = rtCss.slice(rtCss.indexOf("1. Живописные геральдические эмблемы"), rtCss.indexOf("Герб Liber Noctis"));
  assert.equal(rtCgSection.includes("clip-path: polygon("), false, "Рамки-щитки clip-path: polygon должны быть удалены из иконок Мастера и Добродетелей");

  // 9. Переименование «Хаосит» → «Еретик», группировка архетипов Лоялистов, мини-иконки Прошлого Арлекина и фикс скролла
  const hereticAlign = ALIGNS.find(a => a.key === "heretic");
  assert.equal(hereticAlign?.name, "Еретик", "Мировоззрение heretic должно называться «Еретик»");
  const headerHbs = read("templates/actor/parts/header.hbs");
  assert.doesNotMatch(headerHbs, /Хаосит/, "В шапке листа персонажа не должно остаться устаревшего «Хаосит»");
  assert.match(headerHbs, /Еретик/);

  // Группировка Лоялистов (люди + механикус → 6 сбалансированных групп, Астартес → 3 группы)
  const loyalHumanGroups = new Set(
    archetypesFor("human")
      .map(([, a]) => a)
      .filter(a => /^Империум\s*—/i.test(String(a.group || "")))
      .map(a => archGroupOf(a, "loyalist"))
  );
  for (const grp of ["Военные силы и Флот", "Ордосы и Закон", "Экклезиархия и Вера", "Механикус", "Псайкеры", "Администратум и Знать"]) {
    assert.ok(loyalHumanGroups.has(grp), `Отсутствует группа Лоялистов-людей: ${grp}`);
    assert.ok(ARCH_GROUP_ORDER.includes(grp), `Группа ${grp} должна входить в ARCH_GROUP_ORDER`);
  }
  const loyalAstartesGroups = new Set(
    Object.values(ARCHETYPES)
      .filter(a => a.race === "astartes" && /^Империум\s*—/i.test(String(a.group || "")))
      .map(a => archGroupOf(a, "loyalist"))
  );
  for (const grp of ["Боевые Роты", "Специалисты Ордена", "Серые Рыцари"]) {
    assert.ok(loyalAstartesGroups.has(grp), `Отсутствует группа Лоялистов-Астартес: ${grp}`);
    assert.ok(ARCH_GROUP_ORDER.includes(grp), `Группа ${grp} должна входить в ARCH_GROUP_ORDER`);
  }
  assert.equal(archSubgroupLabel(ARCHETYPES.loyal02, "loyalist"), "Астра Милитарум");
  const stepAlignSrc = read("module/apps/chargen/step-align-loyalist.mjs");
  assert.match(stepAlignSrc, /const grouped = !g && groups\.length > 1;/);

  // Арлекин показывает мини-портреты Прошлого (.cg-pasts) на карточке расы так же, как Иннари
  assert.ok(Array.isArray(RACES.harlequin?.pastRaces) && RACES.harlequin.pastRaces.length >= 2);
  const pastIdx = stepOriginSrc.indexOf("x.pastRaces");
  const sparkIdx = stepOriginSrc.indexOf("sparkBars(x.chars)");
  assert.ok(pastIdx > 0 && sparkIdx > 0 && pastIdx < sparkIdx, "step-origin.mjs должен проверять x.pastRaces до x.chars");

  // Защита от дрейфа скролла вверх при перерендере Мастера создания
  assert.match(chargenCss, /\.cg-body\s*\{[^}]*overflow-anchor:\s*none;/);
  assert.match(chargenCss, /\.cg-race-bust\s*\{[^}]*flex:\s*none;[^}]*width:\s*110px;[^}]*height:\s*110px;/);
  assert.match(chargenCss, /\.cg-sub-bust\s*\{[^}]*flex:\s*none;[^}]*width:\s*86px;[^}]*height:\s*106px;/);
  assert.match(stepOriginSrc, /cg-race-bust-img"[^>]*decoding="sync"/);
  const scrollKeeperSrc = read("module/helpers/scroll-keeper.mjs");
  assert.match(scrollKeeperSrc, /el\.closest\?\.\(ROOT_SEL\)/);

  // Вкладки листа персонажа больше не замирают пустыми на opacity:0 из-за дублирующей анимации whTabIn
  const compCss = read("styles/cog/cog-components.css");
  const motionCss = read("styles/cogitator-motion.css");
  assert.equal(compCss.includes("whTabIn"), false, "Устаревшая анимация whTabIn (opacity:0) должна быть удалена из cog-components.css");
  assert.doesNotMatch(motionCss, /@keyframes\s+whCogTabEnter\s*\{\s*from\s*\{\s*opacity:\s*0\s*;/);
});
