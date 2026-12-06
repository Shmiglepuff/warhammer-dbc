// module/apps/chargen/step-chars-aptitudes.mjs
// Этапы VI–VII мастера создания: Характеристики (бросок 2d10, раскладка, анимация) и Склонности (8 склонностей).

import { CHARACTERISTICS, APTITUDES } from "../../constants/characteristics.mjs";
import { CHAR_APTITUDES, CHAR_COST, aptitudeCat } from "../../constants/advancement.mjs";
import { esc } from "../../helpers/html.mjs";
import { CH, APT_MAX, APT_CHAR_KEYS, APT_SPEC_META, APT_CHAR_ICON } from "./constants.mjs";
import { radarSVG } from "./visuals.mjs";

export class CharGenCharsAptitudesMixin {
  _newSets() {
    const b = this.sheet._creationBonusRolls(this.S.raceKey, this._pastKey());
    this.S.sets = [this.sheet._rollCharSet(b), this.sheet._rollCharSet(b)];
    this.S.active = 0; this.S.assign = {}; this.S.armed = null; this.S.rolled = false;
  }

  _base() {
    const b = this.sheet._creationCharSum(this.resolved);
    for (const [k, v] of Object.entries(this._loyalOriginMods())) b[k] = (b[k] || 0) + v;
    for (const [k, v] of Object.entries(this._affilMods())) b[k] = (b[k] || 0) + v;
    return b;
  }

  _rollVals() {
    const vals = this.S.sets[this.S.active]?.vals || [], out = {};
    for (const k of CH) { const vi = this.S.assign[k]; out[k] = vi != null ? (vals[vi] ?? 0) : 0; }
    return out;
  }

  _totals() { const b = this._base(), r = this._rollVals(), t = {}; for (const k of CH) t[k] = (b[k] || 0) + (r[k] || 0); return t; }
  _assignedCount() { return CH.filter(k => this.S.assign[k] != null).length; }

  _assign(k, vi) {
    for (const c of CH) if (c !== k && this.S.assign[c] === vi) delete this.S.assign[c];
    this.S.assign[k] = vi; this.S.armed = null;
  }

  /** Лучшие броски — в характеристики, которые усиливает архетип, затем по базе расы. */
  _autoAssign() {
    const S = this.S, vals = S.sets[S.active]?.vals || [], base = this._base(), bon = this.arch?.charBonus || {};
    const order = [...CH].sort((a, b) => ((bon[b] || 0) - (bon[a] || 0)) || ((base[b] || 0) - (base[a] || 0)));
    const idx = vals.map((v, i) => i).sort((a, b) => vals[b] - vals[a]);
    S.assign = {}; order.forEach((k, n) => { S.assign[k] = idx[n]; }); S.armed = null; S.rolled = true;
  }

  /** Умный подбор 8 склонностей под архетип, роль (псайкер/техножрец) и лучшие характеристики. */
  _autoAptitudes() {
    const picks = [];
    const add = k => { if (k && k !== "general" && APTITUDES[k] && !picks.includes(k) && picks.length < APT_MAX) picks.push(k); };
    const arch = this.arch, tot = this._totals(), base = this._base(), bon = arch?.charBonus || {};
    if (arch?.isPsyker || ["azuriane", "exodite"].includes(this.S.raceKey)) { add("wp"); add("psyker"); }
    if (arch?.isTechpriest || arch?.race === "mechanicus") { add("int"); add("tech"); add("knowledge"); }
    // Приоритет: характеристики с бонусом архетипа, затем по максимальному итогу/базе.
    const ranked = [...CH].sort((a, b) =>
      ((bon[b] || 0) - (bon[a] || 0)) || ((tot[b] || base[b] || 0) - (tot[a] || base[a] || 0)));
    for (const c of ranked) {
      if (picks.length >= APT_MAX) break;
      const pair = CHAR_APTITUDES[c] || [c];
      for (const a of pair) add(a);
    }
    for (const fallback of ["defence", "offence", "finesse", "fieldcraft", "knowledge", "social", "leadership", "tech", "inf"]) add(fallback);
    this.S.aptitudes = picks.slice(0, APT_MAX);
  }

  /** «Кости катятся»: грани мелькают и по очереди встают на выпавшее значение. */
  _animateRoll() {
    if (this._rollRaf && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(this._rollRaf);
      this._rollRaf = null;
    }
    const dice = [...this.element.querySelectorAll(".cg-set .die")];
    const t0 = performance.now();
    const tick = () => {
      if (!this.rendered) { this._rollRaf = null; return; }
      const t = performance.now() - t0;
      let busy = false;
      dice.forEach(d => {
        const stop = 450 + Number(d.style.getPropertyValue("--i")) * 70;
        if (t < stop) { busy = true; d.textContent = 2 + Math.floor(Math.random() * 19); }
        else if (!d.classList.contains("set")) { d.textContent = d.dataset.v; d.classList.add("set"); }
      });
      if (busy) this._rollRaf = requestAnimationFrame(tick);
      else { this._rollRaf = null; this.S.rolled = true; this.element?.querySelector(".cg-chars")?.classList.remove("rolling"); }
    };
    this._rollRaf = requestAnimationFrame(tick);
  }

  // ── VI. Характеристики ───────────────────────────────────────────────────
  _chars() {
    const S = this.S, base = this._base(), tot = this._totals();
    const vals = S.sets[S.active]?.vals || [];
    const used = new Set(Object.values(S.assign).filter(v => v != null));
    const sets = S.sets.map((s, si) => `<div class="cg-set ${si === S.active ? "on" : ""}" data-set="${si}">
        <header><b>Набор ${si + 1}</b><span class="sum">Σ ${s.sum}</span><a class="cg-reroll" data-reroll="${si}" data-tooltip="Перебросить набор"><i class="fa-solid fa-rotate"></i></a></header>
        <div class="dice">${s.vals.map((v, i) => `<span class="die ${v >= 16 ? "hi" : v <= 6 ? "lo" : ""}" style="--i:${i}" data-v="${v}">${v}</span>`).join("")}</div>
      </div>`).join("");
    const pool = vals.map((v, i) => i).filter(i => !used.has(i));
    const slots = CH.map(k => {
      const vi = S.assign[k], has = vi != null, t = tot[k];
      const up = (this.arch?.charBonus || {})[k];
      return `<div class="cg-slot ${has ? "full" : ""} ${up > 0 ? "fav" : ""}" data-char="${k}">
        <span class="ab">${CHARACTERISTICS[k].abbr}</span>
        <span class="lb">${CHARACTERISTICS[k].label}</span>
        <span class="eq"><em>${base[k] || 0}</em><i>+</i><span class="cg-val ${has ? "" : "empty"}" ${has ? `draggable="true" data-vi="${vi}"` : ""}>${has ? vals[vi] : "?"}</span></span>
        <span class="tt">${has ? t : "—"}</span>
        <span class="bn" data-tooltip="Бонус характеристики">${has ? Math.floor(t / 10) : ""}</span>
        ${up > 0 ? `<span class="fv" data-tooltip="Архетип даёт бонус к этой характеристике"><i class="fa-solid fa-star"></i></span>` : ""}
      </div>`;
    }).join("");
    return `<div class="cg-chars ${S.rolled ? "" : "rolling"}">
      <div class="cg-col">
        <div class="cg-sets">${sets}</div>
        <div class="cg-pool-wrap">
          <div class="cg-pool-head"><b>Значения набора ${S.active + 1}</b><small>перетащите на характеристику или кликните значение, затем ячейку</small>
            <span class="tools">
              <a class="cg-mini" data-act="auto-arch" data-tooltip="Лучшие броски — в характеристики, которые усиливает архетип, затем по базе расы"><i class="fa-solid fa-wand-magic-sparkles"></i>Под архетип</a>
              <a class="cg-mini" data-act="auto-order" data-tooltip="По порядку: от WS к Fel по убыванию"><i class="fa-solid fa-arrow-down-wide-short"></i>По порядку</a>
              <a class="cg-mini" data-act="clear" data-tooltip="Снять все значения"><i class="fa-solid fa-eraser"></i>Сброс</a>
            </span></div>
          <div class="cg-pool" data-pool>${pool.length ? pool.map(vi => `<span class="cg-val ${vi === S.armed ? "armed" : ""}" draggable="true" data-vi="${vi}">${vals[vi]}</span>`).join("") : `<span class="cg-pool-empty"><i class="fa-solid fa-check"></i>Все значения разложены</span>`}</div>
        </div>
        <div class="cg-slots">${slots}</div>
      </div>
      <aside class="cg-detail center">
        <div class="cg-radar-box big">${radarSVG(base, tot, { size: 260, max: 60 })}</div>
        <div class="cg-legend"><span class="b">база расы и архетипа</span><span class="t">итог с броском</span></div>
        <div class="cg-kpis">
          <span><small>Сумма</small><b>${CH.reduce((s, k) => s + tot[k], 0)}</b></span>
          <span><small>Лучшая</small><b>${CHARACTERISTICS[CH.reduce((m, k) => tot[k] > tot[m] ? k : m, CH[0])].abbr}</b></span>
          <span><small>Слабая</small><b>${CHARACTERISTICS[CH.reduce((m, k) => tot[k] < tot[m] ? k : m, CH[0])].abbr}</b></span>
        </div>
        <p class="cg-hint">Значения заносятся только в пустые характеристики листа. Влияние: ${this._infValue() ?? "—"} (база расы + 1d5 или бросок архетипа) — от него зависят Очки Снаряжения.</p>
      </aside>
    </div>`;
  }

  // ── VII. Склонности (8 склонностей + «Общее» всегда) ─────────────────────
  _aptitudeSummary() {
    const S = this.S, picks = S.aptitudes || [];
    const counts = { ally: 0, neutral: 0, enemy: 0 };
    const matrix = CH.map(k => {
      const cat = aptitudeCat(picks, CHAR_APTITUDES[k]);
      counts[cat]++;
      const cost = CHAR_COST[cat][0];
      const badge = cat === "ally" ? "Д" : (cat === "neutral" ? "Н" : "В");
      return `<div class="cg-apt-mrow cat-${cat}" data-tooltip="${esc(CHARACTERISTICS[k].label)}: ${CHAR_APTITUDES[k].map(a => APTITUDES[a]).join(" + ")} · +5 за ${cost} XP">
        <b>${CHARACTERISTICS[k].abbr}</b><span class="cg-apt-cat ${cat}">${badge}</span><em>${cost} XP</em></div>`;
    }).join("");
    const chips = picks.map(k => `<a class="cg-apt-chip" data-apt-rm="${k}" data-tooltip="Нажмите, чтобы снять">${esc(APTITUDES[k] || k)}<i class="fa-solid fa-xmark"></i></a>`).join("");
    return `<aside class="cg-detail cg-apt-summary" data-scroll-key="apt-summary">
      <div class="cg-hero"><span class="cg-medal lg" style="--mc:#d9bd7a"><span class="ring"></span><i class="fa-solid fa-compass-drafting"></i></span>
        <div><h3>Склонности</h3><p>Выбрано <b>${picks.length} / ${APT_MAX}</b> · «Общее» включено всегда</p></div></div>
      <div class="cg-kpis">
        <span class="apt-ally"><small>Друж.</small><b>${counts.ally}</b></span>
        <span class="apt-neutral"><small>Нейтр.</small><b>${counts.neutral}</b></span>
        <span class="apt-enemy"><small>Вражд.</small><b>${counts.enemy}</b></span>
      </div>
      <h5>Выбранные склонности <em>${picks.length} / ${APT_MAX}</em></h5>
      <div class="cg-apt-chips">
        <span class="cg-apt-chip fixed" data-tooltip="Есть у каждого персонажа по умолчанию (корбук, стр. 23)"><i class="fa-solid fa-lock"></i>Общее</span>
        ${chips || `<span class="cg-hint">Выберите 8 склонностей слева или нажмите «Под архетип».</span>`}
      </div>
      <h5>Цена характеристик (+5)</h5>
      <div class="cg-apt-matrix">${matrix}</div>
      <p class="cg-hint">2 совпадения — Дружественная (100 XP), 1 — Нейтральная (250 XP), 0 — Враждебная (500 XP). Склонности можно изменить позже на вкладке «Развитие».</p>
    </aside>`;
  }

  _aptitudesStep() {
    const S = this.S, picks = new Set(S.aptitudes || []), full = picks.size >= APT_MAX;
    const tot = this._totals(), base = this._base(), bon = this.arch?.charBonus || {};
    const charCards = APT_CHAR_KEYS.map(k => {
      const on = picks.has(k), off = !on && full;
      const val = k === "inf" ? this._infValue() : (tot[k] || base[k] || 0);
      const fav = (bon[k] || 0) > 0;
      const pair = CHAR_APTITUDES[k]?.[1];
      return `<a class="cg-apt-card ${on ? "on" : ""} ${off ? "limited" : ""} ${fav ? "fav" : ""}" data-apt="${k}">
        <span class="cg-apt-ico"><i class="fa-solid ${APT_CHAR_ICON[k] || "fa-circle"}"></i></span>
        <span class="cg-apt-tx">
          <b>${esc(CHARACTERISTICS[k]?.label || APTITUDES[k])}${fav ? ` <i class="fa-solid fa-star cg-apt-star" data-tooltip="Усилена архетипом"></i>` : ""}</b>
          <small>${CHARACTERISTICS[k]?.abbr || k.toUpperCase()}${val ? ` · ${val}` : ""}${pair ? ` · пара: ${APTITUDES[pair]}` : " · социальное и реквизиция"}</small>
        </span>
        <span class="cg-apt-chk"><i class="fa-solid fa-check"></i></span>
      </a>`;
    }).join("");
    const specCards = APT_SPEC_META.map(m => {
      const on = picks.has(m.key), off = !on && full;
      return `<a class="cg-apt-card ${on ? "on" : ""} ${off ? "limited" : ""}" data-apt="${m.key}">
        <span class="cg-apt-ico"><i class="fa-solid ${m.icon}"></i></span>
        <span class="cg-apt-tx">
          <b>${esc(APTITUDES[m.key])}</b>
          <small>${esc(m.hint)}</small>
        </span>
        <span class="cg-apt-chk"><i class="fa-solid fa-check"></i></span>
      </a>`;
    }).join("");
    return `<div class="cg-split cg-apt-layout"><div class="cg-col">
      <div class="cg-gear-intro cg-apt-intro"><i class="fa-solid fa-compass-drafting"></i><div>
        <b>Склонности развития (корбук, стр. 23–24)</b>
        <p>Выберите ровно <b>8 склонностей</b> («Общее» есть у каждого персонажа 9-й). Чем больше совпадений со склонностями характеристики, навыка или таланта — тем дешевле их покупка за опыт.</p>
      </div><div class="cg-apt-actions">
        <button type="button" class="cg-raw cg-tool" data-act="apt-auto" data-tooltip="Подобрать 8 склонностей под архетип и сильнейшие характеристики"><i class="fa-solid fa-wand-magic-sparkles"></i><span>Под архетип</span></button>
        <button type="button" class="cg-raw cg-tool" data-act="apt-clear" data-tooltip="Сбросить выбранные склонности"><i class="fa-solid fa-eraser"></i></button>
      </div></div>
      <section class="cg-sec"><h4><i class="fa-solid fa-chart-simple"></i>Склонности характеристик <small>${APT_CHAR_KEYS.filter(k => picks.has(k)).length} выбрано</small></h4>
        <div class="cg-apt-grid">${charCards}</div></section>
      <section class="cg-sec"><h4><i class="fa-solid fa-wand-magic-sparkles"></i>Склонности специализаций <small>${APT_SPEC_META.filter(m => picks.has(m.key)).length} выбрано</small></h4>
        <div class="cg-apt-grid">${specCards}</div></section>
    </div>${this._aptitudeSummary()}</div>`;
  }
}
