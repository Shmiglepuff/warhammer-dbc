// module/apps/gm-console/settings.mjs
// Регистрация всех мировых и клиентских настроек Пульта ведущего 2.0.

import { SYS } from "./util.mjs";

let _registered = false;

export function registerGmConsoleSettings() {
  if (_registered || !globalThis.game?.settings?.register) return;
  _registered = true;

  const reg = (key, data) => {
    if (globalThis.game.settings.settings?.has?.(`${SYS}.${key}`)) return;
    globalThis.game.settings.register(SYS, key, data);
  };
  const refreshApp = (id) => {
    try { globalThis.foundry?.applications?.instances?.get?.(id)?.render?.(); } catch { /* ignore */ }
  };

  // --- Ширма ГМа ---
  reg("gmcNotes", {
    scope: "world", config: false, type: String, default: ""
  });
  reg("gmcScreenPins", {
    scope: "world", config: false, type: Object, default: { list: [] },
    onChange: () => refreshApp("wh-gmc-screen")
  });
  reg("gmcPartyOverride", {
    scope: "world", config: false, type: Object, default: { include: [], exclude: [], showAllPc: false },
    onChange: () => {
      try { globalThis.foundry?.applications?.instances?.get?.("wh-gmc-screen")?.render?.({ parts: ["party"] }); } catch { /* ignore */ }
    }
  });
  reg("gmcTableMode", {
    scope: "client", config: false, type: String, default: "combat"
  });
  reg("gmcPaletteRecent", {
    scope: "client", config: false, type: Array, default: []
  });

  // --- Часы прогресса и синхронный таймер ---
  reg("gmcProgressClocks", {
    scope: "world", config: false, type: Object, default: { v: 1, clocks: [] },
    onChange: () => {
      refreshApp("wh-gmc-clocks");
      import("./clocks-timers.mjs").then(m => m.renderClocksHud?.()).catch(() => {});
    }
  });

  // --- Раздатки и архив ---
  reg("gmcHandoutsArchive", {
    scope: "world", config: false, type: Object, default: { v: 1, items: [] },
    onChange: () => refreshApp("wh-gmc-handouts")
  });

  // --- Звуковой пульт и автомузыка боя ---
  reg("gmcCombatAutoPlaylist", {
    scope: "world", config: false, type: Object,
    default: { enabled: false, combatPlaylistId: "", calmPlaylistId: "" },
    onChange: () => refreshApp("wh-gmc-soundboard")
  });
  reg("gmcSoundboardPads", {
    scope: "world", config: false, type: Object,
    default: { v: 1, custom: [] },
    onChange: () => refreshApp("wh-gmc-soundboard")
  });

  // --- Хаб кампании и Волны столкновений ---
  reg("gmcCampaignHub", {
    scope: "world", config: false, type: Object, default: { v: 1 },
    onChange: () => refreshApp("wh-gmc-hub")
  });
  reg("gmcEncounterPresets", {
    scope: "world", config: false, type: Object, default: { list: [] },
    onChange: () => {
      refreshApp("wh-gmc-encounter");
      refreshApp("wh-gmc-encounter-builder");
    }
  });

  // --- Трекер боя ---
  reg("gmcCombatNextUpAlert", {
    name: "Бой: напоминание «Ваш ход следующий»",
    hint: "Тихо уведомлять следующего игрока в очереди инициативы, чтобы он успел продумать ход заранее.",
    scope: "client", config: true, type: Boolean, default: true
  });
  reg("gmcCombatLightning", {
    name: "Бой: компактный режим «Молния»",
    hint: "Ведущему: компактные однострочные карточки и быстрая атака без диалога из трекера боя.",
    scope: "client", config: false, type: Boolean, default: false,
    onChange: () => globalThis.ui?.combat?.render?.()
  });
  reg("gmcCombatFollowLevel", {
    name: "Бой: следовать за уровнем сцены (Foundry v14)",
    scope: "client", config: true, type: Boolean, default: true,
    onChange: () => globalThis.ui?.combat?.render?.()
  });
}
