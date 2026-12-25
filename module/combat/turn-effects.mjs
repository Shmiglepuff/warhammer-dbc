import { hasServitorProgram, isLobotomizedKataphron, servitorWillBonus } from "../mechanicum/servitor-passives.mjs";
import { regenerateChaosShield } from "../elite/chaos-shield.mjs";
import { bloodPenalty, bloodTurn } from "../helpers/elite-blood.mjs";
// module/combat/turn-effects.mjs
// ─────────────────────────────────────────────────────────────────────────────
//  Автоматизация состояний по ходам боя (DoomBC, стр. 42-43, 36).
//   Конец Хода персонажа:
//    • Кровотечение — d10 (−1 за уровень Обескровливания): 0 и ниже — смерть,
//      1–5 — +1 уровень Обескровливания;
//    • Горение — 1d10 E(Fl), игнорирует броню; непоглощённый урон → +1
//      Усталости, иначе тест T+0 или +1 Усталости;
//    • Оглушение / Ослепление — счётчик раундов −1, на нуле снимается;
//    • Подавление — тест W+0, при успехе снимается (+30, если по нему и
//      соратникам в 10 м не стреляли — учитывает ГМ).
//   Начало Хода:
//    • Горение — тест W+0 (Мораль), при провале паникует и теряет Ход;
//    • Оглушение / Без сознания — напоминание, что Ход пропускается.
//  Работает только у активного ГМа; отключается настройкой мира.
// ─────────────────────────────────────────────────────────────────────────────

import { evalTest, testOpts, testNotes } from "../helpers/test.mjs";
import { chatMode, applyChatMode } from "../helpers/utils.mjs";
import { applyDamageToActor } from "./damage.mjs";
import { markDead } from "./crit-fx.mjs";
import { tickVehicleFire } from "./vehicle.mjs";
import { getCommandModifiers, onCommandTurnStart } from "./command.mjs";
import { rollIcon } from "../constants/roll-icons.mjs";
import { physiology } from "../helpers/physiology.mjs";
import { resolveWave3TalentDerived } from "../constants/talent-mech-wave3.mjs";
import { computeTechUpkeepSummary } from "../helpers/tech-preview.mjs";
import { addFatigue } from "./fatigue.mjs";
export { addFatigue };
import { tickActorDrugsEndOfTurn } from "../helpers/drug-runtime.mjs";
import { tickWraithboneRegeneration } from "./weapon-fx-wave4.mjs";
import { clearOverwatch, getOverwatchState } from "./maneuver-opposed.mjs";
import { tickDaemonManifestationEndOfTurn } from "./ritual-manifestation.mjs";
import { tickActorOxygenEndOfTurn } from "./environment-hazards.mjs";
import { tickBelisarianFurnace } from "../constants/legion-curses-subraces.mjs";
import { esc } from "../helpers/html.mjs";
import { safeUuidSync } from "../helpers/actor-resolve.mjs";
import { isExpandedDiseasesEnabled } from "../helpers/houserules.mjs";
import { evaluateFatiguePenalty } from "../helpers/fatigue.mjs";
import { _hasChaosPatron } from "../data/derived/character/predicates.mjs";
import { addAblativeLayer, getAblativeLayers } from "../automation/combat/ablative-undo.mjs";
import {
  resolveStuffOfNightmares,
  resolveFrenzyStunClear,
  resolveUndyingStatus,
  resolveRegenerationTick,
  actorHasUndying,
  isUndyingExpired
} from "../automation/combat/turn-automation.mjs";
import { getSetting, postChatCard } from "../automation/core/utils.mjs";

const SETTING = "turnEffects";

/** Тест характеристики актора без диалога (Усталость, таланты и Unnatural учтены). */
async function quickTest(actor, charKey, mod = 0) {
  const total = actor.system.characteristics?.[charKey]?.total ?? 0;
  // Усталость −10 кроме T/Inf/Cor; Tireless / Mental Fortitude / Feast of Fear / Stuff of Nightmares (стр. 43, 67).
  const fat   = evaluateFatiguePenalty(actor, charKey).penalty;
  const haem  = (charKey === "t" && actor.system.conditions?.haemorrhaging)
    ? bloodPenalty(actor.system)
    : 0;
  const thr   = total + mod + fat + haem;
  const roll  = await new Roll("1d100").evaluate();
  const r     = evalTest(roll.total, thr, testOpts(actor, charKey));
  return { roll, thr, ...r };
}

// addFatigue перенесена в combat/fatigue.mjs для разрыва цикла crit-fx -> turn-effects -> damage -> crit-fx.

async function post(actor, title, lines, rolls) {
  if (!lines.length) return;
  await ChatMessage.create(applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="wh-roll-result">
      <div class="roll-header">${rollIcon("warn", "#ffb84d")}${title} — ${esc(actor.name)}</div>
      ${lines.map(l => `<div class="roll-threshold">${l}</div>`).join("")}
    </div>`,
    rolls
  }, chatMode()));
}

async function _cleanupExpiredFaithPrayerEffects(caster, ap) {
  const casterUuid = String(caster?.uuid || "").trim();
  const casterId = String(caster?.id || "").trim();
  const explicitAllies = new Set();
  const candidates = new Set();

  for (const rawUuid of (Array.isArray(ap?.allyUuids) ? ap.allyUuids : [])) {
    const u = String(rawUuid || "").trim();
    if (!u) continue;
    let doc = null;
    if (typeof globalThis.fromUuid === "function") {
      try { doc = await globalThis.fromUuid(u); } catch { doc = null; }
    }
    if (!doc) doc = safeUuidSync(u);
    const ally = doc?.actor ?? doc?.document?.actor ?? (doc?.system ? doc : null);
    if (ally && ally !== caster) {
      explicitAllies.add(ally);
      candidates.add(ally);
    }
  }

  const pushCollection = (col) => {
    if (!col) return;
    const list = Array.isArray(col) ? col : (Array.isArray(col.contents) ? col.contents : [...col]);
    for (const entry of list) {
      const a = entry?.actor ?? entry?.document?.actor ?? (entry?.system ? entry : null);
      if (a && a !== caster) candidates.add(a);
    }
  };
  pushCollection(globalThis.game?.actors);
  pushCollection(globalThis.canvas?.tokens?.placeables);
  pushCollection(globalThis.game?.combat?.combatants);

  const deleteMatchedOn = async (target, pred) => {
    const matched = [...(target?.effects || [])].filter(pred);
    if (!matched.length) return;
    const ids = matched.map(ef => ef.id).filter(Boolean);
    if (ids.length && typeof target.deleteEmbeddedDocuments === "function") {
      await target.deleteEmbeddedDocuments("ActiveEffect", ids);
    } else {
      for (const ef of matched) {
        if (typeof ef.delete === "function") await ef.delete();
      }
    }
  };

  await deleteMatchedOn(caster, ef => {
    const wh = ef?.flags?.["warhammer-dbc"];
    const fp = wh?.faithPrayer || ef?.getFlag?.("warhammer-dbc", "faithPrayer");
    if (!fp) return false;
    const cUuid = String(wh?.prayerCasterUuid || fp.casterUuid || "").trim();
    const cId = String(wh?.prayerCasterId || fp.casterId || "").trim();
    if (cUuid && casterUuid && cUuid !== casterUuid) return false;
    if (cId && casterId && cId !== casterId) return false;
    return true;
  });

  for (const ally of candidates) {
    const isTracked = explicitAllies.has(ally);
    await deleteMatchedOn(ally, ef => {
      const wh = ef?.flags?.["warhammer-dbc"];
      const fp = wh?.faithPrayer || ef?.getFlag?.("warhammer-dbc", "faithPrayer");
      if (!fp) return false;
      const efCasterUuid = String(wh?.prayerCasterUuid || fp.casterUuid || wh?.psyEffect?.casterActorUuid || "").trim();
      const efCasterId = String(wh?.prayerCasterId || fp.casterId || "").trim();
      if (casterUuid && efCasterUuid && efCasterUuid === casterUuid) return true;
      if (casterId && efCasterId && efCasterId === casterId) return true;
      if (isTracked && !efCasterUuid && !efCasterId) return true;
      return false;
    });
  }
}

/** Эффекты конца Хода. */
export async function endOfTurn(actor) {
  const c = actor.system.conditions;
  if (!c) return;
  const lines = [], rolls = [], upd = {};

  // Кровотечение (стр. 43). Орган Ларрамана / Йигори / Арлекин — d20 (стр. 486).
  // Автосангвина / Живая Кровь / Кровяной Брат Best #3 / Пустотная Кожа Best #2 — иммунитет к кровотечению.
  if (actor.system.bloodyHands) {
    // Кровавый след не включает обычный статус Кровотечения сам по себе.
    const roll = c.bleeding ? await new Roll(physiology(actor).bleedD20 ? "1d20" : "1d10").evaluate() : null;
    if (roll) rolls.push(roll);
    const level = bloodTurn(actor.system, roll?.total);
    if (level > 1 || Number(c.haemorrhagingLevel) > 0) {
      upd["system.conditions.haemorrhagingLevel"] = level;
      upd["system.conditions.haemorrhaging"] = true;
    }
    if (roll || Number(c.haemorrhagingLevel) > 1) {
      lines.push("Кровавые Руки · " + (roll ? "Кровотечение " + roll.total + " · " : "") + "Обескровливание " + level);
    }
  } else if (c.bleeding) {
    if (actor.system.implantImmuneBleeding) {
      upd["system.conditions.bleeding"] = false;
      upd["system.conditions.haemorrhaging"] = false;
      upd["system.conditions.haemorrhagingLevel"] = 0;
      lines.push(`🩸 Кровотечение: <span class="roll-success">имплантная коагуляция (Автосангвина / Живая Кровь) — Кровотечение остановлено автоматически</span>.`);
    } else {
      const lvl  = Number(c.haemorrhagingLevel) || 0;
      const die  = physiology(actor).bleedD20 ? "1d20" : "1d10";
      const roll = await new Roll(die).evaluate(); rolls.push(roll);
      const v    = roll.total - lvl;
      if (v <= 0) {
        if (resolveWave3TalentDerived(actor).letItFlow) {
          const f = await addFatigue(actor, 1);
          lines.push(`🩸 Кровотечение (Пусть Льётся): ${die.slice(1)} = ${roll.total}${lvl ? ` − ${lvl}` : ""} = <b>${v}</b> — <span class="roll-success">смерть заменена на +1 Усталости</span> (${f.val}${f.ko ? " — без сознания!" : ""}).`);
        } else {
          lines.push(`🩸 Кровотечение: ${die.slice(1)} = ${roll.total}${lvl ? ` − ${lvl}` : ""} = <b>${v}</b> — <span class="roll-failure">персонаж умирает от потери крови</span> (Чудесное Спасение / Божественная Защита — стр. 50).`);
        }
      } else if (v <= 5) {
        upd["system.conditions.haemorrhaging"] = true;
        upd["system.conditions.haemorrhagingLevel"] = lvl + 1;
        const lim = physiology(actor).astartes ? 10 : 5;
        let koNote = "";
        if (lvl + 1 > lim && !c.unconscious) {
          const koTest = await quickTest(actor, "wp");
          rolls.push(koTest.roll);
          if (!koTest.success) {
            upd["system.conditions.unconscious"] = true;
            koNote = ` Превышен лимит ${lim}: тест W (${koTest.thr}) — ${koTest.roll.total}, <span class="roll-failure">потеря сознания!</span>`;
          } else {
            koNote = ` Превышен лимит ${lim}: тест W (${koTest.thr}) — ${koTest.roll.total}, держится в сознании (повтор раз в минуту).`;
          }
        }
        lines.push(`🩸 Кровотечение: ${die.slice(1)} = ${roll.total}${lvl ? ` − ${lvl}` : ""} = ${v} → Обескровливание <b>${lvl + 1}</b> (−${lvl + 1} к тестам смерти, −${5 * (lvl + 1)} к тестам T).${koNote}`);
      } else {
        lines.push(`🩸 Кровотечение: ${die.slice(1)} = ${roll.total}${lvl ? ` − ${lvl}` : ""} = ${v} — без последствий в этот Ход.`);
      }
    }
  }

  // Внутренний Био-Монитор: электрошок в конце Хода выводит из Оглушения (не Ступора).
  const ogryn = hasServitorProgram(actor, "armed-x") || hasServitorProgram(actor, "armed-jotunn");
  if (c.stunned && (ogryn || (!c.stupor && actor.system.implantAutoClearStun))) {
    upd["system.conditions.stunned"] = false;
    upd["system.conditions.stunnedRounds"] = 0;
    lines.push(ogryn ? "Класс X · Оглушение снято в конце хода." : `⚡ Внутренний Био-Монитор: <span class="roll-success">электрошок вывел персонажа из Оглушения</span>.`);
  }

  // Счётчики раундов (0 = постоянное/без счётчика — не снимаем автоматически)
  for (const [flag, field, label] of [["stunned", "stunnedRounds", "Оглушение"], ["blinded", "blindedRounds", "Ослепление"]]) {
    if (!c[flag] || upd[`system.conditions.${flag}`] === false) continue;
    const curLeft = Number(c[field]) || 0;
    if (curLeft <= 0) continue;
    const left = curLeft - 1;
    if (left <= 0) {
      upd[`system.conditions.${flag}`] = false;
      upd[`system.conditions.${field}`] = 0;
      lines.push(`${label} прошло.`);
    } else {
      upd[`system.conditions.${field}`] = left;
      lines.push(`${label}: осталось раундов — <b>${left}</b>.`);
    }
  }
  if (Object.keys(upd).length) await actor.update(upd);

  // Древнее Мастерство. За отрицательный тPR платим в конце хода владельца.
  if (actor.system.psyker?.negativeSustain) {
    if (actor.system.wounds?.value > 0) {
      await applyDamageToActor(actor, {
        rawDamage: 1, penetration: 0, damageType: "energy", hitLocation: "Торс",
        weaponName: "Древнее Мастерство", unsoakable: true, ignoreShield: true, rearAttack: false
      });
    }
    if (actor.system.wounds?.value <= 0) {
      const dropped = [...actor.items]
        .filter(p => p.type === "psychicPower" && p.system?.isSustained)
        .map(p => ({ _id: p.id, "system.isSustained": false, "system.cycleFree": false }));
      if (dropped.length) {
        await actor.updateEmbeddedDocuments("Item", dropped);
        lines.push(`Древнее Мастерство: Раны исчерпаны. Развеяно психосил — ${dropped.length}.`);
      }
    }
  }

  // Горение (стр. 43): урон игнорирует броню (учитывает особую формулу Flame, напр. 2d10)
  if (c.burning && !actor.system.chaosFireproof) {
    const rawBurnF = String(actor.getFlag?.("warhammer-dbc", "burningFormula") || "").trim();
    const burnFormula = /^\d{1,2}d\d{1,2}(?:\s*[+-]\s*\d{1,3})?$/i.test(rawBurnF) ? rawBurnF : "1d10";
    const roll = await new Roll(burnFormula).evaluate(); rolls.push(roll);
    const tb   = actor.system.absorption?.toughnessBonus ?? actor.system.characteristics?.t?.bonus ?? 0;
    const dmgRes = await applyDamageToActor(actor, {
      rawDamage: roll.total, penetration: 999, damageType: "energy", hitLocation: "Торс",
      attackerName: "Огонь", weaponName: "Горение", ignoreShield: true, ignoreArmor: !actor.system?.chaosWarpPlate, rearAttack: false, subtype: "Fl"
    });
    const net = dmgRes?.netDamage ?? Math.max(0, roll.total - tb);
    if (actor.type === "horde") {
      lines.push(`🔥 Горение (Орда): ${roll.total} E(Fl) без брони.`);
    } else if (hasServitorProgram(actor, "armed-incendio")) {
      lines.push(`🔥 Горение: ${roll.total} E(Fl) без брони → непоглощено ${net}. Инсендио не получает Усталость от Горения.`);
    } else if (net > 0) {
      const f = await addFatigue(actor, 1);
      lines.push(`🔥 Горение: ${roll.total} E(Fl) без брони → непоглощено ${net}, +1 Усталости (${f.val}${f.ko ? " — без сознания!" : ""}).`);
    } else {
      const t = await quickTest(actor, "t"); rolls.push(t.roll);
      if (!t.success) {
        const f = await addFatigue(actor, 1);
        lines.push(`🔥 Горение: урон поглощён, тест T (${t.thr}) — бросок ${t.roll.total}, провал → +1 Усталости (${f.val}${f.ko ? " — без сознания!" : ""}).`);
      } else lines.push(`🔥 Горение: урон поглощён, тест T (${t.thr}) — бросок ${t.roll.total}, выдержал жар.`);
    }
    lines.push(`Потушить себя — полудействие, тест A−20; союзник в контакте — полудействие, A+0.`);
  }

  // Книга Трона, гл. VI: авто-отсчёт активной Молитвы Воодушевления и «Духа Мученика» в конце хода.
  const ap = actor.getFlag?.("warhammer-dbc", "activePrayer");
  if (ap?.id && Number(ap.rounds) > 0) {
    const left = Number(ap.rounds) - 1;
    const pName = esc(actor.items?.get(ap.id)?.name || "Молитва");
    if (left <= 0) {
      await actor.unsetFlag("warhammer-dbc", "activePrayer");
      await _cleanupExpiredFaithPrayerEffects(actor, ap);
      lines.push(`Молитва «${pName}» завершилась.`);
    } else {
      await actor.setFlag("warhammer-dbc", "activePrayer", { ...ap, rounds: left });
      lines.push(`Молитва «${pName}»: осталось раундов — <b>${left}</b>.`);
    }
  }
  const martyrAEs = [...(actor.effects || [])].filter(ef => {
    const fm = ef?.getFlag?.("warhammer-dbc", "faithMiracle") ?? ef?.flags?.["warhammer-dbc"]?.faithMiracle;
    return !ef?.disabled && Boolean(fm?.spiritOfMartyr);
  });
  for (const mEf of martyrAEs) {
    const fm = mEf.getFlag?.("warhammer-dbc", "faithMiracle") ?? mEf.flags?.["warhammer-dbc"]?.faithMiracle ?? {};
    const curR = Number(fm.roundsLeft ?? mEf.duration?.rounds ?? 0);
    if (curR <= 0) continue;
    const nextR = curR - 1;
    if (nextR <= 0) {
      if (typeof mEf.delete === "function") await mEf.delete();
      else if (mEf.id && typeof actor.deleteEmbeddedDocuments === "function") await actor.deleteEmbeddedDocuments("ActiveEffect", [mEf.id]);
      const fatGain = Math.max(1, Number(fm.fatigueOnEnd) || 3);
      const f = await addFatigue(actor, fatGain);
      if (typeof actor.setFlag === "function") await actor.setFlag("warhammer-dbc", "martyrFatigueLock", true);
      else { actor.flags ??= {}; actor.flags["warhammer-dbc"] ??= {}; actor.flags["warhammer-dbc"].martyrFatigueLock = true; }
      lines.push(`✨ <b>Дух Мученика</b> истёк: +${fatGain} Усталости (${f.val}${f.ko ? " — без сознания!" : ""}; не игнорируется Чудесами до конца сцены).`);
    } else {
      const nextFm = { ...fm, roundsLeft: nextR };
      if (typeof mEf.setFlag === "function") await mEf.setFlag("warhammer-dbc", "faithMiracle", nextFm);
      else if (typeof mEf.update === "function") await mEf.update({ "flags.warhammer-dbc.faithMiracle": nextFm });
      else { mEf.flags ??= {}; mEf.flags["warhammer-dbc"] ??= {}; mEf.flags["warhammer-dbc"].faithMiracle = nextFm; }
      lines.push(`✨ <b>Дух Мученика</b>: осталось раундов — <b>${nextR}</b>.`);
    }
  }

  // Активные препараты: регенерация ран/раунд, Гемогенезис (−1 Обескровливание),
  // обратный отсчёт длительности и автоматический запуск пост-эффекта на 0.
  const drugTick = await tickActorDrugsEndOfTurn(actor);
  if (drugTick.lines.length) lines.push(...drugTick.lines);
  if (drugTick.rolls.length) rolls.push(...drugTick.rolls);

  // Регенерация Психокости (Wraithbone Regeneration): восстановление аблативных ран / повреждённых AP брони.
  const wbTick = await tickWraithboneRegeneration(actor, { round: globalThis.game?.combat?.round ?? 0 });
  if (wbTick?.lines?.length) lines.push(...wbTick.lines);

  // Таймер Проявления призванного Демона (Ритуалы): авто-отсчёт раундов в конце хода.
  const dmTick = await tickDaemonManifestationEndOfTurn(actor);
  if (dmTick?.lines?.length) lines.push(...dmTick.lines);

  // Кислород / Удушье (Sealed/Void) и затухание Горнила Велизария (Примарис).
  const oxTick = await tickActorOxygenEndOfTurn(actor);
  if (oxTick?.lines?.length) lines.push(...oxTick.lines);
  if (oxTick?.rolls?.length) rolls.push(...oxTick.rolls);
  const belTick = await tickBelisarianFurnace(actor);
  if (belTick?.note) lines.push(belTick.note);

  // Подавление (стр. 36)
  if (c.pinned) {
    // Книга Трона Revised (гл. I, VI, стр. 190–191): Мученичество (+10); Псалом Непоколебимых (+20),
    // Только Смерть Освобождает от Долга (+10); бонус Молитвы к Морали/Подавлению НЕ складывается с Укреплением Морали (берётся лучший).
    const martyr = await import("../loyalists/fate.mjs").then(m => m.martyrBonus(actor)).catch(() => 0);
    const apName = (ap?.id && Number(ap.rounds) > 0) ? String(actor.items?.get(ap.id)?.name || "") : "";
    const prBonus = /Псалом Непоколебимых/i.test(apName) ? 20
      : (/Только Смерть Освобождает|Гимн Крестового/i.test(apName) ? 10 : 0);
    // Командование (стр. 51–52): Укрепление Морали, Блистательное Присутствие, W Командира (#3), В Самое Пекло.
    const cmdM = getCommandModifiers(actor, { kind: "morale" });
    const myW = actor.system.characteristics?.wp?.total ?? 0;
    const cmdWDelta = (cmdM.presence.willpower && cmdM.presence.commanderW > myW) ? (cmdM.presence.commanderW - myW) : 0;
    const bestMorale = Math.max(prBonus, cmdM.moraleBonus);
    const servoBonus = servitorWillBonus(actor);
    const cmdBonus = bestMorale + cmdWDelta + servoBonus;
    if (isLobotomizedKataphron(actor)) {
      await actor.update({ "system.conditions.pinned": false });
      lines.push("Полная лоботомия Катафрона · Подавление снято.");
    } else if (cmdM.moraleAutoPass) {
      await actor.update({ "system.conditions.pinned": false });
      lines.push(`📌 Подавление: <span class="roll-success">авто-успех (В Самое Пекло) — Подавление снято</span>.`);
    } else {
      if (servoBonus) lines.push("Профильный Боец под командованием техножреца · +20 против Подавления.");
      const t = await quickTest(actor, "wp", martyr + cmdBonus); rolls.push(t.roll);
      if (t.success) {
        await actor.update({ "system.conditions.pinned": false });
        lines.push(`📌 Подавление: тест W (${t.thr}${bestMorale ? `, Молитва/Команд. +${bestMorale}` : ""}) — ${t.roll.total}, <span class="roll-success">преодолено</span>.`);
      } else {
        lines.push(`📌 Подавление: тест W (${t.thr}${bestMorale ? `, Молитва/Команд. +${bestMorale}` : ""}) — ${t.roll.total}, провал.${cmdM.moraleReroll ? " (Есть переброс Морали от Командования!)" : ""} Если по нему и соратникам в 10 м с прошлого Хода не стреляли, ГМ может пересчитать с +30 (порог ${t.thr + 30}).`);
      }
    }
  }

  await post(actor, "Конец Хода", lines, rolls);
}

/** Эффекты начала Хода. */
export async function startOfTurn(actor) {
  const c = actor.system.conditions;
  if (!c) return;
  const lines = [], rolls = [];
  await regenerateChaosShield(actor, lines);
  const owState = getOverwatchState(actor);
  const curRoundNow = Number(globalThis.game?.combat?.round ?? 0);
  if (owState?.active && (!owState.round || curRoundNow > Number(owState.round))) {
    await clearOverwatch(actor);
    lines.push("👁️ Дозор (Overwatch) завершился в начале нового Хода.");
  }
  if (c.unconscious) lines.push(`😵 Без сознания — Ход пропускается (Беспомощен).`);
  else if (c.stunned) lines.push(`💫 Оглушён — не может совершать Действия и Реакции в этот Ход.`);
  else if (c.stupor) lines.push(`😶 Ступор — не может совершать Действия и Реакции до выхода из ступора.`);
  if (c.helpless && !c.unconscious) lines.push(`⛓️ Беспомощен — рукопашные атаки и выстрелы в упор попадают автоматически (×2 урона).`);
  // Поддерживаемые психосилы: напоминание о требуемых действиях поддержания
  if (!c.unconscious) {
    const sustainedPsy = [...(actor.items || [])].filter(it => it.type === "psychicPower" && it.system?.isSustained);
    if (sustainedPsy.length) {
      const actLabels = { half: "Полудействие", full: "Полное действие", reaction: "Реакция", free: "Свободное" };
      const list = sustainedPsy.map(p => {
        const sa = p.system?.sustainAction || "free";
        const tag = sa !== "free" ? ` (${actLabels[sa] || sa})` : "";
        return `${esc(p.name.split("/")[0].trim())}${tag}`;
      });
      lines.push(`✨ Поддерживаемые психосилы: <b>${list.join(", ")}</b>.`);
    }
  }
  // Затянуть Кровотечение: авто-стоп (Автосангвина / Живая Кровь) или тест T+0 (Орган Ларрамана, Йигори, Нага, Сслит).
  if (c.bleeding && !c.unconscious) {
    if (actor.system.implantImmuneBleeding) {
      await actor.update({ "system.conditions.bleeding": false });
      lines.push(`🩸 Кровотечение: <span class="roll-success">имплантная коагуляция — кровь мгновенно свернулась, Кровотечение снято</span>.`);
    } else if (physiology(actor).bleedStop) {
      const letItFlowNote = resolveWave3TalentDerived(actor).letItFlow ? " <i>(Пусть Льётся: может осознанно не затягивать Кровотечение)</i>" : "";
      const t = await quickTest(actor, "t"); rolls.push(t.roll);
      if (t.success) await actor.update({ "system.conditions.bleeding": false });
      lines.push(t.success
        ? `🩸 Кровотечение: тест T (${t.thr}) — ${t.roll.total}, <span class="roll-success">кровь свернулась</span>, Кровотечение снято.${letItFlowNote}`
        : `🩸 Кровотечение: тест T (${t.thr}) — ${t.roll.total}, не удалось затянуть.${letItFlowNote}`);
    }
  }
  if (c.burning && !actor.system.chaosFireproof && !c.unconscious) {
    if (actor.system.implantImmuneBurnPanic) {
      lines.push(`🔥 Горит: <span class="roll-success">Болеограждение — авто-успех против паники от Горения</span>.`);
    } else {
      const t = await quickTest(actor, "wp"); rolls.push(t.roll);
      lines.push(t.success
        ? `🔥 Горит: тест Морали W (${t.thr}) — ${t.roll.total}, держит себя в руках.`
        : `🔥 Горит: тест Морали W (${t.thr}) — ${t.roll.total}, <span class="roll-failure">паника — проводит Ход, вопя и катаясь</span>.`);
    }
  }
  if (c.pinned && !c.unconscious) lines.push(`📌 Подавлен: в укрытии — только одно ОД и −20 BS; вне укрытия — все действия на поиск укрытия.`);

  // Техножрец / Техночудеса (стр. 367–368): в начале Хода регенерация Когниции (½I.b ▲ до макс.)
  // минус цена поддерживаемых Процессов, Славословий и среды Ноосферы (Пустоши / Ксеноосфера),
  // сброс активного Ноосферного Сканирования и списание Энергии на энергоёмкие Процессы.
  const hasActiveTechPowers = [...(actor.items || [])].some(it => it.type === "techPower" && (it.system?.sustained || it.system?.compiled));
  if ((actor.system.isTechpriest || hasActiveTechPowers) && !c.unconscious) {
    const summary = computeTechUpkeepSummary(actor);
    const techUpd = {};
    if (actor.system.noosphere?.scannedRound) {
      techUpd["system.noosphere.scannedRound"] = false;
    }
    if (actor.system.isTechpriest) {
      const cog = actor.system.cognition || { value: 0, max: 0, regen: 0 };
      const rawRegen = cog.regen;
      const regen = (rawRegen !== undefined && rawRegen !== null && rawRegen !== "" && Number.isFinite(Number(rawRegen)))
        ? Math.max(0, Number(rawRegen))
        : Math.ceil((actor.system.characteristics?.int?.bonus ?? 0) / 2);
      const upkeep = summary.cogTotal;
      const curCog = Number(cog.value) || 0;
      const maxCog = Number(cog.max) || 0;
      const afterRegen = maxCog > 0 ? Math.min(maxCog, curCog + regen) : (curCog + regen);
      const nextCog = Math.max(0, afterRegen - upkeep);
      const cogDeficit = afterRegen < upkeep ? ` <span class="roll-failure">(нехватка Когниции — отключите лишние Процессы!)</span>` : "";
      if (nextCog !== curCog || upkeep > 0) {
        techUpd["system.cognition.value"] = nextCog;
        const cogNames = summary.items
          .filter(it => it.cog > 0 || it.half)
          .map(it => {
            const short = esc(it.name.split("/")[0].trim());
            if (it.kind === "slavoslovie") return `${short} (Славосл.)`;
            if (it.kind === "noosphere") return `Ноосфера: ${short}`;
            return it.half && !it.cog ? `${short} (½)` : short;
          });
        lines.push(`⚙️ Когниция: ${curCog} + ${regen} (реген → ${afterRegen})${upkeep ? ` − ${upkeep} (${cogNames.join(", ")})` : ""} → <b>${nextCog}${maxCog > 0 ? `/${maxCog}` : ""}</b>.${cogDeficit}`);
      }
    }
    if (summary.energyTotal > 0 && actor.system.energy) {
      const curEn = Number(actor.system.energy.value) || 0;
      const maxEn = Number(actor.system.energy.maxTotal ?? actor.system.energy.max) || 0;
      const nextEn = Math.max(0, curEn - summary.energyTotal);
      techUpd["system.energy.value"] = nextEn;
      const enNames = summary.items
        .filter(it => it.energy > 0)
        .map(it => `${esc(it.name.split("/")[0].trim())} (${it.energy}⚡)`);
      const deficit = curEn < summary.energyTotal ? ` <span class="roll-failure">(нехватка энергии — можно оплатить Усталостью!)</span>` : "";
      lines.push(`⚡ Энергия (Процессы): ${curEn} − ${summary.energyTotal} (${enNames.join(", ")}) → <b>${nextEn}${maxEn > 0 ? `/${maxEn}` : ""}</b>.${deficit}`);
    }
    if (Object.keys(techUpd).length) {
      await actor.update(techUpd);
    }
  }
  // Тик таймеров взломанных/отключённых предметов (Нумерика Проклятье / Восстание Техзорцизма).
  const hackedTimers = [...(actor.items || [])].filter(it => it.system?.cyber?.hacked?.active && Number(it.system.cyber.hacked.roundsLeft) > 0);
  if (hackedTimers.length) {
    const itemUpds = [];
    for (const it of hackedTimers) {
      const left = Math.max(0, (Number(it.system.cyber.hacked.roundsLeft) || 0) - 1);
      if (left <= 0) {
        itemUpds.push({
          _id: it.id,
          "system.cyber.hacked": { active: false, mode: "", by: "", dos: 0, roundsLeft: 0 }
        });
        lines.push(`🔌 <b>${esc(it.name)}</b>: блокировка/изоляция снята, предмет снова работает.`);
      } else {
        itemUpds.push({ _id: it.id, "system.cyber.hacked.roundsLeft": left });
        lines.push(`⛔ <b>${esc(it.name)}</b>: отключён/изолирован (осталось <b>${left}</b> раунд.).`);
      }
    }
    if (itemUpds.length) await actor.updateEmbeddedDocuments("Item", itemUpds);
  }
  // Хоумрул «Расширенные Болезни»: тики и напоминания в начале Хода.
  if (isExpandedDiseasesEnabled()) {
    const activeDiseases = [...(actor.items || [])].filter(it => it.type === "disease" && it.system?.active === true);
    if (activeDiseases.length) {
      const isNurgle = _hasChaosPatron(actor, "nurgle");
      for (const dis of activeDiseases) {
        const nm = String(dis.name || "");
        const isHr = dis.system?.houserule === "expandedDiseases";
        if (!isHr && !/Бесконечное Нагноение|Стеклянная Чума|Чума Марионеток|Булькающий Рок/i.test(nm)) continue;

        if (/Бесконечное Нагноение/i.test(nm) && !isNurgle) {
          const tb = Math.max(0, Number(actor.system?.characteristics?.t?.bonus) || 0);
          const cap = Math.min(49, tb * 7);
          if (tb > 0 && cap > 0) {
            const layerId = "disease-endless-festering";
            const existing = getAblativeLayers(actor).find(l => l.id === layerId);
            const prevVal = Number(existing?.value) || 0;
            const nextVal = Math.min(cap, prevVal + tb);
            if (nextVal > prevVal) {
              await addAblativeLayer(actor, {
                id: layerId,
                label: "Бесконечное Нагноение",
                value: nextVal,
                source: "disease"
              });
              lines.push(`☣️ <b>${esc(nm)}</b>: +${nextVal - prevVal} аблативных ран (всего <b>${nextVal}/${cap}</b>).`);
            } else {
              lines.push(`☣️ <b>${esc(nm)}</b>: аблативные раны на максимуме (<b>${prevVal}/${cap}</b>).`);
            }
          }
        }
        if (/Стеклянная Чума/i.test(nm)) {
          lines.push(`☣️ <b>${esc(nm)}</b>: +2 Усталости (без потери сознания от усталости) и тест <b>T−20</b> (−10 за прошлые провалы; 2 провала — конечность стекло, 8 — статуя).`);
        }
        if (/Чума Марионеток/i.test(nm)) {
          lines.push(`☣️ <b>${esc(nm)}</b>: +1 Усталости и штраф <b>−20</b> на все тесты (раунды 1–6) / <b>−40</b> (раунды 7–12).`);
        }
        if (/Булькающий Рок/i.test(nm) && !isNurgle) {
          const basePR = Number(actor.system?.psyker?.rating) || 0;
          if (basePR >= 3) {
            lines.push(`☣️ <b>${esc(nm)}</b> (бPR ${basePR}): при манифестации психосилы — тест <b>T+10</b> или непоглощаемый X-урон = эPR.`);
          }
        }
      }
    }
  }

  // Командование (стр. 51–52): истечение активной команды командира, снятие 1-раундовой блокировки Морали, напоминания.
  try {
    const cmdLines = await onCommandTurnStart(actor);
    if (cmdLines?.length) lines.push(...cmdLines);
  } catch (e) { console.warn("Warhammer DBC | Командование startOfTurn:", e); }

  await post(actor, "Начало Хода", lines, rolls);
}

let _turnEffectsRegistered = false;

export function registerTurnEffects() {
  if (_turnEffectsRegistered) return;
  _turnEffectsRegistered = true;

  game.settings.register("warhammer-dbc", SETTING, {
    name: "Автоматизация состояний по ходам",
    hint: "Кровотечение, Горение, счётчики Оглушения/Ослепления и выход из Подавления обрабатываются автоматически в начале и конце Хода (DoomBC, стр. 36, 43).",
    scope: "world", config: true, type: Boolean, default: true
  });

  Hooks.on("combatTurnChange", async (combat, prior, current) => {
    const pr = Number(prior?.round ?? 0), cr = Number(current?.round ?? 0);
    const pt = Number(prior?.turn ?? -1), ct = Number(current?.turn ?? -1);
    const isForward = cr > pr || (cr === pr && ct > pt);
    if (!isForward) return;

    const turnFxOn = game.settings.get("warhammer-dbc", SETTING);
    const autoTurnOn = Boolean(getSetting("enableTurnAutomation", true));
    if (!turnFxOn && !autoTurnOn) return;
    if (game.users.activeGM?.id !== game.user.id) return;
    try {
      const isUndyingEligible = (cb) => {
        if (!autoTurnOn || !cb?.actor || ["vehicle", "ship", "horde"].includes(cb.actor.type)) return false;
        if (!actorHasUndying(cb.actor)) return false;
        // Если обратный отсчёт Undying уже истёк (expired: true или 0), существо окончательно погибло и больше не тикает.
        if (isUndyingExpired(cb.actor)) return false;
        return true;
      };
      // Побеждённые и мёртвые (значок «Мёртв») — без эффектов хода (кроме существ с активным Undying).
      const live = (cb) => cb && cb.actor
        && cb.actor.type !== "vehicle" && cb.actor.type !== "ship"
        && ((!cb.defeated && !cb.actor.statuses?.has?.("dead")) || isUndyingEligible(cb));
      const prevC = combat.combatants.get(prior?.combatantId), nextC = combat.combatants.get(current?.combatantId);

      if (live(prevC)) {
        const isCharLike = !["vehicle", "ship", "horde"].includes(prevC.actor.type);
        const stuffEnd = (autoTurnOn && isCharLike)
          ? await resolveStuffOfNightmares(prevC.actor, { round: combat.round, combatant: prevC })
          : null;
        if (turnFxOn) await endOfTurn(prevC.actor);
        const undying = (autoTurnOn && isCharLike)
          ? await resolveUndyingStatus(prevC.actor, { round: combat.round, combatant: prevC })
          : null;
        if (undying?.expired) {
          await markDead(prevC.actor);
        }
        if ((stuffEnd?.triggered && stuffEnd.note) || (undying?.triggered && undying.note)) {
          const lines = [];
          const rolls = [];
          if (stuffEnd?.triggered && stuffEnd.note) lines.push(esc(stuffEnd.note));
          if (undying?.triggered && undying.note) {
            lines.push(undying.warnGM ? `<span class="roll-failure">${esc(undying.note)}</span>` : esc(undying.note));
            if (undying.rollObj) rolls.push(undying.rollObj);
          }
          await postChatCard({
            actor: prevC.actor,
            title: `⚙ Конец хода (Авто) — ${prevC.actor.name || "Персонаж"}`,
            lines,
            rolls,
            cls: undying?.warnGM ? "wda-turn-end-card wda-warn-gm" : "wda-turn-end-card"
          });
          if (undying?.warnGM) {
            ui.notifications?.warn?.(`Undying (${prevC.actor.name}): обратный отсчёт достиг 0!`);
          }
        }
      }

      if (live(nextC)) {
        const isCharLike = !["vehicle", "ship", "horde"].includes(nextC.actor.type);
        const stuffStart = (autoTurnOn && isCharLike)
          ? await resolveStuffOfNightmares(nextC.actor, { round: combat.round, combatant: nextC })
          : null;
        const frenzyClear = (autoTurnOn && isCharLike)
          ? await resolveFrenzyStunClear(nextC.actor, { round: combat.round, combatant: nextC })
          : null;
        if (turnFxOn) await startOfTurn(nextC.actor);
        const regen = (autoTurnOn && isCharLike)
          ? await resolveRegenerationTick(nextC.actor, { round: combat.round, combatant: nextC })
          : null;
        if ((stuffStart?.triggered && stuffStart.note) || (frenzyClear?.triggered && frenzyClear.note) || (regen?.triggered && regen.note)) {
          const lines = [];
          const rolls = [];
          if (stuffStart?.triggered && stuffStart.note) lines.push(esc(stuffStart.note));
          if (frenzyClear?.triggered && frenzyClear.note) lines.push(esc(frenzyClear.note));
          if (regen?.triggered && regen.note) {
            lines.push(esc(regen.note));
            if (regen.rollObj) rolls.push(regen.rollObj);
          }
          await postChatCard({
            actor: nextC.actor,
            title: `⚙ Начало хода (Авто) — ${nextC.actor.name || "Персонаж"}`,
            lines,
            rolls,
            cls: "wda-turn-start-card"
          });
        }
      }

      if (turnFxOn && nextC && !nextC.defeated && nextC.actor?.type === "vehicle") await tickVehicleFire(nextC.actor);
    } catch (e) { console.error("Warhammer DBC | Эффекты хода:", e); }
  });
}
