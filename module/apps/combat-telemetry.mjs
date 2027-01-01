// module/apps/combat-telemetry.mjs
// Разбор сражения (Combat Telemetry): чистый движок учёта статистики, парсер карточек чата,
// world setting `combatTelemetryHistory` (до 8 боёв), Reliquary AppV2 и экспорт в Летопись сессии.

import { NS, esc } from "../helpers/html.mjs";
import { ensureStyle } from "../helpers/lazy-css.mjs";
import { chatMode, applyChatMode } from "../helpers/utils.mjs";
import { decorateCogFrame } from "../sheets/v2/cog-chrome.mjs";
import { readSessionRecap, appendRecapEntry, writeSessionRecap } from "./session-recap.mjs";

export const TELEMETRY_SETTING = "combatTelemetryHistory";
export const TELEMETRY_ACTIVE_SETTING = "combatTelemetryActive";
export const MAX_TELEMETRY_HISTORY = 8;
const MAX_HIGHLIGHTS = 24;
const ACTIVE_FLUSH_DEBOUNCE_MS = 3500;

const _api = globalThis.foundry?.applications?.api || {};
const BaseApp = (_api.ApplicationV2 && _api.HandlebarsApplicationMixin)
  ? _api.HandlebarsApplicationMixin(_api.ApplicationV2) : class {};

const IGNORED_ATTACKERS = new Set(["", "?", "система", "увечье", "огонь", "эффект", "среда", "мастер"]);
const _makeId = () => globalThis.foundry?.utils?.randomID?.(8) || `ct${Math.random().toString(36).slice(2, 10)}`;
const _cleanText = (v, max = 160) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const _normNameKey = (name) => _cleanText(name, 120).toLowerCase();

function _stripHtml(html) {
  return String(html || "")
    .replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ").replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<").replace(/&gt;/gi, ">").replace(/&quot;/gi, '"')
    .replace(/&#0?39;/gi, "'").replace(/&rarr;/gi, "→").replace(/\s+/g, " ").trim();
}

function _extractClassText(html, className) {
  const re = new RegExp(`<(?:div|span)[^>]*class="[^"]*${className}[^"]*"[^>]*>([\\s\\S]*?)<\\/(?:div|span)>`, "i");
  const m = String(html || "").match(re);
  return m ? _stripHtml(m[1]) : "";
}

function _emptyActorStats({ actorId = "", name = "Боец", type = "character", isPC = false } = {}) {
  return {
    actorId: String(actorId || ""), name: _cleanText(name, 120) || "Боец", type: String(type || "character"), isPC: Boolean(isPC),
    damageDealt: 0, damageTaken: 0, hitsLanded: 0, attacksMade: 0, dodgesSucceeded: 0, parriesSucceeded: 0,
    critsInflicted: 0, critsSuffered: 0, kills: 0, ammoSpent: 0, fateSpent: 0, maxSingleHit: 0, topWeapon: "", weaponDamage: {}
  };
}

/** Создаёт чистую пустую структуру боевой телеметрии. */
export function createEmptyTelemetry({ combatId = "", sceneName = "", startedAt = Date.now(), id = "" } = {}) {
  return {
    id: _cleanText(id, 40) || _cleanText(combatId, 40) || _makeId(),
    combatId: _cleanText(combatId, 40),
    sceneName: _cleanText(sceneName, 120) || "Поле боя",
    startedAt: Number.isFinite(Number(startedAt)) ? Number(startedAt) : Date.now(),
    endedAt: null, rounds: 1, eventsCount: 0, actors: {}, highlights: []
  };
}

function _cloneTelemetry(state) {
  const base = (state && typeof state === "object") ? state : createEmptyTelemetry();
  const actors = {};
  for (const [k, v] of Object.entries(base.actors || {})) {
    if (v && typeof v === "object") actors[k] = { ..._emptyActorStats(v), ...v, weaponDamage: { ...(v.weaponDamage || {}) } };
  }
  return {
    id: _cleanText(base.id, 40) || _makeId(), combatId: _cleanText(base.combatId, 40),
    sceneName: _cleanText(base.sceneName, 120) || "Поле боя",
    startedAt: Number(base.startedAt) || Date.now(), endedAt: base.endedAt != null ? Number(base.endedAt) : null,
    rounds: Math.max(1, Math.trunc(Number(base.rounds) || 1)),
    eventsCount: Math.max(0, Math.trunc(Number(base.eventsCount) || 0)),
    actors, highlights: Array.isArray(base.highlights) ? base.highlights.slice(-MAX_HIGHLIGHTS).map(h => ({ ...h })) : []
  };
}

function _resolveOrCreateActor(actors, { actorId = "", name = "", type = "", isPC = null } = {}) {
  const cleanId = _cleanText(actorId, 64);
  const cleanNm = _cleanText(name, 120);
  const nameKey = _normNameKey(cleanNm);
  if (!cleanId && (!nameKey || IGNORED_ATTACKERS.has(nameKey))) return null;

  let key = cleanId && actors[cleanId] ? cleanId : "";
  if (!key && nameKey) {
    for (const [k, rec] of Object.entries(actors)) if (_normNameKey(rec.name) === nameKey) { key = k; break; }
  }
  if (key && cleanId && key !== cleanId && !actors[cleanId] && !actors[key].actorId) {
    actors[cleanId] = { ...actors[key], actorId: cleanId };
    delete actors[key];
    key = cleanId;
  }
  if (!key) {
    key = cleanId || `name:${nameKey}`;
    actors[key] = _emptyActorStats({ actorId: cleanId, name: cleanNm || "Боец", type: type || "character", isPC: Boolean(isPC) });
  } else {
    const rec = actors[key];
    if (cleanNm && (!rec.name || rec.name === "Боец")) rec.name = cleanNm;
    if (type) rec.type = type;
    if (typeof isPC === "boolean") rec.isPC = isPC;
    if (cleanId && !rec.actorId) rec.actorId = cleanId;
  }
  return actors[key];
}

function _recomputeTopWeapon(rec) {
  let bestName = rec.topWeapon || "";
  let bestDmg = bestName ? (Number(rec.weaponDamage?.[bestName]) || 0) : -1;
  for (const [wName, dmg] of Object.entries(rec.weaponDamage || {})) {
    const val = Number(dmg) || 0;
    if (val > bestDmg) { bestDmg = val; bestName = wName; }
  }
  rec.topWeapon = bestName;
}

function _pushHighlight(next, text, kind = "info", round = null) {
  const clean = _cleanText(text, 200);
  if (!clean) return;
  next.highlights.push({ kind, round: Math.max(1, Math.trunc(Number(round ?? next.rounds) || 1)), text: clean, ts: Date.now() });
  if (next.highlights.length > MAX_HIGHLIGHTS) next.highlights = next.highlights.slice(-MAX_HIGHLIGHTS);
}

/** Чистая иммутабельная запись события (или массива событий) в телеметрию боя. */
export function recordTelemetryEvent(state, event) {
  if (Array.isArray(event)) return event.reduce((acc, ev) => recordTelemetryEvent(acc, ev), _cloneTelemetry(state));
  const next = _cloneTelemetry(state);
  if (!event || typeof event !== "object") return next;
  const kind = String(event.type || event.kind || "").trim().toLowerCase();
  if (!kind) return next;
  if (Number.isFinite(Number(event.round)) && Number(event.round) > next.rounds) next.rounds = Math.trunc(Number(event.round));
  if (kind === "round") return next;

  if (kind === "participant") {
    _resolveOrCreateActor(next.actors, { actorId: event.actorId, name: event.name || event.actorName, type: event.actorType || "character", isPC: typeof event.isPC === "boolean" ? event.isPC : null });
    return next;
  }

  next.eventsCount += 1;
  if (kind === "attack") {
    const rec = _resolveOrCreateActor(next.actors, { actorId: event.actorId, name: event.actorName || event.name, type: event.actorType, isPC: typeof event.isPC === "boolean" ? event.isPC : null });
    if (rec) {
      rec.attacksMade += 1;
      rec.hitsLanded += Math.max(0, Math.trunc(Number(event.hits ?? (event.hit ? 1 : 0)) || 0));
      rec.ammoSpent += Math.max(0, Math.trunc(Number(event.ammoSpent) || 0));
      const wName = _cleanText(event.weaponName, 90);
      if (wName && !rec.topWeapon) rec.topWeapon = wName;
    }
    return next;
  }

  if (kind === "damage") {
    const dmg = Math.max(0, Math.trunc(Number(event.damage ?? event.netDamage) || 0));
    const wName = _cleanText(event.weaponName, 90);
    const isCrit = Boolean(event.isCrit), isKill = Boolean(event.isKill);
    const atk = _resolveOrCreateActor(next.actors, { actorId: event.attackerId, name: event.attackerName, type: event.attackerType, isPC: typeof event.attackerIsPC === "boolean" ? event.attackerIsPC : null });
    const tgt = _resolveOrCreateActor(next.actors, { actorId: event.targetId, name: event.targetName, type: event.targetType, isPC: typeof event.targetIsPC === "boolean" ? event.targetIsPC : null });
    if (atk) {
      atk.damageDealt += dmg;
      if (dmg > atk.maxSingleHit) atk.maxSingleHit = dmg;
      if (wName) { atk.weaponDamage[wName] = (Number(atk.weaponDamage[wName]) || 0) + dmg; _recomputeTopWeapon(atk); }
      if (isCrit) atk.critsInflicted += 1;
      if (isKill) atk.kills += 1;
    }
    if (tgt) { tgt.damageTaken += dmg; if (isCrit) tgt.critsSuffered += 1; }
    const aLbl = atk?.name || _cleanText(event.attackerName, 80) || "Эффект";
    const tLbl = tgt?.name || _cleanText(event.targetName, 80) || "Цель";
    if (isKill) _pushHighlight(next, `${aLbl} сразил ${tLbl}${wName ? ` (${wName})` : ""} — ${dmg} урона!`, "kill", event.round);
    else if (isCrit) _pushHighlight(next, `Крит: ${aLbl} → ${tLbl} (${dmg} урона${wName ? `, ${wName}` : ""})`, "crit", event.round);
    else if (dmg >= 15) _pushHighlight(next, `Мощный удар: ${aLbl} → ${tLbl} (${dmg} урона)`, "hit", event.round);
    return next;
  }

  if (kind === "dodge" || kind === "parry") {
    const rec = _resolveOrCreateActor(next.actors, { actorId: event.actorId, name: event.actorName || event.name, isPC: typeof event.isPC === "boolean" ? event.isPC : null });
    if (rec && event.success) {
      const inc = Math.max(1, Math.trunc(Number(event.count) || 1));
      if (kind === "dodge") rec.dodgesSucceeded += inc; else rec.parriesSucceeded += inc;
    }
    return next;
  }

  if (kind === "crit") {
    const tgt = _resolveOrCreateActor(next.actors, { actorId: event.targetId, name: event.targetName || event.name });
    const atk = _resolveOrCreateActor(next.actors, { actorId: event.attackerId, name: event.attackerName });
    if (tgt) tgt.critsSuffered += 1;
    if (atk) { atk.critsInflicted += 1; if (event.isKill) atk.kills += 1; }
    _pushHighlight(next, `Критический эффект по ${tgt?.name || "цели"}`, "crit", event.round);
    return next;
  }

  if (kind === "kill") {
    const atk = _resolveOrCreateActor(next.actors, { actorId: event.attackerId, name: event.attackerName || event.name });
    if (atk) atk.kills += 1;
    _pushHighlight(next, `${atk?.name || "Боец"} поверг ${event.targetName || "противника"}`, "kill", event.round);
    return next;
  }

  if (kind === "fate") {
    const rec = _resolveOrCreateActor(next.actors, { actorId: event.actorId, name: event.actorName || event.name, isPC: typeof event.isPC === "boolean" ? event.isPC : null });
    if (rec) {
      rec.fateSpent += Math.max(1, Math.trunc(Number(event.amount) || 1));
      _pushHighlight(next, `${rec.name} тратит Очко Судьбы / Бесчестия / Боли`, "fate", event.round);
    }
  }
  return next;
}

/** Чистый парсер ChatMessage Warhammer DBC в событие телеметрии (100% Node-testable). */
export function parseChatMessageForTelemetry(message) {
  if (!message || typeof message !== "object") return null;
  const whFlags = message.flags?.[NS] || {};
  if (whFlags.combatTelemetryPost || whFlags.sessionRecapPost) return null;

  const content = String(message.content || "");
  if (!content.trim()) return null;
  const header = _extractClassText(content, "roll-header");
  const outcome = _extractClassText(content, "roll-outcome");
  const plain = _stripHtml(content);
  const speakerActorId = _cleanText(message.speaker?.actor || "", 64);
  const speakerAlias = _cleanText(message.speaker?.alias || "", 120);

  // 1) Применённый урон («Урон → Имя»)
  const dmgHeaderMatch = header.match(/Урон\s*(?:→|->)\s*(.+)$/);
  if (whFlags.damageHandled || dmgHeaderMatch) {
    const metaMatch = content.match(/Источник:\s*<b>([\s\S]*?)<\/b>(?:\s*\(([^)<]+)\))?/i);
    const badMatch = content.match(/class="[^"]*roll-hit-dmg-bad[^"]*"[^>]*>\s*(\d+)/i);
    const critBlock = _extractClassText(content, "dmg-critical-block");
    const graceSaved = /отклонён\s+Милостью\s+Императора/i.test(plain);
    const netDmg = badMatch ? parseInt(badMatch[1], 10) : 0;
    return {
      type: "damage",
      attackerName: _stripHtml(metaMatch?.[1] || ""),
      targetName: _cleanText(dmgHeaderMatch?.[1] || "", 120),
      weaponName: _stripHtml(metaMatch?.[2] || ""),
      damage: Math.max(0, Number.isFinite(netDmg) ? netDmg : 0),
      isCrit: !graceSaved && Boolean(critBlock || /Критический\s+урон|Экстремальный\s+критический\s+эффект/i.test(plain)),
      isKill: !graceSaved && Boolean(whFlags.fatal || /мёртв|погиб|убит|повержен|обезглавлен|разрывает\s+на\s+части|уничтожен/i.test(critBlock))
    };
  }

  // 2) Карточка атаки (flags["warhammer-dbc"].attack)
  if (whFlags.attack && typeof whFlags.attack === "object") {
    const atk = whFlags.attack;
    const hitBtns = content.match(/class="[^"]*wh-apply-dmg-btn(?![^"]*wh-deflagrate-btn)/gi) || [];
    const hitCountText = outcome.match(/(\d+)\s+попадан/i);
    const isHit = Boolean(atk.hit) || (/roll-success/i.test(content) && !/roll-failure/i.test(outcome));
    const hits = hitBtns.length > 0 ? hitBtns.length : (hitCountText ? parseInt(hitCountText[1], 10) : (isHit ? 1 : 0));
    const ammoMatch = content.match(/израсходовано:\s*(\d+)/i);
    const btnAtk = content.match(/data-attacker="([^"]+)"/i);
    return {
      type: "attack",
      actorId: _cleanText(atk.actorId || speakerActorId, 64),
      actorName: speakerAlias || _stripHtml(btnAtk?.[1] || "") || "Боец",
      weaponName: _cleanText(atk.weaponName || header, 90),
      hit: isHit,
      hits: isHit ? Math.max(1, hits) : 0,
      ammoSpent: ammoMatch ? Math.max(0, parseInt(ammoMatch[1], 10) || 0) : 0
    };
  }

  // 3) Уклонение / Парирование
  const dodgeMatch = header.match(/Уклонение\s*[—–-]\s*(.+)$/);
  if (dodgeMatch) {
    return { type: "dodge", actorId: speakerActorId, actorName: _cleanText(dodgeMatch[1], 120) || speakerAlias, success: /class="[^"]*roll-success/i.test(content) && !/Уклонение\s+провалено/i.test(outcome) };
  }
  const parryMatch = header.match(/Парирование\s*[—–-]\s*(.+)$/);
  if (parryMatch) {
    return { type: "parry", actorId: speakerActorId, actorName: _cleanText(parryMatch[1], 120) || speakerAlias, success: /class="[^"]*roll-success/i.test(content) && !/Парирование\s+провалено|нельзя\s+парировать/i.test(outcome) };
  }

  // 4) Трата Судьбы / Бесчестия / Боли
  const isFateText = /Очк[оа]\s+Судьбы|Очк[оа]\s+Бесчест|Очк[оа]\s+Боли|Сжечь\s+Очко|Переброс\s+за\s+Судьб/i.test(plain);
  const isPureRestore = /восстановлен/i.test(header || plain) && !/потрач|сжиг|переброс|усилен|−|-/i.test(plain);
  if (whFlags.fateSpend || (isFateText && !isPureRestore)) {
    return { type: "fate", actorId: speakerActorId, actorName: speakerAlias || _cleanText(header.split(/[—–-]/).pop(), 120) || "Боец", amount: Math.max(1, Math.trunc(Number(whFlags.fateSpend?.amount) || 1)) };
  }

  // 5) Самостоятельный крит
  if (/dmg-critical-block/i.test(content) || /Критический\s+эффект|Критический\s+урон/i.test(header)) {
    return { type: "crit", targetName: _cleanText(header.split(/[—–→-]/).pop(), 120) || speakerAlias || "Цель", isKill: /мёртв|погиб|убит|повержен/i.test(plain) };
  }
  return null;
}

function _formatDuration(ms) {
  const sec = Math.max(0, Math.round((Number(ms) || 0) / 1000));
  if (sec < 60) return "< 1 мин";
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min} мин`;
  const h = Math.floor(min / 60), rem = min % 60;
  return rem > 0 ? `${h} ч ${rem} мин` : `${h} ч`;
}

/** Строит сводку, лидерборды, номинации и лаконичный recapText для чата/летописи. */
export function buildCombatTelemetrySummary(state) {
  const st = _cloneTelemetry(state);
  const all = Object.values(st.actors);
  let totalDamage = 0, totalAttacks = 0, totalHits = 0, totalEvades = 0, totalCrits = 0, totalKills = 0, totalAmmoSpent = 0, totalFateSpent = 0;
  for (const a of all) {
    totalDamage += a.damageDealt; totalAttacks += a.attacksMade; totalHits += a.hitsLanded;
    totalEvades += a.dodgesSucceeded + a.parriesSucceeded; totalCrits += a.critsInflicted;
    totalKills += a.kills; totalAmmoSpent += a.ammoSpent; totalFateSpent += a.fateSpent;
  }

  const maxDealt = Math.max(1, ...all.map(a => a.damageDealt));
  const enriched = all.map(a => ({
    ...a,
    totalEvades: a.dodgesSucceeded + a.parriesSucceeded,
    hitRatePct: a.attacksMade > 0 ? Math.min(100, Math.round((a.hitsLanded / a.attacksMade) * 100)) : 0,
    dmgBarPct: a.damageDealt > 0 ? Math.max(4, Math.round((a.damageDealt / maxDealt) * 100)) : 0
  }));

  const byDamageDealt = [...enriched].sort((a, b) => (b.damageDealt - a.damageDealt) || (b.hitsLanded - a.hitsLanded) || (b.kills - a.kills) || a.name.localeCompare(b.name));
  const byDamageTaken = [...enriched].sort((a, b) => (b.damageTaken - a.damageTaken) || (b.critsSuffered - a.critsSuffered) || a.name.localeCompare(b.name));
  const byEvaded = [...enriched].sort((a, b) => (b.totalEvades - a.totalEvades) || (b.parriesSucceeded - a.parriesSucceeded) || a.name.localeCompare(b.name));
  const byDeadliest = [...enriched].sort((a, b) => (b.critsInflicted - a.critsInflicted) || (b.maxSingleHit - a.maxSingleHit) || (b.kills - a.kills) || a.name.localeCompare(b.name));

  const mvpDamage = byDamageDealt[0]?.damageDealt > 0 ? byDamageDealt[0] : null;
  const tank = byDamageTaken[0]?.damageTaken > 0 ? byDamageTaken[0] : null;
  const untouchable = byEvaded[0]?.totalEvades > 0 ? byEvaded[0] : null;
  const deadliestCrit = (byDeadliest[0]?.critsInflicted > 0 || byDeadliest[0]?.maxSingleHit > 0) ? byDeadliest[0] : null;

  const durationMs = Math.max(0, (st.endedAt ?? Date.now()) - st.startedAt);
  const hitRatePct = totalAttacks > 0 ? Math.min(100, Math.round((totalHits / totalAttacks) * 100)) : 0;
  const bits = [`Бой «${st.sceneName}» (${st.rounds} р.)`, `Урон: ${totalDamage}`];
  if (mvpDamage) bits.push(`MVP: ${mvpDamage.name} (${mvpDamage.damageDealt}${mvpDamage.topWeapon ? `, ${mvpDamage.topWeapon}` : ""})`);
  if (tank) bits.push(`Танк: ${tank.name} (${tank.damageTaken} прин.)`);
  if (untouchable) bits.push(`Защита: ${untouchable.name} (${untouchable.totalEvades} отб.)`);
  if (totalCrits > 0) bits.push(`Критов: ${totalCrits}`);
  if (totalKills > 0) bits.push(`Фрагов: ${totalKills}`);
  if (totalAmmoSpent > 0) bits.push(`Патронов: ${totalAmmoSpent}`);
  if (totalFateSpent > 0) bits.push(`Судьба: ${totalFateSpent}`);

  return {
    id: st.id, sceneName: st.sceneName, startedAt: st.startedAt, endedAt: st.endedAt, isLive: st.endedAt == null,
    totalRounds: st.rounds, eventsCount: st.eventsCount, totalDamage, totalAttacks, totalHits, hitRatePct,
    totalEvades, totalCrits, totalKills, totalAmmoSpent, totalFateSpent, durationMs, durationLabel: _formatDuration(durationMs),
    mvpDamage, tank, untouchable, deadliestCrit, rows: byDamageDealt, byDamageDealt, byDamageTaken, byEvaded,
    highlights: st.highlights, recapText: bits.join(" · ")
  };
}

// ── Хранилище (world setting) и хуки ────────────────────────────────────────

let _hooksRegistered = false, _writeQueue = Promise.resolve(), _telemetryApp = null;
let _liveActive = null, _activeDirty = false, _activeFlushTimer = null;

const _isActiveGM = () => Boolean(globalThis.game?.user?.isGM && (!globalThis.game.users?.activeGM || globalThis.game.user === globalThis.game.users.activeGM));
const _hasActiveSetting = () => Boolean(globalThis.game?.settings?.settings?.has?.(`${NS}.${TELEMETRY_ACTIVE_SETTING}`));
const _clearFlushTimer = () => { if (_activeFlushTimer) { clearTimeout(_activeFlushTimer); _activeFlushTimer = null; } };

function _normalizeStore(raw) {
  if (!raw || typeof raw !== "object") return { active: null, history: [] };
  return {
    active: raw.active && typeof raw.active === "object" ? _cloneTelemetry(raw.active) : null,
    history: Array.isArray(raw.history) ? raw.history.filter(r => r && typeof r === "object").slice(-MAX_TELEMETRY_HISTORY).map(_cloneTelemetry) : []
  };
}

export function readTelemetryStore() {
  try {
    const hist = _normalizeStore(globalThis.game?.settings?.get?.(NS, TELEMETRY_SETTING));
    if (_liveActive && _isActiveGM()) return { active: _cloneTelemetry(_liveActive), history: hist.history };
    const a = _hasActiveSetting() ? globalThis.game?.settings?.get?.(NS, TELEMETRY_ACTIVE_SETTING) : null;
    return { active: (a && typeof a === "object") ? _cloneTelemetry(a) : hist.active, history: hist.history };
  } catch { return { active: null, history: [] }; }
}

async function _persistBoth(norm) {
  if (_hasActiveSetting()) {
    await globalThis.game.settings.set(NS, TELEMETRY_ACTIVE_SETTING, norm.active);
    await globalThis.game.settings.set(NS, TELEMETRY_SETTING, { active: null, history: norm.history });
  } else {
    await globalThis.game.settings.set(NS, TELEMETRY_SETTING, norm);
  }
  return norm;
}

export function writeTelemetryStore(nextStore) {
  if (!globalThis.game?.user?.isGM) return Promise.resolve(readTelemetryStore());
  const norm = _normalizeStore(nextStore);
  _liveActive = norm.active ? _cloneTelemetry(norm.active) : null;
  _activeDirty = false; _clearFlushTimer();
  const op = () => _persistBoth(norm);
  _writeQueue = _writeQueue.then(op, op);
  return _writeQueue;
}

export function flushLiveTelemetry() {
  if (!_isActiveGM() || !_activeDirty) return _writeQueue;
  _activeDirty = false; _clearFlushTimer();
  const snap = _liveActive ? _cloneTelemetry(_liveActive) : null;
  const op = async () => {
    if (_hasActiveSetting()) await globalThis.game.settings.set(NS, TELEMETRY_ACTIVE_SETTING, snap);
    else await globalThis.game.settings.set(NS, TELEMETRY_SETTING, { ..._normalizeStore(globalThis.game?.settings?.get?.(NS, TELEMETRY_SETTING)), active: snap });
    return snap;
  };
  _writeQueue = _writeQueue.then(op, op);
  return _writeQueue;
}

function _scheduleActiveFlush(immediate = false) {
  if (!_isActiveGM()) return;
  _activeDirty = true;
  if (_telemetryApp?.rendered) _telemetryApp.render();
  if (immediate) return void flushLiveTelemetry();
  if (_activeFlushTimer) return;
  _activeFlushTimer = setTimeout(() => { _activeFlushTimer = null; flushLiveTelemetry(); }, ACTIVE_FLUSH_DEBOUNCE_MS);
  _activeFlushTimer?.unref?.();
}

function _hasCombatDelta(active, combat) {
  if (!active || (combat?.id && active.combatId !== combat.id)) return true;
  if (Number.isFinite(Number(combat?.round)) && Number(combat.round) > active.rounds) return true;
  return [...(combat?.combatants || [])].some(cb => cb?.actor?.id && !active.actors?.[cb.actor.id]);
}

function _mutateTelemetryStore(mutator) {
  if (!_isActiveGM()) return Promise.resolve(null);
  const op = async () => {
    const cur = readTelemetryStore(), next = mutator(cur);
    if (!next) return cur;
    const norm = _normalizeStore(next);
    _liveActive = norm.active ? _cloneTelemetry(norm.active) : null;
    _activeDirty = false; _clearFlushTimer();
    return _persistBoth(norm);
  };
  _writeQueue = _writeQueue.then(op, op);
  return _writeQueue;
}

function _seedCombatantsIntoState(state, combat) {
  let next = state;
  for (const cb of (combat?.combatants ? [...combat.combatants] : [])) {
    if (!cb?.actor) continue;
    next = recordTelemetryEvent(next, { type: "participant", actorId: cb.actor.id || "", name: cb.name || cb.actor.name || "Боец", actorType: cb.actor.type || "character", isPC: Boolean(cb.actor.hasPlayerOwner) });
  }
  const r = Number(combat?.round);
  return Number.isFinite(r) && r > next.rounds ? recordTelemetryEvent(next, { type: "round", round: r }) : next;
}

function _ensureActiveForCombat(store, combat) {
  if (store.active && (!combat?.id || !store.active.combatId || store.active.combatId === combat.id)) return store.active;
  const sceneName = combat?.scene?.name || globalThis.canvas?.scene?.name || "Поле боя";
  return _seedCombatantsIntoState(createEmptyTelemetry({ combatId: combat?.id || "", sceneName }), combat);
}

/** Публикует сводку Разбора сражения в игровой чат. */
export async function postTelemetryToChat(report) {
  if (!report || typeof globalThis.ChatMessage?.create !== "function") return null;
  const s = buildCombatTelemetrySummary(report);
  const topRows = s.byDamageDealt.slice(0, 5).map(r => `<div class="roll-hit-line"><span class="roll-hit-idx">${esc(r.name)}${r.topWeapon ? ` <small>(${esc(r.topWeapon)})</small>` : ""}</span><span class="roll-hit-dmg">${r.damageDealt}</span><span class="roll-hit-loc">Прин.: ${r.damageTaken} · Укл/Пар: ${r.totalEvades} · Крит: ${r.critsInflicted}</span></div>`).join("");
  const awards = [
    s.mvpDamage ? `<b>MVP (урон):</b> ${esc(s.mvpDamage.name)} (${s.mvpDamage.damageDealt})` : "",
    s.tank ? `<b>Танк:</b> ${esc(s.tank.name)} (${s.tank.damageTaken})` : "",
    s.untouchable ? `<b>Неуловимый:</b> ${esc(s.untouchable.name)} (${s.untouchable.totalEvades})` : ""
  ].filter(Boolean).join(" · ");

  const content = `<div class="wh-roll-result wh-telemetry-chat-card">
    <div class="roll-header">📊 Разбор сражения — ${esc(s.sceneName)}</div>
    <div class="roll-threshold">Раундов: <b>${s.totalRounds}</b> · Урон: <b>${s.totalDamage}</b> · Точность: <b>${s.hitRatePct}%</b> · Критов: <b>${s.totalCrits}</b> · Фрагов: <b>${s.totalKills}</b></div>
    ${awards ? `<div class="roll-threshold">${awards}</div>` : ""}
    ${topRows ? `<div class="roll-damage-section"><div class="roll-section-head">Лидеры сражения</div>${topRows}</div>` : ""}
    <div class="roll-apply-dmg-section"><button type="button" class="wh-open-telemetry-btn" data-telemetry-id="${esc(s.id)}">📊 Открыть полный Разбор сражения</button></div>
  </div>`;
  const mode = typeof globalThis.game !== "undefined" ? chatMode() : "public";
  return await globalThis.ChatMessage.create(applyChatMode({
    speaker: { alias: "Когитатор телеметрии" },
    flags: { [NS]: { combatTelemetryPost: true, telemetryReportId: s.id } },
    content
  }, mode));
}

/** Экспортирует итоги боя в «Хронику сессии» (`session-recap.mjs`). */
export async function exportTelemetryToRecap(report) {
  if (!report) return null;
  if (globalThis.game?.user && !globalThis.game.user.isGM) {
    globalThis.ui?.notifications?.warn?.("Добавлять разбор боя в летопись сессии может только Мастер.");
    return null;
  }
  const s = buildCombatTelemetrySummary(report);
  const next = appendRecapEntry(readSessionRecap(), {
    category: "combat", title: `Разбор сражения: ${s.sceneName}`, detail: s.recapText,
    actorName: s.mvpDamage?.name || "", ts: s.endedAt || Date.now()
  });
  await writeSessionRecap(next);
  globalThis.ui?.notifications?.info?.(`Разбор боя «${s.sceneName}» добавлен в Летопись сессии.`);
  return next;
}

/** Идемпотентная регистрация world setting и хуков авто-сбора телеметрии боя. */
export function registerCombatTelemetry() {
  const registerSetting = () => {
    const g = globalThis.game;
    if (!g?.settings?.register || g.settings.settings?.has?.("warhammer-dbc.combatTelemetryHistory")) return;
    const onChange = () => { if (_telemetryApp?.rendered) _telemetryApp.render(); };
    g.settings.register("warhammer-dbc", "combatTelemetryHistory", { name: "История боевой телеметрии", hint: "Последние 8 отчётов Разбора сражения.", scope: "world", config: false, type: Object, default: { active: null, history: [] }, onChange });
    if (!g.settings.settings?.has?.("warhammer-dbc.combatTelemetryActive")) {
      g.settings.register("warhammer-dbc", "combatTelemetryActive", { name: "Активный бой телеметрии", hint: "Компактный снимок текущего сражения.", scope: "world", config: false, type: Object, default: null, onChange });
    }
  };
  if (globalThis.game?.settings) registerSetting();
  if (_hooksRegistered) return;
  const H = globalThis.Hooks;
  if (!H?.on) return;
  _hooksRegistered = true;
  H.once?.("init", registerSetting);

  H.on("updateCombat", (combat) => {
    if (!_isActiveGM() || !combat?.started) return;
    const base = _liveActive || readTelemetryStore().active;
    if (!_hasCombatDelta(base, combat)) return;
    _liveActive = _seedCombatantsIntoState(_ensureActiveForCombat({ active: base }, combat), combat);
    _scheduleActiveFlush(false);
  });
  H.on("createChatMessage", (message) => {
    const combat = globalThis.game?.combat;
    if (!_isActiveGM() || !combat?.started) return;
    const ev = parseChatMessageForTelemetry(message);
    if (!ev) return;
    const base = _ensureActiveForCombat({ active: _liveActive || readTelemetryStore().active }, combat);
    _liveActive = recordTelemetryEvent(base, { ...ev, round: combat.round || base.rounds });
    _scheduleActiveFlush(false);
  });
  H.on("deleteCombat", (combat) => {
    if (!_isActiveGM()) return;
    let finalized = null;
    _mutateTelemetryStore((store) => {
      const active = store.active;
      if (!active || (combat?.id && active.combatId && active.combatId !== combat.id)) return null;
      finalized = { ...active, endedAt: Date.now(), rounds: Math.max(active.rounds, Number(combat?.round) || 1) };
      const history = [...store.history.filter(h => h.id !== finalized.id), finalized].slice(-MAX_TELEMETRY_HISTORY);
      return { active: null, history };
    }).then(() => {
      if (!finalized || typeof globalThis.ChatMessage?.create !== "function") return;
      const s = buildCombatTelemetrySummary(finalized);
      return globalThis.ChatMessage.create(applyChatMode({
        speaker: { alias: "Когитатор телеметрии" },
        flags: { [NS]: { combatTelemetryPost: true, telemetryReportId: finalized.id } },
        content: `<div class="wh-roll-result wh-telemetry-chat-card"><div class="roll-header">📊 Бой завершён — ${esc(s.sceneName)}</div><div class="roll-threshold">${esc(s.recapText)}</div><div class="roll-apply-dmg-section"><button type="button" class="wh-open-telemetry-btn" data-telemetry-id="${esc(finalized.id)}">📊 Бой завершён — Открыть Разбор сражения</button></div></div>`
      }, chatMode()));
    }).catch(err => console.warn("warhammer-dbc | telemetry finish banner:", err));
  });
  H.on("renderChatMessageHTML", (_message, html) => {
    const root = typeof html?.querySelectorAll === "function" ? html : html?.[0];
    root?.querySelectorAll(".wh-open-telemetry-btn").forEach(btn => {
      if (btn.dataset.whCtBound === "1") return;
      btn.dataset.whCtBound = "1";
      btn.addEventListener("click", (ev) => {
        ev.preventDefault(); ev.stopPropagation();
        openCombatTelemetry(btn.dataset.telemetryId || "");
      });
    });
  });
}

// ── Reliquary AppV2: CombatTelemetryApp ─────────────────────────────────────

export class CombatTelemetryApp extends BaseApp {
  static DEFAULT_OPTIONS = {
    id: "wh-combat-telemetry",
    classes: ["warhammer-dbc", "wh-cog", "wh-holo", "wh-combat-telemetry"],
    window: { title: "Разбор сражения — Боевая телеметрия", resizable: true, icon: "fa-solid fa-chart-column" },
    position: { width: 860, height: 680 }
  };

  static PARTS = { main: { template: "systems/warhammer-dbc/templates/apps/combat-telemetry.hbs" } };

  constructor(opts = {}) {
    super(opts);
    this._reportId = String(opts.reportId || "");
    this._busy = false;
    this._abort = null;
  }

  _collectReports() {
    const store = readTelemetryStore();
    return [...(store.active ? [{ report: store.active, isLive: true }] : []), ...[...store.history].reverse().map(report => ({ report, isLive: false }))];
  }

  _pickReport(entries) {
    if (!entries.length) return null;
    return (this._reportId && entries.find(e => e.report.id === this._reportId)?.report) || entries[0].report;
  }

  async _prepareContext() {
    await ensureStyle("combat-telemetry");
    const entries = this._collectReports();
    const selected = this._pickReport(entries);
    if (selected) this._reportId = selected.id;
    const options = entries.map(({ report, isLive }) => {
      const d = new Date(report.endedAt || report.startedAt || Date.now());
      const hhmm = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
      return { id: report.id, label: `${isLive ? "● [Идёт бой] " : `[${hhmm}] `}${report.sceneName} (${report.rounds} р.)`, selected: selected?.id === report.id };
    });
    const summary = selected ? buildCombatTelemetrySummary(selected) : null;
    return { isGM: Boolean(globalThis.game?.user?.isGM), hasReport: Boolean(summary), options, summary };
  }

  _onRender(context, options) {
    super._onRender(context, options);
    decorateCogFrame(this.element);
    const el = this.element;
    if (!el) return;
    this._abort?.abort();
    this._abort = typeof AbortController === "function" ? new AbortController() : null;
    const sig = this._abort ? { signal: this._abort.signal } : undefined;
    el.querySelector("[data-ct-select]")?.addEventListener("change", (ev) => { this._reportId = ev.currentTarget.value || ""; this.render(); }, sig);
    el.querySelector('[data-ct-act="refresh"]')?.addEventListener("click", () => this.render(), sig);

    const run = async (fn) => {
      if (this._busy) return;
      this._busy = true;
      try { await fn(); }
      catch (err) { console.error("warhammer-dbc | CombatTelemetryApp:", err); globalThis.ui?.notifications?.error?.(`Разбор боя: ${err?.message || "ошибка"}`); }
      finally { this._busy = false; }
    };
    const current = () => this._pickReport(this._collectReports());

    el.querySelector('[data-ct-act="post-chat"]')?.addEventListener("click", () => run(() => { const r = current(); return r && postTelemetryToChat(r); }), sig);
    el.querySelector('[data-ct-act="export-recap"]')?.addEventListener("click", () => run(() => { const r = current(); return r && exportTelemetryToRecap(r); }), sig);
    el.querySelector('[data-ct-act="snapshot"]')?.addEventListener("click", () => run(async () => {
      if (!globalThis.game?.user?.isGM) return;
      const store = readTelemetryStore();
      if (!store.active) return;
      const copy = { ..._cloneTelemetry(store.active), id: _makeId(), endedAt: Date.now() };
      await writeTelemetryStore({ ...store, history: [...store.history, copy].slice(-MAX_TELEMETRY_HISTORY) });
      this._reportId = copy.id;
      this.render();
    }), sig);
  }

  _onClose(options) {
    this._abort?.abort();
    this._abort = null;
    return super._onClose?.(options);
  }
}

export function openCombatTelemetry(reportId = "") {
  void ensureStyle("combat-telemetry");
  if (_activeDirty) void flushLiveTelemetry();
  if (!_telemetryApp) _telemetryApp = new CombatTelemetryApp({ reportId });
  if (reportId) _telemetryApp._reportId = String(reportId);
  _telemetryApp.render?.({ force: true });
  return _telemetryApp;
}
