// module/sheets/vehicle/fire-dialog.mjs
// Диалог стрельбы/рукопашной из орудия техники с учётом защит цели-техники (без зависимости от vehicle-defense.mjs).

import { MOUNT_TYPES, VEHICLE_AIM_TARGETS } from "../../constants/vehicle.mjs";
import { _executeAttackRoll } from "../../combat/attack.mjs";
import { computeTargetAttackModifiers } from "../../combat/target-modifiers.mjs";
import { esc } from "../../helpers/html.mjs";
import { WhDialog as Dialog } from "../../helpers/dialog.mjs";

const sgn = n => (n >= 0 ? `+${n}` : `${n}`);

/** Вычислить модификаторы попадания по цели-технике напрямую из targetActor.system.derived (с fallback на черты/снаряжение). */
function computeTargetVehicleDefense(targetActor, isMelee) {
  if (!targetActor || targetActor.type !== "vehicle") return null;
  const sys = targetActor.system || {};
  const td = sys.derived || {};
  const tf = td.traitFlags || {};
  const items = targetActor.items || [];

  const holoField = Boolean(
    td.holoField || tf.holoField
    || items.some(i => i.type === "vehicleTrait" && i.system?.effects?.holoField)
    || items.some(i => i.type === "vehicleGear" && i.system?.active !== false && i.system?.effects?.holoField)
  );
  const flickerfield = Boolean(
    td.flickerfield || tf.flickerfield
    || items.some(i => i.type === "vehicleTrait" && i.system?.effects?.flickerfield)
  );
  const hasHoloLike = holoField || flickerfield;
  const nightShield = Boolean(
    td.nightShield || tf.nightShield
    || items.some(i => i.type === "vehicleTrait" && i.system?.effects?.nightShield)
    || items.some(i => i.type === "vehicleGear" && i.system?.active !== false && i.system?.effects?.nightShield)
  );
  const apVsLaserCover = Number(td.apVsLaserCover)
    || items.filter(i => i.type === "vehicleGear" && i.system?.active !== false)
      .reduce((s, g) => s + (Number(g.system?.effects?.apVsLaserCover) || 0), 0);

  const rawSize = Number(td.sizeTotal ?? sys.sizeTotal ?? sys.size) || 0;
  const derivedSizeMod = Number(td.sizeModHit) || 0;
  const effSizeMod = !isMelee ? (derivedSizeMod || (hasHoloLike ? -2 : 0)) : 0;
  const effSize = rawSize + effSizeMod;
  const sizeHitMod = effSize * 10;

  const derivedRangedPen = Number(td.rangedHitPenalty) || 0;
  const rangedPenBeyondPB = !isMelee ? (derivedRangedPen || (hasHoloLike ? -20 : 0)) : 0;
  const isSkimmer = sys.chassis?.type === "skimmer";
  const meleeSkimmerPen = isMelee && isSkimmer ? -10 : 0;

  const notes = [];
  const chatReminders = [];
  if (hasHoloLike && !isMelee) {
    notes.push(`Голополе / Мерцающее поле: ${sgn(rangedPenBeyondPB)} дальше «в упор», Size ${effSizeMod} (итого Size ${effSize} → ${sgn(sizeHitMod)}), без Прицеливания и Избирательных атак.`);
    chatReminders.push("Голополе/Мерцание цели: −20 (дальше «в упор»), Size −2, без Прицеливания/Избирательных.");
  } else {
    notes.push(`Размер цели (${rawSize}${effSizeMod ? ` ${sgn(effSizeMod)}` : ""}): ${sgn(sizeHitMod)}.`);
  }
  if (meleeSkimmerPen) {
    notes.push("Цель — Скиммер: −10 в рукопашной.");
    chatReminders.push("Цель-скиммер: −10 в рукопашной.");
  }
  if (nightShield) {
    notes.push("Ночной Щит цели: сдвигаемые шаблоны смещаются на 1d10 м.");
    chatReminders.push("Ночной Щит цели: сдвигаемые шаблоны смещаются на 1d10 м.");
  }
  if (apVsLaserCover > 0) {
    notes.push(`Спектральное Поле цели: +${apVsLaserCover} AP против лазерного оружия / укрытия.`);
    chatReminders.push(`Спектральное Поле цели: +${apVsLaserCover} AP против лазеров / укрытий.`);
  }

  return {
    targetName: targetActor.name,
    rawSize,
    effSize,
    sizeHitMod,
    hasHoloLike,
    blocksAim: !isMelee && hasHoloLike,
    rangedPenBeyondPB,
    meleeSkimmerPen,
    nightShield,
    apVsLaserCover,
    notes,
    chatReminders
  };
}

/** Диалог стрельбы/удара из орудия техники (переиспользует движок атаки). */
export function showVehicleFireDialog(actor, item) {
  const sys = item.system;
  const vm = sys.vehicleMount || {};
  const isMelee = sys.weaponClass === "melee";
  const isThrown = sys.weaponClass === "thrown";

  const statKey = isMelee ? "ws" : "bs";
  const statLabel = isMelee ? "WS оператора" : "BS оператора";
  let opStat = 35;
  let opName = "";
  const der = actor.system.derived || {};
  const st = (actor.system.stations || []).find(s => s.id === vm.stationId)
    || (isMelee ? (actor.system.stations || []).find(s => ["pilot", "driver", "commander"].includes(s.role) && s.uuid) : null);
  let occ = null;
  if (st?.uuid) {
    try { occ = fromUuidSync(st.uuid); } catch { occ = null; }
    occ = occ?.actor ?? occ;
  }
  const occVal = occ?.system?.characteristics?.[statKey]?.total;
  if (occVal != null) {
    opStat = occVal;
    opName = occ.name;
  } else if (der.autonomous && der.autonomousBS > 0) {
    opStat = der.autonomousBS;
    opName = "Автопилот";
  }
  const statePenalty = isMelee ? (Number(der.damagePenalty) || 0) : (Number(der.firePenalty) || 0);

  const rofModes = [];
  if (isMelee) {
    rofModes.push({ value: "melee", label: "Рукопашная (±0)", bonus: 0 });
  } else if (isThrown) {
    rofModes.push({ value: "throw", label: "Бросок (±0)", bonus: 0 });
  } else {
    if ((sys.rof_single ?? 0) > 0 || (!sys.rof_semi && !sys.rof_full)) {
      rofModes.push({ value: "single", label: "Одиночный (+10)", bonus: 10 });
    }
    if ((sys.rof_semi ?? 0) > 0) {
      rofModes.push({ value: "semi", label: `Короткая очередь (±0, ${sys.rof_semi})`, bonus: 0 });
    }
    if ((sys.rof_full ?? 0) > 0) {
      rofModes.push({ value: "full", label: `Длинная очередь (−10, ${sys.rof_full})`, bonus: -10 });
    }
  }
  if (!rofModes.length) rofModes.push({ value: "single", label: "Одиночный (+10)", bonus: 10 });
  const rofHtml = rofModes.map((m, i) =>
    `<label class="veh-rof"><input type="radio" name="vf-rof" value="${esc(m.value)}" data-bonus="${m.bonus}" ${i === 0 ? "checked" : ""}/> ${esc(m.label)}</label>`
  ).join("");

  const targets = [...(game.user?.targets ?? [])];
  const firstTargetActor = targets.map(t => t.actor ?? t.document?.actor).find(Boolean) || null;
  const targetVehicleActor = targets.map(t => t.actor ?? t.document?.actor).find(a => a?.type === "vehicle") || null;
  const targetIsVehicle = Boolean(targetVehicleActor);
  const targetDef = computeTargetVehicleDefense(targetVehicleActor, isMelee);
  const nonVehTargetMods = (!targetIsVehicle && firstTargetActor)
    ? computeTargetAttackModifiers(firstTargetActor, { isMelee })
    : null;

  const aimTargets = targetIsVehicle
    ? VEHICLE_AIM_TARGETS.map(t => ({ value: t.value, label: t.label, penalty: t.penalty, part: t.part }))
    : [
        { value: "",      label: "Без прицела",       penalty: 0 },
        { value: "torso", label: "Торс (−10)",        penalty: -10 },
        { value: "leg",   label: "Нога (−15)",        penalty: -15 },
        { value: "arm",   label: "Рука (−20)",        penalty: -20 },
        { value: "head",  label: "Голова (−20)",      penalty: -20 },
        { value: "joint", label: "Сочленение/Шея (−40)", penalty: -40 },
        { value: "eye",   label: "Глаз (−50)",        penalty: -50 }
      ];
  const aimHtml = aimTargets.map(t => `<option value="${esc(t.value)}" data-penalty="${t.penalty}">${esc(t.label)}</option>`).join("");
  const aimLabelHint = targetIsVehicle ? "Прицел (часть машины)" : "Прицел (часть цели)";

  const sideRow = targetIsVehicle ? `
      <div class="atk-dlg-row"><label>Сторона брони цели:</label>
        <select id="vf-side">
          <option value="front">Лобовая</option>
          <option value="side" selected>Бортовая</option>
          <option value="rear">Кормовая</option>
          <option value="roof">Крыша</option>
          <option value="bottom">Днище</option>
        </select>
      </div>` : "";

  const targetDefAutoMod = targetDef
    ? (targetDef.sizeHitMod + targetDef.rangedPenBeyondPB + targetDef.meleeSkimmerPen)
    : (nonVehTargetMods?.totalMod || 0);

  const targetDefHtml = targetDef ? `
      <div class="veh-target-def-box">
        <div class="veh-target-def-head"><i class="fa-solid fa-crosshairs"></i> Цель-техника: <b>${esc(targetDef.targetName)}</b>
          <span class="veh-target-def-sum" id="vf-tdef-sum">Авто-мод цели: ${sgn(targetDefAutoMod)}</span>
        </div>
        <ul class="veh-target-def-notes">${targetDef.notes.map(n => `<li>${esc(n)}</li>`).join("")}</ul>
        ${targetDef.hasHoloLike && !isMelee ? `<label class="veh-check" style="margin-top:4px;"><input type="checkbox" id="vf-pointblank"/> Дистанция «в упор» (снимает −20 от Голополя / Мерцания)</label>` : ""}
      </div>` : (nonVehTargetMods?.parts.length ? `
      <div class="veh-target-def-box">
        <div class="veh-target-def-head"><i class="fa-solid fa-crosshairs"></i> Цель: <b>${esc(firstTargetActor.name)}</b>
          <span class="veh-target-def-sum" id="vf-tdef-sum">Авто-мод цели: ${sgn(targetDefAutoMod)}</span>
        </div>
        <ul class="veh-target-def-notes">${nonVehTargetMods.parts.map(n => `<li>${esc(n)}</li>`).join("")}</ul>
      </div>` : "");

  const fixedNote = vm.mount === "fixed"
    ? `<div class="atk-range-info" style="font-size:0.82em;">Закреплённое: выстрел комбинирован с Operate +10 мехвода — поворачивайте корпусом.</div>` : "";
  const dmgPenNote = statePenalty
    ? `<div class="atk-range-info" style="font-size:0.82em;color:#ff9d4d;">Активные поломки машины: ${statePenalty} (учтено в модификаторе).</div>` : "";

  const mountLbl = MOUNT_TYPES[vm.mount] || "—";
  const content = `
    <div class="wh-vehicle-dialog" style="padding:6px;">
      <div class="atk-dlg-header"><span class="atk-weapon-name">${esc(item.name)}</span>
        <span style="opacity:.7">(${esc(sys.damage || "—")}, Проб. ${Number(sys.penetration) || 0}, ${esc(mountLbl)})</span></div>
      ${targetDefHtml}
      <div class="atk-dlg-row"><label>${esc(statLabel)}${opName ? ` (${esc(opName)})` : ""}:</label><input id="vf-bs" type="number" value="${opStat}"/></div>
      <div class="atk-dlg-row"><label>Установленная модификация к попаданию:</label><input id="vf-atkbonus" type="number" value="${Number(sys.attackBonus) || 0}"/></div>
      <div class="veh-rof-group"><div class="atk-dlg-sub">Режим огня:</div>${rofHtml}</div>
      <div class="atk-dlg-row"><label>${esc(aimLabelHint)}:</label><select id="vf-aim" ${targetDef?.blocksAim ? "disabled" : ""}>${aimHtml}</select></div>
      ${sideRow}
      ${!isMelee ? `<div class="atk-dlg-row"><label>Дистанция:</label>
        <select id="vf-range">
          <option value="10">Ближе / Короткая (+10)</option>
          <option value="0" selected>В пределах дальности (0)</option>
          <option value="-10">Дальняя (−10)</option>
        </select>
      </div>` : ""}
      <div class="atk-dlg-row"><label>Доп. модификатор:</label><input id="vf-mod" type="number" value="${statePenalty}"/></div>
      ${!isMelee ? `<label class="veh-check"><input type="checkbox" id="vf-short"/> Короткая дистанция (Мельта/Рассеивание)</label>` : ""}
      ${fixedNote}${dmgPenNote}
    </div>`;

  new Dialog({
    title: `${isMelee ? "Рукопашная" : "Стрельба"}: ${item.name}`,
    content,
    render: html => {
      if (targetDef?.hasHoloLike && !isMelee) {
        html.find("#vf-pointblank").on("change", ev => {
          const pb = Boolean(ev.currentTarget.checked);
          const nextAuto = targetDef.sizeHitMod + (pb ? 0 : targetDef.rangedPenBeyondPB);
          html.find("#vf-tdef-sum").text(`Авто-мод цели: ${sgn(nextAuto)}`);
        });
      }
    },
    buttons: {
      fire: {
        icon: '<i class="fas fa-crosshairs"></i>',
        label: isMelee ? "Удар!" : "Огонь!",
        callback: async html => {
          const statVal = parseInt(html.find("#vf-bs").val()) || 0;
          const atkBon = parseInt(html.find("#vf-atkbonus").val()) || 0;
          const rofMode = html.find("input[name='vf-rof']:checked").val() || rofModes[0].value;
          const rofBon = parseInt(html.find("input[name='vf-rof']:checked").data("bonus")) || 0;
          const aimBlocked = Boolean(targetDef?.blocksAim);
          const aimVal = aimBlocked ? "" : (html.find("#vf-aim").val() || "");
          const aimPen = aimBlocked ? 0 : (parseInt(html.find("#vf-aim option:selected").data("penalty")) || 0);
          const range = isMelee ? 0 : (parseInt(html.find("#vf-range").val()) || 0);
          const mod = parseInt(html.find("#vf-mod").val()) || 0;
          const shortRange = html.find("#vf-short").is(":checked");
          const pointBlank = html.find("#vf-pointblank").is(":checked");

          const autoTargetMod = targetDef
            ? (targetDef.sizeHitMod + (pointBlank ? 0 : targetDef.rangedPenBeyondPB) + targetDef.meleeSkimmerPen)
            : (nonVehTargetMods?.totalMod || 0);

          const chosen = aimTargets.find(t => t.value === aimVal);
          const aimMap = { head: "Голова", arm: "Рука", leg: "Нога", joint: "Сочленение / Шея", eye: "Глаз (Голова)" };
          const aimTarget = aimVal
            ? (targetIsVehicle
                ? { value: aimVal, label: chosen?.label || "", vehiclePart: chosen?.part || "" }
                : { value: aimVal, label: aimMap[aimVal] || "Торс" })
            : null;
          const vehicleSide = targetIsVehicle ? (html.find("#vf-side").val() || "side") : "";
          const threshold = statVal + atkBon + rofBon + aimPen + range + mod + autoTargetMod;
          const attackNote = targetDef?.chatReminders?.length
            ? esc(targetDef.chatReminders.join(" · "))
            : "";

          await _executeAttackRoll(actor, item, statKey, threshold, rofMode, aimTarget, {
            shortRange,
            pointBlank,
            vehicleSide,
            attackNote
          });
        }
      },
      cancel: { label: "Отмена" }
    },
    default: "fire"
  }, { classes: ["dialog", "warhammer-dbc", "wh-holo", "wh-attack-dialog"], width: 470 }).render(true);
}
