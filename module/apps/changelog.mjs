// module/apps/changelog.mjs
// 7-темное реликвийное окно «История изменений» Warhammer DBC (ApplicationV2).

import { esc } from "../helpers/html.mjs";
import { ensureStyle } from "../helpers/lazy-css.mjs";
import { decorateCogFrame } from "../sheets/v2/legacy-sheet.mjs";
import { CHANGELOG_RELEASES, GITHUB_RELEASES_URL } from "../constants/changelogs.mjs";

const ApplicationV2 = globalThis.foundry?.applications?.api?.ApplicationV2 ?? class {};

const KIND_META = {
  added:    { icon: "fa-sparkles",      cls: "is-add" },
  improved: { icon: "fa-arrow-trend-up", cls: "is-imp" },
  fixed:    { icon: "fa-wrench",         cls: "is-fix" }
};

function fmtChangelogInline(raw) {
  return esc(raw)
    .replace(/`([^`\n]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[\s(«—-])\*([^*\n]+)\*(?=[\s).,;:!?»—-]|$)/g, "$1<em>$2</em>");
}

let _instance = null;

export class WarhammerChangelogApp extends ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: "wh-changelog-viewer",
    classes: ["warhammer-dbc", "wh-cog", "wh-holo", "wh-changelog-app"],
    position: { width: 820, height: 640 },
    window: {
      title: "Warhammer DBC — История изменений",
      icon: "fa-solid fa-scroll",
      resizable: true
    }
  };

  constructor(options = {}) {
    super(options);
    this._selectedVersion = options.version || CHANGELOG_RELEASES[0]?.version || "";
    this._showAll = Boolean(options.showAll);
    this._railScrollTop = 0;
  }

  _installedVersion() {
    return String(globalThis.game?.system?.version || "").trim();
  }

  async _renderHTML() {
    await ensureStyle("settings");
    const installed = this._installedVersion();
    const list = CHANGELOG_RELEASES;
    const active = list.find(r => r.version === this._selectedVersion) || list[0];
    const shown = this._showAll ? list : (active ? [active] : []);

    const navHtml = list.map(r => {
      const isAct = !this._showAll && r.version === active?.version;
      const isInst = installed && r.version === installed;
      return `<button type="button" class="cg-raw whcl-ver ${isAct ? "is-on" : ""} ${r.major ? "is-major" : ""}" data-cl-ver="${esc(r.version)}">
        <span class="whcl-ver-top"><b>v${esc(r.version)}</b>${isInst ? `<em class="whcl-tag">установлена</em>` : (r.major ? `<em class="whcl-tag is-maj">крупный</em>` : "")}</span>
        <small>${esc(r.codename)}</small>
        <span class="whcl-date">${esc(r.date)}</span>
      </button>`;
    }).join("");

    const bodyHtml = shown.map(r => {
      const isInst = installed && r.version === installed;
      const secs = (r.sections || []).map(sec => {
        const meta = KIND_META[sec.kind] || { icon: "fa-circle-dot", cls: "" };
        const items = (sec.items || []).map(txt => `<li>${fmtChangelogInline(txt)}</li>`).join("");
        return `<section class="whcl-sec ${meta.cls}">
          <header class="whcl-sec-h"><i class="fa-solid ${meta.icon}" aria-hidden="true"></i><span>${esc(sec.title)}</span><em>${sec.items.length}</em></header>
          <ul class="whcl-list">${items}</ul>
        </section>`;
      }).join("");
      return `<article class="whcl-rel">
        <header class="whcl-rel-head">
          <div class="whcl-rel-title">
            <span class="whcl-vbadge">v${esc(r.version)}</span>
            <h2>${esc(r.codename)}</h2>
            ${isInst ? `<span class="whcl-pill-cur">Текущая версия</span>` : ""}
          </div>
          <div class="whcl-rel-date"><i class="fa-regular fa-calendar" aria-hidden="true"></i> ${esc(r.date)}</div>
          ${r.summary ? `<p class="whcl-summary">${fmtChangelogInline(r.summary)}</p>` : ""}
        </header>
        <div class="whcl-secs">${secs}</div>
      </article>`;
    }).join("");

    const wrap = document.createElement("div");
    wrap.className = "whcl-root";
    wrap.innerHTML = `
      <aside class="whcl-rail" aria-label="Версии системы">
        <div class="whcl-rail-head">
          <i class="fa-solid fa-book-bookmark" aria-hidden="true"></i>
          <span>РЕЛИЗЫ</span>
          <em>${list.length}</em>
        </div>
        <button type="button" class="cg-raw whcl-all-btn ${this._showAll ? "is-on" : ""}" data-cl-all="1">
          <i class="fa-solid fa-layer-group" aria-hidden="true"></i> Показать все версии
        </button>
        <div class="whcl-rail-list">${navHtml}</div>
      </aside>
      <section class="whcl-main">
        <div class="whcl-scroll">${bodyHtml}</div>
        <footer class="whcl-foot">
          <span class="whcl-inst">Установлено: <b>v${esc(installed || list[0]?.version || "—")}</b></span>
          <a class="whcl-gh" href="${esc(GITHUB_RELEASES_URL)}" target="_blank" rel="noopener noreferrer">
            <i class="fa-brands fa-github" aria-hidden="true"></i> Релизы на GitHub
          </a>
        </footer>
      </section>`;
    return wrap;
  }

  _replaceHTML(result, content) {
    content.replaceChildren(result);
  }

  _onRender(context, options) {
    super._onRender?.(context, options);
    decorateCogFrame(this.element);
    const rail = this.element.querySelector(".whcl-rail-list");
    if (rail && this._railScrollTop > 0) rail.scrollTop = this._railScrollTop;
    this.element.querySelectorAll("[data-cl-ver]").forEach(btn => {
      btn.addEventListener("click", () => {
        this._railScrollTop = rail ? rail.scrollTop : 0;
        this._showAll = false;
        this._selectedVersion = btn.dataset.clVer || "";
        this.render({ force: false });
      });
    });
    this.element.querySelector("[data-cl-all]")?.addEventListener("click", () => {
      this._railScrollTop = rail ? rail.scrollTop : 0;
      this._showAll = !this._showAll;
      this.render({ force: false });
    });
  }

  async close(options) {
    if (_instance === this) _instance = null;
    return super.close(options);
  }
}

export function openChangelog(options = {}) {
  if (!_instance) _instance = new WarhammerChangelogApp(options);
  else if (options.version) {
    _instance._showAll = false;
    _instance._selectedVersion = options.version;
  }
  _instance.render({ force: true });
  return _instance;
}
