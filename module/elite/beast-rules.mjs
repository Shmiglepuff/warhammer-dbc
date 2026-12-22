// Имена используются и старой экипировкой, и новыми профилями бестиария.
const named = (item, pattern) => !item?.system?.disabled && String(item?.name || "").split(/\s*\/\s*/).some(part => pattern.test(part.trim()));
export const isBeastMask = item => item?.type === "gear" && named(item, /^(?:Beast Master Mask|Маска Повелителя Зверей)(?:\s*\(R4\))?$/i);
export const isBeastMaster = item => item?.type === "trait" && named(item, /^(?:Beast Master|Мастер Зверей)$/i);
export const isPackHunter = item => item?.type === "trait" && named(item, /^(?:Pack Hunters|Стайные Охотники)$/i);

const species = {
  razorwing: /бритвокрыл|razorwing/i,
  hellspider: /адский паук|hellspider/i,
  fiend: /когтистый дьявол|clawed fiend/i,
  khymera: /кхимера|khymera/i,
  barghesi: /бхаргези|barghesi/i
};
export function beastSpecies(name) {
  return Object.keys(species).find(key => species[key].test(name)) || "";
}

// Ссылки на одного и того же зверя не образуют двух подчинённых.
// Карточка реквизиции ещё не доказывает подчинение зверя.
export function beastPrerequisite(key, counts) {
  switch (key) {
    case "hellspider": return counts.razorwing >= 2;
    case "khymera": case "fiend": return counts.hellspider >= 2;
    case "barghesi": return counts.fiend >= 1 || counts.khymera >= 1;
    case "unusual": return counts.barghesi >= 3 || counts.fiend >= 5 || counts.khymera >= 5;
    default: return true;
  }
}

export function protectedBySlaanesh(target) {
  const items = target?.items?.contents ?? target?.items ?? [];
  return Array.from(items).some(i => named(i,/^(?:Mark of Slaanesh|Метка Слаанеш(?:а)?|Знак Слаанеш(?:а)?)$/i));
}

export function isPhysicalTest(key) {
  return ["ws", "bs", "s", "t", "ag"].includes(key);
}
