// module/helpers/chat-enhance/cards-combat.mjs
// Апгрейдеры боевых карточек чата: силовые щиты, вердикты бросков d100 и применённый урон (персонажи / Орды).

import { esc } from "../html.mjs";
import { resolveChatIcon } from "../hud-icons.mjs";
import {
  cleanTitle,
  parseRollVerdict,
  parseShieldTelemetry,
  resolveCardIcon,
  stripSpeakerSuffix
} from "./classify.mjs";
import {
  buildHeroBand,
  buildResultWell,
  dialPayloadFor,
  organizeActionButtons
} from "./dom-builders.mjs";

export function upgradeShieldCard(shieldEl) {
  if (!shieldEl || shieldEl.dataset.whVxShield === "1") return;
  shieldEl.dataset.whVxShield = "1";
  shieldEl.classList.add("wh-vx-shield");

  const headerEl = shieldEl.querySelector(".shield-msg-header");
  const nameEl   = shieldEl.querySelector(".shield-msg-shield-name");
  const bodyEl   = shieldEl.querySelector(".shield-msg-body");
  const statsEl  = shieldEl.querySelector(".shield-msg-stats");

  const rawText = `${bodyEl?.textContent || ""} ${statsEl?.textContent || ""}`;
  const { chips, statusTag, statusTone } = parseShieldTelemetry(rawText, shieldEl.className);
  shieldEl.dataset.tone = statusTone;

  const titleTxt = cleanTitle(nameEl?.textContent || headerEl?.textContent || "Силовое поле");
  const subTxt = nameEl && headerEl ? cleanTitle(headerEl.textContent) : "";
  const hero = buildHeroBand({
    iconSrc: resolveChatIcon({ cat: "shield", title: titleTxt }),
    title: titleTxt,
    subtitleHtml: subTxt && subTxt !== titleTxt ? esc(subTxt) : "",
    kind: statusTone,
    rightHtml: `<span class="wh-vx-pill is-${esc(statusTone)}">${esc(statusTag)}</span>`
  });

  if (headerEl) headerEl.classList.add("wh-vx-sr-redundant");
  if (nameEl) nameEl.classList.add("wh-vx-sr-redundant");
  shieldEl.prepend(hero);

  if (chips.length && !shieldEl.querySelector(".wh-vx-chips")) {
    const rail = document.createElement("div");
    rail.className = "wh-vx-well wh-vx-chips";
    rail.innerHTML = chips.map(c =>
      `<span class="wh-vx-chip is-${esc(c.kind)}"><small>${esc(c.label)}</small><b>${esc(c.value)}</b></span>`
    ).join("");
    const bodyTxt = (bodyEl?.textContent || "").trim();
    const isBoilerplate = bodyEl && !bodyEl.querySelector(".roll-dice, .dice-roll, button")
      && (/выключен/i.test(bodyTxt) || /рейтинг\s+1[–-]\d+.*Тип:/i.test(bodyTxt));
    if (isBoilerplate && /рейтинг\s+1[–-]\d+/i.test(bodyTxt)) {
      bodyEl.classList.add("wh-vx-sr-redundant");
    }
    hero.after(rail);
  }
  if (statsEl && chips.length >= 2) statsEl.classList.add("wh-vx-sr-redundant");
}

/** Построить Hero + Зубчатый циферблат + Утопленный лоток с ромбом степеней на .wh-roll-result.cc. */
export function upgradeRollVerdict(card, message = null, cat = "roll") {
  const res = card.querySelector(":scope > .cc-res");
  if (!res || res.dataset.whVxVerdict === "1") return;
  res.dataset.whVxVerdict = "1";

  const diceEl = res.querySelector(".cc-dice");
  const outCol = res.querySelector(".cc-out");
  const outEl = outCol?.querySelector(".roll-outcome");
  if (!diceEl || !outCol || !outEl) return;

  const rollVal = diceEl.querySelector("b")?.textContent?.trim() ?? null;
  const thrRaw = diceEl.querySelector("small")?.textContent?.replace(/[^\d-]/g, "") ?? null;
  const thrVal = thrRaw !== "" ? thrRaw : null;

  const verdict = parseRollVerdict({
    outcomeText: outEl.textContent || "",
    rollVal,
    targetVal: thrVal,
    classes: `${card.className} ${res.className} ${outEl.innerHTML}`
  });

  // 1. Hero-полоса: живописная иконка слева + заголовок/теги в центре + зубчатый циферблат броска справа
  const headWrap = card.querySelector(":scope > .cc-top") || card.querySelector(":scope > .roll-header");
  const headEl = headWrap?.matches?.(".cc-top") ? headWrap.querySelector(".roll-header") : headWrap;
  const tagsEl = headWrap?.matches?.(".cc-top") ? headWrap.querySelector(".cc-tags") : card.querySelector(":scope > .cc-tags");

  card.dataset.whVerdictKind = verdict.kind;
  if (headWrap && !card.querySelector(":scope > .wh-vx-hero")) {
    const titleRaw = headEl?.textContent || "";
    card.dataset.whOrigHeader = titleRaw.trim();
    const ico = resolveCardIcon(card, message, cat, titleRaw);
    const hero = buildHeroBand({
      iconSrc: ico.src,
      isToken: ico.isToken,
      title: stripSpeakerSuffix(titleRaw, message),
      ...dialPayloadFor(verdict, rollVal),
      kind: verdict.kind
    });
    if (tagsEl) hero.querySelector(".wh-vx-hero-tx")?.append(tagsEl);
    headWrap.replaceWith(hero);
    diceEl.classList.add("wh-vx-sr-redundant");
    res.classList.add("wh-vx-res-wide");
  }

  // 2. Утопленный лоток результата (ромб с выпавшим d100 + вердикт + порог + локация попадания)
  if (verdict.kind !== "neutral") {
    const locEl = outCol.querySelector(".cc-loc");
    let locText = locEl ? locEl.textContent.replace(/\s+/g, " ").trim() : "";
    if (locEl) locEl.classList.add("wh-vx-sr-redundant");

    const hasInteractive = Boolean(outEl.querySelector("button, a, input, select"));
    const hitsOnlyNote = !hasInteractive && verdict.extraNote
      ? verdict.extraNote.match(/^(\d+)\s+попадан[а-яё]*$/i)
      : null;
    if (hitsOnlyNote) {
      const hitChip = `${hitsOnlyNote[1]} попад.`;
      locText = locText ? `${locText} · ${hitChip}` : hitChip;
    }

    const well = buildResultWell(verdict, { rollVal, thrVal, locText });
    res.before(well);

    if (!hasInteractive && (hitsOnlyNote || !verdict.extraNote || verdict.extraNote.length < 3)) {
      res.classList.add("wh-vx-sr-redundant");
    } else if (!hasInteractive) {
      outEl.textContent = verdict.extraNote;
      outEl.classList.add("wh-vx-out-sub");
      res.classList.add("wh-vx-res-note");
    }
  }

  // 3. Тактические кнопки внизу карточки
  organizeActionButtons(card);
}

/** Компактная карточка применённого урона персонажу или Орде (apply-character.mjs / apply-horde.mjs). */
export function upgradeDamageAppliedCard(card) {
  if (!card || card.dataset.whVxDmg === "1") return;
  card.dataset.whVxDmg = "1";
  card.classList.add("wh-vx-dmg-card");

  const headWrap = card.querySelector(":scope > .cc-top") || card.querySelector(":scope > .roll-header");
  const headEl = headWrap?.matches?.(".cc-top") ? headWrap.querySelector(".roll-header") : headWrap;
  const titleRaw = cleanTitle(headEl?.textContent || "Урон");
  const isHorde = /орд[аыуе]/i.test(titleRaw);

  const metas = [...card.querySelectorAll(":scope > .roll-damage-meta")];
  const srcMeta = metas[0];
  const srcTxt = (srcMeta?.textContent || "").replace(/\s+/g, " ").trim();

  const mSrc = srcTxt.match(/Источник:\s*([^·]+)/i);
  const mLoc = srcTxt.match(/Место:\s*([^·]+)/i);
  const mType = srcTxt.match(/Тип:\s*([^·]+)/i);
  const mRaw = srcTxt.match(/Урон:\s*(\d+)/i);
  const mHits = srcTxt.match(/попаданий:\s*(\d+)/i);

  const subParts = [mSrc?.[1]?.trim(), mLoc?.[1]?.trim(), mType?.[1]?.trim()].filter(Boolean);

  if (isHorde) {
    const outEl = card.querySelector(":scope > .roll-outcome");
    const outTxt = (outEl?.textContent || "").replace(/\s+/g, " ").trim();
    const mLoss = outTxt.match(/[−-]\s*(\d+)\s*Магнитуд/i);
    const magLoss = mLoss ? Number(mLoss[1]) : 0;
    const magMeta = metas.find(m => /Магнитуда:/i.test(m.textContent || ""));
    const magTxt = (magMeta?.textContent || "").replace(/\s+/g, " ").trim();
    const mMag = magTxt.match(/Магнитуда:\s*(\d+)\s*→\s*(\d+)/i);
    const kind = magLoss > 0 ? "fail" : "ok";

    const hero = buildHeroBand({
      iconSrc: resolveChatIcon({ cat: "attack", title: magLoss > 0 ? "урон" : "броня" }),
      title: titleRaw,
      subtitleHtml: esc(subParts.join(" · ") || srcTxt),
      dialMain: magLoss > 0 ? `−${magLoss}` : "0",
      dialSub: magLoss > 0 ? "МАГН." : "ПОГЛ.",
      needleVal: Math.min(100, magLoss * 5),
      kind
    });
    if (headWrap) headWrap.replaceWith(hero); else card.prepend(hero);

    const well = buildResultWell(
      { kind, isSuccess: kind === "ok", isFailure: kind === "fail", stamp: magLoss > 0 ? `МАГН. −${magLoss}` : "ПОГЛОЩЁН" },
      {
        rollVal: mHits ? `×${mHits[1]}` : (mRaw ? mRaw[1] : (magLoss > 0 ? String(magLoss) : "0")),
        lozTip: mHits ? `Попаданий в залпе: ${mHits[1]}` : (mRaw ? `Исходный урон: ${mRaw[1]}` : "Урон по Орде"),
        rightLabel: "МАГН.",
        rightVal: mMag ? `${mMag[1]}→${mMag[2]}` : ""
      }
    );
    hero.after(well);

    if (srcMeta) srcMeta.classList.add("wh-vx-sr-redundant");
    if (magMeta) magMeta.classList.add("wh-vx-sr-redundant");
    if (outEl) outEl.classList.add("wh-vx-sr-redundant");

    // Сворачиваем длинные списки попаданий (>4) и памятки о страхе/огне Орды
    const hitLines = [...card.querySelectorAll(":scope > .roll-hit-line")];
    if (hitLines.length > 4) {
      const det = document.createElement("details");
      det.className = "wh-vx-fold";
      det.innerHTML = `<summary><span>попадания залпа</span><em>${hitLines.length}</em></summary>`;
      hitLines[0].before(det);
      for (const hl of hitLines) det.append(hl);
    }
    const extraNotes = [...card.querySelectorAll(":scope > .roll-threshold")].filter(n => !/уничтожена|сломлена/i.test(n.textContent || ""));
    if (extraNotes.length) {
      const det = document.createElement("details");
      det.className = "wh-vx-fold";
      det.innerHTML = `<summary><span>правила орды</span><em>${extraNotes.length}</em></summary>`;
      for (const n of extraNotes) det.append(n);
      card.append(det);
    }
    organizeActionButtons(card);
    return;
  }

  // Персонаж / демон / существо (apply-character.mjs)
  const dmgSec = card.querySelector(":scope > .roll-damage-section");
  const absEl = card.querySelector(":scope > .dmg-absorption-detail");
  const critBlock = card.querySelector(":scope > .dmg-critical-block");
  const shieldNote = [...card.querySelectorAll(":scope > .roll-threshold")].find(n => /щит/i.test(n.textContent || ""));

  const piercedTxt = dmgSec?.querySelector(".roll-hit-dmg")?.textContent?.trim() || "";
  const pierced = /^\d+$/.test(piercedTxt) ? Number(piercedTxt) : 0;
  const secMetaEl = dmgSec?.querySelector(".roll-damage-meta");
  const secMetaTxt = (secMetaEl?.textContent || "").replace(/\s+/g, " ").trim();
  const mWounds = secMetaTxt.match(/Раны:\s*(-?\d+)\s*→\s*(-?\d+)/i);
  const hasAblative = /абл[ая]тив/i.test(secMetaTxt);
  const ablativeOnly = hasAblative && !mWounds && /настоящие раны не тронуты/i.test(secMetaTxt);
  const ablativeDetailTxt = hasAblative
    ? secMetaTxt.replace(/\s*Раны:\s*-?\d+\s*→\s*-?\d+.*$/i, "").replace(/\s*Настоящие Раны не тронуты.*$/i, "").trim()
    : "";
  const kind = ablativeOnly ? "warn" : (pierced > 0 ? (critBlock ? "fumble" : "fail") : "ok");

  const hero = buildHeroBand({
    iconSrc: resolveChatIcon({ cat: (pierced > 0 && !ablativeOnly) ? "attack" : "shield", title: (pierced > 0 && !ablativeOnly) ? "раны урон" : "броня" }),
    title: titleRaw,
    subtitleHtml: esc(subParts.join(" · ")),
    dialMain: pierced > 0 ? `−${pierced}` : "0",
    dialSub: ablativeOnly ? "АБЛ." : (pierced > 0 ? "РАН" : "ПОГЛ."),
    needleVal: Math.min(100, pierced * 4),
    kind
  });
  if (headWrap) headWrap.replaceWith(hero); else card.prepend(hero);

  const well = buildResultWell(
    {
      kind,
      isSuccess: kind === "ok",
      isFailure: kind === "fail" || kind === "fumble",
      stamp: critBlock
        ? `КРИТ · −${pierced}`
        : (ablativeOnly ? `АБЛ. −${pierced}` : (pierced > 0 ? `ПРОБИТО −${pierced}` : "ПОГЛОЩЁН"))
    },
    {
      rollVal: mRaw ? mRaw[1] : String(pierced),
      lozTip: mRaw ? `Исходный урон: ${mRaw[1]}` : "Урон",
      centerSub: ablativeOnly
        ? "Аблативные раны приняли удар · Раны целы"
        : (hasAblative ? `Абл. часть снята · ${mLoc?.[1]?.trim() || ""}`.replace(/\s*·\s*$/, "") : (mLoc?.[1]?.trim() || "")),
      rightLabel: (mWounds || ablativeOnly) ? "РАНЫ" : "ИТОГ",
      rightVal: ablativeOnly ? "целы" : (mWounds ? `${mWounds[1]}→${mWounds[2]}` : (pierced > 0 ? `−${pierced}` : "0"))
    }
  );
  hero.after(well);
  let afterWellNode = well;
  if (hasAblative && ablativeDetailTxt) {
    const ablBanner = document.createElement("div");
    ablBanner.className = "roll-wprop-note wh-vx-abl-note";
    ablBanner.textContent = ablativeDetailTxt + (ablativeOnly ? " · Настоящие Раны не тронуты" : "");
    well.after(ablBanner);
    afterWellNode = ablBanner;
  }

  if (srcMeta) srcMeta.classList.add("wh-vx-sr-redundant");
  if (dmgSec) dmgSec.classList.add("wh-vx-sr-redundant");

  // Прячем формулу AP − Pen + T.b в «из чего сложилось»
  const foldItems = [shieldNote, absEl].filter(Boolean);
  if (foldItems.length) {
    const det = document.createElement("details");
    det.className = "wh-vx-fold";
    det.innerHTML = `<summary><span>из чего сложилось</span><em>броня · поглощение</em></summary>`;
    for (const f of foldItems) det.append(f);
    afterWellNode.after(det);
  }

  // Критический блок оставляем видимым, длинный текст крита — клик-раскрытие
  if (critBlock) {
    const critEff = critBlock.querySelector(".roll-crit-effect");
    if (critEff && (critEff.textContent || "").trim().length > 90 && !critEff.classList.contains("cc-clamp")) {
      critEff.classList.add("cc-clamp");
      critEff.dataset.tooltip = "Нажмите, чтобы раскрыть";
      critEff.addEventListener("click", () => critEff.classList.toggle("is-open"));
    }
  }
  organizeActionButtons(card);
}
