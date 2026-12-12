// module/helpers/chat-enhance.mjs
// ═══════════════════════════════════════════════════════════════════════════
//  Warhammer DBC — Единая система отображения чата (Imperial Vox-Log v4).
//  Минимум HTML-обвязки, максимум живописных ассетов Rogue Trader (9-slice
//  панель, зубчатый циферблат, гранёный ромб степеней, утопленный лоток и
//  кованые кнопки) для ВСЕХ типов сообщений в чате:
//   • Боевые атаки оружием / техникой / кораблями
//   • Тесты навыков, характеристик, реакций и способностей
//   • Психосилы, Феномены и Угрозы Варпа
//   • Техночудеса, Ноосфера и Кибер-взлом
//   • Вера, Молитвы, Чудеса, Очки Судьбы / Бесчестия / Боли (.wh-dp-card)
//   • Повелители Ночи / Liber Noctis (.nl-card и .wh-nl-card)
//   • Силовые щиты (.wh-shield-msg)
//   • Апотекарион Астартес (.shx-apo-chat) и Крафт (.wh-craft-msg)
//   • Обычные броски Foundry (/r), скрытые броски ГМа и RP / Вокс-сообщения
// ═══════════════════════════════════════════════════════════════════════════

import { esc } from "./html.mjs";
import { resolveChatIcon } from "./hud-icons.mjs";

export const CHAT_CATEGORIES = Object.freeze({
  shield:       { key: "shield",       label: "ЩИТ",          icon: "fa-shield-halved" },
  noosphere:    { key: "noosphere",    label: "НООСФЕРА",     icon: "fa-wifi" },
  psy:          { key: "psy",          label: "ПСИ",          icon: "fa-eye" },
  tech:         { key: "tech",         label: "ТЕХ",          icon: "fa-gears" },
  apothecarion: { key: "apothecarion", label: "АПОТЕКАРИОН",  icon: "fa-dna" },
  night:        { key: "night",        label: "НОЧЬ",         icon: "fa-moon" },
  faith:        { key: "faith",        label: "ВЕРА",         icon: "fa-sun" },
  craft:        { key: "craft",        label: "КРАФТ",        icon: "fa-hammer" },
  ship:         { key: "ship",         label: "ФЛОТ",         icon: "fa-rocket" },
  attack:       { key: "attack",       label: "БОЙ",          icon: "fa-crosshairs" },
  system:       { key: "system",       label: "СИСТЕМА",      icon: "fa-microchip" },
  roll:         { key: "roll",         label: "ТЕСТ",         icon: "fa-dice-d20" },
  rp:           { key: "rp",           label: "ВОКС",         icon: "fa-tower-broadcast" }
});

const RE_SYSTEM = /автообновлени[а-яё]*\s+мира|версия\s+системы|синхронизаци[а-яё]*\s+актёров|миграци[а-яё]*\s+систем/i;
const RE_NOOSPHERE = /ноосфер|инфозрен|инфо-?реч|инфогражден|электу-?индуктор|скрапкод|техзорцизм|нумерик|взлом\s+когитатор|кибер-?взлом|вокс-?канал/i;
const RE_APOTHECARION = /апотекарион|рубикон\s+примарис|прогеноид|культивац|генн[а-яё]+\s+свод|ферм[а-яё]+\s+геносем|очистка\s+и\s+стабилизац/i;
const RE_PSY = /психосил|манифест|феномен|угроз[а-яё]*\s+варп|псайкер|отринуть\s+ведьм/i;
const RE_TECH = /техночуд|славослов|компенсатор|потенциа|когници/i;
const RE_NIGHT = /ужас\s+сцен|приговор|повелител[а-яё]*\s+ноч|убить\s+свет|liber\s+noctis|трата\s+ужаса|вокс-визг/i;
const RE_FAITH = /очки\s+судьбы|очки\s+бесчестия|очки\s+боли|мёртвое\s+могущество|молитв|чудо\s+веры|отпущение|очищение|несгибаемый\s+дух|притязание\s+/i;
const RE_SHIP = /прочност[а-яё]*\s+корабл|пустотн[а-яё]*\s+щит|макробатаре|торпедн|корабельн[а-яё]+\s+оруд/i;

const LEADING_EMOJI_RE = /^(?:[\u2600-\u27BF\uFE0F\u200D]|[\uD83C-\uDBFF][\uDC00-\uDFFF]|[⚜✦⚡👁⚙☣⚔🛡📜🏳✨🔥💀🩸🌙]+|\s)+/u;

function cleanTitle(raw) {
  const s = String(raw || "").replace(/\s+/g, " ").trim();
  const stripped = s.replace(LEADING_EMOJI_RE, "").trim();
  return stripped || s;
}

function stripSpeakerSuffix(rawTitle, message) {
  const title = cleanTitle(rawTitle);
  const senderName = String(message?.speaker?.alias || resolveSpeakerActor(message)?.name || "").trim();
  if (!senderName || title.length <= senderName.length + 2) return title;
  if (title.toLowerCase().endsWith(senderName.toLowerCase())) {
    const trimmed = title.slice(0, title.length - senderName.length).replace(/\s*[—–:-]+\s*$/, "").trim();
    if (trimmed.length >= 2) return trimmed;
  }
  return title;
}

function makeDialRingSvg() {
  return `<svg class="wh-vx-dial-svg" viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <circle class="wh-vx-dial-rim-glow" cx="32" cy="32" r="21.5"/>
    <circle class="wh-vx-dial-rim" cx="32" cy="32" r="21.5"/>
  </svg>`;
}

function resolveSpeakerActor(message) {
  try {
    const sp = message?.speaker || {};
    if (sp.token && sp.scene) {
      const sc = globalThis.game?.scenes?.get?.(sp.scene);
      const tok = sc?.tokens?.get?.(sp.token);
      if (tok?.actor) return tok.actor;
    }
    if (sp.actor) return globalThis.game?.actors?.get?.(sp.actor) || null;
  } catch { /* безопасно вне Foundry */ }
  return null;
}

const STOCK_TOKEN_RE = /(?:^|\/)(?:icons\/svg\/|mystery-man|steve\.svg)/i;

function isCustomVisualSrc(src) {
  const s = String(src || "").trim();
  return Boolean(s && !STOCK_TOKEN_RE.test(s) && !/assets\/item-icons\/.*\.svg$/i.test(s));
}

/**
 * Возвращает путь к портрету (или текстуре токена) говорящего персонажа для окна в карточке чата.
 * Приоритет: портрет актёра (чистая картинка без круглой рамки и пустых углов) → текстура токена на сцене → prototypeToken.
 */
export function resolveSpeakerTokenImage(message, { actorName = "", gameRef = globalThis.game, canvasRef = globalThis.canvas } = {}) {
  try {
    const sp = message?.speaker || {};
    const scenes = gameRef?.scenes;
    const actors = gameRef?.actors;
    const portraits = [];
    const tokens = [];

    if (sp.token) {
      const sc = (sp.scene && scenes?.get?.(sp.scene)) || scenes?.active || null;
      const tokDoc = sc?.tokens?.get?.(sp.token) || canvasRef?.tokens?.get?.(sp.token)?.document || null;
      if (tokDoc) {
        if (tokDoc.actor?.img) portraits.push(tokDoc.actor.img);
        tokens.push(tokDoc.texture?.src, tokDoc.actor?.prototypeToken?.texture?.src);
      }
    }

    let actor = (sp.actor && actors?.get?.(sp.actor)) || null;
    if (!actor && actors?.find) {
      const normActor = actorName ? actorName.trim().toLowerCase() : "";
      const normAlias = sp.alias ? String(sp.alias).trim().toLowerCase() : "";
      if (normActor) {
        actor = actors.find(a => String(a?.name || "").trim().toLowerCase() === normActor) || null;
      }
      if (!actor && normAlias && normAlias !== normActor) {
        actor = actors.find(a => String(a?.name || "").trim().toLowerCase() === normAlias) || null;
      }
    }

    if (actor) {
      if (actor.img) portraits.push(actor.img);
    }

    // Быстрый выход: если уже найден пользовательский портрет, не сканируем токены сцены.
    for (const src of portraits) {
      if (isCustomVisualSrc(src)) return String(src).trim();
    }

    if (actor) {
      const sceneTok = scenes?.active?.tokens?.find?.(t => t.actorId === actor.id);
      if (sceneTok?.texture?.src) tokens.push(sceneTok.texture.src);
      tokens.push(actor.prototypeToken?.texture?.src);
    }

    for (const src of tokens) {
      if (isCustomVisualSrc(src)) return String(src).trim();
    }
  } catch { /* безопасно вне Foundry */ }
  return null;
}

function resolveCardIcon(card, message, cat, titleText = "") {
  let rawImg = "";
  let matchedItem = null;
  let actor = null;
  try {
    const headImg = card?.querySelector?.(".roll-header img, header img");
    if (headImg?.getAttribute("src")) rawImg = headImg.getAttribute("src");
    actor = resolveSpeakerActor(message);
    const title = cleanTitle(titleText || card?.querySelector?.(".roll-header, header")?.textContent || "");
    if (actor?.items && title) {
      const cleaned = title
        .replace(/^(?:атака|выстрел|удар|психосила|техночудо|тест|бросок)\s*[:—–-]\s*/i, "")
        .replace(/\s*\([^)]*\)\s*$/, "")
        .trim()
        .toLowerCase();
      if (cleaned.length >= 2) {
        for (const it of actor.items) {
          const nm = String(it?.name || "").trim().toLowerCase();
          if (!nm) continue;
          const parts = nm.split("/").map(s => s.trim()).filter(Boolean);
          if (nm === cleaned || parts.includes(cleaned) || cleaned.includes(nm) || parts.some(p => p.length >= 3 && cleaned.includes(p))) {
            matchedItem = it;
            if (!rawImg && it.img) rawImg = it.img;
            break;
          }
        }
      }
    }
  } catch { /* безопасно вне Foundry */ }

  const isWeaponAttack = matchedItem?.type === "weapon" || cat === "attack" || cat === "ship";
  const isPowerOrSpecial = cat === "shield" || cat === "system" || cat === "apothecarion"
    || Boolean(card?.classList?.contains?.("wh-tech-cast-card"))
    || Boolean(card?.querySelector?.(".psy-phenomenon, .psy-peril, .wh-psy-chips, .psy-chips, .wh-psy-interfere-btn, [data-is-psy='1']"));

  // Для бросков навыков, характеристик, реакций и общих тестов — показываем токен персонажа вместо шаблонной иконки навыка.
  if (!isWeaponAttack && !isPowerOrSpecial && !isCustomVisualSrc(rawImg)) {
    const tokenImg = resolveSpeakerTokenImage(message);
    if (tokenImg) return { src: tokenImg, isToken: true };
  }

  return {
    src: resolveChatIcon({
      cat,
      title: titleText || card?.querySelector?.(".roll-header, header")?.textContent || "",
      rawImg,
      weapon: matchedItem?.type === "weapon" ? matchedItem : null,
      actor
    }),
    isToken: false
  };
}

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

  if (/wh-shield-msg|wh-shield-roll/i.test(h) || /wh-shield-msg|wh-shield-roll/i.test(clsStr)) {
    cat = "shield";
    if (/shield-msg-active|shield-msg-absorbed|roll-success/i.test(h)) tone = "ok";
    else if (/shield-msg-overload|roll-warning/i.test(h)) tone = "warn";
    else if (/shield-msg-fail|roll-failure/i.test(h)) tone = "fail";
    else if (/shield-msg-repair/i.test(h)) tone = "info";
    else tone = "off";
  } else if (RE_SYSTEM.test(t)) {
    cat = "system";
    tone = "info";
  } else if (/wh-cog-hackmsg/i.test(h) || RE_NOOSPHERE.test(t)) {
    cat = "noosphere";
    if (/wh-cog-hackmsg\s+ok|is-ok|успех|успешн/i.test(h + " " + t)) tone = "ok";
    else if (/wh-cog-hackmsg\s+bad|is-fail|провал|тревог|отражен/i.test(h + " " + t)) tone = "fail";
    else tone = "info";
  } else if (RE_APOTHECARION.test(t) || /shx-apo-chat/i.test(h)) {
    cat = "apothecarion";
    if (/tone-ok|успех|успешн|подтвержден|триумф/i.test(h + " " + t)) tone = "ok";
    else if (/tone-bad|смерт|провал|сбой|отторж/i.test(h + " " + t)) tone = "fail";
    else tone = "info";
  } else if (/wh-craft-msg/i.test(h)) {
    cat = "craft";
    tone = /wh-craft-msg-sum\s+fail|провал/i.test(h) ? "fail" : (/wh-craft-msg-sum\s+ok|успех/i.test(h) ? "ok" : "warn");
  } else if (/nl-card|wh-nl-card/i.test(h) || RE_NIGHT.test(t)) {
    cat = "night";
    tone = /class="bad"|провал/i.test(h) ? "fail" : "night";
  } else if (/data-is-psy="1"|psy-phenomenon|psy-peril/i.test(h) || RE_PSY.test(t)) {
    cat = "psy";
    tone = /psy-peril|is-fumble|is-fail/i.test(h) ? "fail" : (/is-crit/i.test(h) ? "crit" : "psy");
  } else if (/wh-ico-cog|data-is-anima|data-tech-id/i.test(h) || RE_TECH.test(t)) {
    cat = "tech";
    tone = /is-fail|is-fumble/i.test(h) ? "fail" : (/is-ok|is-crit/i.test(h) ? "ok" : "warn");
  } else if (/wh-path-card|wh-poss-card|wh-veil-chat|wh-warp-card/i.test(h)) {
    cat = "psy";
    if (/\blost\b|\bbad\b|roll-fail|wv-tier-3|wv-tier-4|провал/i.test(h + " " + t)) tone = "fail";
    else if (/wv-tier-2/i.test(h)) tone = "warn";
    else if (/\bok\b|roll-success|успех/i.test(h + " " + t)) tone = "ok";
    else tone = "psy";
  } else if (/wh-tarot-reading/i.test(h)) {
    cat = "faith";
    tone = "warn";
  } else if (/wh-chat-card/i.test(h)) {
    cat = "ship";
    if (/\bbad\b|провал/i.test(h + " " + t)) tone = "fail";
    else if (/успех/i.test(t)) tone = "ok";
    else tone = "warn";
  } else if (/dmg-absorption-detail/i.test(h) || /^(?:урон|залп)\s*→/i.test(t.trim())) {
    cat = "attack";
    tone = /roll-hit-dmg-bad|roll-failure|dmg-critical-block/i.test(h) ? "fail" : "ok";
  } else if (/wh-dp-card|wh-leng-card/i.test(h) || RE_FAITH.test(t)) {
    cat = "faith";
    tone = /провал/i.test(t) ? "fail" : "warn";
  } else if (/wh-ship-dmg-btn|wh-ship-vs-btn/i.test(h) || RE_SHIP.test(t)) {
    cat = "ship";
    tone = "attack";
  } else if (/roll-damage-section|wh-dodge-btn|wh-apply-dmg-btn|data-attack/i.test(h)) {
    cat = "attack";
    tone = "attack";
  } else if (/wh-roll-result|dice-roll|cc-hidden/i.test(h)) {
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
 * Разбирает результат броска и степени успеха/провала для ромба степеней и вердикта 40k.
 * Работает как по тексту исхода, так и с математическим фоллбэком по `rollVal` и `targetVal`.
 */
export function parseRollVerdict({ outcomeText = "", rollVal = null, targetVal = null, classes = "" } = {}) {
  const txt = String(outcomeText || "").replace(/\s+/g, " ").trim();
  const cls = Array.isArray(classes) ? classes.join(" ") : String(classes || "");

  let kind = "neutral";
  const hasClsOk = /\bis-ok\b|roll-success|\bok\b/i.test(cls);
  const hasClsFail = /\bis-fail\b|roll-failure|\bbad\b/i.test(cls);
  if (/\bis-fumble\b|roll-crit-fail/i.test(cls)) kind = "fumble";
  else if (/\bis-crit\b|roll-crit-success/i.test(cls)) kind = "crit";
  else if (hasClsFail && !hasClsOk) kind = "fail";
  else if (/\bis-warn\b|roll-warning/i.test(cls)) kind = "warn";
  else if (hasClsOk) kind = "ok";
  else if (/крит\.?\s*провал|катастроф/i.test(txt)) kind = "fumble";
  else if (/крит\.?\s*успех|триумф/i.test(txt)) kind = "crit";
  else if (/провал|недостаточно\s+успех|не\s+хватает|не\s+удалос|(?:^|[^а-яё])промах(?!ива)|отражен/i.test(txt)) kind = "fail";
  else if (/успешн|успех|попадани|засечено|восстановлено|передано/i.test(txt)) kind = "ok";

  let degrees = null;
  const degPatterns = [
    /(?:^|[^\d])(\d+)\s*(?:ст(?:епен(?:и|ья|ей|ь)?|еп\.?)|усп(?:ех(?:а|ов)?|\.)|пров(?:ал(?:а|ов)?|\.)|(?:су|сп)(?=$|[^а-яё])|dos\b|dof\b)/i,
    /[+-]\s*(\d+)\s*(?:су|сп|усп|ст\.?)/i,
    /(?:успех|провал|попадание|промах|засечено)[^0-9]{0,12}(\d+)\b/i
  ];
  for (const re of degPatterns) {
    const m = txt.match(re);
    if (m) {
      const n = parseInt(m[1], 10);
      if (Number.isFinite(n) && n >= 0 && n <= 40) { degrees = n; break; }
    }
  }

  const rNum = rollVal !== null && rollVal !== "" ? Number(rollVal) : NaN;
  const tNum = targetVal !== null && targetVal !== "" ? Number(targetVal) : NaN;
  if (degrees === null && Number.isFinite(rNum) && Number.isFinite(tNum) && kind !== "neutral") {
    const isOk = kind === "ok" || kind === "crit";
    const diffTens = isOk
      ? Math.floor((tNum - rNum) / 10)
      : Math.floor((rNum - tNum) / 10);
    degrees = Math.max(1, diffTens + 1);
  }

  const isSuccess = kind === "ok" || kind === "crit";
  const isFailure = kind === "fail" || kind === "fumble";

  const STAMP_MAP = {
    crit:    { stamp: "КРИТ. УСПЕХ", icon: "fa-crown" },
    ok:      { stamp: "УСПЕХ",       icon: "fa-check" },
    warn:    { stamp: "ВНИМАНИЕ",    icon: "fa-triangle-exclamation" },
    fail:    { stamp: "ПРОВАЛ",      icon: "fa-xmark" },
    fumble:  { stamp: "КРИТ. ПРОВАЛ", icon: "fa-skull" },
    neutral: { stamp: "РЕЗУЛЬТАТ",   icon: "fa-dice-d20" }
  };
  const meta = STAMP_MAP[kind] || STAMP_MAP.neutral;
  const degUnit = isFailure ? "СП" : "СУ";
  const degSign = isFailure ? "−" : "+";
  const degLabel = degrees !== null && degrees > 0 ? `${degSign}${degrees} ${degUnit}` : "";
  const pipCount = degrees !== null ? Math.min(8, Math.max(0, degrees)) : 0;
  const extraPips = degrees !== null && degrees > 8 ? degrees - 8 : 0;

  const stripped = txt
    .replace(/^[✓✔✕✖✗×✦★⚔🔥💀\u2600-\u27BF\uFE0F\u200D\s]+/u, "")
    .replace(/^(?:(?:крит(?:ическ[а-яё]*)?\.?\s*)?(?:успех|провал|попадание|промах|манифестация\s+удалась|психотест\s+провален|активировано|автоматическая\s+активация(?:\s*\(без\s+теста\))?|сбой|уклонение\s+(?:успешно|провалено)|парирование\s+(?:успешно|провалено)|вираж\s+(?:успешен|провален)|тест\s+(?:пройден|успешен|провален)|бросок\s+(?:успешен|провален)))\s*[:!—–-]*\s*/i, "")
    .replace(/^\(?\s*[+-]?\d+\s*(?:ст(?:епен(?:и|ья|ей|ь)?|еп\.?)\s*(?:успеха|провала)?|усп(?:ех(?:а|ов)?|\.)|пров(?:ал(?:а|ов)?|\.)|су|сп|dos|dof)\s*\)?\.?\s*/i, "")
    .replace(/^[:!—–·.,-]+\s*/, "")
    .replace(/^\(([^()]+)\)$/, "$1")
    .trim();

  let gaugePct = null;
  if (Number.isFinite(rNum) && Number.isFinite(tNum) && tNum > 0) {
    gaugePct = Math.max(4, Math.min(100, Math.round((rNum / Math.max(100, tNum)) * 100)));
  }

  return {
    kind, isSuccess, isFailure,
    stamp: meta.stamp, icon: meta.icon,
    degrees, degUnit, degLabel,
    pipCount, extraPips,
    extraNote: stripped,
    gaugePct
  };
}

/**
 * Разбирает текст сообщения силового щита в структурированные чипы телеметрии.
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
  if (/shield-msg-active/i.test(cssClass))        { statusTag = "АКТИВЕН";     statusTone = "ok"; }
  else if (/shield-msg-absorbed/i.test(cssClass)) { statusTag = "ПОГЛОЩЕНО";   statusTone = "ok"; }
  else if (/shield-msg-overload/i.test(cssClass)) { statusTag = "ПЕРЕГРУЗКА";  statusTone = "warn"; }
  else if (/shield-msg-fail/i.test(cssClass))     { statusTag = "ПРОБИТ";      statusTone = "fail"; }
  else if (/shield-msg-repair/i.test(cssClass))   { statusTag = "ВОССТАНОВЛ."; statusTone = "info"; }
  else if (/shield-msg-off/i.test(cssClass))      { statusTag = "ОТКЛЮЧЁН";    statusTone = "off"; }

  return { chips, statusTag, statusTone };
}

/** Собирает живописную Hero-шапку (иконка/токен в оправе + название/подзаголовок + опциональный зубчатый циферблат). */
function buildHeroBand({ iconSrc, isToken = false, title, subtitleHtml = "", dialMain = null, dialSub = "", needleVal = null, kind = "neutral", rightHtml = "" }) {
  const hero = document.createElement("div");
  const hasDial = dialMain !== null && dialMain !== "";
  hero.className = `wh-vx-hero${hasDial ? " has-dial" : ""}${rightHtml ? " has-right" : ""} is-${kind}`;
  const dialHtml = hasDial
    ? `<div class="wh-vx-dial-wrap is-${esc(kind)}">
        <span class="wh-vx-dial-inner">
          <b class="wh-vx-dial-val">${esc(dialMain)}</b>
          ${dialSub ? `<small class="wh-vx-dial-unit">${esc(dialSub)}</small>` : ""}
        </span>
        ${makeDialRingSvg()}
        <span class="wh-vx-dial-cog" aria-hidden="true"></span>
      </div>`
    : rightHtml;
  hero.innerHTML = `
    <span class="wh-vx-ico-box${isToken ? " is-token" : ""}"><img src="${esc(iconSrc)}" alt="" loading="lazy" decoding="async"/></span>
    <div class="wh-vx-hero-tx">
      <div class="wh-vx-hero-t">${esc(cleanTitle(title))}</div>
      ${subtitleHtml ? `<div class="wh-vx-hero-sub">${subtitleHtml}</div>` : ""}
    </div>
    ${dialHtml}
  `;
  return hero;
}

/** Собирает утопленный ауспекс-лоток результата: ромб значения слева · вердикт в центре гравировки · порог/итог справа. */
function buildResultWell(verdict, {
  rollVal = null,
  thrVal = null,
  locText = "",
  lozTip = "",
  rightLabel = "ПОРОГ",
  rightVal = null,
  centerSub = ""
} = {}) {
  const lozNum = rollVal !== null && rollVal !== ""
    ? String(rollVal)
    : (verdict.isSuccess ? "✓" : verdict.isFailure ? "✕" : "•");

  const rVal = rightVal !== null && rightVal !== "" ? String(rightVal) : (thrVal !== null && thrVal !== "" ? String(thrVal) : "");
  const subText = String(centerSub || locText || "").trim();
  const tip = lozTip || (rollVal === "АВТО" ? "Автоматический успех" : `Бросок d100: ${lozNum}`);
  const lozCls = lozNum.length >= 4 ? " is-word" : "";

  const well = document.createElement("div");
  well.className = `wh-vx-well is-roll is-${verdict.kind}`;
  well.innerHTML = `
    <span class="wh-vx-loz is-${esc(verdict.kind)}${lozCls}" data-tooltip="${esc(tip)}">
      <b>${esc(lozNum)}</b>
    </span>
    <div class="wh-vx-wmid">
      <span class="wh-vx-stamp">${esc(verdict.stamp)}</span>
      ${subText ? `<span class="wh-vx-wsub">${esc(subText)}</span>` : ""}
    </div>
    <div class="wh-vx-wright${rVal ? "" : " is-empty"}">
      ${rVal ? `<small>${esc(rightLabel)}</small><b>${esc(rVal)}</b>` : ""}
    </div>
  `;
  return well;
}

function dialPayloadFor(verdict, rollVal) {
  if (verdict?.degrees !== null && verdict?.degrees > 0 && verdict.kind !== "neutral") {
    return {
      dialMain: `${verdict.isFailure ? "−" : "+"}${verdict.degrees}`,
      dialSub: verdict.degUnit,
      needleVal: rollVal
    };
  }
  return { dialMain: rollVal, dialSub: "", needleVal: rollVal };
}

/** Разделяет тактические кнопки в .cc-acts на ряд защиты и полноширинные главные действия. */
function organizeActionButtons(card) {
  const acts = card.querySelector(":scope > .cc-acts");
  if (!acts || acts.dataset.whVxActs === "1") return;
  acts.dataset.whVxActs = "1";

  const btns = [...acts.querySelectorAll(":scope > button")];
  if (!btns.length) return;

  const isDefenseBtn = (b) => b.matches(".wh-dodge-btn, .wh-parry-btn, .wh-swerve-btn, .wh-psy-oppose-btn, .wh-psy-interfere-btn");
  const defBtns = btns.filter(isDefenseBtn);
  const mainBtns = btns.filter(b => !isDefenseBtn(b));

  for (const b of defBtns) b.classList.add("wh-vx-btn", "wh-vx-btn-def");
  for (const b of mainBtns) b.classList.add("wh-vx-btn", "wh-vx-btn-wide");

  // Если есть и защита, и основные кнопки — раскладываем защиту верхним рядом, основные — широкими ниже
  if (defBtns.length && mainBtns.length) {
    acts.classList.add("has-tiers");
    const defRow = document.createElement("div");
    defRow.className = "wh-vx-def-row";
    for (const b of defBtns) defRow.append(b);
    const wideCol = document.createElement("div");
    wideCol.className = "wh-vx-wide-col";
    for (const b of mainBtns) wideCol.append(b);
    acts.prepend(defRow);
    acts.append(wideCol);
  } else if (defBtns.length) {
    acts.classList.add("is-def-only");
  } else {
    acts.classList.add("is-wide-only");
  }

  if (!acts.previousElementSibling?.classList?.contains("wh-vx-acts-cap")) {
    const cap = document.createElement("div");
    cap.className = "wh-vx-acts-cap";
    cap.textContent = defBtns.length ? "ЗАЩИЩАЕТСЯ ВЫДЕЛЕННЫЙ ТОКЕН" : "ДЕЙСТВИЯ ПО ЦЕЛИ";
    acts.before(cap);
  }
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
function upgradeRollVerdict(card, message = null, cat = "roll") {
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

/** Единое оформление карточек Повелителей Ночи (.wh-nl-card — виджет/ужас/вокс-визг). */
function upgradeNightCard(nlEl) {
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
function upgradeFateCard(dpEl) {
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

/** Компактная карточка применённого урона персонажу или Орде (apply-character.mjs / apply-horde.mjs). */
function upgradeDamageAppliedCard(card) {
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

/** Единое оформление карточек Крафта и Био-лаборатории (.wh-craft-msg / .wh-bio-msg). */
function upgradeCraftCard(crEl) {
  if (!crEl || crEl.dataset.whVxCraft === "1") return;
  crEl.dataset.whVxCraft = "1";
  crEl.classList.add("wh-vx-craft");

  const head = crEl.querySelector(":scope > .wh-craft-msg-head");
  const whatLine = crEl.querySelector(":scope > .wh-bio-msg-what");
  const rollLine = crEl.querySelector(":scope > .wh-craft-msg-roll");
  const sumLine = crEl.querySelector(":scope > .wh-craft-msg-sum, :scope > .wh-bio-msg-out");
  const bioText = crEl.querySelector(":scope > .wh-bio-msg-text");
  const bioCycle = crEl.querySelector(":scope > .wh-bio-msg-cycle");
  const footLine = crEl.querySelector(":scope > .wh-craft-msg-foot");
  const title = cleanTitle(head?.textContent || "Мастерская");

  const rTxt = (rollLine?.textContent || "").replace(/\s+/g, " ");
  const m = rTxt.match(/1d100\s*=\s*(\d+)\s*против\s*(-?\d+)/i);
  const kind = (sumLine?.classList?.contains("fail") || sumLine?.classList?.contains("bad"))
    ? "fail"
    : ((sumLine?.classList?.contains("ok") || sumLine?.classList?.contains("good")) ? "ok" : "warn");

  const verdict = m
    ? parseRollVerdict({
        outcomeText: sumLine?.textContent || "",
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

  if (m && rollLine && verdict) {
    hero.after(buildResultWell(verdict, {
      rollVal: m[1],
      thrVal: m[2],
      centerSub: bioCycle ? bioCycle.textContent.trim() : ""
    }));
    rollLine.classList.add("wh-vx-sr-redundant");
    if (bioCycle) bioCycle.classList.add("wh-vx-sr-redundant");
  }
  const extraFold = [bioText, footLine].filter(Boolean);
  if (extraFold.length) {
    const det = document.createElement("details");
    det.className = "wh-vx-fold";
    det.innerHTML = `<summary><span>подробности</span></summary>`;
    for (const n of extraFold) det.append(n);
    crEl.append(det);
  }
}

/** Карточка броска Пути Азуриан (.wh-path-card). */
function upgradePathCard(el) {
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
function upgradePossCard(el) {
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
function upgradeVeilCard(el) {
  if (!el || el.dataset.whVxVeil === "1") return;
  el.dataset.whVxVeil = "1";
  const head = el.querySelector(".wv-chat-head");
  const scene = el.querySelector(".wv-chat-scene");
  const totEl = el.querySelector(".wv-chat-total");
  const lblEl = el.querySelector(".wv-chat-label");
  const factors = [...el.querySelectorAll(".wv-chat-factors")];
  const totTxt = (totEl?.textContent || "0").trim();
  const totNum = Number(totTxt.replace(/[^\d-]/g, "")) || 0;
  const kind = /wv-tier-3|wv-tier-4/.test(el.className) ? "fail" : (/wv-tier-2/.test(el.className) ? "warn" : "psy");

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
function upgradeWarpCard(el) {
  if (!el || el.dataset.whVxWarp === "1") return;
  el.dataset.whVxWarp = "1";
  const head = el.querySelector(".roll-header");
  const out = el.querySelector(".roll-outcome");
  const foot = el.querySelector(".dc-foot");
  const title = cleanTitle(head?.textContent || "Кузница Душ");
  const outTxt = (out?.textContent || "").replace(/\s+/g, " ").trim();
  const m = outTxt.match(/(\d+)\s*vs\s*Порог\s*([+-]?\d+)/i);
  const isOk = Boolean(out?.querySelector(".roll-success"));
  const kind = isOk ? "ok" : "fail";
  const verdict = m ? parseRollVerdict({ outcomeText: outTxt, rollVal: m[1], targetVal: m[2], classes: isOk ? "is-ok" : "is-fail" }) : null;

  const hero = buildHeroBand({
    iconSrc: resolveChatIcon({ cat: "psy", title }),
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
function upgradeTarotCard(el) {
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

/** Карточки Протектората — Летопись цикла и Тест Приобретения (.wh-chat-card). */
function upgradeProtectorateCard(el) {
  if (!el || el.dataset.whVxProt === "1") return;
  el.dataset.whVxProt = "1";
  const head = el.querySelector(".wh-cc-head");
  const leg = el.querySelector(".sx-jleg");
  const title = cleanTitle(head?.textContent || "Протекторат");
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

  const hero = buildHeroBand({
    iconSrc: resolveChatIcon({ cat: "ship", title }),
    title,
    kind: leg?.querySelector(".bad") ? "warn" : "ok"
  });
  if (head) head.classList.add("wh-vx-sr-redundant");
  el.prepend(hero);
}

/** Единое оформление карточек кибер-взлома (.wh-cog-hackmsg). */
function upgradeHackCard(hackEl) {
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
function foldSecondaryInfoCard(card, message = null, cat = "roll") {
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
      const titleRaw = headEl?.textContent || "";
      card.dataset.whOrigHeader = titleRaw.trim();
      const ico = resolveCardIcon(card, message, cat, titleRaw);
      const hero = buildHeroBand({
        iconSrc: ico.src,
        isToken: ico.isToken,
        title: stripSpeakerSuffix(titleRaw, message),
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
      && !c.matches(".cc-acts, .cc-more, details, .wh-vx-acts-cap, .roll-damage-section, .dmg-critical-block, .wh-psy-chips, .psy-chips, .psy-phenomenon, .psy-peril, .psy-warpshock")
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

/**
 * Визуальное улучшение DOM-узла чат-сообщения (.chat-message).
 * Идемпотентно — безопасно вызывать при каждом renderChatMessageHTML.
 */
export function enhanceChatMessage(root, message = null) {
  if (!root || typeof root.querySelector !== "function") return;
  if (root.dataset.whVx === "1") return;
  root.dataset.whVx = "1";

  const content = root.querySelector(".message-content");
  const flavor = root.querySelector(".flavor-text");
  const info = classifyChatContent({
    html: `${flavor?.innerHTML || ""} ${content?.innerHTML || ""}`,
    text: `${flavor?.textContent || ""} ${content?.textContent || ""}`,
    classes: [...root.classList]
  });

  root.classList.add("wh-vx-msg");
  root.dataset.whCat = info.cat;
  root.dataset.whTone = info.tone;

  // 1. Все специализированные карточки
  for (const sh of root.querySelectorAll(".wh-shield-msg")) upgradeShieldCard(sh);
  for (const nl of root.querySelectorAll(".wh-nl-card")) upgradeNightCard(nl);
  for (const dp of root.querySelectorAll(".wh-dp-card")) upgradeFateCard(dp);
  for (const cr of root.querySelectorAll(".wh-craft-msg")) upgradeCraftCard(cr);
  for (const hk of root.querySelectorAll(".wh-cog-hackmsg")) upgradeHackCard(hk);
  for (const pt of root.querySelectorAll(".wh-path-card")) upgradePathCard(pt);
  for (const ps of root.querySelectorAll(".wh-poss-card")) upgradePossCard(ps);
  // В possession.mjs карточка идёт через flavor, а сам d100 в .message-content > .dice-roll — прячем дубль в «кубы».
  if (flavor?.querySelector(".wh-poss-card .wh-vx-well")) {
    const dupRoll = content?.querySelector(":scope > .dice-roll");
    if (dupRoll && !dupRoll.closest("details")) {
      const det = document.createElement("details");
      det.className = "wh-vx-fold";
      det.innerHTML = `<summary><span>кубы</span></summary>`;
      dupRoll.replaceWith(det);
      det.append(dupRoll);
    }
  }
  for (const vl of root.querySelectorAll(".wh-veil-chat")) upgradeVeilCard(vl);
  for (const wp of root.querySelectorAll(".wh-warp-card")) upgradeWarpCard(wp);
  for (const tr of root.querySelectorAll(".wh-tarot-reading")) upgradeTarotCard(tr);
  for (const pr of root.querySelectorAll(".wh-chat-card")) upgradeProtectorateCard(pr);

  // 2. Карточки бросков, применённого урона и инфо-карточки (.wh-roll-result)
  for (const rr of root.querySelectorAll(".wh-roll-result")) {
    const headTxt = (rr.querySelector(".roll-header")?.textContent || "").trim();
    const isDmgApplied = Boolean(rr.querySelector(".dmg-absorption-detail"))
      || (/^(?:урон|залп)\s*→/i.test(headTxt) && !rr.querySelector(".cc-res"));
    if (isDmgApplied) {
      upgradeDamageAppliedCard(rr);
    } else if (rr.querySelector(":scope > .cc-res")) {
      upgradeRollVerdict(rr, message, info.cat);
    } else {
      rr.classList.add("wh-vx-info");
      foldSecondaryInfoCard(rr, message, info.cat);
    }
  }

  // 3. Карточки Апотекариона (.shx-apo-chat)
  for (const apo of root.querySelectorAll(".shx-apo-chat")) {
    foldSecondaryInfoCard(apo, message, "apothecarion");
  }
}
