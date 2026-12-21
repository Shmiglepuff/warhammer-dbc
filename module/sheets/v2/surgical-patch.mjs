// module/sheets/v2/surgical-patch.mjs
// ─────────────────────────────────────────────────────────────────────────────
//  Хирургические частичные обновления и сохранение фокуса/каретки/скролла
//  для всех 6 ApplicationV2-листов системы (character, ship, vehicle, horde,
//  starSystem, item). Исключает моргание и сброс фокуса при частых правках.
// ─────────────────────────────────────────────────────────────────────────────

const SCROLL_SELECTOR = [
  "[data-scroll-key]",
  ".sheet-body",
  ".skills-advance-scroll",
  ".horde-body",
  ".bcx-pane",
  ".shx-body",
  ".tab.active",
  ".window-content"
].join(", ");

const SAFE_SCALAR_PATHS = {
  character: new Set([
    "system.wounds.value",
    "system.notes"
  ]),
  ship: new Set([
    "system.hullIntegrity.value",
    "system.hull.value",
    "system.crew.population",
    "system.crew.morale",
    "system.supplies.value",
    "system.notes"
  ]),
  vehicle: new Set([
    "system.structure.value",
    "system.hull.value",
    "system.speed.current",
    "system.notes"
  ]),
  horde: new Set([
    "system.magnitude.value",
    "system.psychDamage",
    "system.notes"
  ]),
  starSystem: new Set([
    "system.notes"
  ]),
  item: new Set([
    "system.quantity",
    "system.magazineCur",
    "system.notes"
  ])
};

/** Разворачивает вложенный объект изменений в плоские пути вида `system.wounds.value`. */
export function flattenChangePaths(obj, prefix = "", out = {}) {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return out;
  for (const [k, v] of Object.entries(obj)) {
    if (k === "_id") continue;
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object" && !Array.isArray(v)) {
      flattenChangePaths(v, key, out);
    } else {
      out[key] = v;
    }
  }
  return out;
}

/**
 * Проверяет, можно ли безопасно пропатчить DOM листа на месте без полного рендера:
 * все изменённые ключи входят в белый список скалярных полей и не пересекают
 * критические пороги (0 ран / 0 структуры / 0 магнитуды / max).
 */
export function isSafeSurgicalChange(doc, changes) {
  if (!doc || !changes || typeof changes !== "object") return false;
  const kind = doc.documentName === "Item" ? "item" : doc.type;
  const allowed = SAFE_SCALAR_PATHS[kind];
  if (!allowed) return false;

  const flat = flattenChangePaths(changes);
  const keys = Object.keys(flat);
  if (!keys.length) return false;

  for (const k of keys) {
    if (!allowed.has(k)) return false;
  }

  // Пороговые страховки: при достижении 0 или максимума нужен полный рендер (криты/статусы/цвет полос).
  const sys = doc.system || {};
  if ("system.wounds.value" in flat) {
    const v = Number(flat["system.wounds.value"]);
    const max = Number(sys.wounds?.max) || 0;
    if (!Number.isFinite(v) || v <= 0 || (max > 0 && v >= max)) return false;
  }
  if ("system.hull.value" in flat) {
    const v = Number(flat["system.hull.value"]);
    const max = Number(sys.hull?.max) || 0;
    if (!Number.isFinite(v) || v <= 0 || (max > 0 && v >= max)) return false;
  }
  if ("system.hullIntegrity.value" in flat) {
    const v = Number(flat["system.hullIntegrity.value"]);
    const max = Number(sys.derived?.hullIntegrityMax ?? sys.hullIntegrity?.max) || 0;
    if (!Number.isFinite(v) || v <= 0 || (max > 0 && v >= max)) return false;
  }
  if ("system.structure.value" in flat) {
    const v = Number(flat["system.structure.value"]);
    const max = Number(sys.derived?.structureMax ?? sys.structure?.max) || 0;
    if (!Number.isFinite(v) || v <= 0 || (max > 0 && v >= max)) return false;
  }
  if ("system.magnitude.value" in flat) {
    const v = Number(flat["system.magnitude.value"]);
    const start = Number(sys.magnitude?.start) || 0;
    if (!Number.isFinite(v) || v <= 0 || (start > 0 && v >= start)) return false;
  }
  return true;
}

/** Применяет плоские скалярные изменения к уже смонтированному DOM листа (< 0.5 мс). */
export function applySurgicalDomPatch(root, doc, changes) {
  if (!root || typeof root.querySelectorAll !== "function") return false;
  const flat = flattenChangePaths(changes);
  const entries = Object.entries(flat);
  if (!entries.length) return false;

  const active = typeof document !== "undefined" ? document.activeElement : null;
  let patchedAny = false;

  for (const [path, rawVal] of entries) {
    const strVal = rawVal == null ? "" : String(rawVal);
    // 1) Инпуты/текстовые поля с name="system...." (не ломаем ввод, если пользователь сейчас печатает в этом поле)
    const inputs = root.querySelectorAll(`input[name="${path}"], textarea[name="${path}"], select[name="${path}"]`);
    for (const el of inputs) {
      if (el === active) { patchedAny = true; continue; }
      if (el.type === "checkbox") el.checked = Boolean(rawVal);
      else if (el.value !== strVal) el.value = strVal;
      patchedAny = true;
    }
    // 2) Текстовые/метрические индикаторы с явной привязкой data-vital-path
    const binds = root.querySelectorAll(`[data-vital-path="${path}"]`);
    for (const el of binds) {
      el.textContent = strVal;
      patchedAny = true;
    }
    // 3) Прогресс-бары с data-bar-path + data-bar-max-path
    const bars = root.querySelectorAll(`[data-bar-path="${path}"]`);
    for (const bar of bars) {
      const maxPath = bar.dataset?.barMaxPath || path.replace(/\.value$/, ".max");
      const maxVal = _readPath(doc, maxPath) || Number(bar.dataset?.barMax) || 1;
      const pct = Math.max(0, Math.min(100, Math.round((Number(rawVal) / Math.max(1, maxVal)) * 100)));
      bar.style.width = `${pct}%`;
      patchedAny = true;
    }
  }
  return patchedAny;
}

function _readPath(obj, dotPath) {
  if (!obj || !dotPath) return 0;
  let cur = obj;
  for (const part of String(dotPath).split(".")) {
    if (cur == null || typeof cur !== "object") return 0;
    cur = cur[part];
  }
  return Number(cur) || 0;
}

/** Снимает снимок активного фокуса, каретки и позиций прокрутки до перерисовки V2. */
export function captureSheetUiState(root) {
  if (!root || typeof root.querySelectorAll !== "function") return null;
  const scrolls = [];
  root.querySelectorAll(SCROLL_SELECTOR).forEach((el, idx) => {
    if (el.scrollTop > 0 || el.scrollLeft > 0) {
      const key = el.dataset?.scrollKey
        || (el.dataset?.tab ? `tab:${el.dataset.tab}` : "")
        || (el.id ? `id:${el.id}` : `idx:${idx}:${el.className}`);
      scrolls.push({ key, idx, top: el.scrollTop, left: el.scrollLeft });
    }
  });

  let focus = null;
  const active = typeof document !== "undefined" ? document.activeElement : null;
  if (active && root.contains(active) && (active.matches?.("input, textarea, select"))) {
    const tag = active.tagName.toLowerCase();
    focus = {
      tag,
      name: active.getAttribute("name") || "",
      id: active.id || "",
      itemId: active.dataset?.itemId || active.closest?.("[data-item-id]")?.dataset?.itemId || "",
      field: active.dataset?.field || "",
      selStart: typeof active.selectionStart === "number" ? active.selectionStart : null,
      selEnd: typeof active.selectionEnd === "number" ? active.selectionEnd : null
    };
  }
  return (scrolls.length || focus) ? { scrolls, focus } : null;
}

function _escAttr(val) {
  return String(val ?? "").replace(/["\\]/g, "\\$&");
}

function _escId(val) {
  const s = String(val ?? "");
  return globalThis.CSS?.escape ? globalThis.CSS.escape(s) : s.replace(/[^a-zA-Z0-9_-]/g, "\\$&");
}

/** Восстанавливает скролл и фокус с положением курсора после перерисовки V2. */
export function restoreSheetUiState(root, state) {
  if (!root || !state || typeof root.querySelectorAll !== "function") return;

  if (state.scrolls?.length) {
    const els = [...root.querySelectorAll(SCROLL_SELECTOR)];
    for (const s of state.scrolls) {
      let target = null;
      if (s.key.startsWith("tab:")) {
        const t = _escAttr(s.key.slice(4));
        target = root.querySelector(`.tab.active[data-tab="${t}"]`);
      } else if (s.key.startsWith("id:")) {
        target = root.querySelector(`#${_escId(s.key.slice(3))}`);
      } else if (!s.key.startsWith("idx:")) {
        target = root.querySelector(`[data-scroll-key="${_escAttr(s.key)}"]`);
      }
      if (!target) target = els[s.idx] || null;
      if (target) {
        target.scrollTop = s.top;
        target.scrollLeft = s.left;
      }
    }
  }

  if (state.focus) {
    const f = state.focus;
    let target = null;
    if (f.id) target = root.querySelector(`#${_escId(f.id)}`);
    if (!target && f.name && f.itemId) {
      target = root.querySelector(`[data-item-id="${_escAttr(f.itemId)}"] ${f.tag}[name="${_escAttr(f.name)}"]`);
    }
    if (!target && f.name) target = root.querySelector(`${f.tag}[name="${_escAttr(f.name)}"]`);
    if (!target && f.field && f.itemId) {
      target = root.querySelector(`[data-item-id="${_escAttr(f.itemId)}"] ${f.tag}[data-field="${_escAttr(f.field)}"]`);
    }
    if (target && !target.disabled && typeof target.focus === "function") {
      try {
        target.focus({ preventScroll: true });
        if (f.selStart != null && typeof target.setSelectionRange === "function" && target.type !== "number") {
          target.setSelectionRange(f.selStart, f.selEnd ?? f.selStart);
        }
      } catch { /* ignore focus errors on detached/non-selectable inputs */ }
    }
  }
}
