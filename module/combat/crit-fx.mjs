import { bloodPenalty, bloodGain } from "../helpers/elite-blood.mjs";
import { hasChaosRule } from "../elite/chaos-rules.mjs";
// module/combat/crit-fx.mjs
// ─────────────────────────────────────────────────────────────────────────────
//  Последствия Критического эффекта (DoomBC, стр. 44-48) — не только текстом.
//  Текст таблицы разбирается на действия:
//   • безусловные («получает 2 Усталости», «Оглушена на 1d5 Раундов», «сбита
//     с ног», «Кровотечение», «Загорается», смерть) — применяются сразу;
//   • условные («должна пройти тест на T+0, или …») — тест бросается за цель,
//     при провале применяется то, что идёт после «или».
//  Чего машина не поймёт (урон характеристикам, потеря конечности, отброс) —
//  остаётся в тексте крита для ГМа. Отключается настройкой мира.
// ─────────────────────────────────────────────────────────────────────────────
import { evalTest, testOpts } from "../helpers/test.mjs";
import { addFatigue } from "./fatigue.mjs";
import { evaluateFatiguePenalty } from "../helpers/fatigue.mjs";

const SETTING = "critAutoApply";
const CHAR = {
  T: "t", "Т": "t",
  A: "ag", "А": "ag",
  W: "wp",
  S: "s", "С": "s",
  P: "per", "Р": "per",
  I: "int", "І": "int",
  F: "fel",
  WS: "ws", BS: "bs"
};
const DICE = String.raw`(\d+d\d+|\d+)`;

const LETHAL_CRIT_RE = /умира|умереть|убива|погиба|мертв|мёртв|не способна пережить|не удается пережить|уходит жизнь|смерт|труп(?!н)|прекращает сво[её] существование|Голова цели взрывается|разрывает цель в|превращает цель в кровавое|мгновенн/i;
const LETHAL_EXCLUDE_RE = /рискуя умереть|от умирающего|не\s+(?:погиба|умира|убива)/i;

/** Единая проверка смертельности текста Критического эффекта (разделяется с damage.mjs). */
export function isLethalCritEffect(text) {
  const s = String(text || "");
  if (!s) return false;
  const clauses = s.split(/(?<=[.!?])\s+|\n+/);
  return clauses.some(c => LETHAL_CRIT_RE.test(c) && !LETHAL_EXCLUDE_RE.test(c));
}

/** Действия одного куска текста (без условий). */
function effectsIn(text) {
  const ops = [];
  const t = text;
  // Касается других существ («Любой в радиусе…», «персонаж … должен») — не цели.
  if (/Любой|персонаж равного|существа должны/i.test(t)) return ops;
  let m;
  if (!/за каждый/.test(t) && (m = t.match(new RegExp(`${DICE}\\s+(?:уров(?:ень|н\\S*)\\s+)?Усталост`)))) ops.push({ op: "fatigue", n: m[1] });
  if ((m = t.match(new RegExp(`Оглуш\\S*\\s+(?:ее\\s+|её\\s+|цель\\s+)?на\\s+${DICE}\\s+[Рр]аунд`)))) ops.push({ op: "stun", n: m[1] });
  else if (/Оглуша\S*\s+на 1 Раунд|Оглушает на 1 Раунд/.test(t)) ops.push({ op: "stun", n: "1" });
  if ((m = t.match(new RegExp(`[Оо]слеп\\S*\\s+(?:ее\\s+|её\\s+|цель\\s+)?на\\s+${DICE}\\s+[Рр]аунд`)))) ops.push({ op: "blind", n: m[1] });
  else if (/[Оо]слеп\S*\s+(?:ее\s+|её\s+|цель\s+)?на\s+Провалы\s+[Рр]аунд/.test(t)) ops.push({ op: "blind", n: "dop" });
  else if ((m = t.match(new RegExp(`[Оо]слеп\\S*\\s+(?:ее\\s+|её\\s+|цель\\s+)?на\\s+${DICE}\\s+час`)))) ops.push({ op: "blind", n: "hours", raw: m[1] });
  else if (/перманентно\s+[Оо]слеп/i.test(t)) ops.push({ op: "blind", n: "perm" });
  if (/с ног|на землю|упасть|валит с ног/i.test(t) && !/То, что было|падает на землю в \d|валится на землю.*умира|умира/i.test(t)) ops.push({ op: "prone" });
  if (/Кровотечени/.test(t)) ops.push({ op: "bleed" });
  if ((m = t.match(/(\d+)\s+Обескровливани/))) ops.push({ op: "haem", n: m[1] });
  if (/Загор/.test(t)) ops.push({ op: "burn" });
  if (/потерять сознание|теряет сознание|потеряет сознание/.test(t)) ops.push({ op: "ko" });
  if (isLethalCritEffect(t)) ops.push({ op: "dead" });
  return ops;
}

/**
 * Разбор текста крита: [{ test: null | {char, mod}, ops: [...] }].
 * Предложение режется на «до первого теста» и «тест X±N, или …».
 */
export function parseCritical(text) {
  const out = [];
  const plain = String(text || "").replace(/<[^>]+>/g, " ");
  for (const sentence of plain.split(/(?<=\.)\s+/)) {
    const trimmed = sentence.trim();
    if (/^(?:Если цель не носит|Если у цели|На\s+\d+\+\s+Провал|В\s+начале\s+каждого|Каждый\s+Ход|При\s+провале|На\s+\d+d?\d*\s+Раунд\S*\s+каждый\s+раз)/i.test(trimmed)) continue;
    const parts = sentence.split(/(?:должна пройти тест на|должна пройти тест|если не пройд[её]т тест на|не пройдет тест на)\s*/);
    const head = effectsIn(parts[0]);
    if (head.length) out.push({ test: null, ops: head });
    for (const seg of parts.slice(1)) {
      const tm = seg.match(/^([A-ZА-ЯІ]{1,2})\s*([+−-])\s*(\d+)/);
      if (!tm) continue;
      const mod = (tm[2] === "+" ? 1 : -1) * Number(tm[3]);
      const rest = seg.slice(tm[0].length).replace(/^[^,]*?,?\s*(?:или\s+)?/, "");
      const ops = effectsIn(rest);
      if (ops.length) out.push({ test: { char: CHAR[tm[1]] || "t", label: tm[1], mod }, ops });
    }
  }
  return out;
}

async function rollN(n) {
  if (/d/.test(String(n))) { const r = await new Roll(String(n)).evaluate(); return { v: r.total, roll: r }; }
  return { v: Number(n) || 0, roll: null };
}

const OP_LABEL = { fatigue: "Усталость", stun: "Оглушение", blind: "Ослепление", prone: "Сбит с ног", bleed: "Кровотечение",
  haem: "Обескровливание", burn: "Горит", ko: "Без сознания", dead: "Смерть" };

/** Применить действия; вернуть строки для карточки. */
async function applyOps(actor, ops, rolls, { deg = 1 } = {}) {
  const lines = [], upd = {};
  const c = actor.system.conditions || {};
  for (const o of ops) {
    switch (o.op) {
      case "fatigue": {
        const r = await rollN(o.n); if (r.roll) rolls.push(r.roll);
        const f = await addFatigue(actor, r.v);
        lines.push(`+${r.v} Усталости (${f.val}${f.ko ? " — без сознания" : ""})`);
        break;
      }
      case "stun": {
        const r = await rollN(o.n); if (r.roll) rolls.push(r.roll);
        upd["system.conditions.stunned"] = true;
        upd["system.conditions.stunnedRounds"] = Math.max(Number(c.stunnedRounds) || 0, upd["system.conditions.stunnedRounds"] || 0, r.v);
        lines.push(`Оглушён на ${r.v} р.`);
        break;
      }
      case "blind": {
        upd["system.conditions.blinded"] = true;
        if (o.n === "perm") {
          upd["system.conditions.blindedRounds"] = 0;
          lines.push("перманентно Ослеплён");
        } else if (o.n === "hours") {
          const r = await rollN(o.raw || "1"); if (r.roll) rolls.push(r.roll);
          upd["system.conditions.blindedRounds"] = 0;
          lines.push(`Ослеплён на ${r.v} ч.`);
        } else if (o.n === "dop") {
          const v = Math.max(1, Number(deg) || 1);
          upd["system.conditions.blindedRounds"] = Math.max(Number(c.blindedRounds) || 0, upd["system.conditions.blindedRounds"] || 0, v);
          lines.push(`Ослеплён на ${v} р. (по Провалам)`);
        } else {
          const r = await rollN(o.n); if (r.roll) rolls.push(r.roll);
          upd["system.conditions.blindedRounds"] = Math.max(Number(c.blindedRounds) || 0, upd["system.conditions.blindedRounds"] || 0, r.v);
          lines.push(`Ослеплён на ${r.v} р.`);
        }
        break;
      }
      case "prone":
        if (hasChaosRule(actor, "ordinator")) lines.push("Ординатор остался на ногах");
        else { upd["system.conditions.prone"] = true; lines.push("сбит с ног"); }
        break;
      case "bleed": upd["system.conditions.bleeding"] = true; lines.push("Кровотечение"); break;
      case "haem":
        upd["system.conditions.haemorrhaging"] = true;
        upd["system.conditions.haemorrhagingLevel"] = bloodGain(actor.system, upd["system.conditions.haemorrhagingLevel"] ?? (Number(c.haemorrhagingLevel) || 0), Number(o.n) || 1);
        lines.push(`+${(Number(o.n) || 1) * (actor.system.bloodyHands ? 2 : 1)} Обескровливания`);
        break;
      case "burn": upd["system.conditions.burning"] = true; lines.push("загорается"); break;
      case "ko": upd["system.conditions.unconscious"] = true; lines.push("теряет сознание"); break;
      case "dead": lines.push(`<b>смерть</b>`); upd._dead = true; break;
    }
  }
  const dead = upd._dead; delete upd._dead;
  if (Object.keys(upd).length) await actor.update(upd);
  if (dead) await markDead(actor);
  return lines;
}

/** Отметить смерть: значок «Мёртв» поверх токена и участник боя побеждён. */
export async function markDead(actor) {
  if (!actor.effects.some(e => e.statuses?.has("dead"))) await actor.toggleStatusEffect("dead", { active: true, overlay: true });
  if (game.user?.isGM) {
    const tokenId = actor.token?.id;
    const cs = (game.combat?.combatants ?? []).filter(c => tokenId ? c.tokenId === tokenId : (c.actorId === actor.id && c.token?.actorLink !== false));
    if (cs.length) await game.combat.updateEmbeddedDocuments("Combatant", cs.map(c => ({ _id: c.id, defeated: true })));
  }
}

/**
 * Применить последствия крита к актору. Возвращает HTML-блок для карточки
 * урона, броски (для «Показать кубы») и флаги смертельности:
 *  • died           — смерть реально применена (markDead вызван)
 *  • savedFromDeath — условный спасбросок от смерти (напр. T+0) пройден успешно
 *  • pendingDeath   — смертельный исход наступил (безусловно или провал спасброска), но отложен через opts.noDeath (Сус-ан / Насмешка)
 *  • sawDeadOp      — в разобранном плане был хотя бы один смертельный шаг
 *  • autoApplied    — авто-применение критов включено и текст обработан
 */
export async function applyCriticalEffects(actor, critText, opts = {}) {
  const empty = {
    html: "", rolls: [],
    died: false, savedFromDeath: false, pendingDeath: false, sawDeadOp: false, autoApplied: false
  };
  let critAutoOn = false;
  try { critAutoOn = Boolean(globalThis.game?.settings?.get("warhammer-dbc", SETTING)); } catch { critAutoOn = false; }
  if (!critText || !critAutoOn) return empty;
  const plan = parseCritical(critText);
  if (!plan.length) return { ...empty, autoApplied: true };

  const rolls = [], rows = [];
  let died = false;
  let savedFromDeath = false;
  let pendingDeath = false;
  let sawDeadOp = false;

  for (const step of plan) {
    const stepHasDead = step.ops.some(o => o.op === "dead");
    if (stepHasDead) sawDeadOp = true;

    if (!step.test) {
      const nonDeadOps = opts.noDeath ? step.ops.filter(o => o.op !== "dead") : step.ops;
      if (stepHasDead && opts.noDeath) pendingDeath = true;
      if (!nonDeadOps.length) continue;
      const lines = await applyOps(actor, nonDeadOps, rolls);
      if (stepHasDead && !opts.noDeath) died = true;
      if (lines.length) rows.push(`<li>${lines.join(", ")}</li>`);
      continue;
    }

    // Условный спасбросок (напр. T+0, или смерть): бросаем ВСЕГДА, даже при opts.noDeath,
    // чтобы Астартес с Сус-ан Мембраной сначала проходили спасбросок T+0, а не умирали/не тратили Сус-ан при успехе.
    const opsForDisplay = step.ops;
    if (!opsForDisplay.length) continue;

    const { char, label, mod } = step.test;
    const base = Number(actor.system.characteristics?.[char]?.total) || 0;
    const fatPen = evaluateFatiguePenalty(actor, char).penalty;
    const haemPen = (char === "t" && actor.system.conditions?.haemorrhaging) ? bloodPenalty(actor.system) : 0;
    const thr = base + mod + fatPen + haemPen;
    const r = await new Roll("1d100").evaluate(); rolls.push(r);
    const res = evalTest(r.total, thr, testOpts(actor, char));
    if (res.success) {
      if (stepHasDead) savedFromDeath = true;
      rows.push(`<li>Тест ${label}${mod >= 0 ? "+" : "−"}${Math.abs(mod)} (${thr}): ${r.total} — <span class="roll-success">устоял</span> (${opsForDisplay.map(o => OP_LABEL[o.op]).join(", ")} — нет)</li>`);
    } else {
      const opsToApply = opts.noDeath ? step.ops.filter(o => o.op !== "dead") : step.ops;
      const lines = opsToApply.length ? await applyOps(actor, opsToApply, rolls, { deg: res.deg }) : [];
      if (stepHasDead) {
        if (opts.noDeath) {
          pendingDeath = true;
          lines.push("<b>смерть (отложена до спец. теста)</b>");
        } else {
          died = true;
        }
      }
      rows.push(`<li>Тест ${label}${mod >= 0 ? "+" : "−"}${Math.abs(mod)} (${thr}): ${r.total} — <span class="roll-failure">провал</span> → ${lines.join(", ")}</li>`);
    }
  }

  const html = rows.length
    ? `<div class="wh-crit-fx"><div class="wh-crit-fx-head">Применено автоматически</div><ul>${rows.join("")}</ul></div>`
    : "";
  return { html, rolls, died, savedFromDeath, pendingDeath, sawDeadOp, autoApplied: true };
}

export function registerCritFx() {
  game.settings.register("warhammer-dbc", SETTING, {
    name: "Автоматические последствия критов",
    hint: "Усталость, Оглушение, Ослепление, сбивание с ног, Кровотечение, возгорание и смерть из текста Критического эффекта применяются к цели сразу; тесты «T+0, или…» бросаются за неё (DoomBC, стр. 44-48).",
    scope: "world", config: true, type: Boolean, default: true
  });
}
