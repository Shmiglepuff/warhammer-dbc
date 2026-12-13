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

const RESET_LABEL = { combat: "Новый бой", earn: "Новый бой", scene: "Новая сцена", session: "Новая сессия" };
const RESET_HINT = {
  combat: "полный запас в начале каждого боя",
  earn: "копится с нуля в каждом бою",
  scene: "полный запас в начале сцены",
  session: "полный запас в начале сессии"
};

/** Доп. двигатель для Последователя Ордена Сигиллитов («Жабья Книга Псайкеров», автор — Жаба). */
const SIGILLITE_ENGINE = {
  key: "eng", trait: "Магия Сигиллитов", label: "Руны Сигиллитов", icon: "rune-stone",
  max: "sigillite", reset: "combat", start: "sigillite",
  gain: "Начало боя: бPR Рун (+I.b в первый ход за каждый ранг Rune Calculator, до 3×). В начале Хода: +бPR Рун и +1 за каждую ступень FL (Archeotech) вплоть до +5 (+30 и Mastery). Макс.: 20 (+I.b и +1 за ступень FL (Archeotech) за каждый ранг Rune Library, до 3×).",
  spends: [
    { name: "Рунный Удар +1 эPR (4 Руны)", cost: 4, text: "Талант Rune Strike (можно применять несколько раз до манифестации): +1 эPR в расчёте всех эффектов. При провале манифестации псайкер может вернуть I.b Рун.", fx: { psyEpr: 1 } },
    { name: "Рунный Удар +2 эPR (8 Рун)", cost: 8, text: "Талант Rune Strike (повторное усиление, 2×4 Руны): +2 эPR в расчёте всех эффектов. При провале манифестации псайкер может вернуть I.b Рун.", fx: { psyEpr: 2 } },
    { name: "Возврат I.b Рун при провале", cost: 0, text: "Талант Rune Strike: при провальной манифестации с тратой Рун на усиление псайкер возвращает I.b Рун (увеличьте запас вручную на +I.b)." }
  ]
};

/** Ступени навыка Forbidden Lore (Archeotech): +0 → 1, +10 → 2, +20 → 3, +30 → 4, Mastery → 5 (макс. 5). */
const GROUP_RANK_STEPS = { knows: 1, trained: 2, veteran: 3, expert: 4, master: 5 };
export function flArcheotechSteps(actor) {
  let steps = 0;
  const gFl = actor?.system?.groupSkills?.forbiddenLore;
  const legacyFl = actor?.system?.skills?.forbiddenLore;
  const specs = Array.isArray(gFl) ? gFl
    : (Array.isArray(legacyFl?.specs) ? legacyFl.specs : (Array.isArray(legacyFl?.specializations) ? legacyFl.specializations : []));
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
    if (s > steps) steps = s;
  }
  return Math.min(5, steps);
}

/** Начальный запас Рун Последователя Ордена Сигиллитов в начале боя («Жабья Книга»): бPR Рун. */
export function sigilliteStartRunes(actor) {
  const bpr = Math.max(1, Number(actor?.system?.psyker?.rating) || 1);
  return Math.min(engineMax(actor, SIGILLITE_ENGINE), bpr);
}

/** Бонус Рун на первом ходу в бою от таланта Rune Calculator / Вычислитель Рун (до 3×: +I.b за ранг). */
export function sigilliteFirstTurnBonus(actor) {
  const ib = Math.max(0, Number(actor?.system?.characteristics?.int?.bonus) || Math.floor((Number(actor?.system?.characteristics?.int?.total) || 0) / 10));
  const calcRanks = Math.min(3, (actor?.items || []).filter(i => i.type === "talent" && /Rune Calculator|Вычислитель Рун/i.test(i.name || "")).length);
  return calcRanks * ib;
}

/** Прирост Рун Сигиллита в начале его Хода («Жабья Книга»): бPR + ступени FL (Archeotech) (1..5). */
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
    const ib = Math.max(0, Number(actor.system?.characteristics?.int?.bonus) || Math.floor((Number(actor.system?.characteristics?.int?.total) || 0) / 10));
    const libRanks = Math.min(3, (actor?.items || []).filter(i => i.type === "talent" && /Rune Library|Библиотека Рун/i.test(i.name || "")).length);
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
  return {
    ...e, max, value: v, iconHtml: gi(e.icon, { cls: "gi-lg" }),
    pips: Array.from({ length: max }, (_, i) => ({ n: i + 1, on: i < v })),
    modes,
    resetLabel: RESET_LABEL[e.reset] || "Сброс", resetHint: RESET_HINT[e.reset] || "",
    charge,
    spends: e.spends.map((s, i) => {
      const cost = s.cost === 0 ? 0 : (Number(s.cost) || 1);
      return { ...s, i, cost, dis: cost > 0 && v < cost };
    })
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

/** Прочитать заряд без снятия (для превью и диалога атаки/психосилы). */
export function peekLoyalEngineCharge(actor) {
  return actor?.getFlag?.(SYS, "lengCharge") || null;
}

const _spendBusy = new WeakSet();

export async function spendEngine(actor, i) {
  const e = engineOf(actor); const s = e?.spends?.[i]; if (!s) return;
  if (_spendBusy.has(actor)) return;
  _spendBusy.add(actor);
  try {
    const cost = s.cost === 0 ? 0 : (Number(s.cost) || 1);
    const v = engineValue(actor);
    if (cost > 0 && v < cost) return ui.notifications.warn(`${e.label}: нужно ${cost}, есть ${v}.`);
    if (cost > 0) await setEngineValue(actor, v - cost);
    const fx = inferSpendFx(s);
    const extra = [], rolls = [];

    if (fx.resetZero) {
      await setEngineValue(actor, 0);
      extra.push(`Боевой запас Рун сброшен: <b>${v} → 0</b>.`);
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
      if (prevCharge?.name) {
        extra.push(`Предыдущий неиспользованный заряд («${esc(prevCharge.name)}») заменён.`);
      }
      await actor.setFlag(SYS, "lengCharge", { ...fx, name: s.name });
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
  on('[data-leng="gain"]', () => setEngineValue(actor, engineValue(actor) + 1));
  on('[data-leng="reset"]', () => {
    const e = engineOf(actor);
    const val = e?.start === "sigillite" ? sigilliteStartRunes(actor) : (e?.reset === "earn" ? 0 : engineMax(actor));
    return setEngineValue(actor, val);
  });
  on("[data-leng-spend]", d => spendEngine(actor, Number(d.lengSpend)));
}

let _registered = false;

/** Начало боя: двигатели combat → максимум (Сигиллит → бPR), earn → 0; ход Сигиллита → +бPR + ступени FL(Archeotech) (+I.b×Calc в 1-м раунде). */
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
        await setEngineValue(a, initVal);
      }
    }
    if (movedForward && (diff.turn !== undefined || diff.round !== undefined)) {
      const a = combat.combatant?.actor;
      if (a && engineOf(a) === SIGILLITE_ENGINE) {
        const firstTurnExtra = curRound === 1 ? sigilliteFirstTurnBonus(a) : 0;
        await setEngineValue(a, engineValue(a) + sigilliteTurnGain(a) + firstTurnExtra);
      }
    }
  });
}
