// module/apps/cogitator/effects.mjs
// Заставка загрузки (с трекингом и отменой всех setTimeout/rAF) и эффект печатной машинки.

import { secLabel } from "./model.mjs";

export function bootLines(d) {
  const hex = () => Math.floor(Math.random() * 0xffff).toString(16).toUpperCase().padStart(4, "0");
  const sec = secLabel(d?.security);
  return [
    `+++ ИНИЦИАЛИЗАЦИЯ УЗЛА ${hex()}:${hex()} +++`,
    "ПРОВЕРКА ЛИТАНИИ ЦЕЛОСТНОСТИ ........ ПРИНЯТА",
    `ДУХ МАШИНЫ ........................... ${d?.corrupted || d?.preset === "heretic" ? "ОСКВЕРНЁН" : d?.damaged ? "НЕСТАБИЛЕН" : "ПРОБУЖДЁН"}`,
    `ПРОТОКОЛ ЗАЩИТЫ ...................... ${sec.toUpperCase()}`,
    `ДОСТУП ОПЕРАТОРА ..................... ${game.user.isGM ? "ВЕРМИЛЛИОН" : "ОГРАНИЧЕН"}`,
    "+++ ХВАЛА ОМНИССИИ. ВЫВОД ДАННЫХ +++"
  ];
}

/**
 * Заставка загрузки с полным отслеживанием таймеров и rAF.
 * Возвращает функцию отмены `cancel()`, которую консоль вызывает при закрытии или перерисовке.
 */
export function runBoot(screen, done) {
  const boot = screen?.querySelector?.(".cog-boot");
  if (!boot) { done?.(); return () => {}; }
  const lines = [...boot.querySelectorAll(".bl")];
  const full = lines.map(l => l.dataset.t || "");
  const bar = boot.querySelector(".bb > i"), pct = boot.querySelector(".bp");
  lines.forEach(l => { l.textContent = ""; });
  const total = full.reduce((s, t) => s + t.length, 0) || 1;
  const CPS = 230;
  let ended = false, cancelled = false, typed = 0, rafId = null;
  const timers = new Set();

  const sched = (fn, ms) => {
    const id = setTimeout(() => {
      timers.delete(id);
      if (!cancelled) fn();
    }, ms);
    timers.add(id);
    return id;
  };
  const clearAllTimers = () => {
    if (rafId !== null) { cancelAnimationFrame(rafId); rafId = null; }
    for (const id of timers) clearTimeout(id);
    timers.clear();
  };

  const end = () => {
    if (ended || cancelled) return;
    ended = true;
    screen.removeEventListener("pointerdown", end);
    clearAllTimers();
    if (!boot.isConnected) return;
    lines.forEach((l, i) => { l.textContent = full[i]; l.classList.add("on"); l.classList.remove("cur"); });
    if (bar) bar.style.transform = "scaleX(1)";
    if (pct) pct.textContent = "100%";
    boot.classList.add("done");
    sched(() => { if (boot.isConnected) boot.classList.add("off"); }, 180);
    sched(() => {
      if (boot.isConnected) boot.remove();
      if (!cancelled && screen.isConnected) done?.();
    }, 520);
  };

  const cancel = () => {
    cancelled = true;
    ended = true;
    screen.removeEventListener("pointerdown", end);
    clearAllTimers();
  };

  screen.addEventListener("pointerdown", end, { once: true });
  const t0 = performance.now();
  const step = () => {
    rafId = null;
    if (ended || cancelled || !boot.isConnected) return;
    const target = Math.min(total, Math.floor((performance.now() - t0) / 1000 * CPS));
    if (target > typed) {
      let left = target;
      for (let i = 0; i < lines.length; i++) {
        const n = Math.min(left, full[i].length);
        if (lines[i].textContent.length !== n) lines[i].textContent = full[i].slice(0, n);
        lines[i].classList.toggle("on", n > 0);
        lines[i].classList.toggle("cur", n > 0 && n < full[i].length);
        left -= n;
        if (left <= 0) break;
      }
      typed = target;
      const ratio = total > 0 ? typed / total : 1;
      if (bar) bar.style.transform = `scaleX(${ratio.toFixed(3)})`;
      if (pct) pct.textContent = Math.round(ratio * 100) + "%";
    }
    if (typed >= total) { sched(end, 260); return; }
    rafId = requestAnimationFrame(step);
  };
  rafId = requestAnimationFrame(step);
  sched(end, total / CPS * 1000 + 2500);
  return cancel;
}

/**
 * Печатная машинка поверх готового HTML: текст всех узлов скрывается и
 * проявляется посимвольно (вложенные ссылки/скрапкод сохраняются).
 */
export function typeOut(root) {
  if (!root || root.dataset.typing) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes = []; let total = 0;
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (n.parentElement?.closest(".cog-scrapcode")) continue;
    nodes.push([n, n.nodeValue]); total += n.nodeValue.length; n.nodeValue = "";
  }
  if (!total) return;
  const finish = () => {
    for (const [n, full] of nodes) n.nodeValue = full;
    delete root.dataset.typing; root.classList.remove("typing");
    root.removeEventListener("pointerdown", finish);
    root.removeEventListener("wheel", finish);
  };
  if (total > 1800) return finish();
  root.dataset.typing = "1";
  root.classList.add("typing");
  root.addEventListener("pointerdown", finish, { once: true });
  root.addEventListener("wheel", finish, { once: true, passive: true });
  const perFrame = Math.max(8, Math.ceil(total / 70));
  let i = 0, pos = 0, frames = 0;
  const step = () => {
    if (!root.isConnected || !root.dataset.typing) return;
    if (++frames > 240) return finish();
    let budget = perFrame;
    while (budget > 0 && i < nodes.length) {
      const [n, full] = nodes[i];
      const take = Math.min(budget, full.length - pos);
      pos += Math.max(0, take); budget -= Math.max(1, take);
      n.nodeValue = full.slice(0, pos);
      if (pos >= full.length) { i++; pos = 0; }
    }
    if (i < nodes.length) requestAnimationFrame(step);
    else finish();
  };
  requestAnimationFrame(step);
}
