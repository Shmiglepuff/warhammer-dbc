// module/sheets/character/listeners/paths.mjs — слушатели листа персонажа (рефакторинг 2026-10-26)
// Вызывается из activateListeners как bindPaths.call(sheet, html) — `this` = лист.
import { grantPathGifts, rollLostChance } from "../../../constants/aeldari-path-engine.mjs";
import { AZURIANE_PATHS, PATH_GRADE_ORDER } from "../../../constants/aeldari-paths.mjs";
import { packDocs } from "../../../helpers/pack-cache.mjs";

export function bindPaths(html) {
  // ── Пути Аэльдари ───────────────────────────────────────────────────────
  const getPaths = () => {
    const v = this.actor.system.paths;
    if (Array.isArray(v)) return foundry.utils.deepClone(v);
    if (v && typeof v === "object") return Object.values(v);
    return [];
  };
  // ── Пути Аэльдари ──
  const savePathRows = arr => this.actor.update({ "system.paths": arr });
  // Переход на градацию: бросок «Заблудиться» за каждую новую ступень (кроме самой «Заблудившийся»)
  // и выдача навыков/талантов достигнутых градаций.
  const advancePath = async (arr, i, newGrade) => {
    const row = arr[i]; const old = PATH_GRADE_ORDER.indexOf(row.grade); const nw = PATH_GRADE_ORDER.indexOf(newGrade);
    row.grade = newGrade;
    await savePathRows(arr);
    if (nw > old) {
      for (let g = Math.max(old + 1, 0); g <= nw; g++) if (PATH_GRADE_ORDER[g] !== "lost") await rollLostChance(this.actor, row, PATH_GRADE_ORDER[g]);
      const r = await grantPathGifts(this.actor, row, packDocs);
      if (r.skills || r.talents) ui.notifications.info(`Путь «${AZURIANE_PATHS[row.key]?.label}»: выдано навыков ${r.skills}, талантов ${r.talents}.`);
      if (r.missing.length) ui.notifications.warn(`Не найдены в компендиуме: ${r.missing.join(", ")}`);
    }
  };
  html.find(".path-add-btn").click(async ev => {
    ev.preventDefault();
    const arr = getPaths();
    for (const r of arr) if (r.active !== false) r.active = false;   // новый Путь становится текущим
    arr.push({ key: "", grade: "", active: true, picks: { f: [], x: [] } });
    await savePathRows(arr);
  });
  html.find(".path-remove").click(async ev => {
    ev.preventDefault();
    const arr = getPaths();
    arr.splice(parseInt(ev.currentTarget.dataset.index), 1);
    await savePathRows(arr);
  });
  html.find(".path-sel").on("change", async ev => {
    ev.stopPropagation();
    const i = parseInt(ev.currentTarget.dataset.index); const arr = getPaths(); if (!arr[i]) return;
    arr[i].key = ev.currentTarget.value; arr[i].grade = ""; arr[i].picks = { f: [], x: [] };
    if (AZURIANE_PATHS[arr[i].key]) await advancePath(arr, i, "novice"); else await savePathRows(arr);
  });
  html.find("[data-pgrade]").on("click", async ev => {
    ev.preventDefault();
    const [i, g] = ev.currentTarget.dataset.pgrade.split(":"); const arr = getPaths(); if (!arr[+i]) return;
    if (arr[+i].grade === g) return;
    await advancePath(arr, +i, g);
  });
  html.find("[data-pactive]").on("click", async ev => {
    ev.preventDefault();
    const i = parseInt(ev.currentTarget.dataset.pactive); const arr = getPaths();
    const was = arr[i]?.active === true || (!arr.some(r => r.active !== undefined) && i === arr.length - 1);
    arr.forEach((r, n) => { r.active = n === i ? !was : false; });
    await savePathRows(arr);
  });
  html.find("[data-ppick]").on("change", async ev => {
    ev.stopPropagation();
    const [i, kind, slot] = ev.currentTarget.dataset.ppick.split(":"); const arr = getPaths(); if (!arr[+i]) return;
    const picks = arr[+i].picks ||= { f: [], x: [] }; (picks[kind] ||= [])[+slot] = ev.currentTarget.value;
    await savePathRows(arr);
  });
  html.find("[data-pgrant]").on("click", async ev => {
    ev.preventDefault();
    const row = getPaths()[parseInt(ev.currentTarget.dataset.pgrant)]; if (!row) return;
    const r = await grantPathGifts(this.actor, row, packDocs);
    ui.notifications.info(`Выдано навыков ${r.skills}, талантов ${r.talents}${r.missing.length ? ` · не найдены: ${r.missing.join(", ")}` : ""}.`);
  });
  html.find("[data-plost]").on("click", async ev => {
    ev.preventDefault();
    const row = getPaths()[parseInt(ev.currentTarget.dataset.plost)]; if (!row?.key) return;
    await rollLostChance(this.actor, row, row.grade || "novice");
  });

  // Сворачивание панели Путей (состояние держится между перерисовками)
  if (this._pathsOpen === false) {
    html.find(".paths-collapse").addClass("collapsed");
    html.find(".paths-toggle-btn").text("▸ Пути");
  }
  html.find(".paths-toggle-btn").click(ev => {
    ev.preventDefault();
    const nowOpen = this._pathsOpen === false; // был свёрнут → разворачиваем
    this._pathsOpen = nowOpen;
    html.find(".paths-collapse").toggleClass("collapsed", !nowOpen);
    ev.currentTarget.textContent = (nowOpen ? "▾" : "▸") + " Пути";
  });
}
