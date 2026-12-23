// module/sheets/star-system/generator-dialog.mjs
// Конструктор звёздных систем и диалог добавления небесного тела в 7-темном стиле Rogue Trader.

import { worldNames } from "../../constants/star-view.mjs";
import {
  BODY_TYPES, ZONES, STAR_CLASSES, STAR_CONFIGS, STAR_PROFILES,
  XENOS_SPECIES, INHABITANTS, WORLD_CLASSES, generateSystem
} from "../../constants/star-system.mjs";
import {
  STAR_SIZE_MIN, STAR_SIZE_MAX, STAR_COLOR_PRESETS,
  normalizeStarHex, normalizeStarSize, resolveStarAppearance
} from "../../constants/star-appearance.mjs";
import {
  openStarGeneratorDialog, renderStarClassOptionsHTML, renderStarColorPresetOptionsHTML
} from "./star-generator-dialog.mjs";
import { STAR_COLOR } from "./context-orbit.mjs";
import { resolveCelestialBodyIcon } from "../../helpers/hud-icons.mjs";
import { starAnimSprite, STAR_FILTER } from "../../apps/sector/system-look.mjs";
import { esc } from "../../helpers/html.mjs";
import { WhDialog as Dialog } from "../../helpers/dialog.mjs";

const SYSTEM_PRESETS = Object.freeze({
  imperial: {
    inhabitants: ["imperium", "mechanicus"],
    stars: "1", starClass: "yellowDwarf", density: "normal", bodyCount: 0,
    life: "few", lifeType: "verdant", anomalies: "auto", encounters: "auto",
    names: true, worldClasses: ["hive", "agri"], guaranteedBodies: { gasGiant: 1 }
  },
  frontier: {
    inhabitants: ["rogueTrader", "pirates"],
    stars: "0", starClass: "", density: "rich", bodyCount: 0,
    life: "few", lifeType: "any", anomalies: "many", encounters: "many",
    names: true, worldClasses: ["frontier"], guaranteedBodies: { asteroidBelt: 1, station: 1 }
  },
  warp: {
    inhabitants: ["heretics"],
    stars: "1", starClass: "redGiant", density: "normal", bodyCount: 0,
    life: "1", lifeType: "exotic", anomalies: "many", encounters: "many", systemZones: "many",
    names: true, worldClasses: ["death"], guaranteedBodies: { anomaly: 1, derelict: 1 }
  },
  hadex: {
    inhabitants: ["uncharted"],
    stars: "1", starClass: "redHole", density: "normal", bodyCount: 0,
    life: "none", lifeType: "exotic", anomalies: "many", encounters: "many", systemZones: "many",
    names: true, worldClasses: [], guaranteedBodies: { derelict: 2, anomaly: 1 }
  },
  whiteHole: {
    inhabitants: ["uncharted"],
    stars: "1", starClass: "whiteHole", density: "normal", bodyCount: 0,
    life: "none", lifeType: "exotic", anomalies: "many", encounters: "few", systemZones: "many",
    names: true, worldClasses: [], guaranteedBodies: { radiationField: 1 }
  },
  uncharted: {
    inhabitants: ["uncharted"],
    stars: "0", starClass: "", density: "rich", bodyCount: 0,
    life: "auto", lifeType: "any", anomalies: "many", encounters: "few", systemZones: "auto",
    names: false, worldClasses: [], guaranteedBodies: { gasGiant: 1 }
  }
});

const GUARANTEED_BODY_TILES = Object.freeze([
  { key: "gasGiant",     label: "Газ. гигант",    icon: "fa-circle-dot", tip: "Гарантированно добавить газовый гигант (ЛКМ +1, ПКМ −1)" },
  { key: "planet",       label: "Планета",        icon: "fa-globe",      tip: "Гарантированно добавить каменную планету (ЛКМ +1, ПКМ −1)" },
  { key: "asteroidBelt", label: "Пояс астероид.", icon: "fa-ring",       tip: "Гарантированно добавить астероидный пояс (ЛКМ +1, ПКМ −1)" },
  { key: "station",      label: "Станция",        icon: "fa-satellite",  tip: "Гарантированно добавить орбитальную станцию (ЛКМ +1, ПКМ −1)" },
  { key: "derelict",     label: "Скиталец",       icon: "fa-skull",      tip: "Гарантированно добавить дрейфующий скиталец / обломки (ЛКМ +1, ПКМ −1)" },
  { key: "warpGate",     label: "Варп-врата",     icon: "fa-bullseye",   tip: "Гарантированно добавить варп-врата / рубеж (ЛКМ +1, ПКМ −1)" },
  { key: "dustCloud",    label: "Пылевое облако", icon: "fa-cloud",      tip: "Гарантированно добавить пылевое облако (ЛКМ +1, ПКМ −1)" },
  { key: "anomaly",      label: "Аномалия",       icon: "fa-burst",      tip: "Гарантированно добавить звёздную/варп-аномалию (ЛКМ +1, ПКМ −1)" }
]);

const QUICK_WORLD_CLASSES = Object.freeze([
  ["hive", "Улей"], ["forge", "Кузница"], ["agri", "Агромир"], ["fortress", "Крепость"],
  ["shrine", "Храм"], ["death", "Мир смерти"], ["mining", "Добывающий"], ["knight", "Рыцарский"]
]);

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
  const cbStarClassOpts = renderStarClassOptionsHTML("yellowDwarf");
  const cbStarPresetOpts = renderStarColorPresetOptionsHTML("");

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
          <label class="ss-gen-field" data-cb-nonstar><span>Орбитальная зона</span><select id="cb-zone">${zopts}</select></label>
          <label class="ss-gen-field" data-cb-nonstar><span>Обращается вокруг</span><select id="cb-parent">${popts}</select></label>
          <label class="ss-gen-field" data-cb-nonstar><span>Присутствие ксеносов</span><select id="cb-xeno">${xopts}</select></label>
          <label class="ss-gen-field" data-cb-star style="display:none"><span>Класс звезды / дыры</span><select id="cb-starclass">${cbStarClassOpts}</select></label>
          <label class="ss-gen-field" data-cb-star style="display:none"><span>Размер (1–10 · 0=Авто)</span><input type="number" id="cb-starsize" min="0" max="${STAR_SIZE_MAX}" value="0"/></label>
          <label class="ss-gen-field" data-cb-star style="display:none"><span>Цветовой шаблон</span><select id="cb-starpreset">${cbStarPresetOpts}</select></label>
          <label class="ss-gen-field" data-cb-star style="display:none"><span>Свой цвет</span><span class="sx-zcol-row"><input type="checkbox" id="cb-starusecol"/><input type="color" id="cb-starcol" value="#ffd65a"/></span></label>
        </div>
      </section>
    </div>`,
    buttons: {
      add: {
        icon: '<i class="fas fa-plus"></i>', label: "Добавить тело",
        callback: async html => {
          const bodyType = html.find("#cb-type").val();
          const customName = String(html.find("#cb-name").val() || "").trim();
          const system = bodyType === "star"
            ? {
              bodyType: "star",
              starClass: html.find("#cb-starclass").val() || "yellowDwarf",
              starColorPreset: html.find("#cb-starusecol").is(":checked") ? "" : (html.find("#cb-starpreset").val() || ""),
              starCustomColor: html.find("#cb-starusecol").is(":checked") ? normalizeStarHex(html.find("#cb-starcol").val()) : "",
              starSize: normalizeStarSize(html.find("#cb-starsize").val()),
              scouted: true
            }
            : {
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
      const syncType = () => {
        const bt = html.find("#cb-type").val();
        const isSt = bt === "star";
        html.find("[data-cb-star]").css("display", isSt ? "" : "none");
        html.find("[data-cb-nonstar]").css("display", isSt ? "none" : "");
        const art = isSt
          ? starAnimSprite(html.find("#cb-starclass").val() || "yellowDwarf")
          : resolveCelestialBodyIcon({ type: "celestialBody", system: { bodyType: bt } });
        html.find("#cb-preview-img").attr("src", art);
      };
      html.find("#cb-type").on("change", syncType);
      html.find("#cb-starclass").on("change", syncType);
      html.find("#cb-starcol").on("input", () => html.find("#cb-starusecol").prop("checked", true));
      syncType();
    }
  }, { width: 490, classes: ["warhammer-dbc", "wh-holo", "ssx-builder-dlg"] }).render(true);
}

/** Диалог процедурной генерации (конструктор) звёздной системы. */
export function openGenerateSystemDialog(actor) {
  const inhRows = Object.entries(INHABITANTS).map(([k, v]) =>
    `<label class="ss-gen-opt"><input type="checkbox" class="gen-inh" value="${esc(k)}"/><span>${esc(v)}</span></label>`).join("");
  const xopts = Object.entries(XENOS_SPECIES)
    .map(([k, v]) => `<option value="${esc(k)}">${esc(v)}</option>`).join("");
  const scopts = renderStarClassOptionsHTML("", { includeRandom: true });
  const presetOpts = renderStarColorPresetOptionsHTML("");
  const miniSwatchesHtml = Object.values(STAR_COLOR_PRESETS).map(p =>
    `<button type="button" class="sg-mini-dot" data-gen-spreset="${esc(p.key)}" style="--sw:${esc(p.hex)}" data-tooltip="${esc(`${p.label} (${p.hex.toUpperCase()})`)}"></button>`
  ).join("");
  const wcopts = Object.entries(WORLD_CLASSES)
    .map(([k, v]) => `<option value="${esc(k)}">${esc(v)}</option>`).join("");
  const playerDyn = game.settings.get("warhammer-dbc", "playerDynasty") || "";
  const dynSet = new Set([playerDyn, ...(game.settings.get("warhammer-dbc", "dynasties") || [])].filter(Boolean));
  const dopts = `<option value="">— без династии —</option>`
    + [...dynSet].map(d => `<option value="${esc(d)}" ${d === playerDyn ? "selected" : ""}>${esc(d)}</option>`).join("");
  const wcList = [];
  const guarMap = {};
  const sunArt = starAnimSprite("yellowDwarf");
  const guarTilesHtml = GUARANTEED_BODY_TILES.map(t => `
    <div class="ss-gen-gtile" data-gbody="${esc(t.key)}" data-tooltip="${esc(t.tip)}">
      <i class="fa-solid ${t.icon}"></i>
      <span class="ss-gen-gname">${esc(t.label)}</span>
      <span class="ss-gen-gctrl">
        <button type="button" class="ss-gen-gdec" data-gdec="${esc(t.key)}" aria-label="Убрать">−</button>
        <b class="ss-gen-gcnt" data-gcnt="${esc(t.key)}">0</b>
      </span>
    </div>`).join("");
  const quickWcHtml = QUICK_WORLD_CLASSES.map(([k, lbl]) =>
    `<button type="button" class="ss-gen-qwc" data-qwc="${esc(k)}">+ ${esc(lbl)}</button>`).join("");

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
        <button type="button" class="ssx-gen-preset" data-preset="imperial"><i class="fa-solid fa-landmark"></i><span>Империум</span><small>Улей · Агромир</small></button>
        <button type="button" class="ssx-gen-preset" data-preset="frontier"><i class="fa-solid fa-compass"></i><span>Пограничье</span><small>ВТ · Пираты</small></button>
        <button type="button" class="ssx-gen-preset" data-preset="warp"><i class="fa-solid fa-burst"></i><span>Разлом</span><small>Хаос · Аномалии</small></button>
        <button type="button" class="ssx-gen-preset" data-preset="hadex"><i class="fa-solid fa-hurricane"></i><span>Красная Дыра</span><small>Гадекс · Скитальцы</small></button>
        <button type="button" class="ssx-gen-preset" data-preset="whiteHole"><i class="fa-solid fa-sun"></i><span>Белая Дыра</span><small>Радиация · Выброс</small></button>
        <button type="button" class="ssx-gen-preset" data-preset="uncharted"><i class="fa-solid fa-meteor"></i><span>Дикий космос</span><small>Без имён · Риск</small></button>
      </div>
      <div id="gen-star-prof" class="ssx-gen-star-prof" style="display:none"></div>

      <section class="ss-gen-sec">
        <h4><i class="fa-solid fa-flag"></i>Заселённость и фракции <em>можно комбинировать</em></h4>
        <div class="ss-gen-grid">${inhRows}</div>
        <label class="ss-gen-field ss-gen-dyn" style="display:none; margin-top:4px;"><span>Династия Вольного Торговца</span><select id="gen-dyn">${dopts}</select></label>
      </section>

      <section class="ss-gen-sec">
        <h4><i class="fa-solid fa-sun"></i>Светило и число планет / тел</h4>
        <div class="ss-gen-cols two">
          <label class="ss-gen-field"><span>Звёзд в системе</span>
            <select id="gen-stars"><option value="0" selected>По книге (1–7)</option><option value="1">1 звезда</option><option value="2">2 (двойная)</option><option value="3">3 (тройная)</option><option value="4">4 звезды</option><option value="5">5 звёзд</option><option value="6">6 звёзд</option><option value="7">7 звёзд</option></select></label>
          <label class="ss-gen-field"><span>Класс главной</span><select id="gen-starclass">${scopts}</select></label>
        </div>
        <div class="ss-gen-cols two" style="margin-top:6px;">
          <label class="ss-gen-field"><span>Размер светила / дыры (<b id="gen-starsize-lbl">Авто</b>)</span>
            <div class="sg-size-ctrl">
              <button type="button" class="sg-auto-btn is-on" id="gen-starsize-auto" data-tooltip="Автоматический размер по классу">Авто</button>
              <input type="range" id="gen-starsize" min="${STAR_SIZE_MIN}" max="${STAR_SIZE_MAX}" step="1" value="5"/>
              <input type="hidden" id="gen-starsize-val" value="0"/>
            </div>
          </label>
          <label class="ss-gen-field"><span>Шаблон цвета звезды</span>
            <select id="gen-starpreset">${presetOpts}</select>
          </label>
        </div>
        <div class="sg-mini-row">
          <label class="sg-picker-wrap" data-tooltip="Задать свой произвольный цвет звезды или диска дыры">
            <input type="checkbox" id="gen-starusecol"/>
            <input type="color" id="gen-starcol" value="#ffd65a"/>
            <span>Свой цвет</span>
          </label>
          <button type="button" class="sg-roll-btn is-pri" id="gen-open-stargen" style="flex:0 0 auto;margin-left:auto" data-tooltip="Открыть 3D-генератор звёзд и дыр с живым предпросмотром"><i class="fa-solid fa-sun"></i>3D Генератор звезды…</button>
        </div>
        <div class="sg-mini-swatches">${miniSwatchesHtml}</div>
        <div class="ss-gen-dens-row">
          <div class="ss-gen-seg" role="group" aria-label="Число планет и тел">
            <button type="button" class="ss-gen-seg-btn" data-dens="sparse">Разрежённо</button>
            <button type="button" class="ss-gen-seg-btn is-on" data-dens="normal">Нормально</button>
            <button type="button" class="ss-gen-seg-btn" data-dens="rich">Много</button>
            <button type="button" class="ss-gen-seg-btn" data-dens="exact">Точное число</button>
          </div>
          <label class="ss-gen-exact-box" data-tooltip="Укажите точное число орбитальных планет и тел (1–16)">
            <span>Шт.</span>
            <input type="number" id="gen-body-count" min="1" max="16" value="6"/>
          </label>
          <input type="hidden" id="gen-dens" value="normal"/>
        </div>
      </section>

      <section class="ss-gen-sec">
        <h4><i class="fa-solid fa-cubes"></i>Гарантированные объекты <em>ЛКМ +1 · ПКМ / «−» убрать</em></h4>
        <div class="ss-gen-ggrid">${guarTilesHtml}</div>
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
        <h4><i class="fa-solid fa-earth-americas"></i>Обязательные миры <em>1 клик или из списка</em></h4>
        <div class="ss-gen-qwc-row">${quickWcHtml}</div>
        <div class="ss-gen-wc-add">
          <select id="gen-wc-pick">${wcopts}</select>
          <button type="button" id="gen-wc-add" class="ss-gen-wc-btn" data-tooltip="Добавить выбранный класс мира">＋</button>
        </div>
        <div id="gen-wc-list" class="ss-gen-wc-list"></div>
      </section>

      <section class="ss-gen-sec">
        <h4><i class="fa-solid fa-satellite-dish"></i>Феномены, внутренние зоны и каталог</h4>
        <div class="ss-gen-cols">
          <label class="ss-gen-field"><span>Аномалии</span>
            <select id="gen-anom"><option value="auto" selected>Авто</option><option value="none">Нет</option><option value="few">Немного</option><option value="many">Много</option></select></label>
          <label class="ss-gen-field"><span>Случайные встречи</span>
            <select id="gen-enc"><option value="auto" selected>Авто</option><option value="none">Нет</option><option value="few">Немного</option><option value="many">Много</option></select></label>
          <label class="ss-gen-field"><span>Внутренние зоны</span>
            <select id="gen-syszones"><option value="auto" selected>Авто (по звезде)</option><option value="none">Нет</option><option value="few">1–2 зоны</option><option value="many">Насыщенно (3–4)</option></select></label>
        </div>
        <label class="ss-gen-check" style="margin-top:6px;"><input type="checkbox" id="gen-names" checked/><span>Лорные имена (иначе каталожные номера)</span></label>
      </section>

      <div id="gen-telemetry" class="ssx-gen-telemetry"></div>
      <p class="ss-gen-hint"><b>«Неизведанная»</b> — каталожные номера по звезде (Джокарис&nbsp;I, II…). Жизнь рождается в Первичной Биосфере. Тела <b>добавляются</b> к текущим; обязательные объекты и миры гарантированно создаются на орбитах.</p>
    </div>`,
    buttons: {
      go: {
        icon: '<i class="fas fa-dice"></i>', label: "Сгенерировать систему",
        callback: async html => {
          const inhabitants = html.find(".gen-inh:checked").map((_i, e) => e.value).get();
          const xenosSpecies = html.find("#gen-xeno").val();
          const densMode = html.find("#gen-dens").val() || "normal";
          const density = densMode === "exact" ? "normal" : densMode;
          const bodyCount = densMode === "exact" ? Math.max(1, Math.min(16, Number(html.find("#gen-body-count").val()) || 6)) : 0;
          const stars = Number(html.find("#gen-stars").val()) || 0;
          const starClass = html.find("#gen-starclass").val() || null;
          const useCustomCol = html.find("#gen-starusecol").is(":checked");
          const starColorPreset = useCustomCol ? "" : (html.find("#gen-starpreset").val() || "");
          const starCustomColor = useCustomCol ? normalizeStarHex(html.find("#gen-starcol").val()) : "";
          const starSize = normalizeStarSize(html.find("#gen-starsize-val").val());
          const life = html.find("#gen-life").val();
          const lifeType = html.find("#gen-lifetype").val();
          const anomalies = html.find("#gen-anom").val();
          const encounters = html.find("#gen-enc").val();
          const systemZonesMode = html.find("#gen-syszones").val() || "auto";
          const useNames = html.find("#gen-names").is(":checked");
          const dynasty = inhabitants.includes("rogueTrader") ? (html.find("#gen-dyn").val() || "") : "";
          const worldClasses = [...wcList];
          const guaranteedBodies = { ...guarMap };
          const avoid = worldNames();
          const { features, baseName, config, bodies, systemZones } = generateSystem({
            inhabitants, xenosSpecies, density, bodyCount, guaranteedBodies, stars, starClass,
            starColorPreset, starCustomColor, starSize, life, lifeType,
            anomalies, encounters, systemZones: systemZonesMode, useNames, avoid, dynasty, worldClasses
          });
          const starName = bodies.find(b => b.system.bodyType === "star")?.name || baseName;
          const prevZones = Array.isArray(actor.system.systemZones) ? actor.system.systemZones : [];
          const update = {
            "system.dominantStar": starName,
            "system.starConfig": STAR_CONFIGS[config] || "",
            "system.inhabitants": inhabitants,
            "system.xenosSpecies": inhabitants.includes("xenos") ? xenosSpecies : actor.system.xenosSpecies,
            "system.systemFeatures": [...new Set([...(actor.system.systemFeatures || []), ...features])],
            ...(systemZones?.length ? { "system.systemZones": [...prevZones, ...systemZones] } : {})
          };
          const cur = (actor.name || "").trim();
          if (useNames && baseName && (!cur || /^(Звёздная система|Новый Актор|New Actor|Unnamed)/i.test(cur))) {
            update.name = baseName;
          }
          await actor.update(update);
          await actor.createEmbeddedDocuments("Item", bodies, { keepId: true });
          const zMsg = systemZones?.length ? `, внутренних зон: ${systemZones.length}` : "";
          ui.notifications.info(`Сгенерировано тел: ${bodies.length}${zMsg}.`);
        }
      },
      cancel: { label: "Отмена" }
    },
    default: "go",
    render: html => {
      const updateStarPreview = () => {
        const rawSc = html.find("#gen-starclass").val();
        const sc = rawSc || "yellowDwarf";
        const useCol = html.find("#gen-starusecol").is(":checked");
        const presetKey = useCol ? "" : (html.find("#gen-starpreset").val() || "");
        const customHex = useCol ? normalizeStarHex(html.find("#gen-starcol").val()) : "";
        const explicitSz = normalizeStarSize(html.find("#gen-starsize-val").val());
        const app = resolveStarAppearance({ starClass: sc, starColorPreset: presetKey, starCustomColor: customHex, starSize: explicitSz });
        const col = app.hasCustomColor ? app.hex : (STAR_COLOR[sc] || "#e9c46a");
        const flt = app.customCssFilter || (STAR_FILTER[sc] && STAR_FILTER[sc] !== "none" ? STAR_FILTER[sc] : "");
        const orb = html.find("#gen-star-orb")[0];
        if (orb) {
          orb.src = starAnimSprite(sc);
          orb.style.setProperty("--orb-c", col);
          orb.style.filter = flt;
          orb.style.transform = app.hasExplicitSize ? `scale(${(0.68 + (app.sizeTier - 1) * 0.068).toFixed(2)})` : "";
        }
        html.find("#gen-starsize").val(String(app.sizeTier));
        html.find("#gen-starsize-auto").toggleClass("is-on", !app.hasExplicitSize);
        html.find("#gen-starsize-lbl").text(app.hasExplicitSize ? `${app.sizeTier}/10 · ${app.sizeLabel}` : `Авто (${app.sizeTier}/10)`);
        if (!useCol) html.find("#gen-starcol").val(col);
        html.find(".sg-mini-dot").each((_i, el) => {
          el.classList.toggle("is-on", !useCol && el.dataset.genSpreset === presetKey);
        });
        const profEl = html.find("#gen-star-prof")[0];
        const prof = rawSc ? STAR_PROFILES[rawSc] : null;
        if (profEl) {
          if (prof) {
            profEl.style.display = "";
            profEl.style.setProperty("--orb-c", col);
            profEl.textContent = "";
            const bEl = document.createElement("b");
            bEl.textContent = `${STAR_CLASSES[rawSc]} · ${prof.tag}`;
            const pEl = document.createElement("span");
            pEl.textContent = prof.rules;
            profEl.append(bEl, pEl);
          } else {
            profEl.style.display = "none";
          }
        }
      };

      const setDensMode = mode => {
        const m = ["sparse", "normal", "rich", "exact"].includes(mode) ? mode : "normal";
        html.find("#gen-dens").val(m);
        html.find(".ss-gen-seg-btn").removeClass("is-on").filter(`[data-dens="${m}"]`).addClass("is-on");
        html.find(".ss-gen-exact-box").toggleClass("is-on", m === "exact");
        updateTelemetry();
      };

      const renderGuar = () => {
        for (const t of GUARANTEED_BODY_TILES) {
          const n = guarMap[t.key] || 0;
          const tile = html.find(`.ss-gen-gtile[data-gbody="${t.key}"]`);
          tile.toggleClass("is-on", n > 0);
          tile.find(`[data-gcnt="${t.key}"]`).text(String(n));
        }
        updateTelemetry();
      };

      const updateTelemetry = () => {
        const tel = html.find("#gen-telemetry")[0];
        if (!tel) return;
        const sc = html.find("#gen-starclass").val();
        const dens = html.find("#gen-dens").val() || "normal";
        const exactN = Math.max(1, Math.min(16, Number(html.find("#gen-body-count").val()) || 6));
        const densLbl = dens === "exact"
          ? `Точно ${exactN} тел`
          : ({ sparse: "4–6 тел", normal: "7–11 тел", rich: "11–16 тел" }[dens] || "7–11 тел");
        const facs = html.find(".gen-inh:checked").length;
        const gTot = Object.values(guarMap).reduce((s, n) => s + (Number(n) || 0), 0);
        tel.textContent = "";
        const parts = [
          ["Светило:", sc ? (STAR_CLASSES[sc] || sc) : "Случайный"],
          ["Орбиты:", densLbl],
          ["Гарант. объектов:", String(gTot)],
          ["Обязат. миров:", String(wcList.length)],
          ["Фракций:", String(facs)]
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

      html.find(".ss-gen-seg-btn").on("click", ev => setDensMode(ev.currentTarget.dataset.dens));
      html.find("#gen-body-count").on("focus input change", () => setDensMode("exact"));

      html.find(".ss-gen-gtile").on("click", ev => {
        if (ev.target.closest("[data-gdec]")) return;
        const k = ev.currentTarget.dataset.gbody;
        guarMap[k] = Math.min(6, (guarMap[k] || 0) + 1);
        renderGuar();
      });
      html.find(".ss-gen-gtile").on("contextmenu", ev => {
        ev.preventDefault();
        const k = ev.currentTarget.dataset.gbody;
        guarMap[k] = Math.max(0, (guarMap[k] || 0) - 1);
        renderGuar();
      });
      html.find("[data-gdec]").on("click", ev => {
        ev.stopPropagation();
        const k = ev.currentTarget.dataset.gdec;
        guarMap[k] = Math.max(0, (guarMap[k] || 0) - 1);
        renderGuar();
      });

      html.find("[data-qwc]").on("click", ev => {
        const wc = ev.currentTarget.dataset.qwc;
        if (wc) { wcList.push(wc); renderWc(); }
      });

      html.find(".ssx-gen-preset").on("click", ev => {
        const key = ev.currentTarget.dataset.preset;
        const p = SYSTEM_PRESETS[key];
        if (!p) return;
        html.find(".ssx-gen-preset").removeClass("is-on");
        ev.currentTarget.classList.add("is-on");
        html.find(".gen-inh").each((_i, el) => { el.checked = p.inhabitants.includes(el.value); });
        html.find("#gen-stars").val(p.stars);
        html.find("#gen-starclass").val(p.starClass);
        setDensMode(p.bodyCount > 0 ? "exact" : p.density);
        if (p.bodyCount > 0) html.find("#gen-body-count").val(p.bodyCount);
        html.find("#gen-life").val(p.life);
        html.find("#gen-lifetype").val(p.lifeType);
        html.find("#gen-anom").val(p.anomalies);
        html.find("#gen-enc").val(p.encounters);
        if (p.systemZones) html.find("#gen-syszones").val(p.systemZones);
        html.find("#gen-names").prop("checked", p.names);
        wcList.length = 0;
        wcList.push(...p.worldClasses);
        for (const k of Object.keys(guarMap)) delete guarMap[k];
        if (p.guaranteedBodies) Object.assign(guarMap, p.guaranteedBodies);
        updateStarPreview();
        toggleDyn();
        renderGuar();
        renderWc();
      });

      html.find('.gen-inh').on("change", toggleDyn);
      html.find("#gen-starclass").on("change", () => { updateStarPreview(); updateTelemetry(); });
      html.find("#gen-stars").on("change", updateTelemetry);
      html.find("#gen-starsize").on("input", ev => {
        html.find("#gen-starsize-val").val(String(normalizeStarSize(ev.currentTarget.value)));
        updateStarPreview();
      });
      html.find("#gen-starsize-auto").on("click", () => {
        html.find("#gen-starsize-val").val("0");
        updateStarPreview();
      });
      html.find("#gen-starpreset").on("change", () => {
        html.find("#gen-starusecol").prop("checked", false);
        updateStarPreview();
      });
      html.find("#gen-starcol").on("input", () => {
        html.find("#gen-starusecol").prop("checked", true);
        html.find("#gen-starpreset").val("");
        updateStarPreview();
      });
      html.find("#gen-starusecol").on("change", updateStarPreview);
      html.find("[data-gen-spreset]").on("click", ev => {
        const key = ev.currentTarget.dataset.genSpreset || "";
        const cur = html.find("#gen-starpreset").val();
        html.find("#gen-starusecol").prop("checked", false);
        html.find("#gen-starpreset").val(cur === key ? "" : key);
        updateStarPreview();
      });
      html.find("#gen-open-stargen").on("click", () => {
        const useCol = html.find("#gen-starusecol").is(":checked");
        openStarGeneratorDialog({
          initial: {
            starClass: html.find("#gen-starclass").val() || "yellowDwarf",
            starColorPreset: useCol ? "" : (html.find("#gen-starpreset").val() || ""),
            starCustomColor: useCol ? normalizeStarHex(html.find("#gen-starcol").val()) : "",
            starSize: normalizeStarSize(html.find("#gen-starsize-val").val())
          },
          applyLabel: "Применить в конструктор",
          onApply: data => {
            html.find("#gen-starclass").val(data.starClass);
            html.find("#gen-starsize-val").val(String(data.starSize || 0));
            if (data.starCustomColor) {
              html.find("#gen-starusecol").prop("checked", true);
              html.find("#gen-starcol").val(data.starCustomColor);
              html.find("#gen-starpreset").val("");
            } else {
              html.find("#gen-starusecol").prop("checked", false);
              html.find("#gen-starpreset").val(data.starColorPreset || "");
            }
            updateStarPreview();
            updateTelemetry();
          }
        });
      });
      html.find("#gen-wc-add").on("click", () => {
        const wc = html.find("#gen-wc-pick").val();
        if (wc) { wcList.push(wc); renderWc(); }
      });

      updateStarPreview();
      toggleDyn();
      renderGuar();
      renderWc();
    }
  }, { width: 610, classes: ["warhammer-dbc", "wh-holo", "ssx-builder-dlg"] }).render(true);
}
