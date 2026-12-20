// module/apps/hacking/games/lockpick.mjs
// Рендерер мини-игры №7 «Отмычки и Затвор» (режимы «Тайминг штифтов» + «Скважина Skyrim»).

import { esc } from "../../../helpers/html.mjs";
import { evaluateLockpickTiming, evaluateSkyrimTurn } from "../../../helpers/hacking-engines.mjs";
import { hackSfx } from "../audio.mjs";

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
