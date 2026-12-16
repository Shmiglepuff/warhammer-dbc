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
  },
  pink: {
    "--u-bg": "#16050f",
    "--u-bg2": "#260b1b",
    "--u-rim": "#d45399",
    "--u-hi": "#ff6eb8",
    "--u-acc": "#ff6eb8",
    "--u-acc-hi": "#ffd6eb",
    "--u-text": "#f7dce9",
    "--u-glow": "rgba(255, 110, 184, 0.44)",
    "--th-bg00": "#10040b",
    "--th-bg1": "#260b1b",
    "--th-mid": "#d45399",
    "--th-acc": "#ff6eb8",
    "--th-text": "#f7dce9",
    "--th-text-hi": "#ffd6eb"
  },
  blue: {
    "--u-bg": "#050b18",
    "--u-bg2": "#0b162e",
    "--u-rim": "#3d72d6",
    "--u-hi": "#4d8eff",
    "--u-acc": "#4d8eff",
    "--u-acc-hi": "#d0e2ff",
    "--u-text": "#d8e6fc",
    "--u-glow": "rgba(77, 142, 255, 0.44)",
    "--th-bg00": "#030812",
    "--th-bg1": "#0b162e",
    "--th-mid": "#3d72d6",
    "--th-acc": "#4d8eff",
    "--th-text": "#d8e6fc",
    "--th-text-hi": "#d0e2ff"
  },
  magenta: {
    "--u-bg": "#150516",
    "--u-bg2": "#240a26",
    "--u-rim": "#bf42b8",
    "--u-hi": "#e854e0",
    "--u-acc": "#e854e0",
    "--u-acc-hi": "#ffd4fc",
    "--u-text": "#f5daf3",
    "--u-glow": "rgba(232, 84, 224, 0.44)",
    "--th-bg00": "#0f0310",
    "--th-bg1": "#240a26",
    "--th-mid": "#bf42b8",
    "--th-acc": "#e854e0",
    "--th-text": "#f5daf3",
    "--th-text-hi": "#ffd4fc"
  },
  indigo: {
    "--u-bg": "#080819",
    "--u-bg2": "#111230",
    "--u-rim": "#6365d6",
    "--u-hi": "#7c7eff",
    "--u-acc": "#7c7eff",
    "--u-acc-hi": "#d9daff",
    "--u-text": "#e0e0fa",
    "--u-glow": "rgba(124, 126, 255, 0.44)",
    "--th-bg00": "#050512",
    "--th-bg1": "#111230",
    "--th-mid": "#6365d6",
    "--th-acc": "#7c7eff",
    "--th-text": "#e0e0fa",
    "--th-text-hi": "#d9daff"
  },
  teal: {
    "--u-bg": "#041210",
    "--u-bg2": "#092420",
    "--u-rim": "#2bb89c",
    "--u-hi": "#36e6c4",
    "--u-acc": "#36e6c4",
    "--u-acc-hi": "#c2fff3",
    "--u-text": "#d6f5ef",
    "--u-glow": "rgba(54, 230, 196, 0.42)",
    "--th-bg00": "#030c0b",
    "--th-bg1": "#092420",
    "--th-mid": "#2bb89c",
    "--th-acc": "#36e6c4",
    "--th-text": "#d6f5ef",
    "--th-text-hi": "#c2fff3"
  },
  orange: {
    "--u-bg": "#160904",
    "--u-bg2": "#261209",
    "--u-rim": "#d46532",
    "--u-hi": "#ff7f42",
    "--u-acc": "#ff7f42",
    "--u-acc-hi": "#ffd6bf",
    "--u-text": "#f5dfd2",
    "--u-glow": "rgba(255, 127, 66, 0.44)",
    "--th-bg00": "#100602",
    "--th-bg1": "#261209",
    "--th-mid": "#d46532",
    "--th-acc": "#ff7f42",
    "--th-text": "#f5dfd2",
    "--th-text-hi": "#ffd6bf"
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
  const isImperium = themeClasses.includes("wh-theme-imperium")
    || (!themeClasses.includes("wh-theme-chaos") && !themeClasses.includes("wh-theme-night"));
  const modeClasses = isImperium ? copyPrefix("wh-mode-") : [];

  const accentGod = accentClasses[0]?.slice("wh-accent-".length) || "";
  const chaosGod = root?.dataset?.whChaos || body?.dataset?.whChaos
    || (themeClasses.includes("wh-theme-chaos") ? accentGod : "");
  if (chaosGod) popup.dataset.whChaos = chaosGod;
  else delete popup.dataset.whChaos;

  const screenMode = isImperium
    ? (root?.dataset?.whScreenMode || modeClasses[0]?.slice("wh-mode-".length) || "")
    : "";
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

  const modeVars = isImperium ? (SCREEN_MODE_POPUP_VARS[screenMode] || null) : null;
  if (modeVars) {
    for (const [k, v] of Object.entries(modeVars)) {
      popup.style.setProperty(k, v);
    }
  }
}
