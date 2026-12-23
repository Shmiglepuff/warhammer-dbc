// Intentionally small: the sheet needs to recognise a chassis before loading its catalog.
export const SV_BASES = {
  armed: ["Вооружённый сервитор", "Armed Servitor", -2, "Профильный Боец"],
  labor: ["Трудовой сервитор", "Labor Servitor", -3, "Профильный Рабочий"],
  archivid: ["Архивид", "Archivid", 2, "Комплексный Мастер Пыток"],
  obliviate: ["Обеспамятивший", "Obliviate", 2, "Ужас Не-Смерти"],
  rat: ["Сервокрыса", "Servo-Rat", 1, "Контакт (5 км)"],
  raptor: ["Сервораптор", "Servo-Raptor", 0, "Контакт (15 км)"],
  mastiff: ["Кибер-мастиф", "Cyber-Mastiff", 1, "Послушный Пёс"],
  skull: ["Сервочереп", "Servo-Skull", 0, "Сервочереп"],
  cherub: ["Херувим", "Cherub", 2, "Запрограммированные Инстинкты"],
  schismatical: ["Схизматикал", "Schismatical (Possessed Tech-Priest)", 4, "Машинное Заражение"],
  redemption: ["Самехский сервитор искупления", "Samech Redemption Servitor", 4, "Грабители Руин"],
  techmite: ["Техмит", "Techmite", 3, "Шасси Техмита"],
  primitive: ["Базовый сервитор", "", null, "База Сервитора"],
  breacher: ["Катафрон Прорыватель", "Kataphron Breacher", 3],
  destroyer: ["Катафрон Уничтожитель", "Kataphron Destroyer", 3]
};

const norm = v => String(v ?? "").trim().toLowerCase().replaceAll("ё", "е").replace(/\s*\(\d+\)\s*$/, "");
const traitBases = new Map(Object.entries(SV_BASES).filter(([, b])=>b[3]).map(([k,b])=>[norm(b[3]),k]));
const names = new Map(Object.entries(SV_BASES).flatMap(([k,b])=>b.slice(0,2).filter(Boolean).map(n=>[norm(n),k])));

export function servitorBase(actor) {
  if (actor?.type !== "character") return null;
  const saved = actor.flags?.["warhammer-dbc"]?.servitor?.base;
  if (Object.hasOwn(SV_BASES, saved)) return saved;
  const name = norm(actor.name).split(" / ")[0];
  const alias = names.get(name);
  if (alias === "breacher" || alias === "destroyer") return alias;
  let fallback = null;
  for (const i of actor.items ?? []) {
    if (i.type !== "trait") continue;
    for (const part of String(i.name).split("/")) {
      const t = norm(part);
      if (t === "base of servitor" || t === "база сервитора") fallback = "primitive";
      else if (t === "cherub" || t === "херувим") fallback = "cherub";
      else if (traitBases.has(t)) return traitBases.get(t);
    }
  }
  return fallback || alias || null;
}
