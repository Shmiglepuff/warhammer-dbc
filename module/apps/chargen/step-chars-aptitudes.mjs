// module/apps/chargen/step-chars-aptitudes.mjs
// Этапы VII–VIII мастера создания: Характеристики (бросок 2d10, раскладка, анимация) и Склонности (8 склонностей).

import { CHARACTERISTICS, APTITUDES } from "../../constants/characteristics.mjs";
import { CHAR_APTITUDES, CHAR_COST, SKILL_COST, aptitudeCat, virtueXpModeEnabled } from "../../constants/advancement.mjs";
import { SKILLS_DEF, GROUP_SKILLS_DEF, groupSkillKeyOf } from "../../constants/skills.mjs";
import { SUBRACE_DATA } from "../../constants/races.mjs";
import { esc } from "../../helpers/html.mjs";
import {
  CH, APT_MAX, APT_CHAR_KEYS, APT_SPEC_META, APT_CHAR_ICON, APT_PRESETS,
  POINT_BUY_MIN, POINT_BUY_MAX, pointBuyCost, pointBuyStepCost, pointBuyTotalCost,
  pointBuyBudget, charShiftBudget, applyCharShifts, parseFateRollTable
} from "./constants.mjs";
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
    // 1) Равномерно доводим все характеристики до среднего уровня (до 18)
    let progressed = true;
    while (left > 0 && progressed) {
      progressed = false;
      for (const k of order) {
        if (pb[k] >= 18) continue;
        const step = pointBuyStepCost(pb[k]);
        if (step <= left) {
          pb[k]++;
          left -= step;
          progressed = true;
        }
        if (left <= 0) break;
      }
    }
    // 2) Если бюджет превышает 9×18 (162), добиваем 19–20 по приоритету
    progressed = true;
    while (left > 0 && progressed) {
      progressed = false;
      for (const k of order) {
        if (pb[k] >= POINT_BUY_MAX) continue;
        const step = pointBuyStepCost(pb[k]);
        if (step <= left) {
          pb[k]++;
          left -= step;
          progressed = true;
        }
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
    const hwSkills = this._homeworldFx?.()?.skills;
    if (Array.isArray(hwSkills) && hwSkills.length) rawList.push(...hwSkills);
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
      arch?.isPsyker || S.subKey === "grayman"
      || (S.raceKey === "halfEldar" && S.subKey !== "grayman" && S.halfEldarPsyker && S.halfEldarPsyker !== "none")
      || S.ynnariRevenant || S.psyAwakening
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
      <h4><i class="fa-solid fa-arrows-left-right"></i>Смещение Характеристик <small>до ${limit}× · −5 / +5 (кроме Inf и Cor)</small></h4>
      <div class="cg-shifts-list">${rows}</div>
      <p class="cg-hint">Доступно в обоих режимах («Генерация» и «Сборка»). При лимите 2+ можно смещать одну и ту же характеристику повторно.</p>
    </section>`;
  }

  _charsRaceSpecialsHtml() {
    const S = this.S, parts = [];
    // 1. Бросок стартовой Судьбы расы (напр. Сслит: 1d10: 1-5 → 1, 6-10 → 2)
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
        <p class="cg-hint">Раса определяет Судьбу по таблице, а не от Inf.b${esc(rollNote)}.</p>
      </section>`);
    }
    // 2. Полуэльдар (не Серый Человек): 2× Unnatural (+2) или 1× Unnatural (+4) + Псайкер
    if (S.raceKey === "halfEldar" && S.subKey !== "grayman") {
      const mode = S.halfEldarUnnaturalMode === "one4" ? "one4" : "two2";
      const st0 = S.halfEldarUnnaturalStats?.[0] || "";
      const st1 = S.halfEldarUnnaturalStats?.[1] || "";
      const mkOpts = (cur, other) => CH.map(k =>
        `<option value="${k}" ${cur === k ? "selected" : ""}${other === k ? " disabled" : ""}>${esc(CHARACTERISTICS[k].abbr)} — ${esc(CHARACTERISTICS[k].label)}</option>`
      ).join("");
      parts.push(`<section class="cg-sec cg-he-box">
        <h4><i class="fa-solid fa-yin-yang"></i>Наследие Полуэльдара <small>Cresldarten &amp; Ishnivelehar</small></h4>
        <div class="cg-row"><label>Unnatural</label><div class="cg-pills">
          <a class="cg-pill ${mode === "two2" ? "on" : ""}" data-he-unnat-mode="two2">2 характеристики Unnatural (+2)</a>
          <a class="cg-pill ${mode === "one4" ? "on" : ""}" data-he-unnat-mode="one4">1 характеристика Unnatural (+4)</a>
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
        <p class="cg-hint">Ishnivelehar: Полуэльдар сам решает, обладает ли даром Псайкера (Связанный или Несвязанный).</p>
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

    const modeBar = `<div class="cg-char-mode-bar">
      <button type="button" class="cg-raw cg-char-mode-btn ${!isPB ? "on" : ""}" data-char-mode="roll"><i class="fa-solid fa-dice"></i><span>Генерация (2d10)</span></button>
      <button type="button" class="cg-raw cg-char-mode-btn ${isPB ? "on" : ""}" data-char-mode="pointbuy"><i class="fa-solid fa-sliders"></i><span>Сборка (${pbBudget} очк.)</span></button>
    </div>`;

    const buildSlotMeta = k => {
      const up = (this.arch?.charBonus || {})[k] || (bundle?.resolvedArchMods?.[k] || 0);
      const origM = bundle?.resolvedMods?.[k] || 0;
      const archM = bundle?.resolvedArchMods?.[k] || 0;
      const subM = bundle?.resolvedSubMods?.[k] || 0;
      const hwM = hwCharMods[k] || 0;
      const aspM = aspirCharMods[k] || 0;
      const shM = shiftMods[k] || 0;
      const totalMod = origM + archM + subM + hwM + aspM + shM;
      const tipParts = [];
      if (origM) tipParts.push(`Происхождение: ${origM > 0 ? `+${origM}` : `−${Math.abs(origM)}`}`);
      if (archM) tipParts.push(`Выбор архетипа: ${archM > 0 ? `+${archM}` : `−${Math.abs(archM)}`}`);
      if (subM) tipParts.push(`Выбор субрасы: ${subM > 0 ? `+${subM}` : `−${Math.abs(subM)}`}`);
      if (hwM) tipParts.push(`Родной мир: ${hwM > 0 ? `+${hwM}` : `−${Math.abs(hwM)}`}`);
      if (aspM) tipParts.push(`Стремления/Предсказание: ${aspM > 0 ? `+${aspM}` : `−${Math.abs(aspM)}`}`);
      if (shM) tipParts.push(`Смещение: ${shM > 0 ? `+${shM}` : `−${Math.abs(shM)}`}`);
      const modBadge = totalMod
        ? `<span class="cg-slot-mod ${totalMod > 0 ? "up" : "down"}" data-tooltip="${esc(tipParts.join(" · "))}">${totalMod > 0 ? `+${totalMod}` : `−${Math.abs(totalMod)}`}</span>`
        : "";
      return { up, shM, modBadge };
    };

    let mainDistributionHtml = "";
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
