// module/apps/veil/rituals.mjs
// Вкладка «Ритуалы»: расчёт порога (включая синергии Нумерологии), пресеты,
// бросок, провалы (Отвращение с бросками Порчи/урона, «Что Посеешь…», Феномены)
// и пост-эффекты успеха по категориям (Призыв, Проклятья, Круги, Экзорцизм).

import {
  RITUAL_TYPES, RITUAL_TYPES_MAP, TEST_CHARS, RITUAL_SUMMON_MODS, CURSE_FAMILIARITY,
  CURSE_SYMPATHY, NUMEROLOGY, lookupAversion, SUMMON_FORMS,
  buildRitualSkills, ritualSkillOption, ritualDegrees, charAbbr
} from "../../constants/rituals.mjs";
import { getPhenomenon, getPeril } from "../../constants/psyker-tables.mjs";
import { ritualPresetGroups, applyRitualPreset } from "../../constants/ritual-presets.mjs";
import { veilIcon } from "../../constants/veil-icons.mjs";
import { veilShift } from "../../helpers/veil-state.mjs";
import { chatMode, applyChatMode } from "../../helpers/utils.mjs";
import { esc } from "../../helpers/html.mjs";
import {
  lookupCurseSpec,
  lookupCircleSpec,
  lookupExorcismSpec,
  startDaemonManifestation,
  rollDaemonManifestationRounds,
  recordWhatYouSow
} from "../../combat/ritual-manifestation.mjs";
import { ritualActorsList } from "./state.mjs";

const _sgn = (n) => (n >= 0 ? "+" : "") + n;

/**
 * Канонические числовые и механические модификаторы 4 синергий Нумерологии (DoomBC):
 *  • numeric   — Числовая Синергия (исследование +20/5У): время ×2, переброс тестов и бросков;
 *  • geometric — Геометрическая Синергия (исследование +0/15У): тест с A, при успехе Успехи ×1.5▲;
 *  • temporal  — Темпоральная Синергия (исследование −10/30У): базовая удачная дата +10 (доп. +5..+50 в numMod);
 *  • geomantic — Геомантическая Синергия (исследование −20/50У): базовое место силы +10 (доп. +5..+50 в numMod).
 */
export const NUMEROLOGY_SYNERGY_SPECS = Object.freeze({
  numeric:   Object.freeze({ mod: 0,  reroll: true,  dosMult: 1,   rowLabel: "Нумерология: Числовая Синергия (время ×2)", badge: "переброс" }),
  geometric: Object.freeze({ mod: 0,  reroll: false, dosMult: 1.5, rowLabel: "Нумерология: Геометрическая Синергия (+A)",   badge: "×1.5 У▲" }),
  temporal:  Object.freeze({ mod: 10, reroll: false, dosMult: 1,   rowLabel: "Нумерология: Темпоральная Синергия (дата)",   badge: "+10" }),
  geomantic: Object.freeze({ mod: 10, reroll: false, dosMult: 1,   rowLabel: "Нумерология: Геомантическая Синергия (место)", badge: "+10" })
});

/** Вычислить суммарный вклад чекбоксов Нумерологии и ручного поля `numMod`. */
export function computeNumerologySummary(R = {}) {
  const activeMap = R.numerology && typeof R.numerology === "object" ? R.numerology : {};
  const activeKeys = [];
  const rows = [];
  let synergyMod = 0;
  let reroll = false;
  let dosMultiplier = 1;

  for (const item of NUMEROLOGY) {
    if (!activeMap[item.key]) continue;
    activeKeys.push(item.key);
    const spec = NUMEROLOGY_SYNERGY_SPECS[item.key];
    if (!spec) continue;
    synergyMod += spec.mod;
    if (spec.reroll) reroll = true;
    if (spec.dosMult > dosMultiplier) dosMultiplier = spec.dosMult;
    rows.push({
      key: item.key,
      label: spec.rowLabel,
      val: spec.mod,
      signed: spec.mod ? _sgn(spec.mod) : spec.badge
    });
  }

  const manualMod = Number(R.numMod) || 0;
  if (manualMod) {
    rows.push({
      key: "numMod",
      label: "Нумерология (даты/места)",
      val: manualMod,
      signed: _sgn(manualMod)
    });
  }

  return {
    activeKeys,
    synergyMod,
    manualMod,
    totalMod: synergyMod + manualMod,
    reroll,
    dosMultiplier,
    rows
  };
}

export function buildRitualData(app) {
  const R = app.ritual;
  const actors = ritualActorsList();
  if (!actors.find(a => a.id === R.ritualistId)) {
    R.ritualistId = actors[0]?.id || "";
    R.skillValue = "";
    R.testChar = "";
  }
  const actor = game.actors.get(R.ritualistId) || null;
  const chars = actor?.system?.characteristics || {};

  const skills = actor ? buildRitualSkills(actor) : [];
  if (!skills.find(s => s.value === R.skillValue)) {
    R.skillValue = skills[0]?.value || "";
    R.testChar = "";
  }
  const skillOpt = ritualSkillOption(skills, R.skillValue);
  if (!R.testChar) R.testChar = skillOpt?.char || "int";

  const charAdj = (skillOpt && R.testChar !== skillOpt.char)
    ? ((chars[R.testChar]?.total ?? 0) - (chars[skillOpt.char]?.total ?? 0)) : 0;
  const baseVal = skillOpt ? skillOpt.total + charAdj : -20;

  const isCurse = R.type === "curse";
  const assistTotal = (R.assistants || 0) * (R.assistBonus || 0);
  const isSummonLike = ["summon", "dominion", "binding", "gate"].includes(R.type);
  const summonTotal = isSummonLike
    ? RITUAL_SUMMON_MODS.reduce((s, m) => s + (R.summon?.[m.key] ? m.value : 0), 0)
    : 0;
  const famVal = isCurse ? (CURSE_FAMILIARITY.find(f => f.key === R.curseFam)?.value || 0) : 0;
  const sympTotal = isCurse ? CURSE_SYMPATHY.reduce((s, m) => s + (R.curseSymp?.[m.key] ? m.value : 0), 0) : 0;
  const prMax = actor?.system?.psyker ? 2 * (actor.system.psyker.rating || 0) : 0;
  const prBonus = R.psyker ? Math.min(R.psykerBonus || 0, prMax) : 0;
  const numerologySummary = computeNumerologySummary(R);
  const numMod = R.numMod || 0;

  const threshold = baseVal + (R.gmMod || 0) + assistTotal + summonTotal + famVal + sympTotal + prBonus + numerologySummary.totalMod;

  const rows = [
    { label: skillOpt ? `${skillOpt.label} (${charAbbr(R.testChar)})` : "— навык —", val: baseVal, primary: true, signed: _sgn(baseVal) },
    { label: "Сложность ритуала", val: R.gmMod || 0, signed: _sgn(R.gmMod || 0) },
    ...(assistTotal ? [{ label: `Ассистенты ×${R.assistants}`, val: assistTotal, signed: _sgn(assistTotal) }] : []),
    ...(summonTotal ? [{ label: "Модификаторы призыва", val: summonTotal, signed: _sgn(summonTotal) }] : []),
    ...(isCurse && famVal ? [{ label: "Знакомство с целью", val: famVal, signed: _sgn(famVal) }] : []),
    ...(isCurse && sympTotal ? [{ label: "Симпатия", val: sympTotal, signed: _sgn(sympTotal) }] : []),
    ...(prBonus ? [{ label: "Псайкер (+2×PR)", val: prBonus, signed: _sgn(prBonus) }] : []),
    ...numerologySummary.rows
  ];

  return {
    actors: actors.map(a => ({ ...a, selected: a.id === R.ritualistId })),
    ritualistId: R.ritualistId,
    hasActor: !!actor, ritualistName: actor?.name || "",
    types: RITUAL_TYPES.map(t => ({ ...t, selected: t.key === R.type })),
    isCurse, isSummonLike,
    name: R.name, gmMod: R.gmMod, assistants: R.assistants, assistBonus: R.assistBonus,
    skills: skills.map(s => ({ value: s.value, label: s.label, selected: s.value === R.skillValue })),
    testChars: TEST_CHARS.map(c => ({ ...c, selected: c.key === R.testChar })),
    summonMods: RITUAL_SUMMON_MODS.map(m => ({ ...m, signed: _sgn(m.value), pos: m.value > 0, active: !!R.summon?.[m.key] })),
    famOptions: CURSE_FAMILIARITY.map(f => ({ ...f, signed: _sgn(f.value), selected: f.key === R.curseFam })),
    sympMods: CURSE_SYMPATHY.map(m => ({ ...m, signed: _sgn(m.value), active: !!R.curseSymp?.[m.key] })),
    numerology: NUMEROLOGY.map(n => ({ ...n, active: !!R.numerology?.[n.key] })),
    numerologySummary,
    numMod, psyker: R.psyker, psykerBonus: R.psykerBonus, prMax,
    summonForms: SUMMON_FORMS,
    presetGroups: ritualPresetGroups(),
    rows, threshold, thresholdSigned: _sgn(threshold),
    aversionPerFail: R.aversionPerFail
  };
}

export function applyPresetToRitual(app, idxStr) {
  if (idxStr === "" || idxStr == null) return;
  const actor = game.actors.get(app.ritual.ritualistId);
  if (!actor) { ui.notifications?.warn("Ритуал: выберите Ритуалиста."); app.render(false); return; }
  const applied = applyRitualPreset(actor, Number(idxStr), buildRitualSkills);
  if (applied) Object.assign(app.ritual, applied);
  app.render(false);
}

/**
 * Разрешить провал ритуала:
 *  • Отвращение Варпа — броски d100 + фактические броски Порчи (1d5/1d10) и урона (2d10 E, Pen 2, Warp Weapon)
 *    + интерактивная кнопка `.wh-ritual-aversion-btn` (и `.wh-ritual-manifest-btn` для Нападения/Одержимости);
 *  • Проклятье — «Что Посеешь…» (запись флага `whatYouSow` на кастера + кнопка `.wh-ritual-curse-btn` отката);
 *  • Феномен / Варп-Прорыв — таблица d100 + аномалии «Жабьей Книги».
 */
export async function resolveRitualFailure(R, failures, prMax, allRolls, ctx = {}) {
  const kind = RITUAL_TYPES_MAP[R.type]?.failure || "phenomenon";
  if (kind === "none") return "";
  const prBonus = R.psyker ? Math.min(R.psykerBonus || 0, prMax) : 0;
  const perFail = (R.aversionPerFail !== "" && R.aversionPerFail != null && Number.isFinite(Number(R.aversionPerFail)))
    ? Number(R.aversionPerFail) : 5;
  const extra = Math.max(0, failures - 1) * perFail + prBonus;
  const extraTxt = extra ? ` +${extra}` : "";
  const actor = ctx.actor || (R.ritualistId ? globalThis.game?.actors?.get?.(R.ritualistId) : null) || null;
  const actorUuid = String(ctx.casterUuid || actor?.uuid || actor?.id || "");
  const ritualName = String(ctx.ritualName || R.name || RITUAL_TYPES_MAP[R.type]?.label || "Ритуал");

  if (kind === "aversion") {
    const aRoll = await new Roll("1d100").evaluate(); allRolls.push(aRoll);
    const total = aRoll.total + extra;
    const a = lookupAversion(total);
    let shifted = false;
    if (a.veil && globalThis.game?.user?.isGM) {
      await veilShift(a.veil, `Отвращение Варпа: ${a.name}`);
      shifted = true;
    }

    let corVal = 0;
    let dmgVal = 0;
    let swarmCount = 0;
    const rollLines = [];

    if (a.corruption) {
      const corRoll = await new Roll(a.corruption).evaluate();
      allRolls.push(corRoll);
      corVal = Math.max(1, Number(corRoll.total) || 1);
      rollLines.push(`🌀 Порча (${esc(a.corruption)}): <b>+${corVal}</b>`);
    }
    if (a.damage) {
      const dmgRoll = await new Roll(a.damage).evaluate();
      allRolls.push(dmgRoll);
      dmgVal = Math.max(1, Number(dmgRoll.total) || 1);
      rollLines.push(`⚡ Урон Варпа (${esc(a.damage)} E, Pen 2, Warp Weapon): <b>${dmgVal}</b>`);
    }
    if (a.key === "consumed") {
      const swarmRoll = await new Roll("5d10").evaluate();
      allRolls.push(swarmRoll);
      swarmCount = Math.max(5, Number(swarmRoll.total) || 5);
      rollLines.push(`⛧ Из разлома вырывается низших демонов (5d10): <b>${swarmCount}</b>`);
    }

    const actionBtns = [];
    if (corVal > 0 || dmgVal > 0) {
      const btnParts = [];
      if (corVal > 0) btnParts.push(`+${corVal} Порчи`);
      if (dmgVal > 0) btnParts.push(`${dmgVal} E Pen 2`);
      actionBtns.push(`<button type="button" class="wh-ritual-aversion-btn"
        data-actor-uuid="${esc(actorUuid)}"
        data-aversion-key="${esc(a.key)}"
        data-aversion-name="${esc(a.name)}"
        data-corruption="${corVal}"
        data-damage="${dmgVal}"
        data-penetration="${dmgVal > 0 ? 2 : 0}"
        data-veil="${a.veil || 0}"
        data-veil-shifted="${shifted ? "1" : "0"}">
        ⚡ Применить Отвращение (${esc(btnParts.join(" · "))})
      </button>`);
    }
    if (a.key === "assault" || a.key === "possession") {
      actionBtns.push(`<button type="button" class="wh-ritual-manifest-btn"
        data-caster-uuid="${esc(actorUuid)}"
        data-ritual-name="${esc(`Отвращение: ${a.name}`)}"
        data-ritual-type="aversion"
        data-dos="${failures}">
        🌀 Таймер проявления враждебного демона
      </button>`);
    }

    return `<div class="wh-ritual-fail wv-tier-torn">
      <div class="rf-title">${veilIcon("spiral")} Отвращение Варпа: ${aRoll.total}${extraTxt} = <b>${total}</b> → ${esc(a.name)}</div>
      <div class="rf-text">${esc(a.text)}</div>
      ${rollLines.length ? `<div class="rf-rolls">${rollLines.join(" · ")}</div>` : ""}
      ${a.veil ? `<div class="rf-veil">Завеса истончается на +${a.veil}.</div>` : ""}
      ${actionBtns.length ? `<div class="wh-ritual-actions">${actionBtns.join("")}</div>` : ""}
    </div>`;
  }

  if (kind === "curse") {
    const spec = lookupCurseSpec(ritualName);
    const backlashPen = Math.min(-10, spec.penalty || -10);
    if (actor && (actor.isOwner || globalThis.game?.user?.isGM)) {
      await recordWhatYouSow(actor, {
        ritualName,
        penalty: backlashPen,
        dos: Math.max(1, failures),
        active: true,
        triggered: false,
        reason: "ritualFailure"
      });
    }
    return `<div class="wh-ritual-fail wv-tier-torn">
      <div class="rf-title">${veilIcon("demon")} «Что Посеешь…»</div>
      <div class="rf-text">Вырвавшиеся энергии проклинают самого Ритуалиста. При наличии ассистентов проклятье падает на главного Ритуалиста, но он может пройти Scholastic Lore (Occult) −20, чтобы перенаправить его на ассистента.</div>
      <div class="wh-ritual-actions">
        <button type="button" class="wh-ritual-curse-btn"
          data-mode="backlash"
          data-caster-uuid="${esc(actorUuid)}"
          data-ritual-name="${esc(ritualName)}"
          data-dos="${Math.max(1, failures)}"
          data-penalty="${backlashPen}">
          ☠️ Применить откат «Что Посеешь…» (${backlashPen})
        </button>
      </div>
    </div>`;
  }

  const fRoll = await new Roll("1d100").evaluate(); allRolls.push(fRoll);
  const total = fRoll.total + extra;
  const asBreach = kind === "breach" || total >= 75;
  const obj = asBreach ? getPeril(total) : getPhenomenon(total);
  const nm = obj.label || obj.name || (asBreach ? "Варп-Прорыв" : "Феномен");
  const tx = obj.text || obj.effect || obj.desc || "";
  const failLabel = asBreach ? `${veilIcon("storm")} Варп-Прорыв` : `${veilIcon("star")} Психический Феномен`;
  return `<div class="wh-ritual-fail wv-tier-thin">
    <div class="rf-title">${failLabel}: ${fRoll.total}${extraTxt} = <b>${total}</b> → ${esc(nm)}</div>
    ${tx ? `<div class="rf-text">${esc(tx)}</div>` : ""}
    ${obj.toad && obj.anomaly ? `<div class="rf-text"><i>Аномалия (при повторе на том же месте; «Жабья Книга»): ${esc(obj.anomaly)}</i></div>` : ""}</div>`;
}

/**
 * Построить HTML-блок пост-эффектов и 1-клик кнопок для успешного ритуала по его категории
 * (Призыв / Проклятья / Круги / Экзорцизм).
 */
export function buildRitualSuccessPostEffectsHtml({
  actor = null,
  ritualType = "other",
  ritualName = "",
  deg = 1,
  threshold = 0,
  roundsPreview = null,
  autoStartedDaemonName = ""
} = {}) {
  const casterUuid = String(actor?.uuid || actor?.id || "");
  const casterName = String(actor?.name || "");
  const effDeg = Math.max(1, Math.floor(Number(deg) || 1));
  const safeName = String(ritualName || RITUAL_TYPES_MAP[ritualType]?.label || "Ритуал");

  if (["summon", "dominion", "binding", "gate"].includes(ritualType)) {
    const rCount = Math.max(2, Number(roundsPreview) || 2);
    const autoNote = autoStartedDaemonName
      ? `<div class="rf-text">⏱️ Таймер проявления запущен на <b>${esc(autoStartedDaemonName)}</b>: <b>${rCount}</b> раунд(ов) (авто-тик в конце хода).</div>`
      : `<div class="rf-text">Истинная Форма: расчётная длительность проявления <b>${rCount}</b> раунд(ов). Отметьте призванного демона и запустите таймер.</div>`;
    return `<div class="wh-ritual-post wh-ritual-post-summon">
      <div class="rf-title">${veilIcon("demon")} Пост-эффект: Призыв / Связывание</div>
      ${autoNote}
      <div class="wh-ritual-actions">
        <button type="button" class="wh-ritual-manifest-btn"
          data-caster-uuid="${esc(casterUuid)}"
          data-ritual-name="${esc(safeName)}"
          data-ritual-type="${esc(ritualType)}"
          data-dos="${effDeg}"
          data-rounds="${rCount}">
          🌀 Запустить таймер проявления (${rCount} р.)
        </button>
      </div>
    </div>`;
  }

  if (ritualType === "curse") {
    const spec = lookupCurseSpec(safeName);
    return `<div class="wh-ritual-post wh-ritual-post-curse">
      <div class="rf-title">${veilIcon("eye")} Пост-эффект: Проклятье</div>
      <div class="rf-text">${esc(spec.note)} · Длительность: <b>${spec.days} дн.</b>. На кастере активировано отслеживание отката «Что Посеешь…».</div>
      <div class="wh-ritual-actions">
        <button type="button" class="wh-ritual-curse-btn"
          data-mode="apply"
          data-caster-uuid="${esc(casterUuid)}"
          data-caster-name="${esc(casterName)}"
          data-ritual-name="${esc(safeName)}"
          data-dos="${effDeg}"
          data-penalty="${spec.penalty}"
          data-duration-days="${spec.days}">
          ☠️ Наложить Проклятье (${spec.penalty})
        </button>
        <button type="button" class="wh-ritual-curse-btn"
          data-mode="backlash"
          data-caster-uuid="${esc(casterUuid)}"
          data-ritual-name="${esc(safeName)}"
          data-dos="${effDeg}"
          data-penalty="${spec.penalty}">
          🔁 Откат «Что Посеешь…»
        </button>
      </div>
    </div>`;
  }

  if (ritualType === "circle") {
    const spec = lookupCircleSpec(safeName);
    const rounds = effDeg * 10;
    return `<div class="wh-ritual-post wh-ritual-post-circle">
      <div class="rf-title">${veilIcon("star")} Пост-эффект: Ритуальный круг</div>
      <div class="rf-text">${esc(spec.note)} · Длительность: <b>${rounds} р.</b> (выберите цели или оставьте для Ритуалиста).</div>
      <div class="wh-ritual-actions">
        <button type="button" class="wh-ritual-circle-btn"
          data-caster-uuid="${esc(casterUuid)}"
          data-caster-name="${esc(casterName)}"
          data-ritual-name="${esc(safeName)}"
          data-dos="${effDeg}"
          data-rounds="${rounds}">
          🛡️ Наложить защиту круга (+${spec.wardWp} W · ${rounds} р.)
        </button>
      </div>
    </div>`;
  }

  if (ritualType === "exorcism") {
    const spec = lookupExorcismSpec(safeName);
    const modSigned = spec.defMod ? ` (${_sgn(spec.defMod)})` : "";
    return `<div class="wh-ritual-post wh-ritual-post-exorcism">
      <div class="rf-title">${veilIcon("ritual")} Пост-эффект: Экзорцизм</div>
      <div class="rf-text">${esc(spec.note)} Отметьте одержимого или демона (T) для встречного теста Силы Воли.</div>
      <div class="wh-ritual-actions">
        <button type="button" class="wh-ritual-exorcism-btn"
          data-caster-uuid="${esc(casterUuid)}"
          data-caster-deg="${effDeg}"
          data-caster-threshold="${Number(threshold) || 0}"
          data-ritual-name="${esc(safeName)}"
          data-mod="${spec.defMod}">
          ✝️ Встречный тест Экзорцизма · W${esc(modSigned)} (против ${effDeg} СУ)
        </button>
      </div>
    </div>`;
  }

  return "";
}

export async function castRitual(app) {
  const R = app.ritual;
  const actor = game.actors.get(R.ritualistId);
  // _ritualData может автоматически выбрать нового участника при смене состава.
  if (!actor || !ritualActorsList().some(a => a.id === actor.id)) {
    ui.notifications?.warn("Ритуал: выберите доступного Ритуалиста.");
    return;
  }
  const d = app._ritualData();
  const threshold = d.threshold;
  const numSum = d.numerologySummary || computeNumerologySummary(R);
  const roll = await new Roll("1d100").evaluate();
  let rv = roll.total;
  let deg = ritualDegrees(rv, threshold);
  const allRolls = [roll];
  let rerollNote = "";

  // Числовая Синергия: автоматический переброс при провале (берётся лучший результат).
  if (numSum.reroll && deg <= 0) {
    const reroll = await new Roll("1d100").evaluate();
    allRolls.push(reroll);
    const deg2 = ritualDegrees(reroll.total, threshold);
    if (deg2 > deg) {
      rerollNote = `Числовая Синергия (переброс): ${rv} → <b>${reroll.total}</b>`;
      rv = reroll.total;
      deg = deg2;
    } else {
      rerollNote = `Числовая Синергия (переброс ${reroll.total} не улучшил ${rv})`;
    }
  }

  const success = deg > 0;
  let effectiveDeg = deg;
  let geoNote = "";
  if (success && numSum.dosMultiplier > 1) {
    effectiveDeg = Math.ceil(deg * numSum.dosMultiplier);
    geoNote = `Геометрическая Синергия (×1.5▲): ${deg} → <b>${effectiveDeg}</b> Успех(ов)`;
  }

  const typeLabel = RITUAL_TYPES_MAP[R.type]?.label || R.type;
  const ritualName = R.name || typeLabel;
  const breakdown = d.rows.map(r => `${r.label}: ${r.signed}`).join(" · ");

  let postHtml = "";
  let failHtml = "";
  if (success) {
    let roundsPreview = null;
    let autoStartedDaemonName = "";
    if (["summon", "dominion", "binding", "gate"].includes(R.type)) {
      const targetedDaemon = [...(globalThis.game?.user?.targets ?? [])]
        .map(t => t?.actor ?? t?.document?.actor)
        .find(a => a && (a.type === "daemon" || a.type === "demonPrince"));
      const rolledDur = await rollDaemonManifestationRounds(targetedDaemon || actor);
      if (rolledDur.rollObj) allRolls.push(rolledDur.rollObj);
      roundsPreview = rolledDur.rounds;
      if (targetedDaemon && (targetedDaemon.isOwner || globalThis.game?.user?.isGM)) {
        await startDaemonManifestation(targetedDaemon, {
          rounds: roundsPreview,
          summonerUuid: actor.uuid || actor.id || "",
          ritualName
        });
        autoStartedDaemonName = targetedDaemon.name || "Демон";
      }
    } else if (R.type === "curse" && (actor.isOwner || globalThis.game?.user?.isGM)) {
      const cSpec = lookupCurseSpec(ritualName);
      await recordWhatYouSow(actor, {
        ritualName,
        penalty: cSpec.penalty,
        dos: effectiveDeg,
        active: true,
        triggered: false,
        reason: "curseCast"
      });
    }
    postHtml = buildRitualSuccessPostEffectsHtml({
      actor,
      ritualType: R.type,
      ritualName,
      deg: effectiveDeg,
      threshold,
      roundsPreview,
      autoStartedDaemonName
    });
  } else {
    failHtml = await resolveRitualFailure(R, Math.abs(deg), d.prMax, allRolls, {
      actor,
      casterUuid: actor.uuid || actor.id || "",
      ritualName
    });
  }

  const rollMode = chatMode();
  const dice = (await Promise.all(allRolls.map(r => r.render()))).join("");
  await ChatMessage.create(applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="wh-roll-result wh-ritual-card">
      <div class="roll-header">${veilIcon("ritual")} Ритуал: ${esc(ritualName)}</div>
      <div class="roll-threshold">${esc(actor.name)} · ${esc(typeLabel)} → Порог: <b>${threshold}</b></div>
      <div class="roll-threshold" style="font-size:0.8em;opacity:0.85;">${esc(breakdown)}</div>
      <div class="roll-dice">Бросок: <b>${rv}</b></div>
      ${rerollNote ? `<div class="roll-threshold" style="font-size:0.82em;">${rerollNote}</div>` : ""}
      ${geoNote ? `<div class="roll-threshold" style="font-size:0.82em;">${geoNote}</div>` : ""}
      <div class="roll-outcome">${success
        ? `<span class="roll-success">Ритуал удался — ${effectiveDeg} ${effectiveDeg === 1 ? "Успех" : "Успех(ов)"}</span>`
        : `<span class="roll-failure">Ритуал провален — ${Math.abs(deg)} Провал(ов)</span>`}</div>
      ${postHtml}
      ${failHtml}
      <details class="roll-dice-details"><summary>📊 Показать кубы</summary>${dice}</details>
    </div>`,
    rolls: allRolls, sound: CONFIG.sounds.dice
  }, rollMode));
}

export function wireRitualListeners(app, el, rr) {
  const R = app.ritual;
  const bindR = (name, key, num = false) =>
    el.querySelector(`[name=${name}]`)?.addEventListener("change", e => {
      R[key] = num ? (parseInt(e.target.value) || 0) : e.target.value;
      rr();
    });
  // При смене Ритуалиста сбрасываем testChar и skillValue, чтобы не оставалась чужая характеристика.
  el.querySelector("[name=ritActor]")?.addEventListener("change", e => {
    R.ritualistId = e.target.value;
    R.skillValue = "";
    R.testChar = "";
    rr();
  });
  bindR("ritType", "type");
  el.querySelector("[name=ritSkill]")?.addEventListener("change", e => {
    R.skillValue = e.target.value;
    R.testChar = "";
    rr();
  });
  bindR("ritChar", "testChar");
  bindR("ritGmMod", "gmMod", true); bindR("ritAssist", "assistants", true);
  bindR("ritAssistB", "assistBonus", true); bindR("ritNumMod", "numMod", true);
  bindR("ritPerFail", "aversionPerFail", true); bindR("ritCurseFam", "curseFam");
  el.querySelectorAll("[data-num]").forEach(cb => cb.addEventListener("change", e => {
    R.numerology[cb.dataset.num] = e.target.checked; rr();
  }));
  el.querySelector("[name=ritPreset]")?.addEventListener("change", e => app._applyPreset(e.target.value));
  el.querySelector("[name=ritName]")?.addEventListener("change", e => { R.name = e.target.value; });
  el.querySelector("[name=ritPsyker]")?.addEventListener("change", e => { R.psyker = e.target.checked; rr(); });
  el.querySelector("[name=ritPsykerB]")?.addEventListener("change", e => { R.psykerBonus = parseInt(e.target.value) || 0; rr(); });
  el.querySelectorAll("[data-summon]").forEach(cb => cb.addEventListener("change", e => {
    R.summon[cb.dataset.summon] = e.target.checked; rr();
  }));
  el.querySelectorAll("[data-symp]").forEach(cb => cb.addEventListener("change", e => {
    R.curseSymp[cb.dataset.symp] = e.target.checked; rr();
  }));
  el.querySelector("[data-act=castRitual]")?.addEventListener("click", () => app._castRitual());
}
