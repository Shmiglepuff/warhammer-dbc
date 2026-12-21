// module/apps/character-pdf-export.mjs
// ═══════════════════════════════════════════════════════════════════════════
//  Экспорт листа персонажа в стиле книги правил DoomBC (PDF 1.4 и печатный A4 HTML).
//  • Встроенное окно предпросмотра показывает 1:1 WYSIWYG A4-страницы прямо
//    из Canvas-движка (без растянутых фонов и расхождений с итоговым PDF) +
//    кеширует страницы для мгновенного скачивания PDF;
//  • `buildCharacterPrintHtml(actor)` — 100% чистая функция (Node + браузер);
//  • НОЛЬ `URL.createObjectURL` и НОЛЬ `new Blob` — прямое сохранение через data: URI!
// ═══════════════════════════════════════════════════════════════════════════

import { CHARACTERISTICS, SKILL_RANKS } from "../constants/characteristics.mjs";
import { SKILLS_DEF, GROUP_SKILLS_DEF, ruSpecialty } from "../constants/skills.mjs";
import { DRUG_CATEGORIES } from "../constants/items.mjs";
import { RACES } from "../constants/races.mjs";
import { ITEM_QUALITY } from "../constants/quality.mjs";
import { CHAOS_PATRONS_MAP } from "../constants/chaos-patron.mjs";
import { BUILTIN_CURRENCIES, readActorWallet, resolveArchivedCurrencyMeta } from "../constants/trade-currencies.mjs";
import { PSY_NATURES, PSY_ACTIONS } from "../constants/psyker.mjs";
import { isPowerArmorForRig } from "../constants/rig.mjs";
import { equippedArmorShieldLabels } from "../constants/drukhari-armor-fields.mjs";
import { esc } from "../helpers/html.mjs";
import { actorItemsArray, fateTerm } from "../helpers/utils.mjs";
import { encodeJpegPagesToPdf, saveFileDialogOrData, saveFileWithoutBlob } from "./pdf-writer.mjs";
import { renderCharacterPdfPages, partitionInventoryItems } from "./character-pdf-canvas.mjs";
import { PDF_EXPORTABLE_ACTOR_TYPES, pdfTypeTitleOf, buildNonCharPrintHtml } from "./actor-pdf-sheets.mjs";
import { groupWeaponsForSheet } from "./character-pdf-sheet-p1.mjs";

export { PDF_EXPORTABLE_ACTOR_TYPES };
import {
  ALIGN_RU, VIRTUE_RU, HIT_ZONES, RANK_LEVEL,
  stripHtml, sanitizeCardText, collectElites, charMetricsOf,
  buildDossierPalette, normalizeDossierMode, resolveSystemAssetUrl
} from "./character-pdf-assets.mjs";

const PREVIEW_MODAL_ID = "wh-character-pdf-preview-modal";

/** Подбирает книжную акцентную палитру DoomBC по расе и мировоззрению персонажа. */
export function resolveDossierTheme(actor) {
  const type = String(actor?.type || "character").trim();
  const sys = actor?.system || {};
  if (type === "ship") return { accent: "#5e1c1b", dark: "#3a1414", soft: "#f3e7c6", seal: "DOOMBC · ПУСТОТНЫЙ КОРАБЛЬ" };
  if (type === "vehicle") return { accent: "#5e1c1b", dark: "#3a1414", soft: "#f3e7c6", seal: "DOOMBC · БОЕВАЯ ТЕХНИКА" };
  if (type === "daemon" || type === "demonPrince") {
    const god = CHAOS_PATRONS_MAP[sys.patronGod || sys.allegiance]?.label || "Хаос";
    const kind = type === "demonPrince" ? "ДЕМОН-ПРИНЦ" : "ДЕМОН";
    return { accent: "#5e1c1b", dark: "#3a1414", soft: "#f3e7c6", seal: `DOOMBC · ${kind} · ${String(god).toUpperCase()}` };
  }
  const race = String(sys.race || "").trim();
  const align = String(sys.alignment || "loyalist").trim();
  const patron = String(sys.patronGod || "undivided").trim();

  if (race === "drukhari") return { accent: "#5e1c1b", dark: "#3a1414", soft: "#f3e7c6", seal: "DOOMBC · КОММОРРАГ" };
  if (race === "ynnari") return { accent: "#5e1c1b", dark: "#3a1414", soft: "#f3e7c6", seal: "DOOMBC · ИННАРИ" };
  if (race === "harlequin") return { accent: "#5e1c1b", dark: "#3a1414", soft: "#f3e7c6", seal: "DOOMBC · АРЛЕКИНЫ" };
  if (race === "exodite" || race === "azuriane") return { accent: "#5e1c1b", dark: "#3a1414", soft: "#f3e7c6", seal: "DOOMBC · АЭЛЬДАРИ" };
  if (align === "heretic") {
    const label = CHAOS_PATRONS_MAP[patron]?.label || "Хаос";
    return { accent: "#5e1c1b", dark: "#3a1414", soft: "#f3e7c6", seal: `DOOMBC · ${String(label).toUpperCase()}` };
  }
  return { accent: "#5e1c1b", dark: "#3a1414", soft: "#f3e7c6", seal: "DOOMBC · ЛИСТ ПЕРСОНАЖА" };
}

function _safePortraitUrl(raw) {
  const s = String(raw || "").trim();
  if (!s || /^(?:javascript|vbscript|data:text\/html)/i.test(s)) return "";
  return s;
}

function _safeFilenameBase(name) {
  const clean = String(name || "character")
    .replace(/[\\/:*?"<>|]+/g, "")
    .replace(/\s+/g, "_")
    .slice(0, 64);
  return clean || "character";
}

function _safeFilename(name) { return `${_safeFilenameBase(name)}-doombc.html`; }
function _safePdfFilename(name) { return `${_safeFilenameBase(name)}-doombc.pdf`; }

function _buildDoomBookFontCss() {
  const u = (f) => resolveSystemAssetUrl(`assets/fonts/${f}`);
  return `
    @font-face { font-family: "WH Cormorant SC"; font-weight: 700; src: url("${u("CormorantSC-normal-700-cyrillic.woff2")}") format("woff2"); }
    @font-face { font-family: "WH Cormorant SC"; font-weight: 700; src: url("${u("CormorantSC-normal-700-latin.woff2")}") format("woff2"); }
    @font-face { font-family: "WH Philosopher"; font-weight: 700; src: url("${u("Philosopher-normal-700-cyrillic.woff2")}") format("woff2"); }
    @font-face { font-family: "WH Philosopher"; font-weight: 700; src: url("${u("Philosopher-normal-700-latin.woff2")}") format("woff2"); }
    @font-face { font-family: "WH PT Serif"; font-weight: 700; src: url("${u("PTSerif-normal-700-cyrillic.woff2")}") format("woff2"); }
    @font-face { font-family: "WH PT Serif"; font-weight: 700; src: url("${u("PTSerif-normal-700-latin.woff2")}") format("woff2"); }
    @font-face { font-family: "WH PT Serif"; font-weight: 400; src: url("${u("PTSerif-normal-400-cyrillic.woff2")}") format("woff2"); }
    @font-face { font-family: "WH PT Serif"; font-weight: 400; src: url("${u("PTSerif-normal-400-latin.woff2")}") format("woff2"); }
    @font-face { font-family: "WH PT Serif"; font-weight: 400; font-style: italic; src: url("${u("PTSerif-italic-400-cyrillic.woff2")}") format("woff2"); }
    @font-face { font-family: "WH PT Sans Narrow"; font-weight: 700; src: url("${u("PTSansNarrow-normal-700-cyrillic.woff2")}") format("woff2"); }
    @font-face { font-family: "WH PT Sans Narrow"; font-weight: 700; src: url("${u("PTSansNarrow-normal-700-latin.woff2")}") format("woff2"); }
    @font-face { font-family: "WH Jura"; font-weight: 500; src: url("${u("Jura-normal-500-cyrillic.woff2")}") format("woff2"); }
    @font-face { font-family: "WH Jura"; font-weight: 500; src: url("${u("Jura-normal-500-latin.woff2")}") format("woff2"); }
  `;
}

function _buildPrintCss(theme, mode = "doombc") {
  const pal = buildDossierPalette(theme, mode);
  const bgUrl = pal.pageBgRel ? resolveSystemAssetUrl(pal.pageBgRel) : "";
  const calloutUrl = pal.calloutBgRel ? resolveSystemAssetUrl(pal.calloutBgRel) : "";
  return `
    ${_buildDoomBookFontCss()}
    @page { size: A4 portrait; margin: 10mm; }
    * { box-sizing: border-box; }
    html, body {
      margin: 0; padding: 0;
      background: ${pal.isPrint ? "#e8e6e0" : "#1c1713"};
      color: ${pal.ink};
      font-family: "WH PT Serif", Georgia, serif;
      font-size: 9.2pt; line-height: 1.32;
    }
    .no-print {
      position: sticky; top: 0; z-index: 20; display: flex; align-items: center; justify-content: space-between;
      gap: 10px; padding: 10px 18px; background: #18130f; color: #f4ebd8;
      border-bottom: 2px solid ${pal.statBarBg}; font-family: "WH PT Sans Narrow", sans-serif;
    }
    .no-print .tb-title { font-family: "WH Cormorant SC", Georgia, serif; font-weight: 700; font-size: 16px; letter-spacing: 0.04em; color: #f4ebd8; }
    .no-print .tb-actions { display: flex; gap: 8px; }
    .no-print button {
      padding: 5px 14px; border: 1px solid #8c804c; border-radius: 2px; background: #2b221a;
      color: #f6eed9; font-weight: 700; font-size: 12.5px; cursor: pointer;
    }
    .no-print button.is-primary { background: ${pal.statBarBg}; border-color: #d9ba73; color: #fff; }

    .book-page {
      position: relative; max-width: 210mm; min-height: 297mm; margin: 14px auto 26px;
      padding: 13mm 13mm 18mm;
      background-color: ${pal.pageBg};
      ${bgUrl ? `background-image: url("${bgUrl}"); background-size: 210mm 297mm; background-repeat: repeat-y; background-position: top center;` : `border: 1.5px solid #8a7e5c;`}
      box-shadow: 0 14px 40px rgba(0, 0, 0, 0.45);
    }
    .panel {
      background: ${pal.vellumFill}; border: 1.4px solid ${pal.line};
      clip-path: polygon(7px 0, calc(100% - 7px) 0, 100% 7px, 100% calc(100% - 7px), calc(100% - 7px) 100%, 7px 100%, 0 calc(100% - 7px), 0 7px);
    }
    .ribbon {
      display: flex; justify-content: space-between; align-items: center; padding: 4px 11px;
      background: ${pal.statBarBg}; color: ${pal.statBarText}; border-bottom: 1.5px solid #c7a866;
      font-family: "WH Cormorant SC", Georgia, serif; font-size: 11.5pt; font-weight: 700; letter-spacing: 0.05em; text-transform: uppercase;
    }
    .ribbon small { font-family: "WH PT Sans Narrow", sans-serif; font-size: 8.6pt; font-weight: 700; color: ${pal.ribbonSubText}; letter-spacing: 0.02em; text-transform: none; }

    .masthead { display: grid; grid-template-columns: 98px 1fr; gap: 14px; align-items: start; margin-bottom: 10px; }
    .masthead.no-img { grid-template-columns: 1fr; }
    .portrait { width: 98px; height: 126px; object-fit: cover; border: 2px solid ${pal.line}; outline: 1px solid #c7a866; outline-offset: -4px; display: block; }
    .name-row { display: flex; justify-content: space-between; align-items: baseline; border-bottom: 2px solid ${pal.crimsonRule}; padding-bottom: 3px; margin-bottom: 6px; }
    .char-name { margin: 0; font-family: "WH Cormorant SC", Georgia, serif; font-size: 24pt; font-weight: 700; line-height: 1.02; color: ${pal.ink}; }
    .seal { font-family: "WH PT Sans Narrow", sans-serif; font-size: 8.2pt; font-weight: 700; color: ${pal.statBarBg}; text-transform: uppercase; }
    .passport { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px 12px; }
    .pf { border-bottom: 0.9px solid ${pal.lineSoft}; padding-bottom: 2px; }
    .pf label { display: block; font-family: "WH PT Sans Narrow", sans-serif; font-size: 7.4pt; font-weight: 700; text-transform: uppercase; color: ${pal.inkMuted}; }
    .pf span { font-size: 9pt; font-weight: 700; color: ${pal.ink}; }

    .statblock { margin-bottom: 10px; }
    .sb-table { width: 100%; border-collapse: collapse; table-layout: fixed; }
    .sb-table th { background: ${pal.oliveBarBg}; color: ${pal.oliveBarText}; font-family: "WH Cormorant SC", Georgia, serif; font-size: 9.8pt; font-weight: 700; padding: 2px 0; text-align: center; border: 1.2px solid ${pal.line}; }
    .sb-table td { text-align: center; padding: 4px 3px 3px; border: 1px solid ${pal.lineSoft}; background: ${pal.vellumFill}; }
    .sb-val { font-family: "WH Jura", sans-serif; font-size: 16.5pt; font-weight: 700; color: ${pal.ink}; line-height: 1.05; }
    .sb-un { color: ${pal.redAccent}; font-family: "WH PT Sans Narrow", sans-serif; font-size: 9pt; font-weight: 700; vertical-align: super; margin-right: 1px; }
    .sb-bot { display: flex; justify-content: space-between; align-items: center; margin-top: 3px; padding-top: 2px; border-top: 0.7px solid ${pal.lineSoft}; font-family: "WH PT Sans Narrow", sans-serif; font-size: 7pt; color: ${pal.inkMuted}; }
    .sb-bn { background: ${pal.oliveSoft}; color: ${pal.ink}; font-weight: 700; padding: 0 4px; border: 0.6px solid ${pal.lineSoft}; }
    .sb-bn.un { background: ${pal.statBarBg}; color: ${pal.statBarText}; border-color: ${pal.statBarBg}; }

    .combat-core { display: grid; grid-template-columns: 1.06fr 0.94fr; gap: 10px; margin-bottom: 10px; }
    .zones-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 6px; padding: 8px; }
    .zbox { background: ${pal.vellumStrong}; border: 1px solid ${pal.line}; }
    .zbox-h { display: flex; justify-content: space-between; padding: 1.5px 6px; background: ${pal.oliveSoft}; font-family: "WH PT Sans Narrow", sans-serif; font-size: 7.8pt; font-weight: 700; border-bottom: 0.7px solid ${pal.lineSoft}; }
    .zbox-v { display: grid; grid-template-columns: 1fr 1fr; text-align: center; padding: 3px 0; font-family: "WH Jura", sans-serif; font-size: 11.5pt; font-weight: 700; }
    .zbox-v span:last-child { color: ${pal.redAccent}; border-left: 0.7px solid ${pal.lineSoft}; }
    .armor-foot { padding: 4px 8px 7px; border-top: 0.8px solid ${pal.lineSoft}; font-size: 8.2pt; color: ${pal.inkSoft}; }
    .armor-foot b { font-family: "WH PT Sans Narrow", sans-serif; color: ${pal.ink}; }

    .vitals-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 7px; padding: 8px; }
    .vcard { background: ${pal.vellumStrong}; border: 1px solid ${pal.line}; padding: 5px 8px; }
    .vcard small { display: block; font-family: "WH PT Sans Narrow", sans-serif; font-size: 7.4pt; font-weight: 700; color: ${pal.inkMuted}; text-transform: uppercase; }
    .vcard .vbig { font-family: "WH Jura", sans-serif; font-size: 15pt; font-weight: 700; color: ${pal.ink}; }
    .vcard .vsub { font-family: "WH PT Sans Narrow", sans-serif; font-size: 7.8pt; font-weight: 700; color: ${pal.statBarBg}; }
    .mov-bar { display: grid; grid-template-columns: repeat(auto-fit, minmax(56px, 1fr)); margin: 0 8px 8px; border: 1px solid ${pal.line}; background: ${pal.vellumStrong}; text-align: center; }
    .mov-cell { border-right: 0.7px solid ${pal.lineSoft}; }
    .mov-cell:last-child { border-right: 0; }
    .mov-cell small { display: block; background: ${pal.oliveSoft}; font-family: "WH PT Sans Narrow", sans-serif; font-size: 7pt; font-weight: 700; padding: 1px 0; color: ${pal.inkMuted}; }
    .mov-cell b { display: block; font-family: "WH Jura", sans-serif; font-size: 11pt; padding: 2px 0; }

    .w-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; margin: 6px 0 10px; }
    .w-grid.one { grid-template-columns: 1fr; }
    .wcard { background: ${pal.vellumFill}; border: 1.2px solid ${pal.line}; break-inside: avoid; }
    .wcard-h { display: flex; justify-content: space-between; align-items: baseline; padding: 3px 8px; background: ${pal.oliveSoft}; border-bottom: 1px solid ${pal.line}; }
    .wcard-h b { font-family: "WH Philosopher", Georgia, serif; font-size: 9.5pt; color: ${pal.ink}; }
    .wcard-h small { font-family: "WH PT Sans Narrow", sans-serif; font-size: 7.8pt; font-weight: 700; color: ${pal.inkMuted}; }
    .wcard-stats { display: grid; grid-template-columns: repeat(5, 1fr); text-align: center; border-bottom: 0.8px solid ${pal.lineSoft}; }
    .wcard-stats div { padding: 2px 2px 3px; border-right: 0.7px solid ${pal.lineSoft}; }
    .wcard-stats div:last-child { border-right: 0; }
    .wcard-stats small { display: block; font-family: "WH PT Sans Narrow", sans-serif; font-size: 6.6pt; font-weight: 700; color: ${pal.inkMuted}; }
    .wcard-stats strong { font-family: "WH Jura", sans-serif; font-size: 9.4pt; }
    .wcard-stats strong.dmg { color: ${pal.redAccent}; }
    .wcard-props { padding: 4px 8px; font-size: 8.2pt; color: ${pal.inkSoft}; }

    .skills-2col { display: grid; grid-template-columns: 1fr 1fr; gap: 0 12px; margin: 6px 0 10px; }
    .sk-row { display: grid; grid-template-columns: 1fr 28px 46px 38px; align-items: center; gap: 4px; padding: 2px 6px; border-bottom: 0.6px solid ${pal.lineSoft}; font-size: 8.6pt; }
    .sk-row:nth-child(odd) { background: ${pal.rowTint}; }
    .sk-ab { text-align: center; font-family: "WH PT Sans Narrow", sans-serif; font-size: 7.8pt; font-weight: 700; color: ${pal.inkMuted}; }
    .sk-pips { text-align: center; font-size: 7.5pt; letter-spacing: 1px; color: ${pal.statBarBg}; }
    .sk-tgt { text-align: center; font-family: "WH Jura", sans-serif; font-weight: 700; background: ${pal.vellumStrong}; border: 0.7px solid ${pal.lineSoft}; }
    .dos { color: ${pal.redAccent}; font-family: "WH PT Sans Narrow", sans-serif; font-size: 7pt; font-weight: 700; vertical-align: super; margin-left: 1px; }

    .ed-cols { column-count: 2; column-gap: 18px; column-rule: 0.8px solid ${pal.lineSoft}; margin-top: 10px; }
    .ed-sec { break-inside: avoid-column; margin-bottom: 8px; }
    .ed-entry { padding: 4px 2px 5px; border-bottom: 0.6px solid ${pal.lineSoft}; break-inside: avoid; }
    .ed-entry.accent { border-left: 2.4px solid ${pal.statBarBg}; padding-left: 7px; }
    details.ed-entry > summary { list-style: none; cursor: pointer; }
    details.ed-entry > summary::-webkit-details-marker { display: none; }
    details.ed-entry > summary:hover { background: rgba(124, 28, 29, 0.08); }
    .ed-top { display: flex; justify-content: space-between; align-items: baseline; gap: 6px; }
    .ed-top b { font-family: "WH Philosopher", Georgia, serif; font-size: 9pt; color: ${pal.ink}; }
    .ed-caret { display: inline-block; width: 11px; color: ${pal.statBarBg}; font-size: 8pt; transition: transform 0.12s ease; }
    details.ed-entry[open] .ed-caret { transform: rotate(90deg); }
    .ed-pill { font-family: "WH PT Sans Narrow", sans-serif; font-size: 7.2pt; font-weight: 700; padding: 0 5px; background: ${pal.oliveSoft}; border: 0.6px solid ${pal.lineSoft}; white-space: nowrap; }
    .ed-pill.red { background: ${pal.statBarBg}; color: ${pal.statBarText}; border-color: ${pal.statBarBg}; }
    .ed-meta { font-family: "WH PT Sans Narrow", sans-serif; font-size: 7.8pt; font-weight: 700; color: ${pal.statBarBg}; margin-top: 2px; }
    .ed-desc { font-size: 8.2pt; color: ${pal.inkSoft}; margin-top: 2px; }
    .gear-row { display: flex; justify-content: space-between; gap: 8px; padding: 2px 5px; font-size: 8.4pt; }
    .gear-row:nth-child(odd) { background: ${pal.rowTint}; }

    .callout-box {
      margin-top: 12px; padding: 18px 24px; break-inside: avoid;
      background-color: ${pal.calloutFallbackBg};
      ${calloutUrl ? `background: url("${calloutUrl}") center/100% 100% no-repeat;` : `border: 1.2px solid ${pal.calloutBorder};`}
      color: ${pal.inkSoft}; font-size: 8.8pt;
    }
    .callout-box h3 { margin: 0 0 8px; text-align: center; font-family: "WH Cormorant SC", Georgia, serif; font-size: 13pt; font-weight: 700; color: ${pal.ink}; border-bottom: 1.2px solid ${pal.crimsonRule}; padding-bottom: 3px; }
    .callout-facts { display: grid; grid-template-columns: 1fr 1fr; gap: 3px 16px; margin-bottom: 8px; }
    .callout-facts b { font-family: "WH PT Sans Narrow", sans-serif; color: ${pal.statBarBg}; text-transform: uppercase; font-size: 8.2pt; }
    .callout-notes { white-space: pre-wrap; margin-top: 6px; }
    .muted { color: ${pal.inkMuted}; font-style: italic; font-size: 8.4pt; padding: 4px 6px; }

    @media print {
      * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
      html, body { background: ${pal.pageBg} !important; }
      .no-print { display: none !important; }
      .book-page { margin: 0 !important; max-width: none !important; box-shadow: none !important; padding: 8mm !important; }
    }
  `;
}

function _pipsHtml(rankKey) {
  const lvl = RANK_LEVEL[rankKey] ?? 1;
  return Array.from({ length: 4 }, (_, i) => (i < lvl ? "◆" : "◇")).join("");
}

/**
 * Генерирует самодостаточный A4 HTML-лист персонажа в новом стиле DoomBC.
 * 100% чистая функция (работает в Node-тестах и браузере, без blob: URL).
 */
export function buildCharacterPrintHtml(actor, { mode = "doombc" } = {}) {
  const cleanMode = normalizeDossierMode(mode);
  const sys = actor?.system || {};
  const items = actorItemsArray(actor);
  const theme = resolveDossierTheme(actor);
  if (actor?.type && actor.type !== "character" && PDF_EXPORTABLE_ACTOR_TYPES.has(actor.type)) {
    return buildNonCharPrintHtml(actor, { mode: cleanMode, theme, css: _buildPrintCss(theme, cleanMode) });
  }

  const charName = String(actor?.name || "Безымянный персонаж");
  const raceLabel = RACES[sys.race]?.label || String(sys.race || "Не указана");
  const subraceStr = String(sys.subrace || "").trim();
  const archetypeStr = String(sys.archetype || "—").trim() || "—";
  const elites = collectElites(sys);
  const alignLabel = ALIGN_RU[sys.alignment] || String(sys.alignment || "Лоялист");
  const patronLabel = sys.alignment === "heretic" && sys.patronGod ? (CHAOS_PATRONS_MAP[sys.patronGod]?.label || sys.patronGod) : "";
  const virtueLabel = sys.alignment === "loyalist" && sys.virtue ? (VIRTUE_RU[sys.virtue] || sys.virtue) : "";
  const homeworld = String(sys.homeworldName || sys.bio?.homeworld || "—").trim() || "—";

  const xp = sys.experience || {};
  const xpTotal = Number(xp.total) || 0, xpSpent = Number(xp.spent) || 0;
  const xpCur = Number.isFinite(Number(xp.current)) ? Number(xp.current) : (xpTotal - xpSpent);
  const wnd = sys.wounds || {}, fat = sys.fatigue || {}, fate = sys.fate || {};
  const fTerm = fateTerm(sys);
  const dm = sys.deadMight || {}, cor = sys.corruption || {}, ins = sys.insanity || {}, mov = sys.movement || {};

  const portraitUrl = _safePortraitUrl(actor?.img);
  const alignStr = [alignLabel, patronLabel || virtueLabel].filter(Boolean).join(" · ");

  const charMetrics = {};
  const charEntries = Object.entries(CHARACTERISTICS);
  const thCells = charEntries.map(([, def]) => `<th>${esc(def.abbr)}</th>`).join("");
  const tdCells = charEntries.map(([key]) => {
    const m = charMetricsOf(actor, key);
    charMetrics[key] = m;
    const unSpan = m.unnatural > 0 ? `<span class="sb-un">${m.unnatural}</span>` : "";
    return `<td><div class="sb-val">${unSpan}${String(m.total).padStart(2, "0")}</div><div class="sb-bot"><span>${m.base}+${m.adv}</span><span class="sb-bn ${m.unnatural > 0 ? "un" : ""}">Бн ${m.bonus}</span></div></td>`;
  }).join("");

  const abs = sys.absorption || {}, armorOnly = abs.armorOnly || sys.armor || {};
  const tbDefault = Number.isFinite(Number(abs.toughnessBonus)) ? Number(abs.toughnessBonus) : (charMetrics.t?.bonus || 0);
  const zoneCardsHtml = HIT_ZONES.map(z => {
    const ap = Number(armorOnly[z.key] ?? sys.armor?.[z.key]) || 0;
    const tb = Number(abs.tbByZone?.[z.key] ?? tbDefault) || 0;
    const soak = Number.isFinite(Number(abs[z.key])) ? Number(abs[z.key]) : (ap + tb);
    return `<div class="zbox"><div class="zbox-h"><span>${esc(z.short)}</span><span>${esc(z.roll)}</span></div><div class="zbox-v"><span>${ap}</span><span>${soak}</span></div></div>`;
  }).join("");

  const wornArmors = items.filter(i => i.type === "armor" && i.system?.equipped);
  const forcefields = items.filter(i => i.type === "forcefield");
  const modFields = Array.isArray(abs.modForceFields) ? abs.modForceFields : [];
  const ffParts = [
    ...forcefields.map(f => `${f.name} (${Number(f.system?.currentRating || f.system?.ratingMax) || 0})`),
    ...equippedArmorShieldLabels(items),
    ...modFields.map(mf => `${mf.name || "Поле"} (${Number(mf.rating) || 0})`)
  ];

  const weapons = groupWeaponsForSheet(items);
  const weaponsHtml = weapons.length
    ? `<div class="w-grid ${weapons.length === 1 ? "one" : ""}">${weapons.map(w => `
      <div class="wcard">
        <div class="wcard-h"><b>${esc(w.name)}${w.qty > 1 ? ` ×${w.qty}` : ""}${w.equipped ? " ★" : ""}</b><small>${esc(w.cls)} · ${esc(w.qual)}</small></div>
        <div class="wcard-stats">
          <div><small>ДАЛЬН.</small><strong>${esc(w.rng)}</strong></div>
          <div><small>СКОР.</small><strong>${esc(w.rof)}</strong></div>
          <div><small>УРОН</small><strong class="dmg">${esc(w.dmg)}</strong></div>
          <div><small>ПРОБ.</small><strong>${esc(w.pen)}</strong></div>
          <div><small>МАГ.</small><strong>${esc(w.clip)}</strong></div>
        </div>
        <div class="wcard-props"><b>Свойства:</b> ${esc(w.propsText || "стандартные")}</div>
      </div>`).join("")}</div>`
    : `<div class="muted">Оружие не добавлено.</div>`;

  const skillRows = [];
  for (const [k, def] of Object.entries(SKILLS_DEF)) {
    const sk = sys.skills?.[k];
    if (!sk || !sk.rank || sk.rank === "untrained") continue;
    const ch = charMetrics[def.char] || { total: 0, unnatural: 0 };
    const target = (Number.isFinite(Number(sk.total)) && Number(sk.total) > 0) ? Number(sk.total) : (ch.total + (SKILL_RANKS[sk.rank]?.bonus ?? 0));
    skillRows.push({ label: def.label, abbr: CHARACTERISTICS[def.char]?.abbr || def.char, rank: sk.rank, target, unDos: Math.floor((ch.unnatural || 0) / 2) });
  }
  for (const [gk, def] of Object.entries(GROUP_SKILLS_DEF)) {
    for (const entry of (Array.isArray(sys.groupSkills?.[gk]) ? sys.groupSkills[gk] : [])) {
      if (!entry) continue;
      const rank = entry.rank || "knows", chKey = entry.char || def.char;
      const ch = charMetrics[chKey] || { total: 0, unnatural: 0 };
      const target = (Number.isFinite(Number(entry.total)) && Number(entry.total) > 0) ? Number(entry.total) : (ch.total + (SKILL_RANKS[rank]?.bonus ?? 0));
      const spec = ruSpecialty(entry.name || entry.specialty || "");
      skillRows.push({ label: spec ? `${def.label} (${spec})` : def.label, abbr: CHARACTERISTICS[chKey]?.abbr || chKey, rank, target, unDos: Math.floor((ch.unnatural || 0) / 2) });
    }
  }
  skillRows.sort((a, b) => a.label.localeCompare(b.label, "ru"));
  const skillsHtml = skillRows.length
    ? `<div class="skills-2col">${skillRows.map(s => `<div class="sk-row"><span>${esc(s.label)}</span><span class="sk-ab">${esc(s.abbr)}</span><span class="sk-pips">${_pipsHtml(s.rank)}</span><span class="sk-tgt">${s.target}${s.unDos > 0 ? `<span class="dos">+${s.unDos}</span>` : ""}</span></div>`).join("")}</div>`
    : `<div class="muted">Нет изученных навыков.</div>`;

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

  const edEntryHtml = ({ title, pill = "", pillRed = false, meta = "", desc = "", accent = false }) => {
    const pillHtml = pill ? `<span class="ed-pill ${pillRed ? "red" : ""}">${esc(pill)}</span>` : "";
    const hasBody = Boolean(meta || desc);
    if (!hasBody) {
      return `<div class="ed-entry ${accent ? "accent" : ""}"><div class="ed-top"><b>${esc(title)}</b>${pillHtml}</div></div>`;
    }
    return `<details class="ed-entry ${accent ? "accent" : ""}"><summary class="ed-top"><span><span class="ed-caret">▸</span><b>${esc(title)}</b></span>${pillHtml}</summary>${meta ? `<div class="ed-meta">${esc(meta)}</div>` : ""}${desc ? `<div class="ed-desc">${esc(desc)}</div>` : ""}</details>`;
  };

  const edBlocks = [];
  if (talents.length) {
    const itemsHtml = talents.map(t => edEntryHtml({ title: `${t.name}${t.system?.specialization ? ` (${t.system.specialization})` : ""}`, pill: Number(t.system?.tier) > 0 ? `Ур. ${Number(t.system.tier)}` : "", desc: sanitizeCardText(t.system?.benefit || t.system?.description, 320) })).join("");
    edBlocks.push(`<div class="ribbon"><span>Таланты</span><small>Всего: ${talents.length} · клик раскрывает</small></div>${itemsHtml}`);
  }
  if (traits.length) {
    const itemsHtml = traits.map(t => edEntryHtml({ title: t.name, desc: sanitizeCardText(t.system?.benefit || t.system?.description, 320), accent: true })).join("");
    edBlocks.push(`<div class="ribbon" style="margin-top:8px"><span>Трейты и Способности</span><small>Всего: ${traits.length}</small></div>${itemsHtml}`);
  }
  if (mutImp.length) {
    const itemsHtml = mutImp.map(({ kind, item }) => edEntryHtml({ title: item.name, pill: kind, pillRed: kind !== "Имплант" && kind !== "Кибер.", desc: sanitizeCardText(item.system?.effect || item.system?.benefit || item.system?.description, 280) })).join("");
    edBlocks.push(`<div class="ribbon" style="margin-top:8px"><span>Импланты и Мутации</span><small>${mutImp.length}</small></div>${itemsHtml}`);
  }
  if (sys.isPsyker || psyPowers.length) {
    const pSys = sys.psyker || {};
    const itemsHtml = psyPowers.map(p => { const ps = p.system || {}; return edEntryHtml({ title: p.name, pill: ps.discipline || "Пси", pillRed: true, meta: [PSY_ACTIONS[ps.action] || ps.action || "", ps.range || "", ps.damage || ""].filter(Boolean).join(" · "), desc: sanitizeCardText(ps.effect || ps.description, 280), accent: true }); }).join("");
    edBlocks.push(`<div class="ribbon" style="margin-top:8px"><span>Психосилы</span><small>PR ${Number(pSys.rating) || 0} · ${esc(PSY_NATURES[pSys.class]?.label || pSys.class || "Связанный")}</small></div>${itemsHtml}`);
  }
  if (sys.isTechpriest || techPowers.length) {
    const itemsHtml = techPowers.map(p => { const ps = p.system || {}; return edEntryHtml({ title: p.name, pill: ps.discipline || "Техно", desc: sanitizeCardText(ps.effect || ps.description, 280), accent: true }); }).join("");
    edBlocks.push(`<div class="ribbon" style="margin-top:8px"><span>Техночудеса</span><small>${techPowers.length}</small></div>${itemsHtml}`);
  }
  if (gearItems.length || modItems.length || hasPowerArmor) {
    const enc = `${(Number(sys.encumbrance?.current) || 0).toFixed(1)} / ${(Number(sys.encumbrance?.max) || 0).toFixed(1)} кг`;
    const paNote = hasPowerArmor ? `<div class="ed-desc" style="margin:4px 0"><b>Разгрузка силовой брони:</b> 12 маг. замков + 8 карманов пояса спереди.</div>` : "";
    const modNote = modItems.length ? `<div class="ed-desc" style="margin-top:4px"><b>Модификации:</b> ${esc(modItems.map(m => `${m.name}${m.qty > 1 ? ` ×${m.qty}` : ""}`).join(", "))}</div>` : "";
    edBlocks.push(`<div class="ribbon" style="margin-top:8px"><span>Снаряжение</span><small>${enc}</small></div>${paNote}${gearItems.map(g => `<div class="gear-row"><span>${esc(g.name)}${Number(g.system?.quantity) > 1 ? ` ×${Number(g.system.quantity)}` : ""}</span><span>${Number(g.system?.weight) > 0 ? `${Number(g.system.weight)} кг` : "—"}</span></div>`).join("")}${modNote}`);
  }
  if (drugs.length) {
    const itemsHtml = drugs.map(d => edEntryHtml({ title: `${d.name}${Number(d.system?.quantity) > 0 ? ` ×${Number(d.system.quantity)}` : ""}`, pill: DRUG_CATEGORIES[d.system?.drugCategory] || "Препарат", desc: sanitizeCardText(d.system?.effect || d.system?.description, 240) })).join("");
    edBlocks.push(`<div class="ribbon" style="margin-top:8px"><span>Химия и Яды</span><small>${drugs.length}</small></div>${itemsHtml}`);
  }

  const wallet = readActorWallet(actor);
  const walletEntries = Object.entries(wallet).filter(([, amt]) => amt > 0).map(([k, amt]) => {
    const meta = BUILTIN_CURRENCIES.find(c => c.key === k) || resolveArchivedCurrencyMeta(k);
    return `${meta?.short || meta?.name || k}: ${amt}${meta?.symbol ? ` ${meta.symbol}` : ""}`;
  });
  if (Number(sys.profitFactor) > 0) walletEntries.push(`Фактор Прибыли: ${Number(sys.profitFactor)}`);
  const bio = sys.bio || {};
  const bioFacts = [
    ["Кошелёк", walletEntries.join(" · ")],
    ["Родной мир", homeworld !== "—" ? homeworld : ""],
    ["Предсказание", bio.divination],
    ["Пол / Возраст", [bio.gender, Number(bio.age) > 0 ? `${bio.age} лет` : ""].filter(Boolean).join(", ")],
    ["Рост / Сложение", [bio.height, bio.build].filter(Boolean).join(", ")],
    ["Внешность", [bio.hair, bio.features].filter(Boolean).join(" · ")],
    ["Сувенир / Убеждения", [bio.souvenir, bio.prejudices].filter(Boolean).join(" · ")]
  ].filter(([, v]) => String(v || "").trim());
  const cleanNotes = stripHtml(sys.notes);
  const calloutHtml = (bioFacts.length || cleanNotes)
    ? `<section class="callout-box"><h3>Личное Дело, Ресурсы и Заметки</h3>${bioFacts.length ? `<div class="callout-facts">${bioFacts.map(([k, v]) => `<div><b>${esc(k)}:</b> ${esc(v)}</div>`).join("")}</div>` : ""}${cleanNotes ? `<div class="callout-notes">${esc(cleanNotes)}</div>` : ""}</section>`
    : "";

  const extraPools = [
    Number(fate.burned) > 0 ? `Сожж.: ${Number(fate.burned)}` : "",
    Number(dm.max) > 0 ? `Мёртв.Мог: ${Number(dm.value) || 0}/${dm.max}` : "",
    Number(sys.faithPoints?.max) > 0 ? `Вера: ${Number(sys.faithPoints.value) || 0}/${sys.faithPoints.max}` : "",
    sys.isPsyker ? `Пси PR ${Number(sys.psyker?.rating) || 0}` : ""
  ].filter(Boolean).join(" · ");

  const safeHtmlName = _safeFilename(charName);
  const downloadScript = `<script>
    function saveHtmlCopy() {
      var a = document.createElement("a");
      a.href = "data:text/html;charset=utf-8," + encodeURIComponent("<!DOCTYPE html>\\n" + document.documentElement.outerHTML);
      a.download = ${JSON.stringify(safeHtmlName)};
      document.body.appendChild(a); a.click(); a.remove();
    }
    function toggleAllDetails(btn) {
      var list = Array.prototype.slice.call(document.querySelectorAll("details.ed-entry"));
      var anyClosed = list.some(function(d) { return !d.open; });
      list.forEach(function(d) { d.open = anyClosed; });
      if (btn) btn.textContent = anyClosed ? "Свернуть описания" : "Раскрыть описания";
    }
    window.addEventListener("beforeprint", function() {
      document.querySelectorAll("details.ed-entry").forEach(function(d) { d.open = true; });
    });
  </script>`;

  return `<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="utf-8"/>
  <title>${esc(charName)} — Лист персонажа DoomBC</title>
  <style>${_buildPrintCss(theme, cleanMode)}</style>
</head>
<body>
  <div class="no-print">
    <div class="tb-title">${esc(charName)} — Лист персонажа DoomBC</div>
    <div class="tb-actions">
      <button type="button" onclick="toggleAllDetails(this)">Раскрыть описания</button>
      <button type="button" class="is-primary" onclick="window.print()">Печать / PDF</button>
      <button type="button" onclick="saveHtmlCopy()">Сохранить HTML</button>
    </div>
  </div>
  <main class="book-page">
    <header class="masthead ${portraitUrl ? "" : "no-img"}">
      ${portraitUrl ? `<img class="portrait" src="${esc(portraitUrl)}" alt="${esc(charName)}"/>` : ""}
      <div>
        <div class="name-row"><h1 class="char-name">${esc(charName)}</h1><span class="seal">${esc(theme.seal)}</span></div>
        <div class="passport">
          <div class="pf"><label>Раса</label><span>${esc(raceLabel)}${subraceStr ? ` (${esc(subraceStr)})` : ""}</span></div>
          <div class="pf"><label>Архетип</label><span>${esc(archetypeStr)}</span></div>
          <div class="pf"><label>Мировоззрение</label><span>${esc(alignStr)}</span></div>
          <div class="pf"><label>Элитные архетипы</label><span>${esc(elites.length ? elites.join(", ") : "—")}</span></div>
          <div class="pf"><label>Родной мир</label><span>${esc(homeworld)}</span></div>
          <div class="pf"><label>Опыт (XP)</label><span>${xpCur} своб. (${xpSpent} / ${xpTotal})</span></div>
        </div>
      </div>
    </header>
    <section class="panel statblock">
      <div class="ribbon"><span>Профиль Характеристик</span><small>Размер ${Number(sys.sizeTotal ?? sys.size) || 0} · Инициатива ${Number(sys.initiative) || 0} · T.b ${tbDefault}</small></div>
      <table class="sb-table"><thead><tr>${thCells}</tr></thead><tbody><tr>${tdCells}</tr></tbody></table>
    </section>
    <section class="combat-core">
      <div class="panel">
        <div class="ribbon"><span>Броня и Поглощение</span><small>AP / Погл. (T.b ${tbDefault})</small></div>
        <div class="zones-grid">${zoneCardsHtml}</div>
        <div class="armor-foot"><b>БРОНЯ:</b> ${esc(wornArmors.length ? wornArmors.map(a => `${a.name} (${ITEM_QUALITY[a.system?.quality]?.abbr || "Comm.Q"})`).join(", ") : "Без брони")}${ffParts.length ? ` · <b>ПОЛЯ:</b> ${esc(ffParts.join(" · "))}` : ""}</div>
      </div>
      <div class="panel">
        <div class="ribbon"><span>Боевые Показатели</span><small>Ресурсы и Скорость</small></div>
        <div class="vitals-grid">
          <div class="vcard"><small>Раны (Wounds)</small><div class="vbig">${Number(wnd.value) || 0} / ${Number(wnd.max) || 0}</div>${Number(wnd.critical) > 0 ? `<div class="vsub">Крит: ${Number(wnd.critical)}</div>` : ""}</div>
          <div class="vcard"><small>Усталость</small><div class="vbig">${Number(fat.value) || 0} / ${Number(fat.max) || 0}</div></div>
          <div class="vcard"><small>${esc(fTerm.plural)}</small><div class="vbig">${Number(fate.value) || 0} / ${Number(fate.max) || 0}</div>${extraPools ? `<div class="vsub">${esc(extraPools)}</div>` : ""}</div>
          <div class="vcard"><small>Порча / Безумие</small><div class="vbig">${Number(cor.value) || 0} / ${Number(ins.value) || 0}</div><div class="vsub">Cor.b ${Math.floor((Number(cor.value) || 0) / 10)} · Ins.b ${Math.floor((Number(ins.value) || 0) / 10)}</div></div>
        </div>
        <div class="mov-bar">
          <div class="mov-cell"><small>ПОЛУДВ.</small><b>${Number(mov.halfMove) || 0} м</b></div>
          <div class="mov-cell"><small>ПОЛНОЕ</small><b>${Number(mov.move) || 0} м</b></div>
          <div class="mov-cell"><small>НАТИСК</small><b>${Number(mov.charge) || 0} м</b></div>
          <div class="mov-cell"><small>БЕГ</small><b>${Number(mov.run) || 0} м</b></div>
          ${Number(mov.flyer?.spd) > 0 ? `<div class="mov-cell"><small>ПОЛЁТ</small><b>${mov.flyer.spd} м</b></div>` : ""}
        </div>
      </div>
    </section>
    <div class="ribbon"><span>Вооружение</span><small>Позиций: ${weapons.reduce((a, w) => a + w.qty, 0)}</small></div>
    ${weaponsHtml}
    <div class="ribbon"><span>Навыки</span><small>Изучено: ${skillRows.length}</small></div>
    ${skillsHtml}
    ${edBlocks.length ? `<section class="ed-cols">${edBlocks.join("")}</section>` : ""}
    ${calloutHtml}
  </main>
  ${downloadScript}
</body>
</html>`;
}

function _printPagesViaHiddenIframe(pages, title) {
  if (typeof document === "undefined") return false;
  const old = document.getElementById("wh-pdf-print-iframe");
  old?.remove();
  const ifr = document.createElement("iframe");
  ifr.id = "wh-pdf-print-iframe";
  ifr.style.cssText = "position:fixed;left:-9999px;top:-9999px;width:1px;height:1px;border:0;";
  const imgs = pages.map(p => `<img src="${p.dataUrl}" alt=""/>`).join("");
  ifr.srcdoc = `<!DOCTYPE html><html><head><meta charset="utf-8"/><title>${esc(title)}</title><style>
    @page { size: A4 portrait; margin: 0; }
    html, body { margin: 0; padding: 0; background: #fff; }
    img { display: block; width: 210mm; height: 297mm; page-break-after: always; break-after: page; }
    img:last-child { page-break-after: auto; break-after: auto; }
  </style></head><body>${imgs}</body></html>`;
  ifr.onload = () => {
    try { ifr.contentWindow?.focus?.(); ifr.contentWindow?.print?.(); } catch { /* ignore */ }
    setTimeout(() => ifr.remove(), 4000);
  };
  document.body.appendChild(ifr);
  return true;
}

/**
 * Напрямую генерирует и скачивает многостраничный A4 PDF-файл (`*.pdf`) в стиле книги DoomBC
 * через `data:application/pdf;base64,...` — БЕЗ использования `blob:` URL.
 */
export async function downloadCharacterPdf(actor, { mode = "doombc", cachedPages = null } = {}) {
  const cleanMode = normalizeDossierMode(mode);
  const target = actor
    || globalThis.canvas?.tokens?.controlled?.[0]?.actor
    || globalThis.game?.user?.character
    || null;
  if (!target) {
    globalThis.ui?.notifications?.warn("Выберите персонажа или выделите токен для экспорта листа.");
    return { ok: false, mode: "none", filename: "" };
  }

  const pdfFilename = _safePdfFilename(target.name);
  try {
    const pages = cachedPages || (await renderCharacterPdfPages(target, resolveDossierTheme, { mode: cleanMode })).pages;
    const pdfBytes = encodeJpegPagesToPdf(pages);
    const saved = await saveFileDialogOrData(pdfBytes, "application/pdf", pdfFilename);
    if (saved.cancelled) {
      return { ok: false, mode: "cancelled", filename: pdfFilename };
    }
    if (saved.ok) {
      const where = saved.method === "picker"
        ? `в выбранную папку (${saved.filename})`
        : `в папку «Загрузки» (${saved.filename})`;
      globalThis.ui?.notifications?.info(`PDF-лист «${target.name}» сохранён ${where} — ${pages.length} стр. A4.`);
      return { ok: true, mode: "pdf", method: saved.method, filename: saved.filename, bytes: pdfBytes.length };
    }
    if (saved.tooLargeForDataUrl) {
      // Если страниц очень много (>1.4 МБ даже сжатыми) и нет showSaveFilePicker — открываем нативную печать A4 → «Сохранить как PDF»
      _printPagesViaHiddenIframe(pages, target.name);
      globalThis.ui?.notifications?.info(`Лист «${target.name}» (${pages.length} стр.) открыт в окне печати — выберите «Сохранить как PDF».`);
      return { ok: true, mode: "print", filename: pdfFilename, bytes: pdfBytes.length };
    }
  } catch (err) {
    console.warn("warhammer-dbc | downloadCharacterPdf failed, falling back to HTML:", err);
  }

  const htmlFilename = _safeFilename(target.name);
  const html = buildCharacterPrintHtml(target, { mode: cleanMode });
  const savedHtml = await saveFileDialogOrData(html, "text/html", htmlFilename);
  if (savedHtml.ok) {
    const where = savedHtml.method === "picker" ? `в выбранную папку (${savedHtml.filename})` : `в папку «Загрузки» (${savedHtml.filename})`;
    globalThis.ui?.notifications?.info(`HTML-лист «${target.name}» сохранён ${where}.`);
    return { ok: true, mode: "html", filename: savedHtml.filename };
  }
  if (!savedHtml.cancelled) globalThis.ui?.notifications?.warn("Не удалось сохранить лист персонажа.");
  return { ok: false, mode: "none", filename: "" };
}

/**
 * Открывает встроенное окно 1:1 WYSIWYG-предпросмотра A4-листов DoomBC прямо внутри Foundry:
 * рендерит те же самые Canvas-страницы A4, которые упаковываются в PDF (без растягивания фона!).
 */
export function exportCharacterPdf(actor, { mode: initMode = "doombc" } = {}) {
  const target = actor
    || globalThis.canvas?.tokens?.controlled?.[0]?.actor
    || globalThis.game?.user?.character
    || null;
  if (!target) {
    globalThis.ui?.notifications?.warn("Выберите персонажа или выделите токен для экспорта листа.");
    return { ok: false, mode: "none", filename: "" };
  }

  let curMode = normalizeDossierMode(initMode);
  const pdfFilename = _safePdfFilename(target.name);
  const htmlFilename = _safeFilename(target.name);
  const pageCache = new Map();
  let renderSeq = 0;

  if (typeof document !== "undefined" && document.body) {
    document.getElementById(PREVIEW_MODAL_ID)?.remove();
    const modal = document.createElement("div");
    modal.id = PREVIEW_MODAL_ID;
    modal.className = "wh-pdf-modal";
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    const sheetTitle = pdfTypeTitleOf(target.type);
    modal.setAttribute("aria-label", `${sheetTitle} DoomBC: ${target.name}`);
    modal.innerHTML = `
      <div class="wh-pdf-backdrop" data-pdf-act="close"></div>
      <div class="wh-pdf-dialog">
        <header class="wh-pdf-head">
          <div class="wh-pdf-title">
            <i class="fa-solid fa-file-pdf"></i>
            <span>${esc(target.name)} — ${esc(sheetTitle)} DoomBC</span>
            <em class="wh-pdf-page-count" data-pdf-count>Сборка…</em>
          </div>
          <div class="wh-pdf-actions">
            <div class="wh-pdf-seg" role="group" aria-label="Стиль листа PDF">
              <button type="button" class="wh-pdf-seg-btn ${curMode === "doombc" ? "is-on" : ""}" data-pdf-mode="doombc" data-tooltip="Подлинный пергамент книги DoomBC"><i class="fa-solid fa-book-open"></i><span>Книга DoomBC</span></button>
              <button type="button" class="wh-pdf-seg-btn ${curMode === "print" ? "is-on" : ""}" data-pdf-mode="print" data-tooltip="Светлый экономичный лист для принтера"><i class="fa-solid fa-print"></i><span>Для печати</span></button>
            </div>
            <button type="button" class="wh-pdf-btn is-primary" data-pdf-act="download-pdf" data-tooltip="Сохранить готовый многостраничный PDF (${esc(pdfFilename)})">
              <i class="fa-solid fa-file-arrow-down"></i><span>Скачать PDF</span>
            </button>
            <button type="button" class="wh-pdf-btn" data-pdf-act="print" data-tooltip="Печать готовых A4-страниц">
              <i class="fa-solid fa-print"></i><span>Печать</span>
            </button>
            <button type="button" class="wh-pdf-btn" data-pdf-act="download-html" data-tooltip="Сохранить как веб-страницу (${esc(htmlFilename)})">
              <i class="fa-solid fa-code"></i><span>HTML</span>
            </button>
            <button type="button" class="wh-pdf-btn is-close" data-pdf-act="close" data-tooltip="Закрыть (Esc)">
              <i class="fa-solid fa-xmark"></i>
            </button>
          </div>
        </header>
        <div class="wh-pdf-body" data-pdf-body>
          <div class="wh-pdf-pages" data-pdf-pages>
            <div class="wh-pdf-loading"><i class="fa-solid fa-spinner fa-spin"></i><span>Вёрстка страниц A4 DoomBC…</span></div>
          </div>
        </div>
        <aside class="wh-pdf-popover" data-pdf-popover hidden role="region" aria-label="Описание элемента">
          <div class="wh-pdf-pop-head">
            <div class="wh-pdf-pop-title">
              <strong data-pop-title></strong>
              <span class="wh-pdf-pop-badge" data-pop-badge></span>
            </div>
            <button type="button" class="wh-pdf-pop-close" data-pdf-pop-close aria-label="Закрыть описание">
              <i class="fa-solid fa-xmark"></i>
            </button>
          </div>
          <div class="wh-pdf-pop-body">
            <div class="wh-pdf-pop-meta" data-pop-meta hidden></div>
            <p class="wh-pdf-pop-desc" data-pop-desc></p>
          </div>
          <div class="wh-pdf-pop-foot">
            <span class="wh-pdf-pop-hint">Также доступно в PDF по клику и ⓘ</span>
            <button type="button" class="wh-pdf-pop-jump" data-pdf-jump hidden></button>
          </div>
        </aside>
      </div>`;

    const pagesHost = modal.querySelector("[data-pdf-pages]");
    const countEl = modal.querySelector("[data-pdf-count]");
    const popEl = modal.querySelector("[data-pdf-popover]");
    const popTitleEl = popEl?.querySelector("[data-pop-title]");
    const popBadgeEl = popEl?.querySelector("[data-pop-badge]");
    const popMetaEl = popEl?.querySelector("[data-pop-meta]");
    const popDescEl = popEl?.querySelector("[data-pop-desc]");
    const popJumpBtn = popEl?.querySelector("[data-pdf-jump]");

    const hidePopover = () => {
      if (popEl) popEl.hidden = true;
      modal.querySelectorAll(".wh-pdf-hotspot.is-active").forEach(el => el.classList.remove("is-active"));
    };

    const jumpToPage = (pageIdx) => {
      const card = pagesHost?.querySelector(`.wh-pdf-page-card[data-pdf-page="${pageIdx}"]`);
      if (card) card.scrollIntoView({ behavior: "smooth", block: "start" });
      hidePopover();
    };

    const showPopover = (hs, btnEl) => {
      if (!popEl || !hs) return;
      modal.querySelectorAll(".wh-pdf-hotspot.is-active").forEach(el => el.classList.remove("is-active"));
      btnEl?.classList.add("is-active");
      if (popTitleEl) popTitleEl.textContent = hs.title || "";
      if (popBadgeEl) {
        popBadgeEl.textContent = hs.badge || "";
        popBadgeEl.hidden = !hs.badge;
      }
      if (popMetaEl) {
        popMetaEl.textContent = hs.meta || "";
        popMetaEl.hidden = !hs.meta;
      }
      if (popDescEl) popDescEl.textContent = hs.desc || "Описание отсутствует.";
      if (popJumpBtn) {
        if (Number.isInteger(hs.jumpPage)) {
          popJumpBtn.hidden = false;
          popJumpBtn.dataset.pdfJump = String(hs.jumpPage);
          popJumpBtn.textContent = `В Справочник (стр. ${hs.jumpPage + 1}) ↓`;
        } else {
          popJumpBtn.hidden = true;
          delete popJumpBtn.dataset.pdfJump;
        }
      }
      popEl.hidden = false;
    };

    const mountPages = (pages) => {
      hidePopover();
      if (countEl) countEl.textContent = `${pages.length} стр. A4`;
      if (!pagesHost) return;
      pagesHost.innerHTML = pages.map((p, idx) => {
        const hsList = Array.isArray(p.hotspots) ? p.hotspots : [];
        const infoCount = hsList.filter(h => h.kind !== "jump").length;
        const hsHtml = hsList.map((h, hi) => {
          const tip = h.kind === "jump"
            ? esc(h.title || "Перейти к странице")
            : `${esc(h.title)} — нажмите, чтобы раскрыть описание`;
          return `<button type="button" class="wh-pdf-hotspot ${h.kind === "jump" ? "is-jump" : ""}" data-hs-page="${idx}" data-hs-idx="${hi}" data-tooltip="${tip}" aria-label="${esc(h.title)}" style="left:${h.xPct}%;top:${h.yPct}%;width:${h.wPct}%;height:${h.hPct}%"></button>`;
        }).join("");
        const capExtra = infoCount ? ` · клик по строке раскрывает описание (${infoCount})` : "";
        return `<figure class="wh-pdf-page-card" data-pdf-page="${idx}"><div class="wh-pdf-page-stage"><img class="wh-pdf-page-img" src="${p.dataUrl}" alt="Страница ${idx + 1}"/>${hsHtml}</div><figcaption>Страница ${idx + 1} из ${pages.length}${capExtra}</figcaption></figure>`;
      }).join("");
    };

    const renderModePages = async (modeKey) => {
      const seq = ++renderSeq;
      if (pageCache.has(modeKey)) {
        const cached = pageCache.get(modeKey);
        mountPages(cached);
        return cached;
      }
      hidePopover();
      if (countEl) countEl.textContent = "Сборка…";
      if (pagesHost) pagesHost.innerHTML = `<div class="wh-pdf-loading"><i class="fa-solid fa-spinner fa-spin"></i><span>Вёрстка страниц A4 DoomBC…</span></div>`;
      try {
        const { pages } = await renderCharacterPdfPages(target, resolveDossierTheme, { mode: modeKey });
        pageCache.set(modeKey, pages);
        if (seq !== renderSeq) return pages;
        mountPages(pages);
        return pages;
      } catch (err) {
        console.warn("warhammer-dbc | WYSIWYG PDF preview render failed:", err);
        if (seq === renderSeq && pagesHost) {
          pagesHost.innerHTML = `<div class="wh-pdf-loading">Не удалось отрендерить превью Canvas — используйте «Скачать PDF» или «HTML».</div>`;
        }
        return null;
      }
    };

    const closeModal = () => {
      document.removeEventListener("keydown", onKeyDown, true);
      modal.remove();
    };
    const onKeyDown = (ev) => {
      if (ev.key === "Escape") {
        ev.preventDefault();
        ev.stopPropagation();
        if (popEl && !popEl.hidden) hidePopover();
        else closeModal();
      }
    };
    document.addEventListener("keydown", onKeyDown, true);

    modal.addEventListener("click", async (ev) => {
      if (ev.target.closest("[data-pdf-pop-close]")) {
        hidePopover();
        return;
      }
      const jumpBtn = ev.target.closest("[data-pdf-jump]");
      if (jumpBtn) {
        const idx = Number(jumpBtn.dataset.pdfJump);
        if (Number.isInteger(idx)) jumpToPage(idx);
        return;
      }
      const hsBtn = ev.target.closest("[data-hs-page]");
      if (hsBtn) {
        const pIdx = Number(hsBtn.dataset.hsPage);
        const hIdx = Number(hsBtn.dataset.hsIdx);
        const hs = pageCache.get(curMode)?.[pIdx]?.hotspots?.[hIdx];
        if (hs) {
          if (hs.kind === "jump" && Number.isInteger(hs.jumpPage)) jumpToPage(hs.jumpPage);
          else showPopover(hs, hsBtn);
        }
        return;
      }
      if (popEl && !popEl.hidden && !ev.target.closest("[data-pdf-popover]")) {
        hidePopover();
      }
      const modeBtn = ev.target.closest("[data-pdf-mode]");
      if (modeBtn) {
        const next = normalizeDossierMode(modeBtn.dataset.pdfMode);
        if (next !== curMode) {
          curMode = next;
          modal.querySelectorAll("[data-pdf-mode]").forEach(b => b.classList.toggle("is-on", b.dataset.pdfMode === curMode));
          await renderModePages(curMode);
        }
        return;
      }
      const btn = ev.target.closest("[data-pdf-act]");
      if (!btn) return;
      const act = btn.dataset.pdfAct;
      if (act === "close") {
        closeModal();
      } else if (act === "download-pdf") {
        btn.disabled = true;
        const origHtml = btn.innerHTML;
        btn.innerHTML = `<i class="fa-solid fa-spinner fa-spin"></i><span>Сохранение…</span>`;
        try {
          const pages = pageCache.get(curMode) || await renderModePages(curMode);
          await downloadCharacterPdf(target, { mode: curMode, cachedPages: pages });
        } finally {
          btn.disabled = false;
          btn.innerHTML = origHtml;
        }
      } else if (act === "print") {
        const pages = pageCache.get(curMode) || await renderModePages(curMode);
        if (pages?.length) _printPagesViaHiddenIframe(pages, target.name);
        else globalThis.ui?.notifications?.warn("Сначала дождитесь сборки страниц или нажмите «Скачать PDF».");
      } else if (act === "download-html") {
        const html = buildCharacterPrintHtml(target, { mode: curMode });
        const savedHtml = await saveFileDialogOrData(html, "text/html", htmlFilename);
        if (savedHtml.ok) {
          const where = savedHtml.method === "picker" ? `в выбранную папку (${savedHtml.filename})` : `в папку «Загрузки» (${savedHtml.filename})`;
          globalThis.ui?.notifications?.info(`HTML-лист «${target.name}» сохранён ${where}.`);
        }
      }
    });

    document.body.appendChild(modal);
    renderModePages(curMode);
    return { ok: true, mode: "preview", filename: pdfFilename };
  }

  const html = buildCharacterPrintHtml(target, { mode: curMode });
  if (saveFileWithoutBlob(html, "text/html", htmlFilename)) {
    return { ok: true, mode: "html", filename: htmlFilename };
  }
  globalThis.ui?.notifications?.warn("Не удалось открыть предпросмотр листа.");
  return { ok: false, mode: "none", filename: "" };
}
