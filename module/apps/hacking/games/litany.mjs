// module/apps/hacking/games/litany.mjs
// Рендерер мини-игры «Молитва Пробуждения» (сборка 1–3 священных литаний из фраз).

import { esc } from "../../../helpers/html.mjs";
import { evaluateLitanySubmission } from "../../../helpers/hacking-engines-ext.mjs";
import { hackSfx } from "../audio.mjs";

const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII"];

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
