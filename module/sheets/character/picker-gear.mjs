// module/sheets/character/picker-gear.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Единая Библиотека Арсенала и Снаряжения (Warhammer DBC · 7-темный Реликварий).
//  Поддерживает два режима:
//    • Лист персонажа (`openGearPicker(sheet)`): выдача предмета на актёра;
//    • Биржа и Обмен (`openArsenalBrowser({ onPick, tradeSide, market })`):
//      выбор предмета прямо в чаши «Получаем» / «Отдаём» с расчётом ОЦ и спроса.
// ════════════════════════════════════════════════════════════════════════════

import { DAMAGE_TYPES, AVAILABILITY, WEAPON_CLASSES } from "../../constants/items.mjs";
import { gearNameRu } from "../../constants/gear-localization.mjs";
import { WEAPON_PROPERTIES } from "../../constants/weapon-properties.mjs";
import {
  applyQualityChoiceSelection,
  buildQualityChoicePayload,
  computeQualityPreview,
  qualityListFor,
  renderQualityChoiceHtml,
  resolveQualityChoiceSpec,
  stampQualityOriginFlags,
  toggleQualityChoiceKey
} from "../../constants/quality.mjs";
import {
  TRADE_QUALITY,
  TRADE_SCALES,
  computeLotBaseValue,
  describeLotPricing,
  effectiveLotRarity,
  itemDocToTradeLot,
  marketDemandForLot,
  parseItemAvailability
} from "../../constants/trade-barter.mjs";
import { esc } from "../../helpers/html.mjs";
import { isHouseruleDocAllowed } from "../../helpers/houserules.mjs";
import { resolveSheetItemIcon } from "../../helpers/hud-icons.mjs";
import { ensureStyle } from "../../helpers/lazy-css.mjs";
import { packDocs } from "../../helpers/pack-cache.mjs";
import { IMPL_CAT } from "../helpers/combat-gear.mjs";
import { Dialog, centerPicker, pickerPos } from "./shared.mjs";

const IMPL_QUAL_LABEL = { poor: "Poor.Q", common: "Comm.Q", good: "Good.Q", best: "Best.Q", artisan: "Arts.Q" };

export const GEAR_PACKS = Object.freeze([
  { key: "weapons",         id: "warhammer-dbc.weapons",         label: "Оружие",           icon: "fa-crosshairs" },
  { key: "armor",           id: "warhammer-dbc.armor",           label: "Броня",            icon: "fa-shield-halved" },
  { key: "shields",         id: "warhammer-dbc.shields",         label: "Силовые щиты",     icon: "fa-circle-radiation" },
  { key: "weapon-mods",     id: "warhammer-dbc.weapon-mods",     label: "Моды оружия",      icon: "fa-screwdriver-wrench" },
  { key: "armor-mods",      id: "warhammer-dbc.armor-mods",      label: "Моды брони",       icon: "fa-layer-group" },
  { key: "armour-systems",  id: "warhammer-dbc.armour-systems",  label: "Системы брони",    icon: "fa-microchip" },
  { key: "ammunition",      id: "warhammer-dbc.ammunition",      label: "Боеприпасы",       icon: "fa-burst" },
  { key: "gear",            id: "warhammer-dbc.gear",            label: "Снаряжение",       icon: "fa-toolbox" },
  { key: "tools",           id: "warhammer-dbc.tools",           label: "Инструменты",      icon: "fa-wrench" },
  { key: "chemistry",       id: "warhammer-dbc.chemistry",       label: "Химия и стимы",    icon: "fa-flask" },
  { key: "implants",        id: "warhammer-dbc.implants",        label: "Импланты",         icon: "fa-heart-pulse" },
  { key: "ship-components", id: "warhammer-dbc.ship-components", label: "Узлы корабля",     icon: "fa-rocket", shipOnly: true }
]);

const SHIP_COMP_KIND_RU = {
  hull: "Корпус", drive: "Двигатель", warp: "Варп-двигатель", gellar: "Поле Геллера",
  voidShield: "Пустотный щит", bridge: "Мостик", lifeSustainer: "Жизнеобеспечение",
  quarters: "Отсеки", augur: "Ауспик", weapon: "Орудие", hold: "Трюм", supplemental: "Улучшение"
};

function rarityBadgeText(r) {
  return r > 0 ? `R +${r}` : r < 0 ? `R −${Math.abs(r)}` : "R 0";
}

function rarityTone(r) {
  if (r >= 3) return "legend";
  if (r >= 1) return "rare";
  if (r <= -2) return "common";
  return "scarce";
}

export function gearChips(doc) {
  const g = doc.system || {};
  const bits = [];
  if (doc.type === "weapon") {
    if (g.damage) bits.push(`${g.damage}${g.damageType ? ` ${DAMAGE_TYPES[g.damageType] || g.damageType}` : ""}`);
    if (Number(g.penetration)) bits.push(`Проб. ${g.penetration}`);
    if (g.range) bits.push(`${g.range}м`);
    if (g.rof_semi || g.rof_full) bits.push(`RoF ${g.rof_single || "–"}/${g.rof_semi || "–"}/${g.rof_full || "–"}`);
  } else if (doc.type === "armor") {
    bits.push(`AP ${g.head || 0}/${g.body || 0}/${g.leftArm || 0}/${g.leftLeg || 0}`);
    if (g.strengthBonus) bits.push(`S +${g.strengthBonus}`);
    const wBon = Number(g.woundsBonus) || Number(g.wpBonus) || 0;
    if (wBon) bits.push(`Раны +${wBon}`);
    else if (g.woundsFormula) bits.push(`Раны +${g.woundsFormula}`);
  } else if (doc.type === "forcefield") {
    bits.push(`Щит ${g.ratingMin || 1}–${g.ratingMax || 0}`);
    const ov = g.overloadThreshold ?? g.overload;
    if (ov) bits.push(`Перегр. ${ov}`);
  } else if (doc.type === "implant" || doc.type === "cybernetic") {
    const catLbl = IMPL_CAT[g.category] ?? g.category;
    if (catLbl) bits.push(catLbl);
    const qLbl = IMPL_QUAL_LABEL[g.quality];
    if (qLbl) bits.push(qLbl);
  } else if (doc.type === "component") {
    if (SHIP_COMP_KIND_RU[g.kind]) bits.push(SHIP_COMP_KIND_RU[g.kind]);
    if (Number(g.power)) bits.push(`Эн. ${g.power}`);
    if (Number(g.space)) bits.push(`Мес. ${g.space}`);
  } else if (doc.type === "armorMod" || doc.type === "weaponMod") {
    const slotOrCat = g.category ?? g.slot;
    const grp = g.modGroup ?? g.group;
    if (slotOrCat) bits.push(slotOrCat);
    if (grp) bits.push(grp);
  } else if (doc.type === "drug") {
    if (g.duration) bits.push(g.duration);
  }
  if (Number(g.weight) > 0) bits.push(`${g.weight} кг`);
  return bits;
}

export function weaponPropLabels(doc, qPrev = null) {
  const raw = doc.system?.weaponProps ?? doc.system?.properties;
  const list = Array.isArray(raw) ? raw : (raw && typeof raw === "object" ? Object.keys(raw).filter(k => raw[k]) : []);
  const out = [];
  const seenKeys = new Set();
  const losesPrim = Boolean(qPrev?.weapon?.losesPrimitive || qPrev?.armor?.losesPrimitive);
  for (const p of list) {
    const key = typeof p === "string" ? p : p?.key;
    if (!key) continue;
    seenKeys.add(key);
    const rating = typeof p === "object" ? p?.rating : null;
    const def = WEAPON_PROPERTIES[key];
    const lbl = def?.label || key;
    const text = rating ? `${lbl} (${rating})` : lbl;
    if (key === "primitive" && losesPrim) {
      out.push({ text: `${text} (снято ${qPrev.info.abbr})`, tone: "removed" });
    } else {
      out.push({ text, tone: "base" });
    }
  }
  if (qPrev?.weapon?.grantsProps?.length) {
    for (const key of qPrev.weapon.grantsProps) {
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      const lbl = WEAPON_PROPERTIES[key]?.label || key;
      out.push({ text: `+ ${lbl} (${qPrev.info.abbr})`, tone: "added" });
    }
  }
  if (qPrev?.weapon?.grantsPropChoice?.length) {
    if (qPrev.weapon.chosenProp) {
      const lbl = WEAPON_PROPERTIES[qPrev.weapon.chosenProp]?.label || qPrev.weapon.chosenProp;
      out.push({ text: `✓ ${lbl} (${qPrev.info.abbr})`, tone: "added" });
    } else {
      const names = qPrev.weapon.grantsPropChoice.map(k => WEAPON_PROPERTIES[k]?.label || k);
      out.push({ text: `? Выберите: ${names.join(" / ")} (${qPrev.info.abbr})`, tone: "pick-pending" });
    }
  }
  if (qPrev?.armor?.addsJoints) {
    out.push({ text: `+ Сочленения (${qPrev.info.abbr})`, tone: "warn" });
  }
  if (qPrev?.armor?.runesOfProtection > 0) {
    out.push({ text: `+ Руны Защиты (+${qPrev.armor.runesOfProtection} бPR)`, tone: "added" });
  }
  if (qPrev?.armor?.jointAimMod) {
    out.push({ text: `Сочленения/визоры ${qPrev.armor.jointAimMod}`, tone: "added" });
  }
  if (qPrev?.armor?.apJoints > 0) {
    out.push({ text: `+${qPrev.armor.apJoints} AP в сочленения`, tone: "added" });
  }
  if (qPrev?.forcefield?.painReroll) {
    out.push({ text: "Переброс щита за Очки Боли", tone: "added" });
  }
  if (qPrev?.forcefield?.fateReroll) {
    out.push({ text: "Переброс щита за Очки Судьбы", tone: "added" });
  }
  return out;
}

const DMG_SHORT = {
  energy: "Энерг.",
  impact: "Ударн.",
  rending: "Режущ.",
  blast: "Взрыв.",
  explosive: "Взрыв.",
  chemical: "Химич."
};

const sgn = (n) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : "0");

function tradePricePreview(doc, { market = null, tradeSide = "want", quality = null, qty = 1, scale = "single", markets = null } = {}) {
  const lot = itemDocToTradeLot(doc, { qualityOverride: quality, qty, scale });
  const base = computeLotBaseValue(lot);
  const note = describeLotPricing(lot);
  const effRarity = effectiveLotRarity(lot);
  if (!market) return { base, effective: base, note, effRarity, demand: { mult: 1, status: "norm", label: "База", blocked: false } };
  const dem = marketDemandForLot(market, lot, tradeSide, markets || [market]);
  if (dem.blocked) return { base, effective: 0, note, effRarity, demand: dem };
  const spread = tradeSide === "want" ? (1 + (Number(market.spread) || 0)) : 1;
  return { base, effective: Math.round(base * dem.mult * spread), note, effRarity, demand: dem };
}

export function buildDossierHtml(entry, { isTradeMode, tradeSide, market, markets, pickLabel, actorName, selQuality, selScale, selQty, selChoices = null }) {
  if (!entry) {
    return `<div class="lb-detail-empty"><i class="fa-solid fa-book-open"></i><b>Выберите позицию из реестра</b><small>Клик по любой строке откроет полное досье, характеристики и параметры выдачи.</small></div>`;
  }
  const { doc, packMeta, folderLabel, displayName, iconSrc, rarity } = entry;
  const g = doc.system || {};
  const qPrev = computeQualityPreview(doc, selQuality, selChoices);
  const effQual = qPrev?.quality || selQuality || "common";
  const rText = AVAILABILITY[String(rarity)] || rarityBadgeText(rarity);
  const price = tradePricePreview(doc, { market, tradeSide, quality: effQual, qty: selQty, scale: selScale, markets });

  // Каждая ячейка: [подпись, значение, измененоЛиКачеством, подсказка]
  const stats = [];
  if (doc.type === "weapon" && qPrev?.weapon) {
    const w = qPrev.weapon;
    const wClass = g.weaponClass ?? g.class;
    if (wClass) stats.push(["Класс", WEAPON_CLASSES[wClass] || wClass, false, ""]);
    if (w.effDamage) {
      const dtFull = g.damageType ? (DAMAGE_TYPES[g.damageType] || g.damageType) : "";
      const dtShort = g.damageType ? (DMG_SHORT[g.damageType] || dtFull) : "";
      const dmgTxt = dtShort ? `${w.effDamage} · ${dtShort}` : w.effDamage;
      const tipBits = [];
      if (dtFull) tipBits.push(`Тип: ${dtFull}`);
      if (w.damageChanged) tipBits.push(`База: ${w.baseDamage} · Качество (${qPrev.info.abbr}): ${sgn(w.damageMod)}`);
      stats.push(["Урон", dmgTxt, w.damageChanged, tipBits.join(" · ")]);
    }
    const penTxt = w.penChanged ? `${w.effPen} (${sgn(w.penMod)})` : String(w.effPen);
    stats.push(["Пробитие", penTxt, w.penChanged, w.penChanged ? `База: ${w.basePen} · Качество (${qPrev.info.abbr}): ${sgn(w.penMod)}` : ""]);
    if (w.testMod) {
      stats.push(["Тесты с оружием", sgn(w.testMod), true, `Модификатор всех тестов (${qPrev.info.abbr} · ${qPrev.factionLabel})`]);
    }
    if (w.reliabilityMod) {
      stats.push(["Надёжность", sgn(w.reliabilityMod), true, `Модификатор Надёжности (${qPrev.info.abbr} · ${qPrev.factionLabel})`]);
    }
    if (w.maxDrawMod) {
      stats.push(["Натяжение (Draw)", sgn(w.maxDrawMod), true, `Изменение maxDraw лука (${qPrev.info.abbr})`]);
    }
    if (w.opticSlots > 2) {
      stats.push(["Слоты прицелов", `${w.opticSlots} приц.`, true, `Эльдарское оружие: 2 базовых + ${w.opticSlots - 2} за качество ${qPrev.info.abbr}`]);
    }
    if (g.range) stats.push(["Дальность", `${g.range} м`, false, ""]);
    if (g.rof_single || g.rof_semi || g.rof_full) stats.push(["Скорострельность", `${g.rof_single || "–"}/${g.rof_semi || "–"}/${g.rof_full || "–"}`, false, ""]);
    const magMax = g.magazineMax ?? g.clip?.max;
    if (magMax) stats.push(["Магазин", `${magMax}`, false, ""]);
    if (g.reload && g.reload !== "–" && g.reload !== "-") stats.push(["Перезарядка", g.reload, false, ""]);
  } else if (doc.type === "armor" && qPrev?.armor) {
    const a = qPrev.armor;
    const apTip = a.apChanged ? `Качество (${qPrev.info.abbr}): ${sgn(a.apAdd)} AP ко всем защищённым зонам` : "";
    stats.push(["Голова / Торс", `${a.zones.head} / ${a.zones.body}${a.apChanged ? ` (${sgn(a.apAdd)})` : ""}`, a.apChanged, apTip]);
    stats.push(["Руки / Ноги", `${a.zones.leftArm} / ${a.zones.leftLeg}${a.apChanged ? ` (${sgn(a.apAdd)})` : ""}`, a.apChanged, apTip]);
    if (a.hasMaxAgCap) {
      const mTxt = a.maxAgChanged ? `${a.effMaxAg} (${sgn(a.maxAgiMod)})` : String(a.effMaxAg);
      stats.push(["Макс. Ловкость", mTxt, a.maxAgChanged, a.maxAgChanged ? `База: ${a.baseMaxAg} · Качество: ${sgn(a.maxAgiMod)}` : ""]);
    }
    if (a.agiTestMod) stats.push(["Тесты Ловкости", sgn(a.agiTestMod), true, "Штраф брони низкого качества (Poor.Q)"]);
    if (a.voidAirLabel) stats.push(["Запас воздуха", a.voidAirLabel, effQual !== "common", `Пустотная броня (${qPrev.info.abbr})`]);
    if (g.strengthBonus) stats.push(["Бонус Силы", `+${g.strengthBonus}`, false, ""]);
    const wBon = Number(g.woundsBonus) || Number(g.wpBonus) || 0;
    if (wBon || g.woundsFormula) {
      const wLabel = [wBon ? `+${wBon}` : "", g.woundsFormula ? `+${g.woundsFormula}` : ""].filter(Boolean).join(" ");
      stats.push(["Бонус Ран (W)", wLabel, false, "Прибавляется к максимуму Ран, пока броня надета"]);
    }
  } else if (doc.type === "forcefield" && qPrev?.forcefield) {
    const f = qPrev.forcefield;
    stats.push(["Рейтинг поля", `${f.ratingMin}–${f.effRatingMax}${f.ratingChanged ? ` (${sgn(f.effRatingMax - f.baseRatingMax)})` : ""}`, f.ratingChanged, f.ratingChanged ? `База: ${f.ratingMin}–${f.baseRatingMax}` : ""]);
    if (f.baseOverload > 0) {
      const dOv = f.effOverload - f.baseOverload;
      stats.push(["Перегрузка", `${f.effOverload}${f.overloadChanged ? ` (${sgn(dOv)})` : ""}`, f.overloadChanged, f.overloadChanged ? `База: ${f.baseOverload} · Качество: ${qPrev.info.abbr}` : ""]);
    }
  } else if (doc.type === "component" && qPrev?.component) {
    const c = qPrev.component;
    if (SHIP_COMP_KIND_RU[g.kind]) stats.push(["Тип узла", SHIP_COMP_KIND_RU[g.kind], false, ""]);
    if (g.power != null) stats.push(["Энергия", `${c.effPower}${c.powerChanged ? ` (база ${c.basePower})` : ""}`, c.powerChanged, ""]);
    if (g.space != null) stats.push(["Место", `${c.effSpace}${c.spaceChanged ? ` (база ${c.baseSpace})` : ""}`, c.spaceChanged, ""]);
    if (g.sp != null) stats.push(["Очки корабля", `${c.effSp}${c.spChanged ? ` (${sgn(c.spDelta)})` : ""}`, c.spChanged, ""]);
    if (c.weapon) {
      const cw = c.weapon;
      if (cw.baseStrength || cw.effStrength) {
        stats.push(["Сила (S)", `${cw.effStrength}${cw.strengthChanged ? ` (база ${cw.baseStrength})` : ""}`, cw.strengthChanged, ""]);
      }
      if (cw.effDamage) {
        stats.push(["Урон залпа", cw.effDamage, cw.damageChanged, cw.damageChanged ? `База: ${cw.baseDamage}` : ""]);
      }
      if (cw.baseCrit || cw.effCrit) {
        stats.push(["Крит", `${cw.effCrit}${cw.critChanged ? ` (база ${cw.baseCrit})` : ""}`, cw.critChanged, ""]);
      }
      if (cw.baseRange || cw.effRange) {
        stats.push(["Дальность", `${cw.effRange} ПЕ${cw.rangeChanged ? ` (база ${cw.baseRange})` : ""}`, cw.rangeChanged, ""]);
      }
    }
  } else if (qPrev?.rig) {
    const r = qPrev.rig;
    if (r.comfortLabel) stats.push(["Удобство", r.comfortLabel, effQual !== "common", ""]);
    const slotTxt = [
      ...(r.slots || []).map(sl => `${sl.size}×${sl.count}`),
      ...(r.magLocks || []).map(ml => `Замки ${ml.size}×${ml.count}`)
    ].join(" · ");
    if (slotTxt) stats.push(["Слоты", slotTxt, effQual !== "common", "", true]);
  } else if (doc.type === "implant" || doc.type === "cybernetic") {
    if (g.category) stats.push(["Категория", IMPL_CAT[g.category] || g.category, false, ""]);
    if (qPrev?.auto?.testMod) stats.push(["Тесты", sgn(qPrev.auto.testMod), true, `Качество (${qPrev.info.abbr})`]);
  } else if (qPrev?.auto?.testMod) {
    stats.push(["Тесты", sgn(qPrev.auto.testMod), true, `Качество (${qPrev.info.abbr} · ${qPrev.factionLabel})`]);
  }
  if (Number(g.weight) > 0) stats.push(["Вес", `${g.weight} кг`, false, ""]);
  stats.push(["Редкость", rText, false, ""]);
  stats.push(["Базовая цена", `${price.base} ОЦ`, false, ""]);
  if (price.note) stats.push(["Оценка", price.note, false, "", true]);

  const props = weaponPropLabels(doc, qPrev);
  const choiceHtml = renderQualityChoiceHtml(qPrev?.choiceSpec, { compact: true, editable: true });
  const qLines = [...(qPrev?.reminders || [])];
  if (qPrev?.specific) qLines.push(`Особый эффект (${qPrev.info.abbr}): ${qPrev.specific}`);
  const descRaw = [g.special, g.effect, g.benefit, g.description, g.notes].filter(Boolean).join("\n\n") || "Описание отсутствует.";
  const showAltName = displayName.toLowerCase() !== String(doc.name || "").trim().toLowerCase();
  const hasQualityField = ["weapon", "armor", "implant", "cybernetic", "gear", "tool", "forcefield", "component"].includes(doc.type);

  const allowedQualKeys = new Set(qPrev?.allowedQualities || qualityListFor(doc));
  const qualOpts = Object.values(TRADE_QUALITY)
    .filter(q => allowedQualKeys.has(q.key) || q.key === effQual)
    .map(q => `<option value="${q.key}" ${q.key === effQual ? "selected" : ""}>${esc(q.label)}</option>`).join("");
  const scaleOpts = Object.values(TRADE_SCALES).filter(s => !s.isCargo)
    .map(s => `<option value="${s.key}" ${s.key === selScale ? "selected" : ""}>${esc(s.label)}</option>`).join("");

  const ctaLabel = isTradeMode
    ? `${pickLabel} (${price.effective} ОЦ)`
    : `Добавить на лист «${actorName}»`;

  return `<div class="lb-dos">
    <header class="lb-dos-head">
      <div class="lb-dos-ico"><img src="${esc(iconSrc)}" alt=""/></div>
      <div class="lb-dos-title">
        <div class="lb-dos-crumb">${esc(packMeta.label)} · ${esc(folderLabel)}</div>
        <h3>${esc(displayName)}</h3>
        ${showAltName ? `<div class="lb-dos-sub">${esc(doc.name)}</div>` : ""}
      </div>
    </header>
    <div class="lb-dos-badges">
      <span class="lb-rpill is-${rarityTone(rarity)}">${esc(rText)}</span>
      ${qPrev && effQual !== "common"
        ? `<span class="lb-dpill is-qtag is-q-${esc(effQual)}" data-tooltip="Таблица качества: ${esc(qPrev.factionLabel)}">${esc(qPrev.info.abbr)}${qPrev.eldar ? " · Аэльдари" : qPrev.drukhari ? " · Друкхари" : ""}</span>`
        : ""}
      ${isTradeMode && market
        ? `<span class="lb-dpill is-${esc(price.demand.status)}">${esc(price.demand.label)} · <b>${price.effective} ОЦ</b></span>`
        : `<span class="lb-dpill is-norm">Оценка: <b>${price.base} ОЦ</b></span>`}
    </div>
    <div class="lb-dos-scroll">
      <div class="lb-dos-stats">
        ${stats.map(([k, v, mod, tip, wide]) => `<div class="${mod ? "is-qmod" : ""}${wide ? " is-wide" : ""}"${tip ? ` data-tooltip="${esc(tip)}"` : ""}><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join("")}
      </div>
      ${props.length ? `<div class="lb-dos-props">${props.map(p => `<span class="is-${esc(p.tone)}">${esc(p.text)}</span>`).join("")}</div>` : ""}
      ${choiceHtml}
      ${qLines.length ? `<div class="lb-dos-qbox is-q-${esc(effQual)}"><b>${esc(qPrev.info.label)} (${esc(qPrev.info.abbr)}) · ${esc(qPrev.factionLabel)}</b><p>${qLines.map(l => esc(l)).join("<br>")}</p></div>` : ""}
      <div class="lb-dos-body">${esc(descRaw).replace(/\n/g, "<br>")}</div>
    </div>
    <footer class="lb-dos-foot">
      ${(isTradeMode || hasQualityField) ? `<div class="lb-dos-opts">
        <select data-lb-qual aria-label="Качество">${qualOpts}</select>
        ${isTradeMode ? `<input type="number" data-lb-qty value="${selQty}" min="1" max="50" data-tooltip="Количество" aria-label="Количество"/><select data-lb-scale class="lb-opt-full" aria-label="Масштаб">${scaleOpts}</select>` : ""}
      </div>` : ""}
      <button type="button" class="lb-dos-cta" data-lb-commit="${esc(entry.id)}" ${isTradeMode && price.demand.blocked ? "disabled" : ""}>
        <i class="fa-solid ${isTradeMode ? "fa-scale-balanced" : "fa-plus"}"></i> ${esc(ctaLabel)}
      </button>
    </footer>
  </div>`;
}

/**
 * Единая 7-темная Библиотека Арсенала (Реликварий).
 * Работает как для листа персонажа (`actor`), так и в режиме выбора для Биржи (`onPick`).
 */
export async function openArsenalBrowser({
  actor = null,
  title = "Библиотека Арсенала и Снаряжения",
  initialTab = "weapons",
  includeShip = false,
  onPick = null,
  pickLabel = "+ В запрос",
  tradeSide = "want",
  market = null,
  markets = null
} = {}) {
  await ensureStyle("libraries");
  const isTradeMode = typeof onPick === "function";
  const wantPacks = GEAR_PACKS.filter(p => !p.shipOnly || includeShip || initialTab === p.key);

  const categories = [];
  const entryById = new Map();
  for (const p of wantPacks) {
    const pack = game.packs.get(p.id);
    if (!pack) continue;
    categories.push({
      packMeta: p,
      pack,
      loaded: false,
      loadPromise: null,
      indexCount: pack.index?.size ?? 0,
      folders: [],
      entries: []
    });
  }

  if (!categories.length) {
    return ui.notifications.warn("Компендиумы арсенала не найдены.");
  }

  const ensureCategoryLoaded = async (cat) => {
    if (!cat || cat.loaded) return cat;
    if (cat.loadPromise) return cat.loadPromise;
    cat.loadPromise = (async () => {
      const rawDocs = await packDocs(cat.pack.collection);
      const docs = rawDocs.filter(d => isHouseruleDocAllowed(d));
      const byFolder = new Map();
      const entries = [];
      for (const doc of docs) {
        const f = doc.folder;
        const parent = f?.folder?.name || "";
        const folderLabel = f ? (parent ? `${parent} · ${f.name}` : f.name) : "Общий раздел";
        const displayName = gearNameRu(doc.name);
        const rarity = parseItemAvailability(doc.system?.availability ?? doc.system?.rarity ?? 0);
        const chips = gearChips(doc);
        const iconSrc = resolveSheetItemIcon(doc, { folderHint: folderLabel });
        const id = `${cat.packMeta.key}|${doc.id}`;
        const hay = `${doc.name} ${displayName} ${folderLabel} ${chips.join(" ")} ${doc.system?.special || ""}`.toLocaleLowerCase("ru");
        const entry = { id, doc, packMeta: cat.packMeta, folderLabel, displayName, rarity, chips, iconSrc, hay };
        entryById.set(id, entry);
        entries.push(entry);
        if (!byFolder.has(folderLabel)) byFolder.set(folderLabel, []);
        byFolder.get(folderLabel).push(entry);
      }
      cat.folders = [...byFolder.entries()]
        .sort((a, b) => a[0].localeCompare(b[0], "ru"))
        .map(([label, items]) => ({
          label,
          items: items.sort((a, b) => a.displayName.localeCompare(b.displayName, "ru"))
        }));
      cat.entries = entries;
      cat.loaded = true;
      return cat;
    })().finally(() => { cat.loadPromise = null; });
    return cat.loadPromise;
  };

  let allLoadedPromise = null;
  const ensureAllCategoriesLoaded = () => {
    if (categories.every(c => c.loaded)) return Promise.resolve();
    if (!allLoadedPromise) {
      allLoadedPromise = Promise.all(categories.map(ensureCategoryLoaded))
        .finally(() => { allLoadedPromise = null; });
    }
    return allLoadedPromise;
  };

  let activeCatKey = categories.some(c => c.packMeta.key === initialTab)
    ? initialTab
    : categories[0].packMeta.key;
  const initialCat = categories.find(c => c.packMeta.key === activeCatKey) || categories[0];
  await ensureCategoryLoaded(initialCat);
  let searchQuery = "";
  let rarityFilter = "all";
  let selectedId = initialCat?.folders[0]?.items[0]?.id || "";
  let selQuality = "common";
  let selChoices = null;
  let selScale = "single";
  let selQty = 1;
  const collapsedFolders = new Set();

  const resetChoicesFor = (doc, quality) => {
    const spec = doc ? resolveQualityChoiceSpec(doc, quality) : null;
    selChoices = spec ? [...spec.selected] : [];
  };
  if (selectedId) {
    const initEntry = entryById.get(selectedId);
    if (initEntry) {
      selQuality = TRADE_QUALITY[initEntry.doc.system?.quality] ? initEntry.doc.system.quality : "common";
      resetChoicesFor(initEntry.doc, selQuality);
    }
  }

  const matchesFilters = (entry) => {
    if (searchQuery && !entry.hay.includes(searchQuery)) return false;
    if (rarityFilter === "common" && entry.rarity > 0) return false;
    if (rarityFilter === "rare" && (entry.rarity < 1 || entry.rarity > 2)) return false;
    if (rarityFilter === "legend" && entry.rarity < 3) return false;
    return true;
  };

  const renderRail = () => categories.map(cat => {
    const hasFilter = Boolean(searchQuery || rarityFilter !== "all");
    const hits = cat.loaded
      ? (hasFilter ? cat.entries.filter(matchesFilters).length : cat.entries.length)
      : (cat.indexCount || "…");
    const isOn = cat.packMeta.key === activeCatKey;
    const isDim = hasFilter && cat.loaded && hits === 0;
    return `<button type="button" class="lb-rtab${isOn ? " is-on" : ""}${isDim ? " is-empty" : ""}" data-lb-cat="${esc(cat.packMeta.key)}">
      <i class="fa-solid ${esc(cat.packMeta.icon)}"></i>
      <span class="lb-rtab-lbl">${esc(cat.packMeta.label)}</span>
      <b class="lb-rtab-cnt">${hits}</b>
    </button>`;
  }).join("");

  const renderCatalog = () => {
    const cat = categories.find(c => c.packMeta.key === activeCatKey) || categories[0];
    if (!cat) return "";
    if (!cat.loaded) {
      return `<div class="lb-empty"><i class="fa-solid fa-spinner fa-spin"></i><p>Загрузка раздела «${esc(cat.packMeta.label)}»…</p></div>`;
    }
    const forceExpand = Boolean(searchQuery || rarityFilter !== "all");
    let visibleTotal = 0;
    const chunks = [];
    for (const folder of cat.folders) {
      const items = forceExpand ? folder.items.filter(matchesFilters) : folder.items;
      if (!items.length) continue;
      visibleTotal += items.length;
      const fKey = `${cat.packMeta.key}|${folder.label}`;
      const isClosed = !forceExpand && collapsedFolders.has(fKey);
      const rows = items.map(e => {
        const isSel = e.id === selectedId;
        const price = isTradeMode ? tradePricePreview(e.doc, { market, tradeSide, markets }) : null;
        return `<div class="lb-row${isSel ? " is-sel" : ""}${price?.demand?.blocked ? " is-ban" : ""}" data-lb-id="${esc(e.id)}">
          <img class="lb-ico" src="${esc(e.iconSrc)}" alt="" loading="lazy"/>
          <div class="lb-row-main">
            <b class="lb-row-name" data-tooltip="${esc(e.doc.name)}">${esc(e.displayName)}</b>
            ${e.chips.length ? `<small class="lb-row-chips">${esc(e.chips.slice(0, 4).join(" · "))}</small>` : ""}
          </div>
          <span class="lb-rpill is-${rarityTone(e.rarity)}">${esc(rarityBadgeText(e.rarity))}</span>
          ${isTradeMode ? `<span class="lb-vpill is-${esc(price.demand.status)}">${price.effective} ОЦ</span>` : ""}
          <button type="button" class="lb-add" data-lb-quick="${esc(e.id)}" data-tooltip="${esc(isTradeMode ? pickLabel : "Добавить на лист")}" ${price?.demand?.blocked ? "disabled" : ""}><i class="fa-solid fa-plus"></i></button>
        </div>`;
      }).join("");
      chunks.push(`<section class="lb-grp${isClosed ? " is-closed" : ""}" data-lb-grp="${esc(fKey)}">
        <button type="button" class="lb-grp-h" data-lb-toggle="${esc(fKey)}" aria-expanded="${String(!isClosed)}">
          <span class="lb-caret">${isClosed ? "▸" : "▾"}</span>
          <b>${esc(folder.label)}</b>
          <span class="lb-cnt">${items.length}</span>
        </button>
        <div class="lb-grp-body">${rows}</div>
      </section>`);
    }
    if (!visibleTotal) {
      return `<div class="lb-empty"><i class="fa-solid fa-magnifying-glass"></i><p>В разделе «${esc(cat.packMeta.label)}» совпадений не найдено.</p></div>`;
    }
    return chunks.join("");
  };

  const subtitle = isTradeMode && market
    ? `Площадка: ${market.short} · ${tradeSide === "want" ? "Выбор в запрос (Получаем)" : "Выбор в предложение (Отдаём)"}`
    : (actor ? `Получатель: ${actor.name}` : "Справочный каталог Warhammer DBC");

  const content = `<div class="wh-item-picker wh-gear-picker lb-shell">
    <aside class="lb-rail" role="tablist" aria-label="Разделы арсенала"></aside>
    <section class="lb-center">
      <div class="lb-toolbar">
        <div class="lb-search-wrap"><i class="fa-solid fa-magnifying-glass"></i><input type="search" class="lb-search" placeholder="Поиск по названию, свойству, разделу…" autocomplete="off"/></div>
        <select class="lb-rflt" aria-label="Фильтр редкости">
          <option value="all">Все редкости</option>
          <option value="common">Обычные (R ≤ 0)</option>
          <option value="rare">Редкие (R +1..+2)</option>
          <option value="legend">Легендарные (R +3..+5)</option>
        </select>
        <button type="button" class="lb-tbtn" data-lb-foldall="1" data-tooltip="Свернуть / развернуть все разделы"><i class="fa-solid fa-bars-staggered"></i></button>
      </div>
      <div class="lb-substrip"><span>${esc(subtitle)}</span><b class="lb-total"></b></div>
      <div class="lb-list"></div>
    </section>
    <aside class="lb-detail" aria-label="Досье предмета"></aside>
  </div>`;

  const dialog = new Dialog({
    title,
    content,
    buttons: {},
    render: html => {
      centerPicker(html);
      const root = html instanceof HTMLElement ? html : html?.[0];
      if (!root) return;
      const railEl = root.querySelector(".lb-rail");
      const listEl = root.querySelector(".lb-list");
      const detailEl = root.querySelector(".lb-detail");
      const totalEl = root.querySelector(".lb-total");
      const searchEl = root.querySelector(".lb-search");
      const rfltEl = root.querySelector(".lb-rflt");

      const updateDetail = ({ preserveScroll = false } = {}) => {
        if (!detailEl) return;
        const prevScroll = preserveScroll ? (detailEl.querySelector(".lb-dos-scroll")?.scrollTop || 0) : 0;
        const entry = entryById.get(selectedId) || null;
        const dossier = buildDossierHtml(entry, {
          isTradeMode, tradeSide, market, markets, pickLabel,
          actorName: actor?.name || "персонажа",
          selQuality, selScale, selQty, selChoices
        });
        detailEl.innerHTML = dossier;
        if (preserveScroll && prevScroll > 0) {
          const nextScroll = detailEl.querySelector(".lb-dos-scroll");
          if (nextScroll) nextScroll.scrollTop = prevScroll;
        }
      };

      const renderAll = ({ autoSwitch = false } = {}) => {
        if (autoSwitch && (searchQuery || rarityFilter !== "all")) {
          const curCat = categories.find(c => c.packMeta.key === activeCatKey);
          const curHits = curCat ? curCat.entries.filter(matchesFilters).length : 0;
          if (!curHits) {
            const firstMatch = categories.find(c => c.entries.some(matchesFilters));
            if (firstMatch) activeCatKey = firstMatch.packMeta.key;
          }
        }
        if (railEl) railEl.innerHTML = renderRail();
        if (listEl) listEl.innerHTML = renderCatalog();
        const cat = categories.find(c => c.packMeta.key === activeCatKey);
        const vis = cat ? cat.entries.filter(matchesFilters).length : 0;
        if (totalEl) totalEl.textContent = `${vis} поз.`;
        if (cat && !cat.entries.some(e => e.id === selectedId && matchesFilters(e))) {
          const first = cat.entries.find(matchesFilters);
          if (first) {
            selectedId = first.id;
            selQuality = TRADE_QUALITY[first.doc.system?.quality] ? first.doc.system.quality : "common";
            resetChoicesFor(first.doc, selQuality);
          }
        }
        updateDetail();
      };

      const commitEntry = async (entryId, { fromDetail = false, btn = null } = {}) => {
        const entry = entryById.get(entryId);
        if (!entry) return;
        const quality = fromDetail ? selQuality : (TRADE_QUALITY[entry.doc.system?.quality] ? entry.doc.system.quality : "common");
        const scale = fromDetail ? selScale : "single";
        const qty = fromDetail ? selQty : 1;
        const choiceSpec = fromDetail
          ? resolveQualityChoiceSpec(entry.doc, quality, selChoices)
          : resolveQualityChoiceSpec(entry.doc, quality);
        const qualityChoice = buildQualityChoicePayload(choiceSpec);
        if (btn) btn.disabled = true;
        try {
          if (isTradeMode) {
            await onPick(entry.doc, { quality, scale, qty, qualityChoice });
          } else if (actor) {
            const obj = entry.doc.toObject();
            delete obj._id;
            delete obj.folder;
            delete obj.sort;
            stampQualityOriginFlags(entry.doc, obj);
            if (fromDetail && obj.system && "quality" in obj.system) obj.system.quality = quality;
            if (choiceSpec && choiceSpec.selected.length) {
              applyQualityChoiceSelection(obj, choiceSpec, choiceSpec.selected);
            }
            await actor.createEmbeddedDocuments("Item", [obj]);
            const chSuffix = choiceSpec?.summaryLabel ? ` (${choiceSpec.summaryLabel})` : "";
            ui.notifications.info(`${entry.displayName}${chSuffix} — добавлено на лист «${actor.name}».`);
          }
          const row = listEl?.querySelector(`.lb-row[data-lb-id="${CSS.escape(entryId)}"]`);
          row?.classList.add("just-added");
        } catch (err) {
          console.error("Warhammer DBC | ArsenalBrowser commit:", err);
          ui.notifications.error("Не удалось добавить предмет из библиотеки.");
        } finally {
          if (btn) btn.disabled = false;
        }
      };

      railEl?.addEventListener("click", async ev => {
        const btn = ev.target?.closest?.("[data-lb-cat]");
        if (!btn) return;
        activeCatKey = btn.dataset.lbCat;
        if (listEl) listEl.scrollTop = 0;
        const cat = categories.find(c => c.packMeta.key === activeCatKey);
        if (cat && !cat.loaded) {
          renderAll();
          await ensureCategoryLoaded(cat);
          if (!root.isConnected) return;
        }
        renderAll();
      });

      listEl?.addEventListener("click", ev => {
        const toggleBtn = ev.target?.closest?.("[data-lb-toggle]");
        if (toggleBtn) {
          const fKey = toggleBtn.dataset.lbToggle;
          if (collapsedFolders.has(fKey)) collapsedFolders.delete(fKey);
          else collapsedFolders.add(fKey);
          const grp = toggleBtn.closest(".lb-grp");
          const closed = collapsedFolders.has(fKey);
          grp?.classList.toggle("is-closed", closed);
          toggleBtn.setAttribute("aria-expanded", String(!closed));
          const caret = toggleBtn.querySelector(".lb-caret");
          if (caret) caret.textContent = closed ? "▸" : "▾";
          return;
        }
        const quickBtn = ev.target?.closest?.("[data-lb-quick]");
        if (quickBtn) {
          ev.stopPropagation();
          commitEntry(quickBtn.dataset.lbQuick, { fromDetail: false, btn: quickBtn });
          return;
        }
        const row = ev.target?.closest?.("[data-lb-id]");
        if (row) {
          selectedId = row.dataset.lbId;
          const entry = entryById.get(selectedId);
          selQuality = TRADE_QUALITY[entry?.doc?.system?.quality] ? entry.doc.system.quality : "common";
          resetChoicesFor(entry?.doc, selQuality);
          selScale = "single";
          selQty = 1;
          listEl.querySelectorAll(".lb-row.is-sel").forEach(n => n.classList.remove("is-sel"));
          row.classList.add("is-sel");
          updateDetail();
        }
      });

      detailEl?.addEventListener("change", ev => {
        const t = ev.target;
        if (t.matches?.("[data-lb-qual]")) {
          selQuality = t.value;
          const entry = entryById.get(selectedId);
          resetChoicesFor(entry?.doc, selQuality);
          updateDetail({ preserveScroll: true });
        }
        else if (t.matches?.("[data-lb-scale]")) { selScale = t.value; updateDetail({ preserveScroll: true }); }
        else if (t.matches?.("[data-lb-qty]")) { selQty = Math.max(1, Number(t.value) || 1); updateDetail({ preserveScroll: true }); }
      });

      detailEl?.addEventListener("click", ev => {
        const qpickBtn = ev.target?.closest?.("[data-qpick-key]");
        if (qpickBtn && detailEl.contains(qpickBtn)) {
          const entry = entryById.get(selectedId);
          if (!entry) return;
          const spec = resolveQualityChoiceSpec(entry.doc, selQuality, selChoices);
          if (!spec) return;
          selChoices = toggleQualityChoiceKey(spec, selChoices, qpickBtn.dataset.qpickKey);
          updateDetail({ preserveScroll: true });
          return;
        }
        const btn = ev.target?.closest?.("[data-lb-commit]");
        if (!btn || btn.disabled) return;
        commitEntry(btn.dataset.lbCommit, { fromDetail: true, btn });
      });

      root.querySelector("[data-lb-foldall]")?.addEventListener("click", () => {
        const cat = categories.find(c => c.packMeta.key === activeCatKey);
        if (!cat) return;
        const keys = cat.folders.map(f => `${cat.packMeta.key}|${f.label}`);
        const anyOpen = keys.some(k => !collapsedFolders.has(k));
        for (const k of keys) {
          if (anyOpen) collapsedFolders.add(k);
          else collapsedFolders.delete(k);
        }
        if (listEl) listEl.innerHTML = renderCatalog();
      });

      let timer = 0;
      searchEl?.addEventListener("input", () => {
        clearTimeout(timer);
        timer = setTimeout(async () => {
          searchQuery = String(searchEl.value || "").trim().toLocaleLowerCase("ru");
          renderAll({ autoSwitch: true });
          if (searchQuery && !categories.every(c => c.loaded)) {
            await ensureAllCategoriesLoaded();
            if (root.isConnected) renderAll({ autoSwitch: true });
          }
        }, 45);
      });
      rfltEl?.addEventListener("change", async () => {
        rarityFilter = rfltEl.value || "all";
        renderAll({ autoSwitch: true });
        if (rarityFilter !== "all" && !categories.every(c => c.loaded)) {
          await ensureAllCategoriesLoaded();
          if (root.isConnected) renderAll({ autoSwitch: true });
        }
      });

      renderAll();
    }
  }, {
    classes: ["dialog", "warhammer-dbc", "wh-cog", "wh-holo", "wh-item-picker-dialog", "wh-library-browser-dialog", "wh-arsenal-dialog"],
    ...pickerPos(1120, 740),
    resizable: true
  });
  dialog.render(true);
  return dialog;
}

/** Обратная совместимость: кнопка «📚 Библиотека» на вкладке «Снаряжение» листа персонажа. */
export async function openGearPicker(sheet, options = {}) {
  return openArsenalBrowser({
    actor: sheet?.actor || null,
    title: "Библиотека Арсенала и Снаряжения",
    includeShip: false,
    ...options
  });
}
