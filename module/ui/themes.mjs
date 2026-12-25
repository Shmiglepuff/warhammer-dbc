// module/ui/themes.mjs
// ════════════════════════════════════════════════════════════════════════
//  Темы интерфейса: Империум · Скверна · Нострамо. Личная (client) настройка
//  каждого игрока, меняется на лету: класс на <html> переключает токены цвета
//  и шрифтов (styles/themes/*). Пауза каждой темы — свой анимированный экран
//  со знаком из assets (аквила / звезда Хаоса / символ Повелителей Ночи) и
//  коротким синтезированным звуком (module/ui/sfx.mjs).
// ════════════════════════════════════════════════════════════════════════
import { playSfx, playUiSfx } from "./sfx.mjs";
import { isCogAudioEnabled, resolveCogitatorClickCue } from "./cogitator-audio.mjs";
import { SCREEN_MODES, currentScreenMode, setScreenMode, registerScreenModeSetting } from "./cogitator-terminal.mjs";
import { ensureStyle, setStyleEnabled } from "../helpers/lazy-css.mjs";

const LAZY_THEMES = ["chaos", "night", "aeldari", "drukhari", "haemonculi", "harlequin", "necron"];
let _cachedTheme = null;
let _cachedAccent = null;
let _cachedNecronVar = null;
let _cachedTextSize = null;
let _cachedClicks = null;

const NS = "warhammer-dbc";
export const THEMES = {
  imperium: { label: "Империум · Когитатор", short: "Империум", desc: "Фосфорный экран когитатора в латунном корпусе. Скан-линии, бинарные строки, аквила.",
    swatches: ["#081610", "#11291d", "#4dffa6", "#d6b46a", "#ff7a5c"], pause: { title: "Нет места отдыху", sub: "+++ Пауза · ожидание команды +++", status: "Когитатор в режиме ожидания" } },
  chaos: { label: "Хаос · Скверна", short: "Скверна", desc: "Почерневшая бронза, тлеющие угли и руны. Акцент — цвет выбранного Бога.",
    swatches: ["#120707", "#24100e", "#e2412f", "#b9925a", "#efdcc8"], pause: { title: "Варп замер", sub: "Боги ждут вашего хода", status: "Время остановлено волей Тёмных Богов" } },
  night: { label: "Повелители Ночи · Нострамо", short: "Нострамо", desc: "Полуночная синь, кость и кровь. Молнии и крылья — как в книге Liber Noctis.",
    swatches: ["#070b16", "#111a30", "#c82832", "#8fc4ff", "#e6dcc6"], pause: { title: "Ночь ждёт", sub: "Мы пришли за тобой", status: "Коготь замер в тени" } },
  aeldari: { label: "Аэльдари · Мир-Корабль", short: "Аэльдари", desc: "Живая призрачная кость, звёздное золото Азуриана, сапфир Паутины и рубиново-лазурные камни душ.",
    swatches: ["#050a14", "#0e213b", "#48dce0", "#dfd2b5", "#cf355c"], pause: { title: "Паутина замерла", sub: "Путь провидца приостановлен", status: "Нити Контура Бесконечности в равновесии" } },
  drukhari: { label: "Друкхари · Комморра", short: "Друкхари", desc: "Обсидиан-фиолет, бритвенные клинки Кабалов и контролируемый кислотный яд Паутины.",
    swatches: ["#06040b", "#140f24", "#96ee26", "#9d50ff", "#e0245e"], pause: { title: "Тёмный Город ждёт", sub: "Добыча замерла в тени шпилей", status: "Налёт Кабала приостановлен" } },
  haemonculi: { label: "Гемункулы · Ковен Плоти", short: "Гемункулы", desc: "Биомеханика Друкхари: обсидиан-слива, резная кость, алые жилы и рубины витэ Анатомической Оперы.",
    swatches: ["#07040a", "#1b0f1d", "#dc2a4d", "#cbbda8", "#92d645"], pause: { title: "Операция прервана", sub: "Ковен изучает образец в стазисе", status: "Механизм боли Талос в ожидании" } },
  harlequin: { label: "Арлекины · Маска Цегораха", short: "Арлекины", desc: "Театр Паутины: полуночный бархат, фарфоровая кость, барочное золото, ромбы и призмы Домино-поля.",
    swatches: ["#070511", "#1b1136", "#f03878", "#3ef2e8", "#e8c26a"], pause: { title: "Занавес замер", sub: "Танец Смеющегося Бога приостановлен", status: "Труппа ждёт нового акта в Паутине" } },
  necron: { label: "Некронтир · Гробничный Мир", short: "Некронтир", desc: "Чёрный некродермис, тёмный изумруд и светящиеся полосы Гаусса (либо светлый вариант Сарехан).",
    swatches: ["#030705", "#0c1c14", "#00ff66", "#165c36", "#587a68"], pause: { title: "Хроностазис", sub: "Гробничный мир в покое", status: "Протоколы пробуждения приостановлены" } }
};
export const ACCENTS = { khorne: ["Кхорн", "#e2412f"], nurgle: ["Нургл", "#9bc04a"], tzeentch: ["Тзинч", "#4fb4ff"], slaanesh: ["Слаанеш", "#e05aa8"], undivided: ["Неделимый", "#d8b25a"] };
export const NECRON_VARIANTS = {
  monolith: ["Монолит (Тёмный · Гаусс)", "#00ff66"],
  szarekhan: ["Сарехан (Светлый · Бронза)", "#c49b56"]
};

/** Значение client-настройки ещё до регистрации (localStorage), чтобы не мигала старая тема. */
function early(key, fallback) {
  try { const v = localStorage.getItem(`${NS}.${key}`); return v ? JSON.parse(v) : fallback; } catch (e) { return fallback; }
}
export const currentTheme = () => {
  if (_cachedTheme !== null) return _cachedTheme;
  try { return (_cachedTheme = game.settings.get(NS, "uiTheme")); } catch (e) { return early("uiTheme", "imperium"); }
};
const currentAccent = () => {
  if (_cachedAccent !== null) return _cachedAccent;
  try { return (_cachedAccent = game.settings.get(NS, "uiAccent")); } catch (e) { return early("uiAccent", "khorne"); }
};
export const currentNecronVariant = () => {
  if (_cachedNecronVar !== null) return _cachedNecronVar;
  try { return (_cachedNecronVar = game.settings.get(NS, "uiNecronVariant")); } catch (e) { return early("uiNecronVariant", "monolith"); }
};

export const TEXT_SIZES = { 0: "Как было", 1: "Крупнее", 2: "Крупно" };
const currentTextSize = () => {
  if (_cachedTextSize !== null) return _cachedTextSize;
  try { return (_cachedTextSize = game.settings.get(NS, "uiTextSize")); } catch (e) { return early("uiTextSize", "1"); }
};

function syncThemeStylesheets(themeId) {
  for (const id of LAZY_THEMES) {
    if (id === themeId) {
      ensureStyle(`theme-${id}`).catch?.(() => {});
    } else {
      setStyleEnabled(`theme-${id}`, false);
    }
  }
}

function syncBioscanThemeAssets(themeId, necronVariant = "monolith") {
  const doc = globalThis.document;
  if (!doc) return;
  const suffix = themeId === "harlequin"
    ? "-harlequin"
    : themeId === "necron"
      ? (necronVariant === "szarekhan" ? "-necron-light" : "-necron")
      : "";
  const swap = (sel, base) => {
    for (const img of doc.querySelectorAll(sel)) {
      const cur = img.getAttribute("href") || "";
      const next = cur.replace(new RegExp(`${base}(?:-(?:harlequin|necron(?:-light)?))?\\.webp$`), `${base}${suffix}.webp`);
      if (next && next !== cur) img.setAttribute("href", next);
    }
  };
  swap(".bs-svg .bs-chamber-frame", "cs-bioscan-frame");
  swap(".bs-svg .bs-pl-img", "cs-codex-kpi");
  swap(".bs-svg .bs-mark-img", "cs-bonus-boss");
}

export function applyTheme(theme = currentTheme(), accent = currentAccent(), size = currentTextSize(), necronVar = currentNecronVariant()) {
  const el = globalThis.document?.documentElement;
  const resolvedTheme = THEMES[theme] ? theme : "imperium";
  const resolvedAccent = ACCENTS[accent] ? accent : "khorne";
  const resolvedSize = TEXT_SIZES[size] ? String(size) : "1";
  const resolvedNecronVar = NECRON_VARIANTS[necronVar] ? necronVar : "monolith";
  _cachedTheme = resolvedTheme;
  _cachedAccent = resolvedAccent;
  _cachedTextSize = resolvedSize;
  _cachedNecronVar = resolvedNecronVar;
  try { localStorage.setItem(`${NS}.uiNecronVariant`, JSON.stringify(resolvedNecronVar)); } catch { /* ignore */ }
  if (!el) return;
  syncThemeStylesheets(resolvedTheme);
  for (const c of [...el.classList]) if (/^wh-(theme|accent|fz)-|^wh-necron-light$/.test(c)) el.classList.remove(c);
  el.classList.add(`wh-theme-${resolvedTheme}`, `wh-accent-${resolvedAccent}`, `wh-fz-${resolvedSize}`);
  if (resolvedTheme === "necron" && resolvedNecronVar === "szarekhan") {
    el.classList.add("wh-necron-light");
  }
  syncBioscanThemeAssets(resolvedTheme, resolvedNecronVar);
  decoratePause();
}
if (globalThis.document) {
  applyTheme(early("uiTheme", "imperium"), early("uiAccent", "khorne"), early("uiTextSize", "1"), early("uiNecronVariant", "monolith"));
}

globalThis.Hooks?.once?.("init", () => {
  game.settings.register(NS, "uiTheme", {
    name: "Тема интерфейса", hint: "Облик всей системы на этом компьютере: Империум, Скверна, Нострамо, Аэльдари, Друкхари, Гемункулы, Арлекины или Некронтир.",
    scope: "client", config: false, type: String, default: "imperium",
    choices: Object.fromEntries(Object.entries(THEMES).map(([k, v]) => [k, v.label])), onChange: v => applyTheme(v)
  });
  game.settings.register(NS, "uiAccent", {
    name: "Акцент Скверны", scope: "client", config: false, type: String, default: "khorne",
    choices: Object.fromEntries(Object.entries(ACCENTS).map(([k, v]) => [k, v[0]])), onChange: v => applyTheme(undefined, v)
  });
  game.settings.register(NS, "uiNecronVariant", {
    name: "Стиль Гробницы", scope: "client", config: false, type: String, default: "monolith",
    choices: Object.fromEntries(Object.entries(NECRON_VARIANTS).map(([k, v]) => [k, v[0]])), onChange: v => applyTheme(undefined, undefined, undefined, v)
  });
  game.settings.register(NS, "uiSfx", {
    name: "Звуки интерфейса", hint: "Единая громкость всех звуков интерфейса, тем, когитатора и паузы. 0 — без звука.",
    scope: "client", config: true, type: Number, range: { min: 0, max: 1, step: 0.05 }, default: 0.5,
    onChange: v => {
      if (globalThis.__whSyncingAudioVol || !globalThis.game?.settings?.settings?.has?.(`${NS}.cogAudioMaster`)) return;
      const target = Math.max(0, Math.min(100, Math.round((Number(v) || 0) * 100)));
      try {
        if (Math.abs((Number(game.settings.get(NS, "cogAudioMaster")) || 0) - target) >= 1) {
          globalThis.__whSyncingAudioVol = true;
          Promise.resolve(game.settings.set(NS, "cogAudioMaster", target))
            .catch(err => console.warn("warhammer-dbc | uiSfx -> cogAudioMaster sync:", err))
            .finally(() => { globalThis.__whSyncingAudioVol = false; });
        }
      } catch { globalThis.__whSyncingAudioVol = false; }
    }
  });
  game.settings.register(NS, "uiTextSize", {
    name: "Размер текста окон", hint: "Прибавка к мелкому тексту листов и окон системы.",
    scope: "client", config: true, type: String, default: "1", choices: TEXT_SIZES, onChange: v => applyTheme(undefined, undefined, v)
  });
  game.settings.register(NS, "uiClicks", {
    name: "Звуки нажатий", hint: "Щелчки кнопок и вкладок в стиле темы (громкость — «Звуки интерфейса»).",
    scope: "client", config: true, type: Boolean, default: true,
    onChange: v => { _cachedClicks = Boolean(v); }
  });
  _cachedTheme = null;
  _cachedAccent = null;
  _cachedNecronVar = null;
  _cachedTextSize = null;
  _cachedClicks = null;
  const ThemeMenuCtor = getThemeMenuClass();
  if (ThemeMenuCtor) {
    game.settings.registerMenu(NS, "uiThemeMenu", {
      name: "Тема интерфейса", label: "Выбрать тему", hint: "Империум, Скверна, Нострамо, Аэльдари, Друкхари, Гемункулы, Арлекины или Некронтир — у каждого игрока своя.",
      icon: "fa-solid fa-palette", type: ThemeMenuCtor, restricted: false
    });
  }
  registerScreenModeSetting();
  applyTheme();
});

// ── Пауза: декор темы поверх стандартного #pause ───────────────────────────
// Разметку (170 капель, искры, SVG-руны и т.п.) держим в DOM ТОЛЬКО пока игра
// действительно на паузе и только для текущей темы — при снятой паузе в слоях
// композитора над WebGL-канвасом не висит ни одного скрытого анимационного узла.
function decoratePause(pausedArg) {
  const fig = globalThis.document?.getElementById?.("pause");
  if (!fig) return;
  const isPaused = typeof pausedArg === "boolean"
    ? pausedArg
    : (typeof globalThis.game?.paused === "boolean"
      ? globalThis.game.paused
      : fig.classList.contains("paused"));
  let fx = fig.querySelector(".whp-fx");
  if (!isPaused) {
    if (fx) fx.textContent = "";
    return;
  }
  const theme = THEMES[currentTheme()] ? currentTheme() : "imperium";
  const th = THEMES[theme];
  if (!fx) { fx = document.createElement("div"); fx.className = "whp-fx"; fx.setAttribute("aria-hidden", "true"); fig.prepend(fx); }

  let extra = "";
  if (theme === "imperium") {
    extra = `<div class="whp-scan"></div><div class="whp-sweep"></div>
      <div class="whp-ring whp-ring1"></div><div class="whp-ring whp-ring2"></div>
      <div class="whp-console"><span>&gt; ПРОТОКОЛ ОЖИДАНИЯ АКТИВИРОВАН</span><span>&gt; ДУХ МАШИНЫ УМИРОТВОРЁН · 0110 1001</span><span>&gt; ЖДЁМ ПРИКАЗА АДМИНИСТРАТУМА</span></div>`;
  } else if (theme === "chaos") {
    const embers = Array.from({ length: 14 }, (_, i) =>
      `<i style="left:${8 + ((i * 37) % 84)}%;--dx:${((i * 53) % 120) - 60}px;animation-duration:${(6 + (i % 5) * 1.3).toFixed(1)}s;animation-delay:${((i * 0.7) % 6).toFixed(1)}s"></i>`).join("");
    extra = `<svg class="whp-runes" viewBox="0 0 600 600"><defs><path id="whpRuneRing" d="M300 300m-262 0a262 262 0 1 1 524 0a262 262 0 1 1-524 0"></path></defs>
        <circle cx="300" cy="300" r="282"></circle><circle cx="300" cy="300" r="244"></circle>
        <text><textPath href="#whpRuneRing" textLength="1640" lengthAdjust="spacing">ᚲᚺᚨᛟᛊ ✶ ᛏᚺᛖ ✶ ᛖᛁᚷᚺᛏ ✶ ᚠᛟᛚᛞ ✶ ᛒᛚᛟᛟᛞ ✶ ᚠᛟᚱ ✶ ᛏᚺᛖ ✶ ᛒᛚᛟᛟᛞ ✶ ᚷᛟᛞ ✶ ᛊᚲᚢᛚᛚᛊ ✶ ᚠᛟᚱ ✶ ᛏᚺᛖ ✶ ᛏᚺᚱᛟᚾᛖ ✶</textPath></text></svg>
      <div class="whp-embers">${embers}</div>`;
  } else if (theme === "night") {
    // Дождь Нострамо: отдельные капли (длина/скорость/яркость — три «глубины») и брызги у земли.
    const rnd = (i, k) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
    const drops = Array.from({ length: 120 }, (_, i) => {
      const z = rnd(i, 1), far = z < 0.45, near = z > 0.85;
      const len = far ? 26 + rnd(i, 2) * 18 : near ? 80 + rnd(i, 2) * 50 : 46 + rnd(i, 2) * 26;
      const dur = far ? 1.05 + rnd(i, 3) * 0.3 : near ? 0.45 + rnd(i, 3) * 0.15 : 0.7 + rnd(i, 3) * 0.2;
      const op = far ? 0.3 : near ? 0.75 : 0.5;
      return `<i style="left:${(rnd(i, 4) * 112 - 6).toFixed(2)}%;height:${len.toFixed(0)}px;width:${near ? 2 : far ? 1 : 1.4}px;opacity:${op};animation-duration:${dur.toFixed(2)}s;animation-delay:-${(rnd(i, 5) * 2).toFixed(2)}s"></i>`;
    }).join("");
    const splashes = Array.from({ length: 14 }, (_, i) =>
      `<b style="left:${(4 + rnd(i, 6) * 92).toFixed(1)}%;bottom:${(4 + rnd(i, 7) * 26).toFixed(0)}px;animation-duration:${(0.7 + rnd(i, 8) * 0.6).toFixed(2)}s;animation-delay:-${(rnd(i, 9) * 1.3).toFixed(2)}s"></b>`).join("");
    const bolt = `<svg class="whp-bolt-svg" viewBox="0 0 200 600" preserveAspectRatio="none" aria-hidden="true">
        <path d="M118 0 L104 92 L126 104 L92 214 L114 226 L70 360 L96 368 L52 520 L64 600"/>
        <path class="br" d="M104 92 L74 150 L82 176 L58 230"/><path class="br" d="M114 226 L150 290 L140 318 L168 380"/><path class="br" d="M96 368 L120 430 L110 462"/></svg>`;
    extra = `<div class="whp-rain"><div class="whp-drops">${drops}</div>${splashes}</div><div class="whp-fog"></div><div class="whp-bolt"></div>${bolt}`;
  } else if (theme === "aeldari") {
    const motes = Array.from({ length: 16 }, (_, i) =>
      `<i style="left:${6 + ((i * 29) % 88)}%;--dx:${((i * 41) % 90) - 45}px;animation-duration:${(7 + (i % 5) * 1.4).toFixed(1)}s;animation-delay:${((i * 0.65) % 6).toFixed(1)}s"></i>`).join("");
    extra = `<div class="whp-ring whp-ring1"></div><div class="whp-ring whp-ring2"></div>
      <div class="whp-embers">${motes}</div>`;
  } else if (theme === "drukhari") {
    const shards = Array.from({ length: 14 }, (_, i) =>
      `<i style="left:${8 + ((i * 33) % 84)}%;--dx:${((i * 59) % 130) - 65}px;animation-duration:${(5 + (i % 4) * 1.2).toFixed(1)}s;animation-delay:${((i * 0.55) % 5).toFixed(1)}s"></i>`).join("");
    const bolt = `<svg class="whp-bolt-svg" viewBox="0 0 200 600" preserveAspectRatio="none" aria-hidden="true">
        <path d="M124 0 L98 110 L130 124 L82 250 L112 266 L64 410 L92 422 L48 600"/>
        <path class="br" d="M98 110 L66 175 L76 205"/><path class="br" d="M112 266 L156 335 L142 365"/></svg>`;
    extra = `<div class="whp-fog"></div><div class="whp-bolt"></div>${bolt}<div class="whp-embers">${shards}</div>`;
  } else if (theme === "haemonculi") {
    const drops = Array.from({ length: 14 }, (_, i) =>
      `<i style="left:${10 + ((i * 31) % 80)}%;--dx:${((i * 37) % 80) - 40}px;animation-duration:${(6.5 + (i % 5) * 1.3).toFixed(1)}s;animation-delay:${((i * 0.7) % 6).toFixed(1)}s"></i>`).join("");
    extra = `<div class="whp-ring whp-ring1"></div><div class="whp-ring whp-ring2"></div>
      <div class="whp-fog"></div><div class="whp-embers">${drops}</div>`;
  } else if (theme === "harlequin") {
    const shards = Array.from({ length: 18 }, (_, i) =>
      `<i class="hq-s${i % 3}" style="left:${6 + ((i * 27) % 88)}%;--dx:${((i * 47) % 110) - 55}px;animation-duration:${(5.6 + (i % 5) * 1.25).toFixed(1)}s;animation-delay:${((i * 0.55) % 5.5).toFixed(1)}s"></i>`).join("");
    extra = `<div class="whp-ring whp-ring1"></div><div class="whp-ring whp-ring2"></div>
      <div class="whp-fog"></div><div class="whp-embers">${shards}</div>`;
  } else if (theme === "necron") {
    const motes = Array.from({ length: 16 }, (_, i) =>
      `<i style="left:${7 + ((i * 29) % 86)}%;--dx:${((i * 31) % 60) - 30}px;animation-duration:${(6.4 + (i % 5) * 1.3).toFixed(1)}s;animation-delay:${((i * 0.6) % 5.8).toFixed(1)}s"></i>`).join("");
    extra = `<div class="whp-scan"></div><div class="whp-ring whp-ring1"></div><div class="whp-ring whp-ring2"></div>
      <div class="whp-fog"></div><div class="whp-embers">${motes}</div>`;
  }

  fx.innerHTML = `<div class="whp-veil"></div>${extra}
    <div class="whp-sigil"><span class="whp-eye l"></span><span class="whp-eye r"></span></div>
    <div class="whp-text"><b>${th.pause.title}</b><em>${th.pause.sub}</em><small><span class="whp-dot"></span>${th.pause.status}</small></div>`;
}
let _wasPaused = null;
const _themeHooks = [];
let _themesAbort = null;

if (globalThis.Hooks && !globalThis.__whThemesHooksWired) {
  globalThis.__whThemesHooksWired = true;
  _themeHooks.push(["renderGamePause", Hooks.on("renderGamePause", () => decoratePause())]);
  _themeHooks.push(["pauseGame", Hooks.on("pauseGame", (paused) => {
    decoratePause(paused);
    if (_wasPaused === null) { _wasPaused = paused; return; }
    if (paused !== _wasPaused) playSfx(paused ? `pause-${currentTheme()}` : "unpause");
    _wasPaused = paused;
  })]);
  Hooks.once("ready", () => {
    _wasPaused = game.paused;
    syncThemeStylesheets(currentTheme());
    decoratePause(game.paused);
  });
}

// ── Звуки нажатий: один делегированный слушатель на документ ─────────────
const CLICKABLE = "button, a.item, a.control, a[data-action], [data-action], [data-tab], .ui-control, .header-control, .item-control, input[type=checkbox], input[type=radio], summary";
const TABLIKE = "[data-tab], .tabs .item, .sheet-tabs .item, #sidebar-tabs .ui-control";
let _lastUserGestureTs = -Infinity;
const clicksOn = () => {
  if (_cachedClicks !== null) return _cachedClicks;
  try { return (_cachedClicks = Boolean(game.settings.get(NS, "uiClicks"))); } catch (e) { return false; }
};
if (globalThis.document && !globalThis.__whThemesDomWired) {
  globalThis.__whThemesDomWired = true;
  _themesAbort = typeof AbortController === "function" ? new AbortController() : null;
  const docOpts = _themesAbort
    ? { capture: true, passive: true, signal: _themesAbort.signal }
    : { capture: true, passive: true };
  const markGesture = (ev) => {
    if (ev?.isTrusted) _lastUserGestureTs = performance.now();
  };
  document.addEventListener("pointerdown", markGesture, docOpts);
  document.addEventListener("dblclick", markGesture, docOpts);
  document.addEventListener("click", (ev) => {
    if (!ev.isTrusted) return;
    _lastUserGestureTs = performance.now();
    if (!clicksOn() || ev.__whAudioHandled) return;
    const target = ev.target instanceof Element ? ev.target : null;
    // Если элемент обслуживается движком когитатора (независимо от порядка слушателей) —
    // не дублируем звук, чтобы клик не звучал вдвое громче.
    if (isCogAudioEnabled() && resolveCogitatorClickCue(target)) return;
    if (performance.now() - (globalThis.__whCogAudioTs || -Infinity) < 60) return;
    const el = target ? target.closest(CLICKABLE) : null;
    if (!el || el.disabled || el.closest("#board, .editor-content, [contenteditable], [data-no-click-sfx]")) return;
    const t = currentTheme();
    playUiSfx(`${el.matches(TABLIKE) ? "tab" : "click"}-${THEMES[t] ? t : "imperium"}`, 1);
  }, docOpts);
}
// Открытие окна системы — только сразу после своего жеста (включая двойной клик по токену на #board).
if (globalThis.Hooks && !globalThis.__whThemesOpenHookWired) {
  globalThis.__whThemesOpenHookWired = true;
  _themeHooks.push(["renderApplicationV2", Hooks.on("renderApplicationV2", (app, element, context, options) => {
    if (!options?.isFirstRender || !clicksOn() || performance.now() - _lastUserGestureTs > 700) return;
    const cls = app.options?.classes || [];
    if (!cls.includes("warhammer-dbc") && !cls.includes("wh-cog")) return;
    const t = currentTheme();
    playUiSfx(`open-${THEMES[t] ? t : "imperium"}`, 1);
  })]);
}

export function teardownThemeListeners() {
  if (_themesAbort) {
    _themesAbort.abort();
    _themesAbort = null;
  }
  while (_themeHooks.length) {
    const [name, id] = _themeHooks.pop();
    globalThis.Hooks?.off?.(name, id);
  }
  globalThis.__whThemesHooksWired = false;
  globalThis.__whThemesDomWired = false;
  globalThis.__whThemesOpenHookWired = false;
}

// ── Окно «Тема интерфейса» (ленивая фабрика, безопасная для Node) ──────────
let _themeMenuOpener = null;
/**
 * Зарегистрировать внешний открыватель окна настроек темы (например, пульт
 * настроек системы). Разрывает цикл зависимостей ui → apps.
 */
export function registerThemeMenuOpener(fn) {
  _themeMenuOpener = typeof fn === "function" ? fn : null;
}

let _ThemeMenuClass = null;
function getThemeMenuClass() {
  if (_ThemeMenuClass) return _ThemeMenuClass;
  const ApplicationV2 = globalThis.foundry?.applications?.api?.ApplicationV2;
  if (!ApplicationV2) return null;
  _ThemeMenuClass = class ThemeMenu extends ApplicationV2 {
    static DEFAULT_OPTIONS = {
      id: "wh-theme-menu", classes: ["warhammer-dbc", "wh-theme-menu"],
      window: { title: "Тема интерфейса", icon: "fa-solid fa-palette" }, position: { width: 820, height: "auto" }
    };
    render(options = {}, _options = {}) {
      // Перенаправляем системное меню настроек Foundry в единый пульт настроек (вкладка «Внешний вид»)
      if (!options?._whFallback && typeof _themeMenuOpener === "function") {
        try {
          _themeMenuOpener({ tab: "appearance" });
          return this;
        } catch (err) {
          console.warn("warhammer-dbc | themeMenuOpener failed, falling back:", err);
        }
      }
      return super.render(options, _options);
    }
    async _renderHTML() {
      await ensureStyle("settings");
      const cur = currentTheme(), acc = currentAccent(), scr = currentScreenMode();
      const accColor = ACCENTS[acc]?.[1] || ACCENTS.khorne[1];
      const scrMeta = SCREEN_MODES.find(m => m.key === scr) || SCREEN_MODES[0];
      const impColor = scrMeta?.border || "#4dffa6";
      let vol = 0.5; try { vol = game.settings.get(NS, "uiSfx"); } catch (e) { /* нет */ }
      const fz = currentTextSize(), clicks = clicksOn();
      const cards = Object.entries(THEMES).map(([k, t]) => {
        const swatches = k === "chaos"
          ? t.swatches.map((c, idx) => idx === 2 ? accColor : c)
          : (k === "imperium" ? t.swatches.map((c, idx) => idx === 2 ? impColor : c) : t.swatches);
        const style = k === "chaos"
          ? ` style="--wtm-chaos-acc:${accColor}"`
          : (k === "imperium" ? ` style="--wtm-imp-acc:${impColor};--wtm-imp-bg:${scrMeta?.bg || "#06150e"}"` : "");
        return `<button type="button" class="wtm-card wtm-${k} ${k === cur ? "on" : ""}" data-theme="${k}" aria-pressed="${k === cur}"${style}>
          <span class="wtm-bar">${t.label}</span>
          <span class="wtm-body"><span class="wtm-desc">${t.desc}</span>
            <span class="wtm-sw">${swatches.map(c => `<i style="background:${c}"></i>`).join("")}</span>
            <span class="wtm-sigil"></span>${k === cur ? `<span class="wtm-on">Выбрано</span>` : ""}</span></button>`;
      }).join("");
      const gods = Object.entries(ACCENTS).map(([k, [n, c]]) => `<button type="button" class="wtm-god ${k === acc ? "on" : ""}" data-accent="${k}" aria-pressed="${k === acc}" style="--wtm-g:${c}"><i style="background:${c}"></i>${n}</button>`).join("");
      const necVar = currentNecronVariant();
      const necPills = Object.entries(NECRON_VARIANTS).map(([k, [n, c]]) => `<button type="button" class="wtm-god ${k === necVar && cur === "necron" ? "on" : ""}" data-necron-var="${k}" aria-pressed="${k === necVar && cur === "necron"}" style="--wtm-g:${c}"><i style="background:${c}"></i>${n}</button>`).join("");
      return `<div class="wtm-root">
        <p class="wtm-lead">Облик всей системы на этом компьютере. Тема — ваша личная: у других игроков может быть своя. Листы персонажей больше не перекрашиваются от их настроек.</p>
        <div class="wtm-cards">${cards}</div>
        <div class="wtm-row"><span class="wtm-k">Акцент Скверны</span><span class="wtm-gods">${gods}</span></div>
        <div class="wtm-row"><span class="wtm-k">Стиль Гробницы</span><span class="wtm-gods">${necPills}</span></div>
        <div class="wtm-row"><span class="wtm-k">Подсветка текста</span><span class="wtm-gods">${SCREEN_MODES.map(m =>
          `<button type="button" class="wtm-god ${m.key === currentScreenMode() ? "on" : ""}" data-screen-mode-opt="${m.key}" aria-pressed="${m.key === currentScreenMode()}" style="--wtm-g:${m.border}"><i style="background:${m.border}"></i>${m.title}</button>`).join("")}</span></div>
        <div class="wtm-row"><span class="wtm-k">Размер текста</span><span class="wtm-gods">${Object.entries(TEXT_SIZES).map(([k, n]) =>
          `<button type="button" class="wtm-god ${String(k) === String(fz) ? "on" : ""}" data-fz="${k}" aria-pressed="${String(k) === String(fz)}"><span style="font-size:${11 + Number(k) * 2}px">Аа</span> ${n}</button>`).join("")}</span></div>
        <div class="wtm-row"><label class="wtm-k" for="wtm-clicks">Звуки нажатий</label><input id="wtm-clicks" type="checkbox" ${clicks ? "checked" : ""}></div>
        <div class="wtm-row"><label class="wtm-k" for="wtm-vol">Звуки интерфейса</label><input id="wtm-vol" type="range" min="0" max="1" step="0.05" value="${vol}"><span class="wtm-vol">${Math.round(vol * 100)}%</span></div>
        <div class="wtm-row"><span class="wtm-k">Прослушать</span><span class="wtm-gods">
          <button type="button" class="wtm-god" data-sfx-test="click" data-no-click-sfx>Клик</button>
          <button type="button" class="wtm-god" data-sfx-test="tab" data-no-click-sfx>Вкладка</button>
          <button type="button" class="wtm-god" data-sfx-test="open" data-no-click-sfx>Окно</button>
          <button type="button" class="wtm-god" data-sfx-test="pause" data-no-click-sfx><i class="fa-solid fa-volume-high"></i> Пауза</button>
          <button type="button" class="wtm-god" data-sfx-test="unpause" data-no-click-sfx>Старт</button>
        </span></div>
      </div>`;
    }
    _replaceHTML(html, content) { content.innerHTML = html; }
    _onRender() {
      const el = this.element;
      el.querySelectorAll("[data-theme]").forEach(b => b.addEventListener("click", async () => {
        await game.settings.set(NS, "uiTheme", b.dataset.theme); playSfx(`pause-${b.dataset.theme}`); this.render({ _whFallback: true });
      }));
      el.querySelectorAll("[data-accent]").forEach(b => b.addEventListener("click", async () => {
        await game.settings.set(NS, "uiAccent", b.dataset.accent); if (currentTheme() !== "chaos") await game.settings.set(NS, "uiTheme", "chaos"); this.render({ _whFallback: true });
      }));
      el.querySelectorAll("[data-necron-var]").forEach(b => b.addEventListener("click", async () => {
        await game.settings.set(NS, "uiNecronVariant", b.dataset.necronVar); if (currentTheme() !== "necron") await game.settings.set(NS, "uiTheme", "necron"); this.render({ _whFallback: true });
      }));
      el.querySelectorAll("[data-screen-mode-opt]").forEach(b => b.addEventListener("click", async () => {
        await setScreenMode(b.dataset.screenModeOpt); this.render({ _whFallback: true });
      }));
      el.querySelectorAll("[data-fz]").forEach(b => b.addEventListener("click", async () => {
        await game.settings.set(NS, "uiTextSize", b.dataset.fz); this.render({ _whFallback: true });
      }));
      el.querySelector("#wtm-clicks")?.addEventListener("change", ev => game.settings.set(NS, "uiClicks", ev.target.checked));
      const vol = el.querySelector("#wtm-vol");
      vol?.addEventListener("input", () => { el.querySelector(".wtm-vol").textContent = `${Math.round(vol.value * 100)}%`; });
      vol?.addEventListener("change", () => game.settings.set(NS, "uiSfx", Number(vol.value)));
      el.querySelectorAll("[data-sfx-test]").forEach(b => b.addEventListener("click", () => {
        const kind = b.dataset.sfxTest;
        playSfx(`${kind}-${currentTheme()}`, 1);
      }));
    }
  };
  return _ThemeMenuClass;
}
export const openThemeMenu = () => {
  if (typeof _themeMenuOpener === "function") {
    try {
      _themeMenuOpener({ tab: "appearance" });
      return;
    } catch (err) {
      console.warn("warhammer-dbc | themeMenuOpener failed, falling back:", err);
    }
  }
  const ThemeMenu = getThemeMenuClass();
  if (!ThemeMenu) return;
  const existing = foundry.applications.instances.get("wh-theme-menu");
  (existing ?? new ThemeMenu()).render({ force: true, _whFallback: true });
};
