// module/apps/chargen/step-aeldari-origin.mjs
// Этап II-альт мастера создания: Происхождение всех 5 ветвей Аэльдари и Пути Азуриан.

import { RACES } from "../../constants/races.mjs";
import { CHARACTERISTICS } from "../../constants/characteristics.mjs";
import { AZURIANE_PATHS, PATH_GRADES, PATH_GRADE_ORDER } from "../../constants/aeldari-paths.mjs";
import { PATH_BOOK } from "../../constants/aeldari-path-book.mjs";
import {
  effectiveAeldariBranch, EXODITE_MAIDEN_WORLDS, checkDrukhariOriginRestrictions
} from "../../constants/aeldari-chargen.mjs";
import { AELDARI_WORLDS, AELDARI_CORSAIR_BANDS } from "../../constants/aeldari-origins.mjs";
import {
  DRUKHARI_DISTRICTS, DRUKHARI_KABALS, DRUKHARI_WYCH_CULTS, DRUKHARI_COVENS
} from "../../constants/drukhari-factions.mjs";
import { HARLEQUIN_MASQUES, HARLEQUIN_ROLE_MASKS } from "../../constants/harlequin-masques.mjs";
import { esc } from "../../helpers/html.mjs";
import {
  RACE_LOOK, walksPaths, PATH_GROUP_ICON, PATH_GROUP_COLOR,
  PATH_STEP_COST, pathStepsUsed, requiredPathKeys
} from "./constants.mjs";
import { medal } from "./visuals.mjs";
import { fmtSigned, shortSnippet, renderChoicePickersHtml } from "./step-origin.mjs";
import { firstMissingChoice } from "./choice-helpers.mjs";

export class CharGenAeldariOriginMixin {
  _aeldariOriginStep() {
    const S = this.S;
    const bundle = this._aeldariBundle();
    const eff = effectiveAeldariBranch(S.raceKey, S.ynnariPast);
    const usedSteps = pathStepsUsed(S.paths);
    const pathBudget = this._pathStepBudget();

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
        <p>Экзодиты отвергли Пути миров-кораблей и психокостяные технологии — их души после смерти уходят в <b>Дух Мира</b>. Черта «Экзодит» снимает требование Влияния для миньонов-зверей, расширяет их лимит на <b>+P.b×2</b>, лишает их черт <b>«Зверь»</b> и <b>«Паническое бегство»</b> в вашем присутствии и позволяет обучить до <b>P.b×3</b> зверей командам.</p>
      </div>`;
    }

    const needOriginPick = Boolean(firstMissingChoice(bundle.choiceSpecs, S.aelOriginPicks, S.solarFlareBrother));
    const choicePickersHtml = (activeTab !== "paths" || needOriginPick) && bundle.choiceSpecs.length
      ? renderChoicePickersHtml(bundle.choiceSpecs, S.aelOriginPicks, "ael-pick", {
          solarBrother: S.solarFlareBrother,
          title: "Выбор характеристик происхождения"
        })
      : "";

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
      <p class="cg-hint"><i class="fa-solid fa-circle-info"></i> «Житель Мира-Корабля»: стартовый бюджет <b>${pathBudget} Шагов</b> (4 базовых${bonusSteps > 0 ? ` + ${bonusSteps} за ${S.xpStart || 0} XP` : ""}; таблица XP: 3 000→5, 6 000→6, 12 000→7, 20 000→8, 25 000→9, 30 000→10). Новичок = 1, Следующий = 2, Мастер = 3, Заблудившийся = 4. Стартовые дары Путей выдаются автоматически при создании.</p>`;
  }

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
}
