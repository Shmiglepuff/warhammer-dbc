// module/apps/chargen/randomizer.mjs
// Генератор случайного персонажа для мастера создания («Случайный персонаж»).

import { GROUP_SKILL_SPECIALTIES, groupSkillKeyOf } from "../../constants/skills.mjs";
import { RACES, RACE_GROUPS } from "../../constants/races.mjs";
import { LEGIONS } from "../../constants/legions.mjs";
import { AZURIANE_PATHS } from "../../constants/aeldari-paths.mjs";
import { IMPERIAL_FAITH_TRADITIONS, LOYAL_VIRTUES } from "../../constants/imperial-faith.mjs";
import { ASPIRATIONS, aspirationTablesFor } from "../../constants/aspirations.mjs";
import { divinationByRoll } from "../../constants/divinations.mjs";
import { HOMEWORLDS } from "../../constants/homeworlds.mjs";
import { isDivinationsEnabled, isHomeworldsEnabled } from "../../helpers/houserules.mjs";
import {
  SPLICE_ADAPTATIONS, SPLICE_BASE_GROUPS, SPLICE_UNNATURAL_STATS
} from "../../constants/splice-adaptations.mjs";
import {
  isAeldariBranch, effectiveAeldariBranch, EXODITE_MAIDEN_WORLDS
} from "../../constants/aeldari-chargen.mjs";
import { AELDARI_WORLDS } from "../../constants/aeldari-origins.mjs";
import { DRUKHARI_DISTRICTS, DRUKHARI_KABALS, DRUKHARI_WYCH_CULTS } from "../../constants/drukhari-factions.mjs";
import { HARLEQUIN_MASQUES, HARLEQUIN_ROLE_MASKS } from "../../constants/harlequin-masques.mjs";
import { NECRON_DYNASTIES } from "../../constants/necrons/core.mjs";
import { isNecronRace, NECRON_ECHOES_OF_FLESH, NECRON_CRYPTEK_DISCIPLINES, NECRON_BENIGN_QUIRKS } from "../../constants/necrons/chargen.mjs";
import {
  CH, STEPS, walksPaths, POINT_BUY_MIN, parseFateRollTable, evaluateFateRoll, requiredPathKeys
} from "./constants.mjs";
import { EMPTY_HOMEWORLD_STATE, FLAT_SKILL_EN, autoFillChoiceSpecs } from "./choice-helpers.mjs";

export class CharGenRandomizerMixin {
  /** Случайный персонаж: раса, мировоззрение, архетип, раскладка и комплект — всё можно поправить. */
  async _randomize() {
    const S = this.S, rnd = (list) => list[Math.floor((CONFIG.Dice.randomUniform?.() ?? Math.random()) * list.length)];
    const group = RACE_GROUPS.find(g => g.races.includes(S.raceKey)) || RACE_GROUPS[0];
    S.group = group.label;
    S.raceKey = rnd(group.races.filter(k => RACES[k])); S.subKey = ""; S.ynnariPast = ""; S.harlequinPast = "";
    const minRaceXp = Number(RACES[S.raceKey]?.minStartXp) || 0;
    if (minRaceXp > 0 && (Number(S.xpStart) || 0) < minRaceXp) S.xpStart = minRaceXp;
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
    S.gearUpgrades = []; S.gearUpgradePool = ""; S.scopedGp = {}; S.scopedGpPool = "";
    S.wrackTraitUpgrade = ""; S.tarot = null; S.archSearch = "";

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
    if (isNecronRace(S.raceKey)) {
      S.align = "";
      S.aelAspirationsEnabled = false;
      S.necronDynasty = rnd(NECRON_DYNASTIES).id;
      S.necronSubrace = "standard";
      S.necronEcho = rnd(NECRON_ECHOES_OF_FLESH).id;
      S.necronPrinciple = "";
      S.necronQuirk = rnd(NECRON_BENIGN_QUIRKS).id;
      S.necronDiscipline = rnd(NECRON_CRYPTEK_DISCIPLINES).id;
    }
    if (isAeldariBranch(S.raceKey)) {
      S.align = "";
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
    if (!this._noAlign()) {
      const alignPool = S.raceKey === "naga" ? ["renegade", "heretic"] : ["loyalist", "renegade", "heretic"];
      const aligns = [...alignPool].sort(() => (CONFIG.Dice.randomUniform?.() ?? Math.random()) - 0.5);
      S.align = aligns.find(a => { S.align = a; return this._archList().length; }) || alignPool[0];
    }
    if (this._needsVirtue()) S.virtue = rnd(LOYAL_VIRTUES).key;
    const archs = this._archList(); S.archKey = archs.length ? rnd(archs)[0] : ""; S.archGroup = "";
    S.archCorRollVal = 0; S.archCorRollDice = [];
    if (walksPaths(S)) {
      const pKeys = Object.keys(AZURIANE_PATHS);
      const reqPaths = requiredPathKeys(this.arch).filter(k => AZURIANE_PATHS[k]);
      const p1 = reqPaths.length ? rnd(reqPaths) : (pKeys.length ? rnd(pKeys) : "");
      const restKeys = pKeys.filter(k => k !== p1);
      if (p1 && restKeys.length) {
        const p2 = rnd(restKeys);
        S.paths = [{ key: p1, grade: "next" }, { key: p2, grade: "next" }];
        S.activePathKey = p2;
      } else if (p1) {
        S.paths = [{ key: p1, grade: "next" }];
        S.activePathKey = p1;
      }
    }
    if (S.archKey === "drOutcast" && effectiveAeldariBranch(S.raceKey, S.ynnariPast) === "drukhari") {
      S.drukhariFaction = "";
    }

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
        talent: d?.fx?.talentChoice?.length ? rnd(d.fx.talentChoice) : "",
        customSpec: d?.fx?.customTalent ? "Еретики" : ""
      };
    } else {
      S.divination = { id: "", roll: 0, up: "", down: "", talent: "", customSpec: "", autoApply: true };
    }

    if (isHomeworldsEnabled() && !isAeldariBranch(S.raceKey) && !isNecronRace(S.raceKey)) {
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
    S.gp = []; S.infArch = null; S.infArchRolls = [];

    await this._prepareTraining();
    const plan = this._trainingPlan;
    if (plan) {
      plan.skillPlan.choices.forEach((c, i) => {
        if (c.type !== "wild") return;
        const gk = groupSkillKeyOf(c.base), pool = gk ? [...GROUP_SKILL_SPECIALTIES[gk]] : [];
        S.skillChoices[i] = Array.from({ length: c.count }, () => pool.length ? pool.splice(Math.floor(Math.random() * pool.length), 1)[0] : "");
      });
      const fallbackSpecsFor = (base) => {
        const b = String(base || "").toLowerCase();
        if (/exotic\s+weapon|экзотич/i.test(b)) return ["Игольное", "Паутинное", "Гравитонное", "Волкитное"];
        if (/hatred|enemy|ненавист|враг/i.test(b)) return ["Еретики", "Ксеносы", "Псайкеры", "Мутанты"];
        if (/peer|good\s+reputation|связи|хорошая\s+репутация/i.test(b)) return ["Имперский Флот", "Адептус Механикум", "Администратум", "Инквизиция"];
        if (/resistance|сопротивляемост/i.test(b)) return ["Холод", "Жар", "Яды", "Страх"];
        return ["Имперский Флот", "Адептус Механикум", "Еретики"];
      };
      S.talentOrSpecs = {};
      plan.talentPlan.choices.forEach((c, i) => {
        if (c.type === "wild") {
          const pool = c.opts?.length ? c.opts : fallbackSpecsFor(c.base);
          S.talentChoices[i] = Array.from({ length: c.count }, (_, k) => pool[k % pool.length]);
        } else if (c.type === "or" && c.wildOptions) {
          const wMeta = c.wildOptions[S.talentChoices[i]];
          if (wMeta) {
            const pool = wMeta.opts?.length ? wMeta.opts : fallbackSpecsFor(wMeta.base);
            S.talentOrSpecs[i] = Array.from({ length: wMeta.count }, (_, k) => pool[k % pool.length]);
          }
        }
      });
    }
    if (this._isAzurianeSkills?.()) {
      const pool = Object.values(FLAT_SKILL_EN);
      const shuffled = [...pool].sort(() => (CONFIG.Dice.randomUniform?.() ?? Math.random()) - 0.5);
      S.racialBonusSkills = [shuffled[0] || "Awareness", shuffled[1] || "Acrobatics"];
    }
    if (this._faithEligible()) {
      if (this._hasFaithTradition?.() !== false) {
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
      }
      if (this._startingMiracle?.()) {
        const mirOpts = await this._faithMiracleOptions?.() || [];
        if (mirOpts.length) S.miracle = rnd(mirOpts).id;
      }
    }
    this._autoAptitudes();
    if (S.subKey === "eldanar") {
      S.eldanarFriendlyChars = [...CH].sort(() => Math.random() - 0.5).slice(0, 3);
      S.eldanarFriendlySkills = ["dodge", "parry", "awareness", "stealth", "acrobatics", "psyniscience", "medicae", "deceive", "charm", "intimidate"]
        .sort(() => Math.random() - 0.5).slice(0, 6);
    } else {
      S.eldanarFriendlyChars = [];
      S.eldanarFriendlySkills = [];
    }
    const first = this._firstBlocked();
    S.step = first >= 0 ? first : STEPS.length - 1;
    ui.notifications.info(`Случайный персонаж: ${[this.race?.label, this.arch?.name].filter(Boolean).join(" · ")}. Проверьте этапы — всё можно поменять.`);
    return this.render();
  }
}
