// module/apps/cogitator/cast.mjs
// Трансляция когитатора «всем на экран» (CogCast + castShow + гидратация на ready).

import { esc } from "../../helpers/html.mjs";
import { NS, getCog, userQualifiesBinary } from "./model.mjs";
import { scrapText, buildCogStyle, safeImgUrl, renderBody } from "./render-text.mjs";
import { typeOut } from "./effects.mjs";

function stopCastScrap(el) {
  if (el?._scrap) {
    clearInterval(el._scrap);
    el._scrap = null;
  }
}

function startCastScrap(el) {
  stopCastScrap(el);
  if (!el || !el.isConnected || el.classList.contains("min")) return;
  const scraps = el.querySelectorAll(".cog-scrapcode[data-len]");
  if (!scraps.length) return;
  el._scrap = setInterval(() => {
    if (!el.isConnected) { stopCastScrap(el); return; }
    if (document.hidden || el.classList.contains("min")) return;
    scraps.forEach(s => { s.textContent = scrapText(Number(s.dataset.len) || 40); });
  }, 140);
}

/** Очистить таймер скрапкода трансляции, только если закрывается именно транслируемый журнал. */
export function clearCastScrapFor(journalId) {
  const castEl = document.getElementById("wh-cog-cast");
  if (!castEl) return;
  if (!journalId || castEl.dataset.journalId === String(journalId)) {
    stopCastScrap(castEl);
  }
}

export const CogCast = {
  journalId: null,
  _lastPage: null,
  isCasting(jid) { return !!this.journalId && (!jid || this.journalId === jid); },
  _saveState(payload) {
    if (!game.user?.isGM) return;
    game.settings.set(NS, "cogCastState", payload).catch(err => {
      console.warn("warhammer-dbc | cogCastState:", err);
    });
  },
  async start(app) {
    if (!game.user?.isGM) return;
    const j = app.journal;
    const L = CONST.DOCUMENT_OWNERSHIP_LEVELS;
    if (j && (j.ownership?.default ?? 0) < L.OBSERVER) {
      const grant = await foundry.applications.api.DialogV2.confirm({
        window: { title: "Доступ игроков к Когитатору" },
        classes: ["warhammer-dbc", "wh-holo"],
        content: `<p>Когитатор <b>«${esc(getCog(j)?.title || j.name)}»</b> сейчас скрыт от игроков — без доступа они увидят экран ошибки.</p><p>Открыть доступ <b>Наблюдатель</b> всем игрокам перед трансляцией?</p>`,
        rejectClose: false
      });
      if (grant) {
        await j.update({ "ownership.default": L.OBSERVER });
      } else {
        ui.notifications?.warn(`Когитатор «${getCog(j)?.title || j.name}» остаётся скрыт от игроков.`);
      }
    }
    this.journalId = app.journalId; this._lastPage = null;
    this.page(app, true);
    ui.notifications.info(`Когитатор «${getCog(j)?.title || ""}» выведен на экраны игроков.`);
  },
  page(app, force = false) {
    if (!game.user?.isGM || !this.isCasting(app.journalId)) return;
    if (!force && this._lastPage === app.currentPageId) return;
    this._lastPage = app.currentPageId;
    const d = getCog(app.journal);
    const page = app._page(d, app.currentPageId);
    this._saveState({
      op: force ? "open" : "page",
      journalId: app.journalId,
      pageId: page?.id || "",
      crt: !!d?.theme?.crt,
      ts: Date.now()
    });
  },
  stop() {
    if (!this.journalId) return;
    this.journalId = null; this._lastPage = null;
    this._saveState({ op: "close", ts: Date.now() });
  }
};

/** Полноэкранный монитор у игрока (не окно Foundry — поверх сцены). */
export function castShow(op, data = {}) {
  let el = document.getElementById("wh-cog-cast");
  if (op === "close") {
    if (el) {
      stopCastScrap(el);
      if (el._typeTimer) { clearTimeout(el._typeTimer); el._typeTimer = null; }
      if (el._closeTimer) { clearTimeout(el._closeTimer); el._closeTimer = null; }
      el.classList.add("power-off");
      el._closeTimer = setTimeout(() => {
        el._closeTimer = null;
        el.remove();
      }, 520);
    }
    document.getElementById("wh-cog-cast-pill")?.remove();
    return;
  }

  // При показе/переключении страницы разворачиваем монитор и удаляем устаревшую плашку свёрнутой трансляции.
  document.getElementById("wh-cog-cast-pill")?.remove();

  const fresh = !el;
  if (!el) {
    el = document.createElement("div");
    el.id = "wh-cog-cast";
    document.body.appendChild(el);
  } else {
    if (el._closeTimer) { clearTimeout(el._closeTimer); el._closeTimer = null; }
    if (el._typeTimer) { clearTimeout(el._typeTimer); el._typeTimer = null; }
  }
  el.dataset.journalId = String(data?.journalId || "");

  const j = data?.journalId ? game.journal?.get(data.journalId) : null;
  const d = j ? getCog(j) : null;
  const page = d ? (d.pages?.find(p => p.id === data.pageId) || d.pages?.[0] || null) : null;
  const title = d?.title || j?.name || data?.title || "КОГИТАТОР";
  const style = buildCogStyle(d, page);
  const crt = d ? !!d.theme?.crt : !!data?.crt;
  const image = safeImgUrl(page?.image || "");
  const qualifies = d ? userQualifiesBinary(d) : false;
  const html = page
    ? renderBody(page, { clickable: false, qualifies, gmView: false, unlocked: false })
    : esc("СИГНАЛ КОГИТАТОРА НЕДОСТУПЕН (НЕТ ДОСТУПА К ЖУРНАЛУ).");

  el.classList.remove("min", "power-off");
  el.innerHTML = `
    <div class="cast-veil"></div>
    <div class="cast-monitor">
      <div class="cast-bezel">
        <div class="cast-head"><span class="led"></span><b>${esc(title)}</b><em>ТРАНСЛЯЦИЯ ГМ</em>
          <button type="button" class="cast-min" data-tooltip="Свернуть"><i class="fa-solid fa-window-minimize"></i></button>
          ${!page ? `<button type="button" class="cast-close" data-tooltip="Закрыть недоступный сигнал"><i class="fa-solid fa-xmark"></i></button>` : ""}</div>
        <div class="cog-screen ${crt ? "cog-crt" : ""} cast-screen ${fresh ? "power-on" : ""}" style="${esc(style)}">
          ${image ? `<div class="cog-image-frame"><img class="cog-image" src="${esc(image)}" alt=""/></div>` : ""}
          <pre class="cog-body">${html}</pre>
        </div>
        <div class="cast-foot"><span>+++ ЗАПРОС ПРИНЯТ · ПОЖАЛУЙСТА, ОЖИДАЙТЕ +++</span><span class="rivets"><i></i><i></i><i></i></span></div>
      </div>
    </div>`;

  el.querySelector(".cast-min").addEventListener("click", () => {
    el.classList.add("min");
    stopCastScrap(el);
    let pill = document.getElementById("wh-cog-cast-pill");
    if (!pill) {
      pill = document.createElement("button");
      pill.id = "wh-cog-cast-pill"; pill.type = "button";
      pill.innerHTML = `<span class="led"></span>ТРАНСЛЯЦИЯ КОГИТАТОРА`;
      pill.addEventListener("click", () => {
        el.classList.remove("min");
        pill.remove();
        startCastScrap(el);
      });
      document.body.appendChild(pill);
    }
  });

  el.querySelector(".cast-close")?.addEventListener("click", () => {
    stopCastScrap(el);
    el.remove();
    document.getElementById("wh-cog-cast-pill")?.remove();
  });

  const body = el.querySelector(".cog-body");
  startCastScrap(el);
  el._typeTimer = setTimeout(() => { el._typeTimer = null; typeOut(body); }, fresh ? 450 : 0);
}

// Гидратация активной трансляции для игроков, подключившихся позже.
let _castHydrated = false;
export function hydrateCogCast() {
  if (_castHydrated || globalThis.game?.user?.isGM) return;
  _castHydrated = true;
  if (typeof document === "undefined" || document.getElementById("wh-cog-cast")) return;
  try {
    const st = globalThis.game?.settings?.get?.(NS, "cogCastState");
    if (st && (st.op === "open" || st.op === "page") && st.journalId) {
      castShow(st.op, st);
    }
  } catch { /* настройка ещё не зарегистрирована */ }
}

if (globalThis.Hooks?.once) {
  Hooks.once("ready", hydrateCogCast);
  if (globalThis.game?.ready) queueMicrotask(hydrateCogCast);
}
