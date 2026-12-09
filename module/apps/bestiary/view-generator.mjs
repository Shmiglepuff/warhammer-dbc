// module/apps/bestiary/view-generator.mjs
// HTML-рендер вкладки «Генератор отряда» Кузницы Бестиария.

import { FORGE_THREATS, forgeOrigins, forgeRoles } from "../../constants/bestiary-forge.mjs";
import { SQUAD_PRESETS } from "../bestiary-engine.mjs";
import { esc } from "../../helpers/html.mjs";
import { roman, number, plural, catalog, options, seg } from "./state.mjs";

function previewHtml(state) {
  if (!state.generated.length) return `<div class="bf-preview-empty"><i class="fa-solid fa-dice"></i><b>Здесь появится отряд</b><span>Настройте параметры слева и нажмите «Бросить состав».</span></div>`;
  return `<div class="bf-preview-summary"><b>${state.generated.length} ${plural(state.generated.length, "противник", "противника", "противников")}</b><span>Тот же seed повторит тот же состав.</span></div>
    <div class="bf-preview-grid">${state.generated.map((record, index) => `<article class="bf-preview-card">
      <div class="bf-preview-top"><span>${String(index + 1).padStart(2, "0")}</span><b class="t${record.threat}">Угроза ${roman(record.threat)}</b></div>
      <h4>${esc(record.name)}</h4><p>${esc(record.subfaction)} · ${esc(record.role)}</p>
      <div><span>Раны <b>${number(record.system?.wounds?.max)}</b></span><span>WS <b>${number(record.system?.characteristics?.ws?.base)}</b></span><span>BS <b>${number(record.system?.characteristics?.bs?.base)}</b></span><span>T <b>${number(record.system?.characteristics?.t?.base)}</b></span></div>
      <div class="bf-preview-acts"><button type="button" class="bf-preview-open" data-action="open-generated" data-index="${index}"><i class="fa-solid fa-eye"></i> В каталоге</button>
        <button type="button" class="bf-preview-mini" data-action="gen-reroll" data-index="${index}" data-tooltip="Перебросить этого бойца"><i class="fa-solid fa-dice"></i></button>
        <button type="button" class="bf-preview-mini" data-action="gen-del" data-index="${index}" data-tooltip="Убрать из состава"><i class="fa-solid fa-xmark"></i></button></div>
    </article>`).join("")}</div>`;
}

export function generatorView(state) {
  const g = state.gen;
  const forgeFactions = [...new Set(catalog().filter(e => e.forge).map(e => e.faction))].sort((a, b) => a.localeCompare(b, "ru"));
  return `<div class="bf-generator">
    <section class="bf-gen-console">
      <div class="bf-console-head"><span>Состав отряда</span><i class="fa-solid fa-microchip"></i></div>
      <label><span>Фракция</span><select data-gen="faction">${options(forgeFactions, g.faction, "Любая фракция")}</select></label>
      <label><span>Происхождение</span><select data-gen="origin" ${!g.faction ? "disabled" : ""}>${options(g.faction ? forgeOrigins(g.faction) : [], g.origin, g.faction ? "Любое" : "Сначала фракция")}</select></label>
      <label><span>Боевая роль</span><select data-gen="role" ${!g.faction ? "disabled" : ""}>${options(g.faction ? forgeRoles(g.faction) : [], g.role, g.faction ? "Любая" : "Сначала фракция")}</select></label>
      <div class="bf-cp-field"><span>Состав</span><div class="bf-presets">${Object.entries(SQUAD_PRESETS).map(([k, p]) => `<button type="button" class="bf-preset ${g.preset === k ? "on" : ""}" data-action="gen-preset" data-value="${k}" data-tooltip="${esc(p.hint)}">${esc(p.label)}</button>`).join("")}</div>
        ${g.role && g.preset !== "random" ? `<small class="bf-preset-note">Задана роль — состав случайный по фильтрам.</small>` : ""}</div>
      <div class="bf-cp-field"><span>${g.preset === "random" ? "Угроза" : "Угроза не выше"}</span><div class="bf-seg threat">${seg("gen-threat", 0, "Любая", g.threat)}${[1, 2, 3, 4, 5, 6].map(t => seg("gen-threat", t, roman(t), g.threat)).join("")}</div></div>
      <div class="bf-gen-two">
        <div class="bf-cp-field"><span>Количество</span><div class="bf-stepper"><button type="button" data-action="gen-count" data-delta="-1">−</button><input type="number" data-gen="count" min="1" max="20" value="${g.count}"><button type="button" data-action="gen-count" data-delta="1">+</button></div></div>
        <label><span>Seed</span><div class="bf-seed"><input type="text" data-gen="seed" value="${esc(g.seed)}" placeholder="случайный"><button type="button" data-action="seed" data-tooltip="Новый seed"><i class="fa-solid fa-rotate"></i></button></div></label>
      </div>
      <label><span>Имя <small>для одиночного</small></span><input type="text" data-gen="name" value="${esc(g.name)}" placeholder="Например: Ветеран Кхарн"></label>
      <div class="bf-gen-checks"><label><input type="checkbox" data-gen="variance" ${g.variance ? "checked" : ""}><span>Разброс характеристик</span></label>
        <label><input type="checkbox" data-gen="placeToken" ${g.placeToken ? "checked" : ""}><span>Поставить токены на сцену</span></label></div>
      <div class="bf-gen-actions"><button type="button" data-action="preview"><i class="fa-solid fa-dice-d20"></i> Бросить состав</button>
        <button type="button" class="bf-primary" data-action="generate" ${state.generated.length ? "" : "disabled"} data-tooltip="${state.generated.length ? "Создать актёров по показанному составу" : "Сначала бросьте состав"}"><i class="fa-solid fa-hammer"></i> Создать отряд</button></div>
      <button type="button" class="bf-reset" data-action="reset"><i class="fa-solid fa-eraser"></i> Сбросить</button>
    </section>
    <section class="bf-gen-info">
      <div class="bf-preview">${previewHtml(state)}</div>
      <details class="bf-threat-guide"><summary>Шкала угрозы</summary><div>${FORGE_THREATS.map(t => `<article><b class="t${t.value}">${roman(t.value)}</b><span><strong>${esc(t.label.split("·")[1])}</strong><small>${esc(t.hint)}</small></span></article>`).join("")}</div>
        <p>Масштаб меняет характеристики (±3 за ступень), Раны (±4) и ранги навыков. Снаряжение и расовые механики сохраняются.</p></details>
    </section>
  </div>`;
}
