// Книга Пустоты, с. 215, 218–219. Два масштаба боя.
const NS = "warhammer-dbc";
const IMG = "icons/svg/";
const kraken = adult => ({
  id: adult ? "adult-kraken" : "calf-kraken", page: adult ? 218 : 219, group: "Чудовища",
  name: adult ? "Взрослый пустотный кракен / Adult Kraken" : "Детёныш пустотного кракена / Calf Kraken",
  hull: "Пустотный зверь", type: "other",
  stats: { spd:3, mn:adult?40:45, dt:adult?40:30, hi:adult?80:30, arm:adult?20:10,
    tr:adult?2:1, vs:0, cr:adult?35:30, hdw:5, turn:"90°", wc:"К2", spc:[0,0], power:[0,0],
    lc:0, pc:0, cp:100, cm:100 },
  // CP/CM — нейтральные значения движка для отсутствующего экипажа, без штрафа на MN.
  note:"Не имеет экипажа и морали. Невосприимчив к абордажу, обычному оружию и критам. Гибнет при 0 HI. Обнаружение до 8 ПЕ с DT −30, при поиске вслепую −50. Обе атаки бьют во всех направлениях. Попав щупальцем, сразу бросьте атаку пастью. При попадании кракен цепляется и автоматически бьёт пастью каждый СР. Стрелять в него может только жертва, получая половину нанесённого урона. Освобождение через Operate (Voidship)(I) + MN −30 влечёт автопопадание щупальцем.",
  nodes: [], weapons: [
    {name:"Пасть", arcs:["keel"], type:"macrobattery", count:1, power:0, range:0, strength:2, crit:6, damage:adult?"1d10+4":"1d10+2", noAmmo:true},
    {name:"Щупальце", arcs:["keel"], type:"macrobattery", count:1, power:0, range:0, strength:6, crit:7, damage:"1d5+2", props:"Опутывание", noAmmo:true}
  ]
});
export const VOID_BEASTS = [kraken(true), kraken(false)];

const talentInfo = {
  "Heightened Senses (All)": "Обострённые чувства. +10 на проверки чувств.",
  "Swift Attack": "Быстрая атака. −10, половина Успехов в попадания.",
  "Lightning Attack": "Молниеносная атака. −20, попадания по Успехам.",
  "Hard Target": "Трудная цель. После натиска или бега −10 на стрельбу по существу.",
  "Preternatural Speed": "Сверхъестественная скорость. Натиск со скоростью бега.",
  Takedown: "Нокаут. Можно оглушить неприцельно любым оружием.",
  "Double Team": "Командная работа. Дополнительные +10 при численном превосходстве.",
  Fearless: "Бесстрашный. Иммунитет к Страху, Панике и Подавлению."
};

function character(id, name, size, stats, skills, talents, traits, weapons, notes) {
  const geist = id === "ebon-geist";
  const page = geist ? 215 : 219;
  const source = "Книга Пустоты · 22.12.2026 · гл. XVI · с. " + page;
  const hp = geist ? 18 : 20;
  const img = geist ? IMG + "skull.svg" : "systems/warhammer-dbc/assets/rogue-trader/hud-icons/nat-tentacle.webp";
  const items = [];
  function add(type, name, fields, icon = "item-bag") {
    items.push({name, type, img: IMG+icon+".svg", flags:{[NS]:{lockSync:true,voidPage:page}},
      system:{book:"void",source,...fields}});
  }
  for(const name of talents) add("talent", name, {benefit: talentInfo[name],description: talentInfo[name],
    ...(name === "Preternatural Speed" ? {effects:{chargeAtRunSpeed:true}} : {})});
  for(const [name,rating=0,effects={},benefit=""] of traits) {
    add("trait", name, {rating, hasRating:rating>0, effects, benefit, description:benefit});
  }
  // Табличный урон уже содержит S.b. Явный маркер защищает от двойной
  // прибавки в combat/attack/damage-roll и учитывает изменение характеристики.
  for(const [name,damage,damageType,range,balance,props,special] of weapons) {
    add("weapon",name,{equipped:true,weaponClass:"melee",weaponType:"primitive",quality:"common",
      damage, damageType, range, balance, penetration:geist?3:0, special,
      weaponProps:props.map(key=>({key,rating:0}))}, "sword");
  }
  const statKeys = ["ws","bs","s","t","ag","int","per","wp","fel","inf"];
  return {
    name, type:"character", img, items, _folderPath:["Книга Пустоты",geist?"Демоны":"Чудовища"],
    flags:{[NS]:{setupDone:true,voidPage:page,voidId:id}},
    prototypeToken:{actorLink:false, disposition:-1, displayName:30, width:size>=4?3:size>=2?2:1,
      height:size>=4?3:size>=2?2:1,texture:{src:img}},
    system:{
      book:"void", source, size, isDaemon:geist,
      characteristics:Object.fromEntries(statKeys.map((k,i)=>[k,{base:stats[i],advance:0,supernatural:0,improvement:"none"}])),
      ...(id==="newborn-kraken"?{groupSkills:{operate:[{specialty:"Авиа",char:"ag",rank:"trained",grantedRank:"trained",cost:0}]}}:{}),
      skills:Object.fromEntries(Object.entries(skills).map(([k,rank])=>[k,{rank,cost:0}])),
      corruption:{value:geist?100:0,threshold:0}, wounds:{value:hp,max:hp,critical:0}, notes:source+"\n\n"+notes
    }
  };
}

export function voidCharacters() {
  const common = [
    ["Unnatural Strength / Сверхъестественная Сила",4,{charBonusStat:"s",charBonusValue:4}],
    ["Unnatural Toughness / Сверхъестественная Стойкость",5,{charBonusStat:"t",charBonusValue:5}],
    ["Blind / Слепота"],["Burrower / Землерой",4],["Natural Armour / Природная броня",3,{armourAll:3}],
    ["Natural Weapons / Естественное оружие"],["Unnatural Senses / Сверхъестественные чувства",20],
    ["Каменная форма жизни",0,{},"Не получает критов. Уничтожается при нуле ран."]
  ];
  return [
    character("ebon-geist","Эбеновый призрак / Ebon Geist",0,[36,0,36,40,45,14,45,42,0,6],
      {dodge:"knows", psyniscience:"knows", stealth:"veteran"},
      ["Heightened Senses (All)","Swift Attack","Lightning Attack","Hard Target","Preternatural Speed"],
      [["Bestial / Зверь"],["Daemonic / Демонический",4,{charBonusStat:"t",charBonusValue:4}],
       ["Dark Sight / Ночное зрение"],["Daemonic Presence / Демоническое присутствие",5,{},"5/5"],
       ["Deadly Natural Weapons / Смертоносное естественное оружие",3,{},"Когти, укус и рога."],
       ["Fear / Страх",2,{fearRating:2}],["Flyer / Полёт",12],["From Beyond / Не от мира сего"],
       ["Warp Instability / Варп-нестабильность"],["Warp Sight / Варп-зрение"],["Phase / Фаза"],
       ["Unnatural Agility / Сверхъестественная Ловкость",4,{charBonusStat:"ag",charBonusValue:4}],
       ["Питаемый резнёй",0,{},"Убив живое существо, исцеляет 1d5 ран до стартовых 18."],
       ["Ужас пустоты",0,{},"На корабле или станции Истончение Завесы получает +2."]],
      [["Ледяные когти / Frost Claws","1d10+S.b","rending",1,0,["reinforced"],"0–1, ладонь."],
       ["Чёрные рога / Black Horns","2d10+S.b","rending",0,-2,["reinforced"],"Только с натиска. В этот ход атаки руками с −30."],
       ["Пустотная пасть / Void Maw","1d10+S.b","rending",0,-2,["reinforced","tearing"],"Только в борьбе."]],
       "Охотится из засады, преследует бегущих. Инициатива 4. Inf 2d5. Скорость 8/16/48/48."),
    character("defensive-tentaculum","Защитное щупальце / Defensive Tentaculum",2,[35,0,45,45,45,0,25,0,0,0],
      {dodge:"knows",awareness:"trained"},["Swift Attack","Takedown","Double Team"],
      [...common,["Аутоиммунный ответ",0,{stationary:true},"Невосприимчиво к влиянию на разум и Страху."]],
      [["Каменное щупальце / Stone Tentacles","1d10+S.b","impact",5,1,["primitive"],"Дальность 2–5."]],
      "Скорость 0. Может зарыться в тело кракена и вырасти в другом месте."),
    character("newborn-kraken","Новорождённый кракен / Newborn Kraken",4,[35,0,45,45,45,15,25,37,0,0],
      {dodge:"trained",awareness:"trained",athletics:"knows"},["Swift Attack","Takedown","Double Team","Fearless"],
      [...common,["Bestial / Зверь"],["Flyer / Полёт",10]],
      [["Каменное щупальце / Stone Tentacles","1d10+S.b","rending",5,-2,["flexible","primitive"],"2–5. Попадание сразу берёт в Захват."],
       ["Пустотная пасть / Void Maw","1d10+S.b","rending",0,-2,["primitive","tearing"],"Только в борьбе."]],
      "Размер 5 при выходе из астероида свыше 1 км. Operate (Aeronautica) +10. При захвате техники водитель может освободиться через Operate(A) −30. Успех влечёт автопопадание щупальцем без нового Захвата.")
  ];
}
