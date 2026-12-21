// module/sheets/star-system/star-generator-dialog.mjs
// Интерактивный «Генератор звёзд и сингулярностей» с живым 3D WebGL2-превью:
// 22 класса (обычные, экзотические, Чёрные/Белые/Красные дыры), 18 цветовых шаблонов,
// произвольный цвет (#rrggbb) и единая шкала размера 1–10.

import {
  STAR_CLASSES, SINGULARITY_STARS, EXOTIC_STARS, STAR_PROFILES, STAR_CONFIGS,
  buildManualCelestialBody
} from "../../constants/star-system.mjs";
import {
  STAR_SIZE_MIN, STAR_SIZE_MAX, STAR_COLOR_PRESETS, STAR_COLOR_PRESET_GROUPS,
  normalizeStarHex, normalizeStarSize, resolveStarAppearance, rollRandomStar
} from "../../constants/star-appearance.mjs";
import { genUnique } from "../../constants/name-gen.mjs";
import { worldNames } from "../../constants/star-view.mjs";
import { resolveCelestialBodyIcon } from "../../helpers/hud-icons.mjs";
import { esc } from "../../helpers/html.mjs";
import { WhDialog as Dialog } from "../../helpers/dialog.mjs";
import {
  resolvePlanet3DSpec, hydrateDossierPlanets3D, disposeDossierPlanets3D
} from "../../apps/sector/planet-3d.mjs";

const CLASSIC_KEYS = Object.keys(STAR_CLASSES).filter(k => !SINGULARITY_STARS.has(k) && !EXOTIC_STARS.has(k));
const EXOTIC_KEYS = Object.keys(STAR_CLASSES).filter(k => EXOTIC_STARS.has(k) && !SINGULARITY_STARS.has(k));
const HOLE_KEYS = [...SINGULARITY_STARS];

/** Сгруппированные `<option>` для выбора спектрального класса (классика / экзотика / дыры). */
export function renderStarClassOptionsHTML(selected = "yellowDwarf", { includeRandom = false } = {}) {
  const mk = keys => keys.map(k =>
    `<option value="${esc(k)}" ${k === selected ? "selected" : ""}>${esc(STAR_CLASSES[k])}</option>`
  ).join("");
  return `${includeRandom ? `<option value="" ${!selected ? "selected" : ""}>Случайно</option>` : ""}`
    + `<optgroup label="Классические светила">${mk(CLASSIC_KEYS)}</optgroup>`
    + `<optgroup label="Экзотические звёзды">${mk(EXOTIC_KEYS)}</optgroup>`
    + `<optgroup label="Сингулярности (Чёрная / Белая / Красная дыра)">${mk(HOLE_KEYS)}</optgroup>`;
}

/** Сгруппированные `<option>` для выбора готового цветового шаблона. */
export function renderStarColorPresetOptionsHTML(selected = "") {
  const groups = STAR_COLOR_PRESET_GROUPS.map(g => {
    const items = Object.values(STAR_COLOR_PRESETS).filter(p => p.group === g.key);
    const opts = items.map(p =>
      `<option value="${esc(p.key)}" ${p.key === selected ? "selected" : ""}>${esc(p.label)}</option>`
    ).join("");
    return `<optgroup label="${esc(g.label)}">${opts}</optgroup>`;
  }).join("");
  return `<option value="" ${!selected ? "selected" : ""}>— По классу (авто) —</option>${groups}`;
}

async function syncActorStarConfig(actor) {
  if (!actor) return;
  const stars = actor.items.filter(i => i.type === "celestialBody" && i.system?.bodyType === "star");
  const groups = new Set(stars.map(s => Number(s.system?.starGroup) || 0));
  const patch = {};
  let cfg = STAR_CONFIGS.single;
  if (stars.length === 0) {
    cfg = STAR_CONFIGS.starless;
    if (actor.system?.dominantStar) patch["system.dominantStar"] = "";
    if (actor.system?.binaryInteraction && actor.system.binaryInteraction !== "none") {
      patch["system.binaryInteraction"] = "none";
    }
  } else if (stars.length === 2) {
    const binMode = actor.system?.binaryInteraction || "none";
    cfg = groups.size > 1
      ? STAR_CONFIGS.wideBinary
      : (binMode !== "none" ? STAR_CONFIGS.mergingBinary : STAR_CONFIGS.closeBinary);
  } else if (stars.length >= 3) {
    cfg = groups.size >= 3 ? STAR_CONFIGS.wideTrinary : STAR_CONFIGS.trinary;
  }
  if (actor.system?.starConfig !== cfg) patch["system.starConfig"] = cfg;
  if (stars[0]?.name && actor.system?.dominantStar !== stars[0].name) patch["system.dominantStar"] = stars[0].name;
  if (Object.keys(patch).length) await actor.update(patch);
}

/**
 * Открывает интерактивный «Генератор звёзд и сингулярностей» с 3D WebGL2-превью.
 * @param {object} opts
 *   - actor: звёздная система (опционально)
 *   - starItem: существующий предмет-звезда для правки (опционально)
 *   - initial: начальные поля { name, starClass, starColorPreset, starCustomColor, starSize, starGroup }
 *   - onApply: колбэк (data) => void для режима выбора без прямого сохранения на актёра
 *   - onSaved: колбэк (itemOrData) => void после сохранения
 */
export function openStarGeneratorDialog(opts = {}) {
  const actor = opts.actor || opts.starItem?.parent || null;
  const existingStar = opts.starItem
    || (opts.editPrimary && actor?.items?.find(i => i.type === "celestialBody" && i.system?.bodyType === "star"))
    || null;
  const initSrc = opts.initial || existingStar?.system || {};

  const state = {
    name: String(opts.initial?.name ?? existingStar?.name ?? "").trim(),
    starClass: (initSrc.starClass && STAR_CLASSES[initSrc.starClass]) ? initSrc.starClass : "yellowDwarf",
    starColorPreset: (initSrc.starColorPreset && STAR_COLOR_PRESETS[initSrc.starColorPreset]) ? initSrc.starColorPreset : "",
    starCustomColor: normalizeStarHex(initSrc.starCustomColor || ""),
    starSize: normalizeStarSize(initSrc.starSize),
    starGroup: Math.max(0, Math.min(2, Number(initSrc.starGroup ?? 0) || 0)),
    category: SINGULARITY_STARS.has(initSrc.starClass) ? "hole" : "all"
  };

  const renderSwatchGroups = () => STAR_COLOR_PRESET_GROUPS.map(g => {
    const items = Object.values(STAR_COLOR_PRESETS).filter(p => p.group === g.key);
    const chips = items.map(p => `
      <button type="button" class="sg-swatch" data-sg-preset="${esc(p.key)}" style="--sw:${esc(p.hex)}" data-tooltip="${esc(`${p.label} (${p.hex.toUpperCase()})`)}">
        <i class="sg-sw-orb${p.prismatic ? " is-prism" : ""}"></i>
        <span>${esc(p.label)}</span>
      </button>`).join("");
    return `<div class="sg-sw-grp"><small>${esc(g.label)}</small><div class="sg-sw-grid">${chips}</div></div>`;
  }).join("");

  const sizePipsHtml = Array.from({ length: STAR_SIZE_MAX }, (_, i) => {
    const n = i + 1;
    return `<button type="button" class="sg-pip" data-sg-size="${n}" data-tooltip="Размер ${n} из ${STAR_SIZE_MAX}">${n}</button>`;
  }).join("");

  const initApp = resolveStarAppearance(state);
  const initSpecJson = JSON.stringify(resolvePlanet3DSpec({
    id: existingStar?.id || "star-gen-preview",
    name: state.name || "Звезда",
    bodyType: "star",
    starClass: state.starClass,
    starColorPreset: state.starColorPreset,
    starCustomColor: state.starCustomColor,
    starSize: state.starSize
  }, { asStar: true, previewSize: true }));

  const titleText = existingStar
    ? `Генератор звезды — ${existingStar.name}`
    : actor
      ? `Генератор звезды — ${actor.name}`
      : "Генератор звёзд и сингулярностей";

  const content = `<div class="ss-gen sg-dlg">
    <div class="sg-stage-wrap">
      <div class="sg-viewport dx-hero3d is-3d-ready" id="sg-vp" style="--sg-c:${esc(initApp.hex)}">
        <canvas class="dx-hero-canvas" id="sg-canvas" data-planet3d="${esc(initSpecJson)}"></canvas>
        <div class="sg-vp-top">
          <span class="sg-vp-badge" id="sg-vp-class">${esc(STAR_CLASSES[state.starClass])}</span>
          <span class="sg-vp-size" id="sg-vp-size">Размер ${initApp.sizeTier}/10 · ${esc(initApp.sizeLabel)}</span>
        </div>
        <div class="sg-vp-bot">
          <span class="sg-vp-hex" id="sg-vp-hex">${esc(initApp.hex.toUpperCase())}</span>
          <span class="sg-vp-drag"><i class="fa-solid fa-arrows-rotate"></i> Потяните для вращения 3D</span>
        </div>
      </div>

      <div class="sg-rollbar">
        <div class="sg-cats">
          <button type="button" class="sg-cat" data-sg-cat="all">Все (22)</button>
          <button type="button" class="sg-cat" data-sg-cat="classic">Обычные</button>
          <button type="button" class="sg-cat" data-sg-cat="exotic">Экзотика</button>
          <button type="button" class="sg-cat" data-sg-cat="hole">Дыры (Ч/Б/К)</button>
        </div>
        <div class="sg-roll-btns">
          <button type="button" class="sg-roll-btn is-pri" id="sg-roll-star" data-tooltip="Случайный класс, размер 1–10 и цвет"><i class="fa-solid fa-dice"></i>Случайная звезда</button>
          <button type="button" class="sg-roll-btn is-hole" id="sg-roll-hole" data-tooltip="Случайная Чёрная, Белая или Красная дыра со случайным размером и цветом"><i class="fa-solid fa-hurricane"></i>Случайная дыра</button>
          <button type="button" class="sg-roll-btn" id="sg-roll-style" data-tooltip="Сохранить класс, но сгенерировать новый цвет и размер 1–10"><i class="fa-solid fa-palette"></i>Цвет + размер</button>
        </div>
      </div>
    </div>

    <section class="ss-gen-sec">
      <h4><i class="fa-solid fa-sun"></i>Класс светила / сингулярности и имя</h4>
      <div class="sg-top-grid">
        <div class="ss-place-name-row">
          <label class="ss-gen-field">
            <span>Название</span>
            <input type="text" id="sg-name" value="${esc(state.name)}" placeholder="Автоматическое лорное имя…"/>
          </label>
          <button type="button" class="ss-place-reroll" id="sg-name-roll" data-tooltip="Сгенерировать лорное имя"><i class="fa-solid fa-dice"></i></button>
        </div>
        <label class="ss-gen-field">
          <span>Класс звезды / дыры</span>
          <select id="sg-class">${renderStarClassOptionsHTML(state.starClass)}</select>
        </label>
        ${actor ? `<label class="ss-gen-field">
          <span>Группа (кратность)</span>
          <select id="sg-group">
            <option value="0" ${state.starGroup === 0 ? "selected" : ""}>0 · Центр системы</option>
            <option value="1" ${state.starGroup === 1 ? "selected" : ""}>1 · Далёкий компаньон</option>
            <option value="2" ${state.starGroup >= 2 ? "selected" : ""}>2 · Тройная (край)</option>
          </select>
        </label>` : ""}
      </div>
      <div id="sg-profile" class="ss-gen-star-prof" style="display:none"></div>
    </section>

    <section class="ss-gen-sec">
      <h4><i class="fa-solid fa-up-right-and-down-left-from-center"></i>Размер звезды / дыры (шкала 1–10)</h4>
      <div class="sg-size-ctrl">
        <button type="button" class="sg-auto-btn" id="sg-size-auto" data-tooltip="Автоматический канонический размер по классу">Авто</button>
        <input type="range" id="sg-size-range" min="${STAR_SIZE_MIN}" max="${STAR_SIZE_MAX}" step="1" value="${initApp.sizeTier}"/>
        <span class="sg-size-num" id="sg-size-num">${initApp.sizeTier} / ${STAR_SIZE_MAX}</span>
      </div>
      <div class="sg-pips">${sizePipsHtml}</div>
      <div class="sg-size-info" id="sg-size-info"></div>
    </section>

    <section class="ss-gen-sec">
      <h4><i class="fa-solid fa-swatchbook"></i>Готовые шаблоны цвета и свой цвет</h4>
      <div class="sg-custom-color-bar">
        <button type="button" class="sg-default-col-btn" id="sg-color-default" data-tooltip="Вернуть стандартный цвет выбранного класса"><i class="fa-solid fa-rotate-left"></i>Цвет класса</button>
        <label class="sg-picker-wrap" data-tooltip="Выберите любой произвольный цвет светила или аккреционного диска">
          <input type="color" id="sg-color-pick" value="${esc(initApp.hex)}"/>
          <span>Свой цвет</span>
        </label>
        <input type="text" id="sg-color-hex" class="sg-hex-input" value="${esc(state.starCustomColor || initApp.hex)}" maxlength="7" placeholder="#ffd65a" spellcheck="false"/>
        <span class="sg-color-mode" id="sg-color-mode"></span>
      </div>
      <div class="sg-swatches-wrap">${renderSwatchGroups()}</div>
    </section>
  </div>`;

  const collectData = root => {
    const cleanName = String(root?.querySelector("#sg-name")?.value ?? state.name).trim();
    return {
      name: cleanName,
      starClass: state.starClass,
      starColorPreset: state.starColorPreset,
      starCustomColor: state.starCustomColor,
      starSize: state.starSize,
      starGroup: state.starGroup
    };
  };

  const applyToExisting = async data => {
    if (!existingStar) return null;
    const patch = {
      "system.starClass": data.starClass,
      "system.starColorPreset": data.starColorPreset,
      "system.starCustomColor": data.starCustomColor,
      "system.starSize": data.starSize,
      "system.starGroup": data.starGroup
    };
    if (data.name && data.name !== existingStar.name) patch.name = data.name;
    await existingStar.update(patch);
    await syncActorStarConfig(actor);
    ui.notifications?.info(`Обновлена звезда «${data.name || existingStar.name}» (${STAR_CLASSES[data.starClass]} · размер ${resolveStarAppearance(data).sizeTier}/10).`);
    opts.onSaved?.(existingStar, data);
    return existingStar;
  };

  const createNewOnActor = async data => {
    if (!actor) return null;
    const avoid = worldNames();
    for (const it of actor.items) if (it.name) avoid.add(it.name);
    const doc = buildManualCelestialBody({
      bodyType: "star",
      name: data.name,
      useNames: true,
      avoid,
      starClass: data.starClass,
      starColorPreset: data.starColorPreset,
      starCustomColor: data.starCustomColor,
      starSize: data.starSize,
      starGroup: data.starGroup
    });
    doc.img = resolveCelestialBodyIcon(doc);
    const [created] = await actor.createEmbeddedDocuments("Item", [doc], { keepId: true });
    await syncActorStarConfig(actor);
    if (created) {
      ui.notifications?.info(`Создана звезда «${created.name}» (${STAR_CLASSES[data.starClass]} · размер ${resolveStarAppearance(data).sizeTier}/10).`);
      opts.onSaved?.(created, data);
    }
    return created;
  };

  return new Promise(resolve => {
    let settled = false;
    let dlgRoot = null;
    const finish = val => {
      if (dlgRoot) { disposeDossierPlanets3D(dlgRoot); dlgRoot = null; }
      if (!settled) { settled = true; resolve(val); }
    };

    const buttons = {};
    if (typeof opts.onApply === "function") {
      buttons.apply = {
        icon: '<i class="fa-solid fa-check"></i>',
        label: opts.applyLabel || "Применить",
        callback: async html => {
          const data = collectData(html?.[0] || html);
          await opts.onApply(data);
          finish(data);
        }
      };
    } else if (existingStar) {
      buttons.save = {
        icon: '<i class="fa-solid fa-check"></i>',
        label: "Применить к звезде",
        callback: async html => finish(await applyToExisting(collectData(html?.[0] || html)))
      };
      if (actor) {
        buttons.addNew = {
          icon: '<i class="fa-solid fa-plus"></i>',
          label: "Добавить как новую",
          callback: async html => finish(await createNewOnActor(collectData(html?.[0] || html)))
        };
      }
    } else if (actor) {
      buttons.create = {
        icon: '<i class="fa-solid fa-sun"></i>',
        label: "Создать звезду",
        callback: async html => finish(await createNewOnActor(collectData(html?.[0] || html)))
      };
    }
    buttons.cancel = { label: "Закрыть", callback: () => finish(null) };

    new Dialog({
      title: titleText,
      content,
      buttons,
      default: buttons.apply ? "apply" : (buttons.save ? "save" : (buttons.create ? "create" : "cancel")),
      close: () => finish(null),
      render: html => {
        const root = html?.[0] || html;
        dlgRoot = root;
        const canvas = root.querySelector("#sg-canvas");
        const vp = root.querySelector("#sg-vp");
        const nameInp = root.querySelector("#sg-name");
        const classSel = root.querySelector("#sg-class");
        const groupSel = root.querySelector("#sg-group");
        const sizeRange = root.querySelector("#sg-size-range");
        const sizeAutoBtn = root.querySelector("#sg-size-auto");
        const sizeNum = root.querySelector("#sg-size-num");
        const sizeInfo = root.querySelector("#sg-size-info");
        const colPick = root.querySelector("#sg-color-pick");
        const colHex = root.querySelector("#sg-color-hex");
        const colDefBtn = root.querySelector("#sg-color-default");
        const colMode = root.querySelector("#sg-color-mode");
        const vpClass = root.querySelector("#sg-vp-class");
        const vpSize = root.querySelector("#sg-vp-size");
        const vpHex = root.querySelector("#sg-vp-hex");
        const profEl = root.querySelector("#sg-profile");

        const syncUI = () => {
          const app = resolveStarAppearance(state);
          if (vp) vp.style.setProperty("--sg-c", app.hex);
          if (vpClass) vpClass.textContent = STAR_CLASSES[state.starClass] || state.starClass;
          if (vpSize) vpSize.textContent = `Размер ${app.sizeTier}/10 · ${app.sizeLabel}${app.hasExplicitSize ? "" : " (авто)"}`;
          if (vpHex) vpHex.textContent = app.hex.toUpperCase();
          if (classSel && classSel.value !== state.starClass) classSel.value = state.starClass;
          if (groupSel && String(groupSel.value) !== String(state.starGroup)) groupSel.value = String(state.starGroup);
          if (sizeRange) sizeRange.value = String(app.sizeTier);
          if (sizeNum) sizeNum.textContent = `${app.sizeTier} / ${STAR_SIZE_MAX}`;
          if (sizeAutoBtn) sizeAutoBtn.classList.toggle("is-on", !app.hasExplicitSize);
          if (sizeInfo) {
            sizeInfo.textContent = `${app.sizeLabel} (${app.hasExplicitSize ? `размер ${app.sizeTier}/10` : `авто: ${app.sizeTier}/10`}) — ${app.sizeDesc}`;
          }
          root.querySelectorAll(".sg-pip").forEach(btn => {
            const n = Number(btn.dataset.sgSize);
            btn.classList.toggle("is-on", app.hasExplicitSize && n === app.sizeTier);
            btn.classList.toggle("is-auto-ref", !app.hasExplicitSize && n === app.sizeTier);
          });
          root.querySelectorAll(".sg-cat").forEach(btn => {
            btn.classList.toggle("is-on", btn.dataset.sgCat === state.category);
          });
          root.querySelectorAll(".sg-swatch").forEach(btn => {
            btn.classList.toggle("is-on", !state.starCustomColor && btn.dataset.sgPreset === state.starColorPreset);
          });
          if (colDefBtn) colDefBtn.classList.toggle("is-on", !app.hasCustomColor);
          if (colPick && colPick.value.toLowerCase() !== app.hex.toLowerCase()) colPick.value = app.hex;
          if (colHex && document.activeElement !== colHex) colHex.value = app.hex.toUpperCase();
          if (colMode) {
            colMode.textContent = state.starCustomColor
              ? "Свой цвет"
              : state.starColorPreset
                ? `Шаблон: ${app.presetLabel}`
                : "Цвет класса";
          }
          if (profEl) {
            const prof = STAR_PROFILES[state.starClass];
            if (prof) {
              profEl.style.display = "";
              profEl.style.setProperty("--orb-c", app.hex);
              profEl.textContent = "";
              const bEl = document.createElement("b");
              bEl.textContent = `${STAR_CLASSES[state.starClass]} · ${prof.tag}`;
              const pEl = document.createElement("span");
              pEl.textContent = prof.rules;
              profEl.append(bEl, pEl);
            } else {
              profEl.style.display = "none";
            }
          }
          if (canvas) {
            const spec = resolvePlanet3DSpec({
              id: existingStar?.id || "star-gen-preview",
              name: state.name || "Звезда",
              bodyType: "star",
              starClass: state.starClass,
              starColorPreset: state.starColorPreset,
              starCustomColor: state.starCustomColor,
              starSize: state.starSize
            }, { asStar: true, previewSize: true });
            canvas.dataset.planet3d = JSON.stringify(spec);
            hydrateDossierPlanets3D(root);
          }
        };

        nameInp?.addEventListener("input", () => { state.name = nameInp.value; });
        root.querySelector("#sg-name-roll")?.addEventListener("click", () => {
          const avoid = worldNames();
          if (actor) for (const it of actor.items) if (it.name) avoid.add(it.name);
          state.name = genUnique(avoid, { kind: "base" });
          if (nameInp) nameInp.value = state.name;
        });

        classSel?.addEventListener("change", () => {
          state.starClass = classSel.value || "yellowDwarf";
          syncUI();
        });
        groupSel?.addEventListener("change", () => {
          state.starGroup = Math.max(0, Math.min(2, Number(groupSel.value) || 0));
        });

        sizeRange?.addEventListener("input", () => {
          state.starSize = normalizeStarSize(sizeRange.value);
          syncUI();
        });
        sizeAutoBtn?.addEventListener("click", () => {
          state.starSize = 0;
          syncUI();
        });
        root.querySelectorAll(".sg-pip").forEach(btn => {
          btn.addEventListener("click", () => {
            state.starSize = normalizeStarSize(btn.dataset.sgSize);
            syncUI();
          });
        });

        root.querySelectorAll(".sg-cat").forEach(btn => {
          btn.addEventListener("click", () => {
            state.category = btn.dataset.sgCat || "all";
            syncUI();
          });
        });

        root.querySelector("#sg-roll-star")?.addEventListener("click", () => {
          const rolled = rollRandomStar({
            category: state.category,
            randomizeColor: Math.random() < 0.65,
            randomizeSize: true,
            wildSize: false,
            allowCustomHex: true
          });
          Object.assign(state, rolled);
          if (!existingStar && (!state.name || state._autoNamed)) {
            const avoid = worldNames();
            if (actor) for (const it of actor.items) if (it.name) avoid.add(it.name);
            state.name = genUnique(avoid, { kind: "base" });
            state._autoNamed = true;
            if (nameInp) nameInp.value = state.name;
          }
          syncUI();
        });

        root.querySelector("#sg-roll-hole")?.addEventListener("click", () => {
          state.category = "hole";
          const rolled = rollRandomStar({
            category: "hole",
            randomizeColor: Math.random() < 0.72,
            randomizeSize: true,
            wildSize: true,
            allowCustomHex: true
          });
          Object.assign(state, rolled);
          syncUI();
        });

        root.querySelector("#sg-roll-style")?.addEventListener("click", () => {
          const rolled = rollRandomStar({
            category: SINGULARITY_STARS.has(state.starClass) ? "hole" : "all",
            randomizeColor: true,
            randomizeSize: true,
            wildSize: true,
            allowCustomHex: true
          });
          state.starColorPreset = rolled.starColorPreset;
          state.starCustomColor = rolled.starCustomColor;
          state.starSize = rolled.starSize;
          syncUI();
        });

        root.querySelectorAll(".sg-swatch").forEach(btn => {
          btn.addEventListener("click", () => {
            state.starColorPreset = btn.dataset.sgPreset || "";
            state.starCustomColor = "";
            syncUI();
          });
        });

        colDefBtn?.addEventListener("click", () => {
          state.starColorPreset = "";
          state.starCustomColor = "";
          syncUI();
        });

        colPick?.addEventListener("input", () => {
          const clean = normalizeStarHex(colPick.value);
          if (clean) {
            state.starCustomColor = clean;
            state.starColorPreset = "";
            syncUI();
          }
        });

        colHex?.addEventListener("input", () => {
          const clean = normalizeStarHex(colHex.value);
          if (clean) {
            state.starCustomColor = clean;
            state.starColorPreset = "";
            syncUI();
          }
        });
        colHex?.addEventListener("blur", syncUI);

        syncUI();
      }
    }, { width: 640, classes: ["warhammer-dbc", "wh-holo", "ssx-builder-dlg", "sg-star-dlg"] }).render(true);
  });
}
