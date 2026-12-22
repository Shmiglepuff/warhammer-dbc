// module/apps/campaign/battle-bridge.mjs
// Мост между «Штабом Кампании» (Гвардия / Астартес / Варбанда / Ксеносы) и «Штабом Битв» (Battle HQ).
// Чистые конвертеры campaignUnitToBattleFormation / syncBattleOutcomeToCampaignUnit + GM-действия синхронизации.

import { buildFormation } from "../../constants/battles.mjs";

const SETTING_KEY = "battleFormations";
const BHQ_STAMP_RE = /\s*\[Штаб Битв:[^\]]*\]/g;

function readBattleRosterSafe() {
  let raw;
  try {
    raw = globalThis.game?.settings?.get?.("warhammer-dbc", SETTING_KEY);
  } catch (err) {
    console.error("warhammer-dbc | battle-bridge loadRoster failed:", err);
    return { list: [], loadFailed: true };
  }
  if (raw == null) return { list: [], loadFailed: false };
  if (!Array.isArray(raw)) return { list: [], loadFailed: true };
  const list = [];
  for (let i = 0; i < raw.length; i++) {
    try {
      if (!raw[i] || typeof raw[i] !== "object") throw new Error("Formation entry is not an object");
      list.push(buildFormation(raw[i]));
    } catch (err) {
      console.error(`warhammer-dbc | battle-bridge skipping corrupt formation at index ${i}:`, err);
    }
  }
  return { list, loadFailed: false };
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const norm = (s) => String(s ?? "").trim().toLowerCase().replace(/\s+/g, " ");

export function campaignFormationId(unitId) {
  const id = String(unitId || "").trim();
  return id ? `cm-unit-${id}` : "";
}

function inferUnitTypeFromText(unit, fallbackType) {
  const hay = `${unit?.name || ""} ${unit?.note || ""}`.toLowerCase();
  if (/титан|гончая|разбойник|полководец/i.test(hay)) return "titanLight";
  if (/рыцар|армигер|квесторис/i.test(hay)) return "knMed";
  if (/танк|леман|бронетех|хищник|бейнблейд|бронетранс/i.test(hay)) return "armMed";
  if (/артиллер|василиск|медуз|мантикор|миномёт|батаре/i.test(hay)) return "artMed";
  if (/пво|гидр|зенит/i.test(hay)) return "aaMed";
  if (/авиа|крыл|валькир|перехват|истреб|мародёр|штурмовик-борт/i.test(hay)) return "airMed";
  if (/мех|химер|носорог|рейдер|барж|байк|спидер|катер/i.test(hay)) return "mechMed";
  if (/кавалер|всадник/i.test(hay)) return "cavMed";
  if (/развед|скаут|рейнджер|стервятник|следопыт/i.test(hay)) return "infLight";
  if (/штурм|гренад|темпестус|ветеран|терминатор|инкуб|аспект|гвард/i.test(hay)) return "infHeavy";
  return fallbackType;
}

function modeDefaultsForBattle(modeDef) {
  const key = typeof modeDef === "string" ? modeDef : (modeDef?.key || "guard");
  switch (key) {
    case "astartes":
      return { unitType: "astartes", tech: "modern", training: "elite", gear: "good" };
    case "craftworld":
      return { unitType: "infHeavy", tech: "modern", training: "elite", gear: "good" };
    case "drukhariKabal":
    case "xenosRaidband":
    case "corsairs":
      return { unitType: "mechLight", tech: "modern", training: "veteran", gear: "good" };
    case "harlequin":
      return { unitType: "infHeavy", tech: "modern", training: "elite", gear: "good" };
    case "haemonculi":
      return { unitType: "infHeavy", tech: "advanced", training: "veteran", gear: "standard" };
    case "inquisition":
      return { unitType: "infHeavy", tech: "modern", training: "veteran", gear: "good" };
    case "warband":
      return { unitType: "infMed", tech: "advanced", training: "professional", gear: "standard" };
    case "guard":
    case "rogueTrader":
    default:
      return { unitType: "infMed", tech: "modern", training: "professional", gear: "standard" };
  }
}

function mapEchelonToScale(echelon, maxStrength) {
  const m = Math.max(1, Number(maxStrength) || 100);
  if (echelon === "squad") return "platoon";
  if (echelon === "battalion") return m >= 250 ? "battalion" : "company";
  if (echelon === "regiment") return m >= 1000 ? "brigade" : "battalion";
  if (echelon === "army") return m >= 20000 ? "division" : "brigade";
  if (echelon === "theater") return m >= 100000 ? "army" : "division";
  if (m < 50) return "platoon";
  if (m <= 120) return "company";
  if (m <= 1000) return "battalion";
  return "brigade";
}

/**
 * Конвертирует подразделение Штаба Кампании (Фронт / Рота / Банда / Рейд)
 * в валидное формирование «Штаба Битв» (`buildFormation(...)`). Чистая функция (Node-тестируемая).
 */
export function campaignUnitToBattleFormation(unit, modeDef = null) {
  const u = unit || {};
  const defaults = modeDefaultsForBattle(modeDef);
  const isAstartesMode = defaults.unitType === "astartes";
  const unitType = isAstartesMode ? "astartes" : inferUnitTypeFromText(u, defaults.unitType);
  const maxStr = Math.max(1, Math.round(Number(u.maxStrength ?? 100) || 100));
  const curStr = clamp(Math.round(Number(u.strength ?? maxStr) || 0), 0, maxStr);
  const ratio = curStr / maxStr;
  const scale = mapEchelonToScale(u.echelon, maxStr);

  // Подбираем численность личного состава так, чтобы strengthMax в Штабе Битв точно отражал подразделение.
  const personnel = unitType === "astartes"
    ? Math.max(1, maxStr)
    : Math.max(10, maxStr * 10);

  // Сначала строим эталонный профиль, чтобы узнать moraleMax и strengthMax.
  const probe = buildFormation({
    id: campaignFormationId(u.id),
    name: u.name || "Подразделение",
    side: u.side === "enemy" ? "enemy" : "ally",
    unitType,
    scale,
    tech: defaults.tech,
    training: defaults.training,
    gear: defaults.gear,
    personnel
  });

  const mappedStrength = clamp(Math.round(probe.strengthMax * ratio), 0, probe.strengthMax);
  const readinessPct = clamp(Math.round(Number(u.morale ?? u.readiness ?? 85) || 0), 0, 100);
  const mappedMorale = probe.isTitan
    ? 0
    : clamp(Math.round((readinessPct / 100) * probe.moraleMax), 0, probe.moraleMax);

  return buildFormation({
    id: campaignFormationId(u.id),
    name: u.name || probe.unitLabel,
    side: u.side === "enemy" ? "enemy" : "ally",
    unitType,
    scale,
    tech: defaults.tech,
    training: defaults.training,
    gear: defaults.gear,
    personnel,
    strength: mappedStrength,
    morale: mappedMorale,
    order: u.status === "engaged" ? "attack" : "cautious"
  });
}

/**
 * Переносит итоги сражения из формирования «Штаба Битв» обратно в подразделение кампании:
 * обновляет численность (`strength`), боеготовность/дух (`readiness` / `morale`), статус и заметку.
 * Чистая функция (не мутирует входной объект `unit`).
 */
export function syncBattleOutcomeToCampaignUnit(unit, formation) {
  const u = { ...(unit || {}) };
  if (!formation || typeof formation !== "object") return u;

  const maxStr = Math.max(1, Math.round(Number(u.maxStrength ?? 100) || 100));
  const fMax = Math.max(1, Number(formation.strengthMax) || 1);
  const fCur = clamp(Number(formation.strength ?? fMax) || 0, 0, fMax);
  const strRatio = fCur / fMax;
  const nextStrength = clamp(Math.round(strRatio * maxStr), 0, maxStr);

  const prevReadiness = clamp(Math.round(Number(u.readiness ?? 85) || 0), 0, 100);
  const moralePct = formation.isTitan
    ? 100
    : (formation.moraleMax > 0
      ? clamp(Math.round((Math.max(0, Number(formation.morale) || 0) / formation.moraleMax) * 100), 0, 100)
      : prevReadiness);

  const routed = !formation.isTitan && formation.moraleMax > 0 && (Number(formation.morale) || 0) <= 0;
  let nextStatus = u.status || "ready";
  if (nextStrength <= 0) nextStatus = "lost";
  else if (routed || strRatio < 0.6 || moralePct < 50) nextStatus = "depleted";
  else if (strRatio < 0.9) nextStatus = "engaged";
  else if (nextStatus === "lost") nextStatus = "refit";

  const stateTag = nextStrength <= 0
    ? ", разбито"
    : routed
      ? ", бегство"
      : "";
  const stamp = `[Штаб Битв: состав ${nextStrength}/${maxStr}, дух ${moralePct}%${stateTag}]`;
  const cleanNote = String(u.note || "").replace(BHQ_STAMP_RE, "").trim();
  const nextNote = cleanNote ? `${cleanNote} ${stamp}` : stamp;

  return {
    ...u,
    strength: nextStrength,
    readiness: moralePct,
    morale: moralePct,
    status: nextStatus,
    note: nextNote
  };
}

/**
 * GM-действие: отправляет подразделения Штаба Кампании в ростер «Штаба Битв»
 * (обновляет существующие по `cm-unit-<id>`, добавляет новые, не дублирует).
 */
export async function syncCampaignUnitsToBattleHQ(units = [], modeDef = null, { openHQ = true } = {}) {
  if (!globalThis.game?.user?.isGM) {
    globalThis.ui?.notifications?.warn?.("Отправлять подразделения в Штаб Битв может только Мастер.");
    return { ok: false, added: 0, updated: 0, total: 0 };
  }
  const activeUnits = (Array.isArray(units) ? units : []).filter(u => u && Number(u.strength) > 0);
  if (!activeUnits.length) {
    globalThis.ui?.notifications?.warn?.("Нет боеспособных подразделений для отправки в Штаб Битв.");
    return { ok: false, added: 0, updated: 0, total: 0 };
  }

  const state = readBattleRosterSafe();
  if (state.loadFailed) {
    globalThis.ui?.notifications?.error?.("Штаб Битв: не удалось прочитать ростер — синхронизация отменена.");
    return { ok: false, added: 0, updated: 0, total: 0 };
  }

  const roster = [...state.list];
  let added = 0;
  let updated = 0;
  const synced = [];

  for (const unit of activeUnits) {
    const formation = campaignUnitToBattleFormation(unit, modeDef);
    let idx = roster.findIndex(f => formation.id && f.id === formation.id);
    if (idx < 0 && activeUnits.filter(u => norm(u.name) === norm(unit.name)).length === 1) {
      const legacy = roster.filter(f => !f.id && norm(f.name) === norm(unit.name) && f.side === formation.side);
      if (legacy.length === 1) idx = roster.indexOf(legacy[0]);
    }
    if (idx >= 0) {
      roster[idx] = { ...formation, id: roster[idx].id || formation.id };
      updated++;
    } else {
      roster.push(formation);
      added++;
    }
    synced.push(formation);
  }

  await globalThis.game.settings.set("warhammer-dbc", SETTING_KEY, roster);
  globalThis.ui?.notifications?.info?.(
    `Штаб Битв обновлён: добавлено ${added}, обновлено ${updated} формирований.`
  );
  if (openHQ && typeof globalThis.document !== "undefined") {
    const bhq = await import("../battle-hq.mjs");
    bhq.openBattleHQ?.("roster");
  }
  return { ok: true, added, updated, total: added + updated, formations: synced };
}

/**
 * GM-действие: забирает потери и боевой дух из «Штаба Битв» обратно в подразделения кампании.
 * Возвращает обновлённый массив `units` и сводку изменений для сохранения в `protectorateState`.
 */
export function pullBattleCasualtiesToCampaign(units = []) {
  if (globalThis.game?.user && !globalThis.game.user.isGM) {
    globalThis.ui?.notifications?.warn?.("Синхронизировать потери из Штаба Битв может только Мастер.");
    return { ok: false, updatedCount: 0, units: Array.isArray(units) ? units : [], reportLines: [] };
  }
  const srcUnits = Array.isArray(units) ? units : [];
  if (!srcUnits.length) {
    return { ok: false, updatedCount: 0, units: [], reportLines: [] };
  }

  const state = readBattleRosterSafe();
  if (state.loadFailed) {
    globalThis.ui?.notifications?.error?.("Штаб Битв: не удалось прочитать ростер формирований.");
    return { ok: false, updatedCount: 0, units: srcUnits, reportLines: [] };
  }

  const roster = state.list;
  const byId = new Map(roster.filter(f => f.id).map(f => [f.id, f]));
  let updatedCount = 0;
  const reportLines = [];

  const nextUnits = srcUnits.map(unit => {
    const cid = campaignFormationId(unit.id);
    const legacy = roster.filter(f => !f.id && norm(f.name) === norm(unit.name)
      && f.side === (unit.side === "enemy" ? "enemy" : "ally"));
    const match = (cid && byId.get(cid)) || (legacy.length === 1
      && srcUnits.filter(u => norm(u.name) === norm(unit.name)).length === 1 && legacy[0]);
    if (!match) return unit;

    const updated = syncBattleOutcomeToCampaignUnit(unit, match);
    updatedCount++;
    const deltaStr = updated.strength - (Number(unit.strength) || 0);
    const sign = deltaStr > 0 ? `+${deltaStr}` : `${deltaStr}`;
    reportLines.push(`${updated.name}: ${unit.strength} → ${updated.strength}/${updated.maxStrength} (${sign}), дух ${updated.readiness}%`);
    return updated;
  });

  return { ok: true, updatedCount, units: nextUnits, reportLines };
}
