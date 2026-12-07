// module/sheets/character/elite.mjs — методы листа персонажа (рефакторинг 2026-10-26)
import { HAEM_FLESH_TRAITS, HAEM_STAGES, HAEM_TRAIT_MAP, HAEM_WARP_TRAITS, haemState, traitCost } from "../../constants/haemonculus.mjs";
import { centerPicker, Dialog, pickerPos } from "./shared.mjs";
import { eliteReqRows, eliteTalentNames } from "./elite-become.mjs";
import { packIndex } from "../../helpers/pack-cache.mjs";
import { eliteCard, eliteDossier, eliteSearchText, eliteTalents, esc, indexEliteTalents } from "./elite-view.mjs";
import { actorEliteList, calcEliteXpCost } from "../../helpers/elites.mjs";

// Элитные архетипы грузятся лениво — только при открытии пикера.
const lazyElite = () => import("../../constants/elite-archetypes.mjs");
const ELITE_TALENT_INDEX_FIELDS = ["folder", "system.specialization", "system.tier", "system.requirement", "system.benefit", "system.description", "system.aptitudes", "system.god"];
const _talentLookupCache = new WeakMap();
const _searchCache = new WeakMap();

function getSearchText(entry) {
  let s = _searchCache.get(entry);
  if (s === undefined) { s = eliteSearchText(entry); _searchCache.set(entry, s); }
  return s;
}

function getTalentLookup(entries, folders) {
  if (!entries) return null;
  let cached = _talentLookupCache.get(entries);
  if (!cached) {
    cached = indexEliteTalents(entries, folders);
    _talentLookupCache.set(entries, cached);
  }
  return cached;
}

export class EliteMixin {
  /** Какие расы из листа подходят под метку расы элитного архетипа. */
  _eliteRaceMatch(entry) {
    const r = String(entry.race || "Любая");
    const race = this.actor.system.race || "";
    const sub  = this.actor.system.subrace || "";
    const arch = String(this.actor.system.archetype || "");
    if (/люб(?:ая)?(?:\s+имперск)?/i.test(r)) {
      if (/имперск/i.test(r)) {
        return ["human", "astartes", "custodes", "ogryn", "ratling", "navigator", "squat"].includes(race) || this.actor.system.alignment === "loyalist";
      }
      return true;
    }
    const MAP = {
      "Космодесантник": ["astartes"],
      "Астартес":       ["astartes"],
      "Кустодий":       ["custodes"],
      "Огрин":          ["ogryn"],
      "Ратлинг":        ["ratling"],
      "Скват":          ["squat"],
      "Человек":        ["human"],
      // Метка «Друкхари» покрывает и субрасы — так сказано в книге.
      "Друкхари":       ["drukhari", "truebornDrukhari", "mandrake", "wrack"],
      "Друкхари Истиннорожденный": ["truebornDrukhari"],
      "Сслит":          ["sslyth"],
      "Мандрагора":     ["mandrake"],
      "Развалина":      ["wrack"],
      // «Книга Аэльдари» стр. 75: «Аэльдари» — все эльдары, кроме Иннари и Арлекинов;
      // «Эльдар» — любые эльдары.
      "Аэльдари":       ["azuriane", "eldanar", "drukhari", "truebornDrukhari", "mandrake", "wrack", "exodite"],
      "Эльдар":         ["azuriane", "eldanar", "drukhari", "truebornDrukhari", "mandrake", "wrack", "exodite", "ynnari", "harlequin"],
      "Экзодит":        ["exodite"],
      "Арлекин":        ["harlequin"]
    };
    // Метка может перечислять несколько рас через запятую, слэш или «или».
    return r.split(/[,/]|\s+или\s+/i).some(part => {
      const label = part.trim();
      if (!label) return false;
      if (/Пария/i.test(label)) return sub === "pariah";
      if (/Скват-Техножрец/i.test(label)) return (race === "squat" || sub === "squat") && /техножрец|tech-?priest|магос/i.test(arch);
      if (/Ратлинг-Адепт/i.test(label)) return (race === "ratling" || sub === "ratling") && /адепт|adept|писец/i.test(arch);
      if (/иная имперская/i.test(label)) return ["human", "astartes", "custodes", "ogryn", "ratling", "navigator", "squat"].includes(race);
      const keys = MAP[label] || MAP[Object.keys(MAP).find(k => label.startsWith(k + " ("))];
      if (!keys) return false;
      return keys.includes(race) || keys.includes(sub);
    });
  }

  /** Реестр слева и полное досье справа; Становление запускается отдельной кнопкой. */
  async _showElitePicker(sheetHtml) {
    const [{ ELITE_ARCHETYPES }, talentNames] = await Promise.all([lazyElite(), eliteTalentNames()]);
    const ownedList = actorEliteList(this.actor);
    const ownedSet = new Set(ownedList);
    const cur = ownedList[0] || this.actor.system.eliteArchetype || "";
    const ownedNames = new Set(this.actor.items.filter(i => i.type === "talent")
      .map(i => String(i.name || "").split("/")[0].trim().toLowerCase()));
    const split = s => this._splitTopLevel(s);
    const byName = (a, b) => a.entry.name.localeCompare(b.entry.name, "ru");
    const records = ELITE_ARCHETYPES.map((entry, index) => {
      const reqRows = eliteReqRows(entry, this.actor, split, { talentNames, ownedTalents: ownedNames });
      const state = !this._eliteRaceMatch(entry) ? "rest" : reqRows.some(row => row.ok === false) ? "blocked" : "ready";
      return { entry, index, reqRows, state, search: getSearchText(entry) };
    });
    const byIndex = new Map(records.map(r => [r.index, r]));
    // Порядок в реестре не меняет исходные индексы — по ним открывается досье.
    const grouped = {
      ready:   records.filter(r => r.state === "ready").sort(byName),
      blocked: records.filter(r => r.state === "blocked").sort(byName),
      rest:    records.filter(r => r.state === "rest").sort(byName)
    };
    const ordered = [...grouped.ready, ...grouped.blocked, ...grouped.rest];
    const groups = [
      ["ready", "Доступные сейчас", "Требования подтверждены"],
      ["blocked", "Требования не выполнены", "Можно изучить и обсудить с ГМ"],
      ["rest", "Архетипы других рас", "Полный реестр для справки"]
    ];
    const initial = ordered.find(r => ownedSet.has(r.entry.name)) || grouped.ready[0] || ordered[0];
    let talentLookup = null;
    let activeRecord = initial;
    let closed = false;

    const dlg = new Dialog({
      title: "Реестр элитных архетипов",
      content: `<div class="wh-elite-picker">
        <aside class="ep-registry">
          <header class="ep-registry-head"><div class="ep-kicker">RECOGITATIO // ELITE</div><h2>Реестр возвышения</h2><p>Выберите запись, чтобы открыть полное досье.</p></header>
          <div class="ep-tools"><input type="text" class="ep-search" placeholder="Название, группа или требование…" autocomplete="off"/>
            <select class="ep-scope" aria-label="Фильтр архетипов"><option value="fit">Подходящие расе</option><option value="ready">Только доступные</option><option value="all">Все архетипы</option></select></div>
          <div class="ep-result-line"><span>Показано записей</span><b class="ep-count">0</b></div>
          <div class="ep-list"></div>
          <details class="ep-custom"><summary><i class="fa-solid fa-pen-nib"></i> Свой архетип <small>по решению ГМа</small></summary><div><input id="ep-own-${this.actor.id}" type="text" class="ep-own" value="${esc(cur)}" placeholder="Название архетипа"/><button type="button" class="ep-own-set">Записать</button></div></details>
        </aside>
        <main class="ep-dossier" aria-label="Досье элитного архетипа"></main>
      </div>`,
      buttons: {},
      close: () => { closed = true; },
      render: html => {
        const listEl = html.find(".ep-list")[0];
        const dossierEl = html.find(".ep-dossier")[0];
        const countEl = html.find(".ep-count")[0];
        const searchEl = html.find(".ep-search")[0];
        const scopeEl = html.find(".ep-scope")[0];

        const markSelected = index => {
          if (!listEl) return;
          const prev = listEl.querySelector(".ep-item.selected");
          if (prev) { prev.classList.remove("selected"); prev.setAttribute("aria-pressed", "false"); }
          const next = listEl.querySelector(`.ep-item[data-index="${index}"]`);
          if (next) { next.classList.add("selected"); next.setAttribute("aria-pressed", "true"); }
        };

        const show = record => {
          if (!record || !dossierEl) return;
          activeRecord = record;
          markSelected(record.index);
          const talents = eliteTalents(record.entry, talentLookup || [], ownedNames);
          dossierEl.innerHTML = eliteDossier(
            { ...record, current: ownedSet.has(record.entry.name) },
            talents,
            this.actor,
            { talentNames, ownedTalents: ownedNames, actorElites: ownedList.map(n => n.toLowerCase()) }
          );
        };

        // Рендерим в DOM только отфильтрованные карточки (по умолчанию ~25–45 вместо 152) —
        // мгновенное открытие окна и ноль лишних картинок/обработчиков.
        const renderList = () => {
          if (!listEl) return;
          const q = String(searchEl?.value || "").trim().toLowerCase();
          const scope = scopeEl?.value || "fit";
          let visible = 0;
          const chunks = [];
          for (const [state, title, hint] of groups) {
            if (scope === "ready" && state !== "ready") continue;
            if (scope === "fit" && state === "rest") continue;
            const rows = q ? grouped[state].filter(r => r.search.includes(q)) : grouped[state];
            if (!rows.length) continue;
            visible += rows.length;
            chunks.push(`<section class="ep-group" data-state="${state}"><header><b>${title}</b><span>${rows.length}</span><small>${hint}</small></header><div class="ep-group-items">${rows.map(r => eliteCard(r, ownedSet)).join("")}</div></section>`);
          }
          chunks.push(`<div class="ep-filter-empty"${visible ? " hidden" : ""}>По этому запросу ничего не найдено.</div>`);
          listEl.innerHTML = chunks.join("");
          if (countEl) countEl.textContent = String(visible);
          if (activeRecord) markSelected(activeRecord.index);
        };

        let searchTimer = 0;
        const scheduleFilter = () => {
          clearTimeout(searchTimer);
          searchTimer = setTimeout(renderList, 50);
        };

        // Один делегированный обработчик клика вместо 152 отдельных слушателей.
        html.find(".ep-list").on("click", ".ep-item", ev => {
          const rec = byIndex.get(Number(ev.currentTarget.dataset.index));
          if (rec) show(rec);
        });
        html.find(".ep-dossier").on("click", ".ep-become", ev => {
          const record = byIndex.get(Number(ev.currentTarget.dataset.index));
          if (!record) return;
          dlg.close();
          this._becomeElite(record.entry);
        });
        html.find(".ep-own-set").click(async () => {
          const name = String(html.find(".ep-own").val() || "").trim();
          const entry = ELITE_ARCHETYPES.find(e => e.name === name);
          const xp = entry ? calcEliteXpCost(entry, this.actor, { slotIndex: 0 }) : 0;
          const list = name ? [{ name, xp, order: 0 }] : [];
          await this.actor.update({ "system.eliteArchetypes": list, "system.eliteArchetype": name, "system.experience.spentElite": xp });
          dlg.close();
        });
        html.find(".ep-own").on("keydown", ev => {
          if (ev.key === "Enter") { ev.preventDefault(); html.find(".ep-own-set").trigger("click"); }
        });
        html.find(".ep-search").on("input", scheduleFilter).on("keydown", ev => {
          if (ev.key === "Enter") { ev.preventDefault(); ev.stopPropagation(); clearTimeout(searchTimer); renderList(); }
        });
        html.find(".ep-scope").on("change", renderList);

        renderList();
        show(initial);
        centerPicker(html);

        // Доп. таланты компендиума (папки Аэльдари и т.п.) подгружаем лёгким индексом в фоне,
        // не блокируя открытие окна; при наличии новых записей тихо обновляем открытое досье.
        const pack = globalThis.game?.packs?.get?.("warhammer-dbc.talents");
        if (pack) {
          packIndex("warhammer-dbc.talents", ELITE_TALENT_INDEX_FIELDS)
            .then(entries => {
              if (closed || !dossierEl?.isConnected) return;
              const prevCount = activeRecord ? eliteTalents(activeRecord.entry, [], ownedNames).length : 0;
              talentLookup = getTalentLookup(entries, pack.folders);
              if (activeRecord) {
                const nextTalents = eliteTalents(activeRecord.entry, talentLookup, ownedNames);
                if (nextTalents.length > prevCount) {
                  dossierEl.innerHTML = eliteDossier({ ...activeRecord, current: ownedSet.has(activeRecord.entry.name) }, nextTalents);
                }
              }
            })
            .catch(() => {});
        }
      }
    }, { classes: ["dialog", "warhammer-dbc", "wh-holo", "wh-elite-picker-dialog"], ...pickerPos(1180, 790), resizable: true });
    dlg.render(true);
  }


  /** Сводка Гемункула для вкладки: лестница ступеней, бюджеты, таблицы. */
  _haemContext() {
    const st = haemState(this.actor);
    const h  = this.actor.system.haemonculus || {};

    const ladder = HAEM_STAGES.map(s => ({
      stage: s.stage, name: s.name, gain: s.gain, cost: s.stage ? s.cost : 0, inf: s.inf,
      req: s.req, sample: s.sample, benefits: s.benefits,
      open: s.stage <= st.stage, isCurrent: s.stage === st.stage
    }));

    const budgets = st.split
      ? [pool("Идеал Плоти", st.pools.flesh), pool("Идеал Варпа", st.pools.warp)]
      : [pool("Общий пул", st.pools.shared)];
    function pool(label, p) {
      const cap = p.cap || 0;
      return { label, cap, spent: p.spent, over: p.spent > cap,
               pct: cap ? Math.min(100, Math.round(p.spent / cap * 100)) : 0 };
    }

    // Строка таблицы: определение трейта + текущее состояние покупки.
    const rows = (defs, kind) => defs.map(d => {
      const taken = (h[kind] || []).find(e => e.key === d.key);
      const ranks = taken ? Math.max(1, Number(taken.ranks) || 1) : 0;
      return { key: d.key, name: d.name, take: d.take, up: d.up, note: d.note,
               noCor: kind === "warp" && d.cor === false,
               taken: !!taken, ranks, cost: taken ? traitCost(d, ranks) : 0 };
    });

    return {
      ...st, current: HAEM_STAGES[st.stage], ladder, budgets,
      anyTable: st.fleshOpen || st.warpOpen,
      tables: [
        { kind: "flesh", title: "ИДЕАЛ ПЛОТИ", open: st.fleshOpen, needStage: 1,
          rows: rows(HAEM_FLESH_TRAITS, "flesh") },
        { kind: "warp",  title: "ИДЕАЛ ВАРПА", open: st.warpOpen,  needStage: 4,
          corNote: true, cor: st.warpCor, rows: rows(HAEM_WARP_TRAITS, "warp") }
      ]
    };
  }

  /** Взойти на следующую ступень / откатить текущую. */
  async _haemStep(delta) {
    const cur  = Number(this.actor.system.haemonculus?.stage) || 0;
    const next = Math.max(0, Math.min(5, cur + delta));
    if (next === cur) return;
    if (delta > 0) {
      const s = HAEM_STAGES[next];
      const ok = await Dialog.confirm({
        title: `Стадия ${next} — ${s.name}`,
        content: `<p><b>Стоимость:</b> ${s.cost} xp${s.inf ? `, требуется Inf ${s.inf}` : ""}.</p>`
               + `<p><b>Требования:</b> ${s.req}</p>`
               + (s.sample ? `<p><b>Образец:</b> ${s.sample}</p>` : "")
               + `<p>Опыт списывается вручную во вкладке РАЗВИТИЕ — ступени идут отдельной веткой.</p>`
      });
      if (!ok) return;
    }
    await this.actor.update({ "system.haemonculus.stage": next });
  }

  /** Взять или убрать трейт из таблицы Идеала. */
  async _haemToggleTrait(kind, key) {
    const def = HAEM_TRAIT_MAP[kind]?.[key];
    if (!def) return;
    const list = foundry.utils.duplicate(this.actor.system.haemonculus?.[kind] || []);
    const i = list.findIndex(e => e.key === key);
    if (i >= 0) list.splice(i, 1);
    else list.push({ key, ranks: 1 });
    await this.actor.update({ [`system.haemonculus.${kind}`]: list });
  }

  /** Изменить число рейтингов взятого трейта. */
  async _haemRank(kind, key, delta) {
    const def = HAEM_TRAIT_MAP[kind]?.[key];
    if (!def || def.up == null) return;
    const list = foundry.utils.duplicate(this.actor.system.haemonculus?.[kind] || []);
    const e = list.find(x => x.key === key);
    if (!e) return;
    e.ranks = Math.max(1, (Number(e.ranks) || 1) + delta);
    await this.actor.update({ [`system.haemonculus.${kind}`]: list });
  }
}
