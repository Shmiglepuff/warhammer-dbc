// module/apps/hacking/games/pairs.mjs
// Рендерер мини-игры №10 «Бинарные Пары» (запоминание 2–30 с + слепые цепи / скрытые контакты).

import { esc } from "../../../helpers/html.mjs";
import { clamp } from "../../../helpers/hacking/rng.mjs";
import { hackSfx } from "../audio.mjs";

const PAIR_WIRE_COLORS = ["#5bf0a8", "#f0c75e", "#56c7ff", "#ff779c", "#b78cff", "#ff9e57", "#6ce6dc", "#a6e861", "#ff6b6b", "#d8c4ff"];

export function mountPairsGame(stage, puzzle, api) {
  const isFlip = puzzle.mode === "flip";
  let mistakes = 0;
  let destroyed = false;
  let memInterval = null;
  let flipTimeout = null;

  if (isFlip) {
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

  let phase = "memorize";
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

  let memStart = Date.now();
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
        memStart = Math.min(Date.now(), memStart + 5000);
        memLeft = Math.min(puzzle.memorizeSec, Math.max(0, puzzle.memorizeSec - (Date.now() - memStart) / 1000));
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
