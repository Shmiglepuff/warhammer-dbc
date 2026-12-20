// module/ui/cogitator-terminal.mjs
// ═══════════════════════════════════════════════════════════════════════════
//  АППАРАТНЫЙ ТЕРМИНАЛ КОГИТАТОРА:
//   • Режимы экрана и цветовые схемы подсветки текста
//     (Люминофор / Логис / Контраст + расширенная палитра когитатора:
//      Розовый, Фиолетовый, Синий, Сине-голубой, Фуксия, Индиго, Бирюзовый, Оранжевый, Красный, Тёмно-зелёный)
//   • Верхняя строка состояния терминала (ID субъекта, LINK, INTEGRITY, WARP, XP)
//   • Реактивные состояния листа: data-integrity, data-warp-drift, data-active-tab
//   • Безопасен для Node-тестов (все обращения к DOM/Foundry защищены).
// ═══════════════════════════════════════════════════════════════════════════

const NS = "warhammer-dbc";
const STORAGE_KEY = `${NS}.uiScreenMode`;

export const SCREEN_MODES = Object.freeze([
  { key: "phosphor",  group: "core",  label: "Люминофор", short: "PHOS", title: "Зелёный люминофор", desc: "Классический изумрудный CRT",    bg: "#06150e", border: "#4dffa6", fg: "#9dffc9" },
  { key: "amber",     group: "core",  label: "Логис",     short: "AMBR", title: "Янтарный логис",     desc: "Тёплый монохромный янтарь",     bg: "#171005", border: "#f2b84b", fg: "#ffe19c" },
  { key: "contrast",  group: "core",  label: "Контраст",  short: "HC",   title: "Высокий контраст",   desc: "Максимум чёткости и линий",      bg: "#050708", border: "#e6f5ee", fg: "#ffffff" },
  { key: "pink",      group: "color", label: "Розовый",   short: "PINK", title: "Розовый неон",       desc: "Неоново-розовый люминофор",      bg: "#1a0612", border: "#ff6eb8", fg: "#ffd6eb" },
  { key: "violet",    group: "color", label: "Фиолет.",   short: "VIO",  title: "Фиолетовый",         desc: "Варп-фиолетовая подсветка",      bg: "#12081e", border: "#b378ff", fg: "#ebd8ff" },
  { key: "blue",      group: "color", label: "Синий",     short: "BLUE", title: "Синий кобальт",      desc: "Глубокий корабельный синий",     bg: "#060d1f", border: "#4d8eff", fg: "#d0e2ff" },
  { key: "cyan",      group: "color", label: "Голубой",   short: "CYAN", title: "Сине-голубой",       desc: "Холодная сине-голубая подсветка", bg: "#06131f", border: "#46c8ff", fg: "#cdeeff" },
  { key: "magenta",   group: "color", label: "Фуксия",    short: "MGNT", title: "Пурпур / Фуксия",    desc: "Яркий пурпурный когитатор",      bg: "#18061a", border: "#e854e0", fg: "#ffd4fc" },
  { key: "indigo",    group: "color", label: "Индиго",    short: "INDG", title: "Индиго",             desc: "Сумеречный астральный индиго",   bg: "#09091f", border: "#7c7eff", fg: "#d9daff" },
  { key: "teal",      group: "color", label: "Бирюза",    short: "TEAL", title: "Бирюзовый",          desc: "Ледяная бирюза ауспекса",        bg: "#051614", border: "#36e6c4", fg: "#c2fff3" },
  { key: "orange",    group: "color", label: "Оранжевый", short: "ORNG", title: "Оранжевый",          desc: "Кузнечный оранж Механикус",      bg: "#1a0b05", border: "#ff7f42", fg: "#ffd6bf" },
  { key: "crimson",   group: "color", label: "Красный",   short: "CRIM", title: "Красный",            desc: "Боевой алый когитатор",          bg: "#190708", border: "#eb4d4b", fg: "#ffd0ce" },
  { key: "darkgreen", group: "color", label: "Тём.-зел.", short: "DGRN", title: "Тёмно-зелёный",      desc: "Сдержанная глубокая зелень",     bg: "#06140c", border: "#329958", fg: "#a9dbb8" }
]);

export const CORE_SCREEN_MODES = Object.freeze(SCREEN_MODES.filter(m => m.group === "core"));
export const COLOR_SCREEN_MODES = Object.freeze(SCREEN_MODES.filter(m => m.group === "color"));
export const SCREEN_MODE_MAP = Object.freeze(Object.fromEntries(SCREEN_MODES.map(m => [m.key, m])));

const MODE_BY_KEY = new Map(SCREEN_MODES.map(m => [m.key, m]));
const VALID_MODES = new Set(MODE_BY_KEY.keys());

/** Определяет, какая вкладка относится к варпу/психосилам/демонологии. */
export const WARP_TABS = new Set(["psy", "possession", "warp", "powers", "daemon", "daemonlore", "apotheosis", "night"]);

export { resolveHitScan } from "./hit-scan/index.mjs";

function readEarlyMode() {
  try {
    const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
    if (!raw) return "phosphor";
    const parsed = raw.startsWith("\"") ? JSON.parse(raw) : raw;
    return VALID_MODES.has(parsed) ? parsed : "phosphor";
  } catch {
    return "phosphor";
  }
}

export function currentScreenMode() {
  try {
    const v = globalThis.game?.settings?.get(NS, "uiScreenMode");
    if (VALID_MODES.has(v)) return v;
  } catch { /* ещё не зарегистрировано */ }
  return readEarlyMode();
}

export function applyScreenMode(mode = currentScreenMode()) {
  const m = VALID_MODES.has(mode) ? mode : "phosphor";
  try { globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(m)); } catch { /* ignore */ }
  const root = globalThis.document?.documentElement;
  if (!root) return m;
  for (const c of [...root.classList]) if (c.startsWith("wh-mode-")) root.classList.remove(c);
  root.classList.add(`wh-mode-${m}`);
  root.dataset.whScreenMode = m;
  globalThis.document?.querySelectorAll?.(".whc-mode-btn[data-screen-mode]")?.forEach(btn => {
    const active = btn.dataset.screenMode === m;
    btn.classList.toggle("is-on", active);
    btn.setAttribute("aria-pressed", String(active));
  });
  const extInfo = MODE_BY_KEY.get(m);
  const isExt = extInfo?.group === "color";
  globalThis.document?.querySelectorAll?.(".whc-mode-ext")?.forEach(pill => {
    pill.hidden = !isExt;
    if (isExt) {
      pill.style.setProperty("--ext-c", extInfo.border);
      pill.setAttribute("data-tooltip", `Цветовая подсветка из настроек: ${extInfo.title}`);
      const txt = pill.querySelector(".whc-mode-ext-lbl");
      if (txt) txt.textContent = extInfo.label;
    }
  });
  return m;
}

export async function setScreenMode(mode) {
  const m = applyScreenMode(mode);
  try {
    if (globalThis.game?.settings?.settings?.has?.(`${NS}.uiScreenMode`)) {
      await globalThis.game.settings.set(NS, "uiScreenMode", m);
    }
  } catch { /* fallback localStorage already saved */ }
  return m;
}

export function registerScreenModeSetting() {
  if (!globalThis.game?.settings) return;
  try {
    game.settings.register(NS, "uiScreenMode", {
      name: "Палитра Когитатора и подсветка текста",
      hint: "Зелёный люминофор, Янтарный логис, Высокий контраст или цветовая палитра (розовый, фиолетовый, синий, голубой, фуксия, индиго, бирюзовый, оранжевый, красный, тёмно-зелёный).",
      scope: "client",
      config: false,
      type: String,
      default: "phosphor",
      choices: Object.fromEntries(SCREEN_MODES.map(m => [m.key, m.title])),
      onChange: v => applyScreenMode(v)
    });
  } catch { /* already registered */ }
  applyScreenMode();
}

/**
 * Вычисляет реактивные метрики терминала по данным актора:
 *  • integrity: nominal | warning | critical (по Ранам, Криту, Усталости)
 *  • warpDrift: none | low | high | critical (по Порче и Безумию)
 *  • xp: { current, spent, total }
 */
export function evaluateTerminalState(actor) {
  if (!actor?.system) {
    return {
      subjectId: "NODE-040",
      integrity: "nominal",
      integrityLabel: "OPTIMAL",
      warpDrift: "none",
      warpLabel: "CLEAN",
      xp: null,
      wounds: null
    };
  }
  const sys = actor.system;
  const rawId = String(actor.id || "000000").replace(/[^a-zA-Z0-9]/g, "").slice(0, 6).toUpperCase() || "000000";
  const prefix = actor.documentName === "Item" ? "ITEM"
    : actor.type === "character" ? "SUBJ"
    : actor.type === "daemon" ? "DAEMON"
    : actor.type === "demonPrince" ? "PRINCE"
    : actor.type === "ship" ? "VOID"
    : actor.type === "vehicle" ? "ARMOR"
    : actor.type === "horde" ? "HORDE"
    : "ENTITY";

  // ── Целостность (Раны / Корпус корабля / Структура техники / Магнитуда Орды) ──
  let wVal = 0;
  let wMax = 0;
  let wCrit = 0;
  if (actor.type === "ship") {
    wVal = Number(sys.hullIntegrity?.value ?? sys.hull?.value ?? 0);
    wMax = Number(sys.hullIntegrity?.max || sys.derived?.hullIntegrityMax || sys.hull?.max || 0);
    wCrit = Number(sys.hullIntegrity?.critical ?? 0);
  } else if (actor.type === "vehicle") {
    wVal = Number(sys.structure?.value ?? 0);
    wMax = Number(sys.structure?.max ?? 0);
    wCrit = Number(sys.structure?.critical ?? 0);
  } else if (actor.type === "horde") {
    wVal = Number(sys.magnitude?.value ?? 0);
    wMax = Number(sys.magnitude?.start ?? sys.magnitude?.max ?? 0);
    wCrit = 0;
  } else {
    wVal = Number(sys.wounds?.value ?? sys.hullIntegrity?.value ?? sys.structure?.value ?? sys.magnitude?.value ?? 0);
    wMax = Number(sys.wounds?.max ?? sys.hullIntegrity?.max ?? sys.structure?.max ?? sys.magnitude?.start ?? 0);
    wCrit = Number(sys.wounds?.critical ?? sys.structure?.critical ?? 0);
  }
  const fVal = Number(sys.fatigue?.value ?? 0);
  const fMax = Number(sys.fatigue?.max ?? 0);
  const isDead = Boolean(sys.dead || sys.conditions?.dead || (actor.type === "horde" && wMax > 0 && wVal <= 0));

  let integrity = "nominal";
  let integrityLabel = "OPTIMAL";
  if (isDead || wCrit > 0 || (wMax > 0 && wVal <= Math.max(2, Math.floor(wMax * 0.25)))) {
    integrity = "critical";
    integrityLabel = isDead ? "FLATLINE" : "CRITICAL INTEGRITY";
  } else if ((wMax > 0 && wVal <= Math.floor(wMax * 0.5)) || (fMax > 0 && fVal >= fMax)) {
    integrity = "warning";
    integrityLabel = "DAMAGED // ALERT";
  }

  // ── Варп-дрейф (Порча / Безумие) ──
  const cor = Number(sys.corruption?.value ?? 0);
  const ins = Number(sys.insanity?.value ?? 0);
  const peak = Math.max(cor, ins);
  let warpDrift = "none";
  let warpLabel = "STABLE";
  if (peak >= 70) { warpDrift = "critical"; warpLabel = `WARP ${peak}`; }
  else if (peak >= 40) { warpDrift = "high"; warpLabel = `DRIFT ${peak}`; }
  else if (peak >= 15) { warpDrift = "low"; warpLabel = `TRACE ${peak}`; }

  // ── Опыт ──
  const hasXp = (
    actor.type === "character"
    || ((actor.type === "daemon" || actor.type === "demonPrince") && Number(sys.experience?.total ?? 0) > 0)
  ) && sys.experience != null;
  const xp = hasXp ? {
    current: Number(sys.experience.current ?? 0),
    spent: Number(sys.experience.spent ?? 0),
    total: Number(sys.experience.total ?? 0)
  } : null;

  return {
    subjectId: `${prefix}-${rawId}`,
    integrity,
    integrityLabel,
    warpDrift,
    warpLabel,
    xp,
    wounds: wMax > 0 ? { value: wVal, max: wMax, critical: wCrit } : null
  };
}

/**
 * Синхронизирует реактивные атрибуты окна (.wh-cog) и верхнюю планку состояния терминала.
 */
export function syncTerminalCasing(el, { actor = null, activeTab = "", onXpClick = null } = {}) {
  if (!el || typeof el.querySelector !== "function") return;
  const state = evaluateTerminalState(actor);
  const mode = currentScreenMode();

  if (el.dataset.integrity !== state.integrity) el.dataset.integrity = state.integrity;
  if (el.dataset.warpDrift !== state.warpDrift) el.dataset.warpDrift = state.warpDrift;
  if (activeTab) {
    if (el.dataset.activeTab !== activeTab) el.dataset.activeTab = activeTab;
    el.classList.toggle("whc-warp-channel", WARP_TABS.has(activeTab));
  }

  const header = el.querySelector(":scope > .window-header");
  if (!header) return;

  let bar = el.querySelector(":scope > .whc-term-bar");
  if (!bar) {
    bar = document.createElement("div");
    bar.className = "whc-term-bar wh-gi-skip";
    header.after(bar);
    bar.addEventListener("click", ev => {
      const mBtn = ev.target.closest?.(".whc-mode-btn[data-screen-mode]");
      if (mBtn) {
        ev.preventDefault();
        ev.stopPropagation();
        setScreenMode(mBtn.dataset.screenMode);
        return;
      }
      const xpBtn = ev.target.closest?.(".whc-term-xp");
      if (xpBtn && typeof bar._onXpClick === "function") {
        ev.preventDefault();
        ev.stopPropagation();
        bar._onXpClick();
      }
    });
  }
  bar._onXpClick = onXpClick;

  // Не пересобираем innerHTML шапки терминала на каждой перерисовке, если состояние не менялось.
  const sig = `${state.subjectId}|${state.integrity}|${state.integrityLabel}|${state.warpDrift}|${state.warpLabel}|${state.xp ? `${state.xp.current}/${state.xp.total}/${state.xp.spent}` : ""}|${mode}`;
  if (bar._whSig === sig) return;
  bar._whSig = sig;

  const xpHtml = state.xp
    ? `<button type="button" class="whc-term-xp cg-raw" data-tooltip="Опыт: свободно ${state.xp.current} / всего ${state.xp.total} (потрачено ${state.xp.spent}). Клик — вкладка «Развитие»" data-tooltip-direction="LEFT"><span class="whc-tk">XP</span><b>${state.xp.current}</b><small>/${state.xp.total}</small></button>`
    : "";

  const warpHtml = state.warpDrift !== "none"
    ? `<span class="whc-term-pill is-warp is-${state.warpDrift}" data-tooltip="Аномалия Порчи / Безумия" data-tooltip-direction="DOWN"><i class="whc-led-dot"></i>${state.warpLabel}</span>`
    : "";

  const modesHtml = CORE_SCREEN_MODES.map(m =>
    `<button type="button" class="whc-mode-btn cg-raw ${m.key === mode ? "is-on" : ""}" data-screen-mode="${m.key}" aria-pressed="${m.key === mode}" data-tooltip="Режим экрана: ${m.title}" data-tooltip-direction="DOWN">${m.label}</button>`
  ).join("");
  const activeMode = MODE_BY_KEY.get(mode);
  const extActive = activeMode?.group === "color";
  const extHtml = `<span class="whc-mode-ext" ${extActive ? "" : "hidden"} style="--ext-c:${extActive ? activeMode.border : "#46c8ff"}" data-tooltip="${extActive ? `Цветовая подсветка из настроек: ${activeMode.title}` : ""}" data-tooltip-direction="DOWN"><i aria-hidden="true"></i><span class="whc-mode-ext-lbl">${extActive ? activeMode.label : ""}</span></span>`;

  bar.innerHTML = `
    <span class="whc-term-id" data-tooltip="Идентификатор протокола и субъекта" data-tooltip-direction="RIGHT"><i>LOGIS //</i> <b>${state.subjectId}</b></span>
    <span class="whc-term-pill is-link" data-tooltip="Канал когитатора активен" data-tooltip-direction="DOWN"><i class="whc-led-dot"></i>LINK</span>
    <span class="whc-term-pill is-int is-${state.integrity}" data-tooltip="Целостность субъекта" data-tooltip-direction="DOWN"><i class="whc-led-dot"></i>${state.integrityLabel}</span>
    ${warpHtml}
    <span class="whc-term-spacer"></span>
    ${xpHtml}
    <div class="whc-mode-switch" role="group" aria-label="Режим экрана">${modesHtml}${extHtml}</div>`;
}

// Инициализируем режим экрана сразу при загрузке модуля (до первого рендера)
applyScreenMode(readEarlyMode());
