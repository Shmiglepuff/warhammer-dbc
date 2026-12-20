// module/apps/hacking/games/matrix.mjs
// Рендерер мини-игры №4 «Матрица Байтов» (Cyberpunk 2077 Breach Protocol).

import { esc } from "../../../helpers/html.mjs";
import { createMatrixState, stepMatrixState } from "../../../helpers/hacking-engines.mjs";
import { hackSfx } from "../audio.mjs";

export function mountMatrixGame(stage, puzzle, api) {
  let state = createMatrixState(puzzle);
  let hintCell = null; // "r:c"

  const render = () => {
    const bufSlots = Array.from({ length: puzzle.bufferSize }, (_, i) => {
      const val = state.buffer[i];
      const inPrefix = val != null && i >= state.buffer.length - state.prefixLen;
      return `<span class="hk-mx-buf ${val != null ? "filled" : ""} ${inPrefix ? "is-match" : ""}">${val ? esc(val) : "··"}</span>`;
    }).join("");

    const seqSlots = puzzle.targetSeq.map((b, i) =>
      `<span class="hk-mx-seq ${i < state.prefixLen ? "is-hit" : ""}">${esc(b)}</span>`
    ).join(`<i class="fa-solid fa-chevron-right hk-mx-arr"></i>`);

    const cellsHtml = puzzle.grid.map((row, r) => row.map((byte, c) => {
      const k = `${r}:${c}`;
      const used = state.used.has(k);
      const isActiveLine = state.status === "playing" && (
        (state.axis === "row" && r === state.activeIndex) ||
        (state.axis === "col" && c === state.activeIndex)
      );
      const canClick = isActiveLine && !used;
      const isHint = hintCell === k && canClick;
      return `<button type="button"
        class="hk-mx-cell ${isActiveLine ? "is-line" : ""} ${used ? "is-used" : ""} ${isHint ? "is-hint" : ""}"
        data-mr="${r}" data-mc="${c}" ${canClick ? "" : "disabled"}>
        <span>${used ? "██" : esc(byte)}</span>
      </button>`;
    }).join("")).join("");

    stage.innerHTML = `
      <div class="hk-matrix">
        <div class="hk-mx-top">
          <div class="hk-mx-panel">
            <div class="hk-mx-lbl">БУФЕР ВВОДА (${state.buffer.length}/${puzzle.bufferSize})</div>
            <div class="hk-mx-bufrow">${bufSlots}</div>
          </div>
          <div class="hk-mx-panel target">
            <div class="hk-mx-lbl">ЦЕЛЕВАЯ ЦЕПОЧКА</div>
            <div class="hk-mx-seqrow">${seqSlots}</div>
          </div>
        </div>
        <div class="hk-mx-body">
          <div class="hk-mx-grid ${puzzle.size >= 8 ? "is-dense" : ""}" style="--mx-n:${puzzle.size}">${cellsHtml}</div>
          <div class="hk-mx-aside">
            <div class="hk-mx-axis ${state.axis}">
              <i class="fa-solid ${state.axis === "row" ? "fa-arrows-left-right" : "fa-arrows-up-down"}"></i>
              <span>${state.axis === "row" ? `ВЫБОР ИЗ СТРОКИ ${state.activeIndex + 1}` : `ВЫБОР ИЗ СТОЛБЦА ${state.activeIndex + 1}`}</span>
            </div>
            <p class="hk-mx-note">Выбор чередуется: <b>строка → столбец → строка</b>. ${
              puzzle.leadIn > 0 && puzzle.bufferSize <= puzzle.targetSeq.length + puzzle.leadIn
                ? `Точный буфер (<b>${puzzle.leadIn}</b> транз.): <b>без права на лишний шаг!</b>`
                : `В запасе <b>${Math.max(0, puzzle.bufferSize - puzzle.targetSeq.length)}</b> транзитных слотов для выхода на нужную линию.`
            }</p>
          </div>
        </div>
      </div>
    `;

    stage.querySelectorAll(".hk-mx-cell:not([disabled])").forEach(btn => {
      btn.addEventListener("click", () => {
        if (api.isEnded()) return;
        const r = Number(btn.dataset.mr);
        const c = Number(btn.dataset.mc);
        const res = stepMatrixState(puzzle, state, r, c);
        if (!res.ok) return;
        hintCell = null;
        state = res.state;
        if (state.status === "won") {
          hackSfx.good();
          render();
          api.finish(true, `Последовательность [${puzzle.targetSeq.join(" ")}] загружена в буфер за ${state.buffer.length} ходов.`);
          return;
        }
        if (state.status === "lost") {
          hackSfx.bad();
          render();
          api.finish(false, `Буфер переполнен или нет доступного пути к цепочке [${puzzle.targetSeq.join(" ")}].`);
          return;
        }
        hackSfx.click();
        render();
      });
    });
  };

  render();

  return {
    useHint() {
      if (state.status !== "playing") return false;
      // Если игрок ещё идёт по solutionPath, подсказываем следующий шаг, иначе — любую подходящую ячейку активной линии
      const stepIdx = state.moves.length;
      const sol = puzzle.solutionPath?.[stepIdx];
      if (sol && ((state.axis === "row" && sol.r === state.activeIndex) || (state.axis === "col" && sol.c === state.activeIndex)) && !state.used.has(`${sol.r}:${sol.c}`)) {
        hintCell = `${sol.r}:${sol.c}`;
      } else {
        const wantByte = puzzle.targetSeq[state.prefixLen] || puzzle.targetSeq[0];
        for (let i = 0; i < puzzle.size; i++) {
          const r = state.axis === "row" ? state.activeIndex : i;
          const c = state.axis === "row" ? i : state.activeIndex;
          if (!state.used.has(`${r}:${c}`) && puzzle.grid[r][c] === wantByte) {
            hintCell = `${r}:${c}`;
            break;
          }
        }
      }
      if (!hintCell) return false;
      hackSfx.hint();
      render();
      return true;
    },
    destroy() {}
  };
}
