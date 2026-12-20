// module/apps/chargen/step-faith.mjs
// Этап V мастера создания: Традиция Имперской Веры, известные Молитвы и стартовое Чудо Веры.

import { displayName } from "../../sheets/character/shared.mjs";
import { IMPERIAL_FAITH_TRADITIONS, imperialFaithByKey } from "../../constants/imperial-faith.mjs";
import { packDocs } from "../../helpers/pack-cache.mjs";
import { esc } from "../../helpers/html.mjs";
import { faithEffect } from "./visuals.mjs";
import { miracleMetaByName } from "../../helpers/toad-rules.mjs";
import { resolveCultureFx } from "../../constants/legions.mjs";

export class CharGenFaithMixin {
  _hasFaithTradition() {
    if (this.S.align !== "loyalist" || this._noAlign()) return false;
    const { race, past, sub, arch } = this.resolved;
    const hwSkills = this._homeworldFx?.()?.skills || [];
    const cultSkills = this.S.raceKey === "astartes"
      ? (resolveCultureFx(this.S.cultLegion || this.S.legion, this.S.cultChapter || this.S.chapter)?.grantSkills || [])
      : [];
    const granted = [race?.skills, past?.skills, sub?.skills, arch?.skills, ...hwSkills, ...cultSkills].filter(Boolean).join(", ");
    const creedRe = /Imperial Creed|Имперск(?:ий|ого)\s+(?:Культ|Вер)/i;
    const commonLoreCreedRe = /(?:Common\s*Lore|Общие\s+знания)\s*\([^)]*(?:Imperial Creed|Имперск(?:ий|ого)\s+(?:Культ|Вер))/i;
    if (commonLoreCreedRe.test(granted)) return true;
    const skillChoicesMeta = this._trainingPlan?.skillPlan?.choices;
    if (Array.isArray(skillChoicesMeta) && skillChoicesMeta.length) {
      for (let i = 0; i < skillChoicesMeta.length; i++) {
        const ch = skillChoicesMeta[i];
        const raw = this.S.skillChoices?.[i];
        if (!raw) continue;
        if (ch.type === "wild") {
          if (!/Common\s*Lore|Общие\s+знания/i.test(String(ch.base || ""))) continue;
          const arr = Array.isArray(raw) ? raw : [raw];
          if (arr.some(s => creedRe.test(String(s || "")))) return true;
        } else {
          if (commonLoreCreedRe.test(String(raw))) return true;
        }
      }
    } else {
      const pickedSkills = (this.S.skillChoices || []).flatMap(v => Array.isArray(v) ? v : [v]).filter(Boolean);
      if (pickedSkills.some(s => commonLoreCreedRe.test(String(s)))) return true;
    }
    if (this._loyalOriginAllowed?.() && /Мир-Храм|Схола Прогениум/i.test(String(this.S.loyOrigin || ""))) return true;
    return (this.actor.system.groupSkills?.commonLore || []).some(skill => creedRe.test(skill.specialty || ""));
  }

  _faithEligible() {
    if (this.S.align !== "loyalist" || this._noAlign()) return false;
    return this._hasFaithTradition() || this._startingMiracle();
  }

  _prayerCount() { return (this.S.archKey === "loyal08" ? 3 : 2) + (this.S.faith === "orthodoxy" ? 1 : 0); }

  _startingMiracle() { return ["loyal06", "loyal08"].includes(this.S.archKey) || this.S.subKey === "saintBlood"; }

  async _faithTalentOptions(specialization, { circleOneOnly = false } = {}) {
    const cacheKey = `${specialization}:${circleOneOnly ? "c1" : "all"}`;
    this._faithOptions ||= new Map();
    if (this._faithOptions.has(cacheKey)) return this._faithOptions.get(cacheKey);
    const pack = game.packs.get("warhammer-dbc.talents");
    const docs = pack ? await packDocs(pack.collection) : [];
    const options = docs.filter(doc => {
      if (doc.type !== "talent" || doc.system.specialization !== specialization) return false;
      if (circleOneOnly) {
        const meta = miracleMetaByName(doc.name);
        return (meta?.circle || Number(doc.system.tier) || 1) === 1;
      }
      return true;
    })
      .map(doc => ({ id: doc.id, name: displayName(doc.name), notes: doc.system.notes || "", benefit: doc.system.benefit || doc.system.description || "" }))
      .sort((a, b) => a.name.localeCompare(b.name, "ru"));
    this._faithOptions.set(cacheKey, options);
    return options;
  }

  _cachedFaithOptions(specialization, { circleOneOnly = false } = {}) {
    const cacheKey = `${specialization}:${circleOneOnly ? "c1" : "all"}`;
    return this._faithOptions?.get(cacheKey) || this._faithOptions?.get(specialization) || [];
  }

  _cachedPrayerOptions() { return this._cachedFaithOptions("Молитва Воодушевления"); }
  _cachedMiracleOptions() { return this._cachedFaithOptions("Чудо Веры", { circleOneOnly: true }); }
  async _faithPrayerOptions() { return this._faithTalentOptions("Молитва Воодушевления"); }
  /** Стартовые бесплатные Чудеса (Сестра Битвы, Проповедник, Кровь Святого) — ТОЛЬКО I Круг (стр. 187). */
  async _faithMiracleOptions() { return this._faithTalentOptions("Чудо Веры", { circleOneOnly: true }); }

  _faithStep() {
    const S = this.S;
    if (!this._faithEligible()) return `<div class="cg-paths"><i class="fa-solid fa-book-open"></i>
      <h3>Традиция не выбирается</h3>
      <p>Традиция доступна персонажу с <b>Общие знания (Имперский Культ)</b>. Этот навык может дать раса, Прошлое, субраса или архетип.</p>
      <p class="cg-hint">После получения этого навыка Молитвы и Чудеса доступны на отдельной вкладке «Вера».</p></div>`;
    const hasTradition = this._hasFaithTradition();
    const selected = hasTradition ? imperialFaithByKey(S.faith) : null, count = this._prayerCount();
    const prayers = hasTradition ? this._cachedPrayerOptions() : [];
    const miracles = this._cachedMiracleOptions();
    let detail = null, detailKind = "";
    if (hasTradition && S.faithDetail?.kind === "tradition") {
      const tradition = imperialFaithByKey(S.faithDetail.id);
      if (tradition) { detail = { name: tradition.name, notes: "Ветвь Имперской Веры", benefit: tradition.text }; detailKind = "Традиция"; }
    } else if (hasTradition && S.faithDetail?.kind === "prayer") {
      detail = prayers.find(item => item.id === S.faithDetail.id) || null; detailKind = "Молитва Воодушевления";
    } else if (S.faithDetail?.kind === "miracle") {
      detail = miracles.find(item => item.id === S.faithDetail.id) || null; detailKind = "Чудо Веры";
    }
    if (!detail && hasTradition && S.prayers.length) { detail = prayers.find(item => item.id === S.prayers.at(-1)); detailKind = "Молитва Воодушевления"; }
    if (!detail && S.miracle) { detail = miracles.find(item => item.id === S.miracle); detailKind = "Чудо Веры"; }
    if (!detail && selected) { detail = { name: selected.name, notes: "Ветвь Имперской Веры", benefit: selected.text }; detailKind = "Традиция"; }
    const traditionSection = hasTradition ? `
      <p class="cg-hint"><i class="fa-solid fa-circle-info"></i> Выберите одну ветвь Имперской Веры. Это воодушевление, а не психосила и не Чудо Веры. Нажмите на любую карточку, чтобы прочитать её правило справа.</p>
      <div class="cg-subs">${IMPERIAL_FAITH_TRADITIONS.map(tradition => `<a class="cg-sub ${S.faith === tradition.key ? "on" : ""}" data-faith="${tradition.key}">
        <span class="cg-subhead"><b>${esc(tradition.name)}</b>${S.faith === tradition.key ? `<em>Выбрано</em>` : ""}</span>
        <small>${esc(tradition.text)}</small></a>`).join("")}</div>
      ${selected?.patron ? `<div class="cg-sec"><h4><i class="fa-solid fa-sun"></i>Святой покровитель</h4>
        <input type="text" data-patron-saint value="${esc(S.patronSaint)}" placeholder="Например: Святая Саббат" autocomplete="off"/>
        <p class="cg-hint">Раз за сцену назовите покровителя при чтении Молитвы, чтобы продлить её на 1 Раунд.</p></div>` : ""}
      <div class="cg-sec cg-prayer-picks"><h4><i class="fa-solid fa-book-open"></i>Известные Молитвы <span>${S.prayers.length}/${count}</span></h4>
        <p class="cg-hint">Выберите ровно ${count}: это стартовые знания персонажа. Дополнительные Молитвы можно изучить позже.</p>
        <div class="cg-subs">${prayers.map(prayer => `<a class="cg-sub ${S.prayers.includes(prayer.id) ? "on" : ""}" data-prayer="${prayer.id}">
          <span class="cg-subhead"><b>${esc(prayer.name)}</b>${S.prayers.includes(prayer.id) ? `<em>Известна</em>` : ""}</span>
          <small class="eff">${esc(faithEffect(prayer.benefit))}</small>${prayer.notes ? `<small class="quote">${esc(prayer.notes)}</small>` : ""}</a>`).join("")}</div>
        ${S.prayers.length >= count ? `<p class="cg-hint">Выбрано ${count} из ${count}. Чтобы взять другую Молитву, снимите одну из отмеченных.</p>` : ""}</div>`
      : `<div class="cg-boon ok"><h5><i class="fa-solid fa-sun"></i>Кровь Святого: бесплатное Чудо Веры I Круга</h5>
          <p>У выбранного архетипа нет навыка <b>Общие знания (Имперский Культ)</b>, поэтому традиция и Молитвы откроются позже. Выберите стартовое Чудо Веры I Круга ниже.</p></div>`;
    return `<div class="cg-split"><div class="cg-col">
      ${traditionSection}
      ${this._startingMiracle() ? `<div class="cg-sec cg-miracle-picks"><h4><i class="fa-solid fa-sun"></i>Стартовое Чудо Веры <span>${S.miracle ? "1/1" : "0/1"}</span></h4>
        <p class="cg-hint">Сестра Битвы, Проповедник и субраса «Кровь Святого» начинают с одним Чудом Веры I Круга.</p>
        <div class="cg-subs">${miracles.map(miracle => `<a class="cg-sub ${S.miracle === miracle.id ? "on" : ""}" data-miracle="${miracle.id}">
          <span class="cg-subhead"><b>${esc(miracle.name)}</b>${S.miracle === miracle.id ? `<em>Известно</em>` : ""}</span>
          <small class="eff">${esc(faithEffect(miracle.benefit))}</small></a>`).join("")}</div></div>` : ""}
      </div><aside class="cg-detail cg-faith-detail" data-scroll-key="faith-detail"><div class="cg-hero"><span class="cg-medal lg" style="--mc:#d9bd7a"><span class="ring"></span><i class="fa-solid fa-sun"></i></span>
        <div><h3>${esc(detail?.name || "Имперский Культ")}</h3><p>${esc(detail ? (detail.notes || "") : "Выберите традицию, молитву или чудо — здесь появится полное правило.")}</p></div></div>
        ${detailKind ? `<span class="cg-tag up">${esc(detailKind)}</span>` : ""}
        ${detail?.benefit ? `<div class="cg-boon cg-faith-benefit"><h5><i class="fa-solid fa-book-open"></i>Что это даёт</h5><p>${esc(detail.benefit)}</p></div>` : ""}
        ${selected && detail?.name !== selected.name ? `<p class="cg-hint">Выбранная традиция: <b>${esc(selected.name)}</b></p>` : ""}
      </aside></div>`;
  }
}
