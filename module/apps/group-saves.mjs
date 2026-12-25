// module/apps/group-saves.mjs
// 1-Click Групповые Спасброски ГМа (Warhammer DBC · Foundry v13–v14).
// Чистые функции расчёта 100% тестируются в Node без глобалов Foundry.

import { CHARACTERISTICS, SKILL_RANKS } from "../constants/characteristics.mjs";
import { SKILLS_DEF } from "../constants/skills.mjs";
import { CONDITIONS_DEF } from "../constants/conditions.mjs";
import { DAMAGE_TYPES } from "../constants/items.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { evalTest, testOpts } from "../helpers/test.mjs";
import { evaluateFatiguePenalty } from "../helpers/fatigue.mjs";
import { esc, NS } from "../helpers/html.mjs";
import { applyChatMode, chatMode, clamp, formatSigned } from "../helpers/utils.mjs";
import { resolveTokenActor } from "../helpers/actor-resolve.mjs";
import { applyDamageToActor } from "../combat/damage/apply-character.mjs";
import { decorateCogFrame } from "../sheets/v2/cog-chrome.mjs";

const _api = globalThis.foundry?.applications?.api || {};
const BaseGroupSavesApp = (_api.ApplicationV2 && _api.HandlebarsApplicationMixin)
  ? _api.HandlebarsApplicationMixin(_api.ApplicationV2)
  : class {};

const SAFE_DICE_FORMULA_RE = /^[0-9dDkK+\-*\s()]+$/;
const SIMPLE_DICE_TERM_RE = /([+-]?)\s*(?:(\d*)[dD](\d+)|(\d+))/g;

const _preset = (key, label, icon, charKey, skillKey, mod, failAction, failCondition, failRounds, failFatigue, failDamage, failPen, failDmgType, hint) =>
  Object.freeze({ key, label, icon, charKey, skillKey, mod, failAction, failCondition, failRounds, failFatigue, failDamage, failPen, failDmgType, hint });

export const GROUP_SAVE_PRESETS = Object.freeze({
  fear: _preset("fear", "Страх (Fear)", "fa-solid fa-skull", "wp", "", 0, "condition", "stunned", 1, 0, "", 0, "impact",
    "Тест Воли против Страха; провалившие получают Оглушение (или бросок по таблице Шока)."),
  pinning: _preset("pinning", "Подавление (Pinning)", "fa-solid fa-crosshairs", "wp", "", -20, "condition", "pinned", 1, 0, "", 0, "impact",
    "Тест Воли −20 от подавляющего огня; провал накладывает состояние «Подавление»."),
  dodge_blast: _preset("dodge_blast", "Уклонение от Взрыва", "fa-solid fa-burst", "ag", "dodge", 0, "damage", "", 1, 0, "2d10+2", 2, "blast",
    "Тест Уклонения (Ag) для выхода из зоны Взрыва; провалившие получают урон взрыва."),
  poison: _preset("poison", "Яд / Токсин (Toxic)", "fa-solid fa-skull-crossbones", "t", "", -10, "condition", "poisoned", 1, 0, "1d10", 0, "chemical",
    "Тест Стойкости против токсина; провал накладывает состояние «Отравление»."),
  flame: _preset("flame", "Огонь / Огнемёт (Flame)", "fa-solid fa-fire", "ag", "", 0, "condition", "burning", 1, 0, "1d10", 0, "energy",
    "Тест Ловкости (Ag+0) против огня; провалившие загораются («Горение»)."),
  shock: _preset("shock", "Шок / Оглушение", "fa-solid fa-bolt", "t", "", -10, "condition", "stunned", 1, 1, "", 0, "impact",
    "Тест Стойкости против ударной волны / Concussive; провал накладывает «Оглушение»."),
  hazard: _preset("hazard", "Опасная среда", "fa-solid fa-radiation", "t", "", 0, "fatigue", "fatigued", 1, 1, "", 0, "energy",
    "Тест Стойкости против жары, дыма, холода или нагрузки; провал добавляет +1 Усталости."),
  custom: _preset("custom", "Произвольный тест", "fa-solid fa-dice-d20", "wp", "", 0, "none", "", 1, 1, "", 0, "impact",
    "Произвольная характеристика или навык, свой модификатор и последствие при провале.")
});

function _unwrapHtmlRoot(html) {
  if (!html) return null;
  if (typeof html.querySelectorAll === "function") return html;
  return html[0] && typeof html[0].querySelectorAll === "function" ? html[0] : null;
}

function _safeChatPayload(data) {
  if (globalThis.foundry && globalThis.ChatMessage) return applyChatMode(data, chatMode());
  return data;
}

function _tokenMeta(entry) {
  if (!entry || typeof entry !== "object") return { actor: null, token: null };
  if (entry.actor && (entry.document || entry.documentName === "Token" || entry.x !== undefined || entry.center)) {
    return { actor: entry.actor, token: entry };
  }
  return { actor: entry, token: entry.token || null };
}

function _resolveTestSpec({ presetKey = "", charKey, skillKey, mod } = {}) {
  const preset = GROUP_SAVE_PRESETS[presetKey] || null;
  let effSkillKey;
  if (skillKey !== undefined && skillKey !== null) effSkillKey = String(skillKey).trim();
  else if (charKey !== undefined && charKey !== null && String(charKey).trim() !== "") effSkillKey = "";
  else effSkillKey = String(preset?.skillKey || "").trim();
  if (effSkillKey && !SKILLS_DEF[effSkillKey]) effSkillKey = "";

  const skillDef = effSkillKey ? SKILLS_DEF[effSkillKey] : null;
  const rawChar = String(charKey ?? "").trim().toLowerCase();
  const effCharKey = (rawChar && CHARACTERISTICS[rawChar]) ? rawChar : (skillDef?.char || preset?.charKey || "wp");
  const effMod = (mod !== undefined && mod !== null && mod !== "")
    ? (Math.trunc(Number(mod)) || 0)
    : (Number(preset?.mod) || 0);
  const charMeta = CHARACTERISTICS[effCharKey] || { label: effCharKey.toUpperCase(), abbr: effCharKey.toUpperCase() };
  const label = skillDef ? `${skillDef.label} (${charMeta.abbr})` : `${charMeta.label} (${charMeta.abbr})`;
  return { preset, charKey: effCharKey, skillKey: effSkillKey, skillDef, mod: effMod, label };
}

/** Чистый расчёт группового спасброска для одного актёра/токена (Node-тестируемый). */
export function evaluateGroupSaveForActor(actor, { presetKey = "", charKey, skillKey, mod, rollTotal = null } = {}) {
  const { actor: act, token: tok } = _tokenMeta(actor);
  const spec = _resolveTestSpec({ presetKey, charKey, skillKey, mod });
  const charObj = act?.system?.characteristics?.[spec.charKey];
  const charBase = Number(charObj?.total ?? charObj?.value ?? charObj?.base ?? 30);
  const safeChar = Number.isFinite(charBase) ? charBase : 30;

  let baseVal = safeChar;
  if (spec.skillKey && spec.skillDef) {
    const sk = act?.system?.skills?.[spec.skillKey];
    if (sk && Number.isFinite(Number(sk.total))) baseVal = Number(sk.total);
    else {
      const rankBonus = SKILL_RANKS[sk?.rank ?? "untrained"]?.bonus ?? -20;
      baseVal = safeChar + rankBonus + (Number(sk?.miscBonus ?? sk?.bonus ?? 0) || 0);
    }
  }

  const fatiguePen = Number(act ? evaluateFatiguePenalty(act, spec.charKey)?.penalty : 0) || 0;
  const threshold = Math.round(baseVal + fatiguePen + spec.mod);
  const rv = (rollTotal !== null && rollTotal !== undefined && Number.isFinite(Number(rollTotal)))
    ? Math.trunc(Number(rollTotal))
    : (Math.floor(Math.random() * 100) + 1);
  const evalRes = evalTest(rv, threshold, act ? testOpts(act, spec.charKey) : { unnatural: 0, critFailAt: 96 });

  const tokDoc = tok?.document ?? tok;
  const actorId = String(act?.id ?? "");
  return {
    actorId,
    actorUuid: String(act?.uuid ?? (actorId ? `Actor.${actorId}` : "")),
    tokenId: String(tok?.id ?? tokDoc?.id ?? act?.token?.id ?? ""),
    tokenUuid: String(tokDoc?.uuid ?? tok?.uuid ?? act?.token?.uuid ?? ""),
    name: String(tok?.name ?? tokDoc?.name ?? act?.name ?? "Цель"),
    charKey: spec.charKey,
    skillKey: spec.skillKey,
    mod: spec.mod,
    threshold,
    rollTotal: rv,
    success: evalRes.success,
    dos: evalRes.success ? evalRes.deg : 0,
    dof: evalRes.success ? 0 : evalRes.deg,
    critSuccess: evalRes.critSuccess,
    critFail: evalRes.critFail,
    label: spec.label,
    fatiguePen
  };
}

function _dedupeParticipants(tokens = [], actors = []) {
  const list = [];
  const seen = new Set();
  for (const raw of [...(tokens || []), ...(actors || [])]) {
    const { actor, token } = _tokenMeta(raw);
    if (!actor) continue;
    const doc = token?.document ?? token;
    // Связанные жетоны используют один документ. У независимых копий
    // одинаковый actor.id, но разные TokenDocument и запасы ресурсов.
    const key = doc?.actorLink === false
      ? (doc.uuid || doc.id || doc)
      : (actor.uuid || actor.id || actor);
    if (seen.has(key)) continue;
    seen.add(key);
    list.push({ actor, token });
  }
  return list;
}

function _describeFailureConsequence(payload) {
  const act = String(payload?.failAction || "none");
  if (act === "condition") {
    const cDef = CONDITIONS_DEF[payload.failCondition];
    if (!cDef) return "";
    const rTxt = (cDef.levelField?.endsWith("Rounds") && payload.failRounds > 0) ? ` (${payload.failRounds} р.)` : "";
    return `${cDef.label}${rTxt}`;
  }
  if (act === "fatigue") return `+${Math.max(1, Math.trunc(Number(payload.failFatigue) || 1))} Усталости`;
  if (act === "damage") {
    const f = String(payload.failDamage || "").trim() || "1d10";
    const pen = Math.max(0, Math.trunc(Number(payload.failPen) || 0));
    return `Урон ${f} (Pen ${pen}, ${DAMAGE_TYPES[payload.failDmgType] || payload.failDmgType || "Ударный"})`;
  }
  return "";
}

function _buildGroupSaveChatHtml(title, testLabel, mod, passed, failed, payload) {
  const modStr = formatSigned(mod, { zero: "+0" });
  const rows = [...passed, ...failed].map(r => {
    const cls = r.success ? "wh-gs-pass" : "wh-gs-fail";
    const outcome = r.success
      ? `✅ +${r.dos} СУ${r.critSuccess ? " (КРИТ!)" : ""}`
      : `❌ −${r.dof} СП${r.critFail ? " (КРИТ!)" : ""}`;
    const fatHint = r.fatiguePen ? ` <span class="wh-gs-fat" title="Штраф Усталости">(${r.fatiguePen})</span>` : "";
    return `<tr class="${cls}"><td class="wh-gs-name">${esc(r.name)}</td><td class="wh-gs-num"><b>${r.rollTotal}</b> / ${r.threshold}${fatHint}</td><td class="wh-gs-res">${esc(outcome)}</td></tr>`;
  }).join("");

  const consequence = _describeFailureConsequence(payload);
  const canApply = failed.length > 0 && payload.failAction && payload.failAction !== "none" && consequence;
  const applyBtn = canApply
    ? `<div class="wh-gs-actions"><button type="button" class="wh-group-apply-btn" data-group-save="${esc(JSON.stringify(payload))}">⚡ Применить ко всем провалившим (${failed.length}) · ${esc(consequence)}</button></div>`
    : "";

  return `<div class="wh-roll-result wh-gs-card"><div class="roll-header">${rollIcon("shield", "#e2c57e")} ${esc(title)}</div><div class="roll-damage-meta">Тест: <b>${esc(testLabel)} ${esc(modStr)}</b> · ✅ Прошли (<b>${passed.length}</b>) · ❌ Провалили (<b>${failed.length}</b>)</div><table class="wh-gs-table"><thead><tr><th>Цель</th><th>Бросок / Порог</th><th>Итог</th></tr></thead><tbody>${rows}</tbody></table>${applyBtn}</div>`;
}

async function _rollD100(actor, token, idx, rollFn) {
  if (typeof rollFn === "function") {
    const v = await rollFn(actor, token, idx);
    if (Number.isFinite(Number(v))) return Math.trunc(Number(v));
  }
  if (typeof globalThis.Roll === "function") {
    const r = await new globalThis.Roll("1d100").evaluate();
    return Number(r.total);
  }
  return Math.floor(Math.random() * 100) + 1;
}

/** Запускает групповой спасбросок, делит на прошедших/проваливших и публикует карточку в чат. */
export async function runGroupSave({
  tokens = [], actors = [], presetKey = "fear", charKey, skillKey, mod,
  failAction, failCondition, failRounds = 1, failFatigue = 1, failDamage, failPen, failDmgType,
  title = "", postChat = true, rollFn = null
} = {}) {
  const preset = GROUP_SAVE_PRESETS[presetKey] || GROUP_SAVE_PRESETS.custom;
  const spec = _resolveTestSpec({ presetKey, charKey, skillKey, mod });
  const effTitle = String(title || preset.label || "Групповой спасбросок").trim();
  const isNonGm = Boolean(globalThis.game?.user && !globalThis.game.user.isGM);
  const participants = _dedupeParticipants(tokens, actors)
    .filter(({ actor }) => !isNonGm || _canMutateTarget(actor));
  const results = [];

  for (let i = 0; i < participants.length; i++) {
    const { actor, token } = participants[i];
    const rollTotal = await _rollD100(actor, token, i, rollFn);
    results.push(evaluateGroupSaveForActor(token || actor, {
      presetKey, charKey: spec.charKey, skillKey: spec.skillKey, mod: spec.mod, rollTotal
    }));
  }

  const passed = results.filter(r => r.success);
  const failed = results.filter(r => !r.success);
  const payload = {
    saveId: globalThis.foundry?.utils?.randomID?.() ?? globalThis.crypto.randomUUID(),
    presetKey,
    title: effTitle,
    testLabel: spec.label,
    charKey: spec.charKey,
    skillKey: spec.skillKey,
    mod: spec.mod,
    failAction: String(failAction ?? preset.failAction ?? "none"),
    failCondition: String(failCondition ?? preset.failCondition ?? "").trim(),
    failRounds: Math.max(1, Math.trunc(Number(failRounds ?? preset.failRounds ?? 1) || 1)),
    failFatigue: Math.max(1, Math.trunc(Number(failFatigue ?? preset.failFatigue ?? 1) || 1)),
    failDamage: String(failDamage ?? preset.failDamage ?? "").trim(),
    failPen: Math.max(0, Math.trunc(Number(failPen ?? preset.failPen ?? 0) || 0)),
    failDmgType: String(failDmgType ?? preset.failDmgType ?? "impact").trim() || "impact",
    failed: failed.map(f => ({
      actorId: f.actorId, actorUuid: f.actorUuid, tokenId: f.tokenId, tokenUuid: f.tokenUuid, name: f.name, dof: f.dof
    }))
  };

  if (postChat && typeof globalThis.ChatMessage?.create === "function" && results.length > 0) {
    await globalThis.ChatMessage.create(_safeChatPayload({
      speaker: { alias: "Система" },
      content: _buildGroupSaveChatHtml(effTitle, spec.label, spec.mod, passed, failed, payload),
      flags: { [NS]: { groupSave: payload } }
    }));
  }
  return { passed, failed, total: results.length, results, payload };
}

function _evaluateSimpleDice(formula) {
  const clean = String(formula || "").trim();
  if (!clean || !SAFE_DICE_FORMULA_RE.test(clean)) return 0;
  let total = 0;
  SIMPLE_DICE_TERM_RE.lastIndex = 0;
  let m;
  while ((m = SIMPLE_DICE_TERM_RE.exec(clean)) !== null) {
    const sign = m[1] === "-" ? -1 : 1;
    if (m[3]) {
      const cnt = clamp(Number(m[2] || 1) || 1, 1, 20);
      const faces = clamp(Number(m[3]) || 10, 2, 100);
      for (let i = 0; i < cnt; i++) total += sign * (Math.floor(Math.random() * faces) + 1);
    } else if (m[4]) total += sign * (Number(m[4]) || 0);
  }
  return Math.max(0, total);
}

async function _rollDamageFormula(formula, rollDamageFn = null) {
  const clean = String(formula || "").trim() || "1d10";
  if (typeof rollDamageFn === "function") return Math.max(0, Math.trunc(Number(await rollDamageFn(clean)) || 0));
  if (!SAFE_DICE_FORMULA_RE.test(clean)) return 0;
  if (typeof globalThis.Roll === "function") {
    try {
      const r = await new globalThis.Roll(clean).evaluate();
      return Math.max(0, Math.trunc(Number(r.total) || 0));
    } catch { return _evaluateSimpleDice(clean); }
  }
  return _evaluateSimpleDice(clean);
}

function _canMutateTarget(actor) {
  if (!actor) return false;
  const user = globalThis.game?.user;
  if (user) return Boolean(user.isGM || actor.isOwner === true);
  return actor.isOwner !== false;
}

/** Применяет последствия провала (состояние / усталость / урон) ко всем провалившим с проверкой прав. */
// Чат и диалог могут запустить один и тот же бросок одновременно.
let pendingFailures = Promise.resolve();

export function applyGroupSaveFailure(payload, options = {}) {
  const task = pendingFailures.then(() => _applyFailures(payload, options));
  pendingFailures = task.catch(() => {});
  return task;
}

function _failureTarget(entry) {
  return entry?.actor || resolveTokenActor({
    tokenUuid: entry?.tokenUuid || "", actorUuid: entry?.actorUuid || "",
    actorId: entry?.actorId || "", tokenId: entry?.tokenId || ""
  });
}

function _receipts(actor) {
  const ids = actor?.getFlag?.(NS, "groupSaveReceipts") ?? actor?.flags?.[NS]?.groupSaveReceipts;
  return Array.isArray(ids) ? ids : [];
}

function _alreadyApplied(payload) {
  return Boolean(payload?.saveId && Array.isArray(payload.failed) && payload.failed.length
    && payload.failed.every(entry => _receipts(_failureTarget(entry)).includes(payload.saveId)));
}

async function _applyFailures(payload, { rollDamageFn = null, applyDamageFn = null } = {}) {
  const applied = [];
  const skipped = [];
  const failAction = String(payload?.failAction || "none");
  const failedList = Array.isArray(payload?.failed) ? payload.failed : [];
  if (!failedList.length || failAction === "none") return { applied, skipped };

  const dmgHandler = typeof applyDamageFn === "function" ? applyDamageFn : applyDamageToActor;
  // Сначала независимые токены. Иначе изменение базового актора может
  // попасть в их начальную усталость, уровни состояний и отметки применения.
  const targets = failedList.map(entry => ({ entry, actor: _failureTarget(entry) }));
  targets.sort((a, b) => Number(!!b.actor?.isToken) - Number(!!a.actor?.isToken));
  const seen = new Set();
  for (const { entry, actor } of targets) {
    const fallbackName = String(entry?.name || entry?.actorId || "Цель");
    if (!actor || !_canMutateTarget(actor)) { skipped.push(fallbackName); continue; }

    const name = String(actor.name || fallbackName);
    const ids = _receipts(actor);
    const key = actor.uuid || actor;
    if (seen.has(key) || (payload.saveId && ids.includes(payload.saveId))) continue;
    seen.add(key);
    const receipt = payload.saveId
      ? { [`flags.${NS}.groupSaveReceipts`]: [...ids.slice(-39), payload.saveId] } : {};
    if (failAction === "condition") {
      const condKey = String(payload.failCondition || "").trim();
      const condDef = CONDITIONS_DEF[condKey];
      if (!condDef) { skipped.push(name); continue; }
      const patch = { ...receipt, [`system.conditions.${condKey}`]: true };
      const lvl = condDef.levelField;
      if (lvl) {
        const cur = Math.max(0, Number(actor.system?.conditions?.[lvl]) || 0);
        patch[`system.conditions.${lvl}`] = (condKey === "stunned" || lvl.endsWith("Rounds"))
          ? Math.max(cur, Math.max(1, Math.trunc(Number(payload.failRounds) || 1)))
          : Math.max(1, cur + 1);
      }
      const updated = await actor.update(patch);
      if (updated === null || (!updated && actor._source)) { skipped.push(name); continue; }
      applied.push(name);
    } else if (failAction === "fatigue") {
      const inc = Math.max(1, Math.trunc(Number(payload.failFatigue) || 1));
      const value = Math.max(0, Number(actor.system?.fatigue?.value) || 0) + inc;
      const updated = await actor.update({ ...receipt, "system.fatigue.value": value });
      if (updated === null || (!updated && actor._source)) { skipped.push(name); continue; }
      applied.push(name);
    } else if (failAction === "damage") {
      const rawDamage = await _rollDamageFormula(payload.failDamage || "1d10", rollDamageFn);
      await dmgHandler(actor, {
        rawDamage,
        penetration: Math.max(0, Math.trunc(Number(payload.failPen) || 0)),
        damageType: String(payload.failDmgType || "impact"),
        attackerName: String(payload.title || "Групповой спасбросок"),
        weaponName: String(payload.testLabel || ""),
        targetTokenUuid: String(entry?.tokenUuid || "")
      });
      if (payload.saveId && typeof actor.update === "function") await actor.update(receipt);
      applied.push(name);
    } else {
      skipped.push(name);
    }
  }

  if (applied.length > 0 && globalThis.ui?.notifications?.info) {
    globalThis.ui.notifications.info(`Групповой спасбросок: эффект применён (${applied.length}) — ${applied.join(", ")}.`);
  }
  return { applied, skipped };
}

function _collectDefaultCanvasTokens() {
  const controlled = globalThis.canvas?.tokens?.controlled || [];
  return controlled.length ? [...controlled] : [...(globalThis.game?.user?.targets || [])];
}

function _collectCombatHostileTokens() {
  const out = [];
  for (const c of (globalThis.game?.combat?.combatants || [])) {
    if (c?.isDefeated) continue;
    const tok = c?.token?.object || globalThis.canvas?.tokens?.get?.(c?.tokenId);
    if (tok?.actor && Number(tok?.document?.disposition ?? c?.token?.disposition) < 0) out.push(tok);
  }
  return out.length ? out : (globalThis.canvas?.tokens?.placeables || []).filter(t => t?.actor && !t.document?.hidden && Number(t.document?.disposition) < 0);
}

let _dialogInstance = null;

/** Диалог ГМа для групповых спасбросков (ApplicationV2 + HandlebarsApplicationMixin). */
export class GroupSavesDialog extends BaseGroupSavesApp {
  static DEFAULT_OPTIONS = {
    id: "wh-group-saves",
    classes: ["warhammer-dbc", "wh-cog", "wh-holo", "wh-group-saves"],
    window: { title: "Групповые спасброски ГМа", icon: "fa-solid fa-users-shield", resizable: true },
    position: { width: 650, height: 660 }
  };

  static PARTS = {
    main: { template: "systems/warhammer-dbc/templates/apps/group-saves.hbs", scrollable: [".gs-scroll"] }
  };

  constructor(opts = {}) {
    super(opts);
    this._state = this._createDefaultState("fear");
    this._participants = [];
    this._selectedKeys = new Set();
    this._lastResult = null;
    this._busy = false;
    this._abort = null;
    this.configure(opts);
  }

  _createDefaultState(presetKey = "fear") {
    const p = GROUP_SAVE_PRESETS[presetKey] || GROUP_SAVE_PRESETS.fear;
    return {
      presetKey: p.key, title: p.label, charKey: p.charKey, skillKey: p.skillKey, mod: p.mod,
      failAction: p.failAction, failCondition: p.failCondition || "stunned", failRounds: p.failRounds || 1,
      failFatigue: p.failFatigue || 1, failDamage: p.failDamage || "2d10+2", failPen: p.failPen || 0, failDmgType: p.failDmgType || "impact"
    };
  }

  applyPreset(presetKey) { this._state = this._createDefaultState(GROUP_SAVE_PRESETS[presetKey]?.key || "custom"); }

  setParticipants(tokens = [], actors = []) {
    this._participants = _dedupeParticipants(tokens, actors).map((e, idx) => {
      const td = e.token?.document ?? e.token;
      const key = String(td?.uuid || e.token?.uuid || e.actor?.uuid || e.actor?.id || `p-${idx}`);
      return {
        key, actor: e.actor, token: e.token,
        name: String(e.token?.name ?? td?.name ?? e.actor?.name ?? "Цель"),
        img: String(td?.texture?.src || e.actor?.img || "icons/svg/mystery-man.svg")
      };
    });
    this._selectedKeys = new Set(this._participants.map(p => p.key));
  }

  configure(opts = {}) {
    if (!opts || typeof opts !== "object") return;
    if (opts.presetKey && GROUP_SAVE_PRESETS[opts.presetKey]) this.applyPreset(opts.presetKey);
    const s = this._state;
    if (opts.charKey !== undefined) s.charKey = String(opts.charKey || s.charKey);
    if (opts.skillKey !== undefined) s.skillKey = String(opts.skillKey || "");
    if (opts.mod !== undefined && Number.isFinite(Number(opts.mod))) s.mod = Math.trunc(Number(opts.mod));
    for (const k of ["failAction", "failCondition", "failDamage", "failDmgType"]) {
      if (opts[k] !== undefined) s[k] = String(opts[k]);
    }
    if (opts.failRounds !== undefined) s.failRounds = Math.max(1, Math.trunc(Number(opts.failRounds) || 1));
    if (opts.failFatigue !== undefined) s.failFatigue = Math.max(1, Math.trunc(Number(opts.failFatigue) || 1));
    if (opts.failPen !== undefined) s.failPen = Math.max(0, Math.trunc(Number(opts.failPen) || 0));
    if (opts.title) s.title = String(opts.title);

    if ((Array.isArray(opts.tokens) && opts.tokens.length) || (Array.isArray(opts.actors) && opts.actors.length)) {
      this.setParticipants(opts.tokens || [], opts.actors || []);
    } else if (!this._participants.length) {
      this.setParticipants(_collectDefaultCanvasTokens(), []);
    }
  }

  async _prepareContext() {
    const st = this._state;
    const preset = GROUP_SAVE_PRESETS[st.presetKey] || GROUP_SAVE_PRESETS.custom;
    const participants = this._participants.map(p => ({ key: p.key, name: p.name, img: p.img, checked: this._selectedKeys.has(p.key) }));
    const condDef = CONDITIONS_DEF[st.failCondition];
    return {
      state: st,
      presetHint: preset.hint,
      presets: Object.values(GROUP_SAVE_PRESETS).map(p => ({ ...p, active: p.key === st.presetKey })),
      charOptions: Object.entries(CHARACTERISTICS).map(([key, c]) => ({ key, label: `${c.label} (${c.abbr})`, selected: key === st.charKey })),
      skillOptions: Object.entries(SKILLS_DEF).map(([key, s]) => ({
        key, label: `${s.label} (${(CHARACTERISTICS[s.char]?.abbr || s.char).toUpperCase()})`, selected: key === st.skillKey
      })),
      conditionOptions: Object.entries(CONDITIONS_DEF).map(([key, c]) => ({ key, label: c.label, selected: key === st.failCondition })),
      damageTypeOptions: Object.entries(DAMAGE_TYPES).map(([key, label]) => ({ key, label, selected: key === st.failDmgType })),
      participants,
      selectedCount: participants.filter(p => p.checked).length,
      hasParticipants: participants.length > 0,
      isConditionAction: st.failAction === "condition",
      isFatigueAction: st.failAction === "fatigue",
      isDamageAction: st.failAction === "damage",
      isNoneAction: st.failAction === "none",
      showRounds: st.failAction === "condition" && Boolean(condDef?.levelField?.endsWith("Rounds")),
      modSteps: [-30, -20, -10, 0, 10, 20].map(v => ({ val: v, label: formatSigned(v, { zero: "+0" }), active: st.mod === v })),
      lastResult: this._lastResult ? {
        passedCount: this._lastResult.passed.length,
        failedCount: this._lastResult.failed.length,
        canApply: this._lastResult.failed.length > 0 && this._lastResult.payload?.failAction !== "none" && !_alreadyApplied(this._lastResult.payload)
      } : null
    };
  }

  _onRender(context, options) {
    super._onRender?.(context, options);
    const el = this.element;
    if (!el) return;
    decorateCogFrame(el);
    this._abort?.abort();
    this._abort = typeof AbortController === "function" ? new AbortController() : null;
    const sig = this._abort ? { signal: this._abort.signal } : undefined;

    el.querySelectorAll("[data-gs-preset]").forEach(b => b.addEventListener("click", () => { this.applyPreset(b.dataset.gsPreset); this.render(); }, sig));
    el.querySelectorAll("[data-gs-mod]").forEach(b => b.addEventListener("click", () => { this._state.mod = Math.trunc(Number(b.dataset.gsMod) || 0); this.render(); }, sig));
    el.querySelectorAll("[data-gs-source]").forEach(b => b.addEventListener("click", () => {
      const src = b.dataset.gsSource;
      if (src === "controlled") this.setParticipants([...(globalThis.canvas?.tokens?.controlled || [])]);
      else if (src === "targets") this.setParticipants([...(globalThis.game?.user?.targets || [])]);
      else if (src === "hostiles") this.setParticipants(_collectCombatHostileTokens());
      else if (src === "all") this.setParticipants((globalThis.canvas?.tokens?.placeables || []).filter(t => t?.actor && !t.document?.hidden));
      this.render();
    }, sig));
    el.querySelectorAll("[data-gs-participant]").forEach(cb => cb.addEventListener("change", () => {
      if (cb.checked) this._selectedKeys.add(cb.dataset.gsParticipant);
      else this._selectedKeys.delete(cb.dataset.gsParticipant);
      const runBtn = el.querySelector("[data-gs-run]");
      if (runBtn) runBtn.textContent = `🎲 Бросить групповой тест (${this._selectedKeys.size})`;
    }, sig));

    const fields = [
      ["title", false, false], ["charKey", false, false], ["skillKey", false, true], ["mod", true, false],
      ["failAction", false, true], ["failCondition", false, true], ["failRounds", true, false],
      ["failFatigue", true, false], ["failDamage", false, false], ["failPen", true, false], ["failDmgType", false, false]
    ];
    for (const [key, numeric, rerender] of fields) {
      const node = el.querySelector(`[name="${key}"]`);
      if (!node) continue;
      node.addEventListener("change", () => {
        this._state[key] = numeric ? (Math.trunc(Number(node.value)) || 0) : String(node.value ?? "");
        if (key === "skillKey" && SKILLS_DEF[this._state.skillKey]) this._state.charKey = SKILLS_DEF[this._state.skillKey].char;
        if (rerender) this.render();
      }, sig);
    }

    el.querySelector("[data-gs-run]")?.addEventListener("click", async () => {
      if (this._busy) return;
      const chosen = this._participants.filter(p => this._selectedKeys.has(p.key));
      if (!chosen.length) return globalThis.ui?.notifications?.warn("Выберите хотя бы один токен для группового спасброска.");
      this._busy = true;
      try {
        this._lastResult = await runGroupSave({
          tokens: chosen.filter(p => p.token).map(p => p.token),
          actors: chosen.filter(p => !p.token).map(p => p.actor),
          ...this._state, postChat: true
        });
        this.render();
      } catch (err) { console.error("warhammer-dbc | GroupSavesDialog run:", err); globalThis.ui?.notifications?.error?.("Ошибка группового спасброска."); }
      finally { this._busy = false; }
    }, sig);

    const applyLastBtn = el.querySelector("[data-gs-apply-last]");
    applyLastBtn?.addEventListener("click", async () => {
      if (this._busy || !this._lastResult?.payload) return;
      this._busy = true;
      try {
        const { skipped } = await applyGroupSaveFailure(this._lastResult.payload);
        applyLastBtn.disabled = !skipped.length;
      }
      catch (err) { console.error("warhammer-dbc | GroupSavesDialog apply:", err); globalThis.ui?.notifications?.error?.("Ошибка применения спасброска."); }
      finally { this._busy = false; }
    }, sig);
  }

  _onClose(options) {
    this._abort?.abort();
    this._abort = null;
    this._participants = [];
    this._selectedKeys.clear();
    this._lastResult = null;
    if (_dialogInstance === this) _dialogInstance = null;
    return super._onClose?.(options);
  }
}


/** Открывает (или обновляет) диалог групповых спасбросков ГМа. */
export function openGroupSaveDialog(opts = {}) {
  if (globalThis.game?.user && !globalThis.game.user.isGM) {
    globalThis.ui?.notifications?.warn?.("Групповые спасброски доступны только Мастеру (ГМу).");
    return null;
  }
  if (!_dialogInstance) _dialogInstance = new GroupSavesDialog(opts);
  else _dialogInstance.configure(opts);
  _dialogInstance.render?.({ force: true });
  return _dialogInstance;
}

/** Привязывает 1-клик кнопку `.wh-group-apply-btn` в сообщениях чата. */
export function bindGroupSaveChatHandlers(html, message = null) {
  const root = _unwrapHtmlRoot(html);
  if (!root) return;
  root.querySelectorAll(".wh-group-apply-btn").forEach(btn => {
    if (btn.dataset.whGsBound === "1") return;
    btn.dataset.whGsBound = "1";
    const saved = message?.getFlag?.(NS, "groupSave") ?? message?.flags?.[NS]?.groupSave;
    if (_alreadyApplied(saved)) {
      btn.disabled = true;
      btn.textContent = `✓ Применено (${saved.failed.length})`;
      return;
    }
    btn.addEventListener("click", async (ev) => {
      ev.preventDefault();
      if (btn.disabled || btn.dataset.busy === "1") return;
      let payload = message?.getFlag?.(NS, "groupSave") ?? message?.flags?.[NS]?.groupSave ?? null;
      if (!payload && btn.dataset.groupSave) {
        try { payload = JSON.parse(btn.dataset.groupSave); } catch { payload = null; }
      }
      if (!payload) return;
      btn.dataset.busy = "1";
      try {
        const res = await applyGroupSaveFailure(payload);
        if (!res.skipped.length) {
          btn.disabled = true;
          btn.textContent = `✓ Применено (${payload.failed.length})`;
        } else if (res.skipped.length > 0) {
          globalThis.ui?.notifications?.warn("Недостаточно прав (нужен ГМ или владелец целей) или цели не найдены.");
        }
      } catch (err) {
        console.error("warhammer-dbc | group-saves chat apply:", err);
        globalThis.ui?.notifications?.error?.("Ошибка применения группового спасброска.");
      } finally { delete btn.dataset.busy; }
    });
  });
}
