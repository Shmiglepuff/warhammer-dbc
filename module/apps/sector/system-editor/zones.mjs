// module/apps/sector/system-editor/zones.mjs
// Инлайн-редактор и модальный диалог крупных пространственных зон внутри звёздной системы.

import {
  SYSTEM_ZONE_KINDS, SYSTEM_ZONE_SHAPES, SYSTEM_ZONE_INTENSITIES,
  makeSystemZoneId, normalizeSystemZone, normalizeSystemZones, resolveZoneColors
} from "../../../constants/system-zones.mjs";
import { WhDialog } from "../../../helpers/dialog.mjs";
import { esc } from "../../../helpers/html.mjs";
import { D, CB } from "../state-storage.mjs";

/** Инлайн-редактор выбранной пространственной зоны в правой панели инспектора. */
export function renderSystemZoneEditorHTML(zone) {
  if (!zone || !game.user?.isGM) return "";
  const kCfg = SYSTEM_ZONE_KINDS[zone.kind] || SYSTEM_ZONE_KINDS.nebula;
  const cols = resolveZoneColors(zone);
  const kindOpts = Object.entries(SYSTEM_ZONE_KINDS)
    .map(([k, v]) => `<option value="${esc(k)}" ${k === zone.kind ? "selected" : ""}>${esc(v.icon)} ${esc(v.label)}</option>`).join("");
  const shapeOpts = Object.entries(SYSTEM_ZONE_SHAPES)
    .map(([k, v]) => `<option value="${esc(k)}" ${k === zone.shape ? "selected" : ""}>${esc(v)}</option>`).join("");
  const palOpts = Object.entries(kCfg.palettes)
    .map(([k, v]) => `<option value="${esc(k)}" ${k === zone.palette ? "selected" : ""}>${esc(v.label)}</option>`).join("");
  const tierOpts = Object.entries(SYSTEM_ZONE_INTENSITIES)
    .map(([k, v]) => `<option value="${k}" ${Number(k) === Number(zone.intensity) ? "selected" : ""}>${k} · ${esc(v)}</option>`).join("");

  const geomFields = zone.shape === "cloud"
    ? `<div class="sx-sys-ed-row2">
        <label class="sx-fld"><span>Центр X</span><input type="number" data-syszone-f="x" step="10" min="-2000" max="2000" value="${zone.x}"/></label>
        <label class="sx-fld"><span>Центр Z</span><input type="number" data-syszone-f="z" step="10" min="-2000" max="2000" value="${zone.z}"/></label>
      </div>
      <div class="sx-sys-ed-row2">
        <label class="sx-fld"><span>Радиус X</span><input type="number" data-syszone-f="rx" step="10" min="40" max="1200" value="${zone.rx}"/></label>
        <label class="sx-fld"><span>Радиус Z</span><input type="number" data-syszone-f="rz" step="10" min="40" max="1200" value="${zone.rz}"/></label>
      </div>
      <label class="sx-fld"><span>Поворот (${zone.rot}°)</span><input type="range" data-syszone-f="rot" min="0" max="359" step="5" value="${zone.rot}"/></label>`
    : `<div class="sx-sys-ed-row2">
        <label class="sx-fld"><span>Внутр. радиус</span><input type="number" data-syszone-f="rIn" step="10" min="55" max="1500" value="${zone.rIn}"/></label>
        <label class="sx-fld"><span>Внешн. радиус</span><input type="number" data-syszone-f="rOut" step="10" min="85" max="1900" value="${zone.rOut}"/></label>
      </div>
      ${zone.shape === "arc" ? `<div class="sx-sys-ed-row2">
        <label class="sx-fld"><span>Угол начала (°)</span><input type="number" data-syszone-f="aStart" step="5" min="0" max="359" value="${zone.aStart}"/></label>
        <label class="sx-fld"><span>Угол конца (°)</span><input type="number" data-syszone-f="aEnd" step="5" min="0" max="359" value="${zone.aEnd}"/></label>
      </div>` : ""}`;

  return `<div class="sx-sys-ed-sel sx-sys-zone-ed" data-edit-syszone="${esc(zone.id)}">
    <div class="sx-sys-ed-sel-hd">
      <span><i class="fa-solid fa-sliders"></i>Параметры зоны</span>
      <div class="sx-sys-ed-sel-acts">
        <a data-act="sys-zone-edit" data-id="${esc(zone.id)}" data-tooltip="Полное окно редактирования"><i class="fa-solid fa-up-right-from-square"></i></a>
        <a class="is-bad" data-act="sys-zone-del" data-id="${esc(zone.id)}" data-tooltip="Удалить зону"><i class="fa-solid fa-trash"></i></a>
      </div>
    </div>
    <label class="sx-fld"><span>Название</span><input type="text" data-syszone-f="name" value="${esc(zone.name)}"/></label>
    <div class="sx-sys-ed-row2">
      <label class="sx-fld"><span>Тип зоны</span><select data-syszone-f="kind">${kindOpts}</select></label>
      <label class="sx-fld"><span>Форма</span><select data-syszone-f="shape">${shapeOpts}</select></label>
    </div>
    <div class="sx-sys-ed-row2">
      <label class="sx-fld"><span>Палитра</span><select data-syszone-f="palette">${palOpts}</select></label>
      <label class="sx-fld"><span>Опасность</span><select data-syszone-f="intensity">${tierOpts}</select></label>
    </div>
    <div class="sx-sys-ed-row2">
      <label class="sx-fld"><span>Свой цвет</span>
        <span class="sx-zcol-row">
          <input type="color" data-syszone-f="customColor" value="${esc(cols.primaryHex)}"/>
          ${zone.customColor ? `<a data-act="sys-zone-color-clear" data-id="${esc(zone.id)}" data-tooltip="Вернуть палитру"><i class="fa-solid fa-rotate-left"></i></a>` : ""}
        </span>
      </label>
      <label class="sx-fld"><span>Плотность (${Math.round((zone.density || 0.65) * 100)}%)</span>
        <input type="range" data-syszone-f="density" min="0.15" max="1" step="0.05" value="${zone.density}"/>
      </label>
    </div>
    ${geomFields}
    <div class="sx-edit-checks">
      <label class="sx-check"><input type="checkbox" data-syszone-f="hidden" ${zone.hidden ? "checked" : ""}/><span>Скрыть от игроков (только ГМ)</span></label>
    </div>
  </div>`;
}

// Serialise edits per document. Dialogs may remain open across unrelated writes.
const zoneWrites = new WeakMap();
function editZones(actor, edit) {
  const prior = zoneWrites.get(actor) || Promise.resolve();
  const work = prior.catch(() => {}).then(edit);
  zoneWrites.set(actor, work);
  return work.finally(() => {
    if (zoneWrites.get(actor) === work) zoneWrites.delete(actor);
  });
}

/** Обновляет одно поле пространственной зоны системы и сохраняет на актёре. */
export async function updateSystemZoneField(actor, zoneId, field, value) {
  if (!actor || !zoneId || !game.user?.isGM) return false;
  return editZones(actor, () => saveZoneField(actor, zoneId, field, value));
}

async function saveZoneField(actor, zoneId, field, value) {
  const cur = normalizeSystemZones(actor.system?.systemZones || []);
  const idx = cur.findIndex(z => z.id === zoneId);
  if (idx < 0) return false;
  const prev = cur[idx];
  const nextRaw = { ...prev, [field]: value };
  if (field === "kind") {
    const kCfg = SYSTEM_ZONE_KINDS[value] || SYSTEM_ZONE_KINDS.nebula;
    nextRaw.palette = kCfg.defaultPalette;
    nextRaw.rules = kCfg.rulesByTier[nextRaw.intensity] || kCfg.rulesByTier[2];
  } else if (field === "intensity") {
    const kCfg = SYSTEM_ZONE_KINDS[nextRaw.kind] || SYSTEM_ZONE_KINDS.nebula;
    const oldDefault = kCfg.rulesByTier[prev.intensity];
    if (!prev.rules || prev.rules === oldDefault) {
      nextRaw.rules = kCfg.rulesByTier[Number(value) || 2] || kCfg.rulesByTier[2];
    }
  }
  cur[idx] = normalizeSystemZone(nextRaw, idx);
  await actor.update({ "system.systemZones": cur });
  CB.refresh();
  return true;
}

/** Удаляет крупную пространственную зону из звёздной системы. */
export async function deleteSystemZone(actor, zoneId) {
  if (!actor || !zoneId || !game.user?.isGM) return false;
  const cur = normalizeSystemZones(actor.system?.systemZones || []);
  const target = cur.find(z => z.id === zoneId);
  if (!target) return false;
  const ok = await WhDialog.confirm({
    title: `Удалить зону — ${target.name}`,
    content: `<p>Удалить пространственную зону <b>«${esc(target.name)}»</b> из системы «${esc(actor.name)}»?</p>`
  });
  if (!ok) return false;
  await editZones(actor, async () => {
    const next = normalizeSystemZones(actor.system?.systemZones || []).filter(z => z.id !== zoneId);
    await actor.update({ "system.systemZones": next });
  });
  if (D.sysZoneId === zoneId) D.sysZoneId = null;
  ui.notifications?.info(`Удалена зона системы: ${target.name}.`);
  CB.refresh();
  return true;
}

/** Модальный диалог создания или полного редактирования внутренней зоны звёздной системы. */
export async function openSystemZoneDialog(actor, opts = {}) {
  if (!actor || !game.user?.isGM) return null;
  const curList = normalizeSystemZones(actor.system?.systemZones || []);
  const existing = opts.zoneId ? curList.find(z => z.id === opts.zoneId) : null;
  if (opts.zoneId && !existing) return null;
  const rClick = Math.round(Math.hypot(Number(opts.worldX) || 0, Number(opts.worldZ) || 0));
  const angClick = Math.round(((Math.atan2(Number(opts.worldZ) || 0, Number(opts.worldX) || 0) * 180 / Math.PI) + 360) % 360);
  const init = existing || normalizeSystemZone({
    id: makeSystemZoneId(),
    name: "",
    kind: opts.kind || "nebula",
    shape: opts.shape || (rClick > 80 && rClick < 220 ? "belt" : "cloud"),
    x: Math.round(Number(opts.worldX) || 220),
    z: Math.round(Number(opts.worldZ) || -120),
    rx: 175,
    rz: 125,
    rot: 25,
    rIn: Math.max(115, rClick > 90 ? rClick - 65 : 145),
    rOut: Math.max(210, rClick > 90 ? rClick + 75 : 275),
    aStart: (angClick - 55 + 360) % 360,
    aEnd: (angClick + 55) % 360,
    density: 0.68,
    intensity: 2
  }, curList.length);
  const initKindCfg = SYSTEM_ZONE_KINDS[init.kind] || SYSTEM_ZONE_KINDS.nebula;
  const initCols = resolveZoneColors(init);

  const kindOpts = Object.entries(SYSTEM_ZONE_KINDS)
    .map(([k, v]) => `<option value="${esc(k)}" ${k === init.kind ? "selected" : ""}>${esc(v.icon)} ${esc(v.label)}</option>`).join("");
  const shapeOpts = Object.entries(SYSTEM_ZONE_SHAPES)
    .map(([k, v]) => `<option value="${esc(k)}" ${k === init.shape ? "selected" : ""}>${esc(v)}</option>`).join("");
  const palOpts = Object.entries(initKindCfg.palettes)
    .map(([k, v]) => `<option value="${esc(k)}" ${k === init.palette ? "selected" : ""}>${esc(v.label)}</option>`).join("");
  const tierOpts = Object.entries(SYSTEM_ZONE_INTENSITIES)
    .map(([k, v]) => `<option value="${k}" ${Number(k) === Number(init.intensity) ? "selected" : ""}>${k} · ${esc(v)}</option>`).join("");

  const content = `
    <div class="ss-gen ss-place ss-zone-dlg">
      <div class="ss-gen-banner">
        <div class="ss-gen-orb is-body" id="sz-orb" style="--sc:${esc(initCols.primaryHex)}"><i class="fa-solid ${esc(initKindCfg.faIcon)}"></i></div>
        <div class="ss-gen-head">
          <div class="ss-gen-title">${existing ? `РЕДАКТИРОВАНИЕ ЗОНЫ «${esc(existing.name)}»` : `НОВАЯ ВНУТРЕННЯЯ ЗОНА — ${esc(actor.name)}`}</div>
          <div class="ss-gen-sub">Радиационный пояс, туманность, пылевое облако, варп-марево или ионная буря</div>
        </div>
      </div>

      <div class="ss-gen-sec">
        <div class="ss-gen-sec-h"><span><i class="fa-solid fa-cloud-bolt"></i> ТИП, ФОРМА И ПАЛИТРА</span></div>
        <label class="ss-gen-fld">
          <span>Название зоны</span>
          <input type="text" id="sz-name" value="${esc(existing ? init.name : "")}" placeholder="${esc(initKindCfg.label)}…"/>
        </label>
        <div class="ss-gen-grid3">
          <label class="ss-gen-fld"><span>Тип явления</span><select id="sz-kind">${kindOpts}</select></label>
          <label class="ss-gen-fld"><span>Форма области</span><select id="sz-shape">${shapeOpts}</select></label>
          <label class="ss-gen-fld"><span>Опасность</span><select id="sz-tier">${tierOpts}</select></label>
        </div>
        <div class="ss-gen-grid3">
          <label class="ss-gen-fld"><span>Цветовая палитра</span><select id="sz-pal">${palOpts}</select></label>
          <label class="ss-gen-fld"><span>Свой цвет (опц.)</span>
            <span class="sx-zcol-row"><input type="checkbox" id="sz-use-col" ${init.customColor ? "checked" : ""}/><input type="color" id="sz-col" value="${esc(initCols.primaryHex)}"/></span>
          </label>
          <label class="ss-gen-fld"><span>Плотность (<b id="sz-dens-v">${Math.round(init.density * 100)}%</b>)</span>
            <input type="range" id="sz-dens" min="0.15" max="1" step="0.05" value="${init.density}"/>
          </label>
        </div>
      </div>

      <div class="ss-gen-sec">
        <div class="ss-gen-sec-h"><span><i class="fa-solid fa-compass-drafting"></i> ГЕОМЕТРИЯ В ПЛОСКОСТИ ОРБИТ</span></div>
        <div class="ss-gen-grid3" data-sz-cloud>
          <label class="ss-gen-fld"><span>Центр X</span><input type="number" id="sz-x" step="10" value="${init.x}"/></label>
          <label class="ss-gen-fld"><span>Центр Z</span><input type="number" id="sz-z" step="10" value="${init.z}"/></label>
          <label class="ss-gen-fld"><span>Поворот (°)</span><input type="number" id="sz-rot" step="5" min="0" max="359" value="${init.rot}"/></label>
        </div>
        <div class="ss-gen-grid3 ss-place-g2" data-sz-cloud>
          <label class="ss-gen-fld"><span>Полуось X (ширина)</span><input type="number" id="sz-rx" step="10" min="40" max="1200" value="${init.rx}"/></label>
          <label class="ss-gen-fld"><span>Полуось Z (высота)</span><input type="number" id="sz-rz" step="10" min="40" max="1200" value="${init.rz}"/></label>
        </div>
        <div class="ss-gen-grid3 ss-place-g2" data-sz-radial>
          <label class="ss-gen-fld"><span>Внутренний радиус</span><input type="number" id="sz-rin" step="10" min="55" max="1500" value="${init.rIn}"/></label>
          <label class="ss-gen-fld"><span>Внешний радиус</span><input type="number" id="sz-rout" step="10" min="85" max="1900" value="${init.rOut}"/></label>
        </div>
        <div class="ss-gen-grid3 ss-place-g2" data-sz-arc>
          <label class="ss-gen-fld"><span>Начальный угол (°)</span><input type="number" id="sz-a0" step="5" min="0" max="359" value="${init.aStart}"/></label>
          <label class="ss-gen-fld"><span>Конечный угол (°)</span><input type="number" id="sz-a1" step="5" min="0" max="359" value="${init.aEnd}"/></label>
        </div>
      </div>

      <div class="ss-gen-sec">
        <div class="ss-gen-sec-h"><span><i class="fa-solid fa-scroll"></i> ОПИСАНИЕ, ПРАВИЛА И ВИДИМОСТЬ</span></div>
        <label class="ss-gen-fld"><span>Описание (видят игроки)</span><textarea id="sz-desc" rows="2">${esc(init.description)}</textarea></label>
        <label class="ss-gen-fld"><span>Игровые эффекты / штрафы</span><textarea id="sz-rules" rows="2">${esc(init.rules)}</textarea></label>
        <label class="ss-gen-fld"><span>Заметки Мастера</span><textarea id="sz-gm" rows="2">${esc(init.gmNotes)}</textarea></label>
        <label class="ss-gen-check"><input type="checkbox" id="sz-hidden" ${init.hidden ? "checked" : ""}/><span>Скрыть зону от игроков (туман войны ГМа)</span></label>
      </div>
    </div>`;

  return new Promise(resolve => {
    let settled = false;
    const finish = val => { if (!settled) { settled = true; resolve(val); } };
    new WhDialog({
      title: existing ? `Зона системы — ${existing.name}` : `Новая зона системы — ${actor.name}`,
      content,
      buttons: {
        save: {
          icon: '<i class="fa-solid fa-check"></i>',
          label: existing ? "Сохранить" : "Создать зону",
          callback: async html => {
            const root = html?.[0] || html;
            const kind = root.querySelector("#sz-kind")?.value || init.kind;
            const kCfg = SYSTEM_ZONE_KINDS[kind] || SYSTEM_ZONE_KINDS.nebula;
            const intensity = Number(root.querySelector("#sz-tier")?.value) || 2;
            const useCustom = !!root.querySelector("#sz-use-col")?.checked;
            const zoneObj = normalizeSystemZone({
              id: init.id,
              name: String(root.querySelector("#sz-name")?.value || "").trim() || `${kCfg.label} ${curList.length + 1}`,
              kind,
              shape: root.querySelector("#sz-shape")?.value || init.shape,
              palette: root.querySelector("#sz-pal")?.value || kCfg.defaultPalette,
              customColor: useCustom ? (root.querySelector("#sz-col")?.value || "") : "",
              density: Number(root.querySelector("#sz-dens")?.value) || 0.65,
              intensity,
              x: Number(root.querySelector("#sz-x")?.value) || 0,
              z: Number(root.querySelector("#sz-z")?.value) || 0,
              rx: Number(root.querySelector("#sz-rx")?.value) || 175,
              rz: Number(root.querySelector("#sz-rz")?.value) || 125,
              rot: Number(root.querySelector("#sz-rot")?.value) || 0,
              rIn: Number(root.querySelector("#sz-rin")?.value) || 150,
              rOut: Number(root.querySelector("#sz-rout")?.value) || 290,
              aStart: Number(root.querySelector("#sz-a0")?.value) || 0,
              aEnd: Number.isFinite(root.querySelector("#sz-a1")?.valueAsNumber) ? root.querySelector("#sz-a1").valueAsNumber : 110,
              description: root.querySelector("#sz-desc")?.value || "",
              rules: root.querySelector("#sz-rules")?.value || "",
              gmNotes: root.querySelector("#sz-gm")?.value || "",
              hidden: !!root.querySelector("#sz-hidden")?.checked,
              seed: init.seed
            }, existing ? curList.findIndex(z => z.id === existing.id) : curList.length);
            const saved = await editZones(actor, async () => {
              const next = normalizeSystemZones(actor.system?.systemZones || []);
              let result = zoneObj;
              if (existing) {
                const index = next.findIndex(z => z.id === existing.id);
                if (index < 0) return null;
                const current = next[index];
                const edits = Object.entries(zoneObj).filter(([k, v]) => v !== existing[k]);
                if (edits.some(([k, v]) => current[k] !== existing[k] && current[k] !== v)) return null;
                result = normalizeSystemZone({ ...current, ...Object.fromEntries(edits) }, index);
                next[index] = result;
              } else next.push(result);
              await actor.update({ "system.systemZones": next });
              return result;
            });
            if (!saved) {
              ui.notifications?.warn("Зона удалена или это поле уже изменили. Откройте свежие данные.");
              finish(null);
              return;
            }
            D.sysZoneId = saved.id;
            D.body = null;
            ui.notifications?.info(`${existing ? "Обновлена" : "Добавлена"} зона системы «${zoneObj.name}».`);
            CB.refresh();
            finish(saved);
          }
        },
        cancel: { label: "Отмена", callback: () => finish(null) }
      },
      default: "save",
      close: () => finish(null),
      render: html => {
        const root = html?.[0] || html;
        const kindSel = root.querySelector("#sz-kind");
        const shapeSel = root.querySelector("#sz-shape");
        const tierSel = root.querySelector("#sz-tier");
        const palSel = root.querySelector("#sz-pal");
        const colInp = root.querySelector("#sz-col");
        const useCol = root.querySelector("#sz-use-col");
        const densInp = root.querySelector("#sz-dens");
        const densOut = root.querySelector("#sz-dens-v");
        const descTa = root.querySelector("#sz-desc");
        const rulesTa = root.querySelector("#sz-rules");
        const orb = root.querySelector("#sz-orb");

        const syncShape = () => {
          const sh = shapeSel?.value || "cloud";
          root.querySelectorAll("[data-sz-cloud]").forEach(n => { n.style.display = sh === "cloud" ? "" : "none"; });
          root.querySelectorAll("[data-sz-radial]").forEach(n => { n.style.display = sh !== "cloud" ? "" : "none"; });
          root.querySelectorAll("[data-sz-arc]").forEach(n => { n.style.display = sh === "arc" ? "" : "none"; });
        };
        const syncOrb = () => {
          const kCfg = SYSTEM_ZONE_KINDS[kindSel?.value] || SYSTEM_ZONE_KINDS.nebula;
          const p = kCfg.palettes[palSel?.value] || kCfg.palettes[kCfg.defaultPalette];
          const hex = useCol?.checked ? colInp?.value : (p?.primary || "#4ad9e8");
          if (orb) {
            orb.style.setProperty("--sc", hex);
            const ic = orb.querySelector("i");
            if (ic) ic.className = `fa-solid ${kCfg.faIcon}`;
          }
        };
        kindSel?.addEventListener("change", () => {
          const kCfg = SYSTEM_ZONE_KINDS[kindSel.value] || SYSTEM_ZONE_KINDS.nebula;
          if (palSel) {
            const optsEl = Object.entries(kCfg.palettes).map(([k, v]) => Object.assign(document.createElement("option"), { value: k, textContent: v.label, selected: k === kCfg.defaultPalette }));
            palSel.replaceChildren(...optsEl);
          }
          if (!existing && descTa) descTa.value = kCfg.defaultDesc;
          if (rulesTa) rulesTa.value = kCfg.rulesByTier[Number(tierSel?.value) || 2] || kCfg.rulesByTier[2];
          if (colInp && !useCol?.checked) colInp.value = kCfg.palettes[kCfg.defaultPalette]?.primary || "#4ad9e8";
          syncOrb();
        });
        tierSel?.addEventListener("change", () => {
          const kCfg = SYSTEM_ZONE_KINDS[kindSel?.value] || SYSTEM_ZONE_KINDS.nebula;
          if (rulesTa) rulesTa.value = kCfg.rulesByTier[Number(tierSel.value) || 2] || kCfg.rulesByTier[2];
        });
        palSel?.addEventListener("change", () => {
          const kCfg = SYSTEM_ZONE_KINDS[kindSel?.value] || SYSTEM_ZONE_KINDS.nebula;
          const p = kCfg.palettes[palSel.value];
          if (p && colInp && !useCol?.checked) colInp.value = p.primary;
          syncOrb();
        });
        colInp?.addEventListener("input", () => { if (useCol) useCol.checked = true; syncOrb(); });
        useCol?.addEventListener("change", syncOrb);
        shapeSel?.addEventListener("change", syncShape);
        densInp?.addEventListener("input", () => { if (densOut) densOut.textContent = `${Math.round(Number(densInp.value) * 100)}%`; });
        syncShape();
        syncOrb();
      }
    }, { width: 540, classes: ["warhammer-dbc", "ssx-builder-dlg", "ssx-place-dlg"] }).render(true);
  });
}
