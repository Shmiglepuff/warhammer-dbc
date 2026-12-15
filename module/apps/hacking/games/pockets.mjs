// module/apps/hacking/games/pockets.mjs
// Рендерер мини-игры №9 «Карманы Памяти» (мигающие фрагменты кода с живым TTL).

import { esc } from "../../../helpers/html.mjs";
import {
  clickPocketCell,
  createPocketsState,
  tickPocketsState
} from "../../../helpers/hacking-engines-ext.mjs";
import { clamp } from "../../../helpers/hacking/rng.mjs";
import { hackSfx } from "../audio.mjs";

export function mountPocketsGame(stage, puzzle, api) {
  const state = createPocketsState(puzzle);
  let hintCellIdx = -1;
  let flashMsg = "Ловите фрагменты целевой цепочки по порядку, пока не истёк их TTL!";
  let flashTone = "";
  let rafId = null;
  let lastTs = performance.now();
  let destroyed = false;

  const cols = puzzle.pocketCount <= 6 ? 3 : puzzle.pocketCount <= 9 ? 3 : 4;

  let seqEl = null;
  let livesEl = null;
  let msgEl = null;
  let cellRefs = [];
  let lastProgress = -1;
  let lastMistakes = -1;
  let lastMsg = null;
  let lastTone = null;

  const buildShell = () => {
    const cellsHtml = puzzle.pockets.map(p => `
      <button type="button" class="hk-pkt-cell is-empty" data-pkt="${p.idx}">
        <span class="hk-pkt-addr">${esc(p.addr)}</span>
        <span class="hk-pkt-tok" data-pkt-tok>---</span>
        <span class="hk-pkt-ttl"><i data-pkt-bar style="width:0%"></i></span>
      </button>
    `).join("");

    stage.innerHTML = `
      <div class="hk-pockets">
        <div class="hk-subbar">
          <div class="hk-pkt-seq" data-pkt-seq></div>
          <span class="hk-lives" data-pkt-lives></span>
        </div>
        <div class="hk-pkt-grid" style="grid-template-columns: repeat(${cols}, minmax(0, 1fr))">
          ${cellsHtml}
        </div>
        <div class="hk-pkt-msg" data-pkt-msg>${esc(flashMsg)}</div>
      </div>
    `;

    seqEl = stage.querySelector("[data-pkt-seq]");
    livesEl = stage.querySelector("[data-pkt-lives]");
    msgEl = stage.querySelector("[data-pkt-msg]");
    cellRefs = new Array(puzzle.pocketCount);
    stage.querySelectorAll("[data-pkt]").forEach(btn => {
      const idx = Number(btn.dataset.pkt);
      cellRefs[idx] = {
        btn,
        tokEl: btn.querySelector("[data-pkt-tok]"),
        barEl: btn.querySelector("[data-pkt-bar]"),
        lastEmpty: true,
        lastTok: "---",
        lastWidth: "0%"
      };
      btn.addEventListener("click", () => {
        if (destroyed || api.isEnded() || state.status !== "playing") return;
        const res = clickPocketCell(puzzle, state, idx);
        if (res.reason === "empty") return;
        if (idx === hintCellIdx) hintCellIdx = -1;
        if (res.ok) {
          hackSfx.good();
          flashMsg = `Фрагмент [${res.token}] закреплён (${state.progress}/${puzzle.seqLen})!`;
          flashTone = "ok";
          syncDom();
          if (res.won) {
            api.finish(true, `Последовательность из ${puzzle.seqLen} фрагментов памяти собрана (ошибок: ${state.mistakes}).`);
          }
        } else if (res.mistake) {
          hackSfx.bad();
          api.addMistake();
          flashMsg = `СБОЙ: [${res.token}] не соответствует шагу #${state.progress + 1}!`;
          flashTone = "bad";
          btn.classList.add("hk-shake");
          setTimeout(() => btn.classList.remove("hk-shake"), 260);
          syncDom();
          if (res.lost) {
            api.finish(false, `Буфер памяти разрушен из-за ошибок (${state.mistakes}/${puzzle.maxMistakes}).`);
          }
        }
      });
    });
  };

  const syncDom = () => {
    if (seqEl && lastProgress !== state.progress) {
      lastProgress = state.progress;
      seqEl.innerHTML = puzzle.targetSeq.map((tok, i) => {
        const cls = i < state.progress ? "is-done" : (i === state.progress ? "is-cur" : "");
        return `<span class="hk-pkt-pill ${cls}">${esc(tok)}</span>`;
      }).join("");
    }
    if (livesEl && lastMistakes !== state.mistakes) {
      lastMistakes = state.mistakes;
      livesEl.innerHTML = Array.from({ length: puzzle.maxMistakes }, (_, i) =>
        `<i class="fa-solid fa-heart hk-life ${i < (puzzle.maxMistakes - state.mistakes) ? "on" : "off"}"></i>`
      ).join("");
    }
    if (msgEl && (lastMsg !== flashMsg || lastTone !== flashTone)) {
      lastMsg = flashMsg;
      lastTone = flashTone;
      msgEl.textContent = flashMsg;
      msgEl.className = `hk-pkt-msg ${flashTone ? `is-${flashTone}` : ""}`;
    }

    for (let i = 0; i < puzzle.pocketCount; i++) {
      const ref = cellRefs[i];
      if (!ref) continue;
      const { btn, tokEl, barEl } = ref;
      const sl = state.slots[i];
      if (!sl) {
        if (!ref.lastEmpty) {
          ref.lastEmpty = true;
          btn.classList.add("is-empty");
          btn.classList.remove("is-active", "is-decoy", "is-low", "is-hint");
          if (tokEl && ref.lastTok !== "—") { tokEl.textContent = "—"; ref.lastTok = "—"; }
          if (barEl && ref.lastWidth !== "0%") { barEl.style.width = "0%"; ref.lastWidth = "0%"; }
        }
      } else {
        const pct = clamp((sl.ttl / Math.max(0.2, sl.maxTtl)) * 100, 0, 100);
        if (ref.lastEmpty) {
          ref.lastEmpty = false;
          btn.classList.remove("is-empty");
          btn.classList.add("is-active");
        }
        btn.classList.toggle("is-decoy", Boolean(sl.isDecoy));
        btn.classList.toggle("is-low", pct < 32);
        btn.classList.toggle("is-hint", i === hintCellIdx);
        if (tokEl && ref.lastTok !== sl.token) { tokEl.textContent = sl.token; ref.lastTok = sl.token; }
        const wStr = `${pct.toFixed(1)}%`;
        if (barEl && ref.lastWidth !== wStr) { barEl.style.width = wStr; ref.lastWidth = wStr; }
      }
    }
  };

  buildShell();
  syncDom();

  const loop = (now) => {
    if (destroyed || api.isEnded() || state.status !== "playing") return;
    const dt = Math.min(0.2, Math.max(0, (now - lastTs) / 1000));
    lastTs = now;
    tickPocketsState(puzzle, state, dt);
    if (hintCellIdx >= 0 && !state.slots[hintCellIdx]) hintCellIdx = -1;
    syncDom();
    rafId = requestAnimationFrame(loop);
  };
  rafId = requestAnimationFrame(loop);

  return {
    useHint() {
      if (api.isEnded() || state.status !== "playing") return false;
      const needed = puzzle.targetSeq[state.progress];
      let idx = state.slots.findIndex(s => s && !s.isDecoy && s.token === needed);
      if (idx < 0) {
        idx = state.slots.findIndex(s => !s);
        if (idx < 0) idx = 0;
        state.slots[idx] = { token: needed, ttl: puzzle.ttlSec + 3, maxTtl: puzzle.ttlSec + 3, isDecoy: false };
      } else {
        state.slots[idx].ttl = Math.max(state.slots[idx].ttl, puzzle.ttlSec + 2);
        state.slots[idx].maxTtl = Math.max(state.slots[idx].maxTtl, state.slots[idx].ttl);
      }
      hintCellIdx = idx;
      flashMsg = `Подсказка: фрагмент [${needed}] подсвечен в кармане ${puzzle.pockets[idx]?.addr}!`;
      flashTone = "ok";
      hackSfx.hint();
      syncDom();
      return true;
    },
    destroy() {
      destroyed = true;
      if (rafId) cancelAnimationFrame(rafId);
    }
  };
}
