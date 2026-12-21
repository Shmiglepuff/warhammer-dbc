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

/**
 * Кодирует массив JPEG-страниц в валидный бинарный PDF 1.4 (`Uint8Array`).
 * Каждая страница: `{ jpegBytes: Uint8Array, widthPx: number, heightPx: number, pageWpt?: number, pageHpt?: number }`.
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
  const totalObjs = 2 + pageCount * 3;
  const offsets = new Array(totalObjs + 1).fill(0);

  const kidsRefs = [];
  for (let i = 0; i < pageCount; i++) kidsRefs.push(`${3 + i * 3} 0 R`);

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

    const pageId = 3 + i * 3;
    const imgId = 4 + i * 3;
    const cntId = 5 + i * 3;

    offsets[pageId] = offset;
    pushAscii(
      `${pageId} 0 obj\n`
      + `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${wPt} ${hPt}] `
      + `/Resources << /XObject << /Im0 ${imgId} 0 R >> >> /Contents ${cntId} 0 R >>\n`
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

/**
 * Скачивает бинарный или текстовый файл напрямую через `data:` URI (0% `blob:` URL!).
 * Полностью совместим с Foundry VTT Desktop (Electron) и всеми браузерами:
 * не вызывает системное окно Windows «Выберите приложение для ссылки blob»
 * и никогда не протухает при открытом диалоге «Сохранить как».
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
