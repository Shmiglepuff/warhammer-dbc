// module/boot/notes.mjs — выделено из warhammer-dbc.mjs (рефакторинг 2026-10-26)
// Заметки сцены: убираем серую подложку (по настройке) и держим название всегда видимым (по флагу).
function _whNoteAlways(note) {
  try { return !!note?.document?.getFlag?.("warhammer-dbc", "alwaysShowLabel"); } catch { return false; }
}
// Включает постоянный показ названия и убирает обводку (stroke) у текста ярлыка.
// В PIXI v8/Foundry v14 strokeThickness может быть undefined, а refreshNote может сбросить t.style —
// проверяем ссылку на t.style и реальное состояние stroke/dropShadow, чтобы переприменять стиль
// при сбросе Foundry, но не перерисовывать текстуру зря на каждый refreshNote.
function _whStyleLabel(note) {
  const t = note?.tooltip;
  if (!t) return;
  t.visible = true; t.renderable = true;
  if (!t.style) return;
  const strokeW = typeof t.style.strokeThickness === "number"
    ? t.style.strokeThickness
    : (typeof t.style.stroke === "object" ? (t.style.stroke?.width ?? 0) : (t.style.stroke ? 1 : 0));
  const hasShadow = !!t.style.dropShadow;
  if (t._whStyled && t._whStyledRef === t.style && strokeW === 0 && !hasShadow) return;
  if (strokeW !== 0 || hasShadow) {
    if ("strokeThickness" in t.style) t.style.strokeThickness = 0;
    else t.style.stroke = null; // PIXI 7 keeps a Color even for a zero-width stroke.
    if (t.style.dropShadow !== undefined) t.style.dropShadow = false;
    try { t.updateText?.(false); } catch (e) { console.warn("warhammer-dbc | note tooltip updateText:", e); }
  }
  t._whStyled = true;
  t._whStyledRef = t.style;
}
Hooks.on("drawNote", (note) => {
  try {
    if (game.settings.get("warhammer-dbc", "hideNoteFrame")) {
      const ci = note.controlIcon;
      if (ci) {
        if (ci.bg) { try { ci.bg.clear(); } catch (e) { console.warn("warhammer-dbc | note bg clear:", e); } ci.bg.visible = false; }
        if (ci.border) ci.border.visible = false;
      }
    }
    if (_whNoteAlways(note)) _whStyleLabel(note);
  } catch (e) { console.warn("warhammer-dbc | drawNote:", e); }
});
// Не прятать название при уводе курсора, если включено «всегда показывать».
Hooks.on("hoverNote", (note, hovered) => {
  try { if (!hovered && _whNoteAlways(note)) _whStyleLabel(note); } catch (e) { console.warn("warhammer-dbc | hoverNote:", e); }
});
// Главное: после каждой перерисовки заметки заново включаем видимость названия и убираем обводку,
// иначе Foundry прячет ярлык (показ только при наведении) и возвращает stroke.
Hooks.on("refreshNote", (note) => {
  try { if (_whNoteAlways(note)) _whStyleLabel(note); } catch (e) { console.warn("warhammer-dbc | refreshNote:", e); }
});
// При обновлении заметки перерисовываем её ТОЛЬКО при смене флага alwaysShowLabel (не на перетаскивании x/y).
Hooks.on("updateNote", (doc, changes) => {
  try {
    const wh = changes?.flags?.["warhammer-dbc"];
    const touched = Boolean(wh && ("alwaysShowLabel" in wh || "-=alwaysShowLabel" in wh));
    if (!touched) return;
    if (doc.object && _whNoteAlways(doc.object)) {
      _whStyleLabel(doc.object);
      return;
    }
    const res = doc.object?.draw?.();
    if (res && typeof res.catch === "function") {
      res.catch(e => console.warn("warhammer-dbc | updateNote draw:", e));
    }
  } catch (e) {
    console.warn("warhammer-dbc | updateNote draw:", e);
  }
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
