// module/apps/session-recap.mjs
// Автоматическая хроника сессии: живой журнал ключевых событий, фильтры категорий,
// сборка итоговой страницы в JournalEntry «Хроника кампании» (строго номер сессии + HH:MM).

import { esc } from "../helpers/html.mjs";
import { WhDialog } from "../helpers/dialog.mjs";

const NS = "warhammer-dbc";
export const SESSION_RECAP_SETTING = "sessionRecap";
export const MAX_RECAP_ENTRIES = 180;
export const RECAP_DEDUP_MS = 5000;
const JOURNAL_NAME = "Хроника кампании";

export const RECAP_CATEGORIES = Object.freeze({
  travel: Object.freeze({ key: "travel", label: "Странствия и Разведка", icon: "fa-solid fa-compass", color: "#58c9d8" }),
  combat: Object.freeze({ key: "combat", label: "Сражения и Криты", icon: "fa-solid fa-burst", color: "#e05252" }),
  fate:   Object.freeze({ key: "fate",   label: "Судьба, Бесчестье и Сделки", icon: "fa-solid fa-scale-balanced", color: "#e8ca82" }),
  clock:  Object.freeze({ key: "clock",  label: "События, Часы и Интриги", icon: "fa-solid fa-clock", color: "#b078f0" }),
  note:   Object.freeze({ key: "note",   label: "Заметки Мастера", icon: "fa-solid fa-feather-pointed", color: "#7fd9a2" })
});

export const RECAP_CATEGORY_ORDER = Object.freeze(["travel", "combat", "fate", "clock", "note"]);

function makeId() {
  return globalThis.foundry?.utils?.randomID?.(8) || Math.random().toString(36).slice(2, 10);
}

function cleanText(val, max = 240) {
  return String(val ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}

function stripHtml(html) {
  return String(html || "")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, "\"")
    .replace(/&#0?39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function extractTagText(html, className) {
  const re = new RegExp(`<(?:div|span)[^>]*class="[^"]*\\b${className}\\b[^"]*"[^>]*>([\\s\\S]*?)<\\/(?:div|span)>`, "i");
  const m = String(html || "").match(re);
  return m ? stripHtml(m[1]) : "";
}

/** Форматирование времени в строгом формате HH:MM. */
export function formatRecapTime(ts) {
  const d = new Date(Number(ts) || Date.now());
  if (Number.isNaN(d.getTime())) return "00:00";
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

export function defaultRecapState(now = Date.now()) {
  return {
    sessionNumber: 1,
    startedAt: Number(now) || Date.now(),
    entries: []
  };
}

export function normalizeRecapState(raw) {
  if (!raw || typeof raw !== "object") return defaultRecapState();
  const sessionNumber = Math.max(1, Math.round(Number(raw.sessionNumber) || 1));
  const startedAt = Number(raw.startedAt) || Date.now();
  const entries = Array.isArray(raw.entries)
    ? raw.entries
        .filter(e => e && typeof e === "object" && cleanText(e.title, 180))
        .slice(-MAX_RECAP_ENTRIES)
        .map(e => ({
          id: cleanText(e.id, 32) || makeId(),
          category: RECAP_CATEGORIES[e.category] ? e.category : "note",
          title: cleanText(e.title, 180),
          detail: cleanText(e.detail, 400),
          actorName: cleanText(e.actorName, 100),
          ts: Number(e.ts) || startedAt
        }))
    : [];
  return { sessionNumber, startedAt, entries };
}

/**
 * Чистая функция добавления записи в журнал сессии:
 * дедуплицирует идентичные события в окне 5 секунд и ограничивает буфер 180 записями.
 */
export function appendRecapEntry(state, entry = {}) {
  const base = normalizeRecapState(state);
  const category = RECAP_CATEGORIES[entry?.category] ? entry.category : "note";
  const title = cleanText(entry?.title, 180);
  if (!title) return base;

  const detail = cleanText(entry?.detail, 400);
  const actorName = cleanText(entry?.actorName, 100);
  const ts = Number.isFinite(Number(entry?.ts)) ? Number(entry.ts) : Date.now();

  const dup = base.entries.some(prev =>
    prev.category === category
    && prev.title === title
    && prev.detail === detail
    && prev.actorName === actorName
    && Math.abs(ts - prev.ts) <= RECAP_DEDUP_MS
  );
  if (dup) return base;

  const nextEntries = [
    ...base.entries,
    { id: cleanText(entry?.id, 32) || makeId(), category, title, detail, actorName, ts }
  ].slice(-MAX_RECAP_ENTRIES);

  return { ...base, entries: nextEntries };
}

/**
 * Чистый генератор сгруппированного HTML-досье хроники сессии.
 * Использует исключительно номер сессии и отметки времени HH:MM.
 */
export function buildSessionRecapHTML(state, { sessionTitle = "" } = {}) {
  const st = normalizeRecapState(state);
  const customTitle = cleanText(sessionTitle, 140);
  const heading = customTitle
    ? `Сессия #${st.sessionNumber} — ${esc(customTitle)}`
    : `Сессия #${st.sessionNumber}`;
  const startLabel = formatRecapTime(st.startedAt);

  const grouped = new Map(RECAP_CATEGORY_ORDER.map(k => [k, []]));
  for (const e of st.entries) {
    const bucket = grouped.get(e.category) || grouped.get("note");
    bucket.push(e);
  }

  const sections = [];
  for (const key of RECAP_CATEGORY_ORDER) {
    const list = grouped.get(key) || [];
    if (!list.length) continue;
    const cat = RECAP_CATEGORIES[key];
    const itemsHtml = list.map(item => {
      const timeStr = formatRecapTime(item.ts);
      const actorBit = item.actorName
        ? ` <span style="color:var(--cs-muted, #97b3a4);font-size:0.9em;">[${esc(item.actorName)}]</span>`
        : "";
      const detailBit = item.detail
        ? `<div style="margin-top:2px;color:var(--cs-muted, #97b3a4);font-size:0.92em;line-height:1.38;">${esc(item.detail)}</div>`
        : "";
      return `<li style="margin:0 0 8px;padding:6px 10px;border-left:3px solid ${esc(cat.color)};background:var(--cs-bg-1, #0c1210);list-style:none;">
        <div><code style="font-size:0.84em;color:${esc(cat.color)};margin-right:6px;">${esc(timeStr)}</code><strong style="color:var(--cs-ink-hi, #f3e6c8);">${esc(item.title)}</strong>${actorBit}</div>
        ${detailBit}
      </li>`;
    }).join("");

    sections.push(`<section style="margin:14px 0 16px;">
      <h3 style="margin:0 0 8px;padding-bottom:4px;border-bottom:1px solid var(--cs-line, rgba(182, 144, 73, 0.34));color:${esc(cat.color)};letter-spacing:0.04em;text-transform:uppercase;font-size:0.98em;">
        ${esc(cat.label)} (${list.length})
      </h3>
      <ul style="margin:0;padding:0;">${itemsHtml}</ul>
    </section>`);
  }

  const bodyHtml = sections.length
    ? sections.join("")
    : `<p style="color:var(--cs-muted, #97b3a4);font-style:italic;">В буфере сессии пока нет зафиксированных событий.</p>`;

  return `<article class="wh-session-recap-doc" style="padding:12px 14px;border:1px solid var(--cs-rim, #b69049);background:var(--cs-bg-0, #060908);color:var(--cs-ink, #e7dec9);">
    <header style="margin-bottom:12px;padding-bottom:8px;border-bottom:1px solid var(--cs-line, rgba(182, 144, 73, 0.34));">
      <h2 style="margin:0 0 4px;color:var(--cs-rim-hi, #e8ca82);letter-spacing:0.05em;">${heading}</h2>
      <div style="font-size:0.88em;color:var(--cs-muted, #97b3a4);">
        Начало записи: <strong>${esc(startLabel)}</strong> · Зафиксировано событий: <strong>${st.entries.length}</strong>
      </div>
    </header>
    ${bodyHtml}
  </article>`;
}

/**
 * Классификатор создаваемого ChatMessage для автоматической хроники сессии.
 * Возвращает `{ category, title, detail, actorName, ts }` или `null`.
 */
export function classifyChatMessageForRecap(msg) {
  if (!msg || typeof msg !== "object") return null;
  const whFlags = msg.flags?.[NS] || {};
  if (whFlags.sessionRecapPost) return null;

  const content = String(msg.content || "");
  const flavor = String(msg.flavor || "");
  const header = extractTagText(content, "roll-header")
    || extractTagText(content, "gmc-card-title")
    || extractTagText(content, "wv-chat-head")
    || cleanText(flavor, 140);
  const outcome = extractTagText(content, "roll-outcome");
  const threshold = extractTagText(content, "roll-threshold");
  const plain = stripHtml(`${flavor} ${content}`);
  if (!plain) return null;

  const actorName = cleanText(msg.speaker?.alias || "", 100);
  const ts = Number(msg.timestamp) || Date.now();

  // Игнорируем GM-дубликат карточки варп-перехода, чтобы не дублировать событие.
  if (/Варп-переход\s*[—–-]\s*для\s*Мастера/i.test(header || plain)) return null;

  const strategy = extractTagText(content, "wh-cc-head");
  if (/^(Летопись цикла|Приобретение)/i.test(strategy)) {
    return { category: "note", title: cleanText(strategy, 180), detail: cleanText(plain, 240), actorName, ts };
  }

  // 1. Ауспекс-разведка планет / систем → travel
  if (/Ауспекс-разведка|Ауспекс-скан|Сканирование успешно/i.test(header || plain)) {
    return {
      category: "travel",
      title: cleanText(header || "Ауспекс-разведка", 180),
      detail: cleanText(outcome || threshold || plain, 240),
      actorName,
      ts
    };
  }

  // 2. Варп-переходы, навигация и штормы → travel
  if (
    /sx-jump-card/i.test(content)
    || /Варп-переход|Вход в варп|Выход из варпа|Варп-столкновение|Варп-вторжение|Варп-шторм|Разведка маршрута|выход на орбиту|возврат к точке прыжка/i.test(header || plain)
  ) {
    return {
      category: "travel",
      title: cleanText(header || "Варп-переход", 180),
      detail: cleanText([threshold, outcome].filter(Boolean).join(" · ") || plain, 240),
      actorName,
      ts
    };
  }

  // 3. Критические удары и павшие/побеждённые персонажи → combat
  if (
    /dmg-critical-block/i.test(content)
    || /Критический урон|Экстремальный критический эффект|Крит-попадание|Критическое повреждение|повержен|погиб|убит|сломлена|Завершён бой/i.test(plain)
  ) {
    const critSnippet = extractTagText(content, "dmg-critical-block") || outcome || plain;
    return {
      category: "combat",
      title: cleanText(header || "Критическое событие боя", 180),
      detail: cleanText(critSnippet, 240),
      actorName,
      ts
    };
  }

  // 4. Торговые сделки и реквизиции → fate
  if (/Сделка закрыта|Торговая сделка|Обмен и Торг|Контракт исполнен|Тест Реквизиции|Осложнение сделки/i.test(header || plain)) {
    return {
      category: "fate",
      title: cleanText(header || "Торговая сделка", 180),
      detail: cleanText(outcome || threshold || plain, 240),
      actorName,
      ts
    };
  }

  // 5. Трата Очков Судьбы / Боли / Бесчестья и награды отряду → fate
  if (
    whFlags.gmcReward
    || /Очко\s+Судьбы|Очки\s+Судьбы|Очко\s+Боли|Очки\s+Боли|Очко\s+Бесчест|Очки\s+Бесчест|Сжечь\s+Очко|Несгибаемый\s+Дух/i.test(plain)
  ) {
    // Пропускаем чистое восстановление пула без траты, но логируем траты/сжигания/награды.
    if (/восстановлены/i.test(header) && !/потрач|сжиг|−|-/i.test(plain)) return null;
    return {
      category: "fate",
      title: cleanText(header || "Трата Судьбы / Бесчестия / Боли", 180),
      detail: cleanText(outcome || plain, 240),
      actorName,
      ts
    };
  }

  // 6. Часы прогресса, события Завесы и интриги → clock
  if (
    whFlags.clockTick
    || /wh-veil-chat/i.test(content)
    || /Часы\s+прогресса|Часы\s+«|Сдвиг\s+часов|ИСТОНЧЕНИЕ\s+ЗАВЕСЫ|Кризис\s+Протектората|Таймер\s+завершён/i.test(header || plain)
  ) {
    return {
      category: "clock",
      title: cleanText(header || "Событие часов / Завесы", 180),
      detail: cleanText(outcome || threshold || plain, 240),
      actorName,
      ts
    };
  }

  return null;
}

// ── Хранилище и очередь записи (только активный ГМ!) ────────────────────────
let _writeQueue = Promise.resolve();
let _hooksWired = false;
let _clockSnapshot = new Map();
let _recapDlg = null;

function isActiveGM() {
  const g = globalThis.game;
  if (!g?.user?.isGM) return false;
  if (g.users?.activeGM) return g.user === g.users.activeGM;
  return true;
}

export function registerSessionRecapSetting() {
  const g = globalThis.game;
  if (!g?.settings?.register) return false;
  if (g.settings.settings?.has?.(`${NS}.${SESSION_RECAP_SETTING}`)) return true;
  g.settings.register(NS, SESSION_RECAP_SETTING, {
    name: "Хроника текущей сессии",
    hint: "Автоматический буфер ключевых событий сессии для сборки сводки в Журнал.",
    scope: "world",
    config: false,
    type: Object,
    default: defaultRecapState(),
    onChange: () => {
      if (_recapDlg?.rendered) _recapDlg._refresh?.();
    }
  });
  return true;
}

export function readSessionRecap() {
  try {
    const raw = globalThis.game?.settings?.get?.(NS, SESSION_RECAP_SETTING);
    return normalizeRecapState(raw);
  } catch {
    return defaultRecapState();
  }
}

export function writeSessionRecap(nextState) {
  if (!globalThis.game?.user?.isGM) return Promise.resolve(readSessionRecap());
  const norm = normalizeRecapState(nextState);
  const op = async () => {
    await globalThis.game.settings.set(NS, SESSION_RECAP_SETTING, norm);
    return norm;
  };
  _writeQueue = _writeQueue.then(op, op);
  return _writeQueue;
}

export function logSessionRecapEvent(entry) {
  if (!isActiveGM()) return Promise.resolve(null);
  const op = async () => {
    const cur = readSessionRecap();
    const next = appendRecapEntry(cur, entry);
    if (next.entries.at(-1)?.id === cur.entries.at(-1)?.id && next.entries.length === cur.entries.length) return cur;
    await globalThis.game.settings.set(NS, SESSION_RECAP_SETTING, next);
    return next;
  };
  _writeQueue = _writeQueue.then(op, op);
  return _writeQueue;
}

function hydrateClockSnapshot() {
  _clockSnapshot.clear();
  try {
    const store = globalThis.game?.settings?.get?.(NS, "gmcProgressClocks");
    for (const c of (store?.clocks || [])) {
      if (c?.id) _clockSnapshot.set(c.id, { name: c.name || "Часы", filled: Number(c.filled) || 0, segments: Number(c.segments) || 6 });
    }
  } catch { /* ignore */ }
}

/** Регистрация настройки и пассивных хуков авто-хроники (идемпотентно). */
export function registerSessionRecapHooks() {
  if (_hooksWired) return;
  _hooksWired = true;
  const H = globalThis.Hooks;
  if (!H?.on || !H?.once) return;

  if (globalThis.game?.settings) registerSessionRecapSetting();
  H.once("init", () => registerSessionRecapSetting());
  H.once("ready", () => hydrateClockSnapshot());

  // Авто-логирование ключевых сообщений чата (только активный ГМ — без дублей)
  H.on("createChatMessage", (msg) => {
    if (!isActiveGM()) return;
    try {
      const ev = classifyChatMessageForRecap(msg);
      if (ev) logSessionRecapEvent(ev);
    } catch (err) {
      console.warn("warhammer-dbc | sessionRecap createChatMessage:", err);
    }
  });

  // Отслеживание перехода celestialBody.system.scouted: false -> true
  H.on("preUpdateItem", (item, changes, options) => {
    if (item?.type !== "celestialBody") return;
    const nextScouted = globalThis.foundry?.utils?.getProperty?.(changes, "system.scouted");
    if (nextScouted === true && options && typeof options === "object") {
      options._whRecapWasUnscouted = item.system?.scouted === false;
    }
  });

  H.on("updateItem", (item, changes, options) => {
    if (!isActiveGM() || item?.type !== "celestialBody") return;
    const nextScouted = globalThis.foundry?.utils?.getProperty?.(changes, "system.scouted");
    if (nextScouted !== true) return;
    if (options && "_whRecapWasUnscouted" in options && !options._whRecapWasUnscouted) return;
    const sysName = item.parent?.name || "";
    logSessionRecapEvent({
      category: "travel",
      title: `Разведан объект: ${item.name}`,
      detail: sysName ? `Система: ${sysName}` : "Данные занесены в звёздный реестр.",
      actorName: sysName,
      ts: Date.now()
    });
  });

  // Отслеживание тиков Часов прогресса (gmcProgressClocks)
  H.on("updateSetting", (settingDoc) => {
    if (!isActiveGM()) return;
    if (String(settingDoc?.key || "") !== `${NS}.gmcProgressClocks`) return;
    try {
      const store = settingDoc.value || globalThis.game?.settings?.get?.(NS, "gmcProgressClocks");
      const clocks = Array.isArray(store?.clocks) ? store.clocks : [];
      for (const c of clocks) {
        if (!c?.id) continue;
        const prev = _clockSnapshot.get(c.id);
        const filled = Number(c.filled) || 0;
        const segs = Number(c.segments) || 6;
        if (prev && prev.filled !== filled) {
          const delta = filled - prev.filled;
          logSessionRecapEvent({
            category: "clock",
            title: `Часы «${c.name || "Часы"}»: ${filled}/${segs}`,
            detail: `${delta > 0 ? `+${delta}` : delta}${filled >= segs ? " — ЗАПОЛНЕНЫ!" : ""}`,
            ts: Date.now()
          });
        }
        _clockSnapshot.set(c.id, { name: c.name || "Часы", filled, segments: segs });
      }
    } catch { /* ignore */ }
  });
}

// ── Экспорт в JournalEntry «Хроника кампании» ───────────────────────────────
export async function exportSessionRecapToJournal(state, { sessionTitle = "" } = {}) {
  if (!globalThis.game?.user?.isGM) {
    globalThis.ui?.notifications?.warn?.("Собирать хронику в Журнал может только Мастер.");
    return null;
  }
  const st = normalizeRecapState(state);
  const pageName = `Сессия #${st.sessionNumber}`;
  const html = buildSessionRecapHTML(st, { sessionTitle });

  let journal = globalThis.game.journal?.find?.(j => j.name === JOURNAL_NAME) || null;
  if (!journal) {
    journal = await globalThis.JournalEntry.create({
      name: JOURNAL_NAME,
      ownership: { default: globalThis.CONST?.DOCUMENT_OWNERSHIP_LEVELS?.OBSERVER ?? 2 },
      pages: [{ name: pageName, type: "text", text: { format: 1, content: html } }]
    });
  } else {
    const existingPage = journal.pages?.find?.(p => p.name === pageName);
    if (existingPage) {
      await journal.updateEmbeddedDocuments("JournalEntryPage", [{ _id: existingPage.id, "text.content": html }]);
    } else {
      await journal.createEmbeddedDocuments("JournalEntryPage", [{ name: pageName, type: "text", text: { format: 1, content: html } }]);
    }
  }

  const page = journal?.pages?.find?.(p => p.name === pageName) || journal?.pages?.contents?.[0];
  const uuidLink = page?.uuid
    ? `@UUID[${page.uuid}]{${JOURNAL_NAME}: ${pageName}}`
    : (journal?.uuid ? `@UUID[${journal.uuid}]{${JOURNAL_NAME}}` : JOURNAL_NAME);

  if (globalThis.ChatMessage?.create) {
    await globalThis.ChatMessage.create({
      speaker: { alias: "Хроника кампании" },
      flags: { [NS]: { sessionRecapPost: true } },
      content: `<div class="wh-roll-result">
        <div class="roll-header">📜 Сводка сессии #${st.sessionNumber}${sessionTitle ? ` — ${esc(sessionTitle)}` : ""}</div>
        <div class="roll-threshold">Событий в летописи: <b>${st.entries.length}</b> · Открыть: ${uuidLink}</div>
      </div>`
    });
  }

  journal?.sheet?.render?.(true);
  globalThis.ui?.notifications?.info?.(`Сводка «${pageName}» сохранена в Журнал «${JOURNAL_NAME}».`);
  return journal;
}

// ── Диалог «Хроника сессии» (Reliquary WhDialog) ────────────────────────────
function renderRecapDialogContent(state, uiState) {
  const st = normalizeRecapState(state);
  const isGM = Boolean(globalThis.game?.user?.isGM);
  const activeCat = uiState.filter || "all";

  const counts = { all: st.entries.length };
  for (const k of RECAP_CATEGORY_ORDER) counts[k] = 0;
  for (const e of st.entries) counts[e.category] = (counts[e.category] || 0) + 1;

  const filterChips = [
    { key: "all", label: "Все", color: "var(--cs-rim-hi, #e8ca82)", count: counts.all },
    ...RECAP_CATEGORY_ORDER.map(k => ({
      key: k, label: RECAP_CATEGORIES[k].label, color: RECAP_CATEGORIES[k].color, count: counts[k]
    }))
  ].map(ch => {
    const on = ch.key === activeCat;
    return `<button type="button" data-recap-filter="${esc(ch.key)}" style="flex:0 0 auto;padding:4px 9px;font-size:12px;cursor:pointer;border:1px solid ${on ? esc(ch.color) : "var(--cs-line, rgba(182,144,73,0.34))"};background:${on ? "var(--cs-bg-1, #0c1210)" : "transparent"};color:${on ? esc(ch.color) : "var(--cs-ink, #e7dec9)"};font-weight:${on ? "700" : "500"};">
      ${esc(ch.label)} <span style="opacity:0.75;">(${ch.count})</span>
    </button>`;
  }).join("");

  const visible = (activeCat === "all" ? st.entries : st.entries.filter(e => e.category === activeCat)).slice().reverse();
  const rowsHtml = visible.length
    ? visible.map(e => {
        const cat = RECAP_CATEGORIES[e.category] || RECAP_CATEGORIES.note;
        return `<div style="display:flex;align-items:flex-start;gap:8px;padding:7px 9px;border-left:3px solid ${esc(cat.color)};background:var(--cs-well, #050907);border-bottom:1px solid var(--cs-line, rgba(182,144,73,0.22));">
          <span style="flex:0 0 auto;font-family:var(--cs-f-num, sans-serif);font-size:11.5px;color:${esc(cat.color)};padding-top:1px;">${esc(formatRecapTime(e.ts))}</span>
          <div style="flex:1 1 auto;min-width:0;">
            <div style="display:flex;align-items:baseline;gap:6px;flex-wrap:wrap;">
              <strong style="color:var(--cs-ink-hi, #f3e6c8);font-size:13px;">${esc(e.title)}</strong>
              ${e.actorName ? `<span style="font-size:11.5px;color:var(--cs-muted, #97b3a4);">[${esc(e.actorName)}]</span>` : ""}
              <span style="font-size:10.5px;color:${esc(cat.color)};opacity:0.85;">· ${esc(cat.label)}</span>
            </div>
            ${e.detail ? `<div style="font-size:12px;color:var(--cs-muted, #97b3a4);margin-top:2px;line-height:1.35;">${esc(e.detail)}</div>` : ""}
          </div>
          ${isGM ? `<button type="button" data-recap-del="${esc(e.id)}" title="Удалить запись" style="flex:0 0 auto;width:22px;height:22px;padding:0;border:1px solid var(--cs-line, rgba(182,144,73,0.34));background:transparent;color:var(--cs-muted, #97b3a4);cursor:pointer;">×</button>` : ""}
        </div>`;
      }).join("")
    : `<div style="padding:26px 12px;text-align:center;color:var(--cs-muted, #97b3a4);font-style:italic;">Записей в выбранной категории пока нет.</div>`;

  const catOptions = RECAP_CATEGORY_ORDER.map(k =>
    `<option value="${esc(k)}" ${uiState.noteCat === k ? "selected" : ""}>${esc(RECAP_CATEGORIES[k].label)}</option>`
  ).join("");

  return `<div class="wh-recap-root" style="display:flex;flex-direction:column;gap:10px;color:var(--cs-ink, #e7dec9);">
    <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:8px 10px;border:1px solid var(--cs-line, rgba(182,144,73,0.34));background:var(--cs-bg-1, #0c1210);">
      <div>
        <div style="font-size:15px;font-weight:700;color:var(--cs-rim-hi, #e8ca82);">Сессия #${st.sessionNumber}</div>
        <div style="font-size:12px;color:var(--cs-muted, #97b3a4);">Начало: ${esc(formatRecapTime(st.startedAt))} · Событий: ${st.entries.length} / ${MAX_RECAP_ENTRIES}</div>
      </div>
      <label style="display:flex;align-items:center;gap:6px;flex:1 1 220px;max-width:340px;">
        <span style="font-size:12px;color:var(--cs-muted, #97b3a4);white-space:nowrap;">Глава:</span>
        <input type="text" name="recapTitle" value="${esc(uiState.sessionTitle || "")}" placeholder="Название сессии (необяз.)" style="flex:1 1 auto;min-width:0;"/>
      </label>
    </div>

    <div style="display:flex;flex-wrap:wrap;gap:5px;">${filterChips}</div>

    ${isGM ? `<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
      <select name="noteCat" style="flex:0 0 185px;">${catOptions}</select>
      <input type="text" name="noteText" placeholder="Быстрая заметка Мастера…" style="flex:1 1 220px;min-width:160px;"/>
      <button type="button" data-recap-act="addNote" style="flex:0 0 auto;padding:5px 11px;cursor:pointer;border:1px solid var(--cs-rim, #b69049);background:var(--cs-bg-1, #0c1210);color:var(--cs-ink-hi, #f3e6c8);font-weight:700;">
        <i class="fa-solid fa-plus" aria-hidden="true"></i> Добавить заметку
      </button>
    </div>` : ""}

    <div style="max-height:360px;min-height:180px;overflow-y:auto;border:1px solid var(--cs-line, rgba(182,144,73,0.34));background:var(--cs-bg-0, #060908);display:flex;flex-direction:column;gap:2px;">
      ${rowsHtml}
    </div>

    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding-top:4px;border-top:1px solid var(--cs-line, rgba(182,144,73,0.34));">
      ${isGM ? `<div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button type="button" data-recap-act="exportJournal" style="padding:6px 12px;cursor:pointer;border:1px solid var(--cs-rim-hi, #e8ca82);background:var(--cs-bg-1, #0c1210);color:var(--cs-rim-hi, #e8ca82);font-weight:700;">
          <i class="fa-solid fa-book-bookmark" aria-hidden="true"></i> Собрать сводку в Журнал
        </button>
        <button type="button" data-recap-act="newSession" style="padding:6px 12px;cursor:pointer;border:1px solid var(--wh-fail, #f08080);background:var(--cs-bg-1, #0c1210);color:var(--wh-fail, #f08080);font-weight:700;">
          <i class="fa-solid fa-rotate" aria-hidden="true"></i> Новая сессия
        </button>
      </div>` : `<span style="font-size:12px;color:var(--cs-muted, #97b3a4);">Хроникой управляет Мастер.</span>`}
      <button type="button" data-recap-act="close" style="padding:6px 12px;cursor:pointer;border:1px solid var(--cs-line, rgba(182,144,73,0.34));background:transparent;color:var(--cs-ink, #e7dec9);">Закрыть</button>
    </div>
  </div>`;
}

export function openSessionRecapDialog() {
  if (_recapDlg?.rendered) {
    _recapDlg.bringToFront();
    _recapDlg._refresh?.();
    return _recapDlg;
  }

  const uiState = { filter: "all", noteCat: "note", sessionTitle: "" };

  const bindDom = (rootEl) => {
    const root = rootEl instanceof HTMLElement ? rootEl : rootEl?.[0];
    if (!root) return;
    const host = root.querySelector(".wh-recap-root")?.parentElement || root;

    const rerenderBody = () => {
      const box = root.querySelector(".wh-recap-root");
      if (!box) return;
      const tmp = document.createElement("div");
      tmp.innerHTML = renderRecapDialogContent(readSessionRecap(), uiState);
      const nextBox = tmp.firstElementChild;
      if (nextBox) {
        box.replaceWith(nextBox);
        wireEvents(root);
      }
    };

    const wireEvents = (container) => {
      const titleInp = container.querySelector('input[name="recapTitle"]');
      titleInp?.addEventListener("input", () => { uiState.sessionTitle = titleInp.value; });

      const catSel = container.querySelector('select[name="noteCat"]');
      catSel?.addEventListener("change", () => { uiState.noteCat = catSel.value || "note"; });

      container.querySelectorAll("[data-recap-filter]").forEach(btn => {
        btn.addEventListener("click", () => {
          uiState.filter = btn.dataset.recapFilter || "all";
          rerenderBody();
        });
      });

      const submitNote = async () => {
        const inp = container.querySelector('input[name="noteText"]');
        const txt = String(inp?.value || "").trim();
        if (!txt) return;
        const cur = readSessionRecap();
        const next = appendRecapEntry(cur, {
          category: uiState.noteCat || "note",
          title: txt,
          actorName: globalThis.game?.user?.name || "Мастер",
          ts: Date.now()
        });
        await writeSessionRecap(next);
        rerenderBody();
      };

      container.querySelector('[data-recap-act="addNote"]')?.addEventListener("click", submitNote);
      container.querySelector('input[name="noteText"]')?.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") { ev.preventDefault(); submitNote(); }
      });

      container.querySelectorAll("[data-recap-del]").forEach(btn => {
        btn.addEventListener("click", async () => {
          const id = btn.dataset.recapDel;
          const cur = readSessionRecap();
          await writeSessionRecap({ ...cur, entries: cur.entries.filter(e => e.id !== id) });
          rerenderBody();
        });
      });

      container.querySelector('[data-recap-act="exportJournal"]')?.addEventListener("click", async () => {
        await exportSessionRecapToJournal(readSessionRecap(), { sessionTitle: uiState.sessionTitle });
      });

      container.querySelector('[data-recap-act="newSession"]')?.addEventListener("click", async () => {
        const cur = readSessionRecap();
        const ok = await WhDialog.confirm({
          title: "Начать новую сессию?",
          content: `<p>Текущий буфер (<b>Сессия #${cur.sessionNumber}</b>, записей: ${cur.entries.length}) будет очищен, а номер сессии увеличен до <b>#${cur.sessionNumber + 1}</b>.</p>`,
          options: { classes: ["wh-holo", "wh-gmc-dlg"] }
        });
        if (!ok) return;
        uiState.sessionTitle = "";
        await writeSessionRecap({
          sessionNumber: cur.sessionNumber + 1,
          startedAt: Date.now(),
          entries: []
        });
        if (globalThis.game?.user?.isGM) {
          for (const a of (globalThis.game.actors || [])) {
            if (a.type === "character" && a.getFlag?.("warhammer-dbc", "actOfFaithUsed")) {
              await a.unsetFlag("warhammer-dbc", "actOfFaithUsed").catch(() => {});
            }
          }
        }
        rerenderBody();
        globalThis.ui?.notifications?.info?.(`Хроника переключена на Сессию #${cur.sessionNumber + 1}.`);
      });

      container.querySelector('[data-recap-act="close"]')?.addEventListener("click", () => {
        _recapDlg?.close();
      });
    };

    wireEvents(host);
    if (_recapDlg) _recapDlg._refresh = rerenderBody;
  };

  const dlg = new WhDialog({
    title: "Хроника сессии (Recap)",
    content: renderRecapDialogContent(readSessionRecap(), uiState),
    buttons: {},
    render: (html) => bindDom(html),
    close: () => { if (_recapDlg === dlg) _recapDlg = null; }
  }, {
    id: "wh-session-recap",
    classes: ["wh-holo", "wh-gmc-dlg", "wh-recap-dlg", "wh-dialog-no-buttons"],
    width: 740,
    resizable: true
  });

  _recapDlg = dlg;
  dlg.render(true);
  return dlg;
}
