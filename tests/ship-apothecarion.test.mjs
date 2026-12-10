// tests/ship-apothecarion.test.mjs
// Юнит-тесты Корабельного Апотекариона Астартес (DoomBC Core, стр. 485–490 + Примарис + 7 тумблеров DBC).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { OFFICER_POSTS } from "../module/constants/ship.mjs";
import {
  APOTHECARION_FACILITY_TIERS,
  IMPLANT_OPERATIONS,
  IMPLANT_OP_BY_ID,
  allGeneseedLineages,
  getLineageMeta,
  calcAgePenalty,
  calcPseudoAstartesSummary,
  calcOperationModifiers,
  getProgenoidTradeStats
} from "../module/constants/ship-apothecarion.mjs";
import {
  APOTHECARION_SETTING_DEFAULTS,
  CHIEF_APOTHECARY_POST_TITLE,
  getApothecarionConfig,
  inspectShipApothecarion,
  resolveChiefApothecary,
  planAssignChiefApothecary,
  planClearChiefApothecary,
  normalizeApothecarionState,
  pushApothecarionLog,
  removeApothecarionLogEntry,
  resolveChimericVaultPartners,
  validateChimericSpliceSelection,
  addVaultBatch,
  consumeVaultUnits,
  cultivateProgenoid,
  cleanseVaultBatch,
  degradeStasisVault,
  buildCargoPayloadFromBatch,
  buildBatchFromCargoItem,
  createAspirant,
  screenAspirant,
  applyImplantOperation,
  applyFastProtocol,
  applyHypnoSession,
  resolveCohortRun,
  harvestGeneFarm,
  buildAstartesActorData,
  evaluateRubiconOperation,
  evaluateProgenoidExtraction
} from "../module/helpers/ship-apothecarion.mjs";

const makeShip = (components = [], extra = {}) => ({
  id: "ship1",
  name: "Ударный Крейсер «Кровавый Обет»",
  type: "ship",
  system: { defilement: 0, officers: [], apothecarion: {}, ...extra },
  items: components.map((c, i) => ({
    id: `c${i}`, type: "component",
    name: c.name,
    system: { kind: c.kind || "supplemental", quality: c.quality || "common", status: c.status || "intact", damaged: !!c.damaged }
  }))
});

test("inspectShipApothecarion: условное открытие вкладки, тумблеры, синергии и тревога стазиса", () => {
  const plainShip = makeShip([{ name: "Апотекарион" }]);
  assert.equal(inspectShipApothecarion(plainShip).hasTab, false, "Обычный Апотекарион не открывает вкладку Астартес");

  const apoShip = makeShip([{ name: "Апотекарион астартес", quality: "good" }]);
  const d1 = inspectShipApothecarion(apoShip);
  assert.equal(d1.hasTab, true);
  assert.equal(d1.operational, true);
  assert.equal(d1.medCondMod, 60, "+50 Апотекарион Астартес + 10 Good.Q");
  assert.equal(d1.flCondMod, 30, "+20 Апотекарион Астартес + 10 Good.Q");

  // Главный тумблер скрывает вкладку.
  assert.equal(inspectShipApothecarion(apoShip, getApothecarionConfig({ shipApothecarionEnabled: false })).hasTab, false);

  // Лаборатория Биологис + Кельи Астартес усиливают отсек.
  const superShip = makeShip([
    { name: "Апотекарион астартес", quality: "common" },
    { name: "Лаборатория Биологис", quality: "best" },
    { name: "Кельи Астартес", kind: "hold" }
  ]);
  const d2 = inspectShipApothecarion(superShip);
  assert.equal(d2.facility.key, "biologis");
  assert.equal(d2.medCondMod, 90, "+70 Лаб. Биологис + 20 Best.Q");
  assert.equal(d2.flCondMod, 50, "+30 Лаб. Биологис + 20 Best.Q");
  assert.equal(d2.canCleanse, true);
  assert.ok(d2.bedsMax >= 14, "Кельи Астартес добавляют стазис-койки");

  // Тумблер открытия от одной Лаборатории Биологис.
  const bioOnly = makeShip([{ name: "Лаборатория Биологис" }]);
  assert.equal(inspectShipApothecarion(bioOnly, getApothecarionConfig({ shipApothecarionBioLabUnlock: false })).hasTab, false);
  assert.equal(inspectShipApothecarion(bioOnly, getApothecarionConfig({ shipApothecarionBioLabUnlock: true })).hasTab, true);

  // Повреждённый узел включает тревогу стазиса (и выключается тумблером).
  const damagedShip = makeShip([{ name: "Апотекарион астартес", damaged: true }]);
  assert.equal(inspectShipApothecarion(damagedShip).stasisAlarm, true);
  assert.equal(inspectShipApothecarion(damagedShip, getApothecarionConfig({ shipApothecarionStasisRisk: false })).stasisAlarm, false);
});

test("allGeneseedLineages & каноничные правила DoomBC (возраст, Псевдо-Астартес, торговля, легионы)", () => {
  const lineages = allGeneseedLineages();
  assert.ok(lineages.length >= 115, `Должны быть все 19 легионов + 98 орденов (найдено ${lineages.length})`);

  const iw = getLineageMeta("IV");
  assert.equal(iw.rules.rejectionChance, 0);
  assert.equal(iw.rules.implantBonus, 20);
  assert.equal(calcAgePenalty(17, IMPLANT_OP_BY_ID.op1_core, iw.rules), 0, "Железные Воины имплантируют до 18 лет без штрафа");

  const sw = getLineageMeta("VI");
  assert.equal(sw.rules.requiresCanisHelix, true);
  assert.equal(calcAgePenalty(16, IMPLANT_OP_BY_ID.op1_core, sw.rules), 0, "Космические Волки +5 к верхнему возрасту (12+5=17)");

  const std = getLineageMeta("XIII");
  assert.equal(calcAgePenalty(15, IMPLANT_OP_BY_ID.op1_core, std.rules), -15, "3 года сверх 12 лет → −15");

  // Псевдо-Астартес (стр. 488): кумулятивное накопление штрафов.
  const ps22 = calcPseudoAstartesSummary(22);
  assert.equal(ps22.mod, -10);
  assert.equal(ps22.unDrop, 1);
  assert.ok(ps22.offOrgans.includes("progenoids"));

  const ps45 = calcPseudoAstartesSummary(45);
  assert.equal(ps45.mod, -30);
  assert.equal(ps45.unDrop, 4);
  assert.equal(ps45.noCarapaceNimble, true);
  assert.ok(ps45.offOrgans.includes("susan") && ps45.offOrgans.includes("betcher"));

  // Таблица торговли (стр. 488).
  const tr = getProgenoidTradeStats("officer", "301+", "firstborn");
  assert.equal(tr.rarity, 5);
  assert.equal(tr.quality, "best");

  // Консорциум игнорирует штраф осквернённого семени.
  const cons = getLineageMeta("III:consortium");
  const modCons = calcOperationModifiers({
    op: IMPLANT_OP_BY_ID.op1_core, age: 11,
    facility: APOTHECARION_FACILITY_TIERS.astartes, purityKey: "tainted", lineageRules: cons.rules
  });
  assert.equal(modCons.breakdown.purityMod, 0);
});

test("Генный Свод: закладка, культивация (успех/провал), очистка, деградация стазиса и перенос в Трюм", () => {
  let st = normalizeApothecarionState({});
  const a1 = addVaultBatch(st, { lineage: "VII", kind: "progenoid", source: "legionary", maturity: "91-300", purity: "stable", qty: 2 });
  st = a1.state;
  assert.equal(st.vault.length, 1);
  assert.equal(st.vault[0].qty, 2);

  // Успешная культивация: 1 прогеноид → 1 комплект органов (у VII выключены susan и betcher).
  const cultOk = cultivateProgenoid(st, st.vault[0].id, { rollVal: 20, threshold: 70 });
  assert.equal(cultOk.success, true);
  assert.equal(cultOk.batch.kind, "organSet");
  assert.ok(cultOk.batch.missingOrgans.includes("susan") && cultOk.batch.missingOrgans.includes("betcher"));
  st = cultOk.state;

  // Провал культивации: теряет deg случайных зигот, но выжившие сохраняются.
  const progBatch = st.vault.find(b => b.kind === "progenoid");
  const cultFail = cultivateProgenoid(st, progBatch.id, { rollVal: 85, threshold: 50, rng: () => 0 });
  assert.equal(cultFail.success, false);
  assert.equal(cultFail.lostOrgans.length, 4, "85 vs 50 = 4 провала → 4 потерянных зиготы");
  assert.ok(cultFail.batch && cultFail.batch.kind === "progenoid");

  // Очистка и деградация стазиса.
  const tAdd = addVaultBatch(cultFail.state, { lineage: "VIII", kind: "progenoid", purity: "tainted", qty: 2 });
  const clOk = cleanseVaultBatch(tAdd.state, tAdd.batch.id, { rollVal: 15, threshold: 60 });
  assert.equal(clOk.success, true);
  assert.equal(clOk.newPurity, "degraded");

  const deg = degradeStasisVault(clOk.state);
  assert.ok(deg.degraded > 0 || deg.lost > 0);

  // Двусторонний перенос в Трюм и обратно.
  const cargoItem = buildCargoPayloadFromBatch(cultOk.batch, 1);
  assert.equal(cargoItem.type, "cargo");
  assert.equal(cargoItem.system.astartes, true);
  const back = buildBatchFromCargoItem(cargoItem);
  assert.equal(back.lineage, "VII");
  assert.equal(back.kind, "organSet");

  // Расход партии.
  const cons = consumeVaultUnits(cultOk.state, cultOk.batch.id, 1);
  assert.equal(cons.ok, true);
});

test("Конвейер Вознесения: скрининг, 13 операций, запрет Панциря без Прогеноидов, Раптор, Когорта, Ферма и выпуск Актора", () => {
  const asp = createAspirant({ name: "Кассиан", age: 11, lineage: "XIII", protocol: "primaris" });
  assert.equal(asp.totalOps, 14, "Примарис включает 13 классических + 1П операцию (итого 14)");

  // Скрининг совместимости.
  const scr = screenAspirant(asp, { rollVal: 20, threshold: 60, incompatD10: 8 });
  assert.equal(scr.detected, true);
  assert.equal(scr.incompatible, false);

  // Попытка поставить Чёрный Панцирь ДО Прогеноидов должна блокироваться (стр. 487).
  const blocked = applyImplantOperation(scr.aspirant, "op13_carapace", { medRoll: 10, medThreshold: 80, flRoll: 10, flThreshold: 80 });
  assert.equal(blocked.ok, false);

  // Проходим все операции Примарис (включая Прогеноиды до Панциря).
  let curAsp = scr.aspirant;
  for (const op of IMPLANT_OPERATIONS) {
    const r = applyImplantOperation(curAsp, op.id, { medRoll: 15, medThreshold: 80, flRoll: 15, flThreshold: 80 });
    assert.equal(r.ok, true, `Операция ${op.id} должна пройти`);
    assert.equal(r.success, true);
    curAsp = r.aspirant;
  }
  assert.equal(curAsp.status, "ready");
  curAsp = applyHypnoSession(curAsp, "carapace");
  curAsp = applyHypnoSession(curAsp, "loyalty");
  assert.ok(curAsp.hypnoDone.includes("carapace"));
  assert.equal(curAsp.loyaltySessions, 1);

  // Выпуск готового Актора-Примарис.
  const actorData = buildAstartesActorData(curAsp, { shipName: "Ударный Крейсер" });
  assert.equal(actorData.system.race, "astartes");
  assert.equal(actorData.system.subrace, "primaris");
  assert.equal(actorData.system.geneSeed.legion, "XIII");
  assert.ok(actorData.items.some(i => i.flags?.["warhammer-dbc"]?.geneOrgan === "betcher"), "Кислотный плевок выдан");

  // Раптор-Формула: у Железных Воинов 0% отторжения даже при 1d10 = 1!
  const iwRaptor = createAspirant({ name: "Хонсю", age: 15, lineage: "IV", protocol: "raptor" });
  const rOk = applyFastProtocol(iwRaptor, { medRoll: 20, medThreshold: 60, flRoll: 20, flThreshold: 60, rejectD10: 1 });
  assert.equal(rOk.success, true);
  assert.equal(rOk.aspirant.statPenalties.wp, -10);
  assert.equal(rOk.aspirant.statPenalties.int, -5);

  // Раптор-Формула у обычного легиона: при 1d10 = 2 наступает отторжение (30%).
  const stdRaptor = createAspirant({ name: "Новичок", age: 12, lineage: "XIII", protocol: "raptor" });
  const rRej = applyFastProtocol(stdRaptor, { medRoll: 20, medThreshold: 60, flRoll: 20, flThreshold: 60, rejectD10: 2 });
  assert.equal(rRej.success, false);
  assert.equal(rRej.rejected, true);
  assert.equal(rRej.aspirant.status, "dead");

  // Когорта и Ферма Геносемени.
  const cohort = resolveCohortRun(
    { id: "c1", name: "Призыв I", lineage: "IV", protocol: "classic", recruits: 20, geneSets: 10 },
    { medThreshold: 80, flThreshold: 80, rng: () => 0.1 }
  );
  assert.equal(cohort.status, "completed");
  assert.equal(cohort.results.rejected, 0, "У ЖВ нет отсева");
  assert.equal(cohort.results.survived, 10);

  const farmRes = harvestGeneFarm({ id: "f1", lineage: "XIII", seedsIn: 4, cyclesDone: 0 }, { rollVal: 3, threshold: 70 });
  assert.equal(farmRes.produced, 8, "Крит. успех на Ферме даёт ровно ×2 прогеноидов");
  assert.equal(farmRes.batchSpec.source, "farm");
  assert.equal(farmRes.batchSpec.maturity, "10-15");
});

test("Операционный Стол: Рубикон Примарис, извлечение Прогеноида и резолв Главного Апотекария", () => {
  // Рубикон Примарис: 3 крит. успеха → без смерти; 3 обычных → нужно Чудесное Спасение; 1 провал → смерть.
  const clean = evaluateRubiconOperation([
    { medRoll: 2, medThreshold: 50, flRoll: 3, flThreshold: 50 },
    { medRoll: 4, medThreshold: 50, flRoll: 5, flThreshold: 50 },
    { medRoll: 1, medThreshold: 50, flRoll: 2, flThreshold: 50 }
  ]);
  assert.equal(clean.outcome, "primarisClean");

  const miracle = evaluateRubiconOperation([
    { medRoll: 20, medThreshold: 50, flRoll: 20, flThreshold: 50 },
    { medRoll: 25, medThreshold: 50, flRoll: 25, flThreshold: 50 },
    { medRoll: 30, medThreshold: 50, flRoll: 30, flThreshold: 50 }
  ]);
  assert.equal(miracle.outcome, "primarisNeedsMiracle");

  const dead = evaluateRubiconOperation([
    { medRoll: 20, medThreshold: 50, flRoll: 20, flThreshold: 50 },
    { medRoll: 85, medThreshold: 50, flRoll: 25, flThreshold: 50 },
    { medRoll: 30, medThreshold: 50, flRoll: 30, flThreshold: 50 }
  ]);
  assert.equal(dead.outcome, "dead");

  // Извлечение прогеноида: грудной при жизни (−50) запускает дестабилизацию.
  const ext = evaluateProgenoidExtraction({ mode: "chest", rollVal: 20, baseMed: 60, facilityMed: 50, toolBonus: 20, reductorBonus: 20 });
  assert.equal(ext.threshold, 100);
  assert.equal(ext.test.success, true);
  assert.equal(ext.chestDestabilize, true);

  // Резолв Главного Апотекария с Нартецием, Редуктором и Консорциумом.
  const fakeDoc = {
    name: "Фабий", img: "x.png",
    system: {
      characteristics: { int: { total: 55 }, ag: { total: 45 } },
      skills: { medicae: { rank: "expert" } },
      groupSkills: {
        forbiddenLore: [
          { specialty: "Астартес", rank: "knows" },
          { specialty: "Импланты Астартес", rank: "veteran" }
        ]
      },
      geneSeed: { legion: "III", chapter: "consortium" }
    },
    items: [
      { type: "gear", name: "Narthecium / Нартеций" },
      { type: "gear", name: "Reductor / Редуктор" },
      { type: "talent", name: "Mastery (Medicae)" },
      { type: "talent", name: "Mastery (Forbidden Lore: Astartes Implants)" }
    ]
  };
  const ship = makeShip([], { apothecarion: { chiefUuid: "Actor.fabius" } });
  const chief = resolveChiefApothecary(ship, u => (u === "Actor.fabius" ? fakeDoc : null));
  assert.equal(chief.assigned, true);
  assert.equal(chief.medInt, 85);
  assert.equal(chief.flAi, 75);
  assert.equal(chief.toolBonus, 20);
  assert.equal(chief.reductorBonus, 20);
  assert.equal(chief.isConsortium, true);
  assert.equal(chief.meetsSurgeonReq, true);
  assert.equal(chief.hasMedMastery && chief.hasFlMastery, true);
});

test("Должность «Старший Апотекарий» в OFFICER_POSTS и двусторонняя синхронизация назначения/снятия с поста", () => {
  assert.ok(OFFICER_POSTS.includes(CHIEF_APOTHECARY_POST_TITLE), "«Старший Апотекарий» должен быть в OFFICER_POSTS");

  const fakeDoc = {
    name: "Брат Варион", img: "apo.png",
    system: { characteristics: { int: { total: 50 }, ag: { total: 40 } }, skills: { medicae: { rank: "veteran" } }, groupSkills: {} },
    items: []
  };
  const resolver = u => (u === "Actor.varion" ? fakeDoc : null);

  // Обычный «Старший Медикарий» НЕ подменяет Старшего Апотекария.
  const shipMed = makeShip([], {
    officers: [{ id: "m1", title: "Старший Медикарий", uuid: "Actor.varion", name: "Брат Варион", img: "apo.png" }]
  });
  assert.equal(resolveChiefApothecary(shipMed, resolver).assigned, false, "Старший Медикарий не должен намертво занимать пост Старшего Апотекария");

  // Назначение создаёт/заполняет должность «Старший Апотекарий» и chiefUuid.
  const assigned = planAssignChiefApothecary(shipMed, { uuid: "Actor.varion", name: "Брат Варион", img: "apo.png" });
  assert.equal(assigned.apothecarion.chiefUuid, "Actor.varion");
  const apoPost = assigned.officers.find(o => o.title === "Старший Апотекарий");
  assert.ok(apoPost && apoPost.uuid === "Actor.varion");

  const shipAssigned = makeShip([], { apothecarion: assigned.apothecarion, officers: assigned.officers });
  assert.equal(resolveChiefApothecary(shipAssigned, resolver).assigned, true);

  // Снятие очищает и chiefUuid, и должность «Старший Апотекарий» (не трогая «Старший Медикарий»).
  const cleared = planClearChiefApothecary(shipAssigned);
  assert.equal(cleared.apothecarion.chiefUuid, "");
  assert.equal(cleared.officers.find(o => o.title === "Старший Апотекарий").uuid, "");
  assert.equal(cleared.officers.find(o => o.title === "Старший Медикарий").uuid, "Actor.varion");

  const shipCleared = makeShip([], { apothecarion: cleared.apothecarion, officers: cleared.officers });
  assert.equal(resolveChiefApothecary(shipCleared, resolver).assigned, false, "После снятия пост Старшего Апотекария должен быть свободен");
});

test("Все 7 тумблеров Корабельного Апотекариона зарегистрированы в init.mjs и схеме настроек DBC", () => {
  const root = process.cwd();
  const initSrc = fs.readFileSync(path.join(root, "module/boot/init.mjs"), "utf8");
  const schemaSrc = fs.readFileSync(path.join(root, "module/apps/settings/schema-items-world.mjs"), "utf8");
  for (const key of Object.keys(APOTHECARION_SETTING_DEFAULTS)) {
    assert.ok(initSrc.includes(`"${key}"`), `Отсутствует регистрация ${key} в init.mjs`);
    assert.ok(schemaSrc.includes(`"${key}"`), `Отсутствует тумблер ${key} в schema-items-world.mjs`);
  }
});

test("Химерная спайка требует вторую имеющуюся партию ДРУГОГО легиона (и не допускает один и тот же легион)", () => {
  let state = normalizeApothecarionState({});
  const bNL = addVaultBatch(state, { lineage: "VIII", kind: "progenoid", qty: 74 });
  state = bNL.state;

  // В Своде только VIII Легион → партнёров нет, Химерная спайка со складом заблокирована!
  assert.equal(resolveChimericVaultPartners(state.vault, "VIII", { excludeBatchId: bNL.batch.id }).length, 0);
  const blockedSolo = validateChimericSpliceSelection({
    vault: state.vault, primaryBatchId: bNL.batch.id, secondaryBatchId: "", sets: 10
  });
  assert.equal(blockedSolo.ok, false);
  assert.match(blockedSolo.error, /другого.*легион|другой линии/i);

  // Добавляем второй легион (XIII Ультрамарины ×4)
  const bUM = addVaultBatch(state, { lineage: "XIII", kind: "progenoid", qty: 4 });
  state = bUM.state;

  const partners = resolveChimericVaultPartners(state.vault, "VIII", { excludeBatchId: bNL.batch.id });
  assert.equal(partners.length, 1);
  assert.equal(partners[0].lineage, "XIII");

  // Если не выбрали вторую партию — отклоняется
  assert.equal(validateChimericSpliceSelection({
    vault: state.vault, primaryBatchId: bNL.batch.id, secondaryBatchId: "", sets: 6
  }).ok, false);

  // Валидная когорта (запрошено 10 комплектов, но XIII ×4 → макс. 8 химерных: 4 VIII + 4 XIII)
  const okCoh = validateChimericSpliceSelection({
    vault: state.vault, primaryBatchId: bNL.batch.id, secondaryBatchId: bUM.batch.id, sets: 10
  });
  assert.equal(okCoh.ok, true);
  assert.equal(okCoh.primaryLineage, "VIII");
  assert.equal(okCoh.secondaryLineage, "XIII");
  assert.equal(okCoh.totalSets, 8);
  assert.deepEqual(okCoh.consume.map(c => c.qty), [4, 4]);

  // Одиночный аспирант (sets: 1) списывает по 1 ед. из каждой линии
  const okAsp = validateChimericSpliceSelection({
    vault: state.vault, primaryBatchId: bNL.batch.id, secondaryBatchId: bUM.batch.id, sets: 1
  });
  assert.equal(okAsp.ok, true);
  assert.deepEqual(okAsp.consume.map(c => c.qty), [1, 1]);

  // Свободный режим ГМа (без склада) всё равно запрещает один и тот же легион
  assert.equal(validateChimericSpliceSelection({
    vault: state.vault, primaryBatchId: "", primaryLineage: "VIII", secondaryLineage: "VIII", sets: 5
  }).ok, false);
  assert.equal(validateChimericSpliceSelection({
    vault: state.vault, primaryBatchId: "", primaryLineage: "VIII", secondaryLineage: "IV", sets: 5
  }).ok, true);
});

test("Летопись Апотекариона поддерживает выборочное удаление отдельных записей по id и индексу", () => {
  let state = normalizeApothecarionState({});
  state = pushApothecarionLog(state, { title: "Запись 1", text: "A" });
  state = pushApothecarionLog(state, { title: "Запись 2", text: "B" });
  state = pushApothecarionLog(state, { title: "Запись 3", text: "C" });
  assert.equal(state.log.length, 3);

  // Удаляем среднюю запись по id
  const midId = state.log[1].id;
  const afterId = removeApothecarionLogEntry(state, { id: midId });
  assert.equal(afterId.log.length, 2);
  assert.deepEqual(afterId.log.map(l => l.title), ["Запись 3", "Запись 1"]);

  // Удаляем запись без id (legacy) по индексу
  const legacy = { ...afterId, log: [{ title: "Старая 1" }, { title: "Старая 2" }] };
  const afterIdx = removeApothecarionLogEntry(legacy, { id: "", index: 0 });
  assert.deepEqual(afterIdx.log.map(l => l.title), ["Старая 2"]);
});
