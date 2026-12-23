// С. 222. Улучшения не являются узлами и не добавляются к кораблю при каждом открытии.
const base = [
  ["Штучнае двигло","Fast (+1)","Повреждение или отключение двигателей отнимает 1d10 HI и вызывает пожар в одном узле."],
  ["Штучнае зашытнае поле","","При схлопывании щитов бросьте 1d10. На 8+ щиты выдерживают ещё одно попадание, эффект повторяем. При 1 узел дополнительно повреждается."],
  ["Норы гротов","Enduring Spirit (-2)","Потери CP вполовину, округление вверх."],
  ["Наблюдатильныи башшни","Flak Screen (+1), Armored (-1)"],
  ["Штучный сканир","Sensitive (+10)"],
  ["Система упрафления пальбой","Aimer (+5)"],
  ["Мастирская меха","","Длительное действие раз в СХ на одно орудие. На выстрел выберите +2 RNG, переброс Unreliable Gunz, +1 Dmg или +1 Успех атаки. Затем узел обесточен на СХ."],
  ["Сакрушитильныи шипы для тарана","Deadly Ramming (1d5)"],
  ["Загоны для сквигав","","При успехе абордажа цели ещё 1d5 урона CP и CM."],
  ["Красная краска","Fast (+1)"]
];
const armour=["Грамадныи бронипластины","Maneuverable (-5), Armored (+2)"];
const button=["Агромная красная кнопка","","Раз за бой «Полный вперёд» или «Полный ход!» даёт максимальную дистанцию."];
const bridge=["Бранираваный мостик кэпа","","Мостик получает Robust Design (4)."];
const capital=[
  ["Тянучее поле","Control Features (+10/Operate (Voidship) для абордажа или тарана)","Торпедам +20 на попадание по этому кораблю."],
  ["Тронный зал","","Удвоенный урон CP, CM и HI при абордаже орками в мегаброне."],
  armour,armour,button,button,
  ["Башня чудил","","Бесплатный лэнс на НП без WC. S 1, Dmg 2d5+1, Crit 3, RNG 3."],
  ["Лишний гиниратар щита","Advanced Shields (+1)"],
  bridge,bridge
];

export const ORK_CLANS = {
  goffs:["Гоффы","Control Features (+10/Operate (Voidship) при абордаже), Control Features (+10/Command при абордаже)"],
  evilSunz:["Злые солнца","Fast (+1)"],
  badMoons:["Плохие луны","","S оружия Unreliable Gunz бросается дважды с выбором лучшего."],
  deathSkulls:["Смерточерепа","","Можно поставить один имперский узел."],
  bloodAxes:["Кровавые топоры","","Уберите Not Proppa."],
  snakebites:["Змеекусы","","Только на булыгах. При абордаже +1d5 урона CP и CM."]
};

export function rollOrkUpgrades({baseRoll,capitalRoll,isCapital=false,clan,rok=false}={}) {
  const d10=()=>Math.floor(Math.random()*10)+1;
  const pick=(table,roll)=>{
    if(!Number.isInteger(roll)||roll<1||roll>10) throw new RangeError("Ожидается результат 1d10");
    const [name,props,description=""]=table[roll-1];
    return {roll,name,props,description};
  };
  if(clan&&(!Object.hasOwn(ORK_CLANS,clan)||(clan==="snakebites"&&!rok))) throw new RangeError("Этот клан недоступен для судна");
  const results=[pick(base,baseRoll??d10())];
  if(isCapital) results.push(pick(capital,capitalRoll??d10()));
  if(clan) {
    const [name,props,description=""]=ORK_CLANS[clan];
    results.push({name,props,description,clan});
  }
  return results;
}
