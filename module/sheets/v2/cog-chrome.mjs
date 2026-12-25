// module/sheets/v2/cog-chrome.mjs
// Корпус когитатора для окон ApplicationV2: литании, бинарный/рунный кант,
// декоративная рамка и кнопка защиты от авто-синхронизации (lockSync) в шапке.

import { getManualFieldSet, formatManualFieldLabels } from "../../helpers/item-manual-fields.mjs";

export const LITANIES = Object.freeze([
  "+++ ДУХ МАШИНЫ БЛАГОСЛОВЕН +++",
  "+++ ЗНАНИЕ ЕСТЬ СИЛА · ХРАНИ ЕГО +++",
  "+++ ИМПЕРАТОР ЗАЩИЩАЕТ +++",
  "+++ IMPERIUM HUMANI GENERIS +++",
  "+++ AVE OMNISSIAH +++",
  "+++ НЕВИННОСТЬ НИЧЕГО НЕ ДОКАЗЫВАЕТ +++",
  "+++ ПЛОТЬ СЛАБА · СТАЛЬ ВЕЧНА +++",
  "+++ СОМНЕНИЕ — ПЕРВЫЙ ШАГ К ЕРЕСИ +++",
  "+++ ЗАПРОС ПРИНЯТ · ПОЖАЛУЙСТА, ОЖИДАЙТЕ +++",
  "+++ ДАННЫЕ ОСВЯЩЕНЫ ЛИТАНИЕЙ ЦЕЛОСТНОСТИ +++"
]);

const LITANIES_CHAOS = Object.freeze([
  "✶ КРОВЬ КРОВАВОМУ БОГУ ✶", "✶ ВСЁ ИЗМЕНИТСЯ ✶", "✶ ДЕНЬ ГРЯДЁТ — БОГИ ЖДУТ ✶", "✶ СМЕРТЬ ЛОЖНОМУ ИМПЕРАТОРУ ✶",
  "✶ ВАРП ПОМНИТ ТВОЁ ИМЯ ✶", "✶ ЖЕРТВА ПРИНЯТА ✶", "✶ ВОСЕМЬ ПУТЕЙ — ОДНА ЦЕЛЬ ✶"
]);

const LITANIES_NIGHT = Object.freeze([
  "— МЫ ПРИШЛИ ЗА ТОБОЙ —", "— НОСТРАМО НЕ ЗНАЕТ РАССВЕТА —", "— СТРАХ ЕСТЬ ОРУЖИЕ —", "— ВО ТЬМЕ МЫ ДОМА —",
  "— ОТЕЦ ВИДЕЛ ЭТО —", "— ПРАВОСУДИЕ ВОЗДАЁТСЯ КРОВЬЮ —", "— КОГОТЬ ЖДЁТ ПРИКАЗА —"
]);

const LITANIES_AELDARI = Object.freeze([
  "✦ КОНТУР БЕСКОНЕЧНОСТИ ПОМНИТ ✦", "✦ ЗВЕЗДА ИДЕТ ПО ПУТИ ✦", "✦ КАМЕНЬ ДУШ ХРАНИТ ИСКРУ ✦",
  "✦ ПЛАМЯ АСУРИАНА НЕ ГАСНЕТ ✦", "✦ ПРЯДЬ СУДЬБЫ СПЛЕТЕНА ✦"
]);

const LITANIES_DRUKHARI = Object.freeze([
  "❖ КОММОРРА ПЬЁТ ЧУЖУЮ БОЛЬ ❖", "❖ ЖАТВА КЛИНКОВ ПРОДОЛЖАЕТСЯ ❖", "❖ ВОЛЯ КАБАЛА — ЗАКОН ТЕМНОТЫ ❖",
  "❖ НЕ СЫЩЕТ ПОЩАДЫ НИКТО ❖", "❖ ЭФИР ЖАЖДЕТ НОВОЙ ДОБЫЧИ ❖"
]);

const LITANIES_HAEMONCULI = Object.freeze([
  "✠ ПЛОТЬ — ЭТО ЛИШЬ СЫРЬЁ ✠", "✠ КАТАЛОГ КОВЕНА ОБНОВЛЁН ✠", "✠ СМЕРТЬ — ПРИМЕЧАНИЕ НА ПОЛЯХ ✠",
  "✠ АНАТОМИЯ СТРАДАНИЯ БЕЗУПРЕЧНА ✠", "✠ ИХОРОМ СШИТЫ НИТИ ЖИЗНИ ✠"
]);

const LITANIES_HARLEQUIN = Object.freeze([
  "◆ ТАНЕЦ СМЕЮЩЕГОСЯ БОГА БЕСКОНЕЧЕН ◆", "◆ МАСКА ХРАНИТ ИСТИННЫЙ ЛИК ◆", "◆ ЧЁРНАЯ БИБЛИОТЕКА ПОМНИТ ВСЕ АКТЫ ◆",
  "◆ ЗАНАВЕС ПОДНЯТ · ИГРА НАЧАЛАСЬ ◆", "◆ ДОМИНО-ПОЛЕ СКРЫВАЕТ ШАГИ ТРУППЫ ◆"
]);

const LITANIES_NECRON = Object.freeze([
  "☥ ПРОТОКОЛ ПРОБУЖДЕНИЯ ПОДТВЕРЖДЁН ☥", "☥ ГАЛАКТИКА ПРИНАДЛЕЖИТ ВЕЧНЫМ ☥", "☥ НЕКРОДЕРМИС НЕ ЗНАЕТ СМЕРТИ ☥",
  "☥ ВОЛЯ ТРИАРХИИ НЕЗЫБЛЕМА ☥", "☥ ШЕСТЬДЕСЯТ МИЛЛИОНОВ ЛЕТ ПРОШЛИ · МЫ ВЕРНУЛИСЬ ☥"
]);

const RUNES = "ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ✶";
const ELDAR_GLYPHS = "◇◈✧✦⋆❖◈◇";
const HAEM_GLYPHS = "✠×÷†‡·•";
const HARLEQUIN_GLYPHS = "◆◇◈❖♦✧✦◊";
const NECRON_GLYPHS = "☥◈◇⟡⬡❖▪";

const pickOf = (arr, seed) => arr[seed % arr.length];

/** 01-последовательность «бинарного канта» для декоративной ленты. */
export function binaryCant(seed, len = 96) {
  let x = (seed * 9301 + 49297) % 233280, out = "";
  for (let i = 0; i < len; i++) {
    x = (x * 9301 + 49297) % 233280;
    out += (x / 233280) > 0.5 ? "1" : "0";
    if (i % 8 === 7) out += " ";
  }
  return out.trim();
}

/** Случайная литания для нового окна. */
export const randomLitany = () => LITANIES[Math.floor(Math.random() * LITANIES.length)];

/** Рунная/глифическая лента тем («chaos», «night», «aeldari», «drukhari», «haemonculi», «harlequin», «necron») — детерминированно от seed. */
export function themedCant(seed, kind, len = 40) {
  let x = (seed * 7919 + 104729) % 233280, out = "";
  for (let i = 0; i < len; i++) {
    x = (x * 9301 + 49297) % 233280;
    const r = x / 233280;
    if (kind === "chaos") out += RUNES[Math.floor(r * RUNES.length)];
    else if (kind === "aeldari" || kind === "drukhari") out += ELDAR_GLYPHS[Math.floor(r * ELDAR_GLYPHS.length)];
    else if (kind === "haemonculi") out += HAEM_GLYPHS[Math.floor(r * HAEM_GLYPHS.length)];
    else if (kind === "harlequin") out += HARLEQUIN_GLYPHS[Math.floor(r * HARLEQUIN_GLYPHS.length)];
    else if (kind === "necron") out += NECRON_GLYPHS[Math.floor(r * NECRON_GLYPHS.length)];
    else out += r < 0.45 ? "·" : r < 0.75 ? "–" : r < 0.9 ? "—" : " ";
  }
  return out;
}

/**
 * Корпус когитатора для любого окна ApplicationV2 (листы, Хирургеон и т.д.):
 * заклёпки, печать чистоты, нижняя строка с литанией и «бинарным кантом».
 * Окну нужны классы `wh-cog` (+ `wh-holo` для компонентов).
 */
export function decorateCogFrame(el, litany = randomLitany(), seed = Math.floor(Math.random() * 1e5)) {
  if (!el || typeof document === "undefined" || el.querySelector(":scope > .whc-casing")) return;
  const casing = document.createElement("div");
  casing.className = "whc-casing wh-gi-skip";
  casing.innerHTML = `
    <i class="whc-bezel tl" aria-hidden="true"></i><i class="whc-bezel tr" aria-hidden="true"></i>
    <i class="whc-bezel bl" aria-hidden="true"></i><i class="whc-bezel br" aria-hidden="true"></i>
    <i class="whc-gland l" aria-hidden="true"></i><i class="whc-gland r" aria-hidden="true"></i>
    <i class="whc-rivet tl"></i><i class="whc-rivet tr"></i><i class="whc-rivet bl"></i><i class="whc-rivet br"></i>
    <div class="whc-footer" aria-hidden="true">
      <span class="whc-led"></span><span class="whc-litany" data-t="imperium">${litany}</span><span class="whc-litany" data-t="chaos">${pickOf(LITANIES_CHAOS, seed)}</span><span class="whc-litany" data-t="night">${pickOf(LITANIES_NIGHT, seed)}</span><span class="whc-litany" data-t="aeldari">${pickOf(LITANIES_AELDARI, seed)}</span><span class="whc-litany" data-t="drukhari">${pickOf(LITANIES_DRUKHARI, seed)}</span><span class="whc-litany" data-t="haemonculi">${pickOf(LITANIES_HAEMONCULI, seed)}</span><span class="whc-litany" data-t="harlequin">${pickOf(LITANIES_HARLEQUIN, seed)}</span><span class="whc-litany" data-t="necron">${pickOf(LITANIES_NECRON, seed)}</span>
      <span class="whc-cant" data-t="imperium">${binaryCant(seed, 48)}</span><span class="whc-cant" data-t="chaos">${themedCant(seed, "chaos")}</span><span class="whc-cant" data-t="night">${themedCant(seed, "night", 56)}</span><span class="whc-cant" data-t="aeldari">${themedCant(seed, "aeldari", 44)}</span><span class="whc-cant" data-t="drukhari">${themedCant(seed, "drukhari", 44)}</span><span class="whc-cant" data-t="haemonculi">${themedCant(seed, "haemonculi", 48)}</span><span class="whc-cant" data-t="harlequin">${themedCant(seed, "harlequin", 44)}</span><span class="whc-cant" data-t="necron">${themedCant(seed, "necron", 44)}</span>
    </div>`;
  el.appendChild(casing);
  // «Включение экрана» — только при первом открытии; потом перерисовки без вспышки.
  setTimeout(() => el.classList.add("whc-booted"), 150);
}

/** Кнопка защиты от авто-синхронизации (flags.warhammer-dbc.lockSync) в шапке окна. */
export function syncLockSyncChrome(sheet) {
  const el = sheet.element;
  if (!el || typeof el.querySelector !== "function" || typeof document === "undefined") return;
  const header = el.querySelector(":scope > .window-header");
  if (!header) return;
  const doc = sheet.document;
  const canLock = (doc?.documentName === "Actor" || doc?.documentName === "Item")
    && sheet.isEditable && (game.user?.isGM || doc.isOwner);
  const existing = header.querySelector(":scope > .wh-lock-sync-btn");
  if (!canLock) { existing?.remove(); return; }
  const locked = Boolean(doc.getFlag?.("warhammer-dbc", "lockSync"));
  const manualSet = doc.documentName === "Item" ? getManualFieldSet(doc) : new Set();
  const manualSummary = formatManualFieldLabels(manualSet);
  const label = locked
    ? "Защищено от синхронизации (весь документ)"
    : (manualSummary
      ? `Ручные правки защищены: ${manualSummary} · Клик — заблокировать всё · Shift+клик — снять защиту полей`
      : "Защитить от авто-синхронизации");
  const iconCls = locked ? "fa-solid fa-lock" : "fa-solid fa-lock-open";
  let btn = existing;
  if (!btn) {
    btn = document.createElement("button");
    btn.type = "button";
    btn.className = "header-control icon wh-lock-sync-btn";
    btn.dataset.action = "toggleLockSync";
    const firstCtrl = header.querySelector(":scope > .header-control");
    if (firstCtrl) firstCtrl.before(btn);
    else header.appendChild(btn);
  }
  btn.className = `header-control icon wh-lock-sync-btn ${iconCls}${locked ? " is-locked" : (manualSummary ? " has-manual" : "")}`;
  btn.setAttribute("data-tooltip", label);
  btn.setAttribute("aria-label", label);
  btn.setAttribute("aria-pressed", locked ? "true" : "false");
  btn.style.color = locked
    ? "var(--cs-rim-hi, #f0d48a)"
    : (manualSummary ? "var(--cs-acc, #5bf0a8)" : "");

  // Синхронизируем пункт в выпадающем меню шапки, если оно уже отрендерено.
  const menuBtn = el.querySelector('.controls-dropdown [data-action="toggleLockSync"]');
  if (menuBtn) {
    const ico = menuBtn.querySelector("i");
    if (ico) ico.className = iconCls;
    const lbl = menuBtn.querySelector(".control-label");
    if (lbl) lbl.textContent = label;
  }
}
