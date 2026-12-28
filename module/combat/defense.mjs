import { nextModifier,skillRoll } from "../necrons/reactions.mjs";
import { bloodDancer } from "../elite/wych.mjs";
import { talentTestMods } from "../constants/talent-mechanics.mjs";
import { evaluateFatiguePenalty } from "../helpers/fatigue.mjs";
import { safeUuidSync } from "../helpers/actor-resolve.mjs";
import { SKILL_RANKS }    from "../constants/characteristics.mjs";
import { MELEE_STANCES, BALANCE_PARRY_MOD, weaponEffectiveBalance } from "../constants/combat.mjs";
import { qualityEffects } from "../constants/quality.mjs";
import { handWeaponIds }  from "./hand-shield.mjs";
import { _degWord }       from "../helpers/utils.mjs";
import { evalTest, testOpts, testNotes } from "../helpers/test.mjs";
import { resolveWeaponPropsList, aggregateAuto } from "./weapon-properties.mjs";
import { getModEffects, mergeWeaponPropEntries }  from "./weapon-mods.mjs";
import { rollIcon }       from "../constants/roll-icons.mjs";
import { getCommandModifiers } from "./command.mjs";
import { consumeFeintBlock } from "./maneuver-opposed.mjs";
import { chatMode, applyChatMode } from "../helpers/utils.mjs";
import { esc } from "../helpers/html.mjs";
import { checkFrenzyReactionBlock } from "../automation/combat/reactions/spend-math.mjs";
import { weaponCanParryFlexible } from "../weapons/aeldari-drukhari.mjs";

// ─── Избегание (стр. 33) ──────────────────────────────────────────────────────
// Уклонение/Парирование — НЕ встречный тест: после попадания цель бросает
// Dodge(A)/Parry(WS); при Успехе попадание становится промахом. Против атаки с
// несколькими попаданиями каждый Успех отменяет одно попадание (от Cheap Shot —
// по 2 Успеха за попадание). Крит. Успех атаки даёт −30 (приходит в extraMod).

/** Сколько попаданий отменено и HTML-итог. hits — попаданий в атаке. */
export function evasionOutcome(test, hits = 1, cost = 1, verb = "Уклонение", grouped = false) {
  hits = Math.max(1, Number(hits) || 1);
  cost = Math.max(1, Number(cost) || 1);
  if (!test.success) {
    return { evaded: 0, html: `<span class="roll-failure">${verb} провалено — ${test.deg} ${_degWord(test.deg)}. Попадания проходят.</span>` };
  }
  const evaded = grouped && test.deg >= cost ? hits : Math.min(hits, Math.floor(test.deg / cost));
  const left   = hits - evaded;
  const costNote = cost > 1 ? ` (по ${cost} Успеха за попадание — Запрещённый Приём)` : "";
  if (evaded <= 0) {
    return { evaded, html: `<span class="roll-failure">${rollIcon("warn","#ffb84d")}${verb} удалось (${test.deg} ${_degWord(test.deg)}), но Успехов не хватает ни на одно попадание${costNote}.</span>` };
  }
  if (left === 0) {
    return { evaded, html: `<span class="roll-success">${verb} успешно — ${test.deg} ${_degWord(test.deg)}! ${hits > 1 ? `Отменены все ${hits} попадания.` : "Атака промахивается."}</span>` };
  }
  return { evaded, html: `<span class="roll-success">${verb} успешно — ${test.deg} ${_degWord(test.deg)}: отменено ${evaded} из ${hits} попаданий${costNote}, проходит ${left}.</span>` };
}

/** Общие ситуативные модификаторы Избегания защищающегося. */
function _evadeSituational(actor, charKey, skillKey = "") {
  const parts = [];
  let mod = 0;
  // Таланты (реестр механик): безусловные — в порог, ситуативные — подсказкой.
  const tips = [];
  let advCount = 0;
  let disCount = 0;
  let bonusDeg = 0;
  let degX2 = false;
  if (skillKey && (actor.type === "character" || actor.type === "daemon" || actor.type === "demonPrince")) {
    for (const t of talentTestMods(actor, { skillKey, charKey })) {
      if (t.auto) {
        if (t.mod) { mod += t.mod; parts.push(`${t.talent} ${t.mod >= 0 ? "+" : ""}${t.mod}`); }
        if (t.adv) { advCount++; parts.push(`${t.talent} (Преим.)`); }
        if (t.dis) { disCount++; parts.push(`${t.talent} (Помеха)`); }
        if (t.deg) { bonusDeg += Number(t.deg) || 0; parts.push(`${t.talent} (+${t.deg} СУ)`); }
        if (t.degX2) { degX2 = true; parts.push(`${t.talent} (СУ×2)`); }
      } else if (t.mod || t.adv || t.dis || t.deg) {
        const eff = [
          t.mod ? `${t.mod >= 0 ? "+" : ""}${t.mod}` : "",
          t.adv ? "Преим." : "",
          t.dis ? "Помеха" : "",
          t.deg ? `+${t.deg} СУ` : ""
        ].filter(Boolean).join(", ");
        tips.push(`${t.label} (${eff})`);
      }
    }
  }
  const c = actor.system.conditions || {};
  // Усталость: −10 на все тесты, кроме T/Inf/Cor (стр. 43). Tireless / Mental Fortitude / Feast of Fear / Stuff of Nightmares.
  const fatEval = evaluateFatiguePenalty(actor, charKey);
  if (fatEval.penalty !== 0) { mod += fatEval.penalty; parts.push(`усталость ${fatEval.penalty >= 0 ? "+" : "−"}${Math.abs(fatEval.penalty)}`); }
  // Лежачий: −20 на WS и Dodge (стр. 32)
  if (c.prone) { mod -= 20; parts.push("лежит −20"); }
  // Ослеплён (стр. 43): −30 на физические Избегания (WS/Dodge).
  if (c.blinded) { mod -= 30; parts.push("ослеплён −30"); }
  let parrySizeBonus = 0;
  // Командование (стр. 51–52): Прикрытие (+Усп×3), Общая Команда: Избегания, Воодушевление, Личная Команда.
  try {
    const cmd = getCommandModifiers(actor, { kind: "evade", skillKey });
    if (cmd.evadeBonus > 0) {
      mod += cmd.evadeBonus;
      parts.push(`Командование +${cmd.evadeBonus}${cmd.evadeSources.length ? ` (${cmd.evadeSources.join(", ")})` : ""}`);
    }
    if (cmd.parrySizeBonus > 0 && skillKey === "parry") {
      parrySizeBonus = cmd.parrySizeBonus;
      tips.push(`Прикрытие: можно Парировать врагов на +${cmd.parrySizeBonus} Размер больше`);
    }
    if (cmd.coverReactionShare) tips.push("Прикрытие: можно использовать Реакции/Отскок соратников в 3 м (с их разрешения)");
  } catch (e) { console.warn("warhammer-dbc | evade command modifiers:", e); }
  const mode = (advCount > 0 && disCount === 0) ? "adv" : ((disCount > 0 && advCount === 0) ? "dis" : "normal");
  return { mod, parts, tips, parrySizeBonus, mode, bonusDeg, degX2 };
}

/** Пилот/мехвод для защитных бросков Шагохода (DoomBC Machines, стр. 3). */
function walkerPilot(vehicle) {
  const crew = Array.isArray(vehicle.system?.stations) ? vehicle.system.stations : [];
  const seat = ["pilot", "driver", "commander"].map(r => crew.find(s => s.role === r && s.uuid)).find(Boolean);
  if (!seat) return null;
  const doc = safeUuidSync(seat.uuid);
  const op = doc?.actor ?? doc;
  return op && op !== vehicle ? op : null;
}

export async function _performDodge(actor, extraMod = 0, hits = 1, cost = 1, grouped = false, { attacker = null, messageId = "" } = {}) {
  const isWalker = actor.type === "vehicle";
  let roller = actor;
  let walkerPen = 0;
  const walkerParts = [];
  if (isWalker) {
    if (!actor.system?.derived?.walker) {
      return ui.notifications.warn(`${actor.name}: обычная техника использует Вираж (Operate − Размер×10), а не Уклонение.`);
    }
    const pilot = walkerPilot(actor);
    if (!pilot) return ui.notifications.warn(`${actor.name}: назначьте Пилота на место экипажа для Уклонения Шагохода.`);
    roller = pilot;
    const wSizePen = -(Number(actor.system?.derived?.sizeTotal ?? actor.system?.sizeTotal ?? actor.system?.size) || 0) * 10;
    const wDmgPen = Number(actor.system.derived?.damagePenalty) || 0;
    walkerPen = wSizePen + wDmgPen;
    walkerParts.push(`пилот ${esc(pilot.name)}`);
    if (wSizePen) walkerParts.push(`размер Шагохода ${wSizePen}`);
    if (wDmgPen) walkerParts.push(`поврежд. ${wDmgPen >= 0 ? "+" : ""}${wDmgPen}`);
  }
  const c = roller.system.conditions || {};
  if (c.stunned || c.unconscious || c.helpless || c.stupor) {
    return ui.notifications.warn(`${roller.name} не может совершать Реакции (Оглушён / Беспомощен / Ступор / без сознания).`);
  }
  const dodgeFrenzyErr = checkFrenzyReactionBlock(roller, "dodge");
  if (dodgeFrenzyErr) return ui.notifications.warn(`${roller.name}: ${dodgeFrenzyErr}`);
  if (!isWalker) {
    const feintChk = await consumeFeintBlock(roller, attacker, { matchAny: !attacker, messageId });
    if (feintChk.blocked) {
      ui.notifications?.warn(`${roller.name}: ${feintChk.reason}`);
      return { ok: false, blockedByFeint: true, reason: feintChk.reason };
    }
  }
  if (!isWalker && (roller.system?.absorption?.noDodge || roller.system?.armorNoDodge)) {
    return ui.notifications.warn(`${roller.name}: броня запрещает Уклонение.`);
  }
  const agTotal    = roller.system.characteristics?.ag?.total ?? 0;
  const dodgeSkill = roller.system.skills?.dodge;
  const rankBonus  = SKILL_RANKS[dodgeSkill?.rank ?? "untrained"]?.bonus ?? -20;
  const skillMisc  = Number(dodgeSkill?.miscBonus) || 0;
  const stance     = isWalker ? "standard" : (roller.system.meleeStance || "standard");
  const stBonus    = isWalker ? 0 : (MELEE_STANCES[stance]?.dodgeBonus ?? 0);
  const armorAgiMod = isWalker ? 0 : (roller.system.armorQualityMods?.agiMod ?? 0);
  // Клонирующее Поле / Голо-Поле Эльдар / Рассеивающее Поле брони (Nimble).
  const cloneBonus = isWalker ? 0 : (roller.system.cloneField?.bonus ?? 0);
  const holoBonus  = isWalker ? 0 : (roller.system.holoField?.dodgeBonus ?? 0);
  const fieldNimbleBonus = isWalker ? 0 : (Number(roller.system.fieldNimble) || 0);
  const sit        = _evadeSituational(roller, "ag", "dodge");
  const threshold  = agTotal + rankBonus + skillMisc + stBonus + armorAgiMod + walkerPen + extraMod + cloneBonus + holoBonus + fieldNimbleBonus + sit.mod + await nextModifier(roller);

  const test     = await skillRoll(roller,threshold, { ...testOpts(roller, "ag"), mode: sit.mode },true);
  if (test.success && sit.bonusDeg) test.deg += sit.bonusDeg;
  if (test.success && sit.degX2) test.deg *= 2;
  const rv       = test.roll.total;
  const out      = evasionOutcome(test, hits, cost, "Уклонение", grouped);
  const rollMode = chatMode();

  const modParts = [...walkerParts];
  if (rankBonus !== 0) modParts.push(rankBonus === -20 ? "не обучен −20" : `навык ${rankBonus >= 0 ? "+" : ""}${rankBonus}`);
  if (skillMisc !== 0) modParts.push(`мод. навыка ${skillMisc >= 0 ? "+" : ""}${skillMisc}`);
  if (stBonus   !== 0)   modParts.push(`стойка ${stBonus >= 0 ? "+" : ""}${stBonus}`);
  if (armorAgiMod !== 0) modParts.push(`броня (Poor.Q) ${armorAgiMod}`);
  if (extraMod  !== 0)   modParts.push(`атака ${extraMod >= 0 ? "+" : ""}${extraMod}`);
  if (cloneBonus !== 0)  modParts.push(`клон-поле +${cloneBonus}`);
  if (holoBonus !== 0)   modParts.push(`Голо-Поле +${holoBonus}`);
  if (fieldNimbleBonus !== 0) modParts.push(`Рассеивающее поле +${fieldNimbleBonus}`);
  modParts.push(...sit.parts);

  const messageData = applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `
      <div class="wh-roll-result">
        <div class="roll-header">${rollIcon("run")}Уклонение — ${esc(actor.name)}</div>
        <div class="roll-threshold">
          Ag: <b>${agTotal}</b>${modParts.length ? ` (${modParts.join(", ")})` : ""}
          → Порог: <b>${threshold}</b>${test.other != null ? ` · ${test.mode === "adv" ? "Преимущество" : "Помеха"} (второй: ${test.other})` : ""}
        </div>
        ${grouped ? `<div class="roll-threshold">Неизбежный · одиночный выстрел за ${cost} усп. без движения.</div>` : hits > 1 ? `<div class="roll-threshold" style="font-size:0.82em;color:var(--cog-phos-dim, #9fc2b0);">Попаданий в атаке: <b>${hits}</b> — каждый Успех отменяет одно${cost > 1 ? ` (×${cost})` : ""}</div>` : ""}
        <div class="roll-dice">Бросок: <b>${rv}</b></div>
        <div class="roll-outcome">${out.html}${testNotes(test)}</div>
        ${sit.tips?.length ? `<div class="roll-threshold" style="font-size:0.82em;">Можно учесть (решает ГМ): ${sit.tips.join("; ")}</div>` : ""}
      </div>`,
    rolls: test.rolls,
    sound: CONFIG.sounds.dice
  }, rollMode);

  await ChatMessage.create(messageData);
  return { ok: true, evaded: out.evaded, left: Math.max(0, (Number(hits) || 1) - out.evaded), test, actor, verb: "Уклонение" };
}

function _isKnifeWeapon(w) {
  if (!w) return false;
  return /(^|;)\s*Нож/.test(String(w.system?.special || ""))
    || w.system?.profileLabel === "Нож"
    || /Нож|Кинжал|Knife|Dagger|Мэн-Гош|Maine-?Gauche/i.test(String(w.name || ""));
}

/** Определяет боевые таланты Парирования (Crossblock, Maine-Gauche, Riposte, Deflect Shot, Blade Shield и др.). */
export function detectParryTalents(actor) {
  const raw = actor?.items;
  const items = !raw ? [] : (Array.isArray(raw) ? raw : (Array.isArray(raw.contents) ? raw.contents : [...raw]));
  const res = {
    crossblock: false,
    maineGauche: false,
    riposte: false,
    deflectShot: false,
    bladeShield: false,
    twoWeaponRanged: false,
    unarmedMaster: false,
    ultanesh: false
  };
  for (const i of items) {
    if (i?.type !== "talent") continue;
    const nm = String(i.name || "");
    if (/Crossblock|Крестов[а-яё]*\s+Блок/i.test(nm)) res.crossblock = true;
    if (/Maine-?Gauche|Мэн-?Гош/i.test(nm)) res.maineGauche = true;
    if (/Riposte|Рипост/i.test(nm)) res.riposte = true;
    if (/Deflect\s+Shot|Отбить\s+Выстрел/i.test(nm)) res.deflectShot = true;
    if (/Blade\s+Shield|Щит\s+Клинков/i.test(nm)) res.bladeShield = true;
    if (/Two\s+Weapon\s+Wielder\s*\(\s*(?:Ranged|Стрелков)|Владение\s+Двумя\s+Оружиями\s*\(\s*(?:Стрелков|Ranged)/i.test(nm)) res.twoWeaponRanged = true;
    if (/Unarmed\s+Master|Мастер\s+Безоружного/i.test(nm)) res.unarmedMaster = true;
    if (/Ultanesh\s+Technique|Техника\s+Ультанеша/i.test(nm)) res.ultanesh = true;
  }
  return res;
}

function _weaponParryStats(actor, weapon) {
  if (!weapon) return { balance: -1, balanceMod: -10, qTestMod: 0, defBonus: 0, modAtkBonus: 0, modParryBonus: 0, pwp: {}, modFx: {} };
  const modFx = getModEffects(actor, weapon);
  const hasBalanceSet = modFx.balanceSet !== "" && modFx.balanceSet !== null && modFx.balanceSet !== undefined && Number.isFinite(Number(modFx.balanceSet));
  const isMeleeLike = weapon.system?.weaponClass === "melee" || (weapon.system?.weaponClass === "thrown" && weapon.system?.weaponType !== "grenade");
  let balance;
  if (isMeleeLike) {
    if (hasBalanceSet) {
      const baseBal = parseInt(weapon.system?.balance ?? 0, 10) || 0;
      balance = weaponEffectiveBalance(weapon, { balanceMod: Number(modFx.balanceSet) - baseBal });
    } else {
      balance = weaponEffectiveBalance(weapon, { balanceMod: modFx.balanceMod || 0 });
    }
  } else {
    balance = hasBalanceSet
      ? Math.max(-2, Math.min(2, Number(modFx.balanceSet)))
      : ((weapon.system?.weaponClass === "pistol") ? -1 : -2);
  }
  const balanceKey = String(Math.max(-2, Math.min(2, balance)));
  const balanceMod = BALANCE_PARRY_MOD[balanceKey];
  const qTestMod = isMeleeLike ? (qualityEffects(weapon).auto.testMod || 0) : 0;
  const props = resolveWeaponPropsList(mergeWeaponPropEntries(weapon, modFx));
  const pwp = aggregateAuto(props);
  if (bloodDancer(actor, weapon)) pwp.powerField = true;
  const defBonus = (pwp.defensive ? 15 : 0) + (pwp.duelingWeapon ? 10 : 0);
  const modAtkBonus = Number(modFx.attackMod) || 0;
  const modParryBonus = Number(modFx.parryMod) || 0;
  return { balance, balanceMod, qTestMod, defBonus, modAtkBonus, modParryBonus, pwp, modFx };
}

/**
 * Расчёт бонусов парного Парирования (Crossblock, Maine-Gauche) и доступности Riposte.
 */
export function computeDualParryBonuses(actor, primaryWeapon, secondaryWeapon, { useCrossblock = true, maineGaucheImproved = false, offHandWeapon = null } = {}) {
  const talents = detectParryTalents(actor);
  const pStats = primaryWeapon ? _weaponParryStats(actor, primaryWeapon) : null;
  const sStats = secondaryWeapon ? _weaponParryStats(actor, secondaryWeapon) : null;

  let crossblockActive = false;
  let crossblockBonus = 0;
  let crossblockSizeBonus = 0;
  const crossblockParts = [];
  if (talents.crossblock && useCrossblock && primaryWeapon && secondaryWeapon && pStats && sStats && pStats.balance >= 0 && sStats.balance >= 0) {
    crossblockActive = true;
    crossblockSizeBonus = 1;
    const secBal = Math.max(0, Number(sStats.balanceMod) || 0);
    const secQ   = Math.max(0, Number(sStats.qTestMod) || 0);
    const secDef = Math.max(0, Number(sStats.defBonus) || 0);
    const secMod = Math.max(0, Number(sStats.modAtkBonus) || 0) + Math.max(0, Number(sStats.modParryBonus) || 0);
    crossblockBonus = secBal + secQ + secDef + secMod;
    if (secBal) crossblockParts.push(`баланс +${secBal}`);
    if (secQ)   crossblockParts.push(`качество +${secQ}`);
    if (secDef) crossblockParts.push(`свойства +${secDef}`);
    if (secMod) crossblockParts.push(`моды +${secMod}`);
  }

  let maineGaucheActive = false;
  let maineGaucheBonus = 0;
  const dualWielding = Boolean(primaryWeapon && (secondaryWeapon || offHandWeapon));
  const candidateKnife = [offHandWeapon, secondaryWeapon, primaryWeapon].find(w => _isKnifeWeapon(w)) || null;
  if (talents.maineGauche && dualWielding && candidateKnife) {
    const kStats = candidateKnife === primaryWeapon ? pStats : (candidateKnife === secondaryWeapon ? sStats : _weaponParryStats(actor, candidateKnife));
    const qRaw = String(candidateKnife.system?.quality || "common").toLowerCase();
    const isStrongParryKnife = Boolean(
      maineGaucheImproved
      || (kStats && (kStats.balance >= 1 || kStats.pwp?.defensive || kStats.pwp?.duelingWeapon))
      || qRaw === "best"
      || qRaw === "artisan"
    );
    maineGaucheActive = true;
    maineGaucheBonus = isStrongParryKnife ? 20 : 10;
  }

  return {
    talents,
    pStats,
    sStats,
    crossblockActive,
    crossblockBonus,
    crossblockSizeBonus,
    crossblockParts,
    maineGaucheActive,
    maineGaucheBonus,
    maineGaucheKnife: candidateKnife
  };
}

export async function _performParry(actor, extraMod = 0, hits = 1, cost = 1, {
  grouped = false,
  unarmedAttack = false,
  unarmedWarrior = false,
  attackerFlexible = false,
  attackerSize = null,
  attackerPowerField = false,
  attackerPowerFieldChance = 75,
  useCrossblock = true,
  maineGaucheImproved = false,
  rangedAttack = false,
  subsonicAttack = false,
  thrownGrenade = false,
  attackerPen = 0,
  attacker = null,
  messageId = ""
} = {}) {
  const isWalker = actor.type === "vehicle";
  let roller = actor;
  let walkerPen = 0;
  const walkerParts = [];
  if (isWalker) {
    if (!actor.system?.derived?.walker) {
      return ui.notifications.warn(`${actor.name}: Парирование доступно только Шагоходам.`);
    }
    const pilot = walkerPilot(actor);
    if (!pilot) return ui.notifications.warn(`${actor.name}: назначьте Пилота на место экипажа для Парирования Шагохода.`);
    roller = pilot;
    const wSizePen = -(Number(actor.system?.derived?.sizeTotal ?? actor.system?.sizeTotal ?? actor.system?.size) || 0) * 10;
    const wDmgPen = Number(actor.system.derived?.damagePenalty) || 0;
    walkerPen = wSizePen + wDmgPen;
    walkerParts.push(`пилот ${esc(pilot.name)}`);
    if (wSizePen) walkerParts.push(`размер Шагохода ${wSizePen}`);
    if (wDmgPen) walkerParts.push(`поврежд. ${wDmgPen >= 0 ? "+" : ""}${wDmgPen}`);
  }
  const c = roller.system.conditions || {};
  if (c.stunned || c.unconscious || c.helpless || c.stupor) {
    return ui.notifications.warn(`${roller.name} не может совершать Реакции (Оглушён / Беспомощен / Ступор / без сознания).`);
  }
  const parryFrenzyErr = checkFrenzyReactionBlock(roller, "parry");
  if (parryFrenzyErr) return ui.notifications.warn(`${roller.name}: ${parryFrenzyErr}`);
  if (!isWalker) {
    const feintChk = await consumeFeintBlock(roller, attacker, { matchAny: !attacker, messageId });
    if (feintChk.blocked) {
      ui.notifications?.warn(`${roller.name}: ${feintChk.reason}`);
      return { ok: false, blockedByFeint: true, reason: feintChk.reason };
    }
  }

  const wsTotal    = roller.system.characteristics?.ws?.total ?? 0;
  const parrySkill = roller.system.skills?.parry;
  let rankBonus    = SKILL_RANKS[parrySkill?.rank ?? "untrained"]?.bonus ?? -20;
  let skillMisc    = Number(parrySkill?.miscBonus) || 0;
  let parryCharKey = "ws";
  let parryCharTotal = wsTotal;
  let ultaneshUsed = false;

  const parryTalents = isWalker
    ? { crossblock: false, maineGauche: false, riposte: false, deflectShot: false, bladeShield: false, twoWeaponRanged: false, unarmedMaster: false, ultanesh: false }
    : detectParryTalents(roller);

  // Техника Ультанеша (Азуриане): можно использовать Acrobatics(A) вместо Parry(WS) в оборонительных тестах.
  if (parryTalents.ultanesh) {
    const agTotal = roller.system.characteristics?.ag?.total ?? 0;
    const acroSkill = roller.system.skills?.acrobatics;
    const acroRank = SKILL_RANKS[acroSkill?.rank ?? "untrained"]?.bonus ?? -20;
    const acroMisc = Number(acroSkill?.miscBonus) || 0;
    if ((agTotal + acroRank + acroMisc) > (wsTotal + rankBonus + skillMisc)) {
      parryCharKey = "ag";
      parryCharTotal = agTotal;
      rankBonus = acroRank;
      skillMisc = acroMisc;
      ultaneshUsed = true;
    }
  }

  // Выбор парирующего оружия (и второго оружия для Crossblock / Maine-Gauche / Riposte) ДО проверки Размера!
  const { mainId, offId } = isWalker ? { mainId: "", offId: "" } : handWeaponIds(actor);
  const equippedWeapons = isWalker
    ? [...(actor.items ?? [])].filter(i => i.type === "weapon" && !i.system?.vehicleMount?.damaged)
    : [...(actor.items ?? [])].filter(i => i.type === "weapon" && i.system?.equipped);
  const meleeWeapons = equippedWeapons.filter(i => i.system.weaponClass === "melee" || (i.system.weaponClass === "thrown" && i.system.weaponType !== "grenade"));
  const meleeWeapon = meleeWeapons.find(w => w.id === mainId)
    || meleeWeapons.find(w => w.id === offId)
    || meleeWeapons[0] || null;
  const secondMeleeWeapon = meleeWeapon
    ? (meleeWeapons.find(w => w.id !== meleeWeapon.id && (w.id === offId || w.id === mainId))
      || meleeWeapons.find(w => w.id !== meleeWeapon.id) || null)
    : null;
  const pistols = equippedWeapons.filter(w => w.system?.weaponClass === "pistol");
  const rangedFallback = (!meleeWeapon && !isWalker)
    ? (pistols.find(w => w.id === mainId) || pistols.find(w => w.id === offId) || pistols[0]
      || equippedWeapons.find(w => w.id === mainId) || equippedWeapons.find(w => w.id === offId) || equippedWeapons[0] || null)
    : null;
  const parryWeapon = meleeWeapon || rangedFallback;
  const offHandAny = parryWeapon
    ? (equippedWeapons.find(w => w.id !== parryWeapon.id && (w.id === offId || w.id === mainId))
      || equippedWeapons.find(w => w.id !== parryWeapon.id) || null)
    : null;

  const dualParry = !isWalker
    ? computeDualParryBonuses(roller, parryWeapon, secondMeleeWeapon, { useCrossblock, maineGaucheImproved, offHandWeapon: offHandAny })
    : {
        talents: parryTalents, pStats: null, sStats: null,
        crossblockActive: false, crossblockBonus: 0, crossblockSizeBonus: 0, crossblockParts: [],
        maineGaucheActive: false, maineGaucheBonus: 0, maineGaucheKnife: null
      };

  // Ситуативные модификаторы и Командование («Прикрытие» +1 Размер; «Крестовой Блок» +1 Размер) считаем ДО проверки Размера!
  const sit = _evadeSituational(roller, parryCharKey, "parry");
  let parrySizeBonus = (sit.parrySizeBonus || 0) + (dualParry.crossblockSizeBonus || 0);
  if (isWalker && !parrySizeBonus) {
    try {
      parrySizeBonus = getCommandModifiers(actor, { kind: "evade", skillKey: "parry" })?.parrySizeBonus || 0;
    } catch { /* ignore */ }
  }

  // Проверка разницы Размеров (стр. 33): на 1/2/3 больше требуется Parry +10/+20/+30; на 4+ — невозможно.
  // Для Шагохода берём Размер самого Шагохода (actor), а не пилота!
  const defSize = Number(actor.system?.derived?.sizeTotal ?? actor.system?.sizeTotal ?? actor.system?.size) || 0;
  const rawSizeDiff = (attackerSize !== null && Number.isFinite(Number(attackerSize)) && Number(attackerSize) > -90)
    ? (Number(attackerSize) - defSize) : 0;
  const sizeDiff = Math.max(0, rawSizeDiff - parrySizeBonus);
  if (sizeDiff >= 4) {
    return ui.notifications.warn(`${actor.name} не может парировать атаку цели, превосходящей его на ${rawSizeDiff} Размера (4+ — невозможно).`);
  }
  const reqRankBonus = sizeDiff > 0 ? sizeDiff * 10 : -20;
  if (sizeDiff > 0 && rankBonus < reqRankBonus) {
    return ui.notifications.warn(`${actor.name}: для парирования цели на +${rawSizeDiff} Размера нужен навык Парирование +${reqRankBonus} (сейчас ${rankBonus >= 0 ? "+" : ""}${rankBonus}).`);
  }

  if (attackerFlexible && !weaponCanParryFlexible(parryWeapon)) {
    return ui.notifications.warn(`${actor.name}: Гибкое оружие (Flexible) нельзя парировать (исключение — Силовой Меч Арлекинов).`);
  }

  // Мастер Безоружного Боя (Unarmed Master): безоружные кулаки считаются вооружёнными и получают +1 к Балансу.
  const hasUnarmedMaster = parryTalents.unarmedMaster;

  // Эффекты модификаций парирующего оружия (баланс, balanceSet, attackMod, parryMod, Защитное/Power Field и т.п.)
  const modFx = parryWeapon ? (dualParry.pStats?.modFx || getModEffects(actor, parryWeapon)) : {};
  const balance = parryWeapon
    ? (dualParry.pStats?.balance ?? _weaponParryStats(actor, parryWeapon).balance)
    : (hasUnarmedMaster ? 0 : -1);
  const balanceKey = String(Math.max(-2, Math.min(2, balance)));
  const balanceMod = BALANCE_PARRY_MOD[balanceKey];

  // Отбить Выстрел (Deflect Shot) / Щит Клинков (Blade Shield): парирование стрелковых / метательных атак оружием с Bl 1+.
  let bladeShieldUsed = false;
  let deflectShotUsed = false;
  if (rangedAttack || subsonicAttack) {
    if (subsonicAttack) {
      if (!parryTalents.deflectShot && !parryTalents.bladeShield) {
        ui.notifications?.warn?.(`${actor.name}: для парирования дозвуковых/метательных снарядов нужен талант «Отбить Выстрел» (Deflect Shot) или «Щит Клинков» (Blade Shield).`);
        return { ok: false, blocked: true, reason: "missingDeflectShot" };
      }
      if (balance < 1) {
        ui.notifications?.warn?.(`${actor.name}: «Отбить Выстрел» требует оружие с Балансом 1+ (сейчас ${balance >= 0 ? "+" : ""}${balance}).`);
        return { ok: false, blocked: true, reason: "balanceTooLow" };
      }
      deflectShotUsed = true;
    } else {
      if (!parryTalents.bladeShield) {
        ui.notifications?.warn?.(`${actor.name}: для парирования стрелковой атаки нужен талант «Щит Клинков» (Blade Shield).`);
        return { ok: false, blocked: true, reason: "missingBladeShield" };
      }
      if (balance < 1) {
        ui.notifications?.warn?.(`${actor.name}: «Щит Клинков» требует оружие с Балансом 1+ (сейчас ${balance >= 0 ? "+" : ""}${balance}).`);
        return { ok: false, blocked: true, reason: "balanceTooLow" };
      }
      bladeShieldUsed = true;
    }
  }

  // Баланс −2 (или иное значение, помеченное null) — оружием нельзя парировать
  if (balanceMod === null) {
    const rollMode = chatMode();
    const messageData = applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `
        <div class="wh-roll-result">
          <div class="roll-header">${rollIcon("sword")}Парирование — ${esc(actor.name)}</div>
          ${parryWeapon
            ? `<div style="font-size:0.82em;color:var(--cog-phos-dim, #9fc2b0);margin-bottom:2px;">
                 Оружие: ${esc(parryWeapon.name)} (Баланс ${balance >= 0 ? "+" : ""}${balance})
               </div>`
            : ""
          }
          <div class="roll-outcome">
            <span class="roll-failure">${rollIcon("ban","#ff6b6b")}Этим оружием нельзя парировать (Баланс ${balance >= 0 ? "+" : ""}${balance}).</span>
          </div>
        </div>`
    }, rollMode);

    await ChatMessage.create(messageData);
    return;
  }

  const stance    = isWalker ? "standard" : (roller.system.meleeStance || "standard");
  const stBonus   = isWalker ? 0 : (MELEE_STANCES[stance]?.parryBonus ?? 0);
  // Качество рукопашного оружия (стр. 165): Poor −10 / Good +5 / Best +10 на тесты с ним (включая Парирование).
  const qTestMod  = meleeWeapon ? (qualityEffects(meleeWeapon).auto.testMod || 0) : 0;

  // Свойства парирующего оружия (+ модификации): Защитное (+15), Дуэлянтское (+10), Шаг За Шагом (+10 ситуативно), Силовое поле, Укреплённое
  const parryProps = parryWeapon ? resolveWeaponPropsList(mergeWeaponPropEntries(parryWeapon, modFx)) : [];
  const pwp         = aggregateAuto(parryProps);
  if (bloodDancer(roller, parryWeapon)) pwp.powerField = true;
  const defBonus    = (pwp.defensive ? 15 : 0) + (pwp.duelingWeapon ? 10 : 0);
  if (pwp.stepByStep) sit.tips.push("Шаг За Шагом (+10 в продолжении ближнего боя)");
  // Безоружный бой (стр. 40): вооружённый +20 против безоружной атаки (кроме Unarmed Warrior/Master),
  // безоружный −20 против полноценного оружия (кроме Unarmed Master).
  const armsMod = parryWeapon
    ? ((unarmedAttack && !unarmedWarrior) ? 20 : 0)
    : ((unarmedAttack || hasUnarmedMaster) ? 0 : -20);

  const modAtkBonus   = parryWeapon ? (Number(modFx.attackMod) || 0) : 0;
  const modParryBonus = parryWeapon ? (Number(modFx.parryMod) || 0) : 0;
  const crossblockBonus  = dualParry.crossblockActive ? dualParry.crossblockBonus : 0;
  const maineGaucheBonus = dualParry.maineGaucheActive ? dualParry.maineGaucheBonus : 0;
  const threshold = parryCharTotal + rankBonus + skillMisc + (balanceMod ?? 0) + qTestMod + stBonus + defBonus + modAtkBonus + modParryBonus + crossblockBonus + maineGaucheBonus + walkerPen + extraMod + armsMod + sit.mod + await nextModifier(roller);

  const test     = await skillRoll(roller,threshold, { ...testOpts(roller, parryCharKey), mode: sit.mode },true);
  if (test.success && sit.bonusDeg) test.deg += sit.bonusDeg;
  if (test.success && sit.degX2) test.deg *= 2;
  const rv       = test.roll.total;
  const rawOut   = evasionOutcome(test, hits, cost, "Парирование", grouped);
  // Щит Клинков (Blade Shield): против стрелковой атаки успех всегда блокирует не более 1 попадания.
  const evadedCount = bladeShieldUsed ? Math.min(1, rawOut.evaded) : rawOut.evaded;
  const out = bladeShieldUsed && rawOut.evaded > 1
    ? {
        evaded: 1,
        html: `<span class="roll-success">Парирование успешно (${test.deg} ${_degWord(test.deg)}) — Щит Клинков блокирует 1 из ${hits} попаданий (проходит ${Math.max(0, hits - 1)}).</span>`
      }
    : rawOut;
  const parried  = evadedCount > 0;
  const rollMode = chatMode();

  const modParts = [...walkerParts];
  if (ultaneshUsed)      modParts.push("Техника Ультанеша (Acrobatics A)");
  if (attackerFlexible)  modParts.push("Силовой Меч Арлекинов (против Flexible)");
  if (rankBonus !== 0) modParts.push(rankBonus === -20 ? "не обучен −20" : `навык ${rankBonus >= 0 ? "+" : ""}${rankBonus}`);
  if (skillMisc !== 0) modParts.push(`мод. навыка ${skillMisc >= 0 ? "+" : ""}${skillMisc}`);
  if (balanceMod !== 0)  modParts.push(`баланс ${balanceMod >= 0 ? "+" : ""}${balanceMod}`);
  if (qTestMod !== 0)    modParts.push(`качество ${qTestMod >= 0 ? "+" : ""}${qTestMod}`);
  if (stBonus !== 0)     modParts.push(`стойка ${stBonus >= 0 ? "+" : ""}${stBonus}`);
  if (pwp.defensive)     modParts.push("Защитное +15");
  if (pwp.duelingWeapon) modParts.push("Дуэлянтское +10");
  if (modAtkBonus !== 0)   modParts.push(`мод. оружия ${modAtkBonus >= 0 ? "+" : ""}${modAtkBonus}`);
  if (modParryBonus !== 0) modParts.push(`мод. парир. ${modParryBonus >= 0 ? "+" : ""}${modParryBonus}`);
  if (dualParry.crossblockActive) {
    modParts.push(`Крестовой Блок${crossblockBonus ? ` +${crossblockBonus}` : ""}${dualParry.crossblockParts.length ? ` (${dualParry.crossblockParts.join(", ")})` : ""}, +1 Размер`);
  }
  if (dualParry.maineGaucheActive) {
    modParts.push(`Мэн-Гош +${maineGaucheBonus}`);
  }
  if (extraMod !== 0)    modParts.push(`атака ${extraMod >= 0 ? "+" : ""}${extraMod}`);
  if (armsMod !== 0)     modParts.push(armsMod > 0 ? "против безоружного +20" : "безоружный −20");
  modParts.push(...sit.parts);

  // Силовое поле:
  // 1) у защищающегося — на 1–75 (или 100 при Штормовом Поле) оружие противника (без Power Field / Reinforced) уничтожено;
  // 2) у атакующего (или стрелкового с Pen 6+ при Blade Shield) — при парировании НЕ-силовым/НЕ-укреплённым оружием 1–75 уничтожает оружие защищающегося!
  const effectiveAttackerPowerField = Boolean(attackerPowerField || (bladeShieldUsed && Number(attackerPen) >= 6));
  const allRolls = [...test.rolls];
  let powerFieldNote = "";
  const defPfChance = Math.max(75, Number(modFx.powerFieldChance) || 0);
  const atkPfChance = Math.max(75, Number(attackerPowerFieldChance) || 0);
  if (parried && pwp.powerField && !effectiveAttackerPowerField && !rangedAttack && !subsonicAttack) {
    const pfRoll = await new Roll("1d100").evaluate();
    allRolls.push(pfRoll);
    const destroyed = pfRoll.total <= defPfChance;
    powerFieldNote += `
      <div class="roll-defense-note">
        ${rollIcon("bolt","#6fe6ff")}Ваше Силовое поле${defPfChance >= 100 ? " (Штормовое 100%)" : ""} — бросок: <b>${pfRoll.total}</b> →
        ${destroyed
          ? `<span class="roll-success">оружие противника <b>уничтожено</b> (если без Power Field / Reinforced)!</span>`
          : `<span class="roll-failure">оружие противника уцелело (${defPfChance + 1}+).</span>`}
      </div>`;
  }
  if (parried && effectiveAttackerPowerField && parryWeapon && !pwp.powerField && !pwp.reinforced) {
    const pfAtkRoll = await new Roll("1d100").evaluate();
    allRolls.push(pfAtkRoll);
    const destroyed = pfAtkRoll.total <= atkPfChance;
    const pfLabel = (bladeShieldUsed && !attackerPowerField) ? `Щит Клинков (Pen ${attackerPen} ≥ 6 как Power Field)` : `Силовое поле атакующего${atkPfChance >= 100 ? " (Штормовое 100%)" : ""}`;
    powerFieldNote += `
      <div class="roll-defense-note">
        ${rollIcon("bolt","#ff9d4d")}${pfLabel} — бросок: <b>${pfAtkRoll.total}</b> →
        ${destroyed
          ? `<span class="roll-failure">оружие <b>${esc(parryWeapon.name)}</b> <b>уничтожено</b>!</span>`
          : `<span class="roll-success">оружие <b>${esc(parryWeapon.name)}</b> уцелело (${atkPfChance + 1}+).</span>`}
      </div>`;
  }

  // Рипост / Крестовой Блок / Мэн-Гош / Отбить Выстрел / Щит Клинков — боевые подсказки в карточке Парирования.
  const riposteCandidate = !isWalker && parryTalents.riposte && !dualParry.crossblockActive
    ? (secondMeleeWeapon && (dualParry.sStats?.balance ?? -1) >= 0
        ? secondMeleeWeapon
        : (parryTalents.twoWeaponRanged ? (pistols.find(p => p.id !== parryWeapon?.id) || null) : null))
    : null;
  const riposteAvailable = Boolean(parried && riposteCandidate);
  let parryTalentNotes = "";
  if (dualParry.crossblockActive) {
    parryTalentNotes += `<div class="roll-defense-note">${rollIcon("shield","#6fe6ff")}Крестовой Блок (${esc(parryWeapon.name)} + ${esc(secondMeleeWeapon.name)}): +1 Размер и суммирование бонусов обоих оружий (Counter Attack и Рипост недоступны при парном блоке).</div>`;
  }
  if (dualParry.maineGaucheActive) {
    parryTalentNotes += `<div class="roll-defense-note">${rollIcon("sword","#d9c07a")}Мэн-Гош (+${maineGaucheBonus}): если нож «${esc(dualParry.maineGaucheKnife.name)}» не атаковал в прошлый Ход, доступен переброс теста Парирования.</div>`;
  }
  if (riposteAvailable) {
    parryTalentNotes += `<div class="roll-defense-note">⚔️ Рипост: доступна немедленная контратака вторым оружием! (<b>${esc(riposteCandidate.name)}</b>, базовая атака +0, Избегания цели −20, 1/Раунд, без траты действий/Реакций)</div>`;
  }
  if (deflectShotUsed) {
    parryTalentNotes += `<div class="roll-defense-note">${rollIcon("bolt","#6fe6ff")}Отбить Выстрел: парирование дозвукового снаряда / метательного оружия${thrownGrenade && test.success && test.deg >= 5 ? " — <b>5+ СУ: гранату можно отбить обратно в противника!</b>" : ""}.</div>`;
  }
  if (bladeShieldUsed) {
    parryTalentNotes += `<div class="roll-defense-note">${rollIcon("shield","#6fe6ff")}Щит Клинков: парирование стрелковой атаки (макс. 1 заблокированное попадание; Pen 6+ считается Power Field).</div>`;
  }

  await ChatMessage.create(applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `
      <div class="wh-roll-result">
        <div class="roll-header">${rollIcon("sword")}Парирование — ${esc(actor.name)}</div>
        <div class="roll-threshold">
          ${ultaneshUsed ? "Ag" : "WS"}: <b>${parryCharTotal}</b>${modParts.length ? ` (${modParts.join(", ")})` : ""}
          → Порог: <b>${threshold}</b>${test.other != null ? ` · ${test.mode === "adv" ? "Преимущество" : "Помеха"} (второй: ${test.other})` : ""}
        </div>
        ${grouped ? `<div class="roll-threshold">Неизбежный · одиночный выстрел за ${cost} усп. без движения.</div>` : hits > 1 ? `<div class="roll-threshold" style="font-size:0.82em;color:var(--cog-phos-dim, #9fc2b0);">Попаданий в атаке: <b>${hits}</b> — каждый Успех отменяет одно${cost > 1 ? ` (×${cost})` : ""}</div>` : ""}
        ${parryWeapon
          ? `<div style="font-size:0.82em;color:var(--cog-phos-dim, #9fc2b0);margin-bottom:2px;">
               Оружие: ${esc(parryWeapon.name)} (Баланс ${balance >= 0 ? "+" : ""}${balance})${dualParry.crossblockActive ? ` + ${esc(secondMeleeWeapon.name)} (Баланс ${dualParry.sStats.balance >= 0 ? "+" : ""}${dualParry.sStats.balance})` : ""}
             </div>`
          : `<div style="font-size:0.82em;color:var(--cog-phos-dim, #9fc2b0);margin-bottom:2px;">
               Безоружно (Баланс ${balance >= 0 ? "+" : ""}${balance})
             </div>`
        }
        <div class="roll-dice">Бросок: <b>${rv}</b></div>
        <div class="roll-outcome">${out.html}${testNotes(test)}</div>
        <div class="roll-threshold" style="font-size:0.78em;opacity:0.8;">Парирование противника на 1/2/3 Размера больше требует Parry +10/+20/+30; на 4+ — невозможно.</div>
        ${powerFieldNote}
        ${parryTalentNotes}
        ${sit.tips?.length ? `<div class="roll-threshold" style="font-size:0.82em;">Можно учесть (решает ГМ): ${sit.tips.join("; ")}</div>` : ""}
      </div>`,
    rolls: allRolls, sound: CONFIG.sounds.dice
  }, rollMode));
  return {
    ok: true,
    evaded: evadedCount,
    left: Math.max(0, (Number(hits) || 1) - evadedCount),
    test,
    actor,
    verb: "Парирование",
    threshold,
    crossblockActive: dualParry.crossblockActive,
    crossblockBonus,
    maineGaucheActive: dualParry.maineGaucheActive,
    maineGaucheBonus,
    riposteAvailable,
    riposteWeapon: riposteCandidate?.name || "",
    bladeShieldUsed,
    deflectShotUsed
  };
}
