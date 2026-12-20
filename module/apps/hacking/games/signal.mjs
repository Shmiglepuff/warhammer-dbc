// module/apps/hacking/games/signal.mjs
// Рендерер мини-игры №6 «Маршрут Сигнала» (Helldivers 2 — колонки проводников A → B).

import {
  PIPE_E, PIPE_N, PIPE_S, PIPE_W,
  rotateSignalCell,
  shiftSignalColumn,
  traceSignalFlow
} from "../../../helpers/hacking-engines.mjs";
import { hackSfx } from "../audio.mjs";

function pipeSvg(mask, powered, isRotatable) {
  const segs = [];
  if (mask & PIPE_N) segs.push(`<line x1="25" y1="0" x2="25" y2="25"/>`);
  if (mask & PIPE_E) segs.push(`<line x1="25" y1="25" x2="50" y2="25"/>`);
  if (mask & PIPE_S) segs.push(`<line x1="25" y1="25" x2="25" y2="50"/>`);
  if (mask & PIPE_W) segs.push(`<line x1="0" y1="25" x2="25" y2="25"/>`);
  const node = mask ? `<circle cx="25" cy="25" r="${isRotatable ? 6.5 : 4.2}" class="hk-pipe-hub"/>` : "";
  const rotRing = isRotatable ? `<circle cx="25" cy="25" r="13" class="hk-pipe-rot"/>` : "";
  return `<svg viewBox="0 0 50 50" class="hk-pipe-svg ${powered ? "is-on" : ""}">${rotRing}<g class="hk-pipe-lines">${segs.join("")}</g>${node}</svg>`;
}

export function mountSignalGame(stage, initialPuzzle, api) {
  let puzzle = initialPuzzle;
  let selectedCol = puzzle.editableCols[0] ?? 0;
  let moves = 0;

  const checkWin = () => {
    const flow = traceSignalFlow(puzzle);
    if (flow.reachedExit) {
      hackSfx.good();
      render(flow);
      api.finish(true, `Сигнал проведён от входа A к выходу B за ${moves} переключений.`);
      return true;
    }
    if (puzzle.maxMoves > 0 && moves >= puzzle.maxMoves) {
      hackSfx.bad();
      render(flow);
      api.finish(false, `Перегрузка цепи: исчерпан лимит переключений (${moves}/${puzzle.maxMoves}).`);
      return true;
    }
    return false;
  };

  const render = (preFlow = null) => {
    const flow = preFlow || traceSignalFlow(puzzle);
    const editableSet = new Set(puzzle.editableCols);
    const rotSet = new Set(puzzle.rotatableCells || []);

    const colControlsTop = Array.from({ length: puzzle.cols }, (_, c) => {
      const ed = editableSet.has(c);
      return ed
        ? `<button type="button" class="hk-sig-arr ${selectedCol === c ? "is-sel" : ""}" data-scol="${c}" data-sdir="-1" title="Сдвинуть колонку ${c + 1} вверх (↑)">▲</button>`
        : `<span class="hk-sig-lock" title="Фиксированная колонка"><i class="fa-solid fa-lock"></i></span>`;
    }).join("");

    const colControlsBot = Array.from({ length: puzzle.cols }, (_, c) => {
      const ed = editableSet.has(c);
      return ed
        ? `<button type="button" class="hk-sig-arr ${selectedCol === c ? "is-sel" : ""}" data-scol="${c}" data-sdir="1" title="Сдвинуть колонку ${c + 1} вниз (↓)">▼</button>`
        : `<span class="hk-sig-lock-dot">•</span>`;
    }).join("");

    const rowsHtml = Array.from({ length: puzzle.rows }, (_, r) => {
      const isEntry = r === puzzle.entryRow;
      const isExit = r === puzzle.exitRow;
      const cells = Array.from({ length: puzzle.cols }, (_, c) => {
        const k = `${r}:${c}`;
        const ed = editableSet.has(c);
        const isRot = rotSet.has(k);
        const pwr = flow.powered.has(k);
        return `<button type="button"
          class="hk-sig-cell ${ed ? "is-ed" : "is-fixed"} ${selectedCol === c ? "is-selcol" : ""} ${pwr ? "is-on" : ""} ${isRot ? "is-rot" : ""}"
          data-sr="${r}" data-sc="${c}"
          title="${isRot ? "Реле: клик — повернуть 90°" : (ed ? "Клик — сдвинуть колонку вниз · колёсико — вверх/вниз" : "Зафиксированный сегмент")}">
          ${pipeSvg(puzzle.grid[r][c], pwr, isRot)}
        </button>`;
      }).join("");
      return `
        <div class="hk-sig-row">
          <span class="hk-sig-port in ${isEntry ? "active" : ""}">${isEntry ? "A ▶" : ""}</span>
          <div class="hk-sig-cells" style="--sg-c:${puzzle.cols}">${cells}</div>
          <span class="hk-sig-port out ${isExit ? (flow.reachedExit ? "done" : "active") : ""}">${isExit ? "▶ B" : ""}</span>
        </div>
      `;
    }).join("");

    const movesLow = puzzle.maxMoves > 0 && (puzzle.maxMoves - moves) <= 4;
    const movesLabel = puzzle.maxMoves > 0 ? `<b>${moves}</b> / ${puzzle.maxMoves}` : `<b>${moves}</b>`;
    stage.innerHTML = `
      <div class="hk-signal">
        <div class="hk-subbar">
          <span class="hk-counter ${movesLow ? "is-crit" : ""}">СИГНАЛ: <b>${Math.max(0, flow.maxCol + 1)}</b> / ${puzzle.cols} КОЛ. · ХОДОВ: ${movesLabel}</span>
          <span class="hk-sig-tip">▲/▼ или клавиши ←→ ↑↓ — сдвиг колонок${rotSet.size ? " · клик по голубому кольцу — поворот реле 90°" : ""}</span>
        </div>
        <div class="hk-sig-board ${puzzle.cols >= 8 ? "is-compact" : ""}">
          <div class="hk-sig-ctrl-row"><span class="hk-sig-sp"></span><div class="hk-sig-ctrls" style="--sg-c:${puzzle.cols}">${colControlsTop}</div><span class="hk-sig-sp"></span></div>
          ${rowsHtml}
          <div class="hk-sig-ctrl-row"><span class="hk-sig-sp"></span><div class="hk-sig-ctrls" style="--sg-c:${puzzle.cols}">${colControlsBot}</div><span class="hk-sig-sp"></span></div>
        </div>
      </div>
    `;

    stage.querySelectorAll("[data-scol][data-sdir]").forEach(btn => {
      btn.addEventListener("click", () => {
        if (api.isEnded()) return;
        const c = Number(btn.dataset.scol);
        const dir = Number(btn.dataset.sdir);
        selectedCol = c;
        moves++;
        puzzle = shiftSignalColumn(puzzle, c, dir);
        hackSfx.shift();
        if (!checkWin()) render();
      });
    });

    stage.querySelectorAll(".hk-sig-cell").forEach(btn => {
      const r = Number(btn.dataset.sr);
      const c = Number(btn.dataset.sc);
      btn.addEventListener("click", () => {
        if (api.isEnded()) return;
        if (rotSet.has(`${r}:${c}`)) {
          moves++;
          puzzle = rotateSignalCell(puzzle, r, c);
          hackSfx.click();
          if (!checkWin()) render();
        } else if (editableSet.has(c)) {
          selectedCol = c;
          moves++;
          puzzle = shiftSignalColumn(puzzle, c, 1);
          hackSfx.shift();
          if (!checkWin()) render();
        }
      });
      if (editableSet.has(c)) {
        btn.addEventListener("wheel", (ev) => {
          if (api.isEnded()) return;
          ev.preventDefault();
          selectedCol = c;
          moves++;
          puzzle = shiftSignalColumn(puzzle, c, ev.deltaY > 0 ? 1 : -1);
          hackSfx.shift();
          if (!checkWin()) render();
        }, { passive: false });
      }
    });
  };

  const onKeyDown = (ev) => {
    if (api.isEnded()) return;
    if (ev.target?.closest?.("input, textarea, select, [contenteditable]")) return;
    const eds = puzzle.editableCols;
    if (!eds.length) return;
    const curPos = Math.max(0, eds.indexOf(selectedCol));
    if (ev.key === "ArrowLeft" || ev.key === "a" || ev.key === "A") {
      ev.preventDefault();
      selectedCol = eds[(curPos - 1 + eds.length) % eds.length];
      hackSfx.click();
      render();
    } else if (ev.key === "ArrowRight" || ev.key === "d" || ev.key === "D") {
      ev.preventDefault();
      selectedCol = eds[(curPos + 1) % eds.length];
      hackSfx.click();
      render();
    } else if (ev.key === "ArrowUp" || ev.key === "w" || ev.key === "W") {
      ev.preventDefault();
      moves++;
      puzzle = shiftSignalColumn(puzzle, selectedCol, -1);
      hackSfx.shift();
      if (!checkWin()) render();
    } else if (ev.key === "ArrowDown" || ev.key === "s" || ev.key === "S") {
      ev.preventDefault();
      moves++;
      puzzle = shiftSignalColumn(puzzle, selectedCol, 1);
      hackSfx.shift();
      if (!checkWin()) render();
    }
  };
  window.addEventListener("keydown", onKeyDown);

  render();

  return {
    useHint() {
      // Находим первую рассогласованную редактируемую колонку и выравниваем её в точное решение
      const targetCol = puzzle.editableCols.find(c => (puzzle.colShifts[c] % puzzle.rows) !== 0);
      if (targetCol !== undefined) {
        const back = (puzzle.rows - (puzzle.colShifts[targetCol] % puzzle.rows)) % puzzle.rows;
        puzzle = shiftSignalColumn(puzzle, targetCol, back);
        // Также выравниваем возможные повёрнутые реле в этой колонке
        const nextGrid = puzzle.grid.map(r => [...r]);
        for (let r = 0; r < puzzle.rows; r++) nextGrid[r][targetCol] = puzzle.solvedMasks[r][targetCol];
        puzzle = {
          ...puzzle,
          grid: nextGrid,
          rotatableCells: (puzzle.rotatableCells || []).filter(k => Number(k.split(":")[1]) !== targetCol)
        };
        selectedCol = targetCol;
        hackSfx.hint();
        if (!checkWin()) render();
        return true;
      }
      // Если все колонки выровнены, докручиваем реле, дающее наибольший прогресс сигнала (пропуская ложные реле)
      const rotKeys = (puzzle.rotatableCells || []).filter(k => {
        const [rr, cc] = k.split(":").map(Number);
        return puzzle.grid[rr]?.[cc] !== puzzle.solvedMasks[rr]?.[cc];
      });
      if (rotKeys.length) {
        let bestKey = rotKeys[0];
        let bestScore = -1;
        for (const k of rotKeys) {
          const [rr, cc] = k.split(":").map(Number);
          const testGrid = puzzle.grid.map(r => [...r]);
          testGrid[rr][cc] = puzzle.solvedMasks[rr][cc];
          const tf = traceSignalFlow({ ...puzzle, grid: testGrid });
          const score = (tf.reachedExit ? 1000 : 0) + tf.maxCol * 10 + tf.powered.size;
          if (score > bestScore) { bestScore = score; bestKey = k; }
        }
        const [rr, cc] = bestKey.split(":").map(Number);
        const nextGrid = puzzle.grid.map(r => [...r]);
        nextGrid[rr][cc] = puzzle.solvedMasks[rr][cc];
        puzzle = { ...puzzle, grid: nextGrid, rotatableCells: (puzzle.rotatableCells || []).filter(k => k !== bestKey) };
        hackSfx.hint();
        if (!checkWin()) render();
        return true;
      }
      return false;
    },
    destroy() { window.removeEventListener("keydown", onKeyDown); }
  };
}
