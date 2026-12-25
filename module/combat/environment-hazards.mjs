// module/combat/environment-hazards.mjs
// ═════════════════════════════════════════════════════════════════════════════
//  Опасности среды (Wave 6B, DoomBC, стр. 483–484):
//   1. Гравитация сцены: getSceneGravity / computeGravityWeightFactor
//   2. Калькулятор падения: calculateFallDamage / applyFallToActor / showFallingCalculatorDialog
//   3. Трекер кислорода и удушья: getOxygenState / startOxygenTracking /
//      tickActorOxygenEndOfTurn / refillActorOxygen / stopOxygenTracking
//   4. Кликабельные кнопки карточек TacticalHazardBehavior: resolveHazardCardAction
//  Слой L3 (module/combat/*): без импортов из sheets/ или apps/.
// ═════════════════════════════════════════════════════════════════════════════

import { CHARACTERISTICS } from "../constants/characteristics.mjs";
import { isHelmetOffEffective } from "../constants/power-armour-history.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { resolveTokenActor } from "../helpers/actor-resolve.mjs";
import { WhDialog } from "../helpers/dialog.mjs";
import { evaluateFatiguePenalty } from "../helpers/fatigue.mjs";
import { NS, esc } from "../helpers/html.mjs";
import { evalTest, testOpts, testNotes } from "../helpers/test.mjs";
import { _degWord, actorItemsArray, applyChatMode, chatMode, formatSigned } from "../helpers/utils.mjs";
import { applyDamageToActor } from "./damage/apply-character.mjs";
import { addFatigue } from "./fatigue.mjs";

export const GRAVITY_MIN = 0.05;
export const GRAVITY_MAX = 5.0;

export const FALL_SURFACES = Object.freeze({
  normal: Object.freeze({ key: "normal", label: "Обычная (камень / палуба)",      damageMod:  0, mult: 1 }),
  soft:   Object.freeze({ key: "soft",   label: "Мягкая (снег / грязь / сено)",   damageMod: -3, mult: 1 }),
  water:  Object.freeze({ key: "water",  label: "Вода (глубокая, урон ÷2)",       damageMod:  0, mult: 0.5 }),
  spikes: Object.freeze({ key: "spikes", label: "Шипы / арматура (+3)",           damageMod:  3, mult: 1 }),
  metal:  Object.freeze({ key: "metal",  label: "Металл / острые обломки (+3)",   damageMod:  3, mult: 1 })
});

export const HAZARD_KIND_DEFAULTS = Object.freeze({
  radiation: Object.freeze({ label: "Радиация",          dmgType: "energy",   subtype: "",   testChar: "t",  defaultCondition: "radiation" }),
  toxic:     Object.freeze({ label: "Токсичный туман",   dmgType: "chemical", subtype: "",   testChar: "t",  defaultCondition: "poisoned" }),
  vacuum:    Object.freeze({ label: "Вакуум / Разгерм.", dmgType: "impact",   subtype: "",   testChar: "t",  defaultCondition: "" }),
  fire:      Object.freeze({ label: "Пожар / Прометий",  dmgType: "energy",   subtype: "Fl", testChar: "ag", defaultCondition: "burning" }),
  acid:      Object.freeze({ label: "Кислотные лужи",    dmgType: "chemical", subtype: "Ac", testChar: "ag", defaultCondition: "" })
});

const POWER_VOID_ARMOR_TYPES = new Set(["power", "terminator", "exosuit", "aspect"]);
const RE_CATFALL = /\bcatfall\b|кошачь[а-яё]*\s+(?:приземлен|грац)|мягк[а-яё]*\s+приземлен/i;
const RE_VOID_GEAR = /\bvoid\s*suit\b|вакуумн[а-яё]*\s+костюм|скафандр|environmental\s*bodyglove/i;
const RE_SEALED_GEAR = /\brebreather\b|\brespirator\b|ребризер|респиратор|противогаз/i;
const RE_SIMPLE_FORMULA = /^(\d{1,2})d(\d{1,3})(?:\s*([+-])\s*(\d{1,3}))?$/i;
const RE_SAFE_COND_KEY = /^[a-zA-Z0-9_]+$/;

// ── Внутренние хелперы ────────────────────────────────────────────────────────

const _getFlag = (doc, key) => !doc ? undefined : (typeof doc.getFlag === "function" ? doc.getFlag(NS, key) : doc.flags?.[NS]?.[key]);
const _isOwned = (actor) => Boolean(actor && (!globalThis.game?.user || globalThis.game.user.isGM || actor.isOwner !== false));

async function _setFlag(doc, key, value) {
  if (!doc) return;
  if (typeof doc.setFlag === "function") return void (await doc.setFlag(NS, key, value));
  if (typeof doc.update === "function") return void (await doc.update({ [`flags.${NS}.${key}`]: value }));
  doc.flags ??= {}; doc.flags[NS] ??= {}; doc.flags[NS][key] = value;
}

async function _updateDoc(doc, patch) {
  if (!doc || !patch || !Object.keys(patch).length) return;
  if (typeof doc.update === "function") return void (await doc.update(patch));
  for (const [pathKey, val] of Object.entries(patch)) {
    const parts = pathKey.split(".");
    let cur = doc;
    for (let i = 0; i < parts.length - 1; i++) {
      if (!cur[parts[i]] || typeof cur[parts[i]] !== "object") cur[parts[i]] = {};
      cur = cur[parts[i]];
    }
    cur[parts[parts.length - 1]] = val;
  }
}

function _charTotal(actor, charKey) {
  const ch = actor?.system?.characteristics?.[charKey];
  if (!ch) return 0;
  return (ch.total != null && Number.isFinite(Number(ch.total))) ? Number(ch.total) : (Number(ch.value ?? ch.base) || 0);
}

function _charBonus(actor, charKey) {
  const ch = actor?.system?.characteristics?.[charKey];
  if (!ch) return 0;
  return (ch.bonus != null && Number.isFinite(Number(ch.bonus))) ? Math.max(0, Number(ch.bonus)) : Math.max(0, Math.floor(_charTotal(actor, charKey) / 10));
}

function _normalizeGravityValue(raw) {
  if (raw === undefined || raw === null || String(raw).trim() === "") return 1.0;
  const n = Number(raw);
  if (!Number.isFinite(n)) return 1.0;
  if (n <= 0) return 0;
  return Math.min(GRAVITY_MAX, Math.max(GRAVITY_MIN, Math.round(n * 100) / 100));
}

async function _rollD100(forcedRoll = null) {
  if (forcedRoll !== null && forcedRoll !== undefined && forcedRoll !== "") {
    return { total: Math.max(1, Math.min(100, Math.trunc(Number(forcedRoll) || 1))), rollObj: null };
  }
  if (typeof globalThis.Roll === "function") {
    const r = await new globalThis.Roll("1d100").evaluate();
    return { total: Number(r.total) || 1, rollObj: r };
  }
  return { total: Math.floor(Math.random() * 100) + 1, rollObj: null };
}

async function _rollDiceFormula(formula, forcedValue = null) {
  if (forcedValue !== null && forcedValue !== undefined && forcedValue !== "") {
    return { total: Math.max(0, Math.floor(Number(forcedValue) || 0)), rollObj: null, formula: String(formula || "1d10") };
  }
  const raw = String(formula || "").trim() || "1d10";
  if (/^\d{1,4}$/.test(raw)) return { total: Math.max(0, Number(raw)), rollObj: null, formula: raw };
  const safeFormula = RE_SIMPLE_FORMULA.test(raw) ? raw : "1d10";
  if (typeof globalThis.Roll === "function") {
    const r = await new globalThis.Roll(safeFormula).evaluate();
    return { total: Math.max(0, Math.floor(Number(r.total) || 0)), rollObj: r, formula: safeFormula };
  }
  const [, cStr, sStr, op, flatStr] = RE_SIMPLE_FORMULA.exec(safeFormula);
  const count = Math.max(1, Number(cStr) || 1), sides = Math.max(2, Number(sStr) || 10);
  let sum = flatStr ? (op === "-" ? -Number(flatStr) : Number(flatStr)) : 0;
  for (let i = 0; i < count; i++) sum += Math.floor(Math.random() * sides) + 1;
  return { total: Math.max(0, sum), rollObj: null, formula: safeFormula };
}

async function _applyFatigueSafe(actor, amount = 1) {
  const n = Math.max(1, Math.floor(Number(amount) || 1));
  if (actor?.system && typeof actor.update === "function") return await addFatigue(actor, n);
  const s = actor?.system || {};
  const thr = Number(s.fatigue?.max) || (_charBonus(actor, "t") + _charBonus(actor, "wp"));
  const val = (Number(s.fatigue?.value) || 0) + n;
  const ko = thr > 0 && val >= thr;
  await _updateDoc(actor, { "system.fatigue.value": val, ...(ko ? { "system.conditions.unconscious": true } : {}) });
  return { val, thr, ko };
}

async function _postHazardChat(actor, content, rolls = []) {
  if (typeof globalThis.ChatMessage?.create !== "function") return null;
  const speaker = typeof globalThis.ChatMessage.getSpeaker === "function"
    ? globalThis.ChatMessage.getSpeaker({ actor })
    : { alias: actor?.name || "Среда" };
  return await globalThis.ChatMessage.create(applyChatMode({
    speaker, content,
    ...(rolls.length ? { rolls } : {}),
    ...(globalThis.CONFIG?.sounds?.dice && rolls.length ? { sound: globalThis.CONFIG.sounds.dice } : {})
  }, typeof globalThis.game !== "undefined" ? chatMode() : "public"));
}

// ── 1. Гравитация сцены ───────────────────────────────────────────────────────

/** Читает гравитацию сцены в G (`flags.warhammer-dbc.gravity`, fallback `env.gravity`). 0G → 0, иначе [0.05, 5.0]. */
export function getSceneGravity(scene = null) {
  const sc = scene ?? globalThis.canvas?.scene ?? globalThis.game?.scenes?.current ?? null;
  if (!sc) return 1.0;
  const direct = (typeof sc.getFlag === "function" ? sc.getFlag(NS, "gravity") : undefined) ?? sc.flags?.[NS]?.gravity;
  if (direct !== undefined && direct !== null && String(direct).trim() !== "") return _normalizeGravityValue(direct);
  const envObj = (typeof sc.getFlag === "function" ? sc.getFlag(NS, "env") : undefined) ?? sc.flags?.[NS]?.env;
  const envGrav = envObj && typeof envObj === "object" ? envObj.gravity : undefined;
  if (envGrav !== undefined && envGrav !== null && String(envGrav).trim() !== "") return _normalizeGravityValue(envGrav);
  return 1.0;
}

/** Возвращает множитель веса снаряжения и сводку по движению/прыжкам (DoomBC, стр. 484). */
export function computeGravityWeightFactor(gravityG = 1.0) {
  const g = _normalizeGravityValue(gravityG);
  const jMult = g === 0 ? Infinity : Math.round((1 / g) * 100) / 100;
  const base = { gravityG: g, factor: g, weightFactor: g, multiplier: g, isZeroG: g === 0, isLowG: g > 0 && g < 1, isHighG: g > 1, jumpMultiplier: jMult };
  if (g === 0) return { ...base, kind: "zero", noRunWithoutVoidfarer: true, gravityLabel: "Невесомость (0G)", movementNote: "Вес снаряжения 0 кг; перемещение только отталкиванием, маг-сапогами или маневровыми соплами.", jumpNote: "Отталкивание не ограничено гравитацией (риск вращения — тест Trade (Voidfarer))." };
  if (g < 1) {
    const noRun = g <= 0.6;
    return { ...base, kind: "low", noRunWithoutVoidfarer: noRun, gravityLabel: `Низкая гравитация (${g}G)`, movementNote: `Вес снаряжения ×${g}.${noRun ? " При ≤0.6G нельзя Бежать без Trade (Voidfarer)." : ""}`, jumpNote: `Дальность прыжков и метания ×${jMult}; урон падения снижен (высота ×${g}).` };
  }
  if (g > 1) return { ...base, kind: "high", noRunWithoutVoidfarer: false, gravityLabel: `Высокая гравитация (${g}G)`, movementNote: `Вес снаряжения ×${g}; риск перегрузки и штрафа к скорости.`, jumpNote: `Дальность прыжков и метания ×${jMult}; урон падения усилен (высота ×${g}).` };
  return { ...base, kind: "normal", noRunWithoutVoidfarer: false, gravityLabel: "Нормальная гравитация (1G)", movementNote: "Стандартная гравитация — модификаторов веса и движения нет.", jumpNote: "Стандартная дальность прыжков и высота падения." };
}

// ── 2. Калькулятор падения ────────────────────────────────────────────────────

/** Проверяет наличие таланта/черты Catfall («Кошачье Приземление») на акторе. */
export function actorHasCatfall(actor) {
  if (!actor) return false;
  return actorItemsArray(actor).some(it => {
    if (!it || !["talent", "trait", "ability"].includes(it.type)) return false;
    const slug = String(it.system?.mechSlug || it.system?.slug || "").toLowerCase();
    return slug === "catfall" || RE_CATFALL.test(String(it.name || ""));
  });
}

/**
 * Чистый расчёт урона от падения (DoomBC):
 *  - effectiveHeight = max(0, round(heightM × gravityG) − reduction)
 *  - Catfall: Ag.b + Ag.b × acrobaticsDoS; без Catfall: 2 × acrobaticsDoS
 *  - Поверхность: soft −3, water ÷2, normal 0, spikes/metal +3; Размер: ±1 за Size
 *  - Формула: 1d10 + effectiveHeight Impact (environmental: true — включает Protective X)
 */
export function calculateFallDamage({
  heightM = 0, gravityG = undefined, actor = null, scene = null,
  acrobaticsDoS = 0, hasCatfall = undefined, agBonus = undefined, size = undefined, surface = "normal"
} = {}) {
  const rawHeightM = Math.max(0, Number(heightM) || 0);
  const g = (gravityG !== undefined && gravityG !== null && String(gravityG).trim() !== "")
    ? _normalizeGravityValue(gravityG)
    : getSceneGravity(scene ?? actor?.token?.parent ?? null);
  const gravityHeight = g === 0 ? 0 : Math.max(0, Math.round(rawHeightM * g));

  const catfall = hasCatfall !== undefined ? Boolean(hasCatfall) : actorHasCatfall(actor);
  const effAgBonus = (agBonus !== undefined && agBonus !== null && Number.isFinite(Number(agBonus)))
    ? Math.max(0, Math.floor(Number(agBonus))) : _charBonus(actor, "ag");
  const dos = Math.max(0, Math.floor(Number(acrobaticsDoS) || 0));
  const heightReduction = catfall ? (effAgBonus + effAgBonus * dos) : (2 * dos);
  const effectiveHeight = Math.max(0, gravityHeight - heightReduction);

  const surfMeta = FALL_SURFACES[String(surface || "normal").trim().toLowerCase()] || FALL_SURFACES.normal;
  const sizeVal = (size !== undefined && size !== null && String(size).trim() !== "")
    ? Math.trunc(Number(size) || 0) : Math.trunc(Number(actor?.system?.sizeTotal ?? actor?.system?.size) || 0);
  const sizeMod = sizeVal;
  const safeLanding = rawHeightM <= 0 || g === 0 || effectiveHeight <= 0;
  const flatBonus = safeLanding ? 0 : (effectiveHeight + sizeMod + surfMeta.damageMod);

  let damageFormula = "0", expectedMin = 0, expectedMax = 0;
  if (!safeLanding) {
    const inner = flatBonus > 0 ? `1d10+${flatBonus}` : (flatBonus < 0 ? `1d10-${Math.abs(flatBonus)}` : "1d10");
    damageFormula = surfMeta.mult !== 1 ? `floor((${inner})/2)` : inner;
    expectedMin = Math.max(0, Math.floor((1 + flatBonus) * surfMeta.mult));
    expectedMax = Math.max(0, Math.floor((10 + flatBonus) * surfMeta.mult));
  }

  const notes = [];
  if (g !== 1) notes.push(`Гравитация ${g}G: ${rawHeightM} м → ${gravityHeight} м`);
  if (catfall) notes.push(`Catfall (Ag.b ${effAgBonus}${dos > 0 ? `, +${dos} СУ Акр.` : ""}): −${heightReduction} м`);
  else if (dos > 0) notes.push(`Акробатика (${dos} СУ): −${heightReduction} м`);
  if (sizeMod !== 0) notes.push(`Размер (${formatSigned(sizeVal)}): ${formatSigned(sizeMod)} к урону`);
  if (surfMeta.key !== "normal") notes.push(`Поверхность: ${surfMeta.label}`);
  if (safeLanding) notes.push("Безопасное приземление — урон от падения не получен.");

  return {
    heightM: rawHeightM, gravityG: g, gravityHeight, hasCatfall: catfall, agBonus: effAgBonus,
    acrobaticsDoS: dos, heightReduction, effectiveHeight, size: sizeVal, sizeMod,
    surface: surfMeta.key, surfaceLabel: surfMeta.label, surfaceMod: surfMeta.damageMod, surfaceMult: surfMeta.mult,
    flatBonus, safeLanding, damageFormula, damageType: "impact", environmental: true, ignoreArmor: false,
    penetration: 0, expectedMin, expectedMax, notes
  };
}

/** Рассчитывает, бросает и применяет урон падения с `environmental: true` и `prone` при непоглощённом уроне. */
export async function applyFallToActor(actor, opts = {}) {
  const calc = calculateFallDamage({ ...opts, actor });
  if (!actor) return { ok: false, reason: "no-actor", calc };
  if (!_isOwned(actor)) {
    globalThis.ui?.notifications?.warn?.(`Применить урон падения к «${actor.name}» может владелец или ГМ.`);
    return { ok: false, reason: "not-owner", calc };
  }
  if (calc.safeLanding) {
    if (!opts.silent) {
      const notesHtml = calc.notes.map(n => `<div class="roll-threshold">${esc(n)}</div>`).join("");
      await _postHazardChat(actor, `<div class="wh-roll-result"><div class="roll-header">${rollIcon("run", "#8fe0b0")}Падение (${calc.heightM} м, ${calc.gravityG}G) — ${esc(actor.name)}</div>${notesHtml}<div class="roll-outcome"><span class="roll-success">Благополучное приземление (0 урона)</span></div></div>`);
    }
    return { ok: true, safeLanding: true, calc, d10: 0, rawDamage: 0, netDamage: 0, proneApplied: false, damageResult: null, roll: null };
  }

  const rolled = await _rollDiceFormula("1d10", opts.forcedRoll);
  const d10 = rolled.total;
  const rawDamage = Math.max(0, Math.floor((d10 + calc.flatBonus) * calc.surfaceMult));
  const hitLocation = String(opts.hitLocation || "Нога").trim() || "Нога";
  const runner = typeof opts.applyDamageFn === "function" ? opts.applyDamageFn : applyDamageToActor;

  const damageResult = await runner(actor, {
    rawDamage, penetration: 0, damageType: "impact", hitLocation, attackerName: "Падение",
    weaponName: `Падение (${calc.heightM} м, ${calc.gravityG}G)`, environmental: true, ignoreArmor: Boolean(opts.ignoreArmor), ignoreShield: true, rearAttack: false
  });
  const netDamage = Math.max(0, Number(damageResult?.netDamage) || 0);
  const proneApplied = opts.applyProne !== false && netDamage > 0;
  if (proneApplied) await _updateDoc(actor, { "system.conditions.prone": true });

  if (!opts.silent) {
    const notesHtml = calc.notes.map(n => `<div class="roll-threshold">${esc(n)}</div>`).join("");
    const proneLine = proneApplied ? `<div class="roll-outcome"><span class="roll-failure">Персонаж сбит с ног (Повален) от удара о поверхность.</span></div>` : "";
    await _postHazardChat(actor, `<div class="wh-roll-result"><div class="roll-header">${rollIcon("warn", "#ff9a6a")}Падение (${calc.heightM} м, ${calc.gravityG}G) — ${esc(actor.name)}</div><div class="roll-damage-meta">Формула: <b>${esc(calc.damageFormula)}</b> (I, среда) · 1d10 = <b>${d10}</b> → урон <b>${rawDamage}</b> (место: ${esc(hitLocation)})</div>${notesHtml}${proneLine}</div>`, rolled.rollObj ? [rolled.rollObj] : []);
  }
  return { ok: true, safeLanding: false, calc, d10, rawDamage, netDamage, proneApplied, damageResult, roll: rolled.rollObj };
}

/** Открывает диалог расчёта и применения падения (WhDialog → DialogV2) в 1 клик. */
export function showFallingCalculatorDialog(actor = null, opts = {}) {
  const target = actor || globalThis.canvas?.tokens?.controlled?.[0]?.actor || globalThis.game?.user?.character || null;
  if (!target) { globalThis.ui?.notifications?.warn?.("⚠️ Выберите токен персонажа для калькулятора падения."); return null; }
  const initG = opts.gravityG ?? getSceneGravity(opts.scene ?? target.token?.parent ?? null);
  const initCatfall = actorHasCatfall(target);
  const initSize = Math.trunc(Number(target.system?.sizeTotal ?? target.system?.size) || 0);
  const surfaceOpts = Object.values(FALL_SURFACES).map(s => `<option value="${esc(s.key)}">${esc(s.label)}</option>`).join("");
  const previewInit = calculateFallDamage({ heightM: 5, gravityG: initG, actor: target, acrobaticsDoS: 0, hasCatfall: initCatfall, size: initSize, surface: "normal" });

  const content = `<form class="wh-fall-calc-form">
    <div class="form-group"><label>Высота (м)</label><input type="number" name="heightM" value="5" min="0" max="500" step="1"/></div>
    <div class="form-group"><label>Гравитация (G)</label><input type="number" name="gravityG" value="${esc(String(initG))}" min="0" max="5" step="0.1"/></div>
    <div class="form-group"><label>СУ Акробатики</label><input type="number" name="acrobaticsDoS" value="0" min="0" max="20" step="1"/></div>
    <div class="form-group"><label>Поверхность</label><select name="surface">${surfaceOpts}</select></div>
    <div class="form-group"><label>Локация</label><select name="hitLocation"><option value="Нога">Нога</option><option value="Торс">Торс</option></select></div>
    <div class="form-group"><label>Catfall (Кошачье приземление)</label><input type="checkbox" name="hasCatfall" ${initCatfall ? "checked" : ""}/></div>
    <div class="form-group"><label>Сбивать с ног при уроне</label><input type="checkbox" name="applyProne" checked/></div>
    <div class="wh-fall-preview" style="margin-top:8px;padding:6px;border:1px solid rgba(255,255,255,0.18);border-radius:4px;">${esc(`Прогноз: ${previewInit.damageFormula} Impact (эффект. высота ${previewInit.effectiveHeight} м)`)}</div>
  </form>`;

  const readForm = (rootEl) => {
    const el = rootEl?.[0] ?? rootEl, q = (sel) => el?.querySelector?.(sel);
    return {
      heightM: Number(q('[name="heightM"]')?.value ?? 5) || 0,
      gravityG: Number(q('[name="gravityG"]')?.value ?? initG),
      acrobaticsDoS: Math.max(0, Math.floor(Number(q('[name="acrobaticsDoS"]')?.value ?? 0) || 0)),
      surface: String(q('[name="surface"]')?.value || "normal"),
      hitLocation: String(q('[name="hitLocation"]')?.value || "Нога"),
      hasCatfall: Boolean(q('[name="hasCatfall"]')?.checked),
      applyProne: Boolean(q('[name="applyProne"]')?.checked)
    };
  };

  return new WhDialog({
    title: `Калькулятор падения — ${target.name || "Персонаж"}`,
    content,
    render: (html) => {
      const el = html?.[0] ?? html, preview = el?.querySelector?.(".wh-fall-preview");
      const sync = () => {
        if (!preview) return;
        const c = calculateFallDamage({ ...readForm(el), actor: target, size: initSize });
        preview.textContent = c.safeLanding
          ? "Прогноз: Безопасное приземление (0 урона)"
          : `Прогноз: ${c.damageFormula} Impact (${c.expectedMin}–${c.expectedMax} урона, эффект. высота ${c.effectiveHeight} м)`;
      };
      el?.querySelectorAll?.("input, select")?.forEach(inp => { inp.addEventListener("input", sync); inp.addEventListener("change", sync); });
    },
    buttons: {
      apply: { icon: '<i class="fa-solid fa-person-falling"></i>', label: "Применить падение", callback: (html) => applyFallToActor(target, { ...readForm(html), size: initSize }) },
      cancel: { icon: '<i class="fa-solid fa-xmark"></i>', label: "Отмена" }
    },
    default: "apply"
  }, { width: 420, classes: ["wh-fall-dialog"] }).render(true);
}

// ── 3. Трекер кислорода и удушья ──────────────────────────────────────────────

/** Определяет запас воздуха актора по надетой броне (`Void`/`Power`/`Sealed`), снаряжению и T.b. */
export function detectActorAirSupply(actor) {
  const tb = Math.max(1, _charBonus(actor, "t"));
  const items = actorItemsArray(actor);
  let sealedFound = null;

  for (const it of items) {
    if (!it || it.type !== "armor" || !it.system?.equipped) continue;
    if (Boolean(it.system?.helmetOff || isHelmetOffEffective(it))) continue;
    const at = String(it.system?.armorType || "").toLowerCase();
    const props = Array.isArray(it.system?.properties) ? it.system.properties.map(p => String(p).toLowerCase()) : [];
    if (POWER_VOID_ARMOR_TYPES.has(at) || props.includes("void")) {
      return { sealed: true, voidMode: true, defaultMinutes: 120, defaultRounds: 1200, source: String(it.name || "Пустотная / Силовая броня"), tb };
    }
    if (props.includes("sealed") && !sealedFound) {
      sealedFound = { sealed: true, voidMode: false, defaultMinutes: 60, defaultRounds: 600, source: String(it.name || "Герметичная броня"), tb };
    }
  }
  if (sealedFound) return sealedFound;

  for (const it of items) {
    if (!it || (it.type !== "gear" && it.type !== "implant")) continue;
    const nm = String(it.name || "");
    if (RE_VOID_GEAR.test(nm)) return { sealed: true, voidMode: true, defaultMinutes: 120, defaultRounds: 1200, source: nm, tb };
    if (RE_SEALED_GEAR.test(nm) && !sealedFound) sealedFound = { sealed: true, voidMode: false, defaultMinutes: 60, defaultRounds: 600, source: nm, tb };
  }
  return sealedFound || { sealed: false, voidMode: false, defaultMinutes: tb, defaultRounds: tb, source: "Задержка дыхания (T.b)", tb };
}

/** Возвращает текущее состояние кислорода актора из `flags.warhammer-dbc.oxygen` (или авто-дефолт). */
export function getOxygenState(actor) {
  const raw = _getFlag(actor, "oxygen");
  if (raw && typeof raw === "object") {
    const max = Math.max(1, Math.floor(Number(raw.max) || 1));
    return {
      active: Boolean(raw.active), cur: Math.max(0, Math.min(max, Math.floor(Number(raw.cur) || 0))), max,
      unit: raw.unit === "minutes" ? "minutes" : "rounds", sealed: Boolean(raw.sealed), voidMode: Boolean(raw.voidMode),
      suffocationRounds: Math.max(0, Math.floor(Number(raw.suffocationRounds) || 0)), source: String(raw.source || "")
    };
  }
  const supply = detectActorAirSupply(actor);
  const max = supply.sealed ? supply.defaultMinutes : supply.tb;
  return { active: false, cur: max, max, unit: supply.sealed ? "minutes" : "rounds", sealed: supply.sealed, voidMode: supply.voidMode, suffocationRounds: 0, source: supply.source };
}

/** Запускает отслеживание кислорода на акторе (`flags.warhammer-dbc.oxygen`). */
export async function startOxygenTracking(actor, { maxMinutes, maxRounds, unit, sealed, voidMode } = {}) {
  if (!actor) return { ok: false, reason: "no-actor", state: null };
  const supply = detectActorAirSupply(actor);
  const effVoidMode = voidMode !== undefined ? Boolean(voidMode) : supply.voidMode;
  const effSealed = sealed !== undefined ? Boolean(sealed) : (effVoidMode || supply.sealed);

  let effUnit, effMax;
  if (maxRounds != null && Number.isFinite(Number(maxRounds))) { effUnit = "rounds"; effMax = Math.max(1, Math.floor(Number(maxRounds))); }
  else if (maxMinutes != null && Number.isFinite(Number(maxMinutes))) { effUnit = unit === "rounds" ? "rounds" : "minutes"; effMax = Math.max(1, Math.floor(Number(maxMinutes) * (effUnit === "rounds" ? 10 : 1))); }
  else if (unit === "rounds") { effUnit = "rounds"; effMax = effVoidMode ? 1200 : (effSealed ? 600 : supply.tb); }
  else if (unit === "minutes") { effUnit = "minutes"; effMax = effVoidMode ? 120 : (effSealed ? 60 : supply.tb); }
  else { effUnit = (effSealed || effVoidMode) ? "minutes" : "rounds"; effMax = effVoidMode ? 120 : (effSealed ? 60 : supply.tb); }

  const state = { active: true, cur: effMax, max: effMax, unit: effUnit, sealed: effSealed, voidMode: effVoidMode, suffocationRounds: 0, source: supply.source };
  await _setFlag(actor, "oxygen", state);
  return { ok: true, state };
}

/** Конец хода: уменьшает `cur` на 1; при `cur <= 0` наращивает `suffocationRounds`, катит `T − 10×(n−1)` и при провале даёт +1 Усталости. */
export async function tickActorOxygenEndOfTurn(actor, { forcedRoll = null } = {}) {
  const raw = _getFlag(actor, "oxygen");
  if (!raw || typeof raw !== "object" || !raw.active) {
    return { ticked: false, suffocating: false, fatigueGain: 0, cur: 0, max: 0, suffocationRounds: 0, testResult: null, lines: [], rolls: [] };
  }
  const max = Math.max(1, Math.floor(Number(raw.max) || 1));
  const nextCur = Math.max(0, Math.floor(Number(raw.cur) || 0) - 1);
  const unit = raw.unit === "minutes" ? "minutes" : "rounds";
  const unitLabel = unit === "minutes" ? "мин" : "р.";
  const srcLabel = String(raw.source || (raw.sealed ? "герметичный запас" : "задержка дыхания"));
  const lines = [], rolls = [];

  if (nextCur > 0) {
    await _setFlag(actor, "oxygen", { ...raw, active: true, cur: nextCur, max, unit, suffocationRounds: 0 });
    const lowWarn = nextCur <= Math.max(1, Math.min(3, Math.ceil(max * 0.15)));
    lines.push(`🫧 Кислород (${esc(srcLabel)}): осталось <b>${nextCur}/${max} ${esc(unitLabel)}</b>${lowWarn ? ` <span class="roll-failure">(критический запас!)</span>` : ""}.`);
    return { ticked: true, suffocating: false, fatigueGain: 0, cur: nextCur, max, unit, suffocationRounds: 0, testResult: null, lines, rolls };
  }

  const suffRounds = Math.max(0, Math.floor(Number(raw.suffocationRounds) || 0)) + 1;
  const mod = -10 * (suffRounds - 1);
  const thr = _charTotal(actor, "t") + mod;
  const rolled = await _rollD100(forcedRoll);
  if (rolled.rollObj) rolls.push(rolled.rollObj);
  const res = evalTest(rolled.total, thr, testOpts(actor, "t"));

  let fatigueGain = 0, ko = false, koNote = "";
  if (!res.success) {
    fatigueGain = 1;
    const fRes = await _applyFatigueSafe(actor, 1);
    ko = Boolean(fRes?.ko);
    koNote = ` (${fRes.val}${ko ? " — без сознания!" : ""})`;
  }
  await _setFlag(actor, "oxygen", { ...raw, active: true, cur: 0, max, unit, suffocationRounds: suffRounds });

  const modLabel = mod === 0 ? "+0" : String(mod);
  lines.push(
    `🫧 <b>Удушье (раунд ${suffRounds})</b>: кислород <b>0/${max} ${esc(unitLabel)}</b> · `
    + `тест T${esc(modLabel)} (порог <b>${thr}</b>) — бросок <b>${rolled.total}</b>, `
    + (res.success
      ? `<span class="roll-success">выдержал (${res.deg} ${_degWord(res.deg)})</span>.`
      : `<span class="roll-failure">провал (${res.deg} ${_degWord(res.deg)}) → +1 Усталости</span>${esc(koNote)}!`)
  );
  return { ticked: true, suffocating: true, fatigueGain, ko, cur: 0, max, unit, suffocationRounds: suffRounds, testResult: { roll: rolled.total, threshold: thr, mod, ...res }, lines, rolls };
}

/** Восполняет запас кислорода актора до максимума и сбрасывает счётчик удушья. */
export async function refillActorOxygen(actor, { max = null, deactivate = false } = {}) {
  if (!actor) return { ok: false, reason: "no-actor", state: null };
  const curState = getOxygenState(actor);
  const nextMax = (max != null && Number.isFinite(Number(max))) ? Math.max(1, Math.floor(Number(max))) : curState.max;
  const state = { ...curState, active: deactivate ? false : curState.active, cur: nextMax, max: nextMax, suffocationRounds: 0 };
  await _setFlag(actor, "oxygen", state);
  return { ok: true, state };
}

/** Останавливает активный таймер кислорода на акторе и сбрасывает удушье. */
export async function stopOxygenTracking(actor) {
  if (!actor) return { ok: false, reason: "no-actor", state: null };
  const state = { ...getOxygenState(actor), active: false, suffocationRounds: 0 };
  await _setFlag(actor, "oxygen", state);
  return { ok: true, state };
}

// ── 4. Обработчик кликабельных кнопок карточек TacticalHazardBehavior ─────────

function _resolveHazardTarget(ds, explicitTarget = null) {
  if (explicitTarget) return explicitTarget;
  const au = String(ds.targetUuid || ds.actorUuid || "").trim();
  return resolveTokenActor({
    tokenUuid: au.includes(".Token.") ? au : "", tokenId: ds.tokenId || "", actorUuid: au, actorId: ds.actorId || ""
  }) || globalThis.canvas?.tokens?.controlled?.[0]?.actor || globalThis.game?.user?.character || null;
}

/**
 * Разрешает клик по `.wh-hazard-roll-btn` в карточке опасного региона `TacticalHazardBehavior`.
 * Поддерживает `data-hazard-action="damage"` и `data-hazard-action="resist"` с `environmental: true` (`Protective X`).
 */
export async function resolveHazardCardAction(dataset = {}, {
  targetActor = null, forcedRoll = null, forcedDamageRoll = null, silent = false, applyDamageFn = null
} = {}) {
  const ds = dataset || {};
  const action = String(ds.hazardAction || ds.action || "resist").trim().toLowerCase();
  const target = _resolveHazardTarget(ds, targetActor);
  if (!target) { globalThis.ui?.notifications?.warn?.("⚠️ Выберите токен цели для применения эффекта опасной зоны."); return { ok: false, reason: "no-target", action }; }
  if (!_isOwned(target)) { globalThis.ui?.notifications?.warn?.(`Нет прав применять эффект опасной зоны к «${target.name}».`); return { ok: false, reason: "not-owner", action }; }

  const kind = HAZARD_KIND_DEFAULTS[ds.hazardKind] ? ds.hazardKind : "radiation";
  const meta = HAZARD_KIND_DEFAULTS[kind];
  const label = String(ds.hazardLabel || ds.label || meta.label).trim();
  const environmental = ds.environmental !== "0" && ds.environmental !== false;
  const damageFormula = String(ds.damage || ds.damageFormula || "").trim();
  const penetration = Math.max(0, Math.floor(Number(ds.penetration) || 0));
  const damageType = String(ds.damageType || meta.dmgType || "energy").trim().toLowerCase();
  const subtype = String(ds.subtype ?? meta.subtype ?? "").trim();
  const hitLocation = String(ds.hitLocation || "Торс").trim() || "Торс";
  const ignoreArmor = ds.ignoreArmor === "1" || ds.ignoreArmor === true;
  const dmgRunner = typeof applyDamageFn === "function" ? applyDamageFn : applyDamageToActor;
  const dmgBase = { penetration, damageType, subtype, hitLocation, attackerName: label, weaponName: `${label} (среда)`, environmental, ignoreArmor, ignoreShield: true, rearAttack: false };

  if (action === "damage") {
    const rolled = await _rollDiceFormula(damageFormula || "1d10", forcedDamageRoll ?? forcedRoll);
    const damageResult = await dmgRunner(target, { rawDamage: rolled.total, ...dmgBase });
    return { ok: true, action: "damage", target, hazardKind: kind, label, environmental, rawDamage: rolled.total, damageResult, roll: rolled.rollObj };
  }

  const rawChar = String(ds.testChar || meta.testChar || "t").trim().toLowerCase();
  const charKey = CHARACTERISTICS[rawChar] ? rawChar : "t";
  const charAbbr = CHARACTERISTICS[charKey]?.abbr || charKey.toUpperCase();
  const testMod = Math.trunc(Number(ds.testMod) || 0);
  const baseVal = _charTotal(target, charKey), fatPen = evaluateFatiguePenalty(target, charKey).penalty;
  const thr = baseVal + testMod + fatPen;
  const rolled = await _rollD100(forcedRoll);
  const testRes = evalTest(rolled.total, thr, testOpts(target, charKey));
  const rolls = rolled.rollObj ? [rolled.rollObj] : [];

  let damageApplied = false, rawDamage = 0, damageResult = null, fatigueGain = 0, conditionApplied = "";
  const consequenceLines = [];

  if (!testRes.success) {
    if (damageFormula) {
      const dmgRolled = await _rollDiceFormula(damageFormula, forcedDamageRoll);
      rawDamage = dmgRolled.total;
      if (dmgRolled.rollObj) rolls.push(dmgRolled.rollObj);
      damageResult = await dmgRunner(target, { rawDamage, ...dmgBase });
      damageApplied = true;
      consequenceLines.push(`Урон среды: <b>${rawDamage}</b> (Pen ${penetration}, ${esc(damageType)})`);
    }
    const condKey = String(ds.condition || "").trim();
    if (condKey && RE_SAFE_COND_KEY.test(condKey)) {
      const sev = Math.max(1, Math.trunc(Number(ds.severity) || 1));
      const condPatch = { [`system.conditions.${condKey}`]: true };
      if (condKey === "radiation") {
        const cur = Math.max(0, Math.trunc(Number(target.system?.conditions?.radiationLevel) || 0));
        condPatch["system.conditions.radiationLevel"] = Math.max(cur, sev);
      } else if (condKey === "burning") {
        const cur = Math.max(0, Math.trunc(Number(target.system?.conditions?.burningLevel) || 0));
        condPatch["system.conditions.burningLevel"] = Math.max(cur, sev);
      }
      await _updateDoc(target, condPatch);
      conditionApplied = condKey;
      const lvl = condKey === "radiation" ? condPatch["system.conditions.radiationLevel"]
        : condKey === "burning" ? condPatch["system.conditions.burningLevel"] : 0;
      consequenceLines.push(`Наложено состояние: <b>${esc(condKey)}${lvl ? ` (${lvl})` : ""}</b>`);
    }
    const explicitFat = Math.max(0, Math.floor(Number(ds.fatigue) || 0));
    const autoFat = explicitFat > 0 ? explicitFat : (!damageFormula && (kind === "radiation" || kind === "vacuum" || kind === "toxic") ? 1 : 0);
    if (autoFat > 0) {
      const fRes = await _applyFatigueSafe(target, autoFat);
      fatigueGain = autoFat;
      consequenceLines.push(`+${autoFat} Усталости (${fRes.val}${fRes.ko ? " — без сознания!" : ""})`);
    }
  }

  if (!silent) {
    const modTxt = testMod !== 0 ? ` ${formatSigned(testMod)}` : "";
    const fatTxt = fatPen !== 0 ? ` (${formatSigned(fatPen)} уст.)` : "";
    const consHtml = consequenceLines.length ? `<div class="roll-damage-meta">${consequenceLines.join(" · ")}</div>` : "";
    await _postHazardChat(target, `<div class="wh-roll-result">
      <div class="roll-header">${rollIcon("warn", "#ffb84d")}Опасная зона: ${esc(label)} — ${esc(target.name)}</div>
      <div class="roll-threshold">${esc(charAbbr)} <b>${baseVal}</b>${esc(modTxt)}${esc(fatTxt)} → Порог: <b>${thr}</b> · Бросок: <b>${rolled.total}</b></div>
      <div class="roll-outcome">${testRes.success
        ? `<span class="roll-success">Сопротивление успешно (${testRes.deg} ${_degWord(testRes.deg)})!</span>`
        : `<span class="roll-failure">Провал сопротивления (${testRes.deg} ${_degWord(testRes.deg)})!</span>`}${testNotes(testRes)}</div>
      ${consHtml}
    </div>`, rolls);
  }

  return {
    ok: true, action: "resist", resisted: Boolean(testRes.success), target, hazardKind: kind, label, environmental,
    charKey, threshold: thr, testResult: { roll: rolled.total, threshold: thr, mod: testMod, ...testRes },
    damageApplied, rawDamage, damageResult, fatigueGain, conditionApplied, rolls
  };
}
