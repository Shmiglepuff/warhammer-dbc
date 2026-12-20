// module/sheets/item/header-chrome.mjs
// Шапка листа предмета (иконка, тип, качество, сводка с акцентами), напоминания качества и обёртка старых строк.

import { ITEM_QUALITY, normQuality, qualityAcqMod,
         qualityEffects, itemSpecificQuality, qualityListFor,
         computeQualityPreview, resolveQualityChoiceSpec } from "../../constants/quality.mjs";
import { WEAPON_PROPERTIES }                         from "../../constants/weapon-properties.mjs";
import { SHIELD_STATUS }                             from "../../constants/shield-enums.mjs";
import { PSY_POWER_TYPES }                           from "../../constants/psyker.mjs";
import { TECH_MIRACLE_TYPES }                        from "../../constants/tech.mjs";
import { techMeta }                                  from "../../constants/tech-header.mjs";
import { SKILLS_DEF, GROUP_SKILLS_DEF }              from "../../constants/skills.mjs";
import { CHARACTERISTICS, APTITUDES }                from "../../constants/characteristics.mjs";
import { PSY_DISCIPLINES, TECH_DISCIPLINES }         from "../../constants/disciplines.mjs";
import { WEAPON_CLASSES, DAMAGE_TYPES, WEAPON_TYPES } from "../../constants/items.mjs";
import { getCargoType, cargoRarity, isShipNodeDown } from "../../constants/ship.mjs";
import { resolveCargoIcon }                          from "../../constants/ship-cargo-icons.mjs";
import { torpedoProfile }                            from "../../constants/ship-combat.mjs";
import { CRAFT_KINDS }                               from "../../constants/small-craft-enums.mjs";
import { isHelmetOffEffective, isPowerArmourItem }   from "../../constants/power-armour-history.mjs";
import { isPowerArmourHistoriesEnabled }             from "../../helpers/houserules.mjs";
import { ITEM_SKIN_AUTO, ITEM_SKIN_SYSTEM,
         resolveItemSkin, buildItemSkinGroups }      from "../../constants/item-skins.mjs";
import { resolveSheetItemIcon, isSystemWeaponIcon, isSystemArmorIcon } from "../../helpers/hud-icons.mjs";

// Метка типа (в PSY это строки, в TECH — объекты {label})
export function typeLabel(map, key) {
  const v = map[key];
  return typeof v === "string" ? v : (v?.label ?? key);
}

// Типы предметов с полем качества (бейдж в шапке + акцент реликвария)
export const QUALITY_ITEM_TYPES = new Set([
  "weapon", "armor", "weaponMod", "armorMod", "forcefield",
  "gear", "tool", "drug", "cybernetic", "implant",
  "cargo", "component"
]);

// Типы предметов, для которых пробрасываем напоминания механики качества
export const QUALITY_REMINDER_TYPES = new Set([
  "weapon", "armor", "forcefield", "implant", "cybernetic", "gear", "tool", "vehicleGear"
]);

const TYPE_ICONS = {
  weapon: "fa-gun", weaponMod: "fa-screwdriver-wrench", ammo: "fa-box-archive", armor: "fa-shield-halved",
  armorMod: "fa-screwdriver-wrench", forcefield: "fa-shield", drug: "fa-syringe", gear: "fa-toolbox", tool: "fa-wrench",
  cybernetic: "fa-microchip", talent: "fa-star", ability: "fa-star-half-stroke", mutation: "fa-dna",
  mentalDisorder: "fa-brain", trait: "fa-dna", implant: "fa-microchip", psychicPower: "fa-hat-wizard",
  techPower: "fa-gears", navigatorPower: "fa-eye", component: "fa-gear", cargo: "fa-boxes-stacked",
  torpedo: "fa-rocket", disease: "fa-biohazard", celestialBody: "fa-earth-europe", vehicleGear: "fa-car",
  vehicleTrait: "fa-car-side", smallCraft: "fa-shuttle-space"
};

const IMPLANT_CAT_LABELS = {
  mechanicus: "Механикус", mechEnergy: "Механикус", mechFocus: "Механикус", mechOther: "Механикус",
  mechadendrite: "Механикус", bionic: "Бионика", cybernetic: "Кибернетика", psybernetic: "Псибернетика",
  archeotech: "Археотех", skitarii: "Скитарии", bioimplant: "Биоимплант", necrodermal: "Гробничная"
};

const TECH_SKILL_ABBR = {
  techUse: "Тех", logic: "Лог", medicae: "Мед", awareness: "Бдит",
  security: "Без", trade: "Рем", scrutiny: "Прон", athletics: "Атл",
  command: "Ком", operate: "Упр", psyniscience: "Псин", dodge: "Укл",
  parry: "Пар", deceive: "Обм", intimidate: "Зап", stealth: "Скр",
  survival: "Выж", acrobatics: "Акр", charm: "Обн", commerce: "Торг",
  inquiry: "Доз", interrogate: "Допр", sleightOfHand: "ЛР"
};

/** Шапка листа: иконка и подпись типа, владелец, скин, качество и сводка ключевых параметров. */
export function buildItemHeader(item, { isEditable = false } = {}) {
  const it = item, s = it.system ?? {};
  const S = [];
  const add = (k, v, t, cls) => {
    if (v !== undefined && v !== null && v !== "" && v !== "—") {
      const entry = { k, v: String(v) };
      if (t) entry.t = t;
      if (cls) entry.cls = cls;
      S.push(entry);
    }
  };

  // Цветовой бейдж качества и подсказка механики для предметов с полем quality.
  let ixQuality = null;
  if (QUALITY_ITEM_TYPES.has(it.type)) {
    const qKey = normQuality(s.quality);
    const qDef = ITEM_QUALITY[qKey] || ITEM_QUALITY.common;
    const qe   = qualityEffects(it);
    const acq  = qualityAcqMod(qKey, it);
    const spec = itemSpecificQuality(it);
    const cSpec = resolveQualityChoiceSpec(it);
    const tip  = [`Качество: ${qDef.label} (${qDef.abbr})`];
    if (acq !== 0) tip.push(`Добыча ${acq > 0 ? `+${acq}` : `−${Math.abs(acq)}`}`);
    if (qKey !== "common" && qe.reminders?.length) tip.push(...qe.reminders);
    if (spec) tip.push(spec);
    if (cSpec?.summaryLabel) tip.push(`Выбрано: ${cSpec.summaryLabel}`);
    ixQuality = {
      key:   qKey,
      label: qDef.label,
      abbr:  qDef.abbr,
      hint:  tip.join(" · ")
    };
  }

  const qPrev = QUALITY_ITEM_TYPES.has(it.type) ? computeQualityPreview(it) : null;

  switch (it.type) {
    case "weapon": {
      const melee  = s.weaponClass === "melee";
      const magMax = Number(s.magazineMax) || 0;
      const magCur = Number(s.magazineCur ?? 0);
      const wpv    = qPrev?.weapon;
      const dmgVal = wpv?.effDamage || s.damage || "—";
      const penVal = wpv ? wpv.effPen : (s.penetration ?? 0);
      add("Класс", WEAPON_CLASSES[s.weaponClass] ?? s.weaponClass);
      add("Тип", WEAPON_TYPES[s.weaponType] ?? s.weaponType);
      add("Урон", `${dmgVal} ${DAMAGE_TYPES[s.damageType] ?? ""}`.trim(),
        wpv?.damageChanged ? `База: ${wpv.baseDamage} · Качество (${qPrev.info.abbr}): +${wpv.damageMod}` : "Урон и тип урона", "hi");
      add("Пб", penVal,
        wpv?.penChanged ? `База: ${wpv.basePen} · Качество (${qPrev.info.abbr}): +${wpv.penMod}` : "Пробитие брони (Pen)", "pen");
      if (!melee) {
        add("Дальн.", s.range ? `${s.range} м` : "", "Базовая дальность стрельбы");
        add("СКС", `${s.rof_single ?? 0}/${s.rof_semi ?? 0}/${s.rof_full ?? 0}`, "Скорострельность: одиночн. / полуавт. / авт.");
      }
      if (magMax) {
        add("Маг.", `${magCur}/${magMax}`, magCur <= 0 ? "Магазин пуст — требуется перезарядка" : "Боезапас в магазине", magCur <= 0 ? "warn" : "");
      }
      add("Вес", s.weight ? `${s.weight} кг` : "");
      break;
    }
    case "armor": {
      const apv = qPrev?.armor;
      const z = apv?.zones || { head: s.head ?? 0, body: s.body ?? 0, rightArm: s.rightArm ?? 0, leftArm: s.leftArm ?? 0, rightLeg: s.rightLeg ?? 0, leftLeg: s.leftLeg ?? 0 };
      const apNote = apv?.apChanged ? ` (с учётом ${qPrev.info.abbr}: +${apv.apAdd})` : "";
      if (isHelmetOffEffective(it)) {
        add("Гол", "0 (шлем снят)", "Шлем снят: 0 AP головы, авточувства и моды шлема отключены", "warn");
      } else {
        add("Гол", z.head, `Броня головы (AP)${apNote}`, Number(z.head) > 0 ? "hi" : "");
      }
      add("Торс", z.body, `Броня корпуса (AP)${apNote}`, Number(z.body) > 0 ? "hi" : "");
      add("Руки", `${z.rightArm}/${z.leftArm}`, `Броня рук П/Л (AP)${apNote}`, (Number(z.rightArm) > 0 || Number(z.leftArm) > 0) ? "hi" : "");
      add("Ноги", `${z.rightLeg}/${z.leftLeg}`, `Броня ног П/Л (AP)${apNote}`, (Number(z.rightLeg) > 0 || Number(z.leftLeg) > 0) ? "hi" : "");
      if (isPowerArmourHistoriesEnabled() && isPowerArmourItem(it) && (s.armourHistories || []).length) {
        add("Истории", (s.armourHistories || []).length, "Особенности силовой брони Астартес", "pen");
      }
      if (apv?.hasMaxAgCap) {
        add("Макс.Ag", apv.effMaxAg, apv.maxAgChanged ? `Максимальная Ловкость (база ${apv.baseMaxAg}, качество ${apv.maxAgiMod > 0 ? `+${apv.maxAgiMod}` : apv.maxAgiMod})` : "Максимальная Ловкость");
      } else if (Number(s.maxAgility) > 0 && Number(s.maxAgility) < 100) {
        add("Макс.Ag", s.maxAgility, "Максимальная Ловкость");
      }
      add("Вес", s.weight ? `${s.weight} кг` : "");
      break;
    }
    case "forcefield": {
      const fpv = qPrev?.forcefield;
      const effMax = fpv ? fpv.effRatingMax : (s.ratingMax ?? "");
      const effOv  = fpv ? fpv.effOverload  : (s.overloadThreshold ?? "");
      const curR   = s.currentRating != null ? Math.min(Number(s.currentRating), Number(effMax) || 99) : effMax;
      add("Рейтинг", fpv?.ratingChanged ? `${curR}/${effMax}` : curR,
        fpv?.ratingChanged ? `Рейтинг защитного поля (с учётом ${qPrev.info.abbr}: макс. ${effMax})` : "Рейтинг защитного поля", "hi");
      add("Перегрузка", effOv,
        fpv?.overloadChanged ? `Порог перегрузки (база ${fpv.baseOverload}, с учётом ${qPrev.info.abbr})` : "Порог перегрузки (0 = нет)", Number(effOv) > 0 ? "pen" : "");
      if (s.status === "overloaded" || s.status === "burnt") {
        add("Статус", SHIELD_STATUS[s.status]?.label ?? s.status, "", "warn");
      }
      break;
    }
    case "talent": case "ability": case "mutation": case "mentalDisorder":
      if (s.tier) add("Уровень", s.tier, "Уровень таланта", "hi");
      add("Склонности", (s.aptitudes || []).map(a => APTITUDES[a] ?? a).join(", "));
      add("Требование", s.requirement);
      add("Бог", s.god);
      break;
    case "trait":
      if (s.hasRating) add("Рейтинг", s.hasRating2 ? `${s.rating}/${s.rating2}` : s.rating, "Рейтинг черты", "hi");
      break;
    case "psychicPower": {
      const discLbl = PSY_DISCIPLINES[s.discipline]?.label ?? "";
      add("Дисциплина", discLbl, s.subtype ? `${discLbl} · ${s.subtype}` : discLbl);
      add("Тип", typeLabel(PSY_POWER_TYPES, s.powerType));
      add("PR", s.prRequired ?? "", "Требуемый Пси-Рейтинг", "hi");
      let tcKey = s.testChar || "wp";
      if (s.discipline === "divination" && (tcKey === "per" || !s.testChar)) tcKey = "psyniscience";
      const tcLbl = tcKey === "psyniscience" ? "Псин"
        : tcKey === "logic" ? "Лог"
        : tcKey === "cor" ? "Cor"
        : (CHARACTERISTICS[tcKey]?.abbr ?? tcKey.toUpperCase());
      const tm = Number(s.testMod) || 0;
      add("Тест", `${tcLbl}${tm ? (tm > 0 ? `+${tm}` : `−${Math.abs(tm)}`) : ""}`, "Тест проявления", "pen");
      if (Number(s.cost) > 0) add("Цена", `${s.cost} XP`, "Стоимость изучения в опыте");
      if (s.damage) {
        const penTxt = s.penFormula || (Number(s.penetration) > 0 ? String(s.penetration) : "");
        add("Урон", `${s.damage}${penTxt ? ` Пб ${penTxt}` : ""}`, "Основной профиль урона", "hi");
      } else {
        add("Дальн.", s.range);
      }
      if (s.sustainable) {
        const susVal = (s.isSustained && s.cycleFree) ? "−0 (Цикл)"
          : (Number(s.cycle) > 0 ? `−${s.sustainCost ?? 1} / Ц(${s.cycle})` : `−${s.sustainCost ?? 1}`);
        add("Подд.", susVal, "Штраф к тPR за поддержание");
      }
      break;
    }
    case "techPower": {
      const meta = techMeta(s);
      const discLbl = TECH_DISCIPLINES[s.discipline]?.label ?? "";
      add("Дисциплина", discLbl, s.subtype ? `${discLbl} · ${s.subtype}` : discLbl);

      const mtKey = s.miracleType || "standard";
      const mtDef = TECH_MIRACLE_TYPES[mtKey];
      const isRated = ["imperative", "compensator", "manipula", "slavoslovie"].includes(mtKey);
      const ratingVal = s.rating !== undefined && s.rating !== null && s.rating !== ""
        ? Number(s.rating)
        : (mtKey === "compensator" ? 0 : 1);
      let mtLabel = mtDef?.label ?? mtKey;
      if (isRated && Number.isFinite(ratingVal)) {
        mtLabel = mtLabel.replace(/\(X[^)]*\)/i, `(${ratingVal})`);
      }
      const mtTip = mtKey === "slavoslovie"
        ? `Славословие (${ratingVal}×5 мин)${s.compiled ? " · Скомпилировано" : ""}`
        : (mtDef?.desc || mtLabel);
      add("Тип", mtLabel, mtTip);

      const cogTxt = String(s.cognitionCostFormula || "").trim() || String(s.cognitionCost ?? 0);
      const enRaw = String(s.energyCostFormula || "").trim() || (Number(s.energyCost) > 0 ? String(s.energyCost) : "");
      add("Цена", `⚙${cogTxt}${enRaw ? ` ⚡${enRaw}` : ""}`, "Затраты Когниции / Энергии", "hi");

      if (meta.canProcess) {
        add("Процесс", meta.sustainText, `Поддерживаемый процесс: ${meta.sustainText}`);
      }

      const requiresTest = s.requiresTest !== undefined ? Boolean(s.requiresTest) : mtKey !== "passive";
      if (!requiresTest) {
        add("Тест", "Авто", "Автоматическая активация (без теста)", "pen");
      } else {
        const sk = s.testSkill || "techUse";
        const skDef = SKILLS_DEF[sk] || GROUP_SKILLS_DEF[sk];
        const skAbbr = TECH_SKILL_ABBR[sk] || CHARACTERISTICS[sk]?.abbr || (skDef?.label ? skDef.label.slice(0, 4) : sk);
        const skFull = skDef?.label || CHARACTERISTICS[sk]?.label || sk;
        const tm = Number(s.testMod) || 0;
        const tmStr = tm ? (tm > 0 ? `+${tm}` : `−${Math.abs(tm)}`) : "";
        add("Тест", `${skAbbr}${tmStr}`, `Тест активации: ${skFull}${tmStr}`, "pen");
      }

      if (s.damage) {
        const penTxt = String(s.penFormula || "").trim() || (Number(s.penetration) > 0 ? String(s.penetration) : "");
        add("Урон", `${s.damage}${penTxt ? ` Пб ${penTxt}` : ""}`, "Основной профиль урона", "hi");
      }
      if (s.range) add("Дальн.", s.range, "Дальность действия");
      if (Number(s.cost) > 0) add("Опыт", `${s.cost} XP`, "Стоимость изучения в опыте");
      break;
    }
    case "implant": {
      const qKey = normQuality(s.quality);
      add("Категория", IMPLANT_CAT_LABELS[s.category] ?? s.category);
      add("Качество", ITEM_QUALITY[qKey]?.abbr ?? s.quality, ixQuality?.hint || "", qKey === "poor" ? "warn" : (qKey === "best" || qKey === "artisan" ? "pen" : ""));
      add("Установлен", it.getFlag?.("warhammer-dbc", "installed") ? "да" : "", "", "hi");
      break;
    }
    case "ammo": {
      const qty = Number(s.quantity ?? 0);
      add("Для", (s.weaponTypes || []).map(t => WEAPON_TYPES[t] ?? t).join(", "));
      add("Кол-во", qty, qty <= 0 ? "Боеприпасы закончились" : "Доступно магазинов", qty <= 0 ? "warn" : "hi");
      break;
    }
    case "gear": case "tool": case "cybernetic": case "drug":
      if (s.quantity !== undefined) {
        const qty = Number(s.quantity ?? 0);
        add("Кол-во", qty, "", qty <= 0 ? "warn" : "");
      }
      add("Вес", s.weight ? `${s.weight} кг` : "");
      break;
    case "weaponMod": case "armorMod":
      if (s.weight) add("Вес", `${s.weight} кг`);
      if (normQuality(s.quality) === "poor") add("Качество", "Poor.Q", ixQuality?.hint || "", "warn");
      break;
    case "cargo": {
      const ct = getCargoType(s.cargoType);
      const qty = Math.max(0, Number(s.quantity) || 0);
      const unitLc = Number(s.lc) || 0;
      const rr = cargoRarity(s);
      if (ct?.label) add("Тип", ct.label);
      add("LC", s.shipSupply ? `${unitLc * qty} (припасы)` : unitLc * qty, "Занимаемый объём в трюме", s.shipSupply ? "" : "hi");
      add("Кол-во", qty);
      add("R", rr.known ? rr.value : "?", rr.manual ? "Редкость задана вручную" : "Авторасчёт редкости", "pen");
      if (Number(s.price) > 0) add("Цена", `${s.price} (${s.price * qty})`);
      if (s.buyers || ct?.buyers) add("Сбыт", s.buyers || ct.buyers, "Фракции-покупатели");
      const risks = [
        s.archeotech && "Археотех",
        s.xenos && "Ксено",
        s.astartes && "Астартес",
        s.contraband && "Контрабанда",
        s.heretical && "Ересь",
        s.volatile && "Опасный",
        s.perishable && "Хрупкий"
      ].filter(Boolean);
      if (risks.length) add("Свойства", risks.join(", "), "Особые свойства и риски груза", (s.heretical || s.contraband || s.volatile) ? "warn" : "");
      break;
    }
    case "component": {
      if (s.kind === "hull") {
        add("SPC", s.hull?.spaceMax ?? 0, "Пространство корпуса", "hi");
        add("P.Gen", s.hull?.powerGen ?? 0, "Выработка энергии");
        add("HI", s.hull?.hullIntegrity ?? 0, "Прочность корпуса", "pen");
      } else {
        const pw = Number(s.power) || 0;
        add("Энергия", pw < 0 ? `+${-pw}` : pw, pw < 0 ? "Выработка энергии" : "Потребление энергии", pw < 0 ? "hi" : "");
        add("SPC", s.space ?? 0, "Занимаемое пространство");
      }
      add("SP", s.sp ?? 0, "Очки корабля");
      if (isShipNodeDown(s)) add("Сост.", "Не работает", "Узел выведен из строя", "warn");
      break;
    }
    case "torpedo": {
      const tp = torpedoProfile(s.warhead, s.navSystem);
      if (tp?.dmg) add("Урон", tp.dmg, "Урон боеголовки", "hi");
      if (tp?.crit) add("Крит", `${tp.crit}+`, "Порог крита", "pen");
      if (tp?.navTR) add("Навед.", `+${tp.navTR}`, "Бонус наведения к BS");
      add("Запас", Number(s.quantity) || 0, "Боезапас торпед", (Number(s.quantity) || 0) <= 0 ? "warn" : "");
      break;
    }
    case "smallCraft": {
      add("Тип", CRAFT_KINDS[s.craftKind] || s.craftKind);
      add("CR", s.cr ?? 0, "Craft Rating", "hi");
      add("SPD", s.spd ?? 0, "Скорость");
      add("Эск.", Math.max(1, Number(s.qty) || 1), "Число эскадрилий");
      break;
    }
  }

  const ixSkin        = resolveItemSkin(it);
  const ixCanEditSkin = Boolean(globalThis.game?.user?.isGM && isEditable);
  const SKINNED_SHEET_TYPES = new Set([
    "weapon", "armor", "forcefield", "psychicPower", "techPower", "navigatorPower",
    "gear", "tool", "drug", "disease", "implant", "cybernetic", "mechadendrite",
    "ammo", "weaponMod", "armorMod", "vehicleGear", "vehicleTrait",
    "component", "smallCraft", "torpedo", "talent", "trait", "ability",
    "mutation", "mentalDisorder", "celestialBody"
  ]);
  const isMaskedBody = it.type === "celestialBody" && !globalThis.game?.user?.isGM && !!s.signal && !s.scouted;
  const ixImg         = isMaskedBody
    ? "icons/svg/mystery-man.svg"
    : (SKINNED_SHEET_TYPES.has(it.type)
      ? resolveSheetItemIcon(it, ixSkin.isCustom ? { skin: ixSkin.key } : {})
      : (it.type === "cargo" ? resolveCargoIcon(it) : (it.img || "")));
  const ixImgIsWeaponModel = (it.type === "weapon" && (isSystemWeaponIcon(it.img) || isSystemArmorIcon(it.img)))
    || ((it.type === "armor" || it.type === "forcefield") && isSystemArmorIcon(it.img));

  return {
    ixIcon:             TYPE_ICONS[it.type] || "fa-cube",
    ixTypeLabel:        isMaskedBody ? "Неопознанный сигнал" : game.i18n.localize(`TYPES.Item.${it.type}`),
    ixOwner:            it.parent?.name || "",
    ixImg,
    ixImgIsWeaponModel,
    ixQuality,
    ixSkin,
    ixCanEditSkin,
    ixSkinGroups:       ixCanEditSkin ? buildItemSkinGroups(ixSkin.override) : [],
    ixSkinIsAuto:       ixSkin.override === ITEM_SKIN_AUTO,
    ixSkinIsSystem:     ixSkin.override === ITEM_SKIN_SYSTEM,
    ixSummary:          isMaskedBody ? [] : S.slice(0, 8)
  };
}

/** Эффекты качества (напоминания механики для не-обычного качества + выбор свойства Best.Q у Эльдар/Друкхари). */
export function applyQualityReminders(item, context) {
  if (!QUALITY_REMINDER_TYPES.has(item.type)) return;
  const qKey = normQuality(context.system.quality);
  const qe   = qualityEffects(item);
  context.qualityReminders  = qKey === "common" ? [] : (qe.reminders || []);
  context.qualityInfo       = qe.info;
  context.qualitySpecific   = itemSpecificQuality(item);
  context.canArtisanQuality = qualityListFor(item).includes("artisan") || qKey === "artisan";
  const choices = Array.isArray(qe.auto?.grantsPropChoice) ? qe.auto.grantsPropChoice : [];
  const curChoice = String(context.system.qualityPropChoice || "");
  context.qualityPropChoices = choices.map(key => ({
    key,
    label: WEAPON_PROPERTIES[key]?.label || key,
    selected: key === curChoice
  }));
  const choiceSpec = resolveQualityChoiceSpec(item);
  if (choiceSpec) {
    const allShort = choiceSpec.options.every(o => (o.label || "").length <= 26 && (o.desc || "").length <= 130);
    const gridColsCls = choiceSpec.kind === "shipPicks"
      ? "is-grid2"
      : (choiceSpec.options.length === 2 && allShort ? "is-two" : "");
    context.qualityChoiceSpec = {
      ...choiceSpec,
      gridColsCls,
      isMulti: choiceSpec.mode === "multi",
      editable: context.editable !== false
    };
  } else {
    context.qualityChoiceSpec = null;
  }
}

/**
 * Строки «подпись → поле → подпись → поле» (старые части листа) собираются в
 * «поля»: подпись сверху, элементы управления под ней. Узлы ПЕРЕМЕЩАЮТСЯ —
 * обработчики, name и значения не теряются.
 */
export function wrapIxFields(root) {
  const LABEL = "label.wr-label, span.wr-label, .drug-fx-lbl, .shield-param-label, .drug-effect-label";
  root.querySelectorAll(".weapon-row, .drug-fx-row, .shield-param-row, .drug-effect-row").forEach(row => {
    if (row.dataset.ixDone) return;
    row.dataset.ixDone = "1";
    const kids = [...row.childNodes].filter(n => !(n.nodeType === 3 && !n.textContent.trim()));
    const isLabel = n => n.nodeType === 1 && n.matches(LABEL) && !n.querySelector("input, select, textarea, button");
    if (!kids.some(isLabel)) return;
    let field = null;
    const newField = (withLabel) => {
      const f = document.createElement("div");
      f.className = withLabel ? "ix-field" : "ix-field ix-nolabel";
      const c = document.createElement("div");
      c.className = "ix-ctl";
      f.append(c);
      row.append(f);
      return f;
    };
    for (const n of kids) {
      // Короткая «подпись»-единица (м, кг) после поля — часть элемента управления.
      const unit = isLabel(n) && field && n.textContent.trim().length <= 2;
      if (isLabel(n) && !unit) {
        field = newField(true);
        field.prepend(n);
      } else {
        if (!field) field = newField(false);
        field.querySelector(":scope > .ix-ctl").append(n);
      }
    }
    row.classList.add("ix-row");
  });
}
