// module/data/derived/character/armor-stats.mjs
// Stage 3: пассивы Путей Аэльдари и проход по надетой броне
// (истории силовой брони, кэш эффектов armorMod, бонусы характеристик, maxAg,
// stripUnnaturalAg, unS, sizeMin, ограничения движения).

import { getArmorModEffects } from "../../../combat/armor-mods.mjs";
import { qualityEffects } from "../../../constants/quality.mjs";
import { computePathPassives } from "../../../constants/aeldari-path-passives.mjs";
import { isHelmetlessEnabled, isPowerArmourHistoriesEnabled } from "../../../helpers/houserules.mjs";
import {
  isPowerArmourItem,
  isHelmetCapableArmor,
  isHelmetOffEffective,
  resolveArmorHistories
} from "../../../constants/power-armour-history.mjs";
import { itemHasMech } from "../../../constants/mech-slugs.mjs";
import { fieldModeEffects } from "../../../constants/drukhari-armor-fields.mjs";
import { armorTrainingFits } from "./predicates.mjs";

export function prepareArmorStats(ctx) {
  const { actor, system, items, buckets } = ctx;

  // ── Пассивные авто-бонусы от Путей Аэльдари ─────────────────────────────
  const pathPassives = computePathPassives(system.paths, { alignment: system.alignment });
  system.pathCharBonus = pathPassives.charBonus;

  // ── Бонусы от надетой брони к характеристикам, ранам и особенностям силовой брони ─
  const armorCharBonus = { ws: 0, bs: 0, s: 0, t: 0, ag: 0, int: 0, per: 0, wp: 0, fel: 0 };
  let armorWoundsBonus = 0;
  const armorWoundsFormulas = [];
  let armorMaxAg = Infinity;
  let hasAuramite = false;
  let armorUnS = 0;
  let armorSize = null;
  let armorStripUnnaturalAg = false;
  let armorCarrySBonus = 0;
  let armorModFlyer = 0;
  let armorNoRun = false;
  let armorNoMove = false;
  let armorNoDodge = false;
  let armorSpeedMod = 0;
  let armorHaywireReduce = 0;
  const armorModFxByArmor = new Map();
  const helmetlessEnabled = isHelmetlessEnabled();
  const historiesEnabled  = isPowerArmourHistoriesEnabled();
  const paHistoriesByArmor = new Map();
  let paInitMod = 0, paFearRating = 0, paMeleeFearBonus = 0;
  let paCohesionMod = 0, paCritDamageBonus = 0, paHordeMagBonus = 0;
  let paFearless = false, paHelmetOff = false, paPowerHelmetOff = false;
  let paHasHelmetCapable = false, paEquippedId = "", paPowerArmorId = "";
  let paPristineActive = false, paPristineSoiled = false;
  let paHeroTranceMode = "", paUnknownRoll = 0;
  let paHasPristine = false, paHasHeroSpirit = false, paHasUnknownOrigin = false;
  const paEntries = [], paActiveStates = [], paNotes = [];

  const trainings = items.filter(i => itemHasMech(i, "armour-training"))
    .map(i => `${i.name} ${i.system?.specialization || ""}`.toLowerCase());
  const gracefulGiant = items.some(i => itemHasMech(i, "graceful-giant"));

  for (const item of buckets.equippedArmor) {
    const s = item.system;
    const itemId = item.id ?? item._id ?? "";
    const isPower = isPowerArmourItem(item);
    const isHelmetCap = isHelmetCapableArmor(item);
    const itemHelmetOff = isHelmetOffEffective(item, { enabled: helmetlessEnabled });

    if (isPower && !paPowerArmorId) paPowerArmorId = itemId;
    if (isHelmetCap) {
      paHasHelmetCapable = true;
      if (!paEquippedId || isPower) paEquippedId = itemId;
    }
    if (itemHelmetOff) {
      paHelmetOff = true;
      if (isPower) paPowerHelmetOff = true;
    }

    if (historiesEnabled && isPower) {
      const h = resolveArmorHistories(actor, item, { enabled: true, helmetOff: itemHelmetOff });
      paHistoriesByArmor.set(item, h);
      if (h.active) {
        for (const ck of Object.keys(armorCharBonus)) {
          armorCharBonus[ck] += h.charValueBonus[ck] || 0;
        }
        paInitMod         += h.initMod;
        paFearRating      += h.fearRating;
        paMeleeFearBonus  += h.meleeFearBonus;
        paCohesionMod     += h.cohesionMod;
        paCritDamageBonus += h.critDamageBonus;
        paHordeMagBonus   += h.hordeMagBonus;
        if (h.fearless) paFearless = true;
        if (h.pristineActive) paPristineActive = true;
        if (h.pristineSoiled) paPristineSoiled = true;
        if (h.heroTranceMode) paHeroTranceMode = h.heroTranceMode;
        if (h.unknownRoll) paUnknownRoll = h.unknownRoll;
        for (const e of h.entries) {
          paEntries.push({ ...e, armorId: itemId, armorName: item.name || "" });
          if (e.id === "pristine") paHasPristine = true;
          if (e.id === "heros_spirit") paHasHeroSpirit = true;
          if (e.id === "unknown_origin") paHasUnknownOrigin = true;
        }
        for (const st of h.activeStates) paActiveStates.push({ ...st, armorId: itemId });
        paNotes.push(...h.notes);
      }
    }

    if (s.auramite) hasAuramite = true;
    armorCharBonus.s  += s.strengthBonus || 0;
    // Столбец «W» у аспектной, друкхарской и экзодитской брони — это бонус к Ранам, НЕ к Силе Воли.
    // Для обратной совместимости со старыми мирами до синхронизации подхватываем legacy s.wpBonus как бонус Ран.
    const rawWoundsBonus = Number(s.woundsBonus) || 0;
    const legacyWoundsBonus = rawWoundsBonus === 0 ? (Number(s.wpBonus) || 0) : 0;
    armorWoundsBonus += rawWoundsBonus || legacyWoundsBonus;
    const wFormula = String(s.woundsFormula || "").trim();
    if (wFormula) armorWoundsFormulas.push(wFormula);
    const aFx = getArmorModEffects(actor, item, ctx.armorModsByHost);
    armorModFxByArmor.set(item, aFx);
    const fld = fieldModeEffects(item);
    const nm = String(item.name || "");
    const terminator = s.armorType === "terminator" || s.armorType === "exosuit" || (s.armorType === "power" && s.apSecond?.kind === "super");
    const trained = trainings.some(t => armorTrainingFits(t, s, terminator));
    const giant   = gracefulGiant && terminator;
    // Корона Нейроннекторов: на силовой броне / экзоскелете −10/−15 к штрафу A и +10/+15 к Max.A.
    const isNeuralConnectable = isPower || terminator;
    const crownMaxAg = isNeuralConnectable ? (Number(ctx.implantArmorMaxAgBonus) || 0) : 0;
    const crownAgRed = isNeuralConnectable ? (Number(ctx.implantArmorAgReduce) || 0) : 0;
    // В листах и пресетах maxAgility <= 0 / пусто / >= 100 означает «без ограничения Ловкости».
    const rawMaxAg = (s.maxAgility === undefined || s.maxAgility === null || s.maxAgility === "") ? 100 : Number(s.maxAgility);
    const hasBaseCap = Number.isFinite(rawMaxAg) && rawMaxAg > 0 && rawMaxAg < 100;
    let cap = hasBaseCap
      ? rawMaxAg + (qualityEffects(item).auto.maxAgiMod || 0)
          + (aFx.maxAgilityMod || 0)
          + (trained ? 10 : 0) + (giant ? 10 : 0) + crownMaxAg
      : 100;
    if (aFx.maxAgilityCap > 0) cap = Math.min(cap, aFx.maxAgilityCap);
    if (cap < 100) armorMaxAg = Math.min(armorMaxAg, Math.max(0, cap));
    if (aFx.stripUnnaturalAg) armorStripUnnaturalAg = true;
    armorCarrySBonus   += aFx.carrySBonus || 0;
    armorModFlyer       = Math.max(armorModFlyer, aFx.flyer || 0);
    if (aFx.noRun || /Мк\s*I\s+Сатурнин|Мк\s*II\s+Катафракт|Боевой\s+Доспех\s+Центурион|Saturnine|Cataphractii|Centurion\s+Warsuit/i.test(nm)) armorNoRun = true;
    if (aFx.noMove)       armorNoMove = true;
    if (aFx.noDodge || /Боевой\s+Доспех\s+Центурион|Centurion\s+Warsuit/i.test(nm)) armorNoDodge = true;
    if (/Боевой\s+Доспех\s+Парагон|Paragon\s+Warsuit/i.test(nm)) armorSpeedMod += 4;
    armorHaywireReduce += aFx.haywireReduce || 0;
    const rawAgPen = (Number(s.agPenalty) || 0) + (Number(fld.agPenalty) || 0);
    const pen = Math.max(0, rawAgPen - (trained ? 5 : 0) - (giant ? 10 : 0) - crownAgRed);
    armorCharBonus.ag -= pen;
    armorUnS = Math.max(armorUnS, Number(s.unS) || 0);
    if (Number(s.sizeMin) > 0) armorSize = Math.max(armorSize ?? -99, Number(s.sizeMin));
  }

  const baseFearRating = ctx.traitFearRating;
  if (paInitMod) {
    ctx.traitInitMod += paInitMod;
    system.talentInitMod = ctx.traitInitMod;
  }
  if (paFearRating > 0) {
    ctx.traitFearRating = Math.min(4, ctx.traitFearRating + paFearRating);
    system.fearRating = ctx.applyClawFear(ctx.traitFearRating);
  }

  system.powerArmour = {
    equippedId: paEquippedId,
    powerArmorId: paPowerArmorId,
    hasPowerArmour: Boolean(paPowerArmorId),
    hasHelmetCapable: paHasHelmetCapable,
    helmetOff: paHelmetOff,
    powerHelmetOff: paPowerHelmetOff,
    helmetlessEnabled,
    historiesEnabled,
    histories: paEntries,
    activeStates: paActiveStates,
    initMod: paInitMod,
    fearRating: paFearRating,
    meleeFearBonus: paMeleeFearBonus,
    cohesionMod: paCohesionMod,
    critDamageBonus: paCritDamageBonus,
    hordeMagBonus: paHordeMagBonus,
    fearless: paFearless,
    pristineActive: paPristineActive,
    pristineSoiled: paPristineSoiled,
    heroTranceMode: paHeroTranceMode,
    unknownRoll: paUnknownRoll,
    hasPristine: paHasPristine,
    hasHeroSpirit: paHasHeroSpirit,
    hasUnknownOrigin: paHasUnknownOrigin,
    notes: paNotes
  };
  system.armorCharBonus = armorCharBonus;
  system.armorMaxAg = Number.isFinite(armorMaxAg) ? armorMaxAg : null;
  system.armorStripUnnaturalAg = armorStripUnnaturalAg;
  system.armorUnS = armorUnS;
  system.auramite = hasAuramite;

  Object.assign(ctx, {
    pathPassives,
    armorCharBonus,
    armorWoundsBonus,
    armorWoundsFormulas,
    armorMaxAg,
    armorUnS,
    armorSize,
    armorStripUnnaturalAg,
    armorCarrySBonus,
    armorModFlyer,
    armorNoRun,
    armorNoMove,
    armorNoDodge,
    armorSpeedMod,
    armorHaywireReduce,
    armorModFxByArmor,
    helmetlessEnabled,
    historiesEnabled,
    paHistoriesByArmor,
    paFearRating,
    baseFearRating
  });
}
