import { WhDialog as Dialog } from "../helpers/dialog.mjs";
import { esc } from "../helpers/html.mjs";
// ─────────────────────────────────────────────────────────────────────────────
//  ВАРИАНТЫ ТОКЕНА — «в шлеме / без шлема» и прочие облики.
//
//  ГМ заранее собирает набор картинок на акторе, игрок переключает облик сам
//  из меню токена. Набор живёт во флаге актора, а не в настройках мира:
//  так он переезжает вместе с актором в компендиум и обратно.
//
//  Флаг: warhammer-dbc.tokenVariants = [{ id, label, img }]
// ─────────────────────────────────────────────────────────────────────────────

const SYSTEM = "warhammer-dbc";
const FLAG   = "tokenVariants";

// В v13 FilePicker переехал в namespace, в v12 он глобальный — берём что есть.
const FP = () => foundry.applications?.apps?.FilePicker?.implementation || globalThis.FilePicker;

/** Набор вариантов актора (всегда массив клонированных записей, безопасных для правок). */
export function tokenVariants(actor) {
  const list = actor?.getFlag(SYSTEM, FLAG);
  return Array.isArray(list)
    ? list.filter(v => v && v.img).map(v => ({ ...v }))
    : [];
}

/** Текущая картинка токена — чтобы подсветить выбранный вариант. */
function currentImg(tokenDoc) {
  return tokenDoc?.texture?.src || "";
}

/**
 * Применить облик. Игроку достаточно прав на актора: он меняет свой токен,
 * а не чужие. Прототип трогаем только по галочке — иначе смена шлема в одной
 * сцене молча переписала бы облик по умолчанию для всех остальных.
 */
async function applyVariant(tokenDoc, img, alsoPrototype) {
  await tokenDoc.update({ "texture.src": img });
  const protoActor = tokenDoc.baseActor ?? globalThis.game?.actors?.get?.(tokenDoc.actorId) ?? tokenDoc.actor;
  if (alsoPrototype && protoActor?.isOwner) {
    await protoActor.update({ "prototypeToken.texture.src": img });
  }
}

/** Палитра обликов: превью, подпись, отметка текущего. */
export function showVariantPalette(tokenDoc) {
  const actor = tokenDoc.actor;
  const list  = tokenVariants(actor);
  const cur   = currentImg(tokenDoc);
  const isGM  = game.user.isGM;

  if (!list.length) {
    if (!isGM) return ui.notifications.info("Для этого персонажа мастер не задал вариантов токена.");
    return showVariantManager(actor);
  }

  const cards = list.map(v => `
    <button type="button" class="tv-card ${v.img === cur ? "on" : ""}" data-img="${esc(v.img)}"
            data-tooltip="${esc(v.label || "")}">
      <img src="${esc(v.img)}"/>
      <span class="tv-card-lbl">${esc(v.label || "Без названия")}</span>
    </button>`).join("");

  const dlg = new Dialog({
    title: `Облик токена — ${actor?.name ?? "токен"}`,
    content: `<div class="wh-token-variants">
      <div class="tv-list">${cards}</div>
      <label class="tv-proto">
        <input type="checkbox" id="tv-proto"/>
        Запомнить как облик по умолчанию (прототип токена)
      </label>
      ${isGM ? `<button type="button" class="tv-manage">Управление набором</button>` : ""}
    </div>`,
    buttons: { close: { label: "Закрыть" } },
    default: "close",
    render: html => {
      const root = html instanceof HTMLElement ? html : html?.[0];
      if (!root) return;
      root.querySelectorAll(".tv-card").forEach(btn => btn.addEventListener("click", async ev => {
        const img = ev.currentTarget.dataset.img;
        const proto = root.querySelector("#tv-proto")?.checked;
        try {
          await applyVariant(tokenDoc, img, proto);
          dlg.close();
        } catch (err) {
          console.error("warhammer-dbc | token-variants applyVariant:", err);
          ui.notifications?.error(`Облик токена: не удалось применить вариант — ${err?.message || err}`);
        }
      }));
      root.querySelector(".tv-manage")?.addEventListener("click", () => { dlg.close(); showVariantManager(actor); });
    }
  }, { classes: ["dialog", "warhammer-dbc", "wh-holo"], width: 460 });
  dlg.render(true);
}

/** Управление набором — только ГМ. Добавление файлом или папкой целиком. */
export function showVariantManager(actor) {
  if (!game.user.isGM) return;

  const draw = () => {
    const list = tokenVariants(actor);
    const rows = list.length ? list.map((v, i) => {
      const base = String(v.img || "").split("/").pop() || "";
      return `
      <div class="tvm-row" data-idx="${i}">
        <img src="${esc(v.img)}"/>
        <input type="text" class="tvm-label" value="${esc(v.label || "")}" placeholder="Название облика"/>
        <span class="tvm-path" data-tooltip="${esc(v.img)}">${esc(base)}</span>
        <button type="button" class="tvm-del" data-tooltip="Убрать из набора">✕</button>
      </div>`;
    }).join("") : `<div class="tvm-empty">Набор пуст. Добавьте картинки токенов.</div>`;

    return `<div class="wh-token-variants-mgr">
      <div class="tvm-hint">Игроки увидят эти облики в меню своего токена и смогут
        переключаться сами. Название — то, что они прочитают: «В шлеме», «Без шлема».</div>
      <div class="tvm-list">${rows}</div>
      <div class="tvm-acts">
        <button type="button" class="tvm-add">+ Картинка</button>
        <button type="button" class="tvm-add-folder">+ Папка целиком</button>
        <button type="button" class="tvm-add-current">+ Текущий токен</button>
      </div>
    </div>`;
  };

  const dlg = new Dialog({
    title: `Варианты токена — ${actor.name}`,
    content: draw(),
    buttons: { close: { label: "Готово" } },
    default: "close",
    render: html => wireManager(html, actor, dlg, draw)
  }, { classes: ["dialog", "warhammer-dbc", "wh-holo"], width: 520 });
  dlg.render(true);
}

function wireManager(html, actor, dlg, draw) {
  const root = html instanceof HTMLElement ? html : html?.[0];
  if (!root) return;
  const list  = () => tokenVariants(actor).map(v => ({ ...v }));
  const save  = async (arr) => {
    await actor.setFlag(SYSTEM, FLAG, arr);
    const nextHtml = draw();
    dlg.data.content = nextHtml;
    if (dlg._v2?.options) dlg._v2.options.content = nextHtml;
    dlg.render(true);
  };
  const newId = () => foundry.utils.randomID(8);
  // Имя файла без расширения — сносная подпись по умолчанию.
  const labelFromPath = (p) => {
    const raw = String(p || "").split("/").pop() || "";
    let decoded = raw;
    try { decoded = decodeURIComponent(raw); } catch { decoded = raw; }
    return decoded.replace(/\.[^.]+$/, "");
  };

  root.querySelectorAll(".tvm-del").forEach(btn => btn.addEventListener("click", async ev => {
    const i = Number(ev.currentTarget.closest(".tvm-row")?.dataset.idx);
    if (!Number.isInteger(i) || i < 0) return;
    try {
      const arr = list();
      arr.splice(i, 1);
      await save(arr);
    } catch (err) {
      console.error("warhammer-dbc | token-variants removeVariant:", err);
      ui.notifications?.error(`Варианты токена: не удалось удалить облик — ${err?.message || err}`);
    }
  }));

  // Подписи сохраняем на уходе фокуса, чтобы не дёргать флаг на каждой букве.
  root.querySelectorAll(".tvm-label").forEach(inp => inp.addEventListener("change", async ev => {
    const i = Number(ev.currentTarget.closest(".tvm-row")?.dataset.idx);
    if (!Number.isInteger(i) || i < 0) return;
    try {
      const arr = list();
      if (arr[i]) {
        arr[i] = { ...arr[i], label: ev.currentTarget.value };
        await actor.setFlag(SYSTEM, FLAG, arr);
      }
    } catch (err) {
      console.error("warhammer-dbc | token-variants rename:", err);
      ui.notifications?.error(`Варианты токена: не удалось сохранить подпись — ${err?.message || err}`);
    }
  }));

  root.querySelector(".tvm-add")?.addEventListener("click", () => {
    const picker = new (FP())({
      type: "image",
      current: actor.prototypeToken?.texture?.src || "",
      callback: async (path) => {
        try {
          const arr = list();
          if (arr.some(v => v.img === path)) return ui.notifications.info("Этот облик уже в наборе.");
          arr.push({ id: newId(), label: labelFromPath(path), img: path });
          await save(arr);
        } catch (err) {
          console.error("warhammer-dbc | token-variants add:", err);
          ui.notifications?.error(`Варианты токена: не удалось добавить облик — ${err?.message || err}`);
        }
      }
    });
    picker.browse();
  });

  root.querySelector(".tvm-add-folder")?.addEventListener("click", () => {
    const picker = new (FP())({
      type: "folder",
      callback: async (path, fp) => {
        try {
          const source = fp?.activeSource || picker?.activeSource || "data";
          let res;
          try { res = await FP().browse(source, path); }
          catch (e) { return ui.notifications.error("Не удалось прочитать папку: " + e.message); }
          const imgs = (res?.files || []).filter(f => /\.(webp|png|jpe?g|gif|svg|avif)$/i.test(f));
          if (!imgs.length) return ui.notifications.warn("В папке нет картинок.");
          const arr = list();
          let added = 0;
          for (const f of imgs) {
            if (arr.some(v => v.img === f)) continue;
            arr.push({ id: newId(), label: labelFromPath(f), img: f });
            added++;
          }
          await save(arr);
          ui.notifications.info(`Добавлено обликов: ${added}.`);
        } catch (err) {
          console.error("warhammer-dbc | token-variants addFolder:", err);
          ui.notifications?.error(`Варианты токена: не удалось добавить папку — ${err?.message || err}`);
        }
      }
    });
    picker.browse();
  });

  root.querySelector(".tvm-add-current")?.addEventListener("click", async () => {
    try {
      const controlled = canvas?.tokens?.controlled || [];
      const matched = controlled.find(t =>
        (actor.uuid && t.actor?.uuid === actor.uuid)
        || (actor.id && t.actor?.id === actor.id)
      );
      const img = matched?.document?.texture?.src
               || actor.prototypeToken?.texture?.src;
      if (!img) return ui.notifications.warn("Не удалось определить текущий токен.");
      const arr = list();
      if (arr.some(v => v.img === img)) return ui.notifications.info("Этот облик уже в наборе.");
      arr.push({ id: newId(), label: labelFromPath(img), img });
      await save(arr);
    } catch (err) {
      console.error("warhammer-dbc | token-variants addCurrent:", err);
      ui.notifications?.error(`Варианты токена: не удалось добавить текущий токен — ${err?.message || err}`);
    }
  });
}

let _installed = false;

/**
 * Кнопка в меню токена. Игроку показываем, только если облики заданы и токен
 * его — чужие переодевать нельзя. ГМу — всегда, чтобы собирать набор.
 */
export function initTokenVariants() {
  if (_installed) return;
  _installed = true;
  Hooks.on("renderTokenHUD", (hud, html, data) => {
    const tokenDoc = hud.object?.document;
    const actor    = tokenDoc?.actor;
    if (!actor) return;

    const isGM  = game.user.isGM;
    const owns  = actor.isOwner;
    const count = tokenVariants(actor).length;
    if (!isGM && (!owns || !count)) return;

    const el = html instanceof HTMLElement ? html : html?.[0];
    if (!el) return;
    // Разметка меню токена между версиями Foundry менялась — пробуем варианты,
    // в крайнем случае вешаем кнопку в сам корень меню.
    const col = el.querySelector(".col.left") || el.querySelector(".col-left")
             || el.querySelector(".left") || el;
    if (el.querySelector(".wh-token-variant-btn")) return;   // без дублей при перерисовке

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "control-icon wh-token-variant-btn";
    btn.dataset.action = "whTokenVariant";
    btn.dataset.tooltip = count
      ? `Облик токена (${count})`
      : "Варианты токена — набор пуст";
    btn.innerHTML = `<i class="fas fa-masks-theater"></i>${count ? `<span class="wh-tv-count">${count}</span>` : ""}`;
    btn.addEventListener("click", ev => {
      ev.preventDefault();
      ev.stopPropagation();
      // ГМу правый клик открывает управление набором сразу.
      showVariantPalette(tokenDoc);
    });
    btn.addEventListener("contextmenu", ev => {
      ev.preventDefault();
      ev.stopPropagation();
      if (game.user.isGM) showVariantManager(actor);
    });
    col.appendChild(btn);
  });
}
