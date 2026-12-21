// module/apps/sector/system-editor/body-dialogs.mjs
// Диалоги создания и удаления небесных тел внутри редактора звёздной системы.

import {
  BODY_TYPES, ZONES, STAR_CONFIGS, BODY_SIZES, CLIMATE,
  WORLD_CLASSES, WORLD_ENVIRONMENTS, ALLEGIANCE, XENOS_SPECIES,
  buildManualCelestialBody
} from "../../../constants/star-system.mjs";
import {
  WARP_RIFT_TIERS, WARP_RIFT_PALETTES, resampleRiftPath,
  WRECK_FACTIONS, WRECK_FACTION_ORDER,
  GRAVEYARD_SHAPES, GRAVEYARD_PRESETS,
  defaultGraveyardConfig, normalizeGraveyardConfig
} from "../../../constants/star-system-extended.mjs";
import {
  STAR_SIZE_MIN, STAR_SIZE_MAX,
  normalizeStarHex, normalizeStarSize, resolveStarAppearance, rollRandomStar
} from "../../../constants/star-appearance.mjs";
import {
  renderStarClassOptionsHTML, renderStarColorPresetOptionsHTML
} from "../../../sheets/star-system/star-generator-dialog.mjs";
import { genUnique, toRoman } from "../../../constants/name-gen.mjs";
import { worldNames } from "../../../constants/star-view.mjs";
import { WhDialog } from "../../../helpers/dialog.mjs";
import { esc } from "../../../helpers/html.mjs";
import { resolveCelestialBodyIcon } from "../../../helpers/hud-icons.mjs";
import { D, CB } from "../state-storage.mjs";
import { CX, CY, ZONE_ORDER, isStar, modelsForBodyType } from "../system-look.mjs";
import { SYS_TOOL_BY_KEY, canHostSatellite, computeOrbitPlacement, parentOptionsHTML } from "./tools.mjs";

function suggestBodyName(actor, bodyType, hostBody = null) {
  const avoid = worldNames();
  for (const it of (actor?.items || [])) if (it.name) avoid.add(it.name);
  if (bodyType === "moon" && hostBody) {
    const existingMoons = (actor?.items || []).filter(i => i.type === "celestialBody" && i.system?.parentId === hostBody.id).length;
    const suffix = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII"][existingMoons] || toRoman(existingMoons + 1);
    const candidate = `${hostBody.name}-${suffix}`;
    if (!avoid.has(candidate)) return candidate;
    return genUnique(avoid, { kind: "planet", number: true });
  }
  if (bodyType === "shipGraveyard") {
    const base = genUnique(avoid, { kind: "anomaly" });
    return `Поле битвы «${base}»`;
  }
  if (bodyType === "warpRift") {
    const base = genUnique(avoid, { kind: "anomaly" });
    return `Разлом «${base}»`;
  }
  const kind = bodyType === "star" ? "base"
    : bodyType === "anomaly" ? "anomaly"
    : (bodyType === "planet" || bodyType === "planetoid" || bodyType === "gasGiant" || bodyType === "moon") ? "planet"
    : (bodyType === "station" || bodyType === "derelict") ? "station"
    : ["asteroidBelt", "asteroidField", "asteroidCluster", "dustCloud", "radiationField", "gravityRiptide", "warpGate"].includes(bodyType) ? "asteroid" : "system";
  return genUnique(avoid, { kind, number: bodyType === "moon" });
}

async function syncStarConfigAfterStarChange(actor) {
  const stars = actor.items.filter(i => i.type === "celestialBody" && isStar(i));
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
  if (stars.length > 0 && stars[0]?.name && actor.system?.dominantStar !== stars[0].name) {
    patch["system.dominantStar"] = stars[0].name;
  }
  if (actor.system?.starConfig !== cfg) patch["system.starConfig"] = cfg;
  if (Object.keys(patch).length) await actor.update(patch);
}

/** Диалог добавления небесного тела по ЛКМ в редакторе системы с автонастройкой орбиты и физики. */
export async function openSystemPlaceBodyDialog(actor, placement) {
  if (!actor || !game.user?.isGM) return null;
  const pl = placement || {};
  const initType = BODY_TYPES[pl.bodyType] ? pl.bodyType : "planet";
  const initZone = ZONES[pl.zone] ? pl.zone : "primaryBiosphere";
  const initParent = pl.parentId || "";
  const initHost = pl.hostBody || (initParent ? actor.items.get(initParent) : null);
  const initName = suggestBodyName(actor, initType, pl.asSatellite ? initHost : null);
  const initScouted = !["anomaly", "derelict"].includes(initType);
  const initRings = initType === "gasGiant";

  const ctxLine = pl.asSatellite && initHost
    ? `Спутник / орбита тела «${initHost.name}» · ${ZONES[initZone]}`
    : initType === "star"
      ? (pl.starGroup > 0 ? `Далёкая звезда-компаньон (группа #${pl.starGroup + 1})` : "Центральное светило (тесная пара)")
      : `Орбита: ${ZONES[initZone]} · авто-слот (${pl.orbitAngle ?? 0}°)`;

  const bodyTypeOpts = Object.entries(BODY_TYPES)
    .map(([k, v]) => `<option value="${esc(k)}" ${k === initType ? "selected" : ""}>${v.icon} ${esc(v.label)}</option>`).join("");
  const zoneOpts = ZONE_ORDER
    .map(z => `<option value="${esc(z)}" ${z === initZone ? "selected" : ""}>${esc(ZONES[z])}</option>`).join("");
  const starClassOpts = renderStarClassOptionsHTML("yellowDwarf");
  const starPresetOpts = renderStarColorPresetOptionsHTML("");
  const wcOpts = `<option value="">— Авто / без класса —</option>` + Object.entries(WORLD_CLASSES)
    .map(([k, v]) => `<option value="${esc(k)}">${esc(v)}</option>`).join("");
  const envOpts = `<option value="">— Авто по климату —</option>` + Object.entries(WORLD_ENVIRONMENTS)
    .map(([k, v]) => `<option value="${esc(k)}">${esc(v)}</option>`).join("");
  const climOpts = `<option value="">— Авто по зоне —</option>` + Object.entries(CLIMATE)
    .map(([k, v]) => `<option value="${esc(k)}">${esc(v)}</option>`).join("");
  const sizeOpts = `<option value="">— Авто —</option>` + Object.entries(BODY_SIZES)
    .map(([k, v]) => `<option value="${esc(k)}" ${initType === "planetoid" && k === "planetoid" ? "selected" : ""}>${esc(v)}</option>`).join("");
  const allegOpts = `<option value="">— Не заселён / нейтрально —</option>` + Object.entries(ALLEGIANCE)
    .map(([k, v]) => `<option value="${esc(k)}">${esc(v)}</option>`).join("");
  const xenosOpts = Object.entries(XENOS_SPECIES)
    .map(([k, v]) => `<option value="${esc(k)}">${esc(v)}</option>`).join("");
  const riftTierOpts = Object.values(WARP_RIFT_TIERS)
    .map(t => `<option value="${t.tier}" ${t.tier === 2 ? "selected" : ""}>Ур. ${t.tier} — ${esc(t.label)}</option>`).join("");
  const riftPalOpts = Object.values(WARP_RIFT_PALETTES)
    .map(p => `<option value="${esc(p.key)}" ${p.key === "cicatrix" ? "selected" : ""}>${esc(p.label)}</option>`).join("");
  const gyInit = normalizeGraveyardConfig(defaultGraveyardConfig(Math.floor(1000 + Math.random() * 8999)));
  const gyPresetOpts = `<option value="">— Свой состав —</option>` + Object.entries(GRAVEYARD_PRESETS)
    .map(([k, p]) => `<option value="${esc(k)}">${esc(p.label)}</option>`).join("");
  const gyShapeOpts = Object.entries(GRAVEYARD_SHAPES)
    .map(([k, v]) => `<option value="${esc(k)}" ${k === gyInit.shape ? "selected" : ""}>${esc(v)}</option>`).join("");
  const gyFacRows = WRECK_FACTION_ORDER.map(fk => {
    const f = WRECK_FACTIONS[fk];
    const val = gyInit.mix[fk] || 0;
    const pct = gyInit.pcts[fk] || 0;
    return `<div class="ss-gy-frow">
      <span class="ss-gy-flbl"><i style="background:${esc(f.color)}"></i>${esc(f.label)}</span>
      <input type="range" data-sp-gy-fac="${esc(fk)}" min="0" max="100" step="5" value="${val}"/>
      <b data-sp-gy-pct="${esc(fk)}">${pct}%</b>
    </div>`;
  }).join("");

  const content = `
    <div class="ss-gen ss-place">
      <div class="ss-gen-banner">
        <div class="ss-gen-orb ${initType === "star" ? "" : "is-body"}"><i class="fa-solid ${SYS_TOOL_BY_KEY[pl.tool]?.icon || "fa-earth-europe"}"></i></div>
        <div class="ss-gen-head">
          <div class="ss-gen-title">НОВЫЙ ОБЪЕКТ В СИСТЕМЕ «${esc(actor.name)}»</div>
          <div class="ss-gen-sub" id="sp-ctx-line">${esc(ctxLine)}</div>
        </div>
      </div>

      <div class="ss-gen-sec">
        <div class="ss-gen-sec-h"><span><i class="fa-solid fa-tag"></i> ОСНОВНОЕ И ОРБИТА</span><small>автонастройка по точке клика</small></div>
        <div class="ss-place-name-row">
          <label class="ss-gen-fld">
            <span>Название объекта</span>
            <input type="text" id="sp-name" value="${esc(initName)}" placeholder="Название небесного тела…"/>
          </label>
          <button type="button" class="ss-place-reroll" id="sp-reroll" data-tooltip="Подобрать другое лорное имя"><i class="fa-solid fa-dice"></i></button>
        </div>
        <div class="ss-gen-grid3 ss-place-g2">
          <label class="ss-gen-fld">
            <span>Тип объекта</span>
            <select id="sp-type">${bodyTypeOpts}</select>
          </label>
          <label class="ss-gen-fld" data-sp-nonstar>
            <span>Орбитальная зона</span>
            <select id="sp-zone">${zoneOpts}</select>
          </label>
        </div>
        <div class="ss-gen-grid3 ss-place-g2" data-sp-nonstar>
          <label class="ss-gen-fld">
            <span>Обращается вокруг</span>
            <select id="sp-parent">${parentOptionsHTML(actor, initParent)}</select>
          </label>
          <label class="ss-gen-fld" data-sp-planetish>
            <span>Размер тела</span>
            <select id="sp-size">${sizeOpts}</select>
          </label>
        </div>
        <div class="ss-gen-grid3 ss-place-g2" data-sp-star>
          <label class="ss-gen-fld">
            <span>Класс звезды / дыры</span>
            <select id="sp-star-class">${starClassOpts}</select>
          </label>
          <label class="ss-gen-fld">
            <span>Положение светила</span>
            <select id="sp-star-group">
              <option value="0" ${(pl.starGroup || 0) === 0 ? "selected" : ""}>В центре (тесная двойная)</option>
              <option value="1" ${pl.starGroup === 1 ? "selected" : ""}>Далёкий компаньон (группа 2)</option>
              <option value="2" ${(pl.starGroup || 0) >= 2 ? "selected" : ""}>Тройная — дальний край (группа 3)</option>
            </select>
          </label>
        </div>
        <div class="ss-gen-grid3 ss-place-g2" data-sp-star>
          <label class="ss-gen-fld">
            <span>Размер (1–10): <b id="sp-star-size-val">Авто (5/10)</b></span>
            <input type="range" id="sp-star-size" min="${STAR_SIZE_MIN}" max="${STAR_SIZE_MAX}" step="1" value="5"/>
          </label>
          <label class="ss-gen-check" style="align-self:end;padding-bottom:4px">
            <input type="checkbox" id="sp-star-size-auto" checked/>
            <span>Авто-размер по классу</span>
          </label>
        </div>
        <div class="ss-gen-grid3 ss-place-g2" data-sp-star>
          <label class="ss-gen-fld">
            <span>Цветовой шаблон</span>
            <select id="sp-star-preset">${starPresetOpts}</select>
          </label>
          <label class="ss-gen-fld">
            <span>Свой цвет</span>
            <div class="sx-zcol-row">
              <input type="checkbox" id="sp-star-usecol" data-tooltip="Задать произвольный цвет"/>
              <input type="color" id="sp-star-col" value="#ffd65a" disabled/>
              <button type="button" class="ss-place-reroll" id="sp-star-roll-star" data-tooltip="Случайная звезда (цвет + размер)"><i class="fa-solid fa-sun"></i></button>
              <button type="button" class="ss-place-reroll" id="sp-star-roll-hole" data-tooltip="Случайная Чёрная / Белая / Красная дыра"><i class="fa-solid fa-circle-dot"></i></button>
            </div>
          </label>
        </div>
      </div>

      <div class="ss-gen-sec" data-sp-nonstar>
        <div class="ss-gen-sec-h"><span><i class="fa-solid fa-earth-europe"></i> СВОЙСТВА, ПРИНАДЛЕЖНОСТЬ И ФИЗИКА</span></div>
        <label class="ss-gen-check ss-place-auto">
          <input type="checkbox" id="sp-autogen" checked/>
          <span>Автоматически настроить физику, гравитацию, атмосферу, экосистему и ресурсы под орбиту</span>
        </label>
        <div class="ss-gen-grid3" data-sp-rocky>
          <label class="ss-gen-fld"><span>Класс мира</span><select id="sp-wc">${wcOpts}</select></label>
          <label class="ss-gen-fld"><span>Среда / биом</span><select id="sp-env">${envOpts}</select></label>
          <label class="ss-gen-fld"><span>Климат</span><select id="sp-climate">${climOpts}</select></label>
        </div>
        <div class="ss-gen-grid3 ss-place-g2">
          <label class="ss-gen-fld"><span>Принадлежность / фракция</span><select id="sp-alleg">${allegOpts}</select></label>
          <label class="ss-gen-fld" id="sp-xenos-wrap"><span>Вид ксеносов</span><select id="sp-xenos">${xenosOpts}</select></label>
        </div>
        <label class="ss-gen-fld" id="sp-model-wrap" style="display:none">
          <span>3D-модель объекта</span>
          <select id="sp-model"><option value="">— Авто (уникальная) —</option></select>
        </label>
        <div class="ss-gen-sec" data-sp-rift style="display:none">
          <div class="ss-gen-sec-h"><span><i class="fa-solid fa-hurricane"></i> ПАРАМЕТРЫ ВАРП-РАЗЛОМА</span><small>можно рисовать кистью на карте</small></div>
          <div class="ss-gen-grid3 ss-place-g2">
            <label class="ss-gen-fld">
              <span>Сила и масштаб прорехи</span>
              <select id="sp-rift-tier">${riftTierOpts}</select>
            </label>
            <label class="ss-gen-fld">
              <span>Палитра Имматериума</span>
              <select id="sp-rift-pal">${riftPalOpts}</select>
            </label>
          </div>
          <label class="ss-gen-fld">
            <span>Ширина разрыва: <b id="sp-rift-w-val">${D.riftBrushWidth || 56}</b></span>
            <input type="range" id="sp-rift-width" min="22" max="160" step="4" value="${D.riftBrushWidth || 56}"/>
          </label>
          <p class="ss-gen-hint" id="sp-rift-desc">${esc(WARP_RIFT_TIERS[2].summary)} <b>Эффект:</b> ${esc(WARP_RIFT_TIERS[2].rules)}</p>
        </div>

        <div class="ss-gen-sec" data-sp-graveyard style="display:none">
          <div class="ss-gen-sec-h"><span><i class="fa-solid fa-skull-crossbones"></i> МАССОВОЕ ПОЛЕ БИТВЫ (3D-ОСТОВЫ)</span><small>1 объект · батч-рендер</small></div>
          <div class="ss-gen-grid3 ss-place-g2">
            <label class="ss-gen-fld"><span>Пресет сражения</span><select id="sp-gy-preset">${gyPresetOpts}</select></label>
            <label class="ss-gen-fld"><span>Геометрия россыпи</span><select id="sp-gy-shape">${gyShapeOpts}</select></label>
          </div>
          <div class="ss-gen-grid3 ss-place-g2">
            <label class="ss-gen-fld"><span>Число остовов: <b id="sp-gy-count-val">${gyInit.count}</b></span><input type="range" id="sp-gy-count" min="3" max="60" step="1" value="${gyInit.count}"/></label>
            <label class="ss-gen-fld"><span>Разброс (радиус): <b id="sp-gy-spread-val">${gyInit.spread}</b></span><input type="range" id="sp-gy-spread" min="24" max="200" step="4" value="${gyInit.spread}"/></label>
          </div>
          <label class="ss-gen-check"><input type="checkbox" id="sp-gy-hulks" ${gyInit.includeHulks ? "checked" : ""}/><span>Включить крупный флагман-скиталец в центре</span></label>
          <div class="ss-gy-mix-box">
            <div class="ss-gy-mix-hd"><span>Доли фракций (авто-нормировка к 100%)</span><b id="sp-gy-sum">100%</b></div>
            <div class="ss-gy-bar" id="sp-gy-bar">${WRECK_FACTION_ORDER.map(fk => `<i data-sp-gy-seg="${esc(fk)}" style="--c:${esc(WRECK_FACTIONS[fk].color)};flex:${gyInit.pcts[fk] || 0}"></i>`).join("")}</div>
            ${gyFacRows}
          </div>
        </div>

        <div class="ss-place-flags">
          <label class="ss-gen-check" data-sp-rocky><input type="checkbox" id="sp-shattered"/><span>Расколотый мир (разлом коры)</span></label>
          <label class="ss-gen-check" data-sp-planetish><input type="checkbox" id="sp-rings" ${initRings ? "checked" : ""}/><span>Планетарные кольца</span></label>
          <label class="ss-gen-check" data-sp-planetish><input type="checkbox" id="sp-exotic"/><span>Экзотический мир</span></label>
          <label class="ss-gen-check"><input type="checkbox" id="sp-scouted" ${initScouted ? "checked" : ""}/><span>Разведано (видно игрокам)</span></label>
          <label class="ss-gen-check"><input type="checkbox" id="sp-signal"/><span>Скрыть как «Сигнал»</span></label>
        </div>
        <label class="ss-gen-fld ss-place-desc">
          <span>Краткое описание / особенность (необязательно)</span>
          <input type="text" id="sp-desc" placeholder="Оставьте пустым для авто-описания…"/>
        </label>
      </div>
    </div>`;

  return new Promise(resolve => {
    let settled = false;
    const finish = val => { if (!settled) { settled = true; resolve(val); } };

    const collectAndCreate = async (html, openSheet = false) => {
      const root = html?.[0] || html;
      const bodyType = root.querySelector("#sp-type")?.value || initType;
      const zone = root.querySelector("#sp-zone")?.value || initZone;
      const rawParent = root.querySelector("#sp-parent")?.value || "";
      const stars = actor.items.filter(i => i.type === "celestialBody" && isStar(i));
      const parentId = bodyType === "star" ? "" : (rawParent || stars[0]?.id || "");
      const avoid = worldNames();
      for (const it of actor.items) if (it.name) avoid.add(it.name);

      const gyMix = {};
      for (const fk of WRECK_FACTION_ORDER) {
        gyMix[fk] = Number(root.querySelector(`[data-sp-gy-fac="${fk}"]`)?.value) || 0;
      }
      const graveyard = bodyType === "shipGraveyard" ? normalizeGraveyardConfig({
        count: Number(root.querySelector("#sp-gy-count")?.value) || 18,
        spread: Number(root.querySelector("#sp-gy-spread")?.value) || 72,
        shape: root.querySelector("#sp-gy-shape")?.value || "cluster",
        seed: gyInit.seed,
        includeHulks: !!root.querySelector("#sp-gy-hulks")?.checked,
        mix: gyMix
      }) : null;
      const wcVal = root.querySelector("#sp-wc")?.value || "";
      const shatteredVal = !!root.querySelector("#sp-shattered")?.checked || wcVal === "shattered";

      const doc = buildManualCelestialBody({
        bodyType,
        zone,
        parentId,
        name: root.querySelector("#sp-name")?.value || "",
        useNames: true,
        avoid,
        starClass: root.querySelector("#sp-star-class")?.value || "yellowDwarf",
        starColorPreset: root.querySelector("#sp-star-usecol")?.checked ? "" : (root.querySelector("#sp-star-preset")?.value || ""),
        starCustomColor: root.querySelector("#sp-star-usecol")?.checked ? normalizeStarHex(root.querySelector("#sp-star-col")?.value || "") : "",
        starSize: root.querySelector("#sp-star-size-auto")?.checked ? 0 : normalizeStarSize(root.querySelector("#sp-star-size")?.value),
        starGroup: Number(root.querySelector("#sp-star-group")?.value) || 0,
        worldClass: wcVal,
        worldEnv: root.querySelector("#sp-env")?.value || "",
        climate: root.querySelector("#sp-climate")?.value || "",
        bodySize: root.querySelector("#sp-size")?.value || "",
        rings: !!root.querySelector("#sp-rings")?.checked,
        exotic: !!root.querySelector("#sp-exotic")?.checked,
        shattered: shatteredVal,
        riftTier: Number(root.querySelector("#sp-rift-tier")?.value) || 2,
        riftPalette: root.querySelector("#sp-rift-pal")?.value || "cicatrix",
        riftWidth: Number(root.querySelector("#sp-rift-width")?.value) || D.riftBrushWidth || 56,
        graveyard: graveyard ? {
          count: graveyard.count,
          spread: graveyard.spread,
          shape: graveyard.shape,
          seed: graveyard.seed,
          includeHulks: graveyard.includeHulks,
          mix: graveyard.mix
        } : undefined,
        allegiance: root.querySelector("#sp-alleg")?.value || "",
        xenosSpecies: root.querySelector("#sp-xenos")?.value || "",
        scouted: !!root.querySelector("#sp-scouted")?.checked,
        signal: !!root.querySelector("#sp-signal")?.checked,
        autoGenerate: !!root.querySelector("#sp-autogen")?.checked,
        description: root.querySelector("#sp-desc")?.value || "",
        modelVariant: root.querySelector("#sp-model")?.value ?? "",
        features: actor.system?.systemFeatures || [],
        orbitOrder: pl.orbitOrder,
        orbitAngle: pl.orbitAngle,
        orbitPos: pl.orbitPos
      });
      doc.img = resolveCelestialBodyIcon(doc);
      const createdArr = await actor.createEmbeddedDocuments("Item", [doc], { keepId: true });
      const created = createdArr?.[0] || null;
      if (bodyType === "star") await syncStarConfigAfterStarChange(actor);
      if (created) {
        D.body = created.id;
        D.sel = { kind: "system", id: actor.id };
        ui.notifications?.info(`Добавлено в «${actor.name}»: ${created.name} (${BODY_TYPES[bodyType]?.label || bodyType}).`);
        CB.refresh();
        if (openSheet) created.sheet?.render(true);
      }
      finish(created);
    };

    new WhDialog({
      title: `Добавить объект — ${actor.name}`,
      content,
      buttons: {
        create: {
          icon: '<i class="fa-solid fa-plus"></i>',
          label: "Создать объект",
          callback: html => collectAndCreate(html, false)
        },
        createOpen: {
          icon: '<i class="fa-solid fa-book-open"></i>',
          label: "Создать и открыть лист",
          callback: html => collectAndCreate(html, true)
        },
        cancel: { label: "Отмена", callback: () => finish(null) }
      },
      default: "create",
      close: () => finish(null),
      render: html => {
        const root = html?.[0] || html;
        const typeSel = root.querySelector("#sp-type");
        const allegSel = root.querySelector("#sp-alleg");
        const parentSel = root.querySelector("#sp-parent");
        const zoneSel = root.querySelector("#sp-zone");
        const nameInput = root.querySelector("#sp-name");
        const xenosWrap = root.querySelector("#sp-xenos-wrap");
        const modelWrap = root.querySelector("#sp-model-wrap");
        const modelSel = root.querySelector("#sp-model");
        const ctxEl = root.querySelector("#sp-ctx-line");

        const syncVisibility = () => {
          const bt = typeSel?.value || "planet";
          const isSt = bt === "star";
          const isRift = bt === "warpRift";
          const isGy = bt === "shipGraveyard";
          const isPl = bt === "planet" || bt === "planetoid" || bt === "gasGiant" || bt === "moon";
          const isRocky = bt === "planet" || bt === "planetoid" || bt === "moon";
          root.querySelectorAll("[data-sp-star]").forEach(n => { n.style.display = isSt ? "" : "none"; });
          root.querySelectorAll("[data-sp-nonstar]").forEach(n => { n.style.display = isSt ? "none" : ""; });
          root.querySelectorAll("[data-sp-planetish]").forEach(n => { n.style.display = isPl ? "" : "none"; });
          root.querySelectorAll("[data-sp-rocky]").forEach(n => { n.style.display = isRocky ? "" : "none"; });
          root.querySelectorAll("[data-sp-rift]").forEach(n => { n.style.display = isRift ? "" : "none"; });
          root.querySelectorAll("[data-sp-graveyard]").forEach(n => { n.style.display = isGy ? "" : "none"; });
          const szSel = root.querySelector("#sp-size");
          if (bt === "planetoid" && szSel && !szSel.value) szSel.value = "planetoid";
          if (xenosWrap) xenosWrap.style.display = (!isSt && allegSel?.value === "xenos") ? "" : "none";
          if (modelWrap && modelSel) {
            const list = modelsForBodyType(bt);
            if (list) {
              const prevType = modelSel.dataset.forType || "";
              if (prevType !== bt) {
                modelSel.dataset.forType = bt;
                const opts = [Object.assign(document.createElement("option"), { value: "", textContent: "— Авто (уникальная) —" })];
                for (const m of list) {
                  opts.push(Object.assign(document.createElement("option"), { value: String(m.id), textContent: m.label }));
                }
                modelSel.replaceChildren(...opts);
              }
              modelWrap.style.display = "";
            } else {
              modelWrap.style.display = "none";
              modelSel.value = "";
            }
          }
          if (ctxEl) {
            const pDoc = parentSel?.value ? actor.items.get(parentSel.value) : null;
            const zLbl = ZONES[zoneSel?.value] || ZONES[initZone];
            if (isSt) {
              const sg = Number(root.querySelector("#sp-star-group")?.value) || 0;
              ctxEl.textContent = sg > 0 ? `Далёкая звезда-компаньон (группа #${sg + 1})` : "Центральное светило (тесная пара)";
            } else if (pDoc && canHostSatellite(pDoc)) {
              ctxEl.textContent = `Спутник / орбита тела «${pDoc.name}» · ${zLbl}`;
            } else {
              ctxEl.textContent = `Орбита: ${zLbl} · авто-слот (${pl.orbitAngle ?? 0}°)`;
            }
          }
        };

        typeSel?.addEventListener("change", syncVisibility);
        allegSel?.addEventListener("change", syncVisibility);
        parentSel?.addEventListener("change", () => {
          const pDoc = parentSel.value ? actor.items.get(parentSel.value) : null;
          if (pDoc && canHostSatellite(pDoc) && pDoc.system?.zone && zoneSel) {
            zoneSel.value = pDoc.system.zone;
          }
          syncVisibility();
        });
        zoneSel?.addEventListener("change", syncVisibility);
        root.querySelector("#sp-star-group")?.addEventListener("change", syncVisibility);
        const spStarCls = root.querySelector("#sp-star-class");
        const spStarSize = root.querySelector("#sp-star-size");
        const spStarAuto = root.querySelector("#sp-star-size-auto");
        const spStarSizeVal = root.querySelector("#sp-star-size-val");
        const spStarPreset = root.querySelector("#sp-star-preset");
        const spStarUseCol = root.querySelector("#sp-star-usecol");
        const spStarCol = root.querySelector("#sp-star-col");
        const syncStarControls = () => {
          const cls = spStarCls?.value || "yellowDwarf";
          const isAuto = !!spStarAuto?.checked;
          const sz = isAuto ? 0 : normalizeStarSize(spStarSize?.value);
          const useCol = !!spStarUseCol?.checked;
          const preset = useCol ? "" : (spStarPreset?.value || "");
          const custom = useCol ? normalizeStarHex(spStarCol?.value || "") : "";
          const app = resolveStarAppearance({ starClass: cls, starColorPreset: preset, starCustomColor: custom, starSize: sz });
          if (spStarSize && isAuto) spStarSize.value = String(app.sizeTier);
          if (spStarSizeVal) {
            spStarSizeVal.textContent = isAuto
              ? `Авто (${app.sizeTier}/10 · ${app.sizeLabel})`
              : `${app.sizeTier}/10 · ${app.sizeLabel}`;
          }
          if (spStarCol) {
            spStarCol.disabled = !useCol;
            if (!useCol) spStarCol.value = app.hex;
          }
        };
        spStarCls?.addEventListener("change", syncStarControls);
        spStarAuto?.addEventListener("change", syncStarControls);
        spStarSize?.addEventListener("input", () => {
          if (spStarAuto) spStarAuto.checked = false;
          syncStarControls();
        });
        spStarPreset?.addEventListener("change", () => {
          if (spStarUseCol && spStarPreset.value) spStarUseCol.checked = false;
          syncStarControls();
        });
        spStarUseCol?.addEventListener("change", syncStarControls);
        spStarCol?.addEventListener("input", () => {
          if (spStarUseCol) spStarUseCol.checked = true;
          syncStarControls();
        });
        const applyRoll = category => {
          const r = rollRandomStar({ category, randomizeColor: true, randomizeSize: true });
          if (spStarCls) spStarCls.value = r.starClass;
          if (spStarPreset) spStarPreset.value = r.starColorPreset || "";
          if (spStarUseCol) spStarUseCol.checked = !!r.starCustomColor;
          if (spStarCol && r.starCustomColor) spStarCol.value = r.starCustomColor;
          if (spStarAuto) spStarAuto.checked = false;
          if (spStarSize) spStarSize.value = String(r.starSize);
          syncStarControls();
        };
        root.querySelector("#sp-star-roll-star")?.addEventListener("click", () => applyRoll("classic"));
        root.querySelector("#sp-star-roll-hole")?.addEventListener("click", () => applyRoll("hole"));
        syncStarControls();
        root.querySelector("#sp-reroll")?.addEventListener("click", () => {
          const bt = typeSel?.value || "planet";
          const pDoc = parentSel?.value ? actor.items.get(parentSel.value) : null;
          if (nameInput) nameInput.value = suggestBodyName(actor, bt, canHostSatellite(pDoc) ? pDoc : null);
        });
        root.querySelector("#sp-wc")?.addEventListener("change", ev => {
          const sh = root.querySelector("#sp-shattered");
          if (sh && ev.target.value === "shattered") sh.checked = true;
        });
        root.querySelector("#sp-rift-tier")?.addEventListener("change", ev => {
          const t = WARP_RIFT_TIERS[Number(ev.target.value) || 2] || WARP_RIFT_TIERS[2];
          const elDesc = root.querySelector("#sp-rift-desc");
          if (elDesc) elDesc.innerHTML = `${esc(t.summary)} <b>Эффект:</b> ${esc(t.rules)}`;
        });
        root.querySelector("#sp-rift-width")?.addEventListener("input", ev => {
          const out = root.querySelector("#sp-rift-w-val");
          if (out) out.textContent = String(ev.target.value);
        });
        const syncGyMixReadouts = () => {
          const mix = {};
          for (const fk of WRECK_FACTION_ORDER) {
            mix[fk] = Number(root.querySelector(`[data-sp-gy-fac="${fk}"]`)?.value) || 0;
          }
          const norm = normalizeGraveyardConfig({ mix });
          for (const fk of WRECK_FACTION_ORDER) {
            const bEl = root.querySelector(`[data-sp-gy-pct="${fk}"]`);
            if (bEl) bEl.textContent = `${norm.pcts[fk]}%`;
            const seg = root.querySelector(`[data-sp-gy-seg="${fk}"]`);
            if (seg) seg.style.flex = String(norm.pcts[fk] || 0);
          }
        };
        root.querySelector("#sp-gy-count")?.addEventListener("input", ev => {
          const out = root.querySelector("#sp-gy-count-val");
          if (out) out.textContent = String(ev.target.value);
        });
        root.querySelector("#sp-gy-spread")?.addEventListener("input", ev => {
          const out = root.querySelector("#sp-gy-spread-val");
          if (out) out.textContent = String(ev.target.value);
        });
        root.querySelectorAll("[data-sp-gy-fac]").forEach(inp => inp.addEventListener("input", syncGyMixReadouts));
        root.querySelector("#sp-gy-preset")?.addEventListener("change", ev => {
          const p = GRAVEYARD_PRESETS[ev.target.value];
          if (!p) return;
          const cEl = root.querySelector("#sp-gy-count"), sEl = root.querySelector("#sp-gy-spread");
          const shEl = root.querySelector("#sp-gy-shape"), hEl = root.querySelector("#sp-gy-hulks");
          if (cEl) { cEl.value = String(p.count); const o = root.querySelector("#sp-gy-count-val"); if (o) o.textContent = String(p.count); }
          if (sEl) { sEl.value = String(p.spread); const o = root.querySelector("#sp-gy-spread-val"); if (o) o.textContent = String(p.spread); }
          if (shEl) shEl.value = p.shape;
          if (hEl) hEl.checked = !!p.includeHulks;
          for (const fk of WRECK_FACTION_ORDER) {
            const inp = root.querySelector(`[data-sp-gy-fac="${fk}"]`);
            if (inp) inp.value = String(p.mix?.[fk] || 0);
          }
          syncGyMixReadouts();
        });
        syncGyMixReadouts();

        syncVisibility();
      }
    }, { width: 520, classes: ["warhammer-dbc", "ssx-builder-dlg", "ssx-place-dlg"] }).render(true);
  });
}

/** Удаление небесного тела из системы с защитой от потери спутников и авто-синхронизацией звёзд. */
export async function deleteSystemBody(actor, bodyId) {
  if (!actor || !bodyId || !game.user?.isGM) return false;
  const body = actor.items.get(bodyId);
  if (!body) return false;
  const kids = actor.items.filter(i => i.type === "celestialBody" && i.system?.parentId === bodyId);
  const stars = actor.items.filter(i => i.type === "celestialBody" && isStar(i));
  const wasStar = isStar(body);
  const becomesStarless = wasStar && stars.length <= 1;

  const ok = await WhDialog.confirm({
    title: `Удалить объект — ${body.name}`,
    content: `<p>Удалить <b>«${esc(body.name)}»</b> (${esc(BODY_TYPES[body.system?.bodyType]?.label || "объект")}) из системы «${esc(actor.name)}»?</p>`
      + (becomesStarless ? `<p class="notes"><b>Внимание:</b> это последняя звезда — система станет <b>бесзвёздной</b> (глубокая пустота; при желании в центр можно поставить Варп-разлом или добавить новое светило позже).</p>` : "")
      + (kids.length ? `<p class="notes">Орбитальных объектов, привязанных к этому телу: <b>${kids.length}</b> — ${becomesStarless ? "они перейдут на самостоятельные орбиты вокруг центра пустоты" : "они будут автоматически переведены на орбиту главной звезды"}.</p>` : "")
  });
  if (!ok) return false;

  const fallbackStar = stars.find(s => s.id !== bodyId)?.id || "";
  if (kids.length) {
    await actor.updateEmbeddedDocuments("Item", kids.map(k => ({ _id: k.id, "system.parentId": fallbackStar })));
  }
  await actor.deleteEmbeddedDocuments("Item", [bodyId]);
  if (wasStar) await syncStarConfigAfterStarChange(actor);
  if (D.body === bodyId) D.body = null;
  ui.notifications?.info(becomesStarless
    ? `Удалена последняя звезда «${body.name}» — система «${actor.name}» теперь бесзвёздная.`
    : `Удалено из системы: ${body.name}.`);
  CB.refresh();
  return true;
}

/**
 * Создаёт новый или перерисовывает существующий нарисованный кистью внутрисистемный 3D Варп-разлом.
 * Возвращает Item (созданный или обновлённый) либо null, если штрих слишком короткий (< 28 ед.).
 */
export async function commitDrawnWarpRift(actor, lay, rawPts, { width = null, palette = "cicatrix", redrawId = "" } = {}) {
  if (!actor || !game.user?.isGM) return null;
  const res = resampleRiftPath(rawPts, 14);
  if (res.path.length < 2 || res.length < 28) return null;
  const riftWidth = Math.max(22, Math.min(160, Math.round(Number(width ?? D.riftBrushWidth) || 56)));
  const pl = computeOrbitPlacement(lay, res.centroid[0], res.centroid[1], null, "warpRift");
  const orbitPos = [Math.round(res.centroid[0] + CX), Math.round(res.centroid[1] + CY)];

  const targetId = redrawId || D.riftRedrawId || "";
  const existing = targetId ? actor.items.get(targetId) : null;
  if (existing && existing.system?.bodyType === "warpRift") {
    D.riftRedrawId = "";
    await existing.update({
      "system.riftPath": res.path,
      "system.riftWidth": riftWidth,
      "system.zone": pl.zone,
      "system.orbitPos": orbitPos
    });
    D.body = existing.id;
    D.sel = { kind: "system", id: actor.id };
    ui.notifications?.info(`Контур Варп-разлома «${existing.name}» обновлён (${res.path.length} узлов, ширина ${riftWidth}).`);
    CB.refresh();
    return existing;
  }

  D.riftRedrawId = "";
  const avoid = worldNames();
  for (const it of actor.items) if (it.name) avoid.add(it.name);
  const stars = actor.items.filter(i => i.type === "celestialBody" && isStar(i));
  const doc = buildManualCelestialBody({
    bodyType: "warpRift",
    zone: pl.zone,
    parentId: stars[0]?.id || "",
    name: suggestBodyName(actor, "warpRift"),
    useNames: true,
    avoid,
    riftTier: res.suggestedTier,
    riftWidth,
    riftPalette: palette || "cicatrix",
    riftPath: res.path,
    scouted: true,
    signal: false,
    autoGenerate: true,
    features: actor.system?.systemFeatures || [],
    orbitOrder: pl.orbitOrder,
    orbitAngle: pl.orbitAngle,
    orbitPos
  });
  doc.img = resolveCelestialBodyIcon(doc);
  const createdArr = await actor.createEmbeddedDocuments("Item", [doc], { keepId: true });
  const created = createdArr?.[0] || null;
  if (created) {
    D.body = created.id;
    D.sel = { kind: "system", id: actor.id };
    ui.notifications?.info(`Нарисован Варп-разлом «${created.name}» (Ур. ${res.suggestedTier}, ширина ${riftWidth}).`);
    CB.refresh();
  }
  return created;
}
