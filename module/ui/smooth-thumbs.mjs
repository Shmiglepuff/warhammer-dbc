// module/ui/smooth-thumbs.mjs
// ════════════════════════════════════════════════════════════════════════════
//  Гладкое многоступенчатое (2× mipmap) масштабирование мелких артов в UI.
//  Устраняет «шакалы» (ступенчатый алиасинг Skia/Chromium при dpr=1) на
//  портретах, миниатюрах, иконках HUD, картах Таро и списках, не трогая
//  оригинальный атрибут `src` (подмена рендера идёт через `srcset` с blob URL).
// ════════════════════════════════════════════════════════════════════════════

const SKIP_SRC_RE = /^(?:data:|blob:)|(?:\.(?:svg|gif|webm|mp4|ogg|m4v)(?:[?#]|$))|(?:\/assets\/sector\/anim\/)/i;
const SKIP_ANCESTOR_SEL = ".sx-sysview, .sv-cam";
const BUCKETS = Object.freeze([48, 64, 80, 96, 128, 160, 192, 256, 320, 384, 512, 640]);
const MAX_CACHE = 240;
const MAX_ORIG_DIMS = 600;

const _blobCache = new Map();     // key -> blobUrl (LRU: delete+set on hit)
const _deferredRevoke = new Set();// evicted blobUrls waiting until no <img> references them
const _inFlight = new Map();      // key -> Promise<string|null>
const _origDims = new Map();      // origSrc -> { w, h } (bounded FIFO)
const _tainted = new Set();       // origSrc that threw SecurityError on canvas
const _pending = new Set();       // queued HTMLImageElements
const _pendingRoots = new Set();  // coalesced MutationObserver element roots

function _rememberOrigDims(origSrc, dims) {
  if (_origDims.has(origSrc)) _origDims.delete(origSrc);
  _origDims.set(origSrc, dims);
  while (_origDims.size > MAX_ORIG_DIMS) {
    _origDims.delete(_origDims.keys().next().value);
  }
}

function _sweepDeferredRevokes() {
  if (!_deferredRevoke.size || typeof document === "undefined") return;
  const activeUrls = new Set();
  try {
    for (const el of document.querySelectorAll("img[srcset]")) {
      if (el.srcset) activeUrls.add(el.srcset);
    }
  } catch { return; }
  for (const url of [..._deferredRevoke]) {
    if (activeUrls.has(url)) continue;
    _deferredRevoke.delete(url);
    try { URL.revokeObjectURL(url); } catch { /* ignore */ }
  }
}

let _installed = false;
let _flushScheduled = false;
let _flushKind = 0; // 1 = idle, 2 = timeout
let _flushHandle = 0;
let _observer = null;
let _visObserver = null;
let _webpSupported = null;
const _hasOffscreenBitmap = () =>
  typeof globalThis.createImageBitmap === "function"
  && typeof globalThis.OffscreenCanvas === "function";

/** Проверить, нужно ли пропустить источник (вектор, анимация, data/blob). */
export function shouldSkipSource(src) {
  const s = String(src || "").trim();
  if (!s) return true;
  return SKIP_SRC_RE.test(s);
}

/**
 * Вычисляет целевой размер гладкой mipmap-копии (с сохранением пропорций исходника).
 * Возвращает `null`, если браузерный даунскейл и так ≤ threshold (алиасинга нет).
 */
export function computeSmoothTargetSize({
  naturalWidth,
  naturalHeight,
  renderWidth,
  renderHeight,
  objectFit = "cover",
  dpr = 1,
  threshold = 2.1,
  supersample = 1.5,
  maxDim = 640
} = {}) {
  const nw = Number(naturalWidth) || 0;
  const nh = Number(naturalHeight) || 0;
  const rw = Number(renderWidth) || 0;
  const rh = Number(renderHeight) || 0;
  if (nw < 32 || nh < 32 || rw < 8 || rh < 8) return null;

  const fit = String(objectFit || "cover").toLowerCase();
  const scaleX = rw / nw;
  const scaleY = rh / nh;
  const cssScale = fit === "cover"
    ? Math.max(scaleX, scaleY)
    : Math.min(scaleX, scaleY);
  if (!Number.isFinite(cssScale) || cssScale <= 0) return null;

  const safeDpr = Math.max(1, Math.min(3, Number(dpr) || 1));
  const physicalScale = cssScale * safeDpr;
  const downscaleRatio = 1 / physicalScale;
  if (downscaleRatio <= threshold) return null;

  const origLong = Math.max(nw, nh);
  const rawLong = origLong * physicalScale * supersample;
  const capLong = Math.min(maxDim, Math.floor(origLong * 0.65));
  if (capLong < 32) return null;

  let targetLong = BUCKETS[BUCKETS.length - 1];
  for (const b of BUCKETS) {
    if (b >= rawLong) { targetLong = b; break; }
  }
  targetLong = Math.min(targetLong, capLong);
  if (targetLong >= origLong * 0.72) return null;

  const ratio = targetLong / origLong;
  const width = Math.max(16, Math.round(nw * ratio));
  const height = Math.max(16, Math.round(nh * ratio));
  return { width, height, downscaleRatio };
}

function _isWebpSupported() {
  if (_webpSupported !== null) return _webpSupported;
  try {
    const c = document.createElement("canvas");
    c.width = 2;
    c.height = 2;
    _webpSupported = c.toDataURL("image/webp").startsWith("data:image/webp");
  } catch {
    _webpSupported = false;
  }
  return _webpSupported;
}

function _cacheGet(key) {
  const url = _blobCache.get(key);
  if (!url) return null;
  _blobCache.delete(key);
  _blobCache.set(key, url);
  return url;
}

function _cacheSet(key, url) {
  if (_blobCache.has(key)) _blobCache.delete(key);
  _blobCache.set(key, url);
  if (_blobCache.size <= MAX_CACHE && _deferredRevoke.size === 0) return;
  const evicted = [];
  while (_blobCache.size > MAX_CACHE) {
    const oldestKey = _blobCache.keys().next().value;
    const oldestUrl = _blobCache.get(oldestKey);
    _blobCache.delete(oldestKey);
    if (oldestUrl) evicted.push(oldestUrl);
  }
  for (const u of evicted) _deferredRevoke.add(u);
  _sweepDeferredRevokes();
}

/**
 * Ступенчатый 2×-даунскейл в offscreen canvas: каждый шаг сжимает не более чем в 2 раза,
 * поэтому каждый пиксель исходника участвует в усреднении — нулевой алиасинг.
 */
async function _buildMipmapBlob(sourceImg, targetW, targetH, origSrc) {
  let curW = sourceImg.naturalWidth;
  let curH = sourceImg.naturalHeight;
  if (!curW || !curH) return null;

  const mime = _isWebpSupported() ? "image/webp" : "image/png";

  // Быстрый внепоточный путь (Chromium/Electron): createImageBitmap с аппаратным/воркерным
  // resizeQuality:"high" + OffscreenCanvas.convertToBlob не блокирует main thread.
  if (_hasOffscreenBitmap()) {
    let bmp = null;
    try {
      bmp = await createImageBitmap(sourceImg, {
        resizeWidth: targetW,
        resizeHeight: targetH,
        resizeQuality: "high"
      });
      const oc = new OffscreenCanvas(targetW, targetH);
      const octx = oc.getContext("2d");
      if (octx) {
        octx.drawImage(bmp, 0, 0, targetW, targetH);
        const blob = await oc.convertToBlob({ type: mime, quality: 0.92 });
        if (blob) return URL.createObjectURL(blob);
      }
    } catch (err) {
      if (err?.name === "SecurityError") {
        _tainted.add(origSrc);
        return null;
      }
      // Фолбэк на пошаговый 2D-canvas ниже
    } finally {
      try { bmp?.close?.(); } catch { /* ignore */ }
    }
  }

  let srcCanvas = sourceImg;
  try {
    while (curW * 0.5 > targetW * 1.15 && curH * 0.5 > targetH * 1.15) {
      const nextW = Math.max(targetW, Math.round(curW * 0.5));
      const nextH = Math.max(targetH, Math.round(curH * 0.5));
      const step = document.createElement("canvas");
      step.width = nextW;
      step.height = nextH;
      const ctx = step.getContext("2d");
      if (!ctx) return null;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(srcCanvas, 0, 0, curW, curH, 0, 0, nextW, nextH);
      srcCanvas = step;
      curW = nextW;
      curH = nextH;
    }

    const out = document.createElement("canvas");
    out.width = targetW;
    out.height = targetH;
    const ctx = out.getContext("2d");
    if (!ctx) return null;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(srcCanvas, 0, 0, curW, curH, 0, 0, targetW, targetH);

    const blob = await new Promise(res => out.toBlob(res, mime, 0.92));
    if (!blob) return null;
    return URL.createObjectURL(blob);
  } catch (err) {
    if (err?.name === "SecurityError") _tainted.add(origSrc);
    return null;
  }
}

function _loadFullImage(src) {
  return new Promise(resolve => {
    const loader = new Image();
    loader.decoding = "async";
    loader.onload = () => resolve(loader.naturalWidth > 0 ? loader : null);
    loader.onerror = () => resolve(null);
    loader.src = src;
  });
}

function _ensureMipmapUrl(origSrc, sourceImg, targetW, targetH) {
  const key = `${origSrc}|${targetW}x${targetH}`;
  const cached = _cacheGet(key);
  if (cached) return Promise.resolve(cached);
  const existing = _inFlight.get(key);
  if (existing) return existing;

  const work = (async () => {
    let img = sourceImg;
    // Если на исходном <img> уже стоял старый srcset, подгружаем оригинал для чистого шага.
    if (!img || img.srcset || img.naturalWidth < targetW) {
      img = await _loadFullImage(origSrc);
    }
    if (!img) return null;
    _rememberOrigDims(origSrc, { w: img.naturalWidth, h: img.naturalHeight });
    const url = await _buildMipmapBlob(img, targetW, targetH, origSrc);
    if (url) _cacheSet(key, url);
    return url;
  })().finally(() => {
    _inFlight.delete(key);
  });

  _inFlight.set(key, work);
  return work;
}

/** Применить гладкое 2×-масштабирование к одному <img> (если он сжат >2.1×). */
export async function smoothImage(img, preMeasured = null) {
  if (!(img instanceof HTMLImageElement) || !img.isConnected) return false;
  if (img.dataset.whNoSmooth === "1" || img.closest?.(SKIP_ANCESTOR_SEL)) {
    if (img.dataset.whSmoothKey && img.hasAttribute("srcset")) {
      delete img.dataset.whSmoothKey;
      img.removeAttribute("srcset");
    }
    return false;
  }
  const origAttr = img.getAttribute("src");
  if (shouldSkipSource(origAttr)) return false;
  const origSrc = img.src;
  if (shouldSkipSource(origSrc) || _tainted.has(origSrc)) return false;
  if (!img.complete || img.naturalWidth === 0) return false;

  // Если исходник изменился после прошлой обработки — сбрасываем устаревший srcset.
  if (img.dataset.whSmoothSrc && img.dataset.whSmoothSrc !== origSrc) {
    delete img.dataset.whSmoothSrc;
    delete img.dataset.whSmoothKey;
    if (img.hasAttribute("srcset")) img.removeAttribute("srcset");
    return false;
  }

  // Запоминаем оригинальные пиксельные размеры до подмены srcset.
  let dims = _origDims.get(origSrc);
  if (!dims && !img.hasAttribute("srcset")) {
    dims = { w: img.naturalWidth, h: img.naturalHeight };
    _rememberOrigDims(origSrc, dims);
  }
  if (!dims) return false;

  const rect = preMeasured?.rect ?? img.getBoundingClientRect();
  if (rect.width < 8 || rect.height < 8) {
    // Элемент скрыт (неактивная вкладка / закрытый поповер): дождёмся появления на экране.
    if (_visObserver) {
      try { _visObserver.observe(img); } catch { /* ignore */ }
    }
    return false;
  }

  let objectFit = preMeasured?.objectFit ?? "cover";
  if (!preMeasured) {
    try {
      objectFit = getComputedStyle(img).objectFit || "fill";
    } catch { /* ignore */ }
  }

  const plan = computeSmoothTargetSize({
    naturalWidth: dims.w,
    naturalHeight: dims.h,
    renderWidth: rect.width,
    renderHeight: rect.height,
    objectFit,
    dpr: globalThis.devicePixelRatio || 1
  });

  if (!plan) {
    // Элемент вырос и больше не нуждается в уменьшенной копии — возвращаем оригинал.
    if (img.dataset.whSmoothKey && img.hasAttribute("srcset")) {
      delete img.dataset.whSmoothKey;
      img.removeAttribute("srcset");
    }
    return false;
  }

  const key = `${origSrc}|${plan.width}x${plan.height}`;
  if (img.dataset.whSmoothKey === key && img.hasAttribute("srcset")) return true;

  const blobUrl = await _ensureMipmapUrl(origSrc, img, plan.width, plan.height);
  if (!blobUrl || !img.isConnected || img.src !== origSrc) return false;

  img.dataset.whSmoothSrc = origSrc;
  img.dataset.whSmoothKey = key;
  img.srcset = blobUrl;
  return true;
}

function _queueImg(img) {
  if (!(img instanceof HTMLImageElement)) return;
  if (img.dataset.whNoSmooth === "1" || img.closest?.(SKIP_ANCESTOR_SEL)) return;
  const attr = img.getAttribute("src");
  if (shouldSkipSource(attr)) return;
  _pending.add(img);
  _scheduleFlush();
}

function _drainPendingRoots(budgetMs = 3) {
  if (!_pendingRoots.size) return;
  const t0 = typeof performance !== "undefined" ? performance.now() : 0;
  for (const root of [..._pendingRoots]) {
    _pendingRoots.delete(root);
    if (!root.isConnected || _shouldSkipSubtree(root)) continue;
    // Пропускаем поддерево, если его предок ещё ждёт в очереди.
    let covered = false;
    for (let p = root.parentElement; p; p = p.parentElement) {
      if (_pendingRoots.has(p)) { covered = true; break; }
    }
    if (covered) continue;
    const imgs = root.getElementsByTagName?.("img");
    if (imgs?.length) {
      for (let i = 0; i < imgs.length; i++) {
        const img = imgs[i];
        if (img.hasAttribute("src")) _queueImg(img);
      }
    }
    if (t0 && performance.now() - t0 > budgetMs) break;
  }
}

function _cancelFlush() {
  if (!_flushScheduled) return;
  if (_flushKind === 1 && typeof globalThis.cancelIdleCallback === "function") {
    globalThis.cancelIdleCallback(_flushHandle);
  } else if (_flushKind === 2) {
    clearTimeout(_flushHandle);
  }
  _flushScheduled = false;
  _flushKind = 0;
  _flushHandle = 0;
}

function _scheduleFlush() {
  if (_flushScheduled) return;
  _flushScheduled = true;
  const run = (deadline) => {
    _flushScheduled = false;
    _flushKind = 0;
    _flushHandle = 0;
    // Во время перетаскивания окон не конкурируем с GPU-композитором.
    if (globalThis.document?.body?.classList?.contains("wh-dragging")) {
      if (_pending.size > 0 || _pendingRoots.size > 0) {
        _flushScheduled = true;
        _flushKind = 2;
        _flushHandle = setTimeout(() => run(null), 120);
      }
      return;
    }
    _drainPendingRoots(3);
    const batch = [];
    for (const img of _pending) {
      batch.push(img);
      _pending.delete(img);
      if (batch.length >= 4) break;
    }
    // Фаза 1 (чистое чтение): замеряем геометрию, пропуская getComputedStyle() там,
    // где downscaleRatio заведомо ≤ 2.1 или соотношение сторон совпадает (экономит ~85% StyleRecalc).
    const measured = new Map();
    const safeDpr = Math.max(1, Math.min(3, Number(globalThis.devicePixelRatio) || 1));
    for (const img of batch) {
      if (!(img instanceof HTMLImageElement) || !img.isConnected) continue;
      if (!img.complete || img.naturalWidth === 0) continue;
      if (img.dataset.whNoSmooth === "1" || img.closest?.(SKIP_ANCESTOR_SEL)) continue;
      const rect = img.getBoundingClientRect();
      let objectFit = "cover";
      if (rect.width >= 8 && rect.height >= 8) {
        const origSrc = img.src;
        const dims = _origDims.get(origSrc) || (!img.hasAttribute("srcset") ? { w: img.naturalWidth, h: img.naturalHeight } : null);
        let needStyle = true;
        if (dims && dims.w >= 32 && dims.h >= 32) {
          const sx = (rect.width * safeDpr) / dims.w;
          const sy = (rect.height * safeDpr) / dims.h;
          const maxDown = 1 / Math.min(sx, sy);
          const minDown = 1 / Math.max(sx, sy);
          // Ни cover, ни contain не превысят порог 2.1 — getComputedStyle не нужен.
          if (maxDown <= 2.1) needStyle = false;
          // Соотношение сторон практически идентично — cover и contain совпадают.
          else if (minDown > 2.1 && Math.abs(sx - sy) / Math.max(sx, sy) < 0.08) needStyle = false;
        }
        if (needStyle) {
          try { objectFit = getComputedStyle(img).objectFit || "fill"; } catch { /* ignore */ }
        }
      }
      measured.set(img, { rect, objectFit });
      if (deadline && typeof deadline.timeRemaining === "function" && deadline.timeRemaining() < 2) break;
    }
    // Фаза 2 (записи и внепоточная генерация mipmap).
    for (const img of batch) {
      if (!measured.has(img)) {
        if (img.isConnected && img.complete && img.naturalWidth > 0) _pending.add(img);
        continue;
      }
      smoothImage(img, measured.get(img) || null).catch(() => {});
    }
    if (_deferredRevoke.size > 0 && _pending.size === 0 && _pendingRoots.size === 0) _sweepDeferredRevokes();
    if (_pending.size > 0 || _pendingRoots.size > 0) _scheduleFlush();
  };
  if (typeof globalThis.requestIdleCallback === "function") {
    _flushKind = 1;
    _flushHandle = globalThis.requestIdleCallback(run, { timeout: 180 });
  } else {
    _flushKind = 2;
    _flushHandle = setTimeout(() => run(null), 24);
  }
}

const SKIP_SUBTREE_IDS = new Set(["wh-veil-fx", "tooltip", "wh-countdown-hud", "wh-select-popup", "notifications", "fps", "performance-stats"]);

function _shouldSkipSubtree(node) {
  if (!(node instanceof Element)) return true;
  if (node.id && SKIP_SUBTREE_IDS.has(node.id)) return true;
  if (node.classList?.contains("wh-gi-skip") || node.classList?.contains("whc-casing")) return true;
  return false;
}

/** Поставить в очередь все <img> внутри контейнера. */
export function smoothImagesIn(root) {
  if (!root) return;
  if (root instanceof HTMLImageElement) {
    _queueImg(root);
    return;
  }
  if (_shouldSkipSubtree(root)) return;
  const imgs = root.getElementsByTagName?.("img");
  if (!imgs?.length) return;
  for (let i = 0; i < imgs.length; i++) {
    const img = imgs[i];
    if (img.hasAttribute("src")) _queueImg(img);
  }
}

function _onDocumentImageLoad(ev) {
  const t = ev.target;
  if (!(t instanceof HTMLImageElement)) return;
  if (t.dataset.whSmoothKey && t.dataset.whSmoothSrc === t.src && t.hasAttribute("srcset")) return;
  _queueImg(t);
}

/** Глобальная активация гладкого масштабирования артов в UI Foundry. */
export function initSmoothThumbs() {
  if (_installed || typeof document === "undefined") return;
  _installed = true;

  // 1. Ловим завершение загрузки любого нового/перезагруженного <img>.
  document.addEventListener("load", _onDocumentImageLoad, true);

  // 2. Следим за появлением скрытых <img> (переключение вкладок, поповеры, сайдбар).
  if (typeof IntersectionObserver === "function") {
    _visObserver = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const img = entry.target;
        _visObserver.unobserve(img);
        _queueImg(img);
      }
    }, { threshold: 0.01 });
  }

  // 3. Следим за добавлением DOM-узлов и сменой атрибута `src` (перерисовки листов/вкладок).
  if (typeof MutationObserver === "function" && document.body) {
    _observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.type === "attributes" && m.attributeName === "src" && m.target instanceof HTMLImageElement) {
          const img = m.target;
          if (img.dataset.whSmoothSrc && img.dataset.whSmoothSrc !== img.src) {
            delete img.dataset.whSmoothSrc;
            delete img.dataset.whSmoothKey;
            if (img.hasAttribute("srcset")) img.removeAttribute("srcset");
          }
          _queueImg(img);
        } else if (m.type === "childList") {
          if (m.target instanceof Element && _shouldSkipSubtree(m.target)) continue;
          for (const node of m.addedNodes) {
            if (node instanceof HTMLImageElement) _queueImg(node);
            else if (node instanceof Element && !_shouldSkipSubtree(node) && node.childElementCount > 0) {
              _pendingRoots.add(node);
              _scheduleFlush();
            }
          }
        }
      }
    });
    _observer.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["src"]
    });
  }

  // 3. Обрабатываем уже отрендеренные <img> на экране (худ, док, сайдбар, открытые листы).
  smoothImagesIn(document.body);
}

/** Остановка наблюдателей и освобождение ресурсов гладких миниатюр. */
export function destroySmoothThumbs() {
  if (!_installed) return;
  _installed = false;
  _cancelFlush();
  if (typeof document !== "undefined") {
    document.removeEventListener("load", _onDocumentImageLoad, true);
  }
  _observer?.disconnect?.();
  _observer = null;
  _visObserver?.disconnect?.();
  _visObserver = null;
  _pending.clear();
  _pendingRoots.clear();
  for (const url of _deferredRevoke) {
    try { URL.revokeObjectURL(url); } catch { /* ignore */ }
  }
  _deferredRevoke.clear();
  for (const url of _blobCache.values()) {
    try { URL.revokeObjectURL(url); } catch { /* ignore */ }
  }
  _blobCache.clear();
}
