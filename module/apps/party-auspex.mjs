// module/apps/party-auspex.mjs
// GM Party Auspex & Secret Party Rolls (Warhammer DBC · Foundry v14 · Reliquary AppV2).
// Чистые функции среза партии и тайных бросков ГМа на 100% тестируются в Node без Foundry.

import { CHARACTERISTICS, SKILL_RANKS } from "../constants/characteristics.mjs";
import { SKILLS_DEF } from "../constants/skills.mjs";
import { CONDITIONS_DEF } from "../constants/conditions.mjs";
import { evalTest, testOpts } from "../helpers/test.mjs";
import { evaluateFatiguePenalty } from "../helpers/fatigue.mjs";
import { esc, NS } from "../helpers/html.mjs";
import { ensureStyle } from "../helpers/lazy-css.mjs";
import { actorItemsArray, clamp, formatSigned } from "../helpers/utils.mjs";
import { decorateCogFrame } from "../sheets/v2/cog-chrome.mjs";

const _api = globalThis.foundry?.applications?.api || {};
const BaseAuspexApp = (_api.ApplicationV2 && _api.HandlebarsApplicationMixin)
  ? _api.HandlebarsApplicationMixin(_api.ApplicationV2)
  : class {};

const HIT_ZONES = Object.freeze(["head", "body", "leftArm", "rightArm", "leftLeg", "rightLeg"]);
const MOD_STEPS = Object.freeze([-20, -10, 0, 10, 20]);

const _preset = (key, label, shortLabel, icon, charKey, skillKey, hint) =>
  Object.freeze({ key, label, shortLabel, icon, charKey, skillKey, hint });

/** 10 канонических тайных проверок ГМа (шёпот только ГМу). */
export const SECRET_ROLL_PRESETS = Object.freeze({
  awareness:    _preset("awareness",    "Внимательность",               "Внимат.",  "fa-solid fa-eye",              "per", "awareness",    "Скрытое обнаружение засады, ловушки, слежки или улики."),
  scrutiny:     _preset("scrutiny",     "Проницательность",             "Прониц.",  "fa-solid fa-magnifying-glass", "per", "scrutiny",     "Чтение лжи, скрытых мотивов и нервозности собеседника."),
  psyniscience: _preset("psyniscience", "Пси-чутьё",                    "Пси-чутьё","fa-solid fa-bolt",             "per", "psyniscience", "Ощущение возмущений Варпа, псайкеров, демонов и проклятий."),
  logic:        _preset("logic",        "Логика",                       "Логика",   "fa-solid fa-brain",            "int", "logic",        "Скрытый дедуктивный вывод, заметить нестыковку или шифр."),
  stealth:      _preset("stealth",      "Скрытность",                   "Скрытн.",  "fa-solid fa-user-secret",      "ag",  "stealth",      "Тайная проверка незаметности против скрытых наблюдателей."),
  dodge:        _preset("dodge",        "Уклонение",                    "Уклон.",   "fa-solid fa-person-running",   "ag",  "dodge",        "Реакция на внезапную скрытую угрозу или ловушку."),
  deceive:      _preset("deceive",      "Обман",                        "Обман",    "fa-solid fa-masks-theater",    "fel", "deceive",      "Насколько убедительна легенда под тайной проверкой NPC."),
  wp:           _preset("wp",           "Сила Воли — скрытая проверка", "Воля (WP)","fa-solid fa-shield-halved",    "wp",  "",             "Скрытое сопротивление телепатии, шёпоту Варпа или внушению."),
  per:          _preset("per",          "Восприятие — скрытая проверка","Воспр.",   "fa-solid fa-ear-listen",       "per", "",             "Чистая проверка Восприятия без опоры на навык."),
  t:            _preset("t",            "Стойкость — скрытый яд/болезнь","Стойк.",  "fa-solid fa-biohazard",        "t",   "",             "Скрытое сопротивление замедленному яду, заразе или токсину.")
});

function _readCharTotal(actor, charKey) {
  const c = actor?.system?.characteristics?.[charKey];
  const raw = Number(c?.total ?? c?.value ?? c?.base);
  return Number.isFinite(raw) ? Math.trunc(raw) : 30;
}

function _readCharBonus(actor, charKey) {
  const c = actor?.system?.characteristics?.[charKey];
  if (c && c.bonus !== undefined && c.bonus !== null && Number.isFinite(Number(c.bonus))) {
    return Math.trunc(Number(c.bonus));
  }
  return Math.floor(_readCharTotal(actor, charKey) / 10);
}

function _readSkillTotal(actor, skillKey) {
  const def = SKILLS_DEF[skillKey];
  const sk = actor?.system?.skills?.[skillKey];
  const charKey = String(sk?.testChar || def?.char || "per");
  const charVal = _readCharTotal(actor, charKey);
  const rankKey = String(sk?.rank || "untrained");
  const rankBonus = SKILL_RANKS[rankKey]?.bonus ?? -20;
  const misc = Number(sk?.miscBonus ?? sk?.bonus ?? 0) || 0;

  if (sk && sk.total !== undefined && sk.total !== null && Number.isFinite(Number(sk.total))) {
    const rawTotal = Math.trunc(Number(sk.total));
    const isUnpreparedDefault = rawTotal === -20 && (charVal > 0 || rankKey !== "untrained");
    if (!isUnpreparedDefault) return rawTotal;
  }
  return Math.round(charVal + rankBonus + misc);
}

function _resolveZoneArmor(actor) {
  const sys = actor?.system || {};
  const derived = sys.absorption?.armorOnly;
  if (derived && typeof derived === "object") {
    const map = {};
    for (const z of HIT_ZONES) map[z] = Math.max(0, Math.trunc(Number(derived[z]) || 0));
    return map;
  }
  const map = {};
  const manual = sys.armor || {};
  for (const z of HIT_ZONES) map[z] = Math.max(0, Math.trunc(Number(manual[z]) || 0));

  let nonStack = Object.fromEntries(HIT_ZONES.map(z => [z, 0]));
  let stack = Object.fromEntries(HIT_ZONES.map(z => [z, 0]));
  for (const item of actorItemsArray(actor)) {
    if (item?.type !== "armor" || !item.system?.equipped) continue;
    const isStack = Boolean(item.system.stacks);
    for (const z of HIT_ZONES) {
      const ap = Math.max(0, Math.trunc(Number(item.system[z]) || 0));
      if (isStack) stack[z] += ap;
      else nonStack[z] = Math.max(nonStack[z], ap);
    }
  }
  for (const z of HIT_ZONES) map[z] = Math.max(map[z], nonStack[z] + stack[z]);
  return map;
}

function _extractConditions(actor) {
  const out = [];
  const conds = actor?.system?.conditions || {};
  for (const [key, def] of Object.entries(CONDITIONS_DEF)) {
    if (!conds[key]) continue;
    const lvl = def.hasLevel && def.levelField ? Math.max(0, Math.trunc(Number(conds[def.levelField]) || 0)) : 0;
    out.push(lvl > 0 ? `${def.label} (${lvl})` : def.label);
  }
  if (actor?.flags?.[NS]?.shaken && !out.includes("Шок")) out.push("Шок");
  return out;
}

/** Извлекает полную тактическую строку партии для одного актёра (Node-тестируемая). */
export function buildPartyAuspexRow(actor) {
  const sys = actor?.system || {};
  const woundsCur = Math.max(0, Math.trunc(Number(sys.wounds?.value) || 0));
  const woundsMax = Math.max(0, Math.trunc(Number(sys.wounds?.max) || 0));
  const woundsPct = woundsMax > 0 ? clamp(Math.round((woundsCur / woundsMax) * 100), 0, 100) : 0;
  const crit = Math.max(0, Math.trunc(Number(sys.wounds?.critical) || 0));

  const fatigueCur = Math.max(0, Math.trunc(Number(sys.fatigue?.value) || 0));
  const rawFatMax = Number(sys.fatigue?.max);
  const fallbackFatMax = Math.max(0, _readCharBonus(actor, "t") + _readCharBonus(actor, "wp"));
  const fatigueMax = Number.isFinite(rawFatMax) && rawFatMax > 0 ? Math.trunc(rawFatMax) : fallbackFatMax;

  const corruption = Math.max(0, Math.trunc(Number(sys.corruption?.value) || 0));
  const insanity = Math.max(0, Math.trunc(Number(sys.insanity?.value) || 0));
  const fateCur = Math.max(0, Math.trunc(Number(sys.fate?.value) || 0));
  const fateMax = Math.max(0, Math.trunc(Number(sys.fate?.max) || 0));

  const zoneAP = _resolveZoneArmor(actor);
  const bestAP = Math.max(0, ...HIT_ZONES.map(z => zoneAP[z] || 0));
  const bodyAP = zoneAP.body || 0;

  const dodge = _readSkillTotal(actor, "dodge");
  const parry = _readSkillTotal(actor, "parry");
  const awareness = _readSkillTotal(actor, "awareness");
  const scrutiny = _readSkillTotal(actor, "scrutiny");
  const psyniscience = _readSkillTotal(actor, "psyniscience");

  const encCur = Number(sys.encumbrance?.current) || 0;
  const encMax = Number(sys.encumbrance?.max) || 0;
  const overloaded = encMax > 0 && encCur > encMax;
  const conditions = _extractConditions(actor);

  const hpTone = (crit > 0 || (woundsMax > 0 && woundsCur === 0)) ? "crit"
    : (woundsPct <= 35 ? "low" : (woundsPct <= 65 ? "warn" : "ok"));
  const fatigueTone = fatigueCur <= 0 ? "ok" : (fatigueMax > 0 && fatigueCur >= fatigueMax ? "crit" : "warn");
  const corruptionTone = corruption >= 60 ? "crit" : (corruption >= 30 ? "warn" : "ok");
  const insanityTone = insanity >= 60 ? "crit" : (insanity >= 30 ? "warn" : "ok");

  return {
    actorId: String(actor?.id ?? actor?._id ?? ""),
    name: String(actor?.name ?? "Персонаж"),
    img: String(actor?.img || "icons/svg/mystery-man.svg"),
    woundsCur, woundsMax, woundsPct, crit,
    fatigueCur, fatigueMax,
    corruption, insanity,
    fateCur, fateMax,
    bestAP, bodyAP,
    dodge, parry, awareness, scrutiny, psyniscience,
    overloaded,
    conditions,
    hasConditions: conditions.length > 0,
    conditionsTitle: conditions.join(", "),
    hpTone, fatigueTone, corruptionTone, insanityTone
  };
}

/** Чистый расчёт тайного броска ГМа для одного актёра (учитывает ранг навыка, характеристику, усталость и модификатор). */
export function evaluateSecretRoll(actor, { presetKey = "awareness", mod = 0, rollTotal = null } = {}) {
  const preset = SECRET_ROLL_PRESETS[presetKey] || SECRET_ROLL_PRESETS.awareness;
  const effMod = Math.trunc(Number(mod) || 0);
  const baseVal = preset.skillKey ? _readSkillTotal(actor, preset.skillKey) : _readCharTotal(actor, preset.charKey);
  const fatiguePen = Number(actor ? evaluateFatiguePenalty(actor, preset.charKey)?.penalty : 0) || 0;
  const threshold = Math.round(baseVal + fatiguePen + effMod);

  const rv = (rollTotal !== null && rollTotal !== undefined && Number.isFinite(Number(rollTotal)))
    ? Math.trunc(Number(rollTotal))
    : (Math.floor(Math.random() * 100) + 1);
  const evalRes = evalTest(rv, threshold, actor ? testOpts(actor, preset.charKey) : { unnatural: 0, critFailAt: 96 });
  const charMeta = CHARACTERISTICS[preset.charKey] || { abbr: preset.charKey.toUpperCase() };

  return {
    actorId: String(actor?.id ?? actor?._id ?? ""),
    name: String(actor?.name ?? "Персонаж"),
    img: String(actor?.img || "icons/svg/mystery-man.svg"),
    presetKey: preset.key,
    label: preset.label,
    charKey: preset.charKey,
    charAbbr: charMeta.abbr,
    skillKey: preset.skillKey,
    baseVal,
    fatiguePen,
    mod: effMod,
    threshold,
    rollTotal: rv,
    success: evalRes.success,
    dos: evalRes.success ? evalRes.deg : 0,
    dof: evalRes.success ? 0 : evalRes.deg,
    deg: evalRes.deg,
    critSuccess: evalRes.critSuccess,
    critFail: evalRes.critFail,
    autoFail: evalRes.autoFail
  };
}

function _resolveGmWhisperRecipients() {
  const fromChat = typeof globalThis.ChatMessage?.getWhisperRecipients === "function"
    ? globalThis.ChatMessage.getWhisperRecipients("GM")
    : null;
  if (Array.isArray(fromChat) && fromChat.length > 0) {
    const ids = fromChat.map(u => (typeof u === "string" ? u : u?.id)).filter(Boolean);
    if (ids.length > 0) return [...new Set(ids)];
  }
  const users = globalThis.game?.users?.contents || [...(globalThis.game?.users || [])];
  const gmIds = users.filter(u => u?.isGM && u?.id).map(u => u.id);
  if (gmIds.length > 0) return [...new Set(gmIds)];
  const curId = globalThis.game?.user?.id;
  return curId ? [curId] : [];
}

async function _rollD100(actor, idx, rollFn) {
  if (typeof rollFn === "function") {
    const val = await rollFn(actor, idx);
    if (Number.isFinite(Number(val))) return Math.trunc(Number(val));
  }
  if (typeof globalThis.Roll === "function") {
    const r = await new globalThis.Roll("1d100").evaluate();
    return Math.trunc(Number(r.total) || 1);
  }
  return Math.floor(Math.random() * 100) + 1;
}

function _buildSecretRollChatHtml(preset, mod, note, results, passed, failed) {
  const modStr = formatSigned(mod, { zero: "+0" });
  const noteBlock = note
    ? `<div class="wh-pa-chat-note"><i class="fa-solid fa-feather-pointed" aria-hidden="true"></i> ${esc(note)}</div>`
    : "";
  const rowsHtml = results.map(r => {
    const rowCls = r.success ? "is-pass" : "is-fail";
    const outcome = r.success
      ? `✅ +${r.dos} СУ${r.critSuccess ? " (КРИТ)" : ""}`
      : `❌ −${r.dof} СП${r.critFail ? " (КРИТ)" : ""}`;
    const fatStr = r.fatiguePen ? ` <span class="wh-pa-chat-fat">(${r.fatiguePen})</span>` : "";
    return `<tr class="${rowCls}">`
      + `<td class="wh-pa-chat-name">${esc(r.name)}</td>`
      + `<td class="wh-pa-chat-num"><b>${r.rollTotal}</b> / ${r.threshold}${fatStr}</td>`
      + `<td class="wh-pa-chat-res">${esc(outcome)}</td>`
      + `</tr>`;
  }).join("");

  return `<div class="wh-roll-result wh-pa-chat">`
    + `<div class="roll-header">🔒 Тайный бросок ГМа — ${esc(preset.label)}</div>`
    + `<div class="roll-damage-meta">Модификатор: <b>${esc(modStr)}</b> · ✅ Успех: <b>${passed.length}</b> · ❌ Провал: <b>${failed.length}</b> · <i>Только для ГМа</i></div>`
    + noteBlock
    + `<table class="wh-pa-chat-table"><thead><tr><th>Персонаж</th><th>Бросок / Порог</th><th>Итог</th></tr></thead><tbody>${rowsHtml}</tbody></table>`
    + `</div>`;
}

/**
 * Проводит тайный бросок ГМа за всех переданных актёров, сортирует прошедших по DoS убыв.
 * и при `postChat: true` публикует СТРОГО ГМ-шёпот (игроки не видят факта проверки).
 */
export async function runSecretPartyRoll({
  actors = [], presetKey = "awareness", mod = 0, note = "", rollFn = null, postChat = true
} = {}) {
  const preset = SECRET_ROLL_PRESETS[presetKey] || SECRET_ROLL_PRESETS.awareness;
  if (!_isGmAllowed()) {
    return { ok: false, reason: "gm-only", preset, presetKey: preset.key, label: preset.label, mod: 0, note: "", results: [], passed: [], failed: [], total: 0, whisper: [], chatHtml: "", message: null };
  }
  const effMod = Math.trunc(Number(mod) || 0);
  const cleanNote = String(note ?? "").trim().slice(0, 220);
  const list = (Array.isArray(actors) ? actors : [...(actors || [])]).filter(Boolean);

  const rawResults = [];
  for (let i = 0; i < list.length; i++) {
    const actor = list[i];
    const rollTotal = await _rollD100(actor, i, rollFn);
    rawResults.push(evaluateSecretRoll(actor, { presetKey: preset.key, mod: effMod, rollTotal }));
  }

  const results = [...rawResults].sort((a, b) =>
    (Number(b.success) - Number(a.success))
    || (a.success ? (b.dos - a.dos || Number(b.critSuccess) - Number(a.critSuccess)) : (a.dof - b.dof || Number(a.critFail) - Number(b.critFail)))
    || (a.rollTotal - b.rollTotal)
  );
  const passed = results.filter(r => r.success);
  const failed = results.filter(r => !r.success);
  const chatHtml = _buildSecretRollChatHtml(preset, effMod, cleanNote, results, passed, failed);
  const whisper = _resolveGmWhisperRecipients();

  let message = null;
  if (postChat && typeof globalThis.ChatMessage?.create === "function" && results.length > 0) {
    message = await globalThis.ChatMessage.create({
      speaker: { alias: "Ауспекс ГМа (Тайно)" },
      content: chatHtml,
      whisper,
      blind: false,
      flags: {
        [NS]: {
          secretPartyRoll: {
            presetKey: preset.key,
            label: preset.label,
            mod: effMod,
            note: cleanNote,
            passedCount: passed.length,
            failedCount: failed.length
          }
        }
      }
    });
  }

  return {
    preset,
    presetKey: preset.key,
    label: preset.label,
    mod: effMod,
    note: cleanNote,
    results,
    passed,
    failed,
    total: results.length,
    whisper,
    chatHtml,
    message
  };
}

function _gatherPartyActors(includeSceneAll = false) {
  const byId = new Map();
  const addActor = (a) => {
    if (!a || a.type !== "character") return;
    const key = String(a.id ?? a._id ?? a.uuid ?? "");
    if (key && !byId.has(key)) byId.set(key, a);
  };

  if (includeSceneAll) {
    const placeables = globalThis.canvas?.tokens?.placeables || [];
    for (const tok of placeables) {
      if (tok?.actor?.type === "character") addActor(tok.actor);
    }
    if (byId.size === 0) {
      const worldActors = globalThis.game?.actors?.contents || [...(globalThis.game?.actors || [])];
      for (const a of worldActors) addActor(a);
    }
  } else {
    const users = globalThis.game?.users?.contents || [...(globalThis.game?.users || [])];
    const assignedIds = new Set(users.filter(u => !u?.isGM && u?.character?.id).map(u => u.character.id));
    const worldActors = globalThis.game?.actors?.contents || [...(globalThis.game?.actors || [])];
    for (const a of worldActors) {
      if (a?.type === "character" && (a.hasPlayerOwner || assignedIds.has(a.id))) addActor(a);
    }
  }

  return [...byId.values()].sort((a, b) => String(a.name || "").localeCompare(String(b.name || ""), "ru"));
}

function _isGmAllowed() {
  if (globalThis.game?.user && !globalThis.game.user.isGM) {
    globalThis.ui?.notifications?.warn?.("Ауспекс партии и тайные броски доступны только Мастеру (ГМу).");
    return false;
  }
  return true;
}

/** Reliquary ApplicationV2 — Ауспекс партии ГМа и тайные броски. */
export class PartyAuspexApp extends BaseAuspexApp {
  static DEFAULT_OPTIONS = {
    id: "wh-party-auspex",
    classes: ["warhammer-dbc", "wh-cog", "wh-holo", "wh-party-auspex"],
    window: { title: "Ауспекс партии ГМа", icon: "fa-solid fa-radar", resizable: true },
    position: { width: 980, height: 660 }
  };

  static PARTS = {
    main: { template: "systems/warhammer-dbc/templates/apps/party-auspex.hbs", scrollable: [".pa-scroll"] }
  };

  constructor(options = {}) {
    super(options);
    this._includeSceneAll = Boolean(options.includeSceneAll);
    this._presetKey = SECRET_ROLL_PRESETS[options.presetKey] ? options.presetKey : "awareness";
    this._mod = Math.trunc(Number(options.mod) || 0);
    this._note = String(options.note || "");
    this._lastRoll = null;
    this._busy = false;
    this._abort = null;
    this._hookIds = [];
    this._renderTimer = null;
  }

  _bindLiveHooks() {
    if (this._hookIds.length || typeof globalThis.Hooks?.on !== "function") return;
    const schedule = () => {
      if (!this.rendered || this._renderTimer) return;
      this._renderTimer = setTimeout(() => { this._renderTimer = null; if (this.rendered) this.render(); }, 80);
    };
    this._hookIds.push(["updateActor", globalThis.Hooks.on("updateActor", (a) => { if (!a || a.type === "character") schedule(); })]);
    for (const ev of ["createToken", "deleteToken", "canvasReady"]) {
      this._hookIds.push([ev, globalThis.Hooks.on(ev, schedule)]);
    }
  }

  _unbindLiveHooks() {
    if (this._renderTimer) { clearTimeout(this._renderTimer); this._renderTimer = null; }
    if (typeof globalThis.Hooks?.off === "function") {
      for (const [ev, id] of this._hookIds) globalThis.Hooks.off(ev, id);
    }
    this._hookIds = [];
  }

  async _prepareContext() {
    await ensureStyle("party-auspex");
    const actors = _gatherPartyActors(this._includeSceneAll);
    const lastById = new Map((this._lastRoll?.results || []).map(r => [r.actorId, r]));
    const rows = actors.map(actor => {
      const row = buildPartyAuspexRow(actor);
      const lr = lastById.get(row.actorId) || null;
      return {
        ...row,
        lastRollOutcome: lr ? (lr.success ? `+${lr.dos} СУ` : `−${lr.dof} СП`) : "",
        lastRollDetail: lr ? `${lr.rollTotal}/${lr.threshold}` : "",
        lastRollPass: Boolean(lr?.success),
        hasLastRoll: Boolean(lr)
      };
    });

    const activePreset = SECRET_ROLL_PRESETS[this._presetKey] || SECRET_ROLL_PRESETS.awareness;
    return {
      includeSceneAll: this._includeSceneAll,
      partyCount: rows.length,
      hasRows: rows.length > 0,
      rows,
      presetKey: activePreset.key,
      presetHint: activePreset.hint,
      presets: Object.values(SECRET_ROLL_PRESETS).map(p => ({ ...p, selected: p.key === activePreset.key })),
      mod: this._mod,
      modSteps: MOD_STEPS.map(v => ({ val: v, label: formatSigned(v, { zero: "+0" }), active: this._mod === v })),
      note: this._note,
      lastRoll: this._lastRoll ? {
        label: this._lastRoll.label,
        modStr: formatSigned(this._lastRoll.mod, { zero: "+0" }),
        passedCount: this._lastRoll.passed.length,
        failedCount: this._lastRoll.failed.length,
        topWinner: this._lastRoll.passed[0] ? `${this._lastRoll.passed[0].name} (+${this._lastRoll.passed[0].dos} СУ)` : "Никто не прошёл"
      } : null
    };
  }

  _onRender(context, options) {
    super._onRender?.(context, options);
    decorateCogFrame(this.element);
    this._bindLiveHooks();
    const root = this.element?.querySelector?.(".pa-root");
    if (!root) return;

    this._abort?.abort();
    this._abort = new AbortController();
    const sig = { signal: this._abort.signal };

    root.addEventListener("click", async (ev) => {
      const openBtn = ev.target?.closest?.("[data-pa-open-sheet]");
      if (openBtn) {
        const actor = globalThis.game?.actors?.get?.(openBtn.dataset.paOpenSheet);
        actor?.sheet?.render?.(true);
        return;
      }
      const modBtn = ev.target?.closest?.("[data-pa-mod]");
      if (modBtn) {
        this._mod = Math.trunc(Number(modBtn.dataset.paMod) || 0);
        this.render();
        return;
      }
      if (ev.target?.closest?.("[data-pa-refresh]")) { this.render(); return; }
      if (ev.target?.closest?.("[data-pa-roll]")) {
        if (this._busy) return;
        const actors = _gatherPartyActors(this._includeSceneAll);
        if (!actors.length) {
          globalThis.ui?.notifications?.warn?.("В списке Ауспекса нет персонажей для тайного броска.");
          return;
        }
        this._busy = true;
        try {
          this._lastRoll = await runSecretPartyRoll({
            actors, presetKey: this._presetKey, mod: this._mod, note: this._note, postChat: true
          });
          globalThis.ui?.notifications?.info?.(`🔒 Тайный бросок (${this._lastRoll.label}): успешно ${this._lastRoll.passed.length}/${this._lastRoll.total} — отправлено шёпотом ГМу.`);
          this.render();
        } finally { this._busy = false; }
      }
    }, sig);

    root.querySelector("[data-pa-scene-toggle]")?.addEventListener("change", (ev) => {
      this._includeSceneAll = Boolean(ev.target.checked);
      this.render();
    }, sig);

    root.querySelector('[name="presetKey"]')?.addEventListener("change", (ev) => {
      this._presetKey = SECRET_ROLL_PRESETS[ev.target.value] ? ev.target.value : "awareness";
      this.render();
    }, sig);

    root.querySelector('[name="mod"]')?.addEventListener("change", (ev) => {
      this._mod = clamp(Math.trunc(Number(ev.target.value) || 0), -90, 90);
      this.render();
    }, sig);

    root.querySelector('[name="note"]')?.addEventListener("input", (ev) => {
      this._note = String(ev.target.value || "").slice(0, 220);
    }, sig);
  }

  _onClose(options) {
    this._abort?.abort();
    this._abort = null;
    this._unbindLiveHooks();
    return super._onClose?.(options);
  }
}

let _auspexInstance = null;

/** Открывает (или выводит на передний план) окно Ауспекса партии ГМа. */
export function openPartyAuspex(opts = {}) {
  if (!_isGmAllowed()) return null;
  if (!_auspexInstance) _auspexInstance = new PartyAuspexApp(opts);
  else if (opts && typeof opts === "object") {
    if (opts.presetKey && SECRET_ROLL_PRESETS[opts.presetKey]) _auspexInstance._presetKey = opts.presetKey;
    if (opts.includeSceneAll !== undefined) _auspexInstance._includeSceneAll = Boolean(opts.includeSceneAll);
  }
  _auspexInstance.render?.({ force: true });
  return _auspexInstance;
}
