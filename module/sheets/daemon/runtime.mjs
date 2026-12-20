// module/sheets/daemon-sheet.mjs
// Лист демона — производный от листа персонажа (та же машинерия характеристик/
// боя/способностей), но с демоническим алтарём (сигил бога, ранг, форма,
// Нестабильность, Истинное Имя, виджеты Богов), врождёнными щитами,
// управлением Состояниями и полным подбором Даров Фавора.

import { evalTest, testOpts } from "../../helpers/test.mjs";
import {
  DEMON_ALLEGIANCES,
  DEMON_RANKS,
  DEMON_FORMS,
  DEMON_WEAPON_PROPS,
  DEMON_KEY_TRAITS,
  DEMON_LOCI,
  HERALD_GIFTS,
  GREATER_GIFTS,
  favorBudget,
  veilManifestStep,
  allegianceMeta,
  formDuration
} from "../../constants/demon-mechanics.mjs";
import { dpManifest } from "../../constants/demon-prince.mjs";
import { infamyContext } from "../../apps/infamy-points.mjs";
import { _toggleDaemonSorcerousBarrier } from "../../combat/shield.mjs";
import { sceneVeilTotal } from "../../helpers/veil-state.mjs";
import { chatMode, applyChatMode } from "../../helpers/utils.mjs";
import { esc } from "../../helpers/html.mjs";
import { actorDaemonFeatures, computeWarpInstabilityResult } from "../../constants/daemon-automation.mjs";
const _loadDaemonActions = () => import("../daemon-actions.mjs");

// v13+/v14: FilePicker живёт в foundry.applications.apps (берём реализацию лениво — её могут подменить модули).
const FilePicker = class { constructor(o) { return new foundry.applications.apps.FilePicker.implementation(o); } };

// Повторяемые дары Герольда (Книга Хаоса): Смертоносность и Договор Кузницы Душ.
const REPEATABLE_GIFTS = new Set(["hg_1", "hg_11"]);
const ALL_DAEMON_GIFTS = [...HERALD_GIFTS, ...GREATER_GIFTS];
const ALL_DAEMON_GIFTS_MAP = new Map(ALL_DAEMON_GIFTS.map(g => [g.key, g]));

class DaemonRuntimeMethods {

  // Очки Бесчестия Герольдов / Высших демонов (Книга Хаоса, стр. 26: Inf.b, без Чудесного Спасения от изгнания).
  get _infamyEnabled()     { return ["herald", "greater", "prince", "lord"].includes(this.actor.system.rank); }
  get _infamyPath()        { return "system.infamyPoints"; }
  get _infamyMax()         { return Math.max(1, Number(this.actor.system.characteristics?.inf?.bonus) || 0); }
  get _infamyShowCounter() { return true; }
  get _infamyLoyal()       { return false; }
  get _infamyKey()         { return this.actor.system.allegiance || "undivided"; }
  get _showPatronPicker()  { return false; }

  _infamyMeta() {
    const a = allegianceMeta(this._infamyKey);
    return { gc: a.color, gc2: a.gc2, sigil: a.sigil };
  }

  async _buildDaemonContext(context) {
    const s = this.actor.system;

    // У демонов Inf — это Бесчестие (независимо от alignment).
    const inf = context.chars?.find(c => c.key === "inf");
    if (inf) inf.label = "Бесчестие";

    const alg = allegianceMeta(s.allegiance || "undivided");
    const isKhorne   = alg.key === "khorne";
    const isNurgle   = alg.key === "nurgle";
    const isTzeentch = alg.key === "tzeentch";
    const isSlaanesh = alg.key === "slaanesh";
    const rank = s.rank || "lesser";
    const form = s.form || "trueForm";
    const veil = sceneVeilTotal(canvas?.scene);
    const vStep = veilManifestStep(form, veil);
    const infVal  = Number(s.characteristics?.inf?.total ?? s.characteristics?.inf?.base) || 0;
    const infB    = Number(s.characteristics?.inf?.bonus) || Math.floor(infVal / 10);
    const wpVal   = Number(s.characteristics?.wp?.total ?? s.characteristics?.wp?.base) || 0;
    const wpB     = Number(s.characteristics?.wp?.bonus) || Math.floor(wpVal / 10);

    // Полоса Очков Бесчестия для Герольдов / Высших демонов (значение ограничиваем 0..Inf.b).
    if (this._infamyEnabled) {
      const ip = Math.max(0, Math.min(this._infamyMax, Number(s.infamyPoints) || 0));
      context.infamy = infamyContext(this.actor, alg.key, {
        ip,
        ipMax: this._infamyMax,
        showCounter: true,
        loyal: false
      });
      context.infamy.daemonNote = "Нельзя тратить Inf на Чудесное Спасение и Божественную Защиту от изгнания в Варп.";
    } else {
      context.infamy = null;
    }
    context.fateMenuOpen = Boolean(this._fateMenuOpen);

    // Локус Герольда (радиус ½W м).
    const lociList = DEMON_LOCI[alg.key] || DEMON_LOCI.undivided;
    const activeLocusKey = s.activeLocus || "";
    const activeLocus = lociList.find(l => l.key === activeLocusKey) || null;
    const showLocus = ["herald", "prince", "lord"].includes(rank);

    // Фавор и Дары (Герольд: Inf×150, Высший: Inf×50) с поддержкой повторяемых даров.
    const favBudget = favorBudget(rank, infVal);
    const rawGifts = Array.isArray(s.gifts) ? s.gifts : [];
    const poolGifts = rank === "greater"
      ? GREATER_GIFTS.filter(g => g.god === alg.key || g.god === "all")
      : HERALD_GIFTS.filter(g => g.god === "all" || g.god === alg.key);
    const giftMap = new Map(poolGifts.map(g => [g.key, g]));
    const countMap = new Map();
    let favorSpent = 0;
    let ownedGiftTotal = 0;
    for (const k of rawGifts) {
      const g = giftMap.get(k) || ALL_DAEMON_GIFTS_MAP.get(k);
      if (!g) continue;
      countMap.set(k, (countMap.get(k) || 0) + 1);
      favorSpent += (g.xp || 0);
      ownedGiftTotal += 1;
    }
    const ownedGiftObjs = [...countMap.entries()].map(([k, count]) => {
      const g = giftMap.get(k) || ALL_DAEMON_GIFTS_MAP.get(k);
      return {
        ...g,
        count,
        multi: count > 1,
        totalXp: (g.xp || 0) * count,
        repeatable: REPEATABLE_GIFTS.has(k)
      };
    });
    const favorLeft = favBudget - favorSpent;
    const favorOver = favBudget > 0 && favorSpent > favBudget;
    const favorPct  = favBudget > 0 ? Math.min(100, Math.round((favorSpent / favBudget) * 100)) : 0;

    // Виджеты Богов, трекеры автоматизации и телеметрия Ран.
    const bftbgStacks = Math.min(8, Math.max(0, Number(this.actor.getFlag?.("warhammer-dbc", "bftbgStacks")) || 0));
    const barrierOn = !this.actor.getFlag?.("warhammer-dbc", "sorcerousBarrierOff");
    const features = actorDaemonFeatures(this.actor);
    const possessionDuel = this.actor.getFlag?.("warhammer-dbc", "possessionDuel") || null;
    const dominion = this.actor.getFlag?.("warhammer-dbc", "dominion") || null;
    const manifestTracker = this.actor.getFlag?.("warhammer-dbc", "manifestTracker") || null;
    const wVal  = Number(s.wounds?.value ?? 0);
    const wMax  = Math.max(1, Number(s.wounds?.max ?? 1));
    const wCrit = Math.max(0, Number(s.wounds?.critical ?? 0));
    const woundsPct = Math.max(0, Math.min(100, Math.round((wVal / wMax) * 100)));
    const woundsLow = wVal <= Math.max(2, Math.floor(wMax * 0.25));

    // Прогноз Манифестации с учётом Завесы сцены.
    const man = dpManifest(form, wpB, infB, veil);
    const manifestPreview = man
      ? `${man.formula}${man.addend >= 0 ? `+${man.addend}` : man.addend} ${man.unit} (мин. ${man.min})`
      : "Долговременно (Хост)";

    context.daemon = {
      allegiance: alg.key,
      alg,
      isKhorne,
      isNurgle,
      isTzeentch,
      isSlaanesh,
      bftbgStacks,
      barrierOn,
      trueFormShield: form === "trueForm",
      canPsyker: !isKhorne, // Кхорн ненавидит колдовство
      isPsykerRaw: !!s.isPsyker,
      showPsy: !!s.isPsyker && !isKhorne,
      allegianceOptions: DEMON_ALLEGIANCES.map(a => ({ key: a.key, label: a.label, selected: a.key === alg.key })),
      rank,
      rankOptions: DEMON_RANKS.map(r => ({ key: r.key, label: r.label, selected: r.key === rank })),
      rankMeta: DEMON_RANKS.find(r => r.key === rank) || null,
      form,
      formOptions: DEMON_FORMS.map(f => ({ key: f.key, label: f.label, selected: f.key === form })),
      formDur: formDuration(form),
      formMeta: DEMON_FORMS.find(f => f.key === form) || null,
      manifestPreview,
      veil,
      veilSign: veil >= 0 ? `+${veil}` : String(veil),
      veilStep: vStep.step,
      veilBanished: vStep.banished,
      veilMustTest: vStep.mustTest,
      showLocus,
      locusRadius: Math.floor(wpVal / 2),
      activeLocusKey,
      activeLocus,
      lociOptions: lociList.map(l => ({ ...l, selected: l.key === activeLocusKey })),
      showFavor: favBudget > 0 || ownedGiftObjs.length > 0,
      favorBudget: favBudget,
      favorSpent,
      favorLeft,
      favorOver,
      favorPct,
      ownedGifts: ownedGiftObjs,
      ownedGiftTotal,
      instability: s.instabilityRating ?? 1,
      trueName: s.trueName || "",
      trueNameKnown: !!s.trueNameKnown,
      portfolio: s.portfolio || "",
      weaponProps: DEMON_WEAPON_PROPS,
      keyTraits: DEMON_KEY_TRAITS,
      customImg: !SIGIL_PATHS.has(this.actor.img),
      img: this.actor.img,
      woundsVal: wVal,
      woundsMax: wMax,
      woundsCrit: wCrit,
      woundsPct,
      woundsLow,
      woundsDash: (213.6 * Math.max(0, Math.min(1, wVal / wMax))).toFixed(1),
      syllables: String(s.trueName || "").split(/[\s\-·']+/).filter(Boolean),
      features,
      possessionDuel,
      dominion,
      manifestTracker
    };
    context.showPatronPicker = false;
    return context;
  }

  _activateDaemonListeners(html) {
    if (!this.isEditable) return;

    // Быстрый ±1 к Ранам прямо в алтаре.
    html.find(".dx-w-step").on("click", async ev => {
      ev.preventDefault();
      ev.stopPropagation();
      const dir = Number(ev.currentTarget.dataset.dir) || 0;
      const cur = Number(this.actor.system.wounds?.value ?? 0);
      const max = Math.max(1, Number(this.actor.system.wounds?.max ?? 1));
      const next = dir > 0 ? Math.min(max, cur + dir) : Math.max(0, cur + dir);
      await this.actor.update({ "system.wounds.value": next });
    });

    html.find(".daemon-instability-btn").on("click", ev => {
      ev.preventDefault();
      if (ev.shiftKey) return this._promptInstabilityMod();
      return this._rollInstability(0);
    });
    html.find(".daemon-infamy-btn").on("click", ev => {
      ev.preventDefault();
      return this._rollInfamy();
    });
    html.find(".daemon-manifest-btn").on("click", ev => {
      ev.preventDefault();
      return this._rollManifestation();
    });
    html.find(".daemon-mockery-btn").on("click", ev => {
      ev.preventDefault();
      return this._rollNurgleMockery();
    });
    html.find(".daemon-locus-chat-btn").on("click", ev => {
      ev.preventDefault();
      return this._postActiveLocusToChat();
    });
    html.find(".daemon-gift-chat").on("click", ev => {
      ev.preventDefault();
      return this._postGiftToChat(ev.currentTarget.dataset.key);
    });

    // Автоматизация механик Демона (Одержимость, Владычество, Страх/Присутствие, Фаза, Поглощение трупа, таймер Проявления).
    html.find(".daemon-possess-btn").on("click", async ev => {
      ev.preventDefault();
      const { openPossessionDialog } = await _loadDaemonActions();
      return openPossessionDialog(this.actor);
    });
    html.find(".daemon-dominion-btn").on("click", async ev => {
      ev.preventDefault();
      const { openDominionDialog } = await _loadDaemonActions();
      return openDominionDialog(this.actor);
    });
    html.find(".daemon-presence-btn").on("click", async ev => {
      ev.preventDefault();
      const { broadcastDaemonPresence } = await _loadDaemonActions();
      return broadcastDaemonPresence(this.actor);
    });
    html.find(".daemon-phase-btn").on("click", async ev => {
      ev.preventDefault();
      const { toggleDaemonPhase } = await _loadDaemonActions();
      await toggleDaemonPhase(this.actor);
      this.render(false);
    });
    html.find(".daemon-feast-btn").on("click", async ev => {
      ev.preventDefault();
      const { openVesselFeastDialog } = await _loadDaemonActions();
      return openVesselFeastDialog(this.actor);
    });
    html.find(".dx-man-step").on("click", async ev => {
      ev.preventDefault();
      ev.stopPropagation();
      const tr = this.actor.getFlag?.("warhammer-dbc", "manifestTracker");
      if (!tr) return;
      const dir = Number(ev.currentTarget.dataset.dir) || -1;
      const next = Math.max(0, (Number(tr.remaining) || 0) + dir);
      await this.actor.setFlag("warhammer-dbc", "manifestTracker", { ...tr, remaining: next });
      if (next === 0) {
        ui.notifications?.warn(`${this.actor.name}: время Проявления истекло — дестабилизация / изгнание в Варп!`);
      }
      this.render(false);
    });
    html.find(".dx-man-clear").on("click", async ev => {
      ev.preventDefault();
      ev.stopPropagation();
      await this.actor.setFlag("warhammer-dbc", "manifestTracker", null);
      this.render(false);
    });

    html.find(".daemon-bftbg-add").on("click", async ev => {
      ev.preventDefault();
      const cur = Math.min(8, Math.max(0, Number(this.actor.getFlag?.("warhammer-dbc", "bftbgStacks")) || 0));
      await this.actor.setFlag("warhammer-dbc", "bftbgStacks", Math.min(8, cur + 2));
      this.render(false);
    });
    html.find(".daemon-bftbg-reset").on("click", async ev => {
      ev.preventDefault();
      await this.actor.setFlag("warhammer-dbc", "bftbgStacks", 0);
      this.render(false);
    });
    html.find(".daemon-barrier-toggle").on("click", async ev => {
      ev.preventDefault();
      await _toggleDaemonSorcerousBarrier(this.actor);
      this.render(false);
    });

    html.find(".daemon-gifts-btn").on("click", ev => {
      ev.preventDefault();
      return this._openGiftsPicker();
    });
    html.find(".daemon-gift-del").on("click", async ev => {
      ev.preventDefault();
      const key = ev.currentTarget.dataset.key;
      const cur = Array.isArray(this.actor.system.gifts) ? [...this.actor.system.gifts] : [];
      if (ev.shiftKey) {
        await this.actor.update({ "system.gifts": cur.filter(k => k !== key) });
        return;
      }
      const idx = cur.lastIndexOf(key);
      if (idx >= 0) {
        cur.splice(idx, 1);
        await this.actor.update({ "system.gifts": cur });
      }
    });

    // Аватар: клик — выбрать своё изображение; ПКМ — вернуть сигил бога.
    html.find(".daemon-sigil").on("click", () => this._pickAvatar());
    html.find(".daemon-sigil").on("contextmenu", ev => { ev.preventDefault(); this._resetAvatar(); });
  }

  /** Современный диалог (DialogV2) выбора Даров Герольда / Высшего Демона с живым бюджетом Фавора. */
  async _openGiftsPicker() {
    const DialogV2 = foundry?.applications?.api?.DialogV2;
    if (!DialogV2?.wait) return;
    const s = this.actor.system;
    const rank = s.rank || "lesser";
    const algKey = s.allegiance || "undivided";
    const algMeta = allegianceMeta(algKey);
    const infVal = Number(s.characteristics?.inf?.total ?? s.characteristics?.inf?.base) || 0;
    const infB   = Number(s.characteristics?.inf?.bonus) || Math.floor(infVal / 10);
    const budget = favorBudget(rank, infVal);
    const pool = rank === "greater"
      ? GREATER_GIFTS.filter(g => g.god === algKey || g.god === "all")
      : HERALD_GIFTS.filter(g => g.god === "all" || g.god === algKey);

    const curCounts = new Map();
    for (const k of (Array.isArray(s.gifts) ? s.gifts : [])) {
      curCounts.set(k, (curCounts.get(k) || 0) + 1);
    }

    const commonGifts = pool.filter(g => g.god === "all");
    const godGifts    = pool.filter(g => g.god !== "all");
    const renderGiftRow = (g) => {
      const cnt = curCounts.get(g.key) || 0;
      const isRep = REPEATABLE_GIFTS.has(g.key);
      const maxRep = g.key === "hg_11" ? Math.max(1, Math.ceil(Math.max(1, infB) / 2)) : 10;
      const control = isRep
        ? `<div class="dxg-step" data-key="${esc(g.key)}" data-xp="${g.xp || 0}" data-max="${maxRep}">
             <button type="button" class="dxg-dec" aria-label="Уменьшить">−</button>
             <input type="number" class="dxg-cnt" name="gift_cnt_${esc(g.key)}" value="${cnt}" min="0" max="${maxRep}" readonly/>
             <button type="button" class="dxg-inc" aria-label="Добавить">+</button>
           </div>`
        : `<input type="checkbox" class="dxg-cb" name="gift" value="${esc(g.key)}" data-xp="${g.xp || 0}" ${cnt > 0 ? "checked" : ""}/>`;
      return `
        <div class="dxg-row ${cnt > 0 ? "is-picked" : ""}" data-search="${esc(`${g.name} ${g.desc}`).toLowerCase()}">
          <div class="dxg-ctl">${control}</div>
          <div class="dxg-body">
            <div class="dxg-head"><b>${esc(g.name)}</b><span class="dxg-cost">${esc(g.cost)}${isRep ? ` · до ×${maxRep}` : ""}</span></div>
            <div class="dxg-desc">${esc(g.desc)}</div>
          </div>
        </div>`;
    };

    const sections = [];
    if (godGifts.length) {
      sections.push(`<div class="dxg-group"><div class="dxg-group-h">Дары Бога (${esc(algMeta.label)})</div>${godGifts.map(renderGiftRow).join("")}</div>`);
    }
    if (commonGifts.length) {
      sections.push(`<div class="dxg-group"><div class="dxg-group-h">Общие Дары</div>${commonGifts.map(renderGiftRow).join("")}</div>`);
    }

    const content = `
      <div class="dxg-wrap" data-budget="${budget}">
        <div class="dxg-top">
          <input type="search" class="dxg-search" placeholder="Поиск Дара по названию или эффекту…" autocomplete="off"/>
          <div class="dxg-budget">
            <span class="dxg-b-txt">Потрачено: <b class="dxg-spent">0</b> / <b>${budget}</b> XP · Осталось: <b class="dxg-left">${budget}</b></span>
            <div class="dxg-b-bar"><i class="dxg-b-fill" style="width:0%;"></i></div>
          </div>
        </div>
        <div class="dxg-list">${sections.join("") || '<div class="dxg-empty">Нет доступных даров для текущего ранга и покровителя.</div>'}</div>
      </div>`;

    const collectPicked = (root) => {
      const picked = [];
      root?.querySelectorAll?.(".dxg-cb:checked").forEach(cb => picked.push(cb.value));
      root?.querySelectorAll?.(".dxg-step").forEach(st => {
        const key = st.dataset.key;
        const n = Math.max(0, parseInt(st.querySelector(".dxg-cnt")?.value || "0", 10) || 0);
        for (let i = 0; i < n; i++) picked.push(key);
      });
      return picked;
    };

    const updateTotals = (root) => {
      let spent = 0;
      root?.querySelectorAll?.(".dxg-cb").forEach(cb => {
        cb.closest(".dxg-row")?.classList.toggle("is-picked", cb.checked);
        if (cb.checked) spent += Number(cb.dataset.xp) || 0;
      });
      root?.querySelectorAll?.(".dxg-step").forEach(st => {
        const n = Math.max(0, parseInt(st.querySelector(".dxg-cnt")?.value || "0", 10) || 0);
        st.closest(".dxg-row")?.classList.toggle("is-picked", n > 0);
        spent += n * (Number(st.dataset.xp) || 0);
      });
      const left = budget - spent;
      const spentEl = root?.querySelector?.(".dxg-spent");
      const leftEl  = root?.querySelector?.(".dxg-left");
      const fillEl  = root?.querySelector?.(".dxg-b-fill");
      const boxEl   = root?.querySelector?.(".dxg-budget");
      if (spentEl) spentEl.textContent = String(spent);
      if (leftEl)  leftEl.textContent  = String(left);
      if (fillEl)  fillEl.style.width  = `${budget > 0 ? Math.min(100, Math.round((spent / budget) * 100)) : 0}%`;
      if (boxEl)   boxEl.classList.toggle("is-over", budget > 0 && spent > budget);
    };

    const result = await DialogV2.wait({
      window: { title: `Дары Фавора — ${this.actor.name}` },
      classes: ["warhammer-dbc", "wh-holo", "dx-gifts-dlg"],
      position: { width: 620 },
      content,
      rejectClose: false,
      render: (_ev, dlg) => {
        const root = dlg?.element ?? dlg;
        if (!root?.querySelector) return;
        updateTotals(root);
        root.querySelectorAll(".dxg-cb").forEach(cb => cb.addEventListener("change", () => updateTotals(root)));
        root.querySelectorAll(".dxg-step").forEach(st => {
          const inp = st.querySelector(".dxg-cnt");
          const max = Number(st.dataset.max) || 10;
          st.querySelector(".dxg-dec")?.addEventListener("click", () => {
            inp.value = String(Math.max(0, (parseInt(inp.value, 10) || 0) - 1));
            updateTotals(root);
          });
          st.querySelector(".dxg-inc")?.addEventListener("click", () => {
            inp.value = String(Math.min(max, (parseInt(inp.value, 10) || 0) + 1));
            updateTotals(root);
          });
        });
        const q = root.querySelector(".dxg-search");
        q?.addEventListener("input", () => {
          const needle = q.value.trim().toLowerCase();
          root.querySelectorAll(".dxg-row").forEach(r => {
            r.hidden = Boolean(needle && !(r.dataset.search || "").includes(needle));
          });
          root.querySelectorAll(".dxg-group").forEach(g => {
            const anyVis = [...g.querySelectorAll(".dxg-row")].some(r => !r.hidden);
            g.hidden = !anyVis;
          });
        });
      },
      buttons: [
        {
          action: "save",
          label: "Сохранить",
          icon: "fa-solid fa-check",
          default: true,
          callback: (_ev, _btn, dlg) => collectPicked(dlg?.element ?? dlg)
        },
        {
          action: "cancel",
          label: "Отмена",
          icon: "fa-solid fa-xmark",
          callback: () => null
        }
      ]
    });

    if (Array.isArray(result)) {
      await this.actor.update({ "system.gifts": result });
    }
  }

  _pickAvatar() {
    const FP = foundry.applications?.apps?.FilePicker?.implementation ?? FilePicker;
    const fp = new FP({ type: "image", current: this.actor.img, callback: p => this._setAvatar(p) });
    if (typeof fp.browse === "function") fp.browse();
    else fp.render({ force: true });
  }

  _resetAvatar() {
    this._setAvatar(allegianceMeta(this.actor.system.allegiance || "undivided").sigil);
  }

  // Свой арт → без заливки (тинта); сигил бога → тинт цвета бога (красит силуэт).
  async _setAvatar(path) {
    const custom = !SIGIL_PATHS.has(path);
    const tint = custom ? null : allegianceMeta(this.actor.system.allegiance || "undivided").color;
    await this.actor.update({ img: path, "prototypeToken.texture.src": path, "prototypeToken.texture.tint": tint });
    const byScene = new Map();
    for (const t of this.actor.getActiveTokens()) {
      const doc = t?.document;
      const sc = doc?.parent ?? t?.scene;
      if (!doc?.id) continue;
      if (sc?.updateEmbeddedDocuments) {
        let list = byScene.get(sc);
        if (!list) { list = []; byScene.set(sc, list); }
        list.push({ _id: doc.id, "texture.src": path, "texture.tint": tint });
      } else {
        await doc.update({ "texture.src": path, "texture.tint": tint });
      }
    }
    for (const [sc, updates] of byScene) await sc.updateEmbeddedDocuments("Token", updates);
  }

  async _promptInstabilityMod() {
    const DialogV2 = foundry?.applications?.api?.DialogV2;
    if (!DialogV2?.prompt) return this._rollInstability(0);
    const mod = await DialogV2.prompt({
      window: { title: `Тест Нестабильности — ${this.actor.name}` },
      classes: ["warhammer-dbc", "wh-holo"],
      rejectClose: false,
      content: `<label style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
        <span>Модификатор теста W (напр. −20, +10):</span>
        <input type="number" name="mod" value="0" step="5" style="width:84px;text-align:center;"/>
      </label>`,
      ok: {
        label: "Бросить",
        icon: "fa-solid fa-hurricane",
        callback: (_ev, btn) => Number(btn.form?.elements?.mod?.value) || 0
      }
    });
    if (mod === null || mod === undefined) return null;
    return this._rollInstability(mod);
  }

  // Тест Варп-Нестабильности (W + мод + Локус Цепей +Inf; 1d5 + Провалы непоглощаемого E Dmg + авто-изгнание при < 0 Ран, стр. 110).
  async _rollInstability(mod = 0) {
    const s = this.actor.system;
    const wp = s.characteristics?.wp?.total ?? 0;
    const inf = s.characteristics?.inf?.total ?? 0;
    const rating = Math.max(1, Number(s.instabilityRating ?? 1) || 1);
    const veil = sceneVeilTotal(canvas?.scene);
    const form = s.form || "trueForm";
    const vStep = veilManifestStep(form, veil);
    const chainsBonus = (s.activeLocus === "chains") ? inf : 0;
    const m = Number(mod) || 0;
    const thr = wp + chainsBonus + m;
    const roll = await new Roll("1d100").evaluate();
    const rv = roll.total;
    const { success, deg } = evalTest(rv, thr, testOpts(this.actor, "wp"));
    const rollMode = chatMode();
    const rolls = [roll];

    let d5RollObj = null;
    if (!success && !vStep.banished) {
      d5RollObj = await new Roll("1d5").evaluate();
      rolls.push(d5RollObj);
    }
    const instab = computeWarpInstabilityResult({
      success,
      deg,
      rating,
      d5Roll: d5RollObj?.total || 0,
      curWounds: Number(s.wounds?.value ?? 0),
      veil,
      form
    });

    const notes = [];
    if (vStep.banished) notes.push(`⚠️ Завеса ${veil} (&lt; 0): Истинная Форма мгновенно изгоняется в Варп!`);
    else if (vStep.mustTest) notes.push(`⚠️ Отрицательная Завеса (${veil}): тест Нестабильности обязателен при каждом действии!`);
    if (chainsBonus > 0) notes.push(`Локус Цепей: +${chainsBonus} (Inf) к порогу.`);
    if (m !== 0) notes.push(`Модификатор ситуации: ${m > 0 ? `+${m}` : m}.`);
    if (s.trueNameKnown) notes.push(`Истинное Имя раскрыто: враги получают +30 W/F против демона!`);

    const dmgFormula = rating > 1
      ? `1d5 (${d5RollObj?.total || 0}) + ${deg}×${rating} = <b>${instab.damage}</b>`
      : `1d5 (${d5RollObj?.total || 0}) + ${deg} = <b>${instab.damage}</b>`;
    const applyBtn = (!success && !vStep.banished && instab.damage > 0)
      ? `<div class="dx-chat-acts">
          <button type="button" class="wh-daemon-instab-apply" data-actor-uuid="${esc(this.actor.uuid || this.actor.id)}" data-dmg="${instab.damage}">
            <i class="fa-solid fa-hurricane"></i> Применить ${instab.damage} E Dmg${instab.banished ? " (→ Изгнание!)" : ""}
          </button>
        </div>`
      : "";

    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `
        <div class="wh-roll-result wh-daemon-card">
          <div class="roll-header">🌀 Тест Нестабильности — ${esc(this.actor.name)}</div>
          <div class="roll-threshold">Сила Воли: <b>${wp}</b>${chainsBonus ? ` + ${chainsBonus} (Локус Цепей)` : ""}${m ? ` ${m > 0 ? `+ ${m}` : `− ${Math.abs(m)}`}` : ""} = <b>${thr}</b> · Warp Instability (${rating}) · Завеса: <b>${veil >= 0 ? "+" : ""}${veil}</b> (${esc(vStep.step)})</div>
          <div class="roll-dice">Бросок: <b>${rv}</b></div>
          <div class="roll-outcome">${vStep.banished
            ? `<span class="roll-failure">⚡ Мгновенное изгнание в Варп (отрицательная Завеса)!</span>`
            : success
              ? `<span class="roll-success">Удержался — ${deg} ст.</span>`
              : `<span class="roll-failure">Дестабилизация — ${deg} ст.: ${dmgFormula} непоглощаемого E Dmg${instab.banished ? " → ИЗГНАНИЕ В ВАРП (Раны &lt; 0)!" : ""}.</span>`}</div>
          ${applyBtn}
          ${notes.length ? `<div class="dmg-tb-note">${notes.join("<br/>")}</div>` : ""}
        </div>`,
      rolls,
      sound: CONFIG.sounds.dice
    }, rollMode));
    return { success, deg, roll: rv, threshold: thr, damage: instab.damage, banished: instab.banished };
  }

  // Бросок длительности Проявления (Манифестации) с учётом Завесы сцены и записью таймера на лист.
  async _rollManifestation() {
    const s = this.actor.system;
    const formKey = s.form || "trueForm";
    const wb   = Number(s.characteristics?.wp?.bonus) || 0;
    const infb = Number(s.characteristics?.inf?.bonus) || 0;
    const veil = sceneVeilTotal(canvas?.scene);
    const man  = dpManifest(formKey, wb, infb, veil);
    const rollMode = chatMode();
    if (!man) {
      await this.actor.setFlag?.("warhammer-dbc", "manifestTracker", null);
      await ChatMessage.create(applyChatMode({
        speaker: ChatMessage.getSpeaker({ actor: this.actor }),
        content: `
          <div class="wh-roll-result wh-daemon-card">
            <div class="roll-header">🩸 Вселение (Живой Хост) — ${esc(this.actor.name)}</div>
            <div class="roll-threshold">Удерживается долговременно, пока W демона ≥ W хоста.</div>
            <div class="dmg-tb-note">Если W хоста выше — выброс через 1d10 + 2×W.b − Inf.b Раундов (затем Incorporeal 10−W.b мин).</div>
          </div>`
      }, rollMode));
      return null;
    }
    const roll = await new Roll(man.formula).evaluate();
    const total = Math.max(man.min, roll.total + man.addend);
    await this.actor.setFlag?.("warhammer-dbc", "manifestTracker", { remaining: total, max: total, unit: man.unit });
    const veilLine = veil > 0
      ? `Истончение Завесы <b>+${veil}</b> → длительность повышена до: <b>${esc(man.unit)}</b>.`
      : (veil < 0
        ? `⚠️ Уплотнённая Завеса (<b>${veil}</b>): ${formKey === "trueForm" ? "мгновенное изгнание Истинной Формы!" : "тест Нестабильности при каждом действии."}`
        : `Базовая плотность Завесы (0).`);
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `
        <div class="wh-roll-result wh-daemon-card">
          <div class="roll-header">🌀 Проявление в Реальности — ${esc(this.actor.name)}</div>
          <div class="roll-threshold">${esc(man.formula)} (${roll.total}) + (2×${wb} − ${infb}) = <b>${total}</b> ${esc(man.unit)} (мин. ${man.min})</div>
          <div class="dmg-tb-note">${veilLine}<br/>${esc(man.note)}</div>
        </div>`,
      rolls: [roll],
      sound: CONFIG.sounds.dice
    }, rollMode));
    this.render(false);
    return { total, unit: man.unit, roll: roll.total };
  }

  // Насмешка над Жизнью (Нургл): тест T+10, чтобы проигнорировать Крит-эффект / штрафы от ранений.
  async _rollNurgleMockery() {
    const s = this.actor.system;
    const tVal = Number(s.characteristics?.t?.total ?? s.characteristics?.t?.base) || 0;
    const thr = tVal + 10;
    const roll = await new Roll("1d100").evaluate();
    const rv = roll.total;
    const { success, deg } = evalTest(rv, thr, testOpts(this.actor, "t"));
    const rollMode = chatMode();
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `
        <div class="wh-roll-result wh-daemon-card">
          <div class="roll-header">☣️ Насмешка над Жизнью — ${esc(this.actor.name)}</div>
          <div class="roll-threshold">Стойкость ${tVal} + 10 = <b>${thr}</b></div>
          <div class="roll-dice">Бросок: <b>${rv}</b></div>
          <div class="roll-outcome">${success
            ? `<span class="roll-success">Успех (${deg} ст.) — демон игнорирует штрафы ранений / Критический Эффект.</span>`
            : `<span class="roll-failure">Провал (${deg} ст.) — эффект действует как обычно.</span>`}</div>
        </div>`,
      rolls: [roll],
      sound: CONFIG.sounds.dice
    }, rollMode));
    return { success, deg, roll: rv, threshold: thr };
  }

  // Отправка активного Локуса Герольда в чат.
  async _postActiveLocusToChat() {
    const s = this.actor.system;
    const alg = allegianceMeta(s.allegiance || "undivided");
    const lociList = DEMON_LOCI[alg.key] || DEMON_LOCI.undivided;
    const locus = lociList.find(l => l.key === (s.activeLocus || ""));
    if (!locus) {
      ui.notifications?.info("Сначала выберите активный Локус Герольда.");
      return null;
    }
    const wpVal = Number(s.characteristics?.wp?.total ?? s.characteristics?.wp?.base) || 0;
    const radius = Math.floor(wpVal / 2);
    const rollMode = chatMode();
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `
        <div class="wh-roll-result wh-daemon-card">
          <div class="roll-header">✦ ${esc(locus.label)} — ${esc(this.actor.name)}</div>
          <div class="roll-threshold">Локус Герольда (${esc(alg.label)}) · Радиус ½W = <b>${radius} м</b></div>
          <div class="dmg-tb-note">${esc(locus.text)}<br/>Союзные демоны того же Бога в радиусе используют W герольда (${wpVal}) для Нестабильности и Владычества.</div>
        </div>`
    }, rollMode));
    return locus;
  }

  // Отправка Дара Фавора в чат.
  async _postGiftToChat(key) {
    const g = ALL_DAEMON_GIFTS_MAP.get(key);
    if (!g) return null;
    const rawGifts = Array.isArray(this.actor.system.gifts) ? this.actor.system.gifts : [];
    const cnt = rawGifts.filter(k => k === key).length;
    const rollMode = chatMode();
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `
        <div class="wh-roll-result wh-daemon-card">
          <div class="roll-header">👑 Дар: ${esc(g.name)}${cnt > 1 ? ` ×${cnt}` : ""} — ${esc(this.actor.name)}</div>
          <div class="roll-threshold">Стоимость: <b>${esc(g.cost)}</b></div>
          <div class="dmg-tb-note">${esc(g.desc)}</div>
        </div>`
    }, rollMode));
    return g;
  }

  // Генерация Бесчестия по формуле ранга (+ опциональное применение в базу Inf в 1 клик).
  async _rollInfamy() {
    const rank = DEMON_RANKS.find(r => r.key === (this.actor.system.rank || "lesser"));
    const f = rank?.infamy;
    if (!f) {
      ui.notifications?.info("Для этого ранга Бесчестие не генерируется формулой.");
      return null;
    }
    const roll = await new Roll(f).evaluate();
    const total = roll.total;
    const rollMode = chatMode();
    await ChatMessage.create(applyChatMode({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }),
      content: `
        <div class="wh-roll-result wh-daemon-card">
          <div class="roll-header">👑 Бесчестие демона — ${esc(this.actor.name)}</div>
          <div class="roll-threshold">${esc(rank.label)}: ${esc(f)}</div>
          <div class="roll-dice">Результат: <b>${total}</b> Inf</div>
        </div>`,
      rolls: [roll],
      sound: CONFIG.sounds.dice
    }, rollMode));

    const DialogV2 = foundry?.applications?.api?.DialogV2;
    if (this.isEditable && DialogV2?.confirm) {
      const ok = await DialogV2.confirm({
        window: { title: `Применить Бесчестие — ${this.actor.name}` },
        classes: ["warhammer-dbc", "wh-holo"],
        rejectClose: false,
        content: `<p>Выпало <b>${total} Inf</b> (${esc(rank.label)}: ${esc(f)}). Записать значение в базу характеристики <b>Inf</b>?</p>`
      });
      if (ok) {
        const upd = { "system.characteristics.inf.base": total };
        if (this._infamyEnabled && (Number(this.actor.system.infamyPoints) || 0) <= 0) {
          upd["system.infamyPoints"] = Math.max(1, Math.floor(total / 10));
        }
        await this.actor.update(upd);
      }
    }
    return total;
  }
}

// Набор путей сигилов богов (для отличия сигила от пользовательского арта в _setAvatar).
// Хуки preCreateActor / updateActor перенесены в module/hooks/document-lifecycle.mjs.
const SIGIL_PATHS = new Set(DEMON_ALLEGIANCES.map(a => allegianceMeta(a.key).sigil));


const _mixed = new WeakSet();
export function attachDaemonMixins(SheetClass) {
  if (!SheetClass?.prototype || _mixed.has(SheetClass.prototype)) return;
  _mixed.add(SheetClass.prototype);
  const descs = Object.getOwnPropertyDescriptors(DaemonRuntimeMethods.prototype);
  delete descs.constructor;
  for (const [k, d] of Object.entries(descs)) {
    if (Object.prototype.hasOwnProperty.call(SheetClass.prototype, k)) continue;
    Object.defineProperty(SheetClass.prototype, k, d);
  }
}
export function buildDaemonContext(sheet, context) {
  attachDaemonMixins(sheet.constructor);
  return sheet._buildDaemonContext(context);
}
export function activateDaemonListeners(sheet, html) {
  attachDaemonMixins(sheet.constructor);
  return sheet._activateDaemonListeners(html);
}
