// module/apps/chargen/events-change-input.mjs
// Обработчики change и input (фильтры поиска, чекбоксы, выборы навыков/талантов/психосил/снаряжения).

import { esc } from "../../helpers/html.mjs";
import { GROUP_SKILL_EN_SET, setPickSlot, ensureHomeworldState, updateTrainingWild } from "./pick-helpers.mjs";

function _syncHeadBlocker(app) {
  const block = app._blocker(app.S.step);
  const next = app.element?.querySelector('[data-act="next"]');
  if (next) next.disabled = !!block;
  const badge = app.element?.querySelector(".cg-head .cg-block, .cg-head .cg-ok");
  if (badge) {
    badge.className = block ? "cg-block" : "cg-ok";
    badge.innerHTML = block
      ? `<i class="fa-solid fa-triangle-exclamation"></i>${esc(block)}`
      : `<i class="fa-solid fa-circle-check"></i>Этап заполнен`;
  }
}

export async function handleCharGenChange(app, ev) {
  const t = ev.target, S = app.S;
  if (t.matches("[data-xp-start]")) {
    S.xpStart = Math.max(0, Math.floor(Number(t.value) || 0));
    app._sanitizeFreeTalentPicks?.();
    app.render();
  }
  else if (t.matches("[data-shift-from]")) {
    const idx = Number(t.dataset.shiftFrom);
    S.charShifts ||= [];
    S.charShifts[idx] ||= { from: "", to: "" };
    S.charShifts[idx].from = t.value;
    if (S.charShifts[idx].to === t.value) S.charShifts[idx].to = "";
    app.render();
  }
  else if (t.matches("[data-shift-to]")) {
    const idx = Number(t.dataset.shiftTo);
    S.charShifts ||= [];
    S.charShifts[idx] ||= { from: "", to: "" };
    S.charShifts[idx].to = t.value;
    app.render();
  }
  else if (t.matches("[data-he-unnat-stat]")) {
    const idx = Number(t.dataset.heUnnatStat);
    S.halfEldarUnnaturalStats ||= ["", ""];
    S.halfEldarUnnaturalStats[idx] = t.value;
    if (idx === 0 && S.halfEldarUnnaturalStats[1] === t.value) S.halfEldarUnnaturalStats[1] = "";
    app.render();
  }
  else if (t.matches("[data-free-talent]")) {
    const raw = String(t.dataset.freeTalent || "");
    const colon = raw.indexOf(":");
    if (colon > 0) {
      const tk = raw.slice(0, colon);
      const name = raw.slice(colon + 1);
      const cap = Number(app.arch?.freeTalentPool?.[tk]) || 0;
      S.freeTalentPicks ||= { t1: [], t2: [], t3: [] };
      const arr = (S.freeTalentPicks[tk] ||= []);
      const at = arr.indexOf(name);
      if (t.checked && at < 0 && arr.length < cap) arr.push(name);
      if (!t.checked && at >= 0) arr.splice(at, 1);
      app._refreshTraining();
      app._saveDraft();
    }
  }
  else if (t.matches("[data-racial-skill-slot]")) {
    const slot = Number(t.dataset.racialSkillSlot);
    S.racialBonusSkills ||= ["", ""];
    const val = String(t.value || "").trim();
    const prevRaw = String(S.racialBonusSkills[slot] || "");
    const prevMatch = prevRaw.match(/^([^(]+?)\s*\((.*)\)\s*$/);
    const prevBase = prevMatch ? prevMatch[1].trim() : prevRaw.trim();
    const prevSpec = prevMatch ? prevMatch[2].trim() : "";
    if (GROUP_SKILL_EN_SET.has(val)) {
      S.racialBonusSkills[slot] = (prevBase === val && prevSpec) ? `${val} (${prevSpec})` : val;
    } else {
      S.racialBonusSkills[slot] = val;
    }
    app.render();
  }
  else if (t.matches("[data-racial-skill-spec]")) {
    const slot = Number(t.dataset.racialSkillSpec);
    S.racialBonusSkills ||= ["", ""];
    const cur = String(S.racialBonusSkills[slot] || "");
    const base = cur.replace(/\s*\(.*\)\s*$/, "").trim();
    const spec = String(t.value || "").trim();
    if (base) S.racialBonusSkills[slot] = spec ? `${base} (${spec})` : base;
    app._refreshTraining();
    app._saveDraft();
  }
  else if (t.matches('[data-act="toggle-psy-awakening"]')) {
    S.psyAwakening = !!t.checked;
    app._invalidateTraining();
    app.render();
  }
  else if (t.matches('[data-act="toggle-ynnari-revenant"]')) {
    S.ynnariRevenant = !!t.checked;
    app._invalidateTraining();
    app.render();
  }
  else if (t.matches('[data-act="toggle-drop-immortality"]')) {
    S.drukhariDropImmortality = !!t.checked;
    if (S.drukhariDropImmortality && !(S.infDropRoll > 0)) {
      const r = await new Roll("3d5").evaluate();
      S.infDropRoll = r.total;
      ui.notifications?.info(`Отказ от «Цены Бессмертия»: +${r.total} к стартовому Влиянию (3d5).`);
    } else if (!S.drukhariDropImmortality) {
      S.infDropRoll = 0;
    }
    app.render();
  }
  else if (t.matches('[data-act="toggle-band-nostats"]')) { S.aelBandNoStats = !!t.checked; app.render(); }
  else if (t.matches('[data-act="toggle-faction-nostats"]')) { S.drukhariFactionNoStats = !!t.checked; app.render(); }
  else if (t.matches('[data-act="toggle-ael-aspirations"]')) {
    S.aelAspirationsEnabled = !!t.checked;
    if (!S.aelAspirationsEnabled) {
      S.aspirations = [0, 1, 2].map(() => ({ id: "", choice: "", up: "", down: ["", ""] }));
    } else {
      app._syncAspirationTables?.();
    }
    app.render();
  }
  else if (t.matches("[data-ael-pick]")) {
    const [specId, slotStr] = t.dataset.aelPick.split(":");
    S.aelOriginPicks ||= {};
    setPickSlot(S.aelOriginPicks, specId, Number(slotStr) || 0, t.value);
    app.render();
  }
  else if (t.matches("[data-arch-pick]")) {
    const [specId, slotStr] = t.dataset.archPick.split(":");
    S.archCharPicks ||= {};
    setPickSlot(S.archCharPicks, specId, Number(slotStr) || 0, t.value);
    app.render();
  }
  else if (t.matches("[data-sub-pick]")) {
    const [specId, slotStr] = t.dataset.subPick.split(":");
    S.subCharPicks ||= {};
    setPickSlot(S.subCharPicks, specId, Number(slotStr) || 0, t.value);
    app.render();
  }
  else if (t.matches("[data-cult]")) { S.cultLegion = t.value; S.cultChapter = ""; app._nlRevalidate(); app._dropUnavailableArch(); app._invalidateGear(); app._invalidateTraining(); app.render(); }
  else if (t.matches("[data-cultch]")) { S.cultChapter = t.value; app._invalidateGear(); app._invalidateTraining(); app.render(); }
  else if (t.matches("[data-agroup-select]")) { S.archGroup = t.value; app.render(); }
  else if (t.matches("[data-skill-choice]")) {
    const hadFaith = app._faithEligible?.();
    S.skillChoices[Number(t.dataset.skillChoice)] = t.value;
    if (hadFaith !== app._faithEligible?.()) app.render();
    else { app._refreshTraining(); app._saveDraft(); }
  }
  else if (t.matches("[data-talent-choice]")) {
    const hadFaith = app._faithEligible?.();
    const idx = Number(t.dataset.talentChoice);
    S.talentChoices[idx] = t.value;
    if (S.talentOrSpecs?.[idx]) delete S.talentOrSpecs[idx];
    const ch = app._trainingPlan?.talentPlan?.choices?.[idx];
    if (ch?.wildOptions || hadFaith !== app._faithEligible?.()) app.render();
    else { app._refreshTraining(); app._saveDraft(); }
  }
  else if (t.matches("[data-talent-or-spec]")) {
    const [idx, slot] = t.dataset.talentOrSpec.split(":").map(Number);
    S.talentOrSpecs ||= {};
    (S.talentOrSpecs[idx] ||= [])[slot] = t.value;
    app._refreshTraining(); app._saveDraft();
  }
  else {
    const hadFaith = app._faithEligible?.();
    if (updateTrainingWild(app, t)) {
      if (hadFaith !== app._faithEligible?.()) app.render();
      else { app._refreshTraining(); app._saveDraft(); }
    }
    else if (t.matches("[data-psy-power]")) {
      const id = t.dataset.psyPower, at = S.psyPicks.indexOf(id);
      const option = app._psyOptions.find(item => item.id === id);
      if (t.checked && at < 0 && option && app._psySpent() + option.cost <= app._psyGrant()) S.psyPicks.push(id);
      if (!t.checked && at >= 0) S.psyPicks.splice(at, 1);
      app._refreshTraining();
      app._saveDraft();
    }
    else if (t.matches("[data-tech-power]")) {
      S.techPicks ||= [];
      const id = t.dataset.techPower, at = S.techPicks.indexOf(id);
      const option = (app._techOptions || []).find(item => item.id === id);
      if (t.checked && at < 0 && option && app._techSpent() + option.cost <= app._techGrant()) S.techPicks.push(id);
      if (!t.checked && at >= 0) S.techPicks.splice(at, 1);
      app._refreshTraining();
      app._saveDraft();
    }
    else if (t.matches("[data-loy-pick]")) { (S.loyPick ||= [])[Number(t.dataset.loyPick)] = t.value; app.render(); }
    else if (t.matches('[data-act="hw-auto"]')) {
      const hw = ensureHomeworldState(S);
      hw.autoApply = !!t.checked;
      app._invalidateTraining();
      app.render();
    }
    else if (t.matches("[data-hw-cor-val]")) {
      const hw = ensureHomeworldState(S);
      const v = Math.floor(Number(t.value) || 0);
      hw.corRollVal = v > 0 ? Math.min(20, v) : 0;
      app.render();
    }
    else if (t.matches("[data-arch-cor-val]")) {
      const v = Math.floor(Number(t.value) || 0);
      S.archCorRollVal = v > 0 ? Math.min(50, v) : 0;
      S.archCorRollDice = [];
      app.render();
    }
    else if (t.matches("[data-hw-custom-spec]")) {
      const hw = ensureHomeworldState(S);
      hw.customSpec = String(t.value || "").trim();
      app.render();
    }
    else if (t.matches("[data-aspir-slot]")) {
      const idx = Number(t.dataset.aspirSlot);
      app._syncAspirationTables?.();
      if (S.aspirations?.[idx]) S.aspirations[idx] = { id: t.value, choice: "", up: "", down: ["", ""] };
      app.render();
    }
    else if (t.matches("[data-aspir-auto]")) { S.aspirAutoApply = !!t.checked; app.render(); }
    else if (t.matches("[data-aspir-perf-up]")) {
      const idx = Number(t.dataset.aspirPerfUp);
      app._syncAspirationTables?.();
      if (S.aspirations?.[idx]) S.aspirations[idx].up = t.value;
      app.render();
    }
    else if (t.matches("[data-aspir-perf-down]")) {
      const [idxStr, subStr] = t.dataset.aspirPerfDown.split(":");
      const idx = Number(idxStr), sub = Number(subStr);
      app._syncAspirationTables?.();
      if (S.aspirations?.[idx]) {
        S.aspirations[idx].down = [String(S.aspirations[idx].down?.[0] || ""), String(S.aspirations[idx].down?.[1] || "")];
        S.aspirations[idx].down[sub] = t.value;
      }
      app.render();
    }
    else if (t.matches("[data-div-select]")) {
      S.divination = {
        id: t.value, roll: 0, up: "", down: "", talent: "", customSpec: "",
        autoApply: S.divination?.autoApply !== false
      };
      app.render();
    }
    else if (t.matches("[data-div-custom-spec]")) {
      S.divination ||= { id: "", roll: 0, up: "", down: "", talent: "", customSpec: "", autoApply: true };
      S.divination.customSpec = String(t.value || "").trim();
      app.render();
    }
    else if (t.matches("[data-div-auto]")) {
      S.divination ||= { id: "", roll: 0, up: "", down: "", talent: "", autoApply: true };
      S.divination.autoApply = !!t.checked;
      app.render();
    }
    else if (t.matches("[data-gp-q]")) { const c = S.gp[Number(t.dataset.gpQ)]; if (c) c.quality = t.value; app.render(); }
    else if (t.matches("[data-sgp-q]")) {
      const poolId = S.scopedGpPool || app._scopedGpPools?.()?.[0]?.id || "";
      const list = S.scopedGp?.[poolId];
      const c = Array.isArray(list) ? list[Number(t.dataset.sgpQ)] : null;
      if (c) c.quality = t.value;
      app.render();
    }
    else if (t.matches("[data-upg-target]")) {
      S.gearUpgradeTarget = t.value;
      app._saveDraft();
    }
    else if (t.matches("[data-gear-choice]")) {
      S.gearPicks[Number(t.dataset.gearChoice)] = t.value;
      await app._prepareGear();
      app.render();
    } else if (t.matches("[data-gear-ref]")) {
      S.gearDetail = t.dataset.gearRef;
      const index = Number(t.dataset.req), req = app._gearPlan?.requests.find(r => r.index === index);
      if (!req) return;
      const exN = Math.max(0, Math.floor(Number(S.gearExchanges?.[index]) || 0));
      const effQty = Math.max(0, req.qty - exN);
      const refs = S.gearRefs[index] ||= [];
      const at = refs.indexOf(t.dataset.gearRef);
      if (t.checked && at < 0 && refs.length < effQty) refs.push(t.dataset.gearRef);
      if (!t.checked && at >= 0) refs.splice(at, 1);
      app.render();
    }
  }
}

export function handleCharGenInput(app, ev) {
  const t = ev.target;
  if (t.matches("[data-hw-search]")) {
    const hw = ensureHomeworldState(app.S);
    hw.search = t.value;
    const q = t.value.trim().toLocaleLowerCase("ru");
    let visible = 0;
    for (const card of app.element.querySelectorAll(".cg-hw-grid .cg-hw-card")) {
      const hide = !!q && !(card.dataset.search || "").includes(q);
      card.hidden = hide;
      if (!hide) visible++;
    }
    const empty = app.element.querySelector("[data-hw-empty]");
    if (empty) empty.hidden = visible > 0;
    const countEl = app.element.querySelector("[data-hw-shown]");
    if (countEl) countEl.textContent = String(visible);
    app._saveDraft();
    return;
  }
  if (t.matches("[data-div-custom-spec]")) {
    app.S.divination ||= { id: "", roll: 0, up: "", down: "", talent: "", customSpec: "", autoApply: true };
    app.S.divination.customSpec = t.value;
    const wrap = t.closest(".cg-aspir-sub");
    if (wrap) wrap.classList.toggle("need", app.S.divination.autoApply !== false && !t.value.trim());
    _syncHeadBlocker(app);
    app._saveDraft();
    return;
  }
  if (t.matches("[data-talent-or-spec]")) {
    const [idx, slot] = t.dataset.talentOrSpec.split(":").map(Number);
    app.S.talentOrSpecs ||= {};
    (app.S.talentOrSpecs[idx] ||= [])[slot] = t.value;
    app._refreshTraining();
    app._saveDraft();
    return;
  }
  if (t.matches("[data-hw-custom-spec]")) {
    const hw = ensureHomeworldState(app.S);
    hw.customSpec = t.value;
    const wrap = t.closest(".cg-aspir-sub");
    if (wrap) wrap.classList.toggle("need", hw.autoApply !== false && !t.value.trim());
    app._saveDraft();
    return;
  }
  if (t.matches("[data-free-talent-search]")) {
    app.S.freeTalentSearch = t.value;
    const words = t.value.trim().toLocaleLowerCase("ru").replace(/ё/g, "е").split(/\s+/).filter(Boolean);
    for (const opt of app.element.querySelectorAll(".cg-ft-list .cg-ft-opt")) {
      const hay = (opt.dataset.search || "").replace(/ё/g, "е");
      opt.hidden = words.length > 0 && !words.every(w => hay.includes(w));
    }
    app._saveDraft();
    return;
  }
  if (t.matches("[data-racial-skill-spec]")) {
    const slot = Number(t.dataset.racialSkillSpec);
    app.S.racialBonusSkills ||= ["", ""];
    const cur = String(app.S.racialBonusSkills[slot] || "");
    const base = cur.replace(/\s*\(.*\)\s*$/, "").trim();
    const spec = String(t.value || "").trim();
    if (base) app.S.racialBonusSkills[slot] = spec ? `${base} (${spec})` : base;
    const filled = (app.S.racialBonusSkills || []).slice(0, 2).filter(raw => {
      const s = String(raw || "").trim();
      if (!s) return false;
      const m = s.match(/^([^(]+?)\s*\((.*)\)\s*$/);
      if (m) return Boolean(m[2].trim());
      return !GROUP_SKILL_EN_SET.has(s);
    }).length;
    const badge = app.element.querySelector(".cg-racial-skills h4 small");
    if (badge) badge.textContent = `${filled}/2`;
    app._refreshTraining();
    app._saveDraft();
    return;
  }
  if (t.matches("[data-ael-search]")) {
    app.S.aelOriginQuery = t.value;
    const q = t.value.trim().toLocaleLowerCase("ru");
    let visible = 0;
    for (const card of app.element.querySelectorAll(".cg-ael-grid .cg-ael-card")) {
      const hide = !!q && !(card.dataset.search || "").includes(q);
      card.hidden = hide;
      if (!hide) visible++;
    }
    const empty = app.element.querySelector("[data-ael-empty]");
    if (empty) empty.hidden = visible > 0;
    const countEl = app.element.querySelector("[data-ael-shown]");
    if (countEl) countEl.textContent = String(visible);
    app._saveDraft();
    return;
  }
  if (t.matches("[data-ex-world-name]")) {
    app.S.exoditeWorldName = t.value;
    app._saveDraft();
    return;
  }
  if (t.matches("[data-patron-saint]")) {
    app.S.patronSaint = t.value;
    _syncHeadBlocker(app);
    app._saveDraft();
    return;
  }
  {
    const hadFaith = app._faithEligible?.();
    if (updateTrainingWild(app, t)) {
      if (hadFaith !== app._faithEligible?.()) {
        app._saveDraft();
        app.render();
        return;
      }
      app._refreshTraining();
      app._saveDraft();
      const combo = t.closest?.(".cg-combo");
      if (combo) app._openCombo(combo);
      return;
    }
  }
  const scheduleSearch = (key, fn) => {
    app._searchRafs ??= {};
    if (app._searchRafs[key]) cancelAnimationFrame(app._searchRafs[key]);
    app._searchRafs[key] = requestAnimationFrame(() => {
      app._searchRafs[key] = 0;
      if (app.rendered && app.element) fn();
    });
  };
  if (t.matches("[data-psy-search]")) {
    app.S.psySearch = t.value;
    const q = t.value.trim().toLocaleLowerCase("ru");
    scheduleSearch("psy", () => {
      for (const group of app.element.querySelectorAll("[data-psy-group]")) {
        let visible = 0;
        for (const option of group.querySelectorAll(".cg-psy-power:not(.cg-tech-power)")) {
          option.hidden = !!q && !option.dataset.search.includes(q);
          if (!option.hidden) visible++;
        }
        group.hidden = !visible;
        if (q) group.open = true;
      }
    });
    return;
  }
  if (t.matches("[data-tech-search]")) {
    app.S.techSearch = t.value;
    const q = t.value.trim().toLocaleLowerCase("ru");
    scheduleSearch("tech", () => {
      for (const group of app.element.querySelectorAll("[data-tech-group]")) {
        let visible = 0;
        for (const option of group.querySelectorAll(".cg-tech-power")) {
          option.hidden = !!q && !option.dataset.search.includes(q);
          if (!option.hidden) visible++;
        }
        group.hidden = !visible;
        if (q) group.open = true;
      }
    });
    return;
  }
  if (t.matches("[data-gp-search]")) {
    app.S.gpSearch = t.value;
    clearTimeout(app._gpSearchTimer);
    app._gpSearchTimer = setTimeout(() => {
      app._gpSearchTimer = null;
      if (app.rendered) app.render();
    }, 220);
    return;
  }
  if (t.matches("[data-upg-search]")) {
    app.S.gearUpgradeSearch = t.value;
    clearTimeout(app._upgSearchTimer);
    app._upgSearchTimer = setTimeout(() => {
      app._upgSearchTimer = null;
      if (app.rendered) app.render();
    }, 220);
    return;
  }
  if (t.matches("[data-sgp-search]")) {
    app.S.scopedGpSearch = t.value;
    clearTimeout(app._sgpSearchTimer);
    app._sgpSearchTimer = setTimeout(() => {
      app._sgpSearchTimer = null;
      if (app.rendered) app.render();
    }, 220);
    return;
  }
  if (t.matches("[data-gear-search]")) {
    const index = t.dataset.gearSearch;
    app.S.gearSearch[index] = t.value;
    const q = t.value.trim().toLocaleLowerCase("ru");
    const request = t.closest(".cg-gear-request");
    scheduleSearch(`gear_${index}`, () => {
      for (const option of request?.querySelectorAll(".cg-gear-option") || []) {
        option.hidden = !!q && !option.dataset.search.includes(q);
      }
    });
    return;
  }
  if (!t.matches("[data-arch-search]")) return;
  app.S.archSearch = t.value;
  app._saveDraft();
  const q = t.value.trim().toLocaleLowerCase("ru");
  scheduleSearch("arch", () => {
    for (const card of app.element.querySelectorAll(".cg-grid.archs .cg-arch")) {
      card.hidden = !!q && !card.dataset.search.includes(q);
    }
    for (const group of app.element.querySelectorAll("[data-arch-group]")) {
      group.hidden = ![...group.querySelectorAll(".cg-arch")].some(card => !card.hidden);
    }
  });
}
