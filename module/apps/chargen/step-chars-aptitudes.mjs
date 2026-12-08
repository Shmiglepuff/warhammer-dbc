// module/apps/chargen/step-chars-aptitudes.mjs
// Этапы VII–VIII мастера создания: Характеристики (бросок 2d10, раскладка, анимация) и Склонности (8 склонностей).

import { CHARACTERISTICS, APTITUDES } from "../../constants/characteristics.mjs";
import { CHAR_APTITUDES, CHAR_COST, SKILL_COST, aptitudeCat, virtueXpModeEnabled } from "../../constants/advancement.mjs";
import { SKILLS_DEF, GROUP_SKILLS_DEF, groupSkillKeyOf } from "../../constants/skills.mjs";
import { SUBRACE_DATA } from "../../constants/races.mjs";
import { esc } from "../../helpers/html.mjs";
import { CH, APT_MAX, APT_CHAR_KEYS, APT_SPEC_META, APT_CHAR_ICON, APT_PRESETS } from "./constants.mjs";
import { radarSVG } from "./visuals.mjs";

const CAT_RANK = { enemy: 0, neutral: 1, ally: 2 };
const CAT_BADGE = { ally: "Д", neutral: "Н", enemy: "В" };
const KEY_COMBAT_SKILLS = ["dodge", "parry", "awareness", "stealth", "medicae", "techUse", "psyniscience"];

const SKILL_LOOKUP = (() => {
  const map = new Map();
  const norm = s => String(s || "").toLowerCase().replace(/ё/g, "е").replace(/[^a-zа-я0-9]+/g, " ").trim();
  for (const [k, def] of Object.entries(SKILLS_DEF)) {
    map.set(norm(k), k);
    map.set(norm(def.label), k);
  }
  map.set("sleight of hand", "sleightOfHand");
  map.set("tech use", "techUse");
  return map;
})();

function parseSkillEntryToDef(raw) {
  const s = String(raw || "").replace(/[.;]+$/g, "").replace(/\+\d+/, "").trim();
  if (!s) return null;
  const base = s.replace(/\s*\([^)]*\)\s*$/, "").trim();
  const gk = groupSkillKeyOf(base);
  if (gk && GROUP_SKILLS_DEF[gk]) {
    return { key: `g:${gk}`, label: GROUP_SKILLS_DEF[gk].label, def: GROUP_SKILLS_DEF[gk] };
  }
  const nk = base.toLowerCase().replace(/ё/g, "е").replace(/[^a-zа-я0-9]+/g, " ").trim();
  const sk = SKILL_LOOKUP.get(nk);
  if (sk && SKILLS_DEF[sk]) {
    return { key: `s:${sk}`, label: SKILLS_DEF[sk].label, def: SKILLS_DEF[sk] };
  }
  return null;
}

export class CharGenCharsAptitudesMixin {
  _newSets() {
    const b = this.sheet._creationBonusRolls(this.S.raceKey, this._pastKey()) + (Number(SUBRACE_DATA[this.S.subKey]?.bonusRollsAdd) || 0);
    this.S.sets = [this.sheet._rollCharSet(b), this.sheet._rollCharSet(b)];
    this.S.active = 0; this.S.assign = {}; this.S.armed = null; this.S.rolled = false;
  }

  _base() {
    const b = this.sheet._creationCharSum(this.resolved);
    for (const [k, v] of Object.entries(this._loyalOriginMods?.() || {})) b[k] = (b[k] || 0) + v;
    for (const [k, v] of Object.entries(this._affilMods?.() || {})) b[k] = (b[k] || 0) + v;
    for (const [k, v] of Object.entries(this._aspirAndDivCharMods?.() || {})) b[k] = (b[k] || 0) + v;
    const bundle = this._aeldariBundle?.();
    if (bundle) {
      for (const src of [bundle.resolvedMods, bundle.resolvedArchMods, bundle.resolvedSubMods]) {
        for (const [k, v] of Object.entries(src || {})) {
          if (v) b[k] = (b[k] || 0) + v;
        }
      }
    }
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
    const archPickBon = this._aeldariBundle?.()?.resolvedArchMods || {};
    const archWeight = k => (bon[k] || 0) + (archPickBon[k] || 0);
    const order = [...CH].sort((a, b) => (archWeight(b) - archWeight(a)) || ((base[b] || 0) - (base[a] || 0)));
    const idx = vals.map((v, i) => i).sort((a, b) => vals[b] - vals[a]);
    S.assign = {}; order.forEach((k, n) => { S.assign[k] = idx[n]; }); S.armed = null; S.rolled = true;
  }

  /** Стартовые навыки персонажа (из _trainingPlan или полей расы/архетипа) в виде определений SKILLS_DEF/GROUP_SKILLS_DEF. */
  _startingSkillDefs() {
    const rawList = [];
    if (this._trainingPlan?.skillPlan) {
      rawList.push(...(this._trainingPlan.skillPlan.fixed || []));
      if (typeof this._trainingPicks === "function") rawList.push(...(this._trainingPicks().skillPicks || []));
    } else {
      const { race, past, sub, arch } = this.resolved;
      const joined = [race?.skills, past?.skills, sub?.skills, arch?.skills].filter(Boolean).join(", ");
      rawList.push(...joined.split(",").map(s => s.trim()).filter(Boolean));
    }
    const byKey = new Map();
    for (const raw of rawList) {
      const hit = parseSkillEntryToDef(raw);
      if (hit && !byKey.has(hit.key)) byKey.set(hit.key, { ...hit, starting: true });
    }
    return [...byKey.values()];
  }

  /** Навыки для предпросмотра покрытия склонностей: стартовые + ключевые боевые/полевые. */
  _aptPreviewSkills() {
    const out = this._startingSkillDefs();
    const seen = new Set(out.map(x => x.key));
    for (const sk of KEY_COMBAT_SKILLS) {
      const key = `s:${sk}`;
      if (seen.has(key) || !SKILLS_DEF[sk]) continue;
      seen.add(key);
      out.push({ key, label: SKILLS_DEF[sk].label, def: SKILLS_DEF[sk], starting: false });
    }
    return out;
  }

  /** Умный подбор 8 склонностей под архетип, роль (псайкер/техножрец), стартовые навыки и сильнейшие характеристики. */
  _autoAptitudes() {
    const S = this.S, arch = this.arch, tot = this._totals(), base = this._base(), bon = arch?.charBonus || {};
    const isPariah = ["pariah", "stunted"].includes(S.subKey);
    const pastKey = this._pastKey();
    const isPsyker = !isPariah && Boolean(
      arch?.isPsyker || S.ynnariRevenant || S.psyAwakening
      || ["azuriane", "exodite"].includes(S.raceKey)
      || ["azuriane", "exodite"].includes(pastKey)
      || (S.psyPicks?.length > 0)
    );
    const isTech = Boolean(
      arch?.isTechpriest || arch?.race === "mechanicus" || arch?.grantsWarPlate || arch?.grantsImplants || (S.techPicks?.length > 0)
    );
    // Никогда не выдаём «Псайкер» не-псайкерам и Париям автоматически.
    const blocked = new Set(["general"]);
    if (!isPsyker) blocked.add("psyker");

    const eligible = Object.keys(APTITUDES).filter(k => !blocked.has(k));
    const score = Object.fromEntries(eligible.map(k => [k, 0]));
    const bump = (k, pts) => { if (k && k in score) score[k] += pts; };

    if (isPsyker) { bump("psyker", 50); bump("wp", 28); }
    if (isTech) { bump("tech", 45); bump("int", 25); bump("knowledge", 20); }

    for (const [c, v] of Object.entries(bon)) {
      if (v > 0) {
        bump(c, v * 6);
        const pair = CHAR_APTITUDES[c]?.[1];
        if (pair) bump(pair, v * 4);
      }
    }

    for (const sk of this._startingSkillDefs()) {
      bump(sk.def.char, 5);
      if (sk.def.apt2 && sk.def.apt2 !== "general") bump(sk.def.apt2, 6);
    }

    const statVal = c => (tot[c] || base[c] || 0);
    const ranked = [...CH].sort((a, b) => statVal(b) - statVal(a));
    const statW = [16, 12, 8, 5], pairW = [10, 7, 5, 3];
    ranked.slice(0, 4).forEach((c, i) => {
      bump(c, statW[i]);
      const pair = CHAR_APTITUDES[c]?.[1];
      if (pair) bump(pair, pairW[i]);
    });

    bump("defence", 4);

    const picks = [...eligible]
      .sort((a, b) => (score[b] - score[a]) || (statVal(b) - statVal(a)))
      .slice(0, APT_MAX);

    S.aptitudes = picks;
    S.aptSwapSlot = null;
  }

  /** Вычисление живых бейджей синергии для невыбранной склонности. */
  _aptSynergyHtml(candKey, picksArr, swapTarget, previewSkills) {
    const baseArr = picksArr.length >= APT_MAX && swapTarget
      ? picksArr.filter(k => k !== swapTarget)
      : picksArr;
    const before = new Set([...baseArr, "general"]);
    const after = new Set([...baseArr, candKey, "general"]);

    const charJumps = [];
    for (const c of CH) {
      const cBefore = aptitudeCat(before, CHAR_APTITUDES[c]);
      const cAfter = aptitudeCat(after, CHAR_APTITUDES[c]);
      if (CAT_RANK[cAfter] > CAT_RANK[cBefore]) {
        charJumps.push({ abbr: CHARACTERISTICS[c].abbr, cat: cAfter });
      }
    }

    let skillToAlly = 0, skillToNeut = 0;
    for (const sk of previewSkills) {
      if (sk.def.alwaysFriendly) continue;
      const apts = [sk.def.char, sk.def.apt2].filter(Boolean);
      const b = aptitudeCat(before, apts), a = aptitudeCat(after, apts);
      if (CAT_RANK[a] > CAT_RANK[b]) {
        if (a === "ally") skillToAlly++;
        else if (a === "neutral") skillToNeut++;
      }
    }

    const badges = [];
    for (const j of charJumps.slice(0, 2)) {
      badges.push(`<span class="cg-apt-syn ${j.cat}">${esc(j.abbr)}→${CAT_BADGE[j.cat]}</span>`);
    }
    if (skillToAlly > 0) badges.push(`<span class="cg-apt-syn ally">+${skillToAlly} нав.→Д</span>`);
    else if (skillToNeut > 0) badges.push(`<span class="cg-apt-syn neutral">+${skillToNeut} нав.→Н</span>`);

    return badges.length ? `<span class="cg-apt-syns">${badges.join("")}</span>` : "";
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

  // ── VII. Характеристики ──────────────────────────────────────────────────
  _chars() {
    const S = this.S, base = this._base(), tot = this._totals();
    const vals = S.sets[S.active]?.vals || [];
    const used = new Set(Object.values(S.assign).filter(v => v != null));
    const sets = S.sets.map((s, si) => `<div class="cg-set ${si === S.active ? "on" : ""}" data-set="${si}">
        <header><b>Набор ${si + 1}</b><span class="sum">Σ ${s.sum}</span><a class="cg-reroll" data-reroll="${si}" data-tooltip="Перебросить набор"><i class="fa-solid fa-rotate"></i></a></header>
        <div class="dice">${s.vals.map((v, i) => `<span class="die ${v >= 16 ? "hi" : v <= 6 ? "lo" : ""}" style="--i:${i}" data-v="${v}">${v}</span>`).join("")}</div>
      </div>`).join("");
    const pool = vals.map((v, i) => i).filter(i => !used.has(i));
    const aspirCharMods = this._aspirAndDivCharMods?.() || {};
    const bundle = this._aeldariBundle?.() || null;
    const slots = CH.map(k => {
      const vi = S.assign[k], has = vi != null, t = tot[k];
      const up = (this.arch?.charBonus || {})[k] || (bundle?.resolvedArchMods?.[k] || 0);
      const origM = bundle?.resolvedMods?.[k] || 0;
      const archM = bundle?.resolvedArchMods?.[k] || 0;
      const subM = bundle?.resolvedSubMods?.[k] || 0;
      const aspM = aspirCharMods[k] || 0;
      const totalMod = origM + archM + subM + aspM;
      const tipParts = [];
      if (origM) tipParts.push(`Происхождение: ${origM > 0 ? `+${origM}` : `−${Math.abs(origM)}`}`);
      if (archM) tipParts.push(`Выбор архетипа: ${archM > 0 ? `+${archM}` : `−${Math.abs(archM)}`}`);
      if (subM) tipParts.push(`Выбор субрасы: ${subM > 0 ? `+${subM}` : `−${Math.abs(subM)}`}`);
      if (aspM) tipParts.push(`Стремления/Предсказание: ${aspM > 0 ? `+${aspM}` : `−${Math.abs(aspM)}`}`);
      const modBadge = totalMod
        ? `<span class="cg-slot-mod ${totalMod > 0 ? "up" : "down"}" data-tooltip="${esc(tipParts.join(" · "))}">${totalMod > 0 ? `+${totalMod}` : `−${Math.abs(totalMod)}`}</span>`
        : "";
      return `<div class="cg-slot ${has ? "full" : ""} ${up > 0 ? "fav" : ""}" data-char="${k}">
        <span class="ab">${CHARACTERISTICS[k].abbr}</span>
        <span class="lb">${CHARACTERISTICS[k].label}</span>
        <span class="eq"><em>${base[k] || 0}</em>${modBadge}<i>+</i><span class="cg-val ${has ? "" : "empty"}" ${has ? `draggable="true" data-vi="${vi}"` : ""}>${has ? vals[vi] : "?"}</span></span>
        <span class="tt">${has ? t : "—"}</span>
        <span class="bn" data-tooltip="Бонус характеристики">${has ? Math.floor(t / 10) : ""}</span>
        ${up > 0 ? `<span class="fv" data-tooltip="Архетип даёт бонус к этой характеристике"><i class="fa-solid fa-star"></i></span>` : ""}
      </div>`;
    }).join("");
    const origSummary = bundle?.summaryLines?.length
      ? `<div class="cg-boon ok"><h5><i class="fa-solid fa-sparkles"></i>Учтено в базе</h5><ul class="cg-aspir-notes">${bundle.summaryLines.slice(0, 6).map(line => `<li>${esc(line)}</li>`).join("")}</ul></div>`
      : "";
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
        <div class="cg-legend"><span class="b">база расы, архетипа и стремлений</span><span class="t">итог с броском</span></div>
        <div class="cg-kpis">
          <span><small>Сумма</small><b>${CH.reduce((s, k) => s + tot[k], 0)}</b></span>
          <span><small>Лучшая</small><b>${CHARACTERISTICS[CH.reduce((m, k) => tot[k] > tot[m] ? k : m, CH[0])].abbr}</b></span>
          <span><small>Слабая</small><b>${CHARACTERISTICS[CH.reduce((m, k) => tot[k] < tot[m] ? k : m, CH[0])].abbr}</b></span>
        </div>
        <p class="cg-hint">Значения заносятся только в пустые характеристики листа. Влияние: ${this._infValue() ?? "—"} (база расы + 1d5 или бросок архетипа + бонусы) — от него зависят Очки Снаряжения.</p>
        ${origSummary}
      </aside>
    </div>`;
  }

  // ── VIII. Склонности (8 склонностей + «Общее» всегда) ────────────────────
  _aptitudeSummary(previewSkills) {
    const S = this.S, picks = S.aptitudes || [], full = picks.length >= APT_MAX;
    const swapTarget = full ? ((S.aptSwapSlot && picks.includes(S.aptSwapSlot)) ? S.aptSwapSlot : picks[0]) : null;
    const counts = { ally: 0, neutral: 0, enemy: 0 };
    const matrix = CH.map(k => {
      const cat = aptitudeCat(picks, CHAR_APTITUDES[k]);
      counts[cat]++;
      const cost = CHAR_COST[cat][0];
      const badge = CAT_BADGE[cat];
      return `<div class="cg-apt-mrow cat-${cat}" data-tooltip="${esc(CHARACTERISTICS[k].label)}: ${esc(CHAR_APTITUDES[k].map(a => APTITUDES[a]).join(" + "))} · +5 за ${cost} XP">
        <b>${CHARACTERISTICS[k].abbr}</b><span class="cg-apt-cat ${cat}">${badge}</span><em>${cost} XP</em></div>`;
    }).join("");

    const skillCounts = { ally: 0, neutral: 0, enemy: 0 };
    const skillRows = (previewSkills || []).map(sk => {
      const apts = [sk.def.char, sk.def.apt2].filter(Boolean);
      const cat = sk.def.alwaysFriendly ? "ally" : aptitudeCat(picks, apts);
      skillCounts[cat]++;
      const cost = SKILL_COST[cat][0];
      const tip = `${sk.label}${sk.starting ? " (стартовый)" : ""}: ${apts.map(a => APTITUDES[a] || a).join(" + ")} · ранг за ${cost} XP`;
      return `<div class="cg-apt-skrow cat-${cat} ${sk.starting ? "is-start" : ""}" data-tooltip="${esc(tip)}">
        <span>${sk.starting ? `<i class="fa-solid fa-star"></i>` : ""}${esc(sk.label)}</span>
        <span class="cg-apt-cat ${cat}">${CAT_BADGE[cat]}</span>
      </div>`;
    }).join("");

    const chips = picks.map(k => {
      const isArmed = S.aptSwapSlot === k;
      const isNextSwap = full && !S.aptSwapSlot && k === swapTarget;
      const tip = full
        ? (isArmed ? "Выбран слот для замены — кликните любую карточку слева" : "Клик — выбрать для замены; ✕ — снять")
        : "Клик по ✕ — снять склонность";
      return `<span class="cg-apt-chip ${isArmed ? "swap-armed" : ""} ${isNextSwap ? "swap-next" : ""}" data-apt-swap="${k}" data-tooltip="${esc(tip)}">
        <span>${esc(APTITUDES[k] || k)}</span>
        <a class="cg-apt-chip-x" data-apt-rm="${k}" data-tooltip="Снять"><i class="fa-solid fa-xmark"></i></a>
      </span>`;
    }).join("");

    const virtueNote = virtueXpModeEnabled() && S.align === "loyalist" && !this._noAlign()
      ? `<div class="cg-boon warn cg-apt-virtue-note"><h5><i class="fa-solid fa-scale-balanced"></i>Режим Добродетели</h5>
        <p>В мире включена покупка Характеристик и Талантов по Добродетели (Книга Трона). Склонности по-прежнему определяют цены Навыков.</p></div>`
      : "";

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
        ${chips || `<span class="cg-hint">Выберите 8 склонностей слева, пресет или нажмите «Под архетип».</span>`}
      </div>
      ${full && swapTarget ? `<p class="cg-hint cg-apt-swap-hint"><i class="fa-solid fa-arrows-rotate"></i> Лимит 8/8: клик по новой карточке заменит <b>«${esc(APTITUDES[swapTarget] || swapTarget)}»</b> (кликните чип выше, чтобы выбрать другой слот).</p>` : ""}
      ${virtueNote}
      <h5>Цена характеристик (+5)</h5>
      <div class="cg-apt-matrix">${matrix}</div>
      <h5>Покрытие навыков <em>Д ${skillCounts.ally} · Н ${skillCounts.neutral} · В ${skillCounts.enemy}</em></h5>
      <div class="cg-apt-skills">${skillRows}</div>
      <p class="cg-hint">★ — стартовые навыки персонажа; остальные — ключевые боевые и полевые. 2 совпадения — Дружественная (100 XP), 1 — Нейтральная (250 XP), 0 — Враждебная (500 XP).</p>
    </aside>`;
  }

  _aptitudesStep() {
    const S = this.S, picksArr = S.aptitudes || [], picks = new Set(picksArr), full = picks.size >= APT_MAX;
    const swapTarget = full ? ((S.aptSwapSlot && picks.has(S.aptSwapSlot)) ? S.aptSwapSlot : picksArr[0]) : null;
    const previewSkills = this._aptPreviewSkills();
    const tot = this._totals(), base = this._base(), bon = this.arch?.charBonus || {};

    const presetsHtml = APT_PRESETS.map(p => {
      const active = picks.size === p.apts.length && p.apts.every(a => picks.has(a));
      const tip = `${p.label}: ${p.apts.map(a => APTITUDES[a] || a).join(", ")}`;
      return `<button type="button" class="cg-raw cg-apt-preset ${active ? "on" : ""}" data-apt-preset="${esc(p.key)}" data-tooltip="${esc(tip)}">
        <i class="fa-solid ${p.icon}"></i><span>${esc(p.label)}</span></button>`;
    }).join("");

    const charCards = APT_CHAR_KEYS.map(k => {
      const on = picks.has(k);
      const val = tot[k] || base[k] || 0;
      const fav = (bon[k] || 0) > 0;
      const pair = CHAR_APTITUDES[k]?.[1];
      const syns = on ? "" : this._aptSynergyHtml(k, picksArr, swapTarget, previewSkills);
      const tip = !on && full && swapTarget ? `Клик заменит «${APTITUDES[swapTarget] || swapTarget}»` : "";
      return `<a class="cg-apt-card ${on ? "on" : ""} ${!on && full ? "swap-ready" : ""} ${fav ? "fav" : ""}" data-apt="${k}" ${tip ? `data-tooltip="${esc(tip)}"` : ""}>
        <span class="cg-apt-ico"><i class="fa-solid ${APT_CHAR_ICON[k] || "fa-circle"}"></i></span>
        <span class="cg-apt-tx">
          <b>${esc(CHARACTERISTICS[k]?.label || APTITUDES[k])}${fav ? ` <i class="fa-solid fa-star cg-apt-star" data-tooltip="Усилена архетипом"></i>` : ""}</b>
          <small>${CHARACTERISTICS[k]?.abbr || k.toUpperCase()}${val ? ` · ${val}` : ""}${pair ? ` · пара: ${esc(APTITUDES[pair])}` : ""}</small>
          ${syns}
        </span>
        <span class="cg-apt-chk"><i class="fa-solid ${on ? "fa-check" : (full ? "fa-arrows-rotate" : "fa-check")}"></i></span>
      </a>`;
    }).join("");

    const specCards = APT_SPEC_META.map(m => {
      const on = picks.has(m.key);
      const syns = on ? "" : this._aptSynergyHtml(m.key, picksArr, swapTarget, previewSkills);
      const tip = !on && full && swapTarget ? `Клик заменит «${APTITUDES[swapTarget] || swapTarget}»` : "";
      return `<a class="cg-apt-card ${on ? "on" : ""} ${!on && full ? "swap-ready" : ""}" data-apt="${m.key}" ${tip ? `data-tooltip="${esc(tip)}"` : ""}>
        <span class="cg-apt-ico"><i class="fa-solid ${m.icon}"></i></span>
        <span class="cg-apt-tx">
          <b>${esc(APTITUDES[m.key])}</b>
          <small>${esc(m.hint)}</small>
          ${syns}
        </span>
        <span class="cg-apt-chk"><i class="fa-solid ${on ? "fa-check" : (full ? "fa-arrows-rotate" : "fa-check")}"></i></span>
      </a>`;
    }).join("");

    return `<div class="cg-split cg-apt-layout"><div class="cg-col">
      <div class="cg-gear-intro cg-apt-intro"><i class="fa-solid fa-compass-drafting"></i><div>
        <b>Склонности развития (корбук, стр. 23–24)</b>
        <p>Выберите ровно <b>8 склонностей</b> («Общее» есть у каждого персонажа 9-й). При 8/8 клик по любой карточке заменяет старейший или выделенный слот за 1 клик.</p>
      </div><div class="cg-apt-actions">
        <button type="button" class="cg-raw cg-tool" data-act="apt-auto" data-tooltip="Подобрать 8 склонностей под архетип, навыки и сильнейшие характеристики"><i class="fa-solid fa-wand-magic-sparkles"></i><span>Под архетип</span></button>
        <button type="button" class="cg-raw cg-tool" data-act="apt-clear" data-tooltip="Сбросить выбранные склонности"><i class="fa-solid fa-eraser"></i></button>
      </div></div>
      <div class="cg-apt-presets"><span class="cg-apt-presets-lbl">Профили:</span>${presetsHtml}</div>
      <section class="cg-sec"><h4><i class="fa-solid fa-chart-simple"></i>Склонности характеристик <small>${APT_CHAR_KEYS.filter(k => picks.has(k)).length} выбрано</small></h4>
        <div class="cg-apt-grid">${charCards}</div></section>
      <section class="cg-sec"><h4><i class="fa-solid fa-wand-magic-sparkles"></i>Склонности специализаций <small>${APT_SPEC_META.filter(m => picks.has(m.key)).length} выбрано</small></h4>
        <div class="cg-apt-grid">${specCards}</div></section>
    </div>${this._aptitudeSummary(previewSkills)}</div>`;
  }
}
