// module/apps/actor-pdf-sheets.mjs
// ═══════════════════════════════════════════════════════════════════════════
//  Настольные PDF-листы DoomBC для кораблей (`ship`), боевой техники (`vehicle`),
//  демонов (`daemon`) и демон-принцев (`demonPrince`).
//  Корабли и техника делегируются в книжный движок `ship-vehicle-pdf-export.mjs`.
//  Переиспользует единый пергаментный движок пагинации, палитры и типографики
//  из character-pdf-assets.mjs / character-pdf-sheet-p1.mjs (НОЛЬ Blob/createObjectURL).
// ═══════════════════════════════════════════════════════════════════════════

import { CHARACTERISTICS } from "../constants/characteristics.mjs";
import { CHAOS_PATRONS_MAP } from "../constants/chaos-patron.mjs";
import { PSY_NATURES, PSY_ACTIONS } from "../constants/psyker.mjs";
import { esc } from "../helpers/html.mjs";
import { actorItemsArray } from "../helpers/utils.mjs";
import {
  F_SC, F_SERIF, F_COND,
  stripHtml, sanitizeCardText, charMetricsOf,
  fitSingleLine, wrapTextLines
} from "./character-pdf-assets.mjs";
import {
  MARGIN_X, CONTENT_W,
  drawStatProfile, drawCombatCore, drawWeaponsCards, drawSkillsLedger, drawPage1TabletopFooter
} from "./character-pdf-sheet-p1.mjs";
import {
  buildShipPdfDossierModel,
  buildVehiclePdfDossierModel,
  drawShipBookOnPaginator,
  drawVehicleBookOnPaginator,
  buildShipPrintHtmlBody,
  buildVehiclePrintHtmlBody,
  exportShipOrVehiclePdf
} from "./ship-vehicle-pdf-export.mjs";

export { buildShipPdfDossierModel, buildVehiclePdfDossierModel, exportShipOrVehiclePdf };

export const PDF_EXPORTABLE_ACTOR_TYPES = Object.freeze(
  new Set(["character", "ship", "vehicle", "daemon", "demonPrince"])
);

const TYPE_TITLES = Object.freeze({
  character:   "Лист Персонажа",
  ship:        "Досье Корабля",
  vehicle:     "Техпаспорт Техники",
  daemon:      "Гримуар Демона",
  demonPrince: "Гримуар Демон-Принца"
});

const DAEMON_RANK_RU = Object.freeze({
  minor: "Мелкий демон", lesserNoPatron: "Низший демон", lesser: "Низший демон",
  beast: "Демонический зверь", exalted: "Возвышенный", greaterBeast: "Высший зверь",
  herald: "Герольд", greater: "Высший демон", prince: "Демон-Принц"
});

const DAEMON_FORM_RU = Object.freeze({
  trueForm: "Истинная форма",
  possessed: "Одержимость",
  incarnate: "Воплощение",
  bound: "Связанный"
});

export function pdfTypeTitleOf(actorType) {
  return TYPE_TITLES[actorType] || "Лист DoomBC";
}

function drawPortraitBox(c, img, x, y, w, h, pal) {
  c.save();
  c.fillStyle = pal.vellumStrong;
  c.fillRect(x, y, w, h);
  const iw = img.naturalWidth || img.width || 1;
  const ih = img.naturalHeight || img.height || 1;
  const sc = Math.max(w / iw, h / ih);
  const sw = w / sc, sh = h / sc;
  const sx = Math.max(0, (iw - sw) / 2), sy = Math.max(0, (ih - sh) / 2);
  c.drawImage(img, sx, sy, sw, sh, x + 2, y + 2, w - 4, h - 4);
  c.strokeStyle = pal.line;
  c.lineWidth = 2.2;
  c.strokeRect(x, y, w, h);
  c.strokeStyle = "#c7a866";
  c.lineWidth = 1;
  c.strokeRect(x + 4, y + 4, w - 8, h - 8);
  c.restore();
}

/** Универсальная книжная шапка DoomBC (портрет + имя + печать + сетка паспортных полей). */
function drawCustomMasthead(pg, pal, art, { name, seal, passport }) {
  const c = pg.getCtx();
  const topY = pg.getY();
  const hasPortrait = Boolean(art.portrait);
  const pW = hasPortrait ? 132 : 0;
  const pH = hasPortrait ? 164 : 0;
  const x0 = MARGIN_X + (hasPortrait ? pW + 20 : 0);
  const w0 = CONTENT_W - (hasPortrait ? pW + 20 : 0);

  if (hasPortrait) {
    drawPortraitBox(c, art.portrait, MARGIN_X, topY, pW, pH, pal);
  }

  const sealRightPad = pal.isPrint ? 0 : 78;
  c.fillStyle = pal.ink;
  c.font = `700 34px ${F_SC}`;
  c.textAlign = "left";
  c.fillText(fitSingleLine(c, name, w0 - 220 - sealRightPad), x0, topY + 30);

  c.fillStyle = pal.statBarBg;
  c.font = `700 11.5px ${F_COND}`;
  c.textAlign = "right";
  c.fillText(fitSingleLine(c, seal, 230), x0 + w0 - sealRightPad, topY + 26);
  c.textAlign = "left";

  c.strokeStyle = pal.crimsonRule;
  c.lineWidth = 2.4;
  c.beginPath();
  c.moveTo(x0, topY + 40);
  c.lineTo(x0 + w0, topY + 40);
  c.stroke();

  const cols = 3, gapX = 16;
  const colW = Math.floor((w0 - gapX * (cols - 1)) / cols);
  passport.slice(0, 6).forEach(([lbl, val], idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const fx = x0 + col * (colW + gapX);
    const fy = topY + 54 + row * 48;
    c.fillStyle = pal.inkMuted;
    c.font = `700 10.5px ${F_COND}`;
    c.fillText(String(lbl).toUpperCase(), fx, fy + 10);
    c.fillStyle = pal.ink;
    c.font = `700 13.5px ${F_SERIF}`;
    c.fillText(fitSingleLine(c, String(val || "—"), colW - 4), fx, fy + 29);
    c.strokeStyle = pal.lineSoft;
    c.lineWidth = 0.85;
    c.beginPath();
    c.moveTo(fx, fy + 36);
    c.lineTo(fx + colW, fy + 36);
    c.stroke();
  });

  const usedH = Math.max(pH, 54 + Math.ceil(Math.min(6, passport.length) / cols) * 48);
  pg.setY(topY + usedH + 14);
}

// ═══════════════════════════════════════════════════════════════════════════
//  1. ПУСТОТНЫЙ КОРАБЛЬ (`ship`) — маршрутизация в `ship-vehicle-pdf-export.mjs`
// ═══════════════════════════════════════════════════════════════════════════
export function renderShipPdfContent({ pg, createFlow, pal, art, actor }) {
  const model = buildShipPdfDossierModel(actor);
  drawShipBookOnPaginator({ pg, createFlow, pal, art, model });
}

// ═══════════════════════════════════════════════════════════════════════════
//  2. БОЕВАЯ ТЕХНИКА (`vehicle`) — маршрутизация в `ship-vehicle-pdf-export.mjs`
// ═══════════════════════════════════════════════════════════════════════════
export function renderVehiclePdfContent({ pg, createFlow, pal, art, actor }) {
  const model = buildVehiclePdfDossierModel(actor);
  drawVehicleBookOnPaginator({ pg, createFlow, pal, art, model });
}

// ═══════════════════════════════════════════════════════════════════════════
//  3. ДЕМОН И ДЕМОН-ПРИНЦ (`daemon` / `demonPrince`)
// ═══════════════════════════════════════════════════════════════════════════
export function renderDaemonPdfContent({ pg, createFlow, pal, art, actor }) {
  const sys = actor?.system || {};
  const items = actorItemsArray(actor);
  const isPrince = actor?.type === "demonPrince";
  const godKey = sys.patronGod || sys.allegiance || "undivided";
  const godLabel = CHAOS_PATRONS_MAP[godKey]?.label || godKey || "Неделимый";
  const rankLabel = DAEMON_RANK_RU[sys.rank] || (isPrince ? "Демон-Принц" : "Демон");
  const formLabel = DAEMON_FORM_RU[sys.form] || sys.form || "Истинная форма";
  const dp = sys.dp || {};

  const charMetrics = {};
  for (const key of Object.keys(CHARACTERISTICS)) {
    charMetrics[key] = charMetricsOf(actor, key);
  }

  const passport = [
    ["Покровитель", godLabel],
    ["Иерархия / Ранг", rankLabel],
    ["Форма / Нестабильность", `${formLabel} · Нестаб. ${Number(sys.instabilityRating) || 1}`],
    ["Истинное Имя", sys.trueNameKnown && sys.trueName ? sys.trueName : (isPrince ? `Слогов: ${Number(dp.syllables) || 5}` : "[Сокрыто]")],
    ["Домен / Портфолио", sys.portfolio || (isPrince ? (dp.mortalName || "—") : "—")],
    [isPrince ? "Благосклонность / Очки Бесч." : "Активный Локус",
      isPrince ? `${Number(dp.favor) || 0} Благоскл. · ${Number(dp.ip) || 0} ОБ` : (sys.activeLocus || "—")]
  ];

  drawCustomMasthead(pg, pal, art, {
    name: String(actor?.name || (isPrince ? "Демон-Принц" : "Демон Варпа")),
    seal: isPrince ? `DOOMBC · ДЕМОН-ПРИНЦ · ${String(godLabel).toUpperCase()}` : `DOOMBC · ДЕМОН · ${String(godLabel).toUpperCase()}`,
    passport
  });

  // Страница 1: полная боевая схема DoomBC (статы, броня/поглощение, оружие, навыки)
  drawStatProfile(pg, pal, actor, charMetrics);
  drawCombatCore(pg, pal, art, actor, items, charMetrics);
  drawWeaponsCards(pg, pal, items);
  drawSkillsLedger(pg, pal, sys, charMetrics);
  drawPage1TabletopFooter(pg, pal, actor);

  // Страница 2+: Дары Хаоса, Психосилы, Трейты, Таланты, Мутации, Свита
  const gifts = [
    ...(Array.isArray(sys.gifts) ? sys.gifts : []),
    ...(Array.isArray(dp.gifts) ? dp.gifts : [])
  ].filter(Boolean);
  const psyPowers = items.filter(i => i.type === "psychicPower" || i.type === "navigatorPower");
  const traits = items.filter(i => i.type === "trait" || i.type === "ability");
  const talents = items.filter(i => i.type === "talent");
  const mutations = items.filter(i => i.type === "mutation");

  if (pg.getPageCount() === 1) pg.newPage(false);
  else pg.setY(pg.getY() + 6);

  const flow = createFlow(pg, pal);

  if (gifts.length) {
    flow.drawColSection(isPrince ? "Дары Вознесения и Хаоса" : "Демонические Дары", `Всего: ${gifts.length}`);
    for (const g of gifts) {
      const title = typeof g === "string" ? g : (g.name || g.title || "Дар Хаоса");
      const desc = typeof g === "string" ? "" : sanitizeCardText(g.effect || g.description || g.benefit || "", 210);
      flow.drawEntry({ title, badge: "ДАР", badgeAccent: true, desc, leftRule: true, maxLines: 4 });
    }
  }

  if (sys.isPsyker || psyPowers.length) {
    const pSys = sys.psyker || {};
    flow.drawColSection("Психосилы и Колдовство", `PR ${Number(pSys.rating) || 0} · ${PSY_NATURES[pSys.class]?.label || "Демон"}`);
    for (const p of psyPowers) {
      const ps = p.system || {};
      const meta = [
        PSY_ACTIONS[ps.action] || ps.action || "",
        ps.range ? `Дальн.: ${ps.range}` : "",
        ps.damage ? `Урон: ${ps.damage}` : ""
      ].filter(Boolean).join(" · ");
      flow.drawEntry({
        title: p.name,
        badge: ps.discipline || "Варп",
        badgeAccent: true,
        meta,
        desc: sanitizeCardText(ps.effect || ps.description, 195),
        leftRule: true,
        maxLines: 4
      });
    }
  }

  if (traits.length) {
    flow.drawColSection("Черты и Сущность Варпа", `Всего: ${traits.length}`);
    for (const t of traits) {
      const r = (t.system?.hasRating && !String(t.name).includes("(")) ? ` (${t.system.rating})` : "";
      flow.drawEntry({
        title: `${t.name}${r}`,
        desc: sanitizeCardText(t.system?.benefit || t.system?.description, 200),
        leftRule: true,
        maxLines: 4
      });
    }
  }

  if (talents.length) {
    flow.drawColSection("Таланты", `Всего: ${talents.length}`);
    for (const t of talents) {
      const spec = t.system?.specialization ? ` (${t.system.specialization})` : "";
      flow.drawEntry({
        title: `${t.name}${spec}`,
        badge: Number(t.system?.tier) > 0 ? `Ур. ${t.system.tier}` : "",
        desc: sanitizeCardText(t.system?.benefit || t.system?.description, 190),
        maxLines: 3
      });
    }
  }

  if (mutations.length) {
    flow.drawColSection("Мутации", `Всего: ${mutations.length}`);
    for (const m of mutations) {
      flow.drawEntry({
        title: m.name,
        badge: "МУТ.",
        badgeAccent: true,
        desc: sanitizeCardText(m.system?.effect || m.system?.description, 180),
        maxLines: 3
      });
    }
  }

  flow.finish();

  const daemonFacts = [
    ["Покровитель", godLabel],
    ["Истинная форма", dp.trueFormDesc || formLabel],
    ["Помазание", dp.anointed],
    ["Свита", dp.retinueNotes],
    ["Статус изгнания", dp.banished ? "Изгнан в Имматериум" : "Проявлен в реальности"]
  ].filter(([, v]) => String(v || "").trim());
  const cleanNotes = stripHtml(sys.notes);
  if (daemonFacts.length || cleanNotes) {
    const c = pg.getCtx();
    c.font = `400 13.5px ${F_SERIF}`;
    const noteLines = cleanNotes ? wrapTextLines(c, cleanNotes, CONTENT_W - 92, 40) : [];
    pg.drawCalloutBox("Гримуар Сущности и Заметки", daemonFacts, noteLines);
  }
}

// ═══════════════════════════════════════════════════════════════════════════
//  4. ЧИСТЫЙ A4 PRINT HTML ДЛЯ `ship`, `vehicle`, `daemon`, `demonPrince`
// ═══════════════════════════════════════════════════════════════════════════
export function buildNonCharPrintHtml(actor, { mode = "doombc", theme, css }) {
  const type = String(actor?.type || "ship");
  const sys = actor?.system || {};
  const name = String(actor?.name || pdfTypeTitleOf(type));
  const titleLabel = pdfTypeTitleOf(type);

  let bodyInner = "";
  if (type === "ship") {
    bodyInner = buildShipPrintHtmlBody(buildShipPdfDossierModel(actor), theme);
  } else if (type === "vehicle") {
    bodyInner = buildVehiclePrintHtmlBody(buildVehiclePdfDossierModel(actor), theme);
  } else {
    const isPrince = type === "demonPrince";
    const god = CHAOS_PATRONS_MAP[sys.patronGod || sys.allegiance]?.label || sys.patronGod || "Неделимый";
    const thCells = Object.values(CHARACTERISTICS).map(d => `<th>${esc(d.abbr)}</th>`).join("");
    const tdCells = Object.keys(CHARACTERISTICS).map(k => {
      const m = charMetricsOf(actor, k);
      return `<td><div class="sb-val">${m.unnatural > 0 ? `<span class="sb-un">${m.unnatural}</span>` : ""}${String(m.total).padStart(2, "0")}</div><div class="sb-bot"><span>${m.base}+${m.adv}</span><span class="sb-bn">Бн ${m.bonus}</span></div></td>`;
    }).join("");
    const gifts = [...(Array.isArray(sys.gifts) ? sys.gifts : []), ...(Array.isArray(sys.dp?.gifts) ? sys.dp.gifts : [])];
    bodyInner = `
      <div class="name-row"><h1 class="char-name">${esc(name)}</h1><span class="seal">${esc(theme.seal)}</span></div>
      <div class="passport">
        <div class="pf"><label>Покровитель</label><span>${esc(god)}</span></div>
        <div class="pf"><label>Ранг</label><span>${esc(DAEMON_RANK_RU[sys.rank] || (isPrince ? "Демон-Принц" : "Демон"))}</span></div>
        <div class="pf"><label>Нестабильность</label><span>${Number(sys.instabilityRating) || 1}</span></div>
      </div>
      <div class="statblock"><table class="sb-table"><thead><tr>${thCells}</tr></thead><tbody><tr>${tdCells}</tr></tbody></table></div>
      <div class="ribbon">Дары и Психосилы <small>${gifts.length} даров</small></div>
      <div class="w-grid">${gifts.map(g => `<div class="wcard"><div class="wcard-h"><b>${esc(typeof g === "string" ? g : (g.name || "Дар"))}</b><small>ДАР</small></div><div class="wcard-props">${esc(typeof g === "string" ? "" : sanitizeCardText(g.effect || g.description || "", 140))}</div></div>`).join("") || `<div class="muted">Дары не указаны.</div>`}</div>`;
  }

  return `<!DOCTYPE html><html lang="ru"><head><meta charset="utf-8"><title>${esc(name)} — ${esc(titleLabel)} DoomBC</title><style>${css}</style></head>
<body data-pdf-mode="${esc(mode)}" data-actor-type="${esc(type)}">
  <div class="no-print"><span class="tb-title">${esc(name)} — ${esc(titleLabel)} DoomBC</span><div class="tb-actions"><button type="button" class="is-primary" onclick="window.print()">Печать / PDF</button></div></div>
  <main class="book-page">${bodyInner}</main>
</body></html>`;
}
