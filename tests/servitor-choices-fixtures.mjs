// Независимые образцы выдачи для проверки в Node и на листе Foundry.
const sequence = (prefix, values) => Object.fromEntries(values.map((v, i) => [prefix + i, v]));
const melee = ["Disarm / Обезоружить", "Double Team / Гурьбой", "Raptor / Раптор", "Reaper / Жнец"];
const second = ["Bayonet Charge / Штыковая Атака", "Blade Binding / Сцепление Клинков"];
const clipeus = [...melee, ...second, "Blademaster / Мастер Клинка"];
const kat = [...clipeus, "Flesh Render / Терзатель Плоти", "Savior / Спаситель",
  "Steady Footwork / Надёжная Стойка", "Stock Grip / Прикладный Хват", "Sure Strike / Верный Удар",
  "Takedown / Вырубание", "Counter Attack / Контратака", "Cleave / Разрубить", "Swift Attack / Быстрая Атака"];
const common = ["Адептус Арбитес", "Адептус Астра Телепатика", "Администратум", "Война", "Технология", "Архивраг"];
const trades = ["Бронник", "Оружейник", "Инженер", "Корабел", "Космоход"];
const scholastic = ["Астромантия", "Бюрократия", "Геральдика", "Звери", "Правосудие"];

export function servitorExample(id, base) {
  const values = { base, mode: "create", baseTrade0: "Повар", baseTrade1: "Плотник",
    baseCommon0: "Адептус Механикум", baseCommon1: "Технология" };
  if (id === "armed-pugnis") Object.assign(values, sequence("talent", melee.slice(0, 2)));
  if (id === "armed-jupiter") Object.assign(values, sequence("talent",
    ["Aim Focus / Фокус на Прицеле", "Chamber In / Досылание"]));
  if (id === "armed-clipeus") Object.assign(values, sequence("talent", clipeus));
  if (id.startsWith("armed-kataphron-")) Object.assign(values, sequence("talent", kat),
    Object.fromEntries(kat.map((_, n) => [`talent${n}Folder`, "Рукопашные"])),
    sequence("katSkill", ["awareness", "awareness", "athletics", "athletics", "dodge", "dodge",
      "dodge", "parry", "parry", "parry", "medicae", "techUse"]));
  if (id === "labor-loaded") values.p0Trade0 = "Инженер";
  if (id === "labor-monotask") values.monoTrade0 = "Инженер";
  if (id === "labor-heavy-repair") Object.assign(values, sequence("repairTrade", trades.slice(0, 2)));
  if (id === "labor-janus") Object.assign(values, sequence("janusTrade", trades),
    sequence("janusCommon", common), sequence("janusScholastic", scholastic.slice(0, 4)));
  if (id.includes("nephilim")) Object.assign(values, sequence("nephTrade", trades.slice(0, 4)),
    sequence("nephCommon", common.filter(n => n !== "Технология")), sequence("nephScholastic", scholastic),
    sequence("nephForbidden", ["Астартес", "Варп", "Механикум", "Археотех"]),
    { mastery0: "awareness", mastery1: "stealth" });
  if (id === "skull-mimir") Object.assign(values, {mimirSchool: "pyromancy"}, sequence("mimirPower",
    ["Manifest Flame / Проявить Огонь", "Heartfire / Очаг", "Fire Bolt / Огненный Снаряд", "Fire Barrage / Огненный Обстрел"]));
  if (base === "archivid" || base === "schismatical") Object.assign(values, {
    baseLitany0: "Bolt", baseLitany1: "Las", baseTrade2: "Инженер",
    baseLanguage0: "Низкий Готик", baseLanguage1: "Бинарный Кант" },
    sequence("baseCommon", common.slice(0, 4)), sequence("baseForbidden", ["Астартес","Варп","Археотех"]),
    sequence("baseScholastic", scholastic.slice(0, 3)));
  return values;
}
