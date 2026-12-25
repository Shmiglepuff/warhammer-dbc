import { resolveImplantEffects } from "../constants/implant-mechanics.mjs";

// Проверяется принадлежность конкретного таланта, а не все способности носителя архетипа.
const normalize = s => String(s || "").trim().toLowerCase().replace(/ё/g, "е").replace(/[’' -]/g, "");
const talents = new Map();
for (const pair of [
  ["Razor Dance", "Shaving Dance", "Бритвенный Танец"], ["Agonizing Dance", "Агонизирующий Танец"],
  ["Power Dance", "Силовой Танец"], ["Yraqnae", "Иракнае"], ["Hydrae", "Гидрае"],
  ["Bloodbride", "Кровавая Невеста"], ["Performance of Blades", "Представление Клинков"],
  ["Prerogative of Strike", "Прерогатива Удара"], ["Blood Dancer", "Кровавый Танцор"],
  ["Superagility", "Сверхловкость"], ["Leader of Brides of Death", "Предводительница Невест Смерти"],
  ["Thrilling Spectacle", "Захватывающее Представление"]
]) for (const alias of pair) talents.set(normalize(alias), pair[0]);

function wychKey(item) {
  if (item?.type !== "talent") return;
  return talents.get(normalize(item.system?.slug)) || talents.get(normalize(item.name?.split("/")[0]));
}

function blocksTalents(i) {
  if (i.type === "armor") return i.system?.equipped && !String(i.name).split("/").some(part =>
    /^(ведьминкостюм|wychsuit)(?:\s*\(друкхари\))?$/.test(normalize(part)));
  const implant = i.type === "implant" || i.type === "cybernetic";
  if (implant && !(i.flags?.["warhammer-dbc"]?.installed ?? i.getFlag?.("warhammer-dbc", "installed"))) return false;
  if (!implant && i.type !== "trait") return false;
  const fx = implant ? resolveImplantEffects(i) : i.system?.effects;
  if (fx?.machine > 0 || fx?.naturalArmour > 0 || Object.values(fx?.naturalArmourLoc ?? {}).some(n => n > 0)) return true;
  return !implant && /^(?:machine|машина|natural armou?r|природная броня|естественная броня)(?=\s*(?:\(|\/|$))/i.test(i.name || "");
}

export function wychTalentsAllowed(actor) {
  for (const i of actor?.items ?? []) if (blocksTalents(i)) return false;
  return true;
}

export function wychBlocked(actor, item) {
  return !!wychKey(item) && !wychTalentsAllowed(actor);
}

export function activeWychTalent(actor, name) {
  for (const i of actor?.items ?? []) if (wychKey(i) === name) return wychTalentsAllowed(actor);
  return false;
}

const blades = new Set(["Гекатрийский Клинок", "Ведьмин Клинок", "Клинок Ведьмы", "Клинок Суккуба",
  "Гекатрийское Копьё", "Hekatarii Blade", "Hekatrii Blade", "Wych Blade", "Succubus Blade",
  "Hekatarii Spear", "Hekatrii Spear"].map(normalize));

export function bloodDancer(actor, weapon) {
  return !!weapon?.name && String(weapon.name).split("/").some(part =>
    blades.has(normalize(part.replace(/\s*\((?:друкхари|drukhari)\)\s*$/i, "")))) && activeWychTalent(actor, "Blood Dancer");
}

export function superagilityHits(actor, hits, mode, opts = {}) {
  if (!(hits > 1) || !(opts.isSwift || opts.isLightning || mode === "semi" || mode === "full" || mode === "wideSemi" || mode === "wideFull")
      || !activeWychTalent(actor, "Superagility")) return hits;
  return Math.max(1, hits - Math.ceil(Math.max(0, Number(actor.system?.characteristics?.ag?.bonus) || 0) / 3));
}

// Для общей карточки броски урона общие, но число попаданий ограничивается отдельно для каждой цели.
// При одной известной цели сокращение уже произошло до бросков урона.
export function hitCountForDefender(message, defender, total) {
  const atk = message?.getFlag?.("warhammer-dbc", "attack") ?? message?.flags?.["warhammer-dbc"]?.attack;
  if (!atk?.deferSuperagility) return total;
  return superagilityHits(defender, total, atk.rofMode, atk.opts);
}

export function hitsForDefender(message, defender, hits) {
  const count = hitCountForDefender(message, defender, hits.length);
  return count < hits.length ? hits.slice(0, count) : hits;
}
