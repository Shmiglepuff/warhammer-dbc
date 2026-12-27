// module/apps/chargen/step-align-loyalist.mjs
// Этапы II–III мастера создания: Мировоззрение, Добродетель, Происхождение лоялиста, Архетип, Легион и Liber Noctis.

import { CHARACTERISTICS } from "../../constants/characteristics.mjs";
import { LEGIONS, getLegion } from "../../constants/legions.mjs";
import { nlOrigin, originsFor } from "../../nightlords/chargen.mjs";
import { AZURIANE_PATHS } from "../../constants/aeldari-paths.mjs";
import { ruTalentString, ruTraitEntry, ruGearString } from "../../sheets/character/shared.mjs";
import { LOYAL_VIRTUES } from "../../constants/imperial-faith.mjs";
import { MINDSETS, LOYALIST_ORIGINS, originByKey, AFFILIATIONS, affilKindFor, affilEntry } from "../../loyalists/throne.mjs";
import { isAeldariBranch } from "../../constants/aeldari-chargen.mjs";
import { isNecronRace } from "../../constants/necrons/chargen.mjs";
import { esc } from "../../helpers/html.mjs";
import { CH, STEPS, RACE_LOOK, ALIGNS, ARCH_GROUP_ORDER, archGroupOf, archSubgroupLabel, walksPaths, requiredPathKeys } from "./constants.mjs";
import { sysPath, archIcon, medal } from "./visuals.mjs";
import { renderChoicePickersHtml } from "./step-origin.mjs";
import { renderTalentChipsHtml, renderTraitChipHtml, describeTraitEntry } from "./tooltips.mjs";

export class CharGenAlignLoyalistMixin {
  // ── II. Мировоззрение / Происхождение Аэльдари ───────────────────────────
  _align() {
    const S = this.S;
    if (isNecronRace(S.raceKey)) return this._necronOriginStep();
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
        <p class="cg-hint">Эта раса не относится к Лоялистам, Ренегатам или Еретикам — механики Империума и Хаоса к ней не применяются.</p></div>${hwHtml}`;
    }
    const virtues = this._needsVirtue() ? `<section class="cg-virtues">
        <header><b>Добродетель Императора <em class="cg-opt">необязательно</em></b><small>Отражение одного из Богов: Знамения, Прегрешения и траты Очков Судьбы (Книга Трона, гл. I). Продвижения по умолчанию покупаются по Склонностям; цены по Добродетели — вариант по решению ГМа. Повторный клик снимает выбор.</small></header>
        <div class="cg-virtue-grid">${LOYAL_VIRTUES.map(v => `<a class="cg-virtue ${S.virtue === v.key ? "on" : ""}" data-virtue="${v.key}" style="--vc:${v.color}">
          <span class="sig is-crest"><img src="${foundry.utils.getRoute(v.crest || v.sigil)}" alt="${esc(v.label)}" loading="lazy"/></span>
          <b>${v.label}</b><em>отражение: ${v.mirror}</em><p>${v.focus}</p><small>${v.fate}</small></a>`).join("")}</div>
      </section>` : "";
    const allowedAligns = S.raceKey === "custodes"
      ? ALIGNS.filter(a => a.key === "loyalist")
      : S.raceKey === "naga"
        ? ALIGNS.filter(a => a.key !== "loyalist")
        : ALIGNS;
    return `<div class="cg-aligns ${virtues ? "with-virtues" : ""}">${allowedAligns.map(a => `<a class="cg-align ${S.align === a.key ? "on" : ""}" data-align="${a.key}" style="--ac:${a.c}">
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
    const ruFriendly = (txt) => txt
      ? txt.split(/,\s*/).map(tok => {
          const sk = this.sheet._ruSkills(tok);
          return sk !== tok ? sk : ruTalentString(tok);
        }).join(", ")
      : "";
    const cards = A.list.map(e => `<a class="cg-orig ${S.loyAffil === e.name ? "on" : ""}" data-loy-affil="${esc(e.name)}" data-tooltip="${esc(`${e.feature}. ${e.text}`)}">
        <b>${esc(e.name)}</b><small>${esc(e.modsText || ruFriendly(e.friendly) || e.spec || "")}</small></a>`).join("");
    return `<section class="cg-sec cg-loy-origin"><h4><i class="fa-solid fa-flag"></i>${A.label} <small>Книга Трона, гл. VIII · необязательно</small></h4>
      <div class="cg-origs">${cards}</div>
      ${cur ? `<div class="cg-orig-text"><b>${esc(cur.feature)}.</b> ${esc(cur.text)}${cur.friendly ? ` <em>Дружественны: ${esc(ruFriendly(cur.friendly))}.</em>` : ""}${cur.gear ? ` <em>Снаряжение: ${esc(ruGearString(cur.gear))}.</em>` : ""}</div>` : ""}</section>`;
  }

  // ── Книга Трона, гл. II: Мировоззрение лоялиста и Происхождение ─────────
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

  // ── III. Архетип ─────────────────────────────────────────────────────────
  _archStep() {
    const S = this.S, list = this._archList();
    if (!list.length) return `<div class="cg-paths"><i class="fa-solid fa-route"></i><h3>Архетип не выбирается</h3>
      <p>Для этой расы в книгах нет стартовых архетипов — роль задаётся расовыми чертами.</p></div>`;
    const groupOf = a => archGroupOf(a, S.align);
    const groupOrderIdx = name => {
      const i = ARCH_GROUP_ORDER.indexOf(name);
      return i >= 0 ? i : 999;
    };
    const groups = [...new Set(list.map(([, a]) => groupOf(a)))].sort((x, y) => {
      const d = groupOrderIdx(x) - groupOrderIdx(y);
      return d !== 0 ? d : x.localeCompare(y, "ru");
    });
    const g = groups.includes(S.archGroup) ? S.archGroup : "";
    const shown = list.filter(([, a]) => !g || groupOf(a) === g);
    const a = this.arch;
    const bundle = this._aeldariBundle();
    const archChoiceHtml = a && bundle?.archChoiceSpecs?.length
      ? renderChoicePickersHtml(bundle.archChoiceSpecs, S.archCharPicks, "arch-pick", { title: "Выбор характеристик архетипа" })
      : "";
    const groupLabel = x => x.replace(/^Империум\s*—\s*/i, "");
    const chips = groups.length > 1 ? `<div class="cg-arch-tools">
      <label class="cg-arch-search"><i class="fa-solid fa-magnifying-glass"></i><input type="search" data-arch-search value="${esc(S.archSearch || "")}" placeholder="Найти архетип…" autocomplete="off"/></label>
      <div class="cg-arch-chips"><a class="cg-chip ${!g ? "on" : ""}" data-agroup="">Все<em>${list.length}</em></a>${groups.map(x =>
        `<a class="cg-chip ${x === g ? "on" : ""}" data-agroup="${esc(x)}">${esc(groupLabel(x))}<em>${list.filter(([, y]) => groupOf(y) === x).length}</em></a>`).join("")}</div>
    </div>` : "";
    const card = ([k, x]) => {
      const subLbl = archSubgroupLabel(x, S.align);
      const grpLbl = groupOf(x);
      return `<a class="cg-card cg-arch ${k === S.archKey ? "on" : ""}" data-arch="${k}" data-search="${esc(`${x.name} ${subLbl} ${grpLbl}`.toLowerCase())}" style="--mc:${RACE_LOOK[x.race]?.c || "#9dffc9"}">
        <span class="ico">${archIcon(k, x)}</span>
        <b>${esc(x.name)}</b>${groups.length > 1 ? `<small class="grp">${esc(subLbl)}</small>` : ""}
        <span class="tags">${x.wounds ? `<span class="cg-tag"><i class="fa-solid fa-heart"></i>${esc(x.wounds)}</span>` : ""}${x.startCor ? `<span class="cg-tag warn" data-tooltip="Стартовая Порча архетипа"><i class="fa-solid fa-biohazard"></i>+${esc(String(x.startCor))} Порча</span>` : ""}${Object.entries(x.charBonus || {}).map(([c, v]) => `<span class="cg-tag up">${CHARACTERISTICS[c]?.abbr || c} ${v > 0 ? "+" : ""}${v}</span>`).join("")}</span>
      </a>`;
    };
    const grouped = !g && groups.length > 1;
    const cards = grouped
      ? groups.map(x => `<div class="cg-arch-group" data-arch-group><h4>${esc(groupLabel(x))}</h4><div class="cg-grid archs">${shown.filter(([, y]) => groupOf(y) === x).map(card).join("")}</div></div>`).join("")
      : `<div class="cg-grid archs">${shown.map(card).join("")}</div>`;
    const legion = S.raceKey === "astartes" ? this._legionBlock() : "";
    return `<div class="cg-split">
      <div class="cg-col">${chips}${cards}${legion}${this._affilBlock()}</div>
      <aside class="cg-detail">${a ? `
        <div class="cg-hero arch"><span class="cg-medal lg" style="--mc:${RACE_LOOK[a.race]?.c || "#9dffc9"}"><span class="ring"></span>${archIcon(S.archKey, a)}</span>
          <div><h3>${esc(a.name)}</h3><p>${esc(a.desc || "")}</p></div></div>
        <div class="cg-kpis">
          <span><small>Раны</small><b>${esc(a.wounds || "—")}</b></span>
          ${a.infRoll ? `<span><small>Влияние</small><b>${esc(a.infRoll)}</b></span>` : (a.infBase != null ? `<span><small>Влияние</small><b>${esc(String(a.infBase))}</b></span>` : "")}
          ${a.startCor ? `<span class="warn" data-tooltip="Стартовая Порча архетипа"><small>Порча</small><b>+${esc(String(a.startCor))}</b></span>` : ""}
          ${a.isPsyker ? `<span class="psy"><small>Дар</small><b>Псайкер</b></span>` : ""}
          ${a.isTechpriest ? `<span class="tech"><small>Культ</small><b>Механикус</b></span>` : ""}
          ${a.isCryptek ? `<span class="tech"><small>Конклав</small><b>Криптек CR ${a.cryptekRank || 1}</b></span>` : ""}
        </div>
        <dl class="cg-dl">
          ${Object.keys(a.charBonus || {}).length ? `<dt>Бонус</dt><dd>${Object.entries(a.charBonus).map(([c, v]) => `${CHARACTERISTICS[c]?.label || c} ${v > 0 ? "+" : ""}${v}`).join(", ")}</dd>` : ""}
          ${a.charChoice ? `<dt>Выбор</dt><dd>${esc(a.charChoice)}</dd>` : ""}
          ${a.requiredPath ? `<dt>Путь</dt><dd>${esc(a.requiredPath)}${walksPaths(S) ? this._pathNeedBadge(a) : ""}</dd>` : ""}
          ${a.skills ? `<dt>Навыки</dt><dd>${esc(this.sheet._ruSkills(a.skills))}</dd>` : ""}
          ${a.skillsNote ? `<dt></dt><dd class="note">${esc(a.skillsNote)}</dd>` : ""}
          ${a.talents ? `<dt>Таланты</dt><dd>${renderTalentChipsHtml(a.talents)}</dd>` : ""}
          ${a.talentsNote ? `<dt>${a.talents ? "" : "Таланты"}</dt><dd class="note">${esc(a.talentsNote)}</dd>` : ""}
          ${a.gear ? `<dt>Снаряжение</dt><dd>${esc(ruGearString(a.gear))}</dd>` : ""}
        </dl>
        ${archChoiceHtml}
        ${this._necronCryptekDisciplineBlockHtml?.() || ""}
        ${a.startCor && typeof a.startCor === "string" && /[dк]/i.test(a.startCor) && S.raceKey !== "harlequin" && S.subKey !== "eldanar" ? (() => {
          const corVal = Math.max(0, Math.floor(Number(S.archCorRollVal) || 0));
          const diceNote = Array.isArray(S.archCorRollDice) && S.archCorRollDice.length
            ? ` <em class="cg-tag">${esc(S.archCorRollDice.join(" + "))} = ${corVal}</em>` : "";
          return `<div class="cg-aspir-sub cg-hw-cor cg-arch-cor">
            <span class="cg-aspir-sub-lbl"><i class="fa-solid fa-biohazard"></i> Стартовая Порча (${esc(a.startCor)}):${diceNote}</span>
            <div class="cg-hw-cor-row">
              <button type="button" class="cg-raw cg-mini" data-act="arch-roll-cor"><i class="fa-solid fa-dice"></i>Бросить ${esc(a.startCor)}</button>
              <input type="number" class="cg-hw-cor-input" data-arch-cor-val value="${corVal > 0 ? corVal : ""}" min="0" max="50" placeholder="авто"/>
              <small class="cg-hint">Если не бросать заранее — ${esc(a.startCor)} бросится автоматически при создании.</small>
            </div>
          </div>`;
        })() : ""}
        ${a.trait ? (() => { const trInfo = describeTraitEntry(a.trait); return `<div class="cg-boon"><h5><i class="fa-solid fa-star"></i>${esc(ruTraitEntry(a.trait.name))}</h5><p>${esc(trInfo.description || "")}</p></div>`; })() : ""}
        ${a.extraTraits?.length ? `<h5>Доп. черты архетипа <em>${a.extraTraits.length}</em></h5><div class="cg-traits">${a.extraTraits.map(renderTraitChipHtml).join("")}</div>` : ""}
      ` : `<div class="cg-empty"><i class="fa-solid fa-hand-pointer"></i>Выберите архетип слева — здесь появится его полное описание.</div>`}</aside>
    </div>`;
  }

  _pathNeedBadge(a) {
    const need = requiredPathKeys(a), have = this.S.paths.map(p => p.key);
    if (!need.length) return "";
    if (need.some(k => have.includes(k))) return `<span class="cg-need ok"><i class="fa-solid fa-circle-check"></i>выбран</span>`;
    const warn = `<span class="cg-need warn"><i class="fa-solid fa-triangle-exclamation"></i>не выбран:</span>`;
    const alignIdx = Math.max(0, STEPS.findIndex(s => s.key === "align"));
    if (need.length > 4) return `${warn}<a class="cg-pill add" data-go="${alignIdx}" data-ael-tab="paths"><i class="fa-solid fa-route"></i>выбрать на этапе «Пути»</a>`;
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
