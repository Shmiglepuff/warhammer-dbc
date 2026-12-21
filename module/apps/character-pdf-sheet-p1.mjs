// module/apps/character-pdf-sheet-p1.mjs
// ═══════════════════════════════════════════════════════════════════════════
//  Первая страница PDF-бланка персонажа DoomBC (настоящий настольный лист WH40K):
//  1. Паспорт персонажа (портрет в скошенной рамке + разлинованная сетка 3×2);
//  2. Фирменный статблок DoomBC (бордовая шапка + оливковая полоса + стрелки + щитки Бн);
//  3. Боевой центр 2 колонки:
//     • Слева: анатомическая схема зон попадания с выносками AP / Погл. + броня/поля;
//     • Справа: боевые виталы (Раны, Усталость, Судьба/Бесчестие, Порча/Безумие, Движение);
//  4. Карточки вооружения (2-колоночные компактные боевые блоки с полной строкой свойств);
//  5. Таблица навыков с ромбами мастерства (+0/+10/+20/+30/+40) и выделенным пределом теста.
// ═══════════════════════════════════════════════════════════════════════════

import { CHARACTERISTICS, SKILL_RANKS } from "../constants/characteristics.mjs";
import { SKILLS_DEF, GROUP_SKILLS_DEF, ruSpecialty } from "../constants/skills.mjs";
import { WEAPON_CLASSES, DAMAGE_TYPES } from "../constants/items.mjs";
import { RACES } from "../constants/races.mjs";
import { ITEM_QUALITY } from "../constants/quality.mjs";
import { equippedArmorShieldLabels } from "../constants/drukhari-armor-fields.mjs";
import { CHAOS_PATRONS_MAP } from "../constants/chaos-patron.mjs";
import { fateTerm } from "../helpers/utils.mjs";
import {
  ALIGN_RU, VIRTUE_RU, DMG_ABBR, HIT_ZONES,
  F_SC, F_DISP, F_SERIF, F_COND, F_NUM,
  sanitizeCardText, collectElites, fmtWeaponProp, fmtRof,
  fitSingleLine, wrapTextLines,
  traceChamferPath, drawChamferPanel, drawRibbonHeader, drawMasteryPips
} from "./character-pdf-assets.mjs";

export const PAGE_W = 1240;
export const PAGE_H = 1754;
export const MARGIN_X = 76;
export const MARGIN_T = 76;
export const MARGIN_B = 114;
export const CONTENT_W = PAGE_W - MARGIN_X * 2;

function drawRuledField(ctx, x, y, w, label, value, pal) {
  ctx.fillStyle = pal.inkMuted;
  ctx.font = `700 10.5px ${F_COND}`;
  ctx.textAlign = "left";
  ctx.fillText(String(label || "").toUpperCase(), x, y + 10);

  ctx.fillStyle = pal.ink;
  ctx.font = `700 13px ${F_SERIF}`;
  ctx.fillText(fitSingleLine(ctx, value || "—", w - 4), x, y + 27);

  ctx.strokeStyle = pal.lineSoft;
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(x, y + 32);
  ctx.lineTo(x + w, y + 32);
  ctx.stroke();
}

/** 1. Паспорт персонажа: портрет в двойной скошенной рамке + имя + сетка 3×2. */
export function drawMasthead(pg, pal, art, actor) {
  const sys = actor?.system || {};
  const ctx = pg.getCtx();
  const topY = pg.getY();
  const charName = String(actor?.name || "Безымянный персонаж");

  const raceLabel = RACES[sys.race]?.label || String(sys.race || "Не указана");
  const subraceStr = String(sys.subrace || "").trim();
  const archetypeStr = String(sys.archetype || "—").trim() || "—";
  const elites = collectElites(sys);
  const alignLabel = ALIGN_RU[sys.alignment] || String(sys.alignment || "Лоялист");
  const patronLabel = sys.alignment === "heretic" && sys.patronGod
    ? (CHAOS_PATRONS_MAP[sys.patronGod]?.label || sys.patronGod)
    : "";
  const virtueLabel = sys.alignment === "loyalist" && sys.virtue
    ? (VIRTUE_RU[sys.virtue] || sys.virtue)
    : "";
  const homeworld = String(sys.homeworldName || sys.bio?.homeworld || "—").trim() || "—";

  const xp = sys.experience || {};
  const xpTotal = Number(xp.total) || 0;
  const xpSpent = Number(xp.spent) || 0;
  const xpCur = Number.isFinite(Number(xp.current)) ? Number(xp.current) : (xpTotal - xpSpent);

  const hasPort = Boolean(art.portrait);
  const portW = hasPort ? 124 : 0;
  const portH = hasPort ? 158 : 0;

  if (hasPort) {
    drawChamferPanel(ctx, MARGIN_X, topY, portW, portH, pal, { cut: 10, fill: pal.vellumStrong, inner: false });
    ctx.save();
    traceChamferPath(ctx, MARGIN_X + 4, topY + 4, portW - 8, portH - 8, 7);
    ctx.clip();
    const sc = Math.max((portW - 8) / art.portrait.naturalWidth, (portH - 8) / art.portrait.naturalHeight);
    const dw = art.portrait.naturalWidth * sc;
    const dh = art.portrait.naturalHeight * sc;
    ctx.drawImage(art.portrait, MARGIN_X + (portW - dw) / 2, topY + (portH - dh) / 2, dw, dh);
    ctx.restore();
    traceChamferPath(ctx, MARGIN_X + 4, topY + 4, portW - 8, portH - 8, 7);
    ctx.strokeStyle = pal.brassLine;
    ctx.lineWidth = 1.1;
    ctx.stroke();
  }

  const rx = MARGIN_X + (hasPort ? portW + 18 : 0);
  const rw = CONTENT_W - (hasPort ? portW + 18 : 0);

  // Заголовок-имя персонажа (готическая капитель Cormorant SC)
  // Отступ справа 66px оставляет угловой орнамент рамки DoomBC абсолютно чистым
  const sealRightX = pal.isPrint ? (rx + rw) : (rx + rw - 66);
  ctx.fillStyle = pal.ink;
  ctx.font = `700 38px ${F_SC}`;
  ctx.textAlign = "left";
  ctx.fillText(fitSingleLine(ctx, charName, sealRightX - rx - 175), rx, topY + 34);

  // Справа — печать фракции/системы
  ctx.fillStyle = pal.statBarBg;
  ctx.font = `700 11.5px ${F_COND}`;
  ctx.textAlign = "right";
  ctx.fillText(fitSingleLine(ctx, pal.seal, 165), sealRightX, topY + 21);
  ctx.fillStyle = pal.inkMuted;
  ctx.font = `italic 12px ${F_SERIF}`;
  ctx.fillText("Лист Персонажа", sealRightX, topY + 35);
  ctx.textAlign = "left";

  // Бордовая разделительная линия с центральным ромбом
  const divY = topY + 44;
  ctx.strokeStyle = pal.crimsonRule;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(rx, divY);
  ctx.lineTo(rx + rw, divY);
  ctx.stroke();
  const mx = rx + rw / 2;
  ctx.fillStyle = pal.statBarBg;
  ctx.beginPath();
  ctx.moveTo(mx, divY - 4);
  ctx.lineTo(mx + 5, divY);
  ctx.lineTo(mx, divY + 4);
  ctx.lineTo(mx - 5, divY);
  ctx.closePath();
  ctx.fill();

  // Паспортная сетка 3 × 2 разлинованных полей
  const colGap = 16;
  const colW = (rw - colGap * 2) / 3;
  const r1y = topY + 56;
  const r2y = topY + 102;
  const alignStr = [alignLabel, patronLabel || virtueLabel].filter(Boolean).join(" · ");

  drawRuledField(ctx, rx, r1y, colW, "Раса / Происхождение", `${raceLabel}${subraceStr ? ` (${subraceStr})` : ""}`, pal);
  drawRuledField(ctx, rx + colW + colGap, r1y, colW, "Архетип", archetypeStr, pal);
  drawRuledField(ctx, rx + (colW + colGap) * 2, r1y, colW, "Мировоззрение", alignStr, pal);

  drawRuledField(ctx, rx, r2y, colW, "Элитные архетипы", elites.length ? elites.join(", ") : "—", pal);
  drawRuledField(ctx, rx + colW + colGap, r2y, colW, "Родной мир", homeworld, pal);
  drawRuledField(ctx, rx + (colW + colGap) * 2, r2y, colW, "Опыт (XP): своб. / всего", `${xpCur} своб.  (${xpSpent} / ${xpTotal})`, pal);

  pg.setY(Math.max(topY + portH, r2y + 42) + 12);
}

/** 2. Фирменный статблок DoomBC (бордовая лента + оливковая полоса + стрелки + щитки Бн). */
export function drawStatProfile(pg, pal, actor, charMetrics) {
  const sys = actor?.system || {};
  const abs = sys.absorption || {};
  const tbDefault = Number.isFinite(Number(abs.toughnessBonus)) ? Number(abs.toughnessBonus) : (charMetrics.t?.bonus || 0);
  const tNat = Math.floor((charMetrics.t?.total || 0) / 10);
  const tUn = charMetrics.t?.unnatural || 0;
  const sizeVal = Number(sys.sizeTotal ?? sys.size) || 0;
  const initVal = Number(sys.initiative) || 0;

  pg.ensureSpace(142);
  const ctx = pg.getCtx();
  const topY = pg.getY();
  const x0 = MARGIN_X;
  const w = CONTENT_W;
  const headH = 30;
  const oliveH = 26;
  const cellH = 74;
  const totalH = headH + oliveH + cellH;

  // Внешняя подложка таблицы характеристик
  drawChamferPanel(ctx, x0, topY, w, totalH, pal, { cut: 7, fill: pal.vellumFill, inner: false });

  // Бордовая лента заголовка
  const rightMeta = `Размер ${sizeVal}  ·  Инициатива ${initVal}  ·  T.b ${tbDefault}${tUn > 0 ? ` (${tNat}+${tUn})` : ""}`;
  drawRibbonHeader(ctx, x0, topY, w, headH, "Профиль Характеристик", rightMeta, pal);

  // Оливковая полоса аббревиатур `#8c804c`
  const oliveY = topY + headH;
  const valY = oliveY + oliveH;
  ctx.fillStyle = pal.oliveBarBg;
  ctx.fillRect(x0 + 1, oliveY, w - 2, oliveH);
  ctx.strokeStyle = pal.line;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(x0, oliveY); ctx.lineTo(x0 + w, oliveY);
  ctx.moveTo(x0, valY); ctx.lineTo(x0 + w, valY);
  ctx.stroke();

  const entries = Object.entries(CHARACTERISTICS);
  const colW = w / entries.length;
  const arrowBot = valY + 46;

  // Вертикальные разделители с каноничными стрелками DoomBC вниз
  ctx.strokeStyle = pal.line;
  ctx.fillStyle = pal.line;
  ctx.lineWidth = 1.2;
  for (let i = 1; i < entries.length; i++) {
    const vx = Math.round(x0 + i * colW) + 0.5;
    ctx.beginPath();
    ctx.moveTo(vx, oliveY);
    ctx.lineTo(vx, arrowBot);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(vx - 3.5, arrowBot - 4.5);
    ctx.lineTo(vx + 3.5, arrowBot - 4.5);
    ctx.lineTo(vx, arrowBot + 2);
    ctx.closePath();
    ctx.fill();
  }

  entries.forEach(([key, def], idx) => {
    const m = charMetrics[key];
    const lx = x0 + idx * colW;
    const cx = lx + colW / 2;

    // Аббревиатура
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = pal.oliveBarText;
    ctx.font = `700 15.5px ${F_SC}`;
    ctx.fillText(def.abbr, cx, oliveY + oliveH / 2 + 1);

    // Крупное число характеристики + красный Unnatural-индекс
    ctx.textBaseline = "alphabetic";
    const totStr = String(m.total).padStart(2, "0");
    ctx.font = `700 31px ${F_NUM}`;
    const numW = ctx.measureText(totStr).width;
    const shiftX = m.unnatural > 0 ? 5 : 0;
    ctx.fillStyle = pal.ink;
    ctx.fillText(totStr, cx + shiftX, valY + 37);

    if (m.unnatural > 0) {
      ctx.fillStyle = pal.redAccent;
      ctx.font = `700 14.5px ${F_COND}`;
      ctx.textAlign = "right";
      ctx.fillText(String(m.unnatural), cx + shiftX - numW / 2 - 2, valY + 21);
      ctx.textAlign = "center";
    }

    // Нижняя строка ячейки: база+улучшения слева, щиток Бонуса справа
    const subY = valY + cellH - 19;
    ctx.strokeStyle = pal.lineSoft;
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(lx + 6, subY - 3);
    ctx.lineTo(lx + colW - 6, subY - 3);
    ctx.stroke();

    ctx.fillStyle = pal.inkMuted;
    ctx.font = `400 10.5px ${F_COND}`;
    ctx.textAlign = "left";
    ctx.fillText(`${m.base}+${m.adv}`, lx + 8, valY + cellH - 7);

    // Щиток бонуса характеристики
    const bw = 34, bh = 16, bx = lx + colW - bw - 7, by = valY + cellH - bh - 3;
    ctx.fillStyle = m.unnatural > 0 ? pal.statBarBg : pal.oliveSoft;
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = m.unnatural > 0 ? pal.statBarBg : pal.lineSoft;
    ctx.lineWidth = 0.8;
    ctx.strokeRect(bx, by, bw, bh);
    ctx.fillStyle = m.unnatural > 0 ? pal.statBarText : pal.ink;
    ctx.font = `700 11.5px ${F_COND}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(`Бн ${m.bonus}`, bx + bw / 2, by + bh / 2 + 0.5);
    ctx.textBaseline = "alphabetic";
  });

  ctx.textAlign = "left";
  pg.setY(topY + totalH + 12);
}

/** 3. Боевой центр: Слева — Анатомическая схема брони с выносками; Справа — Виталы и Движение. */
export function drawCombatCore(pg, pal, art, actor, items, charMetrics) {
  const sys = actor?.system || {};
  const abs = sys.absorption || {};
  const armorOnly = abs.armorOnly || sys.armor || {};
  const tbDefault = Number.isFinite(Number(abs.toughnessBonus)) ? Number(abs.toughnessBonus) : (charMetrics.t?.bonus || 0);

  const blockH = 286;
  pg.ensureSpace(blockH + 14);
  const ctx = pg.getCtx();
  const topY = pg.getY();
  const gap = 16;
  const leftW = 556;
  const rightW = CONTENT_W - leftW - gap;
  const lx = MARGIN_X;
  const rx = lx + leftW + gap;

  // ── ЛЕВАЯ ПАНЕЛЬ: АНАТОМИЧЕСКАЯ СХЕМА БРОНИ И ПОГЛОЩЕНИЯ ──────────────────
  drawChamferPanel(ctx, lx, topY, leftW, blockH, pal, { cut: 9, fill: pal.vellumFill });
  drawRibbonHeader(ctx, lx + 1, topY + 1, leftW - 2, 27, "Броня и Поглощение", `Бонус Стойкости T.b ${tbDefault}`, pal);

  const diagTop = topY + 34;
  const diagH = 204;
  const boxW = 158;
  const boxH = 52;
  const leftColX = lx + 12;
  const rightColX = lx + leftW - 12 - boxW;
  const silCenterX = lx + leftW / 2;

  // Анатомический силуэт по центру
  let silRect = { x: silCenterX - 70, y: diagTop + 6, w: 140, h: diagH - 12 };
  if (art.bodyDiagram) {
    const maxW = leftW - boxW * 2 - 48;
    const maxH = diagH - 8;
    const sc = Math.min(maxW / art.bodyDiagram.width, maxH / art.bodyDiagram.height);
    const dw = art.bodyDiagram.width * sc;
    const dh = art.bodyDiagram.height * sc;
    silRect = { x: silCenterX - dw / 2, y: diagTop + (diagH - dh) / 2, w: dw, h: dh };
    ctx.drawImage(art.bodyDiagram, silRect.x, silRect.y, silRect.w, silRect.h);
  }

  // 6 карточек зон с линиями-выносками прямо к частям тела
  const zoneLayout = [
    { key: "head",     side: "L", row: 0, ax: 0.50, ay: 0.10 },
    { key: "rightArm", side: "L", row: 1, ax: 0.22, ay: 0.38 },
    { key: "rightLeg", side: "L", row: 2, ax: 0.39, ay: 0.78 },
    { key: "body",     side: "R", row: 0, ax: 0.52, ay: 0.34 },
    { key: "leftArm",  side: "R", row: 1, ax: 0.78, ay: 0.38 },
    { key: "leftLeg",  side: "R", row: 2, ax: 0.61, ay: 0.78 }
  ];
  const zoneMetaByKey = Object.fromEntries(HIT_ZONES.map(z => [z.key, z]));

  for (const zl of zoneLayout) {
    const z = zoneMetaByKey[zl.key];
    const ap = Number(armorOnly[z.key] ?? sys.armor?.[z.key]) || 0;
    const tb = Number(abs.tbByZone?.[z.key] ?? tbDefault) || 0;
    const soak = Number.isFinite(Number(abs[z.key])) ? Number(abs[z.key]) : (ap + tb);

    const bx = zl.side === "L" ? leftColX : rightColX;
    const by = diagTop + 10 + zl.row * 64;

    // Выносная линия к силуэту
    const targetX = silRect.x + silRect.w * zl.ax;
    const targetY = silRect.y + silRect.h * zl.ay;
    const startX = zl.side === "L" ? bx + boxW : bx;
    const startY = by + boxH / 2;
    ctx.strokeStyle = pal.brassSoft;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.lineTo(targetX, targetY);
    ctx.stroke();
    ctx.fillStyle = pal.statBarBg;
    ctx.beginPath();
    ctx.arc(targetX, targetY, 2.7, 0, Math.PI * 2);
    ctx.fill();

    // Карточка зоны попадания
    drawChamferPanel(ctx, bx, by, boxW, boxH, pal, { cut: 5, fill: pal.vellumStrong, inner: false });
    ctx.fillStyle = pal.oliveSoft;
    ctx.fillRect(bx + 1, by + 1, boxW - 2, 18);
    ctx.strokeStyle = pal.lineSoft;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(bx + 1, by + 19); ctx.lineTo(bx + boxW - 1, by + 19);
    ctx.moveTo(bx + boxW / 2, by + 19); ctx.lineTo(bx + boxW / 2, by + boxH - 1);
    ctx.stroke();

    ctx.fillStyle = pal.ink;
    ctx.font = `700 11px ${F_COND}`;
    ctx.textAlign = "left";
    ctx.fillText(z.short, bx + 7, by + 13.5);
    ctx.fillStyle = pal.inkMuted;
    ctx.textAlign = "right";
    ctx.fillText(z.roll, bx + boxW - 7, by + 13.5);

    // Значения AP и Поглощения
    ctx.textAlign = "center";
    ctx.fillStyle = pal.inkMuted;
    ctx.font = `700 9.5px ${F_COND}`;
    ctx.fillText("БРОНЯ AP", bx + boxW * 0.25, by + 30);
    ctx.fillText("ПОГЛОЩ.", bx + boxW * 0.75, by + 30);

    ctx.fillStyle = pal.ink;
    ctx.font = `700 18px ${F_NUM}`;
    ctx.fillText(String(ap), bx + boxW * 0.25, by + 47);
    ctx.fillStyle = pal.redAccent;
    ctx.fillText(String(soak), bx + boxW * 0.75, by + 47);
    ctx.textAlign = "left";
  }

  // Нижняя строка надетой брони и силовых полей
  const wornArmors = items.filter(i => i.type === "armor" && i.system?.equipped);
  const forcefields = items.filter(i => i.type === "forcefield");
  const modFields = Array.isArray(abs.modForceFields) ? abs.modForceFields : [];
  const ffParts = [
    ...forcefields.map(f => {
      const fs = f.system || {};
      const rating = Number(fs.currentRating || fs.ratingMax) || 0;
      const ov = Number(fs.overloadThreshold) || 0;
      const st = fs.status === "active" ? "акт." : (fs.equipped ? "над." : "выкл.");
      return `${f.name} (${rating}${ov ? `/П:${ov}` : ""}, ${st})`;
    }),
    ...equippedArmorShieldLabels(items),
    ...modFields.map(mf => `${mf.name || "Поле"} (${Number(mf.rating) || 0})`)
  ];
  const armorLine = wornArmors.length
    ? wornArmors.map(a => `${a.name} (${ITEM_QUALITY[a.system?.quality]?.abbr || "Comm.Q"})`).join(", ")
    : "Без брони";
  const footY = topY + blockH - 42;
  ctx.strokeStyle = pal.lineSoft;
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(lx + 12, footY); ctx.lineTo(lx + leftW - 12, footY);
  ctx.stroke();

  ctx.fillStyle = pal.ink;
  ctx.font = `700 12px ${F_COND}`;
  ctx.fillText("БРОНЯ:", lx + 12, footY + 16);
  ctx.fillStyle = pal.inkSoft;
  ctx.font = `400 12.5px ${F_SERIF}`;
  ctx.fillText(fitSingleLine(ctx, armorLine, leftW - 76), lx + 62, footY + 16);

  ctx.fillStyle = pal.ink;
  ctx.font = `700 12px ${F_COND}`;
  ctx.fillText("ПОЛЯ:", lx + 12, footY + 33);
  ctx.fillStyle = ffParts.length ? pal.statBarBg : pal.inkMuted;
  ctx.font = `${ffParts.length ? 700 : 400} 12px ${F_SERIF}`;
  ctx.fillText(fitSingleLine(ctx, ffParts.length ? ffParts.join(" · ") : "Нет активных силовых полей", leftW - 76), lx + 62, footY + 33);

  // ── ПРАВАЯ ПАНЕЛЬ: БОЕВЫЕ ПОКАЗАТЕЛИ, РЕСУРСЫ И ДВИЖЕНИЕ ───────────────────
  drawChamferPanel(ctx, rx, topY, rightW, blockH, pal, { cut: 9, fill: pal.vellumFill });
  drawRibbonHeader(ctx, rx + 1, topY + 1, rightW - 2, 27, "Боевые Показатели", "Ресурсы и Скорость", pal);

  const wnd = sys.wounds || {}, fat = sys.fatigue || {}, fate = sys.fate || {};
  const fTerm = fateTerm(sys);
  const dm = sys.deadMight || {}, cor = sys.corruption || {}, ins = sys.insanity || {};
  const mov = sys.movement || {};

  const pad = 12;
  const gGap = 10;
  const tileW = (rightW - pad * 2 - gGap) / 2;
  const tileH = 82;
  const t1y = topY + 36;
  const t2y = t1y + tileH + gGap;

  // Карточка 1: Раны
  const wCur = Number(wnd.value) || 0, wMax = Math.max(1, Number(wnd.max) || 0), wCrit = Number(wnd.critical) || 0;
  drawChamferPanel(ctx, rx + pad, t1y, tileW, tileH, pal, { cut: 6, fill: pal.vellumStrong, inner: false });
  ctx.fillStyle = pal.inkMuted; ctx.font = `700 11px ${F_COND}`;
  ctx.fillText("РАНЫ (WOUNDS)", rx + pad + 10, t1y + 17);
  if (wCrit > 0) {
    ctx.fillStyle = pal.redAccent; ctx.textAlign = "right";
    ctx.fillText(`КРИТ ${wCrit}`, rx + pad + tileW - 10, t1y + 17);
    ctx.textAlign = "left";
  }
  ctx.fillStyle = pal.ink; ctx.font = `700 28px ${F_NUM}`;
  ctx.fillText(`${wCur} / ${Number(wnd.max) || 0}`, rx + pad + 10, t1y + 49);
  // Полоса здоровья
  const barX = rx + pad + 10, barY = t1y + 60, barW = tileW - 20, barH = 10;
  ctx.fillStyle = pal.pipEmpty; ctx.fillRect(barX, barY, barW, barH);
  const wPct = Math.max(0, Math.min(1, wCur / wMax));
  ctx.fillStyle = wPct <= 0.35 ? pal.redAccent : pal.statBarBg;
  ctx.fillRect(barX, barY, Math.round(barW * wPct), barH);
  ctx.strokeStyle = pal.line; ctx.lineWidth = 0.9; ctx.strokeRect(barX, barY, barW, barH);

  // Карточка 2: Усталость
  const fCur = Number(fat.value) || 0, fMax = Math.max(0, Number(fat.max) || 0);
  const fTileX = rx + pad + tileW + gGap;
  drawChamferPanel(ctx, fTileX, t1y, tileW, tileH, pal, { cut: 6, fill: pal.vellumStrong, inner: false });
  ctx.fillStyle = pal.inkMuted; ctx.font = `700 11px ${F_COND}`;
  ctx.fillText("УСТАЛОСТЬ (FATIGUE)", fTileX + 10, t1y + 17);
  ctx.fillStyle = fCur > 0 ? pal.redAccent : pal.ink; ctx.font = `700 28px ${F_NUM}`;
  ctx.fillText(`${fCur} / ${fMax}`, fTileX + 10, t1y + 49);
  const pipCount = Math.min(10, Math.max(4, fMax || 6));
  const pipW = Math.min(16, (tileW - 20 - (pipCount - 1) * 4) / pipCount);
  for (let i = 0; i < pipCount; i++) {
    const px = fTileX + 10 + i * (pipW + 4);
    ctx.fillStyle = i < fCur ? pal.redAccent : pal.pipEmpty;
    ctx.fillRect(px, t1y + 60, pipW, 10);
    ctx.strokeStyle = pal.line; ctx.lineWidth = 0.8; ctx.strokeRect(px, t1y + 60, pipW, 10);
  }

  // Карточка 3: Судьба / Бесчестие / Боль (+ доп. пулы)
  const ftVal = Number(fate.value) || 0;
  const ftMaxRaw = Number(fate.max) || 0;
  const ftMax = (ftMaxRaw <= 0 && ftVal > 0) ? ftVal : ftMaxRaw;
  const ftBurn = Number(fate.burned) || 0;
  drawChamferPanel(ctx, rx + pad, t2y, tileW, tileH, pal, { cut: 6, fill: pal.vellumStrong, inner: false });
  ctx.fillStyle = pal.inkMuted; ctx.font = `700 11px ${F_COND}`;
  ctx.fillText(fitSingleLine(ctx, String(fTerm.plural || "Очки Судьбы").toUpperCase(), tileW - 20), rx + pad + 10, t2y + 17);
  ctx.fillStyle = pal.ink; ctx.font = `700 26px ${F_NUM}`;
  ctx.fillText(`${ftVal} / ${ftMax}`, rx + pad + 10, t2y + 47);
  // Ромбики судьбы справа
  const tokenCnt = Math.min(6, Math.max(ftMax, ftVal));
  for (let i = 0; i < tokenCnt; i++) {
    const tx = rx + pad + tileW - 14 - i * 14, ty = t2y + 39;
    ctx.beginPath();
    ctx.moveTo(tx, ty - 5); ctx.lineTo(tx + 5, ty); ctx.lineTo(tx, ty + 5); ctx.lineTo(tx - 5, ty); ctx.closePath();
    ctx.fillStyle = i < ftVal ? pal.statBarBg : pal.pipEmpty;
    ctx.fill();
    ctx.strokeStyle = pal.line; ctx.lineWidth = 0.9; ctx.stroke();
  }
  const extraPools = [];
  if (ftBurn > 0) extraPools.push(`Сожж.: ${ftBurn}`);
  if (Number(dm.max) > 0) extraPools.push(`Мёртв.Мог: ${Number(dm.value) || 0}/${dm.max}`);
  if (Number(sys.faithPoints?.max) > 0) extraPools.push(`Вера: ${Number(sys.faithPoints.value) || 0}/${sys.faithPoints.max}`);
  if (sys.isPsyker) extraPools.push(`Пси PR ${Number(sys.psyker?.rating) || 0}`);
  ctx.fillStyle = extraPools.length ? pal.statBarBg : pal.inkMuted;
  ctx.font = `700 11px ${F_COND}`;
  ctx.fillText(fitSingleLine(ctx, extraPools.length ? extraPools.join(" · ") : "Трата — переброс / +10 / выживание", tileW - 20), rx + pad + 10, t2y + 70);

  // Карточка 4: Порча и Безумие
  const corVal = Number(cor.value) || 0, insVal = Number(ins.value) || 0;
  drawChamferPanel(ctx, fTileX, t2y, tileW, tileH, pal, { cut: 6, fill: pal.vellumStrong, inner: false });
  ctx.strokeStyle = pal.lineSoft; ctx.lineWidth = 0.8;
  ctx.beginPath(); ctx.moveTo(fTileX + tileW / 2, t2y + 8); ctx.lineTo(fTileX + tileW / 2, t2y + tileH - 8); ctx.stroke();
  ctx.textAlign = "center";
  ctx.fillStyle = pal.inkMuted; ctx.font = `700 10.5px ${F_COND}`;
  ctx.fillText("ПОРЧА", fTileX + tileW * 0.25, t2y + 18);
  ctx.fillText("БЕЗУМИЕ", fTileX + tileW * 0.75, t2y + 18);
  ctx.fillStyle = corVal >= 30 ? pal.redAccent : pal.ink; ctx.font = `700 25px ${F_NUM}`;
  ctx.fillText(String(corVal), fTileX + tileW * 0.25, t2y + 49);
  ctx.fillStyle = insVal >= 30 ? pal.redAccent : pal.ink;
  ctx.fillText(String(insVal), fTileX + tileW * 0.75, t2y + 49);
  ctx.fillStyle = pal.inkMuted; ctx.font = `700 11px ${F_COND}`;
  ctx.fillText(`Cor.b ${Math.floor(corVal / 10)}`, fTileX + tileW * 0.25, t2y + 70);
  ctx.fillText(`Ins.b ${Math.floor(insVal / 10)}`, fTileX + tileW * 0.75, t2y + 70);
  ctx.textAlign = "left";

  // Нижняя полоса Движения (4 или 5 ячеек, если есть Полёт)
  const movY = t2y + tileH + 12;
  const movH = topY + blockH - movY - 12;
  const movCells = [
    ["ПОЛУДВ.", `${Number(mov.halfMove) || 0} м`],
    ["ПОЛНОЕ",  `${Number(mov.move) || 0} м`],
    ["НАТИСК",  `${Number(mov.charge) || 0} м`],
    ["БЕГ",     `${Number(mov.run) || 0} м`]
  ];
  if (Number(mov.flyer?.spd) > 0) movCells.push(["ПОЛЁТ", `${mov.flyer.spd} м`]);

  drawChamferPanel(ctx, rx + pad, movY, rightW - pad * 2, movH, pal, { cut: 6, fill: pal.vellumStrong, inner: false });
  const mw = (rightW - pad * 2) / movCells.length;
  ctx.fillStyle = pal.oliveSoft;
  ctx.fillRect(rx + pad + 1, movY + 1, rightW - pad * 2 - 2, 18);
  ctx.strokeStyle = pal.lineSoft; ctx.lineWidth = 0.8;
  ctx.beginPath(); ctx.moveTo(rx + pad + 1, movY + 19); ctx.lineTo(rx + rightW - pad - 1, movY + 19); ctx.stroke();

  movCells.forEach(([lbl, val], i) => {
    const cx = rx + pad + i * mw + mw / 2;
    if (i > 0) {
      ctx.strokeStyle = pal.lineSoft; ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.moveTo(rx + pad + i * mw, movY + 2); ctx.lineTo(rx + pad + i * mw, movY + movH - 2); ctx.stroke();
    }
    ctx.textAlign = "center";
    ctx.fillStyle = pal.inkMuted; ctx.font = `700 10px ${F_COND}`;
    ctx.fillText(lbl, cx, movY + 13.5);
    ctx.fillStyle = pal.ink; ctx.font = `700 18px ${F_NUM}`;
    ctx.fillText(val, cx, movY + movH - 10);
  });
  ctx.textAlign = "left";

  pg.setY(topY + blockH + 12);
}

/** Группирует полностью идентичные копии оружия (например, парные мизерикорды → ×2), сохраняя уникальные экземпляры. */
export function groupWeaponsForSheet(items) {
  const raw = items.filter(i => i.type === "weapon");
  const out = [];
  const bySig = new Map();
  for (const w of raw) {
    const ws = w.system || {};
    const cls = WEAPON_CLASSES[ws.weaponClass] || ws.weaponClass || "—";
    const rng = ws.weaponClass === "melee"
      ? (ws.reach ? `Д ${ws.reach}` : "ББ")
      : (Number(ws.range) > 0 ? `${ws.range} м` : "—");
    const dmgType = DMG_ABBR[ws.damageType] || DAMAGE_TYPES[ws.damageType]?.[0] || "";
    const dmg = `${ws.damage || "—"}${dmgType ? ` ${dmgType}` : ""}`;
    const pen = String(Number(ws.penetration) || 0);
    const clip = Number(ws.magazineMax) > 0 ? `${Number(ws.magazineCur) || 0}/${Number(ws.magazineMax)}` : "—";
    const qual = ITEM_QUALITY[ws.quality]?.abbr || "Comm.Q";
    const rof = fmtRof(ws);
    const propsArr = Array.isArray(ws.weaponProps) ? ws.weaponProps.map(fmtWeaponProp).filter(Boolean) : [];
    if (ws.special) propsArr.push(sanitizeCardText(ws.special, 160));
    const propsText = propsArr.join(", ");
    const sig = `${w.name}|${!!ws.equipped}|${cls}|${rng}|${rof}|${dmg}|${pen}|${clip}|${qual}|${propsText}`;
    if (bySig.has(sig)) {
      bySig.get(sig).qty += 1;
    } else {
      const entry = { name: w.name, equipped: !!ws.equipped, cls, rng, rof, dmg, pen, clip, qual, propsText, qty: 1 };
      bySig.set(sig, entry);
      out.push(entry);
    }
  }
  return out;
}

/** 4. Компактные 2-колоночные карточки вооружения WH40K (полная строка свойств без «стены текста»). */
export function drawWeaponsCards(pg, pal, items) {
  const weapons = groupWeaponsForSheet(items);
  const totalCount = weapons.reduce((a, w) => a + w.qty, 0);

  pg.ensureSpace(124);
  const ctx = pg.getCtx();
  drawRibbonHeader(ctx, MARGIN_X, pg.getY(), CONTENT_W, 28, "Вооружение", `Позиций: ${totalCount}`, pal);
  pg.setY(pg.getY() + 34);

  if (!weapons.length) {
    pg.drawMuted("Оружие не добавлено.");
    return;
  }

  const singleWide = weapons.length === 1;
  const gap = 14;
  const cardW = singleWide ? CONTENT_W : Math.floor((CONTENT_W - gap) / 2);

  for (let i = 0; i < weapons.length; i += (singleWide ? 1 : 2)) {
    const pair = singleWide ? [weapons[i]] : [weapons[i], weapons[i + 1]].filter(Boolean);
    const c = pg.getCtx();
    c.font = `400 12.5px ${F_SERIF}`;
    const propWrapped = pair.map(w => w.propsText
      ? wrapTextLines(c, `Свойства: ${w.propsText}`, cardW - 20, singleWide ? 2 : 3)
      : ["Свойства: стандартные"]);
    const maxPropLines = Math.max(...propWrapped.map(ls => ls.length));
    const cardH = 26 + 38 + 10 + maxPropLines * 16 + 6;

    pg.ensureSpace(cardH + 10);
    const gc = pg.getCtx();
    const rowY = pg.getY();

    pair.forEach((w, pi) => {
      const x = MARGIN_X + pi * (cardW + gap);
      drawChamferPanel(gc, x, rowY, cardW, cardH, pal, { cut: 7, fill: pal.vellumFill, inner: false });

      // Шапка карточки оружия
      gc.fillStyle = pal.oliveSoft;
      gc.fillRect(x + 1, rowY + 1, cardW - 2, 25);
      gc.strokeStyle = pal.line;
      gc.lineWidth = 1;
      gc.beginPath(); gc.moveTo(x + 1, rowY + 26); gc.lineTo(x + cardW - 1, rowY + 26); gc.stroke();

      const badge = `${w.cls} · ${w.qual}`;
      const titleStr = `${w.name}${w.qty > 1 ? ` ×${w.qty}` : ""}${w.equipped ? " ★" : ""}`;
      gc.fillStyle = pal.ink;
      gc.font = `700 14.5px ${F_DISP}`;
      gc.textAlign = "left";
      gc.fillText(fitSingleLine(gc, titleStr, cardW - 165), x + 10, rowY + 18);

      gc.fillStyle = pal.inkMuted;
      gc.font = `700 11.5px ${F_COND}`;
      gc.textAlign = "right";
      gc.fillText(fitSingleLine(gc, badge, 150), x + cardW - 10, rowY + 17.5);

      // 5-ячеечная полоса боевых параметров
      const statY = rowY + 26;
      const statH = 38;
      const stats = [
        ["ДАЛЬН.", w.rng, false],
        ["СКОР.",  w.rof, false],
        ["УРОН",   w.dmg, true],
        ["ПРОБ.",  w.pen, false],
        ["МАГ.",   w.clip, false]
      ];
      const sw = cardW / stats.length;
      gc.strokeStyle = pal.lineSoft;
      gc.lineWidth = 0.8;
      gc.beginPath(); gc.moveTo(x + 1, statY + statH); gc.lineTo(x + cardW - 1, statY + statH); gc.stroke();

      stats.forEach(([lbl, val, isDmg], si) => {
        const sx = x + si * sw;
        if (si > 0) {
          gc.beginPath(); gc.moveTo(sx, statY + 2); gc.lineTo(sx, statY + statH - 2); gc.stroke();
        }
        gc.textAlign = "center";
        gc.fillStyle = pal.inkMuted;
        gc.font = `700 9.5px ${F_COND}`;
        gc.fillText(lbl, sx + sw / 2, statY + 12);
        gc.fillStyle = isDmg ? pal.redAccent : pal.ink;
        gc.font = `700 14.5px ${F_NUM}`;
        gc.fillText(fitSingleLine(gc, val, sw - 8), sx + sw / 2, statY + 31);
      });

      // Полноширинная строка свойств
      gc.textAlign = "left";
      const lines = propWrapped[pi];
      lines.forEach((ln, li) => {
        gc.fillStyle = pal.inkSoft;
        gc.font = `400 12.5px ${F_SERIF}`;
        gc.fillText(ln, x + 10, statY + statH + 17 + li * 16);
      });
    });

    pg.setY(rowY + cardH + 10);
  }
}

/** 5. Настольный 2-колоночный реестр Навыков с ромбами мастерства и рамкой Предела теста. */
export function drawSkillsLedger(pg, pal, sys, charMetrics) {
  const skillRows = [];
  for (const [k, def] of Object.entries(SKILLS_DEF)) {
    const sk = sys.skills?.[k];
    if (!sk || !sk.rank || sk.rank === "untrained") continue;
    const ch = charMetrics[def.char] || { total: 0, unnatural: 0 };
    const rBon = SKILL_RANKS[sk.rank]?.bonus ?? 0;
    const rawTot = Number(sk.total);
    const target = (Number.isFinite(rawTot) && rawTot > 0) ? rawTot : (ch.total + rBon);
    skillRows.push({
      label: def.label,
      abbr: CHARACTERISTICS[def.char]?.abbr || def.char,
      rank: sk.rank,
      target,
      unDos: Math.floor((ch.unnatural || 0) / 2)
    });
  }
  for (const [gk, def] of Object.entries(GROUP_SKILLS_DEF)) {
    for (const entry of (Array.isArray(sys.groupSkills?.[gk]) ? sys.groupSkills[gk] : [])) {
      if (!entry) continue;
      const rank = entry.rank || "knows";
      const chKey = entry.char || def.char;
      const ch = charMetrics[chKey] || { total: 0, unnatural: 0 };
      const rBon = SKILL_RANKS[rank]?.bonus ?? 0;
      const rawTot = Number(entry.total);
      const target = (Number.isFinite(rawTot) && rawTot > 0) ? rawTot : (ch.total + rBon);
      const spec = ruSpecialty(entry.name || entry.specialty || "");
      skillRows.push({
        label: spec ? `${def.label} (${spec})` : def.label,
        abbr: CHARACTERISTICS[chKey]?.abbr || chKey,
        rank,
        target,
        unDos: Math.floor((ch.unnatural || 0) / 2)
      });
    }
  }
  skillRows.sort((a, b) => a.label.localeCompare(b.label, "ru"));

  pg.ensureSpace(120);
  drawRibbonHeader(pg.getCtx(), MARGIN_X, pg.getY(), CONTENT_W, 28, "Навыки", `Изучено: ${skillRows.length} · Ромбы = +0/+10/+20/+30`, pal);
  pg.setY(pg.getY() + 34);

  if (!skillRows.length) {
    pg.drawMuted("Нет изученных навыков (базовые тесты выполняются со штрафом −20).");
    return;
  }

  const gap = 16;
  const colW = Math.floor((CONTENT_W - gap) / 2);
  const rowH = 24;
  const halfPairs = Math.ceil(skillRows.length / 2);
  let pairIdx = 0;

  while (pairIdx < halfPairs) {
    const availH = PAGE_H - MARGIN_B - pg.getY();
    const maxRowsHere = Math.floor((availH - 28) / rowH);
    if (maxRowsHere < 2) {
      pg.newPage(false);
      drawRibbonHeader(pg.getCtx(), MARGIN_X, pg.getY(), CONTENT_W, 26, "Навыки (продолжение)", `Изучено: ${skillRows.length}`, pal);
      pg.setY(pg.getY() + 32);
      continue;
    }
    const take = Math.min(halfPairs - pairIdx, maxRowsHere);
    const boxH = 22 + take * rowH + 4;
    const ctx = pg.getCtx();
    const boxY = pg.getY();

    // Рисуем 2 параллельные скошенные колонки-реестры
    for (let ci = 0; ci < 2; ci++) {
      const bx = MARGIN_X + ci * (colW + gap);
      drawChamferPanel(ctx, bx, boxY, colW, boxH, pal, { cut: 6, fill: pal.vellumFill, inner: false });

      // Мини-шапка колонки
      ctx.fillStyle = pal.oliveSoft;
      ctx.fillRect(bx + 1, boxY + 1, colW - 2, 20);
      ctx.strokeStyle = pal.lineSoft; ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.moveTo(bx + 1, boxY + 21); ctx.lineTo(bx + colW - 1, boxY + 21); ctx.stroke();
      ctx.fillStyle = pal.inkMuted; ctx.font = `700 10.5px ${F_COND}`;
      ctx.textAlign = "left"; ctx.fillText("НАВЫК", bx + 9, boxY + 14.5);
      ctx.textAlign = "center";
      ctx.fillText("ХАР", bx + colW - 144, boxY + 14.5);
      ctx.fillText("УРОВЕНЬ", bx + colW - 92, boxY + 14.5);
      ctx.fillText("ПРЕДЕЛ", bx + colW - 28, boxY + 14.5);
      ctx.textAlign = "left";
    }

    for (let r = 0; r < take; r++) {
      const globalRow = pairIdx + r;
      const ry = boxY + 22 + r * rowH;
      for (let ci = 0; ci < 2; ci++) {
        const sr = skillRows[globalRow * 2 + ci];
        if (!sr) continue;
        const bx = MARGIN_X + ci * (colW + gap);
        if (r % 2 === 1) {
          ctx.fillStyle = pal.rowTint;
          ctx.fillRect(bx + 2, ry, colW - 4, rowH);
        }
        ctx.fillStyle = pal.ink;
        ctx.font = `400 13.5px ${F_SERIF}`;
        ctx.textAlign = "left";
        ctx.fillText(fitSingleLine(ctx, sr.label, colW - 172), bx + 9, ry + 16.5);

        ctx.fillStyle = pal.inkMuted;
        ctx.font = `700 11.5px ${F_COND}`;
        ctx.textAlign = "center";
        ctx.fillText(sr.abbr, bx + colW - 144, ry + 16);

        drawMasteryPips(ctx, bx + colW - 115, ry + 12, sr.rank, pal);

        // Рамочка предела теста
        const tx = bx + colW - 50, tw = 44, th = 19, ty = ry + 2.5;
        ctx.fillStyle = pal.vellumStrong;
        ctx.fillRect(tx, ty, tw, th);
        ctx.strokeStyle = pal.lineSoft; ctx.lineWidth = 0.8;
        ctx.strokeRect(tx, ty, tw, th);

        const tStr = String(sr.target);
        ctx.fillStyle = pal.ink;
        ctx.font = `700 14px ${F_NUM}`;
        const cxNum = tx + tw / 2 - (sr.unDos > 0 ? 5 : 0);
        ctx.fillText(tStr, cxNum, ry + 16.5);
        if (sr.unDos > 0) {
          const nw = ctx.measureText(tStr).width;
          ctx.fillStyle = pal.redAccent;
          ctx.font = `700 10.5px ${F_COND}`;
          ctx.textAlign = "left";
          ctx.fillText(`+${sr.unDos}`, cxNum + nw / 2 + 1, ry + 11);
        }
        ctx.textAlign = "left";
      }
    }

    pg.setY(boxY + boxH + 10);
    pairIdx += take;
  }
}

/**
 * 6. Компактный настольный трекер «Состояния в бою, Криты и Боевые Заметки»
 * заполняет оставшееся свободное пространство внизу 1-й страницы (только если есть ≥190px).
 */
export function drawPage1TabletopFooter(pg, pal, actor) {
  if (pg.getPageCount() !== 1) return;
  const availH = PAGE_H - MARGIN_B - pg.getY();
  if (availH < 190) return;

  const ctx = pg.getCtx();
  const topY = pg.getY() + 4;
  const boxH = Math.min(260, availH - 8);
  const gap = 16;
  const leftW = 470;
  const rightW = CONTENT_W - leftW - gap;
  const lx = MARGIN_X;
  const rx = lx + leftW + gap;
  const conds = actor?.system?.conditions || {};

  // Левый блок: чекбоксы боевых состояний для настольной игры
  drawChamferPanel(ctx, lx, topY, leftW, boxH, pal, { cut: 8, fill: pal.vellumFill });
  drawRibbonHeader(ctx, lx + 1, topY + 1, leftW - 2, 26, "Состояния в Бою", "Отметки сессии", pal);

  const statusList = [
    ["Оглушён (Stunned)",       !!conds.stunned],
    ["Сбит с ног (Prone)",      !!conds.prone],
    ["Кровотечение (Bleeding)", !!conds.bleeding],
    ["Горит (On Fire)",         !!conds.onFire],
    ["Ослеплён (Blinded)",      !!conds.blinded],
    ["Подавлен (Pinned)",       !!conds.pinned],
    ["В захвате (Grappled)",    !!conds.grappled],
    ["Беспомощен (Helpless)",   !!conds.helpless],
    ["Утомлён (Fatigued)",      !!conds.fatigued],
    ["Отравлен (Poisoned)",     !!conds.poisoned]
  ];
  const colW = (leftW - 26) / 2;
  const rows = Math.ceil(statusList.length / 2);
  const rowStep = Math.min(34, Math.floor((boxH - 42) / rows));
  statusList.forEach(([label, active], idx) => {
    const ci = idx % 2;
    const ri = Math.floor(idx / 2);
    const sx = lx + 14 + ci * colW;
    const sy = topY + 38 + ri * rowStep;
    ctx.fillStyle = active ? pal.redAccent : pal.pipEmpty;
    ctx.fillRect(sx, sy, 13, 13);
    ctx.strokeStyle = pal.line;
    ctx.lineWidth = 1.1;
    ctx.strokeRect(sx, sy, 13, 13);
    if (active) {
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(sx + 2.5, sy + 6.5); ctx.lineTo(sx + 5.5, sy + 10); ctx.lineTo(sx + 10.5, sy + 3.5);
      ctx.stroke();
    }
    ctx.fillStyle = active ? pal.redAccent : pal.ink;
    ctx.font = `${active ? 700 : 400} 12.5px ${F_SERIF}`;
    ctx.fillText(fitSingleLine(ctx, label, colW - 24), sx + 20, sy + 11);
  });

  // Правый блок: разлинованный блок «Боевые заметки, патроны и критические травмы»
  drawChamferPanel(ctx, rx, topY, rightW, boxH, pal, { cut: 8, fill: pal.vellumFill });
  drawRibbonHeader(ctx, rx + 1, topY + 1, rightW - 2, 26, "Боевые Заметки и Травмы", "Для записей в бою", pal);

  const lineStartY = topY + 52;
  const lineStep = 28;
  ctx.strokeStyle = pal.lineSoft;
  ctx.lineWidth = 0.85;
  for (let ly = lineStartY; ly < topY + boxH - 12; ly += lineStep) {
    ctx.beginPath();
    ctx.moveTo(rx + 14, ly);
    ctx.lineTo(rx + rightW - 14, ly);
    ctx.stroke();
  }

  pg.setY(topY + boxH + 8);
}
