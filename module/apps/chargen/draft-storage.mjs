// module/apps/chargen/draft-storage.mjs
// Сброс начального состояния, сохранение/загрузка черновика в localStorage, баннер и фоновый прогрев.

import { RACES, RACE_GROUPS } from "../../constants/races.mjs";
import { ARCHETYPES } from "../../constants/archetypes.mjs";
import { aptitudeKey } from "../../constants/characteristics.mjs";
import { AZURIANE_PATHS } from "../../constants/aeldari-paths.mjs";
import { NAVIGATOR_HOUSES } from "../../constants/navigator-houses.mjs";
import { aspirationTablesFor } from "../../constants/aspirations.mjs";
import { homeworldByKey } from "../../constants/homeworlds.mjs";
import { sanitizeSpliceState } from "../../constants/splice-adaptations.mjs";
import { isAeldariBranch, EXODITE_MAIDEN_WORLDS } from "../../constants/aeldari-chargen.mjs";
import { NECRON_DYNASTIES } from "../../constants/necrons/core.mjs";
import {
  isNecronRace, NECRON_SUBRACES, NECRON_ECHOES_OF_FLESH,
  NECRON_TRIARCH_PRINCIPLES, NECRON_CRYPTEK_DISCIPLINES, NECRON_BENIGN_QUIRKS
} from "../../constants/necrons/chargen.mjs";
import { AELDARI_WORLDS, AELDARI_CORSAIR_BANDS } from "../../constants/aeldari-origins.mjs";
import { DRUKHARI_DISTRICTS, DRUKHARI_WYCH_CULTS, DRUKHARI_COVENS } from "../../constants/drukhari-factions.mjs";
import { HARLEQUIN_MASQUES, HARLEQUIN_ROLE_MASKS } from "../../constants/harlequin-masques.mjs";
import {
  CH, APT_MAX, STEPS, RACE_ART, ARCH_ART, NL_ART, ALIGN_ART,
  archetypesFor, inheritedSubracesOf, PATH_STEP_COST, POINT_BUY_MIN, POINT_BUY_MAX,
  WRACK_TRAIT_UPGRADES
} from "./constants.mjs";
import { ALL_DRUKHARI_FACTIONS, EMPTY_HOMEWORLD_STATE, cleanPickMap } from "./choice-helpers.mjs";

export class CharGenDraftStorageMixin {
  _resetState() {
    const sys = this.actor.system;
    const rk = RACES[sys.race] ? sys.race : "human";
    const rawAlign = ["loyalist", "renegade", "heretic"].includes(sys.alignment) ? sys.alignment : "loyalist";
    const initAlign = (isAeldariBranch(rk) || isNecronRace(rk)) ? ""
      : rk === "sslyth" ? "renegade"
      : rk === "custodes" ? "loyalist"
      : (rk === "naga" && rawAlign === "loyalist") ? "renegade"
      : rawAlign;
    const savedAsp = Array.isArray(sys.aspirations) ? sys.aspirations : [];
    const aspAlign = (isAeldariBranch(rk) || isNecronRace(rk) || rk === "sslyth") ? "renegade" : initAlign;
    const aspirations = aspirationTablesFor(aspAlign).map(t => {
      const hit = savedAsp.find(a => String(a?.id || a || "").startsWith(`${t.key}:`));
      if (!hit) return { id: "", choice: "", up: "", down: ["", ""] };
      if (typeof hit === "string") return { id: hit, choice: "", up: "", down: ["", ""] };
      return {
        id: String(hit.id || ""),
        choice: String(hit.choice || ""),
        up: String(hit.up || ""),
        down: [String(hit.down?.[0] || ""), String(hit.down?.[1] || "")]
      };
    });
    const rawWorld = sys.world || sys.bio?.world;
    const rawBand = sys.band || sys.bio?.band;
    const rawDist = sys.drukhariDistrict || sys.bio?.drukhariDistrict;
    const rawFac = sys.drukhariFaction || sys.bio?.drukhariFaction;
    const rawMasque = sys.harlequinMasque || sys.bio?.harlequinMasque;
    const rawRole = sys.harlequinRoleMask || sys.bio?.harlequinRoleMask;
    const rawExW = sys.exoditeWorld || sys.bio?.exoditeWorld;
    const validWorld = AELDARI_WORLDS.some(w => w.id === rawWorld) ? rawWorld : "";
    const validBand = AELDARI_CORSAIR_BANDS.some(b => b.id === rawBand) ? rawBand : "";
    const validDist = DRUKHARI_DISTRICTS.some(d => d.id === rawDist) ? rawDist : "";
    const validFac = ALL_DRUKHARI_FACTIONS.some(f => f.id === rawFac) ? rawFac : "";
    const validMasque = HARLEQUIN_MASQUES.some(m => m.id === rawMasque) ? rawMasque : "";
    const validRole = HARLEQUIN_ROLE_MASKS.some(m => m.id === rawRole) ? rawRole : "light";
    const validExW = EXODITE_MAIDEN_WORLDS.some(w => w.id === rawExW) ? rawExW : "standard";
    const initFacCat = DRUKHARI_WYCH_CULTS.some(f => f.id === validFac) ? "cults"
      : DRUKHARI_COVENS.some(f => f.id === validFac) ? "covens" : "kabals";
    const savedNec = this.actor.getFlag?.("warhammer-dbc", "necron") || {};
    const validNecDyn = NECRON_DYNASTIES.some(d => d.id === savedNec.dynasty) ? savedNec.dynasty : "sautekh";
    const validNecSub = NECRON_SUBRACES.some(s => s.id === savedNec.subraceId) ? savedNec.subraceId : "standard";
    const validNecEcho = NECRON_ECHOES_OF_FLESH.some(e => e.id === savedNec.echoId) ? savedNec.echoId : "none";
    const validNecPrin = NECRON_TRIARCH_PRINCIPLES.some(p => p.id === savedNec.principle) ? savedNec.principle : "";
    const validNecDisc = NECRON_CRYPTEK_DISCIPLINES.some(d => d.id === savedNec.discipline) ? savedNec.discipline : "technomancy";
    const validNecQuirk = NECRON_BENIGN_QUIRKS.some(q => q.id === savedNec.quirk) ? savedNec.quirk : "";
    this.S = {
      step: 0, raceKey: rk,
      group: RACE_GROUPS.find(g => g.races.includes(rk))?.label || RACE_GROUPS[0].label,
      subKey: sys.subrace || "", ynnariPast: sys.ynnariPast || "", harlequinPast: sys.harlequinPast || "",
      aelWorld: validWorld, aelBand: validBand, aelBandNoStats: false, solarFlareBrother: "",
      drukhariDistrict: validDist, drukhariFaction: validFac, drukhariFactionNoStats: false, drukhariDropImmortality: false,
      infDropRoll: 0,
      harlequinMasque: validMasque, harlequinRoleMask: validRole,
      exoditeWorld: validExW, exoditeWorldName: String(sys.exoditeWorldName || sys.bio?.exoditeWorldName || ""),
      ynnariRevenant: Boolean(this.actor.getFlag?.("warhammer-dbc", "ynnariRevenant") ?? sys.bio?.ynnariRevenant),
      psyAwakening: Boolean(this.actor.getFlag?.("warhammer-dbc", "psyAwakening") ?? sys.psyker?.psyAwakening),
      aelOriginPicks: {}, archCharPicks: {}, subCharPicks: {},
      aelOriginTab: "", aelOriginQuery: "", drukhariFactionCat: initFacCat,
      aelAspirationsEnabled: (isAeldariBranch(rk) || isNecronRace(rk)) ? savedAsp.length > 0 : false,
      necronDynasty: validNecDyn,
      necronSubrace: validNecSub,
      necronDestroyerChassis: savedNec.destroyerChassis || "lokhust",
      necronEcho: validNecEcho,
      necronMaynarkhCurse: savedNec.maynarkhCurse === "flayer" ? "flayer" : "destroyer",
      necronQuirk: validNecQuirk,
      necronPrinciple: validNecPrin,
      necronDiscipline: validNecDisc,
      necronOriginTab: "dynasty",
      navigatorHouse: Object.values(NAVIGATOR_HOUSES).find(h => h.name === sys.navigatorHouse || h.title === sys.navigatorHouse)?.key || "",
      navigatorMutation: String(this.actor.items?.find?.(it => it.type === "mutation" && it.getFlag?.("warhammer-dbc", "navigatorMutation.key"))?.getFlag?.("warhammer-dbc", "navigatorMutation.key") || ""),
      spliceBase: { sensory: "", defensive: "", offensive: "" },
      spliceExtras: [],
      spliceUnnatural: "",
      align: initAlign,
      archKey: "", archGroup: null, archSearch: "",
      virtue: sys.virtue || "",
      faith: sys.imperialFaith?.traditionKey || "", patronSaint: sys.imperialFaith?.patronSaint || "", prayers: [], miracle: "", faithDetail: null,
      legion: sys.geneSeed?.legion || "", chapter: sys.geneSeed?.chapter || "", nlOrigin: "",
      cultLegion: sys.geneSeed?.cultureLegion || "", cultChapter: sys.geneSeed?.cultureChapter || "",
      aspirations,
      aspirAutoApply: true,
      divination: {
        id: String(sys.bio?.divinationId || ""),
        roll: Number(sys.bio?.divinationRoll) || 0,
        up: "", down: "", talent: "", customSpec: "", autoApply: true
      },
      homeworld: {
        ...EMPTY_HOMEWORLD_STATE(),
        autoApply: (sys.bio?.homeworldAutoApply ?? this.actor.getFlag?.("warhammer-dbc", "homeworldAutoApply")) !== false,
        key: homeworldByKey(sys.bio?.homeworldId || sys.bio?.homeworld)?.key || "",
        friendlyLores: Array.isArray(sys.bio?.homeworldFriendlyLores)
          ? [...new Set(sys.bio.homeworldFriendlyLores.map(s => String(s || "").trim()).filter(Boolean))]
          : []
      },
      sets: [], active: 0, assign: {}, armed: null, rolled: false,
      xpStart: Math.max(0, Number(
        this.actor.getFlag?.("warhammer-dbc", "creationBaseStartXp")
        ?? (this.actor.getFlag?.("warhammer-dbc", "setupDone") ? 0 : sys.experience?.total)
      ) || 0),
      charMode: "roll",
      pointBuy: Object.fromEntries(CH.map(k => [k, POINT_BUY_MIN])),
      charShifts: [],
      fateRollValue: null, fateRollDie: 0,
      archCorRollVal: 0, archCorRollDice: [],
      halfEldarUnnaturalMode: "two2",
      halfEldarUnnaturalStats: ["", ""],
      halfEldarPsyker: "none",
      aptitudes: [...new Set((Array.isArray(sys.aptitudes) ? sys.aptitudes : []).map(aptitudeKey).filter(k => k && k !== "general"))].slice(0, APT_MAX),
      aptSwapSlot: null,
      skillChoices: [], talentChoices: [], talentOrSpecs: {}, psyPicks: [], psySearch: "", techPicks: [], techSearch: "",
      freeTalentPicks: { t1: [], t2: [], t3: [] }, freeTalentTab: "t1", freeTalentSearch: "",
      racialBonusSkills: ["", ""], skillUpgrades: {},
      gearPicks: [], gearRefs: {}, gearSearch: {}, gearDetail: "", gearExchanges: {},
      loyMindset: sys.loyalMindset || "puritan", loyOrigin: sys.loyalOrigin || "", loyPick: [],
      loyAffil: String(sys.loyalAffil || "").includes(":") ? String(sys.loyalAffil).split(":").slice(1).join(":") : String(sys.loyalAffil || ""),
      infBonus: Math.ceil((globalThis.CONFIG?.Dice?.randomUniform?.() ?? Math.random()) * 5) || 1, infArch: null, infArchRolls: [], gp: [], gpKind: "weapons", gpSearch: "",
      gearUpgrades: [], gearUpgradePool: "", gearUpgradeKind: "weapon-mods", gearUpgradeSearch: "",
      scopedGp: {}, scopedGpPool: "", scopedGpKind: "weapons", scopedGpSearch: "",
      wrackTraitUpgrade: "",
      eldanarFriendlyChars: Array.isArray(sys.eldanarFriendlyChars) ? [...sys.eldanarFriendlyChars].slice(0, 3) : [],
      eldanarFriendlySkills: Array.isArray(sys.eldanarFriendlySkills) ? [...sys.eldanarFriendlySkills].slice(0, 6) : [],
      tarot: null,
      name: this.actor.name, img: this.actor.img,
      paths: (Array.isArray(sys.paths) ? sys.paths : Object.values(sys.paths || {}))
        .filter(r => AZURIANE_PATHS[r?.key]).map(r => ({ key: r.key, grade: PATH_STEP_COST[r.grade] ? r.grade : "next" })),
      activePathKey: (() => {
        const raw = (Array.isArray(sys.paths) ? sys.paths : Object.values(sys.paths || {})).filter(r => AZURIANE_PATHS[r?.key]);
        const hit = raw.find(r => r.active === true);
        if (hit) return hit.key;
        if (raw.some(r => r.active === false)) return "";
        return raw.at(-1)?.key || "";
      })(),
      pathGroup: ""
    };
    if (this.S.subKey && !inheritedSubracesOf(rk, this.S.ynnariPast, this.S.harlequinPast).includes(this.S.subKey)) {
      this.S.subKey = "";
    }
    const archList = typeof this._archList === "function" ? this._archList() : [];
    const arch = archList.find(([, a]) => a.name === sys.archetype)
      || Object.entries(ARCHETYPES).find(([, a]) => a.name === sys.archetype);
    if (arch && archList.some(([k]) => k === arch[0])) this.S.archKey = arch[0];
    this._trainingPlan = null;
    this._trainingSignatureValue = "";
    this._gearPlan = null;
    this._gearSignatureValue = "";
    this._warmSig = "";
    this._preserveTrainingOnFirstPrepare = false;
    this._preserveGearOnFirstPrepare = false;
    this._newSets();
  }

  /** Иллюстрация шапки текущего этапа. */
  _banner() {
    const S = this.S, key = STEPS[S.step]?.key, name = `${this.arch?.name || ""} ${this.arch?.group || ""}`;
    const archArt = () => {
      if (!this.arch) return null;
      if (S.raceKey === "astartes") return (S.legion === "VIII" && NL_ART.find(([re]) => re.test(name))?.[1]) || (S.legion === "VIII" ? "arch-nl-claw" : /терминатор/i.test(name) ? "arch-astartes" : "arch-astartes-battle");
      if (S.raceKey === "custodes") return "arch-custodes";
      return ARCH_ART.find(([re]) => re.test(name))?.[1] || null;
    };
    const race = RACE_ART[S.raceKey] || "race-xenos";
    if (isNecronRace(S.raceKey)) {
      return key === "chars" ? "step-chars" : key === "gear" ? "step-gear" : race;
    }
    const byStep = {
      origin: race, align: this._noAlign() ? race : ALIGN_ART[S.align] || race, arch: archArt() || race,
      training: archArt() || "step-training", faith: "step-faith",
      aspirations: this._noAlign() ? "step-dossier" : (ALIGN_ART[S.align] || "step-dossier"),
      chars: "step-chars", aptitudes: archArt() || "step-training", gear: "step-gear", dossier: archArt() || "step-dossier"
    };
    return byStep[key] || race;
  }

  /** Фоновая подготовка тяжёлых этапов (Выучка, Снаряжение) в простое. */
  _prewarm() {
    const sig = this._gearSignature();
    if (this._warmSig === sig || this._warming) return;
    const idle = globalThis.requestIdleCallback ?? (fn => setTimeout(fn, 200));
    this._warming = true;
    idle(async () => {
      try {
        if (!this.rendered) return;
        await this._prepareTraining();
        await this._preparePsyPowers();
        await this._prepareTechPowers();
        await this._prepareGear();
        this._warmSig = sig;
      } catch (err) {
        console.debug("warhammer-dbc | chargen prewarm deferred:", err);
      } finally { this._warming = false; }
    }, { timeout: 1500 });
  }

  get _draftKey() { return `wh-cg-draft-${this.actor.id}`; }

  _saveDraft() {
    if (this._committing) return;
    clearTimeout(this._draftTimer);
    this._draftTimer = setTimeout(() => this._flushDraft(), 600);
  }

  _flushDraft() {
    if (this._draftTimer == null || this._committing) return;
    clearTimeout(this._draftTimer);
    this._draftTimer = null;
    const stepKey = STEPS[this.S.step]?.key || "origin";
    try { localStorage.setItem(this._draftKey, JSON.stringify({ v: 3, at: Date.now(), stepKey, S: this.S })); }
    catch (err) { console.warn("warhammer-dbc | chargen draft save failed:", err); }
  }

  _loadDraft() {
    try {
      const d = JSON.parse(localStorage.getItem(this._draftKey) || "null");
      if (d?.v === 3 && d.S && typeof d.S === "object" && RACES[d.S.raceKey]) {
        Object.assign(this.S, d.S);
        const S = this.S;
        S.aptitudes = [...new Set((Array.isArray(S.aptitudes) ? S.aptitudes : []).map(aptitudeKey).filter(k => k && k !== "general"))].slice(0, APT_MAX);
        if (!Array.isArray(S.gp)) S.gp = [];
        if (Array.isArray(S.sets)) {
          S.sets = S.sets.map(row => Array.isArray(row)
            ? { vals: row.map(n => Number(n) || 0), sum: row.reduce((a, b) => a + (Number(b) || 0), 0) }
            : row);
        }
        const setsOk = this._hasValidDraftSets
          ? this._hasValidDraftSets(S.sets)
          : (Array.isArray(S.sets) && S.sets.length > 0 && S.sets.every(row => Array.isArray(row?.vals) && row.vals.length === CH.length));
        if (!setsOk) this._newSets();
        S.active = Math.max(0, Math.min((S.sets?.length || 1) - 1, Math.floor(Number(S.active) || 0)));
        if (!S.assign || typeof S.assign !== "object" || Array.isArray(S.assign)) S.assign = {};
        if (!S.gearRefs || typeof S.gearRefs !== "object" || Array.isArray(S.gearRefs)) S.gearRefs = {};
        for (const [k, v] of Object.entries(S.gearRefs)) if (!Array.isArray(v)) S.gearRefs[k] = [];
        if (!Array.isArray(S.gearPicks)) S.gearPicks = [];
        if (!Array.isArray(S.skillChoices)) S.skillChoices = [];
        if (!Array.isArray(S.talentChoices)) S.talentChoices = [];
        if (!Array.isArray(S.psyPicks)) S.psyPicks = [];
        if (!Array.isArray(S.techPicks)) S.techPicks = [];
        if (!Array.isArray(S.prayers)) S.prayers = [];
        if (!Array.isArray(S.loyPick)) S.loyPick = [];
        S.paths = (Array.isArray(S.paths) ? S.paths : []).filter(p => p && AZURIANE_PATHS[p.key]).map(p => ({ key: p.key, grade: PATH_STEP_COST[p.grade] ? p.grade : "next" }));
        S.activePathKey = typeof S.activePathKey === "string" && S.paths.some(p => p.key === S.activePathKey)
          ? S.activePathKey
          : (S.activePathKey === "" ? "" : (S.paths.at(-1)?.key || ""));
        S.xpStart = Math.max(0, Number(S.xpStart) || 0);
        S.charMode = S.charMode === "pointbuy" ? "pointbuy" : "roll";
        const pb = {};
        for (const k of CH) {
          const v = Math.floor(Number(S.pointBuy?.[k]));
          pb[k] = Number.isFinite(v) ? Math.max(POINT_BUY_MIN, Math.min(POINT_BUY_MAX, v)) : POINT_BUY_MIN;
        }
        S.pointBuy = pb;
        S.charShifts = (Array.isArray(S.charShifts) ? S.charShifts : [])
          .map(sh => ({ from: CH.includes(sh?.from) ? sh.from : "", to: CH.includes(sh?.to) ? sh.to : "" }))
          .slice(0, 4);
        S.fateRollValue = S.fateRollValue != null && Number.isFinite(Number(S.fateRollValue)) ? Number(S.fateRollValue) : null;
        S.fateRollDie = Number(S.fateRollDie) || 0;
        S.archCorRollVal = Math.max(0, Math.min(50, Math.floor(Number(S.archCorRollVal) || 0)));
        S.archCorRollDice = Array.isArray(S.archCorRollDice) ? S.archCorRollDice.map(n => Math.floor(Number(n) || 0)).filter(n => n > 0).slice(0, 10) : [];
        S.halfEldarUnnaturalMode = S.halfEldarUnnaturalMode === "one4" ? "one4" : "two2";
        S.halfEldarUnnaturalStats = [
          CH.includes(S.halfEldarUnnaturalStats?.[0]) ? S.halfEldarUnnaturalStats[0] : "",
          CH.includes(S.halfEldarUnnaturalStats?.[1]) ? S.halfEldarUnnaturalStats[1] : ""
        ];
        S.halfEldarPsyker = ["none", "bound", "unbound"].includes(S.halfEldarPsyker) ? S.halfEldarPsyker : "none";
        const ftp = S.freeTalentPicks && typeof S.freeTalentPicks === "object" ? S.freeTalentPicks : {};
        S.freeTalentPicks = {
          t1: Array.isArray(ftp.t1) ? ftp.t1.map(String) : [],
          t2: Array.isArray(ftp.t2) ? ftp.t2.map(String) : [],
          t3: Array.isArray(ftp.t3) ? ftp.t3.map(String) : []
        };
        S.freeTalentTab = ["t1", "t2", "t3"].includes(S.freeTalentTab) ? S.freeTalentTab : "t1";
        S.freeTalentSearch = typeof S.freeTalentSearch === "string" ? S.freeTalentSearch : "";
        S.racialBonusSkills = [
          typeof S.racialBonusSkills?.[0] === "string" ? S.racialBonusSkills[0] : "",
          typeof S.racialBonusSkills?.[1] === "string" ? S.racialBonusSkills[1] : ""
        ];
        S.skillUpgrades = (S.skillUpgrades && typeof S.skillUpgrades === "object" && !Array.isArray(S.skillUpgrades))
          ? S.skillUpgrades : {};
        const cleanSplice = sanitizeSpliceState(S.spliceBase, S.spliceExtras, S.spliceUnnatural);
        S.spliceBase = cleanSplice.base;
        S.spliceExtras = cleanSplice.extras;
        S.spliceUnnatural = cleanSplice.unnatural;
        if (typeof S.techSearch !== "string") S.techSearch = "";
        S.aelWorld = typeof S.aelWorld === "string" && AELDARI_WORLDS.some(w => w.id === S.aelWorld) ? S.aelWorld : "";
        S.aelBand = typeof S.aelBand === "string" && AELDARI_CORSAIR_BANDS.some(b => b.id === S.aelBand) ? S.aelBand : "";
        S.aelBandNoStats = Boolean(S.aelBandNoStats);
        S.solarFlareBrother = typeof S.solarFlareBrother === "string" ? S.solarFlareBrother : "";
        S.drukhariDistrict = typeof S.drukhariDistrict === "string" && DRUKHARI_DISTRICTS.some(d => d.id === S.drukhariDistrict) ? S.drukhariDistrict : "";
        S.drukhariFaction = typeof S.drukhariFaction === "string" && ALL_DRUKHARI_FACTIONS.some(f => f.id === S.drukhariFaction) ? S.drukhariFaction : "";
        S.drukhariFactionNoStats = Boolean(S.drukhariFactionNoStats);
        S.drukhariDropImmortality = Boolean(S.drukhariDropImmortality);
        S.infDropRoll = Number(S.infDropRoll) || 0;
        if (!Array.isArray(S.infArchRolls)) S.infArchRolls = [];
        S.harlequinMasque = typeof S.harlequinMasque === "string" && HARLEQUIN_MASQUES.some(m => m.id === S.harlequinMasque) ? S.harlequinMasque : "";
        S.harlequinRoleMask = HARLEQUIN_ROLE_MASKS.some(m => m.id === S.harlequinRoleMask) ? S.harlequinRoleMask : "light";
        S.exoditeWorld = EXODITE_MAIDEN_WORLDS.some(w => w.id === S.exoditeWorld) ? S.exoditeWorld : "standard";
        S.exoditeWorldName = typeof S.exoditeWorldName === "string" ? S.exoditeWorldName : "";
        S.ynnariRevenant = Boolean(S.ynnariRevenant);
        S.psyAwakening = Boolean(S.psyAwakening);
        S.aelOriginPicks = cleanPickMap(S.aelOriginPicks);
        S.archCharPicks = cleanPickMap(S.archCharPicks);
        S.subCharPicks = cleanPickMap(S.subCharPicks);
        S.aelOriginTab = typeof S.aelOriginTab === "string" ? S.aelOriginTab : "";
        S.aelOriginQuery = typeof S.aelOriginQuery === "string" ? S.aelOriginQuery : "";
        S.drukhariFactionCat = ["kabals", "cults", "covens"].includes(S.drukhariFactionCat) ? S.drukhariFactionCat : "kabals";
        S.aelAspirationsEnabled = Boolean(S.aelAspirationsEnabled);
        S.necronDynasty = NECRON_DYNASTIES.some(d => d.id === S.necronDynasty) ? S.necronDynasty : "sautekh";
        S.necronSubrace = NECRON_SUBRACES.some(s => s.id === S.necronSubrace) ? S.necronSubrace : "standard";
        S.necronDestroyerChassis = String(S.necronDestroyerChassis || "lokhust");
        S.necronEcho = NECRON_ECHOES_OF_FLESH.some(e => e.id === S.necronEcho) ? S.necronEcho : "none";
        S.necronMaynarkhCurse = S.necronMaynarkhCurse === "flayer" ? "flayer" : "destroyer";
        S.necronQuirk = NECRON_BENIGN_QUIRKS.some(q => q.id === S.necronQuirk) ? S.necronQuirk : "";
        S.necronPrinciple = NECRON_TRIARCH_PRINCIPLES.some(p => p.id === S.necronPrinciple) ? S.necronPrinciple : "";
        S.necronDiscipline = NECRON_CRYPTEK_DISCIPLINES.some(d => d.id === S.necronDiscipline) ? S.necronDiscipline : "technomancy";
        S.necronOriginTab = ["dynasty", "subrace", "echo", "principle"].includes(S.necronOriginTab) ? S.necronOriginTab : "dynasty";
        if (isNecronRace(S.raceKey)) S.aptitudes = S.aptitudes.filter(k => k !== "psyker");
        if (S.subKey && !inheritedSubracesOf(S.raceKey, S.ynnariPast, S.harlequinPast).includes(S.subKey)) {
          S.subKey = "";
        }
        S.gearUpgrades = Array.isArray(S.gearUpgrades) ? S.gearUpgrades.filter(Boolean) : [];
        S.gearExchanges = (S.gearExchanges && typeof S.gearExchanges === "object" && !Array.isArray(S.gearExchanges))
          ? Object.fromEntries(Object.entries(S.gearExchanges).map(([k, v]) => [k, Math.max(0, Math.floor(Number(v) || 0))]).filter(([, v]) => v > 0))
          : {};
        S.gearUpgradePool = typeof S.gearUpgradePool === "string" ? S.gearUpgradePool : "";
        S.gearUpgradeKind = ["weapon-mods", "armor-mods", "armour-systems"].includes(S.gearUpgradeKind) ? S.gearUpgradeKind : "weapon-mods";
        S.gearUpgradeSearch = typeof S.gearUpgradeSearch === "string" ? S.gearUpgradeSearch : "";
        S.scopedGp = (S.scopedGp && typeof S.scopedGp === "object" && !Array.isArray(S.scopedGp))
          ? Object.fromEntries(Object.entries(S.scopedGp).map(([k, v]) => [k, Array.isArray(v) ? v.filter(Boolean) : []]))
          : {};
        S.scopedGpPool = typeof S.scopedGpPool === "string" ? S.scopedGpPool : "";
        S.scopedGpKind = typeof S.scopedGpKind === "string" && S.scopedGpKind ? S.scopedGpKind : "weapons";
        S.scopedGpSearch = typeof S.scopedGpSearch === "string" ? S.scopedGpSearch : "";
        S.wrackTraitUpgrade = (S.subKey === "wrack" && WRACK_TRAIT_UPGRADES.some(u => u.id === S.wrackTraitUpgrade))
          ? S.wrackTraitUpgrade : "";
        const rawEldChars = Array.isArray(S.eldanarFriendlyChars) ? S.eldanarFriendlyChars : [];
        S.eldanarFriendlyChars = [...new Set(rawEldChars.filter(c => CH.includes(c)))].slice(0, 3);
        const rawEldSkills = Array.isArray(S.eldanarFriendlySkills) ? S.eldanarFriendlySkills : [];
        S.eldanarFriendlySkills = [...new Set(rawEldSkills.map(v => String(v || "").trim()).filter(Boolean))].slice(0, 6);
        if (isAeldariBranch(S.raceKey) || isNecronRace(S.raceKey)) S.align = "";
        else if (S.raceKey === "sslyth") S.align = "renegade";
        else if (S.raceKey === "custodes") S.align = "loyalist";
        else if (S.raceKey === "naga" && S.align === "loyalist") S.align = "renegade";
        else if (!["loyalist", "renegade", "heretic"].includes(S.align)) S.align = "loyalist";
        S.group = RACE_GROUPS.some(g => g.label === S.group)
          ? S.group
          : (RACE_GROUPS.find(g => g.races.includes(S.raceKey))?.label || RACE_GROUPS[0].label);
        S.patronSaint = String(S.patronSaint || "");
        S.gpSearch = String(S.gpSearch || "");
        S.archSearch = String(S.archSearch || "");
        S.gearSearch = (S.gearSearch && typeof S.gearSearch === "object" && !Array.isArray(S.gearSearch)) ? S.gearSearch : {};
        S.aspirAutoApply = S.aspirAutoApply !== false;
        this._syncAspirationTables?.();
        S.divination = {
          id: "", roll: 0, up: "", down: "", talent: "", customSpec: "", autoApply: true,
          ...(S.divination && typeof S.divination === "object" ? S.divination : {})
        };
        if (!S.talentOrSpecs || typeof S.talentOrSpecs !== "object" || Array.isArray(S.talentOrSpecs)) S.talentOrSpecs = {};
        const rawHw = S.homeworld && typeof S.homeworld === "object" && !Array.isArray(S.homeworld) ? S.homeworld : {};
        S.homeworld = {
          ...EMPTY_HOMEWORLD_STATE(),
          key: homeworldByKey(rawHw.key)?.key || "",
          autoApply: rawHw.autoApply !== false,
          search: typeof rawHw.search === "string" ? rawHw.search : "",
          statPick: CH.includes(rawHw.statPick) ? rawHw.statPick : "",
          optionId: typeof rawHw.optionId === "string" ? rawHw.optionId : "",
          skillPick: typeof rawHw.skillPick === "string" ? rawHw.skillPick : "",
          talentPick: typeof rawHw.talentPick === "string" ? rawHw.talentPick : "",
          customSpec: typeof rawHw.customSpec === "string" ? rawHw.customSpec : "",
          friendlyLores: Array.isArray(rawHw.friendlyLores)
            ? [...new Set(rawHw.friendlyLores.map(s => String(s || "").trim()).filter(Boolean))]
            : [],
          corRollVal: Math.max(0, Math.floor(Number(rawHw.corRollVal) || 0))
        };
        S.aptSwapSlot = null;
        this._dropUnavailableArch();
        const byKey = typeof d.stepKey === "string" ? STEPS.findIndex(st => st.key === d.stepKey) : -1;
        S.step = byKey >= 0 ? byKey : Math.max(0, Math.min(STEPS.length - 1, Number(S.step) || 0));
        this._preserveTrainingOnFirstPrepare = true;
        this._preserveGearOnFirstPrepare = true;
        return d.at;
      }
    } catch (err) {
      console.warn("warhammer-dbc | chargen corrupt draft ignored:", err);
    }
    return 0;
  }

  _dropDraft() {
    clearTimeout(this._draftTimer);
    this._draftTimer = null;
    try { localStorage.removeItem(this._draftKey); }
    catch (err) { console.debug("warhammer-dbc | chargen dropDraft:", err); }
  }
}
