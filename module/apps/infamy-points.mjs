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

import { DP_INFAMY_ABILITIES, DP_PATRON_ABILITIES, DP_PATRONAGE } from "../constants/demon-prince.mjs";
import { chatMode, applyChatMode } from "../helpers/utils.mjs";
import { evalTest, testOpts } from "../helpers/test.mjs";
import { esc } from "../helpers/html.mjs";

// ── Лоялист: ступени Влияния и подписи Книги Трона ────────────────────────
/** Порог Порчи хаосита → порог Влияния лоялиста. */
const LOYAL_TIER = { 0: 0, 20: 30, 60: 60 };
const LOYAL_LABEL = { surge: "Второе Дыхание", calmWarp: "Защита Императора" };
const LOYAL_DESC = {
  heal: "Восстановить Раны: Inf 0 — 1d5; Inf 30 — снять Отрицательные Раны и 1d5+1; Inf 60 — снять Отрицательные и 1d10.",
  success: "+1 Успех к успешному тесту (Прозрение: уже с Inf 0, с Inf 30 — 1d5 Успехов).",
  calmWarp: "Перебросить 1d100 по таблице Феноменов, Прорывов или Отвращения Варпа."
};
/** Добродетель → Бог-отражение (его правило трат). */
export const VIRTUE_MIRROR = { valour: "khorne", insight: "tzeentch", fortitude: "nurgle", perfection: "slaanesh", faith: "undivided" };
const LOYAL_PATRON = {
  khorne:   { key: "khorneHatred", label: "Праведный Удар", icon: "⚔", desc: "Автоматический успех теста WS или BS с 1 Успехом (объявить до броска)." },
  slaanesh: { key: "slaaneshCrit", label: "Безупречность", icon: "✦", desc: "Игнорировать все эффекты Критического Эффекта, кроме потери конечности, смерти и Оглушения." }
};
const LOYAL_PATRONAGE = {
  undivided: { adv: "Вера: траты Очков Судьбы без изменений.", dis: "" },
  khorne:    { adv: "Праведный Удар: Очко Судьбы — автоуспех WS/BS с 1 Успехом.", dis: "Раны Чести: «Исцеление» на 2 Раны меньше (мин. 1) и недоступно в ближнем бою." },
  tzeentch:  { adv: "Озарение: «Успех» уже с Inf 0, с Inf 30 — 1d5 Успехов.", dis: "Сомнение: нельзя «Усиление»." },
  nurgle:    { adv: "Несокрушимость: «Исцеление» берёт максимум кубика.", dis: "Смирение: нельзя «Переброс»." },
  slaanesh:  { adv: "Безупречность: Очко Судьбы снимает Критический Эффект (кроме потери конечности, смерти, Оглушения).", dis: "Гордыня: нельзя «Приход в себя»." }
};
const infOf = (actor) => Number(actor.system.characteristics?.inf?.total ?? actor.system.characteristics?.inf?.base) || 0;

/** Уровень, по которому открываются способности, и порог способности. */
function levelOf(actor, loyal) { return loyal ? infOf(actor) : (actor.system.corruption?.value ?? 0); }
function thresholdOf(a, godKey, loyal) {
  const base = (a.key === "success" && godKey === "tzeentch") ? 0 : (a.cor ?? 0);
  return loyal ? (LOYAL_TIER[base] ?? base) : base;
}
const unitName = (loyal) => (loyal ? "Очков Судьбы" : "Очков Бесчестия");
const abilityFor = (a, loyal) => (loyal ? { ...a, label: LOYAL_LABEL[a.key] || a.label, desc: LOYAL_DESC[a.key] || a.desc } : a);
const patronFor = (godKey, loyal) => (loyal ? LOYAL_PATRON[godKey] : DP_PATRON_ABILITIES[godKey]) || null;

// Контекст для общего партиала infamy-strip.hbs.
export function infamyContext(actor, godKey, { ip, ipMax, showCounter = true, loyal = false }) {
  const lvl = levelOf(actor, loyal), unit = loyal ? "Inf" : "Cor";
  const ipAbilities = DP_INFAMY_ABILITIES.map(raw => {
    const a = abilityFor(raw, loyal);
    const threshold = thresholdOf(raw, godKey, loyal);
    const dis = a.disGod === godKey;
    return { ...a, available: lvl >= threshold && !dis,
      reason: dis ? (loyal ? "недоступно этой Добродетели" : "недоступно Богу") : (lvl < threshold ? `нужно ${unit} ${threshold}` : "") };
  });
  return {
    ip, ipMax, cor: lvl, showCounter, loyal,
    title: loyal ? "ОЧКИ СУДЬБЫ" : "ОЧКИ БЕСЧЕСТИЯ",
    boundHint: loyal ? "Тратится из пула «Очки Судьбы» в шапке" : "Тратится из пула «Очки Бесчестья» в шапке (над Усталостью)",
    ipPips: Array.from({ length: Math.max(ipMax, 1) }, (_, i) => i < ip),
    ipAbilities,
    patronAbility: patronFor(godKey, loyal),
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
  await actor.update({ [ipFullPath]: ipMax });
  const rollMode = chatMode();
  await ChatMessage.create(applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: ipCard(meta, `⚜ ${loyal ? "Очки Судьбы" : "Очки Бесчестия"} восстановлены — ${esc(actor.name)}`,
      [`Пул полон: <b>${ipMax}</b> ${unitName(loyal)}.`])
  }, rollMode));
}

// Трата очка на способность (корбук 438 / Книга Трона, гл. I).
export async function spendInfamy(actor, key, { godKey, ipFullPath, ipMax, meta, loyal = false }) {
  const s = actor.system;
  const lvl = levelOf(actor, loyal), unit = loyal ? "Влияния" : "Порчи";
  const ip = Math.max(0, Math.min(ipMax, Number(foundry.utils.getProperty(actor, ipFullPath)) || 0));
  if (ip < 1) return ui.notifications.warn(`Нет ${unitName(loyal)}. Восстановите их в конце сессии.`);

  let raw = DP_INFAMY_ABILITIES.find(a => a.key === key);
  let ability = raw ? abilityFor(raw, loyal) : null;
  const patron = patronFor(godKey, loyal);
  if (!ability && patron?.key === key) { ability = patron; raw = patron; }
  if (!ability) return;
  if (ability.disGod === godKey) return ui.notifications.warn(`«${ability.label}» недоступно ${loyal ? "этой Добродетели" : "при этом Покровительстве"}.`);
  const threshold = thresholdOf(raw, godKey, loyal);
  if (lvl < threshold) return ui.notifications.warn(`«${ability.label}»: нужно ${unit} ≥ ${threshold} (сейчас ${lvl}).`);
  // Тиры Исцеления/Успеха: Порча 20/60 ↔ Влияние 30/60.
  const t2 = loyal ? 30 : 20, t3 = 60;

  const upd = { [ipFullPath]: ip - 1 };
  const lines = [];
  const rolls = [];

  if (key === "surge") {
    upd["system.fatigue.value"] = 0;
    lines.push(`${ability.label}: вся Усталость снята.`);
  } else if (key === "heal") {
    if (!loyal && godKey === "khorne" && s.conditions?.bleeding)
      return ui.notifications.warn("Кхорн: «Исцеление» недоступно при Кровотечении.");
    let dice, base = 0, clearNeg = false, maxHeal;
    if (lvl >= t3)      { dice = "1d10"; clearNeg = true; maxHeal = 10; }
    else if (lvl >= t2) { dice = "1d5";  base = 1; clearNeg = true; maxHeal = 6; }
    else                { dice = "1d5";  maxHeal = 5; }
    let healed;
    if (godKey === "nurgle") { healed = maxHeal; lines.push(loyal ? "Несокрушимость: максимум без броска." : "Живучесть Нургла: максимум без броска."); }
    else { const r = await new Roll(dice).evaluate(); rolls.push(r); healed = r.total + base; }
    if (godKey === "khorne") { healed = Math.max(1, healed - 2); if (loyal) lines.push("Раны Чести: на 2 Раны меньше (в ближнем бою «Исцеление» недоступно)."); }
    const val = Number(s.wounds?.value) || 0, wmax = Number(s.wounds?.max) || 0, curCrit = Number(s.wounds?.critical) || 0;
    if (clearNeg) {
      upd["system.wounds.critical"] = 0;
      upd["system.wounds.value"] = Math.min(wmax, val + healed);
    } else if (curCrit > 0) {
      // Cor 0–19: лечение сначала снимает Отрицательные Раны, остаток идёт в обычные Раны.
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
    lines.push("Приход в себя: снято Оглушение / Ступор / Шок.");
  } else if (key === "success" && godKey === "tzeentch" && lvl >= t2) {
    const r = await new Roll("1d5").evaluate(); rolls.push(r);
    lines.push(`${loyal ? "Озарение" : "Вспышка Гения"}: +<b>${r.total}</b> Успехов к успешному тесту.`);
  } else {
    lines.push(ability.desc);
  }

  await actor.update(upd);
  const rollMode = chatMode();
  await ChatMessage.create(applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: ipCard(meta, `${ability.icon || "⚜"} ${ability.label} — ${esc(actor.name)}`,
      [...lines, `<span style="font-size:0.82em;opacity:0.8;">Осталось ${unitName(loyal)}: <b>${ip - 1}</b> / ${ipMax}.</span>`]),
    rolls, sound: rolls.length ? CONFIG.sounds.dice : undefined
  }, rollMode));
}

// ── Очки Боли (Друкхари) и Мёртвое Могущество (Иннари) ──────────────────────
// Друкхари не могут тратить Боль на Усиление (empower), +Успех (success) и переброс
// Расширенных тестов; повторная трата подряд стоит X (эскалация за раунд/сцену).
const PAIN_BLOCKED = new Set(["empower", "success"]);
const PAIN_ABILITIES = [
  { key: "reroll",   label: "Переброс",      icon: "↻",  desc: "Перебросить проваленный (не Расширенный) тест. Цена: X за повторную трату подряд." },
  { key: "plus10",   label: "+10 к тесту",   icon: "+10",desc: "Добавить +10 к тесту (объявить до броска)." },
  { key: "init",     label: "Инициатива +10",icon: "⚡", desc: "+10 к результату Инициативы." },
  { key: "surge",    label: "Снять Усталость",icon: "✦", desc: "Снять всю Усталость (Боль питает тело)." },
  { key: "heal",     label: "Исцеление",     icon: "✚",  desc: "Восстановить 1d5 Ран (снимает Отрицательные при ≥ 1)." },
  { key: "recover",  label: "Приход в себя", icon: "◈",  desc: "Снять Оглушение / Ступор / Шок." },
  { key: "empower",  label: "Усиление",      icon: "✕",  desc: "Недоступно для Очков Боли Друкхари.", blocked: true },
  { key: "success",  label: "+Успех",        icon: "✕",  desc: "Недоступно для Очков Боли Друкхари.", blocked: true }
];

export function painContext(actor) {
  const ip = Math.max(0, Number(actor.system.fate?.value) || 0);
  const ipMax = Math.max(0, Number(actor.system.fate?.max) || 0);
  const streak = Math.max(0, Number(actor.getFlag?.("warhammer-dbc", "painStreak")) || 0);
  const nextCost = streak + 1;
  return {
    ip, ipMax, showCounter: false, isPain: true,
    title: `ОЧКИ БОЛИ (цена след. траты: ${nextCost})`,
    boundHint: "Пул в шапке ↑ · Повторные траты подряд стоят X (1, 2, 3…); сброс — кнопка «Сброс серии».",
    ipPips: Array.from({ length: Math.max(ipMax, 1) }, (_, i) => i < ip),
    ipAbilities: PAIN_ABILITIES.map(a => ({
      ...a,
      available: !a.blocked && ip >= nextCost,
      reason: a.blocked ? "запрещено Друкхари (Через Боль)" : (ip < nextCost ? `нужно ${nextCost} Боли` : "")
    })),
    patronAbility: { key: "painResetStreak", label: `Сброс серии (×${nextCost})`, icon: "↺", desc: "Сбросить счётчик повторных трат подряд (X → 1)." },
    patronage: { adv: "Через Боль: впитывание (+1) реакцией; при Выжигании Души 1 Боль гасит 3 урона.", dis: "Нельзя «Усиление», «+Успех» и переброс Расширенных тестов; повтор подряд стоит X." }
  };
}

export async function spendPain(actor, key) {
  const s = actor.system;
  const meta = { gc: "#c98bff", gc2: "#5a2278", sigil: "" };
  if (key === "painResetStreak") {
    await actor.setFlag("warhammer-dbc", "painStreak", 0);
    ui.notifications?.info(`${actor.name}: серия трат Очков Боли сброшена (цена снова 1).`);
    return;
  }
  if (PAIN_BLOCKED.has(key)) return ui.notifications?.warn("Очки Боли Друкхари нельзя тратить на Усиление или +Успех.");
  const ability = PAIN_ABILITIES.find(a => a.key === key);
  if (!ability) return;
  const ip = Math.max(0, Number(s.fate?.value) || 0);
  const ipMax = Math.max(0, Number(s.fate?.max) || 0);
  const streak = Math.max(0, Number(actor.getFlag?.("warhammer-dbc", "painStreak")) || 0);
  const cost = streak + 1;
  if (ip < cost) return ui.notifications?.warn(`Недостаточно Очков Боли: требуется ${cost} (в наличии ${ip}).`);

  const upd = { "system.fate.value": ip - cost };
  const lines = [];
  const rolls = [];
  if (key === "surge") { upd["system.fatigue.value"] = 0; lines.push("Вся Усталость снята."); }
  else if (key === "recover") { upd["system.conditions.stunned"] = false; upd["system.conditions.stunnedRounds"] = 0; lines.push("Снято Оглушение / Ступор."); }
  else if (key === "heal") {
    const r = await new Roll("1d5").evaluate(); rolls.push(r);
    const val = Number(s.wounds?.value) || 0, wmax = Number(s.wounds?.max) || 0, curCrit = Number(s.wounds?.critical) || 0;
    const critHeal = Math.min(curCrit, r.total);
    upd["system.wounds.critical"] = curCrit - critHeal;
    upd["system.wounds.value"] = Math.min(wmax, val + (r.total - critHeal));
    lines.push(`Исцеление Болью: восстановлено <b>${r.total}</b> Ран.`);
  } else { lines.push(ability.desc); }

  await actor.update(upd);
  await actor.setFlag("warhammer-dbc", "painStreak", cost);
  await ChatMessage.create(applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: ipCard(meta, `⚡ ${ability.label} (Очки Боли −${cost}) — ${esc(actor.name)}`,
      [...lines, `<span style="font-size:0.82em;opacity:0.8;">Осталось Очков Боли: <b>${ip - cost}</b> / ${ipMax} · Следующая трата подряд: ${cost + 1}.</span>`]),
    rolls, sound: rolls.length ? CONFIG.sounds.dice : undefined
  }, chatMode()));
}

const DEAD_MIGHT_ABILITIES = [
  { key: "reroll",  label: "Переброс",     icon: "↻",  desc: "Перебросить проваленный тест за Мёртвое Могущество (цена X подряд)." },
  { key: "plus10",  label: "+10 к тесту",  icon: "+10",desc: "Добавить +10 к тесту." },
  { key: "surge",   label: "Снять Усталость",icon: "✦",desc: "Снять всю Усталость." },
  { key: "heal",    label: "Исцеление",    icon: "✚",  desc: "Восстановить 1d5 Ран." },
  { key: "recover", label: "Приход в себя",icon: "◈",  desc: "Снять Оглушение / Ступор." },
  { key: "soulForce", label: "Сила Душ (W+20)", icon: "👁", desc: "Тест W+20, чтобы поглотить Мёртвое Могущество от павших поблизости (+1 + ½СУ)." }
];

export function deadMightContext(actor) {
  const ip = Math.max(0, Number(actor.system.deadMight?.value) || 0);
  const ipMax = Math.max(0, Number(actor.system.deadMight?.max) || 0);
  const streak = Math.max(0, Number(actor.getFlag?.("warhammer-dbc", "dmStreak")) || 0);
  const nextCost = streak + 1;
  return {
    ip, ipMax, showCounter: true, isDeadMight: true,
    title: `МЁРТВОЕ МОГУЩЕСТВО (цена след. траты: ${nextCost})`,
    boundHint: "Максимум = W.b × 3",
    ipPips: Array.from({ length: Math.min(12, Math.max(ipMax, 1)) }, (_, i) => i < ip),
    ipAbilities: DEAD_MIGHT_ABILITIES.map(a => ({
      ...a,
      available: a.key === "soulForce" ? true : ip >= nextCost,
      reason: a.key === "soulForce" ? "" : (ip < nextCost ? `нужно ${nextCost} ММ` : "")
    })),
    patronAbility: { key: "dmResetStreak", label: `Сброс серии (×${nextCost})`, icon: "↺", desc: "Сбросить счётчик повторных трат подряд (X → 1)." },
    patronage: { adv: "Сила Душ (W+20): впитывает эхо душ поблизости в пул Мёртвого Могущества.", dis: "Повторная трата подряд стоит X (1, 2, 3…)." }
  };
}

export async function spendDeadMight(actor, key) {
  const s = actor.system;
  const meta = { gc: "#b57aff", gc2: "#4b1f6e", sigil: "" };
  const ip = Math.max(0, Number(s.deadMight?.value) || 0);
  const ipMax = Math.max(0, Number(s.deadMight?.max) || 0);
  if (key === "dmResetStreak") {
    await actor.setFlag("warhammer-dbc", "dmStreak", 0);
    ui.notifications?.info(`${actor.name}: серия трат Мёртвого Могущества сброшена.`);
    return;
  }
  if (key === "soulForce") {
    const wp = s.characteristics?.wp?.total ?? 0;
    const thr = wp + 20;
    const roll = await new Roll("1d100").evaluate();
    const res = evalTest(roll.total, thr, testOpts(actor, "wp"));
    const gain = res.success ? Math.max(1, 1 + Math.floor(res.deg / 2)) : 0;
    const next = Math.min(ipMax, ip + gain);
    if (gain > 0) await actor.update({ "system.deadMight.value": next });
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: ipCard(meta, `👁 Сила Душ (W+20) — ${esc(actor.name)}`, [
        `Порог: <b>${thr}</b> · Бросок: <b>${roll.total}</b>`,
        res.success
          ? `Успех (${res.deg} СУ): поглощено <b>+${gain}</b> Мёртвого Могущества → <b>${next} / ${ipMax}</b>.`
          : `Провал (${res.deg} СП): души ускользнули.`
      ]),
      rolls: [roll], sound: CONFIG.sounds.dice
    }, chatMode()));
    return;
  }
  const ability = DEAD_MIGHT_ABILITIES.find(a => a.key === key);
  if (!ability) return;
  const streak = Math.max(0, Number(actor.getFlag?.("warhammer-dbc", "dmStreak")) || 0);
  const cost = streak + 1;
  if (ip < cost) return ui.notifications?.warn(`Недостаточно Мёртвого Могущества: требуется ${cost} (в наличии ${ip}).`);

  const upd = { "system.deadMight.value": ip - cost };
  const lines = [];
  const rolls = [];
  if (key === "surge") { upd["system.fatigue.value"] = 0; lines.push("Вся Усталость снята."); }
  else if (key === "recover") { upd["system.conditions.stunned"] = false; upd["system.conditions.stunnedRounds"] = 0; lines.push("Снято Оглушение / Ступор."); }
  else if (key === "heal") {
    const r = await new Roll("1d5").evaluate(); rolls.push(r);
    const val = Number(s.wounds?.value) || 0, wmax = Number(s.wounds?.max) || 0, curCrit = Number(s.wounds?.critical) || 0;
    const critHeal = Math.min(curCrit, r.total);
    upd["system.wounds.critical"] = curCrit - critHeal;
    upd["system.wounds.value"] = Math.min(wmax, val + (r.total - critHeal));
    lines.push(`Исцеление Мёртвым Могуществом: восстановлено <b>${r.total}</b> Ран.`);
  } else { lines.push(ability.desc); }

  await actor.update(upd);
  await actor.setFlag("warhammer-dbc", "dmStreak", cost);
  await ChatMessage.create(applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: ipCard(meta, `✦ ${ability.label} (Мёртвое Могущество −${cost}) — ${esc(actor.name)}`,
      [...lines, `<span style="font-size:0.82em;opacity:0.8;">Осталось: <b>${ip - cost}</b> / ${ipMax} · Следующая трата подряд: ${cost + 1}.</span>`]),
    rolls, sound: rolls.length ? CONFIG.sounds.dice : undefined
  }, chatMode()));
}
