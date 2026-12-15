// module/apps/sector/editor-dialogs.mjs
// Диалоги редактора карты сектора (DialogV2) и единая обёртка безопасных асинхронных обработчиков.

import { esc } from "../../helpers/html.mjs";
import {
  NS, W, H, PALETTE, ZONE_KINDS, CANVAS_PRESETS, MIN_W, MAX_W, MIN_H, MAX_H, atlasRaw
} from "./state-storage.mjs";
import { NEBULA_VARIANTS, XENOS_VARIANTS, TERRITORY_VARIANTS } from "./map-backdrop.mjs";

/**
 * Оборачивает DOM-обработчик (синхронный или async): синхронная часть выполняется немедленно
 * (сохраняя preventDefault/stopPropagation), а любое исключение или отклонение Promise
 * логируется в консоль и показывается уведомлением пользователю.
 */
export function safeAsync(label, fn) {
  return (...args) => {
    const onErr = err => {
      console.error(`warhammer-dbc | sector ${label}:`, err);
      ui.notifications?.error?.(`Картограф сектора: ошибка (${label}).`);
    };
    try {
      const res = fn(...args);
      if (res && typeof res.catch === "function") return res.catch(onErr);
      return res;
    } catch (err) {
      onErr(err);
      return undefined;
    }
  };
}

export async function promptRegion(kind, { defaultKind = "warpstorm" } = {}) {
  const curSubs = (atlasRaw()?.subsectors || []).map(s => String(s?.name || "").trim()).filter(Boolean);
  const regions = [...new Set(
    (curSubs.length ? curSubs : (game.settings.get(NS, "regions") || []).map(x => String(x || "").trim()).filter(Boolean))
  )].sort((a, b) => a.localeCompare(b, "ru"));
  const color = PALETTE[((atlasRaw()?.subsectors?.length || 0) + 1) % PALETTE.length];
  const initZoneKind = ZONE_KINDS[defaultKind] ? defaultKind : "warpstorm";
  const content = `
    <div class="sx-dlg">
      <label>Название ${kind === "sector" ? "сектора" : kind === "zone" ? "зоны" : "субсектора"}
        <input type="text" name="name" list="sx-dlg-regions" autofocus/>
        ${kind === "subsector" ? `<datalist id="sx-dlg-regions">${regions.map(r => `<option value="${esc(r)}">`).join("")}</datalist>` : ""}
      </label>
      ${kind === "zone" ? `<label>Тип<select name="kind">${Object.entries(ZONE_KINDS).map(([k, d]) => `<option value="${esc(k)}" ${k === initZoneKind ? "selected" : ""}>${esc(d.label)}</option>`).join("")}</select></label>
        <label class="sx-dlg-nebvar" style="display:none">Вид туманности<select name="nebVariant">${Object.entries(NEBULA_VARIANTS).map(([vk, vd]) => `<option value="${esc(vk)}">${esc(vd.label)}</option>`).join("")}</select></label>
        <label class="sx-dlg-xenosvar" style="display:none">Символ фракции ксеносов<select name="xenosVariant">${Object.entries(XENOS_VARIANTS).map(([vk, vd]) => `<option value="${esc(vk)}">${esc(vd.label)}</option>`).join("")}</select></label>
        <label class="sx-dlg-terrvar" style="display:none">Владелец / организация<input type="text" name="owner" placeholder="Протекторат, династия, орден, гильдия…"/></label>
        <label class="sx-dlg-terrvar" style="display:none">Герб территории<select name="terrVariant">${Object.entries(TERRITORY_VARIANTS).map(([vk, vd]) => `<option value="${esc(vk)}">${esc(vd.label)}</option>`).join("")}</select></label>
        <label class="sx-dlg-check"><input type="checkbox" name="gmOnly" ${initZoneKind === "territory" ? "" : "checked"}/> Скрыть от игроков</label>`
        : kind === "subsector" ? `<label>Цвет<input type="color" name="color" value="${esc(color)}"/></label>` : ""}
      ${kind === "subsector" ? `<p class="sx-dlg-hint">Совпадающее имя свяжет контур с существующим регионом систем.</p>` : ""}
    </div>`;
  return foundry.applications.api.DialogV2.prompt({
    classes: ["warhammer-dbc", "wh-sx-dlg"],
    window: { title: kind === "sector" ? "Новый сектор" : kind === "zone" ? "Новая зона" : "Новый субсектор" },
    content,
    render: (_ev, dialog) => {
      if (kind !== "zone") return;
      const root = dialog?.element ?? dialog;
      const kSel = root?.querySelector?.('select[name="kind"]');
      const vRow = root?.querySelector?.(".sx-dlg-nebvar");
      const xRow = root?.querySelector?.(".sx-dlg-xenosvar");
      const tRows = root?.querySelectorAll?.(".sx-dlg-terrvar") || [];
      const sync = () => {
        if (vRow && kSel) vRow.style.display = kSel.value === "nebula" ? "" : "none";
        if (xRow && kSel) xRow.style.display = kSel.value === "xenos" ? "" : "none";
        for (const r of tRows) r.style.display = kSel?.value === "territory" ? "" : "none";
      };
      kSel?.addEventListener("change", sync);
      sync();
    },
    ok: {
      label: "Создать",
      callback: (_ev, btn) => {
        const k = btn.form.elements.kind?.value;
        return {
          name: btn.form.elements.name.value.trim(),
          color: btn.form.elements.color?.value,
          kind: k,
          variant: k === "nebula" ? (btn.form.elements.nebVariant?.value || "ion")
            : k === "xenos" ? (btn.form.elements.xenosVariant?.value || "ordo")
            : k === "territory" ? (btn.form.elements.terrVariant?.value || "none") : "",
          owner: k === "territory" ? (btn.form.elements.owner?.value?.trim() || "") : "",
          gmOnly: btn.form.elements.gmOnly?.checked
        };
      }
    },
    rejectClose: false
  }).catch(err => {
    console.warn("warhammer-dbc | promptRegion:", err);
    return null;
  });
}

export async function promptNewSectorAtlas() {
  const content = `
    <div class="sx-dlg">
      <label>Название сектора
        <input type="text" name="name" placeholder="Сектор Каликсида" autofocus/>
      </label>
      <label>Подзаголовок картуша
        <input type="text" name="subtitle" placeholder="Сегментум Обскурус · М41"/>
      </label>
      <label>Размер холста
        <select name="preset">
          ${CANVAS_PRESETS.map(p => `<option value="${esc(p.key)}" data-w="${p.w}" data-h="${p.h}">${esc(p.label)} (${p.w} × ${p.h} · ${esc(p.hint)})</option>`).join("")}
          <option value="custom">Свой размер…</option>
        </select>
      </label>
      <div class="sx-size-row">
        <label>Ширина<input type="number" name="width" min="${MIN_W}" max="${MAX_W}" step="100" value="${W}"/></label>
        <label>Высота<input type="number" name="height" min="${MIN_H}" max="${MAX_H}" step="100" value="${H}"/></label>
      </div>
      <label class="sx-dlg-check"><input type="checkbox" name="withContour" checked/> Создать базовый контур сектора</label>
      <label class="sx-dlg-check"><input type="checkbox" name="gmOnly"/> Скрыть сектор от игроков</label>
    </div>`;
  return foundry.applications.api.DialogV2.prompt({
    classes: ["warhammer-dbc", "wh-sx-dlg"],
    window: { title: "Новый сектор в мире" },
    content,
    render: (_ev, dialog) => {
      const root = dialog?.element ?? dialog;
      const sel = root?.querySelector?.('select[name="preset"]');
      const wIn = root?.querySelector?.('input[name="width"]');
      const hIn = root?.querySelector?.('input[name="height"]');
      sel?.addEventListener("change", () => {
        const p = CANVAS_PRESETS.find(x => x.key === sel.value);
        if (p && wIn && hIn) { wIn.value = String(p.w); hIn.value = String(p.h); }
      });
      const syncPreset = () => {
        if (!wIn || !hIn || !sel) return;
        const p = CANVAS_PRESETS.find(x => x.w === Number(wIn.value) && x.h === Number(hIn.value));
        sel.value = p ? p.key : "custom";
      };
      wIn?.addEventListener("input", syncPreset);
      hIn?.addEventListener("input", syncPreset);
    },
    ok: {
      label: "Создать сектор",
      icon: "fa-solid fa-plus",
      callback: (_ev, btn) => ({
        name: btn.form.elements.name.value.trim() || "Новый сектор",
        subtitle: btn.form.elements.subtitle.value.trim(),
        width: Number(btn.form.elements.width.value) || W,
        height: Number(btn.form.elements.height.value) || H,
        withContour: !!btn.form.elements.withContour?.checked,
        gmOnly: !!btn.form.elements.gmOnly?.checked
      })
    },
    rejectClose: false
  }).catch(err => {
    console.warn("warhammer-dbc | promptNewSectorAtlas:", err);
    return null;
  });
}

export async function promptMapLabel() {
  return foundry.applications.api.DialogV2.prompt({
    classes: ["warhammer-dbc", "wh-sx-dlg"],
    window: { title: "Подпись на карте" },
    content: `<input type="text" name="t" placeholder="Туманность Скорби, Мальстрём…" autofocus/>`,
    ok: { callback: (_e, b) => b.form.elements.t.value.trim() },
    rejectClose: false
  }).catch(err => {
    console.warn("warhammer-dbc | promptMapLabel:", err);
    return null;
  });
}

export async function promptNewSystem() {
  return foundry.applications.api.DialogV2.prompt({
    classes: ["warhammer-dbc", "wh-sx-dlg"],
    window: { title: "Новая звёздная система" },
    content: `<input type="text" name="n" placeholder="Название системы" autofocus/><p class="sx-dlg-hint">Лист откроется — там «Генератор» заполнит систему.</p>`,
    ok: { callback: (_e, b) => b.form.elements.n.value.trim() },
    rejectClose: false
  }).catch(err => {
    console.warn("warhammer-dbc | promptNewSystem:", err);
    return null;
  });
}

export async function confirmDeleteContour(kind, name) {
  return foundry.applications.api.DialogV2.confirm({
    classes: ["warhammer-dbc", "wh-sx-dlg"],
    window: { title: "Удалить контур?" },
    content: `<p>Удалить ${kind === "sector" ? "сектор" : "субсектор"} «${esc(name || "")}» с карты? Системы и их субсектор не изменятся.</p>`,
    rejectClose: false
  }).catch(err => {
    console.warn("warhammer-dbc | confirmDeleteContour:", err);
    return false;
  });
}

export async function confirmResizeClipped(width, height, clippedCount) {
  return foundry.applications.api.DialogV2.confirm({
    classes: ["warhammer-dbc", "wh-sx-dlg"],
    window: { title: "Уменьшить размер карты?" },
    content: `<p>При размере <b>${width} × ${height}</b> часть элементов (${clippedCount}) окажется за пределами рамки. Продолжить? (Для сжатия без обрезки выберите «Пропорционально растянуть / сжать всё».)</p>`,
    rejectClose: false
  }).catch(err => {
    console.warn("warhammer-dbc | confirmResizeClipped:", err);
    return false;
  });
}

export async function confirmDeleteSector(name) {
  return foundry.applications.api.DialogV2.confirm({
    classes: ["warhammer-dbc", "wh-sx-dlg"],
    window: { title: "Удалить сектор из атласа?" },
    content: `<p>Удалить карту сектора «${esc(name || "")}»? Акторы звёздных систем и кораблей <b>не удаляются</b> и останутся в мире.</p>`,
    rejectClose: false
  }).catch(err => {
    console.warn("warhammer-dbc | confirmDeleteSector:", err);
    return false;
  });
}
