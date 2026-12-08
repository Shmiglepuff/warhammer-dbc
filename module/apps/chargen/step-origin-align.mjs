// module/apps/chargen/step-origin-align.mjs
// Этапы I–III мастера создания: Происхождение (раса/субраса/Дом Навигатора/Прошлое),
// Мировоззрение / Пути / Добродетель / Происхождение лоялиста, Архетип / Легион / Liber Noctis.

import { RACES, RACE_GROUPS, SUBRACES, SUBRACE_DATA } from "../../constants/races.mjs";
import { CHARACTERISTICS } from "../../constants/characteristics.mjs";
import { LEGIONS, getLegion } from "../../constants/legions.mjs";
import { nlOrigin, originsFor } from "../../nightlords/chargen.mjs";
import { AZURIANE_PATHS, PATH_GRADES, PATH_GRADE_ORDER } from "../../constants/aeldari-paths.mjs";
import { PATH_BOOK } from "../../constants/aeldari-path-book.mjs";
import { ruTalentString, ruTalentEntry, ruTraitEntry, ruGearString, displayName } from "../../sheets/character/shared.mjs";
import { GROUP_SKILL_SPECIALTIES, ruSpecialty } from "../../constants/skills.mjs";
import { HOMEWORLDS } from "../../constants/homeworlds.mjs";
import { LOYAL_VIRTUES } from "../../constants/imperial-faith.mjs";
import { NAVIGATOR_HOUSES, NAVIGATOR_MUTATION_BY_KEY } from "../../constants/navigator-houses.mjs";
import {
  SPLICE_ADAPTATIONS, SPLICE_GROUP_BY_KEY, SPLICE_UNNATURAL_STATS,
  SPLICE_UNNATURAL_META, SPLICE_MAX_EXTRAS, computeSpliceSummary, spliceResolvedTraits
} from "../../constants/splice-adaptations.mjs";
import { chargenIcon, subraceIconKey } from "../../constants/chargen-iconography.mjs";
import { MINDSETS, LOYALIST_ORIGINS, originByKey, AFFILIATIONS, affilKindFor, affilEntry } from "../../loyalists/throne.mjs";
import {
  isAeldariBranch, effectiveAeldariBranch, EXODITE_MAIDEN_WORLDS,
  checkDrukhariOriginRestrictions, resolveChoicePicks
} from "../../constants/aeldari-chargen.mjs";
import { AELDARI_WORLDS, AELDARI_CORSAIR_BANDS } from "../../constants/aeldari-origins.mjs";
import {
  DRUKHARI_DISTRICTS, DRUKHARI_KABALS, DRUKHARI_WYCH_CULTS, DRUKHARI_COVENS
} from "../../constants/drukhari-factions.mjs";
import { HARLEQUIN_MASQUES, HARLEQUIN_ROLE_MASKS } from "../../constants/harlequin-masques.mjs";
import { esc } from "../../helpers/html.mjs";
import {
  CH, STEPS, RACE_LOOK, ALIGNS, archetypesFor, inheritedSubracesOf, archGroupOf, walksPaths,
  PATH_GROUP_ICON, PATH_GROUP_COLOR, PATH_STEP_COST, pathStepsUsed,
  requiredPathKeys, RACE_FACTS, pointBuyBudget, charShiftBudget
} from "./constants.mjs";
import { filterRemovedTraits } from "../../sheets/character/creation/race-legion.mjs";
import { sysPath, archIcon, radarSVG, sparkBars, medal } from "./visuals.mjs";

function fmtSigned(v) {
  return v > 0 ? `+${v}` : `−${Math.abs(v)}`;
}

function shortSnippet(text, maxLen = 135) {
  const s = String(text || "").replace(/\s+/g, " ").trim();
  if (s.length <= maxLen) return s;
  return `${s.slice(0, maxLen - 1).trim()}…`;
}

function renderChoicePickersHtml(specs = [], picksMap = {}, dataAttr = "ael-pick", { solarBrother = "", title = "" } = {}) {
  if (!Array.isArray(specs) || !specs.length) return "";
  const resolved = resolveChoicePicks(specs, picksMap);
  const chosenById = new Map();
  for (const [k, arr] of Object.entries(resolved.picks)) chosenById.set(k, new Set(arr));

  const groups = specs.map(spec => {
    if (spec.kind === "preset") {
      const rawPick = picksMap?.[spec.id] ?? solarBrother ?? "";
      const activeId = Array.isArray(rawPick) ? (rawPick[0] || "") : String(rawPick || "");
      const need = !(spec.options || []).some(o => o.id === activeId);
      const btns = (spec.options || []).map(opt => {
        const on = activeId === opt.id;
        return `<a class="cg-sub cg-ael-brother ${on ? "on" : ""}" data-solar-brother="${esc(opt.id)}">
          <span class="cg-subhead"><b>${esc(opt.label)}</b>${on ? `<em>Выбрано</em>` : ""}</span>
          ${opt.short ? `<small>${esc(opt.short)}</small>` : ""}
        </a>`;
      }).join("");
      return `<div class="cg-ael-pick-group ${need ? "need" : ""}">
        <span class="cg-ael-pick-lbl"><i class="fa-solid fa-sun"></i>${esc(spec.source ? `${spec.source}: ${spec.label}` : spec.label)}</span>
        <div class="cg-ael-brothers">${btns}</div>
      </div>`;
    }

    const count = spec.count || 1;
    const rawArr = picksMap?.[spec.id];
    const curArr = Array.isArray(rawArr) ? rawArr : (rawArr ? [rawArr] : []);
    const forbidden = spec.distinctFrom ? (chosenById.get(spec.distinctFrom) || new Set()) : new Set();
    const got = resolved.picks[spec.id]?.length || 0;
    const need = got < count;

    const selects = Array.from({ length: count }, (_, slot) => {
      const cur = String(curArr[slot] || "");
      const takenHere = new Set(curArr.filter((v, j) => j !== slot && v));
      const opts = (spec.pool || []).map(st => {
        const blocked = (forbidden.has(st) || takenHere.has(st)) && st !== cur;
        const ch = CHARACTERISTICS[st];
        const lbl = ch ? `${ch.abbr} — ${ch.label}` : st.toUpperCase();
        return `<option value="${esc(st)}" ${cur === st ? "selected" : ""}${blocked ? " disabled" : ""}>${esc(lbl)}</option>`;
      }).join("");
      return `<select data-${dataAttr}="${esc(spec.id)}:${slot}">
        <option value="">— выберите —</option>${opts}
      </select>`;
    }).join("");

    const headText = spec.source && !title ? `${spec.source}: ${spec.label}` : spec.label;
    return `<div class="cg-ael-pick-group ${need ? "need" : ""}">
      <span class="cg-ael-pick-lbl"><i class="fa-solid fa-sliders"></i>${esc(headText)} <em>${got}/${count}</em></span>
      <div class="cg-ael-pick-row">${selects}</div>
    </div>`;
  }).join("");

  return `<div class="cg-orig-pick cg-ael-picks">${title ? `<h5><i class="fa-solid fa-sliders"></i>${esc(title)}</h5>` : ""}${groups}</div>`;
}

export class CharGenOriginAlignMixin {
  // ── I. Происхождение ─────────────────────────────────────────────────────
  _origin() {
    const S = this.S, r = this.race;
    const groups = RACE_GROUPS.map(g => `<a class="cg-chip ${g.label === S.group ? "on" : ""}" data-group="${esc(g.label)}">${esc(g.label)}<em>${g.races.filter(k => RACES[k]).length}</em></a>`).join("");
    const cards = (RACE_GROUPS.find(g => g.label === S.group)?.races || []).filter(k => RACES[k]).map(k => {
      const x = RACES[k], na = archetypesFor(k).length;
      const look = x.chars ? sparkBars(x.chars)
        : x.pastRaces ? `<span class="cg-pasts" data-tooltip="Характеристики — от Прошлого">${x.pastRaces.map(p => medal(p, "xxs")).join("")}</span>`
        : `<small class="cg-note">—</small>`;
      return `<a class="cg-card cg-race ${k === S.raceKey ? "on" : ""}" data-race="${k}" style="--mc:${RACE_LOOK[k]?.c || "#9dffc9"}">
        ${medal(k)}<b>${esc(x.label)}</b>${look}
        <span class="cg-race-tags">${x.size ? `<span class="cg-tag">Разм. ${x.size > 0 ? "+" : ""}${x.size}</span>` : ""}${x.pastRaces ? `<span class="cg-tag past">прошлое</span>` : ""}<span class="cg-tag" data-tooltip="Доступно архетипов"><i class="fa-solid fa-user-shield"></i>${na}</span></span>
      </a>`;
    }).join("");
    const { past: pastR, sub } = this.resolved;
    const bundle = this._aeldariBundle();
    const statSrc = r?.chars ? r : pastR; // откуда характеристики/навыки
    const base = this.sheet._creationCharSum({ race: r, past: pastR, sub });
    for (const [k, v] of Object.entries(bundle?.resolvedSubMods || {})) {
      if (v) base[k] = (base[k] || 0) + v;
    }
    const traitChip = t => `<span class="cg-trait" data-tooltip="${esc(t.benefit || "")}">${esc(String(t.name).split(" / ").pop())}</span>`;
    const displayRaceTraits = S.raceKey === "splice"
      ? spliceResolvedTraits(r?.traits || [], { base: S.spliceBase, extras: S.spliceExtras, unnatural: S.spliceUnnatural })
      : filterRemovedTraits(r?.traits || [], sub);
    const traits = displayRaceTraits.map(traitChip).join("");
    const pastTraits = (pastR?.traits || []).map(traitChip).join("");
    const subTraits = (sub?.traits || []).map(traitChip).join("");
    const subs = inheritedSubracesOf(S.raceKey, S.ynnariPast, S.harlequinPast).filter(k => SUBRACES[k]);
    const isInheritedSub = S.raceKey === "ynnari" || S.raceKey === "harlequin";
    const modTags = d => Object.entries(d?.charMods || {}).map(([c, v]) => `<span class="cg-tag ${v > 0 ? "up" : "down"}">${CHARACTERISTICS[c]?.abbr || c} ${v > 0 ? "+" : ""}${v}</span>`).join("");
    const subChoicePicker = bundle?.subChoiceSpecs?.length
      ? renderChoicePickersHtml(bundle.subChoiceSpecs, S.subCharPicks, "sub-pick", { title: `${sub?.label || "Субраса"}: выбор характеристик` })
      : "";
    const subXpCost = Math.max(0, Number(sub?.cost) || 0);
    const startXpVal = Math.max(0, Number(S.xpStart) || 0);
    const xpShort = subXpCost > 0 && startXpVal < subXpCost;
    const xpPresets = [0, 1000, 2500, 3000, 6000, 9000, 12000, 20000];
    const xpBarHtml = `<div class="cg-sec cg-xp-sec">
      <h4><i class="fa-solid fa-coins"></i>Стартовый опыт кампании (XP) <small>влияет на субрасу, Шаги Путей и таланты «Смелости»</small></h4>
      <div class="cg-xp-bar">
        <label class="cg-xp-field"><span>Стартовый XP</span><input type="number" class="cg-xp-input" data-xp-start value="${startXpVal}" min="0" step="100"/></label>
        <div class="cg-pills cg-xp-presets">${xpPresets.map(v => `<a class="cg-pill ${startXpVal === v ? "on" : ""}" data-xp-preset="${v}">${v}</a>`).join("")}</div>
      </div>
      ${subXpCost > 0 ? `<div class="cg-boon ${xpShort ? "warn" : "ok"} cg-sub-xp-box">
        <h5><i class="fa-solid ${xpShort ? "fa-triangle-exclamation" : "fa-circle-check"}"></i>Субраса «${esc(sub?.label || SUBRACES[S.subKey] || S.subKey)}»: −${subXpCost} XP</h5>
        <p>${xpShort
          ? `Стартовый опыт (${startXpVal} XP) меньше цены субрасы (${subXpCost} XP). Можно продолжить по решению ГМа (доступный опыт уйдёт в минус) или поднять стартовый XP.`
          : `После вычета цены субрасы останется свободно <b>${startXpVal - subXpCost} XP</b>.`}</p>
        ${xpShort ? `<div class="cg-xp-fix"><a class="cg-pill on" data-xp-preset="${subXpCost}"><i class="fa-solid fa-arrow-up"></i>Установить стартовый XP = ${subXpCost}</a></div>` : ""}
      </div>` : ""}
      ${walksPaths(S) ? `<p class="cg-hint"><i class="fa-solid fa-route"></i> Стартовых Шагов Путей Азуриан при ${startXpVal} XP: <b>${this._pathStepBudget()}</b> (4 базовых + ${this._pathStepBudget() - 4} за стартовый XP).</p>` : ""}
    </div>`;
    const subCards = subs.length ? `<div class="cg-sec"><h4><i class="fa-solid fa-code-branch"></i>${isInheritedSub ? "Субраса (от Прошлого)" : "Субраса"} <small>необязательно · стоит опыта</small></h4>
      <div class="cg-subs">
        <a class="cg-sub ${!S.subKey ? "on" : ""}" data-sub=""><b>Без субрасы</b><small>Чистая линия своей расы</small></a>
        ${subs.map(k => {
          const d = SUBRACE_DATA[k];
          const hqMandrakeNote = S.raceKey === "harlequin" && k === "mandrake"
            ? `<span class="cg-tag up">требуется Маска Разбитого Миража</span>` : "";
          return `<a class="cg-sub ${S.subKey === k ? "on" : ""}" data-sub="${esc(k)}">
          <span class="cg-subhead">${chargenIcon(subraceIconKey(k), SUBRACES[k])}<b>${esc(SUBRACES[k])}</b>${d?.cost ? `<em>${d.cost} XP</em>` : ""}${d?.god ? `<em class="god">${esc(d.god)}</em>` : ""}</span>
          ${modTags(d) || hqMandrakeNote ? `<span class="cg-subtags">${modTags(d)}${hqMandrakeNote}</span>` : ""}
          <small data-tooltip="${esc(d?.effect || "")}">${esc(d?.effect || "")}</small></a>`;
        }).join("")}
      </div>${subChoicePicker}</div>` : "";
    const aelToggles = this._aeldariCampaignTogglesHtml();
    const house = this.navigatorHouse;
    const houseSection = S.subKey === "navigator" ? `<div class="cg-sec cg-navigator-houses"><h4><i class="fa-solid fa-eye"></i>Дом Навис Нобилитэ <small>обязательно · Книга Пустоты, стр. 179–180</small></h4>
      <div class="cg-subs">${Object.values(NAVIGATOR_HOUSES).map(h => `<a class="cg-sub cg-nav-house ${S.navigatorHouse === h.key ? "on" : ""}" data-nav-house="${h.key}">
        <span class="cg-subhead"><b>${esc(h.name)}</b><em>${h.randomMutations ? `${h.randomMutations} случ. мутац.` : "мутация на выбор"}</em></span>
        <small>${esc(h.description)}</small></a>`).join("")}</div>
      ${house ? `<div class="cg-nav-house-detail"><b>${esc(house.title)}</b><p>${esc([
        ...(house.talents || []).map(t => ruTalentString(t)),
        ...(house.skills || []).map(s => this.sheet._ruSkills(s)),
        ...(house.navigatorPowers || []).map(p => `${displayName(p)}${house.navigatorPowerTestMods?.[p] ? ` (+${house.navigatorPowerTestMods[p]} к применению)` : ""}`),
        house.corruption ? `${house.corruption} Порчи` : ""
      ].filter(Boolean).join(" · "))}</p></div>` : ""}
      ${house?.mutationChoices ? `<div class="cg-nav-mutations"><h5>Стартовая мутация — выберите одну</h5><div class="cg-subs">${house.mutationChoices.map(key => {
        const m = NAVIGATOR_MUTATION_BY_KEY[key];
        return `<a class="cg-sub cg-nav-mutation ${S.navigatorMutation === key ? "on" : ""}" data-nav-mutation="${key}"><b>${esc(m.name)}</b><small>${esc(m.text)}</small></a>`;
      }).join("")}</div></div>` : ""}
    </div>` : "";
    const pastKey = S.raceKey === "ynnari" ? "ynnariPast" : S.raceKey === "harlequin" ? "harlequinPast" : "";
    const pastNote = r?.chars ? "обязательно: от Прошлого остаются расовые Черты" : "обязательно: характеристики, навыки и черты берутся отсюда";
    const past = pastKey ? `<div class="cg-sec"><h4><i class="fa-solid fa-hourglass-half"></i>Прошлое <small>${pastNote}</small></h4>
      <div class="cg-subs">${(r.pastRaces || []).map(k => `<a class="cg-sub ${S[pastKey] === k ? "on" : ""}" data-past="${k}" data-pk="${pastKey}" style="--mc:${RACE_LOOK[k]?.c}">
        <span class="cg-subhead">${medal(k, "xs")}<b>${esc(RACES[k]?.label || k)}</b>${RACES[k]?.chars && !r.chars ? sparkBars(RACES[k].chars) : ""}</span><small>${esc(RACES[k]?.desc || "")}</small></a>`).join("")}</div></div>` : "";
    let spliceSection = "";
    if (S.raceKey === "splice") {
      const sp = computeSpliceSummary(S.spliceBase, S.spliceExtras);
      const baseSet = new Set(sp.baseKeys);
      const extraSet = new Set(sp.extraKeys);
      const flText = sp.fastLearnerRating > 0 ? `${sp.fastLearnerRating}%` : "0% (заменён)";
      const unnatRow = `<div class="cg-row"><label>Unnatural (2)</label><div class="cg-pills">${SPLICE_UNNATURAL_STATS.map(st => {
        const m = SPLICE_UNNATURAL_META[st];
        return `<a class="cg-pill ${S.spliceUnnatural === st ? "on" : ""}" data-splice-unnat="${st}" data-tooltip="${esc(m.benefit)}">${esc(m.abbr)} — ${esc(m.label)}</a>`;
      }).join("")}</div></div>`;
      const baseBlocks = [
        ["sensory", "Сенсорная (1)"],
        ["defensive", "Защитная (1)"],
        ["offensive", "Атакующая (1)"]
      ].map(([grp, title]) => {
        const items = SPLICE_ADAPTATIONS.filter(a => a.group === grp);
        return `<div class="cg-splice-grp"><h5>${esc(title)}</h5><div class="cg-subs">${items.map(item => {
          const on = S.spliceBase?.[grp] === item.key;
          return `<a class="cg-sub ${on ? "on" : ""}" data-splice-base="${grp}" data-key="${item.key}" data-tooltip="${esc(item.benefit)}">
            <span class="cg-subhead"><b>${esc(item.name)}</b>${on ? `<em>Выбрано</em>` : ""}</span>
            <small>${esc(item.short)}</small></a>`;
        }).join("")}</div></div>`;
      }).join("");
      const extraGroups = ["advanced", "sensory", "defensive", "offensive"].map(grp => {
        const gMeta = SPLICE_GROUP_BY_KEY[grp];
        const items = SPLICE_ADAPTATIONS.filter(a => a.group === grp);
        const isAdv = grp === "advanced";
        return `<div class="cg-splice-grp"><h5>${esc(gMeta?.label || grp)}${isAdv ? ` <em class="cg-tag up">только как доп.</em>` : ""}</h5><div class="cg-subs">${items.map(item => {
          const isExtra = extraSet.has(item.key);
          const isInBase = baseSet.has(item.key);
          const atLimit = !isExtra && sp.extraCount >= SPLICE_MAX_EXTRAS;
          const disabled = isInBase || atLimit;
          const badge = isExtra ? `<em>Доп. (−5% FL)</em>` : isInBase ? `<em>В базе</em>` : isAdv ? `<em>Продвинутая</em>` : "";
          return `<a class="cg-sub ${isExtra ? "on" : ""} ${disabled ? "is-disabled" : ""}" data-splice-extra="${item.key}"${disabled ? ` aria-disabled="true" style="opacity:.45;cursor:not-allowed;"` : ""} data-tooltip="${esc(item.benefit)}">
            <span class="cg-subhead"><b>${esc(item.name)}</b>${badge}</span>
            <small>${esc(item.short)}</small></a>`;
        }).join("")}</div></div>`;
      }).join("");
      spliceSection = `<div class="cg-sec cg-splice-adaptations">
        <h4><i class="fa-solid fa-dna"></i>Гено-Сплайс: Адаптации и Unnatural (2) <small>корбук, стр. 12</small></h4>
        <div class="cg-boon"><h5><i class="fa-solid fa-scale-balanced"></i>Fast Learner: ${esc(flText)} · Нестабильный Геном: +${sp.unstableGenomeBonus} к урону в хар-ки</h5>
          <p>Выберите характеристику для Unnatural (2) и по 1 базовой адаптации из трёх списков. Дополнительно можно взять до ${SPLICE_MAX_EXTRAS} адаптаций (включая Продвинутые) — каждая снижает Fast Learner на 5% и усиливает Нестабильный Геном на +1.</p></div>
        ${unnatRow}
        ${baseBlocks}
        <div class="cg-splice-extras"><h4><i class="fa-solid fa-flask"></i>Дополнительные адаптации <small>${sp.extraCount}/${SPLICE_MAX_EXTRAS} · взамен на −5% Fast Learner за каждую</small></h4>
          ${extraGroups}</div>
      </div>`;
    }
    const bonus = this.sheet._creationBonusRolls(S.raceKey, this._pastKey(), S.subKey);
    const pbBudget = pointBuyBudget(r, sub, pastR);
    const shiftBudget = charShiftBudget(r, sub, pastR);
    const hasStats = Object.keys(base).length > 0;
    const facts = RACE_FACTS(statSrc || r).filter(([k]) => k !== "Бонус. очки" && k !== "Смещение")
      .map(([k, v, tip]) => `<span ${tip ? `data-tooltip="${esc(tip)}"` : ""}><small>${esc(k)}</small><b>${esc(v)}</b></span>`).join("");
    return `<div class="cg-split">
      <div class="cg-col">
        <div class="cg-chips">${groups}</div>
        <div class="cg-grid races">${cards}</div>
        ${past}${subCards}${xpBarHtml}${aelToggles}${houseSection}${spliceSection}
      </div>
      <aside class="cg-detail">
        <div class="cg-hero" style="--mc:${RACE_LOOK[S.raceKey]?.c || "#9dffc9"}">${medal(S.raceKey, "lg")}<div><h3>${esc(r?.label)}${pastR ? ` <small>· ${esc(pastR.label)}</small>` : ""}</h3><p>${esc(r?.desc || "")}</p></div></div>
        ${hasStats ? `<div class="cg-radar-box">${radarSVG(base, base, { size: 210, max: 45 })}<small>Базовые характеристики${sub?.charMods ? " с субрасой" : ""} до броска</small></div>`
          : `<div class="cg-note-box"><i class="fa-solid fa-hourglass-half"></i>Выберите Прошлое — характеристики и черты придут оттуда.</div>`}
        ${facts || hasStats ? `<div class="cg-facts">${hasStats ? `<span><small>Броски</small><b>${9 + bonus}×2d10</b></span><span><small>Сборка</small><b>${pbBudget} очк.</b></span><span><small>Смещение</small><b>${shiftBudget}×</b></span>` : ""}${facts}</div>` : ""}
        <dl class="cg-dl">
          ${statSrc?.skills ? `<dt>Навыки</dt><dd>${esc(this.sheet._ruSkills(statSrc.skills))}</dd>` : ""}
          ${statSrc?.talents?.length ? `<dt>Таланты</dt><dd>${esc(ruTalentString([].concat(statSrc.talents).join(", ")))}</dd>` : ""}
          ${statSrc?.gear ? `<dt>Снаряжение</dt><dd>${esc(ruGearString(statSrc.gear))}</dd>` : ""}
          ${r?.skillsNote ? `<dt>Заметка</dt><dd>${esc(r.skillsNote)}</dd>` : ""}
        </dl>
        ${traits ? `<h5>Расовые черты <em>${displayRaceTraits.length}</em></h5><div class="cg-traits">${traits}</div>` : ""}
        ${pastTraits ? `<h5>От Прошлого <em>${pastR.traits.length}</em></h5><div class="cg-traits">${pastTraits}</div>` : ""}
        ${subTraits ? `<h5>От субрасы <em>${sub.traits.length}</em></h5><div class="cg-traits">${subTraits}</div>` : ""}
      </aside>
    </div>`;
  }

  /** Опциональные тумблеры кампании Аэльдари на этапе I. */
  _aeldariCampaignTogglesHtml() {
    const S = this.S;
    if (!isAeldariBranch(S.raceKey)) return "";
    const items = [];
    const canAwaken = S.raceKey === "azuriane"
      || S.raceKey === "exodite"
      || (S.raceKey === "ynnari" && (S.ynnariPast === "azuriane" || S.ynnariPast === "exodite"));
    if (canAwaken) {
      items.push(`<label class="cg-ael-toggle ${S.psyAwakening ? "on" : ""}">
        <input type="checkbox" data-act="toggle-psy-awakening" ${S.psyAwakening ? "checked" : ""}/>
        <span><b>Пси-Пробуждение (M41–M42)</b><small>+2 бPR сверх лимита и +550 XP на психосилы (Eldarten, «Книга Аэльдари»).</small></span>
      </label>`);
    }
    if (S.raceKey === "ynnari") {
      items.push(`<label class="cg-ael-toggle ${S.ynnariRevenant ? "on" : ""}">
        <input type="checkbox" data-act="toggle-ynnari-revenant" ${S.ynnariRevenant ? "checked" : ""}/>
        <span><b>Пробуждение Ревенанта (по решению ГМ)</b><small>PR 1 + фокус дисциплины Ревенанта — открывает эльдарскую псайкану Иннеада.</small></span>
      </label>`);
    }
    if (S.raceKey === "drukhari" && !S.subKey) {
      const rollNote = S.drukhariDropImmortality && S.infDropRoll > 0 ? ` (выпало +${S.infDropRoll} Inf)` : "";
      items.push(`<label class="cg-ael-toggle ${S.drukhariDropImmortality ? "on" : ""}">
        <input type="checkbox" data-act="toggle-drop-immortality" ${S.drukhariDropImmortality ? "checked" : ""}/>
        <span><b>Отказаться от «Цены Бессмертия» ради +3d5 Влияния</b><small>Стартовый Друкхари без субрасы теряет воскрешение Гемункулами, но получает +3d5 к стартовому Влиянию${esc(rollNote)}.</small></span>
      </label>`);
    }
    if (!items.length) return "";
    return `<div class="cg-sec cg-ael-toggles-sec">
      <h4><i class="fa-solid fa-sliders"></i>Опции кампании Аэльдари <small>необязательно</small></h4>
      <div class="cg-ael-toggles">${items.join("")}</div>
    </div>`;
  }

  // ── II. Мировоззрение / Происхождение Аэльдари ───────────────────────────
  _align() {
    const S = this.S;
    if (isAeldariBranch(S.raceKey)) return this._aeldariOriginStep();
    if (walksPaths(S)) return this._pathsStep();
    if (this._noAlign()) {
      const NOTE = {
        drukhari: ["fa-skull-crossbones", "Ни Трону, ни Тьме — только Комморра", "Друкхари служат лишь себе и своему кабалу. Их души уже обещаны Той-Что-Жаждет — они откупаются чужой болью, а не верностью Империуму или Хаосу."],
        harlequin: ["fa-masks-theater", "Слуги Смеющегося Бога", "Арлекины пляшут между мирами по воле Цегораха. Хаос не властен над их душами — они всегда возвращаются к Смеющемуся Богу."],
        exodite: ["fa-dragon", "Под защитой Мирового Духа", "Экзодиты живут вдали от войн галактики, на Девственных Мирах. Их душу хранит Мировой Дух, а не Пути мира-корабля."],
        ynnari: ["fa-ghost", "Последователи Иннеада", "Иннари верят в бога мёртвых, что однажды пожрёт Слаанеш. Сторона в войне Империума и Хаоса им чужда."],
        sslyth: ["fa-worm", "Наёмники Комморры", "Сслиты не принадлежат ни Империуму, ни Хаосу — они служат контракту и своему нанимателю, используя архетипы Друкхари."]
      }[S.raceKey] || ["fa-gem", "Вне войны Империума и Хаоса", "Эта раса не выбирает сторону в войне людей и Губительных Сил."];
      const hwHtml = this._homeworldBlock();
      return `<div class="cg-paths ${hwHtml ? "cg-paths-compact" : ""}" style="--mc:${RACE_LOOK[S.raceKey]?.c}">${medal(S.raceKey, "lg")}<h3>${esc(NOTE[1])}</h3><p>${esc(NOTE[2])}</p>
        <p class="cg-hint">Мировоззрение на листе останется «Лоялист» только как служебное значение — тема листа и механики Хаоса к этой расе не применяются.</p></div>${hwHtml}`;
    }
    const virtues = this._needsVirtue() ? `<section class="cg-virtues">
        <header><b>Добродетель Императора <em class="cg-opt">необязательно</em></b><small>Отражение одного из Богов: Знамения, Прегрешения и траты Очков Судьбы (Книга Трона, гл. I). Продвижения по умолчанию покупаются по Склонностям; цены по Добродетели — вариант по решению ГМа. Повторный клик снимает выбор.</small></header>
        <div class="cg-virtue-grid">${LOYAL_VIRTUES.map(v => `<a class="cg-virtue ${S.virtue === v.key ? "on" : ""}" data-virtue="${v.key}" style="--vc:${v.color}">
          <span class="sig is-crest"><img src="${foundry.utils.getRoute(v.crest || v.sigil)}" alt="${esc(v.label)}" loading="lazy"/></span>
          <b>${v.label}</b><em>отражение: ${v.mirror}</em><p>${v.focus}</p><small>${v.fate}</small></a>`).join("")}</div>
      </section>` : "";
    return `<div class="cg-aligns ${virtues ? "with-virtues" : ""}">${ALIGNS.map(a => `<a class="cg-align ${S.align === a.key ? "on" : ""}" data-align="${a.key}" style="--ac:${a.c}">
        <span class="sig is-crest"><img src="${sysPath(a.img)}" alt="${esc(a.name)}" loading="lazy"/></span>
        <b>${esc(a.name)}</b><em>${esc(a.motto)}</em><p>${esc(a.text)}</p>
        <span class="pick">${S.align === a.key ? `<i class="fa-solid fa-check"></i>Выбрано` : "Выбрать"}</span>
      </a>`).join("")}</div>${virtues}${this._loyalBlock()}${this._homeworldBlock()}`;
  }

  // ── Книга Трона, гл. VIII: Обет Ордена / полк / малый Ордос ───────────
  _affilKind() { return this.S.align === "loyalist" && this.arch ? affilKindFor(this.arch.name) : null; }
  _affilMods() {
    const kind = this._affilKind(), e = kind && affilEntry(kind, this.S.loyAffil);
    return kind === "regiment" && e ? e.mods || {} : {};
  }
  _affilBlock() {
    const kind = this._affilKind(); if (!kind) return "";
    const A = AFFILIATIONS[kind], S = this.S, cur = affilEntry(kind, S.loyAffil);
    const cards = A.list.map(e => `<a class="cg-orig ${S.loyAffil === e.name ? "on" : ""}" data-loy-affil="${esc(e.name)}" data-tooltip="${esc(`${e.feature}. ${e.text}`)}">
        <b>${esc(e.name)}</b><small>${esc(e.modsText || e.friendly || e.spec || "")}</small></a>`).join("");
    return `<section class="cg-sec cg-loy-origin"><h4><i class="fa-solid fa-flag"></i>${A.label} <small>Книга Трона, гл. VIII · необязательно</small></h4>
      <div class="cg-origs">${cards}</div>
      ${cur ? `<div class="cg-orig-text"><b>${esc(cur.feature)}.</b> ${esc(cur.text)}${cur.friendly ? ` <em>Дружественны: ${esc(cur.friendly)}.</em>` : ""}${cur.gear ? ` <em>Снаряжение: ${esc(cur.gear)}.</em>` : ""}</div>` : ""}</section>`;
  }

  // ── Книга Трона, гл. II: Мировоззрение лоялиста и Происхождение ─────────
  /** Происхождение даётся людям, абхуманам и Астартес-лоялистам (не Кустодиям, не VIII Легиону; Полк Астра Милитарум замещает Происхождение, стр. 207, 213). */
  _regimentSelected() {
    return this._affilKind() === "regiment" && !!this.S.loyAffil;
  }
  _loyalOriginAllowed() {
    const S = this.S;
    if (this._regimentSelected()) return false;
    return S.align === "loyalist" && !this._noAlign() && S.raceKey !== "custodes" && !(S.raceKey === "astartes" && S.legion === "VIII");
  }
  _loyalOriginMods() {
    const S = this.S, o = originByKey(S.loyOrigin);
    if (!o || !this._loyalOriginAllowed() || S.raceKey === "astartes") return {};
    if (o.pickTwo) return Object.fromEntries((S.loyPick || []).filter(Boolean).map(k => [k, 2]));
    return o.mods || {};
  }
  _loyalBlock() {
    const S = this.S;
    if (S.align !== "loyalist" || this._noAlign()) return "";
    const minds = Object.entries(MINDSETS).map(([k, m]) => `<a class="cg-mind ${S.loyMindset === k ? "on" : ""}" data-loy-mind="${k}">
        <b>${m.label}</b><p>${esc(m.text)}</p></a>`).join("");
    let origin = "";
    if (this._regimentSelected()) {
      origin = `<section class="cg-sec cg-loy-origin"><h4><i class="fa-solid fa-earth-europe"></i>Происхождение</h4>
        <p class="cg-hint">Выбранный Полк Астра Милитарум («${esc(S.loyAffil)}») замещает шаг Происхождения (Книга Трона Revised, стр. 207, 213): их бонусы не складываются.</p></section>`;
    } else if (this._loyalOriginAllowed()) {
      const cur = originByKey(S.loyOrigin), astartes = S.raceKey === "astartes";
      const cards = LOYALIST_ORIGINS.map(o => `<a class="cg-orig ${S.loyOrigin === o.name ? "on" : ""}" data-loy-origin="${esc(o.name)}" data-tooltip="${esc(`${o.feature}. ${o.text}`)}">
          <span class="d">${o.roll}</span><b>${esc(o.name)}</b><small>${astartes ? esc(o.feature) : esc(o.modsText)}</small></a>`).join("");
      const pick = cur?.pickTwo && !astartes ? `<div class="cg-orig-pick">+2 к двум характеристикам: ${[0, 1].map(i => `<select data-loy-pick="${i}"><option value="">—</option>${CH.map(k => `<option value="${k}" ${S.loyPick?.[i] === k ? "selected" : ""}>${CHARACTERISTICS[k].abbr} — ${CHARACTERISTICS[k].label}</option>`).join("")}</select>`).join("")}</div>` : "";
      origin = `<section class="cg-sec cg-loy-origin"><h4><i class="fa-solid fa-earth-europe"></i>Происхождение <small>Книга Трона, гл. II · ${astartes ? "Астартес получает только Особенность мира" : "модификаторы и Особенность"}</small>
          <button type="button" class="cg-raw cg-tool" data-act="loy-roll"><i class="fa-solid fa-dice-d10"></i><span>Бросить d10</span></button></h4>
        <div class="cg-origs">${cards}</div>${pick}
        ${cur ? `<div class="cg-orig-text"><b>${esc(cur.feature)}.</b> ${esc(cur.text)}</div>` : `<p class="cg-hint">Необязательно: мир, где вырос персонаж. Можно выбрать или бросить 1d10.</p>`}</section>`;
    }
    return `<section class="cg-sec cg-loy-mind"><h4><i class="fa-solid fa-scale-balanced"></i>Мировоззрение лоялиста <small>отношение к скверне · Книга Трона, гл. II</small></h4><div class="cg-minds">${minds}</div></section>${origin}`;
  }

  // ── Хоумрул «Адептус Тяпляпус» (Derbius): Родные миры (26 миров) ──────────
  _homeworldBlock() {
    if (!this._homeworldAllowed?.()) return "";
    const S = this.S;
    const hwState = S.homeworld || {};
    const sel = this._homeworldSelected?.() || {};
    const entry = sel.entry || null;
    const autoOn = hwState.autoApply !== false;
    const q = String(hwState.search || "").trim().toLocaleLowerCase("ru");

    let visible = 0;
    const cards = HOMEWORLDS.map((hw, idx) => {
      const searchStr = `${idx + 1} ${hw.name} ${hw.modsText} ${hw.featureName} ${hw.featureText}`.toLocaleLowerCase("ru");
      const hidden = Boolean(q && !searchStr.includes(q));
      if (!hidden) visible++;
      const on = hwState.key === hw.key;
      const tip = `${hw.name} (${hw.modsText}) — ${hw.featureName}: ${hw.featureText}`;
      return `<a class="cg-orig cg-hw-card ${on ? "on" : ""}" data-hw-key="${esc(hw.key)}" data-search="${esc(searchStr)}"${hidden ? " hidden" : ""} data-tooltip="${esc(tip)}">
        <span class="d">${idx + 1}</span>
        <b>${esc(hw.name)}</b>
        <span class="cg-hw-mods">${esc(hw.modsText)}</span>
        <small class="cg-hw-feat">${esc(hw.featureName)}</small>
      </a>`;
    }).join("");

    let detailHtml = "";
    if (entry) {
      const fx = entry.fx || {};
      const pickers = [];

      if (fx.orUp) {
        const amt = Math.abs(Number(fx.orUp.amount) || 3);
        const miss = autoOn && !(fx.orUp.stats || []).includes(hwState.statPick);
        const pills = (fx.orUp.stats || []).map(st => {
          const on = hwState.statPick === st;
          const ch = CHARACTERISTICS[st];
          const lbl = ch ? `+${amt} ${ch.abbr} — ${ch.label}` : `+${amt} ${st.toUpperCase()}`;
          return `<a class="cg-pill ${on ? "on" : ""}" data-hw-stat="${esc(st)}">${esc(lbl)}</a>`;
        }).join("");
        pickers.push(`<div class="cg-aspir-sub ${miss ? "need" : ""}">
          <span class="cg-aspir-sub-lbl"><i class="fa-solid fa-sliders"></i> Выберите характеристику (+${amt}):</span>
          <div class="cg-pills">${pills}</div>
        </div>`);
      }

      if (fx.optionChoice) {
        const opts = fx.optionChoice.options || [];
        const miss = autoOn && !opts.some(o => o.id === hwState.optionId);
        const optCards = opts.map(opt => {
          const on = hwState.optionId === opt.id;
          return `<a class="cg-sub cg-hw-opt-card ${on ? "on" : ""}" data-hw-opt="${esc(opt.id)}">
            <span class="cg-subhead"><b>${esc(opt.label)}</b>${on ? `<em>Выбрано</em>` : ""}</span>
          </a>`;
        }).join("");
        pickers.push(`<div class="cg-aspir-sub ${miss ? "need" : ""}">
          <span class="cg-aspir-sub-lbl"><i class="fa-solid fa-code-branch"></i> ${esc(fx.optionChoice.label || "Выберите вариант")}:</span>
          <div class="cg-hw-opt-grid">${optCards}</div>
        </div>`);
      }

      if (fx.skillChoice) {
        const opts = fx.skillChoice.options || [];
        const miss = autoOn && !opts.includes(hwState.skillPick);
        const pills = opts.map(opt => {
          const on = hwState.skillPick === opt;
          return `<a class="cg-pill ${on ? "on" : ""}" data-hw-skill="${esc(opt)}">${esc(this.sheet._ruSkills(opt))}</a>`;
        }).join("");
        pickers.push(`<div class="cg-aspir-sub ${miss ? "need" : ""}">
          <span class="cg-aspir-sub-lbl"><i class="fa-solid fa-book"></i> ${esc(fx.skillChoice.label || "Выберите навык")}:</span>
          <div class="cg-pills">${pills}</div>
        </div>`);
      }

      if (fx.talentChoice) {
        const opts = fx.talentChoice.options || [];
        const miss = autoOn && !opts.includes(hwState.talentPick);
        const pills = opts.map(opt => {
          const on = hwState.talentPick === opt;
          return `<a class="cg-pill ${on ? "on" : ""}" data-hw-talent="${esc(opt)}">${esc(ruTalentEntry(opt))}</a>`;
        }).join("");
        pickers.push(`<div class="cg-aspir-sub ${miss ? "need" : ""}">
          <span class="cg-aspir-sub-lbl"><i class="fa-solid fa-star"></i> ${esc(fx.talentChoice.label || "Выберите талант")}:</span>
          <div class="cg-pills">${pills}</div>
        </div>`);
      }

      if (fx.customTalent) {
        const curSpec = String(hwState.customSpec || "");
        const miss = autoOn && !curSpec.trim();
        pickers.push(`<div class="cg-aspir-sub ${miss ? "need" : ""}">
          <span class="cg-aspir-sub-lbl"><i class="fa-solid fa-pen"></i> ${esc(fx.customTalent.label || fx.customTalent.base)}:</span>
          <input type="text" class="cg-hw-input" data-hw-custom-spec value="${esc(curSpec)}" placeholder="${esc(fx.customTalent.placeholder || "")}" maxlength="80" autocomplete="off"/>
          <small class="cg-hint">Если оставить пустым — создание не заблокируется, специализацию можно уточнить позже на листе.</small>
        </div>`);
      }

      if (fx.friendlyLorePicks) {
        const info = this._homeworldResearchInfo?.() || { estInt: 30, intBonus: 3, maxPicks: 6, hasFinalInt: false };
        const picked = Array.isArray(hwState.friendlyLores) ? hwState.friendlyLores : [];
        const pickedSet = new Set(picked);
        const atLimit = picked.length >= info.maxPicks;
        const fmtLoreChip = (raw) => {
          const idx = raw.indexOf(":");
          const grp = idx > 0 ? raw.slice(0, idx) : "";
          const sp = idx > 0 ? raw.slice(idx + 1) : raw;
          const prefix = grp === "scholasticLore" ? "Уч." : grp === "forbiddenLore" ? "Запр." : "";
          return prefix ? `${prefix}: ${ruSpecialty(sp)}` : ruSpecialty(sp);
        };
        const selectedChips = picked.length ? `<div class="cg-hw-lore-selected">
          ${picked.map(val => `<span class="cg-apt-chip" data-hw-lore-rm="${esc(val)}" data-tooltip="Нажмите, чтобы убрать">${esc(fmtLoreChip(val))}<i class="fa-solid fa-xmark"></i></span>`).join("")}
        </div>` : "";
        const renderGroupChips = (groupKey, title, specs) => {
          const chips = (specs || []).map(spec => {
            const val = `${groupKey}:${spec}`;
            const on = pickedSet.has(val);
            const dis = !on && atLimit;
            return `<a class="cg-pill cg-hw-lore-chip ${on ? "on" : ""} ${dis ? "is-disabled" : ""}" data-hw-lore="${esc(val)}">${esc(spec)}</a>`;
          }).join("");
          return `<div class="cg-hw-lore-group">
            <small>${esc(title)}</small>
            <div class="cg-hw-lore-chips">${chips}</div>
          </div>`;
        };
        pickers.push(`<div class="cg-aspir-sub cg-hw-lores">
          <div class="cg-hw-lore-head">
            <span class="cg-aspir-sub-lbl"><i class="fa-solid fa-graduation-cap"></i> Дружественные специализации (Int.b × 2)</span>
            <em>Выбрано ${picked.length} / ${info.maxPicks}</em>
          </div>
          <small class="cg-hint">${info.hasFinalInt
            ? `Интеллект ${info.estInt} → Int.b ${info.intBonus} × 2 = ${info.maxPicks} специализаций.`
            : `Ориентир Int ≈ ${info.estInt} → Int.b ${info.intBonus} × 2 = ${info.maxPicks} (уточнится после шага «Характеристики»).`}</small>
          ${selectedChips}
          ${renderGroupChips("scholasticLore", "Учёные знания (Scholastic Lore)", GROUP_SKILL_SPECIALTIES.scholasticLore)}
          ${renderGroupChips("forbiddenLore", "Запретные знания (Forbidden Lore)", GROUP_SKILL_SPECIALTIES.forbiddenLore)}
          <div class="cg-hw-lore-add">
            <select data-hw-lore-group aria-label="Группа знаний">
              <option value="scholasticLore">Учёные знания</option>
              <option value="forbiddenLore">Запретные знания</option>
            </select>
            <input type="text" class="cg-hw-input" data-hw-lore-custom placeholder="Своя специализация…" maxlength="60" autocomplete="off"/>
            <button type="button" class="cg-raw cg-mini" data-act="hw-lore-add"><i class="fa-solid fa-plus"></i>Добавить</button>
          </div>
        </div>`);
      }

      if (fx.corRoll) {
        const corVal = Math.max(0, Math.floor(Number(hwState.corRollVal) || 0));
        pickers.push(`<div class="cg-aspir-sub cg-hw-cor">
          <span class="cg-aspir-sub-lbl"><i class="fa-solid fa-biohazard"></i> Стартовая Порча (${esc(fx.corRoll)}):</span>
          <div class="cg-hw-cor-row">
            <button type="button" class="cg-raw cg-mini" data-act="hw-roll-cor"><i class="fa-solid fa-dice"></i>Бросить ${esc(fx.corRoll)}</button>
            <input type="number" class="cg-hw-cor-input" data-hw-cor-val value="${corVal > 0 ? corVal : ""}" min="0" max="20" placeholder="авто"/>
            <small class="cg-hint">Если не бросать заранее — ${esc(fx.corRoll)} бросится автоматически при создании.</small>
          </div>
        </div>`);
      }

      const unList = autoOn ? (sel.unresolved || []) : [];
      const unWarn = unList.length
        ? `<small class="cg-aspir-warn"><i class="fa-solid fa-triangle-exclamation"></i>Уточните выбор: ${esc(unList.map(u => u.reason).join(" · "))}</small>`
        : "";

      detailHtml = `<div class="cg-orig-text cg-hw-detail">
        <div class="cg-hw-detail-head">
          <b>${esc(entry.name)} — ${esc(entry.featureName)}.</b>
          <span class="cg-tag up">${esc(entry.modsText)}</span>
          ${!autoOn ? `<span class="cg-tag">только справка</span>` : ""}
        </div>
        <p class="cg-hw-detail-desc">${esc(entry.featureText)}</p>
        ${pickers.length ? `<div class="cg-hw-pickers">${pickers.join("")}</div>` : ""}
        ${unWarn}
      </div>`;
    } else {
      detailHtml = `<p class="cg-hint">Необязательно: выберите один из 26 Родных миров или бросьте 1d26. При включённом автоприменении модификаторы характеристик, навыки, таланты и черты добавятся автоматически.</p>`;
    }

    const overlapNote = this._loyalOriginAllowed() && S.loyOrigin && entry
      ? `<p class="cg-hint cg-hw-overlap-note"><i class="fa-solid fa-circle-info"></i> Выбраны одновременно Происхождение «Книги Трона» («${esc(S.loyOrigin)}») и Родной мир «Адептус Тяпляпус» («${esc(entry.name)}»). Их бонусы сложатся — решение о совмещении остаётся за ГМом.</p>`
      : "";

    return `<section class="cg-sec cg-loy-origin cg-hw-sec">
      <h4>
        <i class="fa-solid fa-globe"></i>Родной мир <small>хоумрул «Адептус Тяпляпус» · 26 миров · необязательно</small>
        <span class="cg-sec-tools">
          <label class="cg-toggle" data-tooltip="Автоматически применять модификаторы характеристик, Раны, Порчу, навыки, таланты и черту Родного мира">
            <input type="checkbox" data-act="hw-auto" ${autoOn ? "checked" : ""}/>
            <span>Автоприменение бонусов</span>
          </label>
          <button type="button" class="cg-raw cg-tool" data-act="hw-roll" data-tooltip="Бросить 1d26 по таблице Родных миров"><i class="fa-solid fa-dice-d20"></i><span>Бросить d26</span></button>
          ${entry ? `<button type="button" class="cg-raw cg-tool" data-act="hw-clear" data-tooltip="Снять выбор Родного мира"><i class="fa-solid fa-xmark"></i><span>Снять выбор</span></button>` : ""}
        </span>
      </h4>
      <div class="cg-hw-bar">
        <label class="cg-gear-search cg-hw-search">
          <i class="fa-solid fa-magnifying-glass"></i>
          <input type="search" data-hw-search value="${esc(hwState.search || "")}" placeholder="Поиск по названию, модификаторам (+3 S) или особенности…" autocomplete="off"/>
        </label>
        <span class="cg-hw-count">Показано: <b data-hw-shown>${visible}</b> из ${HOMEWORLDS.length}</span>
      </div>
      <div class="cg-origs cg-hw-grid">${cards}</div>
      <div class="cg-empty" data-hw-empty${visible > 0 ? " hidden" : ""}><i class="fa-solid fa-magnifying-glass"></i>Родной мир по запросу не найден.</div>
      ${detailHtml}
      ${overlapNote}
    </section>`;
  }

  // ── II-альт. Происхождение всех 5 ветвей Аэльдари ────────────────────────
  _aeldariOriginStep() {
    const S = this.S;
    const bundle = this._aeldariBundle();
    const eff = effectiveAeldariBranch(S.raceKey, S.ynnariPast);
    const usedSteps = pathStepsUsed(S.paths);
    const pathBudget = this._pathStepBudget();

    // Вкладки этапа II в зависимости от эффективной ветви Аэльдари
    let tabs = [];
    if (eff === "azuriane") {
      tabs = [
        { key: "world", label: "Мир-Корабль", count: AELDARI_WORLDS.length, has: Boolean(bundle.worldObj) },
        { key: "band",  label: "Корсарская Группа", count: AELDARI_CORSAIR_BANDS.length, has: Boolean(bundle.bandObj), opt: true }
      ];
      if (walksPaths(S)) {
        tabs.push({ key: "paths", label: "Пути Азуриан", count: `${usedSteps}/${pathBudget}`, has: S.paths.length > 0 });
      }
    } else if (eff === "drukhari") {
      tabs = [
        { key: "district", label: "Район Комморры", count: DRUKHARI_DISTRICTS.length, has: Boolean(bundle.districtObj) },
        { key: "faction",  label: "Кабал / Культ / Ковен", count: DRUKHARI_KABALS.length + DRUKHARI_WYCH_CULTS.length + DRUKHARI_COVENS.length, has: Boolean(bundle.factionObj), opt: true },
        { key: "band",     label: "Корсарская Группа", count: AELDARI_CORSAIR_BANDS.length, has: Boolean(bundle.bandObj), opt: true }
      ];
    } else if (eff === "harlequin") {
      tabs = [
        { key: "masque", label: "Маска и Роль в Труппе", count: HARLEQUIN_MASQUES.length, has: Boolean(bundle.masqueObj) },
        { key: "band",   label: "Корсарская Группа", count: AELDARI_CORSAIR_BANDS.length, has: Boolean(bundle.bandObj), opt: true }
      ];
    } else {
      tabs = [
        { key: "exworld", label: "Девичий Мир", count: EXODITE_MAIDEN_WORLDS.length, has: true },
        { key: "band",    label: "Корсарская Группа", count: AELDARI_CORSAIR_BANDS.length, has: Boolean(bundle.bandObj), opt: true }
      ];
    }

    const activeTab = tabs.some(t => t.key === S.aelOriginTab) ? S.aelOriginTab : tabs[0].key;
    const tabChips = tabs.map(t => `<a class="cg-chip ${t.key === activeTab ? "on" : ""}" data-ael-tab="${esc(t.key)}">
      ${esc(t.label)}<em>${esc(String(t.count))}</em>${t.has ? `<i class="fa-solid fa-check cg-ael-tab-ok"></i>` : ""}
    </a>`).join("");

    const ynnariBanner = S.raceKey === "ynnari" ? `<div class="cg-gear-intro cg-ael-ynnari-banner">
      <i class="fa-solid fa-ghost"></i>
      <div>
        <b>Наследие Иннари · ${esc(RACES[S.ynnariPast]?.label || "Прошлое")}</b>
        <p>Иннари наследуют родное происхождение своего Прошлого, теряют штрафы <b>Illiengau</b> и <b>Dorchacarrec</b>, получают «Силу Душ» (Мёртвое Могущество до W.b×3) и доступ ко всем архетипам Аэльдари.</p>
      </div>
    </div>` : "";

    const q = String(S.aelOriginQuery || "").trim().toLocaleLowerCase("ru");
    const renderCardsGrid = (list, activeId, dataAttr, { placeholder, kind, extraToggle = "", badgeFn = null, warnFn = null } = {}) => {
      let visible = 0;
      const cardsHtml = list.map(item => {
        const searchStr = `${item.label || ""} ${item.chars || ""} ${item.special || ""}`.toLocaleLowerCase("ru");
        const hidden = Boolean(q && !searchStr.includes(q));
        if (!hidden) visible++;
        const on = item.id === activeId;
        const warnText = warnFn ? warnFn(item) : "";
        const badge = badgeFn ? badgeFn(item) : "";
        return `<a class="cg-ael-card ${on ? "on" : ""} ${warnText ? "warn" : ""}" ${dataAttr}="${esc(item.id)}" data-search="${esc(searchStr)}"${hidden ? " hidden" : ""} data-tooltip="${esc(item.special || "")}">
          <span class="cg-ael-card-head">
            <b>${esc(item.label)}</b>
            ${badge}
          </span>
          <span class="cg-ael-chars">${esc(item.chars || "Без модификаторов")}</span>
          ${warnText ? `<span class="cg-ael-card-warn"><i class="fa-solid fa-triangle-exclamation"></i>${esc(warnText)}</span>` : ""}
          <small>${esc(shortSnippet(item.special, 120))}</small>
        </a>`;
      }).join("");

      const bar = `<div class="cg-ael-bar">
        <label class="cg-gear-search cg-ael-search"><i class="fa-solid fa-magnifying-glass"></i><input type="search" data-ael-search value="${esc(S.aelOriginQuery || "")}" placeholder="${esc(placeholder)}" autocomplete="off"/></label>
        <button type="button" class="cg-raw cg-tool" data-act="ael-roll-origin" data-origin-kind="${esc(kind)}" data-tooltip="Выбрать случайно"><i class="fa-solid fa-dice"></i><span>Случайный</span></button>
        ${activeId ? `<button type="button" class="cg-raw cg-tool" data-act="ael-clear-origin" data-origin-kind="${esc(kind)}" data-tooltip="Сбросить выбор"><i class="fa-solid fa-xmark"></i><span>Сбросить</span></button>` : ""}
        ${extraToggle}
      </div>`;

      return `${bar}
        <div class="cg-ael-grid-meta"><span>Показано: <b data-ael-shown>${visible}</b> из ${list.length}</span></div>
        <div class="cg-ael-grid">${cardsHtml}</div>
        <div class="cg-empty" data-ael-empty${visible > 0 ? " hidden" : ""}><i class="fa-solid fa-magnifying-glass"></i>Ничего не найдено по запросу.</div>`;
    };

    let tabBody = "";
    if (activeTab === "world") {
      tabBody = renderCardsGrid(AELDARI_WORLDS, S.aelWorld, "data-ael-world", {
        kind: "world",
        placeholder: "Поиск Мира-Корабля по названию, характеристикам или особенности…"
      });
    } else if (activeTab === "band") {
      const noStatsToggle = `<label class="cg-toggle" data-tooltip="Компромисс ГМ: взять только особенность банды без модификаторов характеристик">
        <input type="checkbox" data-act="toggle-band-nostats" ${S.aelBandNoStats ? "checked" : ""}/>
        <span>Без модификаторов статов — только особенность</span>
      </label>`;
      tabBody = renderCardsGrid(AELDARI_CORSAIR_BANDS, S.aelBand, "data-ael-band", {
        kind: "band",
        placeholder: "Поиск Корсарской Группы…",
        extraToggle: noStatsToggle
      });
    } else if (activeTab === "paths") {
      tabBody = this._pathsTabColHtml();
    } else if (activeTab === "district") {
      tabBody = renderCardsGrid(DRUKHARI_DISTRICTS, S.drukhariDistrict, "data-dr-dist", {
        kind: "district",
        placeholder: "Поиск Района Комморры…",
        warnFn: d => (d.truebornOnly && S.subKey !== "truebornDrukhari")
          ? "Только Истиннорождённый"
          : (d.noTrueborn && S.subKey === "truebornDrukhari")
            ? "Не для Истиннорождённого" : ""
      });
    } else if (activeTab === "faction") {
      const cat = ["kabals", "cults", "covens"].includes(S.drukhariFactionCat) ? S.drukhariFactionCat : "kabals";
      const fcatChips = `<div class="cg-chips cg-ael-subchips">
        <a class="cg-chip ${cat === "kabals" ? "on" : ""}" data-dr-fcat="kabals">Кабалы<em>${DRUKHARI_KABALS.length}</em></a>
        <a class="cg-chip ${cat === "cults" ? "on" : ""}" data-dr-fcat="cults">Культы Ведьм<em>${DRUKHARI_WYCH_CULTS.length}</em></a>
        <a class="cg-chip ${cat === "covens" ? "on" : ""}" data-dr-fcat="covens">Ковены Гемункулов<em>${DRUKHARI_COVENS.length}</em></a>
      </div>`;
      const fList = cat === "cults" ? DRUKHARI_WYCH_CULTS : cat === "covens" ? DRUKHARI_COVENS : DRUKHARI_KABALS;
      const noStatsToggle = `<label class="cg-toggle" data-tooltip="Компромисс ГМ: взять только особенность фракции без модификаторов характеристик">
        <input type="checkbox" data-act="toggle-faction-nostats" ${S.drukhariFactionNoStats ? "checked" : ""}/>
        <span>Без модификаторов статов — только особенность</span>
      </label>`;
      tabBody = fcatChips + renderCardsGrid(fList, S.drukhariFaction, "data-dr-fac", {
        kind: "faction",
        placeholder: cat === "cults" ? "Поиск Культа Ведьм…" : cat === "covens" ? "Поиск Ковена Гемункулов…" : "Поиск Кабала…",
        extraToggle: noStatsToggle,
        warnFn: f => {
          if (f.districtReq && S.drukhariDistrict !== f.districtReq) return "Требует Высокий Коммораг";
          if (f.femaleOnly) return "Только жен. пол";
          if (f.wrackOnly && S.subKey !== "wrack" && S.archKey !== "drAlchemist") return "Для Развалин / Алхимика";
          return "";
        }
      });
    } else if (activeTab === "masque") {
      const rolesHtml = `<section class="cg-sec">
        <h4><i class="fa-solid fa-masks-theater"></i>Роль в Труппе — Мириада Масок <small>выберите одну маску роли</small></h4>
        <div class="cg-role-grid">${HARLEQUIN_ROLE_MASKS.map(m => {
          const on = S.harlequinRoleMask === m.id;
          return `<a class="cg-role-card ${on ? "on" : ""}" data-hq-role="${esc(m.id)}" data-tooltip="${esc(m.benefit)}">
            <span class="cg-role-rune">${esc(m.rune)}</span>
            <b>${esc(m.name)}</b>
            <small>${esc(m.short)}</small>
          </a>`;
        }).join("")}</div>
      </section>`;
      const mandrakeWarn = S.subKey === "mandrake" && S.harlequinMasque !== "shatteredMirage"
        ? `<div class="cg-boon warn"><h5><i class="fa-solid fa-triangle-exclamation"></i>Мандрагора-Арлекин</h5>
            <p>По книге традицию принятия Мандрагор в труппу хранит <b>Маска Разбитого Миража</b>.</p></div>`
        : "";
      const masquesGrid = `<section class="cg-sec">
        <h4><i class="fa-solid fa-wand-sparkles"></i>Маска Арлекинов (Труппа) <small>${HARLEQUIN_MASQUES.length} масок</small></h4>
        ${mandrakeWarn}
        ${renderCardsGrid(HARLEQUIN_MASQUES, S.harlequinMasque, "data-hq-masque", {
          kind: "masque",
          placeholder: "Поиск Маски Арлекинов…"
        })}
      </section>`;
      tabBody = rolesHtml + masquesGrid;
    } else if (activeTab === "exworld") {
      const worldCards = EXODITE_MAIDEN_WORLDS.map(w => {
        const on = (S.exoditeWorld || "standard") === w.id;
        return `<a class="cg-ael-card ${on ? "on" : ""}" data-ex-world="${esc(w.id)}" data-tooltip="${esc(w.special)}">
          <span class="cg-ael-card-head"><b>${esc(w.label)}</b></span>
          <span class="cg-ael-chars">${esc(w.chars)}</span>
          <small>${esc(w.special)}</small>
        </a>`;
      }).join("");
      tabBody = `<section class="cg-sec">
        <h4><i class="fa-solid fa-dragon"></i>Девичий Мир <small>4 каноничных варианта S / T</small></h4>
        <div class="cg-ael-grid cg-ael-grid-compact">${worldCards}</div>
      </section>
      <section class="cg-sec">
        <h4><i class="fa-solid fa-feather"></i>Название своего Девичьего Мира <small>необязательно · запишется в биографию</small></h4>
        <input type="text" class="cg-ex-world-name" data-ex-world-name value="${esc(S.exoditeWorldName || "")}" placeholder="Например: Лиилан, Аэлин, Белиалос, Карнак…" maxlength="80" autocomplete="off"/>
      </section>
      <div class="cg-boon ok">
        <h5><i class="fa-solid fa-leaf"></i>Памятка Экзодитов: Дух Мира и Скакуны</h5>
        <p>Экзодиты отвергли Пути миров-кораблей и психокостяные технологии — их души после смерти уходят в <b>Дух Мира</b>. Черта «Экзодит» снимает требование Inf для миньонов-зверей, расширяет их лимит на <b>+P.b×2</b>, лишает их <b>Bestial</b> и <b>Stampede</b> в вашем присутствии и позволяет обучить до <b>P.b×3</b> зверей командам.</p>
      </div>`;
    }

    // Динамические выборы характеристик для выбранных происхождений (и Братство Солнечной Вспышки)
    const choicePickersHtml = activeTab !== "paths" && bundle.choiceSpecs.length
      ? renderChoicePickersHtml(bundle.choiceSpecs, S.aelOriginPicks, "ael-pick", {
          solarBrother: S.solarFlareBrother,
          title: "Выбор характеристик происхождения"
        })
      : "";

    // Предупреждения Друкхари (информативные, не блокируют работу)
    const drWarnings = eff === "drukhari" ? checkDrukhariOriginRestrictions({
      districtId: S.drukhariDistrict,
      factionId: S.drukhariFaction,
      subKey: S.subKey,
      archKey: S.archKey
    }) : [];
    const drWarnHtml = drWarnings.length ? `<div class="cg-boon warn">
      <h5><i class="fa-solid fa-triangle-exclamation"></i>Правила Комморры</h5>
      <ul class="cg-aspir-notes">${drWarnings.map(w => `<li>${esc(w)}</li>`).join("")}</ul>
    </div>` : "";

    return `<div class="cg-split">
      <div class="cg-col">
        ${ynnariBanner}
        <div class="cg-chips">${tabChips}</div>
        ${tabBody}
        ${choicePickersHtml}
        ${drWarnHtml}
      </div>
      ${this._aeldariOriginDetailAside(bundle, eff, activeTab)}
    </div>`;
  }

  /** Правая панель сводки выбранного происхождения Аэльдари (и Путей на вкладке Путей). */
  _aeldariOriginDetailAside(bundle, eff, activeTab) {
    const S = this.S;
    const modEntries = Object.entries(bundle.resolvedMods || {});
    const modChips = modEntries.map(([k, v]) => `<span class="cg-tag ${v > 0 ? "up" : "down"}">${esc(CHARACTERISTICS[k]?.abbr || k.toUpperCase())} ${fmtSigned(v)}</span>`).join("");

    const kpis = [
      bundle.fateMod ? `<span><small>Судьба</small><b>${fmtSigned(bundle.fateMod)}</b></span>` : "",
      bundle.gpBonus ? `<span><small>Очки Снар.</small><b>+${bundle.gpBonus}</b></span>` : "",
      bundle.infBonus ? `<span><small>Влияние</small><b>+${bundle.infBonus}</b></span>` : "",
      bundle.woundsMod ? `<span><small>Раны</small><b>${fmtSigned(bundle.woundsMod)}</b></span>` : "",
      bundle.prBonus ? `<span><small>Пси-рейтинг</small><b>+${bundle.prBonus}</b></span>` : "",
      bundle.corExprs.length ? `<span><small>Порча</small><b>+${esc(bundle.corExprs.join(" + "))}</b></span>` : ""
    ].filter(Boolean).join("");

    const activeItems = [];
    if (bundle.worldObj) activeItems.push({ kind: "Мир-Корабль", obj: bundle.worldObj, noStats: false });
    if (bundle.districtObj) activeItems.push({ kind: "Район Комморры", obj: bundle.districtObj, noStats: false });
    if (bundle.factionObj) activeItems.push({ kind: "Фракция Друкхари", obj: bundle.factionObj, noStats: Boolean(S.drukhariFactionNoStats) });
    if (bundle.roleMaskObj) activeItems.push({
      kind: "Мириада Масок",
      obj: { label: `${bundle.roleMaskObj.name} (${bundle.roleMaskObj.rune})`, chars: "", special: bundle.roleMaskObj.benefit },
      noStats: false
    });
    if (bundle.masqueObj) activeItems.push({ kind: "Маска Арлекинов", obj: bundle.masqueObj, noStats: false });
    if (bundle.exoditeWorldObj) {
      const exLabel = S.exoditeWorldName?.trim()
        ? `${S.exoditeWorldName.trim()} — ${bundle.exoditeWorldObj.label}`
        : bundle.exoditeWorldObj.label;
      activeItems.push({ kind: "Девичий Мир", obj: { ...bundle.exoditeWorldObj, label: exLabel }, noStats: false });
    }
    if (bundle.bandObj) activeItems.push({ kind: "Корсарская Группа", obj: bundle.bandObj, noStats: Boolean(S.aelBandNoStats) });

    const heroSubMap = {
      azuriane: "Мир-Корабль, корсары и Пути Азуриан.",
      drukhari: "Тёмный Город Комморра — районы и дома интриг.",
      harlequin: "Танец Цегораха — Маска труппы и роль на сцене.",
      exodite: "Девичьи Миры под защитой Мирового Духа."
    };
    const pathsBlock = activeTab === "paths" && walksPaths(S) ? this._pathsDetailPartHtml() : "";

    const detailCards = activeItems.map(({ kind, obj, noStats }) => `<div class="cg-ael-detail-item">
      <div class="cg-ael-detail-head"><small>${esc(kind)}</small><b>${esc(obj.label)}</b></div>
      ${obj.chars ? `<span class="cg-ael-chars">${noStats ? "Без модификаторов статов (опция ГМ)" : esc(obj.chars)}</span>` : ""}
      ${obj.special ? `<p>${esc(obj.special)}</p>` : ""}
    </div>`).join("");

    return `<aside class="cg-detail cg-ael-detail" data-scroll-key="ael-origin-detail">
      <div class="cg-hero" style="--mc:${RACE_LOOK[S.raceKey]?.c || "#6fd6ff"}">
        ${medal(S.raceKey, "lg")}
        <div><h3>${esc(RACES[S.raceKey]?.label || "Аэльдари")}</h3><p>${esc(heroSubMap[eff] || "")}</p></div>
      </div>
      ${pathsBlock}
      ${modChips ? `<h5>Модификаторы характеристик</h5><div class="cg-aspir-tags">${modChips}</div>` : ""}
      ${kpis ? `<div class="cg-kpis cg-aspir-kpis">${kpis}</div>` : ""}
      ${detailCards ? `<div class="cg-ael-detail-list">${detailCards}</div>` : `<div class="cg-empty"><i class="fa-solid fa-hand-pointer"></i>Выберите происхождение слева — здесь отобразятся его модификаторы и полное правило.</div>`}
    </aside>`;
  }

  /** Левая колонка Путей Азуриан (для вкладки «Пути Азуриан» и резервного _pathsStep). */
  _pathsTabColHtml() {
    const S = this.S, need = requiredPathKeys(this.arch);
    const groups = [...new Set(Object.values(AZURIANE_PATHS).map(p => p.group || "Прочие Пути"))];
    const g = groups.includes(S.pathGroup) ? S.pathGroup : groups[0];
    const chosen = S.paths.map(p => p.key);
    const usedSteps = pathStepsUsed(S.paths);
    const pathBudget = this._pathStepBudget();
    const remSteps = Math.max(0, pathBudget - usedSteps);
    const cards = Object.entries(AZURIANE_PATHS).filter(([, p]) => (p.group || "Прочие Пути") === g).map(([k, p]) => {
      const n = chosen.indexOf(k), book = PATH_BOOK[k];
      const locked = n < 0 && remSteps < 1;
      return `<a class="cg-card cg-path ${n >= 0 ? "on" : ""} ${need.includes(k) ? "need" : ""} ${locked ? "is-disabled" : ""}" data-path="${esc(k)}" style="--pc:${k === "damnation" ? "#c25bff" : PATH_GROUP_COLOR[p.group] || "#9fe0a0"}${locked ? ";opacity:.45;" : ""}" data-tooltip="${esc(book?.short || "")}">
        <span class="ico"><i class="fa-solid ${PATH_GROUP_ICON[p.group] || (k === "damnation" ? "fa-skull" : "fa-gem")}"></i></span>
        <b>${esc(p.label.replace(/^Путь\s+/, ""))}</b>
        ${n >= 0 ? `<span class="ord">${n + 1}</span>` : ""}
        ${need.includes(k) ? `<span class="cg-tag up">нужен архетипу</span>` : book?.req ? `<span class="cg-tag" data-tooltip="${esc(book.req)}"><i class="fa-solid fa-lock"></i>условие</span>` : ""}
      </a>`;
    }).join("");
    const chips = groups.map(x => `<a class="cg-chip ${x === g ? "on" : ""}" data-pgroup="${esc(x)}">${esc(x)}<em>${Object.values(AZURIANE_PATHS).filter(p => (p.group || "Прочие Пути") === x).length}</em></a>`).join("");
    const bonusSteps = pathBudget - 4;
    return `<div class="cg-chips cg-ael-subchips">${chips}</div>
      <div class="cg-grid paths">${cards}</div>
      <p class="cg-hint"><i class="fa-solid fa-circle-info"></i> «Житель Мира-Корабля»: стартовый бюджет <b>${pathBudget} Шагов</b> (4 базовых${bonusSteps > 0 ? ` + ${bonusSteps} за ${S.xpStart || 0} XP` : ""}; таблица XP: 3k→5, 6k→6, 12k→7, 20k→8, 25k→9, 30k→10). Новичок = 1, Следующий = 2, Мастер = 3, Заблудившийся = 4. Стартовые дары Путей выдаются автоматически при создании.</p>`;
  }

  /** Блок выбранных Путей и их ступеней для правой панели. */
  _pathsDetailPartHtml() {
    const S = this.S, need = requiredPathKeys(this.arch);
    const chosen = S.paths.map(p => p.key);
    const usedSteps = pathStepsUsed(S.paths);
    const pathBudget = this._pathStepBudget();
    const list = S.paths.map((p, i) => {
      const P = AZURIANE_PATHS[p.key];
      const curCost = PATH_STEP_COST[p.grade] || 1;
      const otherSteps = usedSteps - curCost;
      const isAct = Boolean(S.activePathKey && S.activePathKey === p.key);
      const pills = PATH_GRADE_ORDER.map(gk => {
        const cost = PATH_STEP_COST[gk] || 1;
        const active = p.grade === gk;
        const canAfford = otherSteps + cost <= pathBudget;
        const stepWord = cost === 1 ? "шаг" : cost < 5 ? "шага" : "шагов";
        return `<a class="cg-pill ${active ? "on" : ""}${!canAfford && !active ? " is-disabled" : ""}" data-pgrade="${i}:${esc(gk)}"${!canAfford && !active ? ` aria-disabled="true" style="opacity:.4;pointer-events:none;"` : ""} data-tooltip="${esc(`${PATH_GRADES[gk]} (${cost} ${stepWord})`)}">${esc(PATH_GRADES[gk])}</a>`;
      }).join("");
      return `<div class="cg-path-row ${isAct ? "cur" : ""}">
        <span class="n">${i + 1}</span><b>${esc(P?.label || p.key)}</b>
        <span class="cg-pills">${pills}</span>
        <a class="cg-pill act-btn ${isAct ? "on" : ""}" data-path-active="${esc(p.key)}" data-tooltip="${isAct ? "Этот Путь сейчас активен (действуют его Дружественные/Запретные навыки)" : "Сделать этот Путь текущим активным Путём"}">${isAct ? `<i class="fa-solid fa-star"></i> Текущий` : "Активный"}</a>
        <a class="cg-x" data-pdel="${i}" data-tooltip="Убрать"><i class="fa-solid fa-xmark"></i></a></div>`;
    }).join("");
    const activeBar = S.paths.length ? `<div class="cg-path-active-bar">
      <a class="cg-pill ${!S.activePathKey ? "on" : ""}" data-path-active="" data-tooltip="Все стартовые Пути закрыты — нет активного Пути и штрафов Запретных навыков"><i class="fa-solid fa-lock"></i> Все Пути закрыты</a>
      <small>${S.activePathKey ? `Текущий: ${esc(AZURIANE_PATHS[S.activePathKey]?.label || S.activePathKey)}` : "Все стартовые Пути закрыты"}</small>
    </div>` : "";
    const focusKey = S.activePathKey || S.paths.at(-1)?.key || "";
    const focus = focusKey ? PATH_BOOK[focusKey] : null;
    return `<h5>Пути Азуриан <em>${usedSteps}/${pathBudget} шагов</em></h5>
      ${list ? `<div class="cg-path-list">${list}</div>${activeBar}` : `<div class="cg-note-box"><i class="fa-solid fa-hand-pointer"></i>Выберите Пути слева.</div>`}
      ${need.length ? `<div class="cg-boon ${need.some(k => chosen.includes(k)) ? "ok" : "warn"}"><h5><i class="fa-solid ${need.some(k => chosen.includes(k)) ? "fa-circle-check" : "fa-triangle-exclamation"}"></i>Архетип «${esc(this.arch.name)}»</h5><p>Требует: ${esc(this.arch.requiredPath)}</p></div>` : ""}
      ${focus ? `<p class="cg-hint"><b>${esc(AZURIANE_PATHS[focusKey]?.label)}:</b> ${esc(focus.short || "")}</p>` : ""}`;
  }

  // ── II-бис. Пути (Азуриане, Иннари из мира-корабля) ─────────────────────
  _pathsStep() {
    const usedSteps = pathStepsUsed(this.S.paths);
    const pathBudget = this._pathStepBudget();
    return `<div class="cg-split">
      <div class="cg-col">${this._pathsTabColHtml()}</div>
      <aside class="cg-detail">
        <div class="cg-hero" style="--mc:${RACE_LOOK.azuriane.c}"><span class="cg-medal lg" style="--mc:${RACE_LOOK.azuriane.c}"><span class="ring"></span><i class="fa-solid fa-route"></i></span>
          <div><h3>Пути <small>${usedSteps}/${pathBudget} шагов</small></h3><p>Ай'элетхра — дисциплина, что удерживает душу эльдар от Той-Что-Жаждет.</p></div></div>
        ${this._pathsDetailPartHtml()}
      </aside>
    </div>`;
  }

  // ── III. Архетип ─────────────────────────────────────────────────────────
  _archStep() {
    const S = this.S, list = this._archList();
    if (!list.length) return `<div class="cg-paths"><i class="fa-solid fa-route"></i><h3>Архетип не выбирается</h3>
      <p>Для этой расы в книгах нет стартовых архетипов — роль задаётся расовыми чертами.</p></div>`;
    const groups = [...new Set(list.map(([, a]) => archGroupOf(a)))];
    // По умолчанию видны все архетипы, разбитые на группы; чип группы — фильтр.
    const g = groups.includes(S.archGroup) ? S.archGroup : "";
    const shown = list.filter(([, a]) => !g || archGroupOf(a) === g);
    const a = this.arch;
    const bundle = this._aeldariBundle();
    const archChoiceHtml = a && bundle?.archChoiceSpecs?.length
      ? renderChoicePickersHtml(bundle.archChoiceSpecs, S.archCharPicks, "arch-pick", { title: "Выбор характеристик архетипа" })
      : "";
    const groupLabel = x => x.replace(/^Империум\s*—\s*/i, "");
    const chips = groups.length > 1 ? `<div class="cg-arch-tools">
      <label class="cg-arch-search"><i class="fa-solid fa-magnifying-glass"></i><input type="search" data-arch-search placeholder="Найти архетип…" autocomplete="off"/></label>
      <div class="cg-arch-chips"><a class="cg-chip ${!g ? "on" : ""}" data-agroup="">Все<em>${list.length}</em></a>${groups.map(x =>
        `<a class="cg-chip ${x === g ? "on" : ""}" data-agroup="${esc(x)}">${esc(groupLabel(x))}<em>${list.filter(([, y]) => archGroupOf(y) === x).length}</em></a>`).join("")}</div>
    </div>` : "";
    const card = ([k, x]) => `<a class="cg-card cg-arch ${k === S.archKey ? "on" : ""}" data-arch="${k}" data-search="${esc(`${x.name} ${groupLabel(archGroupOf(x))}`.toLowerCase())}" style="--mc:${RACE_LOOK[x.race]?.c || "#9dffc9"}">
        <span class="ico">${archIcon(k, x)}</span>
        <b>${esc(x.name)}</b>${groups.length > 1 ? `<small class="grp">${esc(groupLabel(archGroupOf(x)))}</small>` : ""}
        <span class="tags">${x.wounds ? `<span class="cg-tag"><i class="fa-solid fa-heart"></i>${esc(x.wounds)}</span>` : ""}${Object.entries(x.charBonus || {}).map(([c, v]) => `<span class="cg-tag up">${CHARACTERISTICS[c]?.abbr || c} ${v > 0 ? "+" : ""}${v}</span>`).join("")}</span>
      </a>`;
    // Заголовки групп — только когда в группах по нескольку архетипов; иначе подпись группы на карточке.
    const grouped = !g && groups.length > 1 && shown.length / groups.length >= 3;
    const cards = grouped
      ? groups.map(x => `<div class="cg-arch-group" data-arch-group><h4>${esc(groupLabel(x))}</h4><div class="cg-grid archs">${shown.filter(([, y]) => archGroupOf(y) === x).map(card).join("")}</div></div>`).join("")
      : `<div class="cg-grid archs">${shown.map(card).join("")}</div>`;
    const legion = S.raceKey === "astartes" ? this._legionBlock() : "";
    return `<div class="cg-split">
      <div class="cg-col">${chips}${cards}${legion}${this._affilBlock()}</div>
      <aside class="cg-detail">${a ? `
        <div class="cg-hero arch"><span class="cg-medal lg" style="--mc:${RACE_LOOK[a.race]?.c || "#9dffc9"}"><span class="ring"></span>${archIcon(S.archKey, a)}</span>
          <div><h3>${esc(a.name)}</h3><p>${esc(a.desc || "")}</p></div></div>
        <div class="cg-kpis">
          <span><small>Раны</small><b>${esc(a.wounds || "—")}</b></span>
          ${a.infRoll ? `<span><small>Влияние</small><b>${esc(a.infRoll)}</b></span>` : ""}
          ${a.isPsyker ? `<span class="psy"><small>Дар</small><b>Псайкер</b></span>` : ""}
          ${a.isTechpriest ? `<span class="tech"><small>Культ</small><b>Механикус</b></span>` : ""}
        </div>
        <dl class="cg-dl">
          ${Object.keys(a.charBonus || {}).length ? `<dt>Бонус</dt><dd>${Object.entries(a.charBonus).map(([c, v]) => `${CHARACTERISTICS[c]?.label || c} ${v > 0 ? "+" : ""}${v}`).join(", ")}</dd>` : ""}
          ${a.charChoice ? `<dt>Выбор</dt><dd>${esc(a.charChoice)}</dd>` : ""}
          ${a.requiredPath ? `<dt>Путь</dt><dd>${esc(a.requiredPath)}${walksPaths(S) ? this._pathNeedBadge(a) : ""}</dd>` : ""}
          ${a.skills ? `<dt>Навыки</dt><dd>${esc(this.sheet._ruSkills(a.skills))}</dd>` : ""}
          ${a.skillsNote ? `<dt></dt><dd class="note">${esc(a.skillsNote)}</dd>` : ""}
          ${a.talents ? `<dt>Таланты</dt><dd>${esc(ruTalentString(a.talents))}</dd>` : ""}
          ${a.talentsNote ? `<dt>${a.talents ? "" : "Таланты"}</dt><dd class="note">${esc(a.talentsNote)}</dd>` : ""}
          ${a.gear ? `<dt>Снаряжение</dt><dd>${esc(ruGearString(a.gear))}</dd>` : ""}
        </dl>
        ${archChoiceHtml}
        ${a.trait ? `<div class="cg-boon"><h5><i class="fa-solid fa-star"></i>${esc(ruTraitEntry(a.trait.name))}</h5><p>${esc(a.trait.benefit || "")}</p></div>` : ""}
      ` : `<div class="cg-empty"><i class="fa-solid fa-hand-pointer"></i>Выберите архетип слева — здесь появится его полное описание.</div>`}</aside>
    </div>`;
  }

  /** Отметка «Путь архетипа выбран / не выбран» + быстрые кнопки добавить. */
  _pathNeedBadge(a) {
    const need = requiredPathKeys(a), have = this.S.paths.map(p => p.key);
    if (!need.length) return "";
    if (need.some(k => have.includes(k))) return `<span class="cg-need ok"><i class="fa-solid fa-circle-check"></i>выбран</span>`;
    const warn = `<span class="cg-need warn"><i class="fa-solid fa-triangle-exclamation"></i>не выбран:</span>`;
    const alignIdx = Math.max(0, STEPS.findIndex(s => s.key === "align"));
    if (need.length > 4) return `${warn}<a class="cg-pill add" data-go="${alignIdx}"><i class="fa-solid fa-route"></i>выбрать на этапе «Пути»</a>`;
    return warn + need.map(k => `<a class="cg-pill add" data-path="${k}"><i class="fa-solid fa-plus"></i>${esc(AZURIANE_PATHS[k].label)}</a>`).join("");
  }

  _legionBlock() {
    const S = this.S, lg = getLegion(S.legion), cl = getLegion(S.cultLegion);
    return `<div class="cg-sec"><h4><i class="fa-solid fa-dna"></i>Легион <small>геносемя и культура выбираются отдельно</small></h4>
      <div class="cg-legions">${LEGIONS.map(l => `<a class="cg-legion ${l.id === S.legion ? "on" : ""}" data-legion="${l.id}" data-tooltip="${esc(l.name)}"><b>${esc(l.num)}</b><small>${esc(l.name)}</small></a>`).join("")}</div>
      ${lg ? `<div class="cg-legion-info">
        <dl class="cg-dl"><dt>Геносемя</dt><dd>${esc(lg.geneseed || "")}</dd><dt>Проклятье</dt><dd>${esc(lg.curse || "—")}</dd></dl>
        <div class="cg-row"><label>Орден / банда</label><div class="cg-pills">
          <a class="cg-pill ${!S.chapter ? "on" : ""}" data-chapter="">Весь легион</a>
          ${(lg.chapters || []).map(c => `<a class="cg-pill ${S.chapter === c.id ? "on" : ""}" data-chapter="${c.id}">${esc(c.name)}</a>`).join("")}
        </div></div>
        <div class="cg-row"><label>Культура</label><select data-cult>
          <option value="">Как у геносемени</option>${LEGIONS.map(l => `<option value="${l.id}" ${l.id === S.cultLegion ? "selected" : ""}>${esc(l.num)} — ${esc(l.name)}</option>`).join("")}
        </select>${cl ? `<select data-cultch><option value="">Весь легион</option>${(cl.chapters || []).map(c => `<option value="${c.id}" ${c.id === S.cultChapter ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select>` : ""}</div>
        <p class="cg-hint">Культуру можно перенять у другого легиона: геносемя остаётся своим (например, Повелитель Ночи в Чёрном Легионе).</p>
      </div>` : ""}${this._nlState().any ? this._nlOriginBlock() : ""}</div>`;
  }

  /** Происхождение Повелителя Ночи или Путь во тьму Приёмного Сына (Liber Noctis, гл. III) — необязательно. */
  _nlOriginBlock() {
    const S = this.S, st = this._nlState(), o = nlOrigin(S.nlOrigin), list = originsFor(st.cloaked);
    const PATH = { loyalist: "Путь Трона", renegade: "Путь Ренегата", heretic: "Путь Хаоса" }[S.align] || "";
    const label = st.cloaked ? "Путь во тьму" : "Происхождение";
    const hint = st.cloaked
      ? "Приёмный Сын: геносемя своё, культура — Тактика Террора; в доспехе Легиона он тоже Облачённый в Ночь. Нет Оккулоба и Рока Ночного Призрака; трейт «Приёмный Сын» до Кровавого Крещения."
      : "Сын Нострамо по крови: Оккулоб, Рок Ночного Призрака, Нострамский язык.";
    return `<div class="cg-nl"><div class="cg-nl-head"><img src="systems/warhammer-dbc/assets/elite-icons/elite-nightlords.webp" alt=""/><div>
        <b>Liber Noctis · ${st.cloaked ? "Приёмный Сын" : "Сын Нострамо"}</b><small>${esc(hint)}</small>
        ${PATH ? `<small>${esc(PATH)} — по мировоззрению (гл. V).</small>` : ""}</div></div>
      <div class="cg-row cg-nl-origin"><label>${label}</label><div class="cg-pills">
        <a class="cg-pill ${!S.nlOrigin ? "on" : ""}" data-nl-origin="">Не выбрано</a>
        ${list.map(x => `<a class="cg-pill ${S.nlOrigin === x.key ? "on" : ""}" data-nl-origin="${x.key}" data-tooltip="${esc(x.text)}"><small>${esc(x.roll)}</small> ${esc(x.name)}</a>`).join("")}
        <a class="cg-pill" data-nl-origin="roll"><i class="fa-solid fa-dice-d10"></i>d10</a>
      </div></div>${o ? `<p class="cg-hint"><b>${esc(o.name)}.</b> ${esc(o.text)}</p>` : `<p class="cg-hint">Liber Noctis, гл. III: ${st.cloaked ? "как чужак пришёл в Ночь" : "где воин стал Повелителем Ночи"}. Даёт черту с прибавками и навыки.</p>`}</div>`;
  }
}
