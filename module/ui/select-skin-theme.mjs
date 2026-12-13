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
  },
  cyan: {
    "--u-bg": "#050d16",
    "--u-bg2": "#0a1929",
    "--u-rim": "#3b9ec9",
    "--u-hi": "#46c8ff",
    "--u-acc": "#46c8ff",
    "--u-acc-hi": "#cdeeff",
    "--u-text": "#d9f0fc",
    "--u-glow": "rgba(70, 200, 255, 0.42)",
    "--th-bg00": "#040a11",
    "--th-bg1": "#0a1929",
    "--th-mid": "#3b9ec9",
    "--th-acc": "#46c8ff",
    "--th-text": "#d9f0fc",
    "--th-text-hi": "#cdeeff"
  },
  darkgreen: {
    "--u-bg": "#050d08",
    "--u-bg2": "#0a1c11",
    "--u-rim": "#2f854e",
    "--u-hi": "#329958",
    "--u-acc": "#329958",
    "--u-acc-hi": "#a9dbb8",
    "--u-text": "#cce3d2",
    "--u-glow": "rgba(50, 153, 88, 0.38)",
    "--th-bg00": "#040a06",
    "--th-bg1": "#0a1c11",
    "--th-mid": "#2f854e",
    "--th-acc": "#329958",
    "--th-text": "#cce3d2",
    "--th-text-hi": "#a9dbb8"
  },
  crimson: {
    "--u-bg": "#130506",
    "--u-bg2": "#210a0b",
    "--u-rim": "#c23b3a",
    "--u-hi": "#eb4d4b",
    "--u-acc": "#eb4d4b",
    "--u-acc-hi": "#ffd0ce",
    "--u-text": "#f2d8d6",
    "--u-glow": "rgba(235, 77, 75, 0.44)",
    "--th-bg00": "#0e0404",
    "--th-bg1": "#210a0b",
    "--th-mid": "#c23b3a",
    "--th-acc": "#eb4d4b",
    "--th-text": "#f2d8d6",
    "--th-text-hi": "#ffd0ce"
  },
  violet: {
    "--u-bg": "#0d0617",
    "--u-bg2": "#180c2b",
    "--u-rim": "#905cd6",
    "--u-hi": "#b378ff",
    "--u-acc": "#b378ff",
    "--u-acc-hi": "#ebd8ff",
    "--u-text": "#e4d8f5",
    "--u-glow": "rgba(179, 120, 255, 0.44)",
    "--th-bg00": "#090411",
    "--th-bg1": "#180c2b",
    "--th-mid": "#905cd6",
    "--th-acc": "#b378ff",
    "--th-text": "#e4d8f5",
    "--th-text-hi": "#ebd8ff"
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

  const modeVars = SCREEN_MODE_POPUP_VARS[screenMode] || null;
  if (modeVars) {
    for (const [k, v] of Object.entries(modeVars)) {
      popup.style.setProperty(k, v);
    }
  }
}
