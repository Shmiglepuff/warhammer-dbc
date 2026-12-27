import { registerVoidFleetControls } from "./libraries/void-fleet-controls.mjs";
// module/seed/runner.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Заливка встроенных библиотек в компендиумы.
//
//  Компендиумы — главный источник данных: после первой заливки ГМ правит
//  предметы прямо в Foundry, и система их не перезаписывает.
//   • Сидер запускается, только если изменился хотя бы один его файл-библиотека
//     (ETag с сервера Foundry: размер + время изменения) — обычная загрузка мира
//     не трогает компендиумы вовсе. Библиотеки грузятся лениво и только у ГМа.
//   • По умолчанию сидер лишь ДОБАВЛЯЕТ недостающее (seedMode.sync = false):
//     правки, перекладка по папкам и удаления существующего выключены.
//   • Перезаписать существующее из библиотек — вручную: Настройки → «Библиотеки
//     компендиумов» → «Синхронизировать» (или game.warhammerDBC.seed({ sync: true })).
// ════════════════════════════════════════════════════════════════════════════
// Регистрация провайдеров производных данных перенесена в boot/init.mjs (без стат. импорта derived/character из seed).

const NS = "warhammer-dbc";
const SEEDERS = [];
const _lockedPacksToRestore = new Set();
/** Режим текущего прогона; читается сидерами (module/seed/libraries.mjs). */
export const seedMode = { sync: false, changed: 0 };

/** Безопасно разблокировать пак на время заливки, запомнив исходный статус блокировки. */
export async function unlockSeedPack(pack) {
  if (!pack) return;
  if (pack.locked) _lockedPacksToRestore.add(pack.collection);
  if (pack.locked) await pack.configure({ locked: false });
}

/** Выполнить fn с временной разблокировкой пака и возвратом исходной блокировки. */
export async function withUnlockedPack(pack, fn) {
  if (!pack) return undefined;
  const wasLocked = !!pack.locked;
  if (wasLocked) await unlockSeedPack(pack);
  try {
    return await fn();
  } finally {
    if (wasLocked) {
      if (!pack.locked) {
        await pack.configure({ locked: true }).catch(e => console.warn(`Warhammer DBC | Re-lock ${pack.collection}:`, e));
      }
      _lockedPacksToRestore.delete(pack.collection);
    }
  }
}

async function _restoreTrackedLocks() {
  if (!_lockedPacksToRestore.size) return;
  const ids = [..._lockedPacksToRestore];
  _lockedPacksToRestore.clear();
  for (const id of ids) {
    const p = globalThis.game?.packs?.get?.(id);
    if (p && !p.locked) {
      await p.configure({ locked: true }).catch(e => console.warn(`Warhammer DBC | Re-lock ${id}:`, e));
    }
  }
}

/** files — имена в module/constants/, по ним считается подпись сидера. */
export function registerSeeder(id, files, run) { SEEDERS.push({ id, files, run }); }

const fileUrl = f => foundry.utils.getRoute(
  f.startsWith("data/") ? `systems/${NS}/${f}` : `systems/${NS}/module/${f.includes("/") ? f : `constants/${f}`}`
);
async function etag(f, cache) {
  if (cache?.has(f)) return cache.get(f);
  const p = fetch(fileUrl(f), { method: "HEAD", cache: "no-store" })
    .then(r => {
      if (!r.ok) {
        console.warn(`Warhammer DBC | Missing seeder watch file (${r.status}): ${f}`);
        return "";
      }
      return r.headers.get("etag") || r.headers.get("last-modified") || String(r.headers.get("content-length") || "");
    })
    .catch(() => "");
  if (cache) cache.set(f, p);
  return p;
}
const SEED_CODE_FILES = [
  "seed/libraries.mjs",
  "seed/libraries/common.mjs",
  "seed/libraries/sync-keys.mjs",
  "seed/libraries/diff-helpers.mjs",
  "seed/libraries/pack-ops.mjs",
  "seed/libraries/fill-mod-library.mjs",
  "seed/libraries/pack-seeder.mjs",
  "seed/libraries/items-core.mjs",
  "seed/libraries/mods-talents.mjs",
  "seed/libraries/nightlords-implants.mjs",
  "seed/libraries/arsenal-equipment.mjs",
  "seed/libraries/arsenal-powers.mjs",
  "seed/libraries/necrons.mjs",
  "constants/void-adversaries-data.mjs", "seed/void-squadron.mjs",
  "seed/libraries/void-adversaries.mjs",
  "seed/libraries/void-beasts.mjs",
  "seed/libraries/void-edition.mjs",
  "seed/libraries/void-fleet-controls.mjs",
  "seed/libraries/void-ork-upgrades.mjs",
  "seed/libraries/void-rules-data.mjs",
  "seed/libraries/actors.mjs"
];
/** Подпись = ETag'и библиотек сидера + самого кода заливки (дедуплицируем общие файлы в прогоне). */
async function signature(seeder, cache) {
  if (typeof __WH_BUNDLED__ !== "undefined" && __WH_BUNDLED__) {
    const h = typeof __WH_SEED_HASH__ !== "undefined" ? String(__WH_SEED_HASH__) : "";
    const v = String(globalThis.game?.system?.version || "").trim();
    return h ? `bundle:${v}:${h}` : `bundle:${v}`;
  }
  const files = [...new Set([...seeder.files, ...SEED_CODE_FILES])];
  const tags = await Promise.all(files.map(f => etag(f, cache)));
  if (tags.every(t => !t)) return "";
  return tags.join("|");
}

let _busy = false;
let _libsPromise = null;
/** Ленивая загрузка 117 КБ определений сидеров ТОЛЬКО у ГМа (игроки по Radmin VPN их не качают). */
async function ensureSeedersLoaded() {
  if (!_libsPromise) {
    _libsPromise = import("./libraries.mjs").catch(err => { _libsPromise = null; throw err; });
  }
  return _libsPromise;
}
/**
 * Прогон сидеров. force — без проверки подписей; sync — разрешить правки
 * существующего; only — массив id. Возвращает число отработавших сидеров.
 */
export async function runSeeding({ force = false, sync = false, only = null, quiet = false, report = null } = {}) {
  if (!game?.user?.isGM) return 0;
  if (_busy) {
    if (report && typeof report === "object") report.skippedBusy = true;
    return 0;
  }
  _busy = true;
  let ran = 0;
  let errors = 0;
  let changed;
  const t0 = performance.now();
  try {
    await ensureSeedersLoaded();
    const saved = foundry.utils.deepClone(game.settings.get(NS, "seedSignatures") || {});
    const etagCache = new Map();
    try {
      seedMode.sync = !!sync;
      seedMode.changed = 0;
      for (const s of SEEDERS) {
        if (only && !only.includes(s.id)) continue;
        const sig = await signature(s, etagCache);
        if (!force && sig && saved[s.id] === sig) continue;
        try {
          const res = await s.run();
          const failed = Boolean(res && typeof res === "object" && (Number(res.errors) > 0 || res.ok === false));
          if (failed) {
            delete saved[s.id];
            errors += Number(res.errors) || 1;
            console.error(`Warhammer DBC | Сидер «${s.id}» завершился с ошибками (${res.errors ?? 1}).`);
          } else {
            if (sig) saved[s.id] = sig;
            ran++;
          }
        } catch (e) {
          delete saved[s.id];
          errors++;
          console.error(`Warhammer DBC | Сидер «${s.id}»:`, e);
        }
        // Уступаем цикл событий между сидерами, чтобы интерфейс не фризил.
        await new Promise(r => setTimeout(r, 16));
      }
      changed = seedMode.changed;
      // Записываем настройку мира только если что-то реально обновилось (иначе на каждый
      // вход ГМа летит лишняя запись в БД и рассылка сокета всем клиентам).
      if (ran > 0 || errors > 0) await game.settings.set(NS, "seedSignatures", saved);
    } finally {
      seedMode.sync = false;
      seedMode.changed = 0;
    }
    // Раскладку по книгам гоняем только если реально добавили/синхронизировали записи,
    // иначе она поднимает getDocuments() по всем 17 компендиумам впустую.
    if (ran && (sync || changed > 0)) {
      try {
        const { organizeLibraries } = await import("./organize.mjs");
        await organizeLibraries({ quiet: true });
      } catch (e) {
        errors++;
        console.error("Warhammer DBC | Раскладка по книгам:", e);
      }
    }
    // Отмечаем завершение только после успешной раскладки по книгам.
    const curVer = String(game.system?.version || "").trim();
    if (errors > 0 && game.settings.get(NS, "seedSystemVersion")) await game.settings.set(NS, "seedSystemVersion", "");
    if (errors === 0 && !only && curVer && game.settings.get(NS, "seedSystemVersion") !== curVer) {
      await game.settings.set(NS, "seedSystemVersion", curVer);
    }
  } finally {
    try {
      await _restoreTrackedLocks();
    } finally {
      _busy = false;
    }
  }
  if (report && typeof report === "object") {
    report.ran = ran;
    report.changed = changed;
    report.errors = errors;
  }
  if (ran) {
    console.log(`Warhammer DBC | Заливка библиотек: ${ran} сидер(ов), ${Math.round(performance.now() - t0)} мс${sync ? " (синхронизация)" : ""}${errors ? `, ошибок: ${errors}` : ""}.`);
    if (!quiet) ui.notifications?.info(`Warhammer DBC: библиотеки ${sync ? "синхронизированы" : "обновлены"} (${ran}).`);
  }
  return ran;
}

export function seederIds() { return SEEDERS.map(s => s.id); }

/** Ленивый статус всех 15 встроенных сидеров для окна настроек (только у ГМа). */
export async function getSeederStatuses() {
  if (!globalThis.game?.user?.isGM) return [];
  await ensureSeedersLoaded();
  const saved = game.settings.get(NS, "seedSignatures") || {};
  return SEEDERS.map(s => ({ id: s.id, files: s.files, done: Boolean(saved[s.id]) }));
}

// ── Окно «Библиотеки компендиумов» (меню настроек) ─────────────────────────
const ApplicationV2 = globalThis.foundry?.applications?.api?.ApplicationV2 ?? class {};
class SeedMenu extends ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: "wh-seed-menu",
    classes: ["warhammer-dbc", "dialog", "wh-seed-menu"],
    window: { title: "Библиотеки компендиумов", icon: "fa-solid fa-books" },
    position: { width: 540 }
  };
  async _renderHTML() {
    await ensureSeedersLoaded();
    const saved = game.settings.get(NS, "seedSignatures") || {};
    const LABEL = {
      chemistry: "Химия", gear: "Снаряжение", tools: "Инструменты", traits: "Черты",
      "traits+mutations": "Черты рас, мутации и Дары", diseases: "Болезни", "armour-systems": "Системы силовой брони",
      "armor-mods+weapon-mods": "Модификации брони и оружия", talents: "Таланты", implants: "Импланты",
      "void-edition": "Книга Пустоты · справочник, таблицы и эскадры",
      necrons: "Некроны (Liber Aeternum)",
      arsenal: "Оружие, броня, щиты, боеприпасы, психосилы, техночудеса, корабли", vehicles: "Техника", bestiary: "Бестиарий", nightlords: "Повелители Ночи (Liber Noctis)",
      "navigator-powers": "Силы Навигатора"
    };
    const rows = SEEDERS.map(s => `<li data-tooltip="${s.files.join(", ")}"><i class="fa-solid ${saved[s.id] ? "fa-circle-check" : "fa-circle-dot"}"></i> ${LABEL[s.id] || s.id}</li>`).join("");
    return `<div class="dialog-content standard-form" style="display:flex;flex-direction:column;gap:10px;padding:4px 2px">
      <p>Компендиумы — главный источник: правьте предметы прямо в Foundry, система их не перезапишет. При обновлении библиотек системы недостающее добавляется само.</p>
      <ul style="list-style:none;margin:0;padding:0;font-size:12px;line-height:1.7">${rows}</ul>
      <div class="dialog-buttons form-footer">
        <button type="button" data-act="add"><i class="fa-solid fa-plus"></i>Добавить недостающее</button>
        <button type="button" data-act="sync"><i class="fa-solid fa-rotate"></i>Синхронизировать…</button>
        <button type="button" data-act="sync-actors" data-tooltip="Подтянуть обновления элиток, предметов, талантов и психосил на всех готовых персонажей мира (без сброса надетых вещей, патронов и опыта)"><i class="fa-solid fa-users-gear"></i>Обновить персонажей…</button>
        <button type="button" data-act="organize" data-tooltip="Верхний уровень каждого компендиума — книги: Корбук, Книга Трона, Liber Noctis, Книга Пустоты, Книга Аэльдари, Ответвления, Жабья Книга, DoomBC Machines"><i class="fa-solid fa-book-bookmark"></i>Разложить по книгам</button>
      </div></div>`;
  }
  _replaceHTML(result, content) { content.innerHTML = result; }
  _onRender() {
    this.element.querySelector('[data-act="add"]')?.addEventListener("click", async () => {
      await runSeeding({ force: true }); this.render();
    });
    this.element.querySelector('[data-act="organize"]')?.addEventListener("click", async () => {
      const { organizeLibraries } = await import("./organize.mjs");
      const r = await organizeLibraries();
      if (!r.moved) ui.notifications.info("Библиотеки уже разложены по книгам.");
    });
    this.element.querySelector('[data-act="sync"]')?.addEventListener("click", async () => {
      const ok = await foundry.applications.api.DialogV2.confirm({
        classes: ["warhammer-dbc", "wh-holo"],
        window: { title: "Синхронизировать компендиумы?" },
        content: "<p>Существующие записи компендиумов будут <b>перезаписаны</b> данными встроенных библиотек (статы, тексты, иконки, папки). Ваши правки в этих записях пропадут.</p>"
      });
      if (ok) { await runSeeding({ force: true, sync: true }); this.render(); }
    });
    this.element.querySelector('[data-act="sync-actors"]')?.addEventListener("click", async () => {
      const ok = await foundry.applications.api.DialogV2.confirm({
        classes: ["warhammer-dbc", "wh-holo"],
        window: { title: "Обновить готовых персонажей?" },
        content: "<p>Все актёры мира и непривязанные токены на сценах получат актуальные статы и тексты элитных архетипов, предметов, талантов, черт и психосил из библиотек системы.</p><p>Надетое снаряжение, патроны, качество, опыт, раны и пользовательские предметы <b>сохранятся</b>.</p>"
      });
      if (!ok) return;
      const { syncWorldActors } = await import("./world-sync.mjs");
      await syncWorldActors({ reason: "manual" });
    });
  }
}

/**
 * Автоматическая синхронизация при обновлении версии системы (vX.Y.Z):
 * обновляет встроенные компендиумы и подтягивает правки элиток/предметов
 * на всех готовых персонажей мира (один раз на каждую новую версию).
 */
export async function runStartupSync() {
  if (!game.user.isGM || (game.users.activeGM && game.users.activeGM !== game.user)) return;
  const needsPackFolders = Boolean(game.packs?.some?.(p => p.metadata?.packageName === NS && !p.folder));
  if (needsPackFolders) {
    try {
      const { ensurePackFolders } = await import("./organize.mjs");
      await ensurePackFolders();
    } catch (e) {
      console.warn("Warhammer DBC | Папки компендиумов:", e);
    }
  }
  const curVer = String(game.system?.version || "").trim();
  const prevVer = String(game.settings.get(NS, "worldSyncVersion") || "").trim();
  const autoOn = game.settings.get(NS, "autoSyncOnUpgrade") !== false;

  if (autoOn && curVer && prevVer !== curVer) {
    try {
      // Неразрушающий аддитивный режим (sync: false): ручные правки ГМа в компендиумах не перезаписываются.
      const seedReport = { ran: 0, changed: 0, errors: 0, skippedBusy: false };
      const pending = game.settings.get(NS, "worldSyncPending");
      const onlyIds = pending?.version === curVer && Array.isArray(pending.ids) && pending.ids.length
        && game.settings.get(NS, "seedSystemVersion") === curVer ? pending.ids : null;
      if (!onlyIds) await runSeeding({ force: true, sync: false, quiet: true, report: seedReport });
      if (seedReport.errors || seedReport.skippedBusy) {
        console.warn(`Warhammer DBC | Обновление мира v${curVer} отложено до завершения загрузки библиотек.`);
      } else {
        const { syncWorldActors } = await import("./world-sync.mjs");
        const report = await syncWorldActors({
          reason: onlyIds ? "retry" : "upgrade", onlyIds, fromVersion: prevVer, toVersion: curVer
        });
        if (!report.busy && !report.skippedNonActiveGM) {
          if (report.errors) {
            // Следующий вход ГМа повторит только ошибки этой версии. Жетоны
            // сохраняем по UUID сцены, так как их actor.id может совпадать.
            await game.settings.set(NS, "worldSyncPending", { version: curVer, ids: report.failedIds });
          } else {
            await game.settings.set(NS, "worldSyncVersion", curVer);
            if (pending?.version) await game.settings.set(NS, "worldSyncPending", {});
          }
        }
      }
    } catch (e) {
      console.error("Warhammer DBC | Автообновление мира при смене версии:", e);
      ui.notifications?.error("Warhammer DBC: ошибка автообновления персонажей (см. консоль F12).");
    }
  } else {
    // На штатном логине при неизменной версии системы пропускаем 74 HTTP HEAD-запроса и загрузку libraries.mjs.
    // В релизной сборке (__WH_BUNDLED__) дополнительно сверяем __WH_SEED_HASH__ и наличие новых сидеров (necrons/void-edition) — без сетевых запросов!
    const seedVer = String(game.settings.get(NS, "seedSystemVersion") || "").trim();
    const savedSigs = game.settings.get(NS, "seedSignatures") || {};
    let debugOn = false;
    try { debugOn = Boolean(game.settings.get(NS, "debugLogging")); } catch { /* настройка может отсутствовать */ }
    const isBundled = typeof __WH_BUNDLED__ !== "undefined" && Boolean(__WH_BUNDLED__);
    const bundleHash = typeof __WH_SEED_HASH__ !== "undefined" ? String(__WH_SEED_HASH__) : "";
    const expectedBundleSig = isBundled ? (bundleHash ? `bundle:${curVer}:${bundleHash}` : `bundle:${curVer}`) : "";
    const coreSeedersFresh = isBundled
      ? ["void-edition", "necrons", "arsenal", "implants", "vehicles", "armor-mods+weapon-mods"].every(id => savedSigs[id] === expectedBundleSig)
      : Boolean(savedSigs["void-edition"]) && Boolean(savedSigs["necrons"]);
    const seedAlreadyUpToDate = Boolean(curVer) && seedVer === curVer && coreSeedersFresh && !debugOn;
    if (!seedAlreadyUpToDate) {
      await runSeeding();
    }
  }

  if (autoOn && Number(game.settings.get(NS, "drukhariRevision")) < 2) {
    try {
      const { refreshDrukhariRules } = await import("./drukhari-fix.mjs");
      const counts = await refreshDrukhariRules(withUnlockedPack);
      await game.settings.set(NS, "drukhariRevision", 2);
      console.info("Warhammer DBC | Обновление архетипов друкхари", counts);
    } catch (e) {
      console.error("Warhammer DBC | Ошибка обновления архетипов друкхари", e);
    }
  }

  if (autoOn && !game.settings.get(NS, "modEffectsRestored")) {
    try {
      const { restoreModEffects } = await import("./mod-effects-fix.mjs");
      await restoreModEffects();
      await game.settings.set(NS, "modEffectsRestored", true);
    } catch (error) {
      console.error("Warhammer DBC | Перенос свойств модификаций:", error);
    }
  }

  // Последовательно запускаем разовые миграции только если они ещё не завершены (не импортируя ~150 КБ библиотек впустую).
  if ((Number(game.settings.get(NS, "talentAptFix")) || 0) < 1) {
    try {
      const { runTalentAptFix } = await import("./talent-apt-fix.mjs");
      await runTalentAptFix();
    } catch (e) {
      console.error("Warhammer DBC | Починка склонностей талантов:", e);
    }
  }

  if ((Number(game.settings.get(NS, "sigilliteTalentsFix")) || 0) < 2) {
    try {
      const { runSigilliteTalentsFix } = await import("./sigillite-talents-fix.mjs");
      await runSigilliteTalentsFix();
    } catch (e) {
      console.error("Warhammer DBC | Обновление талантов Сигиллитов:", e);
    }
  }

  // Последовательная миграция хватов/профилей ББ (после сидинга, без гонки с warhammer-dbc.weapons).
  if ((Number(game.settings.get(NS, "weaponGripsVersion")) || 0) < 2) {
    try {
      const { migrateWeaponGrips } = await import("../migrations/weapon-grips.mjs");
      await migrateWeaponGrips();
      await game.settings.set(NS, "weaponGripsVersion", 2);
    } catch (e) {
      console.error("Warhammer DBC | Авто-миграция хватов:", e);
    }
  }
}

if (globalThis.Hooks?.once) {
Hooks.once("init", () => {
  game.settings.register(NS, "drukhariRevision", { scope: "world", config: false, type: Number, default: 0 });
  game.settings.register(NS, "seedSignatures", { scope: "world", config: false, type: Object, default: {} });
  game.settings.register(NS, "seedSystemVersion", { scope: "world", config: false, type: String, default: "" });
  game.settings.register(NS, "worldSyncPending", { scope: "world", config: false, type: Object, default: {} });
  game.settings.register(NS, "worldSyncVersion", { scope: "world", config: false, type: String, default: "" });
  game.settings.register(NS, "modEffectsRestored", { scope: "world", config: false, type: Boolean, default: false });
  game.settings.register(NS, "sigilliteTalentsFix", { scope: "world", config: false, type: Number, default: 0 });
  game.settings.register(NS, "autoSyncOnUpgrade", {
    name: "Автообновление персонажей при апдейте системы",
    hint: "При обновлении версии Warhammer DBC автоматически обновлять компендиумы и подтягивать правки элиток, предметов, талантов и психосил на готовых персонажей (сохраняя надетое, патроны, качество, опыт и свои предметы).",
    scope: "world", config: false, type: Boolean, default: true
  });
  game.settings.registerMenu(NS, "seedMenu", {
    name: "Библиотеки компендиумов",
    label: "Открыть",
    hint: "Добавить недостающие записи из встроенных библиотек или перезаписать существующие (синхронизация).",
    icon: "fa-solid fa-books", type: SeedMenu, restricted: true
  });
});

// Автозаливка и автообновление мира при апдейте системы: только активный ГМ, после отрисовки интерфейса.
Hooks.once("ready", () => {
  const organizeLibrariesProxy = (o) => import("./organize.mjs").then(m => m.organizeLibraries(o));
  const syncWorldActorsProxy = (o) => import("./world-sync.mjs").then(m => m.syncWorldActors(o));
  const syncActorFromLibrariesProxy = (actor, o) => import("./world-sync.mjs").then(m => m.syncActorFromLibraries(actor, o));
  const seedService = Object.assign((...args) => runSeeding(...args), {
    getStatus: getSeederStatuses,
    runSeed: runSeeding,
    organizeLibraries: organizeLibrariesProxy,
    syncWorldActors: syncWorldActorsProxy,
    syncActorFromLibraries: syncActorFromLibrariesProxy
  });
  game.warhammerDBC = foundry.utils.mergeObject(game.warhammerDBC || {}, {
    seed: seedService,
    seederIds,
    organizeLibraries: organizeLibrariesProxy,
    syncWorldActors: syncWorldActorsProxy,
    syncActor: syncActorFromLibrariesProxy
  });
  registerVoidFleetControls();
  if (!game.user.isGM || (game.users.activeGM && game.users.activeGM !== game.user)) return;
  let resolveSync;
  game.warhammerDBC._startupSyncDone = new Promise(resolve => { resolveSync = resolve; });
  setTimeout(() => {
    Promise.resolve(runStartupSync()).finally(() => resolveSync?.());
  }, 1500);
});
}
