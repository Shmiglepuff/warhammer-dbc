// module/apps/hacking/games/shell.mjs
// Рендерер мини-игры «Командная Строка (CLI)» (sudo/decrypt/bypass + help/hint + Tab).

import { esc } from "../../../helpers/html.mjs";
import { evaluateShellInput } from "../../../helpers/hacking-engines-ext.mjs";
import { hackSfx } from "../audio.mjs";

const PHASE_META = {
  recon: { label: "РАЗВЕДКА", cls: "is-recon" },
  breach: { label: "ПРОРЫВ", cls: "is-breach" },
  stealth: { label: "⚠ СОКРЫТИЕ СЛЕДОВ", cls: "is-stealth" }
};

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
    const pips = puzzle.steps.map((s, i) =>
      `<span class="hk-pip ${i < stepIdx ? "done" : (i === stepIdx ? "cur" : "")} ${s.phase === "stealth" ? "is-stealth" : ""}"></span>`
    ).join("");
    const curStep = puzzle.steps[stepIdx] || puzzle.steps[puzzle.steps.length - 1];
    const phaseInfo = PHASE_META[curStep?.phase || "breach"] || PHASE_META.breach;

    const logHtml = log.map(l => `<div class="hk-sh-line is-${l.cls}">${esc(l.text)}</div>`).join("");
    const chipsHtml = isHybrid
      ? `<div class="hk-sh-chips">
          <span class="hk-sh-chlabel">${puzzle.maskChips ? "Шаблоны команд (подставьте значения из вывода):" : "Доступные команды:"}</span>
          ${puzzle.commandChips.map(ch => `<button type="button" class="hk-sh-chip ${ch.includes("<") ? "is-tpl" : ""}" data-sh-chip="${esc(ch)}">${esc(ch)}</button>`).join("")}
        </div>`
      : "";

    stage.innerHTML = `
      <div class="hk-shell-cli">
        <div class="hk-subbar">
          <div class="hk-pips">${pips}</div>
          <span class="hk-counter">ШАГ <b>${Math.min(stepIdx + 1, puzzle.steps.length)}</b>/${puzzle.steps.length}</span>
          <span class="hk-sh-phase ${phaseInfo.cls}">${phaseInfo.label}</span>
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
        if (inp) {
          inp.value = val;
          inp.focus();
          const phStart = val.indexOf("<");
          const phEnd = val.indexOf(">");
          if (phStart >= 0 && phEnd > phStart) {
            inp.setSelectionRange(phStart, phEnd + 1);
          }
          hackSfx.click();
        }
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
