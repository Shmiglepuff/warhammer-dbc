// module/combat/vehicle/altitude-crash.mjs
// Эшелоны высоты техники, диалог и расчёт Крушения, а также Разряд/Перезарядка Щита Волнореза.

import {
  VEHICLE_ALTITUDE_BANDS,
  VEHICLE_ALTITUDE_ORDER,
  VEHICLE_CRASH_TERRAIN
} from "../../constants/vehicle.mjs";
import { rollIcon } from "../../constants/roll-icons.mjs";
import { evalTest } from "../../helpers/test.mjs";
import { _degWord, chatMode, applyChatMode } from "../../helpers/utils.mjs";
import { esc } from "../../helpers/html.mjs";
import { WhDialog as Dialog } from "../../helpers/dialog.mjs";
import { applyDamageToVehicle } from "./damage.mjs";

const sgn = (n) => `${n >= 0 ? "+" : ""}${n}`;

const SCATTER_DIRS = Object.freeze([
  "С (вперёд)", "СВ (вперёд-вправо)", "В (вправо)", "ЮВ (назад-вправо)",
  "Ю (назад)", "ЮЗ (назад-влево)", "З (влево)", "СЗ (вперёд-влево)"
]);

function _makeStateId() {
  return globalThis.foundry?.utils?.randomID?.() || `st_${Math.random().toString(36).slice(2, 10)}`;
}

function _isWaveSerpentShieldPresent(actor) {
  const sys = actor?.system || {};
  const der = sys.derived || {};
  if (der.waveSerpentShield || der.traitFlags?.waveSerpentShield) return true;
  const rules = [
    ...(Array.isArray(sys.specialRules) ? sys.specialRules : []),
    ...(Array.isArray(sys.factionRules) ? sys.factionRules : [])
  ];
  if (rules.some(r => /Волнорез|Wave\s*Serpent\s*Shield|Щит\s+Волнореза/i.test(String(r?.name || "")))) return true;
  const items = Array.isArray(actor?.items) ? actor.items : [...(actor?.items?.values?.() ?? [])];
  return items.some(it =>
    (it?.type === "vehicleTrait" || (it?.type === "vehicleGear" && it.system?.active !== false))
    && (it.system?.effects?.waveSerpentShield || /Волнорез|Wave\s*Serpent\s*Shield|Щит\s+Волнореза/i.test(String(it.name || "")))
  );
}

function _readWaveSerpentDischarged(actor) {
  if (!actor) return false;
  if (typeof actor.getFlag === "function") {
    const f = actor.getFlag("warhammer-dbc", "waveSerpentDischarged");
    if (f !== undefined) return Boolean(f);
  }
  return Boolean(actor.flags?.["warhammer-dbc"]?.waveSerpentDischarged);
}

async function _writeFlag(actor, key, val) {
  if (typeof actor?.setFlag === "function") {
    await actor.setFlag("warhammer-dbc", key, val);
  } else if (typeof actor?.update === "function") {
    await actor.update({ [`flags.warhammer-dbc.${key}`]: val });
  } else if (actor) {
    actor.flags ??= {};
    actor.flags["warhammer-dbc"] ??= {};
    actor.flags["warhammer-dbc"][key] = val;
  }
}

/**
 * Определить допустимые эшелоны высоты для машины по типу ходовой и чертам.
 */
export function getAllowedAltitudeBands(actor) {
  const sys = actor?.system || {};
  const der = sys.derived || {};
  const tf  = der.traitFlags || {};
  const chType = String(der.chassisType || sys.chassis?.type || "tracked");
  const flyerRating = Number(der.flyerRating ?? tf.flyerRating) || 0;
  const hasVtol = Boolean(der.vtol || tf.vtol);
  const hasVoidcraft = Boolean(der.voidcraft || tf.voidcraft);
  const hasOrbital = Boolean(der.orbitalDeployment || tf.orbitalDeployment);
  const hasHeavens = Boolean(der.craftOfHeavens || tf.craftOfHeavens || der.warOfHeavens || tf.warOfHeavens);

  const bands = ["ground"];
  const canFly = chType === "skimmer" || chType === "plane" || flyerRating > 0 || hasVtol || hasVoidcraft || hasOrbital;
  if (!canFly) {
    return { canFly: false, bands };
  }
  bands.push("low");
  if (chType === "plane" || flyerRating > 0 || hasHeavens || hasOrbital || hasVoidcraft) {
    bands.push("high");
  }
  if (hasVoidcraft || hasOrbital || flyerRating >= 20) {
    bands.push("orbit");
  }
  return {
    canFly: true,
    bands: VEHICLE_ALTITUDE_ORDER.filter(k => bands.includes(k))
  };
}

/**
 * Установить эшелон высоты техники с проверкой ходовой и уведомлением о модификаторах боя.
 */
export async function setVehicleAltitude(actor, band, { silent = false } = {}) {
  if (!actor || actor.type !== "vehicle") {
    return { ok: false, reason: "Высота доступна только для актёров типа Техника." };
  }
  const targetBand = String(band || "ground");
  const info = VEHICLE_ALTITUDE_BANDS[targetBand];
  if (!info) {
    return { ok: false, reason: `Неизвестный эшелон высоты: ${targetBand}` };
  }
  const allowed = getAllowedAltitudeBands(actor);
  if (!allowed.bands.includes(targetBand)) {
    const msg = `${actor.name}: ходовая не позволяет занять эшелон «${info.label}».`;
    if (!silent) globalThis.ui?.notifications?.warn(msg);
    return { ok: false, reason: msg, allowedBands: allowed.bands };
  }

  const prevBand = String(actor.system?.altitude || "ground");
  const prevInfo = VEHICLE_ALTITUDE_BANDS[prevBand] || VEHICLE_ALTITUDE_BANDS.ground;
  const der = actor.system?.derived || {};
  const tf  = der.traitFlags || {};
  const chType = String(der.chassisType || actor.system?.chassis?.type || "tracked");
  const size = Math.max(0, Number(der.sizeTotal ?? actor.system?.size) || 0);

  const notes = [];
  if (info.rangedFromGroundMod < 0) {
    const effMod = (targetBand === "high" && (der.orbitalDeployment || tf.orbitalDeployment))
      ? -30
      : info.rangedFromGroundMod;
    notes.push(`Наземный огонь без ПВО (Skyfire): ${effMod}.`);
  }
  if (!info.meleeAllowed) {
    notes.push("Обычная рукопашная по цели недоступна (нужен Полёт/перехват).");
  }
  if (chType === "skimmer" && targetBand !== "ground") {
    if (der.craftOfHeavens || tf.craftOfHeavens) {
      if (size > 0) notes.push(`Техника Небес: штраф −${size * 10} к Маневренности (Размер ${size}) выше Приземной.`);
    } else {
      notes.push("Обычный Скиммер: подъём выше Приземной временный; при потере хода — Крушение.");
    }
  }
  if (chType === "plane" && targetBand !== "ground" && !(der.vtol || tf.vtol)) {
    notes.push("Самолёт: обязан пройти ≥ ½ SPD за ход, иначе Штопор / Крушение.");
  }
  if (chType === "plane" && targetBand === "ground") {
    notes.push((der.vtol || tf.vtol)
      ? "VTOL: зависание на Приземной высоте как Скиммер без полосы."
      : "Посадка: требуется полное действие и полоса длиной ≥ SPD м.");
  }

  if (typeof actor.update === "function") {
    await actor.update({ "system.altitude": targetBand });
  } else if (actor.system) {
    actor.system.altitude = targetBand;
  }

  if (!silent && globalThis.ChatMessage?.create) {
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker?.({ actor }) || { alias: actor.name || "Техника" },
      content: `<div class="wh-roll-result">
        <div class="roll-header">${rollIcon("warp", "#8fd0ff")}Высота — ${esc(actor.name)}</div>
        <div class="roll-threshold">Эшелон: <b>${esc(prevInfo.label)}</b> → <b>${esc(info.label)}</b></div>
        <div class="dmg-tb-note">${esc(info.desc)}</div>
        ${notes.length ? `<div class="roll-allout-note">${notes.map(n => esc(n)).join(" ")}</div>` : ""}
      </div>`
    }, chatMode()));
  }

  return { ok: true, prevBand, band: targetBand, bandInfo: info, notes };
}

/**
 * Чистый детерминированный расчёт параметров Крушения техники (DoomBC Machines).
 */
export function calculateVehicleCrash(actor, {
  altitude = "",
  pilotDos = 0,
  terrain = "open",
  useFallBreaks = null
} = {}) {
  const sys = actor?.system || {};
  const der = sys.derived || {};
  const tf  = der.traitFlags || {};
  const ct  = der.crewTalents || {};

  const rawAlt = String(altitude || sys.altitude || "ground");
  const altKey = VEHICLE_ALTITUDE_BANDS[rawAlt] ? rawAlt : "ground";
  const hasFallBreaks = Boolean(der.fallBreaks || tf.fallBreaks);
  const fallBreaksTriggered = Boolean(
    altKey === "low" && hasFallBreaks && (useFallBreaks === true || useFallBreaks === null)
  );
  const effectiveAltKey = fallBreaksTriggered ? "ground" : altKey;
  const band = VEHICLE_ALTITUDE_BANDS[effectiveAltKey];

  const terObj = VEHICLE_CRASH_TERRAIN[terrain] || VEHICLE_CRASH_TERRAIN.open;
  const terrainDmgBonus = (terObj.key === "water" && (der.amphibious || tf.amphibious)) ? 0 : terObj.dmgBonus;
  const terrainCritBonus = (terObj.key === "water" && (der.amphibious || tf.amphibious)) ? 0 : terObj.critBonus;

  const effSpd = Math.max(0, Number(der.effSpd ?? sys.chassis?.spd) || 0);
  const size = Math.max(0, Number(der.sizeTotal ?? sys.size) || 0);
  const dos = Math.max(0, Math.floor(Number(pilotDos) || 0));

  const diceCount = Math.max(1, band.crashBaseDice + Math.floor(size / 2));
  const spdContrib = Math.floor(effSpd / 5);
  const dosReduce = dos * 3;
  const indestructible = Boolean(der.indestructibleChassis || tf.indestructibleChassis);
  const crashTalentReduce = Math.max(0, Number(ct.crashDamageReduce) || 0)
    + Math.max(0, Number(ct.critReduce) || 0) * 2
    + (indestructible ? 4 : 0);

  const flatBonus = Math.max(0, spdContrib + size * 2 + terrainDmgBonus - dosReduce - crashTalentReduce);
  const formula = flatBonus > 0 ? `${diceCount}d10 + ${flatBonus}` : `${diceCount}d10`;

  const critReduce = (Number(ct.critReduce) || 0) + (indestructible ? 1 : 0);
  const extremeLevel = Math.max(
    1,
    Math.min(10, band.crashCritBase + terrainCritBonus - Math.floor(dos / 2) - critReduce)
  );

  const scatterDist = effectiveAltKey === "ground"
    ? Math.max(1, Math.ceil(effSpd / 2))
    : Math.max(effSpd, Math.max(1, size) * 5);

  const hasCrewEvadeTalent = Array.isArray(ct.matched)
    && ct.matched.some(m => m.key === "rollWithIt" || m.key === "skilledRider");
  const baseCrewDice = effectiveAltKey === "ground" ? 1 : effectiveAltKey === "low" ? 2 : 3;
  const crewDice = Math.max(1, baseCrewDice - (hasCrewEvadeTalent ? 1 : 0));
  const crewFlat = effectiveAltKey === "ground" ? 0 : effectiveAltKey === "low" ? 4 : 8;
  const crewDamageFormula = crewFlat > 0 ? `${crewDice}d10 + ${crewFlat}` : `${crewDice}d10`;

  const operateMod = band.crashOperateMod + (Number(der.manoeuvreMod) || 0);
  const unsoakable = effectiveAltKey === "high" || effectiveAltKey === "orbit";

  const notes = [];
  if (fallBreaksTriggered) {
    notes.push("Тормоза Падения (Fall Breaks): крушение с Низкой высоты смягчено до Приземной (получена поломка «Ходовая Часть Повреждена»).");
  }
  if (dosReduce > 0) notes.push(`Успехи Operate пилота (${dos} СУ): урон Крушения −${dosReduce}.`);
  if (crashTalentReduce > 0) notes.push(`Таланты экипажа / шасси: урон Крушения −${crashTalentReduce}.`);
  if (hasCrewEvadeTalent) notes.push("Экипаж (Выдержи / Опытный Всадник): −1d10 к урону экипажу при Крушении.");
  if (unsoakable) notes.push("Крушение с большой высоты / орбиты: урон непоглощаем обычной бронёй.");

  return {
    altKey,
    effectiveAltKey,
    bandLabel: band.label,
    terrainKey: terObj.key,
    terrainLabel: terObj.label,
    diceCount,
    flatBonus,
    formula,
    expectedMin: diceCount + flatBonus,
    expectedAvg: Math.round(diceCount * 5.5 + flatBonus),
    expectedMax: diceCount * 10 + flatBonus,
    extremeLevel,
    scatterDist,
    crewDamageFormula,
    operateMod,
    dosReduce,
    crashTalentReduce,
    terrainDmgBonus,
    fallBreaksTriggered,
    unsoakable,
    notes
  };
}

/**
 * Выполнить Крушение техники: опциональный тест Operate, бросок урона и сноса,
 * применение урона через `applyDamageToVehicle` и карточка в чат.
 */
export async function applyVehicleCrash(actor, opts = {}) {
  if (!actor || actor.type !== "vehicle") {
    return { ok: false, reason: "Крушение применимо только к Технике." };
  }

  let pilotDos = Math.max(0, Math.floor(Number(opts.pilotDos) || 0));
  let operateHtml = "";
  const rolls = [];

  if (opts.rollOperate) {
    const der = actor.system?.derived || {};
    const op = Number(opts.operateTotal ?? der.effectiveOperate ?? actor.system?.operate) || 0;
    const preCalc = calculateVehicleCrash(actor, { ...opts, pilotDos: 0 });
    const thr = op + preCalc.operateMod;
    const opRoll = await new Roll("1d100").evaluate();
    rolls.push(opRoll);
    const res = evalTest(opRoll.total, thr);
    pilotDos = res.success ? res.deg : 0;
    operateHtml = `<div class="roll-threshold">Тест Operate пилота: <b>${op}</b> ${sgn(preCalc.operateMod)} = <b>${thr}</b> · 1d100: <b>${opRoll.total}</b> → ${
      res.success
        ? `<span class="roll-success">Успех (${res.deg} ${_degWord(res.deg)})</span>`
        : `<span class="roll-failure">Провал (${res.deg} ${_degWord(res.deg)})</span>`
    }</div>`;
  }

  const calc = calculateVehicleCrash(actor, { ...opts, pilotDos });
  const dmgRoll = await new Roll(calc.formula).evaluate();
  const dirRoll = await new Roll("1d8").evaluate();
  const crewRoll = await new Roll(calc.crewDamageFormula).evaluate();
  rolls.push(dmgRoll, dirRoll, crewRoll);

  const scatterDirIdx = Math.max(0, Math.min(7, (Number(dirRoll.total) || 1) - 1));
  const scatterDir = SCATTER_DIRS[scatterDirIdx];

  // Сбрасываем высоту на «ground» и при Fall Breaks добавляем поломку ходовой.
  const preUpd = {};
  if (actor.system?.altitude && actor.system.altitude !== "ground") {
    preUpd["system.altitude"] = "ground";
  }
  if (calc.fallBreaksTriggered) {
    const curStates = Array.isArray(actor.system?.damageStates) ? [...actor.system.damageStates] : [];
    const exists = curStates.some(s => /Ходовая\s+Часть\s+Повреждена/i.test(typeof s === "string" ? s : String(s?.label || "")));
    if (!exists) {
      curStates.push({
        id: _makeStateId(),
        key: "track-damaged",
        kind: "breakage",
        label: "Ходовая Часть Повреждена",
        level: 3,
        locKey: "track",
        note: "Тормоза Падения (Fall Breaks): аварийная посадка повредила ходовую."
      });
      preUpd["system.damageStates"] = curStates;
    }
  }
  if (Object.keys(preUpd).length && typeof actor.update === "function") {
    await actor.update(preUpd);
  }

  await applyDamageToVehicle(actor, {
    rawDamage: dmgRoll.total,
    penetration: 0,
    damageType: "impact",
    subtype: "Cr",
    side: "bottom",
    vehicleLocation: "Корпус",
    attackerName: "Крушение",
    weaponName: `${calc.bandLabel} (${calc.terrainLabel})`,
    extremeLevel: calc.extremeLevel,
    unsoakable: calc.unsoakable,
    critReduceApplied: true
  });

  if (globalThis.ChatMessage?.create) {
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker?.({ actor }) || { alias: actor.name || "Техника" },
      rolls,
      sound: globalThis.CONFIG?.sounds?.dice,
      content: `<div class="wh-roll-result">
        <div class="roll-header">${rollIcon("burst", "#ff6b6b")}Крушение — ${esc(actor.name)}</div>
        <div class="roll-threshold">Эшелон: <b>${esc(calc.bandLabel)}</b> · Поверхность: <b>${esc(calc.terrainLabel)}</b></div>
        ${operateHtml}
        <div class="roll-dice">${rollIcon("dice", "#ff9d4d")}Урон машине (${esc(calc.formula)}): <b>${dmgRoll.total}</b> I(Cr) · Крит ур. <b>${calc.extremeLevel}</b></div>
        <div class="roll-damage-meta">Снос: <b>${calc.scatterDist} м</b> в направлении <b>${esc(scatterDir)}</b> (1d8: ${dirRoll.total}) · Высота → <b>Приземная / Земля</b>.</div>
        ${calc.notes.length ? `<div class="dmg-tb-note">${calc.notes.map(n => esc(n)).join(" ")}</div>` : ""}
        <div class="roll-apply-dmg-section">
          <div class="roll-section-head">Удар по экипажу (${esc(calc.crewDamageFormula)}): <b>${crewRoll.total}</b> I(Cr)</div>
          <button class="wh-apply-dmg-btn" type="button"
            data-damage="${crewRoll.total}" data-penetration="0" data-damage-type="impact"
            data-subtype="Cr" data-hit-location="Торс" data-weapon-name="Крушение"
            data-attacker="${esc(actor.name)}" data-felling="0" data-primitive="0">
            Применить удар экипажу: <b>${crewRoll.total}</b> I(Cr)
          </button>
        </div>
      </div>`
    }, chatMode()));
  }

  return {
    ok: true,
    calc,
    vehicleDamage: dmgRoll.total,
    crewDamage: crewRoll.total,
    scatterDir,
    scatterDist: calc.scatterDist,
    pilotDos
  };
}

/**
 * Интерактивный диалог Крушения техники с живым предпросмотром урона.
 */
export async function showVehicleCrashDialog(actor) {
  if (!actor || actor.type !== "vehicle") return;
  const der = actor.system?.derived || {};
  const tf  = der.traitFlags || {};
  const curAlt = String(actor.system?.altitude || "ground");
  const op = Number(der.effectiveOperate ?? actor.system?.operate) || 0;
  const hasFallBreaks = Boolean(der.fallBreaks || tf.fallBreaks);

  const altOpts = VEHICLE_ALTITUDE_ORDER.map(k => {
    const b = VEHICLE_ALTITUDE_BANDS[k];
    return `<option value="${esc(k)}"${k === curAlt ? " selected" : ""}>${esc(b.label)}</option>`;
  }).join("");

  const terOpts = Object.values(VEHICLE_CRASH_TERRAIN).map(t =>
    `<option value="${esc(t.key)}">${esc(t.label)}</option>`
  ).join("");

  const renderPreview = (c) => `
    <div>Формула урона машине: <b>${esc(c.formula)}</b> (диапазон ${c.expectedMin}–${c.expectedMax}, ср. ${c.expectedAvg})</div>
    <div>Крит в Корпус: <b>ур. ${c.extremeLevel}</b> · Снос: <b>${c.scatterDist} м</b> · Удар экипажу: <b>${esc(c.crewDamageFormula)}</b></div>
    ${c.notes.length ? `<div style="margin-top:3px;opacity:.88;">${c.notes.map(n => esc(n)).join(" ")}</div>` : ""}`;

  const initCalc = calculateVehicleCrash(actor, { altitude: curAlt, pilotDos: 0, terrain: "open", useFallBreaks: hasFallBreaks });

  new Dialog({
    title: `Крушение — ${actor.name}`,
    content: `
      <div class="wh-vehicle-dialog" style="padding:6px;">
        <div class="atk-dlg-header"><span class="atk-weapon-name">${esc(actor.name)}</span> <span style="opacity:.7">(Operate ${op})</span></div>
        <div class="atk-dlg-row"><label>Эшелон высоты:</label><select id="vc-alt">${altOpts}</select></div>
        <div class="atk-dlg-row"><label>Местность падения:</label><select id="vc-ter">${terOpts}</select></div>
        <div class="atk-dlg-row"><label>Успехи Operate пилота (СУ):</label><input id="vc-dos" type="number" min="0" value="0"/></div>
        <label class="veh-check"><input type="checkbox" id="vc-roll-op" checked/> Бросить тест Operate автоматически перед расчётом</label>
        ${hasFallBreaks ? `<label class="veh-check"><input type="checkbox" id="vc-fb" checked/> Задействовать Тормоза Падения (Fall Breaks — Низкая → Приземная)</label>` : ""}
        <div id="vc-preview" class="atk-range-info" style="font-size:0.84em;margin-top:6px;">${renderPreview(initCalc)}</div>
      </div>`,
    render: html => {
      const refresh = () => {
        const alt = String(html.find("#vc-alt").val() || "ground");
        const terrain = String(html.find("#vc-ter").val() || "open");
        const pilotDos = Math.max(0, parseInt(html.find("#vc-dos").val(), 10) || 0);
        const fbEl = html.find("#vc-fb");
        const useFallBreaks = fbEl.length ? fbEl.is(":checked") : false;
        const c = calculateVehicleCrash(actor, { altitude: alt, pilotDos, terrain, useFallBreaks });
        html.find("#vc-preview").html(renderPreview(c));
      };
      html.find("#vc-alt, #vc-ter, #vc-dos, #vc-fb").on("change input", refresh);
    },
    buttons: {
      crash: {
        icon: '<i class="fas fa-explosion"></i>',
        label: "Применить Крушение",
        callback: async html => {
          const altitude = String(html.find("#vc-alt").val() || "ground");
          const terrain = String(html.find("#vc-ter").val() || "open");
          const pilotDos = Math.max(0, parseInt(html.find("#vc-dos").val(), 10) || 0);
          const rollOperate = html.find("#vc-roll-op").is(":checked");
          const fbEl = html.find("#vc-fb");
          const useFallBreaks = fbEl.length ? fbEl.is(":checked") : false;
          await applyVehicleCrash(actor, { altitude, terrain, pilotDos, rollOperate, useFallBreaks });
        }
      },
      cancel: { label: "Отмена" }
    },
    default: "crash"
  }, { classes: ["warhammer-dbc", "dialog", "wh-attack-dialog"], width: 470 }).render(true);
}

/**
 * Активный Разряд Щита Волнореза (Волновой Змей / Wave Serpent Shield).
 * Канон (Книга Техники Аэльдари): шаблон Spray 10×X м, Xd10+X E Dmg, Pen X×2,
 * Concussive (X), Haywire (X), Shocking (−X×10); щит отключается на 1d10+1 раундов.
 */
export async function dischargeWaveSerpentShield(actor, { chainStrength } = {}) {
  if (!actor || actor.type !== "vehicle") {
    return { ok: false, reason: "Разряд Щита Волнореза доступен только для Техники." };
  }
  if (!_isWaveSerpentShieldPresent(actor)) {
    const msg = `${actor.name}: отсутствует Щит Волнореза.`;
    globalThis.ui?.notifications?.warn(msg);
    return { ok: false, reason: msg };
  }
  if (_readWaveSerpentDischarged(actor)) {
    const msg = `${actor.name}: Щит Волнореза уже разряжен — требуется перезарядка!`;
    globalThis.ui?.notifications?.warn(msg);
    return { ok: false, reason: msg };
  }

  const tf = actor.system?.derived?.traitFlags || {};
  const rawX = Number(chainStrength ?? tf.waveSerpentStrength ?? 1) || 1;
  const X = Math.max(1, Math.min(3, Math.floor(rawX)));

  const formula = `${X}d10 + ${X}`;
  const pen = X * 2;
  const range = X * 10;
  const shockingPenalty = -(X * 10);

  const dmgRoll = await new Roll(formula).evaluate();
  const rechargeRoll = await new Roll("1d10 + 1").evaluate();

  await _writeFlag(actor, "waveSerpentDischarged", true);
  await _writeFlag(actor, "waveSerpentRechargeRounds", rechargeRoll.total);

  // Синхронизируем флаги в уже посчитанном derived (до следующего цикла prepareData).
  if (actor.system?.derived) {
    actor.system.derived.waveSerpentDischarged = true;
    actor.system.derived.waveSerpentDeflector = 0;
    if (actor.system.derived.traitFlags) {
      actor.system.derived.traitFlags.waveSerpentDischarged = true;
      actor.system.derived.traitFlags.waveSerpentDeflector = 0;
      actor.system.derived.deflector = Number(actor.system.derived.traitFlags.otherDeflector) || 0;
      actor.system.derived.traitFlags.deflector = actor.system.derived.deflector;
    }
  }

  const attackerTokenUuid = (actor.token ?? actor.getActiveTokens?.()[0]?.document)?.uuid || "";
  const weaponPropsAttr = esc(JSON.stringify(["spray", "concussive", "haywire", "shocking"]));

  if (globalThis.ChatMessage?.create) {
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker?.({ actor }) || { alias: actor.name || "Волновой Змей" },
      rolls: [dmgRoll, rechargeRoll],
      sound: globalThis.CONFIG?.sounds?.dice,
      content: `<div class="wh-roll-result">
        <div class="roll-header">${rollIcon("warp", "#6fe6ff")}Разряд Щита Волнореза — ${esc(actor.name)}</div>
        <div class="roll-threshold">Усиление цепочки: <b>X = ${X}</b> · Шаблон Spray: <b>${range} м</b> · Пробитие: <b>${pen}</b></div>
        <div class="roll-dice">${rollIcon("dice", "#6fe6ff")}${esc(formula)} E: <b>${dmgRoll.total}</b></div>
        <div class="dmg-tb-note">Свойства: <b>Spray (${range} м)</b>, <b>Concussive (${X})</b>, <b>Haywire (${X}, +${X} инт.)</b>, <b>Shocking (${shockingPenalty})</b>. Сам Волновой Змей невосприимчив к разряду.</div>
        <div class="roll-allout-note">Щит разряжен на <b>${rechargeRoll.total}</b> раунд(ов) (1d10+1) — пассивная защита Лба/Бортов отключена до перезарядки.</div>
        <div class="roll-apply-dmg-section">
          <div class="roll-section-head">Применить к целям в шаблоне <span class="roll-head-hint">— выберите токен(ы)</span></div>
          <button class="wh-apply-dmg-btn" type="button"
            data-damage="${dmgRoll.total}" data-penetration="${pen}" data-damage-type="energy"
            data-subtype="" data-hit-location="Торс" data-weapon-name="Разряд Щита Волнореза"
            data-attacker="${esc(actor.name)}" data-attacker-token="${esc(attackerTokenUuid)}"
            data-actor-uuid="${esc(actor.uuid || "")}" data-template="1"
            data-weapon-props="${weaponPropsAttr}"
            data-felling="0" data-primitive="0" data-ignore-shield="0" data-warp-soak="0">
            Применить Разряд Щита: <b>${dmgRoll.total}</b> E (Pen ${pen})
          </button>
        </div>
      </div>`
    }, chatMode()));
  }

  return {
    ok: true,
    strength: X,
    formula,
    damage: dmgRoll.total,
    pen,
    range,
    shockingPenalty,
    rechargeRounds: rechargeRoll.total,
    discharged: true
  };
}

/**
 * Перезарядить Щит Волнореза (восстанавливает пассивную защиту 1–30 / 1–55 / 1–70 по Лбу и Бортам).
 */
export async function rechargeWaveSerpentShield(actor, { silent = false } = {}) {
  if (!actor || actor.type !== "vehicle") {
    return { ok: false, reason: "Перезарядка Щита Волнореза доступна только для Техники." };
  }
  if (!_isWaveSerpentShieldPresent(actor)) {
    return { ok: false, reason: `${actor.name}: отсутствует Щит Волнореза.` };
  }

  await _writeFlag(actor, "waveSerpentDischarged", false);
  await _writeFlag(actor, "waveSerpentRechargeRounds", 0);

  if (actor.system?.derived) {
    const tf = actor.system.derived.traitFlags || {};
    const X = Math.max(1, Math.min(3, Number(tf.waveSerpentStrength) || 1));
    const wsDefl = X >= 3 ? 70 : (X === 2 ? 55 : 30);
    actor.system.derived.waveSerpentDischarged = false;
    actor.system.derived.waveSerpentDeflector = wsDefl;
    actor.system.derived.deflector = Math.max(Number(tf.otherDeflector) || 0, wsDefl);
    if (actor.system.derived.traitFlags) {
      actor.system.derived.traitFlags.waveSerpentDischarged = false;
      actor.system.derived.traitFlags.waveSerpentDeflector = wsDefl;
      actor.system.derived.traitFlags.deflector = actor.system.derived.deflector;
    }
  }

  if (!silent && globalThis.ChatMessage?.create) {
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker?.({ actor }) || { alias: actor.name || "Волновой Змей" },
      content: `<div class="wh-roll-result">
        <div class="roll-header">${rollIcon("warp", "#5ee39a")}Щит Волнореза заряжен — ${esc(actor.name)}</div>
        <div class="roll-outcome"><span class="roll-success">Энергетический барьер восстановлен (защита Лба и Бортов активна, доступен Разряд).</span></div>
      </div>`
    }, chatMode()));
  }

  return { ok: true, discharged: false };
}
