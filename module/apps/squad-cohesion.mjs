// module/apps/squad-cohesion.mjs
// ═════════════════════════════════════════════════════════════════════════════
//  ОТРЯДНЫЙ РЕЖИМ И КОГЕЗИЯ (Warhammer DBC · L4 · ApplicationV2 Reliquary).
//  Хранилище world-настройки `squadModeState`, GM-релей `squadModeAction`,
//  синхронизация ActiveEffect (Отряд ↔ Соло) и окно тактического трекера.
// ═════════════════════════════════════════════════════════════════════════════

import {
  SQUAD_FACTIONS, SQUAD_FACTION_LIST, SQUAD_ABILITY_KINDS,
  COHESION_TRIGGERS, COHESION_TRIGGER_BY_ID,
  getSquadAbility, getAbilitiesForFaction, formatAeChangeChip,
  computeMaxCohesion, createDefaultSquadState, normalizeSquadState,
  buildSquadAbilityActiveEffect, buildSoloPassiveActiveEffect,
  getActorSquadModeSummary
} from "../constants/squad-mode.mjs";
import { CONDITIONS_DEF } from "../constants/conditions.mjs";
import { NS, esc } from "../helpers/html.mjs";
import { applyChatMode, chatMode, getSystemSetting } from "../helpers/utils.mjs";
import { resolveActor } from "../helpers/actor-resolve.mjs";
import { registerGmRequestHandler, sendGmRequest, isPlainObject, hasOwnerPerm } from "../helpers/socket-auth.mjs";
import { decorateCogFrame } from "../sheets/v2/cog-chrome.mjs";
import { ensureStyle } from "../helpers/lazy-css.mjs";

export const SQUAD_MODE_SETTING = "squadModeState";
export const SQUAD_GM_ACTION = "squadModeAction";

const _api = globalThis.foundry?.applications?.api || {};
const BaseApp = (_api.ApplicationV2 && _api.HandlebarsApplicationMixin)
  ? _api.HandlebarsApplicationMixin(_api.ApplicationV2)
  : class {};

let _appInstance = null;
let _registered = false;
let _writeQueue = Promise.resolve();

const _enqueueWrite = (task) => {
  const run = _writeQueue.then(task, task);
  _writeQueue = run.then(() => undefined, () => undefined);
  return run;
};

const _isGm = (user = globalThis.game?.user) => Boolean(user?.isGM);
const _warn = (msg) => globalThis.ui?.notifications?.warn?.(msg);
const _resolveSquadActor = (actorId) => {
  const id = String(actorId || "").trim();
  return id ? resolveActor({ id }) : null;
};

function _listWorldCharacters() {
  const col = globalThis.game?.actors;
  if (!col) return [];
  const all = Array.isArray(col) ? col : (Array.isArray(col.contents) ? col.contents : [...(col.values?.() ?? [])]);
  return all
    .filter(a => a && (!a.type || a.type === "character"))
    .sort((a, b) => String(a.name || "").localeCompare(String(b.name || ""), "ru"));
}

function _iterEffects(actor) {
  const ef = actor?.effects;
  if (!ef) return [];
  if (Array.isArray(ef)) return ef;
  if (Array.isArray(ef.contents)) return ef.contents;
  return typeof ef[Symbol.iterator] === "function" ? [...ef] : [];
}

function _ownsActor(actor, user = globalThis.game?.user) {
  if (!actor || !user) return false;
  if (user.isGM || hasOwnerPerm(actor, user)) return true;
  return Boolean(user === globalThis.game?.user && actor.isOwner);
}

function _isLeaderOwner(state, user = globalThis.game?.user) {
  if (!user) return false;
  if (user.isGM) return true;
  const leader = state?.leaderId ? _resolveSquadActor(state.leaderId) : null;
  return Boolean(leader && _ownsActor(leader, user));
}

function _canActivateForUser(state, user = globalThis.game?.user) {
  if (!user) return false;
  if (user.isGM || _isLeaderOwner(state, user)) return true;
  return (state?.members || []).some(m => m.mode === "squad" && _ownsActor(_resolveSquadActor(m.actorId), user));
}

function _appendLog(log, entry) {
  const row = {
    ts: Date.now(),
    delta: Math.trunc(Number(entry?.delta) || 0),
    after: Math.trunc(Number(entry?.after) || 0),
    reason: String(entry?.reason || "").slice(0, 120),
    actorName: String(entry?.actorName || "").slice(0, 80)
  };
  return [row, ...(Array.isArray(log) ? log : [])].slice(0, 12);
}

async function _postSquadChat({ title, subtitle = "", rows = [], color = "#c8a24a", icon = "fa-shield-halved", actor = null }) {
  if (typeof globalThis.ChatMessage?.create !== "function") return null;
  const safeColor = /^#[0-9a-fA-F]{3,8}$/.test(String(color || "").trim()) ? String(color).trim() : "#c8a24a";
  const safeIcon = /^fa-[a-z0-9-]+$/i.test(String(icon || "").trim()) ? String(icon).trim() : "fa-shield-halved";
  const speaker = actor && typeof globalThis.ChatMessage?.getSpeaker === "function"
    ? globalThis.ChatMessage.getSpeaker({ actor }) : { alias: "Когезия Отряда" };
  const rowBlocks = rows.filter(r => r && (r.text || r.value)).map(r => (
    `<div style="margin-top:4px;font-size:12px;color:#e2d7be;">`
    + (r.label ? `<b style="color:#f0d48a;">${esc(r.label)}:</b> ` : "") + `${esc(r.text ?? r.value)}</div>`
  )).join("");
  const subBlock = subtitle ? `<div style="font-size:11px;color:#92a99c;margin-top:2px;">${esc(subtitle)}</div>` : "";
  const content = `<div class="wh-roll-result wh-sqc-chat" style="border-left:3px solid ${esc(safeColor)};padding:6px 9px;background:#0a0f0d;color:#e2d7be;">`
    + `<div class="roll-header" style="display:flex;align-items:center;gap:6px;color:#f6edd6;font-weight:700;">`
    + `<i class="fa-solid ${esc(safeIcon)}" style="color:${esc(safeColor)};"></i><span>${esc(title)}</span></div>`
    + subBlock + rowBlocks + `</div>`;
  try {
    const msgData = globalThis.foundry ? applyChatMode({ speaker, content }, chatMode()) : { speaker, content };
    return await globalThis.ChatMessage.create(msgData);
  } catch (err) { console.warn("warhammer-dbc | squad-cohesion chat:", err); return null; }
}

/** Прочитать и нормализовать состояние Отрядного режима из world-настройки. */
export function loadSquadModeState() {
  return normalizeSquadState(getSystemSetting(SQUAD_MODE_SETTING, null));
}

/** Сохранить состояние Отрядного режима в world-настройку. */
export async function saveSquadModeState(nextState) {
  const clean = normalizeSquadState(nextState);
  if (typeof globalThis.game?.settings?.set === "function") {
    await globalThis.game.settings.set(NS, SQUAD_MODE_SETTING, clean);
  }
  refreshSquadCohesion();
  return clean;
}

/** Синхронизировать управляемые `squadModeManaged` ActiveEffect на одном акторе. */
export async function syncActorSquadEffects(actor, squadState = loadSquadModeState()) {
  if (!actor || typeof actor !== "object") return { removed: 0, created: 0 };
  const state = normalizeSquadState(squadState);
  const summary = getActorSquadModeSummary(actor, state);

  const oldIds = _iterEffects(actor)
    .filter(ef => ef?.flags?.[NS]?.squadModeManaged === true && (ef.id || ef._id))
    .map(ef => ef.id || ef._id);

  const desired = [];
  if (summary.inSquad) {
    if (summary.mode === "solo") {
      const soloAe = buildSoloPassiveActiveEffect(state.faction);
      if (soloAe) desired.push(soloAe);
    } else if (summary.mode === "squad") {
      const opts = { squadName: state.name, factionKey: state.faction };
      if (summary.activeAbility) desired.push(buildSquadAbilityActiveEffect(summary.activeAbility, opts));
      if (summary.sustainedAbility && summary.sustainedAbility.id !== summary.activeAbility?.id) {
        desired.push(buildSquadAbilityActiveEffect(summary.sustainedAbility, opts));
      }
    }
  }
  const cleanDesired = desired.filter(Boolean);
  let removed = 0, created = 0;
  try {
    if (oldIds.length && typeof actor.deleteEmbeddedDocuments === "function") {
      await actor.deleteEmbeddedDocuments("ActiveEffect", oldIds);
      removed = oldIds.length;
    }
    if (cleanDesired.length && typeof actor.createEmbeddedDocuments === "function") {
      const made = await actor.createEmbeddedDocuments("ActiveEffect", cleanDesired);
      created = Array.isArray(made) ? made.length : cleanDesired.length;
    }
  } catch (err) {
    console.warn(`warhammer-dbc | syncActorSquadEffects (${actor.name || actor.id}):`, err);
  }
  return { removed, created };
}

/** Синхронизировать ActiveEffect по всем участникам отряда (или только по режиму `onlyMode`). */
export async function syncAllSquadEffects(squadState = loadSquadModeState(), { onlyMode = "" } = {}) {
  const state = normalizeSquadState(squadState);
  let synced = 0;
  for (const m of state.members) {
    if (onlyMode && m.mode !== onlyMode) continue;
    const actor = _resolveSquadActor(m.actorId);
    if (!actor) continue;
    await syncActorSquadEffects(actor, state);
    synced++;
  }
  return synced;
}

/** Пересчитать максимальную Когезию по Лидеру и доктрине, опционально сбросить до макс. */
export async function recalcSquadCohesion({ resetToMax = false } = {}) {
  if (!_isGm()) { _warn("Пересчёт Когезии отряда доступен только ГМу."); return null; }
  return _enqueueWrite(async () => {
    const st = loadSquadModeState();
    const calc = computeMaxCohesion(_resolveSquadActor(st.leaderId), { factionKey: st.faction, bonusMod: st.bonusMod });
    const nextCoh = resetToMax ? calc.max : Math.min(st.cohesion, calc.max);
    const log = (resetToMax && nextCoh !== st.cohesion)
      ? _appendLog(st.log, { delta: nextCoh - st.cohesion, after: nextCoh, reason: "Восстановление Когезии до максимума" })
      : st.log;
    const saved = await saveSquadModeState({ ...st, maxCohesion: calc.max, cohesion: nextCoh, log });
    return { state: saved, calc };
  });
}

/** Изменить текущую Когезию (`0..maxCohesion`), записать лог и отправить уведомление в чат. */
export async function adjustCohesion(delta, { reason = "", postChat = true, actorName = "" } = {}) {
  const rawDelta = Math.trunc(Number(delta) || 0);
  const st = loadSquadModeState();
  if (!_isGm()) {
    if (_isLeaderOwner(st) && globalThis.game?.users?.activeGM) {
      await sendGmRequest(SQUAD_GM_ACTION, {
        op: "adjustCohesion", delta: rawDelta, reason: String(reason || ""),
        postChat: Boolean(postChat), actorName: String(actorName || "")
      });
      return { relayed: true };
    }
    _warn("Изменять Когезию может только ГМ или Лидер отряда.");
    return null;
  }
  return _enqueueWrite(async () => {
    const cur = loadSquadModeState();
    const prev = cur.cohesion;
    const next = Math.max(0, Math.min(cur.maxCohesion, prev + rawDelta));
    const actualDelta = next - prev;
    const effReason = String(reason || (rawDelta >= 0 ? "Восстановление Когезии" : "Потеря Когезии"));
    const saved = await saveSquadModeState({
      ...cur,
      cohesion: next,
      log: _appendLog(cur.log, { delta: actualDelta, after: next, reason: effReason, actorName })
    });
    if (postChat) {
      const fac = SQUAD_FACTIONS[saved.faction] || SQUAD_FACTIONS.deathwatch;
      const signStr = actualDelta > 0 ? `+${actualDelta}` : String(actualDelta);
      await _postSquadChat({
        title: `${saved.name} — Когезия ${signStr}`,
        subtitle: `${fac.shortName} · ${effReason}`,
        color: actualDelta < 0 ? "#e05d5d" : (actualDelta > 0 ? "#5fd48e" : fac.color),
        icon: fac.icon,
        rows: [
          { label: "Когезия", value: `${prev} → ${next} / ${saved.maxCohesion}` },
          ...(next === 0 ? [{ label: "Внимание", value: "Когезия исчерпана! Отрядные способности недоступны." }] : [])
        ]
      });
    }
    return { state: saved, prev, next, delta: actualDelta };
  });
}

/** Переключить бойца между Отрядным (`"squad"`) и Соло-режимом (`"solo"`) с синхронизацией AE. */
export async function setMemberSquadMode(actorId, mode) {
  const id = String(actorId || "").trim();
  const nextMode = mode === "solo" ? "solo" : (mode === "squad" ? "squad" : "");
  if (!id || !nextMode) return { ok: false, reason: "Некорректный актор или режим." };

  const actor = _resolveSquadActor(id);
  if (!_isGm()) {
    if (actor && _ownsActor(actor) && globalThis.game?.users?.activeGM) {
      await sendGmRequest(SQUAD_GM_ACTION, { op: "setMode", actorId: id, mode: nextMode });
      return { ok: true, relayed: true, mode: nextMode };
    }
    _warn("Переключать режим можно только для собственного персонажа (при ГМе в сети).");
    return { ok: false, reason: "Недостаточно прав." };
  }
  return _enqueueWrite(async () => {
    const cur = loadSquadModeState();
    if (!cur.members.some(m => m.actorId === id)) return { ok: false, reason: "Боец не состоит в отряде." };
    const saved = await saveSquadModeState({
      ...cur,
      members: cur.members.map(m => (m.actorId === id ? { ...m, mode: nextMode } : m))
    });
    if (actor) await syncActorSquadEffects(actor, saved);
    return { ok: true, state: saved, mode: nextMode };
  });
}

/** Активировать способность Отрядного режима: списать Когезию, наложить AE, отправить приказ в чат. */
export async function activateSquadAbility(abilityId, { actor = null, postChat = true } = {}) {
  const ability = getSquadAbility(abilityId);
  if (!ability) { _warn("Способность Отрядного режима не найдена."); return { ok: false, reason: "Способность не найдена." }; }

  const curPre = loadSquadModeState();
  if (ability.faction !== "universal" && ability.faction !== curPre.faction) {
    _warn("Способность не соответствует текущей доктрине отряда.");
    return { ok: false, reason: "Несовместимая доктрина отряда." };
  }
  if (!_isGm()) {
    if (_canActivateForUser(curPre) && globalThis.game?.users?.activeGM) {
      await sendGmRequest(SQUAD_GM_ACTION, { op: "activateAbility", abilityId: ability.id, actorId: actor?.id || "" });
      return { ok: true, relayed: true, ability };
    }
    _warn("Активировать отрядные приказы могут только ГМ или участники отряда (при ГМе в сети).");
    return { ok: false, reason: "Недостаточно прав." };
  }

  return _enqueueWrite(async () => {
    const cur = loadSquadModeState();
    if (ability.faction !== "universal" && ability.faction !== cur.faction) return { ok: false, reason: "Несовместимая доктрина отряда." };
    if (cur.cohesion < ability.cost) {
      _warn(`Недостаточно Когезии для «${ability.name}» (нужно ${ability.cost}, доступно ${cur.cohesion}).`);
      return { ok: false, reason: "Недостаточно Когезии." };
    }

    const nextCoh = Math.max(0, cur.cohesion - ability.cost);
    const initiatorName = actor?.name || _resolveSquadActor(cur.leaderId)?.name || "";
    const saved = await saveSquadModeState({
      ...cur,
      cohesion: nextCoh,
      activeAbilityId: ability.id,
      sustainedAbilityId: ability.sustained ? ability.id : cur.sustainedAbilityId,
      log: _appendLog(cur.log, { delta: -ability.cost, after: nextCoh, reason: ability.name, actorName: initiatorName })
    });
    const affectedCount = await syncAllSquadEffects(saved, { onlyMode: "squad" });

    const clears = Array.isArray(ability.flags?.clearsConditions) ? ability.flags.clearsConditions : [];
    if (clears.length) {
      for (const m of saved.members) {
        if (m.mode !== "squad") continue;
        const memberActor = _resolveSquadActor(m.actorId);
        if (!memberActor || typeof memberActor.update !== "function") continue;
        const patch = {};
        for (const cKey of clears) {
          if (memberActor.system?.conditions?.[cKey]) patch[`system.conditions.${cKey}`] = false;
          const level = CONDITIONS_DEF[cKey]?.levelField;
          if (level && memberActor.system?.conditions?.[level]) patch[`system.conditions.${level}`] = 0;
        }
        if (Object.keys(patch).length) { try { await memberActor.update(patch); } catch { /* ignore */ } }
      }
    }

    if (postChat) {
      const fac = SQUAD_FACTIONS[saved.faction] || SQUAD_FACTIONS.deathwatch;
      const chips = (ability.aeChanges || []).map(formatAeChangeChip).filter(Boolean).join(" · ");
      await _postSquadChat({
        title: `Отрядный приказ: ${ability.name}`,
        subtitle: `${saved.name} · ${fac.shortName} · ${ability.action}`,
        color: fac.color,
        icon: ability.icon,
        actor: actor || _resolveSquadActor(saved.leaderId),
        rows: [
          { label: "Эффект", value: ability.summary },
          { label: "Правило", value: ability.ruleText },
          ...(chips ? [{ label: "Модификаторы AE", value: chips }] : []),
          { label: "Когезия", value: `−${ability.cost} → ${saved.cohesion}/${saved.maxCohesion} · Бойцов: ${affectedCount}${ability.sustained ? " · Поддерживаемая" : ""}` }
        ]
      });
    }
    return { ok: true, state: saved, ability, affectedCount };
  });
}

/** Завершить активную (и опционально поддерживаемую) способность и снять AE с бойцов отряда. */
export async function endSquadAbility({ clearSustained = true, postChat = false } = {}) {
  const curPre = loadSquadModeState();
  if (!_isGm()) {
    if (_isLeaderOwner(curPre) && globalThis.game?.users?.activeGM) {
      await sendGmRequest(SQUAD_GM_ACTION, { op: "endAbility", clearSustained: Boolean(clearSustained), postChat: Boolean(postChat) });
      return { ok: true, relayed: true };
    }
    _warn("Завершать отрядные способности может только ГМ или Лидер отряда.");
    return { ok: false, reason: "Недостаточно прав." };
  }
  return _enqueueWrite(async () => {
    const cur = loadSquadModeState();
    const prevName = getSquadAbility(cur.activeAbilityId)?.name || getSquadAbility(cur.sustainedAbilityId)?.name || "";
    const saved = await saveSquadModeState({
      ...cur,
      activeAbilityId: "",
      sustainedAbilityId: clearSustained ? "" : cur.sustainedAbilityId
    });
    await syncAllSquadEffects(saved, { onlyMode: "squad" });
    if (postChat && prevName) {
      const fac = SQUAD_FACTIONS[saved.faction] || SQUAD_FACTIONS.deathwatch;
      await _postSquadChat({
        title: `${saved.name} — Приказ завершён`,
        subtitle: fac.shortName,
        color: fac.color,
        icon: "fa-flag",
        rows: [{ label: "Снят эффект", value: prevName }]
      });
    }
    return { ok: true, state: saved };
  });
}

/** Добавить бойца в состав отряда и синхронизировать его ActiveEffect. */
export async function addSquadMember(actorId, { mode = "squad" } = {}) {
  const id = String(actorId || "").trim();
  if (!id) return { ok: false, reason: "Не указан ID актора." };
  if (!_isGm()) { _warn("Изменять состав отряда может только ГМ."); return { ok: false, reason: "Только для ГМ." }; }
  return _enqueueWrite(async () => {
    const cur = loadSquadModeState();
    if (cur.members.some(m => m.actorId === id)) return { ok: true, state: cur, added: false };
    const saved = await saveSquadModeState({
      ...cur,
      members: [...cur.members, { actorId: id, mode: mode === "solo" ? "solo" : "squad" }]
    });
    const actor = _resolveSquadActor(id);
    if (actor) await syncActorSquadEffects(actor, saved);
    return { ok: true, state: saved, added: true };
  });
}

/** Убрать бойца из отряда и полностью очистить с него управляемые Squad Mode ActiveEffect. */
export async function removeSquadMember(actorId) {
  const id = String(actorId || "").trim();
  if (!id) return { ok: false, reason: "Не указан ID актора." };
  if (!_isGm()) { _warn("Изменять состав отряда может только ГМ."); return { ok: false, reason: "Только для ГМ." }; }
  return _enqueueWrite(async () => {
    const cur = loadSquadModeState();
    const leaderCleared = cur.leaderId === id;
    const calc = leaderCleared ? computeMaxCohesion(null, { factionKey: cur.faction, bonusMod: cur.bonusMod }) : null;
    const nextMax = calc ? calc.max : cur.maxCohesion;
    const saved = await saveSquadModeState({
      ...cur,
      leaderId: leaderCleared ? "" : cur.leaderId,
      maxCohesion: nextMax,
      cohesion: Math.min(cur.cohesion, nextMax),
      members: cur.members.filter(m => m.actorId !== id)
    });
    const actor = _resolveSquadActor(id);
    if (actor) await syncActorSquadEffects(actor, saved);
    return { ok: true, state: saved };
  });
}

/** Назначить Лидера отряда (автоматически включает его в состав) и пересчитать макс. Когезию. */
export async function setSquadLeader(actorId) {
  const id = String(actorId || "").trim();
  if (!_isGm()) { _warn("Назначать Лидера отряда может только ГМ."); return { ok: false, reason: "Только для ГМ." }; }
  return _enqueueWrite(async () => {
    const cur = loadSquadModeState();
    const leader = id ? _resolveSquadActor(id) : null;
    const calc = computeMaxCohesion(leader, { factionKey: cur.faction, bonusMod: cur.bonusMod });
    const hasMember = !id || cur.members.some(m => m.actorId === id);
    const saved = await saveSquadModeState({
      ...cur,
      leaderId: id,
      maxCohesion: calc.max,
      cohesion: Math.min(cur.cohesion, calc.max),
      members: hasMember ? cur.members : [...cur.members, { actorId: id, mode: "squad" }]
    });
    if (!hasMember && leader) await syncActorSquadEffects(leader, saved);
    return { ok: true, state: saved, calc };
  });
}

/** Сменить фракционную доктрину отряда, пересчитать Когезию и пересинхронизировать AE. */
export async function setSquadFaction(factionKey) {
  if (!SQUAD_FACTIONS[factionKey]) return { ok: false, reason: "Неизвестная доктрина." };
  if (!_isGm()) { _warn("Менять доктрину отряда может только ГМ."); return { ok: false, reason: "Только для ГМ." }; }
  return _enqueueWrite(async () => {
    const cur = loadSquadModeState();
    const calc = computeMaxCohesion(_resolveSquadActor(cur.leaderId), { factionKey, bonusMod: cur.bonusMod });
    const keepAb = (abId) => {
      const ab = getSquadAbility(abId);
      return (ab && (ab.faction === "universal" || ab.faction === factionKey)) ? ab.id : "";
    };
    const saved = await saveSquadModeState({
      ...cur,
      faction: factionKey,
      maxCohesion: calc.max,
      cohesion: Math.min(cur.cohesion, calc.max),
      activeAbilityId: keepAb(cur.activeAbilityId),
      sustainedAbilityId: keepAb(cur.sustainedAbilityId)
    });
    await syncAllSquadEffects(saved);
    return { ok: true, state: saved, calc };
  });
}

/** Обновить название отряда (GM). */
export async function setSquadName(name) {
  if (!_isGm()) return { ok: false };
  return _enqueueWrite(async () => ({
    ok: true,
    state: await saveSquadModeState({ ...loadSquadModeState(), name: String(name || "").trim() || "Ударный Отряд" })
  }));
}

/** Обновить ручной модификатор макс. Когезии (GM). */
export async function setSquadBonusMod(bonusMod) {
  if (!_isGm()) return { ok: false };
  return _enqueueWrite(async () => {
    const cur = loadSquadModeState();
    const mod = Math.max(-10, Math.min(20, Math.trunc(Number(bonusMod) || 0)));
    const calc = computeMaxCohesion(_resolveSquadActor(cur.leaderId), { factionKey: cur.faction, bonusMod: mod });
    const saved = await saveSquadModeState({ ...cur, bonusMod: mod, maxCohesion: calc.max, cohesion: Math.min(cur.cohesion, calc.max) });
    return { ok: true, state: saved, calc };
  });
}

/** В 1 клик добавить всех игровых персонажей (PC / hasPlayerOwner) и выбрать Лидера при отсутствии. */
export async function populatePartyMembers() {
  if (!_isGm()) { _warn("Собирать состав отряда может только ГМ."); return { ok: false, added: 0 }; }
  return _enqueueWrite(async () => {
    const cur = loadSquadModeState();
    const users = globalThis.game?.users?.contents || [...(globalThis.game?.users || [])];
    const assignedIds = new Set(users.filter(u => !u?.isGM && u?.character?.id).map(u => u.character.id));
    const pcs = _listWorldCharacters().filter(a => a.hasPlayerOwner || assignedIds.has(a.id));
    if (!pcs.length) {
      globalThis.ui?.notifications?.info?.("Не найдено персонажей игроков (hasPlayerOwner).");
      return { ok: true, added: 0, state: cur };
    }

    const existing = new Set(cur.members.map(m => m.actorId));
    const nextMembers = [...cur.members];
    let added = 0;
    for (const pc of pcs) {
      if (existing.has(pc.id)) continue;
      nextMembers.push({ actorId: pc.id, mode: "squad" });
      existing.add(pc.id);
      added++;
    }

    let leaderId = cur.leaderId;
    if (!leaderId && nextMembers.length) {
      let bestId = nextMembers[0].actorId;
      let bestMax = -1;
      for (const m of nextMembers) {
        const score = computeMaxCohesion(_resolveSquadActor(m.actorId), { factionKey: cur.faction, bonusMod: cur.bonusMod }).max;
        if (score > bestMax) { bestMax = score; bestId = m.actorId; }
      }
      leaderId = bestId;
    }

    const calc = computeMaxCohesion(_resolveSquadActor(leaderId), { factionKey: cur.faction, bonusMod: cur.bonusMod });
    const saved = await saveSquadModeState({
      ...cur,
      leaderId,
      maxCohesion: calc.max,
      cohesion: cur.members.length === 0 ? calc.max : Math.min(cur.cohesion, calc.max),
      members: nextMembers
    });
    await syncAllSquadEffects(saved);
    return { ok: true, added, state: saved };
  });
}

export async function handleGmSquadAction(payload, requester) {
  const g = globalThis.game;
  if (!isPlainObject(payload) || !requester || !g?.user || g.user !== g.users?.activeGM) return;
  const st = loadSquadModeState();
  const op = String(payload.op || "");

  if (op === "setMode") {
    const actorId = String(payload.actorId || "").trim();
    const mode = payload.mode === "solo" ? "solo" : (payload.mode === "squad" ? "squad" : "");
    const actor = _resolveSquadActor(actorId);
    if (actor && mode && (requester.isGM || hasOwnerPerm(actor, requester))) await setMemberSquadMode(actorId, mode);
  } else if (op === "activateAbility" && _canActivateForUser(st, requester)) {
    const reqActor = _resolveSquadActor(payload.actorId);
    const safeActor = (reqActor && (requester.isGM || hasOwnerPerm(reqActor, requester))) ? reqActor : null;
    await activateSquadAbility(String(payload.abilityId || ""), { actor: safeActor });
  } else if (op === "endAbility" && _isLeaderOwner(st, requester)) {
    await endSquadAbility({ clearSustained: payload.clearSustained !== false, postChat: Boolean(payload.postChat) });
  } else if (op === "adjustCohesion" && _isLeaderOwner(st, requester)) {
    await adjustCohesion(Number(payload.delta) || 0, {
      reason: String(payload.reason || ""),
      postChat: payload.postChat !== false,
      actorName: String(payload.actorName || requester.name || "")
    });
  }
}

/** Зарегистрировать world-настройку `squadModeState` и GM-релей `squadModeAction`. */
export function registerSquadCohesion() {
  if (typeof globalThis.game?.settings?.register === "function") {
    if (!globalThis.game.settings.settings?.has?.("warhammer-dbc.squadModeState")) {
      globalThis.game.settings.register("warhammer-dbc", "squadModeState", {
        name: "Состояние Отрядного режима и Когезии",
        hint: "Партийная Когезия, доктрина, режимы бойцов и активные тактические приказы.",
        scope: "world", config: false, type: Object,
        default: createDefaultSquadState(),
        onChange: () => refreshSquadCohesion()
      });
    }
  }
  if (!_registered) {
    registerGmRequestHandler(SQUAD_GM_ACTION, handleGmSquadAction);
    _registered = true;
  }
  return true;
}

/** Перерисовать открытое окно Отрядного режима (если оно отрендерено). */
export function refreshSquadCohesion() { if (_appInstance?.rendered) _appInstance.render(); }

/** Открыть (или вывести на передний план) синглтон-окно Отрядного режима и Когезии. */
export function openSquadCohesion() {
  if (!_appInstance) _appInstance = new SquadCohesionApp();
  _appInstance.render({ force: true });
  return _appInstance;
}

export class SquadCohesionApp extends BaseApp {
  static DEFAULT_OPTIONS = {
    id: "wh-squad-cohesion",
    classes: ["warhammer-dbc", "wh-cog", "wh-holo", "wh-squad-cohesion"],
    window: { title: "Отрядный Режим и Когезия", resizable: true, icon: "fa-solid fa-shield-halved" },
    position: { width: 980, height: 740 }
  };
  static PARTS = { main: { template: "systems/warhammer-dbc/templates/apps/squad-cohesion.hbs" } };

  constructor(options = {}) {
    super(options);
    this._filter = "all";
    this._busy = false;
    this._abort = null;
  }

  async _runGuarded(label, fn) {
    if (this._busy) return;
    this._busy = true;
    try { await fn(); if (this.rendered) this.render(); }
    catch (err) {
      console.error(`warhammer-dbc | SquadCohesionApp (${label}):`, err);
      globalThis.ui?.notifications?.error?.(`Когезия отряда: ${err?.message || "ошибка выполнения"}`);
    } finally { this._busy = false; }
  }

  async _prepareContext() {
    await ensureStyle("squad-cohesion");
    const state = loadSquadModeState();
    const user = globalThis.game?.user;
    const isGM = _isGm(user);
    const canControlCohesion = isGM || _isLeaderOwner(state, user);
    const canActivateAny = _canActivateForUser(state, user);
    const faction = SQUAD_FACTIONS[state.faction] || SQUAD_FACTIONS.deathwatch;
    const leaderActor = _resolveSquadActor(state.leaderId);
    const calc = computeMaxCohesion(leaderActor, { factionKey: state.faction, bonusMod: state.bonusMod });
    const activeAbility = state.activeAbilityId ? getSquadAbility(state.activeAbilityId) : null;
    const sustainedAbility = state.sustainedAbilityId ? getSquadAbility(state.sustainedAbilityId) : null;
    const pips = Array.from({ length: Math.max(1, state.maxCohesion) }, (_, i) => ({
      value: i + 1, filled: i + 1 <= state.cohesion, isCurrent: i + 1 === state.cohesion
    }));
    const cohesionTone = state.cohesion <= 0 ? "broken" : (state.cohesion <= Math.max(1, Math.floor(state.maxCohesion / 3)) ? "low" : "ok");

    const members = state.members.map(m => {
      const actor = _resolveSquadActor(m.actorId);
      const isSquad = m.mode === "squad";
      const wVal = Number(actor?.system?.wounds?.value) || 0, wMax = Number(actor?.system?.wounds?.max) || 0;
      return {
        actorId: m.actorId, name: actor?.name || `Актор (${m.actorId})`, img: actor?.img || "icons/svg/mystery-man.svg",
        woundsLabel: wMax > 0 ? `${wVal}/${wMax}` : `${wVal}`, isSquad, isSolo: !isSquad,
        isLeader: state.leaderId === m.actorId, canToggle: isGM || Boolean(actor && _ownsActor(actor, user)),
        effectIcon: isSquad ? (activeAbility || sustainedAbility ? "fa-bolt" : "fa-shield-halved") : "fa-user-shield",
        effectLabel: isSquad ? (activeAbility?.name || sustainedAbility?.name || "В строю (без приказа)") : `Соло: ${faction.soloPassive.name}`
      };
    });

    const squadModeCount = members.filter(m => m.isSquad).length;
    const worldChars = _listWorldCharacters();
    const memberSet = new Set(state.members.map(m => m.actorId));
    const available = getAbilitiesForFaction(state.faction);
    const filterTabs = [
      { key: "all", label: "Все", icon: "fa-layer-group", count: available.length },
      { key: "faction", label: "Доктрина", icon: faction.icon, count: available.filter(a => a.faction === state.faction).length },
      { key: "attack", label: "Атака", icon: "fa-crosshairs", count: available.filter(a => a.kind === "attack").length },
      { key: "defense", label: "Оборона", icon: "fa-shield-halved", count: available.filter(a => a.kind === "defense").length },
      { key: "maneuver", label: "Манёвр", icon: "fa-arrows-to-circle", count: available.filter(a => a.kind === "maneuver").length }
    ].map(t => ({ ...t, active: this._filter === t.key }));

    const abilities = available
      .filter(ab => (this._filter === "faction" ? ab.faction === state.faction : (this._filter === "all" || ab.kind === this._filter)))
      .map(ab => {
        const isActive = ab.id === state.activeAbilityId || ab.id === state.sustainedAbilityId;
        const canAfford = state.cohesion >= ab.cost;
        return {
          ...ab, isActive, isFaction: ab.faction !== "universal", canAfford,
          canActivate: canActivateAny && canAfford && !isActive,
          kindLabel: (SQUAD_ABILITY_KINDS[ab.kind] || SQUAD_ABILITY_KINDS.attack).label,
          scopeLabel: ab.faction === "universal" ? "Универсальная" : faction.shortName,
          chips: (ab.aeChanges || []).map(formatAeChangeChip).filter(Boolean)
        };
      });

    return {
      state, isGM, canControlCohesion, faction, calc, pips, cohesionTone,
      factions: SQUAD_FACTION_LIST.map(f => ({ ...f, selected: f.key === state.faction })),
      leaderName: leaderActor?.name || "", activeAbility, sustainedAbility,
      hasActiveOrder: Boolean(activeAbility || sustainedAbility),
      members, memberCount: members.length, squadModeCount, soloModeCount: members.length - squadModeCount,
      addableActors: worldChars.filter(a => !memberSet.has(a.id)).map(a => ({ id: a.id, name: a.name })),
      leaderOptions: worldChars.map(a => ({
        id: a.id, name: a.name, felBonus: computeMaxCohesion(a, { factionKey: state.faction }).felBonus, selected: a.id === state.leaderId
      })),
      damageTriggers: COHESION_TRIGGERS.damage, regainTriggers: COHESION_TRIGGERS.regain,
      logEntries: state.log.map(e => ({ ...e, isPos: e.delta > 0, isNeg: e.delta < 0, deltaLabel: e.delta > 0 ? `+${e.delta}` : String(e.delta) })),
      soloChips: (faction.soloPassive.changes || []).map(formatAeChangeChip).filter(Boolean),
      filterTabs, abilities
    };
  }

  _onRender(context, options) {
    super._onRender?.(context, options);
    decorateCogFrame(this.element);
    const root = this.element?.querySelector?.(".sqc-root");
    if (!root) return;

    this._abort?.abort();
    this._abort = new AbortController();
    const sig = { signal: this._abort.signal };

    root.addEventListener("click", (ev) => {
      const btn = ev.target?.closest?.("button");
      if (!btn || btn.disabled) return;
      if (btn.dataset.sqcFilter) { this._filter = btn.dataset.sqcFilter; this.render(); return; }
      if (btn.hasAttribute("data-sqc-populate")) return this._runGuarded("populate", () => populatePartyMembers());
      if (btn.hasAttribute("data-sqc-recalc")) return this._runGuarded("recalc", () => recalcSquadCohesion({ resetToMax: false }));
      if (btn.hasAttribute("data-sqc-reset-max")) return this._runGuarded("resetMax", () => recalcSquadCohesion({ resetToMax: true }));
      if (btn.dataset.sqcPip) {
        const target = Math.trunc(Number(btn.dataset.sqcPip) || 0);
        const cur = loadSquadModeState().cohesion;
        const nextVal = target === cur ? target - 1 : target;
        return this._runGuarded("pip", () => adjustCohesion(nextVal - cur, { reason: "Коррекция шкалы Когезии", postChat: false }));
      }
      if (btn.dataset.sqcDelta) return this._runGuarded("delta", () => adjustCohesion(Math.trunc(Number(btn.dataset.sqcDelta) || 0), { postChat: true }));
      if (btn.dataset.sqcTrigger) {
        const trig = COHESION_TRIGGER_BY_ID[btn.dataset.sqcTrigger];
        if (trig) return this._runGuarded("trigger", () => adjustCohesion(trig.delta, { reason: trig.label, postChat: true }));
        return;
      }
      if (btn.hasAttribute("data-sqc-end-ability")) return this._runGuarded("endAbility", () => endSquadAbility({ clearSustained: true, postChat: true }));
      if (btn.hasAttribute("data-sqc-add-member")) {
        const id = String(root.querySelector("[data-sqc-add-select]")?.value || "").trim();
        if (id) return this._runGuarded("addMember", () => addSquadMember(id));
        return;
      }
      if (btn.dataset.sqcRemoveMember) return this._runGuarded("removeMember", () => removeSquadMember(btn.dataset.sqcRemoveMember));
      if (btn.dataset.sqcSetMode && btn.dataset.actorId) return this._runGuarded("setMode", () => setMemberSquadMode(btn.dataset.actorId, btn.dataset.sqcSetMode));
      if (btn.dataset.sqcActivate) return this._runGuarded("activate", () => activateSquadAbility(btn.dataset.sqcActivate));
    }, sig);

    root.addEventListener("change", (ev) => {
      const el = ev.target;
      if (!el) return;
      if (el.hasAttribute("data-sqc-faction")) this._runGuarded("faction", () => setSquadFaction(el.value));
      else if (el.hasAttribute("data-sqc-leader")) this._runGuarded("leader", () => setSquadLeader(el.value));
      else if (el.hasAttribute("data-sqc-name")) this._runGuarded("name", () => setSquadName(el.value));
      else if (el.hasAttribute("data-sqc-bonus-mod")) this._runGuarded("bonusMod", () => setSquadBonusMod(el.value));
    }, sig);
  }

  _onClose(options) {
    this._abort?.abort();
    this._abort = null;
    return super._onClose?.(options);
  }
}
