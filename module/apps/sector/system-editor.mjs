// module/apps/sector/system-editor.mjs
// Интерактивный редактор звёздной системы (правая панель инструментов + добавление тел по ЛКМ с автонастройкой орбит).

import { BODY_TYPES, ZONES, CLIMATE, WORLD_CLASSES, ALLEGIANCE } from "../../constants/star-system.mjs";
import { STAR_SIZE_MIN, STAR_SIZE_MAX, STAR_COLOR_PRESETS, resolveStarAppearance } from "../../constants/star-appearance.mjs";
import { renderStarClassOptionsHTML, renderStarColorPresetOptionsHTML } from "../../sheets/star-system/star-generator-dialog.mjs";
import { esc } from "../../helpers/html.mjs";
import { D } from "./state-storage.mjs";
import { ZONE_ORDER, isStar, modelsForBodyType } from "./system-look.mjs";
import { STRUCTURE_SECTOR_MODEL_IDS, SPHERICAL_BODY_TYPES, readExplicitSectorModelFlag } from "./sector-models.mjs";
import {
  SYS_TOOLS, SYS_TOOL_BY_KEY, SYS_TOOL_HOTKEYS,
  canHostSatellite, sysToolHint, computeOrbitPlacement, parentOptionsHTML
} from "./system-editor/tools.mjs";
import { openSystemPlaceBodyDialog, deleteSystemBody } from "./system-editor/body-dialogs.mjs";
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
      ? "Режим удаления: кликните ЛКМ по любому телу, поясу или станции на схеме системы."
      : activeTool === "moon"
        ? "Кликните ЛКМ по планете или газовому гиганту — откроется окно спутника с авто-привязкой к этой планете."
        : activeTool === "star"
          ? "Кликните ЛКМ ближе к центру (тесная двойная) или дальше от орбит (далёкий компаньон)."
          : activeTool === "sysZone"
            ? "Кликните ЛКМ в пустоту — откроется настройка радиационной зоны, туманности, пылевого облака или варп-марева."
            : "Кликните ЛКМ на нужную орбиту — зона и слот настроятся сами. Клик прямо по планете привяжет объект как её спутник.";

  let selHtml = "";
  if (selectedBody) {
    const s = selectedBody.system || {};
    const starMode = isStar(selectedBody);
    const planetish = s.bodyType === "planet" || s.bodyType === "moon";
    const canMoon = canHostSatellite(selectedBody);
    const modelList = modelsForBodyType(s.bodyType);
    const curVar = s.modelVariant !== undefined && s.modelVariant !== null ? String(s.modelVariant) : "";
    const curSectorModel = readExplicitSectorModelFlag(selectedBody, { unwrapActor: false });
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
          ${planetish ? `
          <div class="sx-sys-ed-row2">
            <label class="sx-fld"><span>Класс мира</span>
              <select data-body-f="worldClass"><option value="">— Нет —</option>${Object.entries(WORLD_CLASSES).map(([k, v]) => `<option value="${esc(k)}" ${k === s.worldClass ? "selected" : ""}>${esc(v)}</option>`).join("")}</select>
            </label>
            <label class="sx-fld"><span>Климат</span>
              <select data-body-f="climate"><option value="">— Авто —</option>${Object.entries(CLIMATE).map(([k, v]) => `<option value="${esc(k)}" ${k === s.climate ? "selected" : ""}>${esc(v)}</option>`).join("")}</select>
            </label>
          </div>` : ""}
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
          ${!SPHERICAL_BODY_TYPES.has(s.bodyType) ? `
          <label class="sx-fld"><span>3D-модель сооружения</span>
            <select data-body-f="sectorModel">
              <option value="" ${curSectorModel === "" ? "selected" : ""}>— Авто / стандартная —</option>
              <option value="none" ${curSectorModel === "none" ? "selected" : ""}>Без подмены (процедурная)</option>
              ${Object.entries(STRUCTURE_SECTOR_MODEL_IDS).map(([mk, mv]) => `<option value="${esc(mk)}" ${curSectorModel === mk ? "selected" : ""}>${esc(mv.label)}</option>`).join("")}
            </select>
          </label>` : ""}
          <div class="sx-edit-checks">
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
