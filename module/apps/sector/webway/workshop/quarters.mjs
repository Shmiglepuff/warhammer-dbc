import { districtType } from "../commorragh/district.mjs";
import { CATALOG } from "./catalog.mjs";

// Each family shares bay sizes, so a change of style never blocks the street.
// The same grammar is used for automatic districts and the GM's custom blocks.
export const quarters={
  kabal:{
    name:"Шпили кабалов",avenue:"Проспект Семи Клинков",tint:"#dfeafa",sky:"city",base:"obsidian",
    hall:"archon-palace",tower:"kabal-tower",house:["kabal-tower","tenement","watch","shrine"],
    edge:["watch","shrine","tenement"],wares:["crate","obelisk","banner"],
    gate:"gate",lamp:"lamp-2",flag:"banner",pillar:"pillar-2",wall:"wall-4",rail:"fence",road:"road-2",bridge:"bridge",plaza:"plaza-5"
  },
  palace:{
    name:"Дворцы архонтов",avenue:"Террасы наследников",tint:"#ffebc5",sky:"city",base:"obsidian",
    hall:"archon-palace-3",tower:"archon-palace",house:["archon-palace","pavilion","kabal-tower"],
    edge:["pavilion","archon-palace","shrine"],wares:["altar","fountain","banner"],
    gate:"gate-3",lamp:"lamp-6",flag:"banner",pillar:"pillar-4",wall:"wall-6",rail:"fence-3",road:"road-7",bridge:"bridge-3",plaza:"plaza-6"
  },
  coven:{
    name:"Ковены гомункулов",avenue:"Коллектор ихора",tint:"#ace4cc",sky:"mist",base:"bone",
    hall:"clinic",tower:"coven-spire",house:["clinic","coven-spire","tank","growth"],
    edge:["growth","tank","coven-spire"],wares:["rack","tank","growth"],
    gate:"gate-7",lamp:"lamp-7",flag:"banner-3",pillar:"pillar-5",wall:"wall-8",rail:"fence-4",road:"road-6",bridge:"bridge-4",plaza:"plaza-4"
  },
  arena:{
    name:"Арены культов",avenue:"Галерея чемпионов",tint:"#ffbca8",sky:"blood",base:"sand",
    hall:"wych-hall",tower:"wych-hall",house:["wych-hall","tribune","cage","pit"],
    edge:["pit","tribune","wych-hall"],wares:["stock","cage","banner"],
    gate:"gate-5",lamp:"brazier",flag:"banner-6",pillar:"pillar-4",wall:"wall-6",rail:"fence-2",road:"road-4",bridge:"bridge-3",plaza:"plaza-3"
  },
  fringe:{
    name:"Нижний город",avenue:"Ломаные дворы",tint:"#ddc3a6",sky:"city",base:"iron",
    hall:"bazaar",tower:"tenement",house:["shack","tenement","ruin","factory"],
    edge:["tenement","shack","ruin"],wares:["barrel","rubble","stall"],
    gate:"gate-4",lamp:"lamp-3",flag:"banner-5",pillar:"pillar-3",wall:"wall-7",rail:"fence-6",road:"road-5",bridge:"bridge-5",plaza:"plaza-2"
  },
  docks:{
    name:"Порты и верфи",avenue:"Грузовой траверс",tint:"#a6dbec",sky:"mist",base:"iron",
    hall:"dock",tower:"crane",house:["dock","crane","factory","hoist"],
    edge:["mast","crane","dock"],wares:["barrel","crate","pump"],
    gate:"gate-4",lamp:"lamp-4",flag:"banner-5",pillar:"pillar-3",wall:"wall-5",rail:"fence-5",road:"road-8",bridge:"bridge-7",plaza:"plaza-2"
  },
  market:{
    name:"Невольничьи рынки",avenue:"Аукционные ряды",tint:"#f6cf9e",sky:"city",base:"iron",
    hall:"bazaar-2",tower:"watch",house:["bazaar","stall","tenement","cage"],
    edge:["hoist","bazaar","cage"],wares:["stall","stock","cage"],
    gate:"gate-3",lamp:"lamp-5",flag:"banner-2",pillar:"pillar-3",wall:"wall-4",rail:"fence-3",road:"road-4",bridge:"bridge-2",plaza:"plaza-2"
  },
  shadow:{
    name:"Элиндрах",avenue:"Пролёт без эха",tint:"#8797c5",sky:"void",base:"obsidian",
    hall:"shrine-5",tower:"shrine",house:["shrine","obelisk","ruin","watch"],
    edge:["obelisk","ruin","shrine"],wares:["rubble","obelisk","altar"],
    gate:"portal-3",lamp:"brazier-4",flag:"banner-5",pillar:"pillar",wall:"wall-3",rail:"fence",road:"road",bridge:"bridge-2",plaza:"plaza-4"
  },
  temple:{
    name:"Храмы инкубов",avenue:"Путь клайва",tint:"#d9cfb5",sky:"city",base:"obsidian",
    hall:"cathedral-2",tower:"cathedral",house:["shrine","cathedral","pillar","obelisk"],
    edge:["altar","shrine","colossus"],wares:["altar","obelisk","banner"],
    gate:"gate-5",lamp:"brazier-3",flag:"banner-4",pillar:"pillar-4",wall:"wall-3",rail:"fence-2",road:"road-2",bridge:"bridge",plaza:"plaza-6"
  },
  scar:{
    name:"Области катастроф",avenue:"Пролом печати",tint:"#d8a6c1",sky:"blood",base:"obsidian",
    hall:"cathedral",tower:"ruin",house:["ruin","obelisk","ruin","shrine"],
    edge:["ruin","rubble","obelisk"],wares:["rubble","barricade","barrel"],
    gate:"portal-2",lamp:"brazier-5",flag:"banner-5",pillar:"pillar-3",wall:"wall-7",rail:"fence-5",road:"road-6",bridge:"bridge-6",plaza:"plaza-3"
  }
};

// Facing pairs are authored separately. From street level they are the
// silhouette of the district, even when the map is viewed without labels.
// The first two entries bookend the public stair; the next two stand behind
// them. Last is the pair of forms suspended from the overhead crossing.
export const forecourts={
  kabal:[["colossus-6","colossus-2"],["kabal-tower-5","archon-palace-5"],["obelisk-3","obelisk-3"]],
  palace:[["colossus-3","colossus-5"],["archon-palace-3","pavilion-5"],["obelisk-4","obelisk"]],
  coven:[["tank-5","growth"],["coven-spire-5","clinic-2"],["growth-3","growth-4"]],
  arena:[["colossus","colossus-4"],["arena-4","tribune-4"],["cage-5","cage-2"]],
  fringe:[["watch-2","ruin-2"],["shack-4","tenement-7"],["cage-5","obelisk-4"]],
  docks:[["crane-4","mast-2"],["dock-4","crane-3"],["cage-5","obelisk-2"]],
  market:[["hoist-3","hoist-5"],["bazaar-2","bazaar-5"],["cage-4","cage-5"]],
  shadow:[["obelisk-4","obelisk-5"],["shrine-5","shrine-4"],["obelisk-5","obelisk-3"]],
  temple:[["colossus-4","colossus"],["cathedral-2","cathedral-3"],["obelisk","obelisk-4"]],
  scar:[["colossus-7","pillar-6"],["ruin-2","ruin-5"],["obelisk-3","cage-3"]]
};

// Peripheral landmarks frame the view when approaching from a neighbouring
// borough. Variants also change the service alleys behind the main façades.
export const outskirts={
  palace:["archon_bastion","kabal_spire","incubus_shrine","scourge_aerie"],
  coven:["bone_pits","anatomical_opera","coven_glass_spire","flesh_tower"],
  arena:["spire_pit_arena","skyboard_coliseum","bone_pits","grand_crucibael"],
  fringe:["null_city_enclave","sprawls_ruin","iconoclast_mound","old_city"],
  docks:["vertinex_hangar","obsidian_starport","scourge_aerie","webway_gate"],
  market:["iconoclast_mound","slave_promenade","null_city_enclave","spire_pit_arena"],
  shadow:["aelindrach_rift","inverted_spire","khaines_gate","dysjunction_chasm"],
  temple:["incubus_shrine","foundations_monument","archon_bastion","webway_gate"],
  scar:["dysjunction_chasm","sprawls_ruin","iconoclast_mound","khaines_gate"]
};

export const districtStyle=n=>{
  if(!n?.archetype)return "kabal";
  const key=n.archetype;
  if(key==="aelindrach_rift")return "shadow";
  if(key==="slave_promenade")return "market";
  if(key==="incubus_shrine")return "temple";
  if(key==="archon_bastion")return "palace";
  const type=districtType(n);
  return type==="court"?"kabal":type;
};

export const families=new Map();
for(const p of CATALOG){
  const key=p.id.replace(/-\d+$/,"");
  if(!families.has(key))families.set(key,[]);
  families.get(key).push(p.id);
}
