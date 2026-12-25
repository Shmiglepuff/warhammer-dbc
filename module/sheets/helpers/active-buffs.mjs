// module/sheets/helpers/active-buffs.mjs
// Сборка контекста всех механических баффов, дебаффов, ActiveEffect и активных режимов актора
// для полосы на «Показателях» и панели «Тело → Эффекты» с 1-клик управлением.

import { CHARACTERISTICS } from "../../constants/characteristics.mjs";
import { CONDITIONS_DEF } from "../../constants/conditions.mjs";
import { MELEE_STANCES } from "../../constants/combat.mjs";
import { DRUG_CHAR_KEYS } from "../../constants/items.mjs";
import { classifyImplant } from "../../constants/body-map.mjs";
import {
  effectiveImplantQuality,
  formatImplantAutoChips,
  implantMech,
  isImplantToggleActive,
  resolveActorFrameState
} from "../../constants/implant-mechanics.mjs";
import { getAblativeLayers } from "../../automation/combat/ablative-undo.mjs";
import { resolveMutationEffects, formatMutationAutoChips } from "../../constants/mutation-effects.mjs";
import { HUD_ICON_DIR, resolveSheetItemIcon, resolveChatIcon } from "../../helpers/hud-icons.mjs";

const LOC_LABELS = {
  head: "Голова",
  body: "Корпус",
  leftArm: "Л. рука",
  rightArm: "П. рука",
  leftLeg: "Л. нога",
  rightLeg: "П. нога"
};

const MODE_PREFIX = { 1: "×", 2: "", 3: "≤", 4: "≥", 5: "=" };

function _fmtSigned(val, mode = 2) {
  const raw = String(val ?? "").trim().replace(/\u2212/g, "-");
  const n = Number(raw);
  if (mode === 1) return Number.isFinite(n) ? `×${n}` : `×${raw}`;
  if (mode === 5) return `=${raw}`;
  if (mode === 3 || mode === 4) return `${MODE_PREFIX[mode]}${raw}`;
  if (Number.isFinite(n)) return `${n >= 0 ? "+" : "−"}${Math.abs(n)}`;
  return raw;
}

/** Переводит один элемент `effect.changes[]` в понятную русскую плашку. */
export function describeAeChange(ch) {
  const key = String(ch?.key || "").trim();
  if (!key) return "";
  const mode = Number(ch?.mode) || 2;
  const val = _fmtSigned(ch?.value, mode);
  let m;

  if ((m = key.match(/^(?:system\.characteristics\.([a-z]+)\.(?:total|totalFx|mod|base)|wda\.char\.([a-z]+)(?:\.mod)?)$/))) {
    const stat = m[1] || m[2];
    const abbr = CHARACTERISTICS[stat]?.abbr || stat.toUpperCase();
    return `${abbr} ${val}`;
  }
  if ((m = key.match(/^system\.characteristics\.([a-z]+)\.(?:bonus|bonusFx)$/))) {
    const abbr = CHARACTERISTICS[m[1]]?.abbr || m[1].toUpperCase();
    return `${abbr}.b ${val}`;
  }
  if ((m = key.match(/^(?:system\.characteristics\.([a-z]+)\.(?:unnatural|unnaturalFx)|wda\.unnatural\.([a-z]+)|wda\.char\.([a-z]+)\.unnatural)$/))) {
    const stat = m[1] || m[2] || m[3];
    const abbr = CHARACTERISTICS[stat]?.abbr || stat.toUpperCase();
    return `Неест. ${abbr} ${val}`;
  }
  if (key === "system.wounds.max" || key === "wda.woundsMax") return `Макс. Раны ${val}`;
  if (key === "wda.armour.all" || key === "wda.armor.all" || key === "system.absorption.all") return `AP все ${val}`;
  if ((m = key.match(/^(?:wda\.armou?r|system\.absorption)(?:\.armorOnly)?\.([a-zA-Z]+)$/))) {
    return `AP ${LOC_LABELS[m[1]] || m[1]} ${val}`;
  }
  if (key === "system.initiative" || key === "wda.init") return `Иниц. ${val}`;
  if (key === "system.movement.spd" || key === "wda.spd" || key === "wda.speed") return `Скорость ${val}`;
  if (key === "wda.flyer") return `Полёт ${ch.value}`;
  if (key === "wda.fear") return `Страх ${ch.value}`;
  if (key === "wda.size") return `Размер ${val}`;
  if (key === "wda.reactions") return `Реакции ${val}`;
  if (key === "wda.pr") return `PR ${val}`;
  if (key === "wda.forceField") return `Щит ${ch.value}`;
  if (key === "wda.ablative" || key === "system.wounds.ablative") return `Аблатив ${val}`;
  return `${key} ${val}`;
}

function _readPsyEffectFlag(ef) {
  return ef?.getFlag?.("warhammer-dbc", "psyEffect") ?? ef?.flags?.["warhammer-dbc"]?.psyEffect ?? null;
}

function _isPureStatusEffect(ef) {
  const changes = Array.isArray(ef?.changes) ? ef.changes : [];
  const psyFx = _readPsyEffectFlag(ef);
  if (changes.length > 0 || psyFx) return false;
  const statuses = ef?.statuses ? [...ef.statuses] : [];
  if (!statuses.length) return false;
  return statuses.every(st => Boolean(CONDITIONS_DEF[st]) || st === "dead" || st === "defeated");
}

function _formatDuration(ef) {
  const dur = ef?.duration || {};
  const rem = Number(dur.remaining);
  if (Number.isFinite(rem) && rem > 0) return `${Math.ceil(rem)} р.`;
  const r = Number(dur.rounds);
  if (Number.isFinite(r) && r > 0) return `${r} р.`;
  const sec = Number(dur.seconds);
  if (Number.isFinite(sec) && sec > 0) return `${sec} с.`;
  return "";
}

/** Собирает читаемую карточку одного Foundry ActiveEffect. */
export function describeActiveEffect(ef, actor) {
  const parentItem = ef?.parent && ef.parent !== actor && ef.parent.documentName === "Item" ? ef.parent : null;
  const psyFx = _readPsyEffectFlag(ef);
  const changes = Array.isArray(ef?.changes) ? ef.changes : [];

  const tags = [];
  const seen = new Set();
  const pushTag = (t) => {
    const clean = String(t || "").trim();
    if (!clean || seen.has(clean)) return;
    seen.add(clean);
    tags.push(clean);
  };

  for (const ch of changes) pushTag(describeAeChange(ch));

  if (psyFx) {
    for (const tm of (psyFx.testMods || [])) {
      const m = Number(tm?.mod) || 0;
      const lbl = tm?.label || tm?.target || "Тест";
      if (m) pushTag(`${lbl} ${m >= 0 ? "+" : "−"}${Math.abs(m)}`);
      else if (tm?.formula) pushTag(`${lbl} (${tm.formula})`);
    }
    if (psyFx.weaponBuff?.enabled) {
      const wb = psyFx.weaponBuff;
      const dmgVal = Number(wb.damageMod ?? wb.dmgBonus ?? wb.dmg) || 0;
      const penVal = Number(wb.penMod ?? wb.penBonus ?? wb.pen) || 0;
      const parts = [];
      if (dmgVal) parts.push(`ур. ${_fmtSigned(dmgVal)}`);
      if (penVal) parts.push(`проб. ${_fmtSigned(penVal)}`);
      if (wb.addProps?.length) parts.push(`+${wb.addProps.length} св.`);
      pushTag(`Оружие${parts.length ? `: ${parts.join(", ")}` : ""}`);
    }
    if (Number(psyFx.forceFieldRating) > 0) {
      const nat = psyFx.forceFieldNature === "technological" ? "Техно" : "Варп";
      pushTag(`Щит ${psyFx.forceFieldRating} (${nat})`);
    }
    if (psyFx.rerollRule) pushTag(`Переброс: ${psyFx.rerollRule}`);
    if (Number(psyFx.phenomenaMod)) pushTag(`Феномены ${_fmtSigned(psyFx.phenomenaMod)}`);
    if (psyFx.grantedTraits) pushTag(`Черты: ${psyFx.grantedTraits}`);
  }

  let sourceKind = "effect";
  let sourceLabel = "Эффект";
  if (psyFx?.sourceKind === "tech") {
    sourceKind = "tech";
    sourceLabel = "Техночудо";
  } else if (psyFx?.sourceKind === "faith") {
    sourceKind = "faith";
    sourceLabel = "Вера";
  } else if (psyFx) {
    sourceKind = "psy";
    sourceLabel = "Псайкана";
  } else if (parentItem) {
    sourceKind = "item";
    sourceLabel = `От: ${parentItem.name}`;
  }

  const disabled = Boolean(ef?.disabled);
  const durationLabel = _formatDuration(ef);
  const name = String(ef?.name || ef?.label || "Эффект");
  return {
    id: String(ef?.id || ef?._id || ""),
    uuid: String(ef?.uuid || ""),
    parentItemId: parentItem ? String(parentItem.id || "") : "",
    parentItemName: parentItem ? String(parentItem.name || "") : "",
    name,
    img: resolveChatIcon({
      cat: sourceKind === "tech" ? "tech" : sourceKind === "psy" ? "psy" : "roll",
      title: name,
      rawImg: String(ef?.img || ef?.icon || "")
    }),
    disabled,
    active: !disabled,
    sourceKind,
    sourceLabel,
    durationLabel,
    tags,
    summary: tags.join(" · ") || String(ef?.description || "").replace(/<[^>]*>/g, " ").trim().slice(0, 90) || "Без числовых модификаторов",
    canDelete: !parentItem
  };
}

function _powerEffectTags(item) {
  const fx = item?.system?.effects || {};
  const tags = [];
  for (const cb of (fx.charValueBonuses || [])) {
    if (cb?.stat && Number(cb.value)) tags.push(`${CHARACTERISTICS[cb.stat]?.abbr || cb.stat} ${_fmtSigned(cb.value)}`);
  }
  for (const cb of (fx.charBonuses || [])) {
    if (cb?.stat && Number(cb.value)) tags.push(`Неест. ${CHARACTERISTICS[cb.stat]?.abbr || cb.stat} ${_fmtSigned(cb.value)}`);
  }
  const ap = (Number(fx.armourAll) || 0) + (Number(fx.apAll) || 0) + (Number(fx.naturalArmour) || 0);
  if (ap) tags.push(`AP ${_fmtSigned(ap)}`);
  if (Number(fx.forceFieldRating) > 0) tags.push(`Щит ${fx.forceFieldRating}`);
  if (Number(fx.initMod)) tags.push(`Иниц. ${_fmtSigned(fx.initMod)}`);
  if (Number(fx.speedMod)) tags.push(`Скорость ${_fmtSigned(fx.speedMod)}`);
  if (Number(fx.extraReactions) > 0) tags.push(`Реакции +${fx.extraReactions}`);
  if (fx.weaponBuff?.enabled) tags.push("Бафф оружия");
  if (!tags.length) tags.push(item.type === "techPower" ? "Активный процесс" : "Поддерживается");
  return tags;
}

function _collectAllEffects(actor) {
  const raw = [];
  const seen = new Set();
  const add = (ef) => {
    if (!ef) return;
    const key = ef.uuid || `${ef.parent?.id || "a"}:${ef.id || ef._id || ""}`;
    if (seen.has(key)) return;
    seen.add(key);
    raw.push(ef);
  };
  for (const ef of (actor?.effects || [])) add(ef);
  if (typeof actor?.allApplicableEffects === "function") {
    for (const ef of actor.allApplicableEffects()) add(ef);
  }
  // Также учитываем отключённые transfer-эффекты на предметах актёра, чтобы их можно было включить обратно.
  for (const item of (actor?.items || [])) {
    for (const ef of (item?.effects || [])) {
      if (ef?.transfer !== false) add(ef);
    }
  }
  return raw;
}

/**
 * Заполняет контекст активных механических баффов, ActiveEffect и активных режимов.
 * Работает на листах `character`, `daemon`, `demonPrince`.
 */
export function applyActiveBuffsContext(context, actor, system, allItems = []) {
  const items = Array.isArray(allItems) ? allItems : [...(actor?.items || [])];

  // 1. Все ActiveEffect (с актора и перенесённые с предметов), кроме «голых» иконок состояний
  const activeEffectsList = [];
  for (const ef of _collectAllEffects(actor)) {
    if (_isPureStatusEffect(ef)) continue;
    activeEffectsList.push(describeActiveEffect(ef, actor));
  }
  // Сначала активные, потом отключённые; внутри — по имени
  activeEffectsList.sort((a, b) => Number(a.disabled) - Number(b.disabled) || a.name.localeCompare(b.name, "ru"));

  // 2. Активные механические режимы и баффы вне ActiveEffect (с 1-клик отключением)
  const mechanicalStatesList = [];

  for (const it of items) {
    if (it.type === "psychicPower" && (it.system?.isSustained || it.system?.sustained)) {
      const tags = _powerEffectTags(it);
      mechanicalStatesList.push({
        kind: "sustainPsy",
        itemId: it.id,
        name: it.name,
        img: resolveSheetItemIcon(it),
        sourceLabel: "Псайкана · Поддерж.",
        tags,
        summary: tags.join(" · "),
        offLabel: "Сбросить"
      });
    } else if (it.type === "techPower" && (it.system?.isSustained || it.system?.sustained)) {
      const tags = _powerEffectTags(it);
      mechanicalStatesList.push({
        kind: "sustainTech",
        itemId: it.id,
        name: it.name,
        img: resolveSheetItemIcon(it),
        sourceLabel: "Техночудо · Процесс",
        tags,
        summary: tags.join(" · "),
        offLabel: "Сбросить"
      });
    } else if (it.type === "navigatorPower" && (it.system?.isSustained || it.system?.sustained)) {
      mechanicalStatesList.push({
        kind: "sustainNav",
        itemId: it.id,
        name: it.name,
        img: resolveSheetItemIcon(it),
        sourceLabel: "Навигатор · Поддерж.",
        tags: ["Поддерживается"],
        summary: "Поддерживаемая сила навигатора",
        offLabel: "Сбросить"
      });
    } else if (it.type === "drug" && it.system?.activeEffect?.isActive) {
      const ae = it.system.activeEffect;
      const isAfter = Boolean(ae.isAfterEffect);
      const tags = [];
      const mods = isAfter ? it.system.afterEffectStatMods : it.system.statMods;
      for (const [k, v] of Object.entries(mods || {})) {
        if (Number(v)) tags.push(`${DRUG_CHAR_KEYS[k] || k} ${_fmtSigned(v)}`);
      }
      if (isAfter && ae.charDamageStat && Number(ae.charDamageAmount) > 0) {
        tags.push(`${CHARACTERISTICS[ae.charDamageStat]?.abbr || ae.charDamageStat} −${ae.charDamageAmount}`);
      }
      if (!tags.length) tags.push(isAfter ? "Пост-эффект" : "Активен");
      mechanicalStatesList.push({
        kind: "drug",
        itemId: it.id,
        name: `${it.name}${isAfter ? " (пост-эффект)" : ""}`,
        img: resolveSheetItemIcon(it),
        sourceLabel: isAfter ? "Препарат · Откат" : "Препарат",
        durationLabel: Number(ae.roundsRemaining) > 0 ? `${ae.roundsRemaining} р.` : "",
        tags,
        summary: tags.join(" · "),
        offLabel: "Снять"
      });
    }
  }

  for (const layer of getAblativeLayers(actor)) {
    const tags = [`${layer.value}/${layer.max} аблат. Ран`];
    mechanicalStatesList.push({
      kind: "ablative",
      layerId: layer.id,
      name: layer.label || "Аблативный слой",
      img: `${HUD_ICON_DIR}/mod-armor.webp`,
      sourceLabel: "Аблативная броня",
      durationLabel: layer.expiresRound != null ? `до р.${layer.expiresRound}` : "",
      tags,
      summary: tags.join(" · "),
      offLabel: "Снять"
    });
  }

  if (system?.wda?.frenzyActive || system?.conditions?.frenzied || system?.frenzyActive) {
    const tags = ["+10 WS/S/W", "−20 BS/Int/Fel"];
    mechanicalStatesList.push({
      kind: "frenzy",
      name: "Ярость (Frenzy)",
      img: `${HUD_ICON_DIR}/wpn-axe.webp`,
      sourceLabel: "Боевой режим",
      tags,
      summary: tags.join(" · "),
      offLabel: "Выкл"
    });
  }

  const sf = system?.shadowField;
  if (sf) {
    const sfTags = sf.quality === "poor"
      ? ["Щит-купол", "−E(Ls)"]
      : [`AP ${sf.ap}`, `Абл. ${sf.ablativeCur}/${sf.ablativeMax}`, "−E", "½X"];
    if (sf.quality === "best") sfTags.push("≤40 авто-блок");
    const needsRepair = sf.quality !== "poor" && sf.ablativeCur < sf.ablativeMax;
    const isOn = Boolean(sf.active);
    mechanicalStatesList.push({
      kind: isOn ? "shadowFieldOff" : "shadowFieldOn",
      itemId: sf.itemId,
      name: sf.name || "Теневое Поле",
      img: `${HUD_ICON_DIR}/act-shield.webp`,
      inactive: !isOn,
      sourceLabel: !isOn
        ? "Теневое Поле (выкл.)"
        : (needsRepair ? "Теневое Поле (повреждено)" : "Теневое Поле"),
      tags: sfTags,
      summary: sfTags.join(" · "),
      offLabel: isOn ? "Выкл" : "Вкл",
      offTooltip: isOn ? "Деактивировать Теневое Поле" : "Активировать Теневое Поле",
      ...(needsRepair ? {
        altKind: "shadowFieldRepair",
        altLabel: "Починить",
        altTooltip: "Восстановить аблативный запас Теневого Поля до 40/40 (8 ч, Tech-Use −30)"
      } : {})
    });
  }

  const mutAbl = system?.mutationAblative;
  if (mutAbl?.max > 0) {
    const damaged = mutAbl.cur < mutAbl.max;
    const maTags = [`Абл. ${mutAbl.cur}/${mutAbl.max}`];
    if (mutAbl.regen > 0) maTags.push(`+${mutAbl.regen}/ч`);
    mechanicalStatesList.push({
      kind: damaged ? "mutAblFull" : "",
      name: "Мутационный аблатив",
      img: `${HUD_ICON_DIR}/mod-armor.webp`,
      sourceLabel: damaged ? "Мутация · Повреждён" : "Мутация · Полный",
      tags: maTags,
      summary: maTags.join(" · "),
      offLabel: damaged ? "Полн." : "",
      offTooltip: "Восстановить мутационный аблатив до максимума",
      ...(damaged && mutAbl.regen > 0 ? {
        altKind: "mutAblRegen",
        altLabel: `+${mutAbl.regen}`,
        altTooltip: `Восстановить +${mutAbl.regen} аблат. Ран (регенерация за час)`
      } : {})
    });
  }

  const sustMiracle = typeof actor?.getFlag === "function"
    ? actor.getFlag("warhammer-dbc", "sustainedMiracle")
    : actor?.flags?.["warhammer-dbc"]?.sustainedMiracle;
  if (sustMiracle?.name) {
    mechanicalStatesList.push({
      kind: "stopMiracle",
      itemId: sustMiracle.id || "",
      name: sustMiracle.name,
      img: `${HUD_ICON_DIR}/act-shield.webp`,
      sourceLabel: "Чудо Веры · Поддерж.",
      tags: ["Поддерживается"],
      summary: "Поддерживаемое Чудо Веры",
      offLabel: "Прекратить",
      offTooltip: "Прекратить поддержание Чуда Веры и снять его эффекты"
    });
  }

  const activePrayer = typeof actor?.getFlag === "function"
    ? actor.getFlag("warhammer-dbc", "activePrayer")
    : actor?.flags?.["warhammer-dbc"]?.activePrayer;
  if (activePrayer?.id && Number(activePrayer.rounds) > 0) {
    const pItem = items.find(i => i.id === activePrayer.id);
    const pTags = [`+${Number(activePrayer.effectBonus) || 10}`];
    if (Number(activePrayer.allies) > 0) pTags.push(`союзн.: ${activePrayer.allies}`);
    mechanicalStatesList.push({
      kind: "stopPrayer",
      itemId: activePrayer.id,
      name: pItem?.name || "Молитва Воодушевления",
      img: `${HUD_ICON_DIR}/mod-psy.webp`,
      sourceLabel: "Молитва Веры",
      durationLabel: `${activePrayer.rounds} р.`,
      tags: pTags,
      summary: pTags.join(" · "),
      offLabel: "Снять",
      offTooltip: "Прекратить Молитву и снять её эффекты"
    });
  }

  const archPassives = system?.archetypePassives;
  if (archPassives?.archetypes?.some(a => a.id === "tacticalMarine")) {
    const docKey = archPassives.codexDoctrine || "";
    const docMeta = {
      devastator: { label: "Доктрина Опустошитель", tags: ["Тяж./дальн. +10 BS", "+1 Pen"] },
      tactical:   { label: "Доктрина Тактика",     tags: ["Болт/стрелк. +10 BS", "Переброс 1"] },
      assault:    { label: "Доктрина Штурм",       tags: ["Ближний бой +10 WS", "Натиск +1 Pen"] }
    }[docKey] || { label: "Не выбрана", tags: ["Выберите Доктрину"] };
    mechanicalStatesList.push({
      kind: "cycleCodexDoctrine",
      name: `Кодекс: ${docMeta.label}`,
      img: `${HUD_ICON_DIR}/act-aim.webp`,
      inactive: !docKey,
      sourceLabel: "Тактический Десантник",
      tags: docMeta.tags,
      summary: docMeta.tags.join(" · "),
      offLabel: "Сменить",
      offTooltip: "Переключить Кодексную Доктрину (Опустошитель → Тактическая → Штурмовая)"
    });
  }

  const ctState = system?.combatTraits;
  if (ctState?.hasPhase && !ctState?.hasIncorporealTrait) {
    const phaseOn = Boolean(ctState.phasedActive);
    mechanicalStatesList.push({
      kind: phaseOn ? "phaseOff" : "phaseOn",
      name: "Фаза (Бесплотность)",
      img: `${HUD_ICON_DIR}/mod-psy.webp`,
      inactive: !phaseOn,
      sourceLabel: phaseOn ? "Нематериален" : "Материален",
      tags: phaseOn ? ["Иммун. к обычному урону", "+30 Скрытность"] : ["Обычная форма"],
      summary: phaseOn ? "Нематериальная форма активна" : "Переход в нематериальную форму",
      offLabel: phaseOn ? "Выкл" : "Вкл",
      offTooltip: phaseOn ? "Вернуться в материальную форму" : "Перейти в нематериальную форму (Фаза)"
    });
  }

  const warMask = system?.warMask;
  if (warMask?.available) {
    const wmOn = Boolean(warMask.active);
    mechanicalStatesList.push({
      kind: wmOn ? "warMaskOff" : "warMaskOn",
      name: "Маска Войны (War Mask)",
      img: `${HUD_ICON_DIR}/act-aim.webp`,
      inactive: !wmOn,
      sourceLabel: wmOn ? "Аспект · Активна" : "Аспект · Снята",
      tags: wmOn ? ["Иммун. Страх/Безумие", "+10 Мораль", "−10 мирн. соц."] : ["Обычная психика"],
      summary: wmOn ? "Защита от Страха, Безумия и боевых травм (−10 к мирным соц. тестам)" : "Надеть Маску Войны перед боем",
      offLabel: wmOn ? "Снять" : "Надеть",
      offTooltip: wmOn ? "Снять Маску Войны" : "Надеть Маску Войны (защита от Страха/Безумия/Порчи)"
    });
  }

  const ldState = system?.logisData;
  if (ldState?.hasLogis) {
    const curLd = Number(ldState.cur) || 0;
    const maxLd = Math.max(1, Number(ldState.max) || 1);
    mechanicalStatesList.push({
      kind: curLd < maxLd ? "logisInc" : "",
      name: `Логис-Данные (ЛД): ${curLd}/${maxLd}`,
      img: `${HUD_ICON_DIR}/mod-tech.webp`,
      inactive: curLd <= 0,
      sourceLabel: "Логис-Трекер",
      tags: curLd > 0 ? [`${curLd}/${maxLd} ЛД`] : ["0 ЛД"],
      summary: `Накопленные Логис-Данные: ${curLd}/${maxLd}`,
      offLabel: curLd < maxLd ? "+1 ЛД" : "",
      offTooltip: "Добавить +1 Логис-Данные",
      ...(curLd > 0 ? {
        altKind: "logisDec",
        altLabel: "−1 ЛД",
        altTooltip: "Потратить 1 Логис-Данные"
      } : {})
    });
  }

  const owFlag = typeof actor?.getFlag === "function"
    ? actor.getFlag("warhammer-dbc", "overwatch")
    : actor?.flags?.["warhammer-dbc"]?.overwatch;
  if (owFlag?.active) {
    mechanicalStatesList.push({
      kind: "overwatchOff",
      name: `Дозор${owFlag.weaponName ? `: ${owFlag.weaponName}` : ""}`,
      img: `${HUD_ICON_DIR}/act-aim.webp`,
      sourceLabel: "Боевой манёвр",
      tags: ["Засада / Реакция"],
      summary: "Сектор под наблюдением — выстрел при появлении цели",
      offLabel: "Снять",
      offTooltip: "Завершить режим Дозора (Overwatch)"
    });
  }

  const prcPen = system?.piercingPenalties;
  if (prcPen?.active && prcPen.count > 0) {
    const pTags = [`Застряло: ${prcPen.count}`];
    if (prcPen.allActionsPenalty) pTags.push(`${prcPen.allActionsPenalty} все действ.`);
    if (prcPen.spdPenalty) pTags.push(`${prcPen.spdPenalty} SPD`);
    mechanicalStatesList.push({
      kind: "extractPiercing",
      name: "Проникающее (застрявший снаряд)",
      img: `${HUD_ICON_DIR}/wpn-axe.webp`,
      sourceLabel: "Ранение · Piercing",
      tags: pTags,
      summary: "Извлечение — полудействие (+1 R урон в локацию)",
      offLabel: "Извлечь",
      offTooltip: "Извлечь застрявший снаряд (полудействие, +1 R урон)"
    });
  }

  if (system?.absorption?.hardOverlapWarning) {
    mechanicalStatesList.push({
      kind: "",
      name: "Перекрытие жёсткой брони (Hard)",
      img: `${HUD_ICON_DIR}/mod-armor.webp`,
      sourceLabel: "Предупреждение",
      tags: ["Нельзя носить 2× Hard"],
      summary: system.absorption.hardOverlapWarning,
      offLabel: ""
    });
  }

  const daemonManif = typeof actor?.getFlag === "function"
    ? actor.getFlag("warhammer-dbc", "daemonManifestation")
    : actor?.flags?.["warhammer-dbc"]?.daemonManifestation;
  if (daemonManif?.active && Number(daemonManif.roundsLeft) > 0) {
    mechanicalStatesList.push({
      kind: "",
      name: `Проявление: ${daemonManif.ritualName || "Призыв"}`,
      img: `${HUD_ICON_DIR}/mod-psy.webp`,
      sourceLabel: "Ритуал · Демон",
      durationLabel: `${daemonManif.roundsLeft}/${daemonManif.maxRounds || daemonManif.roundsLeft} р.`,
      tags: [`Осталось ${daemonManif.roundsLeft} р.`],
      summary: "Авто-отсчёт длительности Проявления призванного демона в конце хода",
      offLabel: ""
    });
  }

  const wysFlag = typeof actor?.getFlag === "function"
    ? actor.getFlag("warhammer-dbc", "whatYouSow")
    : actor?.flags?.["warhammer-dbc"]?.whatYouSow;
  if (wysFlag?.active) {
    mechanicalStatesList.push({
      kind: "",
      name: `Что Посеешь… (${wysFlag.ritualName || wysFlag.curseName || "Проклятие"})`,
      img: `${HUD_ICON_DIR}/mod-psy.webp`,
      sourceLabel: "Ритуал · Обратка",
      tags: ["Активное проклятие"],
      summary: "При снятии или отражении проклятия ритуалист принимает обратный удар",
      offLabel: ""
    });
  }

  const w6Curse = system?.wave6Passives?.curse;
  if (w6Curse?.name) {
    const cOn = Boolean(w6Curse.active);
    mechanicalStatesList.push({
      kind: cOn ? "legionCurseOff" : "legionCurseOn",
      name: `Проклятье: ${w6Curse.name}`,
      img: `${HUD_ICON_DIR}/wpn-axe.webp`,
      inactive: !cOn,
      sourceLabel: cOn ? "Геносемя · Активно" : "Геносемя · Сдерживается",
      tags: cOn ? (w6Curse.activeTags?.length ? w6Curse.activeTags : ["Пробуждено"]) : ["Под контролем"],
      summary: w6Curse.summary || "Проклятье Геносемени легиона",
      offLabel: cOn ? "Сдержать" : "Пробудить",
      offTooltip: cOn ? "Подавить / завершить приступ Проклятья Легиона" : "Активировать Проклятье Легиона"
    });
  }

  for (const nr of (system?.necroReactions || [])) {
    mechanicalStatesList.push({
      kind: "necroReact",
      itemId: nr.itemId || nr.key,
      specKey: nr.key,
      quality: nr.quality || "common",
      name: nr.name || nr.label,
      img: `${HUD_ICON_DIR}/mod-tech.webp`,
      sourceLabel: `Некродермис · ${nr.cogCost || 1}⚙`,
      tags: [`Реакция · ${nr.cogCost || 1}⚙`],
      summary: nr.summary || "Реакция некродермисного импланта за 1⚙ Когниции",
      offLabel: `Активировать (${nr.cogCost || 1}⚙)`,
      offTooltip: nr.summary || "Потратить 1⚙ Когниции и активировать реакцию"
    });
  }

  const oxFlag = typeof actor?.getFlag === "function"
    ? actor.getFlag("warhammer-dbc", "oxygen")
    : actor?.flags?.["warhammer-dbc"]?.oxygen;
  if (oxFlag?.active) {
    const curOx = Math.max(0, Number(oxFlag.cur) || 0);
    const maxOx = Math.max(1, Number(oxFlag.max) || 1);
    const unitLbl = oxFlag.unit === "minutes" ? "мин" : "р.";
    mechanicalStatesList.push({
      kind: "oxygenStop",
      name: `Кислород: ${curOx}/${maxOx} ${unitLbl}`,
      img: `${HUD_ICON_DIR}/act-shield.webp`,
      sourceLabel: oxFlag.voidMode ? "Вакуум / Void" : "Среда · Воздух",
      tags: curOx <= 0 ? ["УДУШЬЕ!"] : [`${curOx}/${maxOx} ${unitLbl}`],
      summary: curOx <= 0 ? "Запас воздуха исчерпан — тесты T на удушье" : "Запас кислорода герметичного скафандра/брони",
      offLabel: "Снять",
      offTooltip: "Отключить трекер кислорода",
      ...(curOx < maxOx ? { altKind: "oxygenRefill", altLabel: "Пополн.", altTooltip: "Восполнить запас кислорода" } : {})
    });
  }

  const stanceKey = system?.meleeStance;
  if (stanceKey && stanceKey !== "standard" && MELEE_STANCES[stanceKey]) {
    const st = MELEE_STANCES[stanceKey];
    const tags = [];
    if (st.wsBonus) tags.push(`WS ${_fmtSigned(st.wsBonus)}`);
    if (st.dodgeBonus) tags.push(`Укл. ${_fmtSigned(st.dodgeBonus)}`);
    if (st.parryBonus) tags.push(`Пар. ${_fmtSigned(st.parryBonus)}`);
    mechanicalStatesList.push({
      kind: "stance",
      name: `Стойка: ${st.label}`,
      img: `${HUD_ICON_DIR}/act-parry.webp`,
      sourceLabel: "Рукопашная стойка",
      tags: tags.length ? tags : [st.note || "Активна"],
      summary: tags.join(" · ") || st.note || "",
      offLabel: "Стандарт"
    });
  }

  // 3. Пассивные источники модификаторов (экипированные предметы / установленные импланты / черты с эффектами)
  const passiveModItems = [];
  const frameState = resolveActorFrameState(items);
  for (const it of items) {
    const s = it.system || {};
    const isEquipType = ["gear", "tool", "armor", "weapon", "forcefield", "armorMod", "weaponMod"].includes(it.type);
    const isImplantType = it.type === "implant" || it.type === "cybernetic";
    if (isEquipType && !s.equipped) continue;
    if (isImplantType && !(typeof it.getFlag === "function" ? it.getFlag("warhammer-dbc", "installed") : it.flags?.["warhammer-dbc"]?.installed)) continue;
    if (it.type === "psychicPower" || it.type === "techPower") continue;

    const gearBonuses = Array.isArray(s.bonuses) ? s.bonuses.filter(b => Number(b?.value)) : [];

    if (isImplantType) {
      const tags = formatImplantAutoChips(it, { qualityBoost: frameState.qualityBoost, frameState });
      const cat = String(s.category || "").toLowerCase();
      if (cat === "bionic") {
        const kind = classifyImplant(it.name, s.installed, cat)?.kind;
        if ((kind === "arm" && !Number(s.effects?.apArms)) || (kind === "leg" && !Number(s.effects?.apLegs))) {
          tags.push(kind === "arm" ? "+2 AP (бион. рука)" : "+2 AP (бион. нога)");
        }
      } else if (cat === "bioimplant") {
        if (/flesh-?crafted\s+arm|биологическ[а-яё]*\s+рук/i.test(String(it.name || ""))) tags.push("+1 T.b поглощения (рука)");
        if (/flesh-?crafted\s+leg|биологическ[а-яё]*\s+ног/i.test(String(it.name || ""))) tags.push("+1 T.b поглощения (нога)");
      }
      const mech = implantMech(it.name, cat);
      if (mech) {
        const effQ = effectiveImplantQuality(it, frameState.qualityBoost);
        const q = effQ === "artisan" ? "best" : effQ;
        if (mech.energyMax) {
          const ev = typeof mech.energyMax === "object" ? (mech.energyMax[q] ?? 0) : mech.energyMax;
          if (ev) tags.push(`${_fmtSigned(ev)}⚡ макс.`);
        }
        if (mech.compensator && (!mech.compensatorRequiresToggle || isImplantToggleActive(it, mech))) {
          const cv = Number(mech.compensator[q]) || 0;
          if (cv) tags.push(`${_fmtSigned(cv)} Компенсатор`);
        }
        if (mech.cognitionRegen && (!mech.cognitionRegenRequiresToggle || isImplantToggleActive(it, mech))) {
          const rv = typeof mech.cognitionRegen === "object" ? (mech.cognitionRegen[q] ?? 0) : mech.cognitionRegen;
          if (rv) tags.push(`${_fmtSigned(rv)}⚙/Ход`);
        }
      }
      for (const b of gearBonuses) tags.push(`${b.skill || "Тест"} ${_fmtSigned(b.value)}`);
      if (!tags.length) continue;
      passiveModItems.push({
        id: it.id,
        name: it.name,
        type: it.type,
        tags,
        summary: tags.join(" · ")
      });
      continue;
    }

    if (it.type === "mutation") {
      const mInfo = formatMutationAutoChips(it, actor);
      const tags = [...mInfo.chips, ...mInfo.testChips.slice(0, 2)];
      if (!tags.length) continue;
      passiveModItems.push({
        id: it.id,
        name: mInfo.currentSub ? `${it.name} (${mInfo.currentSub})` : it.name,
        type: it.type,
        tags,
        summary: tags.join(" · ")
      });
      continue;
    }

    const fx = s.effects || {};
    const hasNumFx = Boolean(
      fx.charBonusStat && Number(fx.charBonusValue)
      || fx.charBonuses?.some(c => c?.stat && Number(c.value))
      || fx.charValueBonuses?.some(c => c?.stat && Number(c.value))
      || gearBonuses.length > 0
      || Number(fx.armourAll) || Number(fx.naturalArmour) || Number(fx.machine)
      || Number(fx.apAll) || Number(fx.apHead) || Number(fx.apBody) || Number(fx.apArms) || Number(fx.apLeftArm) || Number(fx.apRightArm) || Number(fx.apLegs)
      || Number(fx.initMod) || Number(fx.speedMod) || Number(fx.sizeMod)
      || Number(fx.fearRating) || Number(fx.fearDelta) || Number(fx.flyer) || Number(fx.flyerAgMult)
      || Number(fx.regen) || Number(fx.ablativeWounds) || Number(fx.daemonic)
      || Number(fx.woundsBonus) || Number(fx.tbAbsorption) || Number(fx.tbAbsorptionBody)
    );
    if (!hasNumFx) continue;
    const tags = [];
    if (fx.charBonusStat && Number(fx.charBonusValue)) tags.push(`Неест. ${CHARACTERISTICS[fx.charBonusStat]?.abbr || fx.charBonusStat} ${_fmtSigned(fx.charBonusValue)}`);
    if (Number(fx.daemonic) > 0) tags.push(`Daemonic +${fx.daemonic}`);
    if (Number(fx.regen) > 0) tags.push(`Реген. ${fx.regen}`);
    if (Number(fx.ablativeWounds) > 0) tags.push(`Аблатив +${fx.ablativeWounds}`);
    if (Number(fx.apLeftArm) > 0) tags.push(`AP Л.рука +${fx.apLeftArm}`);
    if (Number(fx.apRightArm) > 0) tags.push(`AP П.рука +${fx.apRightArm}`);
    if (Number(fx.fearDelta) > 0 && !Number(fx.fearRating)) tags.push(`Страх +${fx.fearDelta}`);
    for (const cb of (fx.charBonuses || [])) if (cb?.stat && Number(cb.value)) tags.push(`Неест. ${CHARACTERISTICS[cb.stat]?.abbr || cb.stat} ${_fmtSigned(cb.value)}`);
    for (const cb of (fx.charValueBonuses || [])) if (cb?.stat && Number(cb.value)) tags.push(`${CHARACTERISTICS[cb.stat]?.abbr || cb.stat} ${_fmtSigned(cb.value)}`);
    for (const b of gearBonuses) tags.push(`${b.skill || "Тест"} ${_fmtSigned(b.value)}`);
    const ap = (Number(fx.armourAll) || 0) + (Number(fx.naturalArmour) || 0) + (Number(fx.machine) || 0);
    if (ap) tags.push(`AP ${_fmtSigned(ap)}`);
    if (Number(fx.tbAbsorption)) tags.push(`${_fmtSigned(fx.tbAbsorption)} T.b погл.`);
    if (Number(fx.tbAbsorptionBody)) tags.push(`${_fmtSigned(fx.tbAbsorptionBody)} T.b торс`);
    if (Number(fx.woundsBonus)) tags.push(`${_fmtSigned(fx.woundsBonus)} Ран`);
    if (Number(fx.initMod)) tags.push(`Иниц. ${_fmtSigned(fx.initMod)}`);
    if (Number(fx.speedMod)) tags.push(`Скор. ${_fmtSigned(fx.speedMod)}`);
    if (Number(fx.sizeMod)) tags.push(`Разм. ${_fmtSigned(fx.sizeMod)}`);
    if (Number(fx.fearRating)) tags.push(`Страх ${fx.fearRating}`);
    if (Number(fx.flyer)) tags.push(`Полёт ${fx.flyer}`);
    passiveModItems.push({
      id: it.id,
      name: it.name,
      type: it.type,
      tags,
      summary: tags.join(" · ")
    });
  }

  const aeActive = activeEffectsList.filter(e => !e.disabled).length;
  const aeDisabled = activeEffectsList.length - aeActive;
  const statesCount = mechanicalStatesList.length;
  const totalActive = aeActive + statesCount;
  const totalAll = activeEffectsList.length + statesCount;

  context.activeEffectsList = activeEffectsList;
  context.mechanicalStatesList = mechanicalStatesList;
  context.passiveModItems = passiveModItems;
  context.buffsSummary = {
    aeActive,
    aeDisabled,
    statesCount,
    passiveCount: passiveModItems.length,
    totalActive,
    totalAll,
    hasAnyActive: totalActive > 0,
    hasAny: totalAll > 0
  };
}
