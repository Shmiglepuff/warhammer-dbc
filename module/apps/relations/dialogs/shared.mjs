// module/apps/relations/dialogs/shared.mjs
// Общие вспомогательные функции для диалогов системы связей.

import {
  PERSONAL_RELATION_KINDS,
  clampAffinity,
  affinityLabel,
  affinityColor,
  formatAffinitySigned
} from "../../../constants/relations.mjs";
import { esc } from "../../../helpers/html.mjs";

export function partyCharacters() {
  const g = globalThis.game;
  return (g?.actors?.contents ?? g?.actors ?? [])
    .filter(a => a && a.type === "character" && a.hasPlayerOwner)
    .sort((a, b) => a.name.localeCompare(b.name, "ru"));
}

export function allNpcActors() {
  const g = globalThis.game;
  return (g?.actors?.contents ?? g?.actors ?? [])
    .filter(a => a && ["character", "daemon", "demonPrince"].includes(a.type) && !a.hasPlayerOwner)
    .sort((a, b) => a.name.localeCompare(b.name, "ru"));
}

export function renderPersonalKindButtons(selectedKey) {
  return PERSONAL_RELATION_KINDS.map(k => `
    <button type="button" class="reld-pkind cg-raw ${k.key === selectedKey ? "is-on" : ""}"
      data-pkind="${k.key}" data-def-aff="${k.defaultAffinity}" style="--rk:${k.color}" data-tooltip="${esc(k.desc)}">
      <i class="fa-solid ${k.icon}"></i><span>${esc(k.label)}</span>
    </button>
  `).join("");
}

export function wireAffinityControls(root, {
  rangeSelector = "input[name=affinity]",
  labelSelector = ".reld-aff-cur",
  stepSelector = ".reld-aff-step",
  placeholderSelector = ".reld-fpc-in"
} = {}) {
  const affRange = root.querySelector(rangeSelector);
  const affLbl = root.querySelector(labelSelector);
  const setAff = (val) => {
    const v = clampAffinity(val);
    if (affRange) affRange.value = String(v);
    if (affLbl) {
      affLbl.textContent = `${affinityLabel(v)} (${formatAffinitySigned(v)})`;
      affLbl.style.color = affinityColor(v);
    }
    if (placeholderSelector) {
      root.querySelectorAll(placeholderSelector).forEach(inp => {
        inp.placeholder = formatAffinitySigned(v);
      });
    }
  };
  affRange?.addEventListener("input", () => setAff(affRange.value));
  root.querySelectorAll(stepSelector).forEach(btn => btn.addEventListener("click", () => {
    if ("set" in btn.dataset) setAff(Number(btn.dataset.set) || 0);
    else setAff((Number(affRange?.value) || 0) + (Number(btn.dataset.d) || 0));
  }));
  return setAff;
}

export function wireSearchFilter(root, {
  searchSelector = ".reld-search",
  filterSelector = ".reld-flt",
  rowSelector,
  groupKey = "group"
}) {
  const searchEl = root.querySelector(searchSelector);
  const rows = [...root.querySelectorAll(rowSelector)];
  const fltBtns = [...root.querySelectorAll(filterSelector)];
  let activeFlt = "all";
  const applyFilter = () => {
    const q = String(searchEl?.value || "").trim().toLowerCase();
    for (const row of rows) {
      const grp = row.dataset[groupKey] || "";
      const txt = row.dataset.search || "";
      const matchGrp = activeFlt === "all" || grp === activeFlt;
      const matchTxt = !q || txt.includes(q);
      row.style.display = (matchGrp && matchTxt) ? "" : "none";
    }
  };
  searchEl?.addEventListener("input", applyFilter);
  fltBtns.forEach(fb => fb.addEventListener("click", () => {
    fltBtns.forEach(b => b.classList.remove("is-on"));
    fb.classList.add("is-on");
    activeFlt = fb.dataset.flt || "all";
    applyFilter();
  }));
  return { rows, applyFilter };
}
