import { hasSanguineSight } from "../../elite/night-support.mjs";
import { bloodDancer } from "../../elite/wych.mjs";
import { xenosRangedStat } from "../../elite/xenos-passives.mjs";
// module/sheets/character/attack-calc.mjs
// Чистые расчёты атаки: бонус Прицеливания, зоны дистанции и модель данных диалога атаки.

import { talentAttackContext } from "../../constants/talent-mechanics.mjs";
import { resolveCombatTraits } from "../../constants/combat-traits-mechanics.mjs";
import { applyFeralOldWays, deathWorldNoSurprise, fortressRangedHatredMods } from "../../combat/attack/profile.mjs";
import { effectiveClip, effectiveRange, effectiveRoF, getModEffects, mergeWeaponPropEntries, mergePropEntry } from "../../combat/weapon-mods.mjs";
import { aggregateAuto, resolveWeaponPropsList } from "../../combat/weapon-properties.mjs";
import { GRIPS, MELEE_STANCES, checkMeleeTechnique, gripEffects, resolveWeaponGrips } from "../../constants/combat.mjs";
import { VEHICLE_AIM_TARGETS } from "../../constants/vehicle.mjs";
import { qualityEffects, applyDamageFormulaMod } from "../../constants/quality.mjs";
import { getCommandModifiers } from "../../combat/command.mjs";
import { unitToMetersFactor } from "../../combat/tactical-geometry.mjs";
import { computeAimBonus, computeTargetAttackModifiers, activePrism } from "../../combat/target-modifiers.mjs";
import { vehicleTargetAttackMods } from "../../combat/vehicle-defense.mjs";
import { matchesAspectPath, missingAspectArmors } from "../../constants/aspect-path.mjs";
import { esc } from "../../helpers/html.mjs";

export { computeAimBonus };

/**
 * Единые границы полос дистанции (стр. 35): Короткая = ≤ ceil(effRng / 2).
 * Используется и в подписях шкалы диалога, и в автоподборе зоны по расстоянию между токенами.
 */
export function computeRangeZones(effRng, pbRange = 3, wp = {}) {
  const shortMax = Math.ceil(effRng / 2);
  const exPen = wp?.gyroStabilized ? "−10" : "−30";
  return {
    pbMax: pbRange,
    shortMax,
    combatMax: effRng,
    longMax: effRng * 2,
    extremeMax: effRng * 3,
    zones: [
      ["pb", "В упор",    `≤${pbRange} м`,    "+30"],
      ["sh", "Короткая",  `≤${shortMax} м`,   "+10"],
      ["cb", "Боевая",    `≤${effRng} м`,     "±0"],
      ["lg", "Дальняя",   `≤${effRng * 2} м`, "−10"],
      ["ex", "Экстрем.",  `≤${effRng * 3} м`, exPen]
    ]
  };
}

/** Классификация дистанции `d` (в метрах) по тем же порогам, что и `computeRangeZones`. */
export function classifyRangeDistance(d, effRng, pbRange = 3) {
  const shortMax = Math.ceil(effRng / 2);
  if (d <= pbRange) return "pb";
  if (d <= shortMax) return "sh";
  if (d <= effRng) return "cb";
  if (d <= effRng * 2) return "lg";
  if (d <= effRng * 3) return "ex";
  return "out";
}

/** Собирает модель диалога атаки из актора, предмета, цели и techniqueOpts. */
export function buildAttackDialogModel(sheet, item, techniqueOpts = {}, attackTargets = null) {
  const actor = sheet.actor;
  const sys = item.system;
  const forceMelee = !!techniqueOpts.forceMelee;
  const isThrown = sys.weaponClass === "thrown" && !forceMelee && !techniqueOpts.techniqueLabel;
  const isGrenade = isThrown && sys.weaponType === "grenade";
  const isMelee = sys.weaponClass === "melee" || (sys.weaponClass === "thrown" && !isThrown) || forceMelee;
  const charKey = isMelee ? "ws" : xenosRangedStat(actor, item);

  const gripList = isMelee ? resolveWeaponGrips(item) : [];
  const primGrip = gripList[0] || "";
  const gripKey = techniqueOpts.gripKey
    ?? item.getFlag?.("warhammer-dbc", "hudGrip")
    ?? primGrip;
  const gripDef = GRIPS[gripKey] ? gripEffects(gripKey, gripKey !== primGrip) : null;
  const atkProfiles = Array.isArray(sys.profiles) ? sys.profiles : [];
  let profIdx = techniqueOpts.profileIdx;
  if (profIdx === undefined || profIdx === null) profIdx = item.getFlag?.("warhammer-dbc", "hudProfile");
  profIdx = Number.isFinite(Number(profIdx)) ? Number(profIdx) : -1;
  const atkProfile = (profIdx >= 0) ? (atkProfiles[profIdx] || null) : null;
  const dcDashActive = Boolean(techniqueOpts.dcDashStrike || (Array.isArray(techniqueOpts.talentToggles) && techniqueOpts.talentToggles.includes("dc-dash-strike")));
  const gripWs = (gripKey === "Об" && (techniqueOpts.techKey === "thrust" || dcDashActive)) ? 0 : (gripDef ? gripDef.ws : 0);
  const attackNote = [
    atkProfile ? `Профиль: ${esc(atkProfile.label || "доп.")}${atkProfile.damage ? ` (${esc(atkProfile.damage)})` : ""}` : "",
    gripDef ? `Хват: ${esc(gripDef.label)}${gripDef.ws ? ` · WS ${gripDef.ws >= 0 ? "+" : ""}${gripDef.ws}` : ""}${gripDef.dmgFlat ? ` · урон ${gripDef.dmgFlat >= 0 ? "+" : ""}${gripDef.dmgFlat}` : ""}${gripDef.sbHalf ? " · ½S.b" : ""} — ${esc(gripDef.note)}` : ""
  ].filter(Boolean).join("<br>");

  const modFx = getModEffects(actor, item);
  const loadedAmmo = (!isMelee && sys.loadedAmmoId) ? actor.items.get(sys.loadedAmmoId) : null;
  const ammoSys = loadedAmmo?.system;
  const propSource = (atkProfile && Array.isArray(atkProfile.weaponProps) && atkProfile.weaponProps.length)
    ? { ...item, type: item.type, name: item.name, folder: item.folder, system: { ...sys, weaponProps: atkProfile.weaponProps } }
    : item;
  const entries = mergeWeaponPropEntries(propSource, modFx, loadedAmmo);
  applyFeralOldWays(entries, actor);
  if (isMelee && bloodDancer(actor,item)) mergePropEntry(entries, "powerField");
  const wProps = resolveWeaponPropsList(entries);
  const wp = aggregateAuto(wProps);
  const tCtx = talentAttackContext(actor, item, { isMelee, techniqueOpts });
  const qAuto = qualityEffects(item).auto;
  const qTestMod = isMelee ? (qAuto.testMod || 0) : 0;
  const meleeQualityMod = qAuto.testMod || 0;
  const wpAttackMod = (wp.attackMod || 0) + (modFx.attackMod || 0) + qTestMod;
  const wantShortBox = !isMelee && (wp.meltaShort || wp.scatter);
  const wantMaximal = !isMelee && wp.maximal;

  // ── Автоматизация свойств оружия в окне атаки (Witch's Edge, Prisma, Crunch, Aspect) ──
  if (isMelee && wp.witchsEdge) {
    const hasSeerSec = actor?.items?.some?.(i => i.type === "talent" && /Secrets of the Seer|Секреты Видящих/i.test(i.name || ""));
    if (!hasSeerSec) {
      tCtx.notes.push("Колдовское Лезвие: требуется талант «Секреты Видящих» (Secrets of the Seer).");
    }
    tCtx.toggles.push({
      key: "wp-witchs-edge-martial",
      label: "Колдовское Лезвие: боевой режим (Dueling, Reinforced, Power Field, Precise, Mighty вместо +бPR Force)"
    });
  }
  if (!isMelee && wp.prismaRating > 0) {
    const hasSpectreEx = actor?.items?.some?.(i => i.type === "talent" && /Exarch of the Shadow Spectres|Экзарх Теневых Фантомов/i.test(i.name || ""));
    const maxP = wp.prismaRating + (hasSpectreEx ? 1 : 0);
    tCtx.toggles.push({
      key: "wp-prisma-max",
      label: `Призма (макс. заряд ${maxP}): +1d10 урона, +4 Проб. (Крит/Экстр. +${Math.floor(maxP / 2)})`
    });
  }
  if (isMelee && wp.crunch) {
    const keepsFullSb = /Скорпионья Клешня/i.test(String(item.name || ""));
    tCtx.toggles.push({
      key: "wp-crunch",
      label: keepsFullSb
        ? "Хруст (в Борьбе): свободное автопопадание (Скорпионья Клешня сохраняет полный S.b)"
        : "Хруст (в Борьбе): свободное автопопадание (S.b ÷ 2 ▲)"
    });
  }

  const stance = actor.system.meleeStance || "standard";
  const stanceDef = MELEE_STANCES[stance];
  const meleeStanceBonus = stanceDef?.wsBonus ?? 0;
  const stanceBonus = isMelee ? meleeStanceBonus : 0;

  const ammoAtkMod = ammoSys?.attackMod ?? 0;
  const targets = [...(attackTargets ?? game.user?.targets ?? [])];
  const targetTok = targets[0] || null;
  const tgtActor = targetTok?.actor ?? null;
  const prism = !isMelee && activePrism(tgtActor);
  const origin = prism && (actor.token?.object || actor.getActiveTokens?.()[0]);
  const prismRange = origin?.center && targetTok?.center && globalThis.canvas?.grid?.measurePath
    ? canvas.grid.measurePath([origin.center, targetTok.center]).distance * unitToMetersFactor(canvas.scene?.grid?.units) : null;
  const extraAimMod = (prism ? 0 : (modFx.aimMod || 0)) + (!isMelee ? (Number(ammoSys?.aimMod) || 0) : 0);
  const currentAiming = actor.system.aiming || "none";
  const sightsActive = !prism && (currentAiming !== "none" || Boolean(modFx.sightsWithoutAim));
  const aimingBonus = (!prism && currentAiming === "none" && modFx.sightsWithoutAim && (Number(modFx.aimMod) || 0) > 0)
    ? Number(modFx.aimMod)
    : computeAimBonus(currentAiming, wp, isMelee ? "melee" : "single", { extraAimMod });

  const tgtIsVehicle = tgtActor?.type === "vehicle";
  const tgtDeathWorld = deathWorldNoSurprise(tgtActor);
  const tgtJointAimMod = tgtActor?.system?.armorQualityMods?.jointAimMod ?? 0;
  const tgtHeadAimMod  = tgtActor?.system?.armorQualityMods?.headAimMod ?? 0;
  const isLaserAttack = !isMelee && (
    String((!isMelee && ammoSys?.damageSubtype) || modFx.damageSubtype || atkProfile?.damageSubtype || sys.damageSubtype || "").toLowerCase() === "ls"
    || sys.weaponType === "laser" || sys.weaponType === "las"
  );
  const vehDef = tgtIsVehicle
    ? vehicleTargetAttackMods(tgtActor, { isMelee, isPointBlank: false, isLaser: isLaserAttack })
    : { hitMods: [], sizeDelta: 0, blockAim: false, blockCalledShot: false, notes: [] };
  const noAimEffective = !!(wp.noAim || vehDef.blockAim);

  const techBonus = techniqueOpts.extraBonus ?? 0;
  const charBase = (actor.system.characteristics[charKey]?.total ?? 0) + (sys.attackBonus || 0) + wpAttackMod + gripWs;
  const charVal = charBase + techBonus + stanceBonus + (noAimEffective ? 0 : aimingBonus) + ammoAtkMod;

  const hasFatigue = (actor.system.fatigue?.value ?? 0) >= 1;
  const fatiguePen = sheet._getFatiguePenalty(charKey);

  const effMagMax = effectiveClip(item, modFx, isMelee ? null : loadedAmmo);
  const { single: effRofSingle, semi: effRofSemi, full: effRofFull } = effectiveRoF(item, modFx, isMelee ? null : loadedAmmo);

  const rofModes = [];
  if (isMelee) {
    if (techniqueOpts.isBase) {
      rofModes.push({ value: techniqueOpts.baseKey || "melee", label: `${techniqueOpts.techniqueLabel} (учтено в приёме)`, bonus: 0 });
    } else {
      const cantCharge = !!actor.system.conditions?.prone || stance === "rapidstrike";
      const allMeleeBases = [
        { value: "melee",   label: "Стандартная атака (+10)",              bonus: 10 },
        ...(!cantCharge ? [{ value: "charge", label: "Натиск (+20, движение ≥4м)", bonus: 20 }] : []),
        { value: "allout",  label: "Полная атака (+30, без Физ. Избеганий)", bonus: 30 },
        { value: "careful", label: "Осторожная атака (−10, Избегания +10)",  bonus: -10 },
        { value: "free",    label: "Свободная атака (±0)",                   bonus: 0 }
      ];
      const allowed = Array.isArray(techniqueOpts.allowedBases) && techniqueOpts.allowedBases.length
        ? new Set(techniqueOpts.allowedBases) : null;
      for (const m of allMeleeBases) if (!allowed || allowed.has(m.value)) rofModes.push(m);
    }
  } else if (isThrown) {
    const sbT = actor.system.characteristics.s?.bonus ?? 0;
    rofModes.push({ value: "throw", label: `Бросок (BS, Rng ${sbT * 3} м)`, bonus: 0 });
    rofModes.push({ value: "melee", label: "Рукопашная: Стандартная атака (WS +10)", bonus: 10, char: "ws" });
    if (!actor.system.conditions?.prone && stance !== "rapidstrike") {
      rofModes.push({ value: "charge", label: "Рукопашная: Натиск (WS +20)", bonus: 20, char: "ws" });
    }
  } else {
    const fmtRofBon = (n) => (n > 0 ? `+${n}` : n < 0 ? `${n}` : "±0");
    const singleBon = 10 + (modFx.singleShotMod || 0);
    const semiBon = 0 + (modFx.semiMod || 0) + (Number(ammoSys?.semiMod) || 0);
    const fullBon = -10 + (modFx.fullMod || 0) + (Number(ammoSys?.fullMod) || 0);
    if (effRofSingle > 0) rofModes.push({ value: "single", label: `Одиночный выстрел (${fmtRofBon(singleBon)})`, bonus: singleBon });
    if (effRofSemi > 0)   rofModes.push({ value: "semi",   label: `Короткая очередь (${fmtRofBon(semiBon)}, ${effRofSemi} выстр.)`, bonus: semiBon });
    if (effRofFull > 0)   rofModes.push({ value: "full",   label: `Длинная очередь (${fmtRofBon(fullBon)}, ${effRofFull} выстр.)`, bonus: fullBon });
    if (effRofSemi >= 3)  rofModes.push({ value: "wideSemi", label: `Широкая короткая (${fmtRofBon(semiBon)}, до ${effRofSemi - 2} поп., Укл. −20)`, bonus: semiBon });
    if (effRofFull >= 3)  rofModes.push({ value: "wideFull", label: `Широкая длинная (${fmtRofBon(fullBon)}, до ${effRofFull - 2} поп., Укл. −20)`, bonus: fullBon });
    if (effRofSemi > 0 || effRofFull > 0) rofModes.push({ value: "suppression", label: "Стрельба на подавление (−20)", bonus: -20 });
  }

  const csMod = wp.calledShotMod || 0;
  let aimTargets = tgtIsVehicle
    ? [
        ...VEHICLE_AIM_TARGETS.map(t => ({ value: t.value, label: t.label, penalty: t.penalty, vehiclePart: t.part })),
        ...(isMelee && !tgtActor.system?.derived?.walker
          ? [{ value: "weakspot", label: "Уязвимые места → Корма (−20)", penalty: -20, vehiclePart: "Корпус", forceRear: true }]
          : [])
      ]
    : [
        { value: "",      label: "— Без прицела —", penalty: 0 },
        { value: "torso", label: "Торс (−10)",      penalty: -10 },
        { value: "leg",   label: "Нога (−15)",      penalty: -15 },
        { value: "arm",   label: "Рука (−20)",      penalty: -20 },
        { value: "head",  label: tgtHeadAimMod ? `Голова (${-20 + tgtHeadAimMod})` : "Голова (−20)", penalty: -20 + tgtHeadAimMod },
        { value: "joint", label: "Сочленение/Шея",  penalty: -40 + tgtJointAimMod, precise: true },
        { value: "eye",   label: "Глаз",            penalty: -50 + tgtJointAimMod, precise: true }
      ];
  if (wp.synaptic && !isMelee && !tgtIsVehicle) for (const t of aimTargets) {
    if (["head","joint"].includes(t.value)) {
      t.penalty += 10;
      t.label = (t.value === "head" ? "Голова" : "Сочленение/Шея") + " (" + t.penalty + ")";
    }
  }
  if (prismRange > 10 || wp.noCalledShot || techniqueOpts.noCalledShot || vehDef.blockCalledShot) {
    aimTargets = [aimTargets[0]];
  } else if (techniqueOpts.forceHead) {
    aimTargets = [{ value: "head", label: "Голова (в приёме)", penalty: 0 }];
  }
  const totalAimReduce = (tCtx.aimReduce || 0) + (modFx.calledShotMod || 0);
  if (!techniqueOpts.forceHead) {
    for (const t of aimTargets) {
      if (!t.value) continue;
      if (totalAimReduce) {
        t.penalty = totalAimReduce > 0 ? Math.min(0, t.penalty + totalAimReduce) : (t.penalty + totalAimReduce);
      }
      // Precise (+20) / Eldar Precise (+20 как Precise и дополнительно +20 по Сочленениям = итого +40 по Сочленениям).
      if (t.precise && csMod) {
        t.penalty = Math.min(0, t.penalty + csMod);
      }
      if (t.value === "joint") {
        if (wp.eldarPrecise) t.penalty = Math.min(0, t.penalty + 20);
        if (tCtx.jointAimMod) t.penalty = Math.min(0, t.penalty + tCtx.jointAimMod);
        if (tCtx.noJointPenalty) t.penalty = 0;
      } else if (t.value === "eye" && tCtx.eyeAimMod) {
        t.penalty = Math.min(0, t.penalty + tCtx.eyeAimMod);
      } else if (t.value === "head" && tCtx.headAimMod) {
        t.penalty = Math.min(0, t.penalty + tCtx.headAimMod);
      }
    }
  }

  const tgtCond = tgtActor?.system?.conditions || {};
  const tgtStance = MELEE_STANCES[tgtActor?.system?.meleeStance || "standard"];
  const isEncumbered = (Number(actor.system.encumbrance?.current) || 0) > (Number(actor.system.encumbrance?.max) || Infinity);
  const tgtMods = computeTargetAttackModifiers(tgtActor, { isMelee, pointBlank: false, wp, vehDef: tgtIsVehicle ? vehDef : null });
  const tgtSize = tgtMods.tgtSize;
  const tgtHelpless = tgtMods.helpless;
  const tgtNimbleFx = tgtMods.nimble;
  const tgtNimble = tgtNimbleFx.rawValue;
  const tgtHolo = tgtMods.holoMod !== 0;
  const tgtClone = Math.abs(tgtMods.cloneMod);
  const effTgtSize = tgtMods.effTgtSize;
  const postHoloRawSize = tgtMods.postHoloRawSize;
  const vehSizeDeltaMod = tgtMods.vehSizeDeltaMod;

  const commonMods = [
    ...vehDef.hitMods.map(m => ({ vehKey: m.key, label: m.label, value: m.mod, autoCheck: m.auto })),
    ...(vehSizeDeltaMod !== 0 ? [{ vehKey: "veh_holo_size", label: `Поле цели: Размер ${vehDef.sizeDelta}`, value: vehSizeDeltaMod, autoCheck: true }] : []),
    ...(tgtHolo ? [{ label: "Голо-Поле Эльдар цели (Holo-Field)", value: -20, autoCheck: true }] : []),
    ...(tgtClone > 0 ? [{ label: `Клонирующее Поле цели (−${tgtClone})`, value: -tgtClone, autoCheck: true }] : []),
    ...(tgtMods.ctRangedEntries || []).map(e => ({ label: e.label, value: e.mod, autoCheck: e.auto, note: e.note })),
    ...(!isMelee && wp.impulse ? [{ label: "Импульсное (очередь; ×2 без движения)", value: 10 }] : []),
    ...(tgtNimbleFx.value > 0 ? [{ label: `Цель Проворна (Nimble ${tgtNimbleFx.value})`, value: -tgtNimbleFx.value, autoCheck: true }] : []),
    ...(tgtNimble > 0 && tgtNimbleFx.suppressed ? [{ label: `Nimble ${tgtNimble} цели снят (Оглушена/Беспомощна)`, value: 0 }] : []),
    ...(!tgtNimble && tgtNimbleFx.base && tgtNimbleFx.note ? [{ label: `Nimble цели снят: ${tgtNimbleFx.note}`, value: 0 }] : []),
    ...(effTgtSize ? [{ label: `Размер цели ${effTgtSize > 0 ? "+" : ""}${effTgtSize}`, value: effTgtSize * 10, autoCheck: true }] : []),
    { label: "Усталость", value: -10, autoCheck: hasFatigue && fatiguePen !== 0 },
    { label: "Перевес", value: -10, autoCheck: isEncumbered },
    ...(!isMelee ? [{ label: "Слабый свет", value: -10 }] : []),
    { label: "Дым / туман", value: hasSanguineSight(actor) ? 0 : isMelee ? -10 : -20 },
    { label: "Тьма", value: isMelee ? -20 : -30 },
    { label: "Ослеплён", value: isMelee ? -30 : -99, autofail: !isMelee, autoCheck: !!actor.system.conditions?.blinded },
    ...(isMelee ? [{ label: "Сам лежит", value: -20, autoCheck: !!actor.system.conditions?.prone }] : []),
    { label: "Цель лежит", value: isMelee ? 20 : -20, autoCheck: !!tgtCond.prone, proneTgt: !isMelee },
    { label: "Цель бежит", value: isMelee ? 20 : -20 },
    { label: "Цель Оглушена", value: 20, autoCheck: !!tgtCond.stunned },
    tgtDeathWorld
      ? { label: "Цель Врасплох", value: 0, note: "Паранойя Выжившего (Мир смерти): без +30" }
      : { label: "Цель Врасплох", value: 30 },
    ...(!isMelee ? [{ label: "Цель Беспомощна", value: 30, autoCheck: tgtHelpless }] : []),
    { label: "Скрытая атака", value: 30, note: "цель не знает" }
  ];

  // Проверка свойства Aspect (X) у оружия (−30) и надетой брони (−20) без нужного Пути Аэльдари.
  let aspectMissingLabel = "";
  if (wp.aspect) {
    const specTxt = String(sys.special || "");
    const mAsp = specTxt.match(/Aspect\s*:\s*([^.;\n]+)/i);
    const reqPathRaw = (mAsp?.[1] || "").trim();
    const hasAdaptMod = actor?.items?.some?.(i => i.type === "weaponMod" && i.system?.installedOn === item.id && /Адаптац|Adapt/i.test(i.name || ""));
    if (reqPathRaw && !hasAdaptMod && !matchesAspectPath(actor, reqPathRaw)) {
      aspectMissingLabel = reqPathRaw;
    }
  }
  const missingAspectArmorList = missingAspectArmors(actor);
  const aspectArmorMissingLabel = missingAspectArmorList.length ? missingAspectArmorList[0].reqPath : "";
  const eqArmorsForAtk = (actor?.items || []).filter?.(i => i?.type === "armor" && i.system?.equipped) || [];
  const hasChampionRobe = eqArmorsForAtk.some(a => /Роба\s+Чемпиона|Champion.?s\s+Robe/i.test(String(a.name || "")));
  const hasSoulWardenPlate = eqArmorsForAtk.some(a => /Пластина\s+Стража\s+Душ|Soul\s*Warden/i.test(String(a.name || "")));
  const actorSbEff = Math.max(
    actor.system?.characteristics?.s?.bonus ?? 0,
    actor.items?.some?.(i => i.type === "talent" && /Eldanesh Technique|Техника Эльданеша/i.test(i.name || ""))
      ? (actor.system?.characteristics?.ag?.bonus ?? 0)
      : 0
  );
  const recoilShortfall = (!isMelee && wp.recoilRating > 0 && actorSbEff < wp.recoilRating) ? (wp.recoilRating - actorSbEff) : 0;
  const drawShortfall = (!isMelee && wp.drawMin > 0 && actorSbEff < wp.drawMin) ? (wp.drawMin - actorSbEff) : 0;

  const isBladeWeapon = isMelee && (
    sys.weaponType === "blade"
    || /меч|клинок|нож|кинжал|сабл|кл[эе]йв|шпаг|рапир|катана|топор|коса|гладиус|фальшион|лезви|blade|sword|knife|dagger|glaive|klaive/i.test(String(item.name || ""))
  );
  const tgtSpikedVsBlade = Boolean(isBladeWeapon && tgtActor?.system?.absorption?.spikedArmor);

  const specificMods = isMelee ? [
    ...(wp.stepByStep ? [{ label: "Шаг За Шагом (продолжение ближнего боя)", value: 10 }] : []),
    ...(wp.duelingWeapon ? [{ label: "Дуэлянтское (дуэль 1 на 1)", value: 5 }] : []),
    ...(tgtSpikedVsBlade ? [{ label: "Шипы цели (атака клинком)", value: 10, autoCheck: true }] : []),
    ...(aspectMissingLabel ? [{ label: `Аспект (${aspectMissingLabel}): нет нужного Пути`, value: -30, autoCheck: true }] : []),
    ...(aspectArmorMissingLabel ? [{ label: `Броня Аспекта (${aspectArmorMissingLabel}): нет нужного Пути`, value: -20, autoCheck: true }] : []),
    ...(hasChampionRobe ? [{ label: "Роба Чемпиона (+10 атака)", value: 10, autoCheck: true }] : []),
    ...(hasSoulWardenPlate ? [{ label: "Пластина Стража Душ (+10 WS/BS)", value: 10, autoCheck: true }] : []),
    { label: "Трудный ландшафт", value: -10 },
    { label: "Очень трудный ландшафт", value: -20 },
    { label: "Числ. перевес 2к1", value: 10 },
    { label: "Числ. перевес 3к1", value: 20 },
    { label: "Положение выше", value: 10 },
    { label: "Более длинное оружие", value: 5 },
    { label: "Бой несколькими руками", value: -20, note: "осн./неосн. рука" },
    ...(tgtStance?.meleeAttackedMod ? [{ label: `Цель: ${tgtStance.label} стойка`, value: tgtStance.meleeAttackedMod, autoCheck: true }] : [])
  ] : [
    ...(aspectMissingLabel ? [{ label: `Аспект (${aspectMissingLabel}): нет нужного Пути`, value: -30, autoCheck: true }] : []),
    ...(aspectArmorMissingLabel ? [{ label: `Броня Аспекта (${aspectArmorMissingLabel}): нет нужного Пути`, value: -20, autoCheck: true }] : []),
    ...(hasChampionRobe ? [{ label: "Роба Чемпиона (+10 атака)", value: 10, autoCheck: true }] : []),
    ...(hasSoulWardenPlate ? [{ label: "Пластина Стража Душ (+10 WS/BS)", value: 10, autoCheck: true }] : []),
    ...(wp.antiAir ? [{ label: "Зенитное (против быстрой / воздушной цели)", value: 20, note: "снимает −20 скорости/высоты" }] : []),
    ...(recoilShortfall > 0 ? [{ label: `Отдача (${wp.recoilRating}): S.b ${actorSbEff} ниже порога`, value: -20, note: "нестабильная стрельба" }] : []),
    ...(drawShortfall > 0 ? [{ label: `Натяжение (${wp.drawMin}): S.b ${actorSbEff} ниже минимума`, value: -20, note: "не хватает силы натянуть лук" }] : []),
    { label: "Подавлен огнём", value: -20, autoCheck: !!actor.system.conditions?.pinned },
    { label: "Стрельба в рукопашную", value: -20 },
    { label: "Дистанция в упор", value: 30 },
    { label: "Короткая дистанция", value: 10 },
    { label: "Боевая дистанция", value: 0 },
    { label: "Дальняя дистанция", value: -10 },
    { label: "Экстремальная дистанция", value: wp.gyroStabilized ? -10 : -30 },
    ...(sys.weaponClass === "heavy" ? [
      { label: "Не закреплено", value: wp.gyroStabilized ? -10 : -30, autoCheck: true, note: "тяжёлое" },
      ...(wp.gyroStabilized ? [] : [{ label: "Двигался в этот Ход", value: -10, note: "тяжёлое" }])
    ] : [])
  ];

  const actorCt = resolveCombatTraits(actor);
  for (const m of specificMods) {
    const zero = (tCtx.range.has("noLongPenalty") && /Дальняя|Экстремальная/.test(m.label))
      || (tCtx.range.has("noTerrain") && /ландшафт/.test(m.label))
      || (tCtx.range.has("noUnbraced") && m.label === "Не закреплено")
      || (actorCt.autoStabilized && !isMelee && sys.weaponClass === "heavy" && (m.label === "Не закреплено" || m.label === "Двигался в этот Ход"));
    if (zero) { m.value = 0; m.note = actorCt.autoStabilized && !isMelee && sys.weaponClass === "heavy" ? "Авто-Стабилизированный" : "Талант"; m.autoCheck = false; continue; }
    if (!isMelee && sightsActive && modFx.ignoreLongRangeAim && /Дальняя|Экстремальная/.test(m.label)) {
      m.value = 0;
      m.note = modFx.sightsWithoutAim ? "Прицел (Порты Авточувств)" : "Прицел";
      m.autoCheck = false;
    }
  }
  if (!isMelee && sightsActive) {
    for (const m of commonMods) {
      if (modFx.ignoreDarknessAim && (m.label === "Слабый свет" || m.label === "Тьма")) {
        m.value = 0;
        m.note = "Прицел (Термальный / Омни)";
        m.autoCheck = false;
      } else if (modFx.ignoreSmokeAim && m.label === "Дым / туман") {
        m.value = 0;
        m.note = "Прицел (Джинн / Омни)";
        m.autoCheck = false;
      } else if (modFx.ignoreSpeedAim && m.label === "Цель бежит" && m.value < 0) {
        m.value = 0;
        m.note = "Предсказатель движения";
        m.autoCheck = false;
      }
    }
  }

  const modConds = Array.isArray(modFx?.condMods) ? modFx.condMods : [];
  const ammoConds = (!isMelee && Array.isArray(ammoSys?.condMods))
    ? ammoSys.condMods.map(c => ({ ...c, source: loadedAmmo?.name || "Боеприпас" }))
    : [];
  const condModList = [...modConds, ...ammoConds];

  const hasBalSet = modFx.balanceSet !== "" && modFx.balanceSet !== null && modFx.balanceSet !== undefined && Number.isFinite(Number(modFx.balanceSet));
  const techOptsBal = {
    balanceMod: hasBalSet
      ? (Number(modFx.balanceSet) - (parseInt(sys.balance ?? 0, 10) || 0))
      : (modFx.balanceMod || 0),
    gripKey
  };
  const swiftChk = (isMelee && !techniqueOpts.techniqueLabel) ? checkMeleeTechnique(actor, "swift", item, techOptsBal) : null;
  const lightChk = (isMelee && !techniqueOpts.techniqueLabel) ? checkMeleeTechnique(actor, "lightning", item, techOptsBal) : null;

  const pbRange = (Number(modFx.pointBlankRange) > 0) ? Number(modFx.pointBlankRange) : 3;
  let atkRange = 0, rngMult = 1, rngAdd = 0, rangeZones = null;
  if (!isMelee && (sys.range > 0 || isThrown)) {
    const er = effectiveRange(actor, item);
    rngMult = er.mult; rngAdd = er.add;
    const effRng = er.eff > 0 ? er.eff : Math.max(0, (actor.system.characteristics.s?.bonus ?? 0) * 3);
    atkRange = effRng;
    if (effRng > 0) rangeZones = computeRangeZones(effRng, pbRange, wp);
  }

  const cmdAtk = getCommandModifiers(actor, { kind: "attack", isMelee });
  const fortressHatredMods = fortressRangedHatredMods(actor, isMelee);

  // Эффективные параметры оружия для шапки диалога (профиль + качество + боеприпас + моды + хват + S.b).
  const effDmgRaw = (atkProfile?.damage || sys.damage || "").trim();
  const flatDmgDelta = (Number(modFx.damageMod ?? modFx.dmgMod) || 0)
    + (!isMelee ? (Number(ammoSys?.damageMod ?? ammoSys?.dmgMod) || 0) : 0)
    + (Number(qAuto.damageMod) || 0)
    + (gripDef?.dmgFlat || 0);
  const effDmgDisp = effDmgRaw
    ? `${applyDamageFormulaMod(effDmgRaw, flatDmgDelta)}${gripDef?.sbHalf ? " (½S.b)" : ""}`
    : "";
  const basePen = atkProfile ? (Number(atkProfile.penetration) || 0) : (Number(sys.penetration) || 0);
  const effPenDisp = Math.max(0, basePen + (Number(modFx.penMod) || 0) + (!isMelee ? (Number(ammoSys?.penetrationMod ?? ammoSys?.penMod) || 0) : 0) + (Number(qAuto.penMod) || 0));

  return {
    actor, item, sys, techniqueOpts,
    forceMelee, isThrown, isGrenade, isMelee, charKey,
    gripList, primGrip, gripKey, gripDef, atkProfiles, profIdx, atkProfile, gripWs, attackNote,
    modFx, loadedAmmo, ammoSys, wProps, wp, tCtx, wpAttackMod, wantShortBox, wantMaximal,
    stance, stanceDef, stanceBonus, meleeStanceBonus, meleeQualityMod,
    ammoAtkMod, extraAimMod, currentAiming, aimingBonus,
    targets, targetTok, tgtActor, tgtIsVehicle, tgtDeathWorld, vehDef,
    techBonus, charVal, hasFatigue, fatiguePen, effMagMax,
    effDmgDisp, effPenDisp,
    rofModes, csMod, aimTargets,
    tgtCond, tgtStance, tgtSize, effTgtSize, tgtHelpless, tgtNimble, tgtNimbleFx, postHoloRawSize,
    commonMods, specificMods, modConds, ammoConds, condModList,
    swiftChk, lightChk, pbRange, atkRange, rngMult, rngAdd, rangeZones,
    cmdAtk, fortressHatredMods
  };
}
