// module/combat/vehicle.mjs
// Боевые автоматизации Техники: Вираж, Таран, Трудный Ландшафт и применение
// урона по Структуре (броня по стороне). Интеграция с чат-карточками — в том
// же стиле, что Уклонение/Парирование и Применение урона для персонажей.

import { _degWord }        from "../helpers/utils.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { ARMOUR_SIDES, TERRAIN_TABLE, TERRAIN_MANEUVER_MODS,
         getVehicleCrit, LOCATION_LABEL_TO_KEY,
         REPAIR_CONDITIONS, REPAIR_PACE } from "../constants/vehicle.mjs";
import { DAMAGE_TYPES }    from "../constants/items.mjs";
import { evalTest, testNotes } from "../helpers/test.mjs";
import { evasionOutcome } from "./defense.mjs";
import { chatMode, applyChatMode } from "../helpers/utils.mjs";
import { esc } from "../helpers/html.mjs";
import { WhDialog as Dialog } from "../helpers/dialog.mjs";

const sgn = (n) => `${n >= 0 ? "+" : ""}${n}`;

// ─── Вираж (реакция уклонения техникой) ───────────────────────────────────────
// Порог = Operate мехвода + swerveMod (−Размер×10, −10 для гусеничной) + extraMod.
// Не встречная (Machines, «Вираж»): как пешее Уклонение — Успех отменяет попадания.
export async function _performSwerve(actor, extraMod = 0, hits = 1, cost = 1) {
  if (actor.type !== "vehicle") {
    return ui.notifications.warn("⚠️ Вираж может совершать только Техника — выберите токен машины.");
  }
  const der       = actor.system.derived || {};
  if (der.swerveDisabled) {
    return ui.notifications.warn("⚠️ Эта машина не может совершать Вираж (Неподвижная / нет ходовой).");
  }
  const operate   = Number(der.effectiveOperate ?? actor.system.operate) || 0;
  const swerveMod = Number(der.swerveMod) || 0;
  const threshold = operate + swerveMod + extraMod;

  const rolls = [];
  const roll  = await new Roll("1d100").evaluate();
  rolls.push(roll);
  let rv   = roll.total;
  let test = evalTest(rv, threshold);
  let out  = evasionOutcome(test, hits, cost, "Вираж");

  let rerollHtml = "";
  let rerolled = false;
  if (der.swerveReroll && !test.success) {
    const r2 = await new Roll("1d100").evaluate();
    rolls.push(r2);
    const rv2   = r2.total;
    const test2 = evalTest(rv2, threshold);
    const out2  = evasionOutcome(test2, hits, cost, "Вираж");
    rerollHtml = `<div class="roll-threshold" style="font-size:0.85em;">Переброс (Техника/Война Небес): первый бросок <b>${rv}</b> → переброс <b>${rv2}</b></div>`;
    rv = rv2; test = test2; out = out2; rerolled = true;
  } else if (der.swerveReroll) {
    rerollHtml = `<div class="roll-threshold" style="font-size:0.82em;opacity:.85;">Техника/Война Небес: доступно право переброса Виража.</div>`;
  }

  const modParts = [];
  modParts.push(`Размер ${sgn(-(Number(actor.system.size) || 0) * 10)}`);
  if (der.chassisType === "tracked") modParts.push("гусеничная −10");
  if (der.traitFlags?.swerveMod)     modParts.push(`черты/оснащ. ${sgn(der.traitFlags.swerveMod)}`);
  if (der.damagePenalty)             modParts.push(`поврежд. ${sgn(der.damagePenalty)}`);
  if (extraMod !== 0)                modParts.push(`мод ${sgn(extraMod)}`);

  const outcomeHtml = out.html + testNotes(test);

  const rollMode = chatMode();
  await ChatMessage.create(applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `
      <div class="wh-roll-result">
        <div class="roll-header">${rollIcon("warp","#8fd0ff")}Вираж — ${esc(actor.name)}</div>
        <div class="roll-threshold">
          Operate: <b>${operate}</b> (${modParts.join(", ")}) → Порог: <b>${threshold}</b>
        </div>
        ${rerollHtml}
        <div class="roll-dice">Бросок: <b>${rv}</b></div>
        <div class="roll-outcome">${outcomeHtml}</div>
      </div>`,
    rolls, sound: CONFIG.sounds.dice
  }, rollMode));
  return { ok: true, evaded: out.evaded, left: Math.max(0, (Number(hits) || 1) - out.evaded), test, actor, verb: "Вираж", rerolled };
}

// ─── Тест Трудного Ландшафта ──────────────────────────────────────────────────
// Operate+0 со штрафом ландшафта (+ мод манёвра). Провалы → непоглощаемый урон в
// Ходовую; 5+ Провалов или Крит.Провал → машина останавливается.
export async function showTerrainDialog(actor) {
  if (actor.type !== "vehicle") return;
  const der     = actor.system.derived || {};
  const operate = Number(der.effectiveOperate ?? actor.system.operate) || 0;
  const gearTer = Number(der.terrainMod) || (der.traitFlags?.dozerBlade ? 10 : 0);
  if (der.traitFlags?.ignoreDifficultTerrain) {
    return ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="wh-roll-result"><div class="roll-header">${rollIcon("burst","#b0a080")}Трудный Ландшафт — ${esc(actor.name)}</div>
        <div class="roll-outcome"><span class="roll-success">Игнорирует Трудный Ландшафт, тест не требуется.</span></div></div>`
    }, chatMode()));
  }

  const terrainOpts = TERRAIN_TABLE
    .map((t) => `<option value="${t.mod}">${t.mod} — ${esc(t.label)}</option>`).join("");
  const manOpts = TERRAIN_MANEUVER_MODS
    .map((m) => `<option value="${m.mod}"${m.mod === 0 ? " selected" : ""}>${esc(m.label)}</option>`).join("");

  new Dialog({
    title: "Трудный Ландшафт",
    content: `
      <div class="wh-vehicle-dialog" style="padding:6px;">
        <div class="atk-dlg-row"><label>Operate мехвода:</label><input id="tr-op" type="number" value="${operate}"/></div>
        <div class="atk-dlg-row"><label>Ландшафт:</label><select id="tr-terrain">${terrainOpts}</select></div>
        <div class="atk-dlg-row"><label>Манёвр:</label><select id="tr-man">${manOpts}</select></div>
        <div class="atk-dlg-row"><label>Доп. мод:</label><input id="tr-mod" type="number" value="0"/></div>
        ${gearTer > 0 ? `<div class="atk-range-info" style="font-size:0.82em;">Оснащение (Отвал / Плуг / Шоковый Нос): штраф Трудного Ландшафта уменьшен на <b>${gearTer}</b>.</div>` : ""}
        <div class="atk-range-info" style="font-size:0.82em;">
          Провал → Провалы непоглощаемого урона в Ходовую. 5+ Провалов / Крит.Провал → остановка.
          Если суммарный штраф ≥ 0 — проезд безопасен без теста${der.walker ? " (Шагоход не замедляется)" : ""}.
        </div>
      </div>`,
    buttons: {
      roll: { icon: '<i class="fas fa-dice-d10"></i>', label: "Тест!",
        callback: async html => {
          const op  = parseInt(html.find("#tr-op").val()) || 0;
          const ter = parseInt(html.find("#tr-terrain").val()) || 0;
          const man = parseInt(html.find("#tr-man").val()) || 0;
          const md  = parseInt(html.find("#tr-mod").val()) || 0;
          await _resolveTerrain(actor, op, ter, man, md);
        } },
      cancel: { label: "Отмена" }
    },
    default: "roll"
  }, { classes: ["warhammer-dbc", "dialog", "wh-attack-dialog"], width: 420 }).render(true);
}

async function _resolveTerrain(actor, operate, terrainMod, manMod, extraMod) {
  const der = actor.system.derived || {};
  const gearTer = Number(der.terrainMod) || (der.traitFlags?.dozerBlade ? 10 : 0);
  const effTerrainMod = (gearTer > 0 && terrainMod < 0)
    ? Math.min(0, terrainMod + gearTer)
    : terrainMod;
  const totalMod  = effTerrainMod + manMod + extraMod;
  const threshold = operate + totalMod;

  if (totalMod >= 0) {
    return ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="wh-roll-result">
        <div class="roll-header">${rollIcon("burst","#b0a080")}Трудный Ландшафт — ${esc(actor.name)}</div>
        <div class="roll-outcome"><span class="roll-success">Суммарный штраф ${sgn(totalMod)} ≥ 0${gearTer > 0 ? ` (оснащение +${gearTer} к ландшафту)` : ""} — проезд безопасен без теста.</span></div>
      </div>`
    }, chatMode()));
  }

  const roll   = await new Roll("1d100").evaluate();
  const rv      = roll.total;
  const { success: passed, critFail, deg } = evalTest(rv, threshold);   // стр. 25
  const dop     = passed ? 0 : deg;                    // Провалы = степени провала
  const stopped = critFail || dop >= 5;

  let body;
  if (passed) {
    body = `<div class="roll-outcome"><span class="roll-success">Успех — ${deg} ${_degWord(deg)}. Ходовая не повреждена.</span></div>`;
  } else {
    body = `
      <div class="roll-outcome"><span class="roll-failure">Провал — ${dop} ${_degWord(dop)}${critFail ? " (Крит.Провал!)" : ""}.</span></div>
      <div class="roll-damage-section">
        <div class="roll-damage-label">${rollIcon("blood","#ff6b6b")}Непоглощаемый урон в Ходовую: <b>${dop}</b></div>
        <button class="wh-vehicle-track-dmg-btn" type="button" data-actor-id="${esc(actor.id)}" data-actor-uuid="${esc(actor.uuid || "")}" data-dmg="${dop}">
          Применить ${dop} урона в Ходовую (Структура)
        </button>
      </div>
      ${stopped ? `<div class="roll-allout-note">Машина останавливается, зайдя наполовину в область Трудного Ландшафта.</div>` : ""}`;
  }

  const terNote = gearTer > 0 && effTerrainMod !== terrainMod
    ? `ландшафт ${sgn(terrainMod)} + оснащ. ${gearTer} = ${sgn(effTerrainMod)}`
    : `ландшафт ${sgn(effTerrainMod)}`;

  await ChatMessage.create(applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `
      <div class="wh-roll-result">
        <div class="roll-header">${rollIcon("burst","#b0a080")}Трудный Ландшафт — ${esc(actor.name)}</div>
        <div class="roll-threshold">Operate <b>${operate}</b> ${sgn(totalMod)} (${terNote}${manMod ? `, манёвр ${sgn(manMod)}` : ""}${extraMod ? `, мод ${sgn(extraMod)}` : ""}) → Порог <b>${threshold}</b></div>
        <div class="roll-dice">${rollIcon("dice","#6fe6ff")}1d100: <b>${rv}</b></div>
        ${body}
      </div>`,
    rolls: [roll], sound: CONFIG.sounds.dice
  }, chatMode()));
}

// ─── Таран ────────────────────────────────────────────────────────────────────
// Урон I(Cr) = Лобовая AP + 1d10 (+1d10 при движении ≥ 1,5 SPD, +кубы от оснащения).
// Шипы/Когти/Грав-Коготь/Шоковый Нос меняют тип урона, Pen, число кубов и бонус Уклонения.
export async function showRamDialog(actor) {
  if (actor.type !== "vehicle") return;
  const der     = actor.system.derived || {};
  const frontAP = Number(der.armour?.front ?? actor.system.armour?.front) || 0;
  const rm      = der.ramMods || {};
  const dmgCode = rm.damageType === "rending" ? "R" : rm.damageType === "energy" ? "E" : rm.damageType === "blast" ? "X" : "I(Cr)";
  const pen     = Number(rm.pen) || 0;
  const bonusD  = Math.max(0, Number(rm.bonusDice) || 0);
  const bonusFlat = Number(rm.bonusFlat) || 0;
  const noDodge = Boolean(rm.noDodgeBonus || der.traitFlags?.spikes);
  const modBits = [];
  if (rm.damageType) modBits.push(`тип ${dmgCode}`);
  if (pen > 0)       modBits.push(`Pen ${pen}`);
  if (bonusD > 0)    modBits.push(`+${bonusD}d10 урона`);
  if (bonusFlat)     modBits.push(`${bonusFlat > 0 ? "+" : ""}${bonusFlat} к урону`);
  if (noDodge)       modBits.push("цели без бонуса Уклонения от Тарана");

  new Dialog({
    title: "Таран",
    content: `
      <div class="wh-vehicle-dialog" style="padding:6px;">
        <div class="atk-dlg-header"><span class="atk-weapon-name">${esc(actor.name)}</span> <span style="opacity:.7">(Лоб. AP ${frontAP})</span></div>
        <div class="atk-dlg-row"><label>Прошла ≥ 1,5 SPD?</label>
          <select id="ram-fast"><option value="1">Да (+1d10)</option><option value="0">Нет</option></select>
        </div>
        <div class="atk-dlg-row"><label>Цель крупнее машины?</label>
          <select id="ram-big"><option value="0">Нет — цель ≤ машины</option><option value="1">Да — цель ≥ машины</option></select>
        </div>
        ${modBits.length ? `<div class="atk-range-info" style="font-size:0.82em;">Оснащение Тарана: <b>${esc(modBits.join(" · "))}</b>.</div>` : ""}
        <div class="atk-range-info" style="font-size:0.82em;">
          ${dmgCode}${pen ? `, Pen ${pen}` : ""}. Уклонение от Тарана ${noDodge ? "±0 (Шипы/Когти)" : "+30"}. Вираж — встречный против Operate+0.
          Крупная цель бьёт машину в лоб (Поглощение цели +1d5/1d10).
        </div>
      </div>`,
    buttons: {
      ram: { icon: '<i class="fas fa-truck-monster"></i>', label: "Таранить!",
        callback: async html => {
          const fast = html.find("#ram-fast").val() === "1";
          const big  = html.find("#ram-big").val() === "1";
          await _resolveRam(actor, fast, big);
        } },
      cancel: { label: "Отмена" }
    },
    default: "ram"
  }, { classes: ["warhammer-dbc", "dialog", "wh-attack-dialog"], width: 420 }).render(true);
}

async function _resolveRam(actor, fast, targetBigger) {
  const der       = actor.system.derived || {};
  const frontAP   = Number(der.armour?.front ?? actor.system.armour?.front) || 0;
  const rm        = der.ramMods || {};
  const dmgType   = rm.damageType || "impact";
  const dmgCode   = dmgType === "rending" ? "R" : dmgType === "energy" ? "E" : dmgType === "blast" ? "X" : "I(Cr)";
  const pen       = Number(rm.pen) || 0;
  const bonusDice = Math.max(0, Number(rm.bonusDice) || 0);
  const bonusFlat = Number(rm.bonusFlat) || 0;
  const noDodge   = Boolean(rm.noDodgeBonus || der.traitFlags?.spikes);
  const dodgeMod  = noDodge ? 0 : 30;
  const diceCount = 1 + (fast ? 1 : 0) + bonusDice;
  const formula   = Array(diceCount).fill("1d10").join(" + ");
  const roll      = await new Roll(formula).evaluate();
  const dmg       = Math.max(0, frontAP + roll.total + bonusFlat);

  const applyBtn = `
    <div class="roll-apply-dmg-section">
      <div class="roll-section-head">Применить к цели <span class="roll-head-hint">— выберите токен</span></div>
      <button class="wh-apply-dmg-btn" type="button"
        data-damage="${dmg}" data-penetration="${pen}" data-damage-type="${esc(dmgType)}"
        data-hit-location="Торс" data-weapon-name="Таран" data-attacker="${esc(actor.name)}"
        data-felling="0" data-primitive="0" data-ignore-shield="0" data-warp-soak="0">
        Применить урон Тарана: <b>${dmg}</b>${pen ? ` (Pen ${pen})` : ""}
      </button>
    </div>`;

  const defenseBtns = `
    <div class="roll-defense-section">
      <div class="roll-section-head">Защита цели <span class="roll-head-hint">— выберите токен защищающегося</span></div>
      <div class="roll-defense-btns">
        <button class="wh-dodge-btn" type="button" data-extra-mod="${dodgeMod}">${noDodge ? "Уклонение (±0, Шипы/Когти)" : "Уклонение (+30)"}</button>
        <button class="wh-swerve-btn" type="button" data-extra-mod="0">Вираж (встречный)</button>
      </div>
      <div class="roll-defense-note">${noDodge ? "Шипы/Когти: цель не получает бонус к Уклонению от Тарана." : "Уклонение от Тарана +30;"} Вираж — встречной проверкой против Operate+0 таранящего.</div>
    </div>`;

  const bigNote = targetBigger
    ? `<div class="roll-allout-note">Цель ≥ машины: машина получает попадание в Лоб. броню = Поглощению цели от Тарана + 1d5${fast ? "/1d10" : ""}.</div>`
    : `<div class="roll-threshold" style="font-size:0.82em;">Цель ≤ машины: её отбрасывает на &lt;Урон до поглощения / 10 × (1 + Размер машины − Размер цели)&gt; м; меньшую на 1+ Размер — тест или сбита с ног.</div>`;

  const diceLabel = diceCount > 1 ? `${diceCount}×1d10` : "1d10";
  const diceDetail = `${fast ? "разгон +1d10" : ""}${fast && bonusDice ? ", " : ""}${bonusDice ? `оснащ. +${bonusDice}d10` : ""}`;

  await ChatMessage.create(applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `
      <div class="wh-roll-result">
        <div class="roll-header">${rollIcon("burst","#ff8a3a")}Таран — ${esc(actor.name)}</div>
        <div class="roll-threshold">Урон ${dmgCode}${pen ? `, Pen ${pen}` : ""}: Лоб.AP <b>${frontAP}</b> + <b>${roll.total}</b> (${diceLabel}${diceDetail ? `: ${diceDetail}` : ""})${bonusFlat ? ` ${bonusFlat > 0 ? "+" : "−"} <b>${Math.abs(bonusFlat)}</b>` : ""} = <b>${dmg}</b></div>
        <div class="roll-dice">${rollIcon("dice","#6fe6ff")}${diceLabel}: <b>${roll.total}</b></div>
        ${bigNote}
        ${defenseBtns}
        ${applyBtn}
      </div>`,
    rolls: [roll], sound: CONFIG.sounds.dice
  }, chatMode()));
}

// ─── Применение урона по Структуре ────────────────────────────────────────────
// Поглощение = эффективная AP выбранной стороны (без T.b). Непоглощённый урон
// идёт в Структуру; ниже 0 — Критические Эффекты (учёт отрицательной Структуры).
export async function applyDamageToVehicle(actor, damageData) {
  const {
    rawDamage, penetration = 0, damageType = "impact",
    side = "side", subtype = "",
    attackerName = "", weaponName = "",
    lance = false, melta = false, warpSoak = false, blastHit = false,
    pointBlank = false, extremeLevel = 0, changeRating = 0, baneRating = 0,
    distortion = false
  } = damageData;

  const der = actor.system.derived || {};
  const tf = der.traitFlags || {};
  const chType = actor.system.chassis?.type || "tracked";
  // Неподвижная: попадания в Ходовую считаются как в Корпус.
  let vehicleLocation = damageData.vehicleLocation || "Корпус";
  if (tf.trackHitsToHull && vehicleLocation === "Ходовая") vehicleLocation = "Корпус";
  const extraNotes = [];

  // Ночной Щит Друкхари: напоминание о смещении сдвигаемого шаблона на 1d10 м.
  if ((der.nightShield || tf.nightShield) && (blastHit || damageData.template)) {
    extraNotes.push("Ночной Щит: сдвигаемый шаблон смещается на 1d10 м.");
  }

  // Бульдозерный Отвал (стр. 8): лобовое попадание в Ходовую на 5+ (1d10) переводится в Корпус.
  if (tf.dozerBlade && side === "front" && vehicleLocation === "Ходовая") {
    const dbRoll = await new Roll("1d10").evaluate();
    if (dbRoll.total >= 5) {
      vehicleLocation = "Корпус";
      extraNotes.push(`Бульдозерный Отвал (1d10: ${dbRoll.total}) — удар переведён с Ходовой в Корпус.`);
    }
  }

  // Пустотные Щиты (Void Shields, стр. 10): AP 30 / 20 Структуры каждый, ловят атаки > 5 м.
  const vsCount = Number(der.voidShieldsActive) || 0;
  let vsAbsorbed = false, vsHtml = "";
  if (vsCount > 0 && !pointBlank && !damageData.ignoreShield && !distortion) {
    const vsStruct = Number(actor.system.voidShields?.activeStructure ?? 20);
    const vsPen = Math.max(0, Number(penetration) || 0);
    const vsEffAP = Math.max(0, 30 - vsPen);
    const vsNet = Math.max(0, (Number(rawDamage) || 0) - vsEffAP);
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
  const ignoreDefl = !!(distortion || damageData.ignoreShield || (damageData.ignoreDeflector && tf.deflectorDaemonic));
  let deflectRoll = null, deflected = false;
  if (!vsAbsorbed && deflector > 0 && !ignoreDefl) {
    const dr = await new Roll("1d100").evaluate();
    deflectRoll = dr.total;
    deflected = deflectRoll <= deflector;
  }

  const armour  = actor.system.armour || {};
  const dArmour = der.armour || null;
  // Осадная (Siege, стр. 10): Крыша = Лоб, Днище = Борт; обычная: Крыша = Борт, Днище = Корма.
  let ap = (dArmour && dArmour[side] !== undefined)
    ? (Number(dArmour[side]) || 0)
    : (side === "roof" ? Number(tf.siege ? armour.front : armour.side) || 0
      : side === "bottom" ? Number(tf.siege ? armour.side : armour.rear) || 0
      : Number(armour[side]) || 0);
  const isFlame = /Fl/i.test(subtype) || /flame|огн/i.test(String(damageType));
  const isElec  = /El/i.test(subtype) || /elec|молн|шок/i.test(String(damageType));
  const isLaser = /Ls/i.test(subtype);
  if (tf.ceramite && isFlame) { ap *= 2; extraNotes.push("Керамит: AP×2 против огня E(Fl)."); }
  if (tf.ceramite && melta) extraNotes.push("Керамит: свойство Melta игнорируется (учитывайте базовое Пробитие).");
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
  if (distortion) { ap = 0; extraNotes.push("Деформирование (Distortion): игнорирует AP и щиты."); }
  else if (damageData.unsoakable) { ap = 0; extraNotes.push("Непоглощаемый урон: игнорирует броню."); }
  else if (damageData.ignoreArmor) { ap = 0; extraNotes.push("Игнорирует броню."); }
  const effPen = Math.max(0, (Number(penetration) || 0) + (Number(changeRating) || 0));
  if (changeRating > 0) extraNotes.push(`Перемены (Тзинч): +${changeRating} Pen против техники.`);
  const effAP   = Math.max(0, ap - effPen);
  let net     = (vsAbsorbed || deflected) ? 0 : Math.max(0, (Number(rawDamage) || 0) - effAP);
  // Погибель (Bane X, Нургл): техника при попадании автоматически получает X непоглощаемого урона.
  if (!vsAbsorbed && !deflected && baneRating > 0) {
    net += baneRating;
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
    // Колёсная техника: любой непоглощённый урон в Ходовую снижает SPD на 1d5 и Маневр. на −10 (стр. 3).
    // Запенённые Колёса (Foamed Wheels): игнорирует этот штраф.
    if (vehicleLocation === "Ходовая" && chType === "wheeled") {
      if (der.ignoreWheelSpdDmg || tf.ignoreWheelSpdDmg) {
        extraNotes.push("Запенённые Колёса: штраф SPD от пробития Колёсной Ходовой игнорируется.");
      } else {
        const sr = await new Roll("1d5").evaluate();
        upd["system.chassis.spdDamage"] = (Number(actor.system.chassis?.spdDamage) || 0) + sr.total;
        upd["system.chassis.manoeuvreDamage"] = (Number(actor.system.chassis?.manoeuvreDamage) || 0) + 10;
        extraNotes.push(`Колёсная Ходовая пробита: −${sr.total} SPD, −10 Маневрирование.`);
      }
    }
    await actor.update(upd);
  }

  const dtLabel = DAMAGE_TYPES[damageType] || damageType;
  const sideLabel = side === "roof" ? "Крыша" : side === "bottom" ? "Днище" : (ARMOUR_SIDES[side] || side);
  // Крит-эффект по глубине отрицательной Структуры ЛИБО от Экстремального урона при пробитии брони (стр. 3).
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
    // Гусеничная техника: крит в Ходовую снижает SPD на уровень крита (стр. 3).
    if (locKey === "track" && chType === "tracked") {
      await actor.update({ "system.chassis.spdDamage": (Number(actor.system.chassis?.spdDamage) || 0) + rawLvl });
      extraNotes.push(`Гусеницы: −${rawLvl} SPD.`);
    }
    // Дополнительное Бронирование (Extra Armour): 1d10 ≥ save игнорирует штрафы экипажу и Пожар.
    const eaSave = Number(der.extraArmourSave) || (tf.extraArmour ? 5 : 0);
    if (eaSave > 0 && /экипаж|водител|стрелк|пожар|загора/i.test(ce.text)) {
      const eaRoll = await new Roll("1d10").evaluate();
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

  await ChatMessage.create(applyChatMode({
    speaker: { alias: "Система" },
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
          ${ignoreDefl ? ` → <span class="roll-failure">ИГНОРИРУЕТСЯ (${distortion ? "Деформирование" : damageData.ignoreShield ? "игнор щита" : "Свящ./Психо/Варп"})</span>` : `· 1d100: <b>${deflectRoll}</b> → ${deflected ? `<span class="roll-success">ОТРАЖЕНО</span>` : `<span class="roll-failure">пробит</span>`}`}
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
            : `<div class="roll-outcome"><span class="roll-success">${vsAbsorbed ? "Удар остановлен Пустотным Щитом" : `Урон поглощён (${rawDamage} ≤ ${effAP})`}</span></div>`
          }
        </div>
        ${critLine}
      </div>`
  }, chatMode()));
}

/** Автоматический тик Пожара техники в начале её хода (DoomBC Machines, стр. 7). */
export async function tickVehicleFire(actor) {
  if (actor?.type !== "vehicle" || !actor.system?.derived?.onFire) return;
  const der = actor.system.derived || {};
  const tf = der.traitFlags || {};
  const round = (Number(actor.system.fireRounds) || 0) + 1;
  const roll = await new Roll("1d10").evaluate();
  const total = roll.total + round;
  const detLimit = tf.volatile ? 6 : 10;
  const detonated = total >= detLimit;
  const upd = { "system.fireRounds": round };
  let detHtml = "";
  if (detonated) {
    const cur = Number(actor.system.structure?.value) || 0;
    const curCrit = Number(actor.system.structure?.critical) || 0;
    const next = Math.max(0, cur - 8);
    const over = Math.max(0, 8 - cur);
    upd["system.structure.value"] = next;
    upd["system.structure.critical"] = curCrit + over;
    detHtml = `<div class="dmg-critical-block"><b>ВНУТРЕННЯЯ ДЕТОНАЦИЯ!</b> 8 непоглощаемого урона в Структуру (${cur} → ${next}${over ? `, крит +${over}` : ""}).</div>`;
  }
  await actor.update(upd);
  const crewMod = 30 - round * 10;
  const fireBonus = Number(der.fireResistBonus) || (tf.fireSuppressors ? 20 : 0);
  const extMod = fireBonus > 0 ? `A${sgn(-20 + fireBonus)} (Распылители +${fireBonus})` : "A−20";
  await ChatMessage.create(applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="wh-roll-result">
      <div class="roll-header">🔥 Пожар (ход ${round}) — ${esc(actor.name)}</div>
      <div class="roll-threshold">Бросок детонации: 1d10 (<b>${roll.total}</b>) + ход (<b>${round}</b>) = <b>${total}</b> (порог ${detLimit}+${tf.volatile ? " — Взрывоопасная" : ""})</div>
      ${detHtml}
      <div class="dmg-tb-note">Экипаж: тест <b>A ${crewMod >= 0 ? "+" : ""}${crewMod}</b> или Загорается · Тушение: <b>${extMod}</b>.</div>
    </div>`,
    rolls: [roll],
    sound: CONFIG.sounds.dice
  }, chatMode()));
}


// ─── Ремонт (восстановление Структуры / снятие поломок) ───────────────────────
// Тест ремонтного Навыка (значение вводится вручную) с модификаторами Условий и
// Темпа. За каждый Успех — восстановление Структуры на заданное «+за Успех».
// Можно снять выбранную активную поломку (state) при Успехе.
export async function showRepairDialog(actor) {
  if (actor.type !== "vehicle") return;
  const sys      = actor.system;
  const structMax = Number(sys.structure?.max) || 0;
  const structVal = Number(sys.structure?.value) || 0;
  const repairBonus = Number(sys.derived?.traitFlags?.repairBonus) || 0;

  const condOpts = REPAIR_CONDITIONS
    .map(c => `<option value="${c.mod}"${c.mod === 0 ? " selected" : ""}>${c.label}</option>`).join("");
  const paceOpts = REPAIR_PACE
    .map(p => `<option value="${p.mod}"${p.mod === 0 ? " selected" : ""}>${p.label}</option>`).join("");

  const states = Array.isArray(sys.damageStates) ? sys.damageStates : [];
  const stateOpts = states.length
    ? `<div class="atk-dlg-row"><label>Снять поломку при Успехе:</label>
         <select id="rp-state"><option value="">— не снимать —</option>
           ${states.map(s => `<option value="${esc(s.id)}">${esc(s.label)}</option>`).join("")}
         </select></div>`
    : "";

  new Dialog({
    title: `Ремонт — ${actor.name}`,
    content: `
      <div class="wh-vehicle-dialog" style="padding:6px;">
        <div class="atk-dlg-row"><label>Навык ремонта (итог):</label><input id="rp-skill" type="number" value="30"/></div>
        <div class="atk-dlg-row"><label>Условия:</label><select id="rp-cond">${condOpts}</select></div>
        <div class="atk-dlg-row"><label>Темп:</label><select id="rp-pace">${paceOpts}</select></div>
        <div class="atk-dlg-row"><label>Доп. мод:</label><input id="rp-mod" type="number" value="${repairBonus}"/></div>
        <div class="atk-dlg-row"><label>+Структуры за Успех:</label><input id="rp-per" type="number" value="2" min="0" data-tooltip="Из описания поломки: Лёгкие +2, прочие +1"/></div>
        ${stateOpts}
        <div class="atk-range-info" style="font-size:0.82em;">
          Восстанавливает Структуру (макс. ${structMax}). За каждый Успех поверх первого время ремонта −5%.
          Доп. требования по Навыкам и Условия — на вкладке «Повреждения».
        </div>
      </div>`,
    buttons: {
      roll: { icon: '<i class="fas fa-wrench"></i>', label: "Ремонт!",
        callback: async html => {
          const skill = parseInt(html.find("#rp-skill").val()) || 0;
          const cond  = parseInt(html.find("#rp-cond").val()) || 0;
          const pace  = parseInt(html.find("#rp-pace").val()) || 0;
          const mod   = parseInt(html.find("#rp-mod").val()) || 0;
          const per   = Math.max(0, parseInt(html.find("#rp-per").val()) || 0);
          const stateId = html.find("#rp-state").val() || "";
          await _resolveRepair(actor, { skill, cond, pace, mod, per, stateId });
        } },
      cancel: { label: "Отмена" }
    },
    default: "roll"
  }, { classes: ["warhammer-dbc", "dialog", "wh-attack-dialog"], width: 460 }).render(true);
}

async function _resolveRepair(actor, { skill, cond, pace, mod, per, stateId }) {
  const totalMod  = cond + pace + mod;
  const threshold = skill + totalMod;
  const roll      = await new Roll("1d100").evaluate();
  const rv        = roll.total;
  const { success: passed, critFail, deg } = evalTest(rv, threshold);   // стр. 25

  const structMax = Number(actor.system.structure?.max) || 0;
  const curVal    = Number(actor.system.structure?.value) || 0;
  const curCrit   = Number(actor.system.structure?.critical) || 0;

  let body, gain = 0, clearedLabel = "";
  if (passed) {
    gain = per * deg;
    // Сначала гасим отрицательную Структуру (critical), затем поднимаем value до max.
    let g = gain, newCrit = curCrit, newVal = curVal;
    if (newCrit > 0) { const take = Math.min(newCrit, g); newCrit -= take; g -= take; }
    if (g > 0) newVal = Math.min(structMax, newVal + g);
    const upd = { "system.structure.value": newVal, "system.structure.critical": newCrit };

    // Снять выбранную поломку.
    if (stateId) {
      const states = Array.isArray(actor.system.damageStates) ? actor.system.damageStates : [];
      const st = states.find(s => s.id === stateId);
      if (st) { clearedLabel = st.label; upd["system.damageStates"] = states.filter(s => s.id !== stateId); }
    }
    await actor.update(upd);

    body = `<div class="roll-outcome"><span class="roll-success">Успех — ${deg} ${_degWord(deg)}. Восстановлено Структуры: <b>+${gain}</b>.</span></div>
      <div class="roll-damage-meta">Структура: <b>${curVal}${curCrit ? `/крит ${curCrit}` : ""}</b> → <b>${newVal}${newCrit ? `/крит ${newCrit}` : ""}</b>${structMax ? ` (макс. ${structMax})` : ""}</div>
      ${clearedLabel ? `<div class="roll-allout-note">Снята поломка: <b>${esc(clearedLabel)}</b>.</div>` : ""}`;
  } else {
    body = `<div class="roll-outcome"><span class="roll-failure">Провал — ${deg} ${_degWord(deg)}${critFail ? " (Крит.Провал!)" : ""}. Структура не восстановлена.</span></div>
      ${critFail ? `<div class="roll-allout-note">Крит. Провал: ГМ может усугубить поломку или потратить материалы впустую.</div>` : ""}`;
  }

  await ChatMessage.create(applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `
      <div class="wh-roll-result">
        <div class="roll-header">${rollIcon("dice","#6fe6ff")}Ремонт — ${esc(actor.name)}</div>
        <div class="roll-threshold">Навык <b>${skill}</b> ${sgn(totalMod)} (условия ${sgn(cond)}${pace ? `, темп ${sgn(pace)}` : ""}${mod ? `, мод ${sgn(mod)}` : ""}) → Порог <b>${threshold}</b></div>
        <div class="roll-dice">${rollIcon("dice","#6fe6ff")}1d100: <b>${rv}</b></div>
        ${body}
      </div>`,
    rolls: [roll], sound: CONFIG.sounds.dice
  }, chatMode()));
}
