// module/apps/gm-console/command-palette-slash.mjs
// Разбор 29 GM-слэш команд 40k для Командной палитры (строго только ГМ!).

import { veilShift } from "../../helpers/veil-state.mjs";
import { sceneState, applyNightToScenes } from "../../nightlords/core.mjs";
import { normName, setting, signedMod, refuse } from "./util.mjs";
import {
  getPartyActors, getSkillsList, resolveSkillKey, resolveStatusId,
  applyDamage, applyHealing, toggleCondition, grantAward,
  BUILTIN_TABLES_40K, rollBuiltin40kTable, transferPartyToScene
} from "./adapter.mjs";

const SLASH_HINTS = [
  { cmd: "/завеса +2",           desc: "Сдвинуть Завесу Варпа текущей сцены (+N / −N)" },
  { cmd: "/ужас +1",             desc: "Изменить Уровень Ужаса (Liber Noctis)" },
  { cmd: "/свет тьма",           desc: "Сменить освещение (яркий / свет / полутьма / тьма)" },
  { cmd: "/погода дождь",        desc: "Сменить погоду и частицы (дождь / туман / гроза / ясно / укрытие / штрафы)" },
  { cmd: "/взлом",               desc: "Открыть Пульт Взломов ГМа (или /взлом имя_игрока)" },
  { cmd: "/проверка бдит -20",   desc: "Живой запрос проверки 1d100 всему отряду в чат" },
  { cmd: "/страх 2",             desc: "Отправить запрос теста Страха (рейтинг 1–4)" },
  { cmd: "/раны -5",             desc: "Изменить Раны / Магнитуду выделенных токенов" },
  { cmd: "/статус оглушен",      desc: "Повесить/снять статус WH_STATUSES выделенным" },
  { cmd: "/порча +3",            desc: "Начислить Порчу (/безумие, /усталость) выделенным" },
  { cmd: "/опыт +200",           desc: "Выдать Опыт (/фп +1 — Фактор Прибыли) отряду" },
  { cmd: "/таблица крит",        desc: "Бросить 40k-таблицу (крит/шок/феномен/варп/таро/видения/имя)" },
  { cmd: "/таймер 60 Тревога",   desc: "Запустить синхронный таймер обратного отсчёта" },
  { cmd: "/часы +1",             desc: "Продвинуть Часы прогресса" },
  { cmd: "/звук тревога",        desc: "Проиграть 40k SFX всем игрокам" },
  { cmd: "/волна Засада",        desc: "Выпустить сохранённую волну подкреплений на сцену и в бой" },
  { cmd: "/погоня",              desc: "Открыть трекер Погони и Скрытности / Тревоги 40k" },
  { cmd: "/тайник",              desc: "Собрать случайный тайник из 23 паков в Стол Лута" },
  { cmd: "/торговля",            desc: "Открыть Биржу и Обмен (/рынок — редактор площадок ГМа)" },
  { cmd: "/кодекс",              desc: "Открыть Кодекс Ночи (/банда — сгенерировать банду VIII)" },
  { cmd: "/вбой",                desc: "Добавить выделенные токены в бой без броска инициативы" },
  { cmd: "/межсезонье",          desc: "Открыть Межсезонье и Варп-перелёт отряда" },
  { cmd: "/пауза",               desc: "Поставить / снять Паузу игры (/бой — след. ход)" },
  { cmd: "/нпс Культист",        desc: "Создать импровизированного NPC 40k (/лут — Стол Лута)" },
  { cmd: "/хроника",             desc: "Открыть Хронику сессии (Recap) и сборку сводки в Журнал" },
  { cmd: "/мастер",              desc: "Открыть 3-шаговый Мастер настройки мира" },
  { cmd: "/язык eldar Текст",    desc: "Отправить руническое сообщение в чат (/eldar, /drukhari, /necron, /binary, /chaos, /ork, /tau)" },
  { cmd: "/импорт",              desc: "Открыть импортёр текстовых статблоков DoomBC → Актор" },
  { cmd: "/откат",               desc: "Откатить последнее боевое действие / урон / трату Судьбы на выделенном токене" }
];

/** Разбор GM-слэш команд (строго только ГМ!). */
export function matchSlashCommands(raw) {
  if (!globalThis.game?.user?.isGM) return [];
  const txt = String(raw || "").trim();
  if (!txt.startsWith("/")) return [];
  const parts = txt.slice(1).trim().split(/\s+/).filter(Boolean);
  const head = normName(parts[0] || "");
  const rest = parts.slice(1).join(" ").trim();
  const out = [];

  if (!head) {
    return SLASH_HINTS.map((h, i) => ({
      id: `slash:hint:${i}`, group: "Слэш-команды", icon: "fa-solid fa-terminal",
      title: h.cmd, sub: h.desc, fillInput: `${h.cmd.split(" ")[0]} `, priority: 200 - i
    }));
  }

  // /завеса +2 / -1
  if ("завеса".startsWith(head) || "veil".startsWith(head)) {
    const n = Number(rest.replace(",", ".")) || 1;
    out.push({
      id: "slash:veil", group: "40k Сцена", icon: "fa-solid fa-hand-sparkles",
      title: `/завеса ${signedMod(n)}`, sub: "Сдвинуть Завесу Варпа текущей сцены", priority: 300,
      run: () => veilShift(n, "Командная палитра")
    });
  }

  // /ужас +1 / 5
  if ("ужас".startsWith(head) || "terror".startsWith(head)) {
    const sc = globalThis.canvas?.scene;
    const cur = sc ? (Number(sceneState(sc)?.terror) || 0) : 0;
    const isRel = /^[+-]/.test(rest);
    const num = Number(rest) || 1;
    const next = Math.max(0, Math.min(10, isRel ? cur + num : num));
    out.push({
      id: "slash:terror", group: "40k Сцена", icon: "fa-solid fa-skull",
      title: `/ужас ${next}/10`, sub: `Установить Уровень Ужаса (сейчас ${cur}/10)`, priority: 300,
      run: () => sc ? applyNightToScenes([sc.id], { terror: next, reason: "Командная палитра" }) : refuse("Нет активной сцены.")
    });
  }

  // /свет тьма|полутьма|свет|яркий
  if ("свет".startsWith(head) || "light".startsWith(head)) {
    const sc = globalThis.canvas?.scene;
    const map = [["bright", "Яркий свет"], ["normal", "Свет"], ["dim", "Полутьма"], ["dark", "Тьма"]];
    const q = normName(rest);
    for (const [k, lbl] of map) {
      if (!q || normName(lbl).includes(q) || k.includes(q)) {
        out.push({
          id: `slash:light:${k}`, group: "40k Сцена", icon: "fa-solid fa-moon",
          title: `/свет ${lbl}`, sub: "Сменить освещение сцены и синхронизировать темноту", priority: 290,
          run: () => sc ? applyNightToScenes([sc.id], { light: k, syncDarkness: true, reason: "Командная палитра" }) : refuse("Нет активной сцены.")
        });
      }
    }
  }

  // /погода [дождь|гроза|туман|снег|дым|ветер|пепел|ясно|выкл|укрытие|штрафы]
  if ("погода".startsWith(head) || "weather".startsWith(head)) {
    const sc = globalThis.canvas?.scene;
    const q = normName(rest);
    const wxEntries = [
      ["clear", "Ясно", "Отключить осадки и частицы"],
      ["rain",  "Дождь", "Включить дождь и частицы дождя"],
      ["storm", "Гроза", "Ливень, порывы и вспышки молний"],
      ["snow",  "Снег / метель", "Метель и снежинки на карте"],
      ["fog",   "Туман", "Стелющийся туман под токенами"],
      ["toxic", "Дым / смог", "Плотный дым / токсичный смог"],
      ["wind",  "Шквальный ветер", "Порывы ветра на карте"],
      ["ash",   "Пепельная буря", "Пепел и тлеющие угли"],
      ["acid",  "Кислотный дождь", "Кислотные осадки"]
    ];
    if (q && ("укрытие".startsWith(q) || "shelter".startsWith(q))) {
      out.push({
        id: "slash:wx:shelter", group: "40k Сцена", icon: "fa-solid fa-house-chimney-crack",
        title: "/погода укрытие — создать регион-укрытие",
        sub: "Вырезает погодные частицы и снимает штрафы внутри области", priority: 295,
        run: () => import("../../weather/boot.mjs").then(m => m.createOrAttachShelterRegion(sc))
      });
    } else if (q && ("штрафы".startsWith(q) || "penalties".startsWith(q))) {
      out.push({
        id: "slash:wx:pen", group: "40k Сцена", icon: "fa-solid fa-scale-unbalanced",
        title: "/погода штрафы — переключить авто-штрафы сцены",
        sub: "Вкл/выкл автоматические штрафы дождя, тумана, ветра и ночи", priority: 295,
        run: async () => {
          if (!sc) return refuse("Нет активной сцены.");
          const [{ readEnvForScene }, { isWeatherPenaltiesEnabled }, wb] = await Promise.all([
            import("../../constants/scene-nexus.mjs"),
            import("../../constants/weather-fx.mjs"),
            import("../../weather/boot.mjs")
          ]);
          const next = !isWeatherPenaltiesEnabled(readEnvForScene(sc), wb.isWorldWeatherPenaltiesEnabled());
          await wb.patchSceneWeatherEnv(sc, { penaltiesEnabled: next });
          globalThis.ui?.notifications?.info?.(`Авто-штрафы погоды на сцене: ${next ? "ВКЛ" : "ВЫКЛ"}.`);
        }
      });
    } else if (q && ("выкл".startsWith(q) || "off".startsWith(q))) {
      out.push({
        id: "slash:wx:off", group: "40k Сцена", icon: "fa-solid fa-ban",
        title: "/погода выкл — скрыть частицы погоды",
        sub: "Отключить визуальные частицы погоды на текущей сцене", priority: 295,
        run: () => sc ? import("../../weather/boot.mjs").then(m => m.patchSceneWeatherEnv(sc, { fx: { enabled: false } })) : refuse("Нет активной сцены.")
      });
    } else if (rest.includes("+") && rest.trim().length > 1) {
      // Комбинация условий: /погода +туман (добавить к текущей) или /погода дождь + ветер
      const addOnly = rest.trim().startsWith("+");
      const rawTokens = rest.split("+").map(s => normName(s)).filter(Boolean);
      const matched = [];
      for (const tok of rawTokens) {
        const hit = wxEntries.find(([k, lbl]) => k === tok || normName(lbl).includes(tok) || k.includes(tok));
        if (hit && !matched.some(m => m[0] === hit[0])) matched.push(hit);
      }
      if (matched.length) {
        const keys = matched.map(m => m[0]);
        const labels = matched.map(m => m[1]).join(" + ");
        out.push({
          id: `slash:wx:combo:${keys.join("_")}`, group: "40k Сцена", icon: "fa-solid fa-cloud-bolt",
          title: addOnly ? `/погода + ${labels}` : `/погода ${labels}`,
          sub: addOnly ? "Добавить погодное условие к текущей обстановке" : "Включить несколько погодных условий одновременно",
          priority: 296,
          run: async () => {
            if (!sc) return refuse("Нет активной сцены.");
            const [{ readEnvForScene }, { normalizeWeathers }, wb] = await Promise.all([
              import("../../constants/scene-nexus.mjs"),
              import("../../constants/environment.mjs"),
              import("../../weather/boot.mjs")
            ]);
            const baseKeys = addOnly ? (readEnvForScene(sc)?.weathers || [readEnvForScene(sc)?.weather || "clear"]) : [];
            const weathers = normalizeWeathers([...baseKeys, ...keys], keys[0]);
            return wb.patchSceneWeatherEnv(sc, { weathers, weather: weathers[0], weatherText: "", fx: { enabled: true } });
          }
        });
      }
    } else {
      for (const [k, lbl, sub] of wxEntries) {
        if (!q || normName(lbl).includes(q) || k.includes(q)) {
          out.push({
            id: `slash:wx:${k}`, group: "40k Сцена", icon: "fa-solid fa-cloud-bolt",
            title: `/погода ${lbl}`, sub, priority: 290,
            run: () => sc ? import("../../weather/boot.mjs").then(m => m.patchSceneWeatherEnv(sc, { weather: k, weathers: [k], weatherText: "", fx: { enabled: true } })) : refuse("Нет активной сцены.")
          });
        }
      }
    }
  }

  if ("импорт".startsWith(head) || "import".startsWith(head) || "статблок".startsWith(head)) {
    out.push({ id: "slash:import", group: "40k Инструмент", icon: "fa-solid fa-file-import", title: "/импорт — Импортёр статблоков DoomBC", sub: "Разобрать текст из книги правил и создать готового Актёра", priority: 296, run: () => globalThis.game?.warhammerDBC?.openStatblockImporter?.() });
  }
  if ("откат".startsWith(head) || "undo".startsWith(head)) {
    out.push({ id: "slash:undo", group: "40k Бой", icon: "fa-solid fa-rotate-left", title: "/откат — Откатить последнее боевое действие", sub: "Вернуть Раны, состояния и трату Судьбы/Бесчестия/Боли выделенному токену", priority: 296, run: () => globalThis.game?.warhammerDBC?.undoLastCombatAction?.() });
  }
  if ("взлом".startsWith(head) || "hack".startsWith(head)) {
    const players = [...(globalThis.game?.users ?? [])].filter(u => !u.isGM);
    const q = normName(rest);
    const hit = q ? players.find(u => normName(u.name).includes(q) || normName(u.character?.name || "").includes(q)) : null;
    out.push({
      id: "slash:hack", group: "40k Инструмент", icon: "fa-solid fa-key",
      title: hit ? `/взлом → ${hit.name}` : "/взлом — открыть Пульт Взломов ГМа",
      sub: "Конструктор мини-игр и персональная отправка игроку", priority: 295,
      run: () => globalThis.game?.warhammerDBC?.openHackHub?.(hit ? { targetUserId: hit.id } : undefined)
    });
  }

  // /проверка <навык> [мод]
  if ("проверка".startsWith(head) || "чек".startsWith(head) || "check".startsWith(head)) {
    const m = rest.match(/([+-]?\d+)\s*$/);
    const mod = m ? Number(m[1]) : 0;
    const skTxt = rest.replace(/([+-]?\d+)\s*$/, "").trim();
    const resolved = resolveSkillKey(skTxt) || "awareness";
    const skObj = getSkillsList().find(s => s.key === resolved) || { key: resolved, label: resolved };
    out.push({
      id: `slash:check:${resolved}`, group: "Проверка", icon: "fa-solid fa-bullhorn",
      title: `/проверка ${skObj.label} (${signedMod(mod)})`,
      sub: "Отправить живую карточку проверки отряду в чат", priority: 295,
      run: () => import("./quick-actions.mjs").then(q => q.postLiveCheckPrompt({ skillKey: resolved, mod }))
    });
  }

  // /страх 1..4
  if ("страх".startsWith(head) || "fear".startsWith(head)) {
    const r = Math.max(1, Math.min(4, Number(rest) || 1));
    out.push({
      id: `slash:fear:${r}`, group: "40k Бой", icon: "fa-solid fa-ghost",
      title: `/страх ${r}`, sub: `Запросить тест Страха ${r} у отряда в чат`, priority: 295,
      run: () => import("./quick-actions.mjs").then(q => q.postLiveCheckPrompt({ skillKey: "fear", mod: 0, fearRating: r }))
    });
  }

  // /раны ±N или /урон N
  if ("раны".startsWith(head) || "урон".startsWith(head) || "hp".startsWith(head)) {
    const num = Number(rest.replace(",", ".")) || -5;
    const delta = head.startsWith("урон") && num > 0 ? -Math.trunc(num) : Math.trunc(num);
    const cnt = globalThis.canvas?.tokens?.controlled?.length ?? 0;
    out.push({
      id: "slash:hp", group: "40k Бой", icon: "fa-solid fa-heart-pulse",
      title: `/раны ${signedMod(delta)} (токенов: ${cnt})`,
      sub: cnt ? "Изменить Раны/Магнитуду/Структуру выделенных токенов" : "Сначала выделите токены на сцене", priority: 290,
      run: async () => {
        const toks = globalThis.canvas?.tokens?.controlled ?? [];
        if (!toks.length) return refuse("Выделите токены на сцене.");
        for (const t of toks) {
          if (!t.actor) continue;
          if (delta < 0) await applyDamage(t.actor, { direct: true, amount: Math.abs(delta) });
          else await applyHealing(t.actor, delta);
        }
        globalThis.ui?.notifications?.info?.(`Раны (${signedMod(delta)}) применены: ${toks.length}.`);
      }
    });
  }

  // /статус <имя>
  if ("статус".startsWith(head) || "status".startsWith(head)) {
    const stId = resolveStatusId(rest) || "stunned";
    const cnt = globalThis.canvas?.tokens?.controlled?.length ?? 0;
    out.push({
      id: `slash:st:${stId}`, group: "40k Бой", icon: "fa-solid fa-bolt",
      title: `/статус ${stId} (токенов: ${cnt})`,
      sub: "Переключить состояние WH_STATUSES у выделенных токенов", priority: 285,
      run: async () => {
        const toks = globalThis.canvas?.tokens?.controlled ?? [];
        if (!toks.length) return refuse("Выделите токены на сцене.");
        for (const t of toks) if (t.actor) await toggleCondition(t.actor, stId, null);
        globalThis.ui?.notifications?.info?.(`Статус «${stId}» переключён (${toks.length}).`);
      }
    });
  }

  // /порча, /безумие, /усталость
  if ("порча".startsWith(head) || "безумие".startsWith(head) || "усталость".startsWith(head)) {
    const n = Number(rest) || 1;
    const isCor = "порча".startsWith(head);
    const isIns = "безумие".startsWith(head);
    const lbl = isCor ? "Порча" : (isIns ? "Безумие" : "Усталость");
    const cnt = globalThis.canvas?.tokens?.controlled?.length ?? 0;
    out.push({
      id: `slash:res:${head}`, group: "40k Ресурсы", icon: "fa-solid fa-biohazard",
      title: `/${lbl.toLowerCase()} ${signedMod(n)} (токенов: ${cnt})`,
      sub: `Начислить ${lbl} выделенным токенам`, priority: 285,
      run: async () => {
        const toks = globalThis.canvas?.tokens?.controlled ?? [];
        if (!toks.length) return refuse("Выделите токены на сцене.");
        for (const t of toks) {
          const a = t.actor;
          if (!a) continue;
          if (isCor) await a.update({ "system.corruption.value": Math.max(0, (Number(a.system?.corruption?.value) || 0) + n) });
          else if (isIns) await a.update({ "system.insanity.value": Math.max(0, (Number(a.system?.insanity?.value) || 0) + n) });
          else await a.update({ "system.fatigue.value": Math.max(0, (Number(a.system?.fatigue?.value) || 0) + n) });
        }
        globalThis.ui?.notifications?.info?.(`${lbl} ${signedMod(n)} применено (${toks.length}).`);
      }
    });
  }

  // /опыт, /фп
  if ("опыт".startsWith(head) || "xp".startsWith(head) || "фп".startsWith(head) || "pf".startsWith(head)) {
    const isPf = "фп".startsWith(head) || "pf".startsWith(head);
    const n = Number(rest) || (isPf ? 1 : 200);
    out.push({
      id: `slash:award:${isPf ? "pf" : "xp"}`, group: "Награда", icon: "fa-solid fa-award",
      title: isPf ? `/фп ${signedMod(n)}` : `/опыт ${signedMod(n)} XP`,
      sub: "Выдать награду всему отряду с карточкой в чат", priority: 285,
      run: () => grantAward(getPartyActors(), isPf ? { pf: n } : { xp: n })
    });
  }

  // /таблица <ключ>
  if ("таблица".startsWith(head) || "table".startsWith(head)) {
    const q = normName(rest);
    const hits = BUILTIN_TABLES_40K.filter(t => !q || normName(t.label).includes(q) || normName(t.key).includes(q)).slice(0, 8);
    for (const t of hits) {
      out.push({
        id: `slash:tbl:${t.key}`, group: "Таблицы 40k", icon: t.icon,
        title: `/таблица ${t.label}`, sub: "Бросить таблицу (шёпот ГМу)", priority: 280,
        run: () => rollBuiltin40kTable(t.key, { whisper: true })
      });
    }
  }

  // /таймер 60 [подпись]
  if ("таймер".startsWith(head) || "timer".startsWith(head)) {
    const m = rest.match(/^(\d+)(?:\s+(.*))?$/);
    const secs = m ? Math.max(5, Number(m[1])) : 60;
    const lbl = m?.[2]?.trim() || "Обратный отсчёт";
    out.push({
      id: "slash:timer", group: "Стол", icon: "fa-solid fa-stopwatch",
      title: `/таймер ${secs}с — ${lbl}`, sub: "Запустить синхронный таймер у всех игроков", priority: 285,
      run: () => import("./clocks-timers.mjs").then(c => c.startSyncedTimer({ seconds: secs, label: lbl }))
    });
  }

  // /часы +1
  if ("часы".startsWith(head) || "clock".startsWith(head)) {
    const store = setting("gmcProgressClocks", { clocks: [] });
    const clocks = store?.clocks ?? [];
    const dm = rest.match(/([+-]\d+)/);
    const delta = dm ? Number(dm[1]) : 1;
    const nq = normName(rest.replace(/([+-]\d+)/, ""));
    for (const c of clocks.filter(x => !nq || normName(x.name).includes(nq)).slice(0, 4)) {
      out.push({
        id: `slash:clk:${c.id}`, group: "Часы", icon: "fa-solid fa-clock",
        title: `/часы ${c.name} (${signedMod(delta)})`, sub: `${c.filled}/${c.segments}`, priority: 280,
        run: () => import("./clocks-timers.mjs").then(m => m.tickClock(c.id, delta))
      });
    }
    if (!clocks.length) {
      out.push({
        id: "slash:clk:open", group: "Часы", icon: "fa-solid fa-clock",
        title: "/часы — открыть Часы прогресса", sub: "Создать первые часы", priority: 270,
        run: () => import("./clocks-timers.mjs").then(m => m.openClocksTimers())
      });
    }
  }

  // /звук <пэд>
  if ("звук".startsWith(head) || "sound".startsWith(head)) {
    out.push({
      id: "slash:sound", group: "Звук", icon: "fa-solid fa-volume-high",
      title: rest ? `/звук ${rest}` : "/звук — открыть Звуковой пульт",
      sub: "Проиграть процедурный 40k SFX всем игрокам", priority: 280,
      run: () => import("./soundboard.mjs").then(m => rest ? m.playSoundByQuery(rest) : m.openSoundboard())
    });
  }

  // /нпс, /лут, /сцена
  if ("нпс".startsWith(head) || "нип".startsWith(head) || "npc".startsWith(head)) {
    out.push({
      id: "slash:npc", group: "1 клик", icon: "fa-solid fa-bolt",
      title: `/нпс ${rest || "быстрый боец"}`, sub: "Создать импровизированного NPC 40k", priority: 280,
      run: () => import("./quick-actions.mjs").then(m => m.openImprovNpcDialog({ faction: rest || "Еретики" }))
    });
  }
  if ("лут".startsWith(head) || "добыча".startsWith(head) || "loot".startsWith(head)) {
    out.push({
      id: "slash:loot", group: "1 клик", icon: "fa-solid fa-box-open",
      title: "/лут — открыть Стол Лута", sub: "Собрать трофеи с побеждённых токенов", priority: 280,
      run: () => import("./quick-actions.mjs").then(m => m.openTableLootDialog())
    });
  }
  if ("сцена".startsWith(head) || "scene".startsWith(head)) {
    const q = normName(rest);
    const scs = [...(globalThis.game?.scenes ?? [])].filter(s => !q || normName(s.name).includes(q)).slice(0, 5);
    for (const sc of scs) {
      out.push({
        id: `slash:sc:${sc.id}`, group: "Сцены", icon: "fa-solid fa-map",
        title: `/сцена ${sc.name}`, sub: "Перенести отряд (Нексус) и активировать сцену", priority: 280,
        run: () => transferPartyToScene(sc.id, { activate: true })
      });
    }
  }

  // /волна <имя>, /погоня, /тайник, /межсезонье, /пауза, /бой, /настройки
  if ("волна".startsWith(head) || "wave".startsWith(head)) {
    out.push({
      id: "slash:wave", group: "40k Бой", icon: "fa-solid fa-skull-crossbones",
      title: rest ? `/волна ${rest}` : "/волна — Конструктор Столкновений",
      sub: rest ? "Выпустить сохранённую волну на сцену и в бой" : "Открыть конструктор волн", priority: 290,
      run: () => import("./encounter-director.mjs").then(m => rest ? m.triggerEncounterWave(rest, { startCombat: true }) : m.openEncounterDirector())
    });
  }
  if ("погоня".startsWith(head) || "тревога".startsWith(head) || "chase".startsWith(head)) {
    out.push({
      id: "slash:chase", group: "40k Бой", icon: "fa-solid fa-person-running",
      title: "/погоня — Погоня и Скрытность / Тревога 40k", sub: "Открыть трекер погони и тревоги", priority: 285,
      run: () => import("./chase-stealth-40k.mjs").then(m => m.openChaseStealth())
    });
  }
  if ("тайник".startsWith(head) || "cache".startsWith(head)) {
    out.push({
      id: "slash:cache", group: "1 клик", icon: "fa-solid fa-box-open",
      title: "/тайник — Кузница Тайников 40k", sub: "Собрать реальный лут из 23 компендиумов в Стол Лута", priority: 285,
      run: () => import("./gm-generators-40k.mjs").then(m => m.openGmGenerators("loot"))
    });
  }
  if ("межсезонье".startsWith(head) || "перелет".startsWith(head) || "downtime".startsWith(head)) {
    out.push({
      id: "slash:downtime", group: "Пустота", icon: "fa-solid fa-hourglass-half",
      title: "/межсезонье — Межсезонье и Варп-перелёт", sub: "Провести дни стоянки/перелёта для всего отряда", priority: 285,
      run: () => import("./downtime-40k.mjs").then(m => m.openDowntime40k())
    });
  }
  if ("пауза".startsWith(head) || "pause".startsWith(head)) {
    out.push({
      id: "slash:pause", group: "Управление", icon: "fa-solid fa-pause",
      title: globalThis.game?.paused ? "/пауза — Снять паузу" : "/пауза — Поставить на паузу",
      sub: "Переключить паузу для всех игроков", priority: 290,
      run: () => globalThis.game?.togglePause?.(!globalThis.game.paused, { broadcast: true })
    });
  }
  if ("бой".startsWith(head) || "combat".startsWith(head)) {
    const active = Boolean(globalThis.game?.combat?.started);
    out.push({
      id: "slash:combat", group: "40k Бой", icon: "fa-solid fa-swords",
      title: active ? "/бой — Следующий ход" : "/бой — Начать бой на сцене",
      sub: active ? `Раунд ${globalThis.game.combat.round}` : "Добавить видимые токены и бросить инициативу", priority: 285,
      run: () => active ? globalThis.game.combat.nextTurn() : globalThis.game.warhammerDBC?.openEncounterDirector?.()
    });
  }
  if ("настройки".startsWith(head) || "settings".startsWith(head)) {
    out.push({
      id: "slash:settings", group: "Управление", icon: "fa-solid fa-sliders",
      title: "/настройки — Пульт настроек Warhammer DBC", sub: "7 тем, звук, хоумрулы и архив", priority: 280,
      run: () => globalThis.game?.warhammerDBC?.openSettings?.()
    });
  }
  if ("хроника".startsWith(head) || "recap".startsWith(head)) {
    out.push({ id: "slash:recap", group: "Подготовка", icon: "fa-solid fa-book-bookmark", title: "/хроника — Хроника сессии (Recap)", sub: "Открыть живой буфер событий и сборку сводки в Журнал", priority: 285, run: () => globalThis.game?.warhammerDBC?.openSessionRecap?.() });
  }
  if ("мастер".startsWith(head) || "wizard".startsWith(head)) {
    out.push({ id: "slash:wizard", group: "Подготовка", icon: "fa-solid fa-wand-sparkles", title: "/мастер — Мастер настройки мира", sub: "3-шаговая настройка кампании, темы, сектора и флагмана", priority: 282, run: () => globalThis.game?.warhammerDBC?.openWorldSetupWizard?.() });
  }
  if ("торговля".startsWith(head) || "биржа".startsWith(head) || "trade".startsWith(head)) {
    out.push({
      id: "slash:trade", group: "Улей", icon: "fa-solid fa-scale-balanced",
      title: rest ? `/торговля ${rest}` : "/торговля — Биржа и Обмен",
      sub: "Бартер, торг, реквизиция и локальные площадки мира", priority: 285,
      run: async () => {
        const api = globalThis.game?.warhammerDBC;
        if (!rest) return api?.openTradeExchange?.();
        const { getActiveTradeMarkets } = await import("../trade-market-editor.mjs");
        const q = normName(rest);
        const hit = getActiveTradeMarkets().find(m => normName(m.key) === q || normName(m.name).includes(q) || normName(m.short).includes(q));
        return api?.openTradeExchange?.(hit ? { marketKey: hit.key } : undefined);
      }
    });
  }
  if ("рынок".startsWith(head) || "market".startsWith(head)) {
    out.push({
      id: "slash:market", group: "Улей", icon: "fa-solid fa-store",
      title: "/рынок — Редактор торговых площадок (ГМ)",
      sub: "Создать новую локальную площадку кампании", priority: 280,
      run: () => import("../trade-market-editor.mjs").then(m => m.openMarketEditorDialog?.())
    });
  }
  if ("кодекс".startsWith(head) || "codex".startsWith(head)) {
    out.push({
      id: "slash:codex", group: "Пустота", icon: "fa-solid fa-book-skull",
      title: "/кодекс — Кодекс Ночи (Liber Noctis DarkCore v3)",
      sub: "Справочник Повелителей Ночи, правила и пути", priority: 278,
      run: () => import("../../nightlords/guide.mjs").then(m => m.openNightGuide?.())
    });
  }
  if ("банда".startsWith(head) || "warband".startsWith(head)) {
    out.push({
      id: "slash:warband", group: "Пустота", icon: "fa-solid fa-crow",
      title: "/банда — Генератор банды Повелителей Ночи",
      sub: "Случайная банда VIII Легиона, корабль и причуда в чат", priority: 278,
      run: () => import("../../nightlords/guide.mjs").then(m => m.rollWarband?.())
    });
  }
  const LANG_SHORTCUTS = new Set(["eldar", "drukhari", "necron", "binary", "chaos", "ork", "tau", "lowgothic", "highgothic", "aeldari", "darktongue", "technalingua"]);
  if ("язык".startsWith(head) || "lang".startsWith(head) || LANG_SHORTCUTS.has(head)) {
    const rawCmd = txt;
    out.push({
      id: "slash:lang", group: "Чат", icon: "fa-solid fa-language",
      title: rest ? `${parts[0]} ${rest}` : "/язык eldar Текст — руническое сообщение в чат",
      sub: "Отправить зашифрованное руническое сообщение (/язык, /eldar, /drukhari, /necron, /binary, /chaos, /ork, /tau)", priority: 286,
      run: async () => {
        const [{ parseLanguageCommand }, { createLanguageChatMessage }] = await Promise.all([
          import("../../chat/languages-engine.mjs"),
          import("../../chat/languages-ui.mjs")
        ]);
        const parsed = parseLanguageCommand(rawCmd);
        if (!parsed || !parsed.text?.trim()) {
          return refuse("Укажите язык и текст, например: /язык eldar Приветствие или /eldar Приветствие.");
        }
        return createLanguageChatMessage({ text: parsed.text, langId: parsed.langId });
      }
    });
  }
  if ("вбой".startsWith(head) || "stage".startsWith(head)) {
    const cnt = globalThis.canvas?.tokens?.controlled?.length ?? 0;
    out.push({
      id: "slash:stage", group: "40k Бой", icon: "fa-solid fa-user-plus",
      title: `/вбой — добавить в бой без броска инициативы (токенов: ${cnt})`,
      sub: "Поместить выделенные токены в Трекер боя для ручной инициативы", priority: 285,
      run: () => import("../../combat/initiative.mjs").then(m => m.addSelectedTokensToCombat({ rollInitiative: false }))
    });
  }

  return out;
}
