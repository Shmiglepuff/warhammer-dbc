// The studio owns draft state only. The only document write happens on Apply.
import { DossierPlanet3D } from "./planet-3d.mjs";
import { planetSource, resolvePlanet3DSpec } from "./webgl/planet-presets.mjs";
import {
  PLANET_LAYERS, PLANET_PALETTES, PLANET_RECIPES, createPlanetArt,
  normalizePlanetArt, mixPlanetArt, randomizePlanetArt
} from "./planet-art.mjs";
import {
  listPlanetRecipes, savePlanetRecipe, deletePlanetRecipe, exportPlanetRecipe, importPlanetRecipe
} from "./planet-library.mjs";
import { isGmView } from "./state-storage.mjs";

const NS = "warhammer-dbc";
const COLORS = { palette: "Низины", land: "Высоты", sea: "Океан", air: "Воздух", light: "Свечение" };
const LAYER_ICONS = ["mountain", "water", "snowflake", "cloud", "city", "wind", "ring", "bolt"];
const GROUPS = [...new Set(PLANET_RECIPES.map(p => p.group))];
const TYPES = new Set(["planet", "moon", "planetoid", "gasGiant"]);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
})[c]);
const icon = name => `<i class="fa-solid fa-${esc(name)}" aria-hidden="true"></i>`;
const num = () => Math.floor(Math.random() * 999999) + 1;
const options = (values, chosen) => values.map(([k, v]) =>
  `<option value="${esc(k)}"${k === chosen ? " selected" : ""}>${esc(v)}</option>`).join("");
const keys = Object.keys(COLORS);
const colorFields = p => Object.fromEntries(keys.map(k => [k, p[k]]));
const swatches = p => keys.map(k => `<i style="background:${p[k]}"></i>`).join("");
const read = body => body?.flags?.[NS]?.planetArt ?? null;
const equivalent = (a,b) => JSON.stringify(a) === JSON.stringify(b);
const copy = p => p && normalizePlanetArt(p);
const ctl = (act, glyph, title, caption = "") =>
  `<button type="button" data-do="${act}" aria-label="${title}" title="${title}">${icon(glyph)}${caption}</button>`;

function shell() {
  return `
  <header class="ps-head">
    <div class="ps-seal">${icon("globe")}</div>
    <div class="ps-heading"><small>КОНСТРУКТОР ПЛАНЕТ</small><h2 id="ps-name"></h2></div>
    ${ctl("undo","rotate-left","Отменить действие · Ctrl+Z")}
    ${ctl("redo","rotate-right","Повторить действие · Ctrl+Y")}
    ${ctl("roll","dice-d20","Перемешать незакреплённые слои","Перемешать")}
    ${ctl("cancel","xmark","Закрыть без сохранения")}
  </header>
  <div class="ps-workbench">
    <section class="ps-stage">
      <div class="ps-caption"><span data-current></span>${ctl("compare","circle-half-stroke","Показать сохранённый мир","Было")}</div>
      <div class="ps-orbit">
        <div class="ps-astrolabe"></div>
        <canvas aria-label="Предпросмотр планеты. Вращайте мышью" class="ps-globe"></canvas>
      </div>
      <div class="ps-controls">
        <div class="ps-mouse">${icon("hand-pointer")} Потяните, чтобы повернуть планету</div>
        <div class="ps-seed"><label for="ps-seed">Зерно</label><input id="ps-seed" type="number" min="1" max="999999" step="1"/>
          ${ctl("reseed","shuffle","Сгенерировать другой рисунок поверхности")}
          <div data-seed-pin></div>
          ${ctl("play","pause","Вращение планеты")}
        </div>
      </div>
    </section>
    <section class="ps-editor">
      <nav aria-label="Настройки планеты">
        ${[["catalog","earth-americas","Миры"],["layers","layer-group","Слои"],["colors","palette","Палитра"],["library","book","Архив"]].map(
          ([k,i,t]) => `<button type="button" data-tab="${k}">${icon(i)}${t}</button>`).join("")}
      </nav>
      <div class="ps-panel" tabindex="0"></div>
    </section>
  </div>
  <footer>
    ${ctl("auto","wand-magic-sparkles","Снять пользовательское оформление при применении","Автовид")}
    <span role="status" aria-live="polite"></span>
    <button type="button" data-do="cancel">Отмена</button>
    <button type="button" class="ps-apply" data-do="apply">${icon("check")}Применить</button>
  </footer>`;
}

export function openPlanetStudio(body, onSaved) {
  if (!isGmView() || !TYPES.has(body?.system?.bodyType) || body?.type !== "celestialBody") return;
  if (document.querySelector("dialog.dbc-planet-studio[open]")) return;
  const dialog = document.createElement("dialog");
  dialog.className = "dbc-planet-studio";
  dialog.setAttribute("aria-labelledby","ps-name");
  dialog.innerHTML = shell();
  dialog.querySelector("#ps-name").textContent = body.name;
  document.body.append(dialog);
  const el = selector => dialog.querySelector(selector);
  const each = (sel,fn) => dialog.querySelectorAll(sel).forEach(fn);
  const panel = el(".ps-panel");
  const globe = new DossierPlanet3D(el(".ps-globe"));
  const bodySource = planetSource(body);
  const baseline = structuredClone(read(body));
  const spec = art => resolvePlanet3DSpec({ ...bodySource, planetArt: art });
  const locked = new Set(), past = [], future = [], previews = [];
  let recipe = copy(baseline) || createPlanetArt(body);
  let tab = baseline ? "layers" : "catalog", group = GROUPS[0], expanded = "relief";
  let donor = PLANET_RECIPES[1].id, blend = 0, anchor = recipe;
  let compare = false, paused = false, saving = false, redraw = 0, previewFrame = 0;
  let activeInput = null, savedName = "", jsonText = "", pendingDelete = null;
  let title = baseline ? "Текущий мир" : "По свойствам мира";
  const setStatus = (text = "", error = false) => {
    const status = el("[role=status]");
    status.textContent = text || (recipe ? "Меняется только внешний вид." : "Вернётся вид по свойствам мира.");
    status.classList.toggle("ps-error",error);
  };
  function pin(key) {
    const on = locked.has(key);
    const title = on ? "Разблокировать" : "Закрепить при смешивании и генерации";
    return `<button type="button" data-pin="${key}" title="${title}" aria-label="${title}" aria-pressed="${on}">${icon(on?"lock":"lock-open")}</button>`;
  }
  function stopPreviews() {
    cancelAnimationFrame(previewFrame);
    for(const p of previews.splice(0)) p.dispose();
  }
  function thumbnails() {
    const queue = [...panel.querySelectorAll("canvas[data-thumb]")];
    function next() {
      const c = queue.shift();
      if (!c?.isConnected || !dialog.open) return;
      const item = PLANET_RECIPES.find(p => p.id === c.dataset.thumb);
      if (item) {
        const mini = new DossierPlanet3D(c);
        previews.push(mini);
        mini.setSpec(spec(item.recipe), {staticPreview:true});
        c.dataset.ready = "1";
      }
      if(queue.length) previewFrame = requestAnimationFrame(next);
    }
    previewFrame = requestAnimationFrame(next);
  }
  function update() {
    el("[data-do=undo]").disabled = !past.length;
    el("[data-do=redo]").disabled = !future.length;
    el("[data-do=compare]").setAttribute("aria-pressed", String(compare));
    el("[data-do=compare]").innerHTML = icon("circle-half-stroke") + (compare ? "Проект" : "Было");
    el("[data-current]").textContent = compare ? "Сохранённый вид" : title;
    el("[data-seed-pin]").innerHTML = pin("seed");
    const seed = el("#ps-seed");
    seed.value = recipe?.seed || "";
    seed.disabled = !recipe || locked.has("seed");
    el("[data-do=reseed]").disabled = seed.disabled;
    el("[data-do=apply]").disabled = saving || compare;
    each("[data-tab]", button => button.setAttribute("aria-pressed",String(tab === button.dataset.tab)));
    each("[data-preset]", button => button.setAttribute("aria-pressed", String(
      equivalent(PLANET_RECIPES.find(p => p.id === button.dataset.preset)?.recipe, recipe))));
    if (!redraw) redraw = requestAnimationFrame(() => {
      redraw = 0;
      if (!dialog.open) return;
      globe.setSpec(spec(compare ? baseline : recipe), {preserveView:true});
      if (paused) globe.stop();
    });
  }
  function push() {
    past.push({recipe,title});
    if (past.length > 60) past.shift();
    future.length = 0;
  }
  function setDraft(next, label, {source = null, isMix = false, repaint = true} = {}) {
    const value = copy(next);
    if (!equivalent(value, recipe)) {
      if (!source || activeInput !== source) push();
      activeInput = source;
      recipe = value;
      title = label;
    }
    if (!isMix) { anchor = recipe; blend = 0; }
    compare = false;
    setStatus();
    update();
    if (repaint) drawPanel(true);
    else if (!isMix) updateBlend();
  }
  function travel(back) {
    const stack = back ? past : future;
    if (!stack.length) return;
    (back ? future : past).push({recipe,title});
    ({recipe,title} = stack.pop());
    anchor = recipe; blend = 0; compare = false;
    activeInput = null;
    setStatus(); update(); drawPanel(true);
  }
  function withPins(next) {
    const value = copy(next);
    if (recipe) for(const k of locked) {
      if(k === "colors") Object.assign(value,colorFields(recipe));
      else value[k] = recipe[k];
    }
    return value;
  }
  function sources() {
    try {
      return PLANET_RECIPES.concat(listPlanetRecipes().map(p => ({
        ...p, id: "archive-" + p.id, group: "Мой архив"
      })));
    } catch { return PLANET_RECIPES; }
  }
  function recipeOptions(value) {
    const all = sources();
    return [...new Set(all.map(p => p.group))].map(group =>
      `<optgroup label="${esc(group)}">${options(all.filter(p=>p.group===group).map(p=>[p.id,p.label]),value)}</optgroup>`
    ).join("");
  }
  function catalog() {
    if (!sources().some(p=>p.id===donor)) { donor=PLANET_RECIPES[1].id; blend=0; anchor=recipe; }
    const items = PLANET_RECIPES.filter(p => p.group === group);
    return `<div class="ps-line"><strong>Библиотека миров</strong><small>${PLANET_RECIPES.length} шаблонов</small></div>
      <div class="ps-groups">${GROUPS.map(g =>
        `<button type="button" data-group="${esc(g)}" aria-pressed="${g===group}">${esc(g)}</button>`).join("")}</div>
      <div class="ps-presets">${items.map(p =>
        `<button type="button" data-preset="${p.id}" title="${esc(p.label)}" aria-pressed="${equivalent(p.recipe,recipe)}">
          <canvas data-thumb="${p.id}"></canvas><span>${esc(p.label)}</span></button>`).join("")}</div>
      <div class="ps-mix"><div class="ps-line"><strong>Смешать с другим миром</strong><output data-blend>${blend}%</output></div>
        <select data-donor aria-label="Второй шаблон">${recipeOptions(donor)}</select>
        <input aria-label="Доля второго мира" data-slider="mix" type="range" min="0" max="100" step="1" value="${blend}"/>
      </div>`;
  }
  function sliders(layer, value) {
    const second = layer.key === "rings" ? "Наклон" : "Детализация";
    return `<div class="ps-sliders">${["Сила",second].map((s,i) =>
      `<label>${s}<output>${Math.round(100*value[i+1])}%</output>
      <input type="range" min="0" max="100" step="1" data-slider="${layer.key}" data-i="${i+1}" value="${Math.round(100*value[i+1])}"></label>`).join("")}</div>`;
  }
  function layers() {
    const current = recipe || createPlanetArt(body);
    return `<div class="ps-line"><strong>Рисунок и среда</strong><small>Нажмите на слой для настройки</small></div>
      <div class="ps-layers">${PLANET_LAYERS.map((layer,i)=>{
        const k=layer.key, v=current[k], open=k===expanded;
        return `<div class="ps-layer ${open?"is-open":""} ${v[0]?"":"is-off"}">
          <div class="ps-controls-row">
            <button type="button" data-expand="${k}" aria-expanded="${open}">${icon(LAYER_ICONS[i])}${esc(layer.label)}${icon(open?"angle-up":"angle-down")}</button>
            <select data-mode="${k}" aria-label="${esc(layer.label)}">${options(layer.modes.map((m,i)=>[i,m]),v[0])}</select>
            ${ctl("shuffle-"+k,"shuffle","Перемешать этот слой")}${pin(k)}
          </div>${open&&v[0]?sliders(layer,v):""}
          ${open ? `<label class="ps-borrow">Взять слой из мира
          <select data-borrow="${k}"><option value="">Выберите мир…</option>${recipeOptions("")}</select></label>` : ""}</div>`;
      }).join("")}</div>
      <p>Замок сохраняет слой при выборе шаблона, смешивании и генерации. Для точного совпадения рисунка закрепите и зерно.</p>`;
  }
  function palettes() {
    const current = recipe || createPlanetArt(body);
    return `<div class="ps-line"><strong>Собственная палитра</strong>${pin("colors")}</div>
      <div class="ps-colors">${keys.map(k=>`<label><input type="color" data-color="${k}" value="${current[k]}"/>${COLORS[k]}</label>`).join("")}</div>
      <div class="ps-line"><strong>Наборы цветов</strong><small>${PLANET_PALETTES.length} палитр</small></div>
      <div class="ps-palettes">${PLANET_PALETTES.map(p=>`<button type="button" data-palette="${p.id}"><span class="ps-swatches">${swatches(p)}</span>${esc(p.label)}</button>`).join("")}</div>`;
  }
  function library() {
    let list=[], unavailable=false;
    try { list = listPlanetRecipes(); }
    catch (e) { setStatus(e.message,true); unavailable=true; }
    return `<div class="ps-line"><strong>Мои миры</strong><small>${list.length} в архиве</small></div>
      <p>Архив хранится в этом браузере для вашей учётной записи в мире Foundry. Повторное имя обновит рецепт.</p>
      <div class="ps-inline"><input type="text" data-label placeholder="Название рецепта" aria-label="Название рецепта" maxlength="60" value="${esc(savedName)}"/>
      <button type="button" data-do="save" ${!recipe||unavailable?"disabled":""}>${icon("bookmark")}Запомнить</button></div>
      <div class="ps-list">${list.map(p=>`<div class="ps-inline">
        <button type="button" data-load="${esc(p.id)}"><span class="ps-swatches">${swatches(p.recipe)}</span>${esc(p.label)}</button>
        <button type="button" data-remove="${esc(p.id)}" aria-label="Удалить из архива">${pendingDelete===p.id?"Удалить?":icon("trash")}</button></div>`).join("")}</div>
      <div class="ps-line"><strong>Обмен рецептами</strong></div>
      <textarea data-json rows="5" spellcheck="false" aria-label="Рецепт JSON" placeholder="Вставьте сюда рецепт JSON">${esc(jsonText)}</textarea>
      <div class="ps-inline">
        <button type="button" data-do="import">${icon("file-import")}Загрузить из поля</button>
        <button type="button" data-do="export" ${recipe?"":"disabled"}>${icon("file-export")}Получить JSON</button>
      </div>`;
  }
  function drawPanel(keep=false) {
    const top=keep?panel.scrollTop:0;
    stopPreviews();
    panel.innerHTML = ({catalog, layers, colors:palettes, library})[tab]();
    panel.scrollTop = top;
    if (tab==="catalog") thumbnails();
    for(const k of locked) {
      const btn=el(`[data-do="shuffle-${k}"]`);
      if(btn) btn.disabled=true;
    }
  }
  function updateBlend() {
    const slider=el("[data-slider=mix]");
    if (slider) { slider.value=blend; el("[data-blend]").textContent=blend+"%"; }
  }
  function moveSlider(input) {
    const {slider:k, i} = input.dataset;
    const value=Number(input.value)/100;
    if(k==="mix"){
      blend=Number(input.value);
      const b=sources().find(p=>p.id===donor);
      const v=blend?mixPlanetArt(anchor || createPlanetArt(body),b.recipe,value,{locked:[...locked]}):anchor;
      setDraft(v,"Смешанный мир",{source:input,isMix:true,repaint:false});
      updateBlend();
    } else {
      const r=copy(recipe) || createPlanetArt(body);
      r[k][Number(i)]=value;
      input.closest("label").querySelector("output").textContent=input.value+"%";
      setDraft(r,"Собственный мир",{source:input,repaint:false});
    }
  }
  function onInput(e) {
    const c=e.target;
    if (c.dataset.slider) moveSlider(c);
    if (c.dataset.color) {
      const r=copy(recipe) || createPlanetArt(body);
      r[c.dataset.color]=c.value;
      setDraft(r,"Собственная палитра",{source:c,repaint:false});
    }
    if (c.matches("[data-label]")) savedName=c.value;
    if (c.matches("[data-json]")) jsonText=c.value;
  }
  function onChange(e) {
    activeInput=null;
    const c=e.target, key=c.dataset.mode;
    if (key) {
      const r=copy(recipe) || createPlanetArt(body);
      r[key][0]=Number(c.value);
      if (r[key][0] && !r[key][1]) r[key][1]=.6;
      expanded=key;
      setDraft(r,"Собственный мир");
    } else if (c.dataset.borrow && c.value) {
      const source=sources().find(p=>p.id===c.value);
      if (!source) throw Error("Шаблон больше не доступен.");
      const r=copy(recipe) || createPlanetArt(body);
      r[c.dataset.borrow]=source.recipe[c.dataset.borrow];
      setDraft(r,"Составной мир");
      setStatus(`Настройки слоя взяты из мира «${source.label}».`);
    } else if (c.id==="ps-seed") {
      setDraft({...recipe,seed:Math.min(999999,Math.max(1,Math.round(Number(c.value)||1)))},"Собственный мир");
    } else if(c.hasAttribute("data-donor")) {
      donor=c.value;
      if (blend) { moveSlider(el("[data-slider=mix]")); activeInput=null; }
    }
  }
  async function apply() {
    if (compare || saving) return;
    if (!isGmView() || !TYPES.has(body.system?.bodyType) || body.parent?.items?.get(body.id)!==body)
      throw Error("Тело уже недоступно для редактирования.");
    if (!equivalent(baseline,read(body))) throw Error("Внешность уже изменилась. Сохраните рецепт в архив и откройте окно заново.");
    saving=true;
    el("[data-do=apply]").disabled=true;
    try {
      if(recipe) await body.setFlag(NS,"planetArt",copy(recipe));
      else if(baseline) await body.unsetFlag(NS,"planetArt");
      dialog.close();
      onSaved?.();
    } finally { saving=false; if(dialog.open) update(); }
  }
  async function onButton(button) {
    const d=button.dataset, act=d.do;
    if (saving) return;
    if(d.tab){
      tab=d.tab; pendingDelete=null;
      setStatus(); drawPanel(); update();
    } else if (d.group) {
      group=d.group; drawPanel();
    } else if (d.preset) {
      const p=PLANET_RECIPES.find(p=>p.id===d.preset);
      setDraft(withPins(p.recipe),p.label,{repaint:false});
    } else if(d.pin) {
      if (locked.has(d.pin)) locked.delete(d.pin); else locked.add(d.pin);
      anchor=recipe; blend=0;
      if(d.pin!=="seed") drawPanel(true);
      updateBlend(); update();
    } else if(d.expand) {
      expanded=expanded===d.expand?"":d.expand;
      drawPanel(true);
      el(`[data-expand="${d.expand}"]`)?.closest(".ps-layer")?.scrollIntoView({block:"nearest"});
    } else if (d.palette) {
      const p=PLANET_PALETTES.find(p=>p.id===d.palette);
      setDraft({...recipe || createPlanetArt(body),...colorFields(p)},p.label);
    } else if(d.load) {
      const p=listPlanetRecipes().find(p=>p.id===d.load);
      if (p) { savedName=p.label; setDraft(p.recipe,p.label); }
    } else if(d.remove) {
      if(pendingDelete===d.remove) { deletePlanetRecipe(d.remove); pendingDelete=null; }
      else pendingDelete=d.remove;
      drawPanel(true);
    } else if(act?.startsWith("shuffle-")) {
      const key=act.slice(8);
      const r=copy(recipe)||createPlanetArt(body);
      if(locked.has(key)) return;
      r[key]=[1+Math.floor(Math.random()*6),.32+Math.random()*.62,.12+Math.random()*.8];
      expanded=key;
      setDraft(r,"Собственный мир");
    } else switch(act) {
      case "undo": travel(true); break;
      case "redo": travel(false); break;
      case "roll":
        setDraft(randomizePlanetArt(recipe || createPlanetArt(body), {locked:[...locked],seed:num()}),"Новый вариант");
        break;
      case "reseed": setDraft({...recipe,seed:num()},"Новый рельеф"); break;
      case "auto": setDraft(null,"По свойствам мира"); break;
      case "compare":
        compare=!compare; update();
        setStatus(compare?"Сохранённый вид. Нажмите «Проект» для возврата.":"");
        break;
      case "play":
        paused=!paused;
        if(paused) globe.stop(); else globe.start();
        button.innerHTML=icon(paused?"play":"pause");
        button.title=paused?"Продолжить вращение":"Остановить вращение";
        break;
      case "save": {
        const p=savePlanetRecipe(savedName,recipe);
        savedName=p.label; drawPanel(true); setStatus("Сохранено в личном архиве."); break;
      }
      case "export": {
        jsonText=exportPlanetRecipe(recipe);
        const area=el("[data-json]"); area.value=jsonText; area.focus(); area.select();
        setStatus("Рецепт выделен. Скопируйте его с помощью Ctrl+C."); break;
      }
      case "import": setDraft(importPlanetRecipe(jsonText),"Из рецепта"); break;
      case "apply": await apply(); break;
      case "cancel": dialog.close(); break;
    }
  }
  const fail=e=>setStatus(e?.message||"Не удалось изменить вид планеты.",true);
  dialog.addEventListener("input",e=>{try{onInput(e);}catch(e){fail(e);}});
  dialog.addEventListener("change",e=>{try{onChange(e);}catch(e){fail(e);}});
  dialog.addEventListener("click", e=>{
    e.stopPropagation();
    const button=e.target.closest("button");
    if (button && !button.disabled) onButton(button).catch(fail);
  });
  dialog.addEventListener("keydown", e=>{
    e.stopPropagation();
    if (saving || e.target.matches("input,textarea,select") || !(e.ctrlKey || e.metaKey)) return;
    if (e.code==="KeyZ" || e.code==="KeyY") {
      e.preventDefault(); travel(e.code==="KeyZ" && !e.shiftKey);
    }
  });
  dialog.addEventListener("cancel",e=>{ if(saving)e.preventDefault(); });
  dialog.addEventListener("close",()=>{
    cancelAnimationFrame(redraw);
    stopPreviews(); globe.dispose(); dialog.remove();
  },{once:true});
  dialog.showModal();
  setStatus(); update(); drawPanel();
  return dialog;
}
