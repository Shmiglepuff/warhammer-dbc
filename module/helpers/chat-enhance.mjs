// module/helpers/chat-enhance.mjs
// ═══════════════════════════════════════════════════════════════════════════
//  Визуальная переработка чат-сообщений Warhammer DBC (Imperial Vox-Log).
//  Чистый слой L1: классификация карточек, парсер телеметрии щитов (включая
//  старые сообщения из истории) и инъекция портрета/бейджа в .message-header.
// ═══════════════════════════════════════════════════════════════════════════

import { esc } from "./html.mjs";

export const CHAT_CATEGORIES = Object.freeze({
  shield:       { key: "shield",       label: "ЩИТ",          icon: "fa-shield-halved" },
  noosphere:    { key: "noosphere",    label: "НООСФЕРА",     icon: "fa-wifi" },
  psy:          { key: "psy",          label: "ПСИ",          icon: "fa-eye" },
  tech:         { key: "tech",         label: "ТЕХ",          icon: "fa-gears" },
  apothecarion: { key: "apothecarion", label: "АПОТЕКАРИОН",  icon: "fa-dna" },
  night:        { key: "night",        label: "НОЧЬ",         icon: "fa-moon" },
  attack:       { key: "attack",       label: "БОЙ",          icon: "fa-crosshairs" },
  roll:         { key: "roll",         label: "ТЕСТ",         icon: "fa-dice-d20" },
  rp:           { key: "rp",           label: "ВОКС",         icon: "fa-tower-broadcast" }
});

const RE_NOOSPHERE = /ноосфер|инфозрен|инфо-?реч|инфогражден|электу-?индуктор|скрапкод|техзорцизм|нумерик|взлом\s+когитатор|кибер-?взлом|вокс-?канал/i;
const RE_APOTHECARION = /апотекарион|рубикон\s+примарис|прогеноид|культивац|генн\w+\s+свод|ферм\w+\s+геносем/i;
const RE_PSY = /психосил|манифест|феномен|угроз\w*\s+варп|псайкер|отринуть\s+ведьм/i;
const RE_TECH = /техночуд|славослов|компенсатор|потенциа|когници/i;
const RE_NIGHT = /ужас\s+сцен|приговор|повелител\w*\s+ноч|убить\s+свет|liber\s+noctis/i;

/**
 * Классифицирует чат-сообщение по его содержимому (работает в Node и в DOM).
 * @returns {{ cat: string, label: string, icon: string, tone: string }}
 */
export function classifyChatContent({ html = "", text = "", classes = [] } = {}) {
  const h = String(html || "");
  const t = String(text || "");
  const clsStr = Array.isArray(classes) ? classes.join(" ") : String(classes || "");

  let cat = "rp";
  let tone = "neutral";

  if (/wh-shield-msg/i.test(h) || /wh-shield-msg/i.test(clsStr)) {
    cat = "shield";
    if (/shield-msg-active|shield-msg-absorbed/i.test(h)) tone = "ok";
    else if (/shield-msg-overload/i.test(h)) tone = "warn";
    else if (/shield-msg-fail/i.test(h)) tone = "fail";
    else if (/shield-msg-repair/i.test(h)) tone = "info";
    else tone = "off";
  } else if (/wh-cog-hackmsg/i.test(h) || RE_NOOSPHERE.test(t)) {
    cat = "noosphere";
    if (/wh-cog-hackmsg\s+ok|is-ok|успех|успешн/i.test(h + " " + t)) tone = "ok";
    else if (/wh-cog-hackmsg\s+bad|is-fail|провал|тревог|отражен/i.test(h + " " + t)) tone = "fail";
    else tone = "info";
  } else if (RE_APOTHECARION.test(t) || /shx-apo-chat/i.test(h)) {
    cat = "apothecarion";
    if (/tone-ok|успех|триумф/i.test(h + " " + t)) tone = "ok";
    else if (/tone-bad|смерт|провал|сбой/i.test(h + " " + t)) tone = "fail";
    else tone = "info";
  } else if (/nl-card/i.test(h) || RE_NIGHT.test(t)) {
    cat = "night";
    tone = "night";
  } else if (/data-is-psy="1"|psy-phenomenon|psy-peril/i.test(h) || RE_PSY.test(t)) {
    cat = "psy";
    tone = /psy-peril|is-fumble|is-fail/i.test(h) ? "fail" : (/is-crit/i.test(h) ? "crit" : "psy");
  } else if (/wh-ico-cog|data-is-anima|data-tech-id/i.test(h) || RE_TECH.test(t)) {
    cat = "tech";
    tone = /is-fail|is-fumble/i.test(h) ? "fail" : (/is-ok|is-crit/i.test(h) ? "ok" : "warn");
  } else if (/roll-damage-section|wh-dodge-btn|wh-apply-dmg-btn|data-attack/i.test(h)) {
    cat = "attack";
    tone = "attack";
  } else if (/wh-roll-result/i.test(h)) {
    cat = "roll";
    tone = "neutral";
  }

  // Тон исхода из компакт-карточки имеет высший приоритет для бросков.
  if (/\bis-fumble\b|roll-crit-fail/i.test(h)) tone = "fumble";
  else if (/\bis-crit\b|roll-crit-success/i.test(h)) tone = "crit";
  else if (/\bis-fail\b/i.test(h)) tone = "fail";
  else if (/\bis-warn\b/i.test(h)) tone = "warn";
  else if (/\bis-ok\b/i.test(h)) tone = "ok";

  const meta = CHAT_CATEGORIES[cat] || CHAT_CATEGORIES.rp;
  return { cat: meta.key, label: meta.label, icon: meta.icon, tone };
}

/**
 * Разбирает текст сообщения силового щита в структурированные чипы телеметрии
 * (работает и со старыми сообщениями в истории чата, и с новыми).
 */
export function parseShieldTelemetry(bodyText = "", cssClass = "") {
  const txt = String(bodyText || "").replace(/\s+/g, " ").trim();
  const chips = [];

  const mRating = txt.match(/рейтинг(?:е)?\s*[:—-]?\s*(1[–-]\d+|\d+)/i)
    || txt.match(/особый\s+рейтинг\s*:\s*([^.)]+)/i);
  if (mRating) chips.push({ kind: "rating", icon: "fa-shield-halved", label: "Рейтинг", value: mRating[1].trim() });

  const mOv = txt.match(/перегрузк[аи]\s*[:—-]?\s*(1[–-]\d+|\d+)/i);
  if (mOv) chips.push({ kind: "overload", icon: "fa-bolt", label: "Перегрузка", value: mOv[1].trim() });
  else if (/без\s+перегрузки/i.test(txt)) chips.push({ kind: "safe", icon: "fa-check", label: "Перегрузка", value: "нет" });

  const mType = txt.match(/Тип\s*:\s*([^.,|]+)/i);
  if (mType) chips.push({ kind: "type", icon: "fa-circle-dot", label: "Тип", value: mType[1].trim() });

  const mNat = txt.match(/Природа\s*:\s*([^.,|]+)/i);
  if (mNat) chips.push({ kind: "nature", icon: /чарод/i.test(mNat[1]) ? "fa-wand-magic-sparkles" : "fa-microchip", label: "Природа", value: mNat[1].trim() });

  let statusTag = "СТАТУС";
  let statusTone = "off";
  if (/shield-msg-active/i.test(cssClass))        { statusTag = "АКТИВЕН";    statusTone = "ok"; }
  else if (/shield-msg-absorbed/i.test(cssClass)) { statusTag = "ПОГЛОЩЕНО";  statusTone = "ok"; }
  else if (/shield-msg-overload/i.test(cssClass)) { statusTag = "ПЕРЕГРУЗКА"; statusTone = "warn"; }
  else if (/shield-msg-fail/i.test(cssClass))     { statusTag = "ПРОБИТ";     statusTone = "fail"; }
  else if (/shield-msg-repair/i.test(cssClass))   { statusTag = "ВОССТАНОВЛ."; statusTone = "info"; }
  else if (/shield-msg-off/i.test(cssClass))      { statusTag = "ОТКЛЮЧЁН";   statusTone = "off"; }

  return { chips, statusTag, statusTone };
}

function resolveSpeakerPortrait(message) {
  try {
    const sp = message?.speaker || {};
    if (sp.token && sp.scene) {
      const sc = globalThis.game?.scenes?.get?.(sp.scene);
      const tok = sc?.tokens?.get?.(sp.token);
      const img = tok?.actor?.img || tok?.texture?.src;
      if (img && !/mystery-man\.svg$/i.test(img)) return img;
    }
    if (sp.actor) {
      const actor = globalThis.game?.actors?.get?.(sp.actor);
      if (actor?.img && !/mystery-man\.svg$/i.test(actor.img)) return actor.img;
    }
    const avatar = message?.author?.avatar;
    if (avatar && !/mystery-man\.svg$/i.test(avatar)) return avatar;
  } catch { /* безопасно вне Foundry */ }
  return "";
}

function upgradeShieldCard(shieldEl) {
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

  if (headerEl && !headerEl.querySelector(".wh-vx-sh-pill")) {
    const beacon = document.createElement("span");
    beacon.className = `wh-vx-beacon is-${statusTone}`;
    headerEl.prepend(beacon);

    const pill = document.createElement("span");
    pill.className = `wh-vx-sh-pill is-${statusTone}`;
    pill.textContent = statusTag;
    headerEl.append(pill);
  }

  if (chips.length && !shieldEl.querySelector(".wh-vx-chips")) {
    const rail = document.createElement("div");
    rail.className = "wh-vx-chips";
    rail.innerHTML = chips.map(c =>
      `<span class="wh-vx-chip is-${esc(c.kind)}"><i class="fa-solid ${esc(c.icon)}"></i><small>${esc(c.label)}</small><b>${esc(c.value)}</b></span>`
    ).join("");
    // Если тело — просто стандартная фраза перечисления тех же параметров, сворачиваем дублирование.
    const bodyTxt = (bodyEl?.textContent || "").trim();
    const isBoilerplate = bodyEl && !bodyEl.querySelector(".roll-dice, .dice-roll, button")
      && (/выключен/i.test(bodyTxt) || /рейтинг\s+1[–-]\d+.*Тип:/i.test(bodyTxt));
    if (isBoilerplate && /рейтинг\s+1[–-]\d+/i.test(bodyTxt)) {
      bodyEl.classList.add("wh-vx-sr-redundant");
    }
    if (nameEl) nameEl.after(rail);
    else if (bodyEl) bodyEl.before(rail);
    else shieldEl.append(rail);
  }

  if (statsEl && chips.length >= 2) {
    statsEl.classList.add("wh-vx-sr-redundant");
  }
}

/**
 * Визуальное улучшение DOM-узла чат-сообщения (.chat-message).
 * Идемпотентно — безопасно вызывать при каждом renderChatMessageHTML.
 */
export function enhanceChatMessage(root, message = null) {
  if (!root || typeof root.querySelector !== "function") return;
  if (root.dataset.whVx === "1") return;
  root.dataset.whVx = "1";

  const content = root.querySelector(".message-content");
  const info = classifyChatContent({
    html: content?.innerHTML || "",
    text: content?.textContent || "",
    classes: [...root.classList]
  });

  root.classList.add("wh-vx-msg");
  root.dataset.whCat = info.cat;
  root.dataset.whTone = info.tone;

  // 1. Шапка сообщения: портрет-медальон и бейдж категории.
  const header = root.querySelector(".message-header");
  const sender = header?.querySelector(".message-sender");
  if (header && sender && !header.querySelector(".wh-vx-ava")) {
    const imgUrl = resolveSpeakerPortrait(message);
    const ava = document.createElement("span");
    ava.className = `wh-vx-ava${imgUrl ? " has-img" : ""}`;
    ava.innerHTML = imgUrl
      ? `<img src="${esc(imgUrl)}" alt="" loading="lazy" decoding="async"/>`
      : `<i class="fa-solid ${esc(info.icon)}"></i>`;
    sender.before(ava);
  }
  if (header && sender && !header.querySelector(".wh-vx-cat")) {
    const badge = document.createElement("span");
    badge.className = "wh-vx-cat";
    badge.innerHTML = `<i class="fa-solid ${esc(info.icon)}"></i><span>${esc(info.label)}</span>`;
    sender.after(badge);
  }

  // 2. Карточки силовых щитов (новые и старые в истории чата).
  for (const sh of root.querySelectorAll(".wh-shield-msg")) {
    upgradeShieldCard(sh);
  }

  // 3. Информационные карточки .wh-roll-result без кубиков (Инфозрение, Инфо-речь, уведомления).
  for (const rr of root.querySelectorAll(".wh-roll-result")) {
    const hasDice = Boolean(rr.querySelector(".cc-dice, .roll-dice, .roll-statline, .roll-damage-section"));
    if (!hasDice) rr.classList.add("wh-vx-info");
  }
}
