// module/apps/chargen/step-gear-dossier.mjs
// Этапы VIII–IX мастера создания: Снаряжение (стартовый комплект, Очки Снаряжения, Влияние) и итоговое Досье.

import { RACES, SUBRACES, SUBRACE_DATA } from "../../constants/races.mjs";
import { CHARACTERISTICS, APTITUDES } from "../../constants/characteristics.mjs";
import { SKILLS_DEF, GROUP_SKILLS_DEF } from "../../constants/skills.mjs";
import { classifyImplant } from "../../constants/body-map.mjs";
import { godOwner } from "../../loyalists/throne.mjs";
import { getLegion } from "../../constants/legions.mjs";
import { AZURIANE_PATHS, PATH_GRADES } from "../../constants/aeldari-paths.mjs";
import { isAeldariBranch, effectiveAeldariBranch, getSolarFlareBrother } from "../../constants/aeldari-chargen.mjs";
import { ruTalentEntry, ruGearString } from "../../sheets/character/shared.mjs";
import { describeTalentEntry } from "../../sheets/character/talent-describe.mjs";
import { imperialFaithByKey, loyalVirtueByKey } from "../../constants/imperial-faith.mjs";
import { NAVIGATOR_MUTATION_BY_KEY } from "../../constants/navigator-houses.mjs";
import {
  SPLICE_ADAPTATION_BY_KEY, SPLICE_UNNATURAL_META, computeSpliceSummary, spliceResolvedTraits
} from "../../constants/splice-adaptations.mjs";
import { packDocs } from "../../helpers/pack-cache.mjs";
import {
  creationGearDocAllowed, effectiveGearRarity,
  GEAR_MOD_EXCHANGE_COUNT, GEAR_MOD_EXCHANGE_MAX_RARITY, GEAR_MOD_EXCHANGE_PACKS,
  isExchangeableStartingGear, sanitizeGearExchanges, totalGearExchangedCount
} from "../../sheets/character/creation.mjs";
import { gearNameRu } from "../../constants/gear-localization.mjs";
import { aspirationDesc } from "../../constants/aspirations.mjs";
import { isDivinationsEnabled } from "../../helpers/houserules.mjs";
import { fastLearnerPctFromCreation, applyFastLearnerXp } from "../../constants/fast-learner.mjs";
import { esc } from "../../helpers/html.mjs";
import { isStockSystemIcon, resolveSheetItemIcon, resolveUniqueWeaponSlot } from "../../helpers/hud-icons.mjs";
import { resolveActorItemSkin, resolveAutoItemSkin, resolveFolderHintSkin } from "../../constants/item-skins.mjs";
import {
  GP_KINDS, GP_QUALITY, gearPointCost, CH, ROMAN, APT_MAX, ALIGNS, walksPaths,
  truebornBonusGp, truebornUpgradeSlots, WRACK_UPGRADE_GP_COST, WRACK_TRAIT_UPGRADES,
  SEER_PATH_KEYS, SEER_RECORD_TIERS
} from "./constants.mjs";
import { filterRemovedTraits } from "../../sheets/character/creation/race-legion.mjs";
import { qualityMix, gearDescriptionHTML, capFirst, radarSVG } from "./visuals.mjs";
import { talentTooltipText, renderTraitChipHtml } from "./tooltips.mjs";

const PAIRED_IMPLANT_KINDS = new Set(["eye", "arm", "leg"]);
const NON_MODDABLE_GEAR_RE = /\b(?:grenade|bomb|ammo|clip|medkit|vox|micro-?bead|stimm|drug|narcotic|spirit\s+stone|soul\s+stone|rebreather|auspex|data-?slate|robe|coat|uniform|tome|book|grimoire|scroll|record|charm|talisman|incense|lho|rations|kit|pack|tool|poison|venom|mine)s?\b|гранат|бомб|боеприп|магазин|медкит|вокс|микробус|стимм|препарат|наркот|камень\s+душ|респиратор|ауспекс|планшет|роба|плащ|униформ|книг|гримуар|свиток|запис|амулет|талисман|благовон|лхо|па[её]к|набор|рюкзак|инструм|токсин|(?:^|[^а-яё])(?:том|яд|мин[аы])(?=$|[^а-яё])/i;
const MODDABLE_GEAR_RE = /\b(?:armou?r|plate|carapace|flak|mesh|synskin|rifle|gun|pistol|blade|sword|axe|knife|spear|staff|hammer|mace|claw|cannon|bolter|flamer|melta|plasma|las|stub|auto|shuriken|splinter|implant|bionic|cybernetic|shield)\b|брон|доспех|панцир|флак|сетк|синскин|винтовк|ружь|пистолет|клин|меч|топор|нож|копь|посох|молот|булав|когт|пушк|болтер|огнем[её]т|мельт|плазм|лаз|стаб|авто|сюрикен|осколоч|имплант|бионик|кибер|щит/i;

export class CharGenGearDossierMixin {
  // ── VIII. Снаряжение ─────────────────────────────────────────────────────
  _gearTalentNames() {
    const tPlan = this._trainingPlan;
    const tPicks = this._trainingPicks?.() || {};
    const free = this._freeTalentPicksFlat?.() || [];
    const actorTals = (this.actor?.items || []).filter(i => i.type === "talent").map(i => i.name);
    return [
      ...(tPlan?.talentPlan?.fixed || []),
      ...(tPicks.talentPicks || []),
      ...free,
      ...actorTals
    ].filter(Boolean);
  }
  _creationGearCtx() {
    const S = this.S;
    const { race, past, sub, arch } = this.resolved;
    const bundle = this._aeldariBundle?.();
    return {
      race, past, sub, arch,
      raceKey: S.raceKey, subKey: S.subKey, archKey: S.archKey, align: S.align,
      ynnariPast: S.ynnariPast, harlequinPast: S.harlequinPast, harlequinMasque: S.harlequinMasque,
      extraOriginGear: bundle?.extraOriginGear || [],
      aeldariOrigin: {
        worldId: S.aelWorld || "",
        bandId: S.aelBand || "",
        districtId: S.drukhariDistrict || "",
        factionId: S.drukhariFaction || "",
        harlequinMasque: S.harlequinMasque || ""
      },
      isAstartes: S.raceKey === "astartes",
      legion: S.legion || "",
      chapter: S.chapter || "",
      cultLegion: S.cultLegion || "",
      cultChapter: S.cultChapter || "",
      god: S.god || "",
      hasFaith: Boolean(S.faith && this._faithEligible?.()),
      talents: this._gearTalentNames()
    };
  }
  _draftItemSkin() {
    const S = this.S;
    if (!S?.raceKey) return "";
    return resolveActorItemSkin({
      type: "character",
      system: {
        race: S.raceKey,
        subrace: S.subKey || "",
        alignment: S.align || "loyalist",
        patronGod: S.god || "",
        geneSeed: { legion: S.legion || "", cultureLegion: S.cultLegion || "" },
        archetype: this.arch?.name || ""
      }
    });
  }
  _resolveGearIcon(doc) {
    const folderHint = String(doc?.folder?.name || "");
    const draftSkin = this._draftItemSkin();
    const docType = String(doc?.type || "").toLowerCase();
    const useDraftSkin = draftSkin && draftSkin !== "loyalist"
      && (docType === "weapon" || docType === "armor" || docType === "forcefield")
      && !resolveUniqueWeaponSlot(doc)
      && !resolveAutoItemSkin(doc)
      && !resolveFolderHintSkin(folderHint);
    return resolveSheetItemIcon(doc, useDraftSkin ? { folderHint, skin: draftSkin } : { folderHint });
  }
  _cartItemImg(entry) {
    const raw = String(entry?.img || "").trim();
    if (raw && !isStockSystemIcon(raw)) return raw;
    const pk = String(entry?.ref || "").split("|")[0];
    const typeByPack = {
      weapons: "weapon", armor: "armor", shields: "forcefield",
      "weapon-mods": "weaponMod", "armor-mods": "armorMod", "armour-systems": "armorMod",
      ammunition: "ammo", chemistry: "drug", implants: "implant", tools: "tool", gear: "gear"
    };
    const type = typeByPack[pk] || "gear";
    const synth = { name: entry?.name || "", type, img: raw };
    const draftSkin = this._draftItemSkin();
    const useDraftSkin = draftSkin && draftSkin !== "loyalist"
      && (type === "weapon" || type === "armor" || type === "forcefield")
      && !resolveUniqueWeaponSlot(synth)
      && !resolveAutoItemSkin(synth);
    return resolveSheetItemIcon(synth, useDraftSkin ? { skin: draftSkin } : {});
  }
  _gearSignature() {
    const S = this.S;
    const hasAW = this._gearTalentNames().some(t => /ancient\s+warrior|древний\s+воин/i.test(String(t)));
    const pathsKey = (S.paths || []).map(p => p?.key).filter(Boolean).join(",");
    return JSON.stringify([S.raceKey, S.subKey, S.align, S.god, S.faith, S.legion, S.chapter, S.cultLegion, S.cultChapter, S.ynnariPast, S.harlequinPast, S.harlequinMasque, S.aelWorld, S.aelBand, S.drukhariDistrict, S.drukhariFaction, S.archKey, pathsKey, hasAW]);
  }
  _invalidateGear() {
    this._preserveGearOnFirstPrepare = false;
    this._gearSignatureValue = "";
    this._gearPlan = null;
    this.S.gearPicks = [];
    this.S.gearRefs = {};
    this.S.gearExchanges = {};
    this._invalidateTraining();
  }
  async _prepareGear() {
    const S = this.S, signature = this._gearSignature();
    if (this._preserveGearOnFirstPrepare) {
      this._preserveGearOnFirstPrepare = false;
      this._gearSignatureValue = signature;
      this._gearOptionCache = new Map();
    } else if (signature !== this._gearSignatureValue) {
      this._gearSignatureValue = signature;
      S.gearPicks = []; S.gearRefs = {}; S.gearExchanges = {};
      this._gearOptionCache = new Map();
    }
    this._gearOptionCache ||= new Map();
    const base = this._creationGearCtx();
    let plan = this.sheet._buildCreationGearPlan({ ...base, picks: S.gearPicks });
    const picks = plan.choiceDefs.map((options, i) => options.includes(S.gearPicks[i]) ? S.gearPicks[i] : options[0]);
    if (picks.some((value, i) => value !== S.gearPicks[i])) {
      S.gearPicks = picks;
      plan = this.sheet._buildCreationGearPlan({ ...base, picks });
    }
    this._gearPlan = plan;
    S.gearExchanges = sanitizeGearExchanges(S.gearExchanges, plan);
    this._gearOptions = new Map();
    for (const req of plan.requests) {
      const key = `${signature}|${req.index}|${req.label}|${req.kind}|${req.qty}`;
      if (!this._gearOptionCache.has(key)) {
        this._gearOptionCache.set(key, await this.sheet._creationGearOptions(req, base));
      }
      const options = this._gearOptionCache.get(key);
      this._gearOptions.set(req.index, options);
      const allowed = new Set(options.map(option => option.value));
      const exN = Number(S.gearExchanges[req.index]) || 0;
      const effQty = Math.max(0, req.qty - exN);
      S.gearRefs[req.index] = (S.gearRefs[req.index] || []).filter(ref => allowed.has(ref)).slice(0, effQty);
    }
    for (const key of Object.keys(S.gearRefs)) {
      if (!plan.requests.some(req => String(req.index) === key)) delete S.gearRefs[key];
    }
    await this._gpPrepare();
    await this._prepareUpgrades();
    await this._prepareScopedGp();
  }
  _gearDetailOption(ref = this.S.gearDetail) {
    if (!ref) return null;
    for (const options of this._gearOptions?.values?.() || []) {
      const option = options.find(item => item.value === ref);
      if (option) return option;
    }
    return null;
  }
  _gearDetailPanel(option) {
    if (!option) return `<section class="cg-gear-description empty" data-gear-description><i class="fa-solid fa-circle-info"></i><p>Наведите курсор на предмет, чтобы прочитать его правила.</p></section>`;
    return `<section class="cg-gear-description" data-gear-description>
      <header><img src="${esc(option.img || "icons/svg/item-bag.svg")}" alt=""/><div><small>ОПИСАНИЕ ПРЕДМЕТА</small><h4>${esc(option.name)}</h4></div></header>
      <div class="cg-gear-description-body">${gearDescriptionHTML(option.description)}</div></section>`;
  }
  _showGearDetail(ref) {
    const option = this._gearDetailOption(ref);
    if (!option) return;
    this.S.gearDetail = ref;
    const host = this.element.querySelector("[data-gear-description]");
    if (host) {
      const template = document.createElement("template");
      template.innerHTML = this._gearDetailPanel(option).trim();
      host.replaceWith(template.content.firstElementChild);
    }
    for (const card of this.element.querySelectorAll(".cg-gear-option[data-gear-detail]"))
      card.classList.toggle("detail", card.dataset.gearDetail === ref);
  }

  // ── Влияние и Очки Снаряжения ───────────────────────────────────────────
  /** Стартовое Inf: бросок архетипа (Пути Аэльдари, с best-of-N для субрас) или база расы + 1d5 + происхождение + отказ от Бессмертия + Стремления. */
  _infValue() {
    const S = this.S;
    const aspInf = this._aspirationFx?.().inf || 0;
    const hwInf = Number(this._homeworldFx?.()?.infBonus) || 0;
    const bundle = this._aeldariBundle?.();
    const originInf = Number(bundle?.infBonus) || 0;
    const dropImmInf = (S.raceKey === "drukhari" && !S.subKey && S.drukhariDropImmortality) ? (Number(S.infDropRoll) || 0) : 0;
    const baseStartXp = Math.max(0, Number(S.xpStart) || 0);
    const flPctInf = fastLearnerPctFromCreation({
      raceKey: S.raceKey, race: this.race, past: this.resolved?.past, sub: this.resolved?.sub,
      spliceAdaptations: S.raceKey === "splice" ? { base: S.spliceBase, extras: S.spliceExtras } : null
    });
    const xpEff = Math.max(applyFastLearnerXp(baseStartXp, flPctInf).total, Number(this.actor.system.experience?.total) || 0);
    const loyalInfCap = S.align === "loyalist" && !this._noAlign()
      ? (xpEff >= 20000 ? 65 : 60)
      : Infinity;
    if (this.arch?.infRoll) {
      if (S.infArch == null) return null;
      const subInf = Number(SUBRACE_DATA[S.subKey]?.charMods?.inf) || 0;
      return Math.min(loyalInfCap, Math.max(0, Number(S.infArch) + subInf + originInf + dropImmInf + aspInf + hwInf));
    }
    return Math.min(loyalInfCap, Math.max(0, (Number(this._base().inf) || 0) + (Number(S.infBonus) || 0) + originInf + dropImmInf + aspInf + hwInf));
  }
  async _ensureInf() {
    const S = this.S;
    if (this.arch?.infRoll && S.infArch == null) {
      const bestOf = Math.max(1, Number(SUBRACE_DATA[S.subKey]?.infBestOf) || 1);
      const rolls = [];
      for (let i = 0; i < bestOf; i++) {
        const r = await new Roll(this.arch.infRoll).evaluate();
        rolls.push(r.total);
      }
      S.infArchRolls = rolls;
      S.infArch = Math.max(...rolls);
    }
    if (S.raceKey === "drukhari" && !S.subKey && S.drukhariDropImmortality && !(S.infDropRoll > 0)) {
      const r = await new Roll("3d5").evaluate();
      S.infDropRoll = r.total;
    }
  }
  _gpBudget() {
    const v = this._infValue();
    const base = v == null ? 0 : Math.floor(v / 10);
    const raceBonus = Number(RACES[this.S.raceKey]?.gpBonus) || 0;
    const subBonus = Number(SUBRACE_DATA[this.S.subKey]?.gpBonus) || 0;
    const originGp = Number(this._aeldariBundle?.()?.gpBonus) || 0;
    const aspGp = this._aspirationFx?.().gpMod || 0;
    return Math.max(0, base + raceBonus + subBonus + originGp + aspGp);
  }
  _gpSpent() {
    const wrackCost = (this.S.subKey === "wrack" && this.S.wrackTraitUpgrade) ? WRACK_UPGRADE_GP_COST : 0;
    return gearPointCost(this.S.gp) + wrackCost;
  }
  async _queryPackOptions(kind, { maxRarity = 4, reqExtras = {} } = {}, ctx = this._creationGearCtx()) {
    const reqKind = kind === "implants" ? "implant"
      : kind === "armor" ? "armor"
      : kind === "shields" ? "forcefield"
      : kind === "weapon-mods" ? "weaponMod"
      : (kind === "armor-mods" || kind === "armour-systems") ? "armorMod"
      : "gear";
    const docs = await packDocs(`warhammer-dbc.${kind}`);
    const opts = [];
    for (const doc of docs) {
      if (!creationGearDocAllowed(doc, { kind: reqKind, rarity: maxRarity, ...reqExtras }, ctx)) continue;
      const eff = effectiveGearRarity(doc, ctx);
      if (eff.rarity > maxRarity) continue;
      const name = gearNameRu(doc.name);
      const implantLimit = kind === "implants"
        ? (PAIRED_IMPLANT_KINDS.has(classifyImplant(doc?.name, doc?.system?.installed)?.kind) ? 2 : 1)
        : 0;
      opts.push({ value: `${kind}|${doc.id}`, name, img: this._resolveGearIcon(doc), rarity: eff.rarity, shift: eff.shift, reason: eff.reason, implantLimit, search: `${doc.name} ${name}`.toLocaleLowerCase("ru") });
    }
    opts.sort((a, b) => a.rarity - b.rarity || a.name.localeCompare(b.name, "ru"));
    return opts;
  }
  _implantRefCounts() {
    const counts = new Map();
    const bump = (ref) => {
      if (!String(ref || "").startsWith("implants|")) return;
      counts.set(ref, (counts.get(ref) || 0) + 1);
    };
    for (const c of this.S.gp || []) bump(c?.ref);
    for (const arr of Object.values(this.S.scopedGp || {})) {
      if (Array.isArray(arr)) for (const c of arr) bump(c?.ref);
    }
    for (const refs of Object.values(this.S.gearRefs || {})) {
      if (Array.isArray(refs)) for (const r of refs) bump(r);
    }
    return counts;
  }
  async _gpPrepare() {
    await this._ensureInf();
    this._gpCache ||= new Map();
    const ctx = this._creationGearCtx();
    const kind = this.S.gpKind, sig = `${kind}|${this._gearSignature()}`;
    if (!this._gpCache.has(sig)) {
      this._gpCache.set(sig, await this._queryPackOptions(kind, { maxRarity: 4 }, ctx));
    }
    this._gpOptions = this._gpCache.get(sig);
    // Перепроверяем и пересчитываем редкость в корзине S.gp при смене фракции/расы/архетипа/подтипа.
    if (Array.isArray(this.S.gp) && this.S.gp.length && this._gpCartSig !== this._gearSignature()) {
      const packsNeeded = [...new Set(this.S.gp.map(p => String(p?.ref || "").split("|")[0]).filter(p => p && p !== "seerRecord"))];
      const byKind = new Map();
      for (const pk of packsNeeded) {
        const pkSig = `${pk}|${this._gearSignature()}`;
        if (!this._gpCache.has(pkSig)) {
          this._gpCache.set(pkSig, await this._queryPackOptions(pk, { maxRarity: 4 }, ctx));
        }
        byKind.set(pk, new Map((this._gpCache.get(pkSig) || []).map(o => [o.value, o])));
      }
      this.S.gp = this.S.gp.filter(item => {
        const pk = String(item?.ref || "").split("|")[0];
        if (!pk || pk === "seerRecord") return true;
        const opt = byKind.get(pk)?.get(item.ref);
        if (!opt) return false;
        item.rarity = opt.rarity;
        return true;
      });
      this._gpCartSig = this._gearSignature();
    }
  }
  _upgradePools() {
    const S = this.S, bundle = this._aeldariBundle?.(), pools = [];
    const exCount = totalGearExchangedCount(S.gearExchanges);
    if (exCount > 0) {
      const modCap = exCount * GEAR_MOD_EXCHANGE_COUNT;
      pools.push({
        id: "gear_exchange",
        maxSlots: modCap,
        maxRarity: GEAR_MOD_EXCHANGE_MAX_RARITY,
        kinds: [...GEAR_MOD_EXCHANGE_PACKS],
        label: `Обмен снаряжения (${exCount} шт. → ${modCap} мод. ≤ R${GEAR_MOD_EXCHANGE_MAX_RARITY})`
      });
    }
    const tbSlots = truebornUpgradeSlots(S.subKey);
    if (tbSlots > 0) {
      pools.push({ id: "trueborn", maxSlots: tbSlots, maxRarity: 2, kinds: ["weapon-mods", "armor-mods"], label: "Истиннорождённый (6 модификаций ≤ R2)" });
    }
    if (S.archKey === "aelEshairr") {
      const hasLasgun = !this._gearPlan?.resolved?.length
        || this._gearPlan.resolved.some((r, idx) => !S.gearExchanges?.[idx] && /eldar\s+lasgun|эльдарский\s+лазган/i.test(String(r)));
      if (hasLasgun) {
        pools.push({ id: "ranger_lasgun", maxSlots: 2, maxRarity: 2, kinds: ["weapon-mods"], targetHint: "Eldar Lasgun (Best.Q)", label: "Эшайрр (2 мода для Эльдарского лазгана ≤ R2)" });
      }
    }
    if (bundle?.factionObj?.id === "kab_otsechennyh") {
      pools.push({ id: "kab_otsechennyh", maxSlots: 3, maxRarity: 2, kinds: ["weapon-mods", "armor-mods"], targetHint: "Имплант левой руки (Best.Q)", label: "Кабал Отсечённых (3 мода импланта ≤ R2)" });
    }
    return pools;
  }
  _startingGearTargets(pool) {
    if (pool?.targetHint) return [pool.targetHint];
    const plan = this._gearPlan;
    const exMap = this.S.gearExchanges || {};
    const reqIdx = new Set((plan?.requests || []).map(r => r.index));
    const isLikelyModdable = (text) => {
      const s = String(text || "").trim();
      if (!s) return false;
      if (MODDABLE_GEAR_RE.test(s)) return true;
      return !NON_MODDABLE_GEAR_RE.test(s);
    };
    const fixed = (plan?.resolved || []).filter((txt, i) => !reqIdx.has(i) && !(Number(exMap[i]) > 0) && isLikelyModdable(txt));
    const moddableReqKinds = new Set(["melee", "ranged", "armor", "implant", "forcefield"]);
    const chosen = (plan?.requests || [])
      .filter(r => moddableReqKinds.has(r.kind))
      .flatMap(r =>
        (this.S.gearRefs[r.index] || []).map(ref => (this._gearOptions?.get(r.index) || []).find(o => o.value === ref)?.name).filter(Boolean)
      );
    const gpTargets = [
      ...(this.S.gp || []),
      ...Object.values(this.S.scopedGp || {}).flat()
    ]
      .filter(c => {
        const pk = String(c?.ref || "").split("|")[0];
        return pk === "weapons" || pk === "armor" || pk === "implants" || pk === "shields";
      })
      .map(c => c.name);
    const out = [...new Set([...fixed, ...chosen, ...gpTargets].map(s => String(s || "").trim()).filter(Boolean))];
    out.push("__none__");
    return out;
  }
  _upgradeTargetLabel(t) {
    if (!t || t === "__none__") return "Без установки (в инвентарь)";
    return capFirst(ruGearString(t));
  }
  _upgradesOverspent() {
    const pools = this._upgradePools();
    const byId = new Map(pools.map(p => [p.id, p]));
    const counts = new Map();
    for (const u of this.S.gearUpgrades || []) {
      const p = byId.get(u?.poolId);
      if (!p) continue;
      counts.set(p.id, (counts.get(p.id) || 0) + 1);
      if (counts.get(p.id) > p.maxSlots) return `${p.label}: превышен лимит (${counts.get(p.id)}/${p.maxSlots})`;
    }
    return "";
  }
  async _prepareUpgrades() {
    const S = this.S, pools = this._upgradePools();
    const validIds = new Set(pools.map(p => p.id));
    const poolById = new Map(pools.map(p => [p.id, p]));
    S.gearUpgrades = (S.gearUpgrades || []).filter(u => validIds.has(u?.poolId)).map(u => {
      const p = poolById.get(u.poolId);
      const validTargets = this._startingGearTargets(p);
      if (u.target && u.target !== "__none__" && !validTargets.includes(u.target)) {
        return { ...u, target: validTargets[0] || "__none__" };
      }
      return u;
    });
    if (!pools.length) { this._upgOptions = []; return; }
    if (!validIds.has(S.gearUpgradePool)) S.gearUpgradePool = pools[0].id;
    const pool = pools.find(p => p.id === S.gearUpgradePool) || pools[0];
    if (!pool.kinds.includes(S.gearUpgradeKind)) S.gearUpgradeKind = pool.kinds[0];
    const targets = this._startingGearTargets(pool);
    if (!S.gearUpgradeTarget || !targets.includes(S.gearUpgradeTarget)) S.gearUpgradeTarget = targets[0];
    this._upgCache ||= new Map();
    const sig = `${pool.id}|${S.gearUpgradeKind}|${this._gearSignature()}`;
    if (!this._upgCache.has(sig)) {
      this._upgCache.set(sig, await this._queryPackOptions(S.gearUpgradeKind, {
        maxRarity: pool.maxRarity,
        reqExtras: { allowEldarModsForDrukhari: true }
      }, this._creationGearCtx()));
    }
    this._upgOptions = this._upgCache.get(sig);
  }
  _upgradesSection() {
    const S = this.S, pools = this._upgradePools();
    if (!pools.length) return "";
    const pool = pools.find(p => p.id === S.gearUpgradePool) || pools[0];
    const targets = this._startingGearTargets(pool);
    const chosen = (S.gearUpgrades || []).map((u, idx) => ({ ...u, idx })).filter(u => u.poolId === pool.id);
    const over = chosen.length > pool.maxSlots;
    const poolTabs = pools.length > 1
      ? `<div class="cg-gp-tabs">${pools.map(p => `<button type="button" class="cg-gp-tab ${p.id === pool.id ? "on" : ""}" data-upg-pool="${p.id}">${esc(p.label)}</button>`).join("")}</div>`
      : "";
    const kindMeta = {
      "weapon-mods": ["Мод. оружия", "fa-crosshairs"],
      "armor-mods": ["Мод. брони", "fa-shield"],
      "armour-systems": ["Системы брони", "fa-microchip"]
    };
    const kindTabs = pool.kinds.map(k => `<button type="button" class="cg-gp-tab ${k === S.gearUpgradeKind ? "on" : ""}" data-upg-kind="${k}"><i class="fa-solid ${kindMeta[k]?.[1] || "fa-wrench"}"></i>${kindMeta[k]?.[0] || k}</button>`).join("");
    const q = (S.gearUpgradeSearch || "").trim().toLocaleLowerCase("ru");
    const opts = (this._upgOptions || []).filter(o => !q || o.search.includes(q));
    const list = opts.slice(0, 120).map(o => `<button type="button" class="cg-gp-opt" data-upg-add="${esc(o.value)}" ${chosen.length >= pool.maxSlots ? "disabled" : ""}>
      <img src="${esc(o.img || "icons/svg/item-bag.svg")}" alt="" loading="lazy"/><span>${esc(o.name)}</span><em class="r${Math.max(0, o.rarity)}">R ${o.rarity}</em><i class="fa-solid fa-plus"></i></button>`).join("");
    const cart = chosen.map(u => `<li><img src="${esc(this._cartItemImg(u))}" alt=""/><span><b>${esc(u.name)}</b><small>${u.target && u.target !== "__none__" ? `Для: ${esc(this._upgradeTargetLabel(u.target))}` : "В инвентарь"} · R ${u.rarity}</small></span><span></span><button type="button" class="cg-raw cg-gp-del" data-upg-del="${u.idx}" data-tooltip="Убрать"><i class="fa-solid fa-xmark"></i></button></li>`).join("");
    const titleText = pool.id === "gear_exchange"
      ? "Обмен снаряжения на модификации (корбук, стр. 23)"
      : "Бесплатные улучшения стартового снаряжения";
    return `<section class="cg-sec cg-gp ${over ? "over" : ""}"><h4><i class="fa-solid fa-wrench"></i>${titleText}
        <span class="cg-gp-meter"><b>${chosen.length}</b> / ${pool.maxSlots}</span></h4>
      ${poolTabs}
      <div class="cg-upg-target-row"><span>Цель установки:</span><select data-upg-target>${targets.map(t => `<option value="${esc(t)}" ${S.gearUpgradeTarget === t ? "selected" : ""}>${esc(this._upgradeTargetLabel(t))}</option>`).join("")}</select></div>
      <div class="cg-gp-grid"><div class="cg-gp-shop"><div class="cg-gp-tabs">${kindTabs}</div>
        <label class="cg-gear-search"><i class="fa-solid fa-magnifying-glass"></i><input type="search" data-upg-search value="${esc(S.gearUpgradeSearch || "")}" placeholder="Поиск модификации до R${pool.maxRarity}…" autocomplete="off"/></label>
        <div class="cg-gp-list">${list || `<div class="cg-empty"><i class="fa-solid fa-lock"></i>Нет подходящих модификаций до R${pool.maxRarity}.</div>`}</div></div>
        <div class="cg-gp-cart"><h5>Выбрано <em>${chosen.length} / ${pool.maxSlots}</em></h5>${cart ? `<ul>${cart}</ul>` : `<p class="cg-hint">Выберите модификацию слева (до R${pool.maxRarity}) — она установится на выбранный предмет или ляжет в инвентарь.</p>`}
          ${over ? `<p class="cg-gp-warn"><i class="fa-solid fa-triangle-exclamation"></i>Превышен лимит на ${chosen.length - pool.maxSlots}: уберите лишние модификации.</p>` : ""}</div></div></section>`;
  }
  _scopedGpPools() {
    const S = this.S, bundle = this._aeldariBundle?.();
    const pools = [...(bundle?.scopedGpPools || []).map(p => ({ ...p }))];
    const hasSeerPath = walksPaths(S) && (S.paths || []).some(p => SEER_PATH_KEYS.has(p?.key));
    if (hasSeerPath) {
      pools.push({ id: "seer_records", gp: 2, scope: "Записи Психических Сил (×3 копии)", filter: "seerRecords", label: "Путь Видящих (+2 ОС: Записи Психических Сил)" });
    }
    return pools;
  }
  _scopedGpOverspent() {
    for (const p of this._scopedGpPools()) {
      const items = this.S.scopedGp?.[p.id] || [];
      const spent = gearPointCost(items);
      if (spent > p.gp) return `${p.label}: превышен бюджет (${spent}/${p.gp} ОС)`;
    }
    return "";
  }
  _scopedKindsForPool(pool) {
    if (pool?.filter === "drukhariStims") return [["chemistry", "Химия и стимуляторы", "fa-flask"]];
    if (pool?.filter === "drukhariCombat") return GP_KINDS.filter(([k]) => ["weapons", "armor", "weapon-mods", "armor-mods"].includes(k));
    return GP_KINDS;
  }
  async _prepareScopedGp() {
    const S = this.S, pools = this._scopedGpPools();
    S.scopedGp ||= {};
    const validIds = new Set(pools.map(p => p.id));
    for (const k of Object.keys(S.scopedGp)) {
      if (!validIds.has(k)) delete S.scopedGp[k];
    }
    if (!pools.length) { this._sgpOptions = []; return; }
    if (!validIds.has(S.scopedGpPool)) S.scopedGpPool = pools[0].id;
    const pool = pools.find(p => p.id === S.scopedGpPool) || pools[0];
    if (pool.filter === "seerRecords") { this._sgpOptions = []; return; }
    const kinds = this._scopedKindsForPool(pool);
    if (!kinds.some(([k]) => k === S.scopedGpKind)) S.scopedGpKind = kinds[0][0];
    this._sgpCache ||= new Map();
    const sig = `${pool.id}|${S.scopedGpKind}|${this._gearSignature()}`;
    if (!this._sgpCache.has(sig)) {
      this._sgpCache.set(sig, await this._queryPackOptions(S.scopedGpKind, {
        maxRarity: pool.maxRarity ?? 4,
        reqExtras: { scopedFilter: pool.filter }
      }, this._creationGearCtx()));
    }
    this._sgpOptions = this._sgpCache.get(sig);
    if (this._sgpCartSig !== this._gearSignature()) {
      const ctx = this._creationGearCtx();
      for (const p of pools) {
        if (p.filter === "seerRecords") continue;
        const arr = S.scopedGp[p.id];
        if (!Array.isArray(arr) || !arr.length) continue;
        const packsNeeded = [...new Set(arr.map(x => String(x?.ref || "").split("|")[0]).filter(Boolean))];
        const byKind = new Map();
        for (const pk of packsNeeded) {
          const pkSig = `${p.id}|${pk}|${this._gearSignature()}`;
          if (!this._sgpCache.has(pkSig)) {
            this._sgpCache.set(pkSig, await this._queryPackOptions(pk, {
              maxRarity: p.maxRarity ?? 4,
              reqExtras: { scopedFilter: p.filter }
            }, ctx));
          }
          byKind.set(pk, new Map((this._sgpCache.get(pkSig) || []).map(o => [o.value, o])));
        }
        S.scopedGp[p.id] = arr.filter(item => {
          const pk = String(item?.ref || "").split("|")[0];
          const opt = byKind.get(pk)?.get(item.ref);
          if (!opt) return false;
          item.rarity = opt.rarity;
          return true;
        });
      }
      this._sgpCartSig = this._gearSignature();
    }
  }
  _scopedGpSection() {
    const S = this.S, pools = this._scopedGpPools();
    if (!pools.length) return "";
    const pool = pools.find(p => p.id === S.scopedGpPool) || pools[0];
    const items = S.scopedGp?.[pool.id] || [];
    const spent = gearPointCost(items), over = spent > pool.gp;
    const poolTabs = pools.length > 1
      ? `<div class="cg-gp-tabs">${pools.map(p => `<button type="button" class="cg-gp-tab ${p.id === pool.id ? "on" : ""}" data-sgp-pool="${p.id}">${esc(p.label)}</button>`).join("")}</div>`
      : "";
    const cart = items.map((c, i) => {
      const noQual = pool.filter === "seerRecords" || String(c?.ref || "").startsWith("ammunition|");
      return `<li><img src="${esc(this._cartItemImg(c))}" alt=""/><span><b>${esc(c.name)}</b><small>R ${c.rarity}</small></span>
      ${noQual ? "<span></span>" : `<select data-sgp-q="${i}">${Object.entries(GP_QUALITY).map(([k, l]) => `<option value="${k}" ${c.quality === k ? "selected" : ""}>${l}</option>`).join("")}</select>`}
      <button type="button" class="cg-raw cg-gp-del" data-sgp-del="${i}" data-tooltip="Убрать"><i class="fa-solid fa-xmark"></i></button></li>`;
    }).join("");
    let shopHtml = "";
    if (pool.filter === "seerRecords") {
      shopHtml = `<div class="cg-sgp-records">${SEER_RECORD_TIERS.map(t => `<button type="button" class="cg-gp-opt" data-sgp-add="seerRecord|${t.key}"><i class="fa-solid fa-scroll"></i><span>${esc(t.name)}<small>${esc(t.label)}</small></span><em class="r${t.rarity}">R ${t.rarity}</em><i class="fa-solid fa-plus"></i></button>`).join("")}</div>`;
    } else {
      const impCounts = this._implantRefCounts();
      const kinds = this._scopedKindsForPool(pool);
      const kindTabs = kinds.map(([k, l, i]) => `<button type="button" class="cg-gp-tab ${k === S.scopedGpKind ? "on" : ""}" data-sgp-kind="${k}"><i class="fa-solid ${i}"></i>${l}</button>`).join("");
      const q = (S.scopedGpSearch || "").trim().toLocaleLowerCase("ru");
      const opts = (this._sgpOptions || []).filter(o => !q || o.search.includes(q));
      const list = opts.slice(0, 120).map(o => {
        const atImpLimit = o.implantLimit > 0 && (impCounts.get(o.value) || 0) >= o.implantLimit;
        return `<button type="button" class="cg-gp-opt ${atImpLimit ? "is-disabled" : ""}" data-sgp-add="${esc(o.value)}"${atImpLimit ? ` disabled data-tooltip="Лимит этого импланта (${o.implantLimit} шт.) уже достигнут"` : ""}>
        <img src="${esc(o.img || "icons/svg/item-bag.svg")}" alt="" loading="lazy"/><span>${esc(o.name)}</span><em class="r${Math.max(0, o.rarity)}">${atImpLimit ? "Лимит" : `R ${o.rarity}`}</em><i class="fa-solid ${atImpLimit ? "fa-check" : "fa-plus"}"></i></button>`;
      }).join("");
      shopHtml = `<div class="cg-gp-tabs">${kindTabs}</div>
        <label class="cg-gear-search"><i class="fa-solid fa-magnifying-glass"></i><input type="search" data-sgp-search value="${esc(S.scopedGpSearch || "")}" placeholder="Поиск в целевом пуле…" autocomplete="off"/></label>
        <div class="cg-gp-list">${list || `<div class="cg-empty"><i class="fa-solid fa-lock"></i>Нет подходящих предметов для этого пула.</div>`}</div>`;
    }
    return `<section class="cg-sec cg-gp ${over ? "over" : ""}"><h4><i class="fa-solid fa-bullseye"></i>${esc(pool.label)}
        <span class="cg-gp-meter"><b>${spent}</b> / ${pool.gp}</span></h4>
      ${poolTabs}
      <div class="cg-gp-grid"><div class="cg-gp-shop">${shopHtml}</div>
        <div class="cg-gp-cart"><h5>Взято по целевому пулу <em>${items.length}</em></h5>${cart ? `<ul>${cart}</ul>` : `<p class="cg-hint">Тратится только на: ${esc(pool.scope)}.</p>`}
          ${over ? `<p class="cg-gp-warn"><i class="fa-solid fa-triangle-exclamation"></i>Превышено на ${spent - pool.gp}.</p>` : ""}</div></div></section>`;
  }
  _wrackUpgradeSection() {
    if (this.S.subKey !== "wrack") return "";
    const cur = this.S.wrackTraitUpgrade || "";
    const cards = WRACK_TRAIT_UPGRADES.map(u => `<button type="button" class="cg-wrack-opt ${cur === u.id ? "on" : ""}" data-wrack-upg="${u.id}">
      <b>${esc(u.label)}</b><small>${esc(u.desc)}</small></button>`).join("");
    return `<div class="cg-wrack-box"><h5><i class="fa-solid fa-biohazard"></i>Улучшение черты Тела Развалины (${WRACK_UPGRADE_GP_COST} ОС) ${cur ? "· выбрано" : "· опционально"}</h5>
      <div class="cg-wrack-grid">${cards}</div></div>`;
  }
  _gpSection() {
    const S = this.S, budget = this._gpBudget(), spent = this._gpSpent(), inf = this._infValue(), over = spent > budget;
    const aspFx = this._aspirationFx?.() || {};
    const bundle = this._aeldariBundle?.();
    const aspInf = aspFx.inf || 0, aspGp = aspFx.gpMod || 0, extraR4 = aspFx.extraGearR4 || 0;
    const hwInf = Number(this._homeworldFx?.()?.infBonus) || 0;
    const originInf = Number(bundle?.infBonus) || 0;
    const subInf = this.arch?.infRoll ? (Number(SUBRACE_DATA[S.subKey]?.charMods?.inf) || 0) : 0;
    const dropImmInf = (S.raceKey === "drukhari" && !S.subKey && S.drukhariDropImmortality) ? (Number(S.infDropRoll) || 0) : 0;
    const bestOf = Math.max(1, Number(SUBRACE_DATA[S.subKey]?.infBestOf) || 1);
    const bestOfPart = this.arch?.infRoll && bestOf > 1
      ? ` · лучший из ${bestOf}${Array.isArray(S.infArchRolls) && S.infArchRolls.length > 1 ? ` [${S.infArchRolls.join(", ")}]` : ""}`
      : "";
    const infParts = [
      this.arch?.infRoll
        ? `бросок архетипа ${this.arch.infRoll}${bestOfPart}`
        : `база расы ${Number(this._base().inf) || 0} + 1d5 (${S.infBonus})`,
      subInf ? `+ ${subInf} субраса` : "",
      originInf ? `+ ${originInf} происх.` : "",
      hwInf ? `+ ${hwInf} Родной мир` : "",
      dropImmInf ? `+ ${dropImmInf} отказ от Бессмертия (3d5)` : "",
      aspInf ? `${aspInf > 0 ? "+" : "−"} ${Math.abs(aspInf)} Стремления` : ""
    ].filter(Boolean);
    const infNote = esc(infParts.join(" "));
    const raceGp = Number(RACES[S.raceKey]?.gpBonus) || 0;
    const subGp = Number(SUBRACE_DATA[S.subKey]?.gpBonus) || 0;
    const tbSlots = truebornUpgradeSlots(S.subKey);
    const wrackCost = (S.subKey === "wrack" && S.wrackTraitUpgrade) ? WRACK_UPGRADE_GP_COST : 0;
    const originGp = Number(bundle?.gpBonus) || 0;
    const gpParts = [
      raceGp ? `раса +${raceGp}` : "",
      subGp ? `субраса +${subGp}` : "",
      originGp ? `происхождение +${originGp}` : "",
      aspGp ? `Стремления ${aspGp > 0 ? "+" : "−"}${Math.abs(aspGp)}` : ""
    ].filter(Boolean);
    const gpModNote = gpParts.length ? ` (вкл. ${esc(gpParts.join(", "))} ОС)` : "";
    const tabs = GP_KINDS.map(([k, l, i]) => `<button type="button" class="cg-gp-tab ${k === S.gpKind ? "on" : ""}" data-gp-kind="${k}"><i class="fa-solid ${i}"></i>${l}</button>`).join("");
    const q = S.gpSearch.trim().toLocaleLowerCase("ru");
    // Без поиска — первые 120 (847 кнопок оружия тормозили этап); поиск идёт по всему списку.
    const CAP = 120, all = (this._gpOptions || []).filter(o => !q || o.search.includes(q));
    const shown = S.gpAll || q ? all : all.slice(0, CAP);
    const more = all.length - shown.length;
    const impCounts = this._implantRefCounts();
    const list = shown.map(o => {
      const atImpLimit = o.implantLimit > 0 && (impCounts.get(o.value) || 0) >= o.implantLimit;
      const tip = atImpLimit ? `Лимит этого импланта (${o.implantLimit} шт.) уже достигнут` : (o.reason || "");
      return `<button type="button" class="cg-gp-opt ${atImpLimit ? "is-disabled" : ""}" data-gp-add="${esc(o.value)}"${atImpLimit ? " disabled" : ""}${tip ? ` data-tooltip="${esc(tip)}"` : ""}>
        <img src="${esc(o.img || "icons/svg/item-bag.svg")}" alt="" loading="lazy"/><span>${esc(o.name)}</span><em class="r${Math.max(0, o.rarity)}">${atImpLimit ? "Лимит" : `R ${o.rarity}`}</em><i class="fa-solid ${atImpLimit ? "fa-check" : "fa-plus"}"></i></button>`;
    }).join("");
    const cart = S.gp.map((c, i) => {
      const isAmmo = String(c?.ref || "").startsWith("ammunition|");
      return `<li><img src="${esc(this._cartItemImg(c))}" alt=""/><span><b>${esc(c.name)}</b><small>R ${c.rarity}</small></span>
        ${isAmmo ? "<span></span>" : `<select data-gp-q="${i}">${Object.entries(GP_QUALITY).map(([k, l]) => `<option value="${k}" ${c.quality === k ? "selected" : ""}>${l}</option>`).join("")}</select>`}
        <button type="button" class="cg-raw cg-gp-del" data-gp-del="${i}" data-tooltip="Убрать"><i class="fa-solid fa-xmark"></i></button></li>`;
    }).join("");
    return `<section class="cg-sec cg-gp ${over ? "over" : ""}"><h4><i class="fa-solid fa-coins"></i>Очки Снаряжения <small>корбук, стр. 23 · Бонус Влияния (Inf.b)</small>
        <span class="cg-gp-meter"><b>${spent}</b> / ${budget}</span></h4>
      <div class="cg-gp-head"><span>Влияние <b>${inf ?? "—"}</b> <small>(${infNote})</small> → ОС <b>${budget}</b><small>${gpModNote}</small></span>
        <span class="cg-gp-prices">1 очко: 50 шт. R≤−1 · 10 шт. R0 · 3 шт. R1 · 1 шт. R2 · R3 — 2 · R4 — 5. Качество: +1 трём R≤1 или +2 одному R≤1 — 1; +1 предмету R2–4 — 1.</span></div>
      ${S.subKey === "primaris" ? `<div class="cg-boon ok"><h5><i class="fa-solid fa-shield-halved"></i>Примарис: снаряжение и редкость Legion (P)</h5><p>Любая стартовая броня заменена на Mk X Primaris. На старте игры редкость любого оружия со свойством <b>Legion (P)</b> снижена на 1 (не складывается с талантом <i>«Древний Воин»</i>).</p></div>` : ""}
      ${tbSlots ? `<div class="cg-boon ok"><h5><i class="fa-solid fa-crown"></i>Истиннорождённый (+${subGp} ОС и ${tbSlots} модов ≤ R2)</h5><p>Субраса даёт +${subGp} общих ОС и до ${tbSlots} бесплатных модификаций стартового снаряжения редкостью не выше R2 в блоке улучшений.</p></div>` : ""}
      ${this._wrackUpgradeSection()}
      ${extraR4 ? `<div class="cg-boon ok cg-gp-wealth"><h5><i class="fa-solid fa-gem"></i>Стремление «Богатство»</h5><p>+${extraR4} доп. снаряжение с редкостью до R4 (согласуется с ГМом отдельно сверх Очков Снаряжения).</p></div>` : ""}
      <div class="cg-gp-grid"><div class="cg-gp-shop"><div class="cg-gp-tabs">${tabs}</div>
          <label class="cg-gear-search"><i class="fa-solid fa-magnifying-glass"></i><input type="search" data-gp-search value="${esc(S.gpSearch)}" placeholder="Поиск по названию…" autocomplete="off"/></label>
          <div class="cg-gp-list">${list || `<div class="cg-empty"><i class="fa-solid fa-lock"></i>Ничего не найдено.</div>`}${more > 0 ? `<button type="button" class="cg-raw cg-gp-more" data-act="gp-all">Показать ещё ${more} — или уточните поиск</button>` : ""}</div></div>
        <div class="cg-gp-cart"><h5>Корзина <em>${S.gp.length}${wrackCost ? ` (+${wrackCost} ОС черта)` : ""}</em></h5>${cart ? `<ul>${cart}</ul>` : `<p class="cg-hint">Нажмите на предмет слева, чтобы добавить. Один предмет можно взять несколько раз.</p>`}
          ${over ? `<p class="cg-gp-warn"><i class="fa-solid fa-triangle-exclamation"></i>Превышено на ${spent - budget}: уберите предметы или понизьте качество.</p>` : ""}
          <p class="cg-hint">Руническое, Наследия и Демоническое оружие (1/2/4 очка) — по договорённости с ГМом на листе. Стартовое снаряжение можно обменять на 3 модификации ≤R2 кнопкой ⇄ выше (корбук, стр. 23).</p></div></div></section>`;
  }

  _gearStep() {
    const S = this.S, plan = this._gearPlan;
    if (!plan?.resolved.length && !plan?.requests.length) return `<div class="cg-col cg-gear-only-gp"><div class="cg-gear-intro"><i class="fa-solid fa-box-open"></i><div><b>Отдельной выдачи нет</b><p>Эта раса и архетип не задают стартовый комплект — но Очки Снаряжения есть у всех.</p></div></div>${this._gpSection()}</div>`;
    const kindLabel = { implant: "Импланты", chemistry: "Химия", ammo: "Боеприпасы", weaponMod: "Модификации оружия", armorMod: "Модификации брони", system: "Системы брони", melee: "Рукопашное оружие", ranged: "Стрелковое оружие", armor: "Броня", forcefield: "Силовые щиты", gear: "Снаряжение" };
    const qualityLabel = { poor: "Плохое качество", common: "Обычное качество", good: "Хорошее качество", best: "Лучшее качество" };
    let detailOption = this._gearDetailOption();
    if (!detailOption) {
      const selectedRefs = Object.values(S.gearRefs).flat();
      detailOption = this._gearDetailOption(selectedRefs[0]) || [...(this._gearOptions?.values?.() || [])][0]?.[0] || null;
      S.gearDetail = detailOption?.value || "";
    }
    const exMap = S.gearExchanges || {};
    const totalEx = totalGearExchangedCount(exMap);
    const choices = plan.choiceDefs.map((options, i) => `<label class="cg-gear-choice"><span><i class="fa-solid fa-code-branch"></i>Вариант снаряжения ${i + 1}</span><select data-gear-choice="${i}">${options.map(option => `<option value="${esc(option)}" ${S.gearPicks[i] === option ? "selected" : ""}>${esc(capFirst(ruGearString(option)))}</option>`).join("")}</select></label>`).join("");
    const requests = plan.requests.map((req, requestIndex) => {
      const options = this._gearOptions.get(req.index) || [], selected = S.gearRefs[req.index] || [];
      const elig = isExchangeableStartingGear(req.label, req);
      const exN = Math.max(0, Math.floor(Number(exMap[req.index]) || 0));
      const effQty = Math.max(0, req.qty - exN);
      const fullyExchanged = exN > 0 && effQty === 0;
      const cards = fullyExchanged ? "" : options.map(option => {
        const checked = selected.includes(option.value), disabled = !checked && selected.length >= effQty;
        return `<label class="cg-gear-option ${checked ? "on" : ""} ${disabled ? "limited" : ""} ${option.value === S.gearDetail ? "detail" : ""}" data-search="${esc(option.search)}" data-gear-detail="${esc(option.value)}">
          <input type="checkbox" data-gear-ref="${esc(option.value)}" data-req="${req.index}" ${checked ? "checked" : ""} ${disabled ? "disabled" : ""}/>
          <img src="${esc(option.img || "icons/svg/item-bag.svg")}" alt=""/><span class="cg-gear-option-text"><b>${esc(option.name)}</b><small>${esc(kindLabel[req.kind] || "Предмет")}</small></span><em>R ${option.rarity}</em><i class="fa-solid fa-check"></i></label>`;
      }).join("");
      const tierSummary = req.tierQualities
        ? req.tierQualities.map(t => `до R${t.maxR} — ${(qualityLabel[t.quality] || t.quality).toLowerCase()}`).join(" или ")
        : req.qualities ? qualityMix(req.qualities, qualityLabel) : (qualityLabel[req.quality] || req.quality);
      const exBar = elig.ok
        ? (elig.maxQty > 1
            ? `<div class="cg-gear-ex-bar ${exN > 0 ? "is-on" : ""}">
                <span><i class="fa-solid fa-arrows-rotate"></i>Обмен на моды (≤R${GEAR_MOD_EXCHANGE_MAX_RARITY}):</span>
                <div class="cg-gear-ex-step">
                  <button type="button" class="cg-raw cg-gear-ex-btn" data-gear-ex-dec="${req.index}" ${exN <= 0 ? "disabled" : ""}>−</button>
                  <b>${exN} / ${elig.maxQty}</b>
                  <button type="button" class="cg-raw cg-gear-ex-btn" data-gear-ex-inc="${req.index}" ${exN >= elig.maxQty ? "disabled" : ""}>+</button>
                </div>
                ${exN > 0 ? `<em>→ +${exN * GEAR_MOD_EXCHANGE_COUNT} мод. ≤R${GEAR_MOD_EXCHANGE_MAX_RARITY}</em>` : `<small>1 шт. → ${GEAR_MOD_EXCHANGE_COUNT} мод. ≤R${GEAR_MOD_EXCHANGE_MAX_RARITY}</small>`}
              </div>`
            : `<div class="cg-gear-ex-bar ${exN > 0 ? "is-on" : ""}">
                <span><i class="fa-solid fa-arrows-rotate"></i>${exN > 0 ? `Обменено на +${GEAR_MOD_EXCHANGE_COUNT} мод. ≤R${GEAR_MOD_EXCHANGE_MAX_RARITY}` : `Можно обменять на ${GEAR_MOD_EXCHANGE_COUNT} мод. ≤R${GEAR_MOD_EXCHANGE_MAX_RARITY}`}</span>
                <button type="button" class="cg-raw cg-gear-ex-btn ${exN > 0 ? "on" : ""}" data-gear-ex-toggle="${req.index}">${exN > 0 ? "↩ Вернуть" : `⇄ На ${GEAR_MOD_EXCHANGE_COUNT} мод. ≤R${GEAR_MOD_EXCHANGE_MAX_RARITY}`}</button>
              </div>`)
        : "";
      const summaryCounter = fullyExchanged
        ? `⇄ +${exN * GEAR_MOD_EXCHANGE_COUNT} мод.`
        : (exN > 0 ? `${selected.length} / ${effQty} · ⇄${exN}` : `${selected.length} / ${req.qty}`);
      return `<details class="cg-gear-request ${fullyExchanged ? "is-exchanged" : ""}" data-request="${req.index}" ${(!fullyExchanged && (requestIndex === 0 || selected.length)) ? "open" : ""}>
        <summary><span class="cg-gear-request-icon"><i class="fa-solid ${fullyExchanged ? "fa-arrows-rotate" : "fa-box-archive"}"></i></span><span><b>${esc(ruGearString(req.label))}</b><small>${esc(kindLabel[req.kind] || "Свободный выбор")} · ${esc(tierSummary)}${!req.tierQualities && req.rarity != null ? ` · редкость не выше R ${req.rarity}` : ""}${exN > 0 ? ` · обменено ${exN} → +${exN * GEAR_MOD_EXCHANGE_COUNT} мод.` : ""}</small></span><em>${summaryCounter}</em></summary>
        <div class="cg-gear-request-body">${exBar}${fullyExchanged
          ? `<p class="cg-hint">Этот слот полностью обменян на ${exN * GEAR_MOD_EXCHANGE_COUNT} модификации ≤R${GEAR_MOD_EXCHANGE_MAX_RARITY}. Выберите их в блоке «Обмен снаряжения на модификации» ниже.</p>`
          : `<label class="cg-gear-search"><i class="fa-solid fa-magnifying-glass"></i><input type="search" data-gear-search="${req.index}" value="${esc(S.gearSearch[req.index] || "")}" placeholder="Название на русском или английском…" autocomplete="off"/></label>
          <div class="cg-gear-options">${cards || `<div class="cg-empty"><i class="fa-solid fa-lock"></i>Нет предметов, подходящих под тип, фракцию и редкость этого выбора.</div>`}</div>
          <p class="cg-hint">Показано: ${options.length}. Можно выбрать до ${effQty}; пустой слот не мешает завершить создание.${req.qualities ? " Качество раздаётся по порядку выбора: первые выбранные — лучшие." : ""}</p>`}</div></details>`;
    }).join("");
    const requestIndices = new Set(plan.requests.map(req => req.index));
    const automaticEntries = plan.resolved
      .map((text, index) => ({ text, index, exN: Number(exMap[index]) || 0, elig: isExchangeableStartingGear(text, null) }))
      .filter(e => !requestIndices.has(e.index));
    const automaticExchangeRows = automaticEntries.map(e => {
      const lbl = capFirst(ruGearString(e.text));
      const action = e.elig.ok
        ? `<button type="button" class="cg-raw cg-gear-ex-btn ${e.exN > 0 ? "on" : ""}" data-gear-ex-toggle="${e.index}" data-tooltip="${e.exN > 0 ? "Отменить обмен и вернуть предмет в стартовый комплект" : `Отказаться от этого предмета взамен на ${GEAR_MOD_EXCHANGE_COUNT} модификации ≤R${GEAR_MOD_EXCHANGE_MAX_RARITY} (корбук, стр. 23)`}">${e.exN > 0 ? `↩ Вернуть (+${GEAR_MOD_EXCHANGE_COUNT} мод.)` : `⇄ На ${GEAR_MOD_EXCHANGE_COUNT} мод. ≤R${GEAR_MOD_EXCHANGE_MAX_RARITY}`}</button>`
        : `<span class="cg-gear-ex-lock" data-tooltip="${esc(e.elig.reason)}"><i class="fa-solid fa-lock"></i></span>`;
      return `<li class="cg-gear-ex-row ${e.exN > 0 ? "is-exchanged" : ""}"><i class="fa-solid ${e.exN > 0 ? "fa-arrows-rotate" : "fa-check"}"></i><span>${esc(lbl)}</span>${action}</li>`;
    }).join("");
    const selectedItems = plan.requests.flatMap(req => (S.gearRefs[req.index] || []).map(ref => (this._gearOptions.get(req.index) || []).find(option => option.value === ref)?.name).filter(Boolean));
    const keptAutoCount = automaticEntries.filter(e => !e.exN).length;
    return `<div class="cg-split cg-gear-layout"><div class="cg-col">
      <div class="cg-gear-intro"><i class="fa-solid fa-shield-halved"></i><div><b>Арсенал персонажа</b><p>Выберите снаряжение здесь. Любую подходящую позицию стартового комплекта можно обменять на ${GEAR_MOD_EXCHANGE_COUNT} модификации ≤R${GEAR_MOD_EXCHANGE_MAX_RARITY} (корбук, стр. 23).</p></div></div>
      ${choices ? `<section class="cg-sec"><h4><i class="fa-solid fa-list-check"></i>Обязательные альтернативы</h4><div class="cg-gear-choices">${choices}</div></section>` : ""}
      ${automaticEntries.length ? `<section class="cg-sec"><h4><i class="fa-solid fa-arrows-rotate"></i>Стартовый комплект <small>обмен на ${GEAR_MOD_EXCHANGE_COUNT} модификации ≤ R${GEAR_MOD_EXCHANGE_MAX_RARITY}${totalEx ? ` · обменено ${totalEx} → +${totalEx * GEAR_MOD_EXCHANGE_COUNT} мод.` : ""}</small></h4><ul class="cg-gear-ex-list">${automaticExchangeRows}</ul></section>` : ""}
      ${requests ? `<section class="cg-sec"><h4><i class="fa-solid fa-boxes-stacked"></i>Свободный выбор <small>с поиском, изображениями и обменом</small></h4><div class="cg-gear-requests">${requests}</div></section>` : ""}
      ${this._upgradesSection()}
      ${this._scopedGpSection()}
      ${this._gpSection()}
      </div><aside class="cg-detail cg-gear-summary" data-scroll-key="gear-summary"><div class="cg-hero"><span class="cg-medal lg" style="--mc:#d9bd7a"><span class="ring"></span><i class="fa-solid fa-box-open"></i></span><div><h3>Комплект</h3><p>${esc(this.arch?.name || this.race?.label || "Персонаж")}</p></div></div>
      ${this._gearDetailPanel(detailOption)}
      <div class="cg-kpis"><span><small>В комплекте</small><b>${keptAutoCount + selectedItems.length}</b></span><span><small>Обмен → мод.</small><b>${totalEx ? `+${totalEx * GEAR_MOD_EXCHANGE_COUNT}` : "0"}</b></span></div>
      <h5>Автоматическая выдача <em>${keptAutoCount}${totalEx ? ` / ${automaticEntries.length}` : ""}</em></h5><ul class="cg-gear-list">${automaticEntries.map(e => `<li class="${e.exN > 0 ? "exchanged" : ""}"><i class="fa-solid ${e.exN > 0 ? "fa-arrows-rotate" : "fa-check"}"></i><span>${esc(capFirst(ruGearString(e.text)))}${e.exN > 0 ? ` <em>⇄ +${GEAR_MOD_EXCHANGE_COUNT} мод.</em>` : ""}</span></li>`).join("") || "<li><span>Нет фиксированных предметов</span></li>"}</ul>
      ${selectedItems.length ? `<h5>Выбрано вручную <em>${selectedItems.length}</em></h5><ul class="cg-gear-list selected">${selectedItems.map(name => `<li><i class="fa-solid fa-plus"></i><span>${esc(name)}</span></li>`).join("")}</ul>` : ""}
      <p class="cg-hint">Найденные предметы будут созданы и экипированы по правилам архетипа. Обменянные позиции не выдаются — вместо них создаются выбранные модификации.</p></aside></div>`;
  }

  // ── IX. Досье ────────────────────────────────────────────────────────────
  /** Что ещё не заполнено — с переходом на этап. */
  _todoList() {
    const vis = this._visibleSteps();
    const rows = vis.slice(0, -1).map((i, vIdx) => [i, vIdx, this._blocker(i)]).filter(([, , b]) => b);
    if (!rows.length) return `<div class="cg-todo ok"><i class="fa-solid fa-circle-check"></i>Все этапы заполнены — можно вносить в реестр.</div>`;
    return `<div class="cg-todo"><b><i class="fa-solid fa-triangle-exclamation"></i>Осталось заполнить</b>${rows.map(([i, vIdx, b]) => `<a data-go="${i}"><span>${ROMAN[vIdx]}. ${esc(this._stepMeta(i).title)}</span><em>${esc(b)}</em><i class="fa-solid fa-arrow-right"></i></a>`).join("")}</div>`;
  }

  _dossier() {
    const S = this.S, { race, arch, sub, past } = this.resolved, tot = this._totals(), base = this._base();
    const bundle = this._aeldariBundle?.();
    const isAel = isAeldariBranch(S.raceKey);
    const eff = effectiveAeldariBranch(S.raceKey, S.ynnariPast);
    const lg = getLegion(S.legion), ch = lg?.chapters?.find(c => c.id === S.chapter);
    const spliceSum = S.raceKey === "splice" ? computeSpliceSummary(S.spliceBase, S.spliceExtras) : null;
    const removedSet = new Set((bundle?.removesTraits || []).map(x => String(x || "").toLowerCase()));
    const keepTrait = (t) => {
      const s = String(typeof t === "string" ? t : (t?.name || "")).toLowerCase();
      if (!s) return false;
      for (const rm of removedSet) if (rm && s.includes(rm)) return false;
      return true;
    };
    let raceTraits = (S.raceKey === "splice"
      ? spliceResolvedTraits(race?.traits || [], { base: S.spliceBase, extras: S.spliceExtras, unnatural: S.spliceUnnatural })
      : filterRemovedTraits(race?.traits || [], sub)).filter(keepTrait);
    if (S.raceKey === "drukhari" && !S.subKey && S.drukhariDropImmortality) {
      raceTraits = raceTraits.filter(t => !/^The Price of Immortality|Цена Бессмертия/i.test(String(t?.name || t || "")));
    }
    const pastTraits = (((S.raceKey === "ynnari" || S.raceKey === "harlequin") && this._pastKey() === "drukhari")
      ? (past?.traits || []).filter(t => !/through\s+the\s+pain|godless|сквозь\s+боль|безбожн/i.test(String(t?.name || t || "")))
      : (past?.traits || [])).filter(keepTrait);
    const hwSel = this._homeworldSelected?.() || {};
    const hwFx = this._homeworldFx?.() || {};
    const aspFx = this._aspirationFx?.() || {};
    const divFx = this._divinationFx?.() || {};
    const divSel = this._divinationSelected?.() || {};
    const aspList = this._aspirationSelectedList?.() || [];
    const traits = [...raceTraits, ...pastTraits, ...(sub?.traits || []), ...(arch?.trait ? [arch.trait] : []), ...(arch?.extraTraits || [])];
    const originTraits = [...(bundle?.originTraits || []), ...(hwFx.traits || [])];
    const row = (k, v) => v ? `<div class="dr"><span>${k}</span><b>${esc(v)}</b></div>` : "";
    const blocked = this._firstBlocked();
    const raceXpCost = Math.max(0, Number(race?.cost) || 0);
    const raceMinXp = Math.max(raceXpCost, Number(race?.minStartXp) || 0);
    const waiveTrueborn = S.subKey === "truebornDrukhari" && Boolean(bundle?.waiveTruebornXp);
    const subXpCost = waiveTrueborn ? 0 : Math.max(0, Number(sub?.cost) || 0);
    const originBonusXp = Math.max(0, Number(bundle?.bonusXp) || 0);
    const totalOriginXpCost = raceXpCost + subXpCost;
    const minNeededXp = Math.max(raceMinXp, totalOriginXpCost);
    const startXpVal = Math.max(0, Number(S.xpStart) || 0);
    const flPct = fastLearnerPctFromCreation({
      raceKey: S.raceKey, race, past, sub,
      spliceAdaptations: S.raceKey === "splice" ? { base: S.spliceBase, extras: S.spliceExtras } : null
    });
    const flCalc = applyFastLearnerXp(startXpVal, flPct);
    const effectiveStartXp = flCalc.total + originBonusXp;
    const xpShort = minNeededXp > 0 && effectiveStartXp < minNeededXp;
    const startXpDisp = (() => {
      const flPart = flCalc.bonus !== 0
        ? ` ${flCalc.bonus > 0 ? "+" : "−"} ${Math.abs(flCalc.bonus)} (Ловит на Лету ${flPct > 0 ? "+" : ""}${flPct}%)`
        : "";
      const origPart = originBonusXp > 0 ? ` + ${originBonusXp} (происх.)` : "";
      const eqPart = (flPart || origPart) ? ` = ${effectiveStartXp} XP` : "";
      if (totalOriginXpCost > 0) {
        const src = raceXpCost && subXpCost ? "раса+субраса" : raceXpCost ? "раса" : "субраса";
        return `${startXpVal} XP${flPart}${origPart}${eqPart} (−${totalOriginXpCost} XP ${src} → ${effectiveStartXp - totalOriginXpCost} XP)`;
      }
      return `${startXpVal} XP${flPart}${origPart}${eqPart}`;
    })();
    const startCorDisp = (() => {
      if (S.raceKey === "harlequin" || S.subKey === "eldanar") return "";
      const parts = [];
      if (race?.startCor) parts.push(`раса +${race.startCor}`);
      if (sub?.startCor) parts.push(`субраса +${sub.startCor}`);
      if (arch?.startCor) {
        if (typeof arch.startCor === "string" && /[dк]/i.test(arch.startCor)) {
          parts.push(S.archCorRollVal > 0 ? `архетип +${S.archCorRollVal} (${arch.startCor})` : `архетип +${arch.startCor} (автобросок)`);
        } else {
          parts.push(`архетип +${arch.startCor}`);
        }
      }
      if (this.navigatorHouse?.corruption) parts.push(`дом Навигатора +${this.navigatorHouse.corruption}`);
      if (godOwner({ type: "character", system: { alignment: S.align, race: S.raceKey, geneSeed: { legion: S.legion } } })) {
        parts.push("Печать Генокода +1d10 (автобросок)");
      }
      if (hwFx.cor > 0) parts.push(`родной мир +${hwFx.cor}`);
      else if (hwFx.corRoll) parts.push(`родной мир +${hwFx.corRoll} (автобросок)`);
      if (aspFx.cor) parts.push(`стремления +${aspFx.cor}`);
      if (divFx.cor) parts.push(`предсказание +${divFx.cor}`);
      return parts.join(" · ");
    })();
    const shiftsSummary = this._validCharShifts()
      .map(sh => `${CHARACTERISTICS[sh.from]?.abbr || sh.from}−5 → ${CHARACTERISTICS[sh.to]?.abbr || sh.to}+5`)
      .join(", ");
    const pathsSummary = S.paths.length
      ? `${S.paths.map(p => `${S.activePathKey === p.key ? "★ " : ""}${AZURIANE_PATHS[p.key]?.label || p.key} (${PATH_GRADES[p.grade]})`).join(", ")}${!S.activePathKey ? " · Все Пути закрыты" : ""}`
      : "—";
    const heSummary = (S.raceKey === "halfEldar" && S.subKey !== "grayman")
      ? (() => {
          const mode = S.halfEldarUnnaturalMode === "one4" ? "one4" : "two2";
          const stats = (S.halfEldarUnnaturalStats || []).filter(Boolean).slice(0, mode === "one4" ? 1 : 2);
          const unnatPart = stats.length
            ? stats.map(k => `Сверхъест. ${CHARACTERISTICS[k]?.abbr || k.toUpperCase()} (+${mode === "one4" ? 4 : 2})`).join(", ")
            : "";
          const psyMap = { none: "не псайкер", bound: "Связанный псайкер", unbound: "Несвязанный псайкер" };
          return [unnatPart, psyMap[S.halfEldarPsyker] || "не псайкер"].filter(Boolean).join(" · ");
        })()
      : "";
    const extraWMod = (aspFx.wounds || 0) + (divFx.wounds || 0) + (hwFx.wounds || 0) + (bundle?.woundsMod || 0);
    const woundsDisp = arch?.wounds && (arch.wounds + [race?.woundsMod, past?.woundsMod, extraWMod].filter(Boolean).map(n => (n > 0 ? "+" : "−") + Math.abs(n)).join(""));
    const unnatWp = (() => {
      let add = 0;
      for (const tr of [...traits, ...originTraits]) {
        const nm = String(typeof tr === "string" ? tr : (tr?.name || ""));
        const m = nm.match(/(?:Unnatural\s+Willpower|Сверхъестественн[а-яё]*\s+Вол[а-яё]*)\s*\(\s*\+?(\d+)\s*\)/i);
        if (m) add = Math.max(add, Number(m[1]) || 0);
      }
      if (S.raceKey === "halfEldar" && S.subKey !== "grayman") {
        const mode = S.halfEldarUnnaturalMode === "one4" ? "one4" : "two2";
        const stats = (S.halfEldarUnnaturalStats || []).slice(0, mode === "one4" ? 1 : 2);
        if (stats.includes("wp")) add = Math.max(add, mode === "one4" ? 4 : 2);
      }
      return add;
    })();
    const wpB = Math.floor((tot.wp || base.wp || 0) / 10) + unnatWp;
    const archFateBonus = ["aelAeldarii", "exExile"].includes(S.archKey) ? 1 : 0;
    const fateVal = Math.max(0, 1 + (bundle?.fateMod || 0) + (Number(sub?.fateMod) || 0) + archFateBonus + (Number(divFx.infPoint) || 0));
    const aelResourceRow = S.raceKey === "drukhari"
      ? row("Очки Боли", `0 / ${wpB} (W.b · Безбожник)`)
      : S.raceKey === "ynnari"
        ? row("Мёртвое Могущество", `0 / ${wpB * 3} (W.b×3) · Судьба ${fateVal}`)
        : isAel
          ? row("Очки Судьбы", `${fateVal}${bundle?.fateMod ? ` (происх. ${bundle.fateMod > 0 ? "+" : "−"}${Math.abs(bundle.fateMod)})` : ""}`)
          : "";
    const brotherObj = S.solarFlareBrother ? getSolarFlareBrother(S.solarFlareBrother) : null;
    const aelOriginRows = isAel ? [
      bundle?.worldObj ? row("Мир-Корабль", bundle.worldObj.label) : "",
      bundle?.bandObj ? row("Корсарская группа", `${bundle.bandObj.label}${S.aelBandNoStats ? " (без статов)" : ""}${brotherObj ? ` · ${brotherObj.name}` : ""}`) : "",
      bundle?.districtObj ? row("Район Комморры", bundle.districtObj.label) : "",
      bundle?.factionObj ? row("Фракция Друкхари", `${bundle.factionObj.label}${S.drukhariFactionNoStats ? " (без статов)" : ""}`) : "",
      bundle?.masqueObj ? row("Маска Арлекинов", bundle.masqueObj.label) : "",
      bundle?.roleMaskObj ? row("Маска роли", `${bundle.roleMaskObj.name} (${bundle.roleMaskObj.rune})`) : "",
      bundle?.exoditeWorldObj ? row("Девичий Мир", S.exoditeWorldName?.trim() ? `${S.exoditeWorldName.trim()} (${bundle.exoditeWorldObj.label})` : bundle.exoditeWorldObj.label) : "",
      S.psyAwakening && (eff === "azuriane" || eff === "exodite") ? row("Пси-Пробуждение", "+2 бPR, +550 XP на психосилы") : "",
      S.raceKey === "ynnari" && S.ynnariRevenant ? row("Пробуждение Ревенанта", "PR 1 + фокус Ревенанта (ГМ)") : "",
      S.raceKey === "drukhari" && !S.subKey && S.drukhariDropImmortality ? row("Цена Бессмертия", `Отказ (+${S.infDropRoll || "3d5"} Влияния)`) : "",
      bundle?.corExprs?.length ? row("Порча (происх.)", `+${bundle.corExprs.join(" + ")} Порчи`) : ""
    ].filter(Boolean).join("") : "";
    const hasFaithTrad = this._hasFaithTradition?.() !== false;
    const dossierReqIdx = new Set((this._gearPlan?.requests || []).map(r => r.index));
    const dossierExMap = S.gearExchanges || {};
    const dossierAutoKept = (this._gearPlan?.resolved || [])
      .map((text, idx) => ({ text, idx }))
      .filter(({ idx }) => !dossierReqIdx.has(idx) && !(Number(dossierExMap[idx]) > 0));
    const dossierChosenRefs = (this._gearPlan?.requests || []).flatMap(req => {
      const exN = Number(dossierExMap[req.index]) || 0;
      const effQty = Math.max(0, req.qty - exN);
      return (S.gearRefs[req.index] || []).slice(0, effQty)
        .map(ref => (this._gearOptions?.get(req.index) || []).find(o => o.value === ref)?.name)
        .filter(Boolean);
    });
    const dossierGpItems = S.gp || [];
    const dossierScopedItems = Object.values(S.scopedGp || {}).flat().filter(Boolean);
    const dossierGearTotal = dossierAutoKept.length + dossierChosenRefs.length + dossierGpItems.length + dossierScopedItems.length + (S.gearUpgrades?.length || 0);
    return `<div class="cg-dossier">${this._todoList()}
      <div class="cg-file">
        <div class="cg-file-stripe">ADMINISTRATUM · FORMA PERSONAE · №${String(this.actor.id).slice(0, 8).toUpperCase()}</div>
        <div class="cg-file-top">
          <a class="cg-portrait" data-act="portrait" data-tooltip="Сменить портрет"><img src="${esc(S.img)}" alt=""/><span class="scan"></span><span class="frame"></span></a>
          <div class="cg-file-id">
            <label>Имя в реестре</label>
            <input type="text" class="cg-name" data-name value="${esc(S.name)}" placeholder="Имя персонажа"/>
            <div class="cg-file-rows">
              ${row("Раса", race?.label)}${row("Прошлое", past?.label)}${row("Субраса", sub?.label || (S.subKey && SUBRACES[S.subKey]))}
              ${(startXpVal > 0 || totalOriginXpCost > 0 || originBonusXp > 0) ? row("Стартовый опыт", startXpDisp) : ""}
              ${S.charMode === "pointbuy" ? row("Распределение", `Сборка (${this._pointBuySpent()} / ${this._pointBuyBudget()} очк.)`) : ""}
              ${shiftsSummary ? row("Смещение хар-к", shiftsSummary) : ""}
              ${S.subKey === "grayman" ? row("Серый Человек", "Связанный псайкер (PR 1) · Размытие, Принуждение, Дежавю, Невидимость (+1 бPR)") : ""}
              ${heSummary ? row("Наследие Полуэльдара", heSummary) : ""}
              ${race?.fateRoll ? row("Очки Судьбы", S.fateRollValue != null ? `${S.fateRollValue} (таблица ${race.fateRoll})` : `автобросок (${race.fateRoll})`) : ""}
              ${this.navigatorHouse ? row("Дом Навигатора", `${this.navigatorHouse.name}${S.navigatorMutation ? ` · ${NAVIGATOR_MUTATION_BY_KEY[S.navigatorMutation]?.name}` : ""}`) : ""}
              ${spliceSum ? row("Гено-Сплайс", [
                spliceSum.fastLearnerRating > 0 ? `Ловит на Лету ${spliceSum.fastLearnerRating}%` : "Ловит на Лету 0% (заменён)",
                `Нестабильный Геном +${spliceSum.unstableGenomeBonus}`,
                S.spliceUnnatural && SPLICE_UNNATURAL_META[S.spliceUnnatural] ? `Сверхъест. ${SPLICE_UNNATURAL_META[S.spliceUnnatural].abbr} (2)` : ""
              ].filter(Boolean).join(" · ")) : ""}
              ${spliceSum ? row("Адаптации", [...spliceSum.baseKeys, ...spliceSum.extraKeys].map(k => SPLICE_ADAPTATION_BY_KEY[k]?.name).filter(Boolean).join(", ")) : ""}
              ${aelOriginRows}
              ${hwSel.entry ? row("Родной мир", `${hwSel.entry.name} (${hwSel.entry.modsText})`) : ""}
              ${walksPaths(S) ? row("Пути", pathsSummary)
                : (!isAel ? row("Мировоззрение", this._noAlign() ? "Вне Империума" : ALIGNS.find(a => a.key === S.align)?.name) : "")}
              ${this._needsVirtue() ? row("Добродетель", loyalVirtueByKey(S.virtue) ? `${loyalVirtueByKey(S.virtue).label} (отражение: ${loyalVirtueByKey(S.virtue).mirror})` : "—") : ""}
              ${row("Архетип", arch?.name)}${row("Легион", lg && S.raceKey === "astartes" ? `${lg.num} ${lg.name}${ch ? ` · ${ch.name}` : ""}` : "")}
              ${this._faithEligible() && hasFaithTrad ? row("Традиция Веры", `${imperialFaithByKey(S.faith)?.name || "—"}${S.patronSaint ? ` · ${S.patronSaint}` : ""}`) : ""}
              ${row("Раны", woundsDisp)}${startCorDisp ? row("Стартовая Порча", startCorDisp) : ""}${aelResourceRow}${row("Влияние", this._infValue() != null ? `${this._infValue()} · Очки Снаряжения ${this._gpBudget()}` : arch?.infRoll)}
            </div>
          </div>
        </div>
        <div class="cg-file-grid">
          <div class="cg-file-chars">${CH.map(k => {
            const bVal = base[k] || 0;
            const dVal = tot[k] - bVal;
            const dStr = dVal >= 0 ? `+${dVal}` : `−${Math.abs(dVal)}`;
            return `<div><span>${CHARACTERISTICS[k].abbr}</span><b>${tot[k]}</b><small>${bVal}${dStr}</small></div>`;
          }).join("")}</div>
          <div class="cg-radar-box">${radarSVG(base, tot, { size: 200, max: 60 })}</div>
        </div>
        ${aspList.length ? `<h5>Стремления <em>${aspList.length} / 3${S.aspirAutoApply === false ? " · справка" : ""}</em></h5>
          <div class="cg-traits">${aspList.map(x => `<span class="cg-trait" data-tooltip="${esc(aspirationDesc(x.entry, this._aspirAlign?.() || S.align))}">${esc(x.entry.name)} (${esc(x.entry.mods)})</span>`).join("")}</div>
          ${aspFx.extraGearR4 ? `<p class="cg-hint"><i class="fa-solid fa-gem"></i> Богатство: +${aspFx.extraGearR4} доп. снаряжение с редкостью до R4 (согласуется с ГМом).</p>` : ""}` : ""}
        ${this._homeworldAllowed?.() && hwSel.entry ? `<h5>Родной мир <em>${esc(hwSel.entry.modsText)}${S.homeworld?.autoApply === false ? " · справка" : ""}</em></h5>
          <div class="cg-boon ok"><b>${esc(hwSel.entry.name)} — «${esc(hwSel.entry.featureName)}»</b><p>${esc(hwSel.entry.featureText)}</p>${hwFx.friendlyLores?.length ? `<p class="cg-hint">Дружественные знания: ${esc(hwFx.friendlyLores.map(x => x.replace(/^[^:]+:/, "")).join(", "))}</p>` : ""}${hwFx.cor > 0 ? `<p class="cg-hint">Стартовая Порча: +${hwFx.cor}</p>` : (hwFx.corRoll ? `<p class="cg-hint">Стартовая Порча: +${esc(hwFx.corRoll)} (автобросок)</p>` : "")}</div>` : ""}
        ${isDivinationsEnabled() && divSel.entry ? `<h5>Предсказание <em>${S.divination?.roll ? `d100 = ${String(S.divination.roll).padStart(2, "0")}` : esc(divSel.entry.range)}${S.divination?.autoApply === false ? " · справка" : ""}</em></h5>
          <div class="cg-boon ok"><b>«${esc(divSel.entry.name)}»</b><p>${esc(divSel.entry.effectText)}</p></div>` : ""}
        <h5>Склонности <em>${(S.aptitudes || []).length} / ${APT_MAX} + Общее</em></h5>
        <div class="cg-traits"><span class="cg-trait">Общее</span>${(S.aptitudes || []).map(k => `<span class="cg-trait">${esc(APTITUDES[k] || k)}</span>`).join("")}</div>
        ${S.subKey === "eldanar" && (S.eldanarFriendlyChars?.length || S.eldanarFriendlySkills?.length) ? `<h5>Дружественное обучение (Эльданар)</h5>
          <div class="cg-traits">${(S.eldanarFriendlyChars || []).map(c => `<span class="cg-trait">${esc(CHARACTERISTICS[c]?.abbr || c)}</span>`).join("")}${(S.eldanarFriendlySkills || []).map(sk => `<span class="cg-trait">${esc(SKILLS_DEF[sk]?.label || GROUP_SKILLS_DEF[sk]?.label || this.sheet._ruSkills(sk))}</span>`).join("")}</div>` : ""}
        ${S.subKey === "wrack" && S.wrackTraitUpgrade ? `<h5>Улучшение Тела Развалины (${WRACK_UPGRADE_GP_COST} ОС)</h5>
          <div class="cg-traits"><span class="cg-trait">${esc(WRACK_TRAIT_UPGRADES.find(u => u.id === S.wrackTraitUpgrade)?.label || S.wrackTraitUpgrade)}</span></div>` : ""}
        <h5>Будут созданы черты <em>${traits.length}</em></h5>
        <div class="cg-traits">${traits.map(renderTraitChipHtml).join("") || `<span class="cg-hint">Нет</span>`}</div>
        ${originTraits.length ? `<h5>Особенности происхождения <em>${originTraits.length}</em></h5>
          <div class="cg-traits">${originTraits.map(renderTraitChipHtml).join("")}</div>` : ""}
        ${this._dossierTraining()}
        ${this._dossierFaith()}
        ${this._psyGrant() ? `<h5>Психосилы <em>${S.psyPicks.length} · ${this._psySpent()} / ${this._psyGrant()} XP</em></h5>
          <div class="cg-traits">${(this._psyOptions || []).filter(o => S.psyPicks.includes(o.id)).map(o => `<span class="cg-trait">${esc(o.name)}</span>`).join("") || `<span class="cg-hint">Не выбраны</span>`}</div>` : ""}
        ${this._techGrant() ? `<h5>Техночудеса <em>${(S.techPicks || []).length} · ${this._techSpent()} / ${this._techGrant()} XP</em></h5>
          <div class="cg-traits">${(this._techOptions || []).filter(o => (S.techPicks || []).includes(o.id)).map(o => `<span class="cg-trait">${esc(o.name)}</span>`).join("") || `<span class="cg-hint">Не выбраны</span>`}</div>` : ""}
        <h5>Снаряжение <em>${dossierGearTotal}</em></h5>
        ${(dossierAutoKept.length || dossierChosenRefs.length || dossierGpItems.length) ? `<div class="cg-traits">
          ${dossierAutoKept.map(e => `<span class="cg-trait">${esc(capFirst(ruGearString(e.text)))}</span>`).join("")}
          ${dossierChosenRefs.map(nm => `<span class="cg-trait">${esc(nm)}</span>`).join("")}
          ${dossierGpItems.map(c => {
            const qLbl = c.quality && c.quality !== "common" && !String(c.ref || "").startsWith("ammunition|") ? ` (${GP_QUALITY[c.quality] || c.quality})` : "";
            return `<span class="cg-trait">${esc(c.name)}${esc(qLbl)} · ОС</span>`;
          }).join("")}
        </div>` : ""}
        ${totalGearExchangedCount(S.gearExchanges) ? `<div class="cg-traits">${Object.entries(S.gearExchanges || {}).filter(([, n]) => n > 0).map(([idx, n]) => `<span class="cg-trait">⇄ ${esc(capFirst(ruGearString(this._gearPlan?.resolved?.[Number(idx)] || "")))}${n > 1 ? ` ×${n}` : ""} → +${n * GEAR_MOD_EXCHANGE_COUNT} мод. ≤R${GEAR_MOD_EXCHANGE_MAX_RARITY}</span>`).join("")}</div>` : ""}
        ${S.gearUpgrades?.length ? `<div class="cg-traits">${S.gearUpgrades.map(u => `<span class="cg-trait">${esc(u.name)} → ${esc(this._upgradeTargetLabel(u.target))}</span>`).join("")}</div>` : ""}
        ${dossierScopedItems.length ? `<div class="cg-traits">${dossierScopedItems.map(x => `<span class="cg-trait">${esc(x.name)}</span>`).join("")}</div>` : ""}
        <p class="cg-hint">Комплект и все ручные выборы зафиксированы на этапе «Снаряжение» и будут выданы без дополнительных окон.</p>
        <p class="cg-hint">Характеристики, раны и влияние заполняются только там, где на листе пусто; недостающие черты, таланты и навыки добавятся бесплатно. Повторный запуск безопасен.</p>
        ${xpShort ? `<div class="cg-boon warn"><h5><i class="fa-solid fa-triangle-exclamation"></i>Недостаточно стартового опыта для происхождения</h5><p>${raceXpCost > 0 ? `Раса «${esc(race?.label || S.raceKey)}» стоит ${raceXpCost} XP${raceMinXp > raceXpCost ? ` (минимум кампании ${raceMinXp} XP)` : ""}. ` : ""}${subXpCost > 0 ? `Субраса «${esc(sub?.label || SUBRACES[S.subKey] || S.subKey)}» стоит ${subXpCost} XP. ` : ""}Итоговый стартовый опыт равен ${effectiveStartXp} XP (нужно не менее ${minNeededXp} XP, остаток станет ${effectiveStartXp - totalOriginXpCost} XP). Можно создать по решению ГМа или повысить XP на этапе «Происхождение».</p></div>` : ""}
        ${blocked >= 0 ? `<div class="cg-warn"><i class="fa-solid fa-triangle-exclamation"></i>Не заполнен этап «${esc(this._stepMeta(blocked).title)}»: ${esc(this._blocker(blocked))}. <a data-go="${blocked}">Перейти</a></div>` : ""}
        <span class="cg-stamp"><i class="cg-aquila"></i>ВНЕСЁН В РЕЕСТР</span>
      </div>
    </div>`;
  }

  /** Досье: навыки и таланты, которые выдаст создание (фиксированные + выбранные). */
  _dossierTraining() {
    const plan = this._trainingPlan;
    if (!plan) return "";
    const { skillPicks, talentPicks } = this._trainingPicks();
    const freeTalents = this._freeTalentPicksFlat?.() || [];
    const formatSkill = v => {
      let s = String(v || "");
      if (this.arch?.upgradeRacialTrades && /^Trade\s*\(/i.test(s)) {
        if (/\+10\b/.test(s)) s = s.replace(/\+10\b/, "+20");
        else if (!/\+\d+/.test(s)) s = `${s}+10`;
      }
      return this.sheet._ruSkills(s);
    };
    const hwFx = this._homeworldFx?.() || {};
    const divFx = this._divinationFx?.() || {};
    const skills = [
      ...plan.skillPlan.fixed.map(v => this.sheet._ruSkills(v)),
      ...skillPicks.map(formatSkill),
      ...(hwFx.skills || []).map(v => this.sheet._ruSkills(v))
    ];
    const rawTalents = [...plan.talentPlan.fixed, ...talentPicks, ...freeTalents, ...(hwFx.talents || []), ...(divFx.talents || [])];
    const skillChips = skills.map(v => `<span class="cg-trait">${esc(v)}</span>`).join("") || `<span class="cg-hint">Нет</span>`;
    const talChips = rawTalents.map(v => {
      const tip = talentTooltipText(v);
      return `<span class="cg-trait"${tip ? ` data-tooltip="${esc(tip)}"` : ""}>${esc(ruTalentEntry(v))}</span>`;
    }).join("") || `<span class="cg-hint">Нет</span>`;
    return `<h5>Навыки <em>${skills.length}</em></h5><div class="cg-traits">${skillChips}</div>
      <h5>Таланты <em>${rawTalents.length}</em></h5><div class="cg-traits">${talChips}</div>`;
  }

  /** Досье: Вера — традиция, Молитвы, стартовое Чудо и стартовые Очки Веры. */
  _dossierFaith() {
    if (!this._faithEligible()) return "";
    const S = this.S;
    const hasTrad = typeof this._hasFaithTradition === "function" ? this._hasFaithTradition() : true;
    const prayers = hasTrad ? (this._cachedPrayerOptions?.() || this._faithOptions?.get("Молитва Воодушевления:all") || this._faithOptions?.get("Молитва Воодушевления") || []).filter(o => S.prayers.includes(o.id)) : [];
    const miracle = (this._cachedMiracleOptions?.() || this._faithOptions?.get("Чудо Веры:c1") || this._faithOptions?.get("Чудо Веры") || []).find(o => o.id === S.miracle);
    const hasTrueFaithArch = ["loyal06", "loyal08"].includes(S.archKey);
    const heading = hasTrad
      ? (imperialFaithByKey(S.faith)?.name || "традиция не выбрана")
      : "Кровь Святого · стартовое Чудо";
    return `<h5>Вера <em>${esc(heading)}</em></h5>
      <div class="cg-traits">${prayers.map(o => `<span class="cg-trait" data-tooltip="${esc(o.benefit)}"><i class="fa-solid fa-book-open"></i> ${esc(o.name)}</span>`).join("")}
      ${miracle ? `<span class="cg-trait" data-tooltip="${esc(miracle.benefit)}"><i class="fa-solid fa-sun"></i> ${esc(miracle.name)}</span>` : ""}</div>
      ${hasTrueFaithArch ? `<p class="cg-hint">Истинная Вера: отдельный запас 3 Очка Веры. Запас выставится полным при внесении в реестр.</p>` : (this._startingMiracle() ? `<p class="cg-hint">Кровь Святого: первое Чудо Веры I Круга выдаётся бесплатно.</p>` : "")}`;
  }
}
