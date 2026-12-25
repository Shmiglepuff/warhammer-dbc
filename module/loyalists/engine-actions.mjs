// module/loyalists/engine-actions.mjs
// Маршрутизатор автоматизации кнопок двигателей (15 Астропатов/Благословлённого +
// 23 Wave 5A) и единый декларативный исполнитель fx (executeSpendFx).
// Подгружается лениво (dynamic import) из engine.mjs при нажатии кнопки.
import { esc } from "../helpers/html.mjs";
import { gi } from "../helpers/gi.mjs";
import { addSlowCharDamage, SLOW_CHAR_DAMAGE_FLAG } from "../helpers/char-damage-recovery.mjs";
import {
  applyChatMode,
  chatMode,
  healCriticalThenWoundsPatch,
  replaceFlag,
  unsoakableWoundDamagePatch
} from "../helpers/utils.mjs";
import { SYS } from "./shared.mjs";
import { addFatigue, canEditActor, charBonus, healWoundsAndBleed } from "./actions/shared.mjs";
import { actTranscendentVessel, actTranscendentGlimpse, actTranscendentGaze } from "./actions/transcendent.mjs";
import { actChoirConductor, actChoirRelay, actChoirBuffer } from "./actions/choir.mjs";
import { actBattleVoxNet, actBattleTacticalSync, actBattlePsyStatic } from "./actions/battle-astropath.mjs";
import { actShipGellarSong, actShipNavigatorAttune, actShipVoidBearing } from "./actions/ship-astropath.mjs";
import { actBlessedHalo, actBlessedBeatification, actBlessedGrace } from "./actions/blessed.mjs";
import {
  WAVE5_ACTION_HANDLERS,
  applyEngineAblative,
  applyEngineActiveEffect,
  applyEngineConditions,
  resolveEngineTargets,
  runEngineOpposedCheck,
  runEngineSkillRoll,
  setEngineStateFlag
} from "./actions/wave5-actions.mjs";

export { actorSkillThreshold } from "./actions/shared.mjs";
export { engineActionBadge, resetEngineCombatTrackers } from "./engine-badges.mjs";
export { applyEngineActiveEffect } from "./actions/wave5-actions.mjs";

const ACTION_HANDLERS = {
  transcendent_vessel:    actTranscendentVessel,
  transcendent_glimpse:   actTranscendentGlimpse,
  transcendent_gaze:      actTranscendentGaze,
  choir_conductor:        actChoirConductor,
  choir_relay:            actChoirRelay,
  choir_buffer:           actChoirBuffer,
  battle_vox_net:         actBattleVoxNet,
  battle_tactical_sync:   actBattleTacticalSync,
  battle_psy_static:      actBattlePsyStatic,
  ship_gellar_song:       actShipGellarSong,
  ship_navigator_attune:  actShipNavigatorAttune,
  ship_void_bearing:      actShipVoidBearing,
  blessed_halo:           actBlessedHalo,
  blessed_beatification:  actBlessedBeatification,
  blessed_grace:          actBlessedGrace,
  ...WAVE5_ACTION_HANDLERS
};

/** Выполнить автоматизированную кнопку двигателя (если у spend есть зарегистрированный action). */
export async function executeCustomEngineSpend(actor, engine, spend, opts = {}, helpers = {}) {
  const fn = spend?.action ? ACTION_HANDLERS[spend.action] : null;
  if (!fn) return null;
  return await fn(actor, engine, spend, opts, helpers);
}

async function _applyChargeFx(actor, engine, spend, fx, cost, extra) {
  const hasPsy = Boolean(fx.psyEpr || fx.psyPhen || fx.psyTest || fx.noWarpShockBelow75);
  const hasAtk = Boolean(fx.atkDice || fx.atkDmg || fx.atkPen || fx.atkHit);
  const hasDef = Boolean(fx.def);
  const hasMental = Boolean(fx.mentalDef);
  if (!hasPsy && !hasAtk && !hasDef && !hasMental) return;

  const prev = actor.getFlag?.(SYS, "lengCharge") || null;
  const merged = prev ? { ...prev } : {};
  if (fx.stackPsyEpr && prev?.sigilliteRuneStrike) {
    const nextEpr = (Number(prev.psyEpr) || 0) + (Number(fx.psyEpr) || 0);
    const nextStacks = (Number(prev.runeStrikeStacks) || 1) + 1;
    const nextSpent = (Number(prev.runeStrikeSpent) || cost) + cost;
    const strikeLabel = `Рунный Удар (+${nextEpr} эPR)`;
    Object.assign(merged, {
      psyEpr: nextEpr, stackPsyEpr: true, sigilliteRuneStrike: true,
      runeStrikeStacks: nextStacks, runeStrikeSpent: nextSpent,
      psyName: strikeLabel, psyEngineId: engine.id, name: strikeLabel
    });
    await replaceFlag(actor, SYS, "lengCharge", merged);
    extra.push(`Рунный Удар усилен (×${nextStacks}, потрачено ${nextSpent} Рун): итого <b>+${nextEpr} эPR</b> на следующую манифестацию.`);
    return;
  }

  const replaced = [];
  if (hasPsy) {
    if (prev && (prev.psyEpr || prev.psyPhen || prev.psyTest || prev.noWarpShockBelow75)) replaced.push(prev.psyName || prev.name);
    delete merged.psyEpr; delete merged.psyPhen; delete merged.psyTest;
    delete merged.sigilliteRuneStrike; delete merged.stackPsyEpr;
    delete merged.runeStrikeStacks; delete merged.runeStrikeSpent; delete merged.noWarpShockBelow75;
    const psyLabel = fx.sigilliteRuneStrike ? `Рунный Удар (+${fx.psyEpr} эPR)` : spend.name;
    if (fx.psyEpr) merged.psyEpr = fx.psyEpr;
    if (fx.psyPhen) merged.psyPhen = fx.psyPhen;
    if (fx.psyTest) merged.psyTest = fx.psyTest;
    if (fx.noWarpShockBelow75) merged.noWarpShockBelow75 = true;
    if (fx.stackPsyEpr) merged.stackPsyEpr = true;
    if (fx.sigilliteRuneStrike) {
      merged.sigilliteRuneStrike = true; merged.runeStrikeStacks = 1; merged.runeStrikeSpent = cost;
    }
    merged.psyName = psyLabel; merged.psyEngineId = engine.id; merged.name = psyLabel;
  }
  if (hasAtk) {
    if (prev && (prev.atkDice || prev.atkDmg || prev.atkPen || prev.atkHit)) replaced.push(prev.atkName || prev.name);
    delete merged.atkChar; delete merged.atkHit; delete merged.atkDmg; delete merged.atkPen; delete merged.atkDice;
    if (fx.atkHit) merged.atkHit = fx.atkHit;
    if (fx.atkDmg) merged.atkDmg = fx.atkDmg;
    if (fx.atkPen) merged.atkPen = fx.atkPen;
    if (fx.atkDice) merged.atkDice = fx.atkDice;
    if (fx.atkChar) merged.atkChar = fx.atkChar;
    merged.atkName = spend.name; merged.atkEngineId = engine.id;
    if (!hasPsy) merged.name = spend.name;
  }
  if (hasDef) {
    if (prev?.def) replaced.push(prev.defName || prev.name);
    merged.def = fx.def; merged.defName = spend.name; merged.defEngineId = engine.id;
    if (!hasPsy && !hasAtk) merged.name = spend.name;
  }
  if (hasMental) {
    if (prev?.mentalDef) replaced.push(prev.mentalDefName || prev.name);
    merged.mentalDef = fx.mentalDef;
    if (fx.mentalDefReroll) merged.mentalDefReroll = true;
    merged.mentalDefName = spend.name; merged.mentalDefEngineId = engine.id;
    if (!hasPsy && !hasAtk && !hasDef) merged.name = spend.name;
  }
  for (const rName of [...new Set(replaced.filter(Boolean))]) {
    extra.push(`Предыдущий неиспользованный заряд («${esc(rName)}») заменён.`);
  }
  await replaceFlag(actor, SYS, "lengCharge", merged);
  const parts = [];
  if (fx.psyEpr) parts.push(`+${fx.psyEpr} эPR`);
  if (fx.psyPhen) parts.push(`${fx.psyPhen} Феномены`);
  if (fx.psyTest) parts.push(`+${fx.psyTest} психотест`);
  if (fx.atkHit) parts.push(`${fx.atkHit > 0 ? `+${fx.atkHit}` : fx.atkHit} попадание`);
  if (fx.atkDmg) parts.push(`+${fx.atkDmg} урон`);
  if (fx.atkDice) parts.push(`+${fx.atkDice}d10 урон`);
  if (fx.atkPen) parts.push(`+${fx.atkPen} Pen`);
  if (fx.def) parts.push(`+${fx.def} защита`);
  if (fx.mentalDef) parts.push(`+${fx.mentalDef} ментал`);
  if (parts.length) extra.push(`Заряд готов на следующий бросок: <b>${parts.join(", ")}</b>.`);
}

async function _applySubFx(actor, engine, spend, fx, opts, helpers, extra, rolls, result) {
  if (fx.resetZero && helpers.setValue) {
    const before = helpers.prevValue ?? (helpers.getValue ? helpers.getValue() : 0);
    await helpers.setValue(0);
    extra.push(`Боевой запас сброшен: <b>${before} → 0</b>.`);
    result.resetZero = true;
  }
  if (fx.cognitionCost && Number.isFinite(Number(actor.system?.cognition?.value))) {
    const curCog = Number(actor.system.cognition.value) || 0;
    if (curCog >= fx.cognitionCost && typeof actor.update === "function") {
      await actor.update({ "system.cognition.value": curCog - fx.cognitionCost });
      extra.push(`Когниция: <b>${curCog} → ${curCog - fx.cognitionCost}</b> (−${fx.cognitionCost}).`);
    }
  }
  if (fx.improvisedRuneCost) {
    const upd = unsoakableWoundDamagePatch(actor.system || {}, 1).updates;
    const cd = actor.system?.charDamage || {};
    upd["system.charDamage.s"] = (Number(cd.s) || 0) + 1;
    upd["system.charDamage.ag"] = (Number(cd.ag) || 0) + 1;
    upd["system.charDamage.wp"] = (Number(cd.wp) || 0) + 1;
    await actor.update(upd);
    let slowPools = actor.getFlag?.(SYS, SLOW_CHAR_DAMAGE_FLAG);
    for (const ck of ["s", "ag", "wp"]) {
      slowPools = addSlowCharDamage(slowPools, ck, 1, { intervalHours: 8, source: "Импровизированная Руна" });
    }
    if (actor.setFlag) await actor.setFlag(SYS, SLOW_CHAR_DAMAGE_FLAG, slowPools);
    extra.push(`Цена Импровизированной Руны: получено <b>1</b> непоглощаемого R урона в руку (Раны) и <b>1</b> урона в <b>S, A и W</b> (восст. 1/8 ч).`);
  }
  if (fx.addFatigue) {
    const fat = await addFatigue(actor, Number(fx.addFatigue) || 1);
    extra.push(`Усталость: <b>${fat.before} → ${fat.after} / ${fat.max}</b>.`);
  }
  if (fx.clearFatigue) {
    const f = Number(actor.system?.fatigue?.value) || 0;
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
    const r = await new Roll(fx.healDice).evaluate();
    rolls.push(r);
    const amount = Math.max(0, Number(r.total) || 0);
    const h = healCriticalThenWoundsPatch(actor.system || {}, amount);
    if (Object.keys(h.updates).length) await actor.update(h.updates);
    const details = [];
    if (h.critHealed > 0) details.push(`Крит ${h.prevCrit} → ${h.nextCrit}`);
    if (h.nextWounds !== h.prevWounds || h.critHealed === 0) details.push(`Раны ${h.prevWounds} → ${h.nextWounds}`);
    extra.push(`Лечение (${esc(fx.healDice)}): <b>+${amount}</b> (${details.join(", ")}).`);
  }
  if (fx.heal) {
    const hSpec = fx.heal;
    const [target] = resolveEngineTargets(actor, hSpec.target || "self", opts);
    if (target && canEditActor(target)) {
      const curW = Number(target.system?.wounds?.value) || 0;
      if (!hSpec.onlyIfZero || curW <= 0) {
        let amt = Number(hSpec.flat) || 0;
        if (hSpec.formula) {
          const r = await new Roll(String(hSpec.formula)).evaluate();
          rolls.push(r);
          amt += Math.max(0, Number(r.total) || 0);
        }
        if (hSpec.addStatBonus) amt += charBonus(actor, hSpec.addStatBonus);
        if (hSpec.halfStatBonus) amt += Math.max(1, Math.ceil(charBonus(actor, hSpec.halfStatBonus) / 2));
        if (amt > 0) {
          const resH = hSpec.clearBleed || hSpec.clearFatigue
            ? await healWoundsAndBleed(target, amt, { clearFatigue: Number(hSpec.clearFatigue) || 0 })
            : healCriticalThenWoundsPatch(target.system || {}, amt);
          if (!hSpec.clearBleed && !hSpec.clearFatigue && Object.keys(resH.updates || {}).length) {
            await target.update(resH.updates);
          }
          result.healed = amt;
          extra.push(`Исцеление (<b>${esc(target.name)}</b>): <b>+${amt}</b> Ран.`);
        }
      }
    }
  }
  if (fx.conditions) {
    for (const t of resolveEngineTargets(actor, fx.conditions.target || "self", opts)) {
      if (!canEditActor(t)) continue;
      const notes = await applyEngineConditions(t, fx.conditions);
      if (notes.length) { result.conditionsUpdated = true; extra.push(`Состояния (<b>${esc(t.name)}</b>): ${notes.join(", ")}.`); }
    }
  }
  if (fx.ablative) {
    const [t] = resolveEngineTargets(actor, fx.ablative.target || "self", opts);
    if (t && canEditActor(t)) {
      const ab = await applyEngineAblative(t, fx.ablative, spend.name);
      if (ab) {
        if (ab.roll) rolls.push(ab.roll);
        result.ablativeAdded = ab.amount;
        extra.push(`Аблативный щит (<b>${esc(t.name)}</b>): <b>+${ab.amount}</b> (всего ${ab.nextTotal}).`);
      }
    }
  }
  if (fx.stateFlag?.key) {
    const val = await setEngineStateFlag(actor, fx.stateFlag.key, fx.stateFlag.mode || "set", fx.stateFlag.value ?? true, fx.stateFlag.max ?? null);
    result.stateFlag = { key: fx.stateFlag.key, value: val };
    extra.push(`Состояние «${esc(fx.stateFlag.label || spend.name)}»: <b>${esc(typeof val === "boolean" ? (val ? "ВКЛ" : "ВЫКЛ") : String(val ?? "сброшено"))}</b>.`);
  }
  if (fx.testMod) {
    const tm = fx.testMod;
    const aeRes = await applyEngineActiveEffect(actor, {
      name: `${spend.name} (${tm.mod >= 0 ? `+${tm.mod}` : tm.mod})`,
      rounds: tm.rounds || 10,
      testMods: [{ scope: tm.scope || "all", mod: Number(tm.mod) || 0, adv: Boolean(tm.adv), dis: Boolean(tm.dis), label: tm.label || spend.name }]
    }, { sourceName: spend.name, originUuid: actor.uuid });
    if (aeRes.applied) { result.effects.push(aeRes); extra.push(`Активный эффект: <b>${esc(aeRes.name)}</b>.`); }
  }
  if (fx.weaponBuff) {
    const wb = fx.weaponBuff;
    const aeRes = await applyEngineActiveEffect(actor, {
      name: wb.label || spend.name, rounds: wb.rounds || 3, weaponBuff: { enabled: true, ...wb }
    }, { sourceName: spend.name, originUuid: actor.uuid });
    if (aeRes.applied) { result.effects.push(aeRes); extra.push(`Бафф оружия: <b>${esc(aeRes.name)}</b>.`); }
  }
  if (fx.ae) {
    for (const t of resolveEngineTargets(actor, fx.ae.target || "self", opts)) {
      if (!canEditActor(t)) continue;
      const aeRes = await applyEngineActiveEffect(t, fx.ae, { sourceName: spend.name, originUuid: actor.uuid });
      if (aeRes.applied) {
        result.effects.push(aeRes);
        extra.push(aeRes.removed
          ? `Эффект «<b>${esc(aeRes.name)}</b>» снят с <b>${esc(t.name)}</b>.`
          : `Активный эффект «<b>${esc(aeRes.name)}</b>» применён на <b>${esc(t.name)}</b>.`);
      }
    }
  }
  if (fx.attackMod) {
    const am = fx.attackMod;
    const atkFx = { atkHit: Number(am.hit) || 0, atkDmg: Number(am.dmg) || 0, atkPen: Number(am.pen) || 0, atkDice: Number(am.dice) || 0, atkChar: am.char || "" };
    if (atkFx.atkHit || atkFx.atkDmg || atkFx.atkPen || atkFx.atkDice) {
      await _applyChargeFx(actor, engine, spend, atkFx, 0, extra);
      result.attackCharge = atkFx;
    }
  }
  if (fx.roll) {
    const { r, ev, thr } = await runEngineSkillRoll(actor, fx.roll, rolls);
    result.roll = ev;
    extra.push(`${esc(fx.roll.label || spend.name)} (${thr}): <b>${r.total}</b> — ${ev.success ? `<span class="roll-success">Успех (+${ev.deg})</span>` : `<span class="roll-failure">Провал (−${ev.deg})</span>`}.`);
    if (ev.success && fx.roll.onSuccessFx) await _applySubFx(actor, engine, spend, fx.roll.onSuccessFx, opts, helpers, extra, rolls, result);
  }
  if (fx.opposed) {
    result.opposed = await runEngineOpposedCheck(actor, fx.opposed, opts, rolls, extra);
  }
}

/** Выполнить любой декларативный fx-объект траты двигателя и отправить карточку в чат. */
export async function executeSpendFx(actor, engine, spend, fx, opts = {}, helpers = {}) {
  const cost = spend.cost === 0 ? 0 : (Number(spend.cost) || 1);
  const before = helpers.prevValue ?? (helpers.getValue ? helpers.getValue() : 0);
  const max = helpers.getMax ? helpers.getMax() : 0;
  const extra = [], rolls = [], result = { ok: true, effects: [] };

  await _applySubFx(actor, engine, spend, fx, opts, helpers, extra, rolls, result);
  await _applyChargeFx(actor, engine, spend, fx, cost, extra);

  const after = helpers.getValue ? helpers.getValue() : Math.max(0, before - cost);
  const footer = cost > 0
    ? `${esc(engine.trait)}: −${cost} ${esc(engine.label)} (осталось ${after} / ${max}).`
    : `${esc(engine.trait)} · Особая механика архетипа.`;
  if (typeof ChatMessage !== "undefined") {
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor }),
      rolls,
      sound: rolls.length ? CONFIG?.sounds?.dice : undefined,
      content: `<div class="wh-roll-result wh-leng-card"><div class="roll-header">${gi(engine.icon)} ${esc(spend.name)}</div>
        <div class="roll-threshold">${esc(spend.text)}</div>
        ${extra.map(l => `<div class="roll-outcome">${l}</div>`).join("")}
        <div class="roll-threshold" style="opacity:.75">${footer}</div></div>`
    }, chatMode()));
  }
  return result;
}
