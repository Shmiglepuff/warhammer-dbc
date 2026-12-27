// module/apps/infamy-points.mjs
// ════════════════════════════════════════════════════════════════════════
//  Очки Бесчестия (корбук 438) и Очки Судьбы лоялиста (Книга Трона, гл. I) —
//  один движок. Пул хранится там, где укажет лист:
//    • Демон-Принц — system.dp.ip (макс = Inf.b), полоса со своим счётчиком;
//    • Хаосит и лоялист — system.fate.value (поле в шапке), счётчик в полосе скрыт.
//  Хаосит: способности открываются по Порче 0/20/60, Покровительство Бога даёт
//  преимущество/недостаток и особую трату.
//  Лоялист (opts.loyal): ступени по Влиянию 0/30/60; Добродетель — зеркало Бога
//  (Доблесть=Кхорн, Прозрение=Тзинч, Стойкость=Нургл, Чистота=Слаанеш, Вера=Неделимый),
//  поэтому её плюс и минус считаются той же логикой, что и у Покровителя.
// ════════════════════════════════════════════════════════════════════════

import { DP_INFAMY_ABILITIES, DP_PATRON_ABILITIES, DP_PATRONAGE } from "../constants/demon-core.mjs";
import { chatMode, applyChatMode } from "../helpers/utils.mjs";
import { evalTest, testOpts } from "../helpers/test.mjs";
import { esc } from "../helpers/html.mjs";
import { hasHomeworld } from "../constants/homeworlds.mjs";
import { recordActionUndoSnapshot } from "../automation/combat/ablative/snapshots.mjs";

/** Мир-храм («Пламенная вера»): при броске 1d10 = 1 очко Бесчестия/Судьбы не тратится. */
export function shrineWorldSavedPoint(rollValue) {
  return Number(rollValue) === 1;
}

/** Мир-кладбище («Абсолютная вера в прошлое»): 1/столкновение провал Страха → 1 Успех (+1 Порча). */
export const CEMETERY_FEAR_ABILITY = Object.freeze({
  key: "cemeteryFearPass",
  cor: 0,
  label: "Абсолютная вера в прошлое: провал Страха → 1 Успех (+1 Порча)",
  icon: "🕯️",
  desc: "Мир-кладбище (1/столкновение): потратить Очко Бесчестия/Судьбы после провала теста на Страх, чтобы считать его пройденным с 1 степенью успеха, получив +1 Порчу."
});

// ── Лоялист: ступени Влияния и подписи Книги Трона (Revised, гл. I, стр. 10) ─
/** Порог Порчи хаосита → порог Влияния лоялиста (0 / 40 / 65). */
const LOYAL_TIER = { 0: 0, 20: 40, 60: 65 };
const LOYAL_LABEL = { surge: "Второе Дыхание", calmWarp: "Защита Императора" };
const LOYAL_DESC = {
  heal: "Восстановить Раны: Inf 0 — 1d5; Inf 40 — снять Отрицательные Раны и 1d5+1; Inf 65 — снять Отрицательные и 1d10.",
  success: "+1 Успех к успешному тесту (Прозрение: уже с Inf 0, с Inf 40 первая трата на тест даёт 1d5 Успехов, повторные +1).",
  calmWarp: "Перебросить 1d100 по таблице Феноменов, Прорывов или Отвращения Варпа."
};
/** Добродетель → Бог-отражение (его правило трат). */
export const VIRTUE_MIRROR = { valour: "khorne", insight: "tzeentch", fortitude: "nurgle", perfection: "slaanesh", faith: "undivided" };
const LOYAL_PATRON = {
  undivided: { key: "faithSpirit", label: "Несгибаемый Дух", icon: "✦", freeOnce: true,
    desc: "Раз за сессию бесплатно (без траты Очка Судьбы): применить «Второе Дыхание» или «Усиление» (+10) к тесту Морали либо Страха." },
  khorne:   { key: "khorneHatred", label: "Праведный Удар", icon: "⚔",
    desc: "Автоматический успех стандартной/полной атаки WS или BS (итоговый мод. не хуже −30, не Избирательная в глаз/сочленение) с 1 Успехом (объявить до броска)." },
  slaanesh: { key: "slaaneshCrit", label: "Безупречность", icon: "✦",
    desc: "Игнорировать эффекты Критического Эффекта, кроме потери конечности, смерти и Оглушения (тесты T против смерти от шока не игнорируются)." }
};
const LOYAL_PATRONAGE = {
  undivided: { adv: "Несгибаемый Дух: 1/сессию «Второе Дыхание» или «Усиление» (+10 к Морали/Страху) без траты Очка Судьбы (и −100 xp на Чудеса).", dis: "" },
  khorne:    { adv: "Праведный Удар: Очко Судьбы — автоуспех стандартной/полной атаки WS/BS (мод. ≥ −30, не глаз/сочленение) с 1 Успехом.", dis: "Раны Чести: «Исцеление» на 2 Раны меньше (мин. 1); недоступно при Кровотечении или если в этом/прошлом Раунде был непоглощённый урон в ближнем бою." },
  tzeentch:  { adv: "Озарение: «Успех» уже с Inf 0, с Inf 40 первая трата на тест даёт 1d5 Успехов (повторные +1).", dis: "Сомнение: нельзя «Усиление»." },
  nurgle:    { adv: "Несокрушимость: «Исцеление» берёт максимум кубика.", dis: "Смирение: нельзя «Переброс»." },
  slaanesh:  { adv: "Безупречность: Очко Судьбы снимает Критический Эффект (кроме потери конечности, смерти, Оглушения; тесты T против смерти от шока не игнорируются).", dis: "Гордыня: нельзя «Приход в себя»; «Второе Дыхание» снимает лишь половину Усталости (окр. вверх)." }
};
const infOf = (actor) => Number(actor.system.characteristics?.inf?.total ?? actor.system.characteristics?.inf?.base) || 0;

/** Уровень, по которому открываются способности, и порог способности.
 *  Демоны и Демон-Принцы — чистые порождения Варпа с эффективной Порчей 100 (Книга Хаоса),
 *  поэтому все пороги Порчи (20+, 60+) для них всегда открыты. */
function levelOf(actor, loyal) {
  if (loyal) return infOf(actor);
  const cor = Number(actor?.system?.corruption?.value) || 0;
  if (actor?.type === "daemon" || actor?.type === "demonPrince") return Math.max(100, cor);
  return cor;
}
function thresholdOf(a, godKey, loyal) {
  const base = (a.key === "success" && godKey === "tzeentch") ? 0 : (a.cor ?? 0);
  return loyal ? (LOYAL_TIER[base] ?? base) : base;
}
const unitName = (loyal) => (loyal ? "Очков Судьбы" : "Очков Бесчестия");
const abilityFor = (a, loyal) => (loyal ? { ...a, label: LOYAL_LABEL[a.key] || a.label, desc: LOYAL_DESC[a.key] || a.desc } : a);
const patronFor = (godKey, loyal) => (loyal ? LOYAL_PATRON[godKey] : DP_PATRON_ABILITIES[godKey]) || null;

// Контекст для общего партиала infamy-strip.hbs.
const SHORT_DESC = {
  surge: "Снять всю Усталость",
  heal: "Восстановить 1d5 / 1d5+1 / 1d10 Ран",
  boost: "+10 к тесту до броска",
  reroll: "Перебросить тест с теми же мод.",
  success: "+1 Успех к успешному тесту",
  calmWarp: "Перебросить 1d100 Феноменов/Прорывов",
  speed: "Заменить куб Инициативы на 10",
  init: "+10 к Инициативе / куб = 10",
  recover: "Снять Оглушение / Ступор / Шок",
  awaken: "Очнуться в начале следующего Хода",
  empower: "+10 к тесту до броска",
  soulForce: "Тест W+20 при смерти в 10 м → +1 ММ",
  cemeteryFearPass: "Провал Страха → 1 Успех (+1 Порча)",
  faithSpirit: "Бесплатно «Второе Дыхание» или +10 к Морали",
  khorneHatred: "Автоуспех атаки WS/BS (1 Успех)",
  slaaneshCrit: "Игнорировать Крит-эффект (кроме смерти/Оглушения)"
};

export function infamyContext(actor, godKey, { ip, ipMax, showCounter = true, loyal = false }) {
  const lvl = levelOf(actor, loyal), unit = loyal ? "Inf" : "Cor";
  const costUnit = loyal ? "1 ОС" : "1 ОБ";
  const ipAbilities = DP_INFAMY_ABILITIES.map(raw => {
    const a = abilityFor(raw, loyal);
    const threshold = thresholdOf(raw, godKey, loyal);
    const dis = a.disGod === godKey;
    const badge = threshold > 0 ? `${unit} ${threshold}+ · ${costUnit}` : costUnit;
    return {
      ...a,
      badge,
      shortDesc: SHORT_DESC[a.key] || a.desc,
      available: lvl >= threshold && !dis,
      reason: dis ? (loyal ? "недоступно этой Добродетели" : "недоступно Богу") : (lvl < threshold ? `нужно ${unit} ${threshold}` : "")
    };
  });
  if (hasHomeworld(actor, "cemetery")) {
    ipAbilities.push({ ...CEMETERY_FEAR_ABILITY, badge: costUnit, shortDesc: SHORT_DESC.cemeteryFearPass, available: true, reason: "" });
  }
  const rawPatron = patronFor(godKey, loyal);
  const patronAbility = rawPatron
    ? { ...rawPatron, badge: rawPatron.freeOnce ? "1/сессию" : costUnit, shortDesc: SHORT_DESC[rawPatron.key] || rawPatron.desc }
    : null;
  return {
    ip, ipMax, cor: lvl, showCounter, loyal, poolKind: "infamy",
    useGauge: ipMax > 10,
    ipPct: Math.min(100, Math.max(0, Math.round((ip / Math.max(1, ipMax)) * 100))),
    title: loyal ? "ОЧКИ СУДЬБЫ" : "ОЧКИ БЕСЧЕСТИЯ",
    titleSub: "",
    boundHint: loyal ? "Тратится из пула «Очки Судьбы» в шапке" : "Тратится из пула «Очки Бесчестья» в шапке (над Усталостью)",
    ipPips: Array.from({ length: Math.min(10, Math.max(ipMax, 1)) }, (_, i) => i < ip),
    ipAbilities,
    patronAbility,
    patronage: loyal ? (LOYAL_PATRONAGE[godKey] || LOYAL_PATRONAGE.undivided) : (DP_PATRONAGE[godKey] || DP_PATRONAGE.undivided)
  };
}

export async function changeInfamy(actor, ipFullPath, ipMax, delta) {
  const cur = Math.max(0, Number(foundry.utils.getProperty(actor, ipFullPath)) || 0);
  await actor.update({ [ipFullPath]: Math.max(0, Math.min(ipMax, cur + delta)) });
}

export function ipCard(meta, title, lines) {
  const sig = meta.sigil
    ? `<span class="wh-dp-card-sigil" style="-webkit-mask:url('${meta.sigil}') center/contain no-repeat;mask:url('${meta.sigil}') center/contain no-repeat"></span>`
    : "";
  return `<div class="wh-dp-card" style="--gc:${meta.gc};--gc2:${meta.gc2};">
      <div class="wh-dp-card-h">${sig}${title}</div>
      ${lines.map(l => `<div class="wh-dp-card-r">${l}</div>`).join("")}
    </div>`;
}

export async function restoreInfamy(actor, ipFullPath, ipMax, meta, { loyal = false } = {}) {
  const upd = { [ipFullPath]: ipMax };
  if (loyal && actor.system.hasTrueFaith) upd["system.faithPoints.value"] = actor.system.faithPoints?.max ?? 3;
  if (loyal) {
    upd["flags.warhammer-dbc.faithSpiritUsed"] = false;
    upd["flags.warhammer-dbc.saintFreeMiracles"] = [];
  }
  await actor.update(upd);
  const rollMode = chatMode();
  const extra = (loyal && actor.system.hasTrueFaith) ? ` Очки Веры восстановлены: <b>${upd["system.faithPoints.value"]}</b>.` : "";
  await ChatMessage.create(applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: ipCard(meta, `⚜ ${loyal ? "Очки Судьбы" : "Очки Бесчестия"} восстановлены — ${esc(actor.name)}`,
      [`Пул полон: <b>${ipMax}</b> ${unitName(loyal)}.${extra}`])
  }, rollMode));
}

// Трата очка на способность (корбук 438 / Книга Трона Revised, гл. I).
export async function spendInfamy(actor, key, { godKey, ipFullPath, ipMax, meta, loyal = false }) {
  const s = actor.system;
  // Книга Трона Revised (стр. 9, 14): в нуль-поле и активной ауре Парии тратить Очки Судьбы запрещено.
  if (loyal && s.conditions?.nullField) {
    return ui.notifications.warn("В нуль-поле или ауре Парии запрещено тратить Очки Судьбы и Очки Веры.");
  }
  const lvl = levelOf(actor, loyal), unit = loyal ? "Влияния" : "Порчи";
  const ip = Math.max(0, Math.min(ipMax, Number(foundry.utils.getProperty(actor, ipFullPath)) || 0));

  let raw = DP_INFAMY_ABILITIES.find(a => a.key === key);
  let ability = raw ? abilityFor(raw, loyal) : null;
  const patron = patronFor(godKey, loyal);
  if (!ability && patron?.key === key) { ability = patron; raw = patron; }
  if (!ability && key === CEMETERY_FEAR_ABILITY.key && hasHomeworld(actor, "cemetery")) {
    ability = CEMETERY_FEAR_ABILITY;
    raw = CEMETERY_FEAR_ABILITY;
  }
  if (!ability) return;

  // Добродетель Вера — Несгибаемый Дух: 1/сессию бесплатно (без траты Очка Судьбы).
  if (loyal && key === "faithSpirit") {
    if (actor.getFlag?.("warhammer-dbc", "faithSpiritUsed")) {
      return ui.notifications.warn("«Несгибаемый Дух» уже использован в этой сессии.");
    }
    const mode = await foundry.applications.api.DialogV2.wait({
      window: { title: "Несгибаемый Дух (Вера)", icon: "fa-solid fa-dove" },
      classes: ["warhammer-dbc"], rejectClose: false,
      content: "<p>Раз за сессию бесплатно (без траты Очка Судьбы):</p>",
      buttons: [
        { action: "surge", label: "Второе Дыхание (снять Усталость)", default: true },
        { action: "morale", label: "Усиление (+10 к Морали / Страху)" }
      ]
    });
    if (!mode) return;
    const fUpd = { "flags.warhammer-dbc.faithSpiritUsed": true };
    if (mode === "surge") fUpd["system.fatigue.value"] = 0;
    const undoRec = await recordActionUndoSnapshot(actor, {
      kind: "resource",
      reason: "Несгибаемый Дух",
      undoLabel: "Откатить «Несгибаемый Дух»",
      undoDoneLabel: "✓ Действие откачено",
      undoCardTitle: `↩ Откат ресурса — ${actor.name}`
    }, { trackFaithSpirit: true });
    await actor.update(fUpd, { whSkipUndo: true, wdaSkipUndo: true });
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: ipCard(meta, `✦ Несгибаемый Дух — ${esc(actor.name)}`, [
        mode === "surge" ? "Бесплатное «Второе Дыхание»: вся Усталость снята (1/сессию)." : "Бесплатное «Усиление»: +10 к тесту Морали или Страха (1/сессию).",
        `<span style="font-size:0.82em;opacity:0.8;">Очки Судьбы не потрачены: <b>${ip}</b> / ${ipMax}.</span>`
      ]),
      ...(undoRec?.undoRef ? { flags: { "warhammer-dbc": { undoRef: undoRec.undoRef } } } : {})
    }, chatMode()));
    return;
  }

  if (ip < 1) return ui.notifications.warn(`Нет ${unitName(loyal)}. Восстановите их в конце сессии.`);
  if (ability.disGod === godKey) return ui.notifications.warn(`«${ability.label}» недоступно ${loyal ? "этой Добродетели" : "при этом Покровительстве"}.`);
  const threshold = thresholdOf(raw, godKey, loyal);
  if (lvl < threshold) return ui.notifications.warn(`«${ability.label}»: нужно ${unit} ≥ ${threshold} (сейчас ${lvl}).`);
  // Тиры Исцеления/Успеха: Порча 20/60 ↔ Влияние 40/65 (Книга Трона Revised, стр. 10).
  const t2 = loyal ? 40 : 20, t3 = loyal ? 65 : 60;

  const upd = { [ipFullPath]: ip - 1 };
  const lines = [];
  const rolls = [];

  if (key === "surge") {
    if (loyal && godKey === "slaanesh") {
      // Чистота — Гордыня (стр. 10): «Второе Дыхание» снимает только половину Усталости (окр. вверх).
      const curFat = Math.max(0, Number(s.fatigue?.value) || 0);
      const removed = Math.ceil(curFat / 2);
      upd["system.fatigue.value"] = Math.max(0, curFat - removed);
      lines.push(`${ability.label} (Гордыня): снята половина Усталости — <b>−${removed}</b> (осталось ${upd["system.fatigue.value"]}).`);
    } else {
      upd["system.fatigue.value"] = 0;
      lines.push(`${ability.label}: вся Усталость снята.`);
    }
  } else if (key === "heal") {
    if (godKey === "khorne" && s.conditions?.bleeding)
      return ui.notifications.warn(loyal ? "Доблесть (Раны Чести): «Исцеление» недоступно при Кровотечении." : "Кхорн: «Исцеление» недоступно при Кровотечении.");
    let dice, base = 0, clearNeg = false, maxHeal;
    if (lvl >= t3)      { dice = "1d10"; clearNeg = true; maxHeal = 10; }
    else if (lvl >= t2) { dice = "1d5";  base = 1; clearNeg = true; maxHeal = 6; }
    else                { dice = "1d5";  maxHeal = 5; }
    let healed;
    if (godKey === "nurgle") { healed = maxHeal; lines.push(loyal ? "Несокрушимость: максимум без броска." : "Живучесть Нургла: максимум без броска."); }
    else { const r = await new Roll(dice).evaluate(); rolls.push(r); healed = r.total + base; }
    if (godKey === "khorne") { healed = Math.max(1, healed - 2); if (loyal) lines.push("Раны Чести: на 2 Раны меньше (недоступно, если в этом/прошлом Раунде был непоглощённый урон в ближнем бою)."); }
    const val = Number(s.wounds?.value) || 0, wmax = Number(s.wounds?.max) || 0, curCrit = Number(s.wounds?.critical) || 0;
    if (clearNeg) {
      upd["system.wounds.critical"] = 0;
      upd["system.wounds.value"] = Math.min(wmax, val + healed);
    } else if (curCrit > 0) {
      // Cor 0–19 / Inf 0–39: лечение сначала снимает Отрицательные Раны, остаток идёт в обычные Раны.
      const critHeal = Math.min(curCrit, healed);
      upd["system.wounds.critical"] = curCrit - critHeal;
      upd["system.wounds.value"] = Math.min(wmax, val + (healed - critHeal));
    } else {
      upd["system.wounds.value"] = Math.min(wmax, val + healed);
    }
    lines.push(`Исцеление: восстановлено <b>${healed}</b> Ран${clearNeg ? ", сняты Отрицательные Раны" : ""}.`);
  } else if (key === "recover") {
    upd["system.conditions.stunned"] = false;
    upd["system.conditions.stunnedRounds"] = 0;
    upd["system.conditions.stupor"] = false;
    lines.push("Приход в себя: снято Оглушение / Ступор / Шок.");
  } else if (key === "success" && godKey === "tzeentch" && lvl >= t2) {
    const r = await new Roll("1d5").evaluate(); rolls.push(r);
    lines.push(`${loyal ? "Озарение" : "Вспышка Гения"}: +<b>${r.total}</b> Успехов к успешному тесту${loyal ? " (только первая трата на тест; повторные на тот же тест +1)" : ""}.`);
  } else if (key === CEMETERY_FEAR_ABILITY.key) {
    const curCor = Number(s.corruption?.value) || 0;
    upd["system.corruption.value"] = curCor + 1;
    lines.push(`🕯️ Абсолютная вера в прошлое (Мир-кладбище): провал Страха засчитан как <b>1 Успех</b> (1/столкновение), получено <b>+1 Порчи</b> (итого: <b>${curCor + 1}</b>).`);
  } else {
    lines.push(ability.desc);
  }

  // Мир-храм («Пламенная вера»): при каждой трате Очка Бесчестия/Судьбы бросается 1d10; при 1 очко не тратится.
  let spent = 1;
  if (hasHomeworld(actor, "shrine")) {
    const rShrine = await new Roll("1d10").evaluate();
    rolls.push(rShrine);
    if (shrineWorldSavedPoint(rShrine.total)) {
      spent = 0;
      lines.push(`✨ Пламенная вера (Мир-храм): 1d10 = <b>1</b> — Очко Бесчестия/Судьбы не потрачено!`);
    } else {
      lines.push(`✨ Пламенная вера (Мир-храм): 1d10 = <b>${rShrine.total}</b>.`);
    }
  }
  const nextIp = ip - spent;
  upd[ipFullPath] = nextIp;

  const undoRec = await recordActionUndoSnapshot(actor, {
    kind: "resource",
    reason: ability.label,
    undoLabel: loyal ? "Откатить трату Судьбы" : "Откатить трату Бесчестия",
    undoDoneLabel: "✓ Трата откачена",
    undoCardTitle: `↩ Откат траты (${loyal ? "Судьба" : "Бесчестие"}) — ${actor.name}`
  });
  await actor.update(upd, { whSkipUndo: true, wdaSkipUndo: true });
  const rollMode = chatMode();
  await ChatMessage.create(applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: ipCard(meta, `${ability.icon || "⚜"} ${ability.label} — ${esc(actor.name)}`,
      [...lines, `<span style="font-size:0.82em;opacity:0.8;">Осталось ${unitName(loyal)}: <b>${nextIp}</b> / ${ipMax}.</span>`]),
    rolls, sound: rolls.length ? CONFIG.sounds.dice : undefined,
    ...(undoRec?.undoRef ? { flags: { "warhammer-dbc": { undoRef: undoRec.undoRef } } } : {})
  }, rollMode));
}

// ── Очки Боли (Друкхари, Ответвления #79) и Мёртвое Могущество (Иннари, #2618) ─
// Цена способности = baseCost × строка таблицы Порчи (Cor 0 → 1, Cor 20 → 2, Cor 40 → 3, Cor 60+ → 4).
// Друкхари не могут тратить Боль на Усиление (empower), +Успех (success) и переброс Длительных тестов;
// Иннари не имеют ограничений по способностям, но Мёртвое Могущество давится нуль-полями.

/**
 * Номер строки таблицы Очков Бесчестия по порогу Порчи (cor):
 *   Cor 0–19  → 1
 *   Cor 20–39 → 2
 *   Cor 40–59 → 3
 *   Cor 60+   → 4
 */
export function infamyRowCost(cor) {
  const c = Number(cor) || 0;
  return c >= 60 ? 4 : c >= 40 ? 3 : c >= 20 ? 2 : 1;
}

/** Итоговая цена траты Очков Боли / Мёртвого Могущества: baseCost × infamyRowCost(cor). */
export function abilityPointCost(ability) {
  const base = Number(ability?.baseCost ?? 1);
  if (base <= 0) return 0;
  return base * infamyRowCost(ability?.cor ?? 0);
}

const PAIN_BLOCKED = new Set(["empower", "success"]);
export const PAIN_ABILITIES = [
  { key: "reroll",   cor: 0,  baseCost: 1, label: "Переброс (1)",        icon: "↻",   desc: "Перебросить проваленный (не Длительный) тест (строка Cor 0 → 1 Боль)." },
  { key: "surge",    cor: 0,  baseCost: 1, label: "Снять Усталость (1)", icon: "✦",   desc: "Снять всю Усталость (строка Cor 0 → 1 Боль)." },
  { key: "heal",     cor: 0,  baseCost: 1, label: "Исцеление (1)",       icon: "✚",   desc: "Восстановить 1d5 Ран, сначала снимает Отрицательные (строка Cor 0 → 1 Боль)." },
  { key: "calmWarp", cor: 20, baseCost: 1, label: "Усмирение Варпа (2)", icon: "✧",   desc: "Перебросить 1d100 по таблице Феноменов/Прорывов (строка Cor 20 → 2 Боли)." },
  { key: "init",     cor: 60, baseCost: 1, label: "Инициатива +10 (4)",  icon: "ϟ",   desc: "+10 к Инициативе / заменить кубик на 10 (строка Cor 60 → 4 Боли)." },
  { key: "recover",  cor: 60, baseCost: 1, label: "Приход в себя (4)",   icon: "◈",   desc: "Снять Оглушение / Ступор / Шок (строка Cor 60 → 4 Боли)." },
  { key: "empower",  cor: 0,  baseCost: 1, label: "Усиление",            icon: "✕",   desc: "Недоступно для Очков Боли Друкхари (Через Боль).", blocked: true },
  { key: "success",  cor: 20, baseCost: 1, label: "+1 Успех",            icon: "✕",   desc: "Недоступно для Очков Боли Друкхари (Через Боль).", blocked: true }
];

export function painContext(actor) {
  const ip = Math.max(0, Number(actor.system.fate?.value) || 0);
  const ipMax = Math.max(0, Number(actor.system.fate?.max) || 0);
  return {
    ip, ipMax, showCounter: false, isPain: true, poolKind: "pain",
    useGauge: ipMax > 10,
    ipPct: Math.min(100, Math.max(0, Math.round((ip / Math.max(1, ipMax)) * 100))),
    title: "ОЧКИ БОЛИ",
    titleSub: "цена = база × строка Cor",
    boundHint: "Пул в шапке ↑ · Cor 0 → 1, Cor 20 → 2, Cor 40 → 3, Cor 60+ → 4 Боли (работают в нуль-поле).",
    ipPips: Array.from({ length: Math.min(10, Math.max(ipMax, 1)) }, (_, i) => i < ip),
    ipAbilities: PAIN_ABILITIES.map(a => {
      const cost = abilityPointCost(a);
      return {
        ...a,
        cost,
        badge: a.blocked ? "запрещено" : `${cost} Боль`,
        shortDesc: SHORT_DESC[a.key] || a.desc,
        available: !a.blocked && ip >= cost,
        reason: a.blocked ? "запрещено Друкхари (Через Боль)" : (ip < cost ? `нужно ${cost} Боли` : "")
      };
    }),
    patronAbility: null,
    patronage: {
      adv: "Через Боль: впитывание (+1) реакцией; работают в нуль-поле; при Выжигании Души 1 Боль гасит 3 урона.",
      dis: "Нельзя «Усиление», «+Успех» и переброс Длительных тестов; цена по строке таблицы Cor (1/2/3/4)."
    }
  };
}

export async function spendPain(actor, key) {
  const s = actor.system;
  const meta = { gc: "#c98bff", gc2: "#5a2278", sigil: "" };
  if (PAIN_BLOCKED.has(key)) return ui.notifications?.warn("Очки Боли Друкхари нельзя тратить на Усиление или +Успех.");
  const ability = PAIN_ABILITIES.find(a => a.key === key);
  if (!ability) return;
  const ip = Math.max(0, Number(s.fate?.value) || 0);
  const ipMax = Math.max(0, Number(s.fate?.max) || 0);
  const cost = abilityPointCost(ability);
  if (ip < cost) return ui.notifications?.warn(`Недостаточно Очков Боли: требуется ${cost} (в наличии ${ip}).`);

  const upd = { "system.fate.value": ip - cost };
  const lines = [];
  const rolls = [];
  if (key === "surge") { upd["system.fatigue.value"] = 0; lines.push("Вся Усталость снята."); }
  else if (key === "recover") { upd["system.conditions.stunned"] = false; upd["system.conditions.stunnedRounds"] = 0; upd["system.conditions.stupor"] = false; lines.push("Снято Оглушение / Ступор / Шок."); }
  else if (key === "heal") {
    const r = await new Roll("1d5").evaluate(); rolls.push(r);
    const val = Number(s.wounds?.value) || 0, wmax = Number(s.wounds?.max) || 0, curCrit = Number(s.wounds?.critical) || 0;
    const critHeal = Math.min(curCrit, r.total);
    upd["system.wounds.critical"] = curCrit - critHeal;
    upd["system.wounds.value"] = Math.min(wmax, val + (r.total - critHeal));
    lines.push(`Исцеление Болью: восстановлено <b>${r.total}</b> Ран.`);
  } else { lines.push(ability.desc); }

  const undoRec = await recordActionUndoSnapshot(actor, {
    kind: "resource",
    reason: `${ability.label} (Очки Боли −${cost})`,
    undoLabel: "Откатить трату Боли",
    undoDoneLabel: "✓ Трата откачена",
    undoCardTitle: `↩ Откат Очков Боли — ${actor.name}`
  });
  await actor.update(upd, { whSkipUndo: true, wdaSkipUndo: true });
  await ChatMessage.create(applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: ipCard(meta, `⚡ ${ability.label} (Очки Боли −${cost}) — ${esc(actor.name)}`,
      [...lines, `<span style="font-size:0.82em;opacity:0.8;">Осталось Очков Боли: <b>${ip - cost}</b> / ${ipMax} (строка Cor ${ability.cor} → цена ${cost}).</span>`]),
    rolls, sound: rolls.length ? CONFIG.sounds.dice : undefined,
    ...(undoRec?.undoRef ? { flags: { "warhammer-dbc": { undoRef: undoRec.undoRef } } } : {})
  }, chatMode()));
}

export const DEAD_MIGHT_ABILITIES = [
  { key: "reroll",    cor: 0,  baseCost: 1, label: "Переброс (1)",        icon: "↻",   desc: "Перебросить проваленный тест (строка Cor 0 → 1 ММ)." },
  { key: "empower",   cor: 0,  baseCost: 1, label: "Усилить (1)",         icon: "↑",   desc: "Усиление: +10 к тесту Характеристики/Навыка до броска (строка Cor 0 → 1 ММ)." },
  { key: "surge",     cor: 0,  baseCost: 1, label: "Снять Усталость (1)", icon: "✦",   desc: "Снять всю Усталость (строка Cor 0 → 1 ММ)." },
  { key: "heal",      cor: 0,  baseCost: 1, label: "Исцеление (1)",       icon: "✚",   desc: "Восстановить 1d5 Ран, сначала снимает Отрицательные (строка Cor 0 → 1 ММ)." },
  { key: "success",   cor: 20, baseCost: 1, label: "+1 Успех / +10 (2)",  icon: "★",   desc: "+1 Успех к успешному тесту / +10 (строка Cor 20 → 2 ММ)." },
  { key: "calmWarp",  cor: 20, baseCost: 1, label: "Усмирение Варпа (2)", icon: "✧",   desc: "Перебросить 1d100 по таблице Феноменов/Прорывов (строка Cor 20 → 2 ММ)." },
  { key: "init",      cor: 60, baseCost: 1, label: "+10 к Инициативе (4)",icon: "ϟ",   desc: "+10 к Инициативе / заменить кубик на 10 (строка Cor 60 → 4 ММ)." },
  { key: "recover",   cor: 60, baseCost: 1, label: "Приход в себя (4)",   icon: "◈",   desc: "Снять Оглушение / Ступор / Шок (строка Cor 60 → 4 ММ)." },
  { key: "soulForce", cor: 0,  baseCost: 0, label: "Сила Душ (W+20)",     icon: "◉",   isGain: true, desc: "При убийстве / смерти в 10 м: тест W+20, при успехе +1 Мёртвое Могущество (макс. W.b×3)." }
];

/** Прирост Мёртвого Могущества от «Силы Душ» Иннари (Ответвления #2618): ровно +1 при успехе. */
export function powerOfSoulsGain(success) {
  return success ? 1 : 0;
}

export function deadMightContext(actor) {
  const ip = Math.max(0, Number(actor.system.deadMight?.value) || 0);
  const ipMax = Math.max(0, Number(actor.system.deadMight?.max) || 0);
  const inNull = Boolean(actor.system.conditions?.nullField);
  return {
    ip, ipMax, showCounter: true, isDeadMight: true, poolKind: "deadMight",
    useGauge: ipMax > 10,
    ipPct: Math.min(100, Math.max(0, Math.round((ip / Math.max(1, ipMax)) * 100))),
    title: "МЁРТВОЕ МОГУЩЕСТВО",
    titleSub: "цена = база × строка Cor",
    boundHint: "Максимум = W.b × 3 · Cor 0 → 1, Cor 20 → 2, Cor 40 → 3, Cor 60+ → 4 ММ.",
    ipPips: Array.from({ length: Math.min(10, Math.max(ipMax, 1)) }, (_, i) => i < ip),
    ipAbilities: DEAD_MIGHT_ABILITIES.map(a => {
      const cost = abilityPointCost(a);
      const ok = !inNull && (a.key === "soulForce" ? true : ip >= cost);
      return {
        ...a,
        cost,
        badge: a.key === "soulForce" ? "W+20 · +1 ММ" : `${cost} ММ`,
        shortDesc: SHORT_DESC[a.key] || a.desc,
        available: ok,
        reason: inNull ? "подавлено в нуль-поле" : (a.key === "soulForce" ? "" : (ip < cost ? `нужно ${cost} ММ` : ""))
      };
    }),
    patronAbility: null,
    patronage: {
      adv: "Сила Душ (W+20): +1 ММ при убийстве/смерти в 10 м; нет запретов на способности Бесчестия.",
      dis: "Мистическая природа: подавляется нуль-полями; цена по строке таблицы Cor (1/2/3/4)."
    }
  };
}

export async function spendDeadMight(actor, key) {
  const s = actor.system;
  const meta = { gc: "#b57aff", gc2: "#4b1f6e", sigil: "" };
  if (s.conditions?.nullField) {
    return ui.notifications?.warn("В нуль-поле «Сила Душ» (Мёртвое Могущество) подавлена.");
  }
  const ip = Math.max(0, Number(s.deadMight?.value) || 0);
  const ipMax = Math.max(0, Number(s.deadMight?.max) || 0);
  if (key === "soulForce") {
    const wp = s.characteristics?.wp?.total ?? 0;
    const thr = wp + 20;
    const roll = await new Roll("1d100").evaluate();
    const res = evalTest(roll.total, thr, testOpts(actor, "wp"));
    const gain = powerOfSoulsGain(res.success);
    const next = Math.min(ipMax, ip + gain);
    let undoRec = null;
    if (gain > 0) {
      undoRec = await recordActionUndoSnapshot(actor, {
        kind: "resource",
        reason: "Сила Душ (+1 ММ)",
        undoLabel: "Откатить +ММ",
        undoDoneLabel: "✓ Откачено",
        undoCardTitle: `↩ Откат Силы Душ — ${actor.name}`
      });
      await actor.update({ "system.deadMight.value": next }, { whSkipUndo: true, wdaSkipUndo: true });
    }
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: ipCard(meta, `👁 Сила Душ (W+20) — ${esc(actor.name)}`, [
        `Порог: <b>${thr}</b> · Бросок: <b>${roll.total}</b>`,
        res.success
          ? `Успех (${res.deg} СУ): поглощено <b>+${gain}</b> Мёртвое Могущество → <b>${next} / ${ipMax}</b>.`
          : `Провал (${res.deg} СП): души ускользнули.`
      ]),
      rolls: [roll], sound: CONFIG.sounds.dice,
      ...(undoRec?.undoRef ? { flags: { "warhammer-dbc": { undoRef: undoRec.undoRef } } } : {})
    }, chatMode()));
    return;
  }
  const ability = DEAD_MIGHT_ABILITIES.find(a => a.key === key);
  if (!ability) return;
  const cost = abilityPointCost(ability);
  if (ip < cost) return ui.notifications?.warn(`Недостаточно Мёртвого Могущества: требуется ${cost} (в наличии ${ip}).`);

  const upd = { "system.deadMight.value": ip - cost };
  const lines = [];
  const rolls = [];
  if (key === "surge") { upd["system.fatigue.value"] = 0; lines.push("Вся Усталость снята."); }
  else if (key === "recover") { upd["system.conditions.stunned"] = false; upd["system.conditions.stunnedRounds"] = 0; upd["system.conditions.stupor"] = false; lines.push("Снято Оглушение / Ступор / Шок."); }
  else if (key === "heal") {
    const r = await new Roll("1d5").evaluate(); rolls.push(r);
    const val = Number(s.wounds?.value) || 0, wmax = Number(s.wounds?.max) || 0, curCrit = Number(s.wounds?.critical) || 0;
    const critHeal = Math.min(curCrit, r.total);
    upd["system.wounds.critical"] = curCrit - critHeal;
    upd["system.wounds.value"] = Math.min(wmax, val + (r.total - critHeal));
    lines.push(`Исцеление Мёртвым Могуществом: восстановлено <b>${r.total}</b> Ран.`);
  } else { lines.push(ability.desc); }

  const undoRec = await recordActionUndoSnapshot(actor, {
    kind: "resource",
    reason: `${ability.label} (Мёртвое Могущество −${cost})`,
    undoLabel: "Откатить трату ММ",
    undoDoneLabel: "✓ Трата откачена",
    undoCardTitle: `↩ Откат Мёртвого Могущества — ${actor.name}`
  });
  await actor.update(upd, { whSkipUndo: true, wdaSkipUndo: true });
  await ChatMessage.create(applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: ipCard(meta, `✦ ${ability.label} (Мёртвое Могущество −${cost}) — ${esc(actor.name)}`,
      [...lines, `<span style="font-size:0.82em;opacity:0.8;">Осталось: <b>${ip - cost}</b> / ${ipMax} (строка Cor ${ability.cor} → цена ${cost}).</span>`]),
    rolls, sound: rolls.length ? CONFIG.sounds.dice : undefined,
    ...(undoRec?.undoRef ? { flags: { "warhammer-dbc": { undoRef: undoRec.undoRef } } } : {})
  }, chatMode()));
}

// ── Стандартные Очки Судьбы (Ренегаты, Аэльдари, Иннари, Арлекины, Корсары, Экзодиты) ──
export const STANDARD_FATE_ABILITIES = [
  { key: "surge",   label: "Второе Дыхание", icon: "✦", desc: "Немедленно снять всю Усталость." },
  { key: "heal",    label: "Исцеление",      icon: "✚", desc: "Восстановить 1d5 Ран (сначала снимает Отрицательные Раны)." },
  { key: "boost",   label: "Усиление",       icon: "↑", desc: "+10 к любому тесту Характеристики/Навыка (объявить до броска)." },
  { key: "reroll",  label: "Переброс",       icon: "↻", desc: "Перебросить проваленный тест с теми же модификаторами (один раз на тест)." },
  { key: "success", label: "Успех",          icon: "★", desc: "+1 Степень Успеха к успешному тесту." },
  { key: "speed",   label: "Скорость",       icon: "»", desc: "Заменить кубик броска Инициативы результатом 10." },
  { key: "recover", label: "Приход в себя",  icon: "◈", desc: "Немедленно выйти из Оглушения, Ступора или Шока." },
  { key: "awaken",  label: "Пробуждение",    icon: "☼", desc: "Без сознания в начале Хода → пробуждение в начале следующего Хода." }
];

export function standardFateContext(actor) {
  const ip = Math.max(0, Number(actor.system?.fate?.value) || 0);
  const ipMax = Math.max(0, Number(actor.system?.fate?.max) || 0);
  const inNull = Boolean(actor.system?.conditions?.nullField);
  const ipAbilities = STANDARD_FATE_ABILITIES.map(a => ({
    ...a,
    badge: "1 ОС",
    shortDesc: SHORT_DESC[a.key] || a.desc,
    available: !inNull && ip >= 1,
    reason: inNull ? "подавлено в нуль-поле" : (ip < 1 ? "нет Очков Судьбы" : "")
  }));
  if (hasHomeworld(actor, "cemetery")) {
    ipAbilities.push({
      ...CEMETERY_FEAR_ABILITY,
      badge: "1 ОС",
      shortDesc: SHORT_DESC.cemeteryFearPass,
      available: !inNull && ip >= 1,
      reason: inNull ? "подавлено в нуль-поле" : (ip < 1 ? "нет Очков Судьбы" : "")
    });
  }
  return {
    ip, ipMax, showCounter: false, isStandardFate: true, canBurnFate: true, poolKind: "fate",
    useGauge: ipMax > 10,
    ipPct: Math.min(100, Math.max(0, Math.round((ip / Math.max(1, ipMax)) * 100))),
    title: "ОЧКИ СУДЬБЫ",
    titleSub: "восстанавливаются в начале сессии",
    boundHint: "Тратится из пула «Очки Судьбы» в шапке. Сжигание (−1 макс. Судьбы навсегда) спасает от верной гибели.",
    ipPips: Array.from({ length: Math.min(10, Math.max(ipMax, 1)) }, (_, i) => i < ip),
    ipAbilities,
    patronAbility: null,
    patronage: {
      adv: "Очки Судьбы восстанавливаются до максимума в начале каждой игровой сессии.",
      dis: "Сжигание Очка Судьбы навсегда уменьшает максимум на 1, чтобы избежать неминуемой смерти."
    }
  };
}

export async function burnStandardFate(actor) {
  const s = actor.system || {};
  if (s.conditions?.nullField) return ui.notifications?.warn("В нуль-поле нельзя тратить или сжигать Очки Судьбы.");
  const curMax = Math.max(0, Number(s.fate?.max) || 0);
  if (curMax <= 0) return ui.notifications?.warn("Максимум Очков Судьбы уже равен 0.");
  const ok = await foundry.applications.api.DialogV2.confirm({
    window: { title: "Сжечь Очко Судьбы", icon: "fa-solid fa-fire" },
    classes: ["warhammer-dbc"],
    rejectClose: false,
    content: `<p><b>${esc(actor.name)}</b> навсегда сжигает <b>1 Очко Судьбы</b> (${curMax} → ${curMax - 1}), чтобы выжить вопреки верной гибели или совершить невозможное.</p>`
  });
  if (!ok) return;
  const curVal = Math.max(0, Number(s.fate?.value) || 0);
  const nextMax = Math.max(0, curMax - 1);
  const nextVal = Math.min(nextMax, Math.max(0, curVal - 1));
  const curBurned = Math.max(0, Number(s.fate?.burned) || 0);
  const upd = { "system.fate.value": nextVal, "system.fate.burned": curBurned + 1 };
  if (!s.fateMaxAuto && !["azuriane", "drukhari", "harlequin", "exodite", "ynnari", "corsair", "sslyth", "necron"].includes(s.race)) {
    upd["system.fate.max"] = nextMax;
  }
  const undoRec = await recordActionUndoSnapshot(actor, {
    kind: "resource",
    reason: "Сжигание Очка Судьбы",
    undoLabel: "Откатить Сжигание Судьбы",
    undoDoneLabel: "✓ Сжигание откачено",
    undoCardTitle: `↩ Откат сжигания Судьбы — ${actor.name}`
  });
  await actor.update(upd, { whSkipUndo: true, wdaSkipUndo: true });
  const meta = { gc: "#d9bd7a", gc2: "#6b5020", sigil: "" };
  await ChatMessage.create(applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: ipCard(meta, `✦ Сжигание Очка Судьбы — ${esc(actor.name)}`, [
      `Максимум Очков Судьбы навсегда уменьшен: <b>${curMax} → ${nextMax}</b>.`,
      `Персонаж чудом избегает верной гибели и остаётся в живых (осталось Очков Судьбы: <b>${nextVal}/${nextMax}</b>).`
    ]),
    ...(undoRec?.undoRef ? { flags: { "warhammer-dbc": { undoRef: undoRec.undoRef } } } : {})
  }, chatMode()));
}

export async function spendStandardFate(actor, key) {
  if (key === "burnFate") return burnStandardFate(actor);
  const s = actor.system || {};
  if (s.conditions?.nullField) return ui.notifications?.warn("В нуль-поле нельзя тратить Очки Судьбы.");
  const meta = { gc: "#d9bd7a", gc2: "#6b5020", sigil: "" };
  let ability = STANDARD_FATE_ABILITIES.find(a => a.key === key) || null;
  if (!ability && key === CEMETERY_FEAR_ABILITY.key && hasHomeworld(actor, "cemetery")) {
    ability = CEMETERY_FEAR_ABILITY;
  }
  if (!ability) return;
  const ip = Math.max(0, Number(s.fate?.value) || 0);
  const ipMax = Math.max(0, Number(s.fate?.max) || 0);
  if (ip < 1) return ui.notifications?.warn("Нет Очков Судьбы. Восстановите их в начале сессии.");

  const upd = {};
  const lines = [];
  const rolls = [];
  if (key === "surge") {
    upd["system.fatigue.value"] = 0;
    lines.push("Второе Дыхание: вся Усталость снята.");
  } else if (key === "heal") {
    const r = await new Roll("1d5").evaluate();
    rolls.push(r);
    const val = Number(s.wounds?.value) || 0, wmax = Number(s.wounds?.max) || 0, curCrit = Number(s.wounds?.critical) || 0;
    const critHeal = Math.min(curCrit, r.total);
    upd["system.wounds.critical"] = curCrit - critHeal;
    upd["system.wounds.value"] = Math.min(wmax, val + (r.total - critHeal));
    lines.push(`Исцеление: восстановлено <b>${r.total}</b> Ран.`);
  } else if (key === "recover") {
    upd["system.conditions.stunned"] = false;
    upd["system.conditions.stunnedRounds"] = 0;
    upd["system.conditions.stupor"] = false;
    lines.push("Приход в себя: снято Оглушение / Ступор / Шок.");
  } else if (key === CEMETERY_FEAR_ABILITY.key) {
    const curCor = Number(s.corruption?.value) || 0;
    upd["system.corruption.value"] = curCor + 1;
    lines.push(`Абсолютная вера в прошлое (Мир-кладбище): провал Страха засчитан как <b>1 Успех</b> (+1 Порча → <b>${curCor + 1}</b>).`);
  } else {
    lines.push(ability.desc);
  }

  let spent = 1;
  if (hasHomeworld(actor, "shrine")) {
    const rShrine = await new Roll("1d10").evaluate();
    rolls.push(rShrine);
    if (shrineWorldSavedPoint(rShrine.total)) {
      spent = 0;
      lines.push("Пламенная вера (Мир-храм): 1d10 = <b>1</b> — Очко Судьбы не потрачено!");
    } else {
      lines.push(`Пламенная вера (Мир-храм): 1d10 = <b>${rShrine.total}</b>.`);
    }
  }
  const nextIp = Math.max(0, ip - spent);
  upd["system.fate.value"] = nextIp;

  const undoRec = await recordActionUndoSnapshot(actor, {
    kind: "resource",
    reason: ability.label,
    undoLabel: "Откатить трату Судьбы",
    undoDoneLabel: "✓ Трата откачена",
    undoCardTitle: `↩ Откат траты Судьбы — ${actor.name}`
  });
  await actor.update(upd, { whSkipUndo: true, wdaSkipUndo: true });
  await ChatMessage.create(applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: ipCard(meta, `${ability.icon || "✦"} ${ability.label} — ${esc(actor.name)}`,
      [...lines, `<span style="font-size:0.82em;opacity:0.8;">Осталось Очков Судьбы: <b>${nextIp}</b> / ${ipMax}.</span>`]),
    rolls, sound: rolls.length ? CONFIG.sounds.dice : undefined,
    ...(undoRec?.undoRef ? { flags: { "warhammer-dbc": { undoRef: undoRec.undoRef } } } : {})
  }, chatMode()));
}
