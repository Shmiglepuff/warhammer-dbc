// module/apps/chargen/step-gear-dossier.mjs
// Этапы VIII–IX мастера создания: Снаряжение (стартовый комплект, Очки Снаряжения, Влияние) и итоговое Досье.

import { RACES, SUBRACE_DATA } from "../../constants/races.mjs";
import { classifyImplant } from "../../constants/body-map.mjs";
import { ruGearString } from "../../sheets/character/shared.mjs";
import { packDocs } from "../../helpers/pack-cache.mjs";
import {
  creationGearDocAllowed, effectiveGearRarity,
  GEAR_MOD_EXCHANGE_COUNT, GEAR_MOD_EXCHANGE_MAX_RARITY, GEAR_MOD_EXCHANGE_PACKS,
  isExchangeableStartingGear, sanitizeGearExchanges, totalGearExchangedCount
} from "../../sheets/character/creation.mjs";
import { gearNameRu } from "../../constants/gear-localization.mjs";
import { fastLearnerPctFromCreation, applyFastLearnerXp } from "../../constants/fast-learner.mjs";
import { esc } from "../../helpers/html.mjs";
import { isStockSystemIcon, resolveSheetItemIcon, resolveUniqueWeaponSlot } from "../../helpers/hud-icons.mjs";
import { resolveActorItemSkin, resolveAutoItemSkin, resolveFolderHintSkin } from "../../constants/item-skins.mjs";
import {
  GP_KINDS, gpKindsForRace, GP_QUALITY, gearPointCost, walksPaths,
  truebornBonusGp, truebornUpgradeSlots, WRACK_UPGRADE_GP_COST, WRACK_TRAIT_UPGRADES,
  SEER_PATH_KEYS, SEER_RECORD_TIERS
} from "./constants.mjs";
import { qualityMix, gearDescriptionHTML, capFirst } from "./visuals.mjs";
import { renderTodoList, renderDossier, renderDossierTraining, renderDossierFaith } from "./step-dossier.mjs";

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
    return JSON.stringify([S.raceKey, S.subKey, S.align, S.god, S.faith, S.legion, S.chapter, S.cultLegion, S.cultChapter, S.ynnariPast, S.harlequinPast, S.harlequinMasque, S.aelWorld, S.aelBand, S.drukhariDistrict, S.drukhariFaction, S.necronDynasty, S.necronSubrace, S.necronEcho, S.archKey, pathsKey, hasAW]);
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
    if (S.raceKey === "necron") {
      const n = this._necronBundle?.();
      if (n) return Math.min(60, Math.max(10, n.startInf + aspInf + hwInf + (S.charMode === "pointbuy" ? 0 : Number(S.infArch || 0))));
    }
    if (this.arch?.infRoll) {
      if (S.infArch == null) return null;
      const subInf = Number(SUBRACE_DATA[S.subKey]?.charMods?.inf) || 0;
      return Math.min(loyalInfCap, Math.max(0, Number(S.infArch) + subInf + originInf + dropImmInf + aspInf + hwInf));
    }
    if (this.arch?.infBase != null) {
      const necInfMod = Number(this._necronBundle?.()?.infMod) || 0;
      return Math.min(loyalInfCap, Math.max(0, Number(this.arch.infBase) + necInfMod + originInf + dropImmInf + aspInf + hwInf));
    }
    return Math.min(loyalInfCap, Math.max(0, (Number(this._base().inf) || 0) + (Number(S.infBonus) || 0) + originInf + dropImmInf + aspInf + hwInf));
  }
  async _ensureInf() {
    const S = this.S;
    if (S.raceKey === "necron" && S.charMode !== "pointbuy" && S.infArch == null) {
      S.infArch = (await new Roll("1d5").evaluate()).total;
    }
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
    const allowedKinds = gpKindsForRace(this.S.raceKey, this.S.archKey);
    if (!allowedKinds.some(([k]) => k === this.S.gpKind)) {
      this.S.gpKind = allowedKinds[0]?.[0] || "weapons";
      this.S.gpAll = false;
    }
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
    let shopHtml;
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
    const gpKinds = gpKindsForRace(S.raceKey, S.archKey);
    const tabs = gpKinds.map(([k, l, i]) => `<button type="button" class="cg-gp-tab ${k === S.gpKind ? "on" : ""}" data-gp-kind="${k}"><i class="fa-solid ${i}"></i>${l}</button>`).join("");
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
      return `<li class="cg-gp-ci">
        <div class="cg-gp-ci-top">
          <img src="${esc(this._cartItemImg(c))}" alt=""/>
          <b title="${esc(c.name)}">${esc(c.name)}</b>
          <button type="button" class="cg-raw cg-gp-del" data-gp-del="${i}" data-tooltip="Убрать"><i class="fa-solid fa-xmark"></i></button>
        </div>
        <div class="cg-gp-ci-sub">
          <em class="r${Math.max(0, c.rarity)}">R ${c.rarity}</em>
          ${isAmmo ? `<span class="cg-gp-noq">Боеприпас</span>` : `<select data-gp-q="${i}">${Object.entries(GP_QUALITY).map(([k, l]) => `<option value="${k}" ${c.quality === k ? "selected" : ""}>${l}</option>`).join("")}</select>`}
        </div>
      </li>`;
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

  // ── IX. Досье (делегировано в ./step-dossier.mjs) ────────────────────────
  _todoList() { return renderTodoList(this); }
  _dossier() { return renderDossier(this); }
  _dossierTraining() { return renderDossierTraining(this); }
  _dossierFaith() { return renderDossierFaith(this); }
}
