// module/sheets/character/creation/apply-actor-state.mjs
// Подготовка контекста создания, запись базовых полей актора и пост-инициализация пулов.

import { aptitudeKey } from "../../../constants/characteristics.mjs";
import { getAstartesHouseruleMods } from "../../../helpers/houserules.mjs";
import { CREATION_ROLL_CHARS } from "../shared.mjs";
import { imperialFaithByKey } from "../../../constants/imperial-faith.mjs";
import { navigatorHouseByKey } from "../../../constants/navigator-houses.mjs";
import { isAeldariBranch, effectiveAeldariBranch, computeAeldariOriginBundle } from "../../../constants/aeldari-chargen.mjs";
import { isNecronRace, computeNecronOriginBundle } from "../../../constants/necrons/chargen.mjs";
import { resolveHomeworldEffects } from "../../../constants/homeworlds.mjs";
import { applyCharShifts, charShiftBudget, parseFateRollTable, evaluateFateRoll, SEER_PATH_KEYS } from "../../../apps/chargen/constants.mjs";
import { fastLearnerPctFromCreation, applyFastLearnerXp } from "../../../constants/fast-learner.mjs";
import { flushTalentHookQueue } from "../../../helpers/talent-queue.mjs";

export function getFlagSafe(doc, scope, key) {
  if (typeof doc?.getFlag === "function") return doc.getFlag(scope, key);
  return doc?.flags?.[scope]?.[key];
}

export function prepareCreationContext(sheet, params) {
  const {
    raceKey, subraceKey, alignment, archKey, ynnariPast, harlequinPast,
    startingXp = null, charMode = "roll",
    charRolls = null, charShifts = null, aptitudes = null, aspirations = null, divination = null, homeworld = null,
    faith = null, geneSeed = null, paths = null, activePathKey = undefined,
    gearPicks = null, gearLibraryPicks = null, skillPicks = null, talentPicks = null,
    freeTalentPicks = null, psychicPicks = null, techPicks = null,
    navigatorHouse = null, spliceAdaptations = null,
    infValue = null, gearPointPicks = null, loyal = null, aeldariOrigin = null, necronOrigin = null,
    archCharPicks = null, subCharPicks = null,
    fateRollValue = null, archCorRollValue = null, halfEldarChoices = null,
    eldanarFriendlyChars = null, eldanarFriendlySkills = null,
    gearUpgrades = null, gearExchanges = null, scopedGp = null
  } = params;

  const { race, arch, sub, past, pastKey } =
    sheet._resolveCreation({ raceKey, subraceKey, archKey, ynnariPast, harlequinPast });
  const isAelBranch = isAeldariBranch(raceKey);
  const isNec = isNecronRace(raceKey);
  const necronBundle = isNec ? computeNecronOriginBundle(necronOrigin || {}, { arch }) : null;
  const aelEffBranch = isAelBranch
    ? effectiveAeldariBranch(raceKey, raceKey === "ynnari" ? ynnariPast : harlequinPast)
    : "";
  const mergedArchPicks = archCharPicks || aeldariOrigin?.archCharPicks || {};
  const mergedSubPicks = subCharPicks || aeldariOrigin?.subCharPicks || {};
  const aelBundle = (isAelBranch || arch?.charChoice || sub?.charChoice)
    ? computeAeldariOriginBundle({
        raceKey: isAelBranch ? raceKey : "",
        subKey: subraceKey || "",
        archKey: archKey || "",
        ynnariPast: raceKey === "ynnari" ? (ynnariPast || "") : "",
        harlequinPast: raceKey === "harlequin" ? (harlequinPast || "") : "",
        ...(isAelBranch ? (aeldariOrigin || {}) : {}),
        world: isAelBranch ? (aeldariOrigin?.world || aeldariOrigin?.aelWorld || "") : "",
        band: isAelBranch ? (aeldariOrigin?.band || aeldariOrigin?.aelBand || "") : "",
        aelBandNoStats: isAelBranch ? Boolean(aeldariOrigin?.bandNoStats ?? aeldariOrigin?.aelBandNoStats) : false,
        archCharPicks: mergedArchPicks,
        subCharPicks: mergedSubPicks
      }, { arch, sub })
    : null;
  const psyAwakeningOn = Boolean(aeldariOrigin?.psyAwakening && ["azuriane", "exodite"].includes(aelEffBranch));
  const ynnariRevenantOn = Boolean(aeldariOrigin?.ynnariRevenant && raceKey === "ynnari");
  const aelPrBonus = Number(aelBundle?.prBonus) || 0;
  const drukhariDropImm = Boolean(aeldariOrigin?.drukhariDropImmortality && raceKey === "drukhari" && !subraceKey);
  const aspirList = Array.isArray(aspirations) ? aspirations : (Array.isArray(aspirations?.list) ? aspirations.list : null);
  const aspFx = (!Array.isArray(aspirations) && aspirations?.autoApply !== false) ? (aspirations?.fx || null) : null;
  const divFx = divination?.autoApply !== false ? (divination?.fx || null) : null;
  const hwResolved = homeworld?.key ? (homeworld.fx?.entry ? homeworld.fx : resolveHomeworldEffects(homeworld)) : null;
  const hwFx = (homeworld?.key && homeworld?.autoApply !== false) ? hwResolved : null;
  const house = subraceKey === "navigator"
    ? navigatorHouseByKey(typeof navigatorHouse === "string" ? navigatorHouse : navigatorHouse?.key)
    : null;
  const houseMutationKey = typeof navigatorHouse === "object" ? navigatorHouse?.mutationKey || "" : "";
  const tradition = imperialFaithByKey(faith?.key);
  const hePsyClass = halfEldarChoices?.psykerClass ?? halfEldarChoices?.psyker;

  return {
    raceKey, subraceKey, alignment, archKey, ynnariPast, harlequinPast,
    startingXp, charMode, charRolls, charShifts, aptitudes, aspirations, divination, homeworld,
    faith, geneSeed, paths, activePathKey,
    gearPicks, gearLibraryPicks, skillPicks, talentPicks, freeTalentPicks, psychicPicks, techPicks,
    navigatorHouse, spliceAdaptations, infValue, gearPointPicks, loyal, aeldariOrigin, necronOrigin,
    fateRollValue, archCorRollValue, halfEldarChoices,
    eldanarFriendlyChars, eldanarFriendlySkills,
    gearUpgrades, gearExchanges, scopedGp,
    race, arch, sub, past, pastKey,
    isAelBranch, isNec, necronBundle, aelEffBranch, aelBundle, psyAwakeningOn, ynnariRevenantOn, aelPrBonus, drukhariDropImm,
    aspirList, aspFx, divFx, hwResolved, hwFx, house, houseMutationKey, tradition, hePsyClass
  };
}

export async function applyCreationActorState(sheet, ctx) {
  const actor = sheet.actor;
  const chars = actor.system.characteristics;
  const {
    raceKey, subraceKey, alignment, ynnariPast, harlequinPast, startingXp,
    charRolls, charShifts, aptitudes, divination, homeworld, faith, geneSeed,
    paths, activePathKey, infValue, loyal, aeldariOrigin, necronOrigin, fateRollValue, archCorRollValue, spliceAdaptations,
    race, arch, sub, past, pastKey, isAelBranch, isNec, necronBundle, aelBundle, psyAwakeningOn,
    ynnariRevenantOn, aelPrBonus, drukhariDropImm, aspirList, aspFx, divFx,
    hwResolved, hwFx, house, tradition, hePsyClass
  } = ctx;

  const updates = {
    "system.race":           raceKey,
    "system.subrace":        subraceKey || "",
    "system.alignment":      (isAelBranch || isNec) ? "" : (alignment || "loyalist"),
    "system.archetype":      arch?.name || "",
    "system.navigatorHouse": house?.name || "",
    "system.ynnariPast":     raceKey === "ynnari" ? (ynnariPast || "") : "",
    "system.harlequinPast":  raceKey === "harlequin" ? (harlequinPast || "") : ""
  };
  const godNameMap = { "слаанеш": "slaanesh", "нургл": "nurgle", "кхорн": "khorne", "тзинч": "tzeentch", "slaanesh": "slaanesh", "nurgle": "nurgle", "khorne": "khorne", "tzeentch": "tzeentch" };
  const forcedGod = raceKey === "naga"
    ? "slaanesh"
    : godNameMap[String(sub?.god || "").trim().toLowerCase()] || "";
  if (forcedGod) updates["system.patronGod"] = forcedGod;

  if (isAelBranch && aeldariOrigin) {
    updates["system.world"]             = aeldariOrigin.world || aeldariOrigin.aelWorld || "";
    updates["system.band"]              = aeldariOrigin.band || aeldariOrigin.aelBand || "";
    updates["system.drukhariFaction"]   = aeldariOrigin.drukhariFaction || "";
    updates["system.drukhariDistrict"]  = aeldariOrigin.drukhariDistrict || "";
    updates["system.harlequinMasque"]   = aeldariOrigin.harlequinMasque || "";
    updates["system.harlequinRoleMask"] = aeldariOrigin.harlequinRoleMask || "";
    updates["system.exoditeWorld"]      = aeldariOrigin.exoditeWorld || "";
    updates["system.exoditeWorldName"]  = aeldariOrigin.exoditeWorldName || "";
  } else if (!isAelBranch) {
    updates["system.world"]             = "";
    updates["system.band"]              = "";
    updates["system.drukhariFaction"]   = "";
    updates["system.drukhariDistrict"]  = "";
    updates["system.harlequinMasque"]   = "";
    updates["system.harlequinRoleMask"] = "";
    updates["system.exoditeWorld"]      = "";
    updates["system.exoditeWorldName"]  = "";
  }
  if (isAelBranch) {
    updates["system.virtue"]    = "";
    updates["system.patronGod"] = "";
    updates["system.possessed"] = false;
    updates["flags.warhammer-dbc.ynnariRevenant"] = Boolean(ynnariRevenantOn);
    updates["flags.warhammer-dbc.psyAwakening"]   = Boolean(psyAwakeningOn);
  }
  if (isNec && necronBundle) {
    updates["system.virtue"]    = "";
    updates["system.patronGod"] = "";
    updates["system.possessed"] = false;
    updates["system.isPsyker"]  = false;
    const prevNec = getFlagSafe(actor, "warhammer-dbc", "necron") || {};
    const crStart = arch?.isCryptek ? (Number(arch.cryptekRank) || 1) : 0;
    updates["flags.warhammer-dbc.necron"] = {
      ...prevNec,
      isNecron: true,
      protocols: necronBundle.protocols,
      dynasty: necronBundle.dynasty.id,
      subraceId: necronBundle.subrace.id,
      destroyerChassis: necronBundle.subraceChassis?.id || "",
      echoId: necronBundle.echo.id,
      shellId: necronBundle.shell?.id || "awakened",
      discipline: arch?.isCryptek ? (necronBundle.discipline?.id || "technomancy") : "",
      cr: crStart,
      principle: necronBundle.principle.id,
      quirk: necronBundle.quirk?.id || "",
      livingMetal: Number(necronBundle.startingLm) || 0,
      flayer: Number(necronBundle.curses?.flayer) || 0,
      destroyer: Number(necronBundle.curses?.destroyer) || 0,
      degradation: Number(necronBundle.curses?.degradation) || 0
    };
    if (arch?.isCryptek) {
      updates["flags.warhammer-dbc.cryptek"] = {
        cr: crStart,
        focus: "comm",
        chair: "none",
        pariahTitle: Boolean(necronBundle.pariahMandate),
        nodalSpent: 0,
        pulsesSpent: 0,
        workshopRank: 1,
        livingMetal: Number(necronBundle.startingLm) || 0
      };
    }
  }
  updates["system.eldanarFriendlyChars"] = (subraceKey === "eldanar" && Array.isArray(ctx.eldanarFriendlyChars))
    ? [...new Set(ctx.eldanarFriendlyChars)].slice(0, 3) : [];
  updates["system.eldanarFriendlySkills"] = (subraceKey === "eldanar" && Array.isArray(ctx.eldanarFriendlySkills))
    ? [...new Set(ctx.eldanarFriendlySkills)].slice(0, 6) : [];
  if (tradition) {
    updates["system.imperialFaith.traditionKey"] = tradition.key;
    updates["system.imperialFaith.tradition"] = tradition.name;
    updates["system.imperialFaith.patronSaint"] = tradition.patron ? (faith.patronSaint || "") : "";
  } else {
    updates["system.imperialFaith.traditionKey"] = "";
    updates["system.imperialFaith.tradition"] = "";
    updates["system.imperialFaith.patronSaint"] = "";
  }
  if (geneSeed && raceKey === "astartes") {
    updates["system.geneSeed.legion"]         = geneSeed.legion || "";
    updates["system.geneSeed.chapter"]        = geneSeed.chapter || "";
    updates["system.geneSeed.cultureLegion"]  = geneSeed.cultureLegion || "";
    updates["system.geneSeed.cultureChapter"] = geneSeed.cultureChapter || "";
  } else if (raceKey !== "astartes") {
    updates["system.geneSeed.legion"]         = "";
    updates["system.geneSeed.chapter"]        = "";
    updates["system.geneSeed.cultureLegion"]  = "";
    updates["system.geneSeed.cultureChapter"] = "";
  }
  if (arch?.isPsyker)     updates["system.isPsyker"]     = true;
  if (arch?.isTechpriest) updates["system.isTechpriest"] = true;
  if (arch?.psykerClass)  updates["system.psyker.class"] = arch.psykerClass;

  const flPct = fastLearnerPctFromCreation({ raceKey, race, past, sub, spliceAdaptations });
  const prevFlBonus = Number(getFlagSafe(actor, "warhammer-dbc", "fastLearnerStartXpBonus")) || 0;
  const prevBonusXp = Number(getFlagSafe(actor, "warhammer-dbc", "originBonusXp")) || 0;
  const nextBonusXp = Math.max(0, Number(aelBundle?.bonusXp) || 0);
  const curXpTotal = Number(actor._source?.system?.experience?.total ?? actor.system.experience?.total) || 0;
  const baseStartXp = startingXp != null ? Math.max(0, Math.trunc(Number(startingXp) || 0)) : null;
  const nextFlBonus = baseStartXp != null ? applyFastLearnerXp(baseStartXp, flPct).bonus : prevFlBonus;
  const fastLearnerXpBonus = baseStartXp != null ? nextFlBonus : 0;
  if (baseStartXp != null || nextBonusXp !== prevBonusXp || nextFlBonus !== prevFlBonus) {
    const prevBaseOnActor = Math.max(0, curXpTotal - prevFlBonus - prevBonusXp);
    const nextBase = baseStartXp != null ? Math.max(baseStartXp, prevBaseOnActor) : prevBaseOnActor;
    const nextTotalXp = Math.max(0, nextBase + nextFlBonus + nextBonusXp);
    if (nextTotalXp !== curXpTotal) {
      updates["system.experience.total"] = nextTotalXp;
    }
    if (nextBonusXp !== prevBonusXp) {
      updates["flags.warhammer-dbc.originBonusXp"] = nextBonusXp;
    }
    if (baseStartXp != null) {
      updates["flags.warhammer-dbc.creationBaseStartXp"] = baseStartXp;
    }
    if (nextFlBonus !== prevFlBonus) {
      updates["flags.warhammer-dbc.fastLearnerStartXpBonus"] = nextFlBonus;
    }
  }
  const prevRaceXp = Number(getFlagSafe(actor, "warhammer-dbc", "raceXpCost")) || 0;
  const nextRaceXp = Math.max(0, Number(race?.cost) || 0);
  const prevSubXp = Number(getFlagSafe(actor, "warhammer-dbc", "subraceXpCost")) || 0;
  const nextSubXp = necronBundle ? necronBundle.subraceXpCost : (aelBundle?.waiveTruebornXp && subraceKey === "truebornDrukhari") ? 0 : Math.max(0, Number(sub?.cost) || 0);
  if (nextRaceXp !== prevRaceXp || nextSubXp !== prevSubXp) {
    const curOther = Number(actor._source?.system?.experience?.spentOther ?? actor.system.experience?.spentOther) || 0;
    updates["system.experience.spentOther"] = Math.max(0, curOther - prevRaceXp + nextRaceXp - prevSubXp + nextSubXp);
    if (nextRaceXp !== prevRaceXp) {
      updates["flags.warhammer-dbc.raceXpCost"] = nextRaceXp;
      updates["flags.warhammer-dbc.raceXpLabel"] = nextRaceXp > 0 ? (race?.label || raceKey || "") : "";
    }
    if (nextSubXp !== prevSubXp) {
      updates["flags.warhammer-dbc.subraceXpCost"] = nextSubXp;
      updates["flags.warhammer-dbc.subraceXpLabel"] = nextSubXp > 0 ? (necronBundle?.subrace?.name || sub?.label || subraceKey || "") : "";
    }
  }
  // subraceCharMods записываем ниже ТОЛЬКО для тех характеристик, чья база реально выставляется в этом коммите.

  // Серый Человек (br[2760-2761]): Связанный псайкер (PR 1). Не пишем неиспользуемый psyker.baseRating.
  if (subraceKey === "grayman" || sub?.isPsyker) {
    const minPr = Number(sub?.psyRating) || 1;
    updates["system.isPsyker"] = true;
    updates["system.psyker.class"] = sub?.psyClass || "bound";
    updates["system.psyker.rating"] = Math.max(Number(actor.system.psyker?.rating) || 0, minPr);
  }
  if (raceKey === "halfEldar" && subraceKey !== "grayman" && (hePsyClass === "bound" || hePsyClass === "unbound")) {
    updates["system.isPsyker"] = true;
    updates["system.psyker.class"] = hePsyClass;
  }
  if (["azuriane", "exodite", "harlequin", "ynnari"].includes(raceKey) || ["azuriane", "exodite"].includes(pastKey)
      || ynnariRevenantOn || psyAwakeningOn || aelPrBonus > 0) {
    updates["system.isPsyker"] = true;
    const rawPsyCls = actor._source?.system?.psyker?.class;
    if (!arch?.psykerClass && !sub?.psyClass && (!rawPsyCls || rawPsyCls === "bound") && raceKey !== "drukhari" && subraceKey !== "grayman") {
      updates["system.psyker.class"] = "ancientMastery";
    }
  }

  let rolledStartCor = 0;
  const extraCorMod = (Number(aspFx?.cor) || 0) + (Number(divFx?.cor) || 0);
  if (raceKey === "harlequin" || isNec) {
    updates["system.corruption.value"] = 0;
  } else if (!(actor.system.corruption?.value > 0)) {
    const isEldanar = subraceKey === "eldanar";
    let corSum = 0;
    if (!isEldanar) {
      const corSources = [
        { val: race?.startCor, isArch: false },
        { val: sub?.startCor, isArch: false },
        { val: arch?.startCor, isArch: true }
      ];
      for (const { val: src, isArch } of corSources) {
        if (!src) continue;
        if (isArch && archCorRollValue != null && Number.isFinite(Number(archCorRollValue)) && Number(archCorRollValue) > 0) {
          corSum += Math.floor(Number(archCorRollValue));
        } else {
          corSum += (typeof src === "number") ? src : (await sheet._rollWoundsFormula(String(src)));
        }
      }
      for (const expr of (aelBundle?.corExprs || [])) {
        if (!expr) continue;
        const s = String(expr).trim();
        const num = Number(s);
        if (Number.isFinite(num)) corSum += num;
        else if (s.startsWith("-")) corSum -= (await sheet._rollWoundsFormula(s.slice(1)));
        else corSum += (await sheet._rollWoundsFormula(s));
      }
      let hwCorMod = Number(hwFx?.cor) || 0;
      if (hwCorMod === 0 && hwFx?.corRoll) {
        hwCorMod = await sheet._rollWoundsFormula(hwFx.corRoll);
      }
      corSum += extraCorMod + hwCorMod;
    }
    if (corSum > 0) {
      updates["system.corruption.value"] = corSum;
      rolledStartCor = corSum;
    }
  }

  if (raceKey === "drukhari" || isNec) {
    updates["system.insanity.value"] = 0;
  } else if ((["azuriane", "exodite"].includes(raceKey) || ["azuriane", "exodite"].includes(pastKey))
      && !getFlagSafe(actor, "warhammer-dbc", "crystalMindHalved")) {
    const curIns = (Number(actor.system.insanity?.value) || 0) + (Number(divFx?.insanity) || 0);
    if (curIns > 0) {
      updates["system.insanity.value"] = Math.floor(curIns / 2);
      updates["flags.warhammer-dbc.crystalMindHalved"] = true;
      if ((Number(divFx?.insanity) || 0) > 0) {
        updates["flags.warhammer-dbc.divInsanityApplied"] = true;
      }
    }
  } else if ((Number(divFx?.insanity) || 0) > 0 && !getFlagSafe(actor, "warhammer-dbc", "divInsanityApplied")) {
    updates["system.insanity.value"] = (Number(actor.system.insanity?.value) || 0) + (Number(divFx.insanity) || 0);
    updates["flags.warhammer-dbc.divInsanityApplied"] = true;
  }

  if (raceKey !== "custodes" && aspirList?.length) updates["system.aspirations"] = aspirList;
  if (divination?.id) {
    updates["system.bio.divination"] = divination.text || "";
    updates["system.bio.divinationId"] = divination.id;
    updates["system.bio.divinationRoll"] = Number(divination.roll) || 0;
  }
  if (homeworld?.key) {
    const hwAuto = homeworld.autoApply !== false;
    updates["system.bio.homeworld"] = homeworld.name || hwResolved?.entry?.name || "";
    updates["system.bio.homeworldId"] = homeworld.key || "";
    updates["system.bio.homeworldAutoApply"] = hwAuto;
    updates["flags.warhammer-dbc.homeworldAutoApply"] = hwAuto;
    updates["system.bio.homeworldText"] = homeworld.text || hwResolved?.summaryText || "";
    updates["system.bio.homeworldFriendlyLores"] = hwAuto && Array.isArray(hwFx?.friendlyLores) ? [...hwFx.friendlyLores] : [];
    updates["system.bio.homeworldPsyniscienceLock"] = hwAuto && Boolean(hwFx?.psyniscienceLock);
  } else {
    updates["system.bio.homeworld"] = "";
    updates["system.bio.homeworldId"] = "";
    updates["system.bio.homeworldAutoApply"] = true;
    updates["flags.warhammer-dbc.homeworldAutoApply"] = true;
    updates["system.bio.homeworldText"] = "";
    updates["system.bio.homeworldFriendlyLores"] = [];
    updates["system.bio.homeworldPsyniscienceLock"] = false;
  }

  const existingPaths = Array.isArray(actor.system.paths)
    ? actor.system.paths
    : Object.values(actor.system.paths || {});
  let appliedPaths = [];
  if (paths?.length && !existingPaths.some(r => r?.key)) {
    const hasExplicitActive = activePathKey !== undefined || paths.some(p => typeof p?.active === "boolean");
    appliedPaths = paths.map((p, i) => ({
      key: p.key,
      grade: p.grade || "novice",
      active: hasExplicitActive
        ? (activePathKey !== undefined ? Boolean(activePathKey && activePathKey === p.key) : Boolean(p.active))
        : (i === paths.length - 1),
      picks: { f: [], x: [] }
    }));
    updates["system.paths"] = appliedPaths;
  } else if (existingPaths.some(r => r?.key)) {
    // Выдаём дары только тем Путям, которые действительно сохранены на актёре (не фантомным новым строкам).
    appliedPaths = existingPaths.filter(r => r?.key).map(p => ({ key: p.key, grade: p.grade || "novice" }));
  }

  const sum = sheet._creationCharSum({ race, past, arch, sub });
  const shiftMods = applyCharShifts(charShifts || [], charShiftBudget(race, sub, past));
  const rawBaseAccum = {};
  for (const [k, v] of Object.entries(sum)) {
    if ((chars[k]?.base || 0) === 0) {
      const roll = (charRolls && CREATION_ROLL_CHARS.includes(k)) ? (charRolls[k] || 0) : 0;
      const shift = CREATION_ROLL_CHARS.includes(k) ? (shiftMods[k] || 0) : 0;
      rawBaseAccum[k] = v + roll + shift;
    }
  }

  let rolledRaceFate = null;
  if (isNec) {
    const rawFateMax = Number(actor._source?.system?.fate?.max ?? actor.system.fate?.max) || 0;
    const rawFateBase = Number(actor._source?.system?.fate?.base ?? actor.system.fate?.base) || 0;
    if (rawFateMax === 0 && rawFateBase === 0) {
      const infInit = Math.max(10, Number(infValue) || 20);
      const epInit = Math.max(1, Math.floor(infInit / 10)) + (necronBundle?.dynasty?.id === "ithakas" ? 1 : 0);
      rolledRaceFate = epInit;
      updates["system.fate.base"] = epInit;
      updates["system.fate.max"] = epInit;
      updates["system.fate.value"] = epInit;
    }
  } else if (race?.fateRoll && raceKey !== "drukhari") {
    const rawFateMax = Number(actor._source?.system?.fate?.max ?? actor.system.fate?.max) || 0;
    const rawFateBase = Number(actor._source?.system?.fate?.base ?? actor.system.fate?.base) || 0;
    if (rawFateMax === 0 && rawFateBase === 0) {
      if (fateRollValue != null && Number.isFinite(Number(fateRollValue))) {
        rolledRaceFate = Math.max(0, Number(fateRollValue));
      } else {
        const ft = parseFateRollTable(race.fateRoll);
        if (ft) {
          const die = await sheet._rollWoundsFormula(ft.formula);
          rolledRaceFate = evaluateFateRoll(race.fateRoll, die);
        }
      }
      if (rolledRaceFate != null) {
        updates["system.fate.base"] = rolledRaceFate;
        updates["system.fate.max"] = rolledRaceFate;
        updates["system.fate.value"] = rolledRaceFate;
        updates["flags.warhammer-dbc.fateRollValue"] = rolledRaceFate;
      }
    }
  }

  const w0 = await sheet._rollWoundsFormula(necronBundle?.woundsFormula ?? arch?.wounds);
  const allWBonusTraits = [...(race?.traits || []), ...(past?.traits || []), ...(sub?.traits || []), ...(arch?.trait ? [arch.trait] : []), ...(arch?.extraTraits || []), ...(hwFx?.traits || [])];
  const traitWBonus = allWBonusTraits.reduce((s, t) => s + (Number(t?.effects?.woundsBonus) || 0), 0);
  const hrAstartes = getAstartesHouseruleMods({ type: actor.type || "character", system: { race: raceKey } });
  const extraWoundsMod = (Number(aspFx?.wounds) || 0) + (Number(divFx?.wounds) || 0) + (Number(hwFx?.wounds) || 0) + (Number(aelBundle?.woundsMod) || 0);
  const rawWoundsMax = Number(actor._source?.system?.wounds?.max ?? actor.system.wounds?.max) || 0;
  const w = w0 ? Math.max(1, w0 + (Number(race?.woundsMod) || 0) + (Number(past?.woundsMod) || 0) + extraWoundsMod) : 0;
  if (w && rawWoundsMax === 0) {
    updates["system.wounds.max"] = w;
    updates["system.wounds.value"] = w + traitWBonus + (hrAstartes.wounds || 0);
  }

  if (loyal) {
    updates["system.loyalMindset"] = loyal.mindset || "";
    updates["system.loyalOrigin"] = loyal.origin || "";
    for (const [k, v] of Object.entries(loyal.mods || {})) {
      if (rawBaseAccum[k] != null) rawBaseAccum[k] += Number(v) || 0;
    }
  }
  if (aelBundle) {
    for (const src of [aelBundle.resolvedMods, aelBundle.resolvedArchMods, aelBundle.resolvedSubMods]) {
      for (const [k, v] of Object.entries(src || {})) {
        if (k === "inf" || !v) continue;
        if (rawBaseAccum[k] != null) rawBaseAccum[k] += Number(v) || 0;
      }
    }
  }
  if (necronBundle?.charMods) {
    for (const [k, v] of Object.entries(necronBundle.charMods)) {
      if (rawBaseAccum[k] != null && v) rawBaseAccum[k] += Number(v) || 0;
    }
  }
  for (const src of [aspFx?.chars, divFx?.chars, hwFx?.chars]) {
    for (const [k, v] of Object.entries(src || {})) {
      if (rawBaseAccum[k] != null && v) rawBaseAccum[k] += Number(v) || 0;
    }
  }
  // Единый clamp Math.max(1, ...) ПОСЛЕ сложения всех плоских модификаторов (совпадает с _totals() в Мастере).
  for (const [k, totalVal] of Object.entries(rawBaseAccum)) {
    updates[`system.characteristics.${k}.base`] = Math.max(1, totalVal);
  }
  // Сохраняем subraceCharMods ТОЛЬКО для тех характеристик, база которых действительно записана в этом запуске.
  const writtenBaseKeys = new Set(Object.keys(rawBaseAccum));
  if (writtenBaseKeys.size) {
    const appliedSubMods = {};
    for (const [k, v] of Object.entries(sub?.charMods || {})) {
      if (writtenBaseKeys.has(k) && Number(v)) appliedSubMods[k] = Number(v);
    }
    if (Object.keys(appliedSubMods).length) {
      updates["flags.warhammer-dbc.subraceCharMods"] = appliedSubMods;
    } else if (getFlagSafe(actor, "warhammer-dbc", "subraceCharMods")) {
      updates["flags.warhammer-dbc.-=subraceCharMods"] = null;
    }
  }
  // Урезаем дружественные знания Исследовательской Станции по итоговому Int.b × 2, если Int оказался ниже прикидки.
  if (homeworld?.key === "researchStation" && Array.isArray(updates["system.bio.homeworldFriendlyLores"])) {
    const finalInt = updates["system.characteristics.int.base"] ?? (Number(chars.int?.base) || 0);
    const maxLores = Math.max(2, Math.floor(finalInt / 10) * 2);
    if (updates["system.bio.homeworldFriendlyLores"].length > maxLores) {
      updates["system.bio.homeworldFriendlyLores"] = updates["system.bio.homeworldFriendlyLores"].slice(0, maxLores);
    }
  }

  const effTotalXp = Math.max(
    updates["system.experience.total"] ?? 0,
    baseStartXp != null ? applyFastLearnerXp(baseStartXp, flPct).total : 0,
    Number(actor.system.experience?.total) || 0
  );
  const loyalInfCap = (alignment === "loyalist" && !isAelBranch && !isNec && raceKey !== "sslyth")
    ? (effTotalXp >= 20000 ? 65 : 60)
    : (isNec ? 60 : Infinity);
  if (infValue != null && (chars.inf?.base || 0) === 0) {
    updates["system.characteristics.inf.base"] = Math.min(loyalInfCap, Number(infValue) || 0);
  } else if (arch?.infBase != null && (chars.inf?.base || 0) === 0) {
    const infTotal = necronBundle ? (Number(infValue) || necronBundle.startInf) : Math.max(0, Number(arch.infBase) + (Number(necronBundle?.infMod) || 0) + (Number(hwFx?.infBonus) || 0) + (Number(aspFx?.inf) || 0));
    updates["system.characteristics.inf.base"] = Math.min(loyalInfCap, infTotal);
  } else if (arch?.infRoll && (chars.inf?.base || 0) === 0) {
    const bestOf = Math.max(1, Number(sub?.infBestOf) || 1);
    let infv = 0;
    for (let i = 0; i < bestOf; i++) {
      const r = await sheet._rollWoundsFormula(arch.infRoll);
      if (r > infv) infv = r;
    }
    if (infv) {
      const dropImmBonus = drukhariDropImm ? (await sheet._rollWoundsFormula("3d5")) : 0;
      const infTotal = infv + (Number(sub?.charMods?.inf) || 0) + (Number(aelBundle?.infBonus) || 0) + (Number(hwFx?.infBonus) || 0) + (Number(aspFx?.inf) || 0) + dropImmBonus;
      updates["system.characteristics.inf.base"] = Math.min(loyalInfCap, infTotal);
    }
  } else if (hwFx?.infBonus && updates["system.characteristics.inf.base"] != null) {
    updates["system.characteristics.inf.base"] = Math.min(loyalInfCap, updates["system.characteristics.inf.base"] + Number(hwFx.infBonus));
  }

  if (Array.isArray(aptitudes) && aptitudes.length) {
    const cleanApts = [...new Set(aptitudes.map(x => aptitudeKey(x)).filter(k => k && k !== "general" && (!isNec || k !== "psyker")))].slice(0, 8);
    if (cleanApts.length) updates["system.aptitudes"] = cleanApts;
  }

  await actor.update(updates);
  return { appliedPaths, rolledRaceFate, nextSubXp, rolledStartCor, fastLearnerXpBonus, fastLearnerPct: flPct };
}

export async function applyCreationPostPools(sheet, ctx, { rolledRaceFate, appliedPaths = [] }) {
  const actor = sheet.actor;
  const { raceKey, race, past, sub, arch, isAelBranch, aelPrBonus, psyAwakeningOn, ynnariRevenantOn, divFx } = ctx;

  // Ждём завершения всех отложенных хуков талантов (Psy Rating / Sound Constitution), чтобы не было гонки обновлений.
  await flushTalentHookQueue(actor);

  const wasSetupDone = Boolean(getFlagSafe(actor, "warhammer-dbc", "setupDone"));
  if (typeof actor.setFlag === "function") await actor.setFlag("warhammer-dbc", "setupDone", true);

  const postPools = {};
  const prRawText = [race?.talents, past?.talents, sub?.talents, arch?.talents, arch?.trait?.benefit].flat().filter(Boolean).join(" ");
  let startPR = 0;
  for (const m of prRawText.matchAll(/Psy Rating\s*\(\s*[×xх+]\s*(\d+)\s*\)/gi)) startPR = Math.max(startPR, Number(m[1]) || 0);
  if (isAelBranch) {
    for (const m of prRawText.matchAll(/\bPR\s*(\d+)/gi)) startPR = Math.max(startPR, Number(m[1]) || 0);
  }
  const hasSeerPath = (Array.isArray(appliedPaths) && appliedPaths.some(p => SEER_PATH_KEYS.has(p?.key)))
    || (!appliedPaths?.length && ctx.archKey === "aelVeavarath");
  const subBasePR = (sub?.isPsyker || ctx.subraceKey === "grayman") ? (Number(sub?.psyRating) || 1) : 0;
  const curPR = Number(actor._source?.system?.psyker?.rating ?? actor.system.psyker?.rating) || 0;
  const prevOriginPR = Number(getFlagSafe(actor, "warhammer-dbc", "creationOriginPrBonus")) || 0;
  const wantOriginPR = isAelBranch ? ((Number(aelPrBonus) || 0) + (psyAwakeningOn ? 2 : 0)) : 0;
  const deltaOriginPR = wantOriginPR - prevOriginPR;
  let nextPR = Math.max(0, Math.max(curPR, subBasePR + startPR) + deltaOriginPR);
  if ((isAelBranch && ynnariRevenantOn) || hasSeerPath) nextPR = Math.max(1, nextPR);
  if (nextPR !== curPR) {
    postPools["system.psyker.rating"] = nextPR;
    if (nextPR > 0) postPools["system.isPsyker"] = true;
  }
  if (deltaOriginPR !== 0) {
    postPools["flags.warhammer-dbc.creationOriginPrBonus"] = wantOriginPR;
  }

  const extraInfPt = Number(divFx?.infPoint) || 0;
  const addDivFateMod = extraInfPt > 0 && raceKey !== "drukhari" && !getFlagSafe(actor, "warhammer-dbc", "divInfPointApplied");
  const rawFateBaseNow = Number(actor._source?.system?.fate?.base ?? actor.system.fate?.base) || 0;
  if (rolledRaceFate != null && raceKey !== "drukhari" && rawFateBaseNow === 0) {
    postPools["system.fate.base"] = rolledRaceFate;
    postPools["flags.warhammer-dbc.fateRollValue"] = rolledRaceFate;
  }
  if (addDivFateMod) {
    const prevMod = Number(getFlagSafe(actor, "warhammer-dbc", "fateMaxMod")) || 0;
    postPools["flags.warhammer-dbc.fateMaxMod"] = prevMod + extraInfPt;
    postPools["flags.warhammer-dbc.divInfPointApplied"] = true;
  }

  if (!wasSetupDone && actor.system.hasTrueFaith && (actor.system.faithPoints?.max || 0) > (actor.system.faithPoints?.value || 0)) {
    postPools["system.faithPoints.value"] = actor.system.faithPoints.max;
  }
  if (Object.keys(postPools).length) await actor.update(postPools);

  if (raceKey !== "drukhari" && actor.system.fate) {
    const curVal = Number(actor.system.fate.value) || 0;
    const derivedMax = Number(actor.system.fate.max) || 0;
    const targetVal = (rolledRaceFate != null && derivedMax === 0 && !isAelBranch)
      ? Math.max(0, rolledRaceFate + (addDivFateMod ? extraInfPt : 0))
      : derivedMax;
    if (!wasSetupDone) {
      if (targetVal !== curVal) {
        await actor.update({ "system.fate.value": targetVal });
      }
    } else if (curVal > derivedMax) {
      await actor.update({ "system.fate.value": derivedMax });
    } else if (addDivFateMod && curVal < derivedMax) {
      await actor.update({ "system.fate.value": Math.min(derivedMax, curVal + extraInfPt) });
    } else if (rolledRaceFate != null && curVal === 0 && targetVal > 0) {
      await actor.update({ "system.fate.value": targetVal });
    }
  }
  sheet._applyThemeClasses?.();
}
