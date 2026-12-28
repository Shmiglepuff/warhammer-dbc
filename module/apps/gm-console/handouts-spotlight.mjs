// module/apps/gm-console/handouts-spotlight.mjs
// Раздатки 4 стилей Warhammer 40k (с Zero-Leak серверной дешифровкой секретных фрагментов!)
// и Прожектор арта (Art Spotlight) для мгновенного показа портретов/артов всем игрокам.

import {
  GMC_TPL, esc, cleanHtml, safeImg, setting, signedMod,
  makeAppBase, decorateApp, refuse, randomId, ensureGmcTemplates
} from "./util.mjs";
import {
  asGM, registerGMHandler, setWorldSetting, broadcast,
  resolveActor, userOwnsAny, findRecentMessage, notifyUser
} from "./sockets.mjs";
import { getPartyActors, getSkillsList, rollSkillCheck, verifyCheckMessage } from "./adapter.mjs";

const BaseApp = makeAppBase();
const ARCHIVE_SETTING = "gmcHandoutsArchive";

export const HANDOUT_STYLES = Object.freeze({
  slate:     "Инфопланшет (Data-Slate)",
  parchment: "Пергамент Империума",
  dossier:   "Досье Инквизиции",
  grimoire:  "Запретный Гримуар"
});

export function readHandoutsArchive() {
  const raw = setting(ARCHIVE_SETTING, null);
  const items = Array.isArray(raw?.items) ? globalThis.foundry.utils.deepClone(raw.items) : [];
  return { v: 1, items };
}

export async function saveHandoutsArchive(store) {
  if (!globalThis.game?.user?.isGM) return;
  await setWorldSetting(ARCHIVE_SETTING, store);
}

/**
 * Сформировать публичную (Zero-Leak!) копию раздатки для отправки игрокам.
 * НИКОГДА не включает `secretText` до серверной дешифровки!
 */
export function buildPublicHandoutPayload(item) {
  return {
    id: item.id,
    title: item.title,
    style: HANDOUT_STYLES[item.style] ? item.style : "slate",
    body: item.body || "",
    hasSecret: Boolean(String(item.secretText || "").trim()),
    secretSkill: item.secretSkill || "logic",
    secretMod: Number(item.secretMod) || 0
  };
}

const _consumedHandoutRolls = new Set();

/** Серверный Zero-Leak обработчик дешифровки секретной части раздатки. */
registerGMHandler("decodeHandoutSecret", async ({ handoutId, rollMessageId, actorUuid } = {}, userId) => {
  const caller = globalThis.game?.users?.get?.(userId);
  if (!caller) return { ok: false };
  const archive = readHandoutsArchive();
  const item = archive.items.find(h => h.id === handoutId);
  if (!item || !String(item.secretText || "").trim()) return { ok: false };

  // ГМ получает секрет сразу без броска
  if (caller.isGM) return { ok: true, secretText: item.secretText };

  const actor = resolveActor(actorUuid);
  if (!actor || !userOwnsAny(userId, actor)) return { ok: false };

  const replayKey = `${item.id}:${userId}:${rollMessageId}`;
  if (!rollMessageId || _consumedHandoutRolls.has(replayKey)) {
    notifyUser(userId, "Этот бросок уже использован для расшифровки.", "warn");
    return { ok: false };
  }

  const rollMsg = await findRecentMessage(m => m.id === rollMessageId, { tries: 8, delayMs: 120 });
  const verified = verifyCheckMessage(rollMsg, caller, {
    id: `handout:${item.id}`,
    skillKey: item.secretSkill || "logic",
    mod: Number(item.secretMod) || 0
  }, { expectedActor: actor });
  if (!verified?.ok || !verified.success) {
    if (rollMsg?.id) _consumedHandoutRolls.add(replayKey);
    notifyUser(userId, "Расшифровка не удалась — проверка провалена.", "warn");
    return { ok: false, failed: true };
  }
  _consumedHandoutRolls.add(replayKey);
  return { ok: true, secretText: item.secretText };
}, { auth: "active" });

/** Показать оверлей раздатки на клиенте (у игроков без текста секрета до дешифровки!). */
export function renderHandoutOverlay(payload) {
  if (typeof document === "undefined" || !payload) return null;
  const prev = document.getElementById("wh-handout-overlay");
  if (prev) {
    if (typeof prev._whCleanup === "function") prev._whCleanup();
    else prev.remove();
  }

  const overlay = document.createElement("div");
  overlay.id = "wh-handout-overlay";
  const styleCls = HANDOUT_STYLES[payload.style] ? `style-${payload.style}` : "style-slate";
  const skLbl = getSkillsList().find(s => s.key === payload.secretSkill)?.label || payload.secretSkill || "Логика";

  const secretBlock = payload.hasSecret
    ? `<div class="gmc-handout-secret">
        <div class="gmc-row-flex">
          <span><i class="fa-solid fa-lock"></i> Зашифрованный фрагмент (${esc(skLbl)} ${signedMod(payload.secretMod)})</span>
          <button type="button" class="gmc-btn gmc-btn-sm gmc-btn-pri" data-decode="1"><i class="fa-solid fa-key"></i> Расшифровать</button>
        </div>
      </div>`
    : "";

  overlay.innerHTML = `<article class="gmc-handout-sheet ${esc(styleCls)}">
    <button type="button" class="gmc-overlay-close" data-close="1" aria-label="Закрыть"><i class="fa-solid fa-xmark"></i></button>
    <h2 style="margin:0 0 12px;border-bottom:1px solid currentColor;padding-bottom:6px">${esc(payload.title || "Документ")}</h2>
    <div class="gmc-handout-body">${cleanHtml(String(payload.body || "").replace(/\n/g, "<br>"))}</div>
    ${secretBlock}
  </article>`;

  let closed = false;
  const onEsc = (ev) => { if (ev.key === "Escape") close(); };
  function close() {
    if (closed) return;
    closed = true;
    document.removeEventListener("keydown", onEsc);
    overlay.remove();
  }
  overlay._whCleanup = close;
  overlay.addEventListener("click", async (ev) => {
    if (ev.target === overlay || (ev.target instanceof Element && ev.target.closest("[data-close]"))) {
      close();
      return;
    }
    const btn = ev.target instanceof Element ? ev.target.closest("[data-decode]") : null;
    if (!btn) return;
    btn.disabled = true;
    try {
      let resp;
      if (globalThis.game?.user?.isGM) {
        resp = await asGM("decodeHandoutSecret", { handoutId: payload.id });
      } else {
        const ctrl = (globalThis.canvas?.tokens?.controlled ?? []).find(t => t?.actor?.isOwner)?.actor;
        const actor = ctrl || globalThis.game?.user?.character || getPartyActors().find(a => a.isOwner);
        if (!actor) {
          refuse("Выделите своего персонажа для проверки расшифровки.");
          btn.disabled = false;
          return;
        }
        const rolled = await rollSkillCheck(actor, payload.secretSkill || "logic", {
          mod: Number(payload.secretMod) || 0,
          promptId: `handout:${payload.id}`,
          labelOverride: `Расшифровка: ${payload.title}`
        });
        if (!rolled?.message) { btn.disabled = false; return; }
        resp = await asGM("decodeHandoutSecret", {
          handoutId: payload.id,
          rollMessageId: rolled.message.id,
          actorUuid: actor.uuid
        });
      }
      if (resp?.ok && resp.secretText) {
        const box = overlay.querySelector(".gmc-handout-secret");
        if (box) {
          box.innerHTML = `<div style="font-weight:700;margin-bottom:5px"><i class="fa-solid fa-unlock"></i> Расшифрованный секрет:</div>`
            + `<div>${cleanHtml(String(resp.secretText).replace(/\n/g, "<br>"))}</div>`;
        }
      } else {
        btn.disabled = false;
      }
    } catch {
      btn.disabled = false;
    }
  });

  document.addEventListener("keydown", onEsc);
  document.body.append(overlay);
  return overlay;
}

/** Показать раздатку всем игрокам (ZERO-LEAK payload!). */
export function broadcastHandout(item) {
  if (!globalThis.game?.user?.isGM || !item) return;
  const pub = buildPublicHandoutPayload(item);
  renderHandoutOverlay(pub);
  broadcast("whHandout", pub);
}

/* -------------------------------------------------------------------------- */
/*  Прожектор арта (Art Spotlight)                                            */
/* -------------------------------------------------------------------------- */

export function renderArtSpotlightOverlay(data) {
  if (typeof document === "undefined" || !data?.img) return null;
  const prev = document.getElementById("wh-art-spotlight");
  if (prev) {
    if (typeof prev._whCleanup === "function") prev._whCleanup();
    else prev.remove();
  }
  const overlay = document.createElement("div");
  overlay.id = "wh-art-spotlight";
  overlay.innerHTML = `<div class="gmc-spot-box">
    <button type="button" class="gmc-overlay-close" data-close="1" aria-label="Закрыть"><i class="fa-solid fa-xmark"></i></button>
    <img src="${esc(safeImg(data.img))}" alt="${esc(data.title || "")}">
    ${data.title ? `<h3 class="gmc-spot-title">${esc(data.title)}</h3>` : ""}
    ${data.subtitle ? `<p class="gmc-spot-sub">${esc(data.subtitle)}</p>` : ""}
  </div>`;
  let closed = false;
  const onEsc = (ev) => { if (ev.key === "Escape") close(); };
  function close() {
    if (closed) return;
    closed = true;
    document.removeEventListener("keydown", onEsc);
    overlay.remove();
  }
  overlay._whCleanup = close;
  overlay.addEventListener("click", (ev) => {
    if (ev.target === overlay || (ev.target instanceof Element && ev.target.closest("[data-close]"))) close();
  });
  document.addEventListener("keydown", onEsc);
  document.body.append(overlay);
  return overlay;
}

export function showArtSpotlight({ img = "", title = "", subtitle = "" } = {}) {
  if (!globalThis.game?.user?.isGM) return refuse("Прожектор арта доступен только ГМу.");
  if (!img) return refuse("Не указано изображение.");
  const payload = { img: safeImg(img), title: String(title || ""), subtitle: String(subtitle || "") };
  renderArtSpotlightOverlay(payload);
  broadcast("artSpotlight", payload);
}

export async function openSpotlightDialog() {
  if (!globalThis.game?.user?.isGM) return refuse("Только для ГМа.");
  const tok = globalThis.canvas?.tokens?.controlled?.[0];
  const scene = globalThis.canvas?.scene;
  const defImg = tok?.actor?.img || tok?.document?.texture?.src || (scene?.levels ? scene.firstLevel?.background : scene?.background)?.src || "";
  const defTitle = tok?.name || globalThis.canvas?.scene?.name || "";
  const DialogV2 = globalThis.foundry?.applications?.api?.DialogV2;
  const data = await DialogV2.prompt({
    window: { title: "Прожектор арта — показать всем игрокам" },
    classes: ["warhammer-dbc", "wh-gmc-dlg"],
    content: `<div class="gmc-form-grid">
      <label class="gmc-span2"><span>Путь к изображению</span><input type="text" name="img" value="${esc(defImg)}" autofocus></label>
      <label class="gmc-span2"><span>Заголовок</span><input type="text" name="title" value="${esc(defTitle)}"></label>
      <label class="gmc-span2"><span>Подпись</span><input type="text" name="subtitle" placeholder="Необязательно…"></label>
    </div>`,
    ok: {
      label: "Показать всем",
      callback: (_e, btn) => ({ img: btn.form.elements.img.value.trim(), title: btn.form.elements.title.value.trim(), subtitle: btn.form.elements.subtitle.value.trim() })
    },
    rejectClose: false
  });
  if (data?.img) showArtSpotlight(data);
}

export function openHandoutsApp() {
  if (!globalThis.game?.user?.isGM) return refuse("Архив раздаток доступен только ГМу.");
  const app = globalThis.foundry?.applications?.instances?.get?.("wh-gmc-handouts") ?? new HandoutsApp();
  app.render({ force: true });
  return app;
}

export class HandoutsApp extends BaseApp {
  static DEFAULT_OPTIONS = {
    id: "wh-gmc-handouts",
    classes: ["warhammer-dbc", "wh-gmc-app", "wh-gmc-handouts"],
    window: { title: "Раздатки и Прожектор Арта", icon: "fa-solid fa-envelope-open-text", resizable: true },
    position: { width: 660, height: 560 },
    actions: {
      openSpotlight: HandoutsApp.#onOpenSpotlight,
      newHandout: HandoutsApp.#onNewHandout,
      editHandout: HandoutsApp.#onEditHandout,
      showHandout: HandoutsApp.#onShowHandout,
      deleteHandout: HandoutsApp.#onDeleteHandout
    }
  };

  static PARTS = {
    main: { template: `${GMC_TPL}/handouts.hbs` }
  };

  async _prepareContext() {
    await ensureGmcTemplates([`${GMC_TPL}/handouts.hbs`]);
    const archive = readHandoutsArchive();
    const skMap = new Map(getSkillsList().map(s => [s.key, s.label]));
    return {
      items: archive.items.map(it => ({
        ...it,
        styleLabel: HANDOUT_STYLES[it.style] || it.style,
        hasSecret: Boolean(String(it.secretText || "").trim()),
        secretSkillLabel: skMap.get(it.secretSkill) || it.secretSkill || "Логика",
        secretModSigned: signedMod(it.secretMod || 0),
        preview: String(it.body || "").slice(0, 140)
      }))
    };
  }

  _onRender(ctx, opts) {
    super._onRender?.(ctx, opts);
    decorateApp(this.element);
  }

  static #onOpenSpotlight() { return openSpotlightDialog(); }

  static async #promptHandout(existing = null) {
    const DialogV2 = globalThis.foundry?.applications?.api?.DialogV2;
    const styleOpts = Object.entries(HANDOUT_STYLES).map(([k, l]) => `<option value="${k}"${k === (existing?.style || "slate") ? " selected" : ""}>${esc(l)}</option>`).join("");
    const skOpts = getSkillsList().map(s => `<option value="${esc(s.key)}"${s.key === (existing?.secretSkill || "logic") ? " selected" : ""}>${esc(s.label)}</option>`).join("");
    return DialogV2.prompt({
      window: { title: existing ? "Править раздатку" : "Новая раздатка 40k" },
      classes: ["warhammer-dbc", "wh-gmc-dlg"],
      content: `<div class="gmc-form-grid">
        <label><span>Заголовок</span><input type="text" name="title" value="${esc(existing?.title || "")}" placeholder="Перехваченная вокс-сводка" autofocus></label>
        <label><span>Оформление</span><select name="style">${styleOpts}</select></label>
        <label class="gmc-span2"><span>Основной текст (виден всем)</span><textarea name="body" class="gmc-textarea">${esc(existing?.body || "")}</textarea></label>
        <label class="gmc-span2"><span>Секретный фрагмент (Zero-Leak — только после проверки)</span><textarea name="secretText" class="gmc-textarea" style="min-height:68px" placeholder="Необязательно…">${esc(existing?.secretText || "")}</textarea></label>
        <label><span>Навык дешифровки</span><select name="secretSkill">${skOpts}</select></label>
        <label><span>Модификатор проверки</span><input type="number" name="secretMod" value="${existing?.secretMod ?? -10}" step="5"></label>
      </div>`,
      ok: {
        label: "Сохранить",
        callback: (_e, btn) => {
          const f = btn.form.elements;
          return {
            id: existing?.id || randomId(8),
            title: f.title.value.trim() || "Документ",
            style: f.style.value,
            body: f.body.value,
            secretText: f.secretText.value,
            secretSkill: f.secretSkill.value,
            secretMod: Number(f.secretMod.value) || 0
          };
        }
      },
      rejectClose: false
    });
  }

  static async #onNewHandout() {
    const it = await HandoutsApp.#promptHandout(null);
    if (!it) return;
    const store = readHandoutsArchive();
    store.items.unshift(it);
    await saveHandoutsArchive(store);
    this.render();
  }

  static async #onEditHandout(_ev, target) {
    const store = readHandoutsArchive();
    const cur = store.items.find(x => x.id === target.dataset.id);
    if (!cur) return;
    const next = await HandoutsApp.#promptHandout(cur);
    if (!next) return;
    const idx = store.items.findIndex(x => x.id === cur.id);
    store.items[idx] = next;
    await saveHandoutsArchive(store);
    this.render();
  }

  static #onShowHandout(_ev, target) {
    const store = readHandoutsArchive();
    const it = store.items.find(x => x.id === target.dataset.id);
    if (it) broadcastHandout(it);
  }

  static async #onDeleteHandout(_ev, target) {
    const store = readHandoutsArchive();
    store.items = store.items.filter(x => x.id !== target.dataset.id);
    await saveHandoutsArchive(store);
    this.render();
  }
}
