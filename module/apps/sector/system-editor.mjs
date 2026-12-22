// module/apps/sector/system-editor.mjs
// Интерактивный редактор звёздной системы (правая панель инструментов + добавление тел по ЛКМ с автонастройкой орбит).

import { BODY_TYPES, ZONES, BODY_SIZES, CLIMATE, WORLD_CLASSES, ALLEGIANCE } from "../../constants/star-system.mjs";
import {
  BINARY_INTERACTION_MODES, WARP_RIFT_TIERS, WARP_RIFT_PALETTES,
  WRECK_FACTIONS, WRECK_FACTION_ORDER, GRAVEYARD_SHAPES, GRAVEYARD_PRESETS,
  normalizeGraveyardConfig, normalizeRiftPath
} from "../../constants/star-system-extended.mjs";
import { STAR_SIZE_MIN, STAR_SIZE_MAX, STAR_COLOR_PRESETS, resolveStarAppearance } from "../../constants/star-appearance.mjs";
import { renderStarClassOptionsHTML, renderStarColorPresetOptionsHTML } from "../../sheets/star-system/star-generator-dialog.mjs";
import { esc } from "../../helpers/html.mjs";
import { D } from "./state-storage.mjs";
import { ZONE_ORDER, isStar, modelsForBodyType } from "./system-look.mjs";
import { STRUCTURE_SECTOR_MODEL_IDS, SPHERICAL_BODY_TYPES, readBodyModelFlag } from "./sector-models.mjs";
import {
  SYS_TOOLS, SYS_TOOL_BY_KEY, SYS_TOOL_HOTKEYS,
  canHostSatellite, sysToolHint, computeOrbitPlacement, parentOptionsHTML
} from "./system-editor/tools.mjs";
import { openSystemPlaceBodyDialog, deleteSystemBody, commitDrawnWarpRift } from "./system-editor/body-dialogs.mjs";
import {
  renderSystemZoneEditorHTML, updateSystemZoneField, deleteSystemZone, openSystemZoneDialog
} from "./system-editor/zones.mjs";

export {
  SYS_TOOLS,
  SYS_TOOL_BY_KEY,
  SYS_TOOL_HOTKEYS,
  canHostSatellite,
  sysToolHint,
  computeOrbitPlacement,
  openSystemPlaceBodyDialog,
  deleteSystemBody,
  commitDrawnWarpRift,
  renderSystemZoneEditorHTML,
  updateSystemZoneField,
  deleteSystemZone,
  openSystemZoneDialog
};

/** Правая студийная панель редактора звёздной системы (вверху .sx-insp в режиме правки). */
export function renderSystemEditorPanel(actor, selectedBody = null) {
  if (!actor || !game.user?.isGM) return "";
  const activeTool = SYS_TOOL_BY_KEY[D.sysTool] ? D.sysTool : "select";
  const tiles = SYS_TOOLS.map(t => `
    <a class="sx-sys-tile ${activeTool === t.key ? "active" : ""} ${t.key === "erase" ? "is-danger" : ""}"
       data-systool="${esc(t.key)}"
       data-tooltip="${esc(t.label)}">
      <i class="fa-solid ${t.icon}"></i>
      <span>${esc(t.short)}</span>
      <kbd>${esc(t.keycap)}</kbd>
    </a>`).join("");

  const modeTip = activeTool === "select"
    ? "Выберите инструмент выше и кликните ЛКМ по орбите. Клик ЛКМ по существующей планете сразу добавит ей спутник."
    : activeTool === "erase"
      ? "Режим удаления: кликните ЛКМ по любому телу, поясу, станции или последней звезде (сделает систему бесзвёздной)."
      : activeTool === "moon"
        ? "Кликните ЛКМ по планете или газовому гиганту — откроется окно спутника с авто-привязкой к этой планете."
        : activeTool === "star"
          ? "Кликните ЛКМ ближе к центру (тесная / сливающаяся двойная) или дальше от орбит (далёкий компаньон)."
          : activeTool === "warpRift"
            ? (D.riftRedrawId
              ? "Перерисовка выбранного Варп-разлома: зажмите ЛКМ и проведите новую линию прорехи на карте · [ / ] — ширина · Esc — отмена."
              : "Зажмите ЛКМ и ведите по карте, чтобы нарисовать объёмную 3D-прореху Варпа (клавиши [ / ] меняют ширину). Короткий клик ЛКМ — локальный разлом.")
            : activeTool === "shipGraveyard"
              ? "Кликните ЛКМ в нужную область — откроется генератор массового Поля битвы с долями фракций и 3D-остовами."
              : activeTool === "planetoid"
                ? "Кликните ЛКМ на нужную орбиту — создаст мелкий карликовый планетоид."
                : activeTool === "sysZone"
                  ? "Кликните ЛКМ в пустоту — откроется настройка радиационной зоны, туманности, пылевого облака или варп-марева."
                  : "Кликните ЛКМ на нужную орбиту — зона и слот настроятся сами. Клик прямо по планете привяжет объект как её спутник.";

  let selHtml = "";
  if (selectedBody) {
    const s = selectedBody.system || {};
    const starMode = isStar(selectedBody);
    const planetish = s.bodyType === "planet" || s.bodyType === "planetoid" || s.bodyType === "moon";
    const isWarpRift = s.bodyType === "warpRift";
    const isGraveyard = s.bodyType === "shipGraveyard";
    const canMoon = canHostSatellite(selectedBody);
    const modelList = modelsForBodyType(s.bodyType);
    const curVar = s.modelVariant !== undefined && s.modelVariant !== null ? String(s.modelVariant) : "";
    const curSectorModel = readBodyModelFlag(selectedBody);
    const centralStarsCount = actor.items.filter(i => i.type === "celestialBody" && isStar(i) && (Number(i.system?.starGroup) || 0) === 0).length;
    const showBinaryInteraction = starMode && (Number(s.starGroup) || 0) === 0 && centralStarsCount >= 2;
    const binMode = actor.system?.binaryInteraction || "none";
    selHtml = `
      <div class="sx-sys-ed-sel" data-edit-body="${esc(selectedBody.id)}">
        <div class="sx-sys-ed-sel-hd">
          <span><i class="fa-solid fa-sliders"></i>${esc(BODY_TYPES[s.bodyType]?.label || "Объект")}</span>
          <div class="sx-sys-ed-sel-acts">
            ${canMoon ? `<a data-act="sys-add-moon" data-host="${esc(selectedBody.id)}" data-tooltip="Добавить спутник к «${esc(selectedBody.name)}»"><i class="fa-solid fa-moon"></i>+ Спутник</a>` : ""}
            <a data-act="body-sheet" data-tooltip="Открыть полный лист небесного тела"><i class="fa-solid fa-book-open"></i></a>
            <a class="is-bad" data-act="sys-body-del" data-id="${esc(selectedBody.id)}" data-tooltip="Удалить этот объект из системы"><i class="fa-solid fa-trash"></i></a>
          </div>
        </div>
        <label class="sx-fld"><span>Название</span><input type="text" data-body-f="name" value="${esc(selectedBody.name)}"/></label>
        ${starMode ? (() => {
          const stApp = resolveStarAppearance({
            starClass: s.starClass || "yellowDwarf",
            starColorPreset: s.starColorPreset,
            starCustomColor: s.starCustomColor,
            starSize: s.starSize
          });
          const swHtml = Object.values(STAR_COLOR_PRESETS).map(p => {
            const on = !s.starCustomColor && s.starColorPreset === p.key;
            return `<a class="sx-star-sw${on ? " on" : ""}" data-act="sys-star-preset-pick" data-preset="${esc(p.key)}" style="--sw:${esc(p.hex)}" data-tooltip="${esc(p.label)} (${esc(p.hex.toUpperCase())})"></a>`;
          }).join("");
          return `
          <div class="sx-sys-ed-row2">
            <label class="sx-fld"><span>Класс звезды / дыры</span>
              <select data-body-f="starClass">${renderStarClassOptionsHTML(s.starClass || "yellowDwarf")}</select>
            </label>
            <label class="sx-fld"><span>Группа (0 — центр)</span>
              <input type="number" data-body-f="starGroup" min="0" max="2" step="1" value="${Number(s.starGroup) || 0}"/>
            </label>
          </div>
          <label class="sx-fld">
            <span>Размер светила / дыры: <b data-star-size-readout>${stApp.sizeTier}/10 · ${esc(stApp.sizeLabel)}${stApp.hasExplicitSize ? "" : " (авто)"}</b></span>
            <div class="sx-star-rng-row">
              <input type="range" data-body-f="starSize" min="${STAR_SIZE_MIN}" max="${STAR_SIZE_MAX}" step="1" value="${stApp.sizeTier}"/>
              <a class="${stApp.hasExplicitSize ? "" : "on"}" data-act="sys-star-size-auto" data-tooltip="Вернуть автоматический размер по классу">Авто</a>
            </div>
          </label>
          <div class="sx-sys-ed-row2">
            <label class="sx-fld"><span>Цветовой шаблон</span>
              <select data-body-f="starColorPreset">${renderStarColorPresetOptionsHTML(s.starColorPreset || "")}</select>
            </label>
            <label class="sx-fld"><span>Свой цвет</span>
              <div class="sx-zcol-row">
                <input type="color" data-body-f="starCustomColor" value="${esc(stApp.hex)}"/>
                ${s.starCustomColor ? `<a data-act="sys-star-color-clear" data-tooltip="Сбросить свой цвет"><i class="fa-solid fa-rotate-left"></i></a>` : ""}
              </div>
            </label>
          </div>
          <div class="sx-star-sw-row">${swHtml}</div>
          ${showBinaryInteraction ? `
          <label class="sx-fld" style="margin-top:4px"><span>Взаимодействие тесной пары</span>
            <select data-sys-actor-f="binaryInteraction">
              ${Object.entries(BINARY_INTERACTION_MODES).map(([k, v]) => `<option value="${esc(k)}" ${k === binMode ? "selected" : ""}>${esc(v)}</option>`).join("")}
            </select>
          </label>` : ""}
          <div class="sx-btns" style="margin-top:6px">
            <button type="button" data-act="sys-star-gen" data-body="${esc(selectedBody.id)}" data-tooltip="Открыть 3D-генератор звёзд и сингулярностей с живым предпросмотром"><i class="fa-solid fa-sun"></i>3D Генератор звезды</button>
          </div>`;
        })() : `
          <div class="sx-sys-ed-row2">
            <label class="sx-fld"><span>Зона орбиты</span>
              <select data-body-f="zone">${ZONE_ORDER.map(z => `<option value="${esc(z)}" ${z === (s.zone || "primaryBiosphere") ? "selected" : ""}>${esc(ZONES[z])}</option>`).join("")}</select>
            </label>
            <label class="sx-fld"><span>Орбита вокруг</span>
              <select data-body-f="parentId">${parentOptionsHTML(actor, s.parentId || "", selectedBody.id)}</select>
            </label>
          </div>
          ${(planetish || s.bodyType === "gasGiant") && game.user?.isGM && !D.asPlayer ? `
            <div class="sx-btns"><button type="button" data-act="sys-planet-art" data-body="${esc(selectedBody.id)}"><i class="fa-solid fa-layer-group"></i>Конструктор планеты</button></div>` : ""}
          ${planetish ? `
          <div class="sx-sys-ed-row2">
            <label class="sx-fld"><span>Класс мира</span>
              <select data-body-f="worldClass"><option value="">— Нет —</option>${Object.entries(WORLD_CLASSES).map(([k, v]) => `<option value="${esc(k)}" ${k === s.worldClass ? "selected" : ""}>${esc(v)}</option>`).join("")}</select>
            </label>
            <label class="sx-fld"><span>Климат</span>
              <select data-body-f="climate"><option value="">— Авто —</option>${Object.entries(CLIMATE).map(([k, v]) => `<option value="${esc(k)}" ${k === s.climate ? "selected" : ""}>${esc(v)}</option>`).join("")}</select>
            </label>
          </div>
          <label class="sx-fld"><span>Размер тела</span>
            <select data-body-f="bodySize"><option value="">— Авто —</option>${Object.entries(BODY_SIZES).map(([k, v]) => `<option value="${esc(k)}" ${k === s.bodySize ? "selected" : ""}>${esc(v)}</option>`).join("")}</select>
          </label>` : ""}
          ${isWarpRift ? (() => {
            const rPath = normalizeRiftPath(s.riftPath);
            const rW = Math.max(22, Math.min(160, Math.round(Number(s.riftWidth) || 56)));
            const rPal = String(s.riftPalette || "cicatrix");
            const isRedrawing = D.sysTool === "warpRift" && D.riftRedrawId === selectedBody.id;
            return `<div class="sx-gy-panel">
              <div class="sx-sys-ed-row2">
                <label class="sx-fld"><span>Сила разлома</span>
                  <select data-body-f="riftTier">${Object.values(WARP_RIFT_TIERS).map(t => `<option value="${t.tier}" ${Number(s.riftTier || 2) === t.tier ? "selected" : ""}>Ур. ${t.tier} — ${esc(t.label)}</option>`).join("")}</select>
                </label>
                <label class="sx-fld"><span>Палитра Варпа</span>
                  <select data-body-f="riftPalette">${Object.values(WARP_RIFT_PALETTES).map(p => `<option value="${esc(p.key)}" ${p.key === rPal ? "selected" : ""}>${esc(p.label)}</option>`).join("")}</select>
                </label>
              </div>
              <label class="sx-fld"><span>Ширина прорехи: <b data-rift-width-readout>${rW}</b></span>
                <input type="range" data-body-f="riftWidth" min="22" max="160" step="4" value="${rW}"/>
              </label>
              <div class="sx-btns" style="margin-top:4px">
                <button type="button" class="${isRedrawing ? "pri" : ""}" data-act="sys-rift-redraw" data-id="${esc(selectedBody.id)}" data-tooltip="Зажмите ЛКМ на карте и проведите новую линию этого разлома"><i class="fa-solid fa-paintbrush"></i>${rPath.length >= 2 ? "Перерисовать кистью" : "Нарисовать прореху"}</button>
                ${rPath.length >= 2 ? `<button type="button" data-act="sys-rift-reset" data-id="${esc(selectedBody.id)}" data-tooltip="Сбросить нарисованный путь и вернуть компактный локальный разлом"><i class="fa-solid fa-compress"></i>В локальный</button>` : ""}
              </div>
            </div>`;
          })() : ""}
          ${isGraveyard ? (() => {
            const gCfg = normalizeGraveyardConfig(s.graveyard, 1001);
            return `<div class="sx-gy-panel">
              <div class="sx-sys-ed-row2">
                <label class="sx-fld"><span>Пресет</span>
                  <select data-gy-preset><option value="">— Применить… —</option>${Object.entries(GRAVEYARD_PRESETS).map(([pk, pv]) => `<option value="${esc(pk)}">${esc(pv.label)}</option>`).join("")}</select>
                </label>
                <label class="sx-fld"><span>Форма россыпи</span>
                  <select data-gy-f="shape">${Object.entries(GRAVEYARD_SHAPES).map(([sk, sv]) => `<option value="${esc(sk)}" ${sk === gCfg.shape ? "selected" : ""}>${esc(sv)}</option>`).join("")}</select>
                </label>
              </div>
              <div class="sx-sys-ed-row2">
                <label class="sx-fld"><span>Остовов: <b data-gy-readout="count">${gCfg.count}</b></span>
                  <input type="range" data-gy-f="count" min="3" max="80" step="1" value="${gCfg.count}"/>
                </label>
                <label class="sx-fld"><span>Радиус: <b data-gy-readout="spread">${gCfg.spread}</b></span>
                  <input type="range" data-gy-f="spread" min="24" max="240" step="4" value="${gCfg.spread}"/>
                </label>
              </div>
              <div class="sx-gy-bar" data-gy-bar aria-label="Доли фракций">
                ${WRECK_FACTION_ORDER.map(fk => `<i data-gy-seg="${esc(fk)}" style="--c:${esc(WRECK_FACTIONS[fk].color)};flex:${gCfg.pcts[fk] || 0}" data-tooltip="${esc(WRECK_FACTIONS[fk].label)}: ${gCfg.pcts[fk] || 0}%"></i>`).join("")}
              </div>
              <div class="sx-gy-mix-list">
                ${WRECK_FACTION_ORDER.map(fk => {
                  const fm = WRECK_FACTIONS[fk];
                  return `<div class="sx-gy-mrow">
                    <span class="sx-gy-mlbl"><i style="background:${esc(fm.color)}"></i>${esc(fm.short)}</span>
                    <input type="range" data-gy-mix="${esc(fk)}" min="0" max="100" step="5" value="${gCfg.mix[fk] || 0}" style="--fc:${esc(fm.color)}"/>
                    <b data-gy-pct="${esc(fk)}">${gCfg.pcts[fk]}%</b>
                  </div>`;
                }).join("")}
              </div>
              <div class="sx-edit-checks">
                <label class="sx-check"><input type="checkbox" data-gy-f="includeHulks" ${gCfg.includeHulks ? "checked" : ""}/><span>Скиталец в центре</span></label>
              </div>
              <div class="sx-btns" style="margin-top:4px">
                <button type="button" data-act="sys-graveyard-reseed" data-tooltip="Сгенерировать новую случайную раскладку остовов"><i class="fa-solid fa-dice"></i>Перемешать сид (#${gCfg.seed})</button>
              </div>
            </div>`;
          })() : ""}
          <label class="sx-fld"><span>Принадлежность</span>
            <select data-body-f="allegiance"><option value="">— Не заселён —</option>${Object.entries(ALLEGIANCE).map(([k, v]) => `<option value="${esc(k)}" ${k === s.allegiance ? "selected" : ""}>${esc(v)}</option>`).join("")}</select>
          </label>
          ${modelList ? `
          <label class="sx-fld"><span>3D-модель объекта</span>
            <select data-body-f="modelVariant">
              <option value="" ${curVar === "" ? "selected" : ""}>— Авто (уникальная) —</option>
              ${modelList.map(m => `<option value="${m.id}" ${curVar === String(m.id) ? "selected" : ""}>${esc(m.label)}</option>`).join("")}
            </select>
          </label>` : ""}
          ${!SPHERICAL_BODY_TYPES.has(s.bodyType) && !isWarpRift && !isGraveyard ? `
          <label class="sx-fld"><span>3D-модель сооружения</span>
            <select data-body-f="sectorModel">
              <option value="" ${curSectorModel === "" ? "selected" : ""}>— Авто / стандартная —</option>
              <option value="none" ${curSectorModel === "none" ? "selected" : ""}>Без подмены (процедурная)</option>
              ${Object.entries(STRUCTURE_SECTOR_MODEL_IDS).map(([mk, mv]) => `<option value="${esc(mk)}" ${curSectorModel === mk ? "selected" : ""}>${esc(mv.label)}</option>`).join("")}
            </select>
          </label>` : ""}
          <div class="sx-edit-checks">
            ${planetish ? `<label class="sx-check"><input type="checkbox" data-body-f="shattered" ${s.worldClass === "shattered" ? "checked disabled" : s.shattered ? "checked" : ""}/><span>Расколотый мир${s.worldClass === "shattered" ? " (задан классом)" : ""}</span></label>` : ""}
            <label class="sx-check"><input type="checkbox" data-body-f="scouted" ${s.scouted ? "checked" : ""}/><span>Разведано игрокам</span></label>
            <label class="sx-check"><input type="checkbox" data-body-f="signal" ${s.signal ? "checked" : ""}/><span>Скрыть сигналом</span></label>
          </div>`}
      </div>`;
  }

  return `<section class="sx-sys-ed">
    <div class="sx-sys-ed-hd">
      <div class="sx-sys-ed-title">
        <i class="fa-solid fa-compass-drafting"></i>
        <span>Редактор системы</span>
      </div>
      <a class="sx-sys-ed-gen" data-act="sys-open-generator" data-tooltip="Открыть Астрокартографический конструктор (перегенерация или настройка всей системы)">
        <i class="fa-solid fa-wand-magic-sparkles"></i>Конструктор
      </a>
    </div>
    <div class="sx-sys-ed-grid">${tiles}</div>
    <div class="sx-sys-ed-tip"><i class="fa-solid fa-circle-info"></i><span>${esc(modeTip)}</span></div>
    ${activeTool === "warpRift" ? `<div class="sx-gy-panel" style="margin:6px 0 2px">
      <label class="sx-fld"><span>Ширина кисти прорехи: <b data-sys-rift-brush-out>${D.riftBrushWidth || 56}</b> <small>([ / ])</small></span>
        <input type="range" data-act="sys-rift-brush-w" min="22" max="160" step="4" value="${D.riftBrushWidth || 56}"/>
      </label>
    </div>` : ""}
    ${selHtml}
  </section>`;
}

/** Общий обработчик клика ЛКМ на холсте 3D/2D системы в режиме редактора. */
export async function handleSystemCanvasClick(actor, lay, { hitBody = null, hitZone = null, worldX = 0, worldZ = 0 } = {}) {
  if (!actor || !game.user?.isGM) return false;
  const tool = SYS_TOOL_BY_KEY[D.sysTool] ? D.sysTool : "select";
  if (tool === "select") return false;
  if (tool === "erase") {
    if (hitBody) await deleteSystemBody(actor, hitBody.id);
    else if (hitZone) await deleteSystemZone(actor, hitZone.id);
    return true;
  }
  if (tool === "sysZone") {
    await openSystemZoneDialog(actor, { worldX, worldZ });
    return true;
  }
  const placement = computeOrbitPlacement(lay, worldX, worldZ, hitBody, tool);
  await openSystemPlaceBodyDialog(actor, placement);
  return true;
}
