// module/apps/hacking/games/tune.mjs
// Рендерер мини-игры №12 «Вокс-Осциллограф» (HTML5 Canvas 60 FPS, offscreen grid, dirty-checked DOM, visibility-aware RAF).

import { esc } from "../../../helpers/html.mjs";
import { evaluateTuneMatch } from "../../../helpers/hacking-engines-ext.mjs";
import { clamp } from "../../../helpers/hacking/rng.mjs";
import { hackSfx } from "../audio.mjs";

function readTuneTheme(el) {
  const fallback = {
    bg: "#060908",
    acc: "#5bf0a8",
    accHi: "#b8ffdc",
    rim: "#c49c4e",
    ok: "#5ee39a",
    warn: "#f2b84b",
    fontNum: '"WH Jura", "WH Cuprum", sans-serif'
  };
  if (typeof getComputedStyle !== "function") return fallback;
  const target = el || (typeof document !== "undefined" ? document.documentElement : null);
  if (!target) return fallback;
  const cs = getComputedStyle(target);
  const rootCs = typeof document !== "undefined" && document.documentElement ? getComputedStyle(document.documentElement) : cs;
  const pick = (prop, fb) => cs.getPropertyValue(prop).trim() || rootCs.getPropertyValue(prop).trim() || fb;
  return {
    bg: pick("--cs-bg-0", fallback.bg),
    acc: pick("--cs-acc", fallback.acc),
    accHi: pick("--cs-acc-hi", fallback.accHi),
    rim: pick("--cs-rim", fallback.rim),
    ok: pick("--wh-ok", fallback.ok),
    warn: pick("--wh-warn", fallback.warn),
    fontNum: pick("--cs-f-num", fallback.fontNum)
  };
}

function buildGridOffscreen(W, H, theme) {
  const off = document.createElement("canvas");
  off.width = W;
  off.height = H;
  const octx = off.getContext?.("2d");
  if (!octx) return null;
  const midY = H / 2;
  octx.fillStyle = theme.bg;
  octx.fillRect(0, 0, W, H);
  octx.save();
  octx.globalAlpha = 0.14;
  octx.strokeStyle = theme.acc;
  octx.lineWidth = 1;
  octx.beginPath();
  for (let x = 0; x <= W; x += 40) {
    octx.moveTo(x + 0.5, 0); octx.lineTo(x + 0.5, H);
  }
  for (let y = 0; y <= H; y += 31) {
    octx.moveTo(0, y + 0.5); octx.lineTo(W, y + 0.5);
  }
  octx.stroke();
  octx.globalAlpha = 0.28;
  octx.strokeStyle = theme.rim;
  octx.beginPath();
  octx.moveTo(0, midY); octx.lineTo(W, midY);
  octx.stroke();
  octx.restore();
  return off;
}

export function mountTuneGame(stage, puzzle, api) {
  const values = puzzle.channels.map(c => c.startVal);
  const heldKeys = new Set();
  const isStaged = puzzle.mode === "staged";
  const stageLocked = puzzle.channels.map(() => false);
  let activeStageIdx = 0;
  let stageHold = 0;
  const stageHoldSec = Math.max(1.2, (puzzle.holdSec || 5) / Math.max(1, puzzle.channels.length));

  let progress = 0;
  let destroyed = false;
  let rafId = null;
  let startTs = performance.now();
  let lastTs = startTs;
  let hiddenAt = 0;
  let wasLocked = false;
  let wasWarning = false;

  const keyHints = ["A / D", "W / S", "Q / E"];

  stage.innerHTML = `
    <div class="hk-tune">
      <div class="hk-subbar">
        <span class="hk-counter">СИНХРОНИЗАЦИЯ: <b data-tn-match>0%</b></span>
        <span class="hk-tn-badge" data-tn-lock>ПОИСК КАНАЛА…</span>
        <span class="hk-counter">РАСШИФРОВКА: <b data-tn-pct>0%</b></span>
      </div>

      <div class="hk-tn-warn" data-tn-warn>
        <span class="hk-tn-wtxt" data-tn-wtxt>${isStaged
          ? `Поэтапная фиксация: настройте канал «${esc(puzzle.channels[0]?.label || "")}»`
          : "Поочерёдный дрейф: в каждый момент смещается только один канал."}</span>
        <span class="hk-tn-wbar"><i data-tn-wfill style="width:0%"></i></span>
      </div>

      <div class="hk-tn-scope-wrap">
        <canvas class="hk-tn-canvas" data-tn-canvas width="640" height="186"></canvas>
      </div>

      <div class="hk-tn-readout">
        <div class="hk-tn-bar"><i data-tn-bar style="width:0%"></i></div>
        <div class="hk-tn-msg" data-tn-msg></div>
      </div>

      <div class="hk-tn-controls">
        ${puzzle.channels.map((ch, i) => `
          <div class="hk-tn-ch" data-tn-ch="${i}">
            <div class="hk-tn-ch-head">
              <span>${esc(ch.label)} <small>[${keyHints[i] || ""}]</small></span>
              <span class="hk-tn-ch-right">
                <span class="hk-tn-state" data-tn-state="${i}">—</span>
                <span class="hk-tn-val"><i class="hk-tn-led" data-tn-led="${i}"></i> <b data-tn-val="${i}">${ch.startVal}</b> ${esc(ch.unit)}</span>
              </span>
            </div>
            <input type="range" min="0" max="100" step="0.5" value="${ch.startVal}" data-tn-slider="${i}"/>
          </div>
        `).join("")}
      </div>
    </div>
  `;

  const canvas = stage.querySelector("[data-tn-canvas]");
  const ctx = canvas?.getContext?.("2d");
  const theme = readTuneTheme(canvas || stage);
  const gridLayer = canvas ? buildGridOffscreen(canvas.width, canvas.height, theme) : null;
  const matchEl = stage.querySelector("[data-tn-match]");
  const lockEl = stage.querySelector("[data-tn-lock]");
  const pctEl = stage.querySelector("[data-tn-pct]");
  const barEl = stage.querySelector("[data-tn-bar]");
  const msgEl = stage.querySelector("[data-tn-msg]");
  const warnBox = stage.querySelector("[data-tn-warn]");
  const warnTxt = stage.querySelector("[data-tn-wtxt]");
  const warnFill = stage.querySelector("[data-tn-wfill]");

  const chCards = puzzle.channels.map((_, i) => stage.querySelector(`[data-tn-ch="${i}"]`));
  const stateEls = puzzle.channels.map((_, i) => stage.querySelector(`[data-tn-state="${i}"]`));
  const sliders = puzzle.channels.map((_, i) => stage.querySelector(`[data-tn-slider="${i}"]`));
  const valEls = puzzle.channels.map((_, i) => stage.querySelector(`[data-tn-val="${i}"]`));
  const ledEls = puzzle.channels.map((_, i) => stage.querySelector(`[data-tn-led="${i}"]`));

  // Кэш прошлых значений DOM для dirty-check (нулевые лишние записи на неизменных кадрах)
  const domCache = {
    warnCls: "",
    warnTxt: "",
    warnW: "0%",
    matchTxt: "",
    lockTxt: "",
    lockOn: null,
    pctTxt: "",
    barW: "0%",
    msgTxt: "",
    cardCls: puzzle.channels.map(() => ""),
    stateTxt: puzzle.channels.map(() => "—"),
    valTxt: puzzle.channels.map(c => String(Math.round(c.startVal))),
    disabled: puzzle.channels.map(() => false),
    ledOn: puzzle.channels.map(() => false)
  };

  sliders.forEach((sl, i) => {
    sl?.addEventListener("input", () => {
      if (isStaged && i !== activeStageIdx) return;
      values[i] = Number(sl.value);
      const txt = String(Math.round(values[i]));
      if (valEls[i] && domCache.valTxt[i] !== txt) {
        domCache.valTxt[i] = txt;
        valEls[i].textContent = txt;
      }
    });
  });

  const onKeyDown = (ev) => {
    if (api.isEnded()) return;
    if (ev.target?.closest?.("input, textarea, select, [contenteditable]")) return;
    const k = ev.key.toLowerCase();
    if (["a", "d", "w", "s", "q", "e", "arrowleft", "arrowright", "arrowup", "arrowdown"].includes(k)) {
      heldKeys.add(k);
    }
  };
  const onKeyUp = (ev) => heldKeys.delete(ev.key.toLowerCase());
  const onBlur = () => heldKeys.clear();
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  window.addEventListener("blur", onBlur);

  const drawWave = (elapsedSec, evalRes) => {
    if (!ctx || !canvas) return;
    const W = canvas.width;
    const H = canvas.height;
    const midY = H / 2;

    if (gridLayer) {
      ctx.drawImage(gridLayer, 0, 0);
    } else {
      ctx.fillStyle = theme.bg;
      ctx.fillRect(0, 0, W, H);
    }

    const tFreq = 1.4 + (evalRes.targets[0] / 100) * 5.2;
    const tAmp = 20 + ((evalRes.targets[1] ?? 55) / 100) * 54;
    const tPhase = ((evalRes.targets[2] ?? 50) / 100) * Math.PI * 2;

    const pFreq = 1.4 + (values[0] / 100) * 5.2;
    const pAmp = 20 + ((values[1] ?? 55) / 100) * 54;
    const pPhase = ((values[2] ?? 50) / 100) * Math.PI * 2;

    // Целевая волна (семантика темы)
    ctx.save();
    ctx.strokeStyle = evalRes.locked ? theme.ok : theme.warn;
    ctx.globalAlpha = evalRes.locked ? 0.5 : (evalRes.warning ? 0.96 : 0.85);
    ctx.lineWidth = 2.4;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    for (let x = 0; x <= W; x += 4) {
      const u = (x / W) * Math.PI * 2;
      const y = midY + Math.sin(u * tFreq + tPhase + elapsedSec * 1.8) * tAmp;
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();

    // Волна игрока (акцент темы, с шумом при расстройке)
    const noiseAmp = (1 - evalRes.match) * 14;
    ctx.save();
    ctx.strokeStyle = evalRes.locked ? theme.ok : theme.accHi;
    ctx.lineWidth = evalRes.locked ? 3.2 : 2.2;
    ctx.shadowColor = evalRes.locked ? theme.ok : theme.acc;
    ctx.shadowBlur = evalRes.locked ? 14 : 6;
    ctx.beginPath();
    for (let x = 0; x <= W; x += 3) {
      const u = (x / W) * Math.PI * 2;
      const noise = noiseAmp > 0.8 ? (Math.sin(x * 0.73 + elapsedSec * 41) * Math.cos(x * 0.31 - elapsedSec * 23)) * noiseAmp : 0;
      const y = midY + Math.sin(u * pFreq + pPhase + elapsedSec * 1.8) * pAmp + noise;
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.font = `700 11px ${theme.fontNum}`;
    let hudText = "";
    let hudCol = theme.accHi;
    if (isStaged) {
      const ch = puzzle.channels[activeStageIdx];
      hudText = ch ? `ЭТАП ${activeStageIdx + 1}/${puzzle.channels.length}: ${ch.label.toUpperCase()}` : "СИГНАЛ ЗАФИКСИРОВАН";
    } else if (evalRes.warning) {
      const nxt = puzzle.channels[evalRes.nextDriftIdx];
      hudText = `⚠ СДВИГ «${nxt?.label || ""}» ЧЕРЕЗ ${evalRes.warnLeftSec.toFixed(1)}с`;
      hudCol = theme.warn;
    } else if (evalRes.driftIdx >= 0) {
      const cur = puzzle.channels[evalRes.driftIdx];
      hudText = `⚡ ДРЕЙФУЕТ: ${cur?.label || ""}`;
      hudCol = theme.acc;
    }
    if (hudText) {
      ctx.globalAlpha = 0.84;
      ctx.fillStyle = theme.bg;
      ctx.fillRect(8, 8, Math.min(W - 16, hudText.length * 7.4 + 16), 20);
      ctx.globalAlpha = 1;
      ctx.fillStyle = hudCol;
      ctx.fillText(hudText, 15, 22);
    }
    ctx.restore();
  };

  const renderMessage = (pct) => {
    if (!msgEl) return;
    const raw = puzzle.message;
    const revealed = Math.floor((pct / 100) * raw.length);
    const glyphs = "#%*+=01:?/";
    let out = "";
    for (let i = 0; i < raw.length; i++) {
      if (i < revealed || raw[i] === " ") out += raw[i];
      else out += glyphs[(i * 7 + Math.floor(pct)) % glyphs.length];
    }
    if (domCache.msgTxt !== out) {
      domCache.msgTxt = out;
      msgEl.textContent = out;
    }
  };

  const step = (now) => {
    if (destroyed || api.isEnded()) { rafId = null; return; }
    if (document.hidden) {
      rafId = null;
      if (!hiddenAt) hiddenAt = now;
      return;
    }
    const dt = Math.min(0.1, Math.max(0.004, (now - lastTs) / 1000));
    lastTs = now;
    const elapsedSec = (now - startTs) / 1000;

    // Клавиатурное управление ползунками
    const speed = 44 * dt;
    const move = (idx, dir) => {
      if (idx >= values.length) return;
      if (isStaged && idx !== activeStageIdx) return;
      values[idx] = clamp(values[idx] + dir * speed, 0, 100);
      if (sliders[idx]) sliders[idx].value = String(values[idx]);
      const txt = String(Math.round(values[idx]));
      if (valEls[idx] && domCache.valTxt[idx] !== txt) {
        domCache.valTxt[idx] = txt;
        valEls[idx].textContent = txt;
      }
    };
    if (heldKeys.has("a") || heldKeys.has("arrowleft")) move(isStaged ? activeStageIdx : 0, -1);
    if (heldKeys.has("d") || heldKeys.has("arrowright")) move(isStaged ? activeStageIdx : 0, 1);
    if (heldKeys.has("s") || heldKeys.has("arrowdown")) move(1, -1);
    if (heldKeys.has("w") || heldKeys.has("arrowup")) move(1, 1);
    if (heldKeys.has("q")) move(2, -1);
    if (heldKeys.has("e")) move(2, 1);

    const evalRes = evaluateTuneMatch(puzzle, values, elapsedSec);

    if (isStaged) {
      const curMatch = evalRes.channelMatches[activeStageIdx];
      if (curMatch?.inBand) {
        if (!wasLocked) { hackSfx.click(); wasLocked = true; }
        stageHold = Math.min(stageHoldSec, stageHold + dt);
        if (stageHold >= stageHoldSec) {
          values[activeStageIdx] = evalRes.targets[activeStageIdx];
          if (sliders[activeStageIdx]) sliders[activeStageIdx].value = String(values[activeStageIdx]);
          stageLocked[activeStageIdx] = true;
          stageHold = 0;
          wasLocked = false;
          hackSfx.pinLock();
          activeStageIdx++;
        }
      } else {
        wasLocked = false;
        stageHold = Math.max(0, stageHold - dt * 0.4);
      }
      const doneCnt = stageLocked.filter(Boolean).length;
      progress = clamp(((doneCnt + (stageHold / stageHoldSec)) / Math.max(1, puzzle.channels.length)) * 100, 0, 100);

      if (warnBox && warnTxt && warnFill) {
        const ch = puzzle.channels[activeStageIdx];
        const nextCls = "hk-tn-warn is-staged";
        const pctHold = Math.round((stageHold / stageHoldSec) * 100);
        const nextTxt = ch
          ? `Этап ${activeStageIdx + 1}/${puzzle.channels.length}: удерживайте «${ch.label}» в целевой полосе (${pctHold}%)`
          : "Все каналы зафиксированы!";
        const nextW = `${pctHold}%`;
        if (domCache.warnCls !== nextCls) { domCache.warnCls = nextCls; warnBox.className = nextCls; }
        if (domCache.warnTxt !== nextTxt) { domCache.warnTxt = nextTxt; warnTxt.textContent = nextTxt; }
        if (domCache.warnW !== nextW) { domCache.warnW = nextW; warnFill.style.width = nextW; }
      }
      chCards.forEach((card, i) => {
        const isDone = stageLocked[i];
        const isCur = i === activeStageIdx;
        const nextCardCls = `hk-tn-ch${isCur ? " is-drift" : ""}${isDone ? " is-stable" : ""}${!isDone && !isCur ? " is-next" : ""}`;
        if (card && domCache.cardCls[i] !== nextCardCls) { domCache.cardCls[i] = nextCardCls; card.className = nextCardCls; }
        const nextDis = !isCur;
        if (sliders[i] && domCache.disabled[i] !== nextDis) { domCache.disabled[i] = nextDis; sliders[i].disabled = nextDis; }
        const nextSt = isDone ? "🔒 ЗАФИКСИРОВАН" : (isCur ? "⚡ НАСТРОЙКА" : "⏳ ОЖИДАНИЕ");
        if (stateEls[i] && domCache.stateTxt[i] !== nextSt) { domCache.stateTxt[i] = nextSt; stateEls[i].textContent = nextSt; }
      });
    } else {
      if (evalRes.warning && !wasWarning) hackSfx.shift();
      wasWarning = Boolean(evalRes.warning);

      if (evalRes.locked) {
        if (!wasLocked) { hackSfx.pinLock(); wasLocked = true; }
        progress = Math.min(100, progress + (100 / puzzle.holdSec) * dt);
      } else {
        wasLocked = false;
        progress = Math.max(0, progress - (100 / puzzle.holdSec) * puzzle.decayRate * dt);
      }

      if (warnBox && warnTxt && warnFill) {
        let nextCls;
        let nextTxt;
        let nextW;
        if (evalRes.warning) {
          const nxt = puzzle.channels[evalRes.nextDriftIdx];
          const pctW = clamp((evalRes.warnLeftSec / Math.max(0.2, puzzle.warnSec)) * 100, 0, 100);
          nextCls = "hk-tn-warn is-alert";
          nextTxt = `⚠ ВНИМАНИЕ: скоро начнёт смещаться «${nxt?.label || ""}» — через ${evalRes.warnLeftSec.toFixed(1)} с (все каналы заморожены)`;
          nextW = `${pctW.toFixed(1)}%`;
        } else {
          const cur = puzzle.channels[evalRes.driftIdx];
          const nxt = puzzle.channels[evalRes.nextDriftIdx];
          nextCls = "hk-tn-warn is-active";
          nextTxt = `⚡ Сейчас дрейфует: «${cur?.label || ""}» · остальные стабильны · далее: ${nxt?.label || ""}`;
          nextW = "0%";
        }
        if (domCache.warnCls !== nextCls) { domCache.warnCls = nextCls; warnBox.className = nextCls; }
        if (domCache.warnTxt !== nextTxt) { domCache.warnTxt = nextTxt; warnTxt.textContent = nextTxt; }
        if (domCache.warnW !== nextW) { domCache.warnW = nextW; warnFill.style.width = nextW; }
      }

      chCards.forEach((card, i) => {
        const isDrifting = !evalRes.warning && evalRes.driftIdx === i;
        const isNext = evalRes.warning && evalRes.nextDriftIdx === i;
        const isStable = !isDrifting && !isNext;
        const nextCardCls = `hk-tn-ch${isDrifting ? " is-drift" : ""}${isNext ? " is-next" : ""}${isStable ? " is-stable" : ""}`;
        if (card && domCache.cardCls[i] !== nextCardCls) { domCache.cardCls[i] = nextCardCls; card.className = nextCardCls; }
        const nextSt = isDrifting ? "⚡ ДРЕЙФ" : (isNext ? `⚠ ${evalRes.warnLeftSec.toFixed(1)}с` : "🔒 СТАБ.");
        if (stateEls[i] && domCache.stateTxt[i] !== nextSt) { domCache.stateTxt[i] = nextSt; stateEls[i].textContent = nextSt; }
      });
    }

    drawWave(elapsedSec, evalRes);

    const nextMatchTxt = `${Math.round(evalRes.match * 100)}%`;
    if (matchEl && domCache.matchTxt !== nextMatchTxt) { domCache.matchTxt = nextMatchTxt; matchEl.textContent = nextMatchTxt; }
    if (lockEl) {
      const isOkLock = isStaged ? Boolean(evalRes.channelMatches[activeStageIdx]?.inBand) : evalRes.locked;
      const nextLockTxt = isOkLock ? "ЗАХВАТ СИГНАЛА ●" : (evalRes.warning ? "ПАУЗА · СМЕНА КАНАЛА" : "ПОДСТРОЙКА");
      if (domCache.lockTxt !== nextLockTxt) { domCache.lockTxt = nextLockTxt; lockEl.textContent = nextLockTxt; }
      if (domCache.lockOn !== isOkLock) { domCache.lockOn = isOkLock; lockEl.classList.toggle("is-locked", isOkLock); }
    }
    const nextPctTxt = `${Math.round(progress)}%`;
    if (pctEl && domCache.pctTxt !== nextPctTxt) { domCache.pctTxt = nextPctTxt; pctEl.textContent = nextPctTxt; }
    const nextBarW = `${progress.toFixed(1)}%`;
    if (barEl && domCache.barW !== nextBarW) { domCache.barW = nextBarW; barEl.style.width = nextBarW; }
    ledEls.forEach((led, i) => {
      const on = Boolean(stageLocked[i] || evalRes.channelMatches[i]?.inBand);
      if (led && domCache.ledOn[i] !== on) { domCache.ledOn[i] = on; led.classList.toggle("is-on", on); }
    });
    renderMessage(progress);

    if (progress >= 100 || (isStaged && activeStageIdx >= puzzle.channels.length)) {
      rafId = null;
      api.finish(true, `Передача расшифрована: «${puzzle.message}».`);
      return;
    }
    rafId = requestAnimationFrame(step);
  };

  const onVisibilityChange = () => {
    if (destroyed || api.isEnded()) return;
    if (document.hidden) {
      heldKeys.clear();
      if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
      if (!hiddenAt) hiddenAt = performance.now();
    } else {
      if (hiddenAt) {
        startTs += Math.max(0, performance.now() - hiddenAt);
        lastTs = performance.now();
        hiddenAt = 0;
      }
      if (!rafId) rafId = requestAnimationFrame(step);
    }
  };
  document.addEventListener("visibilitychange", onVisibilityChange);

  if (!document.hidden) {
    rafId = requestAnimationFrame(step);
  } else {
    hiddenAt = performance.now();
  }

  return {
    useHint() {
      if (api.isEnded()) return false;
      const elapsedSec = (performance.now() - startTs) / 1000;
      const ev = evaluateTuneMatch(puzzle, values, elapsedSec);
      if (isStaged) {
        if (activeStageIdx < puzzle.channels.length) {
          values[activeStageIdx] = ev.targets[activeStageIdx];
          if (sliders[activeStageIdx]) sliders[activeStageIdx].value = String(values[activeStageIdx]);
          const txt = String(Math.round(values[activeStageIdx]));
          if (valEls[activeStageIdx] && domCache.valTxt[activeStageIdx] !== txt) {
            domCache.valTxt[activeStageIdx] = txt;
            valEls[activeStageIdx].textContent = txt;
          }
          stageLocked[activeStageIdx] = true;
          stageHold = 0;
          activeStageIdx++;
          hackSfx.hint();
          return true;
        }
        return false;
      }
      ev.targets.forEach((t, i) => {
        values[i] = t;
        if (sliders[i]) sliders[i].value = String(t);
        const txt = String(Math.round(t));
        if (valEls[i] && domCache.valTxt[i] !== txt) {
          domCache.valTxt[i] = txt;
          valEls[i].textContent = txt;
        }
      });
      progress = Math.min(96, progress + 20);
      hackSfx.hint();
      return true;
    },
    destroy() {
      destroyed = true;
      if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
      heldKeys.clear();
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    }
  };
}
