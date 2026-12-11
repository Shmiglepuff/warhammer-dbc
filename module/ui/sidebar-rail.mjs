// module/ui/sidebar-rail.mjs
// ═══════════════════════════════════════════════════════════════════════════
//  Warhammer DBC — Компактная панель вкладок сайдбара (#sidebar-tabs).
//  По умолчанию скрывает служебные вкладки (Сцены, Предметы, Журнал,
//  Таблицы, Стопки карт, Макросы, Плейлисты), оставляя для игрока только
//  Чат, Бой, Актёров и Библиотеку (+ Настройки).
//  ГМ (и игроки, если ГМ разрешил) может одной кнопкой прямо на панели
//  или в Настройках Warhammer DBC включать и выключать показ скрытых вкладок.
// ═══════════════════════════════════════════════════════════════════════════

const NS = "warhammer-dbc";

/** Вкладки, скрываемые в компактном режиме сайдбара. */
export const HIDDEN_SIDEBAR_TABS = Object.freeze([
  "scenes",
  "items",
  "journal",
  "tables",
  "cards",
  "macros",
  "playlists"
]);

/** Вкладки, остающиеся видимыми для игрока в компактном режиме. */
export const PLAYER_CORE_TABS = Object.freeze([
  "chat",
  "combat",
  "actors",
  "compendium",
  "settings"
]);

const HIDDEN_SET = new Set(HIDDEN_SIDEBAR_TABS);

/**
 * Чистый расчёт состояния видимости вкладок сайдбара (тестируемо в Node).
 */
export function computeSidebarVisibility({
  compactMode = true,
  showAllTabs = false,
  isGM = false,
  allowPlayerToggle = false
} = {}) {
  const canToggle = Boolean(compactMode && (isGM || allowPlayerToggle));
  const hideExtra = Boolean(compactMode && !(canToggle && showAllTabs));
  return {
    hideExtra,
    canToggle,
    expanded: canToggle && Boolean(showAllTabs),
    hiddenTabs: hideExtra ? [...HIDDEN_SIDEBAR_TABS] : []
  };
}

function safeGet(key, fallback) {
  try {
    return globalThis.game?.settings?.get?.(NS, key) ?? fallback;
  } catch {
    return fallback;
  }
}

export function getSidebarVisibilityState() {
  return computeSidebarVisibility({
    compactMode: Boolean(safeGet("sidebarCompactMode", true)),
    showAllTabs: Boolean(safeGet("sidebarShowAllTabs", false)),
    isGM: Boolean(globalThis.game?.user?.isGM),
    allowPlayerToggle: Boolean(safeGet("sidebarAllowPlayerToggle", false))
  });
}

function getSidebarTabsNav(root = null) {
  if (root instanceof HTMLElement) {
    if (root.id === "sidebar-tabs") return root;
    const inside = root.querySelector("#sidebar-tabs");
    if (inside) return inside;
  }
  return document.getElementById("sidebar-tabs");
}

/** Применяет видимость вкладок и монтирует единственную кнопку-переключатель на #sidebar-tabs. */
export function applySidebarRail(root = null) {
  const state = getSidebarVisibilityState();
  const docEl = document.documentElement;
  if (docEl) {
    docEl.classList.toggle("wh-sidebar-compact", state.hideExtra);
    docEl.classList.toggle("wh-sidebar-expanded", !state.hideExtra && state.canToggle);
  }

  const nav = getSidebarTabsNav(root);
  if (!nav) return state;

  nav.classList.add("wh-rail");

  // 1. Помечаем скрытые вкладки на кнопке и родительском <li> (Foundry v13/v14 <menu><li><button>).
  const tabBtns = nav.querySelectorAll("[data-tab]");
  for (const btn of tabBtns) {
    const tabId = String(btn.dataset.tab || "").trim().toLowerCase();
    if (!tabId) continue;
    const hidden = state.hideExtra && HIDDEN_SET.has(tabId);
    btn.classList.toggle("wh-tab-hidden", hidden);
    const li = btn.closest("li");
    if (li && nav.contains(li)) {
      li.classList.toggle("wh-tab-hidden", hidden);
    }
  }

  // 2. Если пользователь сейчас на скрываемой вкладке — плавно переводим на Чат.
  if (state.hideExtra) {
    const activeTab = String(
      globalThis.ui?.sidebar?.tabGroups?.primary
      || globalThis.ui?.sidebar?.activeTab
      || ""
    ).toLowerCase();
    if (HIDDEN_SET.has(activeTab)) {
      try {
        if (typeof globalThis.ui?.sidebar?.changeTab === "function") {
          globalThis.ui.sidebar.changeTab("chat", "primary");
        } else if (typeof globalThis.ui?.sidebar?.activateTab === "function") {
          globalThis.ui.sidebar.activateTab("chat");
        }
      } catch { /* безопасно */ }
    }
  }

  // 3. Минимальный HTML: одна кнопка-тумблер прямо в списке вкладок (для ГМа или если разрешено).
  const existingWrap = nav.querySelector(".wh-rail-toggle-li, .wh-rail-toggle");
  if (!state.canToggle) {
    existingWrap?.remove();
    return state;
  }

  const menu = nav.querySelector("menu") || nav;
  let btn = nav.querySelector("button.wh-rail-toggle");
  if (!btn) {
    btn = document.createElement("button");
    btn.type = "button";
    btn.className = "ui-control plain icon fa-solid wh-rail-toggle";
    btn.dataset.whAction = "toggle-sidebar-tabs";
    btn.addEventListener("click", async (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      const cur = Boolean(safeGet("sidebarShowAllTabs", false));
      try {
        await globalThis.game?.settings?.set?.(NS, "sidebarShowAllTabs", !cur);
      } catch {
        applySidebarRail();
      }
    });

    const settingsBtn = nav.querySelector('[data-tab="settings"]');
    const settingsLi = settingsBtn?.closest("li");
    if (menu.tagName === "MENU" || menu.tagName === "UL") {
      const li = document.createElement("li");
      li.className = "wh-rail-toggle-li";
      li.append(btn);
      if (settingsLi && settingsLi.parentElement === menu) {
        menu.insertBefore(li, settingsLi);
      } else {
        menu.append(li);
      }
    } else if (settingsBtn && settingsBtn.parentElement === nav) {
      nav.insertBefore(btn, settingsBtn);
    } else {
      nav.append(btn);
    }
  }

  const isExpanded = !state.hideExtra;
  btn.classList.toggle("fa-eye-slash", isExpanded);
  btn.classList.toggle("fa-eye", !isExpanded);
  btn.classList.toggle("is-expanded", isExpanded);
  btn.setAttribute("aria-pressed", isExpanded ? "true" : "false");
  const tip = isExpanded
    ? "Скрыть лишние вкладки (Сцены, Предметы, Журнал, Таблицы, Карты, Макросы, Плейлисты)"
    : "Показать все вкладки сайдбара (Сцены, Предметы, Журнал, Таблицы, Карты, Макросы, Плейлисты)";
  btn.dataset.tooltip = tip;
  btn.setAttribute("aria-label", tip);

  return state;
}

/** Регистрирует настройки видимости вкладок сайдбара в Warhammer DBC. */
export function registerSidebarRailSettings() {
  game.settings.register(NS, "sidebarCompactMode", {
    name: "Компактные вкладки сайдбара",
    hint: "Скрывает Сцены, Предметы, Журнал, Таблицы, Стопки карт, Макросы и Плейлисты, оставляя игрокам только Чат, Бой, Актёров и Библиотеку.",
    scope: "world",
    config: true,
    type: Boolean,
    default: true,
    onChange: () => applySidebarRail()
  });

  game.settings.register(NS, "sidebarAllowPlayerToggle", {
    name: "Разрешить игрокам раскрывать скрытые вкладки",
    hint: "Если выключено — кнопку показа всех вкладок на панели сайдбара видит только ГМ, а у игроков всегда остаются Чат, Бой, Актёры и Библиотека.",
    scope: "world",
    config: true,
    type: Boolean,
    default: false,
    onChange: () => applySidebarRail()
  });

  game.settings.register(NS, "sidebarShowAllTabs", {
    name: "Показать скрытые вкладки сайдбара",
    hint: "Личный переключатель: временно раскрывает все скрытые вкладки сайдбара на вашем экране (также доступно кнопкой-глазом на самой панели).",
    scope: "client",
    config: true,
    type: Boolean,
    default: false,
    onChange: () => applySidebarRail()
  });
}

let _wired = false;
export function initSidebarRail() {
  if (_wired) return;
  _wired = true;
  Hooks.on("renderSidebar", (_app, html) => {
    const el = html instanceof HTMLElement ? html : html?.[0];
    applySidebarRail(el);
  });
  Hooks.on("collapseSidebar", () => setTimeout(() => applySidebarRail(), 30));
  Hooks.once("ready", () => {
    applySidebarRail();
    setTimeout(() => applySidebarRail(), 200);
  });
}
