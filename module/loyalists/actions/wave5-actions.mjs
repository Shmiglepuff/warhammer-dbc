// module/loyalists/actions/wave5-actions.mjs
// Wave 5A: примитивы AE/состояний/аблатива/встречных бросков + 23 специализированных
// обработчика кнопок элитных двигателей Лоялистов и Механикум.
import { esc } from "../../helpers/html.mjs";
import { evalTest, testOpts } from "../../helpers/test.mjs";
import { evaluateFatiguePenalty } from "../../helpers/fatigue.mjs";
import { healCriticalThenWoundsPatch, replaceFlag } from "../../helpers/utils.mjs";
import { SYS } from "../shared.mjs";
import {
  actorSkillThreshold,
  addFatigue,
  allTargetActors,
  applyUnsoakableDamage,
  bprOf,
  canEditActor,
  charBonus,
  charTotal,
  firstTargetActor,
  getCombatUse,
  hasTalent,
  incCombatUse,
  postEngineCard,
  rollD100,
  setChargeSlot
} from "./shared.mjs";

const AE_ADD = 2;

const _effectsList = (actor) => {
  const ef = actor?.effects;
  if (!ef) return [];
  if (Array.isArray(ef)) return ef;
  if (Array.isArray(ef.contents)) return ef.contents;
  return [...ef];
};

const _readEngineMode = (actor, engine) => {
  const sk = String(engine?.id || "").replace(/\./g, "_").trim();
  const map = actor?.getFlag?.(SYS, "lengMap");
  if (map && typeof map === "object" && Object.prototype.hasOwnProperty.call(map, sk) && map[sk]?.mode !== undefined) {
    return Math.max(0, Number(map[sk].mode) || 0);
  }
  return Math.max(0, Number(actor?.getFlag?.(SYS, "lengMode")) || 0);
};

export async function setEngineStateFlag(actor, key, mode = "set", value = true, max = null) {
  const prev = actor.getFlag?.(SYS, "lengState") || {};
  const next = { ...prev };
  let outVal;
  if (mode === "toggle") { outVal = !Boolean(prev[key]); next[key] = outVal; }
  else if (mode === "inc") {
    const raw = (Number(prev[key]) || 0) + (Number(value) || 1);
    outVal = max != null ? Math.min(Number(max), raw) : raw;
    next[key] = outVal;
  } else if (mode === "dec") {
    outVal = Math.max(0, (Number(prev[key]) || 0) - (Number(value) || 1));
    next[key] = outVal;
  } else if (mode === "clear") { delete next[key]; outVal = undefined; }
  else { outVal = value; next[key] = outVal; }
  await replaceFlag(actor, SYS, "lengState", next);
  return outVal;
}

const DAMAGE_TYPE_ALIASES = Object.freeze({
  C: "chemical", E: "energy", I: "impact", R: "rending", X: "blast"
});

function _normalizeWeaponBuff(raw) {
  if (!raw || typeof raw !== "object") return null;
  const out = { enabled: true, ...raw };
  if (out.damageMod === undefined && (out.dmg !== undefined || out.dmgBonus !== undefined)) {
    out.damageMod = Number(out.dmgBonus ?? out.dmg) || 0;
  }
  if (out.penMod === undefined && (out.pen !== undefined || out.penBonus !== undefined)) {
    out.penMod = Number(out.penBonus ?? out.pen) || 0;
  }
  if (out.reliabilityMod === undefined && out.reliability !== undefined) {
    out.reliabilityMod = Number(out.reliability) || 0;
  }
  delete out.dmg;
  delete out.pen;
  delete out.reliability;
  if (typeof out.damageType === "string" && DAMAGE_TYPE_ALIASES[out.damageType]) {
    out.damageType = DAMAGE_TYPE_ALIASES[out.damageType];
  }
  return out;
}

function _nextCycleMode(actor, stateKey, order, explicitVal) {
  const clean = explicitVal !== undefined && explicitVal !== null && String(explicitVal).trim() !== ""
    ? String(explicitVal).trim().toLowerCase()
    : "";
  if (clean && order.includes(clean)) return clean;
  const prev = String(actor?.getFlag?.(SYS, "lengState")?.[stateKey] || "").toLowerCase();
  if (!prev || !order.includes(prev)) return order[0];
  return order[(order.indexOf(prev) + 1) % order.length];
}

/** Создаёт, заменяет или переключает реальный Foundry ActiveEffect с flags["warhammer-dbc"].psyEffect. */
export async function applyEngineActiveEffect(targetActor, aeSpec, { sourceName = "", originUuid = "", groupKey = "" } = {}) {
  if (!targetActor || !aeSpec) return { applied: false, active: false };
  const powerName = String(aeSpec.name || sourceName || "Эффект элитного двигателя");
  const effGroup = String(groupKey || aeSpec.groupKey || "").trim();
  const allEf = _effectsList(targetActor);
  const sameName = allEf.filter(e =>
    (e?.flags?.[SYS]?.psyEffect?.powerName === powerName) || e?.name === powerName
  );
  const sameGroup = effGroup
    ? allEf.filter(e => (e?.flags?.[SYS]?.loyalEngineGroup || e?.getFlag?.(SYS, "loyalEngineGroup")) === effGroup)
    : [];
  const toDelete = [...new Set([...sameName, ...sameGroup])];
  if (toDelete.length > 0) {
    const ids = toDelete.map(e => e.id || e._id).filter(Boolean);
    if (ids.length && typeof targetActor.deleteEmbeddedDocuments === "function") {
      await targetActor.deleteEmbeddedDocuments("ActiveEffect", ids);
    } else if (Array.isArray(targetActor.effects)) {
      for (let i = targetActor.effects.length - 1; i >= 0; i--) {
        if (toDelete.includes(targetActor.effects[i])) targetActor.effects.splice(i, 1);
      }
    }
    if (aeSpec.toggle && sameName.length > 0) return { applied: true, active: false, removed: true, name: powerName };
  }
  const rounds = Number.isFinite(Number(aeSpec.rounds)) && Number(aeSpec.rounds) > 0
    ? Math.floor(Number(aeSpec.rounds)) : null;
  const combat = globalThis.game?.combat;
  const duration = rounds
    ? { rounds, ...(combat?.started ? { combat: combat.id, startRound: combat.round ?? 0, startTurn: combat.turn ?? 0 } : {}) }
    : {};
  const changes = (Array.isArray(aeSpec.changes) ? aeSpec.changes : [])
    .filter(c => c?.key && c.value !== undefined)
    .map(c => ({ key: String(c.key), mode: Number(c.mode) || AE_ADD, value: String(c.value) }));
  const normWb = aeSpec.weaponBuff ? _normalizeWeaponBuff(aeSpec.weaponBuff) : null;
  const aeData = {
    name: powerName,
    img: String(aeSpec.img || "icons/svg/aura.svg"),
    origin: String(originUuid || ""),
    disabled: false,
    duration,
    changes,
    flags: {
      [SYS]: {
        ...(effGroup ? { loyalEngineGroup: effGroup } : {}),
        psyEffect: {
          sourceKind: "eliteEngine",
          powerName,
          powerId: String(aeSpec.id || ""),
          casterActorUuid: String(originUuid || ""),
          targetScope: aeSpec.target || "self",
          testMods: (Array.isArray(aeSpec.testMods) ? aeSpec.testMods : []).map(tm => ({
            scope: String(tm.scope || "all"),
            mod: Number(tm.mod) || 0,
            adv: Boolean(tm.adv),
            dis: Boolean(tm.dis),
            label: String(tm.label || "")
          })),
          rerollRule: String(aeSpec.rerollRule || ""),
          phenomenaMod: Number(aeSpec.phenomenaMod) || 0,
          forceFieldRating: Number(aeSpec.forceFieldRating) || 0,
          forceFieldNature: String(aeSpec.forceFieldNature || "technological"),
          fearRating: Number(aeSpec.fearRating) || 0,
          fearAura: Boolean(aeSpec.fearAura),
          extraReactions: Number(aeSpec.extraReactions) || 0,
          grantedTraits: String(aeSpec.grantedTraits || ""),
          specialTags: Array.isArray(aeSpec.specialTags) ? [...aeSpec.specialTags] : [],
          weaponBuff: normWb
        }
      }
    }
  };
  let created = null;
  if (typeof targetActor.createEmbeddedDocuments === "function") {
    const res = await targetActor.createEmbeddedDocuments("ActiveEffect", [aeData]);
    created = Array.isArray(res) ? res[0] : res;
  } else {
    targetActor.effects ??= [];
    created = { id: `ae-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, ...aeData };
    if (Array.isArray(targetActor.effects)) targetActor.effects.push(created);
  }
  return { applied: true, active: true, effect: created, name: powerName };
}

export async function applyEngineConditions(targetActor, condSpec) {
  if (!targetActor || !condSpec) return [];
  const upd = {};
  const notes = [];
  for (const c of (condSpec.set || [])) { upd[`system.conditions.${c}`] = true; notes.push(`+состояние <b>${esc(c)}</b>`); }
  for (const c of (condSpec.clear || [])) { upd[`system.conditions.${c}`] = false; notes.push(`снято <b>${esc(c)}</b>`); }
  if (Object.keys(upd).length && typeof targetActor.update === "function") await targetActor.update(upd);
  return notes;
}

export async function applyEngineAblative(targetActor, ablSpec, sourceName) {
  if (!targetActor || !ablSpec) return null;
  let amount = Number(ablSpec.amount) || 0;
  let roll = null;
  if (ablSpec.formula) {
    roll = await new Roll(String(ablSpec.formula)).evaluate();
    amount = Math.max(0, Number(roll.total) || 0);
  }
  if (amount <= 0) return null;
  const prevLayers = Array.isArray(targetActor.getFlag?.(SYS, "ablativeLayers"))
    ? [...targetActor.getFlag(SYS, "ablativeLayers")] : [];
  const layer = {
    id: `leng-abl-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    label: String(ablSpec.label || sourceName || "Аблативный щит"),
    value: amount,
    max: amount,
    source: String(sourceName || "eliteEngine"),
    expiresRound: null
  };
  prevLayers.push(layer);
  const nextTotal = prevLayers.reduce((sum, l) => sum + (Number(l?.value) || 0), 0);
  await replaceFlag(targetActor, SYS, "ablativeLayers", prevLayers);
  return { amount, nextTotal, layer, roll };
}

export function resolveEngineTargets(actor, targetMode, opts = {}) {
  if (targetMode === "targets") {
    const list = Array.isArray(opts.targetActors)
      ? opts.targetActors
      : (opts.targetActor ? [opts.targetActor] : allTargetActors().map(t => t.actor));
    return list.length ? list : [actor];
  }
  if (targetMode === "target") {
    const t = opts.targetActor || firstTargetActor()?.actor;
    return [t || actor];
  }
  return [actor];
}

export async function runEngineSkillRoll(actor, rollSpec, rolls) {
  const charKey = rollSpec.char || "int";
  const base = rollSpec.skill
    ? actorSkillThreshold(actor, rollSpec.skill, charKey, rollSpec.spec ? new RegExp(rollSpec.spec, "i") : null)
    : charTotal(actor, charKey);
  const thr = base + (Number(rollSpec.mod) || 0) + evaluateFatiguePenalty(actor, charKey).penalty;
  const r = await rollD100();
  rolls.push(r);
  const ev = evalTest(r.total, thr, testOpts(actor, charKey));
  return { r, ev, thr };
}

export async function runEngineOpposedCheck(actor, oppSpec, opts, rolls, extra) {
  const aChar = oppSpec.actorChar || "wp";
  const aBase = oppSpec.actorSkill
    ? actorSkillThreshold(actor, oppSpec.actorSkill, aChar, oppSpec.actorSpec ? new RegExp(oppSpec.actorSpec, "i") : null)
    : charTotal(actor, aChar);
  const aThr = aBase + (Number(oppSpec.actorMod) || 0) + evaluateFatiguePenalty(actor, aChar).penalty;
  const rA = await rollD100();
  rolls.push(rA);
  const eA = evalTest(rA.total, aThr, testOpts(actor, aChar));
  const label = esc(oppSpec.label || "Встречный тест");
  extra.push(`${label} (${aThr}): <b>${rA.total}</b> — ${eA.success ? `<span class="roll-success">Успех (+${eA.deg})</span>` : `<span class="roll-failure">Провал (−${eA.deg})</span>`}.`);

  const tgt = opts.targetActor || firstTargetActor()?.actor || null;
  let won = eA.success;
  if (tgt) {
    const tChar = oppSpec.targetChar || "wp";
    const tBase = oppSpec.targetSkill ? actorSkillThreshold(tgt, oppSpec.targetSkill, tChar) : charTotal(tgt, tChar);
    const tThr = tBase + (Number(oppSpec.targetMod) || 0);
    const rT = await rollD100();
    rolls.push(rT);
    const eT = evalTest(rT.total, tThr, testOpts(tgt, tChar));
    won = eA.success && (eA.deg >= (eT.success ? eT.deg : -eT.deg));
    extra.push(`Сопротивление <b>${esc(tgt.name)}</b> (${tThr}): <b>${rT.total}</b> — ${eT.success ? `Успех (+${eT.deg})` : `Провал (−${eT.deg})`}.`);
    if (won) {
      if (oppSpec.onWinNote) extra.push(`<span class="roll-success">${esc(oppSpec.onWinNote)}</span>`);
      if (oppSpec.onWinAe && canEditActor(tgt)) {
        const aeRes = await applyEngineActiveEffect(tgt, oppSpec.onWinAe, { sourceName: oppSpec.label, originUuid: actor.uuid });
        if (aeRes.applied) extra.push(`Эффект «<b>${esc(aeRes.name)}</b>» наложен на <b>${esc(tgt.name)}</b>.`);
      }
      if (oppSpec.onWinConditions?.length && canEditActor(tgt)) {
        const cNotes = await applyEngineConditions(tgt, { set: oppSpec.onWinConditions });
        if (cNotes.length) extra.push(`→ <b>${esc(tgt.name)}</b>: ${cNotes.join(", ")}.`);
      }
    } else if (oppSpec.onLoseNote) {
      extra.push(`<span class="roll-failure">${esc(oppSpec.onLoseNote)}</span>`);
    }
  } else if (eA.success && oppSpec.emitButton) {
    const payload = esc(JSON.stringify({
      label: oppSpec.label || "",
      dos: eA.deg,
      targetChar: oppSpec.targetChar || "wp",
      targetSkill: oppSpec.targetSkill || "",
      targetMod: Number(oppSpec.targetMod) || 0
    }));
    extra.push(`<button type="button" class="wh-leng-oppose-btn" data-wh-leng-opposed="${payload}">Сопротивляться (${esc((oppSpec.targetSkill || oppSpec.targetChar || "W").toUpperCase())})</button>`);
  }
  return { won, eA, target: tgt };
}

// ═════════════════════════════════════════════════════════════════════════════
// 23 СПЕЦИАЛИЗИРОВАННЫХ ОБРАБОТЧИКА WAVE 5A
// ═════════════════════════════════════════════════════════════════════════════

async function _spendCounter(helpers, cost) {
  const cur = helpers.getValue ? helpers.getValue() : 0;
  if (cost > 0 && cur < cost) {
    globalThis.ui?.notifications?.warn?.(`Недостаточно заряда (нужно ${cost}, есть ${cur}).`);
    return null;
  }
  if (cost > 0 && helpers.setValue) await helpers.setValue(cur - cost);
  return Math.max(0, cur - cost);
}

async function actPaladinSealRift(actor, engine, spend, opts = {}, helpers = {}) {
  const seals = Math.max(1, Number(opts.seals) || 1);
  const left = await _spendCounter(helpers, seals);
  if (left === null) return { blocked: "noCharge" };
  await setChargeSlot(actor, "atk", { atkPen: seals * 2 }, `Заклепать Разрыв (−${seals} Daemonic/тPR)`, engine.id);
  const tgt = opts.targetActor || firstTargetActor()?.actor;
  const lines = [`Потрачено Оттисков Запрета: <b>${seals}</b> (осталось ${left}).`, `Попадание Немезисом снимает <b>−${seals} Daemonic</b> или <b>−${seals} тPR</b> до конца сцены.`];
  if (tgt && canEditActor(tgt)) {
    await applyEngineActiveEffect(tgt, { name: `Заклепанный Разрыв (−${seals} Daemonic/тPR)`, rounds: 10, changes: [{ key: "wda.pr", value: -seals }] }, { sourceName: spend.name, originUuid: actor.uuid });
    lines.push(`Эффект наложен на <b>${esc(tgt.name)}</b> (при 0 Daemonic — тест Warp Instability).`);
  }
  await postEngineCard(actor, engine, spend.name, lines, { footer: esc(engine.trait) });
  return { ok: true, seals, left };
}

async function actPaladinReflectedStorm(actor, engine, spend, opts = {}, helpers = {}) {
  const seals = Math.max(1, Number(opts.seals) || 1);
  const left = await _spendCounter(helpers, seals);
  if (left === null) return { blocked: "noCharge" };
  const bonus = seals * 15;
  const r = await rollD100();
  const total = Math.min(100, (Number(r.total) || 0) + bonus);
  await applyEngineActiveEffect(actor, {
    name: "Отражённый Шторм (иммунитет к Феномену)", rounds: 1,
    testMods: [{ scope: "wp", mod: 20, label: "Игнорирование отражённого Феномена (бPR м)" }]
  }, { sourceName: spend.name, originUuid: actor.uuid });
  await postEngineCard(actor, engine, spend.name, [
    `Оттисков: <b>${seals}</b> (+${bonus}, осталось ${left}). Феномены врага: 1d100 (${r.total}) + ${bonus} = <b>${total}</b>${total >= 75 ? ` <span class="roll-failure">(ПРОРЫВ!)</span>` : ""}.`,
    `Паладин и союзники в <b>${bprOf(actor)} м</b> игнорируют эффект.`
  ], { rolls: [r], footer: esc(engine.trait) });
  return { ok: true, seals, total, left };
}

async function actPaladinBanishName(actor, engine, spend, opts = {}) {
  const tgt = opts.targetActor || firstTargetActor()?.actor;
  const aThr = charTotal(actor, "wp") + evaluateFatiguePenalty(actor, "wp").penalty;
  const tThr = (tgt ? charTotal(tgt, "wp") : (Number(opts.targetWp) || 40)) + (opts.lesserDaemon ? -10 : 0);
  const rA = await rollD100(), rT = await rollD100();
  const eA = evalTest(rA.total, aThr, testOpts(actor, "wp"));
  const eT = evalTest(rT.total, tThr, tgt ? testOpts(tgt, "wp") : {});
  const won = eA.success && (eA.deg >= (eT.success ? eT.deg : -eT.deg));
  const rolls = [rA, rT];
  const lines = [
    `Паладин (W ${aThr}): <b>${rA.total}</b> — ${eA.success ? `<span class="roll-success">Успех (+${eA.deg})</span>` : `<span class="roll-failure">Провал (−${eA.deg})</span>`}.`,
    `Демон${tgt ? ` (${esc(tgt.name)})` : ""} (W ${tThr}): <b>${rT.total}</b> — ${eT.success ? `Успех (+${eT.deg})` : `Провал (−${eT.deg})`}.`
  ];
  let dmg = 0;
  if (won) {
    const dRoll = await new Roll("3d10").evaluate();
    rolls.push(dRoll);
    dmg = Number(dRoll.total) || 0;
    lines.push(`<span class="roll-success"><b>Истинное Имя изречено!</b></span> Низший демон изгнан; Высшему <b>${dmg} непогл. E (Sanctified)</b>.`);
    if (tgt && canEditActor(tgt)) {
      const resD = await applyUnsoakableDamage(tgt, dmg);
      if (resD) lines.push(`→ <b>${esc(tgt.name)}</b>: Раны ${resD.prevV}→${resD.value}${resD.critical !== resD.prevC ? `, Крит ${resD.prevC}→${resD.critical}` : ""}.`);
    }
  } else { lines.push(`<span class="roll-failure">Демон удержался в реальности.</span>`); }
  await postEngineCard(actor, engine, spend.name, lines, { rolls, footer: esc(engine.trait) });
  return { ok: true, won, dmg };
}

async function actWatchProtocol(actor, engine, spend, opts = {}) {
  const idx = opts.protocolIndex !== undefined ? Number(opts.protocolIndex) : _readEngineMode(actor, engine);
  const defs = [
    { key: "venator", name: "Протокол Вахты: Венеатор", changes: [{ key: "wda.reactions", value: 1 }], extraReactions: 1, grantedTraits: "Перехват манёвром Реакцией (½ SPD + атака)" },
    { key: "furgor", name: "Протокол Вахты: Фургор", testMods: [{ scope: "attack", mod: 0, label: "Обмен Усп. на Сбивание/Обезоруживание" }] },
    { key: "malleus", name: "Протокол Вахты: Маллеус (+2 Pen)", atkPen: 2, grantedTraits: "Пробоина в панцире: +2 Pen и −2 Natural Armour" },
    { key: "purgus", name: "Протокол Вахты: Пургус", specialTags: ["ignoreCover"], grantedTraits: "Стрельба сквозь дым, споры и темноту без штрафов" }
  ];
  const d = defs[Math.max(0, Math.min(defs.length - 1, idx))];
  await setEngineStateFlag(actor, "watchProtocol", "set", d.key);
  const aeRes = await applyEngineActiveEffect(actor, { ...d, rounds: 20 }, { sourceName: spend.name, originUuid: actor.uuid, groupKey: "watchProtocol" });
  if (d.atkPen) await setChargeSlot(actor, "atk", { atkPen: d.atkPen }, d.name, engine.id);
  await postEngineCard(actor, engine, spend.name, [`Активирован <b>${esc(d.name)}</b>.`], { footer: esc(engine.trait) });
  return { ok: true, protocol: d.key, effect: aeRes.effect };
}

async function actWatchAmmo(actor, engine, spend, opts = {}, helpers = {}) {
  const left = await _spendCounter(helpers, 1);
  if (left === null) return { blocked: "noCharge" };
  const order = ["kraken", "hellfire", "dragonfire", "vengeance"];
  const ammoKey = _nextCycleMode(actor, "watchAmmo", order, opts.ammo);
  const table = {
    kraken: { label: "Кракен (+3 Pen, дальн. ×1.5)", patch: { atkPen: 3, atkChar: "bs" }, wb: { penMod: 3 } },
    hellfire: { label: "Адское Пламя (C, Toxic 3, +1d5)", patch: { atkDmg: 3, atkChar: "bs" }, wb: { damageType: "chemical", addProps: [{ key: "toxic", rating: 3 }] } },
    dragonfire: { label: "Огонь Дракона (Flame, игнор укр. 6)", patch: { atkDmg: 1, atkChar: "bs" }, wb: { addProps: [{ key: "flame" }] } },
    vengeance: { label: "Возмездие (+5 Pen, Unreliable)", patch: { atkPen: 5, atkChar: "bs" }, wb: { penMod: 5, addProps: [{ key: "unreliable" }] } }
  };
  const spec = table[ammoKey] || table.kraken;
  await setEngineStateFlag(actor, "watchAmmo", "set", ammoKey);
  await setChargeSlot(actor, "atk", spec.patch, `Спецмагазин: ${spec.label}`, engine.id);
  await applyEngineActiveEffect(actor, { name: `Спецмагазин Вахты: ${spec.label}`, rounds: 5, weaponBuff: spec.wb }, { sourceName: spend.name, originUuid: actor.uuid, groupKey: "watchAmmo" });
  await postEngineCard(actor, engine, spend.name, [`Заряжен спецбоеприпас: <b>${esc(spec.label)}</b> (осталось: ${left}).`], { footer: esc(engine.trait) });
  return { ok: true, ammo: ammoKey, left };
}

async function actCircleOfJudgement(actor, engine, spend, opts = {}) {
  const mode = _nextCycleMode(actor, "circleJudgementSign", ["pen", "crit"], opts.sign);
  const tgt = opts.targetActor || firstTargetActor()?.actor;
  const patch = mode === "crit" ? { atkDmg: 2, atkChar: "ws" } : { atkPen: 2, atkChar: "ws" };
  await setEngineStateFlag(actor, "circleJudgementSign", "set", mode);
  await setEngineStateFlag(actor, "circleDuelTarget", "set", tgt?.name || "Чемпион врага");
  await setChargeSlot(actor, "atk", patch, `Круг Суда (${mode === "crit" ? "+1 Крит" : "+2 Pen"})`, engine.id);
  await applyEngineActiveEffect(actor, { name: `Круг Суда (${tgt ? tgt.name : "Поединок"})`, rounds: 10, rerollRule: "Неотвратимость / сброс Знаков Приговора" }, { sourceName: spend.name, originUuid: actor.uuid, groupKey: "circleOfJudgement" });
  await postEngineCard(actor, engine, spend.name, [`Поединок <b>Круга Суда</b>${tgt ? ` против <b>${esc(tgt.name)}</b>` : ""}: <b>${mode === "crit" ? "Тяжесть Клинка (+1 Крит)" : "Пробитая Гордыня (+2 Pen)"}</b>.`], { footer: esc(engine.trait) });
  return { ok: true, sign: mode };
}

async function actKataStance(actor, engine, spend, opts = {}) {
  const idx = opts.stance !== undefined
    ? (typeof opts.stance === "number" ? opts.stance : { kaptaris: 0, dacatari: 1, rendax: 2 }[String(opts.stance).toLowerCase()] ?? 0)
    : _readEngineMode(actor, engine);
  const defs = [
    { key: "kaptaris", name: "Ка’та: Каптаракс (Оборона)", changes: [{ key: "wda.speed", value: -2 }], testMods: [{ scope: "parry", mod: 10 }, { scope: "ws", mod: 10, label: "Давление/Финт/Вольт" }], def: 10 },
    { key: "dacatari", name: "Ка’та: Дактарай (Штурм)", atkDmg: 2, grantedTraits: "+2 к Магнитуде Орд, распределение Swift Attack" },
    { key: "rendax", name: "Ка’та: Рендакс (Охота на титанов)", atkPen: 2, testMods: [{ scope: "evade", mod: -10, label: "Против посторонних врагов" }], grantedTraits: "+2 Pen и Felling (2) по Размеру 2+/технике" }
  ];
  const d = defs[Math.max(0, Math.min(defs.length - 1, idx))];
  await setEngineStateFlag(actor, "kataStance", "set", d.key);
  const aeRes = await applyEngineActiveEffect(actor, { ...d, rounds: 10 }, { sourceName: spend.name, originUuid: actor.uuid, groupKey: "kataStance" });
  if (d.def) await setChargeSlot(actor, "def", { def: d.def }, d.name, engine.id);
  if (d.atkDmg || d.atkPen) await setChargeSlot(actor, "atk", { atkDmg: d.atkDmg || 0, atkPen: d.atkPen || 0, atkChar: "ws" }, d.name, engine.id);
  await postEngineCard(actor, engine, spend.name, [`Принята Высшая Стойка: <b>${esc(d.name)}</b>.`], { footer: esc(engine.trait) });
  return { ok: true, stance: d.key, effect: aeRes.effect };
}

async function actAllarusBallistus(actor, engine, spend, opts = {}, helpers = {}) {
  const left = await _spendCounter(helpers, 1);
  if (left === null) return { blocked: "noCharge" };
  const thr = charTotal(actor, "bs") + (Number(opts.mod) || 0) + evaluateFatiguePenalty(actor, "bs").penalty;
  const rHit = await rollD100();
  const ev = evalTest(rHit.total, thr, testOpts(actor, "bs"));
  const rolls = [rHit];
  const lines = [`Залп «Баллистус» (BS ${thr}): <b>${rHit.total}</b> — ${ev.success ? `<span class="roll-success">Попадание (+${ev.deg})</span>` : `<span class="roll-failure">Промах (−${ev.deg})</span>`}.`];
  let dmg = 0;
  if (ev.success) {
    const rDmg = await new Roll("1d10 + 4").evaluate();
    rolls.push(rDmg);
    dmg = Number(rDmg.total) || 0;
    lines.push(`Урон: <b>${dmg} X</b> (Blast, Pen 4). Рассеивающий Залп: враги Размера ≤1 проходят A+0/W+0 или теряют Свободные Атаки/Bodyguard.`);
  }
  await postEngineCard(actor, engine, spend.name, lines, { rolls, footer: `Зарядов осталось: ${left}.` });
  return { ok: true, hit: ev.success, dmg, left };
}

async function actConfessorSeal(actor, engine, spend, opts = {}) {
  const skill = opts.skill === "scrutiny" ? "scrutiny" : "charm";
  const rolls = [];
  const { r, ev, thr } = await runEngineSkillRoll(actor, { skill, char: skill === "scrutiny" ? "per" : "fel", mod: 0 }, rolls);
  const tgt = opts.targetActor || firstTargetActor()?.actor || actor;
  const lines = [`Исповедь (${skill} ${thr}): <b>${r.total}</b> — ${ev.success ? `<span class="roll-success">Успех (+${ev.deg})</span>` : `<span class="roll-failure">Провал (−${ev.deg})</span>`}.`];
  if (ev.success && canEditActor(tgt)) {
    const hasInsField = tgt.type === "character" && tgt.system?.insanity && typeof tgt.system.insanity === "object";
    const curIns = hasInsField ? (Number(tgt.system.insanity.value) || 0) : 0;
    if (hasInsField && curIns > 0 && typeof tgt.update === "function") {
      await tgt.update({ "system.insanity.value": curIns - 1 });
      lines.push(`Снято 1 Безумие у <b>${esc(tgt.name)}</b>: <b>${curIns} → ${curIns - 1}</b>.`);
    } else if (!hasInsField) {
      await setEngineStateFlag(tgt, "confessorPenanceCleared", "set", true);
      lines.push(`Исповедь зафиксирована для <b>${esc(tgt.name)}</b> (снижение стресса/безумия по решению ГМа).`);
    }
    await applyEngineActiveEffect(tgt, { name: "Епитимья Исповедника (+10 Страх/Одержимость/Порча)", rounds: 20, testMods: [{ scope: "wp", mod: 10, label: "Страх, Одержимость, Порча" }] }, { sourceName: spend.name, originUuid: actor.uuid });
    lines.push(`На <b>${esc(tgt.name)}</b> наложена <b>Епитимья (+10 W)</b>.`);
  }
  await postEngineCard(actor, engine, spend.name, lines, { rolls, footer: esc(engine.trait) });
  return { ok: true, ev, target: tgt.name };
}

async function actImagifierTale(actor, engine, spend, opts = {}) {
  const idx = opts.tale !== undefined
    ? (typeof opts.tale === "number" ? opts.tale : { warrior: 0, stoic: 1, holy: 2 }[String(opts.tale).toLowerCase()] ?? 0)
    : _readEngineMode(actor, engine);
  const radius = Math.max(1, charBonus(actor, "wp")) * 3;
  const defs = [
    { key: "warrior", name: "Сказание Воительницы (+1 урон ближн.)", atkDmg: 1, grantedTraits: "+1 к S.b в урон ближнего боя" },
    { key: "stoic", name: "Сказание Стойкой (−1 входящий Pen)", changes: [{ key: "wda.armour.all", value: 1 }], grantedTraits: "Снижение входящего Pen на 1 (мин. 0)" },
    { key: "holy", name: "Сказание Праведницы (+10 Мораль/Страх)", mentalDef: 10, testMods: [{ scope: "fear", mod: 10, label: "Мораль, Страх, Подавление" }] }
  ];
  const d = defs[Math.max(0, Math.min(defs.length - 1, idx))];
  await setEngineStateFlag(actor, "imagifierTale", "set", d.key);
  const tgt = opts.targetActor || firstTargetActor()?.actor || actor;
  if (canEditActor(tgt)) await applyEngineActiveEffect(tgt, { ...d, rounds: 10 }, { sourceName: spend.name, originUuid: actor.uuid, groupKey: "imagifierTale" });
  if (d.atkDmg) await setChargeSlot(actor, "atk", { atkDmg: d.atkDmg, atkChar: "ws" }, d.name, engine.id);
  if (d.mentalDef) await setChargeSlot(actor, "mentalDef", { mentalDef: d.mentalDef }, d.name, engine.id);
  await postEngineCard(actor, engine, spend.name, [`Провозглашено <b>${esc(d.name)}</b> (${radius} м, цель: <b>${esc(tgt.name)}</b>).`], { footer: esc(engine.trait) });
  return { ok: true, tale: d.key, radius };
}

async function actRepentiaAbsolution(actor, engine, spend, opts = {}) {
  const curW = Number(actor.system?.wounds?.value) || 0, maxW = Number(actor.system?.wounds?.max) || 0;
  const belowHalf = maxW > 0 && curW * 2 < maxW;
  const changes = [{ key: "wda.speed", value: 1 }, ...(belowHalf ? [{ key: "wda.char.s.unnatural", value: 2 }, { key: "wda.char.t.unnatural", value: 1 }] : [])];
  await applyEngineConditions(actor, { clear: ["pinned"] });
  const aeRes = await applyEngineActiveEffect(actor, {
    name: belowHalf ? "Жажда Искупления (+1 SPD, +2 Unn S, +1 Unn T)" : "Жажда Искупления (+1 SPD)",
    toggle: !opts.ignoreCrit, changes, grantedTraits: "Иммунитет к Подавлению и Шоку (без брони)"
  }, { sourceName: spend.name, originUuid: actor.uuid });
  const rolls = [];
  const lines = [aeRes.removed ? "Жажда Искупления снята." : `Активирована <b>${esc(aeRes.name)}</b> (Подавление сброшено).`];
  let critIgnored = false;
  if (opts.ignoreCrit) {
    const { r, ev, thr } = await runEngineSkillRoll(actor, { char: "wp", mod: 0 }, rolls);
    critIgnored = ev.success;
    lines.push(`Тест W+0 игнорирования Крита (${thr}): <b>${r.total}</b> — ${ev.success ? `<span class="roll-success">Крит проигнорирован!</span>` : `<span class="roll-failure">Провал</span>`}.`);
  }
  await postEngineCard(actor, engine, spend.name, lines, { rolls, footer: esc(engine.trait) });
  return { ok: true, belowHalf, active: aeRes.active, critIgnored };
}

async function actBoardingCadre(actor, engine, spend, opts = {}) {
  const tgt = opts.targetActor || firstTargetActor()?.actor || actor;
  const aeRes = await applyEngineActiveEffect(tgt, {
    name: "Абордажная Дружина (+10 атаки/Подавление)", toggle: true,
    testMods: [{ scope: "attack", mod: 10, label: "Абордажи и коридоры" }, { scope: "fear", mod: 10, label: "Подавление" }]
  }, { sourceName: spend.name, originUuid: actor.uuid });
  await postEngineCard(actor, engine, spend.name, [aeRes.removed ? `Режим <b>Абордажная Дружина</b> снят с <b>${esc(tgt.name)}</b>.` : `<b>Абордажная Дружина</b> активна на <b>${esc(tgt.name)}</b> (+10 атаки/Подавление).`], { footer: esc(engine.trait) });
  return { ok: true, active: aeRes.active };
}

async function actVoidMasterHeart(actor, engine, spend, opts = {}) {
  const focus = _nextCycleMode(actor, "voidHeartFocus", ["helm", "gunnery", "augury"], opts.focus);
  const defs = {
    helm: { name: "Сердце Корабля: Штурвал (+10 Operate/Navigation)", testMods: [{ scope: "operate", mod: 10 }, { scope: "navigation", mod: 10 }] },
    gunnery: { name: "Сердце Корабля: Канонада (+10 BS орудий)", testMods: [{ scope: "bs", mod: 10, label: "Корабельные орудия" }] },
    augury: { name: "Сердце Корабля: Авгурия (+10 Awareness/Scrutiny)", testMods: [{ scope: "awareness", mod: 10 }, { scope: "scrutiny", mod: 10 }] }
  };
  const d = defs[focus] || defs.helm;
  await setEngineStateFlag(actor, "voidHeartFocus", "set", focus);
  const aeRes = await applyEngineActiveEffect(actor, { ...d, rounds: 10, rerollRule: "1/бой переброс теста корабля" }, { sourceName: spend.name, originUuid: actor.uuid, groupKey: "voidMasterHeart" });
  await postEngineCard(actor, engine, spend.name, [`Фокус мостика: <b>${esc(d.name)}</b>.`], { footer: esc(engine.trait) });
  return { ok: true, focus, effect: aeRes.effect };
}

async function actPrimarisCollar(actor, engine, spend) {
  const fat = await addFatigue(actor, 1);
  const dmgRoll = await new Roll("1d5").evaluate();
  const dmg = Math.max(1, Number(dmgRoll.total) || 1);
  const resD = await applyUnsoakableDamage(actor, dmg);
  await setChargeSlot(actor, "psy", { psyPhen: -20, noWarpShockBelow75: true }, "Ошейник Сдерживания", engine.id);
  const nextUsed = await incCombatUse(actor, "primaris_collar");
  await postEngineCard(actor, engine, spend.name, [
    `Усталость: <b>${fat.before}→${fat.after}/${fat.max}</b> · Урон в голову: <b>${dmg} E</b>${resD ? ` (Раны ${resD.prevV}→${resD.value})` : ""}.`,
    `Ошейник гасит Феномен 1–74 без Варп-Шока либо бросает Прорыв дважды (выбирая меньшее).`
  ], { rolls: [dmgRoll], footer: `${esc(engine.trait)} · ${nextUsed}/2 за бой.` });
  return { ok: true, dmg, used: nextUsed };
}

async function actSisterNullBurst(actor, engine, spend, opts = {}, helpers = {}) {
  const left = await _spendCounter(helpers, 1);
  if (left === null) return { blocked: "noCharge" };
  const used = await incCombatUse(actor, "sister_null_burst");
  const lines = [];
  if (used >= 2) { const fat = await addFatigue(actor, 2); lines.push(`2-й Выброс за бой: Усталость <b>${fat.before}→${fat.after}/${fat.max}</b>.`); }
  const wb = Math.max(1, charBonus(actor, "wp")), penalty = -(wb * 5);
  await applyEngineActiveEffect(actor, { name: `Фокусированный Выброс (${(wb * 4.5).toFixed(1)} м)`, rounds: 1, grantedTraits: `Развеивает психосилы; демонам Warp Instability ${penalty}` }, { sourceName: spend.name, originUuid: actor.uuid });
  const tgt = opts.targetActor || firstTargetActor()?.actor;
  if (tgt && canEditActor(tgt)) {
    await applyEngineActiveEffect(tgt, { name: `Подавление Нуль-Выбросом (${penalty})`, rounds: 1, testMods: [{ scope: "wp", mod: penalty, label: "Warp Instability / психосила" }] }, { sourceName: spend.name, originUuid: actor.uuid });
    lines.push(`Цель <b>${esc(tgt.name)}</b> получила <b>${penalty}</b> на Warp Instability / удержание сил.`);
  }
  lines.push(`Зона: круг <b>${(wb * 4.5).toFixed(1)} м</b> или луч <b>${wb * 5}×3 м</b> · Warp Instability <b>${penalty}</b> (осталось: ${left}).`);
  await postEngineCard(actor, engine, spend.name, lines, { footer: esc(engine.trait) });
  return { ok: true, penalty, used, left };
}

async function actDominusAutosimulacra(actor, engine, spend, opts = {}) {
  const mode = opts.mode || (opts.targetActor || firstTargetActor() ? "jam" : "heal");
  if (mode === "heal") {
    const ib = Math.max(1, charBonus(actor, "int")), used = getCombatUse(actor, "dominus_heal");
    if (used >= ib) { globalThis.ui?.notifications?.warn?.(`Лимит Автосимулякры (${ib}/бой) исчерпан.`); return { blocked: "limit" }; }
    const h = healCriticalThenWoundsPatch(actor.system || {}, 1);
    if (Object.keys(h.updates).length) await actor.update(h.updates);
    const nextUsed = await incCombatUse(actor, "dominus_heal");
    await postEngineCard(actor, engine, "Полевая Автосимулякра", [`Восстановлена <b>+1 Рана</b> (${h.prevWounds}→${h.nextWounds}). Использовано: ${nextUsed}/${ib}.`], { footer: esc(engine.trait) });
    return { ok: true, mode: "heal", healed: 1, used: nextUsed };
  }
  const rolls = [], extra = [];
  const opp = await runEngineOpposedCheck(actor, {
    actorSkill: "techUse", actorChar: "int", targetSkill: "techUse", targetChar: "int",
    label: "Тактическое Глушение (Tech-Use vs Tech-Use/W/S)",
    onWinAe: { name: "Тактическое Глушение (−10 WS/BS/A)", rounds: 1, changes: [{ key: "wda.char.ws.mod", value: -10 }, { key: "wda.char.bs.mod", value: -10 }, { key: "wda.char.ag.mod", value: -10 }] },
    onWinNote: "Машина теряет 1 ОД (весь Ход при 3+ Усп.), силовая броня получает −10 WS/BS/A.", emitButton: true
  }, opts, rolls, extra);
  await postEngineCard(actor, engine, "Тактическое Глушение", extra, { rolls, footer: esc(engine.trait) });
  return { ok: true, mode: "jam", won: opp.won };
}

async function actDoctrinaWafer(actor, engine, spend, opts = {}) {
  const idx = opts.wafer !== undefined
    ? (typeof opts.wafer === "number" ? opts.wafer : { protector: 0, conqueror: 1, aegis: 2 }[String(opts.wafer).toLowerCase()] ?? 0)
    : _readEngineMode(actor, engine);
  const defs = [
    { key: "protector", name: "Пластина Кортекса: Протектор", changes: [{ key: "wda.char.bs.mod", value: 10 }], grantedTraits: "SPD 0, Auto-Stabilized, сектор 90°, +1 RoF / переброс BS" },
    { key: "conqueror", name: "Пластина Кортекса: Завоеватель", changes: [{ key: "wda.char.ws.mod", value: 10 }, { key: "wda.speed", value: 2 }], testMods: [{ scope: "bs", mod: -10 }, { scope: "dodge", mod: -10 }], weaponBuff: { enabled: true, damageMod: 2 } },
    { key: "aegis", name: "Пластина Кортекса: Эгида", changes: [{ key: "wda.armour.all", value: 2 }], testMods: [{ scope: "wp", mod: 20, label: "Подавление" }, { scope: "athletics", mod: 20, label: "Сбивание с ног" }] }
  ];
  const d = defs[Math.max(0, Math.min(defs.length - 1, idx))];
  const tgt = opts.targetActor || firstTargetActor()?.actor || actor;
  await setEngineStateFlag(actor, "doctrinaWafer", "set", d.key);
  if (canEditActor(tgt)) await applyEngineActiveEffect(tgt, { ...d, rounds: 20 }, { sourceName: spend.name, originUuid: actor.uuid, groupKey: "doctrinaWafer" });
  await postEngineCard(actor, engine, spend.name, [`Активирована <b>${esc(d.name)}</b> на <b>${esc(tgt.name)}</b>.`], { footer: esc(engine.trait) });
  return { ok: true, wafer: d.key, target: tgt.name };
}

async function actDatasmithRepair(actor, engine, spend, opts = {}) {
  const tgt = opts.targetActor || firstTargetActor()?.actor || actor;
  const rolls = [];
  const { r, ev, thr } = await runEngineSkillRoll(actor, { skill: "techUse", char: "int", mod: 0 }, rolls);
  const lines = [`Полевой Ремонт (Tech-Use ${thr}): <b>${r.total}</b> — ${ev.success ? `<span class="roll-success">Успех (+${ev.deg})</span>` : `<span class="roll-failure">Провал (−${ev.deg})</span>`}.`];
  let healed = 0;
  if (ev.success && canEditActor(tgt)) {
    if (opts.mode === "clearStun") {
      await applyEngineConditions(tgt, { clear: ["stunned"] });
      lines.push(`Снято Оглушение / Haywire ≤4 с <b>${esc(tgt.name)}</b>.`);
    } else {
      const hRoll = await new Roll("1d5").evaluate();
      rolls.push(hRoll);
      healed = (Number(hRoll.total) || 1) + ev.deg;
      const h = healCriticalThenWoundsPatch(tgt.system || {}, healed);
      if (Object.keys(h.updates).length) await tgt.update(h.updates);
      lines.push(`Отремонтировано <b>+${healed}</b> Ран (1d5 + ${ev.deg} Усп.) на <b>${esc(tgt.name)}</b> (${h.prevWounds}→${h.nextWounds}).`);
    }
  }
  await postEngineCard(actor, engine, spend.name, lines, { rolls, footer: esc(engine.trait) });
  return { ok: true, ev, healed };
}

async function actVindicareExitus(actor, engine, spend, opts = {}) {
  const order = ["shieldbreaker", "turbopenetrator", "hellfire", "pistol"];
  const round = _nextCycleMode(actor, "exitusRound", order, opts.round);
  const defs = {
    shieldbreaker: { label: "Shieldbreaker (игнор полей, +4 Pen)", patch: { atkPen: 4, atkChar: "bs" }, wb: { penMod: 4 } },
    turbopenetrator: { label: "Turbopenetrator (+5 Pen, +1d10)", patch: { atkPen: 5, atkDice: 1, atkChar: "bs" }, wb: { penMod: 5 } },
    hellfire: { label: "Hellfire (Toxic 3, +3 урон)", patch: { atkDmg: 3, atkChar: "bs" }, wb: { damageMod: 3, addProps: [{ key: "toxic", rating: 3 }] } },
    pistol: { label: "Выхватывание Exitus Pistol (без −20 в рукопашной)", patch: { atkHit: 20, atkChar: "bs" }, wb: {} }
  };
  const d = defs[round] || defs.shieldbreaker;
  await setEngineStateFlag(actor, "exitusRound", "set", round);
  await setChargeSlot(actor, "atk", d.patch, `Экзитус: ${d.label}`, engine.id);
  await applyEngineActiveEffect(actor, { name: `Владыка Экзитуса: ${d.label}`, rounds: 2, weaponBuff: d.wb }, { sourceName: spend.name, originUuid: actor.uuid, groupKey: "vindicareExitus" });
  await postEngineCard(actor, engine, spend.name, [`Дослан спецпатрон / режим: <b>${esc(d.label)}</b>.`], { footer: esc(engine.trait) });
  return { ok: true, round };
}

async function actCulexusEtherium(actor, engine, spend, opts = {}) {
  const order = ["compressed", "semi", "full"];
  const cur = String(actor.getFlag?.(SYS, "lengState")?.etheriumMode || "full");
  const next = opts.mode && order.includes(opts.mode) ? opts.mode : order[(order.indexOf(cur) + 1) % order.length];
  const defs = {
    compressed: { name: "Эфириум: Сверхсжатие (−20 атакам с душой)", def: 20, testMods: [{ scope: "evade", mod: 20, label: "Сверхсжатие (≤3 м)" }] },
    semi: { name: "Эфириум: Полусжатый (−20 стрельбе >10 м)", def: 10, testMods: [{ scope: "dodge", mod: 10, label: "Полусжатый Эфириум" }] },
    full: { name: "Эфириум: Полная аура (Fear 2/3, подавление Варпа)", fearRating: 2, fearAura: true, changes: [{ key: "wda.fear", value: 2, mode: 4 }] }
  };
  const d = defs[next];
  await setEngineStateFlag(actor, "etheriumMode", "set", next);
  const aeRes = await applyEngineActiveEffect(actor, { ...d, rounds: 10 }, { sourceName: spend.name, originUuid: actor.uuid, groupKey: "culexusEtherium" });
  if (d.def) await setChargeSlot(actor, "def", { def: d.def }, d.name, engine.id);
  await postEngineCard(actor, engine, spend.name, [`Аура Эфириума: <b>${esc(d.name)}</b>.`], { footer: esc(engine.trait) });
  return { ok: true, mode: next, effect: aeRes.effect };
}

async function actCulexusDrain(actor, engine, spend, opts = {}) {
  const charges = await setEngineStateFlag(actor, "animusCharges", "inc", 5, 50);
  const tgt = opts.targetActor || firstTargetActor()?.actor;
  const rolls = [], lines = [`Заряды Animus Speculum: <b>+5 → ${charges} / 50</b>.`];
  let drained = false;
  if (tgt) {
    const thr = charTotal(tgt, "wp") - 10;
    const r = await rollD100();
    rolls.push(r);
    drained = !evalTest(r.total, thr, testOpts(tgt, "wp")).success;
    lines.push(`Опустошение Ведьмы по <b>${esc(tgt.name)}</b> (W−10=${thr}): <b>${r.total}</b> — ${drained ? `<span class="roll-success">Провал цели!</span>` : `Устояла`}.`);
    if (drained && canEditActor(tgt)) {
      await applyEngineActiveEffect(tgt, { name: "Опустошение Ведьмы (−1 тPR / −10 Warp Instability)", rounds: 3, changes: [{ key: "wda.pr", value: -1 }], testMods: [{ scope: "wp", mod: -10, label: "Warp Instability" }] }, { sourceName: spend.name, originUuid: actor.uuid });
    }
  }
  await postEngineCard(actor, engine, spend.name, lines, { rolls, footer: esc(engine.trait) });
  return { ok: true, charges, drained };
}

async function actVerispexDossier(actor, engine, spend, opts = {}, helpers = {}) {
  const clues = opts.clues !== undefined ? Number(opts.clues) : (helpers.getValue ? helpers.getValue() : 2);
  const mod = clues >= 4 ? 20 : (clues >= 2 ? 10 : 0);
  const lines = [`Подтверждённых Улик: <b>${clues}</b>.`];
  if (mod > 0) {
    await applyEngineActiveEffect(actor, {
      name: `Досье Верипекса (+${mod} допрос / +20 Ордер)`, rounds: 20,
      testMods: [{ scope: "interrogate", mod }, { scope: "scrutiny", mod }, { scope: "intimidate", mod }, { scope: "scholasticLore", mod: 20, label: "Запрос Ордера" }]
    }, { sourceName: spend.name, originUuid: actor.uuid });
    lines.push(`Применён бонус <b>+${mod}</b> к Interrogate/Scrutiny/Intimidate и <b>+20</b> к запросу Ордера.`);
    const tgt = opts.targetActor || firstTargetActor()?.actor;
    if (tgt && canEditActor(tgt)) {
      await applyEngineActiveEffect(tgt, { name: `Уличён Досье (−${mod} Deceive)`, rounds: 20, testMods: [{ scope: "deceive", mod: -mod }] }, { sourceName: spend.name, originUuid: actor.uuid });
      lines.push(`Подозреваемый <b>${esc(tgt.name)}</b>: <b>−${mod}</b> к Deceive.`);
    }
  } else { lines.push("Нужно минимум 2 Подтверждённые Улики."); }
  await postEngineCard(actor, engine, spend.name, lines, { footer: esc(engine.trait) });
  return { ok: true, clues, mod };
}

async function actDetectiveFlashBadge(actor, engine, spend, opts = {}) {
  await setEngineStateFlag(actor, "detectiveCoverActive", "set", false);
  await setEngineStateFlag(actor, "badgeRevealReady", "set", true);
  const hasReveal = hasTalent(actor, /Badge\s+Reveal|Сорвать\s+Маску/i);
  const lines = [`Предъявлен <b>Значок Адептус Арбитрес</b>! Полномочия и вызов патруля восстановлены.`];
  if (hasReveal) {
    await setChargeSlot(actor, "atk", { atkHit: 30 }, "Сорвать Маску (+30 без Избегания)", engine.id);
    lines.push(`Талант <b>Сорвать Маску</b>: первая атака в ≤10 м получает <b>+30 к попаданию</b> без Избегания.`);
  }
  const targets = opts.targetActor ? [opts.targetActor] : allTargetActors().map(t => t.actor);
  for (const t of targets) {
    if (!canEditActor(t)) continue;
    await applyEngineActiveEffect(t, { name: "Шок от Значка Арбитра (Fear 1, −3 Инициатива)", rounds: 1, changes: [{ key: "wda.init", value: -3 }] }, { sourceName: spend.name, originUuid: actor.uuid });
    lines.push(`→ <b>${esc(t.name)}</b>: тест Страха (1) и <b>−3 к Инициативе</b>.`);
  }
  if (!targets.length) lines.push(`Преступники с меньшим Inf в 15 м проходят тест <b>Страха (1)</b> и получают <b>−3 к Инициативе</b>.`);
  await postEngineCard(actor, engine, spend.name, lines, { footer: esc(engine.trait) });
  return { ok: true, hasReveal, affected: targets.length };
}

export const WAVE5_ACTION_HANDLERS = Object.freeze({
  w5_paladin_seal_rift: actPaladinSealRift,
  w5_paladin_reflected_storm: actPaladinReflectedStorm,
  w5_paladin_banish_name: actPaladinBanishName,
  w5_watch_protocol: actWatchProtocol,
  w5_watch_ammo: actWatchAmmo,
  w5_circle_of_judgement: actCircleOfJudgement,
  w5_kata_stance: actKataStance,
  w5_allarus_ballistus: actAllarusBallistus,
  w5_confessor_seal: actConfessorSeal,
  w5_imagifier_tale: actImagifierTale,
  w5_repentia_absolution: actRepentiaAbsolution,
  w5_boarding_cadre: actBoardingCadre,
  w5_void_master_heart: actVoidMasterHeart,
  w5_primaris_collar: actPrimarisCollar,
  w5_sister_null_burst: actSisterNullBurst,
  w5_dominus_autosimulacra: actDominusAutosimulacra,
  w5_doctrina_wafer: actDoctrinaWafer,
  w5_datasmith_repair: actDatasmithRepair,
  w5_vindicare_exitus: actVindicareExitus,
  w5_culexus_etherium: actCulexusEtherium,
  w5_culexus_drain: actCulexusDrain,
  w5_verispex_dossier: actVerispexDossier,
  w5_detective_flash_badge: actDetectiveFlashBadge
});
