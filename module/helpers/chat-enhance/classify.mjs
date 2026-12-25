// module/helpers/chat-enhance/classify.mjs
// Чистая классификация чат-сообщений, разбор вердиктов d100, телеметрия щитов и подбор иконки/портрета.

import { resolveChatIcon } from "../hud-icons.mjs";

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
  lang:         { key: "lang",         label: "РУНЫ",         icon: "fa-language" },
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

const LEADING_EMOJI_RE = /^(?:[\u2600-\u27BF⟁◎◈\s]|\p{Extended_Pictographic}|\p{Emoji_Modifier}|\p{Regional_Indicator}|\uFE0F|\u200D)+/u;
const STOCK_TOKEN_RE = /(?:^|\/)(?:icons\/svg\/|mystery-man|steve\.svg)/i;

export function cleanTitle(raw) {
  const s = String(raw || "").replace(/\s+/g, " ").trim();
  const stripped = s.replace(LEADING_EMOJI_RE, "").trim();
  return stripped || s;
}

export function resolveSpeakerActor(message) {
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

export function stripSpeakerSuffix(rawTitle, message) {
  const title = cleanTitle(rawTitle);
  const senderName = String(message?.speaker?.alias || resolveSpeakerActor(message)?.name || "").trim();
  if (!senderName || title.length <= senderName.length + 2) return title;
  if (title.toLowerCase().endsWith(senderName.toLowerCase())) {
    const trimmed = title.slice(0, title.length - senderName.length).replace(/\s*[—–:-]+\s*$/, "").trim();
    if (trimmed.length >= 2) return trimmed;
  }
  return title;
}

export function isCustomVisualSrc(src) {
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

    if (actor?.img) portraits.push(actor.img);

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

export function resolveCardIcon(card, message, cat, titleText = "") {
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

  if (/wh-lang-card/i.test(h) || /wh-lang-card/i.test(clsStr)) {
    cat = "lang";
    tone = "info";
  } else if (/wh-shield-msg|wh-shield-roll/i.test(h) || /wh-shield-msg|wh-shield-roll/i.test(clsStr)) {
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
  } else if (/wh-path-card|wh-poss-card|wh-veil-chat|wh-warp-card|wh-webway-card/i.test(h)) {
    cat = /sx-jump-card/i.test(h) ? "ship" : "psy";
    if (/\blost\b|\bbad\b|roll-fail|wv-tier-(?:3|4|torn|infernal)\b|провал/i.test(h + " " + t)) tone = "fail";
    else if (/wv-tier-(?:2|thin)\b/i.test(h)) tone = "warn";
    else if (/\bok\b|roll-success|wv-tier-(?:sacred|dense)\b|успех/i.test(h + " " + t)) tone = "ok";
    else tone = /sx-jump-card|wh-webway-card/i.test(h) ? "info" : "psy";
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
    /(?:успех|провал|попадание|промах|засечено)\s*\(\s*[+-]?(\d+)\s*\)/i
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
    crit:    { stamp: "КРИТ. УСПЕХ",  icon: "fa-crown" },
    ok:      { stamp: "УСПЕХ",        icon: "fa-check" },
    warn:    { stamp: "ВНИМАНИЕ",     icon: "fa-triangle-exclamation" },
    fail:    { stamp: "ПРОВАЛ",       icon: "fa-xmark" },
    fumble:  { stamp: "КРИТ. ПРОВАЛ", icon: "fa-skull" },
    neutral: { stamp: "РЕЗУЛЬТАТ",    icon: "fa-dice-d20" }
  };
  const meta = STAMP_MAP[kind] || STAMP_MAP.neutral;
  const degUnit = isFailure ? "СП" : "СУ";
  const degSign = isFailure ? "−" : "+";
  const degLabel = degrees !== null && degrees > 0 ? `${degSign}${degrees} ${degUnit}` : "";
  const pipCount = degrees !== null ? Math.min(8, Math.max(0, degrees)) : 0;
  const extraPips = degrees !== null && degrees > 8 ? degrees - 8 : 0;

  const stripped = txt
    .replace(/^(?:[\u2600-\u27BF×\s]|\p{Extended_Pictographic}|\p{Emoji_Modifier}|\p{Regional_Indicator}|\uFE0F|\u200D)+/u, "")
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
