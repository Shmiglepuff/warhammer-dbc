// module/helpers/scroll-keeper.mjs
// ─────────────────────────────────────────────────────────────────────────────
//  Хранитель прокрутки. Любая перерисовка окна (клик → update → render) пересоздаёт
//  DOM, и прокручиваемые блоки, не перечисленные в scrollable/scrollY, улетают
//  наверх. Здесь прокрутка запоминается у ВСЕХ прокрученных блоков окна по
//  структурному пути (data-tab / data-application-part / id / тег+номер) и
//  возвращается после перерисовки.
//   • captureScroll(root) → restore(): для своего DOM (шторка картографа и т.п.);
//   • installScrollKeeper(): глобально для окон ApplicationV2 и V1.
// ─────────────────────────────────────────────────────────────────────────────

/** Сегмент пути: устойчивые признаки важнее номера среди соседей. */
function segment(el) {
  const d = el.dataset;
  if (el.id && !/^(app|dialog)-\d+$/.test(el.id)) return "#" + el.id;
  if (d?.applicationPart) return "@" + d.applicationPart;
  if (d?.tab) return el.tagName + "[tab=" + d.tab + "]";
  if (d?.scrollKey) return "[k=" + d.scrollKey + "]";
  let i = 0, s = el;
  while ((s = s.previousElementSibling)) if (s.tagName === el.tagName) i++;
  return el.tagName + ":" + i;
}

function pathOf(el, root) {
  const parts = [];
  for (let n = el; n && n !== root; n = n.parentElement) parts.push(segment(n));
  return parts.reverse().join(">");
}

function resolve(root, path) {
  let n = root;
  for (const seg of path.split(">")) {
    let next = null;
    for (const c of n.children) if (segment(c) === seg) { next = c; break; }
    if (!next) return null;
    n = next;
  }
  return n;
}

// Только контейнерные теги, способные иметь собственную прокрутку —
// пропускаем тысячи <span>/<i>/<td>/<option>/<svg>/<path> и не дёргаем layout на каждом узле.
const SCROLL_TAGS = new Set([
  "DIV", "SECTION", "MAIN", "ASIDE", "UL", "OL", "TBODY", "FORM", "ARTICLE", "NAV", "TEXTAREA", "PRE"
]);

// Отслеживаем реально прокрученные блоки пассивным capture-слушателем:
// перед перерисовкой окна читаем только 0–3 реально прокрученных элемента вместо
// полного TreeWalker по сотням контейнеров и принудительного Layout.
const ROOT_SEL = ".application, .app.window-app, #wh-sector, #wh-hud, .wh-aw, #wh-env-widget, #wh-nl-widget, [data-wh-scroll-root]";
const _scrolledByRoot = new WeakMap();
const _applyGenByRoot = new WeakMap();
const _applyRafByRoot = new WeakMap();
let _scrollHooked = false;
let _scrollKeeperInstalled = false;

function ensureScrollTracker() {
  if (_scrollHooked || typeof document === "undefined") return;
  _scrollHooked = true;
  document.addEventListener("scroll", (ev) => {
    const el = ev.target;
    if (!(el instanceof HTMLElement)) return;
    const root = el.closest?.(ROOT_SEL);
    if (!root) return;
    let set = _scrolledByRoot.get(root);
    if (el.scrollTop || el.scrollLeft) {
      if (!set) { set = new Set(); _scrolledByRoot.set(root, set); }
      set.add(el);
    } else if (set) {
      set.delete(el);
    }
  }, { capture: true, passive: true });
}

/** Снимок прокрутки всех прокрученных потомков root (и самого root). */
export function snapshotScroll(root, { trackedOnly = false } = {}) {
  const out = [];
  if (!(root instanceof HTMLElement)) return out;
  if (trackedOnly && _scrollHooked) {
    const set = _scrolledByRoot.get(root);
    if (!set?.size) return out;
    for (const el of [...set]) {
      if (!el.isConnected || !root.contains(el)) { set.delete(el); continue; }
      const top = el.scrollTop, left = el.scrollLeft;
      if (top || left) out.push([el === root ? "" : pathOf(el, root), top, left]);
      else set.delete(el);
    }
    return out;
  }
  if (root.scrollTop || root.scrollLeft) out.push(["", root.scrollTop, root.scrollLeft]);
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT);
  for (let el = walker.nextNode(); el; el = walker.nextNode()) {
    if (!SCROLL_TAGS.has(el.tagName)) continue;
    if (el.scrollTop || el.scrollLeft) out.push([pathOf(el, root), el.scrollTop, el.scrollLeft]);
  }
  return out;
}

/** Вернуть снимок. Повтор через кадр — для содержимого, которое дорастает после раскладки. */
export function applyScroll(root, snap) {
  if (!snap?.length || !(root instanceof HTMLElement)) return;
  const prevRaf = _applyRafByRoot.get(root);
  if (prevRaf) cancelAnimationFrame(prevRaf);
  const gen = (_applyGenByRoot.get(root) || 0) + 1;
  _applyGenByRoot.set(root, gen);

  const put = () => {
    if (_applyGenByRoot.get(root) !== gen || !root.isConnected) return true;
    let set = _scrolledByRoot.get(root);
    let allExact = true;
    for (const [path, top, left] of snap) {
      const el = path ? resolve(root, path) : root;
      if (!el) { allExact = false; continue; }
      if (Math.abs(el.scrollTop - top) > 1) el.scrollTop = top;
      if (Math.abs(el.scrollLeft - left) > 1) el.scrollLeft = left;
      if (Math.abs(el.scrollTop - top) > 2 || Math.abs(el.scrollLeft - left) > 2) allExact = false;
      // Синхронно регистрируем восстановленный элемент до прихода асинхронного события scroll
      // (и в самом root, и в ближайшем .application корне для trackedOnly-снимков _preRender).
      if (el.scrollTop || el.scrollLeft) {
        if (!set) { set = new Set(); _scrolledByRoot.set(root, set); }
        set.add(el);
        const appRoot = el.closest?.(ROOT_SEL);
        if (appRoot && appRoot !== root) {
          let appSet = _scrolledByRoot.get(appRoot);
          if (!appSet) { appSet = new Set(); _scrolledByRoot.set(appRoot, appSet); }
          appSet.add(el);
        }
      }
    }
    return allExact;
  };
  const settled = put();
  // Повторный rAF нужен только если контейнер ещё не дорос до прежнего scrollTop (ленивые блоки).
  if (!settled) {
    const rafId = requestAnimationFrame(() => {
      if (_applyRafByRoot.get(root) === rafId) _applyRafByRoot.delete(root);
      put();
    });
    _applyRafByRoot.set(root, rafId);
  }
}

/** Для своего DOM: const restore = captureScroll(el); el.innerHTML = …; restore(); */
export function captureScroll(root) {
  const snap = snapshotScroll(root);
  return () => applyScroll(root, snap);
}

const SNAP = Symbol("whScrollSnap");

/** Глобально: снимок перед перерисовкой, возврат после неё — для всех окон. */
export function installScrollKeeper() {
  if (_scrollKeeperInstalled) return;
  _scrollKeeperInstalled = true;
  ensureScrollTracker();
  const AppV2 = foundry.applications.api.ApplicationV2;
  const preV2 = AppV2.prototype._preRender;
  AppV2.prototype._preRender = async function (context, options) {
    if (this.element instanceof HTMLElement && !this.element.matches(ROOT_SEL)) {
      this.element.setAttribute("data-wh-scroll-root", "");
    }
    if (this.rendered && this.element) this[SNAP] = snapshotScroll(this.element, { trackedOnly: true });
    return preV2.call(this, context, options);
  };
  Hooks.on("renderApplicationV2", app => {
    if (app.element instanceof HTMLElement && !app.element.matches(ROOT_SEL)) {
      app.element.setAttribute("data-wh-scroll-root", "");
    }
    const snap = app[SNAP]; app[SNAP] = null;
    if (snap?.length) applyScroll(app.element, snap);
  });

  // AppV1 (диалоги и старые окна): снимок там же, где V1 сохраняет свой scrollY.
  const AppV1 = foundry.appv1?.api?.Application ?? globalThis.Application;
  if (AppV1?.prototype?._saveScrollPositions) {
    const saveV1 = AppV1.prototype._saveScrollPositions;
    const unwrapEl = (v) => (v instanceof HTMLElement ? v : (v?.[0] ?? v));
    AppV1.prototype._saveScrollPositions = function (html) {
      const root = unwrapEl(html);
      if (root instanceof HTMLElement) this[SNAP] = snapshotScroll(root.closest?.(ROOT_SEL) || root, { trackedOnly: true });
      return saveV1.call(this, html);
    };
    Hooks.on("renderApplication", (app, html) => {
      const snap = app[SNAP]; app[SNAP] = null;
      const raw = unwrapEl(app.element) ?? unwrapEl(html);
      const root = raw instanceof HTMLElement ? (raw.closest?.(ROOT_SEL) || raw) : null;
      if (snap?.length && root) applyScroll(root, snap);
    });
  }
}
