// module/combat/psy/ui-chips.mjs
// Генерация сводных бейджей и 1-клик кнопок применения эффектов психосилы для карточек чата.

import { esc } from "../../helpers/html.mjs";
import { WEAPON_PROPERTIES } from "../../constants/weapon-properties.mjs";
import { CONDITIONS_DEF } from "../../constants/conditions.mjs";
import { evaluatePsyEffects, SCOPE_LABELS, REROLL_LABELS, psySgn, psyCharAbbr } from "./evaluate.mjs";
import { hasPsyBuffEffect, buildPsyActiveEffectData } from "./active-effect.mjs";

/** Формирует массив компактных сводных бейджей `{ icon, tone, text }` для карточки чата. */
export function buildPsySummaryChips(evaluated, sys = {}) {
  const ev = evaluated || {};
  const chips = [];

  if (ev.charBonuses?.length) {
    const txt = ev.charBonuses.map(b => `${psyCharAbbr(b.stat)} ${psySgn(b.value)}`).join(", ");
    chips.push({ icon: "bolt", tone: "buff", text: `Unnatural ${txt}` });
  }
  if (ev.charValueBonuses?.length) {
    const pos = ev.charValueBonuses.every(b => b.value >= 0);
    const txt = ev.charValueBonuses.map(b => `${psyCharAbbr(b.stat)} ${psySgn(b.value)}`).join(", ");
    chips.push({ icon: pos ? "up" : "down", tone: pos ? "buff" : "debuff", text: txt });
  }
  const totalArmour = (Number(ev.armourAll) || 0) + (Number(ev.apAll) || 0) + (Number(ev.naturalArmour) || 0);
  if (totalArmour) {
    chips.push({ icon: "shield", tone: totalArmour > 0 ? "buff" : "debuff", text: `Броня ${psySgn(totalArmour)} AP` });
  }
  if (ev.initMod) {
    chips.push({ icon: "bolt", tone: ev.initMod > 0 ? "buff" : "debuff", text: `Инициатива ${psySgn(ev.initMod)}` });
  }
  if (ev.speedMod) {
    chips.push({ icon: "wind", tone: ev.speedMod > 0 ? "buff" : "debuff", text: `Скорость ${psySgn(ev.speedMod)}` });
  }
  if (ev.flyerRating > 0) {
    chips.push({ icon: "wind", tone: "buff", text: `Flyer (${ev.flyerRating})` });
  }
  if (ev.woundsBonus) {
    chips.push({ icon: "heart", tone: ev.woundsBonus > 0 ? "buff" : "debuff", text: `Макс. Раны ${psySgn(ev.woundsBonus)}` });
  }
  if (ev.sizeMod) {
    chips.push({ icon: "size", tone: "info", text: `Размер ${psySgn(ev.sizeMod)}` });
  }
  if (ev.extraReactions > 0) {
    chips.push({ icon: "shield", tone: "buff", text: `+${ev.extraReactions} Реакция` });
  }
  if (ev.ablativeWounds) {
    chips.push({ icon: "shield", tone: "shield", text: `Аблативные Раны: ${ev.ablativeWounds}` });
  }
  if (ev.forceFieldRating > 0) {
    const isTechShield = ev.shieldNature === "technological" || (ev.sourceKind === "tech" && ev.shieldNature !== "warp");
    chips.push({
      icon: "shield",
      tone: "shield",
      text: `${isTechShield ? "Техно-щит" : "Варп-щит"} 1–${ev.forceFieldRating}`
    });
  }
  if (ev.cognitionGain) {
    const cgTxt = String(ev.cognitionGain).toLowerCase() === "all" ? "вся Когн." : `+${ev.cognitionGain} Когн.`;
    chips.push({ icon: "bolt", tone: "buff", text: cgTxt });
  }
  if (ev.energyGain) {
    const egTxt = String(ev.energyGain).toLowerCase() === "all" ? "вся Энерг." : `+${ev.energyGain} Энерг.`;
    chips.push({ icon: "bolt", tone: "buff", text: egTxt });
  }
  if (ev.healFormula) {
    chips.push({ icon: "heart", tone: "heal", text: `Лечение: ${ev.healFormula}` });
  }
  if (ev.clearFatigue) {
    const cfTxt = ev.clearFatigue === "all" ? "вся" : String(ev.clearFatigue);
    chips.push({ icon: "heart", tone: "heal", text: `Снятие Усталости: ${cfTxt}` });
  }
  if (ev.clearConditions?.length) {
    const labels = ev.clearConditions.map(k => CONDITIONS_DEF[k]?.label || k).join(", ");
    chips.push({ icon: "heart", tone: "heal", text: `Снимает: ${labels}` });
  }
  if (ev.fearRating > 0 || ev.fearAura) {
    const r = ev.fearRating > 0 ? ` (${ev.fearRating})` : "";
    chips.push({ icon: "skull", tone: "danger", text: `${ev.fearAura ? "Аура Страха" : "Страх"}${r}` });
  }
  for (const cnd of (ev.inflictConditions || [])) {
    const cLabel = CONDITIONS_DEF[cnd.key]?.label || cnd.key;
    const parts = [];
    if (cnd.rounds) parts.push(`${cnd.rounds} р.`);
    if (cnd.level && !cnd.rounds) parts.push(`ур. ${cnd.level}`);
    if (cnd.resistChar) parts.push(`${psyCharAbbr(cnd.resistChar)}${psySgn(cnd.resistMod)}`);
    chips.push({
      icon: "warn",
      tone: "debuff",
      text: parts.length ? `${cLabel} (${parts.join(", ")})` : cLabel
    });
  }
  for (const tm of (ev.testMods || [])) {
    const scLabel = SCOPE_LABELS[tm.scope] || psyCharAbbr(tm.scope);
    const bits = [];
    if (tm.mod) bits.push(psySgn(tm.mod));
    if (tm.adv) bits.push("Преимущ.");
    if (tm.dis) bits.push("Помеха");
    if (!bits.length) continue;
    const good = (tm.mod >= 0 && !tm.dis) || tm.adv;
    chips.push({ icon: "dice", tone: good ? "buff" : "debuff", text: `${scLabel}: ${bits.join(" / ")}` });
  }
  if (ev.weaponBuff?.enabled) {
    const wb = ev.weaponBuff;
    const parts = [];
    if (wb.damageMod) parts.push(`${psySgn(wb.damageMod)} Dmg`);
    if (wb.penMod) parts.push(`${psySgn(wb.penMod)} Pen`);
    if (wb.rangeMod) parts.push(`${psySgn(wb.rangeMod)} м`);
    for (const p of (wb.addProps || [])) {
      const pName = WEAPON_PROPERTIES[p.key]?.label || p.key;
      parts.push(p.rating ? `${pName} (${p.rating})` : pName);
    }
    if (parts.length) {
      chips.push({ icon: "sword", tone: "buff", text: `Оружие: ${parts.join(", ")}` });
    }
  }
  if (ev.veilDelta) {
    chips.push({
      icon: "warp",
      tone: ev.veilDelta < 0 ? "buff" : "danger",
      text: `Завеса ${psySgn(ev.veilDelta)}`
    });
  }
  if (ev.phenomenaMod) {
    chips.push({
      icon: "warp",
      tone: ev.phenomenaMod < 0 ? "buff" : "danger",
      text: `Феномены ${psySgn(ev.phenomenaMod)}`
    });
  }
  if (ev.rerollRule) {
    chips.push({ icon: "dice", tone: "info", text: REROLL_LABELS[ev.rerollRule] || ev.rerollRule });
  }
  if (ev.grantedTraits) {
    chips.push({ icon: "star", tone: "info", text: `Черты: ${ev.grantedTraits}` });
  }
  if (ev.corTarget) chips.push({ icon: "warp", tone: "danger", text: `Порча цели: +${ev.corTarget}` });
  if (ev.insanityTarget) chips.push({ icon: "skull", tone: "danger", text: `Безумие цели: +${ev.insanityTarget}` });
  if (ev.fatigueTarget) chips.push({ icon: "warn", tone: "debuff", text: `Усталость цели: +${ev.fatigueTarget}` });
  if (ev.corGain) chips.push({ icon: "warp", tone: "danger", text: `Порча псайкера: +${ev.corGain}` });
  if (ev.fatigueSelf) chips.push({ icon: "warn", tone: "debuff", text: `Усталость псайкера: +${ev.fatigueSelf}` });
  if (sys?.duration) {
    chips.push({ icon: "clock", tone: "info", text: `Длит.: ${sys.duration}` });
  }

  return chips;
}

/** Формирует безопасный HTML блок 1-клик кнопок применения эффектов психосилы или техночуда в чате. */
export function buildPsyActionButtonsHtml(item, evaluated, durationInfo = null, {
  casterActorUuid = "",
  charDamageStat = "",
  charDamageFormula = "",
  charDamageRolled = null,
  sourceKind = "",
  targetActorUuids = null,
  durationLabel = ""
} = {}) {
  const effSourceKind = String(sourceKind || evaluated?.sourceKind || (item?.type === "techPower" ? "tech" : "psy"));
  const ev = evaluated || evaluatePsyEffects(item, { sourceKind: effSourceKind, allowRawChars: effSourceKind === "tech" });
  const forceFieldNature = String(ev.shieldNature || (effSourceKind === "tech" ? "technological" : "warp"));
  const powerName = String(item?.name || (effSourceKind === "tech" ? "Техночудо" : "Психосила"));
  const powerId = String(item?.id || "");
  const scope = ev.targetScope || "self";
  const durRounds = durationInfo?.rounds ?? null;
  const durFormula = durationInfo?.rollFormula ?? null;
  const cleanTargets = Array.isArray(targetActorUuids)
    ? [...new Set(targetActorUuids.filter(u => typeof u === "string" && u))]
    : [];
  const targetsAttr = cleanTargets.length ? ` data-psy-targets="${esc(JSON.stringify(cleanTargets))}"` : "";
  const btns = [];

  const mkBtn = (kind, btnScope, label, payload, cls = "") => {
    const safePayload = esc(JSON.stringify({
      kind,
      sourceKind: effSourceKind,
      powerName,
      powerId,
      casterActorUuid,
      targetScope: btnScope,
      ...payload
    }));
    return `<button type="button" class="wh-psy-action-btn ${esc(cls)}" data-psy-action="${esc(kind)}" data-psy-scope="${esc(btnScope)}"${targetsAttr} data-psy-payload="${safePayload}">${esc(label)}</button>`;
  };

  if (hasPsyBuffEffect(ev)) {
    const aeData = buildPsyActiveEffectData(item, ev, {
      durationRounds: durRounds,
      casterActorUuid,
      sourceLabel: powerName,
      sourceKind: effSourceKind
    });
    const isDebuff = scope === "enemies";
    const durTag = durRounds
      ? ` (${durRounds} р.)`
      : (durFormula ? ` (${durFormula} р.)` : (durationLabel ? ` (${durationLabel})` : ""));
    btns.push(mkBtn(
      "buff",
      scope,
      `${isDebuff ? "⚡ Применить дебафф" : "✨ Применить бафф"}${durTag}`,
      {
        effectData: aeData,
        durationRounds: durRounds,
        durationFormula: durFormula,
        sourceKind: effSourceKind,
        forceFieldNature
      },
      isDebuff ? "wh-psy-btn-debuff" : "wh-psy-btn-buff"
    ));
  }

  if (ev.cognitionGain || ev.energyGain) {
    const resScope = scope === "enemies" ? "self" : scope;
    const parts = [];
    if (ev.cognitionGain) {
      parts.push(String(ev.cognitionGain).toLowerCase() === "all" ? "вся ⚙" : `+${ev.cognitionGain} ⚙`);
    }
    if (ev.energyGain) {
      parts.push(String(ev.energyGain).toLowerCase() === "all" ? "вся ⚡" : `+${ev.energyGain} ⚡`);
    }
    btns.push(mkBtn(
      "techResource",
      resScope,
      `⚙️ Восстановить (${parts.join(" · ")})`,
      {
        cognitionGain: ev.cognitionGain || "",
        energyGain: ev.energyGain || "",
        sourceKind: effSourceKind
      },
      "wh-psy-btn-buff"
    ));
  }

  if (ev.healFormula || ev.clearFatigue || ev.clearConditions.length) {
    const healScope = scope === "enemies" ? "allies" : scope;
    const parts = [];
    if (ev.healFormula) parts.push(ev.healFormula);
    if (ev.clearFatigue) parts.push("Усталость");
    if (ev.clearConditions.length) parts.push("состояния");
    btns.push(mkBtn(
      "heal",
      healScope,
      `💚 Исцелить (${parts.join(" + ")})`,
      {
        healFormula: ev.healFormula,
        clearFatigue: ev.clearFatigue,
        clearConditions: ev.clearConditions
      },
      "wh-psy-btn-heal"
    ));
  }

  if (ev.ablativeWounds) {
    const ablScope = scope === "enemies" ? "self" : scope;
    btns.push(mkBtn(
      "ablative",
      ablScope,
      `🛡️ Аблативный щит (${ev.ablativeWounds})`,
      {
        ablativeFormula: ev.ablativeFormula || String(ev.ablativeWounds),
        value: typeof ev.ablativeWounds === "number" ? ev.ablativeWounds : 0,
        durationRounds: durRounds,
        durationFormula: durFormula
      },
      "wh-psy-btn-shield"
    ));
  }

  if (ev.inflictConditions.length) {
    for (const cnd of ev.inflictConditions) {
      const cLabel = CONDITIONS_DEF[cnd.key]?.label || cnd.key;
      const resTag = cnd.resistChar ? ` (${psyCharAbbr(cnd.resistChar)}${psySgn(cnd.resistMod)})` : "";
      btns.push(mkBtn(
        "condition",
        "enemies",
        `⚠️ ${cLabel}${resTag}`,
        {
          conditions: [cnd],
          fatigueTarget: cnd.key === "fatigued" ? ev.fatigueTarget : ""
        },
        "wh-psy-btn-cond"
      ));
    }
  }
  const extraTgtNeg = (ev.corTarget || ev.insanityTarget || (ev.fatigueTarget && !ev.inflictConditions.some(c => c.key === "fatigued")));
  if (extraTgtNeg) {
    const parts = [];
    if (ev.fatigueTarget && !ev.inflictConditions.some(c => c.key === "fatigued")) parts.push(`Уст. +${ev.fatigueTarget}`);
    if (ev.corTarget) parts.push(`Порча +${ev.corTarget}`);
    if (ev.insanityTarget) parts.push(`Безумие +${ev.insanityTarget}`);
    btns.push(mkBtn(
      "condition",
      "enemies",
      `⚠️ Наложить (${parts.join(", ")})`,
      {
        conditions: [],
        fatigueTarget: !ev.inflictConditions.some(c => c.key === "fatigued") ? ev.fatigueTarget : "",
        corTarget: ev.corTarget,
        insanityTarget: ev.insanityTarget
      },
      "wh-psy-btn-cond"
    ));
  }

  const cdStat = charDamageStat || ev.charDamageStat;
  const cdForm = charDamageFormula || ev.charDamageFormula;
  if (cdStat && (cdForm || charDamageRolled > 0)) {
    const cdValTxt = charDamageRolled > 0 ? String(charDamageRolled) : cdForm;
    btns.push(mkBtn(
      "charDamage",
      "enemies",
      `🔻 Урон ${psyCharAbbr(cdStat)} (${cdValTxt})`,
      {
        charDamageStat: cdStat,
        charDamageFormula: cdForm,
        amount: charDamageRolled > 0 ? charDamageRolled : null
      },
      "wh-psy-btn-debuff"
    ));
  }

  if (ev.fearAura || ev.fearRating > 0) {
    const fr = Math.max(1, ev.fearRating || 1);
    btns.push(mkBtn(
      "fear",
      "enemies",
      `😱 Тест Страха (${fr})`,
      { fearRating: fr },
      "wh-psy-btn-danger"
    ));
  }

  if (ev.veilDelta) {
    btns.push(mkBtn(
      "veil",
      "scene",
      `🌀 Сдвинуть Завесу (${psySgn(ev.veilDelta)})`,
      { veilDelta: ev.veilDelta },
      "wh-psy-btn-warp"
    ));
  }

  if (!btns.length) return "";
  return `<div class="wh-psy-actions roll-defense-btns">${btns.join("")}</div>`;
}
