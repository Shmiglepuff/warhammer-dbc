// module/boot/notes.mjs — выделено из warhammer-dbc.mjs (рефакторинг 2026-10-26)
import { registerHooks } from "../hooks.mjs";

// Заметки сцены: убираем серую подложку (по настройке) и держим название всегда видимым (по флагу).
function _whNoteAlways(note) {
  try { return !!note?.document?.getFlag?.("warhammer-dbc", "alwaysShowLabel"); } catch (e) { return false; }
}
// Включает постоянный показ названия и убирает обводку (stroke) у текста ярлыка.
// В PIXI v8/Foundry v14 strokeThickness может быть undefined, поэтому проверяем
// флаг _whStyled и реальную ширину stroke, чтобы не перерисовывать текстуру на каждый refreshNote.
function _whStyleLabel(note) {
  const t = note?.tooltip;
  if (!t) return;
  t.visible = true; t.renderable = true;
  if (!t.style || t._whStyled) return;
  const strokeW = typeof t.style.strokeThickness === "number"
    ? t.style.strokeThickness
    : (typeof t.style.stroke === "object" ? (t.style.stroke?.width ?? 0) : (t.style.stroke ? 1 : 0));
  const hasShadow = !!t.style.dropShadow;
  if (strokeW !== 0 || hasShadow) {
    if ("strokeThickness" in t.style) t.style.strokeThickness = 0;
    t.style.stroke = null;
    if (t.style.dropShadow !== undefined) t.style.dropShadow = false;
    try { t.updateText?.(false); } catch (e) {}   // принудительно перерисовать текст без обводки
  }
  t._whStyled = true;
}
Hooks.on("drawNote", (note) => {
  try {
    if (game.settings.get("warhammer-dbc", "hideNoteFrame")) {
      const ci = note.controlIcon;
      if (ci) {
        if (ci.bg) { try { ci.bg.clear(); } catch (e) {} ci.bg.visible = false; }
        if (ci.border) ci.border.visible = false;
      }
    }
    if (_whNoteAlways(note)) _whStyleLabel(note);
  } catch (e) {}
});
// Не прятать название при уводе курсора, если включено «всегда показывать».
Hooks.on("hoverNote", (note, hovered) => {
  try { if (!hovered && _whNoteAlways(note)) _whStyleLabel(note); } catch (e) {}
});
// Главное: после каждой перерисовки заметки заново включаем видимость названия и убираем обводку,
// иначе Foundry прячет ярлык (показ только при наведении) и возвращает stroke.
Hooks.on("refreshNote", (note) => {
  try { if (_whNoteAlways(note)) _whStyleLabel(note); } catch (e) {}
});
// При обновлении заметки перерисовываем её (чтобы галочка применилась сразу).
Hooks.on("updateNote", (doc) => {
  try { doc.object?.draw?.(); } catch (e) {}
});

// Добавляем в окно настройки заметки галочку «Всегда показывать название».
Hooks.on("renderNoteConfig", (app, html) => {
  try {
    const root = (html instanceof HTMLElement) ? html : (html?.[0] || html);
    if (!root || !root.querySelector) return;
    if (root.querySelector('[name="flags.warhammer-dbc.alwaysShowLabel"]')) return;
    const checked = app?.document?.getFlag?.("warhammer-dbc", "alwaysShowLabel") ? "checked" : "";
    const grp = document.createElement("div");
    grp.className = "form-group";
    grp.innerHTML = `<label>Всегда показывать название</label>
      <div class="form-fields"><input type="checkbox" name="flags.warhammer-dbc.alwaysShowLabel" ${checked}/></div>`;
    const form = root.querySelector("form") || root;
    const anchor = form.querySelector('[name="textAnchor"]')?.closest(".form-group");
    if (anchor) anchor.after(grp); else form.appendChild(grp);
    app.setPosition?.({ height: "auto" });
  } catch (e) { console.warn("warhammer-dbc | renderNoteConfig", e); }
});

// Регистрируем hooks
registerHooks();
