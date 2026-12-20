// module/apps/chargen/step-origin.mjs
// Этап I мастера создания: Раса, Субраса, Прошлое, Дом Навигатора, Гено-Сплайс, Стартовый XP и опции Аэльдари.

import { RACES, RACE_GROUPS, SUBRACES, SUBRACE_DATA } from "../../constants/races.mjs";
import { CHARACTERISTICS } from "../../constants/characteristics.mjs";
import { ruTalentString, ruGearString, displayName } from "../../sheets/character/shared.mjs";
import { NAVIGATOR_HOUSES, NAVIGATOR_MUTATION_BY_KEY } from "../../constants/navigator-houses.mjs";
import {
  SPLICE_ADAPTATIONS, SPLICE_GROUP_BY_KEY, SPLICE_UNNATURAL_STATS,
  SPLICE_UNNATURAL_META, SPLICE_MAX_EXTRAS, computeSpliceSummary, spliceResolvedTraits
} from "../../constants/splice-adaptations.mjs";
import { racePortraitUrl, subracePortraitUrl } from "../../constants/chargen-iconography.mjs";
import { isAeldariBranch, resolveChoicePicks } from "../../constants/aeldari-chargen.mjs";
import { fastLearnerPctFromCreation, applyFastLearnerXp } from "../../constants/fast-learner.mjs";
import { esc } from "../../helpers/html.mjs";
import {
  RACE_LOOK, archetypesFor, inheritedSubracesOf, walksPaths,
  RACE_FACTS, pointBuyBudget, charShiftBudget
} from "./constants.mjs";
import { filterRemovedTraits } from "../../sheets/character/creation/race-legion.mjs";
import { PRIMARIS_RACE_GEAR } from "../../sheets/character/creation/gear-grant.mjs";
import { radarSVG, sparkBars, medal } from "./visuals.mjs";
import { renderTalentChipsHtml, renderTraitChipHtml } from "./tooltips.mjs";

export function fmtSigned(v) {
  return v > 0 ? `+${v}` : `−${Math.abs(v)}`;
}

export function shortSnippet(text, maxLen = 135) {
  const s = String(text || "").replace(/\s+/g, " ").trim();
  if (s.length <= maxLen) return s;
  return `${s.slice(0, maxLen - 1).trim()}…`;
}

export function renderChoicePickersHtml(specs = [], picksMap = {}, dataAttr = "ael-pick", { solarBrother = "", title = "" } = {}) {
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

export class CharGenOriginMixin {
  // ── I. Происхождение ─────────────────────────────────────────────────────
  _origin() {
    const S = this.S, r = this.race;
    const groups = RACE_GROUPS.map(g => `<a class="cg-chip ${g.label === S.group ? "on" : ""}" data-group="${esc(g.label)}">${esc(g.label)}<em>${g.races.filter(k => RACES[k]).length}</em></a>`).join("");
    const cards = (RACE_GROUPS.find(g => g.label === S.group)?.races || []).filter(k => RACES[k]).map(k => {
      const x = RACES[k], na = archetypesFor(k).length;
      const look = x.pastRaces
        ? `<span class="cg-pasts" data-tooltip="${x.chars ? "Доступное Прошлое расы" : "Характеристики — от Прошлого"}">${x.pastRaces.map(p => medal(p, "xxs")).join("")}</span>`
        : x.chars ? sparkBars(x.chars)
        : `<small class="cg-note">—</small>`;
      return `<a class="cg-card cg-race ${k === S.raceKey ? "on" : ""}" data-race="${k}" style="--mc:${RACE_LOOK[k]?.c || "#9dffc9"}">
        <span class="cg-race-bust"><img class="cg-race-bust-img" src="${esc(racePortraitUrl(k))}" alt="${esc(x.label)}" width="110" height="110" decoding="sync"/></span><b>${esc(x.label)}</b>${look}
        <span class="cg-race-tags">${x.size ? `<span class="cg-tag">Разм. ${x.size > 0 ? "+" : ""}${x.size}</span>` : ""}${x.pastRaces ? `<span class="cg-tag past">прошлое</span>` : ""}<span class="cg-tag" data-tooltip="Доступно архетипов"><i class="fa-solid fa-user-shield"></i>${na}</span></span>
      </a>`;
    }).join("");
    const { past: pastR, sub } = this.resolved;
    const bundle = this._aeldariBundle();
    const statSrc = r?.chars ? r : pastR;
    const base = this.sheet._creationCharSum({ race: r, past: pastR, sub });
    for (const [k, v] of Object.entries(bundle?.resolvedSubMods || {})) {
      if (v) base[k] = (base[k] || 0) + v;
    }
    const traitChip = t => renderTraitChipHtml(t);
    const stripImmort = Boolean(S.drukhariDropImmortality);
    const displayRaceTraits = (S.raceKey === "splice"
      ? spliceResolvedTraits(r?.traits || [], { base: S.spliceBase, extras: S.spliceExtras, unnatural: S.spliceUnnatural })
      : filterRemovedTraits(r?.traits || [], sub))
      .filter(t => !stripImmort || !/price\s+of\s+immortality|цена\s+бессмертия/i.test(String(t || "")));
    const displayPastTraits = ((S.raceKey === "ynnari" || S.raceKey === "harlequin") && this._pastKey() === "drukhari")
      ? (pastR?.traits || []).filter(t => !/through\s+the\s+pain|godless|сквозь\s+боль|безбожн/i.test(String(t || "")))
      : (pastR?.traits || []);
    const traits = displayRaceTraits.map(traitChip).join("");
    const pastTraits = displayPastTraits.map(traitChip).join("");
    const subTraits = (sub?.traits || []).map(traitChip).join("");
    const subs = inheritedSubracesOf(S.raceKey, S.ynnariPast, S.harlequinPast)
      .filter(k => SUBRACES[k] && (!SUBRACE_DATA[k]?.loyalOnly || S.align === "loyalist"));
    const isInheritedSub = S.raceKey === "ynnari" || S.raceKey === "harlequin";
    const modTags = d => Object.entries(d?.charMods || {}).map(([c, v]) => `<span class="cg-tag ${v > 0 ? "up" : "down"}">${CHARACTERISTICS[c]?.abbr || c} ${v > 0 ? "+" : ""}${v}</span>`).join("");
    const subChoicePicker = bundle?.subChoiceSpecs?.length
      ? renderChoicePickersHtml(bundle.subChoiceSpecs, S.subCharPicks, "sub-pick", { title: `${sub?.label || "Субраса"}: выбор характеристик` })
      : "";
    const raceXpCost = Math.max(0, Number(r?.cost) || 0);
    const raceMinXp = Math.max(raceXpCost, Number(r?.minStartXp) || 0);
    const waiveTrueborn = S.subKey === "truebornDrukhari" && Boolean(bundle?.waiveTruebornXp);
    const subXpCost = waiveTrueborn ? 0 : Math.max(0, Number(sub?.cost) || 0);
    const originBonusXp = Math.max(0, Number(bundle?.bonusXp) || 0);
    const totalOriginXpCost = raceXpCost + subXpCost;
    const minNeededXp = Math.max(raceMinXp, totalOriginXpCost);
    const startXpVal = Math.max(0, Number(S.xpStart) || 0);
    const flPct = fastLearnerPctFromCreation({
      raceKey: S.raceKey, race: r, past: pastR, sub,
      spliceAdaptations: S.raceKey === "splice" ? { base: S.spliceBase, extras: S.spliceExtras } : null
    });
    const flCalc = applyFastLearnerXp(startXpVal, flPct);
    const effectiveStartXp = flCalc.total + originBonusXp;
    const xpShort = minNeededXp > 0 && effectiveStartXp < minNeededXp;
    const xpPresets = [0, 1000, 2500, 3000, 6000, 9000, 12000, 20000];
    const flSign = flPct > 0 ? `+${flPct}%` : `${flPct}%`;
    const flXpNote = flPct !== 0
      ? `<p class="cg-hint cg-fl-hint"><i class="fa-solid fa-bolt"></i> <b>Ловит на Лету (${flSign}):</b> ${startXpVal > 0
          ? `${startXpVal} ${flCalc.bonus >= 0 ? "+" : "−"} ${Math.abs(flCalc.bonus)} = <b>${flCalc.total} XP</b> к стартовому опыту`
          : `применится к стартовому опыту и к опыту за сессии`}</p>`
      : "";
    const originXpNote = originBonusXp > 0
      ? `<p class="cg-hint"><i class="fa-solid fa-gift"></i> <b>Бонус происхождения:</b> +${originBonusXp} XP к стартовому опыту (итого <b>${effectiveStartXp} XP</b>).</p>`
      : "";
    const waiveXpNote = waiveTrueborn
      ? `<p class="cg-hint"><i class="fa-solid fa-crown"></i> <b>Кабал Умирающего Солнца:</b> стоимость субрасы «Истиннорождённый» (1500 XP) обнулена.</p>`
      : "";
    const xpBarHtml = `<div class="cg-sec cg-xp-sec">
      <h4><i class="fa-solid fa-coins"></i>Стартовый опыт кампании (XP) <small>влияет на цену расы/субрасы, Шаги Путей и таланты «Смелости»</small></h4>
      <div class="cg-xp-bar">
        <label class="cg-xp-field"><span>Стартовый XP</span><input type="number" class="cg-xp-input" data-xp-start value="${startXpVal}" min="0" step="100"/></label>
        <div class="cg-pills cg-xp-presets">${xpPresets.map(v => `<a class="cg-pill ${startXpVal === v ? "on" : ""}" data-xp-preset="${v}">${v}</a>`).join("")}</div>
      </div>
      ${flXpNote}${originXpNote}${waiveXpNote}
      ${minNeededXp > 0 ? `<div class="cg-boon ${xpShort ? "warn" : "ok"} cg-sub-xp-box">
        <h5><i class="fa-solid ${xpShort ? "fa-triangle-exclamation" : "fa-circle-check"}"></i>${raceXpCost > 0 ? `Раса «${esc(r?.label || S.raceKey)}»: −${raceXpCost} XP${raceMinXp > raceXpCost ? ` (мин. ${raceMinXp} XP)` : ""}` : ""}${raceXpCost > 0 && subXpCost > 0 ? " · " : ""}${subXpCost > 0 ? `Субраса «${esc(sub?.label || SUBRACES[S.subKey] || S.subKey)}»: −${subXpCost} XP` : ""}</h5>
        <p>${xpShort
          ? `Итоговый стартовый опыт (${effectiveStartXp} XP) меньше требуемого (${minNeededXp} XP). Можно продолжить по решению ГМа или поднять стартовый XP.`
          : `После вычета стартовой цены (${totalOriginXpCost} XP) останется свободно <b>${effectiveStartXp - totalOriginXpCost} XP</b>.`}</p>
        ${xpShort ? `<div class="cg-xp-fix"><a class="cg-pill on" data-xp-preset="${minNeededXp}"><i class="fa-solid fa-arrow-up"></i>Установить стартовый XP = ${minNeededXp}</a></div>` : ""}
      </div>` : ""}
      ${walksPaths(S) ? `<p class="cg-hint"><i class="fa-solid fa-route"></i> Стартовых Шагов Путей Азуриан при ${effectiveStartXp} XP: <b>${this._pathStepBudget()}</b> (4 базовых + ${this._pathStepBudget() - 4} за стартовый XP).</p>` : ""}
    </div>`;
    const subCards = subs.length ? `<div class="cg-sec"><h4><i class="fa-solid fa-code-branch"></i>${isInheritedSub ? "Субраса (от Прошлого)" : "Субраса"} <small>необязательно · стоит опыта</small></h4>
      <div class="cg-subs cg-subraces">
        <a class="cg-sub cg-sub-none ${!S.subKey ? "on" : ""}" data-sub="">
          ${medal(S.raceKey, "xs")}
          <span class="cg-sub-none-tx"><b>Без субрасы</b><small>Чистая линия своей расы</small></span>
          <em class="cg-sub-xp is-free">0 XP</em>
        </a>
        ${subs.map(k => {
          const d = SUBRACE_DATA[k];
          const hqMandrakeNote = S.raceKey === "harlequin" && k === "mandrake"
            ? `<span class="cg-tag up">требуется Маска Разбитого Миража</span>` : "";
          const xpTag = d?.cost ? `<em class="cg-sub-xp">${d.cost} XP</em>` : `<em class="cg-sub-xp is-free">0 XP</em>`;
          return `<a class="cg-sub cg-subrace-card ${S.subKey === k ? "on" : ""}" data-sub="${esc(k)}">
            <span class="cg-sub-bust"><img class="cg-sub-bust-img" src="${esc(subracePortraitUrl(k))}" alt="${esc(SUBRACES[k])}" width="86" height="106" decoding="sync"/></span>
            <span class="cg-sub-info">
              <span class="cg-sub-top"><b>${esc(SUBRACES[k])}</b><span class="cg-sub-meta">${d?.god ? `<em class="god">${esc(d.god)}</em>` : ""}${xpTag}</span></span>
              ${modTags(d) || hqMandrakeNote ? `<span class="cg-subtags">${modTags(d)}${hqMandrakeNote}</span>` : ""}
              <small data-tooltip="${esc(d?.effect || "")}">${esc(d?.effect || "")}</small>
            </span>
          </a>`;
        }).join("")}
      </div>${subChoicePicker}</div>` : "";
    const aelToggles = this._aeldariCampaignTogglesHtml();
    const house = this.navigatorHouse;
    const houseSection = S.subKey === "navigator" ? `<div class="cg-sec cg-navigator-houses"><h4><i class="fa-solid fa-eye"></i>Дом Навис Нобилитэ <small>обязательно · Книга Пустоты, стр. 179–180</small></h4>
      <div class="cg-subs">${Object.values(NAVIGATOR_HOUSES).map(h => `<a class="cg-sub cg-nav-house ${S.navigatorHouse === h.key ? "on" : ""}" data-nav-house="${h.key}">
        <span class="cg-subhead"><b>${esc(h.name)}</b><em>${h.randomMutations ? `${h.randomMutations} случ. мутац.` : "мутация на выбор"}</em></span>
        <small>${esc(h.description)}</small></a>`).join("")}</div>
      ${house ? `<div class="cg-nav-house-detail"><b>${esc(house.title)}</b>${house.talents?.length ? `<div class="cg-hw-grants">${renderTalentChipsHtml(house.talents)}</div>` : ""}<p>${esc([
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
      const unnatRow = `<div class="cg-row"><label>Сверхъест. (2)</label><div class="cg-pills">${SPLICE_UNNATURAL_STATS.map(st => {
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
          const badge = isExtra ? `<em>Доп. (−5% ЛнЛ)</em>` : isInBase ? `<em>В базе</em>` : isAdv ? `<em>Продвинутая</em>` : "";
          return `<a class="cg-sub ${isExtra ? "on" : ""} ${disabled ? "is-disabled" : ""}" data-splice-extra="${item.key}"${disabled ? ` aria-disabled="true" style="opacity:.45;cursor:not-allowed;"` : ""} data-tooltip="${esc(item.benefit)}">
            <span class="cg-subhead"><b>${esc(item.name)}</b>${badge}</span>
            <small>${esc(item.short)}</small></a>`;
        }).join("")}</div></div>`;
      }).join("");
      spliceSection = `<div class="cg-sec cg-splice-adaptations">
        <h4><i class="fa-solid fa-dna"></i>Гено-Сплайс: Адаптации и Сверхъестественная х-ка (2) <small>корбук, стр. 12</small></h4>
        <div class="cg-boon"><h5><i class="fa-solid fa-scale-balanced"></i>Ловит на Лету: ${esc(flText)} · Нестабильный Геном: +${sp.unstableGenomeBonus} к урону в хар-ки</h5>
          <p>Выберите характеристику для Сверхъест. (2) и по 1 базовой адаптации из трёх списков. Дополнительно можно взять до ${SPLICE_MAX_EXTRAS} адаптаций (включая Продвинутые) — каждая снижает «Ловит на Лету» на 5% и усиливает «Нестабильный Геном» на +1.</p></div>
        ${unnatRow}
        ${baseBlocks}
        <div class="cg-splice-extras"><h4><i class="fa-solid fa-flask"></i>Дополнительные адаптации <small>${sp.extraCount}/${SPLICE_MAX_EXTRAS} · взамен на −5% «Ловит на Лету» за каждую</small></h4>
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
          ${statSrc?.talents?.length ? `<dt>Таланты</dt><dd>${renderTalentChipsHtml(statSrc.talents)}</dd>` : ""}
          ${statSrc?.gear ? `<dt>Снаряжение</dt><dd>${esc(ruGearString(S.subKey === "primaris" ? PRIMARIS_RACE_GEAR : statSrc.gear))}</dd>` : ""}
          ${r?.skillsNote ? `<dt>Заметка</dt><dd>${esc(r.skillsNote)}</dd>` : ""}
        </dl>
        ${traits ? `<h5>Расовые черты <em>${displayRaceTraits.length}</em></h5><div class="cg-traits">${traits}</div>` : ""}
        ${pastTraits ? `<h5>От Прошлого <em>${displayPastTraits.length}</em></h5><div class="cg-traits">${pastTraits}</div>` : ""}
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
      const rollNote = S.drukhariDropImmortality && S.infDropRoll > 0 ? ` (выпало +${S.infDropRoll} Влияния)` : "";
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
}
