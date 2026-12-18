// module/apps/hacking/renderers-text.mjs
// Интерактивные DOM-рендереры текстовых и логических мини-игр:
//   1) math   — «Арифметика Логиса» (быстрые вычисления +, −, ×, ÷)
//   2) words  — «Сборка Лексем» (Drag & Drop + клик-цепочка по колонкам)
//   3) wordle — «Стена Текста / Вордл наоборот» (дамп памяти + подсказки букв)

import { esc } from "../../helpers/html.mjs";
import { evaluateWordleGuess } from "../../helpers/hacking-engines.mjs";
import { hackSfx } from "./audio.mjs";

// ── 1. Арифметика Логиса (math) ──────────────────────────────────────────────

export function mountMathGame(stage, puzzle, api) {
  let idx = 0;
  let mistakes = 0;
  let eliminated = new Set();
  let hintChoicesShown = false;
  let lastFeedback = "";
  let shakeNext = false;

  const render = () => {
    const cur = puzzle.items[idx];
    if (!cur) return;
    const pips = puzzle.items.map((_, i) =>
      `<span class="hk-pip ${i < idx ? "done" : (i === idx ? "cur" : "")}"></span>`
    ).join("");
    const lives = Array.from({ length: puzzle.maxMistakes }, (_, i) =>
      `<i class="fa-solid fa-heart hk-life ${i < (puzzle.maxMistakes - mistakes) ? "on" : "off"}"></i>`
    ).join("");
    const showChoices = !puzzle.manualOnly || hintChoicesShown;
    const choicesHtml = showChoices
      ? `<div class="hk-math-choices">
          ${cur.choices.map(ch => `
            <button type="button" class="hk-math-opt ${eliminated.has(ch) ? "is-elim" : ""}" data-math-opt="${ch}" ${eliminated.has(ch) ? "disabled" : ""}>${ch}</button>
          `).join("")}
        </div>`
      : `<div class="hk-math-manual-note"><i class="fa-solid fa-terminal"></i> Режим Механикум / СШК: быстрые варианты скрыты — введите точный ответ с клавиатуры и нажмите Enter.</div>`;

    stage.innerHTML = `
      <div class="hk-math">
        <div class="hk-subbar">
          <div class="hk-pips" aria-label="Прогресс">${pips}</div>
          <span class="hk-counter">РАСЧЁТ <b>${idx + 1}</b> / ${puzzle.count}</span>
          <span class="hk-lives" data-tooltip="Допустимые ошибки">${lives}</span>
        </div>
        <div class="hk-math-screen${shakeNext ? " hk-shake" : ""}">
          <div class="hk-math-eyebrow">КОНТРОЛЬНАЯ СУММА УЗЛА #${idx + 1}</div>
          <div class="hk-math-expr">${esc(cur.expr)} = <span class="hk-math-q">?</span></div>
          <div class="hk-math-feedback${lastFeedback ? " is-bad" : ""}" data-fb>${esc(lastFeedback)}</div>
        </div>
        <form class="hk-math-input-row" data-math-form>
          <input type="number" class="hk-math-input" data-math-inp placeholder="Введите ответ и нажмите Enter…" autocomplete="off"/>
          <button type="submit" class="hk-btn primary"><i class="fa-solid fa-check"></i> Ввод</button>
        </form>
        ${choicesHtml}
      </div>
    `;

    if (shakeNext) {
      shakeNext = false;
      setTimeout(() => stage.querySelector(".hk-math-screen")?.classList.remove("hk-shake"), 260);
    }

    const inp = stage.querySelector("[data-math-inp]");
    setTimeout(() => inp?.focus?.(), 15);

    const submitVal = (val) => {
      if (api.isEnded()) return;
      const n = Number(val);
      if (!Number.isFinite(n)) return;
      if (n === cur.answer) {
        hackSfx.good();
        idx++;
        eliminated = new Set();
        hintChoicesShown = false;
        lastFeedback = "";
        if (idx >= puzzle.count) {
          api.finish(true, `Все ${puzzle.count} контрольных сумм подтверждены (ошибок: ${mistakes}).`);
          return;
        }
        render();
      } else {
        hackSfx.bad();
        mistakes++;
        api.addMistake();
        lastFeedback = `ОШИБКА СУММЫ (${n}) · осталось попыток: ${Math.max(0, puzzle.maxMistakes - mistakes)}`;
        shakeNext = true;
        if (mistakes >= puzzle.maxMistakes) {
          render();
          api.finish(false, `Превышен лимит ошибок вычисления (${mistakes}/${puzzle.maxMistakes}).`);
          return;
        }
        render();
      }
    };

    stage.querySelector("[data-math-form]")?.addEventListener("submit", (ev) => {
      ev.preventDefault();
      if (inp && String(inp.value).trim() !== "") submitVal(inp.value);
    });
    stage.querySelectorAll("[data-math-opt]").forEach(btn => {
      btn.addEventListener("click", () => submitVal(btn.dataset.mathOpt));
    });
  };

  render();

  return {
    useHint() {
      const cur = puzzle.items[idx];
      if (!cur) return false;
      const wrong = cur.choices.filter(c => c !== cur.answer && !eliminated.has(c));
      if (!wrong.length && (!puzzle.manualOnly || hintChoicesShown)) return false;
      hintChoicesShown = true;
      for (const w of wrong.slice(0, 2)) eliminated.add(w);
      hackSfx.hint();
      render();
      return true;
    },
    destroy() {}
  };
}

// ── 2. Сборка слов из фрагментов (words — Drag & Drop + клик) ────────────────

export function mountWordsGame(stage, puzzle, api) {
  const solvedIds = new Set();
  let mistakes = 0;
  // Текущая выбранная цепочка кликом: [wordId_col0, wordId_col1]
  let chain = [];
  let flashMsg = "";
  let flashTone = "";

  const tryCommitChain = (ids) => {
    if (api.isEnded()) return;
    if (ids.length < puzzle.colCount) return;
    const allMatch = ids.every(id => id === ids[0]);
    if (allMatch) {
      solvedIds.add(ids[0]);
      chain = [];
      const w = puzzle.words.find(x => x.id === ids[0]);
      flashMsg = `СОБРАНО: ${w?.full || ""}`;
      flashTone = "ok";
      hackSfx.good();
      if (solvedIds.size >= puzzle.wordCount) {
        render();
        api.finish(true, `Восстановлены все ${puzzle.wordCount} терминов (ошибок: ${mistakes}).`);
        return;
      }
      render();
    } else {
      mistakes++;
      api.addMistake();
      chain = [];
      flashMsg = `НЕСОВМЕСТИМЫЕ ФРАГМЕНТЫ · осталось попыток: ${Math.max(0, puzzle.maxMistakes - mistakes)}`;
      flashTone = "bad";
      hackSfx.bad();
      render();
      if (mistakes >= puzzle.maxMistakes) {
        api.finish(false, `Повреждён буфер сборки лексем (ошибок: ${mistakes}/${puzzle.maxMistakes}).`);
      }
    }
  };

  const render = () => {
    const lives = Array.from({ length: puzzle.maxMistakes }, (_, i) =>
      `<i class="fa-solid fa-heart hk-life ${i < (puzzle.maxMistakes - mistakes) ? "on" : "off"}"></i>`
    ).join("");
    const colTitles = puzzle.colCount === 3
      ? ["ПРЕФИКС", "КОРЕНЬ", "ОКОНЧАНИЕ"]
      : ["НАЧАЛО", "ОКОНЧАНИЕ"];

    const previewTokens = Array.from({ length: puzzle.colCount }, (_, ci) => {
      const pickedId = chain[ci];
      const item = pickedId ? puzzle.columns[ci].find(e => e.wordId === pickedId) : null;
      return `<span class="hk-wslot ${item ? "filled" : (ci === chain.length ? "next" : "")}">${item ? esc(item.text) : `Ч.${ci + 1}`}</span>`;
    }).join(`<span class="hk-wplus">+</span>`);

    const solvedHtml = puzzle.words
      .filter(w => solvedIds.has(w.id))
      .map(w => `<span class="hk-wchip"><i class="fa-solid fa-check"></i> ${esc(w.full)}</span>`)
      .join("");

    const isDense = puzzle.columns.some(col => col.length >= 8);
    const hintText = puzzle.decoyCount > 0
      ? `Перетащите фрагмент слева направо (или кликайте по колонкам). <b>Внимание:</b> в колонках скрыты <b>${puzzle.decoyCount}</b> ложных фрагментов скрап-кода (обманок)!`
      : `Перетащите фрагмент слева направо на подходящую часть слова (или кликайте по колонкам слева направо).`;

    stage.innerHTML = `
      <div class="hk-words ${isDense ? "is-dense" : ""}">
        <div class="hk-subbar">
          <span class="hk-counter">СОБРАНО <b>${solvedIds.size}</b> / ${puzzle.wordCount}</span>
          <div class="hk-wpreview">${previewTokens}</div>
          <span class="hk-lives" data-tooltip="Допустимые ошибки">${lives}</span>
        </div>
        <div class="hk-words-hint">${hintText}</div>
        <div class="hk-words-grid cols-${puzzle.colCount}">
          ${puzzle.columns.map((col, ci) => `
            <div class="hk-wcol" data-col="${ci}">
              <div class="hk-wcol-head">${colTitles[ci] || `КОЛОНКА ${ci + 1}`}</div>
              <div class="hk-wcol-list">
                ${col.map(e => {
                  const isSolved = solvedIds.has(e.wordId);
                  const isSel = chain[ci] === e.wordId;
                  const canDrag = !isSolved && ci < puzzle.colCount - 1;
                  return `<button type="button"
                    class="hk-wfrag ${isSolved ? "is-solved" : ""} ${isSel ? "is-sel is-selected" : ""}"
                    data-wcol="${ci}" data-wid="${esc(e.wordId)}"
                    draggable="${canDrag ? "true" : "false"}"
                    ${isSolved ? "disabled" : ""}>
                    <span class="hk-wfrag-grip" aria-hidden="true">${canDrag ? "⋮⋮" : "◈"}</span>
                    <b>${esc(e.text)}</b>
                  </button>`;
                }).join("")}
              </div>
            </div>
          `).join("")}
        </div>
        ${flashMsg ? `<div class="hk-inline-msg is-${flashTone}">${esc(flashMsg)}</div>` : ""}
        ${solvedHtml ? `<div class="hk-solved-tray">${solvedHtml}</div>` : ""}
      </div>
    `;

    let dragState = null;

    stage.querySelectorAll(".hk-wfrag:not([disabled])").forEach(btn => {
      const ci = Number(btn.dataset.wcol);
      const wid = btn.dataset.wid;

      // Клик-цепочка (удобна и на тачпаде, и в 3-колоночном режиме)
      btn.addEventListener("click", () => {
        if (api.isEnded()) return;
        hackSfx.click();
        if (ci === 0) {
          chain = chain[0] === wid ? [] : [wid];
        } else if (ci === chain.length) {
          chain = [...chain, wid];
          if (chain.length === puzzle.colCount) {
            tryCommitChain(chain);
            return;
          }
        } else if (ci < chain.length) {
          chain = [...chain.slice(0, ci), wid];
        } else {
          flashMsg = `Сначала выберите фрагмент в колонке «${colTitles[chain.length]}».`;
          flashTone = "warn";
        }
        render();
      });

      // Drag & Drop (2-колоночный: перетягиваем 0 → 1; 3-колоночный: 0 → 1 и (0+1) → 2)
      btn.addEventListener("dragstart", (ev) => {
        if (ci >= puzzle.colCount - 1) { ev.preventDefault(); return; }
        if (ci === 0) {
          dragState = { col: 0, ids: [wid] };
        } else if (ci === 1 && chain[0]) {
          dragState = { col: 1, ids: [chain[0], wid] };
        } else {
          ev.preventDefault();
          flashMsg = `Сначала выберите фрагмент в колонке «${colTitles[0]}».`;
          flashTone = "warn";
          render();
          return;
        }
        btn.classList.add("is-dragging");
        try { ev.dataTransfer.setData("text/plain", JSON.stringify(dragState)); } catch { /* ignore */ }
      });

      btn.addEventListener("dragend", () => {
        btn.classList.remove("is-dragging");
        stage.querySelectorAll(".is-drop-over, .is-dragover").forEach(el => el.classList.remove("is-drop-over", "is-dragover"));
      });

      btn.addEventListener("dragover", (ev) => {
        if (!dragState) return;
        if (ci === dragState.col + 1) {
          ev.preventDefault();
          btn.classList.add("is-drop-over", "is-dragover");
        }
      });

      btn.addEventListener("dragleave", () => btn.classList.remove("is-drop-over", "is-dragover"));

      btn.addEventListener("drop", (ev) => {
        ev.preventDefault();
        btn.classList.remove("is-drop-over", "is-dragover");
        if (!dragState || ci !== dragState.col + 1) return;
        const nextIds = [...dragState.ids, wid];
        dragState = null;
        if (nextIds.length === puzzle.colCount) {
          tryCommitChain(nextIds);
        } else {
          chain = nextIds;
          hackSfx.click();
          render();
        }
      });
    });
  };

  render();

  return {
    useHint() {
      const rem = puzzle.words.find(w => !solvedIds.has(w.id));
      if (!rem) return false;
      solvedIds.add(rem.id);
      chain = [];
      flashMsg = `ПОДСКАЗКА ДУХА МАШИНЫ: ${rem.full}`;
      flashTone = "ok";
      hackSfx.hint();
      if (solvedIds.size >= puzzle.wordCount) {
        render();
        api.finish(true, `Все ${puzzle.wordCount} терминов собраны.`);
      } else {
        render();
      }
      return true;
    },
    destroy() {}
  };
}

// ── 3. Стена текста / «Вордл наоборот» (wordle) ──────────────────────────────

export function mountWordleGame(stage, puzzle, api) {
  const history = [];
  const triedWords = new Map(); // word -> evalResult
  const revealedIdx = new Set();
  let notice = "";
  let noticeTone = "";

  const submitWord = (rawWord, isDecoy) => {
    if (api.isEnded()) return;
    const word = String(rawWord || "").toUpperCase();
    if (triedWords.has(word)) return;

    if (isDecoy || word.length !== puzzle.wordLen) {
      hackSfx.bad();
      api.addMistake();
      history.push({ guess: word, wrongLen: true, states: Array(word.length).fill("absent"), exactCount: 0, presentCount: 0 });
      triedWords.set(word, { wrongLen: true });
      notice = `«${word}» имеет длину ${word.length}, а пароль ровно ${puzzle.wordLen} букв! Попытка потеряна.`;
      noticeTone = "bad";
      render();
      if (history.length >= puzzle.maxAttempts) {
        api.finish(false, `Попытки исчерпаны. Пароль узла: ${puzzle.target}.`);
      }
      return;
    }

    const ev = evaluateWordleGuess(word, puzzle.target);
    history.push(ev);
    triedWords.set(word, ev);
    if (ev.correct) {
      hackSfx.good();
      notice = `ДОСТУП ПОДТВЕРЖДЁН: ${puzzle.target}`;
      noticeTone = "ok";
      render();
      api.finish(true, `Пароль «${puzzle.target}» подобран за ${history.length} из ${puzzle.maxAttempts} попыток.`);
      return;
    }

    hackSfx.click();
    notice = `«${word}»: на месте ${ev.exactCount}, не на месте ${ev.presentCount}.`;
    noticeTone = ev.exactCount > 0 || ev.presentCount > 0 ? "warn" : "bad";
    render();
    if (history.length >= puzzle.maxAttempts) {
      api.finish(false, `Попытки исчерпаны (${puzzle.maxAttempts}). Пароль: ${puzzle.target}.`);
    }
  };

  const render = () => {
    const left = Math.max(0, puzzle.maxAttempts - history.length);
    const maskSlots = Array.from({ length: puzzle.wordLen }, (_, i) => {
      const knownExact = revealedIdx.has(i) || history.some(h => !h.wrongLen && h.states[i] === "exact");
      return `<span class="hk-wl-slot ${knownExact ? "known" : ""}">${knownExact ? esc(puzzle.target[i]) : "?"}</span>`;
    }).join("");

    const wallHtml = puzzle.wallLines.map(line => `
      <div class="hk-wl-row">
        <span class="hk-wl-addr">${esc(line.addr)}</span>
        <span class="hk-wl-code">${line.segs.map(seg => {
          if (seg.type !== "word") return `<span class="hk-wl-noise">${esc(seg.text)}</span>`;
          const prev = triedWords.get(seg.text);
          if (prev && !prev.wrongLen) {
            const colored = [...seg.text].map((ch, idx) =>
              `<i class="hk-ch is-${prev.states[idx]}">${esc(ch)}</i>`
            ).join("");
            return `<span class="hk-wl-word is-tried">${colored}</span>`;
          }
          if (prev?.wrongLen) {
            return `<span class="hk-wl-word is-decoy-tried">${esc(seg.text)}</span>`;
          }
          return `<button type="button" class="hk-wl-word" data-wl-word="${esc(seg.text)}" data-wl-decoy="${seg.isDecoy ? 1 : 0}">${esc(seg.text)}</button>`;
        }).join("")}</span>
      </div>
    `).join("");

    const histHtml = history.map((h, i) => `
      <div class="hk-wl-hist-row">
        <span class="hk-wl-hnum">#${i + 1}</span>
        <span class="hk-wl-hletters">${[...h.guess].map((ch, ci) =>
          `<i class="hk-ch-box is-${h.states[ci] || "absent"}">${esc(ch)}</i>`
        ).join("")}</span>
        <span class="hk-wl-hstat">${h.wrongLen ? "ДЛИНА!" : `${h.exactCount}✓ ${h.presentCount}~`}</span>
      </div>
    `).join("");

    stage.innerHTML = `
      <div class="hk-wordle">
        <div class="hk-subbar">
          <div class="hk-wl-clue">ПАРОЛЬ: <b>${puzzle.wordLen} БУКВ</b> <span class="hk-wl-mask">${maskSlots}</span></div>
          <span class="hk-counter">ПОПЫТОК: <b>${left}</b> / ${puzzle.maxAttempts}</span>
        </div>
        <div class="hk-wl-split">
          <div class="hk-wl-wall" role="region" aria-label="Стена текста когитатора">${wallHtml}</div>
          <div class="hk-wl-log">
            <div class="hk-wl-log-head">ЖУРНАЛ ПРОВЕРОК</div>
            <div class="hk-wl-legend">
              <span><i class="hk-ch-box is-exact">А</i> на месте</span>
              <span><i class="hk-ch-box is-present">Б</i> есть в слове</span>
              <span><i class="hk-ch-box is-absent">В</i> нет</span>
            </div>
            <div class="hk-wl-hist">${histHtml || `<div class="hk-wl-empty">Выберите слово длины ${puzzle.wordLen} в стене кода…</div>`}</div>
          </div>
        </div>
        ${notice ? `<div class="hk-inline-msg is-${noticeTone}">${esc(notice)}</div>` : ""}
      </div>
    `;

    stage.querySelectorAll("[data-wl-word]").forEach(btn => {
      btn.addEventListener("click", () => submitWord(btn.dataset.wlWord, btn.dataset.wlDecoy === "1"));
    });
  };

  render();

  return {
    useHint() {
      const hidden = [];
      for (let i = 0; i < puzzle.wordLen; i++) {
        const known = revealedIdx.has(i) || history.some(h => !h.wrongLen && h.states[i] === "exact");
        if (!known) hidden.push(i);
      }
      if (!hidden.length) return false;
      const pos = hidden[Math.floor(Math.random() * hidden.length)];
      revealedIdx.add(pos);
      notice = `Подсказка Духа Машины: буква №${pos + 1} — «${puzzle.target[pos]}».`;
      noticeTone = "ok";
      hackSfx.hint();
      render();
      return true;
    },
    destroy() {}
  };
}
