// module/apps/settings/actions-world.mjs
// ГМ-операции вкладки «Сцена и архив» через сервис game.warhammerDBC.seed (без импорта из module/seed/).

function getSeedService() {
  return globalThis.game?.warhammerDBC?.seed || null;
}

function requireSeedMethod(method) {
  const svc = getSeedService();
  if (!svc || typeof svc[method] !== "function") {
    ui.notifications?.error("Сервис библиотек ещё не инициализирован.");
    return null;
  }
  return svc;
}

/** Загрузить статусы сидеров компендиумов через сервис game.warhammerDBC.seed. */
export async function loadSeederStatuses() {
  if (!globalThis.game?.user?.isGM) return { ok: false, list: [] };
  const svc = getSeedService();
  if (!svc || typeof svc.getStatus !== "function") {
    return { ok: false, list: [] };
  }
  const list = await svc.getStatus();
  return { ok: true, list: Array.isArray(list) ? list : [] };
}

/** Навесить обработчики кнопок библиотек компендиумов и синхронизации мира (только ГМ). */
export function wireWorldActions(app, el, nowTimeStr) {
  el.querySelector('[data-act="seed-add"]')?.addEventListener("click", async () => {
    if (!game.user?.isGM || app._seedBusy) return;
    const svc = requireSeedMethod("runSeed");
    if (!svc) return;
    app._seedBusy = true;
    app.render();
    try {
      const ran = await svc.runSeed({ force: true });
      if (typeof svc.getStatus === "function") {
        app._seeders = await svc.getStatus();
        app._seedersLoaded = true;
      }
      app._lastSavedText = ran ? `Добавлены записи из ${ran} библиотек (${nowTimeStr()})` : "Все библиотеки уже актуальны";
    } catch (err) {
      console.error("warhammer-dbc | Ошибка заполнения библиотек:", err);
      ui.notifications?.error(`Ошибка заполнения библиотек: ${err?.message || err}`);
    } finally {
      app._seedBusy = false;
      if (app.rendered) app.render();
    }
  });

  el.querySelector('[data-act="seed-organize"]')?.addEventListener("click", async () => {
    if (!game.user?.isGM || app._seedBusy) return;
    const svc = requireSeedMethod("organizeLibraries");
    if (!svc) return;
    app._seedBusy = true;
    app.render();
    try {
      const r = await svc.organizeLibraries();
      if (!r?.moved) ui.notifications?.info("Библиотеки уже разложены по книгам.");
      app._lastSavedText = r?.moved ? `Библиотеки разложены по книгам (${nowTimeStr()})` : "Раскладка по книгам уже актуальна";
    } catch (err) {
      console.error("warhammer-dbc | Ошибка раскладки библиотек:", err);
      ui.notifications?.error(`Ошибка раскладки библиотек: ${err?.message || err}`);
    } finally {
      app._seedBusy = false;
      if (app.rendered) app.render();
    }
  });

  el.querySelector('[data-act="seed-sync"]')?.addEventListener("click", async () => {
    if (!game.user?.isGM || app._seedBusy) return;
    const svc = requireSeedMethod("runSeed");
    if (!svc) return;
    const ok = await foundry.applications.api.DialogV2.confirm({
      classes: ["warhammer-dbc", "wh-holo"],
      window: { title: "Синхронизировать компендиумы?" },
      content: "<p>Существующие записи компендиумов будут <b>перезаписаны</b> данными встроенных библиотек (статы, тексты, иконки, папки). Ваши ручные правки в этих записях пропадут.</p>"
    });
    if (!ok || app._seedBusy) return;
    app._seedBusy = true;
    if (app.rendered) app.render();
    try {
      await svc.runSeed({ force: true, sync: true });
      if (typeof svc.getStatus === "function") {
        app._seeders = await svc.getStatus();
        app._seedersLoaded = true;
      }
      app._lastSavedText = `Компендиумы синхронизированы (${nowTimeStr()})`;
    } catch (err) {
      console.error("warhammer-dbc | Ошибка синхронизации компендиумов:", err);
      ui.notifications?.error(`Ошибка синхронизации компендиумов: ${err?.message || err}`);
    } finally {
      app._seedBusy = false;
      if (app.rendered) app.render();
    }
  });

  el.querySelector('[data-act="sync-world-actors"]')?.addEventListener("click", async () => {
    if (!game.user?.isGM || app._seedBusy) return;
    const svc = requireSeedMethod("syncWorldActors");
    if (!svc) return;
    const ok = await foundry.applications.api.DialogV2.confirm({
      classes: ["warhammer-dbc", "wh-holo"],
      window: { title: "Обновить готовых персонажей?" },
      content: "<p>Все актёры мира и непривязанные токены на сценах получат актуальные статы и тексты элитных архетипов, предметов, талантов, черт и психосил из библиотек системы.</p><p>Надетое снаряжение, патроны, качество, опыт, раны и пользовательские предметы <b>сохранятся</b>.</p>"
    });
    if (!ok || app._seedBusy) return;
    app._seedBusy = true;
    if (app.rendered) app.render();
    try {
      const rep = await svc.syncWorldActors({ reason: "manual" });
      const touched = (rep?.actorsUpdated || 0) + (rep?.tokensUpdated || 0);
      app._lastSavedText = touched
        ? `Обновлено актёров: ${rep.actorsUpdated}${rep.tokensUpdated ? `, токенов: ${rep.tokensUpdated}` : ""} (${nowTimeStr()})`
        : `Все персонажи уже актуальны (${nowTimeStr()})`;
    } catch (err) {
      console.error("warhammer-dbc | Ошибка обновления актёров мира:", err);
      ui.notifications?.error(`Ошибка обновления актёров: ${err?.message || err}`);
    } finally {
      app._seedBusy = false;
      if (app.rendered) app.render();
    }
  });
}
