// module/apps/gm-swarm.mjs
// Инструментарий ГМа для отрядов: единый залп толпы (лидер + бонус толпы +10/2 ассистентов),
// массовый урон/состояние по выделенным токенам, авто-нумерация и ±HP вариация.

import { NS, esc } from "../helpers/html.mjs";
import { batchUpdateActors } from "../helpers/batch-update.mjs";
import { ensureStyle } from "../helpers/lazy-css.mjs";
import { evalTest } from "../helpers/test.mjs";
import { chatMode, applyChatMode, _degWord, actorItemsArray } from "../helpers/utils.mjs";
import { CONDITIONS_DEF } from "../constants/conditions.mjs";
import { DAMAGE_TYPES } from "../constants/items.mjs";
import { HIT_LOCATIONS } from "../constants/combat.mjs";
import { applyDamageToActor } from "../combat/damage.mjs";
import { WH_STATUSES } from "../combat/statuses.mjs";
import { decorateCogFrame } from "../sheets/v2/cog-chrome.mjs";

const _api = globalThis.foundry?.applications?.api || {};
const BaseApp = (_api.ApplicationV2 && _api.HandlebarsApplicationMixin)
  ? _api.HandlebarsApplicationMixin(_api.ApplicationV2) : class {};

export const SWARM_CALLSIGNS = Object.freeze([
  "Альфа", "Бета", "Гамма", "Дельта", "Эпсилон", "Зета",
  "Эта", "Тета", "Йота", "Каппа", "Лямбда", "Сигма", "Омега"
]);

export const BATCH_CONDITIONS = Object.freeze([
  { key: "pinned", label: "Подавлен", hasRounds: false },
  { key: "prone", label: "Лежит", hasRounds: false },
  { key: "stunned", label: "Оглушён", hasRounds: true },
  { key: "blinded", label: "Ослеплён", hasRounds: true },
  { key: "burning", label: "Горит", hasRounds: false },
  { key: "bleeding", label: "Кровотечение", hasRounds: false },
  { key: "deafened", label: "Оглох", hasRounds: false },
  { key: "shaken", label: "Шок", hasRounds: false },
  { key: "poisoned", label: "Отравлен", hasRounds: false },
  { key: "frenzied", label: "Ярость", hasRounds: false },
  { key: "unconscious", label: "Без сознания", hasRounds: false },
  { key: "helpless", label: "Беспомощен", hasRounds: false }
]);

const VALID_BATCH_KEYS = new Set([...BATCH_CONDITIONS.map(c => c.key), ...WH_STATUSES.map(s => s.key).filter(Boolean)]);
const HIT_LOC_OPTIONS = Object.freeze(["Торс", "Голова", "Правая Рука", "Левая Рука", "Правая Нога", "Левая Нога"]);

/** Преобразование положительного целого в римские цифры (1..399). */
export function toRoman(num) {
  let n = Math.max(1, Math.min(399, Math.trunc(Number(num) || 1)));
  const pairs = [[100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];
  let out = "";
  for (const [val, sym] of pairs) while (n >= val) { out += sym; n -= val; }
  return out;
}

function _stripNumberSuffix(rawName) {
  let s = String(rawName || "").trim().replace(/\s+#\d+$/, "").replace(/\s+[IVXLC]+$/, "").trim();
  for (const cs of SWARM_CALLSIGNS) {
    if (s.endsWith(` ${cs}`)) { s = s.slice(0, -(cs.length + 1)).trim(); break; }
  }
  return s || "Боец";
}

const _extractAttackerActor = (e) => e?.actor ?? e?.document?.actor ?? e ?? null;

function _readStat(entry, actor, statKey) {
  const fromSys = Number(actor?.system?.characteristics?.[statKey]?.total);
  if (Number.isFinite(fromSys) && fromSys > 0) return Math.trunc(fromSys);
  const direct = Number(entry?.[statKey] ?? actor?.[statKey]);
  return Number.isFinite(direct) && direct > 0 ? Math.trunc(direct) : 30;
}

function _pickLeadWeapon(actor, mode) {
  const items = actorItemsArray(actor).filter(i => i?.type === "weapon");
  if (!items.length) return null;
  const wantMelee = mode === "melee";
  const match = (w) => wantMelee ? w.system?.weaponClass === "melee" : w.system?.weaponClass !== "melee";
  return items.find(w => w.system?.equipped && match(w)) || items.find(match) || items.find(w => w.system?.equipped) || items[0];
}

/** Расчёт попаданий залпа: `1 + floor(dos / 2) + floor((count - 1) / 2)`, макс. `count * 2`. */
export function computeSwarmVolleyHits(dos, count) {
  const n = Math.max(0, Math.trunc(Number(count) || 0));
  const d = Math.trunc(Number(dos) || 0);
  if (n <= 0 || d <= 0) return 0;
  return Math.max(1, Math.min(n * 2, 1 + Math.floor(d / 2) + Math.floor((n - 1) / 2)));
}

/** Чистый расчёт плана залпа отряда (100% Node-testable). */
export function computeSwarmVolleyPlan({
  attackers = [], mode = "ranged", extraMod = 0, weaponName = "",
  damageFormula = "", penetration = null, damageType = "", maxMobBonus = 30
} = {}) {
  const effMode = mode === "melee" ? "melee" : "ranged";
  const statKey = effMode === "melee" ? "ws" : "bs";
  const list = Array.isArray(attackers) ? attackers.filter(Boolean) : [...(attackers || [])].filter(Boolean);

  const normalized = list.map((entry, idx) => {
    const actor = _extractAttackerActor(entry);
    const tokDoc = entry?.document ?? (entry?.documentName === "Token" ? entry : actor?.token);
    return {
      index: idx,
      name: String(entry?.name || tokDoc?.name || actor?.name || `Боец ${idx + 1}`),
      stat: _readStat(entry, actor, statKey),
      actorId: String(actor?.id || entry?.id || ""),
      actorUuid: String(actor?.uuid || ""),
      tokenUuid: String(tokDoc?.uuid || entry?.uuid || ""),
      actor
    };
  });

  const count = normalized.length;
  const assistingCount = Math.max(0, count - 1);
  const cap = Math.max(0, Math.trunc(Number(maxMobBonus) || 0));
  const mobBonus = Math.min(cap, Math.floor(assistingCount / 2) * 10);
  const modNum = Math.trunc(Number(extraMod) || 0);

  let lead = normalized[0] || null;
  for (let i = 1; i < normalized.length; i++) if (normalized[i].stat > lead.stat) lead = normalized[i];

  const leadWeapon = lead?.actor ? _pickLeadWeapon(lead.actor, effMode) : null;
  const baseStat = lead ? lead.stat : 30;
  const threshold = baseStat + mobBonus + modNum;
  const effWeaponName = String(weaponName || "").trim() || String(leadWeapon?.name || "").trim() || (effMode === "melee" ? "Натиск отряда" : "Залп отряда");
  const effDamageFormula = String(damageFormula || "").trim() || String(leadWeapon?.system?.damage || "").trim() || "1d10+3";
  const hasPenArg = penetration !== null && penetration !== undefined && penetration !== "" && Number.isFinite(Number(penetration));
  const effPen = Math.max(0, Math.trunc(hasPenArg ? Number(penetration) : (Number(leadWeapon?.system?.penetration) || 0)));
  const rawDt = String(damageType || leadWeapon?.system?.damageType || "impact").trim().toLowerCase();
  const effDamageType = DAMAGE_TYPES[rawDt] ? rawDt : "impact";

  return {
    count, assistingCount, mode: effMode, statKey,
    lead: lead ? { name: lead.name, stat: lead.stat, actorId: lead.actorId, actorUuid: lead.actorUuid, tokenUuid: lead.tokenUuid } : null,
    attackers: normalized.map(({ actor: _a, ...rest }) => rest),
    baseStat, mobBonus, maxMobBonus: cap, extraMod: modNum, threshold,
    weaponName: effWeaponName, damageFormula: effDamageFormula, penetration: effPen, damageType: effDamageType,
    hitCap: count > 0 ? count * 2 : 0,
    previewHitsDos1: computeSwarmVolleyHits(1, count),
    previewHitsDos3: computeSwarmVolleyHits(3, count),
    previewHitsDos5: computeSwarmVolleyHits(5, count),
    computeHits: (dos) => computeSwarmVolleyHits(dos, count)
  };
}

/** Чистый планировщик авто-нумерации и ±HP вариативности токенов (100% Node-testable). */
export function planBatchTokenVariation(tokens = [], {
  baseName = "", hpJitterPct = 15, numberStyle = "hash", rng = Math.random
} = {}) {
  const list = Array.isArray(tokens) ? tokens.filter(Boolean) : [...(tokens || [])].filter(Boolean);
  const pct = Math.max(0, Math.min(50, Number(hpJitterPct) || 0));
  const style = ["hash", "roman", "callsign"].includes(numberStyle) ? numberStyle : "hash";
  const forcedBase = String(baseName || "").trim();
  const rand = typeof rng === "function" ? rng : Math.random;

  return list.map((tok, i) => {
    const doc = tok?.document ?? tok;
    const actor = tok?.actor ?? doc?.actor ?? null;
    const oldName = String(doc?.name || tok?.name || actor?.name || `Боец ${i + 1}`);
    const stem = forcedBase || _stripNumberSuffix(oldName);
    let suffix = `#${i + 1}`;
    if (style === "roman") suffix = toRoman(i + 1);
    else if (style === "callsign") {
      const cs = SWARM_CALLSIGNS[i % SWARM_CALLSIGNS.length];
      const cyc = Math.floor(i / SWARM_CALLSIGNS.length);
      suffix = cyc > 0 ? `${cs}-${cyc + 1}` : cs;
    }

    const isLinked = doc?.actorLink === true;
    const rawMax = Number(actor?.system?.wounds?.max);
    const rawVal = Number(actor?.system?.wounds?.value);
    const oldWoundsMax = Number.isFinite(rawMax) && rawMax > 0 ? Math.trunc(rawMax)
      : (Number.isFinite(rawVal) && rawVal > 0 ? Math.trunc(rawVal) : 10);
    const oldWoundsVal = Number.isFinite(rawVal) && rawVal >= 0 ? Math.trunc(rawVal) : oldWoundsMax;

    let newWoundsMax = oldWoundsMax;
    let newWoundsVal = oldWoundsVal;
    if (!isLinked && pct > 0) {
      const u = Math.max(0, Math.min(1, Number(rand()) || 0));
      newWoundsMax = Math.max(1, Math.round(oldWoundsMax * (1 + ((u * 2 - 1) * (pct / 100)))));
      newWoundsVal = oldWoundsVal >= oldWoundsMax
        ? newWoundsMax
        : Math.max(1, Math.min(newWoundsMax, Math.round(newWoundsMax * (oldWoundsVal / Math.max(1, oldWoundsMax)))));
    }

    return {
      index: i, tokenId: String(doc?.id || tok?.id || ""), tokenUuid: String(doc?.uuid || tok?.uuid || ""),
      oldName, newName: `${stem} ${suffix}`.trim(), isLinked,
      oldWoundsMax, oldWoundsVal, newWoundsMax, newWoundsVal, deltaMax: newWoundsMax - oldWoundsMax
    };
  });
}

async function _evalRoll(formula, rollFn = null) {
  if (typeof rollFn === "function") {
    const out = await rollFn(formula);
    if (out && typeof out === "object" && Number.isFinite(Number(out.total))) return { total: Number(out.total), rollObj: out };
    return { total: Math.max(0, Math.trunc(Number(out) || 0)), rollObj: null };
  }
  if (typeof globalThis.Roll === "function") {
    try {
      const r = await new globalThis.Roll(String(formula || "1d10")).evaluate();
      return { total: Math.max(0, Number(r.total) || 0), rollObj: r };
    } catch { /* fall back to safe regex parser */ }
  }
  const m = String(formula || "1d10").trim().match(/^(\d+)d(\d+)(?:\s*([+-])\s*(\d+))?$/i);
  if (m) {
    let sum = m[4] ? (m[3] === "-" ? -parseInt(m[4], 10) : parseInt(m[4], 10)) : 0;
    for (let i = 0; i < Math.max(1, parseInt(m[1], 10)); i++) sum += Math.floor(Math.random() * Math.max(2, parseInt(m[2], 10))) + 1;
    return { total: Math.max(0, sum), rollObj: null };
  }
  return { total: Math.max(0, parseInt(formula, 10) || 1), rollObj: null };
}

function _locFromD100(rv) {
  const s = String(Math.max(1, Math.min(100, Math.trunc(Number(rv) || 50)))).padStart(2, "0");
  const rev = rv === 100 ? 100 : Math.max(1, Math.min(100, parseInt(s.split("").reverse().join(""), 10) || 50));
  return { locRoll: rev, primaryLoc: HIT_LOCATIONS.find(l => rev >= l.min && rev <= l.max)?.label || "Торс" };
}

function _isGmAllowed() {
  if (globalThis.game?.user && !globalThis.game.user.isGM) {
    globalThis.ui?.notifications?.warn?.("Инструмент «Залп отряда и массовые действия» доступен только Мастеру (ГМу).");
    return false;
  }
  return true;
}

/** Проводит единый залп отряда и публикует совместимую карточку чата. */
export async function executeSwarmVolley({
  attackers = null, targetToken = null, mode = "ranged", extraMod = 0, weaponName = "",
  damageFormula = "", penetration = null, damageType = "", maxMobBonus = 30, rollFn = null, silent = false
} = {}) {
  if (!_isGmAllowed()) return { ok: false, reason: "gm-only" };
  const plan = computeSwarmVolleyPlan({
    attackers: attackers ?? (globalThis.canvas?.tokens?.controlled || []),
    mode, extraMod, weaponName, damageFormula, penetration, damageType, maxMobBonus
  });
  if (plan.count <= 0) {
    globalThis.ui?.notifications?.warn?.("Выберите хотя бы один токен атакующего отряда на сцене.");
    return { ok: false, reason: "no-attackers", plan };
  }

  const tgt = targetToken || [...(globalThis.game?.user?.targets ?? [])][0] || null;
  const tgtDoc = tgt?.document ?? tgt;
  const targetName = String(tgtDoc?.name || tgt?.actor?.name || "");
  const targetUuid = String(tgtDoc?.uuid || "");

  const atkRollRes = await _evalRoll("1d100", rollFn);
  const rv = Math.max(1, Math.min(100, Math.trunc(atkRollRes.total || 1)));
  const test = evalTest(rv, plan.threshold);
  const hitsCount = test.success ? computeSwarmVolleyHits(test.deg, plan.count) : 0;
  const { locRoll, primaryLoc } = _locFromD100(rv);
  const isMelee = plan.mode === "melee";
  const dtLabel = DAMAGE_TYPES[plan.damageType] || plan.damageType;

  const hits = [];
  const rolls = atkRollRes.rollObj ? [atkRollRes.rollObj] : [];
  for (let i = 0; i < hitsCount; i++) {
    const dr = await _evalRoll(plan.damageFormula, rollFn);
    if (dr.rollObj) rolls.push(dr.rollObj);
    hits.push({ index: i + 1, total: Math.max(0, Math.trunc(dr.total)), loc: i < 2 ? primaryLoc : "Торс" });
  }

  const leadName = plan.lead?.name || "Отряд";
  const leadTokenUuid = plan.lead?.tokenUuid || "";
  const modeLbl = isMelee ? "Натиск отряда (Ближний бой)" : "Залп отряда (Стрельба)";
  const outcomeHtml = test.success
    ? `<span class="roll-success">Попадание — ${test.deg} ${_degWord(test.deg)} (${hitsCount} попадан${hitsCount === 1 ? "ие" : hitsCount < 5 ? "ия" : "ий"})</span>`
    : `<span class="roll-failure">Промах — ${test.deg} ${_degWord(test.deg)}</span>`;

  const hitLinesHtml = hits.map(h => `<div class="roll-hit-line"><span class="roll-hit-idx">Попадание ${h.index}</span><span class="roll-hit-dmg">${h.total}</span><span class="roll-hit-loc">${esc(h.loc)}</span></div>`).join("");
  const dodgeMod = test.critSuccess ? -30 : 0;
  const defenseHtml = hitsCount > 0 ? `<div class="roll-defense-section"><div class="roll-section-head">Защита цели <span class="roll-head-hint">— выберите токен защищающегося</span></div><div class="roll-defense-btns">
    <button class="wh-dodge-btn" type="button" data-extra-mod="${dodgeMod}" data-hits="${hitsCount}" data-cost="1">Уклонение${dodgeMod ? ` (${dodgeMod})` : ""}</button>
    ${isMelee ? `<button class="wh-parry-btn" type="button" data-extra-mod="${dodgeMod}" data-hits="${hitsCount}" data-cost="1">Парирование${dodgeMod ? ` (${dodgeMod})` : ""}</button>` : `<button class="wh-parry-btn wh-dodge-disabled" disabled>Парирование (невозможно — залп)</button>`}
  </div></div>` : "";

  const dmgBtnsHtml = hits.map(h => `<button class="wh-apply-dmg-btn" type="button" data-damage="${h.total}" data-penetration="${plan.penetration}" data-damage-type="${esc(plan.damageType)}" data-hit-location="${esc(h.loc)}" data-weapon-name="${esc(plan.weaponName)}" data-attacker="${esc(`${leadName} (×${plan.count})`)}" data-attacker-token="${esc(leadTokenUuid)}" data-is-melee="${isMelee ? 1 : 0}" data-natural-roll="${rv}">Применить урон ${h.index}: <b>${h.total}</b> → ${esc(h.loc)}</button>`).join("");
  const applySectionHtml = hitsCount > 0 ? `<div class="roll-apply-dmg-section"><div class="roll-section-head">Применить к цели <span class="roll-head-hint">— ${targetUuid ? "цель запомнена" : "выберите токен"}</span></div>${dmgBtnsHtml}${hitsCount > 1 ? `<button class="wh-apply-all-btn" type="button">Применить всё (${hitsCount})</button>` : ""}<button class="wh-auto-resolve-btn" type="button">⚡ Авто-резолв</button></div>` : "";

  const chatHtml = `<div class="wh-roll-result wh-swarm-card">
    <div class="roll-header">Залп отряда (×${plan.count}) — ${esc(plan.weaponName)}</div>
    <div class="roll-threshold">Ведущий: <b>${esc(leadName)}</b> (${plan.statKey.toUpperCase()} ${plan.baseStat}) + отряд <b>+${plan.mobBonus}</b>${plan.extraMod ? ` · мод. <b>${plan.extraMod > 0 ? `+${plan.extraMod}` : plan.extraMod}</b>` : ""}</div>
    <div class="roll-statline"><span class="roll-stat"><label>Порог</label><b>${plan.threshold}</b></span><span class="roll-stat"><label>Режим</label><b>${esc(modeLbl)}</b></span><span class="roll-stat"><label>Бросок</label><b>${rv}</b></span></div>
    <div class="roll-outcome">${outcomeHtml}</div>
    ${targetName ? `<div class="roll-target-line"><i class="fa-solid fa-crosshairs" aria-hidden="true"></i> Цель: <b>${esc(targetName)}</b></div>` : ""}
    ${hitsCount > 0 ? `<div class="roll-location">Место попадания: <b>${esc(primaryLoc)}</b> (${locRoll})</div><div class="roll-damage-section"><div class="roll-section-head">Урон залпа (${esc(plan.damageFormula)})</div><div class="roll-damage-meta">${esc(dtLabel)} · Пробитие ${plan.penetration}</div>${hitLinesHtml}</div>` : ""}
    ${defenseHtml}${applySectionHtml}
  </div>`;

  let message = null;
  if (!silent && typeof globalThis.ChatMessage?.create === "function") {
    const modeCfg = typeof globalThis.game !== "undefined" ? chatMode() : "public";
    const msgData = applyChatMode({
      speaker: { alias: `${leadName} (Отряд ×${plan.count})` },
      content: chatHtml,
      ...(rolls.length ? { rolls } : {}),
      ...(globalThis.CONFIG?.sounds?.dice ? { sound: globalThis.CONFIG.sounds.dice } : {})
    }, modeCfg);
    msgData.flags = {
      ...(msgData.flags || {}),
      [NS]: {
        attack: { actorId: plan.lead?.actorId || "", actorUuid: plan.lead?.actorUuid || "", tokenUuid: leadTokenUuid, charKey: plan.statKey, melee: isMelee, hit: hitsCount > 0, threshold: plan.threshold, rofMode: "swarm", swarmCount: plan.count, weaponName: plan.weaponName },
        targets: targetUuid ? [targetUuid] : [],
        swarmVolley: { count: plan.count, mode: plan.mode, hitsCount, mobBonus: plan.mobBonus, leadName, weaponName: plan.weaponName }
      }
    };
    message = await globalThis.ChatMessage.create(msgData);
  }
  return { ok: true, plan, roll: rv, test, hitsCount, hits, chatHtml, message };
}

/** Применяет состояние или брошенный урон ко ВСЕМ выбранным токенам в 1 клик (только ГМ). */
export async function applyBatchDamageOrCondition({
  tokens = null, kind = "condition", conditionKey = "pinned", rounds = 1, remove = false,
  damageFormula = "1d10", penetration = 0, damageType = "impact", hitLocation = "Торс",
  rollPerToken = false, label = "", rollFn = null
} = {}) {
  if (!_isGmAllowed()) return { ok: false, reason: "gm-only" };
  const selected = tokens ?? globalThis.canvas?.tokens?.controlled ?? [];
  const seen = new Set();
  const list = [...selected].filter(tok => {
    if (!tok) return false;
    const doc = tok.document ?? tok;
    const actor = tok.actor ?? doc.actor ?? tok;
    const key = doc.actorLink === false ? (doc.uuid || doc) : (actor.uuid || actor.id || actor);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  if (!list.length) {
    globalThis.ui?.notifications?.warn?.("Выберите токены на сцене для массового применения.");
    return { ok: false, reason: "no-tokens", appliedCount: 0, results: [] };
  }

  const results = [];
  if (kind === "damage") {
    const effPen = Math.max(0, Math.trunc(Number(penetration) || 0));
    const effDt = DAMAGE_TYPES[damageType] ? damageType : "impact";
    const effLoc = String(hitLocation || "Торс");
    const shared = rollPerToken ? null : await _evalRoll(damageFormula, rollFn);
    for (const tok of list) {
      const actor = tok?.actor ?? tok?.document?.actor ?? tok;
      if (!actor) continue;
      const dmgVal = Math.max(0, Math.trunc((shared ?? (await _evalRoll(damageFormula, rollFn))).total));
      const res = await applyDamageToActor(actor, {
        rawDamage: dmgVal, penetration: effPen, damageType: effDt, hitLocation: effLoc,
        attackerName: label || "Массовый эффект (ГМ)", weaponName: label || `Массовый урон (${damageFormula})`,
        targetTokenUuid: String(tok?.document?.uuid || tok?.uuid || "")
      });
      results.push({ actorId: actor.id || "", name: actor.name || "", rawDamage: dmgVal, result: res });
    }
    return { ok: true, kind: "damage", appliedCount: results.length, sharedRoll: shared?.total ?? null, results };
  }

  const key = String(conditionKey || "pinned").trim();
  if (!VALID_BATCH_KEYS.has(key)) return { ok: false, reason: "invalid-condition", appliedCount: 0, results: [] };
  const roundsNum = Math.max(1, Math.trunc(Number(rounds) || 1));
  const condMeta = BATCH_CONDITIONS.find(c => c.key === key);
  const affectedNames = [];

  const batchEntries = [];
  const metaByActor = new Map();
  for (const tok of list) {
    const actor = tok?.actor ?? tok?.document?.actor ?? tok;
    if (!actor || typeof actor.update !== "function") continue;
    const patch = key === "shaken"
      ? { [`flags.${NS}.shaken`]: !remove }
      : { [`system.conditions.${key}`]: !remove };
    const field = CONDITIONS_DEF[key]?.levelField;
    if (field) {
      const current = Number(actor.system?.conditions?.[field]) || 0;
      patch[`system.conditions.${field}`] = remove ? 0 : Math.max(current, condMeta?.hasRounds ? roundsNum : 1);
    }
    batchEntries.push({ actor, patch });
    metaByActor.set(actor, String(tok?.name || tok?.document?.name || actor.name || "Токен"));
  }
  const updatedActors = await batchUpdateActors(batchEntries);
  for (const actor of updatedActors) {
    const nm = metaByActor.get(actor) || actor.name || "Токен";
    affectedNames.push(nm);
    results.push({ actorId: actor.id || "", name: nm, conditionKey: key, active: !remove });
  }

  if (affectedNames.length && typeof globalThis.ChatMessage?.create === "function") {
    const modeCfg = typeof globalThis.game !== "undefined" ? chatMode() : "public";
    const title = `${remove ? "Снято состояние" : "Наложено состояние"}: ${condMeta?.label || key}${!remove && condMeta?.hasRounds ? ` (${roundsNum} р.)` : ""}`;
    await globalThis.ChatMessage.create(applyChatMode({
      speaker: { alias: "Мастер (Массовый эффект)" },
      content: `<div class="wh-roll-result"><div class="roll-header">${esc(title)}</div><div class="roll-threshold">Затронуто токенов (<b>${affectedNames.length}</b>): ${affectedNames.map(esc).join(", ")}</div></div>`
    }, modeCfg));
  }
  return { ok: true, kind: "condition", conditionKey: key, active: !remove, appliedCount: results.length, results };
}

/** Применяет пакетную нумерацию и ±HP вариативность (HP меняется только у unlinked токенов). */
export async function applyBatchTokenVariation(tokens = null, opts = {}) {
  if (!_isGmAllowed()) return { ok: false, reason: "gm-only", updatedCount: 0, hpUpdatedCount: 0, plan: [] };
  const list = Array.isArray(tokens) ? tokens.filter(Boolean) : [...(tokens ?? globalThis.canvas?.tokens?.controlled ?? [])].filter(Boolean);
  if (!list.length) {
    globalThis.ui?.notifications?.warn?.("Выберите токены на сцене для нумерации и вариации HP.");
    return { ok: false, reason: "no-tokens", updatedCount: 0, hpUpdatedCount: 0, plan: [] };
  }

  const plan = planBatchTokenVariation(list, opts);
  const scene = list[0]?.document?.parent ?? list[0]?.parent ?? null;
  const nameUpdates = [];
  for (let i = 0; i < list.length; i++) {
    const doc = list[i]?.document ?? list[i];
    if (!doc || !plan[i]) continue;
    if (doc.id && scene && typeof scene.updateEmbeddedDocuments === "function") nameUpdates.push({ _id: doc.id, name: plan[i].newName });
    else if (typeof doc.update === "function") await doc.update({ name: plan[i].newName });
  }
  if (nameUpdates.length && scene && typeof scene.updateEmbeddedDocuments === "function") {
    await scene.updateEmbeddedDocuments("Token", nameUpdates);
  }

  const hpBatch = [];
  for (let i = 0; i < list.length; i++) {
    const actor = list[i]?.actor ?? list[i]?.document?.actor ?? null;
    const item = plan[i];
    if (!actor || !item || item.isLinked || item.deltaMax === 0 || typeof actor.update !== "function") continue;
    hpBatch.push({ actor, patch: { "system.wounds.max": item.newWoundsMax, "system.wounds.value": item.newWoundsVal } });
  }
  const hpUpdatedCount = (await batchUpdateActors(hpBatch)).length;

  globalThis.ui?.notifications?.info?.(`Обновлено токенов: ${plan.length}${hpUpdatedCount ? ` (вариация HP: ${hpUpdatedCount})` : ""}.`);
  return { ok: true, updatedCount: plan.length, hpUpdatedCount, plan };
}

// ── Reliquary AppV2: GmSwarmDialog ──────────────────────────────────────────

let _swarmInst = null;

export class GmSwarmDialog extends BaseApp {
  static DEFAULT_OPTIONS = {
    id: "wh-gm-swarm",
    classes: ["warhammer-dbc", "wh-cog", "wh-holo", "wh-gm-swarm"],
    window: { title: "Залп отряда и Массовые действия ГМа", resizable: true, icon: "fa-solid fa-users-rays" },
    position: { width: 780, height: 640 }
  };

  static PARTS = { main: { template: "systems/warhammer-dbc/templates/apps/gm-swarm.hbs" } };

  constructor(opts = {}) {
    super(opts);
    this._tab = opts.tab || "volley";
    this._volley = { mode: "ranged", extraMod: 0, weaponName: "", damageFormula: "", penetration: "", damageType: "impact" };
    this._batch = { kind: "condition", conditionKey: "pinned", rounds: 1, remove: false, damageFormula: "1d10+2", penetration: 0, damageType: "impact", hitLocation: "Торс", rollPerToken: false, label: "" };
    this._variation = { baseName: "", hpJitterPct: 15, numberStyle: "hash" };
    this._busy = false;
    this._abort = null;
  }

  _selectedTokens() { return [...(globalThis.canvas?.tokens?.controlled || [])]; }

  async _prepareContext() {
    await ensureStyle("gm-swarm");
    const selected = this._selectedTokens();
    const targetTok = [...(globalThis.game?.user?.targets ?? [])][0] || null;
    const plan = computeSwarmVolleyPlan({
      attackers: selected, ...this._volley,
      penetration: this._volley.penetration === "" ? null : Number(this._volley.penetration)
    });
    let seed = 0.25;
    const varPlan = planBatchTokenVariation(selected, { ...this._variation, rng: () => { seed = (seed + 0.37) % 1; return seed; } });
    const damageTypes = Object.entries(DAMAGE_TYPES).map(([key, label]) => ({
      key, label, selectedVolley: key === plan.damageType, selectedBatch: key === this._batch.damageType
    }));

    return {
      isGM: Boolean(globalThis.game?.user?.isGM), tab: this._tab,
      isVolley: this._tab === "volley", isBatch: this._tab === "batch", isVariation: this._tab === "variation",
      selectedCount: selected.length, hasSelection: selected.length > 0,
      targetName: targetTok?.name || targetTok?.document?.name || "",
      volley: this._volley, plan, isRanged: this._volley.mode === "ranged", isMelee: this._volley.mode === "melee",
      batch: this._batch, isBatchCondition: this._batch.kind === "condition", isBatchDamage: this._batch.kind === "damage",
      conditions: BATCH_CONDITIONS.map(c => ({ ...c, selected: c.key === this._batch.conditionKey })),
      selectedConditionHasRounds: Boolean(BATCH_CONDITIONS.find(c => c.key === this._batch.conditionKey)?.hasRounds),
      hitLocations: HIT_LOC_OPTIONS.map(loc => ({ value: loc, selected: loc === this._batch.hitLocation })),
      damageTypes, variation: this._variation, varPlan,
      varStyles: [
        { key: "hash", label: "Номер (#1, #2, #3)", selected: this._variation.numberStyle === "hash" },
        { key: "roman", label: "Римские (I, II, III)", selected: this._variation.numberStyle === "roman" },
        { key: "callsign", label: "Позывные (Альфа, Бета…)", selected: this._variation.numberStyle === "callsign" }
      ]
    };
  }

  _onRender(context, options) {
    super._onRender(context, options);
    decorateCogFrame(this.element);
    const el = this.element;
    if (!el) return;
    this._abort?.abort();
    this._abort = typeof AbortController === "function" ? new AbortController() : null;
    const sig = this._abort ? { signal: this._abort.signal } : undefined;

    el.querySelectorAll("[data-gms-tab]").forEach(btn => btn.addEventListener("click", () => { this._tab = btn.dataset.gmsTab || "volley"; this.render(); }, sig));
    el.querySelector('[data-gms-act="refresh"]')?.addEventListener("click", () => this.render(), sig);

    el.querySelectorAll("[data-v-field]").forEach(inp => {
      const sync = () => { const k = inp.dataset.vField; this._volley[k] = k === "extraMod" ? (parseInt(inp.value, 10) || 0) : inp.value; };
      inp.addEventListener("input", sync, sig);
      inp.addEventListener("change", () => { sync(); this.render(); }, sig);
    });
    el.querySelectorAll("[data-b-field]").forEach(inp => inp.addEventListener("change", () => {
      const k = inp.dataset.bField;
      this._batch[k] = inp.type === "checkbox" ? Boolean(inp.checked) : ((k === "rounds" || k === "penetration") ? (parseInt(inp.value, 10) || 0) : inp.value);
      this.render();
    }, sig));
    el.querySelectorAll("[data-var-field]").forEach(inp => inp.addEventListener("change", () => {
      const k = inp.dataset.varField;
      this._variation[k] = k === "hpJitterPct" ? Math.max(0, Math.min(50, parseInt(inp.value, 10) || 0)) : inp.value;
      this.render();
    }, sig));

    const run = async (fn) => {
      if (this._busy) return;
      this._busy = true;
      try { await fn(); }
      catch (err) { console.error("warhammer-dbc | GmSwarmDialog:", err); globalThis.ui?.notifications?.error?.(`Залп отряда: ${err?.message || "ошибка"}`); }
      finally { this._busy = false; }
    };

    el.querySelector('[data-gms-act="fire-volley"]')?.addEventListener("click", () => run(() => executeSwarmVolley({
      attackers: this._selectedTokens(), ...this._volley,
      penetration: this._volley.penetration === "" ? null : Number(this._volley.penetration)
    })), sig);
    el.querySelector('[data-gms-act="apply-batch"]')?.addEventListener("click", () => run(async () => {
      await applyBatchDamageOrCondition({ tokens: this._selectedTokens(), ...this._batch });
      this.render();
    }), sig);
    el.querySelector('[data-gms-act="apply-variation"]')?.addEventListener("click", () => run(async () => {
      await applyBatchTokenVariation(this._selectedTokens(), this._variation);
      this.render();
    }), sig);
  }

  _onClose(options) {
    this._abort?.abort();
    this._abort = null;
    return super._onClose?.(options);
  }
}

export function openGmSwarmDialog(opts = {}) {
  if (!_isGmAllowed()) return null;
  void ensureStyle("gm-swarm");
  if (!_swarmInst) _swarmInst = new GmSwarmDialog(opts);
  if (opts?.tab) _swarmInst._tab = opts.tab;
  _swarmInst.render?.({ force: true });
  return _swarmInst;
}
