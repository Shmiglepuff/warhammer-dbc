// module/apps/bestiary/app.mjs
// Контроллер диалога «Кузница Бестиария»: отрисовка, асинхронный превью комплекта, материализация актёров и слушатели.

import {
  generateBestiary, generateSquad, scaleBestiaryRecord, createBestiaryActor,
  createBestiaryHorde, resolveKitPreview, syncExistingBestiaryArt, defaultSceneCenter
} from "../bestiary-engine.mjs";
import { shipForgeView, sfRollPlan, sfCreate, loadShipLib } from "../ship-forge.mjs";
import { WhDialog as Dialog } from "../../helpers/dialog.mjs";
import { ensureStyle, ensureStyles } from "../../helpers/lazy-css.mjs";
import {
  NS, LIST_STEP, number, plural, initialState, catalog, byId,
  variantOf, selectedEntry, selectedBase, selectedRecord
} from "./state.mjs";
import { headerHtml, sidebarHtml, listHtml, detailHtml, catalogView } from "./view-catalog.mjs";
import { generatorView } from "./view-generator.mjs";

let dialog = null;
let root = null;
let state = null;
let kitToken = 0;
let busyToken = 0;
let searchTimer = null;

function draw() {
  if (!root || !state) return;
  const scroll = root.querySelector(".bf-list")?.scrollTop || 0;
  const tree = root.querySelector(".bf-tree")?.scrollTop || 0;
  root.innerHTML = `<section class="wh-bestiary ${state.busy ? "busy" : ""}">${headerHtml(state)}${state.tab === "ships" ? shipForgeView(state.sf) : state.tab === "generator" ? generatorView(state) : catalogView(state)}
    <footer class="bf-status"><span><i class="fa-solid fa-shield-halved"></i> Только ГМ · существующие актёры и компендии не изменяются</span><span>${state.tab === "ships" ? "Корабли складываются в папку «Кузница: Верфь»" : "Актёры складываются в папку «Кузница Бестиария → фракция → происхождение»"}</span></footer></section>`;
  const list = root.querySelector(".bf-list"); if (list) list.scrollTop = scroll;
  const tr = root.querySelector(".bf-tree"); if (tr) tr.scrollTop = tree;
}

function drawPart(selector, html) {
  const el = root?.querySelector(selector);
  if (el) el.innerHTML = html;
}

function drawBrowse() {
  if (!state) return;
  const tree = root?.querySelector(".bf-tree")?.scrollTop || 0;
  drawPart(".bf-side", sidebarHtml(state));
  drawPart(".bf-browser", listHtml(state));
  const tr = root?.querySelector(".bf-tree"); if (tr) tr.scrollTop = tree;
  const input = root?.querySelector('[data-filter="query"]');
  if (input && document.activeElement !== input && state.query) { input.focus(); input.setSelectionRange(input.value.length, input.value.length); }
}

function drawList() {
  if (!state) return;
  const list = root?.querySelector(".bf-list")?.scrollTop || 0;
  drawPart(".bf-browser", listHtml(state));
  const el = root?.querySelector(".bf-list"); if (el) el.scrollTop = list;
}

function drawDetail() {
  if (!state) return;
  drawPart(".bf-detail", detailHtml(state));
}

async function loadKit() {
  if (!state) return;
  const token = ++kitToken;
  const spin = setTimeout(() => {
    if (token !== kitToken || !state) return;
    state.kit = null;
    drawDetail();
  }, 45);
  try {
    const kit = await resolveKitPreview(selectedBase(state));
    clearTimeout(spin);
    if (token !== kitToken || !state) return;
    state.kit = kit;
  } catch (error) {
    clearTimeout(spin);
    if (token !== kitToken || !state) return;
    console.error("Warhammer DBC | Кузница: комплект", error);
    state.kit = [];
  }
  if (token !== kitToken || !state) return;
  const scroll = root?.querySelector(".bf-detail-scroll")?.scrollTop || 0;
  drawDetail();
  const el = root?.querySelector(".bf-detail-scroll"); if (el) el.scrollTop = scroll;
}

async function ensureFolder(record) {
  let parent = null;
  for (const name of ["Кузница Бестиария", record.faction, record.subfaction].filter(Boolean)) {
    let folder = game.folders.find(f => f.type === "Actor" && f.name === name && (f.folder?.id || null) === (parent?.id || null));
    if (!folder) folder = await Folder.create({ name, type: "Actor", folder: parent?.id || null });
    parent = folder;
  }
  return parent?.id || null;
}

async function materialize(records, { placeToken = false } = {}) {
  const st = state;
  if (!records.length || !st || st.busy) return;
  const token = ++busyToken;
  st.busy = true;
  root?.querySelectorAll("button").forEach(button => { button.disabled = true; });
  const missing = [];
  try {
    const created = [];
    for (let i = 0; i < records.length; i++) {
      const record = records[i];
      const folder = await ensureFolder(record);
      const size = canvas?.grid?.size || 100;
      const center = defaultSceneCenter();
      const position = { x: center.x + (i % 5) * size, y: center.y + Math.floor(i / 5) * size };
      const result = await createBestiaryActor(record, { folder, placeToken, position });
      created.push(result.actor);
      missing.push(...result.missing.map(item => ({ ...item, actor: record.name })));
    }
    ui.notifications.info(`Кузница: создано ${created.length} ${plural(created.length, "противник", "противника", "противников")}.`);
    if (missing.length) {
      console.warn("Warhammer DBC | Неразрешённые предметы Кузницы:", missing);
      ui.notifications.warn(`Не найдено предметов: ${missing.length}. Подробности — в консоли; проверьте компендии мира.`);
    }
    if (created.length === 1 && !placeToken) created[0].sheet?.render(true);
  } catch (error) {
    console.error("Warhammer DBC | Кузница Бестиария:", error);
    ui.notifications.error(`Кузница: ${error.message || "не удалось создать противника"}`);
  } finally {
    st.busy = false;
    if (state === st && token === busyToken && root) draw();
  }
}

function selectedCopies() {
  const base = selectedBase(state);
  const threat = state.detailThreat || base.threat;
  const name = state.detailName || "";
  const n = Math.max(1, Math.min(20, state.count || 1));
  if (n === 1) return [selectedRecord(state)];
  const seed = foundry.utils.randomID(8);
  return Array.from({ length: n }, (_, i) => scaleBestiaryRecord(base, { threat, name, variance: state.variance, seed: `${seed}:${i}` }));
}

function generate() {
  const g = state.gen, seed = g.seed || foundry.utils.randomID(12);
  const roll = g.role || g.preset === "random" ? generateBestiary : generateSquad;
  const records = roll(catalog(), { ...g, seed });
  if (!records.length) ui.notifications.warn("Нет подходящих профилей. Проверьте происхождение, роль и предел угрозы.");
  return records;
}

function select(id) {
  const record = byId(id);
  state.selectedId = record.id;
  const query = state.query.trim().toLowerCase();
  if (record.template && query && !state.variants[record.id]) {
    const hit = record.variants.find(v => `${v.variantLabel} ${v.variantGroup}`.toLowerCase().includes(query));
    if (hit) state.variants[record.id] = hit.id;
  }
  const base = variantOf(state, record);
  state.detailThreat = base.threat; state.detailName = base.name;
  root?.querySelectorAll(".bf-row.selected").forEach(el => el.classList.remove("selected"));
  root?.querySelector(`.bf-row[data-id="${CSS.escape(record.id)}"]`)?.classList.add("selected");
  loadKit();
}

function wire() {
  root.addEventListener("input", event => {
    const target = event.target;
    if (target.dataset.filter === "query") {
      state.query = target.value; state.limit = LIST_STEP;
      clearTimeout(searchTimer);
      searchTimer = setTimeout(drawBrowse, 180);
      return;
    }
    if (target.hasAttribute("data-detail-name")) { state.detailName = target.value; return; }
    if (target.hasAttribute("data-count")) { state.count = Math.max(1, Math.min(20, number(target.value) || 1)); return; }
    if (target.dataset.sf && target.type === "text") {
      const k = target.dataset.sf;
      if (k === "name" && state.sf.plan) state.sf.plan.name = target.value; else if (k === "seed") state.sf.seed = target.value.trim();
      return;
    }
    if (target.dataset.gen && target.type !== "checkbox" && target.tagName !== "SELECT") {
      state.gen[target.dataset.gen] = target.type === "number" ? number(target.value) : target.value;
    }
  });
  root.addEventListener("change", event => {
    const target = event.target;
    if (target.dataset.filter === "role") { state.role = target.value; state.limit = LIST_STEP; drawBrowse(); return; }
    if (target.hasAttribute("data-count")) { drawPart(".bf-detail", detailHtml(state)); return; }
    if (target.hasAttribute("data-variance")) { state.variance = target.checked; return; }
    if (target.hasAttribute("data-variant")) {
      state.variants[state.selectedId] = target.value;
      state.detailName = variantOf(state, selectedEntry(state)).name;
      loadKit();
      return;
    }
    if (target.dataset.sf && target.type !== "text") {
      const k = target.dataset.sf, sf = state.sf;
      if (k === "placeToken") { sf.placeToken = target.checked; return; }
      if (k === "model") { if (sf.plan) sf.plan.model = target.value; draw(); return; }
      sf[k] = target.value;
      if (k === "faction" || k === "cat") sf.hull = "";
      draw();
      return;
    }
    if (target.dataset.gen) {
      const key = target.dataset.gen;
      state.gen[key] = target.type === "checkbox" ? target.checked : target.type === "number" ? Math.max(1, Math.min(20, number(target.value) || 1)) : target.value;
      if (!["placeToken", "name"].includes(key)) state.generated = [];
      if (key === "faction") { state.gen.origin = ""; state.gen.role = ""; }
      draw();
    }
  });
  root.addEventListener("click", async event => {
    const el = event.target.closest("[data-action]");
    if (!el || el.disabled) return;
    const action = el.dataset.action;
    const value = el.dataset.value;
    if (action === "fold") {
      event.stopPropagation();
      state.openFactions.has(value) ? state.openFactions.delete(value) : state.openFactions.add(value);
      drawBrowse();
      return;
    }
    if (action === "bf-tab" || action === "tab") {
      event.preventDefault();
      event.stopPropagation();
      state.tab = el.dataset.tab; draw(); if (state.tab === "catalog") loadKit();
      if (state.tab === "ships") { try { await loadShipLib(); } catch (e) { ui.notifications.error(`Верфь: ${e.message}`); } draw(); }
    }
    else if (action === "sf-roll" || action === "sf-reroll") {
      const sf = state.sf;
      if (sf.busy) return;
      sf.busy = true; draw();
      try {
        if (action === "sf-roll") sf.plan = null;
        sf.plan = await sfRollPlan(sf, action === "sf-roll" ? "all" : value);
      } catch (err) {
        console.error("Warhammer DBC | Верфь:", err);
        ui.notifications.error(`Верфь: ${err.message || "ошибка генерации корабля"}`);
      } finally {
        sf.busy = false; draw();
      }
    }
    else if (action === "sf-cond") { state.sf.cond = value; draw(); }
    else if (action === "sf-fill") {
      const sf = state.sf;
      if (sf.busy) return;
      sf.fill = value;
      if (sf.plan) {
        sf.busy = true; draw();
        try { sf.plan = await sfRollPlan(sf, "cargo"); }
        catch (err) { console.error("Warhammer DBC | Верфь груз:", err); ui.notifications.error(`Верфь: ${err.message || "ошибка генерации груза"}`); }
        finally { sf.busy = false; }
      }
      draw();
    }
    else if (action === "sf-rel") { state.sf.relation = value; draw(); }
    else if (action === "sf-seed") { state.sf.seed = foundry.utils.randomID(8); draw(); }
    else if (action === "sf-create") {
      const sf = state.sf;
      if (sf.busy) return;
      sf.busy = true; el.disabled = true;
      try { await sfCreate(sf); }
      catch (err) {
        console.error("Warhammer DBC | Верфь создание:", err);
        ui.notifications.error(`Верфь: ${err.message || "не удалось спустить корабль на воду"}`);
      } finally {
        sf.busy = false; el.disabled = false; draw();
      }
    }
    else if (action === "source") { state.source = value; state.faction = ""; state.origin = ""; state.limit = LIST_STEP; drawBrowse(); }
    else if (action === "threat") { state.threat = number(value); state.limit = LIST_STEP; drawBrowse(); }
    else if (action === "faction") {
      if (value && state.faction === value && !state.origin) state.openFactions.has(value) ? state.openFactions.delete(value) : state.openFactions.add(value);
      else if (value) state.openFactions.add(value);
      state.faction = value; state.origin = ""; state.limit = LIST_STEP; drawBrowse();
    }
    else if (action === "origin") { state.faction = el.dataset.faction; state.origin = value; state.limit = LIST_STEP; drawBrowse(); }
    else if (action === "clear") { Object.assign(state, { query: "", faction: "", origin: "", role: "", threat: 0, source: "forge", limit: LIST_STEP }); drawBrowse(); }
    else if (action === "more") { state.limit += LIST_STEP; drawList(); }
    else if (action === "select") select(el.dataset.id);
    else if (action === "detail-threat") { state.detailThreat = number(value); const s = root.querySelector(".bf-detail-scroll")?.scrollTop || 0; drawDetail(); const d = root.querySelector(".bf-detail-scroll"); if (d) d.scrollTop = s; }
    else if (action === "count") { state.count = Math.max(1, Math.min(20, state.count + number(el.dataset.delta))); drawPart(".bf-detail", detailHtml(state)); }
    else if (action === "create-servitor") {
      game.warhammerDBC?.openServitorCreator?.();
    }
    else if (action === "import-statblock") {
      import("../statblock-importer.mjs").then(m => m.openStatblockImporter?.());
    }
    else if (action === "sync-art") {
      el.disabled = true;
      try {
        const res = await syncExistingBestiaryArt();
        ui.notifications.info(`Бестиарий: обновлены арты/токены — компендиум: ${res.packUpdated}, мир: ${res.worldUpdated}.`);
      } catch (err) {
        console.error("Warhammer DBC | Обновление артов Бестиария:", err);
        ui.notifications.error(err.message);
      } finally { el.disabled = false; }
    }
    else if (action === "create") await materialize(selectedCopies());
    else if (action === "create-place") await materialize(selectedCopies(), { placeToken: true });
    else if (action === "create-horde") {
      const st = state;
      if (!st || st.busy) return;
      const token = ++busyToken;
      st.busy = true;
      root?.querySelectorAll("button").forEach(b => { b.disabled = true; });
      try {
        const rec = selectedRecord(st);
        const folder = await ensureFolder(rec);
        const { actor, missing } = await createBestiaryHorde(rec, { magnitude: Math.max(15, st.count > 1 ? st.count * 10 : 30), folder });
        ui.notifications.info(`Кузница: создана Орда «${actor.name}».`);
        if (missing.length) ui.notifications.warn(`Не найдено предметов: ${missing.length}.`);
        actor.sheet?.render(true);
      } catch (err) {
        console.error("Warhammer DBC | Кузница Орды:", err);
        ui.notifications.error(`Кузница: ${err.message || "не удалось создать орду"}`);
      } finally {
        st.busy = false;
        if (state === st && token === busyToken && root) draw();
      }
    }
    else if (action === "gen-threat") { state.gen.threat = number(value); state.generated = []; draw(); }
    else if (action === "gen-count") { state.gen.count = Math.max(1, Math.min(20, state.gen.count + number(el.dataset.delta))); state.generated = []; draw(); }
    else if (action === "preview") { state.generated = generate(); draw(); }
    else if (action === "gen-preset") { state.gen.preset = value; state.generated = []; draw(); }
    else if (action === "gen-del") { state.generated.splice(number(el.dataset.index), 1); draw(); }
    else if (action === "gen-reroll") {
      const i = number(el.dataset.index), old = state.generated[i];
      if (old) {
        const forgeOnly = catalog().filter(e => e.forge);
        const sameRole = forgeOnly.filter(e => e.faction === old.faction && e.subfaction === old.subfaction && e.role === old.role);
        const sameSub  = forgeOnly.filter(e => e.faction === old.faction && e.subfaction === old.subfaction);
        const sameFac  = forgeOnly.filter(e => e.faction === old.faction);
        const withoutOld = (arr) => arr.filter(e => e.id !== old.id);
        const pool = withoutOld(sameRole).length ? withoutOld(sameRole)
          : withoutOld(sameSub).length ? withoutOld(sameSub)
          : withoutOld(sameFac).length ? withoutOld(sameFac)
          : sameFac.length ? sameFac
          : withoutOld(forgeOnly).length ? withoutOld(forgeOnly) : forgeOnly;
        const alt = generateBestiary(pool, { threat: old.threat, count: 1, seed: foundry.utils.randomID(8), variance: state.gen.variance });
        if (alt[0]) state.generated[i] = alt[0];
        draw();
      }
    }
    else if (action === "generate") await materialize(state.generated, { placeToken: state.gen.placeToken });
    else if (action === "open-generated") {
      const rec = state.generated[number(el.dataset.index)];
      if (rec) {
        state.tab = "catalog"; state.faction = rec.faction; state.origin = rec.family || rec.subfaction || ""; state.openFactions.add(rec.faction);
        state.selectedId = rec.templateId || rec.id;
        if (rec.templateId) state.variants[rec.templateId] = rec.id;
        state.detailThreat = rec.threat; state.detailName = rec.name; draw(); loadKit();
      }
    }
    else if (action === "seed") { state.gen.seed = foundry.utils.randomID(8); state.generated = []; draw(); }
    else if (action === "reset") { state.gen = initialState().gen; state.generated = []; draw(); }
  });
  root.addEventListener("keydown", event => {
    if (event.key === "Enter" && event.target.hasAttribute?.("data-detail-name")) { event.preventDefault(); materialize(selectedCopies()); }
  });
}

export async function openBestiary(options = {}) {
  if (!game.user.isGM) {
    ui.notifications.warn("Кузница Бестиария доступна только ГМ.");
    return null;
  }
  await ensureStyles(["bestiary", "ship"]);
  await ensureStyle("bestiary-rt");
  if (dialog?.rendered) {
    if (options.tab && state && options.tab !== state.tab) {
      state.tab = options.tab;
      draw();
      if (state.tab === "catalog") loadKit();
      else if (state.tab === "ships") loadShipLib().then(() => draw()).catch(e => ui.notifications.error(`Верфь: ${e.message}`));
    }
    dialog.bringToFront();
    return dialog;
  }
  state = initialState(options);
  const selected = selectedBase(state);
  state.detailThreat = selected.threat;
  state.detailName = selected.name;
  dialog = new Dialog({
    title: "Кузница Бестиария",
    content: `<div id="wh-bestiary-root"></div>`,
    buttons: {},
    render: html => {
      const host = html instanceof HTMLElement ? html : html?.[0];
      root = host?.querySelector("#wh-bestiary-root") || null;
      if (!root) return;
      if (!root.dataset.wired) { root.dataset.wired = "1"; wire(); }
      draw();
      if (state.tab === "ships") {
        loadShipLib().then(() => draw()).catch(e => ui.notifications.error(`Верфь: ${e.message}`));
      } else {
        loadKit();
      }
    },
    close: () => {
      ++kitToken;
      ++busyToken;
      clearTimeout(searchTimer);
      searchTimer = null;
      root = null;
      dialog = null;
    }
  }, {
    classes: ["dialog", NS, "wh-holo", "wh-bestiary-dialog"],
    width: Math.min(1400, Math.max(540, window.innerWidth - 40)),
    height: Math.min(900, Math.max(420, window.innerHeight - 40)),
    resizable: true
  });
  dialog.render(true);
  return dialog;
}
