/**
 * Компактор чат-карточек (.wh-roll-result).
 *
 * Карточки собираются десятками построителей (атака, навык, психосила, …) и
 * разрастались до 800+ px. Вместо правки каждого построителя карточка
 * перекладывается при рендере сообщения — так сжимаются и СТАРЫЕ сообщения:
 *   • шапка: название + теги (прицел, режим, приём, магазин);
 *   • строка результата: «бросок / порог», исход, место попадания;
 *   • урон: кнопка «применить» встроена в строку попадания;
 *   • длинные тексты (криты, памятки) — 2 строки, раскрываются кликом;
 *   • справочное (расчёт порога, свойства, качество, патроны) — в «Подробности»;
 *   • все кнопки (защита, эффекты, кубы) — одним рядом внизу.
 * Узлы ПЕРЕМЕЩАЮТСЯ, а не копируются: data-атрибуты и обработчики кнопок живы.
 */

import { esc } from "./html.mjs";
import { enhanceChatMessage } from "./chat-enhance.mjs";

const D100_LABEL = /^(?:Бросок(?: d100)?|Новый бросок|Психотест|Результат|1d100)\s*[:=]?\s*$/i;

const el = (tag, cls, html) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html !== undefined) e.innerHTML = html;
  return e;
};
const kids = (card, sel) => [...card.querySelectorAll(`:scope > ${sel}`)];
const txt = n => (n?.textContent ?? "").replace(/\s+/g, " ").trim();
const hasControl = n => !!n.querySelector?.("button, input, select, a[data-action]");

/** Текст длиннее двух строк — обрезается, раскрывается кликом. */
function clamp(node) {
  if (!node || node.classList.contains("cc-clamp") || hasControl(node)) return;
  if (txt(node).length < 90) return;
  node.classList.add("cc-clamp");
  node.dataset.tooltip = "Нажмите, чтобы раскрыть";
  node.addEventListener("click", ev => {
    if (ev.target.closest("button, a")) return;
    node.classList.toggle("is-open");
  });
}

export function compactChatCards(root, message) {
  if (!root?.querySelectorAll) return;
  // Скрытый от нас бросок: вместо стопки «??? / ?» — одна строка.
  if (message && !message.isContentVisible) {
    const content = root.querySelector(".message-content");
    const dice = content?.querySelectorAll(".dice-roll") ?? [];
    if (dice.length && !content.querySelector(".wh-roll-result")) {
      content.replaceChildren(el("div", "cc-hidden",
        `<i class="fa-solid fa-eye-slash"></i>Скрытый бросок${dice.length > 1 ? ` ×${dice.length}` : ""}`));
    }
  }
  for (const card of root.querySelectorAll(".wh-roll-result")) {
    if (card.dataset.cc) continue;
    try { compactCard(card); } catch (e) { console.warn("warhammer-dbc | chat-compact:", e); }
  }
  try { enhanceChatMessage(root, message); } catch (e) { console.warn("warhammer-dbc | chat-enhance:", e); }
}

function compactCard(card) {
  card.dataset.cc = "1";
  card.classList.add("cc");

  const head = kids(card, ".roll-header")[0];
  const tags = [];
  const more = [];          // [{node, kind}]
  const addMore = (node, kind) => { if (node) more.push({ node, kind }); };
  const tag = (html, cls = "", title = "") => tags.push(
    `<span class="cc-tag ${esc(cls)}"${title ? ` data-tooltip="${esc(title)}"` : ""}>${html}</span>`
  );

  // ── Теги шапки ───────────────────────────────────────────────────────────
  for (const n of kids(card, ".roll-aiming-note")) {
    const noteTxt = txt(n);
    const m = noteTxt.match(/^(Полу|Полное)[^(]*\(([^)]+)\)/i);
    const label = m ? `${/полу/i.test(m[1]) ? "Полу" : "Полн."} ${m[2]}` : noteTxt;
    tag(`<i class="fa-solid fa-crosshairs"></i>${esc(label)}`, "cc-tag-aim", noteTxt);
    n.remove();
  }
  for (const n of kids(card, ".roll-technique-block")) {
    const b = n.querySelector("b");
    if (b) tag(`<i class="fa-solid fa-hand-fist"></i>${esc(txt(b))}`, "cc-tag-tech", txt(n));
    addMore(n, "приём");
  }
  for (const n of kids(card, ".roll-ammo-block")) {
    const ammoTxt = txt(n);
    const m = ammoTxt.match(/Магазин:\s*(\S+)/);
    if (m) tag(`<i class="fa-solid fa-battery-half"></i>${esc(m[1])}`, n.classList.contains("roll-ammo-none") ? "" : "cc-tag-ammo", ammoTxt);
    addMore(n, "патроны");
  }

  // ── Строка результата ────────────────────────────────────────────────────
  let rollV = null, thrV = null;
  const stat = kids(card, ".roll-statline")[0];
  if (stat) {
    for (const s of stat.querySelectorAll(".roll-stat")) {
      const lab = txt(s.querySelector("label")), val = txt(s.querySelector("b"));
      if (/Порог/i.test(lab)) thrV = val;
      else if (/Бросок/i.test(lab)) rollV = val;
      else if (val) tag(esc(val), "cc-tag-mode", lab);
    }
  }
  const outcome = kids(card, ".roll-outcome");
  const hasCrit = !!card.querySelector(".roll-crit-success");
  const hasFumble = !!card.querySelector(".roll-crit-fail");
  let outFail = false, outWarn = false, outOk = false;
  if (outcome.length === 1) {
    const out0 = outcome[0];
    outFail = !!out0.querySelector(".roll-failure") && !out0.querySelector(".roll-success");
    outWarn = !!out0.querySelector(".roll-warning");
    outOk = !outFail && !outWarn && !!out0.querySelector(".roll-success");
  }
  if (hasCrit) card.classList.add("is-crit");
  if (hasFumble) card.classList.add("is-fumble");
  if (outFail) card.classList.add("is-fail");
  else if (outWarn) card.classList.add("is-warn");
  else if (outOk) card.classList.add("is-ok");

  const diceLines = kids(card, ".roll-dice");
  if (!stat && outcome.length === 1 && diceLines.length === 1) {
    const d = diceLines[0], b = d.querySelector("b");
    const label = txt(d).replace(txt(b), "").trim();
    if (b && /^-?\d+$/.test(txt(b)) && D100_LABEL.test(label)) rollV = txt(b);
  }
  const thrLines = kids(card, ".roll-threshold");
  if (rollV !== null && thrV === null) {
    for (const t of thrLines) {
      const m = [...txt(t).matchAll(/Порог\s*:?\s*(-?\d+)/gi)].pop();
      if (m) thrV = m[1];
    }
  }

  if (rollV !== null && outcome.length === 1) {
    const out = outcome[0];
    const resCls = ["cc-res"];
    if (outFail || hasFumble) resCls.push("is-fail");
    else if (outWarn) resCls.push("is-warn");
    else if (outOk || hasCrit) resCls.push("is-ok");
    if (hasCrit) resCls.push("is-crit");
    if (hasFumble) resCls.push("is-fumble");
    const res = el("div", resCls.join(" "));
    res.append(el("div", "cc-dice", `<b>${esc(rollV)}</b>${thrV !== null ? `<small>/ ${esc(thrV)}</small>` : ""}`));
    const col = el("div", "cc-out");
    col.append(out);
    const loc = kids(card, ".roll-location")[0];
    if (loc) {
      const b = loc.querySelector("b");
      const locTxt = txt(loc);
      const roll = locTxt.match(/\((\d+)\)\s*$/);
      const locLabel = b ? txt(b) : locTxt;
      col.append(el("div", "cc-loc", `<i class="fa-solid fa-location-crosshairs"></i>${esc(locLabel)}${roll ? ` <small>(${esc(roll[1])})</small>` : ""}`));
      loc.remove();
    }
    res.append(col);
    (stat ?? diceLines[0]).replaceWith(res);
    // Расчёт порога и пояснения — в «Подробности» (кроме строк-отметок Крит./Unnatural).
    for (const t of thrLines) {
      if (hasControl(t) || t.querySelector(".roll-success, .roll-failure")) continue;
      // Ключевое из строк расчёта — в теги (психосилы: режим, эPR, дальность).
      const tt = txt(t);
      const mode = tt.match(/Режим:\s*([^|]+?)\s*(?:\||$)/);
      if (mode) tag(esc(mode[1]), "cc-tag-mode", "Режим");
      const epr = tt.match(/эPR\s*(\d+)/);
      if (epr) tag(`эPR ${esc(epr[1])}`, "cc-tag-pr", tt);
      const rng = tt.match(/^Дальность:\s*(.{1,24})$/);
      if (rng) tag(`<i class="fa-solid fa-ruler-horizontal"></i>${esc(rng[1])}`, "", tt);
      addMore(t, "расчёт");
    }
  }

  // ── Урон ─────────────────────────────────────────────────────────────────
  const applySecs = kids(card, ".roll-apply-dmg-section");
  const applyBtns = applySecs.flatMap(sec => [...sec.querySelectorAll(".wh-apply-dmg-btn")]);
  let btnIdx = 0;
  for (const sec of kids(card, ".roll-damage-section")) {
    sec.querySelectorAll(":scope > .roll-section-head").forEach(h => h.remove());
    sec.querySelectorAll(".roll-hit-line").forEach((line, i) => {
      const idx = line.querySelector(".roll-hit-idx");
      if (idx) idx.textContent = `#${i + 1}`;
      const btn = applyBtns[btnIdx++];
      if (btn) {
        btn.innerHTML = `<i class="fa-solid fa-crosshairs"></i>Применить`;
        btn.dataset.tooltip = "Применить урон к выбранному токену";
        btn.classList.add("cc-apply");
        line.append(btn);
      }
    });
    sec.querySelectorAll(".roll-extreme-block").forEach(x => {
      const crit = x.querySelector(".roll-crit-effect");
      const lvl = txt(x).match(/d5:\s*(\d+)/);
      const row = el("div", "cc-crit-head", `<i class="fa-solid fa-skull"></i>Экстремальный урон${lvl ? ` <b>${esc(lvl[1])}</b>` : ""}`);
      x.replaceChildren(row, ...(crit ? [crit] : []));
      clamp(crit);
    });
  }
  for (const applySec of applySecs) {
    applySec.querySelectorAll(".roll-section-head").forEach(h => h.remove());
    if (!applySec.querySelector("button")) applySec.remove();
  }

  // ── Справочные блоки → «Подробности» ─────────────────────────────────────
  for (const n of kids(card, "details.roll-collapsible")) {
    const t = txt(n.querySelector(".roll-sum-title"));
    addMore(n, /Свойства/i.test(t) ? "свойства" : /Качество/i.test(t) ? "качество" : /Хват/i.test(t) ? "хват" : "памятка");
  }
  kids(card, ".roll-wprops-block").forEach(n => addMore(n, "свойства"));
  kids(card, ".roll-aim-note, .roll-defense-note").forEach(n => addMore(n, "заметки"));
  for (const n of kids(card, ".roll-wprop-note")) {
    if (hasControl(n)) clamp(n); else addMore(n, "заметки");
  }
  kids(card, ".roll-allout-note, .roll-suppression").forEach(clamp);
  card.querySelectorAll(".psy-phen-text, .psy-peril-text, .roll-distort-desc").forEach(clamp);

  // ── Кнопки → один ряд ────────────────────────────────────────────────────
  const acts = el("div", "cc-acts");
  const take = btn => { if (btn && !btn.closest(".cc-hit, .roll-hit-line, .roll-damage-hit")) acts.append(btn); };
  for (const sec of kids(card, ".roll-defense-section, .roll-wprop-effects, .roll-apply-dmg-section")) {
    sec.querySelectorAll("button").forEach(b => {
      if (b.matches(".wh-dodge-btn, .wh-parry-btn, .wh-swerve-btn")) b.title ||= "Выберите токен защищающегося и нажмите";
      else b.title ||= "Выберите токен цели и нажмите";
      take(b);
    });
    sec.querySelectorAll(".roll-wprop-note, .roll-defense-note").forEach(n => addMore(n, "заметки"));
    sec.remove();
  }
  kids(card, ".wh-soulburn-btn").forEach(take);
  const dice = kids(card, "details.roll-dice-details")[0];
  if (dice) {
    const sum = dice.querySelector("summary");
    if (sum) { sum.innerHTML = `<i class="fa-solid fa-dice"></i>`; sum.dataset.tooltip = "Показать кубы"; }
    acts.append(dice);
  }
  if (acts.children.length) {
    if (acts.querySelector(".wh-dodge-btn, .wh-parry-btn, .wh-swerve-btn")) acts.classList.add("has-def");
    card.append(acts);
  }

  // ── «Подробности» ────────────────────────────────────────────────────────
  // Единственная короткая строка расчёта видна сразу — сворачивать нечего.
  if (more.length === 1 && more[0].kind === "расчёт" && txt(more[0].node).length <= 70) {
    const calc = more.pop().node;
    calc.classList.add("cc-calc");
    const res = card.querySelector(".cc-res");
    res ? res.after(calc) : card.append(calc);
  }
  if (more.length) {
    const kinds = [...new Set(more.map(m => m.kind))];
    const det = el("details", "cc-more");
    det.append(el("summary", "", `<i class="fa-solid fa-circle-info"></i><span>Подробности</span><em>${esc(kinds.join(" · "))}</em>`));
    for (const { node } of more) {
      if (node.matches("details.roll-collapsible")) node.open = true;
      det.append(node);
    }
    if (acts.parentNode) card.insertBefore(det, acts); else card.append(det);
  }

  // ── Шапка ────────────────────────────────────────────────────────────────
  if (head && tags.length) {
    const top = el("div", "cc-top");
    head.replaceWith(top);
    top.append(head, el("div", "cc-tags", tags.join("")));
  } else if (tags.length) {
    card.prepend(el("div", "cc-tags", tags.join("")));
  }
}
