// module/combat/vehicle-combat-auto.mjs
// Тактическая автоматизация боя техники (DoomBC Machines):
// сторона брони по взаимному положению токенов, дистанция в метрах,
// активные защитные поля цели (Голополе, Мерцающее поле, Ночной щит, Пустотные щиты, Дефлектор)
// и сводка состояния машины для карты хода в трекере боя.

import { vehicleSideFrom, SIDE_RU } from "./damage/absorption.mjs";
import { vehicleTargetAttackMods } from "./vehicle-defense.mjs";
import { esc } from "../helpers/html.mjs";

function _tokenObj(tok) {
  return tok?.object ?? tok ?? null;
}

function _tokenCenter(tok) {
  const t = _tokenObj(tok);
  if (t?.center && Number.isFinite(t.center.x) && Number.isFinite(t.center.y)) return t.center;
  const d = t?.document ?? tok;
  if (d && Number.isFinite(d.x) && Number.isFinite(d.y)) return { x: d.x, y: d.y };
  return null;
}

/**
 * Сводка боевых статусов и защитных систем техники.
 */
export function summarizeVehicleStatus(vehicleActor) {
  const sys = vehicleActor?.system || {};
  const der = sys.derived || {};
  const tf = der.traitFlags || {};
  const armour = der.armour || sys.armour || {};
  const voidShields = Number(der.voidShieldsActive ?? sys.voidShields?.count) || 0;
  const voidStruct = Number(sys.voidShields?.activeStructure ?? 20);
  const deflector = Number(der.deflector) || 0;
  const hasHolo = Boolean(der.holoField || tf.holoField || der.flickerfield || tf.flickerfield);
  const nightShield = Boolean(der.nightShield || tf.nightShield);
  const onFire = Boolean(der.onFire || Number(sys.fireRounds) > 0);
  const fireRounds = Number(sys.fireRounds) || 0;
  const spdDamage = Number(sys.chassis?.spdDamage) || 0;
  const manoeuvreDamage = Number(sys.chassis?.manoeuvreDamage) || 0;
  const swerveDisabled = Boolean(der.swerveDisabled);

  return {
    voidShields,
    voidStruct,
    deflector,
    hasHolo,
    nightShield,
    onFire,
    fireRounds,
    spdDamage,
    manoeuvreDamage,
    swerveDisabled,
    frontAP: Number(armour.front) || 0,
    sideAP: Number(armour.side) || 0,
    rearAP: Number(armour.rear) || 0
  };
}

/**
 * Рассчитать тактические параметры выстрела по цели (включая сторону брони и поля техники).
 */
export function computeVehicleTacticalInfo(attackerToken, targetToken, gridOverride = null) {
  const targetActor = targetToken?.actor ?? targetToken?.document?.actor ?? null;
  const out = {
    hasTarget: Boolean(targetToken || targetActor),
    targetActor,
    targetName: targetToken?.name || targetToken?.document?.name || targetActor?.name || "",
    targetType: targetActor?.type || "",
    distance: null,
    unit: "",
    isPointBlank: false,
    side: "",
    sideRu: "",
    targetSideAP: null,
    defenseMods: { hitMods: [], sizeDelta: 0, blockAim: false, blockCalledShot: false, notes: [] },
    targetVoidShields: 0,
    targetDeflector: 0
  };

  const a = _tokenCenter(attackerToken);
  const b = _tokenCenter(targetToken);
  if (a && b) {
    const grid = gridOverride || (globalThis.canvas?.ready ? {
      size: globalThis.canvas.dimensions?.size || 100,
      distance: globalThis.canvas.dimensions?.distance || 1,
      units: String(globalThis.canvas.scene?.grid?.units || "м").trim(),
      measure: (p1, p2) => globalThis.canvas.grid?.measurePath?.([p1, p2])?.distance
    } : null);
    let d = null;
    if (grid?.measure) {
      try { d = grid.measure(a, b); } catch { d = null; }
    }
    if (d == null && grid?.size) {
      d = Math.hypot(b.x - a.x, b.y - a.y) / grid.size * (Number(grid.distance) || 1);
    }
    if (d != null && Number.isFinite(d)) {
      out.distance = Math.round(d * 10) / 10;
      out.unit = String(grid?.units || "м").trim();
      out.isPointBlank = out.distance <= 3;
    }
  }

  if (targetActor?.type === "vehicle") {
    const side = (attackerToken && targetToken) ? vehicleSideFrom(targetToken, attackerToken) : "";
    if (side) {
      out.side = side;
      out.sideRu = SIDE_RU[side] || side;
      const dArm = targetActor.system?.derived?.armour || targetActor.system?.armour || {};
      out.targetSideAP = Number(dArm[side]) || 0;
    }
    out.defenseMods = vehicleTargetAttackMods(targetActor, {
      isMelee: false,
      isPointBlank: out.isPointBlank
    });
    const ts = summarizeVehicleStatus(targetActor);
    out.targetVoidShields = ts.voidShields;
    out.targetDeflector = ts.deflector;
  }

  return out;
}

/**
 * Компактная тактическая строка техники для карты хода в Combat Tracker.
 */
export function buildVehicleTacticalBarHtml(vehicleActor, vehicleToken, targetToken) {
  if (!vehicleActor || vehicleActor.type !== "vehicle") return "";
  const st = summarizeVehicleStatus(vehicleActor);
  const pills = [];
  pills.push(`<span class="whc-tac-pill" data-tooltip="Броня Лоб / Борт / Корма">AP ${st.frontAP}/${st.sideAP}/${st.rearAP}</span>`);
  if (st.voidShields > 0) pills.push(`<span class="whc-tac-pill ok" data-tooltip="Активные Пустотные щиты (AP 30, структура ${st.voidStruct}/20)">🛡 VS ×${st.voidShields}</span>`);
  if (st.deflector > 0) pills.push(`<span class="whc-tac-pill ok" data-tooltip="Щит-дефлектор 1–${st.deflector}">✦ Дефл. 1–${st.deflector}</span>`);
  if (st.hasHolo) pills.push(`<span class="whc-tac-pill ok" data-tooltip="Голополе / Мерцающее поле (−20 стрельбе, запрет Прицела)">◈ Поле</span>`);
  if (st.onFire) pills.push(`<span class="whc-tac-pill bad" data-tooltip="Пожар на борту (ход ${st.fireRounds || 1})">🔥 Пожар${st.fireRounds ? ` #${st.fireRounds}` : ""}</span>`);
  if (st.spdDamage > 0) pills.push(`<span class="whc-tac-pill warn" data-tooltip="Повреждение ходовой">⚙ SPD −${st.spdDamage}</span>`);

  const info = targetToken ? computeVehicleTacticalInfo(vehicleToken, targetToken) : null;
  let tgtLine = "";
  if (info?.hasTarget) {
    const bits = [];
    if (info.sideRu) bits.push(`${info.sideRu} (AP ${info.targetSideAP ?? 0})`);
    if (info.distance != null) bits.push(`${info.distance}${info.unit ? ` ${info.unit}` : ""}${info.isPointBlank ? " · В упор" : ""}`);
    if (info.targetVoidShields > 0) bits.push(`VS ×${info.targetVoidShields}`);
    if (info.targetDeflector > 0) bits.push(`Дефл. 1–${info.targetDeflector}`);
    for (const m of info.defenseMods.hitMods) {
      bits.push(`${m.label} ${m.mod}`);
    }
    tgtLine = `<div class="whc-tac-tgt"><span>🎯 <b>${esc(info.targetName)}</b></span><small>${esc(bits.join(" · "))}</small></div>`;
  }

  return `<div class="whc-tac-bar whc-tac-veh"><div class="whc-tac-pills">${pills.join("")}</div>${tgtLine}</div>`;
}
