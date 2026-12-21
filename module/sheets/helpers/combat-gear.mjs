// module/sheets/helpers/combat-gear.mjs
// Боевые карточки оружия, силовые щиты и вкладка «Снаряжение» (оружие, броня, моды, инвентарь, импланты).

import { WEAPON_CLASSES, DAMAGE_TYPES, WEAPON_TYPES,
         WEAPON_MOD_GROUPS, ARMOR_MOD_GROUPS }     from "../../constants/items.mjs";
import { MELEE_STANCES, GRIPS, resolveWeaponGrips, gripEffects, gripShortEffect, weaponEffectiveBalance } from "../../constants/combat.mjs";
import { shieldCoverageLabel }                     from "../../combat/hand-shield.mjs";
import { gearNameRu }                              from "../../constants/gear-localization.mjs";
import { effectiveRange, effectiveClip, effectiveRoF, getModEffects } from "../../combat/weapon-mods.mjs";
import {
  qualityEffects,
  applyDamageFormulaMod,
  applyShieldRatingQuality,
  applyShieldOverloadQuality
} from "../../constants/quality.mjs";
import { _buildAmmoModString }                     from "../../helpers/utils.mjs";
import { SHIELD_STATUS }                           from "../../constants/shield-enums.mjs";
import {
  isPowerArmourItem,
  isHelmetCapableArmor,
  isHelmetOffEffective,
  isHelmetModSuppressed,
  HERO_TRANCE_MODES,
  UNKNOWN_ORIGIN_ROLLS
}                                                  from "../../constants/power-armour-history.mjs";
import {
  isHelmetlessEnabled,
  isPowerArmourHistoriesEnabled
}                                                  from "../../helpers/houserules.mjs";
import { buildItemCyberBadges }                    from "../../helpers/noosphere-hacking.mjs";
import { resolveSheetItemIcon }                    from "../../helpers/hud-icons.mjs";
import { resolveHardenedSkinAP }                   from "../../constants/haemonculus-stages.mjs";
import { implantMech, isImplantToggleActive, resolveImplantShieldStats } from "../../constants/implant-mechanics.mjs";
import { equippedArmorShieldEntries }              from "../../constants/drukhari-armor-fields.mjs";

export const IMPL_CAT = {
  mechanicus: "Механикус", mechEnergy: "Механикус", mechFocus: "Механикус",
  mechOther: "Механикус", mechadendrite: "Механикус", bionic: "Бионика",
  cybernetic: "Кибернетика", psybernetic: "Псибернетика", archeotech: "Археотех",
  skitarii: "Скитарии", bioimplant: "Биоимплант", necrodermal: "Гробничная"
};

const IMPL_QUAL = { poor: "Poor.Q", common: "Comm.Q", good: "Good.Q", best: "Best.Q", artisan: "Arts.Q" };

/** Собрать данные силовых щитов и встроенных дефлекторов имплантов (+ врождённые щиты демонов). */
export function buildShieldData(actor) {
  // Собираем щиты из двух источников: предметы forcefield (state в system.*) и
  // импланты со встроенным дефлектором (state в system.shield.*, напр. Боевые Латы).
  const isDaemonActor = actor?.type === "daemon" || actor?.type === "demonPrince";
  const sorcerousOff = Boolean(
    typeof actor?.getFlag === "function"
      ? actor.getFlag("warhammer-dbc", "sorcerousBarrierOff")
      : actor?.flags?.["warhammer-dbc"]?.sorcerousBarrierOff
  );
  const itemList = actor?.items?.contents ?? (Array.isArray(actor?.items) ? actor.items : []);
  const qBoost = Number(actor?.system?.frameState?.qualityBoost) || 0;
  const sources = [];
  for (const i of itemList) {
    if (i.type === "forcefield") sources.push({ item: i, s: i.system, impStats: null });
    else if (
      (i.type === "implant" || i.type === "cybernetic")
      && Boolean(typeof i.getFlag === "function" ? i.getFlag("warhammer-dbc", "installed") : i.flags?.["warhammer-dbc"]?.installed)
    ) {
      const impStats = resolveImplantShieldStats(i, qBoost);
      if (impStats?.enabled) {
        sources.push({ item: i, s: { ...(i.system.shield || {}), ...impStats }, impStats });
      }
    }
  }
  const allShields = sources.map(({ item: i, s, impStats }) => {
    const isSuppressedBarrier = isDaemonActor && sorcerousOff && i.type === "forcefield"
      && /Sorcerous Barrier|Чародейский Барьер/i.test(i.name || "");
    const statusKey = isSuppressedBarrier ? "inactive" : (s.status || "inactive");
    const status = SHIELD_STATUS[statusKey] || SHIELD_STATUS.inactive;
    const isActive = statusKey === "active";
    const qKey = s.quality || i.system.quality || "common";
    const baseMax = Number(s.ratingMax) || 0;
    const baseOv  = Number(s.overloadThreshold) || 0;
    const effMax  = i.type === "forcefield" ? applyShieldRatingQuality(baseMax, baseOv, qKey, i) : baseMax;
    const effOv   = i.type === "forcefield" ? applyShieldOverloadQuality(baseOv, qKey, i) : baseOv;
    const curRat  = isSuppressedBarrier ? 0 : (isActive && impStats ? effMax : (s.currentRating ?? 0));
    return {
      id:                i.id,
      img:               resolveSheetItemIcon(i, actor),
      name:              gearNameRu(i.name),
      isImplant:         i.type === "implant" || i.type === "cybernetic",
      shieldNature:      s.shieldNature       || "technological",
      shieldType:        s.shieldType         || "dome",
      ratingMin:         s.ratingMin          ?? 0,
      ratingMax:         effMax,
      overloadThreshold: effOv,
      isSpecialRating:   s.isSpecialRating    || false,
      currentRating:     curRat,
      isActive,
      equipped:          i.type === "forcefield" ? (isActive && (s.equipped || isActive)) : isActive,
      status:            statusKey,
      statusKey,
      statusLabel:       status.label,
      statusIcon:        status.icon,
      statusCss:         status.css,
      needsRepair:       (statusKey === "overloaded" || statusKey === "damaged"),
      weight:            s.weight             ?? (i.system.weight ?? 0),
      quality:           qKey,
      cyberBadges:       buildItemCyberBadges(i, actor)
    };
  });

  // Щиты надетой брони: встроенный Щит-Дефлектор Лат Инкуба (1–20/–) и активный
  // режим «Защитное поле» друкхарийского генератора. Всегда активны, пока броня
  // надета (режим поля переключается в листе брони), — без кнопки «Выкл».
  const activeStatus = SHIELD_STATUS.active || {};
  for (const e of equippedArmorShieldEntries(itemList)) {
    allShields.push({
      id:                e.item.id,
      img:               resolveSheetItemIcon(e.item, actor),
      name:              `${gearNameRu(e.item.name)} — ${e.shortName}`,
      isImplant:         false,
      isArmorBuiltIn:    true,
      isInnate:          true,
      innateKind:        e.innateKind,
      canToggle:         false,
      innateTip:         e.note,
      shieldNature:      e.shieldNature,
      shieldType:        e.shieldType,
      shieldTypeLabel:   e.shieldTypeLabel,
      ratingMin:         e.ratingMin,
      ratingMax:         e.ratingMax,
      overloadThreshold: e.overloadThreshold,
      isSpecialRating:   false,
      currentRating:     e.ratingMax,
      isActive:          true,
      equipped:          true,
      status:            "active",
      statusKey:         "active",
      statusLabel:       activeStatus.label,
      statusIcon:        activeStatus.icon,
      statusCss:         activeStatus.css,
      needsRepair:       false,
      weight:            "—",
      quality:           e.item.system?.quality || "common",
      cyberBadges:       []
    });
  }

  // Врождённые демонические щиты: Чародейский Барьер (Тзинч 1–35) и Истинная Форма (Сквозной 1–10).
  const innateDaemonShields = [];
  if (isDaemonActor) {
    const alg = actor.system?.allegiance || "undivided";
    const form = actor.system?.form || "trueForm";
    if (alg === "tzeentch" && !sorcerousOff) {
      innateDaemonShields.push({
        id: "innate-sorcerous-barrier",
        name: "Чародейский Барьер (Тзинч)",
        isInnate: true,
        innateKind: "sorcerousBarrier",
        canToggle: true,
        shieldNature: "warp",
        shieldType: "dome",
        shieldTypeLabel: "Купол · Тзинч",
        ratingMin: 1,
        ratingMax: 35,
        currentRating: 35,
        overloadThreshold: 0,
        overloadMax: 35,
        innateTip: "Врождённый неперегружаемый чародейский купол 1–35 (можно отключить, напр. Нуль-полем)",
        isActive: true,
        status: "active",
        statusKey: "active"
      });
    }
    if (form === "trueForm") {
      innateDaemonShields.push({
        id: "innate-true-form-shield",
        name: "Истинная Форма (Сквозной щит)",
        isInnate: true,
        innateKind: "trueForm",
        canToggle: false,
        shieldNature: "warp",
        shieldType: "penetrating",
        shieldTypeLabel: "Сквозной · Истинная Форма",
        ratingMin: 1,
        ratingMax: 10,
        currentRating: 10,
        overloadThreshold: 0,
        overloadMax: 10,
        innateTip: "Активен автоматически, пока демон в Истинной Форме (без перегрузки)",
        isActive: true,
        status: "active",
        statusKey: "active"
      });
    }
  }

  const activeRaw = allShields
    .filter(s => s.isActive)
    .sort((a, b) => (b.currentRating ?? 0) - (a.currentRating ?? 0))[0] || null;
  const bestInnate = innateDaemonShields[0] || null;
  let activeShield = activeRaw
    ? { ...activeRaw, overloadMax: activeRaw.currentRating + activeRaw.overloadThreshold }
    : null;
  if (bestInnate && (!activeShield || (activeShield.currentRating ?? 0) < bestInnate.currentRating)) {
    activeShield = bestInnate;
  }

  const inactiveShields = allShields.filter(s => s.status === "inactive");

  return { gearForcefields: allShields, activeShield, inactiveShields, innateDaemonShields };
}

/** Заполнить контекст боевых карточек оружия для вкладки «Бой». */
export function applyCombatWeaponsContext(context, actor, system, allItems) {
  const equippedWeapons = [];
  const ammoItems = [];
  for (const i of allItems) {
    if (i.type === "weapon" && i.system.equipped) equippedWeapons.push(i);
    else if (i.type === "ammo") ammoItems.push(i);
  }

  const makeCombatWeapon = (i) => {
    const s        = i.system;
    const melee    = s.weaponClass === "melee";
    const isThrown = s.weaponClass === "thrown";
    const ck       = melee ? "ws" : "bs";
    const stance   = system.meleeStance || "standard";
    const stBon    = melee ? (MELEE_STANCES[stance]?.wsBonus ?? 0) : 0;

    const compatAmmo = (melee || isThrown) ? [] : ammoItems
      .filter(item =>
        (item.system.weaponTypes || []).some(t =>
          t === s.weaponType || t === s.weaponClass || t === "any"
        )
      )
      .map(item => ({
        id:       item.id,
        name:     gearNameRu(item.name),
        quantity: item.system.quantity || 0,
        loaded:   item.id === s.loadedAmmoId,
        modStr:   _buildAmmoModString(item.system)
      }));

    // ── Эффекты установленных модификаций, боеприпасов, хвата и профиля ──────
    const modFx       = getModEffects(actor, i);
    const hasMods     = modFx.names.length > 0;
    const loadedAmmo  = (!melee && !isThrown && s.loadedAmmoId) ? actor.items?.get?.(s.loadedAmmoId) || null : null;
    const ammoSys     = loadedAmmo?.system || null;
    const gripList    = melee ? resolveWeaponGrips(i) : [];
    const primGrip    = gripList[0] || "";
    const activeGripKey = melee ? (i.getFlag?.("warhammer-dbc", "hudGrip") || primGrip) : "";
    const gripDef     = (melee && GRIPS[activeGripKey]) ? gripEffects(activeGripKey, activeGripKey !== primGrip) : null;
    const grips       = gripList.length > 1
      ? gripList.map(gk => ({
          key: gk,
          label: GRIPS[gk]?.label || gk,
          eff: gripShortEffect(gk, gk !== primGrip),
          active: gk === activeGripKey
        }))
      : [];
    const atkProfiles = Array.isArray(s.profiles) ? s.profiles : [];
    const rawProfIdx  = i.getFlag?.("warhammer-dbc", "hudProfile");
    const profIdx     = Number.isFinite(Number(rawProfIdx)) ? Number(rawProfIdx) : -1;
    const activeProf  = profIdx >= 0 ? (atkProfiles[profIdx] || null) : null;
    const profiles    = atkProfiles.length > 0
      ? [
          { idx: -1, label: "Осн.", active: profIdx < 0 },
          ...atkProfiles.map((p, idx) => ({ idx, label: p.label || `Проф. ${idx + 1}`, active: profIdx === idx }))
        ]
      : [];

    const erObj       = effectiveRange(actor, i, modFx);
    const effRange    = isThrown && erObj.eff <= 0
      ? Math.max(0, (system.characteristics?.s?.bonus ?? 0) * 3)
      : erObj.eff;
    const effClipMax  = (melee || isThrown) ? 0 : effectiveClip(i, modFx, loadedAmmo);
    const effRof      = effectiveRoF(i, modFx, loadedAmmo);
    // Качество: бонусы урона (рукопашное Best/Аэльдари/Друкхари и стрелковое Аэльдари/Друкхари),
    // пробития (Аэльдари/Друкхари Best/Arts) и теста атаки (рукопашное Poor/Good/Best/Arts).
    const qAuto       = qualityEffects(i).auto;
    const basePen     = activeProf ? (Number(activeProf.penetration) || 0) : (Number(s.penetration) || 0);
    const effPen      = Math.max(0, basePen + (Number(modFx.penMod) || 0) + (Number(ammoSys?.penetrationMod ?? ammoSys?.penMod) || 0) + (Number(qAuto.penMod) || 0));
    const hasBalSet   = modFx.balanceSet !== "" && modFx.balanceSet !== null && modFx.balanceSet !== undefined && Number.isFinite(Number(modFx.balanceSet));
    const effBalance  = melee
      ? weaponEffectiveBalance(i, {
          balanceMod: hasBalSet ? (Number(modFx.balanceSet) - (parseInt(s.balance ?? 0, 10) || 0)) : (modFx.balanceMod || 0),
          gripKey: activeGripKey
        })
      : (s.balance || 0);
    const qDmgMod     = Number(qAuto.damageMod) || 0;
    const qTestMod    = melee ? (qAuto.testMod || 0) : 0;
    const totalDmgMod = (Number(modFx.damageMod ?? modFx.dmgMod) || 0) + (Number(ammoSys?.damageMod ?? ammoSys?.dmgMod) || 0) + qDmgMod + (gripDef?.dmgFlat || 0);
    const dmgBaseStr  = (activeProf?.damage || s.damage || "").trim();
    const dmgCombined = applyDamageFormulaMod(dmgBaseStr, totalDmgMod);
    const dmgDisplay  = dmgCombined + (gripDef?.sbHalf ? " (½S.b)" : "");
    const dmgTypeKey  = activeProf?.damageType || s.damageType;

    const magLow   = !melee && !isThrown && (s.magazineCur || 0) > 0
                     && (s.magazineCur || 0) <= Math.ceil((effClipMax || 1) * 0.25);
    const magEmpty = !melee && !isThrown && (s.magazineCur || 0) === 0 && (effClipMax || 0) > 0;
    const needsRecharge = !melee && Boolean(s.needsRecharge);

    // Карточка оружия: имя «English / Русский», особые свойства списком, магазин.
    const slash = i.name.indexOf("/");
    const nmRu  = gearNameRu(i.name);
    const nmEn  = nmRu !== i.name ? (slash > 0 ? i.name.slice(0, slash).trim() : i.name) : "";
    const specialList = String(s.special || "").split(";").map(x => x.trim()).filter(Boolean);
    return {
      id: i.id, name: gearNameRu(i.name), img: resolveSheetItemIcon(i),
      nameRu: nmRu, nameEn: nmEn, specialList,
      isMelee: melee, isThrown, ckLabel: melee ? "WS" : "BS",
      magPct: effClipMax ? Math.max(0, Math.min(100, Math.round((s.magazineCur || 0) / effClipMax * 100))) : 0,
      weaponClass:     WEAPON_CLASSES[s.weaponClass] ?? s.weaponClass,
      weaponType:      s.weaponType,
      weaponTypeLabel: WEAPON_TYPES[s.weaponType] ?? s.weaponType ?? "",
      range:           effRange,
      balance:         effBalance,
      damage:          dmgDisplay,
      damageType:      DAMAGE_TYPES[dmgTypeKey] ?? dmgTypeKey,
      penetration:     effPen,
      rof:             isThrown ? "" : `${effRof.single}/${effRof.semi}/${effRof.full}`,
      magazineCur:     s.magazineCur || 0,
      magazineMax:     effClipMax || 0,
      special:         s.special,
      grips, hasGrips: grips.length > 1, activeGripKey,
      profiles, hasProfiles: profiles.length > 1,
      needsRecharge,
      // Ручной щит (стр. 215): AP, прикрываемые зоны и состояние «поднят».
      // С моделями данных v14 shieldAP есть у всех клинков (0) — щит лишь при AP или зонах.
      isShield:        (Number(s.shieldAP) || 0) > 0 || !!String(s.shieldZones ?? "").trim(),
      shieldAP:        s.shieldAP ?? 0,
      shieldHand:      i.getFlag?.("warhammer-dbc", "shieldHand") || "left",
      shieldRaised:    !!i.getFlag?.("warhammer-dbc", "shieldRaised"),
      shieldCoverage:  s.shieldAP != null ? shieldCoverageLabel(i) : "",
      hasMods,
      modNames:        modFx.names.join(", "),
      attackThreshold: (system.characteristics[ck]?.total ?? 0) + (s.attackBonus || 0) + stBon + (modFx.attackMod || 0) + (ammoSys?.attackMod || 0) + qTestMod + (gripDef?.ws || 0),
      cyberBadges:     buildItemCyberBadges(i, actor),
      compatAmmo, magLow, magEmpty
    };
  };

  context.combatMeleeWeapons = equippedWeapons
    .filter(i => i.system.weaponClass === "melee")
    .map(makeCombatWeapon);
  context.combatRangedWeapons = equippedWeapons
    .filter(i => i.system.weaponClass !== "melee")
    .map(makeCombatWeapon);

  const pa = system.powerArmour || {};
  context.paCombat = {
    heroTranceModes: HERO_TRANCE_MODES,
    tranceLabel: HERO_TRANCE_MODES.find(m => m.key === pa.heroTranceMode)?.label || "Выкл",
    unknownOriginLabel: UNKNOWN_ORIGIN_ROLLS[pa.unknownRoll]?.label || "",
    showQuickStates: Boolean(pa.historiesEnabled && (pa.hasPristine || pa.hasHeroSpirit || pa.hasUnknownOrigin))
  };
}

/** Заполнить контекст вкладки «Снаряжение». */
export function applyGearContext(context, allItems) {
  // Один проход по allItems вместо 9+ повторных .filter() + O(W×M) сканов модов.
  const weaponItems = [];
  const armorItems = [];
  const allWeaponMods = [];
  const allArmorMods = [];
  const ammoItems = [];
  const gearItems = [];
  const toolItems = [];
  const cyberneticItems = [];
  const implantItems = [];
  const weaponModsByHost = new Map();
  const armorModsByHost = new Map();

  for (const i of allItems) {
    switch (i.type) {
      case "weapon": weaponItems.push(i); break;
      case "armor": armorItems.push(i); break;
      case "weaponMod": {
        allWeaponMods.push(i);
        const h = i.system.installedOn;
        if (h) {
          let arr = weaponModsByHost.get(h);
          if (!arr) { arr = []; weaponModsByHost.set(h, arr); }
          arr.push(i);
        }
        break;
      }
      case "armorMod": {
        allArmorMods.push(i);
        const h = i.system.installedOn;
        if (h) {
          let arr = armorModsByHost.get(h);
          if (!arr) { arr = []; armorModsByHost.set(h, arr); }
          arr.push(i);
        }
        break;
      }
      case "ammo": ammoItems.push(i); break;
      case "gear": gearItems.push(i); break;
      case "tool": toolItems.push(i); break;
      case "cybernetic": cyberneticItems.push(i); implantItems.push(i); break;
      case "implant": implantItems.push(i); break;
      default: break;
    }
  }
  const weaponIds = new Set(weaponItems.map(w => w.id));
  const armorIds  = new Set(armorItems.map(a => a.id));

  const weaponModView = (i) => {
    const cat = i.system.category || "ranged";
    return {
      id: i.id, name: gearNameRu(i.name),
      groupLabel:  WEAPON_MOD_GROUPS[cat]?.[i.system.modGroup] ?? "",
      weight:      i.system.weight ?? 0,
      quality:     i.system.quality || "common",
      benefit:     i.system.description || "",
      installedOn: i.system.installedOn || ""
    };
  };
  const helmetlessOn = isHelmetlessEnabled();
  const historiesOn  = isPowerArmourHistoriesEnabled();

  const armorModView = (i, hostArmor = null) => {
    const cat = i.system.category || "armor";
    return {
      id: i.id, name: gearNameRu(i.name),
      groupLabel:  ARMOR_MOD_GROUPS[cat]?.[i.system.modGroup] ?? "",
      weight:      i.system.weight ?? 0,
      powerSystem: cat === "powerSystem",
      activatable: !!i.system.activatable,
      active:      !!i.system.active,
      helmetSuppressed: Boolean(hostArmor && isHelmetModSuppressed(hostArmor, i, { enabled: helmetlessOn })),
      benefit:     i.system.description || "",
      installedOn: i.system.installedOn || ""
    };
  };

  // Цели установки (мемоизируем один раз): моды оружия → любое оружие;
  // моды брони → любая броня, а системы силовой брони — «Силовая», «Аспектная» или «Друкхарская».
  const weaponTargets     = weaponItems.map(w => ({ id: w.id, name: gearNameRu(w.name), equipped: w.system.equipped ?? false }));
  const armorTargetsAll   = armorItems.map(a => ({ id: a.id, name: gearNameRu(a.name), equipped: a.system.equipped ?? false }));
  const armorTargetsPower = armorItems.filter(a => a.system.armorType === "power" || a.system.armorType === "aspect" || a.system.armorType === "drukhari")
    .map(a => ({ id: a.id, name: gearNameRu(a.name), equipped: a.system.equipped ?? false }));

  context.gearWeapons = weaponItems.map(i => {
    const qAuto = qualityEffects(i).auto;
    const effDmg = applyDamageFormulaMod(i.system.damage, qAuto.damageMod || 0);
    return {
      id: i.id, name: gearNameRu(i.name), img: resolveSheetItemIcon(i), equipped: i.system.equipped ?? false,
      isMelee:     ["melee", "thrown"].includes(i.system.weaponClass) && !Number(i.system.magazineMax),
      weaponClass: WEAPON_CLASSES[i.system.weaponClass] ?? i.system.weaponClass,
      weaponType:  WEAPON_TYPES[i.system.weaponType] ?? i.system.weaponType,
      damage:      effDmg,
      penetration: Math.max(0, (Number(i.system.penetration) || 0) + (Number(qAuto.penMod) || 0)),
      damageType:  DAMAGE_TYPES[i.system.damageType] ?? i.system.damageType,
      magazineCur: i.system.magazineCur,
      magazineMax: i.system.magazineMax,
      weight:      i.system.weight,
      quality:     i.system.quality || "common",
      cyberBadges: buildItemCyberBadges(i),
      mods:        (weaponModsByHost.get(i.id) || []).map(weaponModView)
    };
  });

  // Свободные моды оружия (не установлены или носитель удалён)
  context.gearWeaponModsFree = allWeaponMods
    .filter(m => !weaponIds.has(m.system.installedOn))
    .map(m => ({ ...weaponModView(m), targets: weaponTargets, noTargets: weaponTargets.length === 0 }));

  context.gearAmmo = ammoItems.map(i => ({
    id: i.id, name: gearNameRu(i.name), img: i.img,
    weaponTypes: (i.system.weaponTypes || []).join(", "),
    quantity:    i.system.quantity,
    weight:      i.system.weight,
    totalWeight: Math.round((i.system.weight || 0) * (i.system.quantity || 0) * 100) / 100
  }));

  context.gearArmor = armorItems.map(i => {
    const hs = resolveHardenedSkinAP(context.actor || i.parent || null, i);
    const helmetOffEff = !hs && isHelmetOffEffective(i, { enabled: helmetlessOn });
    const apBonus = Number(qualityEffects(i).auto.apAll) || 0;
    const effAp = (raw) => {
      const b = hs ? hs.baseAP : (Number(raw) || 0);
      return b > 0 ? Math.max(0, b + apBonus) : 0;
    };
    const headEff = effAp(i.system.head);
    const hsTip = hs
      ? `${hs.label}${apBonus ? ` · Качество ${apBonus > 0 ? `+${apBonus}` : apBonus} AP` : ""}`
      : "";
    return {
      id:        i.id,
      name:      gearNameRu(i.name),
      img:       resolveSheetItemIcon(i),
      equipped:  i.system.equipped   ?? false,
      armorType: i.system.armorType  ?? "simple",
      isPower:   ["power", "aspect", "drukhari"].includes(i.system.armorType),
      canHelmetToggle: helmetlessOn && isHelmetCapableArmor(i),
      helmetOff: Boolean(i.system.helmetOff),
      helmetOffEffective: helmetOffEff,
      hardenedSkinTip: hsTip,
      hardenedSkinFormula: hs ? hs.formula : "",
      historyCount: (historiesOn && isPowerArmourItem(i) && Array.isArray(i.system.armourHistories))
        ? i.system.armourHistories.length
        : 0,
      head:      headEff,
      headDisplay: helmetOffEff ? 0 : headEff,
      body:      effAp(i.system.body),
      leftArm:   effAp(i.system.leftArm),
      rightArm:  effAp(i.system.rightArm),
      leftLeg:   effAp(i.system.leftLeg),
      rightLeg:  effAp(i.system.rightLeg),
      weight:    i.system.weight     ?? 0,
      stacks:    i.system.stacks     ?? false,
      quality:   i.system.quality    || "common",
      cyberBadges: buildItemCyberBadges(i),
      mods:      (armorModsByHost.get(i.id) || []).map(m => armorModView(m, i))
    };
  });

  // Свободные моды/системы брони (не установлены или носитель удалён).
  // Системам силовой брони предлагаются только цели «Силовая»; если таких нет —
  // noTargets, и в шаблоне выводится подсказка.
  context.gearArmorModsFree = allArmorMods
    .filter(m => !armorIds.has(m.system.installedOn))
    .map(m => {
      const v = armorModView(m);
      const targets = v.powerSystem ? armorTargetsPower : armorTargetsAll;
      return { ...v, targets, noTargets: targets.length === 0 };
    });

  const shortSummary = (sys, maxLen = 110) => {
    const raw = sys?.effect || sys?.description || sys?.notes || "";
    const plain = String(raw).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
    if (!plain) return { summary: "", summaryFull: "" };
    const summary = plain.length > maxLen ? `${plain.slice(0, maxLen - 1).trimEnd()}…` : plain;
    return { summary, summaryFull: plain };
  };

  // ── Прочее снаряжение ───────────────────────────────────────────────────────
  context.gearGear = gearItems.map(i => {
    const { summary, summaryFull } = shortSummary(i.system);
    return {
      id: i.id, name: gearNameRu(i.name), img: resolveSheetItemIcon(i),
      effect:      i.system.effect || "",
      description: i.system.description || "",
      notes:       i.system.notes || "",
      summary,
      summaryFull,
      quantity:    i.system.quantity,
      weight:      i.system.weight,
      cyberBadges: buildItemCyberBadges(i),
      totalWeight: Math.round((i.system.weight || 0) * (i.system.quantity || 0) * 100) / 100
    };
  });

  context.gearTools = toolItems.map(i => {
    const { summary, summaryFull } = shortSummary(i.system);
    return {
      id: i.id, name: gearNameRu(i.name), img: resolveSheetItemIcon(i),
      effect:      i.system.effect || "",
      description: i.system.description || "",
      notes:       i.system.notes || "",
      summary,
      summaryFull,
      quantity: i.system.quantity,
      weight:   i.system.weight,
      cyberBadges: buildItemCyberBadges(i)
    };
  });

  context.gearCybernetics = cyberneticItems.map(i => ({
    id: i.id, name: gearNameRu(i.name),
    installed: i.system.installed,
    quality:   IMPL_QUAL[i.system.quality] ?? i.system.quality ?? "",
    weight:    i.system.weight
  }));

  // ── Импланты (Механикус/Бионика/Кибернетика) ────────────────────────────────
  context.gearImplants = implantItems.map(i => {
    const isInstalled = Boolean(typeof i.getFlag === "function"
      ? i.getFlag("warhammer-dbc", "installed")
      : i.flags?.["warhammer-dbc"]?.installed);
    const bodySide = (typeof i.getFlag === "function"
      ? i.getFlag("warhammer-dbc", "bodySide")
      : i.flags?.["warhammer-dbc"]?.bodySide) || "";
    const mech = implantMech(i.name, i.system?.category);
    const hasToggle = Boolean(mech?.toggle);
    const toggleActive = hasToggle ? isImplantToggleActive(i, mech) : false;
    return {
      id: i.id, name: gearNameRu(i.name), img: resolveSheetItemIcon(i),
      category:       IMPL_CAT[i.system.category] ?? i.system.category ?? "",
      quality:        IMPL_QUAL[i.system.quality] ?? i.system.quality ?? "",
      installed:      i.system.installed || "",
      isInstalled,
      bodySide,
      installedLabel: isInstalled ? "Установлен" : "На складе",
      hasToggle,
      toggleActive,
      toggleLabel:    mech?.toggle?.label || "",
      toggleNote:     mech?.toggle?.note || "",
      effect:         i.system.effect || "",
      cyberBadges:    buildItemCyberBadges(i)
    };
  });
}

/** Заполнить контекст силовых полей (используется во вкладках Снаряжение и Бой). */
export function applyShieldsContext(context, actor) {
  const shieldData        = buildShieldData(actor);
  context.gearForcefields = shieldData.gearForcefields;
  context.activeShield    = shieldData.activeShield;
  context.inactiveShields = shieldData.inactiveShields;
}
