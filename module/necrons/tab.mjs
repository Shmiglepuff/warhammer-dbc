// module/necrons/tab.mjs
// ════════════════════════════════════════════════════════════════════════
//  Точка входа вкладки «ГРОБНИЦА» / «НЕКРОКУЗНЯ» листа персонажа.
//  Строго привязана к `.tab[data-tab="necron"] > .ncr-root` и безопасно
//  обновляется при правках актёра (вкладка никогда не пустеет!).
// ════════════════════════════════════════════════════════════════════════
import { necronTabFor } from "../constants/necrons/core.mjs";
import { renderNecronTabHTML } from "./tab-render.mjs";
import { wireNecrosmithConsole } from "./console.mjs";
import { wireProtocolsAndArcana } from "./protocols.mjs";

const openCodex = (actor, section) => import("./guide.mjs").then(m => m.openNecronCodex({ actor, section }));

export async function mountNecronTab(app, root) {
  const actor = app?.actor;
  if (!actor || !root) return;
  if (!necronTabFor(actor)) {
    root.innerHTML = "";
    return;
  }
  const scrollEl = root.closest(".tab-body, .sheet-body") || root;
  const keepScroll = scrollEl.scrollTop || 0;
  root.innerHTML = renderNecronTabHTML(actor);
  if (keepScroll) scrollEl.scrollTop = keepScroll;

  const editable = Boolean(app.isEditable);
  const on = (sel, fn) => root.querySelectorAll(sel).forEach(el => el.addEventListener("click", async ev => {
    ev.preventDefault();
    if (el.disabled || el.hasAttribute("disabled") || el.dataset.busy === "1") return;
    if (!editable && el.dataset.ncr !== "open-codex") return;
    el.dataset.busy = "1";
    try {
      await fn(el.dataset, el);
    } catch (err) {
      console.error("Warhammer DBC | necron tab action:", err);
    } finally {
      delete el.dataset.busy;
    }
  }));

  if (!editable) {
    root.querySelectorAll("button:not([data-ncr='open-codex']), input, select").forEach(el => { el.disabled = true; });
  }

  on('[data-ncr="open-codex"]', (d) => openCodex(actor, d.sec || "overview"));
  wireNecrosmithConsole(on, actor);
  wireProtocolsAndArcana(on, root, actor);
}

export { mountNecronTab as renderNecronTab };
