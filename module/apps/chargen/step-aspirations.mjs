// module/apps/chargen/step-aspirations.mjs
// Этап «Стремления» (Гордость / Мотивация / Позор или Слабость) и условный блок
// «Предсказание d100» (хоумрул «Адептус Тяпляпус», включается ГМом через isDivinationsEnabled()).

import { CHARACTERISTICS } from "../../constants/characteristics.mjs";
import {
  ASPIRATIONS, aspirationById, aspirationTablesFor, aspirationDesc, resolveAspirationEffects
} from "../../constants/aspirations.mjs";
import { DIVINATIONS, divinationById, resolveDivinationEffects } from "../../constants/divinations.mjs";
import { isDivinationsEnabled } from "../../helpers/houserules.mjs";
import { ruTalentEntry } from "../../sheets/character/shared.mjs";
import { isAeldariBranch } from "../../constants/aeldari-chargen.mjs";
import { isNecronRace } from "../../constants/necrons/chargen.mjs";
import { esc } from "../../helpers/html.mjs";
import { CH } from "./constants.mjs";

const EMPTY_SLOT = () => ({ id: "", choice: "", up: "", down: ["", ""] });
const EMPTY_ASP_FX = Object.freeze({ chars: {}, inf: 0, wounds: 0, cor: 0, gpMod: 0, extraGearR4: 0, notes: [], unresolved: [] });
const EMPTY_DIV_FX = Object.freeze({ entry: null, chars: {}, wounds: 0, cor: 0, infPoint: 0, talents: [], notes: [], traitNote: "", unresolved: [], summaryText: "" });
const TABLE_ICON = {
  pride: "fa-crown",
  motivation: "fa-fire",
  imperialMotivation: "fa-sun",
  disgrace: "fa-skull",
  weakness: "fa-heart-crack"
};

function fmtDelta(v) {
  return v > 0 ? `+${v}` : `−${Math.abs(v)}`;
}

export class CharGenAspirationsMixin {
  /**
   * Мировоззрение для таблиц Стремлений:
   * для всех 5 ветвей Аэльдари НИКОГДА не показываем «Книга Трона Revised — Мотивация Империума / Слабость» —
   * только нейтральные таблицы Корбука (Гордость / Мотивация / Позор).
   */
  _aspirAlign() {
    return (isAeldariBranch(this.S.raceKey) || isNecronRace(this.S.raceKey)) ? "renegade" : this.S.align;
  }

  /** Кустодии не выбирают Стремления (Книга Трона, гл. II, стр. 17); для Аэльдари и Некронов — опционально по тумблеру ГМа. */
  _aspirationsAllowed() {
    if (this.S.raceKey === "custodes") return false;
    if (isAeldariBranch(this.S.raceKey) || isNecronRace(this.S.raceKey)) return Boolean(this.S.aelAspirationsEnabled);
    return true;
  }

  /** Нормализовать массив из 3 слотов Стремлений и сбросить слоты, не подходящие к текущему мировоззрению. */
  _syncAspirationTables() {
    const S = this.S;
    const tables = aspirationTablesFor(this._aspirAlign());
    const cur = Array.isArray(S.aspirations) ? S.aspirations : [];
    S.aspirations = tables.map((t, i) => {
      const slot = cur[i];
      if (!slot || !slot.id) return EMPTY_SLOT();
      const [tk] = String(slot.id).split(":");
      if (tk !== t.key) return EMPTY_SLOT();
      return {
        id: String(slot.id),
        choice: String(slot.choice || ""),
        up: String(slot.up || ""),
        down: [String(slot.down?.[0] || ""), String(slot.down?.[1] || "")]
      };
    });
  }

  /** Список выбранных Стремлений (независимо от тумблера автоприменения — для Досье и записи). */
  _aspirationSelectedList() {
    if (!this._aspirationsAllowed()) return [];
    this._syncAspirationTables();
    return this.S.aspirations
      .map((slot, idx) => {
        const entry = aspirationById(slot?.id);
        return entry ? { idx, slot, entry } : null;
      })
      .filter(Boolean);
  }

  /** Активные эффекты Стремлений (только если разрешены и включено автоприменение). */
  _aspirationFx() {
    if (!this._aspirationsAllowed() || this.S.aspirAutoApply === false) return EMPTY_ASP_FX;
    this._syncAspirationTables();
    return resolveAspirationEffects(this.S.aspirations, { alignment: this._aspirAlign() });
  }

  /** Выбранное Предсказание (только при включённом хоумруле, независимо от автоприменения). */
  _divinationSelected() {
    if (!isDivinationsEnabled() || !this.S.divination?.id) return EMPTY_DIV_FX;
    return resolveDivinationEffects(this.S.divination);
  }

  /** Активные эффекты Предсказания (только при включённом хоумруле и автоприменении). */
  _divinationFx() {
    if (!isDivinationsEnabled() || !this.S.divination?.id || this.S.divination.autoApply === false) return EMPTY_DIV_FX;
    return resolveDivinationEffects(this.S.divination);
  }

  /** Суммарные модификаторы 9 базовых характеристик от Стремлений + Предсказания. */
  _aspirAndDivCharMods() {
    const out = {};
    for (const src of [this._aspirationFx().chars, this._divinationFx().chars]) {
      for (const [k, v] of Object.entries(src || {})) {
        if (v) out[k] = (out[k] || 0) + v;
      }
    }
    for (const k of Object.keys(out)) {
      if (!out[k]) delete out[k];
    }
    return out;
  }

  /** Карточка одного слота Стремлений (Гордость / Мотивация / Позор или Слабость). */
  _aspirationSlotCard(table, idx) {
    const S = this.S;
    const slot = S.aspirations[idx] || EMPTY_SLOT();
    const entry = aspirationById(slot.id);
    const list = ASPIRATIONS[table.key] || [];
    const autoOn = S.aspirAutoApply !== false;
    const icon = TABLE_ICON[table.key] || "fa-compass";

    const options = list.map(e => {
      const val = `${table.key}:${e.n}`;
      return `<option value="${esc(val)}" ${slot.id === val ? "selected" : ""}>${e.n}. ${esc(e.name)} (${esc(e.mods)})</option>`;
    }).join("");

    let subPicker = "";
    let needsPick = false;
    if (entry?.fx?.orChoice) {
      const oc = entry.fx.orChoice;
      needsPick = autoOn && !oc.stats.includes(slot.choice);
      subPicker = `<div class="cg-aspir-sub ${needsPick ? "need" : ""}">
        <span class="cg-aspir-sub-lbl">Выбор (${fmtDelta(oc.amount)}):</span>
        <div class="cg-pills">${oc.stats.map(st => `<a class="cg-pill ${slot.choice === st ? "on" : ""}" data-aspir-choice="${idx}:${st}">${esc(CHARACTERISTICS[st]?.abbr || st)} — ${esc(CHARACTERISTICS[st]?.label || st)}</a>`).join("")}</div>
      </div>`;
    } else if (entry?.fx?.perfection) {
      const d0 = slot.down?.[0] || "", d1 = slot.down?.[1] || "", up = slot.up || "";
      const uniq = new Set([up, d0, d1].filter(Boolean));
      needsPick = autoOn && !(up && d0 && d1 && uniq.size === 3);
      const statOpts = cur => `<option value="">—</option>${CH.map(k => `<option value="${k}" ${cur === k ? "selected" : ""}>${esc(CHARACTERISTICS[k].abbr)} — ${esc(CHARACTERISTICS[k].label)}</option>`).join("")}`;
      subPicker = `<div class="cg-aspir-sub cg-aspir-perf ${needsPick ? "need" : ""}">
        <span class="cg-aspir-sub-lbl">Совершенство (три разные х-ки):</span>
        <div class="cg-aspir-perf-row">
          <label><span>+5</span><select data-aspir-perf-up="${idx}">${statOpts(up)}</select></label>
          <label><span>−3</span><select data-aspir-perf-down="${idx}:0">${statOpts(d0)}</select></label>
          <label><span>−3</span><select data-aspir-perf-down="${idx}:1">${statOpts(d1)}</select></label>
        </div>
        ${needsPick ? `<small class="cg-aspir-warn"><i class="fa-solid fa-triangle-exclamation"></i>Выберите три различные характеристики.</small>` : ""}
      </div>`;
    }

    return `<div class="cg-aspir-slot ${entry ? "on" : ""} ${needsPick ? "is-need" : ""}">
      <div class="cg-aspir-slot-head">
        <span class="cg-aspir-ico"><i class="fa-solid ${icon}"></i></span>
        <b>${esc(table.label)}</b>
        ${entry ? `<span class="cg-tag up">${esc(entry.mods)}</span>` : ""}
        <div class="cg-aspir-slot-tools">
          <button type="button" class="cg-raw cg-mini" data-aspir-roll="${idx}" data-tooltip="Бросить 1d10 по таблице «${esc(table.label)}»"><i class="fa-solid fa-dice-d10"></i>d10</button>
          ${entry ? `<button type="button" class="cg-raw cg-mini cg-mini-del" data-aspir-clear="${idx}" data-tooltip="Очистить слот"><i class="fa-solid fa-xmark"></i></button>` : ""}
        </div>
      </div>
      <select class="cg-aspir-select" data-aspir-slot="${idx}">
        <option value="">— не выбрано —</option>
        ${options}
      </select>
      ${entry ? `<p class="cg-aspir-desc">${esc(aspirationDesc(entry, this._aspirAlign()))}</p>` : ""}
      ${subPicker}
    </div>`;
  }

  /** Условный блок «Предсказание d100» (показывается ТОЛЬКО при isDivinationsEnabled() === true). */
  _divinationBlock() {
    if (!isDivinationsEnabled()) return "";
    const S = this.S;
    const div = S.divination || { id: "", roll: 0, up: "", down: "", talent: "", autoApply: true };
    const entry = divinationById(div.id);
    const autoOn = div.autoApply !== false;

    const options = DIVINATIONS.map(d => {
      const shortEff = d.effectText.length > 52 ? `${d.effectText.slice(0, 49)}…` : d.effectText;
      return `<option value="${esc(d.id)}" ${div.id === d.id ? "selected" : ""}>${esc(d.range)} · ${esc(d.name)} (${esc(shortEff)})</option>`;
    }).join("");

    let pickers = "";
    if (entry?.fx) {
      const fx = entry.fx;
      if (fx.orUp) {
        const miss = autoOn && !fx.orUp.stats.includes(div.up);
        pickers += `<div class="cg-aspir-sub ${miss ? "need" : ""}">
          <span class="cg-aspir-sub-lbl">Повышение (+${Math.abs(fx.orUp.amount)}):</span>
          <div class="cg-pills">${fx.orUp.stats.map(st => `<a class="cg-pill ${div.up === st ? "on" : ""}" data-div-up="${st}">${esc(CHARACTERISTICS[st]?.abbr || st)} — ${esc(CHARACTERISTICS[st]?.label || st)}</a>`).join("")}</div>
        </div>`;
      }
      if (fx.orDown) {
        const miss = autoOn && !fx.orDown.stats.includes(div.down);
        pickers += `<div class="cg-aspir-sub ${miss ? "need" : ""}">
          <span class="cg-aspir-sub-lbl">Понижение (−${Math.abs(fx.orDown.amount)}):</span>
          <div class="cg-pills">${fx.orDown.stats.map(st => `<a class="cg-pill ${div.down === st ? "on" : ""}" data-div-down="${st}">${esc(CHARACTERISTICS[st]?.abbr || st)} — ${esc(CHARACTERISTICS[st]?.label || st)}</a>`).join("")}</div>
        </div>`;
      }
      if (Array.isArray(fx.talentChoice) && fx.talentChoice.length) {
        const miss = autoOn && !fx.talentChoice.includes(div.talent);
        pickers += `<div class="cg-aspir-sub ${miss ? "need" : ""}">
          <span class="cg-aspir-sub-lbl">Выберите талант:</span>
          <div class="cg-pills">${fx.talentChoice.map(t => `<a class="cg-pill ${div.talent === t ? "on" : ""}" data-div-talent="${esc(t)}">${esc(ruTalentEntry(t))}</a>`).join("")}</div>
        </div>`;
      }
      if (fx.customTalent?.base) {
        const miss = autoOn && !String(div.customSpec || "").trim();
        pickers += `<div class="cg-aspir-sub ${miss ? "need" : ""}">
          <span class="cg-aspir-sub-lbl">Специализация ${esc(ruTalentEntry(fx.customTalent.base))}:</span>
          <input type="text" class="cg-aspir-input" data-div-custom-spec value="${esc(div.customSpec || "")}" placeholder="${esc(fx.customTalent.placeholder || "Специализация")}" maxlength="60"/>
        </div>`;
      }
    }

    return `<section class="cg-sec cg-div-sec">
      <h4>
        <i class="fa-solid fa-eye"></i>Предсказание d100 <small>Хоумрул «Адептус Тяпляпус»</small>
        <span class="cg-sec-tools">
          <label class="cg-toggle" data-tooltip="Автоматически применять числовые бонусы, таланты и черту Предсказания"><input type="checkbox" data-div-auto ${autoOn ? "checked" : ""}/><span>Автоприменение</span></label>
          <button type="button" class="cg-raw cg-tool" data-act="div-roll" data-tooltip="Бросить d100 по таблице Предсказаний"><i class="fa-solid fa-dice-d20"></i><span>Бросить d100</span></button>
          ${entry ? `<button type="button" class="cg-raw cg-tool" data-act="div-clear" data-tooltip="Сбросить Предсказание"><i class="fa-solid fa-eraser"></i></button>` : ""}
        </span>
      </h4>
      <div class="cg-div-card ${entry ? "on" : ""}">
        <select class="cg-aspir-select" data-div-select>
          <option value="">— без предсказания —</option>
          ${options}
        </select>
        ${entry ? `<div class="cg-div-body">
          <div class="cg-div-title">
            <span class="cg-tag up">${div.roll ? `d100 = ${String(div.roll).padStart(2, "0")}` : esc(entry.range)}</span>
            <b>«${esc(entry.name)}»</b>
          </div>
          <p class="cg-aspir-desc">${esc(entry.effectText)}</p>
          ${pickers}
        </div>` : `<p class="cg-hint">Необязательно: бросьте d100 или выберите Предсказание вручную — оно запишется в Биографию и применит свой эффект.</p>`}
      </div>
    </section>`;
  }

  /** Правая панель сводки живых модификаторов от Стремлений и Предсказания. */
  _aspirationsSummary() {
    const S = this.S;
    const aspFx = this._aspirationFx();
    const divEnabled = isDivinationsEnabled();
    const divFx = this._divinationFx();
    const chars = this._aspirAndDivCharMods();

    const inf = aspFx.inf || 0;
    const wounds = (aspFx.wounds || 0) + (divFx.wounds || 0);
    const cor = (aspFx.cor || 0) + (divFx.cor || 0);
    const gpMod = aspFx.gpMod || 0;
    const extraR4 = aspFx.extraGearR4 || 0;
    const infPoint = divFx.infPoint || 0;
    const talents = divFx.talents || [];
    const notes = [...(aspFx.notes || []), ...(divFx.notes || [])];
    const unresolved = [
      ...(aspFx.unresolved || []).map(u => `Стремление «${u.name}»: ${u.reason}`),
      ...(divFx.unresolved || []).map(u => `Предсказание: ${u.reason}`)
    ];

    const charChips = Object.entries(chars).map(([k, v]) =>
      `<span class="cg-tag ${v > 0 ? "up" : "down"}">${esc(CHARACTERISTICS[k]?.abbr || k)} ${fmtDelta(v)}</span>`
    ).join("");

    const fpLabel = (S.align === "loyalist" && !this._noAlign()) ? "Очки Судьбы" : "Очки Бесч.";
    const kpis = [
      inf ? `<span><small>Влияние</small><b>${fmtDelta(inf)}</b></span>` : "",
      wounds ? `<span><small>Раны</small><b>${fmtDelta(wounds)}</b></span>` : "",
      cor ? `<span><small>Порча</small><b>+${cor}</b></span>` : "",
      gpMod ? `<span><small>Очки Снар.</small><b>${fmtDelta(gpMod)}</b></span>` : "",
      infPoint ? `<span><small>${fpLabel}</small><b>+${infPoint}</b></span>` : ""
    ].filter(Boolean).join("");

    const hasAny = Boolean(charChips || kpis || extraR4 || talents.length || notes.length);
    const aspManual = this._aspirationsAllowed() && S.aspirAutoApply === false && this._aspirationSelectedList().length > 0;
    const divManual = divEnabled && S.divination?.id && S.divination.autoApply === false;

    return `<aside class="cg-detail cg-aspir-summary" data-scroll-key="aspir-summary">
      <div class="cg-hero"><span class="cg-medal lg" style="--mc:#d9bd7a"><span class="ring"></span><i class="fa-solid fa-scale-balanced"></i></span>
        <div><h3>Итог этапа</h3><p>Живые модификаторы${divEnabled ? " Стремлений и Предсказания" : " Стремлений"}</p></div></div>
      ${unresolved.length ? `<div class="cg-boon warn"><h5><i class="fa-solid fa-triangle-exclamation"></i>Требуется выбор</h5>
        <ul class="cg-aspir-notes">${unresolved.map(u => `<li>${esc(u)}</li>`).join("")}</ul></div>` : ""}
      ${aspManual ? `<p class="cg-hint"><i class="fa-solid fa-circle-info"></i> Автоприменение Стремлений отключено — они сохранятся только как справка.</p>` : ""}
      ${divManual ? `<p class="cg-hint"><i class="fa-solid fa-circle-info"></i> Автоприменение Предсказания отключено — запишется только текст в Биографию.</p>` : ""}
      ${charChips ? `<h5>Характеристики</h5><div class="cg-aspir-tags">${charChips}</div>` : ""}
      ${kpis ? `<div class="cg-kpis cg-aspir-kpis">${kpis}</div>` : ""}
      ${extraR4 ? `<div class="cg-boon ok"><h5><i class="fa-solid fa-gem"></i>Богатство</h5><p>+${extraR4} доп. снаряжение с редкостью до R4 (согласуется с ГМом на этапе «Снаряжение»).</p></div>` : ""}
      ${talents.length ? `<h5>Таланты</h5><div class="cg-traits">${talents.map(t => `<span class="cg-trait">${esc(ruTalentEntry(t))}</span>`).join("")}</div>` : ""}
      ${notes.length ? `<h5>Особые эффекты</h5><ul class="cg-aspir-notes">${notes.map(n => `<li>${esc(n)}</li>`).join("")}</ul>` : ""}
      ${!hasAny && !unresolved.length ? `<div class="cg-empty"><i class="fa-solid fa-feather"></i>${(isAeldariBranch(S.raceKey) || isNecronRace(S.raceKey)) && !S.aelAspirationsEnabled ? (isNecronRace(S.raceKey) ? "Стремления Корбука для Некронов отключены — можно переходить дальше." : "Стремления для Аэльдари отключены — можно сразу переходить дальше.") : `Выберите Стремления${divEnabled ? " или бросьте Предсказание" : ""} слева — здесь отобразятся суммарные модификаторы.`}</div>` : ""}
      <p class="cg-hint">Модификаторы характеристик учитываются сразу на этапе «Характеристики», Влияние и ОС — в «Снаряжении», Раны и Порча — при записи в реестр.</p>
    </aside>`;
  }

  // ── Этап «Стремления» (+ Предсказание d100 при включённом хоумруле) ───────
  _aspirationsStep() {
    const S = this.S;
    const isAel = isAeldariBranch(S.raceKey);
    const isNec = isNecronRace(S.raceKey);
    const allowed = this._aspirationsAllowed();
    let aspirHtml;
    if (S.raceKey === "custodes") {
      aspirHtml = `<div class="cg-gear-intro cg-aspir-custodes">
        <i class="fa-solid fa-crown"></i>
        <div>
          <b>Кустодии не выбирают Стремления</b>
          <p>Согласно «Книге Трона» (гл. II, стр. 17), воины Адептус Кустодес созданы волей Императора и не имеют личных Гордости, Мотивации или Слабостей.</p>
        </div>
      </div>`;
    } else if (isAel || isNec) {
      const aelBanner = `<div class="cg-gear-intro cg-ael-aspir-banner">
        <i class="fa-solid ${isNec ? "fa-ankh" : "fa-sparkles"}"></i>
        <div>
          <b>${isNec ? "Стремления Некронов" : "Стремления Аэльдари"} <small>(опционально)</small></b>
          <p>${isNec
            ? "Мотивацию Некрона задают Династия, Принцип Триархии и Отголосок Времени Плоти (Liber Aeternum). Вы можете пропустить этот шаг или включить таблицы Корбука по желанию ГМа."
            : "В книгах Аэльдари таблиц Стремлений нет — характер персонажа задают Мир-Корабль, Путь, Кабал, Маска или Иннеад. Вы можете пропустить этот шаг или включить Стремления (нейтральные таблицы Корбука) по желанию ГМа."}</p>
        </div>
        <div class="cg-apt-actions">
          <label class="cg-toggle" data-tooltip="Включить нейтральные таблицы Стремлений Корбука (Гордость / Мотивация / Позор) по желанию ГМа">
            <input type="checkbox" data-act="toggle-ael-aspirations" ${S.aelAspirationsEnabled ? "checked" : ""}/>
            <span>Включить Стремления</span>
          </label>
        </div>
      </div>`;
      if (!allowed) {
        aspirHtml = `${aelBanner}
          <div class="cg-boon ok cg-ael-aspir-skip">
            <h5><i class="fa-solid fa-circle-check"></i>Шаг опционален для Аэльдари — можно переходить к Характеристикам</h5>
            <p>Стремления отключены и не будут записаны на лист персонажа. Включить их можно в любой момент переключателем выше.</p>
          </div>`;
      } else {
        this._syncAspirationTables();
        const tables = aspirationTablesFor(this._aspirAlign());
        const autoOn = S.aspirAutoApply !== false;
        const anyPicked = S.aspirations.some(x => x?.id);
        aspirHtml = `${aelBanner}
          <div class="cg-gear-intro cg-aspir-intro">
            <i class="fa-solid fa-scale-balanced"></i>
            <div>
              <b>Стремления персонажа <small>(нейтральные таблицы Корбука, стр. 22 · опция ГМ)</small></b>
              <p>Выберите до 3 стремлений — Гордость, Мотивация и Позор — или бросьте d10.</p>
            </div>
            <div class="cg-apt-actions">
              <label class="cg-toggle" data-tooltip="Автоматически учитывать модификаторы характеристик, Влияния, Ран, Порчи и ОС"><input type="checkbox" data-aspir-auto ${autoOn ? "checked" : ""}/><span>Автоприменение модификаторов</span></label>
              <button type="button" class="cg-raw cg-tool" data-act="aspir-roll-all" data-tooltip="Бросить 1d10 по всем трём таблицам"><i class="fa-solid fa-dice"></i><span>Бросить все 3</span></button>
              ${anyPicked ? `<button type="button" class="cg-raw cg-tool" data-act="aspir-clear-all" data-tooltip="Очистить все 3 Стремления"><i class="fa-solid fa-eraser"></i></button>` : ""}
            </div>
          </div>
          <div class="cg-aspir-slots">${tables.map((t, i) => this._aspirationSlotCard(t, i)).join("")}</div>`;
      }
    } else {
      this._syncAspirationTables();
      const align = this._aspirAlign();
      const tables = aspirationTablesFor(align);
      const bookRef = align === "loyalist" ? "Книга Трона Revised, стр. 24" : "Чёрный Крестовый Поход, стр. 22";
      const autoOn = S.aspirAutoApply !== false;
      const anyPicked = S.aspirations.some(x => x?.id);
      aspirHtml = `
        <div class="cg-gear-intro cg-aspir-intro">
          <i class="fa-solid fa-scale-balanced"></i>
          <div>
            <b>Стремления персонажа <small>(${esc(bookRef)})</small></b>
            <p>Выберите до 3 стремлений — по одному из каждой таблицы — или бросьте d10. Этап необязателен; модификаторы можно применять автоматически или оставить как справку.</p>
          </div>
          <div class="cg-apt-actions">
            <label class="cg-toggle" data-tooltip="Автоматически учитывать модификаторы характеристик, Влияния, Ран, Порчи и ОС"><input type="checkbox" data-aspir-auto ${autoOn ? "checked" : ""}/><span>Автоприменение модификаторов</span></label>
            <button type="button" class="cg-raw cg-tool" data-act="aspir-roll-all" data-tooltip="Бросить 1d10 по всем трём таблицам"><i class="fa-solid fa-dice"></i><span>Бросить все 3</span></button>
            ${anyPicked ? `<button type="button" class="cg-raw cg-tool" data-act="aspir-clear-all" data-tooltip="Очистить все 3 Стремления"><i class="fa-solid fa-eraser"></i></button>` : ""}
          </div>
        </div>
        <div class="cg-aspir-slots">${tables.map((t, i) => this._aspirationSlotCard(t, i)).join("")}</div>`;
    }

    return `<div class="cg-split cg-aspir-layout">
      <div class="cg-col">
        ${aspirHtml}
        ${this._divinationBlock()}
      </div>
      ${this._aspirationsSummary()}
    </div>`;
  }
}
