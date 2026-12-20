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
    const bTxt = txt(b);
    const fullTxt = txt(d);
    const label = fullTxt.replace(bTxt, "").trim();
    if (b && /^-?\d+$/.test(bTxt) && (D100_LABEL.test(label) || /^(?:Бросок(?: d100)?|Новый бросок|Психотест|1d100)\s*[:=]?\s*-?\d+\b/i.test(fullTxt))) {
      rollV = bTxt;
    } else if (b && /авто/i.test(bTxt) && /психотест|бросок|активац/i.test(label)) {
      rollV = "АВТО";
    }
  }
  const thrLines = kids(card, ".roll-threshold");
  // Фоллбэк для карточек, где порог и бросок записаны одной строкой в .roll-threshold
  // (например «Порог: 55, бросок 32» или «Порог: 40 · 1d100: 27» — Штаб Битв, Сус-ан, Насмешка и др.)
  let inlineRollLine = null;
  if (rollV === null && outcome.length === 1) {
    for (const t of thrLines) {
      if (hasControl(t)) continue;
      const tt = txt(t);
      const mr = tt.match(/(?:бросок|1d100)\s*[:=]?\s*(-?\d+)\b/i);
      const mt = [...tt.matchAll(/(?:порог|предел|цель)[^0-9-]{0,16}(-?\d+)\b/gi)].pop();
      if (mr) {
        rollV = mr[1];
        if (mt && thrV === null) thrV = mt[1];
        inlineRollLine = t;
        break;
      }
    }
  }
  if (rollV !== null && thrV === null) {
    for (const t of thrLines) {
      const m = [...txt(t).matchAll(/(?:порог|предел)\s*:?\s*(?:[-−]?\d+\s*→\s*)?([-−]?\d+)/gi)].pop();
      if (m) thrV = m[1].replace("−", "-");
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
    const anchor = stat ?? diceLines[0] ?? inlineRollLine;
    if (anchor === inlineRollLine && inlineRollLine) {
      inlineRollLine.before(res);
    } else if (anchor) {
      anchor.replaceWith(res);
    } else {
      card.append(res);
    }
    // Расчёт порога и пояснения — в «Из чего сложилось» (кроме строк с кнопками).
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
      const vari = tt.match(/^Вариация:\s*([^—–|]{1,28})/i);
      if (vari) tag(esc(vari[1].trim()), "cc-tag-mode", tt);
      const cog = tt.match(/Когниция\s*([−-]\d+)/i);
      if (cog) tag(`Когн. ${esc(cog[1])}`, "cc-tag-pr", tt);
      const en = tt.match(/Энергия\s*([−-]\d+)/i);
      if (en) tag(`Энерг. ${esc(en[1])}`, "cc-tag-ammo", tt);
      addMore(t, "расчёт");
    }
  }

  // ── Урон ─────────────────────────────────────────────────────────────────
  const applySecs = kids(card, ".roll-apply-dmg-section");
  const applyBtns = applySecs.flatMap(sec =>
    sec.classList.contains("roll-damage-section")
      ? []
      : [...sec.querySelectorAll(".wh-apply-dmg-btn:not(.wh-deflagrate-btn)")]
  );
  let btnIdx = 0;
  let deflRuleAdded = false;
  for (const sec of kids(card, ".roll-damage-section")) {
    sec.querySelectorAll(":scope > .roll-section-head").forEach(h => h.remove());
    // Нормализация карточек психосил и техночудес (.roll-damage-hit → .roll-hit-line + .roll-extreme-block)
    const psyHits = [...sec.querySelectorAll(":scope > .roll-damage-hit")];
    if (psyHits.length && !sec.querySelector(":scope > .roll-hit-line")) {
      const firstBtn = psyHits[0]?.querySelector(".wh-apply-dmg-btn");
      if (firstBtn && !sec.querySelector(":scope > .roll-damage-meta")) {
        const spanTxt = txt(psyHits[0].querySelector("span"));
        const mInfo = spanTxt.match(/\(([^)]+)\)/);
        if (mInfo) {
          sec.prepend(el("div", "roll-damage-meta", esc(mInfo[1].replace(/,\s*/g, " · "))));
        }
      }
      for (const ph of psyHits) {
        const btn = ph.querySelector(".wh-apply-dmg-btn:not(.wh-deflagrate-btn)");
        const critEff = ph.querySelector(".roll-crit-effect");
        const dmgVal = btn?.dataset?.damage || txt(ph.querySelector("b")) || "";
        const locVal = btn?.dataset?.hitLocation || "";
        const row = el("div", "roll-hit-line");
        row.append(
          el("span", "roll-hit-idx", "#"),
          el("span", "roll-hit-dmg", esc(dmgVal)),
          ...(locVal ? [el("span", "roll-hit-loc", esc(locVal))] : [])
        );
        if (btn) row._inlineApplyBtn = btn;
        ph.replaceWith(row);
        if (critEff) {
          const exBlk = el("div", "roll-extreme-block");
          exBlk.append(critEff);
          row.after(exBlk);
        }
      }
    }
    const hitLines = [...sec.querySelectorAll(":scope > .roll-hit-line")];
    const isMulti = hitLines.length > 1;
    const foldHits = hitLines.length >= 4;
    if (isMulti) sec.classList.add("is-multi-hits");

    const dmgs = [];
    const locCounts = new Map();
    const hitBundles = [];
    let extremeCount = 0;
    let deflagrateCount = 0;

    hitLines.forEach((line, i) => {
      const idx = line.querySelector(".roll-hit-idx");
      if (idx) idx.textContent = `#${i + 1}`;
      if (isMulti) line.classList.add("is-multi");

      const dmgTxt = txt(line.querySelector(".roll-hit-dmg"));
      const dmgNum = parseInt(dmgTxt, 10);
      if (Number.isFinite(dmgNum)) dmgs.push(dmgNum);
      const locTxt = txt(line.querySelector(".roll-hit-loc"));
      if (locTxt) locCounts.set(locTxt, (locCounts.get(locTxt) || 0) + 1);

      // Компактные бейджи модификаторов строки (замена на СУ, Меткое, мульти-удар)
      line.querySelectorAll(".roll-bonus-dice, .roll-hit-pen").forEach(sp => {
        const s = txt(sp);
        const mSwap = s.match(/замена\s+на\s+СУ\s*[:=]?\s*(\d+)/i);
        if (mSwap) {
          sp.textContent = `СУ→${mSwap[1]}`;
          sp.classList.add("cc-swap-chip");
        } else if (isMulti) {
          const mAcc = s.match(/^\+(\d+)\s+Метк/i);
          if (mAcc) { sp.dataset.tooltip ||= s; sp.textContent = `+${mAcc[1]} Мтк`; }
          const mMs = s.match(/^[−-](\d+)\s+мульти/i);
          if (mMs) { sp.dataset.tooltip ||= s; sp.textContent = `−${mMs[1]} м/у`; }
        }
      });

      // Собираем примыкающие блоки Экстремального урона и Выгорания, относящиеся к этому попаданию
      let extremeEl = null;
      let deflNoteEl = null;
      let sib = line.nextElementSibling;
      while (sib && !sib.classList.contains("roll-hit-line")) {
        const nextSib = sib.nextElementSibling;
        if (!extremeEl && sib.classList.contains("roll-extreme-block")) {
          extremeEl = sib;
        } else if (!deflNoteEl && sib.classList.contains("roll-wprop-note") && sib.querySelector(".wh-deflagrate-btn")) {
          deflNoteEl = sib;
        }
        sib = nextSib;
      }

      const tools = el("span", "cc-hit-tools");

      if (extremeEl) {
        extremeCount++;
        const crit = extremeEl.querySelector(".roll-crit-effect");
        const critTxt = txt(crit);
        const lvlM = txt(extremeEl).match(/d5:\s*(\d+)/) || txt(extremeEl).match(/урон\s+(\d+)/i);
        const lvl = lvlM ? lvlM[1] : "";
        const row = el("div", "cc-crit-head", `<i class="fa-solid fa-skull"></i>Экстремальный урон${lvl ? ` <b>${esc(lvl)}</b>` : ""}`);
        extremeEl.replaceChildren(row, ...(crit ? [crit] : []));
        clamp(crit);

        if (isMulti) {
          extremeEl.classList.add("is-folded");
          const tip = `Экстремальный урон${lvl ? ` ${lvl}` : ""}${critTxt ? `: ${critTxt}` : ""} · Клик — раскрыть`;
          const badge = el("button", "cc-hit-badge is-crit", `<i class="fa-solid fa-skull"></i>${esc(lvl || "!")}`);
          badge.type = "button";
          badge.dataset.tooltip = tip;
          badge.addEventListener("click", (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            const open = extremeEl.classList.toggle("is-open");
            badge.classList.toggle("is-open", open);
          });
          tools.append(badge);
        }
      }

      if (deflNoteEl) {
        deflagrateCount++;
        const deflBtn = deflNoteEl.querySelector(".wh-deflagrate-btn");
        const deflClone = deflNoteEl.cloneNode(true);
        deflClone.querySelectorAll("button").forEach(b => b.remove());
        const ruleTxt = txt(deflClone);
        if (!deflRuleAdded && ruleTxt) {
          deflRuleAdded = true;
          const generalized = ruleTxt.replace(/получают\s+\d+\s+X\(Fr\)/i, "получают бросок X(Fr)");
          addMore(el("div", "roll-wprop-note", esc(generalized)), "выгорание");
        }
        if (deflBtn) {
          const dVal = deflBtn.dataset.damage || (txt(deflBtn).match(/(\d+)/)?.[1] ?? "");
          deflBtn.innerHTML = `<i class="fa-solid fa-fire"></i>${esc(dVal)}`;
          deflBtn.classList.add("cc-hit-defl");
          deflBtn.dataset.tooltip = ruleTxt
            ? `${ruleTxt} · Клик — применить Выгорание ${dVal} к окружающим`
            : `Выгорание ${dVal} → окружающим`;
          tools.append(deflBtn);
        }
        deflNoteEl.remove();
      }

      const btn = line._inlineApplyBtn || applyBtns[btnIdx++];
      if (btn) {
        if (isMulti) {
          btn.innerHTML = `<i class="fa-solid fa-crosshairs"></i>`;
          btn.dataset.tooltip = `Применить попадание #${i + 1}${dmgTxt ? ` (${dmgTxt}` : ""}${locTxt ? ` → ${locTxt})` : (dmgTxt ? ")" : "")}`;
          btn.classList.add("cc-apply", "is-icon");
        } else {
          btn.innerHTML = `<i class="fa-solid fa-crosshairs"></i>Применить`;
          btn.dataset.tooltip = "Применить урон к выбранному токену";
          btn.classList.add("cc-apply");
        }
        tools.append(btn);
      }

      if (tools.children.length) line.append(tools);
      hitBundles.push({ line, extremeEl });
    });

    // Сводка залпа и сворачивание списка попаданий, если их 4 и больше (очереди, шторм, быстрые атаки)
    if (foldHits && hitBundles.length) {
      const locHtml = [...locCounts.entries()]
        .map(([loc, cnt]) => `<span class="cc-bs-loc">${esc(loc)}<b>×${cnt}</b></span>`)
        .join("");
      const minD = dmgs.length ? Math.min(...dmgs) : 0;
      const maxD = dmgs.length ? Math.max(...dmgs) : 0;
      const sumD = dmgs.reduce((a, b) => a + b, 0);
      const dmgRange = dmgs.length
        ? `<span class="cc-bs-dmg" data-tooltip="Урон по попаданиям: ${minD === maxD ? minD : `${minD}–${maxD}`} · сумма ${sumD}">${minD === maxD ? minD : `${minD}–${maxD}`}</span>`
        : "";
      const pills = [
        extremeCount ? `<em class="is-crit" data-tooltip="Экстремальный урон: ${extremeCount}"><i class="fa-solid fa-skull"></i>${extremeCount}</em>` : "",
        deflagrateCount ? `<em class="is-defl" data-tooltip="Срабатывания Выгорания: ${deflagrateCount}"><i class="fa-solid fa-fire"></i>${deflagrateCount}</em>` : ""
      ].filter(Boolean).join("");
      const fold = el("details", "cc-hits-fold");
      fold.append(el("summary", "", `<span>Попадания (${hitBundles.length})</span>${pills ? `<span class="cc-hf-pills">${pills}</span>` : ""}`));
      const list = el("div", "cc-hits-list");
      for (const b of hitBundles) {
        list.append(b.line);
        if (b.extremeEl) list.append(b.extremeEl);
      }
      fold.append(list);

      const meta = sec.querySelector(":scope > .roll-damage-meta");
      if (meta && dmgRange) {
        meta.classList.add("has-range");
        const rangeNode = el("span", "cc-bs-dmg", minD === maxD ? `${minD} ур.` : `${minD}–${maxD} ур.`);
        rangeNode.dataset.tooltip = `Урон по попаданиям: ${minD === maxD ? minD : `${minD}–${maxD}`} · сумма ${sumD}`;
        meta.append(rangeNode);
      }
      const summaryBar = el("div", "cc-burst-sum", meta && dmgRange ? locHtml : `${locHtml}${dmgRange}`);
      if (meta) meta.after(summaryBar, fold);
      else sec.prepend(summaryBar, fold);
    }
  }
  for (const applySec of applySecs) {
    applySec.querySelectorAll(".roll-section-head").forEach(h => h.remove());
    if (!applySec.classList.contains("roll-damage-section") && !applySec.querySelector("button")) applySec.remove();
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

  // ── Кнопки → тактический блок (защита + действия) ────────────────────────
  const acts = el("div", "cc-acts");
  const take = btn => {
    if (!btn || btn.closest(".cc-hit, .roll-hit-line, .roll-damage-hit, .cc-acts")) return;
    if (btn.matches(".wh-dodge-btn, .wh-parry-btn, .wh-swerve-btn, .wh-psy-oppose-btn, .wh-psy-interfere-btn")) {
      btn.title ||= "Выберите токен защищающегося и нажмите";
    } else {
      btn.title ||= "Выберите токен цели и нажмите";
    }
    acts.append(btn);
  };
  for (const sec of kids(card, ".roll-defense-section, .roll-defense-btns, .roll-wprop-effects, .roll-apply-dmg-section, .psy-opposed")) {
    sec.querySelectorAll("button").forEach(take);
    sec.querySelectorAll(".roll-wprop-note, .roll-defense-note").forEach(n => addMore(n, "заметки"));
    if (sec.classList.contains("psy-opposed")) {
      const oppHead = sec.querySelector(".roll-section-head");
      if (oppHead && txt(oppHead)) tag(esc(txt(oppHead).replace(/^Встречный тест[^:]*:\s*/i, "")), "cc-tag-mode", txt(oppHead));
    }
    if (!sec.querySelector("button, .roll-hit-line, .roll-damage-label")) sec.remove();
  }
  card.querySelectorAll(".wh-soulburn-btn, .wh-susan-btn, .wh-mockery-btn, .wh-psy-oppose-btn, .wh-psy-interfere-btn, .wh-ship-dmg-btn, .wh-ship-vs-btn, .wh-vehicle-track-dmg-btn, .loy-ins-test, .wh-daemon-instab-apply, .wh-daemon-possess-next, .wh-daemon-possess-repel-dmg, .wh-daemon-possess-host, .wh-daemon-possess-leave, .wh-daemon-fear-roll").forEach(take);
  // Сырые кубы (.roll-dice-details) убираем в «Из чего сложилось», чтобы не захламлять кнопки действий
  const dice = kids(card, "details.roll-dice-details")[0];
  if (dice) {
    dice.open = true;
    addMore(dice, "кубы");
  }
  if (acts.children.length) {
    if (acts.querySelector(".wh-dodge-btn, .wh-parry-btn, .wh-swerve-btn, .wh-psy-oppose-btn, .wh-psy-interfere-btn")) acts.classList.add("has-def");
    card.append(acts);
  }

  // ── «Из чего сложилось» (расчёты, свойства, кубы и памятки свёрнуты по умолчанию) ──
  if (more.length) {
    const kinds = [...new Set(more.map(m => m.kind))];
    const det = el("details", "cc-more");
    det.append(el("summary", "", `<span>Из чего сложилось</span><em>${esc(kinds.join(" · "))}</em>`));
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
