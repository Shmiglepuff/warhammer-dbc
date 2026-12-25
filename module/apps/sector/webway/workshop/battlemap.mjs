import { WebwayDioramaWebGL, DioramaCamera, dioramaGlbUrl } from "../webway-diorama-webgl.mjs";
import { mulMat4 } from "../diorama/diorama-camera.mjs";
import { projectMaps } from "./data.mjs";
import { assets, localView } from "./model.mjs";
import { battleEnvironment } from "./tactical-export.mjs";
import { defaultLevel, floorMap, marked } from "./tactical-space.mjs";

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

/** The selected map is the sole visibility override. No named reader, hidden
 * layer, secret route or authoring selection enters the off-screen renderer. */
export function battlePlan(input, {cell=2, walls=true, multiple=true, parent} = {}) {
  if (!input) throw Error("Сначала откройте карту района.");
  const [map] = projectMaps([{...input,gmOnly:false}],{parent});
  map.hasTraffic = false;
  map.routes=[];
  for (const node of map.nodes) {
    node.showLabel = false;
    if (node.kitId && !assets.has(node.kitId)) throw Error("В карте есть элемент из другой версии библиотеки.");
  }
  const layout = battleLayout(map,cell);
  return {map,layout,...battleEnvironment(map,layout,{walls,multiple})};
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

async function renderImage({map,layout},renderer) {
  const canvas = renderer.canvas;
  let resized;
  try {
    if (!renderer.ok) throw Error("Для экспорта нужен WebGL 2.");
    const {imageWidth,imageHeight} = layout;
    // Use the unbloomed pass. Linear supersampling keeps narrow parapets legible.
    const dpr = Math.min(1,globalThis.devicePixelRatio || 1);
    const scale = Math.min(1.5,LIMIT/Math.max(imageWidth,imageHeight),Math.sqrt(MAX_PIXELS/(imageWidth*imageHeight)));
    const camera = battleCamera(map,imageWidth*scale/dpr,imageHeight*scale/dpr);
    const workshop = {map,edit:false,grid:false,selected:[],ghost:null,exporting:true};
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
    if (resized) resized.width = resized.height = 1;
  }
}

async function renderPlans(plan,all,check) {
  const canvas=document.createElement("canvas");
  let renderer;
  try{
    renderer=new WebwayDioramaWebGL(canvas);
    if(!all)return [await renderImage(plan,renderer)];
    const blobs=[];
    for(const level of plan.levels){
      await check();
      const map=floorMap(plan.map,level);
      blobs.push(await renderImage({map,layout:plan.layout},renderer));
    }
    return blobs;
  }finally{
    renderer?.dispose({releaseContext:true});
    canvas.width=canvas.height=1;
  }
}

export function battleScene(plan, src, atlasId, districtId) {
  const {map,layout,walls,structures,lights,regions,levels} = plan;
  return {
    name:map.name, width:layout.width, height:layout.height,
    active:false, navigation:false, padding:0,
    grid:{type:1,size:layout.grid,distance:layout.cell,units:"м"},
    initialLevel:defaultLevel,
    levels:levels.map((level,i)=>({...level,background:{src:Array.isArray(src)?src[i]:src,color:"#100e11"}})),
    walls:[...walls,...structures],lights,regions,tokenVision:true,fog:{mode:1},
    flags:marked({atlasId,mapId:map.id,...(districtId?{districtId}:{}),width:map.width,depth:map.depth})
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
  const parent=st.city.source?.nodes?.find(n=>n.id===st.city.district);
  const plan = battlePlan(workspace?.map,{cell,walls,multiple:workspace?.singleFloor!==true,parent});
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
      const description = "Будет создана неактивная сцена с отдельным WebP для каждого яруса. "+
        "Только общедоступное содержимое текущей карты, без подписей. "+
        `Размер изображения ${layout.imageWidth} × ${layout.imageHeight}, клетка ${cell} м. `+
        `Ярусов ${plan.levels.length}, светильников ${plan.lights.length}, областей ${plan.regions.length}. `+
        (walls ? `Стен и створок ${plan.walls.length+plan.structures.length}. Проверьте проходы вручную.`
          : "Стены не создаются.");
      if (!await confirm("Создать боевую сцену?",description)) return null;
      await check();
    }
    const blobs = await renderPlans(plan,mode==="scene",check);
    if (mode === "download") {
      const [blob]=blobs;
      const download = document.createElement("a");
      download.href = URL.createObjectURL(blob);
      download.download = "Commorragh-"+plan.map.id+".webp";
      try { download.click(); }
      finally { setTimeout(()=>URL.revokeObjectURL(download.href),4000); }
      return blob;
    }
    await check();
    const paths=[];
    try {
      for(const blob of blobs)paths.push(await uploadImage(blob,check));
      await check();
      const scene = await foundry.documents.Scene.create(battleScene(plan,paths,atlasId,st.city.district),{renderSheet:false,keepEmbeddedIds:true});
      if (!scene) throw Error("Создание сцены отменено.");
      workspace.battleId=scene.id;
      globalThis.ui?.notifications?.info("Боевая сцена создана и оставлена неактивной.");
      return scene;
    } catch (error) {
      if(!paths.length)throw error;
      throw Error(`${error.message} Сохранённые изображения — ${paths.join(", ")}`, { cause: error });
    }
  } finally {
    exporting = false;
  }
}
