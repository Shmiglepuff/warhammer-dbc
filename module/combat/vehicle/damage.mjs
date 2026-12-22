// module/combat/vehicle/damage.mjs
// Применение урона по Структуре техники (Пустотные щиты, дефлектор, броня по стороне, криты).

import { ARMOUR_SIDES, getVehicleCrit, LOCATION_LABEL_TO_KEY } from "../../constants/vehicle.mjs";
import { DAMAGE_TYPES } from "../../constants/items.mjs";
import { chatMode, applyChatMode } from "../../helpers/utils.mjs";
import { esc } from "../../helpers/html.mjs";
import { finishArenaHit, arenaNote } from "../../elite/wych-arena.mjs";

const sgn = (n) => `${n >= 0 ? "+" : ""}${n}`;

export async function applyDamageToVehicle(actor, damageData = {}) {
  const {
    penetration = 0, damageType = "impact",
    side = "side", subtype = "",
    attackerName = "", weaponName = "",
    lance = false, melta = false, warpSoak = false, blastHit = false,
    pointBlank = false, changeRating = 0, baneRating = 0,
    distortion = false, distortionRating = 0
  } = damageData;

  let rawDamage = Math.max(0, Number(damageData.rawDamage) || 0);
  let extremeLevel = damageData.extremeLevel ?? 0;
  const distRating = Math.max(0, Number(distortionRating) || (typeof distortion === "number" ? distortion : (distortion ? 1 : 0)));
  const hasDistortion = distRating > 0;

  const der = actor.system.derived || {};
  const tf = der.traitFlags || {};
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

  // Щит-дефлектор 1-X (Atomantic Shielding / Daemonic Possession / Аэльдари): бросок до брони.
  const deflector = Number(der.deflector) || 0;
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

  const effPen = Math.max(0, penBase + (Number(changeRating) || 0));
  if (changeRating > 0) extraNotes.push(`Перемены (Тзинч): +${changeRating} Pen против техники.`);
  const effAP = Math.max(0, ap - effPen);
  let net = (vsAbsorbed || deflected) ? 0 : Math.max(0, rawDamage - effAP);
  if (!vsAbsorbed && !deflected && baneRating > 0) {
    net += Number(baneRating) || 0;
    extraNotes.push(`Погибель (Нургл): +${baneRating} непоглощаемого урона технике.`);
  }

  const curVal  = Number(actor.system.structure?.value) || 0;
  const curCrit = Number(actor.system.structure?.critical) || 0;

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
  if (gotCrit || extCrit > 0) {
    const locKey = LOCATION_LABEL_TO_KEY[vehicleLocation] || "hull";
    let rawLvl = gotCrit ? (tf.critHalved ? Math.ceil(newCrit / 2) : newCrit) : extCrit;
    const trackCritMod = Number(der.trackCritMod) || (tf.trackGuards ? -2 : 0);
    if (trackCritMod !== 0 && locKey === "track") {
      rawLvl = Math.max(1, rawLvl + trackCritMod);
      extraNotes.push(`Защита Гусениц: ${sgn(trackCritMod)} к уровню крита Ходовой.`);
    }
    if (tf.damageControl && extCrit > 0) extraNotes.push("Контроль Повреждений: проверьте отмену экстр. крита.");
    const ce = getVehicleCrit(locKey, rawLvl);
    if (locKey === "track" && chType === "tracked") {
      await actor.update({ "system.chassis.spdDamage": (Number(actor.system.chassis?.spdDamage) || 0) + rawLvl });
      extraNotes.push(`Гусеницы: −${rawLvl} SPD.`);
    }
    if (ce) {
      const eaSave = Number(der.extraArmourSave) || (tf.extraArmour ? 5 : 0);
      if (eaSave > 0 && /экипаж|водител|стрелк|пожар|загора/i.test(ce.text || "")) {
        const eaRoll = await new Roll("1d10").evaluate();
        rolls.push(eaRoll);
        if (eaRoll.total >= eaSave) {
          extraNotes.push(`Доп. Бронирование (1d10 = ${eaRoll.total} ≥ ${eaSave}): экипаж игнорирует эффекты крита, Пожар не начинается!`);
        } else {
          extraNotes.push(`Доп. Бронирование (1d10 = ${eaRoll.total} < ${eaSave}): пробито, эффекты крита/Пожара действуют.`);
        }
      }
      const note = gotCrit && tf.critHalved
        ? ` <span style="opacity:.75;font-size:0.85em;">(Укреплённая: ${newCrit}→${rawLvl})</span>`
        : (extCrit > 0 ? ` <span style="opacity:.75;font-size:0.85em;">(Экстремальный урон d5=${extCrit})</span>` : "");
      critLine = `
      <div class="dmg-critical-block">
        <b>Критический Эффект — ${esc(ce.label)} (${ce.level}${rawLvl >= 10 ? "+" : ""})</b>${note}
        <div class="roll-crit-effect">${esc(ce.text)}</div>
      </div>`;
    }
  }

  const zeroOutcomeLabel = vsAbsorbed
    ? "Удар остановлен Пустотным Щитом"
    : deflected
      ? "Удар отражён щитом-дефлектором"
      : `Урон поглощён (${rawDamage} ≤ ${effAP})`;

  await ChatMessage.create(applyChatMode({
    speaker: { alias: "Система" },
    ...(rolls.length ? { rolls, sound: CONFIG.sounds.dice } : {}),
    content: `
      <div class="wh-roll-result">
        <div class="roll-header">Урон → ${esc(actor.name)}</div>
        <div class="roll-damage-meta">
          Источник: <b>${esc(attackerName || "?")}</b>${weaponName ? ` (${esc(weaponName)})` : ""}
          · Часть: <b>${esc(vehicleLocation)}</b> · Сторона: <b>${esc(sideLabel)}</b>${damageData.autoSide ? ` <small>(по положению)</small>` : ""} · Тип: <b>${esc(dtLabel)}</b> · Урон: <b>${rawDamage}</b>
        </div>
        ${vsHtml}
        ${!vsAbsorbed && deflector > 0 ? `<div class="dmg-absorption-detail">
          ${tf.deflectorDaemonic ? "Колдовской" : "Технологический"} щит-дефлектор <b>1–${deflector}</b>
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
            : `<div class="roll-outcome"><span class="roll-success">${zeroOutcomeLabel}</span></div>`
          }
        </div>
        ${critLine}
      </div>`
  }, chatMode()));
}
