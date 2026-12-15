// module/apps/relations/dialogs/known-npcs-dialog.mjs
// Пульт ГМа «Знакомые НПС»: открытие доступа игрокам без раскрытия статблока.

import { NPC_STATUSES } from "../../../constants/relations.mjs";
import { esc } from "../../../helpers/html.mjs";
import { WhDialog } from "../../../helpers/dialog.mjs";
import {
  loadRelationsRegistry,
  resolveActorPortrait,
  setKnownNpc
} from "../store.mjs";
import { partyCharacters, allNpcActors } from "./shared.mjs";

/**
 * Пульт ГМа: управление тем, какие НПС знакомы всем игрокам или конкретным персонажам (без раскрытия статов).
 */
export function openKnownNpcsManager({ focusNpcId = "", focusPcId = "" } = {}) {
  if (!globalThis.game?.user?.isGM) return;
  const npcs = allNpcActors();
  const pcs = partyCharacters();

  if (!npcs.length) {
    ui.notifications?.info("В мире пока нет НПС-актёров (все персонажи принадлежат игрокам).");
    return;
  }

  let selectedId = (focusNpcId && npcs.some(a => a.id === focusNpcId)) ? focusNpcId : npcs[0].id;
  let listFilter = "all";
  let listSearch = "";

  const renderBody = () => {
    const curReg = loadRelationsRegistry();
    const visibleCount = npcs.filter(a => (curReg.knownNpcs[a.id]?.scope || "none") !== "none").length;
    const hiddenCount = npcs.length - visibleCount;
    const listHtml = npcs.map(a => {
      const kn = curReg.knownNpcs[a.id];
      const scope = kn?.scope || "none";
      const isShown = scope !== "none";
      const matchFlt = listFilter === "all" || (listFilter === "shown" ? isShown : !isShown);
      const matchQ = !listSearch || a.name.toLowerCase().includes(listSearch);
      const badgeCls = scope === "all" ? "is-known" : (scope === "selected" && kn?.allowedActorIds?.length ? "is-party" : "is-hidden");
      const badgeTxt = scope === "all" ? "Всем" : (scope === "selected" && kn?.allowedActorIds?.length ? `${kn.allowedActorIds.length} ПК` : "Скрыт");
      const toggleTip = scope === "all" ? "1 клик: скрыть от игроков" : "1 клик: открыть всем игрокам";
      return `
        <div class="relkm-row ${a.id === selectedId ? "is-on" : ""}" style="${matchFlt && matchQ ? "" : "display:none"}"
          data-nid="${esc(a.id)}" data-scope="${scope}" data-search="${esc(a.name.toLowerCase())}">
          <button type="button" class="relkm-sel cg-raw" data-nid="${esc(a.id)}">
            <img src="${esc(resolveActorPortrait(a, kn?.img || ""))}" alt=""/>
            <span class="relkm-nm">${esc(a.name)}</span>
          </button>
          <button type="button" class="relkm-qvis cg-raw reld-tag ${badgeCls}" data-qvis="${esc(a.id)}" data-tooltip="${esc(toggleTip)}">
            <i class="fa-solid ${isShown ? "fa-eye" : "fa-eye-slash"}" aria-hidden="true"></i> ${badgeTxt}
          </button>
        </div>`;
    }).join("");

    const selActor = npcs.find(a => a.id === selectedId) || npcs[0];
    const kn = curReg.knownNpcs[selActor.id] || {
      actorId: selActor.id,
      name: selActor.name,
      img: resolveActorPortrait(selActor),
      role: selActor.system?.archetype || "",
      faction: selActor.system?.lineageOrigin || "",
      status: "alive",
      publicNote: "",
      scope: "none",
      allowedActorIds: focusPcId ? [focusPcId] : []
    };

    const statusOpts = NPC_STATUSES.map(s =>
      `<option value="${s.key}" ${kn.status === s.key ? "selected" : ""}>${esc(s.label)}</option>`
    ).join("");

    const pcChecks = pcs.length
      ? pcs.map(pc => {
        const checked = (kn.allowedActorIds || []).includes(pc.id) || (kn.scope === "none" && pc.id === focusPcId);
        return `
          <label class="relkm-pc-chk">
            <input type="checkbox" name="allowedPc" value="${esc(pc.id)}" ${checked ? "checked" : ""}/>
            <img src="${esc(resolveActorPortrait(pc))}" alt=""/>
            <span>${esc(pc.name)}</span>
          </label>`;
      }).join("")
      : `<div class="relkm-empty">Нет персонажей игроков</div>`;

    return `
      <div class="wh-relkm">
        <aside class="relkm-rail">
          <input type="search" class="relkm-search" value="${esc(listSearch)}" placeholder="Найти НПС…"/>
          <div class="relkm-flts">
            <button type="button" class="relkm-flt cg-raw ${listFilter === "all" ? "is-on" : ""}" data-km-flt="all">Все (${npcs.length})</button>
            <button type="button" class="relkm-flt cg-raw ${listFilter === "shown" ? "is-on" : ""}" data-km-flt="shown">Открыты (${visibleCount})</button>
            <button type="button" class="relkm-flt cg-raw ${listFilter === "hidden" ? "is-on" : ""}" data-km-flt="hidden">Скрыты (${hiddenCount})</button>
          </div>
          <div class="relkm-list">${listHtml}</div>
          <div class="relkm-bulk">
            <button type="button" class="relkm-bulk-btn cg-raw" data-km-bulk="all" data-tooltip="Открыть всех отображаемых НПС в списке для всех игроков"><i class="fa-solid fa-eye"></i> Всем</button>
            <button type="button" class="relkm-bulk-btn cg-raw" data-km-bulk="none" data-tooltip="Скрыть всех отображаемых НПС в списке от игроков"><i class="fa-solid fa-eye-slash"></i> Скрыть</button>
          </div>
        </aside>
        <section class="relkm-editor" data-nid="${esc(selActor.id)}">
          <div class="relkm-head">
            <img src="${esc(resolveActorPortrait(selActor, kn.img))}" alt=""/>
            <div>
              <b>${esc(selActor.name)}</b>
              <small>Переключатели видимости сохраняются мгновенно · игроки видят только досье без статов</small>
            </div>
          </div>

          <div class="reld-section">
            <span class="reld-lbl">Кому знаком этот НПС (мгновенно)</span>
            <div class="relkm-scopes">
              <label class="relkm-sc ${kn.scope === "none" ? "is-on" : ""}"><input type="radio" name="scope" value="none" ${kn.scope === "none" ? "checked" : ""}/><i class="fa-solid fa-eye-slash"></i><span>Скрыт</span></label>
              <label class="relkm-sc ${kn.scope === "all" ? "is-on" : ""}"><input type="radio" name="scope" value="all" ${kn.scope === "all" ? "checked" : ""}/><i class="fa-solid fa-eye"></i><span>Всем игрокам</span></label>
              <label class="relkm-sc ${kn.scope === "selected" ? "is-on" : ""}"><input type="radio" name="scope" value="selected" ${kn.scope === "selected" ? "checked" : ""}/><i class="fa-solid fa-users"></i><span>Выбранным ПК</span></label>
            </div>
          </div>

          <div class="relkm-pcs" style="${kn.scope === "selected" ? "" : "display:none"}">
            <span class="reld-lbl">Персонажи, знакомые с этим НПС</span>
            <div class="relkm-pc-grid">${pcChecks}</div>
          </div>

          <div class="relkm-grid2">
            <label class="reld-fld">
              <span class="reld-lbl">Титул / Роль</span>
              <input type="text" name="role" value="${esc(kn.role || "")}" maxlength="120" placeholder="Инквизитор, Капитан, Скупщик…"/>
            </label>
            <label class="reld-fld">
              <span class="reld-lbl">Фракция / Место</span>
              <input type="text" name="faction" value="${esc(kn.faction || "")}" maxlength="120" placeholder="Ордо Еретикус, Порт-Странник…"/>
            </label>
          </div>

          <label class="reld-fld">
            <span class="reld-lbl">Статус (виден игрокам)</span>
            <select name="status">${statusOpts}</select>
          </label>

          <label class="reld-fld">
            <span class="reld-lbl">Публичное досье (известно игрокам)</span>
            <textarea name="publicNote" rows="3" maxlength="1200" placeholder="Что персонажи знают об этом НПС: приметы, репутация, последняя встреча…">${esc(kn.publicNote || "")}</textarea>
          </label>

          <div class="relkm-actions">
            <button type="button" class="relkm-save cg-raw"><i class="fa-solid fa-floppy-disk"></i> Сохранить досье</button>
          </div>
        </section>
      </div>`;
  };

  let dlg = null;
  const wire = (html) => {
    const root = html?.[0] || html;
    if (!root) return;
    const rerender = () => {
      const scrollTop = root.querySelector(".relkm-list")?.scrollTop || 0;
      const wrap = root.querySelector(".wh-relkm");
      if (wrap) {
        wrap.outerHTML = renderBody();
        const nextList = root.querySelector(".relkm-list");
        if (nextList) nextList.scrollTop = scrollTop;
        wire(root);
      }
    };

    const readEditorPayload = () => {
      const ed = root.querySelector(".relkm-editor");
      const aid = ed?.dataset?.nid || selectedId;
      const actor = npcs.find(a => a.id === aid);
      const scope = ed?.querySelector("input[name=scope]:checked")?.value || "none";
      const allowedActorIds = [...(ed?.querySelectorAll("input[name=allowedPc]:checked") || [])].map(i => i.value);
      return {
        actor,
        payload: {
          actorId: aid,
          name: actor?.name || "",
          img: resolveActorPortrait(actor),
          scope,
          allowedActorIds,
          role: ed?.querySelector("input[name=role]")?.value || "",
          faction: ed?.querySelector("input[name=faction]")?.value || "",
          status: ed?.querySelector("select[name=status]")?.value || "alive",
          publicNote: ed?.querySelector("textarea[name=publicNote]")?.value || ""
        }
      };
    };

    const searchEl = root.querySelector(".relkm-search");
    const rows = [...root.querySelectorAll(".relkm-row")];
    const applyListFilter = () => {
      listSearch = String(searchEl?.value || "").trim().toLowerCase();
      rows.forEach(r => {
        const isShown = (r.dataset.scope || "none") !== "none";
        const matchFlt = listFilter === "all" || (listFilter === "shown" ? isShown : !isShown);
        const matchQ = !listSearch || (r.dataset.search || "").includes(listSearch);
        r.style.display = (matchFlt && matchQ) ? "" : "none";
      });
    };
    searchEl?.addEventListener("input", applyListFilter);

    root.querySelectorAll(".relkm-flt[data-km-flt]").forEach(fb => {
      fb.addEventListener("click", () => {
        listFilter = fb.dataset.kmFlt || "all";
        root.querySelectorAll(".relkm-flt").forEach(b => b.classList.toggle("is-on", b === fb));
        applyListFilter();
      });
    });

    root.querySelectorAll(".relkm-sel[data-nid]").forEach(btn => btn.addEventListener("click", () => {
      selectedId = btn.dataset.nid || selectedId;
      rerender();
    }));

    // Мгновенный 1-клик переключатель видимости прямо в строке списка (Скрыт ↔ Всем)
    root.querySelectorAll(".relkm-qvis[data-qvis]").forEach(btn => btn.addEventListener("click", async (ev) => {
      ev.stopPropagation();
      const aid = btn.dataset.qvis || "";
      const actor = npcs.find(a => a.id === aid);
      if (!aid || !actor) return;
      const curReg = loadRelationsRegistry();
      const prev = curReg.knownNpcs[aid] || null;
      const nextScope = prev?.scope === "all" ? "none" : "all";
      const ok = await setKnownNpc({
        ...(prev || {}),
        actorId: aid,
        name: actor.name,
        img: resolveActorPortrait(actor, prev?.img || ""),
        scope: nextScope
      });
      if (ok) rerender();
    }));

    // Массовое открытие/скрытие всех видимых по текущему фильтру НПС
    root.querySelectorAll(".relkm-bulk-btn[data-km-bulk]").forEach(btn => btn.addEventListener("click", async () => {
      const targetScope = btn.dataset.kmBulk === "all" ? "all" : "none";
      const visibleIds = rows.filter(r => r.style.display !== "none").map(r => r.dataset.nid).filter(Boolean);
      if (!visibleIds.length) return;
      const curReg = loadRelationsRegistry();
      let changed = 0;
      for (const aid of visibleIds) {
        const actor = npcs.find(a => a.id === aid);
        if (!actor) continue;
        const prev = curReg.knownNpcs[aid] || null;
        if ((prev?.scope || "none") === targetScope) continue;
        const ok = await setKnownNpc({
          ...(prev || {}),
          actorId: aid,
          name: actor.name,
          img: resolveActorPortrait(actor, prev?.img || ""),
          scope: targetScope
        });
        if (ok) changed++;
      }
      if (changed) {
        ui.notifications?.info(targetScope === "all" ? `Открыто для всех игроков: ${changed} НПС.` : `Скрыто от игроков: ${changed} НПС.`);
        rerender();
      }
    }));

    // Мгновенное сохранение при клике на Скрыт / Всем игрокам / Выбранным ПК или галочки ПК
    const pcsWrap = root.querySelector(".relkm-pcs");
    const scopeLabels = [...root.querySelectorAll(".relkm-sc")];
    root.querySelectorAll("input[name=scope]").forEach(rad => {
      rad.addEventListener("change", async () => {
        scopeLabels.forEach(l => l.classList.toggle("is-on", Boolean(l.querySelector("input:checked"))));
        if (pcsWrap) pcsWrap.style.display = rad.value === "selected" ? "" : "none";
        const { payload } = readEditorPayload();
        const ok = await setKnownNpc(payload);
        if (ok) rerender();
      });
    });

    root.querySelectorAll("input[name=allowedPc]").forEach(chk => {
      chk.addEventListener("change", async () => {
        const { payload } = readEditorPayload();
        const ok = await setKnownNpc(payload);
        if (ok) rerender();
      });
    });

    root.querySelector(".relkm-save")?.addEventListener("click", async () => {
      const { actor, payload } = readEditorPayload();
      const ok = await setKnownNpc(payload);
      if (ok) {
        ui.notifications?.info(`Досье НПС «${actor?.name || ""}» сохранено.`);
        rerender();
      }
    });
  };

  dlg = new WhDialog({
    title: "Знакомые НПС — Допуск для игроков",
    content: renderBody(),
    buttons: {
      close: { icon: `<i class="fa-solid fa-xmark"></i>`, label: "Закрыть" }
    },
    default: "close",
    render: wire
  }, { classes: ["warhammer-dbc", "wh-cog", "wh-holo", "wh-rel-dialog", "wh-relkm-dialog"], width: 740 });
  dlg.render(true);
}
