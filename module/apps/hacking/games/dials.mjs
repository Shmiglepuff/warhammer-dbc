// module/apps/hacking/games/dials.mjs
// Рендерер мини-игры «Криптекс-Роторы» (вращающиеся буквенные колёсики + резонанс).

import { esc } from "../../../helpers/html.mjs";
import { evaluateDialStop } from "../../../helpers/hacking-engines-ext.mjs";
import { hackSfx } from "../audio.mjs";

export function mountDialsGame(stage, puzzle, api) {
  const isManual = puzzle.mode === "manual";
  const angles = puzzle.rotors.map(r => r.startDeg);
  const locked = puzzle.rotors.map(() => false);
  let activeIdx = 0;
  let mistakes = 0;
  let msg = isManual
    ? "Вращайте активный ротор колёсиком мыши или ▲/▼, поймайте пик резонанса и зафиксируйте!"
    : "Остановите вращающийся ротор в нужной букве кнопкой «Зафиксировать» или клавишей Пробел!";
  let msgTone = "";
  let rafId = null;
  let lastTs = performance.now();
  let destroyed = false;

  const getCharAt = (rotor, deg, offset = 0) => {
    const norm = ((deg % 360) + 360) % 360;
    const base = Math.round(norm / rotor.stepDeg) % rotor.wheelLen;
    const idx = (base + offset + rotor.wheelLen) % rotor.wheelLen;
    return rotor.wheel[idx];
  };

  let prevEls = [];
  let curEls = [];
  let nextEls = [];
  let resEls = [];
  let winEls = [];
  let livesEl = null;
  let msgEl = null;

  const syncStatus = () => {
    if (destroyed) return;
    if (livesEl) {
      livesEl.innerHTML = Array.from({ length: puzzle.maxMistakes }, (_, i) =>
        `<i class="fa-solid fa-heart hk-life ${i < (puzzle.maxMistakes - mistakes) ? "on" : "off"}"></i>`
      ).join("");
    }
    if (msgEl) {
      msgEl.textContent = msg;
      msgEl.className = `hk-pkt-msg ${msgTone ? `is-${msgTone}` : ""}`;
    }
  };

  const attemptLock = () => {
    if (destroyed || api.isEnded()) return;
    const r = puzzle.rotors[activeIdx];
    if (!r || locked[activeIdx]) return;
    const ev = evaluateDialStop(r, angles[activeIdx]);
    if (ev.hit) {
      angles[activeIdx] = r.targetDeg;
      locked[activeIdx] = true;
      hackSfx.pinLock();
      msg = `Ротор #${activeIdx + 1} зафиксирован на букве «${r.targetChar}»!`;
      msgTone = "ok";
      const next = locked.findIndex(v => !v);
      if (next < 0) {
        renderStatic();
        api.finish(true, `Криптекс открыт — кодовое слово «${puzzle.targetWord}» собрано (ошибок: ${mistakes}).`);
        return;
      }
      activeIdx = next;
      renderStatic();
    } else {
      mistakes++;
      api.addMistake();
      hackSfx.bad();
      msg = `ПРОМАХ («${ev.currentChar}») · осталось попыток: ${Math.max(0, puzzle.maxMistakes - mistakes)}`;
      msgTone = "bad";
      stage.querySelector(`.hk-dl-drum[data-dl="${activeIdx}"]`)?.classList.add("hk-shake");
      setTimeout(() => stage.querySelector(`.hk-dl-drum[data-dl="${activeIdx}"]`)?.classList.remove("hk-shake"), 260);
      syncStatus();
      if (mistakes >= puzzle.maxMistakes) {
        api.finish(false, `Механизм криптекса заклинило (${mistakes}/${puzzle.maxMistakes} ошибок).`);
      }
    }
  };

  const nudge = (idx, dir) => {
    if (destroyed || api.isEnded() || locked[idx]) return;
    const r = puzzle.rotors[idx];
    angles[idx] = (angles[idx] + dir * r.stepDeg + 360) % 360;
    hackSfx.click();
    syncDynamic();
  };

  const renderStatic = () => {
    if (destroyed) return;
    const lives = Array.from({ length: puzzle.maxMistakes }, (_, i) =>
      `<i class="fa-solid fa-heart hk-life ${i < (puzzle.maxMistakes - mistakes) ? "on" : "off"}"></i>`
    ).join("");

    const drumsHtml = puzzle.rotors.map((r, i) => {
      const isAct = i === activeIdx;
      const isLock = locked[i];
      return `
        <div class="hk-dl-drum ${isAct ? "is-active" : ""} ${isLock ? "is-locked" : ""}" data-dl="${i}">
          <div class="hk-dl-num">#${i + 1}</div>
          ${isManual ? `<button type="button" class="hk-dl-step" data-dl-up="${i}" ${isLock ? "disabled" : ""}>▲</button>` : ""}
          <div class="hk-dl-window" data-dl-win="${i}">
            <span class="hk-dl-ch prev" data-dl-prev="${i}">${esc(getCharAt(r, angles[i], -1))}</span>
            <span class="hk-dl-ch cur" data-dl-cur="${i}">${esc(getCharAt(r, angles[i], 0))}</span>
            <span class="hk-dl-ch next" data-dl-next="${i}">${esc(getCharAt(r, angles[i], 1))}</span>
          </div>
          ${isManual ? `<button type="button" class="hk-dl-step" data-dl-dn="${i}" ${isLock ? "disabled" : ""}>▼</button>` : ""}
          <div class="hk-dl-res"><i data-dl-res="${i}" style="width:0%"></i></div>
        </div>
      `;
    }).join("");

    stage.innerHTML = `
      <div class="hk-dials">
        <div class="hk-subbar">
          <span class="hk-counter">СЛОВО: <b>${puzzle.rotors.map((r, i) => (locked[i] ? r.targetChar : "·")).join(" ")}</b></span>
          <span class="hk-dl-clue"><i class="fa-solid fa-scroll"></i> ${esc(puzzle.hintText)}</span>
          <span class="hk-lives" data-dl-lives>${lives}</span>
        </div>

        <div class="hk-dl-rack">${drumsHtml}</div>

        <div class="hk-dl-bar">
          <button type="button" class="hk-btn primary" data-dl-lock>
            <i class="fa-solid fa-lock"></i> Зафиксировать ротор #${activeIdx + 1} [Пробел]
          </button>
        </div>
        <div class="hk-pkt-msg ${msgTone ? `is-${msgTone}` : ""}" data-dl-msg>${esc(msg)}</div>
      </div>
    `;

    prevEls = puzzle.rotors.map((_, i) => stage.querySelector(`[data-dl-prev="${i}"]`));
    curEls = puzzle.rotors.map((_, i) => stage.querySelector(`[data-dl-cur="${i}"]`));
    nextEls = puzzle.rotors.map((_, i) => stage.querySelector(`[data-dl-next="${i}"]`));
    resEls = puzzle.rotors.map((_, i) => stage.querySelector(`[data-dl-res="${i}"]`));
    winEls = puzzle.rotors.map((_, i) => stage.querySelector(`[data-dl-win="${i}"]`));
    livesEl = stage.querySelector("[data-dl-lives]");
    msgEl = stage.querySelector("[data-dl-msg]");

    stage.querySelector("[data-dl-lock]")?.addEventListener("click", attemptLock);
    stage.querySelectorAll("[data-dl-up]").forEach(b => b.addEventListener("click", () => {
      const nextIdx = Number(b.dataset.dlUp);
      const changed = nextIdx !== activeIdx;
      activeIdx = nextIdx;
      nudge(activeIdx, -1);
      if (changed) renderStatic();
    }));
    stage.querySelectorAll("[data-dl-dn]").forEach(b => b.addEventListener("click", () => {
      const nextIdx = Number(b.dataset.dlDn);
      const changed = nextIdx !== activeIdx;
      activeIdx = nextIdx;
      nudge(activeIdx, 1);
      if (changed) renderStatic();
    }));
    stage.querySelectorAll("[data-dl-win]").forEach(w => {
      const idx = Number(w.dataset.dlWin);
      w.addEventListener("click", () => {
        if (locked[idx]) return;
        if (idx !== activeIdx) { activeIdx = idx; renderStatic(); return; }
        attemptLock();
      });
      w.addEventListener("wheel", (ev) => {
        if (!isManual || locked[idx]) return;
        ev.preventDefault();
        const changed = idx !== activeIdx;
        activeIdx = idx;
        nudge(idx, ev.deltaY > 0 ? 1 : -1);
        if (changed) renderStatic();
      }, { passive: false });
    });

    syncDynamic();
  };

  // ВАЖНО: в 60 FPS цикле НЕ трогаем livesEl.innerHTML и msgEl — только буквы роторов и полосу резонанса!
  const syncDynamic = () => {
    if (destroyed) return;
    for (let i = 0; i < puzzle.rotors.length; i++) {
      const r = puzzle.rotors[i];
      const pCh = getCharAt(r, angles[i], -1);
      const cCh = getCharAt(r, angles[i], 0);
      const nCh = getCharAt(r, angles[i], 1);
      if (prevEls[i] && prevEls[i].textContent !== pCh) prevEls[i].textContent = pCh;
      if (curEls[i] && curEls[i].textContent !== cCh) curEls[i].textContent = cCh;
      if (nextEls[i] && nextEls[i].textContent !== nCh) nextEls[i].textContent = nCh;
      const ev = evaluateDialStop(r, angles[i]);
      if (resEls[i]) resEls[i].style.width = `${Math.round((locked[i] ? 1 : ev.closeness) * 100)}%`;
      if (winEls[i]) winEls[i].classList.toggle("is-hot", !locked[i] && i === activeIdx && ev.hit);
    }
  };

  const onKeyDown = (ev) => {
    if (destroyed || api.isEnded()) return;
    if (ev.target?.closest?.("input, textarea, select, [contenteditable]")) return;
    if (ev.code === "Space" || ev.key === "Enter") {
      ev.preventDefault();
      attemptLock();
    } else if (isManual && (ev.key === "ArrowUp" || ev.key === "w" || ev.key === "W")) {
      ev.preventDefault();
      nudge(activeIdx, -1);
    } else if (isManual && (ev.key === "ArrowDown" || ev.key === "s" || ev.key === "S")) {
      ev.preventDefault();
      nudge(activeIdx, 1);
    }
  };
  window.addEventListener("keydown", onKeyDown);

  renderStatic();

  if (!isManual) {
    const loop = (now) => {
      if (destroyed || api.isEnded()) return;
      const dt = Math.min(0.1, Math.max(0.004, (now - lastTs) / 1000));
      lastTs = now;
      const r = puzzle.rotors[activeIdx];
      if (r && !locked[activeIdx]) {
        angles[activeIdx] = (angles[activeIdx] + r.driftSpeed * dt + 360) % 360;
        syncDynamic();
      }
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);
  }

  return {
    useHint() {
      if (api.isEnded()) return false;
      const r = puzzle.rotors[activeIdx];
      if (!r || locked[activeIdx]) return false;
      angles[activeIdx] = r.targetDeg;
      locked[activeIdx] = true;
      hackSfx.hint();
      msg = `Подсказка: ротор #${activeIdx + 1} выставлен на «${r.targetChar}»!`;
      msgTone = "ok";
      const next = locked.findIndex(v => !v);
      if (next < 0) {
        renderStatic();
        api.finish(true, `Криптекс открыт — слово «${puzzle.targetWord}» собрано.`);
        return true;
      }
      activeIdx = next;
      renderStatic();
      return true;
    },
    destroy() {
      destroyed = true;
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener("keydown", onKeyDown);
    }
  };
}
