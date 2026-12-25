// module/apps/onboarding-tour.mjs
// Интерактивный онбординг-тур для новых игроков Warhammer DBC (Reliquary UI).
// 6 лаконичных шагов с мягкой латунной подсветкой; не блокирует клики и не запирает фокус.

import { NS, esc } from "../helpers/html.mjs";
import { ensureStyle } from "../helpers/lazy-css.mjs";

export const ONBOARDING_SETTING_KEY = "onboardingCompleted";
export const ONBOARDING_VERSION = 1;
const STORAGE_FALLBACK_KEY = "wh-dbc-onboarding-completed";
const OVERLAY_ID = "wh-onboarding-overlay";

/** 6 кратких шагов знакомства с интерфейсом Warhammer DBC. */
export const ONBOARDING_STEPS = Object.freeze([
  Object.freeze({
    id: "welcome", target: null, placement: "center", requireTarget: false, icon: "fa-crown",
    kicker: "КОГИТАТОР ИНИЦИАЛИЗИРОВАН",
    title: "Добро пожаловать в Warhammer DBC",
    body: "Интерфейс Реликвария объединяет тактические панели, боевой HUD, радиальное колесо действий и инструменты 40k прямо поверх сцены. Короткий тур из 6 шагов покажет, где находится всё главное.",
    hint: "Клавиши ← / → листают шаги, Esc закрывает тур. Перезапустить его можно в меню системы или через Ctrl+K."
  }),
  Object.freeze({
    id: "sceneDock", target: "#wh-scene-dock", placement: "right", requireTarget: false, icon: "fa-compass",
    kicker: "ВЕРХНЯЯ ТАКТИЧЕСКАЯ ПАНЕЛЬ",
    title: "Ауспекс мира и Панель управления",
    body: "Здесь собраны живые показания сцены: погода, Завеса Варпа, Ужас, Нексус Сцен, Отрядный режим, жетоны игроков онлайн и быстрые инструменты ГМа.",
    hint: "Панель можно перетащить в удобное место экрана или свернуть в компактный режим."
  }),
  Object.freeze({
    id: "actionWheel", target: "#canvas", placement: "center", requireTarget: false, icon: "fa-crosshairs",
    kicker: "РАДИАЛЬНОЕ МЕНЮ НА КАРТЕ",
    title: "Колесо действий на ПКМ",
    body: "Правый клик по токену открывает быстрое радиальное меню атак, защиты, психосил, техно-действий и боевых манёвров.",
    hint: "Зажмите Shift + ПКМ по токену, чтобы открыть стандартное контекстное меню Foundry."
  }),
  Object.freeze({
    id: "hud", target: "#wh-hud", placement: "top", requireTarget: false, icon: "fa-shield-halved",
    kicker: "НИЖНЯЯ ТАКТИЧЕСКАЯ КОНСОЛЬ",
    title: "Боевой Когитатор (HUD)",
    body: "Выделите токен персонажа, техники или корабля — снизу появятся быстрые атаки, реакции, стойки, ресурсы и активные статусы.",
    hint: "Большинство боевых бросков и смену стойки можно делать прямо из HUD, не открывая лист."
  }),
  Object.freeze({
    id: "palette", target: "#wh-scene-dock", placement: "bottom", requireTarget: false, icon: "fa-terminal",
    kicker: "МГНОВЕННЫЙ ПОИСК И ТЕГИ",
    title: "Палитра команд (Ctrl+K) и Энричеры",
    body: "Нажмите Ctrl+K для мгновенного поиска окон, навыков, оружия и утилит. В журналах и чате теги @Check, @Damage и @Template запускают броски и шаблоны в 1 клик.",
    hint: "Палитра команд доступна из любого окна системы по сочетанию Ctrl+K."
  }),
  Object.freeze({
    id: "squadAndSettings", target: "#wh-sector, #sidebar", placement: "left", requireTarget: false, icon: "fa-sliders",
    kicker: "ОТРЯД, КАРТОГРАФ И НАСТРОЙКИ",
    title: "Отрядный режим, Картограф и Настройки",
    body: "Сверху открывается звёздная карта сектора, в отрядном окне ведётся пул Когезии, а в настройках системы доступны темы оформления (Империум, Хаос, Нострамо, Аэльдари), VFX и режим производительности FPS.",
    hint: "Тур можно пройти повторно в любой момент через Настройки системы или Ctrl+K."
  })
]);

let _activeState = null;
let _autoStartTimer = null;
let _autoStartAttempted = false;

/** Фильтрует шаги по наличию целевых селекторов (requireTarget: true пропускается, иначе фолбэк в центр). */
export function filterAvailableSteps(steps = ONBOARDING_STEPS, selectorExistsFn = null) {
  const hasFn = typeof selectorExistsFn === "function";
  const out = [];
  for (const step of (Array.isArray(steps) ? steps : [])) {
    if (!step || typeof step !== "object") continue;
    const rawTarget = typeof step.target === "string" ? step.target.trim() : "";
    if (!rawTarget) { out.push({ ...step, resolvedTarget: null, anchored: false }); continue; }
    let matched = null;
    if (hasFn) {
      for (const sel of rawTarget.split(",").map(s => s.trim()).filter(Boolean)) {
        try { if (selectorExistsFn(sel)) { matched = sel; break; } } catch { /* ignore */ }
      }
    }
    if (matched) out.push({ ...step, resolvedTarget: matched, anchored: true });
    else if (step.requireTarget !== true) out.push({ ...step, resolvedTarget: null, anchored: false });
  }
  return out;
}

/** Ограничивает индекс шага в допустимых границах `[0, totalSteps - 1]`. */
export function clampStepIndex(index, totalSteps) {
  const total = Math.max(0, Math.trunc(Number(totalSteps) || 0));
  return total === 0 ? 0 : Math.max(0, Math.min(total - 1, Math.trunc(Number(index) || 0)));
}

/** Чистый расчёт позиции карточки тура строго в пределах вьюпорта. */
export function computePopoverPosition(targetRect, cardSize, viewport, preferredPlacement = "bottom", margin = 16) {
  const vw = Math.max(320, Number(viewport?.width) || 1280);
  const vh = Math.max(240, Number(viewport?.height) || 720);
  const cw = Math.min(vw - margin * 2, Math.max(240, Number(cardSize?.width) || 380));
  const ch = Math.min(vh - margin * 2, Math.max(160, Number(cardSize?.height) || 240));
  const clampX = (x) => Math.round(Math.max(margin, Math.min(vw - cw - margin, x)));
  const clampY = (y) => Math.round(Math.max(margin, Math.min(vh - ch - margin, y)));
  const centered = () => ({ left: clampX((vw - cw) / 2), top: clampY((vh - ch) / 2), mode: "centered", placement: "center" });

  if (!targetRect || preferredPlacement === "center") return centered();
  const tw = Number(targetRect.width) || 0, th = Number(targetRect.height) || 0;
  if (tw <= 0 || th <= 0 || (tw >= vw * 0.82 && th >= vh * 0.82)) return centered();

  const tl = Number(targetRect.left) || 0, tt = Number(targetRect.top) || 0;
  const tr = tl + tw, tb = tt + th, gap = 14;
  const fits = {
    right: tr + gap + cw + margin <= vw, left: tl - gap - cw >= margin,
    bottom: tb + gap + ch + margin <= vh, top: tt - gap - ch >= margin
  };
  const orderMap = {
    right: ["right", "left", "bottom", "top"], left: ["left", "right", "bottom", "top"],
    bottom: ["bottom", "top", "right", "left"], top: ["top", "bottom", "right", "left"]
  };
  const chosen = (orderMap[preferredPlacement] || orderMap.bottom).find(p => fits[p]) || preferredPlacement;

  let left = (vw - cw) / 2, top = (vh - ch) / 2;
  if (chosen === "right") { left = tr + gap; top = tt + (th - ch) / 2; }
  else if (chosen === "left") { left = tl - gap - cw; top = tt + (th - ch) / 2; }
  else if (chosen === "top") { left = tl + (tw - cw) / 2; top = tt - gap - ch; }
  else { left = tl + (tw - cw) / 2; top = tb + gap; }
  return { left: clampX(left), top: clampY(top), mode: "anchored", placement: chosen };
}

/** Определяет, открыт ли сейчас Мастер настройки мира (чтобы не конфликтовать с ним). */
export function isWorldSetupWizardOpen(doc = globalThis.document) {
  if (doc?.querySelector?.("#wh-world-setup-wizard, .wh-setup-wizard")) return true;
  if (globalThis.foundry?.applications?.instances?.get?.("wh-world-setup-wizard")?.rendered) return true;
  return Object.values(globalThis.ui?.windows || {}).some(w => w?.id === "wh-world-setup-wizard" && w?.rendered);
}

/** Чистый критерий автозапуска онбординга на событии `ready`. */
export function shouldAutoStartOnboarding({ completed = false, wizardOpen = false, alreadyAttempted = false } = {}) {
  return !Boolean(completed) && !Boolean(wizardOpen) && !Boolean(alreadyAttempted);
}

/** Безопасная сборка HTML карточки шага онбординга (100% экранирование через `esc()`). */
export function renderOnboardingCardHtml(step, index, total) {
  const safeTotal = Math.max(1, Math.trunc(Number(total) || 1));
  const safeIdx = clampStepIndex(index, safeTotal);
  const isFirst = safeIdx === 0, isLast = safeIdx >= safeTotal - 1;
  const rawIcon = String(step?.icon || "fa-compass").trim();
  const safeIcon = /^fa-[a-z0-9-]+$/i.test(rawIcon) ? rawIcon : "fa-compass";
  const dots = Array.from({ length: safeTotal }, (_, i) =>
    `<span class="wh-ob-dot ${i === safeIdx ? "is-active" : (i < safeIdx ? "is-done" : "")}" aria-hidden="true"></span>`
  ).join("");
  const hintBlock = step?.hint
    ? `<div class="wh-ob-hint"><i class="fa-solid fa-circle-info" aria-hidden="true"></i><span>${esc(step.hint)}</span></div>`
    : "";

  return `<div class="wh-ob-card-inner" role="dialog" aria-modal="false" aria-label="${esc(step?.title || "Онбординг")}">`
    + `<header class="wh-ob-head"><span class="wh-ob-icon" aria-hidden="true"><i class="fa-solid ${esc(safeIcon)}"></i></span>`
    + `<div class="wh-ob-titles"><span class="wh-ob-kicker">${esc(step?.kicker || "WARHAMMER DBC")}</span>`
    + `<h3 class="wh-ob-title">${esc(step?.title || "")}</h3></div>`
    + `<span class="wh-ob-counter" aria-label="Шаг">${esc(safeIdx + 1)} / ${esc(safeTotal)}</span>`
    + `<button type="button" class="wh-ob-close" data-ob-act="skip" title="Закрыть и больше не показывать" aria-label="Закрыть">×</button></header>`
    + `<div class="wh-ob-body"><p class="wh-ob-text">${esc(step?.body || "")}</p>${hintBlock}</div>`
    + `<div class="wh-ob-progress" aria-hidden="true">${dots}</div>`
    + `<footer class="wh-ob-foot"><button type="button" class="wh-ob-btn is-ghost" data-ob-act="skip">Пропустить</button>`
    + `<div class="wh-ob-nav"><button type="button" class="wh-ob-btn" data-ob-act="prev" ${isFirst ? "disabled" : ""}>Назад</button>`
    + (isLast
      ? `<button type="button" class="wh-ob-btn is-finish" data-ob-act="finish">Готово</button>`
      : `<button type="button" class="wh-ob-btn is-primary" data-ob-act="next">Далее</button>`)
    + `</div></footer></div>`;
}

/** Регистрирует клиентскую настройку `warhammer-dbc.onboardingCompleted` (Boolean, default false). */
export function registerOnboardingSettings() {
  const g = globalThis.game;
  if (!g?.settings?.register) return false;
  if (g.settings.settings?.has?.("warhammer-dbc.onboardingCompleted")) return true;
  g.settings.register("warhammer-dbc", "onboardingCompleted", {
    name: "Онбординг-тур завершён",
    hint: "Отмечает, что короткий интерактивный тур по интерфейсу Warhammer DBC уже пройден или пропущен.",
    scope: "client", config: true, type: Boolean, default: false
  });
  return true;
}

/** Проверяет, завершил ли текущий клиент онбординг-тур. */
export function isOnboardingCompleted() {
  const g = globalThis.game;
  try {
    if (g?.settings?.settings?.has?.(`${NS}.${ONBOARDING_SETTING_KEY}`)) return Boolean(g.settings.get(NS, ONBOARDING_SETTING_KEY));
    if (typeof g?.settings?.get === "function") return Boolean(g.settings.get(NS, ONBOARDING_SETTING_KEY));
  } catch { /* fallback */ }
  try { return globalThis.localStorage?.getItem?.(STORAGE_FALLBACK_KEY) === String(ONBOARDING_VERSION); } catch { return false; }
}

/** Помечает онбординг-тур пройденным для текущего клиента. */
export async function markOnboardingCompleted(completed = true) {
  const val = Boolean(completed);
  try {
    if (val) globalThis.localStorage?.setItem?.(STORAGE_FALLBACK_KEY, String(ONBOARDING_VERSION));
    else globalThis.localStorage?.removeItem?.(STORAGE_FALLBACK_KEY);
  } catch { /* ignore */ }
  const g = globalThis.game;
  if (typeof g?.settings?.set === "function") {
    try {
      if (!g.settings.settings?.has?.("warhammer-dbc.onboardingCompleted")) registerOnboardingSettings();
      await g.settings.set(NS, ONBOARDING_SETTING_KEY, val);
    } catch { /* ignore */ }
  }
  return val;
}

function _findVisibleTarget(selector, doc = globalThis.document) {
  if (!selector || !doc?.querySelector) return null;
  let el = null;
  try { el = doc.querySelector(selector); } catch { return null; }
  if (!el || typeof el.getBoundingClientRect !== "function") return null;
  const r = el.getBoundingClientRect();
  return (r && (r.width > 0 || r.height > 0)) ? el : null;
}

function _isTextInputFocused(doc = globalThis.document) {
  const tag = String(doc?.activeElement?.tagName || "").toUpperCase();
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || Boolean(doc?.activeElement?.isContentEditable);
}

/** Чисто закрывает активный тур, удаляет DOM-оверлей и все слушатели событий. */
export function closeOnboardingTour({ markCompleted = false } = {}) {
  if (_autoStartTimer) { clearTimeout(_autoStartTimer); _autoStartTimer = null; }
  const st = _activeState;
  _activeState = null;
  if (st) {
    try { globalThis.removeEventListener?.("keydown", st.onKeyDown); } catch { /* ignore */ }
    try { globalThis.removeEventListener?.("resize", st.onResize); } catch { /* ignore */ }
    try { st.overlay?.remove?.(); } catch { /* ignore */ }
  }
  const stray = globalThis.document?.getElementById?.(OVERLAY_ID);
  if (stray && typeof stray.remove === "function") stray.remove();
  if (markCompleted) void markOnboardingCompleted(true);
  return true;
}

/** Запускает интерактивный онбординг-тур (или перезапускает при `force: true`). */
export function startOnboardingTour({ force = false, steps = ONBOARDING_STEPS } = {}) {
  void ensureStyle("onboarding-tour");
  const doc = globalThis.document;
  if (!doc?.body) return null;
  if (!force && isOnboardingCompleted()) return null;
  closeOnboardingTour({ markCompleted: false });

  const resolvedSteps = filterAvailableSteps(steps, (sel) => Boolean(_findVisibleTarget(sel, doc)));
  if (!resolvedSteps.length) return null;

  const overlay = doc.createElement("div");
  overlay.id = OVERLAY_ID;
  overlay.className = "wh-ob-overlay";
  const spotlight = doc.createElement("div");
  spotlight.className = "wh-ob-spotlight";
  spotlight.setAttribute("aria-hidden", "true");
  const card = doc.createElement("div");
  card.className = "wh-ob-card";
  overlay.appendChild(spotlight);
  overlay.appendChild(card);
  doc.body.appendChild(overlay);

  const st = { overlay, spotlight, card, steps: resolvedSteps, index: 0, onKeyDown: null, onResize: null };

  const positionStep = () => {
    if (_activeState !== st) return;
    const step = st.steps[st.index];
    const vw = Number(globalThis.innerWidth) || 1280, vh = Number(globalThis.innerHeight) || 720;
    const targetEl = step?.resolvedTarget ? _findVisibleTarget(step.resolvedTarget, doc) : null;
    const rect = targetEl ? targetEl.getBoundingClientRect() : null;
    const isFullscreen = Boolean(rect && rect.width >= vw * 0.82 && rect.height >= vh * 0.82);

    if (rect && !isFullscreen) {
      const pad = 6;
      spotlight.classList.add("is-visible");
      spotlight.style.left = `${Math.max(2, Math.round(rect.left - pad))}px`;
      spotlight.style.top = `${Math.max(2, Math.round(rect.top - pad))}px`;
      spotlight.style.width = `${Math.max(16, Math.round(rect.width + pad * 2))}px`;
      spotlight.style.height = `${Math.max(16, Math.round(rect.height + pad * 2))}px`;
    } else {
      spotlight.classList.remove("is-visible");
    }

    const cRect = typeof card.getBoundingClientRect === "function" ? card.getBoundingClientRect() : null;
    const pos = computePopoverPosition(isFullscreen ? null : rect, { width: cRect?.width || 390, height: cRect?.height || 240 }, { width: vw, height: vh }, step?.placement || "center");
    card.style.left = `${pos.left}px`;
    card.style.top = `${pos.top}px`;
    card.dataset.obMode = pos.mode;
  };

  const renderStep = () => {
    if (_activeState !== st) return;
    st.index = clampStepIndex(st.index, st.steps.length);
    card.innerHTML = renderOnboardingCardHtml(st.steps[st.index], st.index, st.steps.length);
    card.querySelectorAll("[data-ob-act]").forEach(btn => btn.addEventListener("click", () => {
      const act = btn.getAttribute("data-ob-act");
      if (act === "prev") { st.index = clampStepIndex(st.index - 1, st.steps.length); renderStep(); }
      else if (act === "next") { st.index = clampStepIndex(st.index + 1, st.steps.length); renderStep(); }
      else if (act === "finish" || act === "skip") closeOnboardingTour({ markCompleted: true });
    }));
    positionStep();
  };

  st.onKeyDown = (ev) => {
    if (_activeState !== st || _isTextInputFocused(doc)) return;
    if (ev.key === "Escape") { ev.preventDefault?.(); closeOnboardingTour({ markCompleted: true }); }
    else if (ev.key === "ArrowRight") {
      ev.preventDefault?.();
      if (st.index >= st.steps.length - 1) closeOnboardingTour({ markCompleted: true });
      else { st.index = clampStepIndex(st.index + 1, st.steps.length); renderStep(); }
    } else if (ev.key === "ArrowLeft" && st.index > 0) {
      ev.preventDefault?.(); st.index = clampStepIndex(st.index - 1, st.steps.length); renderStep();
    }
  };
  st.onResize = () => { if (_activeState === st) positionStep(); };
  globalThis.addEventListener?.("keydown", st.onKeyDown);
  globalThis.addEventListener?.("resize", st.onResize);

  _activeState = st;
  renderStep();
  return {
    get index() { return st.index; },
    get total() { return st.steps.length; },
    next() { if (_activeState !== st) return; st.index = clampStepIndex(st.index + 1, st.steps.length); renderStep(); },
    prev() { if (_activeState !== st) return; st.index = clampStepIndex(st.index - 1, st.steps.length); renderStep(); },
    close(opts) { return closeOnboardingTour(opts); }
  };
}

/** Автозапуск онбординга один раз на `ready` с задержкой (~1800мс); никогда поверх Мастера мира. */
export function maybeAutoStartOnboarding({ delayMs = 1800 } = {}) {
  if (typeof globalThis.document === "undefined" || !globalThis.document?.body || _activeState) return false;
  if (!shouldAutoStartOnboarding({ completed: isOnboardingCompleted(), wizardOpen: isWorldSetupWizardOpen(globalThis.document), alreadyAttempted: _autoStartAttempted })) {
    return false;
  }
  _autoStartAttempted = true;
  _autoStartTimer = setTimeout(() => {
    _autoStartTimer = null;
    if (_activeState || isOnboardingCompleted() || isWorldSetupWizardOpen(globalThis.document)) return;
    startOnboardingTour({ force: false });
  }, Math.max(0, Math.trunc(Number(delayMs) || 0)));
  return true;
}

/** Сброс внутреннего флага автозапуска (для юнит-тестов). */
export function _resetOnboardingRuntimeForTests() {
  closeOnboardingTour({ markCompleted: false });
  _autoStartAttempted = false;
}
