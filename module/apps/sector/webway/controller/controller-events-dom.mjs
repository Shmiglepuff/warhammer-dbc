import { floatingPlan } from "../workshop/skyline-plan.mjs";
// module/apps/sector/webway/controller/controller-events-dom.mjs
// Клавиатурные горячие клавиши, сброс фокуса полей Досье и делегирование DOM-событий `.sx-webway`.

import { guideResults } from "../inspector/wayfinder.mjs";
import { setMapMode } from "./wayfinding.mjs";
import { wireMapFlight, flyCamera } from "../../keyboard-flight.mjs";
import { travel } from "../workshop/navigation.mjs";
import { cancelWorkshopDrag } from "../workshop/session.mjs";
import { libraryResults } from "../workshop/panel.mjs";
import { setSoundLevel } from "../commorragh/soundscape.mjs";
import { D, CB } from "../../state-storage.mjs";
import { renderOverviewListsHtml } from "../webway-inspector.mjs";
import {
  DEG, ST, CTRL_HOOKS, is3DActive, currentWebway, editableWebway, getProjectedView
} from "./controller-state.mjs";
import { syncStageCtlButtons, openPocket3D } from "./controller-hud.mjs";
import {
  enterDiorama, exitDiorama,
  handleDioramaFieldChange, handleDioramaEnvChange, handleDioramaLinkFieldChange
} from "./controller-diorama.mjs";
import { drawFrame, renderChromeAndCanvas } from "./controller-render.mjs";
import { handleInspectorFieldChange } from "./controller-actions-view.mjs";

const WW_TOOL_HOTKEYS = Object.freeze({
  v: "select",    м: "select",
  n: "node",      т: "node",
  c: "corridor",  с: "corridor",
  z: "zone",      я: "zone",
  i: "stability", ш: "stability",
  f: "fog",       а: "fog",
  x: "erase",     ч: "erase"
});

const DIO_TOOL_HOTKEYS = Object.freeze({
  v: "select", м: "select",
  n: "place",  т: "place",
  b: "stamp",  и: "stamp",
  c: "link",   с: "link",
  x: "erase",  ч: "erase"
});

/** Сбросить фокус с активного поля инспектора перед сменой выделения, чтобы введённый текст не пропал! */
export async function flushFocusedInspectorField(host) {
  const ae = document.activeElement;
  if (!ae || !host.contains(ae) || !game.user?.isGM) return;
  if (ae.type === "range" || ae.type === "checkbox") return;
  if (ST.level === 2) {
    if (ae.dataset?.diofield && ST.dioramaSelId) {
      ae.dataset.wwFlushed = "1";
      ae.blur?.();
      await handleDioramaFieldChange(ae.dataset.diofield, ae);
    } else if (ae.dataset?.dioenv) {
      ae.dataset.wwFlushed = "1";
      ae.blur?.();
      await handleDioramaEnvChange(ae.dataset.dioenv, ae);
    } else if (ae.dataset?.diolinkId && ae.dataset?.diolinkField) {
      ae.dataset.wwFlushed = "1";
      ae.blur?.();
      await handleDioramaLinkFieldChange(ae.dataset.diolinkId, ae.dataset.diolinkField, ae);
    }
    return;
  }
  if (!ae.dataset?.wwfield || !ST.sel) return;
  ae.dataset.wwFlushed = "1";
  ae.blur?.();
  await handleInspectorFieldChange(ae.dataset.wwfield, ae);
}

export function wireWebwayKeyboard() {
  if (ST.keyWired || typeof window === "undefined") return;
  ST.keyWired = true;
  wireMapFlight(() => {
    if (!D.open || D.tab !== "webway" || !ST.host?.isConnected) return null;
    if (ST.level === 2) return ST.city?.workshop || ST.dioramaData;
    return is3DActive() ? ST.cam3d : ST.cam2d;
  }, (axis, dt) => {
    if (ST.transitioning || (ST.drag && !ST.drag.mode?.includes("orbit"))) return;
    if (ST.level === 2) {
      if (ST.city?.workshop) travel(ST, dt, axis);
      else flyCamera(ST.dioramaCam, axis, dt, true);
    } else if (is3DActive()) {
      ST.camPreset = "";
      flyCamera(ST.cam3d, axis, dt);
    } else {
      const step = 480 * dt / ST.cam2d.zoom;
      ST.cam2d.x += axis.right * step;
      ST.cam2d.y -= axis.forward * step;
    }
    ST.dirtyFrame = true;
    if (!ST.raf) drawFrame();
  }, code => {
    const w = ST.level === 2 && ST.city?.workshop;
    if (code.startsWith("Arrow")) return w && !w.edit;
    if (code.startsWith("Page")) {
      if (ST.level !== 2) return is3DActive();
      return !ST.dioramaCam.plan && !(w?.edit && w.selected.length);
    }
    return true;
  });
  // Foundry открывает системное меню на том же Escape. Обрабатываем навигацию
  // до игровых клавиш, но оставляем ввод текста и открытые диалоги владельцу.
  window.addEventListener("keydown", async ev => {
    if (!D.open || D.tab !== "webway" || !ST.host?.isConnected || ev.isComposing || ev.defaultPrevented) return;
    if (document.querySelector("dialog[open], .application.dialog, #context-menu, #wh-select-popup.is-open")) return;
    const tag = ev.target?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || ev.target?.isContentEditable) return;
    const isGM = Boolean(game.user?.isGM);
    if (ev.key === "Escape") {
      ev.preventDefault();
      ev.stopImmediatePropagation();
      if (ev.repeat) return;
      const menu = ST.host.querySelector(".ww-menu[open]");
      if (menu) {
        menu.open = false;
        menu.querySelector("summary")?.focus({preventScroll:true});
        return;
      }
    }
    if (ST.level === 1 && ev.key === "Escape") {
      if (ST.dossier || ST.pathMode) {
        if (ST.pathMode) setMapMode(ST, "browse");
        else ST.dossier = false;
        ev.preventDefault(); ev.stopPropagation();
        renderChromeAndCanvas(ST.host,ST.ctx);
        return;
      }
    }
    const canEdit = isGM && !ST.asPlayer && (ST.level === 2 || ST.editMode) && !(ST.level===2 && ST.dioramaKey==="commorragh" && (ST.inspCollapsed || ST.city?.district));

    if (ST.level === 1 && ev.key === "/" && !ev.altKey && !ev.ctrlKey && !ev.metaKey) {
      ev.preventDefault();
      ev.stopImmediatePropagation();
      if (ST.pathMode && ST.pathTo && ST.pathFrom) ST.pathPicking = "to";
      ST.inspCollapsed = false;
      ST.dossier = false;
      ST.sel = null;
      renderChromeAndCanvas(ST.host, ST.ctx);
      ST.host.querySelector("[data-wwsearch]")?.focus();
      return;
    }
    if (ST.level===2 && ST.city?.workshop) {
      const w=ST.city.workshop;
      const ctrl=ev.ctrlKey||ev.metaKey;
      const keys={KeyT:"terrain",KeyV:"select",KeyM:"move",KeyR:"rotate",KeyK:"scale",KeyB:"place",KeyL:"link",KeyX:"erase",KeyH:"pan"};
      const ops={KeyQ:"turn:-15",KeyE:"turn:15",KeyG:"grid",KeyF:"focus",Delete:"delete",Backspace:"delete",ArrowLeft:"nudge:left",ArrowRight:"nudge:right",ArrowUp:"nudge:up",ArrowDown:"nudge:down",PageUp:"nudge:lift",PageDown:"nudge:lower"};
      const chords={KeyZ:ev.shiftKey?"redo":"undo",KeyY:"redo",KeyD:"duplicate",KeyV:"paste",KeyC:"copy",KeyS:"save",KeyA:"all"};
      let cmd=w.edit?(ctrl?chords[ev.code]:keys[ev.code]?"tool:"+keys[ev.code]:ops[ev.code]):"";
      if(!ctrl&&!ev.altKey&&!document.querySelector("dialog[open]")){
        if(ev.code==="KeyC"&&w.map.expansive)cmd="street";
        if(!w.edit&&["KeyE","KeyQ"].includes(ev.code)&&!ev.repeat)cmd=ev.code==="KeyE"?"deck:1":"deck:-1";
        if(w.edit&&w.tool==="draft"){
          if(ev.code==="Backspace"||ev.code==="Delete")cmd="plot:undo";
          if(ev.code==="Enter")cmd="plot:apply";
        }
      }
      if(ev.key==="Home")cmd="fit";
      if(ev.key==="Escape"){
        if(ST.drag?.mode?.startsWith("wk-")){
          cancelWorkshopDrag(ST);renderChromeAndCanvas(ST.host,ST.ctx);
          ev.stopPropagation();ev.preventDefault();return;
        }
        cmd=w.edit&&w.tool!=="select"?"tool:select":w.edit&&w.selected.length?"select":"back";
      }
      if(ST.drag?.mode==="wk-land"&&cmd){ev.preventDefault();ev.stopPropagation();return;}
      if(cmd&&!ev.altKey&&!document.querySelector("dialog[open]")){
        ev.preventDefault();ev.stopPropagation();
        const [op,id=""]=cmd.split(":");
        await CTRL_HOOKS.handleWebwayAction?.("cc-w-"+op,{dataset:{id}},ST.host);
      }
      return;
    }
    if (ev.key === "Escape") {
      ev.preventDefault();
      ev.stopPropagation();
      if (ST.level === 2) {
        if (ST.dioramaLinkFrom || ST.drag || (canEdit && ST.dioramaTool !== "select")) {
          ST.dioramaLinkFrom = "";
          ST.dioramaGhost = null;
          ST.drag = null;
          if (canEdit && ST.dioramaTool !== "select") ST.dioramaTool = "select";
          renderChromeAndCanvas(ST.host, ST.ctx);
          return;
        }
        if (ST.city?.district) {
          await CTRL_HOOKS.handleWebwayAction?.("cc-city", {dataset:{}}, ST.host);
          return;
        }
        // В Комморре cityView всегда выбирает район. Снять выбор там нельзя.
        if (ST.dioramaSelId && ST.dioramaKey !== "commorragh") {
          ST.dioramaSelId = "";
          renderChromeAndCanvas(ST.host, ST.ctx);
          return;
        }
        await exitDiorama(ST.host);
        return;
      }
      if (ST.corridorFrom || ST.draftZone || ST.drag || (canEdit && ST.tool !== "select")) {
        ST.corridorFrom = null;
        ST.draftZone = null;
        ST.drag = null;
        ST.ghost3d = null;
        if (canEdit) ST.tool = "select";
        renderChromeAndCanvas(ST.host, ST.ctx);
        return;
      }
      if (ST.sel) {
        ST.sel = null;
        if (ST.localOnly) ST.frameNext = "all";
        renderChromeAndCanvas(ST.host, ST.ctx);
        return;
      }
      if (canEdit) {
        setMapMode(ST,"browse");
        renderChromeAndCanvas(ST.host,ST.ctx);
        return;
      }
      CB.toggle(false);
      return;
    }

    // Горячая клавиша L / Д — быстро скрыть или показать подписи на Уровне 1 и Уровне 2 (для всех!)
    if (!ev.altKey && !ev.ctrlKey && !ev.metaKey) {
      const lk = ev.key.toLowerCase();
      if (lk === "l" || lk === "д") {
        ev.preventDefault();
        if (ST.level === 2) {
          ST.dioramaShowLabels = !ST.dioramaShowLabels;
          renderChromeAndCanvas(ST.host, ST.ctx);
        } else {
          ST.layers.labels = !ST.layers.labels;
          syncStageCtlButtons(ST.host);
          ST.dirtyFrame = true;
          drawFrame();
        }
        return;
      }
    }

    if ((ev.ctrlKey || ev.metaKey) && canEdit) {
      const k = ev.key.toLowerCase();
      if ((k === "z" || k === "я") && !ev.shiftKey && ST.undo.length) {
        ev.preventDefault();
        await CTRL_HOOKS.handleWebwayAction?.("undo", null, ST.host);
      } else if (((k === "y" || k === "н") || ((k === "z" || k === "я") && ev.shiftKey)) && ST.redo.length) {
        ev.preventDefault();
        await CTRL_HOOKS.handleWebwayAction?.("redo", null, ST.host);
      }
      return;
    }

    if (ST.level === 2) {
      if (!canEdit || ev.altKey || ev.ctrlKey || ev.metaKey) return;
      if ((ev.key === "Delete" || ev.key === "Backspace") && ST.dioramaSelId) {
        ev.preventDefault();
        await CTRL_HOOKS.handleWebwayAction?.("diorama-del-node", { dataset: { id: ST.dioramaSelId } }, ST.host);
        return;
      }
      const dm = DIO_TOOL_HOTKEYS[ev.key.toLowerCase()];
      if (dm) {
        ev.preventDefault();
        ST.dioramaTool = dm;
        ST.dioramaLinkFrom = "";
        ST.dioramaGhost = null;
        if (dm !== "select") ST.dioramaEditMode = true;
        renderChromeAndCanvas(ST.host, ST.ctx);
      }
      return;
    }

    if (!canEdit || ev.altKey || ev.ctrlKey || ev.metaKey) return;

    if ((ev.key === "Delete" || ev.key === "Backspace") && ST.sel) {
      ev.preventDefault();
      await CTRL_HOOKS.handleWebwayAction?.("delete-selected", null, ST.host);
      return;
    }

    const mapped = WW_TOOL_HOTKEYS[ev.key.toLowerCase()];
    if (mapped) {
      ev.preventDefault();
      ST.tool = mapped;
      ST.corridorFrom = null;
      ST.pathMode = false;
      if (mapped !== "select") ST.editMode = true;
      renderChromeAndCanvas(ST.host, ST.ctx);
    }
  }, true);
}

export function wireWebwayDomEvents(host) {
  host.addEventListener("keydown",ev=>{
    if (ST.level !== 1 || !ev.target.matches("[data-wwsearch]")) return;
    if (ev.key === "Enter" || ev.key === "ArrowDown") {
      ev.preventDefault();
      ev.stopPropagation();
      const first = host.querySelector(".ww-guide .ww-way-row:not(:disabled)");
      if (ev.key === "Enter") first?.click();
      else first?.focus();
    } else if (ev.key === "Escape") {
      ev.preventDefault();
      ev.stopPropagation();
      ev.target.blur();
    }
  });
  host.addEventListener("pointerdown",ev=>{
    for (const menu of host.querySelectorAll(".ww-menu[open]")) {
      if (!menu.contains(ev.target)) menu.open = false;
    }
  },true);
  host.addEventListener("dragstart",ev=>{
    const card=ev.target.closest('[data-wwact="cc-w-asset"]');
    if(!card||!ST.city?.workshop?.edit)return;
    ev.dataTransfer.setData("application/x-dbc-structure",card.dataset.id);
    ev.dataTransfer.effectAllowed="copy";
  });
  host.addEventListener("dragover",ev=>{
    if(ST.city?.workshop?.edit&&ev.target.closest(".ww-stage")&&ev.dataTransfer.types.includes("application/x-dbc-structure")){
      ev.preventDefault();ev.dataTransfer.dropEffect="copy";
    }
  });
  host.addEventListener("drop",ev=>{
    const area=ev.target.closest(".ww-stage"),id=ev.dataTransfer?.getData("application/x-dbc-structure");
    if(!ST.city?.workshop?.edit||!area||!id)return;
    ev.preventDefault();ev.stopPropagation();
    const r=area.getBoundingClientRect();
    void CTRL_HOOKS.handleWebwayAction?.("cc-w-drop",{dataset:{id,x:ev.clientX-r.left,y:ev.clientY-r.top}},host);
  });
  // Двойной клик по узлу в списке Досье тоже сразу переносит в его подробную 3D-диораму
  host.addEventListener("dblclick", async ev => {
    if (ST.level === 2 || ST.transitioning || ST.pathMode) return;
    const itemEl = ev.target.closest('[data-wwact="select-item"][data-kind="node"]');
    if (!itemEl?.dataset?.id) return;
    ev.preventDefault();
    const isGM = Boolean(game.user?.isGM);
    const W = currentWebway();
    const view = getProjectedView(W, isGM, ST.asPlayer);
    const node = view.nodes.find(n => n.id === itemEl.dataset.id);
    if (!node || node._maskedDeadEnd) return;
    if (node.kind === "pocket" && node.pocketSystemId) {
      await openPocket3D(node);
    } else {
      await enterDiorama(node, host);
    }
  });

  // Клики по кнопкам и инструментам внутри `.sx-webway`
  host.addEventListener("click", async ev => {
    const layerEl = ev.target.closest("[data-wwlayer]");
    if (layerEl) {
      ev.preventDefault();
      const k = layerEl.dataset.wwlayer;
      if (k && Object.prototype.hasOwnProperty.call(ST.layers, k)) {
        ST.layers[k] = !ST.layers[k];
        syncStageCtlButtons(host);
        ST.dirtyFrame = true;
        drawFrame();
      }
      return;
    }

    const dioToolEl = ev.target.closest("[data-diotool]");
    if (dioToolEl) {
      ev.preventDefault();
      ST.dioramaTool = dioToolEl.dataset.diotool || "select";
      ST.dioramaLinkFrom = "";
      ST.dioramaGhost = null;
      if (ST.dioramaTool !== "select") ST.dioramaEditMode = true;
      renderChromeAndCanvas(host, ST.ctx);
      return;
    }

    const toolEl = ev.target.closest("[data-wwtool]");
    if (toolEl) {
      ev.preventDefault();
      ST.tool = toolEl.dataset.wwtool || "select";
      ST.corridorFrom = null;
      ST.pathMode = false;
      renderChromeAndCanvas(host, ST.ctx);
      return;
    }

    const actEl = ev.target.closest("[data-wwact]");
    if (!actEl) return;
    const act = actEl.dataset.wwact;
    if (["INPUT","SELECT","TEXTAREA"].includes(actEl.tagName)) return;
    ev.preventDefault();
    if (act === "cc-level") ST.city.multiLayer = ev.shiftKey;
    if(act==="cc-w-select")actEl.dataset.multi=ev.ctrlKey||ev.metaKey?"1":"";
    const menu = actEl.closest(".ww-menu");
    if (menu) menu.open = false;
    await CTRL_HOOKS.handleWebwayAction?.(act, actEl, host);
  });

  // Живой поиск в Досье без потери фокуса инпута + live range label
  host.addEventListener("input", ev => {
    const target = ev.target;
    if (target.dataset?.wsearch&&ST.city?.workshop?.edit){
      const w=ST.city.workshop;
      w.query=target.value;
      const results=host.querySelector(".wk-results");
      if(results){results.innerHTML=libraryResults(w);results.scrollTop=0;}
      return;
    }
    if (target.dataset?.wwact === "cc-volume") {
      setSoundLevel(target.value);
      return;
    }
    if (target.dataset?.wwsearch === "1") {
      ST.searchQuery = String(target.value || "");
      const W = currentWebway();
      const isGM = Boolean(game.user?.isGM);
      const view = getProjectedView(W, isGM, ST.asPlayer);
      const resBox = host.querySelector(".ww-overview-results");
      if (resBox) {
        resBox.scrollTop = 0;
        resBox.innerHTML = resBox.closest(".ww-guide") ? guideResults(view,ST) : renderOverviewListsHtml({
          view,
          showAll: Boolean(isGM && !ST.asPlayer),
          filterKey: ST.overviewFilter,
          query: ST.searchQuery
        });
      }
      return;
    }
    if (target.dataset?.wwact === "set-corridor-bend") {
      ST.corridorBend = Math.round(Number(target.value) || 0);
      const bEl = target.closest(".ww-field")?.querySelector("b");
      if (bEl) bEl.textContent = `${ST.corridorBend} px`;
    }
    if (target.dataset?.wwfield === "z" && ST.sel && game.user?.isGM) {
      const zv = Math.round(Number(target.value) || 0);
      const bEl = target.closest(".ww-field")?.querySelector("b");
      if (bEl) bEl.textContent = `${zv > 0 ? `+${zv}` : zv} ед.`;
      const prevW = ST.livePreviewW || editableWebway();
      const list = ST.sel.kind === "node" ? prevW.nodes : (ST.sel.kind === "zone" ? prevW.zones : null);
      const item = list?.find(x => x.id === ST.sel.id);
      if (item) {
        item.z = zv;
        ST.livePreviewW = prevW;
        ST.dirtyFrame = true;
        drawFrame(prevW);
      }
    }
    if (target.dataset?.wwfield === "bend" && ST.sel?.kind === "edge" && game.user?.isGM) {
      const bv = Math.round(Number(target.value) || 0);
      const bEl = target.closest(".ww-field")?.querySelector("b");
      if (bEl) bEl.textContent = `${bv} px`;
      const prevW = ST.livePreviewW || editableWebway();
      const edge = prevW.edges.find(x => x.id === ST.sel.id);
      if (edge) {
        edge.bend = bv;
        ST.livePreviewW = prevW;
        ST.dirtyFrame = true;
        drawFrame(prevW);
      }
    }
    // Живые 60 FPS ползунки 3D-объекта измерения (X / Y / Z / Масштаб / Поворот)
    if (ST.level === 2 && target.dataset?.diofield && ST.dioramaSelId && game.user?.isGM) {
      const df = target.dataset.diofield;
      if (["x", "y", "z", "scale", "rotationDeg"].includes(df)) {
        const liveNode = ST.dioramaData?.nodes?.find(x => x.id === ST.dioramaSelId);
        if (liveNode) {
          const num = Number(target.value);
          if (Number.isFinite(num)) {
            if (df === "rotationDeg") liveNode.rotationY = Math.round((num * DEG) * 100) / 100;
            else liveNode[df] = num;
            const outEl = host.querySelector(`[data-dioval="${df}"]`);
            if (outEl) {
              outEl.textContent = df === "scale" ? `${num.toFixed(2)}×` : (df === "rotationDeg" ? `${Math.round(num)}°` : `${Math.round(num)}`);
            }
            ST.diorama?.syncNodeTransform(liveNode.id);
            ST.dirtyFrame = true;
            if (!ST.raf || ST.paused) drawFrame();
          }
        }
      }
    }
  });

  host.addEventListener("change", async ev => {
    const target = ev.target;
    if(target.dataset?.wf==="template"){
      const size=host.querySelector('[data-wf="size"]');
      const sky=floatingPlan(target.value),big=sky||target.value==="metropolis";
      if(size){
        const previous=size.min==="240";
        size.min=big?"240":"24";
        if(previous!==big)size.value=big?"320":"80";
      }
      for(const field of ["relief","supports"]){
        const row=host.querySelector('[data-wf="'+field+'"]')?.closest("label");
        if(row)row.hidden=sky===(field==="relief");
      }
      const seed=host.querySelector('[data-wf="seed"]');
      if(seed)seed.placeholder=sky?"Случайное":"Рассвет";
      return;
    }
    if (target.dataset?.wwFlushed === "1") {
      delete target.dataset.wwFlushed;
      return;
    }
    if (target.dataset?.wwact) {
      await CTRL_HOOKS.handleWebwayAction?.(target.dataset.wwact, target, host);
      return;
    }
    if (ST.level === 2 && game.user?.isGM) {
      if (target.dataset?.diofield && ST.dioramaSelId) {
        await handleDioramaFieldChange(target.dataset.diofield, target);
        return;
      }
      if (target.dataset?.dioenv) {
        await handleDioramaEnvChange(target.dataset.dioenv, target);
        return;
      }
      if (target.dataset?.diolinkId && target.dataset?.diolinkField) {
        await handleDioramaLinkFieldChange(target.dataset.diolinkId, target.dataset.diolinkField, target);
        return;
      }
    }
    const field = target.dataset?.wwfield;
    if (!field || !ST.sel || !game.user?.isGM) return;
    await handleInspectorFieldChange(field, target);
  });
}
