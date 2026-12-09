// module/sheets/star-system/generator-dialog.mjs
// Диалоги добавления отдельного небесного тела и процедурной генерации звёздной системы.

import { worldNames } from "../../constants/star-view.mjs";
import {
  BODY_TYPES, ZONES, STAR_CLASSES, STAR_CONFIGS,
  XENOS_SPECIES, INHABITANTS, WORLD_CLASSES, generateSystem
} from "../../constants/star-system.mjs";
import { esc } from "../../helpers/html.mjs";
import { WhDialog as Dialog } from "../../helpers/dialog.mjs";

/** Диалог ручного добавления небесного тела в звёздную систему. */
export function openCreateBodyDialog(actor) {
  const opts = Object.entries(BODY_TYPES)
    .map(([k, v]) => `<option value="${esc(k)}">${esc(v.icon)} ${esc(v.label)}</option>`).join("");
  const zopts = `<option value="">— без зоны —</option>`
    + Object.entries(ZONES).map(([k, v]) => `<option value="${esc(k)}">${esc(v)}</option>`).join("");
  const popts = `<option value="">— звезда / система —</option>`
    + actor.items.filter(i => i.type === "celestialBody").map(i => `<option value="${esc(i.id)}">${esc(i.name)}</option>`).join("");
  const xopts = `<option value="">—</option>`
    + Object.entries(XENOS_SPECIES).map(([k, v]) => `<option value="${esc(k)}">${esc(v)}</option>`).join("");

  new Dialog({
    title: "Добавить небесное тело",
    content: `<div class="wh-wizard-form" style="padding:6px;">
      <div class="atk-dlg-row"><label>Тип:</label><select id="cb-type">${opts}</select></div>
      <div class="atk-dlg-row"><label>Зона:</label><select id="cb-zone">${zopts}</select></div>
      <div class="atk-dlg-row"><label>Орбита:</label><select id="cb-parent">${popts}</select></div>
      <div class="atk-dlg-row"><label>Ксеносы:</label><select id="cb-xeno">${xopts}</select></div>
    </div>`,
    buttons: {
      add: {
        icon: '<i class="fas fa-plus"></i>', label: "Добавить",
        callback: async html => {
          const bodyType = html.find("#cb-type").val();
          const system = {
            bodyType,
            zone: html.find("#cb-zone").val(),
            parentId: html.find("#cb-parent").val(),
            xenosSpecies: html.find("#cb-xeno").val()
          };
          const [it] = await actor.createEmbeddedDocuments("Item", [{
            name: BODY_TYPES[bodyType]?.label || "Тело", type: "celestialBody", system
          }]);
          it?.sheet.render(true);
        }
      },
      cancel: { label: "Отмена" }
    },
    default: "add"
  }, { classes: ["warhammer-dbc", "wh-holo"] }).render(true);
}

/** Диалог процедурной генерации звёздной системы. */
export function openGenerateSystemDialog(actor) {
  const inhRows = Object.entries(INHABITANTS).map(([k, v]) =>
    `<label class="ss-gen-opt"><input type="checkbox" class="gen-inh" value="${esc(k)}"/><span>${esc(v)}</span></label>`).join("");
  const xopts = Object.entries(XENOS_SPECIES)
    .map(([k, v]) => `<option value="${esc(k)}">${esc(v)}</option>`).join("");
  const scopts = `<option value="" selected>Случайно</option>`
    + Object.entries(STAR_CLASSES).map(([k, v]) => `<option value="${esc(k)}">${esc(v)}</option>`).join("");
  const wcopts = Object.entries(WORLD_CLASSES)
    .map(([k, v]) => `<option value="${esc(k)}">${esc(v)}</option>`).join("");
  const playerDyn = game.settings.get("warhammer-dbc", "playerDynasty") || "";
  const dynSet = new Set([playerDyn, ...(game.settings.get("warhammer-dbc", "dynasties") || [])].filter(Boolean));
  const dopts = `<option value="">— без династии —</option>`
    + [...dynSet].map(d => `<option value="${esc(d)}" ${d === playerDyn ? "selected" : ""}>${esc(d)}</option>`).join("");
  const wcList = [];

  new Dialog({
    title: "Генератор звёздной системы",
    content: `<div class="ss-gen">
      <section class="ss-gen-sec">
        <h4>Заселённость <em>комбинируется</em></h4>
        <div class="ss-gen-grid">${inhRows}</div>
        <label class="ss-gen-field ss-gen-dyn" style="display:none; margin-top:6px;"><span>Династия Вольного Торговца</span><select id="gen-dyn">${dopts}</select></label>
      </section>
      <section class="ss-gen-sec ss-gen-cols">
        <label class="ss-gen-field"><span>Звёзд в системе</span>
          <select id="gen-stars"><option value="0" selected>Случайно (1–3)</option><option value="1">1</option><option value="2">2</option><option value="3">3</option></select></label>
        <label class="ss-gen-field"><span>Класс главной</span><select id="gen-starclass">${scopts}</select></label>
        <label class="ss-gen-field"><span>Плотность тел</span>
          <select id="gen-dens"><option value="sparse">Разрежённая</option><option value="normal" selected>Обычная</option><option value="rich">Богатая</option></select></label>
      </section>
      <section class="ss-gen-sec ss-gen-cols">
        <label class="ss-gen-field"><span>Планеты с жизнью</span>
          <select id="gen-life"><option value="auto" selected>Авто</option><option value="none">Нет</option><option value="1">Одна</option><option value="few">Несколько</option><option value="many">Много</option></select></label>
        <label class="ss-gen-field"><span>Тип жизни</span>
          <select id="gen-lifetype"><option value="any" selected>Любая</option><option value="verdant">Пригодная (имперская)</option><option value="exotic">Экзотическая</option></select></label>
        <label class="ss-gen-field"><span>Вид ксеносов</span><select id="gen-xeno">${xopts}</select></label>
      </section>
      <section class="ss-gen-sec">
        <h4>Обязательные миры <em>гарантированно появятся заселёнными</em></h4>
        <div class="ss-gen-wc-add">
          <select id="gen-wc-pick">${wcopts}</select>
          <button type="button" id="gen-wc-add" class="ss-gen-wc-btn" data-tooltip="Добавить обязательный мир">＋</button>
        </div>
        <div id="gen-wc-list" class="ss-gen-wc-list"></div>
      </section>
      <section class="ss-gen-sec ss-gen-cols">
        <label class="ss-gen-field"><span>Аномалии</span>
          <select id="gen-anom"><option value="auto" selected>Авто</option><option value="none">Нет</option><option value="few">Немного</option><option value="many">Много</option></select></label>
        <label class="ss-gen-field"><span>Случайные встречи</span>
          <select id="gen-enc"><option value="auto" selected>Авто</option><option value="none">Нет</option><option value="few">Немного</option><option value="many">Много</option></select></label>
        <label class="ss-gen-check" style="align-self:end;"><input type="checkbox" id="gen-names" checked/><span>Лорные названия</span></label>
      </section>
      <p class="ss-gen-hint"><b>«Новооткрытая»</b> — планеты названы по звезде (Джокарис&nbsp;I, II…). Жизнь возникает только в Первичной Биосфере (вне её — редкая экзотика). Тела <b>добавляются</b> к текущим. Обязательные миры при необходимости подселяются как Империум.</p>
    </div>`,
    buttons: {
      go: {
        icon: '<i class="fas fa-dice"></i>', label: "Сгенерировать",
        callback: async html => {
          const inhabitants = html.find(".gen-inh:checked").map((_i, e) => e.value).get();
          const xenosSpecies = html.find("#gen-xeno").val();
          const density = html.find("#gen-dens").val();
          const stars = Number(html.find("#gen-stars").val()) || 0;
          const starClass = html.find("#gen-starclass").val() || null;
          const life = html.find("#gen-life").val();
          const lifeType = html.find("#gen-lifetype").val();
          const anomalies = html.find("#gen-anom").val();
          const encounters = html.find("#gen-enc").val();
          const useNames = html.find("#gen-names").is(":checked");
          const dynasty = inhabitants.includes("rogueTrader") ? (html.find("#gen-dyn").val() || "") : "";
          const worldClasses = [...wcList];
          const avoid = worldNames();
          const { features, baseName, config, bodies } = generateSystem({
            inhabitants, xenosSpecies, density, stars, starClass, life, lifeType,
            anomalies, encounters, useNames, avoid, dynasty, worldClasses
          });
          const starName = bodies.find(b => b.system.bodyType === "star")?.name || baseName;
          const update = {
            "system.dominantStar": starName,
            "system.starConfig": STAR_CONFIGS[config] || "",
            "system.inhabitants": inhabitants,
            "system.xenosSpecies": inhabitants.includes("xenos") ? xenosSpecies : actor.system.xenosSpecies,
            "system.systemFeatures": [...new Set([...(actor.system.systemFeatures || []), ...features])]
          };
          const cur = (actor.name || "").trim();
          if (useNames && baseName && (!cur || /^(Звёздная система|Новый Актор|New Actor|Unnamed)/i.test(cur))) {
            update.name = baseName;
          }
          await actor.update(update);
          await actor.createEmbeddedDocuments("Item", bodies, { keepId: true });
          ui.notifications.info(`Сгенерировано тел: ${bodies.length}.`);
        }
      },
      cancel: { label: "Отмена" }
    },
    default: "go",
    render: html => {
      const toggleDyn = () => html.find(".ss-gen-dyn").css("display",
        html.find('.gen-inh[value="rogueTrader"]').is(":checked") ? "" : "none");
      html.find('.gen-inh[value="rogueTrader"]').on("change", toggleDyn);
      toggleDyn();
      const renderWc = () => {
        const boxEl = html.find("#gen-wc-list")[0];
        if (!boxEl) return;
        boxEl.textContent = "";
        wcList.forEach((wc, idx) => {
          const chip = document.createElement("span");
          chip.className = "ss-gen-wc-chip";
          chip.append(document.createTextNode(WORLD_CLASSES[wc] || wc));
          const btn = document.createElement("button");
          btn.type = "button";
          btn.dataset.tooltip = "Убрать";
          btn.textContent = "✕";
          btn.addEventListener("click", () => { wcList.splice(idx, 1); renderWc(); });
          chip.appendChild(btn);
          boxEl.appendChild(chip);
        });
      };
      html.find("#gen-wc-add").on("click", () => {
        const wc = html.find("#gen-wc-pick").val();
        if (wc) { wcList.push(wc); renderWc(); }
      });
    }
  }, { width: 460, classes: ["warhammer-dbc", "wh-holo"] }).render(true);
}
