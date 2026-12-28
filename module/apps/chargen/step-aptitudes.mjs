// module/apps/chargen/step-aptitudes.mjs
// Этап VIII мастера создания: Склонности (подбор под архетип, синергия, предпросмотр навыков, рендер).

import { CHARACTERISTICS, APTITUDES, aptitudeKey } from "../../constants/characteristics.mjs";
import { CHAR_APTITUDES, CHAR_COST, SKILL_COST, aptitudeCat, virtueXpModeEnabled } from "../../constants/advancement.mjs";
import { SKILLS_DEF, GROUP_SKILLS_DEF, groupSkillKeyOf } from "../../constants/skills.mjs";
import { isNecronRace } from "../../constants/necrons/chargen.mjs";
import { esc } from "../../helpers/html.mjs";
import { CH, APT_MAX, APT_CHAR_KEYS, APT_SPEC_META, APT_CHAR_ICON, APT_PRESETS } from "./constants.mjs";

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

export class CharGenAptitudesMixin {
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
    const S = this.S, arch = this.arch, tot = this._totals(), base = this._base();
    const bon = { ...(arch?.charBonus || {}) };
    for (const [k, v] of Object.entries(this._aeldariBundle?.()?.resolvedArchMods || {})) {
      if (v) bon[k] = (bon[k] || 0) + v;
    }
    const isPariah = ["pariah", "stunted"].includes(S.subKey);
    const isNec = isNecronRace(S.raceKey);
    const pastKey = this._pastKey();
    const isPsyker = !isPariah && !isNec && Boolean(
      arch?.isPsyker || S.subKey === "grayman"
      || (S.raceKey === "halfEldar" && S.subKey !== "grayman" && S.halfEldarPsyker && S.halfEldarPsyker !== "none")
      || S.ynnariRevenant || S.psyAwakening
      || ["azuriane", "exodite"].includes(S.raceKey)
      || ["azuriane", "exodite"].includes(pastKey)
      || (S.psyPicks?.length > 0)
    );
    const isTech = Boolean(
      arch?.isTechpriest || arch?.isCryptek || arch?.race === "mechanicus" || arch?.grantsWarPlate || arch?.grantsImplants || (S.techPicks?.length > 0)
    );
    const blocked = new Set(["general"]);
    if (!isPsyker || isNec) blocked.add("psyker");

    const eligible = Object.keys(APTITUDES).filter(k => !blocked.has(k));
    const score = Object.fromEntries(eligible.map(k => [k, 0]));
    const bump = (k, pts) => { if (k && k in score) score[k] += pts; };

    if (isNec) {
      const necBundle = this._necronBundle?.();
      for (const a of (arch?.recommendedAptitudes || [])) bump(aptitudeKey(a) || a, 120);
      for (const a of (necBundle?.aptitudes || [])) bump(aptitudeKey(a) || String(a).toLowerCase(), 110);
    }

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

  _aptitudeSummary(previewSkills) {
    const S = this.S, picks = S.aptitudes || [], full = picks.length >= APT_MAX;
    const swapTarget = full ? ((S.aptSwapSlot && picks.includes(S.aptSwapSlot)) ? S.aptSwapSlot : picks[0]) : null;
    const counts = { ally: 0, neutral: 0, enemy: 0 };
    const eldChars = S.subKey === "eldanar" ? new Set(S.eldanarFriendlyChars || []) : null;
    const eldSkills = S.subKey === "eldanar" ? new Set(S.eldanarFriendlySkills || []) : null;
    const matrix = CH.map(k => {
      const cat = eldChars?.has(k) ? "ally" : aptitudeCat(picks, CHAR_APTITUDES[k]);
      counts[cat]++;
      const cost = CHAR_COST[cat][0];
      const badge = CAT_BADGE[cat];
      return `<div class="cg-apt-mrow cat-${cat}" data-tooltip="${esc(CHARACTERISTICS[k].label)}: ${esc(CHAR_APTITUDES[k].map(a => APTITUDES[a]).join(" + "))}${eldChars?.has(k) ? " · Дружественная (Эльданар)" : ""} · +5 за ${cost} XP">
        <b>${CHARACTERISTICS[k].abbr}</b><span class="cg-apt-cat ${cat}">${badge}</span><em>${cost} XP</em></div>`;
    }).join("");

    const skillCounts = { ally: 0, neutral: 0, enemy: 0 };
    const skillRows = (previewSkills || []).map(sk => {
      const apts = [sk.def.char, sk.def.apt2].filter(Boolean);
      const rawSkKey = sk.key.replace(/^[sg]:/, "");
      const cat = (sk.def.alwaysFriendly || eldSkills?.has(rawSkKey)) ? "ally" : aptitudeCat(picks, apts);
      skillCounts[cat]++;
      const cost = SKILL_COST[cat][0];
      const tip = `${sk.label}${sk.starting ? " (стартовый)" : ""}: ${apts.map(a => APTITUDES[a] || a).join(" + ")}${eldSkills?.has(rawSkKey) ? " · Дружественный (Эльданар)" : ""} · ранг за ${cost} XP`;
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
        <p>В мире включён режим Добродетели (Книга Трона): цены Характеристик, Навыков и Талантов определяются выбранной Добродетелью. Склонности сохраняются на листе как справочные.</p></div>`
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

  _eldanarFriendlyPickerHtml() {
    const S = this.S;
    if (S.subKey !== "eldanar") return "";
    const chSel = new Set(S.eldanarFriendlyChars || []);
    const skSel = new Set(S.eldanarFriendlySkills || []);
    const charChips = CH.map(k => {
      const on = chSel.has(k), locked = !on && chSel.size >= 3;
      return `<button type="button" class="cg-eld-chip ${on ? "on" : ""} ${locked ? "locked" : ""}" data-eld-char="${k}" ${locked ? "disabled" : ""}>${esc(CHARACTERISTICS[k]?.abbr || k)} — ${esc(CHARACTERISTICS[k]?.label || k)}</button>`;
    }).join("");
    const allSkills = [
      ...Object.entries(SKILLS_DEF).map(([k, d]) => ({ key: k, label: d.label })),
      ...Object.entries(GROUP_SKILLS_DEF).filter(([, d]) => !d.alwaysFriendly).map(([k, d]) => ({ key: k, label: d.label }))
    ].sort((a, b) => a.label.localeCompare(b.label, "ru"));
    const skillChips = allSkills.map(s => {
      const on = skSel.has(s.key), locked = !on && skSel.size >= 6;
      return `<button type="button" class="cg-eld-chip ${on ? "on" : ""} ${locked ? "locked" : ""}" data-eld-skill="${esc(s.key)}" ${locked ? "disabled" : ""}>${esc(s.label)}</button>`;
    }).join("");
    return `<section class="cg-sec"><h4><i class="fa-solid fa-star-of-life"></i>Кровь Эльданеша (Эльданар) · Дружественное обучение</h4>
      <p class="cg-hint">Выберите <b>3 Характеристики (${chSel.size}/3)</b> и <b>6 Навыков (${skSel.size}/6)</b>, которые всегда будут Дружественными при развитии.</p>
      <h5>Характеристики <em>${chSel.size} / 3</em></h5>
      <div class="cg-eld-grid">${charChips}</div>
      <h5>Навыки <em>${skSel.size} / 6</em></h5>
      <div class="cg-eld-grid">${skillChips}</div></section>`;
  }

  _aptitudesStep() {
    const S = this.S, picksArr = S.aptitudes || [], picks = new Set(picksArr), full = picks.size >= APT_MAX;
    const swapTarget = full ? ((S.aptSwapSlot && picks.has(S.aptSwapSlot)) ? S.aptSwapSlot : picksArr[0]) : null;
    const previewSkills = this._aptPreviewSkills();
    const tot = this._totals(), base = this._base();
    const bon = { ...(this.arch?.charBonus || {}) };
    for (const [k, v] of Object.entries(this._aeldariBundle?.()?.resolvedArchMods || {})) {
      if (v) bon[k] = (bon[k] || 0) + v;
    }
    const isPariah = S.subKey === "pariah" || S.subKey === "stunted";
    const isNec = isNecronRace(S.raceKey);
    const noPsy = isPariah || isNec;
    const noPsyTip = isNec ? "Недоступно для Некронов (Бездушная Оболочка)" : "Недоступно для Парии / Урезанного";

    const presetsHtml = APT_PRESETS.map(p => {
      const blockedPreset = noPsy && p.key === "psyker";
      const active = !blockedPreset && picks.size === p.apts.length && p.apts.every(a => picks.has(a));
      const tip = blockedPreset
        ? noPsyTip
        : `${p.label}: ${p.apts.map(a => APTITUDES[a] || a).join(", ")}`;
      return `<button type="button" class="cg-raw cg-apt-preset ${active ? "on" : ""} ${blockedPreset ? "is-disabled" : ""}" data-apt-preset="${esc(p.key)}"${blockedPreset ? " disabled" : ""} data-tooltip="${esc(tip)}">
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
      const locked = noPsy && m.key === "psyker";
      const on = !locked && picks.has(m.key);
      const syns = (on || locked) ? "" : this._aptSynergyHtml(m.key, picksArr, swapTarget, previewSkills);
      const tip = locked
        ? noPsyTip
        : (!on && full && swapTarget ? `Клик заменит «${APTITUDES[swapTarget] || swapTarget}»` : "");
      return `<a class="cg-apt-card ${on ? "on" : ""} ${!on && !locked && full ? "swap-ready" : ""} ${locked ? "is-disabled" : ""}" data-apt="${m.key}"${locked ? ` aria-disabled="true" style="opacity:.45;cursor:not-allowed;"` : ""} ${tip ? `data-tooltip="${esc(tip)}"` : ""}>
        <span class="cg-apt-ico"><i class="fa-solid ${locked ? "fa-lock" : m.icon}"></i></span>
        <span class="cg-apt-tx">
          <b>${esc(APTITUDES[m.key])}</b>
          <small>${esc(locked ? (isNec ? "Заблокировано (Бездушная Оболочка)" : "Заблокировано субрасой") : m.hint)}</small>
          ${syns}
        </span>
        <span class="cg-apt-chk"><i class="fa-solid ${locked ? "fa-ban" : on ? "fa-check" : (full ? "fa-arrows-rotate" : "fa-check")}"></i></span>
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
      ${this._eldanarFriendlyPickerHtml()}
    </div>${this._aptitudeSummary(previewSkills)}</div>`;
  }
}
