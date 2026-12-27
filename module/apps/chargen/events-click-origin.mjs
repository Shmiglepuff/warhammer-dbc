// module/apps/chargen/events-click-origin.mjs
// Обработчики кликов этапов происхождения, расы, мировоззрения, путей, родного мира, архетипа, веры и легиона.

import { originsFor, originByRoll } from "../../nightlords/chargen.mjs";
import { imperialFaithByKey } from "../../constants/imperial-faith.mjs";
import {
  SPLICE_ADAPTATION_BY_KEY, SPLICE_UNNATURAL_STATS, SPLICE_MAX_EXTRAS, computeSpliceSummary
} from "../../constants/splice-adaptations.mjs";
import { RACES, SUBRACE_DATA } from "../../constants/races.mjs";
import { isAeldariBranch } from "../../constants/aeldari-chargen.mjs";
import { NECRON_DYNASTIES } from "../../constants/necrons/core.mjs";
import {
  isNecronRace, NECRON_SUBRACES, NECRON_ECHOES_OF_FLESH,
  NECRON_TRIARCH_PRINCIPLES, NECRON_CRYPTEK_DISCIPLINES, NECRON_BENIGN_QUIRKS
} from "../../constants/necrons/chargen.mjs";
import { PATH_STEP_COST, pathStepsUsed } from "./constants.mjs";
import { clearPrefixedPicks, ensureHomeworldState } from "./pick-helpers.mjs";
import { EMPTY_HOMEWORLD_STATE } from "./choice-helpers.mjs";

export async function handleOriginClick(app, _t, d) {
  const S = app.S;

  if (d.race) {
    if (d.race === S.raceKey) return true;
    S.raceKey = d.race; S.subKey = ""; S.navigatorHouse = ""; S.navigatorMutation = "";
    S.paths = []; S.activePathKey = "";
    S.charShifts = [];
    S.fateRollValue = null; S.fateRollDie = 0;
    S.archCorRollVal = 0; S.archCorRollDice = [];
    S.halfEldarUnnaturalMode = "two2"; S.halfEldarUnnaturalStats = ["", ""]; S.halfEldarPsyker = "none";
    S.wrackTraitUpgrade = ""; S.eldanarFriendlyChars = []; S.eldanarFriendlySkills = [];
    S.gearUpgrades = []; S.gearUpgradePool = ""; S.scopedGp = {}; S.scopedGpPool = "";
    S.faithDetail = null;
    if (S.raceKey !== "astartes") {
      S.legion = ""; S.chapter = ""; S.cultLegion = ""; S.cultChapter = ""; S.nlOrigin = "";
    }
    app._resetAeldariOriginFields();
    if (isAeldariBranch(S.raceKey)) {
      S.align = "";
      S.virtue = ""; S.faith = ""; S.patronSaint = ""; S.prayers = []; S.miracle = "";
      S.aelAspirationsEnabled = false;
      S.aspirations = [0, 1, 2].map(() => ({ id: "", choice: "", up: "", down: ["", ""] }));
      S.homeworld = EMPTY_HOMEWORLD_STATE();
    } else if (isNecronRace(S.raceKey)) {
      S.align = "";
      S.virtue = ""; S.faith = ""; S.patronSaint = ""; S.prayers = []; S.miracle = "";
      S.aelAspirationsEnabled = false;
      S.aspirations = [0, 1, 2].map(() => ({ id: "", choice: "", up: "", down: ["", ""] }));
      S.homeworld = EMPTY_HOMEWORLD_STATE();
      S.aptitudes = (S.aptitudes || []).filter(k => k !== "psyker");
      S.necronDynasty ||= "sautekh";
      S.necronSubrace ||= "standard";
      S.necronDestroyerChassis ||= "lokhust";
      S.necronEcho ||= "none";
      S.necronDiscipline ||= "technomancy";
      S.necronOriginTab = "dynasty";
    } else if (S.raceKey === "custodes") {
      S.align = "loyalist";
      S.aspirations = [0, 1, 2].map(() => ({ id: "", choice: "", up: "", down: ["", ""] }));
    } else if (S.raceKey === "sslyth") {
      S.align = "renegade";
      S.virtue = ""; S.faith = ""; S.patronSaint = ""; S.prayers = []; S.miracle = "";
    } else if (S.raceKey === "naga" && (!S.align || S.align === "loyalist")) {
      S.align = "heretic";
      S.virtue = ""; S.faith = ""; S.patronSaint = ""; S.prayers = []; S.miracle = "";
    } else if (!S.align) {
      S.align = "loyalist";
    }
    if (S.raceKey !== "splice") {
      S.spliceBase = { sensory: "", defensive: "", offensive: "" };
      S.spliceExtras = [];
      S.spliceUnnatural = "";
    }
    S.infArch = null; S.infArchRolls = []; S.loyAffil = ""; S.loyOrigin = ""; S.loyPick = []; S.gp = [];
    const raceMinXp = Number(RACES[S.raceKey]?.minStartXp) || 0;
    if (raceMinXp > 0 && (Number(S.xpStart) || 0) < raceMinXp) S.xpStart = raceMinXp;
    app._syncAspirationTables?.();
    app._dropUnavailableArch();
    if (app._hasFaithTradition?.() === false) { S.faith = ""; S.patronSaint = ""; S.prayers = []; }
    if (!app._startingMiracle?.()) S.miracle = "";
    app._invalidateGear();
    if (app._pointBuyLeft?.() < 0) app._resetPointBuy?.();
    app._newSets();
    app.render();
    return true;
  }

  if (d.sub != null) {
    const prevSubKey = S.subKey;
    const prevSub = SUBRACE_DATA[prevSubKey];
    const nextSub = SUBRACE_DATA[d.sub];
    const prevBonus = app.sheet._creationBonusRolls(S.raceKey, app._pastKey(), prevSubKey);
    const nextBonus = app.sheet._creationBonusRolls(S.raceKey, app._pastKey(), d.sub);
    const infChanged = (Number(prevSub?.infBestOf) || 1) !== (Number(nextSub?.infBestOf) || 1)
      || (Number(prevSub?.charMods?.inf) || 0) !== (Number(nextSub?.charMods?.inf) || 0);
    S.subKey = d.sub; S.navigatorHouse = ""; S.navigatorMutation = ""; S.subCharPicks = {};
    if (S.subKey !== "wrack") S.wrackTraitUpgrade = "";
    if (S.subKey !== "eldanar") { S.eldanarFriendlyChars = []; S.eldanarFriendlySkills = []; }
    if (S.subKey === "grayman") {
      S.halfEldarUnnaturalMode = "two2"; S.halfEldarUnnaturalStats = ["", ""]; S.halfEldarPsyker = "none";
    }
    if (S.subKey === "pariah" || S.subKey === "stunted") {
      S.aptitudes = (S.aptitudes || []).filter(k => k !== "psyker");
    }
    S.gearUpgrades = []; S.scopedGp = {};
    if (nextSub?.god && S.align === "loyalist") {
      S.align = "heretic";
      S.virtue = ""; S.faith = ""; S.patronSaint = ""; S.prayers = []; S.miracle = ""; S.faithDetail = null;
      S.loyAffil = ""; S.loyOrigin = ""; S.loyPick = [];
      app._syncAspirationTables?.();
    }
    if (S.subKey) { S.drukhariDropImmortality = false; S.infDropRoll = 0; }
    if (infChanged) { S.infArch = null; S.infArchRolls = []; }
    const shiftCap = app._charShiftLimit();
    if (Array.isArray(S.charShifts) && S.charShifts.length > shiftCap) {
      S.charShifts = S.charShifts.slice(0, shiftCap);
    }
    app._dropUnavailableArch();
    if (app._hasFaithTradition?.() === false) { S.faith = ""; S.patronSaint = ""; S.prayers = []; }
    if (!app._startingMiracle?.()) S.miracle = "";
    app._invalidateGear(); app._invalidateTraining();
    if (app._pointBuyLeft?.() < 0) app._resetPointBuy?.();
    if (prevBonus !== nextBonus) app._newSets();
    app.render();
    return true;
  }

  if (d.navHouse) {
    if (S.navigatorHouse !== d.navHouse) { S.navigatorHouse = d.navHouse; S.navigatorMutation = ""; app._invalidateTraining(); }
    app.render();
    return true;
  }
  if (d.navMutation) { S.navigatorMutation = d.navMutation; app.render(); return true; }

  if (d.spliceUnnat) {
    if (SPLICE_UNNATURAL_STATS.includes(d.spliceUnnat)) S.spliceUnnatural = d.spliceUnnat;
    app.render();
    return true;
  }
  if (d.spliceBase) {
    const grp = d.spliceBase, key = d.key;
    const item = SPLICE_ADAPTATION_BY_KEY[key];
    if (item && item.group === grp) {
      S.spliceBase ||= { sensory: "", defensive: "", offensive: "" };
      S.spliceBase[grp] = key;
      if (Array.isArray(S.spliceExtras)) S.spliceExtras = S.spliceExtras.filter(k => k !== key);
    }
    app.render();
    return true;
  }
  if (d.spliceExtra) {
    const key = d.spliceExtra;
    if (SPLICE_ADAPTATION_BY_KEY[key]) {
      S.spliceExtras ||= [];
      const at = S.spliceExtras.indexOf(key);
      if (at >= 0) {
        S.spliceExtras.splice(at, 1);
      } else {
        const sp = computeSpliceSummary(S.spliceBase, S.spliceExtras);
        if (!sp.baseKeys.includes(key) && sp.extraCount < SPLICE_MAX_EXTRAS) S.spliceExtras.push(key);
      }
    }
    app.render();
    return true;
  }

  if (d.past) {
    if (S[d.pk] === d.past) return true;
    S[d.pk] = d.past;
    S.subKey = ""; S.paths = []; S.activePathKey = ""; S.archKey = ""; S.archGroup = ""; S.infArch = null; S.infArchRolls = [];
    S.archCorRollVal = 0; S.archCorRollDice = [];
    S.gp = []; S.gearUpgrades = []; S.scopedGp = {}; S.wrackTraitUpgrade = "";
    S.eldanarFriendlyChars = []; S.eldanarFriendlySkills = [];
    app._resetAeldariOriginFields({ keepPast: true });
    app._dropUnavailableArch();
    const shiftCap = app._charShiftLimit();
    if (Array.isArray(S.charShifts) && S.charShifts.length > shiftCap) S.charShifts = S.charShifts.slice(0, shiftCap);
    if (app._pointBuyLeft?.() < 0) app._resetPointBuy?.();
    app._invalidateGear(); app._invalidateTraining();
    app._newSets();
    app.render();
    return true;
  }

  if (d.aelTab != null) { S.aelOriginTab = d.aelTab; S.aelOriginQuery = ""; app.render(); return true; }
  if (d.necTab != null) { S.necronOriginTab = d.necTab; S.aelOriginQuery = ""; app.render(); return true; }
  if (d.necDynasty && NECRON_DYNASTIES.some(x => x.id === d.necDynasty)) {
    S.necronDynasty = d.necDynasty;
    S.necronPrinciple = "";
    app._invalidateGear(); app._invalidateTraining(); app.render(); return true;
  }
  if (d.necSubrace && NECRON_SUBRACES.some(x => x.id === d.necSubrace)) {
    S.necronSubrace = d.necSubrace;
    app._invalidateGear(); app._invalidateTraining(); app.render(); return true;
  }
  if (d.necChassis) { S.necronDestroyerChassis = d.necChassis; app.render(); return true; }
  if (d.necEcho && NECRON_ECHOES_OF_FLESH.some(x => x.id === d.necEcho)) {
    S.necronEcho = d.necEcho;
    app._invalidateTraining(); app.render(); return true;
  }
  if (d.necMaynarkh) { S.necronMaynarkhCurse = d.necMaynarkh === "flayer" ? "flayer" : "destroyer"; app.render(); return true; }
  if (d.necQuirk && NECRON_BENIGN_QUIRKS.some(x => x.id === d.necQuirk)) {
    S.necronQuirk = S.necronQuirk === d.necQuirk ? "" : d.necQuirk;
    app.render(); return true;
  }
  if (d.necPrinciple && NECRON_TRIARCH_PRINCIPLES.some(x => x.id === d.necPrinciple)) {
    S.necronPrinciple = d.necPrinciple; app.render(); return true;
  }
  if (d.necDisc && NECRON_CRYPTEK_DISCIPLINES.some(x => x.id === d.necDisc)) {
    S.necronDiscipline = d.necDisc; app._invalidateTraining(); app.render(); return true;
  }
  if (d.drFcat) { S.drukhariFactionCat = d.drFcat; S.aelOriginQuery = ""; app.render(); return true; }
  if (d.aelWorld != null) {
    S.aelWorld = S.aelWorld === d.aelWorld ? "" : d.aelWorld;
    clearPrefixedPicks(S.aelOriginPicks, "world_");
    app._invalidateGear();
    app._invalidateTraining();
    app.render();
    return true;
  }
  if (d.aelBand != null) {
    S.aelBand = S.aelBand === d.aelBand ? "" : d.aelBand;
    S.solarFlareBrother = "";
    clearPrefixedPicks(S.aelOriginPicks, "band_");
    app._invalidateGear();
    app._invalidateTraining();
    app.render();
    return true;
  }
  if (d.drDist != null) {
    S.drukhariDistrict = S.drukhariDistrict === d.drDist ? "" : d.drDist;
    clearPrefixedPicks(S.aelOriginPicks, "district_");
    app._invalidateGear();
    app._invalidateTraining();
    app.render();
    return true;
  }
  if (d.drFac != null) {
    S.drukhariFaction = S.drukhariFaction === d.drFac ? "" : d.drFac;
    clearPrefixedPicks(S.aelOriginPicks, "faction_");
    app._invalidateGear();
    app._invalidateTraining();
    app.render();
    return true;
  }
  if (d.hqMasque != null) {
    S.harlequinMasque = S.harlequinMasque === d.hqMasque ? "" : d.hqMasque;
    clearPrefixedPicks(S.aelOriginPicks, "masque_");
    app._invalidateGear();
    app._invalidateTraining();
    app.render();
    return true;
  }
  if (d.hqRole) { S.harlequinRoleMask = d.hqRole; app.render(); return true; }
  if (d.exWorld) { S.exoditeWorld = d.exWorld; app.render(); return true; }
  if (d.solarBrother) {
    S.solarFlareBrother = d.solarBrother;
    S.aelOriginPicks ||= {};
    clearPrefixedPicks(S.aelOriginPicks, "band_");
    S.aelOriginPicks.band_brother = d.solarBrother;
    app.render();
    return true;
  }

  if (d.pgroup != null) { S.pathGroup = d.pgroup; app.render(); return true; }
  if (d.pgrade) {
    const [iStr, g] = d.pgrade.split(":");
    const i = Number(iStr);
    const budget = app._pathStepBudget();
    if (S.paths[i] && PATH_STEP_COST[g]) {
      const otherSteps = pathStepsUsed(S.paths) - (PATH_STEP_COST[S.paths[i].grade] || 1);
      if (otherSteps + PATH_STEP_COST[g] <= budget) S.paths[i].grade = g;
    }
    app._invalidateTraining();
    app.render();
    return true;
  }
  if (d.pdel != null) {
    const [removed] = S.paths.splice(Number(d.pdel), 1);
    if (removed && S.activePathKey === removed.key) S.activePathKey = S.paths.at(-1)?.key || "";
    app._invalidateTraining();
    app.render();
    return true;
  }
  if (d.path) {
    const budget = app._pathStepBudget();
    const i = S.paths.findIndex(p => p.key === d.path);
    if (i >= 0) {
      const [removed] = S.paths.splice(i, 1);
      if (removed && S.activePathKey === removed.key) S.activePathKey = S.paths.at(-1)?.key || "";
    } else {
      const rem = budget - pathStepsUsed(S.paths);
      const wasEmpty = S.paths.length === 0;
      if (rem >= 2) S.paths.push({ key: d.path, grade: "next" });
      else if (rem === 1) S.paths.push({ key: d.path, grade: "novice" });
      else {
        ui.notifications?.warn(`Лимит стартовых Путей (${budget} шагов) исчерпан — понизьте ступень или уберите один из Путей.`);
        app.render();
        return true;
      }
      if (wasEmpty) S.activePathKey = d.path;
    }
    app._invalidateTraining();
    app.render();
    return true;
  }

  if (d.loyAffil != null) { S.loyAffil = S.loyAffil === d.loyAffil ? "" : d.loyAffil; app._invalidateGear(); app._invalidateTraining(); app.render(); return true; }
  if (d.loyMind) { S.loyMindset = d.loyMind; app.render(); return true; }
  if (d.loyOrigin != null) { S.loyOrigin = S.loyOrigin === d.loyOrigin ? "" : d.loyOrigin; S.loyPick = []; app._invalidateTraining(); app.render(); return true; }

  if (d.hwKey != null) {
    const prev = ensureHomeworldState(S);
    const nextKey = prev.key === d.hwKey ? "" : d.hwKey;
    S.homeworld = {
      key: nextKey,
      autoApply: prev.autoApply !== false,
      search: prev.search || "",
      statPick: "", optionId: "", skillPick: "", talentPick: "",
      customSpec: "", friendlyLores: [], corRollVal: 0
    };
    app.render();
    return true;
  }
  if (d.hwStat) { const hw = ensureHomeworldState(S); hw.statPick = hw.statPick === d.hwStat ? "" : d.hwStat; app.render(); return true; }
  if (d.hwOpt) { const hw = ensureHomeworldState(S); hw.optionId = hw.optionId === d.hwOpt ? "" : d.hwOpt; app.render(); return true; }
  if (d.hwSkill) { const hw = ensureHomeworldState(S); hw.skillPick = hw.skillPick === d.hwSkill ? "" : d.hwSkill; app.render(); return true; }
  if (d.hwTalent) { const hw = ensureHomeworldState(S); hw.talentPick = hw.talentPick === d.hwTalent ? "" : d.hwTalent; app.render(); return true; }
  if (d.hwLore) {
    const hw = ensureHomeworldState(S);
    hw.friendlyLores ||= [];
    const at = hw.friendlyLores.indexOf(d.hwLore);
    if (at >= 0) {
      hw.friendlyLores.splice(at, 1);
    } else {
      const maxPicks = app._homeworldResearchInfo?.().maxPicks ?? 6;
      if (hw.friendlyLores.length >= maxPicks) {
        ui.notifications?.warn(`Достигнут лимит дружественных специализаций (${maxPicks}).`);
        return true;
      }
      hw.friendlyLores.push(d.hwLore);
    }
    app.render();
    return true;
  }
  if (d.hwLoreRm) {
    const hw = ensureHomeworldState(S);
    hw.friendlyLores = (hw.friendlyLores || []).filter(v => v !== d.hwLoreRm);
    app.render();
    return true;
  }

  if (d.virtue) { S.virtue = S.virtue === d.virtue ? "" : d.virtue; app.render(); return true; }
  if (d.align) {
    if (S.align === d.align) return true;
    if (S.raceKey === "custodes" && d.align !== "loyalist") return true;
    if (S.raceKey === "naga" && d.align === "loyalist") return true;
    S.align = d.align;
    S.infArch = null; S.infArchRolls = [];
    S.loyAffil = ""; S.faithDetail = null;
    if (S.align === "loyalist") {
      if (S.subKey && SUBRACE_DATA[S.subKey]?.god) S.subKey = "";
    } else {
      S.loyOrigin = ""; S.loyPick = []; S.virtue = "";
      S.faith = ""; S.patronSaint = ""; S.prayers = []; S.miracle = "";
      if (S.subKey && SUBRACE_DATA[S.subKey]?.loyalOnly) S.subKey = "";
    }
    app._syncAspirationTables?.(); app._dropUnavailableArch(); app._invalidateGear(); app._invalidateTraining();
    app.render();
    return true;
  }
  if (d.agroup != null) { S.archGroup = d.agroup; app.render(); return true; }
  if (d.arch) {
    if (S.archKey === d.arch) return true;
    const prevAffilKind = app._affilKind?.();
    S.archCharPicks = {};
    S.archCorRollVal = 0;
    S.archCorRollDice = [];
    S.archKey = d.arch;
    if (app._affilKind?.() !== prevAffilKind) S.loyAffil = "";
    S.infArch = null; S.infArchRolls = [];
    app._invalidateGear();
    app._invalidateTraining();
    if (app._hasFaithTradition?.() === false) {
      S.faith = ""; S.patronSaint = ""; S.prayers = []; S.faithDetail = null;
    } else {
      S.prayers = S.prayers.slice(0, app._prayerCount());
    }
    if (!app._startingMiracle()) S.miracle = "";
    app.render();
    return true;
  }
  if (d.faith) {
    S.faith = d.faith;
    S.faithDetail = { kind: "tradition", id: d.faith };
    if (!imperialFaithByKey(d.faith)?.patron) S.patronSaint = "";
    S.prayers = S.prayers.slice(0, app._prayerCount());
    app.render();
    return true;
  }
  if (d.prayer) {
    S.faithDetail = { kind: "prayer", id: d.prayer };
    const index = S.prayers.indexOf(d.prayer);
    if (index >= 0) S.prayers.splice(index, 1);
    else if (S.prayers.length < app._prayerCount()) S.prayers.push(d.prayer);
    app.render();
    return true;
  }
  if (d.miracle) {
    S.faithDetail = { kind: "miracle", id: d.miracle };
    S.miracle = S.miracle === d.miracle ? "" : d.miracle;
    app.render();
    return true;
  }
  if (d.legion) {
    S.legion = d.legion === S.legion ? "" : d.legion; S.chapter = "";
    if (!S.legion) { S.cultLegion = ""; S.cultChapter = ""; }
    if (S.legion === "VIII") { S.loyOrigin = ""; S.loyPick = []; }
    app._nlRevalidate(); app._dropUnavailableArch(); app._invalidateGear(); app._invalidateTraining();
    app.render();
    return true;
  }
  if (d.nlOrigin !== undefined) {
    if (d.nlOrigin === "roll") {
      const r = (await new Roll("1d10").evaluate()).total;
      const o = originByRoll(originsFor(app._nlState().cloaked), r);
      S.nlOrigin = o?.key || "";
      ui.notifications.info(`${app._nlState().cloaked ? "Путь во тьму" : "Происхождение"}: d10 = ${r} → ${o?.name || "—"}`);
    } else S.nlOrigin = d.nlOrigin;
    app._invalidateTraining();
    app.render();
    return true;
  }
  if (d.chapter != null) { S.chapter = d.chapter; app._invalidateGear(); app._invalidateTraining(); app.render(); return true; }

  return false;
}
