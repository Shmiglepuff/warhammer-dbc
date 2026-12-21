// module/apps/character-pdf-bc-p23.mjs
// ═══════════════════════════════════════════════════════════════════════════
//  Официальная вёрстка Страниц 2 и 3 листа персонажа Black Crusade / DoomBC:
//  • Рисуется НАПРЯМУЮ на тёплом золотистом пергаменте DoomBC (без белой
//    наложенной подложки!), с крупной и свободно читаемой типографикой;
//  • Страница 2: повтор кованой стальной полосы 10 Характеристик; крупные
//    карточки «Оружие» на полупрозрачном пергаменте; «Движение»; кликабельные
//    «Психосилы / Техночудеса»; скульптурный силуэт «Броня» с 6 крупными
//    карточками БРОНЯ | ПОГЛ.; Снаряжение, Раны, Миньоны и Дары Богов.
//  • Страница 3: «Развитие и Мировоззрение» — крупные скобки Опыта,
//    просторная 2-колоночная таблица улучшений и фракционный подвал.
// ═══════════════════════════════════════════════════════════════════════════

import { CHARACTERISTICS, IMPROVEMENT_BONUS } from "../constants/characteristics.mjs";
import { SKILLS_DEF, GROUP_SKILLS_DEF, ruSpecialty } from "../constants/skills.mjs";
import { CHAOS_PATRONS_MAP } from "../constants/chaos-patron.mjs";
import { AELDARI_RACES, RACES } from "../constants/races.mjs";
import { BUILTIN_CURRENCIES, readActorWallet, resolveArchivedCurrencyMeta } from "../constants/trade-currencies.mjs";
import { PSY_ACTIONS } from "../constants/psyker.mjs";
import { isPowerArmorForRig } from "../constants/rig.mjs";
import { equippedArmorShieldLabels } from "../constants/drukhari-armor-fields.mjs";
import {
  ALIGN_RU, VIRTUE_RU, DMG_ABBR,
  F_SC, F_SERIF, F_COND, F_NUM,
  sanitizeCardText, collectElites,
  fitSingleLine, wrapTextLines
} from "./character-pdf-assets.mjs";
import { PAGE_W, MARGIN_X, CONTENT_W, groupWeaponsForSheet } from "./character-pdf-sheet-p1.mjs";
import {
  drawBcDropBox, drawBcCharacteristicsBar,
  drawInfoBadge, smartBilingualTitle, makeAnchorKey
} from "./character-pdf-bc-p1.mjs";

function _dedupModLabels(items) {
  const counts = new Map();
  for (const m of items) {
    const nm = String(m?.name || "").trim();
    if (!nm) continue;
    counts.set(nm, (counts.get(nm) || 0) + Math.max(1, Number(m.system?.quantity) || 1));
  }
  return [...counts.entries()].map(([nm, q]) => (q > 1 ? `${nm} ×${q}` : nm));
}

function _drawRuledRows(ctx, x, y, w, count, rowH, texts = [], { cols = 1, colGap = 18, font = `400 14px ${F_SERIF}` } = {}) {
  const colW = cols === 1 ? w : Math.floor((w - colGap * (cols - 1)) / cols);
  ctx.save();
  for (let c = 0; c < cols; c++) {
    const cx = x + c * (colW + colGap);
    for (let r = 0; r < count; r++) {
      const idx = c * count + r;
      const ly = y + r * rowH;
      ctx.strokeStyle = "rgba(38, 28, 18, 0.50)";
      ctx.lineWidth = 0.95;
      ctx.beginPath();
      ctx.moveTo(cx, ly + 5);
      ctx.lineTo(cx + colW, ly + 5);
      ctx.stroke();
      const txt = texts[idx];
      if (txt) {
        ctx.fillStyle = "#16110c";
        ctx.font = font;
        ctx.textAlign = "left";
        ctx.fillText(smartBilingualTitle(ctx, String(txt), colW - 4), cx + 2, ly);
      }
    }
  }
  ctx.restore();
}

/** Крупная читаемая карточка «ОРУЖИЕ» на тёплой пергаментной подложке с вертикальными графами и ⓘ. */
function _drawBcWeaponCard(ctx, pal, pg, x, y, w, h, wObj) {
  ctx.save();
  ctx.fillStyle = "#1a130c";
  ctx.font = `700 18px ${F_SC}`;
  ctx.textAlign = "center";
  ctx.fillText("ОРУЖИЕ", x + w / 2, y + 15);
  ctx.textAlign = "left";

  const cy = y + 22;
  const ch = h - 22;
  drawBcDropBox(ctx, x, cy, w, ch, {
    fill: pal.isPrint ? "#ffffff" : "rgba(248, 240, 220, 0.72)",
    stroke: "#261d14",
    lineWidth: 1.9,
    isPrint: pal.isPrint
  });

  const compact = ch < 190;
  const r1 = compact ? 38 : 42;
  const r2 = compact ? 42 : 48;
  const r3 = compact ? 42 : 48;
  const y1 = cy + r1, y2 = y1 + r2, y3 = y2 + r3;

  // Тёплая бронзово-пергаментная шапка названия (органично вписана в пергамент книги!)
  if (!pal.isPrint) {
    const hg = ctx.createLinearGradient(0, cy, 0, y1);
    hg.addColorStop(0, "rgba(176, 148, 102, 0.44)");
    hg.addColorStop(1, "rgba(210, 186, 142, 0.28)");
    ctx.fillStyle = hg;
  } else {
    ctx.fillStyle = "#f0efe9";
  }
  ctx.fillRect(x + 1, cy + 1, w - 2, r1 - 1);
  ctx.fillStyle = pal.isPrint ? "#faf9f5" : "rgba(252, 246, 230, 0.42)";
  ctx.fillRect(x + 1, y1, w - 2, r2);
  ctx.fillStyle = pal.isPrint ? "#ffffff" : "rgba(244, 232, 206, 0.34)";
  ctx.fillRect(x + 1, y2, w - 2, r3);

  ctx.strokeStyle = "#2b2016";
  ctx.lineWidth = 1.25;
  for (const hy of [y1, y2, y3]) {
    ctx.beginPath();
    ctx.moveTo(x, hy);
    ctx.lineTo(x + w, hy);
    ctx.stroke();
  }

  // Вертикальные графы колонок в рядах 2 и 3
  const c2 = [0, 0.28, 0.56, 0.78, 1];
  ctx.strokeStyle = "rgba(38, 28, 18, 0.28)";
  ctx.lineWidth = 1;
  for (let i = 1; i < 4; i++) {
    const vx = x + Math.round(w * c2[i]);
    ctx.beginPath();
    ctx.moveTo(vx, y1 + 3);
    ctx.lineTo(vx, y3 - 3);
    ctx.stroke();
  }

  const drawCell = (cx, top, cw, lbl, val, { accent = false } = {}) => {
    ctx.fillStyle = "#4d3c29";
    ctx.font = `700 11px ${F_COND}`;
    ctx.fillText(lbl, cx + 7, top + 13);
    if (val) {
      ctx.fillStyle = accent ? "#8a181b" : "#140f0a";
      ctx.font = `700 ${compact ? 15.5 : 17}px ${accent ? F_NUM : F_SERIF}`;
      ctx.fillText(fitSingleLine(ctx, String(val), cw - 14), cx + 7, top + (compact ? 33 : 37));
    }
  };

  // Ряд 1: НАЗВАНИЕ
  const titleSuffix = wObj ? `${wObj.qty > 1 ? ` ×${wObj.qty}` : ""}${wObj.equipped ? " ★" : ""}` : "";
  const titleStr = wObj ? smartBilingualTitle(ctx, wObj.name, w - 110, titleSuffix) : "";
  drawCell(x, cy, w - 90, "НАЗВАНИЕ", titleStr);
  if (wObj?.qual) {
    ctx.fillStyle = "#4a3a28";
    ctx.font = `700 12px ${F_COND}`;
    ctx.textAlign = "right";
    ctx.fillText(wObj.qual, x + w - (wObj.desc ? 30 : 9), cy + (compact ? 29 : 32));
    ctx.textAlign = "left";
  }
  if (wObj?.desc) {
    drawInfoBadge(ctx, x + w - 15, cy + (compact ? 24 : 27), pal);
    pg.registerInteractive({
      pageIdx: 1,
      x, y: cy, w, h: ch,
      infoX: x + w - 26, infoW: 26,
      title: `${wObj.name}${titleSuffix}`,
      badge: `${wObj.cls} · ${wObj.qual || "Оружие"}`,
      meta: `Урон: ${wObj.dmg} ${wObj.dmgType || ""} · Проб.: ${wObj.pen ?? 0} · Дальн.: ${wObj.rng}`,
      desc: wObj.desc,
      anchorKey: null
    });
  }

  // Ряд 2: КЛАСС | УРОН | ТИП | ПРОБ.
  const r2Data = wObj
    ? [["КЛАСС", wObj.cls, false], ["УРОН", wObj.dmg, true], ["ТИП", wObj.dmgType || "—", false], ["ПРОБ.", String(wObj.pen ?? 0), false]]
    : [["КЛАСС", "", false], ["УРОН", "", false], ["ТИП", "", false], ["ПРОБ.", "", false]];
  for (let i = 0; i < 4; i++) {
    const cx = x + Math.round(w * c2[i]);
    const cw = Math.round(w * (c2[i + 1] - c2[i]));
    drawCell(cx, y1, cw, r2Data[i][0], r2Data[i][1], { accent: r2Data[i][2] });
  }

  // Ряд 3: ДАЛЬН. | СКОР. | МАГ. | ПЕРЕЗ.
  const r3Data = wObj
    ? [["ДАЛЬН.", wObj.rng, false], ["СКОР.", wObj.rof, false], ["МАГ.", wObj.clip, false], ["ПЕРЕЗ.", wObj.reload || "—", false]]
    : [["ДАЛЬН.", "", false], ["СКОР.", "", false], ["МАГ.", "", false], ["ПЕРЕЗ.", "", false]];
  for (let i = 0; i < 4; i++) {
    const cx = x + Math.round(w * c2[i]);
    const cw = Math.round(w * (c2[i + 1] - c2[i]));
    drawCell(cx, y2, cw, r3Data[i][0], r3Data[i][1]);
  }

  // Ряд 4: ОСОБЫЕ СВОЙСТВА
  ctx.fillStyle = "#4d3c29";
  ctx.font = `700 11px ${F_COND}`;
  ctx.fillText("ОСОБЫЕ СВОЙСТВА", x + 7, y3 + 14);
  if (wObj?.propsText) {
    ctx.fillStyle = "#1a130c";
    ctx.font = `400 13.8px ${F_SERIF}`;
    const ls = wrapTextLines(ctx, wObj.propsText, w - 16, 2);
    ls.forEach((ln, li) => ctx.fillText(ln, x + 7, y3 + 33 + li * 17.5));
  }
  ctx.restore();
}

/** Скульптурный силуэт Брони Black Crusade с 6 крупными читаемыми карточками `БРОНЯ | ПОГЛ.`. */
function _drawBcArmorSilhouetteBlock(ctx, pal, x, y, w, actor, items, charMetrics) {
  const sys = actor?.system || {};
  const abs = sys.absorption || {};
  const armorOnly = abs.armorOnly || sys.armor || {};
  const tbDefault = Number.isFinite(Number(abs.toughnessBonus)) ? Number(abs.toughnessBonus) : (charMetrics.t?.bonus || 0);
  const zoneVal = (k) => {
    const ap = Number(armorOnly[k] ?? sys.armor?.[k]) || 0;
    const tb = Number(abs.tbByZone?.[k] ?? tbDefault) || 0;
    const soak = Number.isFinite(Number(abs[k])) ? Number(abs[k]) : (ap + tb);
    return { ap, soak };
  };

  ctx.save();
  const cx = x + w / 2;
  const sy = y + 32;

  const silGrad = ctx.createRadialGradient(cx, sy + 140, 14, cx, sy + 190, 200);
  if (pal.isPrint) {
    silGrad.addColorStop(0, "#46433e");
    silGrad.addColorStop(1, "#1e1c1a");
  } else {
    silGrad.addColorStop(0, "#312b24");
    silGrad.addColorStop(0.55, "#1b1713");
    silGrad.addColorStop(1, "#0f0d0b");
  }
  ctx.fillStyle = silGrad;

  // Ранец, шлем, наплечники, торс, поножи
  ctx.beginPath();
  ctx.arc(cx - 88, sy + 46, 16, 0, Math.PI * 2);
  ctx.arc(cx + 88, sy + 46, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(cx - 86, sy + 34);
  ctx.lineTo(cx + 86, sy + 34);
  ctx.lineTo(cx + 78, sy + 68);
  ctx.lineTo(cx - 78, sy + 68);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.ellipse(cx, sy + 28, 23, 27, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(cx - 52, sy + 50);
  ctx.bezierCurveTo(cx - 98, sy + 48, cx - 118, sy + 82, cx - 108, sy + 128);
  ctx.lineTo(cx - 94, sy + 134);
  ctx.lineTo(cx - 100, sy + 190);
  ctx.bezierCurveTo(cx - 102, sy + 218, cx - 86, sy + 232, cx - 74, sy + 228);
  ctx.lineTo(cx - 60, sy + 216);
  ctx.lineTo(cx - 58, sy + 156);
  ctx.lineTo(cx - 46, sy + 196);
  ctx.lineTo(cx - 58, sy + 254);
  ctx.bezierCurveTo(cx - 74, sy + 292, cx - 80, sy + 340, cx - 86, sy + 374);
  ctx.lineTo(cx - 18, sy + 374);
  ctx.lineTo(cx - 16, sy + 270);
  ctx.lineTo(cx, sy + 236);
  ctx.lineTo(cx + 16, sy + 270);
  ctx.lineTo(cx + 18, sy + 374);
  ctx.lineTo(cx + 86, sy + 374);
  ctx.bezierCurveTo(cx + 80, sy + 340, cx + 74, sy + 292, cx + 58, sy + 254);
  ctx.lineTo(cx + 46, sy + 196);
  ctx.lineTo(cx + 58, sy + 156);
  ctx.lineTo(cx + 60, sy + 216);
  ctx.lineTo(cx + 74, sy + 228);
  ctx.bezierCurveTo(cx + 86, sy + 232, cx + 102, sy + 218, cx + 100, sy + 190);
  ctx.lineTo(cx + 94, sy + 134);
  ctx.lineTo(cx + 108, sy + 128);
  ctx.bezierCurveTo(cx + 118, sy + 82, cx + 98, sy + 48, cx + 52, sy + 50);
  ctx.closePath();
  ctx.fill();

  // Деликатные светлые блики наплечников
  ctx.strokeStyle = "rgba(255, 246, 224, 0.22)";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(cx - 78, sy + 96, 25, Math.PI * 0.95, Math.PI * 1.55);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx + 78, sy + 96, 25, Math.PI * 1.45, Math.PI * 2.05);
  ctx.stroke();

  // Заголовок «БРОНЯ» слева от головы
  ctx.fillStyle = "#18120c";
  ctx.font = `700 24px ${F_SC}`;
  ctx.textAlign = "right";
  ctx.fillText("БРОНЯ", cx - 82, y + 36);

  // Крупные читаемые боковые списки Мод. оружия и Мод. брони
  const wMods = _dedupModLabels(items.filter(i => i.type === "weaponMod"));
  const aMods = _dedupModLabels(items.filter(i => i.type === "armorMod"));
  ctx.font = `700 12.5px ${F_COND}`;
  ctx.fillStyle = "#3a2d1f";
  ctx.textAlign = "left";
  ctx.fillText("Мод. оружия:", x, y + 62);
  ctx.font = `400 12.2px ${F_SERIF}`;
  wrapTextLines(ctx, wMods.length ? wMods.join(", ") : "—", 142, 3).forEach((ln, i) => ctx.fillText(ln, x, y + 79 + i * 15));

  ctx.textAlign = "right";
  ctx.font = `700 12.5px ${F_COND}`;
  ctx.fillText("Мод. брони:", x + w, y + 62);
  ctx.font = `400 12.2px ${F_SERIF}`;
  wrapTextLines(ctx, aMods.length ? aMods.join(", ") : "—", 142, 3).forEach((ln, i) => ctx.fillText(ln, x + w, y + 79 + i * 15));
  ctx.textAlign = "left";

  // 6 Крупных парящих карточек зон попадания на тёплом пергаменте
  const cardW = 128, cardH = 92;
  const zonesLayout = [
    { key: "head",     title: "ГОЛОВА",   roll: "(01–10)", bx: cx - cardW / 2,  by: y + 8 },
    { key: "rightArm", title: "ПР. РУКА", roll: "(11–20)", bx: cx - cardW - 68, by: y + 132 },
    { key: "body",     title: "ТОРС",     roll: "(31–70)", bx: cx - cardW / 2,  by: y + 158 },
    { key: "leftArm",  title: "ЛВ. РУКА", roll: "(21–30)", bx: cx + 68,         by: y + 132 },
    { key: "rightLeg", title: "ПР. НОГА", roll: "(71–85)", bx: cx - cardW - 22, by: y + 312 },
    { key: "leftLeg",  title: "ЛВ. НОГА", roll: "(86–00)", bx: cx + 22,         by: y + 312 }
  ];

  for (const z of zonesLayout) {
    const v = zoneVal(z.key);
    drawBcDropBox(ctx, z.bx, z.by, cardW, cardH, {
      fill: pal.isPrint ? "#ffffff" : "rgba(250, 243, 224, 0.90)",
      stroke: "#241b12",
      lineWidth: 1.75,
      isPrint: pal.isPrint
    });
    ctx.fillStyle = pal.isPrint ? "#f0efe9" : "rgba(182, 154, 108, 0.38)";
    ctx.fillRect(z.bx + 1, z.by + 1, cardW - 2, 41);
    ctx.strokeStyle = "rgba(38, 28, 18, 0.36)";
    ctx.lineWidth = 0.95;
    ctx.beginPath();
    ctx.moveTo(z.bx + 1, z.by + 42);
    ctx.lineTo(z.bx + cardW - 1, z.by + 42);
    ctx.stroke();

    ctx.fillStyle = "#16110c";
    ctx.font = `700 14.5px ${F_SC}`;
    ctx.textAlign = "center";
    ctx.fillText(z.title, z.bx + cardW / 2, z.by + 19);
    ctx.fillStyle = "#4d3c29";
    ctx.font = `700 11.8px ${F_COND}`;
    ctx.fillText(z.roll, z.bx + cardW / 2, z.by + 36);

    ctx.fillStyle = "#4d3c29";
    ctx.font = `700 10.5px ${F_COND}`;
    ctx.fillText("БРОНЯ", z.bx + cardW * 0.27, z.by + 58);
    ctx.fillText("ПОГЛ.", z.bx + cardW * 0.73, z.by + 58);

    ctx.strokeStyle = "rgba(38, 28, 18, 0.24)";
    ctx.lineWidth = 0.95;
    ctx.beginPath();
    ctx.moveTo(z.bx + cardW / 2, z.by + 47);
    ctx.lineTo(z.bx + cardW / 2, z.by + cardH - 6);
    ctx.stroke();

    ctx.font = `700 24px ${F_NUM}`;
    ctx.fillStyle = "#140f0a";
    ctx.fillText(String(v.ap), z.bx + cardW * 0.27, z.by + 84);
    ctx.fillStyle = "#8a181b";
    ctx.fillText(String(v.soak), z.bx + cardW * 0.73, z.by + 84);
  }

  const worn = items.filter(i => i.type === "armor" && i.system?.equipped).map(a => a.name).join(", ");
  const ffs = [
    ...items.filter(i => i.type === "forcefield").map(f => `${f.name} (${Number(f.system?.currentRating || f.system?.ratingMax) || 0})`),
    ...equippedArmorShieldLabels(items)
  ].join(", ");
  ctx.textAlign = "center";
  ctx.fillStyle = "#241b12";
  ctx.font = `700 14px ${F_SERIF}`;
  ctx.fillText(fitSingleLine(ctx, `Доспех: ${worn || "нет"}${ffs ? ` · Поле: ${ffs}` : ""}`, w - 10), cx, y + 430);
  ctx.textAlign = "left";
  ctx.restore();
}

/** Рисует Страницу 2 прямо на золотистом пергаменте DoomBC с крупными читаемыми блоками. */
export function renderBcPage2({ pg, pal, actor, items, charMetrics }) {
  const ctx = pg.getCtx();
  const sys = actor?.system || {};

  // 1. Повтор фирменной кованой стальной полосы Характеристик
  const topY = drawBcCharacteristicsBar(ctx, pal, actor, charMetrics, 58);

  const leftX = MARGIN_X;
  const leftW = 528;
  const rightX = MARGIN_X + leftW + 28;
  const rightW = MARGIN_X + CONTENT_W - rightX;

  // 2. ЛЕВАЯ КОЛОНКА: 3–4 крупные карточки «ОРУЖИЕ» + «ДВИЖЕНИЕ» + кликабельные «ПСИХОСИЛЫ»
  const rawWeapons = groupWeaponsForSheet(items).map(w => {
    const src = items.find(i => i.type === "weapon" && i.name === w.name);
    const dmgType = DMG_ABBR[src?.system?.damageType] || src?.system?.damageType || "";
    const cleanDmg = dmgType ? String(w.dmg || "").replace(new RegExp(`\\s+${dmgType}$`, "i"), "") : w.dmg;
    return {
      ...w,
      dmg: cleanDmg,
      dmgType,
      reload: src?.system?.reload || "—",
      desc: sanitizeCardText(src?.system?.description || w.propsText || "", 460)
    };
  });
  const cardCount = rawWeapons.length >= 4 ? 4 : 3;
  const wCardH = cardCount === 4 ? 204 : 230;
  const wGap = 15;
  for (let i = 0; i < cardCount; i++) {
    _drawBcWeaponCard(ctx, pal, pg, leftX, topY + i * (wCardH + wGap), leftW, wCardH, rawWeapons[i] || null);
  }

  // Скобочный блок «ДВИЖЕНИЕ» — крупно и наглядно
  const movY = topY + cardCount * (wCardH + wGap) + 18;
  const mov = sys.movement || {};
  ctx.fillStyle = "#18120c";
  ctx.font = `700 20px ${F_SC}`;
  ctx.fillText("ДВИЖЕНИЕ:", leftX + 6, movY + 28);
  const drawMovBracket = (bx, by, lbl, val) => {
    ctx.fillStyle = "#241b12";
    ctx.font = `700 14px ${F_SC}`;
    ctx.textAlign = "right";
    ctx.fillText(lbl, bx - 6, by);
    ctx.textAlign = "center";
    ctx.font = `700 18px ${F_NUM}`;
    ctx.fillStyle = "#140f0a";
    ctx.fillText(`〔 ${val} м 〕`, bx + 42, by);
    ctx.textAlign = "left";
  };
  drawMovBracket(leftX + 252, movY + 12, "ПОЛУДВ.", Number(mov.halfMove) || 0);
  drawMovBracket(leftX + 432, movY + 12, "НАТИСК", Number(mov.charge) || 0);
  drawMovBracket(leftX + 252, movY + 42, "ПОЛНОЕ", Number(mov.move) || 0);
  drawMovBracket(leftX + 432, movY + 42, "БЕГ", Number(mov.run) || 0);

  // Психосилы / Техночудеса (крупные 14.5px кликабельные строки!)
  const psyY = movY + 80;
  const psyPowers = items.filter(i => i.type === "psychicPower" || i.type === "navigatorPower");
  const techPowers = items.filter(i => i.type === "techPower");
  const isTechOnly = !psyPowers.length && techPowers.length > 0;
  const powers = isTechOnly ? techPowers : [...psyPowers, ...techPowers];

  ctx.fillStyle = "#18120c";
  ctx.font = `700 22px ${F_SC}`;
  ctx.textAlign = "center";
  ctx.fillText(isTechOnly ? "ТЕХНОЧУДЕСА" : "ПСИХОСИЛЫ", leftX + leftW / 2, psyY + 6);
  ctx.textAlign = "left";

  const pr = Number(sys.psyker?.rating) || 0;
  ctx.font = `700 15.5px ${F_SERIF}`;
  ctx.fillText(isTechOnly
    ? `Когниция: 〔 ${Number(sys.cognition?.value) || 0}/${Number(sys.cognition?.max) || 0} 〕`
    : `Пси-Рейтинг: 〔 ${pr > 0 ? pr : "___"} 〕`, leftX + 4, psyY + 36);

  const pCols = powers.length > 10 ? 2 : 1;
  const pGap = 18;
  const pColW = pCols === 2 ? Math.floor((leftW - pGap) / 2) : leftW;
  const pRowH = 31;
  const pRows = Math.max(6, Math.floor((1626 - (psyY + 62)) / pRowH));
  for (let c = 0; c < pCols; c++) {
    const cx = leftX + c * (pColW + pGap);
    for (let r = 0; r < pRows; r++) {
      const idx = c * pRows + r;
      const ly = psyY + 64 + r * pRowH;
      const pw = powers[idx] || null;
      ctx.strokeStyle = "rgba(38, 28, 18, 0.48)";
      ctx.lineWidth = 0.95;
      ctx.beginPath();
      ctx.moveTo(cx, ly + 5);
      ctx.lineTo(cx + pColW, ly + 5);
      ctx.stroke();
      if (pw) {
        const ps = pw.system || {};
        const act = PSY_ACTIONS[ps.action] || "";
        const desc = sanitizeCardText(ps.effect || ps.description, 500);
        ctx.fillStyle = "#16110c";
        ctx.font = `700 14.5px ${F_SERIF}`;
        ctx.fillText(smartBilingualTitle(ctx, pw.name, pColW - (desc ? 26 : 6), act ? ` (${act})` : ""), cx + 2, ly);
        if (desc) {
          drawInfoBadge(ctx, cx + pColW - 10, ly - 4.5, pal);
          pg.registerInteractive({
            pageIdx: 1,
            x: cx, y: ly - 17, w: pColW, h: pRowH - 3,
            infoX: cx + pColW - 22, infoW: 22,
            title: pw.name,
            badge: ps.discipline || (pw.type === "techPower" ? "Техночудо" : "Психосила"),
            meta: [act, ps.range ? `Дальн.: ${ps.range}` : "", ps.damage ? `Урон: ${ps.damage}` : ""].filter(Boolean).join(" · "),
            desc,
            anchorKey: makeAnchorKey(pw.type === "techPower" ? "tech" : "psy", pw.name)
          });
        }
      }
    }
  }

  // 3. ПРАВАЯ КОЛОНКА: Силуэт Брони + Снаряжение + Раны/Крит/Расстройства + Миньоны + Дары
  _drawBcArmorSilhouetteBlock(ctx, pal, rightX, topY - 4, rightW, actor, items, charMetrics);

  const gearY = topY + 462;
  const encCur = (Number(sys.encumbrance?.current) || 0).toFixed(1);
  const encMax = (Number(sys.encumbrance?.max) || 0).toFixed(1);
  ctx.fillStyle = "#18120c";
  ctx.font = `700 22px ${F_SC}`;
  ctx.textAlign = "center";
  ctx.fillText("СНАРЯЖЕНИЕ", rightX + rightW / 2, gearY);
  ctx.font = `700 13px ${F_COND}`;
  ctx.fillStyle = "#4d3c29";
  ctx.textAlign = "right";
  ctx.fillText(`Вес: ${encCur} / ${encMax} кг`, rightX + rightW, gearY);
  ctx.textAlign = "left";

  const hasPA = items.some(i => i.type === "armor" && i.system?.equipped && isPowerArmorForRig(i));
  const gearLines = [];
  if (hasPA) gearLines.push("Разгрузка Сил. Брони (12 замк.)");
  for (const it of items) {
    if (!["gear", "tool", "ammo", "drug", "forcefield"].includes(it.type)) continue;
    const qty = Number(it.system?.quantity) > 1 ? ` ×${Number(it.system.quantity)}` : "";
    const wt = Number(it.system?.weight) > 0 ? ` (${Number(it.system.weight)} кг)` : "";
    gearLines.push(`${it.name}${qty}${wt}`);
  }
  _drawRuledRows(ctx, rightX, gearY + 26, rightW, 9, 28.5, gearLines, { cols: 2, colGap: 18, font: `400 13.8px ${F_SERIF}` });

  const wrY = gearY + 298;
  ctx.fillStyle = "#18120c";
  ctx.font = `700 21px ${F_SC}`;
  ctx.fillText("РАНЫ:", rightX + 16, wrY + 34);
  const wStats = [
    ["МАКСИМУМ", String(Number(sys.wounds?.max) || 0)],
    ["ТЕКУЩИЕ", String(Number(sys.wounds?.value) || 0)],
    ["УСТАЛОСТЬ", `${Number(sys.fatigue?.value) || 0} / ${Number(sys.fatigue?.max) || (charMetrics.t?.bonus || 4)}`]
  ];
  wStats.forEach(([lbl, val], i) => {
    const sy2 = wrY + 10 + i * 25;
    ctx.fillStyle = "#2b2116";
    ctx.font = `700 13.5px ${F_SC}`;
    ctx.textAlign = "right";
    ctx.fillText(lbl, rightX + 260, sy2);
    ctx.strokeStyle = "rgba(38, 28, 18, 0.52)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rightX + 270, sy2 + 3);
    ctx.lineTo(rightX + rightW - 12, sy2 + 3);
    ctx.stroke();
    ctx.fillStyle = "#140f0a";
    ctx.font = `700 16.5px ${F_NUM}`;
    ctx.textAlign = "left";
    ctx.fillText(val, rightX + 278, sy2 - 1);
  });

  const critVal = Number(sys.wounds?.critical) || 0;
  ctx.fillStyle = "#18120c";
  ctx.font = `700 14.5px ${F_SC}`;
  ctx.fillText("КРИТИЧЕСКИЙ УРОН:", rightX + 8, wrY + 94);
  _drawRuledRows(ctx, rightX + 186, wrY + 92, rightW - 194, 1, 24, [critVal > 0 ? `Критический урон: ${critVal}` : ""]);

  const disorders = items.filter(i => i.type === "mentalDisorder").map(d => d.name);
  ctx.fillStyle = "#18120c";
  ctx.font = `700 14.5px ${F_SC}`;
  ctx.fillText("ПСИХ. РАССТРОЙСТВА:", rightX + 8, wrY + 128);
  _drawRuledRows(ctx, rightX + 196, wrY + 126, rightW - 204, 1, 24, [disorders[0] || ""]);
  _drawRuledRows(ctx, rightX + 8, wrY + 154, rightW - 16, 1, 24, [disorders.slice(1).join(", ")]);

  const minY = wrY + 196;
  ctx.fillStyle = "#18120c";
  ctx.font = `700 20px ${F_SC}`;
  ctx.fillText("МИНЬОНЫ", rightX, minY);
  ctx.font = `700 13.5px ${F_SC}`;
  ctx.textAlign = "right";
  ctx.fillText("Характеристики", rightX + rightW - 8, minY);
  ctx.textAlign = "left";

  const linkedMinions = Array.isArray(sys.minions) ? sys.minions.filter(Boolean) : [];
  for (let mi = 0; mi < 2; mi++) {
    const my = minY + 24 + mi * 78;
    const mn = linkedMinions[mi] || null;
    ctx.fillStyle = "#221a12";
    ctx.font = `700 13.5px ${F_COND}`;
    ctx.fillText(`Имя: ${mn?.name || "______________"}`, rightX, my);
    ctx.fillText(`Раны: ${mn?.wounds ?? "__/__"}`, rightX + 168, my);
    ctx.font = `700 11px ${F_COND}`;
    ctx.fillStyle = "#4d3c29";
    ctx.fillText("WS BS  S  T Ag Int Per WP Fel Inf", rightX + 264, my);

    ctx.fillStyle = "#221a12";
    ctx.font = `700 13.5px ${F_COND}`;
    ctx.fillText(`Погл.: ${mn?.soak ?? "___/___"}`, rightX, my + 26);
    ctx.fillText(`Оружие: ${fitSingleLine(ctx, mn?.weapon || "_____________", 165)}`, rightX + 102, my + 26);
    ctx.fillText(`Черты: ${fitSingleLine(ctx, mn?.traits || "____________________________", rightW - 56)}`, rightX, my + 50);

    ctx.fillStyle = pal.isPrint ? "#f7f6f2" : "rgba(250, 243, 224, 0.72)";
    ctx.fillRect(rightX + 264, my + 6, rightW - 264, 24);
    ctx.strokeStyle = "rgba(38, 28, 18, 0.44)";
    ctx.lineWidth = 0.95;
    ctx.strokeRect(rightX + 264, my + 6, rightW - 264, 24);
  }

  const giftY = minY + 188;
  ctx.fillStyle = "#18120c";
  ctx.font = `700 20px ${F_SC}`;
  ctx.textAlign = "center";
  ctx.fillText("ДАРЫ БОГОВ И МУТАЦИИ", rightX + rightW / 2, giftY);
  ctx.textAlign = "left";

  const giftList = [
    ...items.filter(i => i.type === "mutation").map(m => m.name),
    ...(Array.isArray(sys.gifts) ? sys.gifts.map(g => (typeof g === "string" ? g : g?.name)).filter(Boolean) : [])
  ];
  const availGiftRows = Math.max(3, Math.min(5, Math.floor((1626 - (giftY + 22)) / 28)));
  _drawRuledRows(ctx, rightX, giftY + 26, rightW, availGiftRows, 28, giftList, { cols: 2, colGap: 18, font: `700 13.8px ${F_SERIF}` });
}

function _collectAdvancementEntries(actor, items) {
  const sys = actor?.system || {};
  const out = [];

  for (const [k, def] of Object.entries(CHARACTERISTICS)) {
    const c = sys.characteristics?.[k] || {};
    const imp = IMPROVEMENT_BONUS[c.improvement] || 0;
    const adv = (Number(c.advance) || 0) + imp;
    if (adv > 0) out.push({ name: `${def.label} (+${adv})`, cost: "—", tag: def.abbr });
  }
  for (const [k, def] of Object.entries(SKILLS_DEF)) {
    const r = sys.skills?.[k]?.rank;
    if (r && r !== "untrained") {
      const bonus = ({ knows: "+0", trained: "+10", veteran: "+20", expert: "+30", master: "+40" }[r]) || r;
      out.push({ name: `${def.label} (${bonus})`, cost: "—", tag: "Навык" });
    }
  }
  for (const [k, def] of Object.entries(GROUP_SKILLS_DEF)) {
    const raw = sys.groupSkills?.[k];
    const list = Array.isArray(raw) ? raw : (raw && typeof raw === "object" ? Object.entries(raw).map(([nm, v]) => ({ name: nm, ...(v || {}) })) : []);
    for (const e of list) {
      if (!e || (!e.name && !e.specialty)) continue;
      const r = e.rank || "knows";
      const bonus = ({ knows: "+0", trained: "+10", veteran: "+20", expert: "+30", master: "+40" }[r]) || r;
      out.push({ name: `${def.label} (${ruSpecialty(e.name || e.specialty)}) ${bonus}`, cost: "—", tag: "Навык" });
    }
  }
  for (const el of collectElites(sys)) {
    out.push({ name: `Элитный путь: ${el}`, cost: "—", tag: "Элита" });
  }
  for (const t of items.filter(i => i.type === "talent")) {
    const sp = t.system?.specialization ? ` (${t.system.specialization})` : "";
    const tier = Number(t.system?.tier) > 0 ? `Ур. ${t.system.tier}` : "Талант";
    out.push({ name: t.name, suffix: sp, cost: Number(t.system?.xpCost) > 0 ? String(t.system.xpCost) : "—", tag: tier });
  }
  for (const p of items.filter(i => i.type === "psychicPower" || i.type === "techPower" || i.type === "navigatorPower")) {
    out.push({ name: p.name, cost: Number(p.system?.xpCost) > 0 ? String(p.system.xpCost) : "—", tag: p.type === "techPower" ? "Техно" : "Пси" });
  }
  return out;
}

/** Рисует Страницу 3 прямо на тёплом пергаменте DoomBC с крупными строками улучшений и фракционным подвалом. */
export function renderBcPage3({ pg, pal, actor, items }) {
  const ctx = pg.getCtx();
  const sys = actor?.system || {};

  // 1. Заголовок «РАЗВИТИЕ И МИРОВОЗЗРЕНИЕ»
  ctx.fillStyle = "#18120c";
  ctx.font = `700 33px ${F_SC}`;
  ctx.textAlign = "center";
  ctx.fillText("РАЗВИТИЕ И МИРОВОЗЗРЕНИЕ", PAGE_W / 2, 104);
  ctx.textAlign = "left";

  // 2. Панель Опыта
  const xp = sys.experience || {};
  const xpTotal = Number(xp.total) || 0;
  const xpSpent = Number(xp.spent) || 0;
  const xpCur = Number.isFinite(Number(xp.current)) ? Number(xp.current) : Math.max(0, xpTotal - xpSpent);

  const xpY = 152;
  ctx.fillStyle = "#18120c";
  ctx.font = `700 22px ${F_SC}`;
  ctx.fillText("ОПЫТ:", MARGIN_X, xpY + 29);

  const xpCols = [["ВСЕГО ПОЛУЧЕНО", xpTotal], ["ПОТРАЧЕНО ОПЫТА", xpSpent], ["СВОБОДНЫЙ ОПЫТ", xpCur]];
  const xpStartX = MARGIN_X + 122;
  const xpSlotW = Math.floor((CONTENT_W - 122 - 36) / 3);
  xpCols.forEach(([lbl, val], i) => {
    const sx = xpStartX + i * (xpSlotW + 18);
    ctx.fillStyle = "#18120c";
    ctx.font = `700 15px ${F_SC}`;
    ctx.textAlign = "center";
    ctx.fillText(lbl, sx + xpSlotW / 2, xpY);
    ctx.font = `700 23px ${F_NUM}`;
    ctx.fillText(`〔   ${val.toLocaleString("ru")} XP   〕`, sx + xpSlotW / 2, xpY + 31);
    ctx.strokeStyle = "rgba(38, 28, 18, 0.54)";
    ctx.lineWidth = 1.05;
    ctx.beginPath();
    ctx.moveTo(sx + 16, xpY + 37);
    ctx.lineTo(sx + xpSlotW - 16, xpY + 37);
    ctx.stroke();
  });
  ctx.textAlign = "left";
  ctx.fillStyle = "#4d3c29";
  ctx.font = `italic 12.5px ${F_SERIF}`;
  ctx.fillText("Сумма потраченного и свободного опыта должна равняться общему полученному опыту.", MARGIN_X, xpY + 58);

  // 3. Просторная 2-Колоночная таблица 54 улучшений с крупным 14.2px шрифтом и мягкой зеброй
  const tblY = 250;
  const tblGap = 30;
  const halfW = Math.floor((CONTENT_W - tblGap) / 2);
  const nameW = Math.floor(halfW * 0.65);
  const costW = Math.floor(halfW * 0.13);
  const tagW = halfW - nameW - costW - 16;

  const advances = _collectAdvancementEntries(actor, items);
  const rowsPerCol = 28;
  const rowH = 35.5;

  for (let col = 0; col < 2; col++) {
    const cx = MARGIN_X + col * (halfW + tblGap);
    ctx.fillStyle = "#18120c";
    ctx.font = `700 16px ${F_SC}`;
    ctx.textAlign = "center";
    ctx.fillText("УЛУЧШЕНИЕ", cx + nameW / 2, tblY);
    ctx.fillText("ЦЕНА", cx + nameW + 8 + costW / 2, tblY);
    ctx.fillText("ТИП", cx + nameW + 16 + costW + tagW / 2, tblY);
    ctx.textAlign = "left";

    for (let r = 0; r < rowsPerCol; r++) {
      const idx = col * rowsPerCol + r;
      const entry = advances[idx] || null;
      const ly = tblY + 28 + r * rowH;

      if (r % 2 === 0 && !pal.isPrint) {
        ctx.fillStyle = "rgba(120, 96, 56, 0.085)";
        ctx.fillRect(cx, ly - 18, halfW, rowH - 5);
      }

      ctx.strokeStyle = "rgba(38, 28, 18, 0.54)";
      ctx.lineWidth = 0.95;
      const segs = [
        [cx, cx + nameW],
        [cx + nameW + 8, cx + nameW + 8 + costW],
        [cx + nameW + 16 + costW, cx + halfW]
      ];
      for (const [x1, x2] of segs) {
        ctx.beginPath();
        ctx.moveTo(x1, ly + 5);
        ctx.lineTo(x2, ly + 5);
        ctx.stroke();
      }
      if (entry) {
        ctx.fillStyle = "#16110c";
        ctx.font = `400 14.2px ${F_SERIF}`;
        const cleanAdv = String(entry.name || "").replace(/\s*\(Элитный архетип:[^)]+\)/gi, "");
        ctx.fillText(smartBilingualTitle(ctx, cleanAdv, nameW - 6, entry.suffix || ""), cx + 3, ly);
        ctx.font = `700 13.8px ${F_NUM}`;
        ctx.textAlign = "center";
        ctx.fillText(entry.cost, cx + nameW + 8 + costW / 2, ly);
        ctx.font = `700 12.5px ${F_COND}`;
        ctx.fillStyle = "#4d3c29";
        ctx.fillText(fitSingleLine(ctx, entry.tag, tagW - 4), cx + nameW + 16 + costW + tagW / 2, ly);
        ctx.textAlign = "left";
      }
    }
  }

  // 4. Крупный нижний фракционно-адаптивный блок Порчи / Добродетелей / Пути Аэльдари
  const footY = 1318;
  const centerX = PAGE_W / 2 - 58;
  const corVal = Number(sys.corruption?.value) || 0;
  const insVal = Number(sys.insanity?.value) || 0;
  const isAeldari = AELDARI_RACES.includes(sys.race);
  const isLoyal = !isAeldari && sys.alignment === "loyalist";
  const godKey = (!isAeldari && sys.alignment === "heretic") ? (sys.patronGod || "") : "";
  const godLabel = godKey ? (CHAOS_PATRONS_MAP[godKey]?.label || "") : "";
  const virtKey = isLoyal ? (sys.virtue || "") : "";
  const virtLabel = virtKey ? (VIRTUE_RU[virtKey] || "") : "";
  const alignFull = isAeldari
    ? `${RACES[sys.race]?.label || sys.race}${sys.subrace ? ` · ${sys.subrace}` : ""}`
    : [ALIGN_RU[sys.alignment] || sys.alignment || "Не указано", godLabel || virtLabel].filter(Boolean).join(" · ");

  ctx.fillStyle = "#18120c";
  ctx.font = `700 19px ${F_SC}`;
  ctx.textAlign = "center";
  ctx.fillText(isLoyal ? "ДОБРОДЕТЕЛЬ И ВЕРА ИМПЕРИУМА" : (isAeldari ? "ПУТЬ АЭЛЬДАРИ И ДУША" : "ПОРЧА И ПОКРОВИТЕЛЬСТВО"), centerX, footY);

  if (isLoyal) {
    const vGrid = [
      { key: "valour",     lbl: "ДОБЛЕСТЬ:",  gx: centerX - 270, gy: footY + 60 },
      { key: "fortitude",  lbl: "СТОЙКОСТЬ:", gx: centerX - 270, gy: footY + 126 },
      { key: "insight",    lbl: "ПРОЗРЕНИЕ:", gx: centerX + 106, gy: footY + 60 },
      { key: "perfection", lbl: "ЧИСТОТА:",   gx: centerX + 106, gy: footY + 126 }
    ];
    for (const v of vGrid) {
      const on = virtKey === v.key;
      ctx.fillStyle = on ? "#8a181b" : "#18120c";
      ctx.font = `700 16px ${F_SC}`;
      ctx.textAlign = "left";
      ctx.fillText(`${v.lbl} 〔 ${on ? "★" : "  "} 〕`, v.gx, v.gy);
    }
    const faithOn = virtKey === "faith";
    ctx.fillStyle = faithOn ? "#8a181b" : "#4d3c29";
    ctx.font = `700 14.5px ${F_SC}`;
    ctx.textAlign = "left";
    ctx.fillText(`ВЕРА (НЕДЕЛИМАЯ): 〔 ${faithOn ? "★" : "  "} 〕`, centerX - 270, footY + 170);
  } else if (isAeldari) {
    ctx.fillStyle = "#18120c";
    ctx.font = `700 15.5px ${F_SC}`;
    ctx.textAlign = "left";
    ctx.fillText(`ВЕТВЬ: ${RACES[sys.race]?.label || sys.race}`, centerX - 270, footY + 66);
    if (sys.race === "ynnari") {
      ctx.fillText(`МЁРТВ. МОГУЩ.: 〔 ${Number(sys.deadMight?.value) || 0}/${Number(sys.deadMight?.max) || 0} 〕`, centerX + 100, footY + 66);
    } else if (sys.race === "drukhari") {
      ctx.fillText(`ОЧКИ БОЛИ: 〔 ${Number(sys.fate?.value) || 0}/${Number(sys.fate?.max) || 0} 〕`, centerX + 100, footY + 66);
    }
  } else {
    const godsGrid = [
      { key: "khorne",   lbl: "КХОРН:",   gx: centerX - 270, gy: footY + 62 },
      { key: "nurgle",   lbl: "НУРГЛ:",   gx: centerX - 270, gy: footY + 134 },
      { key: "slaanesh", lbl: "СЛААНЕШ:", gx: centerX + 114, gy: footY + 62 },
      { key: "tzeentch", lbl: "ТЗИНЧ:",   gx: centerX + 114, gy: footY + 134 }
    ];
    for (const g of godsGrid) {
      const isPatron = godKey === g.key;
      ctx.fillStyle = isPatron ? "#8a181b" : "#18120c";
      ctx.font = `700 16.5px ${F_SC}`;
      ctx.textAlign = "left";
      ctx.fillText(`${g.lbl} 〔 ${isPatron ? "★" : "  "} 〕`, g.gx, g.gy);
      ctx.fillStyle = "#4d3c29";
      ctx.font = `italic 14px ${F_SERIF}`;
      ctx.fillText("Презрение:  {   }", g.gx, g.gy + 24);
    }
  }

  // Центральный крупный квадрат ОБЩАЯ ПОРЧА + Безумие
  ctx.fillStyle = "#18120c";
  ctx.font = `700 15px ${F_SC}`;
  ctx.textAlign = "center";
  ctx.fillText("ОБЩАЯ", centerX, footY + 74);
  ctx.fillText("ПОРЧА", centerX, footY + 92);
  drawBcDropBox(ctx, centerX - 31, footY + 100, 62, 52, { shadow: false, isPrint: pal.isPrint });
  ctx.fillStyle = corVal > 0 ? "#8a181b" : "#140f0a";
  ctx.font = `700 26px ${F_NUM}`;
  ctx.fillText(String(corVal), centerX, footY + 136);

  ctx.fillStyle = "#4d3c29";
  ctx.font = `700 13.5px ${F_COND}`;
  ctx.fillText(`Безумие: ${insVal} (Ins.b ${Math.floor(insVal / 10)})`, centerX, footY + 174);

  ctx.fillStyle = "#18120c";
  ctx.font = `700 16.5px ${F_SC}`;
  ctx.fillText("ТЕКУЩЕЕ МИРОВОЗЗРЕНИЕ:", centerX, footY + 214);
  ctx.font = `700 17.5px ${F_SERIF}`;
  ctx.fillText(fitSingleLine(ctx, alignFull, 410), centerX, footY + 242);
  ctx.strokeStyle = "rgba(38, 28, 18, 0.56)";
  ctx.lineWidth = 1.05;
  ctx.beginPath();
  ctx.moveTo(centerX - 195, footY + 249);
  ctx.lineTo(centerX + 195, footY + 249);
  ctx.stroke();

  // Правая панель: Метки, Предсказание, Кошелёк и Благосклонность/ФП
  const mkX = PAGE_W - MARGIN_X - 284;
  const mkW = 284;
  ctx.textAlign = "left";
  ctx.fillStyle = "#18120c";
  ctx.font = `700 16.5px ${F_SC}`;
  ctx.fillText("МЕТКИ И ПРЕДСКАЗАНИЕ", mkX, footY + 22);

  const divin = String(sys.bio?.divination || "").trim();
  const wallet = readActorWallet(actor);
  const wStr = Object.entries(wallet).filter(([, a]) => a > 0).map(([k, a]) => {
    const m = BUILTIN_CURRENCIES.find(c => c.key === k) || resolveArchivedCurrencyMeta(k);
    return `${m?.short || k}: ${a}`;
  }).join(", ");

  ctx.fillStyle = "#2b2116";
  ctx.font = `700 13.5px ${F_COND}`;
  ctx.fillText("Предсказание:", mkX, footY + 50);
  ctx.font = `italic 13.8px ${F_SERIF}`;
  wrapTextLines(ctx, divin || "—", mkW - 8, 3).forEach((ln, li) => ctx.fillText(ln, mkX, footY + 70 + li * 17.5));

  ctx.font = `700 13.8px ${F_COND}`;
  ctx.fillText(`Кошелёк: ${fitSingleLine(ctx, wStr || "—", mkW - 76)}`, mkX, footY + 136);

  const favVal = Number(sys.profitFactor || sys.dp?.favor) || 0;
  ctx.fillStyle = "#18120c";
  ctx.font = `700 15px ${F_SC}`;
  ctx.textAlign = "center";
  ctx.fillText(Number(sys.profitFactor) > 0 ? "ФАКТОР ПРИБ." : "БЛАГОСКЛ.", mkX + mkW / 2, footY + 184);
  drawBcDropBox(ctx, mkX + mkW / 2 - 28, footY + 194, 56, 48, { shadow: false, isPrint: pal.isPrint });
  ctx.font = `700 25px ${F_NUM}`;
  ctx.fillText(String(favVal), mkX + mkW / 2, footY + 227);
  ctx.textAlign = "left";
}
