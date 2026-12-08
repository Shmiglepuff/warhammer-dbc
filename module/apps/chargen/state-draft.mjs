// module/apps/chargen/state-draft.mjs
// Состояние мастера, черновик в localStorage, фоновый прогрев, рандомизация, навигация и панель телеметрии.

import { GROUP_SKILL_SPECIALTIES, groupSkillKeyOf } from "../../constants/skills.mjs";
import { RACES, RACE_GROUPS, SUBRACES } from "../../constants/races.mjs";
import { ARCHETYPES } from "../../constants/archetypes.mjs";
import { CHARACTERISTICS, aptitudeKey } from "../../constants/characteristics.mjs";
import { LEGIONS } from "../../constants/legions.mjs";
import { nlOrigin, archAllowed, NL_LEGION } from "../../nightlords/chargen.mjs";
import { resolveHitScan } from "../../ui/cogitator-terminal.mjs";
import { AZURIANE_PATHS } from "../../constants/aeldari-paths.mjs";
import { IMPERIAL_FAITH_TRADITIONS, imperialFaithByKey, LOYAL_VIRTUES, loyalVirtueByKey } from "../../constants/imperial-faith.mjs";
import { NAVIGATOR_HOUSES, navigatorHouseByKey } from "../../constants/navigator-houses.mjs";
import { originByKey } from "../../loyalists/throne.mjs";
import { ASPIRATIONS, aspirationTablesFor } from "../../constants/aspirations.mjs";
import { divinationByRoll } from "../../constants/divinations.mjs";
import { HOMEWORLDS, homeworldByKey, resolveHomeworldEffects } from "../../constants/homeworlds.mjs";
import { isDivinationsEnabled, isHomeworldsEnabled } from "../../helpers/houserules.mjs";
import { esc } from "../../helpers/html.mjs";
import {
  SPLICE_ADAPTATIONS, SPLICE_ADAPTATION_BY_KEY, SPLICE_BASE_GROUPS,
  SPLICE_UNNATURAL_STATS, sanitizeSpliceState, computeSpliceSummary, spliceResolvedTraits
} from "../../constants/splice-adaptations.mjs";
import {
  isAeldariBranch, effectiveAeldariBranch, computeAeldariOriginBundle,
  resolveChoicePicks, EXODITE_MAIDEN_WORLDS
} from "../../constants/aeldari-chargen.mjs";
import { AELDARI_WORLDS, AELDARI_CORSAIR_BANDS } from "../../constants/aeldari-origins.mjs";
import {
  DRUKHARI_DISTRICTS, DRUKHARI_KABALS, DRUKHARI_WYCH_CULTS, DRUKHARI_COVENS
} from "../../constants/drukhari-factions.mjs";
import { HARLEQUIN_MASQUES, HARLEQUIN_ROLE_MASKS } from "../../constants/harlequin-masques.mjs";
import {
  CH, APT_MAX, STEPS, RACE_ART, ARCH_ART, NL_ART, ALIGN_ART, ALIGNS,
  isAeldari, isNoAlignRace, archetypesFor, inheritedSubracesOf, walksPaths,
  PATH_START_STEPS, PATH_STEP_COST, pathStepsUsed, startingPathStepsForXp,
  POINT_BUY_MIN, POINT_BUY_MAX, parseFateRollTable, evaluateFateRoll
} from "./constants.mjs";
import { filterRemovedTraits } from "../../sheets/character/creation/race-legion.mjs";
import { sysPath } from "./visuals.mjs";

const ALL_DRUKHARI_FACTIONS = [...DRUKHARI_KABALS, ...DRUKHARI_WYCH_CULTS, ...DRUKHARI_COVENS];
const EMPTY_HW_FX = Object.freeze({
  entry: null,
  chars: {},
  wounds: 0,
  infBonus: 0,
  cor: 0,
  corRoll: "",
  skills: [],
  talents: [],
  traits: [],
  friendlyLores: [],
  psyniscienceLock: false,
  unresolved: [],
  summaryText: ""
});
const EMPTY_HOMEWORLD_STATE = () => ({
  key: "",
  autoApply: true,
  search: "",
  statPick: "",
  optionId: "",
  skillPick: "",
  talentPick: "",
  customSpec: "",
  friendlyLores: [],
  corRollVal: 0
});

function cleanPickMap(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out = {};
  for (const [k, v] of Object.entries(raw)) {
    if (Array.isArray(v)) out[k] = v.map(x => String(x || ""));
    else if (typeof v === "string") out[k] = v;
  }
  return out;
}

function firstMissingChoice(specs = [], picksMap = {}, solarBrother = "") {
  if (!Array.isArray(specs) || !specs.length) return null;
  for (const spec of specs) {
    if (spec.kind === "preset") {
      const raw = picksMap?.[spec.id] ?? solarBrother ?? "";
      const val = Array.isArray(raw) ? (raw[0] || "") : String(raw || "");
      const ok = (spec.options || []).some(o => o.id === val);
      if (!ok) return spec;
    }
  }
  const resolved = resolveChoicePicks(specs, picksMap);
  for (const spec of specs) {
    if (spec.kind === "preset") continue;
    const count = spec.count || 1;
    const got = resolved.picks[spec.id]?.length || 0;
    if (got < count) return spec;
  }
  return null;
}

function autoFillChoiceSpecs(specs = [], targetMap = {}, rnd) {
  const chosenById = new Map();
  for (const spec of specs) {
    if (!spec || spec.kind === "preset") continue;
    const forbidden = spec.distinctFrom ? (chosenById.get(spec.distinctFrom) || new Set()) : new Set();
    const pool = (spec.pool || []).filter(st => !forbidden.has(st));
    const picks = [];
    const avail = [...pool];
    const count = spec.count || 1;
    for (let i = 0; i < count && avail.length; i++) {
      const pick = rnd(avail);
      picks.push(pick);
      const at = avail.indexOf(pick);
      if (at >= 0) avail.splice(at, 1);
    }
    targetMap[spec.id] = picks;
    chosenById.set(spec.id, new Set(picks));
  }
}

function mergeSignedMods(a = {}, b = {}) {
  const out = { ...a };
  for (const [k, v] of Object.entries(b || {})) {
    if (!v) continue;
    out[k] = (out[k] || 0) + v;
    if (!out[k]) delete out[k];
  }
  return out;
}

export class CharGenStateDraftMixin {
  _resetState() {
    const sys = this.actor.system;
    const rk = RACES[sys.race] ? sys.race : "human";
    const initAlign = isAeldariBranch(rk) ? "loyalist" : rk === "sslyth" ? "renegade" : (sys.alignment || "loyalist");
    const savedAsp = Array.isArray(sys.aspirations) ? sys.aspirations : [];
    const aspAlign = (isAeldariBranch(rk) || rk === "sslyth") ? "renegade" : initAlign;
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
    const validWorld = AELDARI_WORLDS.some(w => w.id === sys.bio?.world) ? sys.bio.world : "";
    const validBand = AELDARI_CORSAIR_BANDS.some(b => b.id === sys.bio?.band) ? sys.bio.band : "";
    const validDist = DRUKHARI_DISTRICTS.some(d => d.id === sys.bio?.drukhariDistrict) ? sys.bio.drukhariDistrict : "";
    const validFac = ALL_DRUKHARI_FACTIONS.some(f => f.id === sys.bio?.drukhariFaction) ? sys.bio.drukhariFaction : "";
    const validMasque = HARLEQUIN_MASQUES.some(m => m.id === sys.bio?.harlequinMasque) ? sys.bio.harlequinMasque : "";
    const validRole = HARLEQUIN_ROLE_MASKS.some(m => m.id === sys.bio?.harlequinRoleMask) ? sys.bio.harlequinRoleMask : "light";
    const validExW = EXODITE_MAIDEN_WORLDS.some(w => w.id === sys.bio?.exoditeWorld) ? sys.bio.exoditeWorld : "standard";
    const initFacCat = DRUKHARI_WYCH_CULTS.some(f => f.id === validFac) ? "cults"
      : DRUKHARI_COVENS.some(f => f.id === validFac) ? "covens" : "kabals";
    this.S = {
      step: 0, raceKey: rk,
      group: RACE_GROUPS.find(g => g.races.includes(rk))?.label || RACE_GROUPS[0].label,
      subKey: sys.subrace || "", ynnariPast: sys.ynnariPast || "", harlequinPast: sys.harlequinPast || "",
      aelWorld: validWorld, aelBand: validBand, aelBandNoStats: false, solarFlareBrother: "",
      drukhariDistrict: validDist, drukhariFaction: validFac, drukhariFactionNoStats: false, drukhariDropImmortality: false,
      infDropRoll: 0,
      harlequinMasque: validMasque, harlequinRoleMask: validRole,
      exoditeWorld: validExW, exoditeWorldName: String(sys.bio?.exoditeWorldName || ""),
      ynnariRevenant: Boolean(sys.bio?.ynnariRevenant),
      psyAwakening: Boolean(sys.psyker?.psyAwakening),
      aelOriginPicks: {}, archCharPicks: {}, subCharPicks: {},
      aelOriginTab: "", aelOriginQuery: "", drukhariFactionCat: initFacCat,
      aelAspirationsEnabled: isAeldariBranch(rk) ? savedAsp.length > 0 : false,
      navigatorHouse: Object.values(NAVIGATOR_HOUSES).find(h => h.name === sys.navigatorHouse || h.title === sys.navigatorHouse)?.key || "",
      navigatorMutation: "",
      spliceBase: { sensory: "", defensive: "", offensive: "" },
      spliceExtras: [],
      spliceUnnatural: "",
      align: initAlign,
      archKey: "", archGroup: null,
      virtue: sys.virtue || "",
      faith: sys.imperialFaith?.traditionKey || "", patronSaint: sys.imperialFaith?.patronSaint || "", prayers: [], miracle: "", faithDetail: null,
      legion: sys.geneSeed?.legion || "", chapter: sys.geneSeed?.chapter || "", nlOrigin: "",
      cultLegion: sys.geneSeed?.cultureLegion || "", cultChapter: sys.geneSeed?.cultureChapter || "",
      aspirations,
      aspirAutoApply: true,
      divination: {
        id: String(sys.bio?.divinationId || ""),
        roll: Number(sys.bio?.divinationRoll) || 0,
        up: "", down: "", talent: "", autoApply: true
      },
      homeworld: {
        ...EMPTY_HOMEWORLD_STATE(),
        key: homeworldByKey(sys.bio?.homeworldId || sys.bio?.homeworld)?.key || "",
        friendlyLores: Array.isArray(sys.bio?.homeworldFriendlyLores)
          ? [...new Set(sys.bio.homeworldFriendlyLores.map(s => String(s || "").trim()).filter(Boolean))]
          : []
      },
      sets: [], active: 0, assign: {}, armed: null, rolled: false,
      xpStart: Math.max(0, Number(sys.experience?.total) || 0),
      charMode: "roll",
      pointBuy: Object.fromEntries(CH.map(k => [k, POINT_BUY_MIN])),
      charShifts: [],
      fateRollValue: null, fateRollDie: 0,
      halfEldarUnnaturalMode: "two2",
      halfEldarUnnaturalStats: ["", ""],
      halfEldarPsyker: "none",
      aptitudes: [...new Set((Array.isArray(sys.aptitudes) ? sys.aptitudes : []).map(aptitudeKey).filter(k => k && k !== "general"))].slice(0, APT_MAX),
      aptSwapSlot: null,
      skillChoices: [], talentChoices: [], psyPicks: [], psySearch: "", techPicks: [], techSearch: "",
      freeTalentPicks: { t1: [], t2: [], t3: [] }, freeTalentTab: "t1", freeTalentSearch: "",
      racialBonusSkills: ["", ""], skillUpgrades: {},
      gearPicks: [], gearRefs: {}, gearSearch: {}, gearDetail: "",
      loyMindset: sys.loyalMindset || "puritan", loyOrigin: sys.loyalOrigin || "", loyPick: [], loyAffil: "",
      infBonus: Math.ceil((CONFIG.Dice.randomUniform?.() ?? Math.random()) * 5) || 1, infArch: null, infArchRolls: [], gp: [], gpKind: "weapons", gpSearch: "",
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
    const arch = Object.entries(ARCHETYPES).find(([, a]) => a.name === sys.archetype);
    if (arch && archetypesFor(rk, this.S.subKey).some(([k]) => k === arch[0])) this.S.archKey = arch[0];
    this._newSets();
  }

  /** Единый расчёт происхождений, выборов характеристик и бонусов Аэльдари для мастера. */
  _aeldariBundle() {
    const S = this.S;
    const { arch, sub } = this.resolved;
    const bundle = computeAeldariOriginBundle(S, { arch, sub });
    if (isAeldariBranch(S.raceKey) && S.aelBand && !bundle.bandObj) {
      const bandOnly = computeAeldariOriginBundle({
        ...S,
        raceKey: "azuriane",
        ynnariPast: "",
        aelWorld: "",
        aelBand: S.aelBand
      }, {});
      if (bandOnly.bandObj) {
        return {
          ...bundle,
          bandObj: bandOnly.bandObj,
          fixedMods: mergeSignedMods(bundle.fixedMods, bandOnly.fixedMods),
          choiceSpecs: [...bundle.choiceSpecs, ...bandOnly.choiceSpecs],
          resolvedMods: mergeSignedMods(bundle.resolvedMods, bandOnly.resolvedMods),
          corExprs: [...bundle.corExprs, ...bandOnly.corExprs],
          fateMod: (bundle.fateMod || 0) + (bandOnly.fateMod || 0),
          gpBonus: (bundle.gpBonus || 0) + (bandOnly.gpBonus || 0),
          infBonus: (bundle.infBonus || 0) + (bandOnly.infBonus || 0),
          woundsMod: (bundle.woundsMod || 0) + (bandOnly.woundsMod || 0),
          prBonus: (bundle.prBonus || 0) + (bandOnly.prBonus || 0),
          originTraits: [...bundle.originTraits, ...bandOnly.originTraits],
          summaryLines: [...bundle.summaryLines, ...bandOnly.summaryLines]
        };
      }
    }
    return bundle;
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
    const byStep = {
      origin: race, align: this._noAlign() ? race : ALIGN_ART[S.align] || race, arch: archArt() || race,
      training: archArt() || "step-training", faith: "step-faith",
      aspirations: this._noAlign() ? "step-dossier" : (ALIGN_ART[S.align] || "step-dossier"),
      chars: "step-chars", aptitudes: archArt() || "step-training", gear: "step-gear", dossier: archArt() || "step-dossier"
    };
    return byStep[key] || race;
  }

  /**
   * Фоновая подготовка тяжёлых этапов (Выучка, Снаряжение): первая загрузка
   * компендиумов занимала 0.5–0.8 с прямо на переходе. Пока игрок на ранних
   * этапах, готовим их в простое — переход становится мгновенным. Повторно —
   * только когда сменились раса/архетип (кэши этапов по сигнатуре).
   */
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
      } catch (e) { /* подготовится на самом этапе */ } finally { this._warming = false; }
    }, { timeout: 1500 });
  }

  // ── Черновик: состояние мастера живёт в localStorage этого клиента ─────────
  get _draftKey() { return `wh-cg-draft-${this.actor.id}`; }

  _saveDraft() {
    if (this._committing) return;
    clearTimeout(this._draftTimer);
    this._draftTimer = setTimeout(() => {
      this._draftTimer = null;
      if (this._committing) return;
      const stepKey = STEPS[this.S.step]?.key || "origin";
      try { localStorage.setItem(this._draftKey, JSON.stringify({ v: 3, at: Date.now(), stepKey, S: this.S })); } catch (e) { /* хранилище недоступно */ }
    }, 600);
  }

  _loadDraft() {
    try {
      const d = JSON.parse(localStorage.getItem(this._draftKey) || "null");
      if (d?.v === 3 && d.S && typeof d.S === "object" && RACES[d.S.raceKey]) {
        Object.assign(this.S, d.S);
        const S = this.S;
        S.aptitudes = [...new Set((Array.isArray(S.aptitudes) ? S.aptitudes : []).map(aptitudeKey).filter(k => k && k !== "general"))].slice(0, APT_MAX);
        if (!Array.isArray(S.gp)) S.gp = [];
        if (!Array.isArray(S.sets) || !S.sets.length || !S.sets.every(row => Array.isArray(row) || Array.isArray(row?.vals))) this._newSets();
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
        if (S.subKey && !inheritedSubracesOf(S.raceKey, S.ynnariPast, S.harlequinPast).includes(S.subKey)) {
          S.subKey = "";
        }
        if (isAeldariBranch(S.raceKey)) S.align = "loyalist";
        if (S.raceKey === "sslyth") S.align = "renegade";
        S.aspirAutoApply = S.aspirAutoApply !== false;
        this._syncAspirationTables?.();
        S.divination = {
          id: "", roll: 0, up: "", down: "", talent: "", autoApply: true,
          ...(S.divination && typeof S.divination === "object" ? S.divination : {})
        };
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
        return d.at;
      }
    } catch (e) { /* битый черновик — игнор */ }
    return 0;
  }

  _dropDraft() {
    clearTimeout(this._draftTimer);
    this._draftTimer = null;
    try { localStorage.removeItem(this._draftKey); } catch (e) { /* нет */ }
  }

  /** Случайный персонаж: раса, мировоззрение, архетип, раскладка и комплект — всё можно поправить. */
  async _randomize() {
    const S = this.S, rnd = (list) => list[Math.floor((CONFIG.Dice.randomUniform?.() ?? Math.random()) * list.length)];
    const group = RACE_GROUPS.find(g => g.races.includes(S.raceKey)) || RACE_GROUPS[0];
    S.raceKey = rnd(group.races.filter(k => RACES[k])); S.subKey = ""; S.ynnariPast = ""; S.harlequinPast = "";
    S.aelWorld = ""; S.aelBand = ""; S.aelBandNoStats = false; S.solarFlareBrother = "";
    S.drukhariDistrict = ""; S.drukhariFaction = ""; S.drukhariFactionNoStats = false;
    S.drukhariDropImmortality = false; S.infDropRoll = 0;
    S.harlequinMasque = ""; S.harlequinRoleMask = "light";
    S.exoditeWorld = "standard"; S.exoditeWorldName = "";
    S.ynnariRevenant = false; S.psyAwakening = false;
    S.aelOriginPicks = {}; S.archCharPicks = {}; S.subCharPicks = {};
    S.aelOriginTab = ""; S.aelOriginQuery = ""; S.drukhariFactionCat = "kabals";
    S.aelAspirationsEnabled = false;
    S.navigatorHouse = ""; S.navigatorMutation = "";
    S.spliceBase = { sensory: "", defensive: "", offensive: "" }; S.spliceExtras = []; S.spliceUnnatural = "";
    S.loyOrigin = ""; S.loyPick = []; S.loyAffil = ""; S.virtue = "";
    S.faith = ""; S.patronSaint = ""; S.prayers = []; S.miracle = ""; S.faithDetail = null;
    S.legion = ""; S.chapter = ""; S.cultLegion = ""; S.cultChapter = ""; S.nlOrigin = "";
    S.paths = []; S.activePathKey = "";
    S.charMode = "roll"; S.pointBuy = Object.fromEntries(CH.map(k => [k, POINT_BUY_MIN])); S.charShifts = [];
    S.fateRollValue = null; S.fateRollDie = 0;
    S.halfEldarUnnaturalMode = "two2"; S.halfEldarUnnaturalStats = ["", ""]; S.halfEldarPsyker = "none";
    S.freeTalentPicks = { t1: [], t2: [], t3: [] }; S.racialBonusSkills = ["", ""]; S.skillUpgrades = {};
    if (S.raceKey === "sslyth") {
      S.align = "renegade";
      const ft = parseFateRollTable(RACES.sslyth?.fateRoll);
      if (ft) {
        const die = Math.ceil((CONFIG.Dice.randomUniform?.() ?? Math.random()) * 10) || 1;
        S.fateRollDie = die;
        S.fateRollValue = evaluateFateRoll(RACES.sslyth.fateRoll, die);
      }
    }
    if (S.raceKey === "halfEldar") {
      const sh = [...CH].sort(() => (CONFIG.Dice.randomUniform?.() ?? Math.random()) - 0.5);
      S.halfEldarUnnaturalMode = "two2";
      S.halfEldarUnnaturalStats = [sh[0], sh[1]];
      S.halfEldarPsyker = "none";
    }
    if (S.raceKey === "splice") {
      for (const grp of SPLICE_BASE_GROUPS) {
        const pool = SPLICE_ADAPTATIONS.filter(a => a.group === grp);
        if (pool.length) S.spliceBase[grp] = rnd(pool).key;
      }
      S.spliceUnnatural = rnd(SPLICE_UNNATURAL_STATS);
    }
    if (S.raceKey === "ynnari") S.ynnariPast = rnd(["azuriane", "drukhari", "harlequin", "exodite"]);
    if (S.raceKey === "harlequin") S.harlequinPast = rnd(["azuriane", "drukhari", "exodite"]);
    if (isAeldariBranch(S.raceKey)) {
      S.align = "loyalist";
      S.aelAspirationsEnabled = false;
      const eff = effectiveAeldariBranch(S.raceKey, S.ynnariPast);
      if (eff === "azuriane") {
        S.aelWorld = rnd(AELDARI_WORLDS).id;
      } else if (eff === "drukhari") {
        const legalDists = DRUKHARI_DISTRICTS.filter(d => !d.truebornOnly);
        S.drukhariDistrict = rnd(legalDists.length ? legalDists : DRUKHARI_DISTRICTS).id;
        const legalFacs = [...DRUKHARI_KABALS, ...DRUKHARI_WYCH_CULTS].filter(f => !f.districtReq || f.districtReq === S.drukhariDistrict);
        if (legalFacs.length) {
          const pickedFac = rnd(legalFacs);
          S.drukhariFaction = pickedFac.id;
          S.drukhariFactionCat = DRUKHARI_WYCH_CULTS.some(f => f.id === pickedFac.id) ? "cults" : "kabals";
        }
      } else if (eff === "harlequin") {
        S.harlequinMasque = rnd(HARLEQUIN_MASQUES).id;
        S.harlequinRoleMask = rnd(HARLEQUIN_ROLE_MASKS).id;
      } else if (eff === "exodite") {
        S.exoditeWorld = rnd(EXODITE_MAIDEN_WORLDS).id;
      }
    }
    if (S.raceKey === "astartes") { S.legion = rnd(LEGIONS).id; S.chapter = ""; S.cultLegion = ""; S.cultChapter = ""; }
    if (walksPaths(S)) {
      const pKeys = Object.keys(AZURIANE_PATHS);
      if (pKeys.length >= 2) {
        const p1 = rnd(pKeys);
        const p2 = rnd(pKeys.filter(k => k !== p1));
        S.paths = [{ key: p1, grade: "next" }, { key: p2, grade: "next" }];
        S.activePathKey = p2;
      } else if (pKeys.length) {
        S.paths = [{ key: pKeys[0], grade: "next" }];
        S.activePathKey = pKeys[0];
      }
    }
    // Мировоззрение — только такое, при котором у расы есть архетипы (Кустодий-хаосит без архетипа не нужен).
    if (!this._noAlign()) {
      const aligns = ["loyalist", "renegade", "heretic"].sort(() => (CONFIG.Dice.randomUniform?.() ?? Math.random()) - 0.5);
      S.align = aligns.find(a => { S.align = a; return this._archList().length; }) || "loyalist";
    }
    if (this._needsVirtue()) S.virtue = rnd(LOYAL_VIRTUES).key;
    const archs = this._archList(); S.archKey = archs.length ? rnd(archs)[0] : ""; S.archGroup = "";
    if (S.archKey === "drOutcast" && effectiveAeldariBranch(S.raceKey, S.ynnariPast) === "drukhari") {
      S.drukhariFaction = "";
    }
    // Автозаполнение динамических выборов характеристик происхождения / архетипа / субрасы
    let bundle = this._aeldariBundle();
    const presetSpec = bundle.choiceSpecs.find(c => c.kind === "preset");
    if (presetSpec?.options?.length) {
      const bPick = rnd(presetSpec.options).id;
      S.solarFlareBrother = bPick;
      S.aelOriginPicks[presetSpec.id] = bPick;
      bundle = this._aeldariBundle();
    }
    autoFillChoiceSpecs(bundle.choiceSpecs, S.aelOriginPicks, rnd);
    autoFillChoiceSpecs(bundle.archChoiceSpecs, S.archCharPicks, rnd);
    autoFillChoiceSpecs(bundle.subChoiceSpecs, S.subCharPicks, rnd);
    if (this._faithEligible()) {
      const trads = IMPERIAL_FAITH_TRADITIONS.filter(t => !t.patron);
      const pickedTrad = rnd(trads.length ? trads : IMPERIAL_FAITH_TRADITIONS);
      if (pickedTrad) {
        S.faith = pickedTrad.key;
        if (pickedTrad.patron) S.patronSaint = "Святой Друз";
      }
      const prayerOpts = await this._faithPrayerOptions?.() || [];
      const needP = this._prayerCount?.() || 0;
      const pPool = [...prayerOpts];
      for (let k = 0; k < needP && pPool.length; k++) {
        const idx = Math.floor((CONFIG.Dice.randomUniform?.() ?? Math.random()) * pPool.length);
        S.prayers.push(pPool.splice(idx, 1)[0].id);
      }
      if (this._startingMiracle?.()) {
        const mirOpts = await this._faithMiracleOptions?.() || [];
        if (mirOpts.length) S.miracle = rnd(mirOpts).id;
      }
    }
    // Стремления (если разрешены расе) и Предсказание d100 (если хоумрул включён).
    S.aspirAutoApply = true;
    if (this._aspirationsAllowed()) {
      S.aspirations = aspirationTablesFor(S.align).map(t => {
        const entry = rnd(ASPIRATIONS[t.key] || []);
        if (!entry) return { id: "", choice: "", up: "", down: ["", ""] };
        const fx = entry.fx || {};
        const slot = { id: `${t.key}:${entry.n}`, choice: "", up: "", down: ["", ""] };
        if (fx.orChoice?.stats?.length) slot.choice = rnd(fx.orChoice.stats);
        if (fx.perfection) {
          const sh = [...CH].sort(() => (CONFIG.Dice.randomUniform?.() ?? Math.random()) - 0.5);
          slot.up = sh[0]; slot.down = [sh[1], sh[2]];
        }
        return slot;
      });
    } else {
      S.aspirations = [0, 1, 2].map(() => ({ id: "", choice: "", up: "", down: ["", ""] }));
    }
    if (isDivinationsEnabled()) {
      const roll = Math.ceil((CONFIG.Dice.randomUniform?.() ?? Math.random()) * 100) || 1;
      const d = divinationByRoll(roll);
      S.divination = {
        id: d?.id || "", roll, autoApply: true,
        up: d?.fx?.orUp?.stats?.length ? rnd(d.fx.orUp.stats) : "",
        down: d?.fx?.orDown?.stats?.length ? rnd(d.fx.orDown.stats) : "",
        talent: d?.fx?.talentChoice?.length ? rnd(d.fx.talentChoice) : ""
      };
    } else {
      S.divination = { id: "", roll: 0, up: "", down: "", talent: "", autoApply: true };
    }
    if (isHomeworldsEnabled() && !isAeldariBranch(S.raceKey)) {
      const hw = rnd(HOMEWORLDS);
      const fx = hw?.fx || {};
      S.homeworld = {
        ...EMPTY_HOMEWORLD_STATE(),
        key: hw?.key || "",
        statPick: fx.orUp?.stats?.length ? rnd(fx.orUp.stats) : "",
        optionId: fx.optionChoice?.options?.length ? rnd(fx.optionChoice.options).id : "",
        skillPick: fx.skillChoice?.options?.length ? rnd(fx.skillChoice.options) : "",
        talentPick: fx.talentChoice?.options?.length ? rnd(fx.talentChoice.options) : "",
        customSpec: fx.customTalent ? (fx.customTalent.base === "Hatred" ? "Орки" : "Имперский Флот") : ""
      };
    } else {
      S.homeworld = EMPTY_HOMEWORLD_STATE();
    }
    this._invalidateGear(); this._newSets();
    this._autoAssign();
    S.gp = []; S.infArch = null;
    // Выучка: «или» — первый вариант, свободные специализации — случайные из списков корбука.
    await this._prepareTraining();
    const plan = this._trainingPlan;
    if (plan) {
      plan.skillPlan.choices.forEach((c, i) => {
        if (c.type !== "wild") return;
        const gk = groupSkillKeyOf(c.base), pool = gk ? [...GROUP_SKILL_SPECIALTIES[gk]] : [];
        S.skillChoices[i] = Array.from({ length: c.count }, () => pool.length ? pool.splice(Math.floor(Math.random() * pool.length), 1)[0] : "");
      });
      plan.talentPlan.choices.forEach((c, i) => {
        if (c.type === "wild" && c.opts?.length) S.talentChoices[i] = Array.from({ length: c.count }, (_, k) => c.opts[k % c.opts.length]);
      });
    }
    this._autoAptitudes();
    const first = this._firstBlocked();
    S.step = first >= 0 ? first : STEPS.length - 1;
    ui.notifications.info(`Случайный персонаж: ${[this.race?.label, this.arch?.name].filter(Boolean).join(" · ")}. Проверьте этапы — всё можно поменять.`);
    return this.render();
  }

  /** Заголовок этапа: динамический заголовок и иконка этапа II для всех 5 ветвей Аэльдари. */
  _stepMeta(i) {
    const key = STEPS[i]?.key;
    if (key === "align") {
      const S = this.S;
      if (isAeldariBranch(S.raceKey)) {
        const eff = S.raceKey === "ynnari" ? S.ynnariPast : S.raceKey;
        const AEL_META = {
          azuriane:  { title: "Мир и Пути",  label: "Мир и Пути",  icon: "fa-route",         sub: S.raceKey === "ynnari" ? "Наследие Мира-Корабля, корсары и Пути Иннари" : "Мир-Корабль, корсарская группа и Пути Азуриан" },
          drukhari:  { title: "Комморра",    label: "Комморра",    icon: "fa-skull",         sub: S.raceKey === "ynnari" ? "Наследие Комморры — Район и Фракция Иннари" : "Район Комморага, Кабал / Культ / Ковен и корсары" },
          harlequin: { title: "Маска",       label: "Маска",       icon: "fa-masks-theater", sub: S.raceKey === "ynnari" ? "Наследие Труппы — Маска и Роль Иннари" : "Роль в Труппе (Мириада Масок) и Маска Арлекинов" },
          exodite:   { title: "Девичий Мир", label: "Девичий Мир", icon: "fa-dragon",        sub: S.raceKey === "ynnari" ? "Наследие Девичьего Мира Иннари" : "Девичий Мир, Дух Мира и корсарская группа" }
        };
        const m = AEL_META[eff] || { title: "Происхождение", label: "Происхождение", icon: "fa-ghost", sub: "Происхождение Иннари" };
        return { ...STEPS[i], ...m };
      }
      if (walksPaths(S)) return { ...STEPS[i], title: "Пути", label: "Пути", icon: "fa-route", sub: "С каких Путей начинается жизнь" };
      if (this._noAlign()) {
        if (this._homeworldAllowed()) {
          return { ...STEPS[i], title: "Родной мир", label: "Родной мир", icon: "fa-globe", sub: "Вне Империума · Родной мир (26 миров)" };
        }
        return { ...STEPS[i], sub: "Вне войны Империума и Хаоса" };
      }
      if (this._homeworldAllowed()) {
        return { ...STEPS[i], sub: `${STEPS[i].sub} · Родной мир` };
      }
    }
    if (key === "aspirations") {
      const divOn = isDivinationsEnabled();
      if (isAeldariBranch(this.S.raceKey)) {
        const sub = this.S.aelAspirationsEnabled
          ? (divOn ? "Опциональные Стремления (Корбук) и Предсказание" : "Опциональные Стремления (нейтральные таблицы Корбука)")
          : (divOn ? "Опционально для Аэльдари · Предсказание d100" : "Опционально для Аэльдари (по решению ГМа)");
        return { ...STEPS[i], sub };
      }
      if (!this._aspirationsAllowed()) {
        return {
          ...STEPS[i],
          title: divOn ? "Предсказание" : "Стремления",
          sub: divOn ? "Предсказание d100 · Кустодии без Стремлений" : "Кустодии не выбирают Стремления"
        };
      }
      const sub = this.S.align === "loyalist"
        ? (divOn ? "Гордость, Мотивация, Слабость и Предсказание" : "Гордость, Мотивация Империума и Слабость")
        : (divOn ? "Гордость, Мотивация, Позор и Предсказание" : "Гордость, Мотивация и Позор");
      return { ...STEPS[i], sub };
    }
    return STEPS[i];
  }

  /** Liber Noctis: кровь VIII / культура VIII (Приёмные Сыны, гл. III). */
  _nlState() {
    const S = this.S;
    if (S.raceKey !== "astartes") return { blood: false, culture: false, cloaked: false };
    const blood = S.legion === NL_LEGION, culture = (S.cultLegion || S.legion) === NL_LEGION;
    return { blood, culture, cloaked: culture && !blood, any: blood || culture };
  }

  /** Сбросить Происхождение, если оно не подходит к крови/культуре; архетип Легиона — если стал недоступен. */
  _nlRevalidate() {
    const S = this.S, st = this._nlState(), o = nlOrigin(S.nlOrigin);
    if (!st.any || (o && o.cloaked !== st.cloaked)) S.nlOrigin = "";
    if (this.arch?.legion && !archAllowed(this.arch, S.legion, S.cultLegion)) S.archKey = "";
  }

  /** Расы вне выбора Империум/Ренегат/Хаос (Аэльдари кроме Полуэльдар, а также Сслиты). */
  _noAlign() { return isNoAlignRace(this.S.raceKey); }

  /** Доступен ли хоумрул «Родные миры (26 миров)» для текущей расы (все не-Аэльдари ветви). */
  _homeworldAllowed() {
    return isHomeworldsEnabled() && !isAeldariBranch(this.S.raceKey);
  }

  /** Выбранный Родной мир (при включённом хоумруле, независимо от автоприменения — для справки и Досье). */
  _homeworldSelected() {
    if (!this._homeworldAllowed() || !this.S.homeworld?.key) return EMPTY_HW_FX;
    return resolveHomeworldEffects(this.S.homeworld);
  }

  /** Активные эффекты Родного мира (только при включённом хоумруле и автоприменении). */
  _homeworldFx() {
    if (!this._homeworldAllowed() || !this.S.homeworld?.key || this.S.homeworld.autoApply === false) return EMPTY_HW_FX;
    return resolveHomeworldEffects(this.S.homeworld);
  }

  /** Лимит дружественных специализаций для «Исследовательской станции» (Int.b × 2, минимум 2). */
  _homeworldResearchInfo() {
    const S = this.S;
    const hasFinalInt = S.charMode === "pointbuy" || S.assign?.int != null;
    const estInt = hasFinalInt
      ? (Number(this._totals?.().int) || 20)
      : ((Number(this._base?.().int) || 25) + 11);
    const intBonus = Math.max(1, Math.floor(estInt / 10));
    const maxPicks = Math.max(2, intBonus * 2);
    return { estInt, intBonus, maxPicks, hasFinalInt };
  }

  /** Стартовый бюджет шагов Путей Азуриан с учётом стартового опыта (4 базовых + бонус за XP). */
  _pathStepBudget() { return startingPathStepsForXp(this.S.xpStart); }

  _archList() {
    const list = archetypesFor(this.S.raceKey, this.S.subKey);
    if (this._noAlign()) return list;
    // Лоялистские архетипы имеют стабильные ключи loyalXX (+ Скитарий для лоялиста-человека, стр. 14).
    // Брат-Рыцарь (loyal24) доступен только с культурой «Серые Рыцари» (GK, стр. 23).
    return list.filter(([key, a]) => {
      if (this.S.align === "loyalist") {
        if (!key.startsWith("loyal") && !(key === "skitarii" && this.S.raceKey === "human")) return false;
        if (key === "loyal24" && this.S.cultLegion !== "GK" && this.S.legion !== "GK") return false;
      } else {
        if (key.startsWith("loyal")) return false;
      }
      return this.S.raceKey !== "astartes" || archAllowed(a, this.S.legion, this.S.cultLegion);
    });
  }

  /** Лоялисту-человеку/Астартес/Кустодию нужна Добродетель (Книга Трона, гл. I). */
  _needsVirtue() { return this.S.align === "loyalist" && !this._noAlign() && !walksPaths(this.S); }
  _pastKey() { return this.S.raceKey === "ynnari" ? this.S.ynnariPast : this.S.raceKey === "harlequin" ? this.S.harlequinPast : ""; }

  // ── Состояние ────────────────────────────────────────────────────────────
  get race() { return RACES[this.S.raceKey]; }
  get arch() { return ARCHETYPES[this.S.archKey] || null; }
  get navigatorHouse() { return this.S.subKey === "navigator" ? navigatorHouseByKey(this.S.navigatorHouse) : null; }
  get resolved() {
    const S = this.S;
    return this.sheet._resolveCreation({ raceKey: S.raceKey, subraceKey: S.subKey, archKey: S.archKey, ynnariPast: S.ynnariPast, harlequinPast: S.harlequinPast });
  }

  /** Что не готово на этапе (пусто — можно дальше). */
  _blocker(step) {
    const S = this.S, key = STEPS[step]?.key;
    const bundle = this._aeldariBundle();
    if (key === "origin") {
      if (S.raceKey === "ynnari" && !S.ynnariPast) return "Выберите прошлое Иннари";
      if (S.raceKey === "harlequin" && !S.harlequinPast) return "Выберите прошлое Арлекина";
      if (S.subKey === "navigator" && !this.navigatorHouse) return "Выберите Дом Навигатора";
      if (this.navigatorHouse?.mutationChoices && !this.navigatorHouse.mutationChoices.includes(S.navigatorMutation))
        return "Выберите стартовую мутацию Дома";
      if (S.raceKey === "splice") {
        const missing = [];
        if (!S.spliceUnnatural || !SPLICE_UNNATURAL_STATS.includes(S.spliceUnnatural)) missing.push("Unnatural S/T/Ag/Per (2)");
        if (!S.spliceBase?.sensory || SPLICE_ADAPTATION_BY_KEY[S.spliceBase.sensory]?.group !== "sensory") missing.push("Сенсорную адаптацию");
        if (!S.spliceBase?.defensive || SPLICE_ADAPTATION_BY_KEY[S.spliceBase.defensive]?.group !== "defensive") missing.push("Защитную адаптацию");
        if (!S.spliceBase?.offensive || SPLICE_ADAPTATION_BY_KEY[S.spliceBase.offensive]?.group !== "offensive") missing.push("Атакующую адаптацию");
        if (missing.length) return `Сплайс: выберите ${missing.join(", ")}`;
      }
      if (S.subKey === "eldanar" || bundle.subChoiceSpecs.length) {
        const missSub = firstMissingChoice(bundle.subChoiceSpecs, S.subCharPicks);
        if (missSub) return `${missSub.source || "Субраса"}: выберите ${missSub.label}`;
      }
    }
    if (key === "align") {
      const pathBudget = this._pathStepBudget();
      if (walksPaths(S) && pathStepsUsed(S.paths) > pathBudget) {
        return `Превышен стартовый бюджет Путей (${pathStepsUsed(S.paths)}/${pathBudget} шагов)`;
      }
      if (isAeldariBranch(S.raceKey)) {
        const eff = effectiveAeldariBranch(S.raceKey, S.ynnariPast);
        if (eff === "harlequin" && !HARLEQUIN_ROLE_MASKS.some(m => m.id === S.harlequinRoleMask)) {
          return "Выберите Маску роли в Труппе (Свет, Сумерки или Ночь)";
        }
        const missOrig = firstMissingChoice(bundle.choiceSpecs, S.aelOriginPicks, S.solarFlareBrother);
        if (missOrig) {
          return missOrig.kind === "preset"
            ? `${missOrig.source || "Происхождение"}: выберите ${missOrig.label}`
            : `${missOrig.source || "Происхождение"}: выберите ${missOrig.label}`;
        }
      }
      // Добродетель необязательна: продвижения по умолчанию покупаются по Склонностям (Книга Трона, гл. I).
      if (this._loyalOriginAllowed() && S.raceKey !== "astartes" && originByKey(S.loyOrigin)?.pickTwo
        && ((S.loyPick || []).filter(Boolean).length < 2 || S.loyPick[0] === S.loyPick[1])) {
        return "Происхождение «Имперский Мир»: выберите две разные характеристики";
      }
      // Родной мир (26 миров): дискретные под-выборы (schola/forge/cardinal/penal) проверяем,
      // а свободный текст customSpec и бросок Порчи corRoll никогда не блокируют создание.
      const hwHardUn = (this._homeworldFx().unresolved || []).filter(u => u.field !== "customSpec");
      if (hwHardUn.length) {
        return `Родной мир «${this._homeworldFx().entry?.name || ""}»: ${hwHardUn[0].reason}`;
      }
    }
    if (key === "arch") {
      if (this._archList().length && !S.archKey) return "Выберите архетип";
      if (bundle.archChoiceSpecs.length) {
        const missArch = firstMissingChoice(bundle.archChoiceSpecs, S.archCharPicks);
        if (missArch) return `${this.arch?.name || "Архетип"}: выберите ${missArch.label}`;
      }
    }
    if (key === "training" && this._trainingPlan) {
      const wild = [...this._trainingPlan.skillPlan.choices, ...this._trainingPlan.talentPlan.choices].filter(c => c.type === "wild");
      const required = wild.reduce((sum, c) => sum + c.count, 0);
      const chosen = wild.reduce((sum, c) => {
        const source = this._trainingPlan.skillPlan.choices.includes(c) ? S.skillChoices : S.talentChoices;
        const index = source === S.skillChoices ? this._trainingPlan.skillPlan.choices.indexOf(c) : this._trainingPlan.talentPlan.choices.indexOf(c);
        return sum + (source[index] || []).filter(v => String(v).trim()).length;
      }, 0);
      if (chosen < required) return `Заполните свободные специализации (${chosen}/${required})`;
    }
    if (key === "faith" && this._faithEligible()) {
      if (!S.faith) return "Выберите традицию Имперской Веры";
      if (imperialFaithByKey(S.faith)?.patron && !S.patronSaint.trim()) return "Укажите святого покровителя";
      const count = this._prayerCount();
      if (S.prayers.length !== count) return `Выберите известные Молитвы (${S.prayers.length}/${count})`;
      if (this._startingMiracle() && !S.miracle) return "Выберите стартовое Чудо Веры";
    }
    if (key === "aspirations") {
      if (isAeldariBranch(S.raceKey) && !S.aelAspirationsEnabled) return "";
      const aspUn = this._aspirationFx?.().unresolved || [];
      if (aspUn.length) return `Стремление «${aspUn[0].name}»: ${aspUn[0].reason}`;
      const divUn = this._divinationFx?.().unresolved || [];
      if (divUn.length) return `Предсказание: ${divUn[0].reason}`;
    }
    if (key === "chars") {
      if (S.charMode === "pointbuy") {
        const left = this._pointBuyLeft?.() ?? 0;
        if (left < 0) return `Превышен бюджет Сборки (${this._pointBuySpent?.()}/${this._pointBuyBudget?.()})`;
        if (left > 0) return `Распределите очки Сборки (осталось ${left})`;
      } else if (this._assignedCount() < CH.length) {
        return `Разложите все значения (${this._assignedCount()}/9)`;
      }
      if (S.raceKey === "halfEldar" && S.subKey !== "grayman") {
        const mode = S.halfEldarUnnaturalMode === "one4" ? "one4" : "two2";
        const st0 = S.halfEldarUnnaturalStats?.[0] || "";
        const st1 = S.halfEldarUnnaturalStats?.[1] || "";
        if (mode === "one4" && !CH.includes(st0)) return "Полуэльдар: выберите характеристику для Unnatural (+4)";
        if (mode === "two2" && (!CH.includes(st0) || !CH.includes(st1) || st0 === st1)) {
          return "Полуэльдар: выберите 2 разные характеристики для Unnatural (+2)";
        }
      }
    }
    if (key === "aptitudes" && (S.aptitudes?.length || 0) < APT_MAX) return `Выберите склонности (${S.aptitudes?.length || 0}/${APT_MAX})`;
    if (key === "gear" && this._gpSpent() > this._gpBudget()) return `Очки Снаряжения превышены (${this._gpSpent()}/${this._gpBudget()})`;
    return "";
  }

  _summary(step) {
    const S = this.S, r = this.race, key = STEPS[step]?.key;
    if (key === "origin") {
      const spliceSum = S.raceKey === "splice" ? computeSpliceSummary(S.spliceBase, S.spliceExtras) : null;
      const spliceNote = spliceSum ? `Адаптаций: ${spliceSum.baseKeys.length + spliceSum.extraCount} · FL ${spliceSum.fastLearnerRating}%` : "";
      return [r?.label, S.subKey && (SUBRACES[S.subKey] || S.subKey), this.navigatorHouse?.name, spliceNote, (S.ynnariPast || S.harlequinPast) && RACES[S.ynnariPast || S.harlequinPast]?.label].filter(Boolean).join(" · ");
    }
    if (key === "align") {
      if (isAeldariBranch(S.raceKey)) {
        const b = this._aeldariBundle();
        const eff = effectiveAeldariBranch(S.raceKey, S.ynnariPast);
        if (eff === "azuriane") {
          const parts = [
            b.worldObj?.label?.replace(/^Мир-Корабль\s+/, ""),
            b.bandObj?.label,
            walksPaths(S) && S.paths.length ? `Пути: ${S.paths.length}` : ""
          ].filter(Boolean);
          return parts.join(" · ") || "Мир и Пути";
        }
        if (eff === "drukhari") {
          return [b.districtObj?.label, b.factionObj?.label, b.bandObj?.label].filter(Boolean).join(" · ") || "Район не выбран";
        }
        if (eff === "harlequin") {
          return [b.roleMaskObj?.name, b.masqueObj?.label, b.bandObj?.label].filter(Boolean).join(" · ") || "Маска не выбрана";
        }
        if (eff === "exodite") {
          return [S.exoditeWorldName?.trim() || b.exoditeWorldObj?.label, b.bandObj?.label].filter(Boolean).join(" · ") || "Девичий Мир";
        }
      }
      const hwName = this._homeworldSelected().entry?.name || "";
      return walksPaths(S) ? (S.paths.map(p => AZURIANE_PATHS[p.key]?.label.replace(/^Путь\s+/, "")).join(", ") || "Пути не выбраны")
        : this._noAlign() ? (hwName ? `Мир: ${hwName}` : "Вне Империума")
        : [ALIGNS.find(a => a.key === S.align)?.name, this._needsVirtue() && loyalVirtueByKey(S.virtue)?.label, hwName && `Мир: ${hwName}`].filter(Boolean).join(" · ");
    }
    if (key === "arch") return this.arch?.name || (this._archList().length ? "" : "Без архетипа");
    if (key === "training" && this._trainingPlan) {
      const { skillPlan, talentPlan } = this._trainingPlan;
      const freeN = this._freeTalentPicksFlat?.().length || 0;
      const bonusSkN = this._isAzurianeSkills?.() ? (S.racialBonusSkills || []).filter(v => String(v || "").trim()).length : 0;
      return `Навыки: ${skillPlan.fixed.length + skillPlan.choices.length + bonusSkN} · таланты: ${talentPlan.fixed.length + talentPlan.choices.length + freeN}`;
    }
    if (key === "faith") return this._faithEligible() ? (imperialFaithByKey(S.faith)?.name || "Традиция не выбрана") : "Без традиции Культа";
    if (key === "aspirations") {
      const div = this._divinationSelected?.().entry;
      if (isAeldariBranch(S.raceKey) && !S.aelAspirationsEnabled) return div ? `Предск.: ${div.name}` : "Пропущено (опционально)";
      if (!this._aspirationsAllowed()) return div ? div.name : "Не выбираются";
      const list = this._aspirationSelectedList?.() || [];
      const parts = [
        list.length ? list.map(x => x.entry.name).join(" · ") : "",
        div ? `Предск.: ${div.name}` : ""
      ].filter(Boolean);
      return parts.join(" | ") || "Необязательно";
    }
    if (key === "chars") {
      if (S.charMode === "pointbuy") {
        const left = this._pointBuyLeft?.() ?? 0;
        return left === 0 ? `Сборка · Σ ${CH.reduce((s, k) => s + this._totals()[k], 0)}` : `Сборка · осталось ${left}`;
      }
      return this._assignedCount() === 9 ? `Σ ${CH.reduce((s, k) => s + this._totals()[k], 0)}` : `${this._assignedCount()}/9`;
    }
    if (key === "aptitudes") return `${S.aptitudes?.length || 0}/${APT_MAX} (+ Общее)`;
    if (key === "gear") {
      const fixed = this._gearPlan?.resolved?.length || 0;
      const free = Object.values(S.gearRefs).reduce((sum, refs) => sum + refs.length, 0);
      return `${fixed + free + S.gp.length} позиций · Очки Снаряжения ${this._gpSpent()}/${this._gpBudget()}`;
    }
    return "";
  }

  /** Индексы этапов STEPS, которые актуальны для текущего персонажа (ненужные вкладки скрыты). */
  _visibleSteps() {
    const vis = [];
    for (let i = 0; i < STEPS.length; i++) {
      const k = STEPS[i].key;
      if (k === "faith" && !this._faithEligible()) continue;
      if (k === "align" && !isAeldariBranch(this.S.raceKey) && this._noAlign() && !walksPaths(this.S) && !this._homeworldAllowed()) continue;
      if (k === "arch" && !this._archList().length && this.S.raceKey !== "astartes") continue;
      vis.push(i);
    }
    return vis;
  }

  _stepDir(delta) {
    const vis = this._visibleSteps();
    const pos = vis.indexOf(this.S.step);
    if (pos < 0) return vis[0] ?? 0;
    return vis[Math.max(0, Math.min(vis.length - 1, pos + delta))] ?? this.S.step;
  }

  _firstBlocked() {
    for (const i of this._visibleSteps().slice(0, -1)) if (this._blocker(i)) return i;
    return -1;
  }

  _dossierStepTitle(i) { return this._stepMeta(i).title; }

  /** Сбросить архетип, если после смены расы/субрасы он недоступен. */
  _dropUnavailableArch() {
    if (!this._archList().some(([k]) => k === this.S.archKey)) { this.S.archKey = ""; this.S.archGroup = ""; }
  }

  _go(i) {
    const vis = this._visibleSteps();
    if (!vis.includes(i)) {
      i = i >= this.S.step ? (vis.find(v => v >= i) ?? vis[vis.length - 1]) : ([...vis].reverse().find(v => v <= i) ?? vis[0]);
    }
    i = Math.max(0, Math.min(STEPS.length - 1, i));
    if (i > this.S.step) {
      for (const j of vis) {
        if (j < this.S.step) continue;
        if (j >= i) break;
        if (this._blocker(j)) { i = j; break; }
      }
    }
    // Мгновенный отклик на клик: тело этапа гаснет, пока готовится следующий.
    if (i !== this.S.step) this.element?.querySelector(".cg-root")?.classList.add("cg-busy");
    this.S.step = i; this.render();
  }

  /** Правая закреплённая панель живой телеметрии субъекта и шифра Таро. */
  _telemetryPanel() {
    const S = this.S, { race, arch, sub, past } = this.resolved;
    const bundle = this._aeldariBundle();
    const base = this._base(), tot = this._totals(), assigned = this._assignedCount();
    const raceTraitsCount = S.raceKey === "splice"
      ? spliceResolvedTraits(race?.traits || [], { base: S.spliceBase, extras: S.spliceExtras, unnatural: S.spliceUnnatural }).length
      : filterRemovedTraits(race?.traits || [], sub).length;
    const hwFx = this._homeworldFx();
    const traitsCount = raceTraitsCount + (past?.traits?.length || 0) + (sub?.traits?.length || 0) + (arch?.trait ? 1 : 0) + (arch?.extraTraits?.length || 0) + (bundle?.originTraits?.length || 0) + (hwFx?.traits?.length || 0);
    const skillCount = this._trainingPlan
      ? this._trainingPlan.skillPlan.fixed.length + this._trainingPlan.skillPlan.choices.length
      : [race?.skills, past?.skills, sub?.skills, arch?.skills].filter(Boolean).join(",").split(",").filter(x => x.trim()).length;
    const gpBudget = this._gpBudget(), gpSpent = this._gpSpent(), gpLeft = gpBudget - gpSpent;
    const inf = this._infValue();
    const AEL_PILL = { azuriane: "Азуриане", drukhari: "Комморра", ynnari: "Иннари", harlequin: "Труппа Цегораха", exodite: "Девичий Мир" };
    const alignName = isAeldariBranch(S.raceKey)
      ? (AEL_PILL[S.raceKey] || "Аэльдари")
      : (this._noAlign() ? "Вне Империума" : (ALIGNS.find(a => a.key === S.align)?.name || "Лоялист"));
    const tarot = S.tarot;
    const pastKey = this._pastKey();
    const scan = resolveHitScan({
      system: {
        race: S.raceKey,
        subrace: S.subKey,
        alignment: S.align,
        patronGod: this.actor?.system?.patronGod || "undivided",
        bodyType: this.actor?.system?.bodyType || "male",
        geneSeed: {
          legion: S.legion,
          chapter: S.chapter,
          cultureLegion: S.cultLegion,
          cultureChapter: S.cultChapter
        },
        archetype: arch?.name || "",
        isPsyker: Boolean(arch?.isPsyker || S.subKey === "grayman" || (S.raceKey === "halfEldar" && S.subKey !== "grayman" && S.halfEldarPsyker && S.halfEldarPsyker !== "none") || S.ynnariRevenant || S.psyAwakening || ["azuriane", "exodite"].includes(S.raceKey) || ["azuriane", "exodite"].includes(pastKey) || S.psyPicks?.length),
        isTechpriest: Boolean(arch?.race === "mechanicus" || S.techPicks?.length)
      }
    }, { uid: `cg-${this.actor?.id || "draft"}`, previewMode: true, compact: true });
    const statsHtml = CH.map(k => {
      const isSet = S.charMode === "pointbuy" || S.assign[k] != null;
      const val = isSet ? tot[k] : (base[k] || 0);
      return `<div class="cgt-st ${isSet ? "is-set" : ""}" data-tooltip="${esc(CHARACTERISTICS[k].label)}: ${val} (бонус ${Math.floor(val / 10)})">
        <span>${CHARACTERISTICS[k].abbr}</span><b>${val || "—"}</b><em>+${Math.floor(val / 10)}</em></div>`;
    }).join("");
    return `
      <div class="cgt-head"><span>ТЕЛЕМЕТРИЯ СУБЪЕКТА</span><i class="cgt-dot"></i></div>
      <div class="cgt-id">
        <b>${esc(S.name || "Без имени")}</b>
        <small>${esc([race?.label, arch?.name].filter(Boolean).join(" · ") || "Ожидание сборки")}</small>
        <span class="cgt-align-pill">${esc(alignName)}</span>
      </div>
      <div class="cgt-scan" data-tooltip="Живой голографический био-скан: ${esc(scan.label)}">
        <img class="cgt-scan-wire" src="${foundry.utils.getRoute(scan.src)}" alt="${esc(scan.label)}" loading="lazy"/>
        <span class="cgt-scan-code">${esc(scan.code)}</span>
      </div>
      <div class="cgt-sec">
        <div class="cgt-k"><span>ХАРАКТЕРИСТИКИ</span><em>${assigned}/9</em></div>
        <div class="cgt-grid">${statsHtml}</div>
      </div>
      <div class="cgt-sec cgt-metrics">
        <div><span>Навыки</span><b>${skillCount}</b></div>
        <div><span>Черты</span><b>${traitsCount}</b></div>
        <div><span>Склонности</span><b>${(S.aptitudes || []).length}/${APT_MAX}</b></div>
        <div><span>Влияние</span><b>${inf ?? "—"}</b></div>
        <div class="${gpLeft < 0 ? "is-bad" : ""}"><span>Очки Снар.</span><b>${gpLeft}/${gpBudget}</b></div>
        <div><span>Раны</span><b>${esc(arch?.wounds || "—")}</b></div>
      </div>
      <div class="cgt-sec cgt-tarot-wrap">
        <div class="cgt-k"><span>ТАРО ИМПЕРАТОРА</span><em>${tarot ? tarot.code : "ШИФР"}</em></div>
        <button type="button" class="cg-raw cgt-tarot-card ${tarot ? "is-decoded" : ""}" data-act="tarot-flip" data-tooltip="${tarot ? "Нажмите для повторной дешифровки Таро и броска Влияния (1d5)" : "Перевернуть карту Имперского Таро и расшифровать знамение судьбы"}">
          <span class="cgt-tarot-inner">
            <span class="cgt-tarot-back">
              <img src="${sysPath("cogitator/tarot-back.webp")}" alt="" loading="lazy"/>
              <span class="cgt-tarot-cta">ДЕШИФРОВАТЬ</span>
            </span>
            <span class="cgt-tarot-front">
              <img class="cgt-tarot-cipher" src="${sysPath("cogitator/tarot-cipher.svg")}" alt="" aria-hidden="true"/>
              <span class="cgt-tf-num">${tarot?.num || "I"}</span>
              <b>${esc(tarot?.name || "Аркан Судьбы")}</b>
              <p>${esc(tarot?.omen || "")}</p>
              <small>Влияние +${S.infBonus} · клик = переброс</small>
            </span>
          </span>
        </button>
      </div>`;
  }
}
