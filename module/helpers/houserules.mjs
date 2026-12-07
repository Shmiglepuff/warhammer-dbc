// module/helpers/houserules.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Включаемые/выключаемые хоумрулы кампании (мировые настройки ГМа).
//  Чистый листовой модуль без статических импортов из data/combat/sheets/apps
//  → 0 циклических зависимостей, полностью тестируем в Node без Foundry globals.
// ════════════════════════════════════════════════════════════════════════════

const NS = "warhammer-dbc";

/** Ключи всех 7 мировых настроек хоумрулов. */
export const HOUSERULE_KEYS = Object.freeze({
  astartesReaction: "hrAstartesExtraReaction",
  astartesUnAg:     "hrAstartesUnnaturalAg",
  astartesInit:     "hrAstartesInitBonus",
  astartesWounds:   "hrAstartesWoundsBonus",
  divinations:      "hrDivinations",
  helmetless:       "hrHelmetlessPowerArmour",
  armourHistories:  "hrPowerArmourHistories"
});

function readBoolSetting(key, fallback = false) {
  try {
    const g = globalThis.game;
    if (g?.settings?.settings?.has?.(`${NS}.${key}`)) {
      return Boolean(g.settings.get(NS, key));
    }
    if (typeof g?.settings?.get === "function") {
      return Boolean(g.settings.get(NS, key));
    }
  } catch { /* вне Foundry или до init */ }
  return fallback;
}

/** Является ли актёр персонажем-Астартес (включая Примарис, Серых Рыцарей, VIII Легион и NPC-Астартес; исключая Кустодиев и Демон-Принцев). */
export function isAstartesActor(actor) {
  if (!actor) return false;
  return (actor.type || "character") === "character" && actor.system?.race === "astartes";
}

/**
 * Активные бонусы хоумрула усиления Астартес для конкретного актёра.
 * Принимает опциональные overrides для чистых юнит-тестов.
 */
export function getAstartesHouseruleMods(actor, overrides = null) {
  if (!isAstartesActor(actor)) {
    return { active: false, reactions: 0, unAg: 0, init: 0, wounds: 0 };
  }
  const flag = (k, ovKey) => overrides && ovKey in overrides
    ? Boolean(overrides[ovKey])
    : readBoolSetting(k, false);

  const reactions = flag(HOUSERULE_KEYS.astartesReaction, "reactions") ? 1 : 0;
  const unAg      = flag(HOUSERULE_KEYS.astartesUnAg,     "unAg")      ? 2 : 0;
  const init      = flag(HOUSERULE_KEYS.astartesInit,     "init")      ? 4 : 0;
  const wounds    = flag(HOUSERULE_KEYS.astartesWounds,   "wounds")    ? 5 : 0;
  const active    = Boolean(reactions || unAg || init || wounds);
  return { active, reactions, unAg, init, wounds };
}

/** Включён ли хоумрул «Предсказания (d100) при создании персонажа» (Адептус Тяпляпус). */
export function isDivinationsEnabled(override = null) {
  return override !== null ? Boolean(override) : readBoolSetting(HOUSERULE_KEYS.divinations, false);
}

/** Включён ли хоумрул «Снятый шлем силовой брони» (Адептус Тяпляпус). */
export function isHelmetlessEnabled(override = null) {
  return override !== null ? Boolean(override) : readBoolSetting(HOUSERULE_KEYS.helmetless, false);
}

/** Включён ли хоумрул «Особенности силовой брони Астартес» (Адептус Тяпляпус). */
export function isPowerArmourHistoriesEnabled(override = null) {
  return override !== null ? Boolean(override) : readBoolSetting(HOUSERULE_KEYS.armourHistories, false);
}

// ── Мгновенный пересчёт актёров и открытых окон при переключении тумблера ──

let _refreshTimer = null;

export function refreshHouseruleActors() {
  const g = globalThis.game;
  if (!g?.ready) return;

  try {
    // 1. Пересчитываем всех персонажей в мире (чисто из _source, без записей в БД).
    for (const a of (g.actors?.contents ?? [])) {
      if (a?.type === "character") {
        try { a.prepareData?.(); } catch { /* ignore */ }
      }
    }
    // 2. Пересчитываем непривязанные токены на просматриваемой/активной сцене.
    const scene = globalThis.canvas?.scene || g.scenes?.viewed || g.scenes?.active;
    if (scene?.tokens) {
      for (const tokDoc of scene.tokens) {
        if (!tokDoc.actorLink && tokDoc.actor?.type === "character") {
          try { tokDoc.actor.prepareData?.(); } catch { /* ignore */ }
        }
      }
    }
    // 3. Перерисовываем открытые листы персонажей, брони, мастера создания и пульт настроек.
    const wins = new Set([
      ...Object.values(globalThis.ui?.windows ?? {}),
      ...(globalThis.foundry?.applications?.instances?.values?.() ?? [])
    ]);
    for (const app of wins) {
      if (!app?.rendered) continue;
      const doc = app.document ?? app.actor;
      const isTargetSheet = doc?.type === "character" || doc?.type === "armor";
      const isChargenOrSettings = app.id === "wh-settings-hub" || String(app.id || "").startsWith("wh-chargen");
      if (isTargetSheet || isChargenOrSettings) {
        try { app.render?.(); } catch { /* ignore */ }
      }
    }
    // 4. Обновляем полоски HP на канвасе и трекер боя / HUD.
    for (const tok of (globalThis.canvas?.tokens?.placeables ?? [])) {
      if (tok?.actor?.type === "character") {
        try { tok.drawBars?.(); } catch { /* ignore */ }
      }
    }
    if (globalThis.ui?.combat?.rendered) {
      try { globalThis.ui.combat.render?.(); } catch { /* ignore */ }
    }
    import("../apps/hud.mjs").then(m => m.refreshHUD?.()).catch(() => {});
  } catch (err) {
    console.warn("Warhammer DBC | Ошибка пересчёта хоумрулов:", err);
  }
}

export function scheduleHouseruleRefresh() {
  if (_refreshTimer) clearTimeout(_refreshTimer);
  _refreshTimer = setTimeout(() => {
    _refreshTimer = null;
    refreshHouseruleActors();
  }, 60);
}

/** Регистрация всех мировых настроек хоумрулов в хуке init (строковые литералы для tests/system-settings.test.mjs). */
export function registerHouseruleSettings() {
  const g = globalThis.game;
  if (!g?.settings?.register) return;

  g.settings.register(NS, "hrAstartesExtraReaction", {
    name: "Хоумрул Астартес: +1 Реакция",
    hint: "Даёт всем персонажам расы Астартес +1 дополнительную базовую Реакцию в раунд.",
    scope: "world", config: false, type: Boolean, default: false,
    onChange: scheduleHouseruleRefresh
  });

  g.settings.register(NS, "hrAstartesUnnaturalAg", {
    name: "Хоумрул Астартес: +2 Unnatural Ловкости",
    hint: "Даёт всем персонажам расы Астартес +2 к Сверхъестественной Ловкости (Unnatural Agility +2: +2 к A.b, +1 степень успеха, +2 к скорости и инициативе).",
    scope: "world", config: false, type: Boolean, default: false,
    onChange: scheduleHouseruleRefresh
  });

  g.settings.register(NS, "hrAstartesInitBonus", {
    name: "Хоумрул Астартес: +4 к Инициативе",
    hint: "Даёт всем персонажам расы Астартес +4 к броскам Инициативы.",
    scope: "world", config: false, type: Boolean, default: false,
    onChange: scheduleHouseruleRefresh
  });

  g.settings.register(NS, "hrAstartesWoundsBonus", {
    name: "Хоумрул Астартес: +5 Ран",
    hint: "Даёт всем персонажам расы Астартес +5 к максимуму Ран (считается динамически без перезаписи базы).",
    scope: "world", config: false, type: Boolean, default: false,
    onChange: scheduleHouseruleRefresh
  });

  g.settings.register(NS, "hrDivinations", {
    name: "Хоумрул: Предсказания (d100)",
    hint: "Включает таблицу Предсказаний d100 («Адептус Тяпляпус») на шаге Стремлений в мастере создания персонажа и в биографии листа.",
    scope: "world", config: false, type: Boolean, default: false,
    onChange: scheduleHouseruleRefresh
  });

  g.settings.register(NS, "hrHelmetlessPowerArmour", {
    name: "Хоумрул: Снятый шлем силовой брони",
    hint: "Включает правила ношения силовой брони без шлема («Адептус Тяпляпус»): 0 AP головы, отключение авточувств/модов шлема/герметичности, +5 ко всем тестам на основе Fel и +1 к Риску при Риск 2+.",
    scope: "world", config: false, type: Boolean, default: false,
    onChange: scheduleHouseruleRefresh
  });

  g.settings.register(NS, "hrPowerArmourHistories", {
    name: "Хоумрул: Особенности силовой брони Астартес",
    hint: "Включает 3 таблицы особенностей силовой брони («История и особенности», «Шрамы войны», «Легенда», 1d5 + сдвиг на ½ Inf.b ▲) с автоматическими эффектами на листе брони и персонажа.",
    scope: "world", config: false, type: Boolean, default: false,
    onChange: scheduleHouseruleRefresh
  });
}
