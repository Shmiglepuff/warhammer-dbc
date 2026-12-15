// module/apps/hacking/renderers-network.mjs
// ═════════════════════════════════════════════════════════════════════════════
//  Интерактивные Canvas / SVG / DOM рендереры сетевых и схемных мини-игр (5 шт.):
//    1) netmap   — «Топология Ноосферы» (узлы, свечи, демоны, дуэль с ИСБ)
//    2) pockets  — «Карманы Памяти» (мигающие фрагменты с живым TTL)
//    3) pairs    — «Бинарные Пары» (запоминание 2–30 с + слепые цепи / карты)
//    4) tune     — «Вокс-Осциллограф» (HTML5 Canvas 60 FPS, 2–3 канала, дрейф)
//    5) polarity — «Контур Полярностей» (+/- Lights Out с подсветкой соседей)
// ═════════════════════════════════════════════════════════════════════════════

import { esc } from "../../helpers/html.mjs";
import {
  applyPolarityClick,
  canCaptureNetmapNode,
  clickPocketCell,
  createNetmapState,
  createPocketsState,
  evaluateTuneMatch,
  getNetmapNeighbors,
  getPolarityHint,
  isPolaritySolved,
  polarityAffectedCells,
  stepNetmapCapture,
  stepNetmapIceTurn,
  tickPocketsState
} from "../../helpers/hacking-engines-ext.mjs";
import { hackSfx } from "./audio.mjs";

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// ── 1. ТОПОЛОГИЯ НООСФЕРЫ (netmap) ───────────────────────────────────────────

const NODE_META = {
  entry:    { glyph: "◈", title: "Точка входа" },
  core:     { glyph: "✦", title: "Ядро когитатора (цель)" },
  ice_base: { glyph: "❖", title: "База ИСБ" },
  daemon:   { glyph: "☠", title: "Демонический узел (сжигает свечи и поднимает тревогу!)" },
  sanctum:  { glyph: "✙", title: "Кэш-святилище (+2 свечи, −18% тревоги)" },
  key:      { glyph: "⚷", title: "Узел-ключ (отпирает /seal)" },
  locked:   { glyph: "⛨", title: "Запечатанный барьер (нужен /key)" },
  normal:   { glyph: "●", title: "Директория сети" }
};

export function mountNetmapGame(stage, puzzle, api) {
  let state = createNetmapState(puzzle);
  let hintNodeId = -1;
  let capturingId = -1;
  let capTimer = null;
  let iceTimer = null;
  let destroyed = false;

  const isDuel = puzzle.mode === "duel";

  const clearTimers = () => {
    if (capTimer) { clearTimeout(capTimer); capTimer = null; }
    if (iceTimer) { clearTimeout(iceTimer); iceTimer = null; }
  };

  const render = () => {
    if (destroyed) return;
    const byId = new Map(puzzle.nodes.map(n => [n.id, n]));
    const frontier = new Set();
    if (state.status === "playing" && capturingId < 0) {
      for (const n of puzzle.nodes) {
        if (canCaptureNetmapNode(puzzle, state, n.id).ok) frontier.add(n.id);
      }
    }

    const edgesSvg = puzzle.edges.map(([u, v]) => {
      const a = byId.get(u);
      const b = byId.get(v);
      if (!a || !b) return "";
      const bothPlayer = state.playerOwned.has(u) && state.playerOwned.has(v);
      const bothIce = state.iceOwned.has(u) && state.iceOwned.has(v);
      const toFrontier = (state.playerOwned.has(u) && frontier.has(v)) || (state.playerOwned.has(v) && frontier.has(u));
      const cls = bothPlayer ? "is-player" : bothIce ? "is-ice" : toFrontier ? "is-front" : "";
      return `<line class="hk-nm-edge ${cls}" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"/>`;
    }).join("");

    const nodesSvg = puzzle.nodes.map(n => {
      const owned = state.playerOwned.has(n.id);
      const ice = state.iceOwned.has(n.id);
      const avail = frontier.has(n.id);
      const isHint = n.id === hintNodeId && !owned;
      const isCap = n.id === capturingId;
      const isSealed = n.type === "locked" && !state.keyUnlocked;
      const meta = NODE_META[n.type] || NODE_META.normal;
      const r = n.type === "core" || n.type === "entry" || n.type === "ice_base" ? 24 : 20;
      const dots = "•".repeat(clamp(n.sanctity || 1, 1, 3));
      const cls = [
        "hk-nm-node",
        `t-${n.type}`,
        owned ? "is-player" : "",
        ice ? "is-ice" : "",
        avail ? "is-avail" : "",
        isSealed ? "is-sealed" : "",
        isHint ? "is-hint" : "",
        isCap ? "is-cap" : ""
      ].filter(Boolean).join(" ");

      const costPill = !owned && n.candleCost > 0
        ? `<g class="hk-nm-cost" transform="translate(${r - 2}, ${-r + 2})"><circle r="8.5"/><text dy="3.5">${n.candleCost}</text></g>`
        : "";
      const tip = `${n.name} · ${meta.title} · Святость ${n.sanctity} · Свечи: ${n.candleCost} · Риск +${n.detectRisk}%`;

      return `
        <g class="${cls}" data-nm-node="${n.id}" transform="translate(${n.x}, ${n.y})">
          <title>${esc(tip)}</title>
          ${avail || isHint ? `<circle class="hk-nm-halo" r="${r + 6}"/>` : ""}
          <circle class="hk-nm-body" r="${r}"/>
          <text class="hk-nm-glyph" dy="5">${meta.glyph}</text>
          ${costPill}
          <text class="hk-nm-name" y="${r + 12}">${esc(n.name)}</text>
          ${!owned && n.type !== "entry" ? `<text class="hk-nm-sanc" y="${-r - 3}">${dots}</text>` : ""}
        </g>
      `;
    }).join("");

    const detCls = state.detection >= 75 ? "is-crit" : state.detection >= 45 ? "is-warn" : "";
    const statusLine = capturingId >= 0
      ? `Захват узла ${byId.get(capturingId)?.name || ""}… преодоление защиты`
      : (state.lastMsg || (isDuel
        ? "Дуэль с ИСБ: захватывайте соседние узлы и доберитесь до /core раньше системы защиты!"
        : "Проложите путь от /entry к /core. Берегите свечи и избегайте демонических узлов (☠)."));

    stage.innerHTML = `
      <div class="hk-netmap">
        <div class="hk-subbar">
          <div class="hk-nm-stat" data-tooltip="Ритуальные свечи (энергия захвата)">
            <i class="fa-solid fa-fire-flame-curved"></i> Свечи: <b>${state.candles}</b> / ${puzzle.candlesMax}
          </div>
          <div class="hk-nm-detect ${detCls}" data-tooltip="Обнаружение диагностической системой (100% = провал)">
            <span>Тревога: <b>${state.detection}%</b></span>
            <div class="hk-nm-dbar"><i style="width:${clamp(state.detection, 0, 100)}%"></i></div>
          </div>
          ${isDuel
            ? `<span class="hk-nm-score"><b class="is-ok">Вы ${state.playerOwned.size}</b> : <b class="is-bad">ИСБ ${state.iceOwned.size}</b></span>`
            : `<span class="hk-nm-score">${state.keyUnlocked ? '<i class="fa-solid fa-key is-ok"></i> Ключ взят' : "Проникновение"}</span>`}
        </div>

        <div class="hk-nm-board">
          <svg class="hk-nm-svg" viewBox="0 0 ${puzzle.width} ${puzzle.height}" preserveAspectRatio="xMidYMid meet">
            <defs>
              <pattern id="hk-nm-grid" width="34" height="34" patternUnits="userSpaceOnUse">
                <path d="M 34 0 L 0 0 0 34" fill="none" stroke="rgba(130,210,170,0.08)" stroke-width="1"/>
              </pattern>
            </defs>
            <rect width="${puzzle.width}" height="${puzzle.height}" fill="url(#hk-nm-grid)"/>
            <g class="hk-nm-edges">${edgesSvg}</g>
            <g class="hk-nm-nodes">${nodesSvg}</g>
          </svg>
        </div>

        <div class="hk-nm-foot">
          <span class="hk-nm-msg">${esc(statusLine)}</span>
          <span class="hk-nm-legend">
            <span>◈ Вход</span><span>✦ Ядро</span><span>✙ +2 свечи</span><span>☠ Демон</span>
          </span>
        </div>
      </div>
    `;

    stage.querySelectorAll("[data-nm-node]").forEach(el => {
      el.addEventListener("click", () => {
        if (api.isEnded() || capturingId >= 0 || state.status !== "playing") return;
        const id = Number(el.dataset.nmNode);
        const chk = canCaptureNetmapNode(puzzle, state, id);
        if (!chk.ok) {
          hackSfx.rattle();
          state = { ...state, lastMsg: chk.reason };
          render();
          return;
        }
        const nd = chk.node;
        const capDelay = Math.min(520, Math.max(120, Math.round((nd.captureMs || 260) * 0.55)));
        capturingId = id;
        hackSfx.shift();
        render();

        capTimer = setTimeout(() => {
          capTimer = null;
          capturingId = -1;
          if (destroyed || api.isEnded()) return;
          const res = stepNetmapCapture(puzzle, state, id);
          if (!res.ok) { render(); return; }
          state = res.state;
          if (id === hintNodeId) hintNodeId = -1;
          if (nd.type === "daemon") {
            hackSfx.bad();
            api.addMistake();
          } else {
            hackSfx.good();
          }
          render();

          if (state.status === "won") {
            api.finish(true, `Ядро когитатора захвачено! Осталось свечей: ${state.candles}, тревога: ${state.detection}%.`);
            return;
          }
          if (state.status === "lost") {
            api.finish(false, state.lastMsg || "Вторжение в сеть когитатора провалено.");
            return;
          }

          if (isDuel) {
            iceTimer = setTimeout(() => {
              iceTimer = null;
              if (destroyed || api.isEnded() || state.status !== "playing") return;
              const iceRes = stepNetmapIceTurn(puzzle, state);
              state = iceRes.state;
              if (iceRes.moved) hackSfx.rattle();
              render();
              if (state.status === "won") {
                api.finish(true, `ИСБ подавлена (${state.playerOwned.size}:${state.iceOwned.size} узлов)!`);
              } else if (state.status === "lost") {
                api.finish(false, state.lastMsg || "Система безопасности опередила вторжение.");
              }
            }, 260);
          }
        }, capDelay);
      });
    });
  };

  render();

  return {
    useHint() {
      if (api.isEnded() || state.status !== "playing") return false;
      // Находим ближайший доступный узел на оптимальном пути к ядру
      const onPath = (puzzle.solutionPath || []).find(id => !state.playerOwned.has(id) && canCaptureNetmapNode(puzzle, state, id).ok);
      const fallback = puzzle.nodes.find(n => canCaptureNetmapNode(puzzle, state, n.id).ok && n.type !== "daemon")?.id;
      const target = onPath ?? fallback;
      if (target === undefined) return false;
      hintNodeId = target;
      // Дополнительно снижаем тревогу на 10% как фора подсказки
      state = { ...state, detection: Math.max(0, state.detection - 10), lastMsg: "Подсказка: подсвечен оптимальный следующий узел (−10% тревоги)." };
      hackSfx.hint();
      render();
      return true;
    },
    destroy() {
      destroyed = true;
      clearTimers();
    }
  };
}

// ── 2. КАРМАНЫ ПАМЯТИ (pockets) ──────────────────────────────────────────────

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

// ── 3. БИНАРНЫЕ ПАРЫ (pairs: memorize 2–30s / flip cards) ────────────────────

const PAIR_WIRE_COLORS = ["#5bf0a8", "#f0c75e", "#56c7ff", "#ff779c", "#b78cff", "#ff9e57", "#6ce6dc", "#a6e861", "#ff6b6b", "#d8c4ff"];

export function mountPairsGame(stage, puzzle, api) {
  const isFlip = puzzle.mode === "flip";
  let mistakes = 0;
  let destroyed = false;
  let memInterval = null;
  let flipTimeout = null;

  if (isFlip) {
    // ── Режим скрытых контактов (Memory Flip) ──
    const matchedPairs = new Set();
    let openIdxs = [];
    let locked = false;
    let hintPairId = -1;
    let msg = "Открывайте контакты по два и замыкайте совпадающие бинарные пары.";
    const cols = puzzle.cards.length <= 8 ? 4 : puzzle.cards.length <= 12 ? 4 : 5;

    const renderFlip = () => {
      if (destroyed) return;
      const lives = Array.from({ length: puzzle.maxMistakes }, (_, i) =>
        `<i class="fa-solid fa-heart hk-life ${i < (puzzle.maxMistakes - mistakes) ? "on" : "off"}"></i>`
      ).join("");

      const cardsHtml = puzzle.cards.map((c, idx) => {
        const isMatched = matchedPairs.has(c.pairId);
        const isOpen = isMatched || openIdxs.includes(idx);
        const isHint = !isMatched && c.pairId === hintPairId;
        return `
          <button type="button" class="hk-pr-card ${isOpen ? "is-open" : ""} ${isMatched ? "is-matched" : ""} ${isHint ? "is-hint" : ""}" data-pr-card="${idx}" ${isMatched ? "disabled" : ""}>
            <span class="hk-pr-face">${isOpen ? esc(c.text) : `<span class="hk-pr-seal">◈</span>`}</span>
            <em class="hk-pr-idx">#${idx + 1}</em>
          </button>
        `;
      }).join("");

      stage.innerHTML = `
        <div class="hk-pairs">
          <div class="hk-subbar">
            <span class="hk-counter">ЗАМКНУТО ПАР: <b>${matchedPairs.size}</b> / ${puzzle.pairCount}</span>
            <span class="hk-lives">${lives}</span>
          </div>
          <div class="hk-pr-flip-grid" style="grid-template-columns: repeat(${cols}, minmax(0, 1fr))">${cardsHtml}</div>
          <div class="hk-pkt-msg">${esc(msg)}</div>
        </div>
      `;

      stage.querySelectorAll("[data-pr-card]").forEach(btn => {
        btn.addEventListener("click", () => {
          if (destroyed || api.isEnded() || locked) return;
          const idx = Number(btn.dataset.prCard);
          const card = puzzle.cards[idx];
          if (!card || matchedPairs.has(card.pairId) || openIdxs.includes(idx)) return;
          openIdxs.push(idx);
          hackSfx.click();
          renderFlip();

          if (openIdxs.length === 2) {
            const [i1, i2] = openIdxs;
            const c1 = puzzle.cards[i1];
            const c2 = puzzle.cards[i2];
            if (c1.pairId === c2.pairId) {
              matchedPairs.add(c1.pairId);
              openIdxs = [];
              if (hintPairId === c1.pairId) hintPairId = -1;
              msg = `Цепь замкнута: ${c1.text} ↔ ${c2.text}!`;
              hackSfx.good();
              renderFlip();
              if (matchedPairs.size >= puzzle.pairCount) {
                api.finish(true, `Все ${puzzle.pairCount} бинарных пар замкнуты (ошибок: ${mistakes}).`);
              }
            } else {
              locked = true;
              mistakes++;
              api.addMistake();
              msg = `Несовпадение (${c1.text} ≠ ${c2.text}) · осталось попыток: ${Math.max(0, puzzle.maxMistakes - mistakes)}`;
              hackSfx.bad();
              renderFlip();
              if (mistakes >= puzzle.maxMistakes) {
                api.finish(false, `Цепь сожжена превышением ошибок (${mistakes}/${puzzle.maxMistakes}).`);
                return;
              }
              flipTimeout = setTimeout(() => {
                flipTimeout = null;
                openIdxs = [];
                locked = false;
                renderFlip();
              }, 680);
            }
          }
        });
      });
    };

    renderFlip();
    return {
      useHint() {
        if (api.isEnded()) return false;
        const target = puzzle.pairs.find(p => !matchedPairs.has(p.pairId));
        if (!target) return false;
        hintPairId = target.pairId;
        msg = "Подсказка: подсвечены две парные клеммы — соедините их!";
        hackSfx.hint();
        renderFlip();
        return true;
      },
      destroy() {
        destroyed = true;
        if (flipTimeout) clearTimeout(flipTimeout);
      }
    };
  }

  // ── Режим запоминания (2–30 с) и слепого соотнесения ──
  let phase = "memorize"; // memorize | solve
  let memLeft = puzzle.memorizeSec;
  let selLeft = -1;
  const solvedPairIds = new Set();
  let hintPairId = -1;
  let msg = `Запомните соответствие всех ${puzzle.pairCount} пар за ${puzzle.memorizeSec} с!`;

  const rowH = 44;
  const svgH = Math.max(160, puzzle.pairCount * rowH);

  const startSolvePhase = () => {
    if (memInterval) { clearInterval(memInterval); memInterval = null; }
    phase = "solve";
    msg = "Контакты скрыты! Выберите символ слева и укажите его парную клемму справа.";
    hackSfx.shift();
    renderMem();
  };

  const renderMem = () => {
    if (destroyed) return;
    const lives = Array.from({ length: puzzle.maxMistakes }, (_, i) =>
      `<i class="fa-solid fa-heart hk-life ${i < (puzzle.maxMistakes - mistakes) ? "on" : "off"}"></i>`
    ).join("");

    const rightSlotByPair = new Map(puzzle.right.map(r => [r.pairId, r.slot]));
    const wiresSvg = puzzle.left.map(l => {
      const show = phase === "memorize" || solvedPairIds.has(l.pairId);
      if (!show) return "";
      const rSlot = rightSlotByPair.get(l.pairId) ?? 0;
      const y1 = Math.round(l.slot * rowH + rowH / 2);
      const y2 = Math.round(rSlot * rowH + rowH / 2);
      const col = PAIR_WIRE_COLORS[l.pairId % PAIR_WIRE_COLORS.length];
      return `<path class="hk-pr-wire" d="M 0 ${y1} C 55 ${y1}, 85 ${y2}, 140 ${y2}" stroke="${col}"/>`;
    }).join("");

    const leftHtml = puzzle.left.map(l => {
      const solved = solvedPairIds.has(l.pairId);
      const active = selLeft === l.pairId;
      const isHint = !solved && l.pairId === hintPairId;
      const col = PAIR_WIRE_COLORS[l.pairId % PAIR_WIRE_COLORS.length];
      return `
        <button type="button" class="hk-pr-node left ${solved ? "is-ok" : ""} ${active ? "is-sel" : ""} ${isHint ? "is-hint" : ""}" data-pr-left="${l.pairId}" ${phase === "memorize" || solved ? "disabled" : ""} style="--pr-col:${col}">
          <span class="hk-pr-code">${esc(l.code)}</span>
          <span class="hk-pr-txt">${esc(l.text)}</span>
          <i class="hk-pr-dot"></i>
        </button>
      `;
    }).join("");

    const rightHtml = puzzle.right.map(r => {
      const solved = solvedPairIds.has(r.pairId);
      const isHint = !solved && r.pairId === hintPairId;
      const showText = phase === "memorize" || solved;
      const col = PAIR_WIRE_COLORS[r.pairId % PAIR_WIRE_COLORS.length];
      return `
        <button type="button" class="hk-pr-node right ${solved ? "is-ok" : ""} ${!showText ? "is-blind" : ""} ${isHint ? "is-hint" : ""}" data-pr-right="${r.pairId}" ${phase === "memorize" || solved ? "disabled" : ""} style="--pr-col:${col}">
          <i class="hk-pr-dot"></i>
          <span class="hk-pr-txt">${showText ? esc(r.text) : "▓ СЛЕПАЯ КЛЕММА ▓"}</span>
          <span class="hk-pr-code">${esc(r.code)}</span>
        </button>
      `;
    }).join("");

    stage.innerHTML = `
      <div class="hk-pairs">
        <div class="hk-subbar">
          ${phase === "memorize"
            ? `<div class="hk-pr-membar">
                <i class="fa-solid fa-eye"></i> ЗАПОМИНАНИЕ: <b data-pr-cd>${memLeft.toFixed(1)} с</b>
                <div class="hk-pr-cdtrack"><i data-pr-cdfill style="width:${clamp((memLeft / puzzle.memorizeSec) * 100, 0, 100)}%"></i></div>
                <button type="button" class="hk-btn sm primary" data-pr-ready>Готов!</button>
              </div>`
            : `<span class="hk-counter">ЗАМКНУТО ЦЕПЕЙ: <b>${solvedPairIds.size}</b> / ${puzzle.pairCount}</span>`}
          <span class="hk-lives">${lives}</span>
        </div>

        <div class="hk-pr-board">
          <div class="hk-pr-col">${leftHtml}</div>
          <svg class="hk-pr-svg" viewBox="0 0 140 ${svgH}" preserveAspectRatio="none">${wiresSvg}</svg>
          <div class="hk-pr-col">${rightHtml}</div>
        </div>

        <div class="hk-pkt-msg">${esc(msg)}</div>
      </div>
    `;

    stage.querySelector("[data-pr-ready]")?.addEventListener("click", () => startSolvePhase());

    stage.querySelectorAll("[data-pr-left]").forEach(btn => {
      btn.addEventListener("click", () => {
        if (destroyed || api.isEnded() || phase !== "solve") return;
        selLeft = Number(btn.dataset.prLeft);
        hackSfx.click();
        renderMem();
      });
    });

    stage.querySelectorAll("[data-pr-right]").forEach(btn => {
      btn.addEventListener("click", () => {
        if (destroyed || api.isEnded() || phase !== "solve") return;
        if (selLeft < 0) {
          msg = "Сначала выберите символ в левой колонке.";
          hackSfx.rattle();
          renderMem();
          return;
        }
        const rPair = Number(btn.dataset.prRight);
        if (rPair === selLeft) {
          solvedPairIds.add(rPair);
          if (hintPairId === rPair) hintPairId = -1;
          selLeft = -1;
          msg = `Пара замкнута (${solvedPairIds.size}/${puzzle.pairCount})!`;
          hackSfx.good();
          renderMem();
          if (solvedPairIds.size >= puzzle.pairCount) {
            api.finish(true, `Все ${puzzle.pairCount} пар соотнесены вслепую (ошибок: ${mistakes}).`);
          }
        } else {
          mistakes++;
          api.addMistake();
          selLeft = -1;
          msg = `НЕВЕРНАЯ КЛЕММА · осталось попыток: ${Math.max(0, puzzle.maxMistakes - mistakes)}`;
          hackSfx.bad();
          renderMem();
          if (mistakes >= puzzle.maxMistakes) {
            api.finish(false, `Слишком много ошибок в слепом соотнесении (${mistakes}/${puzzle.maxMistakes}).`);
          }
        }
      });
    });
  };

  renderMem();

  const memStart = Date.now();
  memInterval = setInterval(() => {
    if (destroyed || api.isEnded() || phase !== "memorize") {
      if (memInterval) { clearInterval(memInterval); memInterval = null; }
      return;
    }
    memLeft = Math.max(0, puzzle.memorizeSec - (Date.now() - memStart) / 1000);
    const cdEl = stage.querySelector("[data-pr-cd]");
    const fillEl = stage.querySelector("[data-pr-cdfill]");
    if (cdEl) cdEl.textContent = `${memLeft.toFixed(1)} с`;
    if (fillEl) fillEl.style.width = `${clamp((memLeft / puzzle.memorizeSec) * 100, 0, 100).toFixed(1)}%`;
    if (memLeft <= 0) startSolvePhase();
  }, 80);

  return {
    useHint() {
      if (api.isEnded()) return false;
      if (phase === "memorize") {
        memLeft = Math.min(puzzle.memorizeSec, memLeft + 5);
        hackSfx.hint();
        return true;
      }
      const nextPair = puzzle.pairs.find(p => !solvedPairIds.has(p.pairId));
      if (!nextPair) return false;
      hintPairId = nextPair.pairId;
      selLeft = nextPair.pairId;
      msg = "Подсказка: подсвечена верная пара клемм слева и справа!";
      hackSfx.hint();
      renderMem();
      return true;
    },
    destroy() {
      destroyed = true;
      if (memInterval) clearInterval(memInterval);
      if (flipTimeout) clearTimeout(flipTimeout);
    }
  };
}

// ── 4. ВОКС-ОСЦИЛЛОГРАФ (tune — Canvas 60 FPS, поочерёдный / поэтапный дрейф) ──

export function mountTuneGame(stage, puzzle, api) {
  const values = puzzle.channels.map(c => c.startVal);
  const heldKeys = new Set();
  const isStaged = puzzle.mode === "staged";
  const stageLocked = puzzle.channels.map(() => false);
  let activeStageIdx = 0;
  let stageHold = 0;
  const stageHoldSec = Math.max(1.2, (puzzle.holdSec || 5) / Math.max(1, puzzle.channels.length));

  let progress = 0; // 0..100
  let destroyed = false;
  let rafId = null;
  let startTs = performance.now();
  let lastTs = startTs;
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

  sliders.forEach((sl, i) => {
    sl?.addEventListener("input", () => {
      if (isStaged && i !== activeStageIdx) return;
      values[i] = Number(sl.value);
      if (valEls[i]) valEls[i].textContent = String(Math.round(values[i]));
    });
  });

  const onKeyDown = (ev) => {
    if (api.isEnded()) return;
    const k = ev.key.toLowerCase();
    if (["a", "d", "w", "s", "q", "e", "arrowleft", "arrowright", "arrowup", "arrowdown"].includes(k)) {
      heldKeys.add(k);
    }
  };
  const onKeyUp = (ev) => heldKeys.delete(ev.key.toLowerCase());
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);

  const drawWave = (elapsedSec, evalRes) => {
    if (!ctx || !canvas) return;
    const W = canvas.width;
    const H = canvas.height;
    const midY = H / 2;

    ctx.fillStyle = "#040a07";
    ctx.fillRect(0, 0, W, H);

    // Сетка осциллографа
    ctx.strokeStyle = "rgba(91, 240, 168, 0.12)";
    ctx.lineWidth = 1;
    for (let x = 0; x <= W; x += 40) {
      ctx.beginPath(); ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, H); ctx.stroke();
    }
    for (let y = 0; y <= H; y += 31) {
      ctx.beginPath(); ctx.moveTo(0, y + 0.5); ctx.lineTo(W, y + 0.5); ctx.stroke();
    }
    ctx.strokeStyle = "rgba(240, 199, 94, 0.22)";
    ctx.beginPath(); ctx.moveTo(0, midY); ctx.lineTo(W, midY); ctx.stroke();

    const tFreq = 1.4 + (evalRes.targets[0] / 100) * 5.2;
    const tAmp = 20 + ((evalRes.targets[1] ?? 55) / 100) * 54;
    const tPhase = ((evalRes.targets[2] ?? 50) / 100) * Math.PI * 2;

    const pFreq = 1.4 + (values[0] / 100) * 5.2;
    const pAmp = 20 + ((values[1] ?? 55) / 100) * 54;
    const pPhase = ((values[2] ?? 50) / 100) * Math.PI * 2;

    // Целевая (янтарная) волна
    ctx.save();
    ctx.strokeStyle = evalRes.locked ? "rgba(94, 227, 154, 0.45)" : (evalRes.warning ? "rgba(255, 196, 86, 0.95)" : "rgba(242, 184, 75, 0.85)");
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

    // Волна игрока (фосфорная, с шумом при расстройке)
    const noiseAmp = (1 - evalRes.match) * 14;
    ctx.save();
    ctx.strokeStyle = evalRes.locked ? "#5ee39a" : "#78f5c4";
    ctx.lineWidth = evalRes.locked ? 3.2 : 2.2;
    ctx.shadowColor = evalRes.locked ? "#5ee39a" : "#44d498";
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

    // Компактная HUD-метка состояния дрейфа прямо в углу осциллографа
    ctx.save();
    ctx.font = "700 11px monospace";
    let hudText = "";
    let hudCol = "#90e6bd";
    if (isStaged) {
      const ch = puzzle.channels[activeStageIdx];
      hudText = ch ? `ЭТАП ${activeStageIdx + 1}/${puzzle.channels.length}: ${ch.label.toUpperCase()}` : "СИГНАЛ ЗАФИКСИРОВАН";
    } else if (evalRes.warning) {
      const nxt = puzzle.channels[evalRes.nextDriftIdx];
      hudText = `⚠ СДВИГ «${nxt?.label || ""}» ЧЕРЕЗ ${evalRes.warnLeftSec.toFixed(1)}с`;
      hudCol = "#ffbe55";
    } else if (evalRes.driftIdx >= 0) {
      const cur = puzzle.channels[evalRes.driftIdx];
      hudText = `⚡ ДРЕЙФУЕТ: ${cur?.label || ""}`;
      hudCol = "#69e8ff";
    }
    if (hudText) {
      ctx.fillStyle = "rgba(4, 12, 9, 0.78)";
      ctx.fillRect(8, 8, Math.min(W - 16, hudText.length * 7.4 + 16), 20);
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
    msgEl.textContent = out;
  };

  const step = (now) => {
    if (destroyed || api.isEnded()) return;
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
      if (valEls[idx]) valEls[idx].textContent = String(Math.round(values[idx]));
    };
    if (heldKeys.has("a") || heldKeys.has("arrowleft")) move(isStaged ? activeStageIdx : 0, -1);
    if (heldKeys.has("d") || heldKeys.has("arrowright")) move(isStaged ? activeStageIdx : 0, 1);
    if (heldKeys.has("s") || heldKeys.has("arrowdown")) move(1, -1);
    if (heldKeys.has("w") || heldKeys.has("arrowup")) move(1, 1);
    if (heldKeys.has("q")) move(2, -1);
    if (heldKeys.has("e")) move(2, 1);

    const evalRes = evaluateTuneMatch(puzzle, values, elapsedSec);

    if (isStaged) {
      // Поэтапная фиксация каналов: 1 → 2 → 3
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
        warnBox.className = "hk-tn-warn is-staged";
        warnTxt.textContent = ch
          ? `Этап ${activeStageIdx + 1}/${puzzle.channels.length}: удерживайте «${ch.label}» в целевой полосе (${Math.round((stageHold / stageHoldSec) * 100)}%)`
          : "Все каналы зафиксированы!";
        warnFill.style.width = `${Math.round((stageHold / stageHoldSec) * 100)}%`;
      }
      chCards.forEach((card, i) => {
        const isDone = stageLocked[i];
        const isCur = i === activeStageIdx;
        card?.classList.toggle("is-drift", isCur);
        card?.classList.toggle("is-stable", isDone);
        card?.classList.toggle("is-next", !isDone && !isCur);
        if (sliders[i]) sliders[i].disabled = !isCur;
        if (stateEls[i]) stateEls[i].textContent = isDone ? "🔒 ЗАФИКСИРОВАН" : (isCur ? "⚡ НАСТРОЙКА" : "⏳ ОЖИДАНИЕ");
      });
    } else {
      // Поочерёдный дрейф с телеграф-предупреждением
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
        if (evalRes.warning) {
          const nxt = puzzle.channels[evalRes.nextDriftIdx];
          const pctW = clamp((evalRes.warnLeftSec / Math.max(0.2, puzzle.warnSec)) * 100, 0, 100);
          warnBox.className = "hk-tn-warn is-alert";
          warnTxt.textContent = `⚠ ВНИМАНИЕ: скоро начнёт смещаться «${nxt?.label || ""}» — через ${evalRes.warnLeftSec.toFixed(1)} с (все каналы заморожены)`;
          warnFill.style.width = `${pctW.toFixed(1)}%`;
        } else {
          const cur = puzzle.channels[evalRes.driftIdx];
          const nxt = puzzle.channels[evalRes.nextDriftIdx];
          warnBox.className = "hk-tn-warn is-active";
          warnTxt.textContent = `⚡ Сейчас дрейфует: «${cur?.label || ""}» · остальные стабильны · далее: ${nxt?.label || ""}`;
          warnFill.style.width = "0%";
        }
      }

      chCards.forEach((card, i) => {
        const isDrifting = !evalRes.warning && evalRes.driftIdx === i;
        const isNext = evalRes.warning && evalRes.nextDriftIdx === i;
        card?.classList.toggle("is-drift", isDrifting);
        card?.classList.toggle("is-next", isNext);
        card?.classList.toggle("is-stable", !isDrifting && !isNext);
        if (stateEls[i]) {
          stateEls[i].textContent = isDrifting ? "⚡ ДРЕЙФ" : (isNext ? `⚠ ${evalRes.warnLeftSec.toFixed(1)}с` : "🔒 СТАБ.");
        }
      });
    }

    drawWave(elapsedSec, evalRes);
    if (matchEl) matchEl.textContent = `${Math.round(evalRes.match * 100)}%`;
    if (lockEl) {
      const isOkLock = isStaged ? Boolean(evalRes.channelMatches[activeStageIdx]?.inBand) : evalRes.locked;
      lockEl.textContent = isOkLock ? "ЗАХВАТ СИГНАЛА ●" : (evalRes.warning ? "ПАУЗА · СМЕНА КАНАЛА" : "ПОДСТРОЙКА");
      lockEl.classList.toggle("is-locked", isOkLock);
    }
    if (pctEl) pctEl.textContent = `${Math.round(progress)}%`;
    if (barEl) barEl.style.width = `${progress.toFixed(1)}%`;
    ledEls.forEach((led, i) => led?.classList.toggle("is-on", Boolean(stageLocked[i] || evalRes.channelMatches[i]?.inBand)));
    renderMessage(progress);

    if (progress >= 100 || (isStaged && activeStageIdx >= puzzle.channels.length)) {
      api.finish(true, `Передача расшифрована: «${puzzle.message}».`);
      return;
    }
    rafId = requestAnimationFrame(step);
  };

  rafId = requestAnimationFrame(step);

  return {
    useHint() {
      if (api.isEnded()) return false;
      const elapsedSec = (performance.now() - startTs) / 1000;
      const ev = evaluateTuneMatch(puzzle, values, elapsedSec);
      if (isStaged) {
        if (activeStageIdx < puzzle.channels.length) {
          values[activeStageIdx] = ev.targets[activeStageIdx];
          if (sliders[activeStageIdx]) sliders[activeStageIdx].value = String(values[activeStageIdx]);
          if (valEls[activeStageIdx]) valEls[activeStageIdx].textContent = String(Math.round(values[activeStageIdx]));
          stageLocked[activeStageIdx] = true;
          stageHold = 0;
          activeStageIdx++;
          hackSfx.hint();
          return true;
        }
        return false;
      }
      // Подстраиваем все каналы в центр целевого диапазона + буст расшифровки +20%
      ev.targets.forEach((t, i) => {
        values[i] = t;
        if (sliders[i]) sliders[i].value = String(t);
        if (valEls[i]) valEls[i].textContent = String(Math.round(t));
      });
      progress = Math.min(96, progress + 20);
      hackSfx.hint();
      return true;
    },
    destroy() {
      destroyed = true;
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    }
  };
}

// ── 5. КОНТУР ПОЛЯРНОСТЕЙ (polarity — Lights Out +/-) ────────────────────────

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
