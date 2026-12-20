// module/apps/hacking/games/hardware.mjs
// Рендерер мини-игры «Аппаратный Ритуал» (ключ, тумблеры, SVG-провода, фаза, елей, рубильник + слепой режим).

import { esc } from "../../../helpers/html.mjs";
import { checkHardwareStepAllowed } from "../../../helpers/hacking-engines-ext.mjs";
import { hackSfx } from "../audio.mjs";

const KEY_STAGES = ["OFF", "STANDBY", "IGNITE"];
const VALVE_STOPS = [0, 25, 50, 75, 100];
const BLIND_MOD_TITLES = {
  key: "Ключ зажигания",
  candles: "Ритуальные свечи",
  valve: "Вентиль давления",
  switches: "Банк тумблеров",
  wires: "Патч-коммутация",
  polarity: "Шунты полярности",
  auxLevers: "Рычаги контура",
  anoint: "Кадило / Помазание",
  lever: "Главный рубильник"
};

export function mountHardwareGame(stage, puzzle, api) {
  const isBlind = Boolean(puzzle.isBlind);
  const completed = new Set();
  let keyPos = 0; // 0=OFF, 1=STANDBY, 2=IGNITE
  const candles = Array(puzzle.candleCount || 0).fill(false);
  let valveIdx = 0; // индекс в VALVE_STOPS
  const switches = Array(puzzle.switchCount).fill(0);
  const wired = new Map(); // wireIdx -> portIdx
  let selectedWire = -1;
  let polarityVal = "—";
  let polarityValB = "—";
  let polADone = false;
  let polBDone = !puzzle.dualPolarity;
  const auxLevers = Array((puzzle.auxLeversTarget || []).length).fill(0);
  let anointPct = 0;
  let anointRaf = null;
  let leverPulled = false;
  let mistakes = 0;
  let msg = isBlind
    ? "РЕЖИМ ВСЛЕПУЮ: инструкции утрачены, ошибок не ограничено — ищите отклик каждого механизма на время!"
    : (puzzle.strictOrder
      ? "Выполняйте модули строго по порядку Свитка Обряда справа!"
      : "Активируйте все физические модули, затем опустите Главный Рубильник.");
  let msgTone = "";
  let destroyed = false;

  const stopAnoint = () => {
    if (anointRaf) { cancelAnimationFrame(anointRaf); anointRaf = null; }
  };

  const failStep = (reason) => {
    mistakes++;
    api.addMistake();
    hackSfx.heavyError();
    msg = puzzle.infiniteMistakes
      ? `${reason} (ошибок: ${mistakes} · без лимита)`
      : `${reason} (ошибок: ${mistakes}/${puzzle.maxMistakes})`;
    msgTone = "bad";
    render();
    if (!puzzle.infiniteMistakes && mistakes >= puzzle.maxMistakes) {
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
    const livesHtml = puzzle.infiniteMistakes
      ? `<span class="hk-hw-blindpill" title="Без лимита ошибок — гонка со временем"><i class="fa-solid fa-eye-slash"></i> ВСЛЕПУЮ · ∞ ошибок</span>`
      : `<span class="hk-lives">${Array.from({ length: puzzle.maxMistakes }, (_, i) =>
        `<i class="fa-solid fa-heart hk-life ${i < (puzzle.maxMistakes - mistakes) ? "on" : "off"}"></i>`
      ).join("")}</span>`;

    const nextReq = isBlind ? null : puzzle.steps.find(s => !completed.has(s.id));
    const checklistHtml = puzzle.steps.map((s, idx) => {
      const done = completed.has(s.id);
      const isCur = nextReq?.id === s.id;
      const label = isBlind
        ? (done ? `${BLIND_MOD_TITLES[s.id] || s.id} — Готов` : `${BLIND_MOD_TITLES[s.id] || s.id} — ▓▓▓`)
        : s.title;
      return `
        <li class="hk-hw-step ${done ? "is-done" : ""} ${isCur ? "is-cur" : ""} ${isBlind && !done ? "is-redacted" : ""}">
          <i class="fa-solid ${done ? "fa-circle-check" : (isCur ? "fa-chevron-right" : "fa-circle")}"></i>
          <span><b>${idx + 1}.</b> ${esc(label)}</span>
        </li>
      `;
    }).join("");

    // SVG провода для патч-панели (до 6 кабелей)
    const rowH = puzzle.wires.length > 4 ? 23 : 26;
    const svgH = puzzle.wires.length * rowH;
    const wiresSvg = [...wired.entries()].map(([wIdx, pIdx]) => {
      const w = puzzle.wires[wIdx];
      const y1 = wIdx * rowH + rowH / 2;
      const y2 = pIdx * rowH + rowH / 2;
      return `<path class="hk-hw-cable" d="M 0 ${y1} C 34 ${y1}, 56 ${y2}, 90 ${y2}" stroke="${w?.hex || "#5bf0a8"}"/>`;
    }).join("");

    const keyDeg = keyPos === 0 ? -45 : keyPos === 1 ? 0 : 45;
    const valveVal = VALVE_STOPS[valveIdx] ?? 0;
    const valveDeg = Math.round((valveVal / 100) * 270) - 135;
    const valveDiff = Math.abs(valveVal - (puzzle.valveTarget || 50));
    const valveHintCls = completed.has("valve") ? "is-exact" : (valveDiff <= 25 ? "is-near" : "");
    const swMatchCnt = switches.reduce((acc, v, i) => acc + (v === puzzle.switchTarget[i] ? 1 : 0), 0);
    const auxMatchCnt = auxLevers.reduce((acc, v, i) => acc + (v === (puzzle.auxLeversTarget?.[i] ?? 0) ? 1 : 0), 0);
    const leverReady = puzzle.steps.filter(s => s.id !== "lever").every(s => completed.has(s.id));

    const auxLeversHtml = puzzle.hasAuxLevers
      ? `<div class="hk-hw-mod ${completed.has("auxLevers") ? "is-done" : ""} ${nextReq?.id === "auxLevers" ? "is-cur" : ""}">
          <div class="hk-hw-mtitle">Рычаги контура ${isBlind ? `<span class="hk-hw-res ${auxMatchCnt === auxLevers.length ? "is-exact" : ""}">${auxMatchCnt}/${auxLevers.length}</span>` : ""}</div>
          <div class="hk-hw-auxrow">
            ${(puzzle.auxLeverNames || []).map((lbl, i) => `
              <button type="button" class="hk-hw-aux ${auxLevers[i] ? "is-up" : ""}" data-hw-aux="${i}" ${completed.has("auxLevers") ? "disabled" : ""}>
                <span class="hk-hw-auxtrack"><i class="hk-hw-auxknob"></i></span>
                <em>${esc(lbl)}</em>
              </button>
            `).join("")}
          </div>
        </div>`
      : "";

    stage.innerHTML = `
      <div class="hk-hardware ${isBlind ? "is-blind" : ""}">
        <div class="hk-subbar">
          <span class="hk-counter">ОБРЯД: <b>${completed.size}</b> / ${puzzle.steps.length} ${puzzle.strictOrder ? "· Строгий порядок" : (isBlind ? "· Свободный поиск" : "")}</span>
          ${livesHtml}
        </div>

        <div class="hk-hw-layout">
          <div class="hk-hw-deck">
            <div class="hk-hw-mod ${completed.has("key") ? "is-done" : ""} ${nextReq?.id === "key" ? "is-cur" : ""}">
              <div class="hk-hw-mtitle">Ключ зажигания</div>
              <button type="button" class="hk-hw-keybtn" data-hw-key ${completed.has("key") ? "disabled" : ""}>
                <svg viewBox="0 0 64 64" width="42" height="42">
                  <circle cx="32" cy="32" r="27" class="hk-hw-ring"/>
                  <g transform="rotate(${keyDeg} 32 32)">
                    <rect x="28" y="10" width="8" height="44" rx="3" class="hk-hw-slot"/>
                    <circle cx="32" cy="14" r="3" class="hk-hw-mark"/>
                  </g>
                </svg>
                <span>${KEY_STAGES[keyPos]}</span>
              </button>
            </div>

            ${puzzle.hasCandles ? `
            <div class="hk-hw-mod ${completed.has("candles") ? "is-done" : ""} ${nextReq?.id === "candles" ? "is-cur" : ""}">
              <div class="hk-hw-mtitle">Свечи молитвы (${candles.filter(Boolean).length}/${candles.length})</div>
              <div class="hk-hw-candles">
                ${candles.map((lit, i) => `
                  <button type="button" class="hk-hw-candle ${lit ? "is-lit" : ""}" data-hw-candle="${i}" ${completed.has("candles") ? "disabled" : ""} title="Свеча #${i + 1}">
                    <span class="hk-hw-flame"></span>
                    <span class="hk-hw-wax"></span>
                    <em>${i + 1}</em>
                  </button>
                `).join("")}
              </div>
            </div>` : ""}

            ${puzzle.hasValve ? `
            <div class="hk-hw-mod ${completed.has("valve") ? "is-done" : ""} ${nextReq?.id === "valve" ? "is-cur" : ""}">
              <div class="hk-hw-mtitle">Вентиль давления ${isBlind ? `<span class="hk-hw-res ${valveHintCls}">${completed.has("valve") ? "НОРМА" : (valveDiff <= 25 ? "БЛИЗКО" : "НИЗК.")}</span>` : ""}</div>
              <button type="button" class="hk-hw-valvebtn ${valveHintCls}" data-hw-valve ${completed.has("valve") ? "disabled" : ""}>
                <svg viewBox="0 0 64 64" width="42" height="42">
                  <circle cx="32" cy="32" r="26" class="hk-hw-vring"/>
                  <g transform="rotate(${valveDeg} 32 32)">
                    <line x1="32" y1="8" x2="32" y2="56" class="hk-hw-vspoke"/>
                    <line x1="8" y1="32" x2="56" y2="32" class="hk-hw-vspoke"/>
                    <circle cx="32" cy="11" r="3.5" class="hk-hw-mark"/>
                  </g>
                  <circle cx="32" cy="32" r="7" class="hk-hw-vhub"/>
                </svg>
                <span><b>${valveVal}%</b><small>Клик +25%</small></span>
              </button>
            </div>` : ""}

            <div class="hk-hw-mod ${puzzle.switchCount >= 6 ? "wide" : ""} ${completed.has("switches") ? "is-done" : ""} ${nextReq?.id === "switches" ? "is-cur" : ""}">
              <div class="hk-hw-mtitle">Тумблеры (${puzzle.switchCount}) ${isBlind ? `<span class="hk-hw-res ${swMatchCnt === puzzle.switchCount ? "is-exact" : ""}">Резонанс: ${swMatchCnt}/${puzzle.switchCount}</span>` : ""}</div>
              <div class="hk-hw-swrow ${puzzle.switchCount >= 7 ? "is-dense" : ""}">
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
              <div class="hk-hw-mtitle">Коммутация проводов (${wired.size}/${puzzle.wires.length})</div>
              <div class="hk-hw-patch ${puzzle.wires.length > 4 ? "is-dense" : ""}">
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
              <div class="hk-hw-mtitle">${puzzle.dualPolarity ? "Шунты полярности (A / B)" : "Шунт полярности"}</div>
              <div class="hk-hw-polstack">
                <div class="hk-hw-polrow ${polADone ? "is-ok" : ""}">
                  ${puzzle.dualPolarity ? '<em class="hk-hw-plbl">A</em>' : ""}
                  ${["+", "−", "GND"].map(m => `
                    <button type="button" class="hk-btn sm ${polarityVal === m ? "primary" : ""}" data-hw-pol="A" data-hw-polv="${m}" ${polADone || completed.has("polarity") ? "disabled" : ""}>${m}</button>
                  `).join("")}
                </div>
                ${puzzle.dualPolarity ? `
                <div class="hk-hw-polrow ${polBDone ? "is-ok" : ""}">
                  <em class="hk-hw-plbl">B</em>
                  ${["+", "−", "GND"].map(m => `
                    <button type="button" class="hk-btn sm ${polarityValB === m ? "primary" : ""}" data-hw-pol="B" data-hw-polv="${m}" ${polBDone || completed.has("polarity") ? "disabled" : ""}>${m}</button>
                  `).join("")}
                </div>` : ""}
              </div>
            </div>` : ""}

            ${auxLeversHtml}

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
            <div class="hk-hw-stitle"><i class="fa-solid ${isBlind ? "fa-eye-slash" : "fa-scroll"}"></i> ${isBlind ? "Диагностика (Вслепую)" : "Свиток Обряда"}</div>
            ${isBlind ? `<div class="hk-hw-redacted">▓ СВИТОК ПОВРЕЖДЁН · ОРИЕНТИРУЙТЕСЬ ПО ИНДИКАТОРАМ РЕЗОНАНСА И ЗВУКУ ▓</div>` : ""}
            <ol class="hk-hw-steps">${checklistHtml}</ol>
            <div class="hk-pkt-msg ${msgTone ? `is-${msgTone}` : ""}">${esc(msg)}</div>
          </aside>
        </div>
      </div>
    `;

    // 1. Ключ зажигания (тяжёлый поворот замка)
    stage.querySelector("[data-hw-key]")?.addEventListener("click", () => {
      if (api.isEnded() || completed.has("key")) return;
      const chk = checkHardwareStepAllowed(puzzle, completed, "key");
      if (!chk.ok) { failStep(chk.reason); return; }
      keyPos = Math.min(2, keyPos + 1);
      hackSfx.heavyKey();
      if (keyPos >= 2) markDone("key", "Ключ зажигания переведён в IGNITE!");
      else render();
    });

    // 2. Ритуальные свечи молитвы
    stage.querySelectorAll("[data-hw-candle]").forEach(btn => {
      btn.addEventListener("click", () => {
        if (api.isEnded() || completed.has("candles")) return;
        const chk = checkHardwareStepAllowed(puzzle, completed, "candles");
        if (!chk.ok) { failStep(chk.reason); return; }
        const idx = Number(btn.dataset.hwCandle);
        if (candles[idx]) return;
        candles[idx] = true;
        hackSfx.heavyCandle();
        if (candles.every(Boolean)) markDone("candles", "Все ритуальные свечи зажжены — дух когитатора пробуждается!");
        else { msg = `Зажжена свеча #${idx + 1} (${candles.filter(Boolean).length}/${candles.length})`; msgTone = ""; render(); }
      });
    });

    // 3. Вентиль давления охлаждения
    stage.querySelector("[data-hw-valve]")?.addEventListener("click", () => {
      if (api.isEnded() || completed.has("valve")) return;
      const chk = checkHardwareStepAllowed(puzzle, completed, "valve");
      if (!chk.ok) { failStep(chk.reason); return; }
      valveIdx = (valveIdx + 1) % VALVE_STOPS.length;
      const cur = VALVE_STOPS[valveIdx];
      hackSfx.heavyValve();
      if (cur === puzzle.valveTarget) {
        markDone("valve", `Давление охлаждения стабилизировано на ${cur}%!`);
      } else {
        msg = isBlind
          ? `Вентиль: ${cur}% (${Math.abs(cur - puzzle.valveTarget) <= 25 ? "близко к норме!" : "давление не совпадает"})`
          : `Вентиль повёрнут до ${cur}% (цель: ${puzzle.valveTarget}%)`;
        msgTone = "";
        render();
      }
    });

    // 4. Тумблеры питания (тяжёлый промышленный щелчок!)
    stage.querySelectorAll("[data-hw-sw]").forEach(btn => {
      btn.addEventListener("click", () => {
        if (api.isEnded() || completed.has("switches")) return;
        const chk = checkHardwareStepAllowed(puzzle, completed, "switches");
        if (!chk.ok) { failStep(chk.reason); return; }
        const i = Number(btn.dataset.hwSw);
        switches[i] = switches[i] ? 0 : 1;
        hackSfx.heavySwitch(Boolean(switches[i]));
        if (switches.every((v, idx) => v === puzzle.switchTarget[idx])) {
          markDone("switches", "Бинарная карта тумблеров подтверждена!");
        } else {
          if (isBlind) {
            const cnt = switches.reduce((a, v, idx) => a + (v === puzzle.switchTarget[idx] ? 1 : 0), 0);
            msg = `Тумблер S${i + 1} → ${switches[i] ? "ВКЛ" : "ВЫКЛ"} · Резонанс: ${cnt}/${puzzle.switchCount}`;
            msgTone = "";
          }
          render();
        }
      });
    });

    // 5. Патч-провода (тяжёлый штекер)
    stage.querySelectorAll("[data-hw-wire]").forEach(btn => {
      btn.addEventListener("click", () => {
        if (api.isEnded() || completed.has("wires")) return;
        const chk = checkHardwareStepAllowed(puzzle, completed, "wires");
        if (!chk.ok) { failStep(chk.reason); return; }
        selectedWire = Number(btn.dataset.hwWire);
        hackSfx.heavyPlug();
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
          hackSfx.heavyPlug();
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

    // 6. Полярность (одинарная или двойная A/B)
    stage.querySelectorAll("[data-hw-pol]").forEach(btn => {
      btn.addEventListener("click", () => {
        if (api.isEnded() || completed.has("polarity")) return;
        const chk = checkHardwareStepAllowed(puzzle, completed, "polarity");
        if (!chk.ok) { failStep(chk.reason); return; }
        const ch = btn.dataset.hwPol;
        const val = btn.dataset.hwPolv;
        if (ch === "A") {
          polarityVal = val;
          if (val === puzzle.polarityTarget) {
            polADone = true;
            hackSfx.heavySwitch(true);
            if (polBDone) markDone("polarity", puzzle.dualPolarity ? `Обе фазы A:[${polarityVal}] и B:[${polarityValB}] зафиксированы!` : `Фаза питания [${val}] зафиксирована!`);
            else { msg = `Шунт A:[${val}] замкнут! Выставите шунт B.`; msgTone = "ok"; render(); }
          } else {
            failStep(isBlind ? `Шунт A:[${val}] искрит — пробуйте другую фазу!` : `Неверная полярность A:[${val}], требуется [${puzzle.polarityTarget}]!`);
          }
        } else {
          polarityValB = val;
          if (val === puzzle.polarityTargetB) {
            polBDone = true;
            hackSfx.heavySwitch(true);
            if (polADone) markDone("polarity", `Обе фазы A:[${polarityVal}] и B:[${polarityValB}] зафиксированы!`);
            else { msg = `Шунт B:[${val}] замкнут! Выставите шунт A.`; msgTone = "ok"; render(); }
          } else {
            failStep(isBlind ? `Шунт B:[${val}] искрит — пробуйте другую фазу!` : `Неверная полярность B:[${val}], требуется [${puzzle.polarityTargetB}]!`);
          }
        }
      });
    });

    // 7. Вспомогательные рычаги контура (Ур. 7+)
    stage.querySelectorAll("[data-hw-aux]").forEach(btn => {
      btn.addEventListener("click", () => {
        if (api.isEnded() || completed.has("auxLevers")) return;
        const chk = checkHardwareStepAllowed(puzzle, completed, "auxLevers");
        if (!chk.ok) { failStep(chk.reason); return; }
        const i = Number(btn.dataset.hwAux);
        auxLevers[i] = auxLevers[i] ? 0 : 1;
        hackSfx.heavyLever();
        if (auxLevers.every((v, idx) => v === puzzle.auxLeversTarget[idx])) {
          markDone("auxLevers", "Рычаги вспомогательного контура зафиксированы!");
        } else {
          if (isBlind) {
            const cnt = auxLevers.reduce((a, v, idx) => a + (v === puzzle.auxLeversTarget[idx] ? 1 : 0), 0);
            msg = `Рычаг «${puzzle.auxLeverNames[i]}» → ${auxLevers[i] ? "ВВЕРХ" : "ВНИЗ"} · Совпадений: ${cnt}/${auxLevers.length}`;
            msgTone = "";
          }
          render();
        }
      });
    });

    // 8. Помазание елеем (hold)
    const anointBtn = stage.querySelector("[data-hw-anoint]");
    if (anointBtn && !completed.has("anoint")) {
      const startHold = () => {
        if (api.isEnded() || completed.has("anoint")) return;
        const chk = checkHardwareStepAllowed(puzzle, completed, "anoint");
        if (!chk.ok) { failStep(chk.reason); return; }
        stopAnoint();
        let prev = performance.now();
        hackSfx.heavyCandle();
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

    // 9. Главный рубильник пробуждения (тяжёлый удар рубильника!)
    stage.querySelector("[data-hw-lever]")?.addEventListener("click", () => {
      if (api.isEnded()) return;
      const chk = checkHardwareStepAllowed(puzzle, completed, "lever");
      if (!chk.ok) { failStep(chk.reason); return; }
      leverPulled = true;
      completed.add("lever");
      hackSfx.heavyLever();
      render();
      api.finish(true, `Аппаратный ритуал пробуждения выполнен${isBlind ? " ВСЛЕПУЮ" : ""} (${puzzle.steps.length} этапов, ошибок: ${mistakes})!`);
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
        hackSfx.heavyKey();
        markDone("key", "Подсказка: ключ зажигания переведён в IGNITE.");
        return true;
      }
      if (next.id === "candles") {
        candles.fill(true);
        hackSfx.heavyCandle();
        markDone("candles", "Подсказка: все ритуальные свечи зажжены.");
        return true;
      }
      if (next.id === "valve") {
        const ti = VALVE_STOPS.indexOf(puzzle.valveTarget);
        valveIdx = ti >= 0 ? ti : 2;
        hackSfx.heavyValve();
        markDone("valve", `Подсказка: вентиль выставлен на ${puzzle.valveTarget}%.`);
        return true;
      }
      if (next.id === "switches") {
        puzzle.switchTarget.forEach((v, i) => { switches[i] = v; });
        hackSfx.heavySwitch(true);
        markDone("switches", "Подсказка: тумблеры выставлены по Свитку Обряда.");
        return true;
      }
      if (next.id === "wires") {
        const missing = puzzle.wireMapping.find(w => !wired.has(w.wireIdx));
        if (missing) {
          wired.set(missing.wireIdx, missing.targetPort);
          hackSfx.heavyPlug();
          if (wired.size >= puzzle.wires.length) markDone("wires", "Подсказка: коммутация проводов завершена!");
          else { msg = `Подсказка: провод ${missing.colorLabel} подключён к ${missing.targetPortName}.`; msgTone = "ok"; render(); }
          return true;
        }
      }
      if (next.id === "polarity") {
        polarityVal = puzzle.polarityTarget;
        polADone = true;
        if (puzzle.dualPolarity) {
          polarityValB = puzzle.polarityTargetB;
          polBDone = true;
        }
        hackSfx.heavySwitch(true);
        markDone("polarity", puzzle.dualPolarity ? `Подсказка: фазы A:[${polarityVal}] и B:[${polarityValB}].` : `Подсказка: выставлена фаза [${polarityVal}].`);
        return true;
      }
      if (next.id === "auxLevers") {
        puzzle.auxLeversTarget.forEach((v, i) => { auxLevers[i] = v; });
        hackSfx.heavyLever();
        markDone("auxLevers", "Подсказка: рычаги контура выставлены.");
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
