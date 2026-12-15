// module/apps/hacking/renderers-grid.mjs
// Интерактивные рендереры пространственных, матричных и тайминг-игр:
//   4) matrix   — «Матрица Байтов» (Cyberpunk 2077 Breach Protocol)
//   5) maze     — «Канал Трассировки» (лабиринт курсором, касание стен = провал)
//   6) signal   — «Маршрут Сигнала» (Helldivers 2 — колонки проводников A → B)
//   7) lockpick — «Отмычки и Затвор» (режимы «Тайминг штифтов» + «Скважина Skyrim»)

import { esc } from "../../helpers/html.mjs";
import {
  MAZE_E, MAZE_N, MAZE_S, MAZE_W,
  PIPE_E, PIPE_N, PIPE_S, PIPE_W,
  checkMazeSegmentCollision,
  createMatrixState,
  evaluateLockpickTiming,
  evaluateSkyrimTurn,
  rotateSignalCell,
  shiftSignalColumn,
  stepMatrixState,
  traceSignalFlow
} from "../../helpers/hacking-engines.mjs";
import { hackSfx } from "./audio.mjs";

// ── 4. Матрица байтов (Cyberpunk 2077 Breach Protocol) ───────────────────────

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

// ── 5. Лабиринт с курсором («Канал Трассировки») ─────────────────────────────

export function mountMazeGame(stage, puzzle, api) {
  let active = false;
  let shieldsLeft = puzzle.shields || 0;
  let lastPt = null;
  let trail = [];
  let showGuideUntil = 0;
  let flashHitUntil = 0;
  let invulnUntil = 0;
  let rafId = null;
  let skyMoveRafId = null;
  let destroyed = false;

  const centerOf = (r, c) => ({
    x: puzzle.pad + (c + 0.5) * puzzle.cellW,
    y: puzzle.pad + (r + 0.5) * puzzle.cellH
  });
  const startCenter = centerOf(puzzle.start.r, puzzle.start.c);
  const goalCenter = centerOf(puzzle.goal.r, puzzle.goal.c);
  const padRad = Math.max(8, Math.min(puzzle.cellW, puzzle.cellH) * 0.34);

  stage.innerHTML = `
    <div class="hk-maze">
      <div class="hk-subbar">
        <span class="hk-counter" data-mz-status>НАВЕДИТЕ И КЛИКНИТЕ НА <b>СТАРТ</b>, ЧТОБЫ НАЧАТЬ ТРАССИРОВКУ</span>
        ${shieldsLeft > 0 ? `<span class="hk-maze-shield" data-mz-shield><i class="fa-solid fa-shield"></i> Щит касания: <b>${shieldsLeft}</b></span>` : `<span class="hk-maze-strict"><i class="fa-solid fa-skull-crossbones"></i> КАСАНИЕ СТЕНЫ = СРЫВ</span>`}
      </div>
      <div class="hk-maze-wrap">
        <canvas class="hk-maze-canvas" width="${puzzle.width}" height="${puzzle.height}"></canvas>
      </div>
    </div>
  `;

  const canvas = stage.querySelector(".hk-maze-canvas");
  const statusEl = stage.querySelector("[data-mz-status]");
  const shieldEl = stage.querySelector("[data-mz-shield]");
  const ctx = canvas.getContext("2d");

  // Кэшируем CSS-цвета и предрендерим статичную сетку + стены с shadowBlur в 2 offscreen-холста (0 getComputedStyle и 0 shadowBlur стен в кадре).
  const readColors = () => {
    const cs = getComputedStyle(stage.closest(".hk-shell") || stage);
    return {
      fg: cs.getPropertyValue("--hk-fg").trim() || cs.getPropertyValue("--cs-acc").trim() || "#5bf0a8",
      bg: cs.getPropertyValue("--hk-well").trim() || cs.getPropertyValue("--cs-bg-0").trim() || "#060908",
      rim: cs.getPropertyValue("--cs-rim").trim() || "#c49c4e",
      accent: cs.getPropertyValue("--hk-accent").trim() || cs.getPropertyValue("--cs-acc-hi").trim() || "#b8ffdc",
      warn: cs.getPropertyValue("--hk-warn").trim() || cs.getPropertyValue("--wh-warn").trim() || "#f2b84b",
      danger: cs.getPropertyValue("--hk-danger").trim() || cs.getPropertyValue("--wh-fail").trim() || "#ff6b6b",
      fontNum: cs.getPropertyValue("--cs-f-num").trim() || '"WH Jura", "WH Cuprum", sans-serif'
    };
  };
  const col = readColors();

  const buildMazeLayer = (wallColor, blurPx) => {
    const off = document.createElement("canvas");
    off.width = puzzle.width;
    off.height = puzzle.height;
    const octx = off.getContext("2d");
    if (!octx) return null;
    octx.fillStyle = col.bg;
    octx.fillRect(0, 0, puzzle.width, puzzle.height);
    octx.strokeStyle = "rgba(255,255,255,0.035)";
    octx.lineWidth = 1;
    octx.beginPath();
    for (let x = puzzle.pad; x <= puzzle.width - puzzle.pad; x += puzzle.cellW) {
      octx.moveTo(x, puzzle.pad); octx.lineTo(x, puzzle.height - puzzle.pad);
    }
    for (let y = puzzle.pad; y <= puzzle.height - puzzle.pad; y += puzzle.cellH) {
      octx.moveTo(puzzle.pad, y); octx.lineTo(puzzle.width - puzzle.pad, y);
    }
    octx.stroke();
    octx.strokeStyle = wallColor;
    octx.shadowColor = wallColor;
    octx.shadowBlur = blurPx;
    octx.lineWidth = puzzle.wallHalf * 2;
    octx.lineCap = "square";
    const { pad, cellW, cellH, cols, rows, cells } = puzzle;
    octx.beginPath();
    octx.rect(pad, pad, cols * cellW, rows * cellH);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = pad + c * cellW;
        const y = pad + r * cellH;
        const m = cells[r][c];
        if (!(m & MAZE_E) && c < cols - 1) { octx.moveTo(x + cellW, y); octx.lineTo(x + cellW, y + cellH); }
        if (!(m & MAZE_S) && r < rows - 1) { octx.moveTo(x, y + cellH); octx.lineTo(x + cellW, y + cellH); }
      }
    }
    octx.stroke();
    return off;
  };
  const normalMazeLayer = buildMazeLayer(col.fg, 6);
  const hitMazeLayer = buildMazeLayer(col.danger, 12);

  const draw = () => {
    if (destroyed) return;
    if (document.hidden) {
      rafId = requestAnimationFrame(draw);
      return;
    }
    const now = performance.now();
    const flashing = now < flashHitUntil;
    const baseLayer = flashing ? hitMazeLayer : normalMazeLayer;
    if (baseLayer) {
      ctx.drawImage(baseLayer, 0, 0);
    } else {
      ctx.fillStyle = col.bg;
      ctx.fillRect(0, 0, puzzle.width, puzzle.height);
    }

    // Подсказка маршрута BFS (если активирована)
    if (now < showGuideUntil && puzzle.solution?.length > 1) {
      ctx.save();
      ctx.strokeStyle = col.warn;
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 3;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      puzzle.solution.forEach((pt, idx) => {
        const p = centerOf(pt.r, pt.c);
        if (idx === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.stroke();
      ctx.restore();
    }

    // Зона СТАРТ
    const pulse = 0.7 + 0.3 * Math.sin(now / 260);
    ctx.save();
    ctx.fillStyle = col.fg;
    ctx.globalAlpha = active ? 0.22 : 0.34 * pulse;
    ctx.beginPath(); ctx.arc(startCenter.x, startCenter.y, padRad, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = col.fg;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(startCenter.x, startCenter.y, padRad, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = col.accent;
    ctx.font = `bold 9px ${col.fontNum}`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("START", startCenter.x, startCenter.y);
    ctx.restore();

    // Зона ЯДРО (ФИНИШ)
    ctx.save();
    ctx.fillStyle = col.warn;
    ctx.globalAlpha = 0.28 + 0.16 * pulse;
    ctx.beginPath(); ctx.arc(goalCenter.x, goalCenter.y, padRad, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = col.warn;
    ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.arc(goalCenter.x, goalCenter.y, padRad, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = "#fff5d6";
    ctx.font = `bold 9px ${col.fontNum}`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("ЯДРО", goalCenter.x, goalCenter.y);
    ctx.restore();

    // След курсора
    if (trail.length > 1) {
      ctx.save();
      ctx.strokeStyle = col.accent;
      ctx.shadowColor = col.fg;
      ctx.shadowBlur = 8;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      trail.forEach((p, i) => { if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
      ctx.stroke();
      ctx.restore();
    }
    if (active && lastPt) {
      ctx.save();
      ctx.fillStyle = col.accent;
      ctx.shadowColor = col.fg;
      ctx.shadowBlur = 10;
      ctx.beginPath(); ctx.arc(lastPt.x, lastPt.y, puzzle.cursorRadius, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    // Режим «Туман / ограниченный обзор» вокруг курсора (если включён ГМом)
    if (puzzle.fog && now >= showGuideUntil) {
      const fx = active && lastPt ? lastPt.x : startCenter.x;
      const fy = active && lastPt ? lastPt.y : startCenter.y;
      const visRad = Math.max(58, Math.min(puzzle.cellW, puzzle.cellH) * 2.15);
      ctx.save();
      const grad = ctx.createRadialGradient(fx, fy, visRad * 0.45, fx, fy, visRad * 1.45);
      grad.addColorStop(0, "rgba(3, 6, 8, 0)");
      grad.addColorStop(0.65, "rgba(3, 6, 8, 0.72)");
      grad.addColorStop(1, "rgba(3, 6, 8, 0.96)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, puzzle.width, puzzle.height);
      // Ядро слабо просвечивает сквозь туман как маяк
      ctx.strokeStyle = col.warn;
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(goalCenter.x, goalCenter.y, padRad * 0.85, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }

    rafId = requestAnimationFrame(draw);
  };
  rafId = requestAnimationFrame(draw);

  let moveRafId = null;
  let pendingMoveEv = null;

  const toCanvasPt = (ev) => {
    const rect = canvas.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: (ev.clientX - rect.left) * (puzzle.width / rect.width),
      y: (ev.clientY - rect.top) * (puzzle.height / rect.height)
    };
  };

  const breach = (reason) => {
    const now = performance.now();
    if (now < invulnUntil) return;
    pendingMoveEv = null;
    if (shieldsLeft > 0) {
      shieldsLeft--;
      flashHitUntil = now + 450;
      invulnUntil = now + 700;
      active = false;
      trail = [];
      lastPt = null;
      hackSfx.bad();
      api.addMistake();
      if (shieldEl) shieldEl.innerHTML = `<i class="fa-solid fa-shield"></i> Щит касания: <b>${shieldsLeft}</b>`;
      if (statusEl) statusEl.innerHTML = `ЩИТ ПОГЛОТИЛ УДАР! Вернитесь на <b>СТАРТ</b> (щитов: ${shieldsLeft}).`;
      return;
    }
    active = false;
    flashHitUntil = now + 600;
    hackSfx.bad();
    api.finish(false, reason);
  };

  canvas.addEventListener("pointerdown", (ev) => {
    if (api.isEnded()) return;
    const pt = toCanvasPt(ev);
    if (!pt) return;
    if (!active && Math.hypot(pt.x - startCenter.x, pt.y - startCenter.y) <= padRad + 6) {
      active = true;
      lastPt = pt;
      trail = [pt];
      hackSfx.click();
      if (statusEl) statusEl.innerHTML = `ТРАССИРОВКА АКТИВНА — ведите курсор к <b>ЯДРУ</b>, не касаясь стен!`;
    }
  });

  const processPendingMove = () => {
    moveRafId = null;
    const ev = pendingMoveEv;
    pendingMoveEv = null;
    if (!ev || destroyed || !active || !lastPt || api.isEnded()) return;
    const pt = toCanvasPt(ev);
    if (!pt) return;
    const hit = checkMazeSegmentCollision(puzzle, lastPt.x, lastPt.y, pt.x, pt.y, puzzle.cursorRadius);
    if (hit.hit) {
      breach("Курсор коснулся защитной стены лабиринта — канал мгновенно разорван!");
      return;
    }
    lastPt = pt;
    trail.push(pt);
    if (trail.length > 180) trail.shift();
    if (Math.hypot(pt.x - goalCenter.x, pt.y - goalCenter.y) <= padRad + 2) {
      active = false;
      hackSfx.good();
      api.finish(true, `Канал трассировки (${puzzle.cols}×${puzzle.rows}) успешно доведён до Ядра.`);
    }
  };

  canvas.addEventListener("pointermove", (ev) => {
    if (!active || api.isEnded()) return;
    pendingMoveEv = { clientX: ev.clientX, clientY: ev.clientY };
    if (!moveRafId) moveRafId = requestAnimationFrame(processPendingMove);
  });

  canvas.addEventListener("pointerleave", () => {
    pendingMoveEv = null;
    if (active && !api.isEnded()) {
      breach("Курсор вышел за пределы защищённого канала трассировки!");
    }
  });

  return {
    useHint() {
      showGuideUntil = performance.now() + 2800;
      hackSfx.hint();
      return true;
    },
    destroy() {
      destroyed = true;
      pendingMoveEv = null;
      if (rafId) cancelAnimationFrame(rafId);
      if (moveRafId) cancelAnimationFrame(moveRafId);
    }
  };
}

// ── 6. Маршрут сигнала (Helldivers 2 Pipeline) ───────────────────────────────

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

// ── 7. Отмычки и Затвор (lockpick — Тайминг штифтов + Скважина Skyrim) ───────

function polarPt(cx, cy, r, deg) {
  const rad = (deg - 90) * Math.PI / 180;
  return [cx + r * Math.cos(rad), cy + r * Math.sin(rad)];
}

function arcPath(cx, cy, r, startDeg, endDeg) {
  const [x1, y1] = polarPt(cx, cy, r, startDeg);
  const [x2, y2] = polarPt(cx, cy, r, endDeg);
  const sweep = ((endDeg - startDeg) % 360 + 360) % 360;
  const large = sweep > 180 ? 1 : 0;
  return `M ${x1.toFixed(1)} ${y1.toFixed(1)} A ${r} ${r} 0 ${large} 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`;
}

export function mountLockpickGame(stage, puzzle, api) {
  let mode = puzzle.subMode === "skyrim" ? "skyrim" : "timing";
  let picksLeft = puzzle.picksMax;
  let pinIdx = 0;
  let tumblerIdx = 0;
  let needleDeg = 0;
  let lastFrame = performance.now();
  let rafId = null;
  let skyMoveRafId = null;
  let destroyed = false;

  // Состояние Skyrim-скважины
  let pickAngle = 90;       // 0..180°
  let cylTurnDeg = 0;       // 0..90°
  let pressingTurn = false;
  let pickHp = 100;         // прочность текущей отмычки
  let hintSector = null;    // [lo, hi] для подсказки в режиме Скважины
  let feedback = "";
  let feedbackTone = "";

  const pins = puzzle.pins.map(p => ({ ...p }));
  const tumblers = puzzle.skyrimTumblers.map(t => ({ ...t }));

  const buildShell = () => {
    const picksHtml = Array.from({ length: puzzle.picksMax }, (_, i) =>
      `<i class="fa-solid fa-key hk-pick-ico ${i < picksLeft ? "on" : "off"}"></i>`
    ).join("");

    const pinBars = (mode === "timing" ? pins : tumblers).map((p, i) => {
      const done = mode === "timing" ? p.locked : p.unlocked;
      const cur = (mode === "timing" ? pinIdx : tumblerIdx) === i;
      return `<div class="hk-lp-pin ${done ? "is-locked" : ""} ${cur ? "is-cur" : ""}"><span>${i + 1}</span><i></i></div>`;
    }).join("");

    const showModeSwitch = !puzzle.lockMode || puzzle.lockMode === "both";
    const modesHtml = showModeSwitch
      ? `<div class="hk-lp-modes">
          <button type="button" class="hk-lp-mode ${mode === "timing" ? "on" : ""}" data-lpmode="timing"><i class="fa-solid fa-stopwatch"></i> Тайминг штифтов</button>
          <button type="button" class="hk-lp-mode ${mode === "skyrim" ? "on" : ""}" data-lpmode="skyrim"><i class="fa-solid fa-lock-open"></i> Скважина (Skyrim)</button>
        </div>`
      : `<span class="hk-counter"><i class="fa-solid ${mode === "timing" ? "fa-stopwatch" : "fa-lock-open"}"></i> ${mode === "timing" ? "ТАЙМИНГ ШТИФТОВ" : "СКВАЖИНА (SKYRIM)"}</span>`;

    if (mode === "timing") {
      const curPin = pins[pinIdx] || pins[pins.length - 1];
      const greenArc = arcPath(110, 110, 78, curPin.targetDeg - curPin.halfDeg, curPin.targetDeg + curPin.halfDeg);
      const critArc = arcPath(110, 110, 78, curPin.targetDeg - curPin.halfDeg * 0.35, curPin.targetDeg + curPin.halfDeg * 0.35);

      stage.innerHTML = `
        <div class="hk-lockpick">
          <div class="hk-subbar">
            ${modesHtml}
            <span class="hk-picks" data-tooltip="Запас отмычек">ОТМЫЧКИ: ${picksHtml}</span>
          </div>
          <div class="hk-lp-pins">${pinBars}</div>
          <div class="hk-lp-dial-wrap">
            <svg viewBox="0 0 220 220" class="hk-lp-svg" data-lp-strike>
              <circle cx="110" cy="110" r="92" class="hk-lp-ring-out"/>
              <circle cx="110" cy="110" r="78" class="hk-lp-track"/>
              <path d="${greenArc}" class="hk-lp-sweet"/>
              <path d="${critArc}" class="hk-lp-crit"/>
              <circle cx="110" cy="110" r="44" class="hk-lp-core"/>
              <line x1="110" y1="110" x2="110" y2="26" class="hk-lp-needle" data-lp-needle/>
              <circle cx="110" cy="110" r="9" class="hk-lp-hub"/>
              <text x="110" y="136" class="hk-lp-lbl">ШТИФТ ${pinIdx + 1}/${pins.length}</text>
            </svg>
          </div>
          <div class="hk-lp-actions">
            <button type="button" class="hk-btn primary hk-lp-strike-btn" data-lp-strike><i class="fa-solid fa-bolt"></i> ЗАФИКСИРОВАТЬ ШТИФТ (Пробел / Клик)</button>
          </div>
          ${feedback ? `<div class="hk-inline-msg is-${feedbackTone}">${esc(feedback)}</div>` : ""}
        </div>
      `;

      stage.querySelectorAll("[data-lp-strike]").forEach(el => {
        el.addEventListener("click", () => strikeTiming());
      });
    } else {
      const hintArc = hintSector
        ? arcPath(110, 120, 86, hintSector[0] - 90, hintSector[1] - 90)
        : "";
      stage.innerHTML = `
        <div class="hk-lockpick">
          <div class="hk-subbar">
            ${modesHtml}
            <span class="hk-picks" data-tooltip="Запас отмычек">ОТМЫЧКИ: ${picksHtml}</span>
          </div>
          <div class="hk-lp-pins">${pinBars}</div>
          <div class="hk-lp-dial-wrap">
            <svg viewBox="0 0 220 200" class="hk-lp-svg is-skyrim" data-sky-svg>
              <path d="${arcPath(110, 120, 86, -90, 90)}" class="hk-lp-track"/>
              ${hintArc ? `<path d="${hintArc}" class="hk-lp-sweet"/>` : ""}
              <g data-sky-cyl transform="rotate(0 110 120)">
                <circle cx="110" cy="120" r="56" class="hk-lp-core"/>
                <rect x="103" y="92" width="14" height="54" rx="4" class="hk-lp-keyhole"/>
                <circle cx="110" cy="100" r="10" class="hk-lp-keyhole"/>
              </g>
              <g data-sky-pick transform="rotate(0 110 120)">
                <line x1="110" y1="120" x2="110" y2="28" class="hk-lp-pick-rod"/>
                <circle cx="110" cy="30" r="4" class="hk-lp-pick-tip"/>
              </g>
            </svg>
          </div>
          <div class="hk-sky-controls">
            <label class="hk-sky-slider-lbl">
              <span>Угол отмычки: <b data-sky-deg>${Math.round(pickAngle)}°</b> (мышь или A/D)</span>
              <input type="range" min="0" max="180" value="${Math.round(pickAngle)}" data-sky-range/>
            </label>
            <div class="hk-sky-hp"><span>Прочность отмычки</span><div class="hk-sky-bar"><i data-sky-hp style="width:${pickHp}%"></i></div></div>
            <button type="button" class="hk-btn primary hk-lp-strike-btn" data-sky-turn><i class="fa-solid fa-rotate-right"></i> ПОВЕРНУТЬ ЗАТВОР (удерживайте Пробел / ЛКМ)</button>
          </div>
          ${feedback ? `<div class="hk-inline-msg is-${feedbackTone}">${esc(feedback)}</div>` : ""}
        </div>
      `;

      const range = stage.querySelector("[data-sky-range]");
      const svgEl = stage.querySelector("[data-sky-svg]");
      if (skyMoveRafId) { cancelAnimationFrame(skyMoveRafId); skyMoveRafId = null; }
      let pendingSkyMove = null;
      range?.addEventListener("input", () => {
        if (!pressingTurn) pickAngle = Number(range.value) || 0;
      });
      svgEl?.addEventListener("pointermove", (ev) => {
        if (pressingTurn || api.isEnded()) return;
        pendingSkyMove = { clientX: ev.clientX, clientY: ev.clientY };
        if (skyMoveRafId) return;
        skyMoveRafId = requestAnimationFrame(() => {
          skyMoveRafId = null;
          const mv = pendingSkyMove;
          pendingSkyMove = null;
          if (!mv || destroyed || pressingTurn || api.isEnded()) return;
          const rect = svgEl.getBoundingClientRect();
          if (!rect || rect.width <= 0 || rect.height <= 0) return;
          const cx = rect.left + rect.width * 0.5;
          const cy = rect.top + rect.height * 0.6;
          const dx = mv.clientX - cx;
          const dy = mv.clientY - cy;
          if (dy > 20) return;
          const deg = Math.atan2(dx, -dy) * 180 / Math.PI + 90;
          pickAngle = Math.max(0, Math.min(180, deg));
          if (range) range.value = String(Math.round(pickAngle));
        });
      });
      const turnBtn = stage.querySelector("[data-sky-turn]");
      turnBtn?.addEventListener("pointerdown", (ev) => { ev.preventDefault(); pressingTurn = true; });
      const stopTurn = () => { pressingTurn = false; };
      turnBtn?.addEventListener("pointerup", stopTurn);
      turnBtn?.addEventListener("pointerleave", stopTurn);
    }

    stage.querySelectorAll("[data-lpmode]").forEach(btn => {
      btn.addEventListener("click", () => {
        const next = btn.dataset.lpmode;
        if (next === mode) return;
        mode = next;
        pressingTurn = false;
        cylTurnDeg = 0;
        feedback = "";
        hackSfx.click();
        buildShell();
      });
    });
  };

  const strikeTiming = () => {
    if (api.isEnded() || mode !== "timing") return;
    const curPin = pins[pinIdx];
    if (!curPin) return;
    const ev = evaluateLockpickTiming(needleDeg, curPin.targetDeg, curPin.halfDeg);
    if (ev.hit) {
      curPin.locked = true;
      hackSfx.pinLock();
      if (ev.perfect) {
        api.addTime(3);
        feedback = `ИДЕАЛЬНЫЙ ЩЕЛЧОК! Штифт ${pinIdx + 1} зафиксирован (+3 с).`;
      } else {
        feedback = `Штифт ${pinIdx + 1} зафиксирован.`;
      }
      feedbackTone = "ok";
      pinIdx++;
      if (pinIdx >= pins.length) {
        buildShell();
        api.finish(true, `Все ${pins.length} штифтов замка успешно вскрыты (отмычек осталось: ${picksLeft}).`);
        return;
      }
      buildShell();
    } else {
      picksLeft--;
      api.addMistake();
      hackSfx.bad();
      feedback = `СРЫВ! Отмычка сломана (осталось: ${picksLeft}).`;
      feedbackTone = "bad";
      if (picksLeft <= 0) {
        buildShell();
        api.finish(false, `Сломаны все отмычки (вскрыто ${pinIdx} из ${pins.length} штифтов).`);
        return;
      }
      buildShell();
    }
  };

  let lastRattle = 0;
  const tick = (now) => {
    if (destroyed) return;
    const dt = Math.min(0.05, Math.max(0, (now - lastFrame) / 1000));
    lastFrame = now;

    if (!api.isEnded()) {
      if (mode === "timing") {
        const curPin = pins[pinIdx];
        if (curPin) {
          needleDeg = (needleDeg + curPin.dir * curPin.speedDegPerSec * dt + 360) % 360;
          const needle = stage.querySelector("[data-lp-needle]");
          if (needle) needle.setAttribute("transform", `rotate(${needleDeg.toFixed(1)} 110 110)`);
        }
      } else {
        const curT = tumblers[tumblerIdx];
        if (curT) {
          const ev = evaluateSkyrimTurn(pickAngle, curT.sweetAngle, curT.tolerance);
          if (pressingTurn) {
            if (cylTurnDeg < ev.maxTurnDeg) {
              cylTurnDeg = Math.min(ev.maxTurnDeg, cylTurnDeg + 130 * dt);
            } else if (ev.unlocked && cylTurnDeg >= 89) {
              pressingTurn = false;
              curT.unlocked = true;
              cylTurnDeg = 0;
              hintSector = null;
              hackSfx.pinLock();
              tumblerIdx++;
              feedback = `Цилиндр ${tumblerIdx}/${tumblers.length} провернулся!`;
              feedbackTone = "ok";
              if (tumblerIdx >= tumblers.length) {
                buildShell();
                api.finish(true, `Замок вскрыт отмычкой (цилиндров: ${tumblers.length}, отмычек осталось: ${picksLeft}).`);
                return;
              }
              buildShell();
            } else {
              // Сопротивление: дрожь и износ отмычки
              pickHp = Math.max(0, pickHp - (52 + puzzle.level * 5) * dt);
              if (now - lastRattle > 130) { hackSfx.rattle(); lastRattle = now; }
              if (pickHp <= 0) {
                pressingTurn = false;
                cylTurnDeg = 0;
                picksLeft--;
                pickHp = 100;
                api.addMistake();
                hackSfx.bad();
                feedback = `Отмычка переломилась! Осталось отмычек: ${picksLeft}.`;
                feedbackTone = "bad";
                if (picksLeft <= 0) {
                  buildShell();
                  api.finish(false, `Все отмычки сломаны в скважине.`);
                  return;
                }
                buildShell();
              }
            }
          } else {
            cylTurnDeg = Math.max(0, cylTurnDeg - 190 * dt);
          }

          const shake = (pressingTurn && !ev.unlocked && cylTurnDeg >= ev.maxTurnDeg - 1)
            ? ((Math.sin(now * 0.08) * 2.5))
            : 0;
          const cyl = stage.querySelector("[data-sky-cyl]");
          const pk = stage.querySelector("[data-sky-pick]");
          const degEl = stage.querySelector("[data-sky-deg]");
          const hpEl = stage.querySelector("[data-sky-hp]");
          if (cyl) cyl.setAttribute("transform", `rotate(${(cylTurnDeg + shake).toFixed(1)} 110 120)`);
          if (pk) pk.setAttribute("transform", `rotate(${(pickAngle - 90 + shake * 1.3).toFixed(1)} 110 120)`);
          if (degEl) degEl.textContent = `${Math.round(pickAngle)}°`;
          if (hpEl) hpEl.style.width = `${Math.round(pickHp)}%`;
        }
      }
    }

    rafId = requestAnimationFrame(tick);
  };

  const onKeyDown = (ev) => {
    if (api.isEnded()) return;
    if (ev.target?.closest?.("input, textarea, select, [contenteditable]")) return;
    if (ev.code === "Space") {
      ev.preventDefault();
      if (mode === "timing") {
        if (!ev.repeat) strikeTiming();
      } else {
        pressingTurn = true;
      }
    } else if (mode === "skyrim" && !pressingTurn) {
      if (ev.key === "ArrowLeft" || ev.key === "a" || ev.key === "A") {
        ev.preventDefault();
        pickAngle = Math.max(0, pickAngle - 4);
        const r = stage.querySelector("[data-sky-range]");
        if (r) r.value = String(Math.round(pickAngle));
      } else if (ev.key === "ArrowRight" || ev.key === "d" || ev.key === "D") {
        ev.preventDefault();
        pickAngle = Math.min(180, pickAngle + 4);
        const r = stage.querySelector("[data-sky-range]");
        if (r) r.value = String(Math.round(pickAngle));
      }
    }
  };
  const onKeyUp = (ev) => {
    if (ev.code === "Space") pressingTurn = false;
  };
  const onBlur = () => { pressingTurn = false; };
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", onBlur);

  buildShell();
  rafId = requestAnimationFrame(tick);

  return {
    useHint() {
      if (mode === "timing") {
        const curPin = pins[pinIdx];
        if (!curPin) return false;
        curPin.halfDeg = Math.min(52, Math.round(curPin.halfDeg * 1.45));
        feedback = "Подсказка: зелёная зона текущего штифта расширена!";
        feedbackTone = "ok";
        hackSfx.hint();
        buildShell();
        return true;
      }
      const curT = tumblers[tumblerIdx];
      if (!curT) return false;
      const lo = Math.max(0, curT.sweetAngle - 20);
      const hi = Math.min(180, curT.sweetAngle + 20);
      hintSector = [lo, hi];
      feedback = `Подсказка: рабочая зона цилиндра около ${Math.round(lo)}°–${Math.round(hi)}°.`;
      feedbackTone = "ok";
      hackSfx.hint();
      buildShell();
      return true;
    },
    destroy() {
      destroyed = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (skyMoveRafId) cancelAnimationFrame(skyMoveRafId);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    }
  };
}
