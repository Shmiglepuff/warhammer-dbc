import { xenosNaturalArmor } from "../../../elite/xenos-passives.mjs";
import { chaosNaturalArmor } from "../../../elite/chaos-passives.mjs";
// module/data/derived/character/modifiers.mjs
// Stage 2: эффекты от черт, установленных имплантов/кибернетики, талантов,
// активных техносил/модов брони/снаряжения, проход 1 поддерживаемых психосил,
// расширенные болезни, хоумрул Астартес, одержимость, гемункул (до Int),
// поля клонирования/голо, физиология и проворность, разрешение Natural Armour vs Machine.

import { HAEM_STAGE_GRANTS, isHaemonculus } from "../../../constants/haemonculus-stages.mjs";
import { cloneFieldTier } from "../../../constants/drukhari-clone-field.mjs";
import { SHADOW_FIELD } from "../../../constants/drukhari-gear.mjs";
import { resolveArchetypeAndAffiliationPassives } from "../../../constants/archetype-passives.mjs";
import { resolveWave3TalentDerived } from "../../../constants/talent-mech-wave3.mjs";
import { resolveCombatTraits } from "../../../constants/combat-traits-mechanics.mjs";
import { resolveAeldariPathPassives } from "../../../constants/warrior-aspects-mechanics.mjs";
import { resolveLogisDataState } from "../../../constants/tech-curated-overrides.mjs";
import { resolveLoyalistEliteWave5Derived } from "../../../constants/loyalist-elites-wave5.mjs";
import { resolveWave5EliteDerived } from "../../../constants/elites-wave5-passives.mjs";
import { resolveWave6CursesSubracesOrigins } from "../../../constants/legion-curses-subraces.mjs";
import { listActorNecroReactions } from "../../../constants/necro-implants.mjs";
import { getPiercingPenalties } from "../../../combat/weapon-fx-wave4.mjs";
import { manifestProfile } from "../../../constants/possession.mjs";
import { physiology, effectiveNimble } from "../../../helpers/physiology.mjs";
import { getAstartesHouseruleMods, isExpandedDiseasesEnabled } from "../../../helpers/houserules.mjs";
import { itemHasMech } from "../../../constants/mech-slugs.mjs";
import { isItemWorn } from "../../../helpers/utils.mjs";
import { isAeldariBranch } from "../../../constants/aeldari-branches.mjs";
import { _getFlag, _hasChaosPatron } from "./predicates.mjs";
import { createModifierState, collectItemModifiersPass } from "./modifiers-items.mjs";

const LOC_KEYS = Object.freeze(["head", "body", "leftArm", "rightArm", "leftLeg", "rightLeg"]);
const RE_DIS_ANY = /Бесконечное Нагноение|Ползучая Оспа|Ооазепокс|Цветение/i;
const RE_DIS_ROT = /Бесконечное Нагноение/i;
const RE_DIS_POX = /Ползучая Оспа/i;
const RE_DIS_OOZE = /Ооазепокс/i;
const RE_DIS_BLOOM = /Цветение/i;
const RE_HOLO_ARMOR = /Голокостюм|Dathedi|Зв[ёе]здное\s+Одеяние|Starmist\s+Raiment|Униформа\s+Шута\s+Смерти|Death\s+Jester\s+Uniform/i;
const RE_STARMIST = /Зв[ёе]здное\s+Одеяние|Starmist\s+Raiment/i;
const RE_SHADOW_FIELD = /Shadow\s*Field|Тенев[а-яё]*\s+Пол/i;
const RE_TERM_EXO = /терминатор|экзо[\s-]?костюм|terminator|exo[\s-]?suit/i;
const RE_WRACK_BODY = /Wrack.?s Body|Тело Развалины/i;
const RE_PARIAH_TRAIT = /^(?:Pariah|Пария|Untouchable|Неприкасаем)/i;
const RE_NON_PARIAH_TRAIT = /Неприкосновенн/i;
const RE_CLONE_FIELD_NAME = /Clone Field|Клонирующее Поле/i;
const RE_HOLO_FIELD_NAME = /Holo-?Field|Голо-?Поле|Голополе/i;

const _FIELD_KIND_CACHE = new Map();
const _FIELD_KIND_CACHE_MAX = 2048;

// Биты: 1=clone-field, 2=holo-field, 4=holo-armor, 8=shadow-field
function _fieldKindMask(rawName) {
  if (typeof rawName !== "string") rawName = rawName == null ? "" : String(rawName);
  if (!rawName) return 0;
  const hit = _FIELD_KIND_CACHE.get(rawName);
  if (hit !== undefined) return hit;
  let m = 0;
  if (RE_CLONE_FIELD_NAME.test(rawName)) m |= 1;
  if (RE_HOLO_FIELD_NAME.test(rawName)) m |= 2;
  if (RE_HOLO_ARMOR.test(rawName)) m |= 4;
  if (RE_SHADOW_FIELD.test(rawName)) m |= 8;
  if (_FIELD_KIND_CACHE.size >= _FIELD_KIND_CACHE_MAX) _FIELD_KIND_CACHE.clear();
  _FIELD_KIND_CACHE.set(rawName, m);
  return m;
}

export function collectCharacterModifiers(ctx) {
  const { actor, system, actorType, items, buckets, chars } = ctx;

  const st = createModifierState(ctx);
  collectItemModifiersPass(ctx, st);

  const {
    frameState,
    traitCharBonus,
    traitUnnaturalFloor,
    traitCharValueBonus,
    natArmourLoc,
    traitArmorLoc,
    traitTbLoc,
    techFocusInstalled,
    implantSuperAP,
    implantVsType,
    implantVsSub,
    implantWraithboneLimbs,
    sustainedSelfPowers,
    sustainedTechPowers,
    sustainedPsyPreEvals,
    sustainedTechPreEvals
  } = st;

  // ── Хоумрул «Расширенные Болезни» (только при включённом тумблере мира) ───
  let diseaseAcrobaticsMod = 0;
  let diseaseApAllPenalty = 0;
  let diseaseFearless = false;
  const diseaseNotes = [];
  const expandedDiseasesOn = isExpandedDiseasesEnabled();
  const isNurglePatron = (expandedDiseasesOn && buckets.disease.length > 0) ? _hasChaosPatron(actor, "nurgle") : false;
  if (expandedDiseasesOn && buckets.disease.length > 0) {
    for (const item of buckets.disease) {
      if (item.system?.active !== true) continue;
      const nm = String(item.name || "");
      const isHrDis = item.system?.houserule === "expandedDiseases";
      if (!isHrDis && !RE_DIS_ANY.test(nm)) continue;

      if (RE_DIS_ROT.test(nm)) {
        traitCharValueBonus.t = (traitCharValueBonus.t || 0) + 5;
        st.traitWoundsBonus += 5;
        diseaseNotes.push(`Бесконечное Нагноение: +5 T, +5 Ран${isNurglePatron ? " (дар Нургла)" : ""}`);
      }
      if (RE_DIS_POX.test(nm) && !isNurglePatron) {
        st.traitSpeedMod -= 1;
        diseaseNotes.push("Ползучая Оспа: −1 SPD");
      }
      if (RE_DIS_OOZE.test(nm) && !isNurglePatron) {
        diseaseAcrobaticsMod += 20;
        diseaseNotes.push("Ооазепокс: +20 Акробатика");
      }
      if (RE_DIS_BLOOM.test(nm)) {
        const strain = String(item.system?.strain || "").trim().toLowerCase();
        if (isNurglePatron) {
          if (strain === "poksus") {
            traitCharValueBonus.fel = (traitCharValueBonus.fel || 0) + 20;
            traitCharValueBonus.wp  = (traitCharValueBonus.wp  || 0) + 20;
            diseaseNotes.push("Цветение (Поксус, Нургл): +20 F/W (+49 против психосил и убеждения сдаться)");
          } else if (strain === "nekrosus") {
            st.natArmourAP += 1;
            diseaseNotes.push("Цветение (Некросус, Нургл): +1 Естественная Броня (до 7 в бою)");
          } else if (strain === "dolorus") {
            diseaseFearless = true;
            diseaseNotes.push("Цветение (Долорус, Нургл): Бесстрашие (иммунитет к Страху, Шоку, Подавлению и Боли)");
          }
        } else {
          if (strain === "poksus") {
            traitCharValueBonus.fel = (traitCharValueBonus.fel || 0) - 20;
            traitCharValueBonus.wp  = (traitCharValueBonus.wp  || 0) - 20;
            diseaseNotes.push("Цветение (Поксус): −20 F/W (соц.), макс. PR 7");
          } else if (strain === "nekrosus") {
            diseaseApAllPenalty += 1;
            diseaseNotes.push("Цветение (Некросус): −1 AP всей брони (без T.b/Machine в поглощении)");
          } else if (strain === "dolorus") {
            diseaseNotes.push("Цветение (Долорус): при непоглощённом уроне — W+0 или Ступор (1+Провалы раундов)");
          }
        }
      }
    }
  }
  const itemDaemonicTotal = st.daemonicItemBase + st.daemonicItemDelta;
  if (itemDaemonicTotal) {
    traitCharBonus.t = (traitCharBonus.t || 0) + itemDaemonicTotal;
    st.daemonicTb += itemDaemonicTotal;
  }
  system.expandedDiseaseMods = {
    active: diseaseNotes.length > 0,
    isNurgle: isNurglePatron,
    acrobaticsMod: diseaseAcrobaticsMod,
    apPenalty: diseaseApAllPenalty,
    fearless: diseaseFearless,
    notes: diseaseNotes
  };

  // ── Хоумрул усиления Астартес ────────────────────────────────────────────
  const hrAstartes = actorType === "character"
    ? getAstartesHouseruleMods(actor)
    : { active: false, reactions: 0, unAg: 0, init: 0, wounds: 0 };
  system.houseruleMods = hrAstartes;
  system.houseruleWoundsBonus = hrAstartes.wounds;

  // ── Одержимый: авто-эффекты Проявления (DoomBC 129-132) ──────────────────
  system.possessionActive = null;
  if (system.possessed && system.possession?.manifested && system.alignment === "heretic" && !isAeldariBranch(system.race)) {
    const cor  = system.corruption?.value ?? 0;
    const corB = Math.floor(cor / 10);
    const prof = manifestProfile(cor);
    const applied = [];
    traitCharBonus.s = (traitCharBonus.s || 0) + prof.unnaturalS;
    traitCharBonus.t = (traitCharBonus.t || 0) + prof.daemonic;
    st.daemonicTb += prof.daemonic;
    st.traitFearRating = Math.max(st.traitFearRating, prof.fear);
    applied.push(`Unnatural S +${prof.unnaturalS}`, `Daemonic ${prof.daemonic} (T.b)`, `Fear ${prof.fear}`);
    const giftNames = new Set(buckets.talent.map(i => i.name));
    const hasGift = (n) => giftNames.has(`Дар: ${n}`);
    if (hasGift("Панцирь"))               { st.natArmourAP = Math.max(st.natArmourAP, corB); applied.push(`Панцирь: Natural Armour ${corB}`); }
    if (hasGift("Гигант"))                { st.traitSizeMod += 1; st.traitSpeedMod -= 1; st.traitWoundsBonus += 10; traitCharValueBonus.s = (traitCharValueBonus.s || 0) + 10; applied.push("Гигант: +1 Размер (без +1 SPD), +10 S, +10 Ран"); }
    if (hasGift("Демоническая Скорость")) { const a = Math.floor(corB / 2); traitCharBonus.ag = (traitCharBonus.ag || 0) + a; applied.push(`Демон. Скорость: Unnatural A +${a}`); }
    system.possessionActive = { prof, corB, applied };
  }

  // ── Гемункул: прибавки открытых ступеней (0–5, до финального Int) ────────
  if (actorType === "character" && isHaemonculus(actor)) {
    const hStage = Math.max(0, Math.min(5, Number(system.haemonculus?.stage) || 0));
    let hUnI = 0, hFear = 0;
    for (const grant of HAEM_STAGE_GRANTS) {
      if (grant.stage > hStage) break;
      hUnI  += grant.grants.unnaturalI || 0;
      hFear += grant.grants.fear       || 0;
    }
    traitCharBonus.int = (traitCharBonus.int || 0) + hUnI;
    st.traitFearRating = Math.max(st.traitFearRating, hFear);
    const hFlesh = hStage >= 1 && Array.isArray(system.haemonculus?.flesh) ? system.haemonculus.flesh : [];
    const hWarp  = hStage >= 4 && Array.isArray(system.haemonculus?.warp)  ? system.haemonculus.warp  : [];
    for (const e of hFlesh) {
      if (e.key === "size") {
        const rawSize = (e.ranks === undefined || e.ranks === null || e.ranks === "") ? 1 : Number(e.ranks);
        const signedRk = Number.isFinite(rawSize) ? rawSize : 1;
        st.traitSizeMod += Math.max(-1, Math.min(2, signedRk));
        continue;
      }
      const rk = Math.max(1, Number(e.ranks) || 1);
      if (e.key === "natArmour") st.natArmourAP = Math.max(st.natArmourAP, rk);
      else if (e.key === "unnatural" && e.stat && e.stat !== "int") traitCharBonus[e.stat] = (traitCharBonus[e.stat] || 0) + rk;
    }
    for (const e of hWarp) {
      const rk = Math.max(1, Number(e.ranks) || 1);
      if (e.key === "daemonic") { traitCharBonus.t = (traitCharBonus.t || 0) + rk; st.daemonicTb += rk; }
    }
    system.haemActive = {
      stage: hStage, unnaturalI: hUnI, fear: hFear, woundBonus: 0, regen: 0,
      calcPointsMax: hStage >= 2 ? hUnI : 0,
      hardenedSkinAP: hStage >= 1 ? Math.min(12, hUnI + 2) : 0
    };
  } else {
    system.haemActive = null;
  }

  // ── Клонирующее Поле и Голо-Поле Эльдар (учитывают LooseStringField "false" через isItemWorn) ─
  {
    let cf = null;
    let hf = null;
    let sf = null;
    for (let idx = 0; idx < items.length; idx++) {
      const i = items[idx];
      if (!i || i.system?.equipped === false) continue;
      const hasSlug = Boolean(i.system?.slug);
      const km = hasSlug ? 0 : _fieldKindMask(i.name);
      if (!hasSlug && km === 0) continue;
      if (!isItemWorn(i)) continue;
      if (!cf && (hasSlug ? itemHasMech(i, "clone-field") : (km & 1) !== 0)) cf = i;
      if (!hf && (
        (hasSlug ? itemHasMech(i, "holo-field") : (km & 2) !== 0)
        || (i.type === "armor" && i.system?.equipped && (hasSlug ? RE_HOLO_ARMOR.test(String(i.name || "")) : (km & 4) !== 0))
      )) hf = i;
      if (!sf && (i.type === "gear" || i.type === "forcefield") && (hasSlug ? RE_SHADOW_FIELD.test(String(i.name || "")) : (km & 8) !== 0)) sf = i;
      if (cf && hf && sf) break;
    }
    system.cloneField = cf
      ? cloneFieldTier(cf.system?.availability ?? 2, cf.system?.quality)
      : null;
    if (hf) {
      const qRaw = String(hf.system?.quality || "common").toLowerCase();
      const isStarmist = RE_STARMIST.test(String(hf.name || ""));
      const holoR = isStarmist ? 5 : (qRaw === "poor" ? 1 : qRaw === "good" ? 4 : (qRaw === "best" || qRaw === "artisan") ? 5 : 3);
      system.holoField = { dodgeBonus: 20, rangedPenalty: -20, rating: holoR, name: hf.name };
    } else {
      system.holoField = null;
    }
    if (sf) {
      const qRaw = String(sf.system?.quality || "common").toLowerCase();
      const rawAbl = _getFlag(sf, "warhammer-dbc", "shadowFieldAblative");
      const ablCur = rawAbl !== undefined && rawAbl !== null
        ? Math.max(0, Math.min(SHADOW_FIELD.ablativeWounds, Number(rawAbl) || 0))
        : SHADOW_FIELD.ablativeWounds;
      const sfActive = _getFlag(sf, "warhammer-dbc", "shadowFieldActive") !== false;
      system.shadowField = {
        itemId: sf.id ?? sf._id ?? "",
        name: sf.name,
        quality: qRaw,
        ap: SHADOW_FIELD.ap,
        ablativeMax: SHADOW_FIELD.ablativeWounds,
        ablativeCur: qRaw === "poor" ? 0 : ablCur,
        blast: SHADOW_FIELD.blast,
        active: sfActive
      };
    } else {
      system.shadowField = null;
    }
  }

  // ── Физиология (Астартес) и Проворность ──────────────────────────────────
  const physOpts = { traits: buckets.trait, equippedArmor: buckets.equippedArmor, frameState };
  const phys = actorType === "character" ? physiology(actor, physOpts) : null;
  if (phys?.astartes) {
    traitCharBonus.s = (traitCharBonus.s || 0) + phys.delta.s;
    traitCharBonus.t = (traitCharBonus.t || 0) + phys.delta.t;
    st.traitSizeMod += phys.delta.size;
    if (phys.delta.wounds) st.traitWoundsBonus += phys.delta.wounds;
    for (const [k, v] of Object.entries(phys.muts?.val || {})) traitCharValueBonus[k] = (traitCharValueBonus[k] || 0) + v;
    for (const [k, v] of Object.entries(phys.muts?.unnatural || {})) traitCharBonus[k] = (traitCharBonus[k] || 0) + v;
    st.traitInitMod += phys.muts?.init || 0;
  }
  if (hrAstartes.unAg) {
    traitCharBonus.ag = (traitCharBonus.ag || 0) + hrAstartes.unAg;
  }
  if (system.harlequinMasque === "twistedPath") {
    const agUnnat = (Number(chars.ag?.supernatural) || 0)
      + Math.max(traitCharBonus.ag || 0, Math.max(0, (traitUnnaturalFloor.ag || 0) - (Number(chars.ag?.supernatural) || 0)));
    const wantFelFloor = Math.floor(agUnnat / 2);
    if (wantFelFloor > 0) traitUnnaturalFloor.fel = Math.max(traitUnnaturalFloor.fel || 0, wantFelFloor);
  }
  for (const [k, floorVal] of Object.entries(traitUnnaturalFloor)) {
    if (floorVal > 0) {
      const sup = Math.max(0, Number(chars[k]?.supernatural) || 0);
      traitCharBonus[k] = Math.max(traitCharBonus[k] || 0, Math.max(0, floorVal - sup));
    }
  }
  system.physio = phys ? {
    astartes: phys.astartes, bleedD20: phys.bleedD20, bleedStop: phys.bleedStop, healAsMarine: phys.healAsMarine,
    carapace: phys.carapace, blindCap: phys.blindCap, susan: phys.susan, betcher: phys.betcher,
    delta: phys.delta, val: phys.muts?.val || {}, init: phys.muts?.init || 0, off: [...phys.off], lost: [...phys.lost]
  } : null;
  system.nimble = effectiveNimble(actor, phys || physiology(actor, physOpts), physOpts);

  // ── Базовые архетипы, Полки Гвардии, Ордена Сороритас, Малые Ордосы, таланты Wave 3 и Боевые черты ─
  const archPassives = actorType === "character" ? resolveArchetypeAndAffiliationPassives(actor) : null;
  if (archPassives) {
    if (archPassives.initMod) st.traitInitMod += archPassives.initMod;
    if (archPassives.speedMod) st.traitSpeedMod += archPassives.speedMod;
    for (const [ck, cv] of Object.entries(archPassives.unnaturalBonus || {})) {
      if (cv) traitCharBonus[ck] = (traitCharBonus[ck] || 0) + cv;
    }
    for (const [ck, cv] of Object.entries(archPassives.charValueBonus || {})) {
      if (cv) traitCharValueBonus[ck] = (traitCharValueBonus[ck] || 0) + cv;
    }
  }
  system.archetypePassives = archPassives;

  const wave3Talents = resolveWave3TalentDerived(actor);
  if (wave3Talents.machine > 0) st.machineAP = Math.max(st.machineAP, wave3Talents.machine);
  system.wave3Talents = wave3Talents;
  system.mechadendriteLimitBonus = wave3Talents.mechadendriteLimitBonus || 0;

  const combatTraits = resolveCombatTraits(actor, { chars });
  if (combatTraits.cultAmbushInitBonus && !((globalThis.game?.combat?.round ?? 0) >= 2)) {
    st.traitInitMod += combatTraits.cultAmbushInitBonus;
  }
  system.combatTraits = combatTraits;

  // ── Пути Азуриана / Воинские Аспекты / Маска Войны, Логис-Данные (ЛД) и Проникающее (Piercing) ─
  // Примечание: unnaturalBonus Путей уже учтён в computePathPassives (armor-stats.mjs), поэтому не дублируем.
  const aeldariPathsFx = actorType === "character" ? resolveAeldariPathPassives(actor) : null;
  if (aeldariPathsFx) {
    if (aeldariPathsFx.initMod) st.traitInitMod += aeldariPathsFx.initMod;
    if (aeldariPathsFx.speedMod) st.traitSpeedMod += aeldariPathsFx.speedMod;
  }
  system.aeldariPathsFx = aeldariPathsFx;
  system.warMask = aeldariPathsFx?.warMask || null;
  system.logisData = resolveLogisDataState(actor);

  const piercingPen = getPiercingPenalties(actor);
  if (piercingPen.spdPenalty) st.traitSpeedMod += piercingPen.spdPenalty;
  system.piercingPenalties = piercingPen;

  // ── Элитные архетипы Wave 5 (Лоялисты/Механикус + Ксеносы/Хаос/Повелители Ночи) ─
  const w5Loyal = actorType === "character" ? resolveLoyalistEliteWave5Derived(actor) : null;
  const w5Other = actorType === "character" ? resolveWave5EliteDerived(actor) : null;
  const w6Pass = actorType === "character" ? resolveWave6CursesSubracesOrigins(actor) : null;
  for (const w of [w5Loyal, w5Other, w6Pass]) {
    if (!w) continue;
    if (w.initMod) st.traitInitMod += w.initMod;
    if (w.speedMod) st.traitSpeedMod += w.speedMod;
    if (w.armourAll) st.traitArmourAll += w.armourAll;
    if (w.woundsBonus) st.traitWoundsBonus += w.woundsBonus;
    if (w.fearDelta) st.mutationFearDelta += w.fearDelta;
    if (w.regen > 0) st.implantRegen = Math.max(st.implantRegen, w.regen);
    if (w.extraReactions || w.reactionsMod) st.itemReactionsMod += (w.extraReactions || 0) + (w.reactionsMod || 0);
    for (const [ck, cv] of Object.entries(w.charBonus || {})) if (cv) traitCharBonus[ck] = (traitCharBonus[ck] || 0) + cv;
    for (const [ck, cv] of Object.entries(w.charValueBonus || {})) if (cv) traitCharValueBonus[ck] = (traitCharValueBonus[ck] || 0) + cv;
  }
  system.wave5Elites = { loyalist: w5Loyal, other: w5Other };
  system.wave6Passives = w6Pass;
  system.necroReactions = listActorNecroReactions(actor);

  // ── Разрешение Natural Armour vs Machine ─────────────────────────────────
  const hasTermOrExo = buckets.equippedArmor.some(i => {
    const s = i.system;
    return s.armorType === "terminator" || s.armorType === "exosuit"
      || s.apSecond?.kind === "super"
      || RE_TERM_EXO.test(String(i.name || ""));
  });
  ({ machineAP: st.machineAP, natArmourAP: st.natArmourAP } = chaosNaturalArmor(ctx, st.machineAP, st.natArmourAP));
  st.natArmourAP = xenosNaturalArmor(ctx, st.natArmourAP);
  const effMachineAP = hasTermOrExo ? Math.min(3, st.machineAP) : st.machineAP;
  // Развалина Друкхари (Wrack's Body, Ответвления #131): броня Machine и Natural Armour складывается.
  const stacksNatAndMachine = system.subrace === "wrack"
    || buckets.trait.some(i => (
      i.system?.effects?.stacksNaturalArmourWithMachine
      || i.system?.stacksNaturalArmourWithMachine
      || RE_WRACK_BODY.test(String(i.name || ""))
    ));
  for (let i = 0; i < LOC_KEYS.length; i++) {
    const k = LOC_KEYS[i];
    const locNat = Math.max(st.natArmourAP, natArmourLoc[k] || 0);
    const locBonus = stacksNatAndMachine
      ? (locNat + effMachineAP)
      : Math.max(locNat, effMachineAP);
    traitArmorLoc[k] += locBonus;
  }

  // ── Окостенелый Двигатель Best #2: без брони с AP > 3 поднимает Unnatural T с (+2) до (+4) ─
  if (st.implantOssifiedUnarmoredUnnatT) {
    const hasHeavyArmor = buckets.equippedArmor.some(a => {
      const s = a.system || {};
      return Math.max(Number(s.head) || 0, Number(s.body) || 0, Number(s.leftArm) || 0, Number(s.rightArm) || 0, Number(s.leftLeg) || 0, Number(s.rightLeg) || 0) > 3;
    });
    if (!hasHeavyArmor) {
      traitCharBonus.t = (traitCharBonus.t || 0) + 2;
    }
  }

  // ── Имплантные флаги на системе (Регенерация, Пария, Пси-защита, Авто-эффекты хода) ─
  system.implantRegen             = st.implantRegen;
  system.implantRegenMod          = st.implantRegenMod;
  system.implantBlocksPsy         = st.implantBlocksPsy;
  system.implantPariah            = st.implantPariah;
  system.implantPsyResistBonus    = st.implantPsyResistBonus;
  system.implantGrantsPsychicHood = st.implantGrantsPsychicHood;
  system.implantImmuneBleeding    = st.implantImmuneBleeding;
  system.implantImmuneBurnPanic   = st.implantImmuneBurnPanic;
  system.implantAutoClearStun     = st.implantAutoClearStun;
  system.implantPainLimitTb       = st.implantPainLimitTb;
  const isNaturalPariah = system.subrace === "pariah"
    || buckets.trait.some(i => {
      const nm = String(i.name || "").trim();
      return RE_PARIAH_TRAIT.test(nm) && !RE_NON_PARIAH_TRAIT.test(nm);
    });
  if (st.implantPariah || isNaturalPariah) system.isBlank = true;
  if (st.mutationFearDelta > 0) st.traitFearRating = Math.min(4, Math.max(1, st.traitFearRating + st.mutationFearDelta));
  system.mutationAblativeMax = st.mutationAblativeMax;
  if (st.mutationAblativeMax > 0) {
    const mutAblUsed = Math.max(0, Math.min(st.mutationAblativeMax, Number(_getFlag(actor, "warhammer-dbc", "mutationAblativeUsed")) || 0));
    system.mutationAblative = {
      max: st.mutationAblativeMax,
      used: mutAblUsed,
      cur: Math.max(0, st.mutationAblativeMax - mutAblUsed),
      regen: st.mutationAblativeRegen
    };
  } else {
    system.mutationAblative = null;
  }

  // ── Фреймы Механикум (Доминус −20 A пешком, Максимус +5⚡, Лексмеханик −2⚡, Эксплоратор −20 Комп.) ─
  if (frameState.dominusAgPenalty) {
    traitCharValueBonus.ag = (traitCharValueBonus.ag || 0) + frameState.dominusAgPenalty;
  }
  st.implantEnergyMax += frameState.energyMaxMod;
  st.implantCompBonus += frameState.compBonusMod;
  system.frameState = frameState;

  system.traitCharBonus      = traitCharBonus;
  system.daemonicTb          = st.daemonicTb;
  system.traitCharValueBonus = traitCharValueBonus;
  const nlClaw = _getFlag(actor, "warhammer-dbc", "nlClaw");
  const activeCombatId = globalThis.game?.combat?.id || null;
  const clawValid = Boolean(nlClaw?.fearBonus) && (!globalThis.game?.combats || (activeCombatId && (!nlClaw.cid || nlClaw.cid === activeCombatId)));
  const clawFear = clawValid ? (Number(nlClaw.fearBonus) || 0) : 0;
  const applyClawFear = (base) => (clawFear > 0 ? Math.max(base, Math.min(4, base + clawFear)) : base);
  system.fearRating     = applyClawFear(st.traitFearRating);
  system.talentInitMod  = st.traitInitMod;
  system.traitSpeedMod  = st.traitSpeedMod;

  system.extraRuneSlots = st.extraRuneSlots;
  system.sleepInArmor = st.sleepInArmor;
  system.armorPhaseActive = st.armorPhaseActive;

  Object.assign(ctx, {
    frameState,
    traitCharBonus,
    traitCharValueBonus,
    traitArmourAll: st.traitArmourAll,
    traitArmorLoc,
    traitTbLoc,
    traitFearRating: st.traitFearRating,
    clawFear,
    applyClawFear,
    traitSizeMod: st.traitSizeMod,
    traitSizeCategory: st.traitSizeCategory,
    traitSizeMin: st.traitSizeMin,
    traitInitMod: st.traitInitMod,
    traitSpeedMod: st.traitSpeedMod,
    traitWoundsBonus: st.traitWoundsBonus,
    hasFortitudeOmen: st.hasFortitudeOmen,
    implantEnergyMax: st.implantEnergyMax,
    implantCogRegenBonus: st.implantCogRegenBonus,
    implantCompBonus: st.implantCompBonus,
    techFocusInstalled,
    implantRegen: st.implantRegen,
    implantRegenMod: st.implantRegenMod,
    implantTbMult: st.implantTbMult,
    implantProtectiveTb: st.implantProtectiveTb,
    implantHalfTbAp: st.implantHalfTbAp,
    implantSuperAP,
    implantVsType,
    implantVsSub,
    implantImmuneFl: st.implantImmuneFl,
    implantHalfFlPostSoak: st.implantHalfFlPostSoak,
    implantImmuneBleeding: st.implantImmuneBleeding,
    implantImmuneBurnPanic: st.implantImmuneBurnPanic,
    implantAutoClearStun: st.implantAutoClearStun,
    implantBlocksPsy: st.implantBlocksPsy,
    implantPariah: st.implantPariah,
    implantPsyResistBonus: st.implantPsyResistBonus,
    implantGrantsPsychicHood: st.implantGrantsPsychicHood,
    implantHaywireReduce: st.implantHaywireReduce,
    implantArmorAgReduce: st.implantArmorAgReduce,
    implantArmorMaxAgBonus: st.implantArmorMaxAgBonus,
    implantPainLimitTb: st.implantPainLimitTb,
    implantRearApBonus: st.implantRearApBonus,
    implantRearTbBonus: st.implantRearTbBonus,
    implantCritHeadMod: st.implantCritHeadMod,
    implantCritBodyMod: st.implantCritBodyMod,
    implantCritLimbsMod: st.implantCritLimbsMod,
    implantCritIxMod: st.implantCritIxMod,
    implantCritRMod: st.implantCritRMod,
    implantIgnoreHeadCrit: st.implantIgnoreHeadCrit,
    implantIgnoreHeadCritMax: st.implantIgnoreHeadCritMax,
    implantHollowBonesCritMod: st.implantHollowBonesCritMod,
    implantHollowBonesCritReduce: st.implantHollowBonesCritReduce,
    implantWraithboneLimbs,
    itemFlyerRating: st.itemFlyerRating,
    itemFlyerAgMult: st.itemFlyerAgMult,
    itemReactionsMod: st.itemReactionsMod,
    sustainedSelfPowers,
    sustainedTechPowers,
    sustainedPsyPreEvals,
    sustainedTechPreEvals,
    preCharTotals: st.preCharTotals,
    diseaseAcrobaticsMod,
    diseaseApAllPenalty,
    hrAstartes
  });
}
