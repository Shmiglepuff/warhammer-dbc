// module/helpers/chat-enhance/cards-powers.mjs
// Апгрейдеры мистических и фракционных карточек: Liber Noctis, Судьба/Вера, Путь Эльдар, Одержимость, Завеса, Кузница Душ, Таро.

import { esc } from "../html.mjs";
import { resolveChatIcon } from "../hud-icons.mjs";
import { cleanTitle, parseRollVerdict } from "./classify.mjs";
import { buildHeroBand, buildResultWell, dialPayloadFor } from "./dom-builders.mjs";

/** Единое оформление карточек Повелителей Ночи (.wh-nl-card — виджет/ужас/вокс-визг). */
export function upgradeNightCard(nlEl) {
  if (!nlEl || nlEl.dataset.whVxNl === "1") return;
  nlEl.dataset.whVxNl = "1";
  nlEl.classList.add("wh-vx-nl");

  const hdr = nlEl.querySelector(":scope > header");
  const body = nlEl.querySelector(":scope > .body");
  const title = cleanTitle(hdr?.textContent || "Liber Noctis");
  const bodyTxt = (body?.textContent || "").replace(/\s+/g, " ").trim();

  const mRoll = bodyTxt.match(/бросок\s*[:=]?\s*(\d+)/i);
  const mThr = bodyTxt.match(/(?:предел|порог)\s*[:=]?\s*(-?\d+)/i);
  const okSpan = body?.querySelector?.(".ok, .bad");

  const verdict = mRoll
    ? parseRollVerdict({
        outcomeText: okSpan?.textContent || bodyTxt,
        rollVal: mRoll[1],
        targetVal: mThr ? mThr[1] : null,
        classes: okSpan?.className || ""
      })
    : { kind: "night" };

  const subItalic = body?.querySelector?.(":scope > i")?.textContent?.trim() || "";
  const hero = buildHeroBand({
    iconSrc: resolveChatIcon({ cat: "night", title }),
    title,
    subtitleHtml: subItalic ? esc(subItalic) : "",
    ...(mRoll ? dialPayloadFor(verdict, mRoll[1]) : {}),
    kind: verdict.kind || "night"
  });
  if (hdr) hdr.classList.add("wh-vx-sr-redundant");
  nlEl.prepend(hero);

  if (mRoll && verdict.kind && verdict.kind !== "neutral") {
    const well = buildResultWell(verdict, { rollVal: mRoll[1], thrVal: mThr ? mThr[1] : null });
    hero.after(well);
    if (body) {
      const det = document.createElement("details");
      det.className = "wh-vx-fold";
      det.innerHTML = `<summary><span>Из чего сложилось</span></summary>`;
      det.append(body);
      well.after(det);
    }
  }
}

/** Единое оформление карточек Судьбы / Бесчестия / Боли / Святых (.wh-dp-card). */
export function upgradeFateCard(dpEl) {
  if (!dpEl || dpEl.dataset.whVxDp === "1") return;
  dpEl.dataset.whVxDp = "1";
  dpEl.classList.add("wh-vx-dp");

  const head = dpEl.querySelector(":scope > .wh-dp-card-h");
  const title = cleanTitle(head?.textContent || "Дар Судьбы");
  const hero = buildHeroBand({
    iconSrc: resolveChatIcon({ cat: "faith", title }),
    title,
    kind: "warn"
  });
  if (head) head.classList.add("wh-vx-sr-redundant");
  dpEl.prepend(hero);

  const rows = [...dpEl.querySelectorAll(":scope > .wh-dp-card-r")];
  if (rows.length > 2) {
    const det = document.createElement("details");
    det.className = "wh-vx-fold";
    det.innerHTML = `<summary><span>Подробности</span><em>${rows.length - 1}</em></summary>`;
    for (const r of rows.slice(1)) det.append(r);
    rows[0].after(det);
  }
}

/** Карточка броска Пути Азуриан (.wh-path-card). */
export function upgradePathCard(el) {
  if (!el || el.dataset.whVxPath === "1") return;
  el.dataset.whVxPath = "1";
  const bEl = el.querySelector(":scope > b");
  const divs = [...el.querySelectorAll(":scope > div")];
  const title = cleanTitle(bEl?.textContent || "Путь Эльдар");
  const lost = el.classList.contains("lost");
  const kind = lost ? "fail" : "ok";
  const txt0 = (divs[0]?.textContent || "").replace(/\s+/g, " ");
  const mRoll = txt0.match(/d100\s*=\s*(\d+)/i);
  const mThr = txt0.match(/нужно\s*(\d+\+?)/i);

  const hero = buildHeroBand({
    iconSrc: resolveChatIcon({ cat: "psy", title }),
    title,
    subtitleHtml: esc(txt0.replace(/:\s*d100.*$/i, "").trim()),
    dialMain: mRoll ? mRoll[1] : (lost ? "✕" : "✓"),
    dialSub: "d100",
    needleVal: mRoll ? Number(mRoll[1]) : 50,
    kind
  });
  if (bEl) bEl.classList.add("wh-vx-sr-redundant");
  if (divs[0]) divs[0].classList.add("wh-vx-sr-redundant");
  el.prepend(hero);
  hero.after(buildResultWell(
    { kind, isSuccess: !lost, isFailure: lost, stamp: lost ? "ЗАБЛУДИЛСЯ" : "ПУТЬ ИДЁТ" },
    { rollVal: mRoll?.[1] ?? null, rightLabel: "ПОРОГ", rightVal: mThr?.[1] ?? "" }
  ));
}

/** Карточка Проявления Демона (.wh-poss-card). */
export function upgradePossCard(el) {
  if (!el || el.dataset.whVxPoss === "1") return;
  el.dataset.whVxPoss = "1";
  const hdr = el.querySelector(".wh-poss-card-h");
  const row = el.querySelector(".wh-poss-card-r");
  const note = el.querySelector(".wh-poss-card-n");
  const title = cleanTitle(hdr?.textContent || "Одержимость");
  const rowTxt = (row?.textContent || "").replace(/\s+/g, " ").trim();
  const m = rowTxt.match(/(\d+)\s*против\s*(\d+)/i);
  const okEl = row?.querySelector(".ok, .bad");
  const kind = okEl?.classList?.contains("bad") ? "fail" : (okEl?.classList?.contains("ok") ? "ok" : "psy");

  const verdict = m ? parseRollVerdict({ outcomeText: okEl?.textContent || "", rollVal: m[1], targetVal: m[2], classes: kind === "fail" ? "is-fail" : "is-ok" }) : null;
  const hero = buildHeroBand({
    iconSrc: resolveChatIcon({ cat: "psy", title }),
    title,
    ...(m ? dialPayloadFor(verdict, m[1]) : {}),
    kind
  });
  if (hdr) hdr.classList.add("wh-vx-sr-redundant");
  el.prepend(hero);
  if (m && verdict) {
    hero.after(buildResultWell(verdict, {
      rollVal: m[1],
      thrVal: m[2],
      centerSub: kind === "fail" ? "+1 Порчи" : ""
    }));
    if (row) row.classList.add("wh-vx-sr-redundant");
  }
  if (note && (note.textContent || "").trim().length > 90) {
    const det = document.createElement("details");
    det.className = "wh-vx-fold";
    det.innerHTML = `<summary><span>эффект формы</span></summary>`;
    note.replaceWith(det);
    det.append(note);
  }
}

/** Карточка Истончения Завесы (.wh-veil-chat). */
export function upgradeVeilCard(el) {
  if (!el || el.dataset.whVxVeil === "1") return;
  el.dataset.whVxVeil = "1";
  const head = el.querySelector(".wv-chat-head");
  const scene = el.querySelector(".wv-chat-scene");
  const totEl = el.querySelector(".wv-chat-total");
  const lblEl = el.querySelector(".wv-chat-label");
  const factors = [...el.querySelectorAll(".wv-chat-factors")];
  const totTxt = (totEl?.textContent || "0").trim();
  const totNum = Number(totTxt.replace(/[^\d-]/g, "")) || 0;
  const cls = el.className || "";
  const kind = /wv-tier-(?:3|4|torn|infernal)\b/i.test(cls)
    ? "fail"
    : (/wv-tier-(?:2|thin)\b/i.test(cls) ? "warn" : (/wv-tier-(?:sacred|dense)\b/i.test(cls) ? "ok" : "psy"));

  const hero = buildHeroBand({
    iconSrc: resolveChatIcon({ cat: "psy", title: "Завеса" }),
    title: cleanTitle(head?.textContent || "Истончение Завесы"),
    subtitleHtml: scene ? esc(scene.textContent.trim()) : "",
    dialMain: totTxt,
    dialSub: "ЗАВЕСА",
    needleVal: Math.min(100, Math.abs(totNum) * 5),
    kind
  });
  for (const n of [head, scene, totEl, lblEl]) n?.classList?.add("wh-vx-sr-redundant");
  el.prepend(hero);

  hero.after(buildResultWell(
    { kind, isSuccess: false, isFailure: kind === "fail", stamp: (lblEl?.textContent || "ЗАВЕСА").trim().toUpperCase() },
    { rollVal: totTxt, lozTip: `Уровень Завесы: ${totTxt}`, rightLabel: "СДВИГ", rightVal: totTxt }
  ));

  if (factors.length) {
    const det = document.createElement("details");
    det.className = "wh-vx-fold";
    det.innerHTML = `<summary><span>факторы и ритуалы</span><em>${factors.length}</em></summary>`;
    for (const f of factors) det.append(f);
    el.append(det);
  }
}

/** Карточка Кузницы Душ / Осквернения (.wh-warp-card). */
export function upgradeWarpCard(el) {
  if (!el || el.dataset.whVxWarp === "1") return;
  el.dataset.whVxWarp = "1";
  const head = el.querySelector(".roll-header");
  const out = el.querySelector(".roll-outcome");
  const foot = el.querySelector(".dc-foot");
  const title = cleanTitle(head?.textContent || "Кузница Душ");
  const outTxt = (out?.textContent || "").replace(/\s+/g, " ").trim();
  const m = outTxt.match(/(\d+)\s*vs\s*Порог\s*([+-]?\d+)/i);
  const isOk = Boolean(out?.querySelector(".roll-success"));
  const isFail = Boolean(out?.querySelector(".roll-fail, .roll-failure"))
    || /wv-tier-(?:3|4|torn|infernal)\b/i.test(el.className || "");
  const isWarn = /wv-tier-(?:2|thin)\b/i.test(el.className || "");
  const isFleet = el.classList.contains("sx-jump-card");
  const kind = isOk ? "ok" : (isFail ? "fail" : (isWarn ? "warn" : (isFleet ? "info" : "psy")));
  const verdict = m ? parseRollVerdict({ outcomeText: outTxt, rollVal: m[1], targetVal: m[2], classes: isOk ? "is-ok" : "is-fail" }) : null;

  const hero = buildHeroBand({
    iconSrc: resolveChatIcon({ cat: isFleet ? "ship" : "psy", title }),
    title,
    ...(m ? dialPayloadFor(verdict, m[1]) : {}),
    kind
  });
  if (head) head.classList.add("wh-vx-sr-redundant");
  el.prepend(hero);
  if (m && verdict) {
    hero.after(buildResultWell(verdict, { rollVal: m[1], thrVal: m[2] }));
    if (out) out.classList.add("wh-vx-sr-redundant");
  }
  if (foot) {
    const det = document.createElement("details");
    det.className = "wh-vx-fold";
    det.innerHTML = `<summary><span>цена ритуала</span></summary>`;
    foot.replaceWith(det);
    det.append(foot);
  }
}

/** Карточка расклада Таро Императора (.wh-tarot-reading). */
export function upgradeTarotCard(el) {
  if (!el || el.dataset.whVxTarot === "1") return;
  el.dataset.whVxTarot = "1";
  const head = el.querySelector(".tr-head");
  const qEl = el.querySelector(".tr-question");
  const hero = buildHeroBand({
    iconSrc: resolveChatIcon({ cat: "faith", title: "Таро Императора" }),
    title: cleanTitle(head?.textContent || "Таро Императора"),
    subtitleHtml: qEl ? esc(qEl.textContent.trim()) : "",
    kind: "warn"
  });
  if (head) head.classList.add("wh-vx-sr-redundant");
  if (qEl) qEl.classList.add("wh-vx-sr-redundant");
  el.prepend(hero);
}
