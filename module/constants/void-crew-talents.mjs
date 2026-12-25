// module/constants/void-crew-talents.mjs
// ════════════════════════════════════════════════════════════════════════
//  Мост талантов офицеров экипажа для пустотных кораблей (Книга Пустоты v.2).
//  Строго L1 (constants): нулевой импорт из helpers/, data/, combat/, sheets/.
//  Охватывает все 76 канонических талантов «Книги Пустоты» (Пустоход,
//  Пустотный волк, Дух машины, Псайкер, Варп-навигация, Ген навигатора)
//  плюс 4 базовых корабельно-значимых таланта (Aegis of Will, Air of Authority,
//  Iron Discipline, Crack Shot) = 80 спецификаций.
// ════════════════════════════════════════════════════════════════════════

function _normText(str) {
  return String(str || "")
    .toLowerCase()
    .replace(/[’`´]/g, "'")
    .replace(/ё/g, "е")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Нормализация имени таланта для сопоставления:
 * возвращает массив ключей (полное имя, EN-часть, RU-часть, без скобок специализации).
 */
export function normalizeVoidTalentName(raw) {
  const s = _normText(raw);
  if (!s) return [];
  const out = new Set();
  const pushClean = (part) => {
    const t = part.trim();
    if (!t) return;
    out.add(t);
    const noParen = t.replace(/\s*\([^)]*\)\s*/g, " ").replace(/\s+/g, " ").trim();
    if (noParen) out.add(noParen);
  };
  pushClean(s);
  if (s.includes("/")) {
    for (const seg of s.split("/")) pushClean(seg);
  }
  return [...out];
}

function _charBonus(actor, key) {
  const c = actor?.system?.characteristics?.[key];
  if (!c) return 0;
  if (c.bonus !== undefined && c.bonus !== null && Number.isFinite(Number(c.bonus))) {
    return Number(c.bonus);
  }
  const total = Number(c.total ?? c.base) || 0;
  return Math.floor(total / 10);
}

function _skillRankLevel(actor, skillKeys = [], specPattern = null) {
  const skills = actor?.system?.skills;
  const groupSkills = actor?.system?.groupSkills;
  let best = 0;
  for (const key of skillKeys) {
    const grp = groupSkills?.[key];
    if (Array.isArray(grp)) {
      for (const entry of grp) {
        const label = String(entry?.specialty || entry?.name || entry?.label || "");
        if (specPattern && !specPattern.test(label)) continue;
        const lv = _rankNum(entry?.rank ?? entry?.level ?? entry?.advancement ?? entry?.mod);
        if (lv > best) best = lv;
      }
    } else if (grp && typeof grp === "object") {
      for (const [k, entry] of Object.entries(grp)) {
        const label = `${k} ${entry?.specialty || entry?.name || entry?.label || ""}`;
        if (specPattern && !specPattern.test(label)) continue;
        const lv = _rankNum(entry?.rank ?? entry?.level ?? entry?.advancement ?? entry?.mod);
        if (lv > best) best = lv;
      }
    }
    const sk = skills?.[key];
    if (!sk) continue;
    if (Array.isArray(sk.specialties)) {
      for (const sp of sk.specialties) {
        if (specPattern && !specPattern.test(String(sp?.specialty || sp?.name || sp?.label || ""))) continue;
        const lv = _rankNum(sp?.rank ?? sp?.level ?? sp?.advancement ?? sp?.mod);
        if (lv > best) best = lv;
      }
    } else if (sk.specialties && typeof sk.specialties === "object") {
      for (const [k, sp] of Object.entries(sk.specialties)) {
        const label = `${k} ${sp?.specialty || sp?.name || sp?.label || ""}`;
        if (specPattern && !specPattern.test(label)) continue;
        const lv = _rankNum(sp?.rank ?? sp?.level ?? sp?.advancement ?? sp?.mod);
        if (lv > best) best = lv;
      }
    } else {
      const lv = _rankNum(sk.rank ?? sk.level ?? sk.advancement ?? sk.mod);
      if (lv > best) best = lv;
    }
  }
  return best;
}

function _rankNum(raw) {
  const n = Number(raw);
  if (raw !== "" && raw !== null && raw !== undefined && Number.isFinite(n)) {
    if (n >= 30) return 4;
    if (n >= 20) return 3;
    if (n >= 10) return 2;
    if (n >= 1 && n <= 4) return Math.floor(n);
    return 0;
  }
  const s = String(raw || "").trim().toLowerCase();
  if (!s || s === "untrained" || s.includes("нетренир")) return 0;
  if (s === "master" || s === "veteran" || s === "expert"
    || s.includes("+40") || s.includes("+30") || s.includes("master") || s.includes("мастер") || s.includes("ветеран")) return 4;
  if (s === "experienced" || s.includes("+20") || s.includes("опыт")) return 3;
  if (s === "trained" || s.includes("+10") || s.includes("trained") || s.includes("тренир") || s.includes("обуч")) return 2;
  if (s === "known" || s === "knows" || s.includes("known") || s.includes("знак") || s.includes("знает") || s.includes("+0")) return 1;
  return 0;
}

function _spec(key, en, ru, group, tier, summary, apply = null, extraAliases = []) {
  const aliases = new Set([
    ...normalizeVoidTalentName(en),
    ...normalizeVoidTalentName(ru),
    ...normalizeVoidTalentName(`${en} / ${ru}`)
  ]);
  for (const a of extraAliases) {
    for (const n of normalizeVoidTalentName(a)) aliases.add(n);
  }
  return Object.freeze({
    key,
    en,
    ru,
    name: `${en} / ${ru}`,
    group,
    tier,
    summary,
    aliases: Object.freeze([...aliases]),
    apply: typeof apply === "function" ? apply : null
  });
}

function _addOrder(ctx, orderKey, amount) {
  if (!orderKey || !amount) return;
  ctx.orderMods[orderKey] = (ctx.orderMods[orderKey] || 0) + amount;
}

/**
 * Полный канонический реестр 80 корабельных / пустотных / варп-талантов экипажа.
 * Ключ — канонический camelCase-идентификатор таланта.
 */
export const VOID_CREW_TALENT_SPECS = Object.freeze({
  // ══════════════════ КНИГА ПУСТОТЫ — ПУСТОХОД (27) ══════════════════
  rationRationing: _spec(
    "rationRationing", "Ration Rationing", "Нормирование пайков", "Пустоход", 1,
    "Впроголодь CM падает на 1 вместо 2 (−1 к потерям морали от нехватки).",
    (ctx) => { ctx.moraleLossReduce += 1; ctx.flags.rationRationing = true; }
  ),
  chartaArtifex: _spec(
    "chartaArtifex", "Charta-artifex", "Карто-артифекс", "Пустоход", 1,
    "+10 Awareness/P в варпе и при обнаружении звёздных явлений (+5 DT для сканирования).",
    (ctx) => { ctx.dtBonus += 5; ctx.warpNavBonus += 5; ctx.flags.chartaArtifex = true; }
  ),
  guidingHand: _spec(
    "guidingHand", "Guiding Hand", "Направляющая рука", "Пустоход", 1,
    "+5/+10/+15 CR экипажа при Trade (Voidfarer) +10/+20/+30.",
    (ctx, actor) => {
      const rank = _skillRankLevel(actor, ["trade"], /voidfarer|пустоход|космоход|мореход/i);
      const bonus = rank >= 4 ? 15 : rank >= 3 ? 10 : 5;
      ctx.crBonus = Math.max(ctx.crBonus, bonus);
      ctx.flags.guidingHand = bonus;
    }
  ),
  fireFighter: _spec(
    "fireFighter", "Fire Fighter", "Борец с огнём", "Пустоход", 1,
    "+20 к тестам Command при тушении пожаров на борту.",
    (ctx) => { ctx.firefightBonus += 20; _addOrder(ctx, "firefighting", 20); }
  ),
  appealToTheCrew: _spec(
    "appealToTheCrew", "Appeal to the Crew", "Воззвание к экипажу", "Пустоход", 1,
    "+10 к Длительному Действию «Навались!».",
    (ctx) => { ctx.commandBonus += 5; _addOrder(ctx, "putBacks", 10); }
  ),
  preservationOfAnUndefiledSpirit: _spec(
    "preservationOfAnUndefiledSpirit", "Preservation of an Undefiled Spirit", "Сохранение неосквернённого духа", "Пустоход", 1,
    "+10 к ритуалам Очищения корабля от Осквернения.",
    (ctx) => { ctx.flags.purifyBonus = (ctx.flags.purifyBonus || 0) + 10; }
  ),
  thirstForDesecration: _spec(
    "thirstForDesecration", "Thirst for Desecration", "Жажда осквернения", "Пустоход", 1,
    "+10 к ритуалу Осквернения Пустотного Титана.",
    (ctx) => { ctx.flags.desecrateBonus = (ctx.flags.desecrateBonus || 0) + 10; }
  ),
  ruthlessSorting: _spec(
    "ruthlessSorting", "Ruthless Sorting", "Безжалостная сортировка", "Пустоход", 1,
    "+10 к «Сортировке раненых» и −1 к потерям CP при авариях.",
    (ctx) => { ctx.cpLossReduce += 1; _addOrder(ctx, "triage", 10); }
  ),
  unblinkingWatch: _spec(
    "unblinkingWatch", "Unblinking Watch", "Пристальный взгляд", "Пустоход", 1,
    "Преимущество и +1 Успех на Scrutiny + DT при обнаружении кораблей (+5 DT).",
    (ctx) => { ctx.dtBonus += 5; _addOrder(ctx, "activeAugury", 10); ctx.flags.unblinkingWatch = true; }
  ),
  orbitalReckoner: _spec(
    "orbitalReckoner", "Orbital Reckoner", "Знаток орбит", "Пустоход", 1,
    "+10 к Курсу на упреждение; Прокладка курса сокращает перелёт до 1/3.",
    (ctx) => { ctx.slingshotBonus += 10; ctx.warpDurationReduce += 1; ctx.flags.orbitalReckoner = true; }
  ),
  prospector: _spec(
    "prospector", "Prospector", "Рудознатец", "Пустоход", 1,
    "+10 к Разведке недр и тестам Trade (Earthworks) при добыче.",
    (ctx) => { ctx.flags.prospectorBonus = (ctx.flags.prospectorBonus || 0) + 10; }
  ),
  forager: _spec(
    "forager", "Forager", "Добытчик", "Пустоход", 1,
    "Раз в неделю Survival(P) у живого мира даёт 1+СУ грузов провизии.",
    (ctx) => { ctx.flags.forager = true; }
  ),
  factotumCase: _spec(
    "factotumCase", "The Factotum Case", "Дело Фактотума", "Пустоход", 2,
    "+10 к реквизиции узлов, обслуживания и припасов (+1 груз при успехе).",
    (ctx) => { ctx.flags.factotumBonus = (ctx.flags.factotumBonus || 0) + 10; }
  ),
  divisionOfSpoils: _spec(
    "divisionOfSpoils", "Division of Spoils", "Делёж добычи", "Пустоход", 2,
    "Доп. тест Commerce(I) при трате Inf на CM (+1 CM за СУ).",
    (ctx) => { ctx.moraleLossReduce += 1; ctx.flags.divisionOfSpoils = true; }
  ),
  mutantRecruitment: _spec(
    "mutantRecruitment", "Mutant Recruitment", "Вербовка мутантов", "Пустоход", 2,
    "После боя рейд в нижние палубы восстанавливает 1d5 CP ценой −1 CM.",
    (ctx) => { ctx.flags.mutantRecruitment = true; }
  ),
  manipulationOfFacts: _spec(
    "manipulationOfFacts", "Manipulation of Facts", "Манипулирование фактами", "Пустоход", 2,
    "+10 к Длительному Действию «Дезинформация».",
    (ctx) => { _addOrder(ctx, "disinfo", 10); }
  ),
  viciousSigils: _spec(
    "viciousSigils", "Vicious Sigils", "Порочные сигилы", "Пустоход", 2,
    "При «Ударил-отступил» позволяет провести осквернение вражеского корабля.",
    (ctx) => { ctx.hitAndRunBonus += 5; ctx.flags.viciousSigils = true; }
  ),
  captainOnTheBridge: _spec(
    "captainOnTheBridge", "Captain on the Bridge", "Капитан на мостике", "Пустоход", 2,
    "За Длительное Действие даёт +10 к любому корабельному действию (не складывается).",
    (ctx) => {
      if (!ctx.flags.captainOnTheBridge) {
        ctx.commandBonus += 10;
        ctx.flags.captainOnTheBridge = true;
      }
    }
  ),
  byTheCaptainsWill: _spec(
    "byTheCaptainsWill", "By the Captain's Will", "По воле капитана", "Пустоход", 2,
    "+10 ко всем корабельным действиям на основе Command.",
    (ctx) => {
      ctx.commandBonus += 10;
      _addOrder(ctx, "repelBoarders", 10);
      _addOrder(ctx, "firefighting", 10);
      _addOrder(ctx, "fireOnMove", 10);
      _addOrder(ctx, "focusedEfforts", 10);
      _addOrder(ctx, "fastReload", 10);
      _addOrder(ctx, "doubleTorps", 10);
    },
    ["By the Captain’s Will"]
  ),
  disciplinaryOfficer: _spec(
    "disciplinaryOfficer", "Disciplinary Officer", "Надзиратель за дисциплиной", "Пустоход", 2,
    "Тесты Command с участием экипажа не получают штрафов за снижение CM.",
    (ctx) => { ctx.flags.ignoreCmCommandPenalty = true; }
  ),
  continuationOfFleshAndSoul: _spec(
    "continuationOfFleshAndSoul", "Continuation of Flesh and Soul", "Продолжение плоти и души", "Пустоход", 2,
    "Сдвиг броска по таблице Искажений корабля на ±Inf.b.",
    (ctx) => { ctx.flags.continuationOfFleshAndSoul = true; }
  ),
  slingshotMaster: _spec(
    "slingshotMaster", "Slingshot Master", "Мастер пращи", "Пустоход", 2,
    "+10 к Гравитационному манёвру (планета −1 сут./2 СУ, газовый гигант до 4 сут.).",
    (ctx) => { ctx.slingshotBonus += 10; ctx.mnBonus += 5; ctx.flags.slingshotMaster = true; }
  ),
  carefulExtraction: _spec(
    "carefulExtraction", "Careful Extraction", "Бережная выработка", "Пустоход", 2,
    "−1 к броску 1d5 снижения Изобилия при добыче (мин. 1).",
    (ctx) => { ctx.flags.carefulExtraction = true; }
  ),
  toyOfTheGodsChosen: _spec(
    "toyOfTheGodsChosen", "Toy of the Gods' Chosen", "Игрушка избранника богов", "Пустоход", 3,
    "При броске на Искажения корабля бросает дважды и выбирает результат.",
    (ctx) => { ctx.flags.toyOfTheGodsChosen = true; },
    ["Toy of the Gods’ Chosen"]
  ),
  firstAfterTheGods: _spec(
    "firstAfterTheGods", "First After the Gods", "Первый после богов", "Пустоход", 3,
    "Трата Очка Бесчестия позволяет перебросить любое проваленное корабельное действие экипажа.",
    (ctx) => { ctx.flags.firstAfterTheGods = true; }
  ),
  pityOfWarp: _spec(
    "pityOfWarp", "Pity of Warp", "Жалость варпа", "Пустоход", 3,
    "При успешном ритуале Очищения корабля не требуется проверка Inf на Порчу.",
    (ctx) => { ctx.flags.pityOfWarp = true; }
  ),
  worldbreaker: _spec(
    "worldbreaker", "Worldbreaker", "Разоритель миров", "Пустоход", 3,
    "Два теста добычи в сутки вместо одного (цена: 1d10 истощения Изобилия).",
    (ctx) => { ctx.flags.worldbreaker = true; }
  ),

  // ══════════════════ КНИГА ПУСТОТЫ — ПУСТОТНЫЙ ВОЛК (17) ══════════════════
  voxSilence: _spec(
    "voxSilence", "Vox Silence", "Вокс-тишина", "Пустотный волк", 1,
    "+20 к Длительному Действию «Заглушить коммуникации».",
    (ctx) => { _addOrder(ctx, "jamComms", 20); }
  ),
  flightCommander: _spec(
    "flightCommander", "Flight Commander", "Командир звена", "Пустотный волк", 1,
    "1/СХ переброс проваленного Operate (Voidship) при руководстве эскадрильей (+5 к ордонансу).",
    (ctx) => { ctx.ordnanceBonus += 5; ctx.flags.flightCommanderReroll = true; }
  ),
  calculationOfTrajectories: _spec(
    "calculationOfTrajectories", "Calculation of Trajectories", "Расчёт траекторий", "Пустотный волк", 1,
    "Дополнительные +5 BS при стрельбе по цели под «Захватом цели».",
    (ctx) => { ctx.lockOnBonus += 5; ctx.flags.calculationOfTrajectories = true; }
  ),
  chaoticPattern: _spec(
    "chaoticPattern", "Chaotic Pattern", "Хаотичный паттерн", "Пустотный волк", 1,
    "+10 к тестам «Манёвра уклонения» (+5 MN).",
    (ctx) => { ctx.mnBonus += 5; _addOrder(ctx, "evasive", 10); }
  ),
  boarder: _spec(
    "boarder", "Boarder", "Абордажник", "Пустотный волк", 2,
    "+10 ко всем тестам Абордажа, «Ударил-отступил» и их отражения.",
    (ctx) => {
      ctx.boardingBonus += 10;
      ctx.hitAndRunBonus += 10;
      _addOrder(ctx, "repelBoarders", 10);
      _addOrder(ctx, "hitAndRun", 10);
    }
  ),
  knowTheEnemy: _spec(
    "knowTheEnemy", "Know the Enemy", "Познай врага", "Пустотный волк", 2,
    "+1 доп. Успех при успешной «Направленной авгурии».",
    (ctx) => { ctx.dtBonus += 5; _addOrder(ctx, "focusedAugury", 10); ctx.flags.knowTheEnemyExtraDos = true; }
  ),
  unityWithTheAugurs: _spec(
    "unityWithTheAugurs", "Unity with the Augurs", "Единение с авгурами", "Пустотный волк", 2,
    "1/СХ переброс проваленного теста, использующего DT.",
    (ctx) => { ctx.dtBonus += 5; ctx.flags.unityAugursReroll = true; }
  ),
  boardingRamming: _spec(
    "boardingRamming", "Boarding Ramming", "Абордажный таран", "Пустотный волк", 2,
    "Немедленный абордаж сразу после успешного тарана (штраф −5×полученный урон тарана).",
    (ctx) => { ctx.boardingBonus += 5; ctx.flags.boardingRamming = true; }
  ),
  contagion: _spec(
    "contagion", "Contagion", "Заражение", "Пустотный волк", 2,
    "При «Ударил-отступил» заменяет Пожар на Заражение (лечение Medicae, доп. урон CP/CM).",
    (ctx) => { ctx.hitAndRunBonus += 5; ctx.flags.contagion = true; }
  ),
  voidBallistics: _spec(
    "voidBallistics", "Void Ballistics", "Пустотная баллистика", "Пустотный волк", 2,
    "Разрешает стрельбу на экстремальной дистанции (RNG×2 — RNG×3) с −30 BS.",
    (ctx) => { ctx.macroBsBonus += 5; ctx.lanceBsBonus += 5; ctx.flags.voidBallistics = true; }
  ),
  anomalyHunter: _spec(
    "anomalyHunter", "Anomaly Hunter", "Охотник за аномалиями", "Пустотный волк", 2,
    "Сразу определяет категорию аномалий при сканировании системы; +10 к Изучению издалека.",
    (ctx) => { ctx.dtBonus += 5; ctx.flags.anomalyHunter = true; }
  ),
  ordnanceMaster: _spec(
    "ordnanceMaster", "Ordnance Master", "Мастер ордонанса", "Пустотный волк", 2,
    "+10 к «Переоснастить ордонанс», перенос 2 грузов за Успех (+5 BS торпед).",
    (ctx) => { ctx.ordnanceBonus += 10; ctx.torpedoBsBonus += 5; _addOrder(ctx, "rearmOrdnance", 10); }
  ),
  holdTheHelm: _spec(
    "holdTheHelm", "Hold the Helm", "Держи штурвал", "Пустотный волк", 3,
    "1/СХ переброс любого проваленного теста Манёвра (+5 MN).",
    (ctx) => { ctx.mnBonus += 5; ctx.flags.holdTheHelmReroll = true; },
    ["Master Helmsman", "Мастер-рулевой"]
  ),
  signalSlayer: _spec(
    "signalSlayer", "Signal Slayer", "Убийца сигналов", "Пустотный волк", 3,
    "«Заглушить коммуникации» глушит столько кораблей, сколько Успехов (+10 к глушению).",
    (ctx) => { _addOrder(ctx, "jamComms", 10); ctx.flags.signalSlayerMultiJam = true; }
  ),
  masterGunner: _spec(
    "masterGunner", "Master Gunner", "Мастер-канонир", "Пустотный волк", 3,
    "1/СХ переброс проваленного теста Стрельбы из корабельного орудия (+5 BS).",
    (ctx) => { ctx.bsBonus += 5; ctx.flags.masterGunnerReroll = true; }
  ),
  voidTactician: _spec(
    "voidTactician", "Void Tactician", "Пустотный тактик", "Пустотный волк", 3,
    "+10 ко всем тестам BS при Стрельбе из корабельных орудий.",
    (ctx) => { ctx.bsBonus += 10; }
  ),
  bestOfTheBest: _spec(
    "bestOfTheBest", "Best of the Best", "Лучший из лучших", "Пустотный волк", 3,
    "Победа при ничьей в Operate (Voidship/Aeronautica) и 1/СХ переброс (+5 MN).",
    (ctx) => { ctx.mnBonus += 5; ctx.flags.bestOfTheBest = true; }
  ),

  // ══════════════════ КНИГА ПУСТОТЫ — ДУХ МАШИНЫ (7) ══════════════════
  omnissianCongregator: _spec(
    "omnissianCongregator", "Omnissian Congregator", "Омниссианский конгрегатор", "Дух машины", 1,
    "+10 к Длительному Действию «Помощь Духу Машины».",
    (ctx) => { ctx.repairBonus += 5; _addOrder(ctx, "aidSpirit", 10); }
  ),
  comprehensionOfTheEngine: _spec(
    "comprehensionOfTheEngine", "Comprehension of the Engine", "Постижение двигателя", "Дух машины", 1,
    "+10 к Длительному Действию «Полный вперёд».",
    (ctx) => { _addOrder(ctx, "flankSpeed", 10); ctx.flags.comprehensionOfTheEngine = true; }
  ),
  everyMinuteCounts: _spec(
    "everyMinuteCounts", "Every Minute Counts", "Каждая минута на счету", "Дух машины", 1,
    "За Очко Бесчестия переброс 1d5 длительности «Срочного ремонта» (+5 к ремонту).",
    (ctx) => { ctx.repairBonus += 5; _addOrder(ctx, "emergencyRep", 5); ctx.flags.everyMinuteCounts = true; }
  ),
  blessingOfTheDrill: _spec(
    "blessingOfTheDrill", "Blessing of the Drill", "Благословение бура", "Дух машины", 1,
    "+10 к тестам Добычи узлом после смены литаний.",
    (ctx) => { ctx.flags.drillBonus = (ctx.flags.drillBonus || 0) + 10; }
  ),
  steadyHand: _spec(
    "steadyHand", "Steady Hand", "Твёрдая рука", "Дух машины", 1,
    "Трата Очка Бесчестия позволяет перебросить проваленный тест Длительного Действия.",
    (ctx) => { ctx.flags.steadyHand = true; }
  ),
  patchingTheSacredFrame: _spec(
    "patchingTheSacredFrame", "Patching the Sacred Frame", "Латание священного корпуса", "Дух машины", 2,
    "Длительный ремонт восстанавливает дополнительно +I.b HI (+5 к ремонту).",
    (ctx, actor) => {
      ctx.repairBonus += 5;
      ctx.flags.patchHiBonus = (ctx.flags.patchHiBonus || 0) + Math.max(1, _charBonus(actor, "int"));
    }
  ),
  masterEnginseer: _spec(
    "masterEnginseer", "Master Enginseer", "Мастер-машиновед", "Дух машины", 3,
    "За Очко Бесчестия авто-успех всего Длительного ремонта либо срок установки узла вдвое ниже (+10 ремонт).",
    (ctx) => { ctx.repairBonus += 10; _addOrder(ctx, "emergencyRep", 10); ctx.flags.masterEnginseer = true; }
  ),

  // ══════════════════ КНИГА ПУСТОТЫ — ПСАЙКЕР (7) ══════════════════
  stormTemperedMind: _spec(
    "stormTemperedMind", "Storm-Tempered Mind", "Закалённый бурей", "Псайкер", 1,
    "Два броска по Таблице Воздействия варпа при астропередаче, выбор результата.",
    (ctx) => { ctx.astropathBonus += 5; ctx.flags.stormTemperedMind = true; }
  ),
  frontierChoir: _spec(
    "frontierChoir", "Frontier Choir", "Хор окраин", "Псайкер", 1,
    "+10 к психотестам корабельных техник Прорицания (и +10 Survival).",
    (ctx) => { ctx.divinationPsychicBonus += 10; ctx.flags.frontierChoir = true; }
  ),
  exploratorCipher: _spec(
    "exploratorCipher", "Explorator Cipher", "Шифры эксплораторов", "Псайкер", 1,
    "+5 к расшифровке астросообщений за каждые 2 I.b.",
    (ctx, actor) => {
      const ib = _charBonus(actor, "int");
      ctx.astropathBonus += Math.max(5, Math.floor(ib / 2) * 5);
    }
  ),
  vaultOfVoices: _spec(
    "vaultOfVoices", "Vault of Voices", "Темница голосов", "Псайкер", 1,
    "Шифрование астросообщения не удваивает время манифестации Astral Telepathy.",
    (ctx) => { ctx.astropathBonus += 5; ctx.flags.vaultOfVoices = true; }
  ),
  astrotelepathicResonance: _spec(
    "astrotelepathicResonance", "Astrotelepathic Resonance", "Астротелепатический резонанс", "Псайкер", 2,
    "Объединяет до P.b астропатов в хор для Помощи (+10 к астропатии).",
    (ctx, actor) => {
      ctx.astropathBonus += 10;
      ctx.flags.choirMaxHelpers = Math.max(ctx.flags.choirMaxHelpers || 0, Math.max(1, _charBonus(actor, "per")));
    }
  ),
  channelMastery: _spec(
    "channelMastery", "Channel Mastery", "Мастер Проведения", "Псайкер", 3,
    "Соло-манифестация корабельных психотехник как хор (½ PR, +10 к корабельной псайкане).",
    (ctx) => { ctx.voidPsychicBonus += 10; ctx.flags.channelMastery = true; }
  ),
  relayAdept: _spec(
    "relayAdept", "Relay Adept", "Адепт-Ретранслятор", "Псайкер", 3,
    "Ретрансляция без нового теста с тем же числом СУ; +10 к Astral Listener.",
    (ctx) => { ctx.astropathBonus += 10; ctx.flags.relayAdept = true; }
  ),

  // ══════════════════ КНИГА ПУСТОТЫ — ВАРП-НАВИГАЦИЯ (13) ══════════════════
  burdenOfResponsibility: _spec(
    "burdenOfResponsibility", "Burden of Responsibility", "Груз ответственности", "Варп-навигация", 1,
    "+5 к тестам Navigation (Warp) при ведении корабля в варпе.",
    (ctx) => { ctx.warpNavBonus += 5; }
  ),
  vectorizationMaster: _spec(
    "vectorizationMaster", "Vectorization Master", "Мастер наведения", "Варп-навигация", 1,
    "«Варп-наведение» (с −10) покрывает одновременно и Стрельбу, и Манёвры.",
    (ctx) => { ctx.warpNavBonus += 5; ctx.flags.vectorizationMaster = true; }
  ),
  likeAtHome: _spec(
    "likeAtHome", "Like at Home", "Как дома", "Варп-навигация", 1,
    "+20 ко всем тестам варп-путешествия в выбранном варп-шторме.",
    (ctx) => { ctx.warpNavBonus += 20; ctx.flags.likeAtHome = true; }
  ),
  navigatorPrimaris: _spec(
    "navigatorPrimaris", "Navigator Primaris", "Навигатор Примарис", "Варп-навигация", 1,
    "+10 ко всем тестам Navigation (Warp) при проведении флотилий.",
    (ctx) => { ctx.warpNavBonus += 10; ctx.flags.navigatorPrimaris = true; }
  ),
  lodesman: _spec(
    "lodesman", "Lodesman", "Лоцман", "Варп-навигация", 1,
    "Знание 5 Предполагаемых или 3 Известных варп-маршрутов региона.",
    (ctx) => { ctx.warpNavBonus += 5; ctx.flags.lodesman = true; }
  ),
  practicedEye: _spec(
    "practicedEye", "Practiced Eye", "Намётанный взгляд", "Варп-навигация", 1,
    "+10 по выбранному признаку маршрута или −10 к броскам варп-столкновений.",
    (ctx) => { ctx.warpNavBonus += 10; ctx.warpEncounterMod -= 10; ctx.flags.practicedEye = true; }
  ),
  rideTheWaves: _spec(
    "rideTheWaves", "Ride the Waves", "Оседлать волны", "Варп-навигация", 2,
    "«Варп-наведение» может сдвигать броски таблиц варп-боя на ±P.b.",
    (ctx, actor) => {
      ctx.flags.rideTheWaves = true;
      ctx.flags.rideTheWavesPb = Math.max(ctx.flags.rideTheWavesPb || 0, Math.max(1, _charBonus(actor, "per")));
    }
  ),
  corruptedLight: _spec(
    "corruptedLight", "Corrupted Light", "Осквернённый свет", "Варп-навигация", 2,
    "Навигация по маяку Хаоса/варп-шторма (−20 столкновения / −1d5 дней / сдвиг ±Inf.b).",
    (ctx) => { ctx.warpEncounterMod -= 10; ctx.warpDurationReduce += 1; ctx.flags.corruptedLight = true; }
  ),
  warpEngineExpert: _spec(
    "warpEngineExpert", "Warp Engine Expert", "Знаток варп-двигателей", "Варп-навигация", 2,
    "Штраф несинхронизированных варп-двигателей во флотилии снижен до −5.",
    (ctx) => { ctx.warpNavBonus += 5; ctx.flags.warpEngineExpert = true; }
  ),
  eyeOfANeedle: _spec(
    "eyeOfANeedle", "Eye of a Needle", "Игольное ушко", "Варп-навигация", 2,
    "Снимает штраф разницы классов кораблей флотилии при варп-навигации.",
    (ctx) => { ctx.warpNavBonus += 5; ctx.flags.eyeOfANeedle = true; }
  ),
  weightOfStars: _spec(
    "weightOfStars", "Weight of Stars", "Тяжесть звёзд", "Варп-навигация", 2,
    "Сдвиг румба точки Мандевиля при выходе из варпа на ±½ P.b.",
    (ctx) => { ctx.warpNavBonus += 5; ctx.flags.weightOfStars = true; }
  ),
  veilPiercingGaze: _spec(
    "veilPiercingGaze", "Veil-Piercing Gaze", "Пронзающий завесу взгляд", "Варп-навигация", 3,
    "Выбор румба при Точном выходе и 2 броска при Слегка отклонившемся.",
    (ctx) => { ctx.warpNavBonus += 10; ctx.flags.veilPiercingGaze = true; }
  ),
  recklessEmergence: _spec(
    "recklessEmergence", "Reckless Emergence", "Рискованный выход", "Варп-навигация", 3,
    "Выход из варпа в ближний декан «Гамма» (Navigation Warp −20), сокращая перелёт.",
    (ctx) => { ctx.warpDurationReduce += 2; ctx.flags.recklessEmergence = true; }
  ),

  // ══════════════════ КНИГА ПУСТОТЫ — ГЕН НАВИГАТОРА (5) ══════════════════
  gazeThatPiercesTheSoul: _spec(
    "gazeThatPiercesTheSoul", "A Gaze that Pierces the Soul", "Взгляд, что пронзает душу", "Ген навигатора", 1,
    "+10 к тестам выбранной Силы навигатора.",
    (ctx) => { ctx.voidPsychicBonus += 5; ctx.flags.gazeThatPiercesTheSoul = true; }
  ),
  eyeThatHasSeen: _spec(
    "eyeThatHasSeen", "The Eye that has Seen", "Око Узревшее", "Ген навигатора", 1,
    "Выбор таблицы мутаций (Навигаторы или общие Дары богов).",
    (ctx) => { ctx.flags.eyeThatHasSeen = true; }
  ),
  changingDestinyAndGenes: _spec(
    "changingDestinyAndGenes", "Changing Destiny and Genes", "Изменяя судьбу и гены", "Ген навигатора", 2,
    "Два броска мутации навигатора с модификацией на ±Inf.b.",
    (ctx) => { ctx.flags.changingDestinyAndGenes = true; }
  ),
  proximityToTheWarp: _spec(
    "proximityToTheWarp", "Proximity to the Warp", "Близость к варпу", "Ген навигатора", 2,
    "За Очко Бесчестия авто-успех Силы навигатора с I.b Успехами.",
    (ctx) => { ctx.voidPsychicBonus += 5; ctx.flags.proximityToTheWarp = true; }
  ),
  concentratedGaze: _spec(
    "concentratedGaze", "Concentrated Gaze", "Сосредоточенный взгляд", "Ген навигатора", 2,
    "1/встречу заставляет врага перебросить успешный тест сопротивления Силе навигатора.",
    (ctx) => { ctx.voidPsychicBonus += 5; ctx.flags.concentratedGaze = true; }
  ),

  // ══════════════════ БАЗОВЫЕ КОРАБЕЛЬНО-ЗНАЧИМЫЕ ТАЛАНТЫ (4) ══════════════════
  aegisOfWill: _spec(
    "aegisOfWill", "Aegis of Will", "Эгида Воли", "Базовые", 3,
    "Исключает союзные корабли из «Астропатического подавления» (1 СУ за корабль) и защищает союзников от площадных психосил.",
    (ctx) => { ctx.voidPsychicBonus += 5; ctx.flags.aegisOfWill = true; }
  ),
  airOfAuthority: _spec(
    "airOfAuthority", "Air of Authority", "Аура Власти", "Базовые", 1,
    "Открывает Длительное Действие «Держитесь!» и усиливает командование экипажем (+5 Command).",
    (ctx) => { ctx.commandBonus += 5; _addOrder(ctx, "holdFast", 5); ctx.flags.airOfAuthority = true; }
  ),
  ironDiscipline: _spec(
    "ironDiscipline", "Iron Discipline", "Железная Дисциплина", "Базовые", 2,
    "Подчинённые перебрасывают проваленные тесты Морали (−1 к потерям CM).",
    (ctx) => { ctx.moraleLossReduce += 1; ctx.flags.ironDiscipline = true; }
  ),
  crackShot: _spec(
    "crackShot", "Crack Shot", "Пробивной Удар", "Базовые", 2,
    "+1 к броску Критических повреждений корабля при точном попадании канонира.",
    (ctx) => { ctx.critMod += 1; ctx.flags.crackShot = true; }
  )
});

// Индекс быстрого поиска по нормализованным EN/RU-алиасам.
const _ALIAS_INDEX = (() => {
  const map = new Map();
  for (const spec of Object.values(VOID_CREW_TALENT_SPECS)) {
    for (const alias of spec.aliases) {
      if (!map.has(alias)) map.set(alias, spec);
    }
  }
  return map;
})();

/** Подобрать каноническую спецификацию корабельного таланта по имени предмета/строке. */
export function matchVoidCrewTalent(rawName) {
  for (const key of normalizeVoidTalentName(rawName)) {
    const found = _ALIAS_INDEX.get(key);
    if (found) return found;
  }
  return null;
}

function _actorItems(actor) {
  if (!actor?.items) return [];
  if (Array.isArray(actor.items)) return actor.items;
  return [...(actor.items.values?.() ?? actor.items ?? [])];
}

function _extractTalentNames(actor) {
  const out = [];
  for (const it of _actorItems(actor)) {
    if (!it) continue;
    const t = String(it.type || "").toLowerCase();
    if (t && t !== "talent" && t !== "trait") continue;
    if (it.name) out.push(String(it.name));
  }
  if (Array.isArray(actor?.talents)) {
    for (const t of actor.talents) {
      out.push(typeof t === "string" ? t : String(t?.name || ""));
    }
  }
  return out.filter(Boolean);
}

function _fallbackResolveOfficerUuid(uuid) {
  if (!uuid || typeof uuid !== "string") return null;
  try {
    if (typeof globalThis.fromUuidSync === "function") {
      const doc = globalThis.fromUuidSync(uuid);
      if (doc) return doc.actor ?? doc;
    }
  } catch { /* ignore */ }
  const actors = globalThis.game?.actors;
  if (actors) {
    const id = uuid.startsWith("Actor.") ? uuid.slice(6) : uuid;
    if (typeof actors.get === "function") {
      const found = actors.get(id);
      if (found) return found;
    }
  }
  return null;
}

function _normalizeOfficerEntries(shipOrEntries, officerActors = null) {
  if (Array.isArray(officerActors)) {
    return officerActors
      .map(entry => {
        if (!entry) return null;
        if (entry.actor) return { role: entry.role || entry.post || entry.title || "", post: entry.post || entry.role || entry.title || "", actor: entry.actor };
        return { role: entry.role || "", post: entry.post || "", actor: entry };
      })
      .filter(e => e?.actor);
  }
  if (Array.isArray(shipOrEntries)) {
    return shipOrEntries
      .map(entry => {
        if (!entry) return null;
        if (entry.actor) return { role: entry.role || entry.post || entry.title || "", post: entry.post || entry.role || entry.title || "", actor: entry.actor };
        return { role: entry.role || "", post: entry.post || "", actor: entry };
      })
      .filter(e => e?.actor);
  }
  const ship = shipOrEntries;
  const roster = Array.isArray(ship?.system?.officers) ? ship.system.officers : [];
  const entries = [];
  for (const o of roster) {
    if (!o) continue;
    const actor = o.actor || (o.uuid ? _fallbackResolveOfficerUuid(o.uuid) : null);
    if (!actor) continue;
    const role = String(o.title || o.post || o.role || "");
    entries.push({ role, post: role, actor });
  }
  return entries;
}

/**
 * Собрать все корабельные/пустотные/варп-таланты назначенных офицеров корабля.
 * Принимает:
 *  - `resolveShipCrewTalents(officerEntries)` — массив `{ role, post, actor }` или `Actor[]`
 *  - `resolveShipCrewTalents(ship, officerActors)` — корабль + явно переданные офицеры
 *  - `resolveShipCrewTalents(ship)` — автоматический разбор `ship.system.officers`
 */
export function resolveShipCrewTalents(shipOrEntries, officerActors = null) {
  const ctx = {
    bsBonus: 0,
    macroBsBonus: 0,
    lanceBsBonus: 0,
    torpedoBsBonus: 0,
    lockOnBonus: 0,
    ordnanceBonus: 0,
    mnBonus: 0,
    dtBonus: 0,
    spdBonus: 0,
    crBonus: 0,
    armourBonus: 0,
    vsBonus: 0,
    repairBonus: 0,
    firefightBonus: 0,
    boardingBonus: 0,
    hitAndRunBonus: 0,
    moraleLossReduce: 0,
    cpLossReduce: 0,
    warpNavBonus: 0,
    warpEncounterMod: 0,
    warpDurationReduce: 0,
    astropathBonus: 0,
    voidPsychicBonus: 0,
    divinationPsychicBonus: 0,
    slingshotBonus: 0,
    critMod: 0,
    commandBonus: 0,
    orderMods: {},
    flags: {},
    matched: []
  };

  const entries = _normalizeOfficerEntries(shipOrEntries, officerActors);
  // Один и тот же талант с одного актёра (или занимающего 2 поста) не дублируем,
  // а также один и тот же талант по кораблю применяем единожды (чтобы 2 офицера не складывали нескладываемые пассивы).
  const appliedKeys = new Set();

  for (const entry of entries) {
    const actor = entry.actor;
    if (!actor) continue;
    const role = String(entry.role || entry.post || "Офицер");
    const actorName = String(actor.name || "Офицер");
    const actorId = String(actor.id || actor._id || actorName);
    const seenOnActor = new Set();

    for (const rawName of _extractTalentNames(actor)) {
      const spec = matchVoidCrewTalent(rawName);
      if (!spec || seenOnActor.has(spec.key)) continue;
      seenOnActor.add(spec.key);
      ctx.matched.push({
        key: spec.key,
        en: spec.en,
        ru: spec.ru,
        name: spec.name,
        group: spec.group,
        tier: spec.tier,
        role,
        actorName,
        actorId,
        summary: spec.summary
      });
      if (!appliedKeys.has(spec.key)) {
        appliedKeys.add(spec.key);
        if (spec.apply) spec.apply(ctx, actor, spec);
      }
    }
  }

  return ctx;
}
