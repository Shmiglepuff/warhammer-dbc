// module/helpers/noosphere-hacking.mjs
// ═════════════════════════════════════════════════════════════════════════════
//  Чистая (Node-тестируемая) логика Ноосферы, Инфограждения предметов,
//  Электу-Индукторов, Скрапкода, Техзорцизма и Взлома по канону DoomBC Core.
//  Слой L2 (helpers/): импортирует только constants/* и локальные хелперы L2.
// ═════════════════════════════════════════════════════════════════════════════

import {
  ELECTRONIC_SECURITY_MAP,
  ELECTOO_SOURCE_MAP,
  HACK_METHODS
} from "../constants/noosphere-hacking.mjs";
import { evalTest, testOpts } from "./test.mjs";
import { evaluateFatiguePenalty } from "./fatigue.mjs";
import { evaluateTechIron } from "./tech-iron.mjs";
import { resolveActorFrameState } from "../constants/implant-mechanics.mjs";
import {
  normalizeItemCyber,
  canItemBeInfoWarded,
  resolveSkillEffectiveTotal,
  computeElectooProfile,
  computeActorCyberDefense,
  computeItemEffectiveWard
} from "./noosphere-hacking-profile.mjs";

export {
  actorHasDigitalHatred,
  findInstalledImplant,
  normalizeNoosphereState,
  normalizeItemCyber,
  isCyberEligibleItem,
  actorHasMechanicumImplants,
  canItemBeInfoWarded,
  resolveSkillEffectiveTotal,
  computeNoosphereUplinkProfile,
  computeNoosphereUpkeep,
  computePotentiaCoilBaseCharges,
  computeElectooProfile,
  computeActorCyberDefense,
  computeItemEffectiveWard,
  buildItemCyberBadges,
  getItemCyberBlockWarning
} from "./noosphere-hacking-profile.mjs";

/**
 * Расчёт Инфограждения предмета (DoomBC Core, стр. 368):
 * ½ смены, Tech-Use(I)+0 БЕЗ бонусов механических инструментов (кроме Комби-Инструмента Топора Омниссии),
 * Успехи БЕЗ Unnatural I, делятся пополам с округлением вверх: ceil(DoS / 2).
 */
export function evaluateInfoWarding({ actor, item, ownerActor = null, rollValue, extraMod = 0, useOmnissiahAxe = true }) {
  const check = canItemBeInfoWarded(item, ownerActor);
  if (!check.allowed) {
    return { allowed: false, blockedReason: check.reason, success: false, wardRating: 0 };
  }
  const def = computeActorCyberDefense(actor);
  const baseTech = def.techUseTotal;
  const uplinkMod = def.uplink.testMod;
  const omnissiahAxeBonus = (useOmnissiahAxe && def.omnissiahAxe) ? def.omnissiahAxe.bonus : 0;
  const fatiguePen = evaluateFatiguePenalty(actor, "int").penalty;
  const threshold = baseTech + uplinkMod + omnissiahAxeBonus + fatiguePen + (Number(extraMod) || 0);
  // КРИТИЧЕСКОЕ ПРАВИЛО стр. 368: Успехи на Инфограждение НЕ учитывают бонус от Трейта Unnatural I!
  // Фрейм Ремесленника (стр. 273): НЕ уменьшает вдвое Успехи на тесты Инфограждения.
  const fs = resolveActorFrameState(actor);
  const res = evalTest(Number(rollValue) || 100, threshold, { unnatural: 0 });
  const rawDos = res.success ? res.deg : 0;
  const wardRating = res.success ? (fs.noHalfInfoWarding ? rawDos : Math.ceil(rawDos / 2)) : 0;

  return {
    allowed: true,
    blockedReason: "",
    success: res.success,
    critSuccess: res.critSuccess,
    critFail: res.critFail,
    rollValue: Number(rollValue) || 0,
    baseTech,
    uplinkMod,
    omnissiahAxeBonus,
    fatiguePen,
    extraMod: Number(extraMod) || 0,
    threshold,
    rawDos,
    dof: res.success ? 0 : res.deg,
    noHalfInfoWarding: fs.noHalfInfoWarding,
    wardRating
  };
}

/**
 * Расчёт Ноосферного Сканирования (DoomBC Core, стр. 368, 382, 272):
 * 1/Раунд, тест Tech-Use(P)+0 + качество Ноосферного Подключения (+ Преимущество от Инфо Бдения).
 */
export function evaluateNoosphericScan({
  actor,
  rollValue,
  rollValue2 = null,
  extraMod = 0,
  targetWhisperX = 0,
  targetCogOccultaris = 0,
  dataquake = false
}) {
  const def = computeActorCyberDefense(actor);
  const baseSkill = def.techUsePerTotal;
  const uplinkMod = def.uplink.testMod;
  const quakeMod = dataquake ? -20 : 0;
  const fatiguePen = evaluateFatiguePenalty(actor, "per").penalty;
  const threshold = baseSkill + uplinkMod + quakeMod + fatiguePen + (Number(extraMod) || 0);
  const hasAdvantage = def.hasInfoVigil;
  const r1 = Number(rollValue) || 100;
  const r2 = (hasAdvantage && rollValue2 !== null && rollValue2 !== undefined) ? Number(rollValue2) : null;
  const rollUsed = (r2 !== null) ? Math.min(r1, r2) : r1;
  const res = evalTest(rollUsed, threshold, testOpts(actor, "per"));
  const dos = res.success ? res.deg : 0;
  const baseReq = Math.max(1, Number(targetCogOccultaris) || 1);
  const requiredDos = baseReq + Math.max(0, Number(targetWhisperX) || 0);
  const detected = res.success && dos >= requiredDos;

  return {
    connected: def.connected,
    hasAccess: def.uplink.hasNoosphereAccess,
    baseSkill,
    uplinkMod,
    quakeMod,
    extraMod: Number(extraMod) || 0,
    threshold,
    hasAdvantage,
    autoIdentify: def.hasInfoVigil,
    canGlimpseReroll: def.hasGlimpseOfOmniscience,
    canDecompile: def.hasDecompile,
    rolls: r2 !== null ? [r1, r2] : [r1],
    rollUsed,
    success: res.success,
    dos,
    dof: res.success ? 0 : res.deg,
    requiredDos,
    detected
  };
}

/**
 * Комбинированный электронный взлом (DoomBC Core, стр. 25, 61):
 * Tech-Use(I) + Security(I) → один тест по наименьшему из двух Пределов!
 */
export function evaluateElectronicHack({ actor, securityKey = "medium", extraMod = 0, rollValue = 50, manualWard = 0 }) {
  const secTier = ELECTRONIC_SECURITY_MAP[securityKey] || ELECTRONIC_SECURITY_MAP.medium;
  const mod = secTier.mod + (Number(extraMod) || 0);
  const def = computeActorCyberDefense(actor);
  const uplinkMod = def.connected ? def.uplink.testMod : 0;
  const fatiguePen = evaluateFatiguePenalty(actor, "int").penalty;
  const thrTech = def.techUseTotal + mod + uplinkMod + fatiguePen;
  const thrSec = def.securityTotal + mod + fatiguePen;
  const threshold = Math.min(thrTech, thrSec);
  const limitingSkill = thrTech <= thrSec ? "techUse" : "security";
  const res = evalTest(Number(rollValue) || 100, threshold, testOpts(actor, "int"));
  const ward = Math.max(0, Math.trunc(Number(manualWard) || 0));
  const dos = res.success ? res.deg : 0;
  const dof = res.success ? 0 : res.deg;
  const success = res.success && (ward <= 0 || dos > ward);

  return {
    securityKey: secTier.key,
    securityLabel: secTier.label,
    securityMod: secTier.mod,
    uplinkMod,
    thrTech,
    thrSec,
    threshold,
    limitingSkill,
    rollValue: Number(rollValue) || 0,
    res,
    ward,
    dos,
    dof,
    success,
    alarmTriggered: !res.success && dof >= 3
  };
}

/**
 * Расчёт зарядки Катушки Потенции Электу-Индукторами (DoomBC Core, стр. 20, 367).
 */
export function evaluateElectooRecharge({ actor, sourceKey, rollValue, extraMod = 0 }) {
  const source = ELECTOO_SOURCE_MAP[sourceKey] || ELECTOO_SOURCES_FALLBACK();
  const profile = computeElectooProfile(actor);
  if (!profile.available) {
    return { available: false, blockedReason: "Для зарядки нужны Электу-Индукторы (Импланты Механикум)." };
  }
  const baseSkill = resolveSkillEffectiveTotal(actor, "techUse");
  const fatiguePen = evaluateFatiguePenalty(actor, "int").penalty;
  const threshold = baseSkill + profile.totalMod + fatiguePen + (Number(extraMod) || 0);
  const res = evalTest(Number(rollValue) || 100, threshold, testOpts(actor, "int"));
  const curEn = Math.max(0, Number(actor?.system?.energy?.value) || 0);
  const maxEn = Math.max(0, Number(actor?.system?.energy?.maxTotal ?? actor?.system?.energy?.max) || 0);
  const rawGain = res.success ? Math.min(source.limit, res.deg) : 0;
  const room = maxEn > 0 ? Math.max(0, maxEn - curEn) : rawGain;
  const actualGain = Math.min(rawGain, room);

  return {
    available: true,
    source,
    profile,
    baseSkill,
    threshold,
    rollValue: Number(rollValue) || 0,
    success: res.success,
    dos: res.success ? res.deg : 0,
    dof: res.success ? 0 : res.deg,
    rawGain,
    actualGain,
    nextEnergy: curEn + actualGain,
    maxEnergy: maxEn
  };
}

function ELECTOO_SOURCES_FALLBACK() {
  return { key: "lasBattery", label: "Батарея ручного лаз-оружия", drain: "20 зарядов за 1 ⚡", limit: 2, kind: "battery" };
}

/**
 * Универсальный расчёт встречного кибер-взлома / Ноотеургии / Скрапкода / Техзорцизма / Ремонта Скрапкода.
 */
export function evaluateOpposedCyberHack({
  attacker,
  defenderActor = null,
  targetItem = null,
  methodKey = "numericaCurse",
  xVal = 1,
  extraMod = 0,
  manualWard = null,
  manualDefenderStat = null,
  attackerRoll = 50,
  defenderRoll = null,
  forcedWin = null,
  forcedDos = null,
  isHatedTarget = false,
  digitalHatred = false
}) {
  const method = HACK_METHODS[methodKey];
  if (!method) return { blocked: true, blockedReason: `Неизвестный метод взлома: ${methodKey}` };

  const atkDef = computeActorCyberDefense(attacker);
  const defDef = defenderActor ? computeActorCyberDefense(defenderActor) : null;
  const cyber = targetItem ? normalizeItemCyber(targetItem.system?.cyber) : normalizeItemCyber(null);

  // 1. Проверки применимости (Техножрец, Ноосфера, Бионика, Демоническое оружие, Излом Скрапкода)
  if (method.requiresTechpriest && !atkDef.isTechpriest) {
    return { blocked: true, blockedReason: `${method.short} доступно только Техножрецу (нужны Импланты Механикум).` };
  }
  if (method.requiresNoosphere && !atkDef.connected) {
    return { blocked: true, blockedReason: "Техножрец отключён от Ноосферы — подключитесь свободным действием." };
  }
  const isTargetBionic = targetItem && (targetItem.type === "implant" || targetItem.type === "cybernetic");
  if (method.targetKind === "techItemNoBionics" && isTargetBionic) {
    return { blocked: true, blockedReason: `${method.short} не действует на бионику и кибернетику (стр. 388).` };
  }
  if (method.group === "scrapcode" && targetItem) {
    if (targetItem.system?.daemonWeapon?.bound || targetItem.system?.legacyWeapon) {
      return { blocked: true, blockedReason: "Скрапкод не действует на Демоническое Оружие и Оружие Наследия (стр. 388)." };
    }
  }
  if ((method.key === "numericaDominion" || isTargetBionic) && defDef?.hasScrapcodeFracture && method.group === "numerica") {
    return {
      blocked: true,
      blockedReason: "У цели установлен Излом Скрапкода (Scrapcode Fracture): цель игнорирует вражеские Техночудеса по своей бионике/кибернетике (стр. 270)."
    };
  }

  // 2. Спец-ветка: Ремонт заражения Скрапкодом (не встречный, нужно 4+ Успеха с −Cor.b×5, стр. 388)
  if (method.key === "repairScrapcode") {
    const corB = cyber.scrapcode.corBonus || 0;
    const penalty = -(corB * 5);
    const fatPen = evaluateFatiguePenalty(attacker, "int").penalty;
    const threshold = atkDef.techUseTotal + penalty + fatPen + (Number(extraMod) || 0);
    const res = evalTest(Number(attackerRoll) || 100, threshold, testOpts(attacker, "int"));
    const repaired = forcedWin === true ? true : (forcedWin === false ? false : (res.success && res.deg >= 4));
    const residualEcho = repaired && cyber.scrapcode.state === "confession";
    const itemPatch = repaired ? {
      "system.cyber.scrapcode.state": "none",
      "system.cyber.scrapcode.dos": 0,
      "system.cyber.scrapcode.residualEcho": residualEcho
    } : null;
    return {
      blocked: false,
      method,
      cogCost: 0,
      attackerThreshold: threshold,
      attackerRoll: Number(attackerRoll) || 0,
      attackerSuccess: res.success,
      attackerDos: res.success ? res.deg : 0,
      attackerDof: res.success ? 0 : res.deg,
      attackerWin: repaired,
      margin: res.success ? (res.deg - 4) : -res.deg,
      fatigueGain: res.success ? 0 : 1,
      itemPatch,
      outcomeSummary: repaired
        ? (residualEcho
          ? `Скрапкод отремонтирован (${res.deg} Усп. ≥ 4), но остались эхо Исповеди (−${corB * 2} всем чужим до Техзорцизма).`
          : `Заражение Скрапкодом полностью отремонтировано (${res.deg} Усп. ≥ 4).`)
        : (res.success
          ? `Недостаточно Успехов (${res.deg}/4) — ремонт не завершён.`
          : `Провал ремонта (${res.deg} ст.) — чинящий получает +1 Усталость от сопротивления кода Хаоса.`)
    };
  }

  // 3. Порог атакующего
  const xClean = method.variableX ? Math.max(1, Math.trunc(Number(xVal) || 1)) : 0;
  const baseCogCost = method.variableX ? xClean : (method.cogCost || 0);
  const isHostileTechMethod = Boolean(method.requiresTechpriest && method.key !== "techsorcismPurge");
  const digitalHatredDiscount = (isHostileTechMethod && atkDef.hasDigitalHatred && (isHatedTarget || digitalHatred) && baseCogCost > 0) ? 1 : 0;
  const cogCost = Math.max(0, baseCogCost - digitalHatredDiscount);
  const ironEval = method.iron && method.iron !== "Comm Leach"
    ? evaluateTechIron(attacker, method.iron)
    : { ok: true, ironMod: 0, ironIbDelta: 0, summary: "" };
  const ironMod = ironEval.ok ? ironEval.ironMod : 0;
  const ironWarning = (!ironEval.ok && method.iron && method.iron !== "Comm Leach")
    ? `Нет требуемого железа (${method.iron}) — бонус железа не применён`
    : "";
  const commMod = (method.key === "voxLeach" && atkDef.commLeach) ? atkDef.commLeach.mod : 0;
  const uplinkMod = (method.requiresNoosphere && atkDef.uplink.hasUplink) ? atkDef.uplink.testMod : 0;
  const lexPen = (defDef && defDef.lexInviolateMod < 0 && (method.key === "numericaDominion" || isTargetBionic))
    ? defDef.lexInviolateMod
    : 0;
  const xMod = method.xModPerStep ? (method.xModPerStep * xClean) : 0;
  const atkFatPen = evaluateFatiguePenalty(attacker, "int").penalty;

  const attackerThreshold = atkDef.techUseTotal + method.attackMod + xMod + ironMod + commMod + uplinkMod + lexPen + atkFatPen + (Number(extraMod) || 0);
  const atkRes = evalTest(Number(attackerRoll) || 100, attackerThreshold, testOpts(attacker, "int"));
  let attackerDos = atkRes.success ? atkRes.deg : 0;

  // 4. Сопротивление цели (Инфограждение / Заражение / Встречный Tech-Use или W демона)
  const effWard = targetItem
    ? computeItemEffectiveWard(targetItem, defenderActor, { attackKind: method.attackKind })
    : { total: Math.max(0, Number(manualWard) || 0), base: Math.max(0, Number(manualWard) || 0), confessionBonus: 0, techsorcismBonus: 0, notes: [] };
  if (manualWard !== null && manualWard !== undefined && !targetItem) {
    effWard.total = Math.max(0, Math.trunc(Number(manualWard) || 0));
  }

  let defenderMode = "ward";
  let defenderThreshold = 0;
  let defenderRollDos = 0;
  let defenderAutoDos = effWard.total;
  let defenderRes = null;

  if (method.key === "techsorcismPurge") {
    defenderAutoDos = Math.max(effWard.total, cyber.scrapcode.dos || 0);
    defenderMode = "wardOrInfection";
  } else if (method.key === "techsorcismRebellion") {
    defenderMode = "daemonWp";
    const daemonWp = manualDefenderStat !== null && manualDefenderStat !== undefined
      ? Number(manualDefenderStat)
      : (Number(defenderActor?.system?.characteristics?.wp?.total)
        || (targetItem?.system?.daemonWeapon?.demonWb ? Number(targetItem.system.daemonWeapon.demonWb) * 10 : 40));
    defenderThreshold = daemonWp;
    defenderAutoDos = 0;
    if (defenderRoll !== null && defenderRoll !== undefined) {
      defenderRes = evalTest(Number(defenderRoll) || 100, defenderThreshold, defenderActor ? testOpts(defenderActor, "wp") : {});
      defenderRollDos = defenderRes.success ? defenderRes.deg : 0;
    }
  } else {
    // Ноотеургия / Вокс / Инфо-парирование: защитник может бросать Tech-Use(I)+0, если подключён/техножрец, и выбрать max(свои Успехи, Инфограждение)!
    const canDefRoll = Boolean(
      (method.key === "numericaDominion" || method.key === "numericaSubjugation" || method.key === "infoParry")
      || (defDef && (defDef.hasMechanicumImplants || defDef.hasInterfaceConnection))
      || (manualDefenderStat !== null && manualDefenderStat !== undefined && Number(manualDefenderStat) > 0)
    );
    if (canDefRoll && defenderRoll !== null && defenderRoll !== undefined) {
      defenderMode = defenderAutoDos > 0 ? "opposedOrWard" : "opposed";
      const firewallBonus = defDef?.noosphericFirewallMod || 0;
      const defFatPen = defenderActor ? evaluateFatiguePenalty(defenderActor, "int").penalty : 0;
      defenderThreshold = (manualDefenderStat !== null && manualDefenderStat !== undefined)
        ? Number(manualDefenderStat)
        : ((defDef?.techUseTotal ?? 25) + firewallBonus + defFatPen);
      defenderRes = evalTest(Number(defenderRoll) || 100, defenderThreshold, defenderActor ? testOpts(defenderActor, "int") : {});
      defenderRollDos = defenderRes.success ? defenderRes.deg : 0;
    }
  }

  const defenderFinalDos = Math.max(defenderAutoDos, defenderRollDos);
  let attackerWin = atkRes.success && attackerDos > defenderFinalDos;
  let margin = atkRes.success ? (attackerDos - defenderFinalDos) : -atkRes.deg;
  if (forcedWin === true) {
    const winMargin = Math.max(1, Number(forcedDos) || 1);
    attackerDos = Math.max(attackerDos, defenderFinalDos + winMargin);
    attackerWin = true;
    margin = Math.max(1, attackerDos - defenderFinalDos);
  } else if (forcedWin === false) {
    attackerWin = false;
    margin = -Math.max(1, Number(forcedDos) || atkRes.deg || 1);
  }

  // 5. Итоговый эффект и патч предмета
  const effIb = Math.max(1, (Number(attacker?.system?.characteristics?.int?.bonus) || 0) + (ironEval.ok ? ironEval.ironIbDelta : 0));
  const atkCorB = Math.max(0, Number(attacker?.system?.corruptionBonus ?? Math.floor((Number(attacker?.system?.corruption?.value) || 0) / 10)) || 0);
  const atkName = String(attacker?.name || "Техножрец");
  let itemPatch = null;
  let outcomeSummary = "";

  if (!attackerWin) {
    outcomeSummary = atkRes.success
      ? `Защита устояла: атакующий ${attackerDos} Усп. против ${defenderFinalDos} Усп. защиты.`
      : `Провал теста (${atkRes.deg} ст.) — взлом не удался.`;
  } else {
    switch (method.key) {
      case "numericaCurse": {
        const rounds = Math.max(1, Math.ceil(effIb / 2));
        itemPatch = {
          "system.cyber.hacked": { active: true, mode: "disabled", by: atkName, dos: margin, roundsLeft: rounds }
        };
        outcomeSummary = `Предмет отключён на ${rounds} раунд(а/ов)! Повторное включение (полудействие): Tech-Use(I)+0 с >${margin} Усп.`;
        break;
      }
      case "numericaDelving": {
        const scenes = Math.max(1, Math.ceil(margin / 2));
        outcomeSummary = `Доступ к инфо-банкам получен: считано ${scenes} сцен(а/ы) / массивов памяти (по 1 за нечётный из ${margin} Усп. победы).`;
        break;
      }
      case "numericaDominion": {
        itemPatch = targetItem ? {
          "system.cyber.hacked": { active: true, mode: "hijacked", by: atkName, dos: margin, roundsLeft: 0 }
        } : null;
        outcomeSummary = `Перехвачен контроль над до ${margin} имплантами цели (Процесс 2 ⚙). Цель может повторять встречный тест раз/Ход.`;
        break;
      }
      case "numericaSubjugation": {
        outcomeSummary = `Полный контроль действий цели (Процесс 3 ⚙, победа на ${margin} Усп.). Сознание цели отключено от Ноосферы.`;
        break;
      }
      case "voxLeach":
      case "voxOmniscience": {
        outcomeSummary = `Вокс-канал взломан (+${margin} Усп.) — прослушка активна до смены кодировки канала.`;
        break;
      }
      case "voxGheist": {
        outcomeSummary = `Контроль вокс-канала захвачен (+${margin} Усп.) — можно глушить, подменять и фабриковать сообщения за 1 ⚙.`;
        break;
      }
      case "scrapcodeInjection": {
        itemPatch = {
          "system.cyber.scrapcode": { state: "injected", dos: attackerDos, corBonus: atkCorB, ownerName: atkName, residualEcho: false }
        };
        outcomeSummary = `Предмет заражён Инъекцией Скрапкода (${attackerDos} Усп.) и не реагирует на вводы! Ремонт: Tech-Use −${atkCorB * 5} (4+ Усп.).`;
        break;
      }
      case "scrapcodeInitiation": {
        itemPatch = {
          "system.cyber.scrapcode": { state: "initiated", dos: attackerDos, corBonus: atkCorB, ownerName: atkName, residualEcho: false }
        };
        outcomeSummary = `Инициация Скрапкода (${attackerDos} Усп.): дух машины совращён и принимает вводы только от Хаоситов.`;
        break;
      }
      case "scrapcodeConfession": {
        const wardAdd = Math.ceil(atkCorB / 2);
        itemPatch = {
          "system.cyber.scrapcode": { state: "confession", dos: attackerDos, corBonus: atkCorB, ownerName: atkName, residualEcho: false }
        };
        outcomeSummary = `Исповедь Скрапкода (${attackerDos} Усп.): предмет порабощён (+${wardAdd} Инфограждению, +${atkCorB * 2} Еретеху; макс. ${atkCorB} машин).`;
        break;
      }
      case "techsorcismPurge": {
        itemPatch = {
          "system.cyber.scrapcode": { state: "none", dos: 0, corBonus: 0, ownerName: "", residualEcho: false },
          "system.cyber.hacked": { active: false, mode: "", by: "", dos: 0, roundsLeft: 0 }
        };
        outcomeSummary = `Чистка Техзорцизма успешна (+${margin} Усп.) — Скрапкод, чуждый код и остаточное эхо полностью изгнаны!`;
        break;
      }
      case "techsorcismRebellion": {
        const rounds = Math.max(1, Math.ceil(margin / 2));
        itemPatch = targetItem ? {
          "system.cyber.hacked": { active: true, mode: "suppressed", by: atkName, dos: margin, roundsLeft: rounds }
        } : null;
        outcomeSummary = `Демон изолирован на ${rounds} раунд(а/ов) (1 за нечётный из ${margin} Усп.): демоническая машина Беспомощна / демоническое оружие становится обычным.`;
        break;
      }
      case "infoParry": {
        const stealCog = atkDef.hasInfoLeech ? (margin >= 5 ? 2 : 1) : 0;
        outcomeSummary = `Техночудо противника отменено (+${margin} Усп., тратит ⚙, но не ⚡)!${stealCog ? ` Инфо Пиявка похищает ${stealCog} ⚙ у цели.` : ""}`;
        break;
      }
      default:
        outcomeSummary = `Взлом успешен (+${margin} Усп.).`;
    }
  }

  return {
    blocked: false,
    method,
    cogCost,
    digitalHatredDiscount,
    ironEval,
    ironMod,
    ironWarning,
    commMod,
    uplinkMod,
    lexPen,
    xClean,
    attackerThreshold,
    attackerRoll: Number(attackerRoll) || 0,
    attackerSuccess: atkRes.success,
    attackerDos,
    attackerDof: atkRes.success ? 0 : atkRes.deg,
    defenderMode,
    defenderThreshold,
    defenderRoll: defenderRoll !== null && defenderRoll !== undefined ? Number(defenderRoll) : null,
    defenderRollDos,
    defenderAutoDos,
    defenderFinalDos,
    effectiveWard: effWard,
    attackerWin,
    margin,
    itemPatch,
    outcomeSummary
  };
}
