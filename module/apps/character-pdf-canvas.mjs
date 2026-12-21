// module/apps/character-pdf-canvas.mjs
// ═══════════════════════════════════════════════════════════════════════════
//  Многостраничный Canvas-рендерер листа персонажа DoomBC (A4 150 DPI):
//  • Страница 1: полноценный настольный лист WH40K (character-pdf-sheet-p1.mjs);
//  • Страницы 2+: аутентичная 2-колоночная книжная вёрстка DoomBC (таланты,
//    трейты, мутации/импланты, психосилы/техночудеса, снаряжение, химия) +
//    рваная пергаментная врезка «Личное дело, ресурсы и заметки».
// ═══════════════════════════════════════════════════════════════════════════

import { CHARACTERISTICS } from "../constants/characteristics.mjs";
import { DRUG_CATEGORIES } from "../constants/items.mjs";
import { BUILTIN_CURRENCIES, readActorWallet, resolveArchivedCurrencyMeta } from "../constants/trade-currencies.mjs";
import { PSY_NATURES, PSY_ACTIONS } from "../constants/psyker.mjs";
import { isPowerArmorForRig } from "../constants/rig.mjs";
import { actorItemsArray } from "../helpers/utils.mjs";
import { base64ToBytes, encodeJpegPagesToPdf } from "./pdf-writer.mjs";
import {
  F_SC, F_DISP, F_SERIF, F_COND, F_NUM,
  stripHtml, sanitizeCardText, charMetricsOf,
  fitSingleLine, wrapTextLines, drawChamferPanel, drawRibbonHeader,
  ensureDossierFonts, buildDossierPalette, loadDossierArtBundle
} from "./character-pdf-assets.mjs";
import {
  PAGE_W, PAGE_H, MARGIN_X, MARGIN_T, MARGIN_B, CONTENT_W
} from "./character-pdf-sheet-p1.mjs";
import { renderBcPage1, makeAnchorKey } from "./character-pdf-bc-p1.mjs";
import { renderBcPage2, renderBcPage3 } from "./character-pdf-bc-p23.mjs";
import {
  pdfTypeTitleOf,
  renderShipPdfContent,
  renderVehiclePdfContent,
  renderDaemonPdfContent
} from "./actor-pdf-sheets.mjs";

function createDoomBookPaginator(pal, art, charName, subtitle = "Лист Персонажа DoomBC") {
  const pages = [];
  const interactiveItems = [];
  const anchors = new Map();
  const backLinks = [];
  let ctx = null;
  let y = MARGIN_T;

  const paintPageBackground = (c, isFirst, suppressHeader = false, pageIdx = 0) => {
    c.fillStyle = pal.pageBg;
    c.fillRect(0, 0, PAGE_W, PAGE_H);
    if (art.pageBg && !pal.isPrint) {
      c.drawImage(art.pageBg, 0, 0, PAGE_W, PAGE_H);
    } else if (pal.isPrint) {
      c.strokeStyle = "#8a7e5c";
      c.lineWidth = 1.6;
      c.strokeRect(32, 32, PAGE_W - 64, PAGE_H - 64);
      c.strokeStyle = "rgba(99, 36, 35, 0.35)";
      c.lineWidth = 0.8;
      c.strokeRect(38, 38, PAGE_W - 76, PAGE_H - 76);
    }
    if (!isFirst && !suppressHeader) {
      c.fillStyle = pal.inkMuted;
      c.font = `italic 14px ${F_SERIF}`;
      c.textAlign = "center";
      c.fillText(fitSingleLine(c, `—  ${charName} · ${subtitle}  —`, CONTENT_W - 360), PAGE_W / 2 + 28, 64);
      c.textAlign = "left";
      c.strokeStyle = pal.lineSoft;
      c.lineWidth = 0.9;
      c.beginPath();
      c.moveTo(MARGIN_X + 70, 72);
      c.lineTo(PAGE_W - MARGIN_X - 70, 72);
      c.stroke();

      // Кликабельная пилюля «↩ К листу (стр. 1)» (в чистой зоне правее железного уголка)
      const bx = pal.isPrint ? (MARGIN_X + 4) : 158;
      const by = 45;
      const bw = 152;
      const bh = 24;
      c.save();
      c.fillStyle = pal.isPrint ? "#f3f1ea" : "rgba(94, 28, 27, 0.16)";
      c.fillRect(bx, by, bw, bh);
      c.strokeStyle = pal.isPrint ? "#6c5d47" : "rgba(124, 28, 29, 0.64)";
      c.lineWidth = 1.1;
      c.strokeRect(bx, by, bw, bh);
      c.fillStyle = pal.isPrint ? "#3a2f22" : "#74191b";
      c.font = `700 12.2px ${F_COND}`;
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText("↩ К ЛИСТУ (СТР. 1)", bx + bw / 2, by + bh / 2 + 0.5);
      c.restore();

      backLinks.push({
        pageIdx,
        x: bx, y: by, w: bw, h: bh,
        destPage: 0, destY: 830,
        title: "Вернуться к листу персонажа (Стр. 1)"
      });
    }
  };

  const newPage = (isFirst = false, { suppressHeader = false } = {}) => {
    const canvas = document.createElement("canvas");
    canvas.width = PAGE_W;
    canvas.height = PAGE_H;
    const c = canvas.getContext("2d");
    const pageIdx = pages.length;
    paintPageBackground(c, isFirst, suppressHeader, pageIdx);
    pages.push({ canvas, ctx: c, dividerTop: null, dividerBot: 0 });
    ctx = c;
    // На страницах 2+ начинаем на y=126 (для doombc), чтобы правая колонка 100% не касалась железного угла рамки!
    y = (isFirst || suppressHeader) ? MARGIN_T : (pal.isPrint ? (MARGIN_T + 14) : 126);
    return c;
  };

  const registerInteractive = (item) => {
    if (!item || !item.title) return;
    interactiveItems.push({
      pageIdx: Number.isInteger(item.pageIdx) ? item.pageIdx : Math.max(0, pages.length - 1),
      x: Number(item.x) || 0,
      y: Number(item.y) || 0,
      w: Math.max(8, Number(item.w) || 40),
      h: Math.max(8, Number(item.h) || 18),
      infoX: Number.isFinite(Number(item.infoX)) ? Number(item.infoX) : null,
      infoW: Math.max(12, Number(item.infoW) || 18),
      title: String(item.title),
      badge: String(item.badge || ""),
      meta: String(item.meta || ""),
      desc: String(item.desc || ""),
      anchorKey: item.anchorKey ? String(item.anchorKey) : null
    });
  };

  const registerAnchor = (anchorKey, pageIdx, yPx) => {
    if (!anchorKey || anchors.has(anchorKey)) return;
    anchors.set(String(anchorKey), {
      pageIdx: Number.isInteger(pageIdx) ? pageIdx : Math.max(0, pages.length - 1),
      yPx: Number(yPx) || 0
    });
  };

  const registerPageJump = ({ pageIdx, x, y: y0, w, h, destPage, destY = 825, title = "Перейти" }) => {
    backLinks.push({
      pageIdx: Number.isInteger(pageIdx) ? pageIdx : Math.max(0, pages.length - 1),
      x: Number(x) || 0,
      y: Number(y0) || 0,
      w: Math.max(20, Number(w) || 80),
      h: Math.max(16, Number(h) || 24),
      destPage: Number(destPage) || 0,
      destY: Number(destY) || 825,
      title: String(title || "Перейти")
    });
  };

  newPage(true);

  const curPage = () => pages[pages.length - 1];

  const ensureSpace = (neededH) => {
    if (y + neededH > PAGE_H - MARGIN_B) newPage(false);
    return ctx;
  };

  const drawMuted = (text) => {
    ensureSpace(26);
    ctx.fillStyle = pal.inkMuted;
    ctx.font = `italic 14px ${F_SERIF}`;
    ctx.fillText(text, MARGIN_X + 6, y + 16);
    y += 26;
  };

  /** Полноширинная рваная пергаментная врезка DoomBC для личного дела и заметок. */
  const drawCalloutBox = (title, bioFacts, noteLines) => {
    const padX = 46, padTop = 32, padBot = 30, titleH = title ? 36 : 0;
    const factCols = 2, factGap = 24, factW = Math.floor((CONTENT_W - padX * 2 - factGap) / factCols);
    const factRows = [];
    for (let i = 0; i < bioFacts.length; i += 2) factRows.push([bioFacts[i], bioFacts[i + 1] || null]);

    const factLineH = 22;
    const noteLineH = 20;
    const factsH = factRows.length ? (factRows.length * factLineH + (noteLines.length ? 14 : 0)) : 0;

    // Разбиваем заметки на чанки, если текст очень длинный
    let noteIdx = 0;
    let firstChunk = true;
    while (firstChunk || noteIdx < noteLines.length) {
      const topBlockH = firstChunk ? (titleH + factsH) : 0;
      const minNeed = padTop + topBlockH + (noteLines.length ? noteLineH * 2 : 0) + padBot;
      if (PAGE_H - MARGIN_B - y < minNeed) newPage(false);
      const availForNotes = Math.max(0, PAGE_H - MARGIN_B - y - padTop - topBlockH - padBot);
      const maxFit = noteLines.length ? Math.max(1, Math.floor(availForNotes / noteLineH)) : 0;
      const chunk = noteLines.slice(noteIdx, noteIdx + maxFit);
      const boxH = Math.max(114, padTop + topBlockH + chunk.length * noteLineH + padBot);
      const bx = MARGIN_X, by = y;

      if (art.calloutBg && !pal.isPrint) {
        ctx.drawImage(art.calloutBg, bx, by, CONTENT_W, boxH);
      } else {
        drawChamferPanel(ctx, bx, by, CONTENT_W, boxH, pal, { cut: 10, fill: pal.calloutFallbackBg, stroke: pal.calloutBorder });
      }

      let ty = by + padTop;
      if (firstChunk && title) {
        ctx.fillStyle = pal.ink;
        ctx.font = `700 22px ${F_SC}`;
        ctx.textAlign = "center";
        ctx.fillText(title.toUpperCase(), bx + CONTENT_W / 2, ty + 16);
        ctx.textAlign = "left";
        ctx.strokeStyle = pal.crimsonRule;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(bx + padX + 80, ty + 24);
        ctx.lineTo(bx + CONTENT_W - padX - 80, ty + 24);
        ctx.stroke();
        ty += titleH;
      }

      if (firstChunk && factRows.length) {
        for (const [fL, fR] of factRows) {
          for (let ci = 0; ci < 2; ci++) {
            const pair = ci === 0 ? fL : fR;
            if (!pair) continue;
            const fx = bx + padX + ci * (factW + factGap);
            ctx.font = `700 13px ${F_COND}`;
            ctx.fillStyle = pal.statBarBg;
            const kStr = `${String(pair[0]).toUpperCase()}: `;
            const kw = ctx.measureText(kStr).width;
            ctx.fillText(kStr, fx, ty + 14);
            ctx.font = `400 13.5px ${F_SERIF}`;
            ctx.fillStyle = pal.ink;
            ctx.fillText(fitSingleLine(ctx, String(pair[1]), Math.max(30, factW - kw)), fx + kw, ty + 14);
          }
          ty += factLineH;
        }
        if (chunk.length) {
          ctx.strokeStyle = pal.lineSoft;
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.moveTo(bx + padX, ty + 4);
          ctx.lineTo(bx + CONTENT_W - padX, ty + 4);
          ctx.stroke();
          ty += 14;
        }
      }

      for (const ln of chunk) {
        ctx.font = `400 13.5px ${F_SERIF}`;
        ctx.fillStyle = pal.inkSoft;
        ctx.fillText(ln, bx + padX, ty + 14);
        ty += noteLineH;
      }

      y = by + boxH + 10;
      noteIdx += chunk.length;
      firstChunk = false;
      if (noteIdx >= noteLines.length) break;
    }
  };

  const finalizePages = (jpegQuality = 0.80) => {
    pages.forEach((p, idx) => {
      const c = p.ctx;
      // Центральная книжная линейка между колонками на страницах 2+
      if (p.dividerTop !== null && p.dividerBot > p.dividerTop + 30) {
        c.strokeStyle = pal.lineSoft;
        c.lineWidth = 0.9;
        c.beginPath();
        c.moveTo(PAGE_W / 2, p.dividerTop);
        c.lineTo(PAGE_W / 2, p.dividerBot);
        c.stroke();
      }

      const numStr = String(idx + 1);
      if (!pal.isPrint) {
        const pw = 62, ph = 36, px = Math.round((PAGE_W - pw) / 2), py = PAGE_H - 72;
        c.fillStyle = pal.pageNumBg;
        c.fillRect(px, py, pw, ph);
        c.strokeStyle = "#1d1a16";
        c.lineWidth = 2;
        c.strokeRect(px, py, pw, ph);
        c.strokeStyle = "rgba(120, 102, 74, 0.55)";
        c.lineWidth = 1;
        c.strokeRect(px + 3, py + 3, pw - 6, ph - 6);
        c.fillStyle = pal.ink;
        c.font = `700 20px ${F_SERIF}`;
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.fillText(numStr, px + pw / 2, py + ph / 2 + 1);
      } else {
        c.fillStyle = pal.inkMuted;
        c.font = `700 13px ${F_COND}`;
        c.textAlign = "center";
        c.fillText(`— ${numStr} / ${pages.length} —`, PAGE_W / 2, PAGE_H - 46);
      }
      c.textAlign = "left";
      c.textBaseline = "alphabetic";
    });

    // Строим PDF 1.4 аннотации (/Link + /Text /Popup) и интерактивные хотспоты для предпросмотра Foundry
    const PAGE_W_PT = 595.28;
    const PAGE_H_PT = 841.89;
    const sx = PAGE_W_PT / PAGE_W;
    const sy = PAGE_H_PT / PAGE_H;
    const pxToPdfRect = (x, y0, w, h) => [
      x * sx,
      PAGE_H_PT - (y0 + h) * sy,
      (x + w) * sx,
      PAGE_H_PT - y0 * sy
    ];
    const pxToDestY = (yPx) => Math.min(835, Math.max(40, PAGE_H_PT - Math.max(0, yPx - 20) * sy));

    const annotsByPage = pages.map(() => []);
    const hotspotsByPage = pages.map(() => []);

    for (const item of interactiveItems) {
      if (item.pageIdx < 0 || item.pageIdx >= pages.length) continue;
      const anchor = item.anchorKey ? anchors.get(item.anchorKey) : null;
      const hasValidJump = Boolean(anchor && anchor.pageIdx >= 0 && anchor.pageIdx < pages.length && anchor.pageIdx !== item.pageIdx);

      // В предпросмотре Foundry клик по всей строке открывает пергаментный поповер с описанием (+ кнопка перехода в Справочник)
      hotspotsByPage[item.pageIdx].push({
        kind: "info",
        xPct: +((item.x / PAGE_W) * 100).toFixed(3),
        yPct: +((item.y / PAGE_H) * 100).toFixed(3),
        wPct: +((item.w / PAGE_W) * 100).toFixed(3),
        hPct: +((item.h / PAGE_H) * 100).toFixed(3),
        title: item.title,
        badge: item.badge,
        meta: item.meta,
        desc: item.desc,
        jumpPage: hasValidJump ? anchor.pageIdx : null
      });

      // В PDF 1.4: строка → /Link к карточке в Справочнике (стр. 4+), значок ⓘ → /Text + /Popup с кириллическим описанием!
      const popBody = [item.meta, item.desc].filter(Boolean).join("\n");
      if (hasValidJump) {
        const linkW = item.infoX !== null ? Math.max(24, item.infoX - item.x - 2) : item.w;
        annotsByPage[item.pageIdx].push({
          kind: "link",
          rect: pxToPdfRect(item.x, item.y, linkW, item.h),
          destPage: anchor.pageIdx,
          destY: pxToDestY(anchor.yPx)
        });
        if (popBody && item.infoX !== null) {
          annotsByPage[item.pageIdx].push({
            kind: "popup",
            rect: pxToPdfRect(item.infoX - 2, item.y, item.infoW + 4, item.h),
            title: item.title,
            contents: popBody
          });
        }
      } else if (popBody) {
        annotsByPage[item.pageIdx].push({
          kind: "popup",
          rect: pxToPdfRect(item.x, item.y, item.w, item.h),
          title: item.title,
          contents: popBody
        });
      }
    }

    for (const bk of backLinks) {
      if (bk.pageIdx < 0 || bk.pageIdx >= pages.length) continue;
      if (bk.destPage < 0 || bk.destPage >= pages.length) continue;
      annotsByPage[bk.pageIdx].push({
        kind: "link",
        rect: pxToPdfRect(bk.x, bk.y, bk.w, bk.h),
        destPage: bk.destPage,
        destY: bk.destY
      });
      hotspotsByPage[bk.pageIdx].push({
        kind: "jump",
        xPct: +((bk.x / PAGE_W) * 100).toFixed(3),
        yPct: +((bk.y / PAGE_H) * 100).toFixed(3),
        wPct: +((bk.w / PAGE_W) * 100).toFixed(3),
        hPct: +((bk.h / PAGE_H) * 100).toFixed(3),
        title: bk.title,
        jumpPage: bk.destPage
      });
    }

    const encodeAt = (q) => pages.map((p, idx) => {
      const dataUrl = p.canvas.toDataURL("image/jpeg", q);
      return {
        canvas: p.canvas,
        dataUrl,
        jpegBytes: base64ToBytes(dataUrl),
        widthPx: PAGE_W,
        heightPx: PAGE_H,
        pageWpt: PAGE_W_PT,
        pageHpt: PAGE_H_PT,
        annotations: annotsByPage[idx],
        hotspots: hotspotsByPage[idx]
      };
    });

    // Адаптивно удерживаем итоговый PDF (с учётом аннотаций) ≤ 1.32 МБ для гарантированной работы
    // data: URI в любых браузерах ниже лимита Chromium 2 МБ, при сохранении высокой чёткости 150 DPI!
    const estAnnotBytes = annotsByPage.reduce((acc, list) => acc + list.reduce((s, a) => s + (a.kind === "popup" ? (360 + (a.contents?.length || 0) * 4 + (a.title?.length || 0) * 4) : 180), 0), 0);
    let encoded = encodeAt(jpegQuality);
    const sumBytes = (arr) => arr.reduce((acc, it) => acc + it.jpegBytes.length, 0) + estAnnotBytes;
    for (const q of [0.72, 0.64, 0.56, 0.48]) {
      if (sumBytes(encoded) <= 1_220_000) break;
      encoded = encodeAt(q);
    }
    return encoded;
  };

  return {
    getCtx: () => ctx,
    getY: () => y,
    setY: (v) => { y = v; },
    getPageCount: () => pages.length,
    curPage,
    newPage,
    ensureSpace,
    drawMuted,
    drawCalloutBox,
    registerInteractive,
    registerAnchor,
    registerPageJump,
    finalizePages
  };
}

/**
 * Аутентичный 2-колоночный книжный поток DoomBC для страниц 2+ (длина строки 55–68 символов!).
 * Поток заполняет левую колонку сверху вниз → переходит в правую → открывает новую страницу.
 */
function createTwoColFlow(pg, pal) {
  const colGap = 32;
  const colW = Math.floor((CONTENT_W - colGap) / 2);
  let startY = pg.getY();
  let col = 0;
  let cy = startY;
  let maxBotOnPage = startY;

  const colX = () => MARGIN_X + col * (colW + colGap);

  const trackDivider = (bottomY) => {
    const p = pg.curPage();
    if (p.dividerTop === null) p.dividerTop = startY + 2;
    if (bottomY > p.dividerBot) p.dividerBot = bottomY;
    if (bottomY > maxBotOnPage) maxBotOnPage = bottomY;
  };

  const advanceColumn = () => {
    if (col === 0) {
      col = 1;
      cy = startY;
    } else {
      pg.newPage(false);
      startY = pg.getY();
      col = 0;
      cy = startY;
      maxBotOnPage = startY;
    }
  };

  const ensure = (h) => {
    if (cy + h > PAGE_H - MARGIN_B) advanceColumn();
    return { ctx: pg.getCtx(), x: colX(), y: cy, w: colW };
  };

  const drawColSection = (title, rightNote = "") => {
    // Предотвращаем висячий заголовок без хотя бы 1 записи под ним
    ensure(88);
    if (cy > startY + 2) cy += 8;
    const { ctx, x, y, w } = ensure(78);
    drawRibbonHeader(ctx, x, y, w, 25, title, rightNote, pal);
    cy = y + 32;
    trackDivider(cy);
  };

  const drawEntry = ({ title, badge = "", badgeAccent = false, meta = "", desc = "", leftRule = false, maxLines = 4, anchorKey = null }) => {
    const ctx = pg.getCtx();
    const padL = leftRule ? 11 : 4;
    const textW = colW - padL - 6;

    ctx.font = `700 15px ${F_DISP}`;
    const badgeW = badge ? Math.min(124, ctx.measureText(badge).width + 18) : 0;
    const titleW = Math.max(120, textW - badgeW - 6);
    const titleLines = wrapTextLines(ctx, title, titleW, 2);

    ctx.font = `400 13.6px ${F_SERIF}`;
    const descLines = desc ? wrapTextLines(ctx, desc, textW, maxLines) : [];
    const metaH = meta ? 17 : 0;
    const entryH = titleLines.length * 18.5 + metaH + descLines.length * 17.2 + 12;

    const slot = ensure(entryH);
    const c = slot.ctx, x = slot.x, y = slot.y;
    if (anchorKey) pg.registerAnchor(anchorKey, pg.getPageCount() - 1, y);

    if (leftRule) {
      c.fillStyle = pal.statBarBg;
      c.fillRect(x + 1, y + 2, 3, entryH - 8);
    }

    // Заголовок записи
    c.fillStyle = pal.ink;
    c.font = `700 15px ${F_DISP}`;
    c.textAlign = "left";
    titleLines.forEach((ln, li) => c.fillText(ln, x + padL, y + 14.5 + li * 18.5));

    // Компактная плашка уровня / типа справа
    if (badge) {
      c.font = `700 11.8px ${F_COND}`;
      const bw = Math.min(120, Math.max(36, c.measureText(badge).width + 14));
      const bx = x + colW - bw - 2;
      const by = y + 1;
      c.fillStyle = badgeAccent ? pal.statBarBg : pal.oliveSoft;
      c.fillRect(bx, by, bw, 17.5);
      c.strokeStyle = badgeAccent ? pal.statBarBg : pal.lineSoft;
      c.lineWidth = 0.8;
      c.strokeRect(bx, by, bw, 17.5);
      c.fillStyle = badgeAccent ? pal.statBarText : pal.ink;
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(fitSingleLine(c, badge, bw - 6), bx + bw / 2, by + 9);
      c.textBaseline = "alphabetic";
      c.textAlign = "left";
    }

    let ty = y + titleLines.length * 18.5;
    if (meta) {
      c.fillStyle = pal.statBarBg;
      c.font = `700 12.2px ${F_COND}`;
      c.fillText(fitSingleLine(c, meta, textW), x + padL, ty + 12.5);
      ty += metaH;
    }

    if (descLines.length) {
      c.fillStyle = pal.inkSoft;
      c.font = `400 13.6px ${F_SERIF}`;
      descLines.forEach((ln, li) => c.fillText(ln, x + padL, ty + 14 + li * 17.2));
    }

    // Деликатный разделитель между записями
    const bot = y + entryH - 3;
    c.strokeStyle = pal.lineSoft;
    c.lineWidth = 0.6;
    c.beginPath();
    c.moveTo(x + padL, bot);
    c.lineTo(x + colW - 4, bot);
    c.stroke();

    cy = y + entryH + 2;
    trackDivider(bot);
  };

  const drawGearRow = (name, rightVal, idx) => {
    const rowH = 24;
    const slot = ensure(rowH);
    const c = slot.ctx, x = slot.x, y = slot.y;
    if (idx % 2 === 0) {
      c.fillStyle = pal.rowTint;
      c.fillRect(x, y, colW, rowH);
    }
    c.fillStyle = pal.ink;
    c.font = `400 14px ${F_SERIF}`;
    c.textAlign = "left";
    c.fillText(fitSingleLine(c, name, colW - 72), x + 6, y + 17);
    c.fillStyle = pal.inkMuted;
    c.font = `700 13px ${F_COND}`;
    c.textAlign = "right";
    c.fillText(rightVal, x + colW - 6, y + 17);
    c.textAlign = "left";
    cy = y + rowH;
    trackDivider(cy);
  };

  const drawCompactNote = (label, text) => {
    const c0 = pg.getCtx();
    c0.font = `400 12px ${F_SERIF}`;
    const ls = wrapTextLines(c0, `${label}: ${text}`, colW - 14, 5);
    const boxH = ls.length * 15 + 12;
    const slot = ensure(boxH + 4);
    const c = slot.ctx, x = slot.x, y = slot.y;
    drawChamferPanel(c, x, y, colW, boxH, pal, { cut: 5, fill: pal.vellumFill, inner: false });
    c.fillStyle = pal.inkSoft;
    c.font = `400 12px ${F_SERIF}`;
    ls.forEach((ln, li) => c.fillText(ln, x + 8, y + 15 + li * 15));
    cy = y + boxH + 6;
    trackDivider(cy);
  };

  const maybeBalanceToRightCol = (estimatedNextH) => {
    const availRight = PAGE_H - MARGIN_B - startY;
    // Если мы в левой колонке, прошли >32% высоты и весь остаток свободно помещается в правой колонке —
    // переводим в правую колонку, чтобы последняя страница была симметричным 2-колоночным разворотом!
    if (col === 0 && (cy - startY) > 340 && estimatedNextH > 120 && estimatedNextH <= availRight - 140) {
      col = 1;
      cy = startY;
    }
  };

  const finish = () => {
    pg.setY(Math.max(maxBotOnPage, cy) + 12);
  };

  return { colW, drawColSection, drawEntry, drawGearRow, drawCompactNote, maybeBalanceToRightCol, finish };
}

/** Отделяет реальное снаряжение от установленных/носимых модификаций оружия и брони (с группировкой ×N). */
export function partitionInventoryItems(items) {
  const gear = [];
  const modsMap = new Map();
  for (const i of items) {
    if (["gear", "tool", "ammo"].includes(i.type)) {
      gear.push(i);
    } else if (i.type === "weaponMod" || i.type === "armorMod") {
      const key = `${i.type}|${i.name}`;
      if (modsMap.has(key)) modsMap.get(key).qty += Math.max(1, Number(i.system?.quantity) || 1);
      else modsMap.set(key, { name: i.name, type: i.type, qty: Math.max(1, Number(i.system?.quantity) || 1) });
    }
  }
  return { gear, mods: [...modsMap.values()] };
}

/**
 * Рендерит все A4-страницы листа персонажа (Canvas → JPEG dataUrl + bytes).
 * Используется и для WYSIWYG-предпросмотра в Foundry, и для мгновенного экспорта в PDF 1.4.
 */
export async function renderCharacterPdfPages(actor, resolveThemeFn, { mode = "doombc" } = {}) {
  if (typeof document === "undefined") {
    throw new Error("renderCharacterPdfPages requires a browser/Electron Canvas environment");
  }
  await ensureDossierFonts();

  const sys = actor?.system || {};
  const items = actorItemsArray(actor);
  const pal = buildDossierPalette(resolveThemeFn(actor), mode);
  const art = await loadDossierArtBundle(actor, pal);
  const actorType = String(actor?.type || "character");
  const subtitle = `${pdfTypeTitleOf(actorType)} DoomBC`;
  const charName = String(actor?.name || pdfTypeTitleOf(actorType));
  const pg = createDoomBookPaginator(pal, art, charName, subtitle);

  if (actorType === "ship") {
    renderShipPdfContent({ pg, createFlow: createTwoColFlow, pal, art, actor });
    return { pages: pg.finalizePages(), mode: pal.mode };
  }
  if (actorType === "vehicle") {
    renderVehiclePdfContent({ pg, createFlow: createTwoColFlow, pal, art, actor });
    return { pages: pg.finalizePages(), mode: pal.mode };
  }
  if (actorType === "daemon" || actorType === "demonPrince") {
    renderDaemonPdfContent({ pg, createFlow: createTwoColFlow, pal, art, actor });
    return { pages: pg.finalizePages(), mode: pal.mode };
  }

  // ── КАНОНИЧНЫЙ 3-СТРАНИЧНЫЙ ЛИСТ ПЕРСОНАЖА BLACK CRUSADE / DOOMBC ─────────
  const charMetrics = {};
  for (const key of Object.keys(CHARACTERISTICS)) charMetrics[key] = charMetricsOf(actor, key);

  // Страница 1: Паспорт, клёпаная стальная полоса 10 Характеристик, полная таблица Навыков с чекбоксами,
  // разлинованные Таланты и Черты + нижний тёмный блок способностей Космодесантника / Происхождения.
  renderBcPage1({ pg, pal, actor, items, charMetrics });

  // Страница 2: Повтор клёпаной полосы Характеристик, 4 карточки Оружия с тенями, Движение, Психосилы,
  // тёмный силуэт Брони с 6 выносками зон, Снаряжение, Раны/Крит/Расстройства, Миньоны и Дары Богов.
  pg.newPage(false, { suppressHeader: true });
  renderBcPage2({ pg, pal, actor, items, charMetrics });

  // Страница 3: Развитие и Мировоззрение — скобки Опыта, 2-колоночная таблица 64 улучшений,
  // нижний блок Порчи по Богам, Общей Порчи, Мировоззрения и Меток / Благосклонности.
  pg.newPage(false, { suppressHeader: true });
  renderBcPage3({ pg, pal, actor, items });

  // ── ОПЦИОНАЛЬНАЯ СТРАНИЦА 4+: СПРАВОЧНИК ОПИСАНИЙ И ЛИЧНОЕ ДЕЛО ───────────
  const talents = items.filter(i => i.type === "talent");
  const traits = items.filter(i => i.type === "trait" || i.type === "ability");
  const mutImp = [
    ...items.filter(i => i.type === "mutation" || i.type === "mentalDisorder").map(m => ({ kind: m.type === "mutation" ? "Мутация" : "Расстр.", item: m })),
    ...items.filter(i => i.type === "implant" || i.type === "cybernetic").map(im => ({ kind: im.type === "implant" ? "Имплант" : "Кибер.", item: im }))
  ];
  const psyPowers = items.filter(i => i.type === "psychicPower" || i.type === "navigatorPower");
  const techPowers = items.filter(i => i.type === "techPower");
  const { gear: gearItems, mods: modItems } = partitionInventoryItems(items);
  const drugs = items.filter(i => i.type === "drug");
  const hasPowerArmor = items.some(i => i.type === "armor" && i.system?.equipped && isPowerArmorForRig(i));

  const bio0 = sys.bio || {};
  const cleanNotes0 = stripHtml(sys.notes);
  const hasDetailedDescs = [...talents, ...traits, ...psyPowers, ...techPowers, ...drugs]
    .some(it => sanitizeCardText(it.system?.benefit || it.system?.effect || it.system?.description, 40).length > 0);
  const hasBioContent = Boolean(cleanNotes0 || bio0.divination || bio0.features || bio0.souvenir || bio0.prejudices);

  if (!hasDetailedDescs && !hasBioContent && (talents.length + traits.length) <= 22) {
    return { pages: pg.finalizePages(), mode: pal.mode };
  }

  pg.newPage(false);

  const flow = createTwoColFlow(pg, pal);

  // Таланты
  if (talents.length) {
    flow.drawColSection("Таланты", `Всего: ${talents.length}`);
    for (const t of talents) {
      const spec = t.system?.specialization ? ` (${t.system.specialization})` : "";
      const tier = Number(t.system?.tier) > 0 ? `Ур. ${t.system.tier}` : "";
      flow.drawEntry({
        title: `${t.name}${spec}`,
        badge: tier,
        desc: sanitizeCardText(t.system?.benefit || t.system?.description, 220),
        maxLines: 4,
        anchorKey: makeAnchorKey("talent", t.name)
      });
    }
  }

  // Трейты и Способности
  if (traits.length) {
    flow.drawColSection("Трейты и Способности", `Всего: ${traits.length}`);
    for (const t of traits) {
      const ratingSuffix = (t.system?.hasRating && !String(t.name).includes("(")) ? ` (${t.system.rating})` : "";
      flow.drawEntry({
        title: `${t.name}${ratingSuffix}`,
        desc: sanitizeCardText(t.system?.benefit || t.system?.description, 220),
        leftRule: true,
        maxLines: 4,
        anchorKey: makeAnchorKey("trait", t.name)
      });
    }
  }

  // Мутации, Расстройства и Импланты (динамический незарезанный заголовок!)
  if (mutImp.length) {
    const hasMut = mutImp.some(x => x.kind === "Мутация" || x.kind === "Расстр.");
    const hasImp = mutImp.some(x => x.kind === "Имплант" || x.kind === "Кибер.");
    const mutTitle = (hasMut && hasImp) ? "Импланты и Мутации" : (hasImp ? "Импланты и Кибернетика" : "Мутации и Расстройства");
    flow.drawColSection(mutTitle, `Всего: ${mutImp.length}`);
    for (const { kind, item } of mutImp) {
      flow.drawEntry({
        title: item.name,
        badge: kind.toUpperCase(),
        badgeAccent: kind === "Мутация" || kind === "Расстр.",
        desc: sanitizeCardText(item.system?.effect || item.system?.benefit || item.system?.description, 195),
        maxLines: 4
      });
    }
  }

  // Психосилы
  if (sys.isPsyker || psyPowers.length) {
    const pSys = sys.psyker || {};
    flow.drawColSection("Психосилы", `PR ${Number(pSys.rating) || 0} · ${PSY_NATURES[pSys.class]?.label || pSys.class || "Связанный"}`);
    for (const p of psyPowers) {
      const ps = p.system || {};
      const meta = [
        PSY_ACTIONS[ps.action] || ps.action || "",
        ps.range ? `Дальн.: ${ps.range}` : "",
        ps.damage ? `Урон: ${ps.damage}` : ""
      ].filter(Boolean).join(" · ");
      flow.drawEntry({
        title: p.name,
        badge: ps.discipline || (p.type === "navigatorPower" ? "Навигатор" : "Пси"),
        badgeAccent: true,
        meta,
        desc: sanitizeCardText(ps.effect || ps.description, 195),
        leftRule: true,
        maxLines: 4,
        anchorKey: makeAnchorKey("psy", p.name)
      });
    }
  }

  // Техночудеса
  if (sys.isTechpriest || techPowers.length) {
    const cog = sys.cognition || {}, eng = sys.energy || {};
    flow.drawColSection("Техночудеса", `Когн. ${Number(cog.value) || 0}/${Number(cog.max) || 0} · Эн. ${Number(eng.value) || 0}/${Number(eng.max) || 0}`);
    for (const p of techPowers) {
      const ps = p.system || {};
      const cost = `${Number(ps.cognitionCost) || 0} Ког.${Number(ps.energyCost) > 0 ? ` / ${Number(ps.energyCost)} Эн.` : ""}`;
      const meta = [PSY_ACTIONS[ps.action] || ps.action || "", cost, ps.range ? `Дальн.: ${ps.range}` : ""].filter(Boolean).join(" · ");
      flow.drawEntry({
        title: p.name,
        badge: ps.discipline || "Техно",
        meta,
        desc: sanitizeCardText(ps.effect || ps.description, 195),
        leftRule: true,
        maxLines: 4,
        anchorKey: makeAnchorKey("tech", p.name)
      });
    }
  }

  // Снаряжение, Разгрузка и Модификации (балансируем в правую колонку, если левая уже заполнена!)
  const encCur = (Number(sys.encumbrance?.current) || 0).toFixed(1);
  const encMax = (Number(sys.encumbrance?.max) || 0).toFixed(1);
  const estInvAndDrugsH = (gearItems.length * 21 + (modItems.length ? 68 : 0) + (hasPowerArmor ? 54 : 0) + 46)
    + (drugs.length ? (drugs.length * 54 + 46) : 0);
  if (gearItems.length || modItems.length || hasPowerArmor) {
    flow.maybeBalanceToRightCol(estInvAndDrugsH);
    flow.drawColSection("Снаряжение и Инвентарь", `Вес: ${encCur} / ${encMax} кг`);
    if (hasPowerArmor) {
      flow.drawCompactNote("Разгрузка силовой брони", "12 встроенных магнитных замков (предплечья держат щит 3×3) + 8 карманов пояса спереди");
    }
    gearItems.forEach((g, idx) => {
      const qty = Number(g.system?.quantity) > 1 ? ` ×${Number(g.system.quantity)}` : "";
      const wt = Number(g.system?.weight) > 0 ? `${Number(g.system.weight)} кг` : "—";
      flow.drawGearRow(`${g.name}${qty}`, wt, idx);
    });
    if (modItems.length) {
      const modStr = modItems.map(m => `${m.name}${m.qty > 1 ? ` ×${m.qty}` : ""}`).join(", ");
      flow.drawCompactNote("Установленные модификации", modStr);
    }
  }

  // Химия, Стимуляторы и Яды
  if (drugs.length) {
    flow.drawColSection("Химия, Стимуляторы и Яды", `Препаратов: ${drugs.length}`);
    for (const d of drugs) {
      const qty = Number(d.system?.quantity) > 0 ? ` ×${Number(d.system.quantity)}` : "";
      const cat = DRUG_CATEGORIES[d.system?.drugCategory] || "Препарат";
      flow.drawEntry({
        title: `${d.name}${qty}`,
        badge: cat,
        desc: sanitizeCardText(d.system?.effect || d.system?.description, 180),
        maxLines: 3
      });
    }
  }

  flow.finish();

  // ── ЛИЧНОЕ ДЕЛО, КОШЕЛЁК И ЗАМЕТКИ (ПОЛНОШИРИННАЯ РВАНАЯ ВРЕЗКА DOOMBC) ───
  const wallet = readActorWallet(actor);
  const walletEntries = Object.entries(wallet).filter(([, amt]) => amt > 0).map(([k, amt]) => {
    const meta = BUILTIN_CURRENCIES.find(c => c.key === k) || resolveArchivedCurrencyMeta(k);
    return `${meta?.short || meta?.name || k}: ${amt}${meta?.symbol ? ` ${meta.symbol}` : ""}`;
  });
  if (Number(sys.profitFactor) > 0) walletEntries.push(`Фактор Прибыли: ${Number(sys.profitFactor)}`);

  const bio = sys.bio || {};
  const bioFacts = [
    ["Кошелёк", walletEntries.join(" · ")],
    ["Родной мир", sys.homeworldName || bio.homeworld],
    ["Предсказание", bio.divination],
    ["Пол / Возраст", [bio.gender, Number(bio.age) > 0 ? `${bio.age} лет` : ""].filter(Boolean).join(", ")],
    ["Рост / Сложение", [bio.height, bio.build].filter(Boolean).join(", ")],
    ["Внешность", [bio.hair, bio.features].filter(Boolean).join(" · ")],
    ["Сувенир / Убеждения", [bio.souvenir, bio.prejudices].filter(Boolean).join(" · ")]
  ].filter(([, v]) => String(v || "").trim());

  const cleanNotes = stripHtml(sys.notes);
  if (bioFacts.length || cleanNotes) {
    const c = pg.getCtx();
    c.font = `400 13.5px ${F_SERIF}`;
    const noteLines = cleanNotes ? wrapTextLines(c, cleanNotes, CONTENT_W - 92, 40) : [];
    pg.drawCalloutBox("Личное Дело, Ресурсы и Заметки", bioFacts, noteLines);
  }

  return { pages: pg.finalizePages(), mode: pal.mode };
}

/**
 * Рендерит многостраничный A4 PDF-лист персонажа (`Uint8Array`, PDF 1.4) в стиле книги DoomBC.
 */
export async function renderCharacterPdfBytes(actor, resolveThemeFn, { mode = "doombc" } = {}) {
  const { pages } = await renderCharacterPdfPages(actor, resolveThemeFn, { mode });
  return encodeJpegPagesToPdf(pages);
}
