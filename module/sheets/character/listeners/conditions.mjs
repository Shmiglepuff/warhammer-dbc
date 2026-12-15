// module/sheets/character/listeners/conditions.mjs — слушатели листа персонажа (рефакторинг 2026-10-26)
// Вызывается из activateListeners / _bindTabListeners как:
//   • bindConditionsUI.call(sheet, html) — только чтение / UI (до проверки isEditable, для всех вкладок);
//   • bindConditions.call(sheet, html)   — мутирующие обработчики (после проверки isEditable).
import { _performDodge, _performParry } from "../../../combat/defense.mjs";
import { CONDITIONS_DEF } from "../../sheet-helpers.mjs";
import { paras } from "../../helpers/abilities.mjs";
import { esc } from "../../../helpers/html.mjs";
import { applyChatMode, chatMode } from "../../../helpers/utils.mjs";

/**
 * Немутирующие UI-слушатели (доступны наблюдателям и при ленивой достройке вкладок).
 * Дедупликация по `dataset.whBound` гарантирует отсутствие дублей при повторном вызове.
 */
export function bindConditionsUI(html) {
  const rootEl = html?.[0] ?? html;
  if (!rootEl || typeof rootEl.querySelector !== "function") return;
  const qMatch = (el, sel) => (el?.matches?.(sel) ? el : el?.querySelector?.(sel)) ?? null;

  // Сворачиваемые панели: клик по заголовку (не по кнопкам/полям в нём) — свернуть.
  // Состояние на клиенте: ключ «вкладка:заголовок».
  {
    let folded;
    try { folded = new Set(JSON.parse(localStorage.getItem("wh-cog-fold") || "[]")); } catch (e) { folded = new Set(); }
    const save = () => { try { localStorage.setItem("wh-cog-fold", JSON.stringify([...folded])); } catch (e) { /* приватный режим */ } };
    const panelTitles = rootEl.matches?.(".tab")
      ? rootEl.querySelectorAll(".panel-title")
      : rootEl.querySelectorAll(".sheet-body .tab .panel-title");
    panelTitles.forEach(title => {
      if (title.dataset.whBound) return;
      const panel = title.parentElement;
      if (!panel || panel.children.length < 2 || panel.classList.contains("tab")) return;
      title.dataset.whBound = "1";
      const tab = title.closest(".tab[data-tab]")?.dataset.tab || "";
      const text = [...title.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join(" ").replace(/\s+/g, " ").trim()
        || title.textContent.replace(/\s+/g, " ").trim().slice(0, 40);
      const key = `${tab}:${text}`;
      title.classList.add("cg-foldable");
      if (!title.querySelector(":scope > .cg-fold-caret")) {
        const caret = document.createElement("i");
        caret.className = "cg-fold-caret fa-solid fa-chevron-down";
        title.appendChild(caret);
      }
      panel.classList.toggle("cg-fold", folded.has(key));
      title.addEventListener("click", ev => {
        if (ev.target.closest("button, input, select, a, label, textarea")) return;
        const on = !panel.classList.contains("cg-fold");
        panel.classList.toggle("cg-fold", on);
        on ? folded.add(key) : folded.delete(key);
        save();
      });
    });
  }

  // Способности: кодекс — список слева (группы, фильтры), досье выбранного справа.
  {
    const root = qMatch(rootEl, ".abx2");
    if (root && !root.dataset.whBound) {
      root.dataset.whBound = "1";
      this._abilQuery ??= "";
      this._abilTier ??= "";
      this._abilKind ??= "all";
      this._abilAuto ??= false;
      this._abilSel ??= "";
      try { this._abilMode ??= localStorage.getItem("wh-abx-mode") || "tier"; } catch (e) { this._abilMode ??= "tier"; }
      let fold;
      try { fold = new Set(JSON.parse(localStorage.getItem("wh-abx-fold") || "[]")); } catch (e) { fold = new Set(); }
      const saveFold = () => { try { localStorage.setItem("wh-abx-fold", JSON.stringify([...fold])); } catch (e) { /* приватный режим */ } };
      const list = root.querySelector(".abx-list");
      const rows = [...root.querySelectorAll(".abx-row[data-item-id]")];
      const docs = new Map([...root.querySelectorAll(".abx-doc")].map(d => [d.dataset.doc, d]));
      const q = root.querySelector(".abx-q");
      const visible = () => rows.filter(r => !r.classList.contains("abx-hidden") && !r.closest(".abx-group.is-folded, .abx-group.abx-hidden, .abx-mode[hidden]"));

      const select = (id, { scroll = false } = {}) => {
        if (id && !docs.has(id)) id = "";
        this._abilSel = id;
        for (const r of rows) r.classList.toggle("on", r.dataset.itemId === id);
        for (const [k, d] of docs) d.hidden = k !== id;
        if (scroll && id) visible().find(r => r.dataset.itemId === id)?.scrollIntoView({ block: "nearest" });
      };
      const apply = () => {
        const needle = this._abilQuery.trim().toLocaleLowerCase("ru").replace(/ё/g, "е");
        const words = needle.split(/\s+/).filter(Boolean);
        for (const r of rows) {
          const kind = r.dataset.kind;
          const hay = (r.dataset.search || "").replace(/ё/g, "е");
          const ok = (!words.length || words.every(w => hay.includes(w)))
            && (this._abilKind === "all" || kind === this._abilKind)
            && (!this._abilTier || kind === "trait" || r.dataset.tier === this._abilTier)
            && (!this._abilAuto || r.dataset.auto === "1");
          r.classList.toggle("abx-hidden", !ok);
        }
        root.querySelectorAll(".abx-group").forEach(g => {
          const shownCnt = g.querySelectorAll(".abx-row:not(.abx-hidden)").length;
          const totalCnt = g.querySelectorAll(".abx-row").length;
          g.classList.toggle("abx-hidden", shownCnt === 0);
          // Поиск разворачивает свёрнутые группы — иначе находка не видна.
          g.classList.toggle("is-folded", !words.length && fold.has(g.dataset.group));
          const cntEl = g.querySelector(".abx-group-c");
          if (cntEl) cntEl.textContent = String((words.length || this._abilKind !== "all" || this._abilTier || this._abilAuto) ? shownCnt : totalCnt);
        });
        root.querySelectorAll(".abx-kind").forEach(b => b.classList.toggle("active", b.dataset.kind === this._abilKind));
        root.querySelectorAll(".abx-tier").forEach(b => b.classList.toggle("active", b.dataset.tier === this._abilTier));
        root.querySelector(".abx-autof")?.classList.toggle("active", this._abilAuto);
        root.querySelectorAll(".abx-mode").forEach(m => { m.hidden = m.dataset.mode !== this._abilMode; });
        const gl = root.querySelector(".abx-grp-l"); if (gl) gl.textContent = this._abilMode === "tier" ? "по уровню" : "по типу";
        root.querySelector(".abx-none")?.classList.toggle("abx-hidden", visible().length > 0 || rows.length === 0);
      };

      if (q) {
        q.value = this._abilQuery;
        q.addEventListener("input", () => { this._abilQuery = q.value; apply(); });
        q.addEventListener("keydown", ev => {
          if (ev.key === "Enter") ev.preventDefault();
          if (ev.key === "ArrowDown") { ev.preventDefault(); const v = visible(); if (v[0]) { select(v[0].dataset.itemId, { scroll: true }); list?.focus(); } }
        });
        q.addEventListener("change", ev => ev.stopPropagation());
      }
      root.querySelectorAll(".abx-kind").forEach(b => b.addEventListener("click", ev => { ev.preventDefault(); this._abilKind = b.dataset.kind; apply(); }));
      root.querySelectorAll(".abx-tier").forEach(b => b.addEventListener("click", ev => {
        ev.preventDefault(); this._abilTier = this._abilTier === b.dataset.tier ? "" : b.dataset.tier; apply();
      }));
      root.querySelector(".abx-autof")?.addEventListener("click", ev => { ev.preventDefault(); this._abilAuto = !this._abilAuto; apply(); });
      root.querySelector(".abx-grp")?.addEventListener("click", ev => {
        ev.preventDefault(); this._abilMode = this._abilMode === "tier" ? "type" : "tier";
        try { localStorage.setItem("wh-abx-mode", this._abilMode); } catch (e) { /* приватный режим */ }
        apply(); select(this._abilSel, { scroll: true });
      });
      root.querySelectorAll(".abx-goto").forEach(a => a.addEventListener("click", ev => { ev.preventDefault(); select(a.dataset.goto, { scroll: true }); }));
      root.querySelectorAll(".abx-group-h").forEach(h => h.addEventListener("click", ev => {
        ev.preventDefault();
        const key = h.closest(".abx-group").dataset.group;
        fold.has(key) ? fold.delete(key) : fold.add(key); saveFold(); apply();
      }));
      for (const r of rows) {
        r.addEventListener("click", () => select(r.dataset.itemId));
        r.addEventListener("dblclick", () => this.actor.items.get(r.dataset.itemId)?.sheet.render(true));
      }
      list?.addEventListener("keydown", ev => {
        if (!["ArrowDown", "ArrowUp", "Enter"].includes(ev.key)) return;
        ev.preventDefault();
        const v = visible(), i = v.findIndex(r => r.dataset.itemId === this._abilSel);
        if (ev.key === "Enter") return this._abilSel && this.actor.items.get(this._abilSel)?.sheet.render(true);
        const next = v[Math.max(0, Math.min(v.length - 1, i + (ev.key === "ArrowDown" ? 1 : -1)))] || v[0];
        if (next) select(next.dataset.itemId, { scroll: true });
      });
      root.querySelectorAll(".abx-open").forEach(b => b.addEventListener("click", ev => {
        ev.preventDefault(); this.actor.items.get(b.dataset.id)?.sheet.render(true);
      }));
      root.querySelectorAll(".abx-chat").forEach(b => b.addEventListener("click", ev => {
        ev.preventDefault();
        const it = this.actor.items.get(b.dataset.id); if (!it) return;
        const body = paras(it.system?.benefit || it.system?.description || "");
        ChatMessage.create(applyChatMode({ speaker: ChatMessage.getSpeaker({ actor: this.actor }),
          content: `<div class="wh-roll-result abx-chatcard"><div class="roll-header"><i class="fa-solid ${it.type === "trait" ? "fa-dna" : "fa-star"}"></i> ${esc(it.name)}</div><div class="abx-chat-body">${body}</div></div>` }, chatMode()));
      }));
      apply();
      select(this._abilSel);
    }
  }

  // Пси/Тех/Нав: силы по секциям дисциплин — фильтр, сворачивание секций,
  // раскрытие описания строки. Редактирование — по ПКМ (меню .item-row).
  {
    let folded;
    try { folded = new Set(JSON.parse(localStorage.getItem("wh-cog-powfold") || "[]")); } catch (e) { folded = new Set(); }
    const saveFold = () => { try { localStorage.setItem("wh-cog-powfold", JSON.stringify([...folded])); } catch (e) { /* приватный режим */ } };
    for (const [grid, stateKey] of [[".pcx", "_psyDisc"], [".tcx", "_techDisc"], [".nav-tab", "_navDisc"]]) {
      const root = qMatch(rootEl, grid);
      if (!root || root.dataset.whBound) continue;
      root.dataset.whBound = "1";
      this._cardOpen ??= new Set();
      this[stateKey] ??= "all";
      const secs = [...root.querySelectorAll(".pgx-sec[data-disc]")];
      const apply = () => {
        const f = this[stateKey];
        for (const sec of secs) {
          sec.classList.toggle("abx-hidden", f !== "all" && sec.dataset.disc !== f);
          const fk = sec.querySelector("[data-fold]")?.dataset.fold;
          sec.classList.toggle("is-folded", !!fk && folded.has(fk) && f === "all");
        }
        root.querySelectorAll("article[data-item-id]").forEach(r => r.classList.toggle("is-open", this._cardOpen.has(r.dataset.itemId)));
        root.querySelectorAll("[data-disc-f]").forEach(b => b.classList.toggle("active", b.dataset.discF === f));
      };
      root.querySelectorAll("[data-disc-f]").forEach(b => b.addEventListener("click", ev => {
        ev.preventDefault(); this[stateKey] = b.dataset.discF; apply();
      }));
      root.querySelectorAll(".pgx-sec-h[data-fold]").forEach(h => h.addEventListener("click", () => {
        const k = h.dataset.fold;
        if (folded.has(k)) folded.delete(k); else folded.add(k);
        saveFold(); apply();
      }));
      root.querySelectorAll("article[data-item-id]").forEach(r => r.addEventListener("click", ev => {
        if (ev.target.closest("button, a, input, label, select")) return;
        const id = r.dataset.itemId;
        if (this._cardOpen.has(id)) this._cardOpen.delete(id); else this._cardOpen.add(id);
        r.classList.toggle("is-open", this._cardOpen.has(id));
      }));
      apply();
    }
  }

  // Показатели: фильтр «только обученные» + мгновенный поиск навыков (без перерисовки листа).
  {
    const panel = qMatch(rootEl, ".stx-skills");
    if (panel && !panel.dataset.whBound) {
      panel.dataset.whBound = "1";
      const btn = panel.querySelector(".stx-trained-toggle");
      const qInp = panel.querySelector(".stx-skill-q");
      let on = false;
      try { on = localStorage.getItem("wh-cog-skill-trained") === "1"; } catch (e) { /* приватный режим */ }
      if (qInp && this._skillSearch) qInp.value = this._skillSearch;
      const applySkills = () => {
        panel.classList.toggle("only-trained", on);
        btn?.classList.toggle("active", on);
        const q = (qInp?.value || "").trim().toLowerCase();
        this._skillSearch = qInp?.value || "";
        const rows = [...panel.querySelectorAll(".skill-row[data-rank]")];
        for (const r of rows) {
          if (!q) { r.classList.remove("wh-search-hide"); continue; }
          const hay = (r.textContent || "").toLowerCase();
          r.classList.toggle("wh-search-hide", !hay.includes(q));
        }
        // Скрываем заголовки групп во всех колонках, если все их строки отфильтрованы (поиском или «только изученные»)
        for (const col of panel.querySelectorAll(".skills-column")) {
          let curHead = null, anyVis = false;
          const flush = () => { if (curHead) curHead.classList.toggle("wh-search-hide", (Boolean(q) || on) && !anyVis); };
          for (const ch of col.children) {
            if (ch.classList.contains("skill-group-header")) { flush(); curHead = ch; anyVis = false; }
            else if (ch.classList.contains("skill-row") && !ch.classList.contains("wh-search-hide") && !(on && ch.dataset.rank === "0")) anyVis = true;
          }
          flush();
        }
      };
      applySkills();
      btn?.addEventListener("click", ev => {
        ev.preventDefault(); ev.stopPropagation(); on = !on; applySkills();
        try { localStorage.setItem("wh-cog-skill-trained", on ? "1" : "0"); } catch (e) { /* приватный режим */ }
      });
      qInp?.addEventListener("input", applySkills);
      qInp?.addEventListener("change", ev => ev.stopPropagation());
      qInp?.addEventListener("keydown", ev => {
        if (ev.key === "Escape" && qInp.value) { ev.stopPropagation(); qInp.value = ""; applySkills(); }
      });
    }
  }

  // Снаряжение: фильтр категорий + мгновенный поиск + фильтр «Экип.» (без перерисовки листа).
  {
    const gtab = qMatch(rootEl, ".tab.gear-cog");
    const cats = gtab ? [...gtab.querySelectorAll(":scope > section.gear-cat")] : [];
    if (gtab && cats.length && !gtab.dataset.whBound) {
      gtab.dataset.whBound = "1";
      let nav = gtab.querySelector(":scope > nav.gx-filter");
      if (!nav) {
        nav = document.createElement("nav");
        nav.className = "gx-filter";
        const chip = (key, label, count) => `<button type="button" class="gx-chip cg-raw${count === "0" ? " is-empty" : ""}" data-gf="${esc(key)}">${esc(label)}${count != null ? `<b>${esc(count)}</b>` : ""}</button>`;
        nav.innerHTML =
          `<label class="gx-search" data-tooltip="Быстрый поиск по всему снаряжению (Esc — сброс)"><i class="fa-solid fa-magnifying-glass"></i><input type="search" class="gx-search-q" placeholder="Поиск снаряжения…" autocomplete="off"/></label>`
          + `<button type="button" class="gx-eq-toggle cg-raw" data-tooltip="Показать только экипированное / установленное снаряжение"><i class="fa-solid fa-shield-halved"></i> Экип.</button>`
          + chip("all", "Все")
          + cats.map(c => chip(c.dataset.cat,
            c.querySelector(".gear-cat-title")?.textContent.trim() || c.dataset.cat,
            c.querySelector(".gear-cat-count")?.textContent.trim())).join("");
        cats[0].before(nav);
      }
      const qInp = nav.querySelector(".gx-search-q");
      const eqBtn = nav.querySelector(".gx-eq-toggle");
      if (qInp && this._gearSearch) qInp.value = this._gearSearch;
      let onlyEq = Boolean(this._gearOnlyEq);
      // Пустые категории — свёрнуты до заголовка (кроме выбранной фильтром).
      cats.forEach(c => c.classList.toggle("gx-emptycat", (c.querySelector(".gear-cat-count")?.textContent.trim() || "0") === "0"));
      // Однократная индексация строк категории (убираем O(N²) querySelectorAll на каждом рендере и нажатии клавиши).
      const catIndex = cats.map(c => {
        const rows = [...c.querySelectorAll("tr.item-row")];
        const hostById = new Map();
        const detailsById = new Map();
        for (const hr of c.querySelectorAll("tr.gear-host-row[data-item-id]")) {
          if (hr.dataset.itemId) hostById.set(hr.dataset.itemId, hr);
        }
        for (const dr of c.querySelectorAll("tr.ability-detail-row[data-item-id]")) {
          const id = dr.dataset.itemId;
          if (!id) continue;
          let list = detailsById.get(id);
          if (!list) { list = []; detailsById.set(id, list); }
          list.push(dr);
        }
        const rowMeta = rows.map(tr => ({
          tr,
          id: tr.dataset.itemId || "",
          isModSub: tr.classList.contains("gear-modsub-row"),
          hostId: tr.dataset.hostId || "",
          eqCb: tr.querySelector("input[type='checkbox']"),
          text: (tr.textContent || "").toLowerCase()
        }));
        const freeBlocks = [...c.querySelectorAll(".gear-free-block")].map(fb => ({
          fb,
          rows: [...fb.querySelectorAll("tr.item-row")]
        }));
        return { c, cat: c.dataset.cat, rowMeta, hostById, detailsById, freeBlocks };
      });
      const chips = [...nav.querySelectorAll(".gx-chip")];
      let _hadFilter = false;
      const apply = (f = this._gearFilter || "all") => {
        if (f !== "all" && !catIndex.some(x => x.cat === f)) f = "all";
        this._gearFilter = f;
        this._gearOnlyEq = onlyEq;
        const q = (qInp?.value || "").trim().toLowerCase();
        this._gearSearch = qInp?.value || "";
        const filtering = Boolean(q || onlyEq);
        eqBtn?.classList.toggle("active", onlyEq);
        for (const entry of catIndex) {
          const { c, cat, rowMeta, hostById, detailsById, freeBlocks } = entry;
          const baseHidden = f !== "all" && cat !== f;
          let matchedRows = 0;
          if (!filtering) {
            if (_hadFilter) {
              for (const rm of rowMeta) {
                rm.tr.classList.remove("wh-search-hide");
                const drs = rm.id ? detailsById.get(rm.id) : null;
                if (drs) for (const dr of drs) dr.classList.remove("wh-search-hide");
              }
              for (const { fb } of freeBlocks) fb.classList.remove("wh-search-hide");
            }
            matchedRows = rowMeta.length;
          } else {
            const isRowEquipped = (rm) => {
              if (!rm) return false;
              if (rm.isModSub) {
                const hostTr = rm.hostId ? hostById.get(rm.hostId) : null;
                if (!hostTr) return false;
                const eqCb = hostTr.querySelector("input[type='checkbox']");
                return Boolean(eqCb?.checked || hostTr.classList.contains("item-row-equipped"));
              }
              return Boolean(rm.eqCb?.checked || rm.tr.classList.contains("item-row-equipped"));
            };
            for (const rm of rowMeta) {
              const textOk = !q || rm.text.includes(q);
              const eqOk = !onlyEq || isRowEquipped(rm);
              const show = textOk && eqOk;
              rm.tr.classList.toggle("wh-search-hide", !show);
              const drs = rm.id ? detailsById.get(rm.id) : null;
              if (drs) for (const dr of drs) dr.classList.toggle("wh-search-hide", !show);
              if (show) matchedRows++;
            }
            for (const { fb, rows: fbRows } of freeBlocks) {
              const anyFreeVis = fbRows.some(tr => !tr.classList.contains("wh-search-hide"));
              fb.classList.toggle("wh-search-hide", !anyFreeVis);
            }
          }
          const hideCat = baseHidden || (filtering && matchedRows === 0);
          c.classList.toggle("gx-hidden", hideCat);
          c.classList.toggle("gx-solo", f !== "all" && cat === f);
          if (filtering && matchedRows > 0) c.classList.remove("collapsed");
          else if (!filtering && this._gearCollapse?.[cat]) c.classList.add("collapsed");
        }
        _hadFilter = filtering;
        for (const b of chips) b.classList.toggle("active", b.dataset.gf === f);
      };
      apply(this._gearFilter || "all");
      nav.addEventListener("click", ev => {
        if (ev.target.closest(".gx-eq-toggle")) {
          ev.preventDefault(); onlyEq = !onlyEq; apply();
          return;
        }
        const b = ev.target.closest(".gx-chip"); if (!b) return;
        ev.preventDefault(); apply(b.dataset.gf);
      });
      let _gearSearchT = 0;
      qInp?.addEventListener("input", () => {
        if (_gearSearchT) clearTimeout(_gearSearchT);
        _gearSearchT = setTimeout(() => { _gearSearchT = 0; apply(); }, 60);
      });
      qInp?.addEventListener("change", ev => ev.stopPropagation());
      qInp?.addEventListener("keydown", ev => {
        if (ev.key === "Escape" && qInp.value) { ev.stopPropagation(); qInp.value = ""; apply(); }
      });
    }
  }

  // Шапка-досье: свернуть/развернуть (без перерисовки).
  {
    const collapseBtn = qMatch(rootEl, ".cg-collapse");
    if (collapseBtn && !collapseBtn.dataset.whBound) {
      collapseBtn.dataset.whBound = "1";
      collapseBtn.addEventListener("click", ev => {
        ev.preventDefault();
        const head = (this.element instanceof HTMLElement ? this.element : rootEl)?.querySelector?.(".cg-head");
        if (!head) return;
        const min = !head.classList.contains("is-min");
        head.classList.toggle("is-min", min);
        try { localStorage.setItem("wh-cog-head-min", min ? "1" : "0"); } catch (e) { /* приватный режим */ }
      });
    }
  }

  // «Бой»: подвкладки (без перерисовки, состояние помним).
  {
    const subtabs = [...rootEl.querySelectorAll(".cbx-subtab")];
    if (subtabs.length) {
      const setSub = (sub) => {
        if (!rootEl.querySelector(`.cbx-subtab[data-csub="${sub}"]`)) sub = "weapons";
        this._combatSub = sub;
        rootEl.querySelectorAll(".cbx-subtab").forEach(b => b.classList.toggle("active", b.dataset.csub === sub));
        rootEl.querySelectorAll(".cbx-pane").forEach(p => p.classList.toggle("active", p.dataset.csub === sub));
      };
      setSub(this._combatSub || "weapons");
      for (const b of subtabs) {
        if (b.dataset.whBound) continue;
        b.dataset.whBound = "1";
        b.addEventListener("click", ev => { ev.preventDefault(); setSub(ev.currentTarget.dataset.csub); });
      }
    }
  }

  // Быстрый переход на «Бой → Свита» с вкладки Способностей (Shift+Клик — отдельное окно).
  rootEl.querySelectorAll(".abx-open-minions").forEach(btn => {
    if (btn.dataset.whBound) return;
    btn.dataset.whBound = "1";
    btn.addEventListener("click", ev => {
      ev.preventDefault();
      if (ev.shiftKey) {
        import("../../../automation/apps/minion-manager.mjs").then(m => m.openMinionManager(this.actor));
        return;
      }
      this._combatSub = "minions";
      const sheetRoot = this.element instanceof HTMLElement ? this.element : rootEl.closest?.(".window-content") || rootEl;
      sheetRoot?.querySelector?.('.sheet-tabs a.item[data-tab="combat"]')?.click();
      sheetRoot?.querySelector?.('.cbx-subtab[data-csub="minions"]')?.click();
    });
  });

  // «Тело»: подвкладки медицинского журнала + подсветка/переход аугметики (без перерисовки).
  {
    const subtabs = [...rootEl.querySelectorAll(".bcx-subtab[data-bsub]")];
    const setSub = (sub) => {
      this._bodySub = sub;
      rootEl.querySelectorAll(".bcx-subtab[data-bsub]").forEach(b => b.classList.toggle("active", b.dataset.bsub === sub));
      rootEl.querySelectorAll(".bcx-pane[data-bsub]").forEach(p => p.classList.toggle("active", p.dataset.bsub === sub));
    };
    if (subtabs.length) {
      setSub(this._bodySub || "cond");
      for (const b of subtabs) {
        if (b.dataset.whBound) continue;
        b.dataset.whBound = "1";
        b.addEventListener("click", ev => { ev.preventDefault(); setSub(ev.currentTarget.dataset.bsub); });
      }
    }
    const hot = (n, on) => rootEl.querySelectorAll(`.bs-mark[data-n="${n}"], .bsx-aug-group[data-n="${n}"]`)
      .forEach(el => el.classList.toggle("is-hot", on));
    rootEl.querySelectorAll(".bsx-aug-group, .bs-mark").forEach(el => {
      if (el.dataset.whBound) return;
      el.dataset.whBound = "1";
      el.addEventListener("mouseenter", () => hot(el.dataset.n, true));
      el.addEventListener("mouseleave", () => hot(el.dataset.n, false));
      if (el.classList.contains("bs-mark")) {
        el.addEventListener("click", () => {
          setSub("aug");
          rootEl.querySelector(`.bsx-aug-group[data-n="${el.dataset.n}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
        });
      }
    });
    rootEl.querySelectorAll(".bsx-aug-item[data-item-id]").forEach(el => {
      if (el.dataset.whBound) return;
      el.dataset.whBound = "1";
      el.addEventListener("click", ev => {
        this.actor.items.get(ev.currentTarget.dataset.itemId)?.sheet.render(true);
      });
    });
  }
}

/**
 * Мутирующие слушатели состояний, жизненных потребностей, тела и реакций.
 * Вызывается строго ПОСЛЕ `if (!this.isEditable) return;`.
 */
export function bindConditions(html) {
  // Жизненные потребности: изменить стадию Голода/Жажды/Сна (0-3).
  const _setVital = async (key, val) => {
    const v = Math.max(0, Math.min(3, Math.round(Number(val) || 0)));
    await this.actor.update({ [`system.vitals.${key}`]: v });
  };
  html.find("[data-vital-adj]").on("click", ev => {
    ev.preventDefault();
    const b = ev.currentTarget;
    const key = b.dataset.vitalAdj;
    const cur = Math.round(Number(this.actor.system.vitals?.[key]) || 0);
    _setVital(key, cur + Number(b.dataset.dir));
  });
  html.find("[data-vital-reset]").on("click", ev => { ev.preventDefault(); _setVital(ev.currentTarget.dataset.vitalReset, 0); });

  // ── Одержимый: Проявить / Заключить (полудействие + тест Cor+20) ──────────
  html.find(".poss-manifest-btn").on("click", async ev => {
    ev.preventDefault();
    await this._toggleManifest();
  });

  // Констатация смерти — останавливает кардиомонитор (плоская линия).
  html.find(".bc-death-toggle").change(async ev => {
    ev.stopPropagation();
    await this.actor.setFlag("warhammer-dbc", "deceased", ev.currentTarget.checked);
  });

  // «Тело»: клик по плашке состояния — включить/снять (уровень по умолчанию 1).
  html.find(".bcx-cond-toggle").on("click", async ev => {
    ev.preventDefault();
    const key = ev.currentTarget.dataset.condition;
    const def = CONDITIONS_DEF[key];
    const on  = !this.actor.system.conditions?.[key];
    const upd = { [`system.conditions.${key}`]: on };
    if (def?.hasLevel && def.levelField) {
      const cur = Number(this.actor.system.conditions?.[def.levelField]) || 0;
      upd[`system.conditions.${def.levelField}`] = on ? Math.max(1, cur) : 0;
    }
    await this.actor.update(upd);
  });

  // «Бой»: быстрые реакции (одно попадание; модификаторы ситуации — в самих бросках).
  html.find(".cbx-dodge-btn").on("click", ev => { ev.preventDefault(); _performDodge(this.actor); });
  html.find(".cbx-parry-btn").on("click", ev => { ev.preventDefault(); _performParry(this.actor); });

  html.find(".condition-level-input").change(async ev => {
    ev.stopPropagation();
    const condition = ev.currentTarget.dataset.condition;
    const def       = CONDITIONS_DEF[condition];
    const val       = parseInt(ev.currentTarget.value) || 0;
    if (!def?.hasLevel || !def.levelField) return;
    await this.actor.update({
      [`system.conditions.${def.levelField}`]: val
    });
  });
}
