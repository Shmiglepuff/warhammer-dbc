// module/apps/character-pdf-bc-p1-sections.mjs
// Примитивы и секции тела Страницы 1 листа персонажа Black Crusade / DoomBC:
// подписи, рамки, кликабельные значки (i), таблица Навыков, Таланты и Черты,
// нижняя антрацитовая врезка Способностей Космодесантника / Происхождения.

import { CHARACTERISTICS } from "../constants/characteristics.mjs";
import { SKILLS_DEF, GROUP_SKILLS_DEF, ruSpecialty } from "../constants/skills.mjs";
import {
  RANK_LEVEL,
  F_SC, F_SERIF, F_COND, F_NUM,
  sanitizeCardText, fitSingleLine, wrapTextLines
} from "./character-pdf-assets.mjs";
import { MARGIN_X, CONTENT_W } from "./character-pdf-sheet-p1.mjs";

export const CONDITION_LABELS_RU = Object.freeze({
  bleeding: "Кровотечение", haemorrhaging: "Кровопотеря", stunned: "Оглушён",
  fatigued: "Утомлён", poisoned: "Отравлен", prone: "Сбит с ног",
  unconscious: "Без сознания", blinded: "Ослеплён", deafened: "Оглох",
  burning: "Горит", radiation: "Радиация", pinned: "Подавлен",
  frenzied: "Ярость", helpless: "Беспомощен", stupor: "Ступор", nullField: "Нуль-поле"
});

const SPACE_MARINE_ORGANS = Object.freeze([
  ["Второе сердце / Оссмодула / Бископея", "Черты Сверхъестественная Сила и Стойкость (+4)."],
  ["Орган Ларрамана / Каталептич. узел", "Шанс смерти от кровопотери 5%; нет штрафов за бодрствование."],
  ["Преомнор / Оолитическая почка", "+20 и переброс Стойкости против проглоченных ядов и Токсина."],
  ["Омофагия / Нейроглоттис", "Поедание плоти даёт навык; определение яда на вкус (+10 Выслеж.)."],
  ["Мульти-лёгкое / Мукраноид", "Переброс Стойкости против удушья, температур и +30 против газов."],
  ["Окулюбе / Ухо Лимана / Сус-ан", "Обострённые чувства (Зрение, Слух), +10 Бдительность; анабиоз."],
  ["Железа Бетчера", "Кислотный плевок: 3 м, 1d5, Проб. 4, Токсичное (3+ СУ: ослепл. 1d5 р.)."],
  ["Чёрный Панцирь / Прогеноиды", "В силовой броне нет бонуса врагу за размер; геносемя (Медика)."]
]);

const LEFT_SKILLS_PLAN = Object.freeze([
  { kind: "single", key: "acrobatics" },
  { kind: "single", key: "athletics" },
  { kind: "single", key: "awareness" },
  { kind: "single", key: "charm" },
  { kind: "single", key: "command" },
  { kind: "single", key: "commerce" },
  { kind: "group",  key: "commonLore" },
  { kind: "single", key: "deceive" },
  { kind: "single", key: "dodge" },
  { kind: "group",  key: "forbiddenLore" },
  { kind: "single", key: "inquiry" },
  { kind: "single", key: "intimidate" },
  { kind: "group",  key: "linguistics" },
  { kind: "single", key: "logic" }
]);

const RIGHT_SKILLS_PLAN = Object.freeze([
  { kind: "single", key: "medicae" },
  { kind: "group",  key: "navigation" },
  { kind: "group",  key: "operate" },
  { kind: "single", key: "parry" },
  { kind: "single", key: "psyniscience" },
  { kind: "group",  key: "scholasticLore" },
  { kind: "single", key: "scrutiny" },
  { kind: "single", key: "security" },
  { kind: "single", key: "sleightOfHand" },
  { kind: "single", key: "stealth" },
  { kind: "single", key: "survival" },
  { kind: "single", key: "techUse" },
  { kind: "group",  key: "trade" }
]);

/**
 * Аккуратно форматирует двуязычные имена вида `"English / Русский"`:
 * если полная строка влезает в `maxW`, оставляет её; иначе берёт чистую русскую часть.
 */
export function smartBilingualTitle(ctx, rawName, maxW, suffix = "") {
  const full = `${String(rawName || "").trim()}${suffix}`;
  if (!full) return "";
  if (!ctx || ctx.measureText(full).width <= maxW) return full;
  const parts = String(rawName || "").split(/\s*\/\s*/);
  if (parts.length >= 2) {
    const ruPart = parts.find(p => /[А-Яа-яЁё]/.test(p)) || parts[parts.length - 1];
    const clean = `${ruPart.trim()}${suffix}`;
    return fitSingleLine(ctx, clean, maxW);
  }
  return fitSingleLine(ctx, full, maxW);
}

/** Единый ключ якоря для связывания кликабельного элемента на стр. 1–2 с его карточкой в Справочнике. */
export function makeAnchorKey(kind, name) {
  return `${String(kind || "item")}:${String(name || "").trim().toLowerCase()}`;
}

/**
 * Тёплая карточка с тенью, органично сидящая прямо на золотистом пергаменте DoomBC
 * (никаких холодных серых или белых прямоугольных «наклеек»!).
 */
export function drawBcDropBox(ctx, x, y, w, h, { fill = null, stroke = "#261d14", lineWidth = 1.8, shadow = true, isPrint = false } = {}) {
  ctx.save();
  if (shadow) {
    ctx.fillStyle = isPrint ? "rgba(24, 18, 12, 0.14)" : "rgba(32, 22, 12, 0.28)";
    ctx.fillRect(x + 4, y + 4, w, h);
  }
  ctx.fillStyle = fill || (isPrint ? "#ffffff" : "rgba(248, 240, 220, 0.72)");
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lineWidth;
  ctx.strokeRect(x, y, w, h);
  ctx.restore();
}

/** Рисует хорошо заметный значок «ⓘ» для кликабельных элементов с описанием. */
export function drawInfoBadge(ctx, cx, cy, pal) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, 8, 0, Math.PI * 2);
  ctx.fillStyle = pal.isPrint ? "#f0ede4" : "rgba(124, 26, 28, 0.16)";
  ctx.fill();
  ctx.strokeStyle = pal.isPrint ? "#5e4f3c" : "rgba(124, 26, 28, 0.72)";
  ctx.lineWidth = 1.25;
  ctx.stroke();
  ctx.fillStyle = pal.isPrint ? "#3d3124" : "#7c1a1c";
  ctx.font = `700 11.5px ${F_SERIF}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("i", cx, cy + 0.5);
  ctx.restore();
}

/** Рисует крупное подчёркнутое поле бланка: `МЕТКА: значение______`. */
export function drawBcUnderlineField(ctx, x, y, w, label, value, { labelFont = `700 13px ${F_SC}`, valFont = `700 16px ${F_SERIF}` } = {}) {
  ctx.save();
  ctx.fillStyle = "#221a12";
  ctx.font = labelFont;
  ctx.textAlign = "left";
  const lbl = String(label || "").toUpperCase();
  ctx.fillText(lbl, x, y);
  const lw = ctx.measureText(lbl).width + 6;
  const lineX = x + lw;
  const lineW = Math.max(24, w - lw);

  ctx.strokeStyle = "rgba(34, 26, 18, 0.72)";
  ctx.lineWidth = 1.15;
  ctx.beginPath();
  ctx.moveTo(lineX, y + 3);
  ctx.lineTo(x + w, y + 3);
  ctx.stroke();

  if (value) {
    ctx.fillStyle = "#140f0a";
    ctx.font = valFont;
    ctx.fillText(fitSingleLine(ctx, String(value), lineW - 4), lineX + 4, y - 1);
  }
  ctx.restore();
}

function _skillRankLevel(rank) {
  return RANK_LEVEL[rank] ?? 0;
}

/** Крупная читаемая строка навыка с 4 квадратными чекбоксами и целью броска. */
function _drawSkillCheckboxRow(ctx, x, y, w, { label, rank = "untrained", target = null, isSub = false, isGroupHead = false }) {
  const lvl = _skillRankLevel(rank);
  const boxSz = 12.5;
  const boxStep = 18;
  const boxesW = boxStep * 3 + boxSz;
  const boxesX = x + w - boxesW - 2;
  const textMaxW = boxesX - x - (target !== null ? 36 : 8);

  if (!isGroupHead) {
    ctx.strokeStyle = isSub ? "rgba(38, 28, 18, 0.56)" : "rgba(38, 28, 18, 0.24)";
    ctx.lineWidth = isSub ? 1.0 : 0.75;
    ctx.beginPath();
    ctx.moveTo(x + (isSub ? 12 : 0), y + 5);
    ctx.lineTo(boxesX - 6, y + 5);
    ctx.stroke();
  }

  ctx.fillStyle = isGroupHead ? "#140f0a" : (lvl > 0 ? "#140f0a" : "#3d3225");
  ctx.font = `${(isGroupHead || lvl > 0) ? 700 : 400} ${isSub ? 14 : 15}px ${F_SERIF}`;
  ctx.textAlign = "left";
  if (label) {
    ctx.fillText(fitSingleLine(ctx, label, Math.max(40, textMaxW)), x + (isSub ? 14 : 0), y);
  }

  if (target !== null && lvl > 0) {
    ctx.fillStyle = "#7c181a";
    ctx.font = `700 14px ${F_NUM}`;
    ctx.textAlign = "right";
    ctx.fillText(String(target), boxesX - 6, y);
    ctx.textAlign = "left";
  }

  if (!isGroupHead) {
    for (let i = 0; i < 4; i++) {
      const bx = boxesX + i * boxStep;
      const by = y - boxSz + 1.5;
      ctx.fillStyle = i < lvl ? "#1e1711" : "rgba(252, 246, 232, 0.75)";
      ctx.fillRect(bx, by, boxSz, boxSz);
      ctx.strokeStyle = "#1c1610";
      ctx.lineWidth = 1.4;
      ctx.strokeRect(bx, by, boxSz, boxSz);
    }
  }
}

/**
 * Строит список строк навыков для колонки: все базовые навыки + РЕАЛЬНО изученные
 * групповые специализации (без раздувания колонки десятками пустых слотов — благодаря
 * чему каждый навык печатается крупным, комфортным 15px шрифтом!).
 */
function _buildSkillColumnRows(plan, sys, charMetrics) {
  const rows = [];
  for (const item of plan) {
    if (item.kind === "single") {
      const def = SKILLS_DEF[item.key];
      if (!def) continue;
      const sk = sys.skills?.[item.key] || {};
      const abbr = CHARACTERISTICS[def.char]?.abbr || def.char;
      const ch = charMetrics[def.char] || { total: 0 };
      const lvl = _skillRankLevel(sk.rank);
      const rankBon = lvl > 0 ? (lvl - 1) * 10 : -20;
      const target = (Number.isFinite(Number(sk.total)) && Number(sk.total) > 0) ? Number(sk.total) : (ch.total + rankBon);
      rows.push({ label: `${def.label} (${abbr})`, rank: sk.rank || "untrained", target, isSub: false, isGroupHead: false });
    } else {
      const def = GROUP_SKILLS_DEF[item.key];
      if (!def) continue;
      const abbr = CHARACTERISTICS[def.char]?.abbr || def.char;
      const entries = (Array.isArray(sys.groupSkills?.[item.key]) ? sys.groupSkills[item.key] : []).filter(Boolean);
      if (!entries.length) {
        // Неизученный групповой навык занимает всего 1 компактную строку с † и чекбоксами
        rows.push({ label: `${def.label} (${abbr})†`, rank: "untrained", target: null, isSub: false, isGroupHead: false });
      } else {
        rows.push({ label: `${def.label} (${abbr})†`, rank: "untrained", target: null, isSub: false, isGroupHead: true });
        for (const e of entries) {
          const chKey = e.char || def.char;
          const ch = charMetrics[chKey] || { total: 0 };
          const r = e.rank || "knows";
          const lvl = _skillRankLevel(r);
          const target = (Number.isFinite(Number(e.total)) && Number(e.total) > 0) ? Number(e.total) : (ch.total + Math.max(0, lvl - 1) * 10);
          const spec = ruSpecialty(e.name || e.specialty || "");
          rows.push({ label: spec || "—", rank: r, target, isSub: true, isGroupHead: false });
        }
      }
    }
  }
  return rows;
}

function _drawVerticalRankHeaders(ctx, x, y, w) {
  const boxSz = 12.5;
  const boxStep = 18;
  const boxesW = boxStep * 3 + boxSz;
  const boxesX = x + w - boxesW - 2;
  const labels = ["Изуч.", "+10", "+20", "+30"];
  ctx.save();
  ctx.fillStyle = "#2b2116";
  ctx.font = `700 11.5px ${F_COND}`;
  labels.forEach((txt, i) => {
    const cx = boxesX + i * boxStep + boxSz / 2;
    ctx.save();
    ctx.translate(cx + 3, y);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = "left";
    ctx.fillText(txt, 0, 0);
    ctx.restore();
  });
  ctx.restore();
}

/** Левая 2-колоночная таблица «НАВЫКИ» на Странице 1. */
export function drawBcPage1SkillsColumn(ctx, sys, charMetrics, { bodyY, darkBoxY, skillsTotalW, skColGap, skColW }) {
  ctx.fillStyle = "#18120c";
  ctx.font = `700 23px ${F_SC}`;
  ctx.textAlign = "center";
  ctx.fillText("НАВЫКИ", MARGIN_X + skillsTotalW / 2, bodyY + 18);
  ctx.textAlign = "left";

  const leftRows = _buildSkillColumnRows(LEFT_SKILLS_PLAN, sys, charMetrics);
  const rightRows = _buildSkillColumnRows(RIGHT_SKILLS_PLAN, sys, charMetrics);
  const maxSkillRows = Math.max(leftRows.length, rightRows.length, 20);
  const skStartY = bodyY + 68;
  const availSkH = darkBoxY - skStartY - 26;
  const skRowH = Math.min(35, Math.max(25.5, availSkH / maxSkillRows));

  _drawVerticalRankHeaders(ctx, MARGIN_X, skStartY - 16, skColW);
  _drawVerticalRankHeaders(ctx, MARGIN_X + skColW + skColGap, skStartY - 16, skColW);

  leftRows.forEach((r, idx) => _drawSkillCheckboxRow(ctx, MARGIN_X, skStartY + idx * skRowH, skColW, r));
  rightRows.forEach((r, idx) => _drawSkillCheckboxRow(ctx, MARGIN_X + skColW + skColGap, skStartY + idx * skRowH, skColW, r));

  ctx.fillStyle = "#4d3e2b";
  ctx.font = `italic 12px ${F_SERIF}`;
  ctx.fillText("† Групповой навык (требует специализацию)", MARGIN_X, darkBoxY - 10);
}

/** Правая широкая 1-колоночная секция «ТАЛАНТЫ И ЧЕРТЫ» с кликабельными ⓘ и плашкой перелива. */
export function drawBcPage1TalentsSection(ctx, pg, pal, items, { bodyY, darkBoxY, talX, talW }) {
  const rawTalents = items.filter(i => i.type === "talent");
  const rawTraits = items.filter(i => i.type === "trait" || i.type === "ability");
  // Сначала ставим Черты/Способности (самые важные в бою), затем Таланты — все в крупном читаемом шрифте!
  const allTalEntries = [
    ...rawTraits.map(t => {
      const rt = (t.system?.hasRating && !String(t.name).includes("(")) ? ` (${t.system.rating})` : "";
      return {
        kind: "trait",
        rawName: t.name,
        suffix: rt,
        badge: t.type === "ability" ? "Способность" : "Черта",
        desc: sanitizeCardText(t.system?.benefit || t.system?.description, 520),
        anchorKey: makeAnchorKey("trait", t.name)
      };
    }),
    ...rawTalents.map(t => {
      const sp = t.system?.specialization ? ` (${t.system.specialization})` : "";
      const tr = Number(t.system?.tier) > 0 ? ` [Ур.${t.system.tier}]` : "";
      return {
        kind: "talent",
        rawName: t.name,
        suffix: `${sp}${tr}`,
        badge: Number(t.system?.tier) > 0 ? `Талант · Ур.${t.system.tier}` : "Талант",
        desc: sanitizeCardText(t.system?.benefit || t.system?.description, 520),
        anchorKey: makeAnchorKey("talent", t.name)
      };
    })
  ];

  ctx.fillStyle = "#18120c";
  ctx.font = `700 23px ${F_SC}`;
  ctx.textAlign = "center";
  ctx.fillText("ТАЛАНТЫ И ЧЕРТЫ", talX + talW / 2, bodyY + 18);
  if (allTalEntries.length) {
    ctx.fillStyle = "#5c3f26";
    ctx.font = `italic 12.5px ${F_SERIF}`;
    ctx.fillText(`Всего: ${allTalEntries.length} · клик по строке или (i) раскрывает описание`, talX + talW / 2, bodyY + 35);
  }
  ctx.textAlign = "left";

  ctx.strokeStyle = "rgba(38, 28, 18, 0.28)";
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(talX - 11, bodyY + 28);
  ctx.lineTo(talX - 11, darkBoxY - 14);
  ctx.stroke();

  const talTopY = bodyY + 60;
  const hasOverflow = allTalEntries.length > 26;
  const talAvailH = darkBoxY - talTopY - (hasOverflow ? 42 : 16);
  const talRowH = 31;
  const talRowsCount = Math.max(18, Math.floor(talAvailH / talRowH));
  const shownCount = Math.min(allTalEntries.length, talRowsCount);

  for (let r = 0; r < talRowsCount; r++) {
    const ly = talTopY + r * talRowH;
    const entry = allTalEntries[r] || null;

    ctx.strokeStyle = "rgba(38, 28, 18, 0.44)";
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(talX, ly + 5);
    ctx.lineTo(talX + talW, ly + 5);
    ctx.stroke();

    if (entry) {
      const hasDesc = Boolean(entry.desc);
      const textW = talW - (hasDesc ? 26 : 6);
      ctx.fillStyle = entry.kind === "trait" ? "#5c1718" : "#16110c";
      ctx.font = `700 15px ${F_SERIF}`;
      const prefixMark = entry.kind === "trait" ? "◆ " : "";
      const prefixW = prefixMark ? ctx.measureText(prefixMark).width : 0;
      const compactName = String(entry.rawName || "")
        .replace(/\s*\(Элитный архетип:[^)]+\)/gi, "")
        .replace(/^Элитный архетип:\s*/i, "Элита: ")
        .replace(/^Происхождение:\s*/i, "");
      const displayTitle = `${prefixMark}${smartBilingualTitle(ctx, compactName, textW - prefixW, entry.suffix)}`;
      ctx.fillText(displayTitle, talX + 2, ly);

      if (hasDesc) {
        drawInfoBadge(ctx, talX + talW - 10, ly - 4.5, pal);
        pg.registerInteractive({
          pageIdx: 0,
          x: talX,
          y: ly - 17,
          w: talW,
          h: talRowH - 3,
          infoX: talX + talW - 22,
          infoW: 22,
          title: `${entry.rawName}${entry.suffix}`,
          badge: entry.badge,
          desc: entry.desc,
          anchorKey: entry.anchorKey
        });
      }
    }
  }

  // Если талантов больше, чем влезает крупным шрифтом на стр. 1 → стильная кликабельная плашка перехода к Справочнику!
  if (allTalEntries.length > shownCount) {
    const restCount = allTalEntries.length - shownCount;
    const bx = talX;
    const by = darkBoxY - 36;
    const bw = talW;
    const bh = 27;
    ctx.save();
    ctx.fillStyle = pal.isPrint ? "#f2efe7" : "rgba(96, 26, 26, 0.16)";
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = pal.isPrint ? "#5a4d3c" : "#7c1c1d";
    ctx.lineWidth = 1.25;
    ctx.strokeRect(bx, by, bw, bh);
    ctx.fillStyle = pal.isPrint ? "#2b2116" : "#6c1618";
    ctx.font = `700 13.5px ${F_COND}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(`+ ЕЩЁ ${restCount} ТАЛАНТОВ И ПОЛНЫЕ ОПИСАНИЯ → СПРАВОЧНИК (СТР. 4) ↗`, bx + bw / 2, by + bh / 2 + 0.5);
    ctx.restore();

    pg.registerPageJump?.({
      pageIdx: 0,
      x: bx, y: by, w: bw, h: bh,
      destPage: 3, destY: 825,
      title: `Открыть все ${allTalEntries.length} талантов и описаний (Стр. 4)`
    });
  }
}

/** Нижняя антрацитовая врезка «Способности Космодесантника / Ключевые способности и импланты». */
export function drawBcPage1FooterBox(ctx, pal, sys, items, { darkBoxY, raceLabel, archetypeStr, elites }) {
  const boxX = MARGIN_X;
  const boxW = CONTENT_W;
  const boxH = 216;
  const isAstartes = sys.race === "astartes"
    || items.some(i => (i.type === "trait" || i.type === "implant") && /Чёрный Панцирь|Black Carapace/i.test(String(i.name || "")));

  ctx.save();
  if (!pal.isPrint) {
    ctx.fillStyle = "rgba(18, 12, 8, 0.36)";
    ctx.fillRect(boxX + 4, darkBoxY + 4, boxW, boxH);
    const darkGrad = ctx.createLinearGradient(0, darkBoxY, 0, darkBoxY + boxH);
    darkGrad.addColorStop(0, "#23201c");
    darkGrad.addColorStop(1, "#141210");
    ctx.fillStyle = darkGrad;
  } else {
    ctx.fillStyle = "#f2efe7";
  }
  ctx.fillRect(boxX, darkBoxY, boxW, boxH);
  ctx.strokeStyle = pal.isPrint ? "#2a2520" : "#c4ae7d";
  ctx.lineWidth = 1.8;
  ctx.strokeRect(boxX + 4, darkBoxY + 4, boxW - 8, boxH - 8);
  ctx.strokeStyle = "#120f0c";
  ctx.lineWidth = 1.6;
  ctx.strokeRect(boxX, darkBoxY, boxW, boxH);

  ctx.strokeStyle = pal.isPrint ? "rgba(42, 37, 32, 0.25)" : "rgba(196, 174, 125, 0.30)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(boxX + boxW / 2, darkBoxY + 38);
  ctx.lineTo(boxX + boxW / 2, darkBoxY + boxH - 14);
  ctx.stroke();

  const boxTitle = isAstartes
    ? "〔 СПОСОБНОСТИ КОСМОДЕСАНТНИКА 〕"
    : "〔 КЛЮЧЕВЫЕ СПОСОБНОСТИ И ИМПЛАНТЫ 〕";
  ctx.fillStyle = pal.isPrint ? "#171411" : "#f5ecd6";
  ctx.font = `700 17.5px ${F_SC}`;
  ctx.textAlign = "center";
  ctx.fillText(boxTitle, boxX + boxW / 2, darkBoxY + 26);
  ctx.textAlign = "left";

  let boxPairs;
  if (isAstartes) {
    boxPairs = SPACE_MARINE_ORGANS;
  } else {
    const impItems = items.filter(i => i.type === "implant" || i.type === "cybernetic");
    const trItems = items.filter(i => i.type === "trait" || i.type === "ability");
    const shortRu = (nm) => {
      const ps = String(nm || "").split(/\s*\/\s*/);
      return ps.length >= 2 ? (ps.find(p => /[А-Яа-яЁё]/.test(p)) || ps[ps.length - 1]).trim() : String(nm || "").trim();
    };
    boxPairs = [
      ...impItems.map(i => [shortRu(i.name), sanitizeCardText(i.system?.effect || i.system?.benefit || i.system?.description || "Установленный имплант.", 115)]),
      ...trItems.map(i => [shortRu(i.name), sanitizeCardText(i.system?.benefit || i.system?.description || "Особая черта персонажа.", 115)])
    ].slice(0, 8);
    if (!boxPairs.length) {
      boxPairs = [
        ["Происхождение", `${raceLabel}${sys.subrace ? ` · ${sys.subrace}` : ""}`],
        ["Архетип и Элитные пути", [archetypeStr, ...elites].filter(Boolean).join(" · ")],
        ["Родной мир / Предсказание", [sys.homeworldName || sys.bio?.homeworld, sys.bio?.divination].filter(Boolean).join(" — ") || "Нет особых записей."]
      ];
    }
  }

  const colGap = 28;
  const colW2 = Math.floor((boxW - 40 - colGap) / 2);
  const half = Math.ceil(boxPairs.length / 2);
  const headClr = pal.isPrint ? "#6c1c1d" : "#e8b44c";
  const bodyClr = pal.isPrint ? "#211c17" : "#f0e8d5";

  for (let col = 0; col < 2; col++) {
    const slice = col === 0 ? boxPairs.slice(0, half) : boxPairs.slice(half);
    const cx = boxX + 20 + col * (colW2 + colGap);
    let cy = darkBoxY + 50;
    for (const [hdr, desc] of slice) {
      if (cy > darkBoxY + boxH - 16) break;
      const prefix = `${hdr}: `;
      ctx.font = `700 13.5px ${F_SERIF}`;
      const pw = ctx.measureText(prefix).width;
      ctx.font = `400 13px ${F_SERIF}`;
      if (pw < colW2 * 0.56) {
        const words = String(desc || "").split(/\s+/).filter(Boolean);
        let line1 = "";
        let wi = 0;
        const avail1 = colW2 - pw;
        while (wi < words.length) {
          const cand = line1 ? `${line1} ${words[wi]}` : words[wi];
          if (ctx.measureText(cand).width <= avail1) { line1 = cand; wi++; }
          else break;
        }
        ctx.fillStyle = headClr;
        ctx.font = `700 13.5px ${F_SERIF}`;
        ctx.fillText(prefix, cx, cy);
        ctx.fillStyle = bodyClr;
        ctx.font = `400 13px ${F_SERIF}`;
        ctx.fillText(line1, cx + pw, cy);
        cy += 17.5;
        const rest = words.slice(wi).join(" ");
        if (rest && cy <= darkBoxY + boxH - 14) {
          const restLines = wrapTextLines(ctx, rest, colW2, 1);
          for (const rl of restLines) {
            if (cy > darkBoxY + boxH - 12) break;
            ctx.fillText(rl, cx, cy);
            cy += 17;
          }
        }
      } else {
        ctx.fillStyle = headClr;
        ctx.font = `700 13.5px ${F_SERIF}`;
        ctx.fillText(fitSingleLine(ctx, prefix, colW2), cx, cy);
        cy += 17;
        if (cy <= darkBoxY + boxH - 14) {
          ctx.fillStyle = bodyClr;
          ctx.font = `400 13px ${F_SERIF}`;
          const ls = wrapTextLines(ctx, desc, colW2, 1);
          for (const l of ls) {
            if (cy > darkBoxY + boxH - 12) break;
            ctx.fillText(l, cx, cy);
            cy += 17;
          }
        }
      }
      cy += 6;
    }
  }
  ctx.restore();
}
