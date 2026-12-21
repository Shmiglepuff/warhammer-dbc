// module/apps/character-pdf-export.mjs
// ═══════════════════════════════════════════════════════════════════════════
//  Экспорт досье персонажа в стилизованный A4 HTML для печати / сохранения в PDF.
//  `buildCharacterPrintHtml(actor)` — 100% чистая функция (работает в Node и браузере).
//  Все пользовательские строки строго экранируются через esc().
// ═══════════════════════════════════════════════════════════════════════════

import { CHARACTERISTICS, IMPROVEMENT_BONUS, SKILL_RANKS } from "../constants/characteristics.mjs";
import { SKILLS_DEF, GROUP_SKILLS_DEF, ruSpecialty } from "../constants/skills.mjs";
import { WEAPON_CLASSES, DAMAGE_TYPES, DRUG_CATEGORIES } from "../constants/items.mjs";
import { RACES } from "../constants/races.mjs";
import { ITEM_QUALITY } from "../constants/quality.mjs";
import { CHAOS_PATRONS_MAP } from "../constants/chaos-patron.mjs";
import { WEAPON_PROPERTIES } from "../constants/weapon-properties.mjs";
import { BUILTIN_CURRENCIES, readActorWallet, resolveArchivedCurrencyMeta } from "../constants/trade-currencies.mjs";
import { PSY_NATURES, PSY_ACTIONS } from "../constants/psyker.mjs";
import { esc } from "../helpers/html.mjs";
import { actorItemsArray, fateTerm } from "../helpers/utils.mjs";
import { unnaturalRating } from "../helpers/test.mjs";

const ALIGNMENT_LABELS = Object.freeze({
  loyalist: "Лоялист (Империум)",
  heretic:  "Хаос / Еретик",
  renegade: "Ренегат",
  xenos:    "Ксенос",
  unaligned: "Вне фракций"
});

const VIRTUE_LABELS = Object.freeze({
  faith:      "Вера",
  valour:     "Доблесть",
  insight:    "Прозрение",
  fortitude:  "Стойкость",
  perfection: "Чистота"
});

const DMG_ABBR = Object.freeze({
  energy: "E", impact: "I", rending: "R", blast: "X", chemical: "C"
});

const HIT_LOC_ROWS = Object.freeze([
  { key: "head",     label: "Голова",      roll: "01–10" },
  { key: "rightArm", label: "Правая рука", roll: "11–20" },
  { key: "leftArm",  label: "Левая рука",  roll: "21–30" },
  { key: "body",     label: "Торс",        roll: "31–70" },
  { key: "rightLeg", label: "Правая нога", roll: "71–85" },
  { key: "leftLeg",  label: "Левая нога",  roll: "86–00" }
]);

const RANK_BONUS_LABELS = Object.freeze({
  untrained: "−20",
  knows:     "+0",
  trained:   "+10",
  veteran:   "+20",
  expert:    "+30",
  master:    "+40"
});

/** Подбирает печатную акцентную палитру Администратума / фракции по расе и мировоззрению. */
export function resolveDossierTheme(actor) {
  const sys = actor?.system || {};
  const race = String(sys.race || "").trim();
  const align = String(sys.alignment || "loyalist").trim();
  const patron = String(sys.patronGod || "undivided").trim();

  if (race === "drukhari") {
    return { accent: "#145c52", dark: "#0c352f", soft: "#edf7f5", seal: "РЕЕСТР КОММОРРАГА · КАБАЛ" };
  }
  if (race === "ynnari") {
    return { accent: "#17676d", dark: "#0e3e42", soft: "#eef7f8", seal: "СВИТОК ИННАРИ · ШЕПЧУЩИЙ БОГ" };
  }
  if (race === "harlequin") {
    return { accent: "#5d2484", dark: "#36124f", soft: "#f5effa", seal: "ЛИБРЕТТО ЧЁРНОЙ БИБЛИОТЕКИ" };
  }
  if (race === "exodite") {
    return { accent: "#2d5c2b", dark: "#1b3a1a", soft: "#f0f6ee", seal: "ХРОНИКА ДЕВСТВЕННОГО МИРА" };
  }
  if (race === "azuriane") {
    return { accent: "#8d2424", dark: "#541313", soft: "#faf2f2", seal: "ХРОНИКА МИРА-КОРАБЛЯ АЭЛЬДАРИ" };
  }
  if (align === "heretic") {
    const map = {
      khorne:    { accent: "#9c181d", dark: "#5a0b0e", soft: "#fbf0f0" },
      nurgle:    { accent: "#4d6b22", dark: "#2d4012", soft: "#f3f7ec" },
      tzeentch:  { accent: "#1e5ba6", dark: "#113663", soft: "#eef4fb" },
      slaanesh:  { accent: "#8c2378", dark: "#521246", soft: "#f9eff7" },
      undivided: { accent: "#6e261f", dark: "#3d1410", soft: "#f7f1ee" }
    };
    const p = map[patron] || map.undivided;
    return { ...p, seal: "ДОСЬЕ АРХИВРАГА · ЛИБЕР ХАОТИКА" };
  }
  if (sys.isTechpriest) {
    return { accent: "#98271b", dark: "#57140d", soft: "#faf2ef", seal: "РЕГИСТР АДЕПТУС МЕХАНИКУС" };
  }
  return { accent: "#8b1a1a", dark: "#4f1010", soft: "#f8f4ec", seal: "ДЕЛО АДЕПТУС АДМИНИСТРАТУМ" };
}

function _safePortraitUrl(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  if (/^(?:javascript|vbscript|data:text\/html)/i.test(s)) return "";
  return s;
}

function _stripHtmlTags(raw) {
  return String(raw || "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(?:p|div|li|h[1-6])>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function _safeFilename(name) {
  const clean = String(name || "character")
    .replace(/[\\/:*?"<>|]+/g, "")
    .replace(/\s+/g, "_")
    .slice(0, 64);
  return `${clean || "character"}-dossier.html`;
}

function _collectElites(sys) {
  const out = [];
  const seen = new Set();
  const push = (val) => {
    const s = String(val || "").trim();
    if (s && !seen.has(s.toLowerCase())) {
      seen.add(s.toLowerCase());
      out.push(s);
    }
  };
  push(sys.eliteArchetype);
  for (const e of (Array.isArray(sys.eliteArchetypes) ? sys.eliteArchetypes : [])) {
    push(typeof e === "string" ? e : (e?.name || e?.label));
  }
  for (const e of (Array.isArray(sys.chosenElites) ? sys.chosenElites : [])) {
    push(typeof e === "string" ? e : (e?.name || e?.label));
  }
  return out;
}

function _fmtWeaponProp(p) {
  if (!p) return "";
  const key = typeof p === "string" ? p : p.key;
  if (!key) return "";
  const def = WEAPON_PROPERTIES[key];
  const label = def?.label || key;
  if (typeof p === "string") return label;
  const r = p.rating;
  if (r !== undefined && r !== null && r !== "" && r !== 0) {
    const r2 = p.rating2;
    return (r2 !== undefined && r2 !== null && r2 !== "" && r2 !== 0)
      ? `${label} (${r}/${r2})`
      : `${label} (${r})`;
  }
  return label;
}

function _fmtRof(sys) {
  if (sys.weaponClass === "melee") return "ББ";
  const s = Number(sys.rof_single) > 0 ? "S" : "—";
  const semi = Number(sys.rof_semi) > 0 ? String(sys.rof_semi) : "—";
  const full = Number(sys.rof_full) > 0 ? String(sys.rof_full) : "—";
  return `${s}/${semi}/${full}`;
}

function _buildCharMetrics(actor, key) {
  const c = actor?.system?.characteristics?.[key] || {};
  const base = Number(c.base) || 0;
  const imp = IMPROVEMENT_BONUS[c.improvement] || 0;
  const adv = (Number(c.advance) || 0) + imp;
  const total = Number.isFinite(Number(c.total)) ? Number(c.total) : Math.max(0, base + adv);
  const naturalBonus = Math.floor(total / 10);
  const unFromHelper = unnaturalRating(actor, key);
  const derivedBonus = Number.isFinite(Number(c.bonus)) ? Number(c.bonus) : (naturalBonus + unFromHelper);
  const unnatural = Math.max(unFromHelper, Math.max(0, derivedBonus - naturalBonus));
  const bonus = Math.max(derivedBonus, naturalBonus + unnatural);
  return { base, adv, total, bonus, unnatural };
}

function _buildPrintCss(theme) {
  return `
    @page { size: A4 portrait; margin: 10mm; }
    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; background: #e8e2d5; color: #191612; font-family: "PT Serif", "Georgia", "Times New Roman", serif; font-size: 9.4pt; line-height: 1.32; }
    .no-print { position: sticky; top: 0; z-index: 20; display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 10px 18px; background: #141210; color: #f3ead8; border-bottom: 2px solid ${theme.accent}; font-family: "Segoe UI", system-ui, sans-serif; }
    .no-print .tb-title { font-weight: 700; letter-spacing: 0.04em; font-size: 13px; }
    .no-print .tb-actions { display: flex; gap: 8px; }
    .no-print button { padding: 7px 14px; border: 1px solid #c49c4e; border-radius: 3px; background: #261e18; color: #f6edd6; font-weight: 700; font-size: 12.5px; cursor: pointer; }
    .no-print button.is-primary { background: ${theme.accent}; border-color: #f0d48a; color: #ffffff; }
    .no-print button:hover { filter: brightness(1.12); }

    .dossier { max-width: 210mm; margin: 14px auto 26px; padding: 11mm 12mm; background: #fdfbf6; border: 1px solid #c8bfa8; box-shadow: 0 12px 32px rgba(0, 0, 0, 0.22); }
    .seal-bar { display: flex; justify-content: space-between; align-items: center; padding-bottom: 4px; margin-bottom: 8px; border-bottom: 2px solid ${theme.accent}; font-family: "Segoe UI", Arial, sans-serif; font-size: 7.6pt; font-weight: 700; letter-spacing: 0.14em; color: ${theme.accent}; text-transform: uppercase; }

    .head-grid { display: grid; grid-template-columns: auto 1fr; gap: 12px; align-items: start; margin-bottom: 10px; }
    .head-grid.no-img { grid-template-columns: 1fr; }
    .portrait { width: 78px; height: 96px; object-fit: cover; border: 2px solid ${theme.accent}; border-radius: 2px; background: #221d18; }
    .char-name { margin: 0 0 3px; font-size: 18pt; line-height: 1.1; color: ${theme.dark}; letter-spacing: 0.02em; }
    .meta-line { display: flex; flex-wrap: wrap; gap: 5px 12px; font-size: 8.6pt; color: #3a3228; margin-bottom: 6px; }
    .meta-line b { color: #16120e; }

    .vitals-strip { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 5px; }
    .vital-box { padding: 4px 6px; border: 1px solid #c9bea5; border-top: 2px solid ${theme.accent}; background: ${theme.soft}; text-align: center; }
    .vital-k { display: block; font-family: "Segoe UI", Arial, sans-serif; font-size: 6.8pt; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: #5b4f40; }
    .vital-v { display: block; font-size: 10.5pt; font-weight: 700; color: #181410; }
    .vital-sub { display: block; font-size: 7pt; color: #5e5447; }

    .sec { margin-top: 9px; break-inside: avoid; page-break-inside: avoid; }
    .sec.allow-break { break-inside: auto; page-break-inside: auto; }
    .sec-h { margin: 0 0 5px; padding: 2px 7px; background: ${theme.accent}; color: #ffffff; font-family: "Segoe UI", Arial, sans-serif; font-size: 8.2pt; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; display: flex; justify-content: space-between; align-items: center; }
    .sec-h small { font-weight: 400; opacity: 0.9; text-transform: none; letter-spacing: normal; }

    .chars-grid { display: grid; grid-template-columns: repeat(10, minmax(0, 1fr)); gap: 4px; }
    .char-box { border: 1px solid #bfb399; background: #fffdf8; text-align: center; padding: 4px 2px; }
    .char-abbr { font-family: "Segoe UI", Arial, sans-serif; font-size: 8pt; font-weight: 800; color: ${theme.accent}; }
    .char-lbl { font-size: 6.3pt; color: #5c5142; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .char-tot { font-size: 13pt; font-weight: 700; color: #15120e; line-height: 1.15; }
    .char-sub { font-size: 6.7pt; color: #5b5042; }
    .char-bon { margin-top: 2px; padding-top: 2px; border-top: 1px dashed #d3c9b2; font-size: 7.4pt; font-weight: 700; color: ${theme.dark}; }

    .two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .armor-grid { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 4px; }
    .loc-box { border: 1px solid #bfb399; background: ${theme.soft}; padding: 4px 5px; text-align: center; }
    .loc-name { font-weight: 700; font-size: 7.8pt; color: #191510; }
    .loc-roll { font-size: 6.8pt; color: #675a4a; }
    .loc-ap { font-size: 11pt; font-weight: 700; color: ${theme.accent}; }
    .loc-soak { font-size: 7.2pt; color: #3d342a; }
    .ff-line { margin-top: 5px; padding: 4px 7px; border: 1px solid #c9bea5; background: #fffdf8; font-size: 8.2pt; }

    table.dt { width: 100%; border-collapse: collapse; font-size: 8.1pt; }
    table.dt thead { display: table-header-group; }
    table.dt th { background: ${theme.soft}; color: ${theme.dark}; border: 1px solid #c5b99f; padding: 3px 5px; text-align: left; font-family: "Segoe UI", Arial, sans-serif; font-size: 7.4pt; font-weight: 700; }
    table.dt td { border: 1px solid #d7ceb9; padding: 3px 5px; vertical-align: top; }
    table.dt tr:nth-child(even) td { background: #faf7f0; }
    .num { text-align: center; white-space: nowrap; font-variant-numeric: tabular-nums; }
    .tag { display: inline-block; padding: 0 4px; border: 1px solid ${theme.accent}; color: ${theme.accent}; border-radius: 2px; font-size: 6.8pt; font-weight: 700; margin-left: 3px; }

    .skills-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 10px; }
    .sk-row { display: flex; justify-content: space-between; align-items: baseline; gap: 6px; padding: 2px 5px; border-bottom: 1px dotted #cfc5ae; font-size: 8.2pt; }
    .sk-name { font-weight: 600; color: #1b1712; }
    .sk-meta { font-family: "Segoe UI", Arial, sans-serif; font-size: 7.6pt; color: #54493b; white-space: nowrap; }
    .sk-meta b { color: ${theme.dark}; font-size: 8.4pt; }

    .compact-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 5px 10px; }
    .entry-item { padding: 3px 6px; border-left: 2px solid ${theme.accent}; background: #faf7f0; font-size: 8pt; break-inside: avoid; }
    .entry-item strong { color: #191510; }
    .entry-item .entry-note { color: #4d4438; font-size: 7.5pt; margin-top: 1px; }

    .bio-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 4px 10px; font-size: 8.1pt; padding: 5px 7px; border: 1px solid #d5ccb7; background: #fffdf8; }
    .notes-box { margin-top: 5px; padding: 6px 8px; border: 1px solid #d5ccb7; background: #fffdf8; font-size: 8.2pt; white-space: pre-wrap; }
    .muted { color: #6c6050; font-style: italic; font-size: 8pt; }

    @media print {
      * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
      html, body { background: #ffffff !important; }
      .no-print { display: none !important; }
      .dossier { margin: 0 !important; padding: 0 !important; max-width: none !important; border: none !important; box-shadow: none !important; background: #ffffff !important; }
    }
  `;
}

/**
 * Генерирует самодостаточный A4 HTML-документ досье персонажа для печати / PDF.
 * 100% чистая функция (без зависимости от DOM/Foundry) — пригодна для юнит-тестов.
 */
export function buildCharacterPrintHtml(actor) {
  const sys = actor?.system || {};
  const items = actorItemsArray(actor);
  const theme = resolveDossierTheme(actor);

  const charName = String(actor?.name || "Безымянный персонаж");
  const raceDef = RACES[sys.race];
  const raceLabel = raceDef?.label || String(sys.race || "Не указана");
  const subraceStr = String(sys.subrace || "").trim();
  const archetypeStr = String(sys.archetype || "—").trim() || "—";
  const elites = _collectElites(sys);
  const alignLabel = ALIGNMENT_LABELS[sys.alignment] || String(sys.alignment || "Лоялист");
  const patronLabel = sys.alignment === "heretic" && sys.patronGod
    ? (CHAOS_PATRONS_MAP[sys.patronGod]?.label || sys.patronGod)
    : "";
  const virtueLabel = sys.alignment === "loyalist" && sys.virtue
    ? (VIRTUE_LABELS[sys.virtue] || sys.virtue)
    : "";

  const xp = sys.experience || {};
  const xpTotal = Number(xp.total) || 0;
  const xpSpent = Number(xp.spent) || 0;
  const xpCur = Number.isFinite(Number(xp.current)) ? Number(xp.current) : (xpTotal - xpSpent);

  const wnd = sys.wounds || {};
  const fat = sys.fatigue || {};
  const fate = sys.fate || {};
  const fTerm = fateTerm(sys);
  const dm = sys.deadMight || {};
  const cor = sys.corruption || {};
  const ins = sys.insanity || {};
  const mov = sys.movement || {};

  const portraitUrl = _safePortraitUrl(actor?.img);
  const portraitHtml = portraitUrl
    ? `<img class="portrait" src="${esc(portraitUrl)}" alt="${esc(charName)}"/>`
    : "";

  // ── 1. Шапка и ключевые показатели ─────────────────────────────────────────
  const vitalsBoxes = [
    `<div class="vital-box"><span class="vital-k">Раны / Крит</span><span class="vital-v">${Number(wnd.value) || 0} / ${Number(wnd.max) || 0}</span><span class="vital-sub">Крит: ${Number(wnd.critical) || 0}</span></div>`,
    `<div class="vital-box"><span class="vital-k">Усталость</span><span class="vital-v">${Number(fat.value) || 0} / ${Number(fat.max) || 0}</span><span class="vital-sub">Иниц.: ${Number(sys.initiative) || 0}</span></div>`,
    `<div class="vital-box"><span class="vital-k">${esc(fTerm.plural)}</span><span class="vital-v">${Number(fate.value) || 0} / ${Number(fate.max) || 0}</span><span class="vital-sub">${Number(fate.burned) > 0 ? `Сожжено: ${Number(fate.burned)}` : (Number(dm.max) > 0 ? `ММ: ${Number(dm.value) || 0}/${Number(dm.max)}` : "Пул сессии")}</span></div>`,
    `<div class="vital-box"><span class="vital-k">Опыт (XP)</span><span class="vital-v">${xpCur}</span><span class="vital-sub">Потр. ${xpSpent} / Всего ${xpTotal}</span></div>`,
    `<div class="vital-box"><span class="vital-k">Порча / Безумие</span><span class="vital-v">${Number(cor.value) || 0} / ${Number(ins.value) || 0}</span><span class="vital-sub">Cor.b ${Math.floor((Number(cor.value) || 0) / 10)} · Ins.b ${Math.floor((Number(ins.value) || 0) / 10)}</span></div>`,
    `<div class="vital-box"><span class="vital-k">Движение (м)</span><span class="vital-v">${Number(mov.halfMove) || 0}/${Number(mov.move) || 0}/${Number(mov.charge) || 0}/${Number(mov.run) || 0}</span><span class="vital-sub">Размер: ${Number(sys.sizeTotal ?? sys.size) || 0}</span></div>`
  ].join("");

  const headerHtml = `<header class="head-grid ${portraitUrl ? "" : "no-img"}">
    ${portraitHtml}
    <div>
      <h1 class="char-name">${esc(charName)}</h1>
      <div class="meta-line">
        <span><b>Раса:</b> ${esc(raceLabel)}${subraceStr ? ` (${esc(subraceStr)})` : ""}</span>
        <span><b>Архетип:</b> ${esc(archetypeStr)}</span>
        ${elites.length ? `<span><b>Элиты:</b> ${esc(elites.join(", "))}</span>` : ""}
        <span><b>Сторона:</b> ${esc(alignLabel)}${patronLabel ? ` · Покровитель: ${esc(patronLabel)}` : ""}${virtueLabel ? ` · Добродетель: ${esc(virtueLabel)}` : ""}</span>
        ${Number(dm.max) > 0 ? `<span><b>Мёртвое Могущество:</b> ${Number(dm.value) || 0} / ${Number(dm.max)}</span>` : ""}
        ${Number(sys.faithPoints?.max) > 0 ? `<span><b>Очки Веры:</b> ${Number(sys.faithPoints.value) || 0} / ${Number(sys.faithPoints.max)}</span>` : ""}
      </div>
      <div class="vitals-strip">${vitalsBoxes}</div>
    </div>
  </header>`;

  // ── 2. 10 Характеристик ───────────────────────────────────────────────────
  const charMetrics = {};
  const charsCells = Object.entries(CHARACTERISTICS).map(([key, def]) => {
    const m = _buildCharMetrics(actor, key);
    charMetrics[key] = m;
    const unStr = m.unnatural > 0 ? ` (+${m.unnatural} Un)` : "";
    return `<div class="char-box">
      <div class="char-abbr">${esc(def.abbr)}</div>
      <div class="char-lbl">${esc(def.label)}</div>
      <div class="char-tot">${m.total}</div>
      <div class="char-sub">Б:${m.base} +${m.adv}</div>
      <div class="char-bon">Бон: ${m.bonus}${esc(unStr)}</div>
    </div>`;
  }).join("");

  const charsHtml = `<section class="sec">
    <h2 class="sec-h"><span>Характеристики</span><small>База + Прокачка · Бонус (+Сверхъест.)</small></h2>
    <div class="chars-grid">${charsCells}</div>
  </section>`;

  // ── 3. Броня, Поглощение и Силовые поля ────────────────────────────────────
  const abs = sys.absorption || {};
  const armorOnly = abs.armorOnly || sys.armor || {};
  const tbDefault = Number.isFinite(Number(abs.toughnessBonus)) ? Number(abs.toughnessBonus) : (charMetrics.t?.bonus || 0);
  const armorCells = HIT_LOC_ROWS.map(loc => {
    const ap = Number(armorOnly[loc.key] ?? sys.armor?.[loc.key]) || 0;
    const tb = Number(abs.tbByZone?.[loc.key] ?? tbDefault) || 0;
    const soak = Number.isFinite(Number(abs[loc.key])) ? Number(abs[loc.key]) : (ap + tb);
    return `<div class="loc-box">
      <div class="loc-name">${esc(loc.label)}</div>
      <div class="loc-roll">${esc(loc.roll)}</div>
      <div class="loc-ap">AP ${ap}</div>
      <div class="loc-soak">Погл.: <b>${soak}</b> (T.b ${tb})</div>
    </div>`;
  }).join("");

  const wornArmors = items.filter(i => i.type === "armor" && i.system?.equipped);
  const forcefields = items.filter(i => i.type === "forcefield");
  const modFields = Array.isArray(abs.modForceFields) ? abs.modForceFields : [];
  const ffParts = [
    ...forcefields.map(f => {
      const fs = f.system || {};
      const rating = Number(fs.currentRating || fs.ratingMax) || 0;
      const ov = Number(fs.overloadThreshold) || 0;
      const st = fs.status === "active" ? "акт." : (fs.equipped ? "над." : "выкл.");
      return `${f.name} (Рейт. ${rating}${ov ? `, Перегр. ${ov}` : ""}, ${st})`;
    }),
    ...modFields.map(mf => `${mf.name || "Поле"} (Рейт. ${Number(mf.rating) || 0})`)
  ];
  const armorNotes = [
    wornArmors.length ? `<b>Надетая броня:</b> ${wornArmors.map(a => `${esc(a.name)} (${esc(ITEM_QUALITY[a.system?.quality]?.abbr || "Comm.Q")})`).join(", ")}` : "",
    ffParts.length ? `<b>Силовые поля:</b> ${ffParts.map(esc).join(" · ")}` : ""
  ].filter(Boolean).join(" &nbsp;|&nbsp; ");

  const armorHtml = `<section class="sec">
    <h2 class="sec-h"><span>Броня, Поглощение и Силовые Поля</span><small>AP + Бонус Стойкости (T.b ${tbDefault})</small></h2>
    <div class="armor-grid">${armorCells}</div>
    ${armorNotes ? `<div class="ff-line">${armorNotes}</div>` : ""}
  </section>`;

  // ── 4. Таблица оружия ─────────────────────────────────────────────────────
  const weapons = items.filter(i => i.type === "weapon");
  const weaponRows = weapons.map(w => {
    const ws = w.system || {};
    const cls = WEAPON_CLASSES[ws.weaponClass] || ws.weaponClass || "—";
    const rng = ws.weaponClass === "melee" ? (ws.reach ? `Д ${ws.reach}` : "ББ") : (Number(ws.range) > 0 ? `${ws.range} м` : "—");
    const dmgType = DMG_ABBR[ws.damageType] || DAMAGE_TYPES[ws.damageType]?.[0] || "";
    const dmg = `${ws.damage || "—"}${dmgType ? ` ${dmgType}` : ""}`;
    const clip = Number(ws.magazineMax) > 0 ? `${Number(ws.magazineCur) || 0}/${Number(ws.magazineMax)}` : "—";
    const qual = ITEM_QUALITY[ws.quality]?.abbr || "Comm.Q";
    const propsArr = (Array.isArray(ws.weaponProps) ? ws.weaponProps.map(_fmtWeaponProp).filter(Boolean) : []);
    if (ws.special) propsArr.push(String(ws.special).trim());
    const eqTag = ws.equipped ? `<span class="tag">Экип</span>` : "";
    return `<tr>
      <td><b>${esc(w.name)}</b>${eqTag}</td>
      <td>${esc(cls)}</td>
      <td class="num">${esc(rng)}</td>
      <td class="num">${esc(_fmtRof(ws))}</td>
      <td class="num">${esc(dmg)}</td>
      <td class="num">${Number(ws.penetration) || 0}</td>
      <td class="num">${esc(clip)}</td>
      <td class="num">${esc(qual)}</td>
      <td>${esc(propsArr.join(", ") || "—")}</td>
    </tr>`;
  }).join("");

  const weaponsHtml = `<section class="sec allow-break">
    <h2 class="sec-h"><span>Вооружение</span><small>Позиций: ${weapons.length}</small></h2>
    ${weapons.length
      ? `<table class="dt"><thead><tr><th>Название</th><th>Класс</th><th class="num">Дальн.</th><th class="num">Скор.</th><th class="num">Урон</th><th class="num">Pen</th><th class="num">Маг.</th><th class="num">Кач.</th><th>Свойства</th></tr></thead><tbody>${weaponRows}</tbody></table>`
      : `<div class="muted">Оружие не добавлено.</div>`}
  </section>`;

  // ── 5. Тренированные навыки и групповые навыки ────────────────────────────
  const skillRows = [];
  const rawSkills = sys.skills || {};
  for (const [k, def] of Object.entries(SKILLS_DEF)) {
    const sk = rawSkills[k];
    if (!sk || !sk.rank || sk.rank === "untrained") continue;
    const chVal = charMetrics[def.char]?.total || 0;
    const rBonus = SKILL_RANKS[sk.rank]?.bonus ?? 0;
    const target = Number.isFinite(Number(sk.total)) ? Number(sk.total) : (chVal + rBonus);
    skillRows.push({
      label: def.label,
      abbr: CHARACTERISTICS[def.char]?.abbr || def.char,
      tier: RANK_BONUS_LABELS[sk.rank] || "+0",
      target
    });
  }
  const rawGroups = sys.groupSkills || {};
  for (const [gk, def] of Object.entries(GROUP_SKILLS_DEF)) {
    const list = Array.isArray(rawGroups[gk]) ? rawGroups[gk] : [];
    for (const entry of list) {
      if (!entry) continue;
      const rank = entry.rank || "knows";
      const chKey = entry.char || def.char;
      const chVal = charMetrics[chKey]?.total || 0;
      const rBonus = SKILL_RANKS[rank]?.bonus ?? 0;
      const target = Number.isFinite(Number(entry.total)) ? Number(entry.total) : (chVal + rBonus);
      const spec = ruSpecialty(entry.name || entry.specialty || "");
      skillRows.push({
        label: spec ? `${def.label} (${spec})` : def.label,
        abbr: CHARACTERISTICS[chKey]?.abbr || chKey,
        tier: RANK_BONUS_LABELS[rank] || "+0",
        target
      });
    }
  }
  skillRows.sort((a, b) => a.label.localeCompare(b.label, "ru"));

  const skillsHtml = `<section class="sec allow-break">
    <h2 class="sec-h"><span>Тренированные и Групповые Навыки</span><small>Изучено: ${skillRows.length}</small></h2>
    ${skillRows.length
      ? `<div class="skills-grid">${skillRows.map(s => `<div class="sk-row"><span class="sk-name">${esc(s.label)}</span><span class="sk-meta">${esc(s.abbr)} · ${esc(s.tier)} → <b>${s.target}</b></span></div>`).join("")}</div>`
      : `<div class="muted">Нет изученных навыков (базовые тесты идут со штрафом −20).</div>`}
  </section>`;

  // ── 6. Таланты, Черты, Мутации и Импланты ─────────────────────────────────
  const talents = items.filter(i => i.type === "talent");
  const traits = items.filter(i => i.type === "trait" || i.type === "ability");
  const mutations = items.filter(i => i.type === "mutation" || i.type === "mentalDisorder");
  const implants = items.filter(i => i.type === "implant" || i.type === "cybernetic");

  const renderCompactList = (list, fn) => list.length
    ? `<div class="compact-grid">${list.map(fn).join("")}</div>`
    : `<div class="muted">— нет —</div>`;

  const talentsHtml = renderCompactList(talents, t => {
    const ts = t.system || {};
    const tierTag = Number(ts.tier) > 0 ? `Ур.${ts.tier}` : "";
    const spec = ts.specialization ? ` (${ts.specialization})` : "";
    const note = _stripHtmlTags(ts.benefit || ts.description).slice(0, 160);
    return `<div class="entry-item"><strong>${esc(t.name)}${esc(spec)}</strong>${tierTag ? `<span class="tag">${esc(tierTag)}</span>` : ""}${note ? `<div class="entry-note">${esc(note)}</div>` : ""}</div>`;
  });

  const traitsHtml = renderCompactList(traits, t => {
    const ts = t.system || {};
    const rTag = ts.hasRating ? `(${ts.rating})` : "";
    const note = _stripHtmlTags(ts.benefit || ts.description).slice(0, 160);
    return `<div class="entry-item"><strong>${esc(t.name)}</strong>${rTag && !String(t.name).includes("(") ? `<span class="tag">${esc(rTag)}</span>` : ""}${note ? `<div class="entry-note">${esc(note)}</div>` : ""}</div>`;
  });

  const mutImpCombined = [
    ...mutations.map(m => ({ kind: m.type === "mutation" ? "Мутация" : "Расстр.", item: m })),
    ...implants.map(im => ({ kind: im.type === "implant" ? "Имплант" : "Кибер.", item: im }))
  ];
  const mutImpHtml = renderCompactList(mutImpCombined, ({ kind, item }) => {
    const note = _stripHtmlTags(item.system?.effect || item.system?.benefit || item.system?.description).slice(0, 150);
    return `<div class="entry-item"><strong>${esc(item.name)}</strong><span class="tag">${esc(kind)}</span>${note ? `<div class="entry-note">${esc(note)}</div>` : ""}</div>`;
  });

  const abilitiesHtml = `<section class="sec allow-break">
      <h2 class="sec-h"><span>Таланты</span><small>${talents.length}</small></h2>
      ${talentsHtml}
    </section>
    <section class="sec allow-break">
      <h2 class="sec-h"><span>Черты и Способности</span><small>${traits.length}</small></h2>
      ${traitsHtml}
    </section>
    ${mutImpCombined.length ? `<section class="sec allow-break">
      <h2 class="sec-h"><span>Мутации, Расстройства и Импланты</span><small>${mutImpCombined.length}</small></h2>
      ${mutImpHtml}
    </section>` : ""}`;

  // ── 7. Психосилы и Техночудеса (если псайкер/техножрец или есть силы) ─────
  const psyPowers = items.filter(i => i.type === "psychicPower" || i.type === "navigatorPower");
  const techPowers = items.filter(i => i.type === "techPower");
  let powersHtml = "";
  if (sys.isPsyker || psyPowers.length) {
    const pSys = sys.psyker || {};
    const nat = PSY_NATURES[pSys.class]?.label || pSys.class || "Связанный";
    const pRows = psyPowers.map(p => {
      const ps = p.system || {};
      const act = PSY_ACTIONS[ps.action] || ps.action || "—";
      const eff = _stripHtmlTags(ps.effect || ps.description).slice(0, 140);
      return `<tr><td><b>${esc(p.name)}</b></td><td>${esc(ps.discipline || (p.type === "navigatorPower" ? "Навигатор" : "—"))}</td><td class="num">${esc(act)}</td><td class="num">${esc(ps.range || "—")}</td><td class="num">${esc(ps.damage || "—")}</td><td>${esc(eff || "—")}</td></tr>`;
    }).join("");
    powersHtml += `<section class="sec allow-break">
      <h2 class="sec-h"><span>Психосилы</span><small>PR ${Number(pSys.rating) || 0} · Природа: ${esc(nat)} · Сил: ${psyPowers.length}</small></h2>
      ${psyPowers.length
        ? `<table class="dt"><thead><tr><th>Название</th><th>Дисциплина</th><th class="num">Действие</th><th class="num">Дальн.</th><th class="num">Урон</th><th>Эффект</th></tr></thead><tbody>${pRows}</tbody></table>`
        : `<div class="muted">Психосилы не изучены.</div>`}
    </section>`;
  }
  if (sys.isTechpriest || techPowers.length) {
    const cog = sys.cognition || {};
    const eng = sys.energy || {};
    const tRows = techPowers.map(p => {
      const ps = p.system || {};
      const act = PSY_ACTIONS[ps.action] || ps.action || "—";
      const costStr = `${Number(ps.cognitionCost) || 0} Ког.${Number(ps.energyCost) > 0 ? ` / ${Number(ps.energyCost)} Эн.` : ""}`;
      const eff = _stripHtmlTags(ps.effect || ps.description).slice(0, 140);
      return `<tr><td><b>${esc(p.name)}</b></td><td>${esc(ps.discipline || "—")}</td><td class="num">${esc(act)}</td><td class="num">${esc(costStr)}</td><td class="num">${esc(ps.range || "—")}</td><td>${esc(eff || "—")}</td></tr>`;
    }).join("");
    powersHtml += `<section class="sec allow-break">
      <h2 class="sec-h"><span>Техночудеса</span><small>Когниция ${Number(cog.value) || 0}/${Number(cog.max) || 0} · Энергия ${Number(eng.value) || 0}/${Number(eng.max) || 0}</small></h2>
      ${techPowers.length
        ? `<table class="dt"><thead><tr><th>Название</th><th>Дисциплина</th><th class="num">Действие</th><th class="num">Цена</th><th class="num">Дальн.</th><th>Эффект</th></tr></thead><tbody>${tRows}</tbody></table>`
        : `<div class="muted">Техночудеса не изучены.</div>`}
    </section>`;
  }

  // ── 8. Снаряжение, Препараты, Кошелёк и Биография ─────────────────────────
  const gearItems = items.filter(i => ["gear", "tool", "ammo", "weaponMod", "armorMod"].includes(i.type));
  const drugs = items.filter(i => i.type === "drug");
  const wallet = readActorWallet(actor);
  const walletEntries = Object.entries(wallet)
    .filter(([, amt]) => amt > 0)
    .map(([k, amt]) => {
      const meta = BUILTIN_CURRENCIES.find(c => c.key === k) || resolveArchivedCurrencyMeta(k);
      return `${meta?.short || meta?.name || k}: ${amt}${meta?.symbol ? ` ${meta.symbol}` : ""}`;
    });
  if (Number(sys.profitFactor) > 0) walletEntries.push(`Фактор Прибыли: ${Number(sys.profitFactor)}`);

  const encCur = Number(sys.encumbrance?.current) || 0;
  const encMax = Number(sys.encumbrance?.max) || 0;

  const gearListHtml = gearItems.length
    ? gearItems.map(g => {
        const qty = Number(g.system?.quantity) > 1 ? ` ×${Number(g.system.quantity)}` : "";
        const wt = Number(g.system?.weight) > 0 ? ` (${Number(g.system.weight)} кг)` : "";
        return `<div class="entry-item"><strong>${esc(g.name)}${esc(qty)}</strong>${wt ? `<span class="tag">${esc(wt.trim())}</span>` : ""}</div>`;
      }).join("")
    : `<div class="muted">Снаряжение не указано.</div>`;

  const drugListHtml = drugs.length
    ? drugs.map(d => {
        const ds = d.system || {};
        const cat = DRUG_CATEGORIES[ds.drugCategory] || "Препарат";
        const qty = Number(ds.quantity) > 0 ? ` ×${Number(ds.quantity)}` : "";
        const eff = _stripHtmlTags(ds.effect || ds.description).slice(0, 120);
        return `<div class="entry-item"><strong>${esc(d.name)}${esc(qty)}</strong><span class="tag">${esc(cat)}</span>${eff ? `<div class="entry-note">${esc(eff)}</div>` : ""}</div>`;
      }).join("")
    : `<div class="muted">Препаратов нет.</div>`;

  const gearHtml = `<section class="sec allow-break">
    <h2 class="sec-h"><span>Снаряжение, Химия и Кошелёк</span><small>Вес: ${encCur.toFixed(1)} / ${encMax.toFixed(1)} кг</small></h2>
    <div class="two-col">
      <div>${gearListHtml}</div>
      <div>${drugListHtml}</div>
    </div>
    <div class="ff-line"><b>Кошелёк и ресурсы:</b> ${walletEntries.length ? esc(walletEntries.join(" · ")) : "—"}</div>
  </section>`;

  const bio = sys.bio || {};
  const bioFacts = [
    ["Родной мир", sys.homeworldName || bio.homeworld],
    ["Предсказание", bio.divination],
    ["Пол / Возраст", [bio.gender, Number(bio.age) > 0 ? `${bio.age} лет` : ""].filter(Boolean).join(", ")],
    ["Рост / Телосложение", [bio.height, bio.build].filter(Boolean).join(", ")],
    ["Внешность", [bio.hair, bio.features].filter(Boolean).join(" · ")],
    ["Сувенир / Убеждения", [bio.souvenir, bio.prejudices].filter(Boolean).join(" · ")]
  ].filter(([, v]) => String(v || "").trim());

  const cleanNotes = _stripHtmlTags(sys.notes);
  const bioHtml = (bioFacts.length || cleanNotes)
    ? `<section class="sec allow-break">
        <h2 class="sec-h"><span>Биография и Заметки</span><small>Личное дело</small></h2>
        ${bioFacts.length ? `<div class="bio-grid">${bioFacts.map(([k, v]) => `<div><b>${esc(k)}:</b> ${esc(v)}</div>`).join("")}</div>` : ""}
        ${cleanNotes ? `<div class="notes-box">${esc(cleanNotes)}</div>` : ""}
      </section>`
    : "";

  const dlFilename = _safeFilename(charName);
  const cssText = _buildPrintCss(theme);

  return `<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1"/>
  <title>${esc(charName)} — Досье Warhammer DBC</title>
  <style>${cssText}</style>
</head>
<body>
  <div class="no-print">
    <span class="tb-title">${esc(charName)} · Печатное досье Warhammer DBC (A4)</span>
    <div class="tb-actions">
      <button type="button" class="is-primary" id="wh-print-btn">Печать / Сохранить в PDF</button>
      <button type="button" id="wh-download-btn" data-filename="${esc(dlFilename)}">Скачать HTML</button>
    </div>
  </div>
  <main class="dossier">
    <div class="seal-bar">
      <span>${esc(theme.seal)}</span>
      <span>WARHAMMER DBC · DOSSIER A4</span>
    </div>
    ${headerHtml}
    ${charsHtml}
    ${armorHtml}
    ${weaponsHtml}
    ${skillsHtml}
    ${abilitiesHtml}
    ${powersHtml}
    ${gearHtml}
    ${bioHtml}
  </main>
  <script>
    (function () {
      var printBtn = document.getElementById("wh-print-btn");
      if (printBtn) printBtn.addEventListener("click", function () { window.print(); });
      var dlBtn = document.getElementById("wh-download-btn");
      if (dlBtn) {
        dlBtn.addEventListener("click", function () {
          var fname = dlBtn.getAttribute("data-filename") || "character-dossier.html";
          var blob = new Blob(["<!DOCTYPE html>\\n" + document.documentElement.outerHTML], { type: "text/html;charset=utf-8" });
          var url = URL.createObjectURL(blob);
          var a = document.createElement("a");
          a.href = url;
          a.download = fname;
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
        });
      }
    })();
  </script>
</body>
</html>`;
}

function _triggerHtmlDownload(html, filename) {
  if (typeof document === "undefined") return false;
  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return true;
}

/**
 * Открывает печатную версию досье персонажа в новом окне (с кнопками «Печать / PDF» и «Скачать HTML»).
 * Если браузер заблокировал всплывающее окно — автоматически скачивает `.html`-файл.
 */
export function exportCharacterPdf(actor) {
  const target = actor
    || globalThis.canvas?.tokens?.controlled?.[0]?.actor
    || globalThis.game?.user?.character
    || null;
  if (!target) {
    globalThis.ui?.notifications?.warn("Выберите персонажа или выделите токен для экспорта досье.");
    return { ok: false, mode: "none", filename: "" };
  }

  const html = buildCharacterPrintHtml(target);
  const filename = _safeFilename(target.name);

  if (typeof window !== "undefined" && typeof window.open === "function") {
    try {
      const win = window.open("", "_blank");
      if (win && win.document) {
        win.document.open();
        win.document.write(html);
        win.document.close();
        win.focus?.();
        globalThis.ui?.notifications?.info(`Открыто печатное досье «${target.name}» — нажмите «Печать / Сохранить в PDF».`);
        return { ok: true, mode: "window", filename };
      }
    } catch (err) {
      console.warn("warhammer-dbc | exportCharacterPdf window.open fallback:", err);
    }
  }

  const downloaded = _triggerHtmlDownload(html, filename);
  if (downloaded) {
    globalThis.ui?.notifications?.info(`Всплывающее окно заблокировано — досье «${target.name}» сохранено как ${filename}.`);
    return { ok: true, mode: "download", filename };
  }

  globalThis.ui?.notifications?.warn("Не удалось открыть печатное окно досье.");
  return { ok: false, mode: "none", filename };
}
