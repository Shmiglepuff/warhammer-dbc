// module/apps/scene-dock.mjs
// ════════════════════════════════════════════════════════════════════════
//  Верхне-левая панель сцены:
//   1. Медальон + карточка «ВЫ ЗДЕСЬ» (клик → Нексус Сцен)
//   2. Компактная плашка «ТЕХ. ИНФА ›» + выпадающая панель телеметрии
//      (Окружающая среда · Завеса Варпа · Ночь/Свет/Ужас · Сетка/Токены/Бой)
//   3. Ряд цветных круглых жетонов игроков онлайн (клик → фокус на токен / лист)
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

const COLOR_RE = /^#[0-9a-fA-F]{3,8}$/;
const DEFAULT_USER_COLORS = ["#b85d19", "#b51f1f", "#1d5b2c", "#7c1fa2", "#16467a", "#8a6d20"];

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

/**
 * Чистая функция сборки модели данных верхне-левой панели сцены (100% Node-тестируемая).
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
  isGM = false
} = {}) {
  const sceneId = scene?.id || "";
  const sceneName = String(scene?.name || "").trim() || "Неизвестное место";
  const groupName = String(group?.name || "").trim();
  const subName = String(subgroup?.name || "").trim();
  const scopeLabel = groupName ? (subName ? `${groupName} · ${subName}` : groupName) : "";
  const eyebrow = scopeLabel ? `ВЫ ЗДЕСЬ · ${scopeLabel}` : "ВЫ ЗДЕСЬ";
  const thumb = String(scene?.thumb || scene?.background?.src || "").trim();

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
  const tokenCount = scene?.tokens?.size ?? (Array.isArray(scene?.tokens) ? scene.tokens.length : 0);
  const combatRound = combat?.started ? Number(combat.round || 0) : 0;
  const combatTurn = combat?.started ? (Number(combat.turn ?? 0) + 1) : 0;
  const combatTotal = combat?.combatants?.size ?? (Array.isArray(combat?.combatants) ? combat.combatants.length : 0);

  // ── Тревожный тон обода медальона ───────────────────────────────────────
  let alertTone = "";
  if (envV.rad.lvl >= 4 || terrorVal >= 6) alertTone = "danger";
  else if (veilNum >= 3 || envV.weather.key === "gellar" || envV.weather.key === "warpstorm") alertTone = "warp";
  else if (envV.temp.active || envV.gravity.kind !== "norm" || nightSt.light === "dark" || veilNum !== 0 || terrorVal >= 3) alertTone = "warn";

  // ── Компактные чипы прямо на полоске «ТЕХ. ИНФА» (макс. 2) ──────────────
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

  // ── Игроки онлайн (круглые цветные жетоны Д В К М М) ───────────────────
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
    summaryPills: summaryPills.slice(0, 2),
    veil: {
      total: veilNum,
      signed: formatSigned(veilNum),
      tier: veilInfo.tier,
      label: veilInfo.label,
      navMod,
      navModSigned: formatSigned(navMod),
      godLabel: godMeta?.label || "",
      godColor: godMeta?.color || ""
    },
    env: {
      rowLabel: envV.weather.rowLabel,
      weatherIcon: envV.weather.icon,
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

// ── DOM-контроллер верхне-левой панели ─────────────────────────────────────

let _dockEl = null;
let _callbacks = {};
let _popoverOpen = false;
let _globalListenersWired = false;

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
    isGM: Boolean(g?.user?.isGM)
  });
}

function renderDockHTML(m, open) {
  const pillsHtml = m.summaryPills
    .map(p => `<span class="wh-sd-chip is-${esc(p.tone)}">${esc(p.text)}</span>`)
    .join("");

  const playersHtml = m.players.map(p => {
    const cls = `wh-sd-orb${p.onThisScene ? " is-here" : " is-away"}${p.isGM ? " is-gm" : ""}`;
    return `<button type="button" class="${cls}" style="--pcol:${esc(p.color)}" data-sd-user="${esc(p.id)}" data-sd-actor="${esc(p.actorId)}" data-tooltip="${esc(p.tooltip)}" aria-label="${esc(p.tooltip)}"><span>${esc(p.initial)}</span></button>`;
  }).join("");

  const envExtraBits = [
    m.env.tempActive ? m.env.tempTest : "",
    m.env.gravNonNorm ? m.env.gravLabel : "",
    m.env.radActive ? `☢ Ур. ${m.env.radLvl} (${m.env.radFreq})` : ""
  ].filter(Boolean).join(" · ");

  const popoverHtml = open ? `
    <div class="wh-sd-popover" role="region" aria-label="Техническая информация сцены">
      <div class="wh-sd-pop-head">
        <span><i class="fa-solid fa-microchip"></i> ТЕХ. ИНФА СЦЕНЫ</span>
        <button type="button" class="wh-sd-pop-x" data-sd-close="1" aria-label="Закрыть"><i class="fa-solid fa-xmark"></i></button>
      </div>
      <div class="wh-sd-rows">
        <button type="button" class="wh-sd-row ${m.isGM ? "is-click" : ""}" data-sd-act="env" data-tooltip="${m.isGM ? "Открыть настройки Окружающей Среды" : "Окружающая среда сцены"}">
          <span class="wh-sd-rk">${esc(m.env.rowLabel)}</span>
          <span class="wh-sd-rv">
            <b style="color:${esc(m.env.weatherTone)}">${esc(m.env.weatherIcon)} ${esc(m.env.weatherLabel)}</b>
            <em style="color:${esc(m.env.tempTone)}">${esc(m.env.tempStr)}</em>
            <em style="color:${esc(m.env.gravTone)}">${esc(m.env.gravStr)}</em>
          </span>
          ${envExtraBits ? `<small class="wh-sd-rsub">${esc(envExtraBits)}</small>` : ""}
          ${m.env.note ? `<small class="wh-sd-rnote">«${esc(m.env.note)}»</small>` : ""}
        </button>

        <button type="button" class="wh-sd-row is-click" data-sd-act="veil" data-tooltip="Открыть окно «Завеса и Мистика»">
          <span class="wh-sd-rk">Завеса</span>
          <span class="wh-sd-rv">
            <b class="is-veil-${esc(m.veil.tier)}">${esc(m.veil.signed)} · ${esc(m.veil.label)}</b>
            ${m.veil.godLabel ? `<em style="color:${esc(m.veil.godColor)}">${esc(m.veil.godLabel)}</em>` : ""}
          </span>
          <small class="wh-sd-rsub">Варп-навигация: ${esc(m.veil.navModSigned)}</small>
        </button>

        <button type="button" class="wh-sd-row is-click" data-sd-act="night" data-tooltip="Открыть / скрыть панель Ночи и Ужаса">
          <span class="wh-sd-rk">Свет / Ужас</span>
          <span class="wh-sd-rv">
            <b>${esc(m.night.lightLabel)}</b>
            <em class="is-ter-${esc(m.night.terrorTone)}">Ужас ${esc(m.night.terror)}/10</em>
          </span>
          <small class="wh-sd-rsub">${esc(m.night.darkPenalty)}</small>
        </button>

        <div class="wh-sd-row is-static">
          <span class="wh-sd-rk">Сцена</span>
          <span class="wh-sd-rv">
            <b>${esc(m.sceneMeta.gridText)}</b>
            <em>Токенов: ${esc(m.sceneMeta.tokenCount)}</em>
          </span>
          <small class="wh-sd-rsub">${esc(m.sceneMeta.combatText)}${m.scopeLabel ? ` · ${esc(m.scopeLabel)}` : ""}</small>
        </div>
      </div>

      <div class="wh-sd-quick">
        <button type="button" data-sd-act="nexus"><i class="fa-solid fa-diagram-project"></i> Нексус</button>
        <button type="button" data-sd-act="cog"><i class="fa-solid fa-terminal"></i> Когитатор</button>
        <button type="button" data-sd-act="sector"><i class="fa-solid fa-circle-nodes"></i> Сектор</button>
      </div>
    </div>` : "";

  const thumbHtml = m.thumb
    ? `<img src="${esc(m.thumb)}" alt="" loading="lazy" decoding="async"/>`
    : `<span class="wh-sd-qmark">?</span>`;

  return `
    <div class="wh-sd-stack${m.alertTone ? ` is-alert-${esc(m.alertTone)}` : ""}${open ? " is-open" : ""}">
      <button type="button" class="wh-sd-hero" data-sd-act="nexus" data-tooltip="Нексус Сцен — переход между сценами и группами" aria-label="Нексус Сцен: ${esc(m.sceneName)}">
        <span class="wh-sd-medallion">
          <span class="wh-sd-med-inner">${thumbHtml}</span>
        </span>
        <span class="wh-sd-pill">
          <span class="wh-sd-pill-tx">
            <span class="wh-sd-eyebrow">${esc(m.eyebrow)}</span>
            <span class="wh-sd-title">${esc(m.sceneName)}</span>
          </span>
          <i class="wh-sd-chev fa-solid fa-chevron-right" aria-hidden="true"></i>
        </span>
      </button>

      <button type="button" class="wh-sd-techbar" data-sd-toggle="1" aria-expanded="${open ? "true" : "false"}" data-tooltip="Техническая информация сцены: Среда, Завеса, Свет и Ужас">
        <i class="wh-sd-tech-ico fa-solid fa-microchip" aria-hidden="true"></i>
        <span class="wh-sd-tech-lbl">ТЕХ. ИНФА</span>
        <span class="wh-sd-chips">${pillsHtml}</span>
        <i class="wh-sd-chev fa-solid fa-chevron-right" aria-hidden="true"></i>
      </button>

      ${popoverHtml}

      ${playersHtml ? `<div class="wh-sd-players" aria-label="Игроки в сети">${playersHtml}</div>` : ""}
    </div>
  `;
}

function handlePlayerOrbClick(userId, actorId) {
  const g = globalThis.game;
  const user = g?.users?.get?.(userId);
  const actor = (actorId ? g?.actors?.get?.(actorId) : null) || user?.character || null;
  if (actor) {
    const toks = actor.getActiveTokens?.() || [];
    const tok = toks[0] || (globalThis.canvas?.tokens?.placeables || []).find(t => t?.actor?.id === actor.id);
    if (tok) {
      if (g?.user?.isGM || actor.isOwner) tok.control?.({ releaseOthers: true });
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

function wireDockInteractions(el) {
  el.querySelectorAll("[data-sd-toggle]").forEach(btn => {
    btn.addEventListener("click", ev => {
      ev.preventDefault();
      ev.stopPropagation();
      _popoverOpen = !_popoverOpen;
      refreshSceneDock();
    });
  });

  el.querySelectorAll("[data-sd-close]").forEach(btn => {
    btn.addEventListener("click", ev => {
      ev.preventDefault();
      ev.stopPropagation();
      _popoverOpen = false;
      refreshSceneDock();
    });
  });

  el.querySelectorAll("[data-sd-act]").forEach(btn => {
    btn.addEventListener("click", ev => {
      ev.preventDefault();
      ev.stopPropagation();
      const act = btn.dataset.sdAct;
      if (act === "nexus") _callbacks.openSceneNexus?.();
      else if (act === "veil") _callbacks.openVeilMystic?.();
      else if (act === "env") { if (globalThis.game?.user?.isGM) _callbacks.openEnvironment?.(); }
      else if (act === "cog") _callbacks.openCogitatorManager?.();
      else if (act === "sector") _callbacks.toggleSectorDrawer?.(true);
      else if (act === "night") {
        import("../nightlords/widget.mjs").then(m => m.toggleNightWidget()).catch(() => {});
      }
    });
  });

  el.querySelectorAll("[data-sd-user]").forEach(btn => {
    btn.addEventListener("click", ev => {
      ev.preventDefault();
      ev.stopPropagation();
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
}

/** Смонтировать верхне-левую панель сцены внутри `#scene-navigation`. */
export function mountSceneDock(navRoot, callbacks = {}) {
  if (!navRoot || typeof document === "undefined") return null;
  _callbacks = { ..._callbacks, ...callbacks };
  ensureGlobalDockListeners();

  let dock = navRoot.querySelector("#wh-scene-dock");
  if (!dock) {
    dock = document.createElement("div");
    dock.id = "wh-scene-dock";
    dock.className = "wh-scene-dock";
    navRoot.appendChild(dock);
  }
  _dockEl = dock;
  navRoot.classList.add("wh-has-dock");
  navRoot.classList.remove("expanded");
  refreshSceneDock();
  return dock;
}

/** Перерисовать верхне-левую панель сцены актуальными данными. */
export function refreshSceneDock() {
  if (typeof document === "undefined") return;
  if (!_dockEl || !_dockEl.isConnected) {
    _dockEl = document.getElementById("wh-scene-dock");
  }
  if (!_dockEl) return;
  try {
    const model = readLiveSceneModel();
    _dockEl.innerHTML = renderDockHTML(model, _popoverOpen);
    wireDockInteractions(_dockEl);
  } catch (err) {
    console.warn("warhammer-dbc | scene dock refresh:", err);
  }
}
