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
// The seven site IDs belong to the GM's scene links, not to the layout.
// Keep their identities stable while the street graph follows the district.
const belts=[[1,0],[0,2],[1,3],[2,4],[4,5],[5,6],[6,3],[0,6],[0,5]];
const quarters={
  court:{
    sites:[[0,13,-24],[-21,7,-9],[23,6,-12],[-36,3,7],[37,-3,5],[15,-4,18],[-7,-1,31]],
    streets:[[0,1],[0,2],[1,3],[2,4],[4,5],[5,6],[6,3],[1,6],[2,5]]
  },
  arena:{
    sites:[[0,2,0],[-14,9,-28],[17,7,-28],[-32,3,0],[33,2,1],[16,-6,29],[-16,-3,29]],
    streets:[[1,2],[2,4],[4,5],[5,6],[6,3],[3,1],[0,1],[0,4],[0,6]]
  },
  docks:{
    sites:[[0,7,-22],[-24,4,-27],[27,6,-19],[-31,-2,0],[32,-2,17],[8,-7,8],[-14,-8,32]],
    streets:[[1,0],[0,2],[1,3],[2,4],[4,5],[5,6],[6,3],[0,5],[3,5]]
  },
  coven:{
    sites:[[2,13,0],[-17,10,-16],[7,6,-31],[-30,-6,9],[31,2,-13],[28,-2,17],[1,-5,31]],
    streets:[[0,1],[1,2],[2,4],[4,5],[5,6],[6,3],[1,3],[0,5],[0,4]]
  },
  fringe:{
    sites:[[-6,6,-13],[-33,3,-23],[21,1,-29],[-25,-5,4],[36,-2,-4],[20,-8,20],[-7,-7,31]],
    streets:belts
  },
  scar:{
    sites:[[-11,10,-28],[-24,2,-6],[24,4,-23],[-36,-2,18],[13,-6,1],[31,-11,25],[-9,-5,33]],
    streets:[[0,1],[0,2],[1,3],[2,4],[4,5],[5,6],[6,3],[1,4],[1,6]]
  }
};
function neighbourhood(kind,id){
  let key=1779033703;
  for(const ch of String(id))key=Math.imul(key^ch.codePointAt(0),16777619);
  const rand=()=>((key=Math.imul(key,1664525)+1013904223>>>0)/4294967296);
  const mirror=rand()<.5?1:-1,yaw=(rand()-.5)*.8,c=Math.cos(yaw),s=Math.sin(yaw);
  const {sites,streets}=quarters[kind];
  const coords=sites.map(([x,y,z],i)=>[
    mirror*(x*c+z*s),y+rand()*3-1.5,z*c-x*s,i===0?1.42:.82+rand()*.32
  ]);
  return {coords,streets};
}
export function districtView(parent,privateView){
  const kind=districtType(parent);
  const {coords,streets}=neighbourhood(kind,parent.id);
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
  const links=streets.map(([a,b],i)=>({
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
