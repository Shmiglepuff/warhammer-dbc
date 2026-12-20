// module/apps/hacking/games/maze.mjs
// Рендерер мини-игры №5 «Канал Трассировки» (лабиринт курсором, касание стен = провал).

import { MAZE_E, MAZE_S, checkMazeSegmentCollision } from "../../../helpers/hacking-engines.mjs";
import { hackSfx } from "../audio.mjs";

export function mountMazeGame(stage, puzzle, api) {
  let active = false;
  let shieldsLeft = puzzle.shields || 0;
  let lastPt = null;
  let trail = [];
  let showGuideUntil = 0;
  let flashHitUntil = 0;
  let invulnUntil = 0;
  let rafId = null;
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
