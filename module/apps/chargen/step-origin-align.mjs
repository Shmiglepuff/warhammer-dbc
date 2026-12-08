// module/apps/chargen/step-origin-align.mjs
// Этапы I–III мастера создания: Происхождение (раса/субраса/Дом Навигатора/Прошлое),
// Мировоззрение / Пути / Добродетель / Происхождение лоялиста, Архетип / Легион / Liber Noctis.

import { RACES, RACE_GROUPS, SUBRACES, SUBRACE_DATA } from "../../constants/races.mjs";
import { CHARACTERISTICS } from "../../constants/characteristics.mjs";
import { LEGIONS, getLegion } from "../../constants/legions.mjs";
import { nlOrigin, originsFor } from "../../nightlords/chargen.mjs";
import { AZURIANE_PATHS, PATH_GRADES, PATH_GRADE_ORDER } from "../../constants/aeldari-paths.mjs";
import { PATH_BOOK } from "../../constants/aeldari-path-book.mjs";
import { ruTalentString, ruTraitEntry, ruGearString, displayName } from "../../sheets/character/shared.mjs";
import { LOYAL_VIRTUES } from "../../constants/imperial-faith.mjs";
import { NAVIGATOR_HOUSES, NAVIGATOR_MUTATION_BY_KEY } from "../../constants/navigator-houses.mjs";
import {
  SPLICE_ADAPTATIONS, SPLICE_GROUP_BY_KEY, SPLICE_UNNATURAL_STATS,
  SPLICE_UNNATURAL_META, SPLICE_MAX_EXTRAS, computeSpliceSummary, spliceResolvedTraits
} from "../../constants/splice-adaptations.mjs";
import { chargenIcon, subraceIconKey } from "../../constants/chargen-iconography.mjs";
import { MINDSETS, LOYALIST_ORIGINS, originByKey, AFFILIATIONS, affilKindFor, affilEntry } from "../../loyalists/throne.mjs";
import { esc } from "../../helpers/html.mjs";
import {
  CH, STEPS, RACE_LOOK, ALIGNS, archetypesFor, archGroupOf, walksPaths,
  PATH_GROUP_ICON, PATH_GROUP_COLOR, PATH_START_STEPS, PATH_STEP_COST, pathStepsUsed,
  requiredPathKeys, RACE_FACTS
} from "./constants.mjs";
import { sysPath, archIcon, radarSVG, sparkBars, medal } from "./visuals.mjs";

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
    const statSrc = r?.chars ? r : pastR; // откуда характеристики/навыки
    const base = this.sheet._creationCharSum({ race: r, past: pastR, sub });
    const traitChip = t => `<span class="cg-trait" data-tooltip="${esc(t.benefit || "")}">${esc(String(t.name).split(" / ").pop())}</span>`;
    const displayRaceTraits = S.raceKey === "splice"
      ? spliceResolvedTraits(r?.traits || [], { base: S.spliceBase, extras: S.spliceExtras, unnatural: S.spliceUnnatural })
      : (r?.traits || []);
    const traits = displayRaceTraits.map(traitChip).join("");
    const pastTraits = (pastR?.traits || []).map(traitChip).join("");
    const subTraits = (sub?.traits || []).map(traitChip).join("");
    const subs = (r?.subraces || []).filter(k => SUBRACES[k]);
    const modTags = d => Object.entries(d?.charMods || {}).map(([c, v]) => `<span class="cg-tag ${v > 0 ? "up" : "down"}">${CHARACTERISTICS[c]?.abbr || c} ${v > 0 ? "+" : ""}${v}</span>`).join("");
    const subCards = subs.length ? `<div class="cg-sec"><h4><i class="fa-solid fa-code-branch"></i>Субраса <small>необязательно · стоит опыта</small></h4>
      <div class="cg-subs">
        <a class="cg-sub ${!S.subKey ? "on" : ""}" data-sub=""><b>Без субрасы</b><small>Чистая линия своей расы</small></a>
        ${subs.map(k => { const d = SUBRACE_DATA[k]; return `<a class="cg-sub ${S.subKey === k ? "on" : ""}" data-sub="${k}">
          <span class="cg-subhead">${chargenIcon(subraceIconKey(k), SUBRACES[k])}<b>${esc(SUBRACES[k])}</b>${d?.cost ? `<em>${d.cost} XP</em>` : ""}${d?.god ? `<em class="god">${esc(d.god)}</em>` : ""}</span>
          ${modTags(d) ? `<span class="cg-subtags">${modTags(d)}</span>` : ""}
          <small data-tooltip="${esc(d?.effect || "")}">${esc(d?.effect || "")}</small></a>`; }).join("")}
      </div></div>` : "";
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
    const bonus = this.sheet._creationBonusRolls(S.raceKey, this._pastKey());
    const hasStats = Object.keys(base).length > 0;
    const facts = RACE_FACTS(statSrc || r).map(([k, v, tip]) => `<span ${tip ? `data-tooltip="${esc(tip)}"` : ""}><small>${k}</small><b>${esc(v)}</b></span>`).join("");
    return `<div class="cg-split">
      <div class="cg-col">
        <div class="cg-chips">${groups}</div>
        <div class="cg-grid races">${cards}</div>
        ${past}${subCards}${houseSection}${spliceSection}
      </div>
      <aside class="cg-detail">
        <div class="cg-hero" style="--mc:${RACE_LOOK[S.raceKey]?.c || "#9dffc9"}">${medal(S.raceKey, "lg")}<div><h3>${esc(r?.label)}${pastR ? ` <small>· ${esc(pastR.label)}</small>` : ""}</h3><p>${esc(r?.desc || "")}</p></div></div>
        ${hasStats ? `<div class="cg-radar-box">${radarSVG(base, base, { size: 210, max: 45 })}<small>Базовые характеристики${sub?.charMods ? " с субрасой" : ""} до броска</small></div>`
          : `<div class="cg-note-box"><i class="fa-solid fa-hourglass-half"></i>Выберите Прошлое — характеристики и черты придут оттуда.</div>`}
        ${facts || hasStats ? `<div class="cg-facts">${hasStats ? `<span><small>Броски</small><b>${9 + bonus}×2d10</b></span>` : ""}${facts}</div>` : ""}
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

  // ── II. Мировоззрение ────────────────────────────────────────────────────
  _align() {
    const S = this.S;
    if (walksPaths(S)) return this._pathsStep();
    if (this._noAlign()) {
      const NOTE = {
        drukhari: ["fa-skull-crossbones", "Ни Трону, ни Тьме — только Комморра", "Друкхари служат лишь себе и своему кабалу. Их души уже обещаны Той-Что-Жаждет — они откупаются чужой болью, а не верностью Империуму или Хаосу."],
        harlequin: ["fa-masks-theater", "Слуги Смеющегося Бога", "Арлекины пляшут между мирами по воле Цегораха. Хаос не властен над их душами — они всегда возвращаются к Смеющемуся Богу."],
        exodite: ["fa-dragon", "Под защитой Мирового Духа", "Экзодиты живут вдали от войн галактики, на Девственных Мирах. Их душу хранит Мировой Дух, а не Пути мира-корабля."],
        ynnari: ["fa-ghost", "Последователи Иннеада", "Иннари верят в бога мёртвых, что однажды пожрёт Слаанеш. Сторона в войне Империума и Хаоса им чужда."]
      }[S.raceKey] || ["fa-gem", "Вне войны Империума и Хаоса", "Аэльдари не выбирают сторону в войне людей и Губительных Сил."];
      return `<div class="cg-paths" style="--mc:${RACE_LOOK[S.raceKey]?.c}">${medal(S.raceKey, "lg")}<h3>${NOTE[1]}</h3><p>${NOTE[2]}</p>
        <p class="cg-hint">Мировоззрение на листе останется «Лоялист» только как служебное значение — тема листа и механики Хаоса к этой расе не применяются.</p></div>`;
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
      </a>`).join("")}</div>${virtues}${this._loyalBlock()}`;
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

  // ── II-бис. Пути (Азуриане, Иннари из мира-корабля) ─────────────────────
  _pathsStep() {
    const S = this.S, need = requiredPathKeys(this.arch);
    const groups = [...new Set(Object.values(AZURIANE_PATHS).map(p => p.group || "Прочие Пути"))];
    const g = groups.includes(S.pathGroup) ? S.pathGroup : groups[0];
    const chosen = S.paths.map(p => p.key);
    const usedSteps = pathStepsUsed(S.paths);
    const remSteps = Math.max(0, PATH_START_STEPS - usedSteps);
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
    const list = S.paths.map((p, i) => {
      const P = AZURIANE_PATHS[p.key];
      const curCost = PATH_STEP_COST[p.grade] || 1;
      const otherSteps = usedSteps - curCost;
      const pills = PATH_GRADE_ORDER.map(gk => {
        const cost = PATH_STEP_COST[gk] || 1;
        const active = p.grade === gk;
        const canAfford = otherSteps + cost <= PATH_START_STEPS;
        const stepWord = cost === 1 ? "шаг" : cost < 5 ? "шага" : "шагов";
        return `<a class="cg-pill ${active ? "on" : ""}${!canAfford && !active ? " is-disabled" : ""}" data-pgrade="${i}:${esc(gk)}"${!canAfford && !active ? ` aria-disabled="true" style="opacity:.4;pointer-events:none;"` : ""} data-tooltip="${esc(`${PATH_GRADES[gk]} (${cost} ${stepWord})`)}">${esc(PATH_GRADES[gk])}</a>`;
      }).join("");
      return `<div class="cg-path-row ${i === S.paths.length - 1 ? "cur" : ""}">
        <span class="n">${i + 1}</span><b>${esc(P?.label || p.key)}</b>
        <span class="cg-pills">${pills}</span>
        ${i === S.paths.length - 1 ? `<span class="cg-tag up" data-tooltip="Последний выбранный Путь станет текущим">текущий</span>` : ""}
        <a class="cg-x" data-pdel="${i}" data-tooltip="Убрать"><i class="fa-solid fa-xmark"></i></a></div>`;
    }).join("");
    const focus = S.paths.length ? PATH_BOOK[S.paths.at(-1).key] : null;
    return `<div class="cg-split">
      <div class="cg-col">
        <div class="cg-chips">${chips}</div>
        <div class="cg-grid paths">${cards}</div>
        <p class="cg-hint"><i class="fa-solid fa-circle-info"></i> «Житель Мира-Корабля»: персонаж начинает с ${PATH_START_STEPS} Шагами в Путях (Новичок = 1, Следующий = 2, Мастер = 3, Заблудившийся = 4). Клик по Пути — добавить или убрать. Дружественные/Запретные навыки и дары Путей настраиваются на вкладке «Способности».</p>
      </div>
      <aside class="cg-detail">
        <div class="cg-hero" style="--mc:${RACE_LOOK.azuriane.c}"><span class="cg-medal lg" style="--mc:${RACE_LOOK.azuriane.c}"><span class="ring"></span><i class="fa-solid fa-route"></i></span>
          <div><h3>Пути <small>${usedSteps}/${PATH_START_STEPS} шагов</small></h3><p>Ай'элетхра — дисциплина, что удерживает душу эльдар от Той-Что-Жаждет.</p></div></div>
        ${list ? `<div class="cg-path-list">${list}</div>` : `<div class="cg-empty"><i class="fa-solid fa-hand-pointer"></i>Выберите Пути слева.</div>`}
        ${need.length ? `<div class="cg-boon ${need.some(k => chosen.includes(k)) ? "ok" : "warn"}"><h5><i class="fa-solid ${need.some(k => chosen.includes(k)) ? "fa-circle-check" : "fa-triangle-exclamation"}"></i>Архетип «${esc(this.arch.name)}»</h5><p>Требует: ${esc(this.arch.requiredPath)}</p></div>` : ""}
        ${focus ? `<h5>${esc(AZURIANE_PATHS[S.paths.at(-1).key]?.label)}</h5><p class="cg-hint">${esc(focus.short || "")}</p>` : ""}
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
