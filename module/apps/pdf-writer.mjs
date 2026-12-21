// module/apps/pdf-writer.mjs
// ═══════════════════════════════════════════════════════════════════════════
//  Чистый ES-модуль кодирования многостраничного PDF 1.4 из JPEG-страниц
//  и скачивания файлов через data: URI БЕЗ использования `blob:` URL
//  (исключает ошибку Electron/Windows «нужно приложение для ссылки blob»
//  и гонку таймера URL.revokeObjectURL в диалоге «Сохранить как»).
// ═══════════════════════════════════════════════════════════════════════════

const B64_ALPHA = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const B64_LOOKUP = (() => {
  const lut = new Int16Array(128).fill(-1);
  for (let i = 0; i < B64_ALPHA.length; i++) lut[B64_ALPHA.charCodeAt(i)] = i;
  return lut;
})();

const TEXT_ENC = typeof TextEncoder !== "undefined" ? new TextEncoder() : null;

/** Кодирует ASCII-строку в Uint8Array (без аллокаций вне базовой таблицы). */
function asciiBytes(str) {
  const out = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) out[i] = str.charCodeAt(i) & 0xff;
  return out;
}

/** Кодирует UTF-8 строку в Uint8Array (работает в Node и браузере). */
export function utf8ToBytes(str) {
  const s = String(str ?? "");
  if (TEXT_ENC) return TEXT_ENC.encode(s);
  const enc = unescape(encodeURIComponent(s));
  const out = new Uint8Array(enc.length);
  for (let i = 0; i < enc.length; i++) out[i] = enc.charCodeAt(i) & 0xff;
  return out;
}

/** Стекобезопасное кодирование произвольного Uint8Array в Base64 (Node + браузер). */
export function bytesToBase64(bytes) {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || 0);
  const len = arr.length;
  if (!len) return "";
  const chunks = [];
  let i = 0;
  while (i < len) {
    const end = Math.min(i + 24576, len);
    let out = "";
    for (; i + 2 < end; i += 3) {
      const n = (arr[i] << 16) | (arr[i + 1] << 8) | arr[i + 2];
      out += B64_ALPHA[(n >>> 18) & 63]
        + B64_ALPHA[(n >>> 12) & 63]
        + B64_ALPHA[(n >>> 6) & 63]
        + B64_ALPHA[n & 63];
    }
    if (end === len) {
      const rem = len - i;
      if (rem === 1) {
        const n = arr[i] << 16;
        out += B64_ALPHA[(n >>> 18) & 63] + B64_ALPHA[(n >>> 12) & 63] + "==";
        i += 1;
      } else if (rem === 2) {
        const n = (arr[i] << 16) | (arr[i + 1] << 8);
        out += B64_ALPHA[(n >>> 18) & 63] + B64_ALPHA[(n >>> 12) & 63] + B64_ALPHA[(n >>> 6) & 63] + "=";
        i += 2;
      }
    }
    chunks.push(out);
  }
  return chunks.join("");
}

/** Декодирует Base64-строку (или data: URI с `;base64,`) в Uint8Array. */
export function base64ToBytes(input) {
  const raw = String(input || "");
  const comma = raw.indexOf(",");
  const b64 = (comma >= 0 ? raw.slice(comma + 1) : raw).replace(/[^A-Za-z0-9+/=]/g, "");
  if (!b64.length) return new Uint8Array(0);
  let pad = 0;
  if (b64.endsWith("==")) pad = 2;
  else if (b64.endsWith("=")) pad = 1;
  const outLen = Math.max(0, ((b64.length * 3) >>> 2) - pad);
  const out = new Uint8Array(outLen);
  let oi = 0;
  for (let i = 0; i < b64.length; i += 4) {
    const c0 = b64.charCodeAt(i);
    const c1 = b64.charCodeAt(i + 1);
    const c2 = b64.charCodeAt(i + 2);
    const c3 = b64.charCodeAt(i + 3);
    const v0 = c0 < 128 ? B64_LOOKUP[c0] : 0;
    const v1 = c1 < 128 ? B64_LOOKUP[c1] : 0;
    const v2 = c2 < 128 ? B64_LOOKUP[c2] : 0;
    const v3 = c3 < 128 ? B64_LOOKUP[c3] : 0;
    const n = ((v0 < 0 ? 0 : v0) << 18)
      | ((v1 < 0 ? 0 : v1) << 12)
      | ((v2 < 0 ? 0 : v2) << 6)
      | (v3 < 0 ? 0 : v3);
    if (oi < outLen) out[oi++] = (n >>> 16) & 0xff;
    if (oi < outLen) out[oi++] = (n >>> 8) & 0xff;
    if (oi < outLen) out[oi++] = n & 0xff;
  }
  return out;
}

/** Кодирует произвольную Unicode-строку (в т.ч. кириллицу) в PDF UTF-16BE hex string `<FEFF...>`. */
export function encodePdfUtf16Hex(str) {
  const s = String(str ?? "");
  let hex = "FEFF";
  for (let i = 0; i < s.length; i++) {
    hex += s.charCodeAt(i).toString(16).toUpperCase().padStart(4, "0");
  }
  return `<${hex}>`;
}

/**
 * Кодирует массив JPEG-страниц в валидный бинарный PDF 1.4 (`Uint8Array`).
 * Каждая страница: `{ jpegBytes: Uint8Array, widthPx: number, heightPx: number, pageWpt?: number, pageHpt?: number, annotations?: Array }`.
 * Поддерживает интерактивные аннотации PDF 1.4:
 *  • `{ kind: "link", rect: [x1,y1,x2,y2], destPage, destY }` — переход по клику к точному месту в Справочнике / обратно;
 *  • `{ kind: "popup", rect: [x1,y1,x2,y2], title, contents }` — всплывающее описание по клику/наведению (UTF-16BE кириллица, без жёлтой иконки).
 * По умолчанию формат A4 portrait: `595.28 × 841.89 pt`.
 */
export function encodeJpegPagesToPdf(pages) {
  const list = Array.isArray(pages) ? pages.filter(p => p?.jpegBytes?.length > 0) : [];
  if (!list.length) throw new Error("encodeJpegPagesToPdf: no pages provided");

  const parts = [];
  let offset = 0;
  const pushBytes = (u8) => { parts.push(u8); offset += u8.length; };
  const pushAscii = (s) => pushBytes(asciiBytes(s));

  // Заголовок PDF 1.4 + бинарный маркер (4 байта >= 0x80 по стандарту ISO 32000-1)
  pushAscii("%PDF-1.4\n");
  pushBytes(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));

  const pageCount = list.length;
  const pageIdOf = (idx) => 3 + idx * 3;
  let nextObjId = 3 + pageCount * 3;

  // Предварительно распределяем ID для всех интерактивных аннотаций (не меняя базовые ID 1..2+3*N!)
  let hasAnyPopup = false;
  const pageAnnotPlans = list.map((p) => {
    const raw = Array.isArray(p.annotations) ? p.annotations : [];
    const items = [];
    for (const a of raw) {
      if (!a || !Array.isArray(a.rect) || a.rect.length < 4) continue;
      if (a.kind === "link" && Number.isInteger(a.destPage) && a.destPage >= 0 && a.destPage < pageCount) {
        items.push({ kind: "link", id: nextObjId++, rect: a.rect, destPage: a.destPage, destY: Number(a.destY) || 820 });
      } else if (a.kind === "popup" && (a.contents || a.title)) {
        hasAnyPopup = true;
        items.push({ kind: "popup", id: nextObjId++, popupId: nextObjId++, rect: a.rect, title: String(a.title || ""), contents: String(a.contents || "") });
      }
    }
    return items;
  });
  const emptyApId = hasAnyPopup ? nextObjId++ : 0;
  const totalObjs = nextObjId - 1;
  const offsets = new Array(totalObjs + 1).fill(0);

  const kidsRefs = [];
  for (let i = 0; i < pageCount; i++) kidsRefs.push(`${pageIdOf(i)} 0 R`);

  // Объект 1: Catalog
  offsets[1] = offset;
  pushAscii("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

  // Объект 2: Pages
  offsets[2] = offset;
  pushAscii(`2 0 obj\n<< /Type /Pages /Kids [${kidsRefs.join(" ")}] /Count ${pageCount} >>\nendobj\n`);

  // Для каждой страницы: Page (3+3i), Image XObject (4+3i), Content Stream (5+3i)
  for (let i = 0; i < pageCount; i++) {
    const p = list[i];
    const jpeg = p.jpegBytes instanceof Uint8Array ? p.jpegBytes : new Uint8Array(p.jpegBytes);
    const wPx = Math.max(1, Math.round(Number(p.widthPx) || 1240));
    const hPx = Math.max(1, Math.round(Number(p.heightPx) || 1754));
    const wPt = (Number(p.pageWpt) || 595.28).toFixed(2);
    const hPt = (Number(p.pageHpt) || 841.89).toFixed(2);

    const pageId = pageIdOf(i);
    const imgId = pageId + 1;
    const cntId = pageId + 2;
    const annotRefs = [];
    for (const an of pageAnnotPlans[i]) {
      annotRefs.push(`${an.id} 0 R`);
      if (an.popupId) annotRefs.push(`${an.popupId} 0 R`);
    }
    const annotsClause = annotRefs.length ? ` /Annots [${annotRefs.join(" ")}]` : "";

    offsets[pageId] = offset;
    pushAscii(
      `${pageId} 0 obj\n`
      + `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${wPt} ${hPt}] `
      + `/Resources << /XObject << /Im0 ${imgId} 0 R >> >> /Contents ${cntId} 0 R${annotsClause} >>\n`
      + `endobj\n`
    );

    offsets[imgId] = offset;
    pushAscii(
      `${imgId} 0 obj\n`
      + `<< /Type /XObject /Subtype /Image /Width ${wPx} /Height ${hPx} `
      + `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\n`
      + `stream\n`
    );
    pushBytes(jpeg);
    pushAscii("\nendstream\nendobj\n");

    const streamStr = `q\n${wPt} 0 0 ${hPt} 0 0 cm\n/Im0 Do\nQ\n`;
    const streamBytes = asciiBytes(streamStr);
    offsets[cntId] = offset;
    pushAscii(`${cntId} 0 obj\n<< /Length ${streamBytes.length} >>\nstream\n`);
    pushBytes(streamBytes);
    pushAscii("endstream\nendobj\n");
  }

  // Аннотации ссылок и всплывающих описаний
  const fmtRect = (r) => r.slice(0, 4).map(v => Number(v || 0).toFixed(2)).join(" ");
  for (let i = 0; i < pageCount; i++) {
    const pageId = pageIdOf(i);
    for (const an of pageAnnotPlans[i]) {
      if (an.kind === "link") {
        offsets[an.id] = offset;
        pushAscii(
          `${an.id} 0 obj\n`
          + `<< /Type /Annot /Subtype /Link /Rect [${fmtRect(an.rect)}] /Border [0 0 0] /H /I `
          + `/Dest [${pageIdOf(an.destPage)} 0 R /XYZ 0 ${an.destY.toFixed(2)} null] >>\n`
          + `endobj\n`
        );
      } else if (an.kind === "popup") {
        const rx = Number(an.rect[0]) || 40;
        const ry = Number(an.rect[1]) || 400;
        const popX1 = Math.max(20, Math.min(340, rx - 180));
        const popY1 = Math.max(40, Math.min(680, ry - 110));
        const popRect = [popX1, popY1, popX1 + 235, popY1 + 125];
        offsets[an.id] = offset;
        pushAscii(
          `${an.id} 0 obj\n`
          + `<< /Type /Annot /Subtype /Text /Rect [${fmtRect(an.rect)}] /P ${pageId} 0 R /F 4 /Border [0 0 0] `
          + `/T ${encodePdfUtf16Hex(an.title)} /Contents ${encodePdfUtf16Hex(an.contents)} `
          + `/Open false /Popup ${an.popupId} 0 R /AP << /N ${emptyApId} 0 R >> >>\n`
          + `endobj\n`
        );
        offsets[an.popupId] = offset;
        pushAscii(
          `${an.popupId} 0 obj\n`
          + `<< /Type /Annot /Subtype /Popup /Rect [${fmtRect(popRect)}] /Parent ${an.id} 0 R /Open false >>\n`
          + `endobj\n`
        );
      }
    }
  }

  // Пустой Form XObject для /AP, чтобы /Subtype /Text не рисовал жёлтую иконку поверх дизайна!
  if (emptyApId) {
    offsets[emptyApId] = offset;
    pushAscii(
      `${emptyApId} 0 obj\n`
      + `<< /Type /XObject /Subtype /Form /BBox [0 0 1 1] /Length 0 >>\n`
      + `stream\nendstream\nendobj\n`
    );
  }

  // Таблица перекрёстных ссылок xref
  const xrefOffset = offset;
  pushAscii(`xref\n0 ${totalObjs + 1}\n`);
  pushAscii("0000000000 65535 f \n");
  for (let id = 1; id <= totalObjs; id++) {
    pushAscii(`${String(offsets[id]).padStart(10, "0")} 00000 n \n`);
  }
  pushAscii(`trailer\n<< /Size ${totalObjs + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`);

  const merged = new Uint8Array(offset);
  let pos = 0;
  for (const part of parts) {
    merged.set(part, pos);
    pos += part.length;
  }
  return merged;
}

const MAX_DATA_URL_BYTES = 1_400_000; // ~1.87 MB в base64 — строго ниже лимита Chromium kMaxURLChars (2 МБ)

/**
 * Сохраняет бинарный или текстовый файл БЕЗ `blob:` URL:
 *  1. В первую очередь (если доступно и передан user-gesture) открывает нативный
 *     диалог ОС «Сохранить как…» через File System Access API (`showSaveFilePicker`) —
 *     без лимита размера 2 МБ и с явным выбором папки пользователем.
 *  2. Фолбэк (Firefox / среды без FilePicker): прямое скачивание через `data:` URI
 *     в папку «Загрузки» браузера (если размер ≤ 1.4 МБ).
 * Возвращает `{ ok, method, filename, cancelled? }` (в синхронном вызове `saveFileWithoutBlob` — boolean).
 */
export async function saveFileDialogOrData(data, mimeType, filename) {
  if (typeof document === "undefined") return { ok: false, method: "none", filename: "" };
  const bytes = data instanceof Uint8Array ? data : utf8ToBytes(String(data ?? ""));
  const safeMime = String(mimeType || "application/octet-stream").split(";")[0].trim();
  const safeName = String(filename || "download.bin");

  // 1. Нативный диалог ОС «Сохранить как…» (работает в Chrome/Edge/Electron, без blob: и без лимита 2 МБ)
  if (typeof globalThis.showSaveFilePicker === "function") {
    try {
      const ext = safeName.includes(".") ? `.${safeName.split(".").pop().toLowerCase()}` : ".bin";
      const desc = safeMime === "application/pdf"
        ? "Документ PDF (DoomBC)"
        : safeMime === "text/html"
          ? "Веб-страница HTML (DoomBC)"
          : "Файл";
      const handle = await globalThis.showSaveFilePicker({
        suggestedName: safeName,
        types: [{ description: desc, accept: { [safeMime]: [ext] } }]
      });
      const writable = await handle.createWritable();
      await writable.write(bytes);
      await writable.close();
      return { ok: true, method: "picker", filename: handle?.name || safeName };
    } catch (err) {
      if (err?.name === "AbortError") {
        return { ok: false, cancelled: true, method: "picker", filename: safeName };
      }
      // В остальных случаях (например, UserActivation истёк после долгого async-рендера) падаем на data: URI
    }
  }

  // 2. Фолбэк: прямое скачивание в «Загрузки» через data: URI (строго проверяем лимит 2 МБ Chromium!)
  if (bytes.length > MAX_DATA_URL_BYTES) {
    return { ok: false, tooLargeForDataUrl: true, method: "data", filename: safeName, bytes: bytes.length };
  }
  const ok = saveFileWithoutBlob(bytes, safeMime, safeName);
  return { ok, method: "data", filename: safeName, bytes: bytes.length };
}

/**
 * Синхронное скачивание файла напрямую через `data:` URI (0% `blob:` URL!).
 * Полностью совместимо с браузерами и Foundry VTT Desktop (для файлов ≤ 1.4 МБ).
 */
export function saveFileWithoutBlob(data, mimeType, filename) {
  if (typeof document === "undefined") return false;
  const bytes = data instanceof Uint8Array ? data : utf8ToBytes(String(data ?? ""));
  const b64 = bytesToBase64(bytes);
  const safeMime = String(mimeType || "application/octet-stream").split(";")[0].trim();
  const dataUrl = `data:${safeMime};base64,${b64}`;
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = String(filename || "download.bin");
  a.rel = "noopener";
  a.style.display = "none";
  document.body?.appendChild?.(a);
  try {
    a.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, view: globalThis.window || undefined }));
  } catch {
    a.click();
  }
  a.remove();
  return true;
}
