// The studio stores descriptions only. Canvas, generated geometry, section planes,
// camera movement and the local rendering budget never enter the world document.
export const PHASES=[["normal","Обычный день"],["reception","Приём архонта"],["alarm","Тревога"],["assault","Штурм"],["ruins","После штурма"],["breach","Дизъюнкция"]];
export const STYLES=["kabal","palace","coven","arena","fringe","docks","market","shadow","temple","scar"];
export const SURFACES=[["soot","Копоть"],["blood","Кровь"],["wet","Вода и масло"],["scar","Трещины"],["rot","Живая ткань"],["dust","Пепел и грязь"],["rune","Знак кабала"],["gold","Позолота"]];
export const SOUNDS=[["forge","Кузница"],["void","Ветер бездны"],["water","Капли и сток"],["turbine","Турбины"],["pulse","Резонанс разлома"],["alarm","Сирена"]];
export const RIFTS=[["lift","Лифт"],["gate","Свёртка пространства"],["maze","Петля улицы"],["mirror","Зеркальный узел"],["gravity","Слабая гравитация"],["dark","Абсолютная тьма"],["storm","Шторм Паутины"],["reverse","Обратная гравитация"]];
export const LIMITS={marks:96,routes:16,zones:48,profiles:6,plans:128};
export const skyKeys=["sky","sunColor","sunPower","sunPulse","sunAngle","ambient","fog","hasTraffic"];
export const phaseIds=PHASES.map(([id])=>id);
export function phaseFor(m,parent) {
  if(m.syncCity===false)return m.phase||"normal";
  return parent?.rift?"breach":parent?.siege?"assault":parent?.uprising?"alarm":parent?.damage>=70?"ruins":m.phase||"normal";
}
export const layerActive=(l,phase)=>l.visible!==false&&(!l.when||l.when==="always"||l.when===phase);
export const extras=["marks","routes","zones"];

export function skyFor(m,phase) {
  const saved=m.profiles?.find(v=>v.id===phase);
  if(saved)return Object.fromEntries(skyKeys.map(k=>[k,saved[k]]));
  return ({
    reception:{sunColor:"#ffcb88",ambient:1.12,sunAngle:54,sunPower:1.3,fog:.21},
    alarm:{sunColor:"#fa5b32",sunPower:.75,sunPulse:.44,fog:.37},
    assault:{sky:"blood",sunColor:"#ff6336",sunPower:1.16,fog:.53,sunPulse:.48},
    ruins:{sky:"mist",sunPower:.54,fog:.74,ambient:.74,hasTraffic:false},
    breach:{sky:"void",sunColor:"#ab8aff",sunAngle:-84,sunPower:1.18,sunPulse:.78,fog:.64}
  })[phase]||{};
}
export function readStudio(input,out,strict,fields) {
  const {option,flag,range,text,ref,bad}=fields;
  const point={x:range(-1000,1000),y:range(-1000,1000),z:range(-1000,1000)};
  const scale=range(.5,96,6),fraction=range(0,1,.75);
  const items=list=>option(...list.map(([id])=>id));
  const read=(raw,schema,key)=>{
    if(!raw||typeof raw!=="object"||Array.isArray(raw))bad(key);
    if(strict&&Object.keys(raw).some(k=>!Object.hasOwn(schema,k)))bad(key);
    return Object.fromEntries(Object.entries(schema).map(([k,fn])=>[k,fn(raw[k],strict&&key+"."+k)]));
  };
  const path=ps=>{
    if(!Array.isArray(ps)||ps.length<2||ps.length>48)bad("маршрут");
    return ps.map(p=>read(p,point,"путь"));
  };
  const schemas={
    marks:{...point,radius:scale,strength:fraction,kind:items(SURFACES),seed:range(0,2147483647,1,true)},
    routes:{points:path,ship:range(1,7,1,true),speed:range(.5,75,12),count:range(1,8,1,true),size:range(.25,5,1),loop:flag()},
    zones:{...point,radius:scale,strength:fraction,kind:items([...SOUNDS,...RIFTS]),target:p=>read(p??{x:0,y:0,z:0},point,"выход"),heading:range(-180,180)},
    plans:{points:path,mode:option("street","building","utility"),style:option(...STYLES),width:range(3,24,7),density:fraction,
      floors:range(1,6,2,true),seed:range(0,2147483647,1,true),plane:range(-500,500),grounded:flag(true)},
    profiles:{id:option(...phaseIds),...Object.fromEntries(skyKeys.map(k=>[k,fields.MAP[k]]))}
  };
  for(const [key,schema] of Object.entries(schemas)) {
    const rows=input[key]??[];
    if(!Array.isArray(rows)||rows.length>LIMITS[key])bad(key);
    const ids=new Set();
    out[key]=rows.map((row,i)=>{
      const profile=key==="profiles";
      const r=read(row,profile?schema:{id:ref,layerId:ref,name:text(96),...schema},key);
      if(!r.id){if(strict)bad(key);r.id=key+"-"+i;}
      if(ids.has(r.id))bad(key);
      ids.add(r.id);
      if(!profile){
        if(!r.layerId)r.layerId=out.layers[0].id;
        if(!out.layers.some(l=>l.id===r.layerId)){
          if(strict)bad("слой "+key);
          return null;
        }
      }
      return r;
    }).filter(Boolean);
  }
}

// When projecting to a player or to a battle scene, discard every alternative
// state and any effects attached to unpublished layers before sending the map.
export function studioProjection(map,ids,phase) {
  return {...skyFor(map,phase),phase,syncCity:false,profiles:map.profiles.filter(v=>v.id===phase),
    ...Object.fromEntries(extras.map(k=>[k,map[k].filter(row=>ids.has(row.layerId))]))};
}
