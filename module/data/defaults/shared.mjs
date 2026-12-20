// module/data/defaults/shared.mjs
// Общие фабрики структур данных по умолчанию для акторов и предметов.

export const CHARACTER_CHAR_KEYS = [
  "ws", "bs", "s", "t", "ag", "int", "per", "wp", "fel", "inf"
];

export const CHARACTER_SKILL_KEYS = [
  "acrobatics", "athletics", "awareness", "charm", "command", "commerce",
  "deceive", "dodge", "inquiry", "interrogate", "intimidate", "logic",
  "medicae", "parry", "psyniscience", "scrutiny", "security",
  "sleightOfHand", "stealth", "survival", "techUse"
];

export function makeCharacterCharacteristics() {
  return Object.fromEntries(CHARACTER_CHAR_KEYS.map(k => [k, {
    base: 0,
    advance: 0,
    supernatural: 0,
    improvement: "none",
    grantedImp: "none",
    total: 0,
    bonus: 0,
    cost: 0
  }]));
}

export function makeCharacterCharDamage() {
  return Object.fromEntries(CHARACTER_CHAR_KEYS.map(k => [k, 0]));
}

export function makeItemCyberDefaults() {
  return {
    infoWard: 0,
    wardedBy: "",
    noosphereLinked: false,
    electronicSecurity: "none",
    scrapcode: {
      state: "none",
      dos: 0,
      corBonus: 0,
      ownerName: "",
      residualEcho: false
    },
    hacked: {
      active: false,
      mode: "",
      by: "",
      dos: 0,
      roundsLeft: 0
    }
  };
}

export function makeCharacterSkills() {
  return Object.fromEntries(CHARACTER_SKILL_KEYS.map(k => [k, {
    rank: "untrained",
    grantedRank: "untrained",
    cost: 0,
    total: -20
  }]));
}
