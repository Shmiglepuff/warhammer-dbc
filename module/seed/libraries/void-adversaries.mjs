// Книга Пустоты 22.12.2026 • гл. XVI. Исходники Actor, без обращений к миру при импорте.
import { VOID_SHIP_PROFILES } from "../../constants/void-adversaries-data.mjs";
import { VOID_BEASTS, voidCharacters } from "./void-beasts.mjs";
import { rollOrkUpgrades } from "./void-ork-upgrades.mjs";
import { SHIP_COMPONENTS, parseShipProps } from "../../constants/ship-components.mjs";
import { SHIPTYPE_CATEGORY, computeShipIdentity } from "../../constants/ship-tokens.mjs";
import { CREW_RATING_TABLE } from "../../constants/ship.mjs";
import { SMALL_CRAFT } from "../../constants/small-craft.mjs";
import { OTHER_ACTOR_DEFAULTS } from "../../data/defaults/actors-other.mjs";
import { VOID_VEHICLE_ITEM_DEFAULTS } from "../../data/defaults/items-void-vehicle.mjs";
import { prepareShipData } from "../../data/derived/ship.mjs";

export { rollOrkUpgrades };
const NS = "warhammer-dbc";
const ROOT = "Книга Пустоты";
const ASSETS = "systems/warhammer-dbc/assets/";
const source = p => ROOT + " · 22.12.2026 · гл. XVI · с. " + p.page;
const presets = [...VOID_SHIP_PROFILES, ...VOID_BEASTS];
const profiles = new Map(presets.map(p => [p.id, p]));
const nodeIndex = new Map();
const normName = s => s.toLowerCase().replaceAll("ё", "е").replace(/(?:^|\s)образца\s/gu, "").replace(/[^a-zа-я0-9]/gu, "");
for (const {system: sys} of SHIP_COMPONENTS) {
  const name = sys.voidName?.split("/").slice(1).join("/");
  if (!name || sys.kind === "hull") continue;
  const key = normName(name);
  if (!nodeIndex.has(key)) nodeIndex.set(key, []);
  nodeIndex.get(key).push(sys);
}

function findNode(type, node) {
  const name = node.name.match(/\(как ([^()]+)\)/u)?.[1] || node.name;
  const candidates = (nodeIndex.get(normName(name)) || []).filter(s =>
    s.kind === node.kind || (node.kind === "supplemental" && ["hold", "astropath", "occulum"].includes(s.kind))
  );
  const exact = candidates.filter(s => s.hulls?.split(/[,;]\s*/).includes(SHIPTYPE_CATEGORY[type]));
  if (exact.length === 1) return exact[0];
  return candidates.length === 1 ? candidates[0] : null;
}

function item(p, type, name, data, img = "icons/svg/item-bag.svg") {
  return {
    name, type, img,
    flags: { [NS]: { lockSync: true, voidPage: p.page } },
    system: { ...structuredClone(VOID_VEHICLE_ITEM_DEFAULTS[type]), book: "void", source: source(p), ...data }
  };
}

function component(p, name, kind, props, data = {}) {
  const aspects = props || "";
  // Внутренние разделители значений (например, Long Range) сохраняем.
  let depth = 0;
  let normalized = "";
  for (const char of aspects) {
    if (char === "(") depth++;
    if (char === ")") depth = Math.max(0, depth - 1);
    normalized += char === ";" && !depth ? "," : char;
  }
  const { shipProps } = parseShipProps(normalized);
  return item(p, "component", name, {
    kind, aspects, shipProps, description: aspects, external: /\bExternal\b/.test(aspects),
    essential: !["weapon", "supplemental", "hold"].includes(kind), ...data
  });
}

function installNode(p, node, count) {
  const ref = findNode(p.type, node);
  const piece = component(p, node.name, ref?.kind || node.kind, node.props, {
    description: ref?.description || node.props || "",
    power: Math.max(0, ref?.power || 0), space: ref?.space || 0,
    lcBonus: Number(node.props?.match(/\bLC \((\d+)/)?.[1] || 0),
    pcBonus: Number(node.props?.match(/\bPC \((\d+)/)?.[1] || 0)
  });
  const s = piece.system;
  if (node.kind === "drive") s.power = -p.stats.power[1];
  if (node.kind === "voidShield") {
    s.modChar = "voidShields";
    s.modValue = p.stats.vs / count;
  }
  return piece;
}

// Не монтируем одновременно взаимоисключающие профили и не занимаем лишние WC.
// МИ может выбрать другой штатный вариант при создании из API.
const loadouts = {
  "attack-ship": { default: [0,1,2], valid: a => a.length === 3 && a[0] === 0 && a.slice(1).every(n => n >= 1 && n <= 3) && a.filter(n => n === 2).length <= 1 },
  spaceship: { default: [0,1,4,5,4,5], valid: a => a.length === 6 && a.slice(0,2).every(n => n >= 0 && n <= 3) && a.slice(0,2).filter(n => n >= 2).length <= 1 && a.slice(2).every(n => n >= 4 && n <= 7) && ![2,4].some(i => a[i] === 6 && a[i+1] === 6) },
  "hammer-battlekroozer": { default: [0,1,3,4,5], valid: a => [[0,1,3,4,5],[0,2,3,4,5]].some(row => row.join() === a.join()) },
  rok: { default: [0,1,2], valid: a => ["0,1,2", "0,1,3"].includes(a.join()) },
  "shadowhunter-class-escort": { default: [0], valid: a => a.length === 1 && a[0] <= 1 },
  "torture-class-cruiser": { default: [0,2], valid: a => ["0,2","0,1,2"].includes(a.join()) },
  "corsair-class-escort": { default: [0,1], valid: a => ["0,1","0,2","0,3"].includes(a.join()) }
};

function armament(p, selection) {
  const pool = p.weapons;
  const spec = loadouts[p.id];
  const indices = selection ?? spec?.default ?? pool.map((_, i) => i);
  if (selection != null && (!spec || !Array.isArray(indices) || !indices.every(n => Number.isInteger(n) && pool[n]) || !spec.valid(indices))) {
    throw new RangeError("Недопустимый набор орудий для " + p.name);
  }
  const guns = [];
  for (const [slot, index] of indices.entries()) {
    const w = pool[index];
    const count = p.id === "torture-class-cruiser" && index === 0 && indices.includes(1) ? 1 : w.count;
    const match = String(w.strength).match(/^1d5(?:\+(\d+))?$/);
    const strength = match ? 5 + Number(match[1] || 0) : w.strength;
    const label = w.name.replace(/^\d+ /u, "").replace(/ \(по 1 на борт\)| \(2\)| \(4\)| \(6\)|, по 2 .*/u, "");
    const ref = findNode(p.type, { name: label, kind: "weapon" });
    for (let j = 0; j < count; j++) {
      const arc = p.id === "spaceship" && slot >= 2 ? (slot < 4 ? "port" : "star") : w.arcs[j % w.arcs.length];
      const quadrant = p.id === "ramilies-star-fort" && count === 8 ? Math.floor(j/2)+1 : 0;
      const name = quadrant ? label + " · Квадрант " + quadrant : label;
      const gun = component(p, name, "weapon", w.props, {
        power: w.power, space: ref?.space || 0,
        weapon: {
          wType: w.type, arc, strength, damage: w.damage, crit: w.crit, range: w.range,
          ...(match ? { strengthFormula: w.strength, strengthRollTwice: /дважды/.test(w.props) } : {})
        }
      });
      if (w.noAmmo && !gun.system.shipProps.some(t => t.key === "selfSustaining")) gun.system.shipProps.push({key: "selfSustaining"});
      guns.push(gun);
    }
  }
  return guns;
}

function stores(p, guns) {
  const cargo = [];
  const bays = guns.filter(g => g.system.weapon.wType === "bay");
  const bayInfo = bays.map(g => g.system.aspects).join(" ");
  if (bays.length) {
    for (const craft of SMALL_CRAFT) {
      const match = craft.name.match(/«([^»]+)»/u)?.[1] || craft.name;
      const orc = p.group === "Орки" || p.id === "ork-attack-moon";
      const chosen = bayInfo.includes(match) || (orc && craft.system.faction === "Орки")
        || (p.group === "Крууты" && craft.system.faction === "Крууты")
        || (p.group === "Рак’гол" && /Кровавый/u.test(craft.name));
      if (chosen) cargo.push(item(p, "smallCraft", craft.name, {...structuredClone(craft.system),book:"void",
        source:source(p),qty:orc && p.group === "Орки" ? (p.id === "hammer-battlekroozer"?4:2) : 1},craft.img));
    }
  }
  for(const g of guns.filter(g => g.system.weapon.wType === "torpedo")) {
    const desc = g.system.aspects;
    const heads = /нейтронн/iu.test(desc) ? ["neutron"] : /абордажн/iu.test(desc) ? ["boarding"]
      : /Кровопийцы/u.test(desc) ? ["plasma","drukhari"] : ["plasma"];
    for(const warhead of heads) {
      const label = {neutron:"Нейтронные торпеды",boarding:"Абордажные торпеды",plasma:"Плазменные торпеды",drukhari:"Кровопийцы друкхари"}[warhead];
      cargo.push(item(p,"torpedo",label,{
        warhead, navSystem:/самонаводящ/iu.test(desc)?"homing":"standard",
        quantity:/запас 30 торпед/u.test(desc)?30:g.system.weapon.strength,
        description:desc
      },ASSETS+"item-icons/torpedo.svg"));
    }
  }
  return cargo;
}

function buildShip(p, selection) {
  const t = p.stats;
  const station = p.group === "Станции";
  const beast = p.group === "Чудовища";
  const relation = station && !["ork-attack-moon","corsair-haven"].includes(p.id) ? "neutral" : "enemy";
  const system = structuredClone(OTHER_ACTOR_DEFAULTS.ship);
  const hull = component(p, p.hull, "hull", p.props);
  const hb = hull.system.hull;
  Object.assign(hb, {shipType:p.type, spaceMax:t.spc[1], headway:t.hdw, turnArc:t.turn,
    hullIntegrity:t.hi, weaponCapacity:t.wc, profilePowerUsed:0, profileSpaceUsed:0});
  const base = {speed:t.spd,manoeuvrability:t.mn,detection:t.dt,voidShields:t.vs,armour:t.arm,turretRating:t.tr};
  const notes = [source(p), p.note];
  if (station && p.id !== "ork-attack-moon") notes.push("Космическая станция. Не движется и не маневрирует. Для работы нужны корпус, генераторий, щиты, мостик и жизнеобеспечение, если профиль не оговаривает исключение.");
  if (p.group==="Рак’гол") notes.push("Тихий ход −10. Авгуры видят судно на 5 ПЕ ближе. На борту незащищённые чужаки каждый час проверяют T +0 или получают 1d10 E в обход брони.");
  if (p.group==="Друкхари") notes.push("Самонаводящиеся торпеды. Паруса имитируют другой корабль до визуального контакта. Смена образца — свободное действие Проводника, Scrutiny(P) +10.");
  if (loadouts[p.id]) notes.push("Варианты оснащения\n"+p.weapons.map((w,i)=>i+" · "+w.name+" · S "+w.strength+" · RNG "+w.range+" · Dmg "+(w.damage||"—")+" · Crit "+(w.crit||"—")+" · "+(w.props||"")).join("\n"));
  if(p.weapons.some(w=>w.type==="torpedo" || w.type==="bay")) notes.push("Если запасы не указаны, для старта выданы один залп каждого типа торпед и по одной эскадрилье каждого доступного типа.");
  Object.assign(system,{shipType:p.type,shipClass:p.hull,shipRelation:relation,origin:p.group,
    crewIsChaos:p.group==="Хаос",book:"void",source:source(p),notes:notes.join("\n\n"),
    hullIntegrity:{value:t.hi,max:t.hi},crew:{population:t.cp,morale:t.cm,moraleMax:t.cm,rating:CREW_RATING_TABLE.find(r=>r.skill===t.cr)?.label||String(t.cr)}});
  const nodes=p.nodes.flatMap(n=>{
    const count = /^4 ×/.test(n.name)?4:/^Гражданские палубы \(3\)/u.test(n.name)?3:1;
    return Array.from({length:count},(_,j)=>installNode(p, count===1?n:{...n,
      name:count===4?"Массив пустотных щитов «Бастион» · Квадрант "+(j+1):"Гражданские палубы"},count));
  });
  const guns=armament(p,selection);
  const actor = {
    name:p.name,type:"ship",system,items:[hull,...nodes,...guns,...stores(p,guns)],
    _folderPath:[ROOT,p.group],
    flags:{[NS]:{voidId:p.id,voidPage:p.page,setupDone:true}}
  };
  // В таблицах приведены итоги. Разово вычитаем вклад узлов при создании:
  // после повреждения, снятия или установки узла работает обычный расчёт листа.
  prepareShipData(actor);
  let d=system.derived;
  for(const [k,v] of Object.entries(base)) hull.system.chars[k]=v-d.chars[k];
  hb.hullIntegrity += t.hi - d.hullIntegrityMax;
  hull.system.lcBonus += t.lc - d.lc.max;
  hull.system.pcBonus += t.pc - d.pc.max;
  system.crew.moraleMax -= d.moraleMaxBonus;
  system.spMax = d.sp.spent;
  // Уникальные узлы зачастую не имеют отдельной цены. Не приписываем им
  // произвольные расходы. В паспорт попадает неразложенная часть итога.
  for(const [field,used,target,extra] of [
    ["power",d.power.used,t.power[0],"profilePowerUsed"],
    ["space",d.space.used,t.spc[0],"profileSpaceUsed"]
  ]) {
    if(used>target) {
      // Стоимость типового узла несовместима с этим готовым кораблём.
      for(const node of nodes) if(node.system[field]>0) node.system[field]=0;
      prepareShipData(actor);
    }
    hb[extra]=Math.max(0,target-system.derived[field].used);
  }
  system.supplies.value=d.supplies.max;
  delete system.derived;
  for(const it of actor.items) delete it.system.qualityMods;
  const identity=computeShipIdentity(actor);
  const icon=station?ASSETS+"map-icons/station.svg":beast?ASSETS+"rogue-trader/hud-icons/nat-tentacle.webp":identity?.icon||ASSETS+"ship-icons/cruiser.svg";
  const size=station?3:beast?2:identity?.width||1;
  actor.img=icon;
  actor.prototypeToken={actorLink:false,displayName:30,width:size,height:station||beast?size:identity?.height||size,
    disposition:relation==="enemy"?-1:0,texture:{src:icon}};
  return actor;
}

export function buildVoidAdversary(id, options={}) {
  const p=profiles.get(id);
  if(p) return buildShip(p, options.weapons);
  const npc=voidCharacters().find(a=>a.flags[NS].voidId===id);
  if(!npc) throw new RangeError("Нет профиля с кодом "+id);
  return npc;
}

export function buildVoidAdversaries() {
  return [...presets.map(p=>buildShip(p)),...voidCharacters()];
}

const squad=(min,max,name,ships)=>({min,max,name,ships:Object.entries(ships).map(([id,count])=>({id,count}))});
export const VOID_SQUADRONS = [
  squad(1,2,"Пиратская стая",{"pirate-iconoclast":3}),
  squad(3,3,"Пиратская засада",{"pirate-cobra":2,"pirate-iconoclast":1}),
  squad(4,5,"Флотский патруль",{"imperial-sword-frigate":2,"imperial-firestorm-frigate":1}),
  squad(6,6,"Флотское соединение",{"imperial-lunar-class-cruiser":1,"imperial-sword-frigate":2}),
  squad(7,7,"Конвой",{"mule-transport-barge":2,merchant:1,"imperial-sword-frigate":1}),
  squad(8,8,"Налёт Хаоса",{"chaos-infidel":3}),
  squad(9,9,"Рейд Хаоса",{"chaos-carnage-class-cruiser":1,"chaos-infidel":2}),
  squad(10,10,"Охота Космодесанта",{"astartes-gladius-frigate":2})
];
export function selectVoidSquadron(roll) {
  if(!Number.isInteger(roll)||roll<1||roll>10) throw new RangeError("Эскадра требует 1d10 от 1 до 10");
  return VOID_SQUADRONS.find(s=>roll>=s.min&&roll<=s.max);
}
export function buildVoidSquadron(roll) {
  return selectVoidSquadron(roll).ships.flatMap(({id,count})=>Array.from({length:count},(_,j)=>{
    const ship=buildVoidAdversary(id);
    if(count>1) ship.name+=" №"+(j+1);
    delete ship._folderPath;
    return ship;
  }));
}
