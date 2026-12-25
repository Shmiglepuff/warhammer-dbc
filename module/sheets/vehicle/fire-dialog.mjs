// module/sheets/vehicle/fire-dialog.mjs
// Диалог стрельбы/рукопашной из орудия техники с учётом защит цели-техники (через vehicleTargetAttackMods).

import { MOUNT_TYPES, VEHICLE_AIM_TARGETS } from "../../constants/vehicle.mjs";
import { _executeAttackRoll } from "../../combat/attack.mjs";
import { computeTargetAttackModifiers } from "../../combat/target-modifiers.mjs";
import { vehicleTargetAttackMods } from "../../combat/vehicle-defense.mjs";
import { esc } from "../../helpers/html.mjs";
import { WhDialog as Dialog } from "../../helpers/dialog.mjs";

const sgn = n => (n >= 0 ? `+${n}` : `${n}`);

/** Вычислить модификаторы попадания по цели-технике через единый движок vehicleTargetAttackMods. */
export function computeTargetVehicleDefense(targetActor, optsOrMelee = false) {
  if (!targetActor || targetActor.type !== "vehicle") return null;
  const opts = (typeof optsOrMelee === "object" && optsOrMelee !== null)
    ? optsOrMelee
    : { isMelee: Boolean(optsOrMelee) };
  const isMelee = Boolean(opts.isMelee);
  const isPointBlank = Boolean(opts.isPointBlank);
  const isLaser = Boolean(opts.isLaser);
  const skyfire = Boolean(opts.skyfire);
  const targetMovingFast = Boolean(opts.targetMovingFast);

  const sys = targetActor.system || {};
  const td = sys.derived || {};
  const tf = td.traitFlags || {};
  const ct = td.crewTalents || {};
  const vDef = vehicleTargetAttackMods(targetActor, { isMelee, isPointBlank, isLaser, skyfire, targetMovingFast });
  const vDefFar = isPointBlank
    ? vehicleTargetAttackMods(targetActor, { isMelee, isPointBlank: false, isLaser, skyfire, targetMovingFast })
    : vDef;

  const hasHoloLike = Boolean(!isMelee && (vDefFar.blockAim || vDefFar.hitMods.some(m => m.key === "veh_holo")));
  const hasHardTarget = Boolean(!isMelee && Array.isArray(ct.matched) && ct.matched.some(m => m.key === "hardTarget"));
  const rawSize = Number(td.sizeTotal ?? sys.sizeTotal ?? sys.size) || 0;
  const effSizeMod = Number(vDef.sizeDelta) || 0;
  const effSize = rawSize + effSizeMod;
  const sizeHitMod = effSize * 10;

  const autoHitMods = vDef.hitMods.filter(m => m?.auto);
  const hitModTotal = autoHitMods.reduce((s, m) => s + (Number(m.mod) || 0), 0);
  const rangedPenBeyondPB = vDefFar.hitMods
    .filter(m => m?.auto && (m.key === "veh_holo" || m.key === "veh_ranged_pen"))
    .reduce((s, m) => s + (Number(m.mod) || 0), 0);
  const meleeSkimmerPen = autoHitMods.find(m => m.key === "veh_skimmer_melee")?.mod || 0;
  const altitudeMod = autoHitMods.find(m => m.key === "veh_altitude")?.mod || 0;
  const hardTargetMod = autoHitMods.find(m => m.key === "veh_hard_target")?.mod || 0;
  const totalAutoMod = sizeHitMod + hitModTotal;

  const notes = [
    `Размер цели (${rawSize}${effSizeMod ? ` ${sgn(effSizeMod)}` : ""}): ${sgn(sizeHitMod)}.`
  ];
  const chatReminders = [];
  for (const m of autoHitMods) {
    const line = `${m.label}: ${sgn(m.mod)}.`;
    notes.push(line);
    chatReminders.push(`${m.label}: ${sgn(m.mod)}`);
  }
  if (vDef.blockAim) {
    notes.push("Поле цели блокирует Прицеливание и Избирательные атаки.");
    chatReminders.push("Без Прицеливания/Избирательных (поле цели)");
  }
  for (const n of (vDef.notes || [])) {
    notes.push(n);
    chatReminders.push(n);
  }

  return {
    targetName: targetActor.name,
    rawSize,
    effSize,
    sizeHitMod,
    hasHoloLike,
    hasHardTarget,
    blocksAim: Boolean(vDef.blockAim),
    rangedPenBeyondPB,
    meleeSkimmerPen,
    altitudeMod,
    hardTargetMod,
    hitModTotal,
    totalAutoMod,
    nightShield: Boolean(td.nightShield || tf.nightShield),
    apVsLaserCover: Number(td.apVsLaserCover) || 0,
    notes,
    chatReminders,
    vDef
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
  const ct = der.crewTalents || {};
  const crewAtkBonus = isMelee ? (Number(ct.wsBonus) || 0) : (Number(ct.bsBonus) || 0);
  const initExtraMod = statePenalty + crewAtkBonus;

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
  const isLaser = /Ls/i.test(String(sys.subtype || sys.damageSubtype || ""))
    || /las|лаз/i.test(String(sys.weaponType || item.name || ""));
  const hasSkyfire = Boolean(
    der.traitFlags?.skyfire
    || /skyfire|пво|зенит/i.test(`${item.name || ""} ${sys.special || ""}`)
  );
  const targetDef = computeTargetVehicleDefense(targetVehicleActor, {
    isMelee,
    isPointBlank: false,
    isLaser,
    skyfire: hasSkyfire,
    targetMovingFast: false
  });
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
    ? targetDef.totalAutoMod
    : (nonVehTargetMods?.totalMod || 0);

  const targetDefHtml = targetDef ? `
      <div class="veh-target-def-box">
        <div class="veh-target-def-head"><i class="fa-solid fa-crosshairs"></i> Цель-техника: <b>${esc(targetDef.targetName)}</b>
          <span class="veh-target-def-sum" id="vf-tdef-sum">Авто-мод цели: ${sgn(targetDefAutoMod)}</span>
        </div>
        <ul class="veh-target-def-notes">${targetDef.notes.map(n => `<li>${esc(n)}</li>`).join("")}</ul>
        ${targetDef.hasHoloLike && !isMelee ? `<label class="veh-check" style="margin-top:4px;"><input type="checkbox" id="vf-pointblank"/> Дистанция «в упор» (снимает Голополе / Мерцание и разблокирует Прицел)</label>` : ""}
        ${targetDef.hasHardTarget && !isMelee ? `<label class="veh-check" style="margin-top:4px;"><input type="checkbox" id="vf-fast"/> Цель на Полном Ходу / Натиске (Трудная Цель −10)</label>` : ""}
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
  const crewBits = [];
  if (crewAtkBonus) crewBits.push(`таланты экипажа ${sgn(crewAtkBonus)} ${isMelee ? "WS" : "BS"}`);
  if (!isMelee && ct.twinLinkedBonus) crewBits.push(`Мастер Спаренных Орудий (+${ct.twinLinkedBonus + 1} попад. при двойном успехе)`);
  if ((isMelee || targetIsVehicle) && (ct.siegeBonusPen || ct.siegeBonusDmg)) {
    crewBits.push(`Сокрушитель Осады / Охотник на Танки (+${ct.siegeBonusDmg || 0} Dmg, +${ct.siegeBonusPen || 0} Pen)`);
  }
  if (der.multiTargeter || der.traitFlags?.multiTargeter) {
    crewBits.push("Мультиприцел: независимая стрельба по разным целям без штрафа за разделение огня");
  }
  const crewNoteHtml = crewBits.length
    ? `<div class="atk-range-info" style="font-size:0.82em;color:#74e8ff;">Боевые системы и экипаж: ${esc(crewBits.join(" · "))}.</div>` : "";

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
      <div class="atk-dlg-row"><label>Доп. модификатор:</label><input id="vf-mod" type="number" value="${initExtraMod}"/></div>
      ${!isMelee ? `<label class="veh-check"><input type="checkbox" id="vf-short"/> Короткая дистанция (Мельта/Рассеивание)</label>` : ""}
      ${fixedNote}${dmgPenNote}${crewNoteHtml}
    </div>`;

  new Dialog({
    title: `${isMelee ? "Рукопашная" : "Стрельба"}: ${item.name}`,
    content,
    render: html => {
      if (targetDef && !isMelee && (targetDef.hasHoloLike || targetDef.hasHardTarget)) {
        const refreshTargetDef = () => {
          const pb = Boolean(html.find("#vf-pointblank").is(":checked"));
          const fast = Boolean(html.find("#vf-fast").is(":checked"));
          const curDef = computeTargetVehicleDefense(targetVehicleActor, {
            isMelee,
            isPointBlank: pb,
            isLaser,
            skyfire: hasSkyfire,
            targetMovingFast: fast
          });
          if (!curDef) return;
          html.find("#vf-tdef-sum").text(`Авто-мод цели: ${sgn(curDef.totalAutoMod)}`);
          html.find(".veh-target-def-notes").html(curDef.notes.map(n => `<li>${esc(n)}</li>`).join(""));
          const $aim = html.find("#vf-aim");
          $aim.prop("disabled", curDef.blocksAim);
          if (curDef.blocksAim) $aim.val("");
        };
        html.find("#vf-pointblank, #vf-fast").on("change", refreshTargetDef);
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
          const pointBlank = html.find("#vf-pointblank").is(":checked");
          const targetMovingFast = html.find("#vf-fast").is(":checked");
          const activeTargetDef = targetIsVehicle
            ? computeTargetVehicleDefense(targetVehicleActor, {
                isMelee,
                isPointBlank: pointBlank,
                isLaser,
                skyfire: hasSkyfire,
                targetMovingFast
              })
            : null;
          const aimBlocked = Boolean(activeTargetDef?.blocksAim);
          const aimVal = aimBlocked ? "" : (html.find("#vf-aim").val() || "");
          const aimPen = aimBlocked ? 0 : (parseInt(html.find("#vf-aim option:selected").data("penalty")) || 0);
          const range = isMelee ? 0 : (parseInt(html.find("#vf-range").val()) || 0);
          const mod = parseInt(html.find("#vf-mod").val()) || 0;
          const shortRange = html.find("#vf-short").is(":checked");

          const autoTargetMod = activeTargetDef
            ? activeTargetDef.totalAutoMod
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
          const attackNote = activeTargetDef?.chatReminders?.length
            ? esc(activeTargetDef.chatReminders.join(" · "))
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
