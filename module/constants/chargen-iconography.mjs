// Единая мрачная гримдарк-геральдика Warhammer 40,000: Rogue Trader для мастера создания и реестра элиток.
// Все знаки заменены на художественные реликвийные эмблемы (.webp) в едином стиле вместо плоских векторных SVG.
import { IMPERIAL_ICONS } from "./iconography/imperial.mjs";
import { CHAOS_ICONS } from "./iconography/chaos.mjs";
import { XENOS_ICONS } from "./iconography/xenos.mjs";
import { esc } from "../helpers/html.mjs";

const ICONS = {
  ...IMPERIAL_ICONS,
  ...CHAOS_ICONS,
  ...XENOS_ICONS
};

const ELITE = "systems/warhammer-dbc/assets/elite-icons/";
const RT    = "systems/warhammer-dbc/assets/rogue-trader/icons/";

const PAINTERLY_MAP = {
  // Империум и общие
  aquila: `${RT}rt-aquila.webp`,
  adept: `${RT}rt-aquila.webp`,
  signet: `${RT}rt-aquila.webp`,
  astartes: `${ELITE}elite-astartes.webp`,
  cruxTerminatus: `${ELITE}elite-astartes.webp`,
  primaris: `${ELITE}elite-astartes.webp`,
  pureSeeded: `${ELITE}elite-astartes.webp`,
  deathwatch: `${ELITE}elite-astartes.webp`,
  bolt: `${ELITE}elite-astartes.webp`,
  jump: `${ELITE}elite-astartes.webp`,
  heavy: `${ELITE}elite-astartes.webp`,
  greyKnight: `${ELITE}elite-greyknight.webp`,
  sword: `${ELITE}elite-greyknight.webp`,
  custodes: `${ELITE}elite-custodes.webp`,
  inquisition: `${ELITE}elite-inquisition.webp`,
  preacher: `${ELITE}elite-ecclesiarchy.webp`,
  sister: `${ELITE}elite-ecclesiarchy.webp`,
  chaplain: `${ELITE}elite-ecclesiarchy.webp`,
  banner: `${ELITE}elite-ecclesiarchy.webp`,
  saintBlood: `${RT}rt-sororitas-faith.webp`,
  halo: `${RT}rt-sororitas-faith.webp`,
  commissar: `${ELITE}elite-guard.webp`,
  guard: `${ELITE}elite-guard.webp`,
  storm: `${ELITE}elite-guard.webp`,
  arbites: `${ELITE}elite-arbites.webp`,
  cyberMastiff: `${ELITE}elite-houndmaster.webp`,
  cog: `${ELITE}elite-mechanicus.webp`,
  skitarii: `${ELITE}elite-mechanicus.webp`,
  cyber: `${ELITE}elite-mechanicus.webp`,
  artisan: `${ELITE}elite-mechanicus.webp`,
  dagger: `${ELITE}elite-assassin.webp`,
  vindicare: `${ELITE}elite-assassin.webp`,
  callidus: `${ELITE}elite-assassin.webp`,
  eversor: `${ELITE}elite-assassin.webp`,
  culexus: `${ELITE}elite-assassin.webp`,
  eye: `${ELITE}elite-assassin.webp`,
  rogueTrader: `${ELITE}elite-roguetrader.webp`,
  void: `${ELITE}elite-roguetrader.webp`,
  diplomat: `${ELITE}elite-roguetrader.webp`,
  crown: `${ELITE}elite-roguetrader.webp`,
  sanctioned: `${ELITE}elite-psyker.webp`,
  librarian: `${ELITE}elite-psyker.webp`,
  astropath: `${ELITE}elite-psyker.webp`,
  null: `${ELITE}elite-psyker.webp`,
  witch: `${ELITE}elite-psyker.webp`,
  eyeFlame: `${ELITE}elite-psyker.webp`,
  fate: `${ELITE}elite-psyker.webp`,
  navigator: `${RT}rt-navigator.webp`,
  apothecary: `${RT}rt-apothecary.webp`,
  hospitaller: `${RT}rt-apothecary.webp`,

  // Абхуманы, ксеносы и отродья
  fist: `${RT}rt-ogryn.webp`,
  stunted: `${RT}rt-ogryn.webp`,
  hammer: `${RT}rt-squat.webp`,
  crosshair: `${RT}rt-ratling.webp`,
  scope: `${RT}rt-ratling.webp`,
  ranger: `${RT}rt-ratling.webp`,
  horns: `${RT}rt-beastman.webp`,
  mutation: `${RT}rt-beastman.webp`,
  gray: `${RT}rt-beastman.webp`,
  clone: `${RT}rt-beastman.webp`,
  serpent: `${RT}rt-xenos-serpent.webp`,
  naga: `${RT}rt-xenos-serpent.webp`,
  wings: `${RT}rt-xenos-serpent.webp`,
  helix: `${RT}rt-xenos-serpent.webp`,

  // Аэльдари, Арлекины, Друкхари
  eldar: `${ELITE}elite-aeldari-seer.webp`,
  warlock: `${ELITE}elite-aeldari-seer.webp`,
  seer: `${ELITE}elite-aeldari-seer.webp`,
  spirit: `${ELITE}elite-aeldari-seer.webp`,
  eldarCrown: `${ELITE}elite-aeldari-seer.webp`,
  bone: `${ELITE}elite-aeldari-seer.webp`,
  temple: `${ELITE}elite-aeldari-seer.webp`,
  dream: `${ELITE}elite-aeldari-seer.webp`,
  dragon: `${RT}rt-eldar-aspect.webp`,
  crownDragon: `${RT}rt-eldar-aspect.webp`,
  ynnari: `${RT}rt-eldar-aspect.webp`,
  halfEldar: `${RT}rt-eldar-aspect.webp`,
  bow: `${RT}rt-eldar-aspect.webp`,
  world: `${RT}rt-eldar-aspect.webp`,
  mercenary: `${RT}rt-eldar-aspect.webp`,
  mask: `${ELITE}elite-harlequin.webp`,
  harlequinDeathJester: `${ELITE}elite-harlequin.webp`,
  harlequinShadowseer: `${ELITE}elite-harlequin.webp`,
  drukhari: `${ELITE}elite-drukhari-wych.webp`,
  druCrown: `${ELITE}elite-drukhari-wych.webp`,
  kabalite: `${ELITE}elite-drukhari-wych.webp`,
  incubus: `${ELITE}elite-drukhari-wych.webp`,
  beast: `${ELITE}elite-drukhari-wych.webp`,
  rapier: `${ELITE}elite-drukhari-wych.webp`,
  goblet: `${ELITE}elite-drukhari-wych.webp`,
  claws: `${ELITE}elite-drukhari-wych.webp`,
  alchemy: `${ELITE}elite-drukhari-haemonculus.webp`,
  shadow: `${ELITE}elite-drukhari-haemonculus.webp`,
  wrack: `${ELITE}elite-drukhari-haemonculus.webp`,

  // Хаос, Повелители Ночи и Отступники
  nightLords: `${ELITE}elite-nightlords.webp`,
  nlRaptor: `${ELITE}elite-nightlords.webp`,
  nlHunter: `${ELITE}elite-nightlords.webp`,
  nlFlayer: `${ELITE}elite-nightlords.webp`,
  nlNecrosmith: `${ELITE}elite-nightlords.webp`,
  nlProphet: `${ELITE}elite-nightlords.webp`,
  nlContekar: `${ELITE}elite-nightlords.webp`,
  hornsKhorne: `${ELITE}elite-khorne.webp`,
  axe: `${ELITE}elite-khorne.webp`,
  hornsNurgle: `${ELITE}elite-nurgle.webp`,
  hornsTzeentch: `${ELITE}elite-tzeentch.webp`,
  sorcery: `${ELITE}elite-tzeentch.webp`,
  hornsSlaanesh: `${ELITE}elite-slaanesh.webp`,
  starChaos: `${ELITE}elite-chaos-undivided.webp`,
  darkApostle: `${ELITE}elite-chaos-undivided.webp`,
  obliterator: `${ELITE}elite-obliterator.webp`,
  haywire: `${ELITE}elite-obliterator.webp`,
  brokenAquila: `${RT}rt-heretic-preacher.webp`,
  sermonChaos: `${RT}rt-heretic-preacher.webp`,
  chain: `${RT}rt-pirate-void.webp`,
  ship: `${RT}rt-ship-imperial.webp`,
  corsair: `${RT}rt-pirate-void.webp`,
  pistols: `${RT}rt-pirate-void.webp`,
  arena: `${ELITE}elite-gladiator.webp`
};

export const CHARGEN_RACE_ICONS = {
  human: "aquila", astartes: "astartes", custodes: "custodes",
  azuriane: "eldar", drukhari: "drukhari", ynnari: "ynnari", halfEldar: "halfEldar",
  harlequin: "mask", exodite: "dragon", sslyth: "serpent", ogryn: "fist",
  ratling: "crosshair", squat: "hammer", beastman: "horns", harpy: "wings",
  naga: "naga", splice: "helix", replicant: "cyber", yigori: "eye"
};

export const CHARGEN_SUBRACE_ICONS = {
  mutant: "mutation", stunted: "stunted", afriel: "clone", inheritor: "halo",
  saintBlood: "saintBlood", primaris: "primaris", pureSeeded: "pureSeeded",
  pariah: "null", discordant: "haywire", navigator: "navigator", eldanar: "eldarCrown",
  grayman: "gray", slaangor: "hornsSlaanesh", pestigor: "hornsNurgle",
  khorngor: "hornsKhorne", tzaangor: "hornsTzeentch", truebornDrukhari: "druCrown",
  mandrake: "shadow", wrack: "wrack"
};

export const CHARGEN_ARCHETYPE_ICONS = {
  champion: "sword", raptor: "jump", chosen: "starChaos", executioner: "axe",
  seeker: "scope", havoc: "heavy", apothecary: "apothecary", outcast: "chain",
  techmarine: "cog", sorcerer: "sorcery", apostate: "brokenAquila",
  heresiarch: "sermonChaos", renegade: "chain", pirate: "ship", savage: "claws",
  noble: "crown", skitarii: "skitarii", heretek: "cog", witch: "witch",
  renegadePsyker: "eyeFlame", numen: "fate", assassin: "dagger",
  aelEshairr: "ranger", aelAnherit: "mercenary", aelAnrathe: "corsair",
  aelBrathai: "diplomat", aelManuidra: "dagger", aelDhan: "banner",
  aelRiossaibha: "dream", aelAethLira: "eldarCrown", aelEsdainn: "warlock",
  aelIdainn: "seer", aelTainn: "spirit", aelIrikiar: "temple",
  aelVeavarath: "bone", aelAeldarii: "eldar",
  drFreebooter: "pistols", drAssassin: "dagger", drOutcast: "chain",
  drCourtier: "goblet", drDuelist: "rapier", drPitFighter: "arena",
  drAlchemist: "alchemy", drKabalite: "kabalite", hqMime: "mask",
  exBeastmaster: "beast", exArtisan: "artisan", exDragonWarrior: "dragon",
  exHunter: "bow", exDragonPrince: "crownDragon", exWorldsinger: "world", exExile: "chain",
  loyal01: "custodes", loyal02: "guard", loyal03: "storm", loyal04: "commissar",
  loyal05: "arbites", loyal06: "sister", loyal07: "hospitaller", loyal08: "preacher",
  loyal09: "inquisition", loyal10: "sanctioned", loyal11: "astropath", loyal12: "cog",
  loyal13: "adept", loyal14: "void", loyal25: "signet", loyal15: "bolt",
  loyal16: "jump", loyal17: "heavy", loyal18: "scope", loyal19: "apothecary",
  loyal20: "cog", loyal21: "librarian", loyal22: "chaplain", loyal23: "sword",
  loyal24: "greyKnight",
  // Повелители Ночи (Liber Noctis)
  nl01: "nightLords", nl02: "nlRaptor", nl03: "nlHunter", nl04: "nlFlayer",
  nl05: "nlNecrosmith", nl06: "nlProphet", nl07: "nlHunter", nl08: "nlProphet"
};

export function chargenIconUrl(key) {
  const rel = PAINTERLY_MAP[key] || PAINTERLY_MAP.aquila;
  return globalThis.foundry?.utils?.getRoute ? globalThis.foundry.utils.getRoute(rel) : rel;
}

/** Художественная гримдарк-эмблема (.webp) в стиле Rogue Trader вместо векторного SVG. */
export function chargenIcon(key, label = "") {
  const url = chargenIconUrl(key);
  return `<img class="cg-icon cg-icon-img" data-icon-key="${esc(key)}" src="${esc(url)}" alt="" loading="lazy"${label ? ` data-tooltip="${esc(label)}"` : ""}/>`;
}

export function raceIconKey(raceKey) { return CHARGEN_RACE_ICONS[raceKey] || "aquila"; }
export function subraceIconKey(subraceKey) { return CHARGEN_SUBRACE_ICONS[subraceKey] || "mutation"; }
export function archetypeIconKey(archetypeKey) { return CHARGEN_ARCHETYPE_ICONS[archetypeKey] || "aquila"; }
export function hasChargenIcon(key) { return Object.hasOwn(PAINTERLY_MAP, key) || Object.hasOwn(ICONS, key); }
export function allChargenIconKeys() { return Object.keys(ICONS); }
