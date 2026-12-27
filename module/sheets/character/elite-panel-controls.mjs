import { actorEliteList } from "../../helpers/elites.mjs";
import { NS } from "../../helpers/html.mjs";

// Старые персонажи могут иметь только предмет-маркер. Обычный талант с пометкой
// о происхождении сам по себе не даёт персонажу доступ к архетипу.
export function sheetEliteNames(actor) {
  const names = actorEliteList(actor);
  if (!names.length) {
    for (const item of actor.items || []) {
      const flags = item.flags?.[NS];
      if (item.type === "trait" && flags?.eliteMarker && flags.eliteGrant) names.push(flags.eliteGrant);
    }
  }
  return [...new Set(names)];
}

function selectWithin(parent, selector, current) {
  for (const el of parent.querySelectorAll(selector)) {
    if (el.tagName === "BUTTON") el.setAttribute("aria-pressed", String(el === current));
    else el.hidden = el !== current;
  }
}

export function usageStamp(period, combat = globalThis.game?.combat) {
  const manual = "manual-" + period;
  if (!combat?.id || !combat.round || combat.started === false) return manual;
  if (period === "Бой") return combat.id;
  if (period === "Раунд") return [combat.id, combat.round].join(".");
  if (period === "Ход") return [combat.id, combat.round, combat.turn ?? 0].join(".");
  return manual;
}

export function refreshUsage(btn) {
  const stamp = usageStamp(btn.dataset.period);
  const used = btn.dataset.stamp === stamp;
  btn.dataset.current = stamp;
  btn.setAttribute("aria-pressed", String(used));
  btn.textContent = btn.dataset.period + (used ? " · отмечено ✓" : " · отметить");
  btn.title = (used ? "Снять отметку. " : "Отметить применение. ") +
    (stamp.startsWith("manual-") ? "Сброс вручную." : "Сброс при смене периода в бою.");
}

let watchingCombat = false;
function watchUsage(root) {
  const selector = ".elq [data-elite-action='mark']";
  for (const btn of root.querySelectorAll("[data-elite-action='mark']")) refreshUsage(btn);
  if (watchingCombat || !globalThis.Hooks?.on) return;
  watchingCombat = true;
  const refresh = () => {
    for (const btn of document.querySelectorAll(selector)) refreshUsage(btn);
  };
  Hooks.on("updateCombat", refresh);
  Hooks.on("deleteCombat", refresh);
}

export function wireElitePanel(html, sheet) {
  const root = (html?.[0] ?? html)?.querySelector(".elq");
  if (!root || root.dataset.bound) return;
  root.dataset.bound = "1";
  watchUsage(root);
  // Состояние хранится на листе. Покупка перерисовывает его целиком.
  const view = sheet._eliteView ??= {};
  const renderConsole = async panel => {
    if (!panel || panel.dataset.loading || panel.childElementCount) return;
    panel.dataset.loading = "1";
    const name = panel.closest(".elq-card").dataset.name;
    panel.textContent = "Загрузка…";
    try {
      if (name === "Некрокузнец") {
        const [{ ensureActorTabStyle }, { mountNecronTab }] = await Promise.all([
          import("../../helpers/lazy-css.mjs"),
          import("../../necrons/tab.mjs")
        ]);
        await ensureActorTabStyle("necron");
        await mountNecronTab(sheet, panel);
      } else {
        const { renderNightTab } = await import("../../nightlords/tab.mjs");
        await renderNightTab(sheet, panel, name);
      }
      panel.scrollTop = view.cards?.get(name)?.consoleScroll || 0;
      panel.addEventListener("scroll", () => {
        const card = view.cards?.get(name);
        if (card && panel.isConnected && !panel.closest("[hidden]")) card.consoleScroll = panel.scrollTop;
      });
    } catch (error) {
      panel.textContent = "Пульт недоступен. Переключите вкладку, чтобы повторить.";
      console.error("Warhammer DBC | Пульт элитки", error);
    } finally { delete panel.dataset.loading; }
  };
  for (const panel of root.querySelectorAll(".elq-console:not([hidden])")) void renderConsole(panel);
  for (const list of root.querySelectorAll(".elq-list")) {
    if (!list.closest("[hidden]")) list.scrollTop = view.scroll || 0;
    list.addEventListener("scroll", () => {
      if (list.isConnected && !list.closest("[hidden]")) view.scroll = list.scrollTop;
    });
  }
  root.addEventListener("click", async event => {
    const btn = event.target.closest("button");
    if (!btn || btn.disabled || btn.closest(".elq-console")) return;
    event.preventDefault();
    event.stopPropagation();
    const card = btn.closest(".elq-card");
    const { eliteView: action, key, eliteAdd } = btn.dataset;
    if (action === "switch") {
      const next = [...root.querySelectorAll(".elq-card")].find(el => el.dataset.name === key);
      if (!next) return;
      selectWithin(root, ".elq-tabs button", btn);
      selectWithin(root, ".elq-card", next);
      view.active = key;
      view.scroll = next.querySelector(".elq-list").scrollTop;
      return;
    }
    const name = card.dataset.name;
    const state = (view.cards ??= new Map());
    if (!state.has(name)) state.set(name, {});
    const current = state.get(name);
    if (action === "item") {
      sheet.actor.items.get(key)?.sheet?.render(true);
      return;
    }
    if (action === "fold" || action === "traits" || action === "talents" || action === "console") {
      const body = card.querySelector(".elq-body");
      const fold = card.querySelector(".elq-fold");
      current.folded = body.hidden = action === "fold" && !body.hidden;
      fold.setAttribute("aria-expanded", String(!body.hidden));
      if (action !== "fold") {
        current.mode = action;
        selectWithin(card, ".elq-mode", btn);
        const pane = card.querySelector(".elq-" + action);
        selectWithin(card, ".elq-pane", pane);
        if (action === "console") await renderConsole(pane);
      }
      return;
    }
    if (action === "trait" || action === "talent") {
      const pane = btn.closest(".elq-pane");
      const open = btn.getAttribute("aria-expanded") !== "true";
      current[action] = open ? key : null;
      for (const el of pane.querySelectorAll(".elq-read")) el.setAttribute("aria-expanded", String(open && el === btn));
      for (const el of pane.querySelectorAll(".elq-text")) el.hidden = !open || el.dataset.key !== key;
      if (open && action === "talent") {
        const list = pane.querySelector(".elq-list");
        const row = btn.closest(".elq-row");
        const delta = row.getBoundingClientRect().bottom - list.getBoundingClientRect().bottom;
        if (delta > 0) list.scrollTop += Math.min(delta, row.getBoundingClientRect().top - list.getBoundingClientRect().top);
      }
      return;
    }
    if (btn.dataset.eliteAction && sheet.isEditable) {
      btn.disabled = true;
      try {
        const { elitePanelContext } = await import("./elite-panel.mjs");
        const { executeEliteAction } = await import("./elite-rule-tools.mjs");
        const panel = await elitePanelContext(sheet);
        const live = panel?.cards.find(c => c.name === name);
        const row = live && [...live.traits, ...live.talents].find(r => r.itemId === key);
        if (row) await executeEliteAction(sheet, row, btn.dataset.eliteAction, btn.dataset.current);
      } catch (error) {
        console.error("warhammer-dbc | Применение способности", error);
        ui.notifications.error("Не удалось применить способность.");
      } finally {
        btn.disabled = false;
      }
      return;
    }
    if (!eliteAdd || !sheet.isEditable) return;
    btn.disabled = true;
    try {
      const { addEliteTalent, restoreEliteTrait } = await import("./elite-panel.mjs");
      if (eliteAdd === "trait") return await restoreEliteTrait(sheet, name, key);
      await addEliteTalent(sheet, name, key, eliteAdd);
    } catch (error) {
      console.error("warhammer-dbc | Талант архетипа", error);
      ui.notifications.error("Не удалось добавить способность. Проверьте права и доступность компендиума.");
    } finally {
      btn.disabled = false;
    }
  });
}
