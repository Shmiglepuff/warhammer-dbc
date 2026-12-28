// module/apps/scene-dock.mjs
// ════════════════════════════════════════════════════════════════════════
//  Тактический интерфейс канваса Warhammer 40k (адаптирован ко всем 3 темам:
//  Империум · Хаос (5 Богов) · Нострамо):
//   • Верх-лево (#wh-scene-dock):
//     1. Кованый иллюминатор-шестерня Rogue Trader + плашка локации (Нексус Сцен)
//     2. Тонкая плашка «АУСПЕКС МИРА ›» + выпадающая 3-KPI сводка «Показания ауспекса»
//     3. Ряд геральдических жетонов игроков онлайн (клик → фокус на токен / лист)
//     4. Единая живая плашка среды/Завесы/Ужаса с иллюминатором и шестернёй настроек
//   (Крылатая верхне-центральная кнопка сектора — единая #wh-sector .sx-handle в sector-drawer.mjs.)
// ════════════════════════════════════════════════════════════════════════

import { esc } from "../helpers/html.mjs";
import {
  primaryGroupForScene,
  primarySubgroupForScene,
  readVeilForScene,
  readEnvForScene
} from "../constants/scene-nexus.mjs";
import { veilTotal, veilLevelInfo, veilNavMod, warpGod } from "../constants/veil.mjs";
import { envView } from "../constants/environment.mjs";
import { LIGHT, sceneState } from "../nightlords/core.mjs";
import {
  getSceneDockStyle,
  setSceneDockStyle as _setSceneDockStyle,
  registerSceneDockSettings as _registerSceneDockSettings,
  getSceneDockPos,
  setSceneDockPos,
  applyDockPosition,
  updatePopoverPlacement,
  wireDockDragging
} from "./scene-dock-layout.mjs";

export { getSceneDockStyle, getSceneDockPos, setSceneDockPos };

const COLOR_RE = /^#[0-9a-fA-F]{3,8}$/;
const DEFAULT_USER_COLORS = ["#9e4d18", "#9c2024", "#1f5a30", "#6f248f", "#1e4978", "#856a24"];
const WEATHER_FA_ICONS = {
  clear: "fa-sun", clouds: "fa-cloud", rain: "fa-cloud-rain", storm: "fa-cloud-bolt",
  snow: "fa-snowflake", fog: "fa-smog", wind: "fa-wind", heat: "fa-fire",
  ash: "fa-volcano", acid: "fa-biohazard", toxic: "fa-skull-crossbones", radstorm: "fa-radiation",
  shipnorm: "fa-shuttle-space", materium: "fa-star", orbit: "fa-satellite", void: "fa-moon",
  translation: "fa-hurricane", warp: "fa-hurricane", warpstorm: "fa-bolt", gellar: "fa-shield-virus",
  breach: "fa-wind"
};

function safeColor(raw, idx = 0) {
  const s = String(raw || "").trim();
  if (COLOR_RE.test(s)) return s;
  return DEFAULT_USER_COLORS[idx % DEFAULT_USER_COLORS.length];
}

function initialOf(str) {
  const clean = String(str || "").trim();
  if (!clean) return "?";
  const m = clean.match(/[\p{L}\p{N}]/u);
  return (m ? m[0] : clean[0]).toUpperCase();
}

function formatSigned(n) {
  const v = Number(n) || 0;
  if (v > 0) return `+${v}`;
  if (v < 0) return `−${Math.abs(v)}`;
  return "0";
}

/** Безопасно прочитать название активного сектора из настроек мира (без импорта тяжёлого картографа). */
export function resolveActiveSectorName(settingsGetter = null, storedAtlasId = "") {
  const get = typeof settingsGetter === "function"
    ? settingsGetter
    : (k) => { try { return globalThis.game?.settings?.get?.("warhammer-dbc", k); } catch { return null; } };
  let chosenId = String(storedAtlasId || "").trim();
  if (!chosenId) {
    try { chosenId = String(globalThis.localStorage?.getItem?.("wh-sector-atlas") || "").trim(); } catch { /* ignore */ }
  }
  const env = get("sectorAtlas");
  if (env && typeof env === "object") {
    const priId = String(env._primaryMeta?.id || "primary");
    if (chosenId && chosenId !== priId && env._extra && typeof env._extra[chosenId] === "object") {
      const extraNm = String(env._extra[chosenId]?.name || "").trim();
      if (extraNm) return extraNm;
    }
    const priNm = String(env._primaryMeta?.name || env.name || "").trim();
    if (priNm) return priNm;
    const atlases = env.atlases && typeof env.atlases === "object" ? env.atlases : null;
    if (atlases) {
      const picked = (chosenId && atlases[chosenId]) || (env.primaryId && atlases[env.primaryId]) || Object.values(atlases)[0];
      const nm = String(picked?.name || "").trim();
      if (nm) return nm;
    }
  }
  const def = String(get("defaultSector") || "").trim();
  return def || "Картограф";
}

/**
 * Чистая функция сборки модели данных тактического HUD сцены (100% Node-тестируемая).
 */
export function buildSceneDockModel({
  scene = null,
  users = [],
  scenes = [],
  group = null,
  subgroup = null,
  veil = null,
  env = null,
  night = null,
  combat = null,
  isGM = false,
  sectorName = "",
  activeQuests = 0
} = {}) {
  const sceneId = scene?.id || "";
  const sceneName = String(scene?.name || "").trim() || "Неизвестное место";
  const groupName = String(group?.name || "").trim();
  const subName = String(subgroup?.name || "").trim();
  const scopeLabel = groupName ? (subName ? `${groupName} · ${subName}` : groupName) : "";
  const eyebrow = scopeLabel ? `ВЫ ЗДЕСЬ · ${scopeLabel}` : "ВЫ ЗДЕСЬ";
  const background = scene?.levels ? scene.firstLevel?.background : scene?.background;
  const bgSrc = String(background?.src || "").trim();
  const isVideoBg = /\.(webm|mp4|m4v|ogv)(\?.*)?$/i.test(bgSrc);
  const thumb = (!isVideoBg && bgSrc) || String(scene?.thumb || "").trim();

  // ── Завеса Варпа ────────────────────────────────────────────────────────
  const veilNum = veilTotal(veil);
  const veilInfo = veilLevelInfo(veilNum);
  const navMod = veilNavMod(veilNum);
  const godMeta = veil?.god ? warpGod(veil.god) : null;

  // ── Окружающая среда ────────────────────────────────────────────────────
  const envV = envView(env || { weather: "clear", weatherText: "", temp: 20, gravity: 1, rad: 0, note: "" });
  const tempStr = `${envV.temp.value}°C`;
  const gravStr = envV.gravity.value <= 0 ? "0G" : `${envV.gravity.value}G`;

  // ── Ночь / Свет / Ужас ──────────────────────────────────────────────────
  const nightSt = night || { terror: 0, light: "normal", shift: 0 };
  const lightMeta = LIGHT[nightSt.light] || LIGHT.normal;
  const terrorVal = Math.max(0, Math.min(10, Number(nightSt.terror) || 0));
  const terrorTone = terrorVal >= 9 ? "crit" : terrorVal >= 6 ? "high" : terrorVal >= 3 ? "warn" : "ok";

  // ── Сцена и тактика ─────────────────────────────────────────────────────
  const gridDist = Number(scene?.grid?.distance ?? 1) || 1;
  const gridUnits = String(scene?.grid?.units || "м").trim() || "м";
  const rawTokens = scene?.tokens ? [...(scene.tokens.values?.() ?? scene.tokens)] : [];
  const tokenCount = isGM ? rawTokens.length : rawTokens.filter(t => !t?.hidden).length;
  const combatRound = combat?.started ? Number(combat.round || 0) : 0;
  const combatTurn = combat?.started ? (Number(combat.turn ?? 0) + 1) : 0;
  const combatTotal = combat?.combatants?.size ?? (Array.isArray(combat?.combatants) ? combat.combatants.length : 0);

  // ── Тревожный тон обода и статус-индикатора ─────────────────────────────
  let alertTone = "";
  const wxKeys = envV.weather.keys || [envV.weather.key];
  if (envV.rad.lvl >= 4 || terrorVal >= 6) alertTone = "danger";
  else if (veilNum >= 3 || wxKeys.includes("gellar") || wxKeys.includes("warpstorm")) alertTone = "warp";
  else if (envV.temp.active || envV.gravity.kind !== "norm" || nightSt.light === "dark" || veilNum !== 0 || terrorVal >= 3) alertTone = "warn";

  // ── Активные штрафы / угрозы (только реальные отклонения) ───────────────
  const activeAlerts = [];
  if (envV.temp.active) activeAlerts.push({ tone: envV.temp.kind === "hot" ? "danger" : "cold", text: `Температура: тест T${envV.temp.testSigned} (${envV.temp.freq})` });
  if (envV.gravity.kind !== "norm") activeAlerts.push({ tone: "warn", text: envV.gravity.label });
  if (envV.rad.active) activeAlerts.push({ tone: envV.rad.lvl >= 4 ? "danger" : "warn", text: `☢ Радиация ур. ${envV.rad.lvl} (${envV.rad.freq})` });
  if (lightMeta.melee || lightMeta.ranged) activeAlerts.push({ tone: "warn", text: `${lightMeta.label}: ББ ${lightMeta.melee} / ДБ ${lightMeta.ranged}` });
  if (navMod !== 0) activeAlerts.push({ tone: veilNum >= 3 ? "warp" : "ok", text: `Варп-навигация: ${formatSigned(navMod)}` });
  if (godMeta) activeAlerts.push({ tone: "warp", text: `Отзвук Варпа: ${godMeta.label}` });

  // ── Компактные чипы (для совместимости модели и тревоги на полоске) ─────
  const summaryPills = [];
  if (veilNum !== 0) {
    summaryPills.push({
      key: "veil",
      text: `Зв ${formatSigned(veilNum)}`,
      tone: veilNum >= 3 ? "warp" : (veilNum < 0 ? "sacred" : "warn")
    });
  }
  if (terrorVal > 0) {
    summaryPills.push({
      key: "terror",
      text: `Уж ${terrorVal}`,
      tone: terrorVal >= 6 ? "danger" : "warn"
    });
  }
  if (envV.rad.active) {
    summaryPills.push({
      key: "rad",
      text: `☢${envV.rad.lvl}`,
      tone: envV.rad.lvl >= 4 ? "danger" : "warn"
    });
  }
  if (summaryPills.length < 2) {
    summaryPills.push({
      key: "temp",
      text: `${envV.weather.icon} ${envV.temp.value}°`,
      tone: envV.temp.active ? (envV.temp.kind === "hot" ? "danger" : "cold") : "ok"
    });
  }

  // На самой полоске «АУСПЕКС МИРА» показываем только тревожный маркер (чтобы не дублировать нижнюю плашку среды).
  const hazardBadge = envV.rad.active
    ? { text: `☢ ${envV.rad.lvl}`, tone: envV.rad.lvl >= 4 ? "danger" : "warn" }
    : (terrorVal >= 3
      ? { text: `Ужас ${terrorVal}`, tone: terrorVal >= 6 ? "danger" : "warn" }
      : (veilNum >= 3 || veilNum <= -2
        ? { text: `Завеса ${formatSigned(veilNum)}`, tone: veilNum >= 3 ? "warp" : "sacred" }
        : null));

  // ── Нижняя плашка живого ауспекса (единственное место для погоды/среды) ─
  const auspexTop = envV.rad.active
    ? `${tempStr} · ☢${envV.rad.lvl}`
    : `${tempStr} · ${gravStr}`;
  const auspexSubParts = [
    `Зв ${formatSigned(veilNum)}`,
    terrorVal > 0 ? `Ужас ${terrorVal}` : lightMeta.label
  ];

  // ── Игроки онлайн (тактические жетоны) ──────────────────────────────────
  const sceneMap = new Map();
  for (const sc of scenes) {
    if (sc?.id) sceneMap.set(sc.id, sc.name || "Сцена");
  }
  if (scene?.id && !sceneMap.has(scene.id)) sceneMap.set(scene.id, sceneName);

  const userList = [...users].filter(u => u && u.active !== false);
  userList.sort((a, b) => {
    const aGm = Boolean(a.isGM);
    const bGm = Boolean(b.isGM);
    if (aGm !== bGm) return aGm ? 1 : -1;
    return String(a.character?.name || a.name || "").localeCompare(String(b.character?.name || b.name || ""), "ru");
  });

  const players = userList.map((u, idx) => {
    const charName = String(u.character?.name || "").trim();
    const userName = String(u.name || "Игрок").trim();
    const displayLabel = charName || userName;
    const viewedId = u.viewedScene || "";
    const onThisScene = Boolean(sceneId && viewedId === sceneId);
    const viewedName = viewedId ? (sceneMap.get(viewedId) || "другая сцена") : "";
    const roleBit = u.isGM ? "ГМ" : (charName && charName !== userName ? `${charName} (${userName})` : displayLabel);
    const locBit = onThisScene ? "на этой сцене" : (viewedName ? `на сцене: ${viewedName}` : "в сети");
    return {
      id: String(u.id || u._id || idx),
      name: userName,
      charName,
      actorId: String(u.character?.id || ""),
      isGM: Boolean(u.isGM),
      initial: initialOf(displayLabel),
      color: safeColor(u.color?.css || u.color, idx),
      onThisScene,
      viewedSceneId: viewedId,
      tooltip: `${roleBit} · ${locBit}`
    };
  });

  return {
    sceneId,
    sceneName,
    eyebrow,
    scopeLabel,
    thumb,
    alertTone,
    isGM: Boolean(isGM),
    activeQuests: Math.max(0, Number(activeQuests) || 0),
    sectorName: String(sectorName || "").trim() || "Картограф",
    summaryPills: summaryPills.slice(0, 2),
    hazardBadge,
    activeAlerts,
    auspex: {
      icon: envV.weather.icon,
      faIcon: envV.rad.active ? "fa-radiation" : (WEATHER_FA_ICONS[envV.weather.key] || "fa-sun"),
      iconTone: envV.weather.tone,
      top: auspexTop,
      sub: auspexSubParts.join(" · ")
    },
    veil: {
      total: veilNum,
      signed: formatSigned(veilNum),
      tier: veilInfo.tier,
      label: veilInfo.label,
      shortLabel: veilNum === 0 ? "Стабильна" : (veilInfo.label.split("—")[0].trim()),
      navMod,
      navModSigned: formatSigned(navMod),
      godLabel: godMeta?.label || "",
      godColor: godMeta?.color || ""
    },
    env: {
      rowLabel: envV.weather.rowLabel,
      weatherIcon: envV.weather.icon,
      weatherFaIcon: WEATHER_FA_ICONS[envV.weather.key] || "fa-sun",
      weatherLabel: envV.weather.label,
      weatherTone: envV.weather.tone,
      tempStr,
      tempTone: envV.temp.tone,
      tempActive: envV.temp.active,
      tempTest: envV.temp.active ? `T${envV.temp.testSigned} (${envV.temp.freq})` : "Комфорт",
      gravStr,
      gravLabel: envV.gravity.label,
      gravTone: envV.gravity.tone,
      gravNonNorm: envV.gravity.kind !== "norm",
      radActive: envV.rad.active,
      radLvl: envV.rad.lvl,
      radLabel: envV.rad.label,
      radFreq: envV.rad.freq,
      radTone: envV.rad.tone,
      note: envV.note
    },
    night: {
      lightKey: lightMeta.key,
      lightLabel: lightMeta.label,
      terror: terrorVal,
      terrorTone,
      darkPenalty: lightMeta.melee || lightMeta.ranged ? `ББ ${lightMeta.melee} / ДБ ${lightMeta.ranged}` : "Без штрафов"
    },
    sceneMeta: {
      gridText: `${gridDist} ${gridUnits}`,
      tokenCount,
      combatActive: combatRound > 0,
      combatText: combatRound > 0 ? `Раунд ${combatRound} · ход ${combatTurn}/${combatTotal}` : "Вне боя"
    },
    players
  };
}

// ── DOM-контроллер верхне-левой панели сцены ───────────────────────────────

const HIDDEN_STORAGE_KEY = "wh-scene-dock-hidden";

let _dockEl = null;
let _callbacks = {};
let _popoverOpen = false;
let _popoverTab = "world";
let _dockHidden = false;
let _dockHiddenLoaded = false;
let _globalListenersWired = false;

export function isSceneDockHidden() {
  if (!_dockHiddenLoaded) {
    _dockHiddenLoaded = true;
    try { _dockHidden = globalThis.localStorage?.getItem?.(HIDDEN_STORAGE_KEY) === "1"; } catch { /* ignore */ }
  }
  return _dockHidden;
}

export function setSceneDockHidden(hidden) {
  _dockHiddenLoaded = true;
  _dockHidden = Boolean(hidden);
  if (_dockHidden) _popoverOpen = false;
  try { globalThis.localStorage?.setItem?.(HIDDEN_STORAGE_KEY, _dockHidden ? "1" : "0"); } catch { /* ignore */ }
  refreshSceneDock();
  return _dockHidden;
}

export function toggleSceneDockHidden() {
  return setSceneDockHidden(!isSceneDockHidden());
}

export function setSceneDockStyle(style) {
  return _setSceneDockStyle(style, { onChanged: () => refreshSceneDock() });
}

export function toggleSceneDockStyle() {
  return setSceneDockStyle(getSceneDockStyle() === "compact" ? "full" : "compact");
}

export function resetSceneDockPos() {
  setSceneDockPos(null);
  if (_dockEl) applyDockPosition(_dockEl);
  refreshSceneDock();
}

export function registerSceneDockSettings() {
  _registerSceneDockSettings(() => refreshSceneDock());
}

function readLiveSceneModel() {
  const g = globalThis.game;
  const scene = globalThis.canvas?.scene || g?.scenes?.viewed || g?.scenes?.active || null;
  let group = null;
  let subgroup = null;
  let veil = null;
  let env = null;
  let night = null;
  if (scene) {
    try { group = primaryGroupForScene(scene.id); } catch { /* ignore */ }
    try { subgroup = primarySubgroupForScene(scene.id)?.subgroup || null; } catch { /* ignore */ }
    try { veil = readVeilForScene(scene); } catch { /* ignore */ }
    try { env = readEnvForScene(scene); } catch { /* ignore */ }
    try { night = sceneState(scene); } catch { /* ignore */ }
  }
  const users = g?.users ? [...g.users] : [];
  const scenes = g?.scenes ? [...g.scenes] : [];
  const isGM = Boolean(g?.user?.isGM);
  let activeQuests = 0;
  try {
    const ql = g?.settings?.get?.("warhammer-dbc", "questLog");
    if (Array.isArray(ql?.quests)) {
      activeQuests = ql.quests.filter(q => q && q.status === "active" && (isGM || !q.hidden)).length;
    }
  } catch { /* ignore */ }
  return buildSceneDockModel({
    scene,
    users,
    scenes,
    group,
    subgroup,
    veil,
    env,
    night,
    combat: g?.combat || null,
    isGM,
    sectorName: resolveActiveSectorName(),
    activeQuests
  });
}

export function renderDockHTML(m, open, hidden = false, style = "full", isFloating = false, popTab = "world") {
  if (hidden) {
    const restoreTip = `Показать панель сцены: ${m.sceneName} · Перетащите для перемещения`;
    return `
      <div class="wh-sd-stack is-collapsed${m.alertTone ? ` is-alert-${esc(m.alertTone)}` : ""}">
        <div role="button" tabindex="0" class="wh-sd-restore" data-sd-hide-toggle="1" data-tooltip="${esc(restoreTip)}" aria-label="${esc(restoreTip)}" aria-expanded="false">
          <i class="fa-solid fa-compass" aria-hidden="true"></i>
          ${m.alertTone ? `<span class="wh-sd-restore-dot" aria-hidden="true"></span>` : ""}
        </div>
      </div>
    `;
  }

  const isCompact = style === "compact";
  const modeNextLabel = isCompact ? "Полный скульптурный вид панели сцены" : "Компактный вид панели сцены";
  const modeIcon = isCompact ? "fa-expand" : "fa-compress";
  const dragTip = isFloating
    ? "Перетащить панель сцены · Двойной клик — вернуть в угол"
    : "Перетащить панель сцены в любое место экрана";

  // Чтобы на плашке не было дубля «-25°C · ☢4 [☢ 4]», при радиации выносим ☢N в отдельный
  // цветовой чип рядом с температурой; для Ужаса/Завесы (уже есть в нижней строке) дубль не нужен.
  const auspexTopText = m.env.radActive ? m.env.tempStr : m.auspex.top;
  const hazardHtml = m.env.radActive && m.hazardBadge
    ? `<span class="wh-sd-chip is-${esc(m.hazardBadge.tone)}"><i class="fa-solid fa-radiation" aria-hidden="true"></i> ${esc(m.env.radLvl)}</span>`
    : "";

  const playersHtml = m.players.map(p => {
    const cls = `wh-sd-orb${p.onThisScene ? " is-here" : " is-away"}${p.isGM ? " is-gm" : ""}`;
    return `<div role="button" tabindex="0" class="${cls}" style="--pcol:${esc(p.color)}" data-sd-user="${esc(p.id)}" data-sd-actor="${esc(p.actorId)}" data-tooltip="${esc(p.tooltip)}" aria-label="${esc(p.tooltip)}"><span>${esc(p.initial)}</span></div>`;
  }).join("");

  const alertsHtml = m.activeAlerts.length
    ? `<div class="wh-sd-alerts">${m.activeAlerts.map(a => `<div class="wh-sd-alert is-${esc(a.tone)}"><i class="fa-solid fa-triangle-exclamation"></i><span>${esc(a.text)}</span></div>`).join("")}</div>`
    : "";

  const noteHtml = m.env.note
    ? `<div class="wh-sd-note"><i class="fa-solid fa-scroll"></i><span>${esc(m.env.note)}</span></div>`
    : "";

  const popoverHtml = open ? `
    <div class="wh-sd-popover" role="region" aria-label="Показания ауспекса">
      <div class="wh-sd-pop-head">
        <span class="wh-sd-pop-t"><i class="fa-solid fa-compass"></i> ПОКАЗАНИЯ АУСПЕКСА</span>
        <span class="wh-sd-pop-acts">
          <span class="wh-sd-pop-btn" role="button" tabindex="0" data-sd-mode-toggle="1" data-tooltip="${esc(modeNextLabel)}" aria-label="${esc(modeNextLabel)}"><i class="fa-solid ${modeIcon}" aria-hidden="true"></i></span>
          ${isFloating ? `<span class="wh-sd-pop-btn" role="button" tabindex="0" data-sd-reset-pos="1" data-tooltip="Вернуть панель в верхний левый угол" aria-label="Вернуть панель в угол"><i class="fa-solid fa-rotate-left" aria-hidden="true"></i></span>` : ""}
          <span class="wh-sd-pop-x" role="button" tabindex="0" data-sd-close="1" aria-label="Закрыть"><i class="fa-solid fa-xmark"></i></span>
        </span>
      </div>

      <div class="wh-sd-kpis">
        <div class="wh-sd-kpi ${m.isGM ? "is-click" : ""}" role="${m.isGM ? "button" : "group"}" tabindex="${m.isGM ? "0" : "-1"}" data-sd-act="env" data-tooltip="${m.isGM ? "Настроить Окружающую Среду (ГМ)" : "Окружающая среда сцены"}">
          ${m.isGM ? `<i class="wh-sd-kpi-go fa-solid fa-sliders" aria-hidden="true"></i>` : ""}
          <span class="wh-sd-kl">${esc(m.env.rowLabel)}</span>
          <b class="wh-sd-kv" style="color:${esc(m.env.tempTone)}"><i class="fa-solid ${esc(m.env.weatherFaIcon || "fa-sun")}" aria-hidden="true"></i> ${esc(m.env.tempStr)}</b>
          <small class="wh-sd-ks">${esc(m.env.weatherLabel)} · ${esc(m.env.gravStr)}</small>
        </div>

        <div class="wh-sd-kpi is-click" role="button" tabindex="0" data-sd-act="veil" data-tooltip="Открыть окно «Завеса и Мистика» (Завеса, Таро Императора, ритуалы)">
          <i class="wh-sd-kpi-go fa-solid fa-hand-sparkles" aria-hidden="true"></i>
          <span class="wh-sd-kl">Завеса</span>
          <b class="wh-sd-kv is-veil-${esc(m.veil.tier)}">${esc(m.veil.signed)}</b>
          <small class="wh-sd-ks">${esc(m.veil.shortLabel)}</small>
        </div>

        <div class="wh-sd-kpi is-click" role="button" tabindex="0" data-sd-act="night" data-tooltip="Открыть / скрыть панель «Ночь — Ужас сцены»">
          <i class="wh-sd-kpi-go fa-solid fa-moon" aria-hidden="true"></i>
          <span class="wh-sd-kl">Ужас / Свет</span>
          <b class="wh-sd-kv is-ter-${esc(m.night.terrorTone)}">${esc(m.night.terror)}<small>/10</small></b>
          <small class="wh-sd-ks">${esc(m.night.lightLabel)}</small>
        </div>
      </div>

      ${alertsHtml}
      ${noteHtml}

      <div class="wh-sd-meta">
        <span><i class="fa-solid fa-border-all"></i> ${esc(m.sceneMeta.gridText)}</span>
        <span><i class="fa-solid fa-users"></i> Токенов: <b>${esc(m.sceneMeta.tokenCount)}</b></span>
        <span class="${m.sceneMeta.combatActive ? "is-cbt" : ""}">${esc(m.sceneMeta.combatText)}</span>
      </div>

      <div class="wh-sd-cmd-bar">
        ${m.isGM ? `<div role="button" tabindex="0" class="wh-sd-qbtn is-pri" data-sd-act="gmConsole" data-tooltip="Пульт Ведущего 2.0 (Shift+G) — отряд, режимы стола, проверки, таблицы 40k, Хаб кампании"><img class="wh-sd-qico" src="systems/warhammer-dbc/assets/rogue-trader/hud-icons/gear/gear-relic.webp" alt="" decoding="async"/><span>Пульт (Shift+G)</span></div>` : ""}
        <div role="button" tabindex="0" class="wh-sd-qbtn is-pri ${m.isGM ? "" : "wh-sd-qbtn-wide"}" data-sd-act="palette" data-tooltip="Командная палитра (Ctrl+K) — быстрый поиск, навыки, оружие, окна и /команды"><img class="wh-sd-qico" src="systems/warhammer-dbc/assets/rogue-trader/hud-icons/gear/gear-visor.webp" alt="" decoding="async"/><span>Палитра (Ctrl+K)</span></div>
      </div>

      ${m.isGM ? `
      <div class="wh-sd-ptabs" role="tablist" aria-label="Разделы ауспекса">
        <div role="tab" tabindex="0" aria-selected="${popTab !== "gm" ? "true" : "false"}" class="wh-sd-ptab ${popTab !== "gm" ? "is-on" : ""}" data-sd-ptab="world"><i class="fa-solid fa-globe" aria-hidden="true"></i><span>Мир и кампания</span></div>
        <div role="tab" tabindex="0" aria-selected="${popTab === "gm" ? "true" : "false"}" class="wh-sd-ptab ${popTab === "gm" ? "is-on" : ""}" data-sd-ptab="gm"><i class="fa-solid fa-crown" aria-hidden="true"></i><span>Мастер</span></div>
      </div>` : `<div class="wh-sd-cmd-title">ИНСТРУМЕНТЫ КАМПАНИИ</div>`}

      ${(!m.isGM || popTab !== "gm") ? `
      <div class="wh-sd-quick" role="group" aria-label="Инструменты мира и кампании">
        <div role="button" tabindex="0" class="wh-sd-qbtn" data-sd-act="quests" data-tooltip="Журнал Квестов — сюжетные арки, поручения, цели и заметки отряда"><img class="wh-sd-qico" src="systems/warhammer-dbc/assets/rogue-trader/hud-icons/gear/gear-dataslate.webp" alt="" decoding="async"/><span>Журнал Квестов${m.activeQuests > 0 ? ` (${m.activeQuests})` : ""}</span></div>
        <div role="button" tabindex="0" class="wh-sd-qbtn" data-sd-act="relations" data-tooltip="Паутина Связей — граф отношений, интриг и фракций"><img class="wh-sd-qico" src="systems/warhammer-dbc/assets/rogue-trader/hud-icons/gear/gear-rosette.webp" alt="" decoding="async"/><span>Паутина Связей</span></div>
        <div role="button" tabindex="0" class="wh-sd-qbtn" data-sd-act="cog" data-tooltip="Менеджер Когитаторов"><img class="wh-sd-qico" src="systems/warhammer-dbc/assets/rogue-trader/hud-icons/gear/gear-dataslate.webp" alt="" decoding="async"/><span>Когитаторы</span></div>
        <div role="button" tabindex="0" class="wh-sd-qbtn" data-sd-act="veil" data-tooltip="Завеса и Мистика — Завеса Варпа, феномены, ритуалы и знамения"><img class="wh-sd-qico" src="systems/warhammer-dbc/assets/rogue-trader/hud-icons/psy/psy-umbra.webp" alt="" decoding="async"/><span>Завеса и Мистика</span></div>
        <div role="button" tabindex="0" class="wh-sd-qbtn" data-sd-act="tarot" data-tooltip="Таро Императора — расклады, справочник карт и ритуал гадания"><img class="wh-sd-qico" src="systems/warhammer-dbc/assets/rogue-trader/hud-icons/psy/psy-divination.webp" alt="" decoding="async"/><span>Таро Императора</span></div>
        <div role="button" tabindex="0" class="wh-sd-qbtn" data-sd-act="craft" data-tooltip="Мастерская — Крафт, Исследования и Биолаборатория"><img class="wh-sd-qico" src="systems/warhammer-dbc/assets/rogue-trader/hud-icons/mod-tech.webp" alt="" decoding="async"/><span>Крафт и Мастерская</span></div>
        <div role="button" tabindex="0" class="wh-sd-qbtn" data-sd-act="trade" data-tooltip="Биржа, Обмен и Сундук Трофеев — бартер, контракты, рынки и общая добыча"><img class="wh-sd-qico" src="systems/warhammer-dbc/assets/rogue-trader/hud-icons/gear/gear-trade.webp" alt="" decoding="async"/><span>Биржа и Трофеи</span></div>
        <div role="button" tabindex="0" class="wh-sd-qbtn" data-sd-act="battles" data-tooltip="Штаб Битв — боевые сводки, массовые столкновения и тактика"><img class="wh-sd-qico" src="systems/warhammer-dbc/assets/rogue-trader/hud-icons/wpn-chainsword.webp" alt="" decoding="async"/><span>Штаб Битв</span></div>
        <div role="button" tabindex="0" class="wh-sd-qbtn" data-sd-act="onboarding" data-tooltip="Краткий интерактивный гид по интерфейсу Warhammer DBC"><img class="wh-sd-qico" src="systems/warhammer-dbc/assets/rogue-trader/hud-icons/gear/gear-visor.webp" alt="" decoding="async"/><span>Гид по системе</span></div>
      </div>` : `
      <div class="wh-sd-quick" role="group" aria-label="Инструменты Мастера">
        <div role="button" tabindex="0" class="wh-sd-qbtn" data-sd-act="partyAuspex" data-tooltip="Ауспекс Партии (ГМ) — живая сводка всех ПК и тайные групповые броски в шёпот ГМу"><img class="wh-sd-qico" src="systems/warhammer-dbc/assets/rogue-trader/hud-icons/gear/gear-auspex.webp" alt="" decoding="async"/><span>Ауспекс Партии</span></div>
        <div role="button" tabindex="0" class="wh-sd-qbtn" data-sd-act="warpVoyage" data-tooltip="Симулятор Варп-перехода по маршрутам сектора — Навигатор, Поле Геллера и судовой журнал"><img class="wh-sd-qico" src="systems/warhammer-dbc/assets/rogue-trader/hud-icons/psy/psy-navigator.webp" alt="" decoding="async"/><span>Варп-переход</span></div>
        <div role="button" tabindex="0" class="wh-sd-qbtn" data-sd-act="npcForge" data-tooltip="Кузница NPC (15 сек) — быстрый генератор врагов по Угрозе, Фракции и Роли"><img class="wh-sd-qico" src="systems/warhammer-dbc/assets/rogue-trader/hud-icons/gear/gear-relic.webp" alt="" decoding="async"/><span>Кузница NPC</span></div>
        <div role="button" tabindex="0" class="wh-sd-qbtn" data-sd-act="hack" data-tooltip="Конструктор Взломов ГМа — 18 мини-игр, цепочки и выдача игрокам"><img class="wh-sd-qico" src="systems/warhammer-dbc/assets/rogue-trader/hud-icons/gear/gear-tool.webp" alt="" decoding="async"/><span>Взломы (ГМ)</span></div>
        <div role="button" tabindex="0" class="wh-sd-qbtn" data-sd-act="lootStash" data-tooltip="Сундук Трофеев и Калькулятор Приобретения (Acquisition) — общая добыча отряда"><img class="wh-sd-qico" src="systems/warhammer-dbc/assets/rogue-trader/hud-icons/gear/gear-trade.webp" alt="" decoding="async"/><span>Сундук Трофеев</span></div>
        <div role="button" tabindex="0" class="wh-sd-qbtn" data-sd-act="servitor" data-tooltip="Конструктор сервиторов — создать и запрограммировать сервитора"><img class="wh-sd-qico" src="systems/warhammer-dbc/assets/rogue-trader/hud-icons/mod-tech.webp" alt="" decoding="async"/><span>Сервитор</span></div>
      </div>`}
    </div>` : "";

  const thumbHtml = m.thumb
    ? `<img src="${esc(m.thumb)}" alt="" loading="lazy" decoding="async"/>`
    : `<span class="wh-sd-sigil" aria-hidden="true"></span>`;

  const auspexAction = m.isGM ? "env" : "veil";
  const auspexTip = m.isGM ? "Открыть настройки Окружающей Среды (ГМ)" : "Открыть окно «Завеса и Мистика»";
  const questsTip = m.activeQuests > 0
    ? `Журнал Квестов — активных заданий: ${m.activeQuests}`
    : "Журнал Квестов — поручения, цели и заметки отряда";
  const questBadgeHtml = m.activeQuests > 0
    ? `<em class="wh-sd-qcnt" aria-hidden="true">${esc(m.activeQuests > 99 ? "99+" : String(m.activeQuests))}</em>`
    : "";
  const realmLabel = m.scopeLabel || "Локация";
  const titleLen = m.sceneName.length;
  const titleSizeCls = titleLen <= 13 ? "is-t-xl" : titleLen <= 20 ? "is-t-lg" : titleLen <= 30 ? "is-t-md" : "is-t-sm";
  const eyeSizeCls = realmLabel.length > 26 ? "is-eye-sm" : "";

  if (isCompact) {
    return `
      <div class="wh-sd-stack is-compact${m.alertTone ? ` is-alert-${esc(m.alertTone)}` : ""}${open ? " is-open" : ""}">
        <div class="wh-sd-card wh-sd-compact">
          <div class="wh-sd-cbar">
            <div role="button" tabindex="0" class="wh-sd-cmed" data-sd-act="nexus" data-tooltip="Нексус Сцен — ${esc(realmLabel)}: ${esc(m.sceneName)}" aria-label="Нексус Сцен: ${esc(m.sceneName)}">
              <span class="wh-sd-med-inner">${thumbHtml}</span>
              <span class="wh-sd-cmed-rim" aria-hidden="true"></span>
            </div>

            <div class="wh-sd-cplate">
              <div class="wh-sd-ctop">
                <div role="button" tabindex="0" class="wh-sd-chero" data-sd-act="nexus" data-tooltip="Нексус Сцен — ${esc(realmLabel)}: ${esc(m.sceneName)}" aria-label="Нексус Сцен: ${esc(m.sceneName)}">
                  <span class="wh-sd-ctitle">${esc(m.sceneName)}</span>
                </div>
                <div class="wh-sd-cacts">
                  <span class="wh-sd-cbtn is-drag" role="button" tabindex="0" data-sd-drag-handle="1" data-tooltip="${esc(dragTip)}" aria-label="${esc(dragTip)}"><i class="fa-solid fa-arrows-up-down-left-right" aria-hidden="true"></i></span>
                  <span class="wh-sd-cbtn" role="button" tabindex="0" data-sd-mode-toggle="1" data-tooltip="${esc(modeNextLabel)}" aria-label="${esc(modeNextLabel)}"><i class="fa-solid fa-expand" aria-hidden="true"></i></span>
                  <span class="wh-sd-cbtn" role="button" tabindex="0" data-sd-hide-toggle="1" data-tooltip="Скрыть панель сцены" aria-label="Скрыть панель сцены" aria-expanded="true"><i class="fa-solid fa-eye-slash" aria-hidden="true"></i></span>
                </div>
              </div>

              <span class="wh-sd-crule" aria-hidden="true"></span>

              <div class="wh-sd-cbot">
                <div role="button" tabindex="0" class="wh-sd-caus" data-sd-toggle="1" aria-expanded="${open ? "true" : "false"}" data-tooltip="Ауспекс мира — показания среды и панель управления">
                  <span class="wh-sd-aus-lens" style="--alens:${esc(m.auspex.iconTone)}"><i class="fa-solid ${esc(m.auspex.faIcon || "fa-sun")}" aria-hidden="true"></i></span>
                  <b class="wh-sd-ctemp">${esc(auspexTopText)}</b>
                  ${hazardHtml}
                  <span class="wh-sd-aus-sep" aria-hidden="true"></span>
                  <small class="wh-sd-csub">${esc(m.auspex.sub)}</small>
                  <span class="wh-sd-cpill"><i class="fa-solid fa-compass" aria-hidden="true"></i><i class="wh-sd-chev fa-solid fa-chevron-right" aria-hidden="true"></i></span>
                </div>
                <div role="button" tabindex="0" class="wh-sd-cquest${m.activeQuests > 0 ? " has-cnt" : ""}" data-sd-act="quests" data-tooltip="${esc(questsTip)}" aria-label="${esc(questsTip)}">
                  <i class="fa-solid fa-scroll" aria-hidden="true"></i>
                  ${questBadgeHtml}
                </div>
                <div role="button" tabindex="0" class="wh-sd-cgear" data-sd-act="${auspexAction}" data-tooltip="${esc(auspexTip)}" aria-label="${esc(auspexTip)}">
                  <i class="fa-solid fa-gear" aria-hidden="true"></i>
                </div>
              </div>
            </div>

            <span class="wh-sd-cwing" aria-hidden="true"></span>
          </div>
          ${playersHtml ? `<div class="wh-sd-players wh-sd-cplayers" aria-label="Игроки в сети">${playersHtml}</div>` : ""}
        </div>

        ${popoverHtml}
      </div>
    `;
  }

  return `
    <div class="wh-sd-stack is-full${m.alertTone ? ` is-alert-${esc(m.alertTone)}` : ""}${open ? " is-open" : ""}">
      <div class="wh-sd-card wh-sd-sculpted">
        <div class="wh-sd-chassis">
          <span class="wh-sd-cog-frame" aria-hidden="true"></span>

          <div role="button" tabindex="0" class="wh-sd-medallion" data-sd-act="nexus" data-tooltip="Нексус Сцен: ${esc(m.sceneName)}" aria-label="Нексус Сцен: ${esc(m.sceneName)}">
            <span class="wh-sd-med-inner">${thumbHtml}</span>
          </div>

          <div class="wh-sd-ctrl-rail">
            <div role="button" tabindex="0" class="wh-sd-ctrl-btn wh-sd-drag" data-sd-drag-handle="1" data-tooltip="${esc(dragTip)}" aria-label="${esc(dragTip)}">
              <i class="fa-solid fa-arrows-up-down-left-right" aria-hidden="true"></i>
            </div>
            <div role="button" tabindex="0" class="wh-sd-ctrl-btn wh-sd-mode-btn" data-sd-mode-toggle="1" data-tooltip="${esc(modeNextLabel)}" aria-label="${esc(modeNextLabel)}">
              <i class="fa-solid fa-compress" aria-hidden="true"></i>
            </div>
            <div role="button" tabindex="0" class="wh-sd-hide" data-sd-hide-toggle="1" data-tooltip="Скрыть панель сцены" aria-label="Скрыть панель сцены" aria-expanded="true">
              <i class="fa-solid fa-eye-slash" aria-hidden="true"></i>
            </div>
          </div>

          <div class="wh-sd-head">
            <div role="button" tabindex="0" class="wh-sd-hero" data-sd-act="nexus" data-tooltip="Нексус Сцен — ${esc(realmLabel)}: ${esc(m.sceneName)}" aria-label="Нексус Сцен: ${esc(m.sceneName)}">
              <span class="wh-sd-pill-tx">
                <span class="wh-sd-eyebrow ${eyeSizeCls}">${esc(realmLabel)}</span>
                <span class="wh-sd-rule" aria-hidden="true"></span>
                <span class="wh-sd-title ${titleSizeCls}">${esc(m.sceneName)}</span>
              </span>
              <i class="wh-sd-chev fa-solid fa-chevron-right" aria-hidden="true"></i>
            </div>
          </div>

          <div class="wh-sd-auspex" role="group" aria-label="Сводка среды и Завесы">
            <div role="button" tabindex="0" class="wh-sd-aus-main" data-sd-toggle="1" data-tooltip="Нажмите, чтобы раскрыть показания ауспекса">
              <span class="wh-sd-aus-lens" style="--alens:${esc(m.auspex.iconTone)}">
                <i class="fa-solid ${esc(m.auspex.faIcon || "fa-sun")}" aria-hidden="true"></i>
              </span>
              <span class="wh-sd-aus-tx">
                <span class="wh-sd-aus-top"><b>${esc(auspexTopText)}</b>${hazardHtml}</span>
                <span class="wh-sd-aus-sep" aria-hidden="true"></span>
                <small>${esc(m.auspex.sub)}</small>
              </span>
            </div>
          </div>

          <div role="button" tabindex="0" class="wh-sd-aus-gear" data-sd-act="${auspexAction}" data-tooltip="${esc(auspexTip)}" aria-label="${esc(auspexTip)}">
            <i class="fa-solid fa-gear" aria-hidden="true"></i>
          </div>
        </div>

        <div class="wh-sd-foot">
          <div role="button" tabindex="0" class="wh-sd-techbar" data-sd-toggle="1" aria-expanded="${open ? "true" : "false"}" data-tooltip="Ауспекс мира — показания среды и единая панель управления системой" data-tooltip-direction="DOWN">
            <img class="wh-sd-tech-ico" src="systems/warhammer-dbc/assets/rogue-trader/ui/rt-compass-rose.webp" alt="" aria-hidden="true" decoding="async"/>
            <span class="wh-sd-tech-lbl">АУСПЕКС МИРА</span>
            <i class="wh-sd-chev fa-solid fa-chevron-right" aria-hidden="true"></i>
          </div>
          <div role="button" tabindex="0" class="wh-sd-quests${m.activeQuests > 0 ? " has-cnt" : ""}" data-sd-act="quests" data-tooltip="${esc(questsTip)}" data-tooltip-direction="DOWN" aria-label="${esc(questsTip)}">
            <i class="fa-solid fa-scroll" aria-hidden="true"></i>
            <span class="wh-sd-qlbl">КВЕСТЫ</span>
            ${questBadgeHtml}
          </div>
          ${playersHtml ? `<div class="wh-sd-players" aria-label="Игроки в сети">${playersHtml}</div>` : ""}
        </div>
      </div>

      ${popoverHtml}
    </div>
  `;
}

function handlePlayerOrbClick(userId, actorId) {
  const g = globalThis.game;
  const user = g?.users?.get?.(userId);
  const actor = (actorId ? g?.actors?.get?.(actorId) : null) || user?.character || null;
  if (actor) {
    const canSeeHidden = Boolean(g?.user?.isGM);
    const toks = (actor.getActiveTokens?.() || []).filter(t => canSeeHidden || !(t?.document?.hidden || t?.hidden));
    const tok = toks[0] || (globalThis.canvas?.tokens?.placeables || []).find(t =>
      t?.actor?.id === actor.id && (canSeeHidden || !(t?.document?.hidden || t?.hidden))
    );
    if (tok) {
      if (canSeeHidden || actor.isOwner) tok.control?.({ releaseOthers: true });
      globalThis.canvas?.animatePan?.({ x: tok.center.x, y: tok.center.y, duration: 280 });
      return;
    }
    if (actor.visible !== false && (g?.user?.isGM || actor.testUserPermission?.(g.user, "OBSERVER"))) {
      actor.sheet?.render?.(true);
      return;
    }
  }
  if (user?.isGM) {
    _callbacks.openSceneNexus?.();
  }
}

function bindActivate(el, fn) {
  el.addEventListener("click", ev => {
    ev.preventDefault();
    ev.stopPropagation();
    fn(ev);
  });
  el.addEventListener("keydown", ev => {
    if (ev.key === "Enter" || ev.key === " ") {
      ev.preventDefault();
      ev.stopPropagation();
      fn(ev);
    }
  });
}

function wireDockInteractions(el) {
  el.querySelectorAll("[data-sd-hide-toggle]").forEach(btn => {
    bindActivate(btn, () => {
      toggleSceneDockHidden();
    });
  });

  el.querySelectorAll("[data-sd-mode-toggle]").forEach(btn => {
    bindActivate(btn, () => {
      toggleSceneDockStyle();
    });
  });

  el.querySelectorAll("[data-sd-reset-pos]").forEach(btn => {
    bindActivate(btn, () => {
      resetSceneDockPos();
    });
  });

  el.querySelectorAll("[data-sd-toggle]").forEach(btn => {
    bindActivate(btn, () => {
      _popoverOpen = !_popoverOpen;
      refreshSceneDock();
    });
  });

  el.querySelectorAll("[data-sd-close]").forEach(btn => {
    bindActivate(btn, () => {
      _popoverOpen = false;
      refreshSceneDock();
    });
  });

  el.querySelectorAll("[data-sd-ptab]").forEach(tab => {
    bindActivate(tab, () => {
      _popoverTab = tab.dataset.sdPtab === "gm" ? "gm" : "world";
      refreshSceneDock();
    });
  });

  el.querySelectorAll("[data-sd-act]").forEach(btn => {
    bindActivate(btn, () => {
      const act = btn.dataset.sdAct;
      const inPopover = Boolean(btn.closest(".wh-sd-popover"));
      if (act === "nexus") _callbacks.openSceneNexus?.();
      else if (act === "veil") _callbacks.openVeilMystic?.();
      else if (act === "tarot") {
        if (_callbacks.openTarotReader) _callbacks.openTarotReader();
        else _callbacks.openVeilMystic?.("tarot");
      }
      else if (act === "env") { if (globalThis.game?.user?.isGM) _callbacks.openEnvironment?.(); }
      else if (act === "cog") _callbacks.openCogitatorManager?.();
      else if (act === "sector") _callbacks.toggleSectorDrawer?.(true);
      else if (act === "relations") _callbacks.openRelationsGraph?.();
      else if (act === "battles") _callbacks.openBattleHQ?.();
      else if (act === "command") _callbacks.openCommandConsole?.();
      else if (act === "squad") _callbacks.openSquadCohesion?.();
      else if (act === "telemetry") _callbacks.openCombatTelemetry?.();
      else if (act === "lootStash") _callbacks.openLootAcquisition?.();
      else if (act === "warpVoyage") { if (globalThis.game?.user?.isGM) _callbacks.openWarpVoyage?.(); }
      else if (act === "partyAuspex") { if (globalThis.game?.user?.isGM) _callbacks.openPartyAuspex?.(); }
      else if (act === "npcForge") { if (globalThis.game?.user?.isGM) _callbacks.openNpcForge?.(); }
      else if (act === "groupSaves") { if (globalThis.game?.user?.isGM) _callbacks.openGroupSaveDialog?.(); }
      else if (act === "gmSwarm") { if (globalThis.game?.user?.isGM) _callbacks.openGmSwarmDialog?.(); }
      else if (act === "onboarding") _callbacks.startOnboardingTour?.({ force: true });
      else if (act === "hack") { if (globalThis.game?.user?.isGM) _callbacks.openHackHub?.(); }
      else if (act === "gmConsole") { if (globalThis.game?.user?.isGM) _callbacks.openGmScreen?.(); }
      else if (act === "palette") _callbacks.openCommandPalette?.();
      else if (act === "craft") _callbacks.openCraftWorkshop?.();
      else if (act === "trade") _callbacks.openTradeExchange?.();
      else if (act === "quests") _callbacks.openQuestLog?.();
      else if (act === "servitor") globalThis.game?.warhammerDBC?.openServitorCreator?.();
      else if (act === "night") {
        import("../nightlords/widget.mjs").then(m => m.toggleNightWidget()).catch(() => {});
      }
      if (inPopover && _popoverOpen) {
        _popoverOpen = false;
        refreshSceneDock();
      }
    });
  });

  el.querySelectorAll("[data-sd-user]").forEach(btn => {
    bindActivate(btn, () => {
      handlePlayerOrbClick(btn.dataset.sdUser, btn.dataset.sdActor);
    });
  });
}

function ensureGlobalDockListeners() {
  if (_globalListenersWired || typeof document === "undefined") return;
  _globalListenersWired = true;
  document.addEventListener("keydown", ev => {
    if (ev.key === "Escape" && _popoverOpen) {
      _popoverOpen = false;
      refreshSceneDock();
    }
  });
  document.addEventListener("pointerdown", ev => {
    if (!_popoverOpen || !_dockEl) return;
    if (ev.target instanceof Node && _dockEl.contains(ev.target)) return;
    _popoverOpen = false;
    refreshSceneDock();
  });
  document.addEventListener("wh-env-changed", () => refreshSceneDock());
  document.addEventListener("wh-sector-changed", () => refreshSceneDock());
  let resizeRaf = 0;
  window.addEventListener("resize", () => {
    if (resizeRaf) return;
    resizeRaf = requestAnimationFrame(() => {
      resizeRaf = 0;
      if (_dockEl) applyDockPosition(_dockEl);
    });
  });
}

let _lastDockHtml = "";
let _lastDockEl = null;
let _dockRaf = 0;

/** Смонтировать верхне-левую панель сцены. */
export function mountSceneDock(navRoot, callbacks = {}) {
  if (!navRoot || typeof document === "undefined") return null;
  _callbacks = { ..._callbacks, ...callbacks };
  ensureGlobalDockListeners();

  // Убираем возможный дубликат старой плашки сектора (единая кнопка — #wh-sector .sx-handle)
  document.getElementById("wh-sector-pill")?.remove();

  let dock = navRoot.querySelector("#wh-scene-dock");
  if (!dock) {
    dock = document.createElement("div");
    dock.id = "wh-scene-dock";
    dock.className = "wh-scene-dock";
    navRoot.appendChild(dock);
  }
  if (_dockEl !== dock) {
    _lastDockHtml = "";
    _lastDockEl = null;
  }
  _dockEl = dock;
  wireDockDragging(dock, { onResetPos: () => refreshSceneDock() });
  navRoot.classList.add("wh-has-dock");
  navRoot.classList.remove("expanded");
  refreshSceneDock();
  return dock;
}

/** Склеить серию обновлений панели сцены в один кадр requestAnimationFrame. */
export function scheduleSceneDock() {
  if (typeof requestAnimationFrame !== "function") { refreshSceneDock(); return; }
  if (_dockRaf) return;
  _dockRaf = requestAnimationFrame(() => {
    _dockRaf = 0;
    refreshSceneDock();
  });
}

/** Перерисовать верхне-левую панель сцены (с пропуском DOM-перезаписи при неизменном HTML). */
export function refreshSceneDock() {
  if (typeof document === "undefined") return;
  if (!_dockEl || !_dockEl.isConnected) {
    _dockEl = document.getElementById("wh-scene-dock");
  }
  if (!_dockEl) return;
  try {
    const model = readLiveSceneModel();
    const hidden = isSceneDockHidden();
    const style = getSceneDockStyle();
    const isFloating = Boolean(getSceneDockPos());
    const html = renderDockHTML(model, _popoverOpen && !hidden, hidden, style, isFloating, _popoverTab);
    if (_lastDockEl === _dockEl && html === _lastDockHtml && _dockEl.firstElementChild) {
      applyDockPosition(_dockEl);
      return;
    }
    _lastDockEl = _dockEl;
    _lastDockHtml = html;
    _dockEl.innerHTML = html;
    wireDockInteractions(_dockEl);
    applyDockPosition(_dockEl);
    updatePopoverPlacement(_dockEl);
  } catch (err) {
    console.warn("warhammer-dbc | scene dock refresh:", err);
  }
}
