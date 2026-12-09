// module/sheets/helpers/active-buffs.mjs
// Сборка контекста всех механических баффов, дебаффов, ActiveEffect и активных режимов актора
// для полосы на «Показателях» и панели «Тело → Эффекты» с 1-клик управлением.

import { CHARACTERISTICS } from "../../constants/characteristics.mjs";
import { CONDITIONS_DEF } from "../../constants/conditions.mjs";
import { MELEE_STANCES } from "../../constants/combat.mjs";
import { DRUG_CHAR_KEYS } from "../../constants/items.mjs";
import { getAblativeLayers } from "../../automation/combat/ablative-undo.mjs";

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

  if ((m = key.match(/^(?:system\.characteristics\.([a-z]+)\.(?:total|mod|base)|wda\.char\.([a-z]+)(?:\.mod)?)$/))) {
    const stat = m[1] || m[2];
    const abbr = CHARACTERISTICS[stat]?.abbr || stat.toUpperCase();
    return `${abbr} ${val}`;
  }
  if ((m = key.match(/^system\.characteristics\.([a-z]+)\.bonus$/))) {
    const abbr = CHARACTERISTICS[m[1]]?.abbr || m[1].toUpperCase();
    return `${abbr}.b ${val}`;
  }
  if ((m = key.match(/^(?:wda\.unnatural\.([a-z]+)|wda\.char\.([a-z]+)\.unnatural)$/))) {
    const stat = m[1] || m[2];
    const abbr = CHARACTERISTICS[stat]?.abbr || stat.toUpperCase();
    return `Неест. ${abbr} ${val}`;
  }
  if (key === "wda.armour.all" || key === "wda.armor.all" || key === "system.absorption.all") return `AP все ${val}`;
  if ((m = key.match(/^(?:wda\.armou?r|system\.absorption)\.([a-zA-Z]+)$/))) {
    return `AP ${LOC_LABELS[m[1]] || m[1]} ${val}`;
  }
  if (key === "system.initiative" || key === "wda.init") return `Иниц. ${val}`;
  if (key === "system.movement.spd" || key === "wda.spd" || key === "wda.speed") return `Скорость ${val}`;
  if (key === "wda.flyer") return `Полёт ${ch.value}`;
  if (key === "wda.woundsMax") return `Макс. Раны ${val}`;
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
      const parts = [];
      if (Number(wb.dmgBonus)) parts.push(`ур. ${_fmtSigned(wb.dmgBonus)}`);
      if (Number(wb.penBonus)) parts.push(`проб. ${_fmtSigned(wb.penBonus)}`);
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
    img: String(ef?.img || ef?.icon || "icons/svg/aura.svg"),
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
        img: it.img || "icons/svg/daze.svg",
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
        img: it.img || "icons/svg/upgrade.svg",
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
        img: it.img || "icons/svg/eye.svg",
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
        img: it.img || "icons/svg/acid.svg",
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
      img: "icons/svg/shield.svg",
      sourceLabel: "Аблативная броня",
      durationLabel: layer.expiresRound != null ? `до р.${layer.expiresRound}` : "",
      tags,
      summary: tags.join(" · "),
      offLabel: "Снять"
    });
  }

  if (system?.frenzyActive) {
    const tags = ["+10 WS/S/T/W", "−20 BS/Int/Fel"];
    mechanicalStatesList.push({
      kind: "frenzy",
      name: "Ярость (Frenzy)",
      img: "icons/svg/fire.svg",
      sourceLabel: "Боевой режим",
      tags,
      summary: tags.join(" · "),
      offLabel: "Выкл"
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
      img: "icons/svg/sword.svg",
      sourceLabel: "Рукопашная стойка",
      tags: tags.length ? tags : [st.note || "Активна"],
      summary: tags.join(" · ") || st.note || "",
      offLabel: "Стандарт"
    });
  }

  // 3. Пассивные источники модификаторов (экипированные предметы / установленные импланты / черты с эффектами)
  const passiveModItems = [];
  for (const it of items) {
    const s = it.system || {};
    const fx = s.effects || {};
    const gearBonuses = Array.isArray(s.bonuses) ? s.bonuses.filter(b => Number(b?.value)) : [];
    const hasNumFx = Boolean(
      fx.charBonusStat && Number(fx.charBonusValue)
      || fx.charBonuses?.some(c => c?.stat && Number(c.value))
      || fx.charValueBonuses?.some(c => c?.stat && Number(c.value))
      || gearBonuses.length > 0
      || Number(fx.armourAll) || Number(fx.naturalArmour) || Number(fx.machine)
      || Number(fx.initMod) || Number(fx.speedMod) || Number(fx.sizeMod)
      || Number(fx.fearRating) || Number(fx.flyer)
    );
    if (!hasNumFx) continue;
    const isEquipType = ["gear", "tool", "armor", "weapon", "forcefield", "armorMod", "weaponMod"].includes(it.type);
    const isImplantType = it.type === "implant" || it.type === "cybernetic";
    if (isEquipType && !s.equipped) continue;
    if (isImplantType && !it.getFlag?.("warhammer-dbc", "installed")) continue;
    if (it.type === "psychicPower" || it.type === "techPower") continue;
    const tags = [];
    if (fx.charBonusStat && Number(fx.charBonusValue)) tags.push(`Неест. ${CHARACTERISTICS[fx.charBonusStat]?.abbr || fx.charBonusStat} ${_fmtSigned(fx.charBonusValue)}`);
    for (const cb of (fx.charBonuses || [])) if (cb?.stat && Number(cb.value)) tags.push(`Неест. ${CHARACTERISTICS[cb.stat]?.abbr || cb.stat} ${_fmtSigned(cb.value)}`);
    for (const cb of (fx.charValueBonuses || [])) if (cb?.stat && Number(cb.value)) tags.push(`${CHARACTERISTICS[cb.stat]?.abbr || cb.stat} ${_fmtSigned(cb.value)}`);
    for (const b of gearBonuses) tags.push(`${b.skill || "Тест"} ${_fmtSigned(b.value)}`);
    const ap = (Number(fx.armourAll) || 0) + (Number(fx.naturalArmour) || 0) + (Number(fx.machine) || 0);
    if (ap) tags.push(`AP ${_fmtSigned(ap)}`);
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
