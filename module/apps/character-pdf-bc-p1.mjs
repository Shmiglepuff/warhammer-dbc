// module/apps/character-pdf-bc-p1.mjs
// ═══════════════════════════════════════════════════════════════════════════
//  Официальная вёрстка Страницы 1 листа персонажа Black Crusade / DoomBC:
//  • Рисуется НАПРЯМУЮ на тёплом золотистом пергаменте DoomBC (без белых
//    наложенных прямоугольников!);
//  • Крупная, свободно читаемая типографика (14.5–17px основной текст,
//    22–36px заголовки и показатели, минимум 12px для подписей);
//  • Кованая клёпаная стальная полоса 10 Характеристик с 3D-заклёпками,
//    квадратом Сверхъестественной характеристики, 4 кружками улучшений и Бн;
//  • Таблица Навыков, секция «Таланты и Черты» и нижняя антрацитовая врезка
//    вынесены в module/apps/character-pdf-bc-p1-sections.mjs.
// ═══════════════════════════════════════════════════════════════════════════

import { CHARACTERISTICS, IMPROVEMENT_BONUS } from "../constants/characteristics.mjs";
import { RACES } from "../constants/races.mjs";
import { CHAOS_PATRONS_MAP } from "../constants/chaos-patron.mjs";
import { fateTerm } from "../helpers/utils.mjs";
import {
  ALIGN_RU, VIRTUE_RU, DMG_ABBR,
  F_SC, F_SERIF, F_COND, F_NUM,
  collectElites, fmtWeaponProp, fmtRof, fitSingleLine
} from "./character-pdf-assets.mjs";
import { PAGE_W, MARGIN_X, CONTENT_W } from "./character-pdf-sheet-p1.mjs";
import {
  CONDITION_LABELS_RU,
  smartBilingualTitle,
  makeAnchorKey,
  drawBcDropBox,
  drawInfoBadge,
  drawBcUnderlineField,
  drawBcPage1SkillsColumn,
  drawBcPage1TalentsSection,
  drawBcPage1FooterBox
} from "./character-pdf-bc-p1-sections.mjs";

export {
  smartBilingualTitle,
  makeAnchorKey,
  drawBcDropBox,
  drawInfoBadge,
  drawBcUnderlineField
};

const CHAR_LABELS_RU = Object.freeze({
  ws:  ["Рукопашный", "(WS)"],
  bs:  ["Стрельба", "(BS)"],
  s:   ["Сила", "(S)"],
  t:   ["Стойкость", "(T)"],
  ag:  ["Ловкость", "(Ag)"],
  int: ["Интеллект", "(Int)"],
  per: ["Восприятие", "(Per)"],
  wp:  ["Воля", "(WP)"],
  fel: ["Товарищество", "(Fel)"],
  inf: ["Влияние", "(Inf)"]
});

function _advPipsForChar(actor, key) {
  const c = actor?.system?.characteristics?.[key] || {};
  const imp = IMPROVEMENT_BONUS[c.improvement] || 0;
  const adv = (Number(c.advance) || 0) + imp;
  return Math.max(0, Math.min(4, Math.floor(adv / 5)));
}

/**
 * ФИРМЕННАЯ КОВАНАЯ СТАЛЬНАЯ ПОЛОСА 10 ХАРАКТЕРИСТИК BLACK CRUSADE (Страницы 1 и 2).
 * Тёплая бронзово-стальная патина органично ложится на золотистый пергамент DoomBC,
 * с крупными 35px цифрами, 3D-заклёпками, квадратом Сверхъестественной и чёткой подписью «Бн X».
 */
export function drawBcCharacteristicsBar(ctx, pal, actor, charMetrics, yTop) {
  const x0 = MARGIN_X;
  const wTotal = CONTENT_W;
  const keys = Object.keys(CHARACTERISTICS);
  const colW = wTotal / keys.length;

  ctx.save();
  ctx.fillStyle = "#1a130c";
  ctx.font = `700 22px ${F_SC}`;
  ctx.textAlign = "center";
  ctx.fillText("ХАРАКТЕРИСТИКИ", x0 + wTotal / 2, yTop + 18);

  // Крупные подписи 10 характеристик (2 строки над каждым слотом)
  const lblY = yTop + 40;
  keys.forEach((k, idx) => {
    const cx = x0 + idx * colW + colW / 2;
    const [topLbl, botLbl] = CHAR_LABELS_RU[k] || [CHARACTERISTICS[k]?.abbr || k.toUpperCase(), ""];
    ctx.fillStyle = "#1c150e";
    ctx.font = `700 13.5px ${F_SC}`;
    ctx.fillText(fitSingleLine(ctx, topLbl, colW - 4), cx, lblY);
    ctx.font = `700 13px ${F_SC}`;
    ctx.fillText(botLbl, cx, lblY + 15.5);
  });

  // Кованая тёплая оружейно-стальная плита-обойма
  const barY = yTop + 63;
  const barH = 100;
  const barX = x0 - 4;
  const barW = wTotal + 8;

  if (!pal.isPrint) {
    ctx.fillStyle = "rgba(22, 16, 10, 0.36)";
    ctx.fillRect(barX + 4, barY + 5, barW, barH);
    const steelGrad = ctx.createLinearGradient(0, barY, 0, barY + barH);
    steelGrad.addColorStop(0, "#4c4840");
    steelGrad.addColorStop(0.10, "#8f8979");
    steelGrad.addColorStop(0.26, "#a49d8d");
    steelGrad.addColorStop(0.58, "#726c5f");
    steelGrad.addColorStop(0.88, "#524d43");
    steelGrad.addColorStop(1, "#35312a");
    ctx.fillStyle = steelGrad;
  } else {
    ctx.fillStyle = "#e3e1da";
  }
  ctx.fillRect(barX, barY, barW, barH);

  // Диагональная царапаная фактура кованого железа и нижний жёлоб под пипы
  if (!pal.isPrint) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(barX + 2, barY + 2, barW - 4, barH - 4);
    ctx.clip();
    ctx.strokeStyle = "rgba(255, 248, 232, 0.08)";
    ctx.lineWidth = 1.1;
    for (let sx = barX - 40; sx < barX + barW + 40; sx += 26) {
      ctx.beginPath();
      ctx.moveTo(sx, barY);
      ctx.lineTo(sx + 36, barY + barH);
      ctx.stroke();
    }
    ctx.fillStyle = "rgba(22, 17, 12, 0.30)";
    ctx.fillRect(barX + 2, barY + barH - 23, barW - 4, 21);
    ctx.restore();
  }

  ctx.strokeStyle = "#1c1712";
  ctx.lineWidth = 2.2;
  ctx.strokeRect(barX, barY, barW, barH);
  ctx.strokeStyle = pal.isPrint ? "#969084" : "rgba(250, 242, 224, 0.45)";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(barX + 2, barY + 2);
  ctx.lineTo(barX + barW - 2, barY + 2);
  ctx.stroke();

  const drawRivet = (rx, ry) => {
    ctx.beginPath();
    ctx.arc(rx, ry, 3, 0, Math.PI * 2);
    ctx.fillStyle = pal.isPrint ? "#7c786e" : "#3a352e";
    ctx.fill();
    ctx.strokeStyle = "rgba(14, 11, 8, 0.78)";
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(rx - 0.9, ry - 0.9, 1.0, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(248, 240, 224, 0.65)";
    ctx.fill();
  };

  drawRivet(barX + 6.5, barY + 8.5);
  drawRivet(barX + 6.5, barY + barH - 8.5);
  drawRivet(barX + barW - 6.5, barY + 8.5);
  drawRivet(barX + barW - 6.5, barY + barH - 8.5);

  keys.forEach((k, idx) => {
    const slotX = x0 + idx * colW;
    const m = charMetrics[k] || { total: 0, bonus: 0, unnatural: 0 };
    const pips = _advPipsForChar(actor, k);

    if (idx > 0) {
      ctx.strokeStyle = "rgba(20, 16, 12, 0.56)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(slotX, barY + 2);
      ctx.lineTo(slotX, barY + barH - 2);
      ctx.stroke();
      ctx.strokeStyle = "rgba(248, 240, 224, 0.22)";
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.moveTo(slotX + 1.3, barY + 3);
      ctx.lineTo(slotX + 1.3, barY + barH - 3);
      ctx.stroke();
      drawRivet(slotX, barY + 8.5);
      drawRivet(slotX, barY + barH - 8.5);
    }

    // Утопленное тёплое пергаментно-слоновое окошко характеристики
    const bx = slotX + 10;
    const by = barY + 8;
    const bw = colW - 20;
    const bh = 66;

    ctx.fillStyle = pal.isPrint ? "#ffffff" : "#f7eed8";
    ctx.fillRect(bx, by, bw, bh);
    if (!pal.isPrint) {
      ctx.fillStyle = "rgba(38, 26, 14, 0.11)";
      ctx.fillRect(bx + 1, by + 1, bw - 2, 4.5);
      ctx.fillRect(bx + 1, by + 1, 4, bh - 2);
    }
    ctx.strokeStyle = "#1c1610";
    ctx.lineWidth = 2;
    ctx.strokeRect(bx, by, bw, bh);

    // Деликатная вертикальная ось
    ctx.strokeStyle = "rgba(38, 28, 18, 0.22)";
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(bx + bw / 2, by + 2);
    ctx.lineTo(bx + bw / 2, by + bh - 2);
    ctx.stroke();

    // Квадрат Сверхъестественной характеристики
    const ux = bx, uy = by, uw = 24, uh = 21;
    ctx.fillStyle = m.unnatural > 0 ? "#ebd8b2" : (pal.isPrint ? "#ffffff" : "#fbf5e6");
    ctx.fillRect(ux, uy, uw, uh);
    ctx.strokeStyle = "#1c1610";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(ux, uy, uw, uh);
    if (m.unnatural > 0) {
      ctx.fillStyle = "#8a1619";
      ctx.font = `700 13.5px ${F_NUM}`;
      ctx.textAlign = "center";
      ctx.fillText(`+${m.unnatural}`, ux + uw / 2, uy + 15.5);
    }

    // Крупное значение характеристики
    const valStr = String(m.total || 0).padStart(2, "0");
    ctx.fillStyle = "#140f0a";
    ctx.font = `700 35px ${F_NUM}`;
    ctx.textAlign = "center";
    ctx.fillText(valStr, bx + bw / 2 + 2, by + 49);

    // 4 круглых пипа улучшений
    const pipY = barY + barH - 12;
    const pipStep = 18;
    const pipStartX = bx + (bw - pipStep * 3) / 2;
    for (let pi = 0; pi < 4; pi++) {
      const px = pipStartX + pi * pipStep;
      ctx.beginPath();
      ctx.arc(px, pipY, 5.2, 0, Math.PI * 2);
      ctx.fillStyle = pi < pips ? "#8a181b" : (pal.isPrint ? "#ffffff" : "#efe5cc");
      ctx.fill();
      ctx.strokeStyle = "#1c1610";
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    // Чёткий Бонус характеристики под планкой
    ctx.fillStyle = m.unnatural > 0 ? "#7c181a" : "#3a2e20";
    ctx.font = `700 12.5px ${F_COND}`;
    ctx.textAlign = "center";
    ctx.fillText(`Бн ${m.bonus}`, slotX + colW / 2, barY + barH + 15);
  });

  ctx.textAlign = "left";
  ctx.restore();
  return barY + barH + 28;
}

/** Рисует Страницу 1 прямо на тёплом пергаменте DoomBC с крупной читаемой типографикой. */
export function renderBcPage1({ pg, pal, actor, items, charMetrics }) {
  const ctx = pg.getCtx();
  const sys = actor?.system || {};

  // 1. Заголовок страницы
  ctx.fillStyle = "#18120c";
  ctx.font = `700 34px ${F_SC}`;
  ctx.textAlign = "center";
  ctx.fillText("ЛИСТ ПЕРСОНАЖА DOOMBC", PAGE_W / 2, 86);
  ctx.textAlign = "left";

  // 2. Верхний паспорт (крупные читаемые поля без обрезаний и без белой подложки!)
  const hY = 114;
  const leftX = MARGIN_X;
  const sqW = 56, sqH = 44;
  const psyVal = sys.isPsyker ? (Number(sys.psyker?.rating) || 0) : 0;
  const corVal = Number(sys.corruption?.value) || 0;

  ctx.fillStyle = "#1c150e";
  ctx.font = `700 12px ${F_SC}`;
  ctx.textAlign = "center";
  ctx.fillText("ПСИ-РЕЙТ.", leftX + 42, hY);
  drawBcDropBox(ctx, leftX + 14, hY + 6, sqW, sqH, { isPrint: pal.isPrint });
  if (psyVal > 0) {
    ctx.fillStyle = "#140f0a";
    ctx.font = `700 24px ${F_NUM}`;
    ctx.fillText(String(psyVal), leftX + 14 + sqW / 2, hY + 37);
  }

  ctx.fillStyle = "#1c150e";
  ctx.font = `700 12px ${F_SC}`;
  ctx.fillText("ПОРЧА", leftX + 42, hY + 70);
  drawBcDropBox(ctx, leftX + 14, hY + 76, sqW, sqH, { isPrint: pal.isPrint });
  ctx.fillStyle = corVal > 0 ? "#821719" : "#140f0a";
  ctx.font = `700 24px ${F_NUM}`;
  ctx.fillText(String(corVal), leftX + 14 + sqW / 2, hY + 107);
  ctx.textAlign = "left";

  const midX = leftX + 96;
  const midW = 740;
  const raceLabel = RACES[sys.race]?.label || String(sys.race || "—");
  const archetypeStr = String(sys.archetype || "—").trim() || "—";
  const elites = collectElites(sys);
  const rawAlignLabel = ALIGN_RU[sys.alignment] || "";
  const patronLabel = sys.alignment === "heretic" && sys.patronGod ? (CHAOS_PATRONS_MAP[sys.patronGod]?.label || sys.patronGod) : "";
  const virtueLabel = sys.alignment === "loyalist" && sys.virtue ? (VIRTUE_RU[sys.virtue] || sys.virtue) : "";
  const shortAlign = (patronLabel || virtueLabel) ? rawAlignLabel.replace(/\s*\([^)]+\)/g, "") : rawAlignLabel;
  const alignStr = [shortAlign, patronLabel || virtueLabel].filter(Boolean).join(" · ") || "—";
  const rawHome = String(sys.band || sys.homeworldName || sys.bio?.homeworld || "—").trim();
  const shortHome = rawHome.length > 24 ? rawHome.replace(/\s*\([^)]+\)\s*$/, "") : rawHome;

  drawBcUnderlineField(ctx, midX, hY + 4, 300, "ИМЯ:", actor?.name || "");
  drawBcUnderlineField(ctx, midX + 310, hY + 4, 178, "РАСА:", raceLabel);
  drawBcUnderlineField(ctx, midX + 498, hY + 4, 242, "АРХЕТИП:", archetypeStr);

  drawBcUnderlineField(ctx, midX, hY + 35, 220, "МИР:", shortHome);
  drawBcUnderlineField(ctx, midX + 230, hY + 35, 256, "ФРАКЦИЯ:", alignStr);
  drawBcUnderlineField(ctx, midX + 496, hY + 35, 244, "ЭЛИТА:", elites.join(", ") || "—");

  // Основное оружие в руках (`В РУКАХ`) — крупно и отчётливо
  const held = items.find(i => i.type === "weapon" && i.system?.equipped) || items.find(i => i.type === "weapon") || null;
  const wy = hY + 72;
  ctx.fillStyle = "#1c150e";
  ctx.font = `700 13px ${F_SC}`;
  ctx.fillText("В РУКАХ:", midX, wy);
  ctx.font = `700 16.5px ${F_SERIF}`;
  ctx.fillStyle = "#140f0a";
  ctx.fillText(held ? smartBilingualTitle(ctx, held.name, 390) : "—", midX + 76, wy);
  if (held) {
    const hs = held.system || {};
    const dt = DMG_ABBR[hs.damageType] || hs.damageType || "";
    const clip = Number(hs.clip?.max) > 0 ? `${hs.clip.value ?? hs.clip.max}/${hs.clip.max}` : "—";
    const props = (hs.weaponProps || []).map(fmtWeaponProp).filter(Boolean).join(", ");
    ctx.font = `700 13.5px ${F_COND}`;
    ctx.fillStyle = "#2b2116";
    ctx.fillText(
      fitSingleLine(ctx, `УРОН: ${hs.damage || "—"} ${dt}   СКОР.: ${fmtRof(hs)}   ПРОБ.: ${Number(hs.penetration) || 0}   ДАЛЬН.: ${hs.range || "ББ"}   МАГ.: ${clip}`, 476),
      midX, wy + 22
    );
    ctx.font = `400 13.5px ${F_SERIF}`;
    ctx.fillStyle = "#362b1f";
    ctx.fillText(fitSingleLine(ctx, `Свойства: ${props || "стандартные"}`, 476), midX, wy + 42);
  } else {
    ctx.font = `700 13px ${F_COND}`;
    ctx.fillStyle = "#5a4d3c";
    ctx.fillText("УРОН: ____   СКОР.: ____   ПРОБ.: ___   ДАЛЬН.: ____   МАГ.: ____", midX, wy + 22);
    ctx.fillText("СВОЙСТВА: __________________________________________", midX, wy + 42);
  }

  // Крупные квадраты РАН (`РАНЫ: [ cur ] / [ max ]`)
  const wndX = midX + 492;
  const wndCur = Number(sys.wounds?.value) || 0;
  const wndMax = Number(sys.wounds?.max) || 0;
  ctx.fillStyle = "#1c150e";
  ctx.font = `700 11.5px ${F_SC}`;
  ctx.textAlign = "center";
  ctx.fillText("ТЕКУЩ. — МАКС.", wndX + 174, wy - 5);
  ctx.font = `700 20px ${F_SC}`;
  ctx.textAlign = "right";
  ctx.fillText("РАНЫ:", wndX + 102, wy + 34);
  drawBcDropBox(ctx, wndX + 108, wy + 2, 58, 50, { isPrint: pal.isPrint });
  drawBcDropBox(ctx, wndX + 184, wy + 2, 58, 50, { isPrint: pal.isPrint });
  ctx.strokeStyle = "#1c150e";
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(wndX + 170, wy + 52);
  ctx.lineTo(wndX + 180, wy + 2);
  ctx.stroke();
  ctx.fillStyle = "#140f0a";
  ctx.font = `700 28px ${F_NUM}`;
  ctx.textAlign = "center";
  ctx.fillText(String(wndCur), wndX + 137, wy + 37);
  ctx.fillText(String(wndMax), wndX + 213, wy + 37);
  ctx.textAlign = "left";

  // Правая колонка паспорта: Состояния + Очки Судьбы / Бесчестия
  const rightX = midX + midW + 18;
  const rightW = MARGIN_X + CONTENT_W - rightX;
  ctx.fillStyle = "#1c150e";
  ctx.font = `700 15.5px ${F_SC}`;
  ctx.textAlign = "center";
  ctx.fillText("СОСТОЯНИЯ", rightX + rightW / 2, hY + 4);
  ctx.textAlign = "left";

  const activeConds = Object.entries(sys.conditions || {})
    .filter(([k, v]) => v === true && CONDITION_LABELS_RU[k])
    .map(([k]) => CONDITION_LABELS_RU[k]);
  for (let i = 0; i < 3; i++) {
    const ly = hY + 30 + i * 24;
    ctx.strokeStyle = "rgba(34, 26, 18, 0.44)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(rightX, ly);
    ctx.lineTo(rightX + rightW, ly);
    ctx.stroke();
    if (activeConds[i]) {
      ctx.fillStyle = "#7c181a";
      ctx.font = `700 14px ${F_SERIF}`;
      ctx.fillText(fitSingleLine(ctx, activeConds[i], rightW - 4), rightX + 3, ly - 4);
    }
  }

  const fTerm = fateTerm(sys);
  const fCur = Number(sys.fate?.value) || 0;
  const fMaxRaw = Number(sys.fate?.max) || 0;
  const fMax = fMaxRaw > 0 ? fMaxRaw : fCur;
  const fpY = hY + 95;
  ctx.fillStyle = "#1c150e";
  ctx.font = `700 13.5px ${F_SERIF}`;
  ctx.textAlign = "right";
  ctx.fillText(`${fitSingleLine(ctx, fTerm.plural || "Очки Судьбы", 140)}:`, rightX + rightW - 88, fpY + 21);
  drawBcDropBox(ctx, rightX + rightW - 82, fpY, 34, 30, { shadow: false, isPrint: pal.isPrint });
  drawBcDropBox(ctx, rightX + rightW - 36, fpY, 34, 30, { shadow: false, isPrint: pal.isPrint });
  ctx.strokeStyle = "#1c150e";
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(rightX + rightW - 45, fpY + 30);
  ctx.lineTo(rightX + rightW - 39, fpY);
  ctx.stroke();
  ctx.font = `700 19px ${F_NUM}`;
  ctx.textAlign = "center";
  ctx.fillText(String(fCur), rightX + rightW - 65, fpY + 22);
  ctx.fillText(String(fMax), rightX + rightW - 19, fpY + 22);
  ctx.textAlign = "left";

  // 3. Фирменная кованая стальная полоса 10 Характеристик!
  const bodyY = drawBcCharacteristicsBar(ctx, pal, actor, charMetrics, 260);

  // 4. Основное тело Страницы 1: Просторные Навыки (636px) + широкая 1-колоночная секция Таланты и Черты (434px)!
  const skillsTotalW = 636;
  const skColGap = 18;
  const skColW = Math.floor((skillsTotalW - skColGap) / 2);
  const talX = MARGIN_X + skillsTotalW + 22;
  const talW = MARGIN_X + CONTENT_W - talX;
  const darkBoxY = 1412;

  drawBcPage1SkillsColumn(ctx, sys, charMetrics, { bodyY, darkBoxY, skillsTotalW, skColGap, skColW });
  drawBcPage1TalentsSection(ctx, pg, pal, items, { bodyY, darkBoxY, talX, talW });

  // 5. Нижняя тёмная антрацитовая врезка с крупным 13.5px читаемым текстом!
  drawBcPage1FooterBox(ctx, pal, sys, items, { darkBoxY, raceLabel, archetypeStr, elites });
}
