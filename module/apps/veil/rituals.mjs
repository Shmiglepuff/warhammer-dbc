// module/apps/veil/rituals.mjs
// Вкладка «Ритуалы»: расчёт порога, пресеты, бросок, провалы (Отвращение/Феномены/Проклятье).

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
import { ritualActorsList } from "./state.mjs";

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
    ? RITUAL_SUMMON_MODS.reduce((s, m) => s + (R.summon[m.key] ? m.value : 0), 0)
    : 0;
  const famVal = isCurse ? (CURSE_FAMILIARITY.find(f => f.key === R.curseFam)?.value || 0) : 0;
  const sympTotal = isCurse ? CURSE_SYMPATHY.reduce((s, m) => s + (R.curseSymp[m.key] ? m.value : 0), 0) : 0;
  const prMax = actor?.system?.psyker ? 2 * (actor.system.psyker.rating || 0) : 0;
  const prBonus = R.psyker ? Math.min(R.psykerBonus || 0, prMax) : 0;
  const numMod = R.numMod || 0;

  const threshold = baseVal + (R.gmMod || 0) + assistTotal + summonTotal + famVal + sympTotal + prBonus + numMod;

  const sgn = (n) => (n >= 0 ? "+" : "") + n;
  const rows = [
    { label: skillOpt ? `${skillOpt.label} (${charAbbr(R.testChar)})` : "— навык —", val: baseVal, primary: true },
    { label: "Сложность ритуала", val: R.gmMod || 0 },
    ...(assistTotal ? [{ label: `Ассистенты ×${R.assistants}`, val: assistTotal }] : []),
    ...(summonTotal ? [{ label: "Модификаторы призыва", val: summonTotal }] : []),
    ...(isCurse && famVal ? [{ label: "Знакомство с целью", val: famVal }] : []),
    ...(isCurse && sympTotal ? [{ label: "Симпатия", val: sympTotal }] : []),
    ...(prBonus ? [{ label: "Псайкер (+2×PR)", val: prBonus }] : []),
    ...(numMod ? [{ label: "Нумерология", val: numMod }] : [])
  ].map(r => ({ ...r, signed: sgn(r.val) }));

  return {
    actors: actors.map(a => ({ ...a, selected: a.id === R.ritualistId })),
    ritualistId: R.ritualistId,
    hasActor: !!actor, ritualistName: actor?.name || "",
    types: RITUAL_TYPES.map(t => ({ ...t, selected: t.key === R.type })),
    isCurse, isSummonLike,
    name: R.name, gmMod: R.gmMod, assistants: R.assistants, assistBonus: R.assistBonus,
    skills: skills.map(s => ({ value: s.value, label: s.label, selected: s.value === R.skillValue })),
    testChars: TEST_CHARS.map(c => ({ ...c, selected: c.key === R.testChar })),
    summonMods: RITUAL_SUMMON_MODS.map(m => ({ ...m, signed: sgn(m.value), pos: m.value > 0, active: !!R.summon[m.key] })),
    famOptions: CURSE_FAMILIARITY.map(f => ({ ...f, signed: sgn(f.value), selected: f.key === R.curseFam })),
    sympMods: CURSE_SYMPATHY.map(m => ({ ...m, signed: sgn(m.value), active: !!R.curseSymp[m.key] })),
    numerology: NUMEROLOGY.map(n => ({ ...n, active: !!R.numerology[n.key] })),
    numMod, psyker: R.psyker, psykerBonus: R.psykerBonus, prMax,
    summonForms: SUMMON_FORMS,
    presetGroups: ritualPresetGroups(),
    rows, threshold, thresholdSigned: sgn(threshold),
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

export async function resolveRitualFailure(R, failures, prMax, allRolls) {
  const kind = RITUAL_TYPES_MAP[R.type]?.failure || "phenomenon";
  if (kind === "none") return "";
  const prBonus = R.psyker ? Math.min(R.psykerBonus || 0, prMax) : 0;
  const perFail = (R.aversionPerFail !== "" && R.aversionPerFail != null && Number.isFinite(Number(R.aversionPerFail)))
    ? Number(R.aversionPerFail) : 5;
  const extra = Math.max(0, failures - 1) * perFail + prBonus;
  const extraTxt = extra ? ` +${extra}` : "";

  if (kind === "aversion") {
    const aRoll = await new Roll("1d100").evaluate(); allRolls.push(aRoll);
    const total = aRoll.total + extra;
    const a = lookupAversion(total);
    if (a.veil && game.user.isGM) await veilShift(a.veil, `Отвращение Варпа: ${a.name}`);
    return `<div class="wh-ritual-fail wv-tier-torn">
      <div class="rf-title">${veilIcon("spiral")} Отвращение Варпа: ${aRoll.total}${extraTxt} = <b>${total}</b> → ${esc(a.name)}</div>
      <div class="rf-text">${esc(a.text)}</div>
      ${a.veil ? `<div class="rf-veil">Завеса истончается на +${a.veil}.</div>` : ""}</div>`;
  }
  if (kind === "curse") {
    return `<div class="wh-ritual-fail wv-tier-torn">
      <div class="rf-title">${veilIcon("demon")} «Что Посеешь…»</div>
      <div class="rf-text">Вырвавшиеся энергии проклинают самого Ритуалиста. При наличии ассистентов проклятье падает на главного Ритуалиста, но он может пройти Scholastic Lore (Occult) −20, чтобы перенаправить его на ассистента.</div></div>`;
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
  const roll = await new Roll("1d100").evaluate();
  const rv = roll.total;
  const deg = ritualDegrees(rv, threshold);
  const success = deg > 0;
  const allRolls = [roll];
  const typeLabel = RITUAL_TYPES_MAP[R.type]?.label || R.type;
  const breakdown = d.rows.map(r => `${r.label}: ${r.signed}`).join(" · ");

  const failHtml = success ? "" : await app._ritualFailure(R, Math.abs(deg), d.prMax, allRolls);

  const rollMode = chatMode();
  const dice = (await Promise.all(allRolls.map(r => r.render()))).join("");
  await ChatMessage.create(applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="wh-roll-result wh-ritual-card">
      <div class="roll-header">${veilIcon("ritual")} Ритуал: ${esc(R.name || typeLabel)}</div>
      <div class="roll-threshold">${esc(actor.name)} · ${esc(typeLabel)} → Порог: <b>${threshold}</b></div>
      <div class="roll-threshold" style="font-size:0.8em;opacity:0.85;">${esc(breakdown)}</div>
      <div class="roll-dice">Бросок: <b>${rv}</b></div>
      <div class="roll-outcome">${success
        ? `<span class="roll-success">Ритуал удался — ${deg} ${deg === 1 ? "Успех" : "Успех(ов)"}</span>`
        : `<span class="roll-failure">Ритуал провален — ${Math.abs(deg)} Провал(ов)</span>`}</div>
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
