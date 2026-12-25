// module/apps/world-setup-wizard.mjs
// 3-шаговый Мастер настройки мира Warhammer DBC (кампания + тема + карта сектора + стартовые актёры).

import { CAMPAIGN_MODES, CAMPAIGN_MODE_KEYS, getCampaignModeDef } from "../constants/campaign-modes.mjs";
import { THEMES } from "../ui/themes.mjs";
import { WhDialog } from "../helpers/dialog.mjs";
import { esc } from "../helpers/html.mjs";

const NS = "warhammer-dbc";
export const WORLD_SETUP_DONE_KEY = "worldSetupDone";

export const WIZARD_THEME_KEYS = Object.freeze([
  "imperium", "night", "chaos", "aeldari", "drukhari", "haemonculi", "harlequin"
]);

export const WIZARD_SECTOR_PRESETS = Object.freeze([
  {
    key: "empty",
    label: "Чистый сектор",
    defaultName: "Новый Сектор",
    icon: "fa-solid fa-compass-drafting",
    desc: "Пустая звёздная карта с заданным именем сектора — идеальна для авторской кампании."
  },
  {
    key: "silenceReach",
    label: "Предел Тишины (Предел Безмолвия)",
    defaultName: "Предел Безмолвия",
    icon: "fa-solid fa-star",
    desc: "19 готовых звёздных систем, варп-маршруты, пиратская станция «Сумеречный Крюк», сцены и рынки."
  },
  {
    key: "imperium",
    label: "Сектор Империума",
    defaultName: "Галактика Империума",
    icon: "fa-solid fa-globe",
    desc: "Обзорный атлас 5 Сегментумов, 42 канонических мира, Око Ужаса, Мальстрим и Великий Разлом."
  }
]);

export const STARTER_HULL_PRESETS = Object.freeze({
  frigate: Object.freeze({
    key: "frigate",
    label: "Фрегат",
    shipType: "frigate",
    hullIntegrity: 36,
    speed: 7,
    manoeuvrability: 18,
    detection: 15,
    armour: 18,
    voidShields: 1,
    turretRating: 1,
    supplies: 6,
    desc: "Универсальный боевой эскорт: баланс скорости, брони и автономности."
  }),
  raider: Object.freeze({
    key: "raider",
    label: "Рейдер",
    shipType: "raider",
    hullIntegrity: 30,
    speed: 9,
    manoeuvrability: 22,
    detection: 16,
    armour: 15,
    voidShields: 1,
    turretRating: 1,
    supplies: 5,
    desc: "Быстрый и манёвренный охотник для разведки, налётов и контрабанды."
  }),
  lightCruiser: Object.freeze({
    key: "lightCruiser",
    label: "Лёгкий крейсер",
    shipType: "lightCruiser",
    hullIntegrity: 58,
    speed: 6,
    manoeuvrability: 12,
    detection: 14,
    armour: 19,
    voidShields: 2,
    turretRating: 2,
    supplies: 8,
    desc: "Престижный флагман для дальних экспедиций с мощным вооружением."
  }),
  cruiser: Object.freeze({
    key: "cruiser",
    label: "Крейсер",
    shipType: "cruiser",
    hullIntegrity: 70,
    speed: 5,
    manoeuvrability: 10,
    detection: 12,
    armour: 20,
    voidShields: 2,
    turretRating: 2,
    supplies: 10,
    desc: "Тяжёлый линейный флагман с двойными пустотными щитами и большим трюмом."
  })
});

/** Нормализует ключ темы UI (в т.ч. алиас `imperial` → `imperium`). */
export function normalizeThemeKey(key) {
  const raw = String(key || "").trim().toLowerCase();
  if (raw === "imperial") return "imperium";
  return WIZARD_THEME_KEYS.includes(raw) ? raw : "imperium";
}

/**
 * Чистый критерий автозапуска Мастера настройки мира.
 * Возвращает `true` СТРОГО на свежем пустом мире у ГМа (никогда не мешает существующим мирам).
 */
export function shouldAutoOpenWorldSetup({ isGM, setupDone, systemActorsCount, characterActorsCount } = {}) {
  if (!isGM || Boolean(setupDone)) return false;
  const sysN = Number(systemActorsCount);
  const charN = Number(characterActorsCount);
  return Number.isFinite(sysN) && Number.isFinite(charN) && sysN === 0 && charN === 0;
}

/** Формирует payload стартового Флагмана (`type: "ship"`). */
export function buildStarterShipData({ name = "", hullClass = "frigate", campaignMode = "rogueTrader" } = {}) {
  const hull = STARTER_HULL_PRESETS[hullClass] || STARTER_HULL_PRESETS.frigate;
  const modeDef = getCampaignModeDef(campaignMode);
  const shipName = String(name || "").trim() || `${hull.label} «Авангард»`;
  return {
    name: shipName,
    type: "ship",
    img: "icons/svg/anchor.svg",
    prototypeToken: { displayName: 30 },
    flags: { [NS]: { setupDone: true } },
    system: {
      shipType: hull.shipType,
      shipRelation: "player",
      shipModel: "auto",
      origin: modeDef.terms?.orgLabel || modeDef.label,
      hullIntegrity: { value: hull.hullIntegrity, max: hull.hullIntegrity },
      supplies: { value: hull.supplies, max: hull.supplies },
      chars: {
        speed: hull.speed,
        manoeuvrability: hull.manoeuvrability,
        detection: hull.detection,
        armour: hull.armour,
        voidShields: hull.voidShields,
        turretRating: hull.turretRating
      },
      crew: { population: 100, morale: 100, moraleMax: 100, rating: "Умелый" },
      notes: `Стартовый флагман кампании (${modeDef.label}). Класс: ${hull.label}.`
    }
  };
}

/** Формирует payload стартового командира отряда / Вольного Торговца (`type: "character"`). */
export function buildStarterLeaderData({ name = "", campaignMode = "rogueTrader" } = {}) {
  const modeDef = getCampaignModeDef(campaignMode);
  const title = modeDef.terms?.leaderTitle || "Командир отряда";
  const charName = String(name || "").trim() || title;
  return {
    name: charName,
    type: "character",
    prototypeToken: { actorLink: true, displayName: 30 },
    system: {
      archetype: title,
      isRogueTrader: modeDef.key === "rogueTrader",
      wounds: { value: 12, max: 12, critical: 0 },
      fate: { value: 3, max: 3 },
      characteristics: {
        ws: { value: 35 }, bs: { value: 35 }, s: { value: 32 }, t: { value: 32 },
        ag: { value: 34 }, int: { value: 36 }, per: { value: 35 }, wp: { value: 38 }, fel: { value: 40 }
      },
      notes: `Стартовый лидер кампании (${modeDef.label}).`
    }
  };
}

export function registerWorldSetupSetting() {
  const g = globalThis.game;
  if (!g?.settings?.register) return false;
  if (g.settings.settings?.has?.(`${NS}.${WORLD_SETUP_DONE_KEY}`)) return true;
  g.settings.register(NS, WORLD_SETUP_DONE_KEY, {
    name: "Мастер настройки мира завершён",
    hint: "Отмечает, что первоначальная настройка нового мира уже пройдена.",
    scope: "world",
    config: false,
    type: Boolean,
    default: false
  });
  return true;
}

/** Проверить и при необходимости автоматически открыть Мастер на пустом мире ГМа. */
export function maybeAutoOpenWorldSetup() {
  const g = globalThis.game;
  if (!g?.user?.isGM) return false;
  let setupDone = false;
  try { setupDone = Boolean(g.settings?.get?.(NS, WORLD_SETUP_DONE_KEY)); } catch { setupDone = false; }
  const actors = g.actors?.contents || [...(g.actors || [])];
  const systemActorsCount = actors.filter(a => a?.type === "starSystem").length;
  const characterActorsCount = actors.filter(a => a?.type === "character").length;
  if (!shouldAutoOpenWorldSetup({ isGM: g.user.isGM, setupDone, systemActorsCount, characterActorsCount })) {
    return false;
  }
  openWorldSetupWizard();
  return true;
}

/** Применить выбранную конфигурацию Мастера в текущий мир Foundry. */
export async function applyWorldSetupConfig(cfg) {
  const g = globalThis.game;
  if (!g?.user?.isGM) {
    globalThis.ui?.notifications?.warn?.("Применить Мастер настройки мира может только ГМ.");
    return { ok: false };
  }

  const campaignMode = CAMPAIGN_MODES[cfg?.campaignMode] ? cfg.campaignMode : "rogueTrader";
  const themeKey = normalizeThemeKey(cfg?.theme);
  const mapEngine = cfg?.mapEngine === "classic" ? "classic" : "hololith";
  const sectorPreset = ["empty", "silenceReach", "imperium"].includes(cfg?.sectorPreset) ? cfg.sectorPreset : "empty";
  const sectorName = String(cfg?.sectorName || "").trim()
    || WIZARD_SECTOR_PRESETS.find(p => p.key === sectorPreset)?.defaultName
    || "Новый Сектор";

  const summary = [];

  // 1. Режим кампании (protectorateState)
  try {
    const [{ getProtectorateState, saveProtectorateState }, { switchCampaignMode }] = await Promise.all([
      import("./protectorate/store.mjs"),
      import("./campaign/state.mjs")
    ]);
    const st = getProtectorateState();
    st.campaign = switchCampaignMode(st.campaign, campaignMode);
    await saveProtectorateState(st);
    summary.push(`Кампания: ${getCampaignModeDef(campaignMode).tabLabel}`);
  } catch (err) {
    console.warn("warhammer-dbc | worldSetup campaignMode:", err);
  }

  // 2. Тема интерфейса
  try {
    if (g.settings?.settings?.has?.(`${NS}.uiTheme`)) {
      await g.settings.set(NS, "uiTheme", themeKey);
      summary.push(`Тема: ${THEMES[themeKey]?.short || themeKey}`);
    }
  } catch (err) {
    console.warn("warhammer-dbc | worldSetup uiTheme:", err);
  }

  // 3. Движок карты сектора
  try {
    globalThis.localStorage?.setItem?.("wh-sector-engine", mapEngine);
    if (g.settings?.settings?.has?.(`${NS}.sectorMapEngine`)) {
      await g.settings.set(NS, "sectorMapEngine", mapEngine);
    }
    summary.push(`Карта: ${mapEngine === "classic" ? "2D Классика" : "3D Гололит"}`);
  } catch (err) {
    console.warn("warhammer-dbc | worldSetup sectorMapEngine:", err);
  }

  // 4. Пресет карты сектора
  try {
    if (sectorPreset === "silenceReach") {
      const mod = await import("./sector/preset-silence-reach.mjs");
      await mod.installSilenceReachSector({ confirm: false });
      summary.push("Сектор: Предел Безмолвия");
    } else if (sectorPreset === "imperium") {
      const mod = await import("./sector/preset-imperium.mjs");
      await mod.installImperiumGalaxyPreset();
      summary.push("Сектор: Галактика Империума");
    } else {
      if (g.settings?.settings?.has?.(`${NS}.defaultSector`)) {
        await g.settings.set(NS, "defaultSector", sectorName);
      }
      const storage = await import("./sector/state-storage.mjs");
      const curAtlas = storage.atlas();
      if (!curAtlas.sectors?.length) {
        curAtlas.sectors = [{ id: storage.rid(), name: sectorName, subtitle: "", desc: "", poly: [] }];
      } else {
        curAtlas.sectors[0].name = sectorName;
      }
      await storage.saveAtlas(curAtlas, { metaPatch: { name: sectorName } });
      summary.push(`Сектор: ${sectorName}`);
    }
  } catch (err) {
    console.warn("warhammer-dbc | worldSetup sectorPreset:", err);
  }

  // 5. Стартовый Флагман и Командир (по выбору)
  const createdActors = [];
  if (cfg?.createFlagship && globalThis.Actor?.create) {
    try {
      const ship = await globalThis.Actor.create(buildStarterShipData({
        name: cfg.flagshipName,
        hullClass: cfg.hullClass,
        campaignMode
      }));
      if (ship) {
        createdActors.push(ship.name);
        summary.push(`Флагман: «${ship.name}»`);
      }
    } catch (err) {
      console.warn("warhammer-dbc | worldSetup createFlagship:", err);
    }
  }
  if (cfg?.createLeader && globalThis.Actor?.create) {
    try {
      const leader = await globalThis.Actor.create(buildStarterLeaderData({
        name: cfg.leaderName,
        campaignMode
      }));
      if (leader) {
        createdActors.push(leader.name);
        summary.push(`Командир: «${leader.name}»`);
      }
    } catch (err) {
      console.warn("warhammer-dbc | worldSetup createLeader:", err);
    }
  }

  // 6. Помечаем настройку завершённой
  try {
    registerWorldSetupSetting();
    await g.settings.set(NS, WORLD_SETUP_DONE_KEY, true);
  } catch (err) {
    console.warn("warhammer-dbc | worldSetupDone save:", err);
  }

  globalThis.ui?.notifications?.info?.(`Мир настроен: ${summary.join(" · ")}.`);
  return { ok: true, summary, createdActors };
}

// ── 3-шаговый Reliquary UI-диалог ───────────────────────────────────────────
let _wizardDlg = null;

function renderWizardHtml(st) {
  const steps = [
    { n: 1, title: "1. Кампания и оформление" },
    { n: 2, title: "2. Карта Сектора" },
    { n: 3, title: "3. Флагман и Отряд" }
  ];

  const stepper = steps.map(s => {
    const active = st.step === s.n;
    const done = st.step > s.n;
    const border = active ? "var(--cs-rim-hi, #e8ca82)" : done ? "var(--wh-ok, #88dda9)" : "var(--cs-line, rgba(182,144,73,0.34))";
    const col = active ? "var(--cs-rim-hi, #e8ca82)" : done ? "var(--wh-ok, #88dda9)" : "var(--cs-muted, #97b3a4)";
    return `<button type="button" data-wiz-goto="${s.n}" style="flex:1 1 0;height:auto;min-height:0;line-height:1.25;padding:7px 8px;cursor:pointer;border:1px solid ${border};background:${active ? "var(--cs-bg-1, #0c1210)" : "transparent"};color:${col};font-size:12px;font-weight:${active ? "700" : "500"};text-align:center;">
      ${done ? "✓ " : ""}${esc(s.title)}
    </button>`;
  }).join("");

  let body = "";
  if (st.step === 1) {
    const modeCards = CAMPAIGN_MODE_KEYS.map(key => {
      const m = CAMPAIGN_MODES[key];
      const on = st.campaignMode === key;
      return `<button type="button" data-wiz-mode="${esc(key)}" style="width:100%;height:auto;min-height:0;line-height:1.25;white-space:normal;text-align:left;padding:8px 10px;cursor:pointer;border:1px solid ${on ? esc(m.accent) : "var(--cs-line, rgba(182,144,73,0.34))"};background:${on ? "var(--cs-bg-1, #0c1210)" : "var(--cs-well, #050907)"};color:var(--cs-ink, #e7dec9);display:flex;flex-direction:column;align-items:flex-start;justify-content:flex-start;gap:3px;">
        <span style="display:flex;align-items:center;gap:6px;font-weight:700;font-size:12.5px;color:${on ? esc(m.accent) : "var(--cs-ink-hi, #f3e6c8)"};">
          <i class="fa-solid ${esc(m.icon)}" aria-hidden="true"></i> ${esc(m.tabLabel)}
        </span>
        <small style="font-size:11px;color:var(--cs-muted, #97b3a4);line-height:1.25;">${esc(m.label)}</small>
      </button>`;
    }).join("");

    const themeCards = WIZARD_THEME_KEYS.map(key => {
      const th = THEMES[key];
      const on = st.theme === key;
      const sw = (th?.swatches || []).slice(0, 4).map(c =>
        `<i style="display:inline-block;width:11px;height:11px;border-radius:2px;background:${esc(c)};border:1px solid rgba(255,255,255,0.2);"></i>`
      ).join("");
      return `<button type="button" data-wiz-theme="${esc(key)}" style="width:100%;height:auto;min-height:0;line-height:1.25;white-space:normal;text-align:left;padding:7px 8px;cursor:pointer;border:1px solid ${on ? "var(--cs-rim-hi, #e8ca82)" : "var(--cs-line, rgba(182,144,73,0.34))"};background:${on ? "var(--cs-bg-1, #0c1210)" : "var(--cs-well, #050907)"};color:var(--cs-ink, #e7dec9);display:flex;flex-direction:column;align-items:flex-start;gap:4px;">
        <span style="font-weight:700;font-size:12px;color:${on ? "var(--cs-rim-hi, #e8ca82)" : "var(--cs-ink-hi, #f3e6c8)"};">${esc(th?.short || key)}</span>
        <span style="display:flex;gap:3px;">${sw}</span>
      </button>`;
    }).join("");

    const engBtn = (val, title, sub) => {
      const on = st.mapEngine === val;
      return `<button type="button" data-wiz-engine="${esc(val)}" style="flex:1 1 0;height:auto;min-height:0;line-height:1.25;white-space:normal;display:flex;flex-direction:column;align-items:flex-start;gap:3px;text-align:left;padding:8px 10px;cursor:pointer;border:1px solid ${on ? "var(--cs-acc, #5bf0a8)" : "var(--cs-line, rgba(182,144,73,0.34))"};background:${on ? "var(--cs-bg-1, #0c1210)" : "var(--cs-well, #050907)"};color:var(--cs-ink, #e7dec9);">
        <div style="font-weight:700;color:${on ? "var(--cs-acc, #5bf0a8)" : "var(--cs-ink-hi, #f3e6c8)"};">${esc(title)}</div>
        <small style="color:var(--cs-muted, #97b3a4);">${esc(sub)}</small>
      </button>`;
    };

    body = `<div style="display:flex;flex-direction:column;gap:12px;">
      <div>
        <div style="font-weight:700;margin-bottom:6px;color:var(--cs-rim-hi, #e8ca82);">Режим кампании</div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill, minmax(170px, 1fr));gap:6px;max-height:244px;overflow-y:auto;overscroll-behavior:contain;scrollbar-gutter:stable;padding:2px 4px 2px 0;align-items:stretch;">${modeCards}</div>
      </div>
      <div>
        <div style="font-weight:700;margin-bottom:6px;color:var(--cs-rim-hi, #e8ca82);">Тема оформления интерфейса</div>
        <div style="display:grid;grid-template-columns:repeat(auto-fill, minmax(96px, 1fr));gap:6px;">${themeCards}</div>
      </div>
      <div>
        <div style="font-weight:700;margin-bottom:6px;color:var(--cs-rim-hi, #e8ca82);">Движок карты сектора</div>
        <div style="display:flex;gap:8px;">
          ${engBtn("hololith", "3D Гололит (WebGL2)", "Трёхмерная голопроекция, камера, эффекты и звёздные рукава.")}
          ${engBtn("classic", "Классическая 2D (SVG)", "Лёгкая плоская астрографическая карта для любого ПК.")}
        </div>
      </div>
    </div>`;
  } else if (st.step === 2) {
    const cards = WIZARD_SECTOR_PRESETS.map(p => {
      const on = st.sectorPreset === p.key;
      return `<button type="button" data-wiz-sector="${esc(p.key)}" style="width:100%;height:auto;min-height:0;line-height:1.25;white-space:normal;text-align:left;padding:10px 12px;cursor:pointer;border:1px solid ${on ? "var(--cs-rim-hi, #e8ca82)" : "var(--cs-line, rgba(182,144,73,0.34))"};background:${on ? "var(--cs-bg-1, #0c1210)" : "var(--cs-well, #050907)"};color:var(--cs-ink, #e7dec9);display:flex;flex-direction:column;align-items:flex-start;gap:4px;">
        <span style="font-weight:700;font-size:13.5px;color:${on ? "var(--cs-rim-hi, #e8ca82)" : "var(--cs-ink-hi, #f3e6c8)"};">
          <i class="${esc(p.icon)}" aria-hidden="true" style="margin-right:6px;"></i>${esc(p.label)}
        </span>
        <span style="font-size:12px;color:var(--cs-muted, #97b3a4);line-height:1.35;">${esc(p.desc)}</span>
      </button>`;
    }).join("");

    body = `<div style="display:flex;flex-direction:column;gap:12px;">
      <div style="font-weight:700;color:var(--cs-rim-hi, #e8ca82);">Выберите стартовую конфигурацию Сектора</div>
      <div style="display:flex;flex-direction:column;gap:8px;">${cards}</div>
      <label style="display:flex;flex-direction:column;gap:4px;margin-top:4px;">
        <span style="font-size:12.5px;color:var(--cs-ink-hi, #f3e6c8);">Название сектора</span>
        <input type="text" name="wizSectorName" value="${esc(st.sectorName)}" placeholder="Например: Сектор Каликсида"/>
      </label>
    </div>`;
  } else {
    const modeDef = getCampaignModeDef(st.campaignMode);
    const hullCards = Object.values(STARTER_HULL_PRESETS).map(h => {
      const on = st.hullClass === h.key;
      return `<button type="button" data-wiz-hull="${esc(h.key)}" ${st.createFlagship ? "" : "disabled"} style="width:100%;height:auto;min-height:0;line-height:1.25;white-space:normal;display:flex;flex-direction:column;align-items:flex-start;gap:2px;text-align:left;padding:8px 10px;cursor:${st.createFlagship ? "pointer" : "default"};opacity:${st.createFlagship ? "1" : "0.5"};border:1px solid ${on ? "var(--cs-rim-hi, #e8ca82)" : "var(--cs-line, rgba(182,144,73,0.34))"};background:${on ? "var(--cs-bg-1, #0c1210)" : "var(--cs-well, #050907)"};color:var(--cs-ink, #e7dec9);">
        <div style="font-weight:700;color:${on ? "var(--cs-rim-hi, #e8ca82)" : "var(--cs-ink-hi, #f3e6c8)"};">${esc(h.label)}</div>
        <small style="font-size:11px;color:var(--cs-muted, #97b3a4);">Прочность ${h.hullIntegrity} · Щиты ${h.voidShields} · Броня ${h.armour}</small>
      </button>`;
    }).join("");

    const presetMeta = WIZARD_SECTOR_PRESETS.find(p => p.key === st.sectorPreset);

    body = `<div style="display:flex;flex-direction:column;gap:12px;">
      <div style="padding:10px;border:1px solid var(--cs-line, rgba(182,144,73,0.34));background:var(--cs-bg-1, #0c1210);display:flex;flex-direction:column;gap:8px;">
        <label style="display:flex;align-items:center;gap:8px;cursor:pointer;font-weight:700;color:var(--cs-ink-hi, #f3e6c8);">
          <input type="checkbox" name="wizCreateShip" ${st.createFlagship ? "checked" : ""}/>
          <span>Создать стартовый Флагман отряда</span>
        </label>
        <input type="text" name="wizShipName" value="${esc(st.flagshipName)}" placeholder="Название корабля (напр. «Авангард»)" ${st.createFlagship ? "" : "disabled"}/>
        <div style="display:grid;grid-template-columns:repeat(2, minmax(0, 1fr));gap:6px;">${hullCards}</div>
      </div>

      <div style="padding:10px;border:1px solid var(--cs-line, rgba(182,144,73,0.34));background:var(--cs-bg-1, #0c1210);display:flex;flex-direction:column;gap:8px;">
        <label style="display:flex;align-items:center;gap:8px;cursor:pointer;font-weight:700;color:var(--cs-ink-hi, #f3e6c8);">
          <input type="checkbox" name="wizCreateLeader" ${st.createLeader ? "checked" : ""}/>
          <span>Создать стартового командира (${esc(modeDef.terms?.leaderTitle || "Лидер")})</span>
        </label>
        <input type="text" name="wizLeaderName" value="${esc(st.leaderName)}" placeholder="${esc(modeDef.terms?.leaderTitle || "Командир отряда")}" ${st.createLeader ? "" : "disabled"}/>
      </div>

      <div style="padding:8px 10px;border:1px solid var(--cs-line, rgba(182,144,73,0.34));background:var(--cs-well, #050907);font-size:12px;color:var(--cs-muted, #97b3a4);line-height:1.45;">
        <strong style="color:var(--cs-rim-hi, #e8ca82);">Итог настройки:</strong>
        Режим <b>${esc(modeDef.tabLabel)}</b> · Тема <b>${esc(THEMES[st.theme]?.short || st.theme)}</b> · Карта <b>${st.mapEngine === "classic" ? "2D SVG" : "3D Гололит"}</b> · Сектор <b>${esc(presetMeta?.label || st.sectorPreset)}</b> (${esc(st.sectorName || "—")}).
        ${!st.createFlagship && !st.createLeader ? " Стартовые актёры будут пропущены." : ""}
      </div>
    </div>`;
  }

  return `<div class="wh-wiz-root" style="display:flex;flex-direction:column;gap:12px;color:var(--cs-ink, #e7dec9);">
    <div style="display:flex;gap:6px;">${stepper}</div>
    <div style="min-height:300px;">${body}</div>
    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding-top:8px;border-top:1px solid var(--cs-line, rgba(182,144,73,0.34));">
      <button type="button" data-wiz-act="skip" ${st.busy ? "disabled" : ""} style="padding:6px 10px;cursor:pointer;border:1px solid var(--cs-line, rgba(182,144,73,0.34));background:transparent;color:var(--cs-muted, #97b3a4);font-size:12px;">
        Закрыть и не показывать
      </button>
      <div style="display:flex;gap:8px;">
        ${st.step > 1 ? `<button type="button" data-wiz-act="prev" ${st.busy ? "disabled" : ""} style="padding:6px 12px;cursor:pointer;border:1px solid var(--cs-line, rgba(182,144,73,0.34));background:var(--cs-bg-1, #0c1210);color:var(--cs-ink, #e7dec9);">← Назад</button>` : ""}
        ${st.step < 3
          ? `<button type="button" data-wiz-act="next" ${st.busy ? "disabled" : ""} style="padding:6px 14px;cursor:pointer;border:1px solid var(--cs-rim-hi, #e8ca82);background:var(--cs-bg-1, #0c1210);color:var(--cs-rim-hi, #e8ca82);font-weight:700;">Далее →</button>`
          : `<button type="button" data-wiz-act="finish" ${st.busy ? "disabled" : ""} style="padding:6px 16px;cursor:pointer;border:1px solid var(--wh-ok, #88dda9);background:var(--cs-bg-1, #0c1210);color:var(--wh-ok, #88dda9);font-weight:700;">${st.busy ? "Применение…" : "✓ Завершить настройку"}</button>`}
      </div>
    </div>
  </div>`;
}

export function openWorldSetupWizard() {
  if (!globalThis.game?.user?.isGM) {
    globalThis.ui?.notifications?.warn?.("Мастер настройки мира доступен только ГМу.");
    return null;
  }
  if (_wizardDlg?.rendered) {
    _wizardDlg.bringToFront();
    return _wizardDlg;
  }

  let curTheme = "imperium";
  let curEngine = "hololith";
  try { curTheme = normalizeThemeKey(globalThis.game.settings.get(NS, "uiTheme")); } catch { /* default */ }
  try { curEngine = globalThis.game.settings.get(NS, "sectorMapEngine") === "classic" ? "classic" : "hololith"; } catch { /* default */ }

  const st = {
    step: 1,
    busy: false,
    campaignMode: "rogueTrader",
    theme: curTheme,
    mapEngine: curEngine,
    sectorPreset: "empty",
    sectorName: "Новый Сектор",
    sectorNameEdited: false,
    createFlagship: true,
    flagshipName: "Фрегат «Авангард»",
    hullClass: "frigate",
    createLeader: true,
    leaderName: ""
  };

  const bindDom = (html) => {
    const root = html instanceof HTMLElement ? html : html?.[0];
    if (!root) return;

    const rerender = () => {
      const box = root.querySelector(".wh-wiz-root");
      if (!box) return;
      const tmp = document.createElement("div");
      tmp.innerHTML = renderWizardHtml(st);
      const next = tmp.firstElementChild;
      if (next) {
        box.replaceWith(next);
        wire(root);
      }
    };

    const wire = (c) => {
      c.querySelectorAll("[data-wiz-goto]").forEach(b => b.addEventListener("click", () => {
        if (st.busy) return;
        st.step = Math.max(1, Math.min(3, Number(b.dataset.wizGoto) || 1));
        rerender();
      }));
      c.querySelectorAll("[data-wiz-mode]").forEach(b => b.addEventListener("click", () => {
        st.campaignMode = b.dataset.wizMode || "rogueTrader";
        rerender();
      }));
      c.querySelectorAll("[data-wiz-theme]").forEach(b => b.addEventListener("click", () => {
        st.theme = normalizeThemeKey(b.dataset.wizTheme);
        rerender();
      }));
      c.querySelectorAll("[data-wiz-engine]").forEach(b => b.addEventListener("click", () => {
        st.mapEngine = b.dataset.wizEngine === "classic" ? "classic" : "hololith";
        rerender();
      }));
      c.querySelectorAll("[data-wiz-sector]").forEach(b => b.addEventListener("click", () => {
        st.sectorPreset = b.dataset.wizSector || "empty";
        if (!st.sectorNameEdited) {
          st.sectorName = WIZARD_SECTOR_PRESETS.find(p => p.key === st.sectorPreset)?.defaultName || "Новый Сектор";
        }
        rerender();
      }));
      c.querySelector('input[name="wizSectorName"]')?.addEventListener("input", (ev) => {
        st.sectorName = ev.target.value;
        st.sectorNameEdited = true;
      });
      c.querySelector('input[name="wizCreateShip"]')?.addEventListener("change", (ev) => {
        st.createFlagship = Boolean(ev.target.checked);
        rerender();
      });
      c.querySelector('input[name="wizShipName"]')?.addEventListener("input", (ev) => {
        st.flagshipName = ev.target.value;
      });
      c.querySelectorAll("[data-wiz-hull]").forEach(b => b.addEventListener("click", () => {
        st.hullClass = b.dataset.wizHull || "frigate";
        rerender();
      }));
      c.querySelector('input[name="wizCreateLeader"]')?.addEventListener("change", (ev) => {
        st.createLeader = Boolean(ev.target.checked);
        rerender();
      });
      c.querySelector('input[name="wizLeaderName"]')?.addEventListener("input", (ev) => {
        st.leaderName = ev.target.value;
      });

      c.querySelector('[data-wiz-act="prev"]')?.addEventListener("click", () => {
        st.step = Math.max(1, st.step - 1);
        rerender();
      });
      c.querySelector('[data-wiz-act="next"]')?.addEventListener("click", () => {
        st.step = Math.min(3, st.step + 1);
        rerender();
      });
      c.querySelector('[data-wiz-act="skip"]')?.addEventListener("click", async () => {
        try {
          registerWorldSetupSetting();
          await globalThis.game.settings.set(NS, WORLD_SETUP_DONE_KEY, true);
        } catch { /* ignore */ }
        _wizardDlg?.close();
      });
      c.querySelector('[data-wiz-act="finish"]')?.addEventListener("click", async () => {
        if (st.busy) return;
        st.busy = true;
        rerender();
        try {
          await applyWorldSetupConfig(st);
          _wizardDlg?.close();
        } finally {
          st.busy = false;
        }
      });
    };

    wire(root);
  };

  const dlg = new WhDialog({
    title: "Мастер настройки мира — Warhammer DBC",
    content: renderWizardHtml(st),
    buttons: {},
    render: (html) => bindDom(html),
    close: () => { if (_wizardDlg === dlg) _wizardDlg = null; }
  }, {
    id: "wh-world-setup-wizard",
    classes: ["wh-holo", "wh-gmc-dlg", "wh-setup-wizard", "wh-dialog-no-buttons"],
    width: 780,
    resizable: true
  });

  _wizardDlg = dlg;
  dlg.render(true);
  return dlg;
}
