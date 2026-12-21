// module/combat/attack/damage-roll.mjs
// Этап 3 конвейера атаки: расчёт пробития, модификаторов формулы и броски урона по каждому попаданию.

import { DAMAGE_TYPES }        from "../../constants/items.mjs";
import { resolveCharFormula }  from "../../helpers/utils.mjs";
import { testOpts }            from "../../helpers/test.mjs";
import { applyDamageDiceMods } from "../weapon-properties.mjs";
import { hasDanceOfDeath, hasLightShroud } from "../../helpers/death-cult.mjs";

/**
 * Применяет переопределение гранности куба (dieSizeOverride, напр. d10 → d5)
 * и изменение числа кубов на попадание (положительное +NdX или отрицательное −N с клампом минимум к 1 кубу).
 */
export function applyDamageFormulaDiceMods(formula, { bonusDice = 0, dieSizeOverride = 0 } = {}) {
  let f = String(formula || "").trim();
  if (!f) return f;

  const dieSize = Number(dieSizeOverride) || 0;
  if (dieSize > 0) {
    f = f.replace(/(\d+)d(\d+)(?![a-z])/gi, (_m, nStr) => `${nStr}d${dieSize}`);
  }

  const delta = Math.trunc(Number(bonusDice) || 0);
  if (delta > 0) {
    const faces = dieSize > 0 ? dieSize : 10;
    f = `${f} + ${delta}d${faces}`;
  } else if (delta < 0) {
    const matches = [...f.matchAll(/([+-]\s*)?(\d+)d(\d+)(?![a-z])/gi)];
    if (matches.length > 0) {
      const totalDice = matches.reduce((sum, m) => sum + (parseInt(m[2], 10) || 0), 0);
      const targetTotal = Math.max(1, totalDice + delta);
      let toDrop = Math.max(0, totalDice - targetTotal);
      if (toDrop > 0) {
        const counts = matches.map(m => parseInt(m[2], 10) || 0);
        // Снимаем с конца (доп. слагаемые), не опуская первый (основной) терм ниже 1.
        for (let idx = counts.length - 1; idx >= 0 && toDrop > 0; idx--) {
          const minKeep = idx === 0 ? 1 : 0;
          const canDrop = Math.max(0, counts[idx] - minKeep);
          const take = Math.min(canDrop, toDrop);
          counts[idx] -= take;
          toDrop -= take;
        }
        let cursor = 0;
        f = f.replace(/([+-]\s*)?(\d+)d(\d+)(?![a-z])/gi, (full, sign, _nStr, facesStr) => {
          const nextN = counts[cursor++];
          if (nextN <= 0) return "";
          return `${sign || ""}${nextN}d${facesStr}`;
        }).replace(/\s{2,}/g, " ").replace(/^\s*\+\s*/, "").trim();
      }
    }
  }

  return f;
}

/**
 * Рассчитывает итоговое пробитие, формулу урона и бросает урон для каждого попадания,
 * включая Экстремальный урон, Выгорание, Меткое, Артиллерию, Спрей-клин и бонусы талантов.
 */
export async function rollAttackDamages(actor, item, profile, hitResult, { threshold, rofMode, opts = {} } = {}) {
  const {
    chars, isThrown, isGrenade, isMelee, isPsyker,
    effDamage, effDmgType, effPen0, modFx,
    ammoSys, ammoDmgMod, ammoPenMod, ammoDmgType,
    offDmgMod, offPenMod, tfx, wp, qAuto,
    shortRange, pointBlank, band, maximalOn
  } = profile;

  // Сдвиг порога Критического Провала от модификаций (напр. Открытый Механизм −5 → 91+).
  // hit-roll.mjs уже применяет profile.critFailMod в tOpts.critFailAt; не сдвигаем повторно.
  const critFailMod = Number(profile.critFailMod ?? modFx?.critFailMod) || 0;
  if (!hitResult?.critFailModApplied && critFailMod !== 0 && hitResult?.test && Number.isFinite(hitResult.rv) && !hitResult.helplessAuto) {
    const defaultCf = Number(testOpts(actor, isMelee ? "ws" : "bs")?.critFailAt) || 96;
    const currentCf = Number(hitResult.test.critFailAt);
    const expectedShifted = Math.max(50, Math.min(100, defaultCf + critFailMod));
    if (!Number.isFinite(currentCf) || currentCf !== expectedShifted) {
      const baseCf = Number.isFinite(currentCf) ? currentCf : defaultCf;
      const effCf = Math.max(50, Math.min(100, baseCf + critFailMod));
      hitResult.test.critFailAt = effCf;
      if (hitResult.rv >= effCf) {
        hitResult.test.critFail = true;
        hitResult.test.success = false;
        hitResult.hit = false;
        hitResult.hitsCount = 0;
      } else if (critFailMod > 0 && hitResult.test.critFail && hitResult.rv < effCf) {
        hitResult.test.critFail = false;
        if (!hitResult.test.autoFail && Number.isFinite(Number(threshold)) && hitResult.rv <= Number(threshold)) {
          hitResult.test.success = true;
          hitResult.hit = true;
          if (!(Number(hitResult.hitsCount) > 0)) hitResult.hitsCount = 1;
        }
      }
    }
  }

  const { roll, twinRoll, hit, deg, hitsCount, targetIsVehicle, locForHit } = hitResult;

  // Психосиловое (стр. 167): +бPR (БАЗОВЫЙ Пси-Рейтинг, не текущий) к урону и Pen, макс +10.
  const pr         = actor.system.psyker?.rating ?? 0;
  const forceBonus = (wp.forcePR && isPsyker) ? Math.min(pr, 10) : 0;

  const condPen = Number(profile.condPen ?? opts.ammoCondPen) || 0;
  let pen = Math.max(0, effPen0 + (isMelee ? 0 : ammoPenMod) + (modFx?.penMod || 0) + condPen + offPenMod + (qAuto.penMod || 0));
  // Бритвенно острое: 3+ СУ → ×2 Пробитие (Эльдарская Бритвенная Заточка — только одиночные атаки) | Мельта: короткая дист. → ×2 Пробитие
  const isSingleAttack = isMelee
    ? (!opts.isSwift && !opts.isLightning && !(wp.multiStrikeRating > 0))
    : (rofMode === "single" || rofMode === "throw");
  if (wp.razorSharp && (!wp.eldarRazorSharp || isSingleAttack) && hit && deg >= 3) pen *= 2;
  const meltaDoubled = Boolean(wp.meltaShort && (shortRange || pointBlank));
  const penBeforeMelta = pen;
  if (meltaDoubled) pen *= 2;
  const postMeltaPenAdd = (maximalOn ? 2 : 0) + (Number(band?.pen) || 0) + forceBonus + tfx.pen;
  pen = Math.max(0, pen + postMeltaPenAdd);
  const basePenetration = meltaDoubled ? Math.max(0, penBeforeMelta + postMeltaPenAdd) : pen;

  const dtLabel = DAMAGE_TYPES[ammoDmgType || effDmgType] || ammoDmgType || effDmgType;
  const sbRaw   = chars.s?.bonus ?? 0;
  const agbRaw  = chars.ag?.bonus ?? 0;
  // Смертоносная Грация (Dance of Death, Лёгкий Покров): A.b вместо S.b для рукопашного и метательного.
  const useAgGrace = hasDanceOfDeath(actor) && hasLightShroud(actor) && agbRaw > sbRaw;
  const sb      = useAgGrace ? agbRaw : sbRaw;

  // Бонус Силы (или Ловкости по Танцу Смерти) в рукопашной: Могучее ×2, Сдержанное = 0
  let sbEff = sb;
  if (wp.mightySB)    sbEff = sb * 2;
  if (wp.containedSB) sbEff = 0;
  // Обратный хват и приём «Пила»: только ½S.b (окр.▲), не суммируются (стр. 38-39).
  // Удар с Хода (Dance of Death) игнорирует штраф Обратного Хвата к Dmg.
  const dashIgnoresRevGrip = hasDanceOfDeath(actor) && hasLightShroud(actor)
    && Array.isArray(opts.talentToggles) && opts.talentToggles.includes("dc-dash-strike");
  if (((opts.gripSbHalf && !dashIgnoresRevGrip) || opts.techniqueOpts?.sbHalf) && sbEff > 0) {
    sbEff = Math.ceil(sbEff / 2);
  }

  // Порча: +Cor.b владельца к урону
  const taintedAdd = wp.taintedCorB ? (actor.system.corruptionBonus ?? 0) : 0;

  // Кровь Богу Крови (Кхорн, Книга Хаоса): +2 к рукопашному урону за каждое убийство (до +8).
  const hasBftbg = isMelee && (
    ((actor.type === "daemon" || actor.type === "demonPrince") && actor.system.allegiance === "khorne")
    || actor.items?.some(i => i.type === "trait" && /Blood for the Blood God|Кровь Богу Крови/i.test(i.name))
  );
  const bftbgBonus = hasBftbg
    ? Math.min(8, Math.max(0, Number(actor.getFlag?.("warhammer-dbc", "bftbgStacks")) || 0))
    : 0;

  const condDmg     = Number(profile.condDmg ?? opts.ammoCondDmg) || 0;
  const modeDmgMod  = Number(profile.modeDmgMod) || 0;
  const bandDmg     = Number(band?.dmg) || 0;
  const addSb       = isMelee || (isThrown && !isGrenade);
  const flatBonus   = tfx.dmg + (addSb ? sbEff : 0) + taintedAdd + bftbgBonus
    + (isMelee ? 0 : ammoDmgMod) + condDmg + modeDmgMod + forceBonus + bandDmg + offDmgMod
    + (modFx?.damageMod || 0) + (qAuto.damageMod || 0);

  // Защита: убираем тип урона, если он по ошибке попал в формулу ("1d10+4 R",
  // "1d10+3 E(Ls)", "1d10 C" → "1d10+4" / "1d10+3" / "1d10"), иначе new Roll() падает.
  let rawDmg = String(effDamage || "").replace(/\s+[REIXCРЕИ](?:\([^)]*\))?\s*$/i, "").trim();

  // Одноручный (1р) как вторичный хват двуручного (стр. 39): −1 кубик урона (или −4, если кубик один).
  let secGripPenalty = 0;
  if (opts.gripSecDieDrop && rawDmg) {
    const dm = rawDmg.match(/^(\d+)d(\d+)(.*)$/i);
    if (dm) {
      const n = parseInt(dm[1], 10);
      if (n > 1) rawDmg = `${n - 1}d${dm[2]}${dm[3]}`;
      else secGripPenalty = -4;
    } else {
      secGripPenalty = -4;
    }
  }

  const baseDmg   = rawDmg || (isMelee ? "" : "1d10");
  const totalFlat = flatBonus + secGripPenalty;
  let dmgFormula  = totalFlat !== 0
    ? (baseDmg ? `${baseDmg} + ${totalFlat}` : `${totalFlat}`)
    : (baseDmg || "0");

  // Подстановка характеристик (S.b, I.b, W.b и т.п.)
  dmgFormula = resolveCharFormula(dmgFormula, chars, actor.system.corruptionBonus ?? 0);

  // Доп. кубы урона разделены по правилам (стр. 166, 170, 203):
  //   perHitBonusDice — добавляются (или вычитаются при < 0, минимум 1 куб) к КАЖДОМУ попаданию;
  //   accurateDice    — только от Accurate на 1-е попадание, НЕ вызывают Экстремальный урон.
  const noDamage        = Boolean(profile.noDamage || (!isMelee && ammoSys?.noDamage));
  const dieSizeOverride = Number(profile.dieSizeOverride ?? (!isMelee ? ammoSys?.dieSizeOverride : 0)) || 0;
  const condDmgDice     = Number(profile.condDmgDice ?? opts.ammoCondDmgDice) || 0;
  let perHitBonusDice   = 0;
  if (wp.scatter && pointBlank) perHitBonusDice += 1;
  if (maximalOn)                perHitBonusDice += 1;
  if (band?.dice)               perHitBonusDice += Number(band.dice) || 0;
  perHitBonusDice += (Number(modFx?.dmgDiceMod) || 0)
    + (isMelee ? 0 : (Number(ammoSys?.damageDiceMod) || 0))
    + condDmgDice
    + (Number(tfx.bonusDice) || 0)
    + (Number(opts.bringItDownDice) || 0);

  if (!noDamage) {
    dmgFormula = applyDamageFormulaDiceMods(dmgFormula, { bonusDice: perHitBonusDice, dieSizeOverride });
  }

  // Рвущее / Проверенное — модификаторы кубов (применяем ко всей формуле попадания).
  // tearingExtra (напр. 2 от Dragon Chitin / Flesh Render) сбрасывает 2 наименьших куба вместо 1 при Tearing.
  const tearingExtra = Math.max(
    Number(wp?.tearingExtra) || 0,
    isMelee ? 0 : (Number(ammoSys?.tearingExtra) || 0),
    Number(profile.tearingExtra) || 0
  );
  const effWp = tearingExtra > (Number(wp?.tearingExtra) || 0) ? { ...wp, tearingExtra } : wp;
  dmgFormula = applyDamageDiceMods(dmgFormula, effWp);

  let accurateDice = 0;
  let eldarAccExtremeDice = 0;
  // Меткое (стр. 166) / Эльдарское Меткое (3 СУ +1d10, 4 СУ +2d10, 5 СУ 1-й куб экстр., 6 СУ оба куба экстр.).
  if (wp.accurate && rofMode === "single" && hit && opts.aimed) {
    if (wp.eldarAccurate) {
      if (deg >= 4) accurateDice += 2;
      else if (deg >= 3) accurateDice += 1;
      if (deg >= 6) eldarAccExtremeDice = 2;
      else if (deg >= 5) eldarAccExtremeDice = 1;
    } else {
      if (deg >= 5)      accurateDice += 2;
      else if (deg >= 3) accurateDice += 1;
    }
  }

  const damageRolls = [];
  const allRolls    = twinRoll ? [roll, twinRoll] : [roll];
  let sprayJammed   = false;
  const bonusFormulas = Array.isArray(tfx.bonusFormulas)
    ? tfx.bonusFormulas.map(f => String(f || "").trim()).filter(Boolean)
    : [];
  const accDieFaces = dieSizeOverride > 0 ? dieSizeOverride : 10;

  if (!noDamage && hit && hitsCount > 0 && (effDamage || isMelee)) {
    for (let i = 0; i < hitsCount; i++) {
      let dmgRoll = await new Roll(dmgFormula).evaluate();
      allRolls.push(dmgRoll);

      // Артиллерия (стр. 169) ИЛИ Эльдарская Бритвенная Заточка (только одиночная атака) по Сочленению:
      // бросает урон 2 раза и выбирает лучший результат.
      const rerollDmgBest = wp.doubleDamageRoll || (wp.eldarRazorSharp && isSingleAttack && locForHit(i) === "Сочленение / Шея");
      if (rerollDmgBest) {
        const second = await new Roll(dmgFormula).evaluate();
        allRolls.push(second);
        if (second.total > dmgRoll.total) dmgRoll = second;
      }

      // Бонусные формулы талантов (Omnissiah's Vengeance, Raze and Ruin и т.п.) бросаются отдельно для каждого попадания.
      let hitTalentFormulaDmg = 0;
      const hitTalentRolls = [];
      for (const bf of bonusFormulas) {
        const bRoll = await new Roll(bf).evaluate();
        allRolls.push(bRoll);
        const rolledVal = Number(bRoll.total) || 0;
        hitTalentFormulaDmg += rolledVal;
        hitTalentRolls.push({ formula: bf, total: rolledVal });
      }

      // Спрей: заклинивание по 1-му кубу урона (стр. 170): 9 — клин (8–9 при Ненадёжном, никогда при Надёжном+).
      if (i === 0 && wp.spray && !isMelee && !isThrown && wp.reliabilityScore < 1) {
        const firstDie = (dmgRoll.terms || []).find(t => t.faces && t.results?.length);
        const firstVal = firstDie?.results?.find(r => r.active)?.result ?? firstDie?.results?.[0]?.result;
        const sprayThr = wp.reliabilityScore <= -1 ? [8, 9] : [9];
        if (firstVal !== undefined && sprayThr.includes(firstVal)) sprayJammed = true;
      }

      let hasExtreme    = false;
      let deflagrateHit = false;
      let lowestDie     = Infinity;
      if (dmgRoll.terms) {
        for (const term of dmgRoll.terms) {
          if (term.faces && term.results) {
            // Экстремальное (X): порог = рейтинг; иначе максимум кубика
            const thr = wp.extremeThreshold < 10 ? wp.extremeThreshold : term.faces;
            for (const r of term.results) {
              if (!r.active) continue;
              if (r.result >= thr) hasExtreme = true;
              if (r.result >= 7)   deflagrateHit = true;
              if (r.result < lowestDie) lowestDie = r.result;
            }
          }
        }
      }

      // Доп. кубы Меткого — только к первому попаданию.
      // Эльдарское Меткое: на 5 СУ 1-й доп. куб может дать Экстремальный урон, на 6+ СУ — оба.
      let total     = dmgRoll.total + hitTalentFormulaDmg;
      let bonusNote = 0;
      if (i === 0 && accurateDice > 0) {
        const bRoll = await new Roll(`${accurateDice}d${accDieFaces}`).evaluate();
        allRolls.push(bRoll);
        total += bRoll.total;
        bonusNote = bRoll.total;
        if (eldarAccExtremeDice > 0) {
          const bRes = (bRoll.terms?.[0]?.results || []).filter(r => r.active);
          for (let bi = 0; bi < Math.min(eldarAccExtremeDice, bRes.length); bi++) {
            const thr = wp.extremeThreshold < 10 ? wp.extremeThreshold : accDieFaces;
            if (bRes[bi].result >= thr) hasExtreme = true;
          }
        }
      }

      // Выгорание (X) (стр. 167): на 7–10 куба урона все в радиусе X м, КРОМЕ
      // самой цели, получают 1d10+X X(Fr) Pen 0 (как от Взрыва). Если у цели в
      // этой части тела AP < 2 — она сама получает X непоглощаемого E.
      // К урону цели не прибавляется.
      let deflagrateNote = 0;
      if (wp.deflagrate && deflagrateHit) {
        const dRoll = await new Roll(`1d10 + ${wp.deflagrateRating}`).evaluate();
        allRolls.push(dRoll);
        deflagrateNote = dRoll.total;
      }

      // Мульти-удар (стр. 169): каждое попадание после первого получает
      // накапливающийся штраф −3 к урону (−3 на 2-е, −6 на 3-е, −9 на 4-е …).
      // Не применяется к Быстрой/Молниеносной атаке (там своё правило попаданий).
      let msPenalty = 0;
      if (wp.multiStrikeRating > 0 && !opts.isSwift && !opts.isLightning && i > 0) {
        msPenalty = 3 * i;
        total = Math.max(0, total - msPenalty);
      }

      // Маловажные NPC не наносят Экстремальный Урон (стр. 34), кроме оружия Extreme.
      if (actor.system?.minorNpc && !(wp.extremeThreshold < 10) && !opts.commandPresence) hasExtreme = false;

      let extremeLevel = 0, critEffect = null;
      if (hasExtreme) {
        const exRoll = await new Roll("1d5").evaluate();
        allRolls.push(exRoll);
        extremeLevel = exRoll.total;
        // У техники Экстремальный урон переводится в её Критический Эффект через
        // отрицательную Структуру (при применении урона), а не по таблице существ.
        if (!targetIsVehicle) {
          const thisLoc = locForHit(i);
          const { getCriticalEffect } = await import("../../constants/critical-tables.mjs");
          critEffect = getCriticalEffect(ammoDmgType || effDmgType, thisLoc, extremeLevel);
        }
      }

      // Замена 1 куба урона на число Успехов (стр. 34): подсказываем возможную прибавку.
      const dosSwapGain = (Number.isFinite(lowestDie) && deg > lowestDie) ? (deg - lowestDie) : 0;
      damageRolls.push({
        total, extremeLevel, hasExtreme, critEffect, bonusNote, deflagrateNote,
        msPenalty, dosSwapGain, talentBonusRolls: hitTalentRolls
      });
    }
  }

  const talentBonusRolls = damageRolls[0]?.talentBonusRolls || [];

  return {
    forceBonus,
    pen,
    meltaDoubled,
    basePenetration,
    dtLabel,
    dmgFormula,
    noDamage,
    addSb,
    sbEff,
    taintedAdd,
    bftbgBonus,
    damageRolls,
    allRolls,
    sprayJammed,
    talentBonusRolls
  };
}
