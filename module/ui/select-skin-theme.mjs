// module/ui/select-skin-theme.mjs
// Определение скинируемых <select>, синхронизация CSS-токенов темы и выбор top-layer хоста.

export const SELECT_ROOT_SELECTOR = [
  ".warhammer-dbc",
  ".wh-cog",
  ".wh-cgn",
  ".wda-window",
  ".wda-dialog",
  ".wda-twf-dialog",
  ".wh-elite-picker-dialog",
  ".wh-elite-become-dlg",
  "#wh-hud",
  "#wh-sector",
  "#wh-nl-widget",
  "#wh-env-widget",
  "#sidebar",
  "#settings",
  "#chat-controls",
  ".application",
  ".app.window-app"
].join(", ");

const COPY_VARS = [
  "--u-bg", "--u-bg2", "--u-rim", "--u-hi", "--u-acc", "--u-acc-hi", "--u-text", "--u-glow", "--u-r", "--u-ink",
  "--th-bg00", "--th-bg0", "--th-bg1", "--th-bg2", "--th-acc", "--th-mid", "--th-text", "--th-text-hi",
  "--wt-bg", "--wt-bg2", "--wt-rim", "--wt-acc", "--wt-text",
  "--hw-crt", "--hw-crt-hi", "--hw-crt-dim", "--hw-crt-glow",
  "--rt-rim", "--rt-rim-hi", "--rt-plate", "--rt-plate-2", "--rt-well", "--rt-title", "--rt-bone",
  "--wfz", "--wfz2", "--wf-label", "--wf-data", "--pp-font-label", "--cog-font-data"
];

const SCREEN_MODE_POPUP_VARS = {
  amber: {
    "--u-bg": "#100b05",
    "--u-bg2": "#1c1308",
    "--u-rim": "#d49e46",
    "--u-hi": "#ffb845",
    "--u-acc": "#ffb845",
    "--u-acc-hi": "#ffecc2",
    "--u-text": "#f5e3be",
    "--u-glow": "rgba(255, 184, 69, 0.44)",
    "--th-bg00": "#0c0803",
    "--th-bg1": "#1c1308",
    "--th-mid": "#d49e46",
    "--th-acc": "#ffb845",
    "--th-text": "#f5e3be",
    "--th-text-hi": "#ffecc2"
  },
  contrast: {
    "--u-bg": "#020304",
    "--u-bg2": "#0d1015",
    "--u-rim": "#e5c678",
    "--u-hi": "#fff1c2",
    "--u-acc": "#ffffff",
    "--u-acc-hi": "#ffffff",
    "--u-text": "#ffffff",
    "--u-glow": "rgba(255, 255, 255, 0.35)",
    "--th-bg00": "#020304",
    "--th-bg1": "#0d1015",
    "--th-mid": "#e5c678",
    "--th-acc": "#ffffff",
    "--th-text": "#ffffff",
    "--th-text-hi": "#ffffff"
  }
};

export function isSkinnedSelect(el) {
  if (!el || el.tagName !== "SELECT") return false;
  if (el.disabled || el.multiple) return false;
  if (Number(el.size) > 1) return false;
  if (el.dataset.nativeSelect === "true" || el.dataset.whNative === "1") return false;
  if (!el.closest(SELECT_ROOT_SELECTOR)) return false;
  return true;
}

export function isOptionDisabled(opt) {
  if (!opt) return true;
  if (opt.disabled) return true;
  const parent = opt.parentElement;
  if (parent && parent.tagName === "OPTGROUP" && parent.disabled) return true;
  try {
    if (typeof opt.matches === "function" && opt.matches(":disabled")) return true;
  } catch { /* ignore */ }
  return false;
}

export function resolvePopupHost(select) {
  try {
    const modal = select?.closest?.("dialog:modal");
    if (modal && modal.isConnected) return modal;
  } catch { /* fallback if :modal unsupported */ }
  try {
    const openDialog = select?.closest?.("dialog[open]");
    if (openDialog && openDialog.isConnected) return openDialog;
  } catch { /* ignore */ }
  return document.body;
}

export function syncThemeTokens(popup, select) {
  const root = document.documentElement;
  const body = document.body;
  popup.className = "wh-sel-popup";

  const copyPrefix = (prefix) => {
    const fromRoot = root ? [...root.classList].filter(cls => cls.startsWith(prefix)) : [];
    const list = fromRoot.length
      ? fromRoot
      : (body ? [...body.classList].filter(cls => cls.startsWith(prefix)) : []);
    for (const cls of list) popup.classList.add(cls);
    return list;
  };

  const themeClasses = copyPrefix("wh-theme-");
  const accentClasses = copyPrefix("wh-accent-");
  const modeClasses = copyPrefix("wh-mode-");

  const accentGod = accentClasses[0]?.slice("wh-accent-".length) || "";
  const chaosGod = root?.dataset?.whChaos || body?.dataset?.whChaos
    || (themeClasses.includes("wh-theme-chaos") ? accentGod : "");
  if (chaosGod) popup.dataset.whChaos = chaosGod;
  else delete popup.dataset.whChaos;

  const screenMode = root?.dataset?.whScreenMode
    || modeClasses[0]?.slice("wh-mode-".length)
    || "";
  if (screenMode) popup.dataset.whScreenMode = screenMode;
  else delete popup.dataset.whScreenMode;

  const themedScope = select.closest(".wh-themed, .wh-cgn, .wh-elite-picker-dialog, .wh-elite-become-dlg, .wh-cog, .warhammer-dbc, #wh-hud") || select;
  if (select.closest(".wh-themed")) popup.classList.add("is-sheet-themed");
  try {
    const cs = getComputedStyle(themedScope);
    for (const v of COPY_VARS) {
      const val = cs.getPropertyValue(v).trim();
      if (val) popup.style.setProperty(v, val);
      else popup.style.removeProperty(v);
    }
  } catch { /* ignore */ }

  const modeVars = modeClasses.includes("wh-mode-contrast")
    ? SCREEN_MODE_POPUP_VARS.contrast
    : (modeClasses.includes("wh-mode-amber") ? SCREEN_MODE_POPUP_VARS.amber : null);
  if (modeVars) {
    for (const [k, v] of Object.entries(modeVars)) {
      popup.style.setProperty(k, v);
    }
  }
}
