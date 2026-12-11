// module/sheets/star-system/generator-dialog.mjs
// Конструктор звёздных систем и диалог добавления небесного тела в 7-темном стиле Rogue Trader.

import { worldNames } from "../../constants/star-view.mjs";
import {
  BODY_TYPES, ZONES, STAR_CLASSES, STAR_CONFIGS,
  XENOS_SPECIES, INHABITANTS, WORLD_CLASSES, generateSystem
} from "../../constants/star-system.mjs";
import { STAR_COLOR } from "./context-orbit.mjs";
import { resolveCelestialBodyIcon, HUD_ICON_DIR } from "../../helpers/hud-icons.mjs";
import { esc } from "../../helpers/html.mjs";
import { WhDialog as Dialog } from "../../helpers/dialog.mjs";

const SYSTEM_PRESETS = Object.freeze({
  imperial: {
    inhabitants: ["imperium", "mechanicus"],
    stars: "1", starClass: "yellowDwarf", density: "normal",
    life: "few", lifeType: "verdant", anomalies: "auto", encounters: "auto",
    names: true, worldClasses: ["hive", "agri"]
  },
  frontier: {
    inhabitants: ["rogueTrader", "pirates"],
    stars: "0", starClass: "", density: "rich",
    life: "few", lifeType: "any", anomalies: "many", encounters: "many",
    names: true, worldClasses: ["frontier"]
  },
  warp: {
    inhabitants: ["heretics"],
    stars: "1", starClass: "redGiant", density: "normal",
    life: "1", lifeType: "exotic", anomalies: "many", encounters: "many",
    names: true, worldClasses: ["death"]
  },
  uncharted: {
    inhabitants: ["uncharted"],
    stars: "0", starClass: "", density: "rich",
    life: "auto", lifeType: "any", anomalies: "many", encounters: "few",
    names: false, worldClasses: []
  }
});

function worldClassArt(wc) {
  return resolveCelestialBodyIcon({ type: "celestialBody", system: { bodyType: "planet", worldClass: wc } });
}

/** Диалог ручного добавления небесного тела в звёздную систему. */
export function openCreateBodyDialog(actor) {
  const opts = Object.entries(BODY_TYPES)
    .map(([k, v]) => `<option value="${esc(k)}">${esc(v.label)}</option>`).join("");
  const zopts = `<option value="">— без зоны —</option>`
    + Object.entries(ZONES).map(([k, v]) => `<option value="${esc(k)}">${esc(v)}</option>`).join("");
  const popts = `<option value="">— звезда / система —</option>`
    + actor.items.filter(i => i.type === "celestialBody").map(i => `<option value="${esc(i.id)}">${esc(i.name)}</option>`).join("");
  const xopts = `<option value="">— нет —</option>`
    + Object.entries(XENOS_SPECIES).map(([k, v]) => `<option value="${esc(k)}">${esc(v)}</option>`).join("");
  const firstKey = Object.keys(BODY_TYPES)[0] || "planet";
  const initArt = resolveCelestialBodyIcon({ type: "celestialBody", system: { bodyType: firstKey } });

  new Dialog({
    title: "Добавить небесное тело",
    content: `<div class="ss-gen">
      <div class="ssx-gen-hero">
        <div class="ssx-gen-hero-orb"><img id="cb-preview-img" src="${esc(initArt)}" alt=""/></div>
        <div class="ssx-gen-hero-txt">
          <b>Регистрация небесного тела</b>
          <small>Выберите класс объекта, орбитальную зону и точку привязки в системе «${esc(actor.name)}»</small>
        </div>
      </div>
      <section class="ss-gen-sec">
        <h4><i class="fa-solid fa-globe"></i>Параметры объекта</h4>
        <div class="ss-gen-cols two">
          <label class="ss-gen-field" style="grid-column:1 / -1;"><span>Название (опционально)</span><input type="text" id="cb-name" placeholder="Оставьте пустым для названия по типу…"/></label>
          <label class="ss-gen-field"><span>Тип тела</span><select id="cb-type">${opts}</select></label>
          <label class="ss-gen-field"><span>Орбитальная зона</span><select id="cb-zone">${zopts}</select></label>
          <label class="ss-gen-field"><span>Обращается вокруг</span><select id="cb-parent">${popts}</select></label>
          <label class="ss-gen-field"><span>Присутствие ксеносов</span><select id="cb-xeno">${xopts}</select></label>
        </div>
      </section>
    </div>`,
    buttons: {
      add: {
        icon: '<i class="fas fa-plus"></i>', label: "Добавить тело",
        callback: async html => {
          const bodyType = html.find("#cb-type").val();
          const customName = String(html.find("#cb-name").val() || "").trim();
          const system = {
            bodyType,
            zone: html.find("#cb-zone").val(),
            parentId: html.find("#cb-parent").val(),
            xenosSpecies: html.find("#cb-xeno").val()
          };
          const [it] = await actor.createEmbeddedDocuments("Item", [{
            name: customName || BODY_TYPES[bodyType]?.label || "Тело",
            type: "celestialBody",
            system
          }]);
          it?.sheet.render(true);
        }
      },
      cancel: { label: "Отмена" }
    },
    default: "add",
    render: html => {
      html.find("#cb-type").on("change", ev => {
        const bt = ev.currentTarget.value;
        const art = resolveCelestialBodyIcon({ type: "celestialBody", system: { bodyType: bt } });
        html.find("#cb-preview-img").attr("src", art);
      });
    }
  }, { width: 470, classes: ["warhammer-dbc", "wh-holo", "ssx-builder-dlg"] }).render(true);
}

/** Диалог процедурной генерации (конструктор) звёздной системы. */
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
  const sunArt = `${HUD_ICON_DIR}/star/star-sun.webp`;

  new Dialog({
    title: "Конструктор звёздной системы",
    content: `<div class="ss-gen">
      <div class="ssx-gen-hero">
        <div class="ssx-gen-hero-orb"><img id="gen-star-orb" src="${esc(sunArt)}" alt=""/></div>
        <div class="ssx-gen-hero-txt">
          <b>Астрокартографический конструктор</b>
          <small>Сборка светил, орбит, колоний и варп-аномалий для «${esc(actor.name)}»</small>
        </div>
      </div>

      <div class="ssx-gen-presets">
        <button type="button" class="ssx-gen-preset" data-preset="imperial"><i class="fa-solid fa-landmark"></i>Империум<small>Улей · Агромир</small></button>
        <button type="button" class="ssx-gen-preset" data-preset="frontier"><i class="fa-solid fa-compass"></i>Пограничье<small>ВТ · Пираты</small></button>
        <button type="button" class="ssx-gen-preset" data-preset="warp"><i class="fa-solid fa-burst"></i>Разлом<small>Хаос · Аномалии</small></button>
        <button type="button" class="ssx-gen-preset" data-preset="uncharted"><i class="fa-solid fa-meteor"></i>Дикий космос<small>Без имён · Риск</small></button>
      </div>

      <section class="ss-gen-sec">
        <h4><i class="fa-solid fa-flag"></i>Заселённость и фракции <em>можно комбинировать</em></h4>
        <div class="ss-gen-grid">${inhRows}</div>
        <label class="ss-gen-field ss-gen-dyn" style="display:none; margin-top:4px;"><span>Династия Вольного Торговца</span><select id="gen-dyn">${dopts}</select></label>
      </section>

      <section class="ss-gen-sec">
        <h4><i class="fa-solid fa-sun"></i>Светило и структура орбит</h4>
        <div class="ss-gen-cols">
          <label class="ss-gen-field"><span>Звёзд в системе</span>
            <select id="gen-stars"><option value="0" selected>Случайно (1–3)</option><option value="1">1 звезда</option><option value="2">2 (двойная)</option><option value="3">3 (тройная)</option></select></label>
          <label class="ss-gen-field"><span>Класс главной</span><select id="gen-starclass">${scopts}</select></label>
          <label class="ss-gen-field"><span>Плотность тел</span>
            <select id="gen-dens"><option value="sparse">Разрежённая</option><option value="normal" selected>Обычная</option><option value="rich">Богатая</option></select></label>
        </div>
      </section>

      <section class="ss-gen-sec">
        <h4><i class="fa-solid fa-seedling"></i>Биосфера и ксеносы</h4>
        <div class="ss-gen-cols">
          <label class="ss-gen-field"><span>Планеты с жизнью</span>
            <select id="gen-life"><option value="auto" selected>Авто</option><option value="none">Нет</option><option value="1">Одна</option><option value="few">Несколько</option><option value="many">Много</option></select></label>
          <label class="ss-gen-field"><span>Тип жизни</span>
            <select id="gen-lifetype"><option value="any" selected>Любая</option><option value="verdant">Пригодная (имп.)</option><option value="exotic">Экзотическая</option></select></label>
          <label class="ss-gen-field"><span>Вид ксеносов</span><select id="gen-xeno">${xopts}</select></label>
        </div>
      </section>

      <section class="ss-gen-sec">
        <h4><i class="fa-solid fa-earth-americas"></i>Обязательные миры <em>появятся заселёнными</em></h4>
        <div class="ss-gen-wc-add">
          <select id="gen-wc-pick">${wcopts}</select>
          <button type="button" id="gen-wc-add" class="ss-gen-wc-btn" data-tooltip="Добавить обязательный мир">＋</button>
        </div>
        <div id="gen-wc-list" class="ss-gen-wc-list"></div>
      </section>

      <section class="ss-gen-sec">
        <h4><i class="fa-solid fa-satellite-dish"></i>Феномены и каталог</h4>
        <div class="ss-gen-cols">
          <label class="ss-gen-field"><span>Аномалии</span>
            <select id="gen-anom"><option value="auto" selected>Авто</option><option value="none">Нет</option><option value="few">Немного</option><option value="many">Много</option></select></label>
          <label class="ss-gen-field"><span>Случайные встречи</span>
            <select id="gen-enc"><option value="auto" selected>Авто</option><option value="none">Нет</option><option value="few">Немного</option><option value="many">Много</option></select></label>
          <label class="ss-gen-check" style="align-self:end;"><input type="checkbox" id="gen-names" checked/><span>Лорные имена</span></label>
        </div>
      </section>

      <div id="gen-telemetry" class="ssx-gen-telemetry"></div>
      <p class="ss-gen-hint"><b>«Неизведанная»</b> — каталожные номера по звезде (Джокарис&nbsp;I, II…). Жизнь рождается в Первичной Биосфере. Тела <b>добавляются</b> к текущим; обязательные миры подселяются автоматически.</p>
    </div>`,
    buttons: {
      go: {
        icon: '<i class="fas fa-dice"></i>', label: "Сгенерировать систему",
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
      const updateStarPreview = () => {
        const sc = html.find("#gen-starclass").val() || "";
        const orb = html.find("#gen-star-orb")[0];
        if (!orb) return;
        const isHole = sc === "blackHole";
        orb.src = isHole ? `${HUD_ICON_DIR}/star/star-warp.webp` : sunArt;
        orb.style.setProperty("--orb-c", STAR_COLOR[sc] || "#ff9c42");
      };

      const updateTelemetry = () => {
        const tel = html.find("#gen-telemetry")[0];
        if (!tel) return;
        const sc = html.find("#gen-starclass").val();
        const dens = html.find("#gen-dens").val();
        const densLbl = { sparse: "4–6 тел", normal: "7–11 тел", rich: "11–16 тел" }[dens] || "7–11 тел";
        const facs = html.find(".gen-inh:checked").length;
        tel.textContent = "";
        const parts = [
          ["Светило:", sc ? (STAR_CLASSES[sc] || sc) : "Случайный класс"],
          ["Прогноз:", densLbl],
          ["Фракций:", String(facs)],
          ["Обязат. миров:", String(wcList.length)]
        ];
        for (const [k, v] of parts) {
          const sp = document.createElement("span");
          sp.append(document.createTextNode(`${k} `));
          const b = document.createElement("b");
          b.textContent = v;
          sp.append(b);
          tel.append(sp);
        }
      };

      const toggleDyn = () => {
        html.find(".ss-gen-dyn").css("display",
          html.find('.gen-inh[value="rogueTrader"]').is(":checked") ? "" : "none");
        updateTelemetry();
      };

      const renderWc = () => {
        const boxEl = html.find("#gen-wc-list")[0];
        if (!boxEl) return;
        boxEl.textContent = "";
        wcList.forEach((wc, idx) => {
          const chip = document.createElement("span");
          chip.className = "ss-gen-wc-chip";
          const img = document.createElement("img");
          img.src = worldClassArt(wc);
          img.alt = "";
          chip.append(img, document.createTextNode(WORLD_CLASSES[wc] || wc));
          const btn = document.createElement("button");
          btn.type = "button";
          btn.dataset.tooltip = "Убрать";
          btn.textContent = "✕";
          btn.addEventListener("click", () => { wcList.splice(idx, 1); renderWc(); });
          chip.appendChild(btn);
          boxEl.appendChild(chip);
        });
        updateTelemetry();
      };

      html.find(".ssx-gen-preset").on("click", ev => {
        const key = ev.currentTarget.dataset.preset;
        const p = SYSTEM_PRESETS[key];
        if (!p) return;
        html.find(".ssx-gen-preset").removeClass("is-on");
        ev.currentTarget.classList.add("is-on");
        html.find(".gen-inh").each((_i, el) => { el.checked = p.inhabitants.includes(el.value); });
        html.find("#gen-stars").val(p.stars);
        html.find("#gen-starclass").val(p.starClass);
        html.find("#gen-dens").val(p.density);
        html.find("#gen-life").val(p.life);
        html.find("#gen-lifetype").val(p.lifeType);
        html.find("#gen-anom").val(p.anomalies);
        html.find("#gen-enc").val(p.encounters);
        html.find("#gen-names").prop("checked", p.names);
        wcList.length = 0;
        wcList.push(...p.worldClasses);
        updateStarPreview();
        toggleDyn();
        renderWc();
      });

      html.find('.gen-inh').on("change", toggleDyn);
      html.find("#gen-starclass").on("change", () => { updateStarPreview(); updateTelemetry(); });
      html.find("#gen-dens, #gen-stars").on("change", updateTelemetry);
      html.find("#gen-wc-add").on("click", () => {
        const wc = html.find("#gen-wc-pick").val();
        if (wc) { wcList.push(wc); renderWc(); }
      });

      updateStarPreview();
      toggleDyn();
      renderWc();
    }
  }, { width: 560, classes: ["warhammer-dbc", "wh-holo", "ssx-builder-dlg"] }).render(true);
}
