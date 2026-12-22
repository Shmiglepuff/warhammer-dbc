import { WebwayDioramaWebGL, DioramaCamera, dioramaGlbUrl } from "../webway-diorama-webgl.mjs";
import { mulMat4 } from "../diorama/diorama-camera.mjs";
import { projectMaps } from "./data.mjs";
import { assets, localView } from "./model.mjs";

const LIMIT = 3072;
const MAX_PIXELS = 6 * 1024 ** 2;
let exporting = false;

/** Scene pixels and texture pixels can differ on a large map. The Foundry
 * grid is always integral; the image and walls cover exactly the same area. */
export function battleLayout(map, cell = 2) {
  if (!Number.isFinite(cell) || cell < .25 || cell > 20) throw Error("Размер клетки должен быть от 0,25 до 20.");
  const across = map.width / cell, down = map.depth / cell;
  const min = globalThis.CONST?.GRID_MIN_SIZE || 20;
  const grid = Math.max(min, Math.min(100, Math.floor(LIMIT / Math.max(across, down))));
  const width = Math.round(across * grid), height = Math.round(down * grid);
  const scale = Math.min(LIMIT / Math.max(width,height), Math.sqrt(MAX_PIXELS / (width * height)));
  const pixels = Math.min(scale, Math.max(1, 1536 / Math.max(width,height)));
  return {
    width, height, grid, cell,
    imageWidth: Math.max(1, Math.round(width * pixels)),
    imageHeight: Math.max(1, Math.round(height * pixels))
  };
}

/** Use the X/Z ground rectangle, independent of orbit, zoom and editor selection.
 * The viewport's minimum size is relevant on long, narrow corridors. */
export function battleCamera(map, width, height) {
  const camera = new DioramaCamera();
  camera.setWorkshop(true);
  camera.setPlan(true);
  camera.resize(width,height);
  camera.jumpTo({tx:0,ty:0,tz:0,dist:map.depth / (2 * camera.tanHalfY)});
  camera.proj[0] = 2 / map.width;
  camera.proj[5] = 2 / map.depth;
  mulMat4(camera.proj,camera.view,camera.viewProj);
  return camera;
}

// Clip the centre line before rounding to pixels. Clamping individual endpoints
// would turn a diagonal outside the map into a false wall along its edge.
function clip(x, y, dx, dy, width, height) {
  let start = -1, end = 1;
  for (const [center, delta, max] of [[x,dx,width],[y,dy,height]]) {
    if (Math.abs(delta) < 1e-8) {
      if (center < 0 || center > max) return null;
      continue;
    }
    const a = -center / delta, b = (max-center) / delta;
    start = Math.max(start,Math.min(a,b));
    end = Math.min(end,Math.max(a,b));
    if (start >= end) return null;
  }
  const point = t => [Math.round(x+dx*t) || 0,Math.round(y+dy*t) || 0];
  const [x0,y0] = point(start), [x1,y1] = point(end);
  if (x0 === x1 && y0 === y1) return null;
  return x0 > x1 || (x0 === x1 && y0 > y1) ? [x1,y1,x0,y0] : [x0,y0,x1,y1];
}

function wallLines(map, {width,height}) {
  const sx = width / map.width, sz = height / map.depth;
  const unique = new Map();
  for (const node of map.nodes) {
    if (!/^(wall|fence|barricade)(-\d+)?$/.test(node.kitId) || node.kitId === "wall-7") continue;
    const kit = assets.get(node.kitId);
    if (!kit) continue;
    const half = kit.width * node.scale * node.scaleX * .5;
    const c = clip(width/2+node.x*sx, height/2+node.z*sz,
      Math.cos(node.rotationY)*half*sx, -Math.sin(node.rotationY)*half*sz, width,height);
    if (c) unique.set(c.join(","),{c});
  }
  return Array.from(unique.values());
}

/** The selected map is the sole visibility override. No named reader, hidden
 * layer, secret route or authoring selection enters the off-screen renderer. */
export function battlePlan(input, {cell=2, walls=true} = {}) {
  if (!input) throw Error("Сначала откройте карту района.");
  const [map] = projectMaps([{...input,gmOnly:false}]);
  map.hasTraffic = false;
  for (const node of map.nodes) {
    node.showLabel = false;
    if (node.kitId && !assets.has(node.kitId)) throw Error("В карте есть элемент из другой версии библиотеки.");
  }
  const layout = battleLayout(map,cell);
  return {map,layout,walls:walls ? wallLines(map,layout) : []};
}

async function loadModels(renderer) {
  const todo = new Set();
  for (const entry of renderer._nodeEntries) {
    if (!entry.glbSpec) continue;
    const file = entry.glbSpec.file;
    // Keep an export on the full-resolution mesh at every zoom level. The
    // catalogue record itself is shared with the live editor and stays intact.
    entry.glbSpec = {...entry.glbSpec,lodFile:file};
    todo.add(dioramaGlbUrl(file));
  }
  const loader = renderer.glb;
  for (const url of todo) loader.ensureLoaded(url);
  const deadline = Date.now()+45000;
  while (todo.size) {
    if (renderer.gl?.isContextLost?.() || !renderer.ok) throw Error("Потерян контекст WebGL.");
    for (const url of todo) {
      if (loader.isFailed(url)) throw Error("Не удалось загрузить одну из моделей. Проверьте библиотеку GLB.");
      if (loader.isReady(url)) todo.delete(url);
    }
    if (Date.now() > deadline) throw Error("Модели не успели загрузиться. Повторите экспорт.");
    if (todo.size) await new Promise(resolve=>setTimeout(resolve,40));
  }
}

function encode(canvas) {
  return new Promise((resolve,reject) => {
    canvas.toBlob(blob => {
      if (blob?.type === "image/webp" && blob.size) resolve(blob);
      else reject(Error("Браузер не смог записать изображение WebP."));
    },"image/webp",.96);
  });
}

async function renderImage({map,layout}) {
  const canvas = document.createElement("canvas");
  let renderer, resized;
  try {
    renderer = new WebwayDioramaWebGL(canvas);
    if (!renderer.ok) throw Error("Для экспорта нужен WebGL 2.");
    const {imageWidth,imageHeight} = layout;
    // Use the unbloomed pass. Linear supersampling keeps narrow parapets legible.
    const dpr = Math.min(1,globalThis.devicePixelRatio || 1);
    const scale = Math.min(1.5,LIMIT/Math.max(imageWidth,imageHeight),Math.sqrt(MAX_PIXELS/(imageWidth*imageHeight)));
    const camera = battleCamera(map,imageWidth*scale/dpr,imageHeight*scale/dpr);
    const workshop = {edit:false,grid:false,selected:[],ghost:null};
    const data = localView({id:"plan",stratum:"mid"},workshop,map);
    renderer.loadDiorama(data);
    await loadModels(renderer);
    const state = {workshop,workshopDragging:true,plan:true,timeSec:0};
    renderer.render(camera,state);
    // GLB shadow transforms are registered on their first successful draw.
    if (renderer._refreshShadows) renderer.render(camera,state);
    if (!renderer.ok || renderer.gl.isContextLost()) throw Error("Не удалось отрисовать карту.");
    // Capture in the same frame: the WebGL context has preserveDrawingBuffer=false.
    if (canvas.width === imageWidth && canvas.height === imageHeight) return await encode(canvas);
    resized = document.createElement("canvas");
    resized.width = imageWidth;
    resized.height = imageHeight;
    const ctx = resized.getContext("2d",{alpha:false});
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(canvas,0,0,imageWidth,imageHeight);
    return await encode(resized);
  } finally {
    renderer?.dispose({releaseContext:true});
    canvas.width = canvas.height = 1;
    if (resized) resized.width = resized.height = 1;
  }
}

export function battleScene(plan, src, atlasId) {
  const {map,layout,walls} = plan;
  const level = "defaultLevel0000";
  return {
    name:map.name, width:layout.width, height:layout.height,
    active:false, navigation:false, padding:0,
    grid:{type:1,size:layout.grid,distance:layout.cell,units:"м"},
    initialLevel:level,
    levels:[{_id:level,name:"Основной уровень",background:{src,color:"#100e11"},elevation:{bottom:0,top:20}}],
    walls,
    flags:{"warhammer-dbc":{commorragh:{atlasId,mapId:map.id}}}
  };
}

async function uploadImage(blob, checkTarget) {
  const picker = foundry.applications.apps.FilePicker;
  const root = "worlds/"+game.world.id, path = root+"/dbc-commorragh";
  const {dirs} = await picker.browse("data",root);
  if (!dirs.some(dir=>dir.replace(/\/$/,"") === path)) {
    await checkTarget();
    await picker.createDirectory("data",path);
  }
  const {files} = await picker.browse("data",path);
  const stem = "battle-"+foundry.utils.randomID(16);
  let name = stem+".webp", i = 1;
  while (files.includes(path+"/"+name)) name = stem+"-"+(i++)+".webp";
  const file = new File([blob],name,{type:blob.type});
  await checkTarget();
  const result = await picker.upload("data",path,file,{},{notify:false});
  if (!result?.path) throw Error("Не удалось загрузить WebP в папку мира.");
  return result.path;
}

export async function exportBattlemap(st,{mode="download",atlasId,checkTarget,confirm,cell=2,walls=true} = {}) {
  if (exporting) throw Error("Дождитесь завершения экспорта текущей карты.");
  if (!["download","scene"].includes(mode) || !globalThis.game?.user?.isGM) throw Error("Экспорт доступен ведущей.");
  const workspace = st?.city?.workshop;
  const plan = battlePlan(workspace?.map,{cell,walls});
  const {layout} = plan;
  const world = game.world.id;
  async function check() {
    if (!game.user.isGM || game.world.id !== world || st.city.workshop !== workspace || await checkTarget() === false) {
      throw Error("Карта изменилась. Повторите экспорт.");
    }
  }
  exporting = true;
  try {
    if (mode === "scene") {
      const description = "В папке мира появится WebP и будет создана неактивная сцена. "+
        "Только общедоступное содержимое текущей карты, без подписей. "+
        `Размер изображения ${layout.imageWidth} × ${layout.imageHeight}, клетка ${cell} м. `+
        (walls ? `Стены по осям прямых секций, оград и баррикад на всех высотах (${plan.walls.length}). Проверьте проходы вручную.`
          : "Стены не создаются.");
      if (!await confirm("Создать боевую сцену?",description)) return null;
      await check();
    }
    const blob = await renderImage(plan);
    if (mode === "download") {
      const download = document.createElement("a");
      download.href = URL.createObjectURL(blob);
      download.download = "Commorragh-"+plan.map.id+".webp";
      try { download.click(); }
      finally { setTimeout(()=>URL.revokeObjectURL(download.href),4000); }
      return blob;
    }
    await check();
    const path = await uploadImage(blob,check);
    try {
      await check();
      const scene = await foundry.documents.Scene.create(battleScene(plan,path,atlasId),{renderSheet:false,keepEmbeddedIds:true});
      if (!scene) throw Error("Создание сцены отменено.");
      globalThis.ui?.notifications?.info("Боевая сцена создана и оставлена неактивной.");
      return scene;
    } catch (error) {
      throw Error(`${error.message} Изображение сохранено в ${path}`);
    }
  } finally {
    exporting = false;
  }
}
