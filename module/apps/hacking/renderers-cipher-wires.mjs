// module/apps/hacking/renderers-cipher-wires.mjs
// ═════════════════════════════════════════════════════════════════════════════
//  Интерактивные рендереры 2 новых мини-игр (#17 и #18):
//   17) wires  — «Разводка Проводов» (планарная трассировка кабелей без пересечений)
//   18) cipher — «Ксеношифр / Кодекс» (Морзе со звуком, Руны Аэльдари, Глифы Орков, Бинарик)
// ═════════════════════════════════════════════════════════════════════════════

import { esc } from "../../helpers/html.mjs";
import {
  evaluateCipherAnswer,
  validateWiresBoard
} from "../../helpers/hacking-engines-extra.mjs";
import { hackSfx } from "./audio.mjs";

const PIN_TAGS = ["A", "B", "C", "D", "E", "F", "G", "H"];

// ── 17. РАЗВОДКА ПРОВОДОВ (wires — Numberlink / Flow без пересечений) ───────

export function mountWiresGame(stage, puzzle, api) {
  const N = puzzle.size;
  const paths = new Map(); // pairId -> Array<[r, c]>
  const hintLocked = new Set();
  let activeId = -1;
  let dragging = false;
  let destroyed = false;
  let msg = puzzle.fillAll
    ? "Соедините все парные клеммы проводами без пересечений, задействовав всю плату!"
    : "Проведите провода между парными клеммами так, чтобы кабели не пересекались. ПКМ — снять провод.";
  let msgTone = "";

  const pairById = new Map(puzzle.pairs.map(p => [p.id, p]));
  const termMap = new Map(); // "r:c" -> { pairId, end }
  for (const p of puzzle.pairs) {
    termMap.set(`${p.start[0]}:${p.start[1]}`, { pairId: p.id, end: "start" });
    termMap.set(`${p.end[0]}:${p.end[1]}`, { pairId: p.id, end: "end" });
  }

  const isPairComplete = (pid) => {
    const p = pairById.get(pid);
    const path = paths.get(pid);
    if (!p || !path || path.length < 2) return false;
    const a = path[0], b = path[path.length - 1];
    return (a[0] === p.start[0] && a[1] === p.start[1] && b[0] === p.end[0] && b[1] === p.end[1])
      || (a[0] === p.end[0] && a[1] === p.end[1] && b[0] === p.start[0] && b[1] === p.start[1]);
  };

  const ownerAt = (r, c) => {
    for (const [pid, path] of paths.entries()) {
      if (path.some(([pr, pc]) => pr === r && pc === c)) return pid;
    }
    return -1;
  };

  const checkWin = () => {
    const obj = {};
    for (const [pid, path] of paths.entries()) obj[pid] = path;
    const res = validateWiresBoard(puzzle, obj);
    if (res.solved) {
      dragging = false;
      activeId = -1;
      render();
      api.finish(true, `Все ${puzzle.pairCount} кабелей разведены без пересечений (${res.occupiedCount}/${res.totalCells} ячеек)!`);
      return true;
    }
    if (res.connectedCount === res.totalPairs && puzzle.fillAll && !res.solved) {
      msg = `Все пары замкнуты, но нужно задействовать 100% ячеек платы (${res.occupiedCount}/${res.totalCells})!`;
      msgTone = "warn";
    }
    return false;
  };

  const stepTo = (r, c) => {
    if (activeId < 0 || hintLocked.has(activeId)) return false;
    const p = pairById.get(activeId);
    const path = paths.get(activeId);
    if (!p || !path || !path.length) return false;

    const tip = path[path.length - 1];
    if (tip[0] === r && tip[1] === c) return false;

    // Если кликнули на предпоследнюю/предыдущую клетку своего провода — откат назад
    const selfIdx = path.findIndex(([pr, pc]) => pr === r && pc === c);
    if (selfIdx >= 0) {
      path.splice(selfIdx + 1);
      hackSfx.click();
      return true;
    }

    // Если провод уже дошёл до второй клеммы, дальше его не тянем
    if (isPairComplete(activeId)) return false;

    const dist = Math.abs(tip[0] - r) + Math.abs(tip[1] - c);
    // Если курсор быстро проскочил 2 клетки по прямой — интерполируем промежуточную
    if (dist === 2 && (tip[0] === r || tip[1] === c)) {
      const mr = (tip[0] + r) / 2;
      const mc = (tip[1] + c) / 2;
      if (stepTo(mr, mc)) return stepTo(r, c);
      return false;
    }
    if (dist !== 1) return false;

    // Запрет пересечения чужих клемм и чужих кабелей!
    const tm = termMap.get(`${r}:${c}`);
    if (tm && tm.pairId !== activeId) {
      hackSfx.rattle();
      msg = "Чужая клемма! Провода не должны пересекаться.";
      msgTone = "bad";
      return true;
    }
    const occ = ownerAt(r, c);
    if (occ >= 0 && occ !== activeId) {
      hackSfx.rattle();
      msg = `Пересечение с кабелем «${pairById.get(occ)?.label || ""}» запрещено — обойдите его или сбросьте ПКМ!`;
      msgTone = "bad";
      return true;
    }

    path.push([r, c]);
    if (tm && tm.pairId === activeId) {
      dragging = false;
      activeId = -1;
      hackSfx.heavyPlug();
      msg = `Кабель «${p.label}» успешно подключён!`;
      msgTone = "ok";
      return true;
    }
    hackSfx.click();
    return true;
  };

  const render = () => {
    if (destroyed) return;
    const obj = {};
    for (const [pid, path] of paths.entries()) obj[pid] = path;
    const st = validateWiresBoard(puzzle, obj);

    const cellPx = 100;
    const vbSize = N * cellPx;
    const cablesSvg = [...paths.entries()].map(([pid, path]) => {
      if (!path || path.length < 2) return "";
      const p = pairById.get(pid);
      const pts = path.map(([r, c]) => `${c * cellPx + cellPx / 2},${r * cellPx + cellPx / 2}`).join(" ");
      const complete = isPairComplete(pid);
      return `
        <polyline class="hk-wr-casing" points="${pts}"/>
        <polyline class="hk-wr-line ${complete ? "is-done" : ""}" points="${pts}" stroke="${p?.hex || "#5bf0a8"}"/>
      `;
    }).join("");

    const cellsHtml = [];
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        const tm = termMap.get(`${r}:${c}`);
        const occ = ownerAt(r, c);
        const ownerPair = tm ? pairById.get(tm.pairId) : (occ >= 0 ? pairById.get(occ) : null);
        const isActive = (tm && tm.pairId === activeId) || (occ >= 0 && occ === activeId);
        const isDone = ownerPair ? isPairComplete(ownerPair.id) : false;
        const styleCol = ownerPair ? `style="--wr-col:${ownerPair.hex}"` : "";
        cellsHtml.push(`
          <div class="hk-wr-cell ${tm ? "is-term" : ""} ${occ >= 0 ? "is-occ" : ""} ${isActive ? "is-act" : ""} ${isDone ? "is-done" : ""}"
               data-wr-r="${r}" data-wr-c="${c}" ${styleCol}>
            ${tm ? `<span class="hk-wr-pin" title="${esc(ownerPair?.label || "")}">${PIN_TAGS[tm.pairId % PIN_TAGS.length]}</span>` : `<span class="hk-wr-pad"></span>`}
          </div>
        `);
      }
    }

    stage.innerHTML = `
      <div class="hk-wires">
        <div class="hk-subbar">
          <span class="hk-counter">КАБЕЛИ: <b>${st.connectedCount}</b> / ${puzzle.pairCount}</span>
          <span class="hk-counter">${puzzle.fillAll ? `ПЛАТА (100%): <b>${st.occupiedCount}</b> / ${st.totalCells}` : `ПОЛЕ: <b>${N}×${N}</b>`}</span>
          <button type="button" class="hk-btn sm" data-wr-reset title="Очистить все проведённые провода"><i class="fa-solid fa-rotate-left"></i> Сброс платы</button>
        </div>

        <div class="hk-wr-stage">
          <div class="hk-wr-board" data-wr-board style="--wr-n:${N}">
            <div class="hk-wr-grid" style="grid-template-columns: repeat(${N}, minmax(0, 1fr))">
              ${cellsHtml.join("")}
            </div>
            <svg class="hk-wr-svg" viewBox="0 0 ${vbSize} ${vbSize}" preserveAspectRatio="none">${cablesSvg}</svg>
          </div>
        </div>

        <div class="hk-pkt-msg ${msgTone ? `is-${msgTone}` : ""}">${esc(msg)}</div>
      </div>
    `;

    stage.querySelector("[data-wr-reset]")?.addEventListener("click", () => {
      if (api.isEnded()) return;
      for (const pid of [...paths.keys()]) {
        if (!hintLocked.has(pid)) paths.delete(pid);
      }
      activeId = -1;
      dragging = false;
      msg = "Плата очищена — прокладывайте кабели заново.";
      msgTone = "";
      hackSfx.shift();
      render();
    });

    const boardEl = stage.querySelector("[data-wr-board]");
    boardEl?.addEventListener("contextmenu", (ev) => {
      ev.preventDefault();
      if (api.isEnded()) return;
      const cell = ev.target.closest?.("[data-wr-r]");
      if (!cell) return;
      const r = Number(cell.dataset.wrR);
      const c = Number(cell.dataset.wrC);
      const occ = ownerAt(r, c);
      if (occ >= 0 && !hintLocked.has(occ)) {
        paths.delete(occ);
        if (activeId === occ) { activeId = -1; dragging = false; }
        hackSfx.click();
        msg = `Кабель «${pairById.get(occ)?.label || ""}» снят.`;
        msgTone = "";
        render();
      }
    });

    stage.querySelectorAll("[data-wr-r]").forEach(cell => {
      const r = Number(cell.dataset.wrR);
      const c = Number(cell.dataset.wrC);

      cell.addEventListener("pointerdown", (ev) => {
        if (ev.button !== 0 || api.isEnded()) return;
        ev.preventDefault();
        const tm = termMap.get(`${r}:${c}`);
        if (tm) {
          if (hintLocked.has(tm.pairId)) return;
          paths.set(tm.pairId, [[r, c]]);
          activeId = tm.pairId;
          dragging = true;
          hackSfx.heavyPlug();
          msg = `Тяните кабель «${pairById.get(tm.pairId)?.label || ""}» к парной клемме ${PIN_TAGS[tm.pairId % PIN_TAGS.length]}.`;
          msgTone = "";
          render();
          return;
        }
        const occ = ownerAt(r, c);
        if (occ >= 0 && !hintLocked.has(occ)) {
          const path = paths.get(occ);
          const idx = path.findIndex(([pr, pc]) => pr === r && pc === c);
          if (idx >= 0) path.splice(idx + 1);
          activeId = occ;
          dragging = true;
          hackSfx.click();
          render();
          return;
        }
        if (activeId >= 0) {
          if (stepTo(r, c)) {
            if (!checkWin()) render();
          }
        }
      });

      cell.addEventListener("pointerenter", () => {
        if (!dragging || activeId < 0 || api.isEnded()) return;
        if (stepTo(r, c)) {
          if (!checkWin()) render();
        }
      });
    });
  };

  const onPointerUp = () => { dragging = false; };
  window.addEventListener("pointerup", onPointerUp);

  render();

  return {
    useHint() {
      if (api.isEnded()) return false;
      const target = puzzle.pairs.find(p => !isPairComplete(p.id)) || puzzle.pairs.find(p => !hintLocked.has(p.id));
      if (!target) return false;
      const solSet = new Set(target.solutionPath.map(([r, c]) => `${r}:${c}`));
      // Освобождаем клетки решения от конфликтующих пользовательских кабелей
      for (const [pid, path] of [...paths.entries()]) {
        if (pid === target.id || hintLocked.has(pid)) continue;
        if (path.some(([r, c]) => solSet.has(`${r}:${c}`))) paths.delete(pid);
      }
      paths.set(target.id, target.solutionPath.map(([r, c]) => [r, c]));
      hintLocked.add(target.id);
      activeId = -1;
      dragging = false;
      hackSfx.hint();
      msg = `Подсказка: проложен оптимальный маршрут кабеля «${target.label}» (${PIN_TAGS[target.id % PIN_TAGS.length]})!`;
      msgTone = "ok";
      if (!checkWin()) render();
      return true;
    },
    destroy() {
      destroyed = true;
      window.removeEventListener("pointerup", onPointerUp);
    }
  };
}

// ── 18. КСЕНОШИФР / КОДЕКС (cipher — Морзе, Руны Аэльдари, Орки, Бинарик) ────

export function mountCipherGame(stage, puzzle, api) {
  const userByIdx = {};
  const states = {};
  const revealedDamaged = new Set();
  const letterTokens = puzzle.tokens.filter(t => !t.isSpace);
  let activeIdx = letterTokens[0]?.idx ?? -1;
  let mistakes = 0;
  let msg = puzzle.damagedCount > 0
    ? `Расшифруйте перехват по Кодексу. Повреждено символов: ${puzzle.damagedCount} — восстановите их по смыслу и повторам!`
    : "Сопоставьте символы передачи с таблицей Кодекса и нажмите «Расшифровать».";
  let msgTone = "";
  let destroyed = false;
  let morseTimers = [];
  let isPlayingMorse = false;

  const stopMorse = () => {
    for (const tid of morseTimers) clearTimeout(tid);
    morseTimers = [];
    isPlayingMorse = false;
    stage.querySelectorAll(".hk-cp-tile.is-sounding").forEach(el => el.classList.remove("is-sounding"));
    const btn = stage.querySelector("[data-cp-morse]");
    if (btn) btn.classList.remove("is-playing");
  };

  const playMorse = () => {
    if (!puzzle.hasMorseAudio) return;
    if (isPlayingMorse) { stopMorse(); return; }
    isPlayingMorse = true;
    const btn = stage.querySelector("[data-cp-morse]");
    if (btn) btn.classList.add("is-playing");
    let tMs = 40;
    for (const tok of puzzle.tokens) {
      if (tok.isSpace) { tMs += 380; continue; }
      const startMs = tMs;
      const codeStr = String(tok.code || "");
      for (const sym of codeStr) {
        const durSec = sym === "—" || sym === "-" ? 0.22 : 0.08;
        const hitMs = tMs;
        morseTimers.push(setTimeout(() => {
          if (destroyed) return;
          hackSfx.morseTone(durSec);
        }, hitMs));
        tMs += Math.round(durSec * 1000) + 75;
      }
      const endMs = tMs;
      morseTimers.push(setTimeout(() => {
        if (destroyed) return;
        stage.querySelectorAll(".hk-cp-tile.is-sounding").forEach(el => el.classList.remove("is-sounding"));
        stage.querySelector(`[data-cp-idx="${tok.idx}"]`)?.classList.add("is-sounding");
      }, startMs));
      morseTimers.push(setTimeout(() => {
        if (destroyed) return;
        stage.querySelector(`[data-cp-idx="${tok.idx}"]`)?.classList.remove("is-sounding");
      }, endMs));
      tMs += 210;
    }
    morseTimers.push(setTimeout(() => { stopMorse(); }, tMs + 60));
  };

  const nextUnlockedIdx = (fromIdx, dir = 1) => {
    const pos = letterTokens.findIndex(t => t.idx === fromIdx);
    const n = letterTokens.length;
    if (!n) return -1;
    for (let step = 1; step <= n; step++) {
      const cand = letterTokens[(pos + dir * step + n * 2) % n];
      if (states[cand.idx] !== "exact") return cand.idx;
    }
    return fromIdx;
  };

  const setCharAt = (idx, ch) => {
    if (idx < 0 || states[idx] === "exact") return;
    const norm = String(ch || "").toUpperCase().replace(/Ё/g, "Е").slice(0, 1);
    if (!norm) return;
    userByIdx[idx] = norm;
    if (states[idx] === "wrong") delete states[idx];
    hackSfx.click();
    // Авто-переход к следующему пустому/незафиксированному слоту
    const emptyNext = letterTokens.find(t => t.idx > idx && states[t.idx] !== "exact" && !userByIdx[t.idx]);
    activeIdx = emptyNext ? emptyNext.idx : nextUnlockedIdx(idx, 1);
    render();
  };

  const applyHighlight = (code) => {
    stage.querySelectorAll("[data-cp-code]").forEach(el => {
      el.classList.toggle("is-match-hl", Boolean(code) && el.dataset.cpCode === code);
    });
  };

  const checkSubmit = () => {
    if (api.isEnded()) return;
    const ev = evaluateCipherAnswer(puzzle, userByIdx);
    for (const [k, v] of Object.entries(ev.states)) states[k] = v;
    if (ev.solved) {
      stopMorse();
      render();
      api.finish(true, `Сообщение «${puzzle.targetText}» расшифровано (${puzzle.alphabetLabel}, ошибок: ${mistakes})!`);
      return;
    }
    mistakes++;
    api.addMistake();
    hackSfx.bad();
    msg = `Совпало ${ev.exactCount}/${ev.totalCount} букв · верные закреплены, исправьте выделенные (${Math.max(0, puzzle.maxMistakes - mistakes)} поп.)`;
    msgTone = "bad";
    const firstBad = letterTokens.find(t => states[t.idx] !== "exact");
    if (firstBad) activeIdx = firstBad.idx;
    render();
    if (mistakes >= puzzle.maxMistakes) {
      stopMorse();
      api.finish(false, `Канал перехвата потерян — ошибка дешифровки (${mistakes}/${puzzle.maxMistakes}).`);
    }
  };

  const render = () => {
    if (destroyed) return;
    const lives = Array.from({ length: puzzle.maxMistakes }, (_, i) =>
      `<i class="fa-solid fa-heart hk-life ${i < (puzzle.maxMistakes - mistakes) ? "on" : "off"}"></i>`
    ).join("");

    // Разбиваем передачу на слова, чтобы слова не рвались пополам при переносе строк!
    const words = [[]];
    for (const tok of puzzle.tokens) {
      if (tok.isSpace) words.push([]);
      else words[words.length - 1].push(tok);
    }

    const msgHtml = words.filter(w => w.length).map(word => `
      <div class="hk-cp-word">
        ${word.map(t => {
          const st = states[t.idx] || "";
          const isAct = t.idx === activeIdx && st !== "exact";
          const val = userByIdx[t.idx] || "";
          return `
            <button type="button" class="hk-cp-tile ${isAct ? "is-act" : ""} ${st ? `is-${st}` : ""}"
                    data-cp-idx="${t.idx}" data-cp-code="${esc(t.code)}">
              <span class="hk-cp-glyph">${esc(t.code)}</span>
              <span class="hk-cp-char">${val ? esc(val) : "·"}</span>
            </button>
          `;
        }).join("")}
      </div>
    `).join("");

    const codexHtml = puzzle.codex.map(entry => {
      const isHidden = entry.damaged && !revealedDamaged.has(entry.char);
      return `
        <button type="button" class="hk-cp-entry ${isHidden ? "is-dmg" : ""}"
                data-cp-code="${esc(entry.code)}" ${isHidden ? "disabled" : `data-cp-pick="${esc(entry.char)}"`}
                title="${isHidden ? "Символ повреждён в Кодексе — определите по контексту!" : `Вставить букву «${entry.char}»`}">
          <span class="hk-cp-cg">${esc(entry.code)}</span>
          <span class="hk-cp-arr">→</span>
          <b class="hk-cp-cl">${isHidden ? "???" : esc(entry.char)}</b>
        </button>
      `;
    }).join("");

    const filledCount = letterTokens.filter(t => Boolean(userByIdx[t.idx])).length;

    stage.innerHTML = `
      <div class="hk-cipher is-alpha-${esc(puzzle.alphabetKey)}">
        <div class="hk-subbar">
          <span class="hk-cp-badge"><i class="fa-solid fa-language"></i> ${esc(puzzle.alphabetLabel)}</span>
          ${puzzle.hasMorseAudio
            ? `<button type="button" class="hk-btn sm hk-cp-morse ${isPlayingMorse ? "is-playing" : ""}" data-cp-morse><i class="fa-solid fa-volume-high"></i> Морзе</button>`
            : `<span class="hk-counter">БУКВ: <b>${filledCount}</b>/${puzzle.letterCount}</span>`}
          <span class="hk-lives">${lives}</span>
        </div>

        <div class="hk-cp-clue"><i class="fa-solid fa-scroll"></i> ${esc(puzzle.hintText)}</div>

        <div class="hk-cp-msgboard">${msgHtml}</div>

        <div class="hk-cp-codex-wrap">
          <div class="hk-cp-ctitle">
            <span>Кодекс расшифровки (клик по символу вставляет букву · ввод с клавиатуры)</span>
            ${puzzle.damagedCount > 0 ? `<em class="hk-cp-dmgtag">Повреждено: ${puzzle.damagedCount - revealedDamaged.size}</em>` : ""}
          </div>
          <div class="hk-cp-codex">${codexHtml}</div>
        </div>

        <div class="hk-cp-actions">
          <button type="button" class="hk-btn sm" data-cp-clear><i class="fa-solid fa-eraser"></i> Очистить</button>
          <button type="button" class="hk-btn primary" data-cp-submit><i class="fa-solid fa-check"></i> Расшифровать [Enter]</button>
        </div>
        <div class="hk-pkt-msg ${msgTone ? `is-${msgTone}` : ""}">${esc(msg)}</div>
      </div>
    `;

    stage.querySelector("[data-cp-morse]")?.addEventListener("click", playMorse);
    stage.querySelector("[data-cp-submit]")?.addEventListener("click", checkSubmit);
    stage.querySelector("[data-cp-clear]")?.addEventListener("click", () => {
      if (api.isEnded()) return;
      for (const t of letterTokens) {
        if (states[t.idx] !== "exact") { delete userByIdx[t.idx]; delete states[t.idx]; }
      }
      activeIdx = letterTokens.find(t => states[t.idx] !== "exact")?.idx ?? -1;
      hackSfx.shift();
      render();
    });

    stage.querySelectorAll("[data-cp-idx]").forEach(btn => {
      const idx = Number(btn.dataset.cpIdx);
      const code = btn.dataset.cpCode || "";
      btn.addEventListener("mouseenter", () => applyHighlight(code));
      btn.addEventListener("mouseleave", () => applyHighlight(""));
      btn.addEventListener("click", () => {
        if (api.isEnded() || states[idx] === "exact") return;
        activeIdx = idx;
        hackSfx.click();
        render();
      });
    });

    stage.querySelectorAll("[data-cp-pick]").forEach(btn => {
      const ch = btn.dataset.cpPick || "";
      const code = btn.dataset.cpCode || "";
      btn.addEventListener("mouseenter", () => applyHighlight(code));
      btn.addEventListener("mouseleave", () => applyHighlight(""));
      btn.addEventListener("click", () => {
        if (api.isEnded() || activeIdx < 0) return;
        setCharAt(activeIdx, ch);
      });
    });

    stage.querySelectorAll(".hk-cp-entry.is-dmg").forEach(btn => {
      const code = btn.dataset.cpCode || "";
      btn.addEventListener("mouseenter", () => applyHighlight(code));
      btn.addEventListener("mouseleave", () => applyHighlight(""));
    });
  };

  const onKeyDown = (ev) => {
    if (destroyed || api.isEnded()) return;
    if (ev.target && ["INPUT", "TEXTAREA", "SELECT"].includes(ev.target.tagName)) return;
    if (ev.key === "Enter") {
      ev.preventDefault();
      checkSubmit();
      return;
    }
    if (ev.key === "ArrowLeft") {
      ev.preventDefault();
      activeIdx = nextUnlockedIdx(activeIdx, -1);
      render();
      return;
    }
    if (ev.key === "ArrowRight") {
      ev.preventDefault();
      activeIdx = nextUnlockedIdx(activeIdx, 1);
      render();
      return;
    }
    if (ev.key === "Backspace") {
      ev.preventDefault();
      if (activeIdx >= 0 && states[activeIdx] !== "exact") {
        if (userByIdx[activeIdx]) {
          delete userByIdx[activeIdx];
          delete states[activeIdx];
        } else {
          const prev = nextUnlockedIdx(activeIdx, -1);
          activeIdx = prev;
          if (prev >= 0 && states[prev] !== "exact") {
            delete userByIdx[prev];
            delete states[prev];
          }
        }
        hackSfx.click();
        render();
      }
      return;
    }
    if (ev.key.length === 1 && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
      const up = ev.key.toUpperCase().replace(/Ё/g, "Е");
      if (/^[А-ЯA-Z0-9]$/.test(up) && activeIdx >= 0) {
        ev.preventDefault();
        setCharAt(activeIdx, up);
      }
    }
  };
  window.addEventListener("keydown", onKeyDown);

  render();

  return {
    useHint() {
      if (api.isEnded()) return false;
      // Сначала восстанавливаем повреждённый символ Кодекса и подставляем его во все позиции
      const dmg = puzzle.codex.find(e => e.damaged && e.inWord && !revealedDamaged.has(e.char));
      const targetChar = dmg
        ? dmg.char
        : letterTokens.find(t => states[t.idx] !== "exact")?.char;
      if (!targetChar) return false;
      if (dmg) revealedDamaged.add(dmg.char);
      for (const t of letterTokens) {
        if (t.char === targetChar) {
          userByIdx[t.idx] = t.char;
          states[t.idx] = "exact";
        }
      }
      const next = letterTokens.find(t => states[t.idx] !== "exact");
      if (next) activeIdx = next.idx;
      hackSfx.hint();
      msg = dmg
        ? `Подсказка: восстановлен повреждённый символ Кодекса «${dmg.code} → ${dmg.char}»!`
        : `Подсказка: расшифрованы все вхождения буквы «${targetChar}»!`;
      msgTone = "ok";
      const ev = evaluateCipherAnswer(puzzle, userByIdx);
      render();
      if (ev.solved) {
        stopMorse();
        api.finish(true, `Сообщение «${puzzle.targetText}» расшифровано (${puzzle.alphabetLabel})!`);
      }
      return true;
    },
    destroy() {
      destroyed = true;
      stopMorse();
      window.removeEventListener("keydown", onKeyDown);
    }
  };
}
