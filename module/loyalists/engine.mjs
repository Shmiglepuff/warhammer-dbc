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
import { actorEliteList, hasElite } from "../helpers/elites.mjs";

const SYS = "warhammer-dbc";
const RESET_LABEL = { combat: "Новый бой", earn: "Новый бой", scene: "Новая сцена", session: "Новая сессия" };
const RESET_HINT = {
  combat: "полный запас в начале каждого боя",
  earn: "копится с нуля в каждом бою",
  scene: "полный запас в начале сцены",
  session: "полный запас в начале сессии"
};

/** Доп. двигатель для Сигиллита (Книга Трона, гл. V: Руны Сигиллитов). */
const SIGILLITE_ENGINE = {
  key: "eng", trait: "Магия Сигиллитов", label: "Руны Сигиллитов", icon: "rune-stone",
  max: 20, reset: "earn",
  gain: "В начале Хода +бPR Рун (или с Forbidden Lore Archeotech); максимум 20.",
  spends: [
    { name: "Рунический Удар (4 Руны)", cost: 4, text: "+1 эPR к следующей манифестации (заряд на следующий психотест)", fx: { psyEpr: 1 } },
    { name: "Связать Руны (2 Руны)", cost: 2, text: "−10 к Феноменам следующей манифестации", fx: { psyPhen: -10 } },
    { name: "Плетение Сигиллита (1 Руна)", cost: 1, text: "+10 к следующему психотесту", fx: { psyTest: 10 } }
  ]
};

export function engineOf(actor) {
  for (const ea of actorEliteList(actor)) {
    if (LOYAL_ENGINES[ea]) return LOYAL_ENGINES[ea];
    if (/сигиллит/i.test(ea)) return SIGILLITE_ENGINE;
  }
  return null;
}

export function engineMax(actor, e = engineOf(actor)) {
  if (!e) return 0;
  if (typeof e.max === "number") return e.max;
  return Math.max(1, Number(actor.system.characteristics?.[e.max]?.bonus) || 0);
}
export const engineValue = (actor) => Math.max(0, Number(actor.getFlag(SYS, "leng")) || 0);
export async function setEngineValue(actor, v) { return actor.setFlag(SYS, "leng", Math.max(0, Math.min(engineMax(actor), Math.round(v)))); }

/** Определяет авто-эффект траты по явному fx или формулировке из книги. */
function inferSpendFx(s) {
  if (s.fx) return s.fx;
  const t = String(s.text || "");
  const fx = {};
  if (/снять\s+1\s+уров(?:ень|ня)\s+усталости|убирает\s+1\s+усталость/i.test(t)) fx.clearFatigue = 1;
  const healM = t.match(/(?:восстанов(?:ить|ляет)|исцел(?:ить|яет))[^.;]*?(1d(?:5|10))\s*(?:ран|hp)/i);
  if (healM) fx.healDice = healM[1];
  if (/\+1\s*э?PR/i.test(t)) fx.psyEpr = 1;
  if (/[-−]10\s+к\s+феномен/i.test(t)) fx.psyPhen = -10;
  if (/\+1d10\s+(?:к\s+)?урон/i.test(t)) fx.atkDice = 1;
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
  return {
    ...e, max, value: v, iconHtml: gi(e.icon, { cls: "gi-lg" }),
    pips: Array.from({ length: max }, (_, i) => ({ n: i + 1, on: i < v })),
    resetLabel: RESET_LABEL[e.reset] || "Сброс", resetHint: RESET_HINT[e.reset] || "",
    charge,
    spends: e.spends.map((s, i) => {
      const cost = Number(s.cost) || 1;
      return { ...s, i, cost, dis: v < cost };
    })
  };
}

/** Прочитать (и снять) накопленный боевой/пси-заряд от траты двигателя. */
export async function takeLoyalEngineCharge(actor, kind = "psy") {
  const ch = actor?.getFlag?.(SYS, "lengCharge");
  if (!ch) return null;
  if (kind === "psy" && (ch.psyEpr || ch.psyPhen || ch.psyTest)) {
    await actor.unsetFlag(SYS, "lengCharge");
    return ch;
  }
  if (kind === "atk" && (ch.atkDice || ch.atkPen || ch.atkHit)) {
    await actor.unsetFlag(SYS, "lengCharge");
    return ch;
  }
  return null;
}

/** Прочитать заряд без снятия (для превью и диалога атаки/психосилы). */
export function peekLoyalEngineCharge(actor) {
  return actor?.getFlag?.(SYS, "lengCharge") || null;
}

export async function spendEngine(actor, i) {
  const e = engineOf(actor); const s = e?.spends?.[i]; if (!s) return;
  const cost = Number(s.cost) || 1;
  const v = engineValue(actor);
  if (v < cost) return ui.notifications.warn(`${e.label}: нужно ${cost}, есть ${v}.`);
  await setEngineValue(actor, v - cost);
  const fx = inferSpendFx(s);
  const extra = [], rolls = [];

  if (fx.clearFatigue) {
    const f = Number(actor.system.fatigue?.value) || 0;
    if (f > 0) {
      await actor.update({ "system.fatigue.value": Math.max(0, f - fx.clearFatigue) });
      extra.push(`Усталость: <b>${f} → ${Math.max(0, f - fx.clearFatigue)}</b>.`);
    }
  }
  if (fx.healDice) {
    const r = await new Roll(fx.healDice).evaluate(); rolls.push(r);
    const w = Number(actor.system.wounds?.value) || 0, wm = Number(actor.system.wounds?.max) || w;
    const nw = Math.min(wm, w + r.total);
    if (nw > w) await actor.update({ "system.wounds.value": nw });
    extra.push(`Лечение (${fx.healDice}): <b>+${r.total}</b> Ран (${w} → ${nw}).`);
  }
  if (fx.psyEpr || fx.psyPhen || fx.psyTest || fx.atkDice || fx.atkPen || fx.atkHit) {
    await actor.setFlag(SYS, "lengCharge", { ...fx, name: s.name });
    const parts = [];
    if (fx.psyEpr) parts.push(`+${fx.psyEpr} эPR`);
    if (fx.psyPhen) parts.push(`${fx.psyPhen} Феномены`);
    if (fx.psyTest) parts.push(`+${fx.psyTest} психотест`);
    if (fx.atkHit) parts.push(`+${fx.atkHit} попадание`);
    if (fx.atkDice) parts.push(`+${fx.atkDice}d10 урон`);
    if (fx.atkPen) parts.push(`+${fx.atkPen} Pen`);
    extra.push(`Заряд готов на следующий бросок: <b>${parts.join(", ")}</b>.`);
  }

  await ChatMessage.create(applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor }), rolls,
    sound: rolls.length ? CONFIG.sounds.dice : undefined,
    content: `<div class="wh-roll-result wh-leng-card"><div class="roll-header">${gi(e.icon)} ${esc(s.name)}</div>
      <div class="roll-threshold">${s.text}.</div>
      ${extra.map(l => `<div class="roll-outcome">${l}</div>`).join("")}
      <div class="roll-threshold" style="opacity:.75">${e.trait}: −${cost} ${e.label} (осталось ${v - cost} / ${engineMax(actor)}).</div></div>`
  }, chatMode()));
}

export function wireEngine(html, actor) {
  const root = html?.[0] ?? html; if (!root?.querySelector) return;
  const card = root.querySelector(".leng-card"); if (!card) return;
  const on = (sel, fn) => card.querySelectorAll(sel).forEach(el => el.addEventListener("click", ev => { ev.preventDefault(); if (!el.disabled) fn(el.dataset); }));
  on("[data-leng-pip]", d => { const n = Number(d.lengPip); setEngineValue(actor, engineValue(actor) === n ? n - 1 : n); });
  on('[data-leng="gain"]', () => setEngineValue(actor, engineValue(actor) + 1));
  on('[data-leng="reset"]', () => { const e = engineOf(actor); setEngineValue(actor, e?.reset === "earn" ? 0 : engineMax(actor)); });
  on("[data-leng-spend]", d => spendEngine(actor, Number(d.lengSpend)));
}

/** Начало боя: двигатели combat → максимум, earn → 0; ход Сигиллита → +бPR Рун (активный ГМ). */
export function registerLoyalEngines() {
  Hooks.on("updateCombat", async (combat, diff) => {
    if (!game.user.isGM || game.users.activeGM?.id !== game.user.id) return;
    if (diff.round === 1 && (combat.previous?.round ?? 0) < 1) {
      for (const c of combat.combatants) {
        const a = c.actor, e = engineOf(a);
        if (!e || !["combat", "earn"].includes(e.reset)) continue;
        await setEngineValue(a, e.reset === "earn" ? 0 : engineMax(a));
      }
    }
    if (diff.turn !== undefined || diff.round !== undefined) {
      const a = combat.combatant?.actor;
      if (a && hasElite(a, /сигиллит/i)) {
        const pr = Math.max(1, Number(a.system?.psyker?.rating) || 0);
        await setEngineValue(a, engineValue(a) + pr);
      }
    }
  });
}
