// module/helpers/chunk-guard.mjs
// Обнаружение устаревших ленивых JS-чанков после обновления системы на сервере Foundry
// (когда у игрока в памяти остался старый warhammer-dbc.mjs со старым хэшем chunks/*.mjs).
// Вместо непонятной ошибки URL показывает русское уведомление и кнопку перезагрузки (Ctrl+F5).

import { esc } from "./html.mjs";

const STALE_CHUNK_RE = /error loading dynamically imported module|failed to fetch dynamically imported module|importing a module script failed|loading chunk [\w-]+ failed|chunkloaderror/i;

let _promptOpen = false;
let _installed = false;

/** Проверяет, связана ли ошибка с устаревшим динамически импортируемым чанком. */
export function isStaleChunkError(err) {
  if (!err) return false;
  const msg = typeof err === "string"
    ? err
    : `${err?.name || ""} ${err?.message || ""} ${err?.cause?.message || ""}`;
  return STALE_CHUNK_RE.test(msg);
}

/** Извлекает имя проблемного чанка из сообщения об ошибке (для диагностики). */
export function extractStaleChunkName(err) {
  const msg = typeof err === "string" ? err : String(err?.message || "");
  const m = /chunks\/([A-Za-z0-9._-]+\.mjs)/i.exec(msg);
  return m ? m[1] : "";
}

/**
 * Показывает пользователю понятное сообщение о том, что система обновилась на сервере
 * и нужно перезагрузить страницу (Ctrl+F5), с кнопкой мгновенного обновления.
 * Возвращает true, если ошибка распознана как устаревший чанк.
 */
export function handleStaleChunkError(err, contextLabel = "") {
  if (!isStaleChunkError(err)) return false;
  const chunkName = extractStaleChunkName(err);
  const ctxPrefix = contextLabel ? `${contextLabel}: ` : "";
  const note = `${ctxPrefix}система обновилась на сервере — обновите страницу (Ctrl+F5), чтобы загрузить актуальные модули.`;

  globalThis.ui?.notifications?.warn?.(note, { permanent: true });

  if (_promptOpen) return true;
  const DialogV2 = globalThis.foundry?.applications?.api?.DialogV2;
  if (typeof DialogV2?.confirm === "function" && typeof globalThis.location?.reload === "function") {
    _promptOpen = true;
    const detail = chunkName
      ? `<p style="opacity:.78;font-size:0.9em;margin-top:6px;">Устаревший файл в кэше браузера: <code>chunks/${esc(chunkName)}</code></p>`
      : "";
    Promise.resolve(DialogV2.confirm({
      classes: ["warhammer-dbc", "wh-cog", "wh-holo"],
      window: { title: "Требуется обновление страницы", icon: "fa-solid fa-rotate" },
      content: `<p>На сервере обновилась система <b>Warhammer DBC</b>, поэтому браузер пытается открыть старую версию модуля${contextLabel ? ` («${esc(contextLabel)}»)` : ""}.</p><p>Нажмите <b>Обновить сейчас</b> (или <b>Ctrl+F5</b>), чтобы подгрузить свежую сборку.</p>${detail}`,
      yes: { label: "Обновить сейчас", icon: "fa-solid fa-rotate", default: true },
      no: { label: "Позже", icon: "fa-solid fa-xmark" },
      rejectClose: false
    })).then(ok => {
      if (ok) globalThis.location.reload();
    }).catch(() => {}).finally(() => {
      _promptOpen = false;
    });
  }
  return true;
}

/** Регистрирует глобальный перехватчик unhandledrejection для любых ленивых модулей системы. */
export function installStaleChunkGuard() {
  if (_installed || typeof globalThis.addEventListener !== "function") return;
  _installed = true;
  globalThis.addEventListener("unhandledrejection", ev => {
    const reason = ev?.reason;
    if (!isStaleChunkError(reason)) return;
    // Перехватываем только чанки нашей системы (или общие ошибки dynamic import при наличии chunks/warhammer-dbc)
    const msg = String(reason?.message || reason || "");
    if (msg.includes("/systems/") && !msg.includes("warhammer-dbc")) return;
    ev.preventDefault?.();
    handleStaleChunkError(reason, "Модуль системы");
  });
}
