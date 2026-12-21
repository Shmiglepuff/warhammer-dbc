// module/apps/actor-pdf-sheets.mjs
// ═══════════════════════════════════════════════════════════════════════════
//  Настольные PDF-листы DoomBC для кораблей (`ship`), боевой техники (`vehicle`),
//  демонов (`daemon`) и демон-принцев (`demonPrince`).
//  Переиспользует единый пергаментный движок пагинации, палитры и типографики
//  из character-pdf-assets.mjs / character-pdf-sheet-p1.mjs (НОЛЬ Blob/createObjectURL).
// ═══════════════════════════════════════════════════════════════════════════

import { CHARACTERISTICS } from "../constants/characteristics.mjs";
import { CHAOS_PATRONS_MAP } from "../constants/chaos-patron.mjs";
import { PSY_NATURES, PSY_ACTIONS } from "../constants/psyker.mjs";
import { WEAPON_PROPERTIES } from "../constants/weapon-properties.mjs";
import { esc } from "../helpers/html.mjs";
import { actorItemsArray } from "../helpers/utils.mjs";
import {
  F_SC, F_DISP, F_SERIF, F_COND, F_NUM,
  stripHtml, sanitizeCardText, charMetricsOf,
  fitSingleLine, wrapTextLines, drawChamferPanel, drawRibbonHeader
} from "./character-pdf-assets.mjs";
import {
  MARGIN_X, CONTENT_W,
  drawStatProfile, drawCombatCore, drawWeaponsCards, drawSkillsLedger, drawPage1TabletopFooter
} from "./character-pdf-sheet-p1.mjs";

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

const SHIP_TYPE_RU = Object.freeze({
  transport: "Транспорт", raider: "Рейдер", frigate: "Фрегат",
  lightCruiser: "Лёгкий крейсер", cruiser: "Крейсер", battlecruiser: "Линейный крейсер",
  grandCruiser: "Великий крейсер", battleship: "Линкор", escort: "Эскорт"
});

const VEH_TYPE_RU = Object.freeze({
  tank: "Танк", walker: "Шагоход", dreadnought: "Дредноут", flyer: "Летательный аппарат",
  skimmer: "Скиммер", wheeled: "Колёсная", tracked: "Гусеничная", bike: "Байк",
  knight: "Рыцарь", titan: "Титан", artillery: "Артиллерия", transport: "БТР / Транспорт"
});

const CHASSIS_RU = Object.freeze({
  tracked: "Гусеничное", wheeled: "Колёсное", walker: "Шагоход", skimmer: "Антиграв",
  flyer: "Аэродинамическое", grav: "Гравитационное", hover: "Парящее"
});

const ALTITUDE_RU = Object.freeze({
  ground: "На земле", low: "Низкая высота", high: "Большая высота",
  skimming: "Бреющий полёт", orbit: "Орбита", submerged: "Под водой"
});

function _formatVehProp(p) {
  const key = typeof p === "string" ? p : String(p?.key || "");
  const rating = typeof p === "object" && p?.rating ? `(${p.rating})` : "";
  const label = WEAPON_PROPERTIES?.[key]?.label || key;
  return label ? `${label}${rating}` : "";
}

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

  // Название + печать (с отступом от железного правого верхнего угла рамки DoomBC!)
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

  // Паспортные поля (3 колонки × 2 строки)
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

/** Оливково-золотая полоса статблока произвольной ширины (как профиль характеристик DoomBC). */
function drawStatStrip(pg, pal, cells, { title = "", subtitle = "" } = {}) {
  const hdrH = title ? 26 : 0;
  const boxH = hdrH + 74;
  const c = pg.ensureSpace(boxH + 10);
  const x0 = MARGIN_X, y0 = pg.getY();
  drawChamferPanel(c, x0, y0, CONTENT_W, boxH, pal, { cut: 7, fill: pal.vellumFill });
  if (title) {
    drawRibbonHeader(c, x0 + 2, y0 + 2, CONTENT_W - 4, 24, title, subtitle, pal);
  }
  const sy = y0 + hdrH + 4;
  const n = Math.max(1, cells.length);
  const cellW = (CONTENT_W - 12) / n;
  cells.forEach((cell, idx) => {
    const cx = x0 + 6 + idx * cellW;
    // Оливковая шапка
    c.fillStyle = pal.oliveBarBg;
    c.fillRect(cx + 1, sy, cellW - 2, 22);
    c.fillStyle = pal.oliveBarText;
    c.font = `700 11.5px ${F_COND}`;
    c.textAlign = "center";
    c.fillText(fitSingleLine(c, String(cell.label || "").toUpperCase(), cellW - 8), cx + cellW / 2, sy + 15);
    // Значение
    c.fillStyle = cell.accent ? pal.redAccent : pal.ink;
    c.font = `700 22px ${F_NUM}`;
    c.fillText(fitSingleLine(c, String(cell.value ?? "—"), cellW - 8), cx + cellW / 2, sy + 49);
    if (cell.sub) {
      c.fillStyle = pal.inkMuted;
      c.font = `700 10.5px ${F_COND}`;
      c.fillText(fitSingleLine(c, String(cell.sub), cellW - 8), cx + cellW / 2, sy + 64);
    }
    if (idx > 0) {
      c.strokeStyle = pal.lineSoft;
      c.lineWidth = 0.8;
      c.beginPath();
      c.moveTo(cx, sy);
      c.lineTo(cx, sy + 66);
      c.stroke();
    }
  });
  c.textAlign = "left";
  pg.setY(y0 + boxH + 12);
}

/** Два парных информационных блока на всю ширину страницы. */
function drawTwoPanelGrid(pg, pal, leftPanel, rightPanel) {
  const rowH = 22;
  const maxRows = Math.max(leftPanel.rows.length, rightPanel.rows.length, 3);
  const boxH = 34 + maxRows * rowH + 14;
  const c = pg.ensureSpace(boxH + 10);
  const y0 = pg.getY();
  const gap = 18;
  const w = Math.floor((CONTENT_W - gap) / 2);

  [leftPanel, rightPanel].forEach((panel, pi) => {
    const px = MARGIN_X + pi * (w + gap);
    drawChamferPanel(c, px, y0, w, boxH, pal, { cut: 7, fill: pal.vellumFill });
    drawRibbonHeader(c, px + 2, y0 + 2, w - 4, 24, panel.title, panel.subtitle || "", pal);
    let ry = y0 + 36;
    panel.rows.forEach(([k, v], ri) => {
      if (ri % 2 === 0) {
        c.fillStyle = pal.rowTint;
        c.fillRect(px + 6, ry - 4, w - 12, rowH);
      }
      c.fillStyle = pal.inkMuted;
      c.font = `700 11.5px ${F_COND}`;
      c.textAlign = "left";
      c.fillText(fitSingleLine(c, String(k), Math.floor(w * 0.46)), px + 12, ry + 11);
      c.fillStyle = pal.ink;
      c.font = `700 12.5px ${F_SERIF}`;
      c.textAlign = "right";
      c.fillText(fitSingleLine(c, String(v ?? "—"), Math.floor(w * 0.48)), px + w - 12, ry + 11);
      c.textAlign = "left";
      ry += rowH;
    });
  });

  pg.setY(y0 + boxH + 12);
}

/** 2-колоночные карточки бортового / башенного вооружения. */
function drawHeavyWeaponCards(pg, pal, title, cards) {
  if (!cards.length) return;
  const c0 = pg.ensureSpace(124);
  drawRibbonHeader(c0, MARGIN_X, pg.getY(), CONTENT_W, 25, title, `Орудий: ${cards.length}`, pal);
  pg.setY(pg.getY() + 31);

  const gap = 14;
  const cols = cards.length === 1 ? 1 : 2;
  const cardW = cols === 1 ? CONTENT_W : Math.floor((CONTENT_W - gap) / 2);

  for (let i = 0; i < cards.length; i += cols) {
    const pair = cards.slice(i, i + cols);
    const cardH = 88;
    const c = pg.ensureSpace(cardH + 8);
    const y0 = pg.getY();
    pair.forEach((w, ci) => {
      const cx = MARGIN_X + ci * (cardW + gap);
      drawChamferPanel(c, cx, y0, cardW, cardH, pal, { cut: 5, fill: pal.vellumFill, inner: false });
      c.fillStyle = pal.oliveSoft;
      c.fillRect(cx + 2, y0 + 2, cardW - 4, 22);
      c.fillStyle = pal.ink;
      c.font = `700 13.5px ${F_DISP}`;
      c.fillText(fitSingleLine(c, w.name, cardW - 118), cx + 9, y0 + 17);
      c.fillStyle = pal.inkMuted;
      c.font = `700 10.5px ${F_COND}`;
      c.textAlign = "right";
      c.fillText(fitSingleLine(c, w.badge || "", 104), cx + cardW - 8, y0 + 17);
      c.textAlign = "left";

      const stats = w.stats || [];
      const sw = (cardW - 12) / Math.max(1, stats.length);
      stats.forEach(([sl, sv], si) => {
        const sx = cx + 6 + si * sw;
        c.fillStyle = pal.inkMuted;
        c.font = `700 9.5px ${F_COND}`;
        c.textAlign = "center";
        c.fillText(String(sl).toUpperCase(), sx + sw / 2, y0 + 36);
        c.fillStyle = si === 2 ? pal.redAccent : pal.ink;
        c.font = `700 12.5px ${F_NUM}`;
        c.fillText(fitSingleLine(c, String(sv ?? "—"), sw - 4), sx + sw / 2, y0 + 52);
      });
      c.textAlign = "left";

      c.strokeStyle = pal.lineSoft;
      c.lineWidth = 0.7;
      c.beginPath();
      c.moveTo(cx + 6, y0 + 58);
      c.lineTo(cx + cardW - 6, y0 + 58);
      c.stroke();

      c.fillStyle = pal.inkSoft;
      c.font = `400 11px ${F_SERIF}`;
      c.fillText(fitSingleLine(c, w.note || "Стандартный профиль вооружения", cardW - 16), cx + 9, y0 + 75);
    });
    pg.setY(y0 + cardH + 9);
  }
}

// ═══════════════════════════════════════════════════════════════════════════
//  1. ПУСТОТНЫЙ КОРАБЛЬ (`ship`)
// ═══════════════════════════════════════════════════════════════════════════
export function renderShipPdfContent({ pg, createFlow, pal, art, actor }) {
  const sys = actor?.system || {};
  const items = actorItemsArray(actor);
  const chars = sys.chars || {};
  const hull = sys.hull || {};
  const hi = sys.hullIntegrity || {};
  const crew = sys.crew || {};

  drawCustomMasthead(pg, pal, art, {
    name: String(actor?.name || "Пустотный Корабль"),
    seal: "DOOMBC · ПУСТОТНЫЙ КОРАБЛЬ",
    passport: [
      ["Класс судна", sys.shipClass || "—"],
      ["Тип корпуса", SHIP_TYPE_RU[sys.shipType] || sys.shipType || "—"],
      ["Происхождение", sys.origin || "—"],
      ["Капитан / Командир", sys.captain || "—"],
      ["Дуга разворота", hull.turnArc || "90°"],
      ["Отношение / Экипаж", sys.crewIsChaos ? "Еретики Хаоса" : (sys.shipRelation || "Нейтрал")]
    ]
  });

  drawStatStrip(pg, pal, [
    { label: "Скорость", value: Number(chars.speed) || 0, sub: "а.е./ход" },
    { label: "Манёвр.", value: `${Number(chars.manoeuvrability) >= 0 ? "+" : ""}${Number(chars.manoeuvrability) || 0}` },
    { label: "Обнаруж.", value: `${Number(chars.detection) >= 0 ? "+" : ""}${Number(chars.detection) || 0}` },
    { label: "Щиты", value: Number(chars.voidShields) || 0, sub: sys.voidShieldsDown ? "СБИТЫ!" : "активны", accent: Boolean(sys.voidShieldsDown) },
    { label: "Броня", value: Number(chars.armour) || 0 },
    { label: "Турели", value: Number(chars.turretRating) || 0 },
    { label: "Корпус", value: `${Number(hi.value) || 0}/${Number(hi.max) || 0}`, accent: (Number(hi.value) || 0) <= Math.floor((Number(hi.max) || 1) / 3) },
    { label: "Припасы", value: Number(sys.supplies?.value) || 0, sub: "мес." }
  ], { title: "Тактико-Технические Характеристики Судна", subtitle: `SP ${Number(hull.sp || sys.spMax) || 0}` });

  const officers = Array.isArray(sys.officers) ? sys.officers.filter(o => o && (o.name || o.role)) : [];
  drawTwoPanelGrid(pg, pal,
    {
      title: "Экипаж и Мораль",
      subtitle: crew.rating || "Штатный",
      rows: [
        ["Численность экипажа", `${Number(crew.population ?? 100)}%`],
        ["Мораль экипажа", `${Number(crew.morale ?? 100)} / ${Number(crew.moraleMax ?? 100)}%`],
        ["Рейтинг экипажа", crew.rating || "Обычный (30)"],
        ["Пассажиры на борту", Number(sys.passengersAboard) || 0],
        ["Осквернение корпуса", Number(sys.defilement) || 0],
        ["Офицерский состав", officers.length ? `${officers.length} назнач.` : "Не указаны"]
      ]
    },
    {
      title: "Энергетика и Габариты",
      subtitle: `Место ${Number(hull.spaceMax) || 0}`,
      rows: [
        ["Генерация Энергии", `${Number(hull.powerGen) || 0} ед.`],
        ["Свободное Место", `${Number(hull.spaceMax) || 0} ед.`],
        ["Очки Корабля (SP)", `${Number(hull.sp || sys.spMax) || 0}`],
        ["Орудийные слоты", hull.weaponCapacity || "По классу"],
        ["Влияние / Престиж", Number(sys.influence) || 0],
        ["Искажения Варпа", Array.isArray(sys.distortions) ? sys.distortions.length : 0]
      ]
    }
  );

  // Бортовое вооружение (weapon, torpedo, smallCraft)
  const shipWeapons = items.filter(i => i.type === "weapon" || i.type === "torpedo" || i.type === "smallCraft");
  const wCards = shipWeapons.map(w => {
    const ws = w.system || {};
    return {
      name: w.name,
      badge: w.type === "torpedo" ? "Торпеды" : (w.type === "smallCraft" ? "Авиация" : (ws.slot || ws.weaponClass || "Орудие")),
      stats: [
        ["Дальн.", ws.range || "—"],
        ["Сила", ws.strength ?? ws.rof ?? "—"],
        ["Урон", ws.damage || "—"],
        ["Крит", ws.critRating ?? ws.penetration ?? "—"],
        ["Сектор", ws.arc || ws.slot || "—"]
      ],
      note: sanitizeCardText(ws.special || ws.description || ws.notes, 110) || "Штатная бортовая батарея"
    };
  });
  drawHeavyWeaponCards(pg, pal, "Бортовое Вооружение и Авиагруппы", wCards);

  // Страница 2+: Компоненты, Офицеры, Грузы, Искажения, Заметки
  const components = items.filter(i => i.type === "component");
  const cargos = items.filter(i => i.type === "cargo");
  const distortions = Array.isArray(sys.distortions) ? sys.distortions.filter(Boolean) : [];
  const cleanNotes = stripHtml(sys.notes);

  if (components.length || officers.length || cargos.length || distortions.length || cleanNotes) {
    if (pg.getPageCount() === 1 && pg.getY() > 1250) pg.newPage(false);
    const flow = createFlow(pg, pal);

    if (components.length) {
      flow.drawColSection("Корабельные Компоненты", `Всего: ${components.length}`);
      for (const comp of components) {
        const cs = comp.system || {};
        const meta = [
          cs.power ? `Энергия: ${cs.power}` : "",
          cs.space ? `Место: ${cs.space}` : "",
          cs.condition && cs.condition !== "operational" ? `Сост.: ${cs.condition}` : ""
        ].filter(Boolean).join(" · ");
        flow.drawEntry({
          title: comp.name,
          badge: cs.category || cs.slot || "Модуль",
          badgeAccent: Boolean(cs.condition && cs.condition !== "operational"),
          meta,
          desc: sanitizeCardText(cs.effect || cs.description, 190),
          leftRule: true,
          maxLines: 4
        });
      }
    }

    if (officers.length) {
      flow.maybeBalanceToRightCol(officers.length * 60 + 50);
      flow.drawColSection("Командный Состав", `Постов: ${officers.length}`);
      for (const ofr of officers) {
        flow.drawEntry({
          title: ofr.name || ofr.actorName || "Офицер",
          badge: ofr.role || ofr.position || "Пост",
          desc: sanitizeCardText(ofr.notes || ofr.bonus || "", 140),
          maxLines: 2
        });
      }
    }

    if (cargos.length) {
      flow.drawColSection("Трюмы и Грузы", `Позиций: ${cargos.length}`);
      cargos.forEach((cg, idx) => {
        const qty = Number(cg.system?.quantity) > 1 ? ` ×${Number(cg.system.quantity)}` : "";
        const val = cg.system?.value ? `${cg.system.value}` : "—";
        flow.drawGearRow(`${cg.name}${qty}`, val, idx);
      });
    }

    if (distortions.length) {
      flow.drawColSection("Искажения Варпа", `Всего: ${distortions.length}`);
      for (const d of distortions) {
        const title = typeof d === "string" ? d : (d.name || d.title || "Искажение");
        const desc = typeof d === "string" ? "" : sanitizeCardText(d.effect || d.description || "", 180);
        flow.drawEntry({ title, badge: "ВАРП", badgeAccent: true, desc, maxLines: 3 });
      }
    }

    flow.finish();

    if (cleanNotes) {
      const c = pg.getCtx();
      c.font = `400 13.5px ${F_SERIF}`;
      const noteLines = wrapTextLines(c, cleanNotes, CONTENT_W - 92, 40);
      pg.drawCalloutBox("Корабельный Журнал и Заметки", [], noteLines);
    }
  }
}

// ═══════════════════════════════════════════════════════════════════════════
//  2. БОЕВАЯ ТЕХНИКА (`vehicle`)
// ═══════════════════════════════════════════════════════════════════════════
export function renderVehiclePdfContent({ pg, createFlow, pal, art, actor }) {
  const sys = actor?.system || {};
  const items = actorItemsArray(actor);
  const arm = sys.armour || {};
  const st = sys.structure || {};
  const ch = sys.chassis || {};
  const vs = sys.voidShields || {};

  drawCustomMasthead(pg, pal, art, {
    name: String(actor?.name || "Боевая Техника"),
    seal: "DOOMBC · БОЕВАЯ ТЕХНИКА",
    passport: [
      ["Класс техники", sys.vehicleClass || "—"],
      ["Тип машины", VEH_TYPE_RU[sys.vehicleType] || sys.vehicleType || "—"],
      ["Фракция", [sys.faction, sys.subfaction].filter(Boolean).join(" · ") || "—"],
      ["Шасси / Размер", `${CHASSIS_RU[ch.type] || ch.type || "—"} · Разм. ${Number(sys.size) || 4}`],
      ["Командир", sys.commander || "—"],
      ["Габариты / Происх.", sys.dimensions || sys.origin || "—"]
    ]
  });

  drawStatStrip(pg, pal, [
    { label: "Фронт", value: Number(arm.front) || 0, sub: "броня" },
    { label: "Борт", value: Number(arm.side) || 0, sub: "броня" },
    { label: "Корма", value: Number(arm.rear) || 0, sub: "броня" },
    { label: "Целостность", value: `${Number(st.value) || 0}/${Number(st.max) || 0}`, sub: Number(st.critical) > 0 ? `Крит ${st.critical}` : "исправна", accent: Number(st.critical) > 0 },
    { label: "Скорость", value: Number(ch.spd) || 0, sub: Number(ch.spdDamage) > 0 ? `−${ch.spdDamage} повр.` : "такт." },
    { label: "Манёвр.", value: `${Number(sys.manoeuvrability) >= 0 ? "+" : ""}${Number(sys.manoeuvrability) || 0}` },
    { label: "Оператор", value: `${Number(sys.operate) >= 0 ? "+" : ""}${Number(sys.operate) || 0}` },
    { label: "Щиты / БК", value: Number(vs.max) > 0 ? `${Number(vs.count) || 0}/${Number(vs.max)}` : `${Number(sys.ammoReloads) || 0}`, sub: Number(vs.max) > 0 ? "пуст. щиты" : "перезар." }
  ], { title: "Бронирование и Ходовые Показатели", subtitle: sys.openTopped ? "Открытая рубка" : "Закрытый корпус" });

  const stations = Array.isArray(sys.stations) ? sys.stations.filter(Boolean) : [];
  const dmgStates = Array.isArray(sys.damageStates) ? sys.damageStates.filter(Boolean) : [];
  const leftRows = [
    ["Высота / Положение", ALTITUDE_RU[sys.altitude] || sys.altitude || "На земле"],
    ["Маневренный статус", sys.manoeuvreStatus || "Штатный"],
    ["Раундов пожара", Number(sys.fireRounds) || 0],
    ["Сила шасси (шагоход)", Number(ch.strength) > 0 ? `${ch.strength}${Number(ch.unnaturalS) > 0 ? ` (Сверх +${ch.unnaturalS})` : ""}` : "—"],
    ["Запас боекомплекта", `${Number(sys.ammoReloads) || 0} перезар.`]
  ];
  const rightRows = [];
  if (sys.dreadnought?.enabled) {
    rightRows.push(
      ["Саркофаг Дредноута", `Броня ${Number(sys.dreadnought.sarcophagus) || 10}`],
      ["Рассудок Древнего", `${Number(sys.dreadnought.sanity) || 0} / ${Number(sys.dreadnought.sanityMax) || 50}`],
      ["Стазис-сон", sys.dreadnought.hibernating ? "Гибернация" : "Пробуждён"]
    );
  }
  if (sys.daemonShell?.enabled) {
    rightRows.push(
      ["Демоническая оболочка", sys.daemonShell.god || "Хаос"],
      [sys.daemonShell.resourceLabel || "Ресурс", `${Number(sys.daemonShell.resourceValue) || 0} / ${Number(sys.daemonShell.resourceMax) || 0}`]
    );
  }
  if (stations.length) {
    stations.slice(0, 4).forEach(stItem => {
      rightRows.push([stItem.role || stItem.name || "Пост", stItem.crewName || stItem.weapon || "Экипаж"]);
    });
  }
  if (!rightRows.length) {
    rightRows.push(
      ["Позиции экипажа", "Стандартный расчёт"],
      ["Повреждения узлов", dmgStates.length ? `${dmgStates.length} активн.` : "Нет критических"]
    );
  }
  drawTwoPanelGrid(pg, pal,
    { title: "Боевой Статус Машины", subtitle: sys.book || "", rows: leftRows },
    { title: sys.dreadnought?.enabled ? "Саркофаг и Экипаж" : "Расчёт и Особые Системы", rows: rightRows }
  );

  // Вооружение техники
  const vehWeapons = items.filter(i => i.type === "weapon");
  const wCards = vehWeapons.map(w => {
    const ws = w.system || {};
    const props = (ws.weaponProps || []).map(_formatVehProp).filter(Boolean).join(", ");
    return {
      name: w.name,
      badge: ws.mount || ws.arc || ws.weaponClass || "Установка",
      stats: [
        ["Дальн.", ws.range || "—"],
        ["Скор.", ws.rof || "—"],
        ["Урон", ws.damage || "—"],
        ["Проб.", ws.penetration ?? 0],
        ["Маг.", ws.clip?.max ? `${ws.clip.value ?? ws.clip.max}/${ws.clip.max}` : "—"]
      ],
      note: props || sanitizeCardText(ws.description, 100) || "Штатное орудие техники"
    };
  });
  drawHeavyWeaponCards(pg, pal, "Вооружение Боевой Машины", wCards);

  const traits = items.filter(i => i.type === "vehicleTrait" || i.type === "trait");
  const gear = items.filter(i => i.type === "vehicleGear" || i.type === "gear");
  const rules = [
    ...(Array.isArray(sys.specialRules) ? sys.specialRules : []),
    ...(Array.isArray(sys.factionRules) ? sys.factionRules : [])
  ].filter(Boolean);
  const cleanLore = stripHtml(sys.lore);
  const cleanNotes = stripHtml(sys.notes);

  if (traits.length || gear.length || rules.length || sys.traits || cleanLore || cleanNotes) {
    if (pg.getPageCount() === 1 && pg.getY() > 1250) pg.newPage(false);
    const flow = createFlow(pg, pal);
    if (traits.length || sys.traits) {
      flow.drawColSection("Черты Техники", `Всего: ${traits.length}`);
      if (sys.traits) flow.drawCompactNote("Встроенные черты", sanitizeCardText(sys.traits, 260));
      for (const tr of traits) {
        flow.drawEntry({
          title: tr.name,
          desc: sanitizeCardText(tr.system?.description || tr.system?.effect, 190),
          leftRule: true,
          maxLines: 4
        });
      }
    }
    if (rules.length) {
      flow.maybeBalanceToRightCol(rules.length * 64 + gear.length * 56 + 60);
      flow.drawColSection("Специальные Правила", `Всего: ${rules.length}`);
      for (const rl of rules) {
        const title = typeof rl === "string" ? rl : (rl.name || rl.title || "Правило");
        const desc = typeof rl === "string" ? "" : sanitizeCardText(rl.text || rl.description || rl.effect || "", 200);
        flow.drawEntry({ title, desc, maxLines: 4 });
      }
    }
    if (gear.length) {
      flow.drawColSection("Оборудование и Модули", `Всего: ${gear.length}`);
      for (const g of gear) {
        flow.drawEntry({
          title: g.name,
          desc: sanitizeCardText(g.system?.description || g.system?.effect, 170),
          maxLines: 3
        });
      }
    }
    flow.finish();

    const combinedText = [cleanLore, cleanNotes].filter(Boolean).join("\n\n");
    if (combinedText) {
      const c = pg.getCtx();
      c.font = `400 13.5px ${F_SERIF}`;
      const noteLines = wrapTextLines(c, combinedText, CONTENT_W - 92, 40);
      pg.drawCalloutBox("Архив и Технические Заметки", [], noteLines);
    }
  }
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
  const items = actorItemsArray(actor);
  const name = String(actor?.name || pdfTypeTitleOf(type));
  const titleLabel = pdfTypeTitleOf(type);

  let bodyInner = "";
  if (type === "ship") {
    const ch = sys.chars || {};
    const hi = sys.hullIntegrity || {};
    const crew = sys.crew || {};
    const comps = items.filter(i => i.type === "component");
    const weaps = items.filter(i => i.type === "weapon" || i.type === "torpedo" || i.type === "smallCraft");
    bodyInner = `
      <div class="name-row"><h1 class="char-name">${esc(name)}</h1><span class="seal">${esc(theme.seal)}</span></div>
      <div class="passport">
        <div class="pf"><label>Класс</label><span>${esc(sys.shipClass || "—")}</span></div>
        <div class="pf"><label>Тип</label><span>${esc(SHIP_TYPE_RU[sys.shipType] || sys.shipType || "—")}</span></div>
        <div class="pf"><label>Капитан</label><span>${esc(sys.captain || "—")}</span></div>
      </div>
      <div class="statblock"><table class="sb-table"><thead><tr><th>Скорость</th><th>Манёвр</th><th>Обнаруж.</th><th>Щиты</th><th>Броня</th><th>Турели</th><th>Корпус</th><th>Экипаж</th></tr></thead>
      <tbody><tr><td><div class="sb-val">${Number(ch.speed) || 0}</div></td><td><div class="sb-val">${Number(ch.manoeuvrability) || 0}</div></td><td><div class="sb-val">${Number(ch.detection) || 0}</div></td><td><div class="sb-val">${Number(ch.voidShields) || 0}</div></td><td><div class="sb-val">${Number(ch.armour) || 0}</div></td><td><div class="sb-val">${Number(ch.turretRating) || 0}</div></td><td><div class="sb-val">${Number(hi.value) || 0}/${Number(hi.max) || 0}</div></td><td><div class="sb-val">${Number(crew.population ?? 100)}%</div></td></tr></tbody></table></div>
      <div class="ribbon">Бортовое Вооружение <small>${weaps.length}</small></div>
      <div class="w-grid">${weaps.map(w => `<div class="wcard"><div class="wcard-h"><b>${esc(w.name)}</b><small>${esc(w.system?.slot || w.type)}</small></div><div class="wcard-props">${esc(sanitizeCardText(w.system?.damage || w.system?.description || "—", 120))}</div></div>`).join("") || `<div class="muted">Орудия не установлены.</div>`}</div>
      <div class="ribbon">Компоненты Корабля <small>${comps.length}</small></div>
      <div class="w-grid">${comps.map(cp => `<div class="wcard"><div class="wcard-h"><b>${esc(cp.name)}</b><small>${esc(cp.system?.category || "")}</small></div><div class="wcard-props">${esc(sanitizeCardText(cp.system?.effect || cp.system?.description || "—", 140))}</div></div>`).join("") || `<div class="muted">Компоненты не указаны.</div>`}</div>`;
  } else if (type === "vehicle") {
    const arm = sys.armour || {}, st = sys.structure || {}, ch = sys.chassis || {};
    const weaps = items.filter(i => i.type === "weapon");
    bodyInner = `
      <div class="name-row"><h1 class="char-name">${esc(name)}</h1><span class="seal">${esc(theme.seal)}</span></div>
      <div class="passport">
        <div class="pf"><label>Класс</label><span>${esc(sys.vehicleClass || "—")}</span></div>
        <div class="pf"><label>Тип</label><span>${esc(VEH_TYPE_RU[sys.vehicleType] || sys.vehicleType || "—")}</span></div>
        <div class="pf"><label>Фракция</label><span>${esc(sys.faction || "—")}</span></div>
      </div>
      <div class="statblock"><table class="sb-table"><thead><tr><th>Фронт</th><th>Борт</th><th>Корма</th><th>Целостн.</th><th>Скорость</th><th>Манёвр</th><th>Оператор</th><th>Размер</th></tr></thead>
      <tbody><tr><td><div class="sb-val">${Number(arm.front) || 0}</div></td><td><div class="sb-val">${Number(arm.side) || 0}</div></td><td><div class="sb-val">${Number(arm.rear) || 0}</div></td><td><div class="sb-val">${Number(st.value) || 0}/${Number(st.max) || 0}</div></td><td><div class="sb-val">${Number(ch.spd) || 0}</div></td><td><div class="sb-val">${Number(sys.manoeuvrability) || 0}</div></td><td><div class="sb-val">${Number(sys.operate) || 0}</div></td><td><div class="sb-val">${Number(sys.size) || 4}</div></td></tr></tbody></table></div>
      <div class="ribbon">Вооружение Техники <small>${weaps.length}</small></div>
      <div class="w-grid">${weaps.map(w => `<div class="wcard"><div class="wcard-h"><b>${esc(w.name)}</b><small>${esc(w.system?.mount || w.system?.weaponClass || "")}</small></div><div class="wcard-props">${esc(w.system?.damage || "—")} · Проб. ${Number(w.system?.penetration) || 0}</div></div>`).join("") || `<div class="muted">Вооружение не установлено.</div>`}</div>`;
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
