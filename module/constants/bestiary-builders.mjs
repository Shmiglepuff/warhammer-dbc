// module/constants/bestiary-builders.mjs
// Канонические билдеры статблоков бестиария для модулей фракций Кузницы Бестиария.

export const CHARS = ["ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel", "inf"];
export const FX0 = { charBonusStat: "", charBonusValue: 0, armourAll: 0, fearRating: 0, sizeMod: 0 };

export const CH = v => Object.fromEntries(CHARS.map(k => {
  const base = v[k] ?? 0;
  return [k, { base, advance: 0, supernatural: 0, improvement: "none", total: base, bonus: Math.floor(base / 10), cost: 0 }];
}));

export const SK = m => Object.fromEntries(Object.entries(m).map(([k, rank]) => [k, { rank, cost: 0, total: 0 }]));

export const tal = q => ({ pack: "talents", q: Array.isArray(q) ? q : [q] });
export const psy = q => ({ pack: "psychic-powers", q: Array.isArray(q) ? q : [q] });
export const tech = q => ({ pack: "tech-powers", q: Array.isArray(q) ? q : [q] });
export const dis = q => ({ pack: "diseases", q: Array.isArray(q) ? q : [q] });
export const gun = (q, extra = {}) => ({ pack: "weapons", q: Array.isArray(q) ? q : [q], equipped: true, ...extra });

/**
 * Создаёт набор фабрик предметов для конкретного модуля бестиария,
 * сохраняя точные тексты источника, специализации и значения по умолчанию.
 */
export function createBestiaryBuilders(cfg = {}) {
  const {
    traitSource = "Бестиарий",
    abilitySpec = "Бестиарий",
    weaponImg = "icons/svg/item-bag.svg",
    weaponClassKey = "class",
    weaponTypeKey = "weaponType",
    defaultWeaponType = "lowtech",
    rangeKey = "range",
    balanceKey = "balance",
    dmgKey = "damage",
    dmgTypeKey = "damageType",
    penKey = "pen",
    defaultWeaponPen = 2,
    defaultWeaponDamage = "1d10+4",
    defaultWeaponAvail = 4,
    defaultWeaponSpecial = "",
    mapWeaponProps = false,
    useClip = true,
    armorImg = "icons/svg/item-bag.svg",
    defaultArmorType = "carapace",
    defaultArmorAvail = 4,
    defaultArmorSpecial = "",
    ffImg = "icons/svg/aura.svg",
    ffOverload = 5,
    ffDesc = max => `Защитное поле (1–${max}).`,
    natBenefit = n => `Естественная броня ${n} AP на всех локациях.`
  } = cfg;

  const tr = (name, benefit, effects = {}, rating = 0) => ({ inline: {
    name, type: "trait", img: "icons/svg/item-bag.svg",
    system: { description: "", benefit, source: traitSource, hasRating: !!rating, rating,
      hasRating2: false, rating2: 0, effects: { ...FX0, ...effects } }
  } });

  const ab = (name, benefit, tier = 3) => ({ inline: {
    name, type: "talent", img: "icons/svg/upgrade.svg",
    system: { description: "", benefit, tier, requirement: "", aptitudes: [], specialization: abilitySpec, effects: { ...FX0 } }
  } });

  const wp = (name, o = {}) => {
    const props = o.props || [];
    return { inline: {
      name, type: "weapon", img: weaponImg,
      system: {
        weaponClass: o[weaponClassKey] || "melee",
        weaponType: o[weaponTypeKey] || defaultWeaponType,
        [rangeKey === "rng" ? "range" : "range"]: o[rangeKey] ?? 1,
        balance: o[balanceKey] || 0,
        rof_single: o.rof?.[0] || 0, rof_semi: o.rof?.[1] || 0, rof_full: o.rof?.[2] || 0,
        damage: o[dmgKey] || defaultWeaponDamage,
        damageType: o[dmgTypeKey] || "rending",
        penetration: o[penKey] ?? defaultWeaponPen,
        magazineCur: useClip ? (o.clip || 0) : 0,
        magazineMax: useClip ? (o.clip || 0) : 0,
        reload: o.reload || "–",
        quality: "common", availability: defaultWeaponAvail, weight: o.weight || 0,
        special: o.special || defaultWeaponSpecial,
        weaponProps: mapWeaponProps
          ? props.map(p => (typeof p === "string" ? { key: p, rating: 0, rating2: 0 } : { rating: 0, rating2: 0, ...p }))
          : props,
        rangeBands: [],
        equipped: o.equipped ?? true
      }
    }, equipped: o.equipped ?? true };
  };

  const arm = (name, ap, o = {}) => ({ inline: {
    name, type: "armor", img: armorImg,
    system: {
      armorType: o.armorType || defaultArmorType, head: ap, body: ap + (o.bodyBonus || 0),
      leftArm: ap, rightArm: ap, leftLeg: ap, rightLeg: ap, maxAgility: o.maxAgility ?? 100,
      strengthBonus: o.strengthBonus || 0, wpBonus: 0, quality: "common", availability: defaultArmorAvail,
      weight: o.weight || 0, properties: o.properties || [], propRatings: {},
      special: o.special || defaultArmorSpecial, equipped: true
    }
  }, equipped: true });

  const ff = (name, max, nature = "tech", type = "deflector", desc = "") => ({ inline: {
    name, type: "forcefield", img: ffImg,
    system: {
      shieldNature: nature, shieldType: type, ratingMin: 1, ratingMax: max, overloadThreshold: ffOverload,
      isSpecialRating: false, currentRating: 0, equipped: true, status: "active",
      quality: "common", availability: 5, weight: 0, description: desc || ffDesc(max)
    }
  }, equipped: true });

  const unnat = (stat, n, label) => tr(
    `Unnatural ${stat.toUpperCase()} (${n}) / Сверхъестественная ${label} (${n})`,
    `+${n} к бонусу характеристики.`,
    { charBonusStat: stat, charBonusValue: n },
    n
  );
  const nat = n => tr(
    `Natural Armour (${n}) / Естественная Броня (${n})`,
    natBenefit(n),
    { armourAll: n },
    n
  );
  const fear = n => tr(`Fear (${n}) / Страх (${n})`, `Противники проходят тест против Страха (${n}).`, { fearRating: n }, n);
  const sizeTr = n => tr(`Size (${n}) / Размер (${n})`, `Модификатор размера ${n}.`, { sizeMod: n }, n);

  return { CHARS, FX0, CH, SK, tr, ab, wp, arm, ff, tal, psy, tech, dis, gun, unnat, nat, fear, sizeTr };
}
