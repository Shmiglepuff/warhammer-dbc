// module/apps/hacking/games/polarity.mjs
// Рендерер мини-игры №13 «Контур Полярностей» (+/- Lights Out с подсветкой соседей).

import { esc } from "../../../helpers/html.mjs";
import {
  applyPolarityClick,
  getPolarityHint,
  isPolaritySolved,
  polarityAffectedCells
} from "../../../helpers/hacking-engines-ext.mjs";
import { hackSfx } from "../audio.mjs";

const PAT_LABELS = { cross: "Крест (+)", diag: "Диагональ (×)", line: "Вся линия (┼)" };

export function mountPolarityGame(stage, puzzle, api) {
  let grid = puzzle.initialGrid.map(row => [...row]);
  const toggled = new Set();
  const zoneSet = new Set((puzzle.zoneCells || []).map(([r, c]) => `${r}:${c}`));
  let moves = 0;
  let hintKey = "";

  const render = () => {
    const goalText = puzzle.goal === "zone"
      ? "Переведите в «+» все отмеченные ячейки КОНТУРА"
      : "Переведите в единую полярность «+» всю схему";

    const cellsHtml = [];
    for (let r = 0; r < puzzle.size; r++) {
      for (let c = 0; c < puzzle.size; c++) {
        const val = grid[r][c];
        const k = `${r}:${c}`;
        const inZone = zoneSet.has(k);
        const isHint = k === hintKey;
        cellsHtml.push(`
          <button type="button"
            class="hk-pol-cell ${val > 0 ? "is-pos" : "is-neg"} ${inZone ? "is-zone" : ""} ${isHint ? "is-hint" : ""}"
            data-pol-r="${r}" data-pol-c="${c}">
            <span class="hk-pol-sign">${val > 0 ? "+" : "−"}</span>
            ${inZone ? '<em class="hk-pol-ztag">ЦЕЛЬ</em>' : ""}
          </button>
        `);
      }
    }

    stage.innerHTML = `
      <div class="hk-polarity">
        <div class="hk-subbar">
          <span class="hk-counter">ХОДЫ: <b>${moves}</b> / ${puzzle.maxMoves} <small>(мин. ${puzzle.minMoves})</small></span>
          <span class="hk-pol-badge">${esc(PAT_LABELS[puzzle.pattern] || "Крест (+)")}</span>
          <button type="button" class="hk-btn sm" data-pol-reset title="Сбросить схему в исходное состояние"><i class="fa-solid fa-rotate-left"></i> Сброс</button>
        </div>
        <div class="hk-pol-goal">${esc(goalText)}</div>
        <div class="hk-pol-grid" style="grid-template-columns: repeat(${puzzle.size}, minmax(0, 1fr))">
          ${cellsHtml.join("")}
        </div>
      </div>
    `;

    const clearHover = () => stage.querySelectorAll(".hk-pol-cell.is-aff").forEach(el => el.classList.remove("is-aff"));

    stage.querySelector("[data-pol-reset]")?.addEventListener("click", () => {
      if (api.isEnded()) return;
      grid = puzzle.initialGrid.map(row => [...row]);
      toggled.clear();
      hintKey = "";
      hackSfx.shift();
      render();
    });

    stage.querySelectorAll("[data-pol-r]").forEach(btn => {
      const r = Number(btn.dataset.polR);
      const c = Number(btn.dataset.polC);
      btn.addEventListener("mouseenter", () => {
        clearHover();
        for (const [rr, cc] of polarityAffectedCells(puzzle.size, r, c, puzzle.pattern)) {
          stage.querySelector(`[data-pol-r="${rr}"][data-pol-c="${cc}"]`)?.classList.add("is-aff");
        }
      });
      btn.addEventListener("mouseleave", clearHover);
      btn.addEventListener("click", () => {
        if (api.isEnded()) return;
        const k = `${r}:${c}`;
        grid = applyPolarityClick(grid, r, c, puzzle.pattern);
        if (toggled.has(k)) toggled.delete(k); else toggled.add(k);
        moves++;
        if (k === hintKey) hintKey = "";
        hackSfx.click();
        render();

        if (isPolaritySolved(puzzle, grid)) {
          api.finish(true, `Контур полярностей стабилизирован за ${moves} ходов (оптимум: ${puzzle.minMoves}).`);
          return;
        }
        if (moves >= puzzle.maxMoves) {
          api.addMistake();
          api.finish(false, `Исчерпан лимит переключений полярности (${moves}/${puzzle.maxMoves}).`);
        }
      });
    });
  };

  render();

  return {
    useHint() {
      if (api.isEnded()) return false;
      const h = getPolarityHint(puzzle, toggled);
      if (!h) return false;
      hintKey = `${h.r}:${h.c}`;
      hackSfx.hint();
      render();
      return true;
    },
    destroy() {}
  };
}
