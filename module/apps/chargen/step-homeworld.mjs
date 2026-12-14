// module/apps/chargen/step-homeworld.mjs
// Хоумрул «Адептус Тяпляпус» (Derbius): блок выбора Родного мира (26 миров) в мастере создания.

import { CHARACTERISTICS } from "../../constants/characteristics.mjs";
import { ruTalentEntry } from "../../sheets/character/shared.mjs";
import { GROUP_SKILL_SPECIALTIES, ruSpecialty } from "../../constants/skills.mjs";
import { HOMEWORLDS } from "../../constants/homeworlds.mjs";
import { esc } from "../../helpers/html.mjs";
import { talentTooltipText, renderTalentChipsHtml, renderTraitChipHtml } from "./tooltips.mjs";

export class CharGenHomeworldMixin {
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
          const tip = talentTooltipText(opt);
          return `<a class="cg-pill ${on ? "on" : ""}" data-hw-talent="${esc(opt)}"${tip ? ` data-tooltip="${esc(tip)}"` : ""}>${esc(ruTalentEntry(opt))}</a>`;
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

      const grantTalentsHtml = fx.talents?.length
        ? `<div class="cg-hw-grants"><small>Таланты:</small>${renderTalentChipsHtml(fx.talents)}</div>`
        : "";
      const grantTraitsHtml = fx.traits?.length
        ? `<div class="cg-hw-grants"><small>Черты:</small><span class="cg-traits">${fx.traits.map(renderTraitChipHtml).join("")}</span></div>`
        : "";

      detailHtml = `<div class="cg-orig-text cg-hw-detail">
        <div class="cg-hw-detail-head">
          <b>${esc(entry.name)} — ${esc(entry.featureName)}.</b>
          <span class="cg-tag up">${esc(entry.modsText)}</span>
          ${!autoOn ? `<span class="cg-tag">только справка</span>` : ""}
        </div>
        <p class="cg-hw-detail-desc">${esc(entry.featureText)}</p>
        ${grantTalentsHtml}${grantTraitsHtml}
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
}
