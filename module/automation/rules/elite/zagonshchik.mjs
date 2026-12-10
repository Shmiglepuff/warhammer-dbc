// module/automation/rules/elite/zagonshchik.mjs
// Реэкспорт данных «Загонщика» из constants/elites/zagonshchik.mjs, билдеры предметов и идемпотентная регистрация.

import { ZAGONSHCHIK_ELITE, COLD_TRADER_ELITE, CUSTOM_ELITES } from "../../../constants/elites/zagonshchik.mjs";
import { eliteEmblemPath } from "../../../constants/elite-icons.mjs";

export { ZAGONSHCHIK_ELITE, COLD_TRADER_ELITE, CUSTOM_ELITES };

export const IMG_TRAIT = "systems/warhammer-dbc/assets/elite-icons/elite-houndmaster.webp";
export const IMG_TALENT = "systems/warhammer-dbc/assets/elite-icons/elite-houndmaster.webp";
export const ROOT_FOLDER = "Элитные архетипы";

const FX0 = Object.freeze({
  charBonusStat: "",
  charBonusValue: 0,
  charBonuses: [],
  charValueBonuses: [],
  armourAll: 0,
  fearRating: 0,
  sizeMod: 0,
  initMod: 0,
  speedMod: 0
});

const KNOWN_GODS = new Set([
  "Кхорн", "Слаанеш", "Нургл", "Тзинч", "Неделимый",
  "Доблесть", "Стойкость", "Чистота", "Совершенство", "Прозрение", "Вера"
]);

function godFromReq(req, fallback) {
  const first = String(req || "").split(",")[0].trim();
  return KNOWN_GODS.has(first) ? first : (fallback || "");
}

export function buildEliteTraitItems(elite) {
  if (!elite?.name || !Array.isArray(elite.traits)) return [];
  const img = eliteEmblemPath(elite) || IMG_TRAIT;
  return elite.traits.map(([name, text]) => ({
    name,
    type: "trait",
    img,
    folderParent: ROOT_FOLDER,
    folder: elite.name,
    system: {
      description: "",
      notes: "",
      benefit: text,
      source: `Элитный архетип: ${elite.name}`,
      hasRating: false,
      rating: 0,
      hasRating2: false,
      rating2: 0,
      effects: { ...FX0 }
    }
  }));
}

export function buildEliteTalentItems(elite) {
  if (!elite?.name || !Array.isArray(elite.talents)) return [];
  const img = eliteEmblemPath(elite) || IMG_TALENT;
  return elite.talents.map(([name, tier, req, text, godOverride, aptsOverride]) => ({
    name,
    type: "talent",
    img,
    folderParent: ROOT_FOLDER,
    folder: elite.name,
    system: {
      description: "",
      notes: "",
      benefit: text,
      tier,
      requirement: req,
      aptitudes: Array.isArray(aptsOverride) ? aptsOverride : [],
      god: godOverride || godFromReq(req, elite.god),
      specialization: `Элитный архетип: ${elite.name}`,
      effects: {
        charBonusStat: "",
        charBonusValue: 0,
        initMod: 0,
        fearRating: 0
      }
    }
  }));
}

/**
 * Идемпотентно зарегистрировать `CUSTOM_ELITES` в реестрах `elite-archetypes.mjs`:
 * `ELITE_ARCHETYPES`, `ELITE_TRAITS_LIBRARY` и `ELITE_TALENTS_LIBRARY`.
 */
export function registerCustomElites(eliteMod, elites = CUSTOM_ELITES) {
  const summary = { addedElites: [], addedTraits: 0, addedTalents: 0 };
  if (!eliteMod || typeof eliteMod !== "object") return summary;

  const list = Array.isArray(eliteMod.ELITE_ARCHETYPES)
    ? eliteMod.ELITE_ARCHETYPES
    : null;
  const traitsLib = Array.isArray(eliteMod.ELITE_TRAITS_LIBRARY)
    ? eliteMod.ELITE_TRAITS_LIBRARY
    : null;
  const talentsLib = Array.isArray(eliteMod.ELITE_TALENTS_LIBRARY)
    ? eliteMod.ELITE_TALENTS_LIBRARY
    : null;

  for (const elite of (elites || [])) {
    if (!elite?.name) continue;

    if (list && !list.some(e => e?.name === elite.name)) {
      list.push(elite);
      summary.addedElites.push(elite.name);
    }

    if (traitsLib) {
      for (const item of buildEliteTraitItems(elite)) {
        const exists = traitsLib.some(x => x?.folder === elite.name && x?.name === item.name);
        if (!exists) {
          traitsLib.push(item);
          summary.addedTraits += 1;
        }
      }
    }

    if (talentsLib) {
      for (const item of buildEliteTalentItems(elite)) {
        const exists = talentsLib.some(x => x?.folder === elite.name && x?.name === item.name);
        if (!exists) {
          talentsLib.push(item);
          summary.addedTalents += 1;
        }
      }
    }
  }

  return summary;
}
