// module/constants/aspect-path.mjs
// Единая проверка соответствия Пути Аэльдари для оружия и брони со свойством Aspect (X).

const ASPECT_ALIAS_MAP = Object.freeze({
  "рейнджеры":          ["рейндж", "ranger", "outcast", "изгнанник", "следопыт"],
  "пикирующие ястребы": ["ястреб", "hawk", "swooping"],
  "сияющие копья":      ["копь", "shining", "spear", "сверкающ"],
  "варп-пауки":         ["паук", "spider", "warp"],
  "огненные драконы":   ["дракон", "dragon", "fire"],
  "тёмные жнецы":       ["жнец", "reaper", "dark"],
  "темные жнецы":       ["жнец", "reaper", "dark"],
  "теневые фантомы":    ["фантом", "spectre", "shadow"],
  "жалящие скорпионы":  ["скорпион", "scorpion", "arhra", "архр"],
  "воющие баньши":      ["баньши", "banshee", "howling"],
  "зловещие мстители":  ["мстител", "avenger", "dire"],
  "видящие":            ["видящ", "варлок", "провидец", "путевид", "seer", "warlock", "farseer", "spiritseer"],
  "провидцы":           ["видящ", "варлок", "провидец", "путевид", "seer", "warlock", "farseer", "spiritseer"],
  "путевидцы":          ["видящ", "варлок", "провидец", "путевид", "seer", "warlock", "farseer", "spiritseer"],
  "аутархи":            ["аутарх", "автарх", "autarch"],
  "иннари":             ["иннари", "ynnari"],
  "корсары":            ["корсар", "corsair", "анратх"],
  "золотые рапторы":    ["раптор", "raptor"],
  "свернувшиеся змеи":  ["змеи", "змей", "serpent", "coiled"],
  "черные когти":       ["черн", "чёрн", "когт", "black talon"],
  "чёрные когти":       ["черн", "чёрн", "когт", "black talon"],
  "кристальные драконы":["кристальн", "crystal dragon"],
  "ослепляющие когти":  ["ослепляющ", "blinding claw"],
  "рассекающие сферы":  ["рассекающ", "сфер", "cleaving sphere", "slicing"]
});

function _actorItemsArray(actor) {
  if (!actor?.items) return [];
  if (Array.isArray(actor.items)) return actor.items;
  return [...(actor.items.values?.() ?? actor.items ?? [])];
}

function _extractNames(raw) {
  if (!raw) return [];
  const arr = Array.isArray(raw)
    ? raw
    : (typeof raw === "string"
      ? [raw]
      : (typeof raw === "object"
        ? ((raw.name || raw.label || raw.key) ? [raw] : Object.values(raw))
        : []));
  return arr
    .map(e => (typeof e === "string" ? e : `${e?.key || ""} ${e?.label || ""} ${e?.name || ""}`.trim()))
    .filter(Boolean);
}

/** Соответствует ли персонаж указанному Пути Аспекта / Аэльдари (например, «Воющие Баньши» или «Провидцы/Путевидцы»). */
export function matchesAspectPath(actor, reqPathRaw) {
  const req = String(reqPathRaw || "").trim();
  if (!req) return true;
  if (!actor) return false;
  const sys = actor.system || {};
  const paths = [
    ..._extractNames(sys.paths),
    ..._extractNames(sys.aeldariPaths)
  ];
  const elites = [
    ..._extractNames(sys.eliteArchetype),
    ..._extractNames(sys.eliteArchetypes),
    ..._extractNames(sys.chosenElites),
    ..._extractNames(sys.elites)
  ];
  const hay = [
    String(sys.archetype || ""),
    ...elites,
    ...paths,
    ..._actorItemsArray(actor)
      .filter(i => i?.type === "trait" || i?.type === "talent")
      .map(i => String(i.name || ""))
  ].join(" ").toLowerCase();

  const tokens = req.split(/[\/,;]+/).map(s => s.trim().toLowerCase()).filter(Boolean);
  if (!tokens.length) return true;
  return tokens.some(tok => {
    const alts = ASPECT_ALIAS_MAP[tok] || [tok.slice(0, Math.min(6, tok.length))];
    return alts.some(a => a && hay.includes(a));
  });
}

/** Извлечь требуемый Путь Аспекта из брони (из propRatings.aspect или текста Aspect (...)). */
export function extractArmorAspectPath(armorItem) {
  const s = armorItem?.system || {};
  const fromRating = String(s.propRatings?.aspect || "").trim();
  if (fromRating) return fromRating;
  const txt = `${String(s.special || "")}\n${String(s.description || "")}`;
  const m = txt.match(/Aspect\s*\(([^)\n]+)\)/i) || txt.match(/Aspect\s*:\s*([^.;\n]+)/i);
  return (m?.[1] || "").trim();
}

/** Список надетых аспектных бронь, для которых у персонажа отсутствует соответствующий Путь. */
export function missingAspectArmors(actor) {
  if (!actor) return [];
  const out = [];
  for (const it of _actorItemsArray(actor)) {
    if (it?.type !== "armor" || !it.system?.equipped) continue;
    const props = Array.isArray(it.system?.properties) ? it.system.properties : [];
    if (!props.includes("aspect")) continue;
    const reqPath = extractArmorAspectPath(it);
    if (!reqPath) continue;
    if (!matchesAspectPath(actor, reqPath)) {
      out.push({ item: it, name: it.name || "Аспектная броня", reqPath });
    }
  }
  return out;
}
