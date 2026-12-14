// module/apps/hacking/renderers-ritual.mjs
// ═════════════════════════════════════════════════════════════════════════════
//  Интерактивные рендереры механических, CLI и ритуальных мини-игр (4 шт.):
//    1) dials    — «Криптекс-Роторы» (вращающиеся буквенные колёсики + резонанс)
//    2) shell    — «Командная Строка (CLI)» (sudo/decrypt/bypass + help/hint + Tab)
//    3) hardware — «Аппаратный Ритуал» (ключ, тумблеры, SVG-провода, фаза, елей, рубильник)
//    4) litany   — «Молитва Пробуждения» (сборка 1–3 священных литаний из фраз)
// ═════════════════════════════════════════════════════════════════════════════

import { esc } from "../../helpers/html.mjs";
import {
  checkHardwareStepAllowed,
  evaluateDialStop,
  evaluateLitanySubmission,
  evaluateShellInput
} from "../../helpers/hacking-engines-ext.mjs";
import { hackSfx } from "./audio.mjs";

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII"];

// ── 1. КРИПТЕКС-РОТОРЫ (dials) ───────────────────────────────────────────────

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
      syncDynamic();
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

    stage.querySelector("[data-dl-lock]")?.addEventListener("click", attemptLock);
    stage.querySelectorAll("[data-dl-up]").forEach(b => b.addEventListener("click", () => {
      activeIdx = Number(b.dataset.dlUp);
      nudge(activeIdx, -1);
    }));
    stage.querySelectorAll("[data-dl-dn]").forEach(b => b.addEventListener("click", () => {
      activeIdx = Number(b.dataset.dlDn);
      nudge(activeIdx, 1);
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
        activeIdx = idx;
        nudge(idx, ev.deltaY > 0 ? 1 : -1);
      }, { passive: false });
    });

    syncDynamic();
  };

  const syncDynamic = () => {
    if (destroyed) return;
    puzzle.rotors.forEach((r, i) => {
      const prevEl = stage.querySelector(`[data-dl-prev="${i}"]`);
      const curEl = stage.querySelector(`[data-dl-cur="${i}"]`);
      const nextEl = stage.querySelector(`[data-dl-next="${i}"]`);
      const resEl = stage.querySelector(`[data-dl-res="${i}"]`);
      const winEl = stage.querySelector(`[data-dl-win="${i}"]`);
      if (prevEl) prevEl.textContent = getCharAt(r, angles[i], -1);
      if (curEl) curEl.textContent = getCharAt(r, angles[i], 0);
      if (nextEl) nextEl.textContent = getCharAt(r, angles[i], 1);
      const ev = evaluateDialStop(r, angles[i]);
      if (resEl) resEl.style.width = `${Math.round((locked[i] ? 1 : ev.closeness) * 100)}%`;
      if (winEl) winEl.classList.toggle("is-hot", !locked[i] && i === activeIdx && ev.hit);
    });
    const livesEl = stage.querySelector("[data-dl-lives]");
    if (livesEl) {
      livesEl.innerHTML = Array.from({ length: puzzle.maxMistakes }, (_, i) =>
        `<i class="fa-solid fa-heart hk-life ${i < (puzzle.maxMistakes - mistakes) ? "on" : "off"}"></i>`
      ).join("");
    }
    const msgEl = stage.querySelector("[data-dl-msg]");
    if (msgEl) {
      msgEl.textContent = msg;
      msgEl.className = `hk-pkt-msg ${msgTone ? `is-${msgTone}` : ""}`;
    }
  };

  const onKeyDown = (ev) => {
    if (destroyed || api.isEnded()) return;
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

// ── 2. КОМАНДНАЯ СТРОКА CLI (shell) ──────────────────────────────────────────

export function mountShellGame(stage, puzzle, api) {
  let stepIdx = 0;
  let mistakes = 0;
  const history = [];
  let histPos = 0;
  const log = [
    { cls: "sys", text: "COGITATOR NOOSPHERE SHELL v41.8 · СЕАНС ОБХОДА ЗАЩИТЫ" },
    { cls: "sys", text: `Цепочка протокола: ${puzzle.steps.length} шагов. Введите "help" для списка команд или "hint" для подсказки шага.` }
  ];

  const isHybrid = puzzle.mode !== "typing";

  const pushLines = (lines, cls = "out") => {
    for (const l of lines) log.push({ cls, text: String(l) });
    if (log.length > 60) log.splice(0, log.length - 60);
  };

  const render = () => {
    const lives = Array.from({ length: puzzle.maxMistakes }, (_, i) =>
      `<i class="fa-solid fa-heart hk-life ${i < (puzzle.maxMistakes - mistakes) ? "on" : "off"}"></i>`
    ).join("");
    const pips = puzzle.steps.map((_, i) =>
      `<span class="hk-pip ${i < stepIdx ? "done" : (i === stepIdx ? "cur" : "")}"></span>`
    ).join("");

    const logHtml = log.map(l => `<div class="hk-sh-line is-${l.cls}">${esc(l.text)}</div>`).join("");
    const chipsHtml = isHybrid
      ? `<div class="hk-sh-chips">
          <span class="hk-sh-chlabel">Доступные команды:</span>
          ${puzzle.commandChips.map(ch => `<button type="button" class="hk-sh-chip" data-sh-chip="${esc(ch)}">${esc(ch)}</button>`).join("")}
        </div>`
      : "";

    stage.innerHTML = `
      <div class="hk-shell-cli">
        <div class="hk-subbar">
          <div class="hk-pips">${pips}</div>
          <span class="hk-counter">ШАГ <b>${Math.min(stepIdx + 1, puzzle.steps.length)}</b> / ${puzzle.steps.length}</span>
          <div class="hk-sh-quick">
            <button type="button" class="hk-btn sm" data-sh-cmd="help">help</button>
            <button type="button" class="hk-btn sm" data-sh-cmd="hint">hint</button>
            <button type="button" class="hk-btn sm" data-sh-cmd="clear">clear</button>
          </div>
          <span class="hk-lives">${lives}</span>
        </div>

        <div class="hk-sh-term" data-sh-log>${logHtml}</div>

        <form class="hk-sh-form" data-sh-form>
          <span class="hk-sh-prompt">root@cogitator:~#</span>
          <input type="text" class="hk-sh-input" data-sh-inp placeholder="Введите команду (Tab — автодополнение, help, hint)…" autocomplete="off" spellcheck="false"/>
          <button type="submit" class="hk-btn primary sm">Enter</button>
        </form>
        ${chipsHtml}
      </div>
    `;

    const logEl = stage.querySelector("[data-sh-log]");
    if (logEl) logEl.scrollTop = logEl.scrollHeight;
    const inp = stage.querySelector("[data-sh-inp]");
    setTimeout(() => inp?.focus?.(), 15);

    const runCommand = (raw) => {
      if (api.isEnded()) return;
      const text = String(raw || "").trim();
      if (!text) return;
      history.push(text);
      histPos = history.length;
      pushLines([`root@cogitator:~# ${text}`], "cmd");

      const res = evaluateShellInput(puzzle, stepIdx, text);
      if (res.kind === "clear") {
        log.length = 0;
        log.push({ cls: "sys", text: "Экран очищен. Введите help или hint." });
        hackSfx.click();
        render();
        return;
      }
      if (res.kind === "help" || res.kind === "hint") {
        pushLines(res.lines, "info");
        hackSfx.shift();
        render();
        return;
      }
      if (res.kind === "ok") {
        pushLines(res.outputLines, "ok");
        stepIdx = res.nextStep;
        hackSfx.good();
        render();
        if (res.done) {
          api.finish(true, `Все ${puzzle.steps.length} команд CLI выполнены успешно (ошибок: ${mistakes}).`);
        }
        return;
      }
      if (res.kind === "error") {
        mistakes++;
        api.addMistake();
        pushLines(res.lines, "err");
        hackSfx.bad();
        render();
        if (mistakes >= puzzle.maxMistakes) {
          api.finish(false, `Терминал заблокирован за неверные команды (${mistakes}/${puzzle.maxMistakes}).`);
        }
      }
    };

    stage.querySelector("[data-sh-form]")?.addEventListener("submit", (ev) => {
      ev.preventDefault();
      if (inp) runCommand(inp.value);
    });

    inp?.addEventListener("keydown", (ev) => {
      if (ev.key === "ArrowUp") {
        ev.preventDefault();
        if (history.length && histPos > 0) { histPos--; inp.value = history[histPos]; }
      } else if (ev.key === "ArrowDown") {
        ev.preventDefault();
        if (histPos < history.length - 1) { histPos++; inp.value = history[histPos]; }
        else { histPos = history.length; inp.value = ""; }
      } else if (ev.key === "Tab") {
        ev.preventDefault();
        const prefix = inp.value.trim().toLowerCase();
        const curExp = puzzle.steps[stepIdx]?.expected || "";
        const candidates = [curExp, ...puzzle.commandChips, "help", "hint", "clear"];
        const hit = candidates.find(c => c.toLowerCase().startsWith(prefix) && c.toLowerCase() !== prefix);
        if (hit) { inp.value = hit; hackSfx.click(); }
      }
    });

    stage.querySelectorAll("[data-sh-cmd]").forEach(btn => {
      btn.addEventListener("click", () => runCommand(btn.dataset.shCmd));
    });
    stage.querySelectorAll("[data-sh-chip]").forEach(btn => {
      btn.addEventListener("click", () => {
        const val = btn.dataset.shChip || "";
        if (inp) { inp.value = val; inp.focus(); hackSfx.click(); }
      });
    });
  };

  render();

  return {
    useHint() {
      if (api.isEnded()) return false;
      const cur = puzzle.steps[stepIdx];
      if (!cur) return false;
      pushLines([`[ПОДСКАЗКА ДУХА МАШИНЫ] Введите точно: ${cur.expected}`], "info");
      hackSfx.hint();
      render();
      const inp = stage.querySelector("[data-sh-inp]");
      if (inp) { inp.value = cur.expected; inp.focus(); }
      return true;
    },
    destroy() {}
  };
}

// ── 3. АППАРАТНЫЙ РИТУАЛ (hardware) ──────────────────────────────────────────

const KEY_STAGES = ["OFF", "STANDBY", "IGNITE"];

export function mountHardwareGame(stage, puzzle, api) {
  const completed = new Set();
  let keyPos = 0; // 0=OFF, 1=STANDBY, 2=IGNITE
  const switches = Array(puzzle.switchCount).fill(0);
  const wired = new Map(); // wireIdx -> portIdx
  let selectedWire = -1;
  let polarityVal = "—";
  let anointPct = 0;
  let anointRaf = null;
  let leverPulled = false;
  let mistakes = 0;
  let msg = puzzle.strictOrder
    ? "Выполняйте модули строго по порядку Свитка Обряда справа!"
    : "Активируйте все физические модули, затем опустите Главный Рубильник.";
  let msgTone = "";
  let destroyed = false;

  const stopAnoint = () => {
    if (anointRaf) { cancelAnimationFrame(anointRaf); anointRaf = null; }
  };

  const failStep = (reason) => {
    mistakes++;
    api.addMistake();
    hackSfx.bad();
    msg = `${reason} (ошибок: ${mistakes}/${puzzle.maxMistakes})`;
    msgTone = "bad";
    render();
    if (mistakes >= puzzle.maxMistakes) {
      api.finish(false, `Дух Машины разгневан нарушениями ритуала (${mistakes}/${puzzle.maxMistakes}).`);
    }
  };

  const markDone = (stepId, okText) => {
    completed.add(stepId);
    hackSfx.pinLock();
    msg = okText;
    msgTone = "ok";
    render();
  };

  const render = () => {
    if (destroyed) return;
    const lives = Array.from({ length: puzzle.maxMistakes }, (_, i) =>
      `<i class="fa-solid fa-heart hk-life ${i < (puzzle.maxMistakes - mistakes) ? "on" : "off"}"></i>`
    ).join("");

    const nextReq = puzzle.steps.find(s => !completed.has(s.id));
    const checklistHtml = puzzle.steps.map((s, idx) => {
      const done = completed.has(s.id);
      const isCur = nextReq?.id === s.id;
      return `
        <li class="hk-hw-step ${done ? "is-done" : ""} ${isCur ? "is-cur" : ""}">
          <i class="fa-solid ${done ? "fa-circle-check" : (isCur ? "fa-chevron-right" : "fa-circle")}"></i>
          <span><b>${idx + 1}.</b> ${esc(s.title)}</span>
        </li>
      `;
    }).join("");

    // SVG провода для патч-панели
    const rowH = 27;
    const svgH = puzzle.wires.length * rowH;
    const wiresSvg = [...wired.entries()].map(([wIdx, pIdx]) => {
      const w = puzzle.wires[wIdx];
      const y1 = wIdx * rowH + rowH / 2;
      const y2 = pIdx * rowH + rowH / 2;
      return `<path class="hk-hw-cable" d="M 0 ${y1} C 38 ${y1}, 52 ${y2}, 90 ${y2}" stroke="${w?.hex || "#5bf0a8"}"/>`;
    }).join("");

    const keyDeg = keyPos === 0 ? -45 : keyPos === 1 ? 0 : 45;
    const leverReady = puzzle.steps.filter(s => s.id !== "lever").every(s => completed.has(s.id));

    stage.innerHTML = `
      <div class="hk-hardware">
        <div class="hk-subbar">
          <span class="hk-counter">ОБРЯД: <b>${completed.size}</b> / ${puzzle.steps.length} ${puzzle.strictOrder ? "· Строгий порядок" : ""}</span>
          <span class="hk-lives">${lives}</span>
        </div>

        <div class="hk-hw-layout">
          <div class="hk-hw-deck">
            <div class="hk-hw-mod ${completed.has("key") ? "is-done" : ""} ${nextReq?.id === "key" ? "is-cur" : ""}">
              <div class="hk-hw-mtitle">1. Ключ зажигания</div>
              <button type="button" class="hk-hw-keybtn" data-hw-key ${completed.has("key") ? "disabled" : ""}>
                <svg viewBox="0 0 64 64" width="46" height="46">
                  <circle cx="32" cy="32" r="27" class="hk-hw-ring"/>
                  <g transform="rotate(${keyDeg} 32 32)">
                    <rect x="28" y="10" width="8" height="44" rx="3" class="hk-hw-slot"/>
                    <circle cx="32" cy="14" r="3" class="hk-hw-mark"/>
                  </g>
                </svg>
                <span>${KEY_STAGES[keyPos]}</span>
              </button>
            </div>

            <div class="hk-hw-mod ${completed.has("switches") ? "is-done" : ""} ${nextReq?.id === "switches" ? "is-cur" : ""}">
              <div class="hk-hw-mtitle">2. Тумблеры питания</div>
              <div class="hk-hw-swrow">
                ${switches.map((v, i) => `
                  <button type="button" class="hk-hw-sw ${v ? "is-on" : ""}" data-hw-sw="${i}" ${completed.has("switches") ? "disabled" : ""}>
                    <i class="hk-hw-led"></i>
                    <span class="hk-hw-bat"></span>
                    <em>S${i + 1}</em>
                  </button>
                `).join("")}
              </div>
            </div>

            <div class="hk-hw-mod wide ${completed.has("wires") ? "is-done" : ""} ${nextReq?.id === "wires" ? "is-cur" : ""}">
              <div class="hk-hw-mtitle">3. Коммутация проводов</div>
              <div class="hk-hw-patch">
                <div class="hk-hw-pcol">
                  ${puzzle.wires.map(w => {
                    const isDone = wired.has(w.idx);
                    const isSel = selectedWire === w.idx;
                    return `<button type="button" class="hk-hw-plug ${isDone ? "is-ok" : ""} ${isSel ? "is-sel" : ""}" data-hw-wire="${w.idx}" style="--w-col:${w.hex}" ${isDone || completed.has("wires") ? "disabled" : ""}><i></i>${esc(w.label)}</button>`;
                  }).join("")}
                </div>
                <svg class="hk-hw-wsvg" viewBox="0 0 90 ${svgH}" preserveAspectRatio="none">${wiresSvg}</svg>
                <div class="hk-hw-pcol">
                  ${puzzle.portNames.map((pn, pIdx) => {
                    const used = [...wired.values()].includes(pIdx);
                    return `<button type="button" class="hk-hw-port ${used ? "is-ok" : ""}" data-hw-port="${pIdx}" ${used || completed.has("wires") ? "disabled" : ""}>${esc(pn)}</button>`;
                  }).join("")}
                </div>
              </div>
            </div>

            ${puzzle.hasPolarity ? `
            <div class="hk-hw-mod ${completed.has("polarity") ? "is-done" : ""} ${nextReq?.id === "polarity" ? "is-cur" : ""}">
              <div class="hk-hw-mtitle">4. Шунт полярности</div>
              <div class="hk-hw-polrow">
                ${["+", "−", "GND"].map(m => `
                  <button type="button" class="hk-btn sm ${polarityVal === m ? "primary" : ""}" data-hw-pol="${m}" ${completed.has("polarity") ? "disabled" : ""}>${m}</button>
                `).join("")}
              </div>
            </div>` : ""}

            ${puzzle.hasAnoint ? `
            <div class="hk-hw-mod ${completed.has("anoint") ? "is-done" : ""} ${nextReq?.id === "anoint" ? "is-cur" : ""}">
              <div class="hk-hw-mtitle">Помазание елеем</div>
              <button type="button" class="hk-btn sm hk-hw-anoint" data-hw-anoint ${completed.has("anoint") ? "disabled" : ""}>
                <i class="fa-solid fa-fire"></i> ${completed.has("anoint") ? "Освящено" : "Зажать (елей)"}
                <span class="hk-hw-abar"><i data-hw-afill style="width:${Math.round(anointPct)}%"></i></span>
              </button>
            </div>` : ""}

            <div class="hk-hw-mod wide hk-hw-lever-mod ${leverReady ? "is-ready" : ""} ${leverPulled ? "is-done" : ""}">
              <button type="button" class="hk-btn primary hk-hw-lever" data-hw-lever>
                <i class="fa-solid fa-power-off"></i> ГЛАВНЫЙ РУБИЛЬНИК ПРОБУЖДЕНИЯ
              </button>
            </div>
          </div>

          <aside class="hk-hw-scroll">
            <div class="hk-hw-stitle"><i class="fa-solid fa-scroll"></i> Свиток Обряда</div>
            <ol class="hk-hw-steps">${checklistHtml}</ol>
            <div class="hk-pkt-msg ${msgTone ? `is-${msgTone}` : ""}">${esc(msg)}</div>
          </aside>
        </div>
      </div>
    `;

    // 1. Ключ
    stage.querySelector("[data-hw-key]")?.addEventListener("click", () => {
      if (api.isEnded() || completed.has("key")) return;
      const chk = checkHardwareStepAllowed(puzzle, completed, "key");
      if (!chk.ok) { failStep(chk.reason); return; }
      keyPos = Math.min(2, keyPos + 1);
      hackSfx.click();
      if (keyPos >= 2) markDone("key", "Ключ зажигания переведён в IGNITE!");
      else render();
    });

    // 2. Тумблеры
    stage.querySelectorAll("[data-hw-sw]").forEach(btn => {
      btn.addEventListener("click", () => {
        if (api.isEnded() || completed.has("switches")) return;
        const chk = checkHardwareStepAllowed(puzzle, completed, "switches");
        if (!chk.ok) { failStep(chk.reason); return; }
        const i = Number(btn.dataset.hwSw);
        switches[i] = switches[i] ? 0 : 1;
        hackSfx.click();
        if (switches.every((v, idx) => v === puzzle.switchTarget[idx])) {
          markDone("switches", "Бинарная карта тумблеров подтверждена!");
        } else {
          render();
        }
      });
    });

    // 3. Провода
    stage.querySelectorAll("[data-hw-wire]").forEach(btn => {
      btn.addEventListener("click", () => {
        if (api.isEnded() || completed.has("wires")) return;
        const chk = checkHardwareStepAllowed(puzzle, completed, "wires");
        if (!chk.ok) { failStep(chk.reason); return; }
        selectedWire = Number(btn.dataset.hwWire);
        hackSfx.click();
        render();
      });
    });
    stage.querySelectorAll("[data-hw-port]").forEach(btn => {
      btn.addEventListener("click", () => {
        if (api.isEnded() || completed.has("wires")) return;
        const chk = checkHardwareStepAllowed(puzzle, completed, "wires");
        if (!chk.ok) { failStep(chk.reason); return; }
        if (selectedWire < 0) {
          msg = "Сначала выберите цветной провод слева!";
          hackSfx.rattle();
          render();
          return;
        }
        const pIdx = Number(btn.dataset.hwPort);
        const rule = puzzle.wireMapping.find(w => w.wireIdx === selectedWire);
        if (rule && rule.targetPort === pIdx) {
          wired.set(selectedWire, pIdx);
          selectedWire = -1;
          hackSfx.good();
          if (wired.size >= puzzle.wires.length) {
            markDone("wires", "Все провода скоммутированы верно!");
          } else {
            msg = `Провод ${rule.colorLabel} → ${rule.targetPortName} замкнут!`;
            msgTone = "ok";
            render();
          }
        } else {
          selectedWire = -1;
          failStep(`Искра короткого замыкания! Неверный порт для провода ${rule?.colorLabel || ""}.`);
        }
      });
    });

    // 4. Полярность
    stage.querySelectorAll("[data-hw-pol]").forEach(btn => {
      btn.addEventListener("click", () => {
        if (api.isEnded() || completed.has("polarity")) return;
        const chk = checkHardwareStepAllowed(puzzle, completed, "polarity");
        if (!chk.ok) { failStep(chk.reason); return; }
        const val = btn.dataset.hwPol;
        polarityVal = val;
        if (val === puzzle.polarityTarget) {
          markDone("polarity", `Фаза питания [${val}] зафиксирована!`);
        } else {
          failStep(`Неверная полярность [${val}], требуется [${puzzle.polarityTarget}]!`);
        }
      });
    });

    // 5. Помазание елеем (hold)
    const anointBtn = stage.querySelector("[data-hw-anoint]");
    if (anointBtn && !completed.has("anoint")) {
      const startHold = () => {
        if (api.isEnded() || completed.has("anoint")) return;
        const chk = checkHardwareStepAllowed(puzzle, completed, "anoint");
        if (!chk.ok) { failStep(chk.reason); return; }
        stopAnoint();
        let prev = performance.now();
        hackSfx.shift();
        const tick = (now) => {
          if (destroyed || api.isEnded()) return;
          const dt = Math.min(0.1, (now - prev) / 1000);
          prev = now;
          anointPct = Math.min(100, anointPct + 62 * dt);
          const fill = stage.querySelector("[data-hw-afill]");
          if (fill) fill.style.width = `${Math.round(anointPct)}%`;
          if (anointPct >= 100) {
            stopAnoint();
            markDone("anoint", "Помазание елеем завершено — Дух Машины умиротворён!");
            return;
          }
          anointRaf = requestAnimationFrame(tick);
        };
        anointRaf = requestAnimationFrame(tick);
      };
      const cancelHold = () => {
        stopAnoint();
        if (!completed.has("anoint")) {
          anointPct = 0;
          const fill = stage.querySelector("[data-hw-afill]");
          if (fill) fill.style.width = "0%";
        }
      };
      anointBtn.addEventListener("pointerdown", startHold);
      anointBtn.addEventListener("pointerup", cancelHold);
      anointBtn.addEventListener("pointerleave", cancelHold);
    }

    // 6. Главный рубильник
    stage.querySelector("[data-hw-lever]")?.addEventListener("click", () => {
      if (api.isEnded()) return;
      const chk = checkHardwareStepAllowed(puzzle, completed, "lever");
      if (!chk.ok) { failStep(chk.reason); return; }
      leverPulled = true;
      completed.add("lever");
      hackSfx.pinLock();
      render();
      api.finish(true, `Аппаратный ритуал пробуждения выполнен (${puzzle.steps.length} этапов, ошибок: ${mistakes})!`);
    });
  };

  render();

  return {
    useHint() {
      if (api.isEnded()) return false;
      const next = puzzle.steps.find(s => !completed.has(s.id));
      if (!next) return false;
      if (next.id === "key") {
        keyPos = 2;
        markDone("key", "Подсказка: ключ зажигания переведён в IGNITE.");
        return true;
      }
      if (next.id === "switches") {
        puzzle.switchTarget.forEach((v, i) => { switches[i] = v; });
        markDone("switches", "Подсказка: тумблеры выставлены по Свитку Обряда.");
        return true;
      }
      if (next.id === "wires") {
        const missing = puzzle.wireMapping.find(w => !wired.has(w.wireIdx));
        if (missing) {
          wired.set(missing.wireIdx, missing.targetPort);
          if (wired.size >= puzzle.wires.length) markDone("wires", "Подсказка: коммутация проводов завершена!");
          else { msg = `Подсказка: провод ${missing.colorLabel} подключён к ${missing.targetPortName}.`; msgTone = "ok"; hackSfx.hint(); render(); }
          return true;
        }
      }
      if (next.id === "polarity") {
        polarityVal = puzzle.polarityTarget;
        markDone("polarity", `Подсказка: выставлена фаза [${polarityVal}].`);
        return true;
      }
      if (next.id === "anoint") {
        anointPct = 100;
        markDone("anoint", "Подсказка: обряд помазания завершён.");
        return true;
      }
      if (next.id === "lever") {
        msg = "Все модули готовы! Нажмите Главный Рубильник Пробуждения!";
        msgTone = "ok";
        hackSfx.hint();
        render();
        return true;
      }
      return false;
    },
    destroy() {
      destroyed = true;
      stopAnoint();
    }
  };
}

// ── 4. МОЛИТВА ПРОБУЖДЕНИЯ (litany) ──────────────────────────────────────────

export function mountLitanyGame(stage, puzzle, api) {
  let prayerIdx = 0;
  let mistakes = 0;
  let slots = Array(puzzle.prayers[0]?.slotCount || 4).fill(null);
  let lastStates = [];
  const exposedDecoys = new Set();
  const lockedSlots = new Set();
  let msg = "Сложите священную молитву пробуждения из фраз ниже, избегая еретического скрап-кода.";
  let msgTone = "";

  const resetForPrayer = (idx) => {
    prayerIdx = idx;
    const pr = puzzle.prayers[prayerIdx];
    slots = Array(pr?.slotCount || 4).fill(null);
    lastStates = [];
    exposedDecoys.clear();
    lockedSlots.clear();
  };

  const render = () => {
    const pr = puzzle.prayers[prayerIdx];
    if (!pr) return;
    const byId = new Map(pr.bank.map(b => [b.id, b]));
    const usedIds = new Set(slots.filter(Boolean));
    const allFilled = slots.every(Boolean);

    const pips = puzzle.prayers.map((_, i) =>
      `<span class="hk-pip ${i < prayerIdx ? "done" : (i === prayerIdx ? "cur" : "")}"></span>`
    ).join("");
    const lives = Array.from({ length: puzzle.maxMistakes }, (_, i) =>
      `<i class="fa-solid fa-heart hk-life ${i < (puzzle.maxMistakes - mistakes) ? "on" : "off"}"></i>`
    ).join("");

    const slotsHtml = slots.map((id, i) => {
      const item = id ? byId.get(id) : null;
      const st = lastStates[i] || "";
      const isLocked = lockedSlots.has(i);
      return `
        <button type="button" class="hk-lt-slot ${item ? "is-filled" : ""} ${st ? `is-${st}` : ""} ${isLocked ? "is-locked" : ""}" data-lt-slot="${i}" ${isLocked || !item ? "disabled" : ""}>
          <span class="hk-lt-num">${ROMAN[i] || (i + 1)}</span>
          <span class="hk-lt-text">${item ? esc(item.text) : "… выберите фразу …"}</span>
        </button>
      `;
    }).join("");

    const bankHtml = pr.bank.map(b => {
      const used = usedIds.has(b.id);
      const isBad = exposedDecoys.has(b.id);
      return `
        <button type="button" class="hk-lt-pill ${used ? "is-used" : ""} ${isBad ? "is-decoy" : ""}" data-lt-pick="${esc(b.id)}" ${used ? "disabled" : ""}>
          ${isBad ? '<i class="fa-solid fa-skull"></i> ' : ""}${esc(b.text)}
        </button>
      `;
    }).join("");

    stage.innerHTML = `
      <div class="hk-litany">
        <div class="hk-subbar">
          <div class="hk-pips">${pips}</div>
          <span class="hk-counter">МОЛИТВА <b>${prayerIdx + 1}</b> / ${puzzle.prayerCount} · <em>${esc(pr.title)}</em></span>
          <span class="hk-lives">${lives}</span>
        </div>

        <div class="hk-lt-scroll">
          <div class="hk-lt-slots">${slotsHtml}</div>
          <div class="hk-lt-actions">
            <button type="button" class="hk-btn sm" data-lt-clear><i class="fa-solid fa-eraser"></i> Очистить</button>
            <button type="button" class="hk-btn primary" data-lt-submit ${allFilled ? "" : "disabled"}>
              <i class="fa-solid fa-book-bible"></i> Произнести молитву
            </button>
          </div>
        </div>

        <div class="hk-lt-bank-wrap">
          <div class="hk-lt-blabel">Фразы для прочтения (клик — вставить в следующий слот):</div>
          <div class="hk-lt-bank">${bankHtml}</div>
        </div>

        <div class="hk-pkt-msg ${msgTone ? `is-${msgTone}` : ""}">${esc(msg)}</div>
      </div>
    `;

    stage.querySelectorAll("[data-lt-pick]").forEach(btn => {
      btn.addEventListener("click", () => {
        if (api.isEnded()) return;
        const id = btn.dataset.ltPick;
        const emptyIdx = slots.findIndex(v => !v);
        if (emptyIdx < 0) return;
        slots[emptyIdx] = id;
        lastStates = [];
        hackSfx.click();
        render();
      });
    });

    stage.querySelectorAll("[data-lt-slot]").forEach(btn => {
      btn.addEventListener("click", () => {
        if (api.isEnded()) return;
        const i = Number(btn.dataset.ltSlot);
        if (lockedSlots.has(i)) return;
        slots[i] = null;
        lastStates = [];
        hackSfx.click();
        render();
      });
    });

    stage.querySelector("[data-lt-clear]")?.addEventListener("click", () => {
      if (api.isEnded()) return;
      slots = slots.map((v, i) => (lockedSlots.has(i) ? v : null));
      lastStates = [];
      hackSfx.shift();
      render();
    });

    stage.querySelector("[data-lt-submit]")?.addEventListener("click", () => {
      if (api.isEnded() || !slots.every(Boolean)) return;
      const ev = evaluateLitanySubmission(pr, slots);
      if (ev.correct) {
        hackSfx.good();
        if (prayerIdx + 1 >= puzzle.prayerCount) {
          api.finish(true, `Все священные молитвы (${puzzle.prayerCount}) произнесены безошибочно! Дух Машины пробуждён.`);
          return;
        }
        msg = `Молитва «${pr.title}» принята! Переход к следующей литании…`;
        msgTone = "ok";
        resetForPrayer(prayerIdx + 1);
        render();
      } else {
        mistakes++;
        api.addMistake();
        hackSfx.bad();
        lastStates = ev.states;
        ev.states.forEach((st, i) => {
          if (st === "decoy" && slots[i]) exposedDecoys.add(slots[i]);
          if (st === "exact") lockedSlots.add(i);
        });
        msg = `На верном месте: ${ev.exactCount}/${pr.slotCount}${ev.decoyCount ? ` · Ересь/обманок: ${ev.decoyCount}` : ""} · осталось попыток: ${Math.max(0, puzzle.maxMistakes - mistakes)}`;
        msgTone = "bad";
        render();
        if (mistakes >= puzzle.maxMistakes) {
          api.finish(false, `Литания искажена (${mistakes}/${puzzle.maxMistakes} ошибок) — Дух Машины отверг пробуждение.`);
        }
      }
    });
  };

  render();

  return {
    useHint() {
      if (api.isEnded()) return false;
      const pr = puzzle.prayers[prayerIdx];
      if (!pr) return false;
      const idx = pr.expectedIds.findIndex((expId, i) => slots[i] !== expId);
      if (idx < 0) return false;
      const expId = pr.expectedIds[idx];
      // Убираем expId из другого слота, если он там уже стоял
      for (let i = 0; i < slots.length; i++) {
        if (slots[i] === expId) slots[i] = null;
      }
      slots[idx] = expId;
      lockedSlots.add(idx);
      lastStates = slots.map((v, i) => (lockedSlots.has(i) ? "exact" : ""));
      msg = `Подсказка: фраза #${idx + 1} закреплена на своём священном месте!`;
      msgTone = "ok";
      hackSfx.hint();
      render();
      return true;
    },
    destroy() {}
  };
}
