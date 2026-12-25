// module/data/defaults/actors-character.mjs
// Значения по умолчанию для персонажей, демонов и демон-принцев.

import {
  makeCharacterCharacteristics,
  makeCharacterCharDamage,
  makeCharacterSkills
} from "./shared.mjs";

export function makeCharacterActorDefaults(overrides = {}) {
  return {
    book: "",
    source: "",
    isDaemon: false,
    bodyType: "male",
    race: "",
    subrace: "",
    ynnariPast: "",
    harlequinPast: "",
    harlequinMasque: "",
    harlequinRoleMask: "",
    navigatorHouse: "",
    lineageOrigin: "",
    archetype: "",
    eliteArchetype: "",
    eliteArchetypes: [],
    chosenElites: [],
    eldanarFriendlyChars: [],
    eldanarFriendlySkills: [],
    alignment: "loyalist",
    patronGod: "undivided",
    isPsyker: false,
    isTechpriest: false,
    isRogueTrader: false,
    imperialFaith: { traditionKey: "", tradition: "", patronSaint: "" },
    virtue: "",
    loyalMindset: "",
    loyalOrigin: "",
    godClaim: 0,
    loyalAffil: "",
    sainthood: 0,
    saintMiracles: 0,
    failureCorruption: 0,
    failureCleanseHalf: 0,
    meleeStance: "standard",
    aiming: "none",
    initiativeMod: 0,
    extraReactions: 0,
    aspirations: [],
    experience: {
      total: 0,
      spent: 0,
      spentChar: 0,
      spentSkills: 0,
      spentTalents: 0,
      spentPsy: 0,
      spentOther: 0,
      spentElite: 0,
      current: 0
    },
    wounds: {
      value: 0,
      max: 0,
      critical: 0,
      firstAidUsed: false
    },
    fate: {
      value: 0,
      max: 0,
      burned: 0,
      base: 0
    },
    faithPoints: {
      value: 0,
      max: 0
    },
    deadMight: {
      value: 0,
      max: 0
    },
    fatigue: {
      value: 0,
      max: 0
    },
    insanity: {
      value: 0,
      threshold: 0
    },
    corruption: {
      value: 0,
      threshold: 0
    },
    characteristics: makeCharacterCharacteristics(),
    charDamage: makeCharacterCharDamage(),
    skills: makeCharacterSkills(),
    groupSkills: {
      commonLore: [],
      forbiddenLore: [],
      scholasticLore: [],
      linguistics: [],
      navigation: [],
      operate: [],
      trade: []
    },
    armor: {
      head: 0,
      leftArm: 0,
      rightArm: 0,
      body: 0,
      leftLeg: 0,
      rightLeg: 0
    },
    movement: {
      halfMove: 0,
      move: 0,
      charge: 0,
      run: 0
    },
    initiative: 0,
    size: 0,
    encumbrance: {
      current: 0,
      max: 0
    },
    wallet: {},
    psyker: {
      class: "bound",
      rating: 0,
      sustain: 0,
      currentRating: 0,
      focuses: []
    },
    cognition: {
      value: 0,
      max: 0,
      bonusMax: 0,
      regen: 0
    },
    energy: {
      value: 0,
      max: 0
    },
    noosphere: {
      connected: true,
      env: "standard",
      peersCount: 1,
      voxNetwork: "",
      voxWard: 0,
      scannedRound: false,
      infoWhisperX: 0,
      techsorcismWardBonus: 0
    },
    geneSeed: {
      origin: "",
      legion: "",
      chapter: "",
      cultureLegion: "",
      cultureChapter: "",
      lost: []
    },
    bio: {
      gender: "",
      age: 0,
      height: "",
      build: "",
      hair: "",
      divination: "",
      divinationId: "",
      divinationRoll: 0,
      homeworld: "",
      homeworldId: "",
      homeworldText: "",
      homeworldFriendlyLores: [],
      homeworldPsyniscienceLock: false,
      homeworldAutoApply: true,
      features: "",
      prejudices: "",
      souvenir: ""
    },
    notes: "",
    craftAvailable: false,
    possessed: false,
    haemonculus: {
      stage: 0,
      flesh: [],
      warp: [],
      splitPools: false,
      notes: ""
    },
    possession: {
      demon: "katart",
      demonName: "",
      symbiosis: 0,
      manifested: false,
      greaterPossessed: false,
      demonWounds: {
        value: 0,
        max: 0
      },
      swapWs: false,
      swapBs: false,
      notes: ""
    },
    reactions: "",
    aptitudes: [],
    advanceTalents: [],
    paths: [],
    world: "",
    band: "",
    drukhariFaction: "",
    drukhariDistrict: "",
    exoditeWorld: "",
    exoditeWorldName: "",
    insanityBonus: 0,
    corruptionBonus: 0,
    conditions: {
      bleeding: false,
      bleedingLevel: 0,
      haemorrhaging: false,
      haemorrhagingLevel: 0,
      stunned: false,
      stunnedRounds: 0,
      fatigued: false,
      fatiguedLevel: 0,
      poisoned: false,
      prone: false,
      unconscious: false,
      blinded: false,
      blindedRounds: 0,
      deafened: false,
      burning: false,
      burningLevel: 0,
      radiation: false,
      radiationLevel: 0,
      hallucinogenic: false,
      pinned: false,
      crippling: false,
      cripplingRating: 0,
      grappled: false,
      piercing: false,
      addicted: false,
      nullField: false,
      frenzied: false,
      helpless: false,
      stupor: false
    },
    vitals: {
      hunger: 0,
      thirst: 0,
      sleep: 0
    },
    toxicity: 0,
    infamyPoints: 0,
    profitFactor: 0,
    minorNpc: false,
    ...overrides
  };
}

export const CHARACTER_ACTOR_DEFAULTS = {
  "character": makeCharacterActorDefaults(),
  "daemon": makeCharacterActorDefaults({
    alignment: "heretic",
    patronGod: "",
    allegiance: "undivided",
    rank: "lesser",
    form: "trueForm",
    instabilityRating: 1,
    trueName: "",
    trueNameKnown: false,
    portfolio: "",
    activeLocus: "",
    gifts: [],
    isDaemon: true
  }),
  "demonPrince": makeCharacterActorDefaults({
    alignment: "heretic",
    patronGod: "",
    allegiance: "undivided",
    rank: "prince",
    form: "trueForm",
    instabilityRating: 1,
    trueName: "",
    trueNameKnown: false,
    portfolio: "",
    isDaemon: true,
    dp: {
      favor: 0,
      syllables: 5,
      gifts: [],
      banished: false,
      trueFormDesc: "",
      anointed: "",
      retinueNotes: "",
      mortalName: "",
      ascended: false,
      ip: 0
    }
  })
};
