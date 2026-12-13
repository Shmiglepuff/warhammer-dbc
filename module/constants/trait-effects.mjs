// module/constants/trait-effects.mjs
// Чистый вывод механических эффектов и рейтинга из канонического имени трейта.
// Вынесен из elite-archetypes.mjs, чтобы тяжёлый каталог элиток не попадал в eager boot graph.

const _TRAIT_STAT_MAP = {
  ws: "ws", "weapon skill": "ws",
  bs: "bs", "ballistic skill": "bs",
  s: "s", str: "s", strength: "s",
  t: "t", tou: "t", toughness: "t",
  a: "ag", "а": "ag", ag: "ag", agi: "ag", agility: "ag",
  i: "int", "і": "int", int: "int", intelligence: "int",
  p: "per", "р": "per", per: "per", perception: "per",
  w: "wp", wp: "wp", willpower: "wp",
  f: "fel", fel: "fel", fellowship: "fel",
  inf: "inf", influence: "inf", infamy: "inf"
};

/**
 * Выводит механические effects и rating из канонического имени трейта
 * («Unnatural Agility (+2) / ...», «Unnatural WS, A (+2)», «Daemonic (+3)», «Fear (1)», «Machine (14)», «Natural Armour (4)»).
 */
export function inferMechanicalTraitEffects(name) {
  const en = String(name || "").split("/")[0].trim();
  if (!en) return null;
  const m = en.match(/^([A-Za-zА-ЯЁа-яё,\- ]+?)\s*\(\s*([+-]?\d+)\s*\)\s*$/);
  if (!m) return null;
  const base = m[1].trim();
  const num = Number(m[2]) || 0;
  if (!num) return null;

  const un = base.match(/^Unnatural\s+(.+)$/i);
  if (un) {
    const stats = un[1].split(/\s*,\s*/).map(t => _TRAIT_STAT_MAP[t.trim().toLowerCase()]).filter(Boolean);
    if (stats.length === 1) {
      return {
        hasRating: true, rating: num,
        effects: { charBonusStat: stats[0], charBonusValue: num }
      };
    }
    if (stats.length > 1) {
      return {
        hasRating: true, rating: num,
        effects: { charBonuses: stats.map(stat => ({ stat, value: num })) }
      };
    }
  }
  if (/^Daemonic$/i.test(base)) {
    return { hasRating: true, rating: num, effects: { charBonusStat: "t", charBonusValue: num } };
  }
  if (/^Fear$/i.test(base)) {
    return { hasRating: true, rating: num, effects: { fearRating: num } };
  }
  if (/^Natural Armou?r$/i.test(base)) {
    return { hasRating: true, rating: num, effects: { armourAll: num } };
  }
  if (/^Machine$/i.test(base)) {
    return { hasRating: true, rating: num, effects: { armourAll: num, machine: num } };
  }
  if (/^Flyer$/i.test(base)) {
    return { hasRating: true, rating: num, effects: { flyer: num } };
  }
  return null;
}
