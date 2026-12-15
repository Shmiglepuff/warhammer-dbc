// module/loyalists/engine.mjs
// ════════════════════════════════════════════════════════════════════════
//  Двигатель элитки Книги Трона (гл. III) + Сигиллит (гл. V):
//   • карточка на вкладке «Способности», доступ в HUD и Колесе действий;
//   • трата очка автоматически применяет типовые эффекты (снятие Усталости,
//     лечение 1d5/1d10 Ран, заряд на следующий бросок атаки/психосилы);
//   • сброс в начале боя (combat → max, earn → 0) и накопление Рун Сигиллита.
// ════════════════════════════════════════════════════════════════════════
import { LOYAL_ENGINES } from "./engines.mjs";
import { chatMode, applyChatMode } from "../helpers/utils.mjs";
import { gi } from "../helpers/gi.mjs";
import { esc } from "../helpers/html.mjs";
import { actorEliteList } from "../helpers/elites.mjs";
import { SYS } from "./shared.mjs";

/** Непоглощаемый урон в Раны (локально без зависимости на слой sheets). */
function _unsoakableWoundDamage(system, amount) {
  let value = Number(system?.wounds?.value) || 0;
  let critical = Number(system?.wounds?.critical) || 0;
  const dmg = Math.max(0, Number(amount) || 0);
  if (value >= dmg) value -= dmg;
  else { critical += (dmg - value); value = 0; }
  const out = { "system.wounds.value": value, "system.wounds.critical": critical };
  if (dmg > 0) out["system.wounds.firstAidUsed"] = false;
  return out;
}

const RESET_LABEL = { combat: "Новый бой", earn: "Новый бой", scene: "Новая сцена", session: "Новая сессия" };
const RESET_HINT = {
  combat: "полный запас в начале каждого боя",
  earn: "копится с нуля в каждом бою",
  scene: "полный запас в начале сцены",
  session: "полный запас в начале сессии"
};

const _actorItems = (actor) => {
  const raw = actor?.items;
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  return Array.isArray(raw.contents) ? raw.contents : [...raw];
};

const _actorIntBonus = (actor) => Math.max(
  0,
  Number(actor?.system?.characteristics?.int?.bonus)
    || Math.floor((Number(actor?.system?.characteristics?.int?.total) || 0) / 10)
);

export function hasActorTalent(actor, rx) {
  if (!rx) return true;
  return _actorItems(actor).some(i => i?.type === "talent" && rx.test(String(i.name || "")));
}

/** Доп. двигатель для Последователя Ордена Сигиллитов («Жабья Книга Псайкеров», автор — Жаба). */
const SIGILLITE_ENGINE = {
  key: "eng", trait: "Магия Сигиллитов", label: "Руны Сигиллитов", icon: "rune-stone",
  max: "sigillite", reset: "combat", start: "sigillite",
  compactSpends: true,
  gain: "В начале Хода: +бPR Рун и +1 за каждую ступень FL (Archeotech) вплоть до +5 (+30 и Mastery). Начало боя: бPR Рун (+I.b за каждый отдельный талант Rune Calculator, макс. 3×). Макс.: 20 (+I.b и +1 за ступень FL (Archeotech) за каждый ранг Rune Library, до 3×).",
  spends: [
    {
      id: "runeStrike",
      name: "Рунный Удар (+1 эPR · 4 Руны)",
      cost: 4,
      reqTalent: /Rune\s+Strike|Рунн[а-яё]*\s+Удар/i,
      text: "Талант «Рунный Удар» (Rune Strike): каждое нажатие тратит 4 Руны и добавляет +1 эPR на следующую манифестацию (можно нажимать повторно, пока хватает Рун). При провале манифестации I.b Рун возвращаются автоматически. ПКМ — отменить последний заряд (+4 Руны).",
      fx: { psyEpr: 1, stackPsyEpr: true, sigilliteRuneStrike: true }
    },
    {
      id: "improvisedRune",
      name: "Импровизированная Руна",
      cost: 0,
      reqTalent: /Improvised\s+Rune|Импровизированн[а-яё]*\s+Рун/i,
      text: "Талант «Импровизированная Руна» (Improvised Rune): создание руны неизученной психосилы. Персонаж получает 1 непоглощаемого R урона в руку (Раны) и 1 урона в S, A и W (восстанавливается по 1 за 8 часов; не лечится психосилами, очками Судьбы/Бесчестия или медитацией).",
      fx: { improvisedRuneCost: true }
    }
  ]
};

/** Ступени навыка Forbidden Lore (Archeotech): +0 → 1, +10 → 2, +20 → 3, +30 → 4, +30 и Mastery → 5 (макс. 5). */
const GROUP_RANK_STEPS = { knows: 1, trained: 2, veteran: 3, expert: 4, master: 5 };
export function flArcheotechSteps(actor) {
  let steps = 0;
  const gFl = actor?.system?.groupSkills?.forbiddenLore;
  const legacyFl = actor?.system?.skills?.forbiddenLore;
  const specs = Array.isArray(gFl) ? gFl
    : (Array.isArray(legacyFl?.specs) ? legacyFl.specs : (Array.isArray(legacyFl?.specializations) ? legacyFl.specializations : []));
  const hasMasteryTalent = _actorItems(actor).some(i => {
    if (i?.type !== "talent") return false;
    const n = String(i.name || "");
    const combined = `${n} ${i.system?.specialization || ""}`;
    return /(?:^|[\s/])(?:Mastery|Мастерство)(?=$|[\s(/.,;:-])/i.test(n)
      && /archeotech|археотех/i.test(combined);
  });
  for (const sp of specs) {
    if (!/archeotech|археотех/i.test(sp?.specialty || sp?.name || sp?.spec || "")) continue;
    const rStr = typeof sp?.rank === "string" ? sp.rank.toLowerCase() : "";
    let s = 0;
    if (sp?.mastery || rStr === "master") s = 5;
    else if (rStr in GROUP_RANK_STEPS) s = GROUP_RANK_STEPS[rStr];
    else {
      const rankNum = Number(sp?.rank ?? sp?.level ?? 0) || 0;
      const adv = Number(sp?.adv ?? sp?.bonus ?? -1);
      if (rankNum >= 5 || adv >= 40) s = 5;
      else if (rankNum >= 4 || adv >= 30) s = 4;
      else if (rankNum >= 3 || adv >= 20) s = 3;
      else if (rankNum >= 2 || adv >= 10) s = 2;
      else if (rankNum >= 1 || adv >= 0) s = 1;
    }
    if (s >= 4 && hasMasteryTalent) s = 5;
    if (s > steps) steps = s;
  }
  return Math.min(5, steps);
}

/** Количество отдельных взятых талантов Rune Calculator / Вычислитель Рун (не более 3 по правилам таланта). */
export function sigilliteRuneCalculatorRanks(actor) {
  const count = _actorItems(actor).filter(i =>
    i?.type === "talent" && /Rune\s+Calculator|Вычислитель\s+Рун/i.test(String(i.name || ""))
  ).length;
  return Math.min(3, count);
}

/** Бонус Рун в начале боя от таланта Rune Calculator / Вычислитель Рун (не более 3×: +I.b за каждый взятый талант). */
export function sigilliteFirstTurnBonus(actor) {
  return sigilliteRuneCalculatorRanks(actor) * _actorIntBonus(actor);
}

/** Начальный запас Рун Последователя Ордена Сигиллитов в начале боя («Жабья Книга»): бPR + бонус Rune Calculator (до 3×). */
export function sigilliteStartRunes(actor) {
  const bpr = Math.max(1, Number(actor?.system?.psyker?.rating) || 1);
  return Math.min(engineMax(actor, SIGILLITE_ENGINE), bpr + sigilliteFirstTurnBonus(actor));
}

/** Прирост Рун Сигиллита в начале его Хода («Жабья Книга»): бPR + ступени FL (Archeotech) (0..5). */
export function sigilliteTurnGain(actor) {
  const bpr = Math.max(1, Number(actor?.system?.psyker?.rating) || 1);
  return bpr + flArcheotechSteps(actor);
}

const LEGACY_ELITE_ALIASES = { "Караул Смерти": "Ветеран Караула Смерти" };

export function engineOf(actor) {
  for (const ea of actorEliteList(actor)) {
    const key = LEGACY_ELITE_ALIASES[ea] || ea;
    if (LOYAL_ENGINES[key]) return LOYAL_ENGINES[key];
    if (/сигиллит/i.test(ea)) return SIGILLITE_ENGINE;
  }
  return null;
}

export function engineMax(actor, e = engineOf(actor)) {
  if (!e) return 0;
  if (typeof e.max === "number") return e.max;
  if (e.max === "pr") return Math.max(1, Number(actor.system?.psyker?.rating) || 1);
  if (e.max === "sigillite") {
    const ib = _actorIntBonus(actor);
    const libRanks = Math.min(3, _actorItems(actor).filter(i => i?.type === "talent" && /Rune\s+Library|Библиотека\s+Рун/i.test(String(i.name || ""))).length);
    const steps = flArcheotechSteps(actor);
    return 20 + libRanks * (ib + steps);
  }
  return Math.max(1, Number(actor.system.characteristics?.[e.max]?.bonus) || 0);
}
export const engineValue = (actor) => Math.max(0, Number(actor.getFlag(SYS, "leng")) || 0);
export async function setEngineValue(actor, v) { return actor.setFlag(SYS, "leng", Math.max(0, Math.min(engineMax(actor), Math.round(v)))); }
export const engineMode = (actor) => Math.max(0, Number(actor.getFlag(SYS, "lengMode")) || 0);
export async function setEngineMode(actor, idx) {
  const e = engineOf(actor);
  if (!e?.modes?.length) return;
  const clamped = Math.max(0, Math.min(e.modes.length - 1, Math.round(Number(idx) || 0)));
  await actor.setFlag(SYS, "lengMode", clamped);
  const label = e.modes[clamped];
  await ChatMessage.create(applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="wh-roll-result wh-leng-card"><div class="roll-header">${gi(e.icon)} ${esc(e.trait)}</div>
      <div class="roll-outcome">Активный режим / стойка: <b>${esc(label)}</b>.</div></div>`
  }, chatMode()));
}

/** Определяет авто-эффект траты по явному декларативному fx или формулировке из книги. */
export function inferSpendFx(s) {
  if (s?.fx && typeof s.fx === "object") {
    const raw = s.fx;
    const fx = {};
    if (raw.resetZero) fx.resetZero = true;
    if (raw.clearFatigue) fx.clearFatigue = Number(raw.clearFatigue) || 0;
    if (raw.healDice) fx.healDice = String(raw.healDice);
    if (raw.psyEpr) fx.psyEpr = Number(raw.psyEpr) || 0;
    if (raw.stackPsyEpr) fx.stackPsyEpr = true;
    if (raw.sigilliteRuneStrike) fx.sigilliteRuneStrike = true;
    if (raw.improvisedRuneCost) fx.improvisedRuneCost = true;
    if (raw.psyPhen) fx.psyPhen = Number(raw.psyPhen) || 0;
    if (raw.psyTest) fx.psyTest = Number(raw.psyTest) || 0;
    const atkHit = Number(raw.atkHit ?? raw.atk) || 0;
    if (atkHit) fx.atkHit = atkHit;
    const atkDmg = Number(raw.atkDmg ?? raw.dmg) || 0;
    if (atkDmg) fx.atkDmg = atkDmg;
    const atkPen = Number(raw.atkPen ?? raw.pen) || 0;
    if (atkPen) fx.atkPen = atkPen;
    if (raw.atkDice) fx.atkDice = Number(raw.atkDice) || 0;
    if (raw.def) fx.def = Number(raw.def) || 0;
    return fx;
  }
  const t = String(s?.text || "");
  const fx = {};
  if (/снять\s+1\s+уров(?:ень|ня)\s+усталости|убирает\s+1\s+усталость/i.test(t)) fx.clearFatigue = 1;
  const healM = t.match(/(?:восстанов(?:ить|ляет)|исцел(?:ить|яет))[^.;]*?(1d(?:5|10))\s*(?:ран|hp)/i);
  if (healM) fx.healDice = healM[1];
  if (/\+1\s*э?PR/i.test(t)) fx.psyEpr = 1;
  if (/[-−]10\s+к\s+феномен/i.test(t)) fx.psyPhen = -10;
  if (/\+1d10\s+(?:к\s+)?урон/i.test(t)) fx.atkDice = 1;
  const dmgM = t.match(/\+(\d+)\s+(?:к\s+)?(?:урон|Dmg)/i);
  if (dmgM) fx.atkDmg = Number(dmgM[1]) || 0;
  const penM = t.match(/\+(\d+)\s*(?:к\s+)?(?:Pen|пробити)/i);
  if (penM) fx.atkPen = Number(penM[1]) || 0;
  const hitM = t.match(/\+(\d+)\s+к\s+(?:атак|попадан|WS|BS)/i);
  if (hitM) fx.atkHit = Number(hitM[1]) || 0;
  return fx;
}

/** Контекст карточки (null — у персонажа нет двигателя). */
export function engineContext(actor) {
  const e = engineOf(actor); if (!e) return null;
  const max = engineMax(actor), v = Math.min(engineValue(actor), max);
  const charge = actor.getFlag(SYS, "lengCharge") || null;
  const curMode = engineMode(actor);
  const modes = Array.isArray(e.modes) && e.modes.length
    ? e.modes.map((label, i) => ({ i, label, on: i === curMode }))
    : [];
  const isSig = e.start === "sigillite";
  const bpr = Math.max(1, Number(actor?.system?.psyker?.rating) || 1);
  const flSteps = isSig ? flArcheotechSteps(actor) : 0;
  const gainAmount = isSig ? sigilliteTurnGain(actor) : 0;
  const calcRanks = isSig ? sigilliteRuneCalculatorRanks(actor) : 0;
  const calcBonus = isSig ? sigilliteFirstTurnBonus(actor) : 0;
  const startRunes = isSig ? sigilliteStartRunes(actor) : 0;
  const ratio = max > 0 ? Math.max(0, Math.min(1, v / max)) : 0;
  const pct = Math.round(ratio * 100);
  const fillH = Number((ratio * 120).toFixed(2));
  const fillY = Number((126 - fillH).toFixed(2));
  const showMeniscus = pct > 0 && pct < 100;
  const sealState = ratio >= 1 ? "is-full" : (ratio >= 0.5 ? "is-mid" : (ratio > 0 ? "is-low" : "is-empty"));
  const activeStrikeEpr = isSig && charge?.sigilliteRuneStrike ? (Number(charge.psyEpr) || 0) : 0;
  const uid = String(actor?.id || actor?._id || "sig").replace(/[^a-zA-Z0-9_-]/g, "") || "sig";
  const gainTooltip = isSig
    ? `Начало хода: +${gainAmount} Рун (бPR ${bpr} + ${flSteps} за Forbidden Lore (Archeotech), макс. +5 за +30 и Mastery)`
    : e.gain;
  const resetHint = isSig
    ? (calcRanks > 0
      ? `Начало боя: ${startRunes} Рун (бPR ${bpr} + ${calcBonus} от Rune Calculator ×${calcRanks}, не более 3×)`
      : `Начало боя: бPR (${startRunes}) Рун`)
    : (RESET_HINT[e.reset] || "");
  const sealTooltip = isSig
    ? `Печать Сигиллита: ${v} / ${max} Рун (${pct}%). ЛКМ: +1 Руна · ПКМ: −1 Руна. ${gainTooltip}. ${resetHint}.${activeStrikeEpr > 0 ? ` Активен Рунный Удар: +${activeStrikeEpr} эPR.` : ""}`
    : "";

  const spends = [];
  for (let i = 0; i < e.spends.length; i++) {
    const s = e.spends[i];
    if (s.reqTalent && !hasActorTalent(actor, s.reqTalent)) continue;
    const cost = s.cost === 0 ? 0 : (Number(s.cost) || 1);
    const isStrike = Boolean(s.fx?.sigilliteRuneStrike);
    const activeStrikeEpr = isStrike && charge?.sigilliteRuneStrike ? (Number(charge.psyEpr) || 0) : 0;
    const tip = activeStrikeEpr > 0
      ? `${s.text} Сейчас накоплено: +${activeStrikeEpr} эPR (потрачено ${charge.runeStrikeSpent || activeStrikeEpr * 4} Рун).`
      : s.text;
    spends.push({
      ...s,
      i,
      cost,
      dis: cost > 0 && v < cost,
      tooltip: tip,
      badge: activeStrikeEpr > 0 ? `+${activeStrikeEpr} эPR` : ""
    });
  }

  return {
    ...e, max, value: v, iconHtml: gi(e.icon, { cls: "gi-lg" }),
    isSigillite: isSig,
    uid,
    pct,
    fillY,
    fillH,
    showMeniscus,
    sealState,
    activeStrikeEpr,
    sealTooltip,
    pips: isSig ? [] : Array.from({ length: max }, (_, i) => ({ n: i + 1, on: i < v })),
    modes,
    compactSpends: Boolean(e.compactSpends),
    gainAmount,
    gainTooltip,
    resetLabel: RESET_LABEL[e.reset] || "Сброс",
    resetHint,
    charge,
    spends
  };
}

const _hasAnyChargeFx = (ch) => !!(ch && (ch.psyEpr || ch.psyPhen || ch.psyTest || ch.atkDice || ch.atkDmg || ch.atkPen || ch.atkHit || ch.def));

/** Прочитать (и снять) накопленный боевой / пси / защитный заряд от траты двигателя. */
export async function takeLoyalEngineCharge(actor, kind = "psy") {
  const ch = actor?.getFlag?.(SYS, "lengCharge");
  if (!ch) return null;
  let matched = false;
  const rest = { ...ch };
  if (kind === "psy" && (ch.psyEpr || ch.psyPhen || ch.psyTest)) {
    matched = true;
    delete rest.psyEpr; delete rest.psyPhen; delete rest.psyTest;
    delete rest.sigilliteRuneStrike; delete rest.stackPsyEpr;
    delete rest.runeStrikeStacks; delete rest.runeStrikeSpent;
  } else if (kind === "atk" && (ch.atkDice || ch.atkDmg || ch.atkPen || ch.atkHit)) {
    matched = true;
    delete rest.atkDice; delete rest.atkDmg; delete rest.atkPen; delete rest.atkHit;
  } else if (kind === "def" && ch.def) {
    matched = true;
    delete rest.def;
  }
  if (!matched) return null;
  if (_hasAnyChargeFx(rest)) await actor.setFlag(SYS, "lengCharge", rest);
  else await actor.unsetFlag(SYS, "lengCharge");
  return ch;
}

/** Автовозврат I.b Рун Сигиллиту при провале манифестации с активным Рунным Ударом (Rune Strike). */
export async function refundSigilliteRuneStrike(actor, takenCharge) {
  if (!actor || !takenCharge?.sigilliteRuneStrike) return null;
  const ib = _actorIntBonus(actor);
  const before = engineValue(actor);
  const max = engineMax(actor);
  const after = Math.min(max, before + ib);
  const refunded = Math.max(0, after - before);
  if (after !== before) await setEngineValue(actor, after);
  return { refunded, ib, before, after, max };
}

/** Отмена последнего стака Рунного Удара (ПКМ по кнопке до манифестации): возвращает 4 Руны и −1 эPR. */
export async function undoSigilliteRuneStrikeStack(actor) {
  if (!actor) return false;
  const ch = actor.getFlag?.(SYS, "lengCharge");
  if (!ch?.sigilliteRuneStrike || !(Number(ch.psyEpr) > 0)) return false;
  const nextEpr = Math.max(0, (Number(ch.psyEpr) || 0) - 1);
  const nextStacks = Math.max(0, (Number(ch.runeStrikeStacks) || 1) - 1);
  const nextSpent = Math.max(0, (Number(ch.runeStrikeSpent) || 4) - 4);
  await setEngineValue(actor, engineValue(actor) + 4);
  if (nextEpr > 0) {
    await actor.setFlag(SYS, "lengCharge", {
      ...ch,
      psyEpr: nextEpr,
      runeStrikeStacks: nextStacks,
      runeStrikeSpent: nextSpent,
      name: `Рунный Удар (+${nextEpr} эPR)`
    });
  } else {
    await takeLoyalEngineCharge(actor, "psy");
  }
  return true;
}

/** Прочитать заряд без снятия (для превью и диалога атаки/психосилы). */
export function peekLoyalEngineCharge(actor) {
  return actor?.getFlag?.(SYS, "lengCharge") || null;
}

const _spendBusy = new WeakSet();

export async function spendEngine(actor, i) {
  const e = engineOf(actor); const s = e?.spends?.[i]; if (!s) return;
  if (s.reqTalent && !hasActorTalent(actor, s.reqTalent)) {
    return ui.notifications?.warn?.(`Для «${s.name}» требуется соответствующий талант в листе персонажа.`);
  }
  if (_spendBusy.has(actor)) return;
  _spendBusy.add(actor);
  try {
    const cost = s.cost === 0 ? 0 : (Number(s.cost) || 1);
    const v = engineValue(actor);
    if (cost > 0 && v < cost) return ui.notifications?.warn?.(`${e.label}: нужно ${cost}, есть ${v}.`);
    if (cost > 0) await setEngineValue(actor, v - cost);
    const fx = inferSpendFx(s);
    const extra = [], rolls = [];

    if (fx.resetZero) {
      await setEngineValue(actor, 0);
      extra.push(`Боевой запас Рун сброшен: <b>${v} → 0</b>.`);
    }
    if (fx.improvisedRuneCost) {
      const upd = _unsoakableWoundDamage(actor.system || {}, 1);
      const cd = actor.system?.charDamage || {};
      upd["system.charDamage.s"] = (Number(cd.s) || 0) + 1;
      upd["system.charDamage.ag"] = (Number(cd.ag) || 0) + 1;
      upd["system.charDamage.wp"] = (Number(cd.wp) || 0) + 1;
      await actor.update(upd);
      extra.push(`Цена Импровизированной Руны: получено <b>1</b> непоглощаемого R урона в руку (Раны) и <b>1</b> урона в <b>S, A и W</b> (восст. 1/8 ч).`);
    }
    if (fx.clearFatigue) {
      const f = Number(actor.system.fatigue?.value) || 0;
      if (f > 0) {
        const nextF = Math.max(0, f - fx.clearFatigue);
        await actor.update({
          "system.fatigue.value": nextF,
          "system.conditions.fatigued": nextF > 0,
          "system.conditions.fatiguedLevel": nextF
        });
        extra.push(`Усталость: <b>${f} → ${nextF}</b>.`);
      }
    }
    if (fx.healDice) {
      const r = await new Roll(fx.healDice).evaluate(); rolls.push(r);
      const amount = Math.max(0, Number(r.total) || 0);
      const w = Number(actor.system.wounds?.value) || 0, wm = Number(actor.system.wounds?.max) || w;
      const crit = Math.max(0, Number(actor.system.wounds?.critical) || 0);
      const critHeal = Math.min(crit, amount);
      const rem = amount - critHeal;
      const nextCrit = crit - critHeal;
      const nw = Math.min(wm, w + rem);
      const upd = {};
      if (nextCrit !== crit) upd["system.wounds.critical"] = nextCrit;
      if (nw !== w) upd["system.wounds.value"] = nw;
      if (Object.keys(upd).length) await actor.update(upd);
      const details = [];
      if (critHeal > 0) details.push(`Крит ${crit} → ${nextCrit}`);
      if (nw !== w || critHeal === 0) details.push(`Раны ${w} → ${nw}`);
      extra.push(`Лечение (${fx.healDice}): <b>+${amount}</b> (${details.join(", ")}).`);
    }
    if (_hasAnyChargeFx(fx)) {
      const prevCharge = actor.getFlag(SYS, "lengCharge");
      if (fx.stackPsyEpr && prevCharge?.sigilliteRuneStrike) {
        const nextEpr = (Number(prevCharge.psyEpr) || 0) + (Number(fx.psyEpr) || 0);
        const nextStacks = (Number(prevCharge.runeStrikeStacks) || 1) + 1;
        const nextSpent = (Number(prevCharge.runeStrikeSpent) || cost) + cost;
        await actor.setFlag(SYS, "lengCharge", {
          ...prevCharge,
          ...fx,
          psyEpr: nextEpr,
          runeStrikeStacks: nextStacks,
          runeStrikeSpent: nextSpent,
          sigilliteRuneStrike: true,
          name: `Рунный Удар (+${nextEpr} эPR)`
        });
        extra.push(`Рунный Удар усилен (×${nextStacks}, потрачено ${nextSpent} Рун): итого <b>+${nextEpr} эPR</b> на следующую манифестацию.`);
      } else {
        if (prevCharge?.name) {
          extra.push(`Предыдущий неиспользованный заряд («${esc(prevCharge.name)}») заменён.`);
        }
        const nextCharge = {
          ...fx,
          name: fx.sigilliteRuneStrike ? `Рунный Удар (+${fx.psyEpr} эPR)` : s.name,
          ...(fx.sigilliteRuneStrike ? { runeStrikeStacks: 1, runeStrikeSpent: cost, sigilliteRuneStrike: true } : {})
        };
        await actor.setFlag(SYS, "lengCharge", nextCharge);
        const parts = [];
        if (fx.psyEpr) parts.push(`+${fx.psyEpr} эPR`);
        if (fx.psyPhen) parts.push(`${fx.psyPhen} Феномены`);
        if (fx.psyTest) parts.push(`+${fx.psyTest} психотест`);
        if (fx.atkHit) parts.push(`+${fx.atkHit} попадание`);
        if (fx.atkDmg) parts.push(`+${fx.atkDmg} урон`);
        if (fx.atkDice) parts.push(`+${fx.atkDice}d10 урон`);
        if (fx.atkPen) parts.push(`+${fx.atkPen} Pen`);
        if (fx.def) parts.push(`+${fx.def} защита`);
        extra.push(`Заряд готов на следующий бросок: <b>${parts.join(", ")}</b>.`);
      }
    }

    const footer = cost > 0
      ? `${esc(e.trait)}: −${cost} ${esc(e.label)} (осталось ${v - cost} / ${engineMax(actor)}).`
      : `${esc(e.trait)} · Особая механика архетипа.`;
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor }), rolls,
      sound: rolls.length ? CONFIG.sounds.dice : undefined,
      content: `<div class="wh-roll-result wh-leng-card"><div class="roll-header">${gi(e.icon)} ${esc(s.name)}</div>
        <div class="roll-threshold">${esc(s.text)}</div>
        ${extra.map(l => `<div class="roll-outcome">${l}</div>`).join("")}
        <div class="roll-threshold" style="opacity:.75">${footer}</div></div>`
    }, chatMode()));
  } finally {
    _spendBusy.delete(actor);
  }
}

export function wireEngine(html, actor) {
  if (!actor?.isOwner) return;
  const root = html?.[0] ?? html; if (!root?.querySelector) return;
  const card = root.querySelector(".leng-card"); if (!card) return;
  const on = (sel, fn) => card.querySelectorAll(sel).forEach(el => el.addEventListener("click", async ev => {
    ev.preventDefault();
    if (el.disabled || el.dataset.busy === "1") return;
    el.dataset.busy = "1";
    try { await fn(el.dataset); } finally { delete el.dataset.busy; }
  }));
  on("[data-leng-pip]", d => { const n = Number(d.lengPip); return setEngineValue(actor, engineValue(actor) === n ? n - 1 : n); });
  on("[data-leng-mode]", d => setEngineMode(actor, Number(d.lengMode)));
  on('[data-leng="step-up"]', () => setEngineValue(actor, engineValue(actor) + 1));
  on('[data-leng="step-down"]', () => setEngineValue(actor, engineValue(actor) - 1));
  on('[data-leng="gain"]', () => {
    const e = engineOf(actor);
    const delta = e?.start === "sigillite" ? sigilliteTurnGain(actor) : 1;
    return setEngineValue(actor, engineValue(actor) + delta);
  });
  on('[data-leng="reset"]', async () => {
    const e = engineOf(actor);
    const val = e?.start === "sigillite" ? sigilliteStartRunes(actor) : (e?.reset === "earn" ? 0 : engineMax(actor));
    if (e?.start === "sigillite" && peekLoyalEngineCharge(actor)?.sigilliteRuneStrike) {
      await takeLoyalEngineCharge(actor, "psy");
    }
    return setEngineValue(actor, val);
  });
  card.querySelectorAll(".sig-seal-btn").forEach(el => {
    el.addEventListener("contextmenu", async ev => {
      ev.preventDefault();
      if (el.dataset.busy === "1") return;
      el.dataset.busy = "1";
      try { await setEngineValue(actor, engineValue(actor) - 1); } finally { delete el.dataset.busy; }
    });
  });
  card.querySelectorAll("[data-leng-input]").forEach(inp => {
    inp.addEventListener("change", async () => {
      const n = Number(inp.value);
      if (Number.isFinite(n)) await setEngineValue(actor, n);
    });
  });
  on("[data-leng-spend]", d => spendEngine(actor, Number(d.lengSpend)));
  card.querySelectorAll("[data-leng-spend]").forEach(el => {
    el.addEventListener("contextmenu", async ev => {
      const e = engineOf(actor);
      const s = e?.spends?.[Number(el.dataset.lengSpend)];
      if (!s?.fx?.sigilliteRuneStrike) return;
      ev.preventDefault();
      if (el.dataset.busy === "1") return;
      el.dataset.busy = "1";
      try { await undoSigilliteRuneStrikeStack(actor); } finally { delete el.dataset.busy; }
    });
  });
}

let _registered = false;

/** Начало боя: двигатели combat → максимум (Сигиллит → бPR + Rune Calculator до 3×), earn → 0; ход Сигиллита → +бPR + ступени FL(Archeotech). */
export function registerLoyalEngines() {
  if (_registered || typeof Hooks === "undefined") return;
  _registered = true;
  Hooks.on("updateCombat", async (combat, diff) => {
    if (!game.user.isGM || game.users.activeGM?.id !== game.user.id) return;
    const prevRound = combat.previous?.round ?? 0;
    const prevTurn  = combat.previous?.turn ?? -1;
    const curRound  = combat.round ?? 0;
    const curTurn   = combat.turn ?? -1;
    const movedForward = (curRound > prevRound) || (curRound === prevRound && curTurn > prevTurn);
    if (diff.round === 1 && prevRound < 1) {
      for (const c of combat.combatants) {
        const a = c.actor, e = engineOf(a);
        if (!e || !["combat", "earn"].includes(e.reset)) continue;
        const initVal = e.start === "sigillite" ? sigilliteStartRunes(a) : (e.reset === "earn" ? 0 : engineMax(a));
        if (e.start === "sigillite" && peekLoyalEngineCharge(a)?.sigilliteRuneStrike) {
          await takeLoyalEngineCharge(a, "psy");
        }
        await setEngineValue(a, initVal);
      }
    }
    if (movedForward && (diff.turn !== undefined || diff.round !== undefined)) {
      const a = combat.combatant?.actor;
      if (a && engineOf(a) === SIGILLITE_ENGINE) {
        await setEngineValue(a, engineValue(a) + sigilliteTurnGain(a));
      }
    }
  });
}
