// module/helpers/chat-enhance/cards-misc.mjs
// Апгрейдеры прочих карточек чата: Крафт/Биолаборатория, Протекторат, Кибер-взлом и сворачивание инфо-карточек.

import { esc } from "../html.mjs";
import { resolveChatIcon } from "../hud-icons.mjs";
import { cleanTitle, parseRollVerdict, resolveCardIcon, stripSpeakerSuffix } from "./classify.mjs";
import { buildHeroBand, buildResultWell, dialPayloadFor, organizeActionButtons } from "./dom-builders.mjs";

/** Единое оформление карточек Крафта и Био-лаборатории (.wh-craft-msg / .wh-bio-msg). */
export function upgradeCraftCard(crEl) {
  if (!crEl || crEl.dataset.whVxCraft === "1") return;
  crEl.dataset.whVxCraft = "1";
  crEl.classList.add("wh-vx-craft");

  const head = crEl.querySelector(":scope > .wh-craft-msg-head");
  const whatLine = crEl.querySelector(":scope > .wh-bio-msg-what");
  const rollLine = crEl.querySelector(":scope > .wh-craft-msg-roll");
  const craftLines = [...crEl.querySelectorAll(":scope > .wh-craft-roll-line")];
  const combinedLine = craftLines.find(n => /\d+\s*vs\s*Предел\s*-?\d+/i.test(n.textContent || "")) || null;
  const rollTarget = rollLine || combinedLine;
  const sumLine = crEl.querySelector(":scope > .wh-craft-msg-sum, :scope > .wh-bio-msg-out");
  const bioText = crEl.querySelector(":scope > .wh-bio-msg-text");
  const bioCycle = crEl.querySelector(":scope > .wh-bio-msg-cycle");
  const footLine = crEl.querySelector(":scope > .wh-craft-msg-foot");
  const title = cleanTitle(head?.textContent || "Мастерская");

  const rTxt = (rollTarget?.textContent || "").replace(/\s+/g, " ");
  const m = rTxt.match(/1d100\s*=\s*(\d+)\s*против\s*(-?\d+)/i)
    || rTxt.match(/(\d+)\s*vs\s*Предел\s*(-?\d+)/i);
  const kind = (sumLine?.classList?.contains("fail") || sumLine?.classList?.contains("bad") || combinedLine?.classList?.contains("fail"))
    ? "fail"
    : ((sumLine?.classList?.contains("ok") || sumLine?.classList?.contains("good") || combinedLine?.classList?.contains("ok")) ? "ok" : "warn");

  const verdict = m
    ? parseRollVerdict({
        outcomeText: combinedLine ? combinedLine.textContent : (sumLine?.textContent || ""),
        rollVal: m[1],
        targetVal: m[2],
        classes: kind === "fail" ? "is-fail" : (kind === "ok" ? "is-ok" : "is-warn")
      })
    : null;

  const hero = buildHeroBand({
    iconSrc: resolveChatIcon({ cat: "craft", title }),
    title,
    subtitleHtml: whatLine ? esc(whatLine.textContent.trim()) : "",
    ...(m ? dialPayloadFor(verdict, m[1]) : {}),
    kind
  });
  if (head) head.classList.add("wh-vx-sr-redundant");
  if (whatLine) whatLine.classList.add("wh-vx-sr-redundant");
  crEl.prepend(hero);

  if (m && rollTarget && verdict) {
    hero.after(buildResultWell(verdict, {
      rollVal: m[1],
      thrVal: m[2],
      rightLabel: combinedLine ? "ПРЕДЕЛ" : "ПОРОГ",
      centerSub: bioCycle ? bioCycle.textContent.trim() : ""
    }));
    rollTarget.classList.add("wh-vx-sr-redundant");
    if (bioCycle) bioCycle.classList.add("wh-vx-sr-redundant");
  }
  const extraCraftLines = craftLines.filter(n => n !== combinedLine && !/Критический провал/i.test(n.textContent || ""));
  const extraFold = [...extraCraftLines, bioText, footLine].filter(Boolean);
  if (extraFold.length) {
    const det = document.createElement("details");
    det.className = "wh-vx-fold";
    det.innerHTML = `<summary><span>подробности</span></summary>`;
    for (const n of extraFold) det.append(n);
    crEl.append(det);
  }
}

/** Карточки Протектората — Летопись цикла и Тест Приобретения (.wh-chat-card). */
export function upgradeProtectorateCard(el) {
  if (!el || el.dataset.whVxProt === "1") return;
  el.dataset.whVxProt = "1";
  const head = el.querySelector(".wh-cc-head");
  const leg = el.querySelector(".sx-jleg");
  let badgeText = "";
  let rawHeadTitle = "Протекторат";
  if (head) {
    const clone = head.cloneNode(true);
    const badgeEl = clone.querySelector(".wh-cc-badge, :scope > span:last-child");
    if (badgeEl) {
      badgeText = (badgeEl.textContent || "").trim();
      badgeEl.remove();
    }
    rawHeadTitle = (clone.textContent || "").trim() || "Протекторат";
  }
  const title = cleanTitle(rawHeadTitle);
  const legTxt = (leg?.textContent || "").replace(/\s+/g, " ").trim();
  const m = legTxt.match(/Бросок\s*(\d+)\s*против\s*порога\s*(-?\d+)/i);
  const ul = leg?.querySelector("ul");

  if (m) {
    const isFail = /провал/i.test(legTxt) && !/успех/i.test(legTxt);
    const verdict = parseRollVerdict({
      outcomeText: legTxt,
      rollVal: m[1],
      targetVal: m[2],
      classes: isFail ? "is-fail" : "is-ok"
    });
    const hero = buildHeroBand({
      iconSrc: resolveChatIcon({ cat: "ship", title }),
      title,
      subtitleHtml: badgeText ? esc(badgeText) : "",
      ...dialPayloadFor(verdict, m[1]),
      kind: verdict.kind
    });
    if (head) head.classList.add("wh-vx-sr-redundant");
    el.prepend(hero);
    hero.after(buildResultWell(verdict, { rollVal: m[1], thrVal: m[2] }));
    const firstDiv = leg?.querySelector(":scope > div");
    if (firstDiv && /Бросок\s*\d+/i.test(firstDiv.textContent || "")) firstDiv.classList.add("wh-vx-sr-redundant");
    if (ul) {
      const det = document.createElement("details");
      det.className = "wh-vx-fold";
      det.innerHTML = `<summary><span>из чего сложилось</span><em>модификаторы</em></summary>`;
      ul.replaceWith(det);
      det.append(ul);
    }
    return;
  }

  const protKind = leg?.querySelector(".bad") ? "warn" : "ok";
  const hero = buildHeroBand({
    iconSrc: resolveChatIcon({ cat: "ship", title }),
    title,
    rightHtml: badgeText ? `<span class="wh-vx-pill is-${esc(protKind)}">${esc(badgeText)}</span>` : "",
    kind: protKind
  });
  if (head) head.classList.add("wh-vx-sr-redundant");
  el.prepend(hero);
}

/** Единое оформление карточек кибер-взлома (.wh-cog-hackmsg). */
export function upgradeHackCard(hackEl) {
  if (!hackEl || hackEl.dataset.whVxHack === "1") return;
  hackEl.dataset.whVxHack = "1";
  const bEl = hackEl.querySelector(":scope > b");
  const title = cleanTitle(bEl?.textContent || "Ноосферный взлом");
  const kind = hackEl.classList.contains("ok") ? "ok" : (hackEl.classList.contains("bad") ? "fail" : "info");
  const hero = buildHeroBand({
    iconSrc: resolveChatIcon({ cat: "noosphere", title }),
    title,
    kind,
    rightHtml: `<span class="wh-vx-pill is-${esc(kind)}">${kind === "ok" ? "ВЗЛОМ" : kind === "fail" ? "ТРЕВОГА" : "СЕАНС"}</span>`
  });
  if (bEl) bEl.classList.add("wh-vx-sr-redundant");
  hackEl.prepend(hero);
}

/** Авто-сворачивание второстепенных подробностей на инфо-карточках (Апотекарион, Системные, Инфозрение, Таланты). */
export function foldSecondaryInfoCard(card, message = null, cat = "roll") {
  if (!card || card.dataset.whVxFold === "1") return;
  card.dataset.whVxFold = "1";
  const hasControl = (n) => Boolean(n?.querySelector?.("button, a[data-action], input, select"));

  if (card.classList.contains("shx-apo-chat")) {
    const hdr = card.querySelector(":scope > .shx-apo-chat-h");
    const resEl = card.querySelector(":scope > .shx-apo-chat-res");
    if (hdr && !card.querySelector(":scope > .wh-vx-hero")) {
      const title = cleanTitle(hdr.textContent);
      const kind = card.classList.contains("tone-ok") ? "ok" : (card.classList.contains("tone-bad") ? "fail" : "info");
      hdr.replaceWith(buildHeroBand({
        iconSrc: resolveChatIcon({ cat: "apothecarion", title }),
        title,
        kind
      }));
    }
    const children = [...card.children];
    const primary = children.filter(c => c.matches(".wh-vx-hero, .shx-apo-chat-h, .shx-apo-chat-res") || hasControl(c));
    const secondary = children.filter(c => !primary.includes(c) && (c.textContent || "").trim().length > 0);
    if (secondary.length) {
      const det = document.createElement("details");
      det.className = "wh-vx-fold";
      det.innerHTML = `<summary><span>Из чего сложилось</span><em>${secondary.length}</em></summary>`;
      for (const s of secondary) det.append(s);
      if (resEl) resEl.after(det);
      else card.append(det);
    }
    return;
  }

  if (card.classList.contains("wh-vx-info")) {
    const headWrap = card.querySelector(":scope > .cc-top") || card.querySelector(":scope > .roll-header");
    const headEl = headWrap?.matches?.(".cc-top") ? headWrap.querySelector(".roll-header") : headWrap;
    const tagsEl = headWrap?.matches?.(".cc-top") ? headWrap.querySelector(".cc-tags") : null;
    if (headWrap && !card.querySelector(":scope > .wh-vx-hero")) {
      const itemNameEl = headEl?.querySelector?.(".wh-item-chat-name");
      const itemTypeEl = headEl?.querySelector?.(".wh-item-chat-type");
      const subText = (headEl?.dataset?.subtitle || itemTypeEl?.textContent || "").trim();
      let titleRaw = itemNameEl ? (itemNameEl.textContent || "") : (headEl?.textContent || "");
      if (!itemNameEl && subText && itemTypeEl) {
        const clone = headEl.cloneNode(true);
        clone.querySelector(".wh-item-chat-type")?.remove();
        titleRaw = clone.textContent || titleRaw;
      }
      card.dataset.whOrigHeader = titleRaw.trim();
      const ico = resolveCardIcon(card, message, cat, titleRaw);
      const hero = buildHeroBand({
        iconSrc: ico.src,
        isToken: ico.isToken,
        title: stripSpeakerSuffix(titleRaw, message),
        subtitleHtml: subText ? esc(subText) : "",
        kind: card.classList.contains("is-fail") ? "fail" : (card.classList.contains("is-ok") ? "ok" : "neutral")
      });
      if (tagsEl) hero.querySelector(".wh-vx-hero-tx")?.append(tagsEl);
      headWrap.replaceWith(hero);
    }

    const children = [...card.children];
    const header = children.find(c => c.matches(".wh-vx-hero, .roll-header, .cc-top"));
    const outcome = children.find(c => c.matches(".roll-outcome"));
    const bodyBlocks = children.filter(c =>
      c !== header && c !== outcome
      && !c.matches(".cc-acts, .cc-more, details, .wh-vx-acts-cap, .wh-vx-well, .gmc-card-body, .roll-damage-section, .dmg-critical-block, .wh-psy-chips, .psy-chips, .psy-phenomenon, .psy-peril, .psy-warpshock")
      && !hasControl(c)
    );

    if (bodyBlocks.length === 1 && !outcome) {
      const body = bodyBlocks[0];
      if ((body.textContent || "").trim().length > 160) {
        const det = document.createElement("details");
        det.className = "wh-vx-fold";
        det.innerHTML = `<summary><span>Полное описание</span></summary>`;
        body.replaceWith(det);
        det.append(body);
      }
    } else if (bodyBlocks.length >= 2) {
      const keepFirst = !outcome ? bodyBlocks[0] : null;
      const toFold = bodyBlocks.filter(b => b !== keepFirst);
      if (!outcome && bodyBlocks.length === 2 && /стр\.\s*\d+|устойчиво\s+к/i.test(bodyBlocks[0].textContent || "")) {
        const det = document.createElement("details");
        det.className = "wh-vx-fold";
        det.innerHTML = `<summary><span>Правила и детали</span></summary>`;
        det.append(bodyBlocks[0]);
        bodyBlocks[1].after(det);
      } else if (toFold.length) {
        const det = document.createElement("details");
        det.className = "wh-vx-fold";
        det.innerHTML = `<summary><span>Подробности</span><em>${toFold.length}</em></summary>`;
        for (const n of toFold) det.append(n);
        const acts = card.querySelector(":scope > .cc-acts, :scope > .wh-vx-acts-cap");
        if (acts) card.insertBefore(det, acts);
        else card.append(det);
      }
    }
    organizeActionButtons(card);
  }
}
