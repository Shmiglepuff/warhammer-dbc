// module/combat/vehicle/damage.mjs
// Применение урона по Структуре техники (Пустотные щиты, дефлектор, Щит Волнореза,
// броня по стороне, таланты экипажа, авто-запись критов в system.damageStates).

import { ARMOUR_SIDES, getVehicleCrit, LOCATION_LABEL_TO_KEY } from "../../constants/vehicle.mjs";
import { DAMAGE_TYPES } from "../../constants/items.mjs";
import { chatMode, applyChatMode } from "../../helpers/utils.mjs";
import { esc } from "../../helpers/html.mjs";
import { finishArenaHit, arenaNote } from "../../elite/wych-arena.mjs";

const sgn = (n) => `${n >= 0 ? "+" : ""}${n}`;

function _makeStateId() {
  return globalThis.foundry?.utils?.randomID?.() || `st_${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Извлечь структурированные записи поломок/эффектов из выпавшего Критического Эффекта
 * и текущего порога Структуры для записи в `system.damageStates`.
 */
export function extractCritDamageStates(locKey, level, critText, {
  critLabel = "",
  structureValue = 0,
  structureMax = 0,
  structureCrit = 0,
  firePrevented = false
} = {}) {
  const entries = [];
  const txt = String(critText || "");

  if (structureCrit > 0) {
    entries.push({
      key: "critical-damage",
      kind: "breakage",
      label: "Критические Повреждения",
      level,
      locKey,
      note: "Отрицательная Структура: все тесты вождения и атаки машины −20."
    });
  } else if (structureMax > 0 && structureValue < structureMax / 2) {
    entries.push({
      key: "heavy-damage",
      kind: "breakage",
      label: "Тяжёлые Повреждения",
      level,
      locKey,
      note: "Потеряно больше ½ Структуры: все тесты вождения и атаки машины −10."
    });
  }

  let matchedSpecific = false;
  if (!firePrevented && /Пожар/i.test(txt) && !/Последствия\s+Пожара/i.test(txt)) {
    matchedSpecific = true;
    entries.push({
      key: "fire",
      kind: "effect",
      label: "Пожар",
      level,
      locKey,
      note: txt
    });
  }
  if (/Ходовая\s+Часть\s+Уничтожена/i.test(txt)) {
    matchedSpecific = true;
    entries.push({
      key: "track-destroyed",
      kind: "breakage",
      label: "Ходовая Часть Уничтожена",
      level,
      locKey,
      note: txt
    });
  } else if (/Ходовая\s+Часть\s+Сломана/i.test(txt)) {
    matchedSpecific = true;
    entries.push({
      key: "track-broken",
      kind: "breakage",
      label: "Ходовая Часть Сломана",
      level,
      locKey,
      note: txt
    });
  } else if (/Ходовая\s+Часть\s+Повреждена/i.test(txt)) {
    matchedSpecific = true;
    entries.push({
      key: "track-damaged",
      kind: "breakage",
      label: "Ходовая Часть Повреждена",
      level,
      locKey,
      note: txt
    });
  }
  if (/Прицельные\s+Системы\s+Уничтожены/i.test(txt)) {
    matchedSpecific = true;
    entries.push({
      key: "sights-destroyed",
      kind: "breakage",
      label: "Прицельные Системы Уничтожены",
      level,
      locKey,
      note: txt
    });
  }
  if (/Орудие\s+Уничтожено/i.test(txt)) {
    matchedSpecific = true;
    entries.push({
      key: "weapon-destroyed",
      kind: "breakage",
      label: "Орудие Уничтожено",
      level,
      locKey,
      note: txt
    });
  } else if (/Орудие\s+Выведено\s+из\s+Строя/i.test(txt)) {
    matchedSpecific = true;
    entries.push({
      key: "weapon-disabled",
      kind: "breakage",
      label: "Орудие Выведено из Строя",
      level,
      locKey,
      note: txt
    });
  } else if (/Орудие\s+Заклинило/i.test(txt)) {
    matchedSpecific = true;
    entries.push({
      key: "weapon-jammed",
      kind: "breakage",
      label: "Орудие Заклинило",
      level,
      locKey,
      note: txt
    });
  }
  if (/Башню\s+Заклинило/i.test(txt)) {
    matchedSpecific = true;
    entries.push({
      key: "turret-jammed",
      kind: "breakage",
      label: "Башню Заклинило",
      level,
      locKey,
      note: txt
    });
  }

  if (!matchedSpecific && txt) {
    entries.push({
      key: `crit-${locKey}-${level}`,
      kind: "effect",
      label: `Крит (${critLabel || locKey} ${level})`,
      level,
      locKey,
      note: txt
    });
  }

  return entries;
}

function _mergeDamageStates(existingList, newEntries) {
  const list = Array.isArray(existingList) ? existingList.map(x => (typeof x === "string" ? x : { ...x })) : [];
  let changed = false;

  const hasMatch = (entry) => list.some(s => {
    if (typeof s === "string") return s.toLowerCase() === entry.label.toLowerCase();
    return (entry.key && s?.key === entry.key)
      || (String(s?.label || "").toLowerCase() === entry.label.toLowerCase());
  });

  for (const entry of newEntries) {
    if (!entry?.label) continue;
    // Если появились Критические Повреждения — заменяем Тяжёлые Повреждения, чтобы не суммировать штраф дважды.
    if (entry.key === "critical-damage") {
      const idx = list.findIndex(s => {
        const lbl = typeof s === "string" ? s : String(s?.label || "");
        return (typeof s === "object" && s?.key === "heavy-damage") || /Тяж[её]л.*Поврежд/i.test(lbl);
      });
      if (idx >= 0) { list.splice(idx, 1); changed = true; }
    }
    if (hasMatch(entry)) continue;
    list.push({
      id: _makeStateId(),
      key: entry.key,
      kind: entry.kind || "effect",
      label: entry.label,
      level: entry.level,
      locKey: entry.locKey,
      note: entry.note || ""
    });
    changed = true;
  }

  return { list, changed };
}

export async function applyDamageToVehicle(actor, damageData = {}) {
  const {
    penetration = 0, damageType = "impact",
    side = "side", subtype = "",
    attackerName = "", weaponName = "",
    lance = false, melta = false, warpSoak = false, blastHit = false,
    pointBlank = false, extreme = false, changeRating = 0, baneRating = 0,
    gaussRating = 0, gaussExtremeRoll = undefined, antiArmourRating = 0, quantumShieldRoll = undefined,
    distortion = false, distortionRating = 0
  } = damageData;

  let rawDamage = Math.max(0, Number(damageData.rawDamage) || 0);
  let extremeLevel = damageData.extremeLevel ?? 0;
  const distRating = Math.max(0, Number(distortionRating) || (typeof distortion === "number" ? distortion : (distortion ? 1 : 0)));
  const hasDistortion = distRating > 0;

  const der = actor.system.derived || {};
  const tf = der.traitFlags || {};
  const ct = der.crewTalents || {};
  const chType = actor.system.chassis?.type || "tracked";
  let vehicleLocation = damageData.vehicleLocation || "Корпус";
  if (tf.trackHitsToHull && vehicleLocation === "Ходовая") vehicleLocation = "Корпус";
  const extraNotes = [];
  const rolls = [];

  if ((der.nightShield || tf.nightShield) && (blastHit || damageData.template)) {
    extraNotes.push("Ночной Щит: сдвигаемый шаблон смещается на 1d10 м.");
  }

  // Бульдозерный Отвал (стр. 8): лобовое попадание в Ходовую на 5+ (1d10) переводится в Корпус.
  if (tf.dozerBlade && side === "front" && vehicleLocation === "Ходовая") {
    const dbRoll = await new Roll("1d10").evaluate();
    rolls.push(dbRoll);
    if (dbRoll.total >= 5) {
      vehicleLocation = "Корпус";
      extraNotes.push(`Бульдозерный Отвал (1d10: ${dbRoll.total}) — удар переведён с Ходовой в Корпус.`);
    }
  }

  // Пустотные Щиты (Void Shields, стр. 10): AP 30 / 20 Структуры каждый, ловят атаки > 5 м.
  const vsCount = Number(der.voidShieldsActive) || 0;
  let vsAbsorbed = false, vsHtml = "";
  if (vsCount > 0 && !pointBlank && !damageData.ignoreShield && !hasDistortion) {
    const vsStruct = Number(actor.system.voidShields?.activeStructure ?? 20);
    const vsPen = Math.max(0, Number(penetration) || 0);
    const vsEffAP = Math.max(0, 30 - vsPen);
    const vsNet = Math.max(0, rawDamage - vsEffAP);
    if (vsNet < vsStruct) {
      await actor.update({ "system.voidShields.activeStructure": vsStruct - vsNet });
      vsHtml = `<div class="dmg-absorption-detail">Пустотный Щит (<b>${vsCount}</b> акт.) · AP 30 − Проб. ${vsPen} = ${vsEffAP} → структура щита <b>${vsStruct} → ${vsStruct - vsNet}</b> (удар остановлен).</div>`;
    } else {
      const nextCount = Math.max(0, vsCount - 1);
      await actor.update({ "system.voidShields.count": nextCount, "system.voidShields.activeStructure": 20 });
      vsHtml = `<div class="dmg-absorption-detail"><span class="roll-failure">Пустотный Щит схлопнулся!</span> Осталось щитов: <b>${nextCount}</b> (избыток урона поглощён вспышкой).</div>`;
    }
    vsAbsorbed = true;
  }

  // Щит Волнореза + прочие щиты-дефлекторы 1-X.
  // Щит Волнореза защищает ТОЛЬКО Лоб и Борта и ОТКЛЮЧЁН, пока разряжен (flags.warhammer-dbc.waveSerpentDischarged).
  const hasWaveSerpent = Boolean(der.waveSerpentShield || tf.waveSerpentShield);
  const wsDischarged = Boolean(
    der.waveSerpentDischarged || tf.waveSerpentDischarged
    || actor.getFlag?.("warhammer-dbc", "waveSerpentDischarged")
    || actor.flags?.["warhammer-dbc"]?.waveSerpentDischarged
  );
  const wsCoversSide = side === "front" || side === "side";
  let deflector = Number(der.deflector) || 0;
  if (hasWaveSerpent) {
    if (wsDischarged) {
      deflector = Number(tf.otherDeflector) || 0;
      extraNotes.push("Щит Волнореза разряжен — пассивная защита временно неактивна.");
    } else if (!wsCoversSide) {
      deflector = Number(tf.otherDeflector) || 0;
      extraNotes.push("Щит Волнореза защищает только Лоб и Борта (удар в незащищённую проекцию).");
    } else {
      const wsVal = Number(der.waveSerpentDeflector || tf.waveSerpentDeflector) || 30;
      deflector = Math.max(deflector, wsVal);
    }
  }

  const ignoreDefl = !!(hasDistortion || damageData.ignoreShield || (damageData.ignoreDeflector && tf.deflectorDaemonic));
  let deflectRoll = null, deflected = false;
  if (!vsAbsorbed && deflector > 0 && !ignoreDefl) {
    const dr = await new Roll("1d100").evaluate();
    rolls.push(dr);
    deflectRoll = dr.total;
    deflected = deflectRoll <= deflector;
  }

  const boost = damageData.arenaHit && await finishArenaHit(actor, damageData, vsAbsorbed || deflected);
  if (boost) {
    rawDamage += boost.spent;
    extraNotes.push(arenaNote(boost));
    if (boost.extreme) {
      const roll = await new Roll("1d5").evaluate();
      rolls.push(roll);
      extremeLevel = roll.total + boost.extraExtreme;
    }
  }

  const armour  = actor.system.armour || {};
  const dArmour = der.armour || null;
  let ap = (dArmour && dArmour[side] !== undefined)
    ? (Number(dArmour[side]) || 0)
    : (side === "roof" ? Number(tf.siege ? armour.front : armour.side) || 0
      : side === "bottom" ? Number(tf.siege ? armour.side : armour.rear) || 0
      : Number(armour[side]) || 0);
  const isFlame = /Fl/i.test(subtype) || /flame|огн/i.test(String(damageType));
  const isElec  = /El/i.test(subtype) || /elec|молн|шок/i.test(String(damageType));
  const isLaser = /Ls/i.test(subtype);
  if (tf.ceramite && isFlame) { ap *= 2; extraNotes.push("Керамит: AP×2 против огня E(Fl)."); }

  // Керамит против Мельты: реально откатываем удвоенное Пробитие (только если meltaDoubled === true).
  let penBase = Math.max(0, Number(penetration) || 0);
  if (tf.ceramite && melta) {
    if (damageData.meltaDoubled === true) {
      if (damageData.basePenetration !== undefined && Number.isFinite(Number(damageData.basePenetration))) {
        const bp = Math.max(0, Number(damageData.basePenetration));
        extraNotes.push(`Керамит: иммунитет к Мельте (Pen ${penBase} → ${bp}).`);
        penBase = bp;
      } else if (penBase > 0) {
        const halved = Math.floor(penBase / 2);
        extraNotes.push(`Керамит: иммунитет к Мельте (удвоение Pen отменено: ${penBase} → ${halved}).`);
        penBase = halved;
      }
    } else {
      extraNotes.push("Керамит: свойство Melta игнорируется (удвоение Pen не применялось).");
    }
  }

  if (tf.conductive && isElec) { ap = Math.ceil(ap / 2); extraNotes.push("Проводящее Покрытие: ½ AP против E(El)."); }
  const apVsDaemons = Number(der.apVsDaemons) || 0;
  if (apVsDaemons > 0) {
    if (damageData.tainted || damageData.isDaemon) {
      ap += apVsDaemons;
      extraNotes.push(`Благословенная (Blessed): +${apVsDaemons} AP против Демонов/Tainted.`);
    } else {
      extraNotes.push(`Благословенная (Blessed): +${apVsDaemons} AP против атак Демонов, Демонического оружия и Tainted.`);
    }
  }
  const apVsLaserCover = Number(der.apVsLaserCover) || 0;
  if (apVsLaserCover > 0 && isLaser && (!damageType || String(damageType).toLowerCase() === "energy")) {
    ap += apVsLaserCover;
    extraNotes.push(`Спектральное Поле: +${apVsLaserCover} AP против E(Ls).`);
  }
  if (lance && ap > 20) { ap = 20; extraNotes.push("Лэнс: AP ограничена 20."); }
  const isWarded = Boolean(der.warded || tf.warded);
  if (warpSoak) {
    if (isWarded) {
      extraNotes.push("Ограждённая (Warded): полная AP работает против Варп-оружия.");
    } else {
      ap = 0;
      extraNotes.push("Варп-оружие: обычная броня игнорируется.");
    }
  }
  if (hasDistortion) { ap = 0; extraNotes.push(`Деформирование (${distRating}): игнорирует AP и щиты.`); }
  else if (damageData.unsoakable) { ap = 0; extraNotes.push("Непоглощаемый урон: игнорирует броню."); }
  else if (damageData.ignoreArmor) { ap = 0; extraNotes.push("Игнорирует броню."); }

  const aaPen = Math.max(0, Number(antiArmourRating) || 0);
  const effPen = Math.max(0, penBase + (Number(changeRating) || 0) + aaPen);
  if (changeRating > 0) extraNotes.push(`Перемены (Тзинч): +${changeRating} Pen против техники.`);
  if (aaPen > 0) extraNotes.push(`Бронебойное (Anti-Armour): +${aaPen} Pen против техники.`);
  const effAP = Math.max(0, ap - effPen);
  let net = (vsAbsorbed || deflected) ? 0 : Math.max(0, rawDamage - effAP);

  // Квантовое Экранирование техники Некронов (Liber Aeternum, Гл. VIII): 1d10 < U → 0 урона (9–10 всегда пробивают!).
  const hasQuantumShield = Boolean(
    tf.quantumShielding || der.traitFlags?.quantumShielding
    || actor.items?.some?.(i => /Квантовое\s+Экранирование|Quantum\s+Shield/i.test(String(i.name || "")))
  );
  if (hasQuantumShield && !vsAbsorbed && !deflected && net > 0 && !damageData.ignoreShield && !hasDistortion) {
    let qRoll = Number.isFinite(Number(quantumShieldRoll)) ? Math.trunc(Number(quantumShieldRoll)) : 0;
    if (!qRoll) {
      const qr = await new Roll("1d10").evaluate();
      rolls.push(qr);
      qRoll = qr.total;
    }
    if (qRoll <= 8 && qRoll < net) {
      extraNotes.push(`Квантовое Экранирование (1d10 = ${qRoll} < урон ${net}): удар полностью погашен (0 урона)!`);
      net = 0;
    } else {
      extraNotes.push(`Квантовое Экранирование (1d10 = ${qRoll}${qRoll >= 9 ? " — 9–10 всегда пробивают" : ` ≥ ${net}`}): поле пробито.`);
    }
  }

  // Гаусс (X): при полном поглощении — X E (или 1d5+X E при Экстр. уроне) в Структуру.
  const gRating = Math.max(0, Number(gaussRating) || 0);
  if (!vsAbsorbed && !deflected && gRating > 0 && rawDamage > 0 && net === 0) {
    if (extreme) {
      let gRoll = Number.isFinite(Number(gaussExtremeRoll))
        ? Math.max(1, Math.min(5, Math.trunc(Number(gaussExtremeRoll))))
        : 0;
      if (!gRoll) {
        const gr = await new Roll("1d5").evaluate();
        rolls.push(gr);
        gRoll = gr.total;
      }
      net = gRoll + gRating;
      extraNotes.push(`Гаусс (${gRating}) + Экстр. урон: 1d5 (${gRoll}) + ${gRating} = ${net} E в Структуру.`);
    } else {
      net = gRating;
      extraNotes.push(`Гаусс (${gRating}): весь урон поглощён → ${gRating} E в Структуру.`);
    }
  }
  if (!vsAbsorbed && !deflected && baneRating > 0) {
    net += Number(baneRating) || 0;
    extraNotes.push(`Погибель (Нургл): +${baneRating} непоглощаемого урона технике.`);
  }

  const curVal  = Number(actor.system.structure?.value) || 0;
  const curCrit = Number(actor.system.structure?.critical) || 0;
  const structMax = Number(der.structureMax ?? actor.system.structure?.max) || 0;

  let newVal = curVal, newCrit = curCrit, gotCrit = false;
  const upd = {};
  if (net > 0) {
    if (curVal >= net) {
      newVal = curVal - net;
    } else {
      newCrit = curCrit + (net - curVal);
      newVal  = 0;
      gotCrit = true;
    }
    upd["system.structure.value"] = newVal;
    upd["system.structure.critical"] = newCrit;
    if (vehicleLocation === "Ходовая" && chType === "wheeled") {
      if (der.ignoreWheelSpdDmg || tf.ignoreWheelSpdDmg) {
        extraNotes.push("Запенённые Колёса: штраф SPD от пробития Колёсной Ходовой игнорируется.");
      } else {
        const sr = await new Roll("1d5").evaluate();
        rolls.push(sr);
        upd["system.chassis.spdDamage"] = (Number(actor.system.chassis?.spdDamage) || 0) + sr.total;
        upd["system.chassis.manoeuvreDamage"] = (Number(actor.system.chassis?.manoeuvreDamage) || 0) + 10;
        extraNotes.push(`Колёсная Ходовая пробита: −${sr.total} SPD, −10 Маневрирование.`);
      }
    }
    await actor.update(upd);
  }

  const dtLabel = DAMAGE_TYPES[damageType] || damageType;
  const sideLabel = side === "roof" ? "Крыша" : side === "bottom" ? "Днище" : (ARMOUR_SIDES[side] || side);
  const extCrit = (net > 0 && !gotCrit && extremeLevel > 0) ? extremeLevel : 0;
  let critLine = "";
  let recordedStates = [];

  if (gotCrit || extCrit > 0) {
    const locKey = LOCATION_LABEL_TO_KEY[vehicleLocation] || "hull";
    let rawLvl = gotCrit ? (tf.critHalved ? Math.ceil(newCrit / 2) : newCrit) : extCrit;
    const trackCritMod = Number(der.trackCritMod) || (tf.trackGuards ? -2 : 0);
    if (trackCritMod !== 0 && locKey === "track") {
      rawLvl = Math.max(1, rawLvl + trackCritMod);
      extraNotes.push(`Защита Гусениц: ${sgn(trackCritMod)} к уровню крита Ходовой.`);
    }
    // Таланты экипажа (Sarcophagus Bastion, Roll With It, Venerable Wisdom, Mobile Fortress) и Неразрушимое Шасси.
    const crewCritRed = Math.max(0, Number(ct.critReduce) || 0);
    const hasIndestructible = Boolean(der.indestructibleChassis || tf.indestructibleChassis);
    const totalCritRed = crewCritRed + (hasIndestructible ? 1 : 0);
    if (!damageData.critReduceApplied && totalCritRed > 0 && rawLvl > 1) {
      const before = rawLvl;
      rawLvl = Math.max(1, rawLvl - totalCritRed);
      const srcBits = [];
      if (crewCritRed > 0) srcBits.push(`экипаж −${crewCritRed}`);
      if (hasIndestructible) srcBits.push("Неразрушимое Шасси −1");
      extraNotes.push(`Снижение тяжести крита (${srcBits.join(", ")}): ${before} → ${rawLvl}.`);
    }
    if (der.isDreadnought && locKey === "hull" && Number(ct.sarcophagusBonus) > 0) {
      extraNotes.push(`Защита Саркофага (+${ct.sarcophagusBonus}): пилот и системы жизнеобеспечения экранированы.`);
    }
    if (hasIndestructible && rawLvl >= 9) {
      extraNotes.push("Неразрушимое Шасси: даже уничтоженную машину можно восстановить как при −10 Структуры (Ходовая чинится как Сломанная).");
    }
    if ((der.legion || tf.legion) && der.legionSynergy) {
      extraNotes.push("Легион: экипаж Астартес защищён от Страха/Подавления при пробитии.");
    }
    if (tf.damageControl && extCrit > 0) extraNotes.push("Контроль Повреждений: проверьте отмену экстр. крита.");
    const ce = getVehicleCrit(locKey, rawLvl);
    if (locKey === "track" && chType === "tracked") {
      await actor.update({ "system.chassis.spdDamage": (Number(actor.system.chassis?.spdDamage) || 0) + rawLvl });
      extraNotes.push(`Гусеницы: −${rawLvl} SPD.`);
    }
    if (ce) {
      let firePrevented = false;
      const eaSave = Number(der.extraArmourSave) || (tf.extraArmour ? 5 : 0);
      if (eaSave > 0 && /экипаж|водител|стрелк|пожар|загора/i.test(ce.text || "")) {
        const eaRoll = await new Roll("1d10").evaluate();
        rolls.push(eaRoll);
        if (eaRoll.total >= eaSave) {
          firePrevented = true;
          extraNotes.push(`Доп. Бронирование (1d10 = ${eaRoll.total} ≥ ${eaSave}): экипаж игнорирует эффекты крита, Пожар не начинается!`);
        } else {
          extraNotes.push(`Доп. Бронирование (1d10 = ${eaRoll.total} < ${eaSave}): пробито, эффекты крита/Пожара действуют.`);
        }
      }

      // Авто-запись выпавших критических состояний/поломок в system.damageStates!
      const extracted = extractCritDamageStates(locKey, ce.level, ce.text, {
        critLabel: ce.label,
        structureValue: newVal,
        structureMax: structMax,
        structureCrit: newCrit,
        firePrevented
      });
      const merged = _mergeDamageStates(actor.system.damageStates, extracted);
      if (merged.changed) {
        recordedStates = extracted.map(e => e.label);
        await actor.update({ "system.damageStates": merged.list });
      }

      const note = gotCrit && tf.critHalved
        ? ` <span style="opacity:.75;font-size:0.85em;">(Укреплённая: ${newCrit}→${rawLvl})</span>`
        : (extCrit > 0 ? ` <span style="opacity:.75;font-size:0.85em;">(Экстремальный урон d5=${extCrit})</span>` : "");
      critLine = `
      <div class="dmg-critical-block">
        <b>Критический Эффект — ${esc(ce.label)} (${ce.level}${rawLvl >= 10 ? "+" : ""})</b>${note}
        <div class="roll-crit-effect">${esc(ce.text)}</div>
        ${recordedStates.length ? `<div class="dmg-tb-note">Записано в состояния машины: <b>${esc(recordedStates.join(", "))}</b>.</div>` : ""}
      </div>`;
    }
  } else if (net > 0 && structMax > 0 && newVal < structMax / 2) {
    // Без крита, но Структура упала ниже ½ — записываем «Тяжёлые Повреждения».
    const heavyOnly = extractCritDamageStates("hull", 0, "", {
      structureValue: newVal,
      structureMax: structMax,
      structureCrit: 0
    });
    const merged = _mergeDamageStates(actor.system.damageStates, heavyOnly);
    if (merged.changed) {
      recordedStates = heavyOnly.map(e => e.label);
      await actor.update({ "system.damageStates": merged.list });
    }
  }

  const zeroOutcomeLabel = vsAbsorbed
    ? "Удар остановлен Пустотным Щитом"
    : deflected
      ? "Удар отражён щитом-дефлектором"
      : `Урон поглощён (${rawDamage} ≤ ${effAP})`;

  const shieldName = (hasWaveSerpent && !wsDischarged && wsCoversSide)
    ? "Щит Волнореза"
    : `${tf.deflectorDaemonic ? "Колдовской" : "Технологический"} щит-дефлектор`;

  if (globalThis.ChatMessage?.create) {
    await ChatMessage.create(applyChatMode({
      speaker: { alias: "Система" },
      ...(rolls.length ? { rolls, sound: globalThis.CONFIG?.sounds?.dice } : {}),
      content: `
        <div class="wh-roll-result">
          <div class="roll-header">Урон → ${esc(actor.name)}</div>
          <div class="roll-damage-meta">
            Источник: <b>${esc(attackerName || "?")}</b>${weaponName ? ` (${esc(weaponName)})` : ""}
            · Часть: <b>${esc(vehicleLocation)}</b> · Сторона: <b>${esc(sideLabel)}</b>${damageData.autoSide ? ` <small>(по положению)</small>` : ""} · Тип: <b>${esc(dtLabel)}</b> · Урон: <b>${rawDamage}</b>
          </div>
          ${vsHtml}
          ${!vsAbsorbed && deflector > 0 ? `<div class="dmg-absorption-detail">
            ${esc(shieldName)} <b>1–${deflector}</b>
            ${ignoreDefl ? ` → <span class="roll-failure">ИГНОРИРУЕТСЯ (${hasDistortion ? `Деформирование ${distRating}` : damageData.ignoreShield ? "игнор щита" : "Свящ./Психо/Варп"})</span>` : `· 1d100: <b>${deflectRoll}</b> → ${deflected ? `<span class="roll-success">ОТРАЖЕНО</span>` : `<span class="roll-failure">пробит</span>`}`}
          </div>` : ""}
          ${!vsAbsorbed ? `<div class="dmg-absorption-detail">
            AP ${esc(sideLabel)}: <b>${ap}</b>${effPen > 0 ? ` − Проб. <b>${effPen}</b> = <b>${effAP}</b>` : ""} = Поглощение <b>${effAP}</b>
            <div class="dmg-tb-note">У техники нет T.b — поглощает только броня.${blastHit && tf.critHalved ? " Укреплённая Броня: при непрямом Blast игнорируйте ½ кубов (▼)." : ""}</div>
          </div>` : ""}
          ${extraNotes.length ? `<div class="dmg-tb-note">${extraNotes.map(n => esc(n)).join(" ")}</div>` : ""}
          <div class="roll-damage-section">
            <div class="roll-section-head">Итог</div>
            ${net > 0
              ? `<div class="roll-hit-line"><span class="roll-hit-idx">В Структуру</span><span class="roll-hit-dmg roll-hit-dmg-bad">${net}</span></div>
                 <div class="roll-damage-meta">Структура: <b>${curVal}</b> → <b>${newVal}</b>${gotCrit ? ` (крит. ${newCrit})` : ""}</div>`
              : `<div class="roll-outcome"><span class="roll-success">${esc(zeroOutcomeLabel)}</span></div>`
            }
          </div>
          ${critLine}
        </div>`
    }, chatMode()));
  }

  return { net, newVal, newCrit, gotCrit, deflected, vsAbsorbed, recordedStates };
}
