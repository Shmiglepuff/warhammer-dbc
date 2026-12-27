// module/apps/chargen/step-chars.mjs
// Этап VII мастера создания: Характеристики (2d10-броски, Сборка/point-buy, смещения, расовые особые выборы).

import { CHARACTERISTICS } from "../../constants/characteristics.mjs";
import { isNecronRace } from "../../constants/necrons/chargen.mjs";
import { esc } from "../../helpers/html.mjs";
import {
  CH, POINT_BUY_MIN, POINT_BUY_MAX, pointBuyCost, pointBuyStepCost, pointBuyTotalCost,
  pointBuyBudget, charShiftBudget, applyCharShifts, parseFateRollTable
} from "./constants.mjs";
import { radarSVG } from "./visuals.mjs";

export class CharGenCharsMixin {
  _newSets() {
    const b = this.sheet._creationBonusRolls(this.S.raceKey, this._pastKey(), this.S.subKey);
    this.S.sets = [this.sheet._rollCharSet(b), this.sheet._rollCharSet(b)];
    this.S.active = 0; this.S.assign = {}; this.S.armed = null; this.S.rolled = false;
  }

  _pointBuyBudget() {
    const { race, sub, past } = this.resolved;
    return pointBuyBudget(race, sub, past);
  }
  _pointBuySpent() { return pointBuyTotalCost(this.S.pointBuy || {}); }
  _pointBuyLeft() { return this._pointBuyBudget() - this._pointBuySpent(); }

  _charShiftLimit() {
    const { race, sub, past } = this.resolved;
    return charShiftBudget(race, sub, past);
  }
  _validCharShifts() {
    const limit = this._charShiftLimit();
    if (!limit) return [];
    return (Array.isArray(this.S.charShifts) ? this.S.charShifts : [])
      .filter(s => CH.includes(s?.from) && CH.includes(s?.to) && s.from !== s.to)
      .slice(0, limit)
      .map(s => ({ from: s.from, to: s.to }));
  }
  _charShiftMods() {
    return applyCharShifts(this.S.charShifts || [], this._charShiftLimit());
  }

  _resetPointBuy() {
    this.S.pointBuy = Object.fromEntries(CH.map(k => [k, POINT_BUY_MIN]));
  }

  /** Сбалансированное распределение всего бюджета Сборки с приоритетом характеристик архетипа. */
  _balancePointBuy() {
    const budget = this._pointBuyBudget();
    const pb = Object.fromEntries(CH.map(k => [k, POINT_BUY_MIN]));
    const bon = this.arch?.charBonus || {};
    const archPickBon = this._aeldariBundle?.()?.resolvedArchMods || {};
    const base = this._base();
    const order = [...CH].sort((a, b) =>
      (((bon[b] || 0) + (archPickBon[b] || 0)) - ((bon[a] || 0) + (archPickBon[a] || 0)))
      || ((base[b] || 0) - (base[a] || 0))
    );
    let left = budget - pointBuyTotalCost(pb);
    let progressed = true;
    while (left > 0 && progressed) {
      progressed = false;
      for (const k of order) {
        if (pb[k] >= 18) continue;
        const step = pointBuyStepCost(pb[k]);
        if (step <= left) { pb[k]++; left -= step; progressed = true; }
        if (left <= 0) break;
      }
    }
    progressed = true;
    while (left > 0 && progressed) {
      progressed = false;
      for (const k of order) {
        if (pb[k] >= POINT_BUY_MAX) continue;
        const step = pointBuyStepCost(pb[k]);
        if (step <= left) { pb[k]++; left -= step; progressed = true; }
        if (left <= 0) break;
      }
    }
    this.S.pointBuy = pb;
  }

  _base() {
    const b = this.sheet._creationCharSum(this.resolved);
    for (const [k, v] of Object.entries(this._loyalOriginMods?.() || {})) b[k] = (b[k] || 0) + v;
    for (const [k, v] of Object.entries(this._affilMods?.() || {})) b[k] = (b[k] || 0) + v;
    for (const [k, v] of Object.entries(this._homeworldFx?.()?.chars || {})) b[k] = (b[k] || 0) + v;
    for (const [k, v] of Object.entries(this._aspirAndDivCharMods?.() || {})) b[k] = (b[k] || 0) + v;
    const bundle = this._aeldariBundle?.();
    if (bundle) {
      for (const src of [bundle.resolvedMods, bundle.resolvedArchMods, bundle.resolvedSubMods]) {
        for (const [k, v] of Object.entries(src || {})) {
          if (v) b[k] = (b[k] || 0) + v;
        }
      }
    }
    const necBundle = this._necronBundle?.();
    if (necBundle?.charMods) {
      for (const [k, v] of Object.entries(necBundle.charMods)) {
        if (v) b[k] = (b[k] || 0) + v;
      }
    }
    return b;
  }

  _rollVals() {
    if (this.S.charMode === "pointbuy") {
      const out = {};
      for (const k of CH) {
        const v = Math.floor(Number(this.S.pointBuy?.[k]));
        out[k] = Number.isFinite(v) ? Math.max(POINT_BUY_MIN, Math.min(POINT_BUY_MAX, v)) : POINT_BUY_MIN;
      }
      return out;
    }
    const vals = this.S.sets[this.S.active]?.vals || [], out = {};
    for (const k of CH) { const vi = this.S.assign[k]; out[k] = vi != null ? (vals[vi] ?? 0) : 0; }
    return out;
  }

  _totals() {
    const b = this._base(), r = this._rollVals(), sh = this._charShiftMods(), t = {};
    for (const k of CH) t[k] = Math.max(1, (b[k] || 0) + (r[k] || 0) + (sh[k] || 0));
    return t;
  }

  _assignedCount() {
    if (this.S.charMode === "pointbuy") return CH.length;
    return CH.filter(k => this.S.assign[k] != null).length;
  }

  _assign(k, vi) {
    for (const c of CH) if (c !== k && this.S.assign[c] === vi) delete this.S.assign[c];
    this.S.assign[k] = vi; this.S.armed = null;
  }

  /** Лучшие броски — в характеристики, которые усиливает архетип, затем по базе расы. */
  _autoAssign() {
    const S = this.S, vals = S.sets[S.active]?.vals || [], base = this._base(), bon = this.arch?.charBonus || {};
    const archPickBon = this._aeldariBundle?.()?.resolvedArchMods || {};
    const archWeight = k => (bon[k] || 0) + (archPickBon[k] || 0);
    const order = [...CH].sort((a, b) => (archWeight(b) - archWeight(a)) || ((base[b] || 0) - (base[a] || 0)));
    const idx = vals.map((v, i) => i).sort((a, b) => vals[b] - vals[a]);
    S.assign = {}; order.forEach((k, n) => { S.assign[k] = idx[n]; }); S.armed = null; S.rolled = true;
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

  _charsShiftBlockHtml() {
    const S = this.S, limit = this._charShiftLimit();
    if (!limit) return "";
    const cur = Array.isArray(S.charShifts) ? S.charShifts : [];
    const rows = Array.from({ length: limit }, (_, i) => {
      const sh = cur[i] || { from: "", to: "" };
      const optsFrom = CH.map(k => `<option value="${k}" ${sh.from === k ? "selected" : ""}>${esc(CHARACTERISTICS[k].abbr)} — ${esc(CHARACTERISTICS[k].label)}</option>`).join("");
      const optsTo = CH.map(k => `<option value="${k}" ${sh.to === k ? "selected" : ""}${sh.from === k ? " disabled" : ""}>${esc(CHARACTERISTICS[k].abbr)} — ${esc(CHARACTERISTICS[k].label)}</option>`).join("");
      const hasAny = Boolean(sh.from || sh.to);
      return `<div class="cg-shift-row">
        <span class="cg-shift-idx">#${i + 1}</span>
        <select data-shift-from="${i}" aria-label="Откуда (−5)"><option value="">Откуда (−5)…</option>${optsFrom}</select>
        <span class="cg-shift-arrow"><i class="fa-solid fa-arrow-right"></i></span>
        <select data-shift-to="${i}" aria-label="Куда (+5)"><option value="">Куда (+5)…</option>${optsTo}</select>
        ${hasAny ? `<a class="cg-x" data-shift-clear="${i}" data-tooltip="Очистить смещение"><i class="fa-solid fa-xmark"></i></a>` : ""}
      </div>`;
    }).join("");
    return `<section class="cg-sec cg-shifts-box">
      <h4><i class="fa-solid fa-arrows-left-right"></i>Смещение Характеристик <small>до ${limit}× · −5 / +5 (кроме Влияния и Порчи)</small></h4>
      <div class="cg-shifts-list">${rows}</div>
      <p class="cg-hint">Доступно в обоих режимах («Генерация» и «Сборка»). При лимите 2+ можно смещать одну и ту же характеристику повторно.</p>
    </section>`;
  }

  _charsRaceSpecialsHtml() {
    const S = this.S, parts = [];
    const fateTable = this.race?.fateRoll ? parseFateRollTable(this.race.fateRoll) : null;
    if (fateTable) {
      const pills = fateTable.values.map(v => `<a class="cg-pill ${S.fateRollValue === v ? "on" : ""}" data-fate-val="${v}">${v} Судьбы</a>`).join("");
      const rollNote = S.fateRollDie > 0 ? ` (выпало ${S.fateRollDie} → ${S.fateRollValue})` : (S.fateRollValue != null ? ` (выбрано: ${S.fateRollValue})` : " (автобросок при создании)");
      parts.push(`<section class="cg-sec cg-fate-box">
        <h4><i class="fa-solid fa-dice-d10"></i>Очки Судьбы расы <small>${esc(this.race.fateRoll)}</small></h4>
        <div class="cg-row"><label>Судьба</label><div class="cg-pills">
          <button type="button" class="cg-raw cg-tool" data-act="roll-fate"><i class="fa-solid fa-dice"></i><span>Бросить ${esc(fateTable.formula)}</span></button>
          ${pills}
        </div></div>
        <p class="cg-hint">Раса определяет Судьбу по таблице, а не от Бонуса Влияния (Inf.b)${esc(rollNote)}.</p>
      </section>`);
    }
    if (isNecronRace(S.raceKey)) {
      parts.push(`<section class="cg-sec cg-fate-box">
        <h4><i class="fa-solid fa-ankh"></i>Очки Вечности Некрона <small>Liber Aeternum, Гл. I</small></h4>
        <p class="cg-hint">Базовый запас равен <b>Inf.b</b> (плоский бонус ограничен +1 на Тире I–II и +2 на Тире III–IV). Очки восстанавливаются каждую сессию, <b>никогда не сжигаются</b> и открывают 11 действий Вечности по порогам Inf 0+ / 40+ / 65+.</p>
      </section>`);
    }
    if (S.raceKey === "halfEldar" && S.subKey !== "grayman") {
      const mode = S.halfEldarUnnaturalMode === "one4" ? "one4" : "two2";
      const st0 = S.halfEldarUnnaturalStats?.[0] || "";
      const st1 = S.halfEldarUnnaturalStats?.[1] || "";
      const mkOpts = (cur, other) => CH.map(k =>
        `<option value="${k}" ${cur === k ? "selected" : ""}${other === k ? " disabled" : ""}>${esc(CHARACTERISTICS[k].abbr)} — ${esc(CHARACTERISTICS[k].label)}</option>`
      ).join("");
      parts.push(`<section class="cg-sec cg-he-box">
        <h4><i class="fa-solid fa-yin-yang"></i>Наследие Полуэльдара <small>Креслартен и Ишнивелехар</small></h4>
        <div class="cg-row"><label>Сверхъест.</label><div class="cg-pills">
          <a class="cg-pill ${mode === "two2" ? "on" : ""}" data-he-unnat-mode="two2">2 характеристики Сверхъест. (+2)</a>
          <a class="cg-pill ${mode === "one4" ? "on" : ""}" data-he-unnat-mode="one4">1 характеристика Сверхъест. (+4)</a>
        </div></div>
        <div class="cg-he-row">
          <select data-he-unnat-stat="0"><option value="">— Характеристика 1 —</option>${mkOpts(st0, mode === "two2" ? st1 : "")}</select>
          ${mode === "two2" ? `<select data-he-unnat-stat="1"><option value="">— Характеристика 2 —</option>${mkOpts(st1, st0)}</select>` : ""}
        </div>
        <div class="cg-row"><label>Псайкер</label><div class="cg-pills">
          <a class="cg-pill ${S.halfEldarPsyker === "none" ? "on" : ""}" data-he-psy="none">Нет</a>
          <a class="cg-pill ${S.halfEldarPsyker === "bound" ? "on" : ""}" data-he-psy="bound">Связанный</a>
          <a class="cg-pill ${S.halfEldarPsyker === "unbound" ? "on" : ""}" data-he-psy="unbound">Несвязанный</a>
        </div></div>
        <p class="cg-hint">Ишнивелехар: Полуэльдар сам решает, обладает ли даром Псайкера (Связанный или Несвязанный).</p>
      </section>`);
    }
    return parts.join("");
  }

  _chars() {
    const S = this.S, base = this._base(), tot = this._totals(), shiftMods = this._charShiftMods();
    const isPB = S.charMode === "pointbuy";
    const pbBudget = this._pointBuyBudget(), pbSpent = this._pointBuySpent(), pbLeft = this._pointBuyLeft();
    const vals = S.sets[S.active]?.vals || [];
    const used = new Set(Object.values(S.assign).filter(v => v != null));
    const aspirCharMods = this._aspirAndDivCharMods?.() || {};
    const hwFx = this._homeworldFx?.() || null;
    const hwCharMods = hwFx?.chars || {};
    const bundle = this._aeldariBundle?.() || null;
    const necBundle = this._necronBundle?.() || null;
    const necCharMods = necBundle?.charMods || {};

    const modeBar = `<div class="cg-char-mode-bar">
      <button type="button" class="cg-raw cg-char-mode-btn ${!isPB ? "on" : ""}" data-char-mode="roll"><i class="fa-solid fa-dice"></i><span>Генерация (2d10)</span></button>
      <button type="button" class="cg-raw cg-char-mode-btn ${isPB ? "on" : ""}" data-char-mode="pointbuy"><i class="fa-solid fa-sliders"></i><span>Сборка (${pbBudget} очк.)</span></button>
    </div>`;

    const loyalOrigMods = this._loyalOriginMods?.() || {};
    const affilMods = this._affilMods?.() || {};

    const buildSlotMeta = k => {
      const up = (this.arch?.charBonus || {})[k] || (bundle?.resolvedArchMods?.[k] || 0);
      const origM = (bundle?.resolvedMods?.[k] || 0) + (necCharMods[k] || 0);
      const archM = bundle?.resolvedArchMods?.[k] || 0;
      const subM = bundle?.resolvedSubMods?.[k] || 0;
      const loyalM = loyalOrigMods[k] || 0;
      const affM = affilMods[k] || 0;
      const hwM = hwCharMods[k] || 0;
      const aspM = aspirCharMods[k] || 0;
      const shM = shiftMods[k] || 0;
      const totalMod = origM + archM + subM + loyalM + affM + hwM + aspM + shM;
      const tipParts = [];
      if (origM) tipParts.push(`Происхождение: ${origM > 0 ? `+${origM}` : `−${Math.abs(origM)}`}`);
      if (archM) tipParts.push(`Выбор архетипа: ${archM > 0 ? `+${archM}` : `−${Math.abs(archM)}`}`);
      if (subM) tipParts.push(`Выбор субрасы: ${subM > 0 ? `+${subM}` : `−${Math.abs(subM)}`}`);
      if (loyalM) tipParts.push(`Происхождение лоялиста: ${loyalM > 0 ? `+${loyalM}` : `−${Math.abs(loyalM)}`}`);
      if (affM) tipParts.push(`Полк / Орден: ${affM > 0 ? `+${affM}` : `−${Math.abs(affM)}`}`);
      if (hwM) tipParts.push(`Родной мир: ${hwM > 0 ? `+${hwM}` : `−${Math.abs(hwM)}`}`);
      if (aspM) tipParts.push(`Стремления/Предсказание: ${aspM > 0 ? `+${aspM}` : `−${Math.abs(aspM)}`}`);
      if (shM) tipParts.push(`Смещение: ${shM > 0 ? `+${shM}` : `−${Math.abs(shM)}`}`);
      const modBadge = totalMod
        ? `<span class="cg-slot-mod ${totalMod > 0 ? "up" : "down"}" data-tooltip="${esc(tipParts.join(" · "))}">${totalMod > 0 ? `+${totalMod}` : `−${Math.abs(totalMod)}`}</span>`
        : "";
      return { up, shM, modBadge };
    };

    let mainDistributionHtml;
    if (isPB) {
      const pbStateCls = pbLeft < 0 ? "over" : pbLeft === 0 ? "ok" : "warn";
      const pbSlots = CH.map(k => {
        const d = Math.max(POINT_BUY_MIN, Math.min(POINT_BUY_MAX, Number(S.pointBuy?.[k]) || POINT_BUY_MIN));
        const cost = pointBuyCost(d);
        const nextStep = pointBuyStepCost(d);
        const canDec = d > POINT_BUY_MIN;
        const canInc = d < POINT_BUY_MAX && nextStep <= pbLeft;
        const t = tot[k];
        const { up, shM, modBadge } = buildSlotMeta(k);
        const baseDisp = (base[k] || 0) + shM;
        return `<div class="cg-slot full cg-pb-slot ${up > 0 ? "fav" : ""}">
          <span class="ab">${esc(CHARACTERISTICS[k].abbr)}</span>
          <span class="lb">${esc(CHARACTERISTICS[k].label)}</span>
          <span class="eq">
            <em>${baseDisp}</em>${modBadge}<i>+</i>
            <span class="cg-pb-ctrl">
              <button type="button" class="cg-raw cg-pb-btn" data-pb-dec="${k}" ${canDec ? "" : "disabled"} aria-label="Уменьшить">−</button>
              <span class="cg-pb-delta" data-tooltip="Прибавка +${d} · стоимость ${cost} очк.">${d}</span>
              <button type="button" class="cg-raw cg-pb-btn" data-pb-inc="${k}" ${canInc ? "" : "disabled"} data-tooltip="Шаг +1 стоит ${nextStep} очк." aria-label="Увеличить">+${nextStep > 1 ? `<sup>${nextStep}</sup>` : ""}</button>
            </span>
          </span>
          <span class="tt">${t}</span>
          <span class="bn" data-tooltip="Бонус характеристики">${Math.floor(t / 10)}</span>
          ${up > 0 ? `<span class="fv" data-tooltip="Архетип даёт бонус к этой характеристике"><i class="fa-solid fa-star"></i></span>` : ""}
        </div>`;
      }).join("");
      mainDistributionHtml = `<div class="cg-pb-wrap">
        <div class="cg-pb-head">
          <span class="cg-pb-budget ${pbStateCls}"><i class="fa-solid fa-coins"></i>Осталось: <b>${pbLeft}</b> / ${pbBudget}</span>
          <small>+2..+18 = 1 очко · 18→19 = 2 очка · 19→20 = 3 очка (потрачено ${pbSpent})</small>
          <span class="tools">
            <a class="cg-mini" data-act="pb-balance" data-tooltip="Распределить весь бюджет Сборки под архетип"><i class="fa-solid fa-scale-balanced"></i>Сбалансировать</a>
            <a class="cg-mini" data-act="pb-reset" data-tooltip="Сбросить все прибавки на минимум (+2)"><i class="fa-solid fa-eraser"></i>Сброс</a>
          </span>
        </div>
        <div class="cg-slots cg-pb-slots">${pbSlots}</div>
      </div>`;
    } else {
      const sets = S.sets.map((s, si) => `<div class="cg-set ${si === S.active ? "on" : ""}" data-set="${si}">
          <header><b>Набор ${si + 1}</b><span class="sum">Σ ${s.sum}</span><a class="cg-reroll" data-reroll="${si}" data-tooltip="Перебросить набор"><i class="fa-solid fa-rotate"></i></a></header>
          <div class="dice">${s.vals.map((v, i) => `<span class="die ${v >= 16 ? "hi" : v <= 6 ? "lo" : ""}" style="--i:${i}" data-v="${v}">${v}</span>`).join("")}</div>
        </div>`).join("");
      const pool = vals.map((v, i) => i).filter(i => !used.has(i));
      const slots = CH.map(k => {
        const vi = S.assign[k], has = vi != null, t = tot[k];
        const { up, shM, modBadge } = buildSlotMeta(k);
        const baseDisp = (base[k] || 0) + shM;
        return `<div class="cg-slot ${has ? "full" : ""} ${up > 0 ? "fav" : ""}" data-char="${k}">
          <span class="ab">${esc(CHARACTERISTICS[k].abbr)}</span>
          <span class="lb">${esc(CHARACTERISTICS[k].label)}</span>
          <span class="eq"><em>${baseDisp}</em>${modBadge}<i>+</i><span class="cg-val ${has ? "" : "empty"}" ${has ? `draggable="true" data-vi="${vi}"` : ""}>${has ? vals[vi] : "?"}</span></span>
          <span class="tt">${has ? t : "—"}</span>
          <span class="bn" data-tooltip="Бонус характеристики">${has ? Math.floor(t / 10) : ""}</span>
          ${up > 0 ? `<span class="fv" data-tooltip="Архетип даёт бонус к этой характеристике"><i class="fa-solid fa-star"></i></span>` : ""}
        </div>`;
      }).join("");
      mainDistributionHtml = `<div class="cg-sets">${sets}</div>
        <div class="cg-pool-wrap">
          <div class="cg-pool-head"><b>Значения набора ${S.active + 1}</b><small>перетащите на характеристику или кликните значение, затем ячейку</small>
            <span class="tools">
              <a class="cg-mini" data-act="auto-arch" data-tooltip="Лучшие броски — в характеристики, которые усиливает архетип, затем по базе расы"><i class="fa-solid fa-wand-magic-sparkles"></i>Под архетип</a>
              <a class="cg-mini" data-act="auto-order" data-tooltip="По порядку: от WS к Fel по убыванию"><i class="fa-solid fa-arrow-down-wide-short"></i>По порядку</a>
              <a class="cg-mini" data-act="clear" data-tooltip="Снять все значения"><i class="fa-solid fa-eraser"></i>Сброс</a>
            </span></div>
          <div class="cg-pool" data-pool>${pool.length ? pool.map(vi => `<span class="cg-val ${vi === S.armed ? "armed" : ""}" draggable="true" data-vi="${vi}">${vals[vi]}</span>`).join("") : `<span class="cg-pool-empty"><i class="fa-solid fa-check"></i>Все значения разложены</span>`}</div>
        </div>
        <div class="cg-slots">${slots}</div>`;
    }

    const baseNotes = [
      ...(bundle?.summaryLines || []),
      ...(necBundle ? [`${necBundle.dynasty.name} · ${necBundle.subrace.name}${necBundle.echo.id !== "none" ? ` · ${necBundle.echo.name}` : ""}`] : []),
      ...(hwFx?.entry ? [`Родной мир «${hwFx.entry.name}» (${hwFx.entry.modsText}): ${hwFx.entry.featureName}`] : [])
    ];
    const origSummary = baseNotes.length
      ? `<div class="cg-boon ok"><h5><i class="fa-solid fa-sparkles"></i>Учтено в базе</h5><ul class="cg-aspir-notes">${baseNotes.slice(0, 6).map(line => `<li>${esc(line)}</li>`).join("")}</ul></div>`
      : "";
    return `<div class="cg-chars ${!isPB && !S.rolled ? "rolling" : ""}">
      <div class="cg-col">
        ${modeBar}
        ${mainDistributionHtml}
        ${this._charsShiftBlockHtml()}
        ${this._charsRaceSpecialsHtml()}
      </div>
      <aside class="cg-detail center">
        <div class="cg-radar-box big">${radarSVG(base, tot, { size: 260, max: 60 })}</div>
        <div class="cg-legend"><span class="b">база расы, архетипа и стремлений</span><span class="t">${isPB ? "итог Сборки" : "итог с броском"}</span></div>
        <div class="cg-kpis">
          <span><small>Сумма</small><b>${CH.reduce((s, k) => s + tot[k], 0)}</b></span>
          <span><small>Лучшая</small><b>${esc(CHARACTERISTICS[CH.reduce((m, k) => tot[k] > tot[m] ? k : m, CH[0])].abbr)}</b></span>
          <span><small>Слабая</small><b>${esc(CHARACTERISTICS[CH.reduce((m, k) => tot[k] < tot[m] ? k : m, CH[0])].abbr)}</b></span>
        </div>
        <p class="cg-hint">Значения заносятся только в пустые характеристики листа. Влияние: ${this._infValue() ?? "—"} (база расы + 1d5 или бросок архетипа + бонусы) — от него зависят Очки Снаряжения.</p>
        ${origSummary}
      </aside>
    </div>`;
  }
}
