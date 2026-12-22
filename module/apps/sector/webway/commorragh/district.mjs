// Локальная панорама. Слоты привязаны к родительскому месту и не входят в граф путей города.
import { commorraghVariant } from "../diorama/commorragh-assets.mjs";
const sites={
  court:[
    ["Зал аудиенций","black_heart_citadel"],["Башня советников","kabal_spire"],["Сады клинков","incubus_shrine"],
    ["Сторожевая игла","scourge_aerie"],["Казна кабала","archon_bastion"],["Причал свиты","vertinex_hangar"],["Невольничий двор","slave_promenade"]
  ],
  docks:[
    ["Адмиралтейство","obsidian_starport"],["Сухой док","vertinex_hangar"],["Таможенные врата","webway_gate"],
    ["Маяк налётчиков","scourge_aerie"],["Литейный двор","foundations_monument"],["Склад трофеев","iconoclast_mound"],["Досмотровая пристань","slave_promenade"]
  ],
  arena:[
    ["Кровавый круг","grand_crucibael"],["Ложи госпож","archon_bastion"],["Клети зверей","bone_pits"],
    ["Школа гладиаторов","spire_pit_arena"],["Воздушный створ","skyboard_coliseum"],["Парадный вход","webway_gate"],["Биржа ставок","null_city_enclave"]
  ],
  coven:[
    ["Анатомический театр","anatomical_opera"],["Хранилище тканей","flesh_tower"],["Лаборатория сращивания","coven_glass_spire"],
    ["Коллектор костей","bone_pits"],["Криокамеры","coven_glass_spire"],["Шлюз поставок","vertinex_hangar"],["Яма отбракованных","iconoclast_mound"]
  ],
  fringe:[
    ["Рынок теней","null_city_enclave"],["Обломки собора","sprawls_ruin"],["Подпольная арена","spire_pit_arena"],
    ["Бойницы наёмников","scourge_aerie"],["Костяной отвал","bone_pits"],["Узкий мост","subrealm_island"],["Старые склады","slave_promenade"]
  ],
  scar:[
    ["Запечатанный порог","khaines_gate"],["Караул теней","incubus_shrine"],["Покинутая застава","sprawls_ruin"],
    ["Провал","dysjunction_chasm"],["Смотровая игла","scourge_aerie"],["Чёрная пристань","obsidian_starport"],["Врата изгнания","aelindrach_rift"]
  ]
};

export function districtType(n){
  const k=n.archetype;
  if(/arena|coliseum|crucibael/.test(k))return "arena";
  if(/starport|hangar/.test(k)||["pandaimon","river"].includes(commorraghVariant(n)))return "docks";
  if(/coven|flesh|anatomical|bone_pits/.test(k))return "coven";
  if(/rift|chasm|gate/.test(k))return "scar";
  if(/null_city|ruin|slave|mound|subrealm/.test(k))return "fringe";
  return "court";
}

export const hasDistrict=n=>!!n && n.archetype!=="ilmaea_sun";
const coords=[[0,6,-13,1.42],[-24,4,-18,1.02],[23,7,-24,.94],[-33,0,6,.86],[34,-3,8,1.1],[12,-6,19,1.08],[-14,-3,23,1]];
export function districtView(parent,privateView){
  const kind=districtType(parent);
  const nodes=sites[kind].map(([label,archetype],index)=>{
    const id="site-"+index;
    const saved=privateView && parent.interiors?.find(s=>s.id===id);
    const [x,y,z,scale]=coords[index];
    const main=index===0;
    return {
      id,name:saved?.name||label,archetype:main?parent.archetype:archetype,
      ...(main && parent.modelVariant ? {modelVariant:parent.modelVariant} : {}),
      ...(main && parent.glbFile ? {glbFile:parent.glbFile,glbScale:parent.glbScale,glbYOff:parent.glbYOff} : {}),
      x,y,z,scale,rotationY:(index*1.07)%(Math.PI*2),origin:main?parent.origin:-1,inverted:main&&!!parent.inverted,
      subtitle:parent.name,realm:parent.realm,stratum:parent.stratum,
      factionId:parent.factionId,influence:parent.influence,claimantId:parent.claimantId,
      damage:main?parent.damage:0,rift:main&&parent.rift,siege:main&&parent.siege,uprising:main&&parent.uprising,
      attackerId:parent.attackerId,conflictProgress:parent.conflictProgress,
      ...(privateView ? {sceneId:saved?.sceneId??(main?parent.sceneId:""),
        arrivalX:saved?.arrivalX??(main?parent.arrivalX:0),arrivalY:saved?.arrivalY??(main?parent.arrivalY:0)}:{})
    };
  });
  const links=[[1,0],[0,2],[1,3],[2,4],[4,5],[5,6],[6,3],[0,6],[0,5]].map(([a,b],i)=>({
    id:"lane-"+i,fromId:nodes[a].id,toId:nodes[b].id,
    type:i===5?"raid_route":i%3?"skybridge":"chainbridge",label:"Галерея "+(i+1)
  }));
  return {id:"commorragh",district:parent.id,title:parent.name,hasRiver:false,hasTraffic:true,
    skyMood:"commorragh",nodes,links};
}

export function linkInterior(parent,site,fields) {
  if(!parent||!/^site-[0-6]$/.test(site?.id))throw Error("Здание больше не принадлежит этому кварталу.");
  const others=(parent.interiors||[]).filter(s=>s.id!==site.id);
  if(others.length>=12)throw Error("Нет свободных привязок здания.");
  const {name,sceneId,arrivalX,arrivalY}=fields;
  parent.interiors=[...others,{id:site.id,name:name.trim()||site.name,sceneId,arrivalX,arrivalY}];
}
