import { bloodDancer } from "../elite/wych.mjs";
import { talentTestMods } from "../constants/talent-mechanics.mjs";
import { evaluateFatiguePenalty } from "../helpers/fatigue.mjs";
import { safeUuidSync } from "../helpers/actor-resolve.mjs";
import { SKILL_RANKS }    from "../constants/characteristics.mjs";
import { MELEE_STANCES, BALANCE_PARRY_MOD, weaponEffectiveBalance } from "../constants/combat.mjs";
import { qualityEffects } from "../constants/quality.mjs";
import { handWeaponIds }  from "./hand-shield.mjs";
import { _degWord }       from "../helpers/utils.mjs";
import { evalTest, rollTest, testOpts, testNotes } from "../helpers/test.mjs";
import { resolveWeaponPropsList, aggregateAuto } from "./weapon-properties.mjs";
import { getModEffects, mergeWeaponPropEntries }  from "./weapon-mods.mjs";
import { rollIcon }       from "../constants/roll-icons.mjs";
import { getCommandModifiers } from "./command.mjs";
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

export async function _performDodge(actor, extraMod = 0, hits = 1, cost = 1, grouped = false) {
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
  const threshold  = agTotal + rankBonus + skillMisc + stBonus + armorAgiMod + walkerPen + extraMod + cloneBonus + holoBonus + fieldNimbleBonus + sit.mod;

  const test     = await rollTest(threshold, { ...testOpts(roller, "ag"), mode: sit.mode });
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

export async function _performParry(actor, extraMod = 0, hits = 1, cost = 1, {
  grouped = false,
  unarmedAttack = false,
  unarmedWarrior = false,
  attackerFlexible = false,
  attackerSize = null,
  attackerPowerField = false,
  attackerPowerFieldChance = 75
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

  const wsTotal    = roller.system.characteristics?.ws?.total ?? 0;
  const parrySkill = roller.system.skills?.parry;
  let rankBonus    = SKILL_RANKS[parrySkill?.rank ?? "untrained"]?.bonus ?? -20;
  let skillMisc    = Number(parrySkill?.miscBonus) || 0;
  let parryCharKey = "ws";
  let parryCharTotal = wsTotal;
  let ultaneshUsed = false;

  // Техника Ультанеша (Азуриане): можно использовать Acrobatics(A) вместо Parry(WS) в оборонительных тестах.
  const hasUltanesh = !isWalker && (roller.items || []).some(i => i.type === "talent" && /Ultanesh Technique|Техника Ультанеша/i.test(i.name || ""));
  if (hasUltanesh) {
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

  // Ситуативные модификаторы и Командование («Прикрытие» даёт +1 Размер на Парирование) считаем ДО проверки Размера!
  const sit = _evadeSituational(roller, "ws", "parry");
  let parrySizeBonus = sit.parrySizeBonus || 0;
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

  // Выбор парирующего оружия: у Шагохода — смонтированное рукопашное орудие машины;
  // у персонажей — приоритет активных рук (HUD), затем экипированное рукопашное, затем пистолет, затем прочее стрелковое (стр. 40).
  const { mainId, offId } = isWalker ? { mainId: "", offId: "" } : handWeaponIds(actor);
  const equippedWeapons = isWalker
    ? [...(actor.items ?? [])].filter(i => i.type === "weapon" && !i.system?.vehicleMount?.damaged)
    : [...(actor.items ?? [])].filter(i => i.type === "weapon" && i.system?.equipped);
  const meleeWeapons = equippedWeapons.filter(i => i.system.weaponClass === "melee" || (i.system.weaponClass === "thrown" && i.system.weaponType !== "grenade"));
  const meleeWeapon = meleeWeapons.find(w => w.id === mainId)
    || meleeWeapons.find(w => w.id === offId)
    || meleeWeapons[0] || null;
  const pistols = equippedWeapons.filter(w => w.system?.weaponClass === "pistol");
  const rangedFallback = (!meleeWeapon && !isWalker)
    ? (pistols.find(w => w.id === mainId) || pistols.find(w => w.id === offId) || pistols[0]
      || equippedWeapons.find(w => w.id === mainId) || equippedWeapons.find(w => w.id === offId) || equippedWeapons[0] || null)
    : null;
  const parryWeapon = meleeWeapon || rangedFallback;
  if (attackerFlexible && !weaponCanParryFlexible(parryWeapon)) {
    return ui.notifications.warn(`${actor.name}: Гибкое оружие (Flexible) нельзя парировать (исключение — Силовой Меч Арлекинов).`);
  }

  // Мастер Безоружного Боя (Unarmed Master): безоружные кулаки считаются вооружёнными и получают +1 к Балансу.
  const hasUnarmedMaster = !isWalker && (roller.items || []).some(i => i.type === "talent" && /Unarmed Master|Мастер Безоружного/i.test(i.name || ""));

  // Эффекты модификаций парирующего оружия (баланс, balanceSet, attackMod, parryMod, Защитное/Power Field и т.п.)
  const modFx = getModEffects(actor, parryWeapon);
  const hasBalanceSet = parryWeapon && modFx.balanceSet !== "" && modFx.balanceSet !== null && modFx.balanceSet !== undefined && Number.isFinite(Number(modFx.balanceSet));
  let balance;
  if (meleeWeapon) {
    if (hasBalanceSet) {
      const baseBal = parseInt(meleeWeapon.system?.balance ?? 0, 10) || 0;
      balance = weaponEffectiveBalance(meleeWeapon, { balanceMod: Number(modFx.balanceSet) - baseBal });
    } else {
      balance = weaponEffectiveBalance(meleeWeapon, { balanceMod: modFx.balanceMod || 0 });
    }
  } else if (rangedFallback) {
    // Стр. 40: стрелковое оружие в ближнем бою: пистолеты/одноручные — Баланс −1, тяжёлые/двуручные — Баланс −2.
    balance = hasBalanceSet
      ? Math.max(-2, Math.min(2, Number(modFx.balanceSet)))
      : ((rangedFallback.system?.weaponClass === "pistol") ? -1 : -2);
  } else {
    // Безоружный кулак / конечность Шагохода (стр. 40): Баланс −1 (с Unarmed Master: 0).
    balance = hasUnarmedMaster ? 0 : -1;
  }
  const balanceKey = String(Math.max(-2, Math.min(2, balance)));
  const balanceMod = BALANCE_PARRY_MOD[balanceKey];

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
  const threshold = parryCharTotal + rankBonus + skillMisc + (balanceMod ?? 0) + qTestMod + stBonus + defBonus + modAtkBonus + modParryBonus + walkerPen + extraMod + armsMod + sit.mod;

  const test     = await rollTest(threshold, { ...testOpts(roller, parryCharKey), mode: sit.mode });
  if (test.success && sit.bonusDeg) test.deg += sit.bonusDeg;
  if (test.success && sit.degX2) test.deg *= 2;
  const rv       = test.roll.total;
  const out      = evasionOutcome(test, hits, cost, "Парирование", grouped);
  const parried  = out.evaded > 0;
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
  if (extraMod !== 0)    modParts.push(`атака ${extraMod >= 0 ? "+" : ""}${extraMod}`);
  if (armsMod !== 0)     modParts.push(armsMod > 0 ? "против безоружного +20" : "безоружный −20");
  modParts.push(...sit.parts);

  // Силовое поле:
  // 1) у защищающегося — на 1–75 (или 100 при Штормовом Поле) оружие противника (без Power Field / Reinforced) уничтожено;
  // 2) у атакующего — при парировании НЕ-силовым/НЕ-укреплённым оружием 1–75 (или 100 при Штормовом Поле) уничтожает оружие защищающегося!
  const allRolls = [...test.rolls];
  let powerFieldNote = "";
  const defPfChance = Math.max(75, Number(modFx.powerFieldChance) || 0);
  const atkPfChance = Math.max(75, Number(attackerPowerFieldChance) || 0);
  if (parried && pwp.powerField && !attackerPowerField) {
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
  if (parried && attackerPowerField && parryWeapon && !pwp.powerField && !pwp.reinforced) {
    const pfAtkRoll = await new Roll("1d100").evaluate();
    allRolls.push(pfAtkRoll);
    const destroyed = pfAtkRoll.total <= atkPfChance;
    powerFieldNote += `
      <div class="roll-defense-note">
        ${rollIcon("bolt","#ff9d4d")}Силовое поле атакующего${atkPfChance >= 100 ? " (Штормовое 100%)" : ""} — бросок: <b>${pfAtkRoll.total}</b> →
        ${destroyed
          ? `<span class="roll-failure">оружие <b>${esc(parryWeapon.name)}</b> <b>уничтожено</b>!</span>`
          : `<span class="roll-success">оружие <b>${esc(parryWeapon.name)}</b> уцелело (${atkPfChance + 1}+).</span>`}
      </div>`;
  }

  await ChatMessage.create(applyChatMode({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `
      <div class="wh-roll-result">
        <div class="roll-header">${rollIcon("sword")}Парирование — ${esc(actor.name)}</div>
        <div class="roll-threshold">
          WS: <b>${wsTotal}</b>${modParts.length ? ` (${modParts.join(", ")})` : ""}
          → Порог: <b>${threshold}</b>${test.other != null ? ` · ${test.mode === "adv" ? "Преимущество" : "Помеха"} (второй: ${test.other})` : ""}
        </div>
        ${grouped ? `<div class="roll-threshold">Неизбежный · одиночный выстрел за ${cost} усп. без движения.</div>` : hits > 1 ? `<div class="roll-threshold" style="font-size:0.82em;color:var(--cog-phos-dim, #9fc2b0);">Попаданий в атаке: <b>${hits}</b> — каждый Успех отменяет одно${cost > 1 ? ` (×${cost})` : ""}</div>` : ""}
        ${parryWeapon
          ? `<div style="font-size:0.82em;color:var(--cog-phos-dim, #9fc2b0);margin-bottom:2px;">
               Оружие: ${esc(parryWeapon.name)} (Баланс ${balance >= 0 ? "+" : ""}${balance})
             </div>`
          : `<div style="font-size:0.82em;color:var(--cog-phos-dim, #9fc2b0);margin-bottom:2px;">
               Безоружно (Баланс −1)
             </div>`
        }
        <div class="roll-dice">Бросок: <b>${rv}</b></div>
        <div class="roll-outcome">${out.html}${testNotes(test)}</div>
        <div class="roll-threshold" style="font-size:0.78em;opacity:0.8;">Парирование противника на 1/2/3 Размера больше требует Parry +10/+20/+30; на 4+ — невозможно.</div>
        ${powerFieldNote}
        ${sit.tips?.length ? `<div class="roll-threshold" style="font-size:0.82em;">Можно учесть (решает ГМ): ${sit.tips.join("; ")}</div>` : ""}
      </div>`,
    rolls: allRolls, sound: CONFIG.sounds.dice
  }, rollMode));
  return { ok: true, evaded: out.evaded, left: Math.max(0, (Number(hits) || 1) - out.evaded), test, actor, verb: "Парирование" };
}
